"""Builds the Earth hero vehicles (procedural, MIT) and exports public/models/vehicles.glb.

Run:  blender --background --factory-startup --python blender/build_vehicles.py -- public/models [preview_dir]

The look is the ZZZ / Persona car style of docs/EARTH_GAME_PLAN.md: big clean shapes, slightly exaggerated
wheels and arches, recessed dark glass with blacked-out pillars, crisp panel seams the ink pass picks up, and
flat colour blocks. Generic designs only: no real makes, badges or logos.

The vehicle rig (what the game reads, by name):
  asset_<name>          the vehicle root; front = -Y, up = +Z (glTF: front +Z); the driver's left is +X
  wheel_<FL|FR|RL|RR>   (cars) or wheel_<F|R> (bikes): empties on the axles, the wheel parts inside;
                        the game spins them about their X axis and steers the front ones about the vertical
  materials             T_paint_*  the body colour, tinted per car (traffic paint, regional taxis)
                        G_head, G_brake, G_rev, G_indL, G_indR, G_beaconR, G_beaconB, G_sign
                                   lights the game switches (headlights, brake, reverse, indicators, beacons)
                        anything else keeps its colour (trim, glass, rubber, chrome, wheel wells)
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import *  # noqa: E402,F401,F403
from toolkit import _finish  # noqa: E402
import hero_coupe  # noqa: E402  (the hand-built detailed coupe)
import hero_fleet  # noqa: E402  (the hand-built city traffic, to the coupe's standard)
import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
os.makedirs(OUT, exist_ok=True)

PI = math.pi
COL = {
    'trim': (0.11, 0.115, 0.13), 'glass': (0.16, 0.2, 0.27), 'well': (0.05, 0.05, 0.06), 'chrome': (0.8, 0.82, 0.85),
    'rimdk': (0.17, 0.18, 0.2), 'plate': (0.93, 0.93, 0.9), 'seat': (0.1, 0.1, 0.11), 'engine': (0.3, 0.31, 0.33),
    'gold': (0.86, 0.62, 0.22), 'pwhite': (0.93, 0.93, 0.91), 'pblack': (0.1, 0.1, 0.12), 'pblue': (0.12, 0.3, 0.75),
}
LIGHT = {
    'head': (1.0, 0.96, 0.86), 'brake': (0.95, 0.08, 0.1), 'rev': (0.94, 0.94, 0.94), 'indL': (1.0, 0.58, 0.08),
    'indR': (1.0, 0.58, 0.08), 'beaconR': (1.0, 0.1, 0.16), 'beaconB': (0.15, 0.35, 1.0), 'sign': (1.0, 0.86, 0.35),
}


def K(key):
    return mat(key, COL[key])


def Lm(key):
    return mat('G_' + key, LIGHT[key])


def paint(name, rgb):
    return mat('T_paint_' + name, rgb)


# ---------------------------------------------------------------- shapes
def prism(parent, material, pts, w, x0=0.0, taper=None, name='prism', bevel=0.0, segs=2):
    """A side profile [(y, z), ...] extruded across X (width w, centred on x0). taper=(z, k) pulls the vertices
    above z in toward the centre (tumblehome). Returns the object; face 0 and 1 are the two side caps and face
    2 + i is the wall from pts[i] to pts[i + 1]."""
    bm = bmesh.new()
    A = [bm.verts.new((x0 - w / 2, y, z)) for y, z in pts]
    B = [bm.verts.new((x0 + w / 2, y, z)) for y, z in pts]
    bm.faces.new(list(reversed(A)))
    bm.faces.new(B)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((A[i], A[j], B[j], B[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if taper:
        zt, k = taper
        for v in bm.verts:
            if v.co.z > zt:
                v.co.x = x0 + (v.co.x - x0) * k
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return _finish(o, parent, material, bevel, False, segs)


def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)


def cut_arches(body, wheels, Rw, W):
    """Exaggerated round wheel arches: a cylinder cut in from each side (the cut faces become the dark wells)."""
    for (x, y) in wheels:
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=Rw + 0.075, depth=0.7, location=(math.copysign(W / 2, x), y, Rw + 0.03), rotation=(0, PI / 2, 0))
        c = bpy.context.object
        c.data.materials.append(K('well'))
        md = body.modifiers.new('arch', 'BOOLEAN')
        md.operation = 'DIFFERENCE'
        md.object = c
        try:
            md.solver = 'EXACT'
        except TypeError:
            pass
        try:
            md.material_mode = 'TRANSFER'
        except (AttributeError, TypeError):
            pass
        apply_mods(body)
        bpy.data.objects.remove(c, do_unlink=True)


def top_z(pts, y):
    """The height of a side profile's top edge at y."""
    best = 0.0
    for (y0, z0), (y1, z1) in zip(pts, pts[1:] + pts[:1]):
        if min(y0, y1) <= y <= max(y0, y1) and y0 != y1:
            best = max(best, z0 + (z1 - z0) * (y - y0) / (y1 - y0))
    return best


def arch_trim(parent, x, y, Rw, side, zmax=9.0):
    """A chunky black flare round the arch, standing proud of the body side (kept under the body line)."""
    n = 9
    for i in range(n):
        a = math.radians(8 + i * (164 / (n - 1)))
        cy, cz = y - math.cos(a) * (Rw + 0.1), Rw + 0.03 + math.sin(a) * (Rw + 0.1)
        if cz + 0.04 > zmax:
            continue
        box(parent, K('trim'), (0.06, 0.16, 0.07), (x + side * 0.015, cy, cz), rot=(-(a - PI / 2), 0, 0))


def wheel(parent, tag, loc, Rw, tw, side, spoke='chrome', both=False, nspoke=5):
    """A wheel on its own axle empty: tyre, dark rim dish, bright spokes and a hub (on the outer face, or both)."""
    w = marker(parent, 'wheel_' + tag, loc)
    t = cyl(w, M('rubber'), Rw, tw, (0, 0, 0), rot=(0, PI / 2, 0), verts=20, bevel=0.03)
    for p in t.data.polygons:
        p.use_smooth = abs(p.normal.z) < 0.7
    for s in ((1, -1) if both else (side,)):
        x = s * (tw / 2)
        cyl(w, K('rimdk'), Rw * 0.66, 0.02, (x, 0, 0), rot=(0, PI / 2, 0), verts=16, smooth=False)
        for k in range(nspoke):
            a = k * 2 * PI / nspoke
            r0 = Rw * 0.33
            box(w, K(spoke), (0.025, 0.055, Rw * 0.5), (x + s * 0.012, -math.sin(a) * r0, math.cos(a) * r0), rot=(a, 0, 0))
        cyl(w, K(spoke), Rw * 0.12, 0.04, (x + s * 0.015, 0, 0), rot=(0, PI / 2, 0), verts=8, smooth=False)
        cyl(w, K(spoke), Rw * 0.64, 0.015, (x + s * 0.008, 0, 0), rot=(0, PI / 2, 0), verts=16, smooth=False, r2=Rw * 0.6)
    return w


def glazing(cab, glass, side_t=0.075, front_t=0.06, walls=(0, 2)):
    """Recess the cabin's windows: the two side caps and the windscreen / rear window walls become dark glass
    sitting a little inside a painted frame."""
    me = cab.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    caps = [bm.faces[0], bm.faces[1]]
    ends = [bm.faces[2 + i] for i in walls]
    for faces, t in ((caps, side_t), (ends, front_t)):
        bmesh.ops.inset_individual(bm, faces=faces, thickness=t, depth=-0.012, use_even_offset=True)
        for f in faces:
            f.material_index = 1
    bm.to_mesh(me)
    bm.free()
    me.materials.append(glass)


# ---------------------------------------------------------------- cars
def car(name, L, W, Rw, tw, axles, body, cab, belt, colour, cabw=0.86, tumble=0.84, head_z=0.66, tail_z=0.82,
        seams=(), bpillar=None, spoke='chrome', cab_colour=None):
    e = asset(name)
    pm = colour if isinstance(colour, bpy.types.Material) else paint(name, colour)
    yF, yR = axles
    wx = W / 2 - tw / 2 + 0.03
    # the lower body, arches cut, then rounded
    b = prism(e, pm, body, W, name=name + '_body')
    cut_arches(b, [(-1, yF), (1, yF), (-1, yR), (1, yR)], Rw, W)
    md = b.modifiers.new('bevel', 'BEVEL')
    md.width, md.segments, md.limit_method, md.angle_limit = 0.06, 2, 'ANGLE', math.radians(30)
    # the cabin: tumblehome, recessed glass, blacked-out pillars
    c = prism(e, cab_colour or pm, cab, W * cabw, taper=(belt + 0.04, tumble), name=name + '_cab', bevel=0.035, segs=2)
    glazing(c, K('glass'))
    zr = max(z for _, z in cab)
    hw = W * cabw / 2
    ang = math.atan2(hw - hw * tumble, zr - belt)
    if bpillar is not None:
        for s in (1, -1):
            box(e, K('trim'), (0.03, 0.1, zr - belt - 0.06), (s * (hw - (hw - hw * tumble) / 2 + 0.006), bpillar, (belt + zr) / 2), rot=(0, -s * ang, 0))
    for s in (1, -1):
        sx = s * (W / 2 + 0.004)
        for y, z0, z1 in seams:  # door seams and handles
            box(e, K('trim'), (0.014, 0.014, z1 - z0), (sx, y, (z0 + z1) / 2))
            box(e, K('trim'), (0.03, 0.15, 0.035), (sx, y + 0.22, z1 - 0.1))
        box(e, K('trim'), (0.06, yR - yF - 2 * Rw - 0.3, 0.09), (s * (W / 2 - 0.005), (yF + yR) / 2, 0.32))  # sill
        for y in (yF, yR):
            arch_trim(e, s * (W / 2 - 0.01), y, Rw, s, top_z(body, y) - 0.03)
        # mirrors
        my = cab[0][0] + 0.28
        box(e, K('trim'), (0.1, 0.05, 0.04), (s * (W / 2 + 0.02), my, belt + 0.04))
        box(e, pm, (0.09, 0.13, 0.09), (s * (W / 2 + 0.09), my + 0.02, belt + 0.1), bevel=0.025)
        # lights (the driver's left is +X)
        box(e, Lm('head'), (0.34, 0.06, 0.1), (s * (W / 2 - 0.27), -L / 2 + 0.02, head_z), bevel=0.02)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.09, 0.06, 0.07), (s * (W / 2 - 0.06), -L / 2 + 0.05, head_z), bevel=0.01)
        box(e, Lm('brake'), (0.34, 0.06, 0.11), (s * (W / 2 - 0.24), L / 2 - 0.01, tail_z), bevel=0.02)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.12, 0.06, 0.05), (s * (W / 2 - 0.22), L / 2 - 0.01, tail_z - 0.1))
        box(e, Lm('rev'), (0.1, 0.06, 0.06), (s * (W / 2 - 0.5), L / 2 - 0.01, tail_z))
    # bumpers, grille, plates, exhaust
    box(e, K('trim'), (W * 0.97, 0.22, 0.16), (0, -L / 2 + 0.07, 0.36), bevel=0.05)
    box(e, K('trim'), (W * 0.97, 0.22, 0.16), (0, L / 2 - 0.07, 0.38), bevel=0.05)
    box(e, K('trim'), (W * 0.46, 0.05, 0.11), (0, -L / 2 + 0.005, head_z - 0.02), bevel=0.015)
    box(e, K('plate'), (0.4, 0.03, 0.1), (0, -L / 2 - 0.04, 0.36))
    box(e, K('plate'), (0.4, 0.03, 0.1), (0, L / 2 + 0.04, 0.5))
    cyl(e, K('chrome'), 0.04, 0.16, (-W / 2 + 0.35, L / 2 - 0.02, 0.26), rot=(PI / 2, 0, 0), verts=8)
    # wheels
    for tag, (s, y) in {'FL': (1, yF), 'FR': (-1, yF), 'RL': (1, yR), 'RR': (-1, yR)}.items():
        wheel(e, tag, (s * wx, y, Rw), Rw, tw, s, spoke)
    return e, pm


def hatchback():
    e, pm = car('hatchback', 4.0, 1.78, 0.34, 0.24, (-1.3, 1.3),
                [(-2.0, 0.3), (-2.0, 0.68), (-1.9, 0.79), (-1.2, 0.9), (-0.75, 0.95), (1.75, 1.0), (2.0, 0.97), (2.0, 0.4), (1.9, 0.28), (-1.9, 0.28)],
                [(-0.8, 0.93), (-0.05, 1.52), (1.45, 1.52), (1.97, 0.98)], 0.95, (0.62, 0.66, 0.72),
                head_z=0.7, tail_z=0.86, seams=[(-0.62, 0.42, 0.9), (0.55, 0.42, 0.94)], bpillar=0.58)
    box(e, pm, (1.78 * 0.7, 0.3, 0.05), (0, 1.62, 1.5), rot=(-0.12, 0, 0), bevel=0.02)  # roof spoiler
    for s in (1, -1):  # roof rails
        box(e, K('trim'), (0.04, 1.3, 0.04), (s * 0.62, 0.7, 1.55))
    return e


def saloon(name, colour, cab_colour=None):
    return car(name, 4.6, 1.82, 0.35, 0.24, (-1.45, 1.4),
               [(-2.3, 0.32), (-2.3, 0.68), (-2.2, 0.79), (-1.0, 0.92), (-0.6, 0.96), (1.5, 0.99), (2.25, 0.97), (2.3, 0.9), (2.3, 0.4), (2.2, 0.3), (-2.2, 0.3)],
               [(-0.63, 0.95), (0.15, 1.48), (1.0, 1.48), (1.62, 0.98)], 0.96, colour,
               head_z=0.7, tail_z=0.84, seams=[(-0.5, 0.42, 0.92), (0.45, 0.42, 0.95), (1.35, 0.42, 0.95)], bpillar=0.48,
               cab_colour=cab_colour)


def taxi():
    e, pm = saloon('taxi', (1.0, 0.78, 0.1))
    box(e, K('trim'), (0.62, 0.28, 0.05), (0, 0.55, 1.5))
    box(e, Lm('sign'), (0.56, 0.22, 0.17), (0, 0.55, 1.6), bevel=0.03)
    for s in (1, -1):  # the checker band
        for i in range(14):
            for r in range(2):
                box(e, K('trim') if (i + r) % 2 else K('pwhite'), (0.012, 0.1, 0.06), (s * (1.82 / 2 + 0.006), -1.0 + i * 0.1, 0.78 + r * 0.06))
    return e


def police():
    e, pm = saloon('police', mat('pblack_body', COL['pblack']), cab_colour=K('pwhite'))
    for s in (1, -1):  # white doors (two-tone patrol car), a blue stripe
        box(e, K('pwhite'), (0.016, 2.0, 0.42), (s * (1.82 / 2 + 0.003), -0.05, 0.72))
        box(e, K('pblue'), (0.02, 2.0, 0.05), (s * (1.82 / 2 + 0.008), -0.05, 0.62))
    box(e, K('trim'), (1.2, 0.3, 0.06), (0, 0.55, 1.5))  # light bar
    box(e, Lm('beaconR'), (0.52, 0.24, 0.12), (0.3, 0.55, 1.58), bevel=0.03)
    box(e, Lm('beaconB'), (0.52, 0.24, 0.12), (-0.3, 0.55, 1.58), bevel=0.03)
    box(e, K('trim'), (1.0, 0.08, 0.36), (0, -2.38, 0.5), bevel=0.02)  # push bar
    for s in (1, -1):
        box(e, K('trim'), (0.08, 0.14, 0.36), (s * 0.45, -2.32, 0.5))
    return e


def coupe():
    W = 1.96
    e, pm = car('coupe', 4.4, W, 0.37, 0.3, (-1.42, 1.38),
                [(-2.2, 0.24), (-2.2, 0.5), (-2.08, 0.6), (-0.55, 0.8), (1.9, 0.87), (2.2, 0.85), (2.2, 0.36), (2.1, 0.25), (-2.1, 0.25)],
                [(-0.58, 0.79), (0.32, 1.2), (0.85, 1.2), (1.95, 0.87)], 0.8, (0.86, 0.12, 0.16),
                cabw=0.82, tumble=0.8, head_z=0.52, tail_z=0.72, seams=[(-0.45, 0.38, 0.78)], spoke='gold')
    # wing, splitter, intakes, vents, diffuser, quad exhaust
    for s in (1, -1):
        box(e, K('trim'), (0.05, 0.08, 0.22), (s * 0.6, 2.02, 0.97))
        box(e, K('trim'), (0.05, 0.5, 0.16), (s * (W / 2 + 0.01), 0.75, 0.52), rot=(0.2, 0, 0))  # side intake
    box(e, K('trim'), (W * 0.92, 0.32, 0.04), (0, 2.08, 1.09), rot=(-0.1, 0, 0), bevel=0.015)
    box(e, K('trim'), (W * 0.95, 0.2, 0.03), (0, -2.22, 0.24))
    for i in range(3):
        box(e, K('trim'), (0.5 - i * 0.08, 0.035, 0.02), (0, -1.15 + i * 0.12, 0.74 + i * 0.012), rot=(-0.13, 0, 0))
    box(e, K('trim'), (W * 0.6, 0.2, 0.12), (0, 2.16, 0.3))
    for x in (-0.3, -0.18, 0.18, 0.3):
        cyl(e, K('chrome'), 0.045, 0.14, (x, 2.2, 0.32), rot=(PI / 2, 0, 0), verts=10)
    return e


# ---------------------------------------------------------------- bikes
def sportbike(name='sportbike', colour=(0.18, 0.42, 0.95)):
    e = asset(name)
    pm = paint(name, colour)
    wheel(e, 'F', (0, -0.72, 0.31), 0.31, 0.15, 1, 'gold', both=True, nspoke=3)
    wheel(e, 'R', (0, 0.72, 0.31), 0.31, 0.19, 1, 'gold', both=True, nspoke=3)
    for s in (1, -1):
        tube(e, K('gold'), (s * 0.1, -0.72, 0.31), (s * 0.09, -0.5, 0.98), 0.03)  # forks
        tube(e, K('trim'), (s * 0.16, -0.45, 0.92), (s * 0.15, 0.15, 0.62), 0.035)  # frame spars
        tube(e, K('trim'), (s * 0.13, 0.12, 0.48), (s * 0.12, 0.72, 0.31), 0.03)  # swingarm
        tube(e, K('trim'), (s * 0.1, -0.5, 1.0), (s * 0.32, -0.44, 0.98), 0.018)  # clip-ons
        cyl(e, K('seat'), 0.025, 0.1, (s * 0.33, -0.44, 0.98), rot=(0, PI / 2, 0), verts=8)
        box(e, K('trim'), (0.1, 0.05, 0.05), (s * 0.24, -0.6, 1.1))  # mirrors
        box(e, K('trim'), (0.08, 0.04, 0.03), (s * 0.18, 0.15, 0.42))  # footpegs
        box(e, Lm('indL' if s > 0 else 'indR'), (0.05, 0.04, 0.03), (s * 0.14, 0.92, 0.94))
    prism(e, pm, [(-0.62, 0.6), (-0.84, 0.76), (-0.9, 0.93), (-0.66, 1.12), (-0.42, 1.08), (-0.24, 0.9), (-0.18, 0.58), (-0.4, 0.44)], 0.4, taper=(0.7, 0.55), bevel=0.06)
    box(e, pm, (0.12, 0.45, 0.06), (0, -0.78, 0.66), rot=(-0.3, 0, 0), bevel=0.02)  # front fender
    prism(e, K('glass'), [(-0.66, 1.1), (-0.48, 1.24), (-0.43, 1.08)], 0.3)
    for s in (1, -1):
        box(e, Lm('head'), (0.08, 0.04, 0.05), (s * 0.06, -0.89, 0.9), bevel=0.01)
    prism(e, pm, [(-0.42, 0.9), (-0.38, 1.1), (-0.1, 1.13), (0.12, 1.0), (0.12, 0.85), (-0.3, 0.85)], 0.4, taper=(0.95, 0.7), bevel=0.05)
    prism(e, K('seat'), [(0.1, 0.84), (0.1, 0.92), (0.55, 0.96), (0.58, 0.88)], 0.3, bevel=0.03)
    prism(e, pm, [(0.1, 0.78), (0.45, 0.9), (0.9, 1.04), (0.96, 0.98), (0.6, 0.78)], 0.26, bevel=0.04)
    box(e, Lm('brake'), (0.12, 0.03, 0.05), (0, 0.96, 1.0))
    box(e, K('engine'), (0.34, 0.5, 0.38), (0, -0.05, 0.52), bevel=0.04)
    for i in range(4):
        box(e, K('trim'), (0.36, 0.03, 0.2), (0, -0.2 + i * 0.07, 0.75))
    box(e, pm, (0.38, 0.62, 0.12), (0, -0.12, 0.32), bevel=0.04)  # belly pan
    tube(e, K('chrome'), (-0.14, 0.2, 0.42), (-0.17, 0.82, 0.66), 0.065, verts=10)  # exhaust
    marker(e, 'seat_driver', (0, 0.22, 0.92))
    return e


def policebike():
    """The traffic police bike: the sport bike in white with a blue flank, panniers and beacons."""
    e = sportbike('policebike', (0.94, 0.94, 0.92))
    for s in (1, -1):
        box(e, K('pblue'), (0.02, 0.42, 0.08), (s * 0.203, -0.5, 0.6))  # fairing stripe
        box(e, Lm('beaconB' if s > 0 else 'beaconR'), (0.06, 0.05, 0.05), (s * 0.24, -0.62, 1.15))  # mirror flashers
        box(e, K('pwhite'), (0.2, 0.5, 0.32), (s * 0.3, 0.62, 0.72), bevel=0.05)  # panniers
        box(e, K('pblue'), (0.02, 0.5, 0.06), (s * 0.405, 0.62, 0.72))
    box(e, K('trim'), (0.04, 0.04, 0.42), (0, 0.9, 1.15))  # beacon mast
    box(e, Lm('beaconR'), (0.1, 0.1, 0.1), (0.07, 0.9, 1.38), bevel=0.02)
    box(e, Lm('beaconB'), (0.1, 0.1, 0.1), (-0.07, 0.9, 1.38), bevel=0.02)
    return e


def moped():
    e = asset('moped')
    pm = paint('moped', (0.45, 0.82, 0.72))
    wheel(e, 'F', (0, -0.62, 0.24), 0.24, 0.11, 1, 'chrome', both=True, nspoke=5)
    wheel(e, 'R', (0, 0.58, 0.24), 0.24, 0.12, 1, 'chrome', both=True, nspoke=5)
    prism(e, pm, [(-0.6, 0.34), (-0.66, 0.7), (-0.6, 1.0), (-0.5, 1.0), (-0.55, 0.7), (-0.5, 0.34)], 0.46, bevel=0.04)  # leg shield
    box(e, K('trim'), (0.36, 0.52, 0.06), (0, -0.2, 0.33), bevel=0.02)  # floorboard
    prism(e, pm, [(-0.08, 0.34), (-0.04, 0.62), (0.14, 0.78), (0.7, 0.79), (0.86, 0.6), (0.8, 0.4), (0.55, 0.3)], 0.42, bevel=0.1, segs=3)
    prism(e, K('seat'), [(0.0, 0.78), (0.04, 0.87), (0.68, 0.89), (0.72, 0.79)], 0.32, bevel=0.04)
    tube(e, K('trim'), (0, -0.64, 0.24), (0, -0.56, 1.06), 0.035)  # steering column
    prism(e, pm, [(-0.84, 0.4), (-0.76, 0.52), (-0.46, 0.52), (-0.38, 0.4), (-0.46, 0.46), (-0.76, 0.46)], 0.16, bevel=0.02)  # fender
    box(e, pm, (0.38, 0.22, 0.15), (0, -0.56, 1.1), bevel=0.06)  # headset
    cyl(e, Lm('head'), 0.075, 0.04, (0, -0.68, 1.1), rot=(PI / 2, 0, 0), verts=12, smooth=False)
    cyl(e, K('chrome'), 0.088, 0.03, (0, -0.665, 1.1), rot=(PI / 2, 0, 0), verts=12, smooth=False)
    for s in (1, -1):
        tube(e, K('trim'), (s * 0.15, -0.56, 1.12), (s * 0.34, -0.52, 1.12), 0.018)
        cyl(e, K('seat'), 0.025, 0.1, (s * 0.36, -0.52, 1.12), rot=(0, PI / 2, 0), verts=8)
        tube(e, K('chrome'), (s * 0.18, -0.56, 1.16), (s * 0.26, -0.56, 1.34), 0.01, verts=6)
        cyl(e, K('chrome'), 0.05, 0.02, (s * 0.26, -0.56, 1.36), rot=(PI / 2, 0, 0), verts=10, smooth=False)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.05, 0.04, 0.04), (s * 0.17, -0.66, 1.08))
        box(e, Lm('indL' if s > 0 else 'indR'), (0.05, 0.04, 0.04), (s * 0.16, 0.86, 0.64))
    box(e, Lm('brake'), (0.14, 0.03, 0.06), (0, 0.87, 0.64))
    box(e, K('trim'), (0.3, 0.32, 0.02), (0, 0.6, 0.92))  # rack
    for s in (1, -1):
        box(e, K('trim'), (0.02, 0.02, 0.06), (s * 0.14, 0.6, 0.88))
    tube(e, K('chrome'), (-0.16, 0.25, 0.26), (-0.17, 0.7, 0.3), 0.045, verts=10)
    marker(e, 'seat_driver', (0, 0.32, 0.88))
    return e


# ---------------------------------------------------------------- the working fleet (traffic) and the police helicopter
def glaze_walls(o, walls, t=0.07):
    """Recess the given walls of a prism (wall i runs from pts[i] to pts[i + 1]) as dark glass."""
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    faces = [bm.faces[2 + i] for i in walls]
    bmesh.ops.inset_individual(bm, faces=faces, thickness=t, depth=-0.015, use_even_offset=True)
    for f in faces:
        f.material_index = 1
    bm.to_mesh(me)
    bm.free()
    me.materials.append(K('glass'))


def side_glass(e, W, y, z, ly, lz, sides=(1, -1)):
    for s in sides:
        box(e, K('glass'), (0.03, ly, lz), (s * (W / 2 + 0.005), y, z))


def lamps(e, L, W, head_z, tail_z, tail_h=0.12, inset=0.25):
    for s in (1, -1):
        box(e, Lm('head'), (0.3, 0.06, 0.12), (s * (W / 2 - inset), -L / 2 + 0.01, head_z), bevel=0.02)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.1, 0.06, 0.08), (s * (W / 2 - 0.07), -L / 2 + 0.03, head_z))
        box(e, Lm('brake'), (0.14, 0.06, tail_h), (s * (W / 2 - 0.12), L / 2 - 0.01, tail_z), bevel=0.01)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.14, 0.06, 0.07), (s * (W / 2 - 0.12), L / 2 - 0.01, tail_z - tail_h / 2 - 0.06))
        box(e, Lm('rev'), (0.14, 0.06, 0.07), (s * (W / 2 - 0.12), L / 2 - 0.01, tail_z + tail_h / 2 + 0.06))


def body_cut(e, pm, pts, W, Rw, axles, bevel=0.05, name='body'):
    b = prism(e, pm, pts, W, name=name)
    cut_arches(b, [(sx, y) for y in axles for sx in (-1, 1)], Rw, W)
    md = b.modifiers.new('bevel', 'BEVEL')
    md.width, md.segments, md.limit_method, md.angle_limit = bevel, 2, 'ANGLE', math.radians(30)
    return b


def van():
    L, W, Rw, tw = 5.0, 1.96, 0.36, 0.25
    e = asset('van')
    pm = paint('van', (0.94, 0.94, 0.92))
    pts = [(-2.5, 0.3), (-2.5, 0.8), (-2.3, 0.98), (-1.65, 1.15), (-1.15, 2.15), (2.42, 2.18), (2.5, 2.1), (2.5, 0.35), (2.4, 0.3)]
    b = body_cut(e, pm, pts, W, Rw, (-1.6, 1.55))
    glaze_walls(b, [3])
    side_glass(e, W, -1.05, 1.62, 0.62, 0.5)
    for sd in (1, -1):
        sx = sd * (W / 2 + 0.006)
        for y in (-0.62, 0.85, 2.0):
            box(e, K('trim'), (0.014, 0.014, 1.55), (sx, y, 1.12))
        box(e, K('pblue'), (0.02, 3.2, 0.12), (sx, 0.85, 0.92))  # livery stripe
        box(e, K('trim'), (0.06, 1.9, 0.09), (sd * (W / 2 - 0.005), 0.0, 0.32))
        for y in (-1.6, 1.55):
            arch_trim(e, sd * (W / 2 - 0.01), y, Rw, sd)
        box(e, K('trim'), (0.12, 0.06, 0.05), (sd * (W / 2 + 0.03), -1.32, 1.35))
        box(e, K('trim'), (0.1, 0.16, 0.22), (sd * (W / 2 + 0.12), -1.3, 1.45), bevel=0.02)
    lamps(e, L, W, 0.68, 1.2, tail_h=0.4)
    box(e, K('trim'), (W * 0.97, 0.22, 0.18), (0, -L / 2 + 0.07, 0.38), bevel=0.05)
    box(e, K('trim'), (W * 0.97, 0.18, 0.16), (0, L / 2 - 0.05, 0.38), bevel=0.04)
    box(e, K('trim'), (W * 0.5, 0.05, 0.14), (0, -L / 2 + 0.005, 0.66))
    box(e, K('plate'), (0.4, 0.03, 0.1), (0, -L / 2 - 0.04, 0.38))
    box(e, K('plate'), (0.4, 0.03, 0.1), (0, L / 2 + 0.03, 0.55))
    box(e, K('trim'), (0.014, 0.014, 1.7), (0, L / 2 + 0.006, 1.2))  # rear door split
    for tag, (sx, y) in {'FL': (1, -1.6), 'FR': (-1, -1.6), 'RL': (1, 1.55), 'RR': (-1, 1.55)}.items():
        wheel(e, tag, (sx * (W / 2 - tw / 2 + 0.03), y, Rw), Rw, tw, sx)
    return e


def bus():
    L, W, Rw, tw = 11.0, 2.5, 0.5, 0.32
    e = asset('bus')
    pm = paint('bus', (0.16, 0.62, 0.55))
    pts = [(-5.5, 0.35), (-5.5, 2.78), (-5.35, 2.98), (5.38, 2.98), (5.5, 2.82), (5.5, 0.35)]
    body_cut(e, pm, pts, W, Rw, (-3.3, 3.0), bevel=0.08)
    box(e, K('pwhite'), (W + 0.01, L - 0.3, 0.32), (0, 0, 2.8))  # a white roof band
    box(e, K('glass'), (W * 0.92, 0.04, 1.45), (0, -L / 2 - 0.005, 1.9), bevel=0.03)  # windscreen
    box(e, Lm('sign'), (1.7, 0.04, 0.26), (0, -L / 2 - 0.01, 2.78))  # destination sign
    box(e, K('glass'), (W * 0.8, 0.04, 0.9), (0, L / 2 + 0.005, 2.0))  # rear window
    for sd in (1, -1):
        sx = sd * (W / 2 + 0.006)
        box(e, K('glass'), (0.03, 8.8, 1.1), (sx, 0.55, 1.95))  # the window band, split by pillars
        for i in range(9):
            box(e, K('trim'), (0.035, 0.1, 1.12), (sx, -3.85 + i * 1.1, 1.95))
        box(e, K('trim'), (0.03, L - 0.3, 0.06), (sx, 0, 1.36))
        for y in (-3.3, 3.0):
            arch_trim(e, sd * (W / 2 - 0.01), y, Rw, sd)
        box(e, K('trim'), (0.12, 0.06, 0.05), (sd * (W / 2 + 0.03), -5.4, 2.5))
        box(e, K('trim'), (0.08, 0.12, 0.3), (sd * (W / 2 + 0.12), -5.45, 2.35), bevel=0.02)
    # doors on the kerb side (front and middle)
    for y in (-4.55, 0.6):
        box(e, K('glass'), (0.04, 1.1, 2.0), (-(W / 2 + 0.008), y, 1.45))
        box(e, K('trim'), (0.045, 0.03, 2.0), (-(W / 2 + 0.01), y, 1.45))
    lamps(e, L, W, 0.75, 0.95, tail_h=0.3, inset=0.35)
    box(e, K('trim'), (W * 0.98, 0.25, 0.32), (0, -L / 2 + 0.08, 0.45), bevel=0.05)
    box(e, K('trim'), (W * 0.98, 0.25, 0.32), (0, L / 2 - 0.08, 0.45), bevel=0.05)
    for tag, (sx, y) in {'FL': (1, -3.3), 'FR': (-1, -3.3), 'RL': (1, 3.0), 'RR': (-1, 3.0)}.items():
        wheel(e, tag, (sx * (W / 2 - tw / 2 + 0.02), y, Rw), Rw, tw, sx, 'chrome', nspoke=8)
    return e


def truck():
    L, W, Rw, tw = 7.2, 2.3, 0.47, 0.3
    e = asset('truck')
    pm = paint('truck', (0.9, 0.42, 0.12))
    cab = [(-3.6, 0.55), (-3.6, 1.32), (-3.42, 1.52), (-3.08, 2.55), (-1.55, 2.62), (-1.55, 0.55)]
    b = body_cut(e, pm, cab, W, Rw, (-2.5,), bevel=0.06, name='cab')
    glaze_walls(b, [2])
    side_glass(e, W, -2.35, 1.95, 0.9, 0.7)
    box(e, K('trim'), (W * 0.8, 5.3, 0.3), (0, 0.95, 0.7))  # chassis
    box(e, K('pwhite'), (W + 0.1, 5.3, 2.6), (0, 0.95, 2.28), bevel=0.04)  # cargo box
    for sd in (1, -1):
        sx = sd * (W / 2 + 0.06)
        box(e, pm, (0.02, 5.0, 0.35), (sx, 0.95, 1.4))  # livery band
        box(e, K('trim'), (0.02, 5.0, 0.06), (sx, 0.95, 1.65))
        arch_trim(e, sd * (W / 2 - 0.01), -2.5, Rw, sd)
        box(e, K('trim'), (0.32, 1.1, 0.06), (sd * (W / 2 - 0.15), 2.2, 1.0))  # mudguard
        box(e, K('trim'), (0.14, 0.07, 0.06), (sd * (W / 2 + 0.05), -3.2, 2.0))
        box(e, K('trim'), (0.08, 0.14, 0.4), (sd * (W / 2 + 0.14), -3.2, 1.95), bevel=0.02)
        box(e, K('chrome'), (0.36, 0.5, 0.36), (sd * 0.8, -0.9, 0.62))  # fuel tank / box
    box(e, K('trim'), (W * 0.98, 0.26, 0.3), (0, -L / 2 + 0.1, 0.62), bevel=0.05)  # bumper
    box(e, K('trim'), (W * 0.6, 0.05, 0.4), (0, -L / 2 + 0.005, 1.05))  # grille
    box(e, K('trim'), (W, 0.12, 0.14), (0, L / 2 - 0.15, 0.62))  # rear under-run bar
    for s in (1, -1):
        box(e, Lm('head'), (0.32, 0.06, 0.16), (s * (W / 2 - 0.3), -L / 2 + 0.01, 0.95), bevel=0.02)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.12, 0.06, 0.08), (s * (W / 2 - 0.08), -L / 2 + 0.03, 0.95))
        box(e, Lm('brake'), (0.2, 0.06, 0.12), (s * (W / 2 - 0.25), L / 2 - 0.1, 0.82))
        box(e, Lm('indL' if s > 0 else 'indR'), (0.12, 0.06, 0.08), (s * (W / 2 - 0.5), L / 2 - 0.1, 0.82))
        box(e, Lm('rev'), (0.1, 0.06, 0.08), (s * (W / 2 - 0.7), L / 2 - 0.1, 0.82))
    for tag, (sx, y) in {'FL': (1, -2.5), 'FR': (-1, -2.5), 'RL': (1, 2.2), 'RR': (-1, 2.2)}.items():
        wheel(e, tag, (sx * (W / 2 - tw / 2 + 0.02), y, Rw), Rw, tw, sx, 'chrome', nspoke=6)
    return e


def heli():
    """A light police helicopter: a rounded pod with a big canopy, a tail boom, skids; rotors on their own empties
    (rotor_main spins about the vertical, rotor_tail about the side axis)."""
    e = asset('heli')
    pm = paint('heli', (0.12, 0.17, 0.3))
    pod = [(-2.2, 0.9), (-2.35, 1.3), (-1.95, 1.95), (-0.8, 2.25), (0.9, 2.25), (1.45, 1.75), (1.65, 1.05), (0.6, 0.7), (-1.5, 0.7)]
    p = prism(e, pm, pod, 1.6, taper=(1.6, 0.8), bevel=0.14, segs=3)
    glaze_walls(p, [0, 1], t=0.06)
    for s in (1, -1):
        box(e, K('glass'), (0.03, 1.1, 0.55), (s * 0.78, -0.95, 1.55))
        box(e, K('pwhite'), (0.03, 2.6, 0.16), (s * 0.81, 0.2, 1.05))  # livery stripe
        tube(e, K('trim'), (s * 0.75, -1.7, 0.08), (s * 0.75, 1.5, 0.08), 0.05)  # skids
        tube(e, K('trim'), (s * 0.75, -1.85, 0.2), (s * 0.75, -1.7, 0.08), 0.05)
        for y in (-0.9, 0.8):
            tube(e, K('trim'), (s * 0.75, y, 0.08), (s * 0.5, y, 0.75), 0.04)
    tube(e, pm, (0, 1.3, 1.55), (0, 6.0, 1.95), 0.2, verts=10)  # tail boom
    box(e, pm, (0.08, 0.7, 1.0), (0, 6.0, 2.3), rot=(0.35, 0, 0), bevel=0.03)  # fin
    box(e, pm, (1.4, 0.35, 0.06), (0, 5.3, 1.9), bevel=0.02)  # stabiliser
    cyl(e, K('trim'), 0.16, 0.4, (0, 0.2, 2.42), verts=10)  # mast
    box(e, K('trim'), (0.9, 1.2, 0.3), (0, 0.4, 2.3), bevel=0.08)  # engine fairing
    box(e, Lm('head'), (0.25, 0.25, 0.18), (0, -1.6, 0.66), bevel=0.05)  # searchlight
    box(e, Lm('beaconR'), (0.14, 0.14, 0.08), (0.3, 0.9, 2.3))
    box(e, Lm('beaconB'), (0.14, 0.14, 0.08), (-0.3, 0.9, 2.3))
    box(e, Lm('brake'), (0.1, 0.1, 0.1), (0, 6.35, 2.75))
    r = marker(e, 'rotor_main', (0, 0.2, 2.68))
    cyl(r, K('trim'), 0.2, 0.12, (0, 0, 0), verts=10)
    for a in (0, math.pi / 2):
        box(r, K('trim'), (0.24, 9.4, 0.035), (0, 0, 0.02), rot=(0, 0, a))
    t = marker(e, 'rotor_tail', (0.2, 6.15, 2.0))
    for a in (0, math.pi / 2):
        box(t, K('trim'), (0.025, 0.12, 1.3), (0, 0, 0), rot=(a, 0, 0))
    return e


# ---------------------------------------------------------------- regional and special cars
def kei():
    """A Japanese kei car: a tall, square-faced box on tiny wheels, all window."""
    L, W = 3.4, 1.48
    e, pm = car('kei', L, W, 0.29, 0.18, (-1.12, 1.12),
                [(-1.7, 0.3), (-1.7, 0.72), (-1.6, 0.8), (-1.25, 0.88), (1.62, 0.92), (1.7, 0.88), (1.7, 0.36), (1.62, 0.28), (-1.62, 0.28)],
                [(-1.22, 0.88), (-0.88, 1.7), (1.58, 1.72), (1.68, 0.92)], 0.88, (0.95, 0.9, 0.82),
                cabw=0.94, tumble=0.93, head_z=0.74, tail_z=0.95, seams=[(-0.45, 0.42, 0.88), (0.5, 0.42, 0.9)], bpillar=0.25)
    box(e, K('pwhite'), (W * 0.9, 0.04, 0.06), (0, -1.71, 0.84))  # the chrome-white grille bar
    for s in (1, -1):
        box(e, K('trim'), (0.04, 2.3, 0.04), (s * 0.6, 0.35, 1.76))  # roof rails
    box(e, K('plate'), (0.34, 0.03, 0.17), (0, -1.74, 0.46))  # the square Japanese plate
    return e


def tokyo_taxi():
    """The modern Tokyo cab: a tall, upright one-box taxi in deep indigo, a roof lamp and a sliding rear door."""
    L, W = 4.4, 1.7
    e, pm = car('tokyotaxi', L, W, 0.33, 0.22, (-1.4, 1.35),
                [(-2.2, 0.3), (-2.2, 0.72), (-2.08, 0.84), (-1.4, 0.98), (2.1, 1.02), (2.2, 0.98), (2.2, 0.38), (2.1, 0.28), (-2.1, 0.28)],
                [(-1.35, 0.98), (-0.5, 1.72), (1.9, 1.74), (2.12, 1.02)], 0.98, (0.1, 0.12, 0.22),
                cabw=0.92, tumble=0.9, head_z=0.76, tail_z=0.92, seams=[(-0.2, 0.42, 0.98), (0.95, 0.42, 1.0)], bpillar=0.28)
    for s in (1, -1):
        box(e, K('gold'), (0.012, 3.1, 0.035), (s * (W / 2 + 0.006), 0.4, 0.9))  # the gold waistline
        box(e, K('trim'), (0.03, 1.0, 0.03), (s * (W / 2 + 0.006), 0.55, 1.68))  # sliding-door rail
    box(e, K('trim'), (0.4, 0.22, 0.05), (0, -0.15, 1.75))
    box(e, Lm('sign'), (0.34, 0.16, 0.2), (0, -0.15, 1.86), bevel=0.05)  # andon roof lamp
    return e


def london_cab():
    """A London-style hackney cab: tall rounded roof, upright glass, rear-hinged rear doors, an amber TAXI sign."""
    L, W = 4.6, 1.85
    e, pm = car('londoncab', L, W, 0.35, 0.24, (-1.5, 1.45),
                [(-2.3, 0.3), (-2.3, 0.7), (-2.15, 0.84), (-1.35, 0.98), (-0.8, 1.0), (2.15, 1.0), (2.3, 0.92), (2.3, 0.4), (2.2, 0.3), (-2.2, 0.3)],
                [(-0.95, 1.0), (-0.3, 1.78), (1.75, 1.8), (2.2, 1.02)], 0.98, (0.08, 0.08, 0.09),
                cabw=0.9, tumble=0.86, head_z=0.72, tail_z=0.9, seams=[(-0.6, 0.42, 0.98), (0.35, 0.42, 1.0), (1.4, 0.42, 1.0)], bpillar=0.4)
    for s in (1, -1):
        cyl(e, K('chrome'), 0.14, 0.05, (s * (W / 2 - 0.3), -2.29, 0.74), rot=(PI / 2, 0, 0), verts=14)  # round headlamp rims
        box(e, K('chrome'), (0.02, 0.1, 0.03), (s * (W / 2 + 0.01), 0.15, 0.82))  # rear-door handles
    box(e, K('chrome'), (0.6, 0.04, 0.3), (0, -2.31, 0.72), bevel=0.04)  # the tall grille
    box(e, Lm('sign'), (0.5, 0.14, 0.13), (0, -0.22, 1.86), bevel=0.03)  # TAXI sign
    return e


def muscle():
    """A long-bonnet American muscle car: wide, low roof, a bulging hood scoop and twin stripes."""
    W = 1.96
    e, pm = car('muscle', 4.9, W, 0.37, 0.3, (-1.55, 1.5),
                [(-2.45, 0.3), (-2.45, 0.62), (-2.3, 0.78), (-0.4, 0.94), (1.2, 0.96), (2.4, 0.92), (2.45, 0.86), (2.45, 0.38), (2.35, 0.28), (-2.35, 0.28)],
                [(-0.4, 0.93), (0.35, 1.32), (1.2, 1.32), (2.05, 0.93)], 0.88, (0.95, 0.42, 0.06),
                cabw=0.84, tumble=0.84, head_z=0.66, tail_z=0.8, seams=[(-0.25, 0.38, 0.9)], spoke='chrome')
    for x in (-0.18, 0.18):
        box(e, K('pblack'), (0.16, 0.8, 0.012), (x, 0.78, 1.322))  # twin racing stripes over the roof...
        box(e, K('pblack'), (0.16, 1.9, 0.012), (x, -1.35, 0.868), rot=(0.084, 0, 0))  # ...the bonnet...
        box(e, K('pblack'), (0.16, 0.5, 0.012), (x, 2.2, 0.932))  # ...and the boot
    box(e, K('trim'), (0.5, 0.65, 0.1), (0, -1.15, 0.92), bevel=0.035)  # hood scoop
    box(e, K('trim'), (W * 0.9, 0.18, 0.04), (0, 2.38, 0.98))  # ducktail
    for x in (-0.5, 0.5):
        cyl(e, K('chrome'), 0.05, 0.16, (x, 2.46, 0.3), rot=(PI / 2, 0, 0), verts=10)
    return e


def supercar():
    """A mid-engine supercar: a wedge nose, cab-forward bubble, huge side intakes and a fixed rear wing."""
    W = 2.02
    e, pm = car('supercar', 4.5, W, 0.36, 0.32, (-1.42, 1.32),
                [(-2.25, 0.2), (-2.25, 0.4), (-1.9, 0.52), (-0.75, 0.74), (1.8, 0.82), (2.25, 0.8), (2.25, 0.34), (2.15, 0.22), (-2.15, 0.22)],
                [(-0.9, 0.72), (-0.1, 1.12), (0.55, 1.13), (1.95, 0.82)], 0.76, (0.55, 0.9, 0.12),
                cabw=0.7, tumble=0.78, head_z=0.48, tail_z=0.66, seams=[(-0.35, 0.36, 0.74)], spoke='rimdk')
    for s in (1, -1):
        prism(e, K('trim'), [(0.15, 0.32), (0.25, 0.7), (1.0, 0.66), (1.0, 0.32)], 0.06, x0=s * (W / 2 - 0.01))  # side intakes
        box(e, K('trim'), (0.05, 0.08, 0.3), (s * 0.55, 2.0, 0.95))  # wing struts
        box(e, Lm('head'), (0.4, 0.06, 0.04), (s * (W / 2 - 0.35), -2.2, 0.52), rot=(0.3, 0, 0))  # light blades
    box(e, K('trim'), (W * 0.96, 0.34, 0.035), (0, 2.08, 1.12), rot=(-0.08, 0, 0), bevel=0.012)  # wing
    box(e, K('trim'), (W * 0.98, 0.28, 0.03), (0, -2.28, 0.2))  # splitter
    for i in range(5):
        box(e, K('trim'), (W * 0.6, 0.03, 0.02), (0, 1.0 + i * 0.16, 0.83 + i * 0.002))  # engine louvres
    box(e, K('trim'), (W * 0.7, 0.24, 0.16), (0, 2.18, 0.28))  # diffuser
    for x in (-0.12, 0.12):
        cyl(e, K('chrome'), 0.06, 0.12, (x, 2.24, 0.42), rot=(PI / 2, 0, 0), verts=10)
    return e


def ambulance():
    """The city ambulance: the van in white, a high box body, chevrons, a light bar and side beacons."""
    L, W, Rw, tw = 5.8, 2.1, 0.38, 0.26
    e = asset('ambulance')
    pm = paint('ambulance', (0.96, 0.96, 0.94))
    cab = [(-2.9, 0.3), (-2.9, 0.8), (-2.7, 0.98), (-2.15, 1.15), (-1.7, 2.0), (-1.2, 2.05), (-1.2, 0.3)]
    b = body_cut(e, pm, cab, W * 0.96, Rw, (-2.0,), name='cab')
    glaze_walls(b, [3])
    side_glass(e, W * 0.96, -1.6, 1.62, 0.6, 0.55)
    box(e, pm, (W, 4.1, 2.35), (0, 0.85, 1.6), bevel=0.05)  # the box body
    for sd in (1, -1):
        sx = sd * (W / 2 + 0.006)
        box(e, mat('amb_red', (0.85, 0.08, 0.1)), (0.02, 4.0, 0.24), (sx, 0.85, 1.2))  # red band
        box(e, K('pblue'), (0.02, 4.0, 0.06), (sx, 0.85, 1.38))
        box(e, K('glass'), (0.02, 0.5, 0.5), (sx, -0.4, 1.95))
        box(e, mat('amb_red', (0.85, 0.08, 0.1)), (0.022, 0.12, 0.42), (sx, 1.4, 2.05))  # the cross
        box(e, mat('amb_red', (0.85, 0.08, 0.1)), (0.022, 0.42, 0.12), (sx, 1.4, 2.05))
        box(e, Lm('beaconR' if sd > 0 else 'beaconB'), (0.04, 0.2, 0.12), (sd * (W / 2 + 0.01), 2.8, 2.6))
        box(e, Lm('beaconB' if sd > 0 else 'beaconR'), (0.04, 0.2, 0.12), (sd * (W / 2 + 0.01), -1.1, 2.6))
        arch_trim(e, sd * (W / 2 * 0.96 - 0.01), -2.0, Rw, sd)
        box(e, K('trim'), (0.3, 0.9, 0.06), (sd * (W / 2 - 0.15), 2.0, 0.85))  # rear mudguard
    for i in range(5):  # chevrons on the back doors
        box(e, mat('amb_red', (0.85, 0.08, 0.1)) if i % 2 else mat('amb_yel', (0.98, 0.82, 0.1)), (0.26, 0.02, 0.75), (-0.66 + i * 0.33, 2.91, 1.0), rot=(0, 0.55, 0))
    box(e, K('trim'), (0.014, 0.014, 2.2), (0, 2.91, 1.6))  # rear door split
    box(e, K('trim'), (1.3, 0.3, 0.06), (0, -1.45, 2.08))  # cab light bar
    box(e, Lm('beaconR'), (0.55, 0.24, 0.12), (0.34, -1.45, 2.16), bevel=0.03)
    box(e, Lm('beaconB'), (0.55, 0.24, 0.12), (-0.34, -1.45, 2.16), bevel=0.03)
    lamps(e, L, W, 0.68, 0.9, tail_h=0.4)
    box(e, K('trim'), (W * 0.97, 0.22, 0.18), (0, -L / 2 + 0.07, 0.38), bevel=0.05)
    box(e, K('trim'), (W * 0.97, 0.18, 0.16), (0, L / 2 - 0.05, 0.4), bevel=0.04)
    for tag, (sx, y) in {'FL': (1, -2.0), 'FR': (-1, -2.0), 'RL': (1, 2.0), 'RR': (-1, 2.0)}.items():
        wheel(e, tag, (sx * (W / 2 - tw / 2 + 0.02), y, Rw), Rw, tw, sx)
    return e


def firetruck():
    """A fire engine: a red crew cab, a pump body with roller lockers, a ladder on the roof, a light bar."""
    L, W, Rw, tw = 8.4, 2.45, 0.5, 0.32
    e = asset('firetruck')
    pm = paint('firetruck', (0.82, 0.07, 0.07))
    cab = [(-4.2, 0.55), (-4.2, 1.4), (-4.05, 1.6), (-3.9, 2.75), (-1.6, 2.8), (-1.6, 0.55)]
    b = body_cut(e, pm, cab, W, Rw, (-3.0,), bevel=0.06, name='cab')
    glaze_walls(b, [2])
    side_glass(e, W, -3.25, 2.05, 0.9, 0.8)
    side_glass(e, W, -2.2, 2.05, 0.9, 0.8)
    box(e, K('trim'), (W * 0.8, 6.3, 0.32), (0, 0.9, 0.72))  # chassis
    box(e, pm, (W, 5.6, 2.0), (0, 1.25, 1.85), bevel=0.04)  # pump body
    for sd in (1, -1):
        sx = sd * (W / 2 + 0.008)
        for i in range(4):  # roller-shutter lockers
            box(e, K('chrome'), (0.02, 1.15, 1.45), (sx, -0.95 + i * 1.3, 1.95))
            for r in range(6):
                box(e, K('engine'), (0.024, 1.1, 0.012), (sx, -0.95 + i * 1.3, 1.3 + r * 0.25))
        box(e, K('pwhite'), (0.022, 8.0, 0.1), (sd * (W / 2 + 0.01), 0.0, 1.06))  # white waist stripe
        box(e, mat('amb_yel', (0.98, 0.82, 0.1)), (0.022, 8.0, 0.05), (sd * (W / 2 + 0.012), 0.0, 0.97))
        arch_trim(e, sd * (W / 2 - 0.01), -3.0, Rw, sd)
        box(e, K('trim'), (0.34, 1.6, 0.06), (sd * (W / 2 - 0.17), 2.7, 1.05))
        box(e, K('trim'), (0.14, 0.07, 0.06), (sd * (W / 2 + 0.05), -3.9, 2.3))
        box(e, K('trim'), (0.08, 0.14, 0.4), (sd * (W / 2 + 0.14), -3.9, 2.25), bevel=0.02)
        tube(e, K('chrome'), (sd * 0.9, -1.4, 2.9), (sd * 0.9, 3.9, 2.9), 0.04)  # ladder rails
    for i in range(18):
        box(e, K('chrome'), (1.8, 0.04, 0.04), (0, -1.3 + i * 0.3, 2.9))  # rungs
    box(e, K('trim'), (1.9, 0.3, 0.08), (0, -2.9, 2.84))  # light bar
    box(e, Lm('beaconR'), (0.85, 0.24, 0.14), (0.45, -2.9, 2.94), bevel=0.03)
    box(e, Lm('beaconR'), (0.85, 0.24, 0.14), (-0.45, -2.9, 2.94), bevel=0.03)
    box(e, K('chrome'), (W * 0.98, 0.3, 0.34), (0, -L / 2 + 0.1, 0.72), bevel=0.05)  # bumper
    box(e, K('chrome'), (W * 0.6, 0.05, 0.5), (0, -L / 2 + 0.005, 1.15))  # grille
    for s in (1, -1):
        box(e, Lm('head'), (0.3, 0.06, 0.18), (s * (W / 2 - 0.3), -L / 2 + 0.01, 1.05), bevel=0.02)
        box(e, Lm('indL' if s > 0 else 'indR'), (0.12, 0.06, 0.08), (s * (W / 2 - 0.08), -L / 2 + 0.03, 1.05))
        box(e, Lm('beaconR'), (0.14, 0.06, 0.14), (s * 0.4, -L / 2 + 0.02, 1.5))
        box(e, Lm('brake'), (0.2, 0.06, 0.14), (s * (W / 2 - 0.25), L / 2 - 0.1, 0.95))
        box(e, Lm('indL' if s > 0 else 'indR'), (0.12, 0.06, 0.08), (s * (W / 2 - 0.5), L / 2 - 0.1, 0.95))
        box(e, Lm('rev'), (0.1, 0.06, 0.08), (s * (W / 2 - 0.7), L / 2 - 0.1, 0.95))
    for tag, (sx, y) in {'FL': (1, -3.0), 'FR': (-1, -3.0), 'RL': (1, 2.7), 'RR': (-1, 2.7)}.items():
        wheel(e, tag, (sx * (W / 2 - tw / 2 + 0.02), y, Rw), Rw, tw, sx, 'chrome', nspoke=6)
    return e


def build_all():
    x = 0.0
    F = hero_fleet
    for b in (F.hatchback, taxi, F.police, lambda: hero_coupe.build('coupe', (0.86, 0.12, 0.16)), sportbike, moped, F.van, F.bus, F.truck, heli,
              F.kei, F.tokyo_taxi, london_cab, muscle, F.supercar, F.ambulance, F.firetruck, policebike):
        r = b()
        if isinstance(r, tuple):
            r = r[0]
        place(r, x)
        x += 14.0


def report():
    dg = bpy.context.evaluated_depsgraph_get()
    for root in [o for o in bpy.context.scene.objects if o.name.startswith('asset_')]:
        n = 0
        for o in root.children_recursive:
            if o.type == 'MESH':
                me = o.evaluated_get(dg).to_mesh()
                me.calc_loop_triangles()
                n += len(me.loop_triangles)
                o.evaluated_get(dg).to_mesh_clear()
        print(f'TRIS {root.name[6:]}: {n}')


def export():
    for o in bpy.context.scene.objects:  # the preview spread is for looking at; the game reads each asset alone
        if o.name.startswith('asset_'):
            o.location.x = 0
    path = os.path.join(OUT, 'vehicles.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')


reset()
build_all()
report()
if PREVIEW:
    preview(PREVIEW, view=(1.1, -1.5, 0.6), dist=2.4)
    preview(PREVIEW, view=(-1.2, 1.4, 0.7), dist=2.4, suffix='_rear')
export()
print('DONE')
