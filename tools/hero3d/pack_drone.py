"""Pack the drone's rendered frames (build_drone.py) into WebP sheets for the game.

python3 -I pack_drone.py RENDER_DIR OUT_DIR

Every frame of every clip is cropped to one shared box. Colours are muted to the
game's palette (half saturation, a little darker, tinted blue-grey: the same as
the 2D drone, d90), and the Sleep clip darkens as it settles (its lights go out),
so its last frame is the drone asleep and played backwards it wakes.
Writes drone_<clip>.webp and drone3d.json: cell size, scale (world px per sprite
px), each clip's frame count, columns, fps, loop, and per frame where the lamps'
midpoint and the eyes are (sprite px), plus where the middle of the shell sits
from the lamp (world px).
"""
import sys, os, json, math
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[-2], sys.argv[-1]
os.makedirs(OUT, exist_ok=True)
meta = json.load(open(os.path.join(SRC, 'meta.json')))
CW, CH = meta.pop('_cell')
PPU = float(os.environ.get('PPU', '200'))
WORLD_LEN = 144.0                      # world px nose to tail tip (as the 2D drone)
MODEL_LEN = 1.903
scale = WORLD_LEN / (MODEL_LEN * PPU)  # world px per sprite px
Q = int(os.environ.get('Q', '80'))
clips = ['Fly_Loop', 'Turn', 'Sleep', 'Stun_Loop']

def mute(a, dark=0.0):
    rgb = a[..., :3].astype(np.float32) / 255
    lum = (rgb * [0.299, 0.587, 0.114]).sum(2, keepdims=True)
    o = lum + (rgb - lum) * 0.5
    o = o * 0.86
    o = o * 0.88 + np.array([0.42, 0.47, 0.54]) * 0.12 * o.mean(2, keepdims=True) / 0.45
    o = o * (1 - dark)
    out = a.copy(); out[..., :3] = np.clip(o * 255, 0, 255).astype(np.uint8)
    return out

frames = {}
box = [CW, CH, 0, 0]
for c in clips:
    fs = []
    for i in range(meta[c]['n']):
        a = np.array(Image.open(os.path.join(SRC, c, f'{i:03d}.png')).convert('RGBA'))
        ys, xs = np.where(a[..., 3] > 8)
        if len(xs): box = [min(box[0], xs.min()), min(box[1], ys.min()), max(box[2], xs.max()), max(box[3], ys.max())]
        fs.append(a)
    frames[c] = fs
x0, y0 = max(0, box[0] - 2), max(0, box[1] - 2)
x1, y1 = min(CW, box[2] + 3), min(CH, box[3] + 3)
w, h = x1 - x0, y1 - y0
out = {'w': int(w), 'h': int(h), 'scale': scale, 'anims': {}}
for c in clips:
    fs = frames[c]; n = len(fs)
    cols = int(max(1, min(n, 4096 // w))); rows = math.ceil(n / cols)
    sheet = Image.new('RGBA', (cols * w, rows * h), (0, 0, 0, 0))
    for i, a in enumerate(fs):
        dark = 0.0
        if c == 'Sleep':
            u = i / (n - 1); dark = 0.42 * u * u * (3 - 2 * u)
        im = Image.fromarray(mute(a[y0:y1, x0:x1], dark))
        sheet.paste(im, ((i % cols) * w, (i // cols) * h))
    sheet.save(os.path.join(OUT, f'drone_{c}.webp'), 'WEBP', quality=Q, method=6)
    pts = [[round(p['lamp'][0] - x0, 1), round(p['lamp'][1] - y0, 1), round(p['eye'][0] - x0, 1), round(p['eye'][1] - y0, 1)] for p in meta[c]['pts']]
    out['anims'][c] = {'n': n, 'cols': cols, 'fps': meta[c]['fps'], 'loop': meta[c]['loop'], 'pts': pts}
    print(c, n, 'frames', f'{cols}x{rows}', os.path.getsize(os.path.join(OUT, f'drone_{c}.webp')) // 1024, 'KB')
# The middle of the shell (between its nose and the tail's collar), from the lamp, in world px.
a = frames['Fly_Loop'][0]; xs = np.where(a[..., 3].max(0) > 8)[0]
collar = CW / 2 + 0.55 * PPU
mid = ((xs.min() + collar) / 2, None)
lamp = meta['Fly_Loop']['pts'][0]['lamp']
out['body'] = [round(float(mid[0] - lamp[0]) * scale, 1), round(-0.17 * PPU * scale, 1)]
json.dump(out, open(os.path.join(OUT, 'drone3d.json'), 'w'))
print('cell', w, h, 'scale', round(scale, 4), 'body', out['body'])
