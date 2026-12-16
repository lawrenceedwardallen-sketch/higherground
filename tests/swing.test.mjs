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

// Tap = hop; hold = hook.
{
  const g = S.createGame();
  S.press(g, 1); S.step(g, 0.05); S.release(g);
  assert.ok(g.events.includes('hop'), 'a quick tap hops');
  const h = S.createGame();
  S.press(h, 1); run(h, 0.4);
  assert.ok(h.events.includes('attach'), 'holding hooks the pole');
  assert.ok(h.hero.rope, 'on the rope');
}

// Targeting: right picks the pole ahead; left from the start finds nothing.
{
  const g = S.createGame();
  const t = S.pickTarget(g, 1);
  assert.ok(t && t.x > g.hero.x, 'anchor ahead');
  assert.equal(S.pickTarget(g, -1), null, 'nothing behind the start');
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

// Water: fall in, float, swim to the car and climb out.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 900, y: -40, vx: 0, vy: 0, state: 'air' });
  run(g, 1);
  assert.equal(g.hero.state, 'swim');
  assert.ok(Math.abs(g.hero.y) < 20, 'floating at the surface');
  S.press(g, 1); g.hero.hook = null; // swim, don't hook
  // Swim right until the car (low platform) is reached.
  for (let i = 0; i < 600 && g.hero.state === 'swim'; i += 1) { g.hero.hook = null; g.hero.rope = null; S.step(g, DT); }
  assert.equal(g.hero.state, 'ground', 'climbed onto the car');
}

// Too long in the water: back to the checkpoint.
{
  const g = S.createGame();
  Object.assign(g.hero, { x: 1300, y: 10, state: 'swim' });
  run(g, S.P.swimTime + 0.5);
  assert.ok(g.events.includes('respawn'));
  assert.equal(g.hero.state, 'ground');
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
  Object.assign(g.hero, { x: 2300, y: -300, vx: 0, vy: 0, state: 'air' });
  d.x = 2360; d.y = -345;
  S.press(g, 1); run(g, 0.2);
  assert.ok(g.events.includes('yank'), 'yanked');
  assert.ok(d.down > 0, 'drone is down');
}

// The course can be finished: a search bot picks when to let go.
{
  const best = solve();
  assert.ok(best.rescued, `bot rescued the kid (got to x=${Math.round(best.x)})`);
  console.log(`  bot finished in ${best.swings} swings, ${best.t.toFixed(1)} s of game time`);
}

function solve() {
  let g = S.createGame();
  g.drones = [];  // the bot ignores the drone; a person hides or yanks it
  let swings = 0;
  for (let guard = 0; guard < 60 && !g.rescued; guard += 1) {
    // Hook toward the right (or hop if nothing's in reach) and try each release time.
    let best = null;
    for (let k = 2; k <= 70; k += 2) {
      const trial = structuredClone(g);
      S.press(trial, 1);
      let ok = true;
      for (let i = 0; i < k * 0.025 / DT; i += 1) S.step(trial, DT);
      if (!trial.hero.rope && trial.hero.state !== 'ground') ok = trial.hero.state !== 'swim';
      S.release(trial);
      // Fly until landing, grabbing nothing, or splashing.
      for (let i = 0; i < 3 / DT; i += 1) {
        S.step(trial, DT);
        if (trial.hero.state === 'ground' || trial.hero.state === 'swim' || trial.rescued) break;
        // Mid-air, try hooking the next anchor if one is ahead.
        if (S.pickTarget(trial, 1) && trial.hero.vy > 0 && trial.hero.x > g.hero.x + 40) break;
      }
      if (!ok || trial.hero.state === 'swim') continue;
      // Only keep states she can carry on from: on a roof, or with something to hook.
      if (!trial.rescued && trial.hero.state !== 'ground' && !S.pickTarget(trial, 1)) continue;
      const score = trial.hero.x + (trial.rescued ? 1e6 : 0);
      if (!best || score > best.score) best = { score, g: trial };
    }
    if (!best) break;
    if (best.g.hero.x <= g.hero.x + 1 && !best.g.rescued) break;
    g = best.g; swings += 1;
  }
  return { rescued: g.rescued, x: g.hero.x, swings, t: g.t };
}

console.log('swing: all passed');
