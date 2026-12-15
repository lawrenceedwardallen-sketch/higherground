// Lightning tests. Run: node tests/lightning.test.mjs
import assert from 'node:assert/strict';
import * as S from '../next/src/sim.js';
import * as St from '../next/src/storm.js';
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
const fill = (w, x0, y0, x1, y1, t) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) put(w, x, y, t); };
function field() {
  const w = S.createWorld({ width: 160, height: 100, pond: false });
  w.cells.fill(S.EMPTY);
  fill(w, 0, 90, 160, 100, S.PACKED);
  fill(w, 0, 89, 160, 90, S.GRASS);
  return w;
}

test('a bolt strikes the tallest thing near where it comes down', () => {
  const w = field();
  fill(w, 70, 60, 74, 89, S.BLOCK); // a spire 29 tall
  const hit = S.strikeTarget(w, 60);
  assert.equal(hit.y, 60);
  assert.ok(hit.x >= 70 && hit.x < 74);
  // Too far away, it lands on the flat ground instead.
  const far = S.strikeTarget(w, 130);
  assert.equal(far.y, 89);
});

test('a villager on top of a hill is the tallest thing; a spire beside it takes the bolt', () => {
  const w = field();
  fill(w, 40, 80, 50, 89, S.PACKED);
  const v = V.createVillager(w, 45, () => 0.5);
  w.villagers = [v];
  const storm = St.createStorm(0, 30, 1);
  St.strike(w, storm, 45);
  V.stepVillagers(w);
  assert.equal(w.villagers.length, 0, 'hilltop villager struck');
  const w2 = field();
  fill(w2, 40, 80, 50, 89, S.PACKED);
  fill(w2, 56, 60, 60, 89, S.BLOCK); // a rod 6 cells away
  const v2 = V.createVillager(w2, 45, () => 0.5);
  w2.villagers = [v2];
  St.strike(w2, St.createStorm(0, 30, 1), 45);
  V.stepVillagers(w2);
  assert.equal(w2.villagers.length, 1, 'the rod took it');
});

test('a strike lights grass, and fires clay to brick', () => {
  const w = field();
  S.lightning(w, 30, 89);
  steps(w, 30);
  assert.ok(count(w, [S.FIRE, S.ASH]) > 0, 'grass caught');
  const w2 = field();
  fill(w2, 60, 80, 70, 89, S.CLAY);
  S.lightning(w2, 65, 80);
  assert.equal(at(w2, 65, 80), S.BRICK);
});

test('swimmers anywhere in the water the bolt hits are struck', () => {
  const w = field();
  fill(w, 20, 80, 140, 90, S.WATER); // a long pond, open to the sky
  const v = V.createVillager(w, 130, () => 0.5);
  v.y = 80;
  w.villagers = [v];
  const storm = St.createStorm(0, 30, 1);
  St.strike(w, storm, 25);
  V.stepVillagers(w);
  assert.equal(w.villagers.length, 0, 'swimmer 100 cells away fried');
});

test('a storm cell keeps strikes under the cloud as it drifts', () => {
  const w = S.createWorld({ width: 400, height: 100, pond: false });
  w.cells.fill(S.EMPTY);
  fill(w, 0, 90, 400, 100, S.PACKED);
  const storm = St.createStorm(0, 10, 6, { cell: { width: 60, sweeps: 1 } });
  St.startStorm(w, storm);
  let rng = 1;
  const r = () => { rng = (rng * 16807) % 2147483647; return rng / 2147483647; };
  const xs = [];
  for (let i = 0; i < 600; i += 1) {
    const before = storm.flashes.length;
    St.stepStorm(w, storm, r);
    if (storm.flashes.length > before) {
      const span = St.cloudSpan(storm);
      const f = storm.flashes[storm.flashes.length - 1];
      assert.ok(f.x >= span.x0 - 24 && f.x <= span.x1 + 24, 'strike ' + f.x + ' under cloud ' + span.x0 + '..' + span.x1);
      xs.push(f.x);
    }
  }
  assert.ok(xs.length > 10, 'strikes: ' + xs.length);
  assert.ok(Math.min(...xs) < 120 && Math.max(...xs) > 250, 'the cloud crossed the map');
});

test('wet ground carries a strike to villagers standing on it', () => {
  const make = (wet) => {
    const w = field();
    fill(w, 40, 89, 80, 90, S.CLAY);           // a wet strip of ground
    fill(w, 60, 40, 64, 89, S.BLOCK);          // a rod in the middle
    const v = V.createVillager(w, 52, () => 0.5); // 8 cells from the rod, on clay
    w.villagers = [v];
    St.strike(w, St.createStorm(0, 30, 1, { wet }), 62);
    V.stepVillagers(w);
    return w.villagers.length;
  };
  assert.equal(make(0), 1, 'dry rules: safe 8 cells from the rod');
  assert.equal(make(10), 0, 'wet ground: struck through the clay');
});

test('a forked bolt hits two tall things', () => {
  const w = field();
  fill(w, 50, 50, 54, 89, S.BLOCK);
  fill(w, 70, 60, 74, 89, S.BLOCK);
  const storm = St.createStorm(0, 30, 1, { fork: 1 });
  St.strike(w, storm, 60);
  const xs = storm.flashes.map((f) => f.x).sort((a, b) => a - b);
  assert.equal(xs.length, 2);
  assert.ok(xs[0] >= 50 && xs[0] < 54 && xs[1] >= 70 && xs[1] < 74, 'hit both spires: ' + xs);
});

test('wind drives fire downwind; dry weather speeds it', () => {
  const burnt = (wind, dry, secs) => {
    const w = field();
    w.wind = wind; w.dry = dry;
    S.heatCell(w, 89 * w.width + 80, 60);
    steps(w, 180 * secs);
    let left = 0; let right = 0;
    for (let x = 0; x < 160; x += 1) if (at(w, x, 89) !== S.GRASS) { if (x < 80) left += 1; else right += 1; }
    return { left, right };
  };
  const windy = burnt(1, 1, 1);
  assert.ok(windy.right > windy.left * 2, 'downwind faster: ' + JSON.stringify(windy));
  const calm = burnt(0, 1, 0.5);
  const parched = burnt(0, 2.5, 0.5);
  assert.ok(parched.left + parched.right > (calm.left + calm.right) * 1.3, 'dry burns faster: ' + JSON.stringify({ calm, parched }));
});

test('reach: a longer reach finds a rod farther away', () => {
  const w = field();
  fill(w, 100, 50, 104, 89, S.BLOCK);
  assert.equal(S.strikeTarget(w, 60, [], 24).y, 89, 'out of reach');
  assert.equal(S.strikeTarget(w, 60, [], 44).y, 50, 'within a longer reach');
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
