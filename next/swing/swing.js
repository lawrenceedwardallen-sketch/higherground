// Swing prototype: the grappling-hook physics and the course rules.
// Pure logic, no DOM, so it runs in Node for tests.
// World units are pixels at zoom 1; x runs right, y runs DOWN. The water
// starts at y = 0 (everything above it has negative y); a level can make
// it rise in surges (g.waterY is where it is now).
//
// A level is { platforms, props, cover, drones, survivor, start, ... } and
// may also have:
//   blocks: free boxes { x, y, w, h, surf?, kind? } (floors, ceilings,
//     walls, beams): stood on, bumped into from below, climbed if tall.
//   platform.float: a raft or boat that rides the water (free: how far it
//     sits above it); platform.bottom: where a building's body ends.
//   surf: 'nohook' (the hook clinks off; can't be climbed) or 'rotten'
//     (holds one swing, then snaps).
//   block.deco: scenery only (drawn, never touched).
//   block.opaque: the hook can't go through it (indoor floors, walls and
//     roofs). Everywhere else the hook goes past anything in the way.
//   water: { y, surges: [{ when, to, rate, rushTo?, rush? }] }: each surge
//     starts when she first reaches `when` ({ x } = gets that far right,
//     { y } = gets that high, or a rect { x0, y0, x1, y1 }), in order, and
//     raises the water to `to` at `rate` px/s (first racing up to rushTo at
//     `rush` px/s, if given, so it can catch up with her). Between surges
//     the water waits.
//   checkpoints: [{ x0, y0, x1, y1, x, y }]: walking in saves (x, y).
//   swimTime: seconds before the water hands her back (default P.swimTime).
// Checkpoints remember the water too, so going back to one puts the water
// back where it was then.

export const P = {
  gravity: 1500,
  maxRope: 550,        // how far the hook reaches (Law's setting)
  minRope: 34,
  swingAssist: 260,    // extra push along the swing in the way she's already moving (keeps arcs lively)
  launch: 380,         // shot from a roof: the yank that lifts her off her feet into the swing
  clearReel: 520,      // a rope that would drag her through the water shortens itself this fast
  waterPull: 600,      // hooked from the water: the rope hauls her out this fast
  maxSpeed: 1100,      // nothing goes faster than this
  pick: 56,            // a touch this close to something solid counts as on it (forgiving: a thumb isn't precise)
  zipSpeed: 1000,
  glideFall: 130,      // parasol open: she sinks no faster than this (px/s)
  glideCatch: 12,       // how quickly the parasol takes her fall down to that (per second)
  glideDrag: 0.8,     // parasol open: sideways speed lost per second (a little)
  glideSteer: 1600,     // parasol open: ◀ ▶ push (px/s²), strong enough to turn round mid-air
  glideSpeed: 420,     // parasol open: ◀ ▶ steer her up to this sideways speed
  glideDive: 2.4,      // parasol open, ▼: sinks this many times faster
  tautAbove: 0,
  catchKeep: 0.7,      // when the rope catches, how much of the speed along it is turned into swing (1 = none lost)
  ropeGive: 0.65,      // how much the rope gives as it catches (0 = rigid, snaps; higher = softer)        // above the anchor the rope holds its length (1) or goes slack (0)      // hooking something below her zips her down to it this fast
  jumpOff: 430,        // jump while on the rope: let go and spring up
  waterLeap: 560,      // jump while swimming: leap out of the water
  hookSpeed: 9000,     // how fast the hook flies out (about 60 ms at full reach: no dead beat before it bites)
  releaseBoost: 1.05,  // speed kept when letting go of a swing
  releaseLift: 80,    // a pop upward on release
  releaseForward: 120, // and a push forward, the way she's going
  airDrag: 0.04,       // per second
  airSlow: 0.75,       // in the air (not on the rope) she moves at this fraction of normal speed: same arcs, more hang time
  airBrake: 0.8,       // free flight (not on the rope): sideways speed lost per second, so a fling has a strong start and a short tail
  hopUp: 470,          // jump
  walk: 175,           // running speed on a roof
  walkAccel: 2400,
  walkFriction: 10,    // per second on a roof with no input
  airControl: 380,     // sideways push in the air (px/s²)
  pump: 620,           // push along the swing while holding a direction on the rope
  halfW: 9, halfH: 22, // body box (center to edge)
  handUp: 26,          // hand is this far above the body center
  swimSpeed: 150,
  shimmySpeed: 70,     // sideways along a building's front
  crawlSpeed: 60,      // crawling (down low on a roof)
  crouchDrop: 30,      // prone, her top is this much lower (standing she's 44 tall; prone 14)
  slideSpeed: 340,     // running + ▼: she slides at least this fast, then slows into a crawl
  slideFriction: 1.8,  // per second while sliding
  rollWindow: 0.3,     // ▼ this soon before landing (or held): she rolls out of it, silent, keeping her speed
  rollTime: 0.42,
  downTapGap: 0.3,     // seconds between two ▼ taps that count as a double tap (climb down)
  climbSpeed: 55,      // up a wall or pole, holding toward it
  mantleTime: 0.7,     // the pull-up over a roof edge
  stepUp: 14,          // a ledge this low she walks up (no jump): steps built from the art
  wallJumpX: 360, wallJumpY: 480,  // jump off a wall
  perchLeapX: 330, perchLeapY: 560,   // leaping off the top of a pole
  swimTime: 10,         // seconds in the water before she's pulled back to the checkpoint
  rain: 0.45,          // weather: how hard it rains, 0–1 (drawn by the renderer; levels can set it)
  climbOut: 46,
  reelIn: 140, reelOut: 180,   // up and down on the rope        // a platform this close above the water can be climbed onto
  breath: 5,           // seconds she can stay under a flooded ceiling
  coldTime: 2.7,       // data levels: seconds of swimming that use up all her heat (twice as fast since health split off: Law); empty, she starts losing health
  healTime: 90,        // seconds for health to refill from empty: only while her heat is full and she's calm (standing, walking, crawling, climbing, perched)
  numbTime: 4,         // seconds of empty heat that take her health from full to nothing
  numbSwim: 0.5,       // empty heat: her swimming slows to this
  walkSlow: 0.5,       // walking (the d-pad's inner arrows): this much of her running speed
  warmTime: 3,
  parasolOn: true,     // a level can take the parasol away (she hasn't got it yet)
  hookBuildings: true, // a level can stop the hook pulling her up buildings (the first hook: she climbs)
  deadlyFall: 380,     // data levels: falling further than this onto something solid sends her back (water is safe)
  ledgeCatch: true,
  boostUp: 720,        // (old: the friend's boost as a launch speed)
  boostTime: 1.35,
  ladderLower: 1.2,
  friendClimb: 60,
  friendWalk: 62,      // px/s: the scientist's walk (her walk clip at its own stride)
  friendRun: 185,      // px/s: her run, when she's fallen well behind
  friendHurryGap: 230, // px behind her that sets the scientist running (she walks again at 40% of it)     // px/s: the scientist up a ladder or rope (was 120: she looked to float up)    // she lowers the ladder: this long before he starts up it     // the friend's boost: into his hands, heaved up the wall, pull up over the edge (seconds)
  climbFronts: true,   // data levels: building fronts are climbing faces (a level can say ladders and fire escapes only)    // a jump that comes up just short: her hands catch the roof edge and she pulls up
  oneHook: false,      // the first hook (a level can turn this on): after a swing she must touch something before it fires again; the second hook lifts it
  wadeSpeed: 105,      // walking through water over the road (her feet under the surface)
  sprayCold: 1.0,      // under a running sprinkler: heat drains as fast as swimming (Law: 20% colder than 1.2)
  wadeCold: 4,         // wading drains heat this many times slower than swimming         // seconds on a roof (or climbing) to warm back up from nothing
  loudLand: 750,       // landing faster than this (px/s down) makes a noise drones hear
  rotHold: 1.4,        // seconds a rotten anchor holds before it snaps
};

export const DRONE = {
  coneLen: 330,
  coneHalf: 0.3,       // radians either side of the beam
  sweep: 0.55,         // radians the beam swings either side of straight down
  sweepRate: 0.9,      // sweeps per second (radians of phase)
  spot: 1.2,           // seconds in the light before she's caught (the beam locks on and follows)
  forget: 1.2,         // how fast that fills back down
  speed: 60,
  respawn: 10,         // seconds a yanked drone stays down
  stun: 2.5,           // data levels: seconds a hooked drone's light is out (then it searches where she was)
  search: 4,           // seconds a suspicious drone searches a spot it glimpsed her or heard a noise
  fireDelay: 0.4,      // data levels: seconds after it locks on before the first shot
  fireEvery: 0.85,     // seconds between shots
  shotSpeed: 520,      // px/s: fast, but she can dodge if she keeps moving
  hitDamage: 0.25,     // of her health, per hit
  spread: 0.05,        // radians of wobble in its aim
  // A level can set any drone's every, damage, aim2 (0–1: how far it leads her) and spread to make it harder,
  // and how well it finds her: cone (length), width (half-angle), spot (seconds to lock on), edge, hear (× noise range),
  // searchTime, sweepRate, speed. Table in docs/design.md.
  body: 44,            // px from its lamp back to the middle of its shell (the drone is 144 px long with its tail)
  wakeR: 650,          // a drone locked on to her wakes sleepers this close to it (Law: an angry drone nearby wakes them)
  edge: 0.7,           // the outer part of the beam (this fraction of its half-angle, or past 85% of its length) only glimpses her
};

// ---------- the course ----------
// Props carry anchors at fractions of their size: (fx, fy) from the
// top-left of the sprite. h is the world height of the whole prop; its base
// sits sink px below the water.
// boxes are the solid parts a shot can stick to, as [fx0, fy0, fx1, fy1].
export const PROPS = {
  pole: { anchors: [[0.5, 0.06]], aspect: 307 / 380, sink: 20, boxes: [[0.44, 0.03, 0.56, 1], [0.1, 0.05, 0.9, 0.11]] },
  light: { anchors: [[0.33, 0.02]], aspect: 106 / 437, sink: 20, boxes: [[0.2, 0, 0.45, 1], [0.4, 0.06, 1, 0.36]] },
  sign: { anchors: [[0.5, 0.03]], aspect: 244 / 425, sink: 40, boxes: [[0.36, 0, 0.6, 1], [0, 0.16, 1, 0.36]] },
  tree: { anchors: [[0.5, 0.08]], aspect: 340 / 290, sink: 30, boxes: [[0.42, 0.35, 0.58, 1], [0.12, 0.03, 0.88, 0.42]] },
  billboard: { anchors: [[0.12, 0.04], [0.88, 0.04]], aspect: 342 / 261, sink: 30, boxes: [[0.02, 0.02, 0.98, 0.5], [0.08, 0.5, 0.18, 1], [0.82, 0.5, 0.92, 1]] },
  tower: { anchors: [], aspect: 169 / 293, sink: 10, boxes: [[0.12, 0.02, 0.95, 0.6]] },
};

export function course() {
  return {
    length: 4300,
    start: { x: 130, y: -110 },
    // Solid things she can stand on. kind picks the look. A platform's
    // body runs from its top down into the water.
    platforms: [
      { x: -260, w: 440, top: -110, kind: 'brick' },
      { x: 600, w: 220, top: -150, kind: 'plaster' },
      { x: 1040, w: 130, top: -22, kind: 'car' },
      { x: 1380, w: 230, top: -175, kind: 'brick' },
      { x: 1660, w: 150, top: -12, kind: 'raft' },
      { x: 2260, w: 360, top: -96, kind: 'concrete' },
      { x: 2880, w: 130, top: -14, kind: 'boat' },
      { x: 3220, w: 230, top: -185, kind: 'plaster' },
      { x: 3822, w: 112, top: -232, kind: 'tower' },
      // Floating debris: stepping stones in the water.
      { x: 930, w: 70, top: -14, kind: 'crates' },
      { x: 2010, w: 70, top: -14, kind: 'crates' },
      { x: 2700, w: 46, top: -10, kind: 'barrel' },
      { x: 3560, w: 70, top: -14, kind: 'crates' },
    ],
    // Things that block a drone's light (the bus shelter's roof).
    cover: [{ x: 2330, y: -161, w: 190, h: 10 }],
    props: [
      { type: 'pole', x: 370, h: 340 },
      { type: 'light', x: 905, h: 360 },
      { type: 'sign', x: 1210, h: 380 },
      { type: 'tree', x: 1820, h: 350 },
      { type: 'billboard', x: 1990, h: 330 },
      { type: 'pole', x: 2800, h: 350 },
      { type: 'pole', x: 3060, h: 360 },
      { type: 'light', x: 3640, h: 460 },
      { type: 'tower', x: 3875, h: 250 },
    ],
    scenery: [
      { type: 'shelter', x: 2425, base: -96, h: 70 },
      { type: 'wall', x: 2140, base: 8, h: 50 },
      { type: 'car', x: 1105, base: 16, h: 44 },
      { type: 'raft', x: 1735, base: 6, h: 22 },
      { type: 'boat', x: 2945, base: 8, h: 26 },
    ],
    drones: [{ x0: 2150, x1: 2760, y: -345 }],
    survivor: { x: 3880, y: -232 },
  };
}

export function anchorsOf(c) {
  const out = [];
  for (const p of c.props) {
    const spec = PROPS[p.type];
    const w = p.h * spec.aspect;
    const left = p.x - w / 2, topY = spec.sink - p.h;
    for (const [fx, fy] of spec.anchors) out.push({ x: left + fx * w, y: topY + fy * p.h });
  }
  return out;
}

// Everything a shot can stick to, as rects in world space.
export function solidsOf(c) {
  const out = [];
  for (const p of c.platforms) out.push({ x0: p.x, y0: p.top, x1: p.x + p.w, y1: p.float ? p.top + (p.depth ?? 24) : 0, ledge: true, surf: p.surf, plat: p });
  for (const p of c.props) {
    const spec = PROPS[p.type];
    const w = p.h * spec.aspect, left = p.x - w / 2, topY = spec.sink - p.h;
    for (const [a, b, cc, d] of spec.boxes) out.push({ x0: left + a * w, y0: topY + b * p.h, x1: left + cc * w, y1: Math.min(0, topY + d * p.h) });
  }
  for (const r of c.cover) if (!r.shade) out.push({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h });   // (shade: only keeps the drones' light off)
  return out;
}
// Free boxes from the level's blocks. Each is both something to collide
// with and something to hook (its top edge is a ledge).
function blocksOf(c) {
  // Poles (block.post) are for hooking and climbing only: she swings past
  // them, never into them.
  return (c.blocks || []).filter((b) => !b.deco).map((b) => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, ledge: !b.post && !b.canopy, surf: b.surf, kind: b.kind || 'block', opaque: !!b.opaque, ghost: !!b.post || !!b.canopy, block: b }));   // (canopy: a tree's leaves, hooked anywhere, passed through)
}
// Does the line from her hand to a spot pass through anything opaque?
// (Touching the spot's own surface is fine; going through its body isn't.)
export function lineBlocked(g, ox, oy, x, y) {
  const len = Math.hypot(x - ox, y - oy) || 1;
  for (const q of g.boxes) {
    if (!q.opaque || q.broken) continue;
    const hit = segHitsRect(ox, oy, x, y, q, 1.5);
    if (hit && (hit.t1 - hit.t0) * len > 1) return true;
  }
  return false;
}
// Collision boxes: platforms run from their top down into the deep (or to
// their bottom), floating ones are as deep as they are; then the blocks.
function boxesOf(c, blocks) {
  const out = c.platforms.map((p) => ({ x0: p.x, y0: p.top, x1: p.x + p.w, y1: p.float ? p.top + (p.depth ?? 24) : (p.bottom ?? 600), kind: p.kind, surf: p.surf, plat: p }));
  return out.concat(blocks);
}

// First thing a ray from (ox, oy) along (dx, dy) hits within len.
export function raycast(g, ox, oy, dx, dy, len) {
  let best = null;
  for (const r of g.solids) {
    // Slab test.
    let t0 = 0, t1 = len;
    for (const [o, d, lo, hi] of [[ox, dx, r.x0, r.x1], [oy, dy, r.y0, r.y1]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = Infinity; break; } continue; }
      let a = (lo - o) / d, b = (hi - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 > 2 && !r.broken && (!best || t0 < best.t)) best = { t: t0, x: ox + dx * t0, y: oy + dy * t0, solid: r };
  }
  for (const d of g.drones) {
    if (d.down > 0 || d.stun > 0) continue;
    for (const q of [d, droneBody(d)]) {
      const fx = q.x - ox, fy = q.y - oy, t = fx * dx + fy * dy;
      if (t < 0 || t > len) continue;
      if (Math.hypot(fx - dx * t, fy - dy * t) < 30 && (!best || t < best.t)) best = { t, x: d.x, y: d.y, drone: d };
    }
  }
  return best;
}

// ---------- state ----------
export function createGame(c = course()) {
  const blocks = blocksOf(c);
  const g = {
    c, anchors: anchorsOf(c).concat(blocks.filter((b) => b.surf !== 'nohook' && !b.block.noHook).flatMap((b) => [{ x: b.x0, y: b.y0, src: b }, { x: (b.x0 + b.x1) / 2, y: b.y0, src: b }, { x: b.x1, y: b.y0, src: b }])), solids: solidsOf(c).concat(blocks), boxes: boxesOf(c, blocks), mask: null,
    t: 0,
    waterY: c.water?.y ?? 0,
    surge: { k: 0, active: null },
    hero: {
      x: c.start.x, y: c.start.y - P.halfH, vx: 0, vy: 0, face: 1,
      state: 'ground', rope: null, hook: null, swimT: 0, landT: 0,
      checkpoint: { x: c.start.x, y: c.start.y - P.halfH },
      spotted: 0, caughtT: 0, air: P.breath, heat: 1, health: 1,
    },
    drones: c.drones.map((d, i) => ({ ...d, orig: { asleep: !!d.asleep, x: d.startX ?? d.x0 }, sceneDrone: (c.scenes || []).some((q) => q.drone === i), waiting: (c.scenes || []).some((q) => q.drone === i), x: d.startX ?? d.x0, dir: 1, phase: 0, aim: 0, lock: 0, down: 0, fallY: 0, vy: 0, cone: d.cone ?? DRONE.coneLen, stun: 0, search: 0, tx: 0, ty: 0, mood: 'patrol' })),
    finds: (c.collectibles || []).map((q) => ({ ...q, got: false, gotT: 0 })),
    levers: (c.levers || []).map((q) => ({ ...q, on: false, lockT: 0 })),
    items: (c.items || []).map((q) => ({ ...q, got: false, gotT: 0 })), has: {},
    friend: c.friend ? { x: c.friend.x, y: c.friend.y, state: 'waiting', climbT: 0, face: -1 } : null, mini: null,
    noises: [], shots: [], scenes: (c.scenes || []).map((q) => ({ ...q, fired: false, done: false, down: false, downT: 0 })),
    rescued: false,
    dir: 0,
    events: [],
  };
  g.hero.checkpoint.water = snapWater(g);
  applyLevers(g);
  return g;
}

// ---------- the water ----------
function snapWater(g) { return { y: g.waterY, k: g.surge.k, active: g.surge.active && { ...g.surge.active } }; }
function setCheckpoint(g, x = g.hero.x, y = g.hero.y) {
  // In a data level, never save where a drone's light can reach (she'd be
  // caught again and again on coming back).
  if (g.c.water && g.c.drones.some((d) => Math.hypot(x - Math.max(d.x0, Math.min(d.x1, x)), y - d.y) < (d.cone ?? DRONE.coneLen) + 20)) return;
  g.hero.checkpoint = { x, y, water: snapWater(g) };
}
function reached(h, w) {
  if (w.x !== undefined && w.x0 === undefined) return h.x >= w.x;
  if (w.y !== undefined && w.y0 === undefined) return h.y <= w.y;
  return h.x >= w.x0 && h.x <= w.x1 && h.y >= w.y0 && h.y <= w.y1;
}
function stepWater(g, dt) {
  const W = g.c.water, h = g.hero, st = g.surge;
  if (!W) return;
  // Level checkpoints: walking in saves the spot and the water as it is.
  (g.c.checkpoints || []).forEach((cp, i) => {
    // Each one saves once: coming back later with the water higher mustn't
    // save her into a flooded spot.
    g.cpDone = g.cpDone || [];
    if (h.state !== 'caught' && !g.cpDone[i] && reached(h, cp)) { g.cpDone[i] = true; setCheckpoint(g, cp.x, cp.y); }
  });
  while (st.k < W.surges.length && h.state !== 'caught' && reached(h, W.surges[st.k].when)) {
    const sg = W.surges[st.k];
    st.active = { to: sg.to, rate: sg.rate, rushTo: sg.rushTo ?? null, rush: sg.rush ?? 0 }; st.k += 1;
    g.events.push('surge');
  }
  if (st.active) {
    const a = st.active, rushing = a.rushTo !== null && g.waterY > a.rushTo;
    g.waterY = Math.max(rushing ? a.rushTo : a.to, g.waterY - (rushing ? a.rush : a.rate) * dt);
    if (g.waterY <= st.active.to) { st.active = null; g.events.push('calm'); }
  }
  floatAll(g);
}
// Rafts and boats ride the water.
function floatAll(g) {
  for (const b of g.boxes) {
    if (!b.plat || !b.plat.float) continue;
    const p = b.plat, top = g.waterY - (p.free ?? 10), h = g.hero;
    // Whoever stands on it rides with it.
    if (h.state === 'ground' && Math.abs(h.y + P.halfH - b.y0) < 2 && h.x + P.halfW > b.x0 && h.x - P.halfW < b.x1) h.y += top - b.y0;
    p.top = top; b.y0 = top; b.y1 = top + (p.depth ?? 24);
  }
  for (const q of g.solids) if (q.plat && q.plat.float) { q.y0 = q.plat.top; q.y1 = q.plat.top + (q.plat.depth ?? 24); }
}

// ---------- targeting ----------
// Pick the best anchor on the side she's reaching to: in range, above her,
// favouring ones ahead. Drones in reach count too (hooking one yanks it).
export function pickTarget(g, dir) {
  const h = g.hero;
  let best = null, bestScore = -Infinity;
  const consider = (x, y, drone) => {
    const dx = x - h.x, dy = h.y - y;
    const d = Math.hypot(dx, dy);
    if (d > P.maxRope || d < 30) return;
    if (dy < 10) return;                // must be above her
    if (dx * dir < -50) return;         // not well behind
    const score = dx * dir * 0.7 + dy * 0.6 - Math.abs(d - 220) * 0.3 + (drone ? 40 : 0);
    if (score > bestScore) { bestScore = score; best = { x, y, drone: drone || null }; }
  };
  for (const a of g.anchors) if (!(a.src && a.src.broken)) consider(a.x, a.y, null);
  for (const d of g.drones) if (d.down <= 0 && !(d.stun > 0)) consider(d.x, d.y + 22, d);
  return best;
}

// ---------- input ----------
// Three controls: a direction (-1, 0, 1) from the left-hand buttons, a hook
// button (hold to swing, let go to fly) and a jump button.
// The d-pad. dx: -1 left, 1 right. dy: -1 up, 1 down. A fresh press of
// left or right is remembered (tapX) so a wall or pole can turn it into a
// jump that way; holding it doesn't keep jumping.
export function setWalk(g, on) { g.walking = !!on; }   // the d-pad's inner arrows (or Shift): walk, not run
export function setPad(g, dx, dy) {
  const h = g.hero;
  if (dx && dx !== g.dir) g.tapX = dx;
  if (dy > 0 && !(g.vdir > 0)) {
    // A fresh ▼ press. Two within downTapGap: a double tap (climb down).
    if (g.t - (g.downAt ?? -9) < P.downTapGap) { g.downTwice = true; g.downAt = -9; }
    else g.downAt = g.t;
    g.downPress = true;
  }
  g.dir = dx; g.vdir = dy;
  if (dx && h.state !== 'climb') h.face = dx;
}
export function setDir(g, dir) { setPad(g, dir, g.vdir || 0); }
export function hookDown(g) {
  const h = g.hero;
  if (g.rescued || h.state === 'caught') return;
  if (spent(g) || (g.c.hookFrom != null && h.x < g.c.hookFrom - 400)) { g.events.push('spent'); return; }
  h.held = true;
  if (!h.rope && !h.hook) fireHook(g, g.dir || h.face || 1);
}
// Point and shoot: the hook goes exactly where you point, past anything in
// the way. A touch on (or right next to) something solid hooks that spot;
// a touch on empty sky, or out of reach, misses.
// g.mask, when the renderer provides one, is the foreground art itself as
// a grid of solid/empty cells: anything drawn can be hooked. Without it
// (tests), the rough boxes in solidsOf stand in.
export function setMask(g, mask) { g.mask = mask; }
function maskHit(g, wx, wy) {
  const m = g.mask;
  const r = Math.ceil(P.pick / m.cell);
  const ci = Math.floor((wx - m.x0) / m.cell), cj = Math.floor((wy - m.y0) / m.cell);
  let best = null;
  for (let j = cj - r; j <= cj + r; j += 1) {
    if (j < 0 || j >= m.h) continue;
    for (let i = ci - r; i <= ci + r; i += 1) {
      if (i < 0 || i >= m.w || !m.data[j * m.w + i]) continue;
      const x = m.x0 + (i + 0.5) * m.cell, y = m.y0 + (j + 0.5) * m.cell;
      if (y > g.waterY - 2) continue;  // nothing under the water
      const d = Math.hypot(x - wx, y - wy);
      if (d <= P.pick && (!best || d < best.dist)) best = { x, y, dist: d };
    }
  }
  if (!best) return null;
  // On a roof's top edge? Then it's a ledge she can climb onto.
  for (const r2 of g.solids) {
    if (r2.ledge && best.x >= r2.x0 - 4 && best.x <= r2.x1 + 4 && Math.abs(best.y - r2.y0) < 14) { best.ledge = r2; best.y = r2.y0; }
  }
  return best;
}
export function pickAt(g, wx, wy) {
  let best = null;
  for (const d of g.drones) {
    if (d.down > 0 || d.stun > 0) continue;
    const dist = nearDrone(d, wx, wy);
    if (dist < 40 && (!best || dist < best.dist)) best = { x: d.x, y: d.y, dist, drone: d };
  }
  if (g.mask) {
    const m = maskHit(g, wx, wy);
    if (m && (!best || m.dist < best.dist)) best = m;
    return best;
  }
  for (const r of g.solids) {
    if (r.broken) continue;
    const cx = Math.max(r.x0, Math.min(r.x1, wx)), cy = Math.max(r.y0, Math.min(r.y1, wy));
    const dist = Math.hypot(wx - cx, wy - cy);
    if (cy > g.waterY - 2) continue;  // nothing under the water
    // A ledge is its top edge: on something thin, only a touch at the top
    // counts (not its underside).
    const ledge = r.ledge && cy - r.y0 < Math.min(P.pick, (r.y1 - r.y0) / 2) ? r : null;
    if (dist > P.pick) continue;
    // (a tree's leaves are big: a drone, pole or roof near the touch still wins over them)
    const cand = { x: cx, y: cy, dist: dist + (r.block && r.block.canopy ? 36 : 0), ledge, solid: r, nohook: r.surf === 'nohook' };
    // Something hookable near the touch beats something slick nearer to it.
    if (!best || (best.nohook && !cand.nohook) || (best.nohook === cand.nohook && cand.dist < best.dist - 0.5)) best = cand;
  }
  return best;
}
export function shootAt(g, wx, wy) {
  const h = g.hero;
  if (g.rescued || h.state === 'caught' || h.state === 'mantle') return false;
  if (spent(g) || (g.c.hookFrom != null && wx < g.c.hookFrom)) { g.events.push('spent'); return false; }   // (hookFrom: nothing before the first pole can be hooked; she can aim at it from anywhere)
  h.held = true;
  h.rope = null;
  h.parasol = false;   // hooking folds the parasol away
  const ox = h.x, oy = h.y - P.handUp;
  if (wx !== ox) h.face = Math.sign(wx - ox);
  const hit = pickAt(g, wx, wy);
  if (hit && !hit.drone && lineBlocked(g, ox, oy, hit.x, hit.y)) {
    // Indoors: a floor or wall is in the way. The hook thuds into it.
    const a = Math.atan2(hit.y - oy, hit.x - ox), L = Math.min(P.maxRope, Math.hypot(hit.x - ox, hit.y - oy));
    h.hook = { miss: true, x: ox + Math.cos(a) * L, y: oy + Math.sin(a) * L, t: 0, dur: L / P.hookSpeed };
    g.events.push('blocked');
    return false;
  }
  if (hit && hit.solid && hit.solid.block && hit.solid.block.noHook) hit.nohook = true;   // ladders: climbed, not hooked
  if (hit && hit.nohook) {
    // A slick surface: the hook flies there and clinks off.
    const L = Math.min(P.maxRope, Math.hypot(hit.x - ox, hit.y - oy));
    const a = Math.atan2(hit.y - oy, hit.x - ox);
    h.hook = { miss: true, clink: true, x: ox + Math.cos(a) * L, y: oy + Math.sin(a) * L, t: 0, dur: L / P.hookSpeed };
    g.clinkAt = { x: h.hook.x, y: h.hook.y };
    g.events.push('clink');
    return false;
  }
  const leaves = hit && hit.solid && hit.solid.block && hit.solid.block.canopy;
  if (hit && !hit.drone && !leaves && !(g.c.water && isBuilding(hit.solid) && hit.solid.plat)) { const f = onNearFace(g, hit.x, hit.y, ox, oy); if (f) { hit.x = f.x; hit.y = f.y; hit.ledge = null; } }
  if (leaves) {   // leaves out of reach: the hook takes the furthest leaves it reaches, on the line to the touch
    const r = hit.solid, dd = Math.hypot(hit.x - ox, hit.y - oy), L = P.maxRope - 4;
    if (dd > L) { const px = ox + ((hit.x - ox) * L) / dd, py = oy + ((hit.y - oy) * L) / dd; if (px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1) { hit.x = px; hit.y = py; } }
  }
  const d = hit ? Math.hypot(hit.x - ox, hit.y - oy) : Infinity;
  if (!hit || d > P.maxRope) {
    const a = Math.atan2(wy - oy, wx - ox), L = Math.min(P.maxRope, Math.hypot(wx - ox, wy - oy));
    h.hook = { miss: true, x: ox + Math.cos(a) * L, y: oy + Math.sin(a) * L, t: 0, dur: L / P.hookSpeed };
    g.events.push('miss');
    return false;
  }
  h.hook = { x: hit.x, y: hit.y, drone: hit.drone || null, ledge: hit.ledge || null, solid: hit.solid || null, t: 0, dur: d / P.hookSpeed };
  return true;
}

export function hookUp(g) {
  const h = g.hero;
  h.held = false;
  h.hook = null;
  if (h.rope && !TOUCH.includes(h.state)) h.spent = true;   // (one hook: used up until she touches something)
  if (h.rope) letGo(g);
}
export function jump(g) {
  const h = g.hero;
  if (h.state === 'mantle') return;
  if (h.crouch) { if (!roomToStand(g)) return; h.crouch = false; }
  if (h.state === 'air' && !h.rope && !h.zip) {
    if (!P.parasolOn) return;   // she hasn't got it yet
    // In the air: open the parasol (held: see jumpUp).
    h.parasol = true;
    g.events.push('parasol');
    return;
  }
  if (h.rope) {
    // Spring off: let go and kick upward.
    h.rope = null; h.held = false;
    h.vy = Math.min(h.vy, 0) - P.jumpOff; h.state = 'air'; h.kickT = 0.15;
    g.events.push('springoff');
    return;
  }
  if (h.state === 'climb') {
    // The jump button: aimed with left or right if held; otherwise onward
    // past a pole, or away from a wall.
    leapOff(g, g.dir || (h.wall.facade ? h.face || 1 : h.wall.post ? h.wall.side : -h.wall.side));
    return;
  }
  if (h.state === 'perch') {
    // Off the top of a pole: a big leap the way she's facing or aiming.
    const way = g.dir || h.face || 1;
    const k = h.perch && h.perch.ladder ? 0.45 : 1;   // off the top of a ladder: a hop, not the big leap
    h.vx = way * P.perchLeapX * k; h.vy = -P.perchLeapY * (k < 1 ? 0.7 : 1); h.face = way; h.state = 'air'; h.perch = null;
    g.events.push('hop');
    return;
  }
  if (h.state === 'swim') {
    // Leap out of the water.
    h.vy = -P.waterLeap; h.vx += (g.dir || h.face || 1) * 80; h.state = 'air'; h.y -= 6; h.swimT = 0;
    g.events.push('leap');
    return;
  }
  if (h.state !== 'ground') return;
  h.vy = -P.hopUp; h.state = 'air';
  g.events.push('hop');
}
// Letting go of jump closes the parasol.
export function jumpUp(g) { g.hero.parasol = false; }
// The old one-thumb scheme, kept for tests and the keyboard: press = hook
// toward dir, release = let go.
export function press(g, dir) { setDir(g, dir); hookDown(g); }
export function release(g) { setDir(g, 0); hookUp(g); }

function fireHook(g, dir) {
  const h = g.hero;
  const tgt = pickTarget(g, dir);
  if (!tgt) { g.events.push('miss'); h.hook = { miss: true, x: h.x + dir * 120, y: h.y - 140, t: 0, dur: 0.12 }; return; }
  const d = Math.hypot(tgt.x - h.x, tgt.y - h.y);
  h.hook = { x: tgt.x, y: tgt.y, drone: tgt.drone, t: 0, dur: d / P.hookSpeed };
}

// ---------- rope helpers ----------
// The rope swings from its anchor. (Wrapping round corners was tried and
// dropped: the collision boxes don't match the painted shapes closely
// enough, so ropes snagged on things that aren't visibly there.)
export function ropePivot(r) { return r; }
function segHitsRect(ax, ay, bx, by, q, inset = 0.5) {
  // Liang–Barsky against the rect shrunk by `inset`.
  const x0 = q.x0 + inset, x1 = q.x1 - inset, y0 = q.y0 + inset, y1 = q.y1 - inset;
  if (x1 <= x0 || y1 <= y0) return null;
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [pp, qq] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (pp === 0) { if (qq < 0) return null; continue; }
    const r = qq / pp;
    if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return { t0, t1 };
}
// A point inside something solid (the hook hit a wall's painted face):
// the hook bites the face of it that looks toward her instead.
function onNearFace(g, x, y, ox, oy) {
  for (const q of g.solids) {
    if (q.x1 - q.x0 < 40 || q.y1 - q.y0 < 40) continue;   // poles and beams: hook them where you touch
    if (x <= q.x0 + 2 || x >= q.x1 - 2 || y <= q.y0 + 2 || y >= q.y1 - 2) continue;
    const hit = segHitsRect(x, y, ox, oy, q, 0);
    if (!hit) continue;
    // Leaving the rect from inside: t0 is 0, t1 is where it exits.
    const t = hit.t1;
    return { x: x + (ox - x) * t + Math.sign(ox - x) * (Math.abs(ox - x) > 1 ? 1.5 : 0), y: y + (oy - y) * t + Math.sign(oy - y) * 0.5 };
  }
  return null;
}

function attach(g) {
  const h = g.hero, k = h.hook;
  h.hook = null;
  if (k.drone && g.c.water) {
    // Data levels: the hook knocks its light out for a moment; then it
    // comes looking where she was.
    const d = k.drone;
    d.stun = DRONE.stun; d.lock = 0; d.search = 0; d.tx = h.x; d.ty = h.y;
    g.events.push('stun');
    return;
  }
  if (k.drone) {
    // Yank the drone down into the water.
    k.drone.down = DRONE.respawn; k.drone.vy = 300; k.drone.fallY = k.drone.y;
    h.vx += Math.sign(k.drone.x - h.x) * 60;
    g.events.push('yank');
    return;
  }
  // Buildings aren't for swinging: hooked, they pull her in. The top of
  // one: she's pulled onto the roof (sliding up its wall and over if she
  // comes from below). Its side: she's pulled in and grabs the wall.
  // Poles, beams and other thin things are swung from as usual.
  const bld = !!g.c.water && isBuilding(k.solid);   // data levels (the painted course keeps its roof swings)
  if (g.c.water && k.solid && k.solid.block && k.solid.block.post) noise(g, 230, k.x, k.y);   // the hook clanks on metal
  if (bld && !P.hookBuildings && k.y < h.y - 20) {
    // The first hook won't haul her up a building: it slips off. She climbs.
    g.clinkAt = { x: k.x, y: k.y }; g.events.push('clink');
    return;
  }
  if (bld || (k.y > h.y + 10 && k.ledge && k.ledge.x1 - k.ledge.x0 >= 40)) {
    if (h.state !== 'climb' || bld) {
      const top = bld && (k.ledge || Math.abs(k.y - k.solid.y0) < P.pick);
      const side = k.x >= h.x ? 1 : -1;
      h.zip = top || !bld ? { x: k.x, y: (k.ledge || k.solid).y0, ledge: k.ledge || k.solid, t: 0 }
        : k.solid.plat ? { x: k.x, y: k.y, front: true, t: 0 }          // a building's front: to the spot, and hold on
        : { x: k.x, y: k.y, wall: { side, face: side > 0 ? k.solid.x0 : k.solid.x1 }, t: 0 };
      h.state = 'air'; h.wall = null; h.perch = null; h.held = false; h.rope = null;
      g.events.push('zip');
      return;
    }
  }
  const dx = k.x - h.x, dy = k.y - (h.y - P.handUp), d = Math.hypot(dx, dy) || 1;
  // The rope is as long as the shot. If the bottom of that arc would drag
  // her through the water, it will shorten itself smoothly to clear it.
  let floor = g.waterY;   // data levels: the ground right under the anchor too (a branch over a lawn), so the swing never digs in
  if (g.c.water) for (const b of g.boxes) if (b.plat && !b.broken && !b.plat.float && b.x0 <= k.x && b.x1 >= k.x && b.y0 > k.y + 40) floor = Math.min(floor, b.y0);
  const clear = floor - 14 - P.halfH - P.handUp - k.y;
  h.rope = { x: k.x, y: k.y, len: d, target: Math.max(P.minRope, Math.min(d, clear)), ledge: k.ledge || null, t: 0, fromWater: h.state === 'swim', rot: k.solid && k.solid.surf === 'rotten' ? k.solid : null };
  // The roof she swung from doesn't catch her until she's swung clear of it (or she'd land straight back on it).
  if (h.state === 'ground' || h.state === 'perch') h.rope.from = g.boxes.find((b) => b.plat && Math.abs(b.y0 - (h.y + P.halfH)) < 3 && h.x >= b.x0 - 2 && h.x <= b.x1 + 2) || null;
  if (P.bite) { h.vx += dx / d * P.bite; h.vy += dy / d * P.bite; }
  // Shot from a roof: she's pulled off her feet into the swing.
  if (h.state === 'ground' || h.state === 'climb' || h.state === 'perch') { h.vx += dx / d * P.launch; h.vy += dy / d * P.launch; h.y -= 2; }
  if (h.state === 'ground' || h.state === 'swim' || h.state === 'climb' || h.state === 'perch') { h.state = 'air'; h.wall = null; h.perch = null; }
  g.events.push('attach');
}

function letGo(g) {
  const h = g.hero;
  h.rope = null;
  h.vx *= P.releaseBoost; h.vy = h.vy * P.releaseBoost - P.releaseLift;
  const fwd = Math.abs(h.vx) > 20 ? Math.sign(h.vx) : (g.dir || h.face || 1);
  h.vx += fwd * P.releaseForward;
  const sp = Math.hypot(h.vx, h.vy);
  if (sp > P.maxSpeed) { h.vx *= P.maxSpeed / sp; h.vy *= P.maxSpeed / sp; }
  if (h.state === 'swing') h.state = 'air';
  h.kickT = 0.15;
  g.events.push('release');
}

// ---------- step ----------
export function step(g, dt) {
  g.t += dt;
  // A fresh left/right press counts for this step only.
  g.tap = g.tapX || 0; g.tapX = 0;
  const h = g.hero;
  if (h.parasol && (h.state !== 'air' || h.rope)) h.parasol = false;   // landed, climbing, swimming or hooked: it folds
  stepDrones(g, dt);
  faceDrones(g, dt);
  if (g.rescued) return;
  if (g.c.water) { stepShots(g, dt); stepSounds(g, dt); }
  stepWater(g, dt);
  if (h.state === 'caught') {
    h.caughtT -= dt;
    if (h.caughtT <= 0) respawn(g);
    return;
  }
  if (g.c.water) {
    // Heat: the water is cold. Swimming uses it up, wading slowly; on a roof (or climbing) she warms back up.
    h.soaked = false;
    if (h.state === 'swim') h.heat -= dt / P.coldTime;
    else if (wading(g)) h.heat -= dt / (P.coldTime * P.wadeCold);   // freezing water over the road
    else if ((h.soaked = soaked(g))) h.heat -= dt / (P.coldTime * P.sprayCold);   // a sprinkler's cold spray
    else if (h.warmWait > 0) h.warmWait -= dt;   // just hit: no warming up for a moment
    else if (['ground', 'climb', 'perch', 'mantle'].includes(h.state)) h.heat = Math.min(1, h.heat + dt / P.warmTime);   // (a drone on her doesn't stop it: Law)
    // Health: empty heat eats it; it only comes back, slowly, at full heat while she's calm (never running, swimming, swinging).
    if (h.heat <= 0) { h.heat = 0; h.health -= dt / P.numbTime; h.freezing = true; } else h.freezing = false;
    const calm = (h.state === 'ground' && !h.slide && !h.roll && (h.crouch || Math.abs(h.vx) <= P.walk * P.walkSlow + 5)) || h.state === 'climb' || h.state === 'perch';
    h.healing = h.heat >= 1 && calm && h.health < 1;
    if (h.healing) h.health = Math.min(1, h.health + dt / P.healTime);
    if (h.health <= 0) { g.events.push('numb'); respawn(g); return; }
    // A downed power line, live on the wet grass: touch it and she's thrown back to the last roof.
    for (const w of g.c.wires || []) if (h.x + P.halfW > w.x0 && h.x - P.halfW < w.x1 && h.y + P.halfH > w.y - 8 && h.y - P.halfH < w.y + 4) { g.events.push('shock'); if (w.back) h.checkpoint = { ...h.checkpoint, ...w.back }; respawn(g); return; }
    for (const b of g.boxes) if (b.raise != null && b.raise < 1) {   // rising pieces, over raiseTime
      const k = b.block || b.plat; b.raise = Math.min(1, b.raise + dt / (k.raiseTime || 2.2));
      const e = b.raise * b.raise * (3 - 2 * b.raise); b.y0 = k.raiseFrom + (b.topTo - k.raiseFrom) * e; g.climbs = null;
      if (h.state === 'climb' && h.wall && h.wall.box === b) h.wall.top = b.y0;
    }
    // Levers: touch one and it's pulled; it shows or hides pieces of the level (a fire truck's ladder goes up).
    // Some need something first (the truck's key): touched without it, they say so (once a moment).
    for (const q of g.items) { if (q.got) { q.gotT += dt; continue; } if (Math.abs(h.x - q.x) < 26 && Math.abs(h.y - q.y) < 34) { q.got = true; g.has[q.id] = true; g.events.push('item'); } }
    for (const q of g.levers) {
      if (q.lockT > 0) q.lockT -= dt;
      if (q.on || Math.abs(h.x - q.x) > 22 || Math.abs(h.y - q.y) > 34 || (q.press && !(g.vdir < 0 && h.state === 'ground'))) continue;   // (press: ▲ at it, like a door)
      if (q.requires && !g.has[q.requires]) { if (!(q.lockT > 0)) { g.events.push('locked'); g.lockedMsg = q.lockedText; } q.lockT = 3; continue; }
      q.on = true; applyLevers(g); g.events.push('lever');
    }
    if (g.friend) stepFriend(g, dt);
    // Collectibles: touch one and it's hers (found stays found, even after being sent back).
    for (const q of g.finds) {
      if (q.got) { q.gotT += dt; continue; }
      if (q.swim && h.state !== 'swim') continue;   // (only there for a swimmer)
      if (Math.abs(h.x - q.x) < 26 && Math.abs(h.y - q.y) < 34) { q.got = true; g.events.push('found'); }
    }
    // Scripted scenes: reaching a spot sets a drone on someone.
    for (const q of g.scenes) if (!q.fired && h.x >= q.at) { q.fired = true; const d = g.drones[q.drone]; if (d) { d.scene = q; d.cool = 0.35; d.waiting = false; } g.events.push('scene'); }
  }

  // Hook in flight.
  if (h.hook) {
    h.hook.t += dt;
    if (h.hook.t >= h.hook.dur) { if (h.hook.miss) h.hook = null; else attach(g); }
  }

  if (h.zip) return stepZip(g, dt);
  if (h.state === 'swim') {
    // Up at a wall or pole: grab it.
    if (tryGrab(g, h)) return;
    return stepSwim(g, dt);
  }
  if (h.state === 'climb') return stepClimb(g, dt);
  if (h.state === 'mantle') return stepMantle(g, dt);
  if (h.state === 'perch') {
    // Balanced on top of a pole: arrows turn her round; jump leaps; the
    // hook works as from a roof.
    const tap = g.tap || 0;
    if (tap) { h.face = tap; jump(g); return; }
    if (g.vdir > 0) {
      // Down: back onto the pole.
      const c = climbables(g).find((q) => q.post && Math.abs(q.top - h.perch.top) < 2 && h.perch.x > q.x0 - 1 && h.perch.x < q.x1 + 1);
      if (c) { h.perch = null; h.y += 6; startClimb(g, { x: h.face > 0 ? c.x0 : c.x1, side: h.face, top: c.top, bottom: c.bottom, ledge: null, post: true, x0: c.x0, x1: c.x1 }); return; }
    }
    h.x = h.perch.x; h.y = h.perch.top - P.halfH; h.vx = 0; h.vy = 0;
    if (h.landT > 0) h.landT -= dt;
    checkDetection(g, dt); checkRescue(g);
    return;
  }

  if (h.spent && TOUCH.includes(h.state)) h.spent = false;
  // Fall height: from the highest point since she last held, stood or glided.
  if (h.state !== 'air' || h.rope || h.parasol || h.zip) h.peakY = h.y; else h.peakY = Math.min(h.peakY ?? h.y, h.y);
  const downTwice = g.downTwice; g.downTwice = false;
  const downPress = g.downPress; g.downPress = false;
  if (h.state !== 'ground') { h.slide = null; h.roll = null; }
  if (h.state === 'ground' && !h.rope && g.c.water) {
    // ▼ standing by a ladder that goes down from here: onto it, climbing down.
    if (downPress && Math.abs(h.vx) < P.walk * 0.7) {
      // (a ladder beside her that runs on down below her feet: its top at her feet, or up to a body's height above them, like the one leaning on the fire truck)
      const feet = h.y + P.halfH;
      const lad = climbables(g).find((c) => c.post && c.box && !c.box.broken && c.box.block && c.box.block.kind === 'ladder' && c.top <= feet + 24 && c.top >= feet - 80 && c.bottom > feet + 30 && h.x > c.x0 - 34 && h.x < c.x1 + 34);
      if (lad) {
        // Which side of it she climbs on: hers, unless that puts her in what she's standing on (then round the other side).
        const y0 = Math.max(h.y, lad.top + P.halfH + 8), clear = (sd, y) => { const x = (sd > 0 ? lad.x0 : lad.x1) - sd * P.halfW;
          return !g.boxes.some((b) => b.plat && !b.broken && b.y0 < feet + 30 && x + P.halfW > b.x0 && x - P.halfW < b.x1 && lad.bottom > b.y0 + 2 && y - P.halfH < b.y1); };   // (all the way down to the ground she'll step off onto)
        let side = (lad.x0 + lad.x1) / 2 >= h.x ? 1 : -1, y = y0;
        found: for (const sd of [side, -side]) for (let dy = 0; dy <= 40; dy += 4) if (clear(sd, y0 + dy)) { side = sd; y = y0 + dy; break found; }   // (a little lower, if that's what clears her head)
        h.crouch = false; h.vx = 0; h.y = y; g.events.push('ladderon');
        startClimb(g, { x: side > 0 ? lad.x0 : lad.x1, side, top: lad.top, bottom: lad.bottom, ledge: null, post: true, x0: lad.x0, x1: lad.x1, ladder: true });
        return;
      }
    }
    // Running + ▼: slide (fast, low, and loud: the scrape carries).
    if (downPress && !h.slide && !h.roll && Math.abs(h.vx) > P.walk * 0.7) {
      const dir = Math.sign(h.vx);
      h.vx = dir * Math.max(Math.abs(h.vx), P.slideSpeed); h.slide = { t: 0 }; h.crouch = true; h.face = dir;
      g.events.push('slide'); noise(g, 220);
    }
    // Double ▼ on a building's roof (standing or walking slowly): lower herself onto its front, right where she is.
    if (downTwice && !h.slide && !h.roll && Math.abs(h.vx) < P.walk * 0.5 && climbDown(g)) return;
    if (h.slide) {
      h.slide.t += dt; h.crouch = true;
      if (Math.abs(h.vx) <= P.crawlSpeed) h.slide = null;   // slowed to a crawl: down low, as if crawling
    }
    if (h.roll) { h.roll.t += dt; h.crouch = true; if (h.roll.t >= P.rollTime) { h.roll = null; if (!(g.vdir > 0) && roomToStand(g)) h.crouch = false; } }
    // Down low: ▼ gets her down; she stays down while the pad is held
    // (▼, or ◀ ▶ to crawl), and stands when it's let go or on ▲, if there's room.
    if (g.vdir > 0) h.crouch = true;
    else if (h.crouch && !h.slide && !h.roll && (g.vdir < 0 || !g.dir) && roomToStand(g)) h.crouch = false;
  } else h.crouch = false;

  // Integrate.
  const onRope = !!h.rope;
  const dir = g.dir || 0;
  // Free flight runs in slow motion (P.airSlow): the path is the same, it
  // just takes longer. On the rope and on her feet, time is normal.
  const fdt = !onRope && h.state === 'air' ? dt * P.airSlow : dt;
  h.flightDt = fdt;
  const gliding = !onRope && h.state === 'air' && h.parasol && h.vy >= 0;
  if (h.state !== 'ground' || onRope) {
    if (gliding) {
      // The parasol holds her fall to a gentle sink; ▼ dives, ▲ floats.
      const vd = g.vdir || 0, sink = P.glideFall * (vd > 0 ? P.glideDive : 1);   // ▼ dives (▲ is grab and climb, not float)
      h.vy += (sink - h.vy) * Math.min(1, P.glideCatch * fdt);
    }
    else h.vy += P.gravity * fdt;
    const drag = Math.max(0, 1 - P.airDrag * dt);
    h.vx *= drag; h.vy *= drag;
    if (onRope && h.state === 'swing' && P.swingAssist) {
      // Swing assist: below the anchor, push along the way she's moving.
      const pv = ropePivot(h.rope);
      const rx = h.x - pv.x, ry = h.y - P.handUp - pv.y, rl = Math.hypot(rx, ry) || 1;
      if (ry > 0) {
        let tx = ry / rl, ty = -rx / rl;
        const along = h.vx * tx + h.vy * ty;
        if (Math.abs(along) > 40) { const sgn = Math.sign(along); h.vx += tx * sgn * P.swingAssist * dt * (ry / rl); h.vy += ty * sgn * P.swingAssist * dt * (ry / rl); }
      }
    }
    if (dir && onRope && h.state === 'swing') {
      // Pump: push along the swing (perpendicular to the rope).
      const pv = ropePivot(h.rope);
      const rx = h.x - pv.x, ry = h.y - P.handUp - pv.y, rl = Math.hypot(rx, ry) || 1;
      let tx = ry / rl, ty = -rx / rl;           // a tangent
      if (tx * dir < 0) { tx = -tx; ty = -ty; }  // the one pointing the way she's pushing
      h.vx += tx * P.pump * dt; h.vy += ty * P.pump * dt;
    } else if (dir && !onRope && h.parasol && h.state === 'air') {
      // Steering the parasol: strong, up to glideSpeed, and it turns her round.
      const want = dir * P.glideSpeed;
      if ((want - h.vx) * dir > 0) h.vx += dir * Math.min(P.glideSteer * fdt, Math.abs(want - h.vx));
    } else if (dir && !onRope) {
      if (h.vx * dir < P.walk) h.vx += dir * P.airControl * dt;
    }
    if (!onRope && h.state === 'air' && Math.abs(h.vx) > P.walk) h.vx *= Math.max(0, 1 - P.airBrake * fdt);
    if (!onRope && h.state === 'air' && h.parasol && !dir) h.vx *= Math.max(0, 1 - P.glideDrag * fdt);   // let go of ◀ ▶: she drifts to a stop (precise landings)
  } else {
    if (h.slide) h.vx *= Math.max(0, 1 - P.slideFriction * dt);   // sliding: no steering, slowing down
    else if (h.roll) { /* rolling: keeps her speed */ }
    else if (dir) h.vx += Math.max(-P.walkAccel * dt, Math.min(P.walkAccel * dt, dir * (h.crouch ? P.crawlSpeed : (wading(g) ? P.wadeSpeed : P.walk) * (g.walking ? P.walkSlow : 1)) - h.vx));   // (walking: the inner arrows)
    else h.vx *= Math.max(0, 1 - P.walkFriction * dt);
    h.vy = 0;
  }
  // The rope shortens only to keep her out of the water (or to haul her out of it).
  if (onRope) {
    const r = h.rope;
    r.t += dt;
    // Up and down on the pad: climb the rope or let it out.
    const vd = g.vdir || 0;
    if (vd && !g.c.water) {   // (data levels: ▲ ▼ don't work the rope; ▲ grabs a building instead)
      r.len = Math.max(P.minRope, Math.min(P.maxRope, r.len + (vd < 0 ? -P.reelIn : P.reelOut) * dt));
      r.target = r.len;
    }
    if (r.rot && r.t > P.rotHold) {
      // Rotten: it gives way.
      r.rot.broken = true; h.rope = null; h.held = false; if (h.state === 'swing') h.state = 'air';
      g.events.push('snap');
      return step2(g, dt, false, dir);
    }
    const wet = h.y + P.halfH > g.waterY - 6;
    if (wet) r.target = Math.min(r.target, r.len - 1);
    if (r.len > r.target) r.len = Math.max(r.target, r.len - (wet ? P.waterPull : P.clearReel) * dt);
  }
  return step2(g, dt, onRope, dir);
}
function step2(g, dt, onRope, dir) {
  const h = g.hero;
  h.vyBefore = h.vy;
  const mdt = h.flightDt ?? dt; h.flightDt = null;
  let nx = h.x + h.vx * mdt, ny = h.y + h.vy * mdt;

  // Rope: an inextensible line from the anchor to her hand.
  if (onRope) {
    const r = h.rope;
    const pv = ropePivot(r);
    const hx = nx, hy = ny - P.handUp;
    const dx = hx - pv.x, dy = hy - pv.y;
    const d = Math.hypot(dx, dy);
    // Above the anchor (a pole top hooked from higher up) the rope stays
    // taut as if it were a pole: she curves down around the anchor instead
    // of free-falling past it and being snapped sideways when it catches.
    // And the rope gives a little (P.ropeGive): it takes up the load over a
    // few frames, not all at once, so catches turn her smoothly.
    const above = hy < pv.y - 2 && h.state !== 'ground' && P.tautAbove;
    const stretch = d - r.len;
    if (stretch > 0 || (above && stretch < -0.5)) {
      const ux = dx / d, uy = dy / d;
      const c = stretch > 24 || stretch < -24 ? 1 : 1 - P.ropeGive;   // a long way off: pull straight back
      nx -= ux * stretch * c; ny -= uy * stretch * c;
      // Speed along the rope (outward when it's stretched; inward when she's
      // above the anchor) is turned along the swing instead of lost.
      const radial = h.vx * ux + h.vy * uy;
      if (radial * Math.sign(stretch) > 0) {
        const speed = Math.hypot(h.vx, h.vy), take = radial * c;
        h.vx -= take * ux; h.vy -= take * uy;
        const t = Math.hypot(h.vx, h.vy);
        if (t > 1) { const k = Math.min(speed, t + Math.abs(take) * P.catchKeep) / t; h.vx *= k; h.vy *= k; }
      }
      if (h.state !== 'ground') h.state = 'swing';
    }
  }

  // Hooked onto a roof edge and hauled up to it: climb over onto the roof.
  if (onRope && h.rope.ledge && Math.hypot(nx - h.rope.x, ny - P.handUp - h.rope.y) < 46) {
    const L = h.rope.ledge;
    nx = Math.max(L.x0 + P.halfW, Math.min(L.x1 - P.halfW, h.rope.x + Math.sign(h.rope.x - h.x || 1) * 14));
    ny = L.y0 - P.halfH; h.vx *= 0.3; h.vy = 0; h.rope = null; h.held = false;
    h.state = 'ground'; h.landT = 0.2; g.events.push('mantle');
    h.x = nx; h.y = ny;
    if (!h.lit) setCheckpoint(g);
    checkDetection(g, dt); checkRescue(g);
    return;
  }

  // Crawling, she stops at a roof's edge instead of tumbling off.
  if (h.crouch && !h.slide && !h.roll && h.state === 'ground') {
    const b = supportBox(g);
    if (b) { const cx = Math.max(b.x0, Math.min(b.x1, nx)); if (cx !== nx) { nx = cx; h.vx = 0; } }
  }
  // Platforms.
  const was = h.state;
  const res = collide(g, h.x, h.y, nx, ny);
  h.x = res.x; h.y = res.y;
  if (res.hitX) h.vx = 0;
  if (res.ceiling) h.vy = Math.max(0, h.vy);
  if (res.landed && !(onRope && h.vy < -10)) {
    h.vy = 0;
    if (was !== 'ground') {
      h.landT = 0.25; h.impact = h.vyBefore || 0;
      if (g.c.water && !onRope && (g.vdir > 0 || g.t - (g.downAt ?? -9) < P.rollWindow)) {
        // ▼ as she lands: a roll. Silent, and she keeps her speed (at least a run).
        h.roll = { t: 0 }; h.crouch = true; h.landT = 0; g.downPress = false;
        const dir = Math.sign(h.vx) || h.face || 1;
        h.vx = dir * Math.max(Math.abs(h.vx), P.walk); h.face = dir;
        g.events.push('roll');
      } else { g.events.push('land'); if (h.impact > P.loudLand) noise(g, 340); }
      // (soft ground, like the lawn inside the campus wall where a swing over it comes down, never kills)
      if (g.c.water && !res.box?.plat?.soft && h.y - (h.peakY ?? h.y) > P.deadlyFall) { g.events.push('fall'); respawn(g); return; }
    }
    h.state = 'ground';
    if (h.rope && h.held) { /* stays hooked while reeling on the roof */ } else if (h.rope) h.rope = null;
    // A fresh landing on a roof (not a boat or wreck) is a checkpoint, unless a drone is on her.
    if (was !== 'ground' && !h.lit && !res.box.plat?.float && !['raft', 'boat', 'car', 'crates', 'barrel'].includes(res.box.kind)) {
      setCheckpoint(g);
    }
  } else if (h.state === 'ground' && !res.landed) {
    h.state = onRope ? 'swing' : 'air';
  }
  const sp = Math.hypot(h.vx, h.vy);
  if (sp > P.maxSpeed) { h.vx *= P.maxSpeed / sp; h.vy *= P.maxSpeed / sp; }
  if (h.landT > 0) h.landT -= dt;
  if (dir) h.face = dir;
  else if (Math.abs(h.vx) > 30 && h.state !== 'swing' && h.state !== 'ground') h.face = Math.sign(h.vx);

  // Ledge catch (data levels): a jump that comes up short, her hands reach a
  // roof's near edge and she pulls up onto it.
  if (g.c.water && P.ledgeCatch && h.state === 'air' && !h.rope && !h.zip && !h.parasol && Math.abs(h.vx) < 450) {
    const dir = Math.sign(h.vx) || h.face || 1;
    for (const b of g.boxes) {
      if (!b.plat || b.plat.float || b.broken || b.surf === 'nohook' || (b.x1 - b.x0 < 40 && !b.plat.sprite && !b.plat.spritePart && !b.plat.shuttle)) continue;   // (narrow: a pole, unless it's a step of a piece built from its art)
      const edge = dir > 0 ? b.x0 : b.x1;
      const into = (h.x - edge) * dir;
      if (into < -P.halfW - 6 || into > 24) continue;                       // at the near edge, moving in
      if (h.y - P.handUp > b.y0 + 6 || h.y + P.halfH < b.y0 + 4) continue;   // hands up to the roof line, feet below it
      if (h.y - P.halfH < b.y0 - 30) continue;                              // (well above it: she'll land, not catch)
      h.state = 'mantle'; h.vx = 0; h.vy = 0; h.peakY = h.y;
      h.mantle = { t: 0, dur: P.mantleTime * 0.6, side: dir, fx: h.x, fy: h.y, tx: edge + dir * (P.halfW + 6), ty: b.y0 - P.halfH, cx: edge, perch: false };
      g.events.push('grab');
      return;
    }
  }
  // Up on the pad at a wall or pole grabs it (from the air, a roof or the
  // rope). Nothing grabs on its own.
  if (h.kickT > 0) h.kickT -= dt;
  if (!(h.kickT > 0) && tryGrab(g, h)) return;

  // Into the water (unless a rope is hauling her out of it).
  if (h.y - P.halfH * 0.3 > g.waterY && !h.rope) {
    h.state = 'swim'; h.rope = null; h.hook = null; h.swimT = 0;
    h.vy *= 0.2; h.vx *= 0.4;
    g.events.push('splash'); noise(g, 380);
  }

  checkDetection(g, dt);
  checkRescue(g);
}

// Zipping down to a spot below her: straight there, feet first, landing on
// it if it's a top; anything in the way stops the zip and she drops.
function isBuilding(q) {
  if (!q || q.ghost || q.broken) return false;
  if (q.plat) return true;                                   // roofs, platforms, boats
  return !!q.block && q.x1 - q.x0 >= 40 && q.y1 - q.y0 >= 60;  // big blocks: walls and towers
}
function stepZip(g, dt) {
  const h = g.hero, z = h.zip;
  z.t = (z.t || 0) + dt;
  let tx = z.x, ty = z.y - P.halfH;
  if (z.ledge) tx = Math.max(z.ledge.x0 + P.halfW, Math.min(z.ledge.x1 - P.halfW, tx));
  if (z.wall) { tx = z.wall.face - z.wall.side * P.halfW; ty = z.y + P.handUp; }
  if (z.front) { tx = z.x; ty = z.y + P.handUp; }
  const dx = tx - h.x, dy = ty - h.y, d = Math.hypot(dx, dy), stp = P.zipSpeed * dt;
  const k = d <= stp ? 1 : stp / d;
  h.vx = dx / (d || 1) * P.zipSpeed; h.vy = dy / (d || 1) * P.zipSpeed;
  if (dx) h.face = Math.sign(dx);
  const res = collide(g, h.x, h.y, h.x + dx * k, h.y + dy * k);
  h.x = res.x; h.y = res.y;
  if (res.landed) {
    h.zip = null; h.state = 'ground'; h.vx = 0; h.vy = 0; h.landT = 0.2; h.impact = 300;
    g.events.push('land'); noise(g, 280);   // the zip lands with a thump
    if (!h.lit && !res.box.plat?.float) setCheckpoint(g);
  } else if (z.front && k === 1) {
    // At the spot on the building's front: hold on there.
    h.zip = null; h.vx = 0; h.vy = 0; noise(g, 280);
    const w = grabbable(g, h);
    if (w) startClimb(g, w);
  } else if (z.wall && (res.hitX || k === 1)) {
    // At the wall: grab it.
    h.zip = null; h.vx = 0; h.vy = 0;
    const w = grabbable(g, h);
    if (w) startClimb(g, w);
  } else if ((res.hitX && !z.ledge) || res.ceiling || k === 1 || z.t > 1.5) {
    // (Pulled toward a roof's edge, a wall in the way is slid up, not stopped at.)
    h.zip = null; h.vx *= 0.1; h.vy = Math.min(h.vy, 0) * 0.1;
  }
  if (h.y - P.halfH * 0.3 > g.waterY) { h.zip = null; h.state = 'swim'; h.swimT = 0; h.vx *= 0.3; h.vy *= 0.2; g.events.push('splash'); noise(g, 380); }
  checkDetection(g, dt); checkRescue(g);
}

function stepSwim(g, dt) {
  const h = g.hero, W = g.waterY;
  h.swimT += dt;
  // Float with the head just above the surface, unless something overhead
  // stops her: then she's pinned under it, and if the water is over it too
  // she's under water and holding her breath.
  let rest = W + P.halfH * 0.55, ceil = -Infinity;
  for (const b of g.boxes) {
    if (b.broken || b.ghost || (b.plat && b.plat.float) || h.x + P.halfW <= b.x0 || h.x - P.halfW >= b.x1) continue;
    if (b.y1 <= h.y + 2 && b.y1 > ceil) ceil = b.y1;
  }
  const minY = ceil + P.halfH + 1;
  const pinned = rest < minY;
  if (pinned) rest = minY;
  h.vy += (rest - h.y) * 30 * dt; h.vy *= Math.max(0, 1 - 6 * dt);
  const dir = g.dir || 0;
  if (dir) h.vx += (dir * P.swimSpeed * (h.freezing ? P.numbSwim : 1) - h.vx) * Math.min(1, 4 * dt);   // (freezing: she can barely swim)
  else h.vx *= Math.max(0, 1 - 3 * dt);
  h.x += h.vx * dt; h.y += h.vy * dt;
  if (h.y < minY) { h.y = minY; h.vy = Math.max(0, h.vy); }
  if (Math.abs(h.vx) > 5) h.face = Math.sign(h.vx);
  h.under = pinned && W < h.y - P.halfH * 0.7;   // held under a ceiling with the water over her mouth
  if (h.under) {
    h.air -= dt;
    if (h.air <= 0) { g.events.push('drown'); respawn(g); return; }
  } else h.air = Math.min(P.breath, h.air + dt * 2);
  // Low things can be climbed onto from the water.
  for (const b of g.boxes) {
    if (b.broken || b.ghost || b.y0 < W - P.climbOut || b.y0 > W + 2 || b.y1 <= h.y - P.halfH) continue;   // not one overhead
    if (pinned) break;   // (her head under a ceiling: surface first)
    if (h.x + P.halfW > b.x0 - 6 && h.x - P.halfW < b.x1 + 6 && !g.boxes.some((q) => q !== b && !q.broken && q.y1 <= b.y0 && q.y1 > b.y0 - P.halfH * 2 && h.x + P.halfW > q.x0 && h.x - P.halfW < q.x1)) {
      // Pull herself up out of the water (a short climb, not a snap). Onto something afloat (it moves), she steps straight on.
      const tx = Math.max(b.x0 + P.halfW, Math.min(b.x1 - P.halfW, h.x)), side = tx >= h.x ? 1 : -1;
      if (b.plat && b.plat.float) { h.x = tx; h.y = b.y0 - P.halfH; h.vx = 0; h.vy = 0; h.state = 'ground'; h.landT = 0.25; g.events.push('climb'); return; }
      h.vx = 0; h.vy = 0; h.state = 'mantle'; h.peakY = b.y0 - P.halfH;
      h.mantle = { t: 0, dur: P.mantleTime * 0.8, side, fx: h.x, fy: h.y, tx: tx + (tx === h.x ? side * 6 : 0), ty: b.y0 - P.halfH, cx: side > 0 ? b.x0 : b.x1, perch: false };
      g.events.push('climb');
      return;
    }
  }
  // Higher walls stop her (in a data level, only blocks: she swims past
  // buildings, and can grab one with ▲ to climb out).
  for (const b of g.boxes) {
    if (b.broken || b.ghost || b.y0 >= W - P.climbOut && b.y0 <= W + 2) continue;
    if (g.c.water && b.plat) continue;
    if (g.c.water && b.y1 <= W + 2) continue;   // ends at the waterline: she ducks under it (and holds her breath under there)
    if (b.y0 > h.y + P.halfH || b.y1 < h.y - P.halfH) continue;
    if (h.x + P.halfW > b.x0 && h.x - P.halfW < b.x1) {
      h.x = h.vx > 0 ? b.x0 - P.halfW : b.x1 + P.halfW; h.vx = 0;
    }
  }
  if (h.swimT > (g.c.swimTime ?? P.swimTime)) respawn(g);
  checkDetection(g, dt);
}

// ---------- climbing ----------
// Walls are the sides of buildings; poles, posts and trunks can be climbed too.
// A wall is { x: the face she clings to, side: which way it is from her,
// top, bottom, ledge: the platform she can pull up onto, or null }.
function climbables(g) {
  if (g.climbs) return g.climbs;
  const out = [];
  for (const p of g.c.platforms) {
    if (p.top > -40 || p.float || p.surf === 'nohook') continue;  // debris is stood on, not climbed
    out.push({ x0: p.x, x1: p.x + p.w, top: p.top, bottom: p.bottom ?? 0, ledge: p });
  }
  for (const b of g.boxes) {
    if (!b.block || b.surf === 'nohook' || b.y1 - b.y0 < 60) continue;   // tall blocks are walls
    if (b.block.post) { out.push({ x0: b.x0, x1: b.x1, top: b.y0, bottom: b.y1, ledge: null, post: true, box: b }); continue; }   // thin ones are poles
    out.push({ x0: b.x0, x1: b.x1, top: b.y0, bottom: b.y1, ledge: { x0: b.x0, x1: b.x1, top: b.y0 }, box: b });
  }
  for (const p of g.c.props) {
    const spec = PROPS[p.type];
    const w = p.h * spec.aspect, left = p.x - w / 2, topY = spec.sink - p.h;
    for (const [a, b, c2, d] of spec.boxes) {
      const bw = (c2 - a) * w;
      if (bw > 60 || (d - b) * p.h < Math.max(60, bw * 3)) continue;  // only tall, narrow posts and trunks
      out.push({ x0: left + a * w, x1: left + c2 * w, top: topY + b * p.h, bottom: Math.min(0, topY + d * p.h), ledge: null, post: true });
    }
  }
  g.climbs = out;
  return out;
}
// Up on the pad grabs whatever she's at: a pole she's across, or a wall
// she's touching.
function grabbable(g, h) {
  // A data level: the front of any building she's in front of (below its
  // roof) is a climbing face, wherever she is on it.
  if (g.c.water && P.climbFronts) {
    const b = g.boxes.find((q) => q.plat && !q.plat.float && !q.broken && q.surf !== 'nohook' && (q.plat.bottom ?? 600) - q.y0 >= 80 && !['road', 'car', 'bus', 'bench', 'shelter'].includes(q.kind)
      && h.x >= q.x0 && h.x <= q.x1 && h.y + P.halfH > q.y0 + 6 && h.y - P.halfH < (q.plat.bottom ?? 0) + 2);
    if (b) return { facade: true, x: h.x, side: h.face || 1, x0: b.x0, x1: b.x1, top: b.y0, bottom: b.plat.bottom ?? 0, ledge: b.plat };
  }
  for (const c of climbables(g)) {
    if (c.box && c.box.broken) continue;
    if (g.c.water && !P.climbFronts && !c.post) continue;   // ladders and fire escapes only: no climbing walls or edges either
    if (h.y + P.halfH < c.top + 6 || h.y - P.halfH > c.bottom + 2) continue;  // her body must overlap its height
    if (c.post) {
      if (h.x + P.halfW < c.x0 - 4 || h.x - P.halfW > c.x1 + 4) continue;
      const side = h.x < (c.x0 + c.x1) / 2 ? 1 : -1;
      return { x: side > 0 ? c.x0 : c.x1, side, top: c.top, bottom: c.bottom, ledge: null, post: true, x0: c.x0, x1: c.x1, ladder: !!(c.box && c.box.block && c.box.block.kind === 'ladder') };
    }
    if (Math.abs(h.x + P.halfW - c.x0) < 5) return { x: c.x0, side: 1, top: c.top, bottom: c.bottom, ledge: c.ledge };
    if (Math.abs(h.x - P.halfW - c.x1) < 5) return { x: c.x1, side: -1, top: c.top, bottom: c.bottom, ledge: c.ledge };
  }
  return null;
}
export function canGrab(g) { const h = g.hero; return ['air', 'ground', 'swim', 'swing'].includes(h.state) && !!grabbable(g, h); }
function tryGrab(g, h) {
  if (!(g.vdir < 0)) return false;
  const w = grabbable(g, h);
  if (!w) return false;
  startClimb(g, w);
  return true;
}
function leapOff(g, way) {
  const h = g.hero, w = h.wall;
  if (w.facade) { h.vx = way * P.wallJumpX; h.vy = -P.wallJumpY; h.face = way; h.state = 'air'; h.wall = null; h.kickT = 0.3; g.events.push('walljump'); return; }
  if (w.post && way === w.side) h.x = (w.side > 0 ? w.x1 : w.x0) + w.side * (P.halfW + 1);   // round to the far side
  if (!w.post && way === w.side) { h.vx = -w.side * 40; h.vy = -P.wallJumpY * 1.05; }      // up the wall
  else { h.vx = way * P.wallJumpX; h.vy = -P.wallJumpY; h.face = way; }
  h.state = 'air'; h.wall = null; h.kickT = 0.3;
  g.events.push('walljump');
}
// One hook: let go in the air and it's spent until she touches something.
const TOUCH = ['ground', 'climb', 'perch', 'swim', 'mantle'];
function spent(g) { const h = g.hero; return P.oneHook && h.spent && !TOUCH.includes(h.state); }
// Standing in water over the road: her feet are under the surface.
function wading(g) { const h = g.hero; return !!g.c.water && h.state === 'ground' && h.y + P.halfH > g.waterY + 1; }
// The friend (a rescued survivor): found, he follows her on foot. He walks, wades and drops
// (up to 250), steps up no more than 50, never swims, swings or climbs. At the boost spot,
// ▲ beside him and he boosts her up; on the ledge she drops a rope and he climbs after her.
// At the boat, with him near, the engine mini-game starts (g.mini; the renderer runs it).
function groundAt(g, x, feet) {
  let best = null;
  for (const b of g.boxes) {
    if (!b.plat || b.broken || b.plat.float || x < b.x0 - 3 || x > b.x1 + 3) continue;
    if (b.y0 < feet - 50) continue;                                  // too high to step up onto
    if (best === null || b.y0 < best) best = b.y0;
  }
  return best;
}
function stepFriend(g, dt) {
  const f = g.friend, h = g.hero, c = g.c;
  if (f.state === 'waiting') {
    if (Math.abs(h.x - f.x) < 45 && Math.abs(h.y + P.halfH - f.y) < 40) { f.state = 'following'; g.events.push('friend'); }
    return;
  }
  if (f.state === 'lowering') {
    // Not a hero: he sits on the edge, lowers himself to hang by his hands, then lets go the last bit.
    const L = f.lower; f.lowT += dt; const k = Math.min(1, f.lowT / L.dur), cl = (v) => Math.max(0, Math.min(1, v)), ease = (v) => v * v * (3 - 2 * v);
    const a = ease(cl(k / 0.3)), b = ease(cl((k - 0.3) / 0.45)), c2 = cl((k - 0.75) / 0.25);
    const hangY = Math.min(L.ty, L.fy + 50);
    const off = Math.sign(L.tx - L.ex) * 8;   // hanging just off the wall
    f.x = L.fx + (L.ex - L.fx) * a + off * b + (L.tx - L.ex - off) * c2;
    f.y = k < 0.75 ? L.fy + 12 * a * (1 - b) + (hangY - L.fy) * b : hangY + (L.ty - hangY) * c2 * c2;
    f.pose = k < 0.3 ? 'sit' : k < 0.75 ? 'hang' : 'drop'; f.poseK = k; f.edgeY = L.fy;
    if (k >= 1) { f.state = 'following'; f.x = L.tx; f.y = L.ty; f.pose = null; }
    return;
  }
  if (f.state === 'fetch') {
    // To the gas can by the shed, pick it up, back to the boat, pour it into the tank.
    const q = f.fetch, can = c.gasCan, bt = c.boat, walk = (tx) => {
      const d = tx - f.x; if (Math.abs(d) < 3) return true;
      f.face = Math.sign(d); f.x += f.face * Math.min(Math.abs(d), 120 * dt);
      const gy = groundAt(g, f.x, f.y - 1); if (gy !== null && Math.abs(gy - f.y) < 40) f.y = gy;
      return false;
    };
    q.t += dt;
    if (q.phase === 'go' && walk(can.x + 14)) { q.phase = 'pick'; q.t = 0; f.face = -1; }
    else if (q.phase === 'pick' && q.t > 0.7) { q.phase = 'back'; f.can = true; g.canTaken = true; g.events.push('cantaken'); }
    else if (q.phase === 'back' && walk(c.gasCan.pourX ?? bt.x - 90)) { q.phase = 'pour'; q.t = 0; f.face = 1; g.events.push('pour'); }
    else if (q.phase === 'pour' && q.t > 1.6) { f.can = false; f.state = 'following'; f.fetch = null; g.fueled = true; g.events.push('fueled'); }
    f.pose = q.phase === 'pick' ? 'stoop' : q.phase === 'pour' ? 'pour' : null; f.poseK = q.t;
    return;
  }
  if (g.hold && f.state !== 'climbing') { f.face = Math.sign(h.x - f.x) || 1; return; }   // talking: he stands and faces her
  if (f.state === 'boosting') { f.boostT += dt; if (f.boostX != null) f.x += Math.sign(f.boostX - f.x) * Math.min(Math.abs(f.boostX - f.x), 260 * dt); if (f.boostT > 0.3 && !(h.state === 'mantle' && h.mantle && h.mantle.boost && h.boostLift != null)) f.state = 'following'; return; }
  if (f.state === 'climbing') {
    const r = c.ropeDown; f.climbT += dt;
    if (f.lad) {   // the ladder slides down first (about 0.8 s), then he climbs
      const u = Math.max(0, Math.min(1, (f.climbT + P.ladderLower) / 0.8)), e = 1 - (1 - u) * (1 - u), b = f.lad.box;
      b.y1 = f.lad.from + (r.bottom - f.lad.from) * e; b.block.h = b.y1 - b.block.y;
    }
    const k = Math.max(0, Math.min(1, f.climbT / Math.max(2.2, (r.bottom - r.top) / P.friendClimb)));   // she climbs at her own (unheroic) pace
    f.x = r.ladder ? r.x - 30 : r.x - 12; f.y = r.bottom + (r.top - r.bottom) * k;
    if (k >= 1) { f.state = 'following'; f.x = r.x + 20; f.y = r.top; }
    return;
  }
  // Following: keep a little behind her, on the ground.
  const want = h.x - (h.face || 1) * 55, dx = want - f.x;
  if (Math.abs(dx) > 8) {
    // She walks; left well behind she runs to catch up (a walk and a run, never a slow-motion run).
    if (Math.abs(dx) > P.friendHurryGap) f.hurry = true; else if (Math.abs(dx) < P.friendHurryGap * 0.4) f.hurry = false;
    const pace = f.hurry ? P.friendRun : P.friendWalk;
    const nx = f.x + Math.sign(dx) * Math.min(Math.abs(dx), pace * dt), gnd = groundAt(g, nx, f.y);
    if (gnd !== null && gnd - f.y > 30 && gnd - f.y <= 250) {
      // A drop: climb down it (see 'lowering'), from the edge he's at.
      const dir = Math.sign(dx), edge = g.boxes.find((b) => b.plat && !b.broken && !b.plat.float && Math.abs(b.y0 - f.y) < 2 && f.x >= b.x0 - 3 && f.x <= b.x1 + 3);
      const ex = edge ? (dir > 0 ? edge.x1 : edge.x0) : f.x;
      f.state = 'lowering'; f.lowT = 0; f.face = -dir;   // (turns to face the wall as he goes over)
      f.lower = { fx: f.x, fy: f.y, ex, tx: ex + dir * 14, ty: groundAt(g, ex + dir * 14, gnd - 1) ?? gnd, dur: 0.8 + (gnd - f.y) / 200 };
    } else if (gnd !== null && gnd - f.y <= 250) { f.x = nx; f.y = gnd; f.face = Math.sign(dx); }
  }
  // The boost.
  const bs = c.boost;
  if (bs && h.state === 'ground' && g.vdir < 0 && Math.abs(f.x - bs.x) < 140 && Math.abs(h.x - f.x) < 110 && Math.abs(h.y + P.halfH - f.y) < 10) {
    // A staged move, not a launch: she steps into his cupped hands, he heaves her up the wall, she grabs the edge and pulls up.
    const lad = bs.ladder && g.boxes.find((b) => b.block && b.block.id === bs.ladder);
    if (lad) {
      // Lifted to a ladder hanging out of reach: she grabs its bottom rung and climbs from there.
      const side = lad.x0 > f.x ? 1 : -1;
      h.vx = 0; h.vy = 0; h.state = 'mantle'; h.face = side; h.crouch = false;
      const hx = (side > 0 ? lad.x0 : lad.x1) - side * 34; f.boostX = hx;   // he steps up to the wall under the ladder
      h.mantle = { t: 0, dur: P.boostTime * 1.25, boost: true, side, fx: h.x, fy: h.y, hx, cx: side > 0 ? lad.x0 : lad.x1, ty: lad.y1 - 30 - P.halfH, tx: 0,
        ladder: { x: side > 0 ? lad.x0 : lad.x1, side, top: lad.y0, bottom: lad.y1, ledge: null, post: true, x0: lad.x0, x1: lad.x1, ladder: true, box: lad } };
      f.state = 'boosting'; f.boostT = 0; f.face = side;
      g.events.push('boost'); return;
    }
    const wall = g.boxes.find((b) => b.plat && !b.broken && b.x0 > f.x - 20 && b.x0 < f.x + 200 && b.y0 < f.y - 60)
      || g.boxes.find((b) => b.plat && !b.broken && b.x1 < f.x + 20 && b.x1 > f.x - 200 && b.y0 < f.y - 60);
    if (wall) {
      const side = wall.x0 > f.x - 20 ? 1 : -1, edge = side > 0 ? wall.x0 : wall.x1;
      h.vx = 0; h.vy = 0; h.state = 'mantle'; h.face = side; h.crouch = false;
      h.mantle = { t: 0, dur: P.boostTime, boost: true, side, fx: h.x, fy: h.y, hx: f.x, tx: edge + side * 60, ty: wall.y0 - P.halfH, cx: edge, perch: false };
      f.state = 'boosting'; f.boostT = 0; f.face = side; f.boostX = null;
      g.events.push('boost');
    }
  }
  // The rope down for him.
  const r = c.ropeDown;
  if (r && f.y > r.top + 20 && h.state === 'ground' && Math.abs(h.y + P.halfH - r.top) < 4 && Math.abs(h.x - r.x) < 70 && Math.abs(f.x - r.x) < 160) {
    f.state = 'climbing'; f.climbT = 0; g.events.push(r.ladder ? 'ladderdown' : 'rope');
    const lad = r.ladder && g.boxes.find((b) => b.block && b.block.id === r.ladder);
    f.lad = lad ? { box: lad, from: lad.y1 } : null;   // she lowers the ladder to the ground (see 'climbing')
    if (lad) f.climbT = -P.ladderLower;
  }
  // The boat.
  const bt = c.boat;
  if (g.miniCool && bt && Math.abs(h.x - bt.x) > 150) g.miniCool = false;   // (test room: step away to go again)
  if (bt && !g.engineOn && !g.miniCool && !g.rescued && f.state === 'following' && h.state === 'ground' && Math.abs(h.x - bt.x) < 90 && Math.abs(f.x - h.x) < 220) {
    if (c.gasCan && !g.fueled) { f.state = 'fetch'; f.fetch = { phase: 'go', t: 0 }; g.events.push('fetch'); }   // first he fetches the gas
    else { g.engineOn = true; g.events.push('engine'); }                                                        // then the engine (main.js runs it)
  }
}
// Pieces that a lever shows (showIf) or hides (hideIf): hidden ones count as broken (not drawn, not solid, not hookable).
export function applyLevers(g) {
  const on = new Set((g.levers || []).filter((q) => q.on).map((q) => q.id));
  for (const b of g.boxes) {
    const k = b.block || b.plat;
    if (!k) continue;
    if (k.showIf) b.broken = !on.has(k.showIf);
    if (k.hideIf) b.broken = on.has(k.hideIf);
    // A piece that rises when it appears (the fire truck's ladder): from raiseFrom up to its place, once.
    if (k.raiseFrom != null && !b.broken && b.raise == null) { b.raise = 0; b.topTo = b.y0; b.y0 = k.raiseFrom; }
  }
  g.climbs = null;   // (what can be climbed has changed)
}
// The roof she's standing on (a box whose top is under her feet).
function supportBox(g) {
  const h = g.hero;
  return g.boxes.find((b) => !b.broken && !b.ghost && Math.abs(h.y + P.halfH - b.y0) < 2 && h.x + P.halfW > b.x0 && h.x - P.halfW < b.x1) || null;
}
// Is there room over her head to stand up?
function roomToStand(g) {
  const h = g.hero, top = h.y - P.halfH, low = top + P.crouchDrop;
  return !g.boxes.some((b) => !b.broken && !b.ghost && h.x + P.halfW > b.x0 && h.x - P.halfW < b.x1 && b.y1 > top + 1 && b.y0 < low);
}
// Climbing down: from a building's roof, over onto its front where she is.
function climbDown(g) {
  const h = g.hero, b = supportBox(g);
  if (!b || !b.plat || b.plat.float || b.surf === 'nohook' || b.x1 - b.x0 < 40) return false;
  // Only off a real building: tall enough to have a front to climb down (not the road, a car or a bench).
  if (!P.climbFronts) return false;   // ladders and fire escapes only
  if (['road', 'car', 'bus', 'bench', 'shelter', 'truck', 'lawn'].includes(b.kind) || g.waterY - b.y0 < 80 || (b.plat.bottom ?? 600) - b.y0 < 80) return false;
  const x = Math.max(b.x0 + P.halfW, Math.min(b.x1 - P.halfW, h.x));
  h.crouch = false; h.vx = 0; h.vy = 0;
  h.state = 'mantle';
  h.mantle = { t: 0, dur: P.mantleTime * 0.6, side: h.face || 1, fx: h.x, fy: h.y, tx: x, ty: b.y0 + P.halfH + 6, cx: x, down: true,
    wall: { facade: true, x, side: h.face || 1, x0: b.x0, x1: b.x1, top: b.y0, bottom: b.plat.bottom ?? 0, ledge: b.plat } };
  g.events.push('grab');
  return true;
}
function startClimb(g, w) {
  const h = g.hero;
  h.state = 'climb'; h.wall = w; h.vx = 0; h.vy = 0; h.face = w.side; h.rope = null; h.swimT = 0; h.zip = null;
  if (w.facade) h.x = Math.max(w.x0 + 2, Math.min(w.x1 - 2, h.x));   // on the front: right where she is
  else h.x = w.x - w.side * P.halfW;
  if (h.y > g.waterY - P.halfH * 0.6) h.y = Math.max(w.top + P.halfH, g.waterY - P.halfH * 0.6);  // pull up out of the water a little
  g.events.push('grab');
}
// The pull-up: up first, then over the edge, then onto her feet.
function stepMantle(g, dt) {
  const h = g.hero, m = h.mantle;
  m.t += dt;
  const k = Math.min(1, m.t / m.dur);
  const u = Math.min(1, k / 0.55), up = u * u * (3 - 2 * u);   // hangs a beat, hauls up, settles
  const o = Math.min(1, Math.max(0, (k - 0.2) / 0.6)), over = o * o * (3 - 2 * o);   // and over the edge
  if (m.boost) {
    // Into his hands (a step up), heaved up the wall to hang from the edge, then the pull-up.
    const ease = (v) => v * v * (3 - 2 * v), cl = (v) => Math.max(0, Math.min(1, v));
    if (m.ladder) {
      // Into his hands, then heaved up to the ladder's bottom rungs: she grabs on and climbs.
      // She steps up into his hands (0–0.3), then he lifts her steadily, arms straightening, as she reaches for the rungs.
      // ... up to his full reach (0.25–0.72), then she springs off his hands for the bottom rung (0.72–1).
      const q1 = ease(cl(k / 0.25)), q2 = ease(cl((k - 0.25) / 0.47)), q3 = cl((k - 0.72) / 0.28), q3e = 1 - (1 - q3) * (1 - q3);
      const gx = m.cx - m.side * P.halfW, gy = m.ladder.bottom - 30, top = m.fy - 22 - 54;   // his arms straight up: her boots ~76 over his feet
      h.x = m.fx + (m.hx - m.fx) * q1 + (gx - m.hx) * q3e;
      h.y = m.fy - 22 * q1 + (top - (m.fy - 22)) * q2 + (gy - top) * q3e;
      h.mantleK = 0; h.boostK = q2; h.boostLift = Math.min(1, q2 * 0.6 + q3 * 0.4);
      if (k >= 1) { h.mantle = null; h.boostK = 0; h.boostLift = null; h.y = gy; startClimb(g, m.ladder); }
      return;
    }
    const p1 = ease(cl(k / 0.22)), p2 = cl((k - 0.22) / 0.38), p3 = cl((k - 0.62) / 0.38);
    const thrust = 1 - (1 - p2) * (1 - p2);                 // fast off his hands, slowing at the top
    const hangY = m.ty + P.halfH + 30, hangX = m.cx - m.side * (P.halfW + 2);
    if (p3 <= 0) {
      h.x = m.fx + (m.hx - m.fx) * p1 + (hangX - m.hx) * thrust;
      h.y = m.fy - 28 * p1 + (hangY - (m.fy - 28)) * thrust;
      h.mantleK = 0; h.boostK = p2; h.boostLift = p2;
    } else {
      h.boostLift = null;
      const u = Math.min(1, p3 / 0.55), up = u * u * (3 - 2 * u), o = cl((p3 - 0.2) / 0.6), over = o * o * (3 - 2 * o);
      h.y = hangY + (m.ty - hangY) * up; h.x = hangX + (m.tx - hangX) * over; h.mantleK = p3; h.boostK = 1;
    }
    if (k >= 1) { h.x = m.tx; h.y = m.ty; h.state = 'ground'; h.mantle = null; h.boostK = 0; h.boostLift = null; h.vx = 0; h.vy = 0; h.landT = 0.1; g.events.push('climbup'); }
    return;
  }
  if (m.down) {
    // Lowering herself over: a little forward, then down onto the front.
    h.x = m.fx + (m.tx - m.fx) * Math.min(1, k * 2);
    h.y = m.fy + (m.ty - m.fy) * k * k * (3 - 2 * k);
    h.mantleK = 1 - k;
    if (k >= 1) { h.mantle = null; h.y = m.ty; startClimb(g, m.wall); }
    return;
  }
  h.y = m.fy + (m.ty - m.fy) * up;
  h.x = m.fx + (m.tx - m.fx) * over;
  h.mantleK = k;
  if (k >= 1 && m.perch) {
    h.state = 'perch'; h.perch = { x: m.tx, top: m.ty + P.halfH, ladder: !!m.ladder }; h.mantle = null; h.vx = 0; h.vy = 0; h.landT = 0.15;
    g.events.push('climbup');
    return;
  }
  if (k >= 1) {
    h.state = 'ground'; h.landT = 0.18; h.mantle = null; h.vx = 0; h.vy = 0;
    if (!h.lit) setCheckpoint(g);
    g.events.push('climbup');
  }
}
function stepClimb(g, dt) {
  const h = g.hero, w = h.wall, vd = g.vdir || 0;
  // The water caught up with her on the wall: she floats off it.
  if (h.y - P.halfH * 0.3 > g.waterY) { h.state = 'swim'; h.wall = null; h.swimT = 0; h.vx = 0; h.vy = 0; g.events.push('splash'); noise(g, 380); return; }
  // Left or right: jump that way (a fresh press, not one already held).
  // Toward a building's wall there's nowhere to go, so it does nothing.
  const tap = g.tap || 0;
  if (w.facade) {
    // On a building's front: ◀ ▶ shimmy sideways, stopping at its edges.
    const dir = g.dir || 0;
    if (dir) {
      h.face = dir; w.side = dir;
      h.x = Math.max(w.x0 + P.halfW, Math.min(w.x1 - P.halfW, h.x + dir * P.shimmySpeed * dt));   // stops at the edge; jump to leave
      w.x = h.x;   // the pose hangs off w.x: move the hold with her, or she's drawn stuck at the grab spot
    }
  } else if (tap && (w.post || tap === -w.side)) { leapOff(g, tap); return; }
  if (vd < 0) {                                              // up, unless a floor or ceiling is in the way
    const ny = h.y - P.climbSpeed * dt, head = ny - P.halfH;
    const blocked = g.boxes.some((b) => !b.broken && !b.ghost && b !== (w.box || null) && b.plat !== w.ledge && h.x + P.halfW > b.x0 && h.x - P.halfW < b.x1 && b.y1 > head && b.y1 <= h.y - P.halfH + 0.5);
    if (!blocked) h.y = ny;
  }
  else if (vd > 0) {                                        // down
    const feet0 = h.y + P.halfH;
    h.y += P.climbSpeed * 1.4 * dt;
    // Climbing down past something under her (the fire truck beside the ladder): she steps off onto it.
    const under = w.post && g.boxes.find((b) => b.plat && !b.broken && h.x + P.halfW > b.x0 + 2 && h.x - P.halfW < b.x1 - 2 && feet0 <= b.y0 + 1 && h.y + P.halfH >= b.y0);
    if (under) { h.y = under.y0 - P.halfH; h.state = 'ground'; h.wall = null; h.vx = 0; h.vy = 0; h.landT = 0.1; return; }
    if (h.y + P.halfH >= Math.min(w.bottom, g.waterY) - 1) {   // the bottom: let go (into the water, or onto a roof)
      h.state = 'air'; h.wall = null; h.vx = 0; h.vy = 40; h.kickT = 0.25; return;
    }
  }
  // Over the top: a pull-up and roll onto the roof (see stepMantle).
  // A roof: she grabs the edge as soon as her shoulders reach it. A pole:
  // she climbs until her feet are near the top and hangs there.
  // A pole: she climbs up onto the top of it and perches there, if
  // there's room above it (a billboard leg runs up into the board: she
  // stops at the top of the leg instead).
  if (w.post && h.y - P.halfH + 6 <= w.top && g.solids.some((q) => q.x1 > w.x0 - 4 && q.x0 < w.x1 + 4 && q.y1 <= w.top + 2 && q.y1 > w.top - 70 && q.y0 < w.top - 1)) {
    h.y = w.top + 8 - P.halfH;
  } else if (h.y - P.halfH + 6 <= w.top) {
    h.state = 'mantle'; h.wall = null;
    // The top of a ladder: step off onto the roof beside it (no leap from the top).
    const roof = w.ladder && g.boxes.find((q) => q.plat && !q.broken && Math.abs(q.y0 - w.top) < 45 && q.x0 < w.x1 + 70 && q.x1 > w.x0 - 70);
    if (roof) {
      const side = (roof.x0 + roof.x1) / 2 > (w.x0 + w.x1) / 2 ? 1 : -1, ex = side > 0 ? Math.max(roof.x0, w.x1) : Math.min(roof.x1, w.x0);
      h.mantle = { t: 0, dur: P.mantleTime, side, fx: h.x, fy: h.y, tx: ex + side * (P.halfW + 10), ty: roof.y0 - P.halfH, cx: ex, perch: false };
      g.events.push('pullup');
      checkDetection(g, dt);
      return;
    }
    const tx = w.facade ? Math.max(w.x0 + P.halfW, Math.min(w.x1 - P.halfW, h.x)) : w.post ? (w.x0 + w.x1) / 2 : w.x + w.side * (P.halfW + 8);
    h.mantle = { t: 0, dur: P.mantleTime, side: w.side, fx: h.x, fy: h.y, tx, ty: w.top - P.halfH, cx: w.x, perch: !!w.post, ladder: !!w.ladder };
    g.events.push('pullup');
  }
  checkDetection(g, dt);
}

export function respawn(g) {
  const h = g.hero, cw = h.checkpoint.water;
  if (cw) { g.waterY = cw.y; g.surge.k = cw.k; g.surge.active = cw.active && { ...cw.active }; floatAll(g); }
  for (const q of g.solids) q.broken = false;
  applyLevers(g);   // (levers stay pulled)
  Object.assign(h, { x: h.checkpoint.x, y: h.checkpoint.y, vx: 0, vy: 0, state: 'ground', rope: null, hook: null, zip: null, swimT: 0, spotted: 0, held: false, wall: null, mantle: null, perch: null, air: P.breath, under: false, heat: 1, health: 1, hurtT: 0, warmWait: 0, peakY: h.checkpoint.y, spent: false, crouch: false, slide: null, roll: null });
  if (g.shots) g.shots.length = 0;
  // Car alarms: any that went off are armed again and silent (a wailing one would call the drones straight back).
  for (const b of g.boxes) if (b.plat && b.plat.alarm) { b.plat.alarmT = 0; b.plat.pulse = 0; }
  // The drones calm down: back to how they started (asleep ones asleep again).
  for (const d of g.drones) {
    d.lock = 0; d.search = 0; d.stun = 0; d.cool = undefined; d.mood = 'patrol'; d.rush = 0; d.heardT = 0;
    if (d.sceneDrone) d.x = d.waiting ? (d.startX ?? d.x0) : Math.max(d.x0, Math.min(d.x1, d.x));   // (the scene's drone: as it was)
    else { d.asleep = d.orig.asleep; d.x = d.orig.x; d.dir = 1; d.down = 0; }   // every other drone: back where it started, asleep if it was
    d.phase = 0; d.aim = 0; d.tx = 0; d.ty = 0; d.edgeHit = false; d.lastX = d.x; d.vxs = 0; d.face = d.dir;
  }
  g.dir = 0;
  g.events.push('respawn');
}

// Swept box against every box: land on tops, bump heads on undersides,
// stop at sides.
export function collide(g, ox, oy, nx, ny) {
  const out = { x: nx, y: ny, landed: false, hitX: false, ceiling: false, platform: null, box: null };
  const airborne = ['air', 'swing'].includes(g.hero.state) && (!g.hero.zip || g.hero.zip.front);   // (pulled to a building's front: in front of walls too)
  // In a data level, swinging on the rope she passes in front of
  // buildings (platforms), but a roof she comes down onto from above
  // still catches her (she lands and lets go): never swung into the ground.
  const roped = !!(g.c.water && g.hero.rope);
  for (const b of g.boxes) {
    if (b.broken || b.ghost) continue;
    const l = b.x0, r = b.x1, t = b.y0, bt = b.y1;
    const inX = nx + P.halfW > l && nx - P.halfW < r;
    const wall = b.plat && (b.plat.wall || SOLID_KINDS.has(b.kind)) && !(roped && b.plat.ropePass);   // ground and real walls: never passed in front of (ropePass: except swinging)
    if (roped && b.plat && !wall && g.hero.rope.from === b && !g.hero.rope.leftFrom) { if (!inX) g.hero.rope.leftFrom = true; continue; }
    if (roped && b.plat && !wall) { if (inX && oy + P.halfH <= t + 1 && out.y + P.halfH >= t) { out.y = t - P.halfH; out.landed = true; out.box = b; out.platform = b.plat; } continue; }
    // Landing: feet cross the top from above.
    const feetOld = oy + P.halfH, feetNew = out.y + P.halfH;
    if (inX && feetOld <= t + 1 && feetNew >= t) {
      out.y = t - P.halfH;
      out.landed = true; out.box = b; out.platform = b.plat || b;
      continue;
    }
    // A wall she swung in front of (ropePass), let go of the rope still in front of it below its top: she was on the
    // street side of it, so that's where she is (never inside it).
    if (wall && b.plat.ropePass && inX && out.y + P.halfH > t + 2 && out.y - P.halfH < bt - 2 && ox + P.halfW > l + 1 && ox - P.halfW < r - 1) { out.x = l - P.halfW; out.hitX = true; continue; }
    // Head: crossing the underside from below.
    const headOld = oy - P.halfH, headNew = out.y - P.halfH;
    if (inX && headOld >= bt - 1 && headNew < bt) { out.y = bt + P.halfH; out.ceiling = true; continue; }
    // Sides: body overlaps a wall between its top and bottom. In a data
    // level, flying or swinging she passes in front of buildings' walls
    // (only their roofs catch her), so chaining swings over them isn't
    // punished by the building behind.
    if (g.c.water && b.plat && airborne && !wall) continue;   // (wall: a real wall she can't pass in front of, like the boathouse)
    const overlapY = out.y + P.halfH > t + 2 && out.y - P.halfH + (g.hero.crouch ? P.crouchDrop : 0) < bt - 2;
    // A small step (a car's hood to its roof, a kerb): on her feet she steps up it, no jump.
    if (overlapY && b.plat && g.hero.state === 'ground' && out.y + P.halfH - t <= P.stepUp && out.y + P.halfH - t > 0 && out.x + P.halfW > l && out.x - P.halfW < r) { out.y = t - P.halfH; out.landed = true; out.box = b; out.platform = b.plat; continue; }
    if (overlapY && out.x + P.halfW > l && out.x - P.halfW < r) {
      if (ox + P.halfW <= l + 1) { out.x = l - P.halfW; out.hitX = true; }
      else if (ox - P.halfW >= r - 1) { out.x = r + P.halfW; out.hitX = true; }
    }
  }
  return out;
}

// ---------- drones ----------
// Data levels: a drone that's locked on to her (seen long enough) shoots.
// The shots fly straight; buildings and cover stop them; a hit takes a
// quarter of her bar (which cold water drains too). Empty: back to the last roof.
function stepShots(g, dt) {
  const h = g.hero;
  if (h.hurtT > 0) h.hurtT -= dt;
  for (const d of g.drones) {
    if (d.scene) continue;   // busy with a scene (it shoots there)
    if (d.lock > 0 && h.spotted >= 1 && !(d.stun > 0) && !(d.down > 0)) {
      d.cool = (d.cool ?? DRONE.fireDelay) - dt;
      if (d.cool <= 0) {
        // Per drone (for difficulty): every, damage, aim (0 shoots where she is,
        // 1 leads her fully), spread (radians of wobble).
        d.cool = d.every ?? DRONE.fireEvery;
        const ox = d.x, oy = d.y + 20, sp = d.shotSpeed ?? DRONE.shotSpeed;
        let tx = h.x, ty = h.y + (h.crouch ? P.crouchDrop / 2 : 0);
        const lead = (d.aim2 ?? 0) * Math.hypot(tx - ox, ty - oy) / sp;
        tx += h.vx * lead; ty += h.vy * lead;
        const a = Math.atan2(tx - ox, ty - oy) + ((g.rng ? g.rng() : Math.random()) - 0.5) * 2 * (d.spread ?? DRONE.spread);
        g.shots.push({ x: ox, y: oy, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp, t: 0, dmg: d.damage ?? DRONE.hitDamage });
        g.events.push('shot');
      }
    } else d.cool = DRONE.fireDelay;
  }
  const top = h.y - P.halfH + (h.crouch ? P.crouchDrop : 0), bot = h.y + P.halfH;
  g.shots = g.shots.filter((q) => {
    q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.t > 2 || q.y > g.waterY) return false;
    if ((g.c.cover || []).some((c) => q.x > c.x && q.x < c.x + c.w && q.y > c.y && q.y < c.y + c.h)) return false;
    // Buildings are behind her (she climbs their fronts, swims past them): shots fly in front of them too. Blocks and cover stop them.
    if (g.boxes.some((b) => !b.ghost && !b.broken && !b.plat && q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1)) return false;
    if (q.npc) {
      if (!q.npc.down && Math.abs(q.x - q.npc.npc.x) < 12 && q.y > q.npc.npc.y - 46 && q.y < q.npc.npc.y) { q.npc.down = true; g.events.push('npcdown'); return false; }
      return true;
    }
    if (Math.abs(q.x - h.x) < P.halfW + 3 && q.y > top && q.y < bot && h.state !== 'caught') {
      if (!(h.hurtT > 0)) {
        h.health -= q.dmg ?? DRONE.hitDamage; h.hurtT = 0.5; h.warmWait = 2; g.events.push('hit');
        if (h.state === 'ground' || h.state === 'air') h.vx += Math.sign(q.vx) * 140;
        if (h.health <= 0) { g.events.push('down'); respawn(g); }
      }
      return false;
    }
    return true;
  });
}
// Sprinklers on a timer (on, off seconds; phase): running, their spray soaks her within reach, unless something's over her.
// Ground-level pieces she can't be in front of (flying, swinging): the ground, rubble, posts, sheds, a plinth.
const SOLID_KINDS = new Set(['lawn', 'rubble', 'post', 'shed', 'plinth']);

export function sprayOn(g, q) { const c = q.on + q.off; return ((g.t + (q.phase || 0)) % c + c) % c < q.on; }
function soaked(g) {
  const h = g.hero;
  return (g.c.sprinklers || []).some((q) => sprayOn(g, q) && Math.abs(h.x - q.x) < q.r && h.y > q.y - (q.h ?? 150)
    && !(g.c.cover || []).some((c) => h.x > c.x && h.x < c.x + c.w && c.y + c.h <= h.y - P.halfH + 2 && c.y > q.y - (q.h ?? 150) - 60));
}
// A noise at her position: drones that hear it (within r) come to check.
function noise(g, r, x = g.hero.x, y = g.hero.y) {
  if (!g.c.water) return;
  if ((g.c.sprinklers || []).some((q) => sprayOn(g, q) && Math.abs(q.x - x) < q.r + 160 && Math.abs(q.y - y) < 260)) r *= 0.4;   // the hiss covers it
  g.noises.push({ x, y, r, t: g.t });
  if (g.noises.length > 12) g.noises.shift();
  for (const d of g.drones) {
    if (d.down > 0 || d.stun > 0 || d.lock > 0 || d.scene) continue;
    // Heard if the sound reaches the drone, or reaches its light (the middle of its beam). Asleep, it only hears what reaches it.
    const R = r * (d.hear ?? 1) + 60, len = d.cone ?? DRONE.coneLen, a = d.aim ?? 0;
    const bx = d.x + Math.sin(a) * len * 0.6, by = d.y + 20 + Math.cos(a) * len * 0.6;
    if (Math.hypot(d.x - x, d.y - y) < R || (!d.asleep && Math.hypot(bx - x, by - y) < R)) {
      d.asleep = false; d.waiting = false;
      d.search = (d.searchTime ?? DRONE.search) * (r >= 400 ? 1.6 : 1); d.tx = x; d.ty = y; d.rush = r >= 400 ? 2.4 : 1.8;
      g.events.push('heard'); d.heardT = 1;
    }
  }
}
// Sound rules (data levels), each step: wading at a run splashes (walking doesn't); any steps on broken glass crunch
// (crawling is quiet); a car alarm, once set off, wails in pulses that every drone near it hears.
function stepSounds(g, dt) {
  const h = g.hero;
  h.noiseT = (h.noiseT || 0) - dt;
  if (h.state === 'ground' && !h.crouch && Math.abs(h.vx) > 20 && h.noiseT <= 0) {
    if ((g.c.glass || []).some((q) => h.x > q.x0 && h.x < q.x1)) { noise(g, 230); h.noiseT = 0.5; g.events.push('crunch'); }   // (glass crunches even walking, even under the water; crawl it)
    else if (wading(g) && Math.abs(h.vx) > 70) { noise(g, 150); h.noiseT = 0.8; }   // (wading at a walk is quiet)
  }
  for (const b of g.boxes) {
    const q = b.plat;
    if (!q || !q.alarm) continue;
    const p = q.alarmOf || q;   // (a car built in several steps is one car: one alarm)
    if (p !== q) { if (h.state === 'ground' && Math.abs(h.y + P.halfH - b.y0) < 2 && h.x > b.x0 - P.halfW && h.x < b.x1 + P.halfW && !p.alarmT && (p.alarm === 'any' || (h.landT > 0.15 && (h.impact || 0) > 300) || (!h.crouch && Math.abs(h.vx) > P.walk * P.walkSlow + 10))) { p.alarmT = p.alarmFor || 6; p.pulse = 0; g.events.push('alarm'); } continue; }
    const onIt = h.state === 'ground' && Math.abs(h.y + P.halfH - b.y0) < 2 && h.x > b.x0 - P.halfW && h.x < b.x1 + P.halfW;
    const rough = p.alarm === 'any' || (h.landT > 0.15 && (h.impact || 0) > 300) || (!h.crouch && Math.abs(h.vx) > P.walk * P.walkSlow + 10);   // a thump or running feet; walking or crawling across is gentle enough
    if (!p.alarmT && onIt && rough) { p.alarmT = p.alarmFor || 6; p.pulse = 0; g.events.push('alarm'); }
    if (p.alarmT > 0) {
      p.alarmT -= dt; p.pulse -= dt;
      if (p.pulse <= 0) { p.pulse = 1; noise(g, p.alarmR || 950, (b.x0 + b.x1) / 2, b.y0); }   // a car alarm carries a long way
      if (p.alarmT <= 0) p.alarmT = -1;   // (once: then it's dead)
    }
  }
}
// Which way each drone faces: the way it's moving, or else the way its beam points.
// Its lamp (where the beam starts) is at (x, y + 20), at the front; the body
// trails behind it (DRONE.body px), so the hook catches it there too.
function faceDrones(g, dt) {
  for (const d of g.drones) {
    let vx = dt > 0 ? (d.x - (d.lastX ?? d.x)) / dt : 0; d.lastX = d.x;
    if (Math.abs(vx) > 1500) vx = 0;   // put back where it started (a reset), not flying
    d.vxs = (d.vxs ?? 0) + (vx - (d.vxs ?? 0)) * Math.min(1, dt * 6);
    if (Math.abs(d.vxs) > 12) d.face = Math.sign(d.vxs);
    else if (Math.abs(d.aim ?? 0) > 0.22) d.face = Math.sign(d.aim);
    else d.face ??= d.dir || 1;
  }
}
export function droneBody(d) { return { x: d.x - (d.face || d.dir || 1) * DRONE.body, y: d.y + 2 }; }
function nearDrone(d, x, y) { const b = droneBody(d); return Math.min(Math.hypot(x - d.x, y - d.y), Math.hypot(x - b.x, y - b.y)); }
function stepDrones(g, dt) {
  if (g.c.water) return stepDronesData(g, dt);
  for (const d of g.drones) {
    if (d.down > 0) {
      d.down -= dt;
      if (d.fallY < 40) { d.vy += P.gravity * 0.5 * dt; d.fallY += d.vy * dt; }
      if (d.down <= 0) { d.x = d.x0; d.dir = 1; d.fallY = d.y; }
      continue;
    }
    const h = g.hero;
    if (d.lock > 0) {
      // Locked on: the beam follows her and the drone drifts after her.
      const want = Math.max(-0.9, Math.min(0.9, Math.atan2(h.x - d.x, Math.max(1, h.y - d.y - 20))));
      d.aim += Math.max(-1.6 * dt, Math.min(1.6 * dt, want - d.aim));
      const dx = h.x - d.x;
      d.x += Math.max(-DRONE.speed * 1.4 * dt, Math.min(DRONE.speed * 1.4 * dt, dx));
      d.x = Math.max(d.x0, Math.min(d.x1, d.x));
      d.lock -= dt;
      if (d.lock <= 0) d.phase = Math.asin(Math.max(-1, Math.min(1, d.aim / DRONE.sweep)));
      continue;
    }
    d.x += d.dir * DRONE.speed * dt;
    if (d.x > d.x1) { d.x = d.x1; d.dir = -1; }
    if (d.x < d.x0) { d.x = d.x0; d.dir = 1; }
    d.phase += DRONE.sweepRate * dt;
    d.aim = Math.sin(d.phase) * DRONE.sweep;
  }
}
// Data levels: drones have moods. Patrol (sweeping their lane), suspect
// (searching a spot where they glimpsed her or heard something), alert
// (locked on, following her). A hooked drone is stunned: no light.
function stepDronesData(g, dt) {
  const h = g.hero;
  // An angry drone (locked on to her) wakes any sleeper near it, and the sleeper comes to look where she is.
  for (const a of g.drones) {
    if (!(a.lock > 0) || a.scene || a.down > 0 || a.stun > 0 || a.asleep) continue;
    for (const d of g.drones) {
      if (!d.asleep || d === a || Math.hypot(d.x - a.x, d.y - a.y) > DRONE.wakeR) continue;
      d.asleep = false; d.waiting = false;
      d.search = (d.searchTime ?? DRONE.search) * 1.6; d.tx = h.x; d.ty = h.y; d.rush = 2.4;
      g.events.push('woken'); d.heardT = 1;
    }
  }
  for (const d of g.drones) {
    const spd = d.speed ?? DRONE.speed, srch = d.searchTime ?? DRONE.search;
    if (d.stun > 0) {
      d.stun -= dt;
      if (d.stun <= 0) { d.search = srch; d.phase = 0; }
      d.mood = 'stun';
      continue;
    }
    const lo = d.x0 - 220, hi = d.x1 + 220;   // searching, it may leave its lane a little
    if (d.asleep) { d.mood = 'asleep'; continue; }   // parked, light off: woken by noise (see noise)
    if (d.waiting && !d.scene) {
      // Waiting for its scene: it hovers where it is, sweeping.
      d.phase += (d.sweepRate ?? DRONE.sweepRate) * dt; const want = Math.sin(d.phase) * DRONE.sweep;
      d.aim += Math.max(-1.4 * dt, Math.min(1.4 * dt, want - d.aim)); d.mood = 'patrol';
      continue;
    }
    if (d.scene && !d.scene.done) {
      // A scene: it goes after someone else. Hovers over them, light on them, shooting.
      const q = d.scene;
      d.x += Math.max(-spd * 1.4 * dt, Math.min(spd * 1.4 * dt, q.npc.x - 60 - d.x));
      const want = Math.max(-0.9, Math.min(0.9, Math.atan2(q.npc.x - d.x, Math.max(1, q.npc.y - 30 - d.y - 20))));
      d.aim += Math.max(-1.6 * dt, Math.min(1.6 * dt, want - d.aim));
      const close = Math.abs(d.x - (q.npc.x - 60)) < 140;   // it flies in first; it fires only once it's over them
      d.cool = (d.cool ?? 0.6) - dt;
      if (d.cool <= 0 && !q.down && close) {
        d.cool = 0.7;
        const ox = d.x, oy = d.y + 20, tx = q.npc.x, ty = q.npc.y - 25, L = Math.hypot(tx - ox, ty - oy) || 1;
        g.shots.push({ x: ox, y: oy, vx: (tx - ox) / L * DRONE.shotSpeed, vy: (ty - oy) / L * DRONE.shotSpeed, t: 0, npc: q });
        g.events.push('shot');
      }
      if (q.down) { q.downT += dt; if (q.downT > 1.6) { q.done = true; d.scene = null; d.search = srch; d.tx = q.npc.x; d.ty = q.npc.y; } }
      d.mood = 'alert';
      continue;
    }
    if (d.lock > 0) {
      const want = Math.max(-0.9, Math.min(0.9, Math.atan2(h.x - d.x, Math.max(1, h.y - d.y - 20))));
      d.aim += Math.max(-1.6 * dt, Math.min(1.6 * dt, want - d.aim));
      d.x += Math.max(-spd * 1.4 * dt, Math.min(spd * 1.4 * dt, h.x - d.x));
      d.x = Math.max(lo, Math.min(hi, d.x));
      d.lock -= dt;
      if (d.lock <= 0) { d.search = srch; d.tx = h.x; d.ty = h.y; }
      d.mood = 'alert';
      continue;
    }
    if (d.search > 0) {
      // Fly over the spot and sweep around it.
      d.search -= dt;
      const rush = d.rush || 1.3;   // to a noise it comes fast (a loud one, faster)
      d.x += Math.max(-spd * rush * dt, Math.min(spd * rush * dt, d.tx - d.x));
      if (Math.abs(d.tx - d.x) < 20) d.rush = 0;
      d.x = Math.max(lo, Math.min(hi, d.x));
      const want = Math.max(-0.9, Math.min(0.9, Math.atan2(d.tx - d.x, Math.max(1, d.ty - d.y - 20)) + Math.sin(g.t * 2.6) * 0.3));
      d.aim += Math.max(-1.4 * dt, Math.min(1.4 * dt, want - d.aim));
      if (d.search <= 0) d.phase = Math.asin(Math.max(-1, Math.min(1, d.aim / DRONE.sweep)));
      d.mood = 'suspect';
      continue;
    }
    // Patrol: back into its lane, then to and fro, sweeping.
    if (d.x < d.x0 - 1) { d.x += spd * dt; d.dir = 1; }
    else if (d.x > d.x1 + 1) { d.x -= spd * dt; d.dir = -1; }
    else {
      d.x += d.dir * spd * dt;
      if (d.x > d.x1) { d.x = d.x1; d.dir = -1; }
      if (d.x < d.x0) { d.x = d.x0; d.dir = 1; }
    }
    d.phase += (d.sweepRate ?? DRONE.sweepRate) * dt;
    const want = Math.sin(d.phase) * DRONE.sweep;
    d.aim += Math.max(-1.4 * dt, Math.min(1.4 * dt, want - d.aim));
    d.mood = 'patrol';
  }
}
export function beamAngle(d) { return d.aim ?? Math.sin(d.phase) * DRONE.sweep; }  // 0 = straight down
export function inBeam(g, d, x, y) {
  if (d.down > 0 || d.stun > 0 || d.asleep) return false;
  const ox = d.x, oy = d.y + 20, len = d.cone ?? DRONE.coneLen;
  const dx = x - ox, dy = y - oy;
  const dist = Math.hypot(dx, dy);
  if (dist > len || dy <= 0) return false;
  const ang = Math.atan2(dx, dy) - beamAngle(d);   // angle from straight down
  const half = d.width ?? DRONE.coneHalf;
  if (Math.abs(ang) > half) return false;
  d.edgeHit = Math.abs(ang) > half * (d.edge ?? DRONE.edge) || dist > len * 0.85;
  // Cover blocks the light.
  for (const c of g.c.cover) {
    if (segRect(ox, oy, x, y, c)) return false;
  }
  // Indoor walls and floors keep the light out too.
  if (lineBlocked(g, ox, oy, x, y)) return false;
  return true;
}
function segRect(x0, y0, x1, y1, r) {
  // Does the segment cross the rect? Sample along it: cheap and plenty here.
  for (let i = 1; i < 24; i += 1) {
    const t = i / 24, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  }
  return false;
}
function checkDetection(g, dt) {
  const h = g.hero;
  let lit = false;
  const cy = h.crouch ? h.y + P.crouchDrop / 2 : h.y;   // down low, only her lower body can be seen
  let rate = 0;
  for (const d of g.drones) {
    if (!inBeam(g, d, h.x, cy)) continue;
    lit = true;
    if (g.c.water && d.edgeHit && !(d.lock > 0)) {
      // The edge of the light only glimpses her: the drone gets suspicious
      // and comes to look; the catch meter fills slowly.
      rate = Math.max(rate, 0.35 * DRONE.spot / (d.spot ?? DRONE.spot)); d.search = d.searchTime ?? DRONE.search; d.tx = h.x; d.ty = h.y;
    } else { rate = Math.max(rate, DRONE.spot / (d.spot ?? DRONE.spot)); d.lock = 0.6; g.seen = true; }   // (seen: no 'undetected' this run)
  }
  h.spotted = lit ? h.spotted + rate * dt / DRONE.spot : Math.max(0, h.spotted - dt / DRONE.forget);
  if (g.c.water) {
    // Hidden: a drone is about and something over her keeps its light off her.
    const top = h.y - P.halfH + (h.crouch ? P.crouchDrop : 0);
    const near = g.drones.some((d) => !(d.down > 0) && !(d.stun > 0) && Math.abs(d.x - h.x) < 700);
    const over = (g.c.cover || []).some((c) => h.x > c.x && h.x < c.x + c.w && c.y + c.h <= top + 2 && c.y + c.h > top - 160)
      || g.boxes.some((b) => !b.ghost && !b.broken && b.opaque && h.x > b.x0 && h.x < b.x1 && b.y1 <= top + 2 && b.y1 > top - 160);
    h.hidden = near && over && !lit;
  }
  h.lit = lit;
  if (h.spotted >= 1 && g.c.water) h.spotted = 1;   // data levels: seen long enough, the drone opens fire (stepShots)
  else if (h.spotted >= 1) {
    h.state = 'caught'; h.caughtT = 1.4; h.rope = null; h.hook = null; h.held = false; h.spotted = 0;
    g.events.push('caught');
  }
}

function checkRescue(g) {
  const h = g.hero, s = g.c.survivor;
  if (Math.abs(h.x - s.x) < 70 && Math.abs(h.y + P.halfH - s.y) < 30 && h.state === 'ground') {
    g.rescued = true; g.events.push('rescued');
  }
}
