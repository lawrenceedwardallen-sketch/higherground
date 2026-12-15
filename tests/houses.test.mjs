// House detection tests. Run: node tests/houses.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as Lab from '../next/src/lab.js';
import { findHouses } from '../next/src/houses.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
function flat() {
  const w = S.createWorld({ width: 160, height: 100, pond: false });
  w.cells.fill(S.EMPTY);
  for (let y = 80; y < 100; y += 1) for (let x = 0; x < 160; x += 1) S.setCell(w, x, y, S.PACKED);
  return w;
}
const p = (x, y) => ({ x, y });

test('a house built with the House tool counts, with room by size', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(60, 64), w, S.BRICK), S.BRICK);
  const houses = findHouses(w);
  assert.equal(houses.length, 1);
  assert.ok(houses[0].capacity >= 4, 'capacity ' + houses[0].capacity);
  assert.equal(houses[0].tier, 2, 'brick');
  assert.ok(houses[0].door);
});

test('a box of walls with no back wall is not a house', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('room', p(40, 78), p(60, 64), w, S.BRICK), S.BRICK);
  assert.equal(findHouses(w).length, 0);
  // Paint its back wall: now it is.
  Lab.build(w, Lab.shapeCells('box', p(40, 64), p(60, 78), w, Lab.BACKWALL), Lab.BACKWALL);
  assert.equal(findHouses(w).length, 1);
});

test('a hole in the wall (no back wall past it) or no door means no house', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(60, 64), w, S.BRICK), S.BRICK);
  Lab.erase(w, Lab.shapeCells('box', p(58, 70), p(60, 70), w)); // knock a hole through the far wall
  assert.equal(findHouses(w).length, 0, 'hole lets the outside in');
  const v = flat();
  Lab.build(v, Lab.shapeCells('house', p(40, 78), p(60, 64), v, S.BRICK), S.BRICK);
  for (let i = 0; i < v.cells.length; i += 1) if (v.cells[i] === S.DOOR) v.cells[i] = S.BRICK;
  assert.equal(findHouses(v).length, 0, 'no door');
});

test('a tiny closet is too small to live in', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(44, 72), w, S.BRICK), S.BRICK);
  assert.equal(findHouses(w).length, 0);
});

test('stone houses rank above brick, brick above clay', () => {
  const tiers = [S.CLAY, S.BRICK, S.BLOCK].map((m) => {
    const w = flat();
    Lab.build(w, Lab.shapeCells('house', p(40, 78), p(56, 66), w, m), m);
    return findHouses(w)[0].tier;
  });
  assert.deepEqual(tiers, [1, 2, 3]);
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
