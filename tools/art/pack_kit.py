"""Pack an art kit (Law's ChatGPT pieces on transparent backgrounds) for the game.

python3 -I pack_kit.py SRC_DIR OUT_DIR

Every piece is cropped to its visible edges and resized so it has about PPW
picture px per world px at its size in the level (sharp on a phone at the
closest zoom, no bigger). Tiles (walls, ground floors, roof edges) keep their
full frame so they repeat. Writes <name>.webp for each and kit.json:
  { name: { w, h, kind: 'sprite'|'tile', roofTop? } }
roofTop: for a roof edge, how far down its picture (0..1) the parapet's top is
(the first row that's mostly solid), so the game puts the parapet where she stands.
Mute: half way to the game's palette (like the drone's), stronger for the fire truck.
"""
import sys, os, json
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[-2], sys.argv[-1]
os.makedirs(OUT, exist_ok=True)
PPW = 4.0
# World size each piece is drawn at (its width in world px), from the level.
WORLD_W = {
    'car-1': 120, 'car-2': 120, 'car-3': 120, 'van-1': 150, 'landing-busroof': 240, 'bus': 380, 'firetruck': 245,
    'firetruck-ladder': 400, 'boxtruck': 280, 'lamp': 32, 'awning': 160, 'shelter': 170, 'rubble': 80, 'glass': 140,
    'ladder': 22, 'tower': 520, 'garage-building': 1300, 'overpass': 380,
}
TILE_W = {'wall': 100, 'street': 400, 'roof': 400}   # world px one tile spans
TILE_PPW = 2.6   # tiles: a little softer (big areas repeat them; lighter for the phone to fill)
MUTE = {'firetruck': 0.45}

def mute(a, k):
    rgb = a[..., :3].astype(np.float32) / 255
    lum = (rgb * [0.299, 0.587, 0.114]).sum(2, keepdims=True)
    o = lum + (rgb - lum) * (1 - k)
    o = o * (1 - 0.08 * k / 0.25)
    o = o * 0.9 + np.array([0.42, 0.47, 0.54]) * 0.1 * o.mean(2, keepdims=True) / 0.45
    out = a.copy(); out[..., :3] = np.clip(o * 255, 0, 255).astype(np.uint8)
    return out

meta = {}
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'): continue
    name = f[:-4]
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    part = name.split('-')[-1]
    tile = part in TILE_W and name.split('-')[0] in ('brick', 'plaster', 'concrete', 'glass')
    if tile:
        ww = TILE_W[part]
    else:
        bb = im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
        im = im.crop(bb)
        ww = WORLD_W.get(name, 200)
    s = min(1.0, ww * (TILE_PPW if tile else PPW) / im.width)
    if s < 1: im = im.resize((max(2, round(im.width * s)), max(2, round(im.height * s))), Image.LANCZOS)
    a = mute(np.array(im), MUTE.get(name, 0.25))
    m = {'w': int(a.shape[1]), 'h': int(a.shape[0]), 'kind': 'tile' if tile else 'sprite'}
    if tile and part == 'roof':
        cover = (a[..., 3] > 128).mean(1)
        rows = np.where(cover > 0.6)[0]
        m['roofTop'] = round(float(rows[0]) / a.shape[0], 3) if len(rows) else 0.5
    Image.fromarray(a).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=84, method=6)
    meta[name] = m
json.dump(meta, open(os.path.join(OUT, 'kit.json'), 'w'), indent=0)
tot = sum(os.path.getsize(os.path.join(OUT, n + '.webp')) for n in meta)
print(len(meta), 'pieces', tot // 1024, 'KB')
for n, m in meta.items(): print(n, m)
