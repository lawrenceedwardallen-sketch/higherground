// Painted one-shot and looping animations from sprite sheets (frames in a
// row): splashes, ripple rings, bubbles, drips. Each plays at a spot in the
// world; ones on the water follow the surface as it moves.

// Sheets: frame size in the art, frame count, and the point in the frame
// that sits on the spot (ax, ay as fractions of the frame).
export const SHEETS = {
  'splash-small': { fw: 96, fh: 96, n: 6, ax: 0.5, ay: 0.86 },
  'splash-big': { fw: 256, fh: 256, n: 10, ax: 0.5, ay: 0.88 },
  'splash-huge': { fw: 384, fh: 384, n: 12, ax: 0.5, ay: 0.88 },
  'ripple-ring': { fw: 192, fh: 64, n: 8, ax: 0.5, ay: 0.5 },
  'wake': { fw: 192, fh: 64, n: 8, ax: 0.88, ay: 0.62 },
  'bubbles': { fw: 64, fh: 64, n: 6, ax: 0.5, ay: 0.5 },
  'roof-splash': { fw: 48, fh: 32, n: 6, ax: 0.5, ay: 0.8 },
  'drip': { fw: 16, fh: 32, n: 4, ax: 0.5, ay: 0.5 },
};

export function createFx() { return { list: [] }; }

// Play a sheet at world (x, y). opts: w (world width), fps, onWater (ride
// the surface), flip, alpha, vy (drift, world px/s), max (cap on how many
// of this sheet at once).
export function play(fx, key, x, y, opts = {}) {
  if (opts.max && fx.list.filter((a) => a.key === key).length >= opts.max) return null;
  const a = { key, x, y, t: 0, w: opts.w || 40, fps: opts.fps || 14, onWater: !!opts.onWater, flip: !!opts.flip, alpha: opts.alpha ?? 1, vy: opts.vy || 0, loop: !!opts.loop };
  fx.list.push(a);
  return a;
}

export function step(fx, dt) {
  for (const a of fx.list) { a.t += dt; a.y += a.vy * dt; }
  for (let k = fx.list.length - 1; k >= 0; k -= 1) {
    const a = fx.list[k];
    if (!a.loop && a.t * a.fps >= SHEETS[a.key].n) fx.list.splice(k, 1);
  }
}

// layer: 'front' draws everything (rings and splashes are in front of the
// water); pass a filter to draw a subset.
export function draw(fx, view, art, waterY, filter) {
  const { ctx, sx, sy, s, W, H } = view;
  for (const a of fx.list) {
    if (filter && !filter(a)) continue;
    const sh = SHEETS[a.key], img = art[a.key];
    if (!img) continue;
    const f = Math.min(sh.n - 1, Math.floor(a.t * a.fps) % (a.loop ? sh.n : Infinity));
    const ww = a.w * s, hh = ww * sh.fh / sh.fw;
    const x = sx(a.x), y = a.onWater ? sy(waterY(a.x) + a.y) : sy(a.y);
    if (x + ww < 0 || x - ww > W || y - hh > H || y + hh < 0) continue;
    ctx.save();
    ctx.globalAlpha = a.alpha;
    ctx.translate(x, y);
    if (a.flip) ctx.scale(-1, 1);
    ctx.drawImage(img, f * sh.fw, 0, sh.fw, sh.fh, -sh.ax * ww, -sh.ay * hh, ww, hh);
    ctx.restore();
  }
}
