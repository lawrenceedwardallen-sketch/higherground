// The 3D-rendered hero (test): side-view frames rendered in Blender from a
// rigged model, packed one strip per animation (next/art/hero3d). This picks
// a frame from her physics state and draws it; states it has no frames for
// (rope, climbing, swimming...) fall back to the cutout rig.
const DIR = '../art/hero3d/';
let meta = null;
const img = {};
let loaded = 0, wanted = 0;

export function load(v) {
  fetch(`${DIR}hero3d.json?v=${v}`).then((r) => r.json()).then((m) => {
    meta = m;
    for (const n of Object.keys(m.anims)) {
      wanted += 1;
      const i = new Image(); i.onload = () => { loaded += 1; }; i.src = `${DIR}${n}.webp?v=${v}`; img[n] = i;
    }
  });
}
export const ready = () => meta && wanted > 0 && loaded === wanted;

// Her walk and run speeds in the game (world px/s) against the speed each
// cycle was animated at, so the planted foot doesn't slide.
const M_PER_STAND = 1.90;     // her height in metres, hood up
const CYCLE_MPS = { Walk_Loop: 0.99, Jog_Fwd_Loop: 6.0 };

export function createState() { return { anim: 'Idle_Loop', t: 0, prev: 'ground', air: 0, land: -1 }; }

// Which frame to show now. Returns null for states with no frames.
export function pick(st, h, g, dt, RIG_H) {
  if (!ready()) return null;
  const pxPerM = RIG_H / M_PER_STAND;
  const onGround = h.state === 'ground' && !h.slide && !h.roll && !h.crouch;
  const inAir = h.state === 'air' && !h.rope && !h.zip && !h.parasol;
  if (!onGround && !inAir) { st.prev = h.state; return null; }
  let want, rate = 1, from = 0;
  if (inAir) {
    if (st.prev !== 'air') st.air = 0;
    st.air += dt;
    if (st.air < 0.32 && h.vy < 0) { want = 'Jump_Start'; from = 5; }   // her take-off stretch (skip the crouch: she's already up)
    else want = 'Jump_Loop';
    st.land = -1;
  } else {
    const sp = Math.abs(h.vx);
    if (st.prev === 'air') st.land = 0;
    if (st.land >= 0) st.land += dt;
    if (st.land >= 0 && (st.land > 0.5 || (sp > 40 && st.land > 0.12))) st.land = -1;
    if (st.land >= 0) { want = 'Jump_Land'; from = 4; rate = 1.5; }
    else if (sp < 12) want = 'Idle_Loop';
    else {
      want = g.walking ? 'Walk_Loop' : 'Jog_Fwd_Loop';
      rate = Math.min(g.walking ? 1.8 : 1.3, sp / (CYCLE_MPS[want] * pxPerM));
    }
  }
  st.prev = h.state === 'ground' ? 'ground' : h.state;
  if (want !== st.anim) {
    // Walk and run share a stride phase, so switching keeps her feet in step.
    const shared = (want === 'Walk_Loop' || want === 'Jog_Fwd_Loop') && (st.anim === 'Walk_Loop' || st.anim === 'Jog_Fwd_Loop');
    const phase = shared ? (st.t * meta.anims[st.anim].fps / meta.anims[st.anim].n) % 1 : 0;
    st.anim = want; st.t = shared ? phase * meta.anims[want].n / meta.anims[want].fps : from / meta.anims[want].fps;
  } else st.t += dt * rate;
  const a = meta.anims[want];
  let f = Math.floor(st.t * a.fps);
  f = a.loop ? f % a.n : Math.min(a.n - 1, f);
  // On the ground her soles sit on the floor line; in the air the lowest
  // pixel (her feet) sits where her feet are.
  const anchorY = inAir ? a.bottom[f] : meta.ground;
  return { name: want, f, anchorY };
}

// Draw at the current transform: origin at her feet, facing right, in world units.
export function draw(ctx, fr, RIG_H) {
  const k = RIG_H / meta.standH;
  ctx.drawImage(img[fr.name], fr.f * meta.w, 0, meta.w, meta.h, -meta.ax * k, -fr.anchorY * k, meta.w * k, meta.h * k);
}
