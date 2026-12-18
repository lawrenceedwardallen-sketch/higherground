"""Shrink a character's packed sheets (hero3d.json + one WebP per clip) in place.

python3 -I repack_sprites.py DIR [SCALE]

Every clip gets its own frame box (the union of its frames' visible pixels)
instead of one box shared by all clips, and the frames are scaled by SCALE
(default 0.75). A phone holds every sheet unpacked in graphics memory: the
hero and scientist took ~690 MB at d87, past what Chrome keeps on the GPU, so
the game fell back to drawing on the CPU. Anchors and points (ax, ground,
bottom, pts) stay in the original cell's pixels; each clip records where its
box sits in that cell (bx, by), its box size in sheet px (bw, bh), its columns,
and the sheet scale (sc), and the game maps between them.
Run it once on freshly packed sheets (it refuses sheets already repacked).
"""
import sys, os, json, math
import numpy as np
from PIL import Image

D = sys.argv[1]
SC = float(sys.argv[2]) if len(sys.argv) > 2 else 0.75
mp = os.path.join(D, 'hero3d.json')
m = json.load(open(mp))
assert not m.get('perClip'), 'already repacked'
W, H = m['w'], m['h']
before = after = 0
for name, a in m['anims'].items():
    p = os.path.join(D, name + '.webp')
    im = Image.open(p).convert('RGBA'); arr = np.array(im)
    cols = a.get('cols', m['cols']); n = a['n']
    frames = [arr[(i // cols) * H:(i // cols + 1) * H, (i % cols) * W:(i % cols + 1) * W] for i in range(n)]
    al = np.zeros((H, W), bool)
    for f in frames: al |= f[..., 3] > 8
    ys, xs = np.where(al)
    x0, y0 = max(0, xs.min() - 2), max(0, ys.min() - 2)
    x1, y1 = min(W, xs.max() + 3), min(H, ys.max() + 3)
    bw, bh = max(1, round((x1 - x0) * SC)), max(1, round((y1 - y0) * SC))
    c2 = max(1, min(n, 4096 // bw)); rows = math.ceil(n / c2)
    sheet = Image.new('RGBA', (c2 * bw, rows * bh), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        fr = Image.fromarray(f[y0:y1, x0:x1]).resize((bw, bh), Image.LANCZOS)
        sheet.paste(fr, ((i % c2) * bw, (i // c2) * bh))
    before += W * H * n * 4; after += sheet.width * sheet.height * 4
    sheet.save(p, 'WEBP', quality=82, method=6)
    a.update({'cols': c2, 'bx': int(x0), 'by': int(y0), 'bw': bw, 'bh': bh})
m['perClip'] = True; m['sc'] = SC
json.dump(m, open(mp, 'w'))
print(D, 'decoded', round(before / 1e6), 'MB ->', round(after / 1e6), 'MB')
