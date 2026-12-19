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
// The swing course across it: tree, post, tree, post, tree, ground. The trees are hooked anywhere on their leaves, so each
// hop is tried from nine touches across the middle of the leaves, letting go at 0.6-1.6 s: most touches (6 of 9) must
// have at least 3 release times that land on the next post (the last: over the wire).
{ const c = ROOMS.level4();
  const can = c.blocks.filter((b) => b.canopy && b.x + b.w / 2 > W.x0 - 300 && b.x < W.x1);
  const posts = c.platforms.filter((p) => p.kind === 'post');
  const starts = [[W.x0 - 60, -90], ...posts.map((p) => [p.x + p.w / 2, p.top])];
  assert.equal(can.length, 3);
  for (let i = 0; i < can.length; i++) {
    const b = can[i]; let okTouches = 0; const row = [];
    for (const fy of [0.3, 0.5, 0.7]) for (const fx of [0.3, 0.5, 0.7]) {
      let good = 0;
      for (let rel = 0.6; rel <= 1.61; rel += 0.1) {
        const g = fresh(), h = g.hero; Object.assign(h, { x: starts[i][0], y: starts[i][1] - 22, state: 'ground' });
        if (!S.shootAt(g, b.x + b.w * fx, b.y + b.h * fy)) continue;
        let shocked = false;
        for (let t = 0; t < 4; t += DT) { if (Math.abs(t - rel) < DT / 2) S.hookUp(g); S.step(g, DT); shocked ||= g.events.includes('shock'); g.events.length = 0; if (shocked || (h.state === 'ground' && t > rel + 0.05)) break; }
        const next = posts[i];
        if (!shocked && (next ? h.x >= next.x && h.x <= next.x + next.w && Math.abs(h.y + 22 - next.top) < 3 : h.x > W.x1)) good++;
      }
      row.push(good); if (good >= 3) okTouches++;
    }
    assert.ok(okTouches >= 6, `hop ${i + 1}: only ${okTouches} of 9 touches on the tree work (release windows ${row.join(' ')})`);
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
  S.setPad(g, 1, 0); for (let i = 0; i < 1200 && h.x < c.boost.x + 20; i++) S.step(g, DT); S.setPad(g, 0, 0); run(g, 3);   // (she walks, so wait for her)
  S.setPad(g, 0, -1); run(g, 0.05); S.setPad(g, 0, 0); run(g, 2); assert.equal(h.state, 'climb', 'lifted onto the ladder');
  S.setPad(g, 0, -1); run(g, 6); S.setPad(g, 0, 0); run(g, 0.5); assert.ok(h.y < c.ropeDown.top - 10, `up top: ${h.y}`);
  run(g, 10); assert.ok(g.friend.y <= c.ropeDown.top + 1, `he climbed the lowered ladder: ${g.friend.y}`);   // (her own pace: P.friendClimb)
  // The lab door is locked.
  const d = S.createGame(c); d.drones.length = 0; Object.assign(d.hero, { x: 35740, y: -112, state: 'ground' }); S.setPad(d, 0, -1); S.step(d, DT); assert.ok(d.events.includes('locked'));
}
// The clock tower: no ladder; from the boathouse roof, hook the flagpole, hold on, and she's swung onto the top.
{ let ok = 0;
  for (const x of [36050, 36075, 36100]) { const g = fresh(), h = g.hero; Object.assign(h, { x, y: -542, state: 'ground' }); S.shootAt(g, 35859, -830);
    run(g, 3); if (h.state === 'ground' && Math.abs(h.y + S.P.halfH + 780) < 3) ok++; }
  assert.equal(ok, 3, 'onto the clock tower from the boathouse');
  assert.ok(!ROOMS.level4().blocks.some((b) => b.kind === 'ladder' && b.x > 35480 && b.x < 35920), 'no ladders on the hall or the tower'); }
// Sent back, the drones go back to how they started: asleep ones asleep, the others at their start.
{ const g = fresh(), c = ROOMS.level4(); g.drones = S.createGame(c).drones; const d = g.drones.find((q) => q.asleep);
  d.asleep = false; d.x += 300; const e = g.drones.find((q) => !q.orig.asleep && !q.sceneDrone); e.x = e.x1; e.mood = 'alert';
  Object.assign(g.hero, { heat: 0, health: 0.001, state: 'swim', x: 2000, y: 12 }); g.hero.checkpoint = { x: 140, y: -40 };
  for (let i = 0; i < 10; i++) S.step(g, DT);
  assert.ok(g.events.includes('numb') && d.asleep && d.x === d.orig.x && Math.abs(e.x - e.orig.x) < 20 && e.mood === 'patrol', 'drones reset on death'); }
// The fire truck's ladder rises slowly once the key's used; ▼ at its top climbs back down it.
{ const g = fresh(), h = g.hero; g.has.truckkey = true; Object.assign(h, { x: 8945, y: -82, state: 'ground' });
  const lad = g.boxes.find((b) => b.block && b.block.showIf === 'firetruck'); run(g, 1); assert.ok(!lad.broken && lad.y0 > -300, `still rising (${lad.y0})`); run(g, 2);
  assert.equal(Math.round(lad.y0), -320);
  Object.assign(h, { x: 9200, y: -342, state: 'ground', vx: 0 }); S.setPad(g, 0, 1); S.step(g, DT); assert.equal(h.state, 'climb', '▼ at the top of a ladder');
  run(g, 8); S.setPad(g, 0, 0); assert.ok(h.state === 'ground' && Math.round(h.y) === -82, `down the ladder onto the truck (${h.y})`);
  // and from the truck, ▼ by the ladder: round it and down into the garage (the street under the building).
  const t = fresh(), th = t.hero; Object.assign(th, { x: 9160, y: -82, state: 'ground', vx: 0 }); S.setPad(t, 0, 1); S.step(t, DT); assert.equal(th.state, 'climb');
  run(t, 3); S.setPad(t, 0, 0); run(t, 0.5); assert.ok(th.state === 'ground' && th.y > -20 && th.x > 9165, `into the garage, past the truck (${th.x}, ${th.y})`); }
// A car alarm: walking across the roof is gentle; running across sets it off.
{ for (const [walk, want] of [[true, false], [false, true]]) { const g = fresh(), h = g.hero; Object.assign(h, { x: 12760, y: -46, state: 'ground', vx: 0 });
    S.setWalk(g, walk); S.setPad(g, 1, 0); let alarm = false; for (let i = 0; i < 90; i++) { S.step(g, DT); alarm ||= g.events.includes('alarm'); g.events.length = 0; }
    assert.equal(alarm, want, walk ? 'walking over a car is quiet' : 'running over it sets it off'); } }
// Nobody waits on the live grass.
{ const c = ROOMS.level4(); assert.ok(c.friend.x > W.x1 + 40 || c.friend.x < W.x0 - 40, 'the friend stands on the wire'); }
Object.assign(S.P, base);
console.log('campus ok');
