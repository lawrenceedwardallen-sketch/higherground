// Level 4's campus: sprinklers, the downed power line, swinging over a lawn, real walls.
import assert from 'node:assert/strict';
import * as S from '../next/swing/swing.js';
import { ROOMS } from '../next/demo/rooms.js';

const DT = 1 / 120;
const base = { ...S.P };
const fresh = () => { Object.assign(S.P, base); const c = ROOMS.level4(); Object.assign(S.P, c.tune); const g = S.createGame(c); g.drones.length = 0; return g; };
const run = (g, sec) => { for (let i = 0; i < sec / DT; i += 1) S.step(g, DT); };
const W = ROOMS.level4().wires[0], SP = ROOMS.level4().sprinklers[0];

// Standing in a running sprinkler's spray costs heat; walking out of reach it comes back.
{ const g = fresh(); Object.assign(g.hero, { x: SP.x, y: -112, state: 'ground' }); run(g, 6); assert.ok(g.hero.heat < 0.85, `spray: ${g.hero.heat}`); }
// The live wire: walking or jumping into it sends her back to just before it.
for (const jx of [W.x0 - 120, W.x0 - 40, W.x0 - 15]) {
  const g = fresh(), h = g.hero; Object.assign(h, { x: W.x0 - 200, y: -112, state: 'ground' }); S.setPad(g, 1, 0);
  let shocked = false, jumped = false;
  for (let t = 0; t < 4 && !shocked; t += DT) { if (!jumped && h.x >= jx) { S.jump(g); jumped = true; } S.step(g, DT); shocked = g.events.includes('shock'); g.events.length = 0; }
  assert.ok(shocked, `jumped the wire from ${jx}`); assert.equal(h.x, W.back.x);
}
// The swing course across it: tree, post, tree, post, tree, ground. Each hop has a window of release times.
{ const c = ROOMS.level4();
  const br = c.blocks.filter((b) => b.kind === 'branch' && b.x > W.x0 - 300 && b.x < W.x1).map((b) => [b.x + 40, b.y + 3]);
  const posts = c.platforms.filter((p) => p.kind === 'post');
  const starts = [[W.x0 - 60, -90], ...posts.map((p) => [p.x + p.w / 2, p.top])];
  assert.equal(br.length, 3);
  for (let i = 0; i < br.length; i++) {
    let good = 0;
    for (let rel = 0.6; rel <= 1.61; rel += 0.1) {
      const g = fresh(), h = g.hero; Object.assign(h, { x: starts[i][0], y: starts[i][1] - 22, state: 'ground' }); S.shootAt(g, br[i][0], br[i][1]);
      let shocked = false;
      for (let t = 0; t < 4; t += DT) { if (Math.abs(t - rel) < DT / 2) S.hookUp(g); S.step(g, DT); shocked ||= g.events.includes('shock'); g.events.length = 0; if (shocked || (h.state === 'ground' && t > rel + 0.05)) break; }
      const next = posts[i];
      if (!shocked && (next ? h.x >= next.x && h.x <= next.x + next.w && Math.abs(h.y + 22 - next.top) < 3 : h.x > W.x1)) good++;
    }
    assert.ok(good >= 4, `hop ${i + 1}: only ${good} release times work`);
  }
}
// On the rope she never ends up inside the lawn.
for (const rel of [0.5, 1, 2, 3]) {
  const g = fresh(), h = g.hero; Object.assign(h, { x: 28100, y: -112, state: 'ground' }); S.setPad(g, -1, 0); S.shootAt(g, 27900, -327);
  for (let t = 0; t < 4; t += DT) { if (Math.abs(t - rel) < DT / 2) S.hookUp(g); S.step(g, DT);
    if (h.x > 27770 && h.x < 32190 && h.state !== 'swim') assert.ok(h.y + S.P.halfH <= -88, `inside the lawn at ${h.x},${h.y} (${h.state})`); }
}
// The boathouse is a wall: a running jump stops at it.
{ const g = fresh(), h = g.hero; const bx = ROOMS.level4().boost.x; Object.assign(h, { x: bx - 150, y: -112, state: 'ground' }); S.setPad(g, 1, 0);
  run(g, 0.3); S.jump(g); run(g, 2); assert.ok(h.x < bx + 40 + 2, `through the boathouse: ${h.x}`); }
// The rescue: he lifts her to the boathouse's hanging ladder, she climbs it and lowers it, he climbs up after her.
{ const g = fresh(), h = g.hero, c = ROOMS.level4();
  Object.assign(h, { x: c.friend.x - 40, y: -112, state: 'ground' }); S.setPad(g, 1, 0); run(g, 0.3);
  assert.equal(g.friend.state, 'following');
  g.hold = true; S.setPad(g, 0, 0); const fx = g.friend.x; run(g, 1); assert.equal(g.friend.x, fx, 'talking: he stays put'); g.hold = false;
  S.setPad(g, 1, 0); for (let i = 0; i < 1200 && h.x < c.boost.x + 20; i++) S.step(g, DT); S.setPad(g, 0, 0); run(g, 0.6);
  S.setPad(g, 0, -1); run(g, 0.05); S.setPad(g, 0, 0); run(g, 2); assert.equal(h.state, 'climb', 'lifted onto the ladder');
  S.setPad(g, 0, -1); run(g, 6); S.setPad(g, 0, 0); run(g, 0.5); assert.ok(h.y < c.ropeDown.top - 10, `up top: ${h.y}`);
  run(g, 5); assert.ok(g.friend.y <= c.ropeDown.top + 1, `he climbed the lowered ladder: ${g.friend.y}`);
  // The lab door is locked.
  const d = S.createGame(c); d.drones.length = 0; Object.assign(d.hero, { x: 35740, y: -112, state: 'ground' }); S.setPad(d, 0, -1); S.step(d, DT); assert.ok(d.events.includes('locked'));
}
// The clock tower: no ladder; from the boathouse roof, hook the flagpole, hold on, and she's swung onto the top.
{ let ok = 0;
  for (const x of [36060, 36100, 36160]) { const g = fresh(), h = g.hero; Object.assign(h, { x, y: -542, state: 'ground' }); S.shootAt(g, 35855, -760);
    run(g, 3); if (h.state === 'ground' && Math.abs(h.y + S.P.halfH + 700) < 3) ok++; }
  assert.equal(ok, 3, 'onto the clock tower from the boathouse');
  assert.ok(!ROOMS.level4().blocks.some((b) => b.kind === 'ladder' && b.x > 35480 && b.x < 35920), 'no ladders on the hall or the tower'); }
// Nobody waits on the live grass.
{ const c = ROOMS.level4(); assert.ok(c.friend.x > W.x1 + 40 || c.friend.x < W.x0 - 40, 'the friend stands on the wire'); }
Object.assign(S.P, base);
console.log('campus ok');
