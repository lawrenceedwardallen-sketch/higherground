// Raid tests. Run: node tests/raid.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as V from '../next/src/villagers.js';
import * as R from '../next/src/raid.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const rng = () => 0.3;
function flat() {
  const w = S.createWorld({ width: 160, height: 60, pond: false });
  w.cells.fill(S.EMPTY);
  for (let x = 0; x < w.width; x += 1) for (let y = 50; y < 60; y += 1) w.cells[y * w.width + x] = S.STONE;
  return w;
}
const set = (w, x, y, t) => { w.cells[y * w.width + x] = t; };
function run(w, wolves) {
  w.villagers = [V.createVillager(w, 80, rng)];
  w.angels = []; w.lost = 0;
  const raid = R.createRaid(wolves, 1);
  R.startRaid(w, raid);
  let result = null;
  for (let i = 0; i < 60 * 60 && !result; i += 1) { V.stepVillagers(w, rng); result = R.stepRaid(w, raid); }
  return result;
}

test('on open ground, wolves catch the villager', () => {
  const r = run(flat(), 2);
  assert.ok(r, 'raid ended');
  assert.equal(r.saved, 0);
});

test('deep pits on both sides keep the village safe', () => {
  const w = flat();
  for (const x0 of [60, 96]) for (let x = x0; x < x0 + 4; x += 1) for (let y = 50; y < 58; y += 1) set(w, x, y, S.EMPTY);
  const r = run(w, 4);
  assert.equal(r.saved, 1);
  assert.equal(r.turnedAway, 4);
});

test('walls taller than a step keep them out', () => {
  const w = flat();
  for (const x of [70, 90]) for (let y = 46; y < 50; y += 1) set(w, x, y, S.CLAY);
  const r = run(w, 2);
  assert.equal(r.saved, 1);
});

test('a moat of water turns them back', () => {
  const w = flat();
  for (const x0 of [60, 96]) for (let x = x0; x < x0 + 4; x += 1) { set(w, x, 50, S.EMPTY); set(w, x, 51, S.EMPTY); set(w, x, 51, S.WATER); set(w, x, 50, S.WATER); }
  const r = run(w, 2);
  assert.equal(r.saved, 1);
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
