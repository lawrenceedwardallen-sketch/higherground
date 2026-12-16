// Rain: three depths of streaks slanting with the wind, gusts that drive
// sheets of rain across the screen, and drops landing on the water, the
// roofs and her. `weather.rain` (0–1) sets how hard it comes down; levels
// can turn it up later.

export function createWeather(rain = 0.6) {
  return { rain, wind: 0.22, gust: 0, gustT: 9, t: 0, spawn: 0 };
}

export function stepWeather(wx, dt) {
  wx.t += dt;
  wx.gustT -= dt;
  if (wx.gustT <= 0) { wx.gustT = 12 + Math.random() * 14; wx.gustLen = 3 + Math.random() * 3; wx.gustAt = wx.t; }
  // A gust swells and dies over a few seconds.
  const g = wx.gustAt === undefined ? 0 : (wx.t - wx.gustAt) / wx.gustLen;
  wx.gust = g >= 0 && g <= 1 ? Math.sin(Math.PI * g) ** 2 : 0;
  wx.wind = 0.22 + 0.25 * wx.gust + 0.04 * Math.sin(wx.t * 0.4);
}
// How hard it's coming down right now, gusts included.
export const intensity = (wx) => Math.min(1, wx.rain * (1 + 0.6 * wx.gust));

// Drops landing: on the water and on roofs. surfaces: [{x0, x1, y}] roof
// tops in world px. The callbacks play the painted splashes.
export function spawnHits(wx, dt, view, surfaces, onWater, onRoof) {
  const xl = view.cam.x - view.W / 2 / view.s, xr = view.cam.x + view.W / 2 / view.s;
  wx.spawn += dt * intensity(wx) * 70;
  while (wx.spawn >= 1) {
    wx.spawn -= 1;
    const x = xl + Math.random() * (xr - xl);
    const roof = surfaces.find((q) => x > q.x0 && x < q.x1);
    if (roof) onRoof(x, roof.y); else onWater(x);
  }
}

// The painted rain: three tiling layers (far, middle, near) sliding down
// and across with the wind, and in a gust a sheet of heavy rain sweeping
// over. art: { far, mid, near, sheet } as canvas patterns, with sizes.
const LAYERS = [
  { key: 'far', scale: 0.55, speed: 520, par: 0.15, alpha: 1 },
  { key: 'mid', scale: 0.75, speed: 820, par: 0.4, alpha: 0.75 },
  { key: 'near', scale: 0.95, speed: 1250, par: 1.0, alpha: 0.28 },   // sparse: big near streaks hide her
];
const SLANT = 0.32;   // the streaks in the art lean this much (x per y)
export function drawRain(ctx, view, wx, art, only = null) {
  const k = intensity(wx);
  if (k <= 0.01) return;
  const { W, H, now, cam, s } = view;
  ctx.save();
  for (const L of LAYERS) {
    if (only && !only.includes(L.key)) continue;
    const pat = art[L.key];
    if (!pat) continue;
    const sc = L.scale * Math.max(0.8, s);
    const tw = 512 * sc, th = 1024 * sc;
    const fall = now * L.speed * (0.9 + 0.2 * wx.gust);
    const ox = ((-fall * SLANT - cam.x * s * L.par) % tw + tw) % tw, oy = (fall % th + th) % th;
    pat.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(sc, sc));
    ctx.globalAlpha = L.alpha * Math.min(1, 0.35 + k);
    ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H);
  }
  if (art.sheet && wx.gust > 0.05 && (!only || only.includes('sheet'))) {
    const sc = 1.3 * Math.max(0.8, s), tw = 1024 * sc;
    const fall = now * 900;
    const ox = ((-now * 420 - fall * SLANT) % tw + tw) % tw, oy = (fall % tw + tw) % tw;
    art.sheet.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(sc, sc));
    ctx.globalAlpha = wx.gust * k * 0.9;
    ctx.fillStyle = art.sheet; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
