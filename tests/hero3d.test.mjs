// The 3D hero's sprite strips match their index.
import fs from 'node:fs';
import assert from 'node:assert';
for (const set of ['hero3d', 'scientist']) {
const dir = new URL(`../next/art/${set}/`, import.meta.url);
const m = JSON.parse(fs.readFileSync(new URL('hero3d.json', dir)));
for (const n of Object.keys(m.anims)) {
  const a = m.anims[n]; assert.ok(a, n);
  const img = fs.readFileSync(new URL(`${n}.webp`, dir));   // VP8X: 24-bit width-1, height-1
  assert.strictEqual(img.toString('ascii', 12, 16), 'VP8X', `${n} is an extended WebP`);
  // Each clip has its own frame box (repack_sprites.py): it sits inside the cell, and the sheet is its grid.
  assert.ok(m.perClip, 'repacked: a frame box per clip');
  assert.ok(a.bx >= 0 && a.by >= 0 && a.bx + a.bw / m.sc <= m.w + 2 && a.by + a.bh / m.sc <= m.h + 2, `${n} box inside the cell`);
  const cols = Math.min(a.n, a.cols), rows = Math.ceil(a.n / a.cols);
  assert.ok(cols * a.bw <= 4096, `${n} sheet at most 4096 wide`);
  assert.strictEqual(img.readUIntLE(24, 3) + 1, cols * a.bw, `${n} sheet width`);
  assert.strictEqual(img.readUIntLE(27, 3) + 1, rows * a.bh, `${n} sheet height`);
  assert.strictEqual(a.bottom.length, a.n);
  assert.ok(a.fps > 0);
}
assert.ok(m.ground > 0 && m.ground <= m.h && m.standH > 100);
}
console.log('hero3d ok');
// Together, everything Level 4 loads must fit a phone's graphics memory once unpacked.
{
  const webpPx = (f) => {   // width x height from the first chunk: VP8X (extended), VP8 (lossy) or VP8L (lossless)
    const b = fs.readFileSync(f), t = b.toString('ascii', 12, 16);
    if (t === 'VP8X') return (b.readUIntLE(24, 3) + 1) * (b.readUIntLE(27, 3) + 1);
    if (t === 'VP8 ') return (b.readUInt16LE(26) & 0x3fff) * (b.readUInt16LE(28) & 0x3fff);
    const v = b.readUInt32LE(21); return ((v & 0x3fff) + 1) * (((v >> 14) & 0x3fff) + 1);
  };
  let px = 0, hd = 0;   // (hd: the close-up sheets, loaded only during a conversation, then let go)
  for (const d of ['hero3d', 'scientist', 'drone3d', 'level4/kit']) {
    const dir = new URL(`../next/art/${d}/`, import.meta.url);
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp')) { if (f.includes('@hd')) hd += webpPx(new URL(f, dir)); else px += webpPx(new URL(f, dir)); }
  }
  const mb = (px * 4) / 1e6, talkMb = ((px + hd) * 4) / 1e6;
  assert.ok(mb < 260, `Level 4's pictures unpacked: ${mb.toFixed(0)} MB (keep under 260)`);
  assert.ok(talkMb < 340, `during a conversation (with the close-up sheets): ${talkMb.toFixed(0)} MB (keep under 340)`);
  console.log(`level 4 pictures unpacked: ${mb.toFixed(0)} MB (${talkMb.toFixed(0)} MB during a conversation)`);
}
