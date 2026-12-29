/* ===== 쉬오 구름찾기 (cloud-sweeper) Sound module =====
 * Web Audio API 실시간 합성. 외부 파일/의존성 없음.
 * AudioContext 미지원·생성 실패 시 모든 호출은 조용히 무시된다(게임은 소리 없이 정상 진행).
 * 톤: 비 오기 전 맑은 오후, 차분하고 귀엽게. G 장조 5음 음계(G A B D E), sine 마림바·작은 종·'톡' 물방울 팝,
 *     효과음 버스 8kHz 로우패스. 사각파·버저·천둥·폭발음 없음. 모든 음 배열은 오리지널.
 *
 * 사용법: 사용자 제스처(click/pointerup/keydown) 핸들러 맨 앞에서 Sound.unlock() (시작 버튼 click 필수)
 *   Sound.play('open', { n })            한 칸 열기(n = 그 칸 숫자 0..8)
 *   Sound.play('cascade', { count })     한 번에 여러 칸 열림(count = 열린 칸 수). open 대신 부른다
 *   Sound.play('umbrella') / ('unumbrella')
 *   Sound.play('chord', { opened })      숫자 칸 탭으로 주변 열기(opened = 새로 열린 칸 수, 0이면 '툭' 헛탭)
 *   Sound.play('holdTick', { p })        길게 누르기 진행 0..1 (선택, 아주 작게)
 *   Sound.play('lose') / ('win') / ('start') / ('uiTap')
 *   Sound.startMusic()/stopMusic()       배경음악(설정이 켜졌을 때만 실제로 남, 기본 꺼짐)
 *
 * 신호 경로: sfxBus ─┐
 *            musicBus ┴→ LP 8kHz → master(음소거) → limiter → destination
 */
const Sound = (function () {
  'use strict';
  var MUTE_KEY = 'cloud-sweeper-muted';
  var MUSIC_KEY = 'cloud-sweeper-music';   // '1' 배경음악 켬 / 그 밖 꺼짐(기본 꺼짐)
  var MASTER_VOL = 0.6;
  var MUSIC_VOL = 0.5;
  var LOOK = 0.15;                          // 스케줄러 앞보기(초)

  var ctx = null, master = null, limiter = null, tone8k = null, sfxBus = null, musicBus = null, noiseBuf = null;
  var muted = false, musicOn = false, offline = false, paused = false;
  var last = {};
  var openSt = { streak: 0, lastT: -9 };
  var mus = { want: false, on: false, gain: null, next: 0, n: 0 };
  var timer = null;

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }
  try { musicOn = localStorage.getItem(MUSIC_KEY) === '1'; } catch (e) { musicOn = false; }

  function build(c) {
    ctx = c;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 2; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : MASTER_VOL; master.connect(limiter);
    tone8k = ctx.createBiquadFilter(); tone8k.type = 'lowpass'; tone8k.frequency.value = 8000; tone8k.Q.value = 0.5; tone8k.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(tone8k);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_VOL : 0; musicBus.connect(tone8k);
    // 노이즈 버퍼 1개(2초, 모노, 고정 시드 xorshift32)
    var len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 20261229 | 0;
    for (var j = 0; j < len; j++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; d[j] = (seed >>> 0) / 2147483648 - 1; }
  }
  function ensureCtx() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      var c;
      try { c = new AC({ latencyHint: 'interactive' }); } catch (e1) { c = new AC(); }
      build(c);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function running() { return !!ctx && (offline || ctx.state === 'running'); }
  function ready() { return running() && !muted; }
  function throttled(key, t, gap) {
    if (last[key] !== undefined && t - last[key] < gap && t >= last[key]) return true;
    last[key] = t; return false;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function target(param, v, t, tc) { try { param.cancelScheduledValues(t); param.setTargetAtTime(v, t, tc); } catch (e) {} }

  // ---------- 음원 기본 블록 (0.0001에서 지수 어택/감쇠 — 클릭음 방지) ----------
  function tone(type, f0, f1, t, dur, vol, attack, dest, glide) {
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f0; g.gain.value = 0;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + (glide || dur * 0.8));
      var a = attack || 0.005;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || sfxBus);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function noise(t, dur, vol, ftype, f0, f1, q, attack, dest) {
    try {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf;
      f.type = ftype; f.Q.value = q || 0.8; f.frequency.value = f0; g.gain.value = 0;
      f.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var a = attack || 0.004;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || sfxBus);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function mallet(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.003, dest);
    tone('sine', f * 4, 0, t, Math.min(0.03, dur * 0.3), vol * 0.07, 0.001, dest);
  }
  function bell(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.002, dest);
    tone('sine', f * 2, 0, t, dur * 0.35, vol * 0.22, 0.002, dest);
    tone('sine', f * 3, 0, t, dur * 0.15, vol * 0.06, 0.001, dest);
  }
  // 물방울 '톡': 짧게 위로 튀는 sine + 아주 짧은 공기 소리
  function drop(f, t, vol, dest) {
    tone('sine', f * 0.6, f, t, 0.055, vol, 0.002, dest, 0.025);
    noise(t, 0.01, vol * 0.3, 'bandpass', 3000, 0, 1.2, 0.0005, dest);
  }
  function duck(t, hold) {
    if (!musicOn) return;
    try { musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(MUSIC_VOL * 0.25, t, 0.05); musicBus.gain.setTargetAtTime(paused ? 0 : MUSIC_VOL, t + hold, 0.4); } catch (e) {}
  }

  // G 장조 5음 음계(G A B D E)
  var N = { G2: 98.0, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, B4: 493.88,
            D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, B5: 987.77, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.0 };
  // 숫자 1..8 → 음계 한 칸씩 위(작은 숫자 = 낮고 편안, 큰 숫자 = 조금 높음). 0은 음 없는 '톡'
  var OPEN_NOTES = [0, N.G5, N.A5, N.B5, N.D6, N.E6, N.G6, N.A6, N.A6];
  var CASCADE_RUN = [N.G5, N.B5, N.D6, N.E6, N.G6];

  // ---------- 효과음 ----------
  var sfx = {
    // 버튼·메뉴 탭: 작은 '톡'
    uiTap: function (t) {
      if (throttled('uiTap', t, 0.05)) return;
      tone('sine', 760, 560, t, 0.05, 0.09, 0.002);
      noise(t, 0.015, 0.025, 'bandpass', 2600, 0, 1.2, 0.001);
    },
    // 한 칸 열기 opts.n(0..8): 바닥 '톡'(구름 걷히는 공기 소리) + n≥1이면 그 숫자의 마림바 한 음(작게)
    //  - 30ms 스로틀. 0.4초 안에 계속 열면 조금씩 작아짐(최소 65%)
    open: function (t, o) {
      if (throttled('open', t, 0.03)) return;
      openSt.streak = (t - openSt.lastT < 0.4 && t >= openSt.lastT) ? openSt.streak + 1 : 0;
      openSt.lastT = t;
      var k = Math.max(0.65, 1 - openSt.streak * 0.05);
      var n = clamp(Math.round(num(o.n, 0)), 0, 8);
      drop(1300 * rnd(0.95, 1.05), t, 0.05 * k);
      noise(t, 0.06, 0.012 * k, 'bandpass', 1800, 3200, 0.9, 0.004);
      if (n > 0) mallet(OPEN_NOTES[n] * rnd(0.997, 1.003), t + 0.02, 0.16, 0.035 * k);
    },
    // 연쇄 열림 opts.count: 칸이 몇 개든 음은 최대 5개. count 2~5 → 3음, 6~14 → 4음, 15+ → 5음.
    //  '쓰윽' 바람 소리(길이 count에 따라 0.18~0.4초) + 위로 올라가는 마림바 아르페지오(45ms 간격)
    cascade: function (t, o) {
      if (throttled('cascade', t, 0.15)) return;
      var c = Math.max(1, Math.round(num(o.count, 2)));
      var notes = c >= 15 ? 5 : c >= 6 ? 4 : 3;
      var wdur = clamp(0.18 + c * 0.006, 0.18, 0.4);
      noise(t, wdur, 0.02, 'bandpass', 900, 4000, 0.8, wdur * 0.3);
      drop(1300, t, 0.045);
      for (var i = 0; i < notes; i++) mallet(CASCADE_RUN[i], t + 0.03 + i * 0.045, 0.2, 0.04 * (1 - i * 0.08));
    },
    // 우산 꽂기: '착'(우산 펴지는 천 소리, 밴드패스가 위로) + 위로 튀는 '뽁'
    umbrella: function (t) {
      if (throttled('umbrella', t, 0.06)) return;
      noise(t, 0.07, 0.05, 'bandpass', 1500, 4500, 1.4, 0.003);
      tone('sine', 520, 880, t + 0.02, 0.08, 0.07, 0.002, null, 0.035);
      tone('sine', N.D6, 0, t + 0.05, 0.12, 0.018, 0.002);
    },
    // 우산 빼기: 반대로 내려가는 작은 '쏙'(꽂기보다 작고 짧게)
    unumbrella: function (t) {
      if (throttled('unumbrella', t, 0.06)) return;
      noise(t, 0.05, 0.03, 'bandpass', 3500, 1400, 1.4, 0.003);
      tone('sine', 760, 460, t + 0.01, 0.07, 0.055, 0.002, null, 0.04);
    },
    // 숫자 칸 탭으로 주변 열기 opts.opened: '톡톡'(두 번 빠르게) + 종 한 음. opened 0이면 '툭' 한 번만(헛탭, 아주 작게)
    chord: function (t, o) {
      if (throttled('chord', t, 0.08)) return;
      var opened = Math.max(0, Math.round(num(o.opened, 1)));
      if (opened === 0) { tone('sine', 300, 240, t, 0.06, 0.04, 0.002); return; }
      drop(1200, t, 0.045); drop(1500, t + 0.05, 0.045);
      bell(opened >= 4 ? N.E6 : N.D6, t + 0.08, 0.25, 0.03);
    },
    // 길게 누르기 진행 opts.p(0..1): 아주 작은 '틱', 진행할수록 조금 높아짐. 60ms 스로틀
    holdTick: function (t, o) {
      if (throttled('holdTick', t, 0.06)) return;
      var p = clamp(num(o.p, 0), 0, 1);
      tone('sine', 1400 + p * 900, 0, t, 0.025, 0.012, 0.001);
    },
    // 먹구름 열림(짐): 귀여운 '뿌~'(triangle 입소리, 살짝 내려가며 느린 떨림) + 짧은 빗소리 1.3초(쏴 + 물방울 톡톡)
    //  천둥·폭발·저음 쿵 없음
    lose: function (t) {
      if (throttled('lose', t, 1)) return;
      duck(t, 1.8);
      try {
        var o1 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        var vib = ctx.createOscillator(), vg = ctx.createGain();
        o1.type = 'triangle'; o1.frequency.value = 330;
        o1.frequency.setValueAtTime(330, t); o1.frequency.exponentialRampToValueAtTime(250, t + 0.5);
        vib.type = 'sine'; vib.frequency.value = 7; vg.gain.value = 6; vib.connect(vg); vg.connect(o1.frequency);
        lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.value = 500;
        lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.08); lp.frequency.exponentialRampToValueAtTime(700, t + 0.55);
        g.gain.value = 0;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.11, t + 0.03);
        g.gain.setValueAtTime(0.11, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
        o1.connect(lp); lp.connect(g); g.connect(sfxBus);
        o1.start(t); vib.start(t); o1.stop(t + 0.62); vib.stop(t + 0.62);
      } catch (e) {}
      // 빗소리: 부드러운 쏴(bandpass 4.5→3kHz, Q 0.5) 1.3초 + 물방울 9개
      noise(t + 0.35, 1.3, 0.025, 'bandpass', 4500, 3000, 0.5, 0.25);
      for (var i = 0; i < 9; i++) drop(rnd(1600, 2600), t + 0.4 + i * 0.12 + rnd(0, 0.05), 0.022 * (1 - i * 0.07));
    },
    // 이김: 짧은 팡파르 1.3초 — 마림바 G5 A5 B5 D6(70ms) + Gadd9 화음 + 종 G6
    win: function (t) {
      if (throttled('win', t, 1)) return;
      duck(t, 1.8);
      var run = [N.G5, N.A5, N.B5, N.D6], i;
      for (i = 0; i < run.length; i++) mallet(run[i], t + i * 0.07, 0.2, 0.075);
      var ch = [N.G3, N.B3, N.D4, N.A4];
      for (i = 0; i < ch.length; i++) tone('sine', ch[i], 0, t + 0.3 + i * 0.02, 1.0, 0.04, 0.04);
      tone('triangle', N.G2, 0, t + 0.3, 0.9, 0.08, 0.03);
      bell(N.G6, t + 0.32, 0.6, 0.04); bell(N.D6 * 2, t + 0.48, 0.45, 0.018);
    },
    // 판 시작: 물방울 '톡' + 마림바 D5 → G5. 0.4초
    start: function (t) {
      if (throttled('start', t, 0.5)) return;
      drop(1400, t, 0.05);
      mallet(N.D5, t + 0.08, 0.2, 0.06); mallet(N.G5, t + 0.18, 0.3, 0.06);
    }
  };

  // ---------- 배경음악(선택, 기본 꺼짐) ----------
  // 66 BPM 8분음표(≈0.455초) 16칸 루프 ≈ 7.3초. 띄엄띄엄 마림바(아주 작게) + 긴 sine 베이스. 오리지널 배열.
  // 화음: G - Em - C - D (칸 0/4/8/12)
  var MEL = [N.B4, 0, N.D5, 0,   N.E5, 0, 0, N.D5,   N.G4, 0, N.A4, 0,   N.B4, 0, N.A4, 0];
  var BASS = [N.G3, N.E4 / 2, N.C4 / 2, N.D4 / 2];
  var MSTEP = 60 / 66 / 2;
  function musEvent(m, t) {
    var s = m.n % 16, f = MEL[s];
    if (f) mallet(f, t + rnd(0, 0.008), 0.4, 0.022, m.gain);
    if (s % 4 === 0) tone('sine', BASS[s / 4], 0, t, MSTEP * 3.6, 0.04, 0.06, m.gain);
    m.n++;
    return t + MSTEP;
  }
  function musStart(t) {
    if (mus.on) return;
    var g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.4); g.connect(musicBus);
    mus.on = true; mus.gain = g; mus.next = t + 0.05; mus.n = 0;
    tick(t + LOOK); ensureTimer();
  }
  function musStop(t) {
    if (!mus.on) return;
    var g = mus.gain; mus.on = false; mus.gain = null;
    target(g.gain, 0, t, 0.25);
    if (!offline) setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 2000);
  }
  function tick(until) {
    if (paused) return;
    var gd = 0;
    while (mus.on && mus.next < until && gd++ < 64) mus.next = musEvent(mus, mus.next);
  }
  function ensureTimer() {
    if (offline || timer) return;
    try {
      timer = setInterval(function () {
        try {
          if (!ctx || ctx.state !== 'running') return;
          if (!mus.on) { clearInterval(timer); timer = null; return; }
          var now = ctx.currentTime;
          if (mus.next < now) mus.next = now + 0.02;   // 탭 전환 등으로 밀렸으면 지금부터
          tick(now + LOOK);
        } catch (e) {}
      }, 40);
    } catch (e) {}
  }
  function setPausedAt(on, t) {
    paused = !!on;
    target(musicBus.gain, paused || !musicOn ? 0 : MUSIC_VOL, t, paused ? 0.05 : 0.2);
    if (!paused && mus.on) mus.next = Math.max(mus.next, t + 0.05);
  }

  // 탭 전환: 숨으면 suspend, 돌아오면 resume
  try {
    document.addEventListener('visibilitychange', function () {
      if (!ctx || offline) return;
      try {
        if (document.hidden) { var p1 = ctx.suspend(); if (p1 && p1.catch) p1.catch(function () {}); }
        else { var p2 = ctx.resume(); if (p2 && p2.catch) p2.catch(function () {}); }
      } catch (e) {}
    });
  } catch (e) {}

  function now() { return ctx.currentTime; }

  return {
    // 반드시 사용자 제스처 핸들러 안에서 호출(첫 탭·시작 버튼). 여러 번 호출해도 안전.
    unlock: function () {
      if (!ensureCtx() || offline) return;
      try {
        if (ctx.state !== 'running') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) {}
      if (mus.want && musicOn && !mus.on) { try { musStart(ctx.currentTime + 0.02); } catch (e) {} }
    },
    // name: open|cascade|umbrella|unumbrella|chord|holdTick|lose|win|start|uiTap
    play: function (name, opts) {
      try {
        if (!ready() || !sfx.hasOwnProperty(name)) return;
        sfx[name](now() + 0.01, opts || {});
      } catch (e) {}
    },
    startMusic: function () {
      mus.want = true;
      try { if (running() && musicOn) musStart(now() + 0.02); } catch (e) {}
    },
    stopMusic: function () {
      mus.want = false;
      try { if (ctx) musStop(now()); } catch (e) {}
    },
    setMusic: function (on) {
      musicOn = !!on;
      try { localStorage.setItem(MUSIC_KEY, musicOn ? '1' : '0'); } catch (e) {}
      try {
        if (!ctx) return;
        var t = now();
        target(musicBus.gain, musicOn && !paused ? MUSIC_VOL : 0, t, 0.1);
        if (musicOn && mus.want && running()) musStart(t + 0.02);
        if (!musicOn) musStop(t);
      } catch (e) {}
    },
    isMusicOn: function () { return musicOn; },
    setPaused: function (on) {
      try { if (ctx) setPausedAt(on, now()); else paused = !!on; } catch (e) {}
    },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      try {
        if (master) { var t = now(); master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, t, 0.02); }
      } catch (e) {}
    },
    isMuted: function () { return muted; },
    // 테스트 전용: OfflineAudioContext에 그래프를 붙여 렌더 검사
    _test: {
      attach: function (c, music) {
        offline = true; paused = false; last = {}; musicOn = !!music;
        openSt = { streak: 0, lastT: -9 };
        mus = { want: false, on: false, gain: null, next: 0, n: 0 }; build(c);
      },
      playAt: function (name, t, opts) { if (sfx.hasOwnProperty(name)) sfx[name](t, opts || {}); },
      musicAt: function (on, t) { if (on) musStart(t); else musStop(t); },
      run: function (t) { tick(t); },
      sfxNames: function () { return Object.keys(sfx); }
    }
  };
})();
