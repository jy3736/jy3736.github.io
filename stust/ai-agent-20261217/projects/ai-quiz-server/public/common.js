// 大廳、玩家、觀戰頁、展示頁共用的小工具
const $ = id => document.getElementById(id);
const num = n => (n < 0 ? '−' + -n : String(n));   // 負分用全形減號
const PARAMS = new URLSearchParams(location.search);

// ---------- 玩家身分 ----------
// 存在 sessionStorage：每個分頁各自一個玩家，同一台電腦可以開多個分頁、用不同名字加入；
// 重新整理同一個分頁仍會回到原本的玩家。網址帶 ?seat=… 時（展示頁的 iframe）再用座位區分。
const TOKEN_KEY = 'ai-quiz-token' + (PARAMS.get('seat') ? '-' + PARAMS.get('seat') : '');
const Token = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: t => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `連線錯誤（${res.status}）`);
  return data;
}

// 建立文字節點，避免把玩家名字當成 HTML
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') Object.assign(e.style, v);
    else if (k.startsWith('--')) e.style.setProperty(k, v);
    else e[k] = v;
  }
  e.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return e;
}

// 連到伺服器的即時更新（WebSocket），斷線會自動重連。
// 例：connect('/ws?role=watch', { onState, onStatus, onBye, onDenied })
// 用 WebSocket 而不用 Server-Sent Events：瀏覽器對同一個網址最多 6 條一般連線，
// 同一台電腦開很多分頁時 SSE 會卡住，WebSocket 不會。
function connect(path, { onState, onStatus, onBye, onDenied }) {
  let ws = null, stopped = false, retry = 0;
  const open = () => {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + path);
    ws.onopen = () => onStatus && onStatus(true);
    ws.onmessage = e => {
      const d = JSON.parse(e.data);
      if (d && d.bye !== undefined) { stopped = true; onBye && onBye(d.bye); }
      else onState(d);
    };
    ws.onclose = e => {
      if (stopped) return;
      onStatus && onStatus(false);
      // 4403 主持人金鑰錯誤、4404 找不到玩家：不要一直重連
      if (e.code === 4403 || e.code === 4404 || e.code === 4400) { stopped = true; onDenied && onDenied(e.code); return; }
      retry = setTimeout(open, 2000);
    };
  };
  open();
  return { close() { stopped = true; clearTimeout(retry); if (ws) ws.close(); } };
}

// ---------- 聲音 ----------
// 網址帶 ?mute 時完全不出聲（展示頁裡的小畫面由外層統一播放聲音）
const QUIET = PARAMS.has('mute');
const fx = name => { if (!QUIET && window.Sound) Sound.play(name); };
const voice = (...ids) => { if (!QUIET && window.Sound) Sound.say(...ids); };

// 右上角的聲音開關；瀏覽器規定要先點一下畫面才能出聲
function setupSoundToggle(btn) {
  if (!btn || !window.Sound) return;
  if (QUIET) { btn.hidden = true; return; }
  let unlocked = false;
  const sync = () => {
    const m = Sound.get().muted;
    btn.textContent = m ? '🔇' : unlocked ? '🔊' : '🔈 點我開啟聲音';
    btn.title = m ? '開啟聲音' : '關閉聲音';
  };
  btn.addEventListener('click', () => {
    Sound.unlock();
    if (!unlocked) { unlocked = true; Sound.set({ muted: false }); fx('pop'); }
    else Sound.set({ muted: !Sound.get().muted });
    sync();
  });
  // 任何一次點擊（例如按加入）都算解鎖
  document.addEventListener('pointerdown', () => { Sound.unlock(); if (!unlocked) { unlocked = true; sync(); } }, { once: true });
  sync();
}

// 觀戰牆與展示頁：依「公開事件」出聲。答錯不會產生公開事件，所以聲音不會洩漏答案。
function announce(prev, s) {
  if (!prev) return;
  const order = r => r.map(x => x.id).join();
  if (s.phase === 'lobby' && s.ranking.length > prev.ranking.length) fx('pop');
  if (s.phase === 'question' && (prev.phase !== 'question' || prev.index !== s.index)) {
    fx(s.index === 1 ? 'start' : 'go');
    // 可以搶先：先說「比賽開始／新題目，搶答開始」；聽完再搶：先說「請聽題」。接著唸出題目
    // （題目語音和個人練習共用 solo/assets/voice/q/）
    const lead = s.mode === 'listen' ? 'listen' : s.index === 1 ? 'start' : 'question';
    if (!QUIET && window.Sound && s.question) Sound.sayInOrder(lead, `solo/assets/voice/q/${s.question.id}.mp3`);
  }
  if (opened(prev, s)) fx('open');            // 唸完題目：只用特殊音效提示可以搶答
  if (s.phase === 'reveal' && prev.phase === 'question') {
    if (s.reveal.winner) { fx('right'); setTimeout(() => voice('someone'), 300); }
    else if (s.reveal.endReason === 'nobody') { fx('wrong'); setTimeout(() => voice('allwrong'), 300); }   // 全部答錯
    else { fx('wrong'); setTimeout(() => voice('nobody'), 300); }
    if (order(s.ranking) !== order(prev.ranking)) setTimeout(() => fx('swoosh'), 650);
  }
  if (s.phase === 'finished' && prev.phase !== 'finished') {
    fx('fanfare'); setTimeout(() => voice('end'), 700); confetti(40);
  }
}

// 玩家的卡通頭像（assets/avatars/*.svg）
function avatar(r, className = 'avatar') {
  return el('span', { className, '--c': r.color, title: r.name },
    r.avatar ? el('img', { src: `assets/avatars/${r.avatar}.svg`, alt: '', draggable: false }) : r.icon);
}

// 「聽完再搶」：這次狀態是不是剛開放搶答
function opened(prev, s) {
  return prev && s.phase === 'question' && prev.phase === 'question' && prev.index === s.index
    && prev.question && !prev.question.open && s.question.open;
}

const MODE_TEXT = { free: '⚡ 可以搶先', listen: '👂 聽完再搶' };
const MODE_HINT = { free: '題目一出現就能搶答', listen: '題目唸完才能搶答' };

// 題目卡下方的狀態列：「聽完再搶」唸題中顯示進度條，開放後顯示搶答中
function readingBar(s) {
  const q = s.question;
  if (s.phase !== 'question' || q.open) return null;
  const bar = el('span', { className: 'readbar' }, el('i'));
  const done = q.readMs ? 1 - q.waitMs / q.readMs : 0;
  bar.firstChild.animate([{ width: done * 100 + '%' }, { width: '100%' }], { duration: q.waitMs, fill: 'forwards' });
  return el('div', { className: 'reading' }, el('span', {}, '🔈 聽題中…唸完才能搶答'), bar);
}

// 下拉選單設定值（沒有這個選項就補上）
function setSelect(sel, v) {
  v = String(v);
  if (![...sel.options].some(o => o.value === v)) {
    sel.append(new Option(v, v));
    if (/^\d+$/.test(v)) [...sel.options].sort((a, b) => a.value - b.value).forEach(o => sel.append(o));
  }
  sel.value = v;
}

// 彩帶（樣式在 solo/style.css 的 .confetti）
function confetti(amount = 26) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let box = document.querySelector('.confetti');
  if (!box) { box = el('div', { className: 'confetti' }); box.setAttribute('aria-hidden', 'true'); document.body.append(box); }
  const bits = ['❄️', '⭐', '🎉', '✨', '🎄', '⛄'];
  for (let i = 0; i < amount; i++) {
    const s = el('span', {}, bits[i % bits.length]);
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDelay = Math.random() * 0.35 + 's';
    s.style.animationDuration = 1.2 + Math.random() * 0.9 + 's';
    s.style.fontSize = 16 + Math.random() * 18 + 'px';
    s.style.setProperty('--drift', (Math.random() * 120 - 60) + 'px');
    box.append(s);
    setTimeout(() => s.remove(), 2600);
  }
}

// ---------- 排行榜：一個名次一排，分數每排只寫一次 ----------
// 每位玩家是固定大小的小方塊（頭像＋名字）；名次改變時，小方塊移到新的一排（FLIP 動畫），大小不變。
// 伺服器已排好順序：同一排裡，最近才到這個分數的人在最前面。
const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };
function renderBoard(ol, ranking, { meId, kick } = {}) {
  const tokens = new Map([...ol.querySelectorAll('.token')].map(t => [t.dataset.id, t]));
  const before = new Map([...tokens].map(([id, t]) => [id, { rect: t.getBoundingClientRect(), score: Number(t.dataset.score), rank: Number(t.dataset.rank) }]));
  const oldScores = new Set([...ol.querySelectorAll('li.tier')].map(li => li.dataset.score));
  const tiers = [];
  for (const r of ranking) {
    if (!tiers.length || tiers[tiers.length - 1].rank !== r.rank) tiers.push({ rank: r.rank, score: r.score, list: [] });
    tiers[tiers.length - 1].list.push(r);
  }
  const lis = tiers.map(t => {
    const box = el('div', { className: 'tokens' });
    for (const r of t.list) {
      const tok = tokens.get(r.id) || el('div', { '--c': r.color });
      const old = before.get(r.id);
      tok.className = 'token' + (r.id === meId ? ' me' : '') + (r.online ? '' : ' off');
      tok.title = r.name + (r.online ? '' : '（離線）');
      tok.dataset.id = r.id;
      tok.dataset.rank = r.rank;
      tok.dataset.score = r.score;
      tok.replaceChildren(
        avatar(r),
        el('span', { className: 'name' }, r.name),
        kick ? el('button', { className: 'kick', type: 'button', title: '移除', textContent: '×', onclick: () => kick(r) }) : '',
      );
      if (old && old.score !== r.score) {
        const d = r.score - old.score;
        tok.append(el('span', { className: 'float ' + (d > 0 ? 'plus' : 'minus') }, (d > 0 ? '+' : '−') + Math.abs(d)));
        // 名次標籤只標「自己分數造成」的升降，別人超車造成的名次數字變化不標
        if (d > 0 && r.rank < old.rank) tok.append(el('span', { className: 'chg rise' }, '▲' + (old.rank - r.rank)));
        if (d < 0 && r.rank > old.rank) tok.append(el('span', { className: 'chg fall' }, '▼' + (r.rank - old.rank)));
      }
      box.append(tok);
    }
    const score = el('span', { className: 'score' + (oldScores.size && !oldScores.has(String(t.score)) ? ' bump' : '') }, num(t.score), el('small', {}, '分'));
    const li = el('li', { className: 'tier' },
      el('span', { className: 'rank' }, MEDAL[t.rank] ? el('span', { className: 'medal-ico' }, MEDAL[t.rank]) : String(t.rank)),
      score, box);
    li.dataset.rank = t.rank;
    li.dataset.score = t.score;
    return li;
  });
  ol.replaceChildren(...lis);
  if (!lis.length) ol.append(el('li', { className: 'empty' }, '還沒有玩家加入'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const tok of ol.querySelectorAll('.token')) {
    const old = before.get(tok.dataset.id);
    if (!old) continue;
    const now = tok.getBoundingClientRect();
    const dx = old.rect.left - now.left, dy = old.rect.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    const rising = dy > 1, falling = dy < -1;
    tok.style.zIndex = rising ? 3 : 1;
    const side = rising ? -14 : falling ? 14 : 0;   // 上下交換時一個往左、一個往右繞過對方
    tok.animate([
      { transform: `translate(${dx}px, ${dy}px)`, offset: 0 },
      { transform: `translate(${dx}px, ${dy}px)`, offset: .3 },
      { transform: `translate(${dx / 2 + side}px, ${dy / 2}px) scale(${rising ? 1.12 : falling ? .92 : 1})`, offset: .65 },
      { transform: 'none', offset: 1 },
    ], { duration: 1300, easing: 'cubic-bezier(.3,.7,.2,1)' }).finished.then(() => { tok.style.zIndex = ''; }, () => {});
    if (rising) tok.classList.add('rising');
  }
}

// 本題解析卡（答案、解析、來源、各玩家結果）
function renderReveal(box, rv) {
  const reason = rv.winner
    ? el('p', { className: 'verdict good' }, avatar(rv.winner, 'avatar inline'), ` ${rv.winner.name} 最先答對 +1`)
    : rv.endReason === 'nobody'
      ? el('p', { className: 'verdict bad allwrong' }, '😱 全軍覆沒！所有人都答錯，每人 −1')
      : el('p', { className: 'verdict bad' }, '主持人結束本題，沒有人答對');
  const link = el('a', { href: rv.url, target: '_blank', rel: 'noopener' }, rv.location || rv.url);
  box.replaceChildren(
    reason,
    el('h2', {}, '本題解析'),
    el('p', {}, '答案：', el('span', { className: 'answer-badge ' + rv.answer }, rv.answer)),
    el('p', { className: 'explain' }, rv.explanation),
    el('p', { className: 'source' }, '來源：', rv.source, '（', link, '）'),
    el('ul', { className: 'results' }, ...rv.results.map(r => el('li', {},
      avatar(r, 'avatar inline'), r.name,
      el('span', {}, r.choice ? `按「${r.choice}」${r.correct ? '答對' : '答錯'}${r.late ? '，但慢了一步 🐢' : ''}` : '沒按'),
      el('span', { className: 'd ' + (r.delta > 0 ? 'plus' : r.delta < 0 ? 'minus' : '') }, r.delta > 0 ? '+1' : r.delta < 0 ? '−1' : '分數不變'),
    ))),
  );
}

// 放在展示頁的小畫面裡時，換階段就自動捲到重點（解析卡、題目），讓觀眾不必手動捲動
const EMBEDDED = window.self !== window.top;
function followPhase(prev, s, targets, block = 'start') {
  if (!EMBEDDED || (prev && prev.phase === s.phase && prev.index === s.index)) return;
  const t = targets[s.phase];
  requestAnimationFrame(() => t ? t.scrollIntoView({ behavior: 'smooth', block }) : window.scrollTo({ top: 0, behavior: 'smooth' }));
}

const PHASE_TEXT = { lobby: '等待玩家加入', question: '搶答中', reveal: '公布本題', finished: '比賽結束' };
