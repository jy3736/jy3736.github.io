// AI 熟不熟｜個人版
// 規則：答對 +1、答錯 −1、時間到未答 −1；每局從 0 分開始；同一局題目不重複。
// 流程：開局倒數 → 限時作答 → 顯示解析幾秒 → 自動下一題 → 結算。
(() => {
  'use strict';
  const QUESTIONS = window.QUESTIONS || [];
  const Sound = window.Sound;
  const BOOK_KEY = 'ai-quiz-wrong-book';   // 錯題本存在瀏覽器的 localStorage
  const SHOW_RIGHT = 3000;                 // 答對後解析停留毫秒數
  const SHOW_WRONG = 5000;                 // 答錯或逾時後解析停留較久，多一點時間讀
  const TOPIC_ICON = {
    '回答可信度': '🔍', '工具與時效': '🕒', '說清楚需求': '🗣️', '追問與改寫': '✏️', '範例與格式': '📋',
    '指令與背景': '🧭', 'Agent 任務驗收': '✅', 'Agent 權限與步驟': '🔐', 'Gemini 的來源': '🔗', '引用與連結': '📚',
    '偏見與查證': '⚖️', '合成影音': '🎭', '個資與隱私': '🛡️', '學習與誠信': '🎓', '課程規範': '📜',
    '研究責任': '🔬', '揭露與紀錄': '📝', '研究資料保護': '🗄️', '公務決策': '🏛️', '誰發布的指引': '🏷️',
  };
  const icon = t => TOPIC_ICON[t] || '🎄';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);

  const els = {
    start: $('start'), play: $('play'), end: $('end'),
    progress: $('progress'), score: $('score'), timer: $('timer'), timerText: $('timerText'),
    bar: document.querySelector('#timer .bar'),
    topic: $('topic'), topicCount: $('topicCount'), reviewBook: $('reviewBook'),
    qTopic: $('qTopic'), qText: $('qText'), btnYes: $('btnYes'), btnNo: $('btnNo'),
    feedback: $('feedback'), fbIcon: $('fbIcon'), verdict: $('verdict'), delta: $('delta'), fbQuestion: $('fbQuestion'),
    fbAnswer: $('fbAnswer'), fbExplain: $('fbExplain'), fbSource: $('fbSource'), autoBar: $('autoBar'),
    countdown: $('countdown'), countNum: $('countNum'), confetti: $('confetti'), muteBtn: $('muteBtn'),
  };
  const RING = 2 * Math.PI * 26;
  els.bar.style.strokeDasharray = RING;

  // 若由伺服器版提供（網址是 http/https 且在 /solo/ 底下），顯示「回大廳」
  if (location.protocol.startsWith('http') && /\/solo\/?/.test(location.pathname)) $('lobbyLink').hidden = false;

  let game = null;      // 目前這一局
  let timerId = 0;      // 作答倒數
  let autoId = 0;       // 解析停留後自動下一題
  let countId = 0;      // 開局倒數

  // ---------- 錯題本 ----------
  const loadBook = () => { try { return new Set(JSON.parse(localStorage.getItem(BOOK_KEY)) || []); } catch { return new Set(); } };
  const saveBook = set => { try { localStorage.setItem(BOOK_KEY, JSON.stringify([...set])); } catch { /* 無痕模式等情況略過 */ } };

  // ---------- 工具 ----------
  const shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const num = n => (n < 0 ? '−' + -n : String(n));   // 負分用全形減號，與 −1 一致
  const fmt = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
  const sourceHTML = q => {
    const a = document.createElement('a');
    a.href = q.url; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = q.location || q.url;
    const span = document.createElement('span');
    span.append('來源：', q.source, '（', a, '）');
    return span;
  };
  const stopTimers = () => { clearInterval(timerId); clearInterval(autoId); clearTimeout(countId); };

  function show(name) {
    for (const s of ['start', 'play', 'end']) els[s].hidden = s !== name;
    els.progress.hidden = els.score.hidden = name === 'start';
    els.timer.hidden = name !== 'play';
    els.feedback.hidden = true;
    els.countdown.hidden = true;
    window.scrollTo({ top: 0 });
  }

  // 彩帶：答對與高分結算時灑一下
  function confetti(amount = 26) {
    if (reduceMotion) return;
    const bits = ['🎉', '⭐', '❄️', '✨', '🎄', '🔔'];
    for (let i = 0; i < amount; i++) {
      const s = document.createElement('span');
      s.textContent = bits[i % bits.length];
      s.style.left = Math.random() * 100 + 'vw';
      s.style.animationDelay = Math.random() * 0.35 + 's';
      s.style.animationDuration = 1.2 + Math.random() * 0.9 + 's';
      s.style.fontSize = 16 + Math.random() * 18 + 'px';
      s.style.setProperty('--drift', (Math.random() * 120 - 60) + 'px');
      els.confetti.append(s);
      setTimeout(() => s.remove(), 2600);
    }
  }

  // ---------- 聲音設定 ----------
  function initSound() {
    const p = Sound.get();
    $('optSfx').checked = p.sfx;
    $('optVoice').checked = p.voice;
    const syncMute = () => {
      const m = Sound.get().muted;
      els.muteBtn.textContent = m ? '🔇' : '🔊';
      els.muteBtn.setAttribute('aria-pressed', String(m));
      els.muteBtn.title = m ? '開啟聲音' : '關閉聲音';
    };
    syncMute();
    $('optSfx').addEventListener('change', e => { Sound.set({ sfx: e.target.checked }); Sound.unlock(); Sound.play('count'); });
    $('optVoice').addEventListener('change', e => Sound.set({ voice: e.target.checked }));
    els.muteBtn.addEventListener('click', () => { Sound.set({ muted: !Sound.get().muted }); Sound.unlock(); syncMute(); });
    $('btnIntro').addEventListener('click', () => {
      Sound.unlock();
      if (Sound.get().muted) { Sound.set({ muted: false }); syncMute(); }
      if (!Sound.get().voice) { Sound.set({ voice: true }); $('optVoice').checked = true; }
      Sound.say('intro');
    });
    Sound.preload(['count3', 'count2', 'count1', 'go', 'right1', 'right2', 'right3', 'wrong1', 'wrong2', 'timeout', 'last']);
  }

  // ---------- 開始畫面 ----------
  function initStart() {
    const topics = [...new Set(QUESTIONS.map(q => q.topic))];
    for (const t of topics) els.topic.add(new Option(`${icon(t)} ${t}`, t));
    const updateCount = () => {
      const n = QUESTIONS.filter(q => !els.topic.value || q.topic === els.topic.value).length;
      els.topicCount.textContent = `（${n} 題可抽）`;
    };
    els.topic.addEventListener('change', updateCount);
    updateCount();
    refreshBookButton();

    $('setup').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const pool = QUESTIONS.filter(q => !els.topic.value || q.topic === els.topic.value);
      const count = Number(f.get('count')) || pool.length;
      startGame(shuffle(pool).slice(0, count), Number(f.get('seconds')), '');
    });
    els.reviewBook.addEventListener('click', () => {
      const book = loadBook();
      const pool = QUESTIONS.filter(q => book.has(q.id));
      const seconds = Number(new FormData($('setup')).get('seconds'));
      startGame(shuffle(pool), seconds, '錯題本複習');
    });
  }
  function refreshBookButton() {
    const n = QUESTIONS.filter(q => loadBook().has(q.id)).length;
    els.reviewBook.hidden = n === 0;
    els.reviewBook.textContent = `📒 複習錯題本（${n} 題）`;
  }

  if (!QUESTIONS.length) {
    $('setup').innerHTML = '<p>找不到題庫。請確認 questions.js 與 index.html 放在同一個資料夾。</p>';
    return;
  }

  // ---------- 一局 ----------
  function startGame(list, seconds, label) {
    if (!list.length) return;
    Sound.unlock();
    stopTimers();
    game = { list, seconds, label, index: -1, score: 0, records: [], settings: { list, seconds, label } };
    show('play');
    els.timer.hidden = true;
    els.progress.textContent = `${label ? label + '｜' : ''}共 ${list.length} 題`;
    els.score.textContent = '0 分';
    els.qTopic.textContent = '🎄 準備';
    els.qText.textContent = '看清楚題目，判斷說得對不對！';
    for (const b of [els.btnYes, els.btnNo]) { b.disabled = true; b.classList.remove('picked'); }
    countdown(label ? 'review' : null, nextQuestion);
  }

  // 開局倒數 3、2、1、開始
  function countdown(intro, done) {
    els.countdown.hidden = false;
    const steps = [['3', 'count3'], ['2', 'count2'], ['1', 'count1'], ['開始！', 'go']];
    let i = 0;
    const step = () => {
      if (!game) return;
      if (i === steps.length) { els.countdown.hidden = true; return done(); }
      const [text, voice] = steps[i];
      els.countNum.textContent = text;
      els.countNum.classList.remove('pop'); void els.countNum.offsetWidth; els.countNum.classList.add('pop');
      Sound.play(i === steps.length - 1 ? 'start' : 'count');
      Sound.say(voice);
      i++;
      countId = setTimeout(step, i === steps.length ? 1100 : 800);
    };
    if (intro) {
      els.countNum.textContent = '📒 複習錯題';
      Sound.say(intro);
      countId = setTimeout(step, 1500);
    } else step();
  }

  function nextQuestion() {
    clearInterval(autoId);
    els.feedback.hidden = true;
    if (!game) return;
    game.index++;
    if (game.index >= game.list.length) return finish();
    const q = game.list[game.index];
    game.current = { q, answered: false };
    const last = game.index === game.list.length - 1 && game.list.length > 1;
    els.progress.textContent = `${game.label ? game.label + '｜' : ''}第 ${game.index + 1} / ${game.list.length} 題`;
    els.score.textContent = `${num(game.score)} 分`;
    els.qTopic.textContent = `${icon(q.topic)} ${q.topic}`;
    els.qText.textContent = q.text;
    els.qText.classList.remove('enter'); void els.qText.offsetWidth; els.qText.classList.add('enter');
    for (const b of [els.btnYes, els.btnNo]) { b.disabled = false; b.classList.remove('picked'); }
    els.timer.hidden = false;
    // 唸出題目（題目語音由 tools/make-question-voice.sh 產生）；最後一題先說「最後一題」
    Sound.sayInOrder(...(last ? ['last'] : []), `assets/voice/q/${q.id}.mp3`);
    startTimer(game.seconds);
    els.btnYes.focus({ preventScroll: true });
  }

  // 用 setInterval 搭配截止時間計算：切換分頁時也會照常倒數，時間到一定會判定
  function startTimer(seconds) {
    clearInterval(timerId);
    const deadline = Date.now() + seconds * 1000;
    let lastSecond = seconds + 1;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      const s = Math.ceil(left / 1000);
      els.timerText.textContent = s;
      els.bar.style.strokeDashoffset = RING * (1 - left / (seconds * 1000));
      els.timer.classList.toggle('urgent', s <= 3);
      if (s !== lastSecond && s <= 3 && s > 0) Sound.play('tick');   // 最後三秒滴答聲
      lastSecond = s;
      if (left <= 0) answer(null);                 // 時間到
    };
    tick();
    timerId = setInterval(tick, 100);
  }

  // 單機版的題庫已含答案；伺服器版的題庫不含答案，作答後才向伺服器查詢
  async function lookup(q) {
    if (q.answer) return q;
    const res = await fetch('../api/solo/answer?id=' + encodeURIComponent(q.id));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '查不到答案，請確認伺服器仍在執行。');
    return { ...q, ...data };
  }

  // choice：'是'、'否'，或 null（逾時）
  async function answer(choice) {
    const cur = game && game.current;
    if (!cur || cur.answered) return;               // 每題只計分一次
    cur.answered = true;
    clearInterval(timerId);
    for (const b of [els.btnYes, els.btnNo]) {
      b.disabled = true;
      b.classList.toggle('picked', b.dataset.choice === choice);
    }
    let q;
    try { q = await lookup(cur.q); }
    catch (e) { return showFeedback({ kind: 'skip', q: cur.q, note: e.message }); }
    if (!game || game.current !== cur) return;      // 等待期間已離開這一局

    const correct = choice === q.answer;
    const d = correct ? 1 : -1;
    const before = game.score;
    game.score += d;
    game.records.push({ q, choice, correct });

    const book = loadBook();
    if (correct) book.delete(q.id); else book.add(q.id);
    saveBook(book);

    els.score.textContent = `${num(game.score)} 分`;
    els.score.classList.remove('bump-up', 'bump-down'); void els.score.offsetWidth;
    els.score.classList.add(correct ? 'bump-up' : 'bump-down');
    showFeedback({ kind: correct ? 'right' : choice === null ? 'timeout' : 'wrong',
      q, delta: `${fmt(d)} 分　${num(before)} → ${num(game.score)}` });
  }

  const KIND = {
    right:   { icon: '🎉', text: '答對了！', good: true,  sfx: 'right',   voice: ['right1', 'right2', 'right3'], ms: SHOW_RIGHT },
    wrong:   { icon: '❌', text: '答錯了',   good: false, sfx: 'wrong',   voice: ['wrong1', 'wrong2'],           ms: SHOW_WRONG },
    timeout: { icon: '⏰', text: '時間到，未作答', good: false, sfx: 'timeout', voice: ['timeout'],          ms: SHOW_WRONG },
    skip:    { icon: '⏸️', text: '這題暫不計分', good: false, sfx: null,     voice: null,                   ms: SHOW_WRONG },
  };

  function showFeedback({ kind, q, delta = '不計分', note }) {
    const k = KIND[kind];
    const hasAnswer = Boolean(q.answer);
    els.fbIcon.textContent = k.icon;
    els.verdict.textContent = k.text;
    els.verdict.className = 'verdict ' + (k.good ? 'good' : 'bad');
    els.delta.textContent = delta;
    els.fbQuestion.textContent = `${icon(q.topic)} ${q.text}`;
    els.fbAnswer.parentElement.hidden = !hasAnswer;
    if (hasAnswer) { els.fbAnswer.textContent = q.answer; els.fbAnswer.className = 'answer-badge ' + q.answer; }
    els.fbExplain.textContent = hasAnswer ? q.explanation : note;
    els.fbSource.replaceChildren(hasAnswer ? sourceHTML(q) : '');
    const lastOne = game.index + 1 >= game.list.length;
    $('autoHint').textContent = (lastOne ? '馬上看結算…' : '自動進入下一題…') + '（點一下或按 Enter 直接繼續）';
    els.feedback.className = 'overlay ' + kind;
    els.feedback.hidden = false;

    Sound.stopVoice();                        // 作答後就停止唸題目
    if (k.sfx) Sound.play(k.sfx);
    if (k.voice) setTimeout(() => Sound.say(...k.voice), 250);
    if (kind === 'right') confetti();

    // 解析停留 k.ms 後自動下一題；切到別的分頁（例如點開來源）時暫停計時
    let elapsed = 0, prev = Date.now();
    clearInterval(autoId);
    autoId = setInterval(() => {
      const now = Date.now();
      if (!document.hidden) elapsed += now - prev;
      prev = now;
      els.autoBar.style.transform = `scaleX(${Math.max(0, 1 - elapsed / k.ms)})`;
      if (elapsed >= k.ms) nextQuestion();
    }, 50);
  }

  function finish() {
    stopTimers();
    const r = game.records;
    const right = r.filter(x => x.correct).length;
    const timeout = r.filter(x => x.choice === null).length;
    const wrong = r.length - right - timeout;
    const rate = r.length ? right / r.length : 0;
    $('endScore').textContent = `本局 ${num(game.score)} 分`;
    $('endMedal').textContent = rate >= 0.8 ? '🏆' : rate >= 0.5 ? '🥈' : '🎁';
    $('endLead').textContent = `${game.label || '練習'}共 ${r.length} 題。`
      + (rate >= 0.8 ? '太厲害了，你對 AI 很熟！' : rate >= 0.5 ? '還不錯，看看錯題再挑戰一次！' : '多看幾次解析，下次會更熟！')
      + (wrong + timeout ? '錯題已收進錯題本。' : '');
    $('stRight').textContent = right;
    $('stWrong').textContent = wrong;
    $('stTimeout').textContent = timeout;
    $('stRate').textContent = r.length ? Math.round(rate * 100) + '%' : '—';

    const missed = r.filter(x => !x.correct);
    $('reviewCard').hidden = !missed.length;
    $('btnRetry').hidden = !missed.length;
    $('reviewList').replaceChildren(...missed.map(({ q, choice }) => {
      const li = document.createElement('li');
      const t = document.createElement('div'); t.className = 'q'; t.textContent = `${icon(q.topic)} ${q.text}`;
      const m = document.createElement('div'); m.className = 'meta';
      m.textContent = `${q.topic}｜你的作答：${choice ?? '逾時'}｜正確答案：${q.answer}`;
      const e = document.createElement('div'); e.textContent = q.explanation;
      const s = document.createElement('div'); s.className = 'meta'; s.append(sourceHTML(q));
      li.append(t, m, e, s);
      return li;
    }));
    game.missed = missed.map(x => x.q);
    game.current = null;
    els.progress.textContent = '結算';
    show('end');
    Sound.play('fanfare');
    setTimeout(() => Sound.say(rate >= 0.8 ? 'end-great' : rate >= 0.5 ? 'end-good' : 'end-try'), 700);
    if (rate >= 0.8) confetti(40);
  }

  // ---------- 事件 ----------
  els.btnYes.addEventListener('click', () => answer('是'));
  els.btnNo.addEventListener('click', () => answer('否'));
  // 解析畫面點一下（來源連結除外）就直接下一題
  els.feedback.addEventListener('click', e => { if (!els.feedback.hidden && !e.target.closest('a')) nextQuestion(); });
  $('btnAgain').addEventListener('click', () => {
    const { seconds, label } = game.settings;
    const pool = label ? game.settings.list : QUESTIONS.filter(q => !els.topic.value || q.topic === els.topic.value);
    startGame(shuffle(pool).slice(0, game.settings.list.length), seconds, label);
  });
  $('btnRetry').addEventListener('click', () => startGame(shuffle(game.missed), game.settings.seconds, '本局錯題'));
  const goHome = () => { stopTimers(); Sound.stopVoice(); game = null; refreshBookButton(); show('start'); };
  $('btnHome').addEventListener('click', goHome);
  // 按標題回開始畫面（練習中途離開不計入結算）
  $('homeLink').addEventListener('click', e => { e.preventDefault(); goHome(); });

  document.addEventListener('keydown', e => {
    if (els.play.hidden || e.altKey || e.ctrlKey || e.metaKey || !game) return;
    const k = e.key.toLowerCase();
    if (!els.feedback.hidden) {
      if (k === 'enter' || k === ' ') { e.preventDefault(); nextQuestion(); }
    } else if (game.current && !game.current.answered && !els.btnYes.disabled) {
      if (k === 'y' || k === 'arrowleft') { e.preventDefault(); answer('是'); }
      else if (k === 'n' || k === 'arrowright') { e.preventDefault(); answer('否'); }
    }
  });

  initSound();
  initStart();
  show('start');
})();
