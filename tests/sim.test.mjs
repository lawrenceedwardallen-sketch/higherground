// Headless simulation tests. Run: node tests/sim.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}

const EARTH = [S.LOOSE, S.PACKED, S.GRASS, S.DAMP, S.CLAY, S.MUD];
const count = (w, types) => { let n = 0; for (const c of w.cells) if (types.includes(c)) n += 1; return n; };
const steps = (w, n) => { for (let i = 0; i < n; i += 1) S.stepWorld(w); };
const at = (w, x, y) => w.cells[y * w.width + x];
function put(w, x, y, type) { w.cells[y * w.width + x] = type; S.wakeAround(w, x, y); }
function emptyWorld() {
  const w = S.createWorld({ width: 96, height: 96, pond: false });
  w.cells.fill(S.EMPTY);
  for (let x = 0; x < w.width; x += 1) put(w, x, w.height - 1, S.STONE);
  return w;
}

test('dirt is conserved through dig, pour and settling', () => {
  const w = S.createWorld({ width: 200, height: 300, pond: false });
  const before = count(w, EARTH) + w.bucket;
  for (let i = 0; i < 40; i += 1) S.dig(w, 100, w.surfaceY + 4);
  assert.ok(w.bucket > 0, 'dig filled the bucket');
  for (let i = 0; i < 60; i += 1) S.pour(w, 60, w.surfaceY - 30);
  steps(w, 1500);
  assert.equal(count(w, EARTH) + w.bucket, before);
});

test('a settled world goes to sleep, and pouring wakes it', () => {
  const w = S.createWorld({ width: 200, height: 300, pond: false });
  steps(w, 400);
  assert.equal(S.countAwakeChunks(w), 0, 'all chunks asleep');
  w.bucket = 50;
  S.pour(w, 100, w.surfaceY - 30);
  assert.ok(S.countAwakeChunks(w) > 0, 'pouring woke chunks');
});

test('the pond keeps its water', () => {
  const w = S.createWorld({ width: 450, height: 650 });
  const start = count(w, [S.WATER]);
  assert.ok(start > 100, 'pond has water');
  steps(w, 3000);
  assert.equal(count(w, [S.WATER]), start);
  assert.equal(S.countAwakeChunks(w), 0, 'a still pond sleeps');
});

test('water turns dirt damp, then clay, then mud', () => {
  const w = emptyWorld();
  put(w, 48, 94, S.LOOSE);
  for (const x of [47, 49]) { put(w, x, 94, S.STONE); put(w, x, 93, S.STONE); }
  // Add water one cell at a time and step only until it soaks in.
  const feed = (n) => { for (let i = 0; i < n; i += 1) { put(w, 48, 93, S.WATER); let guard = 0; while (at(w, 48, 93) === S.WATER && guard < 500) { S.stepWorld(w); guard += 1; } } };
  feed(1); assert.equal(at(w, 48, 94), S.DAMP);
  feed(1); assert.equal(at(w, 48, 94), S.CLAY);
  feed(2); assert.equal(at(w, 48, 94), S.MUD);
});

test('water soaks into natural ground', () => {
  const w = S.createWorld({ width: 200, height: 300, pond: false });
  const x = 50;
  let y = 0; while (at(w, x, y) === S.EMPTY) y += 1;
  w.waterBucket = 200;
  for (let i = 0; i < 20; i += 1) { S.pourWater(w, x, y - 4); S.stepWorld(w); }
  steps(w, 300);
  assert.ok(count(w, [S.DAMP, S.CLAY, S.MUD]) > 20, 'ground got wet: ' + count(w, [S.DAMP, S.CLAY, S.MUD]));
});

test('mud dries back into clay', () => {
  const w = emptyWorld();
  for (let x = 0; x < w.width; x += 1) put(w, x, 94, S.MUD);
  steps(w, 4000);
  assert.ok(count(w, [S.CLAY]) > count(w, [S.MUD]), 'most mud has dried');
});

test('damp dirt falls when undercut', () => {
  const w = emptyWorld();
  put(w, 30, 40, S.DAMP);
  steps(w, 100);
  assert.equal(at(w, 30, 40), S.EMPTY);
  assert.equal(count(w, [S.DAMP, S.LOOSE]), 1);
});

test('clay overhangs stay up; loose clay falls', () => {
  const w = emptyWorld();
  for (let y = 70; y < 95; y += 1) put(w, 20, y, S.STONE);
  put(w, 21, 70, S.CLAY);
  put(w, 22, 70, S.CLAY);
  put(w, 60, 40, S.CLAY);
  steps(w, 100);
  assert.equal(at(w, 21, 70), S.CLAY, 'clay beside a wall holds');
  assert.equal(at(w, 22, 70), S.CLAY, 'clay beside clay holds');
  assert.equal(at(w, 60, 40), S.EMPTY, 'lone clay fell');
});

test('the goal counts clay as well as dirt', () => {
  const w = emptyWorld();
  w.goalY = 50;
  put(w, 10, 51, S.STONE); put(w, 11, 51, S.STONE);
  put(w, 10, 50, S.CLAY); put(w, 11, 50, S.CLAY);
  assert.ok(S.goalReached(w));
});

test('a full world steps fast enough', () => {
  const w = S.createWorld({ width: 450, height: 650 });
  w.bucket = 1200;
  const t = performance.now();
  for (let i = 0; i < 300; i += 1) { S.pour(w, 120 + (i % 60), w.surfaceY - 40); S.stepWorld(w); }
  const ms = (performance.now() - t) / 300;
  assert.ok(ms < 4, 'step took ' + ms.toFixed(2) + ' ms (budget 4 ms; 3 steps per frame)');
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
