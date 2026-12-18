"""Higher Ground hero: dress the Quaternius base character, render side-view
sprite frames. Usage: python3 -I build_sprites.py <out_dir> <mode> [anims...]
mode: still (a few poses into one sheet) | anim (frames per animation)."""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector, Matrix

X = os.environ.get("QUATERNIUS", "/tmp/q/x").rstrip("/") + "/"
OUT = sys.argv[1]; MODE = sys.argv[2]; ANIMS = sys.argv[3:]
os.makedirs(OUT, exist_ok=True)

PX_PER_M = 84.7          # 1.77 m tall -> ~150 px
CELL_W, CELL_H = 160, 200
GROUND_PX = 14           # feet this far above the cell bottom

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]

COL = dict(coat='#5f6b3a', coat2='#4f5a30', pants='#3b2f2a', boot='#c9a13a', sole='#3a2e24',
           skin='#e2b48f', hair='#3a2618', pack='#9a4a32', strap='#7a3826', eye='#20160f')
LIGHT = Vector((-0.55, -0.45, 0.70)).normalized()   # toward camera (-X), her front (-Y), up

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def cel(name, hexcol, shade=0.60, mid=0.82):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; n = nt.nodes; l = nt.links
    for x in list(n): n.remove(x)
    out = n.new('ShaderNodeOutputMaterial'); em = n.new('ShaderNodeEmission')
    geo = n.new('ShaderNodeNewGeometry'); dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = LIGHT
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'
    e = ramp.color_ramp.elements
    e[0].position = 0.0; e[0].color = (shade, shade, shade, 1)
    e[1].position = 0.52; e[1].color = (1, 1, 1, 1)
    mm = e.new(0.30); mm.color = (mid, mid, mid, 1)
    mapr = n.new('ShaderNodeMapRange'); mapr.inputs[1].default_value = -1; mapr.inputs[2].default_value = 1
    mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    mul.inputs[6].default_value = srgb(hexcol)
    l.new(geo.outputs['Normal'], dot.inputs[0]); l.new(dot.outputs['Value'], mapr.inputs[0])
    l.new(mapr.outputs[0], ramp.inputs[0]); l.new(ramp.outputs[0], mul.inputs[7])
    l.new(mul.outputs[2], em.inputs[0]); l.new(em.outputs[0], out.inputs[0])
    return m

MAT = {k: cel(k, v) for k, v in COL.items()}
MAT['eye'] = cel('eye', COL['eye'], 1, 1)

# ---------- character ----------
bpy.ops.import_scene.gltf(filepath=X + "Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Female_FullBody.gltf")
arm = bpy.data.objects['Armature']; body = bpy.data.objects['Superhero_Female']
bpy.data.objects.remove(bpy.data.objects['Icosphere'])
for nm in ('Eyes',): bpy.data.objects[nm].data.materials.clear(); bpy.data.objects[nm].data.materials.append(MAT['eye'])
bpy.data.objects['Eyebrows'].data.materials.clear(); bpy.data.objects['Eyebrows'].data.materials.append(MAT['hair'])

def dominant(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    dom = []
    for v in obj.data.vertices:
        best = max(v.groups, key=lambda g: g.weight, default=None)
        dom.append(names[best.group] if best else '')
    return dom

SKIN = lambda b: b in ('Head', 'neck_01') or b.startswith(('hand', 'index', 'middle', 'pinky', 'ring', 'thumb'))
BOOT_TOP = 0.40

def region(b, z):
    if SKIN(b): return 'skin'
    if b.startswith(('foot', 'ball')): return 'boot' if z > 0.025 else 'sole'
    if b.startswith(('calf', 'thigh')): return 'boot' if z < BOOT_TOP else ('coat' if z > 0.70 else 'pants')
    return 'coat'

def assign_regions(obj, fn):
    me = obj.data; me.materials.clear()
    keys = list(COL.keys())
    for k in keys: me.materials.append(MAT[k])
    dom = dominant(obj)
    for p in me.polygons:
        z = sum(me.vertices[i].co.z for i in p.vertices) / len(p.vertices)
        b = max((dom[i] for i in p.vertices), key=[dom[i] for i in p.vertices].count)
        p.material_index = keys.index(fn(b, z))

assign_regions(body, region)

def shell(src, name, keep, push, mat, extra=None):
    """A copy of part of the body, pushed out along its normals: it keeps the
    skin weights, so it deforms with the skeleton like clothing."""
    o = src.copy(); o.data = src.data.copy(); o.name = name
    sc.collection.objects.link(o)
    dom = dominant(o)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    kill = [v for v in bm.verts if not keep(dom[v.index], v.co)]
    for v in bm.verts:
        d = push(dom[v.index], v.co) if v not in kill else 0
        v.co += v.normal * d
        if extra and v not in kill: extra(dom[v.index], v)
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(o.data); bm.free()
    o.data.materials.clear(); o.data.materials.append(MAT[mat])
    for p in o.data.polygons: p.material_index = 0
    return o

COAT_B = ('spine', 'clavicle', 'upperarm', 'lowerarm', 'pelvis', 'thigh')
coat = shell(body, 'Coat',
             keep=lambda b, c: b.startswith(COAT_B) and (not b.startswith('thigh') or c.z > 0.80) and not (b.startswith('lowerarm') and abs(c.x) > 0.60),
             push=lambda b, c: 0.022 if b.startswith(('upperarm', 'lowerarm')) else 0.030, mat='coat',
             extra=lambda b, v: setattr(v.co, 'y', max(v.co.y, -0.09)) if (v.co.z > 1.0 and abs(v.co.x) < 0.2) else None)

def hood_extra(b, v):
    if v.co.z > 1.62: v.co.y += (v.co.z - 1.62) * 0.35; v.co.z += (v.co.z - 1.62) * 0.25   # a peak back and up
hood = shell(body, 'Hood',
             keep=lambda b, c: b in ('Head', 'neck_01', 'spine_03') and c.z > 1.40 and not (c.y < -0.015 and c.z > 1.50) and abs(c.x) < 0.14,
             push=lambda b, c: 0.045 if c.z > 1.50 else 0.034, mat='coat', extra=hood_extra)
for o in (coat, hood):
    o.modifiers.new('solid', 'SOLIDIFY').thickness = 0.008

# Coat skirt: a flared tube from the waist to mid-thigh, weighted between the
# pelvis and whichever thigh it covers.
def skirt():
    me = bpy.data.meshes.new('Skirt'); bm = bmesh.new()
    rings, seg = 6, 28; z0, z1 = 1.00, 0.68
    rows = []
    for r in range(rings):
        t = r / (rings - 1); z = z0 + (z1 - z0) * t
        rx, ry = 0.185 + 0.04 * t, 0.145 + 0.035 * t
        rows.append([bm.verts.new((rx * math.cos(2 * math.pi * i / seg), 0.03 + ry * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for r in range(rings - 1):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('Skirt', me); sc.collection.objects.link(o)
    me.materials.append(MAT['coat'])
    gp, gl, gr = (o.vertex_groups.new(name=n) for n in ('pelvis', 'thigh_l', 'thigh_r'))
    for v in me.vertices:
        t = (z0 - v.co.z) / (z0 - z1)
        side = max(0.0, min(1.0, 0.5 + v.co.x / 0.08))   # +x is her left
        wl = t * 0.9 * side; wr = t * 0.9 * (1 - side)
        gp.add([v.index], 1 - t * 0.9, 'REPLACE'); gl.add([v.index], wl, 'REPLACE'); gr.add([v.index], wr, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('arm', 'ARMATURE'); md.object = arm
    o.modifiers.new('solid', 'SOLIDIFY').thickness = 0.008
    return o
skirt()

# Hair, under the hood.
n0 = set(bpy.data.objects.keys())
bpy.ops.import_scene.gltf(filepath=X + "Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_SimpleParted.gltf")
for nm in set(bpy.data.objects.keys()) - n0:
    o = bpy.data.objects[nm]
    if o.type == 'MESH':
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        for md in list(o.modifiers): o.modifiers.remove(md)
        o.vertex_groups.clear(); g = o.vertex_groups.new(name='Head'); g.add(list(range(len(o.data.vertices))), 1, 'REPLACE')
        o.parent = arm; md = o.modifiers.new('arm', 'ARMATURE'); md.object = arm
        o.data.materials.clear(); o.data.materials.append(MAT['hair'])
for nm in set(bpy.data.objects.keys()) - n0:
    o = bpy.data.objects.get(nm)
    if o and o.type != 'MESH': bpy.data.objects.remove(o)

# Backpack: rounded box on her back, riding the upper spine.
def rbox(name, size, loc, mat, bevel=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 3
    o.data.materials.append(MAT[mat])
    mw = o.matrix_world.copy()
    o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = 'spine_03'; o.matrix_world = mw
    return o
rbox('Pack', (0.24, 0.13, 0.30), (0, 0.215, 1.20), 'pack', 0.04)
rbox('PackFlap', (0.25, 0.06, 0.12), (0, 0.225, 1.33), 'strap', 0.025)
rbox('PackPocket', (0.17, 0.05, 0.12), (0, 0.29, 1.13), 'strap', 0.02)
for sx in (-0.09, 0.09):   # straps over the shoulders
    rbox('Strap', (0.035, 0.30, 0.025), (sx, 0.02, 1.43), 'strap', 0.008)

# ---------- animations ----------
# The libraries' skeleton has the same bones as hers but different rest
# proportions, so poses are retargeted: each bone takes the source bone's
# world-space turn away from its rest, applied to her own rest; bone lengths
# stay hers. Only the pelvis moves, scaled to her leg length.
def grab(imp, path):
    n0 = set(bpy.data.objects.keys()); imp(filepath=path)
    new = [bpy.data.objects[n] for n in set(bpy.data.objects.keys()) - n0]
    rig = [o for o in new if o.type == 'ARMATURE'][0]
    for o in new:
        if o is not rig: o.hide_render = True
    rig.hide_render = True
    return rig
SRC = {'ual1': grab(bpy.ops.import_scene.fbx, X + "Animation Library[Standard]/Unreal Engine/AL_Standard.fbx"),
       'ual2': grab(bpy.ops.import_scene.gltf, X + "Universal Animation Library 2 [Standard]/Unreal-Godot/UAL2_Standard.glb")}
def find_action(name):
    for a in bpy.data.actions:
        if a.name == name or a.name.endswith('|' + name):
            src = SRC['ual1'] if a.name.startswith('Rig|') else SRC['ual2']
            return a, src
    raise KeyError(name)
ORDER = []
def walk(b):
    ORDER.append(b.name)
    for ch in b.children: walk(ch)
walk([b for b in arm.data.bones if not b.parent][0])

def play(name, frame):
    a, src = find_action(name)
    ad = src.animation_data or src.animation_data_create()
    if ad.action != a:
        ad.action = a
        if a.slots: ad.action_slot = a.slots[0]
    sc.frame_set(int(frame), subframe=frame - int(frame))
    sb = src.data.bones; cb = arm.data.bones
    k = cb['pelvis'].head_local.z / sb['pelvis'].head_local.z
    M = {}
    for n in ORDER:
        b = cb[n]; pb = arm.pose.bones[n]; sp = src.pose.bones.get(n)
        rc = b.matrix_local.to_3x3()
        if sp:
            rot = sp.matrix.to_3x3() @ sb[n].matrix_local.to_3x3().inverted() @ rc
        else:
            rot = (M[b.parent.name].to_3x3() @ (b.parent.matrix_local.to_3x3().inverted() @ rc)) if b.parent else rc
        if b.parent:
            off = b.parent.matrix_local.inverted() @ b.matrix_local
            head = (M[b.parent.name] @ off).translation
            if n == 'pelvis' and sp: head = sp.matrix.translation * k
        else:
            head = b.head_local.copy()
        m = rot.to_4x4(); m.translation = head; M[n] = m
        rel = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local
        par = M[b.parent.name] if b.parent else Matrix()
        pb.matrix_basis = rel.inverted() @ par.inverted() @ m
    bpy.context.view_layer.update()

# ---------- render ----------
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'
cam.ortho_scale = CELL_H / PX_PER_M
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cz = (CELL_H / 2 - GROUND_PX) / PX_PER_M
co.location = (-10, 0, cz); co.rotation_euler = (math.radians(90), 0, math.radians(-90))
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12
sc.cycles.use_denoising = False; r.film_transparent = True; r.filter_size = 1.0
r.resolution_x, r.resolution_y, r.resolution_percentage = CELL_W, CELL_H, 100
sc.view_settings.view_transform = 'Standard'
r.use_freestyle = True; r.line_thickness_mode = 'ABSOLUTE'; r.line_thickness = 1.0
fs = sc.view_layers[0].freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new('L')
ls.linestyle = ls.linestyle or bpy.data.linestyles.new('LS')
ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = False; ls.select_crease = False
ls.linestyle.color = srgb('#1c140e')[:3]; ls.linestyle.thickness = 1.0
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'

def shot(path):
    r.filepath = path; bpy.ops.render.render(write_still=True)

meta = {'pxPerM': PX_PER_M, 'cellW': CELL_W, 'cellH': CELL_H, 'groundPx': GROUND_PX, 'anims': {}}
if MODE == 'still':
    for i, (nm, f) in enumerate(ANIMS and [a.split(':') for a in ANIMS] or [('Idle_Loop', '0'), ('Jog_Fwd_Loop', '5'), ('Jump_Loop', '10')]):
        play(nm, float(f)); shot(f"{OUT}/still_{i}.png")
else:
    RATE = {'Idle_Loop': 12, 'Jump_Loop': 12}
    for nm in ANIMS:
        a, _src = find_action(nm); f0, f1 = a.frame_range
        fps = RATE.get(nm, 24); n = max(1, round((f1 - f0) / 24 * fps)); loop = nm.endswith('Loop')
        frames = [f0 + (f1 - f0) * i / (n if loop else max(1, n - 1)) for i in range(n)]
        os.makedirs(f"{OUT}/{nm}", exist_ok=True)
        feet = []
        for i, f in enumerate(frames):
            play(nm, f)
            feet.append([list((arm.matrix_world @ arm.pose.bones[b].tail)[1:]) for b in ('ball_l', 'ball_r')])
            if not os.environ.get('NORENDER'): shot(f"{OUT}/{nm}/{i:03d}.png")
        meta['anims'][nm] = {'frames': n, 'fps': fps, 'loop': loop, 'feet': feet}
        print('DONE', nm, n, flush=True)
    json.dump(meta, open(f"{OUT}/meta.json", 'w'), indent=1)
