/* 크리스마스 포토부스 · 그리기 모듈
 *
 * 캔버스에 필터, 장식, 프레임을 그리는 함수만 모아 둔 파일이다.
 * 화면 동작(카메라, 버튼)은 app.js에 있다.
 * 미리보기와 실제 촬영이 똑같이 나오도록, 사진 위 장식은 크기에 비례하는 단위(u)로만 그린다.
 */
(() => {
  'use strict';

  const TAU = Math.PI * 2;

  /* ---------- 공통 도우미 ---------- */

  // 씨앗이 같으면 늘 같은 순서로 나오는 난수. 눈·별 위치를 매번 같게 찍는 데 쓴다.
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.arcTo(x + w, y, x + w, y + h, k);
    ctx.arcTo(x + w, y + h, x, y + h, k);
    ctx.arcTo(x, y + h, x, y, k);
    ctx.arcTo(x, y, x + w, y, k);
    ctx.closePath();
  }

  /* ---------- 작은 그림 조각 ---------- */

  function snowflake(ctx, x, y, r, color, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(r * 0.26, -r * 0.8);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(-r * 0.26, -r * 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 네 갈래로 반짝이는 별
  function sparkle(ctx, x, y, r, color, alpha = 1) {
    const k = r * 0.16;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(k, -k, r, 0);
    ctx.quadraticCurveTo(k, k, 0, r);
    ctx.quadraticCurveTo(-k, k, -r, 0);
    ctx.quadraticCurveTo(-k, -k, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  // 가시 돋은 호랑가시나무 잎 한 장. 원점에서 +x 쪽으로 뻗는다.
  function hollyLeaf(ctx, len, wid, fill, rib) {
    const top = [[0, 0], [0.2, -0.8], [0.5, -1], [0.8, -0.62], [1, 0]];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i < top.length; i++) {
      const [px, py] = top[i - 1];
      const [qx, qy] = top[i];
      ctx.quadraticCurveTo(((px + qx) / 2) * len, ((py + qy) / 2) * 0.45 * wid, qx * len, qy * wid);
    }
    for (let i = top.length - 2; i >= 0; i--) {
      const [px, py] = top[i + 1];
      const [qx, qy] = top[i];
      ctx.quadraticCurveTo(((px + qx) / 2) * len, -((py + qy) / 2) * 0.45 * wid, qx * len, -qy * wid);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (rib) {
      ctx.strokeStyle = rib;
      ctx.lineWidth = Math.max(1, wid * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(len * 0.08, 0);
      ctx.lineTo(len * 0.9, 0);
      ctx.stroke();
    }
  }

  function berry(ctx, x, y, r) {
    ctx.fillStyle = '#c8202f';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, .6)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.26, 0, TAU);
    ctx.fill();
  }

  // 잎 두 장과 열매 세 알. rot 방향으로 잎이 뻗는다.
  function holly(ctx, x, y, size, rot = 0) {
    const wid = size * 0.3;
    const b = size * 0.115;
    const leaves = (fillA, fillB, rib) => {
      ctx.save();
      ctx.rotate(-0.55);
      hollyLeaf(ctx, size, wid, fillA, rib);
      ctx.restore();
      ctx.save();
      ctx.rotate(0.5);
      hollyLeaf(ctx, size * 0.94, wid, fillB, rib);
      ctx.restore();
    };
    // 그림자 (캔버스 shadowBlur는 축소 배율을 따라가지 않아서 직접 한 번 더 그린다)
    ctx.save();
    ctx.translate(x + size * 0.02, y + size * 0.05);
    ctx.rotate(rot);
    ctx.globalAlpha *= 0.22;
    leaves('#000', '#000', null);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    leaves('#1f6f47', '#17593a', '#3a9a6b');
    berry(ctx, 0, 0, b);
    berry(ctx, b * 1.55, -b * 0.75, b * 0.92);
    berry(ctx, b * 1.15, b * 1.2, b * 0.88);
    ctx.restore();
  }

  // 늘어진 전선에 매달린 전구 줄. t(밀리초)에 따라 불빛이 깜빡인다.
  function stringLights(ctx, x0, y0, x1, y1, sag, n, r, t = 0, opts = {}) {
    const colors = opts.colors || ['#ff5d62', '#ffd36b', '#58d39a', '#74b9ff', '#fff3d1'];
    const shift = opts.shift || 0;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + sag * 2;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = opts.wire || '#14352a';
    ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const v = 1 - u;
      const px = v * v * x0 + 2 * v * u * cx + u * u * x1;
      const py = v * v * y0 + 2 * v * u * cy + u * u * y1;
      const color = colors[(i + shift) % colors.length];
      const twinkle = 0.72 + 0.28 * Math.sin(t / 380 + (i + shift) * 2.1);
      const by = py + r * 1.45;
      const glow = ctx.createRadialGradient(px, by, 0, px, by, r * 3.2);
      glow.addColorStop(0, rgba(color, 0.5 * twinkle));
      glow.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, by, r * 3.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = opts.cap || '#22362d';
      ctx.fillRect(px - r * 0.36, py - r * 0.15, r * 0.72, r * 0.7);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(px, by, r * 0.7, r * 0.98, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, .6)';
      ctx.beginPath();
      ctx.ellipse(px - r * 0.24, by - r * 0.36, r * 0.15, r * 0.3, 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // 세 단짜리 나무. (x, y)는 밑동 가운데.
  function tree(ctx, x, y, h, color, star) {
    ctx.save();
    ctx.fillStyle = '#5b3a26';
    ctx.fillRect(x - h * 0.05, y - h * 0.14, h * 0.1, h * 0.14);
    ctx.fillStyle = color;
    for (const [top, bottom, half] of [[1, 0.56, 0.2], [0.78, 0.33, 0.28], [0.56, 0.1, 0.36]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - h * top);
      ctx.lineTo(x + h * half, y - h * bottom);
      ctx.lineTo(x - h * half, y - h * bottom);
      ctx.closePath();
      ctx.fill();
    }
    if (star) sparkle(ctx, x, y - h, h * 0.11, star);
    ctx.restore();
  }

  /* ---------- 필터 ----------
   * 미리보기는 CSS filter로, 촬영본은 같은 식을 픽셀에 직접 적용한다.
   * (아이폰 Safari는 캔버스의 ctx.filter를 지원하지 않는다.)
   */

  const FILTERS = {
    none: { label: '원본', ops: [] },
    glow: { label: '화사', ops: [['brightness', 1.1], ['contrast', 0.96], ['saturate', 1.08]] },
    warm: { label: '포근', ops: [['sepia', 0.28], ['saturate', 1.3], ['brightness', 1.04]] },
    film: { label: '필름', ops: [['contrast', 0.88], ['saturate', 0.8], ['sepia', 0.18], ['brightness', 1.1]] },
    mono: { label: '흑백', ops: [['grayscale', 1], ['contrast', 1.12]] },
  };

  function filterCss(key) {
    const ops = FILTERS[key].ops;
    return ops.length ? ops.map(([name, v]) => `${name}(${v})`).join(' ') : 'none';
  }

  // CSS 필터 함수 하나를 3×4 색 행렬로 (값 범위 0~1 기준)
  function opMatrix(name, v) {
    const s = 1 - v;
    switch (name) {
      case 'brightness':
        return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
      case 'contrast': {
        const o = 0.5 - 0.5 * v;
        return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o];
      }
      case 'saturate':
        return [
          0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0,
          0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0,
          0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0,
        ];
      case 'grayscale':
        return [
          0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s, 0,
          0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s, 0,
          0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s, 0,
        ];
      case 'sepia':
        return [
          0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s, 0,
          0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s, 0,
          0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s, 0,
        ];
      default:
        return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    }
  }

  function composeOps(ops) {
    let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    for (const [name, v] of ops) {
      const a = opMatrix(name, v);
      const out = new Array(12);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          out[r * 4 + c] =
            a[r * 4] * m[c] + a[r * 4 + 1] * m[4 + c] + a[r * 4 + 2] * m[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
        }
      }
      m = out;
    }
    return m;
  }

  function applyFilter(ctx, w, h, key) {
    const ops = FILTERS[key].ops;
    if (!ops.length) return;
    const m = composeOps(ops);
    const image = ctx.getImageData(0, 0, w, h);
    const d = image.data;
    const o0 = m[3] * 255;
    const o1 = m[7] * 255;
    const o2 = m[11] * 255;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      d[i] = m[0] * r + m[1] * g + m[2] * b + o0;
      d[i + 1] = m[4] * r + m[5] * g + m[6] * b + o1;
      d[i + 2] = m[8] * r + m[9] * g + m[10] * b + o2;
    }
    ctx.putImageData(image, 0, 0);
  }

  /* ---------- 사진 위 장식 ---------- */

  const DECOS = { none: '없음', lights: '전구', snow: '눈', holly: '홀리', all: '전부' };

  const FLAKES = (() => {
    const r = rng(1225);
    const list = [];
    for (let i = 0; i < 44; i++) {
      list.push({ x: r(), y: r(), size: 0.5 + r() * 1.5, speed: 0.025 + r() * 0.045, sway: r() * TAU, big: i % 9 === 0 });
    }
    return list;
  })();

  function decoSnow(ctx, w, h, u, t) {
    const sec = t / 1000;
    ctx.save();
    ctx.fillStyle = '#fff';
    for (const f of FLAKES) {
      const y = (((f.y + sec * f.speed) % 1.08) - 0.04) * h;
      const x = (f.x + Math.sin(sec * 0.6 + f.sway) * 0.012) * w;
      if (f.big) {
        ctx.globalAlpha = 1;
        snowflake(ctx, x, y, f.size * 2.2 * u, '#ffffff', 0.9);
      } else {
        ctx.globalAlpha = Math.min(1, 0.55 + f.size * 0.25);
        ctx.beginPath();
        ctx.arc(x, y, f.size * u * 0.7, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function decoLights(ctx, w, h, u, t) {
    const r = 2.3 * u;
    const n = Math.max(3, Math.round(w / 2 / (r * 5.2)));
    const wire = { wire: 'rgba(20, 48, 36, .9)' };
    stringLights(ctx, -r, 2.2 * u, w / 2, 4.5 * u, 6 * u, n, r, t, wire);
    stringLights(ctx, w / 2, 4.5 * u, w + r, 2.2 * u, 6 * u, n, r, t + 900, { ...wire, shift: 2 });
  }

  function decoHolly(ctx, w, h, u, bottomOnly) {
    const size = 15 * u;
    const m = 6 * u;
    if (bottomOnly) {
      holly(ctx, m, h - m, size, -0.8);
      holly(ctx, w - m, h - m, size, 0.8 + Math.PI);
    } else {
      holly(ctx, m, m, size, 0.8);
      holly(ctx, w - m, h - m, size, 0.8 + Math.PI);
      sparkle(ctx, w - 9 * u, 10 * u, 3.4 * u, '#ffe29a', 0.95);
      sparkle(ctx, w - 16 * u, 16 * u, 1.7 * u, '#ffe29a', 0.9);
      sparkle(ctx, 9 * u, h - 10 * u, 2.6 * u, '#ffe29a', 0.95);
    }
  }

  function drawDeco(ctx, w, h, key, t) {
    if (!key || key === 'none') return;
    const u = Math.min(w, h) / 100;
    if (key === 'snow' || key === 'all') decoSnow(ctx, w, h, u, t);
    if (key === 'holly' || key === 'all') decoHolly(ctx, w, h, u, key === 'all');
    if (key === 'lights' || key === 'all') decoLights(ctx, w, h, u, t);
  }

  /* ---------- 견본용 그림 (첫 화면의 예시 사진) ---------- */

  function person(ctx, cx, baseY, s, skin, cloth, gear) {
    const R = s * 0.7;
    const hx = cx;
    const hy = baseY - s * 1.55;
    ctx.save();
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, s * 1.3, s * 1.05, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(hx, hy, R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3d2b23';
    ctx.beginPath();
    ctx.arc(hx, hy, R * 1.04, Math.PI * 1.08, Math.PI * 1.92);
    ctx.closePath();
    ctx.fill();
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + d * R * 0.32, hy + R * 0.12, R * 0.075, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(232, 110, 110, .4)';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + d * R * 0.52, hy + R * 0.36, R * 0.15, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#3d2b23';
    ctx.lineWidth = R * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hx, hy + R * 0.28, R * 0.26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    if (gear === 'hat') {
      ctx.fillStyle = '#c8323c';
      ctx.beginPath();
      ctx.moveTo(hx - R * 0.98, hy - R * 0.5);
      ctx.quadraticCurveTo(hx - R * 0.55, hy - R * 2, hx + R * 0.85, hy - R * 1.85);
      ctx.quadraticCurveTo(hx + R * 0.7, hy - R * 1.1, hx + R * 0.98, hy - R * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff8ee';
      roundRectPath(ctx, hx - R * 1.1, hy - R * 0.72, R * 2.2, R * 0.44, R * 0.22);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + R * 0.9, hy - R * 1.85, R * 0.25, 0, TAU);
      ctx.fill();
    } else if (gear === 'antler') {
      ctx.strokeStyle = '#8a5a3c';
      ctx.lineWidth = R * 0.14;
      ctx.lineJoin = 'round';
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx + d * R * 0.42, hy - R * 0.9);
        ctx.lineTo(hx + d * R * 0.62, hy - R * 1.75);
        ctx.moveTo(hx + d * R * 0.5, hy - R * 1.25);
        ctx.lineTo(hx + d * R * 0.95, hy - R * 1.5);
        ctx.moveTo(hx + d * R * 0.57, hy - R * 1.55);
        ctx.lineTo(hx + d * R * 0.3, hy - R * 1.8);
        ctx.stroke();
      }
      ctx.fillStyle = '#d7343f';
      ctx.beginPath();
      ctx.arc(hx, hy + R * 0.2, R * 0.12, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDemoShot(ctx, w, h, i) {
    const backdrops = [['#f3d9c4', '#e6b49a'], ['#dfe8dc', '#b4ccbb'], ['#f6e3b8', '#ecc583'], ['#e3dff0', '#bdb7d8']];
    const [a, b] = backdrops[i % backdrops.length];
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const tall = h > w ? 1.25 : 1;
    const s = Math.min(w, h) * tall;
    if (i % 2 === 0) {
      person(ctx, w * 0.5, h * 1.05, s * 0.26, '#f6cfae', i % 4 === 0 ? '#b3202a' : '#1f6f47', 'hat');
    } else {
      person(ctx, w * 0.31, h * 1.06, s * 0.2, '#f1c7a3', '#1f6f47', 'hat');
      person(ctx, w * 0.69, h * 1.04, s * 0.21, '#f8d7b9', '#efe3cc', 'antler');
    }
  }

  /* ---------- 사진 배치 ---------- */

  const LAYOUTS = {
    strip: { label: '4컷', count: 4, cols: 1, rows: 4, cellW: 960, cellH: 720, pad: 60, gap: 28, footer: 300 },
    grid: { label: '2×2', count: 4, cols: 2, rows: 2, cellW: 720, cellH: 960, pad: 64, gap: 30, footer: 290 },
    single: { label: '1컷', count: 1, cols: 1, rows: 1, cellW: 1080, cellH: 1350, pad: 72, gap: 0, footer: 330 },
  };

  function layoutSize(L) {
    return {
      W: L.pad * 2 + L.cols * L.cellW + (L.cols - 1) * L.gap,
      H: L.pad + L.rows * L.cellH + (L.rows - 1) * L.gap + L.footer,
    };
  }

  /* ---------- 프레임 ---------- */

  // 사진 자리(rects)를 피해서 여백에만 n번 점을 찍어 본다
  function scatter(W, H, rects, n, seed, fn) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * W;
      const y = r() * H;
      const k = r();
      if (rects.some(([rx, ry, rw, rh]) => x > rx - 5 && x < rx + rw + 5 && y > ry - 5 && y < ry + rh + 5)) continue;
      fn(x, y, k);
    }
  }

  function dots(ctx, W, H, rects, n, seed, color, rMin, rMax, aMin, aMax) {
    ctx.save();
    ctx.fillStyle = color;
    scatter(W, H, rects, n, seed, (x, y, k) => {
      ctx.globalAlpha = aMin + k * (aMax - aMin);
      ctx.beginPath();
      ctx.arc(x, y, rMin + k * (rMax - rMin), 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }

  const per = (W, H, area) => Math.round((W * H) / area);
  // 사진 자리에 더해, 아래 글씨가 들어갈 가운데 띠도 비워 둘 때 쓴다
  const withTextZone = (rects, W, H, L) => [...rects, [W * 0.14, H - L.footer * 0.92, W * 0.72, L.footer * 0.74]];
  const hollySize = (W) => Math.min(W * 0.105, 130);

  function stripes(ctx, W, H, sw, c1, c2) {
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.fillStyle = c1;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 4);
    const R = Math.hypot(W, H);
    for (let x = -R; x < R; x += sw * 2) ctx.fillRect(x, -R, sw, R * 2);
    ctx.restore();
  }

  const THEMES = {
    cranberry: {
      label: '크랜베리',
      swatch: '#a81f2c',
      ink: '#fff4e2',
      sub: '#f6d9a8',
      bg(ctx, W, H) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#b42331');
        g.addColorStop(1, '#8a1624');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      },
      deco(ctx, W, H, L, rects) {
        dots(ctx, W, H, rects, per(W, H, 6000), 11, '#fff6ea', 2, 6.5, 0.3, 0.9);
        const fy = H - L.footer;
        const f = L.footer;
        snowflake(ctx, L.pad + 34, fy + f * 0.26, 24, '#fff6ea', 0.9);
        snowflake(ctx, W - L.pad - 30, fy + f * 0.3, 18, '#fff6ea', 0.85);
        snowflake(ctx, L.pad + 112, fy + f * 0.88, 15, '#fff6ea', 0.7);
        snowflake(ctx, W - L.pad - 98, fy + f * 0.84, 13, '#fff6ea', 0.7);
        const s = hollySize(W);
        const first = rects[0];
        const last = rects[rects.length - 1];
        holly(ctx, first[0] + 4, first[1] + 4, s, 0.8);
        holly(ctx, last[0] + last[2] - 4, last[1] + last[3] - 4, s, 0.8 + Math.PI);
      },
    },

    pine: {
      label: '파인',
      swatch: '#14432f',
      ink: '#f6ecd6',
      sub: '#e6b95e',
      bg(ctx, W, H) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#174a35');
        g.addColorStop(1, '#0d3022');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      },
      deco(ctx, W, H, L, rects) {
        dots(ctx, W, H, rects, per(W, H, 9000), 23, '#f6ecd6', 1.5, 4.5, 0.25, 0.75);
        scatter(W, H, withTextZone(rects, W, H, L), per(W, H, 30000), 29, (x, y, k) => sparkle(ctx, x, y, 7 + k * 11, '#e6b95e', 0.55 + k * 0.45));
        const n = Math.max(3, Math.round(W / 2 / 92));
        const wire = { wire: '#081f15', cap: '#081f15' };
        stringLights(ctx, -10, 6, W / 2, 12, 20, n, 13, 300, wire);
        stringLights(ctx, W / 2, 12, W + 10, 6, 20, n, 13, 1400, { ...wire, shift: 2 });
        const f = L.footer;
        tree(ctx, L.pad + 46, H - 34, f * 0.5, '#2c7a55', '#e6b95e');
        tree(ctx, L.pad + 118, H - 34, f * 0.3, '#236747', '#e6b95e');
        tree(ctx, W - L.pad - 46, H - 34, f * 0.44, '#2c7a55', '#e6b95e');
        tree(ctx, W - L.pad - 112, H - 34, f * 0.27, '#236747', '#e6b95e');
      },
    },

    snow: {
      label: '스노우',
      swatch: '#f8f2e6',
      ink: '#a81f2c',
      sub: '#1f5b40',
      bg(ctx, W, H) {
        ctx.fillStyle = '#f8f2e6';
        ctx.fillRect(0, 0, W, H);
      },
      deco(ctx, W, H, L, rects) {
        ctx.save();
        scatter(W, H, rects, per(W, H, 11000), 31, (x, y, k) => {
          ctx.globalAlpha = 0.3 + k * 0.3;
          ctx.fillStyle = k < 0.34 ? '#c8323c' : k < 0.67 ? '#1f6f47' : '#d9a441';
          ctx.beginPath();
          ctx.arc(x, y, 2.5 + ((k * 7) % 1) * 2.5, 0, TAU);
          ctx.fill();
        });
        ctx.restore();
        ctx.strokeStyle = 'rgba(168, 31, 44, .5)';
        ctx.lineWidth = 3;
        roundRectPath(ctx, 20, 20, W - 40, H - 40, 10);
        ctx.stroke();
        const fy = H - L.footer;
        const f = L.footer;
        snowflake(ctx, L.pad + 40, fy + f * 0.3, 22, '#1f6f47', 0.75);
        snowflake(ctx, W - L.pad - 40, fy + f * 0.3, 22, '#c8323c', 0.75);
        const s = hollySize(W);
        const first = rects[0];
        const topRight = rects[L.cols - 1];
        holly(ctx, first[0] + 4, first[1] + 4, s, 0.8);
        holly(ctx, topRight[0] + topRight[2] - 4, topRight[1] + 4, s, Math.PI - 0.8);
      },
    },

    midnight: {
      label: '미드나잇',
      swatch: '#17244f',
      ink: '#f3d590',
      sub: '#d5dcf7',
      captionY: 0.4,
      dateY: 0.6,
      bg(ctx, W, H) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1b2a5a');
        g.addColorStop(1, '#0a1130');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      },
      deco(ctx, W, H, L, rects) {
        dots(ctx, W, H, rects, per(W, H, 7000), 41, '#fdf3d0', 1.2, 4, 0.3, 0.95);
        scatter(W, H, withTextZone(rects, W, H, L), per(W, H, 26000), 47, (x, y, k) => sparkle(ctx, x, y, 8 + k * 14, '#f0cc7a', 0.6 + k * 0.4));
        const f = L.footer;
        ctx.fillStyle = '#c9d4f2';
        ctx.beginPath();
        ctx.ellipse(W * 0.22, H + f * 0.16, W * 0.5, f * 0.42, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#eef2ff';
        ctx.beginPath();
        ctx.ellipse(W * 0.78, H + f * 0.2, W * 0.56, f * 0.44, 0, 0, TAU);
        ctx.fill();
        tree(ctx, W * 0.1, H - f * 0.22, f * 0.42, '#2f7a66', '#f0cc7a');
        tree(ctx, W * 0.2, H - f * 0.24, f * 0.26, '#25655a', null);
        tree(ctx, W * 0.9, H - f * 0.2, f * 0.38, '#2f7a66', '#f0cc7a');
      },
    },

    candy: {
      label: '캔디케인',
      swatch: 'repeating-linear-gradient(45deg, #c8323c 0 6px, #fff8ee 6px 12px)',
      ink: '#b3202a',
      sub: '#1f5b40',
      bg(ctx, W, H) {
        stripes(ctx, W, H, 44, '#c8323c', '#fff8ee');
        ctx.fillStyle = '#fff8ee';
        roundRectPath(ctx, 26, 26, W - 52, H - 52, 30);
        ctx.fill();
      },
      deco(ctx, W, H, L, rects) {
        scatter(W, H, withTextZone(rects, W, H, L), per(W, H, 16000), 53, (x, y, k) => {
          if (x < 46 || x > W - 46 || y < 46 || y > H - 46) return;
          sparkle(ctx, x, y, 6 + k * 9, k < 0.5 ? '#c8323c' : '#1f6f47', 0.45 + k * 0.4);
        });
        const s = hollySize(W);
        const first = rects[0];
        const last = rects[rects.length - 1];
        holly(ctx, first[0] + 4, first[1] + 4, s, 0.8);
        holly(ctx, last[0] + last[2] - 4, last[1] + last[3] - 4, s, 0.8 + Math.PI);
      },
    },
  };

  // 글자 사이를 띄워서 가운데 정렬로 쓴다 (canvas letterSpacing은 아직 못 쓰는 브라우저가 있다)
  function spacedText(ctx, text, cx, y, gap) {
    const chars = [...text];
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    let x = cx - total / 2;
    ctx.textAlign = 'left';
    chars.forEach((c, i) => {
      ctx.fillText(c, x, y);
      x += widths[i] + gap;
    });
    ctx.textAlign = 'center';
    return total;
  }

  function drawFooter(ctx, W, H, L, T, caption, date) {
    const fy = H - L.footer;
    const f = L.footer;
    const cx = W / 2;
    const text = (caption || '').trim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = T.ink;
    if (text) {
      // 영문은 필기체, 한글이 섞이면 명조로
      const latin = /^[\u0020-\u007e\u00a0-\u024f]*$/.test(text);
      const font = (size) =>
        latin
          ? `${size}px "Great Vibes", "Snell Roundhand", cursive`
          : `700 ${size}px "Gowun Batang", "AppleMyungjo", "Batang", serif`;
      const maxW = W - L.pad * 2 - 60;
      let size = latin ? Math.max(f * 0.4, W * 0.085) : Math.max(f * 0.25, W * 0.052);
      ctx.font = font(size);
      const measured = ctx.measureText(text).width;
      if (measured > maxW) {
        size *= maxW / measured;
        ctx.font = font(size);
      }
      ctx.fillText(text, cx, fy + f * (T.captionY || 0.5) - (latin ? 0 : f * 0.04));
    }
    if (date) {
      const size = Math.max(f * 0.105, W * 0.024);
      const y = fy + f * (T.dateY || 0.74);
      ctx.fillStyle = T.sub;
      ctx.font = `700 ${size}px "Gowun Batang", "AppleMyungjo", "Batang", serif`;
      const total = spacedText(ctx, date, cx, y, size * 0.22);
      sparkle(ctx, cx - total / 2 - size * 1.1, y - size * 0.34, size * 0.34, T.sub);
      sparkle(ctx, cx + total / 2 + size * 1.1, y - size * 0.34, size * 0.34, T.sub);
    }
  }

  /* 사진들을 프레임에 얹어 한 장으로 만든다.
   * shots: 사진 칸 크기의 캔버스 배열. scale: 견본용 축소 배율. canvas: 다시 쓸 캔버스(없으면 새로 만든다).
   */
  function renderComposite({ layout, theme, shots, caption, date, scale = 1, canvas }) {
    const L = LAYOUTS[layout];
    const T = THEMES[theme];
    const { W, H } = layoutSize(L);
    const c = canvas || document.createElement('canvas');
    c.width = Math.round(W * scale);
    c.height = Math.round(H * scale);
    const ctx = c.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    T.bg(ctx, W, H, L);
    const rects = [];
    for (let i = 0; i < L.count; i++) {
      const x = L.pad + (i % L.cols) * (L.cellW + L.gap);
      const y = L.pad + Math.floor(i / L.cols) * (L.cellH + L.gap);
      rects.push([x, y, L.cellW, L.cellH]);
      ctx.save();
      roundRectPath(ctx, x, y, L.cellW, L.cellH, 12);
      ctx.clip();
      if (shots[i]) {
        ctx.drawImage(shots[i], x, y, L.cellW, L.cellH);
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, .18)';
        ctx.fillRect(x, y, L.cellW, L.cellH);
      }
      ctx.restore();
    }
    T.deco(ctx, W, H, L, rects);
    drawFooter(ctx, W, H, L, T, caption, date);
    return c;
  }

  window.XmasDraw = {
    FILTERS,
    DECOS,
    LAYOUTS,
    THEMES,
    rng,
    filterCss,
    applyFilter,
    drawDeco,
    drawDemoShot,
    stringLights,
    layoutSize,
    renderComposite,
  };
})();
