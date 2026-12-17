// The hero's cutout rig: skeleton, forward kinematics, two-bone IK, and the
// animator that turns the physics state into a pose every frame.
//
// Conventions (body-local, facing right, y down, world units = game px):
//   - A bone angle A is measured from straight down, positive toward +x
//     (forward). Its direction is (sin A, cos A).
//   - Limb angles in a pose are relative and "forward positive": a raised
//     arm has a large positive shoulder angle; a bent knee is negative.
//   - lean = rot + spine: the torso tips forward by this much.
//   - Mirroring for facing left happens when drawing.
import PIV from './rig/pivots.js';

export const RIG_H = 60;  // standing height, world px

// Pixels of art per world unit, from the standing chain: boot sole to ankle,
// shin, thigh, torso, neck to the top of the hood.
const seg = (n) => Math.hypot(PIV[n].D[0] - PIV[n].P[0], PIV[n].D[1] - PIV[n].P[1]);
const CHAIN = (PIV.bootN.size[1] - PIV.bootN.P[1]) + seg('shinN') + seg('thighN') + seg('torso') + PIV.head.P[1];
export const K = RIG_H / CHAIN;
const rest = {};
for (const n of Object.keys(PIV)) if (PIV[n].D) rest[n] = Math.atan2(PIV[n].D[0] - PIV[n].P[0], PIV[n].D[1] - PIV[n].P[1]);
export const L = { u: seg('uarmN') * K, f: seg('farmN') * K, h: seg('handGripN') * K, t: seg('thighN') * K, s: seg('shinN') * K, torso: seg('torso') * K };
L.arm = L.u + L.f; L.leg = L.t + L.s;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const add = (p, a, l) => [p[0] + sin(a) * l, p[1] + cos(a) * l];

// A point on a piece's image, placed in the world when that piece is drawn
// with its joint at J and its bone at angle A.
function imgPt(n, Q, J, A) {
  const p = PIV[n], phi = rest[n] - A;
  const x = (Q[0] - p.P[0]) * K, y = (Q[1] - p.P[1]) * K;
  return [J[0] + x * cos(phi) - y * sin(phi), J[1] + x * sin(phi) + y * cos(phi)];
}

// ---------- poses ----------
export const FIELDS = ['x', 'y', 'rot', 'spine', 'neck', 'shN', 'elN', 'wrN', 'shF', 'elF', 'wrF', 'hipN', 'knN', 'anN', 'hipF', 'knF', 'anF'];
export function basePose() {
  const p = {}; for (const f of FIELDS) p[f] = 0;
  p.handN = 'Open'; p.handF = 'Open'; p.coat = 0; p.pack = 0; p.hood = 0;
  return p;
}

// Forward kinematics: every piece's joint and angle.
export function solve(p) {
  const s = {};
  const H = [p.x, p.y];
  const lean = p.rot + p.spine;
  const At = PI - lean;
  s.torso = { J: H, A: At };
  const N = imgPt('torso', PIV.torso.D, H, At);
  const S = imgPt('torso', PIV.torso.shoulder, H, At);
  s.shoulder = S; s.neck = N;
  const waist = imgPt('torso', PIV.torso.waist, H, At);
  const packAt = imgPt('torso', PIV.torso.packAt, H, At);
  const hipN = imgPt('torso', PIV.torso.hipN, H, At), hipF = imgPt('torso', PIV.torso.hipF, H, At);
  const Ah = PI - (lean + p.neck);
  s.head = { J: N, A: Ah };
  s.hoodback = { J: imgPt('head', [40, 120], N, Ah), A: rest.hoodback - (lean + p.neck) + p.hood };
  s.coat = { J: waist, A: rest.coat - p.rot * 0.6 + p.coat };
  s.pack = { J: packAt, A: rest.pack - lean + p.pack };
  for (const side of ['N', 'F']) {
    const Au = -lean + p['sh' + side];
    const E = add(S, Au, L.u);
    const Af = Au + p['el' + side];
    const W = add(E, Af, L.f);
    s['uarm' + side] = { J: S, A: Au };
    s['farm' + side] = { J: E, A: Af };
    s['hand' + side] = { J: W, A: Af + p['wr' + side], kind: p['hand' + side] };
    const Hp = side === 'N' ? hipN : hipF;
    const At2 = -p.rot + p['hip' + side];
    const Kn = add(Hp, At2, L.t);
    const As = At2 + p['kn' + side];
    const An = add(Kn, As, L.s);
    s['thigh' + side] = { J: Hp, A: At2 };
    s['shin' + side] = { J: Kn, A: As };
    s['boot' + side] = { J: An, A: As + p['an' + side] };
  }
  return s;
}
// The bottom of each boot sole, for planting feet.
export function soles(s) {
  const out = [];
  for (const side of ['N', 'F']) {
    const b = s['boot' + side];
    for (const q of [[30, 190], [150, 186]]) out.push(imgPt('bootN', q, b.J, b.A));
  }
  return out;
}

// Two-bone IK: from joint S, reach T with bones L1 and L2. For a limb pointing
// down, bend = -1 puts the middle joint forward (knees) and +1 behind; for one
// pointing up it's the other way round. Returns absolute angles [upper, lower].
export function ik2(S, T, L1, L2, bend) {
  const dx = T[0] - S[0], dy = T[1] - S[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.999);
  const at = Math.atan2(dx, dy);
  const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const A1 = at - bend * a;
  const E = add(S, A1, L1);
  return [A1, Math.atan2(T[0] - E[0], T[1] - E[1])];
}
function armTo(p, side, T, bend) {
  const s = solve(p), lean = p.rot + p.spine;
  const [A1, A2] = ik2(s.shoulder, T, L.u, L.f, bend);
  p['sh' + side] = wrap(A1 + lean); p['el' + side] = wrap(A2 - A1);
}
function legTo(p, side, T, bend) {
  const s = solve(p);
  const [A1, A2] = ik2(s['thigh' + side].J, T, L.t, L.s, bend);
  p['hip' + side] = wrap(A1 + p.rot); p['kn' + side] = wrap(A2 - A1);
}

// ---------- clips: target poses for each state ----------
function idle(t) {
  return { rot: 0, spine: 0.03 + 0.012 * sin(t * 1.9), neck: -0.04 + 0.012 * sin(t * 1.9 + 1),
    shN: -0.08 + 0.02 * sin(t * 1.9), elN: 0.25, wrN: 0.05, handN: 'Open', shF: 0.05, elF: 0.2, wrF: 0, handF: 'Open',
    hipN: 0.05, knN: -0.08, anN: 0.03, hipF: -0.06, knF: -0.04, anF: 0.06 };
}
function walk(ph, speed) {
  const a = clamp(speed / 150, 0.4, 1.4);
  const leg = (q) => {
    const swing = Math.max(0, cos(q - 0.4));
    return { hip: (0.38 * sin(q) + 0.06) * a, kn: -0.12 - 1.0 * a * swing ** 1.6, an: 0.18 * sin(q - 1.4) * a + 0.25 * swing * a };
  };
  const n = leg(ph), f = leg(ph + PI);
  return { rot: 0.05 * a, spine: 0.06 * a, neck: -0.06 * a,
    hipN: n.hip, knN: n.kn, anN: n.an, hipF: f.hip, knF: f.kn, anF: f.an,
    shN: -0.42 * a * sin(ph), elN: 0.35 + 0.25 * a * Math.max(0, -sin(ph)), wrN: 0.1, handN: 'Open',
    shF: 0.42 * a * sin(ph), elF: 0.35 + 0.25 * a * Math.max(0, sin(ph)), wrF: 0.1, handF: 'Open' };
}
// Walking and running. The feet follow paths matched to her speed, so a
// foot on the ground stays put while the body passes over it; slow is a
// walk, fast is a run with a moment in the air between steps.
const ST = solve(basePose());
const ANKLE_H = Math.max(...soles(ST).slice(0, 2).map((q) => q[1])) - ST.bootN.J[1];
const STAND_Y = -Math.max(...soles(ST).map((q) => q[1]));     // body offset that puts standing soles at 0
function gait(an, speed, dt) {
  const r = clamp((speed - 40) / 140, 0, 1);                  // 0 walk → 1 run
  const cycle = lerp(30, 58, r), stance = lerp(0.58, 0.36, r);
  an.walk += speed * dt / cycle;
  const ph = an.walk % 1;
  const S = stance * cycle;                                    // how far a planted foot travels under her
  const lift = lerp(2.5, 9, r);
  const foot = (q) => {
    if (q < stance) { const u = q / stance; return { x: S / 2 - S * u, y: 0, boot: 0.1 - 0.5 * smooth(clamp((u - 0.6) / 0.4, 0, 1)) }; }
    const u = (q - stance) / (1 - stance);
    // Heel kicks up and back first, then the knee drives through.
    return { x: -S / 2 + S * smooth(u), y: -lift * Math.sin(PI * Math.pow(u, 0.8)), boot: lerp(-0.6, 0.25, smooth(u)) };
  };
  const fN = foot(ph), fF = foot((ph + 0.5) % 1);
  // The hips sit low enough that a foot at either end of its step still
  // reaches the ground, and dip as each foot passes under her.
  const legL = L.leg * 0.97;
  const reachDrop = legL - Math.sqrt(Math.max(0, legL * legL - (S / 2 + 1) * (S / 2 + 1)));
  const bounce = reachDrop + 0.3 + lerp(0.4, 1.4, r) * (0.5 + 0.5 * cos(4 * PI * (ph - stance / 2)));
  const arm = (q) => -lerp(0.35, 0.85, r) * cos(2 * PI * q);   // swings opposite its leg
  const rot = 0.04 + 0.24 * r;
  return { pose: { rot, spine: 0.03 + 0.04 * r, neck: -rot * 0.8,
    shN: arm(ph) + 0.08, elN: lerp(0.35, 1.6, r), wrN: 0.1, handN: r > 0.4 ? 'Grip' : 'Open',
    shF: arm(ph + 0.5) + 0.08, elF: lerp(0.35, 1.6, r), wrF: 0.1, handF: r > 0.4 ? 'Grip' : 'Open' },
  feet: { N: fN, F: fF }, bounce };
}
function placeGait(p, g, feetY, k) {
  p.y = lerp(p.y, feetY + STAND_Y + g.bounce, Math.min(1, k * 2));
  for (const side of ['N', 'F']) {
    const f = g.feet[side];
    const hip = solve(p)['thigh' + side].J;
    const T = [hip[0] + 0.6 + f.x, feetY + f.y - ANKLE_H];
    const old = { hip: p['hip' + side], kn: p['kn' + side] };
    legTo(p, side, T, -1);
    p['hip' + side] = old.hip + wrap(p['hip' + side] - old.hip) * Math.min(1, k * 3);
    p['kn' + side] = old.kn + wrap(p['kn' + side] - old.kn) * Math.min(1, k * 3);
    const As = -p.rot + p['hip' + side] + p['kn' + side];
    p['an' + side] = wrap(f.boot - As);
  }
}

function rise() {
  return { rot: -0.06, spine: 0.05, neck: -0.15, shN: 2.6, elN: 0.3, wrN: 0, handN: 'Reach', shF: 2.2, elF: 0.5, wrF: 0, handF: 'Open',
    hipN: 0.75, knN: -1.3, anN: 0.4, hipF: -0.1, knF: -0.45, anF: 0.25 };
}
function fall(t) {
  const w = sin(t * 9) * 0.12;
  return { rot: 0.06, spine: 0.02, neck: 0.1, shN: 1.9 + w, elN: 0.7, wrN: 0, handN: 'Open', shF: 1.4 - w, elF: 0.9, wrF: 0, handF: 'Open',
    hipN: 0.4, knN: -0.7, anN: 0.2, hipF: -0.15, knF: -0.9, anF: 0.3 };
}
function fly(vx, vy) {
  const pitch = clamp(Math.atan2(vy, Math.abs(vx)), -0.9, 0.9);
  return { rot: 0.35 + pitch * 0.55, spine: 0.1, neck: -0.45, shN: 2.75, elN: 0.15, wrN: -0.1, handN: 'Reach', shF: 2.35, elF: 0.35, wrF: 0, handF: 'Open',
    hipN: -0.25, knN: -0.45, anN: 0.25, hipF: -0.05, knF: -1.0, anF: 0.35 };
}
function tuck(spin) {
  return { rot: 0.25 + spin, spine: 0.35, neck: 0.25, shN: 0.9, elN: 1.5, wrN: 0.2, handN: 'Grip', shF: 0.7, elF: 1.6, wrF: 0.2, handF: 'Grip',
    hipN: 1.75, knN: -2.35, anN: 0.5, hipF: 1.55, knF: -2.25, anF: 0.5 };
}
function crouch(k) {
  return { rot: 0.28 * k, spine: 0.18 * k, neck: -0.2 * k, shN: 0.55 * k, elN: 0.5 + 0.3 * k, wrN: 0, handN: 'Open', shF: 0.3 * k, elF: 0.4, wrF: 0, handF: 'Open',
    hipN: 1.05 * k, knN: -1.75 * k, anN: 0.75 * k, hipF: 0.85 * k, knF: -1.65 * k, anF: 0.75 * k };
}
function swim(t, moving) {
  const q = t * (moving ? 6.5 : 3.2);
  if (!moving) {
    // Treading water: upright, arms sculling, legs cycling.
    return { rot: 0.15, spine: 0.05, neck: -0.1, shN: 0.9 + 0.35 * sin(q), elN: 0.9, wrN: 0, handN: 'Open', shF: 0.7 - 0.35 * sin(q), elF: 1.0, wrF: 0, handF: 'Open',
      hipN: 0.5 + 0.4 * sin(q), knN: -0.9 - 0.4 * cos(q), anN: 0.3, hipF: 0.5 - 0.4 * sin(q), knF: -0.9 + 0.4 * cos(q), anF: 0.3 };
  }
  // Front crawl, seen side on: each arm pulls down and back under the
  // water, then comes forward over the top with the elbow bent. The arm
  // angle turns continuously, so it goes all the way round.
  const rot = 1.05, spine = 0.08, lean = rot + spine;
  const arm = (ph) => {
    const A = PI / 2 - (ph % (2 * PI));               // forward → down → back → over the top
    const over = Math.max(0, -cos(ph % (2 * PI) - PI * 1.25));
    return { sh: wrap(A + lean), el: 0.15 + 1.1 * over };
  };
  const a = arm(q), b = arm(q + PI);
  return { rot, spine, neck: -0.85, shN: a.sh, elN: a.el, wrN: 0, handN: 'Open', shF: b.sh, elF: b.el, wrF: 0, handF: 'Open',
    hipN: -0.1 + 0.28 * sin(q * 2), knN: -0.35 - 0.25 * sin(q * 2 + 1), anN: 0.6, hipF: -0.1 - 0.28 * sin(q * 2), knF: -0.35 + 0.25 * sin(q * 2 + 1), anF: 0.6, fast: true };
}

// ---------- the animator ----------
export function createAnimator() {
  return { pose: basePose(), t: 0, walk: 0, lastState: null, stateT: 0, holds: null, spr: { coat: [0, 0], pack: [0, 0], hood: [0, 0] }, spin: 0, face: 1, prevV: [0, 0] };
}

// h: the hero from swing.js (x, y, vx, vy, state, face, rope, wall, mantle,
// landT, mantleK); world: { dir, handUp, halfH }. Returns the solved pose in
// body-local coordinates (origin at the hero's physics centre, facing right).
export function animate(an, h, world, dt) {
  an.t += dt;
  if (h.state !== an.lastState) { an.stateT = 0; an.lastState = h.state; } else an.stateT += dt;
  const face = h.state === 'climb' && h.wall ? h.wall.side : (h.state === 'mantle' && h.mantle ? h.mantle.side : (h.face || 1));
  an.face = face;
  const vxl = h.vx * face, vy = h.vy;
  const feetY = world.halfH;
  let target, rate = 14, plant = false, ik = null, gaitNow = null, prone = false, ball = false;

  if (h.state === 'ground' || h.state === 'caught' || h.state === 'perch') {
    plant = true;
    const speed = Math.abs(h.vx);
    if (h.state === 'caught') target = { ...crouch(0.7), shN: 2.3, elN: 1.7, shF: 2.1, elF: 1.8, neck: 0.3 };
    else if (h.roll) {
      // Rolling (the renderer spins her): a tight ball.
      target = tuck(0); rate = 30; ball = true;
    }
    else if (h.slide) {
      // Feet-first slide (placeholder): leaning back, lead leg out, a hand trailing.
      target = { rot: -1.25, spine: -0.1, neck: 0.75, handN: 'Open', handF: 'Open', wrN: 0, wrF: 0,
        shN: -0.2, elN: 0.3, shF: 0.9, elF: 0.6, hipN: 0.45, knN: -0.08, anN: 0.3, hipF: 0.05, knF: -1.5, anF: 0.4 };
      rate = 18; prone = true;
    }
    else if (h.crouch) {
      // Prone (placeholder): flat on her belly, head up; crawling, the
      // elbows and knees take turns (an army crawl).
      const q = Math.sin(an.t * 7) * (speed > 10 ? 1 : 0);
      target = { rot: 1.5, spine: 0.02, neck: -1.0, handN: 'Open', handF: 'Open', wrN: 0.3, wrF: 0.3,
        shN: 1.45 + 0.4 * q, elN: 1.5 - 0.25 * q, shF: 1.45 - 0.4 * q, elF: 1.5 + 0.25 * q,   // elbows under her, forearms flat
        hipN: 0.08 + 0.25 * Math.max(0, q), knN: -0.15 - 0.7 * Math.max(0, q), anN: 0.2,
        hipF: 0.08 + 0.25 * Math.max(0, -q), knF: -0.15 - 0.7 * Math.max(0, -q), anF: 0.2 };
      rate = 10; prone = true;
    }
    else if (speed > 25) { gaitNow = gait(an, speed, dt); target = gaitNow.pose; rate = 16; plant = false; }
    else if (h.landT > 0) target = crouch(clamp(h.landT / 0.25, 0, 1) * clamp(0.5 + (h.impact || 0) / 900, 0.5, 1));
    else if (h.state === 'perch') {
      // Balancing on a pole top: arms out a little, a slow sway.
      const w = Math.sin(an.t * 1.6);
      target = { ...idle(an.t), rot: 0.03 * w, shN: 0.55 + 0.12 * w, elN: 0.35, shF: 0.45 - 0.12 * w, elF: 0.35, hipN: 0.04, hipF: -0.04 };
    }
    else target = idle(an.t);
  } else if (h.state === 'swing' || (h.rope && h.state === 'air')) {
    target = swingPose(an, h, world, face);
    rate = 22; ik = 'rope';
  } else if (h.state === 'climb') {
    target = { ...idle(an.t), rot: 0.35, spine: 0.06, neck: -0.55 };   // chest in to the wall, hips back
    rate = 16; ik = 'climb';
  } else if (h.state === 'mantle' && h.boostLift != null) {
    // Being boosted: standing in his hands, then lifted, reaching up with both arms.
    const u = h.boostLift;
    target = { ...idle(an.t), rot: 0.05, neck: lerp(0, -0.5, u), shN: lerp(0.4, 2.9, u), elN: lerp(0.6, 0.15, u), shF: lerp(0.3, 2.75, u), elF: lerp(0.6, 0.2, u),
      handN: u > 0.7 ? 'Reach' : 'Open', handF: u > 0.7 ? 'Reach' : 'Open', hipN: lerp(0.35, 0.02, u), knN: lerp(-0.6, -0.04, u), hipF: lerp(0.3, -0.02, u), knF: lerp(-0.5, -0.04, u) };
    rate = 12;
  } else if (h.state === 'mantle') {
    target = mantlePose(h); rate = 20; ik = 'mantle';
  } else if (h.state === 'swim') {
    target = swim(an.t, Math.abs(h.vx) > 30); rate = target.fast ? 30 : 9;
  } else {
    // In the air.
    const speed = Math.hypot(h.vx, h.vy);
    if (an.stateT < 0.22 && vy < -150 && Math.abs(h.vx) < 260) target = rise();
    else if (speed > 420 && Math.abs(h.vx) > 300) target = fly(vxl, vy);
    else if (vy < -60) { an.spin = clamp(an.spin + dt * 2.5, 0, 0.6); target = tuck(an.spin * 0.6); }
    else target = fall(an.t);
    if (vy >= -60) an.spin = Math.max(0, an.spin - dt * 2);
    rate = 11;
  }

  // Ease every joint toward the target; hands switch shape at once.
  const p = an.pose, k = 1 - Math.exp(-rate * dt);
  for (const f of FIELDS) if (f !== 'x' && f !== 'y' && target[f] !== undefined) p[f] = p[f] + wrap(target[f] - p[f]) * k;
  p.handN = target.handN || p.handN; p.handF = target.handF || p.handF;

  // Body placement.
  if (ik === 'rope') placeOnRope(an, p, h, world, face);
  else if (ik === 'climb') placeOnWall(an, p, h, world, face, dt);
  else if (ik === 'mantle') placeMantle(p, h, world, face);
  else {
    p.x = lerp(p.x, 0, k);
    if (h.state === 'swim') p.y = lerp(p.y, Math.abs(h.vx) > 30 ? -3 : 2, k);   // back and head at the surface
  }
  if (ik !== 'climb') an.holds = null;
  if (gaitNow) placeGait(p, gaitNow, feetY, k);
  else if (ball) {
    // Centred on the middle of her low body box, so she spins about it.
    p.x = 0; p.y = 0; const s0 = solve(p);
    const pts = soles(s0).concat([s0.shoulder, s0.neck, s0.torso.J, ...['N', 'F'].flatMap((d) => [s0['hand' + d].J, s0['shin' + d].J])]);
    const ys = pts.map((q) => q[1]), xs = pts.map((q) => q[0]);
    p.y = (feetY - 7) - (Math.min(...ys) + Math.max(...ys)) / 2; p.x = -(Math.min(...xs) + Math.max(...xs)) / 2;
  }
  else if (prone) {
    // Lying down: the lowest part of her (joints and soles) on the ground line.
    p.y = 0; const s0 = solve(p);
    const pts = soles(s0).concat([s0.shoulder, s0.neck, s0.torso.J, ...['N', 'F'].flatMap((d) => [s0['hand' + d].J, s0['shin' + d].J, s0['farm' + d].J])]);
    p.y = feetY - 1 - Math.max(...pts.map((q) => q[1]));
  }
  else if (plant) {
    // Plant the lowest sole on the ground line.
    p.y = 0; const s0 = soles(solve(p));
    p.y = feetY - Math.max(...s0.map((q) => q[1]));
  } else if (!ik && !gaitNow && h.state !== 'swim') {
    p.y = lerp(p.y, -2, k);
  }

  // Secondary motion: coat, backpack and hood lag behind the body.
  const ax = (vxl - an.prevV[0]) / Math.max(dt, 1e-3), ay = (vy - an.prevV[1]) / Math.max(dt, 1e-3);
  an.prevV = [vxl, vy];
  const lean = p.rot + p.spine;
  spring(an.spr.coat, clamp(-vxl * 0.0007 - ax * 0.00003 + lean * 0.35 + (h.state === 'swim' ? -0.6 : 0), -0.55, 0.55), 70, 9, dt);
  spring(an.spr.pack, clamp(-vxl * 0.0005 + ay * 0.00004, -0.45, 0.45), 90, 6, dt);
  spring(an.spr.hood, clamp(-vxl * 0.0009 + vy * 0.0004, -0.6, 0.6), 80, 6, dt);
  p.coat = an.spr.coat[0] + (prone ? -0.75 : 0); p.pack = an.spr.pack[0]; p.hood = an.spr.hood[0];   // prone: the coat lies along her back
  return solve(p);
}
function spring(s, target, kk, c, dt) {
  const a = kk * (target - s[0]) - c * s[1];
  s[1] += a * dt; s[0] += s[1] * dt;
}

// ---------- rope ----------
function swingPose(an, h, world, face) {
  // Legs follow the swing: trail behind on the way down, kick through at
  // the bottom, tuck at the top. Pumping (◀ ▶ toward the swing) drives
  // the legs harder.
  const r = h.rope;
  const hx = 0, hy = -world.handUp;
  const ax = (r.x - h.x) * face, ay = r.y - h.y;
  const ra = Math.atan2(ax - hx, ay - hy);          // hand → anchor
  const tang = (h.vx * Math.cos(ra) - h.vy * Math.sin(ra)) * face;  // + = swinging forward
  const w = clamp(tang / 500, -1, 1);
  const pump = world.dir * face;
  const kick = pump > 0 ? 0.55 : pump < 0 ? -0.35 : 0;
  return { rot: 0, spine: 0.06 - 0.12 * w, neck: -0.25 - 0.15 * w,
    handN: 'Grip', handF: 'Grip', wrN: 0, wrF: 0,
    hipN: 0.25 + 0.55 * w + kick, knN: -0.35 - 0.6 * Math.max(0, -w) - (kick > 0 ? 0.3 : 0), anN: 0.35,
    hipF: 0.1 + 0.45 * w + kick * 0.8, knF: -0.55 - 0.5 * Math.max(0, -w), anF: 0.35 };
}
function placeOnRope(an, p, h, world, face) {
  const r = h.rope;
  const grip = [0, -world.handUp];
  const ax = (r.x - h.x) * face, ay = r.y - h.y;
  const ra = Math.atan2(ax - grip[0], ay - grip[1]);   // up the rope
  // The body hangs below the hands, tipped toward the rope's angle but
  // kept fairly upright (a body lying along a horizontal rope reads as
  // broken); the arms reach the rest of the way.
  const ropeLean = wrap(PI - ra);
  p.rot = clamp(ropeLean * 0.55, -0.95, 0.95) - p.spine;
  p.x = 0; p.y = 0;
  const s = solve(p);
  const bodyUp = PI - (p.rot + p.spine);
  const up = [sin(bodyUp), cos(bodyUp)];
  const reach = L.arm * 0.9;
  const S = [grip[0] - up[0] * reach, grip[1] - up[1] * reach];
  p.x += S[0] - s.shoulder[0]; p.y += S[1] - s.shoulder[1];
  // Hands on the rope, one above the other; elbows bend out behind.
  const along = [sin(ra), cos(ra)];
  const wristOff = L.h * 0.45;
  armTo(p, 'N', [grip[0] + along[0] * (5 - wristOff), grip[1] + along[1] * (5 - wristOff)], -1);
  armTo(p, 'F', [grip[0] - along[0] * wristOff, grip[1] - along[1] * wristOff], -1);
  p.wrN = 0; p.wrF = 0;
}

// ---------- climbing ----------
// Each hand and foot holds a fixed spot on the wall and only moves when it
// has to: one hand at a time, the opposite foot with it.
function placeOnWall(an, p, h, world, face, dt) {
  const wallX = (h.wall.x - h.x) * face;   // in front of her
  p.x = wallX - 11; p.y = -2;   // hips back off the wall so the knees have room
  const s = solve(p);
  const S = s.shoulder;
  const toWorld = (ly) => h.y + ly, toLocal = (wy) => wy - h.y;
  if (!an.holds) {
    an.holds = { hand: { N: toWorld(S[1] - L.arm * 0.75), F: toWorld(S[1] - L.arm * 0.3) }, foot: { N: toWorld(s.thighN.J[1] + L.leg * 0.6), F: toWorld(s.thighN.J[1] + L.leg * 0.9) },
      move: null };
  }
  const H = an.holds;
  const reachTop = toWorld(S[1] - L.arm * 1.0), lowHand = toWorld(S[1] - L.arm * 0.1);
  const hipY = s.thighN.J[1];
  const lowFoot = toWorld(hipY + L.leg * 0.8), footTop = toWorld(hipY + L.leg * 0.42);   // knees always bent
  if (!H.move) {
    // The lower hand reaches up once it falls to the bottom of its reach,
    // with the opposite foot stepping up after it. Each stroke takes about
    // as long as the climb needs to use up the reach.
    const side = H.hand.N > H.hand.F ? 'N' : 'F';
    const other = side === 'N' ? 'F' : 'N';
    if (H.hand[side] >= lowHand - 0.5 || H.foot[other] >= lowFoot - 0.5) {
      H.move = { side, t: 0, dur: 0.15, hand0: H.hand[side], hand1: reachTop, foot0: H.foot[other], foot1: footTop, footSide: other };
    }
  }
  const mv = H.move;
  if (mv) {
    mv.t += dt;
    const k = smooth(clamp(mv.t / mv.dur, 0, 1));
    H.hand[mv.side] = lerp(mv.hand0, mv.hand1, k);
    H.foot[mv.footSide] = lerp(mv.foot0, mv.foot1, clamp(k * 1.3 - 0.15, 0, 1));
    if (mv.t >= mv.dur) H.move = null;
  }
  // Keep everything within reach if she slides or the wall changes.
  for (const side of ['N', 'F']) {
    H.hand[side] = clamp(H.hand[side], toWorld(S[1] - L.arm * 0.98), toWorld(S[1] + L.arm * 0.45));
    H.foot[side] = clamp(H.foot[side], toWorld(hipY + L.leg * 0.38), toWorld(hipY + L.leg * 0.85));
  }
  const handX = wallX - 1.5, footX = wallX - 1.5;
  armTo(p, 'N', [handX, toLocal(H.hand.N)], -1);
  armTo(p, 'F', [handX - 1, toLocal(H.hand.F)], -1);
  legTo(p, 'N', [footX, toLocal(H.foot.N)], -1);
  legTo(p, 'F', [footX - 2.5, toLocal(H.foot.F)], -1);
  p.handN = mv && mv.side === 'N' && mv.t < mv.dur * 0.8 ? 'Reach' : 'Grip';
  p.handF = mv && mv.side === 'F' && mv.t < mv.dur * 0.8 ? 'Reach' : 'Grip';
  // Up on her toes against the wall: the boot tips toe-down.
  for (const side of ['N', 'F']) p['an' + side] = wrap(-0.55 - (-p.rot + p['hip' + side] + p['kn' + side]));
}

// ---------- the pull-up over a roof edge ----------
// 0–0.35: hands on the edge, she hauls herself up and gets a knee up;
// 0.35–0.6: she tips over the edge; 0.6–0.85: crouched on the roof;
// 0.85–1: stands.
function mantlePose(h) {
  const k = h.mantleK || 0;
  const seg2 = (a, b) => clamp((k - a) / (b - a), 0, 1);
  const a = smooth(seg2(0, 0.3)), b = smooth(seg2(0.3, 0.55)), c = smooth(seg2(0.55, 0.8)), d = smooth(seg2(0.8, 1));
  const rot = lerp(lerp(0.1, 0.4, a), 0.5, b) * (1 - c) + c * lerp(0.35, 0.04, d);
  return { rot, spine: 0.12 * (1 - d), neck: lerp(-0.45, -0.05, Math.max(b, d)),
    handN: k < 0.66 ? 'Grip' : 'Open', handF: k < 0.66 ? 'Grip' : 'Open', wrN: 0, wrF: 0,
    hipN: lerp(lerp(0.15, 1.7, a), 1.2, c) * (1 - d) + d * 0.05, knN: lerp(lerp(-0.3, -2.3, a), -1.9, c) * (1 - d) - d * 0.08, anN: 0.6 * (1 - d),
    hipF: lerp(lerp(-0.1, 0.9, b), 1.0, c) * (1 - d) - d * 0.06, knF: lerp(-0.5, -1.8, Math.max(b, c)) * (1 - d) - d * 0.04, anF: 0.5 * (1 - d),
    shN: 0.3, elN: 0.4, shF: 0.2, elF: 0.4 };
}
function placeMantle(p, h, world, face) {
  const m = h.mantle, k = h.mantleK || 0;
  if (!m) return;
  // The roof corner she's pulling over, in body-local coordinates.
  const Cx = m.cx ?? m.tx - m.side * (world.halfW + 8), Cy = m.ty + world.halfH;
  const cx = (Cx - h.x) * face, cy = Cy - h.y;
  p.x = 0; p.y = 0;
  const s0 = solve(p);
  const onEdge = 1 - smooth(clamp((k - 0.45) / 0.3, 0, 1));   // 1 while her shoulders are at the edge
  p.x = lerp(0, (cx - 2) - s0.shoulder[0], onEdge);
  const low = Math.max(...soles(solve(p)).map((q) => q[1]));
  const feet = smooth(clamp((k - 0.5) / 0.12, 0, 1));           // feet come onto the roof
  p.y = lerp(0, cy - low, feet);
  if (k > 0.22 && k < 0.78) {
    // The near knee comes up and that foot goes onto the edge.
    const T = [cx + 2.5, cy - 0.3];
    const hip = solve(p).thighN.J;
    if (Math.hypot(T[0] - hip[0], T[1] - hip[1]) < L.leg * 0.98) { legTo(p, 'N', T, -1); p.anN = 0.15; }
  }
  if (k < 0.66) {
    // Hands stay planted on the roof edge: hanging, then pushing down.
    armTo(p, 'N', [cx + 1.5, cy - 0.5], k < 0.3 ? -1 : 1);
    armTo(p, 'F', [cx - 1, cy - 0.5], k < 0.3 ? -1 : 1);
  }
}

// ---------- drawing ----------
const ORDER = ['uarmF', 'farmF', 'handF', 'pack', 'thighF', 'shinF', 'bootF', 'thighN', 'shinN', 'bootN', 'coat', 'torso', 'head', 'uarmN', 'farmN', 'handN'];  // the hood flap piece read as a lump; the head already has the hood
export const PIECES = ['head', 'torso', 'coat', 'pack', 'uarmN', 'uarmF', 'farmN', 'farmF', 'handOpenN', 'handOpenF', 'handGripN', 'handGripF', 'handReachN', 'handReachF', 'thighN', 'thighF', 'shinN', 'shinF', 'bootN', 'bootF'];
// Draw the solved pose. ctx must already be set up so that 1 unit = 1 world
// px, origin at the hero's centre, and mirrored if she faces left.
export function draw(ctx, s, images) {
  for (const slot of ORDER) {
    const b = s[slot];
    let name = slot;
    if (slot === 'handN' || slot === 'handF') name = 'hand' + b.kind + slot.slice(-1);
    const img = images[name], p = PIV[name];
    if (!img || !p) continue;
    ctx.save();
    ctx.translate(b.J[0], b.J[1]);
    ctx.rotate(rest[name] - b.A);
    ctx.scale(K, K);
    ctx.drawImage(img, -p.P[0], -p.P[1], p.size[0], p.size[1]);  // the image may be a smaller copy
    ctx.restore();
  }
}
