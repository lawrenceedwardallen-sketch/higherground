// Stone era tests (M7). Run: node tests/stone.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as Q from '../next/src/quake.js';
import * as V from '../next/src/villagers.js';

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures += 1; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const at = (w, x, y) => w.cells[y * w.width + x];
const count = (w, types) => { let n = 0; for (const c of w.cells) if (types.includes(c)) n += 1; return n; };
const steps = (w, n) => { for (let i = 0; i < n; i += 1) S.stepWorld(w); };
function put(w, x, y, t) { w.cells[y * w.width + x] = t; S.wakeAround(w, x, y); }
function world(width = 128, height = 96) {
  const w = S.createWorld({ width, height, pond: false });
  w.cells.fill(S.EMPTY);
  for (let x = 0; x < w.width; x += 1) put(w, x, height - 1, S.STONE);
  return w;
}
const fill = (w, x0, y0, x1, y1, t) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) put(w, x, y, t); };

test('the pickaxe cuts stone into the stone count; the shovel cannot', () => {
  const w = world();
  fill(w, 40, 80, 60, 95, S.STONE);
  const dug = S.dig(w, 50, 82);
  assert.equal(dug.count, 0);
  assert.ok(dug.stone, 'shovel reports stone');
  let n = 0;
  for (let i = 0; i < 20; i += 1) n += S.pick(w, 50, 82).count;
  assert.equal(n, 20);
  assert.equal(S.invCount(w, S.STONE), 20);
});

test('the pickaxe breaks brick into dirt and leaves soft ground alone', () => {
  const w = world();
  fill(w, 40, 90, 50, 95, S.BRICK);
  fill(w, 60, 90, 70, 95, S.PACKED);
  assert.equal(S.pick(w, 45, 92).count, 1);
  assert.equal(S.invCount(w, S.LOOSE), 1);
  assert.ok(S.pick(w, 65, 92).soft);
});

test('stone is laid as 4x2 blocks on a straight grid', () => {
  const w = world();
  w.inv[S.STONE] = 64;
  assert.equal(S.pour(w, 41, 92, S.STONE), 8);
  assert.equal(S.invCount(w, S.STONE), 56);
  // Blocks start on multiples of 4 across and 2 down.
  for (let x = 40; x < 44; x += 1) { assert.equal(at(w, x, 92), S.BLOCK); assert.equal(at(w, x, 93), S.BLOCK); }
  // The course above sits straight on top, so piers stand straight.
  S.pour(w, 42, 90, S.STONE);
  for (let x = 40; x < 44; x += 1) assert.equal(at(w, x, 90), S.BLOCK, 'stacked at ' + x);
  assert.equal(at(w, 44, 90), S.EMPTY);
  // Can't lay into a filled space.
  assert.equal(S.pour(w, 41, 92, S.STONE), 0);
  // Not enough stone, no block.
  w.inv[S.STONE] = 7;
  assert.equal(S.pour(w, 80, 92, S.STONE), 0);
});

test('a cut-stone bridge spans 48 cells between two piers', () => {
  const w = world();
  fill(w, 20, 70, 24, 95, S.BLOCK);
  fill(w, 72, 70, 76, 95, S.BLOCK);
  fill(w, 24, 70, 72, 72, S.BLOCK);
  steps(w, 400);
  assert.equal(count(w, [S.BLOCK]), 4 * 25 * 2 + 48 * 2, 'nothing fell');
  assert.equal(at(w, 48, 70), S.BLOCK);
});

test('an overhang past its reach breaks off and falls as one piece', () => {
  const w = world();
  fill(w, 20, 60, 24, 95, S.BLOCK);
  fill(w, 24, 60, 64, 62, S.BLOCK); // 40 cells out; reach is 24
  steps(w, 6);
  // The tip has dropped; the part within reach hasn't moved.
  assert.equal(at(w, 30, 60), S.BLOCK, 'root stays');
  assert.equal(at(w, 60, 60), S.EMPTY, 'tip left');
  // It falls as a piece: the broken-off part keeps its shape (two cells
  // thick, flat) while it drops.
  let rows = new Set();
  for (let y = 60; y < 95; y += 1) if (at(w, 60, y) === S.BLOCK) rows.add(y);
  assert.equal(rows.size, 2, 'tip still two thick: ' + [...rows]);
  const top = Math.min(...rows);
  for (let x = 50; x < 64; x += 1) assert.equal(at(w, x, top), S.BLOCK, 'flat at ' + x);
});

test('a long fall shatters stone into rubble, which shovels up as stone', () => {
  const w = world();
  fill(w, 40, 20, 60, 26, S.BLOCK);
  steps(w, 600);
  const rubble = count(w, [S.RUBBLE]);
  assert.ok(rubble > 10, 'rubble: ' + rubble);
  assert.ok(count(w, [S.BLOCK]) > 40, 'most survives');
  for (let x = 38; x < 64; x += 3) S.dig(w, x, 92);
  assert.ok(S.invCount(w, S.STONE) > 0, 'rubble carried as stone');
});

test('a short drop does not shatter', () => {
  const w = world();
  fill(w, 40, 85, 60, 88, S.BLOCK);
  steps(w, 200);
  assert.equal(count(w, [S.RUBBLE]), 0);
  assert.equal(count(w, [S.BLOCK]), 60);
});

test('undercut stone falls; a deep cave in bedrock holds', () => {
  const w = world();
  fill(w, 40, 70, 50, 80, S.STONE); // a boulder floating in the air
  steps(w, 200);
  assert.equal(at(w, 45, 70), S.EMPTY);
  assert.ok(at(w, 45, 94) === S.STONE || at(w, 45, 94) === S.RUBBLE);
  const b = world(200, 160);
  fill(b, 0, 60, 200, 159, S.STONE);
  fill(b, 60, 100, 120, 120, S.EMPTY); // a 60-wide hall; reach 40 each side
  steps(b, 300);
  assert.equal(at(b, 90, 99), S.STONE, 'roof holds');
});

test('an earthquake breaks overhangs that hold in calm', () => {
  const w = world();
  fill(w, 20, 70, 24, 95, S.BRICK);
  fill(w, 24, 70, 36, 72, S.BRICK); // 12 out, brick reach 16
  steps(w, 300);
  assert.equal(at(w, 35, 70), S.BRICK, 'holds in calm');
  w.shaking = true;
  S.quakeScan(w);
  steps(w, 60);
  assert.notEqual(at(w, 35, 70), S.BRICK, 'shaken off');
  assert.equal(at(w, 25, 70), S.BRICK, 'short part stays');
  // It snapped off cleanly: the part that stayed is still a straight ledge.
  for (let x = 24; x < 31; x += 1) assert.equal(at(w, x, 70), S.BRICK, 'straight at ' + x);
});

test('villagers cannot dig out through cut stone', () => {
  assert.ok(S.isHard(S.BLOCK) && S.isHard(S.STONE) && S.isHard(S.BRICK));
  assert.ok(!S.isHard(S.RUBBLE) && !S.isHard(S.CLAY));
});

function shake(w) {
  const q = Q.createQuake();
  Q.startQuake(w, q);
  while (q.phase === 'shake') { Q.stepQuake(w, q); steps(w, 3); }
  steps(w, 400);
}

test('a quake brings down a tall thin pier but not a wide one', () => {
  const w = world(160, 120);
  fill(w, 30, 79, 34, 119, S.BLOCK);   // 4 wide, 40 tall
  fill(w, 100, 79, 116, 119, S.BLOCK); // 16 wide, 40 tall
  steps(w, 200);
  assert.equal(at(w, 32, 79), S.BLOCK, 'thin pier stands in calm');
  shake(w);
  let thinTop = 119; while (thinTop > 0 && at(w, 32, thinTop - 1) === S.BLOCK) thinTop -= 1;
  assert.ok(thinTop > 95, 'thin pier came down; top now at ' + thinTop);
  assert.equal(at(w, 108, 79), S.BLOCK, 'wide pier still stands');
  assert.ok(count(w, [S.RUBBLE]) > 20, 'rubble: ' + count(w, [S.RUBBLE]));
});

test('a quake slumps a dirt pile flatter', () => {
  const w = world(160, 120);
  for (let y = 0; y < 30; y += 1) for (let x = 80 - y; x <= 80 + y; x += 1) put(w, x, 89 + y, S.LOOSE);
  steps(w, 300);
  let before = 119; while (at(w, 80, before - 1) === S.LOOSE) before -= 1;
  shake(w);
  let after = 119; while (at(w, 80, after - 1) === S.LOOSE) after -= 1;
  assert.ok(after - before >= 5, 'peak dropped from ' + before + ' to ' + after);
});

test('falling stone crushes a villager', () => {
  const w = world();
  fill(w, 0, 94, 128, 95, S.PACKED);
  const v = V.createVillager(w, 50, () => 0.5);
  w.villagers = [v];
  fill(w, 48, 70, 54, 74, S.BLOCK);
  for (let i = 0; i < 40 && w.villagers.length; i += 1) { steps(w, 3); V.stepVillagers(w); }
  assert.equal(w.villagers.length, 0, 'crushed');
  assert.equal(w.angels[0].cause, 'crushed');
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
