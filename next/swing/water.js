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
// Painted art (next/art/water/) laid over the simulation: the surface
// strip is drawn in thin columns that each ride the wave height, so the
// painting itself rises and falls; deep water is a tiling texture.
// view: { ctx, sx, sy, s, W, H, cam, now }; art: loaded images/patterns.
const STRIP_FW = 1000, STRIP_FH = 156, STRIP_FRAMES = 8;
const BAND = 90;                       // world px the strip covers below the surface
const STRIP_WW = STRIP_FW * BAND / STRIP_FH;   // world px per repeat of the strip

export function drawFront(w, view, art, light) {
  const { ctx, sx, sy, s, W, H, now, cam } = view;
  const y0 = sy(0);
  if (y0 - 6 * s >= H) return;
  ctx.save();
  // Deep water: the tiling texture, then darker with depth.
  const sk = light.skip || {};
  if (art.depthAt && !sk.depth) {
    // Deep water: the tiling texture darkening with depth, baked once per
    // screen size and slid sideways with the camera.
    const dpr = view.dpr || 1, top = y0 + 8 * s;
    if (top < H) {
      const d = art.depthAt(Math.ceil(W * dpr), Math.ceil(H * dpr), s * dpr);
      const off = Math.round(((cam.x * s * 0.92 * dpr) % d.tile + d.tile) % d.tile);
      const T = Math.round(top * dpr), hh = Math.min(d.c.height, Math.ceil(H * dpr) - T);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (hh > 0) ctx.drawImage(d.c, off, 0, Math.ceil(W * dpr), hh, 0, T, Math.ceil(W * dpr), hh);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  // The surface band, column by column on the waves. art.stripAt(px) gives
  // the strip pre-scaled to px tall (device pixels), so each column is a
  // straight copy, not a resample.
  if (art.stripAt && !sk.strip) {
    const dpr = view.dpr || 1, hgt = Math.round(BAND * s * dpr);
    const st = art.stripAt(hgt);
    const fw = st.width / STRIP_FRAMES;               // device px per frame
    const frame = Math.floor(now * 5) % STRIP_FRAMES;
    // Columns 3 CSS px wide follow the waves; neighbours at the same height
    // (to the device pixel) are drawn as one piece, so calm water costs a
    // handful of copies and only the moving parts are cut fine.
    const colW = 3, cw = Math.round(colW * dpr), devPerWorld = fw / STRIP_WW;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let runX = 0, runTop = null, runU = 0, runW = 0;
    const flush = () => { if (runW > 0) ctx.drawImage(st, frame * fw + runU, 0, runW, hgt, runX, runTop, runW, hgt); };
    for (let X = 0; X < W; X += colW) {
      const wx = cam.x + (X + colW / 2 - W / 2) / s;
      const top = Math.round(sy(height(w, wx)) * dpr);
      const DX = Math.round(X * dpr);
      const u = Math.round(((cam.x - W / 2 / s + X / s) * devPerWorld % fw + fw) % fw);
      if (runTop === top && runU + runW === u && u + cw <= fw) { runW = DX + cw - runX; continue; }
      flush();
      runX = DX; runTop = top; runU = Math.min(u, fw - cw); runW = cw;
    }
    flush();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // (The light rays are painted into the deep-water bake.)
  // The surface edge: a thin, uneven, softly lit line along the top of
  // the water, brighter where the waves crest, fading in and out along its
  // length so it never reads as a drawn line.
  {
    const xl = cam.x - W / 2 / s, step = 6 / s;
    ctx.lineWidth = Math.max(0.8, 0.9 * s); ctx.lineCap = 'round';
    let px = null, py = null;
    for (let x = xl; x <= xl + W / s + step; x += step) {
      const X = sx(x), Y = sy(height(w, x)) + 0.4;
      if (px !== null) {
        const crest = Math.max(0, -height(w, x) * 0.12);
        const a = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(x * 0.045 + now * 0.7) * Math.sin(x * 0.013 - now * 0.3)) + crest;
        ctx.strokeStyle = `rgba(214,228,226,${Math.min(0.55, a).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(X, Y); ctx.stroke();
      }
      px = X; py = Y;
    }
    // A few glints: short horizontal flecks of light just under the
    // surface, slowly drifting and flickering.
    for (let i = 0; i < 18; i += 1) {
      const span = W + 60;
      let gx = ((i * 211.7 - cam.x * s * 0.85 + now * (6 + (i % 4) * 3)) % span + span) % span - 30;
      const wx = cam.x + (gx - W / 2) / s;
      const gy = sy(height(w, wx)) + (2 + (i * 7) % 9) * s;
      const a = 0.22 * Math.max(0, Math.sin(now * (0.9 + (i % 5) * 0.3) + i * 2.3));
      if (a < 0.02) continue;
      ctx.fillStyle = `rgba(226,236,234,${a.toFixed(3)})`;
      ctx.fillRect(gx, gy, (6 + (i % 3) * 5) * s, Math.max(0.8, 0.8 * s));
    }
  }
  // Foam where the water slaps against walls: the painted loop, each edge
  // out of step with the others.
  if (art.foam && !sk.foam) {
    const xl = cam.x - W / 2 / s - 40, xr = cam.x + W / 2 / s + 40;
    const fw = 128, fh = 48, ww = 40, wh = ww * fh / fw;
    for (let e = 0; e < w.edges.length; e += 1) {
      const x = w.edges[e];
      if (x < xl || x > xr) continue;
      const side = e % 2 === 0 ? -1 : 1;
      const f = Math.floor(now * 8 + e * 2.3) % 6;
      ctx.save();
      ctx.translate(sx(x + side * ww * 0.45), sy(height(w, x + side * 6)) - wh * s * 0.55);
      if (side > 0) ctx.scale(-1, 1);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(art.foam, f * fw, 0, fw, fh, -ww * s / 2, 0, ww * s, wh * s);
      ctx.restore();
    }
  }
  ctx.restore();
}
