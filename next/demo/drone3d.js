// The 3D drone: frames rendered from a Meshy model of Law's drone
// (tools/hero3d/build_drone.py, packed by pack_drone.py into next/art/drone3d/).
// Clips at 60 fps: Fly_Loop (fins row), Turn (nose left to nose right),
// Sleep (settles and goes dark; backwards it wakes), Stun_Loop (hooked).
// The art faces left; facing right it is drawn mirrored. Every frame knows where
// its lamps' midpoint is (the beam's origin), and frames are placed by that point.
// The game logic (which clip, which frame) lives here too and has no DOM in it,
// so it runs in the tests.

export const CLIPS = ['Fly_Loop', 'Turn', 'Sleep', 'Stun_Loop'];
let meta = null, base = '', imgs = {};

export function load(dir, v) {
  if (meta || base) return;
  base = dir;
  fetch(`${dir}/drone3d.json?v=${v}`).then((r) => r.json()).then((m) => {
    meta = m;
    for (const c of CLIPS) { const im = new Image(); im.onload = () => { imgs[c] = im; }; im.src = `${dir}/drone_${c}.webp?v=${v}`; }
  }).catch(() => {});
}
export function setMeta(m) { meta = m; }   // (tests)
export function ready(c) { return !!(meta && imgs[c]); }
export function allReady() { return CLIPS.every(ready); }
export function info() { return meta; }

// ---- which frame (pure) ----
// st: { mode, f, face, from, wasAsleep }. face: -1 left, +1 right (as the physics).
export function newState(d) {
  const face = d.face || d.dir || 1;
  return { mode: d.asleep ? 'asleep' : 'fly', f: 0, face, wasAsleep: !!d.asleep };
}
// Advance one drone's look by dt; returns { clip, f (integer frame), mirror }.
export function step(st, d, dt, m = meta) {
  const A = m.anims, n = (c) => A[c].n, fps = 60;
  const want = d.face || st.face;
  if (d.down > 0) { st.mode = 'down'; st.f = (st.f + dt * fps * 0.5) % n('Stun_Loop'); return { clip: 'Stun_Loop', f: Math.floor(st.f), mirror: st.face > 0 }; }
  if (st.mode === 'down') { st.mode = d.asleep ? 'asleep' : 'fly'; st.f = 0; st.wasAsleep = !!d.asleep; st.face = want; }
  if (d.asleep) {
    if (!st.wasAsleep) { st.mode = 'sleep'; st.f = 0; st.wasAsleep = true; }
    if (st.mode === 'sleep') { st.f += dt * fps; if (st.f >= n('Sleep') - 1) st.mode = 'asleep'; }
    if (st.mode !== 'sleep') { st.mode = 'asleep'; st.f = n('Sleep') - 1; }
    return { clip: 'Sleep', f: Math.min(n('Sleep') - 1, Math.floor(st.f)), mirror: st.face > 0 };
  }
  if (st.wasAsleep) { st.wasAsleep = false; st.mode = 'wake'; st.f = n('Sleep') - 1; }
  if (st.mode === 'wake') {
    st.f -= dt * fps * 1.4;
    if (st.f > 0) return { clip: 'Sleep', f: Math.max(0, Math.floor(st.f)), mirror: st.face > 0 };
    st.mode = 'fly'; st.f = 0;
  }
  if (d.stun > 0) {
    if (st.mode !== 'stun') { st.mode = 'stun'; st.f = 0; }
    st.f = (st.f + dt * fps) % n('Stun_Loop');
    return { clip: 'Stun_Loop', f: Math.floor(st.f), mirror: st.face > 0 };
  }
  if (st.mode === 'stun') { st.mode = 'fly'; st.f = 0; }
  if (st.mode === 'turn') {
    st.f += dt * fps;
    if (st.f < n('Turn') - 1) return { clip: 'Turn', f: Math.floor(st.f), mirror: st.from > 0 };
    st.mode = 'fly'; st.f = 0; st.face = -st.from;
  }
  if (want !== st.face) { st.mode = 'turn'; st.from = st.face; st.f = 0; return { clip: 'Turn', f: 0, mirror: st.from > 0 }; }
  st.mode = 'fly';
  const rate = d.mood === 'alert' ? 2.2 : d.mood === 'suspect' ? 1.5 : 1;
  st.f = (st.f + dt * fps * rate) % n('Fly_Loop');
  return { clip: 'Fly_Loop', f: Math.floor(st.f), mirror: st.face > 0 };
}

// ---- drawing ----
// px, py: screen point of the lamp (the beam's origin); sc: screen px per world px.
// o: { rot, alpha, filter, eye (0..1), eyeCol, lamp (0..1), lampCol }
export function draw(ctx, fr, px, py, sc, o = {}) {
  const im = imgs[fr.clip]; if (!im || !meta) return false;
  const a = meta.anims[fr.clip], w = meta.w, h = meta.h, k = sc * meta.scale;
  const col = fr.f % a.cols, row = Math.floor(fr.f / a.cols), p = a.pts[fr.f];
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.filter) ctx.filter = o.filter;
  ctx.translate(px, py); if (o.rot) ctx.rotate(o.rot);
  ctx.scale(fr.mirror ? -k : k, k);
  ctx.drawImage(im, col * w, row * h, w, h, -p[0], -p[1], w, h);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'lighter';
  if (o.eye > 0) glow(ctx, p[2] - p[0], p[3] - p[1], 9, o.eyeCol || '255,70,50', 0.7 * o.eye);
  if (o.lamp > 0) glow(ctx, 0, 0, 18, o.lampCol || '255,236,190', 0.65 * o.lamp);
  ctx.restore();
  return true;
}
function glow(ctx, x, y, r, rgb, a) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
