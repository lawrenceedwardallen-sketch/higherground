// Level 4: the way into the campus. From anywhere on the bus roof, hook the
// branch over the wall, hold toward the wall and let go any time on the
// forward swing: she must end up inside (on the wall top or the lawn, alive).
// The best launches go ~500 px up, so where she comes down is soft ground.
import assert from 'node:assert/strict';
import * as S from '../next/swing/swing.js';
import { ROOMS } from '../next/demo/rooms.js';

const lv = ROOMS.level4(), DT = 1 / 120;
const run = (g, sec) => { for (let i = 0; i < Math.round(sec / DT); i += 1) S.step(g, DT); };
const fails = [];
for (const sx of [26740, 26780, 26820, 26860, 26885]) for (let k = 9; k <= 18; k += 1) {
  const hold = k / 10, g = S.createGame(lv); g.drones = [];
  const st = g.boxes.filter((b) => b.plat && b.y0 < 0 && sx >= b.x0 && sx < b.x1 && b.x0 > 26500 && b.x0 < 26950).sort((a, b) => a.y0 - b.y0)[0];
  Object.assign(g.hero, { x: sx, y: st.y0 - S.P.halfH, state: 'ground', vx: 0, vy: 0 }); run(g, 0.15);
  assert.ok(S.shootAt(g, 27000, -466), `the branch is in reach from ${sx}`);
  S.setPad(g, 1, 0); run(g, hold); S.setPad(g, 0, 0); S.hookUp(g); run(g, 3);
  const h = g.hero;
  if (!(h.x > 27060 && h.state === 'ground' && h.y < -60) || g.events.includes('fall')) fails.push(`${sx}/${hold}s`);
}
assert.deepEqual(fails, [], `swings over the campus wall that don't get in: ${fails.join(' ')}`);

// A running jump from the bus roof doesn't reach the wall top: the swing is the way.
for (const sx of [26600, 26700, 26800]) {
  const g = S.createGame(lv); g.drones = [];
  const st = g.boxes.filter((b) => b.plat && b.y0 < 0 && sx >= b.x0 && sx < b.x1 && b.x0 > 26500 && b.x0 < 26950).sort((a, b) => a.y0 - b.y0)[0];
  Object.assign(g.hero, { x: sx, y: st.y0 - S.P.halfH, state: 'ground', vx: 0, vy: 0 });
  S.setPad(g, 1, 0); for (let i = 0; i < 600 && g.hero.x < 26885; i += 1) S.step(g, DT);   // run to the roof's edge
  assert.ok(g.hero.x >= 26885 && g.hero.state === 'ground', `ran to the bus roof's edge from ${sx}`);
  S.jump(g); run(g, 0.4); S.jumpUp(g); run(g, 2);
  assert.ok(!(g.hero.x > 27060 && g.hero.y < -60 && g.hero.state === 'ground'), `a plain jump from ${sx} lands inside the campus`);
}
console.log('level 4 campus entry ok');
