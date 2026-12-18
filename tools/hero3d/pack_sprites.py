"""Pack rendered frames into one strip per animation plus a JSON index.
Usage: python3 -I pack_sprites.py <render_dir> <out_dir> <scene_fps>"""
import sys, os, json
from PIL import Image
import numpy as np

SRCS, OUT, SFPS = sys.argv[1].split(','), sys.argv[2], float(sys.argv[3])   # one or more render dirs, comma-separated
os.makedirs(OUT, exist_ok=True)
m = None; DIR_OF = {}
for SRC in SRCS:   # later dirs override clips of the same name
    mm = json.load(open(f'{SRC}/meta.json'))
    if m is None: m = mm
    else: m['anims'].update(mm['anims'])
    for k in mm['anims']: DIR_OF[k] = SRC
for k in os.environ.get('EXCLUDE', '').split(','):
    m['anims'].pop(k, None)
CW, CH, GP = m['cellW'], m['cellH'], m['groundPx']
frames = {}
x0, y0, x1, y1 = CW, CH, 0, 0
for nm, a in m['anims'].items():
    fr = [np.array(Image.open(f'{DIR_OF[nm]}/{nm}/{i:03d}.png')) for i in range(a['frames'])]
    frames[nm] = fr
    for f in fr:
        ys, xs = np.nonzero(f[:, :, 3] > 8)
        x0, y0, x1, y1 = min(x0, xs.min()), min(y0, ys.min()), max(x1, xs.max() + 1), max(y1, ys.max() + 1)
x0, y0 = max(0, x0 - 1), max(0, y0 - 1); x1, y1 = min(CW, x1 + 1), min(CH, y1 + 1)
w, h = int(x1 - x0), int(y1 - y0)
ground = CH - GP - y0          # ground line inside the cropped cell
idle = frames['Idle_Loop'][0][:, :, 3] > 8
ys = np.nonzero(idle.any(1))[0]
standH = int(ys.max() - ys.min() + 1)   # hood top to sole, standing
COLS = max(1, 4096 // w)   # rows of frames, at most 4096 px wide: safe on any phone GPU
out = {'w': w, 'h': h, 'cols': COLS, 'ax': int(CW // 2 - x0), 'ground': int(ground), 'standH': standH, 'anims': {}}
for nm, fr in frames.items():
    a = m['anims'][nm]
    rows = (len(fr) + COLS - 1) // COLS
    strip = Image.new('RGBA', (w * min(len(fr), COLS), h * rows))
    bottoms, feet = [], []
    for i, f in enumerate(fr):
        strip.paste(Image.fromarray(f[y0:y1, x0:x1]), ((i % COLS) * w, (i // COLS) * h))
        al = f[:, :, 3] > 8
        rows = np.nonzero(al.any(1))[0]; b = int(rows.max())
        bottoms.append(int(b + 1 - y0))
        feet.append(np.nonzero(al[b])[0].mean())
    strip.save(f'{OUT}/{nm}.webp', quality=int(os.environ.get('Q', '82')), method=6)   # lossy with alpha: a fifth of the PNG
    # Ground speed of the cycle: how fast the planted foot slides back.
    v = []
    for i in range(len(fr)):
        j = (i + 1) % len(fr)
        if abs(bottoms[i] - ground) <= 1 and abs(bottoms[j] - ground) <= 1:
            d = feet[i] - feet[j]
            if d > 0: v.append(d)
    dur = (a['frames'] / a['fps']) * 24 / SFPS            # the library's real length, seconds
    fps = a['frames'] / dur
    pts = {k: [[round(x - x0, 1), round(y - y0, 1)] for x, y in v] for k, v in a.get('pts', {}).items()}
    out['anims'][nm] = {'n': len(fr), 'fps': round(fps, 2), 'loop': a['loop'], 'bottom': bottoms, 'pts': pts,
                        'speed': round(float(np.median(v)) * fps, 1) if (v and a['loop']) else 0}
json.dump(out, open(f'{OUT}/hero3d.json', 'w'))
print(json.dumps({k: (v if k != 'anims' else {n: {kk: vv for kk, vv in x.items() if kk != 'bottom'} for n, x in v.items()}) for k, v in out.items()}, indent=1))
