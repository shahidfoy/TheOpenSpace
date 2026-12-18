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
def sportbike():
    e = asset('sportbike')
    pm = paint('sportbike', (0.18, 0.42, 0.95))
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


def build_all():
    x = 0.0
    for b in (hatchback, taxi, police, coupe, sportbike, moped):
        r = b()
        if isinstance(r, tuple):
            r = r[0]
        place(r, x)
        x += 6.0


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
