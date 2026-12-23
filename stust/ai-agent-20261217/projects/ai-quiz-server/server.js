// AI 熟不熟｜伺服器版
// 只用 Node.js 內建模組，不必 npm install。執行：node server.js
//
// 伺服器是唯一的裁判：受理加入、出題、依收到的先後判定、計分、決定本題何時結束、廣播結果。
// 題目的答案只留在伺服器，本題結束前不會送到任何瀏覽器。
import http from 'node:http';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { toQuestions } from './lib/questions.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || randomBytes(3).toString('hex');
// 展示模式：node server.js --demo（自動開啟展示頁，電腦模擬玩家可以查目前題目的答案）
const DEMO = process.argv.includes('--demo');
const MAX_PLAYERS = 8;
const LATE_MS = 3000;   // 本題結束後幾毫秒內到的按鍵算「慢了一步」
const NAME_MAX = 10;
const QUESTIONS = toQuestions(readFileSync(join(ROOT, 'data/questions.csv'), 'utf8'));

// 玩法：free 可以搶先（題目一出現就能按）｜listen 聽完再搶（題目唸完才開放）
const MODES = { free: '可以搶先', listen: '聽完再搶' };
// 「聽完再搶」：先說「請聽題」（約 1.7 秒），再唸題目，唸完才開放搶答
const LEAD_MS = 1700;      // 「請聽題」的長度
const PAD_MS = 600;        // 留給瀏覽器開始播放的時間
let READ_MS = {};          // 題號 → 題目語音毫秒數（tools/make-question-voice.sh 產生）
try { READ_MS = JSON.parse(readFileSync(join(ROOT, 'public/solo/assets/voice/q/durations.json'), 'utf8')); }
catch { console.warn('找不到題目語音長度 durations.json，改用字數估計。'); }
const readMs = q => READ_MS[q.id] || [...q.text].length * 230 + 800;
// 玩家的代表人物：avatar 是 public/assets/avatars/<avatar>.svg 的卡通頭像，icon 是文字訊息裡用的表情符號
const ICONS = [
  { avatar: 'robot', icon: '🤖', color: '#3fe0e8' }, { avatar: 'ninja', icon: '🥷', color: '#ffd23f' },
  { avatar: 'astronaut', icon: '🧑‍🚀', color: '#b56cff' }, { avatar: 'wizard', icon: '🧙', color: '#ff8a5c' },
  { avatar: 'fox', icon: '🦊', color: '#7dff8a' }, { avatar: 'pirate', icon: '🏴‍☠️', color: '#ff5fa2' },
  { avatar: 'agent', icon: '🕶️', color: '#8fc8ff' }, { avatar: 'dragon', icon: '🐲', color: '#ffc4ec' },
];

// ---------------------------------------------------------------- 遊戲狀態
const game = {
  phase: 'lobby',          // lobby 等待加入｜question 搶答中｜reveal 公布本題｜finished 比賽結束
  count: 10,               // 本場題數
  mode: 'free',            // 玩法，見 MODES
  openTimer: null,         // 「聽完再搶」開放搶答的計時器
  order: [],               // 本場抽出的題目
  index: -1,               // 目前第幾題（從 0 算）
  current: null,           // { q, answers: Map(playerId → {choice, correct}), winner, endReason }
  history: [],             // 每題結果，比賽結束時顯示
};
let reachSeq = 0;           // 分數變動的流水號，用來排同名次的先後
const players = new Map(); // id → { id, token, name, icon, color, score, shown, order, conns }
const clients = new Set(); // 即時連線（WebSocket 或 SSE），見下方「即時連線」
let joinSeq = 0;
let joinUrls = [];          // 其他電腦可連入的網址，啟動時填入

const log = (...a) => console.log(new Date().toLocaleTimeString('zh-TW', { hour12: false }), ...a);

const shuffle = arr => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const byToken = token => [...players.values()].find(p => p.token === token);

// 排行：分數高的在前；同分同名次（畫面上排在同一列），同一列中「最近才到這個分數」的排最前面
function ranking() {
  const list = [...players.values()].map(p => ({
    id: p.id, name: p.name, icon: p.icon, avatar: p.avatar, color: p.color, online: p.conns > 0,
    // 搶答中只公開本題開始時的分數，避免從別人扣分推出答案；本題結束時一起更新
    score: game.phase === 'question' ? p.shown : p.score,
    order: p.order, since: p.since,
  }));
  list.sort((a, b) => b.score - a.score || b.since - a.since || a.order - b.order);
  for (const r of list) r.rank = 1 + list.filter(o => o.score > r.score).length;
  return list;
}

function snapshot(client) {
  const cur = game.current;
  const s = {
    phase: game.phase,
    index: game.phase === 'finished' ? game.order.length : game.index + 1,   // 結束後停在最後一題，不顯示「第 9 / 8 題」
    total: game.order.length || game.count,
    count: game.count,
    maxPlayers: MAX_PLAYERS,
    canJoin: game.phase === 'lobby' && players.size < MAX_PLAYERS,
    ranking: ranking(),
    spectators: [...clients].filter(c => c.role === 'watch').length,
    mode: game.mode,
    modeName: MODES[game.mode],
    question: cur && (game.phase === 'question' || game.phase === 'reveal')
      ? { id: cur.q.id, topic: cur.q.topic, text: cur.q.text, open: cur.open,
          readMs: cur.readMs, waitMs: Math.max(0, cur.openAt - Date.now()) } : null,
    reveal: null,
    history: game.phase === 'finished' ? game.history : null,
    joinUrls,
  };
  if (cur && game.phase === 'reveal') s.reveal = revealInfo(cur);
  if (client.role === 'player') {
    const p = players.get(client.playerId);
    if (p) {
      const mine = cur && cur.answers.get(p.id);
      s.me = { id: p.id, name: p.name, icon: p.icon, avatar: p.avatar, color: p.color, score: p.score,
        choice: mine ? mine.choice : null, correct: mine ? mine.correct : null,
        outcome: cur && game.phase === 'reveal' ? outcomeOf(cur, p.id) : null };
    }
  }
  if (client.role === 'host') s.host = true;
  return s;
}

// 本題結束時，每位玩家各自的結果（玩家頁依此顯示不同畫面）
//   win 搶答成功｜wrong 答錯｜late-right 也答對但慢了一步｜late-wrong 慢了一步又答錯
//   slow 沒按、被別人搶先｜none 沒按、也沒人答對
function outcomeOf(cur, id) {
  const a = cur.answers.get(id);
  if (a) return cur.winner === id ? 'win' : a.correct ? 'late-right' : 'wrong';
  const l = cur.late.get(id);
  if (l) return l.correct ? 'late-right' : 'late-wrong';
  return cur.winner ? 'slow' : 'none';
}

function revealInfo(cur) {
  const winner = cur.winner && players.get(cur.winner);
  return {
    answer: cur.q.answer, explanation: cur.q.explanation,
    source: cur.q.source, location: cur.q.location, url: cur.q.url,
    winner: winner ? { name: winner.name, icon: winner.icon, avatar: winner.avatar, color: winner.color } : null,
    endReason: cur.endReason,
    results: [...players.values()].sort((a, b) => a.order - b.order).map(p => {
      const a = cur.answers.get(p.id) || cur.late.get(p.id);
      const late = !cur.answers.has(p.id) && cur.late.has(p.id);
      return { name: p.name, icon: p.icon, avatar: p.avatar, color: p.color, outcome: outcomeOf(cur, p.id),
        choice: a ? a.choice : null, correct: a ? a.correct : null, late,
        delta: a && !late ? (a.correct ? 1 : -1) : 0 };
    }),
  };
}

function send(client) {
  client.write(JSON.stringify(snapshot(client)));
}
function broadcast() { for (const c of clients) send(c); }

// ---------------------------------------------------------------- 遊戲流程
function askQuestion() {
  for (const p of players.values()) p.shown = p.score;
  const q = game.order[game.index];
  const wait = game.mode === 'listen' ? LEAD_MS + readMs(q) + PAD_MS : 0;
  game.current = { q, answers: new Map(), late: new Map(), winner: null, endReason: null, endedAt: 0,
    open: wait === 0, openAt: Date.now() + wait, readMs: wait };
  game.phase = 'question';
  clearTimeout(game.openTimer);
  if (wait) {
    const cur = game.current;
    game.openTimer = setTimeout(() => {
      if (game.current !== cur || game.phase !== 'question') return;
      cur.open = true;
      log(`第 ${game.index + 1} 題　題目唸完，開放搶答`);
      broadcast();
    }, wait);
  }
  broadcast();
}

function endQuestion(reason) {
  const cur = game.current;
  if (game.phase !== 'question') return;
  clearTimeout(game.openTimer);
  cur.endReason = reason;
  cur.endedAt = Date.now();      // correct 有人答對｜nobody 線上玩家都答錯｜host 主持人結束
  log(`第 ${game.index + 1} 題結束（${{ correct: '有人答對', nobody: '沒有人答對', host: '主持人結束' }[reason]}）`);
  game.phase = 'reveal';
  // 依作答先後更新「到達目前分數的時間」：同一題裡越晚作答的越新，排在同名次的最前面
  for (const id of cur.answers.keys()) {
    const p = players.get(id);
    if (p && p.shown !== p.score) p.since = ++reachSeq;
  }
  for (const p of players.values()) p.shown = p.score;
  const winner = cur.winner && players.get(cur.winner);
  game.history.push({ index: game.index + 1, text: cur.q.text, answer: cur.q.answer,
    winner: winner ? winner.name : null });
  broadcast();
}

// 所有在線玩家都作答了卻沒人答對，本題就結束
function checkAllAnswered() {
  if (game.phase !== 'question') return;
  const online = [...players.values()].filter(p => p.conns > 0);
  if (online.length && online.every(p => game.current.answers.has(p.id))) endQuestion('nobody');
}

const actions = {
  // ---- 玩家
  join({ name }) {
    name = String(name ?? '').trim().replace(/\s+/g, ' ');
    if (game.phase !== 'lobby') return [409, '比賽已經開始，現在只能觀戰。'];
    if (!name) return [400, '請輸入名字。'];
    if ([...name].length > NAME_MAX) return [400, `名字最多 ${NAME_MAX} 個字。`];
    if (players.size >= MAX_PLAYERS) return [409, `玩家已滿（最多 ${MAX_PLAYERS} 人），請改為觀戰。`];
    if ([...players.values()].some(p => p.name.toLowerCase() === name.toLowerCase())) return [409, '這個名字已經有人使用，請換一個。'];
    const used = new Set([...players.values()].map(p => p.icon));
    const look = ICONS.find(i => !used.has(i.icon));
    const p = { id: randomUUID().slice(0, 8), token: randomUUID(), name, ...look,
      score: 0, shown: 0, since: 0, order: joinSeq++, conns: 0 };
    players.set(p.id, p);
    log(`${p.name} 加入（${players.size} 人）`);
    broadcast();
    return [200, { token: p.token, id: p.id }];
  },
  leave({ token }) {
    const p = byToken(token);
    if (!p) return [200, { ok: true }];
    if (game.phase !== 'lobby') return [409, '比賽進行中不能退出；關閉頁面即可，分數會保留在排行榜。'];
    players.delete(p.id);
    for (const c of clients) if (c.playerId === p.id) c.end();
    broadcast();
    return [200, { ok: true }];
  },
  answer({ token, index, choice }) {
    const p = byToken(token);
    if (!p) return [404, '找不到這位玩家，請重新加入。'];
    if (choice !== '是' && choice !== '否') return [400, '答案只能是「是」或「否」。'];
    const cur = game.current;
    // 本題剛結束時才到的按鍵（網路上晚了一點）：記為「慢了一步」，不計分，但讓大家看到
    if (game.phase === 'reveal' && Number(index) === game.index + 1 && Date.now() - cur.endedAt < LATE_MS
        && !cur.answers.has(p.id) && !cur.late.has(p.id)) {
      const correct = choice === cur.q.answer;
      cur.late.set(p.id, { choice, correct });
      log(`第 ${game.index + 1} 題　${p.name} 按「${choice}」${correct ? '答對' : '答錯'}，但慢了一步`);
      broadcast();
      return [200, { correct, late: true }];
    }
    if (game.phase !== 'question' || Number(index) !== game.index + 1) return [409, '本題已經結束。'];
    if (!cur.open) return [409, '還在唸題目，唸完才能搶答。'];   // 不算作答，可以再按
    if (cur.answers.has(p.id)) return [409, '每題只能作答一次。'];
    // Node 一次只處理一個請求，所以先到伺服器的作答就是先答
    const correct = choice === cur.q.answer;
    cur.answers.set(p.id, { choice, correct });
    log(`第 ${game.index + 1} 題　${p.name} 按「${choice}」${correct ? '答對' : '答錯'}`);
    p.score += correct ? 1 : -1;
    if (correct && !cur.winner) {
      cur.winner = p.id;
      endQuestion('correct');
    } else {
      // 答錯只通知本人：其他人的畫面不能有任何變化，否則就能推出答案
      for (const c of clients) if (c.playerId === p.id) send(c);
      checkAllAnswered();
    }
    return [200, { correct }];
  },

  // ---- 主持人
  start({ count, mode }) {
    if (game.phase !== 'lobby') return [409, '比賽已經開始。'];
    if (!players.size) return [409, '至少要有 1 位玩家才能開始。'];
    const n = Number(count);
    game.count = Number.isInteger(n) && n > 0 ? Math.min(n, QUESTIONS.length) : game.count;
    if (mode !== undefined && !MODES[mode]) return [400, '玩法只能是 free（可以搶先）或 listen（聽完再搶）。'];
    if (mode) game.mode = mode;
    game.order = shuffle(QUESTIONS).slice(0, game.count);
    game.index = 0;
    game.history = [];
    log(`比賽開始：${players.size} 位玩家，${game.order.length} 題，玩法「${MODES[game.mode]}」`);
    askQuestion();
    return [200, { ok: true }];
  },
  end() {
    if (game.phase !== 'question') return [409, '目前沒有進行中的題目。'];
    endQuestion('host');
    return [200, { ok: true }];
  },
  next() {
    if (game.phase !== 'reveal') return [409, '請先結束本題。'];
    game.index++;
    if (game.index >= game.order.length) { game.phase = 'finished'; broadcast(); }
    else askQuestion();
    return [200, { ok: true }];
  },
  finish() {
    if (game.phase === 'lobby' || game.phase === 'finished') return [409, '比賽沒有在進行。'];
    if (game.phase === 'question') endQuestion('host');
    game.phase = 'finished';
    broadcast();
    return [200, { ok: true }];
  },
  reset() {
    // 回到等待加入：分數歸零，離線的玩家移除，在線的玩家保留
    for (const p of [...players.values()]) {
      if (p.conns === 0) players.delete(p.id);
      else p.score = p.shown = p.since = 0;
    }
    clearTimeout(game.openTimer);
    Object.assign(game, { phase: 'lobby', order: [], index: -1, current: null, history: [] });
    broadcast();
    return [200, { ok: true }];
  },
  kick({ id }) {
    if (game.phase !== 'lobby') return [409, '只有在等待加入時才能移除玩家。'];
    const p = players.get(id);
    if (!p) return [404, '找不到這位玩家。'];
    players.delete(id);
    for (const c of clients) if (c.playerId === id) c.bye('主持人已將你移出，請重新加入。');
    broadcast();
    return [200, { ok: true }];
  },
};
const HOST_ACTIONS = new Set(['start', 'end', 'next', 'finish', 'reset', 'kick']);

// ---------------------------------------------------------------- HTTP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg' };

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(typeof body === 'string' ? { error: body } : body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 10_000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------- 即時連線
// 每個連線是一個 client：{ role, playerId, write(text), bye(message), end() }
// 瀏覽器用 WebSocket（/ws）；也保留 Server-Sent Events（/events）給測試程式與舊頁面。
// 瀏覽器對同一個網址最多同時開 6 條一般連線，SSE 會佔用它們；WebSocket 不受這個限制，
// 所以同一台電腦開很多分頁（例如展示模式的 4 位玩家、1 位觀戰者和主持人頁）也不會卡住。

// 檢查角色與身分；失敗時回傳 [狀態碼, 訊息]
function authorize(url) {
  const role = url.searchParams.get('role');
  if (role === 'host') {
    if (url.searchParams.get('key') !== HOST_KEY) return { error: [403, '主持人金鑰不正確。'] };
    return { role };
  }
  if (role === 'player') {
    const p = byToken(url.searchParams.get('token'));
    if (!p) return { error: [404, '找不到這位玩家。'] };
    return { role, playerId: p.id };
  }
  if (role === 'watch') return { role };
  return { error: [400, '未知的角色。'] };
}

function attach(client) {
  const p = client.playerId && players.get(client.playerId);
  if (p) p.conns++;
  clients.add(client);
  broadcast();   // 新連線馬上拿到目前完整戰況（中途進來的觀戰者也一樣）
}

function detach(client) {
  if (!clients.delete(client)) return;
  const p = client.playerId && players.get(client.playerId);
  if (p) {
    p.conns--;
    // 重新整理頁面會短暫斷線，等幾秒再判斷是否所有在線玩家都已作答
    setTimeout(checkAllAnswered, 5000);
  }
  broadcast();
}

function openEvents(req, res, url) {
  const auth = authorize(url);
  if (auth.error) return json(res, ...auth.error);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  const client = {
    ...auth,
    write: text => res.write(`data: ${text}\n\n`),
    bye: msg => { res.write(`event: bye\ndata: ${JSON.stringify(msg)}\n\n`); res.end(); },
    end: () => res.end(),
  };
  const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
  req.on('close', () => { clearInterval(ping); detach(client); });
  attach(client);
}

// 最小的 WebSocket 伺服器（RFC 6455）：只送文字訊息，處理瀏覽器送來的 close 與 ping
function wsFrame(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}
function wsCloseFrame(code, reason = '') {
  const r = Buffer.from(reason);
  const b = Buffer.alloc(2 + r.length);
  b.writeUInt16BE(code, 0); r.copy(b, 2);
  return wsFrame(0x8, b);
}

function openSocket(req, socket) {
  const url = new URL(req.url, 'http://localhost');
  const key = req.headers['sec-websocket-key'];
  if (url.pathname !== '/ws' || !key || String(req.headers.upgrade).toLowerCase() !== 'websocket') return socket.destroy();
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
    + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);

  const auth = authorize(url);
  // 自訂關閉代碼：4403 金鑰錯誤、4404 找不到玩家、4400 其他
  if (auth.error) { socket.end(wsCloseFrame(4000 + auth.error[0], 'denied')); return; }

  const write = text => { if (!socket.destroyed) socket.write(wsFrame(0x1, Buffer.from(text))); };
  const client = {
    ...auth,
    write,
    bye: msg => { write(JSON.stringify({ bye: msg })); socket.end(wsCloseFrame(1000)); },
    end: () => socket.end(wsCloseFrame(1000)),
  };

  // 解析瀏覽器送來的訊框（會加遮罩）；只需要處理 close 與 ping
  let buf = Buffer.alloc(0);
  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0] & 0x0f;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 0x80;
      const total = off + (masked ? 4 : 0) + len;
      if (buf.length < total) return;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      const data = Buffer.from(buf.subarray(total - len, total));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      buf = buf.subarray(total);
      if (opcode === 0x8) { socket.end(wsCloseFrame(1000)); return; }
      if (opcode === 0x9) socket.write(wsFrame(0xA, data));
    }
  });
  const ping = setInterval(() => { if (!socket.destroyed) socket.write(wsFrame(0x9)); }, 25_000);
  const done = () => { clearInterval(ping); detach(client); };
  socket.on('close', done);
  socket.on('error', () => socket.destroy());
  attach(client);
}

function serveStatic(res, pathname) {
  if (pathname === '/solo/questions.js') {
    // 個人練習只拿到題目，不含答案與解析；作答後再向 /api/solo/answer 查詢
    const list = QUESTIONS.map(({ id, topic, text }) => ({ id, topic, text }));
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-store' });
    return res.end('window.QUESTIONS = ' + JSON.stringify(list) + ';\n');
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = normalize(join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC + sep)) return json(res, 403, '禁止存取。');
  try {
    if (!statSync(file).isFile()) throw new Error();
  } catch {
    if (!extname(pathname)) { res.writeHead(301, { Location: pathname + '/' }); return res.end(); }
    return json(res, 404, '找不到這個頁面。');
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/events' && req.method === 'GET') return openEvents(req, res, url);
    if (url.pathname === '/api/status' && req.method === 'GET') {
      return json(res, 200, { phase: game.phase, players: players.size, maxPlayers: MAX_PLAYERS,
        canJoin: game.phase === 'lobby' && players.size < MAX_PLAYERS, index: game.index + 1, total: game.order.length, mode: game.mode, demo: DEMO });
    }
    if (url.pathname === '/api/solo/answer' && req.method === 'GET') {
      const q = QUESTIONS.find(x => x.id === Number(url.searchParams.get('id')));
      if (!q) return json(res, 404, '找不到這一題。');
      // 多人 PK 進行中，還沒公布的題目不能從個人練習查答案
      const pending = game.phase === 'question' ? game.order.slice(game.index)
        : game.phase === 'reveal' ? game.order.slice(game.index + 1) : [];
      if (pending.includes(q)) return json(res, 409, '這一題正在多人 PK 中使用，比賽結束後再練習。');
      const { answer, explanation, source, location, url: link } = q;
      return json(res, 200, { answer, explanation, source, location, url: link });
    }
    if (url.pathname === '/api/host/peek' && req.method === 'GET') {
      // 只有展示模式才開放：讓電腦模擬玩家依設定的正確率作答
      if (!DEMO) return json(res, 404, '只有展示模式（node server.js --demo）才能使用。');
      if (url.searchParams.get('key') !== HOST_KEY) return json(res, 403, '主持人金鑰不正確。');
      if (game.phase !== 'question') return json(res, 409, '目前沒有進行中的題目。');
      return json(res, 200, { index: game.index + 1, answer: game.current.q.answer });
    }
    if (url.pathname === '/api/me' && req.method === 'GET') {
      const p = byToken(url.searchParams.get('token'));
      return p ? json(res, 200, { id: p.id, name: p.name }) : json(res, 404, '找不到這位玩家。');
    }
    const m = url.pathname.match(/^\/api\/(host\/)?([a-z]+)$/);
    if (m && req.method === 'POST') {
      const [, isHost, name] = m;
      if (!actions[name] || Boolean(isHost) !== HOST_ACTIONS.has(name)) return json(res, 404, '沒有這個動作。');
      const body = await readBody(req);
      if (isHost && body.key !== HOST_KEY) return json(res, 403, '主持人金鑰不正確。');
      const [status, result] = actions[name](body);
      return json(res, status, result);
    }
    if (req.method === 'GET') return serveStatic(res, url.pathname);
    json(res, 405, '不支援這個方法。');
  } catch (e) {
    json(res, 400, '請求格式錯誤。');
  }
});

server.on('upgrade', openSocket);

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  joinUrls = ips.map(ip => `http://${ip}:${PORT}/`);
  console.log(`\nAI 熟不熟｜伺服器版已啟動（題庫 ${QUESTIONS.length} 題）\n`);
  console.log('玩家與觀戰者請開啟：');
  console.log(`  本機      http://localhost:${PORT}/`);
  for (const ip of ips) console.log(`  其他電腦  http://${ip}:${PORT}/`);
  console.log('\n主持人頁面（請勿公開這個網址）：');
  console.log(`  http://localhost:${PORT}/watch.html?key=${HOST_KEY}\n`);
  if (DEMO) {
    const demoUrl = `http://localhost:${PORT}/demo.html?key=${HOST_KEY}`;
    console.log('展示模式：4 位電腦模擬玩家、1 個觀戰牆、1 個主持人畫面，自動進行比賽');
    console.log(`  ${demoUrl}\n`);
    const opener = process.platform === 'darwin' ? ['open', [demoUrl]]
      : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', demoUrl]]
      : ['xdg-open', [demoUrl]];
    // NO_OPEN=1 時不自動開瀏覽器（例如在沒有螢幕的電腦上執行）
    if (!process.env.NO_OPEN) try { spawn(opener[0], opener[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
    catch { /* 無法自動開啟就請使用者手動開 */ }
  }
});
