"""Close-up sheets: a character's idle clips rendered at SCALE=2 (build_meshy.py with SCALE=2 RATE=24), packed to
line up exactly with its normal per-clip frames (same box in the cell, twice the pixels, half the frames), and added
to its hero3d.json as anims[clip].hd. The game loads them only while a conversation is on screen (a close-up).
Usage: python3 -I pack_close.py <render dir> <next/art/name>"""
import sys, json, os
from PIL import Image
import numpy as np
SRC, D = sys.argv[1], sys.argv[2]
M = json.load(open(f'{D}/hero3d.json')); sc = M['sc']
def alpha(im): return (np.asarray(im.convert('RGBA'))[:, :, 3] > 128).astype(np.float32)
for clip in sorted(os.listdir(SRC)):
    if not os.path.isdir(f'{SRC}/{clip}') or clip not in M['anims']: continue
    a = M['anims'][clip]; files = sorted(os.listdir(f'{SRC}/{clip}'))
    cw, ch = a['bw'] / sc, a['bh'] / sc   # the clip's frame box, in cell px
    # Where the packed cell sits in the render cell: match frame 0 (the normal sheet's, scaled to cell px) against
    # the close-up's frame 0 (halved) over every offset.
    sheet = Image.open(f'{D}/{clip}.webp')
    base = alpha(sheet.crop((0, 0, a['bw'], a['bh'])).resize((round(cw), round(ch)), Image.BILINEAR))
    hd0 = Image.open(f'{SRC}/{clip}/{files[0]}'); small = alpha(hd0.resize((hd0.width // 2, hd0.height // 2), Image.BILINEAR))
    best = None
    for oy in range(-5, 70):
        for ox in range(-5, 90):
            x, y = ox + a['bx'], oy + a['by']
            if x < 0 or y < 0 or x + base.shape[1] > small.shape[1] or y + base.shape[0] > small.shape[0]: continue
            e = np.abs(small[y:y + base.shape[0], x:x + base.shape[1]] - base).mean()
            if best is None or e < best[0]: best = (e, ox, oy)
    e, ox, oy = best
    bw, bh = round(cw * 2), round(ch * 2); X, Y = 2 * (ox + a['bx']), 2 * (oy + a['by'])
    n = len(files); cols = max(1, min(n, 4000 // bw)); rows = (n + cols - 1) // cols
    out = Image.new('RGBA', (cols * bw, rows * bh))
    for i, f in enumerate(files):
        fr = Image.open(f'{SRC}/{clip}/{f}').convert('RGBA').crop((X, Y, X + bw, Y + bh))
        out.paste(fr, ((i % cols) * bw, (i // cols) * bh))
    out.save(f'{D}/{clip}@hd.webp', quality=88, method=6)
    a['hd'] = {'n': n, 'cols': cols, 'bw': bw, 'bh': bh, 'sc': 2}
    print(clip, 'offset', ox, oy, 'match err', round(float(e), 4), 'frames', n, 'sheet', out.size, f'{out.size[0] * out.size[1] * 4 / 1e6:.1f} MB unpacked')
json.dump(M, open(f'{D}/hero3d.json', 'w'), separators=(',', ':'))
