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
  const carried = () => w.inv[S.LOOSE] + w.inv[S.CLAY];
  const before = count(w, EARTH) + carried();
  for (let i = 0; i < 40; i += 1) S.dig(w, 100, w.surfaceY + 4);
  assert.ok(carried() > 0, 'dig filled the inventory');
  for (let i = 0; i < 60; i += 1) S.pour(w, 60, w.surfaceY - 30, S.LOOSE);
  steps(w, 1500);
  assert.equal(count(w, EARTH) + carried(), before);
});

test('a settled world goes to sleep, and pouring wakes it', () => {
  const w = S.createWorld({ width: 200, height: 300, pond: false });
  steps(w, 400);
  assert.equal(S.countAwakeChunks(w), 0, 'all chunks asleep');
  w.inv[S.LOOSE] = 50;
  S.pour(w, 100, w.surfaceY - 30, S.LOOSE);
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

test('one water makes one clay, soaking through clay to the dirt below', () => {
  const w = emptyWorld();
  for (let y = 80; y < 95; y += 1) put(w, 48, y, S.LOOSE);
  for (let y = 80; y < 95; y += 1) for (const x of [47, 49]) put(w, x, y, S.STONE);
  for (const x of [47, 49]) put(w, x, 79, S.STONE);
  // Add water one cell at a time and step only until it soaks in.
  const feed = (n) => { for (let i = 0; i < n; i += 1) { put(w, 48, 79, S.WATER); let guard = 0; while (at(w, 48, 79) === S.WATER && guard < 500) { S.stepWorld(w); guard += 1; } } };
  feed(5);
  assert.equal(count(w, [S.CLAY]), 5, '5 water made 5 clay');
  assert.equal(at(w, 48, 80), S.CLAY);
  assert.equal(at(w, 48, 84), S.CLAY);
  assert.equal(at(w, 48, 85), S.LOOSE);
});

test('ground saturates: water stops soaking in past SOAK_DEPTH', () => {
  const w = emptyWorld();
  for (let y = 60; y < 95; y += 1) put(w, 48, y, S.LOOSE);
  for (let y = 55; y < 95; y += 1) for (const x of [47, 49]) put(w, x, y, S.STONE);
  w.inv[S.WATER] = 20;
  for (let i = 0; i < 20; i += 1) { put(w, 48, 56, S.WATER); steps(w, 40); }
  assert.equal(count(w, [S.CLAY]), S.SOAK_DEPTH + 1, 'only the top cells turned to clay');
  assert.ok(count(w, [S.WATER]) > 0, 'the rest pooled');
});

test('water on clay with no dirt left just sits', () => {
  const w = emptyWorld();
  put(w, 48, 94, S.CLAY);
  for (const x of [47, 49]) { put(w, x, 94, S.STONE); put(w, x, 93, S.STONE); }
  put(w, 48, 93, S.WATER);
  steps(w, 200);
  assert.equal(at(w, 48, 94), S.CLAY);
  assert.equal(at(w, 48, 93), S.WATER);
});

test('digging keeps dirt, clay and water apart, and you pour the one you pick', () => {
  const w = emptyWorld();
  for (let x = 30; x < 40; x += 1) put(w, x, 94, S.LOOSE);
  for (let x = 60; x < 70; x += 1) put(w, x, 94, S.CLAY);
  for (let x = 80; x < 90; x += 1) put(w, x, 94, S.WATER);
  S.dig(w, 35, 94); S.dig(w, 65, 94); S.dig(w, 85, 94);
  const clay = S.invCount(w, S.CLAY);
  assert.ok(S.invCount(w, S.LOOSE) > 0 && clay > 0 && S.invCount(w, S.WATER) > 0);
  const before = count(w, [S.CLAY]);
  for (let i = 0; i < 20 && S.invCount(w, S.CLAY) > 0; i += 1) S.pour(w, 20, 50, S.CLAY);
  assert.equal(count(w, [S.CLAY]) - before, clay, 'poured all the clay as clay');
  assert.ok(S.invCount(w, S.LOOSE) > 0, 'dirt untouched');
});

test('each material has its own carry limit', () => {
  const w = emptyWorld();
  w.inv[S.LOOSE] = S.CAPACITY;
  for (let x = 30; x < 40; x += 1) { put(w, x, 94, S.LOOSE); put(w, x, 93, S.CLAY); }
  const r = S.dig(w, 35, 94);
  assert.ok(r.full, 'dirt is full');
  assert.equal(S.invCount(w, S.LOOSE), S.CAPACITY);
  assert.ok(S.invCount(w, S.CLAY) > 0, 'clay still collected');
});

test('water soaks into natural ground', () => {
  const w = S.createWorld({ width: 200, height: 300, pond: false });
  const x = 50;
  let y = 0; while (at(w, x, y) === S.EMPTY) y += 1;
  w.inv[S.WATER] = 200;
  for (let i = 0; i < 20; i += 1) { S.pour(w, x, y - 4, S.WATER); S.stepWorld(w); }
  steps(w, 300);
  const placed = 200 - w.inv[S.WATER];
  const clay = count(w, [S.CLAY, S.ADOBE]);
  assert.ok(clay > 20, 'ground turned to clay: ' + clay);
  assert.equal(clay + count(w, [S.WATER]), placed, 'every water either made one clay or is still water');
});

test('dirt poured into water sinks and turns to clay, 1:1', () => {
  const w = emptyWorld();
  // A tank of water 3 wide and 20 deep.
  for (let y = 70; y < 95; y += 1) { put(w, 39, y, S.STONE); put(w, 43, y, S.STONE); }
  for (let y = 75; y < 95; y += 1) for (let x = 40; x < 43; x += 1) put(w, x, y, S.WATER);
  const water = count(w, [S.WATER]);
  for (let i = 0; i < 6; i += 1) { put(w, 41, 72, S.LOOSE); steps(w, 30); }
  steps(w, 600);
  const clay = count(w, [S.CLAY]);
  assert.equal(count(w, [S.LOOSE]), 0, 'no dry dirt left in the water');
  assert.equal(water - count(w, [S.WATER]), clay, 'each clay used one water');
  assert.ok(clay >= 6, 'all 6 dirt became clay: ' + clay);
  for (let y = 75; y < 95; y += 1) for (let x = 40; x < 43; x += 1) {
    if (at(w, x, y) === S.EMPTY) {
      let above = false; for (let yy = 70; yy < y; yy += 1) if (at(w, x, yy) === S.WATER || at(w, x, yy) === S.CLAY) above = true;
      assert.ok(!above, 'no air pocket under water or clay at ' + x + ',' + y);
    }
  }
});

test('water levels out and comes to rest', () => {
  const w = emptyWorld();
  for (let y = 60; y < 95; y += 1) { put(w, 10, y, S.STONE); put(w, 85, y, S.STONE); }
  w.inv[S.WATER] = 300;
  for (let i = 0; i < 40; i += 1) { S.pour(w, 48, 40, S.WATER); S.stepWorld(w); }
  steps(w, 1500);
  let top = 95;
  for (let y = 0; y < 95; y += 1) for (let x = 11; x < 85; x += 1) if (at(w, x, y) === S.WATER) top = Math.min(top, y);
  const cells = count(w, [S.WATER]);
  const level = 95 - Math.ceil(cells / 74);
  assert.ok(top >= level - 2, 'surface flat: top ' + top + ', level ' + level);
  assert.equal(S.countAwakeChunks(w), 0, 'still water sleeps');
});

test('a sealed clay dome under water slowly leaks; thicker leaks slower', () => {
  const run = (thick) => {
    const w = emptyWorld();
    // Dome walls and roof of clay over an air pocket, all under water.
    for (let y = 70; y < 95; y += 1) for (let x = 20; x < 60; x += 1) put(w, x, y, S.WATER);
    for (let y = 80; y < 95; y += 1) for (let x = 30; x < 50; x += 1) put(w, x, y, S.CLAY);
    for (let y = 80 + thick; y < 95; y += 1) for (let x = 30 + thick; x < 50 - thick; x += 1) put(w, x, y, S.EMPTY);
    for (let x = 10; x < 70; x += 1) put(w, x, 95, S.STONE);
    for (let y = 60; y < 96; y += 1) { put(w, 19, y, S.STONE); put(w, 60, y, S.STONE); }
    steps(w, 3000);
    let inside = 0;
    for (let y = 80 + thick; y < 95; y += 1) for (let x = 30 + thick; x < 50 - thick; x += 1) if (at(w, x, y) === S.WATER) inside += 1;
    return inside;
  };
  const thin = run(1);
  const thick = run(3);
  assert.ok(thin > 20, 'a thin dome leaked: ' + thin);
  assert.ok(thick < thin / 3, 'a thick dome leaked less: ' + thick + ' vs ' + thin);
});

test('mud dries back into clay', () => {
  const w = emptyWorld();
  for (let x = 0; x < w.width; x += 1) put(w, x, 94, S.MUD);
  steps(w, 4000);
  assert.ok(count(w, [S.CLAY, S.ADOBE]) > count(w, [S.MUD]), 'most mud has dried');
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
  put(w, 70, 30, S.CLAY); put(w, 71, 30, S.CLAY);
  steps(w, 100);
  assert.equal(at(w, 70, 30), S.EMPTY, 'a floating pair of clay fell');
  for (let x = 21; x < 21 + S.MAX_CLAY_SPAN + 4; x += 1) put(w, x, 75, S.CLAY);
  steps(w, 200);
  assert.equal(at(w, 21 + S.MAX_CLAY_SPAN - 1, 75), S.CLAY, 'a ledge holds out to the span limit');
  assert.equal(at(w, 21 + S.MAX_CLAY_SPAN + 2, 75), S.EMPTY, 'beyond it, clay drops');
});

test('clay cannot build endless diagonals', () => {
  const w = emptyWorld();
  // A two-cell-thick staircase rising to the right from the ground.
  for (let i = 0; i < 30; i += 1) { put(w, 10 + i, 94 - i, S.CLAY); put(w, 10 + i, 93 - i, S.CLAY); }
  steps(w, 400);
  let reach = 0;
  for (let x = 10; x < 40; x += 1) for (let y = 0; y < 94; y += 1) if (at(w, x, y) === S.CLAY && y < 80) reach = Math.max(reach, x - 10);
  assert.ok(reach <= S.MAX_CLAY_SPAN, 'staircase reached ' + reach + ' cells sideways while high up');
});

test('a clay pillar stands, and a ledge off it reaches the span', () => {
  const w = emptyWorld();
  for (let y = 60; y < 95; y += 1) put(w, 50, y, S.CLAY);
  for (let x = 51; x < 51 + S.MAX_CLAY_SPAN + 3; x += 1) put(w, x, 60, S.CLAY);
  steps(w, 300);
  assert.equal(at(w, 50, 60), S.CLAY, 'pillar stands');
  assert.equal(at(w, 50 + S.MAX_CLAY_SPAN, 60), S.CLAY, 'ledge holds to the span');
  assert.equal(at(w, 50 + S.MAX_CLAY_SPAN + 2, 60), S.EMPTY, 'beyond the span it drops');
});

test('the pond lining digs up as dirt', () => {
  const w = S.createWorld({ width: 450, height: 650 });
  let lining = -1;
  for (let i = 0; i < w.cells.length; i += 1) if (w.cells[i] === S.SEALED) { lining = i; break; }
  assert.ok(lining >= 0, 'pond has a lining');
  assert.equal(count(w, [S.STONE]) > 0, true);
  const x = lining % w.width, y = Math.floor(lining / w.width);
  const before = S.invCount(w, S.LOOSE);
  S.dig(w, x, y);
  assert.ok(S.invCount(w, S.LOOSE) > before, 'lining became dirt in the inventory');
});

test('a narrow cave holds; a wide cave roof caves in', () => {
  const w = emptyWorld();
  for (let y = 60; y < 95; y += 1) for (let x = 0; x < w.width; x += 1) put(w, x, y, S.PACKED);
  w.groundTop.fill(79); // these caves are right at the surface
  // Narrow cave: 2 * MAX_EARTH_SPAN wide, so every roof cell is within reach.
  for (let y = 80; y < 85; y += 1) for (let x = 10; x < 10 + 2 * S.MAX_EARTH_SPAN; x += 1) put(w, x, y, S.EMPTY);
  // Wide cave: 30 wide.
  for (let y = 80; y < 85; y += 1) for (let x = 50; x < 80; x += 1) put(w, x, y, S.EMPTY);
  steps(w, 600);
  let narrowRoof = 0; for (let x = 10; x < 10 + 2 * S.MAX_EARTH_SPAN; x += 1) if (at(w, x, 79) === S.PACKED) narrowRoof += 1;
  assert.equal(narrowRoof, 2 * S.MAX_EARTH_SPAN, 'narrow roof intact');
  assert.notEqual(at(w, 65, 79), S.PACKED, 'middle of the wide roof gave way');
  assert.ok(count(w, [S.LOOSE]) > 0, 'it came down as loose dirt');
});

test('deep underground, a wide tunnel holds', () => {
  const w = emptyWorld();
  for (let y = 20; y < 95; y += 1) for (let x = 0; x < w.width; x += 1) put(w, x, y, S.PACKED);
  w.groundTop.fill(20);
  // A 40-wide tunnel 60 cells down: reach there is 5 + 60/2 = 35.
  for (let y = 80; y < 86; y += 1) for (let x = 20; x < 60; x += 1) put(w, x, y, S.EMPTY);
  steps(w, 600);
  for (let x = 20; x < 60; x += 1) assert.equal(at(w, x, 79), S.PACKED, 'roof held at ' + x);
});

test('the goal counts clay as well as dirt', () => {
  const w = emptyWorld();
  w.goalY = 50;
  w.goalX = 11;
  put(w, 10, 51, S.STONE); put(w, 11, 51, S.STONE);
  put(w, 10, 50, S.CLAY); put(w, 11, 50, S.CLAY);
  assert.ok(S.goalReached(w));
  // Only near the flag: the same build 10 cells away doesn't count.
  w.goalX = 22;
  assert.ok(!S.goalReached(w));
});

test('a full world steps fast enough', () => {
  const w = S.createWorld({ width: 450, height: 650 });
  w.inv[S.LOOSE] = 1200;
  const t = performance.now();
  for (let i = 0; i < 300; i += 1) { S.pour(w, 120 + (i % 60), w.surfaceY - 40, S.LOOSE); S.stepWorld(w); }
  const ms = (performance.now() - t) / 300;
  assert.ok(ms < 4, 'step took ' + ms.toFixed(2) + ' ms (budget 4 ms; 3 steps per frame)');
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
