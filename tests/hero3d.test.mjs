// The 3D hero's sprite strips match their index.
import fs from 'node:fs';
import assert from 'node:assert';
for (const [set, names] of [['hero3d', ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land']], ['scientist', ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop']]]) {
const dir = new URL(`../next/art/${set}/`, import.meta.url);
const m = JSON.parse(fs.readFileSync(new URL('hero3d.json', dir)));
for (const n of names) {
  const a = m.anims[n]; assert.ok(a, n);
  const img = fs.readFileSync(new URL(`${n}.webp`, dir));   // VP8X: 24-bit width-1, height-1
  assert.strictEqual(img.toString('ascii', 12, 16), 'VP8X', `${n} is an extended WebP`);
  const cols = Math.min(a.n, m.cols), rows = Math.ceil(a.n / m.cols);
  assert.ok(cols * m.w <= 4096, `${n} sheet at most 4096 wide`);
  assert.strictEqual(img.readUIntLE(24, 3) + 1, cols * m.w, `${n} sheet width`);
  assert.strictEqual(img.readUIntLE(27, 3) + 1, rows * m.h, `${n} sheet height`);
  assert.strictEqual(a.bottom.length, a.n);
  assert.ok(a.fps > 0);
}
assert.ok(m.ground > 0 && m.ground <= m.h && m.standH > 100);
}
console.log('hero3d ok');
