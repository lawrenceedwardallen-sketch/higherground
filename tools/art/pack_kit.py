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
# Several batches go into one kit: this one's pieces are added to (or replace) those already packed.
PPW = 2.6   # (4, then 3.2, went past the phone memory budget once the campus kit came in)
# World size each piece is drawn at (its width in world px), from the level.
WORLD_W = {
    'car-1': 120, 'car-2': 120, 'car-3': 120, 'van-1': 150, 'landing-busroof': 240, 'bus': 380, 'firetruck': 245,
    'firetruck-ladder': 400, 'boxtruck': 280, 'lamp': 32, 'awning': 160, 'shelter': 170, 'rubble': 80, 'glass': 140,
    'ladder': 22, 'tower': 520, 'garage-building': 1300, 'overpass': 380,
    # campus, lab, boathouse, square (batch 2)
    'bench': 100, 'boat': 170, 'boathouse-ladder': 24, 'boathouse': 400, 'campus-gate': 200, 'campus-wall': 400,
    'clock-tower': 110, 'gascan': 40, 'lab-doors': 80, 'lab-hall': 420, 'plinth': 90, 'post': 60, 'powerline-pole': 50,
    'rubble-1': 150, 'rubble-2': 150, 'rubble-3': 150, 'rubble-4': 150, 'rubble-5': 150, 'shed-1': 120, 'shed-2': 120,
    'shuttle': 330, 'sprinkler': 40, 'statue': 70, 'tree-1': 300, 'tree-2': 300, 'tree-3': 300, 'tree-limb': 380, 'walkway': 160,
}
# Strips that repeat left to right: kept whole (not cropped), world px one strip spans.
STRIPS = {'lawn': 400, 'square-arcade': 400, 'dock': 300}
SKIP = {'campus-backdrop'}   # (a backdrop: packed separately as a JPEG)
TILE_W = {'wall': 100, 'street': 400, 'roof': 400}   # world px one tile spans
TILE_PPW = 2.6   # tiles: a little softer (big areas repeat them; lighter for the phone to fill)
MUTE = {'firetruck': 0.45, 'gascan': 0.3}

def mute(a, k):
    rgb = a[..., :3].astype(np.float32) / 255
    lum = (rgb * [0.299, 0.587, 0.114]).sum(2, keepdims=True)
    o = lum + (rgb - lum) * (1 - k)
    o = o * (1 - 0.08 * k / 0.25)
    o = o * 0.9 + np.array([0.42, 0.47, 0.54]) * 0.1 * o.mean(2, keepdims=True) / 0.45
    out = a.copy(); out[..., :3] = np.clip(o * 255, 0, 255).astype(np.uint8)
    return out

mp = os.path.join(OUT, 'kit.json')
meta = json.load(open(mp)) if os.path.exists(mp) else {}
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'): continue
    name = f[:-4]
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    if name in SKIP: continue
    part = name.split('-')[-1]
    tile = (part in TILE_W and name.split('-')[0] in ('brick', 'plaster', 'concrete', 'glass')) or name in STRIPS
    if tile:
        ww = STRIPS.get(name) or TILE_W[part]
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
print(len(meta), 'pieces in the kit', tot // 1024, 'KB')
