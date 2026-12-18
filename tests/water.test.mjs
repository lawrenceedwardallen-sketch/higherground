// Rising water, free blocks, floats, slick and rotten surfaces, air under
// ceilings, checkpoints that remember the water.
import assert from 'node:assert/strict';
import * as S from '../next/swing/swing.js';

const DT = 1 / 120;
const run = (g, sec) => { for (let i = 0; i < sec / DT; i += 1) S.step(g, DT); };
const level = (extra = {}) => ({
  start: { x: 40, y: -100 },
  platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }],
  props: [], cover: [], drones: [], scenery: [], survivor: { x: 99999, y: 0 },
  blocks: [], swimTime: Infinity,
  water: { y: 0, surges: [] },
  ...extra,
});
const put = (g, o) => Object.assign(g.hero, { vx: 0, vy: 0, rope: null, hook: null, ...o });

// A surge starts when she gets far enough, rises at its rate, then waits.
{
  const g = S.createGame(level({ water: { y: 0, surges: [{ when: { x: 100 }, to: -60, rate: 30 }] } }));
  run(g, 1);
  assert.equal(g.waterY, 0, 'still water before the trigger');
  put(g, { x: 120 }); run(g, 1);
  assert.ok(g.events.includes('surge'), 'surge started');
  assert.ok(Math.abs(g.waterY + 30) < 2, `rose 30 in a second (at ${g.waterY})`);
  run(g, 3);
  assert.equal(g.waterY, -60, 'stops at its level');
  assert.ok(g.events.includes('calm'));
}

// The water rises over a low roof: she floats, she isn't sent back.
{
  const g = S.createGame(level({ water: { y: 0, surges: [{ when: { x: 0 }, to: -180, rate: 200 }] } }));
  run(g, 3);
  assert.equal(g.hero.state, 'swim', `swimming once the roof drowns (${g.hero.state})`);
  assert.ok(Math.abs(g.hero.y - (g.waterY + S.P.halfH * 0.55)) < 4, 'floating at the surface');
}

// A boat rides the rising water and lifts her with it.
{
  const g = S.createGame(level({
    platforms: [{ x: -100, w: 100, top: -100, kind: 'block' }, { x: 300, w: 120, top: -10, kind: 'boat', float: true, free: 10 }],
    water: { y: 0, surges: [{ when: { x: 300 }, to: -150, rate: 60 }] },
  }));
  put(g, { x: 360, y: -10 - S.P.halfH, state: 'ground' });
  run(g, 3);
  assert.equal(g.hero.state, 'ground', 'still standing on the boat');
  assert.ok(g.hero.y < -150, `lifted with the boat (y ${Math.round(g.hero.y)})`);
}

// Slick surfaces: the hook clinks off.
{
  const g = S.createGame(level({ blocks: [{ x: 120, y: -400, w: 80, h: 200, surf: 'nohook' }] }));
  const ok = S.shootAt(g, 150, -330);
  assert.equal(ok, false, 'no hold on a slick wall');
  assert.ok(g.events.includes('clink'));
  run(g, 0.3);
  assert.equal(g.hero.rope, null);
}

// Rotten: holds one swing, then snaps; it's back after a respawn.
{
  const g = S.createGame(level({ blocks: [{ x: 230, y: -330, w: 90, h: 12, surf: 'rotten' }] }));
  assert.ok(S.shootAt(g, 270, -330), 'hooks rotten wood');
  run(g, 0.4);
  assert.ok(g.hero.rope, 'holding');
  run(g, 1.3);
  assert.ok(g.events.includes('snap'), 'it gave way');
  assert.equal(g.hero.rope, null);
  assert.equal(S.shootAt(g, 270, -330), false, 'nothing left to hook');
  S.respawn(g);
  assert.ok(S.shootAt(g, 270, -330), 'back after a respawn');
}

// A block overhead: jumping into it bumps her head.
{
  const g = S.createGame(level({ blocks: [{ x: 0, y: -200, w: 100, h: 20 }] }));
  put(g, { x: 50, y: -100 - S.P.halfH, state: 'ground' });
  S.jump(g); run(g, 0.15);
  assert.ok(g.hero.y - S.P.halfH >= -180 - 0.5, `stopped by the ceiling (head at ${Math.round(g.hero.y - S.P.halfH)})`);
}

// Under a flooded ceiling she holds her breath; out of air, back to the
// checkpoint, and the water goes back to where it was when she saved.
{
  const g = S.createGame(level({
    platforms: [{ x: -100, w: 140, top: -100, kind: 'block' }],
    blocks: [{ x: 100, y: -60, w: 200, h: 20 }],
    water: { y: 0, surges: [{ when: { x: 120 }, to: -80, rate: 400 }] },
  }));
  put(g, { x: 200, y: 10, state: 'swim' });
  run(g, 0.5);
  assert.ok(g.hero.under, 'under water, pinned below the ceiling');
  assert.ok(g.hero.y - S.P.halfH >= -40 - 1, 'held under the ceiling');
  run(g, S.P.breath + 0.2);
  assert.ok(g.events.includes('drown'), 'ran out of air');
  assert.equal(g.waterY, 0, 'water back to the checkpoint level');
  assert.equal(g.hero.x, 40);
}
// Swimming out from under it to open water: air comes back.
{
  const g = S.createGame(level({ blocks: [{ x: 100, y: -60, w: 200, h: 20 }], water: { y: -60, surges: [] } }));
  put(g, { x: 200, y: -40, state: 'swim' });
  run(g, 0.5); const a0 = g.hero.air;
  assert.ok(g.hero.under && a0 < S.P.breath);
  S.setPad(g, 1, 0); run(g, 2.5);
  assert.ok(!g.hero.under && g.hero.air > a0, 'breathing again past the ceiling');
}

// A level checkpoint saves the spot and the water.
{
  const g = S.createGame(level({
    checkpoints: [{ x0: 0, y0: -400, x1: 200, y1: 0, x: 100, y: -100 - S.P.halfH }],
    water: { y: -20, surges: [{ when: { x: 0 }, to: -40, rate: 1000 }] },
  }));
  run(g, 0.2);
  assert.equal(g.waterY, -40);
  assert.equal(g.hero.checkpoint.water.y, -20, 'saved before the surge it triggers');
  S.respawn(g);
  assert.equal(g.waterY, -20, 'water put back');
}

// Tall blocks are walls: grab, climb, pull up on top.
{
  const g = S.createGame(level({ blocks: [{ x: 200, y: -260, w: 120, h: 160 }] }));
  put(g, { x: 200 - S.P.halfW, y: -100 - S.P.halfH, state: 'ground' });
  S.setPad(g, 1, -1); run(g, 0.2);
  assert.equal(g.hero.state, 'climb', 'grabbed the block');
  S.setPad(g, 0, -1); run(g, 3.5);
  assert.ok(['mantle', 'ground'].includes(g.hero.state), `pulled up (${g.hero.state})`);
  run(g, 1);
  assert.ok(Math.abs(g.hero.y - (-260 - S.P.halfH)) < 1, 'standing on top');
}
// Slick walls can't be climbed.
{
  const g = S.createGame(level({ blocks: [{ x: 200, y: -260, w: 120, h: 160, surf: 'nohook' }] }));
  put(g, { x: 200 - S.P.halfW, y: -100 - S.P.halfH, state: 'ground' });
  S.setPad(g, 1, -1); run(g, 0.5);
  assert.notEqual(g.hero.state, 'climb', 'no grip on a slick wall');
}
console.log('water and blocks: passed');
// Climbing a wall up into a floor above: she stops under it.
{
  const g = S.createGame(level({ blocks: [{ x: 200, y: -400, w: 20, h: 300 }, { x: 120, y: -250, w: 80, h: 16 }] }));
  put(g, { x: 200 - S.P.halfW, y: -100 - S.P.halfH, state: 'ground' });
  S.setPad(g, 1, -1); run(g, 0.2); S.setPad(g, 0, -1); run(g, 4);
  assert.equal(g.hero.state, 'climb');
  assert.ok(g.hero.y - S.P.halfH >= -234 - 0.5, `stopped under the floor (head ${Math.round(g.hero.y - S.P.halfH)})`);
}
// Thin blocks marked post climb like poles: up to the top and perch.
{
  const g = S.createGame(level({ blocks: [{ x: 240, y: -300, w: 14, h: 900, post: true }] }));
  put(g, { x: 247, y: -180, state: 'air' });
  S.setPad(g, 0, -1); run(g, 0.1);
  assert.equal(g.hero.state, 'climb', 'grabbed the pole');
  run(g, 4);
  assert.equal(g.hero.state, 'perch', `perched on top (${g.hero.state})`);
}
console.log('climbing blocks: passed');
// Opaque blocks: the hook can't go through a floor, but can reach a floor's
// edge through the gap beside it. A surge can rush, then slow.
{
  const g = S.createGame(level({ blocks: [{ x: 0, y: -260, w: 150, h: 16, opaque: true }, { x: 220, y: -260, w: 150, h: 16, opaque: true }] }));
  assert.equal(S.shootAt(g, 75, -260), false, 'no hooking the floor above through it');
  assert.ok(g.events.includes('blocked'));
  assert.equal(S.shootAt(g, 150, -260), false, 'not its edge either, from under the floor');
  put(g, { x: 185 });
  assert.ok(S.shootAt(g, 150, -260), 'from under the gap, the edge can be hooked');
  const w = S.createGame(level({ water: { y: 0, surges: [{ when: { x: 0 }, to: -100, rate: 10, rushTo: -60, rush: 120 }] } }));
  run(w, 0.6);
  assert.ok(w.waterY <= -59, `rushed (${w.waterY})`);
  run(w, 1);
  assert.ok(w.waterY > -75, `then slow (${w.waterY})`);
}
console.log('opaque and rush: passed');
// A drone can't see through opaque walls.
{
  const g = S.createGame(level({ blocks: [{ x: 100, y: -300, w: 20, h: 200, opaque: true }], drones: [{ x0: 0, x1: 0, y: -380 }] }));
  const d = g.drones[0]; d.aim = 0.6;
  assert.ok(S.inBeam(g, d, 60, -200), 'seen in the open');
  assert.equal(S.inBeam(g, d, 160, -150), false, 'not behind the wall');
}
console.log('drones and walls: passed');
// Review fixes: a thin floor's underside isn't a ledge (no hauling up
// through it); a level checkpoint saves once; she rides a float even when
// it rises fast; a touch at the waterline next to a roof is still a miss.
{
  const g = S.createGame(level({ blocks: [{ x: 0, y: -260, w: 300, h: 16 }] }));
  assert.ok(S.shootAt(g, 60, -240), 'hooks the underside');
  run(g, 0.1);
  assert.equal(g.hero.rope && g.hero.rope.ledge, null, 'but not as a ledge');
}
{
  const g = S.createGame(level({ checkpoints: [{ x0: 0, y0: -400, x1: 200, y1: 0, x: 100, y: -122 }], water: { y: -20, surges: [{ when: { x: 0 }, to: -40, rate: 1000 }] } }));
  run(g, 0.2);
  put(g, { x: 400 }); run(g, 0.1); put(g, { x: 100 }); g.waterY = -60; run(g, 0.1);
  assert.equal(g.hero.checkpoint.water.y, -20, 'saved once, with the water as it was then');
}
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 100, top: -100, kind: 'block' }, { x: 300, w: 120, top: -10, kind: 'boat', float: true, free: 10 }],
    water: { y: 0, surges: [{ when: { x: 300 }, to: -150, rate: 400 }] } }));
  put(g, { x: 360, y: -10 - S.P.halfH, state: 'ground' });
  run(g, 1);
  assert.equal(g.hero.state, 'ground', 'rode a fast-rising boat');
}
{
  const g = S.createGame();
  assert.equal(S.pickAt(g, 595, 5), null, 'painted course: a touch in the water beside a roof misses');
}
console.log('review fixes: passed');
// Poles are ghosts to collision: swinging from a pole's top past it, she
// doesn't hit it. Bobbing in open water never counts as under.
{
  const g = S.createGame(level({ blocks: [{ x: 300, y: -380, w: 14, h: 980, post: true }] }));
  put(g, { x: 200, y: -100 - S.P.halfH, state: 'ground' });
  S.shootAt(g, 307, -380); run(g, 0.9);
  assert.ok(g.hero.x > 320, `swung past the pole (x ${Math.round(g.hero.x)})`);
  const w = S.createGame(level());
  put(w, { x: 400, y: -40, state: 'air', vy: 600 }); run(w, 2);
  assert.equal(w.hero.state, 'swim');
  assert.ok(!w.hero.under && w.hero.air >= S.P.breath - 0.01, 'diving in open water costs no air');
}
console.log('ghost poles: passed');
// Hooking something below her zips her down onto it.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 400, w: 200, top: -60, kind: 'block' }] }));
  put(g, { x: 300, y: -400, state: 'air', vx: 100, vy: 0 });
  assert.ok(S.shootAt(g, 500, -60), 'hooks the roof below');
  run(g, 0.6);
  assert.equal(g.hero.state, 'ground', `landed (${g.hero.state})`);
  assert.ok(Math.abs(g.hero.x - 500) < 20 && Math.abs(g.hero.y - (-60 - S.P.halfH)) < 1, `on that spot (${Math.round(g.hero.x)},${Math.round(g.hero.y)})`);
  assert.ok(g.events.includes('zip'));
}
// Forgiving aim: a touch near a slick wall and a hookable ledge takes the ledge.
{
  const g = S.createGame(level({ blocks: [{ x: 200, y: -400, w: 60, h: 200, surf: 'nohook' }, { x: 262, y: -330, w: 40, h: 10 }] }));
  const hit = S.pickAt(g, 258, -320);
  assert.ok(hit && !hit.nohook, 'chose the hookable ledge over the nearer slick wall');
}
console.log('zip and aim: passed');
// Flying above a pole and hooking its top: an ordinary swing, she keeps
// going (no zip, no stop on the pole).
{
  const g = S.createGame(level({ blocks: [{ x: 593, y: -420, w: 14, h: 1020, post: true }] }));
  put(g, { x: 450, y: -520, state: 'air', vx: 450, vy: -100 });
  assert.ok(S.shootAt(g, 600, -420));
  run(g, 0.05);
  assert.ok(!g.hero.zip && !g.events.includes('zip'), 'no zip to a pole top');
  run(g, 0.6);
  assert.ok(['swing', 'air'].includes(g.hero.state) && g.hero.rope && Math.hypot(g.hero.vx, g.hero.vy) > 250, `still on the rope and moving, not stopped (${g.hero.state}, speed ${Math.round(Math.hypot(g.hero.vx, g.hero.vy))})`);
}
console.log('pole tops below her: passed');
// The parasol: hold jump in the air and she sinks gently; letting go,
// hooking or landing folds it.
{
  const g = S.createGame(level());
  put(g, { x: 600, y: -600, state: 'air', vx: 300, vy: 400 });
  S.jump(g); run(g, 1);
  assert.ok(g.hero.parasol, 'open');
  assert.ok(Math.abs(g.hero.vy - S.P.glideFall) < 15, `sinking gently (vy ${Math.round(g.hero.vy)})`);
  S.jumpUp(g); run(g, 0.4);
  assert.ok(g.hero.vy > S.P.glideFall + 200, 'closed: falling again');
  S.jump(g); assert.ok(g.hero.parasol);
  S.shootAt(g, 40, -120); assert.ok(!g.hero.parasol, 'hooking folds it');
  const q = S.createGame(level());
  S.jump(q); assert.ok(!q.hero.parasol && q.events.includes('hop'), 'on a roof, jump is still a hop');
}
console.log('parasol: passed');
// Parasol steering: ◀ turns her round mid-air; ▼ dives.
{
  const g = S.createGame(level());
  put(g, { x: 800, y: -700, state: 'air', vx: 300, vy: 100 });
  S.jump(g); S.setPad(g, -1, 0); run(g, 1.2);
  assert.ok(g.hero.vx < -200, `turned round (vx ${Math.round(g.hero.vx)})`);
  S.setPad(g, 0, 1); run(g, 1);
  const dive = g.hero.vy;
  assert.ok(dive > S.P.glideFall * 1.8, `▼ dives (${Math.round(dive)})`);
}
console.log('parasol steering: passed');
// Buildings pull her in: its side → she grabs the wall; its top from
// below → she's pulled up and over onto the roof. Poles still swing.
{
  const lv = () => level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 500, w: 200, top: -300, kind: 'brick' }] });
  const g = S.createGame(lv());
  put(g, { x: 150, y: -122, state: 'ground' });
  assert.ok(S.shootAt(g, 500, -200), 'hooks the side');
  run(g, 0.8);
  assert.equal(g.hero.state, 'climb', `grabbed the wall (${g.hero.state})`);
  const t = S.createGame(lv());
  put(t, { x: 150, y: -122, state: 'ground' });
  assert.ok(S.shootAt(t, 560, -300), 'hooks the roof edge');
  run(t, 1.6);
  assert.equal(t.hero.state, 'ground', `on the roof (${t.hero.state})`);
  assert.ok(Math.abs(t.hero.y - (-300 - S.P.halfH)) < 1, `up top (y ${Math.round(t.hero.y)})`);
  const p = S.createGame(level({ blocks: [{ x: 393, y: -420, w: 14, h: 1020, post: true }] }));
  put(p, { x: 150, y: -122, state: 'ground' });
  S.shootAt(p, 400, -420); run(p, 0.2);
  assert.ok(p.hero.rope && !p.hero.zip, 'a pole is still a swing');
}
console.log('buildings pull her in: passed');
// Swinging into a building's wall (a data level): she passes in front of
// it; landing on its roof still works; walking into it still stops her.
{
  const lv = () => level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 500, w: 200, top: -300, kind: 'brick' }] });
  const g = S.createGame(lv());
  put(g, { x: 450, y: -200, state: 'air', vx: 500, vy: 0 });
  run(g, 0.2);
  assert.ok(g.hero.x > 520, `passed in front of the wall (x ${Math.round(g.hero.x)})`);
  const l = S.createGame(lv());
  put(l, { x: 600, y: -380, state: 'air', vx: 0, vy: 200 });
  run(l, 0.4);
  assert.equal(l.hero.state, 'ground', 'still lands on the roof');
  const w = S.createGame(level({ platforms: [{ x: -100, w: 600, top: -100, kind: 'block' }, { x: 300, w: 200, top: -300, kind: 'brick' }] }));
  put(w, { x: 250, y: -122, state: 'ground' });
  S.setPad(w, 1, 0); run(w, 1);
  assert.ok(w.hero.x <= 300 - S.P.halfW + 0.5, 'walking into the wall stops her');
}
console.log('walls in flight: passed');
// On the rope she swings straight through buildings; let go inside one
// and she drops through it.
{
  const lv = () => level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 260, w: 120, top: -140, kind: 'brick' }], blocks: [{ x: 393, y: -460, w: 14, h: 1060, post: true }] });
  const g = S.createGame(lv());
  put(g, { x: 160, y: -122, state: 'ground' });
  S.shootAt(g, 400, -460);
  let roped = false, stopped = false;
  for (let i = 0; i < 0.5 * 120; i += 1) { S.step(g, 1 / 120); if (g.hero.rope) roped = true; if (roped && g.hero.state === 'ground') stopped = true; }
  assert.ok(roped && !stopped, 'swung through the building without stopping');
  const p = S.createGame(lv());
  put(p, { x: 300, y: -125, state: 'swing', vx: 0, vy: 0 });
  p.hero.rope = { x: 400, y: -460, len: 340, target: 340, ledge: null, t: 0 };
  S.hookUp(p); run(p, 0.25);
  assert.ok(p.hero.state !== 'ground' && p.hero.y > -125, `let go inside: she drops through, no pop-up (${p.hero.state}, y ${Math.round(p.hero.y)})`);
}
console.log('rope through buildings: passed');
// Swimming: she swims past buildings; ▲ in front of one takes her to its
// nearest wall to climb. Slick blocks still stop her.
{
  const lv = (extra = {}) => level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 500, w: 200, top: -300, kind: 'brick' }], ...extra });
  const g = S.createGame(lv());
  put(g, { x: 400, y: 12, state: 'swim' });
  S.setPad(g, 1, 0); run(g, 2.5);
  assert.ok(g.hero.x > 720 && g.hero.state === 'swim', `swam past the building (x ${Math.round(g.hero.x)})`);
  const c = S.createGame(lv());
  put(c, { x: 560, y: 12, state: 'swim' });
  S.setPad(c, 0, -1); run(c, 0.1);
  assert.ok(c.hero.state === 'climb' && Math.abs(c.hero.x - 560) < 1, `▲ grabbed the building's front right there (${c.hero.state}, x ${Math.round(c.hero.x)})`);
  const k = S.createGame(level({ blocks: [{ x: 500, y: -300, w: 200, h: 900, surf: 'nohook' }] }));
  put(k, { x: 400, y: 12, state: 'swim' });
  S.setPad(k, 1, 0); run(k, 2.5);
  assert.ok(k.hero.x <= 500 - S.P.halfW + 0.5, 'a slick wall still stops her');
}
console.log('swimming past buildings: passed');
// Climbing a building's front anywhere: grab where she is, shimmy, climb to
// the top and pull up onto the roof right there. Hooking the front pulls
// her to that spot and she holds on.
{
  const lv = () => level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 400, w: 300, top: -300, kind: 'brick' }] });
  const g = S.createGame(lv());
  put(g, { x: 520, y: -150, state: 'air', vx: 0, vy: 0 });
  S.setPad(g, 0, -1); run(g, 0.05);
  assert.ok(g.hero.state === 'climb' && Math.abs(g.hero.x - 520) < 1, `grabbed the front where she was (${g.hero.state}, x ${Math.round(g.hero.x)})`);
  S.setPad(g, 1, 0); run(g, 0.5);
  assert.ok(g.hero.x > 540 && g.hero.state === 'climb', 'shimmied right');
  assert.ok(Math.abs(g.hero.wall.x - g.hero.x) < 1, 'the hold moved with her (the pose is drawn from it)');
  S.setPad(g, 0, -1); run(g, 4);
  assert.ok(g.hero.state === 'ground' && Math.abs(g.hero.y - (-300 - S.P.halfH)) < 1 && g.hero.x > 520 && g.hero.x < 600, `pulled up onto the roof right there (${g.hero.state}, x ${Math.round(g.hero.x)})`);
  const z = S.createGame(lv());
  put(z, { x: 150, y: -122, state: 'ground' });
  assert.ok(S.shootAt(z, 480, -200), 'hooked the front');
  run(z, 0.8);
  assert.ok(z.hero.state === 'climb' && Math.abs(z.hero.x - 480) < 2, `pulled to the spot and holding on (${z.hero.state}, x ${Math.round(z.hero.x)})`);
}
console.log('climbing fronts: passed');
// Scenery blocks (deco) don't stop her: she walks under the water tank.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }], blocks: [{ x: 300, y: -190, w: 90, h: 40 }, { x: 307, y: -150, w: 6, h: 50, deco: true }] }));
  put(g, { x: 200, y: -122, state: 'ground' });
  S.setPad(g, 1, 0); run(g, 1.6);
  assert.ok(g.hero.x > 420, `walked under the tank and out the far side (x ${Math.round(g.hero.x)})`);
}
console.log('scenery: passed');
// Shimmying to the edge of a building's front, she stops there and holds on.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 400, w: 220, top: -300, kind: 'brick' }] }));
  put(g, { x: 500, y: -150, state: 'air' });
  S.setPad(g, 0, -1); run(g, 0.05); S.setPad(g, 1, 0); run(g, 2);
  assert.ok(g.hero.state === 'climb' && Math.abs(g.hero.x - (620 - S.P.halfW)) < 1, `held on at the edge (${g.hero.state}, x ${Math.round(g.hero.x)})`);
}
console.log('shimmy edge: passed');
// Down low: ▼ crouches, ◀ ▶ crawls under a slab she can't walk under, she
// stops at a roof's edge, and stands only where there's room.
{
  const slab = { x: 150, y: -170, w: 100, h: 44 };   // underside 26 above the roof
  const g = S.createGame(level({ platforms: [{ x: -100, w: 500, top: -100, kind: 'block' }], blocks: [slab] }));
  put(g, { x: 60, y: -122, state: 'ground' });
  S.setPad(g, 1, 0); run(g, 1.5);
  assert.ok(g.hero.x < 150, `standing, the slab stops her (x ${Math.round(g.hero.x)})`);
  S.setPad(g, 0, 1); run(g, 0.1);
  assert.ok(g.hero.crouch, 'down low');
  S.setPad(g, 1, 0); run(g, 3.5);
  assert.ok(g.hero.x > 260 && g.hero.crouch, `crawled under (x ${Math.round(g.hero.x)})`);
  run(g, 4);
  assert.ok(g.hero.state === 'ground' && g.hero.x <= 400, `stopped at the edge (${g.hero.state}, x ${Math.round(g.hero.x)})`);
  S.setPad(g, 0, 0); run(g, 0.1);
  assert.ok(!g.hero.crouch, 'let go of the pad: stood up');
  const u = S.createGame(level({ platforms: [{ x: -100, w: 500, top: -100, kind: 'block' }], blocks: [slab] }));
  put(u, { x: 200, y: -122, state: 'ground' }); u.hero.crouch = true;
  S.setPad(u, 0, 0); run(u, 0.2);
  assert.ok(u.hero.crouch, 'under the slab she stays down');
}
console.log('crawl: passed');
// Double-tap ▼ on a roof: she lowers herself onto the building's front there, then ▼ climbs down.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -300, kind: 'block' }] }));
  put(g, { x: 60, y: -322, state: 'ground' });
  S.setPad(g, 0, 1); run(g, 0.05); S.setPad(g, 0, 0); run(g, 0.05); S.setPad(g, 0, 1); run(g, 0.6);
  assert.ok(g.hero.state === 'climb' && g.hero.wall?.facade && Math.abs(g.hero.x - 60) < 2, `on the front where she was (${g.hero.state}, x ${Math.round(g.hero.x)})`);
  const y0 = g.hero.y; run(g, 0.5);
  assert.ok(g.hero.y > y0 + 20, 'climbing down');
  const one = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -300, kind: 'block' }] }));
  put(one, { x: 60, y: -322, state: 'ground' });
  S.setPad(one, 0, 1); run(one, 0.6);
  assert.ok(one.hero.state === 'ground' && one.hero.crouch, 'one press just gets her down low');
}
console.log('climb down: passed');
// Heat: swimming uses it up; empty, it eats her health (numb at zero: back to the last roof); a roof warms her.
// Health comes back only at full heat while she's calm, and slowly.
{
  const g = S.createGame(level());
  put(g, { x: 400, y: 12, state: 'swim' });
  run(g, 2);
  assert.ok(g.hero.state === 'swim' && Math.abs(g.hero.heat - (1 - 2 / S.P.coldTime)) < 0.05, `heat drains in the water (${g.hero.heat.toFixed(2)})`);
  run(g, S.P.coldTime - 2 + S.P.numbTime * 0.5);
  assert.ok(g.hero.state === 'swim' && g.hero.heat === 0 && Math.abs(g.hero.health - 0.5) < 0.06 && g.hero.freezing, `empty heat eats health (${g.hero.health.toFixed(2)})`);
  run(g, S.P.numbTime * 0.5 + 0.2);
  assert.ok(g.events.includes('numb') && g.hero.state === 'ground' && g.hero.heat === 1 && g.hero.health === 1, 'numb: back on the roof, warm and whole');
  put(g, { heat: 0.2 }); run(g, 1.5);
  assert.ok(g.hero.heat > 0.65, `warming up on the roof (${g.hero.heat.toFixed(2)})`);
  put(g, { heat: 1, health: 0.5, vx: 0 }); run(g, 9);
  assert.ok(Math.abs(g.hero.health - (0.5 + 9 / S.P.healTime)) < 0.02, `heals slowly standing still (${g.hero.health.toFixed(3)})`);
  put(g, { heat: 0.9, health: 0.5 }); run(g, 0.1);
  assert.ok(g.hero.health === 0.5, 'no healing below full heat');
  put(g, { heat: 1, health: 0.5, x: -90, y: -122, state: 'ground' }); S.setPad(g, 1, 0); run(g, 0.25); const h0 = g.hero.health; run(g, 0.35);
  assert.ok(g.hero.health === h0, 'no healing while running');
  S.setWalk(g, true); run(g, 0.6); const vw = g.hero.vx; S.setPad(g, 0, 0); S.setWalk(g, false);
  assert.ok(g.hero.health > h0 && Math.abs(vw - S.P.walk * S.P.walkSlow) < 5, `walking heals, at half speed (${vw.toFixed(0)})`);
}
console.log('heat: passed');
// Drones: a noise brings one over (suspicious); the edge of the light only
// glimpses; hooking one knocks its light out, then it searches.
{
  const drone = { x0: 600, x1: 900, y: -420 };
  const g = S.createGame(level({ platforms: [{ x: -100, w: 1300, top: -100, kind: 'block' }], drones: [drone] }));
  put(g, { x: 420, y: -250, state: 'air', vy: 900 });
  run(g, 0.4);
  const d = g.drones[0];
  assert.ok(g.noises.length && d.mood === 'suspect' && Math.abs(d.tx - 420) < 40, `a hard landing is heard (${d.mood})`);
  run(g, 1);
  assert.ok(d.x < 560, `it comes to look (x ${Math.round(d.x)})`);
  const q = S.createGame(level({ platforms: [{ x: -100, w: 1300, top: -100, kind: 'block' }], drones: [drone] }));
  put(q, { x: 100, y: -122, state: 'ground' });
  run(q, 0.5); q.drones[0].x = 420; q.drones[0].aim = 0;
  put(q, { x: 380, y: -122, state: 'ground' }); q.drones[0].phase = Math.PI / 2;   // she's out at the edge
  q.drones[0].aim = Math.atan2(380 - 420, -122 - (-400)) + S.DRONE.coneHalf * 0.85;
  S.inBeam(q, q.drones[0], 380, -122);
  assert.ok(q.drones[0].edgeHit, 'at the edge of the light');
  const z = S.createGame(level({ platforms: [{ x: -100, w: 1300, top: -100, kind: 'block' }], drones: [{ x0: 300, x1: 301, y: -400 }] }));
  put(z, { x: 300, y: -122, state: 'ground' });
  assert.ok(S.shootAt(z, 300, -400), 'hooked the drone');
  run(z, 0.2);
  assert.ok(z.drones[0].stun > 0 && !S.inBeam(z, z.drones[0], 300, -122), 'stunned: no light');
  run(z, 2.6);
  assert.ok(z.drones[0].mood !== 'stun' && z.drones[0].stun <= 0, `back on, ${z.drones[0].mood}`);
}
console.log('drone moods: passed');
// Hidden: under cover with a drone about, she counts as hidden.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }], blocks: [{ x: 200, y: -170, w: 200, h: 44 }],
    cover: [{ x: 200, y: -170, w: 200, h: 44 }], drones: [{ x0: 300, x1: 301, y: -420 }] }));
  put(g, { x: 300, y: -122, state: 'ground', crouch: true }); S.setPad(g, 0, 1);
  run(g, 0.1);
  assert.ok(g.hero.hidden && !g.hero.lit, 'hidden under the awning');
}
console.log('hidden: passed');
// Seen long enough, a drone shoots (no instant catch): hits take a quarter
// of her health; empty, she's back on the last roof. Cover stops the shots.
{
  const lv = (extra) => level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }], drones: [{ x0: 300, x1: 301, y: -380 }], ...extra });
  const g = S.createGame(lv()); g.rng = () => 0.5;
  put(g, { x: 300, y: -122, state: 'ground' });
  g.hero.checkpoint = { x: 40, y: -122 };
  run(g, 1.9);
  assert.ok(g.hero.state !== 'caught' && g.events.includes('shot'), 'shooting, not catching');
  run(g, 2.5);
  assert.ok(g.events.includes('hit'), 'hit');
  run(g, 1.4);   // (she heals a hair between hits, at full heat: a fifth hit)
  assert.ok(g.events.includes('down') && Math.abs(g.hero.x - 40) < 30, `out of health: back on the last roof (x ${Math.round(g.hero.x)})`);
  const c = S.createGame(lv({ blocks: [{ x: 250, y: -170, w: 100, h: 44 }], cover: [{ x: 250, y: -170, w: 100, h: 44 }] }));
  put(c, { x: 300, y: -122, state: 'ground', crouch: true }); S.setPad(c, 0, 1);
  c.hero.spotted = 1; c.drones[0].lock = 0.6; c.drones[0].cool = 0;
  run(c, 0.6);
  assert.ok(!c.events.includes('hit'), 'under cover the shots stop on the awning');
}
console.log('drones shoot: passed');
// Detection is per drone too: a sharper drone (spot 0.6 s) locks on twice as fast.
{
  const mk = (extra) => { const g = S.createGame(level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }], drones: [{ x0: 300, x1: 301, y: -380, ...extra }] })); put(g, { x: 300, y: -122, state: 'ground' }); return g; };
  const a = mk({}), b = mk({ spot: 0.6 });
  run(a, 0.4); run(b, 0.4);
  assert.ok(b.hero.spotted > a.hero.spotted * 1.7, `sharper drone fills faster (${a.hero.spotted.toFixed(2)} vs ${b.hero.spotted.toFixed(2)})`);
}
console.log('detection per drone: passed');
// Climbing a building's front, she can be shot (shots fly in front of
// buildings); and when she's sent back, the drones calm down.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 200, top: -100, kind: 'block' }, { x: 200, w: 300, top: -400, kind: 'brick' }], drones: [{ x0: 350, x1: 351, y: -620 }] }));
  put(g, { x: 350, y: -200, state: 'air' });
  S.setPad(g, 0, -1); run(g, 0.05); S.setPad(g, 0, 0);
  assert.equal(g.hero.state, 'climb');
  g.rng = () => 0.5;   // no wobble: this tests reach, not aim
  g.hero.spotted = 1; g.drones[0].lock = 0.6; g.drones[0].cool = 0;
  let hit = false; for (let i = 0; i < 120 && !hit; i++) { S.step(g, DT); hit = g.events.includes('hit'); g.hero.spotted = 1; g.drones[0].lock = 0.6; }
  assert.ok(hit, 'shot while climbing the front');
  S.respawn(g);
  assert.ok(g.drones.every((d) => d.mood === 'patrol' && !(d.lock > 0) && !(d.search > 0)), 'calm after she is sent back');
}
console.log('shot climbing, calm on respawn: passed');
// Running + ▼: a slide (fast, low, loud) that carries her under a low slab
// and ends prone. ▼ as she lands: a roll (silent, keeps her speed).
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 1200, top: -100, kind: 'block' }], blocks: [{ x: 230, y: -170, w: 80, h: 44 }] }));
  put(g, { x: 0, y: -122, state: 'ground' });
  S.setPad(g, 1, 0); run(g, 0.8);
  S.setPad(g, 1, 1); run(g, 0.02);
  assert.ok(g.hero.slide && g.hero.crouch && Math.abs(g.hero.vx) >= S.P.slideSpeed - 20 && g.noises.length, 'sliding, loud');
  S.setPad(g, 0, 1); run(g, 1.2);
  assert.ok(g.hero.x > 280 && !g.hero.slide && g.hero.crouch, `slid under the slab and ended down low (x ${Math.round(g.hero.x)})`);
  const r = S.createGame(level({ platforms: [{ x: -100, w: 1200, top: -100, kind: 'block' }] }));
  put(r, { x: 100, y: -300, state: 'air', vx: 250, vy: 800 });
  S.setPad(r, 0, 1); run(r, 0.4);
  assert.ok(r.events.includes('roll') && !r.events.includes('land') && r.noises.length === 0, 'rolled out of the landing, silently');
  assert.ok(Math.abs(r.hero.vx) > 200, `kept her speed (${Math.round(r.hero.vx)})`);
  const c = S.createGame(level({ platforms: [{ x: -100, w: 1200, top: -300, kind: 'block' }] }));
  put(c, { x: 0, y: -322, state: 'ground' });
  S.setPad(c, 1, 0); run(c, 0.8);
  S.setPad(c, 1, 1); run(c, 0.03); S.setPad(c, 1, 0); run(c, 0.03); S.setPad(c, 1, 1); run(c, 0.3);
  assert.ok(c.hero.state !== 'climb' && c.hero.state !== 'mantle', `running double ▼ doesn't climb down (${c.hero.state})`);
}
console.log('slide and roll: passed');
// One hook (the first): after a swing she can't hook again until she touches something.
{
  const lv = level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 900, w: 300, top: -100, kind: 'block' }], blocks: [{ x: 400, y: -500, w: 10, h: 600, post: true }, { x: 700, y: -500, w: 10, h: 600, post: true }] });
  const was = S.P.oneHook; S.P.oneHook = true;
  try {
    const g = S.createGame(lv);
    put(g, { x: 380, y: -300, state: 'air', vx: 300, vy: 0 });
    assert.ok(S.shootAt(g, 405, -500), 'first hook bites');
    run(g, 0.3); S.hookUp(g); run(g, 0.05);
    assert.ok(g.hero.spent && !S.shootAt(g, 705, -500), 'spent: no second hook in the air');
    put(g, { x: 50, y: -122, state: 'ground' }); run(g, 0.05);
    assert.ok(!g.hero.spent, 'touching a roof readies it again');
  } finally { S.P.oneHook = was; }
}
console.log('one hook: passed');
// Ledge catch: a jump that comes up short catches the roof edge and pulls up.
// Falling too far onto something solid sends her back; into water is safe.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 300, w: 300, top: -120, kind: 'block' }] }));
  put(g, { x: 290, y: -125, state: 'air', vx: 120, vy: 80 });
  run(g, 0.8);
  assert.ok(g.hero.state === 'ground' && Math.abs(g.hero.y - (-120 - S.P.halfH)) < 1, `caught the edge and pulled up (${g.hero.state}, y ${Math.round(g.hero.y)})`);
  const f = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 300, w: 300, top: -100, kind: 'block' }] }));
  f.hero.checkpoint = { x: 40, y: -122 };
  put(f, { x: 450, y: -600, state: 'air', vx: 0, vy: 0 }); f.hero.peakY = -600;
  run(f, 1.5);
  assert.ok(f.events.includes('fall') && Math.abs(f.hero.x - 40) < 1, 'a deadly fall: back to the last roof');
  const w = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }] }));
  put(w, { x: 600, y: -600, state: 'air', vx: 0, vy: 0 }); w.hero.peakY = -600;
  run(w, 1.5);
  assert.ok(!w.events.includes('fall') && w.hero.state === 'swim', 'into the water from high up: safe');
}
console.log('ledge catch, deadly falls: passed');
// Double ▼ on the road or a car does nothing (no climbing down through the ground).
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 900, top: 14, bottom: 40, kind: 'road' }, { x: 300, w: 120, top: -24, bottom: 14, kind: 'car' }] }));
  put(g, { x: 100, y: 14 - S.P.halfH, state: 'ground' });
  S.setPad(g, 0, 1); run(g, 0.05); S.setPad(g, 0, 0); run(g, 0.05); S.setPad(g, 0, 1); run(g, 0.6);
  assert.ok(g.hero.state === 'ground' && g.hero.y <= 14 - S.P.halfH + 1, `stays on the road (${g.hero.state}, y ${Math.round(g.hero.y)})`);
  put(g, { x: 360, y: -24 - S.P.halfH, state: 'ground' }); S.setPad(g, 0, 0); run(g, 0.1);
  S.setPad(g, 0, 1); run(g, 0.05); S.setPad(g, 0, 0); run(g, 0.05); S.setPad(g, 0, 1); run(g, 0.6);
  assert.ok(g.hero.state === 'ground', `stays on the car (${g.hero.state})`);
}
console.log('no climbing down through the ground: passed');
// Collectibles: touch one and it's found; found stays found after being sent back.
{
  const g = S.createGame(level({ collectibles: [{ x: 100, y: -122, id: 'a' }] }));
  put(g, { x: 40, y: -122, state: 'ground' }); S.setPad(g, 1, 0); run(g, 0.6);
  assert.ok(g.finds[0].got && g.events.includes('found'), 'found it');
  S.respawn(g); assert.ok(g.finds[0].got, 'still found after being sent back');
}
console.log('collectibles: passed');
// Sound rules: wading at speed splashes (crawling doesn't); an alarm car wails when stood on.
// The hook won't fire before a level's hookFrom; ladders can't be hooked; fronts can be turned off.
{
  const lv = (extra) => level({ platforms: [{ x: -100, w: 1500, top: 14, bottom: 40, kind: 'road' }, { x: 600, w: 120, top: -24, bottom: 14, kind: 'car', alarm: true }], ...extra });
  const g = S.createGame(lv());
  put(g, { x: 0, y: 14 - S.P.halfH, state: 'ground' }); S.setPad(g, 1, 0); run(g, 1.5);
  assert.ok(g.noises.length >= 1, 'wading splashes');
  const q = S.createGame(lv()); put(q, { x: 0, y: 14 - S.P.halfH, state: 'ground', crouch: true }); S.setPad(q, 1, 1); run(q, 1.5);
  assert.equal(q.noises.length, 0, 'crawling through it is quiet');
  const a = S.createGame(lv()); put(a, { x: 640, y: -24 - S.P.halfH, state: 'ground', vx: S.P.walk }); S.setPad(a, 1, 0); run(a, 0.2);   // (running across it: walking would be gentle enough)
  assert.ok(a.events.includes('alarm') && a.noises.some((n) => n.r > 500), 'the car alarm wails (run across it)');
  const h = S.createGame(lv({ hookFrom: 500, blocks: [{ x: 200, y: -300, w: 10, h: 400, post: true }, { x: 800, y: -300, w: 12, h: 400, post: true, noHook: true }] }));
  put(h, { x: 100, y: -8, state: 'ground' });
  assert.ok(!S.shootAt(h, 205, -300), 'no hook before hookFrom');
  put(h, { x: 700, y: -8, state: 'ground' });
  assert.ok(!S.shootAt(h, 806, -300), 'a ladder is climbed, not hooked');
  const f = S.createGame(level({ platforms: [{ x: -100, w: 300, top: -100, kind: 'block' }, { x: 400, w: 300, top: -300, kind: 'brick' }] }));
  const was = S.P.climbFronts; S.P.climbFronts = false;
  try { put(f, { x: 520, y: -150, state: 'air' }); S.setPad(f, 0, -1); run(f, 0.05); assert.notEqual(f.hero.state, 'climb', 'fronts off: no climbing the building'); }
  finally { S.P.climbFronts = was; }
}
console.log('sound rules, hook limits, ladders only: passed');
// The friend: found, he follows on foot; ▲ beside him at the boost spot sends her up.
{
  const g = S.createGame(level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }, { x: 800, w: 300, top: -240, kind: 'block' }],
    friend: { x: 200, y: -100 }, boost: { x: 760, dir: 1 }, ropeDown: { x: 820, top: -240, bottom: -100 } }));
  const was = S.P.climbFronts; S.P.climbFronts = false;   // (as in level 4: ladders only)
  put(g, { x: 150, y: -122, state: 'ground' }); S.setPad(g, 1, 0); run(g, 0.4);
  assert.equal(g.friend.state, 'following', 'found, he follows');
  for (let i = 0; i < 600 && g.hero.x < 770; i++) S.step(g, 1 / 120);
  S.setPad(g, 0, 0); run(g, 1.5);
  S.setPad(g, 0, -1); run(g, 0.05); S.setPad(g, 1, 0); run(g, 1.2); S.setPad(g, 0, 0); run(g, 3);
  S.P.climbFronts = was;
  assert.ok(g.hero.y < -240 && g.friend.y <= -239, `boosted up, and he climbed the rope after her (her y ${Math.round(g.hero.y)}, his ${Math.round(g.friend.y)})`);
}
console.log('friend: passed');
// Drones face the way they fly (or where their beam points), and the hook
// catches the middle of the shell behind the lamp, not just the lamp.
{
  const g = S.createGame(level({ drones: [{ x0: 200, x1: 900, y: -400 }] }));
  run(g, 0.8);
  const d = g.drones[0];
  assert.equal(d.face, 1, `flying right, faces right (${d.face})`);
  const b = S.droneBody(d);
  assert.ok(b.x < d.x, 'its body trails behind (left of) the lamp');
  const hit = S.pickAt(g, b.x, b.y);
  assert.ok(hit && hit.drone === d, 'a touch on the middle of the shell hooks it');
  d.dir = -1; run(g, 0.8);
  assert.equal(d.face, -1, `turned back, faces left (${d.face})`);
  assert.ok(S.droneBody(d).x > d.x, 'body now trails to the right');
}
console.log('drone facing: passed');
// Dying puts the world back: the drones where they started (asleep ones asleep), a wailing car alarm
// silent and armed again. Heat comes back on a roof even with a drone's light on her.
{
  const lv = level({ platforms: [{ x: -100, w: 1500, top: 14, bottom: 40, kind: 'road' }, { x: 600, w: 120, top: -24, bottom: 14, kind: 'car', alarm: true }],
    drones: [{ x0: 300, x1: 900, y: -300 }, { x0: 1200, x1: 1201, y: -300, asleep: true }] });
  const g = S.createGame(lv);
  put(g, { x: 640, y: -24 - S.P.halfH, state: 'ground', vx: S.P.walk }); S.setPad(g, 1, 0); run(g, 0.3); S.setPad(g, 0, 0);
  run(g, 1.5);
  const car = g.boxes.find((b) => b.plat && b.plat.alarm).plat;
  assert.ok(car.alarmT > 0, 'the alarm is going');
  g.drones[1].asleep = false; g.drones[1].x = 700;
  S.respawn(g);
  assert.equal(car.alarmT, 0, 'after dying: the alarm is armed and quiet');
  assert.equal(g.drones[0].x, 300); assert.equal(g.drones[0].mood, 'patrol');
  assert.ok(g.drones[1].asleep && g.drones[1].x === 1200, 'the sleeper asleep again, where it was');
  run(g, 2); assert.ok(g.drones.every((d) => d.search <= 0 && !(d.lock > 0)), 'nothing calls them back');
  const w = S.createGame(level({ platforms: [{ x: -100, w: 900, top: -100, kind: 'block' }] }));
  put(w, { x: 200, y: -100 - S.P.halfH, state: 'ground', heat: 0.3 });
  for (let i = 0; i < 60; i++) { w.hero.lit = true; S.step(w, DT); }
  assert.ok(w.hero.heat > 0.3, `heat comes back in a drone's light (${w.hero.heat.toFixed(2)})`);
}
console.log('death resets the world; heat under a light: passed');
// An angry drone (locked on) wakes sleepers near it; a far one sleeps on.
{
  const g = S.createGame(level({ drones: [{ x0: 300, x1: 301, y: -300 }, { x0: 700, x1: 701, y: -300, asleep: true }, { x0: 2500, x1: 2501, y: -300, asleep: true }] }));
  g.drones[0].lock = 2;
  S.step(g, DT);
  assert.ok(!g.drones[1].asleep && g.drones[1].search > 0, 'the near sleeper wakes and comes looking');
  assert.ok(g.drones[2].asleep, 'a far one sleeps on');
  const q = S.createGame(level({ drones: [{ x0: 300, x1: 900, y: -300 }, { x0: 700, x1: 701, y: -300, asleep: true }] }));
  S.step(q, DT); assert.ok(q.drones[1].asleep, 'a calm drone nearby wakes nobody');
}
console.log('angry drones wake sleepers: passed');
