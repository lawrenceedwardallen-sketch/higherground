// The 3D drone: its sheets match the json, and the frame logic (fly, turn,
// sleep and wake, stunned, sinking) picks the right clip and direction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../next/demo/drone3d.js';
const dir = new URL('../next/art/drone3d/', import.meta.url);
const m = JSON.parse(fs.readFileSync(new URL('drone3d.json', dir)));
for (const c of D.CLIPS) {
  const a = m.anims[c], b = fs.readFileSync(new URL(`drone_${c}.webp`, dir));
  assert.equal(b.toString('ascii', 12, 16), 'VP8X', `${c}: a WebP with alpha`);
  const W = 1 + b.readUIntLE(24, 3), H = 1 + b.readUIntLE(27, 3);
  assert.equal(W, a.cols * m.w, `${c}: sheet width`); assert.equal(H, Math.ceil(a.n / a.cols) * m.h, `${c}: sheet height`);
  assert.equal(a.pts.length, a.n, `${c}: a lamp point per frame`);
}
const dt = 1 / 60, run = (st, d, sec) => { let r; for (let i = 0; i < sec / dt; i++) r = D.step(st, d, dt, m); return r; };
{ // Flying left, then the physics says right: it turns (unmirrored), then flies mirrored.
  const d = { face: -1 }, st = D.newState(d);
  assert.equal(run(st, d, 0.2).clip, 'Fly_Loop');
  d.face = 1; let r = D.step(st, d, dt, m);
  assert.equal(r.clip, 'Turn'); assert.equal(r.mirror, false);
  r = run(st, d, 0.6); assert.equal(r.clip, 'Fly_Loop'); assert.equal(r.mirror, true, 'facing right is drawn mirrored');
  d.face = -1; r = D.step(st, d, dt, m); assert.equal(r.clip, 'Turn'); assert.equal(r.mirror, true, 'turning back plays the turn mirrored');
}
{ // Asleep from the start: held on the last sleep frame; woken: the sleep clip backwards, then flying.
  const d = { face: 1, asleep: true }, st = D.newState(d);
  let r = run(st, d, 0.1); assert.equal(r.clip, 'Sleep'); assert.equal(r.f, m.anims.Sleep.n - 1);
  d.asleep = false; r = run(st, d, 0.1); assert.equal(r.clip, 'Sleep'); assert.ok(r.f < m.anims.Sleep.n - 1, 'waking');
  r = run(st, d, 1); assert.equal(r.clip, 'Fly_Loop');
  d.asleep = true; r = run(st, d, 0.2); assert.equal(r.clip, 'Sleep'); assert.ok(r.f > 0 && r.f < m.anims.Sleep.n - 1, 'settling');
}
{ // Hooked: the stun loop; knocked down: stun frames (drawn dark); back up: flying.
  const d = { face: -1 }, st = D.newState(d);
  d.stun = 2; assert.equal(run(st, d, 0.3).clip, 'Stun_Loop');
  d.stun = 0; d.down = 3; assert.equal(run(st, d, 0.3).clip, 'Stun_Loop');
  d.down = 0; assert.equal(run(st, d, 0.1).clip, 'Fly_Loop');
}
console.log('drone3d: passed');
