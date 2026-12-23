// 玩家頁：加入、搶答、看解析。判定與計分全部由伺服器決定，這裡只負責送出按鍵和顯示結果。
// 網址帶 ?bot=0.8&name=小安&key=… 時是「電腦模擬玩家」（展示模式用）：自動加入、隨機延遲後作答，
// 0.8 表示約八成答對。
(() => {
  const BOT = PARAMS.has('bot') ? Math.min(1, Math.max(0, Number(PARAMS.get('bot')) || 0.6)) : null;
  if (PARAMS.has('bot')) Token.clear();               // 電腦玩家每次都重新加入
  let token = Token.get();
  let es = null;
  let state = null;
  let prev = null;
  let sending = false;
  let botPlanned = 0;    // 電腦玩家已經安排作答的題號
  let botPending = null; // 電腦玩家排好、還沒按下的作答 { idx, at, timer }
  let shownOutcome = ''; // 目前結果畫面（避免同一個結果重播動畫）

  // 每種結果的畫面：圖示、標題、說明、分數變化
  const OUTCOME = {
    win:          { art: '👍', title: '搶答成功！',           delta: '+1',     cls: 'win' },
    wrong:        { art: '',   title: '你答錯了',             delta: '−1',     cls: 'wrong' },
    'late-right': { art: '🐢', title: '答對了，可惜慢了一步！', delta: '分數不變', cls: 'late' },
    'late-wrong': { art: '🐢', title: '慢了一步',             delta: '分數不變', cls: 'late' },
    slow:         { art: '🐌', title: '你太慢了！',           delta: '分數不變', cls: 'slow' },
    none:         { art: '⛄', title: '這題沒有人答對',        delta: '分數不變', cls: 'none' },
  };

  const buttons = [...document.querySelectorAll('.answer')];
  setupSoundToggle($('soundBtn'));
  if (BOT !== null) $('botBadge').hidden = false;

  async function start() {
    if (token) {
      try { await api('/api/me?token=' + encodeURIComponent(token)); return enterGame(); }
      catch { forget(); }
    }
    if (BOT !== null) return botJoin();
    showJoin();
  }

  function forget() { Token.clear(); token = null; }

  async function showJoin(message = '') {
    $('joinView').hidden = false;
    $('gameView').hidden = true;
    $('joinError').textContent = message;
    try {
      const s = await api('/api/status');
      $('joinForm').hidden = !s.canJoin;
      $('joinClosed').hidden = s.canJoin;
      if (!s.canJoin && s.phase === 'lobby') $('joinClosed').firstChild.textContent = '玩家已滿，現在只能觀戰。';
    } catch { $('joinError').textContent = '連不上伺服器。'; }
    $('name').focus();
  }

  async function join(name) {
    const r = await api('/api/join', { name });
    token = r.token;
    Token.set(token);
    fx('pop'); voice('join');
    enterGame();
  }

  $('joinForm').addEventListener('submit', async e => {
    e.preventDefault();
    try { await join($('name').value); }
    catch (err) {
      $('joinError').textContent = err.message;
      if (/觀戰/.test(err.message)) showJoin(err.message);
    }
  });

  function enterGame() {
    $('joinView').hidden = true;
    $('gameView').hidden = false;
    es = connect('/ws?role=player&token=' + encodeURIComponent(token), {
      onState: render,
      onStatus: ok => {
        $('conn').textContent = ok ? '已連線' : '重新連線中…';
        $('conn').className = 'pill ' + (ok ? 'online' : 'offline');
      },
      onBye: msg => { forget(); BOT !== null ? setTimeout(botJoin, 1500) : showJoin(msg); },
      onDenied: () => { forget(); BOT !== null ? setTimeout(botJoin, 1500) : showJoin('你的玩家身分已失效，請重新加入。'); },
    });
  }

  // 依狀態變化出聲（只有自己知道的結果，以及公開事件）
  function sounds(p, s) {
    if (!p) return;
    const me = s.me;
    if (s.phase === 'question' && (p.phase !== 'question' || p.index !== s.index)) {
      fx(s.index === 1 ? 'start' : 'go');
      voice(s.mode === 'listen' ? 'listen' : s.index === 1 ? 'start' : 'question');
    }
    if (opened(p, s)) fx('open');
    if (s.phase === 'question' && me.choice && !p.me.choice && !me.correct) { fx('wrong'); voice('wrong'); }
    if (s.phase === 'reveal' && p.phase === 'question') {
      const o = me.outcome;
      if (o === 'win') { fx('right'); voice('win', 'win2'); confetti(); }
      else if (o === 'slow') { fx('timeout'); voice('slow', 'lost'); }
      else if (o === 'late-right' || o === 'late-wrong') { fx('timeout'); voice('late'); }
      else if (o === 'none') { fx('wrong'); voice('nobody'); }
      else if (s.reveal.endReason === 'nobody') { fx('wrong'); voice('allwrong'); }   // 全軍覆沒
      else fx('timeout');                       // 答錯的人在按下時已經聽過答錯音效
    }
    // 剛結束時才到的按鍵（慢了一步）
    if (s.phase === 'reveal' && p.phase === 'reveal' && p.me.outcome !== me.outcome && me.outcome.startsWith('late')) { fx('timeout'); voice('late'); }
    if (s.phase === 'finished' && p.phase !== 'finished') {
      const mine = s.ranking.find(r => r.id === me.id);
      fx('fanfare');
      if (mine && mine.rank === 1) { setTimeout(() => voice('end-you'), 700); confetti(40); }
      else setTimeout(() => voice('end'), 700);
    }
  }

  function render(s) {
    prev = state;
    state = s;
    const me = s.me;
    if (!me) return;
    sounds(prev, s);
    // 自己的名次：用自己最新的分數，和其他人目前公開的分數比
    const others = s.ranking.filter(r => r.id !== me.id);
    const rank = 1 + others.filter(r => r.score > me.score).length;
    $('meWho').replaceChildren(avatar(me), el('b', {}, me.name));
    $('meRank').textContent = s.phase === 'lobby' ? '–' : `${rank} / ${s.ranking.length}`;
    $('meScore').textContent = num(me.score);

    $('lobbyCard').hidden = s.phase !== 'lobby';
    $('questionCard').hidden = !(s.phase === 'question' || s.phase === 'reveal');
    $('finishedCard').hidden = s.phase !== 'finished';

    if (s.question) {
      $('qInfo').textContent = `第 ${s.index} / ${s.total} 題｜${s.question.topic}`;
      if ($('qText').textContent !== s.question.text) {
        $('qText').textContent = s.question.text;
        $('qText').classList.remove('enter'); void $('qText').offsetWidth; $('qText').classList.add('enter');
      }
      $('questionCard').classList.toggle('ended', s.phase === 'reveal');
      const canAnswer = s.phase === 'question' && !me.choice && s.question.open;
      $('questionCard').classList.toggle('locked', s.phase === 'question' && !s.question.open);
      $('qMode').textContent = MODE_TEXT[s.mode];
      const rb = readingBar(s);
      $('qReading').replaceChildren(...(rb ? [rb] : []));
      $('qReading').style.visibility = rb ? 'visible' : 'hidden';   // 位置一直保留，按鈕才不會上下跳
      $('qReading').style.display = s.mode === 'listen' ? '' : 'none';  // 可以搶先時不需要留位置
      for (const b of buttons) {
        b.disabled = !canAnswer || sending;
        b.classList.toggle('picked', b.dataset.choice === me.choice);
      }
      const n = $('qNotice');
      if (s.phase === 'reveal') { n.textContent = '本題結束，等待主持人出下一題'; n.className = 'notice'; }
      else if (!s.question.open) { n.textContent = '先聽題目，唸完就可以按'; n.className = 'notice'; }
      else if (me.choice === null) { n.textContent = s.mode === 'listen' ? '開始搶答！不限時' : '不限時，等待搶答'; n.className = 'notice'; }
      else if (me.correct) { n.textContent = '答對 +1'; n.className = 'notice good'; }
      else { n.textContent = `你按「${me.choice}」答錯 −1，本題不能再作答，等待其他玩家`; n.className = 'notice bad'; }
    }
    renderOutcome(s);
    if (s.phase === 'finished') {
      $('finalMedal').textContent = rank === 1 ? '🏆' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '⛄';
      $('finalRank').textContent = `第 ${rank} 名・${num(me.score)} 分`;
      $('finalLead').textContent = `共 ${s.ranking.length} 位玩家。等主持人重新開局，或回大廳改玩個人練習。`;
    }
    if (BOT !== null) botThink(s);
  }

  // 結果畫面：答錯時馬上出現（只有自己看得到），本題結束時每個人依自己的結果顯示
  function renderOutcome(s) {
    const me = s.me;
    const key = s.phase === 'reveal' ? me.outcome : s.phase === 'question' && me.choice && !me.correct ? 'wrong' : '';
    const box = $('outcomeCard');
    box.hidden = !key;
    if (!key) { shownOutcome = ''; return; }
    // 特殊狀況：所有人都答錯（每人 −1），本題自動結束
    const allWrong = key === 'wrong' && s.phase === 'reveal' && s.reveal.endReason === 'nobody';
    const o = allWrong ? { ...OUTCOME.wrong, title: '全軍覆沒！' } : OUTCOME[key];
    const winner = s.reveal && s.reveal.winner;
    const mine = s.reveal && s.reveal.results.find(r => r.name === me.name);
    const sub = {
      win: '你是第一個答對的人',
      wrong: allWrong ? `所有人都答錯，每人 −1。正確答案是「${s.reveal.answer}」` :
        s.phase === 'reveal' ? `你按「${me.choice}」，正確答案是「${s.reveal.answer}」` : `你按「${me.choice}」，這題不能再按了，等其他人搶答`,
      'late-right': winner ? `${winner.name} 比你早一點按下` : '本題已經結束',
      'late-wrong': '而且這題答錯了，幸好太慢不扣分',
      slow: winner ? `${winner.name} 搶先答對了` : '下一題手要快一點',
      none: mine && mine.choice ? '' : '你沒有按，分數不變',
    }[key];
    $('oArt').textContent = o.art;
    $('oTitle').textContent = o.title;
    $('oSub').textContent = sub;
    $('oDelta').textContent = o.delta;
    $('oDelta').className = 'o-delta ' + (o.delta === '+1' ? 'plus' : o.delta === '−1' ? 'minus' : '');
    const tag = key + ':' + s.index;
    if (tag !== shownOutcome) {               // 新結果才重播進場動畫
      box.className = 'outcome ' + o.cls;
      void box.offsetWidth;
      box.classList.add('play');
      shownOutcome = tag;
    }
  }

  async function answer(choice) {
    if (!state || state.phase !== 'question' || state.me.choice || sending || !state.question.open) return;
    sending = true;
    buttons.forEach(b => b.disabled = true);
    try { await api('/api/answer', { token, index: state.index, choice }); }
    catch (e) { $('qNotice').textContent = e.message; $('qNotice').className = 'notice bad'; }
    finally { sending = false; }
  }
  for (const b of buttons) b.addEventListener('click', () => answer(b.dataset.choice));
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || BOT !== null) return;
    const k = e.key.toLowerCase();
    if (k === 'y' || k === 'arrowleft') answer('是');
    if (k === 'n' || k === 'arrowright') answer('否');
  });

  $('btnLeave').addEventListener('click', async () => {
    try { await api('/api/leave', { token }); es && es.close(); forget(); location.href = './'; }
    catch (e) { $('btnLeave').textContent = e.message; $('btnLeave').disabled = true; }
  });

  // ---------- 電腦模擬玩家（展示模式） ----------
  async function botJoin() {
    const base = PARAMS.get('name') || '電腦';
    for (let i = 0; i < 5; i++) {
      try { return await join(i ? base + (i + 1) : base); }
      catch (e) {
        if (/觀戰|已滿/.test(e.message)) { $('joinView').hidden = false; $('joinError').textContent = e.message; return setTimeout(botJoin, 3000); }
        if (!/已經有人使用/.test(e.message)) return setTimeout(botJoin, 2000);
      }
    }
  }

  function botThink(s) {
    if (s.phase === 'lobby') botPlanned = 0;              // 重新開局後題號從 1 開始
    // 本題剛被別人搶走，而自己本來就快要按了：照樣按下去（模擬「手已經按下」），伺服器會記為慢了一步
    if (s.phase === 'reveal' && botPending && botPending.idx === s.index) {
      const { idx, at, timer } = botPending;
      clearTimeout(timer);
      botPending = null;
      if (at - Date.now() < 1500) {
        const a = s.reveal.answer;
        const choice = Math.random() < BOT ? a : (a === '是' ? '否' : '是');
        setTimeout(() => api('/api/answer', { token, index: idx, choice }).catch(() => {}), 150 + Math.random() * 400);
      }
      return;
    }
    if (s.phase !== 'question' || s.me.choice || botPlanned === s.index) return;
    if (!s.question.open) return;                           // 聽完再搶：等開放後再安排
    botPlanned = s.index;
    if (Math.random() < 0.12) return;                       // 偶爾不按
    // 越厲害的玩家通常越快，但每題都隨機
    const slow = 1 - BOT;
    // 可以搶先：邊聽邊想，約略等題目唸了一部分才按；聽完再搶：題目已經聽完，按得比較快
    const delay = s.mode === 'listen'
      ? (0.4 + slow * 1.2 + Math.random() * (1.5 + slow * 3)) * 1000
      : (2 + slow * 2 + Math.random() * (4 + slow * 6)) * 1000;
    const idx = s.index;
    const timer = setTimeout(async () => {
      botPending = null;
      if (!state || state.phase !== 'question' || state.index !== idx || state.me.choice) return;
      let choice = Math.random() < 0.5 ? '是' : '否';
      try {
        const r = await fetch('/api/host/peek?key=' + encodeURIComponent(PARAMS.get('key') || ''));
        if (r.ok) {
          const { index, answer: a } = await r.json();
          if (index === idx) choice = Math.random() < BOT ? a : (a === '是' ? '否' : '是');
        }
      } catch { /* 查不到就亂猜 */ }
      const btn = buttons.find(b => b.dataset.choice === choice);
      btn.classList.add('pressing');
      setTimeout(() => { btn.classList.remove('pressing'); answer(choice); }, 260);
    }, delay);
    botPending = { idx, at: Date.now() + delay, timer };
  }

  start();
})();
