// AI 熟不熟｜多人搶答伺服器（裁判）。只用 Node.js 內建模組：node server.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const PORT = +process.env.PORT || 3000;
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(3).toString('hex');
const PUBLIC = path.join(__dirname, 'public');

// ---- 題庫（答案只留在伺服器） ----
function parseCSV(t) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}
const [head, ...rows] = parseCSV(fs.readFileSync(path.join(__dirname, 'questions.csv'), 'utf8').replace(/^\uFEFF/, ''));
const BANK = rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));

// ---- 比賽狀態 ----
const game = { phase: 'lobby', deck: [], index: -1, count: 10 };
const players = new Map();   // token -> { name, score, joinedAt, online, answer }
const clients = new Set();   // SSE 連線 { res, role, token }

function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function current() { return game.deck[game.index]; }

// 依角色組出要送出的狀態：題目只有題號、主題、題目，沒有答案
function view(role, token) {
  const q = current();
  const v = {
    role, phase: game.phase, count: game.deck.length || game.count,
    index: game.index,
    question: q && game.phase === 'question' ? { id: +q.題號, topic: q.主題, text: q.題目 } : null,
    players: [...players.values()].map(p => ({ name: p.name, score: p.score, online: p.online, answered: !!p.answer })),
    canJoin: game.phase === 'lobby',
  };
  if (role === 'player') { const me = players.get(token); v.me = me ? { name: me.name, score: me.score, answer: me.answer } : null; }
  return v;
}
function send(c) { c.res.write(`data: ${JSON.stringify(view(c.role, c.token))}\n\n`); }
function broadcast() { for (const c of clients) send(c); }
function log(...a) { console.log(new Date().toLocaleTimeString('zh-TW', { hour12: false }), ...a); }

// ---- HTTP ----
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }
function body(req) { return new Promise(r => { let s = ''; req.on('data', d => s += d); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); }); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/events' || p === '/api/state') {
    const role = url.searchParams.get('role') || 'watch';
    const token = url.searchParams.get('token');
    if (role === 'host' && url.searchParams.get('key') !== HOST_KEY) return json(res, 403, { error: '主持人金鑰不對' });
    if (role === 'player' && !players.has(token)) return json(res, 404, { error: '找不到這位玩家，請重新加入' });
    if (p === '/api/state') return json(res, 200, view(role, token));
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const c = { res, role, token };
    clients.add(c);
    if (role === 'player') players.get(token).online = true;
    broadcast();
    req.on('close', () => {
      clients.delete(c);
      if (role === 'player' && players.has(token) && ![...clients].some(x => x.token === token)) { players.get(token).online = false; broadcast(); }
    });
    return;
  }

  if (req.method === 'POST' && p.startsWith('/api/')) {
    const b = await body(req);
    if (p === '/api/join') {
      const name = String(b.name || '').trim().slice(0, 12);
      if (!name) return json(res, 400, { error: '請輸入名字' });
      if (game.phase !== 'lobby') return json(res, 409, { error: '比賽已經開始，只能觀戰' });
      if ([...players.values()].some(x => x.name === name)) return json(res, 409, { error: '這個名字已經有人用了' });
      const token = crypto.randomBytes(8).toString('hex');
      players.set(token, { name, score: 0, joinedAt: Date.now(), online: false, answer: null });
      log('加入', name); broadcast();
      return json(res, 200, { token });
    }
    if (p === '/api/answer') {
      const me = players.get(b.token);
      if (!me) return json(res, 404, { error: '找不到這位玩家' });
      if (game.phase !== 'question') return json(res, 409, { error: '現在不能作答' });
      if (b.choice !== '是' && b.choice !== '否') return json(res, 400, { error: '只能回答是或否' });
      if (me.answer) return json(res, 409, { error: '這題已經作答' });
      me.answer = b.choice;   // 先只記錄；搶答與計分規則下一步再加
      log(me.name, '第', game.index + 1, '題按了', b.choice); broadcast();
      return json(res, 200, { ok: true });
    }
    if (p.startsWith('/api/host/')) {
      if (b.key !== HOST_KEY) return json(res, 403, { error: '主持人金鑰不對' });
      const act = p.slice(10);
      if (act === 'start') {
        if (game.phase !== 'lobby') return json(res, 409, { error: '比賽已經開始' });
        if (players.size === 0) return json(res, 409, { error: '還沒有玩家加入' });
        game.count = Math.min(+b.count || 10, BANK.length);
        game.deck = shuffle(BANK).slice(0, game.count);
        game.index = 0; game.phase = 'question';
        for (const x of players.values()) x.answer = null;
        log('比賽開始，共', game.count, '題'); broadcast();
        return json(res, 200, { ok: true });
      }
      if (act === 'next') {
        if (game.phase !== 'question') return json(res, 409, { error: '比賽還沒開始' });
        for (const x of players.values()) x.answer = null;
        if (game.index + 1 >= game.deck.length) { game.phase = 'over'; log('比賽結束'); }
        else { game.index++; log('第', game.index + 1, '題'); }
        broadcast();
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: '沒有這個動作' });
    }
    return json(res, 404, { error: '沒有這個網址' });
  }

  // 靜態檔案
  let file = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : decodeURIComponent(p)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('找不到檔案'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(x => x && x.family === 'IPv4' && !x.internal).map(x => x.address);
  console.log('\n玩家與觀戰者請開啟：');
  console.log(`  本機      http://localhost:${PORT}/`);
  for (const ip of ips) console.log(`  其他電腦  http://${ip}:${PORT}/`);
  console.log('\n主持人頁面（請勿公開這個網址）：');
  console.log(`  http://localhost:${PORT}/watch.html?key=${HOST_KEY}\n`);
});
