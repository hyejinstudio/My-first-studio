/* ===== 쉬오의 연말 트리 (xmas-tree) Sound module =====
 * Web Audio API 실시간 합성. 외부 파일·의존성 없음.
 * AudioContext 미지원·생성 실패 시 모든 호출은 조용히 무시된다(게임은 소리 없이 정상 진행).
 * 톤: 따뜻한 겨울밤 오르골. C 장조 5음 음계(C D E G A) 중심, 사인 종·유리 방울·작은 짤랑이.
 *     효과음·BGM 모두 7kHz 로우패스 + 아주 옅은 메아리(딜레이)로 부드럽게. 전체 볼륨 낮음.
 * BGM은 오리지널 3/4박 8마디 오르골 루프(기존 캐럴 멜로디 사용 안 함).
 *
 * 사용법: 모든 사용자 제스처(pointerdown/click/keydown) 핸들러 맨 앞에서 Sound.unlock()
 *   → 첫 unlock 때 BGM 설정이 켜져 있으면(기본 켜짐) 오르골이 자동 시작.
 *   Sound.play('place', {kind:'bauble'}) ...  자세한 목록은 sound.md
 *
 * 신호 경로: sfxBus ─┐
 *            musicBus ┼→ LP 7kHz ─┬→ master(음소거) → limiter → destination
 *                     │           └→ delay(메아리) ┘
 */
const Sound = (function () {
  'use strict';
  var MUTE_KEY = 'xmas-tree-muted';     // '1' 음소거
  var MUSIC_KEY = 'xmas-tree-music';    // '0' 이면 BGM 꺼짐, 그 밖(없음 포함) 켜짐 — 기본 켜짐
  var MASTER_VOL = 0.45;
  var MUSIC_VOL = 0.5;
  var BPM = 96;                          // 4분음표 기준, 한 칸 = 8분음표
  var LOOK = 0.3;

  var ctx = null, master = null, limiter = null, lp = null, sfxBus = null, musicBus = null, noiseBuf = null;
  var muted = false, musicPref = true, offline = false;
  var last = {}, voices = {};
  var music = { want: false, on: false, step: 0, nextAt: 0, timer: null, stopTimer: null };

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }
  try { musicPref = localStorage.getItem(MUSIC_KEY) !== '0'; } catch (e) { musicPref = true; }

  function build(c) {
    ctx = c;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.knee.value = 4; limiter.ratio.value = 12;
    limiter.attack.value = 0.003; limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : MASTER_VOL; master.connect(limiter);
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; lp.Q.value = 0.5; lp.connect(master);
    // 옅은 메아리: 0.21초 딜레이, 되먹임 0.22, 젖은 소리 0.16
    try {
      var dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), dlp = ctx.createBiquadFilter();
      dl.delayTime.value = 0.21; fb.gain.value = 0.22; wet.gain.value = 0.16;
      dlp.type = 'lowpass'; dlp.frequency.value = 3500;
      lp.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(wet); wet.connect(master);
    } catch (e) {}
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(lp);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(lp);
    var len = Math.floor(ctx.sampleRate * 1.5);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), seed = 20261225 | 0;
    for (var j = 0; j < len; j++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; d[j] = (seed >>> 0) / 2147483648 - 1; }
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
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  // 겹침 제한: 같은 key는 gap초 안에 다시 울리지 않고, 동시에 max개까지만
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
      g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || sfxBus);
      s.start(t, Math.random() * 1.0); s.stop(t + dur + 0.03);
    } catch (e) {}
  }
  // 유리 방울: 기음 + 비정수 배음(2.76, 5.4) — 맑은 "딩"
  function glass(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.002, dest);
    tone('sine', f * 2.76, 0, t, dur * 0.3, vol * 0.22, 0.001, dest);
    tone('sine', f * 5.4, 0, t, dur * 0.1, vol * 0.07, 0.001, dest);
  }
  // 오르골 빗살: 기음 + 2배·3배 짧게
  function comb(f, t, dur, vol, dest) {
    tone('sine', f, 0, t, dur, vol, 0.003, dest);
    tone('sine', f * 2, 0, t, dur * 0.3, vol * 0.18, 0.002, dest);
    tone('triangle', f * 3, 0, t, dur * 0.08, vol * 0.05, 0.001, dest);
  }
  // 작은 짤랑이(썰매 방울): 고음 3알 + 고역 노이즈
  function jingle(f, t, vol) {
    for (var i = 0; i < 3; i++) {
      var tt = t + i * 0.035 + rnd(0, 0.01), ff = f * rnd(0.98, 1.03) * (i === 1 ? 1.26 : 1);
      tone('sine', ff, 0, tt, 0.28, vol, 0.002);
      tone('sine', ff * 2.4, 0, tt, 0.08, vol * 0.3, 0.001);
    }
    noise(t, 0.22, vol * 0.5, 'highpass', 6500, 6500, 0.7, 0.003);
  }
  function mallet(f, t, dur, vol) {
    tone('triangle', f, 0, t, dur, vol, 0.003);
    tone('sine', f * 4, 0, t, 0.03, vol * 0.12, 0.001);
  }
  function snowTick(f, t, vol) {
    noise(t, 0.07, vol * 0.9, 'bandpass', 5200, 7000, 2.5, 0.002);
    noise(t + 0.05, 0.06, vol * 0.6, 'bandpass', 6200, 8000, 2.5, 0.002);
    tone('sine', f, 0, t + 0.02, 0.35, vol * 0.5, 0.003);
  }

  // C 장조 5음 음계(C5~A6, 10음): 위로 갈수록 높게
  var PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];
  function pickPenta(y) { // y: 0(트리 꼭대기)~1(아래). 없으면 무작위
    if (typeof y !== 'number' || !isFinite(y)) return PENTA[Math.floor(Math.random() * PENTA.length)];
    return PENTA[clamp(Math.round((1 - clamp(y, 0, 1)) * (PENTA.length - 1)), 0, PENTA.length - 1)];
  }

  // 장식 종류별 소리(놓기·두드리기 공통). f = 음높이(Hz), v = 크기 배율
  function ornament(kind, f, t, v) {
    switch (kind) {
      case 'bell': jingle(f * 1.5, t, 0.05 * v); break;
      case 'snow': snowTick(f * 2, t, 0.09 * v); break;
      case 'ribbon':
        noise(t, 0.16, 0.035 * v, 'bandpass', 1200, 3200, 1.2, 0.01);
        tone('triangle', f, 0, t + 0.04, 0.4, 0.07 * v, 0.006); break;
      case 'cane': mallet(f, t, 0.35, 0.1 * v); break;
      case 'lights':
        tone('sine', f * 2, 0, t, 0.12, 0.07 * v, 0.002);
        tone('sine', f * 2.5, 0, t + 0.04, 0.12, 0.055 * v, 0.002); break;
      case 'star':
        glass(f, t, 1.1, 0.07 * v); glass(f * 1.5, t + 0.05, 1.0, 0.045 * v);
        noise(t, 0.4, 0.02 * v, 'highpass', 7000, 9000, 0.7, 0.02); break;
      case 'special':
        comb(f, t, 0.9, 0.08 * v); comb(f * 1.25, t + 0.06, 0.8, 0.05 * v); break;
      default: glass(f, t, 0.9, 0.09 * v); // bauble
    }
  }

  var sfx = {
    place: function (t, o) {
      var k = o.kind || 'bauble';
      if (!gate('place', t, 0.05, 4, 0.9)) return;
      var m = k === 'star' ? 84 : pickPenta(o.y);
      ornament(k, mtof(m), t, 1);
    },
    remove: function (t) {
      if (!gate('remove', t, 0.06, 2, 0.15)) return;
      tone('sine', 620, 340, t, 0.14, 0.07, 0.004);
      noise(t, 0.05, 0.015, 'bandpass', 2000, 1200, 1, 0.002);
    },
    undo: function (t) {
      if (!gate('undo', t, 0.08, 2, 0.3)) return;
      mallet(mtof(79), t, 0.18, 0.06); mallet(mtof(76), t + 0.08, 0.25, 0.06);
    },
    starHint: function (t) {
      if (!gate('starHint', t, 0.8, 1, 0.6)) return;
      glass(mtof(96), t, 0.5, 0.03); glass(mtof(100), t + 0.12, 0.5, 0.025);
    },
    lightUp: function (t, o) {
      if (!gate('lightUp', t, 1.0, 1, 3.5)) return;
      var dur = clamp(+o.dur || 2.5, 0.8, 5);
      var notes = [60, 64, 67, 72, 76, 79, 84];       // C–E–G–C 상승
      var step = dur / (notes.length);
      for (var i = 0; i < notes.length; i++) glass(mtof(notes[i]), t + i * step, 1.4, 0.05 + i * 0.006);
      // 은은한 C 장조 화음이 차오름
      [48, 60, 64, 67].forEach(function (m, j) {
        try {
          var os = ctx.createOscillator(), g = ctx.createGain();
          os.type = j ? 'triangle' : 'sine'; os.frequency.value = mtof(m);
          g.gain.value = 0; g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.018, t + dur * 0.9);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
          os.connect(g); g.connect(sfxBus); os.start(t); os.stop(t + dur + 1.3);
        } catch (e) {}
      });
      jingle(mtof(96), t + dur, 0.035);
      noise(t + dur, 0.8, 0.015, 'highpass', 7000, 9000, 0.7, 0.05);
      duck(t, dur + 0.8);
    },
    tapOrnament: function (t, o) {
      if (!gate('tap', t, 0.04, 8, 1.0)) return;
      ornament(o.kind || 'bauble', mtof(o.kind === 'star' ? 84 : pickPenta(o.y)), t, 0.9);
    },
    giftOpen: function (t) {
      if (!gate('giftOpen', t, 0.3, 1, 1.2)) return;
      noise(t, 0.35, 0.04, 'bandpass', 800, 4000, 1.2, 0.03);   // 리본 스르륵
      tone('sine', 300, 700, t + 0.33, 0.09, 0.06, 0.003);       // 뚜껑 퐁
      [79, 84, 88].forEach(function (m, i) { glass(mtof(m), t + 0.42 + i * 0.09, 0.8, 0.06); });
    },
    sockHang: function (t) {
      if (!gate('sockHang', t, 0.2, 1, 0.6)) return;
      tone('sine', 190, 110, t, 0.16, 0.09, 0.004);              // 툭
      jingle(mtof(91), t + 0.08, 0.025);
    },
    wishIn: function (t) {   // 쪽지가 양말에 "쏙" 들어가는 순간에 호출
      if (!gate('wishIn', t, 0.3, 1, 1.4)) return;
      tone('sine', 500, 1400, t, 0.12, 0.06, 0.004);             // 쏙
      tone('sine', 220, 330, t + 0.12, 0.14, 0.06, 0.01);        // 볼록
      [84, 88, 91, 96].forEach(function (m, i) { glass(mtof(m), t + 0.2 + i * 0.05, 1.1, 0.045); }); // 방울 화음
      noise(t + 0.2, 0.5, 0.012, 'highpass', 7500, 9000, 0.7, 0.03);
    },
    hop: function (t) {     // 쉬오 폴짝/박수 반응
      if (!gate('hop', t, 0.15, 1, 0.2)) return;
      tone('triangle', 330, 660, t, 0.16, 0.06, 0.006);
    },
    save: function (t) {
      if (!gate('save', t, 0.3, 1, 0.8)) return;
      noise(t, 0.05, 0.03, 'bandpass', 3000, 2000, 1, 0.002);    // 찰칵(부드럽게)
      glass(mtof(88), t + 0.08, 0.6, 0.05); glass(mtof(96), t + 0.18, 0.7, 0.04);
    },
    uiTap: function (t) {
      if (!gate('uiTap', t, 0.05, 2, 0.06)) return;
      tone('sine', 1100, 0, t, 0.06, 0.04, 0.002);
    }
  };

  // ---------- BGM: 오리지널 3/4박 8마디 오르골 (8분음표 48칸, 약 15초 루프) ----------
  // 화성: C | Am | F | G | C | Em | F G | C
  var MEL = [
    76, 0, 79, 0, 77, 76,   72, 0, 0, 0, 74, 76,
    77, 0, 81, 0, 79, 77,   74, 0, 0, 0, 0, 0,
    76, 0, 79, 0, 84, 83,   81, 0, 79, 0, 0, 76,
    77, 0, 76, 0, 74, 0,    72, 0, 0, 0, 0, 0
  ];
  var BASS = [48, 45, 41, 43, 48, 40, 41, 48];
  var CHORD = [[64, 67], [64, 69], [65, 69], [62, 67], [64, 67], [64, 67], [65, 69], [64, 67]];
  function musicStep(s, t) {
    var bar = Math.floor(s / 6), pos = s % 6;
    if (MEL[s]) comb(mtof(MEL[s]), t, 1.2, 0.05, musicBus);
    if (pos === 0) comb(mtof(BASS[bar] + 12), t, 1.6, 0.035, musicBus);
    if (pos === 2 || pos === 4) {
      var ch = CHORD[bar];
      if (bar === 6 && pos === 4) ch = [62, 67];               // F→G
      comb(mtof(ch[0]), t, 0.6, 0.016, musicBus); comb(mtof(ch[1]), t + 0.01, 0.6, 0.014, musicBus);
    }
  }
  function pump(until) {
    var st = 60 / BPM / 2;
    while (music.nextAt <= until) { musicStep(music.step % 48, music.nextAt); music.step++; music.nextAt += st; }
  }
  function schedule() {
    music.timer = null;
    if (!music.on || !ctx) return;
    try {
      if (ctx.currentTime - music.nextAt > 0.3) music.nextAt = ctx.currentTime + 0.05; // 밀린 음 몰아치지 않음
      pump(ctx.currentTime + LOOK);
    } catch (e) {}
    music.timer = setTimeout(schedule, 100);
  }
  function setMusicGain(v, tc) {
    try { var t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(v, t, tc || 0.4); } catch (e) {}
  }
  function duck(t, len) { // 점등 중 BGM 살짝 낮춤
    if (!music.on) return;
    try {
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setTargetAtTime(MUSIC_VOL * 0.3, t, 0.15);
      musicBus.gain.setTargetAtTime(MUSIC_VOL, t + len, 0.6);
    } catch (e) {}
  }
  function musicOn() {
    if (!ctx || !running()) return;
    if (music.stopTimer) { clearTimeout(music.stopTimer); music.stopTimer = null; }
    setMusicGain(MUSIC_VOL, 0.6);                             // 천천히 페이드인
    if (music.on) { if (!music.timer && !offline) schedule(); return; }
    music.on = true; music.step = 0; music.nextAt = ctx.currentTime + 0.1;
    if (!offline) schedule();
  }
  function musicOff() {
    if (!music.on || !ctx) return;
    setMusicGain(0, 0.3);
    if (music.stopTimer) clearTimeout(music.stopTimer);
    music.stopTimer = setTimeout(function () {
      music.stopTimer = null; music.on = false;
      if (music.timer) { clearTimeout(music.timer); music.timer = null; }
    }, 1200);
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
    // 사용자 제스처 핸들러 안에서 호출(여러 번 안전). 첫 호출 때 BGM(기본 켜짐) 시작.
    unlock: function () {
      if (!ensureCtx() || offline) return;
      try {
        var after = function () { if (musicPref && !music.on) { music.want = true; musicOn(); } };
        if (ctx.state !== 'running') {
          var p = ctx.resume();
          if (p && p.then) p.then(after, function () {});
        }
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
        if (ctx.state === 'running') after();
      } catch (e) {}
    },
    // name: place|remove|undo|starHint|lightUp|tapOrnament|giftOpen|sockHang|wishIn|hop|save|uiTap
    // opts: place/tapOrnament {kind, y(0=꼭대기~1=아래)}, lightUp {dur}
    play: function (name, opts) {
      try {
        if (!running() || muted || !sfx.hasOwnProperty(name)) return;
        sfx[name](ctx.currentTime + 0.01, opts || {});
      } catch (e) {}
    },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      try { if (master) { var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, t, 0.03); } } catch (e) {}
    },
    toggleMuted: function () { this.setMuted(!muted); return muted; },
    isMuted: function () { return muted; },
    // BGM만 켜기/끄기(설정 저장, 기본 켜짐). 효과음은 그대로.
    setMusicOn: function (on) {
      musicPref = !!on;
      try { localStorage.setItem(MUSIC_KEY, musicPref ? '1' : '0'); } catch (e) {}
      if (musicPref) { music.want = true; musicOn(); } else musicOff();
    },
    isMusicOn: function () { return musicPref; },
    startMusic: function () { music.want = true; if (musicPref) musicOn(); },
    stopMusic: function () { music.want = false; musicOff(); },
    // 테스트 전용: OfflineAudioContext에 그래프를 붙여 렌더 검사
    _test: {
      attach: function (c) { offline = true; last = {}; voices = {}; build(c); },
      playAt: function (name, t, opts) { if (sfx.hasOwnProperty(name)) sfx[name](t, opts || {}); },
      startMusicAt: function (t) { music.on = true; music.step = 0; music.nextAt = t; musicBus.gain.value = MUSIC_VOL; },
      pump: function (until) { pump(until); },
      sfxNames: function () { return Object.keys(sfx); }
    }
  };
})();
