// 展示模式：這一頁當主持人，自動推進比賽；畫面上放 4 位電腦模擬玩家、1 位觀戰者與主持人畫面（iframe）。
// 每位電腦玩家自己決定何時按、按什麼（見 play.js 的 botThink），所以每次展示的過程都不同。
(() => {
  const key = PARAMS.get('key') || '';
  const BOTS = [
    { name: '小安', skill: 0.85 },
    { name: '小晴', skill: 0.7 },
    { name: '阿哲', skill: 0.6 },
    { name: '小美', skill: 0.5 },
  ];
  const WAIT = { start: 3500, question: 25000, reveal: 7000, finished: 15000 };  // 各階段自動停留毫秒數

  let state = null;
  let auto = true;
  let timer = 0;
  let stageKey = '';
  let round = 0;          // 第幾局；玩法「輪流」時，單數局可以搶先、雙數局聽完再搶
  const ticker = [];

  setupSoundToggle($('soundBtn'));
  const fitGrid = () => document.documentElement.style.setProperty('--top', ($('top').offsetHeight + 34) + 'px');
  addEventListener('resize', fitGrid);
  fitGrid();

  api('/api/status').then(s => {
    if (!s.demo) $('introWarn').textContent = '伺服器不是用展示模式啟動，電腦玩家只能亂猜。建議改用 node server.js --demo 啟動。';
  }).catch(() => { $('introWarn').textContent = '連不上伺服器。'; });

  async function host(action, extra = {}) {
    try { await api('/api/host/' + action, { key, ...extra }); }
    catch (e) { log('⚠️ ' + e.message); }
  }

  function log(text) {
    ticker.unshift(text);
    ticker.length = Math.min(ticker.length, 5);
    $('ticker').replaceChildren(...ticker.map(t => el('span', {}, t)));
  }

  // ---------- 開始 ----------
  $('btnGo').addEventListener('click', async () => {
    Sound.unlock();
    Sound.set({ muted: false });
    $('intro').hidden = true;
    await host('reset');                       // 清掉上一場（離線的玩家會被移除）
    buildGrid();
    connect('/ws?role=host&key=' + encodeURIComponent(key), {
      onState: render,
      onDenied: () => log('⚠️ 主持人金鑰不正確，請用伺服器啟動時顯示的展示網址'),
    });
  });

  // 題數：展示頁與主持人畫面的選單保持一致（任一邊改，另一邊跟著改）
  function setCount(n) {
    const sel = $('count');
    n = String(n);
    if (![...sel.options].some(o => o.value === n)) {
      sel.append(new Option(n, n));
      [...sel.options].sort((a, b) => a.value - b.value).forEach(o => sel.append(o));
    }
    sel.value = n;
  }
  window.setDemoCount = setCount;
  window.setDemoMode = v => setSelect($('mode'), v);
  $('mode').addEventListener('change', () => {
    const m = $('mode').value;
    for (const f of document.querySelectorAll('iframe')) {
      try { f.contentWindow.setHostMode && m !== 'alt' && f.contentWindow.setHostMode(m); } catch { /* 略過 */ }
    }
  });
  // 這一局要用的玩法
  const modeFor = r => $('mode').value === 'alt' ? (r % 2 ? 'free' : 'listen') : $('mode').value;
  $('count').addEventListener('change', () => {
    for (const f of document.querySelectorAll('iframe')) {
      try { f.contentWindow.setHostCount && f.contentWindow.setHostCount($('count').value); } catch { /* 略過 */ }
    }
  });

  function cell(kind, title, note, src) {
    const frame = el('iframe', { title, loading: 'eager' });
    const c = el('section', { className: 'cell ' + kind },
      el('header', {}, title, el('small', {}, note)),
      el('div', { className: 'frame' }, frame));
    return { c, frame, src };
  }

  function buildGrid() {
    const grid = $('grid');
    const cells = [
      ...BOTS.map((b, i) => cell('player', `玩家 ${i + 1}`, `🤖 約 ${Math.round(b.skill * 100)}% 答對`,
        `play.html?bot=${b.skill}&name=${encodeURIComponent(b.name)}&seat=${i + 1}&key=${encodeURIComponent(key)}&mute`)),
      cell('watch', '觀戰者', '只能看，不能作答', 'watch.html?mute'),
      cell('watch', '主持人', '展示頁自動操作，也可以手動按', `watch.html?mute&count=${$('count').value}&mode=${modeFor(round + 1)}&key=` + encodeURIComponent(key)),
    ];
    grid.replaceChildren(...cells.map(x => x.c));
    // 觀戰者先進場；玩家一個一個加入，聽得到加入音效
    cells.filter(x => x.c.classList.contains('watch')).forEach(x => { x.frame.src = x.src; });
    cells.filter(x => x.c.classList.contains('player')).forEach((x, i) => setTimeout(() => { x.frame.src = x.src; }, 800 + i * 900));
  }

  // ---------- 主持人自動推進 ----------
  function render(s) {
    const prev = state;
    state = s;
    announce(prev, s);
    narrate(prev, s);
    $('phase').textContent = PHASE_TEXT[s.phase];
    $('progress').hidden = s.phase === 'lobby';
    $('progress').textContent = `第 ${s.index} / ${s.total} 題`;
    $('modeNow').hidden = s.phase === 'lobby';
    $('modeNow').textContent = MODE_TEXT[s.mode];
    schedule(s);
  }

  function schedule(s, force = false) {
    const online = s.ranking.filter(r => r.online).length;
    // 「聽完再搶」開放搶答時重新計時，唸題時間不算在每題的等待時間裡
    const k = `${s.phase}:${s.index}:${s.phase === 'lobby' ? online : ''}:${s.question ? s.question.open : ''}`;
    if (k === stageKey && !force) return;
    stageKey = k;
    clearTimeout(timer);
    if (!auto) return;
    const next = stepFor(s);
    if (next) timer = setTimeout(next.run, next.wait);
  }

  // 目前階段的「下一步」與要等多久
  function stepFor(s) {
    const online = s.ranking.filter(r => r.online).length;
    if (s.phase === 'lobby' && online >= BOTS.length) return { wait: WAIT.start, run: () => {
      round++;
      const mode = modeFor(round);
      for (const f of document.querySelectorAll('iframe')) {
        try { f.contentWindow.setHostMode && f.contentWindow.setHostMode(mode); } catch { /* 略過 */ }
      }
      host('start', { count: Number($('count').value), mode });
    } };
    if (s.phase === 'question' && !s.question.open) return null;                        // 聽題中，等開放
    if (s.phase === 'question') return { wait: WAIT.question, run: () => host('end') };   // 太久沒人答對就由主持人結束
    if (s.phase === 'reveal') return { wait: WAIT.reveal, run: () => host('next') };
    if (s.phase === 'finished') return { wait: WAIT.finished, run: () => host('reset') };
    return null;
  }

  // 上方跑馬燈：只說公開的事
  function narrate(prev, s) {
    if (!prev) return;
    const prevIds = new Set(prev.ranking.map(r => r.id));
    for (const r of s.ranking) if (!prevIds.has(r.id)) log(`${r.icon} ${r.name} 加入`);
    if (s.phase === 'question' && (prev.phase !== 'question' || prev.index !== s.index)) {
      log(s.index === 1 ? `🎬 比賽開始，共 ${s.total} 題，玩法：${MODE_TEXT[s.mode]}（${MODE_HINT[s.mode]}）` : `❓ 第 ${s.index} 題${s.mode === 'listen' ? '，聽題中' : ''}`);
    }
    if (opened(prev, s)) log(`🔔 第 ${s.index} 題唸完，開始搶答`);
    if (s.phase === 'reveal' && prev.phase === 'question') {
      log(s.reveal.winner ? `✅ ${s.reveal.winner.icon} ${s.reveal.winner.name} 最先答對`
        : s.reveal.endReason === 'nobody' ? '😱 全軍覆沒：大家都答錯，每人 −1' : '❌ 這題沒有人答對');
    }
    if (s.phase === 'finished' && prev.phase !== 'finished') {
      const top = s.ranking.filter(r => r.rank === 1).map(r => r.name).join('、');
      log(`🏆 冠軍：${top}，${WAIT.finished / 1000} 秒後重新開局`);
    }
    if (s.phase === 'lobby' && prev.phase === 'finished') log('🔁 重新開局');
  }

  // ---------- 控制列 ----------
  $('btnAuto').addEventListener('click', () => {
    auto = !auto;
    $('btnAuto').textContent = auto ? '⏸ 暫停自動進行' : '▶ 繼續自動進行';
    log(auto ? '▶ 繼續自動進行' : '⏸ 已暫停自動進行（電腦玩家仍會作答）');
    if (state) schedule(state, true);
  });
  $('btnNext').addEventListener('click', () => {
    if (!state) return;
    const next = stepFor(state);
    if (next) { clearTimeout(timer); next.run(); }
  });
  $('btnReset').addEventListener('click', () => host('reset'));
})();
