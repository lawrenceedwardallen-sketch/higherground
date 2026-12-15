// Homeworld tests. Run: node tests/home.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as Lab from '../next/src/lab.js';
import * as H from '../next/src/home.js';
import { findHouses } from '../next/src/houses.js';
import * as V from '../next/src/villagers.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
function flat(width = 200, height = 100) {
  const w = S.createWorld({ width, height, pond: false });
  w.cells.fill(S.EMPTY);
  for (let y = 80; y < height; y += 1) for (let x = 0; x < width; x += 1) S.setCell(w, x, y, S.PACKED);
  return w;
}
const p = (x, y) => ({ x, y });

test('runs encode and decode exactly', () => {
  const bytes = new Uint8Array([0, 0, 0, 7, 7, 11, 0, 255, 255, 255, 1]);
  assert.deepEqual(Array.from(H.decodeRuns(H.encodeRuns(bytes), bytes.length)), Array.from(bytes));
});

test('a home saves and restores its builds and back walls, and stays small', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(64, 62), w, S.BRICK), S.BRICK);
  const text = H.serializeHome(w, { stock: { [S.BRICK]: 5 }, props: [{ kind: 'bed', x: 50, y: 78 }] });
  assert.ok(text.length < 20000, 'save size ' + text.length);
  const fresh = flat();
  const got = H.restoreHome(fresh, text);
  assert.ok(got);
  assert.equal(got.stock[S.BRICK], 5);
  assert.equal(got.props.length, 1);
  assert.deepEqual(Array.from(fresh.cells), Array.from(w.cells));
  assert.deepEqual(Array.from(fresh.back), Array.from(w.back));
  assert.equal(findHouses(fresh).length, 1);
});

test('villagers fill houses up to capacity; the rest camp out', () => {
  const w = flat();
  Lab.build(w, Lab.shapeCells('house', p(40, 78), p(60, 66), w, S.BRICK), S.BRICK);
  const houses = findHouses(w);
  const cap = houses[0].capacity;
  const vs = H.settleVillagers(w, houses, cap + 3);
  assert.equal(vs.length, cap + 3);
  assert.equal(vs.filter((v) => v.house === 0).length, cap);
  assert.equal(vs.filter((v) => v.house === -1).length, 3);
  // Residents stand inside, on the floor, and stay inside.
  w.villagers = vs;
  for (let i = 0; i < 1500; i += 1) V.stepVillagers(w);
  for (const v of w.villagers.filter((v) => v.house === 0)) {
    assert.ok(v.x > houses[0].x0 && v.x < houses[0].x1, 'inside: ' + v.x);
    assert.ok(Math.abs(v.y - houses[0].floor) <= 1, 'on the floor: ' + v.y + ' vs ' + houses[0].floor);
  }
});

test('erasing ground refunds materials; building spends by stock key', () => {
  assert.equal(H.refundKey(S.PACKED), S.LOOSE);
  assert.equal(H.refundKey(S.STONE), S.BLOCK);
  assert.equal(H.refundKey(S.ADOBE), S.CLAY);
  assert.equal(H.refundKey(S.WATER), null);
  assert.equal(H.stockKey(S.DOOR), H.WOOD);
  assert.equal(H.stockKey(S.PLATFORM), H.WOOD);
  assert.equal(H.stockKey(S.BRICK), S.BRICK);
});

test('happier houses: better walls, room to spare, furniture and plants', () => {
  const base = { x0: 40, x1: 60, y0: 60, y1: 78, area: 200, residents: 4, tier: 1 };
  const clay = H.houseHappiness(base);
  const stone = H.houseHappiness({ ...base, tier: 3 });
  const crowded = H.houseHappiness({ ...base, area: 60 });
  const furnished = H.houseHappiness(base, [{ kind: 'bed', x: 45, y: 78 }, { kind: 'table', x: 50, y: 78 }, { kind: 'flower', x: 66, y: 79 }]);
  assert.ok(stone > clay && clay > crowded && furnished > clay, JSON.stringify({ clay, stone, crowded, furnished }));
  assert.ok(H.houseHappiness({ ...base, tier: 3 }, Array.from({ length: 12 }, (_, i) => ({ kind: i % 2 ? 'bed' : 'tree', x: i % 2 ? 50 : 70, y: 78 }))) <= 1);
});

test('deliveries grow with housed villagers and happiness', () => {
  assert.equal(H.delivery({ housed: 0 }), null);
  const small = H.delivery({ housed: 5, happiness: 0.2 });
  const big = H.delivery({ housed: 20, happiness: 0.8 });
  const sum = (d) => Object.values(d).reduce((a, b) => a + b, 0);
  assert.ok(sum(big) > sum(small) * 4, sum(small) + ' vs ' + sum(big));
  assert.ok(big[S.BRICK] > 0 && big[H.WOOD] > 0);
});

test('residents furnish their house and plant outside over time; props fall with their ground', () => {
  const w = flat();
  for (let x = 0; x < w.width; x += 1) S.setCell(w, x, 80, S.GRASS);
  Lab.build(w, Lab.shapeCells('house', p(80, 79), p(104, 64), w, S.BRICK), S.BRICK);
  const houses = findHouses(w);
  w.villagers = H.settleVillagers(w, houses, 4);
  const props = [];
  let r = 7;
  const rng = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < 200; i += 1) H.tendVillage(w, houses, props, rng);
  const inside = props.filter((q) => q.x >= houses[0].x0 && q.x <= houses[0].x1 && q.y >= houses[0].y0 && q.y <= houses[0].y1 + 1);
  const outside = props.filter((q) => !inside.includes(q));
  assert.ok(inside.some((q) => q.kind === 'bed'), 'a bed');
  assert.ok(inside.length >= 3 && inside.length <= 4, 'furniture ' + inside.length);
  assert.ok(outside.length >= 2 && outside.length <= 4, 'plants ' + outside.length);
  const before = H.houseHappiness(houses[0]);
  assert.ok(H.houseHappiness(houses[0], props) > before + 0.2, 'happier for it');
  // Dig out the ground under the plants: they go.
  for (const q of outside) for (let x = q.x - 1; x < q.x + 4; x += 1) S.setCell(w, x, q.y + 1, S.EMPTY);
  const kept = H.pruneProps(w, props);
  assert.equal(kept.length, inside.length);
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
