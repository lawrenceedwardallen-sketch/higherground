// Rain: three depths of streaks slanting with the wind, gusts that drive
// sheets of rain across the screen, and drops landing on the water, the
// roofs and her. `weather.rain` (0–1) sets how hard it comes down; levels
// can turn it up later.

export function createWeather(rain = 0.6) {
  return { rain, wind: 0.22, gust: 0, gustT: 9, t: 0, hits: [], spawn: 0 };
}

export function stepWeather(wx, dt) {
  wx.t += dt;
  wx.gustT -= dt;
  if (wx.gustT <= 0) { wx.gustT = 12 + Math.random() * 14; wx.gustLen = 3 + Math.random() * 3; wx.gustAt = wx.t; }
  // A gust swells and dies over a few seconds.
  const g = wx.gustAt === undefined ? 0 : (wx.t - wx.gustAt) / wx.gustLen;
  wx.gust = g >= 0 && g <= 1 ? Math.sin(Math.PI * g) ** 2 : 0;
  wx.wind = 0.22 + 0.25 * wx.gust + 0.04 * Math.sin(wx.t * 0.4);
  for (const h of wx.hits) h.life += dt;
  for (let k = wx.hits.length - 1; k >= 0; k -= 1) if (wx.hits[k].life >= wx.hits[k].max) wx.hits.splice(k, 1);
}
// How hard it's coming down right now, gusts included.
export const intensity = (wx) => Math.min(1, wx.rain * (1 + 0.6 * wx.gust));

// Drops landing: on the water (rings, and a nudge to the surface), on roofs
// (tiny splashes). surfaces: [{x0, x1, y}] visible roof tops in world px.
export function spawnHits(wx, dt, view, surfaces, waterHeight, onWater) {
  const xl = view.cam.x - view.W / 2 / view.s, xr = view.cam.x + view.W / 2 / view.s;
  wx.spawn += dt * intensity(wx) * 90;
  while (wx.spawn >= 1) {
    wx.spawn -= 1;
    if (wx.hits.length > 160) continue;
    const x = xl + Math.random() * (xr - xl);
    const roof = surfaces.find((q) => x > q.x0 && x < q.x1);
    if (roof) wx.hits.push({ x, y: roof.y, water: false, life: 0, max: 0.22, big: 0.6 + Math.random() * 0.6 });
    else {
      wx.hits.push({ x, y: 0, water: true, life: 0, max: 0.45 + Math.random() * 0.3, big: 0.5 + Math.random() * 0.8 });
      onWater(x);
    }
  }
}

function layer(ctx, view, wx, n, len, speed, alpha, width, par, seed) {
  const { W, H, now, cam, s } = view;
  const slant = wx.wind;
  const span = W + H * slant + 40;
  const shift = cam.x * s * par;
  ctx.strokeStyle = `rgba(214,224,236,${alpha})`; ctx.lineWidth = width;
  ctx.beginPath();
  for (let k = 0; k < n; k += 1) {
    const sp = speed * (0.85 + ((k * 7 + seed) % 5) * 0.06);
    const y = ((k * 131.7 + seed * 53 + now * sp) % (H + len + 20)) - len - 10;
    let x = ((k * 197.3 + seed * 91 - shift + now * sp * slant) % span);
    if (x < 0) x += span;
    x -= H * slant + 20;
    ctx.moveTo(x, y); ctx.lineTo(x - len * slant, y + len);
  }
  ctx.stroke();
}

// Streaks, drawn over everything in screen space.
export function drawRain(ctx, view, wx) {
  const k = intensity(wx);
  if (k <= 0.01) return;
  const s = Math.max(1, view.s);
  layer(ctx, view, wx, Math.round(90 * k), 7 * s, 420, 0.13, 1, 0.15, 1);        // far: fine, faint
  layer(ctx, view, wx, Math.round(55 * k), 13 * s, 640, 0.2, 1, 0.45, 2);         // middle
  layer(ctx, view, wx, Math.round(16 * k), 30 * s, 980, 0.16, 2 * s, 1.1, 3);     // near: long and soft
  // In a gust, sheets of rain sweep across with the wind.
  if (wx.gust > 0.05) {
    const { W, H, now } = view;
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const span = W + 600;
      const x = ((now * (260 + i * 70) + i * 400) % span) - 300;
      const gr = ctx.createLinearGradient(x - 120, 0, x + 120, 0);
      const a = 0.07 * wx.gust * k;
      gr.addColorStop(0, 'rgba(200,210,222,0)'); gr.addColorStop(0.5, `rgba(200,210,222,${a})`); gr.addColorStop(1, 'rgba(200,210,222,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(x - 120, 0); ctx.lineTo(x + 120, 0); ctx.lineTo(x + 120 - H * wx.wind * 1.4, H); ctx.lineTo(x - 120 - H * wx.wind * 1.4, H); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

// Where drops land: rings and little crowns on the water, splashes on roofs.
export function drawHits(ctx, view, wx, waterHeight) {
  const { sx, sy, s } = view;
  ctx.lineWidth = Math.max(1, 0.8 * s);
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(226,234,240,.4)';
  for (const h of wx.hits) {
    const t = h.life / h.max;
    if (h.water) {
      const y = sy(waterHeight(h.x));
      const r = (1.5 + t * 7) * h.big * s;
      ctx.moveTo(sx(h.x) + r, y); ctx.ellipse(sx(h.x), y, r, r * 0.22, 0, 0, 7);
    }
  }
  ctx.globalAlpha = 1;
  ctx.stroke();
  // Crowns and roof splashes: a quick spray of two or three droplets.
  ctx.fillStyle = 'rgba(228,236,242,.6)';
  for (const h of wx.hits) {
    const t = h.life / (h.water ? 0.22 : h.max);
    if (t > 1) continue;
    const x = sx(h.x), y = h.water ? sy(waterHeight(h.x)) : sy(h.y);
    const up = Math.sin(Math.PI * t) * 4 * h.big * s, spread = (1 + t * 3) * h.big * s;
    const d = Math.max(1, 0.9 * s);
    ctx.fillRect(x - spread, y - up, d, d);
    ctx.fillRect(x + spread, y - up * 0.8, d, d);
    if (!h.water) ctx.fillRect(x, y - up * 1.3, d, d);
  }
}
