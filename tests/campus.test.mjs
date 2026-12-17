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
// Swinging from the tree over it gets her across.
{ const g = fresh(), h = g.hero; Object.assign(h, { x: W.x0 - 100, y: -112, state: 'ground' }); S.setPad(g, 1, 0);
  S.shootAt(g, W.x0 + 180, -378); let shocked = false;
  for (let t = 0; t < 4; t += DT) { if (Math.abs(t - 1) < DT / 2) S.hookUp(g); S.step(g, DT); shocked ||= g.events.includes('shock'); g.events.length = 0; if (h.state === 'ground' && h.x > W.x1 + 9) break; }
  assert.ok(!shocked && h.x > W.x1, `swing over: ${h.x}`);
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
Object.assign(S.P, base);
console.log('campus ok');
