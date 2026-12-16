// The flood's surface: a row of springs across the whole course that
// waves run along, plus a slow wind swell. Splashes, her swimming and the
// rain push on it; building walls stop it. Also draws the water in front of
// everything below the surface: murk, light shafts, drifting specks, foam.

const DX = 5;            // world px between springs
const TICK = 1 / 60;
const TENSION = 0.03, DAMP = 0.035, SPREAD = 0.24, PASSES = 3;

export function createWater(x0, x1, platforms) {
  const n = Math.ceil((x1 - x0) / DX) + 1;
  const w = { x0, n, h: new Float32Array(n), v: new Float32Array(n), l: new Float32Array(n), r: new Float32Array(n), wall: new Uint8Array(n), acc: 0, t: 0, edges: [] };
  // Buildings reach down into the water and hold it still; floating debris
  // and wrecks don't.
  for (const p of platforms) {
    if (p.top > -40) continue;
    const a = Math.max(0, Math.ceil((p.x - x0) / DX)), b = Math.min(n - 1, Math.floor((p.x + p.w - x0) / DX));
    for (let i = a; i <= b; i += 1) w.wall[i] = 1;
    w.edges.push(p.x, p.x + p.w);
  }
  return w;
}

// The wind swell, before any splashes.
function swell(w, x) {
  const t = w.t;
  return Math.sin(x * 0.015 - t * 1.15) * 1.7 + Math.sin(x * 0.041 + t * 1.8) * 0.7 + Math.sin(x * 0.12 - t * 3.3) * 0.3;
}
export function height(w, x) {
  const f = (x - w.x0) / DX, i = Math.floor(f);
  if (i < 0 || i >= w.n - 1) return 0;
  const k = f - i;
  const near = w.wall[i] || w.wall[i + 1] ? 0.15 : 1;   // flat against a wall
  return (w.h[i] * (1 - k) + w.h[i + 1] * k) + swell(w, x) * near;
}
// Slope of the surface at x (for tipping floating things).
export function slope(w, x) { return (height(w, x + 4) - height(w, x - 4)) / 8; }

// Push the surface down (strength > 0) or up over a width of world px.
export function splash(w, x, strength, width = 12) {
  const a = Math.max(1, Math.floor((x - width - w.x0) / DX)), b = Math.min(w.n - 2, Math.ceil((x + width - w.x0) / DX));
  for (let i = a; i <= b; i += 1) {
    if (w.wall[i]) continue;
    const d = Math.abs(w.x0 + i * DX - x) / width;
    if (d < 1) w.v[i] += strength * (1 - d * d);
  }
}

export function step(w, dt) {
  w.t += dt;
  w.acc = Math.min(w.acc + dt, 0.1);
  const { h, v, l, r, wall, n } = w;
  while (w.acc >= TICK) {
    w.acc -= TICK;
    for (let i = 0; i < n; i += 1) {
      if (wall[i]) { h[i] = 0; v[i] = 0; continue; }
      v[i] += -TENSION * h[i] - DAMP * v[i];
      h[i] += v[i];
    }
    for (let p = 0; p < PASSES; p += 1) {
      for (let i = 1; i < n - 1; i += 1) {
        l[i] = wall[i - 1] ? 0 : SPREAD * (h[i] - h[i - 1]);
        r[i] = wall[i + 1] ? 0 : SPREAD * (h[i] - h[i + 1]);
      }
      for (let i = 1; i < n - 1; i += 1) {
        if (wall[i]) continue;
        if (!wall[i - 1]) { v[i - 1] += l[i]; h[i - 1] += l[i]; }
        if (!wall[i + 1]) { v[i + 1] += r[i]; h[i + 1] += r[i]; }
      }
    }
  }
}

// ---------- drawing ----------
// view: { ctx, sx, sy, s, W, H, cam, now }
function surfacePath(w, view, close) {
  const { ctx, sx, sy, s, W, H } = view;
  const xl = view.cam.x - W / 2 / s - DX, xr = view.cam.x + W / 2 / s + DX;
  ctx.beginPath();
  let first = true;
  const stepX = Math.max(DX, 3 / s);
  for (let x = xl; x <= xr + stepX; x += stepX) {
    const X = sx(x), Y = sy(height(w, x));
    if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y);
  }
  if (close) { ctx.lineTo(W + 2, H + 2); ctx.lineTo(-2, H + 2); ctx.closePath(); }
}

const motes = Array.from({ length: 36 }, (_, k) => ({ x: (k * 137.5) % 1, y: ((k * 61.8) % 1), z: 0.4 + ((k * 0.37) % 0.6), ph: k * 1.7 }));

export function drawFront(w, view, light) {
  const { ctx, sx, sy, s, W, H, now } = view;
  const y0 = sy(0);
  if (y0 - 6 * s >= H) return;
  // Murk: lighter and greener near the top, near-black deep down.
  surfacePath(w, view, true);
  const gr = ctx.createLinearGradient(0, y0 - 4 * s, 0, Math.min(H, y0 + 220 * s));
  gr.addColorStop(0, 'rgba(84,104,116,.70)');
  gr.addColorStop(0.18, 'rgba(62,84,96,.82)');
  gr.addColorStop(1, 'rgba(18,30,38,.96)');
  ctx.fillStyle = gr; ctx.fill();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Light shafts slanting down from the surface, drifting slowly.
  const depth = Math.min(H - y0, 200 * s);
  if (depth > 10) {
    for (let k = 0; k < 6; k += 1) {
      const base = ((k * 211 + now * (6 + k)) - view.cam.x * s * 0.5) % (W + 300);
      const x = (base < 0 ? base + W + 300 : base) - 150;
      const wdt = (18 + (k % 3) * 14) * s, slant = (0.35 + light.wind) * depth;
      const a = (0.035 + 0.025 * Math.sin(now * 0.7 + k * 2.1)) * light.sun;
      const sg = ctx.createLinearGradient(0, y0, 0, y0 + depth);
      sg.addColorStop(0, `rgba(200,220,215,${a})`); sg.addColorStop(1, 'rgba(200,220,215,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(x, y0 + 2); ctx.lineTo(x + wdt, y0 + 2); ctx.lineTo(x + wdt * 1.8 + slant, y0 + depth); ctx.lineTo(x + slant, y0 + depth); ctx.closePath(); ctx.fill();
    }
  }
  // Specks drifting in the water.
  ctx.fillStyle = 'rgba(190,205,200,.16)';
  for (const m of motes) {
    const yy = y0 + 6 * s + m.y * Math.max(0, H - y0);
    if (yy > H) continue;
    let xx = (m.x * (W + 40) - view.cam.x * s * m.z + now * 4 * m.z + Math.sin(now * 0.6 + m.ph) * 6) % (W + 40);
    if (xx < 0) xx += W + 40;
    ctx.fillRect(xx - 20, yy + Math.sin(now * 0.5 + m.ph) * 4, 1.4 * m.z * Math.max(1, s), 1.4 * m.z * Math.max(1, s));
  }
  ctx.restore();

  // The water's face seen from just above: wind-blown ripple streaks,
  // packed close near the surface line and spreading out as they come
  // nearer, drifting with the wind.
  const band = Math.min(H - y0, 150 * s);
  if (band > 4) {
    ctx.fillStyle = 'rgba(214,226,234,.14)';
    for (let i = 0; i < 46; i += 1) {
      const f = ((i * 0.618) % 1);
      const yy = y0 + 3 * s + f * f * band;               // squeezed toward the horizon line
      const near = f;                                      // 0 far, 1 near
      const len = (10 + near * 46) * s * (0.6 + ((i * 7) % 5) * 0.15);
      const speed = (6 + near * 22) * (0.6 + light.wind * 2);
      let xx = ((i * 173.3) - view.cam.x * s * (0.75 + near * 0.25) + now * speed) % (W + len + 40);
      if (xx < 0) xx += W + len + 40;
      const a = 0.5 + 0.5 * Math.sin(now * (0.8 + near) + i * 1.3);
      ctx.globalAlpha = a;
      ctx.fillRect(xx - len - 20, yy, len, Math.max(1, (0.6 + near * 1.4) * s));
    }
    ctx.globalAlpha = 1;
  }

  // The surface itself: a bright skin, a soft band under it.
  surfacePath(w, view, false);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(150,172,184,.35)'; ctx.lineWidth = 5 * s; ctx.stroke();
  ctx.strokeStyle = 'rgba(232,238,242,.62)'; ctx.lineWidth = Math.max(1, 1.2 * s); ctx.stroke();

  // Crests catch the light: short glints where the water is rising steeply.
  ctx.strokeStyle = 'rgba(245,248,250,.55)'; ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.beginPath();
  const xl = view.cam.x - W / 2 / s, xr = view.cam.x + W / 2 / s;
  const i0 = Math.max(1, Math.floor((xl - w.x0) / DX)), i1 = Math.min(w.n - 2, Math.ceil((xr - w.x0) / DX));
  for (let i = i0; i <= i1; i += 1) {
    if (w.wall[i]) continue;
    const dh = w.h[i + 1] - w.h[i - 1];
    if (Math.abs(dh) < 1.2 && w.h[i] > -1.5) continue;
    const x = w.x0 + i * DX, y = sy(height(w, x)) - 0.5;
    ctx.moveTo(sx(x) - 3 * s, y); ctx.lineTo(sx(x) + 3 * s, y);
  }
  ctx.stroke();

  // Foam where the water slaps against walls.
  for (let e = 0; e < w.edges.length; e += 1) {
    const x = w.edges[e];
    if (x < xl - 20 || x > xr + 20) continue;
    const side = e % 2 === 0 ? -1 : 1;    // left edge: foam to the left of it
    const bob = Math.sin(now * 2.3 + x) * 1.2;
    ctx.fillStyle = 'rgba(232,238,240,.42)';
    for (let k = 0; k < 4; k += 1) {
      const fx = x + side * (2 + k * 3.5 + Math.sin(now * 1.7 + k * 2 + x) * 1.5);
      const fy = height(w, fx) + bob * 0.3;
      ctx.beginPath(); ctx.ellipse(sx(fx), sy(fy), (3.2 - k * 0.6) * s, 1 * s, 0, 0, 7); ctx.fill();
    }
  }
}
