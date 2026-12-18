"""Builds the Earth street props (procedural, MIT) and exports public/models/street.glb.

Run:  blender --background --factory-startup --python blender/build_street.py -- public/models [preview_dir]

The look is the urban anime street of the game's art direction (docs/EARTH_ART_DIRECTION.md): chunky, bevelled
shapes, clean flat colour blocks, a few small readable details (bolts, bands, stickers), slightly exaggerated
proportions. No textures: every part is one flat colour, and the game bakes the colours into vertex colours.

Conventions (Blender space): front = -Y, up = +Z, right = +X (glTF: front +Z, up +Y in three.js).
Each asset is an empty named `asset_<name>` with its mesh parts as children. Material names say how the game
treats a part:  `T_...` is tinted per instance (a car's paint, a tree's leaves),  `G_...` glows (lamps, the vending
machine's display, signal lights),  anything else keeps its colour. An empty `crown` inside an asset marks the
centre its foliage normals point away from (soft, blob-shaded crowns).
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- materials (display sRGB in, linear stored)
_mats = {}


def lin(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def mat(name, rgb):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    c = lin(rgb) + (1.0,)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = 0.6
    if name.startswith('G_'):
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = 1.0
    m.diffuse_color = c  # the workbench preview colour
    _mats[name] = m
    return m


# a small shared palette, in display colour
C = {
    'white': (0.94, 0.94, 0.92), 'offwhite': (0.88, 0.87, 0.83), 'grey': (0.62, 0.63, 0.64), 'midgrey': (0.45, 0.46, 0.48),
    'dark': (0.2, 0.21, 0.23), 'black': (0.09, 0.09, 0.1), 'conc': (0.7, 0.69, 0.66), 'steel': (0.55, 0.58, 0.6),
    'greenpaint': (0.22, 0.3, 0.28), 'orange': (1.0, 0.45, 0.1), 'yellow': (1.0, 0.82, 0.12), 'red': (0.86, 0.16, 0.16),
    'wood': (0.55, 0.42, 0.32), 'darkwood': (0.34, 0.26, 0.2), 'chalk': (0.14, 0.2, 0.17), 'soil': (0.3, 0.22, 0.16),
    'blue': (0.16, 0.42, 0.82), 'bark': (0.42, 0.31, 0.23), 'rubber': (0.13, 0.13, 0.14), 'glassdk': (0.16, 0.19, 0.24),
}


def M(key_or_rgb, prefix=''):
    if isinstance(key_or_rgb, str):
        return mat(prefix + key_or_rgb, C[key_or_rgb])
    return mat(prefix + 'c_%02x%02x%02x' % tuple(int(v * 255) for v in key_or_rgb), key_or_rgb)


# ---------------------------------------------------------------- primitives
def _finish(o, parent, material, bevel=0.0, smooth=False, segs=2):
    o.data.materials.clear()
    o.data.materials.append(material)
    o.parent = parent
    if bevel > 0:
        md = o.modifiers.new('bevel', 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(40)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(parent, material, size, loc, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, parent, material, bevel)


def cyl(parent, material, r, h, loc, rot=(0, 0, 0), verts=12, r2=None, smooth=True, bevel=0.0, cap=True):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot, end_fill_type='NGON' if cap else 'NOTHING')
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot, end_fill_type='NGON' if cap else 'NOTHING')
    o = _finish(bpy.context.object, parent, material, bevel, smooth)
    if smooth:  # keep the caps flat: only the sides are smooth
        for p in o.data.polygons:
            p.use_smooth = abs(p.normal.z) < 0.7 if rot == (0, 0, 0) else p.use_smooth
    return o


def ball(parent, material, r, loc, scale=(1, 1, 1), sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, parent, material, 0, True)


def ring(parent, material, R, r, loc, rot=(0, 0, 0), maj=20, mn=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mn, location=loc, rotation=rot)
    return _finish(bpy.context.object, parent, material, 0, True)


def tube(parent, material, a, b, r, verts=8):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(parent, material, r, d.length, (a + b) / 2, verts=verts)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    return o


def asset(name):
    e = bpy.data.objects.new('asset_' + name, None)
    bpy.context.scene.collection.objects.link(e)
    return e


def marker(parent, name, loc):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    e.location = loc
    return e


def place(e, x):
    """Spread the assets out along X (for the preview only: the game reads each asset relative to its own root)."""
    e.location.x = x


# ---------------------------------------------------------------- the assets
def vending():
    e = asset('vending')
    body = M('white', 'T_')
    box(e, body, (1.0, 0.74, 1.78), (0, 0, 0.95), bevel=0.035)
    box(e, M('dark'), (1.04, 0.78, 0.07), (0, 0, 1.87), bevel=0.02)              # the top cap
    box(e, M('black'), (0.98, 0.7, 0.07), (0, 0, 0.035), bevel=0.01)             # plinth
    # the display: a dark frame, a lit back panel, three shelves of bottles and cans, a price button under each
    box(e, M('dark'), (0.88, 0.05, 0.98), (0, -0.36, 1.27), bevel=0.015)
    box(e, mat('G_display', (0.86, 0.92, 0.98)), (0.8, 0.02, 0.9), (0, -0.385, 1.27))
    accents = [(1, 0.3, 0.45), (0.15, 0.7, 0.95), (1, 0.82, 0.2), (0.98, 0.5, 0.15), (0.45, 0.85, 0.4), (0.95, 0.95, 0.95), (0.6, 0.4, 0.95)]
    for r in range(3):
        z = 0.92 + r * 0.29
        box(e, mat('G_shelf', (0.95, 0.97, 1.0)), (0.8, 0.06, 0.012), (0, -0.4, z - 0.005))
        for c in range(6):
            col = accents[(r * 5 + c * 3) % len(accents)]
            x = -0.32 + c * 0.128
            if (r + c) % 3 == 0:
                cyl(e, mat('G_' + 'p%d' % ((r * 5 + c * 3) % len(accents)), col), 0.038, 0.13, (x, -0.42, z + 0.07), verts=8)
            else:
                cyl(e, mat('G_' + 'p%d' % ((r * 5 + c * 3) % len(accents)), col), 0.036, 0.17, (x, -0.42, z + 0.09), verts=8)
                cyl(e, mat('G_' + 'p%d' % ((r * 5 + c * 3) % len(accents)), col), 0.018, 0.04, (x, -0.42, z + 0.2), verts=6)
            box(e, M((0.1, 0.45, 0.95) if c % 2 else (0.95, 0.25, 0.3)), (0.05, 0.03, 0.025), (x, -0.39, z - 0.035), bevel=0.006)
    # the lower front: a logo band, the coin and card panel, the pickup flap
    box(e, M('red'), (0.9, 0.02, 0.12), (0, -0.375, 0.68))
    box(e, M('midgrey'), (0.2, 0.04, 0.32), (0.33, -0.375, 0.42), bevel=0.012)
    box(e, M('black'), (0.05, 0.05, 0.012), (0.33, -0.39, 0.5))
    box(e, mat('G_card', (0.3, 1.0, 0.6)), (0.07, 0.05, 0.03), (0.33, -0.39, 0.4))
    box(e, M('dark'), (0.6, 0.06, 0.2), (-0.1, -0.37, 0.24), bevel=0.02)
    box(e, M('black'), (0.54, 0.02, 0.15), (-0.1, -0.395, 0.24))
    # side vents and a sticker
    for i in range(5):
        box(e, M('midgrey'), (0.02, 0.4, 0.015), (0.505, 0.05, 0.2 + i * 0.05))
    box(e, M('yellow'), (0.012, 0.16, 0.16), (-0.506, -0.1, 1.1))
    return e


def bicycle():
    """A city bike ('mamachari'): front -Y. The frame is tinted."""
    e = asset('bicycle')
    fr = M('white', 'T_')
    tyre, steel = M('rubber'), M('steel')
    for y in (-0.52, 0.52):
        ring(e, tyre, 0.33, 0.032, (0, y, 0.35), rot=(0, math.pi / 2, 0), maj=22, mn=6)
        ring(e, steel, 0.3, 0.012, (0, y, 0.35), rot=(0, math.pi / 2, 0), maj=22, mn=4)
        cyl(e, steel, 0.035, 0.09, (0, y, 0.35), rot=(0, math.pi / 2, 0), verts=8)
        for k in range(6):  # spokes
            a = k * math.pi / 6
            tube(e, steel, (0, y + math.cos(a) * 0.3, 0.35 + math.sin(a) * 0.3), (0, y - math.cos(a) * 0.3, 0.35 - math.sin(a) * 0.3), 0.004, verts=4)
        # mudguard: an arc over the top of the wheel
        for k in range(7):
            a0, a1 = math.radians(20 + k * 20), math.radians(40 + k * 20)
            tube(e, fr, (0, y + math.cos(a0) * 0.37, 0.35 + math.sin(a0) * 0.37), (0, y + math.cos(a1) * 0.37, 0.35 + math.sin(a1) * 0.37), 0.02, verts=6)
    # a step-through frame
    tube(e, fr, (0, 0.52, 0.35), (0, 0.02, 0.4), 0.024)
    tube(e, fr, (0, 0.02, 0.4), (0, -0.36, 0.86), 0.028)
    tube(e, fr, (0, 0.02, 0.4), (0, 0.12, 0.84), 0.026)
    tube(e, fr, (0, 0.52, 0.35), (0, 0.12, 0.84), 0.02)
    tube(e, fr, (0, -0.52, 0.35), (0, -0.38, 0.92), 0.022)
    tube(e, steel, (0, -0.38, 0.92), (0, -0.4, 1.0), 0.02)
    tube(e, steel, (-0.27, -0.36, 1.02), (0.27, -0.36, 1.02), 0.014)
    for s in (-1, 1):
        cyl(e, M('rubber'), 0.022, 0.1, (s * 0.3, -0.36, 1.02), rot=(0, math.pi / 2, 0), verts=8)
    box(e, M('black'), (0.13, 0.26, 0.06), (0, 0.1, 0.9), bevel=0.025)              # saddle
    tube(e, steel, (0, 0.12, 0.84), (0, 0.11, 0.88), 0.016)
    cyl(e, M('midgrey'), 0.09, 0.02, (0.04, 0.02, 0.4), rot=(0, math.pi / 2, 0), verts=14)  # chainring
    box(e, fr, (0.04, 0.5, 0.06), (0.06, 0.28, 0.4))                                # the chain guard
    # front basket (wire: a frame and a few bars) and a rear rack
    bk = M('steel')
    box(e, M('midgrey'), (0.34, 0.26, 0.02), (0, -0.62, 0.78))
    for x in (-0.17, 0.17):
        for y in (-0.75, -0.49):
            tube(e, bk, (x, y, 0.78), (x, y, 0.98), 0.008, verts=4)
    for z in (0.88, 0.98):
        for a, b in [((-0.17, -0.75), (0.17, -0.75)), ((-0.17, -0.49), (0.17, -0.49)), ((-0.17, -0.75), (-0.17, -0.49)), ((0.17, -0.75), (0.17, -0.49))]:
            tube(e, bk, (a[0], a[1], z), (b[0], b[1], z), 0.008, verts=4)
    box(e, M('dark'), (0.18, 0.34, 0.02), (0, 0.5, 0.74))
    tube(e, M('dark'), (0, 0.66, 0.74), (0, 0.52, 0.35), 0.01, verts=4)
    box(e, mat('G_tail', (1.0, 0.2, 0.15)), (0.06, 0.02, 0.04), (0, 0.68, 0.72))
    tube(e, steel, (0.05, 0.25, 0.36), (0.18, 0.4, 0.02), 0.01, verts=4)            # kickstand
    return e


def scooter():
    """A 50 cc step-through scooter: front -Y, shell tinted."""
    e = asset('scooter')
    sh, tyre, dark = M('white', 'T_'), M('rubber'), M('dark')
    for y, r in ((-0.6, 0.24), (0.55, 0.24)):
        ring(e, tyre, r - 0.06, 0.065, (0, y, r), rot=(0, math.pi / 2, 0), maj=18, mn=6)
        cyl(e, M('steel'), r - 0.1, 0.1, (0, y, r), rot=(0, math.pi / 2, 0), verts=12)
    ball(e, sh, 1.0, (0, 0.45, 0.58), scale=(0.24, 0.42, 0.22))                     # the rear body
    box(e, M('black'), (0.26, 0.6, 0.1), (0, 0.32, 0.82), bevel=0.05)               # seat
    box(e, sh, (0.3, 0.6, 0.06), (0, -0.08, 0.3), bevel=0.03)                       # floorboard
    box(e, sh, (0.36, 0.12, 0.7), (0, -0.44, 0.66), rot=(math.radians(-14), 0, 0), bevel=0.05)  # leg shield
    ball(e, sh, 1.0, (0, -0.62, 0.38), scale=(0.13, 0.22, 0.12))                    # front mudguard
    tube(e, M('steel'), (0, -0.6, 0.24), (0, -0.5, 1.0), 0.025)
    tube(e, dark, (-0.32, -0.48, 1.04), (0.32, -0.48, 1.04), 0.018)
    box(e, sh, (0.3, 0.18, 0.12), (0, -0.52, 1.04), bevel=0.04)                     # headset
    box(e, mat('G_head', (1.0, 0.96, 0.82)), (0.12, 0.02, 0.08), (0, -0.615, 1.04))
    box(e, mat('G_rear', (1.0, 0.15, 0.12)), (0.14, 0.02, 0.05), (0, 0.87, 0.6))
    for s in (-1, 1):
        tube(e, dark, (s * 0.22, -0.48, 1.06), (s * 0.28, -0.46, 1.22), 0.008, verts=4)
        box(e, M('glassdk'), (0.07, 0.015, 0.05), (s * 0.28, -0.46, 1.24))
    box(e, M('black'), (0.2, 0.16, 0.02), (0, 0.86, 0.44))                          # plate
    box(e, M('white'), (0.17, 0.02, 0.1), (0, 0.85, 0.37))
    return e


def cone():
    e = asset('cone')
    o, w = M('orange'), M('white')
    box(e, o, (0.38, 0.38, 0.04), (0, 0, 0.02), bevel=0.02)
    cyl(e, o, 0.15, 0.68, (0, 0, 0.38), r2=0.025, verts=14)
    cyl(e, w, 0.122, 0.1, (0, 0, 0.3), r2=0.104, verts=14)
    cyl(e, w, 0.084, 0.08, (0, 0, 0.5), r2=0.07, verts=14)
    return e


def barrier():
    """A roadworks barrier: two A-frame feet and a striped rail, a flashing lamp on top."""
    e = asset('barrier')
    for x in (-0.8, 0.8):
        tube(e, M('white'), (x, -0.25, 0.0), (x, 0, 0.95), 0.025)
        tube(e, M('white'), (x, 0.25, 0.0), (x, 0, 0.95), 0.025)
        box(e, M('black'), (0.12, 0.62, 0.05), (x, 0, 0.025), bevel=0.015)
    for z in (0.82, 0.5):
        for i in range(8):
            box(e, M('yellow' if i % 2 else 'black'), (0.22, 0.04, 0.16), (-0.77 + i * 0.22, 0, z))
    cyl(e, M('dark'), 0.05, 0.05, (0.0, 0, 0.93), verts=10)
    cyl(e, mat('G_amber', (1.0, 0.6, 0.1)), 0.07, 0.1, (0.0, 0, 1.0), verts=12)
    return e


def aboard():
    """A café A-board: two chalkboards in wooden frames leaning together, chalk lines on the front."""
    e = asset('aboard')
    lean = math.radians(12)
    for s in (-1, 1):
        rot = (-s * lean, 0, 0)
        y = s * 0.11
        box(e, M('wood'), (0.56, 0.035, 0.94), (0, y, 0.46), rot=rot, bevel=0.012)
        box(e, M('chalk'), (0.46, 0.045, 0.74), (0, y, 0.48), rot=rot)
    # chalk lines (the menu) and a drawn coffee cup, on the front board (front -Y)
    fz = lambda z: (0, -0.11 - 0.025 - (z - 0.46) * math.tan(lean), z)
    for i, wdt in enumerate([0.34, 0.24, 0.3, 0.2, 0.28]):
        x0, y0, z0 = fz(0.74 - i * 0.09)
        box(e, M('white'), (wdt, 0.01, 0.022), (x0 - (0.34 - wdt) / 2 + 0.02, y0, z0), rot=(-(-1) * lean, 0, 0))
    x0, y0, z0 = fz(0.26)
    box(e, M('yellow'), (0.12, 0.01, 0.09), (0.08, y0, z0), rot=(lean, 0, 0))
    box(e, M((1, 0.45, 0.6)), (0.12, 0.01, 0.022), (-0.1, y0, z0 + 0.04), rot=(lean, 0, 0))
    return e


def planter():
    e = asset('planter')
    box(e, M('conc'), (0.9, 0.45, 0.42), (0, 0, 0.21), bevel=0.03)
    box(e, M('midgrey'), (0.94, 0.49, 0.05), (0, 0, 0.42), bevel=0.015)
    box(e, M('soil'), (0.82, 0.38, 0.04), (0, 0, 0.43))
    leaf = M('white', 'T_')
    for x, y, z, r in [(-0.24, 0, 0.62, 0.26), (0.06, 0.04, 0.66, 0.3), (0.3, -0.04, 0.6, 0.24), (-0.05, -0.08, 0.84, 0.2), (0.2, 0.06, 0.82, 0.17)]:
        ball(e, leaf, r, (x, y, z), sub=2)
    for x in (-0.3, 0.12):   # a few flowers
        ball(e, M((1.0, 0.4, 0.62)), 0.05, (x, -0.2, 0.74), sub=1)
    ball(e, M('yellow'), 0.05, (0.32, -0.18, 0.7), sub=1)
    marker(e, 'crown', (0, 0, 0.55))
    return e


def hydrant():
    e = asset('hydrant')
    b = M('white', 'T_')
    cyl(e, M('dark'), 0.16, 0.06, (0, 0, 0.03), verts=12, bevel=0.01)
    cyl(e, b, 0.12, 0.08, (0, 0, 0.1), verts=12)
    cyl(e, b, 0.1, 0.5, (0, 0, 0.38), verts=14)
    cyl(e, b, 0.125, 0.06, (0, 0, 0.62), verts=14)
    ball(e, b, 0.11, (0, 0, 0.66), scale=(1, 1, 0.75))
    cyl(e, M('steel'), 0.03, 0.06, (0, 0, 0.75), verts=5)
    for a in (0, math.pi):
        d = Vector((math.cos(a), math.sin(a), 0))
        cyl(e, b, 0.045, 0.12, tuple(d * 0.13 + Vector((0, 0, 0.45))), rot=(0, math.pi / 2, a), verts=10)
        cyl(e, M('steel'), 0.05, 0.03, tuple(d * 0.2 + Vector((0, 0, 0.45))), rot=(0, math.pi / 2, a), verts=6)
    cyl(e, b, 0.06, 0.1, (0, -0.14, 0.42), rot=(math.pi / 2, 0, 0), verts=10)
    cyl(e, M('steel'), 0.066, 0.04, (0, -0.2, 0.42), rot=(math.pi / 2, 0, 0), verts=6)
    return e


def trash():
    """A kerbside pile of tied rubbish bags (tinted) beside a small bin."""
    e = asset('trash')
    bag = M('white', 'T_')
    for x, y, s in [(-0.25, 0.05, 1.0), (0.15, 0.1, 0.9), (-0.02, -0.22, 0.85), (0.32, -0.18, 0.75), (-0.1, 0.0, 0.7)]:
        z = 0.24 * s if s > 0.72 else 0.5
        ball(e, bag, 0.28 * s, (x, y, z), scale=(1.0, 0.9, 0.85), sub=2)
        cyl(e, bag, 0.05 * s, 0.12 * s, (x, y, z + 0.27 * s), r2=0.015, verts=6)
    cyl(e, M('greenpaint'), 0.22, 0.75, (0.75, 0.05, 0.375), verts=14)
    cyl(e, M('dark'), 0.235, 0.05, (0.75, 0.05, 0.76), verts=14)
    return e


def lamp():
    """A modern street lamp: plinth, tapered pole, a swept arm over the road (-Y) and a flat head; the lens glows."""
    e = asset('lamp')
    p = M('greenpaint')
    cyl(e, p, 0.17, 0.5, (0, 0, 0.25), verts=10, bevel=0.01)
    cyl(e, p, 0.095, 6.6, (0, 0, 3.8), r2=0.065, verts=10)
    pts = [(0, 0, 7.0), (0, -0.25, 7.25), (0, -0.6, 7.35), (0, -1.0, 7.3), (0, -1.4, 7.15)]
    for a, b in zip(pts, pts[1:]):
        tube(e, p, a, b, 0.05, verts=8)
    box(e, M('dark'), (0.32, 0.62, 0.12), (0, -1.55, 7.08), bevel=0.04)
    box(e, mat('G_lamp', (1.0, 0.92, 0.75)), (0.24, 0.5, 0.02), (0, -1.55, 7.01))
    box(e, M('white'), (0.02, 0.36, 0.5), (0.1, 0.0, 3.4))       # a banner bracket with a small flag
    box(e, M('red'), (0.01, 0.34, 0.48), (0.11, -0.2, 3.4))
    return e


def pole():
    """A Japanese concrete utility pole: striped guard at the foot, step bolts, two cross-arms with insulators,
    two transformer cans, a number plate and a small lamp arm out over the road (-Y). The cross-arms run across the
    street (along Y), at 9.6 m and 8.9 m: the game hangs the wires that run along the street from their insulators."""
    e = asset('pole')
    cyl(e, M('conc'), 0.18, 10.6, (0, 0, 5.3), r2=0.12, verts=12)
    for i in range(9):  # the yellow and black guard
        cyl(e, M('yellow' if i % 2 == 0 else 'black'), 0.19, 0.2, (0, 0, 0.1 + i * 0.2), verts=12, cap=False)
    box(e, M('blue'), (0.02, 0.24, 0.34), (0.19, 0, 2.6))       # the pole number plate
    box(e, M('white'), (0.022, 0.18, 0.05), (0.19, 0, 2.66))
    for i in range(10):  # step bolts, alternating sides
        z = 2.4 + i * 0.45
        a = math.pi / 2 if i % 2 else -math.pi / 2
        cyl(e, M('steel'), 0.018, 0.34, (math.cos(a) * 0.17, math.sin(a) * 0.17, z), rot=(math.pi / 2, 0, a + math.pi / 2), verts=5)
    for z, w in ((9.6, 1.9), (8.9, 1.5)):
        box(e, M('dark'), (0.1, w, 0.1), (0, 0, z), bevel=0.01)
        tube(e, M('dark'), (0, -w * 0.35, z - 0.05), (0, 0, z - 0.45), 0.02, verts=4)
        for k in range(3 if w > 1.6 else 2):
            y = -w / 2 + 0.12 + k * (w - 0.24) / (2 if w > 1.6 else 1)
            cyl(e, M('white'), 0.045, 0.14, (0, y, z + 0.12), verts=8)
            cyl(e, M('white'), 0.06, 0.02, (0, y, z + 0.1), verts=8)
    for y, z in ((0.32, 8.1), (-0.32, 7.4)):
        cyl(e, M('grey'), 0.22, 0.75, (0.3, y, z), verts=14)
        cyl(e, M('midgrey'), 0.24, 0.05, (0.3, y, z + 0.4), verts=14)
        for k in range(3):
            box(e, M('midgrey'), (0.02, 0.1, 0.5), (0.3 + math.cos(k * 2.1) * 0.23, y + math.sin(k * 2.1) * 0.23, z), rot=(0, 0, k * 2.1))
        tube(e, M('dark'), (0.3, y, z + 0.4), (0.0, 0, 8.9), 0.015, verts=4)
    tube(e, M('dark'), (0, 0, 6.0), (0, -1.0, 6.05), 0.03)
    box(e, M('dark'), (0.2, 0.36, 0.1), (0, -1.05, 5.98), bevel=0.03)
    box(e, mat('G_lamp', (1.0, 0.92, 0.75)), (0.14, 0.28, 0.02), (0, -1.05, 5.92))
    return e


def signal(side):
    """A Japanese-style traffic signal: a grey pole at the kerb, an arm reaching over the road (+X for 'R', -X for
    'L'), a horizontal three-lamp head with visors facing -Y (green lit), and a pedestrian signal lower down."""
    s = 1 if side == 'R' else -1
    e = asset('signal_' + side)
    g = M('grey')
    cyl(e, g, 0.12, 5.6, (0, 0, 2.8), r2=0.09, verts=10)
    cyl(e, M('midgrey'), 0.16, 0.3, (0, 0, 0.15), verts=10)
    tube(e, g, (0, 0, 5.2), (s * 3.2, 0, 5.3), 0.06)
    tube(e, g, (0, 0, 4.6), (s * 1.6, 0, 5.2), 0.035)
    hx = s * 2.6
    box(e, M('midgrey'), (1.15, 0.24, 0.36), (hx, 0, 5.05), bevel=0.04)
    for k, col in enumerate([(0.1, 0.95, 0.75), (0.45, 0.35, 0.1), (0.45, 0.1, 0.1)]):
        x = hx + s * (-0.36 + k * 0.36)
        lit = k == 0
        cyl(e, mat('G_go', col) if lit else M(col), 0.13, 0.03, (x, -0.125, 5.05), rot=(math.pi / 2, 0, 0), verts=16)
        # a visor over each lamp: an open half tube
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.16, depth=0.2, location=(x, -0.22, 5.05), rotation=(math.pi / 2, 0, 0), end_fill_type='NOTHING')
        v = bpy.context.object
        bm = bmesh.new()
        bm.from_mesh(v.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0], context='FACES')
        bm.to_mesh(v.data)
        bm.free()
        _finish(v, e, M('midgrey'), 0, True)
        v.modifiers.new('solid', 'SOLIDIFY').thickness = 0.015
    # pedestrian signal (red man lit), a blue road-name sign
    box(e, M('midgrey'), (0.32, 0.22, 0.62), (s * 0.24, -0.05, 2.75), bevel=0.03)
    box(e, mat('G_stop', (1.0, 0.25, 0.2)), (0.24, 0.02, 0.22), (s * 0.24, -0.165, 2.88))
    box(e, M((0.3, 0.32, 0.34)), (0.24, 0.02, 0.22), (s * 0.24, -0.165, 2.6))
    box(e, M('blue'), (1.2, 0.03, 0.34), (s * 1.0, -0.05, 4.62), bevel=0.01)
    box(e, M('white'), (0.9, 0.035, 0.06), (s * 1.0, -0.06, 4.66))
    box(e, M('white'), (0.6, 0.035, 0.04), (s * 1.0, -0.06, 4.55))
    return e


def tree():
    """A broadleaf street tree: a flared trunk that forks, and a crown of overlapping soft clumps (tinted)."""
    e = asset('tree')
    bk = M('bark')
    cyl(e, bk, 0.2, 0.5, (0, 0, 0.25), r2=0.14, verts=8)
    cyl(e, bk, 0.14, 2.6, (0, 0, 1.75), r2=0.1, verts=8)
    for a, b, r in [((0, 0, 2.8), (0.7, 0.2, 3.9), 0.07), ((0, 0, 2.8), (-0.6, -0.3, 3.8), 0.07), ((0, 0, 2.9), (0.1, -0.1, 4.4), 0.08), ((0.3, 0.1, 3.3), (0.9, -0.5, 3.7), 0.045)]:
        tube(e, bk, a, b, r, verts=6)
    leaf = M('white', 'T_')
    for x, y, z, r in [(0, 0, 4.3, 1.55), (1.05, 0.25, 3.8, 1.15), (-0.95, -0.4, 3.85, 1.1), (0.15, -0.1, 5.25, 1.05), (-0.45, 0.85, 4.4, 0.95), (0.7, -0.85, 4.5, 0.95), (-0.2, 0.2, 3.3, 0.9)]:
        ball(e, leaf, r, (x, y, z), scale=(1, 1, 0.88), sub=2)
    marker(e, 'crown', (0, 0, 4.2))
    return e


def conifer():
    e = asset('conifer')
    cyl(e, M('bark'), 0.12, 1.6, (0, 0, 0.8), r2=0.09, verts=7)
    leaf = M('white', 'T_')
    for z, r, h in [(1.9, 1.7, 2.4), (3.2, 1.35, 2.2), (4.4, 1.0, 2.0), (5.5, 0.62, 1.6)]:
        cyl(e, leaf, r, h, (0, 0, z), r2=0.06, verts=10)
    marker(e, 'crown', (0, 0, 3.4))
    return e


def shrub():
    e = asset('shrub')
    leaf = M('white', 'T_')
    for x, y, z, r in [(0, 0, 0.55, 0.62), (0.5, 0.2, 0.42, 0.46), (-0.48, -0.22, 0.4, 0.44), (0.1, -0.42, 0.4, 0.4), (-0.1, 0.45, 0.42, 0.4)]:
        ball(e, leaf, r, (x, y, z), scale=(1, 1, 0.85), sub=2)
    marker(e, 'crown', (0, 0, 0.35))
    return e


def watertower():
    """A New York rooftop water tower: a wooden barrel with iron hoops on a steel stand, a conical roof."""
    e = asset('watertower')
    st = M('dark')
    for x in (-1.1, 1.1):
        for y in (-1.1, 1.1):
            tube(e, st, (x, y, 0), (x * 0.9, y * 0.9, 2.2), 0.07, verts=6)
    for z in (0.9, 2.2):
        for a, b in [((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))]:
            tube(e, st, (a[0], a[1], z), (b[0], b[1], z), 0.05, verts=4)
    tube(e, st, (-1.05, -1.05, 0.1), (1.0, -1.0, 2.1), 0.03, verts=4)
    box(e, M('darkwood'), (2.5, 2.5, 0.12), (0, 0, 2.3))
    cyl(e, M('wood'), 1.35, 3.2, (0, 0, 3.95), verts=20, smooth=False)            # flat-shaded staves
    for z in (2.7, 3.4, 4.1, 4.8, 5.4):
        ring(e, M('black'), 1.37, 0.025, (0, 0, z), maj=24, mn=4)
    cyl(e, M('darkwood'), 1.5, 1.1, (0, 0, 6.1), r2=0.05, verts=20, smooth=False)
    cyl(e, M('dark'), 0.06, 0.3, (0, 0, 6.75), verts=6)
    for i in range(10):  # a ladder up the side
        box(e, st, (0.4, 0.03, 0.03), (0, -1.42, 2.5 + i * 0.3))
    for x in (-0.2, 0.2):
        tube(e, st, (x, -1.42, 2.4), (x, -1.42, 5.45), 0.018, verts=4)
    return e


def tank():
    """A Tokyo rooftop water tank: an FRP panel box on a steel stand, with a ladder and pipes."""
    e = asset('tank')
    box(e, M('dark'), (2.6, 1.9, 0.5), (0, 0, 0.25), bevel=0.02)
    box(e, M((0.82, 0.86, 0.84)), (2.4, 1.7, 1.8), (0, 0, 1.4), bevel=0.04)
    for i in range(5):     # panel seams
        box(e, M((0.68, 0.72, 0.72)), (0.035, 1.74, 1.84), (-1.2 + i * 0.6, 0, 1.4))
    for z in (0.8, 1.4, 2.0):
        box(e, M((0.68, 0.72, 0.72)), (2.44, 1.74, 0.035), (0, 0, z))
    cyl(e, M('midgrey'), 0.3, 0.12, (0.6, 0.3, 2.36), verts=12)
    tube(e, M('steel'), (-1.2, -0.9, 0.6), (-1.6, -0.9, 0.6), 0.06)
    tube(e, M('steel'), (-1.6, -0.9, 0.6), (-1.6, -0.9, 0.0), 0.06)
    for i in range(7):
        box(e, M('steel'), (0.4, 0.03, 0.03), (0.8, -0.9, 0.5 + i * 0.28))
    return e


def build_all():
    builders = [vending, bicycle, scooter, cone, barrier, aboard, planter, hydrant, trash, lamp, pole,
                lambda: signal('R'), lambda: signal('L'), tree, conifer, shrub, watertower, tank]
    x = 0.0
    for b in builders:
        e = b()
        place(e, x)
        x += 4.0


def export():
    path = os.path.join(OUT, 'street.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')


def preview():
    """Workbench renders of each asset (flat colours, cavity and outlines), for checking the look."""
    if not PREVIEW:
        return
    os.makedirs(PREVIEW, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'MATERIAL'
    sh.show_cavity = True
    sh.show_object_outline = True
    sh.show_shadows = True
    sc.render.resolution_x, sc.render.resolution_y = 520, 520
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    for root in [o for o in sc.objects if o.name.startswith('asset_')]:
        kids = [o for o in root.children_recursive if o.type == 'MESH']
        others = [o for o in sc.objects if o.type == 'MESH' and o not in kids]
        for o in others:
            o.hide_render = True
        for o in kids:
            o.hide_render = False
        pts = [o.matrix_world @ Vector(c) for o in kids for c in o.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        c, rad = (lo + hi) / 2, (hi - lo).length / 2
        cam.location = c + Vector((0.9, -1.4, 0.55)).normalized() * rad * 3.0
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.view_layer.update()
        sc.render.filepath = os.path.join(PREVIEW, root.name[6:] + '.png')
        bpy.ops.render.render(write_still=True)


reset()
build_all()
export()
preview()
print('DONE')
