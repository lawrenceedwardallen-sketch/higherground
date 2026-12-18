// The evacuation drone: Law's painted side view (next/art/drone/drone.webp,
// cut from drone-turnaround.png), animated in code. The art faces left.
// At load it is split into layers: the body, the striped antenna (sways on
// its collar) and the 13 legs (each sheared on its own, a ripple that runs
// front to back). Each layer also has a half-size copy (drawn when the drone
// is small on screen, so it doesn't shimmer) and a dark copy (asleep, out).
// Everything is placed relative to the lamp's lens, which sits where the
// beam starts.

export const K = 0.2;                    // world px per art px
export const LAMP = [33, 191];           // lens centre (art px)
const EYE = [31, 131];
const LEG_Y = 192;                       // where the legs come out from under the belly
const LEG_BOT = 234;
const LEG_X0 = 146, LEG_X1 = 382;
// Leg centres 13 px below LEG_Y; the cuts between them lean back like the legs do.
const LEGS = [156, 173, 191, 209, 227, 244, 262, 280, 297, 316, 335, 353, 371];
const ANT = { x: 440, y1: 104, px: 446, py: 96 };   // antenna box (x ≥ 440, y < 104) and its pivot

let img = null, ready = false;
const L = {};   // layer name -> { full, half, dark }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function variants(src) {
  const half = canvas(Math.ceil(src.width / 2), Math.ceil(src.height / 2));
  const hx = half.getContext('2d'); hx.imageSmoothingQuality = 'high'; hx.drawImage(src, 0, 0, half.width, half.height);
  const dark = canvas(src.width, src.height), dx = dark.getContext('2d');
  dx.drawImage(src, 0, 0); dx.globalCompositeOperation = 'source-atop'; dx.fillStyle = 'rgba(14,18,24,.62)'; dx.fillRect(0, 0, dark.width, dark.height);
  const darkHalf = canvas(half.width, half.height), dh = darkHalf.getContext('2d');
  dh.imageSmoothingQuality = 'high'; dh.drawImage(dark, 0, 0, half.width, half.height);
  return { full: src, half, dark, darkHalf };
}
function legCut(i) {   // the cut left of leg i (i = 0..13) as [x at LEG_Y, x at LEG_BOT]
  const m = i === 0 ? LEG_X0 : i === LEGS.length ? LEG_X1 : (LEGS[i - 1] + LEGS[i]) / 2;
  const k = -0.35 - 0.4 * (i / LEGS.length);
  return [m + k * (LEG_Y - 205), m + k * (LEG_BOT - 205)];
}
function build() {
  const W = img.width, H = img.height;
  // Body: everything but the legs and the antenna.
  const body = canvas(W, H), bx = body.getContext('2d');
  bx.drawImage(img, 0, 0);
  bx.globalCompositeOperation = 'destination-out';
  bx.beginPath();
  const a = legCut(0), b = legCut(LEGS.length);
  bx.moveTo(a[0], LEG_Y); bx.lineTo(b[0], LEG_Y); bx.lineTo(b[1], H); bx.lineTo(a[1] - 40, H); bx.closePath(); bx.fill();
  bx.fillRect(ANT.x, 0, W - ANT.x, ANT.y1);
  L.body = variants(body);
  // Antenna.
  const ant = canvas(W - ANT.x, ANT.y1), ax = ant.getContext('2d');
  ax.drawImage(img, ANT.x, 0, ant.width, ant.height, 0, 0, ant.width, ant.height);
  L.ant = variants(ant);
  // Legs, one canvas each (cropped to its own box).
  L.legs = [];
  for (let i = 0; i < LEGS.length; i += 1) {
    const c0 = legCut(i), c1 = legCut(i + 1);
    const x0 = Math.floor(Math.min(c0[0], c0[1])) - 1, x1 = Math.ceil(Math.max(c1[0], c1[1])) + 1;
    const c = canvas(x1 - x0, LEG_BOT - LEG_Y), cx = c.getContext('2d');
    cx.beginPath(); cx.moveTo(c0[0] - x0, 0); cx.lineTo(c1[0] - x0, 0); cx.lineTo(c1[1] - x0, c.height); cx.lineTo(c0[1] - x0, c.height); cx.closePath(); cx.clip();
    cx.drawImage(img, -x0, -LEG_Y);
    L.legs.push({ x0, v: variants(c) });
  }
  ready = true;
}
export function load(url) {
  if (img) return;
  img = new Image();
  img.onload = build;
  img.src = url;
}
export function isReady() { return ready; }

// Draw one drone. px, py: screen point of the lamp. sc: screen px per world px.
// o: { flip: 1 faces left … -1 faces right (in between while it turns),
//      rot, t (leg clock), legAmp, ant (antenna angle), dark, eye (0..1), eyeCol, lamp (0..1), lampCol, alpha }
export function draw(ctx, px, py, sc, o) {
  if (!ready) return false;
  const k = sc * K, small = k < 0.55, pick = (v) => (o.dark ? (small ? v.darkHalf : v.dark) : (small ? v.half : v.full));
  const f = small ? 0.5 : 1;   // art px -> source px
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.translate(px, py); ctx.rotate(o.rot || 0);
  ctx.scale((Math.abs(o.flip) < 0.04 ? 0.04 * Math.sign(o.flip || 1) : o.flip) * k, k);
  ctx.translate(-LAMP[0], -LAMP[1]);
  // Antenna first (its collar tucks under the shell).
  {
    const s = pick(L.ant);
    ctx.save(); ctx.translate(ANT.px, ANT.py); ctx.rotate(o.ant || 0); ctx.translate(-ANT.px, -ANT.py);
    ctx.drawImage(s, 0, 0, s.width, s.height, ANT.x, 0, s.width / f, s.height / f);
    ctx.restore();
  }
  // Legs: each sheared about its root; the wave runs from the front leg back.
  const amp = o.legAmp ?? 0.1, t = o.t ?? 0;
  for (let i = 0; i < L.legs.length; i += 1) {
    const lg = L.legs[i], s = pick(lg.v), sh = amp * Math.sin(t - i * 0.55);
    ctx.save(); ctx.transform(1, 0, sh, 1, -sh * LEG_Y, 0);
    ctx.drawImage(s, 0, 0, s.width, s.height, lg.x0, LEG_Y, s.width / f, s.height / f);
    ctx.restore();
  }
  { const s = pick(L.body); ctx.drawImage(s, 0, 0, s.width, s.height, 0, 0, s.width / f, s.height / f); }
  // Glows: the eye and the lamp.
  ctx.globalCompositeOperation = 'lighter';
  if (o.eye > 0) glow(ctx, EYE[0], EYE[1], 9, o.eyeCol || '255,60,40', 0.9 * o.eye);
  if (o.lamp > 0) glow(ctx, LAMP[0], LAMP[1], 22, o.lampCol || '255,236,190', 0.75 * o.lamp);
  ctx.restore();
  return true;
}
function glow(ctx, x, y, r, rgb, a) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
// A small still copy (the marker at the top edge when it's above the screen).
export function drawIcon(ctx, cx, cy, w) {
  if (!ready) return false;
  const s = L.body.half, k = w / (s.width * 2);
  ctx.drawImage(s, cx - w / 2, cy - (s.height * 2 * k) / 2, w, s.height * 2 * k);
  return true;
}
