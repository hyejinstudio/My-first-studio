/* 밥알이의 딴짓 밥상 — 그리기 참고 코드 (art-ui.md 부록)
 * 배포 안 됨, 게임이 불러오지 않음. 함수 구조와 수치를 게임 안으로 옮긴다.
 * 이 코드로 art-ui.md의 핵심 장면 PNG를 Chromium에서 렌더해 확인했다.
 * 좌표: CSS px, Canvas 2D. 모든 함수는 (ctx, L(layout), P(palette), ...) 형태.
 */
(function (G) {
  'use strict';
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  var PAL = {
    light: {
      wallTop: '#f6dcc2', wallBot: '#f4e6d4', tile: '#dfe7de', tileLine: '#c4cfc3',
      counter: '#ece3d4', counterEdge: '#7a6656', cabinet: '#a3b6a9', cabinetEdge: '#5f7568', knob: '#5f7568',
      steel: '#c5ced5', steelEdge: '#58636e', basin: '#97a4ae',
      water: '#5fb2e2', waterCore: '#e2f5fd', waterEdge: '#2f7fb4', waterGhost: '#6f7a87',
      floor: '#dcb98f', floorAlt: '#d4ae83', seam: '#bb9168', stepSeam: '#8a6340', nail: '#7b5a3c', kitchenFloor: '#e3d3bd', kitchenSeam: '#cdb99e',
      sky1: '#eea27a', sky2: '#f9dcb6', frame: '#8a6a52', mat: '#b8c6d4', matEdge: '#7b8ca1',
      hair: '#3a2e2c', skin: '#efc4a2', blouse: '#7a988b', blouseEdge: '#3d564b', apron: '#f3eadb', apronEdge: '#8a7560',
      string: '#c8735a', pants: '#4a4e62', line: '#3a2f2a',
      body: '#fdf8ec', edge: '#4e4036', nori: '#2e3a56', blush: '#f0a088', eye: '#2a221e',
      table: '#b5835a', tableTop: '#c99668', tableEdge: '#6e4a2e', cushion: '#c86f58', cushionEdge: '#7f3f2f',
      bowl: '#eef2f5', bowlRim: '#5b7ea8', rice: '#fffcf3', riceEdge: '#cfc6b4', steam: 'rgba(255,255,255,.75)',
      book: '#4f8a8b', bookPage: '#fbf7ee', plane: '#ffffff', planeEdge: '#58636e', spoon: '#a9b2bb',
      foot: 'rgba(122,88,56,.55)', ghost: '#3f7a4f',
      warn: '#c0392b', warnTint: 'rgba(192,57,43,.13)', gold: '#f2b134', ok: '#3f7a4f',
      ink: '#1f2430', muted: '#6b7280', panel: '#ffffff', well: '#fbfaf7', grid: '#e7e2d8', lamp: '#ffe2a6', lampShade: '#d98f5c',
      dim: 'rgba(251,250,247,.62)', sweat: '#6fb9e3'
    },
    dark: {
      wallTop: '#2e2622', wallBot: '#3a2f29', tile: '#2c3533', tileLine: '#3d4946',
      counter: '#4b4239', counterEdge: '#cdbba7', cabinet: '#35463d', cabinetEdge: '#a3bdad', knob: '#a3bdad',
      steel: '#7f8a93', steelEdge: '#d6dde3', basin: '#56616b',
      water: '#6cc2f2', waterCore: '#e6f7ff', waterEdge: '#bfe6fb', waterGhost: '#a3afbb',
      floor: '#4d3a29', floorAlt: '#463424', seam: '#5f4834', stepSeam: '#a07b55', nail: '#b8946c', kitchenFloor: '#3d342c', kitchenSeam: '#4d4238',
      sky1: '#1f2747', sky2: '#463a66', frame: '#b8977b', mat: '#3d4a5c', matEdge: '#9fb0c6',
      hair: '#1f1918', skin: '#e3b896', blouse: '#6e8d80', blouseEdge: '#cfe2d8', apron: '#dacfbd', apronEdge: '#f2e6d2',
      string: '#df8f74', pants: '#3a3e52', line: '#eadccf',
      body: '#f7efdd', edge: '#d3c2ad', nori: '#34426c', blush: '#ef9a82', eye: '#231c18',
      table: '#7a5536', tableTop: '#906744', tableEdge: '#dcb790', cushion: '#a65a48', cushionEdge: '#e7a38f',
      bowl: '#dbe1e6', bowlRim: '#7ea3cf', rice: '#fbf6ea', riceEdge: '#b9ae99', steam: 'rgba(255,255,255,.45)',
      book: '#5fa3a4', bookPage: '#efe8da', plane: '#f4f4f4', planeEdge: '#c9d1d9', spoon: '#c4ccd4',
      foot: 'rgba(214,176,132,.55)', ghost: '#8fd09d',
      warn: '#ff6b6b', warnTint: 'rgba(255,107,107,.13)', gold: '#ffc94d', ok: '#8fd09d',
      ink: '#eceef3', muted: '#9aa1ae', panel: '#1b1e27', well: '#161921', grid: '#262a35', lamp: '#ffd98a', lampShade: '#b8744a',
      dim: 'rgba(22,25,33,.66)', sweat: '#79c6f0'
    }
  };

  /* ---------- layout ---------- */
  function layout(SW, SH) {
    var land = SW > SH * 1.15, low = SH < 420, cards, sc;
    if (land && low) {               // 폰 가로: 카드 세로 줄(왼쪽)
      var cw = 104;
      cards = { x: 0, y: 0, w: cw, h: SH, dir: 'col' };
      sc = { x: cw + 8, y: 0, w: SW - cw - 8, h: SH };
    } else {
      var ch = land ? clamp(Math.round(SH * 0.19), 88, 132) : clamp(Math.round(SH * 0.16), 96, 150);
      cards = { x: 0, y: SH - ch, w: SW, h: ch, dir: 'row' };
      sc = { x: 0, y: 0, w: SW, h: SH - ch - 8 };
    }
    var S = clamp(land ? Math.min(sc.w * 0.075, sc.h * 0.14) : Math.min(sc.w * 0.12, sc.h * 0.13), 34, 96);
    var wallH = Math.round(sc.h * (land ? 0.58 : 0.54));
    var floorY = sc.y + wallH;
    var floorH = sc.h - wallH;
    var seatX = sc.x + sc.w * (land ? 0.50 : 0.56);
    var planeX = sc.x + sc.w * (land ? 0.12 : 0.13);
    var step = (seatX - planeX) / 3;
    var actorY = floorY + floorH * 0.50;
    var M = Math.min(land ? S * 2.9 : Math.max(S * 3.1, sc.w < 500 ? sc.w * 0.5 : 0), wallH * 0.80);   // 엄마 키 (폰 세로는 화면 폭 절반)
    var momX = Math.min(sc.x + sc.w * (land ? 0.78 : 0.76), sc.x + sc.w - M * 0.74);   // 수도 손잡이가 화면 밖으로 안 나가게
    var counterTop = floorY - M * 0.44;
    var faucetX = momX + M * 0.40;                         // 물줄기 x
    var spoutY = counterTop - M * 0.46;
    var basinY = counterTop + 2;
    return {
      land: land, low: low, SW: SW, SH: SH, cards: cards, sc: sc, S: S, wallH: wallH, floorY: floorY, floorH: floorH,
      seatX: seatX, planeX: planeX, comicX: seatX - step, step: step, actorY: actorY,
      M: M, momX: momX, counterTop: counterTop, faucetX: faucetX, spoutY: spoutY, basinY: basinY,
      streamW: clamp(S * 0.28, 12, 26),
      dishX: momX - M * 0.50, tableX: seatX + S * 0.95
    };
  }

  /* ---------- helpers ---------- */
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }

  /* ---------- 배경: 벽·창·바닥 ---------- */
  function drawRoom(ctx, L, P, t) {
    var s = L.sc;
    var g = ctx.createLinearGradient(0, s.y, 0, L.floorY);
    g.addColorStop(0, P.wallTop); g.addColorStop(1, P.wallBot);
    ctx.fillStyle = g; ctx.fillRect(s.x, s.y, s.w, L.wallH);
    // 부엌 타일 (싱크대 뒤)
    var tx0 = L.dishX - L.M * 0.42, tx1 = s.x + s.w, ty0 = L.spoutY - L.M * 0.30, ty1 = L.counterTop;
    ctx.fillStyle = P.tile; ctx.fillRect(tx0, ty0, tx1 - tx0, ty1 - ty0);
    ctx.strokeStyle = P.tileLine; ctx.lineWidth = 1;
    var tsz = clamp(L.S * 0.34, 14, 28);
    ctx.beginPath();
    for (var y = ty1; y > ty0; y -= tsz) { ctx.moveTo(tx0, y); ctx.lineTo(tx1, y); }
    for (var x = tx0; x < tx1; x += tsz) { ctx.moveTo(x, ty0); ctx.lineTo(x, ty1); }
    ctx.stroke();
    // 창문 (거실 창가 = 비행기 자리)
    var wx0 = s.x + s.w * 0.025, wx1 = L.planeX + L.step * 0.62, wy0 = s.y + L.wallH * 0.14, wy1 = L.floorY - L.wallH * 0.22;
    var sg = ctx.createLinearGradient(0, wy0, 0, wy1); sg.addColorStop(0, P.sky1); sg.addColorStop(1, P.sky2);
    ctx.fillStyle = sg; rr(ctx, wx0, wy0, wx1 - wx0, wy1 - wy0, 6); ctx.fill();
    ctx.strokeStyle = P.frame; ctx.lineWidth = 4; ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo((wx0 + wx1) / 2, wy0); ctx.lineTo((wx0 + wx1) / 2, wy1);
    ctx.moveTo(wx0, (wy0 + wy1) / 2); ctx.lineTo(wx1, (wy0 + wy1) / 2); ctx.stroke();
    ctx.fillStyle = P.frame; ctx.fillRect(wx0 - 6, wy1, wx1 - wx0 + 12, 6);   // 창턱
    // 펜던트 등 (밥상 위)
    var lx = L.tableX, ly = s.y + L.wallH * 0.30;
    ctx.strokeStyle = P.frame; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(lx, s.y); ctx.lineTo(lx, ly); ctx.stroke();
    var lr = L.S * 0.34;
    var lg = ctx.createRadialGradient(lx, ly + lr * 0.4, 2, lx, ly + lr * 0.4, lr * 3.2);
    lg.addColorStop(0, P.lamp); lg.addColorStop(1, 'rgba(255,226,166,0)');
    ctx.globalAlpha = 0.55; ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly + lr * 0.4, lr * 3.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = P.lampShade; ctx.beginPath(); ctx.moveTo(lx - lr, ly + lr * 0.5); ctx.lineTo(lx - lr * 0.35, ly); ctx.lineTo(lx + lr * 0.35, ly); ctx.lineTo(lx + lr, ly + lr * 0.5); ctx.closePath(); ctx.fill();
    // 바닥: 거실(마루) = 자리 왼쪽, 부엌(장판) = 자리 오른쪽
    var fy = L.floorY, fh = L.floorH, edgeX = L.seatX + L.step * 0.5;
    ctx.fillStyle = P.kitchenFloor; ctx.fillRect(edgeX, fy, s.x + s.w - edgeX, fh);
    ctx.strokeStyle = P.kitchenSeam; ctx.lineWidth = 1; ctx.beginPath();
    for (var ky = fy + fh * 0.33; ky < fy + fh; ky += fh * 0.33) { ctx.moveTo(edgeX, ky); ctx.lineTo(s.x + s.w, ky); }
    ctx.stroke();
    // 마루 판자: 한 걸음 = 판자 2장, 걸음 경계 = 진한 줄눈 + 못 2개
    var half = L.step / 2, x0 = s.x, i = 0;
    for (var bx = edgeX; bx > x0 - half; bx -= half, i++) {
      ctx.fillStyle = (i % 2) ? P.floorAlt : P.floor;
      ctx.fillRect(Math.max(x0, bx - half), fy, Math.min(half, bx - x0), fh);
    }
    ctx.lineWidth = 1; ctx.strokeStyle = P.seam; ctx.beginPath();
    for (bx = edgeX - half; bx > x0; bx -= L.step) { ctx.moveTo(bx, fy); ctx.lineTo(bx, fy + fh); }
    ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = P.stepSeam; ctx.beginPath();
    for (bx = edgeX; bx > x0; bx -= L.step) { ctx.moveTo(bx, fy); ctx.lineTo(bx, fy + fh); }
    ctx.stroke();
    ctx.fillStyle = P.nail;
    for (bx = edgeX - L.step; bx > x0; bx -= L.step) {
      [0.3, 0.7].forEach(function (f) { ctx.beginPath(); ctx.arc(bx, fy + fh * f, 2, 0, 7); ctx.fill(); });
    }
    // 걸레받이
    ctx.fillStyle = P.frame; ctx.globalAlpha = 0.55; ctx.fillRect(s.x, fy - 4, s.w, 4); ctx.globalAlpha = 1;
    // 거실 매트 (비행기 자리)
    var mw = L.step * 0.9, mh = Math.max(8, fh * 0.12);
    ctx.fillStyle = P.mat; ell(ctx, L.planeX, L.actorY + L.S * 0.06, mw, mh); ctx.fill();
    ctx.strokeStyle = P.matEdge; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  /* ---------- 싱크대·수도·물줄기 ---------- */
  function drawCounter(ctx, L, P) {
    var x0 = L.dishX - L.M * 0.36, x1 = L.sc.x + L.sc.w, ct = L.counterTop;
    ctx.fillStyle = P.cabinet; ctx.fillRect(x0, ct, x1 - x0, L.floorY - ct);
    ctx.strokeStyle = P.cabinetEdge; ctx.lineWidth = 2; ctx.strokeRect(x0, ct, x1 - x0 + 4, L.floorY - ct);
    var dw = (x1 - x0) / 3;
    ctx.beginPath(); for (var i = 1; i < 3; i++) { ctx.moveTo(x0 + dw * i, ct + 8); ctx.lineTo(x0 + dw * i, L.floorY); } ctx.stroke();
    ctx.fillStyle = P.counter; rr(ctx, x0 - 6, ct - 7, x1 - x0 + 12, 10, 3); ctx.fill();
    ctx.strokeStyle = P.counterEdge; ctx.lineWidth = 2; ctx.stroke();
  }

  // phase: 'on' | 'cut'(0..1 진행: 끊김 순간부터) | 'off'
  function drawFaucet(ctx, L, P, st) {
    var fx = L.faucetX, ct = L.counterTop, sy = L.spoutY, M = L.M;
    var baseX = fx + M * 0.13;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 목 (거위목)
    ctx.strokeStyle = P.steelEdge; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(baseX, ct - 4); ctx.lineTo(baseX, sy - M * 0.10); ctx.quadraticCurveTo(baseX, sy - M * 0.17, fx + M * 0.05, sy - M * 0.17); ctx.quadraticCurveTo(fx, sy - M * 0.17, fx, sy - M * 0.07); ctx.lineTo(fx, sy); ctx.stroke();
    ctx.strokeStyle = P.steel; ctx.lineWidth = 7; ctx.stroke();
    // 주둥이
    ctx.fillStyle = P.steelEdge; rr(ctx, fx - 7, sy - 2, 14, 6, 2); ctx.fill();
    // 손잡이 레버: on = 위로 45°, off = 수평 아래
    var on = st.water !== 'off' && !(st.water === 'cut');
    var hx = baseX + 2, hy = ct - M * 0.12, ang = on ? -0.85 : 0.25, len = M * 0.13;
    ctx.strokeStyle = st.water === 'on' || st.water === 'fake' ? P.steelEdge : P.warn; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ang) * len, hy + Math.sin(ang) * len); ctx.stroke();
    ctx.fillStyle = P.steelEdge; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 7); ctx.fill();
  }

  // 물줄기. st.water: 'on' | 'fake'(흐름 + 강조) | 'cut' (st.cutT ms 경과) | 'off'
  function drawStream(ctx, L, P, st, t) {
    var x = L.faucetX, y0 = L.spoutY + 3, y1 = L.basinY, w = L.streamW, h = y1 - y0;
    if (st.water === 'on' || st.water === 'fake') {
      ctx.fillStyle = P.waterEdge; rr(ctx, x - w / 2 - 1.5, y0, w + 3, h, w / 2); ctx.fill();
      ctx.fillStyle = P.water; rr(ctx, x - w / 2, y0, w, h, w / 2); ctx.fill();
      // 흐르는 하이라이트 (아래로 이동)
      ctx.save(); rr(ctx, x - w / 2, y0, w, h, w / 2); ctx.clip();
      ctx.strokeStyle = P.waterCore; ctx.lineWidth = Math.max(2, w * 0.22); ctx.lineCap = 'round';
      var seg = Math.max(18, h * 0.16), off = (t * 0.25) % (seg * 2);
      ctx.beginPath();
      for (var yy = y0 - seg * 2 + off; yy < y1; yy += seg * 2) { ctx.moveTo(x - w * 0.12, yy); ctx.lineTo(x - w * 0.12, yy + seg * 0.8); }
      ctx.stroke(); ctx.restore();
      // 물보라
      ctx.fillStyle = P.water;
      for (var i = 0; i < 4; i++) {
        var ph = ((t / 380) + i / 4) % 1, dx = (i % 2 ? 1 : -1) * (w * 0.6 + ph * w * 1.6);
        ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.arc(x + dx, y1 - 3 - Math.sin(ph * Math.PI) * w * 1.1, Math.max(2, w * 0.16), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (st.water === 'fake' && st.emph) {     // 가짜 신호 첫 1회: 흐르는 물 테 맥박
        var a = 0.5 + 0.5 * Math.sin(t / 130);
        ctx.strokeStyle = P.water; ctx.lineWidth = 3; ctx.globalAlpha = 0.35 + 0.5 * a;
        rr(ctx, x - w / 2 - 7, y0 - 4, w + 14, h + 8, w / 2 + 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      return;
    }
    if (st.water === 'off') {                          // 돌아봄 이후: 빈 자리 점선만
      ctx.save(); ctx.strokeStyle = P.waterGhost; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); rr(ctx, x - w / 2, y0, w, h, w / 2); ctx.stroke(); ctx.restore(); return;
    }
    // 끊김: 마지막 물기둥이 떨어져 내림 + 빈 자리 유령 점선 + 주둥이 고리
    var ct = st.cutT || 0;
    ctx.save();
    ctx.strokeStyle = P.waterGhost; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    rr(ctx, x - w / 2, y0, w, h, w / 2); ctx.stroke(); ctx.restore();
    if (ct < 260) {                                   // 남은 물기둥 낙하 260ms
      var k = ct / 260, top = y0 + h * k * k, bot = Math.min(y1, top + h * (1 - k));
      ctx.fillStyle = P.water; rr(ctx, x - w / 2, top, w, Math.max(2, bot - top), w / 2); ctx.fill();
    }
    // 주둥이 끝 마지막 방울 (계속 매달림)
    ctx.fillStyle = P.water; ctx.beginPath(); ctx.arc(x, y0 + 5, Math.max(3, w * 0.25), 0, 7); ctx.fill();
    // 끊김 고리: 0~600ms 두 겹 퍼짐
    if (ct < 600) {
      for (var r = 0; r < 2; r++) {
        var q = clamp((ct - r * 150) / 450, 0, 1); if (q <= 0) continue;
        ctx.strokeStyle = P.warn; ctx.lineWidth = 4 * (1 - q) + 1; ctx.globalAlpha = 1 - q;
        ctx.beginPath(); ctx.arc(x, y0 + h * 0.35, w + q * L.S * 0.9, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  // 물 끊김 배지: 주둥이 왼쪽 위에, 예고(W) 내내
  function drawCutBadge(ctx, L, P, x, y, r) {
    ctx.fillStyle = P.panel; ctx.strokeStyle = P.warn; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    dropIcon(ctx, x, y + r * 0.05, r * 0.62, P.water);
    ctx.strokeStyle = P.warn; ctx.lineWidth = Math.max(2.5, r * 0.16); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r * 0.62); ctx.lineTo(x + r * 0.62, y - r * 0.62); ctx.stroke();
  }
  function dropIcon(ctx, x, y, s, col) {
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.bezierCurveTo(x + s * 0.2, y - s * 0.55, x + s * 0.7, y - s * 0.1, x + s * 0.7, y + s * 0.3);
    ctx.arc(x, y + s * 0.3, s * 0.7, 0, Math.PI); ctx.bezierCurveTo(x - s * 0.7, y - s * 0.1, x - s * 0.2, y - s * 0.55, x, y - s); ctx.fill();
  }

  /* ---------- 그릇 더미 (이번 사이클 남은 그릇, 최대 5) ---------- */
  function bowlShape(ctx, x, y, w, h, P, lw) {
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.quadraticCurveTo(x - w * 0.46, y, x - w * 0.2, y);
    ctx.lineTo(x + w * 0.2, y); ctx.quadraticCurveTo(x + w * 0.46, y, x + w / 2, y - h); ctx.closePath();
    ctx.fillStyle = P.bowl; ctx.fill(); ctx.strokeStyle = P.bowlRim; ctx.lineWidth = lw || 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x + w / 2, y - h); ctx.lineWidth = (lw || 2) + 1; ctx.stroke();
  }
  function drawDishes(ctx, L, P, n, last) {
    var x = L.dishX, w = L.S * 0.62, h = L.S * 0.20, gap = h * 1.08, y = L.counterTop - 4;
    for (var i = 0; i < n; i++) bowlShape(ctx, x, y - i * gap, w, h, P, 2.2);
    if (n === 0) {                   // 마지막 그릇 = 받침이 비어 있음(점선 동그라미)
      ctx.strokeStyle = P.muted; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ell(ctx, x, y - 3, w * 0.5, h * 0.35); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  /* ---------- 큰 그릇 산 (판 전체 시계, 벽 선반 오른쪽 위) + 건조대 ---------- */
  // frac: 남은 비율 1 → 0 (t/120). 접시 옆모습을 피라미드로 쌓고 위에서부터 사라짐. 저대비(장식급).
  function drawMountain(ctx, L, P, frac) {
    var s = L.sc, shelfY = L.spoutY - L.M * 0.34, x1 = s.x + s.w - 10, x0 = Math.max(L.faucetX + L.M * 0.05, x1 - L.M * 0.62);
    ctx.fillStyle = P.frame; ctx.fillRect(x0 - 6, shelfY, x1 - x0 + 12, 5);
    var pw = (x1 - x0) / 4, ph = Math.max(4, L.S * 0.07), rows = 4, total = 0, i, r;
    for (r = 0; r < rows; r++) total += rows - r;
    var left = Math.round(total * frac), n = 0;
    for (r = 0; r < rows; r++) {
      var cnt = rows - r;
      for (var c = 0; c < cnt; c++) {
        for (var h = 0; h < 3; h++) {           // 칸마다 접시 3장
          n++; if (n > left * 3) return;
          var px = x0 + pw * (r / 2 + c) + pw / 2, py = shelfY - (r * 3 + h + 1) * ph;
          ctx.fillStyle = P.bowl; ctx.strokeStyle = P.bowlRim; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.2;
          ell(ctx, px, py + ph / 2, pw * 0.46, ph * 0.45); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
        }
      }
    }
  }
  function drawRack(ctx, L, P, n) {          // 씻은 그릇 건조대 (수도 오른쪽)
    var x = L.faucetX + L.M * 0.30, y = L.counterTop - 6, w = L.M * 0.22, h = L.S * 0.34;
    if (x + w / 2 > L.sc.x + L.sc.w - 4) return;
    ctx.strokeStyle = P.steelEdge; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y);
    for (var i = 0; i <= 4; i++) { ctx.moveTo(x - w / 2 + i * w / 4, y); ctx.lineTo(x - w / 2 + i * w / 4, y - h); }
    ctx.stroke();
    for (var k = 0; k < Math.min(n, 4); k++) {   // 세워 둔 그릇 = 납작한 타원
      ctx.fillStyle = P.bowl; ctx.strokeStyle = P.bowlRim; ell(ctx, x - w / 2 + (k + 0.5) * w / 4, y - h * 0.55, w * 0.07, h * 0.5); ctx.fill(); ctx.stroke();
    }
  }

  /* ---------- 엄마 ---------- */
  // pose: 'wash' | 'wipe' | 'lift'(가짜: 그릇 비춰 보기) | 'turn1'(반쯤) | 'look' | 'caught'
  function drawMom(ctx, L, P, pose, t, extra) {
    var M = L.M, x = L.momX, fy = L.floorY + 2, line = P.line;
    var lw = Math.max(1.8, M * 0.012);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var front = pose === 'look' || pose === 'caught';
    var hipY = fy - M * 0.44, shY = fy - M * 0.78, headR = M * 0.105, headY = shY - headR * 0.95;
    var bob = (pose === 'wash') ? Math.sin(t / 160) * M * 0.006 : 0;
    // 다리
    ctx.fillStyle = P.pants; ctx.strokeStyle = line; ctx.lineWidth = lw;
    rr(ctx, x - M * 0.11, hipY, M * 0.095, fy - hipY, 4); ctx.fill(); ctx.stroke();
    rr(ctx, x + M * 0.015, hipY, M * 0.095, fy - hipY, 4); ctx.fill(); ctx.stroke();
    // 몸통 (블라우스)
    ctx.fillStyle = P.blouse; ctx.strokeStyle = P.blouseEdge;
    ctx.beginPath(); ctx.moveTo(x - M * 0.15, shY + bob); ctx.quadraticCurveTo(x - M * 0.20, shY + M * 0.02, x - M * 0.17, hipY + M * 0.06);
    ctx.lineTo(x + M * 0.17, hipY + M * 0.06); ctx.quadraticCurveTo(x + M * 0.20, shY + M * 0.02, x + M * 0.15, shY + bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 앞치마: 뒷모습 = 허리끈 + 리본 / 앞모습 = 앞판
    if (!front) {
      ctx.strokeStyle = P.string; ctx.lineWidth = Math.max(3, M * 0.02);
      ctx.beginPath(); ctx.moveTo(x - M * 0.185, hipY - M * 0.02); ctx.lineTo(x + M * 0.185, hipY - M * 0.02); ctx.stroke();
      ctx.fillStyle = P.string;
      ell(ctx, x - M * 0.04, hipY - M * 0.02, M * 0.045, M * 0.022, -0.3); ctx.fill();
      ell(ctx, x + M * 0.04, hipY - M * 0.02, M * 0.045, M * 0.022, 0.3); ctx.fill();
      ctx.lineWidth = Math.max(2.5, M * 0.015);
      ctx.beginPath(); ctx.moveTo(x - M * 0.01, hipY - M * 0.01); ctx.lineTo(x - M * 0.05, hipY + M * 0.09); ctx.moveTo(x + M * 0.01, hipY - M * 0.01); ctx.lineTo(x + M * 0.06, hipY + M * 0.085); ctx.stroke();
      // 목끈
      ctx.beginPath(); ctx.moveTo(x - M * 0.06, shY + 2); ctx.lineTo(x - M * 0.03, headY + headR * 0.7); ctx.moveTo(x + M * 0.06, shY + 2); ctx.lineTo(x + M * 0.03, headY + headR * 0.7); ctx.stroke();
    } else {
      ctx.fillStyle = P.apron; ctx.strokeStyle = P.apronEdge; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x - M * 0.09, shY + M * 0.06); ctx.lineTo(x + M * 0.09, shY + M * 0.06); ctx.lineTo(x + M * 0.15, fy - M * 0.16); ctx.lineTo(x - M * 0.15, fy - M * 0.16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = P.string; ctx.lineWidth = 2; rr(ctx, x - M * 0.06, hipY + M * 0.02, M * 0.12, M * 0.07, 3); ctx.stroke(); // 주머니
    }
    // 팔
    ctx.strokeStyle = P.blouse; ctx.lineWidth = M * 0.055;
    var arm = function (sx, sy, ex, ey, hx, hy) {
      ctx.strokeStyle = P.blouseEdge; ctx.lineWidth = M * 0.055 + lw * 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = P.blouse; ctx.lineWidth = M * 0.055; ctx.stroke();
      ctx.fillStyle = P.skin; ctx.beginPath(); ctx.arc(hx, hy, M * 0.03, 0, 7); ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = lw * 0.8; ctx.stroke();
    };
    var sL = x - M * 0.15, sR = x + M * 0.15, sy = shY + M * 0.04;
    if (pose === 'wash') {
      var w = Math.sin(t / 140) * M * 0.02;
      arm(sL, sy, x - M * 0.19, hipY - M * 0.04, x - M * 0.10 + w, L.counterTop - M * 0.04);
      arm(sR, sy, x + M * 0.21, hipY - M * 0.06, L.faucetX - M * 0.07 - w, L.counterTop - M * 0.06);
      bowlShape(ctx, L.faucetX - M * 0.10 - w, L.counterTop - M * 0.03, L.S * 0.52, L.S * 0.17, P, 2);   // 씻는 그릇(손에)
    } else if (pose === 'lift') {
      // 가짜 신호: 그릇을 머리 위로 들어 불빛에 비춰 봄 (물은 흐름)
      var bx = x + M * 0.08, by = headY - headR * 1.6;
      arm(sL, sy, x - M * 0.20, shY - M * 0.04, bx - M * 0.08, by + M * 0.02);
      arm(sR, sy, x + M * 0.22, shY - M * 0.06, bx + M * 0.09, by + M * 0.02);
      bowlShape(ctx, bx, by + M * 0.04, L.S * 0.6, L.S * 0.2, P, 2.2);
      ctx.strokeStyle = P.gold; ctx.lineWidth = 2;                 // 반짝
      var sx = bx + L.S * 0.36, syy = by - L.S * 0.1, r = L.S * 0.09;
      ctx.beginPath(); ctx.moveTo(sx - r, syy); ctx.lineTo(sx + r, syy); ctx.moveTo(sx, syy - r); ctx.lineTo(sx, syy + r); ctx.stroke();
    } else if (pose === 'wipe') {
      var k = Math.sin(t / 90) * M * 0.03;
      arm(sL, sy, x - M * 0.21, hipY - M * 0.12, x - M * 0.15, hipY + M * 0.05 + k);
      arm(sR, sy, x + M * 0.21, hipY - M * 0.12, x + M * 0.15, hipY + M * 0.05 - k);
      ctx.strokeStyle = P.muted; ctx.lineWidth = 1.5;                // 문지름 선
      [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.moveTo(x + d * M * 0.24, hipY + M * 0.02); ctx.lineTo(x + d * M * 0.28, hipY + M * 0.04); ctx.moveTo(x + d * M * 0.24, hipY + M * 0.07); ctx.lineTo(x + d * M * 0.28, hipY + M * 0.09); ctx.stroke(); });
    } else {
      arm(sL, sy, x - M * 0.20, hipY - M * 0.08, x - M * 0.17, hipY + M * 0.05);
      if (pose === 'caught' && extra && extra.toy) {
        arm(sR, sy, x + M * 0.24, shY - M * 0.02, x + M * 0.30, shY - M * 0.10);
        drawToy(ctx, extra.toy, x + M * 0.32, shY - M * 0.16, L.S * 0.55, P, t);
      } else arm(sR, sy, x + M * 0.20, hipY - M * 0.08, x + M * 0.17, hipY + M * 0.05);
    }
    // 머리
    ctx.fillStyle = front ? P.skin : P.hair; ctx.strokeStyle = line; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, headY + bob, headR, 0, 7); ctx.fill(); ctx.stroke();
    // 쪽머리 (번)
    ctx.fillStyle = P.hair; ctx.beginPath(); ctx.arc(x, headY - headR * 1.05 + bob, headR * 0.45, 0, 7); ctx.fill(); ctx.stroke();
    if (front) {
      ctx.fillStyle = P.hair; ctx.beginPath(); ctx.arc(x, headY + bob, headR, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(x, headY - headR * 0.35, x - headR, headY - headR * 0.05); ctx.fill();
      var ey = headY + headR * 0.12, ex = headR * 0.38;
      if (pose === 'caught') {             // 눈 커짐 + 눈썹 올라감
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = P.eye; ctx.lineWidth = 1.8;
        [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(x + d * ex, ey, headR * 0.24, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = P.eye; ctx.beginPath(); ctx.arc(x + d * ex, ey + 1, headR * 0.11, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff'; });
        ctx.strokeStyle = P.eye; ctx.lineWidth = 2.2;
        [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.moveTo(x + d * ex * 0.5, ey - headR * 0.5); ctx.lineTo(x + d * ex * 1.5, ey - headR * 0.62); ctx.stroke(); });
        ctx.beginPath(); ctx.arc(x, ey + headR * 0.5, headR * 0.12, 0, 7); ctx.stroke();   // 작은 "오" 입
      } else {
        ctx.fillStyle = P.eye; [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(x + d * ex, ey, headR * 0.09, 0, 7); ctx.fill(); });
        ctx.strokeStyle = P.eye; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - headR * 0.14, ey + headR * 0.45); ctx.lineTo(x + headR * 0.14, ey + headR * 0.45); ctx.stroke();
      }
      ctx.fillStyle = P.blush; ctx.globalAlpha = .6; [-1, 1].forEach(function (d) { ell(ctx, x + d * headR * 0.62, ey + headR * 0.32, headR * 0.15, headR * 0.09); ctx.fill(); }); ctx.globalAlpha = 1;
    }
  }

  /* ---------- 밥알이 (도형 5개) ---------- */
  // o: {x, y(발/바닥), S, pose:'sit'|'eat'|'drum'|'lie'|'plane'|'run'|'shock', t, lives(0..3), ghost(bool), alpha}
  function bapBodyPath(ctx, S) {
    var w = S * 0.5, r = S * 0.24;
    ctx.beginPath();
    ctx.moveTo(0, -S + r * 0.2);
    ctx.quadraticCurveTo(S * 0.10, -S, S * 0.17, -S * 0.86);
    ctx.lineTo(w - r * 0.35, -r * 0.9);
    ctx.quadraticCurveTo(w + r * 0.25, 0, w - r * 0.9, 0);
    ctx.lineTo(-w + r * 0.9, 0);
    ctx.quadraticCurveTo(-w - r * 0.25, 0, -w + r * 0.35, -r * 0.9);
    ctx.lineTo(-S * 0.17, -S * 0.86);
    ctx.quadraticCurveTo(-S * 0.10, -S, 0, -S + r * 0.2);
    ctx.closePath();
  }
  function drawBap(ctx, P, o) {
    var S = o.S, t = o.t || 0, pose = o.pose;
    ctx.save(); ctx.translate(o.x, o.y);
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    var sx = 1, sy = 1, rot = 0, lift = 0;
    if (pose === 'shock') { sx = 0.88; sy = 1.18; }
    if (pose === 'drum' || pose === 'plane') rot = Math.sin(t / 180) * 0.08;   // 딴짓 중 좌우 흔들
    if (pose === 'run') { rot = (o.dir || -1) * -0.16; lift = Math.abs(Math.sin(t / 70)) * S * 0.06; }
    if (pose === 'lie') rot = Math.PI / 2 * 0.92;
    if (pose === 'land') { sx = 1.12; sy = 0.88; }
    ctx.translate(0, -lift); ctx.rotate(rot); ctx.scale(sx, sy);
    var lw = Math.max(1.6, S * 0.04), limb = o.ghost ? P.ghost : P.edge;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // ⑤ 팔·다리 (선 하나짜리) — 몸 뒤
    ctx.strokeStyle = limb; ctx.lineWidth = lw;
    if (pose === 'run') {
      var ph = Math.sin(t / 70);
      ctx.beginPath(); ctx.moveTo(-S * 0.12, -S * 0.04); ctx.lineTo(-S * 0.12 - ph * S * 0.18, S * 0.16);
      ctx.moveTo(S * 0.12, -S * 0.04); ctx.lineTo(S * 0.12 + ph * S * 0.18, S * 0.16); ctx.stroke();
    } else if (pose === 'lie') {                // 엎드려 다리 까딱 (화면 왼쪽 위로)
      var kk = Math.sin(t / 220) * S * 0.08;
      ctx.beginPath(); ctx.moveTo(-S * 0.10, S * 0.02); ctx.lineTo(-S * 0.34 + kk, S * 0.16); ctx.moveTo(S * 0.06, S * 0.02); ctx.lineTo(-S * 0.22 - kk, S * 0.2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-S * 0.16, -S * 0.02); ctx.lineTo(-S * 0.2, S * 0.10); ctx.moveTo(S * 0.16, -S * 0.02); ctx.lineTo(S * 0.2, S * 0.10); ctx.stroke();
    }
    // ① 몸
    bapBodyPath(ctx, S);
    if (o.ghost) {
      ctx.globalAlpha *= 0.9; ctx.setLineDash([5, 4]); ctx.strokeStyle = P.ghost; ctx.lineWidth = lw * 1.2; ctx.stroke(); ctx.setLineDash([]);
      ctx.restore(); return;
    }
    ctx.fillStyle = P.body; ctx.fill();
    // ② 김 띠
    ctx.save(); ctx.clip(); ctx.fillStyle = P.nori; ctx.fillRect(-S * 0.6, -S * 0.30, S * 1.2, S * 0.4);
    ctx.restore();
    bapBodyPath(ctx, S); ctx.strokeStyle = P.edge; ctx.lineWidth = lw; ctx.stroke();
    // ③ 눈
    var ey = -S * 0.50, ex = S * 0.13;
    var look = o.look || 0;   // 눈 굴리기 (−1 왼쪽, +1 오른쪽: 엄마 쪽)
    if (pose === 'shock') {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = P.eye; ctx.lineWidth = 1.5;
      [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(d * ex, ey, S * 0.07, 0, 7); ctx.fill(); ctx.stroke(); });
      ctx.fillStyle = P.eye; [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(d * ex, ey, S * 0.03, 0, 7); ctx.fill(); });
    } else if (pose === 'drum' || pose === 'lie') {     // 신나서 눈 감음 (^ ^)
      ctx.strokeStyle = P.eye; ctx.lineWidth = lw * 0.9;
      [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.moveTo(d * ex - S * 0.045, ey + S * 0.015); ctx.lineTo(d * ex, ey - S * 0.03); ctx.lineTo(d * ex + S * 0.045, ey + S * 0.015); ctx.stroke(); });
    } else {
      ctx.fillStyle = P.eye; [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(d * ex + look * S * 0.03, ey, S * 0.045, 0, 7); ctx.fill(); });
    }
    // ④ 볼 홍조
    ctx.fillStyle = P.blush; ctx.globalAlpha *= 0.85;
    [-1, 1].forEach(function (d) { ell(ctx, d * S * 0.25, -S * 0.39, S * 0.07, S * 0.04); ctx.fill(); });
    ctx.globalAlpha = o.alpha != null ? o.alpha : 1;
    // 땀방울 (아슬아슬 / 걸림)
    if (o.sweat) { dropIcon(ctx, S * 0.36, -S * 0.82, S * 0.09, P.sweat); }
    // 쌀알 목숨 (머리 위 3개)
    var lives = o.lives == null ? 3 : o.lives;
    var gx = [-S * 0.13, 0, S * 0.13], gy = [-S * 1.04, -S * 1.10, -S * 1.04], gr = [-0.5, 0, 0.5];
    for (var i = 0; i < 3; i++) {
      if (i >= lives) continue;
      ctx.fillStyle = P.rice; ctx.strokeStyle = P.edge; ctx.lineWidth = 1.2;
      ell(ctx, gx[i], gy[i], S * 0.042, S * 0.07, gr[i]); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // 팔(앞)과 소품 — drawBap 다음에 호출 (회전 공유 안 함, 단순화)
  function drawBapHands(ctx, P, o) {
    var S = o.S, x = o.x, y = o.y, t = o.t || 0, lw = Math.max(1.6, S * 0.04);
    ctx.strokeStyle = P.edge; ctx.lineWidth = lw; ctx.lineCap = 'round';
    if (o.pose === 'sit' || o.pose === 'eat') {
      var up = o.pose === 'eat' ? Math.max(0, Math.sin(t / 160)) : 0;
      var hx = x + S * 0.40, hy = y - S * 0.30 - up * S * 0.25;
      ctx.beginPath(); ctx.moveTo(x + S * 0.30, y - S * 0.26); ctx.lineTo(hx, hy); ctx.stroke();
      spoon(ctx, P, hx, hy, S * 0.38, -1.1 + up * -0.6);
      ctx.beginPath(); ctx.moveTo(x - S * 0.30, y - S * 0.26); ctx.lineTo(x - S * 0.40, y - S * 0.14); ctx.stroke();
    } else if (o.pose === 'drum') {
      var a = Math.sin(t / 90);
      var hx2 = x + S * 0.46, hy2 = y - S * 0.52 + a * S * 0.14;
      ctx.beginPath(); ctx.moveTo(x + S * 0.30, y - S * 0.30); ctx.lineTo(hx2, hy2); ctx.stroke();
      spoon(ctx, P, hx2, hy2, S * 0.38, 0.9 + a * 0.3);
      ctx.beginPath(); ctx.moveTo(x - S * 0.30, y - S * 0.30); ctx.lineTo(x - S * 0.46, y - S * 0.56 - a * S * 0.1); ctx.stroke();
      // 소리 표시: 짧은 호 3개 (밥그릇 위)
      ctx.strokeStyle = P.muted; ctx.lineWidth = 2;
      var bx = x + S * 0.78, by = y - S * 0.62;
      for (var i = 0; i < 3; i++) { ctx.globalAlpha = 0.9 - i * 0.25; ctx.beginPath(); ctx.arc(bx, by + S * 0.1, S * (0.16 + i * 0.1), -2.2, -0.9); ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (o.pose === 'plane') {
      ctx.beginPath(); ctx.moveTo(x + S * 0.28, y - S * 0.40); ctx.lineTo(x + S * 0.40, y - S * 0.88); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - S * 0.28, y - S * 0.30); ctx.lineTo(x - S * 0.42, y - S * 0.16); ctx.stroke();
    } else if (o.pose === 'shock' || o.pose === 'run') {
      ctx.beginPath(); ctx.moveTo(x + S * 0.28, y - S * 0.36); ctx.lineTo(x + S * 0.46, y - S * (o.pose === 'shock' ? 0.70 : 0.22)); ctx.moveTo(x - S * 0.28, y - S * 0.36); ctx.lineTo(x - S * 0.46, y - S * (o.pose === 'shock' ? 0.70 : 0.50)); ctx.stroke();
    }
  }
  function spoon(ctx, P, x, y, len, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = P.spoon; ctx.lineWidth = Math.max(2, len * 0.1); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.75, 0); ctx.stroke();
    ctx.fillStyle = P.spoon; ell(ctx, len * 0.85, 0, len * 0.16, len * 0.11); ctx.fill();
    ctx.restore();
  }

  /* ---------- 밥상·밥그릇 ---------- */
  // rice: 0..1 남은 밥, pace: 0..1 속도선 높이, behind: 밥이 속도선보다 높음
  function drawTable(ctx, L, P, rice, pace, behind, t) {
    var S = L.S, cx = L.tableX, top = L.actorY - S * 0.42, w = S * 1.5, th = S * 0.12;
    // 방석 (자리)
    ctx.fillStyle = P.cushion; ctx.strokeStyle = P.cushionEdge; ctx.lineWidth = 2;
    rr(ctx, L.seatX - S * 0.52, L.actorY - S * 0.06, S * 1.04, S * 0.16, S * 0.08); ctx.fill(); ctx.stroke();
    // 상다리
    ctx.fillStyle = P.table; ctx.strokeStyle = P.tableEdge;
    [-0.6, 0.6].forEach(function (d) { rr(ctx, cx + d * w / 2 - S * 0.05, top + th, S * 0.1, L.actorY + S * 0.1 - top - th, 2); ctx.fill(); ctx.stroke(); });
    rr(ctx, cx - w / 2, top, w, th, 3); ctx.fillStyle = P.tableTop; ctx.fill(); ctx.stroke();
    // 반찬 접시 (작은)
    ctx.fillStyle = P.bowl; ctx.strokeStyle = P.bowlRim; ctx.lineWidth = 1.5; ell(ctx, cx + w * 0.30, top - 2, S * 0.16, S * 0.045); ctx.fill(); ctx.stroke();
    // 밥그릇 (자리 쪽)
    var bx = cx - w * 0.16, by = top, bw = S * 0.62, bh = S * 0.30;
    var mound = bh * (0.15 + 0.85 * rice);
    if (rice > 0) {
      ctx.fillStyle = P.rice; ctx.strokeStyle = P.riceEdge; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(bx - bw * 0.46, by - bh); ctx.quadraticCurveTo(bx, by - bh - mound * 1.6, bx + bw * 0.46, by - bh); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 김 (모락)
      ctx.strokeStyle = P.steam; ctx.lineWidth = 2;
      for (var i = -1; i <= 1; i++) { var ph = (t / 900 + i * 0.3) % 1; ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.moveTo(bx + i * S * 0.12, by - bh - mound - ph * S * 0.3); ctx.quadraticCurveTo(bx + i * S * 0.12 + S * 0.05, by - bh - mound - ph * S * 0.3 - S * 0.08, bx + i * S * 0.12, by - bh - mound - ph * S * 0.3 - S * 0.16); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    bowlShape(ctx, bx, by, bw, bh, P, 2.4);
    // 속도선 (그릇 옆면, 밥이 이보다 높으면 테두리 살구 깜빡)
    var py = by - bh * pace * 0.9 - 2;
    ctx.strokeStyle = P.ink; ctx.globalAlpha = 0.55; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(bx + bw * 0.52, py); ctx.lineTo(bx + bw * 0.72, py); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.fillStyle = P.ink; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(bx + bw * 0.72, py); ctx.lineTo(bx + bw * 0.80, py - 4); ctx.lineTo(bx + bw * 0.80, py + 4); ctx.fill(); ctx.globalAlpha = 1;
    if (behind) { ctx.strokeStyle = P.blush; ctx.lineWidth = 4; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t / 200); bowlShape(ctx, bx, by, bw + 6, bh + 3, { bowl: 'rgba(0,0,0,0)', bowlRim: P.blush }, 3); ctx.globalAlpha = 1; }
  }

  /* ---------- 딴짓 소품 ---------- */
  function drawToy(ctx, kind, x, y, s, P, t) {
    ctx.lineJoin = 'round';
    if (kind === 'book') {
      ctx.fillStyle = P.book; ctx.strokeStyle = P.edge; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - s * 0.5, y - s * 0.28); ctx.lineTo(x, y - s * 0.18); ctx.lineTo(x + s * 0.5, y - s * 0.28); ctx.lineTo(x + s * 0.5, y + s * 0.12); ctx.lineTo(x, y + s * 0.22); ctx.lineTo(x - s * 0.5, y + s * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = P.bookPage; ctx.beginPath(); ctx.moveTo(x - s * 0.44, y - s * 0.22); ctx.lineTo(x - s * 0.02, y - s * 0.13); ctx.lineTo(x - s * 0.02, y + s * 0.14); ctx.lineTo(x - s * 0.44, y + s * 0.06); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + s * 0.44, y - s * 0.22); ctx.lineTo(x + s * 0.02, y - s * 0.13); ctx.lineTo(x + s * 0.02, y + s * 0.14); ctx.lineTo(x + s * 0.44, y + s * 0.06); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = P.muted; ctx.lineWidth = 1; ctx.beginPath();     // 칸 그림
      ctx.rect(x - s * 0.38, y - s * 0.14, s * 0.14, s * 0.1); ctx.rect(x - s * 0.20, y - s * 0.12, s * 0.14, s * 0.1); ctx.rect(x + s * 0.08, y - s * 0.12, s * 0.3, s * 0.18); ctx.stroke();
    } else if (kind === 'plane') {
      ctx.fillStyle = P.plane; ctx.strokeStyle = P.planeEdge; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x + s * 0.5, y); ctx.lineTo(x - s * 0.5, y - s * 0.26); ctx.lineTo(x - s * 0.22, y + s * 0.02); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + s * 0.5, y); ctx.lineTo(x - s * 0.22, y + s * 0.02); ctx.lineTo(x - s * 0.36, y + s * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (kind === 'drum') {
      spoon(ctx, P, x - s * 0.45, y + s * 0.1, s * 0.9, -0.5);
    }
  }

  function drawFootprints(ctx, L, P, fromX, toX, ghost) {
    var S = L.S, y = L.actorY + S * 0.22, dir = toX < fromX ? -1 : 1, n = Math.floor(Math.abs(toX - fromX) / (L.step / 2));
    ctx.fillStyle = ghost ? P.ghost : P.foot;
    for (var i = 1; i <= n; i++) {
      var x = fromX + dir * i * L.step / 2, off = (i % 2) ? -S * 0.05 : S * 0.05;
      ctx.globalAlpha = ghost ? 0.6 : 1;
      ell(ctx, x, y + off, S * 0.11, S * 0.06, 0); ctx.fill();
      ell(ctx, x + dir * S * 0.13, y + off, S * 0.05, S * 0.045, 0); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 이번 딴짓으로 번 점수 (머리 위 알약, 걸리면 압수되는 몫)
  function drawRiskPill(ctx, P, x, y, kind, val, fontPx) {
    var txt = '+' + val;
    ctx.font = '800 ' + fontPx + 'px CactusDigits, system-ui, sans-serif';
    var tw = ctx.measureText(txt).width, ic = fontPx * 1.1, w = tw + ic + 22, h = fontPx + 12;
    ctx.fillStyle = P.panel; ctx.strokeStyle = P.gold; ctx.lineWidth = 2; rr(ctx, x - w / 2, y - h, w, h, h / 2); ctx.fill(); ctx.stroke();
    drawToy(ctx, kind, x - w / 2 + 8 + ic / 2, y - h / 2, ic, P, 0);
    ctx.fillStyle = P.ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(txt, x - w / 2 + 12 + ic, y - h / 2 + 1);
  }

  /* ---------- 손가락 힌트 ---------- */
  function drawFinger(ctx, P, x, y, s, press) {
    ctx.save(); ctx.translate(x, y);
    if (press) { ctx.strokeStyle = P.ink; ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.rotate(-0.35);
    ctx.fillStyle = '#fbe3c8'; ctx.strokeStyle = '#6e5530'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.09, 0); ctx.arc(0, s * 0.02, s * 0.09, Math.PI, 0); ctx.lineTo(s * 0.09, s * 0.46);
    ctx.lineTo(s * 0.28, s * 0.42); ctx.quadraticCurveTo(s * 0.38, s * 0.48, s * 0.34, s * 0.74); ctx.lineTo(s * 0.24, s * 0.98); ctx.lineTo(-s * 0.16, s * 0.98); ctx.lineTo(-s * 0.26, s * 0.60); ctx.lineTo(-s * 0.09, s * 0.52); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }

  // 복귀 "누르는 자리": 밥상 앞 바닥의 은은한 점선 타원(항상), 손 힌트가 여기를 톡톡
  function drawTapSpot(ctx, L, P, strong) {
    var x = L.seatX + L.S * 0.4, y = L.sc.y + L.sc.h - L.floorH * 0.20, rx = Math.max(44, L.S * 1.0), ry = Math.max(22, L.floorH * 0.12);
    ctx.strokeStyle = P.ink; ctx.globalAlpha = strong ? 0.45 : 0.16; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
    ell(ctx, x, y, rx, ry); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    return { x: x, y: y };
  }

  /* ---------- 걸림 리플레이 오버레이 ---------- */
  // rp: {signal:t0, wipe, look, ideal(출발했어야), actual(실제 출발 or null), range:[a,b]}
  function drawReplayBar(ctx, L, P, rp, prog) {
    var s = L.sc, bw = Math.min(s.w - 32, 520), bh = 64, x0 = s.x + (s.w - bw) / 2, y0 = s.y + 12;
    ctx.fillStyle = P.panel; ctx.strokeStyle = P.grid; ctx.lineWidth = 1; rr(ctx, x0, y0, bw, bh, 12); ctx.fill(); ctx.stroke();
    var a = rp.range[0], b = rp.range[1], px = function (tm) { return x0 + 20 + (bw - 40) * (tm - a) / (b - a); };
    var ly = y0 + bh * 0.62;
    // 물 흐르던 구간(파랑) / 예고 구간(회색 점선) / 돌아봄 이후(빨강)
    ctx.lineCap = 'butt'; ctx.lineWidth = 6;
    ctx.strokeStyle = P.water; ctx.beginPath(); ctx.moveTo(px(a), ly); ctx.lineTo(px(rp.signal), ly); ctx.stroke();
    ctx.strokeStyle = P.muted; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(px(rp.signal), ly); ctx.lineTo(px(rp.look), ly); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = P.warn; ctx.beginPath(); ctx.moveTo(px(rp.look), ly); ctx.lineTo(px(b), ly); ctx.stroke();
    // 아이콘: 물 끊김 / 손 닦기 / 눈
    drawCutBadge(ctx, L, P, px(rp.signal), ly, 11);
    handsIcon(ctx, P, px(rp.wipe), ly, 10);
    eyesIcon(ctx, P, px(rp.look), ly, 12);
    // 핀: 출발했어야(유령, 초록 점선) / 실제 출발(진한)
    var pinY = y0 + 18;
    function pin(xx, ghost) {
      ctx.strokeStyle = ghost ? P.ghost : P.ink; ctx.lineWidth = 2; if (ghost) ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(xx, pinY + 8); ctx.lineTo(xx, ly - 4); ctx.stroke(); ctx.setLineDash([]);
      drawBap(ctx, P, { x: xx, y: pinY + 9, S: 16, pose: 'sit', ghost: ghost, lives: 0 });
    }
    // 늦은 몫(빗금)
    var gx0 = px(rp.ideal), gx1 = rp.actual == null ? px(b) : px(rp.actual);
    ctx.save(); ctx.beginPath(); ctx.rect(gx0, ly - 9, gx1 - gx0, 18); ctx.clip();
    ctx.strokeStyle = P.warn; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
    for (var hx = gx0 - 20; hx < gx1 + 20; hx += 6) { ctx.beginPath(); ctx.moveTo(hx, ly + 9); ctx.lineTo(hx + 12, ly - 9); ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
    pin(gx0, true);
    if (rp.actual != null) pin(gx1, false);
    if (rp.late != null) {                      // 유형 C: 늦음 숫자 (빗금 위 가운데, 스톱워치 + 0.42)
      var mx = (gx0 + gx1) / 2, my = y0 + bh + 16, txt = rp.late;
      ctx.font = '800 16px CactusDigits, system-ui, sans-serif';
      var tw = ctx.measureText(txt).width, w = tw + 34;
      ctx.fillStyle = P.panel; ctx.strokeStyle = P.warn; ctx.lineWidth = 2; rr(ctx, mx - w / 2, my - 13, w, 26, 13); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = P.warn; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(mx - w / 2 + 14, my + 1, 6, 0, 7); ctx.moveTo(mx - w / 2 + 14, my + 1); ctx.lineTo(mx - w / 2 + 14, my - 3); ctx.moveTo(mx - w / 2 + 12, my - 8); ctx.lineTo(mx - w / 2 + 16, my - 8); ctx.stroke();
      ctx.fillStyle = P.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, mx - w / 2 + 25, my + 1);
    }
    // 진행 커서
    var cx = px(a + (b - a) * prog);
    ctx.strokeStyle = P.ink; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx, y0 + 6); ctx.lineTo(cx, y0 + bh - 6); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function handsIcon(ctx, P, x, y, r) {
    ctx.fillStyle = P.panel; ctx.strokeStyle = P.muted; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = P.skin; ctx.strokeStyle = P.line === '#eadccf' ? '#6e5530' : P.line; ctx.lineWidth = 1.2;
    [-1, 1].forEach(function (d) { rr(ctx, x + d * r * 0.42 - r * 0.28, y - r * 0.45, r * 0.56, r * 0.9, r * 0.25); ctx.fill(); ctx.stroke(); });
  }
  function eyesIcon(ctx, P, x, y, r) {
    ctx.fillStyle = P.panel; ctx.strokeStyle = P.warn; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = P.eye; ctx.lineWidth = 1.2;
    [-1, 1].forEach(function (d) { ell(ctx, x + d * r * 0.42, y, r * 0.34, r * 0.42); ctx.fill(); ctx.stroke(); });
    ctx.fillStyle = P.eye; [-1, 1].forEach(function (d) { ctx.beginPath(); ctx.arc(x + d * r * 0.42, y + 1, r * 0.17, 0, 7); ctx.fill(); });
  }

  G.BapArt = {
    PAL: PAL, layout: layout, drawRoom: drawRoom, drawCounter: drawCounter, drawFaucet: drawFaucet, drawStream: drawStream,
    drawCutBadge: drawCutBadge, drawMountain: drawMountain, drawRack: drawRack, drawTapSpot: drawTapSpot, drawDishes: drawDishes, drawMom: drawMom, drawBap: drawBap, drawBapHands: drawBapHands,
    drawTable: drawTable, drawToy: drawToy, drawFootprints: drawFootprints, drawRiskPill: drawRiskPill, drawFinger: drawFinger,
    drawReplayBar: drawReplayBar, handsIcon: handsIcon, eyesIcon: eyesIcon, dropIcon: dropIcon, bowlShape: bowlShape, spoon: spoon
  };
})(typeof window !== 'undefined' ? window : globalThis);
