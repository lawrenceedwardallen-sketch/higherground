// Mortar and glass tests (M9). Run: node tests/mortar.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as Q from '../next/src/quake.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const at = (w, x, y) => w.cells[y * w.width + x];
const count = (w, types) => { let n = 0; for (const c of w.cells) if (types.includes(c)) n += 1; return n; };
const steps = (w, n) => { for (let i = 0; i < n; i += 1) S.stepWorld(w); };
function put(w, x, y, t) { w.cells[y * w.width + x] = t; S.wakeAround(w, x, y); }
const fill = (w, x0, y0, x1, y1, t) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) put(w, x, y, t); };
function world(width = 128, height = 96) {
  const w = S.createWorld({ width, height, pond: false });
  w.cells.fill(S.EMPTY);
  fill(w, 0, height - 2, width, height, S.STONE);
  return w;
}
function holdTorch(w, x, y, frames) { for (let i = 0; i < frames; i += 1) { S.torch(w, x, y); steps(w, 3); } }

test('the torch burns limestone to lime, which digs up as lime', () => {
  const w = world();
  fill(w, 40, 80, 60, 94, S.LIMESTONE);
  holdTorch(w, 50, 82, 60);
  assert.ok(count(w, [S.LIME]) > 3, 'lime: ' + count(w, [S.LIME]));
  S.dig(w, 50, 80);
  assert.ok(S.invCount(w, S.LIME) > 0);
  // Limestone itself picks as stone.
  assert.equal(S.pick(w, 42, 92).count, 1);
  assert.equal(S.invCount(w, S.STONE), 1);
});

test('lime and water make mortar paste, which sets into mortar', () => {
  const w = world();
  fill(w, 40, 90, 60, 94, S.BLOCK);
  fill(w, 45, 88, 55, 90, S.LIME);
  fill(w, 45, 86, 55, 88, S.WATER);
  steps(w, 60);
  assert.ok(count(w, [S.PASTE]) > 5, 'paste: ' + count(w, [S.PASTE]));
  steps(w, 180 * 20);
  assert.ok(count(w, [S.MORTAR]) > 5, 'set: ' + count(w, [S.MORTAR]));
  assert.equal(count(w, [S.PASTE]), 0);
});

test('setting mortar binds the stone around it: farther reach', () => {
  const w = world();
  fill(w, 20, 60, 24, 94, S.BLOCK);
  fill(w, 24, 60, 52, 62, S.BLOCK); // 28 out: past cut stone's 24
  put(w, 23, 59, S.PASTE);
  S.setMortar(w, 59 * w.width + 23);
  // Binding spreads 8 steps; bind the rest of the beam with more mortar.
  for (let x = 30; x < 52; x += 7) { put(w, x, 59, S.PASTE); S.setMortar(w, 59 * w.width + x); }
  steps(w, 300);
  assert.equal(at(w, 51, 60), S.BLOCK, 'bound beam holds 28 out');
  const u = world();
  fill(u, 20, 60, 24, 94, S.BLOCK);
  fill(u, 24, 60, 52, 62, S.BLOCK);
  steps(u, 300);
  assert.notEqual(at(u, 51, 60), S.BLOCK, 'unbound beam breaks');
});

test('a mortar-bound pier stands through a quake that fells a dry-laid one', () => {
  const w = world(160, 120);
  fill(w, 30, 79, 34, 118, S.BLOCK);
  fill(w, 100, 79, 104, 118, S.BLOCK);
  for (let y = 80; y < 118; y += 6) { put(w, 99, y, S.PASTE); S.setMortar(w, y * w.width + 99); }
  steps(w, 100);
  const q = Q.createQuake();
  Q.startQuake(w, q);
  while (q.phase === 'shake') { Q.stepQuake(w, q); steps(w, 3); }
  steps(w, 300);
  assert.equal(at(w, 102, 80), S.BLOCK, 'bound pier stands');
  assert.notEqual(at(w, 32, 80), S.BLOCK, 'dry-laid pier fell');
});

test('sand melts to glass only in a kiln', () => {
  const w = world();
  fill(w, 30, 88, 34, 94, S.SAND);
  holdTorch(w, 32, 90, 80);
  assert.equal(count(w, [S.GLASS]), 0, 'no kiln, no glass');
  // A brick kiln around sand.
  fill(w, 60, 84, 70, 94, S.BRICK);
  fill(w, 62, 86, 68, 92, S.SAND);
  holdTorch(w, 65, 89, 80);
  assert.ok(count(w, [S.GLASS]) > 3, 'glass: ' + count(w, [S.GLASS]));
});

test('lightning turns sand to glass', () => {
  const w = world();
  fill(w, 40, 88, 60, 94, S.SAND);
  S.lightning(w, 50, 88);
  assert.ok(count(w, [S.GLASS]) > 5);
});

test('glass is waterproof but breaks into sand when it falls', () => {
  const w = world();
  fill(w, 30, 80, 50, 81, S.GLASS);
  steps(w, 400);
  assert.ok(count(w, [S.SAND]) > 10, 'shattered: ' + count(w, [S.SAND]));
  const v = world();
  fill(v, 30, 90, 50, 94, S.GLASS);
  fill(v, 31, 91, 49, 94, S.EMPTY);
  fill(v, 30, 80, 50, 90, S.WATER);
  fill(v, 29, 78, 30, 94, S.STONE); fill(v, 50, 78, 51, 94, S.STONE);
  steps(v, 600);
  assert.equal(at(v, 40, 92), S.EMPTY, 'no water got in');
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
