// Every hero and scientist state the game can be in picks a real frame
// (or deliberately none, for the crawl), using the packed indexes.
import fs from 'node:fs';
import assert from 'node:assert';
import * as H3 from '../next/demo/hero3d.js';
const load = (set, dir) => {
  set.meta = JSON.parse(fs.readFileSync(new URL(`../next/art/${dir}/hero3d.json`, import.meta.url)));
  set.wanted = set.loaded = 1;
  for (const n of Object.keys(set.meta.anims)) set.img[n] = { complete: true, naturalWidth: 1 };
};
load(H3.hero, 'hero3d'); load(H3.scientist, 'scientist');
const P = { climbSpeed: 55, handUp: 26, rollTime: 0.42, halfH: 22 };
const base = { x: 100, y: 50, vx: 0, vy: 0, face: 1, state: 'ground' };
const g = { walking: false };
const cases = {
  idle: {}, run: { vx: 175 }, walk: { vx: 80 }, jump: { state: 'air', vy: -300 }, fall: { state: 'air', vy: 200 },
  swim: { state: 'swim', vx: 60 }, tread: { state: 'swim' }, ladderUp: { state: 'climb', wall: { ladder: true, side: 1 }, vy: -55 },
  ladderDown: { state: 'climb', wall: { ladder: true, side: 1 }, vy: 77 }, wallUp: { state: 'climb', wall: { side: -1 }, vy: -55 },
  wallDown: { state: 'climb', wall: { side: -1 }, vy: 77 }, mantle: { state: 'mantle', mantle: { t: 0.2, dur: 0.5, side: 1 } },
  boosted: { state: 'mantle', mantle: { t: 0.2, dur: 0.5, side: 1, boost: true }, boostLift: 0.5 },
  rope: { state: 'swing', rope: { x: 0, y: -200, len: 260 } }, zip: { state: 'air', zip: { x: 300, y: -100 } },
  parasol: { state: 'air', parasol: true }, roll: { roll: { t: 0.2 } }, slide: { slide: { t: 0.1 }, vx: 200, crouch: true },
  slideOn: { slide: { t: 0.6 }, vx: 200, crouch: true }, throw: { hook: { t: 0.05, dur: 0.3 } }, caught: { state: 'caught' }, perch: { state: 'perch' },
};
for (const [name, c] of Object.entries(cases)) {
  const st = H3.createState();
  let fr;
  for (let i = 0; i < 5; i++) fr = H3.pick(st, { ...base, ...c }, g, 1 / 60, 60, P);
  assert.ok(fr, `${name}: a frame`);
  const a = H3.hero.meta.anims[fr.name];
  assert.ok(a && fr.f >= 0 && fr.f < a.n, `${name}: ${fr.name} frame ${fr.f}`);
  assert.ok(Number.isFinite(fr.anchorY) && (fr.ax === undefined || Number.isFinite(fr.ax)), `${name}: anchor`);
  if (fr.rot !== undefined) assert.ok(Number.isFinite(fr.rot), `${name}: rotation`);
}
{ const st = H3.createState(); const fr = H3.pick(st, { ...base, crouch: true, vx: 60 }, g, 1 / 60, 60, P); assert.strictEqual(fr.name, 'Crawl_Loop', 'the army crawl');
  const up = H3.pick(st, { ...base }, g, 1 / 60, 60, P); assert.strictEqual(up.name, 'LayToIdle', 'getting up off her belly'); }
// The rope turns her along it: hanging straight down, no turn; swung out, turned.
const st = H3.createState();
const down = H3.pick(st, { ...base, state: 'swing', rope: { x: 100, y: -200, len: 220 } }, g, 1 / 60, 60, P);
assert.ok(Math.abs(down.rot) < 0.35, 'straight down: nearly upright');
const out = H3.pick(st, { ...base, x: 300, y: -60, state: 'swing', rope: { x: 100, y: -200, len: 220 } }, g, 1 / 60, 60, P);
assert.ok(Math.abs(out.rot - down.rot) > 0.5, 'swung out: turned along the rope');
for (const [name, f, ctx] of [['sit', { state: 'lowering', pose: 'sit', x: 0, y: 0, edgeY: -40 }, { edgeY: -40 }], ['hang', { state: 'lowering', pose: 'hang', x: 0, y: 0, lower: { ex: 20 } }, { edgeY: -40, height: 64 }],
  ['drop', { state: 'lowering', pose: 'drop', poseK: 0.9, x: 0, y: 0, lower: { ex: 20 } }, { height: 64 }], ['boost', { state: 'boosting', x: 0, y: 0 }, { boostU: 0.5 }], ['climb', { state: 'climbing', x: 0, y: 0 }, { height: 64 }],
  ['stoop', { state: 'fetch', pose: 'stoop', poseK: 0.3 }, {}], ['pour', { state: 'fetch', pose: 'pour', poseK: 0.3 }, {}]]) {
  const fr = H3.pickFriend(H3.scientist, H3.createState(), f, 1 / 60, ctx);
  assert.ok(fr && fr.f < H3.scientist.meta.anims[fr.name].n, `scientist ${name}`);
}
for (const [idle, carry] of [['Wave_Loop', false], ['Idle_Talking_Loop', false], ['Idle_Loop', true]]) {
  const fr = H3.pickWalker(H3.scientist, H3.createState(), 0, 1 / 60, 64, idle, carry);
  assert.ok(fr && H3.scientist.meta.anims[fr.name], `scientist ${idle} ${carry}`);
}
console.log('hero3d pick ok');
