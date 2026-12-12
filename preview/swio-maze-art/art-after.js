/* 쉬오 미로 — 그리기 참고 코드 (art-ui.md 부록)
 * 배포 안 됨, 게임이 불러오지 않음. 함수 구조와 수치를 게임 안으로 옮긴다.
 * 이 코드로 art-ui.md의 핵심 장면 PNG를 Chromium에서 렌더해 확인했다.
 * 좌표: CSS px, Canvas 2D. 함수는 (ctx, L(layout), P(palette), ...) 형태.
 */
(function (G) {
  'use strict';
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var TAU = Math.PI * 2;

  /* ---------- 팔레트 (art-ui.md 색 토큰 표와 같음) ---------- */
  var PAL = {
    light: {
      board: '#eaf6fd', boardDot: 'rgba(63,155,214,.22)', frame: '#ffffff',
      ink: '#22263a', shadow: '#22263a', paper: '#ffffff',
      wall: ['#d3f2e5', '#fff0c4', '#ffe2d9', '#e9e2f6', '#ffe0ea'],   // 스티커 블록 5색(섬마다 돌아가며)
      wallTone: 'rgba(34,38,58,.07)',
      body: '#fffaf0', bodyShade: '#f1e6cf', coral: '#f2795e', mint: '#67cba8', blush: '#f6a08c', hi: '#ffffff',
      floorShadow: 'rgba(34,38,58,.16)',
      star: '#f7c548', starEdge: '#22263a',          // 먹이 (design.md 확정 전 가칭: 반짝 별 조각)
      power: '#67cba8',
      warn: '#d64b2a', gold: '#f7c548', ok: '#2f7d47', muted: '#4d5468',
      dim: 'rgba(234,246,253,.72)', nextArrow: 'rgba(34,38,58,.55)'
    },
    dark: {   // 사이트 다크 모드와 같은 원칙: 페이지는 밤하늘, 놀이판(종이 스티커)은 밝은 종이색 그대로 + 살짝 어둡게
      board: '#c5d6e5', boardDot: 'rgba(40,90,140,.20)', frame: '#e8e2d5',
      ink: '#22263a', shadow: 'rgba(0,0,0,.55)', paper: '#f3efe6',
      wall: ['#bcdccd', '#e9d8a8', '#ebc8bd', '#d2cae0', '#e8c7d1'],
      wallTone: 'rgba(34,38,58,.08)',
      body: '#fffaf0', bodyShade: '#f1e6cf', coral: '#f2795e', mint: '#67cba8', blush: '#f6a08c', hi: '#ffffff',
      floorShadow: 'rgba(34,38,58,.20)',
      star: '#f7c548', starEdge: '#22263a',
      power: '#67cba8',
      warn: '#d64b2a', gold: '#f7c548', ok: '#2f7d47', muted: '#4a5064',
      dim: 'rgba(18,32,56,.55)', nextArrow: 'rgba(34,38,58,.55)'
    }
  };

  /* ---------- layout ----------
   * SW×SH = 무대(상단 바 아래 전체). cols×rows = 미로 칸 수(design.md).
   * 미로는 칸 크기 C(정수 px)로 꽉 차게, 남는 쪽(세로면 아래, 가로면 양옆)이 '밀기 판'. */
  function layout(SW, SH, cols, rows) {
    var land = SW > SH * 1.05;
    var padMin = land ? 0 : 0;
    // 세로: 미로 아래 밀기 판 최소 높이(손가락 자리). 미로가 우선이되 판이 너무 작으면 미로를 줄인다.
    var padNeed = land ? Math.min(150, SW * 0.14) : Math.min(170, SH * 0.17);
    var C;
    if (land) C = Math.floor(Math.min(SH / rows, (SW - 2 * padNeed) / cols));
    else C = Math.floor(Math.min(SW / cols, (SH - padNeed) / rows));
    C = Math.max(14, C);
    var mw = C * cols, mh = C * rows;
    var mx = Math.round((SW - mw) / 2), my = land ? Math.round((SH - mh) / 2) : 0;
    var pads;
    if (land) pads = [{ x: 0, y: 0, w: mx - 8, h: SH }, { x: mx + mw + 8, y: 0, w: SW - mx - mw - 8, h: SH }];
    else pads = [{ x: 0, y: mh + 8, w: SW, h: SH - mh - 8 }];
    return { land: land, SW: SW, SH: SH, cols: cols, rows: rows, C: C, mx: mx, my: my, mw: mw, mh: mh, pads: pads,
      lw: clamp(C * 0.09, 1.6, 3), sh: clamp(C * 0.12, 2, 5) };
  }
  function cx(L, c) { return L.mx + (c + 0.5) * L.C; }
  function cy(L, r) { return L.my + (r + 0.5) * L.C; }

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }

  /* ---------- 바닥 = 하늘색 점 무늬 종이 판 ---------- */
  function drawBoard(ctx, L, P) {
    ctx.fillStyle = P.board; rr(ctx, L.mx, L.my, L.mw, L.mh, L.C * 0.5); ctx.fill();
    ctx.save(); rr(ctx, L.mx, L.my, L.mw, L.mh, L.C * 0.5); ctx.clip();
    ctx.fillStyle = P.boardDot;
    var g = L.C / 2;
    for (var y = L.my + g / 2; y < L.my + L.mh; y += g)
      for (var x = L.mx + g / 2; x < L.mx + L.mw; x += g) { ctx.beginPath(); ctx.arc(x, y, Math.max(1, L.C * 0.045), 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- 벽 = 먹선 스티커 블록 ----------
   * grid[r][c] === '#'. 붙어 있는 벽 칸을 '섬'으로 묶어 섬마다 한 색. 바깥 테두리 섬 = 흰 종이(frame).
   * 3겹: ① 딱딱한 그림자(오른쪽 아래 sh px) ② 먹선(ink, 인셋 i − lw) ③ 면(인셋 i). */
  function islands(grid) {
    var R = grid.length, Cn = grid[0].length, id = [], n = 0, border = {};
    for (var r = 0; r < R; r++) { id.push([]); for (var c = 0; c < Cn; c++) id[r].push(-1); }
    for (r = 0; r < R; r++) for (c = 0; c < Cn; c++) {
      if (grid[r][c] !== '#' || id[r][c] >= 0) continue;
      var st = [[r, c]]; id[r][c] = n;
      while (st.length) {
        var p = st.pop();
        if (p[0] === 0 || p[1] === 0 || p[0] === R - 1 || p[1] === Cn - 1) border[n] = true;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var a = p[0] + d[0], b = p[1] + d[1];
          if (a >= 0 && b >= 0 && a < R && b < Cn && grid[a][b] === '#' && id[a][b] < 0) { id[a][b] = n; st.push([a, b]); }
        });
      }
      n++;
    }
    return { id: id, n: n, border: border };
  }
  function wallShape(ctx, L, grid, ids, which, inset) {
    var C = L.C, R = grid.length, Cn = grid[0].length, i = inset, rad = Math.max(2, C * 0.28 - (C * 0.14 - i));
    ctx.beginPath();
    for (var r = 0; r < R; r++) for (var c = 0; c < Cn; c++) {
      if (grid[r][c] !== '#' || (which != null && ids.id[r][c] !== which)) continue;
      var x = L.mx + c * C, y = L.my + r * C;
      if (ctx.roundRect) ctx.roundRect(x + i, y + i, C - 2 * i, C - 2 * i, rad); else ctx.rect(x + i, y + i, C - 2 * i, C - 2 * i);
      if (c + 1 < Cn && grid[r][c + 1] === '#') ctx.rect(x + C / 2, y + i, C, C - 2 * i);
      if (r + 1 < R && grid[r + 1][c] === '#') ctx.rect(x + i, y + C / 2, C - 2 * i, C);
      if (c + 1 < Cn && r + 1 < R && grid[r][c + 1] === '#' && grid[r + 1][c] === '#' && grid[r + 1][c + 1] === '#') ctx.rect(x + C / 2, y + C / 2, C, C);
    }
  }
  function drawWalls(ctx, L, P, grid, ids) {
    var C = L.C, inset = C * 0.14, lw = L.lw, sh = L.sh;
    ctx.save();
    // ① 그림자
    ctx.save(); ctx.translate(sh, sh); ctx.fillStyle = P.shadow; wallShape(ctx, L, grid, ids, null, inset - lw); ctx.fill('nonzero'); ctx.restore();
    // ② 먹선
    ctx.fillStyle = P.ink; wallShape(ctx, L, grid, ids, null, inset - lw); ctx.fill('nonzero');
    // ③ 면 (섬마다 색)
    var k = 0;
    for (var s = 0; s < ids.n; s++) {
      ctx.fillStyle = ids.border[s] ? P.frame : P.wall[(k++) % P.wall.length];
      wallShape(ctx, L, grid, ids, s, inset); ctx.fill('nonzero');
    }
    // 스티커 윗면 하이라이트(왼쪽 위 짧은 흰 선) — 섬마다 첫 칸에만
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1.5, C * 0.07); ctx.lineCap = 'round';
    var seen = {};
    for (var r = 0; r < grid.length; r++) for (var c = 0; c < grid[0].length; c++) {
      var q = ids.id[r][c]; if (q < 0 || seen[q] || ids.border[q]) continue; seen[q] = 1;
      var x = L.mx + c * C + inset + C * 0.14, y = L.my + r * C + inset + C * 0.16;
      ctx.beginPath(); ctx.moveTo(x, y + C * 0.16); ctx.quadraticCurveTo(x, y, x + C * 0.16, y); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 쉬오 (사이트 마스코트, 루트 index.html <symbol id="m-wave"> 도형 그대로) ----------
   * 3/4 정면 스티커 그림을 그대로 쓴다(위에서 본 원으로 그리지 않음 — 팩맨 연상 차단 + 캐릭터 정체성).
   * o: {x, y(칸 중심), C, dir:'L'|'R'|'U'|'D', t(ms), moving, state:'normal'|'eat'|'power'|'powerEnd'|'caught'|'win', scale} */
  var SW_BODY = new Path2D('M14 84 C14 48 36 26 60 26 C84 26 106 48 106 84 C106 102 88 108 60 108 C32 108 14 102 14 84 Z');
  var SW_SHADE = new Path2D('M22 92 C30 102 46 104 60 104 C74 104 90 102 98 92 C92 100 76 102 60 102 C44 102 28 100 22 92 Z');
  function drawSwio(ctx, P, o) {
    var C = o.C, t = o.t || 0, dir = o.dir || 'D', st = o.state || 'normal';
    var size = C * 1.30;                         // 스프라이트 폭 ≈ 칸의 1.3배 (벽 위로 살짝 넘침 = 스티커가 판 위에 붙은 느낌)
    var k = size / 120;
    var walk = o.moving ? Math.sin(t / 70) : 0;
    ctx.save();
    // 바닥 그림자 (칸 중심 아래)
    ctx.fillStyle = P.floorShadow; ell(ctx, o.x, o.y + C * 0.40, C * 0.42, C * 0.12); ctx.fill();
    var hop = o.moving ? Math.abs(walk) * C * 0.06 : 0;
    ctx.translate(o.x, o.y + C * 0.44 - hop);   // 발바닥 기준점
    var lean = dir === 'L' ? -0.12 : dir === 'R' ? 0.12 : 0;
    if (!o.moving) lean *= 0.4;
    ctx.rotate(lean);
    var sx = 1, sy = 1;
    if (st === 'eat') { sx = 1.08; sy = 0.93; }
    if (st === 'caught') { sx = 0.9; sy = 1.14; }
    if (st === 'win') { sy = 1.06; }
    if (o.scale) { sx *= o.scale; sy *= o.scale; }
    ctx.scale(k * sx, k * sy);
    ctx.translate(-60, -108);                    // 심볼 좌표: 발바닥 (60,108)
    var lw = Math.max(5, 1.6 / k);               // 먹선: 작은 칸에서도 1.6px 이상
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = P.ink;
    // 발 2개 (걸을 때 번갈아 들림)
    ctx.fillStyle = P.body; ctx.lineWidth = lw * 0.9;
    [[42, 106, walk], [78, 106, -walk]].forEach(function (f) { ell(ctx, f[0], f[1] - Math.max(0, f[2]) * 6, 10, 6); ctx.fill(); ctx.stroke(); });
    // 더듬이 (이동 반대쪽으로 끌림)
    var ax = dir === 'L' ? 10 : dir === 'R' ? -10 : 2, ay = 0;
    if (dir === 'U') ay = 2;
    var bob = Math.sin(t / 160) * 2;
    ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(60, 30); ctx.lineTo(62 + ax, 12 + ay + bob); ctx.stroke();
    ctx.fillStyle = P.coral; ctx.lineWidth = lw * 0.9;
    ctx.beginPath(); ctx.arc(63 + ax, 9 + ay + bob, 10, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.hi; ctx.globalAlpha = .85; ell(ctx, 59.5 + ax, 5.5 + ay + bob, 3.2, 2.2, -0.5); ctx.fill(); ctx.globalAlpha = 1;
    // 몸
    ctx.fillStyle = P.body; ctx.lineWidth = lw; ctx.fill(SW_BODY); ctx.fillStyle = P.bodyShade; ctx.fill(SW_SHADE); ctx.stroke(SW_BODY);
    // 몸 하이라이트
    if (dir !== 'U') { ctx.fillStyle = P.hi; ell(ctx, 36, 46, 8, 4.5, -0.61); ctx.fill(); }
    // 얼굴 (위로 갈 때는 뒷모습: 얼굴 없음)
    ctx.save(); ctx.clip(SW_BODY);   // 얼굴·볼이 몸 밖으로 삐져나오지 않게
    if (dir !== 'U') {
      var fx = dir === 'L' ? -7 : dir === 'R' ? 7 : 0;
      ctx.fillStyle = P.blush; ctx.globalAlpha = .8;
      ell(ctx, 31 + fx, 81, 7.5, 4.2); ctx.fill(); ell(ctx, 89 + fx, 81, 7.5, 4.2); ctx.fill(); ctx.globalAlpha = 1;
      if (st === 'caught') {        // 놀람: 흰자 큰 눈 + 작은 '오' 입
        ctx.fillStyle = '#fff'; ctx.lineWidth = 3.5;
        [45, 75].forEach(function (ex) { ctx.beginPath(); ctx.arc(ex + fx, 66, 9, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(ex + fx, 67, 3.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; });
        ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(60 + fx, 86, 4.5, 0, TAU); ctx.stroke();
      } else if (st === 'win' || st === 'eat') {   // 웃는 눈 (m-face)
        ctx.lineWidth = 5;
        [[36, 52], [68, 84]].forEach(function (e) { ctx.beginPath(); ctx.moveTo(e[0] + fx, 70); ctx.quadraticCurveTo((e[0] + e[1]) / 2 + fx, 60, e[1] + fx, 70); ctx.stroke(); });
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(53 + fx, 80); ctx.quadraticCurveTo(60 + fx, 87, 67 + fx, 80); ctx.stroke();
      } else if (st === 'power' || st === 'powerEnd') {   // 신난 눈 (m-hype > <)
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(37 + fx, 61); ctx.lineTo(49 + fx, 67.5); ctx.lineTo(37 + fx, 74);
        ctx.moveTo(83 + fx, 61); ctx.lineTo(71 + fx, 67.5); ctx.lineTo(83 + fx, 74); ctx.stroke();
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(53 + fx, 80); ctx.quadraticCurveTo(60 + fx, 88, 67 + fx, 80); ctx.stroke();
      } else {                       // 기본 눈 (m-wave: 하이라이트 있는 점 눈) — 입은 작은 미소 한 줄(벌어진 입 없음)
        ctx.fillStyle = P.ink;
        [45, 75].forEach(function (ex) { ctx.beginPath(); ctx.arc(ex + fx, 68, 6.5, 0, TAU); ctx.fill(); });
        ctx.fillStyle = '#fff';
        [47, 77].forEach(function (ex) { ctx.beginPath(); ctx.arc(ex + fx, 65.6, 2.2, 0, TAU); ctx.fill(); });
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(53 + fx, 79); ctx.quadraticCurveTo(60 + fx, 86, 67 + fx, 79); ctx.stroke();
      }
    } else {
      // 뒷모습: 등 한가운데 작은 하이라이트 + 꼬리 같은 둥근 점(뒤임을 알림)
      // 뒷모습: 가운데 타원 없이, 하이라이트를 반대편(오른쪽 위)으로 옮겨 '뒤통수'임을 알림
      ctx.fillStyle = P.hi; ell(ctx, 84, 46, 8, 4.5, 0.61); ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = P.ink; ctx.stroke(SW_BODY);   // 클립 경계 위로 먹선 다시
    // 역전 (얼굴 뒤에 그려 입·볼을 가리지 않음)(파워) = 민트 띠(목도리)를 두름. 끝날 때가 가까우면 띠 점선이 줄어듦
    if (st === 'power' || st === 'powerEnd') {
      ctx.fillStyle = P.mint; ctx.lineWidth = lw * 0.9;
      rr(ctx, 17, 90, 86, 18, 9); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.setLineDash([5, 5]); ctx.globalAlpha = .9;
      ctx.beginPath(); ctx.moveTo(25, 99); ctx.lineTo(95, 99); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      // 띠 끝자락이 이동 반대쪽으로 휘날림
      var tail = dir === 'L' ? 1 : dir === 'R' ? -1 : 0;
      if (tail) {
        ctx.fillStyle = P.mint; ctx.strokeStyle = P.ink; ctx.lineWidth = lw * 0.8;
        var bx = tail > 0 ? 100 : 20, flap = Math.sin(t / 90) * 4;
        ctx.beginPath(); ctx.moveTo(bx, 92); ctx.lineTo(bx + tail * 20, 88 + flap); ctx.lineTo(bx + tail * 18, 100 + flap); ctx.lineTo(bx, 104); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.strokeStyle = P.ink;
    }
    ctx.restore();
  }

  /* ---------- 다음 방향 화살표 (미리 넣은 방향) ---------- */
  function drawNextArrow(ctx, L, P, x, y, dir, t) {
    var C = L.C, d = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }[dir]; if (!d) return;
    var px = x + d[0] * C * 0.95, py = y + d[1] * C * 0.95, s = C * 0.22;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(d[1], d[0]));
    ctx.fillStyle = P.nextArrow; ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, -s * 0.8); ctx.lineTo(-s * 0.6, s * 0.8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }


  /* ---------- 먹이 = 별 조각 (4갈래 반짝 별) — 둥근 점 아님 ---------- */
  function drawFood(ctx, L, P, x, y, seed) {
    var r = clamp(L.C * 0.20, 3.8, 8), rot = ((seed * 37) % 8) * 0.1;   // 칸마다 살짝 다른 기울기(고정)
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, rr2 = i % 2 ? r * 0.36 : r; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
    ctx.closePath(); ctx.fillStyle = P.star; ctx.fill();
    ctx.strokeStyle = P.starEdge; ctx.lineWidth = Math.max(1, r * 0.17); ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  /* ---------- 역전 아이템 = 해님 사탕 (해 + 막대 없는 둥근 사탕, 햇살 8개) ----------
   * 깜빡이지 않는다: 1200ms 주기로 1 ↔ 1.10 숨쉬기 + 햇살 천천히 회전(8s/바퀴). */
  function drawPower(ctx, L, P, x, y, t, still) {
    var r = clamp(L.C * 0.24, 5, 12), s = still ? 1 : 1 + 0.05 * (1 + Math.sin(t / 1200 * TAU));
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = P.floorShadow; ell(ctx, r * 0.25, r * 0.35, r * 1.1, r * 1.1); ctx.fill();
    ctx.rotate(still ? 0 : t / 8000 * TAU);
    ctx.strokeStyle = P.ink; ctx.lineWidth = Math.max(1.6, r * 0.22); ctx.lineCap = 'round';
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); ctx.lineTo(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6); ctx.stroke(); }
    ctx.fillStyle = P.gold; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.coral; ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, TAU); ctx.fill();   // 사탕 가운데 소용돌이 점
    ctx.fillStyle = '#fff'; ctx.globalAlpha = .85; ell(ctx, -r * 0.4, -r * 0.42, r * 0.28, r * 0.16, -0.6); ctx.fill();
    ctx.restore();
  }

  /* ---------- 추격자 = 꼬마 먹구름 4종 (모양 + 색 + 표식으로 구분) ----------
   * kind: 0 뭉게(둥근 세 봉우리, 회청) / 1 길쭉(가로로 긴 소시지, 라벤더) / 2 뾰족(아래가 톱니 + 번개 꼬리, 청록 회색) / 3 납작(낮고 넓은 안개, 모래 회색)
   * state: 'chase' | 'scared'(역전 중, frac = 남은 비율 1→0) | 'puff'(잡혀서 둥지로 돌아가는 작은 조각) | 'spawn'
   * 모든 구름 바닥은 평평하거나 톱니 — 아래가 물결치는 '치마' 모양은 금지. */
  var CK = [
    { name: '뭉게', col: '#8d9bb8' },
    { name: '길쭉', col: '#a88fcf' },
    { name: '뾰족', col: '#6f9a9c' },
    { name: '납작', col: '#a6a093' }
  ];
  /* 모든 구름: 가로 ≥ 세로 × 1.6, 울퉁불퉁한 쪽은 '위', 바닥은 반듯한 먹선(치마·톱니 밑단 금지).
   * 봉우리 목록 [중심x, 중심y, 반지름] (R 단위) + 바닥 y + 좌우 끝 x. */
  var CLOUD = [
    { b: 0.42, w: 1.10, bumps: [[-0.62, 0.05, 0.40], [-0.12, -0.22, 0.52], [0.48, -0.02, 0.44]] },                     // 뭉게: 봉우리 3
    { b: 0.34, w: 1.28, bumps: [[-0.85, 0.06, 0.30], [-0.35, -0.12, 0.42], [0.20, -0.18, 0.44], [0.75, 0.0, 0.34]] },  // 길쭉이: 낮고 김
    null,                                                                                                              // 뾰족이: 아래 별도(뾰족 봉우리)
    { b: 0.30, w: 1.24, bumps: [[-0.82, 0.10, 0.24], [-0.38, 0.0, 0.30], [0.08, -0.02, 0.30], [0.52, 0.02, 0.28], [0.92, 0.12, 0.22]] } // 납작이: 봉우리 5, 아주 낮음
  ];
  // g = 바깥으로 키울 px(먹선용). 봉우리 원 + 바닥 둥근 사각형을 합친 모양(nonzero) → 속 선 없이 깔끔한 외곽.
  function cloudPath(ctx, kind, R, g) {
    g = g || 0;
    ctx.beginPath();
    if (kind === 2) {           // 뾰족이: 위가 뾰족뾰족(번개 구름 머리), 바닥은 반듯 — 이 모양은 꺾은선이라 lineWidth로 먹선
      var bY = R * 0.40, w = R * 1.12, top = [[-1.12, 0.10], [-0.86, -0.30], [-0.62, -0.08], [-0.30, -0.56], [-0.02, -0.20], [0.30, -0.60], [0.58, -0.16], [0.88, -0.34], [1.12, 0.08]];
      ctx.moveTo(-w, bY - R * 0.12);
      top.forEach(function (p) { ctx.lineTo(p[0] * R, p[1] * R); });
      ctx.lineTo(w, bY - R * 0.12); ctx.quadraticCurveTo(w, bY, w - R * 0.14, bY); ctx.lineTo(-w + R * 0.14, bY); ctx.quadraticCurveTo(-w, bY, -w, bY - R * 0.12);
      ctx.closePath(); return;
    }
    var k = CLOUD[kind], by = k.b * R, top = by - R * 0.42;
    k.bumps.forEach(function (q) { ctx.moveTo(q[0] * R + q[2] * R + g, q[1] * R); ctx.arc(q[0] * R, q[1] * R, q[2] * R + g, 0, TAU); });
    var x0 = -k.w * R - g, y0 = top - g, ww = 2 * k.w * R + 2 * g, hh = by - top + 2 * g, rad = R * 0.22 + g;
    if (ctx.roundRect) { ctx.moveTo(x0 + rad, y0); ctx.roundRect(x0, y0, ww, hh, rad); } else ctx.rect(x0, y0, ww, hh);
  }
  // 몸 그리기: 먹선(키운 모양) → 색(제 크기)
  function cloudBody(ctx, kind, R, lw, fill, ink) {
    if (kind === 2) { cloudPath(ctx, 2, R); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke(); return; }
    cloudPath(ctx, kind, R, lw / 2); ctx.fillStyle = ink; ctx.fill('nonzero');
    cloudPath(ctx, kind, R, -lw / 2); ctx.fillStyle = fill; ctx.fill('nonzero');
  }
  // o: {x, y, C, kind, dir, t, state, frac(0..1 남은 역전), dark}
  function drawChaser(ctx, P, o) {
    var C = o.C, t = o.t || 0, k = CK[o.kind], st = o.state || 'chase';
    var R = C * (st === 'puff' ? 0.26 : [0.60, 0.54, 0.58, 0.56][o.kind]);   // 납작해진 만큼 키워 쉬오와 비슷한 존재감
    var col = k.col;   // 놀이판이 다크에서도 종이색이라 라이트·다크 같은 색
    var d = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }[o.dir || 'D'];
    var float = Math.sin(t / 300 + o.kind) * C * 0.05;
    ctx.save();
    // 떠 있음 = 바닥 그림자가 몸과 떨어져 있음
    ctx.fillStyle = P.floorShadow; ell(ctx, o.x, o.y + C * 0.40, R * 0.75, C * 0.09); ctx.fill();
    ctx.translate(o.x, o.y - C * 0.08 + float);
    ctx.rotate(d[0] * 0.10);   // 방향 = 몸 기울기(앞으로 쏠림)
    if (st === 'scared') { var w = Math.sin(t / 45) * C * 0.03; ctx.translate(w, 0); }
    var lw = Math.max(1.6, C * 0.075);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    cloudPath(ctx, o.kind, R);
    if (st === 'scared') {
      // 하얗게 질림 + 원래 색이 바닥부터 다시 차오름(= 남은 역전 시간). 다 차면 다시 쫓아옴.
      ctx.fillStyle = P.paper; ctx.fill();
      ctx.save(); ctx.clip();
      var fill = 1 - (o.frac == null ? 1 : o.frac);
      ctx.fillStyle = col; ctx.fillRect(-R * 1.3, R * 0.7 - R * 1.5 * fill, R * 2.6, R * 1.5 * fill + 2);
      ctx.restore();
      cloudPath(ctx, o.kind, R);
      ctx.setLineDash([lw * 2.2, lw * 1.6]); ctx.strokeStyle = P.ink; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]);
    } else {
      cloudBody(ctx, o.kind, R, lw, col, P.ink);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ell(ctx, -R * 0.35, -R * 0.12, R * 0.18, R * 0.09, -0.5); ctx.fill();
    }
    // 종류 표식 (색 외 구분 2): 뭉게 = 빗방울 1개 / 길쭉 = 꼬리 바람줄 2개 / 뾰족 = 번개 꼬리 / 납작 = 안개 줄 2개
    if (st !== 'puff') {
      ctx.strokeStyle = P.ink; ctx.lineWidth = lw * 0.8;
      if (o.kind === 0) { ctx.fillStyle = '#7fc4ec'; ctx.beginPath(); ctx.moveTo(R * 0.2, R * 0.5); ctx.quadraticCurveTo(R * 0.4, R * 0.8, R * 0.2, R * 0.88); ctx.quadraticCurveTo(R * 0.0, R * 0.8, R * 0.2, R * 0.5); ctx.fill(); ctx.stroke(); }
      if (o.kind === 1) { ctx.beginPath(); ctx.moveTo(-R * 1.4, -R * 0.05); ctx.lineTo(-R * 1.7, -R * 0.05); ctx.moveTo(-R * 1.4, R * 0.2); ctx.lineTo(-R * 1.8, R * 0.2); ctx.stroke(); }
      if (o.kind === 2) { ctx.fillStyle = P.gold; ctx.beginPath(); ctx.moveTo(R * 0.08, R * 0.40); ctx.lineTo(-R * 0.14, R * 0.72); ctx.lineTo(R * 0.03, R * 0.70); ctx.lineTo(-R * 0.08, R * 0.98); ctx.lineTo(R * 0.24, R * 0.62); ctx.lineTo(R * 0.08, R * 0.64); ctx.closePath(); ctx.fill(); ctx.lineWidth = lw * 0.6; ctx.stroke(); }
      if (o.kind === 3) { ctx.beginPath(); ctx.moveTo(-R * 0.8, R * 0.56); ctx.lineTo(R * 0.1, R * 0.56); ctx.moveTo(-R * 0.3, R * 0.74); ctx.lineTo(R * 0.7, R * 0.74); ctx.stroke(); }
    }
    // 얼굴: 눈이 진행 방향을 봄
    var ex = 0, ey = R * 0.10, es = R * 0.24;   // 눈은 가운데 고정(눈동자로 방향을 보이지 않음)
    if (o.kind === 3) { ey = R * 0.04; es = R * 0.2; }   // 납작이: 몸이 낮아 얼굴을 조금 작게
    ctx.fillStyle = P.ink; ctx.strokeStyle = P.ink;
    if (st === 'scared') {           // >< 눈 + 물결 입 대신 작은 '흐' 세모 입 + 땀
      ctx.lineWidth = lw * 0.8;
      [-1, 1].forEach(function (s) { var x = ex + s * es; ctx.beginPath(); ctx.moveTo(x - s * es * 0.35, ey - es * 0.3); ctx.lineTo(x + s * es * 0.15, ey); ctx.lineTo(x - s * es * 0.35, ey + es * 0.3); ctx.stroke(); });
      ctx.beginPath(); ctx.arc(ex, ey + es * 0.9, es * 0.22, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#7fc4ec'; ctx.beginPath(); ctx.moveTo(R * 0.75, -R * 0.3); ctx.quadraticCurveTo(R * 0.9, -R * 0.08, R * 0.75, -R * 0.02); ctx.quadraticCurveTo(R * 0.6, -R * 0.08, R * 0.75, -R * 0.3); ctx.fill(); ctx.lineWidth = lw * 0.6; ctx.stroke();
    } else if (st === 'puff') {      // 작게 쪼그라든 조각: 빙글 눈
      ctx.lineWidth = Math.max(1.2, lw * 0.6);
      [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(s * R * 0.32, R * 0.05, R * 0.16, 0, Math.PI * 1.5); ctx.stroke(); });
    } else {                         // 심술 눈: 점 눈 + 안쪽으로 내려간 눈썹 + 삐죽 입
      [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(ex + s * es, ey, es * 0.32, 0, TAU); ctx.fill(); });
      ctx.lineWidth = lw * 0.75;
      [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.moveTo(ex + s * es * 1.45, ey - es * 0.75); ctx.lineTo(ex + s * es * 0.45, ey - es * 0.45); ctx.stroke(); });
      ctx.beginPath(); ctx.moveTo(ex - es * 0.35, ey + es * 0.85); ctx.quadraticCurveTo(ex, ey + es * 0.6, ex + es * 0.35, ey + es * 0.85); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 밀기 판 (미로 밖 빈 자리) : 방향 원 ---------- */
  // last: 마지막 입력 방향(강조), hint: 첫 판 손가락 힌트 진행(0..1, 없으면 null)
  function drawPad(ctx, L, P, pad, last, t) {
    if (pad.w < 96 || pad.h < 96) return null;
    var r = Math.min(pad.w, pad.h) * 0.42, R2 = clamp(r, 60, 110), x = pad.x + pad.w / 2, y = pad.y + pad.h / 2;
    ctx.save();
    ctx.fillStyle = P.paper; ctx.strokeStyle = P.ink; ctx.lineWidth = 3;
    ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(x, y, R2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = P.wallTone;
    [[1, 1], [1, -1]].forEach(function (d) { ctx.beginPath(); ctx.moveTo(x - d[0] * R2 * 0.7, y - d[1] * R2 * 0.7); ctx.lineTo(x + d[0] * R2 * 0.7, y + d[1] * R2 * 0.7); ctx.stroke(); });
    ['U', 'R', 'D', 'L'].forEach(function (dir, i) {
      var a = -Math.PI / 2 + i * Math.PI / 2, ax = x + Math.cos(a) * R2 * 0.62, ay = y + Math.sin(a) * R2 * 0.62, s = R2 * 0.2;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
      ctx.fillStyle = dir === last ? P.coral : P.paper; ctx.strokeStyle = P.ink; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, -s * 0.85); ctx.lineTo(-s * 0.6, s * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
    ctx.restore();
    return { x: x, y: y, r: R2 };
  }

  /* ---------- 손가락 (첫 판 힌트, bap-ttanjit와 같은 계열) ---------- */
  function drawFinger(ctx, x, y, s, press) {
    ctx.save(); ctx.translate(x, y + (press ? 0 : -6)); ctx.rotate(-0.35);
    ctx.fillStyle = '#fbe3c8'; ctx.strokeStyle = '#6e5530'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.14, 0); ctx.quadraticCurveTo(-s * 0.14, -s * 0.12, 0, -s * 0.12); ctx.quadraticCurveTo(s * 0.14, -s * 0.12, s * 0.14, 0);
    ctx.lineTo(s * 0.14, s * 0.5); ctx.quadraticCurveTo(s * 0.4, s * 0.45, s * 0.42, s * 0.62); ctx.lineTo(s * 0.36, s * 1.0); ctx.lineTo(-s * 0.3, s * 1.0); ctx.lineTo(-s * 0.36, s * 0.55); ctx.lineTo(-s * 0.14, s * 0.48); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  G.SwioArt = { PAL: PAL, layout: layout, cx: cx, cy: cy, islands: islands, drawBoard: drawBoard, drawWalls: drawWalls,
    drawSwio: drawSwio, drawNextArrow: drawNextArrow, drawFood: drawFood, drawPower: drawPower, drawChaser: drawChaser, CK: CK, drawPad: drawPad, drawFinger: drawFinger, rr: rr, ell: ell, clamp: clamp };
})(window);
