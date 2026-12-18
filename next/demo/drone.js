// The evacuation drone: Law's painted side view (next/art/drone/drone.webp,
// cut from the LEFT view in next/art/concept/drone/drone-v2-sides.png), animated in code. The art faces left.
// At load it is split into layers: the body, the striped tail (sways on its
// collar) and the row of six fins under the belly (they row together, hinged
// under their brackets). Each layer also has a half-size copy (drawn when the
// drone is small on screen, so it doesn't shimmer) and a dark copy (asleep, out).
// Everything is placed relative to the lamp's lens, which sits where the beam starts.

export const K = 0.11;                   // world px per art px (shell about 95 px long)
export const LAMP = [104, 336];          // lens centre (art px)
const EYE = [109, 206];
const FIN = { x0: 205, y: 300, x1: 890 };          // the fins: right of the lamp, below this line (their hinge)
const TAIL = { x: 852, y1: 229, px: 852, py: 200 }; // the tail: right of its collar, above y1; pivot on the collar

let img = null, ready = false;
const L = {};   // layer name -> { full, half, dark, darkHalf }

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
function cut(x, y, w, h) { const c = canvas(w, h); c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); return c; }
function build() {
  const W = img.width, H = img.height;
  const body = canvas(W, H), bx = body.getContext('2d');
  bx.drawImage(img, 0, 0);
  bx.globalCompositeOperation = 'destination-out';
  bx.fillRect(FIN.x0, FIN.y, FIN.x1 - FIN.x0, H - FIN.y);
  bx.fillRect(TAIL.x, 0, W - TAIL.x, TAIL.y1);
  L.body = variants(body);
  L.fins = variants(cut(FIN.x0, FIN.y, FIN.x1 - FIN.x0, H - FIN.y));
  L.tail = variants(cut(TAIL.x, 0, W - TAIL.x, TAIL.y1));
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
//      rot, t (fin clock), legAmp (fin sweep), ant (tail angle), dark, eye (0..1), eyeCol, lamp (0..1), lampCol, alpha }
export function draw(ctx, px, py, sc, o) {
  if (!ready) return false;
  const k = sc * K, small = k < 0.5, pick = (v) => (o.dark ? (small ? v.darkHalf : v.dark) : (small ? v.half : v.full));
  const f = small ? 0.5 : 1;   // art px -> source px
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.translate(px, py); ctx.rotate(o.rot || 0);
  ctx.scale((Math.abs(o.flip) < 0.04 ? 0.04 * Math.sign(o.flip || 1) : o.flip) * k, k);
  ctx.translate(-LAMP[0], -LAMP[1]);
  {   // Tail first (its collar tucks under the shell).
    const s = pick(L.tail);
    ctx.save(); ctx.translate(TAIL.px, TAIL.py); ctx.rotate(o.ant || 0); ctx.translate(-TAIL.px, -TAIL.py);
    ctx.drawImage(s, 0, 0, s.width, s.height, TAIL.x, 0, s.width / f, s.height / f);
    ctx.restore();
  }
  {   // Fins: they row together, swinging back on the stroke and easing forward again.
    const s = pick(L.fins), ph = (o.t ?? 0) % (Math.PI * 2);
    const sw = Math.sin(ph) + 0.25 * Math.sin(2 * ph);   // a little quicker back than forward
    const sh = (o.legAmp ?? 0.1) * sw;
    ctx.save(); ctx.transform(1, 0, sh, 1, -sh * FIN.y, 0);
    ctx.drawImage(s, 0, 0, s.width, s.height, FIN.x0, FIN.y, s.width / f, s.height / f);
    ctx.restore();
  }
  { const s = pick(L.body); ctx.drawImage(s, 0, 0, s.width, s.height, 0, 0, s.width / f, s.height / f); }
  ctx.globalCompositeOperation = 'lighter';
  if (o.eye > 0) glow(ctx, EYE[0], EYE[1], 22, o.eyeCol || '255,60,40', 0.8 * o.eye);
  if (o.lamp > 0) glow(ctx, LAMP[0], LAMP[1], 46, o.lampCol || '255,236,190', 0.7 * o.lamp);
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
  const s = L.body.half, h = w * s.height / s.width;
  ctx.drawImage(s, cx - w / 2, cy - h / 2, w, h);
  return true;
}
