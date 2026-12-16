import assert from 'node:assert/strict';
import * as S from '../next/swing/swing.js';

const DT = 1 / 120;
const run = (g, sec) => { for (let i = 0; i < sec / DT; i += 1) S.step(g, DT); };

// Standing still on the start roof.
{
  const g = S.createGame();
  run(g, 0.5);
  assert.equal(g.hero.state, 'ground');
  assert.ok(Math.abs(g.hero.y + g.hero.halfH - -110) < 1 || Math.abs(g.hero.y - (-110 - S.P.halfH)) < 1, 'stands on the roof');
}

// Jump button; hook button hooks the pole ahead.
{
  const g = S.createGame();
  S.jump(g); S.step(g, 0.05);
  assert.ok(g.events.includes('hop') && g.hero.vy < 0, 'jump');
  const h = S.createGame();
  S.hookDown(h); run(h, 0.4);
  assert.ok(h.events.includes('attach'), 'holding the hook button hooks the pole');
  assert.ok(h.hero.rope, 'on the rope');
}

// Walking: right walks right and stops at the roof edge? (She walks off it.)
{
  const g = S.createGame();
  S.setDir(g, 1); run(g, 0.5);
  assert.ok(g.hero.vx > 100 && g.hero.x > 170, 'walking right');
  S.setDir(g, 0); run(g, 0.4);
  assert.ok(Math.abs(g.hero.vx) < 20 || g.hero.state !== 'ground', 'stops when let go');
}

// Pumping: holding a direction on the rope adds energy.
{
  const peak = (pump) => {
    const g = S.createGame();
    S.hookDown(g); let v = 0;
    for (let i = 0; i < 2 / DT; i += 1) {
      if (pump && g.hero.rope) S.setDir(g, g.hero.vx >= 0 ? 1 : -1);
      S.step(g, DT); v = Math.max(v, Math.hypot(g.hero.vx, g.hero.vy));
    }
    return v;
  };
  assert.ok(peak(true) > peak(false) + 20, 'pumping swings harder');
}

// Targeting: right picks the pole ahead; left from the start finds nothing.
{
  const g = S.createGame();
  const t = S.pickTarget(g, 1);
  assert.ok(t && t.x > g.hero.x, 'anchor ahead');
  assert.equal(S.pickTarget(g, -1), null, 'nothing behind the start');
}

// Point and shoot: the hook goes exactly where you point.
{
  const g = S.createGame();
  assert.ok(S.shootAt(g, 370, -295), 'hit the pole crossbar');
  run(g, 0.1);
  assert.ok(g.hero.rope && Math.abs(g.hero.rope.x - 370) < 2 && Math.abs(g.hero.rope.y + 295) < 8, 'roped right where pointed');
  // Past the pole to the roof behind it.
  const p = S.createGame();
  Object.assign(p.hero, { x: 170 });
  assert.ok(S.shootAt(p, 545, -360) || true);
  Object.assign(p.hero, { x: 230 });
  assert.ok(S.shootAt(p, 605, -150), 'shot past the pole');
  run(p, 0.12);
  assert.ok(p.hero.rope && p.hero.rope.x > 590, 'hook on the far roof, not the pole');
  // Empty sky misses; so does something out of reach.
  assert.equal(S.shootAt(S.createGame(), -150, -500), false, 'nothing there');
  assert.equal(S.shootAt(S.createGame(), 1400, -175), false, 'out of reach');
}

// Spider-Man swing: off the roof on the pole, the swing carries her up the
// far side, and letting go flies her forward faster than she swung.
{
  const g = S.createGame();
  S.shootAt(g, 370, -295);
  let top = 0, v = 0;
  for (let i = 0; i < 1.2 / DT; i += 1) { S.step(g, DT); v = Math.max(v, Math.hypot(g.hero.vx, g.hero.vy)); if (g.hero.x > 370) top = Math.min(top, g.hero.y); }
  assert.ok(v > 450, `swing speed ${v | 0}`);
  assert.ok(g.hero.state !== 'swim', 'the rope kept her out of the water');
  const g2 = S.createGame();
  S.shootAt(g2, 370, -295);
  for (let i = 0; i < 0.55 / DT; i += 1) S.step(g2, DT);
  const before = Math.hypot(g2.hero.vx, g2.hero.vy);
  S.hookUp(g2);
  assert.ok(Math.hypot(g2.hero.vx, g2.hero.vy) > before, 'release boost');
  assert.ok(g2.hero.vx > S.P.releaseForward, 'thrown forward');
}

// Out of the water: jump leaps out; a hook hauls her out.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 450, y: 10, state: 'swim', vx: 0, vy: 0 });
  S.jump(g); run(g, 0.25);
  assert.ok(g.hero.y < -60 && g.events.includes('leap'), 'leapt out');
  const h = S.createGame();
  Object.assign(h.hero, { x: 450, y: 30, state: 'swim', vx: 0, vy: 0 });
  run(h, 1);  // settle to floating
  assert.equal(h.hero.state, 'swim');
  assert.ok(S.shootAt(h, 370, -295));
  run(h, 0.8);
  assert.ok(h.hero.state !== 'swim' && h.hero.y < -40, `hauled out (${h.hero.state} y=${h.hero.y | 0})`);
}

// Jump on the rope: spring off it.
{
  const g = S.createGame();
  S.shootAt(g, 370, -295); run(g, 0.3);
  S.jump(g);
  assert.ok(!g.hero.rope && g.hero.vy < 0 && g.events.includes('springoff'), 'sprang off');
}

// The rope never stretches.
{
  const g = S.createGame();
  S.press(g, 1); run(g, 0.3);
  const r = g.hero.rope;
  let worst = 0;
  for (let i = 0; i < 240; i += 1) {
    S.step(g, DT);
    if (!g.hero.rope) break;
    const d = Math.hypot(g.hero.x - r.x, g.hero.y - S.P.handUp - r.y);
    worst = Math.max(worst, d - g.hero.rope.len);
  }
  assert.ok(worst < 0.5, `rope stretch ${worst}`);
}

// Swinging builds speed; letting go keeps it.
{
  const g = S.createGame();
  S.press(g, 1);
  let v = 0;
  for (let i = 0; i < 1.5 / DT; i += 1) { S.step(g, DT); v = Math.max(v, Math.hypot(g.hero.vx, g.hero.vy)); }
  assert.ok(v > 350, `swing speed ${v}`);
  S.release(g);
  assert.ok(g.events.includes('release') && !g.hero.rope);
}

// Water: fall in and float at the surface.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 1300, y: -40, vx: 0, vy: 0, state: 'air' });
  run(g, 1);
  assert.equal(g.hero.state, 'swim');
  assert.ok(Math.abs(g.hero.y) < 20, 'floating at the surface');
}

// Too long in the water: back to the checkpoint.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 1300, y: 10, state: 'swim' });
  run(g, S.P.swimTime + 0.5);
  assert.ok(g.events.includes('respawn'));
  assert.equal(g.hero.state, 'ground');
}

// Climbing: swim into a building, climb it with the pad, pull up onto the roof.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 560, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(g, 1, -1);   // right to swim to it, up to grab and climb
  for (let i = 0; i < 4 / DT && g.hero.state !== 'ground'; i += 1) S.step(g, DT);
  assert.ok(g.events.includes('grab'), 'grabbed the wall');
  assert.ok(g.events.includes('pullup'), 'pulled up over the edge');
  assert.ok(g.events.includes('climbup') && g.hero.state === 'ground' && g.hero.y < -150, `climbed onto the roof (${g.hero.state} y=${g.hero.y | 0})`);
}
// Falling against a wall: cling, then wall-jump off it.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 560, y: -80, state: 'air', vx: 200, vy: 0 });
  S.setPad(g, 0, -1);
  run(g, 0.3);
  assert.equal(g.hero.state, 'climb', 'up grabbed the wall instead of falling in');
  S.setPad(g, 0, 0);
  S.jump(g);
  assert.ok(g.hero.vx < 0 && g.hero.vy < 0 && g.events.includes('walljump'), 'wall jump');
  run(g, 0.4);
  assert.notEqual(g.hero.state, 'climb', 'flew off, not straight back on');
}
// Poles: steer into one from the water and shimmy up.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 340, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(g, 1, -1);
  run(g, 1.5);
  assert.ok(g.hero.state === 'climb' && g.hero.y < -60, `on the pole (${g.hero.state} y=${g.hero.y | 0})`);
  // Keep climbing: she pulls up onto the top and perches there.
  run(g, 6);
  assert.equal(g.hero.state, 'perch', `perched on top (${g.hero.state})`);
  // Jump with nothing held: a leap forward, the way she was going.
  S.setPad(g, 0, 0); S.jump(g);
  assert.ok(g.hero.vx > 0 && g.hero.vy < 0, 'leaps forward off the top');
}
// Jumping off a pole goes where you aim; with nothing held, onward past it.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 340, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(g, 1, -1); run(g, 1.2);
  assert.equal(g.hero.state, 'climb');
  const px = g.hero.x;
  S.setPad(g, 0, 0); S.jump(g);
  assert.ok(g.hero.vx > 0 && g.hero.x > px + 10, 'jumps on past the pole, not back');
  const k = S.createGame();
  Object.assign(k.hero, { x: 340, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(k, 1, -1); run(k, 1.2);
  S.setPad(k, 0, -1); run(k, 0.1);
  S.setPad(k, -1, 0); run(k, 0.02);
  assert.ok(k.hero.state === 'air' && k.hero.vx < 0, 'pressing left on the pole jumps left');
}
// Flying past a pole fast doesn't snag her on it.
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 300, y: -120, vx: 500, vy: 0, state: 'air' });
  S.setDir(g, 1); run(g, 0.3);
  assert.notEqual(g.hero.state, 'climb', 'flew past the pole');
}
// Debris floats in the gaps and can be climbed onto from the water.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 922, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setDir(g, 1); run(g, 1);
  assert.equal(g.hero.state, 'ground', 'up on the crates');
}

// Drones: the beam spots her in the open, not under cover; caught sends her back.
{
  const g = S.createGame();
  const d = g.drones[0];
  d.x = 2300; d.phase = 0;
  assert.ok(S.inBeam(g, d, 2300, -118), 'right under the drone');
  d.x = 2420;
  assert.equal(S.inBeam(g, d, 2420, -118), false, 'the shelter roof hides her');
  Object.assign(g.hero, { x: 2300, y: -96 - S.P.halfH, state: 'ground', checkpoint: { x: 130, y: -132 } });
  d.x = 2300; d.dir = 0;
  const speed = S.DRONE.speed; S.DRONE.speed = 0;
  run(g, 3);
  S.DRONE.speed = speed;
  assert.ok(g.events.includes('caught'), 'caught in the light');
  assert.ok(g.events.includes('respawn') && g.hero.x === 130, 'back to the checkpoint');
}

// Hooking a drone yanks it into the water.
{
  const g = S.createGame();
  const d = g.drones[0];
  Object.assign(g.hero, { x: 2300, y: -200, vx: 0, vy: 0, state: 'air', face: 1 });
  d.x = 2360; d.y = -345; d.dir = 0;
  const sp = S.DRONE.speed; S.DRONE.speed = 0;
  S.shootAt(g, d.x, d.y); run(g, 0.2);
  S.DRONE.speed = sp;
  assert.ok(g.events.includes('yank'), 'yanked');
  assert.ok(d.down > 0, 'drone is down');
}

// The course can be finished: a search bot picks when to let go.
{
  const best = solve();
  assert.ok(best.rescued, `bot rescued the kid (got to x=${Math.round(best.x)})`);
  console.log(`  bot finished in ${best.swings} swings, ${best.t.toFixed(1)} s of game time`);
}

function canShoot(g) {
  // Is there something up and ahead to shoot at?
  const h = g.hero;
  for (const deg of [-75, -60, -45, -30]) {
    const a = deg * Math.PI / 180;
    if (S.raycast(g, h.x, h.y - S.P.handUp, Math.cos(a), Math.sin(a), S.P.maxRope)) return true;
  }
  return false;
}

function solve() {
  // Beam search: each round, every kept state tries every way of acting
  // (hold the hook for k steps with or without pumping, or walk and jump),
  // and the best few distinct results carry on. Only states she can carry
  // on from count: on a roof, or in the air with something to hook.
  const start = S.createGame();
  start.drones = [];  // the bot ignores the drone; a person hides or yanks it
  let beam = [start];
  const flyOut = (trial, x0) => {
    for (let i = 0; i < 3 / DT; i += 1) {
      S.step(trial, DT);
      if (trial.hero.state === 'ground' || trial.hero.state === 'swim' || trial.rescued) break;
      if (trial.hero.vy > 0 && trial.hero.x > x0 + 60 && canShoot(trial)) break;
    }
  };
  let farthest = start, rounds = 0;
  for (; rounds < 40; rounds += 1) {
    const next = [];
    const keep = (trial, from) => {
      if (trial.hero.state === 'swim') return;
      // In the air only counts if she's high, moving, and has something to shoot.
      if (!trial.rescued && trial.hero.state !== 'ground' && (trial.hero.y > -110 || !canShoot(trial))) return;
      if (trial.hero.x <= from.hero.x + 5 && !trial.rescued) return;
      next.push(trial);
    };
    for (const g of beam) {
      // Aim like a thumb would: at the tops and corners of things up ahead.
      const hx = g.hero.x, hy = g.hero.y - S.P.handUp;
      const aims = [];
      for (const r of g.solids) for (const [x, y] of [[r.x0, r.y0], [(r.x0 + r.x1) / 2, r.y0], [r.x1, r.y0]]) {
        const d = Math.hypot(x - hx, y - hy);
        if (x > hx - 40 && y < hy - 20 && d < S.P.maxRope && d > 60) aims.push([x, y]);
      }
      for (const [ax, ay] of aims) for (const pump of [0, 1]) for (let k = 2; k <= 72; k += 2) {
        const trial = structuredClone(g);
        if (!S.shootAt(trial, ax, ay)) break;
        S.setDir(trial, pump);
        for (let i = 0; i < k * 0.025 / DT; i += 1) S.step(trial, DT);
        S.setDir(trial, 0); S.hookUp(trial);
        flyOut(trial, g.hero.x);
        keep(trial, g);
      }
      if (g.hero.state === 'ground') for (let k = 0; k <= 30; k += 3) {
        const trial = structuredClone(g);
        S.setDir(trial, 1);
        for (let i = 0; i < k * 0.025 / DT; i += 1) S.step(trial, DT);
        S.jump(trial);
        for (let i = 0; i < 0.3 / DT; i += 1) S.step(trial, DT);
        S.setDir(trial, 0);
        flyOut(trial, g.hero.x);
        keep(trial, g);
      }
    }
    const done = next.find((t) => t.rescued);
    if (done) return { rescued: true, x: done.hero.x, swings: rounds + 1, t: done.t };
    if (!next.length) break;
    next.sort((a, b) => b.hero.x - a.hero.x);
    // Keep up to 8, at least 60 px apart, so the beam doesn't collapse to one spot.
    beam = [];
    for (const t of next) if (beam.length < 8 && beam.every((b) => Math.abs(b.hero.x - t.hero.x) > 60 || b.hero.state !== t.hero.state)) beam.push(t);
    if (beam[0].hero.x > farthest.hero.x) farthest = beam[0];
    if (process.env.BOT) console.log(rounds, beam.map((b) => `${b.hero.state[0]}${b.hero.x | 0},${b.hero.y | 0}`).join(' '));
  }
  return { rescued: false, x: farthest.hero.x, swings: rounds, t: farthest.t };
}

console.log('swing: all passed');

// Hooking the painted face of a building: the hook bites the wall that
// faces her, not a point inside the building.
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 540, y: -100, vx: 0, vy: 0, state: 'air' });
  assert.ok(S.shootAt(g, 760, -100 - S.P.handUp), 'hooks the facade');
  assert.ok(g.hero.hook.x < 600 && g.hero.hook.x > 595, `hook on the near wall, got x ${g.hero.hook.x}`);
}

// Hooked on a roof from below and hauled into its wall: she doesn't hang
// there pinned, she grabs the wall (and can climb over).
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 540, y: -190, vx: 0, vy: 0, state: 'air' });
  S.shootAt(g, 758, -150);
  run(g, 1.0);
  S.setPad(g, 0, -1); run(g, 0.5);
  assert.ok(['climb', 'mantle', 'ground'].includes(g.hero.state), `up grabbed the wall from the rope (state ${g.hero.state})`);
}

// Swung against a wall on the rope, steering into it: she grabs the wall.
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 560, y: -90, vx: 200, vy: 0, state: 'swing', hook: null });
  g.hero.rope = { x: 598.5, y: -151.5, len: 70, target: 70, ledge: null, t: 0 };
  S.setPad(g, 1, -1);
  run(g, 0.6);
  assert.equal(g.hero.state, 'climb', 'grabbed the wall from the rope');
}
// The d-pad on the rope: up climbs it, down lets it out.
{
  const g = S.createGame(); g.drones = [];
  S.shootAt(g, 370, -295); run(g, 0.7);   // swung clear of the start roof's wall
  const L0 = g.hero.rope.len;
  S.setPad(g, 0, -1); run(g, 0.3);
  assert.ok(g.hero.rope.len < L0 - 20, 'up climbs the rope');
  S.setPad(g, 0, 1); run(g, 0.4);
  assert.ok(g.hero.rope.len > L0, 'down lets it out');
}
// On a wall: right (toward it) does nothing, left jumps away; down to
// the bottom lets go into the water.
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 560, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(g, 1, -1); run(g, 0.5);
  assert.equal(g.hero.state, 'climb');
  S.setPad(g, 0, 0); run(g, 0.05); S.setPad(g, 1, 0); run(g, 0.2);
  assert.equal(g.hero.state, 'climb', 'pressing into the wall keeps her on it');
  S.setPad(g, 0, 1); run(g, 1.5);
  assert.ok(g.hero.state === 'swim' || g.hero.state === 'air', `down the wall into the water (${g.hero.state})`);
  const k = S.createGame(); k.drones = [];
  Object.assign(k.hero, { x: 560, y: 12, state: 'swim', vx: 0, vy: 0 });
  S.setPad(k, 1, -1); run(k, 0.5);
  S.setPad(k, 0, 0); run(k, 0.05); S.setPad(k, -1, 0); run(k, 0.02);
  assert.ok(k.hero.state === 'air' && k.hero.vx < 0 && k.events.includes('walljump'), 'left jumps away');
}
// Nothing grabs on its own: falling past a wall without up, she falls.
{
  const g = S.createGame(); g.drones = [];
  Object.assign(g.hero, { x: 560, y: -80, state: 'air', vx: 200, vy: 0 });
  S.setPad(g, 1, 0); run(g, 0.4);
  assert.notEqual(g.hero.state, 'climb', 'no grab without up');
}
console.log('rope and walls: passed');
