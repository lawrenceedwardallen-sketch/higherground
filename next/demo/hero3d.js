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
  // Close-ups (a conversation): the idle clips at twice the pixels (pack_close.py), loaded only while one's on, then let go.
  set.hd = {}; set.hdOn = false;
  set.loadHD = (v) => {
    set.hdOn = true;
    if (!set.meta || Object.keys(set.hd).length) return;
    for (const [n, a] of Object.entries(set.meta.anims)) if (a.hd) { const i = new Image(); i.src = `${dir}${n}@hd.webp?v=${v}`; set.hd[n] = i; }
  };
  set.dropHD = () => { set.hdOn = false; for (const i of Object.values(set.hd)) i.src = ''; set.hd = {}; };
  set.ready = () => !!set.meta && ['Idle_Loop', 'Walk_Loop'].every((n) => set.loadedImg(n));   // the rest fill in as they arrive (the old drawing covers them till then)
  // Draw at the current transform: origin at the feet, facing right, `height` world units tall.
  // fr.ax/fr.anchorY: the sprite pixel that goes on the origin (default: her centre line, at her feet).
  set.draw = (ctx, fr, height) => {
    const m = set.meta, k = height / m.standH, ax = fr.ax ?? m.ax;
    const a = m.anims[fr.name];
    if (m.perClip) {
      // Each clip has its own frame box (bx, by in the cell's px; bw x bh in the sheet, scaled by sc):
      // a phone keeps every sheet unpacked on its graphics chip, so no empty margins (repack_sprites.py).
      const hi = set.hdOn && a.hd && set.hd[fr.name];
      if (hi && hi.complete && hi.naturalWidth) {   // the close-up sheet: the same box, twice the pixels, half the frames
        const q = a.hd, f = Math.min(q.n - 1, Math.floor((fr.f * q.n) / a.n));
        ctx.drawImage(hi, (f % q.cols) * q.bw, Math.floor(f / q.cols) * q.bh, q.bw, q.bh, (a.bx - ax) * k, (a.by - fr.anchorY) * k, (q.bw / q.sc) * k, (q.bh / q.sc) * k);
        return;
      }
      const c = a.cols, sc = m.sc;
      ctx.drawImage(set.img[fr.name], (fr.f % c) * a.bw, Math.floor(fr.f / c) * a.bh, a.bw, a.bh, (a.bx - ax) * k, (a.by - fr.anchorY) * k, (a.bw / sc) * k, (a.bh / sc) * k);
      return;
    }
    const c = m.cols || 1e9;
    ctx.drawImage(set.img[fr.name], (fr.f % c) * m.w, Math.floor(fr.f / c) * m.h, m.w, m.h, -ax * k, -fr.anchorY * k, m.w * k, m.h * k);
  };
  set.has = (n) => !!(set.meta && set.meta.anims[n]);
  set.loadedImg = (n) => !!(set.img[n] && set.img[n].complete && set.img[n].naturalWidth);
  set.pt = (n, f, which) => { const p = set.meta.anims[n].pts && set.meta.anims[n].pts[which]; return p ? p[Math.min(p.length - 1, f)] : null; };
  return set;
}

export const hero = spriteSet('hero3d');
export const scientist = spriteSet('scientist');

// The speed each cycle was animated at (metres a second), so planted feet don't slide.
const CYCLE_MPS = { Walk_Loop: 0.99, Jog_Fwd_Loop: 6.0 };
// How far each climbing cycle goes (metres), measured from the clips, so her
// hands and feet keep pace with how fast she actually climbs.
const RISE = { LadderClimb_Loop: 0.536, WallUp_Loop: 1.158, WallDown_Loop: 0.962, RopeClimb_Loop: 0.531 };   // (the scientist's: within a few % of hers)
// Run a climbing loop at the speed she's moving (world px/s, + up, - down).
function climbFrame(set, st, want, speed, dt, height) {
  const a = set.meta.anims[want], dur = a.n / a.fps;
  const perCycle = (RISE[want] || 0.5) * height / set.mPerStand;
  if (st.anim !== want) { st.anim = want; st.t = 0; }
  st.t += dt * (speed / perCycle) * dur;
  st.t = ((st.t % dur) + dur) % dur;
  return { name: want, f: Math.floor(st.t * a.fps) % a.n, a };
}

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

// One-shot clips played by progress (0..1) rather than time.
function byProgress(set, st, want, u) {
  const a = set.meta.anims[want];
  st.anim = want; st.t = 0;
  return { name: want, f: Math.max(0, Math.min(a.n - 1, Math.floor(u * a.n))), a };
}
function anchored(set, fr, which, at, extra = {}) {
  const p = set.pt(fr.name, fr.f, which);
  if (!p) return null;
  return { name: fr.name, f: fr.f, ax: p[0], anchorY: p[1], at, ...extra };
}

// The hero: which frame to show now, or null for states with no frames (the
// old rig draws those). P is the physics tuning (S.P). Result: name, frame,
// the sprite pixel to pin (ax, anchorY), and where: at = [x, y] in the world,
// or none for her feet; rot turns her about that point.
export function pick(st, h, g, dt, RIG_H, P) {
  const set = hero;
  if (!set.ready()) return null;
  const centre = [h.x, h.y];
  const was = st.prev; st.prev = h.state;
  if (h.state !== 'climb') st.cy = null;
  // Hit by a drone: a flinch, on her feet.
  if (h.hurtT > 0 && !(st.hurt > 0) && h.state === 'ground') st.hit = 0;
  st.hurt = h.hurtT;
  if (st.hit != null) { st.hit += dt; if (st.hit > 0.35 || h.state !== 'ground') st.hit = null; }
  if (st.hit != null && set.has('Hit_Chest')) { const fr = byProgress(set, st, 'Hit_Chest', st.hit / 0.35); return { ...fr, anchorY: set.meta.ground }; }

  if (h.state === 'caught') { const fr = byProgress(set, st, 'Hit_Chest', 1); return { ...fr, anchorY: set.meta.ground }; }
  if (h.state === 'swim') {
    const want = Math.abs(h.vx) > 30 ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop';
    return anchored(set, advance(set, st, want, dt, 1, 0), 'pelvis', [h.x, h.y + 4]);
  }
  if (h.state === 'climb' && h.wall) {
    // Up or down a wall or ladder: the cycle runs as fast as she climbs, and stops when she does.
    // (The climb moves her by position, not velocity, so her speed comes from how far she moved.)
    const vy = st.cy != null && dt > 0 ? (h.y - st.cy) / dt : 0; st.cy = h.y;
    st.cv = st.cv == null ? vy : st.cv + (vy - st.cv) * Math.min(1, dt * 12);
    const down = st.cv > 5;
    const want = h.wall.ladder ? 'LadderClimb_Loop' : (down ? 'WallDown_Loop' : 'WallUp_Loop');
    const speed = h.wall.ladder ? -st.cv : Math.abs(st.cv);   // down a ladder: the climb played backwards
    const fr = climbFrame(set, st, want, Math.abs(st.cv) < 3 ? 0 : speed, dt, RIG_H);
    if (h.wall.ladder) {   // on a ladder she's seen from behind, centred on it
      const lx = h.wall.x0 != null && h.wall.x1 != null ? (h.wall.x0 + h.wall.x1) / 2 : h.wall.x;
      return anchored(set, fr, 'pelvis', [lx, h.y], { face: 1 });
    }
    return anchored(set, fr, 'pelvis', centre);
  }
  if (h.state === 'mantle' && h.mantle) {
    const m = h.mantle, u = Math.min(1, m.t / Math.max(1e-3, m.dur));
    if (h.boostLift != null) { const fr = byProgress(set, st, 'BarHang_Loop', 0.2); return { ...fr, anchorY: fr.a.bottom[fr.f] }; }   // lifted, reaching up
    const fr = byProgress(set, st, 'ClimbUp_1m_RM', u);
    return { ...fr, anchorY: fr.a.bottom[fr.f] };
  }
  if (h.rope || h.zip) {
    // On the rope: hands on it, hanging away from where it's tied, turned along it.
    const an = h.rope || h.zip, climbing = h.rope && st.ropeLen != null && Math.abs(h.rope.len - st.ropeLen) > 0.5;
    st.ropeLenWas = st.ropeLen ?? (h.rope ? h.rope.len : 0); st.ropeLen = h.rope ? h.rope.len : null;
    const want = climbing ? 'RopeClimb_Loop' : 'RopeHang_Loop';
    const fr = climbing ? climbFrame(set, st, want, (st.ropeLenWas - h.rope.len) / Math.max(dt, 1e-3), dt, RIG_H) : advance(set, st, want, dt, 1, 0);
    const hands = [h.x, h.y - P.handUp];
    const hp = set.pt(want, fr.f, 'hands'), pv = set.pt(want, fr.f, 'pelvis');
    const face = h.face || 1, sprite = Math.atan2((pv[0] - hp[0]) * face, pv[1] - hp[1]);
    const rope = Math.atan2(h.x - an.x, h.y - P.handUp - an.y);
    return anchored(set, fr, 'hands', hands, { rot: sprite - rope });
  }
  if (h.parasol && h.state === 'air') {
    const fr = advance(set, st, 'BarHang_Loop', dt, 1, 0);
    return anchored(set, fr, 'hands', [h.x + (h.face || 1) * 3, h.y - P.handUp - 6]);
  }
  if (h.state === 'ground' && h.roll) { const fr = byProgress(set, st, 'Roll', h.roll.t / P.rollTime); return { ...fr, anchorY: set.meta.ground }; }
  if (h.state === 'ground' && h.slide && set.has('BellySlide')) {
    // Running + ▼: a head-first dive onto her belly, sliding, coming to rest flat (at its own pace, held there).
    const a = set.meta.anims.BellySlide;
    st.anim = 'BellySlide'; st.prone = true;
    const f = Math.min(Math.floor(h.slide.t * a.fps), Math.floor(a.n * 0.6));
    return { name: 'BellySlide', f, anchorY: a.bottom[f] };   // (lowest point on the floor: the clip lies higher than it stands)
  }
  if (h.state === 'ground' && h.crouch && set.has('Crawl_Loop')) {
    // Flat on her belly: the army crawl, as fast as she's going (held still when she stops).
    st.prone = true;
    const fr = advance(set, st, 'Crawl_Loop', dt, Math.min(2.2, Math.abs(h.vx) / 28), 0);
    return { name: fr.name, f: fr.f, anchorY: Math.max(...fr.a.bottom) };   // one floor line for the whole cycle, so she doesn't bob
  }
  if (st.prone && h.state === 'ground' && !h.crouch) { st.prone = false; st.getUp = 0; }   // up off her belly
  if (h.state !== 'ground') { st.prone = false; st.getUp = null; }
  if (st.getUp != null && set.has('LayToIdle')) {
    st.getUp += dt;
    if (st.getUp > 0.45 || Math.abs(h.vx) > 60) st.getUp = null;
    else { const fr = byProgress(set, st, 'LayToIdle', 0.35 + 0.65 * st.getUp / 0.45); return { ...fr, anchorY: set.meta.ground }; }
  }
  if (h.state === 'ground' && h.hook && !h.rope) {    // throwing the hook from her feet
    const fr = byProgress(set, st, 'OverhandThrow', 0.35 + 0.45 * Math.min(1, h.hook.t / Math.max(1e-3, h.hook.dur)));
    return { ...fr, anchorY: set.meta.ground };
  }
  const onGround = h.state === 'ground' || h.state === 'perch';
  const inAir = h.state === 'air';
  if (!onGround && !inAir) return null;
  let want, rate = 1, from = 0;
  if (inAir) {
    if (was !== 'air') st.air = 0;
    st.air += dt;
    if (st.air < 0.32 && h.vy < 0) { want = 'Jump_Start'; from = 10; }   // her take-off stretch (skip the crouch: she's already up)
    else want = 'Jump_Loop';
    st.land = -1;
  } else {
    const sp = h.state === 'perch' ? 0 : Math.abs(h.vx);
    if (was === 'air') st.land = 0;
    if (st.land >= 0) st.land += dt;
    if (st.land >= 0 && (st.land > 0.5 || (sp > 40 && st.land > 0.12))) st.land = -1;
    if (st.land >= 0) { want = 'Jump_Land'; from = 8; rate = 1.5; }
    else if (sp < 12) want = g.talking ? 'Idle_Talking_Loop' : 'Idle_Loop';
    else {
      want = g.walking ? 'Walk_Loop' : 'Jog_Fwd_Loop';
      rate = strideRate(set, want, sp, RIG_H, g.walking ? 1.8 : 1.3);
    }
  }
  const fr = advance(set, st, want, dt, rate, from);
  // On the ground the soles sit on the floor line; in the air the lowest
  // pixel (her feet) sits where her feet are.
  return { name: fr.name, f: fr.f, anchorY: inAir ? fr.a.bottom[fr.f] : set.meta.ground };
}

// The scientist on her feet: standing, walking, hurrying. speed is world px/s.
export function pickWalker(set, st, speed, dt, height, idle = 'Idle_Loop', carry = false) {
  if (!set.ready()) return null;
  let want = idle, rate = 1;
  if (speed > 10) {
    want = carry ? 'Walk_Carry_Loop' : speed < 110 ? 'Walk_Loop' : 'Jog_Fwd_Loop';
    rate = carry ? Math.min(1.8, speed / 60) : strideRate(set, want, speed, height, want === 'Walk_Loop' ? 1.8 : 1.3);
  } else if (carry) { want = 'Walk_Carry_Loop'; rate = 0; }
  if (!set.has(want)) want = 'Idle_Loop';
  const fr = advance(set, st, want, dt, rate, 0);
  return { name: fr.name, f: fr.f, anchorY: set.meta.ground };
}
// The scientist's other moves, pinned where the game puts her.
export function pickFriend(set, st, f, dt, ctx) {
  if (!set.ready()) return null;
  if (f.pose === 'stoop') { const fr = byProgress(set, st, 'PickUp_Table', Math.min(1, f.poseK / 0.7) * 0.6); return { ...fr, anchorY: set.meta.ground }; }
  if (f.pose === 'pour') { const fr = byProgress(set, st, 'Interact', Math.min(1, f.poseK / 0.4) * 0.5); return { ...fr, anchorY: set.meta.ground }; }
  if (f.state === 'lowering') {
    // Sat on the edge, then turned to the wall and climbing down it as she lowers, then dropping the last bit.
    const L = f.lower || {}, wall = Math.sign((L.ex ?? f.x) - f.x) || -(f.face || 1);
    const vy = st.cy != null && dt > 0 ? (st.cy - f.y) / dt : 0; st.cy = f.y;
    if (f.pose === 'sit') return anchored(set, advance(set, st, 'Sitting_Idle_Loop', dt, 1, 0), 'pelvis', [f.x, ctx.edgeY]);
    if (f.pose === 'hang') return anchored(set, advance(set, st, 'WallDown_Loop', dt, 1.3, 0), 'pelvis', [f.x, f.y - ctx.height * 0.45], { face: wall });   // (her own pace: the drop is short, matching it froze her)
    const fr = byProgress(set, st, 'FallFromBar', Math.min(1, Math.max(0, (f.poseK - 0.75) / 0.25)) * 0.85);
    return { name: fr.name, f: fr.f, anchorY: fr.a.bottom[fr.f], face: wall };
  }
  if (f.state === 'boosting') {
    // Hands cupped low, then the heave: the pick-up clip run by how far the boost has got.
    const fr = byProgress(set, st, 'PickUp_Table', 0.25 + 0.5 * Math.min(1, ctx.boostU || 0));
    return { ...fr, anchorY: set.meta.ground };
  }
  if (f.state === 'climbing') {
    const vy = st.cy != null && dt > 0 ? (st.cy - f.y) / dt : 0; st.cy = f.y;
    const fr = climbFrame(set, st, 'LadderClimb_Loop', vy, dt, ctx.height);
    // From behind, centred on the ladder (f.x), her hips at her height on it.
    return anchored(set, fr, 'pelvis', [f.x, f.y - ctx.height * 0.52], { face: 1 });
  }
  st.cy = null;
  return null;
}
