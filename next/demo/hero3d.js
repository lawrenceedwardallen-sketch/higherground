// Characters rendered from rigged 3D models (Law's turnarounds → Meshy →
// Blender), packed one strip per animation (next/art/<name>/). A sprite set
// loads them; pick functions choose a frame from a character's state; states
// without frames (rope, climbing, swimming...) fall back to the old drawing.
export function spriteSet(name, M_PER_STAND = 1.90) {
  const dir = `../art/${name}/`;
  const set = { meta: null, img: {}, loaded: 0, wanted: 0, mPerStand: M_PER_STAND, started: false };
  set.load = (v) => {
    if (set.started) return;
    set.started = true;
    fetch(`${dir}hero3d.json?v=${v}`).then((r) => r.json()).then((m) => {
      set.meta = m;
      for (const n of Object.keys(m.anims)) {
        set.wanted += 1;
        const i = new Image(); i.onload = () => { set.loaded += 1; }; i.src = `${dir}${n}.webp?v=${v}`; set.img[n] = i;
      }
    });
  };
  set.ready = () => !!set.meta && set.wanted > 0 && set.loaded === set.wanted;
  // Draw at the current transform: origin at the feet, facing right, `height` world units tall.
  set.draw = (ctx, fr, height) => {
    const m = set.meta, k = height / m.standH;
    const c = m.cols || 1e9;
    ctx.drawImage(set.img[fr.name], (fr.f % c) * m.w, Math.floor(fr.f / c) * m.h, m.w, m.h, -m.ax * k, -fr.anchorY * k, m.w * k, m.h * k);
  };
  return set;
}

export const hero = spriteSet('hero3d');
export const scientist = spriteSet('scientist');

// The speed each cycle was animated at (metres a second), so planted feet don't slide.
const CYCLE_MPS = { Walk_Loop: 0.99, Jog_Fwd_Loop: 6.0 };

export function createState() { return { anim: 'Idle_Loop', t: 0, prev: 'ground', air: 0, land: -1 }; }

function advance(set, st, want, dt, rate, from) {
  const anims = set.meta.anims;
  if (want !== st.anim) {
    // Walk and run share a stride phase, so switching keeps the feet in step.
    const shared = (want === 'Walk_Loop' || want === 'Jog_Fwd_Loop') && (st.anim === 'Walk_Loop' || st.anim === 'Jog_Fwd_Loop');
    const phase = shared ? (st.t * anims[st.anim].fps / anims[st.anim].n) % 1 : 0;
    st.anim = want; st.t = shared ? phase * anims[want].n / anims[want].fps : from / anims[want].fps;
  } else st.t += dt * rate;
  const a = anims[want];
  const f = Math.floor(st.t * a.fps);
  return { name: want, f: a.loop ? f % a.n : Math.min(a.n - 1, f), a };
}

function strideRate(set, want, speed, height, cap) {
  return Math.min(cap, speed / (CYCLE_MPS[want] * height / set.mPerStand));
}

// The hero: which frame to show now, or null for states with no frames.
export function pick(st, h, g, dt, RIG_H) {
  const set = hero;
  if (!set.ready()) return null;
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
      rate = strideRate(set, want, sp, RIG_H, g.walking ? 1.8 : 1.3);
    }
  }
  st.prev = h.state === 'ground' ? 'ground' : h.state;
  const fr = advance(set, st, want, dt, rate, from);
  // On the ground the soles sit on the floor line; in the air the lowest
  // pixel (her feet) sits where her feet are.
  return { name: fr.name, f: fr.f, anchorY: inAir ? fr.a.bottom[fr.f] : set.meta.ground };
}

// The scientist on her feet: standing, walking, hurrying. speed is world px/s.
export function pickWalker(set, st, speed, dt, height) {
  if (!set.ready()) return null;
  let want = 'Idle_Loop', rate = 1;
  if (speed > 10) {
    want = speed < 70 ? 'Walk_Loop' : 'Jog_Fwd_Loop';
    rate = strideRate(set, want, speed, height, want === 'Walk_Loop' ? 1.8 : 1.3);
  }
  const fr = advance(set, st, want, dt, rate, 0);
  return { name: fr.name, f: fr.f, anchorY: set.meta.ground };
}
