/* ===== 쉬오 미로 (swio-maze) Sound module =====
 * Web Audio API 실시간 합성. 외부 파일/의존성 없음.
 * AudioContext 미지원·생성 실패 시 모든 호출은 조용히 무시된다(게임은 소리 없이 정상 진행).
 * 톤: 쉬는 시간 오락실, 밝은 스티커 팝. D 장조 5음 음계(D E F# A B), sine 마림바·작은 종·'뽁' 팝,
 *     효과음 버스 9kHz 로우패스. 사각파·버저·사이렌(연속 음높이 오르내림)·긴 하강 글리산도 없음.
 * 상용 미로 게임 소리와 닮지 않게: 먹이 소리는 두 음 번갈이가 아닌 "높고 짧은 한 방향 팝 + 무작위 미세 변화",
 *     역전 상태는 오르내리는 사이렌이 아닌 "셰이커 + 띄엄띄엄 종",
 *     추격자 잡기는 쓸어 올리는 글리산도가 아닌 "팝 + 계단식 종 한 음",
 *     잡힘은 긴 하강음이 아닌 "앗! + 퐁 + 빙글 별", 시작은 긴 징글이 아닌 0.9초 "똑·똑·뽁!".
 *
 * 사용법: 사용자 제스처(click/pointerup/keydown) 핸들러 맨 앞에서 Sound.unlock() (시작 버튼 click 필수)
 *   Sound.play('dot') ...           순간 효과음
 *   Sound.power('on'|'warn'|null)   역전 상태 루프(아이템 먹은 프레임 'on', 캐릭터 깜빡임 시작 프레임 'warn', 끝 null)
 *   Sound.near(0..1)                가장 가까운 "화면에 보이는" 추격자와의 거리 → 은은한 기척(매 프레임 불러도 됨)
 *   Sound.startMusic()/stopMusic()  배경음악(설정이 켜졌을 때만 실제로 남, 기본 꺼짐)
 *
 * 신호 경로: sfxBus ──────────┐
 *            loopBus(역전 루프)┼→ LP 9kHz → master(음소거) → limiter → destination
 *            nearBus(기척) ────┤
 *            musicBus(BGM) ────┘
 */
const Sound = (function () {
  'use strict';
  var MUTE_KEY = 'swio-maze-muted';
  var MUSIC_KEY = 'swio-maze-music';   // '1' 배경음악 켬 / 그 밖 꺼짐(기본 꺼짐)
  var MASTER_VOL = 0.6;
  var NEAR_MAX = 0.011;                // 기척 최대 크기(아주 작게)
  var MUSIC_VOL = 0.55;                // BGM 버스(개별 음은 레시피 안에서 작게)
  var LOOK = 0.15;                     // 스케줄러 앞보기(초)

  var ctx = null, master = null, limiter = null, tone9k = null, sfxBus = null, loopBus = null, nearBus = null, musicBus = null, noiseBuf = null;
  var muted = false, musicOn = false, offline = false, paused = false;
  var last = {};
  var dotSt = { prevF: 0, streak: 0, lastT: -9 };
  var pw = null;                       // { mode:'on'|'warn', gain, next, n }
  var nearSt = { nodes: null, level: 0, scared: false };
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
    tone9k = ctx.createBiquadFilter(); tone9k.type = 'lowpass'; tone9k.frequency.value = 9000; tone9k.Q.value = 0.5; tone9k.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(tone9k);
    loopBus = ctx.createGain(); loopBus.gain.value = 1; loopBus.connect(tone9k);
    nearBus = ctx.createGain(); nearBus.gain.value = 0; nearBus.connect(tone9k);
    musicBus = ctx.createGain(); musicBus.gain.value = MUSIC_VOL; musicBus.connect(tone9k);

    // 노이즈 버퍼 1개(2초, 모노, 고정 시드 xorshift32 — 정수 연산만)
    var len = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 20261212 | 0;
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

  // ---------- 음원 기본 블록 (노드 생성 즉시 값을 넣고, 0.0001에서 지수 어택/감쇠 — 클릭음 방지) ----------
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
      s.start(t, Math.random() * 1.6); s.stop(t + dur + 0.03);
    } catch (e) {}
  }
  // 짧은 입소리 음절: triangle → 로우패스(입 모양) 자동화. cuts = [[시각비율, 컷오프], ...]
  function syll(t, dur, vol, f0, f1, cuts, q, dest) {
    try {
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f0; o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
      f.type = 'lowpass'; f.Q.value = q || 2; f.frequency.value = cuts[0][1]; f.frequency.setValueAtTime(cuts[0][1], t);
      for (var i = 1; i < cuts.length; i++) f.frequency.exponentialRampToValueAtTime(cuts[i][1], t + dur * cuts[i][0]);
      g.gain.value = 0;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
      g.gain.setValueAtTime(vol, t + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(dest || sfxBus);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function mallet(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.003, dest);
    tone('sine', f * 4, 0, t, Math.min(0.03, dur * 0.3), vol * 0.08, 0.001, dest);
  }
  function bell(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.002, dest);
    tone('sine', f * 2, 0, t, dur * 0.35, vol * 0.25, 0.002, dest);
    tone('sine', f * 3, 0, t, dur * 0.15, vol * 0.07, 0.001, dest);
  }
  // 스티커 '뽁': 짧게 위로 튀는 sine + 아주 짧은 공기 소리
  function pop(f, t, vol, dest) {
    tone('sine', f * 0.55, f, t, 0.06, vol, 0.002, dest, 0.03);
    noise(t, 0.012, vol * 0.35, 'bandpass', 2500, 0, 1.2, 0.0005, dest);
  }
  // 나무 블록 '똑'
  function wood(f, t, vol, dest) {
    tone('sine', f, f * 0.92, t, 0.05, vol, 0.001, dest);
    tone('sine', f * 2.4, 0, t, 0.015, vol * 0.3, 0.0005, dest);
  }
  function duck(bus, base, t, hold) {
    try { bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(base * 0.3, t, 0.05); bus.gain.setTargetAtTime(base, t + hold, 0.4); } catch (e) {}
  }

  // D 장조 5음 음계(D E F# A B)
  var N = { B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94,
            D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0, A4: 440.0, B4: 493.88,
            D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880.0, B5: 987.77,
            D6: 1174.66, E6: 1318.51, Fs6: 1479.98, A6: 1760.0, B6: 1975.53, D7: 2349.32 };
  var CATCH_NOTES = [N.A5, N.B5, N.D6, N.E6, N.Fs6];   // 연속 잡기 n=1,2,3,4,5+ — 계단식 한 음(글리산도 아님)

  // ---------- 효과음 ----------
  var sfx = {
    button: function (t) {
      if (throttled('button', t, 0.05)) return;
      tone('sine', 700, 520, t, 0.05, 0.10, 0.002);
      noise(t, 0.018, 0.03, 'bandpass', 2400, 0, 1.2, 0.001);
    },
    // 먹이 먹기(아주 잦음): 높고 짧은 한 방향 '틱' 팝(1.8~2.6kHz, 35ms).
    //  - 음높이: 기준 2.2kHz에서 ±9% 무작위, 직전 음과 2% 이상 다르게(같은 음 반복 없음), 패턴·번갈이 없음
    //  - 연속(0.5초 안에 다음 먹이)일수록 조금씩 작아짐(최소 60%) → 긴 줄을 먹어도 피곤하지 않음, 0.5초 쉬면 원래 크기
    //  - 45ms 스로틀(같은 프레임 중복 방지)
    dot: function (t) {
      if (throttled('dot', t, 0.045)) return;
      dotSt.streak = (t - dotSt.lastT < 0.5 && t >= dotSt.lastT) ? dotSt.streak + 1 : 0;
      dotSt.lastT = t;
      var f, g = 0;
      do { f = 2200 * rnd(0.91, 1.09); } while (Math.abs(f / (dotSt.prevF || 1) - 1) < 0.02 && g++ < 5);
      dotSt.prevF = f;
      var v = 0.034 * Math.max(0.6, 1 - dotSt.streak * 0.025);
      tone('sine', f * 0.82, f, t, 0.035, v, 0.0015, null, 0.012);
      noise(t, 0.008, v * 0.5, 'highpass', 4000, 0, 0.7, 0.0005);
    },
    // 역전 아이템 먹기: 큰 스티커 '뽁!' + 반짝 3음 위로(D6 F#6 A6) + 셰이커 '샤라락'
    power: function (t) {
      if (throttled('power', t, 0.2)) return;
      pop(900, t, 0.09);
      var run = [N.D6, N.Fs6, N.A6], i;
      for (i = 0; i < run.length; i++) bell(run[i], t + 0.05 + i * 0.05, 0.25, 0.045);
      noise(t + 0.05, 0.3, 0.03, 'highpass', 6000, 0, 0.7, 0.05);
    },
    // 추격자 잡기 opts.n(이번 역전 중 몇 번째, 1부터): 팡 '탁' + 계단식 종 한 음(n이 클수록 한 칸 위) + 같은 음 5도 위 메아리
    catch: function (t, o) {
      if (throttled('catch', t, 0.08)) return;
      var n = clamp(Math.round(num(o.n, 1)), 1, CATCH_NOTES.length), f = CATCH_NOTES[n - 1];
      noise(t, 0.04, 0.09, 'bandpass', 1300, 700, 0.9, 0.001);
      tone('sine', 300, 170, t, 0.07, 0.08, 0.002);
      bell(f, t + 0.04, 0.32, 0.06);
      bell(f * 1.5, t + 0.13, 0.28, 0.03);
    },
    // 보너스 아이템(있으면): '뽁' + 종 두 음 B5 → E6
    bonus: function (t) {
      if (throttled('bonus', t, 0.2)) return;
      pop(1200, t, 0.06);
      bell(N.B5, t + 0.05, 0.22, 0.045);
      bell(N.E6, t + 0.12, 0.3, 0.045);
    },
    // 목숨 하나 더(있으면): 마림바 A5 D6 + 종 A6
    life: function (t) {
      if (throttled('life', t, 0.5)) return;
      mallet(N.A5, t, 0.2, 0.07); mallet(N.D6, t + 0.08, 0.25, 0.07); bell(N.A6, t + 0.18, 0.4, 0.04);
    },
    // 잡힘: '앗!'(짧은 입소리 위로) + 부딪힘 '퐁' + 머리 위 빙글 별 '찌링찌링'(F#6/A6 번갈이 3번, 점점 작게). 0.7초, 긴 하강음 없음
    hit: function (t) {
      if (throttled('hit', t, 0.6)) return;
      syll(t, 0.13, 0.09, 420, 560, [[0, 700], [0.4, 1600], [1, 900]], 2);
      tone('sine', 260, 160, t + 0.1, 0.12, 0.09, 0.002);
      noise(t + 0.1, 0.05, 0.05, 'lowpass', 900, 400, 0.7, 0.002);
      for (var i = 0; i < 6; i++) bell(i % 2 ? N.A6 : N.Fs6, t + 0.24 + i * 0.07, 0.12, 0.03 * (1 - i * 0.12));
    },
    // 판 시작(준비 → 출발): 나무 블록 '똑·똑' + '뽁!' + 종 A5·D6. 0.9초
    start: function (t) {
      if (throttled('start', t, 0.5)) return;
      wood(1500, t, 0.07); wood(1500, t + 0.28, 0.07);
      pop(1000, t + 0.56, 0.08);
      bell(N.A5, t + 0.58, 0.35, 0.05); bell(N.D6, t + 0.6, 0.4, 0.04);
    },
    // 판 클리어: 마림바 D5 E5 F#5 A5 B5 D6(60ms) + D6add 화음 + 종
    clear: function (t) {
      if (throttled('clear', t, 1)) return;
      duck(musicBus, musicOn ? MUSIC_VOL : 0, t, 1.6);
      var run = [N.D5, N.E5, N.Fs5, N.A5, N.B5, N.D6], i;
      for (i = 0; i < run.length; i++) mallet(run[i], t + i * 0.06, 0.2, 0.08);
      var ch = [N.D4, N.Fs4, N.A4, N.E5];
      for (i = 0; i < ch.length; i++) tone('sine', ch[i], 0, t + 0.38 + i * 0.025, 1.1, 0.04, 0.05);
      tone('triangle', N.D3, 0, t + 0.38, 1.0, 0.09, 0.04);
      bell(N.A6, t + 0.4, 0.6, 0.045); bell(N.D7, t + 0.55, 0.5, 0.025);
    },
    // 게임 오버: 마림바 B5 → F#5 두 음 + Bm7 부드러운 화음 + 작은 '똑'. 슬프지 않게, 1초
    over: function (t) {
      if (throttled('over', t, 1)) return;
      duck(musicBus, musicOn ? MUSIC_VOL : 0, t, 1.5);
      mallet(N.B5, t, 0.3, 0.07); mallet(N.Fs5, t + 0.2, 0.35, 0.065);
      var ch = [N.B3, N.D4, N.Fs4, N.A4], i;
      for (i = 0; i < ch.length; i++) tone('sine', ch[i], 0, t + 0.42, 0.7, 0.035, 0.04);
      wood(900, t + 0.95, 0.05);
    },
    // 결과(새 기록 아님): 마림바 A5 → D6
    result: function (t) {
      if (throttled('result', t, 0.5)) return;
      mallet(N.A5, t, 0.25, 0.08); mallet(N.D6, t + 0.1, 0.35, 0.08);
    },
    // 새 기록: 팝 3개 + 마림바 D6 E6 F#6 A6 + Gmaj7 → Dadd9 두 화음 + 종
    record: function (t) {
      if (throttled('record', t, 0.8)) return;
      duck(musicBus, musicOn ? MUSIC_VOL : 0, t, 2.0);
      var i;
      for (i = 0; i < 3; i++) pop(900 + i * 250, t + i * 0.07, 0.06);
      var run = [N.D6, N.E6, N.Fs6, N.A6];
      for (i = 0; i < run.length; i++) mallet(run[i], t + 0.22 + i * 0.055, 0.2, 0.08);
      var c1 = [N.G3, N.B3, N.D4, N.Fs4], c2 = [N.D4, N.Fs4, N.A4, N.E5];
      for (i = 0; i < 4; i++) tone('sine', c1[i], 0, t + 0.45, 0.42, 0.042, 0.02);
      for (i = 0; i < 4; i++) tone('sine', c2[i], 0, t + 0.85, 1.0, 0.04, 0.02);
      tone('triangle', N.D3, 0, t + 0.85, 0.9, 0.09, 0.02);
      bell(N.A6, t + 0.85, 0.6, 0.04); bell(N.D7, t + 1.0, 0.5, 0.025);
    }
  };

  // ---------- 역전 상태 루프 ----------
  // 'on'  : 0.2초 간격 셰이커 '츠' + 4칸마다 띄엄띄엄 종(고정 4음 오리지널 배열, 오르내리는 사이렌 아님)
  // 'warn': 셰이커 그대로 + 0.4초 간격 나무 블록 '똑·딱'(끝나 감). 게임은 캐릭터 깜빡임이 시작되는 프레임에 power('warn')
  var PW_BELL = [N.Fs6, N.D6, N.B5, N.E6];
  function pwEvent(p, t) {
    var g = p.gain, step = p.n;
    noise(t, 0.03, (step % 2 ? 0.010 : 0.016), 'highpass', 7000, 0, 0.7, 0.002, g);
    if (p.mode === 'on') {
      if (step % 4 === 0) bell(PW_BELL[(step / 4) % 4], t, 0.3, 0.022, g);
    } else {
      if (step % 2 === 0) wood(step % 4 === 0 ? 1700 : 1350, t, 0.035, g);
    }
    p.n++;
    return t + 0.2;
  }
  function pwSet(mode, t) {
    if (mode !== 'on' && mode !== 'warn') mode = null;
    if (pw && mode) {                         // on ↔ warn: 같은 게이트에서 박자 이어서
      if (pw.mode !== mode) { pw.mode = mode; pw.n = pw.n % 2 ? pw.n + 1 : pw.n; }
      return;
    }
    if (pw) {
      var g = pw.gain; pw = null;
      target(g.gain, 0, t, 0.03);
      if (!offline) setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 1000);
      target(musicBus.gain, musicOn ? MUSIC_VOL : 0, t, 0.3);
      setNearScared(false, t);
    }
    if (!mode) return;
    var gg = ctx.createGain(); gg.gain.value = 1; gg.connect(loopBus);
    pw = { mode: mode, gain: gg, next: t, n: 0 };
    target(musicBus.gain, musicOn ? MUSIC_VOL * 0.3 : 0, t, 0.1);   // 역전 중 BGM은 작게
    setNearScared(true, t);
    tick(t + LOOK);
    ensureTimer();
  }

  // ---------- 추격자 기척(near) ----------
  // 부드러운 '부르르'(triangle 2개 살짝 어긋남, 22Hz 떨림, LP 1.2kHz). 음높이 고정 — 크기만 거리로 바뀜(사이렌처럼 음높이가 오르내리지 않음)
  // 역전 중에는 한 옥타브 위·떨림 빠르게(겁먹은 소리). 좌우 패닝 없음.
  function buildNear(t) {
    var n = { osc: [] };
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = 0.7;
    var am = ctx.createGain(); am.gain.value = 0.6;
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'triangle'; o1.frequency.value = 196; o2.type = 'triangle'; o2.frequency.value = 198.5;
    var trem = ctx.createOscillator(), tg = ctx.createGain();
    trem.type = 'sine'; trem.frequency.value = 22; tg.gain.value = 0.4;
    trem.connect(tg); tg.connect(am.gain);
    o1.connect(lp); o2.connect(lp); lp.connect(am); am.connect(nearBus);
    o1.start(t); o2.start(t); trem.start(t);
    n.osc.push(o1, o2, trem); n.o1 = o1; n.o2 = o2; n.trem = trem;
    return n;
  }
  function setNearScared(on, t) {
    nearSt.scared = !!on;
    var n = nearSt.nodes; if (!n) return;
    var k = on ? 2 : 1;
    target(n.o1.frequency, 196 * k, t, 0.05); target(n.o2.frequency, 198.5 * k, t, 0.05); target(n.trem.frequency, on ? 34 : 22, t, 0.05);
  }
  function nearLevel(lv, t) {
    lv = clamp(num(lv, 0), 0, 1);
    nearSt.level = lv;
    if (lv > 0 && !nearSt.nodes) { try { nearSt.nodes = buildNear(t); setNearScared(nearSt.scared, t); } catch (e) { nearSt.nodes = null; return; } }
    if (!nearSt.nodes) return;
    target(nearBus.gain, paused ? 0 : NEAR_MAX * lv * lv, t, 0.12);   // 제곱: 멀리서는 거의 안 들리고 가까울 때만
  }
  function nearKill(t) {
    nearSt.level = 0;
    target(nearBus.gain, 0, t, 0.05);
    var n = nearSt.nodes; nearSt.nodes = null;
    if (!n) return;
    for (var k = 0; k < n.osc.length; k++) { try { n.osc[k].stop(t + 0.4); } catch (e) {} }
  }

  // ---------- 배경음악(선택, 기본 꺼짐) ----------
  // 88 BPM 8분음표(0.34초) 32칸 루프 ≈ 10.9초. 마림바 멜로디(작게) + triangle 베이스. 오리지널 배열.
  // 화음 진행: D - Bm - G - A (칸 0/8/16/24)
  var MEL = [N.A5, 0, N.Fs5, 0, N.E5, N.Fs5, 0, 0,   N.D5, 0, N.Fs5, 0, N.B5, 0, N.A5, 0,
             N.B4, 0, N.D5, 0, N.E5, 0, N.D5, N.B4,   N.A4, 0, 0, N.E5, N.Fs5, 0, 0, 0];
  var BASS = [N.D3, N.B2, N.G3 / 2, N.A3 / 2];   // ×2 근음, ×3 5도
  var MSTEP = 60 / 88 / 2;
  function musEvent(m, t) {
    var s = m.n % 32, f = MEL[s];
    if (f) mallet(f, t + rnd(0, 0.006), 0.32, 0.03, m.gain);
    if (s % 8 === 0) tone('triangle', BASS[s / 8] * 2, 0, t, MSTEP * 7, 0.05, 0.03, m.gain);
    if (s % 8 === 4) tone('triangle', BASS[s / 8 | 0] * 3, 0, t, MSTEP * 3, 0.025, 0.02, m.gain);
    if (s % 2 === 1) noise(t, 0.02, 0.006, 'highpass', 7000, 0, 0.7, 0.001, m.gain);
    m.n++;
    return t + MSTEP;
  }
  function musStart(t) {
    if (mus.on) return;
    var g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.3); g.connect(musicBus);
    mus.on = true; mus.gain = g; mus.next = t + 0.05; mus.n = 0;
    tick(t + LOOK); ensureTimer();
  }
  function musStop(t) {
    if (!mus.on) return;
    var g = mus.gain; mus.on = false; mus.gain = null;
    target(g.gain, 0, t, 0.25);
    if (!offline) setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 2000);
  }

  // 앞보기 스케줄러
  function tick(until) {
    if (paused) return;
    var gd = 0;
    while (pw && pw.next < until && gd++ < 64) pw.next = pwEvent(pw, pw.next);
    gd = 0;
    while (mus.on && mus.next < until && gd++ < 64) mus.next = musEvent(mus, mus.next);
  }
  function ensureTimer() {
    if (offline || timer) return;
    try {
      timer = setInterval(function () {
        try {
          if (!ctx || ctx.state !== 'running') return;
          if (!pw && !mus.on) { clearInterval(timer); timer = null; return; }
          var now = ctx.currentTime;
          if (pw && pw.next < now) pw.next = now + 0.02;          // 탭 전환 등으로 밀렸으면 지금부터
          if (mus.on && mus.next < now) mus.next = now + 0.02;
          tick(now + LOOK);
        } catch (e) {}
      }, 30);
    } catch (e) {}
  }
  function setPausedAt(on, t) {
    paused = !!on;
    target(loopBus.gain, paused ? 0 : 1, t, paused ? 0.03 : 0.08);
    target(musicBus.gain, paused || !musicOn ? 0 : (pw ? MUSIC_VOL * 0.3 : MUSIC_VOL), t, paused ? 0.05 : 0.2);
    target(nearBus.gain, paused ? 0 : NEAR_MAX * nearSt.level * nearSt.level, t, 0.05);
    if (!paused) {
      if (pw) pw.next = Math.max(pw.next, t + 0.05);
      if (mus.on) mus.next = Math.max(mus.next, t + 0.05);
    }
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

  function now() { return ctx.currentTime; }

  return {
    // 반드시 사용자 제스처 핸들러 안에서 호출(시작 버튼 click 필수). 여러 번 호출해도 안전.
    unlock: function () {
      if (!ensureCtx() || offline) return;
      try {
        if (ctx.state !== 'running') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) {}
      if (mus.want && musicOn && !mus.on) { try { musStart(ctx.currentTime + 0.02); } catch (e) {} }
    },
    // name: button|dot|power|catch|bonus|life|hit|start|clear|over|result|record   opts: catch {n:1..}
    play: function (name, opts) {
      try {
        if (!ready() || !sfx.hasOwnProperty(name)) return;
        sfx[name](now() + 0.01, opts || {});
      } catch (e) {}
    },
    // 역전 상태: 'on'(아이템 먹은 프레임) / 'warn'(깜빡임 시작 프레임) / null(끝·잡힘·판 끝)
    power: function (mode) {
      try {
        if (!ctx) return;
        if (mode && !ready()) mode = null;
        pwSet(mode, now() + 0.01);
      } catch (e) {}
    },
    isPower: function () { return pw ? pw.mode : null; },
    // 기척 0..1 — 게임이 "화면에 보이는" 추격자 중 가장 가까운 거리로 계산해 넘긴다. 0이면 조용
    near: function (level) {
      try {
        if (!ctx || !running()) return;
        if (muted) level = 0;
        nearLevel(level, now());
      } catch (e) {}
    },
    // 판 끝·처음으로: 역전 루프·기척을 모두 멈춤(BGM은 그대로 — 필요하면 stopMusic)
    stopAll: function () {
      try { if (!ctx) return; var t = now(); pwSet(null, t); nearKill(t); } catch (e) {}
    },
    // 배경음악: 판 시작에 startMusic, 판 끝에 stopMusic. 설정(setMusic)이 꺼져 있으면 아무 소리도 나지 않는다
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
        target(musicBus.gain, musicOn && !paused ? (pw ? MUSIC_VOL * 0.3 : MUSIC_VOL) : 0, t, 0.1);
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
        offline = true; paused = false; last = {}; pw = null; musicOn = !!music;
        dotSt = { prevF: 0, streak: 0, lastT: -9 }; nearSt = { nodes: null, level: 0, scared: false };
        mus = { want: false, on: false, gain: null, next: 0, n: 0 }; build(c);
        if (!musicOn) musicBus.gain.value = 0;
      },
      playAt: function (name, t, opts) { if (sfx.hasOwnProperty(name)) sfx[name](t, opts || {}); },
      powerAt: function (mode, t) { pwSet(mode, t); },
      nearAt: function (lv, t) { nearLevel(lv, t); },
      nearKillAt: function (t) { nearKill(t); },
      musicAt: function (on, t) { if (on) musStart(t); else musStop(t); },
      pauseAt: function (on, t) { setPausedAt(on, t); },
      run: function (t) { tick(t); },
      sfxNames: function () { return Object.keys(sfx); }
    }
  };
})();
