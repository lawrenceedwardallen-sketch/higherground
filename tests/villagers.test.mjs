// Villager tests. Run: node tests/villagers.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as V from '../next/src/villagers.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const rng = () => 0.3;
function flat() {
  const w = S.createWorld({ width: 120, height: 60, pond: false });
  w.cells.fill(S.EMPTY);
  for (let x = 0; x < w.width; x += 1) for (let y = 50; y < 60; y += 1) w.cells[y * w.width + x] = S.STONE;
  return w;
}
const set = (w, x, y, t) => { w.cells[y * w.width + x] = t; };
function walk(w, v, ticks) { w.villagers = [v]; for (let i = 0; i < ticks; i += 1) V.stepVillagers(w, rng); }

test('walks along flat ground', () => {
  const w = flat();
  const v = V.createVillager(w, 20, rng); v.dir = 1;
  assert.equal(v.y, 49);
  walk(w, v, 200);
  assert.ok(v.x > 35, 'moved to ' + v.x);
  assert.equal(v.y, 49);
});

test('climbs a two-cell step but turns at a three-cell wall', () => {
  const w = flat();
  for (let y = 48; y < 50; y += 1) for (let x = 30; x < 120; x += 1) set(w, x, y, S.STONE);
  for (let y = 45; y < 48; y += 1) set(w, 60, y, S.STONE);
  const v = V.createVillager(w, 20, rng); v.dir = 1;
  walk(w, v, 400);
  assert.equal(v.y, 47, 'on top of the step');
  assert.ok(v.x < 60, 'never passed the wall');
});

test('steps down into a shallow hole', () => {
  const w = flat();
  for (let y = 50; y < 50 + V.CAUTION - 1; y += 1) for (let x = 30; x < 34; x += 1) set(w, x, y, S.EMPTY);
  const v = V.createVillager(w, 25, rng); v.dir = 1;
  walk(w, v, 120);
  assert.equal(v.y, 50 + V.CAUTION - 2, 'at the bottom of the hole');
});

test('turns back at water', () => {
  const w = flat();
  for (let x = 40; x < 60; x += 1) set(w, x, 49, S.WATER);
  const v = V.createVillager(w, 30, rng); v.dir = 1;
  walk(w, v, 400);
  assert.ok(v.x < 40, 'stayed out of the water');
});

test('climbs out when buried', () => {
  const w = flat();
  const v = V.createVillager(w, 20, rng);
  for (let y = 40; y < 50; y += 1) for (let x = 15; x < 26; x += 1) set(w, x, y, S.LOOSE);
  const dirt = () => w.cells.reduce((n, c) => n + (c === S.LOOSE), 0);
  const before = dirt();
  walk(w, v, 1500);
  assert.equal(w.villagers.length, 1, 'survived');
  for (let i = 0; i < V.BODY; i += 1) assert.equal(w.cells[(v.y - i) * w.width + v.x], S.EMPTY);
  assert.notEqual(v.state, 'dig', 'finished digging');
  assert.equal(dirt(), before, 'no dirt created or destroyed');
});

test('digs out from under a big sliding heap (no quicksand)', () => {
  const w = flat();
  const v = V.createVillager(w, 60, rng);
  for (let y = 25; y < 50; y += 1) for (let x = 60 - (y - 25); x <= 60 + (y - 25); x += 1) set(w, x, y, S.LOOSE);
  S.wakeAround(w, 60, 40, 3);
  w.villagers = [v];
  let t = 0;
  for (; t < 4000 && (v.state === 'dig' || t < 10); t += 1) { S.stepWorld(w); V.stepVillagers(w, rng); }
  assert.equal(w.villagers.length, 1, 'survived');
  assert.notEqual(v.state, 'dig', 'still digging after ' + t + ' ticks');
});

test('turns back at a cliff edge and at water below', () => {
  const w = flat();
  for (let y = 10; y < 50; y += 1) for (let x = 0; x < 20; x += 1) set(w, x, y, S.STONE);
  const v = V.createVillager(w, 10, rng); v.dir = 1;
  walk(w, v, 600);
  assert.equal(w.villagers.length, 1, 'did not walk off the cliff');
  assert.ok(v.x < 20);
  const w2 = flat();
  for (let y = 40; y < 50; y += 1) for (let x = 0; x < 20; x += 1) set(w2, x, y, S.STONE);
  for (let x = 20; x < 40; x += 1) set(w2, x, 49, S.WATER);
  const v2 = V.createVillager(w2, 10, rng); v2.dir = 1;
  walk(w2, v2, 600);
  assert.ok(v2.x < 20, 'did not step down into water');
});

test('a long fall makes an angel', () => {
  const w = flat();
  for (let y = 10; y < 50; y += 1) for (let x = 0; x < 20; x += 1) set(w, x, y, S.STONE);
  const v = V.createVillager(w, 10, rng); v.dir = 1;
  assert.equal(v.y, 9);
  // The ground gives way under them.
  w.villagers = [v];
  for (let y = 0; y < 50; y += 1) set(w, 10, y, S.EMPTY);
  v.pause = 999;
  walk(w, v, 200);
  assert.equal(w.villagers.length, 0);
  assert.equal(w.lost, 1);
  assert.equal(w.angels.length, 1);
  for (let i = 0; i < V.ANGEL_LIFE; i += 1) V.stepVillagers(w, rng);
  assert.equal(w.angels.length, 0, 'angel floated away');
});

test('a swimmer with no shore tires out', () => {
  const w = flat();
  for (let y = 30; y < 50; y += 1) for (let x = 0; x < w.width; x += 1) set(w, x, y, S.WATER);
  for (let y = 0; y < 50; y += 1) { set(w, 0, y, S.STONE); set(w, w.width - 1, y, S.STONE); }
  const v = V.createVillager(w, 40, rng);
  v.y = 29;
  w.villagers = [v]; w.angels = []; w.lost = 0;
  for (let i = 0; i < V.SWIM_LIMIT + 50; i += 1) V.stepVillagers(w, rng);
  assert.equal(w.lost, 1);
});

test('spawns standing on dry ground', () => {
  const w = S.createWorld({ width: 450, height: 650 });
  const list = V.spawnVillagers(w, 8);
  assert.equal(list.length, 8);
  for (const v of list) assert.ok(S.isSolid(w.cells[(v.y + 1) * w.width + v.x]), 'standing on ground');
});

test('a puddle on a brick floor is wading, not swimming: nobody drowns in it', () => {
  const w = flat();
  const v = V.createVillager(w, 50, rng);
  const floor = v.y + 1;
  for (let x = 30; x < 70; x += 1) { set(w, x, floor, S.BRICK); set(w, x, v.y, S.WATER); }
  walk(w, v, V.SWIM_LIMIT + 120);
  assert.equal(w.villagers.length, 1, 'still here after more than the swim limit');
  assert.equal(w.lost || 0, 0);
});

test('deep water over the head is not wading, even with the bottom right underfoot', () => {
  const w = flat();
  const v = V.createVillager(w, 50, rng);
  for (let x = 30; x < 70; x += 1) for (let y = v.y - 12; y <= v.y; y += 1) set(w, x, y, S.WATER);
  w.villagers = [v];
  V.stepVillagers(w, rng);
  assert.ok(!v.wading && v.state === 'swim', 'swimming, not wading');
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
