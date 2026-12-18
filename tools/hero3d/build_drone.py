"""Render the evacuation drone (Meshy model of Law's side views) to sprite frames.

python3 -I build_drone.py MODEL.glb OUTDIR

The model's nose is +X, tail -X, up +Z. The camera looks at it from +Y (so the
art faces left, like the 2D cut-out) and the light is straight toward the camera
and up, symmetric left-right, so a drone turned 180 degrees matches its mirror
image and the game can flip frames for the other direction.

Clips, all 60 frames a second:
  Fly_Loop      the six fins on each side row together (quicker back than forward)
  Turn          a half turn about the vertical axis, nose left to nose right
  Sleep         settling: fins fold back under the shell, tail droops, nose dips; the last frame is asleep
  Stun_Loop     hooked: rolls and pitches, fins and tail thrash
Each fin swings about its own hinge (under its bracket); vertices near the hinge
barely move, so fins Meshy fused together bend instead of tearing.
Per frame it records where the lamps' midpoint (the beam's origin) and the eyes'
midpoint land in the picture.
"""
import bpy, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix

glb, OUT = sys.argv[-2], sys.argv[-1]
os.makedirs(OUT, exist_ok=True)
PPU = float(os.environ.get('PPU', '200'))      # picture px per model unit
CW, CH = int(os.environ.get('CW', '420')), int(os.environ.get('CH', '210'))
CAMZ = -0.02
LIGHT = Vector((0.0, 0.62, 0.78)).normalized()

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
ob.parent = None
bpy.context.view_layer.update()
me = ob.data
M0 = ob.matrix_world.copy()
rest = np.array([tuple(M0 @ v.co) for v in me.vertices])   # world rest positions
ob.matrix_world = Matrix.Identity(4)
n = len(rest)

# ---- regions ----
ZH, K = -0.155, 1.0                       # fin hinge height; fins run down and back at about 45 degrees
x, y, z = rest[:, 0], rest[:, 1], rest[:, 2]
finW = np.clip((ZH - z) / 0.03, 0, 1) * ((np.abs(y) > 0.08) & (x < 0.72) & (x > -0.32))
finW = finW * finW * (3 - 2 * finW)
TX, TZ = -0.55, -0.02                     # tail pivot (its collar)
tailW = np.clip((TX - x) / 0.06, 0, 1) * (np.abs(z - TZ) < 0.12)
lampM = (x > 0.75) & (z < -0.16)
LAMP = rest[lampM].mean(0) if lampM.any() else np.array([0.85, 0, -0.22])
LAMP[1] = 0.0
EYE = np.array([float(os.environ.get('EYEX', '0.86')), 0.0, float(os.environ.get('EYEZ', '-0.06'))])
print('LAMP', LAMP.round(3), 'fin verts', int((finW > 0).sum()), 'tail verts', int((tailW > 0).sum()))

def deform(fin, tail, finPhase=None):
    """fin: angle (rad) each fin turns about its hinge (- = tips swing back and up toward the tail);
    finPhase: optional per-vertex extra angle; tail: tail angle (+ = tip up)."""
    p = rest.copy()
    th = fin + (finPhase if finPhase is not None else 0)
    th = th * finW
    d = ZH - z                                   # depth below the hinge
    hx = x + K * d
    ux, uz = x - hx, z - ZH
    c, s = np.cos(th), np.sin(th)
    p[:, 0] = hx + ux * c - uz * s
    p[:, 2] = ZH + ux * s + uz * c
    ta = tail * tailW
    c, s = np.cos(ta), np.sin(ta)
    tx, tz = p[:, 0] - TX, p[:, 2] - TZ
    p[:, 0] = np.where(tailW > 0, TX + tx * c + tz * s, p[:, 0])
    p[:, 2] = np.where(tailW > 0, TZ - tx * s + tz * c, p[:, 2])
    me.vertices.foreach_set('co', p.ravel())
    me.update()

# ---- painted shading (the hero's): texture x a soft two-tone ramp on N.L ----
for mat in me.materials:
    nt = mat.node_tree; nd = nt.nodes; ln = nt.links
    bsdf = [q for q in nd if q.type == 'BSDF_PRINCIPLED'][0]
    src = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].links else None
    out = [q for q in nd if q.type == 'OUTPUT_MATERIAL'][0]
    em = nd.new('ShaderNodeEmission'); geo = nd.new('ShaderNodeNewGeometry')
    dot = nd.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = LIGHT
    ramp = nd.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements
    e[0].position = 0.30; e[0].color = (0.55, 0.55, 0.6, 1); e[1].position = 0.66; e[1].color = (1, 1, 1, 1)
    mapr = nd.new('ShaderNodeMapRange'); mapr.inputs[1].default_value = -1; mapr.inputs[2].default_value = 1
    mul = nd.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    if src: ln.new(src, mul.inputs[6])
    ln.new(geo.outputs['Normal'], dot.inputs[0]); ln.new(dot.outputs['Value'], mapr.inputs[0])
    ln.new(mapr.outputs[0], ramp.inputs[0]); ln.new(ramp.outputs[0], mul.inputs[7])
    ln.new(mul.outputs[2], em.inputs[0]); ln.new(em.outputs[0], out.inputs[0])

sc = bpy.context.scene
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = CW / PPU
cam.location = (0, 10, CAMZ); cam.rotation_euler = (math.radians(90), 0, math.radians(180))
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16
sc.cycles.use_denoising = False; r.film_transparent = True; r.filter_size = 1.0
r.resolution_x, r.resolution_y = CW, CH
sc.view_settings.view_transform = 'Standard'

def proj(pw):
    """world point -> picture px (camera at +Y looking -Y: screen right = -X)."""
    return [round(CW / 2 - pw[0] * PPU, 1), round(CH / 2 - (pw[2] - CAMZ) * PPU, 1)]

def body(yaw=0.0, pitch=0.0, roll=0.0, dz=0.0):
    m = Matrix.Translation((0, 0, dz)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'Y') @ Matrix.Rotation(roll, 4, 'X')
    ob.matrix_world = m
    return m

meta = {}
def clip(name, frames, loop):
    pts = []
    for i, (m, f) in enumerate(frames):
        m(); f()
        bpy.context.view_layer.update()
        W = ob.matrix_world
        pts.append({'lamp': proj(W @ Vector(LAMP)), 'eye': proj(W @ Vector(EYE))})
        r.filepath = os.path.join(OUT, name, f'{i:03d}.png')
        bpy.ops.render.render(write_still=True)
    meta[name] = {'n': len(frames), 'fps': 60, 'loop': loop, 'pts': pts}
    print('DONE', name, len(frames), flush=True)

ease = lambda t: t * t * (3 - 2 * t)
A = math.radians(16)
row = lambda t: A * (math.sin(2 * math.pi * t) + 0.25 * math.sin(4 * math.pi * t))
only = set(os.environ.get('ONLY', '').split(',')) - {''}

if not only or 'Fly_Loop' in only:
    N = 60
    clip('Fly_Loop', [(lambda: body(), (lambda t=i / N: deform(row(t), 0.03 * math.sin(2 * math.pi * t)))) for i in range(N)], True)
if not only or 'Turn' in only:
    N = 30
    clip('Turn', [((lambda u=ease(i / (N - 1)): body(yaw=math.pi * u, pitch=-0.08 * math.sin(math.pi * u))), (lambda: deform(0.0, 0.0))) for i in range(N)], False)
if not only or 'Sleep' in only:
    N = 45
    clip('Sleep', [((lambda u=ease(i / (N - 1)): body(pitch=0.10 * u, dz=-0.03 * u)), (lambda u=ease(i / (N - 1)): deform(-math.radians(42) * u, -math.radians(7) * u))) for i in range(N)], False)
if not only or 'Stun_Loop' in only:
    N = 60
    ph = (x + 0.3) * 9.0                          # fins thrash out of step
    clip('Stun_Loop', [((lambda t=i / N: body(roll=0.32 * math.sin(2 * math.pi * 2 * t), pitch=0.16 * math.sin(2 * math.pi * 3 * t + 1))),
                        (lambda t=i / N: deform(0.0, 0.2 * math.sin(2 * math.pi * 4 * t), np.radians(32) * np.sin(2 * np.pi * 4 * t + ph)))) for i in range(N)], True)

old = {}
mp = os.path.join(OUT, 'meta.json')
if os.path.exists(mp): old = json.load(open(mp))
old.update(meta); old['_cell'] = [CW, CH]
json.dump(old, open(mp, 'w'))
