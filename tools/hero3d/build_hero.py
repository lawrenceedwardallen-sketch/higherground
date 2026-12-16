# Builds the hero as a 3D model in Blender (run headless: python3 build_hero.py).
# She is made from shaped tubes and shells, softened with a subdivision
# pass, coloured flat (the game shades her), and exported as a GLB that the
# browser loads with three.js.
#
# Design from Law's art (next/art/characters/hero-side.png): hood up, a
# knee-length olive parka with a pocket flap and cuffs, dark trousers, tall
# yellow rubber boots with dark soles, a red-brown backpack with a flap and
# straps, a brown fringe under the hood.
#
# Blender axes: Z up, she faces -Y. Height about 1.6.
import math
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'hero.glb'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

COL = {
    'parka': (0.15, 0.19, 0.09), 'parkaDark': (0.1, 0.13, 0.06), 'trousers': (0.09, 0.075, 0.07),
    'boot': (0.62, 0.42, 0.06), 'sole': (0.07, 0.055, 0.04), 'pack': (0.36, 0.12, 0.06), 'packDark': (0.24, 0.08, 0.04),
    'skin': (0.86, 0.68, 0.56), 'hair': (0.2, 0.12, 0.08), 'eye': (0.05, 0.04, 0.04),
}
mats = {}
def mat(name):
    if name not in mats:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        r, g, bl = COL[name]
        b.inputs['Base Color'].default_value = (r, g, bl, 1)
        b.inputs['Roughness'].default_value = 0.9
        mats[name] = m
    return mats[name]

def new_obj(name, bm, material, smooth=True, subdiv=1):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.materials.append(mat(material))
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if subdiv:
        m = ob.modifiers.new('sub', 'SUBSURF'); m.levels = subdiv; m.render_levels = subdiv
    return ob

def ring_frame(d):
    d = d.normalized()
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    a = d.cross(up).normalized(); b = d.cross(a).normalized()
    return a, b

def tube(name, pts, material, segs=10, cap0=True, cap1=True, subdiv=1, squash=1.0):
    """pts: list of (x, y, z, r). Rings perpendicular to the path."""
    bm = bmesh.new(); rings = []
    for i, (x, y, z, r) in enumerate(pts):
        p = Vector((x, y, z))
        d = (Vector(pts[min(i + 1, len(pts) - 1)][:3]) - Vector(pts[max(i - 1, 0)][:3]))
        a, b = ring_frame(d)
        ring = [bm.verts.new(p + (a * math.cos(t) + b * math.sin(t) * squash) * r) for t in (2 * math.pi * k / segs for k in range(segs))]
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segs):
            bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
    if cap0: bm.faces.new(list(reversed(rings[0])))
    if cap1: bm.faces.new(rings[-1])
    return new_obj(name, bm, material, subdiv=subdiv)

def shell(name, prof, material, segs=16, cap0=True, cap1=False, subdiv=1):
    """A lathe of ellipses up Z: prof = [(z, rx, ry, cy)]."""
    bm = bmesh.new(); rings = []
    for z, rx, ry, cy in prof:
        rings.append([bm.verts.new((rx * math.sin(t), cy - ry * math.cos(t), z)) for t in (2 * math.pi * k / segs for k in range(segs))])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segs):
            bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
    if cap0: bm.faces.new(list(reversed(rings[0])))
    if cap1: bm.faces.new(rings[-1])
    return new_obj(name, bm, material, subdiv=subdiv)

def blob(name, center, radii, material, segs=12, rings=8, subdiv=0, cut=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2])) + Vector(center)
    if cut:
        doomed = [v for v in bm.verts if cut(v.co)]
        bmesh.ops.delete(bm, geom=doomed, context='VERTS')
    return new_obj(name, bm, material, subdiv=subdiv)

def box(name, center, size, material, bevel=0.01, subdiv=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(center)
    ob = new_obj(name, bm, material, smooth=False, subdiv=subdiv)
    if bevel:
        m = ob.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = 2
    return ob

parts = []
# Legs (trousers), hip to boot top.
for s in (-1, 1):
    parts.append(tube(f'leg{s}', [(s * 0.072, 0, 0.80, 0.066), (s * 0.07, 0, 0.62, 0.06), (s * 0.066, 0, 0.45, 0.05), (s * 0.064, 0, 0.36, 0.044)], 'trousers'))
    # Boot: a shaft flaring a little at the top, and the foot.
    parts.append(tube(f'bootShaft{s}', [(s * 0.064, 0, 0.06, 0.058), (s * 0.064, 0, 0.2, 0.056), (s * 0.064, 0, 0.36, 0.06), (s * 0.064, 0, 0.39, 0.066)], 'boot', cap1=False))
    parts.append(tube(f'bootFoot{s}', [(s * 0.064, 0.05, 0.055, 0.05), (s * 0.064, -0.02, 0.05, 0.058), (s * 0.064, -0.1, 0.045, 0.05), (s * 0.064, -0.15, 0.04, 0.036)], 'boot', squash=0.9))
    parts.append(box(f'sole{s}', (s * 0.064, -0.045, 0.012), (0.1, 0.24, 0.024), 'sole', bevel=0.008))

# The parka: a shell from the shoulders to just above the knee, flaring.
parts.append(shell('parka', [
    (0.56, 0.2, 0.15, 0.0), (0.62, 0.19, 0.145, 0.0), (0.78, 0.17, 0.13, 0.0), (0.92, 0.16, 0.12, 0.0),
    (1.06, 0.165, 0.12, 0.005), (1.16, 0.165, 0.115, 0.01), (1.23, 0.13, 0.1, 0.01), (1.27, 0.07, 0.07, 0.01)], 'parka', segs=18, cap0=False, cap1=True))
# Hem band and the front placket (zip line), a touch darker.
parts.append(shell('hem', [(0.555, 0.205, 0.153, 0.0), (0.585, 0.202, 0.151, 0.0)], 'parkaDark', segs=18, cap0=False, cap1=False, subdiv=1))
parts.append(box('placket', (0, -0.128, 0.9), (0.022, 0.012, 0.66), 'parkaDark', bevel=0.004))
for s in (-1, 1):
    parts.append(box(f'pocket{s}', (s * 0.12, -0.13, 0.74), (0.1, 0.012, 0.035), 'parkaDark', bevel=0.004))

# Sleeves: shoulder to cuff, hanging a little out from the body; hands.
for s in (-1, 1):
    parts.append(tube(f'sleeve{s}', [(s * 0.15, 0.0, 1.21, 0.06), (s * 0.2, 0.0, 1.12, 0.058), (s * 0.225, -0.01, 0.95, 0.052), (s * 0.235, -0.02, 0.8, 0.05), (s * 0.24, -0.025, 0.74, 0.052)], 'parka'))
    parts.append(tube(f'cuff{s}', [(s * 0.24, -0.025, 0.75, 0.054), (s * 0.241, -0.026, 0.72, 0.054)], 'parkaDark', subdiv=1))
    parts.append(blob(f'hand{s}', (s * 0.242, -0.03, 0.675), (0.03, 0.034, 0.05), 'skin', subdiv=1))

# Head, face, fringe.
parts.append(blob('head', (0, -0.01, 1.42), (0.105, 0.11, 0.12), 'skin', segs=16, rings=10, subdiv=1))
parts.append(blob('neck', (0, 0.0, 1.29), (0.045, 0.045, 0.05), 'skin', subdiv=1))
for s in (-1, 1):
    parts.append(blob(f'eye{s}', (s * 0.042, -0.112, 1.425), (0.014, 0.006, 0.02), 'eye', segs=8, rings=6))
parts.append(blob('fringe', (0, -0.035, 1.5), (0.112, 0.1, 0.07), 'hair', segs=14, rings=8, subdiv=1,
                  cut=lambda c: c.z < 1.465 and c.y > -0.11 or c.z < 1.43))
# Hood: a shell around the head, open at the face, gathered at the back.
def hood_cut(c):
    return c.y < -0.06 and c.z < 1.53 and c.z > 1.25
hood = blob('hood', (0, 0.03, 1.455), (0.15, 0.165, 0.185), 'parka', segs=22, rings=14, subdiv=1, cut=hood_cut)
# Peak: pull the top-back up and back into the soft point of a parka hood.
for v in hood.data.vertices:
    c = v.co
    if c.z > 1.5 and c.y > 0.0:
        k = min(1.0, (c.z - 1.5) / 0.14) * min(1.0, c.y / 0.17)
        c.z += 0.05 * k; c.y += 0.035 * k
    if c.y < -0.04 and c.z >= 1.53:   # the brim leans forward over the brow
        c.y -= 0.02
sol = hood.modifiers.new('thick', 'SOLIDIFY'); sol.thickness = 0.014; sol.offset = 1
parts.append(hood)

# Backpack: a rounded box with a flap and two straps.
parts.append(box('pack', (0, 0.185, 1.0), (0.25, 0.13, 0.32), 'pack', bevel=0.04))
parts.append(box('flap', (0, 0.19, 1.115), (0.255, 0.138, 0.12), 'packDark', bevel=0.03))
parts.append(box('packPocket', (0, 0.255, 0.93), (0.15, 0.02, 0.1), 'packDark', bevel=0.012))
for s in (-1, 1):
    parts.append(tube(f'strap{s}', [(s * 0.085, 0.13, 1.14, 0.014), (s * 0.095, 0.05, 1.235, 0.014), (s * 0.1, -0.06, 1.21, 0.014), (s * 0.11, -0.125, 1.08, 0.014), (s * 0.12, -0.125, 0.95, 0.014)], 'packDark', segs=6, subdiv=0, squash=0.45))

# Apply modifiers and export.
bpy.ops.object.select_all(action='DESELECT')
for ob in parts: ob.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
tris = 0
deps = bpy.context.evaluated_depsgraph_get()
for ob in parts:
    me = ob.evaluated_get(deps).to_mesh(); me.calc_loop_triangles(); tris += len(me.loop_triangles)
print(f'wrote {OUT}: {len(parts)} parts, {tris} triangles')
