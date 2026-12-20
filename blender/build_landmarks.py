"""Builds the Earth landmarks (procedural, MIT) and exports public/models/landmarks.glb.

Run:  blender --background --factory-startup --python blender/build_landmarks.py -- public/models [preview_dir]

The real structures, at their real heights and proportions, in the game's chunky flat-colour style: the map's
3D buildings stack these as boxes, so the game swaps in these models at their real coordinates
(src/data/landmarks.js). Same conventions as the street kit (build_street.py): metres, up = +Z, one flat colour
per part, `G_...` materials glow (gallery lights, windows, beacons, the clock faces), origin at the base centre.
At night the game floodlights the rest in each landmark's own colour (src/data/landmarks.js).
"""
import bpy
import math
import os
import sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
os.makedirs(OUT, exist_ok=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import *  # noqa: E402,F401,F403


def lerp_prof(prof, z):
    """A piecewise-linear profile [(z, value), ...] at height z."""
    for (z0, v0), (z1, v1) in zip(prof, prof[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0) if z1 > z0 else 0
            return v0 + (v1 - v0) * max(0.0, min(1.0, t))
    return prof[-1][1]


def column(e, chord, brace, levels, centre, half, rc, rb, panel=None, inset=0.35):
    """A square lattice column through `levels` (heights): at each height its centre (x, y) and half-size.
    Four corner chords, an X of braces on every face of every bay, and optionally a dark web panel set just inside
    each face (from afar a lattice reads as a dense surface; the panel keeps it from shimmering into nothing)."""
    corners = lambda z: [(centre(z)[0] + sx * half(z), centre(z)[1] + sy * half(z), z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for za, zb in zip(levels, levels[1:]):
        A, B = corners(za), corners(zb)
        for i in range(4):
            tube(e, chord, A[i], B[i], rc, verts=6)
            j = (i + 1) % 4
            tube(e, brace, A[i], B[j], rb, verts=4)
            tube(e, brace, A[j], B[i], rb, verts=4)
            if panel is not None:
                ca, cb = centre(za), centre(zb)
                q = []
                for P, c in ((A[i], ca), (A[j], ca), (B[j], cb), (B[i], cb)):
                    q.append(Vector((c[0] + (P[0] - c[0]) * (1 - inset * 0.1), c[1] + (P[1] - c[1]) * (1 - inset * 0.1), P[2])))
                quad_face(e, panel, q)
        # a horizontal girder ring at every level
        for i in range(4):
            tube(e, brace, B[i], B[(i + 1) % 4], rb * 1.2, verts=4)


def quad_face(e, material, q):
    me = bpy.data.meshes.new('panel')
    me.from_pydata([tuple(v) for v in q], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new('panel', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    o.parent = e
    # double-sided: a second face the other way round
    me2 = bpy.data.meshes.new('panel2')
    me2.from_pydata([tuple(v) for v in q], [], [(3, 2, 1, 0)])
    o2 = bpy.data.objects.new('panel2', me2)
    bpy.context.scene.collection.objects.link(o2)
    me2.materials.append(material)
    o2.parent = e


def prism(e, material, tri, depth, at, ang):
    """A triangular prism (a gable): tri = [(x, z), ...] in the face, `depth` deep, turned `ang` about Z."""
    ca, sa = math.cos(ang), math.sin(ang)
    v = []
    for dy in (-depth / 2, depth / 2):
        for x, z in tri:
            v.append((at[0] + x * ca - dy * sa, at[1] + x * sa + dy * ca, at[2] + z))
    me = bpy.data.meshes.new('prism')
    me.from_pydata(v, [], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)])
    me.validate()
    o = bpy.data.objects.new('prism', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    o.parent = e


def arch(e, material, plane, a, z0, rise, r, n=14):
    """A semi-elliptic arch in a vertical plane: plane(x, z) → 3D point; spans x from -a to a."""
    pts = [plane(a * math.cos(math.pi * i / n), z0 + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(pts, pts[1:]):
        tube(e, material, p, q, r, verts=6)


# ---------------------------------------------------------------- the Eiffel Tower (Paris, 1889; 330 m)
def eiffel():
    e = asset('eiffel')
    iron = M((0.56, 0.45, 0.34))     # 'Eiffel Tower brown', a warm bronze
    web = M((0.4, 0.32, 0.25))
    gold = mat('G_gold', (1.0, 0.72, 0.32))
    W = lambda z: 62.5 * math.exp(-z / 92.0)          # the outer half-width: the famous exponential curve
    S = lambda z: lerp_prof([(0, 7.5), (57, 5.5), (116, 4.2), (180, 3.6)], z)  # a leg's half-size
    # four legs, each a lattice column leaning in along the curve, to where they meet above the second floor
    lv = [0, 10, 22, 36, 50, 57, 72, 88, 104, 116, 136, 158, 180]
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        c = lambda z, sx=sx, sy=sy: (sx * (W(z) - S(z)), sy * (W(z) - S(z)))
        column(e, iron, iron, lv, c, S, 0.9, 0.38, panel=web)
    # the single shaft from there to the top
    lv2 = [180, 200, 222, 246, 276]
    column(e, iron, iron, lv2, lambda z: (0, 0), lambda z: max(2.6, W(z)), 0.7, 0.3)
    # the four great arches under the first floor
    for k in range(4):
        ang = k * math.pi / 2
        ca, sa = math.cos(ang), math.sin(ang)
        def plane(x, z, ca=ca, sa=sa):
            y = -(W(z) - S(z) * 0.5)
            return (x * ca - y * sa, x * sa + y * ca, z)
        arch(e, iron, plane, 38.0, 8.0, 31.0, 0.85)
        arch(e, iron, plane, 41.0, 8.0, 36.0, 0.5)
    # floors: the first (57 m) and second (116 m) with their galleries, the top (276 m) and the lantern and mast
    for z, w, h in ((57, 35.5, 7.0), (115, 21.0, 5.0)):
        box(e, M((0.38, 0.3, 0.23)), (w * 2, w * 2, h * 0.35), (0, 0, z + h * 0.18))
        box(e, M('glassdk'), (w * 2 - 2, w * 2 - 2, h * 0.5), (0, 0, z + h * 0.6))
        box(e, iron, (w * 2 + 0.6, w * 2 + 0.6, h * 0.12), (0, 0, z + h * 0.95))
        for sx in (-1, 1):  # the gold line along each gallery
            box(e, gold, (w * 2 + 0.8, 0.3, 0.3), (0, sx * (w + 0.4), z + h * 0.9))
            box(e, gold, (0.3, w * 2 + 0.8, 0.3), (sx * (w + 0.4), 0, z + h * 0.9))
    box(e, M((0.38, 0.3, 0.23)), (17, 17, 1.0), (0, 0, 276.5))
    box(e, M('glassdk'), (15, 15, 4.0), (0, 0, 279.5))
    box(e, iron, (18, 18, 0.8), (0, 0, 282))
    box(e, iron, (9, 9, 8), (0, 0, 286))
    cyl(e, iron, 3.0, 8, (0, 0, 294), verts=8)
    cyl(e, M('white'), 1.2, 22, (0, 0, 309), verts=8)
    cyl(e, M('red'), 0.6, 8, (0, 0, 324), verts=6)
    cyl(e, mat('G_beacon', (1.0, 0.95, 0.85)), 1.6, 1.4, (0, 0, 298.5), verts=12)  # the searchlight
    return e


# ---------------------------------------------------------------- Tokyo Tower (1958; 333 m)
def tokyo_tower():
    e = asset('tokyotower')
    orange, white = M((1.0, 0.36, 0.1)), M((0.95, 0.94, 0.92))
    W = lambda z: lerp_prof([(0, 40), (40, 26), (90, 15), (150, 9.5), (223, 5.6), (250, 4.2)], z)
    # aviation bands, orange and white, from the top down (orange at both ends)
    bands = [(0, 78, orange), (78, 100, white), (100, 122, orange), (122, 145, white), (145, 160, orange),
             (160, 180, white), (180, 202, orange), (202, 223, white), (223, 250, orange)]
    for z0, z1, col in bands:
        lv = [z0 + (z1 - z0) * i / 2 for i in range(3)] if z1 - z0 > 20 else [z0, z1]
        if z1 <= 60:
            continue
        column(e, col, col, lv, lambda z: (0, 0), W, 0.75, 0.42)
    # the four legs below 60 m, each a column of its own, and the arches between them
    S = lambda z: lerp_prof([(0, 5.0), (60, 3.0)], z)
    lv = [0, 12, 26, 42, 60]
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        c = lambda z, sx=sx, sy=sy: (sx * (W(z) - S(z)), sy * (W(z) - S(z)))
        column(e, orange, orange, lv + [78], c, lambda z: S(min(z, 60)) if z <= 60 else 3.0, 0.9, 0.42)
    for k in range(4):
        ang = k * math.pi / 2
        ca, sa = math.cos(ang), math.sin(ang)
        def plane(x, z, ca=ca, sa=sa):
            y = -(W(z) - 2.0)
            return (x * ca - y * sa, x * sa + y * ca, z)
        arch(e, orange, plane, 24.0, 4.0, 22.0, 0.8)
    # the Main Deck (150 m) and the Top Deck (250 m): white boxes with a band of windows
    for z, w, h in ((145, 15.5, 11), (223, 7.5, 7)):
        box(e, white, (w * 2, w * 2, h), (0, 0, z + h / 2), bevel=0.4)
        box(e, M('glassdk'), (w * 2 + 0.3, w * 2 + 0.3, h * 0.45), (0, 0, z + h * 0.55))
        box(e, mat('G_window', (1.0, 0.85, 0.6)), (w * 2 + 0.4, w * 2 + 0.4, h * 0.12), (0, 0, z + h * 0.55))
    # the antenna mast, banded too
    for i, (z0, z1) in enumerate([(250, 265), (265, 280), (280, 295), (295, 310), (310, 322), (322, 333)]):
        r = 2.4 - i * 0.35
        cyl(e, white if i % 2 else orange, r, z1 - z0, (0, 0, (z0 + z1) / 2), verts=8, r2=r - 0.3)
    cyl(e, mat('G_red', (1.0, 0.15, 0.1)), 0.9, 1.2, (0, 0, 333.4), verts=8)
    return e


# ---------------------------------------------------------------- the Elizabeth Tower, 'Big Ben' (London, 1859; 96 m)
def big_ben():
    e = asset('bigben')
    stone, dark = M((0.86, 0.77, 0.58)), M((0.62, 0.53, 0.38))
    gold, slate = M((0.86, 0.66, 0.22)), M((0.27, 0.31, 0.38))
    face = mat('G_clock', (1.0, 0.96, 0.84))
    H = 6.0  # the shaft's half-width (12 m square)
    box(e, stone, (2 * H + 1.2, 2 * H + 1.2, 3.0), (0, 0, 1.5), bevel=0.2)   # plinth
    box(e, stone, (2 * H, 2 * H, 55), (0, 0, 27.5))
    # the Gothic panelling: recessed vertical strips between buttresses, string courses every storey
    for k in range(4):
        ang = k * math.pi / 2
        ca, sa = math.cos(ang), math.sin(ang)
        rot = (0, 0, ang)
        for i in range(-2, 3):
            x, y = i * 2.2, -H - 0.02
            box(e, dark, (1.1, 0.1, 48), (x * ca - y * sa, x * sa + y * ca, 29), rot=rot)
        for x in (-H, H):  # corner buttresses
            y = -H - 0.25
            box(e, stone, (0.9, 0.6, 62), (x * ca - y * sa, x * sa + y * ca, 31), rot=rot)
        for z in range(6, 55, 7):
            y = -H - 0.15
            box(e, stone, (2 * H + 0.4, 0.4, 0.45), (-y * sa, y * ca, z), rot=rot)
        # the clock stage: a dial 7 m across in a gilded square, under a pointed gable
        y = -H - 0.55
        cx, cy = -y * sa, y * ca
        box(e, gold, (8.8, 0.6, 8.8), (cx, cy, 61), rot=rot)
        cyl(e, face, 3.5, 0.3, (-(y - 0.4) * sa, (y - 0.4) * ca, 61), rot=(math.pi / 2, 0, ang), verts=28)
        # the hands at ten past ten, and the twelve hour marks
        hy = y - 0.55
        hx, hyy = -hy * sa, hy * ca
        for (ln, a_, w) in ((2.0, math.radians(-60), 0.28), (2.9, math.radians(60), 0.18)):
            dx, dz = math.sin(a_) * ln / 2, math.cos(a_) * ln / 2
            box(e, M('black'), (w, 0.08, ln), (hx + dx * ca, hyy + dx * sa, 61 + dz), rot=(0, -a_, ang))
        for h in range(12):
            a_ = h * math.pi / 6
            dx, dz = math.sin(a_) * 3.0, math.cos(a_) * 3.0
            box(e, M('black'), (0.18, 0.06, 0.6), (hx + dx * ca, hyy + dx * sa, 61 + dz), rot=(0, -a_, ang))
        # the gable over the clock and the pinnacles at the stage's corners
        prism(e, stone, [(-4.6, 0), (4.6, 0), (0, 3.6)], 0.8, (-(y + 0.1) * sa, (y + 0.1) * ca, 65.4), ang)
    box(e, stone, (2 * H + 1.4, 2 * H + 1.4, 1.2), (0, 0, 55.6))
    box(e, stone, (2 * H + 0.8, 2 * H + 0.8, 12), (0, 0, 62))
    box(e, stone, (2 * H + 1.6, 2 * H + 1.6, 1.0), (0, 0, 68.5))
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        cyl(e, stone, 0.9, 7, (sx * (H + 0.6), sy * (H + 0.6), 72.5), verts=6, r2=0.1)
        cyl(e, gold, 0.25, 1.5, (sx * (H + 0.6), sy * (H + 0.6), 76.5), verts=6, r2=0.02)
    # the belfry: open arches on every side (Big Ben itself hangs in there)
    box(e, stone, (2 * H - 0.6, 2 * H - 0.6, 7), (0, 0, 72.5))
    for k in range(4):
        ang = k * math.pi / 2
        ca, sa = math.cos(ang), math.sin(ang)
        for i in (-1, 0, 1):
            x, y = i * 3.2, -(H - 0.3) - 0.05
            box(e, M((0.12, 0.11, 0.12)), (2.0, 0.2, 5.0), (x * ca - y * sa, x * sa + y * ca, 72.3), rot=(0, 0, ang))
    # the spire: a steep slate pyramid with gilded ribs, a lantern, and the cross on top
    cyl(e, slate, 7.6, 15, (0, 0, 83.5), verts=4, r2=1.6, rot=(0, 0, math.pi / 4))
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        tube(e, gold, (sx * 5.2, sy * 5.2, 76.2), (sx * 1.1, sy * 1.1, 90.8), 0.22, verts=4)
    box(e, slate, (2.6, 2.6, 2.6), (0, 0, 92.2))
    cyl(e, gold, 1.0, 2.6, (0, 0, 94.6), verts=6, r2=0.08)
    box(e, gold, (0.15, 0.15, 1.6), (0, 0, 96.4))
    box(e, gold, (0.9, 0.15, 0.15), (0, 0, 96.7))
    return e


# ---------------------------------------------------------------- Shibuya, around the Scramble (skins on the map's own
# buildings: each ring is the building's footprint in OpenStreetMap, in metres east and north of its landmark's point
# (src/data/landmarks.js). The map's building stays underneath (its ground floor, shops, roof and collisions); these
# dress it from above the shop fascia (4.4 m) up. `S_` materials are video screens: the game plays its own animated
# graphics on them.
def scene_ring(pts, ax, az):
    """Map-space points (x east, z south) to Blender (x east, y north) around the anchor."""
    return [(x - ax, -(z - az)) for x, z in pts]


def ring_area(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def edges(r):
    """Each edge: start, end, unit direction, outward normal, length."""
    sg = 1 if ring_area(r) > 0 else -1
    out = []
    for i in range(len(r)):
        a, b = r[i], r[(i + 1) % len(r)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        if L < 0.3:
            continue
        u = (dx / L, dy / L)
        out.append((a, b, u, (sg * u[1], -sg * u[0]), L))
    return out


def offset(r, d):
    """The ring pushed out by d (mitred corners, capped)."""
    E = edges(r)
    res = []
    for i in range(len(E)):
        n0, n1 = E[i - 1][3], E[i][3]
        mx, my = n0[0] + n1[0], n0[1] + n1[1]
        k = mx * n1[0] + my * n1[1]
        k = max(k, 0.35)
        p = E[i][0]
        res.append((p[0] + mx / k * d, p[1] + my / k * d))
    return res


def skin(e, material, r, z0, z1, d=0.0, cap=False):
    """Walls along a ring from z0 to z1, pushed out by d; with a roof cap if asked."""
    r = offset(r, d) if d else r
    sg = 1 if ring_area(r) > 0 else -1
    verts, faces = [], []
    n = len(r)
    for i in range(n):
        verts += [(r[i][0], r[i][1], z0), (r[i][0], r[i][1], z1)]
    for i in range(n):
        j = (i + 1) % n
        q = [i * 2, j * 2, j * 2 + 1, i * 2 + 1]
        faces.append(q if sg > 0 else q[::-1])
    if cap:
        top = [i * 2 + 1 for i in range(n)]
        faces.append(top if sg > 0 else top[::-1])
    me = bpy.data.meshes.new('skin')
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new('skin', me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(material)
    o.parent = e
    return o


def on_edges(r, d, step, fn, margin=0.6):
    """fn(x, y, ang, normal) at every `step` metres along each edge of the ring pushed out by d."""
    for a, b, u, nrm, L in edges(offset(r, d)):
        k = max(1, int((L - 2 * margin) // step))
        for i in range(k + 1):
            t = margin + (L - 2 * margin) * i / k
            fn(a[0] + u[0] * t, a[1] + u[1] * t, math.atan2(u[1], u[0]), nrm)


def bands(e, material, r, d, zs, h, depth):
    """Horizontal bands (floor slabs, ledges) around the ring at heights zs."""
    for a, b, u, nrm, L in edges(offset(r, d)):
        ang = math.atan2(u[1], u[0])
        cx, cy = (a[0] + b[0]) / 2 + nrm[0] * depth / 2, (a[1] + b[1]) / 2 + nrm[1] * depth / 2
        for z in zs:
            box(e, material, (L + depth, depth, h), (cx, cy, z), rot=(0, 0, ang))


SHIBUYA = {  # footprints from OpenStreetMap (map metres) and heights
    'qfront': ((-10.5, -37.7), 46.9, [(-22.3, -54.7), (7.3, -46.0), (3.4, -29.5), (-8.3, -27.0), (-14.6, -28.0), (-28.2, -41.1)]),
    'scramble_tower': ((148.6, 124.8), 230.9, [(170.7, 85.2), (196.0, 148.3), (140.7, 171.6), (117.8, 113.4), (117.8, 105.6)]),
}


def shibuya_qfront():
    """The glass corner block facing the Scramble: a dark glass curtain wall in a silver grid, a silver crown band,
    and the giant video screen over the crossing (on the south face)."""
    e = asset('qfront')
    (ax, az), H, pts = SHIBUYA['qfront']
    r = scene_ring(pts, ax, az)
    silver = M((0.8, 0.82, 0.84))
    skin(e, M((0.12, 0.2, 0.26)), r, 4.4, H + 0.9, 0.18)                               # the glass
    def mullion(x, y, ang, nrm):
        box(e, silver, (0.12, 0.28, H + 0.9 - 4.4), (x + nrm[0] * 0.14, y + nrm[1] * 0.14, (H + 0.9 + 4.4) / 2), rot=(0, 0, ang))
    on_edges(r, 0.18, 1.6, mullion, margin=0.2)
    bands(e, silver, r, 0.18, [4.4 + 4.0 * i for i in range(int((H - 4.4) / 4.0) + 1)], 0.3, 0.32)
    bands(e, silver, r, 0.2, [H + 0.2], 1.6, 0.5)                                       # the crown band
    # the screen: on the south face (map edge (3.4, -29.5) to (-8.3, -27)), standing off the glass in a dark frame
    a, b = r[2], r[3]
    ux, uy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(ux, uy)
    ux, uy = ux / L, uy / L
    nx, ny = (uy, -ux) if ring_area(r) > 0 else (-uy, ux)
    cx, cy, ang = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.atan2(uy, ux)
    W, Hs, z0 = L - 0.8, 15.0, 15.5
    box(e, M('dark'), (W + 0.6, 0.6, Hs + 0.6), (cx + nx * 0.55, cy + ny * 0.55, z0 + Hs / 2), rot=(0, 0, ang))
    box(e, mat('S_screen', (1.0, 1.0, 1.0)), (W, 0.1, Hs), (cx + nx * 0.9, cy + ny * 0.9, z0 + Hs / 2), rot=(0, 0, ang + math.pi))
    for k in (-1, 1):                                                                   # its brackets
        box(e, M('steel'), (0.3, 0.6, 0.3), (cx + ux * k * W * 0.35 + nx * 0.3, cy + uy * k * W * 0.35 + ny * 0.3, z0 - 0.2), rot=(0, 0, ang))
    return e


def shibuya_drum():
    """The silver drum at the tip of the wedge where Dogenzaka and Bunkamura-dori fork, with a lit sign pylon over
    it (our own coloured panels, no lettering). Origin: the drum's centre."""
    e = asset('shibuya_drum')
    R, z0, z1 = 6.7, 4.4, 44.0
    silver = M((0.82, 0.84, 0.86))
    cyl(e, silver, R, z1 - z0, (0, 0, (z0 + z1) / 2), verts=40)
    for i in range(int((z1 - z0) / 1.1)):                                              # the drum's ribs
        cyl(e, M((0.66, 0.68, 0.7)), R + 0.12, 0.12, (0, 0, z0 + 0.6 + i * 1.1), verts=40)
    # a vertical glass slot toward the crossing (east) and a lit band under the cornice
    box(e, M((0.14, 0.22, 0.3)), (0.6, 3.0, z1 - z0 - 4), (R - 0.15, 0, (z0 + z1) / 2))
    cyl(e, mat('G_drum', (1.0, 0.92, 0.82)), R + 0.2, 0.5, (0, 0, z1 - 1.4), verts=40)
    cyl(e, M((0.6, 0.62, 0.64)), R + 0.4, 0.8, (0, 0, z1 + 0.4), verts=40)              # cornice
    cyl(e, M('dark'), R - 0.2, 0.3, (0, 0, z0 - 0.15), verts=40)                        # soffit over the entrance
    # the sign pylon: a steel frame on the roof carrying stacked lit panels, facing the crossing
    px = 1.5
    for dy in (-1.6, 1.6):
        box(e, M('steel'), (0.35, 0.35, 16.0), (px, dy, z1 + 8.0))
    for i in range(6):
        box(e, M('steel'), (0.3, 3.5, 0.25), (px, 0, z1 + 1.0 + i * 3.0))
    cols = [(1.0, 0.3, 0.55), (1.0, 0.85, 0.2), (0.2, 0.85, 0.95), (1.0, 0.5, 0.15), (0.6, 0.4, 1.0)]
    for i, c in enumerate(cols):
        box(e, mat('G_pylon%d' % i, c), (0.4, 3.0, 2.6), (px + 0.3, 0, z1 + 2.5 + i * 2.9))
    box(e, mat('G_pylon_cap', (1.0, 1.0, 1.0)), (0.5, 3.4, 0.35), (px + 0.3, 0, z1 + 16.2))
    return e


def shibuya_tower():
    """The 231 m station tower: a pale glass skin between white fins, a band at every floor, and on top an open
    roof deck behind a tall glass balustrade, its edge lit, with a core and aviation lights."""
    e = asset('scramble_tower')
    (ax, az), H, pts = SHIBUYA['scramble_tower']
    r = scene_ring(pts, ax, az)
    white = M((0.93, 0.94, 0.95))
    skin(e, M((0.46, 0.57, 0.66)), r, 4.4, H, 0.25)
    def fin(x, y, ang, nrm):
        box(e, white, (0.35, 0.7, H - 4.4), (x + nrm[0] * 0.35, y + nrm[1] * 0.35, (H + 4.4) / 2), rot=(0, 0, ang))
    on_edges(r, 0.25, 3.2, fin, margin=0.3)
    bands(e, M((0.7, 0.75, 0.8)), r, 0.25, [4.4 + 4.6 * i for i in range(int((H - 4.4) / 4.6))], 0.35, 0.4)
    # the crown: a solid band, then the roof deck
    bands(e, white, r, 0.3, [H - 3.0], 6.0, 0.7)
    skin(e, M((0.58, 0.62, 0.64)), r, H - 0.1, H, 0.3, cap=True)                         # deck floor
    skin(e, M((0.7, 0.85, 0.9)), r, H, H + 2.0, 0.1)                                     # glass balustrade
    bands(e, mat('G_deck', (1.0, 0.95, 0.85)), r, 0.35, [H + 0.05], 0.12, 0.2)          # the lit edge
    box(e, M((0.82, 0.84, 0.86)), (22.0, 14.0, 9.0), (0, 0, H + 4.5))                    # lift and stair core
    box(e, M((0.4, 0.42, 0.44)), (23.0, 15.0, 0.6), (0, 0, H + 9.3))
    for (x, y) in r:                                                                      # aviation lights
        cyl(e, mat('G_red', (1.0, 0.15, 0.1)), 0.35, 0.6, (x * 0.96, y * 0.96, H + 2.4), verts=8)
    return e


def build_all():
    x = 0.0
    for b in (eiffel, tokyo_tower, big_ben, shibuya_qfront, shibuya_drum, shibuya_tower):
        e = b()
        place(e, x)
        x += 200.0


def merge():
    """One mesh per material per landmark (thousands of girders as separate objects bloat the file and the load)."""
    for root in [o for o in bpy.data.objects if o.name.startswith('asset_')]:
        groups = {}
        for o in [c for c in root.children if c.type == 'MESH']:
            groups.setdefault(o.data.materials[0].name, []).append(o)
        for objs in groups.values():
            if len(objs) < 2:
                continue
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            bpy.ops.object.convert(target='MESH')  # apply the bevel modifiers first
            bpy.ops.object.join()


def export():
    path = os.path.join(OUT, 'landmarks.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')


reset()
build_all()
merge()
export()
preview(PREVIEW, view=(0.9, -1.4, 0.35), dist=2.3, size=640)
print('DONE')
