// Swing prototype: the grappling-hook physics and the course rules.
// Pure logic, no DOM, so it runs in Node for tests.
// World units are pixels at zoom 1; x runs right, y runs DOWN; the water
// surface is y = 0, so everything above water has negative y.

export const P = {
  gravity: 1500,
  maxRope: 420,        // how far the hook reaches
  minRope: 34,
  swingAssist: 320,    // extra push along the swing in the way she's already moving (keeps arcs lively)
  launch: 420,         // shot from a roof: the yank that lifts her off her feet into the swing
  clearReel: 520,      // a rope that would drag her through the water shortens itself this fast
  waterPull: 600,      // hooked from the water: the rope hauls her out this fast
  maxSpeed: 1100,      // nothing goes faster than this
  pick: 26,            // a touch this close to something solid counts as on it
  jumpOff: 430,        // jump while on the rope: let go and spring up
  waterLeap: 560,      // jump while swimming: leap out of the water
  hookSpeed: 4200,     // how fast the hook flies out
  releaseBoost: 1.15,  // speed kept when letting go of a swing
  releaseLift: 120,    // a pop upward on release
  releaseForward: 220, // and a push forward, the way she's going
  airDrag: 0.04,       // per second
  hopUp: 470,          // jump
  walk: 175,           // running speed on a roof
  walkAccel: 2400,
  walkFriction: 10,    // per second on a roof with no input
  airControl: 380,     // sideways push in the air (px/s²)
  pump: 620,           // push along the swing while holding a direction on the rope
  halfW: 9, halfH: 22, // body box (center to edge)
  handUp: 26,          // hand is this far above the body center
  swimSpeed: 150,
  climbSpeed: 55,      // up a wall or pole, holding toward it
  mantleTime: 0.7,     // the pull-up over a roof edge
  wallJumpX: 360, wallJumpY: 480,  // jump off a wall
  swimTime: 10,         // seconds in the water before she's pulled back to the checkpoint
  climbOut: 46,        // a platform this close above the water can be climbed onto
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
  for (const p of c.platforms) out.push({ x0: p.x, y0: p.top, x1: p.x + p.w, y1: 0, ledge: true });
  for (const p of c.props) {
    const spec = PROPS[p.type];
    const w = p.h * spec.aspect, left = p.x - w / 2, topY = spec.sink - p.h;
    for (const [a, b, cc, d] of spec.boxes) out.push({ x0: left + a * w, y0: topY + b * p.h, x1: left + cc * w, y1: Math.min(0, topY + d * p.h) });
  }
  for (const r of c.cover) out.push({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h });
  return out;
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
    if (t0 <= t1 && t0 > 2 && (!best || t0 < best.t)) best = { t: t0, x: ox + dx * t0, y: oy + dy * t0 };
  }
  for (const d of g.drones) {
    if (d.down > 0) continue;
    const fx = d.x - ox, fy = d.y - oy, t = fx * dx + fy * dy;
    if (t < 0 || t > len) continue;
    if (Math.hypot(fx - dx * t, fy - dy * t) < 30 && (!best || t < best.t)) best = { t, x: d.x, y: d.y, drone: d };
  }
  return best;
}

// ---------- state ----------
export function createGame(c = course()) {
  const g = {
    c, anchors: anchorsOf(c), solids: solidsOf(c), mask: null,
    t: 0,
    hero: {
      x: c.start.x, y: c.start.y - P.halfH, vx: 0, vy: 0, face: 1,
      state: 'ground', rope: null, hook: null, swimT: 0, landT: 0,
      checkpoint: { x: c.start.x, y: c.start.y - P.halfH },
      spotted: 0, caughtT: 0,
    },
    drones: c.drones.map((d) => ({ ...d, x: d.x0, dir: 1, phase: 0, aim: 0, lock: 0, down: 0, fallY: 0, vy: 0 })),
    rescued: false,
    dir: 0,
    events: [],
  };
  return g;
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
  for (const a of g.anchors) consider(a.x, a.y, null);
  for (const d of g.drones) if (d.down <= 0) consider(d.x, d.y + 22, d);
  return best;
}

// ---------- input ----------
// Three controls: a direction (-1, 0, 1) from the left-hand buttons, a hook
// button (hold to swing, let go to fly) and a jump button.
export function setDir(g, dir) {
  const h = g.hero;
  g.dir = dir;
  if (dir) h.face = dir;
}
export function hookDown(g) {
  const h = g.hero;
  if (g.rescued || h.state === 'caught') return;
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
      if (y > -2) continue;  // nothing under the water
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
    if (d.down > 0) continue;
    const dist = Math.hypot(wx - d.x, wy - d.y);
    if (dist < 40 && (!best || dist < best.dist)) best = { x: d.x, y: d.y, dist, drone: d };
  }
  if (g.mask) {
    const m = maskHit(g, wx, wy);
    if (m && (!best || m.dist < best.dist)) best = m;
    return best;
  }
  for (const r of g.solids) {
    const cx = Math.max(r.x0, Math.min(r.x1, wx)), cy = Math.max(r.y0, Math.min(r.y1, wy));
    const dist = Math.hypot(wx - cx, wy - cy);
    if (cy > -2) continue;  // nothing under the water
    if (dist <= P.pick && (!best || dist < best.dist - 0.5)) best = { x: cx, y: cy, dist, ledge: r.ledge && Math.abs(cy - r.y0) < P.pick ? r : null };
  }
  return best;
}
export function shootAt(g, wx, wy) {
  const h = g.hero;
  if (g.rescued || h.state === 'caught' || h.state === 'mantle') return false;
  h.held = true;
  h.rope = null;
  const ox = h.x, oy = h.y - P.handUp;
  if (wx !== ox) h.face = Math.sign(wx - ox);
  const hit = pickAt(g, wx, wy);
  if (hit && !hit.drone) { const f = onNearFace(g, hit.x, hit.y, ox, oy); if (f) { hit.x = f.x; hit.y = f.y; hit.ledge = null; } }
  const d = hit ? Math.hypot(hit.x - ox, hit.y - oy) : Infinity;
  if (!hit || d > P.maxRope) {
    const a = Math.atan2(wy - oy, wx - ox), L = Math.min(P.maxRope, Math.hypot(wx - ox, wy - oy));
    h.hook = { miss: true, x: ox + Math.cos(a) * L, y: oy + Math.sin(a) * L, t: 0, dur: L / P.hookSpeed };
    g.events.push('miss');
    return false;
  }
  h.hook = { x: hit.x, y: hit.y, drone: hit.drone || null, ledge: hit.ledge || null, t: 0, dur: d / P.hookSpeed };
  return true;
}

export function hookUp(g) {
  const h = g.hero;
  h.held = false;
  h.hook = null;
  if (h.rope) letGo(g);
}
export function jump(g) {
  const h = g.hero;
  if (h.state === 'mantle') return;
  if (h.rope) {
    // Spring off: let go and kick upward.
    h.rope = null; h.held = false;
    h.vy = Math.min(h.vy, 0) - P.jumpOff; h.state = 'air';
    g.events.push('springoff');
    return;
  }
  if (h.state === 'climb') {
    // Kick off the wall.
    h.vx = -h.wall.side * P.wallJumpX; h.vy = -P.wallJumpY; h.face = -h.wall.side;
    h.state = 'air'; h.wall = null; h.kickT = 0.25;
    g.events.push('walljump');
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

// ---------- rope wrapping ----------
// The rope can't pass through buildings or poles: it bends around their
// corners as she swings past them and unbends when she swings back.
// rope.bends holds the corners in order from the anchor; she swings from
// the last one, and rope.len is the free length from there.
export function ropePivot(r) { return r.bends && r.bends.length ? r.bends[r.bends.length - 1] : r; }
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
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
function inTri(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = cross(bx - ax, by - ay, px - ax, py - ay), d2 = cross(cx - bx, cy - by, px - bx, py - by), d3 = cross(ax - cx, ay - cy, px - cx, py - cy);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
function ropeWrap(g, r, px, py, hx, hy) {
  if (!r.bends) r.bends = [];
  // Unwrap: the rope has swung back past a corner.
  while (r.bends.length && r.bends[r.bends.length - 1].dir) {
    const B = r.bends[r.bends.length - 1], A = r.bends.length > 1 ? r.bends[r.bends.length - 2] : r;
    if (cross(B.x - A.x, B.y - A.y, hx - B.x, hy - B.y) * B.dir < 0) {
      r.bends.pop();
      const d = Math.hypot(B.x - A.x, B.y - A.y);
      r.len += d; r.target += d;
    } else break;
  }
  // Wrap: the rope from the pivot to her hand now cuts through something.
  for (let n = 0; n < 3; n += 1) {
    const A = ropePivot(r);
    let best = null, near = null;
    for (const q of g.solids) {
      if (A.x > q.x0 + 0.5 && A.x < q.x1 - 0.5 && A.y > q.y0 + 0.5 && A.y < q.y1 - 0.5) continue;   // hooked inside a beam or pole: not in its way
      if (!segHitsRect(A.x, A.y, hx, hy, q)) continue;
      for (const [cx, cy] of [[q.x0 - 1.5, q.y0 - 1.5], [q.x1 + 1.5, q.y0 - 1.5], [q.x0 - 1.5, q.y1 + 1.5], [q.x1 + 1.5, q.y1 + 1.5]]) {
        if (Math.hypot(cx - A.x, cy - A.y) < 2) continue;
        // Fallback when she was dragged across a corner rather than swung
        // past it: the corner closest to the rope's line.
        const sx_ = hx - A.x, sy_ = hy - A.y, sl = sx_ * sx_ + sy_ * sy_ || 1;
        const u = Math.max(0, Math.min(1, ((cx - A.x) * sx_ + (cy - A.y) * sy_) / sl));
        const dl = Math.hypot(A.x + sx_ * u - cx, A.y + sy_ * u - cy);
        if (u > 0.02 && u < 0.98 && (!near || dl < near.dl)) near = { x: cx, y: cy, dl };
        if (!inTri(cx, cy, A.x, A.y, px, py, hx, hy)) continue;
        // The corner the rope meets first as it sweeps from the old line.
        const ang = Math.abs(Math.atan2(cross(px - A.x, py - A.y, cx - A.x, cy - A.y), (px - A.x) * (cx - A.x) + (py - A.y) * (cy - A.y)));
        if (!best || ang < best.ang) best = { x: cx, y: cy, ang };
      }
    }
    if (!best) best = near;
    if (!best) break;
    const d = Math.hypot(best.x - A.x, best.y - A.y);
    const dir = Math.sign(cross(best.x - A.x, best.y - A.y, hx - best.x, hy - best.y)) || 1;
    r.bends.push({ x: best.x, y: best.y, dir });
    r.len = Math.max(10, r.len - d); r.target = Math.max(10, r.target - d);
    px = best.x + (px - A.x) * 0.001; py = best.y + (py - A.y) * 0.001;
  }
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
  if (k.drone) {
    // Yank the drone down into the water.
    k.drone.down = DRONE.respawn; k.drone.vy = 300; k.drone.fallY = k.drone.y;
    h.vx += Math.sign(k.drone.x - h.x) * 60;
    g.events.push('yank');
    return;
  }
  const dx = k.x - h.x, dy = k.y - (h.y - P.handUp), d = Math.hypot(dx, dy) || 1;
  // The rope is as long as the shot. If the bottom of that arc would drag
  // her through the water, it will shorten itself smoothly to clear it.
  const clear = -14 - P.halfH - P.handUp - k.y;
  h.rope = { x: k.x, y: k.y, len: d, target: Math.max(P.minRope, Math.min(d, clear)), ledge: k.ledge || null, t: 0, fromWater: h.state === 'swim', bends: [] };
  if (P.bite) { h.vx += dx / d * P.bite; h.vy += dy / d * P.bite; }
  // Shot from a roof: she's pulled off her feet into the swing.
  if (h.state === 'ground' || h.state === 'climb') { h.vx += dx / d * P.launch; h.vy += dy / d * P.launch; h.y -= 2; }
  if (h.state === 'ground' || h.state === 'swim' || h.state === 'climb') { h.state = 'air'; h.wall = null; }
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
  g.events.push('release');
}

// ---------- step ----------
export function step(g, dt) {
  g.t += dt;
  const h = g.hero;
  stepDrones(g, dt);
  if (g.rescued) return;
  if (h.state === 'caught') {
    h.caughtT -= dt;
    if (h.caughtT <= 0) respawn(g);
    return;
  }

  // Hook in flight.
  if (h.hook) {
    h.hook.t += dt;
    if (h.hook.t >= h.hook.dur) { if (h.hook.miss) h.hook = null; else attach(g); }
  }

  if (h.state === 'swim') {
    // Swimming into a wall: grab it.
    const w = wallTouch(g, h, g.dir || 0, true);
    if (w) { startClimb(g, w); return; }
    return stepSwim(g, dt);
  }
  if (h.state === 'climb') return stepClimb(g, dt);
  if (h.state === 'mantle') return stepMantle(g, dt);

  // Integrate.
  const onRope = !!h.rope;
  const dir = g.dir || 0;
  if (h.state !== 'ground' || onRope) {
    h.vy += P.gravity * dt;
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
    } else if (dir && !onRope) {
      if (h.vx * dir < P.walk) h.vx += dir * P.airControl * dt;
    }
  } else {
    if (dir) h.vx += Math.max(-P.walkAccel * dt, Math.min(P.walkAccel * dt, dir * P.walk - h.vx));
    else h.vx *= Math.max(0, 1 - P.walkFriction * dt);
    h.vy = 0;
  }
  // The rope shortens only to keep her out of the water (or to haul her out of it).
  if (onRope) {
    const r = h.rope;
    r.t += dt;
    const wet = h.y + P.halfH > -6;
    if (wet) r.target = Math.min(r.target, r.len - 1);
    if (r.len > r.target) r.len = Math.max(r.target, r.len - (wet ? P.waterPull : P.clearReel) * dt);
  }
  h.vyBefore = h.vy;
  let nx = h.x + h.vx * dt, ny = h.y + h.vy * dt;

  // Rope: an inextensible line from the anchor to her hand.
  if (onRope) {
    const r = h.rope;
    ropeWrap(g, r, h.x, h.y - P.handUp, nx, ny - P.handUp);
    const pv = ropePivot(r);
    const hx = nx, hy = ny - P.handUp;
    const dx = hx - pv.x, dy = hy - pv.y;
    const d = Math.hypot(dx, dy);
    if (d > r.len) {
      const ux = dx / d, uy = dy / d;
      nx = pv.x + ux * r.len; ny = pv.y + uy * r.len + P.handUp;
      // The rope catches: speed that would stretch it is turned along the
      // swing instead of lost.
      const out = h.vx * ux + h.vy * uy;
      if (out > 0) {
        const speed = Math.hypot(h.vx, h.vy);
        h.vx -= out * ux; h.vy -= out * uy;
        const t = Math.hypot(h.vx, h.vy);
        if (t > 1) { const k = Math.min(speed, t + out * 0.7) / t; h.vx *= k; h.vy *= k; }
      }
      if (h.state !== 'ground') h.state = 'swing';
    }
  }

  // The rope bent over a roof's edge and she's been hauled up to it: pull
  // up and over onto the roof.
  if (onRope && h.rope.bends && h.rope.bends.length) {
    const B = h.rope.bends[h.rope.bends.length - 1];
    if (Math.hypot(nx - B.x, ny - P.handUp - B.y) < 18) {
      for (const p of g.c.platforms) {
        if (p.top > -40 || Math.abs(B.y - (p.top - 1.5)) > 1) continue;
        const side = Math.abs(B.x - (p.x - 1.5)) < 1 ? 1 : Math.abs(B.x - (p.x + p.w + 1.5)) < 1 ? -1 : 0;
        if (!side) continue;
        const wx = side > 0 ? p.x : p.x + p.w;
        h.x = wx - side * P.halfW; h.y = Math.max(ny, p.top - P.halfH + 4); h.vx = 0; h.vy = 0;
        h.rope = null; h.hook = null; h.face = side;
        h.state = 'mantle';
        h.mantle = { t: 0, dur: P.mantleTime, side, fx: h.x, fy: h.y, tx: wx + side * (P.halfW + 8), ty: p.top - P.halfH };
        g.events.push('pullup');
        return;
      }
    }
  }
  // Hooked onto a roof edge and hauled up to it: climb over onto the roof.
  if (onRope && h.rope.ledge && !(h.rope.bends && h.rope.bends.length) && Math.hypot(nx - h.rope.x, ny - P.handUp - h.rope.y) < 46) {
    const L = h.rope.ledge;
    nx = Math.max(L.x0 + P.halfW, Math.min(L.x1 - P.halfW, h.rope.x + Math.sign(h.rope.x - h.x || 1) * 14));
    ny = L.y0 - P.halfH; h.vx *= 0.3; h.vy = 0; h.rope = null; h.held = false;
    h.state = 'ground'; h.landT = 0.2; g.events.push('mantle');
    h.x = nx; h.y = ny;
    if (!h.lit) h.checkpoint = { x: h.x, y: h.y };
    checkDetection(g, dt); checkRescue(g);
    return;
  }

  // Platforms.
  const was = h.state;
  const res = collide(g, h.x, h.y, nx, ny);
  h.x = res.x; h.y = res.y;
  if (res.hitX) h.vx = 0;
  if (res.ceiling) h.vy = Math.max(0, h.vy);
  if (res.landed && !(onRope && h.vy < -10)) {
    h.vy = 0;
    if (was !== 'ground') { h.landT = 0.25; h.impact = h.vyBefore || 0; g.events.push('land'); }
    h.state = 'ground';
    if (h.rope && h.held) { /* stays hooked while reeling on the roof */ } else if (h.rope) h.rope = null;
    // A fresh landing on a roof (not a boat or wreck) is a checkpoint, unless a drone is on her.
    if (was !== 'ground' && !h.lit && !['raft', 'boat', 'car', 'crates', 'barrel'].includes(res.platform.kind)) {
      h.checkpoint = { x: h.x, y: h.y };
    }
  } else if (h.state === 'ground' && !res.landed) {
    h.state = onRope ? 'swing' : 'air';
  }
  const sp = Math.hypot(h.vx, h.vy);
  if (sp > P.maxSpeed) { h.vx *= P.maxSpeed / sp; h.vy *= P.maxSpeed / sp; }
  if (h.landT > 0) h.landT -= dt;
  if (dir) h.face = dir;
  else if (Math.abs(h.vx) > 30 && h.state !== 'swing' && h.state !== 'ground') h.face = Math.sign(h.vx);

  // On the rope, swung against a wall and steering into it: let go of the
  // rope and grab the wall.
  if (h.rope && h.state === 'swing' && dir && res.hitX) {
    const w = wallTouch(g, h, dir, true);
    if (w && w.side === dir) { startClimb(g, w); return; }
  }
  // Flying or falling into a wall (not on a rope): grab it.
  if (h.kickT > 0) h.kickT -= dt;
  if (!h.rope && h.state === 'air' && !(h.kickT > 0)) {
    const w = wallTouch(g, h, g.dir || Math.sign(h.vx), res.hitX);
    if (w) { startClimb(g, w); return; }
  }

  // Into the water (unless a rope is hauling her out of it).
  if (h.y - P.halfH * 0.3 > 0 && !h.rope) {
    h.state = 'swim'; h.rope = null; h.hook = null; h.swimT = 0;
    h.vy *= 0.2; h.vx *= 0.4;
    g.events.push('splash');
  }

  checkDetection(g, dt);
  checkRescue(g);
}

function stepSwim(g, dt) {
  const h = g.hero;
  h.swimT += dt;
  // Float with the head just above the surface.
  const rest = P.halfH * 0.55;
  h.vy += (rest - h.y) * 30 * dt; h.vy *= Math.max(0, 1 - 6 * dt);
  const dir = g.dir || 0;
  if (dir) h.vx += (dir * P.swimSpeed - h.vx) * Math.min(1, 4 * dt);
  else h.vx *= Math.max(0, 1 - 3 * dt);
  h.x += h.vx * dt; h.y += h.vy * dt;
  if (Math.abs(h.vx) > 5) h.face = Math.sign(h.vx);
  // Low platforms can be climbed onto from the water.
  for (const p of g.c.platforms) {
    if (p.top < -P.climbOut) continue;
    if (h.x + P.halfW > p.x - 6 && h.x - P.halfW < p.x + p.w + 6) {
      h.x = Math.max(p.x + P.halfW, Math.min(p.x + p.w - P.halfW, h.x));
      h.y = p.top - P.halfH; h.vx = 0; h.vy = 0; h.state = 'ground'; h.landT = 0.25;
      g.events.push('climb');
      return;
    }
  }
  // Higher walls stop her.
  for (const p of g.c.platforms) {
    if (h.x + P.halfW > p.x && h.x - P.halfW < p.x + p.w) {
      h.x = h.vx > 0 ? p.x - P.halfW : p.x + p.w + P.halfW; h.vx = 0;
    }
  }
  if (h.swimT > P.swimTime) respawn(g);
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
    if (p.top > -40) continue;  // debris is stood on, not climbed
    out.push({ x0: p.x, x1: p.x + p.w, top: p.top, ledge: p });
  }
  for (const p of g.c.props) {
    const spec = PROPS[p.type];
    const w = p.h * spec.aspect, left = p.x - w / 2, topY = spec.sink - p.h;
    for (const [a, b, c2, d] of spec.boxes) {
      const bw = (c2 - a) * w;
      if (bw > 60 || (d - b) * p.h < Math.max(60, bw * 3)) continue;  // only tall, narrow posts and trunks
      out.push({ x0: left + a * w, x1: left + c2 * w, top: topY + b * p.h, ledge: null, post: true });
    }
  }
  g.climbs = out;
  return out;
}
function wallTouch(g, h, dir, bumped) {
  for (const c of climbables(g)) {
    if (h.y + P.halfH < c.top + 6 || h.y - P.halfH > 2) continue;  // her body must overlap its height
    if (c.post) {
      // Poles: grab when she's across one and steering toward it.
      if (!dir || h.x + P.halfW < c.x0 - 4 || h.x - P.halfW > c.x1 + 4) continue;
      return { x: dir > 0 ? c.x0 : c.x1, side: dir, top: c.top, ledge: null, post: true };
    }
    // Building sides: grab when touching one, moving or steering into it.
    if (Math.abs(h.x + P.halfW - c.x0) < 3 && (bumped || dir > 0 || h.vx > 0)) return { x: c.x0, side: 1, top: c.top, ledge: c.ledge };
    if (Math.abs(h.x - P.halfW - c.x1) < 3 && (bumped || dir < 0 || h.vx < 0)) return { x: c.x1, side: -1, top: c.top, ledge: c.ledge };
  }
  return null;
}
function startClimb(g, w) {
  const h = g.hero;
  h.state = 'climb'; h.wall = w; h.vx = 0; h.vy = 0; h.face = w.side; h.rope = null; h.swimT = 0;
  h.x = w.x - w.side * P.halfW;
  if (h.y > -P.halfH * 0.6) h.y = -P.halfH * 0.6;  // pull up out of the water a little
  g.events.push('grab');
}
// The pull-up: up first, then over the edge, then onto her feet.
function stepMantle(g, dt) {
  const h = g.hero, m = h.mantle;
  m.t += dt;
  const k = Math.min(1, m.t / m.dur);
  const u = Math.min(1, k / 0.55), up = u * u * (3 - 2 * u);   // hangs a beat, hauls up, settles
  const o = Math.min(1, Math.max(0, (k - 0.2) / 0.6)), over = o * o * (3 - 2 * o);   // and over the edge
  h.y = m.fy + (m.ty - m.fy) * up;
  h.x = m.fx + (m.tx - m.fx) * over;
  h.mantleK = k;
  if (k >= 1) {
    h.state = 'ground'; h.landT = 0.18; h.mantle = null; h.vx = 0; h.vy = 0;
    if (!h.lit) h.checkpoint = { x: h.x, y: h.y };
    g.events.push('climbup');
  }
}
function stepClimb(g, dt) {
  const h = g.hero, w = h.wall, dir = g.dir || 0;
  if (dir === w.side) h.y -= P.climbSpeed * dt;            // toward the wall: climb
  else if (dir === -w.side) {                               // away: let go
    h.state = 'air'; h.vx = dir * 60; h.wall = null; return;
  }
  // Over the top: a pull-up and roll onto the roof (see stepMantle).
  // A roof: she grabs the edge as soon as her shoulders reach it. A pole:
  // she climbs until her feet are near the top and hangs there.
  if (w.ledge ? h.y - P.halfH + 6 <= w.top : h.y + P.halfH <= w.top + 8) {
    if (w.ledge) {
      h.state = 'mantle'; h.wall = null;
      h.mantle = { t: 0, dur: P.mantleTime, side: w.side, fx: h.x, fy: h.y, tx: w.x + w.side * (P.halfW + 8), ty: w.top - P.halfH };
      g.events.push('pullup');
    } else h.y = w.top + 8 - P.halfH;                       // top of a pole: hang there
  }
  checkDetection(g, dt);
}

export function respawn(g) {
  const h = g.hero;
  Object.assign(h, { x: h.checkpoint.x, y: h.checkpoint.y, vx: 0, vy: 0, state: 'ground', rope: null, hook: null, swimT: 0, spotted: 0, held: false, wall: null, mantle: null });
  g.dir = 0;
  g.events.push('respawn');
}

// Swept box against platform tops and sides. Platforms run from their top
// down into the water, so only tops and sides matter.
export function collide(g, ox, oy, nx, ny) {
  const out = { x: nx, y: ny, landed: false, hitX: false, ceiling: false, platform: null };
  for (const p of g.c.platforms) {
    const l = p.x, r = p.x + p.w, t = p.top;
    const inX = nx + P.halfW > l && nx - P.halfW < r;
    // Landing: feet cross the top from above.
    const feetOld = oy + P.halfH, feetNew = out.y + P.halfH;
    if (inX && feetOld <= t + 1 && feetNew >= t) {
      out.y = t - P.halfH; out.landed = true; out.platform = p;
      continue;
    }
    // Sides: body overlaps a wall below the top.
    const overlapY = out.y + P.halfH > t + 2;
    if (overlapY && out.x + P.halfW > l && out.x - P.halfW < r) {
      if (ox + P.halfW <= l + 1) { out.x = l - P.halfW; out.hitX = true; }
      else if (ox - P.halfW >= r - 1) { out.x = r + P.halfW; out.hitX = true; }
    }
  }
  return out;
}

// ---------- drones ----------
function stepDrones(g, dt) {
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
export function beamAngle(d) { return d.aim ?? Math.sin(d.phase) * DRONE.sweep; }  // 0 = straight down
export function inBeam(g, d, x, y) {
  if (d.down > 0) return false;
  const ox = d.x, oy = d.y + 20;
  const dx = x - ox, dy = y - oy;
  const dist = Math.hypot(dx, dy);
  if (dist > DRONE.coneLen || dy <= 0) return false;
  const ang = Math.atan2(dx, dy) - beamAngle(d);   // angle from straight down
  if (Math.abs(ang) > DRONE.coneHalf) return false;
  // Cover blocks the light.
  for (const c of g.c.cover) {
    if (segRect(ox, oy, x, y, c)) return false;
  }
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
  for (const d of g.drones) if (inBeam(g, d, h.x, h.y)) { lit = true; d.lock = 0.6; }
  h.spotted = lit ? h.spotted + dt / DRONE.spot : Math.max(0, h.spotted - dt / DRONE.forget);
  h.lit = lit;
  if (h.spotted >= 1) {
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
