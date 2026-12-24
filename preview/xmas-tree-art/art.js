/* 쉬오의 연말 트리 (xmas-tree) — 그림 모음 SwioTreeArt · 쉬엄쉬엄 오락실 디자인실
 * 게임 HTML 안에 이 파일 내용을 그대로 복사해 쓴다(전역 1개 SwioTreeArt, 외부 파일·이미지·이모지·경로 의존 없음).
 * Math.random 없음(눈·별 자리는 seed) → 같은 입력이면 같은 그림 = 화면과 저장 카드가 같다.
 * 좌표 = ctx 현재 단위(CSS px). 고해상도는 부르는 쪽에서 ctx.scale(dpr,dpr). 모든 함수는 save/restore로 ctx 상태를 남기지 않는다.
 * 크기 s는 "픽셀 크기"(배율 아님) — 개발진 art-ui.md 표의 T 비율을 그대로 넣는다. T = 트리 기준 길이.
 *
 * 함수                                    기준점 (x, y)                    s (px)                 art-ui 권장
 * ─────────────────────────────────────  ───────────────────────────────  ─────────────────────  ──────────────────────
 * treeShape(color, x, y, w, h) → shape    x=가운데, y=트리 위 끝(별 꼭대기)  w=0.72T, h=0.97T        판정 기하(아래)
 * drawTree(ctx, color, x, y, w, h, o)     〃                                color 'green'|'snowy'  o {lit:0~1, wire:true, mound:true}
 * drawTreeLights(ctx, points, t, o)       points = shape.lights(픽셀)       o.r 전구 반지름         r = 0.012T · o.pop true면 켜지는 동안(on 0→1) 크기 최대 1.35배 팝
 *     t 0~1 = 켜짐 진행(points 순서대로 = 아래 줄부터, 같은 줄은 왼쪽부터). point.on(0~1 또는 true/false)이 있으면 그것을 씀.
 *     o {r, glow:0~1 배율(기본 1), time 초 — 은은한 밝기 변화(약 5.7초 주기, 깜빡임 아님), litCount: 앞에서부터 켜진 개수}
 * drawStar(ctx, x, y, s, o)               별 중심                           지름                    0.13T
 *     o {lit, glow:0~1(별 빛 세기, 기본 .45), rays:0~1(빛줄기 8개), ghost:true(점선 빈 자리), pulse:0~1}
 * drawOrnament(ctx, kind, x, y, s, o)     고리 위 끝(흔들림 축)              장식 상자 한 변          기본 0.06T, 특별 0.065T, 서랍 = 칸×0.7
 *     kind 기본: bauble(o.color gold|cream|navy) ribbon cane snowflake bell lights
 *          특별: swioBauble goldPinecone moon house plaque2027 candle mitten owl
 *     o {color, rot 라디안(고리 축), scale(눌림), alpha, lit:0~1(lights·house·candle 빛)}
 *     장식 그림은 고리 아래로 s 만큼(중심 = y + 0.5s).
 * drawSock(ctx, pattern, x, y, s, o)      커프 위 가운데(거는 점)            양말 높이(커프~발끝)    내 트리 0.13T, 모두의 트리 0.095T/0.125T
 *     pattern stripe | snowflakeNavy | swioFace.  o {filled, rot(거는 점 축), scale, alpha, sparkle:0~1, ghost:true(점선 윤곽)}
 *     양말 폭 ≈ 0.72s. sockBox(x,y,s) → {x,y,w,h} 판정 상자(그림 그대로, 여유 8px는 부르는 쪽).
 * drawWishTag(ctx, text, x, y, s, o)      꼬리표 구멍 중심                   글자 크기                화면 max(12,0.03T), 카드 36
 *     o {maxW 글 최대 폭(기본 15s), maxLines 3, title(예 '○○의 소원' — 내 카드에서 이름을 적었을 때만. 모두의 트리는 제목 없음, 없으면 줄 없음), font, tieTo:{x,y} 실 끝(금색 1.5px), rot}
 *     줄바꿈: 띄어쓰기 단위 먼저, 한 낱말이 한 줄보다 길 때만 글자 단위, 3줄 넘으면 마지막 줄 말줄임(…). 반환 {w,h,lines}
 * drawSwio(ctx, pose, x, y, s, o)         발 아래 가운데                     키(모자·더듬이 포함)     레이아웃 표
 *     pose idle | lookUp | clap | wish | hop | wave.  o {t:0~1(clap 손 벌어짐), look:-1~1(바라볼 방향), scarf, hat:true,
 *     shadow:true, lift:px(폴짝 높이 — 그림자는 땅에 남음)}. 입은 열지 않는다.
 * drawGift(ctx, x, y, s, o)               상자 중심                          상자 한 변               0.28T
 *     o {t:0~1 = 2400ms 열기 연출 진행(없으면 닫힌 정지 그림), opened:true(열린 정지 그림)}
 * drawSky(ctx, w, h, seed, o) / drawSnow(ctx, w, h, t, seed, o)   (0,0)~(w,h)   o.halo {x,y,r}, drawSnow o {count:120, size:1}
 * drawCard(ctx, state)                    1080×1350 고정                     —                       아래 state
 * wrapText(ctx, text, maxW, maxLines) / headerFor(date) / PAL / KINDS / PATTERNS / POSES / CARD
 *
 * shape = treeShape(...):
 *   T, cx, y0, tiers[3] = [{apex:{x,y}, left:{x,y}, right:{x,y}}] (위 단부터, 픽셀) — art-ui 표와 같은 삼각형,
 *   star {x, y, r:자석 반경 0.08T, d:지름 0.13T}, trunk {x,y,w,h}, groundY(=y0+0.95T, 쉬오 발 높이),
 *   contains(px,py) = 세 삼각형 합집합(장식 기준점으로 판정), lights[24] {x,y,c,i} (켜지는 순서),
 *   toT(px,py) → {x,y} T 단위 / fromT(tx,ty) → 픽셀, sockRows [0.38, 0.60, 0.84].
 *   그림은 이 삼각형을 그대로 따른다(아랫단 물결만 밑변 아래로 최대 0.018T 내려옴 — 장식은 고리가 판정점이라 영향 없음).
 */
(function (G) {
  'use strict';
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- 팔레트 (게임은 항상 밤 #122038) ---------- */
  var PAL = {
    ink: '#22263a',
    sky0: '#0e1830', sky1: '#122038', sky2: '#1e2e52', halo: '#2a3a63', dim: '#0a1224',
    starDot: '#F3EBD8',
    tree: '#2F5D46', treeHi: '#3F7559', treeRim: '#5A9474', needle: '#22493A',
    snowyTree: '#5E8B74', snowyHi: '#729E88', snowyRim: '#A9C8B7', snowCap: '#F2F5F8',
    trunk: '#7A5238', trunkSh: '#5E3E2A',
    mound: '#DDE6F0', moundSh: '#B9C7D8',
    cream: '#F3EBD8', creamSh: '#E0D3B7',
    gold: '#D9B45A', goldHi: '#EED48E', goldSh: '#A8842F',
    red: '#A6463F', redHi: '#C0625A', redSh: '#7F322D',
    navy: '#3A5688', navyHi: '#5373A6',
    owl: '#7B5E48', owlBelly: '#E9DCC2',
    hat: '#c94c40', hatSh: '#9e372e',
    body: '#fffaf0', bodySh: '#f1e6cf', coral: '#f2795e', blush: '#f6a08c', mint: '#67cba8',
    bulbs: ['#FFE7AE', '#F4C863', '#E8907C', '#A8D8C6'],     // 따뜻한 흰 · 금 · 팥빛 분홍 · 옅은 청록 (형광 없음)
    bulbsOff: ['#6F6A58', '#6E6447', '#6B5550', '#55675F'],
    glow: '255,222,150',
    shadow: 'rgba(6,12,28,.45)', headline: '#f3ebd8', sub: '#b7c6dc', tagTitle: '#6b5e4a'
  };
  var FONT = '-apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  var KINDS = { basic: ['bauble', 'ribbon', 'cane', 'snowflake', 'bell', 'lights'],
    special: ['swioBauble', 'goldPinecone', 'moon', 'house', 'plaque2027', 'candle', 'mitten', 'owl'] };
  var NAMES = { bauble: '방울', ribbon: '리본', cane: '지팡이', snowflake: '눈꽃', bell: '종', lights: '작은 전구줄',
    swioBauble: '쉬오 방울', goldPinecone: '금색 솔방울', moon: '달', house: '작은 집', plaque2027: '2027 판', candle: '촛불', mitten: '털장갑', owl: '부엉이',
    stripe: '줄무늬', snowflakeNavy: '눈꽃', swioFace: '쉬오' };
  var PATTERNS = ['stripe', 'snowflakeNavy', 'swioFace'];
  var POSES = ['idle', 'lookUp', 'clap', 'wish', 'hop', 'wave'];

  /* ---------- 도구 ---------- */
  var K = 1;   // 현재 그림의 축척(px/단위). 외곽선이 너무 가늘어지지 않게 최소 1.3px 유지
  function LW(n) { return Math.max(n, 1.3 / K); }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ell(ctx, cx, cy, rx, ry, rotDeg, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, (rotDeg || 0) * Math.PI / 180, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = LW(lw); ctx.stroke(); }
  }
  function circ(ctx, cx, cy, r, fill, stroke, lw) { ell(ctx, cx, cy, r, r, 0, fill, stroke, lw); }
  function fs(ctx, fill, stroke, lw) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = LW(lw); ctx.stroke(); }
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function starPath(ctx, cx, cy, R, r, n) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r : R;
      if (i) ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function glow(ctx, x, y, r, a) {   // 부드러운 빛 번짐
    if (!(a > 0) || !(r > 0)) return;
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + PAL.glow + ',' + (0.55 * a).toFixed(3) + ')');
    g.addColorStop(0.45, 'rgba(' + PAL.glow + ',' + (0.2 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + PAL.glow + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function flake(ctx, R, inkW, fillW, col) {   // 6갈래 눈꽃 (inkW>0이면 먹선 밑깔기)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = inkW > 0 ? 0 : 1; pass < 2; pass++) {
      ctx.strokeStyle = pass ? col : PAL.ink; ctx.lineWidth = pass ? fillW : inkW;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), bx = c * R * 0.56, by = s * R * 0.56, b = R * 0.32;
        ctx.moveTo(0, 0); ctx.lineTo(c * R, s * R);
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.8) * b, by + Math.sin(a - 0.8) * b);
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.8) * b, by + Math.sin(a + 0.8) * b);
      }
      ctx.stroke();
    }
  }
  var PATHS = {};
  function P2(d) { return PATHS[d] || (PATHS[d] = new Path2D(d)); }

  /* ---------- 줄바꿈 (keep-all과 같은 결과) ---------- */
  function wrapText(ctx, text, maxW, maxLines) {
    var words = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().split(' '), lines = [], cur = '';
    if (!words[0]) return { lines: [], cut: false };
    for (var i = 0; i < words.length; i++) {
      var w = words[i], test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
      if (cur) { lines.push(cur); cur = ''; }
      if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
      for (var j = 0; j < w.length; j++) {
        var t2 = cur + w[j];
        if (cur && ctx.measureText(t2).width > maxW) { lines.push(cur); cur = w[j]; } else cur = t2;
      }
    }
    if (cur) lines.push(cur);
    var cut = false;
    if (maxLines && lines.length > maxLines) {
      cut = true; lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    }
    return { lines: lines, cut: cut };
  }

  /* ---------- 트리 기하 (art-ui.md 「트리 기준」 표 그대로) ---------- */
  var TIER_T = [ { a: 0.10, b: 0.38, hw: 0.20, n: 3 }, { a: 0.24, b: 0.60, hw: 0.29, n: 4 }, { a: 0.42, b: 0.84, hw: 0.36, n: 5 } ];
  var LIGHT_ROWS = [ { y: 0.80, n: 8 }, { y: 0.68, n: 7 }, { y: 0.50, n: 5 }, { y: 0.30, n: 4 } ];   // 켜지는 순서(아래부터)
  function halfWT(ty) {
    var m = 0;
    for (var i = 0; i < 3; i++) { var t = TIER_T[i]; if (ty >= t.a && ty <= t.b) m = Math.max(m, t.hw * (ty - t.a) / (t.b - t.a)); }
    return m;
  }
  function treeShape(color, x, y, w, h) {
    var T = h / 0.97;
    function P(tx, ty) { return { x: x + tx * T, y: y + ty * T }; }
    var S = { T: T, cx: x, y0: y, w: w, h: h, color: color };
    S.tiers = TIER_T.map(function (t) { return { apex: P(0, t.a), left: P(-t.hw, t.b), right: P(t.hw, t.b) }; });
    var sc = P(0, 0.07); S.star = { x: sc.x, y: sc.y, r: 0.08 * T, d: 0.13 * T };
    S.trunk = { x: x - 0.05 * T, y: y + 0.80 * T, w: 0.10 * T, h: 0.15 * T };
    S.groundY = y + 0.95 * T;
    S.sockRows = [0.38, 0.60, 0.84];
    S.toT = function (px, py) { return { x: (px - x) / T, y: (py - y) / T }; };
    S.fromT = function (tx, ty) { return P(tx, ty); };
    S.contains = function (px, py) { var ty = (py - y) / T; return Math.abs(px - x) / T <= halfWT(ty) && ty >= 0.10 && ty <= 0.84; };
    S.halfW = function (ty) { return halfWT(ty) * T; };
    S.lights = []; S.wires = [];
    var i = 0;
    LIGHT_ROWS.forEach(function (row) {
      var e = halfWT(row.y) * 0.85, p0 = P(-e, row.y), p2 = P(e, row.y), p1 = { x: x, y: y + (row.y + 0.06) * T };   // 처짐 0.03T
      S.wires.push([p0, p1, p2]);
      for (var k = 0; k < row.n; k++) {
        var t = (k + 0.5) / row.n, m = 1 - t;
        S.lights.push({ x: m * m * p0.x + 2 * m * t * p1.x + t * t * p2.x, y: m * m * p0.y + 2 * m * t * p1.y + t * t * p2.y, c: i % 4, i: i });
        i++;
      }
    });
    return S;
  }
  function tierPath(ctx, S, idx) {
    var t = TIER_T[idx], T = S.T, x = S.cx, ay = S.y0 + t.a * T, by = S.y0 + t.b * T, hw = t.hw * T;
    var r = 0.022 * T, bump = 0.018 * T;
    // 꼭짓점을 살짝 둥글게: 꼭짓점에서 옆선 따라 r 만큼 내려온 두 점
    var len = Math.hypot(hw, by - ay), ux = hw / len, uy = (by - ay) / len;
    ctx.beginPath();
    ctx.moveTo(x - ux * r, ay + uy * r);
    ctx.quadraticCurveTo(x, ay - r * 0.15, x + ux * r, ay + uy * r);
    ctx.quadraticCurveTo(x + hw * 0.5 - 0.006 * T, (ay + by) / 2 + 0.004 * T, x + hw, by);
    for (var i = 0; i < t.n; i++) {   // 아랫단 물결: 밑변에서 아래로만 볼록
      var x1 = x + hw - (i + 1) * 2 * hw / t.n, xm = x + hw - (i + 0.5) * 2 * hw / t.n;
      ctx.quadraticCurveTo(xm, by + bump * 2, x1, by);
    }
    ctx.quadraticCurveTo(x - hw * 0.5 + 0.006 * T, (ay + by) / 2 + 0.004 * T, x - ux * r, ay + uy * r);
    ctx.closePath();
  }

  function drawTree(ctx, color, x, y, w, h, o) {
    o = o || {};
    var S = treeShape(color, x, y, w, h), T = S.T, snowy = color === 'snowy', lit = clamp(o.lit || 0, 0, 1);
    var base = snowy ? PAL.snowyTree : PAL.tree, hi = snowy ? PAL.snowyHi : PAL.treeHi, rim = snowy ? PAL.snowyRim : PAL.treeRim;
    var lw = clamp(0.007 * T, 2, 6);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; K = 1;
    if (lit > 0) glow(ctx, x, y + 0.5 * T, 0.62 * T, lit * 0.5);
    // 그림자
    ctx.save(); ctx.translate(0.010 * T, 0.013 * T); ctx.fillStyle = PAL.shadow;
    for (var s = 0; s < 3; s++) { tierPath(ctx, S, s); ctx.fill(); }
    ctx.restore();
    // 줄기
    var tr = S.trunk;
    rrect(ctx, tr.x, tr.y, tr.w, tr.h, tr.w * 0.15); fs(ctx, PAL.trunk);
    ctx.save(); rrect(ctx, tr.x, tr.y, tr.w, tr.h, tr.w * 0.15); ctx.clip(); ctx.fillStyle = PAL.trunkSh; ctx.fillRect(x + tr.w * 0.1, tr.y, tr.w, tr.h); ctx.restore();
    rrect(ctx, tr.x, tr.y, tr.w, tr.h, tr.w * 0.15); fs(ctx, null, PAL.ink, lw);
    // 눈 둔덕 (바닥 줄 0.95T)
    if (o.mound !== false) {
      ctx.beginPath(); ctx.ellipse(x, S.groundY + 0.004 * T, 0.30 * T, 0.03 * T, 0, 0, TAU); fs(ctx, PAL.mound, PAL.ink, lw);
      ctx.save(); ctx.beginPath(); ctx.ellipse(x, S.groundY + 0.004 * T, 0.30 * T, 0.03 * T, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = PAL.moundSh; ctx.beginPath(); ctx.ellipse(x + 0.06 * T, S.groundY + 0.03 * T, 0.3 * T, 0.022 * T, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.beginPath(); ctx.ellipse(x, S.groundY + 0.004 * T, 0.30 * T, 0.03 * T, 0, 0, TAU); fs(ctx, null, PAL.ink, lw);
    }
    // 잎 3단: 아래 단부터 그려 위 단이 덮게
    var R = rng(7);
    for (var i = 2; i >= 0; i--) {
      var t = TIER_T[i], ay = y + t.a * T, by = y + t.b * T;
      tierPath(ctx, S, i); fs(ctx, base);
      ctx.save(); tierPath(ctx, S, i); ctx.clip();
      ctx.fillStyle = 'rgba(8,20,16,.18)'; ctx.fillRect(x + 0.012 * T, ay - 2, T, by - ay + 0.05 * T);   // 오른쪽 그늘
      ctx.strokeStyle = hi; ctx.lineWidth = 0.022 * T;   // 왼쪽 밝은 띠
      ctx.beginPath(); ctx.moveTo(x - 0.02 * T, ay + 0.05 * T); ctx.quadraticCurveTo(x - t.hw * T * 0.38, (ay + by) / 2, x - t.hw * T * 0.7, by - 0.02 * T); ctx.stroke();
      ctx.strokeStyle = snowy ? 'rgba(30,60,45,.45)' : PAL.needle; ctx.lineWidth = Math.max(1.2, 0.005 * T);
      for (var k = 0; k < 6; k++) {   // 잎결(작은 갈매기)
        var ty = t.a + 0.07 + R() * (t.b - t.a - 0.11), hwv = halfWT(ty) * 0.7, tx = (R() * 2 - 1) * hwv;
        var cx = x + tx * T, cy = y + ty * T, d = 0.018 * T;
        ctx.beginPath(); ctx.moveTo(cx - d, cy - d * 0.7); ctx.lineTo(cx, cy); ctx.lineTo(cx + d, cy - d * 0.7); ctx.stroke();
      }
      if (snowy) {   // 아랫단 눈 띠 + 꼭대기 눈
        ctx.fillStyle = PAL.snowCap;
        var band = 0.035 * T, hwp = t.hw * T;
        ctx.beginPath(); ctx.moveTo(x - hwp - 4, by + 0.05 * T); ctx.lineTo(x - hwp - 4, by - band * 0.5);
        for (var q = 1; q <= t.n * 2; q++) {
          var px = x - hwp + q * hwp / t.n;
          ctx.quadraticCurveTo(px - hwp / (t.n * 2), by - band * (q % 2 ? 1.25 : 0.3), px, by - band * (q % 2 ? 0.45 : 0.95));
        }
        ctx.lineTo(x + hwp + 4, by + 0.05 * T); ctx.closePath(); ctx.fill();
        if (i === 0) {
          ctx.beginPath(); ctx.moveTo(x - 0.1 * T, ay - 0.02 * T); ctx.lineTo(x + 0.1 * T, ay - 0.02 * T); ctx.lineTo(x + 0.06 * T, ay + 0.065 * T);
          ctx.quadraticCurveTo(x + 0.03 * T, ay + 0.045 * T, x, ay + 0.075 * T); ctx.quadraticCurveTo(x - 0.03 * T, ay + 0.05 * T, x - 0.06 * T, ay + 0.06 * T); ctx.closePath(); ctx.fill();
        }
      }
      // 밝은 안쪽 테 (남색 하늘과 분리)
      tierPath(ctx, S, i); ctx.strokeStyle = rim; ctx.lineWidth = lw * 2.6; ctx.stroke();
      ctx.restore();
      tierPath(ctx, S, i); fs(ctx, null, PAL.ink, lw);
    }
    if (o.wire !== false) {   // 전구줄 전선 (전구는 drawTreeLights)
      ctx.strokeStyle = 'rgba(16,26,22,.8)'; ctx.lineWidth = Math.max(1.2, 0.004 * T);
      S.wires.forEach(function (p) { ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y); ctx.quadraticCurveTo(p[1].x, p[1].y, p[2].x, p[2].y); ctx.stroke(); });
    }
    ctx.restore();
    return S;
  }

  /* ---------- 전구 ---------- */
  function drawTreeLights(ctx, points, t, o) {
    o = o || {};
    var R0 = o.r || 6, r = R0, n = points.length, gm = o.glow == null ? 1 : o.glow, time = o.time || 0;
    function onOf(p, i) {
      if (p.on != null) return p.on === true ? 1 : p.on === false ? 0 : clamp(p.on, 0, 1);
      if (o.litCount != null) return i < o.litCount ? 1 : 0;
      return clamp((t || 0) * n - i, 0, 1);
    }
    ctx.save(); ctx.lineJoin = 'round'; K = 1;
    for (var i = 0; i < n; i++) {
      var p = points[i], on = onOf(p, i), br = 0.86 + 0.14 * Math.sin(time * 1.1 + i * 1.7);
      if (on > 0) glow(ctx, p.x, p.y + r * 0.9, r * 4.4, on * br * gm * 0.9);
    }
    for (i = 0; i < n; i++) {
      p = points[i]; on = onOf(p, i);
      var r = R0 * (o.pop && on > 0 && on < 1 ? 1 + 0.35 * Math.sin(Math.PI * on) : 1);   // 켜지는 순간 '팝'
      var c = typeof p.c === 'number' ? p.c % 4 : Math.max(0, ['warm', 'gold', 'red', 'teal'].indexOf(p.c));
      var olw = Math.max(1, r * 0.26);
      ctx.fillStyle = PAL.ink; ctx.fillRect(p.x - r * 0.42, p.y - r * 0.3, r * 0.84, r * 0.6);
      ell(ctx, p.x, p.y + r * 0.95, r * 0.74, r, 0, PAL.bulbsOff[c], PAL.ink, olw);
      if (on > 0) {
        ctx.globalAlpha = on; ell(ctx, p.x, p.y + r * 0.95, r * 0.74, r, 0, PAL.bulbs[c]); ctx.globalAlpha = 1;
        ell(ctx, p.x, p.y + r * 0.95, r * 0.74, r, 0, null, PAL.ink, olw);
      }
      ctx.globalAlpha = 0.4 + 0.5 * on; ell(ctx, p.x - r * 0.24, p.y + r * 0.62, r * 0.2, r * 0.32, -20, '#ffffff'); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ---------- 별 (지름 s) ---------- */
  function drawStar(ctx, x, y, s, o) {
    o = o || {};
    var lit = o.lit ? (o.lit === true ? 1 : clamp(o.lit, 0, 1)) : 0;
    ctx.save(); ctx.translate(x, y); K = s / 48; ctx.scale(K, K); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.ghost) {
      var a = 0.4 + 0.6 * clamp(o.pulse == null ? 0.2 : o.pulse, 0, 1);
      starPath(ctx, 0, 1.5, 23, 10.5, 5); ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(243,235,216,' + a.toFixed(3) + ')'; ctx.lineWidth = LW(3); ctx.stroke();
      ctx.restore(); return;
    }
    if (lit > 0) {
      glow(ctx, 0, 0, 62, lit * (o.glow == null ? 0.45 : o.glow) * 2);
      var rays = clamp(o.rays || 0, 0, 1);
      if (rays > 0) {   // 빛줄기 8개 (길이 0.10T ≈ 별 지름의 0.77배)
        ctx.strokeStyle = 'rgba(' + PAL.glow + ',' + (0.75 * rays).toFixed(3) + ')'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (var i = 0; i < 8; i++) { var an = i * Math.PI / 4 + Math.PI / 8, r0 = 28, r1 = 28 + 37 * rays; ctx.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); ctx.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); }
        ctx.stroke();
      }
    }
    starPath(ctx, 0, 1.5, 23, 10.5, 5); fs(ctx, lit ? '#E9C460' : PAL.gold);
    ctx.save(); starPath(ctx, 0, 1.5, 23, 10.5, 5); ctx.clip();
    ctx.fillStyle = lit ? '#F8E6AE' : PAL.goldHi;
    ctx.beginPath(); ctx.moveTo(0, 1.5); ctx.lineTo(0, -30); ctx.lineTo(-30, -6); ctx.lineTo(-20, 30); ctx.closePath(); ctx.fill();
    ctx.restore();
    starPath(ctx, 0, 1.5, 23, 10.5, 5); fs(ctx, null, PAL.ink, 3.4);
    ell(ctx, -6, -5, 2.6, 4, 35, 'rgba(255,255,255,.85)');
    ctx.restore();
  }

  /* ---------- 장식: 48 상자, 중심 (0,0), 고리 위 끝 (0,-24) ---------- */
  function hook(ctx, toY) {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(1.8); ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, toY); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -22, 2, 0, TAU); ctx.lineWidth = LW(1.6); ctx.stroke();
  }
  var ORN = {};
  ORN.bauble = function (ctx, o) {
    var c = o.color || 'gold', fill = c === 'cream' ? PAL.cream : c === 'navy' ? PAL.navy : PAL.gold;
    hook(ctx, -18); rrect(ctx, -5.5, -19, 11, 7, 2); fs(ctx, PAL.goldSh, PAL.ink, 2.4);
    circ(ctx, 0, 4, 18, fill);
    ctx.save(); ctx.beginPath(); ctx.arc(0, 4, 18, 0, TAU); ctx.clip();
    if (c === 'gold') {
      ctx.fillStyle = 'rgba(140,100,30,.4)'; ctx.beginPath(); ctx.arc(9, 13, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = PAL.goldHi; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-20, 2); ctx.quadraticCurveTo(0, 9, 20, 2); ctx.stroke();
    } else if (c === 'cream') {
      ctx.fillStyle = PAL.creamSh; ctx.beginPath(); ctx.arc(9, 13, 18, 0, TAU); ctx.fill();
      for (var i = -1; i <= 1; i++) circ(ctx, i * 9, 6 - Math.abs(i) * 1.5, 3.6, PAL.red);
    } else {
      ctx.fillStyle = 'rgba(10,18,40,.3)'; ctx.beginPath(); ctx.arc(9, 13, 18, 0, TAU); ctx.fill();
      ctx.strokeStyle = PAL.cream; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.beginPath();
      for (var k = 0; k <= 6; k++) { var xx = -21 + k * 7; if (k) ctx.lineTo(xx, k % 2 ? 1 : 7); else ctx.moveTo(xx, 7); }
      ctx.stroke();
    }
    ctx.restore();
    circ(ctx, 0, 4, 18, null, PAL.ink, 3);
    ell(ctx, -7, -4, 4.5, 2.8, -35, 'rgba(255,255,255,.85)');
  };
  ORN.ribbon = function (ctx) {   // 홈 크리스마스 테마 리본과 같은 모양
    hook(ctx, -8);
    ctx.save(); ctx.translate(-24, -15); ctx.scale(0.75, 0.75); ctx.lineJoin = 'round';
    var P = ['M28 22 L18 44 L24 42 L27 47 L32 26 Z', 'M36 22 L46 44 L40 42 L37 47 L32 26 Z', 'M30 20 C18 4 4 8 6 18 C8 28 22 26 30 22 Z', 'M34 20 C46 4 60 8 58 18 C56 28 42 26 34 22 Z'];
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(4) ;
    for (var i = 0; i < 4; i++) { ctx.fillStyle = i < 2 ? PAL.redSh : PAL.red; ctx.fill(P2(P[i])); ctx.stroke(P2(P[i])); }
    rrect(ctx, 26, 14, 12, 12, 4); fs(ctx, PAL.red, PAL.ink, 4);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(12, 14); ctx.bezierCurveTo(16, 12, 22, 14, 26, 18); ctx.moveTo(52, 14); ctx.bezierCurveTo(48, 12, 42, 14, 38, 18); ctx.stroke();
    ctx.restore();
  };
  ORN.cane = function (ctx) {
    ctx.lineJoin = 'round';
    function path() { ctx.beginPath(); ctx.moveTo(5, 21); ctx.lineTo(5, -8); ctx.bezierCurveTo(5, -23, -14, -23, -14, -9); }
    ctx.lineCap = 'round'; path(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 8 + 2 * LW(2.5); ctx.stroke();
    path(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 8; ctx.stroke();
    ctx.lineCap = 'butt'; ctx.setLineDash([4.5, 4.5]); path(); ctx.strokeStyle = PAL.red; ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(3, 16); ctx.lineTo(3, -6); ctx.stroke();
    // 고리 = 지팡이 갈고리
  };
  ORN.snowflake = function (ctx) {
    hook(ctx, -20);
    flake(ctx, 19, 4 + 2 * LW(2), 4, '#FBF9F3');
    circ(ctx, 0, 0, 4.5, PAL.goldHi, PAL.ink, 2.2);
  };
  ORN.bell = function (ctx) {
    hook(ctx, -18);
    var p = P2('M-15 12 C-15 -1 -12 -15 0 -15 C12 -15 15 -1 15 12 L19 16 Q0 20 -19 16 Z');
    circ(ctx, 0, 18, 4.6, PAL.goldSh, PAL.ink, 2.4);
    ctx.fillStyle = PAL.gold; ctx.fill(p);
    ctx.save(); ctx.clip(p); ctx.fillStyle = 'rgba(140,100,30,.45)'; ctx.fillRect(4, -20, 20, 40);
    ctx.strokeStyle = PAL.goldHi; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-9, 10); ctx.quadraticCurveTo(-9, -4, -4, -10); ctx.stroke(); ctx.restore();
    ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(3); ctx.stroke(p);
    ctx.beginPath(); ctx.moveTo(-15, 9); ctx.quadraticCurveTo(0, 13, 15, 9); ctx.lineWidth = LW(2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.bezierCurveTo(-6, -24, -13, -19, -9, -15); ctx.closePath(); fs(ctx, PAL.red, PAL.ink, 2.4);
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.bezierCurveTo(6, -24, 13, -19, 9, -15); ctx.closePath(); fs(ctx, PAL.red, PAL.ink, 2.4);
    circ(ctx, 0, -15, 3, PAL.red, PAL.ink, 2.2);
  };
  ORN.lights = function (ctx, o) {   // 작은 전구줄 3알
    var lit = clamp(o.lit === true ? 1 : o.lit || 0, 0, 1), pts = [[-14, -5], [0, 1], [14, -5]], cs = [1, 2, 3];
    if (lit > 0) for (var i = 0; i < 3; i++) glow(ctx, pts[i][0], pts[i][1] + 11, 17, lit * 0.85);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.6); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-23, -18); ctx.quadraticCurveTo(0, 12, 23, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-23, -18); ctx.quadraticCurveTo(0, -26, 23, -18); ctx.lineWidth = LW(1.6); ctx.stroke();   // 거는 끈
    for (i = 0; i < 3; i++) {
      var x = pts[i][0], y = pts[i][1];
      ctx.fillStyle = PAL.ink; ctx.fillRect(x - 3.2, y - 2, 6.4, 6);
      ell(ctx, x, y + 11, 5.8, 8.2, 0, lit > 0 ? PAL.bulbs[cs[i]] : PAL.bulbsOff[cs[i]], PAL.ink, 2.4);
      ell(ctx, x - 1.8, y + 8.5, 1.6, 2.7, -20, 'rgba(255,255,255,' + (lit > 0 ? 0.9 : 0.55) + ')');
    }
  };
  var SW_BODY = 'M14 84 C14 48 36 26 60 26 C84 26 106 48 106 84 C106 102 88 108 60 108 C32 108 14 102 14 84 Z';
  var SW_SHADE = 'M22 92 C30 102 46 104 60 104 C74 104 90 102 98 92 C92 100 76 102 60 102 C44 102 28 100 22 92 Z';
  ORN.swioBauble = function (ctx) {   // 쉬오 얼굴 방울 — 더듬이 공이 고리
    ctx.save(); ctx.translate(0, -24); ctx.scale(0.43, 0.43); ctx.translate(-62, -3);
    var k0 = K; K = K * 0.43; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(5.5); ctx.beginPath(); ctx.moveTo(60, 30); ctx.lineTo(62, 12); ctx.stroke();
    circ(ctx, 62, 12, 9, PAL.coral, PAL.ink, 5);
    ctx.fillStyle = PAL.body; ctx.fill(P2(SW_BODY)); ctx.fillStyle = PAL.bodySh; ctx.fill(P2(SW_SHADE));
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(6.5); ctx.stroke(P2(SW_BODY));
    ell(ctx, 30, 80, 8.5, 5, 0, PAL.blush); ell(ctx, 90, 80, 8.5, 5, 0, PAL.blush);
    circ(ctx, 45, 66, 8, PAL.ink); circ(ctx, 75, 66, 8, PAL.ink); circ(ctx, 47.5, 63, 2.8, '#fff'); circ(ctx, 77.5, 63, 2.8, '#fff');
    ctx.lineWidth = LW(5.5); ctx.beginPath(); ctx.moveTo(51, 79); ctx.quadraticCurveTo(60, 89, 69, 79); ctx.stroke();
    ell(ctx, 36, 46, 8, 4.5, -35, '#fff');
    K = k0; ctx.restore();
  };
  ORN.goldPinecone = function (ctx) {
    hook(ctx, -14);
    var body = P2('M0 -14 C12 -14 15 -2 13 7 C11 16 5 22 0 22 C-5 22 -11 16 -13 7 C-15 -2 -12 -14 0 -14 Z');
    ctx.fillStyle = PAL.gold; ctx.fill(body);
    ctx.save(); ctx.clip(body); ctx.fillStyle = 'rgba(140,100,30,.4)'; ctx.fillRect(3, -16, 14, 40);
    ctx.strokeStyle = PAL.goldSh; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (var r = 0; r < 5; r++) for (var c = -2; c <= 2; c++) { ctx.beginPath(); ctx.arc(c * 9 + (r % 2 ? 4.5 : 0) - 2, -8 + r * 6.5, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(3); ctx.lineJoin = 'round'; ctx.stroke(body);
    ell(ctx, -6, -16, 7, 3.4, -20, PAL.treeRim, PAL.ink, 2.2); ell(ctx, 6, -16, 7, 3.4, 20, PAL.treeRim, PAL.ink, 2.2);
    circ(ctx, 0, -15, 3, PAL.red, PAL.ink, 2);
    ell(ctx, -6, -4, 2.2, 4, 20, 'rgba(255,255,255,.7)');
  };
  ORN.moon = function (ctx) {
    hook(ctx, -17);
    var R1 = 19, cy1 = 2, c2x = 10, c2y = -5, R2 = 15, dx = c2x, dy = c2y - cy1, d = Math.hypot(dx, dy);
    var a = (R1 * R1 - R2 * R2 + d * d) / (2 * d), hh = Math.sqrt(R1 * R1 - a * a), mx = a * dx / d, my = cy1 + a * dy / d;
    var p1 = { x: mx + hh * dy / d, y: my - hh * dx / d }, p2 = { x: mx - hh * dy / d, y: my + hh * dx / d };
    ctx.beginPath(); ctx.arc(0, cy1, R1, Math.atan2(p1.y - cy1, p1.x), Math.atan2(p2.y - cy1, p2.x), true);
    ctx.arc(c2x, c2y, R2, Math.atan2(p2.y - c2y, p2.x - c2x), Math.atan2(p1.y - c2y, p1.x - c2x), false); ctx.closePath();
    ctx.lineJoin = 'round'; fs(ctx, '#EFD9A0', PAL.ink, 3);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.2); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, 3); ctx.quadraticCurveTo(-9, 6, -6, 3); ctx.stroke();
    ell(ctx, -7, 10, 3, 1.8, 0, PAL.blush);
    starPath(ctx, 15, 14, 5.5, 2.3, 4); fs(ctx, PAL.goldHi, PAL.ink, 1.6);
  };
  ORN.house = function (ctx, o) {
    var lit = clamp(o.lit === true ? 1 : o.lit || 0, 0, 1);
    hook(ctx, -19); ctx.lineJoin = 'round';
    rrect(ctx, 9, -15, 5, 9, 1); fs(ctx, PAL.redSh, PAL.ink, 2.2);
    rrect(ctx, -14, -2, 28, 22, 2); fs(ctx, PAL.cream, PAL.ink, 2.8);
    ctx.beginPath(); ctx.moveTo(-20, 1); ctx.lineTo(0, -19); ctx.lineTo(20, 1); ctx.closePath(); fs(ctx, PAL.red, PAL.ink, 2.8);
    ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(0, -19); ctx.lineTo(15, -4); ctx.quadraticCurveTo(11, -1, 8, -5); ctx.quadraticCurveTo(4, -1, 0, -6);
    ctx.quadraticCurveTo(-5, -1, -8, -5); ctx.quadraticCurveTo(-12, -1, -15, -4); ctx.closePath(); fs(ctx, '#FBFAF6', PAL.ink, 2);
    if (lit > 0) glow(ctx, -6, 8, 15, lit);
    rrect(ctx, -10, 4, 8, 8, 1.2); fs(ctx, lit > 0 ? '#F6D27A' : '#B39A62', PAL.ink, 2);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(1.3); ctx.beginPath(); ctx.moveTo(-6, 4); ctx.lineTo(-6, 12); ctx.moveTo(-10, 8); ctx.lineTo(-2, 8); ctx.stroke();
    rrect(ctx, 3, 6, 7, 14, 1.5); fs(ctx, PAL.trunk, PAL.ink, 2);
  };
  function digit(ctx, ch, x) {   // 숫자를 선으로 (글꼴과 무관)
    ctx.save(); ctx.translate(x, 0); ctx.beginPath();
    if (ch === '0') ctx.ellipse(0, 0, 3.2, 6, 0, 0, TAU);
    else if (ch === '2') { ctx.moveTo(-3, -3.6); ctx.quadraticCurveTo(-2.5, -6.2, 0, -6.2); ctx.quadraticCurveTo(3.4, -6.2, 3.2, -3); ctx.quadraticCurveTo(3, -0.5, -3.2, 6); ctx.lineTo(3.6, 6); }
    else if (ch === '7') { ctx.moveTo(-3.2, -6); ctx.lineTo(3.4, -6); ctx.lineTo(-0.6, 6); }
    ctx.stroke(); ctx.restore();
  }
  ORN.plaque2027 = function (ctx) {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(1.8); ctx.beginPath(); ctx.moveTo(-16, -9); ctx.lineTo(0, -22); ctx.lineTo(16, -9); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -22, 2, 0, TAU); ctx.stroke();
    rrect(ctx, -23, -11, 46, 27, 6); fs(ctx, PAL.gold, PAL.ink, 3);
    rrect(ctx, -19, -7, 38, 19, 3.5); fs(ctx, PAL.cream);
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(0, 2.5);
    ['2', '0', '2', '7'].forEach(function (c, i) { digit(ctx, c, -13.5 + i * 9); });
    ctx.restore();
    circ(ctx, -16, -9, 2, PAL.goldSh); circ(ctx, 16, -9, 2, PAL.goldSh);
  };
  ORN.candle = function (ctx, o) {
    var lit = 0.65 + 0.35 * clamp(o.lit === true ? 1 : o.lit || 0, 0, 1);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(1.8); ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(-13, 16); ctx.moveTo(0, -22); ctx.lineTo(13, 16); ctx.stroke();   // 거는 끈(받침에 연결)
    ctx.beginPath(); ctx.arc(0, -22, 2, 0, TAU); ctx.stroke();
    glow(ctx, 0, -9, 17, lit);
    ell(ctx, 0, 19, 15, 5, 0, PAL.gold, PAL.ink, 2.8);
    rrect(ctx, -7, -1, 14, 21, 3); fs(ctx, PAL.cream, PAL.ink, 2.8);
    ctx.save(); rrect(ctx, -7, -1, 14, 21, 3); ctx.clip(); ctx.strokeStyle = PAL.red; ctx.lineWidth = 3.4;
    for (var i = -1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-9, i * 7 + 4); ctx.lineTo(9, i * 7 - 2); ctx.stroke(); }
    ctx.restore(); rrect(ctx, -7, -1, 14, 21, 3); fs(ctx, null, PAL.ink, 2.8);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(1.8); ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(0, -5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.bezierCurveTo(6, -12, 6, -5, 0, -4); ctx.bezierCurveTo(-6, -5, -6, -12, 0, -18); fs(ctx, '#F2B861', PAL.ink, 2);
    ell(ctx, 0, -8, 2, 3, 0, '#FFF1C8');
  };
  ORN.mitten = function (ctx) {
    hook(ctx, -17);
    var m = P2('M-11 -8 C-12 -2 -13 8 -11 14 C-9 21 9 21 12 14 C15 6 13 -8 3 -10 C-3 -11 -8 -11 -11 -8 Z');
    var th = P2('M-11 2 C-17 0 -20 6 -16 10 C-14 12 -11 11 -10 9 Z');
    ctx.lineJoin = 'round'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.8);
    ctx.fillStyle = PAL.red; ctx.fill(th); ctx.stroke(th); ctx.fill(m);
    ctx.save(); ctx.clip(m); ctx.fillStyle = PAL.redSh; ctx.fillRect(5, -12, 12, 36);
    for (var i = 0; i < 3; i++) circ(ctx, -4 + i * 6, 4 + (i % 2) * 6, 1.9, PAL.cream);
    ctx.restore(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.8); ctx.stroke(m);
    rrect(ctx, -13, -17, 26, 10, 4); fs(ctx, PAL.cream, PAL.ink, 2.8);
    ctx.strokeStyle = PAL.creamSh; ctx.lineWidth = 1.6; ctx.beginPath(); for (var k = -8; k <= 8; k += 4) { ctx.moveTo(k, -15); ctx.lineTo(k, -9); } ctx.stroke();
  };
  ORN.owl = function (ctx) {
    hook(ctx, -16); ctx.lineJoin = 'round';
    var b = P2('M0 -14 C12 -14 17 -4 17 6 C17 16 10 22 0 22 C-10 22 -17 16 -17 6 C-17 -4 -12 -14 0 -14 Z');
    ctx.beginPath(); ctx.moveTo(-13, -8); ctx.lineTo(-14, -19); ctx.lineTo(-5, -13); ctx.closePath(); fs(ctx, PAL.owl, PAL.ink, 2.6);
    ctx.beginPath(); ctx.moveTo(13, -8); ctx.lineTo(14, -19); ctx.lineTo(5, -13); ctx.closePath(); fs(ctx, PAL.owl, PAL.ink, 2.6);
    ctx.fillStyle = PAL.owl; ctx.fill(b);
    ctx.save(); ctx.clip(b); ell(ctx, 0, 15, 10, 10, 0, PAL.owlBelly);
    ctx.strokeStyle = PAL.owl; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(-5, 11); ctx.lineTo(-3, 13); ctx.lineTo(-1, 11); ctx.moveTo(1, 11); ctx.lineTo(3, 13); ctx.lineTo(5, 11);
    ctx.moveTo(-3, 16); ctx.lineTo(-1, 18); ctx.lineTo(1, 16); ctx.lineTo(3, 18); ctx.lineTo(5, 16); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(3); ctx.stroke(b);
    circ(ctx, -7, -2, 7, PAL.cream, PAL.ink, 2.4); circ(ctx, 7, -2, 7, PAL.cream, PAL.ink, 2.4);
    circ(ctx, -6.5, -1.5, 3.4, PAL.ink); circ(ctx, 7.5, -1.5, 3.4, PAL.ink);
    circ(ctx, -5.5, -2.8, 1.1, '#fff'); circ(ctx, 8.5, -2.8, 1.1, '#fff');
    ctx.beginPath(); ctx.moveTo(-2.6, 4); ctx.lineTo(2.6, 4); ctx.lineTo(0, 8.5); ctx.closePath(); fs(ctx, PAL.gold, PAL.ink, 1.8);
  };

  function drawOrnament(ctx, kind, x, y, s, o) {
    o = o || {};
    var f = ORN[kind]; if (!f) return;
    ctx.save(); ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha, 0, 1);
    var sc = (o.scale || 1) * s / 48; K = sc;
    ctx.scale(sc, sc); ctx.translate(0, 24); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    f(ctx, o);
    ctx.restore(); K = 1;
  }

  /* ---------- 양말: 로컬 단위, 커프 위 가운데 (0,0), 높이 90 (커프 위 0 ~ 발끝 아래 90) ---------- */
  var SOCK = 'M-18 14 L18 14 L18 56 C18 61 21 64 27 65 C37 67 40 76 37 82 C34 88 26 89 16 89 L-2 89 C-14 89 -20 81 -20 71 Z';
  function sockBox(x, y, s) { var k = s / 90; return { x: x - 25 * k, y: y, w: 67 * k, h: s }; }
  function drawSock(ctx, pattern, x, y, s, o) {
    o = o || {};
    var k = (o.scale || 1) * s / 90, filled = !!o.filled;
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot);
    if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha, 0, 1);
    K = k; ctx.scale(k, k); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.ghost) {
      ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(243,235,216,.55)'; ctx.lineWidth = LW(3);
      ctx.stroke(P2(SOCK)); rrect(ctx, -24, 0, 48, 16, 7); ctx.stroke(); ctx.restore(); K = 1; return;
    }
    // 거는 고리 (커프 위 가운데)
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.4); ctx.beginPath(); ctx.ellipse(0, -2, 3.6, 5, 0, 0, TAU); ctx.stroke();
    var base = pattern === 'snowflakeNavy' ? PAL.navy : pattern === 'swioFace' ? PAL.body : PAL.cream;
    ctx.save();
    if (filled) { ctx.translate(0, 14); ctx.scale(1.1, 1.0); ctx.translate(0, -14); }
    var body = P2(SOCK);
    ctx.fillStyle = base; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    if (pattern === 'stripe') {
      ctx.fillStyle = PAL.tree; for (var i = 0; i < 5; i++) ctx.fillRect(-30, 20 + i * 13, 80, 6.5);
      ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(32, 80, 12, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-18, 88, 12, 0, TAU); ctx.fill();
    } else if (pattern === 'snowflakeNavy') {
      ctx.fillStyle = 'rgba(10,18,40,.28)'; ctx.fillRect(8, 10, 40, 90);
      [[-3, 34, 8], [9, 58, 5.5], [-11, 72, 5]].forEach(function (f) { ctx.save(); ctx.translate(f[0], f[1]); flake(ctx, f[2], 0, 2.2, PAL.cream); ctx.restore(); });
      ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.arc(32, 80, 11, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-18, 88, 11, 0, TAU); ctx.fill();
    } else {   // swioFace
      ctx.fillStyle = PAL.bodySh; ctx.fillRect(-30, 76, 80, 20);
      ctx.fillStyle = PAL.mint; ctx.beginPath(); ctx.arc(32, 80, 11, 0, TAU); ctx.fill();
      ell(ctx, -11, 50, 4.4, 2.7, 0, PAL.blush); ell(ctx, 11, 50, 4.4, 2.7, 0, PAL.blush);
      circ(ctx, -6, 42, 3.6, PAL.ink); circ(ctx, 6, 42, 3.6, PAL.ink); circ(ctx, -5, 40.6, 1.2, '#fff'); circ(ctx, 7, 40.6, 1.2, '#fff');
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(2.2); ctx.beginPath(); ctx.moveTo(-3, 49); ctx.quadraticCurveTo(0, 53, 3, 49); ctx.stroke();
      // 작은 더듬이 공 무늬 (커프 아래)
      circ(ctx, 0, 26, 3.2, PAL.coral, PAL.ink, 1.8);
    }
    ctx.restore();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(3); ctx.stroke(body);
    ctx.restore();
    if (filled) {   // 입구에 삐죽 나온 쪽지
      ctx.save(); ctx.translate(8, 2); ctx.rotate(0.35);
      rrect(ctx, -4.5, -12, 9, 16, 4); fs(ctx, PAL.cream, PAL.ink, 2.2);
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-4.5, -4); ctx.lineTo(4.5, -4); ctx.stroke();
      ctx.restore();
    }
    var cuffC = pattern === 'swioFace' ? PAL.mint : pattern === 'stripe' ? PAL.red : PAL.cream;
    rrect(ctx, -24, 0, 48, 17, 7); fs(ctx, cuffC, PAL.ink, 3);
    if (pattern === 'swioFace') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(-17, 8.5); ctx.lineTo(17, 8.5); ctx.stroke(); ctx.setLineDash([]); }
    else for (var q = 0; q < 4; q++) circ(ctx, -15 + q * 10, 6 + (q % 2) * 4, 1.7, pattern === 'stripe' ? 'rgba(255,255,255,.6)' : PAL.creamSh);
    var sp = clamp(o.sparkle || 0, 0, 1);
    if (sp > 0) {
      ctx.globalAlpha *= sp; var R = rng(31);
      for (var z = 0; z < 6; z++) { var a = -Math.PI * (0.1 + R() * 0.8), d = 26 + R() * 18; starPath(ctx, Math.cos(a) * d, 8 + Math.sin(a) * d, 4.5, 1.8, 4); fs(ctx, PAL.goldHi, PAL.ink, 1.2); }
    }
    ctx.restore(); K = 1;
  }

  /* ---------- 소원 꼬리표: 구멍 중심 기준, s = 글자 크기 ---------- */
  function drawWishTag(ctx, text, x, y, s, o) {
    o = o || {};
    var font = o.font || FONT, maxW = o.maxW || s * 15, maxLines = o.maxLines || 3;
    ctx.save();
    ctx.font = '700 ' + s + 'px ' + font;
    var wr = wrapText(ctx, text, maxW, maxLines), lines = wr.lines.length ? wr.lines : [''];
    var wid = 0; lines.forEach(function (l) { wid = Math.max(wid, ctx.measureText(l).width); });
    var tsz = Math.round(s * 0.72), titleW = 0;
    if (o.title) { ctx.font = '700 ' + tsz + 'px ' + font; titleW = ctx.measureText(o.title).width; }
    var pad = s * 0.7, lh = s * 1.33, W = Math.max(wid, titleW, s * 5) + pad * 2;
    var holeR = s * 0.2, top = -s * 0.55, titleH = o.title ? tsz * 1.5 : 0;
    var H = s * 0.9 + titleH + lines.length * lh + pad * 0.6, ch = Math.min(s * 0.7, W * 0.12);
    if (o.tieTo) {   // 실 (금색 1.5px, 화면 단위 그대로)
      ctx.strokeStyle = PAL.gold; ctx.lineWidth = 1.5 * Math.max(1, s / 24); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(o.tieTo.x, o.tieTo.y); ctx.quadraticCurveTo((o.tieTo.x + x) / 2, Math.max(o.tieTo.y, y) + s * 0.4, x, y); ctx.stroke();
    }
    ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot);
    function shape() {
      ctx.beginPath(); ctx.moveTo(-W / 2 + ch, top); ctx.lineTo(W / 2 - ch, top); ctx.lineTo(W / 2, top + ch);
      ctx.lineTo(W / 2, top + H - ch * 0.6); ctx.arcTo(W / 2, top + H, W / 2 - ch * 0.6, top + H, ch * 0.6);
      ctx.lineTo(-W / 2 + ch * 0.6, top + H); ctx.arcTo(-W / 2, top + H, -W / 2, top + H - ch * 0.6, ch * 0.6); ctx.lineTo(-W / 2, top + ch); ctx.closePath();
    }
    var olw = Math.max(1.5, s * 0.11);
    ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(s * 0.12, s * 0.16); shape(); ctx.fillStyle = PAL.shadow; ctx.fill(); ctx.restore();
    shape(); ctx.fillStyle = PAL.cream; ctx.fill();
    ctx.save(); shape(); ctx.clip(); ctx.fillStyle = PAL.creamSh; ctx.fillRect(-W / 2, top + H - s * 0.3, W, s * 0.3); ctx.restore();
    shape(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = olw; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, holeR, 0, TAU); ctx.fillStyle = PAL.creamSh; ctx.fill(); ctx.lineWidth = olw * 0.8; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var ty = top + s * 0.9;
    if (o.title) { ctx.font = '700 ' + tsz + 'px ' + font; ctx.fillStyle = PAL.tagTitle; ctx.fillText(o.title, 0, ty + tsz * 0.55); ty += titleH; }
    ctx.font = '700 ' + s + 'px ' + font; ctx.fillStyle = PAL.ink;
    for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], 0, ty + lh * (i + 0.5));
    ctx.restore();
    return { w: W, h: H, top: y + top, lines: lines, cut: wr.cut };
  }

  /* ---------- 쉬오 (홈 마스코트 symbol 좌표 그대로, 발 아래 가운데 = (60,112)) ---------- */
  var HAT0 = 'M28 46 C26 16 46 -6 72 -7 C94 -8 108 6 114 26 C106 22 97 25 94 44 Z';
  var HAT1 = 'M18 46 C40 35 80 33 102 42 C104 47 103 52 100 56 C78 48 42 50 22 60 C17 56 16 50 18 46 Z';
  function arm(ctx, cx, cy, rot, rx, ry) { ell(ctx, cx, cy, rx || 7.5, ry || 12, rot, PAL.body, PAL.ink, 4.5); }
  function strokeD(ctx, d, w) { ctx.lineWidth = LW(w); ctx.strokeStyle = PAL.ink; ctx.stroke(P2(d)); }
  function drawSwio(ctx, pose, x, y, s, o) {
    o = o || {};
    var hat = o.hat !== false, k = s / (hat ? 119 : 113), look = clamp(o.look || 0, -1, 1), fx = look * 6;
    var ph = clamp(o.t || 0, 0, 1), lift = (o.lift || 0) / k;
    ctx.save(); ctx.translate(x, y); K = k; ctx.scale(k, k); ctx.translate(-60, -112);
    if (o.alpha != null) ctx.globalAlpha *= clamp(o.alpha, 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (o.shadow !== false) ell(ctx, 60, 111, Math.max(18, 36 - lift * 0.4), 5, 0, 'rgba(6,12,28,.32)');
    ctx.translate(0, -lift);
    if (pose === 'lookUp') { ctx.translate(60, 112); ctx.rotate(look * 0.08 - 0.06); ctx.translate(-60, -112); }
    // 뒤쪽 팔
    if (pose === 'wave') arm(ctx, 108, 58, 32);
    if (pose === 'hop') { arm(ctx, 14, 54, -38); arm(ctx, 106, 54, 38); }
    if (!hat) {
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(5); ctx.beginPath(); ctx.moveTo(60, 30); ctx.lineTo(62 + fx * 0.6, 12); ctx.stroke();
      circ(ctx, 62 + fx * 0.6, 9, 10, PAL.coral, PAL.ink, 4.5); ell(ctx, 58.5 + fx * 0.6, 5.5, 3.2, 2.2, -30, 'rgba(255,255,255,.85)');
    }
    var fy = pose === 'hop' ? 104 : 106;
    ell(ctx, 42, fy, 10, 6, 0, PAL.body, PAL.ink, 4.5); ell(ctx, 78, fy, 10, 6, 0, PAL.body, PAL.ink, 4.5);
    ctx.fillStyle = PAL.body; ctx.fill(P2(SW_BODY)); ctx.fillStyle = PAL.bodySh; ctx.fill(P2(SW_SHADE));
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(5); ctx.stroke(P2(SW_BODY));
    if (!hat) ell(ctx, 36, 46, 8, 4.5, -35, '#fff');
    // 얼굴 (몸 안으로 clip)
    ctx.save(); ctx.clip(P2(SW_BODY)); ctx.translate(fx, 0);
    ctx.globalAlpha *= pose === 'wish' ? 0.95 : 0.8; ell(ctx, 31, 81, 7.5, 4.2, 0, PAL.blush); ell(ctx, 89, 81, 7.5, 4.2, 0, PAL.blush); ctx.globalAlpha /= pose === 'wish' ? 0.95 : 0.8;
    if (pose === 'lookUp') {   // 흰자 + 위로 올린 눈동자 = 쳐다보기
      ell(ctx, 45, 69, 7.5, 8.5, 0, '#fff', PAL.ink, 3.2); ell(ctx, 75, 69, 7.5, 8.5, 0, '#fff', PAL.ink, 3.2);
      circ(ctx, 46 + look * 2, 65.5, 4.6, PAL.ink); circ(ctx, 76 + look * 2, 65.5, 4.6, PAL.ink);
      circ(ctx, 47.5 + look * 2, 64, 1.5, '#fff'); circ(ctx, 77.5 + look * 2, 64, 1.5, '#fff');
      strokeD(ctx, 'M55 83 Q60 87 65 83', 3.8);
    } else if (pose === 'idle' || pose === 'wave') {
      circ(ctx, 45, 68, 6.5, PAL.ink); circ(ctx, 75, 68, 6.5, PAL.ink); circ(ctx, 47, 65.6, 2.3, '#fff'); circ(ctx, 77, 65.6, 2.3, '#fff');
      strokeD(ctx, 'M52 79 Q60 88 68 79', 4);
    } else if (pose === 'clap') {
      strokeD(ctx, 'M36 70 Q44 60 52 70', 5); strokeD(ctx, 'M68 70 Q76 60 84 70', 5); strokeD(ctx, 'M51 79 Q60 90 69 79', 4.5);
    } else if (pose === 'wish') {
      strokeD(ctx, 'M37 67 Q44 73 51 67', 4.5); strokeD(ctx, 'M69 67 Q76 73 83 67', 4.5); strokeD(ctx, 'M55 81 Q60 85 65 81', 3.5);
    } else if (pose === 'hop') {
      strokeD(ctx, 'M37 61 L49 67.5 L37 74', 5); strokeD(ctx, 'M83 61 L71 67.5 L83 74', 5); strokeD(ctx, 'M51 79 Q60 90 69 79', 4.5);
    }
    ctx.restore();
    if (o.scarf) {   // 몸 아래쪽을 감는 민트 띠 + 늘어진 끝 (쉬오의 민트 띠)
      ctx.save(); ctx.clip(P2(SW_BODY)); ctx.fillStyle = PAL.mint; ctx.fillRect(0, 88, 120, 13);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(3.5); ctx.beginPath(); ctx.moveTo(0, 88); ctx.lineTo(120, 88); ctx.moveTo(0, 101); ctx.lineTo(120, 101); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(18, 94.5); ctx.lineTo(102, 94.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(5); ctx.stroke(P2(SW_BODY));
      ctx.beginPath(); ctx.moveTo(86, 92); ctx.lineTo(98, 114); ctx.lineTo(90, 116); ctx.lineTo(80, 96); ctx.closePath(); fs(ctx, PAL.mint, PAL.ink, 3.5);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(90, 108); ctx.lineTo(95, 110); ctx.stroke();
    }
    // 모자 (홈 크리스마스 테마 좌표)
    if (hat) {
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(4.5); ctx.fillStyle = PAL.hat; ctx.fill(P2(HAT0)); ctx.stroke(P2(HAT0));
      ctx.strokeStyle = PAL.hatSh; ctx.lineWidth = 3.2; ctx.stroke(P2('M76 1 C88 2 98 10 104 20'));
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(4.5); ctx.fillStyle = PAL.body; ctx.fill(P2(HAT1)); ctx.stroke(P2(HAT1));
      ctx.strokeStyle = '#e6dccb'; ctx.lineWidth = 3; ctx.stroke(P2('M30 52 C46 46 70 44 92 48'));
      circ(ctx, 114, 28, 9.5, PAL.body, PAL.ink, 4.5);
    }
    // 앞쪽 팔·손
    if (pose === 'idle' || pose === 'lookUp') { arm(ctx, 17, 92, 20, 7, 10); arm(ctx, 103, 92, -20, 7, 10); }
    if (pose === 'wave') { arm(ctx, 17, 92, 20, 7, 10); strokeD(ctx, 'M112 34 q5 -4 8 -1 M104 30 q3 -6 8 -6', 3.2); }
    if (pose === 'clap') {
      var gap = 8 * ph;   // 두 손바닥이 옆으로 누워 맞닿음 (wish의 세운 손과 구분)
      arm(ctx, 50 - gap, 99, 62, 6.5, 11); arm(ctx, 70 + gap, 99, -62, 6.5, 11);
      if (ph < 0.35) strokeD(ctx, 'M60 104 l0 7 M50 106 l-4 6 M70 106 l4 6', 3);
    }
    if (pose === 'wish') {
      arm(ctx, 56, 94, 14, 6.5, 11.5); arm(ctx, 64, 94, -14, 6.5, 11.5);
      starPath(ctx, 96, 62, 6, 2.5, 4); fs(ctx, PAL.goldHi, PAL.ink, 2);
      starPath(ctx, 24, 64, 4.2, 1.8, 4); fs(ctx, PAL.goldHi, PAL.ink, 2);
    }
    ctx.restore(); K = 1;
  }

  /* ---------- 선물 상자: 중심 기준, s = 상자 한 변 ---------- */
  function ease(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }
  function back(t) { t = clamp(t, 0, 1); var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function drawGift(ctx, x, y, s, o) {
    o = o || {};
    var ms = o.t == null ? (o.opened ? 1900 : -1) : clamp(o.t, 0, 1) * 2400;
    var sc = ms < 0 ? 1 : back(ms / 250), untie = ms < 0 ? 0 : ease((ms - 250) / 450), lid = ms < 0 ? 0 : ease((ms - 700) / 300);
    var fade = ms < 0 ? 1 : 1 - clamp((ms - 1900) / 500, 0, 1);
    if (fade <= 0 || sc <= 0) return;
    var k = s / 100;
    ctx.save(); ctx.globalAlpha *= fade; ctx.translate(x, y); K = k * sc; ctx.scale(K, K); ctx.translate(-50, -56);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 몸통
    rrect(ctx, 12, 38, 76, 60, 8); fs(ctx, PAL.red);
    ctx.save(); rrect(ctx, 12, 38, 76, 60, 8); ctx.clip(); ctx.fillStyle = PAL.redSh; ctx.fillRect(62, 38, 30, 62); ctx.fillStyle = PAL.cream; ctx.fillRect(43, 38, 14, 62); ctx.restore();
    rrect(ctx, 12, 38, 76, 60, 8); fs(ctx, null, PAL.ink, 4); ctx.strokeRect(43, 38, 14, 60);
    if (lid > 0) glow(ctx, 50, 38, 60 * lid, lid * 0.9);
    // 리본 끝 (풀리면 아래로 떨어짐)
    if (untie > 0 && untie < 1 || (untie >= 1 && ms < 1900)) {
      var dy = 40 * untie;
      ctx.save(); ctx.globalAlpha *= 1 - clamp((untie - 0.6) / 0.4, 0, 1) * 0.5;
      ctx.beginPath(); ctx.moveTo(46, 36 + dy); ctx.quadraticCurveTo(30, 50 + dy, 34, 70 + dy); ctx.lineWidth = LW(6); ctx.strokeStyle = PAL.ink; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#F6DFA0'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(54, 36 + dy); ctx.quadraticCurveTo(70, 50 + dy, 66, 70 + dy); ctx.lineWidth = LW(6); ctx.strokeStyle = PAL.ink; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#F6DFA0'; ctx.stroke();
      ctx.restore();
    }
    // 뚜껑 (튀어 올라 −0.3rad)
    ctx.save(); ctx.translate(50, 34 - 54 * lid); ctx.rotate(-0.3 * lid); ctx.translate(-50, -34);
    rrect(ctx, 5, 24, 90, 20, 7); fs(ctx, PAL.red, PAL.ink, 4);
    ctx.fillStyle = PAL.cream; ctx.fillRect(43, 24, 14, 20); ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(4); ctx.strokeRect(43, 24, 14, 20);
    var bow = 1 - untie;   // 나비가 줄어들며 풀림
    if (bow > 0.02) {
      ctx.save(); ctx.translate(50, 25); ctx.scale(bow, bow); ctx.translate(-50, -25);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = LW(4); ctx.fillStyle = '#F6DFA0';
      ctx.fill(P2('M48 24 C36 6 18 8 22 20 C25 28 40 27 48 24 Z')); ctx.stroke(P2('M48 24 C36 6 18 8 22 20 C25 28 40 27 48 24 Z'));
      ctx.fill(P2('M52 24 C64 6 82 8 78 20 C75 28 60 27 52 24 Z')); ctx.stroke(P2('M52 24 C64 6 82 8 78 20 C75 28 60 27 52 24 Z'));
      circ(ctx, 50, 25, 6, '#F6DFA0', PAL.ink, 4);
      ctx.restore();
    }
    ctx.restore();
    ctx.restore(); K = 1;
  }

  /* ---------- 배경 ---------- */
  function drawSky(ctx, w, h, seed, o) {
    o = o || {};
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, PAL.sky0); g.addColorStop(0.55, PAL.sky1); g.addColorStop(1, PAL.sky2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (o.halo) {
      var hg = ctx.createRadialGradient(o.halo.x, o.halo.y, 0, o.halo.x, o.halo.y, o.halo.r);
      hg.addColorStop(0, 'rgba(42,58,99,.55)'); hg.addColorStop(1, 'rgba(42,58,99,0)');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h);
    }
    var R = rng(seed || 1), n = o.stars == null ? Math.round(w * h / 9000) : o.stars;
    for (var i = 0; i < n; i++) {
      var x = R() * w, y = R() * h * 0.75, r = 0.6 + R() * 1.3, a = 0.25 + R() * 0.45;
      ctx.globalAlpha = a; ctx.fillStyle = PAL.starDot; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawSnow(ctx, w, h, t, seed, o) {
    o = o || {};
    var R = rng(seed || 3), n = o.count == null ? 120 : o.count, k = o.size || 1;
    ctx.save(); ctx.fillStyle = '#ffffff';
    for (var i = 0; i < n; i++) {
      var x0 = R() * w, y0 = R() * h, sp = 14 + R() * 26, r = (0.9 + R() * 2.2) * k, ph = R() * TAU, amp = 6 + R() * 14, a = 0.45 + R() * 0.45;
      var yy = ((y0 + sp * (t || 0)) % (h + 12)) - 6, xx = x0 + Math.sin((t || 0) * 0.5 + ph) * amp;
      ctx.globalAlpha = a;
      if (r > 2.7 * k) { ctx.save(); ctx.translate(xx, yy); ctx.rotate(ph); flake(ctx, r * 1.6, 0, Math.max(0.9, r * 0.35), '#ffffff'); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(xx, yy, r, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  /* ---------- 완성 카드 1080×1350 (art-ui.md 「완성 카드 이미지」 표) ---------- */
  function headerFor(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    return (m === 12 && d >= 27) || (m === 1) ? 'Happy New Year 2027' : 'Merry Christmas';
  }
  var CARD = { W: 1080, H: 1350, T: 1080, cx: 540, y0: 40 };
  /* state = { treeColor:'green'|'snowy', items:[{kind, color, x, y, rot}] (x,y = T 단위, 고리 위 끝), star:true,
   *   sock:{pattern, x, y, filled} (T 단위, 커프 위 가운데) | null, wish:{text} | null (이름은 그리지 않음),
   *   headline:'Merry Christmas', titleFont:'Jua, …'(머리글), font:(꼬리표·사이트 글), seed:1, time:0 } */
  function drawCard(ctx, st) {
    st = st || {};
    var C = CARD, T = C.T, W = C.W, H = C.H, font = st.font || FONT, tfont = st.titleFont || ('"Jua", ' + FONT), seed = st.seed || 1, time = st.time || 0;
    ctx.save();
    drawSky(ctx, W, H, seed, { stars: 110, halo: { x: C.cx, y: C.y0 + 0.5 * T, r: 600 } });
    drawSnow(ctx, W, H, 0, seed + 11, { count: 120, size: 1.6 });
    var S = drawTree(ctx, st.treeColor || 'green', C.cx, C.y0, 0.72 * T, 0.97 * T, { lit: 1 });
    (st.items || []).forEach(function (it) {
      var p = S.fromT(it.x, it.y);
      drawOrnament(ctx, it.kind, p.x, p.y, (KINDS.special.indexOf(it.kind) >= 0 ? 0.065 : 0.06) * T, { color: it.color, rot: it.rot || 0, lit: 1 });
    });
    drawTreeLights(ctx, S.lights, 1, { r: 0.012 * T, time: time });
    if (st.sock) {
      var sp = S.fromT(st.sock.x, st.sock.y), sh = 140, hasWish = !!(st.wish && st.wish.text);
      drawSock(ctx, st.sock.pattern || 'stripe', sp.x, sp.y, sh, { filled: hasWish || !!st.sock.filled });
      if (hasWish) {   // 양말 반대쪽 옆: 왼쪽 절반이면 오른쪽에
        var right = st.sock.x < 0, hx = sp.x + (right ? 1 : -1) * 0.08 * T, hy = sp.y + 0.02 * T;
        ctx.save(); ctx.font = '700 36px ' + font;
        var wr = wrapText(ctx, st.wish.text, 560, 3), ww = 0; wr.lines.forEach(function (l) { ww = Math.max(ww, ctx.measureText(l).width); }); ctx.restore();
        var tw = Math.max(ww, 180) + 50;
        hx = right ? Math.max(hx + tw / 2 - 20, hx) : Math.min(hx - tw / 2 + 20, hx);
        hx = clamp(hx, 40 + tw / 2, 1040 - tw / 2);
        drawWishTag(ctx, st.wish.text, hx, hy, 36, { maxW: 560, maxLines: 3, font: font, tieTo: { x: sp.x, y: sp.y } });
      }
    }
    if (st.star !== false) drawStar(ctx, S.star.x, S.star.y, 0.13 * T, { lit: 1, glow: 0.5, rays: 0.3 });
    drawSwio(ctx, 'wish', 130, 1322, 140, {});
    var head = st.headline || 'Merry Christmas', hs = 72;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = hs + 'px ' + tfont;
    while (ctx.measureText(head).width > 700 && hs > 40) { hs -= 2; ctx.font = hs + 'px ' + tfont; }
    ctx.fillStyle = PAL.dim; ctx.fillText(head, 540, 1208);
    ctx.fillStyle = PAL.headline; ctx.fillText(head, 540, 1205);
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.font = '600 28px ' + font; ctx.fillStyle = PAL.sub; ctx.fillText('쉬엄쉬엄 오락실 swioarcade.com', 1040, 1312);
    ctx.font = '500 20px ' + font; ctx.fillStyle = '#8fa1bd'; ctx.fillText('since 2026.11.13.', 1040, 1278);
    ctx.restore();
  }

  G.SwioTreeArt = {
    PAL: PAL, FONT: FONT, KINDS: KINDS, NAMES: NAMES, PATTERNS: PATTERNS, POSES: POSES, CARD: CARD,
    treeShape: treeShape, drawTree: drawTree, drawTreeLights: drawTreeLights, drawStar: drawStar,
    drawOrnament: drawOrnament, drawSock: drawSock, sockBox: sockBox, drawWishTag: drawWishTag, drawSwio: drawSwio,
    drawGift: drawGift, drawSky: drawSky, drawSnow: drawSnow, drawCard: drawCard, wrapText: wrapText, headerFor: headerFor
  };
})(typeof window !== 'undefined' ? window : this);
