/* ===== 쉬오 바람하키 (air-hockey) Sound module =====
 * Web Audio API 실시간 합성. 외부 파일·의존성 없음.
 * AudioContext 미지원·생성 실패 시 모든 호출은 조용히 무시된다(게임은 소리 없이 정상 진행).
 * 톤: 짧고 굵게. 플라스틱 말렛 '탁'·나무 벽 '텅'·유리 바람막이 '팅', A 장조 5음 음계(A B C# E F#).
 *     효과음 버스 9kHz 로우패스 + 리미터. 버저·사이렌·긴 하강 글리산도 없음(지는 쪽도 귀엽게).
 * BGM은 오리지널 4/4박 4마디 루프(약 8.6초), 기본 꺼짐.
 *
 * 사용법: 모든 사용자 제스처(pointerdown/click/keydown) 핸들러 맨 앞에서 Sound.unlock() (시작 버튼 click 필수)
 *   Sound.play('hit', {power:0.7, who:'me'|'cpu'}) ...  자세한 목록은 sound.md
 *   Sound.wind(true|false)     바람 판 배경 바람(아주 작게)
 *   Sound.setPaused(bool)      일시정지
 *
 * 신호 경로: sfxBus ───┐
 *            windBus ──┼→ LP 9kHz → master(음소거) → limiter → destination
 *            musicBus ─┘
 */
const Sound = (function () {
  'use strict';
  var MUTE_KEY = 'air-hockey-muted';    // '1' 음소거 / 그 밖 켬(기본 켬)
  var MUSIC_KEY = 'air-hockey-music';   // '1' BGM 켬 / 그 밖 꺼짐(기본 꺼짐)
  var MASTER_VOL = 0.6;
  var WIND_VOL = 0.022;                 // 바람 버스 크기(아주 작게, RMS 약 −50 dBFS 목표)
  var MUSIC_VOL = 0.5;
  var BPM = 112;                        // 한 칸 = 8분음표
  var LOOK = 0.2;

  var ctx = null, master = null, limiter = null, lp = null, sfxBus = null, windBus = null, musicBus = null, noiseBuf = null;
  var muted = false, musicPref = false, offline = false, paused = false;
  var last = {}, voices = {};
  var windSt = { want: false, nodes: null };
  var music = { want: false, on: false, step: 0, nextAt: 0, timer: null, stopTimer: null };

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }
  try { musicPref = localStorage.getItem(MUSIC_KEY) === '1'; } catch (e) { musicPref = false; }

  function build(c) {
    ctx = c;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.knee.value = 4; limiter.ratio.value = 12;
    limiter.attack.value = 0.002; limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : MASTER_VOL; master.connect(limiter);
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.5; lp.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(lp);
    windBus = ctx.createGain(); windBus.gain.value = 0; windBus.connect(lp);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(lp);
    var len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 20261227 | 0;
    for (var j = 0; j < len; j++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; d[j] = (seed >>> 0) / 2147483648 - 1; }
    windSt.nodes = null;
  }
  function ensureCtx() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      var c; try { c = new AC({ latencyHint: 'interactive' }); } catch (e1) { c = new AC(); }
      build(c);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function running() { return !!ctx && (offline || ctx.state === 'running'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function target(p, v, t, tc) { try { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); } catch (e) {} }
  // 연타 제한: 같은 key는 gap초 안에 다시 울리지 않고, 동시에 max개까지만
  function gate(key, t, gap, max, dur) {
    if (last[key] !== undefined && t - last[key] < gap && t >= last[key]) return false;
    var v = voices[key] || [], keep = [];
    for (var i = 0; i < v.length; i++) if (v[i] > t) keep.push(v[i]);
    if (keep.length >= max) { voices[key] = keep; return false; }
    keep.push(t + dur); voices[key] = keep; last[key] = t; return true;
  }

  // ---------- 기본 블록: 0.0001에서 지수 어택/감쇠(클릭 잡음 방지) ----------
  function tone(type, f0, f1, t, dur, vol, attack, dest) {
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f0; o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
      g.gain.value = 0;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + (attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || sfxBus);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noise(t, dur, vol, ftype, f0, f1, q, attack, dest) {
    try {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = ftype; f.Q.value = q || 0.8;
      f.frequency.value = f0; f.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.value = 0;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + (attack || 0.003));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || sfxBus);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
    } catch (e) {}
  }
  // 마림바: triangle 기음 + 4배 짧은 딸깍
  function marimba(f, t, dur, vol, dest) {
    tone('triangle', f, 0, t, dur, vol, 0.003, dest);
    tone('sine', f * 4, 0, t, 0.035, vol * 0.12, 0.001, dest);
  }
  // 유리: 기음 + 비정수 배음(2.76, 5.4)
  function glass(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.0015, dest);
    tone('sine', f * 2.76, 0, t, dur * 0.35, vol * 0.3, 0.001, dest);
    tone('sine', f * 5.4, 0, t, dur * 0.12, vol * 0.1, 0.001, dest);
  }
  function woodTick(f, t, vol) {
    noise(t, 0.035, vol, 'bandpass', f, f * 0.8, 4, 0.001);
    tone('sine', f * 0.5, 0, t, 0.06, vol * 0.6, 0.002);
  }
  function duck(t, len) { // 골·승패 때 BGM 잠깐 낮춤
    if (!music.on || paused) return;
    try {
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setTargetAtTime(MUSIC_VOL * 0.25, t, 0.05);
      musicBus.gain.setTargetAtTime(MUSIC_VOL, t + len, 0.4);
    } catch (e) {}
  }

  // A 장조 5음 음계
  var A = { A4: 69, B4: 71, Cs5: 73, E5: 76, Fs5: 78, A5: 81, B5: 83, Cs6: 85, E6: 88, Fs6: 90, A6: 93 };

  var sfx = {
    // 말렛-퍽. power 0..1 → 음높이·크기·밝기. who:'cpu'면 반음 4개 낮고 둥글게(먹구름)
    hit: function (t, o) {
      var p = clamp(num(o.power, 0.5), 0, 1), cpu = o.who === 'cpu';
      if (!gate('hit', t, 0.045, 3, 0.12)) return;
      var f = (380 + 520 * p) * (cpu ? 0.8 : 1) * rnd(0.97, 1.03);
      var v = 0.05 + 0.13 * p;
      noise(t, 0.025 + 0.02 * p, v * 0.9, 'bandpass', 2200 + 2600 * p, 1500, 1.6, 0.001);  // '탁' 플라스틱
      tone('sine', f * 1.6, f, t, 0.07 + 0.04 * p, v, 0.0015);                               // 몸통 '톡'
      if (p > 0.6) tone('triangle', f * 0.5, f * 0.4, t, 0.09, v * 0.5 * (p - 0.4), 0.002);  // 세게 칠 때 굵기
    },
    // 벽(나무 테두리). 둔한 '텅'
    wall: function (t, o) {
      var p = clamp(num(o.power, 0.5), 0, 1);
      if (!gate('wall', t, 0.03, 3, 0.12)) return;
      var v = 0.035 + 0.09 * p;
      noise(t, 0.04, v * 0.8, 'lowpass', 900 + 900 * p, 500, 0.8, 0.001);
      tone('sine', 170 + 110 * p, 120, t, 0.1, v, 0.002);
    },
    // 가운데 투명 곡선 바람막이. 맑은 유리 '팅' + 짧은 바람 '쉭'
    shield: function (t, o) {
      var p = clamp(num(o.power, 0.5), 0, 1);
      if (!gate('shield', t, 0.05, 2, 0.4)) return;
      var notes = [A.E6, A.Fs6, A.A6];
      var f = mtof(notes[Math.min(2, Math.floor(p * 3))]) * rnd(0.995, 1.005);
      glass(f, t, 0.25 + 0.2 * p, 0.04 + 0.06 * p);
      noise(t, 0.09, 0.012 + 0.02 * p, 'highpass', 5000, 7500, 0.7, 0.004);
    },
    // 서브: 퍽 내려놓기 '톡' + 작은 바람 '후'
    serve: function (t) {
      if (!gate('serve', t, 0.2, 1, 0.3)) return;
      tone('sine', 520, 380, t, 0.06, 0.06, 0.002);
      noise(t + 0.03, 0.22, 0.02, 'bandpass', 600, 1400, 1.2, 0.04);
    },
    // 카운트다운 3·2·1 (n), 같은 나무 '똑' 음높이만 다름
    countdown: function (t, o) {
      var n = clamp(Math.round(num(o.n, 3)), 1, 3);
      if (!gate('countdown', t, 0.25, 1, 0.1)) return;
      woodTick(n === 1 ? 2000 : 1500, t, 0.09);
      marimba(mtof(n === 1 ? A.E5 : A.A4), t, 0.15, 0.06);
    },
    // 시작 '탁!' (카운트다운 끝 = 경기 시작)
    start: function (t) {
      if (!gate('start', t, 0.3, 1, 0.4)) return;
      woodTick(2400, t, 0.11);
      marimba(mtof(A.A5), t, 0.25, 0.08); marimba(mtof(A.E6), t + 0.06, 0.3, 0.07);
      noise(t, 0.25, 0.018, 'highpass', 6000, 8000, 0.7, 0.01);
    },
    // 내 골: 퍽이 골문에 '쑥' + A–C#–E–A 오름 + 반짝
    goalFor: function (t) {
      if (!gate('goal', t, 0.4, 1, 1.0)) return;
      tone('sine', 300, 140, t, 0.12, 0.1, 0.002);
      noise(t, 0.1, 0.03, 'lowpass', 1200, 400, 0.8, 0.002);
      [A.A5, A.Cs6, A.E6, A.A6].forEach(function (m, i) { marimba(mtof(m), t + 0.1 + i * 0.07, 0.35, 0.085); });
      glass(mtof(A.E6) * 2, t + 0.38, 0.5, 0.025);
      noise(t + 0.35, 0.45, 0.014, 'highpass', 7000, 9000, 0.7, 0.03);
      duck(t, 1.0);
    },
    // 먹힌 골: '쑥' + 먹구름 '뿌~' (짧은 바람) + 두 음 E5→B4. 슬프지 않게
    goalAgainst: function (t) {
      if (!gate('goal', t, 0.4, 1, 0.8)) return;
      tone('sine', 280, 140, t, 0.12, 0.09, 0.002);
      noise(t + 0.08, 0.35, 0.04, 'bandpass', 400, 900, 1.3, 0.05);
      tone('triangle', 260, 230, t + 0.1, 0.3, 0.05, 0.03);
      marimba(mtof(A.E5), t + 0.18, 0.25, 0.075); marimba(mtof(A.B4), t + 0.32, 0.4, 0.07);
      duck(t, 0.9);
    },
    // 단계(스테이지) 올라감: E–F#–A 빠르게 + 유리 반짝
    stageUp: function (t) {
      if (!gate('stageUp', t, 0.5, 1, 0.8)) return;
      [A.E5, A.Fs5, A.A5].forEach(function (m, i) { marimba(mtof(m), t + i * 0.08, 0.3, 0.08); });
      glass(mtof(A.Cs6) * 2, t + 0.26, 0.5, 0.035);
      duck(t, 0.8);
    },
    // 승리: 마림바 팡파르 → A add9 화음 + 반짝
    win: function (t) {
      if (!gate('end', t, 0.8, 1, 1.6)) return;
      var seq = [A.E5, A.A5, A.Cs6, A.E6];
      seq.forEach(function (m, i) { marimba(mtof(m), t + i * 0.09, 0.3, 0.09); });
      var c = t + 0.42;
      [57, 64, 69, 71, 73].forEach(function (m, i) { marimba(mtof(m), c + i * 0.012, 0.9, 0.06); });
      tone('triangle', mtof(45), 0, c, 0.9, 0.07, 0.005);
      glass(mtof(A.A6), c + 0.08, 0.8, 0.035); glass(mtof(A.E6) * 2, c + 0.2, 0.7, 0.025);
      noise(c, 0.7, 0.016, 'highpass', 7000, 9000, 0.7, 0.04);
      duck(t, 1.6);
    },
    // 패배: 먹구름 '뿌' + 마림바 C#6 → B5 → F#5 + 부드러운 F#m7 화음. 무섭거나 슬프지 않게
    lose: function (t) {
      if (!gate('end', t, 0.8, 1, 1.3)) return;
      noise(t, 0.3, 0.03, 'bandpass', 500, 900, 1.3, 0.05);
      [A.Cs6, A.B5, A.Fs5].forEach(function (m, i) { marimba(mtof(m), t + 0.1 + i * 0.13, 0.3, 0.075); });
      var c = t + 0.5;
      [54, 61, 64, 69].forEach(function (m, i) { marimba(mtof(m), c + i * 0.015, 0.8, 0.045); });
      tone('sine', mtof(42), 0, c, 0.8, 0.06, 0.006);
      woodTick(1800, c + 0.6, 0.04);
      duck(t, 1.4);
    },
    uiTap: function (t) {
      if (!gate('uiTap', t, 0.05, 2, 0.06)) return;
      tone('sine', 1250, 0, t, 0.05, 0.045, 0.002);
    }
  };

  // ---------- 바람 판 배경 바람: 루프 노이즈 → BP(LFO로 천천히 흔들림) ----------
  function windStart() {
    if (windSt.nodes || !ctx) return;
    try {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      var lfo = ctx.createOscillator(), lg = ctx.createGain(), lfo2 = ctx.createOscillator(), lg2 = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true;
      f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.7;
      lfo.frequency.value = 0.13; lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency);   // 쉬~ 오르내림
      g.gain.value = 0.8;
      lfo2.frequency.value = 0.21; lg2.gain.value = 0.2; lfo2.connect(lg2); lg2.connect(g.gain);  // 크기 살랑
      s.connect(f); f.connect(g); g.connect(windBus);
      var t = ctx.currentTime;
      s.start(t); lfo.start(t); lfo2.start(t);
      windSt.nodes = [s, lfo, lfo2];
    } catch (e) { windSt.nodes = null; }
  }
  function windStopNodes(at) {
    if (!windSt.nodes) return;
    var n = windSt.nodes; windSt.nodes = null;
    for (var i = 0; i < n.length; i++) { try { n[i].stop(at); } catch (e) {} }
  }
  function windApply(t) {
    if (!ctx) return;
    var on = windSt.want && !paused;
    if (windSt.want) windStart();
    target(windBus.gain, on ? WIND_VOL : 0, t, on ? 0.5 : 0.12);
    if (!windSt.want) windStopNodes(t + 1.0);
  }

  // ---------- BGM: 오리지널 4/4박 4마디(8분음표 32칸, 약 8.6초) ----------
  // 화성: A | F#m | D | E  — 마림바 멜로디 + 둥근 베이스 + 셰이커
  var MEL = [
    76, 0, 81, 0, 78, 76, 0, 73,   73, 0, 76, 0, 78, 0, 81, 0,
    74, 0, 78, 0, 81, 0, 78, 76,   71, 0, 73, 0, 76, 0, 0, 0
  ];
  var BASS = [45, 42, 38, 40];
  function musicStep(s, t) {
    var bar = Math.floor(s / 8), pos = s % 8;
    if (MEL[s]) marimba(mtof(MEL[s]), t, 0.28, 0.04, musicBus);
    if (pos === 0 || pos === 3 || pos === 6) tone('triangle', mtof(BASS[bar]), 0, t, 0.3, pos ? 0.035 : 0.05, 0.006, musicBus);
    noise(t, 0.04, pos % 2 ? 0.006 : 0.01, 'highpass', 7000, 7000, 0.7, 0.002, musicBus);
  }
  function pump(until) {
    var st = 60 / BPM / 2;
    while (music.nextAt <= until) { musicStep(music.step % 32, music.nextAt); music.step++; music.nextAt += st; }
  }
  function schedule() {
    music.timer = null;
    if (!music.on || !ctx) return;
    try {
      if (!paused) {
        if (ctx.currentTime - music.nextAt > 0.3) music.nextAt = ctx.currentTime + 0.05; // 밀린 음 몰아치지 않음
        pump(ctx.currentTime + LOOK);
      }
    } catch (e) {}
    music.timer = setTimeout(schedule, 100);
  }
  function musicOn() {
    if (!ctx || !running()) return;
    if (music.stopTimer) { clearTimeout(music.stopTimer); music.stopTimer = null; }
    target(musicBus.gain, paused ? 0 : MUSIC_VOL, ctx.currentTime, 0.5);
    if (music.on) { if (!music.timer && !offline) schedule(); return; }
    music.on = true; music.step = 0; music.nextAt = ctx.currentTime + 0.1;
    if (!offline) schedule();
  }
  function musicOff() {
    if (!music.on || !ctx) return;
    target(musicBus.gain, 0, ctx.currentTime, 0.2);
    if (music.stopTimer) clearTimeout(music.stopTimer);
    music.stopTimer = setTimeout(function () {
      music.stopTimer = null; music.on = false;
      if (music.timer) { clearTimeout(music.timer); music.timer = null; }
    }, 1000);
  }

  function setPausedAt(on, t) {
    paused = !!on;
    windApply(t);
    if (music.on) target(musicBus.gain, paused ? 0 : MUSIC_VOL, t, paused ? 0.05 : 0.3);
    if (!paused && music.on && ctx) music.nextAt = Math.max(music.nextAt, t + 0.05);
  }

  try {
    document.addEventListener('visibilitychange', function () {
      if (!ctx || offline) return;
      try {
        if (document.hidden) { var p1 = ctx.suspend(); if (p1 && p1.catch) p1.catch(function () {}); }
        else { var p2 = ctx.resume(); if (p2 && p2.catch) p2.catch(function () {}); }
      } catch (e) {}
    });
  } catch (e) {}

  return {
    // 사용자 제스처 핸들러 안에서 호출(여러 번 안전)
    unlock: function () {
      if (!ensureCtx() || offline) return;
      try {
        var after = function () {
          if (windSt.want) windApply(ctx.currentTime);
          if (music.want && musicPref && !music.on) musicOn();
        };
        if (ctx.state !== 'running') {
          var p = ctx.resume();
          if (p && p.then) p.then(after, function () {});
        }
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
        if (ctx.state === 'running') after();
      } catch (e) {}
    },
    // name: hit|wall|shield|serve|countdown|start|goalFor|goalAgainst|stageUp|win|lose|uiTap
    // opts: hit {power:0..1, who:'me'|'cpu'}, wall/shield {power:0..1}, countdown {n:3|2|1}
    play: function (name, opts) {
      try {
        if (!running() || muted || paused || !sfx.hasOwnProperty(name)) return;
        sfx[name](ctx.currentTime + 0.005, opts || {});
      } catch (e) {}
    },
    // 바람 판 배경 바람(경기 중 true, 경기 끝·결과 화면 false)
    wind: function (on) {
      windSt.want = !!on;
      try { if (running()) windApply(ctx.currentTime); } catch (e) {}
    },
    setPaused: function (on) {
      try { if (ctx) setPausedAt(on, ctx.currentTime); else paused = !!on; } catch (e) {}
    },
    // 바람·BGM 모두 멈춤(처음 화면으로 나갈 때)
    stopAll: function () { this.wind(false); this.stopMusic(); },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      try { if (master) target(master.gain, muted ? 0 : MASTER_VOL, ctx.currentTime, 0.03); } catch (e) {}
    },
    toggleMuted: function () { this.setMuted(!muted); return muted; },
    isMuted: function () { return muted; },
    // BGM 설정(저장, 기본 꺼짐). 효과음·바람은 그대로.
    setMusic: function (on) {
      musicPref = !!on;
      try { localStorage.setItem(MUSIC_KEY, musicPref ? '1' : '0'); } catch (e) {}
      if (musicPref && music.want) musicOn(); else if (!musicPref) musicOff();
    },
    isMusicOn: function () { return musicPref; },
    startMusic: function () { music.want = true; if (musicPref) musicOn(); },
    stopMusic: function () { music.want = false; musicOff(); },
    // 테스트 전용: OfflineAudioContext에 그래프를 붙여 렌더 검사
    _test: {
      attach: function (c) { offline = true; paused = false; last = {}; voices = {}; build(c); },
      playAt: function (name, t, opts) { if (sfx.hasOwnProperty(name)) sfx[name](t, opts || {}); },
      windAt: function (on, t) { windSt.want = !!on; windApply(t); },
      pauseAt: function (on, t) { setPausedAt(on, t); },
      startMusicAt: function (t) { music.on = true; music.step = 0; music.nextAt = t; musicBus.gain.value = MUSIC_VOL; },
      pump: function (until) { pump(until); },
      sfxNames: function () { return Object.keys(sfx); }
    }
  };
})();
