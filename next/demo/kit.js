// An art kit: Law's painted pieces (next/art/<level>/kit/, packed by tools/art/pack_kit.py)
// drawn over the blockout's boxes. Pieces load in the background; until one has
// loaded, its box keeps the blockout look.

let meta = null, dir = '';
const imgs = {}, pats = new Map();

export function load(d, v) {
  if (dir === d) return;
  dir = d; meta = null;
  fetch(`${d}/kit.json?v=${v}`).then((r) => r.json()).then((m) => {
    meta = m;
    for (const n of Object.keys(m)) { const im = new Image(); im.onload = () => { imgs[n] = im; }; im.src = `${d}/${n}.webp?v=${v}`; }
  }).catch(() => {});
}
export function img(n) { return imgs[n] || null; }
export function info(n) { return meta && meta[n]; }
// A repeating fill of a tile, cached per canvas.
export function pattern(ctx, n, rep = 'repeat') {
  const im = imgs[n]; if (!im) return null;
  const key = n + rep;
  let p = pats.get(key);
  if (!p) { p = ctx.createPattern(im, rep); pats.set(key, p); }
  return p;
}
