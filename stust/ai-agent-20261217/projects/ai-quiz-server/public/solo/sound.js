// 音效與語音引導
// 音效用 Web Audio API 即時合成（不需要音檔，雙擊開啟也能播）；語音引導播放 assets/voice/*.mp3。
window.Sound = (() => {
  'use strict';
  const PREF_KEY = 'ai-quiz-sound';
  const prefs = Object.assign({ sfx: true, voice: true, muted: false },
    (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })());
  const save = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* 略過 */ } };

  // ---------- 合成音效 ----------
  let ctx = null;
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // 一個音符：頻率、開始時間（秒，相對現在）、長度、音色、音量、滑音終點
  function note(freq, at, dur, { type = 'sine', gain = 0.16, to = 0 } = {}) {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime + at;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  // 鈴鐺聲：基音加上高泛音
  const bell = (f, at, dur = 0.5, gain = 0.12) => {
    note(f, at, dur, { type: 'sine', gain });
    note(f * 2.76, at, dur * 0.6, { type: 'sine', gain: gain * 0.35 });
    note(f * 5.4, at, dur * 0.3, { type: 'sine', gain: gain * 0.15 });
  };

  const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };
  const effects = {
    // 開始：〈Jingle Bells〉（傳統曲，公有領域）開頭一小段
    start() {
      const seq = [[N.E5, .16], [N.E5, .16], [N.E5, .32], [N.E5, .16], [N.E5, .16], [N.E5, .32],
        [N.E5, .16], [N.G5, .16], [N.C5, .24], [N.D5, .08], [N.E5, .5]];
      let t = 0;
      for (const [f, d] of seq) { bell(f, t, d + 0.25, 0.1); t += d; }
    },
    count() { note(660, 0, 0.18, { type: 'triangle', gain: 0.18 }); },
    go() { note(990, 0, 0.4, { type: 'triangle', gain: 0.2 }); bell(N.G6, 0.02, 0.5, 0.06); },
    tick() { note(1400, 0, 0.05, { type: 'square', gain: 0.05 }); },
    right() {
      bell(N.C6, 0, 0.35); bell(N.E6, 0.09, 0.35); bell(N.G6, 0.18, 0.6);
      note(2637, 0.3, 0.25, { gain: 0.05 });
    },
    wrong() {
      note(220, 0, 0.22, { type: 'sawtooth', gain: 0.09 });
      note(165, 0.2, 0.38, { type: 'sawtooth', gain: 0.09 });
    },
    timeout() { note(700, 0, 0.55, { type: 'square', gain: 0.06, to: 180 }); },
    // 「聽完再搶」開放搶答：往上衝的音加上明亮的和弦鈴聲（和出題的 go 不同，一聽就知道可以按了）
    open() {
      note(330, 0, 0.14, { type: 'square', gain: 0.06, to: 1320 });
      bell(N.C6, 0.13, 0.45, 0.11); bell(N.E6, 0.13, 0.45, 0.09); bell(N.G6, 0.13, 0.55, 0.08);
      note(2637, 0.22, 0.18, { gain: 0.05 }); note(3136, 0.3, 0.22, { gain: 0.04 });
    },
    // 有人加入
    pop() { note(520, 0, 0.12, { type: 'sine', gain: 0.18, to: 1040 }); bell(N.C6, 0.08, 0.3, 0.06); },
    // 名次移動
    swoosh() { note(300, 0, 0.35, { type: 'triangle', gain: 0.07, to: 1200 }); note(1800, 0.15, 0.2, { gain: 0.03 }); },
    fanfare() {
      const seq = [N.C5, N.E5, N.G5, N.C6];
      seq.forEach((f, i) => note(f, i * 0.13, 0.22, { type: 'triangle', gain: 0.14 }));
      note(N.C6, 0.52, 0.7, { type: 'triangle', gain: 0.16 });
      bell(N.E6, 0.52, 0.8, 0.08); bell(N.G6, 0.6, 0.9, 0.06);
    },
  };

  function play(name) {
    if (prefs.muted || !prefs.sfx || !effects[name]) return;
    try { effects[name](); } catch { /* 沒有音效裝置時略過 */ }
  }

  // ---------- 語音引導 ----------
  const clips = new Map();
  let current = null;
  // id 可以是語音名稱（assets/voice/<id>.mp3），或完整的 .mp3 路徑（例如題目語音）
  function clip(id) {
    if (!clips.has(id)) {
      const a = new Audio(id.endsWith('.mp3') ? id : `assets/voice/${id}.mp3`);
      a.preload = 'auto';
      clips.set(id, a);
    }
    return clips.get(id);
  }
  let seq = 0;   // 每次開始新的語音就加 1，舊的連續播放自動停止
  function stopVoice() { seq++; if (current) { current.onended = null; current.pause(); current.currentTime = 0; current = null; } }
  // 依序播放多段語音（例如「最後一題」接著唸題目）；新的 say 或 stopVoice 會中斷
  function sayInOrder(...ids) {
    if (prefs.muted || !prefs.voice) return;
    stopVoice();
    const mine = seq, list = ids.slice();
    const next = () => {
      if (mine !== seq) return;
      const id = list.shift();
      if (!id) { current = null; return; }
      const a = clip(id);
      current = a;
      a.currentTime = 0;
      a.onended = next;
      a.play().catch(next);
    };
    next();
  }
  // 可傳入多個 id，隨機挑一個說
  function say(...ids) {
    if (prefs.muted || !prefs.voice) return;
    const a = clip(ids[Math.floor(Math.random() * ids.length)]);
    stopVoice();
    current = a;
    a.onended = null;
    a.currentTime = 0;
    a.play().catch(() => { /* 檔案不在或瀏覽器擋自動播放時略過 */ });
  }
  function preload(ids) { ids.forEach(clip); }

  return {
    play, say, sayInOrder, stopVoice, preload,
    unlock: audio,                                  // 要在使用者按下按鈕時呼叫一次
    get: () => ({ ...prefs }),
    set(patch) { Object.assign(prefs, patch); save(); if (prefs.muted || !prefs.voice) stopVoice(); },
  };
})();
