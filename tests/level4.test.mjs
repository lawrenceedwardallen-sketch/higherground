// Level 4: the way into the campus. From the bus roof, hook the big tree inside the wall (anywhere on its leaves), hold
// toward the wall and let go on the swing: she must end up inside (on the wall top or the lawn, alive). Measured over
// 25 touches across the tree, three spots on the roof and let-go times 0.6-1.8 s: most of all the tries get in, and
// nearly all from the tree's middle and far side. The best launches go ~500 px up, so where she comes down is soft.
import assert from 'node:assert/strict';
import * as S from '../next/swing/swing.js';
import { ROOMS } from '../next/demo/rooms.js';

const lv = ROOMS.level4(), DT = 1 / 120;
const run = (g, sec) => { for (let i = 0; i < Math.round(sec / DT); i += 1) S.step(g, DT); };
const tree = lv.blocks.find((b) => b.canopy && b.x < 27100);
assert.ok(tree, 'a tree over the campus wall');
let all = 0, allN = 0, mid = 0, midN = 0, inside = 0;
for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const sx of [26780, 26860, 26940]) for (let k = 6; k <= 18; k += 2) {
  const g = S.createGame(lv); g.drones = [];
  const st = g.boxes.filter((b) => b.plat && b.y0 < 0 && sx >= b.x0 && sx < b.x1 && b.x0 > 26500 && b.x0 < 26950).sort((a, b) => a.y0 - b.y0)[0];
  Object.assign(g.hero, { x: sx, y: st.y0 - S.P.halfH, state: 'ground', vx: 0, vy: 0 }); run(g, 0.15);
  assert.ok(S.shootAt(g, tree.x + tree.w * fx, tree.y + tree.h * fy), `the tree is in reach from ${sx}`);
  S.setPad(g, 1, 0); run(g, k / 10); S.setPad(g, 0, 0); S.hookUp(g); run(g, 3);
  const h = g.hero, ok = h.x > 27060 && h.state === 'ground' && h.y < -60 && !g.events.includes('respawn');
  if (h.x > 27060 && h.x < 27160 && h.y > -150) inside++;   // never inside the gate
  all += ok; allN++; if (fx >= 0.5 && fy <= 0.7) { mid += ok; midN++; }
}
console.log(`campus entry: ${all}/${allN} of all tries, ${mid}/${midN} from the tree's middle and far side`);
assert.equal(inside, 0, 'she ended up inside the gate');
assert.ok(all / allN >= 0.65, `only ${all}/${allN} swings over the campus wall get in`);
assert.ok(mid / midN >= 0.85, `only ${mid}/${midN} swings from the tree's middle get in`);

// A running jump from the truck (off its roof or its cab) doesn't reach the wall top: the swing is the way.
for (const sx of [26780, 26860]) {
  const g = S.createGame(lv); g.drones = [];
  const st = g.boxes.filter((b) => b.plat && b.y0 < 0 && sx >= b.x0 && sx < b.x1 && b.x0 > 26500 && b.x0 < 26950).sort((a, b) => a.y0 - b.y0)[0];
  Object.assign(g.hero, { x: sx, y: st.y0 - S.P.halfH, state: 'ground', vx: 0, vy: 0 });
  for (const edge of [26945, 27010]) {   // off the end of the box, and off the cab
    const t = structuredClone(g);
    S.setPad(t, 1, 0); for (let i = 0; i < 600 && t.hero.x < edge; i += 1) S.step(t, DT);
    assert.ok(t.hero.x >= edge, `ran to ${edge} from ${sx}`);
    S.jump(t); run(t, 0.4); S.jumpUp(t); run(t, 2);
    assert.ok(!(t.hero.x > 27060 && t.hero.y < -60 && t.hero.state === 'ground'), `a plain jump from ${edge} lands inside the campus`);
  }
}
console.log('level 4 campus entry ok');
