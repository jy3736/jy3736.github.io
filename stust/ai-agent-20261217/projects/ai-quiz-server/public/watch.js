// 觀戰牆：只接收，不能作答。網址帶 ?key=主持人金鑰 時，同一頁加上主持人控制列。
(() => {
  const key = new URLSearchParams(location.search).get('key');
  const isHost = Boolean(key);
  let state = null;
  let lastQuestion = '';
  setupSoundToggle($('soundBtn'));

  if (isHost) {
    document.title = 'AI 熟不熟｜主持人';
    $('brand').lastChild.textContent = 'AI 熟不熟｜主持人';
    $('hostbar').hidden = false;
  }

  const url = isHost ? '/ws?role=host&key=' + encodeURIComponent(key) : '/ws?role=watch';
  connect(url, {
    onState: render,
    onStatus: ok => {
      $('conn').textContent = ok ? '已連線' : '重新連線中…';
      $('conn').className = 'pill ' + (ok ? 'online' : 'offline');
    },
    onDenied: () => {
      $('hError').textContent = '主持人金鑰不正確，請使用伺服器啟動時顯示的網址。';
      $('conn').textContent = '未授權';
    },
  });

  function render(s) {
    const prev = state;
    state = s;
    announce(prev, s);
    $('phase').textContent = PHASE_TEXT[s.phase];
    $('viewers').textContent = `👀 ${s.spectators}`;
    $('progress').hidden = s.phase === 'lobby';
    $('progress').textContent = `第 ${s.index} / ${s.total} 題`;

    renderBoard($('board'), s.ranking, isHost && s.phase === 'lobby' ? { kick } : {});
    renderStage(s);
    $('revealCard').hidden = s.phase !== 'reveal';
    if (s.phase === 'reveal') renderReveal($('revealCard'), s.reveal);
    if (isHost) renderHostbar(s);
    // 在展示頁的小畫面裡：公布答案時收起題目卡，讓解析卡直接出現在排行榜旁邊，不必捲動
    if (EMBEDDED) $('stage').hidden = s.phase === 'reveal';
    followPhase(prev, s, {});
  }

  function renderStage(s) {
    const stage = $('stage');
    if (s.phase === 'lobby') {
      const urls = s.joinUrls.length ? s.joinUrls : [location.origin + '/'];
      stage.replaceChildren(
        el('div', { className: 'scene' }, el('img', { src: 'assets/tree.svg', alt: '' }), el('img', { src: 'assets/snowman.svg', alt: '', className: 'big' }), el('img', { src: 'assets/gift.svg', alt: '' })),
        el('h2', {}, '⛄ 等待玩家加入'),
        el('p', {}, '用手機或電腦開啟下面的網址，選「加入 PK」：'),
        ...urls.map(u => el('p', { className: 'joinurl' }, u)),
        el('p', {}, `目前 ${s.ranking.length} / ${s.maxPlayers} 位玩家。主持人按「開始比賽」後就不能再加入，只能觀戰。`),
      );
    } else if (s.phase === 'question' || s.phase === 'reveal') {
      const q = el('div', { className: 'question' }, s.question.text);
      if (s.question.text !== lastQuestion) { q.classList.add('enter'); lastQuestion = s.question.text; }
      stage.replaceChildren(
        el('span', { className: 'tag' }, s.question.topic), ' ', el('span', { className: 'tag mode-tag' }, MODE_TEXT[s.mode]),
        q,
        readingBar(s) || el('p', { className: 'notice' }, s.phase === 'question' ? '⏳ 搶答中・不限時' : '本題結束'),
      );
    } else if (s.phase === 'finished') {
      // 頒獎台：第 2、1、3 名由左到右
      const medal = ['', '🥇', '🥈', '🥉'];
      const podium = [1, 0, 2].map(i => s.ranking[i]).filter(Boolean).map(r => el('div', { className: 'step r' + Math.min(r.rank, 3), '--c': r.color },
        el('div', { className: 'who' }, avatar(r, 'avatar podium-ava'), el('span', {}, r.name)),
        el('div', { className: 'block' }, medal[Math.min(r.rank, 3)], el('b', {}, `${num(r.score)} 分`)),
      ));
      stage.replaceChildren(
        el('h2', {}, '🎉 比賽結束'),
        podium.length ? el('div', { className: 'podium' }, ...podium) : el('p', {}, '沒有玩家'),
        el('ol', { className: 'results' }, ...(s.history || []).map(h => el('li', {},
          `${h.index}. ${h.text}`,
          el('span', { className: 'd' }, `答案「${h.answer}」・${h.winner ? h.winner + ' 答對' : '沒人答對'}`),
        ))),
      );
    }
  }

  // ---------- 主持人 ----------
  // 題數選單：網址可帶 ?count=；比賽開始後顯示實際題數；放在展示頁裡時和展示頁的題數選單同步
  function setCount(n) {
    const sel = $('count');
    n = String(n);
    if (![...sel.options].some(o => o.value === n)) {
      sel.append(new Option(n, n));
      [...sel.options].sort((a, b) => a.value - b.value).forEach(o => sel.append(o));
    }
    sel.value = n;
  }
  window.setHostCount = setCount;
  window.setHostMode = v => setSelect($('mode'), v);
  if (PARAMS.get('mode')) setSelect($('mode'), PARAMS.get('mode'));
  $('mode').addEventListener('change', () => {
    try { if (EMBEDDED && parent.setDemoMode) parent.setDemoMode($('mode').value); } catch { /* 略過 */ }
  });
  if (PARAMS.get('count')) setCount(PARAMS.get('count'));
  $('count').addEventListener('change', () => {
    try { if (EMBEDDED && parent.setDemoCount) parent.setDemoCount($('count').value); } catch { /* 不同網站時略過 */ }
  });

  function renderHostbar(s) {
    if (s.phase !== 'lobby' && s.total) { setCount(s.total); setSelect($('mode'), s.mode); }
    $('mode').disabled = s.phase !== 'lobby';
    $('count').disabled = $('hStart').disabled = s.phase !== 'lobby' || !s.ranking.length;
    $('hEnd').disabled = s.phase !== 'question';
    $('hNext').disabled = s.phase !== 'reveal';
    $('hNext').textContent = s.phase === 'reveal' && s.index >= s.total ? '看最終排名' : '下一題';
    $('hFinish').disabled = s.phase === 'lobby' || s.phase === 'finished';
    $('hReset').disabled = s.phase === 'lobby';
  }
  async function host(action, extra = {}) {
    $('hError').textContent = '';
    try { await api('/api/host/' + action, { key, ...extra }); }
    catch (e) { $('hError').textContent = e.message; }
  }
  function kick(r) { host('kick', { id: r.id }); }
  $('hStart').addEventListener('click', () => host('start', { count: Number($('count').value), mode: $('mode').value }));
  $('hEnd').addEventListener('click', () => host('end'));
  $('hNext').addEventListener('click', () => host('next'));
  $('hFinish').addEventListener('click', () => host('finish'));
  $('hReset').addEventListener('click', () => host('reset'));
})();
