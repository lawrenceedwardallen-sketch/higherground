// Swing prototype: the grappling-hook physics and the course rules.
// Pure logic, no DOM, so it runs in Node for tests.
// World units are pixels at zoom 1; x runs right, y runs DOWN; the water
// surface is y = 0, so everything above water has negative y.

export const P = {
  gravity: 1500,
  maxRope: 320,        // how far the hook reaches
  ropeCap: 230,        // a longer grab is reeled straight in to this length: a yank toward the anchor
  minRope: 70,         // reeling stops here
  reel: 120,           // rope shortens this fast while held (px/s)
  hookSpeed: 2600,     // how fast the hook flies out
  releaseBoost: 1.1,   // speed kept when letting go of a swing
  releaseLift: 90,     // a little upward kick on release
  airDrag: 0.04,       // per second
  hopUp: 470,          // jump
  walk: 150,           // walking speed on a roof
  walkAccel: 1400,
  walkFriction: 10,    // per second on a roof with no input
  airControl: 260,     // sideways push in the air (px/s²)
  pump: 520,           // push along the swing while holding a direction on the rope
  halfW: 9, halfH: 22, // body box (center to edge)
  handUp: 26,          // hand is this far above the body center
  swimSpeed: 90,
  swimTime: 7,         // seconds in the water before she's pulled back to the checkpoint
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
export const PROPS = {
  pole: { anchors: [[0.5, 0.06]], aspect: 307 / 380, sink: 20 },
  light: { anchors: [[0.33, 0.02]], aspect: 106 / 437, sink: 20 },
  sign: { anchors: [[0.5, 0.03]], aspect: 244 / 425, sink: 40 },
  tree: { anchors: [[0.5, 0.08]], aspect: 340 / 290, sink: 30 },
  billboard: { anchors: [[0.12, 0.04], [0.88, 0.04]], aspect: 342 / 261, sink: 30 },
  tower: { anchors: [], aspect: 169 / 293, sink: 10 },
};

export function course() {
  return {
    length: 4300,
    start: { x: 130, y: -110 },
    // Solid things she can stand on. kind picks the look. A platform's
    // body runs from its top down into the water.
    platforms: [
      { x: -260, w: 440, top: -110, kind: 'brick' },
      { x: 520, w: 240, top: -150, kind: 'plaster' },
      { x: 1040, w: 130, top: -22, kind: 'car' },
      { x: 1380, w: 230, top: -175, kind: 'brick' },
      { x: 1660, w: 150, top: -12, kind: 'raft' },
      { x: 2260, w: 360, top: -96, kind: 'concrete' },
      { x: 2880, w: 130, top: -14, kind: 'boat' },
      { x: 3220, w: 230, top: -185, kind: 'plaster' },
      { x: 3822, w: 112, top: -232, kind: 'tower' },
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

// ---------- state ----------
export function createGame(c = course()) {
  const g = {
    c, anchors: anchorsOf(c),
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
export function hookUp(g) {
  const h = g.hero;
  h.held = false;
  h.hook = null;
  if (h.rope) letGo(g);
}
export function jump(g) {
  const h = g.hero;
  if (h.state !== 'ground' || h.rope) return;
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
  const d = Math.hypot(k.x - h.x, k.y - h.y);
  h.rope = { x: k.x, y: k.y, len: Math.min(P.ropeCap, Math.max(P.minRope, d)) };
  if (d > P.ropeCap) { const u = (d - P.ropeCap) / d; h.vx += (k.x - h.x) * u * 4; h.vy += (k.y - h.y) * u * 4; }
  if (h.state === 'ground' || h.state === 'swim') h.state = 'air';
  g.events.push('attach');
}

function letGo(g) {
  const h = g.hero;
  h.rope = null;
  h.vx *= P.releaseBoost; h.vy = h.vy * P.releaseBoost - P.releaseLift;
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

  if (h.state === 'swim') return stepSwim(g, dt);

  // Integrate.
  const onRope = !!h.rope;
  const dir = g.dir || 0;
  if (h.state !== 'ground' || onRope) {
    h.vy += P.gravity * dt;
    const drag = Math.max(0, 1 - P.airDrag * dt);
    h.vx *= drag; h.vy *= drag;
    if (dir && onRope && h.state === 'swing') {
      // Pump: push along the swing (perpendicular to the rope).
      const rx = h.x - h.rope.x, ry = h.y - P.handUp - h.rope.y, rl = Math.hypot(rx, ry) || 1;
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
  if (onRope && h.held && h.rope.len > P.minRope) h.rope.len = Math.max(P.minRope, h.rope.len - P.reel * dt);
  let nx = h.x + h.vx * dt, ny = h.y + h.vy * dt;

  // Rope: an inextensible line from the anchor to her hand.
  if (onRope) {
    const r = h.rope;
    const hx = nx, hy = ny - P.handUp;
    const dx = hx - r.x, dy = hy - r.y;
    const d = Math.hypot(dx, dy);
    if (d > r.len) {
      const ux = dx / d, uy = dy / d;
      nx = r.x + ux * r.len; ny = r.y + uy * r.len + P.handUp;
      // Drop the velocity that would stretch the rope.
      const out = h.vx * ux + h.vy * uy;
      if (out > 0) { h.vx -= out * ux; h.vy -= out * uy; }
      if (h.state !== 'ground') h.state = 'swing';
    }
  }

  // Platforms.
  const was = h.state;
  const res = collide(g, h.x, h.y, nx, ny);
  h.x = res.x; h.y = res.y;
  if (res.hitX) h.vx = 0;
  if (res.ceiling) h.vy = Math.max(0, h.vy);
  if (res.landed && !(onRope && h.vy < -10)) {
    h.vy = 0;
    if (was !== 'ground') { h.landT = 0.25; g.events.push('land'); }
    h.state = 'ground';
    if (h.rope && h.held) { /* stays hooked while reeling on the roof */ } else if (h.rope) h.rope = null;
    // A fresh landing on a roof (not a boat or wreck) is a checkpoint, unless a drone is on her.
    if (was !== 'ground' && !h.lit && res.platform.kind !== 'raft' && res.platform.kind !== 'boat' && res.platform.kind !== 'car') {
      h.checkpoint = { x: h.x, y: h.y };
    }
  } else if (h.state === 'ground' && !res.landed) {
    h.state = onRope ? 'swing' : 'air';
  }
  if (h.landT > 0) h.landT -= dt;
  if (dir) h.face = dir;
  else if (Math.abs(h.vx) > 30 && h.state !== 'swing' && h.state !== 'ground') h.face = Math.sign(h.vx);

  // Into the water.
  if (h.y - P.halfH * 0.3 > 0) {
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

export function respawn(g) {
  const h = g.hero;
  Object.assign(h, { x: h.checkpoint.x, y: h.checkpoint.y, vx: 0, vy: 0, state: 'ground', rope: null, hook: null, swimT: 0, spotted: 0, held: false });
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
