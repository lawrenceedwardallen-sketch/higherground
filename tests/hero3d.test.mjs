// The 3D hero's sprite strips match their index.
import fs from 'node:fs';
import assert from 'node:assert';
const dir = new URL('../next/art/hero3d/', import.meta.url);
const m = JSON.parse(fs.readFileSync(new URL('hero3d.json', dir)));
for (const n of ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land']) {
  const a = m.anims[n]; assert.ok(a, n);
  const png = fs.readFileSync(new URL(`${n}.png`, dir));
  assert.strictEqual(png.readUInt32BE(16), a.n * m.w, `${n} strip width`);
  assert.strictEqual(png.readUInt32BE(20), m.h, `${n} strip height`);
  assert.strictEqual(a.bottom.length, a.n);
  assert.ok(a.fps > 0);
}
assert.ok(m.ground > 0 && m.ground <= m.h && m.standH > 100);
console.log('hero3d ok');
