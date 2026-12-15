// Build Lab tests. Run: node tests/lab.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as Lab from '../next/src/lab.js';
import * as V from '../next/src/villagers.js';
import * as R from '../next/src/raid.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const at = (w, x, y) => w.cells[y * w.width + x];
const count = (w, types) => { let n = 0; for (const c of w.cells) if (types.includes(c)) n += 1; return n; };
const steps = (w, n) => { for (let i = 0; i < n; i += 1) S.stepWorld(w); };
function flat() {
  const w = S.createWorld({ width: 160, height: 100, pond: false });
  w.cells.fill(S.EMPTY);
  for (let y = 80; y < 100; y += 1) for (let x = 0; x < 160; x += 1) S.setCell(w, x, y, S.PACKED);
  return w;
}
const p = (x, y) => ({ x, y });

test('a wall drag builds a line one unit thick; a tap builds one unit', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('wall', p(20, 79), p(40, 79), w), S.BRICK);
  assert.equal(count(w, [S.BRICK]), 22 * 2);
  const v = flat();
  Lab.build(v, Lab.shapeCells('wall', p(20.4, 78.6), p(20.4, 78.6), v), S.BRICK);
  assert.equal(count(v, [S.BRICK]), 4);
});

test('a diagonal wall is a connected staircase: short in clay, tall in stone', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('wall', p(20, 78), p(26, 72), w), S.CLAY);
  Lab.build(w, Lab.shapeCells('wall', p(60, 78), p(80, 58), w), S.BLOCK);
  steps(w, 300);
  assert.equal(at(w, 26, 72), S.CLAY, 'clay stair top still there');
  assert.equal(at(w, 80, 58), S.BLOCK, 'stone stair top still there');
});

test('a room has walls, roof, floor and a door, and it stands', () => {
  const w = flat();
  const cells = Lab.shapeCells('room', p(40, 79), p(60, 60), w);
  Lab.build(w, cells, S.BRICK);
  steps(w, 300);
  assert.equal(at(w, 50, 60), S.BRICK, 'roof');
  assert.equal(at(w, 61, 70), S.BRICK, 'far wall');
  assert.ok(count(w, [S.DOOR]) > 0, 'door');
  assert.equal(at(w, 40, 76), S.DOOR, 'door at the start side, at floor level');
  assert.equal(at(w, 50, 70), S.EMPTY, 'hollow inside');
});

test('villagers walk through doors; wolves do not', () => {
  const w = flat();
  for (let y = 70; y < 80; y += 1) { S.setCell(w, 80, y, S.DOOR); S.setCell(w, 81, y, S.DOOR); }
  const v = V.createVillager(w, 70, () => 0.5);
  v.dir = 1; v.fx = v.x;
  w.villagers = [v];
  let crossed = false;
  for (let i = 0; i < 1200 && !crossed; i += 1) { V.stepVillagers(w, () => 0.9); if (v.x > 82) crossed = true; }
  assert.ok(crossed, 'villager passed the door');
  const raid = R.createRaid(1, 4, 0.1);
  raid.phase = 'raid'; raid.spawned = 1;
  const wolf = { x: 70, y: 79, fx: 70, dir: 1, home: 2, state: 'hunt', t: 0, phase: 0, fallen: 0 };
  w.wolves = [wolf];
  w.villagers = [V.createVillager(w, 100, () => 0.5)];
  for (let i = 0; i < 600; i += 1) R.stepRaid(w, raid);
  assert.ok(wolf.x < 80, 'wolf stopped at the door: ' + wolf.x);
});

test('undo takes a build back; erase clears; undo restores the erase', () => {
  const w = flat();
  const rec = Lab.build(w, Lab.shapeCells('box', p(20, 70), p(30, 79), w), S.BLOCK);
  assert.ok(count(w, [S.BLOCK]) > 50);
  Lab.undo(w, rec);
  assert.equal(count(w, [S.BLOCK]), 0);
  const er = Lab.erase(w, Lab.shapeCells('box', p(20, 80), p(30, 85), w));
  assert.equal(at(w, 25, 82), S.EMPTY);
  Lab.undo(w, er);
  assert.equal(at(w, 25, 82), S.PACKED);
});

test('builds never overwrite: only empty space or water is filled', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('box', p(20, 70), p(30, 85), w), S.BRICK);
  assert.equal(at(w, 25, 82), S.PACKED, 'ground untouched');
  assert.equal(at(w, 25, 75), S.BRICK);
});

test('a house: walls, floor, door, a peaked roof, footings to the ground, and it stands', () => {
  const w = flat();
  // Drawn a little above the ground: footings fill the gap.
  const cells = Lab.shapeCells('house', p(40, 74), p(64, 60), w, S.BRICK);
  Lab.build(w, cells, S.BRICK);
  steps(w, 400);
  assert.equal(at(w, 41, 78), S.BRICK, 'footing under the wall');
  assert.ok(count(w, [S.DOOR]) >= 8, 'door');
  assert.equal(at(w, 52, 56), S.BRICK, 'roof peak above the ceiling');
  assert.equal(at(w, 52, 68), S.EMPTY, 'hollow inside');
  assert.ok(count(w, [S.BRICK]) > 150);
});

test('stairs climb from the low end to the high end, solid to the ground', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('stairs', p(20, 78), p(40, 62), w, S.BRICK), S.BRICK);
  steps(w, 200);
  assert.equal(at(w, 20, 79), S.BRICK, 'first step');
  assert.ok(at(w, 40, 62) === S.BRICK || at(w, 41, 62) === S.BRICK, 'top step');
  assert.equal(at(w, 38, 79), S.BRICK, 'solid underneath');
  // A villager can climb them: each step is one unit (2 cells) tall.
  const v = V.createVillager(w, 14, () => 0.5);
  v.dir = 1;
  w.villagers = [v];
  let top = v.y;
  for (let i = 0; i < 2000; i += 1) { V.stepVillagers(w, () => 0.95); top = Math.min(top, v.y); }
  assert.ok(top < 70, 'climbed to ' + top);
});

test('a bridge gets piers as often as its material needs', () => {
  const w = flat();
  const clay = Lab.shapeCells('bridge', p(20, 60), p(120, 60), w, S.CLAY);
  const stone = Lab.shapeCells('bridge', p(20, 60), p(120, 60), w, S.BLOCK);
  const piers = (cells) => new Set(cells.filter(([, y]) => y > 70).map(([x]) => x - (x % 2))).size;
  assert.ok(piers(clay) > piers(stone), 'clay needs more piers: ' + piers(clay) + ' vs ' + piers(stone));
  Lab.build(w, stone, S.BLOCK);
  steps(w, 400);
  assert.equal(at(w, 70, 60), S.BLOCK, 'stone bridge deck holds');
});

test('the torch fires a whole clay structure at once', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(64, 62), w, S.CLAY), S.CLAY);
  const clay = count(w, [S.CLAY]);
  const fired = Lab.fireAll(w, 41, 70);
  assert.ok(fired >= clay - 5, 'fired ' + fired + ' of ' + clay);
  assert.ok(count(w, [S.CLAY]) < 5);
});

test('platform stairs: villagers on the ground climb them or walk past them', () => {
  let climbed = 0; let passed = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const w = flat();
    Lab.build(w, Lab.shapeCells('stairs', p(40, 78), p(56, 64), w, S.PLATFORM), S.PLATFORM);
    steps(w, 200);
    assert.equal(at(w, 56, 64), S.PLATFORM, 'platform stairs stand');
    const v = V.createVillager(w, 30, () => 0.5);
    v.dir = 1; v.fx = v.x;
    w.villagers = [v];
    let r = seed * 9301;
    const rng = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    let top = v.y; let farthest = v.x;
    for (let i = 0; i < 900; i += 1) { V.stepVillagers(w, rng); top = Math.min(top, v.y); farthest = Math.max(farthest, v.x); if (v.pause) v.pause = 0; v.dir = 1; }
    if (top < 74) climbed += 1;
    if (farthest > 62 && top >= 78) passed += 1;
  }
  assert.ok(climbed > 0, 'some climbed');
  assert.ok(passed > 0, 'some walked past underneath');
});

test('a villager on a platform floor stands on it and can drop through', () => {
  const w = flat();
  for (let x = 30; x < 60; x += 1) for (let y = 74; y < 76; y += 1) S.setCell(w, x, y, S.PLATFORM);
  const v = V.createVillager(w, 45, () => 0.5);
  v.y = 73; v.fx = v.x;
  w.villagers = [v];
  for (let i = 0; i < 30; i += 1) V.stepVillagers(w, () => 0.5);
  assert.equal(v.y, 73, "standing on the platform");
  let dropped = false;
  for (let i = 0; i < 4000 && !dropped; i += 1) { V.stepVillagers(w, Math.random); if (v.y > 76) dropped = true; }
  assert.ok(dropped, 'dropped through at some point');
  assert.equal(w.villagers.length, 1, 'safely');
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
