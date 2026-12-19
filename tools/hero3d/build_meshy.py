"""Higher Ground hero: the Meshy model of Law's turnaround (rigged on the UE5
mannequin skeleton), moved by the Quaternius clips, rendered side-on into
sprite frames. Usage: HERO_GLB=... python3 -I build_meshy.py <out_dir> <mode> [anims...]
mode: still (Anim:frame poses) | anim (frames per animation)."""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector, Matrix

X = os.environ.get("QUATERNIUS", "/tmp/q/x").rstrip("/") + "/"
OUT = sys.argv[1]; MODE = sys.argv[2]; ANIMS = sys.argv[3:]
os.makedirs(OUT, exist_ok=True)

PX_PER_M = 84.7          # 1.77 m tall -> ~150 px
CELL_W, CELL_H = 200, 260  # room for arms overhead and hanging legs; packing crops to what's used
GROUND_PX = 40           # feet this far above the cell bottom
# SCALE=2: the same framing at twice the pixels (the close-up sheets: pack_close.py); the cell coordinates in
# meta.json are then twice the normal ones.
SCALE = float(os.environ.get('SCALE', '1'))
PX_PER_M *= SCALE; CELL_W, CELL_H, GROUND_PX = round(CELL_W * SCALE), round(CELL_H * SCALE), round(GROUND_PX * SCALE)
LIGHT = Vector((-0.55, -0.45, 0.70)).normalized()   # toward camera (-X), her front (-Y), up
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


# ---------- character: the Meshy model of Law's turnaround ----------
HERO = os.environ.get('HERO_GLB', '/tmp/hero/dl/hero_rigged.glb')
bpy.ops.import_scene.gltf(filepath=HERO)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not o.parent: bpy.data.objects.remove(o)   # the importer's bone-shape sphere
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
body = [o for o in bpy.data.objects if o.type == 'MESH'][0]
TONE = float(os.environ.get('TONE', '0.62'))
DOTS = []   # the shading's light direction, turned with the camera
def painted(mat):
    """Her own painted texture, lit flat and soft: a lit side and a shade
    side with a soft edge between, so she sits with the painted world."""
    nt = mat.node_tree; n = nt.nodes; l = nt.links
    bsdf = [x for x in n if x.type == 'BSDF_PRINCIPLED'][0]
    src = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].links else None
    out = [x for x in n if x.type == 'OUTPUT_MATERIAL'][0]
    em = n.new('ShaderNodeEmission'); geo = n.new('ShaderNodeNewGeometry')
    dot = n.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'; dot.inputs[1].default_value = LIGHT; DOTS.append(dot)
    ramp = n.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements
    e[0].position = 0.30; e[0].color = (TONE, TONE, TONE, 1); e[1].position = 0.62; e[1].color = (1, 1, 1, 1)
    mapr = n.new('ShaderNodeMapRange'); mapr.inputs[1].default_value = -1; mapr.inputs[2].default_value = 1
    mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    if src: l.new(src, mul.inputs[6])
    l.new(geo.outputs['Normal'], dot.inputs[0]); l.new(dot.outputs['Value'], mapr.inputs[0])
    l.new(mapr.outputs[0], ramp.inputs[0]); l.new(ramp.outputs[0], mul.inputs[7])
    l.new(mul.outputs[2], em.inputs[0]); l.new(em.outputs[0], out.inputs[0])
for m in body.data.materials: painted(m)
BONE_MAP = {'head': 'Head'}        # her bone -> the libraries' bone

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
# Clips made by Meshy on her own rig (animate_model): same skeleton, so they
# play straight onto her. Given on the command line as Name=/path/to/clip.glb.
NATIVE = {}
def native(name, path):
    n0 = set(bpy.data.actions.keys()); o0 = set(bpy.data.objects.keys())
    bpy.ops.import_scene.gltf(filepath=path)
    for nm in set(bpy.data.objects.keys()) - o0: bpy.data.objects[nm].hide_render = True
    acts = [bpy.data.actions[k] for k in set(bpy.data.actions.keys()) - n0]
    NATIVE[name] = max(acts, key=lambda a: a.frame_range[1] - a.frame_range[0])
ORDER = []
# Each bone is aimed along the joint-to-joint line the source bone makes (her
# bones and the library's point different ways inside Blender, so bone axes
# can't be compared); the head follows its neck.
CHAIN = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head',
         'clavicle_l': 'upperarm_l', 'upperarm_l': 'lowerarm_l', 'lowerarm_l': 'hand_l', 'thigh_l': 'calf_l', 'calf_l': 'foot_l', 'foot_l': 'ball_l',
         'clavicle_r': 'upperarm_r', 'upperarm_r': 'lowerarm_r', 'lowerarm_r': 'hand_r', 'thigh_r': 'calf_r', 'calf_r': 'foot_r', 'foot_r': 'ball_r'}
SWING = {}
AIM_ON = bool(os.environ.get('AIM'))
HEAD_UP = float(os.environ.get('HEAD_UP', '14'))
LIFT = {'neck_01': 0.5, 'head': 1.0}
def walk(b):
    ORDER.append(b.name)
    for ch in b.children: walk(ch)
walk([b for b in arm.data.bones if not b.parent][0])

DRIFT = {}
CENTRE = {}
PIN = set(os.environ.get('PIN', '').split(',')) - {''}
INPLACE = set(os.environ.get('INPLACE', '').split(',')) - {''}
def pelvis_at(a, f):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = a
    if a.slots: ad.action_slot = a.slots[0]
    sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update()
    return arm.matrix_world @ arm.pose.bones['pelvis'].head
def play(name, frame):
    if name in NATIVE:
        a = NATIVE[name]; f0, f1 = a.frame_range
        arm.location = (0, 0, 0)
        if name.endswith('Loop') and name not in DRIFT:   # a loop stays in place: take out its climb
            DRIFT[name] = pelvis_at(a, f1) - pelvis_at(a, f0)
        if name not in CENTRE:   # centre the clip's average hip on her standing hip, so climbs and hangs stay in frame
            ps = [pelvis_at(a, f0 + (f1 - f0) * i / 8) for i in range(9)]
            if name in DRIFT: ps = [p - DRIFT[name] * (i / 8) for i, p in enumerate(ps)]
            mean = sum(ps, Vector()) / len(ps); CENTRE[name] = Vector((0, -mean.y, arm.data.bones['pelvis'].head_local.z - mean.z))
        p = pelvis_at(a, frame)
        loc = CENTRE[name].copy()
        if name in PIN: loc.y = -p.y   # travel along the ground taken out frame by frame: the game moves her
        if name in DRIFT: loc -= DRIFT[name] * ((frame - f0) / max(1e-6, f1 - f0))
        arm.location = loc
        bpy.context.view_layer.update(); return
    arm.animation_data_clear() if arm.animation_data and arm.animation_data.action else None
    arm.location = (0, 0, 0)
    a, src = find_action(name)
    SWING.clear()
    drift = None
    if name in INPLACE:   # a root-motion clip held in place: the game moves her
        if name not in DRIFT:
            f0, f1 = a.frame_range; ad0 = src.animation_data or src.animation_data_create(); ad0.action = a
            if a.slots: ad0.action_slot = a.slots[0]
            sc.frame_set(int(f0)); p0 = src.pose.bones['pelvis'].matrix.translation.copy()
            sc.frame_set(int(f1)); p1 = src.pose.bones['pelvis'].matrix.translation.copy()
            DRIFT[name] = (p0, p1, f0, f1)
        p0, p1, f0, f1 = DRIFT[name]; u = (frame - f0) / max(1e-6, f1 - f0)
        drift = (p1 - p0) * u; drift.z = 0 if os.environ.get('KEEP_RISE') else drift.z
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
        sn = BONE_MAP.get(n, n); sp = src.pose.bones.get(sn)
        if sp:
            rot = sp.matrix.to_3x3() @ sb[sn].matrix_local.to_3x3().inverted() @ rc
            # The libraries' rest pose leans a little differently from hers, so
            # the turn-from-rest above can tip her over; point the bone along the
            # source bone's actual direction instead, keeping the twist.
            ch = CHAIN.get(n)
            if AIM_ON and ch and src.pose.bones.get(BONE_MAP.get(ch, ch)):
                ys = src.pose.bones[BONE_MAP.get(ch, ch)].head - sp.head
                yd = rot @ (rc.inverted() @ (cb[ch].head_local - b.head_local))
                sw = yd.rotation_difference(ys).to_matrix(); rot = sw @ rot; SWING[n] = sw
            elif AIM_ON and n == 'head' and 'neck_01' in SWING:
                rot = SWING['neck_01'] @ rot
            if n in LIFT:   # the clips carry her head lower than the drawings do
                rot = Matrix.Rotation(-math.radians(HEAD_UP * LIFT[n]), 3, 'X') @ rot
        else:
            rot = (M[b.parent.name].to_3x3() @ (b.parent.matrix_local.to_3x3().inverted() @ rc)) if b.parent else rc
        if b.parent:
            off = b.parent.matrix_local.inverted() @ b.matrix_local
            head = (M[b.parent.name] @ off).translation
            if n == 'pelvis' and sp: head = (sp.matrix.translation - (drift if drift is not None else Vector())) * k
        else:
            head = (sp.matrix.translation - (drift if drift is not None else Vector())) * k if (n == 'pelvis' and sp) else b.head_local.copy()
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
def view(which):
    """side: her right profile, facing screen right. back: from behind (a
    ladder, rungs toward us): her back to us, her right on the right."""
    if which == 'back':
        co.location = (0, 10, cz); co.rotation_euler = (math.radians(90), 0, math.radians(180)); L = Vector((-0.35, 0.6, 0.7)).normalized()
    else:
        co.location = (-10, 0, cz); co.rotation_euler = (math.radians(90), 0, math.radians(-90)); L = LIGHT
    for d in DOTS: d.inputs[1].default_value = L
    return which
VIEW = {}
view('side')
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12
sc.cycles.use_denoising = False; r.film_transparent = True; r.filter_size = 1.0
r.resolution_x, r.resolution_y, r.resolution_percentage = CELL_W, CELL_H, 100
sc.view_settings.view_transform = 'Standard'
r.use_freestyle = bool(os.environ.get('OUTLINE')); r.line_thickness_mode = 'ABSOLUTE'; r.line_thickness = 1.0
fs = sc.view_layers[0].freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new('L')
ls.linestyle = ls.linestyle or bpy.data.linestyles.new('LS')
ls.select_by_visibility = True; ls.select_silhouette = True; ls.select_border = False; ls.select_crease = False
ls.linestyle.color = srgb('#1c140e')[:3]; ls.linestyle.thickness = 1.0
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'

def shot(path):
    r.filepath = path; bpy.ops.render.render(write_still=True)

meta = {'pxPerM': PX_PER_M, 'cellW': CELL_W, 'cellH': CELL_H, 'groundPx': GROUND_PX, 'anims': {}}
if MODE == 'rest':
    play('Idle_Loop', 0)
    for b in ('spine_03','neck_01','head'):
        pb = arm.pose.bones[b]; y = pb.matrix.to_3x3() @ Vector((0,1,0)); r = arm.data.bones[b].matrix_local.to_3x3() @ Vector((0,1,0)); print('DIR', b, [round(x,3) for x in y], 'rest', [round(x,3) for x in r], flush=True)
    shot(f"{OUT}/rest.png")
    for nm in ('Idle_Loop',):
        play(nm, 0)
        for b in ('pelvis','spine_03','neck_01','head','upperarm_l'):
            pb = arm.pose.bones[b]; print('POSE', b, [round(x,3) for x in pb.matrix.to_euler()], flush=True)
        src = find_action(nm)[1]
        for b in ('pelvis','spine_03','neck_01','Head','upperarm_l'):
            pb = src.pose.bones[b]; print('SRC', b, [round(x,3) for x in pb.matrix.to_euler()], [round(x,3) for x in (pb.matrix.to_3x3() @ src.data.bones[b].matrix_local.to_3x3().inverted()).to_euler()], flush=True)
elif MODE == 'still':
    for i, (nm, f) in enumerate(ANIMS and [a.split(':') for a in ANIMS] or [('Idle_Loop', '0'), ('Jog_Fwd_Loop', '5'), ('Jump_Loop', '10')]):
        play(nm, float(f)); shot(f"{OUT}/still_{i}.png")
else:
    # A point's pixel in the cell: the camera looks along +X, her front (-Y) to the right.
    px = lambda v: [round(CELL_W / 2 - (v.x if CUR[0] == 'back' else v.y) * PX_PER_M, 1), round(CELL_H - GROUND_PX - v.z * PX_PER_M, 1)]
    CUR = ['side']
    for i, nm in enumerate(ANIMS):
        if '=' in nm: name, path = nm.split('=', 1); native(name.split('@')[0], path); ANIMS[i] = name
    for i, nm in enumerate(ANIMS):   # Name@back: seen from behind
        nm = nm.split('=')[0]
        if '@' in nm: base_, v = nm.split('@'); VIEW[base_] = v; ANIMS[i] = base_
        else: ANIMS[i] = nm
    print('FPS', sc.render.fps, flush=True)
    # Frames per 24 of the library's frames: the runs are sampled at 48 (60 a
    # second played back) so they don't judder on a 60 Hz screen.
    RATE = {}   # every clip at 48 per 24 of the library's: 60 frames a second (Law: everything 60 fps)
    ALL = os.environ.get('RATE')   # RATE=24: every clip at half that (the close-up sheets: the idle clips at 30 a second)
    if ALL: RATE = {nm: float(ALL) for nm in ANIMS}
    for nm in ANIMS:
        a = NATIVE[nm] if nm in NATIVE else find_action(nm)[0]; f0, f1 = a.frame_range
        fps = RATE.get(nm, 48); CUR[0] = view(VIEW.get(nm, 'side')); n = max(1, round((f1 - f0) / 24 * fps)); loop = nm.endswith('Loop')
        frames = [f0 + (f1 - f0) * i / (n if loop else max(1, n - 1)) for i in range(n)]
        os.makedirs(f"{OUT}/{nm}", exist_ok=True)
        feet = []; pts = {'pelvis': [], 'hands': [], 'head': []}
        for i, f in enumerate(frames):
            play(nm, f)
            feet.append([list((arm.matrix_world @ arm.pose.bones[b].tail)[1:]) for b in ('ball_l', 'ball_r')])
            W = lambda b, end='head': arm.matrix_world @ getattr(arm.pose.bones[b], end)
            hand = (W('hand_l') + W('hand_r')) / 2
            pts['pelvis'].append(px(W('pelvis'))); pts['hands'].append(px(hand)); pts['head'].append(px(W('head')))
            if not os.environ.get('NORENDER'): shot(f"{OUT}/{nm}/{i:03d}.png")
        meta['anims'][nm] = {'frames': n, 'fps': fps, 'loop': loop, 'feet': feet, 'pts': pts}
        print('DONE', nm, n, flush=True)
    json.dump(meta, open(f"{OUT}/meta.json", 'w'), indent=1)
