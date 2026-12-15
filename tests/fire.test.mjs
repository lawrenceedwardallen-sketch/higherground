// Fire, adobe and brick tests (M4). Run: node tests/fire.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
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
function put(w, x, y, t) { w.cells[y * w.width + x] = t; S.wakeAround(w, x, y); }
function world() {
  const w = S.createWorld({ width: 96, height: 96, pond: false });
  w.cells.fill(S.EMPTY);
  for (let x = 0; x < w.width; x += 1) put(w, x, 95, S.STONE);
  return w;
}
function holdTorch(w, x, y, frames) { for (let i = 0; i < frames; i += 1) { S.torch(w, x, y); for (let k = 0; k < 3; k += 1) S.stepWorld(w); } }

test('clay left in the air dries to adobe', () => {
  const w = world();
  for (let x = 20; x < 40; x += 1) put(w, x, 94, S.CLAY);
  steps(w, 180 * 90);
  assert.ok(count(w, [S.ADOBE]) > 15, 'adobe: ' + count(w, [S.ADOBE]));
});

test('adobe touching water softens back to clay', () => {
  const w = world();
  for (let x = 20; x < 40; x += 1) { put(w, x, 94, S.ADOBE); put(w, x, 93, S.WATER); }
  for (const y of [93, 94]) { put(w, 19, y, S.STONE); put(w, 40, y, S.STONE); }
  steps(w, 180 * 30);
  assert.ok(count(w, [S.CLAY]) > 15, 'clay again: ' + count(w, [S.CLAY]));
});

test('the torch fires clay into brick, and too long cracks it', () => {
  const w = world();
  for (let y = 85; y < 95; y += 1) for (let x = 40; x < 50; x += 1) put(w, x, y, S.CLAY);
  holdTorch(w, 45, 90, 40);
  assert.equal(at(w, 45, 90), S.BRICK, 'fired');
  holdTorch(w, 45, 90, 80);
  assert.equal(at(w, 45, 90), S.CRACKED, 'overfired');
});

test('brick holds water: no leaking, no soaking, no digging', () => {
  const w = world();
  for (let y = 80; y < 95; y += 1) for (let x = 30; x < 50; x += 1) put(w, x, y, S.BRICK);
  for (let y = 81; y < 95; y += 1) for (let x = 31; x < 49; x += 1) put(w, x, y, S.EMPTY);
  for (let y = 60; y < 80; y += 1) for (let x = 20; x < 60; x += 1) put(w, x, y, S.WATER);
  for (let y = 55; y < 96; y += 1) { put(w, 19, y, S.STONE); put(w, 60, y, S.STONE); }
  steps(w, 180 * 30);
  let inside = 0;
  for (let y = 81; y < 95; y += 1) for (let x = 31; x < 49; x += 1) if (at(w, x, y) === S.WATER) inside += 1;
  assert.equal(inside, 0, 'dry inside');
  const w2 = world();
  for (let y = 80; y < 95; y += 1) for (let x = 30; x < 50; x += 1) put(w2, x, y, S.BRICK);
  const r = S.dig(w2, 40, 88);
  assert.ok(r.stone && r.count === 0, 'the shovel can’t dig brick');
});

test('brick reaches farther than clay', () => {
  const w = world();
  for (let y = 60; y < 95; y += 1) put(w, 10, y, S.STONE);
  for (let x = 11; x < 11 + S.MAX_BRICK_SPAN; x += 1) put(w, x, 60, S.BRICK);
  steps(w, 300);
  assert.equal(at(w, 10 + S.MAX_BRICK_SPAN, 60), S.BRICK, 'a brick ledge 16 long holds');
});

test('the torch lights grass; fire spreads and burns out to ash', () => {
  const w = world();
  for (let x = 10; x < 80; x += 1) put(w, x, 94, S.GRASS);
  holdTorch(w, 12, 93, 15);
  steps(w, 2000);
  assert.ok(count(w, [S.GRASS]) < 40, 'grass burned: ' + count(w, [S.GRASS]) + ' left');
  assert.equal(count(w, [S.FIRE]), 0, 'fire burned out');
  assert.ok(count(w, [S.ASH]) > 20, 'ash left behind');
});

test('water puts fire out and boils to steam that fades', () => {
  const w = world();
  for (let x = 0; x < 40; x += 1) put(w, x, 94, S.GRASS);
  for (let x = 41; x < 96; x += 1) put(w, x, 94, S.GRASS);
  put(w, 40, 94, S.STONE); put(w, 40, 93, S.WATER);
  holdTorch(w, 20, 93, 10);
  steps(w, 4000);
  assert.ok(count(w, [S.GRASS]) >= 55, 'fire did not jump the water: ' + count(w, [S.GRASS]));
  assert.equal(count(w, [S.STEAM]), 0, 'steam faded');
});

test('fire bakes clay next to it', () => {
  const w = world();
  for (let x = 10; x < 60; x += 1) put(w, x, 94, S.GRASS);
  for (let x = 30; x < 34; x += 1) put(w, x, 93, S.CLAY);
  holdTorch(w, 11, 93, 15);
  steps(w, 3000);
  assert.ok(count(w, [S.BRICK, S.ADOBE]) > 0 || count(w, [S.CLAY]) < 4, 'some clay baked');
});

test('a wall stops a wildfire: buried grass does not burn', () => {
  for (const wall of [S.LOOSE, S.BLOCK]) {
    const w = world();
    for (let x = 0; x < 96; x += 1) { put(w, x, 94, S.PACKED); put(w, x, 93, S.GRASS); }
    // A wall 2 wide sitting on the grass at x 50-51.
    for (let y = 85; y < 93; y += 1) { put(w, 50, y, wall); put(w, 51, y, wall); }
    holdTorch(w, 20, 92, 10);
    steps(w, 180 * 6);
    let right = 0;
    for (let x = 52; x < 96; x += 1) if (at(w, x, 93) === S.GRASS) right += 1;
    assert.equal(right, 44, 'grass past the wall: ' + right + ' of 44');
    assert.ok(at(w, 30, 93) !== S.GRASS, 'near side burned');
  }
});

test('fire burns villagers and wolves', () => {
  const w = world();
  for (let x = 0; x < 96; x += 1) { put(w, x, 94, S.PACKED); put(w, x, 93, S.GRASS); }
  const v = V.createVillager(w, 40, () => 0.5);
  w.villagers = [v];
  w.cells[93 * w.width + 41] = S.FIRE; w.heat[93 * w.width + 41] = 100;
  V.stepVillagers(w);
  assert.equal(w.villagers.length, 0, 'villager lost to fire');
  assert.equal(w.lost, 1);
  const raid = R.createRaid(1, 4, 0.1);
  w.wolves = [{ x: 70, y: 92, fx: 70, dir: -1, home: 90, state: 'hunt', t: 0, phase: 0, fallen: 0 }];
  raid.phase = 'raid'; raid.spawned = 1;
  w.cells[93 * w.width + 70] = S.FIRE; w.heat[93 * w.width + 70] = 100;
  R.stepRaid(w, raid);
  assert.equal(w.wolves.length, 0, 'wolf burned');
  assert.equal(w.puffs.length, 1, 'smoke puff');
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
