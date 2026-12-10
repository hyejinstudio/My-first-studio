/* ===== 밥알이의 딴짓 밥상 (bap-ttanjit) Sound module =====
 * Web Audio API 실시간 합성. 외부 파일/의존성 없음.
 * AudioContext 미지원·생성 실패 시 모든 호출은 조용히 무시된다(게임은 소리 없이 정상 진행).
 * 톤: 저녁 부엌. F 장조 5음 음계(F G A C D), sine 마림바·작은 종, 효과음 버스 8kHz 로우패스, 버저·사각파 없음.
 *
 * 사용법: 사용자 제스처(click/pointerup/keydown) 핸들러 맨 앞에서 Sound.unlock() →
 *   판 시작: Sound.startAmbient()                 (물소리 켜진 상태로 시작)
 *   진짜 신호(물줄기 그림이 끊기는 바로 그 프레임): Sound.waterOff()   / 다시 틀 때: Sound.waterOn()
 *   딴짓 도착(점수가 오르기 시작하는 순간): Sound.activity('drum'|'comic'|'plane') / 떠날 때: Sound.activity(null)
 *   순간 효과음: Sound.play('card', { kind: 'plane' }), Sound.play('dash', { dur: 1.3 }), Sound.play('eat') ...
 *
 * [공정성] 소리는 화면에 이미 보이는 것과 같은 순간·같은 정보만 낸다.
 *   - 물소리는 waterOff()가 불린 순간부터 끊긴다(미리 줄어들지 않음, 예고음 없음). 가짜 신호 때는 waterOff()를 부르지 않는다.
 *   - 판 도중에는 물소리를 절대 덕킹하지 않는다(다른 소리 때문에 물소리가 작아지면 가짜 "끊김"처럼 들리므로).
 *     덕킹은 판이 끝난 뒤(timeUp·over·record)에만.
 *   - 딴짓 루프는 물소리보다 충분히 작고 성기게(사이사이 빈틈) 만들어 물소리 끊김을 가리지 않는다.
 *
 * 신호 경로: sfxBus → LP 8kHz ───────────────────────┐
 *            actBus(딴짓 루프, 딴짓마다 새 게이트) ──┤
 *            waterGate(물 켜짐/끊김) → ambBus ─────────┴→ master(음소거) → limiter → destination
 */
const Sound = (function () {
  'use strict';
  var MUTE_KEY = 'bap-ttanjit-muted';
  var MASTER_VOL = 0.6;
  var AMB_VOL = 1.0;
  var WATER_LV = 0.075;     // 물줄기 바탕 크기
  var ACT_LV = 1.0;         // 딴짓 루프 버스(개별 음량은 레시피 안에서 작게)
  var DUCK = 0.35;          // 판이 끝난 뒤 팡파레 때만 물소리를 낮추는 비율
  var OFF_TC = 0.016;       // 물 끊김 시간 상수(약 50ms 안에 −27dB = '뚝')
  var ON_TC = 0.05;         // 물 다시 틀기
  var LOOK = 0.15;          // 스케줄러 앞보기(초)

  var ctx = null, master = null, limiter = null, sfxBus = null, sfxTone = null;
  var ambBus = null, ambDuck = null, waterGate = null, actBus = null, noiseBuf = null;
  var muted = false, offline = false, paused = false;
  var last = {};
  var amb = { want: false, on: false, nodes: null, stopTimer: null };
  var water = { on: true, nextBub: 0 };
  var act = null;           // { kind, gain, next, step, n }
  var timer = null;

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }

  function build(c) {
    ctx = c;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 2; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.15;
    limiter.connect(ctx.destination);

    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    master.connect(limiter);

    sfxTone = ctx.createBiquadFilter();
    sfxTone.type = 'lowpass'; sfxTone.frequency.value = 8000; sfxTone.Q.value = 0.5;
    sfxTone.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(sfxTone);

    actBus = ctx.createGain(); actBus.gain.value = ACT_LV; actBus.connect(sfxTone);

    ambDuck = ctx.createGain(); ambDuck.gain.value = 1; ambDuck.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(ambDuck);
    waterGate = ctx.createGain(); waterGate.gain.value = 1; waterGate.connect(ambBus);

    // 노이즈 버퍼 1개(4초, 스테레오, 고정 시드). 루프 이음매 20ms 교차 페이드
    var len = Math.floor(ctx.sampleRate * 4);
    noiseBuf = ctx.createBuffer(2, len, ctx.sampleRate);
    var seed = 20261210 | 0;
    for (var ch = 0; ch < 2; ch++) {
      var d = noiseBuf.getChannelData(ch);
      // xorshift32(정수 연산만) — 곱셈 LCG를 double로 돌리면 정밀도가 깨져 짧은 주기로 반복되므로 쓰지 않는다
      for (var j = 0; j < len; j++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; d[j] = (seed >>> 0) / 2147483648 - 1; }
      var xf = Math.floor(ctx.sampleRate * 0.02);
      for (var k = 0; k < xf; k++) { var a = k / xf; d[len - xf + k] = d[len - xf + k] * (1 - a) + d[k] * a; }
    }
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
    last[key] = t;
    return false;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  // ---------- 음원 기본 블록 (노드 생성 즉시 값을 넣고, 0.0001에서 지수 어택/감쇠 — 클릭음 방지) ----------
  function tone(type, f0, f1, t, dur, vol, attack, dest, glide) {
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f0; g.gain.value = 0;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + (glide || dur * 0.8));
      var a = attack || 0.005;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || sfxBus);
      o.start(t); o.stop(t + dur + 0.03);
      return o;
    } catch (e) { return null; }
  }

  function noise(t, dur, vol, ftype, f0, f1, q, attack, dest) {
    try {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf;
      f.type = ftype; f.Q.value = q || 0.8;
      f.frequency.value = f0; g.gain.value = 0;
      f.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      var a = attack || 0.004;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || sfxBus);
      s.start(t, Math.random() * 3.5); s.stop(t + dur + 0.03);
      return s;
    } catch (e) { return null; }
  }

  // 목소리 같은 짧은 음절: triangle 음원 → 로우패스(입 모양) 자동화. fs = [[시각비율, 컷오프], ...]
  function syll(t, dur, vol, f0, f1, cuts, q, dest) {
    try {
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f0; o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
      f.type = 'lowpass'; f.Q.value = q || 2; f.frequency.value = cuts[0][1]; f.frequency.setValueAtTime(cuts[0][1], t);
      for (var i = 1; i < cuts.length; i++) f.frequency.exponentialRampToValueAtTime(cuts[i][1], t + dur * cuts[i][0]);
      g.gain.value = 0;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.025, dur * 0.2));
      g.gain.setValueAtTime(vol, t + dur * 0.6);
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
  // 도자기 밥그릇 '팅': 비배음(×2.71) 섞인 짧은 종
  function bowl(f, t, vol, dest) {
    tone('sine', f, 0, t, 0.16, vol, 0.002, dest);
    tone('sine', f * 2.71, 0, t, 0.06, vol * 0.22, 0.001, dest);
    noise(t, 0.008, vol * 0.4, 'bandpass', 3000, 0, 1.5, 0.0005, dest);
  }
  // 나무 밥상 '톡'
  function knock(t, vol, f, dest) {
    tone('sine', f || 240, (f || 240) * 0.7, t, 0.07, vol, 0.002, dest);
    noise(t, 0.025, vol * 0.5, 'lowpass', 1200, 500, 0.7, 0.001, dest);
  }
  function plop(f, t, vol, dest) {
    tone('sine', f * 0.6, f, t, 0.05, vol, 0.003, dest, 0.03);
  }
  // 발소리 하나(아이 맨발 '톡'): 낮은 짧은 쿵 + 아주 짧은 마찰
  function step(t, vol, f, dest) {
    tone('sine', f, f * 0.75, t, 0.05, vol, 0.002, dest);
    noise(t, 0.02, vol * 0.45, 'bandpass', 900, 600, 1.0, 0.001, dest);
  }

  function duck(t, hold) {
    try {
      ambDuck.gain.cancelScheduledValues(t);
      ambDuck.gain.setTargetAtTime(DUCK, t, 0.05);
      ambDuck.gain.setTargetAtTime(1, t + hold, 0.5);
    } catch (e) {}
  }

  // F 장조 5음 음계
  var N = { F3: 174.61, C4: 261.63, D4: 293.66, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25,
            F5: 698.46, G5: 783.99, A5: 880.0, C6: 1046.5, D6: 1174.66, F6: 1396.91, G6: 1567.98, A6: 1760.0, C7: 2093.0 };
  var KIND_NOTE = { drum: N.C5, comic: N.F5, plane: N.C6 };

  // ---------- 효과음 ----------
  var sfx = {
    // 일반 UI 버튼: 부드러운 '톡'
    button: function (t) {
      if (throttled('button', t, 0.05)) return;
      tone('sine', 620, 480, t, 0.055, 0.10, 0.002);
      noise(t, 0.02, 0.035, 'bandpass', 2200, 0, 1.2, 0.001);
    },
    // 딴짓 카드 고르기(탭·1·2·3, 갈아타기 포함) opts.kind: 카드 '톡' + 딴짓마다 다른 음(드럼 C5 / 만화 F5 / 비행기 C6)
    card: function (t, o) {
      if (throttled('card', t, 0.06)) return;
      var f = KIND_NOTE[o.kind] || N.F5;
      noise(t, 0.03, 0.05, 'bandpass', 1800, 1200, 1.0, 0.001);
      mallet(f, t + 0.01, 0.16, 0.07);
      mallet(f * 1.5, t + 0.07, 0.14, 0.035);
    },
    // 잠긴 카드(아직 안 열린 카드) 탭: 아주 작은 '툭'
    cardLocked: function (t) {
      if (throttled('cardLocked', t, 0.15)) return;
      knock(t, 0.05, 200);
    },
    // 새 카드가 열림(15초 만화·30초 비행기, 카드가 톡 튀어나옴) opts.kind
    cardNew: function (t, o) {
      if (throttled('cardNew', t, 0.4)) return;
      var f = KIND_NOTE[o.kind] || N.F5;
      plop(1100, t, 0.06);
      bell(f, t + 0.06, 0.3, 0.05);
      bell(f * 1.5, t + 0.15, 0.4, 0.04);
    },
    // 딴짓하러 나감(살금살금) opts.dur: 나가는 시간(0.13/0.3/0.65초, 갈아타기는 거리 차). 발소리 개수 = 시간에 비례, 아주 작게
    go: function (t, o) {
      if (throttled('go', t, 0.08)) return;
      var d = clamp(num(o.dur, 0.3), 0.08, 1.5), n = Math.max(1, Math.round(d / 0.13));
      for (var i = 0; i < n; i++) step(t + i * (d / n) + rnd(0, 0.01), 0.035, i % 2 ? 300 : 340);
    },
    // 복귀 '후다닥' opts.dur: 복귀 시간(0.25/0.6/1.3초). 발소리가 그 시간 안에 빠르게 + 바람 '휙'
    dash: function (t, o) {
      if (throttled('dash', t, 0.1)) return;
      var d = clamp(num(o.dur, 0.6), 0.1, 2), n = Math.max(2, Math.round(d / 0.085));
      noise(t, Math.min(0.25, d), 0.035, 'bandpass', 700, 1600, 0.9, 0.03);
      for (var i = 0; i < n; i++) step(t + i * (d / n) + rnd(0, 0.008), 0.06 * (0.8 + 0.2 * (i % 2)), i % 2 ? 280 : 330);
    },
    // 자리에 앉아 숟가락을 든 순간("안전"): 방석 '폭' + 숟가락 '딸깍'
    sit: function (t) {
      if (throttled('sit', t, 0.15)) return;
      noise(t, 0.08, 0.07, 'lowpass', 700, 250, 0.7, 0.004);
      tone('sine', 190, 120, t, 0.08, 0.07, 0.003);
      tone('sine', 2900, 0, t + 0.05, 0.035, 0.02, 0.001);
    },
    // 밥 한 숟갈 '냠'. 게임은 숟갈마다(1초에 1번) 불러도 된다 — 시끄럽지 않게 모듈이 2.9초에 1번만 낸다
    //   (= 계속 앉아 있으면 3숟갈마다 1번, 잠깐 앉아 첫 숟갈이면 바로 남). 작고 짧게, 음높이가 조금씩 다름
    //   숟가락 '틱' + triangle 음절 n→a→m(로우패스 350→1500→300Hz). 노이즈 '덥석'이 없어 「폭식 불곰」 eat과 다르다
    eat: function (t) {
      if (throttled('eat', t, 2.9)) return;
      var r = rnd(0.94, 1.08);
      tone('sine', 2650 * r, 0, t, 0.025, 0.012, 0.001);
      syll(t + 0.03, 0.2, 0.04, 300 * r, 340 * r, [[0, 350], [0.35, 1500], [0.75, 900], [1, 300]], 2.5);
    },
    // 밥 45숟갈 다 먹음(빈 그릇 반짝, 판 도중일 수 있음 → 짧고 작게, 물소리 덕킹 없음)
    bowlDone: function (t) {
      if (throttled('bowlDone', t, 1)) return;
      var run = [N.C5, N.D5, N.F5, N.A5], i;
      for (i = 0; i < run.length; i++) mallet(run[i], t + i * 0.07, 0.18, 0.06);
      bell(N.C6, t + 0.3, 0.5, 0.045);
      bell(N.F6, t + 0.38, 0.45, 0.03);
    },
    // 그릇 하나를 다 씻어 내려놓음(그릇 더미가 줄어드는 그림과 같은 순간, 선택): 아주 작은 '달그락'
    dish: function (t) {
      if (throttled('dish', t, 0.2)) return;
      var f = rnd(1500, 1900);
      tone('sine', f, 0, t, 0.08, 0.024, 0.001);
      tone('sine', f * 1.37, 0, t + 0.035, 0.06, 0.016, 0.001);
    },
    // 엄마가 앞치마에 손 닦기(예고 W의 중간, 그림과 같은 순간): 천 '슥슥'
    wipe: function (t) {
      if (throttled('wipe', t, 0.3)) return;
      noise(t, 0.11, 0.075, 'bandpass', 1300, 1000, 1.1, 0.03);
      noise(t + 0.13, 0.11, 0.068, 'bandpass', 1200, 950, 1.1, 0.03);
    },
    // 가짜 신호(손만 멈추고 그릇을 불빛에 비춰 봄, 물은 계속 흐름, 선택): 그릇 '뽀득' 아주 작게
    peek: function (t) {
      if (throttled('peek', t, 0.5)) return;
      tone('sine', 1250, 1600, t, 0.07, 0.03, 0.01);
      tone('sine', 1500, 1900, t + 0.08, 0.06, 0.024, 0.01);
    },
    // 엄마가 돌아봄(매 사이클): 낮고 따뜻한 '흠?'(입 다문 허밍, 끝이 살짝 올라감). 무섭지 않게 작게
    look: function (t) {
      if (throttled('look', t, 0.5)) return;
      syll(t, 0.42, 0.075, 175, 235, [[0, 420], [0.5, 520], [1, 600]], 1.5);
    },
    // 아슬아슬 세이프 보너스 opts.kind(복귀 탭 순간 위치의 딴짓): 땀방울 '똑' → '휴~' 숨 → 반짝(비행기일수록 반짝이 많음).
    //   design.md 9절: 돌아봄이 걸림 없이 끝나는 순간(+2/+6/+20 표시와 같이)
    phew: function (t, o) {
      if (throttled('phew', t, 0.4)) return;
      var k = o.kind === 'plane' ? 3 : o.kind === 'comic' ? 2 : 1;
      plop(1500, t, 0.05);
      noise(t + 0.06, 0.38, 0.045, 'bandpass', 1500, 700, 1.4, 0.08);
      var sp = [N.A6, N.C7, N.F6], i;
      for (i = 0; i < k; i++) bell(sp[i], t + 0.22 + i * 0.07, 0.3, 0.035);
    },
    // 걸림(엄마 눈이 커짐): '어머?' 두 음절(올라감) + 눈 깜빡 '뿅' + 장난감을 쏙 가져감. 낮은 웅웅·불협화음 없음
    caught: function (t) {
      if (throttled('caught', t, 0.8)) return;
      syll(t, 0.16, 0.08, 260, 300, [[0, 600], [0.5, 1100], [1, 700]], 2);
      syll(t + 0.17, 0.26, 0.08, 330, 420, [[0, 350], [0.3, 1200], [1, 900]], 2);
      tone('sine', 700, 1400, t + 0.1, 0.12, 0.04, 0.005, null, 0.08);
      plop(900, t + 0.5, 0.06);
      tone('sine', 900, 1800, t + 0.52, 0.16, 0.035, 0.01, null, 0.12);
    },
    // 쌀알(목숨) 하나 떨어짐: 작은 종이 '또르르' 내려가다 '톡'
    lifeLost: function (t) {
      if (throttled('lifeLost', t, 0.5)) return;
      var d = [N.F6, N.D6, N.C6, N.A5], i;
      for (i = 0; i < d.length; i++) bell(d[i], t + i * 0.065, 0.16, 0.035 - i * 0.004);
      knock(t + 0.32, 0.06, 300);
    },
    // 걸린 이유 리플레이 시작(화면이 멈추고 타임라인이 뜸): 되감기 '뾰로롱'
    replay: function (t) {
      if (throttled('replay', t, 0.8)) return;
      tone('sine', 1400, 600, t, 0.18, 0.035, 0.005);
      tone('sine', 700, 1300, t + 0.17, 0.16, 0.035, 0.005);
      noise(t, 0.33, 0.02, 'bandpass', 3000, 1800, 1.2, 0.03);
      mallet(N.F5, t + 0.33, 0.2, 0.05);
    },
    // 120초 끝(그릇 산 다 씻음): 마림바 상승 + F 장조 화음, 따뜻하게
    timeUp: function (t) {
      if (throttled('timeUp', t, 1)) return;
      duck(t, 2.2);
      var run = [N.F4, N.A4, N.C5, N.D5, N.F5, N.A5], i;
      for (i = 0; i < run.length; i++) mallet(run[i], t + i * 0.08, 0.22, 0.085);
      var ch = [N.F4, N.A4, N.C5, N.G5];
      for (i = 0; i < ch.length; i++) tone('sine', ch[i], 0, t + 0.5 + i * 0.03, 1.4, 0.045, 0.06);
      tone('triangle', N.F3, 0, t + 0.5, 1.3, 0.10, 0.05);
      bell(N.C6, t + 0.52, 0.8, 0.06);
      bell(N.F6, t + 0.75, 0.6, 0.035);
    },
    // 목숨 0으로 끝: 기운 빠지는 두 음 + 작은 '톡'(슬프지 않게, 짧게)
    over: function (t) {
      if (throttled('over', t, 1)) return;
      duck(t, 1.5);
      mallet(N.C5, t, 0.3, 0.07);
      mallet(N.A4, t + 0.18, 0.3, 0.065);
      tone('sine', N.F4, N.D4, t + 0.38, 0.6, 0.05, 0.03);
      knock(t + 0.9, 0.05, 220);
    },
    // 결과 화면(새 기록 아님): 마림바 C5 → F5
    result: function (t) {
      if (throttled('result', t, 0.5)) return;
      mallet(N.C5, t, 0.25, 0.08);
      mallet(N.F5, t + 0.1, 0.35, 0.08);
    },
    // 새 기록: 마림바 A5-C6-D6-F6 + Dm7 → F(add9) 두 화음 + 종
    record: function (t) {
      if (throttled('record', t, 0.8)) return;
      duck(t, 2.0);
      var run = [N.F5, N.G5, N.A5, N.C6, N.D6, N.F6], i;
      for (i = 0; i < run.length; i++) mallet(run[i], t + i * 0.055, 0.2, 0.085);
      bell(N.F6, t + 0.36, 0.6, 0.07);
      var c1 = [N.D4, N.F4, N.A4, N.C5], c2 = [N.F4, N.A4, N.C5, N.G5];
      for (i = 0; i < c1.length; i++) tone('sine', c1[i], 0, t + 0.36, 0.45, 0.045, 0.02);
      tone('triangle', N.D4 / 2, 0, t + 0.36, 0.4, 0.09, 0.02);
      for (i = 0; i < c2.length; i++) tone('sine', c2[i], 0, t + 0.78, 1.1, 0.042, 0.02);
      tone('triangle', N.F3, 0, t + 0.78, 1.0, 0.10, 0.02);
      bell(N.C7, t + 0.78, 0.5, 0.03);
    }
  };
  // 수도 손잡이(물 끊김/틀기와 같은 시각 — waterOff/waterOn이 자동으로 냄)
  function handle(t, down) {
    tone('sine', down ? 1900 : 1500, down ? 1300 : 2100, t, 0.05, 0.03, 0.002);
    noise(t, 0.012, 0.05, 'bandpass', 2600, 0, 1.4, 0.0005);
  }

  // ---------- 딴짓 루프 ----------
  // 각 딴짓은 "다음 사건 시각"을 가진 생성기. 스케줄러가 앞보기 LOOK초 안의 사건을 미리 예약한다.
  // 딴짓마다 새 게이트(GainNode)를 만들어, 멈출 때 그 게이트만 빠르게 닫는다(이미 예약된 소리도 함께 사라짐).
  // 음량은 물소리보다 충분히 작고, 사건 사이에 빈틈이 있어 물소리 끊김이 들린다(7장 측정).
  var DRUM = 'B.T.BBT.B.TB.BT.';   // B 밥그릇 '팅' / T 밥상 '톡' / . 쉼 — 16칸 0.15초(박자 게임 아님, 장식)
  var actEv = {
    drum: function (a, t) {
      var c = DRUM.charAt(a.n % 16), g = a.gain;
      if (c !== '.' && (a.n % 16 === 0 || Math.random() > 0.12)) {
        var h = t + rnd(-0.006, 0.008);
        if (c === 'B') bowl((a.n % 8 < 4) ? 1180 : 1400, h, 0.025, g);
        else knock(h, 0.038, 230, g);
      }
      a.n++;
      return t + 0.15;
    },
    comic: function (a, t) {
      var g = a.gain;
      if (a.n === 0) {                                     // 책 펼침 '펄럭'
        noise(t, 0.2, 0.03, 'bandpass', 1400, 900, 0.9, 0.04, g);
        a.n++; return t + rnd(1.2, 1.6);
      }
      noise(t, 0.16, 0.022, 'bandpass', 2600, 1500, 1.0, 0.04, g);   // 책장 '사락'
      noise(t + 0.15, 0.01, 0.02, 'highpass', 2500, 0, 0.8, 0.001, g);
      if (Math.random() < 0.4) {                           // 가끔 '히히'(작은 웃음 두 번)
        var b = t + rnd(0.45, 0.7), f = rnd(820, 900);
        tone('sine', f, f * 1.12, b, 0.07, 0.022, 0.005, g);
        tone('sine', f * 1.12, f * 1.25, b + 0.1, 0.08, 0.02, 0.005, g);
      }
      a.n++;
      return t + rnd(1.8, 2.5);
    },
    plane: function (a, t) {
      var g = a.gain;
      if (a.n === 0) {                                     // 접고 던짐: 종이 '착' + '슝'
        noise(t, 0.03, 0.03, 'bandpass', 2200, 0, 1.2, 0.001, g);
        noise(t + 0.04, 0.45, 0.03, 'bandpass', 500, 1500, 1.0, 0.12, g);
        a.n++; return t + 1.2;
      }
      // 한 바퀴: 날아가는 '부우웅'(밥알이 입소리, 낮은 sine 흔들림) → '톡' 내려앉음 → 주워 다시 '슝'
      try {
        var o = ctx.createOscillator(), w = ctx.createOscillator(), wg = ctx.createGain(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.value = 300; o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(360, t + 0.5); o.frequency.linearRampToValueAtTime(280, t + 1.0);
        w.type = 'sine'; w.frequency.value = 7; wg.gain.value = 9; w.connect(wg); wg.connect(o.frequency);
        og.gain.value = 0; og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.022, t + 0.15);
        og.gain.setValueAtTime(0.022, t + 0.7); og.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
        o.connect(og); og.connect(g); o.start(t); w.start(t); o.stop(t + 1.1); w.stop(t + 1.1);
      } catch (e) {}
      noise(t + 1.15, 0.02, 0.025, 'bandpass', 1800, 0, 1.2, 0.001, g);       // '톡' 내려앉음
      noise(t + 1.7, 0.4, 0.024, 'bandpass', 500, 1400, 1.0, 0.1, g);        // 다시 '슝'
      a.n++;
      return t + rnd(2.3, 2.7);
    }
  };
  function actStart(kind, t) {
    actStop(t);
    if (!actEv.hasOwnProperty(kind)) return;
    var g = ctx.createGain(); g.gain.value = 1; g.connect(actBus);
    act = { kind: kind, gain: g, next: t, n: 0 };
    tick(t);
    ensureTimer();
  }
  function actStop(t) {
    if (!act) return;
    var g = act.gain; act = null;
    try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.02); } catch (e) {}
    if (!offline) setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 1500);
  }

  // 물방울 '졸졸'(물이 켜져 있을 때만, 무작위 — 게임 상태와 무관)
  function bubble(t) {
    var f = rnd(700, 1500);
    tone('sine', f, f * rnd(1.3, 1.7), t, rnd(0.03, 0.06), rnd(0.006, 0.014), 0.004, waterGate);
  }

  // 앞보기 스케줄러: until 시각까지의 루프·물방울 사건을 예약
  function tick(until) {
    if (paused) return;
    if (act) {
      var guard = 0;
      while (act && act.next < until && guard++ < 64) act.next = actEv[act.kind](act, act.next);
    }
    if (amb.on && water.on) {
      var gd = 0;
      if (water.nextBub < until - 1) water.nextBub = until - LOOK;   // 오래 멈췄다 돌아오면 밀린 사건을 몰아 내지 않음
      while (water.nextBub < until && gd++ < 32) { bubble(water.nextBub); water.nextBub += rnd(0.08, 0.35); }
    }
  }
  function ensureTimer() {
    if (offline || timer) return;
    try {
      timer = setInterval(function () {
        try {
          if (!ctx || ctx.state !== 'running') return;
          if (!act && !amb.on) { clearInterval(timer); timer = null; return; }
          var now = ctx.currentTime;
          if (act && act.next < now) act.next = now + 0.02;            // 탭 전환 등으로 밀렸으면 지금부터
          tick(now + LOOK);
        } catch (e) {}
      }, 30);
    } catch (e) {}
  }

  // ---------- 물소리(연속) ----------
  function lfo(freq, depth, param, t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq; g.gain.value = depth;
    o.connect(g); g.connect(param); o.start(t);
    return o;
  }
  function buildAmbient(t) {
    var n = { src: [], osc: [] };
    // 층 1: 물줄기 '쏴'(BP 1.4kHz 넓게 + LP 5kHz), 빠르고 서로 안 맞는 떨림으로 물 느낌
    var A = ctx.createBufferSource(); A.buffer = noiseBuf; A.loop = true; n.src.push(A);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.55;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000; lp.Q.value = 0.5;
    var mod = ctx.createGain(); mod.gain.value = 1;
    var lvl = ctx.createGain(); lvl.gain.value = WATER_LV;
    A.connect(bp); bp.connect(lp); lp.connect(mod); mod.connect(lvl); lvl.connect(waterGate);
    n.osc.push(lfo(5.3, 0.12, mod.gain, t), lfo(8.9, 0.08, mod.gain, t), lfo(0.37, 0.06, mod.gain, t), lfo(3.1, 180, bp.frequency, t));
    // 층 2: 싱크대에 떨어지는 낮은 '촤르르'(LP 450Hz)
    var B = ctx.createBufferSource(); B.buffer = noiseBuf; B.loop = true; n.src.push(B);
    var lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 450; lp2.Q.value = 0.7;
    var l2 = ctx.createGain(); l2.gain.value = WATER_LV * 0.9;
    B.connect(lp2); lp2.connect(l2); l2.connect(waterGate);
    n.osc.push(lfo(6.7, WATER_LV * 0.15, l2.gain, t));
    A.start(t, 0); B.start(t, 2.1);
    water.nextBub = t + 0.1;
    return n;
  }
  function target(param, v, t, tc) {
    try { param.cancelScheduledValues(t); param.setTargetAtTime(v, t, tc); } catch (e) {}
  }
  function ambStart(t) {
    paused = false;
    if (amb.stopTimer) { clearTimeout(amb.stopTimer); amb.stopTimer = null; }
    water.on = true;                                   // 판 시작은 항상 물 켜진 상태(직전 판이 끊긴 채 끝났어도)
    target(waterGate.gain, 1, t, 0.005);
    if (!amb.on) {
      try {
        amb.nodes = buildAmbient(t); amb.on = true;
      } catch (e) { amb.on = false; amb.nodes = null; return; }
    }
    target(ambBus.gain, AMB_VOL, t, 0.3);
    ensureTimer();
  }
  function killAmb(at) {
    var n = amb.nodes; amb.nodes = null; amb.on = false;
    if (!n) return;
    var all = n.src.concat(n.osc);
    for (var k = 0; k < all.length; k++) { try { all[k].stop(at); } catch (e) {} }
  }
  function ambStop(t) {
    actStop(t);
    if (!amb.on) return;
    target(ambBus.gain, 0, t, 0.4);
    if (offline) return;
    if (amb.stopTimer) clearTimeout(amb.stopTimer);
    amb.stopTimer = setTimeout(function () {
      amb.stopTimer = null;
      try { killAmb(ctx.currentTime + 0.02); } catch (e) {}
    }, 2500);
  }
  // 진짜 신호: 이 시각부터 물이 '뚝' 끊김(미리 줄지 않음). 손잡이 '딸깍' + 0.25·0.6초 뒤 작은 '똑' 2번
  function waterSet(on, t, quiet) {
    var was = water.on;
    water.on = !!on;
    target(waterGate.gain, on ? 1 : 0, t, on ? ON_TC : OFF_TC);
    if (on) water.nextBub = t + 0.15;
    if (quiet || !amb.on || paused || muted || was === water.on) return;
    handle(t, !on);
    if (!on) { plop(1700, t + 0.25, 0.02); plop(1500, t + 0.6, 0.016); }   // design.md: 물방울 2개 '뚝'
  }
  function setPausedAt(on, t) {
    paused = !!on;
    target(ambBus.gain, paused || !amb.on ? 0 : AMB_VOL, t, paused ? 0.05 : 0.12);
    target(actBus.gain, paused ? 0 : ACT_LV, t, paused ? 0.03 : 0.08);
    if (!paused && act) act.next = Math.max(act.next, t + 0.05);
    if (!paused) water.nextBub = t + 0.1;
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
      if (amb.want && !amb.on) { try { ambStart(ctx.currentTime + 0.02); } catch (e) {} }
    },
    // name: button|card|cardLocked|cardNew|go|dash|sit|eat|bowlDone|dish|wipe|peek|look|phew|caught|lifeLost|replay|timeUp|over|result|record
    // opts: card/cardNew/phew {kind:'drum'|'comic'|'plane'} / go/dash {dur:초}
    play: function (name, opts) {
      try {
        if (!ready() || !sfx.hasOwnProperty(name)) return;
        sfx[name](now() + 0.01, opts || {});
      } catch (e) {}
    },
    // 진짜 신호 — 물줄기 그림이 끊기는 프레임에 같이 부른다. 지연 없이 바로 끊긴다
    waterOff: function () { try { if (ctx) waterSet(false, now() + 0.002); else water.on = false; } catch (e) {} },
    // 엄마가 다시 돌아서서 물을 틀 때(물줄기 그림이 다시 보이는 프레임)
    waterOn: function () { try { if (ctx) waterSet(true, now() + 0.002); else water.on = true; } catch (e) {} },
    isWaterOn: function () { return water.on; },
    // 딴짓 루프: 도착해서 점수가 오르기 시작한 순간 kind, 떠나는 순간(복귀 탭·갈아타기 탭·걸림) null
    activity: function (kind) {
      try {
        if (!ctx) return;
        if (kind && ready()) actStart(kind, now() + 0.01); else actStop(now());
      } catch (e) {}
    },
    // 판 시작(물 켜짐 상태로) / 판 끝(물·루프 약 1.5초에 걸쳐 사라짐)
    startAmbient: function () {
      amb.want = true;
      try { if (running()) ambStart(ctx.currentTime + 0.02); } catch (e) {}
    },
    stopAmbient: function () {
      amb.want = false;
      try { if (ctx) ambStop(ctx.currentTime); } catch (e) {}
    },
    setPaused: function (on) {
      try { if (ctx) setPausedAt(on, ctx.currentTime); else paused = !!on; } catch (e) {}
    },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
      try {
        if (master) {
          var t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, t, 0.02);
        }
      } catch (e) {}
    },
    isMuted: function () { return muted; },
    // 공통 인터페이스 호환: 배경음악 없음 → 물소리 바탕으로 대신
    startMusic: function () { this.startAmbient(); },
    stopMusic: function () { this.stopAmbient(); },
    // 테스트 전용: OfflineAudioContext에 그래프를 붙여 렌더 검사
    _test: {
      attach: function (c) {
        offline = true; paused = false; last = {}; act = null;
        amb = { want: false, on: false, nodes: null, stopTimer: null }; water = { on: true, nextBub: 0 }; build(c);
      },
      playAt: function (name, t, opts) { if (sfx.hasOwnProperty(name)) sfx[name](t, opts || {}); },
      ambientAt: function (t) { ambStart(t); },
      stopAmbientAt: function (t) { ambStop(t); },
      waterAt: function (on, t) { waterSet(on, t); },
      activityAt: function (kind, t) { if (kind) actStart(kind, t); else actStop(t); },
      pauseAt: function (on, t) { setPausedAt(on, t); },
      run: function (t) { tick(t); },          // 오프라인: t까지 루프·물방울 사건 예약
      sfxNames: function () { return Object.keys(sfx); }
    }
  };
})();
