"""Builds the landmarks of Asia, Africa, the Middle East and Oceania (procedural, MIT) and exports
public/models/landmarks_east.glb.

Run:  blender --background --factory-startup --python blender/build_landmarks_east.py -- public/models [preview_dir] [id,id]
      (ids: preview only those; the file always holds them all)

The same conventions as build_landmarks.py: metres, up = +Z, one flat colour per part, `G_...` materials glow, origin
at the base centre, +X the landmark's right and +Y its back once the game has turned it by its heading (for heading 0,
east and north). Positions, footprints and headings are read off OpenStreetMap (src/data/landmarksEast.js holds the
points); heights and proportions are the real ones. Everything stands a few metres into the ground, for slopes.

These are big buildings of many repeated parts, so the pieces are written straight into one mesh per material (class K)
rather than made one Blender object at a time.
"""
import bpy
import json
import math
import os
import random
import sys
from contextlib import contextmanager
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
ONLY = argv[2].split(',') if len(argv) > 2 else None
os.makedirs(OUT, exist_ok=True)

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from toolkit import M, asset, mat, place, preview, reset  # noqa: E402

reset()  # (before the first material: it empties the file)

TAU = math.tau
rad = math.radians
# the lit parts, warm unless said otherwise
glow = lambda c=(1.0, 0.82, 0.5): mat('G_%02x%02x%02x' % tuple(int(v * 255) for v in c), c)


def lerp(a, b, t):
    return a + (b - a) * t


def prof(p, z):
    """A piecewise-linear profile [(z, value), ...] at height z."""
    for (z0, v0), (z1, v1) in zip(p, p[1:]):
        if z <= z1:
            return lerp(v0, v1, max(0.0, min(1.0, (z - z0) / (z1 - z0) if z1 > z0 else 0)))
    return p[-1][1]


def circle(r, n=16, phase=0.0, at=(0, 0), ry=None):
    return [(at[0] + r * math.cos(phase + TAU * i / n), at[1] + (ry or r) * math.sin(phase + TAU * i / n)) for i in range(n)]


def rect(w, d, at=(0, 0), chamfer=0.0):
    x, y, c = w / 2, d / 2, chamfer
    p = [(-x, -y), (x, -y), (x, y), (-x, y)] if not c else \
        [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)]
    return [(a + at[0], b + at[1]) for a, b in p]


def ccw(p):
    return p if sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) > 0 else p[::-1]


def arch_pts(w, h, spring, n=5):
    """A pointed arch's outline (or a round or flat one, where it is no taller than half its width), from the foot of
    its left jamb over the top to the foot of its right one: (x, z)."""
    a, r = w / 2, h - spring
    left = []
    c = (r * r - a * a) / (2 * a)
    for i in range(n + 1):
        if r > a * 1.02:
            t = math.asin(min(1, r / (a + c))) * i / n
            left.append((c - (a + c) * math.cos(t), spring + (a + c) * math.sin(t)))
        else:
            t = math.pi / 2 * i / n
            left.append((-a * math.cos(t), spring + r * math.sin(t)))
    left[-1] = (0, h)
    return [(-a, 0)] + left + [(-x, z) for x, z in left[-2::-1]] + [(a, 0)]


def onion(r, h, z0=0.0, bulge=1.1, n=8):
    """The profile of a Mughal dome: out a little past its drum, then in over an S to a point."""
    out = []
    for i in range(n + 1):
        t = i / n
        k = lerp(1, bulge, math.sin(min(1, t / 0.28) * math.pi / 2)) if t < 0.28 else bulge * math.cos((t - 0.28) / 0.72 * math.pi / 2) ** 0.8
        out.append((max(0.02, r * k), z0 + h * (t if t < 0.75 else 0.75 + (t - 0.75) * 1.0)))
    return out


def cap(r, h, z0=0.0, n=6):
    """The profile of a plain dome (h = r: a half ball)."""
    return [(max(0.01, r * math.cos(math.pi / 2 * i / n)), z0 + h * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]


class K:
    """One landmark's geometry: faces by material, under a stack of placings."""

    def __init__(self, name):
        self.name, self.g, self.T = name, {}, Matrix()

    @contextmanager
    def at(self, x=0, y=0, z=0, deg=0, s=1, sx=1):
        """What is drawn inside stands at (x, y, z), turned deg (anticlockwise from above), at scale s."""
        was = self.T
        self.T = was @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rad(deg), 4, 'Z') @ Matrix.Diagonal((s * sx, s, s, 1))
        yield
        self.T = was

    def around(self, n, r=0, deg=0):
        """n copies round the middle, each at (0, -r) before its turn: -y faces out."""
        for i in range(n):
            with self.at(deg=deg + 360 * i / n):
                with self.at(y=-r):
                    yield i

    def _g(self, m):
        return self.g.setdefault(m.name, (m, [], [], []))

    def face(self, m, pts, out=None, smooth=False, both=False):
        """A flat polygon; out: roughly which way it looks (else the points' own winding says)."""
        if out is not None:
            n = Vector((0, 0, 0))
            for p, q in zip(pts, pts[1:] + pts[:1]):
                n += Vector(p).cross(Vector(q))
            if n.dot(Vector(out)) < 0:
                pts = pts[::-1]
        _, V, F, S = self._g(m)
        k = len(V)
        V.extend((self.T @ Vector(p))[:] for p in pts)
        F.append(list(range(k, k + len(pts))))
        S.append(smooth)
        if both:
            F.append(list(range(k, k + len(pts)))[::-1])
            S.append(smooth)

    def grid(self, m, rows, closed=True, smooth=False, both=False):
        """Quads between rows of points (each row anticlockwise from above, going up: the faces look out)."""
        _, V, F, S = self._g(m)
        k, n = len(V), len(rows[0])
        for r in rows:
            V.extend((self.T @ Vector(p))[:] for p in r)
        for j in range(len(rows) - 1):
            for i in range(n if closed else n - 1):
                a, b = k + j * n + i, k + j * n + (i + 1) % n
                q = [a, b, b + n, a + n]
                F.append(q); S.append(smooth)
                if both:
                    F.append(q[::-1]); S.append(smooth)

    def loft(self, m, rings, top=True, bottom=False, smooth=False):
        """A solid through level rings [(outline, z), ...]."""
        rows = [[(x, y, z) for x, y in r] for r, z in rings]
        self.grid(m, rows, smooth=smooth)
        if top:
            self.face(m, rows[-1], (0, 0, 1))
        if bottom:
            self.face(m, rows[0], (0, 0, -1))

    def prism(self, m, poly, z0, z1, top=True, taper=1.0, bottom=False):
        poly = ccw(poly)
        self.loft(m, [(poly, z0), ([(x * taper, y * taper) for x, y in poly], z1)], top, bottom)

    def box(self, m, w, d, h, x=0, y=0, z=0, deg=0, taper=1.0, bottom=False):
        """A box standing on (x, y, z)."""
        with self.at(x, y, z, deg):
            self.prism(m, rect(w, d), 0, h, True, taper, bottom)

    def lathe(self, m, p, n=16, x=0, y=0, smooth=True, phase=0.0, top=True, ry=1.0):
        """A round thing from its profile [(r, z), ...], upward."""
        self.loft(m, [([(x + a, y + b * ry) for a, b in circle(max(r, 0.01), n, phase)], z) for r, z in p], top and p[-1][0] > 0.05, smooth=smooth)

    def cyl(self, m, r, z0, z1, x=0, y=0, n=12, r2=None, top=True, smooth=True):
        self.lathe(m, [(r, z0), (r if r2 is None else r2, z1)], n, x, y, smooth, top=top)

    def tube(self, m, a, b, r, n=5, r2=None):
        a, b = Vector(a), Vector(b)
        q = (b - a).to_track_quat('Z', 'Y')
        rows = []
        for p, rr in ((a, r), (b, r2 or r)):
            rows.append([tuple(p + q @ Vector((rr * math.cos(TAU * i / n), rr * math.sin(TAU * i / n), 0))) for i in range(n)])
        self.grid(m, rows, smooth=n > 5)

    def beam(self, m, a, b, w, h):
        """A square-cut member from a to b, w wide (level) and h deep."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        s = d.cross(Vector((0, 0, 1)))
        s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0))
        u = s.cross(d)
        rows = [[tuple(p + s * i * w / 2 + u * j * h / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for p in (a, b)]
        self.grid(m, [r[::-1] for r in rows])
        self.face(m, rows[0], tuple(-d)); self.face(m, rows[1], tuple(d))

    # pieces on a wall that faces -y, its foot in the middle at (x, y, z)
    def panel(self, m, w, h, spring=None, x=0, y=0, z=0, n=5, foot=0.0):
        """A flat arched panel (a window, a blind arch); no spring: square-headed."""
        p = arch_pts(w, h, spring, n) if spring is not None else [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]
        self.face(m, [(x + a, y, z + max(b, foot)) for a, b in p], (0, -1, 0))

    def niche(self, wall, back, W, H, w, h, spring, depth, x=0, y=0, z=0, out=0.0, n=5, reveal=None):
        """A gateway: a slab W x H standing `out` in front of the wall at y, with a real arched recess of w x h."""
        A = arch_pts(w, h, spring, n)
        f = y - out
        P = lambda q, yy: (x + q[0], yy, z + q[1])
        self.face(wall, [P(q, f) for q in [(-W / 2, 0), (-W / 2, H), (W / 2, H), (W / 2, 0)] + A[::-1]], (0, -1, 0))
        for a, b in zip(A, A[1:]):
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - spring * 0.6)
            self.face(reveal or wall, [P(a, f), P(b, f), P(b, f + depth), P(a, f + depth)], (-mid[0], 0, -mid[1]))
        self.face(back, [P(q, f + depth) for q in A], (0, -1, 0))
        if out > 0:
            for s in (-1, 1):
                self.face(wall, [(x + s * W / 2, f, z), (x + s * W / 2, f, z + H), (x + s * W / 2, y + 0.5, z + H), (x + s * W / 2, y + 0.5, z)], (s, 0, 0))
            self.face(wall, [(x - W / 2, f, z + H), (x + W / 2, f, z + H), (x + W / 2, y + 0.5, z + H), (x - W / 2, y + 0.5, z + H)], (0, 0, 1))

    def gable(self, m, w, d, h, x=0, y=0, z=0, deg=0, ends=None):
        """A pitched roof, its ridge along x (w long, d deep), h tall."""
        with self.at(x, y, z, deg):
            a, b = w / 2, d / 2
            for s in (-1, 1):
                self.face(m, [(-a, s * b, 0), (a, s * b, 0), (a, 0, h), (-a, 0, h)], (0, s, 1))
                self.face(ends or m, [(s * a, -b, 0), (s * a, b, 0), (s * a, 0, h)], (s, 0, 0))
            self.face(m, rect3(w, d, 0), (0, 0, -1))

    def done(self):
        e = asset(self.name)
        tris = 0
        for m, V, F, S in self.g.values():
            me = bpy.data.meshes.new(self.name)
            me.from_pydata(V, [], F)
            me.polygons.foreach_set('use_smooth', S)
            me.materials.append(m)
            me.update()
            o = bpy.data.objects.new(self.name, me)
            bpy.context.scene.collection.objects.link(o)
            o.parent = e
            tris += sum(len(f) - 2 for f in F)
        print(f'  {self.name}: {tris} triangles')
        return e


def rect3(w, d, z):
    return [(x, y, z) for x, y in rect(w, d)]


# ================================================================ Giza (Egypt, about 2560 BC)
SAND, SAND2, SAND3 = M((0.68, 0.6, 0.47)), M((0.655, 0.575, 0.445)), M((0.6, 0.52, 0.4))
CASING = M((0.73, 0.68, 0.58))


def pyramid(k, base, h, courses, casing=0.0, seed=1, x=0, y=0, cap_flat=0.0):
    """A pyramid in stone courses, each a little step, their colours varying as the weathered stone does; `casing`:
    the share at the top that keeps its smooth facing."""
    R = random.Random(seed)
    tones = [SAND, SAND, SAND, SAND2, SAND2]
    side = lambda z: base * (1 - z / h)
    with k.at(x, y):
        z, n = 0.0, courses
        for i in range(n):
            z1 = h * (i + 1) / n
            if casing and z / h > 1 - casing:
                break
            a, b = side(z), side(z1)
            if z1 > h - cap_flat:
                break
            m = R.choice(tones)
            lo, hi = rect(a, a), rect(a - (a - b) * 0.8, a - (a - b) * 0.8)
            k.loft(m, [(lo, z if i else -8.0), (hi, z1), (rect(b, b), z1)], top=False)
            # blocks weathered loose on the ledges and gaps where others fell
            for _ in range(1 if i % 2 or base < 60 else 2):
                s, u, w = R.randrange(4), R.uniform(-0.46, 0.46) * b, R.uniform(1.2, 3.2)
                with k.at(deg=90 * s):
                    k.box(R.choice(tones), w, w * 0.7, (z1 - z) * R.uniform(0.3, 0.6), u, -(b / 2 + (a - b) * 0.12), z1 - 0.02)
            z = z1
        if casing:
            a = side(z)
            k.loft(CASING, [(rect(a + 2.2, a + 2.2), z), (rect(0.6, 0.6), h)], bottom=True)
        else:
            k.face(SAND, rect3(side(z), side(z), z), (0, 0, 1))


def khufu():
    k = K('khufu')
    pyramid(k, 230.3, 146.6, 104, seed=3, cap_flat=8.0)
    # the entrance on the north face, under its great gabled blocks
    with k.at(7, 115.2 - 15 * 0.79, 15, 180):
        k.box(SAND3, 12, 6, 9, 0, 1, -2)
        k.panel(M((0.16, 0.12, 0.09)), 4.5, 6.5, 3.2, 0, -2.1, -1)
        for s in (-1, 1):
            k.beam(SAND, (s * 5.2, -2.3, 3.5), (0, -2.3, 7.6), 1.4, 1.5)
    # the three queens' pyramids along its east side
    for i, y in enumerate((-34.0, -92.5, -144.0)):
        pyramid(k, 47, 30 if i else 24, 20, seed=11 + i, x=192.3, y=y, cap_flat=6 if i == 0 else 3)
    return k.done()


def khafre():
    k = K('khafre')
    pyramid(k, 215.3, 143.5, 100, casing=0.24, seed=5)
    return k.done()


def menkaure():
    k = K('menkaure')
    pyramid(k, 105, 65.5, 48, seed=7, cap_flat=3.5)
    # the breach a sultan's men cut in its north face
    with k.at(0, 40.0, 14, 180):
        k.panel(M((0.42, 0.33, 0.21)), 7, 22, None, 0, -4.2, 0)
    for i, (x, y) in enumerate(((50.0, -98.4), (4.1, -98.4), (-43.7, -97.7))):
        pyramid(k, 38 if i == 0 else 33, 28 if i == 0 else 21, 18 if i == 0 else 7, seed=21 + i, x=x, y=y, cap_flat=1 if i == 0 else 5)
    return k.done()


# The tombs in rows about the pyramids (low flat mastabas), as mapped: x, y (metres east and north of the landmark's
# point), length, width, turn. The game lays this one over the ground (`drape`).
TOMBS = '''
-336,-492,7,5,65 -365,-498,13,7,68 -458,-307,28,16,1 -378,-475,4,4,0 -374,-463,7,5,4 -322,-488,4,5,63 -234,-422,25,22,1 -259,-421,8,9,86 -297,-445,16,9,88 -314,-441,6,8,0 -289,-458,9,7,55 -280,-453,10,4,56 -302,-469,8,10,56 324,-388,51,52,0
-296,514,104,51,87 470,290,49,101,89 -44,-1,109,45,90 238,-291,46,44,84 234,-291,46,37,84 -295,375,25,51,88 -97,265,49,23,89 480,205,19,53,88
330,-216,47,23,87 431,320,44,21,0 479,367,46,20,89 -230,710,37,28,87 408,156,51,18,0 430,155,52,18,0 431,276,44,21,1 409,320,44,20,0 409,278,40,20,0
14,194,19,40,0 385,280,42,18,89 454,364,20,39,0 377,-224,20,39,86 385,321,41,18,89 223,194,39,19,89 93,194,39,19,0 270,194,19,40,0 361,235,20,37,0
432,202,38,19,0 361,278,18,39,0 503,214,38,19,89 66,193,18,38,0 481,152,18,38,0 -108,406,24,34,0 -401,474,39,17,88 504,172,37,18,0 458,139,36,18,89
-86,316,45,14,89 487,112,36,18,1 133,-107,21,31,6 361,201,31,20,89 432,237,31,19,0 361,324,36,16,89 171,194,37,16,0 197,194,37,16,89 158,-292,36,16,87
396,444,34,17,12 144,195,16,37,0 -170,543,29,19,89 -624,326,36,16,82 -194,507,37,15,87 290,473,19,29,4 384,235,16,34,0 -212,478,12,43,87
372,-182,31,18,87 384,202,16,33,0 -217,-147,21,25,0 -469,451,25,21,88 457,174,26,20,0 -197,548,20,26,88 -529,320,32,16,74 268,228,22,23,0
457,200,25,20,0 465,98,34,14,89 358,-228,14,42,88 431,109,30,16,1 -441,450,31,14,87 257,417,55,10,2 247,-211,28,16,88 -72,362,33,13,0 408,238,27,16,0
-137,334,29,14,88 -455,509,13,33,88 292,-223,32,13,85 -397,515,29,14,86 -212,518,25,17,86 -119,435,26,15,0 -465,310,25,16,0 126,187,25,15,89
-192,472,13,29,88 355,-182,27,16,87 395,-165,16,25,0 -104,379,15,25,0 245,140,35,11,0 276,-111,29,12,5 293,157,27,13,1 -104,318,10,34,0
-151,265,29,16,88 -237,317,25,13,88 -123,464,28,12,87 -215,262,23,15,87 -159,410,25,19,1 245,-211,27,12,88 -71,278,24,13,0 -73,393,23,14,89
321,161,27,12,1 263,-106,16,21,0 -425,544,11,29,87 148,-126,12,27,7 308,161,27,11,1 -388,440,27,11,89 -439,512,11,28,87 -240,376,25,12,88
278,-212,16,19,88 -358,284,14,22,0 352,-140,21,14,0 -423,513,10,29,87 -119,254,12,24,0 236,-137,33,11,79 -272,378,26,11,87 -119,282,24,12,89
-153,322,13,22,88 -271,350,27,11,88 -138,425,25,11,88 275,-139,23,13,89 -208,712,28,12,88 414,-164,23,12,89 -452,480,14,23,88 -134,251,24,11,89
-153,352,25,14,89 -171,262,25,11,89 -108,467,26,10,88 -121,314,26,10,0 -174,410,26,10,89 -255,348,24,11,88 -109,498,11,25,87 247,-244,25,11,86
-157,472,24,11,87 -71,435,22,13,89 -354,486,22,12,86 -176,501,23,11,88 -258,406,11,23,87 -136,275,11,24,0 -233,257,25,10,88 -156,381,24,11,89
-483,311,12,21,0 -276,584,21,12,87 -218,286,27,13,0 -441,539,23,11,87 439,-164,21,12,3 -203,289,11,23,0 -49,306,22,11,0 -76,253,13,19,0
-95,549,20,12,0 283,-198,24,10,89 -174,471,23,10,88 85,-276,22,11,86 -470,478,24,10,87 -430,323,11,21,0 -137,304,23,10,89 376,-142,26,9,89
-139,454,23,10,88 210,-224,11,27,2 -205,319,24,10,89 -221,318,25,9,88 -498,509,24,10,0 -58,410,23,10,89 -421,481,24,10,0 -206,348,24,10,89
-71,301,16,14,0 -154,292,25,9,88 262,-139,23,10,89 -423,458,18,16,88 -121,370,23,10,88 -241,406,24,9,88 -190,379,23,10,88 222,556,29,9,38
-365,305,21,11,1 -172,292,9,24,0 -225,407,24,9,86 -122,400,22,10,0 -250,290,21,11,88 -238,347,23,10,88 294,-116,27,11,89 515,367,23,9,1
366,-138,22,10,89 -438,480,24,9,88 -158,500,21,10,87 -172,321,23,9,88 -189,350,23,9,89 -256,377,23,9,89 -203,260,23,9,87 -173,351,23,9,87
-222,348,22,10,87 -207,378,23,9,89 -188,290,24,9,88 -223,377,24,9,89 -122,342,23,9,0 -138,363,25,8,89 -337,366,21,10,89 249,-105,21,10,89
347,148,12,17,0 -186,261,9,22,87 -173,380,23,9,89 328,-52,15,15,2 -59,442,17,11,88 -106,646,14,14,30 -106,548,19,11,0 -504,458,20,10,86
215,-237,22,9,1 341,-244,19,10,88 389,-188,13,16,84 249,-158,16,14,79 -65,528,14,13,0 -517,517,22,8,6 -236,290,19,9,88 -450,275,10,19,3
241,-126,10,19,80 -75,631,14,14,10 -528,517,21,9,6 -373,460,13,18,85 402,-234,16,12,86 525,-87,34,12,0 244,166,18,10,0 -70,332,12,14,0 -94,500,20,8,89
353,175,19,9,88 233,-213,16,10,88 -74,497,7,23,0 251,-138,18,9,87 -138,397,18,9,0 -82,496,8,21,0 79,183,9,17,0 341,-175,18,9,82 -162,318,30,6,88
332,-177,17,10,82 427,-145,19,9,2 154,-79,14,14,84 -498,486,18,9,0 277,-244,16,10,84 -364,324,11,14,0 -353,309,12,12,0 -457,415,18,8,83
-162,245,14,11,87 287,-119,21,11,0 -201,452,10,16,87 -65,626,17,14,58 240,-95,7,22,0 229,-117,10,18,0 -250,585,12,12,0 224,-238,18,8,4 254,166,8,17,0
-338,327,15,10,88 143,-298,16,9,86 364,-115,12,21,0 -319,370,9,16,87 -372,287,15,9,2 -123,517,7,18,0 410,-213,7,19,86 184,-246,14,9,0 104,-278,16,8,0
279,-91,18,8,3 430,358,9,15,0 404,-195,14,9,88 124,167,16,8,88 -44,459,12,11,0 121,-285,9,14,0 -91,385,13,10,0 367,351,18,10,73 530,-142,28,5,1
-352,353,9,16,0 -354,324,9,14,0 170,166,8,16,0 -265,582,11,12,87 115,-302,14,9,2 -406,433,15,8,80 245,-158,13,11,0 290,372,13,11,15 -70,416,11,11,88
131,-283,11,12,0 -531,462,8,15,0 -232,593,13,9,0 413,-231,12,10,88 -343,348,15,8,88 285,-242,18,6,85 355,-126,13,9,0 -215,452,10,11,87 -122,534,7,16,0
323,-173,14,8,82 -353,299,13,9,2 114,208,13,8,88 -226,576,9,13,86 -461,481,20,6,87 -317,355,9,12,0 293,-245,11,10,85 385,-139,20,5,89 -68,495,5,20,0
-365,380,6,19,0 -513,425,7,16,0 445,-235,10,10,3 253,-92,11,13,3 -559,498,15,7,10 343,-198,14,7,83 -355,381,10,10,0 -514,459,14,7,86 -382,301,16,6,2
-560,443,8,11,0 200,-219,10,10,0 519,340,13,7,0 318,-181,14,7,69 138,170,8,12,0 303,-130,12,8,0 -515,442,16,6,88 -430,487,12,8,88 203,-248,10,9,0
86,168,8,11,0 372,-195,5,18,0 192,162,7,12,0 314,-115,10,9,0 312,293,24,5,7 404,-197,10,9,87 -374,303,7,12,0 -240,571,12,7,0 -245,596,8,11,0
315,-125,10,12,86 -59,577,9,12,0 232,-99,7,11,0 259,-157,6,13,0 -43,551,9,9,0 351,349,12,7,88 382,170,8,12,0 94,168,11,7,0 357,-201,9,9,0
-432,365,15,6,8 -373,324,6,12,0 -225,594,6,12,0 -470,512,9,8,0 247,-172,12,6,88 542,-16,16,5,5 407,-260,6,12,85 -370,361,5,14,0 -365,350,5,14,0
249,-138,18,5,87 -360,339,14,5,0 194,-81,8,9,0 306,-156,8,9,0 418,-183,6,13,85 312,-185,12,6,69 -539,464,12,6,0 -328,366,9,8,87 -346,369,12,6,88
-353,369,12,6,0 -336,347,18,4,88 202,-82,8,9,0 -88,358,11,6,0 -435,352,11,6,6 301,-111,12,6,0 339,-115,6,13,0 186,-246,14,5,0 -57,548,11,7,0
253,-187,8,9,0 383,-265,14,5,86 -479,398,7,9,4 -390,358,10,6,3 -538,477,6,11,0 -359,351,5,14,0 136,-69,9,7,6 339,-158,14,5,88 241,-112,10,6,0
346,-268,8,8,86 -553,497,15,4,8 -54,267,9,7,0 -540,449,5,12,0 -449,394,9,7,0 229,-108,10,6,0 373,152,6,10,0 265,-155,6,10,0 305,-141,6,11,0
-317,386,10,6,87 -365,365,5,12,0 333,-126,12,5,0 417,-247,10,6,3 227,-90,7,9,0 260,-90,8,9,0 238,-158,10,6,77 -359,368,10,5,0 -331,350,12,6,88
247,-90,11,7,0 -381,382,6,9,0 -59,323,9,6,0 -59,332,9,6,0 -377,392,12,7,3 -379,321,13,4,0 258,-122,6,10,0 325,-184,9,7,83 -540,501,11,5,2
-346,327,17,3,88 -373,314,6,8,0 -379,290,10,5,0 253,-170,8,6,86 402,-207,5,10,0 -354,397,5,11,0 -377,363,5,11,0 -59,341,9,6,0 386,-127,11,5,0
-349,343,14,4,88 241,540,10,5,69 268,-90,6,8,0 326,-111,6,8,0 -533,490,10,5,3 -348,276,9,6,0 162,-25,6,8,0 132,171,7,7,86 -493,407,5,10,0
-349,287,9,5,0 -391,371,12,4,12 -388,380,6,7,0 -384,392,5,10,0 -330,394,11,4,85 252,-122,5,9,0 424,-209,8,6,0 -344,379,10,5,87 -324,396,6,8,85
-374,383,5,9,0 -327,352,6,7,0 -250,699,9,5,87 333,-145,10,4,87 -415,370,4,11,0 208,565,9,9,3 -237,686,9,5,86 383,180,9,5,0 153,158,5,8,0
193,-230,10,4,3 -550,489,11,4,6 306,-184,8,4,68 356,-194,16,3,88 389,-194,4,13,0 -434,380,8,5,4 -324,385,5,8,0 -425,351,9,4,3 -534,501,9,4,3
-330,329,10,6,86 393,-258,6,6,85 -397,374,6,7,5 -328,384,10,4,81 205,158,5,8,0 262,-166,5,7,0 347,-118,8,5,86 432,-209,8,4,87 226,-98,4,10,0
-426,360,6,6,5 -179,316,7,5,0 -114,546,4,9,0 312,-248,8,4,86 -409,386,4,8,7 -353,388,7,5,0 289,234,18,2,0 -205,677,5,6,0 -43,568,7,5,0 321,-124,8,4,86
426,-240,5,6,0 -374,373,5,7,0 -369,334,6,5,0 -112,534,7,4,86 -128,533,5,6,0 193,-238,5,7,0 334,-157,10,3,87 -336,395,9,3,87 -323,346,5,6,84
257,-169,4,8,0 126,-84,4,7,0 -370,340,4,7,0 -329,331,4,7,0 -380,354,5,5,0 -386,367,6,4,11 407,-257,6,5,85 -392,396,7,4,4 253,523,7,4,21 -363,334,5,5,0
-385,322,3,8,0 -386,349,5,5,0 -155,336,4,7,0 -129,524,5,5,0 311,-37,5,5,6 414,-194,8,3,82 367,-30,5,5,84
'''
RUINS = json.loads(
    '[[[-24,526],[-24,511],[-36,511],[-36,485],[-66,485],[-66,508],[-55,508],[-55,524],[-46,524],[-46,522],[-35,522],[-35,536],[-24,536]],[[252,122],[252,1'
    '23],[241,123],[241,132],[240,132],[240,157],[261,158],[261,154],[271,154],[271,131],[262,130],[262,122]],[[-39,483],[-39,473],[-44,473],[-44,470],[-52'
    ',470],[-51,465],[-56,465],[-56,460],[-59,460],[-59,454],[-71,454],[-72,456],[-82,456],[-82,477],[-74,477],[-74,482]],[[238,213],[260,213],[260,175],[2'
    '39,175],[238,193],[233,193],[233,200],[239,200]],[[-111,451],[-100,451],[-100,437],[-96,437],[-96,451],[-84,451],[-84,425],[-94,425],[-94,420],[-109,4'
    '20],[-109,424],[-112,424]],[[531,-159],[531,-164],[488,-163],[489,-128],[513,-128],[512,-135],[496,-135],[496,-146],[513,-146],[513,-149],[511,-149],['
    '511,-148],[495,-147],[495,-152],[502,-152],[502,-157],[511,-157],[511,-153],[519,-153],[519,-144],[524,-144],[523,-158]],[[416,225],[416,202],[419,202'
    '],[420,192],[416,192],[416,185],[400,185],[400,225]],[[-38,437],[-38,380],[-44,380],[-44,387],[-53,387],[-53,393],[-48,393],[-48,424],[-51,424],[-51,4'
    '37]],[[254,266],[253,294],[256,321],[262,321],[265,295],[265,279],[263,266]],[[-188,421],[-187,396],[-196,396],[-196,406],[-204,406],[-204,396],[-214,'
    '396],[-214,420],[-204,420],[-204,415],[-197,415],[-197,421]],[[-38,624],[-45,625],[-52,620],[-58,629],[-49,636],[-47,632],[-25,648],[-23,645],[-20,646'
    '],[-19,645],[-17,646],[-13,642],[-16,640],[-15,639],[-35,625],[-36,626]],[[-296,405],[-298,420],[-280,421],[-280,415],[-269,416],[-268,393],[-279,393]'
    ',[-280,406]],[[519,-109],[519,-107],[531,-107],[531,-114],[487,-110],[488,-66],[492,-66],[497,-61],[531,-61],[531,-66],[520,-66],[520,-64],[497,-64],['
    '497,-69],[489,-69],[489,-80],[492,-80],[492,-73],[497,-73],[497,-78],[494,-78],[494,-85],[490,-85],[490,-87],[489,-87],[489,-90],[490,-90],[490,-92],['
    '494,-92],[494,-99],[497,-99],[497,-104],[495,-104],[495,-101],[494,-101],[494,-104],[492,-104],[492,-94],[490,-94],[490,-106],[497,-106],[497,-108]],['
    '[238,213],[250,213],[250,175],[239,175],[238,193],[233,193],[233,200],[239,200]],[[90,-99],[102,-117],[91,-123],[89,-120],[76,-129],[68,-117],[82,-108'
    '],[80,-105]],[[237,182],[237,172],[240,172],[240,148],[224,148],[224,162],[225,162],[225,175],[233,175],[233,182]],[[271,-180],[277,-180],[277,-186],['
    '291,-186],[294,-190],[295,-202],[271,-203]],[[-120,579],[-120,586],[-98,586],[-97,579],[-89,579],[-89,574],[-92,574],[-92,573],[-94,573],[-94,570],[-1'
    '16,570],[-116,579]],[[489,-125],[489,-117],[532,-118],[532,-125],[524,-124],[524,-140],[519,-140],[519,-126]],[[69,-97],[73,-69],[84,-70],[83,-83],[90'
    ',-83],[90,-88],[83,-89],[82,-99]],[[510,-44],[492,-62],[485,-55],[487,-53],[492,-58],[497,-53],[495,-52],[492,-55],[489,-52],[496,-45],[499,-47],[496,'
    '-50],[498,-52],[506,-43],[501,-39],[500,-41],[504,-45],[501,-47],[492,-38],[492,-37],[492,-36],[493,-34],[499,-40],[500,-38],[494,-31],[486,-39],[488,'
    '-41],[490,-39],[492,-41],[485,-49],[483,-47],[487,-42],[485,-41],[480,-46],[481,-48],[481,-47],[486,-52],[484,-54],[476,-46],[494,-28]],[[-150,455],[-'
    '149,444],[-146,444],[-146,437],[-149,437],[-149,433],[-153,433],[-152,424],[-160,423],[-162,455]],[[296,-130],[296,-154],[293,-154],[293,-157],[281,-1'
    '57],[281,-151],[283,-151],[283,-130]],[[337,380],[339,373],[332,370],[326,368],[312,367],[295,362],[294,369],[312,373],[318,376],[322,378]],[[-177,319'
    '],[-182,319],[-182,313],[-184,313],[-184,308],[-192,307],[-193,331],[-177,332]],[[449,230],[466,230],[466,231],[470,231],[470,221],[466,221],[466,214]'
    ',[449,214]],[[-77,508],[-77,521],[-55,521],[-55,508],[-66,508],[-66,505],[-71,505],[-71,508]],[[-111,363],[-100,363],[-100,355],[-94,355],[-94,347],[-'
    '100,347],[-100,338],[-111,338]],[[-100,512],[-116,511],[-117,524],[-111,524],[-111,527],[-105,527],[-106,538],[-100,538]],[[208,-243],[198,-243],[198,'
    '-252],[190,-252],[190,-241],[195,-241],[196,-224],[205,-224],[204,-237],[208,-237]]]')  # the temples and the bigger irregular tombs, as outlines


def giza_tombs():
    k = K('giza_tombs')
    R = random.Random(9)
    def ruin(r):
        h = R.uniform(2.6, 4.4)
        k.prism(SAND3, r, -2.5, 0.7)
        for a, b in zip(r, r[1:] + r[:1]):                         # its walls, standing to all heights, gone in places
            L = math.dist(a, b)
            n = max(1, round(L / 5.5))
            if L < 1.5:
                continue
            for i in range(n):
                t = R.uniform(0.3, 1.0)
                if t < 0.38:
                    continue
                x, y = lerp(a[0], b[0], (i + 0.5) / n), lerp(a[1], b[1], (i + 0.5) / n)
                k.box(R.choice((SAND, SAND2, SAND2, SAND3)), L / n + 0.5, R.uniform(1.3, 2.1), h * t + 0.6, x, y, 0.4, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])), 0.94)

    for t in TOMBS.split():
        x, y, w, d, a = (int(v) for v in t.split(','))
        h = min(5.0, 1.6 + 0.16 * min(w, d)) * R.uniform(0.7, 1.05)
        m = R.choice((SAND, SAND2, SAND2, SAND3))
        if w * d > 900:                                            # (the great ones are temples: walls round open courts)
            c, s = math.cos(math.radians(90 - a)), math.sin(math.radians(90 - a))
            for f, g in ((1, 1), (0.62, 0.5)):
                ruin([(x + px * c - py * s, y + px * s + py * c) for px, py in rect(w * f, d * g)])
            continue
        with k.at(x, y, 0, 90 - a):
            lo = [(px, py, -2.5) for px, py in rect(w, d)]          # (worn down: no two corners the same height)
            up = [(px, py, h * R.uniform(0.55, 1.1)) for px, py in rect(w - 1.0, d - 1.0)]
            for i in range(4):
                a, b = lo[i], lo[(i + 1) % 4]
                k.face(m, [a, b, up[(i + 1) % 4], up[i]], (a[0] + b[0], a[1] + b[1], 0))
            t = R.choice((SAND, SAND2))
            k.face(t, up[:3], (0, 0, 1))
            k.face(t, [up[0], up[2], up[3]], (0, 0, 1))
    for r in RUINS:
        ruin(ccw([tuple(p) for p in r]))
    return k.done()


def sphinx():
    """The Great Sphinx: 73 m long, 20 m tall, looking due east (+x): a crouched lion, worn in bands where softer rock
    lies between harder, with a king's small, better kept head in its royal headcloth."""
    k = K('sphinx')
    body, dark, head, shade = SAND2, SAND3, M((0.7, 0.62, 0.49)), M((0.36, 0.29, 0.2))
    paw = M((0.7, 0.64, 0.53))                                   # (the paws and flanks were cased anew in small stones)

    def along(secs, y=0.0, n=14, bands=False, m=body):
        """A long rounded mass down x: (x, half-width, height, how far its sides stand upright)."""
        rows = []
        for x, w, h, sq in secs:
            row = [(x, y + w, -4.0)]
            for i in range(n + 1):
                a = math.pi * i / n
                c, s_ = math.cos(a), math.sin(a)
                e = 2 / sq
                wob = 1 + (0.035 if bands and i % 2 else 0) * (1 if h > 6 else 0)      # (the hard bands stand proud)
                row.append((x, y + w * wob * math.copysign(abs(c) ** e, c), h * s_ ** e))
            rows.append(row + [(x, y - w, -4.0)])
        for i in range(len(rows[0]) - 1):
            k.grid(dark if bands and i in (3, 7, 9, 13) else m, [[q[i], q[i + 1]] for q in rows], closed=False, smooth=not bands)
        k.face(m, rows[0], (-1, 0, 0)); k.face(m, rows[-1], (1, 0, 0))

    def blob(x, y, z, a, b, c, m=body, n=14):
        """An egg of flesh: half-sizes a (along), b (across), c (up)."""
        rows = [[(x + a * math.sin(t) * math.cos(TAU * i / n), y + b * math.sin(t) * math.sin(TAU * i / n), z - c * math.cos(t)) for i in range(n)] for t in (math.pi * (j + 0.02) / 8.04 for j in range(9))]
        k.grid(m, rows, smooth=True)

    # the trunk: high rounded rump, a hollow waist, the shoulders, the chest falling to between the paws
    along([(-36.5, 2.2, 5.0, 2.2), (-35, 5.2, 8.4, 2.3), (-31, 7.4, 10.6, 2.4), (-25, 7.8, 11.2, 2.5), (-17, 6.6, 10.6, 2.6), (-8, 5.7, 10.2, 2.6), (0, 5.8, 10.5, 2.6),
           (7, 6.6, 11.3, 2.5), (12, 6.9, 11.6, 2.4), (16, 6.2, 10.8, 2.3), (19, 5.0, 8.6, 2.2), (21, 3.8, 5.2, 2.2)], bands=True)
    for s in (-1, 1):
        # the haunch, its thigh folded up under it, falling away to the knee
        along([(-36.4, 1.4, 3.0, 2.1), (-34, 2.9, 6.8, 2.2), (-30, 3.7, 9.0, 2.2), (-25, 3.9, 9.4, 2.2), (-20, 3.6, 8.0, 2.2), (-16, 3.1, 5.8, 2.2), (-12, 2.3, 3.0, 2.2)], s * 5.7, 12)
        along([(-20, 1.9, 2.6, 2.4), (-12, 1.9, 2.6, 2.4), (-7, 2.2, 2.8, 2.4), (-5, 1.7, 1.8, 2.2), (-4.4, 0.8, 0.9, 2.2)], s * 9.0, 8, m=paw)   # the hind paw
        # the shoulder, running down into the foreleg
        along([(1, 0.8, 3.0, 2.1), (4, 2.2, 7.0, 2.2), (8, 2.9, 9.2, 2.2), (12, 3.1, 9.4, 2.2), (16, 2.9, 7.8, 2.2), (20, 2.6, 5.6, 2.3), (24, 2.3, 3.6, 2.4)], s * 4.7, 12)
        along([(12, 2.5, 6.4, 2.4), (17, 2.5, 5.6, 2.5), (22, 2.4, 4.4, 2.7), (29, 2.4, 3.9, 2.8), (34, 2.45, 3.8, 2.8), (36.4, 2.75, 3.9, 2.6), (38.4, 2.7, 3.3, 2.4), (39.4, 2.2, 1.9, 2.2)], s * 5.4, 10, m=paw)
        for j in range(3):                                        # the clefts between the toes
            k.box(dark, 1.5, 0.2, 1.2, 38.5, s * 5.4 + (j - 1) * 1.3, 0.5)
    tail = [(-35, 3, 2.0), (-33, 9, 1.6), (-28, 11.2, 1.3), (-21, 11.4, 1.2), (-15, 10.9, 1.6), (-13, 10.2, 2.6)]
    for a, b in zip(tail, tail[1:]):                              # the tail, curled round the south haunch
        k.tube(paw, (a[0], -a[1], a[2]), (b[0], -b[1], b[2]), 0.75, 8)
    k.box(paw, 0.8, 2.2, 4.4, 22.6, 0, -0.8)                      # the Dream Stele between the paws
    k.loft(dark, [(circle(4.4, 14, 0, (12.0, 0), 3.9), 9.6), (circle(2.6, 14, 0, (12.3, 0), 2.2), 13.4)], smooth=True)

    # the headcloth (nemes): tight over the crown, then falling wide either side of the face in pleats
    N = 24

    def cloth(z, w, front, back, sq=2.8):
        cx, a = (front + back) / 2, (front - back) / 2
        out = []
        for i in range(N):
            t = TAU * i / N
            c, s_ = math.cos(t), math.sin(t)
            out.append((cx + a * math.copysign(abs(c) ** (2 / sq), c), w * math.copysign(abs(s_) ** (2 / sq), s_)))
        return out
    P = [(10.9, 4.7, 12.7, 8.4), (11.6, 5.05, 13.1, 8.0), (13.0, 4.95, 13.5, 7.9), (14.6, 4.5, 13.8, 7.9), (16.2, 3.85, 14.1, 8.1), (17.6, 3.2, 14.6, 8.4), (18.4, 2.85, 14.9, 8.7), (19.3, 2.35, 14.3, 9.4), (19.95, 1.6, 13.4, 10.4), (20.25, 0.6, 12.4, 11.4)]
    f = lambda z, i: prof([(p[0], p[i]) for p in P], z)
    zs = [10.9 + i * 0.44 for i in range(18)] + [18.9, 19.3, 19.7, 19.95, 20.25]
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        o = 0.13 if i % 2 and a < 18.3 else 0.0                   # (every other pleat stands out)
        k.loft(head if i % 2 or a > 18.3 else dark, [(cloth(a, f(a, 1) + o, f(a, 2) + o, f(a, 3) - o), a), (cloth(b, f(b, 1) + o, f(b, 2) + o, f(b, 3) - o), b)], top=o > 0 or b > 20.2, bottom=i == 0 or o > 0)
    # the band across the brow, and the stump of the royal cobra over it
    k.loft(paw, [(cloth(17.75, 3.2, 15.3, 8.6), 17.75), (cloth(18.35, 2.95, 15.3, 8.7), 18.35)], bottom=True)
    k.box(paw, 0.5, 0.6, 1.1, 15.2, 0, 18.1)
    # the face: broad and full-cheeked, a level brow, wide lips, the nose hacked away
    F = [(12.7, 1.0, 14.9), (13.1, 1.75, 15.35), (13.9, 2.25, 15.55), (15.0, 2.55, 15.6), (16.2, 2.6, 15.5), (17.1, 2.5, 15.35), (17.8, 2.4, 15.3)]
    rows = [[(12.6 + (x - 12.6) * max(0.0, math.cos(t)) ** 0.62, w * math.sin(t), z) for t in (math.pi * (i / 14 - 0.5) for i in range(15))] for z, w, x in F]
    k.grid(head, rows, closed=False, smooth=True)
    k.face(head, rows[0], (0, 0, -1))
    on = lambda y, z: 12.6 + (prof([(q[0], q[2]) for q in F], z) - 12.6) * max(0.0, 1 - (y / prof([(q[0], q[1]) for q in F], z)) ** 2) ** 0.31
    def mark(m, pts, d=0.06):
        """A shape laid on the face from (y, z) points."""
        k.face(m, [(on(y, z) + d, y, z) for y, z in pts], (1, 0, 0))
    for s in (-1, 1):
        mark(shade, [(s * y, z) for y, z in ((0.45, 16.35), (0.8, 16.68), (1.3, 16.7), (1.78, 16.42), (1.3, 16.15), (0.8, 16.12))])
        mark(paw, [(s * y, z) for y, z in ((0.78, 16.55), (1.05, 16.64), (1.32, 16.5), (1.05, 16.2), (0.78, 16.25))], 0.1)
        for (y0, z0), (y1, z1) in (((0.45, 17.08), (1.1, 17.2)), ((1.1, 17.2), (1.95, 17.0))):      # brows
            k.beam(head, (on(y0, z0) + 0.04, s * y0, z0), (on(y1, z1) + 0.04, s * y1, z1), 0.3, 0.26)
        k.beam(head, (on(0.45, 16.0), s * 0.45, 16.42), (on(1.7, 16.4), s * 1.75, 16.76), 0.2, 0.12)  # the upper lid
        for (y0, z0), (y1, z1) in (((0, 14.32), (0.55, 14.42)), ((0.55, 14.42), (1.15, 14.22))):   # lips
            k.beam(paw, (on(y0, z0) + 0.05, s * y0, z0), (on(y1, z1) + 0.02, s * y1, z1), 0.24, 0.22)
        k.beam(paw, (on(0, 13.9) + 0.05, 0, 13.92), (on(1.0, 14.0) + 0.02, s * 1.0, 14.02), 0.24, 0.24)
        # the ears, set flat against the cloth
        blob(14.0, s * 3.15, 16.0, 0.42, 0.55, 1.0, paw, 10)
        blob(14.3, s * 3.15, 16.0, 0.22, 0.3, 0.62, dark, 8)
    mark(shade, [(-1.1, 14.16), (0, 14.12), (1.1, 14.16), (0, 14.02)], 0.09)
    k.face(paw, [(on(0, 16.6) + 0.05, -0.28, 16.6), (on(0, 15.0) + 0.24, -0.6, 15.0), (on(0, 15.0) + 0.24, 0.6, 15.0), (on(0, 16.6) + 0.05, 0.28, 16.6)], (1, 0, 0.3))   # the scar of the nose
    k.face(shade, [(on(0, 15.0) + 0.24, -0.6, 15.0), (on(0, 15.0) - 0.1, -0.62, 14.85), (on(0, 15.0) - 0.1, 0.62, 14.85), (on(0, 15.0) + 0.24, 0.6, 15.0)], (0.3, 0, -1))
    for s in (-1, 1):
        k.face(dark, [(on(0, 16.6) + 0.05, s * 0.28, 16.6), (on(0, 15.0) + 0.24, s * 0.6, 15.0), (on(0.7, 15.0) - 0.1, s * 0.75, 14.95), (on(0.4, 16.6) - 0.1, s * 0.4, 16.6)], (0, s, 0))
    return k.done()


# ================================================================ the Taj Mahal (Agra, 1653)
# (well below white: the game's sun lifts every colour, and a white wall would lose its carving in the glare)
MARBLE, MARBLE2, SHADE = M((0.74, 0.73, 0.7)), M((0.6, 0.6, 0.59)), M((0.3, 0.31, 0.34))
INLAY = M((0.36, 0.34, 0.33))
GILT = M((0.86, 0.66, 0.22))
REDSTONE, REDSTONE2 = M((0.6, 0.36, 0.29)), M((0.47, 0.27, 0.22))


def finial(k, z, h, x=0, y=0, m=GILT):
    r = h * 0.09
    k.lathe(m, [(r * 2.0, z), (r * 1.0, z + h * 0.12), (r * 1.6, z + h * 0.25), (r * 0.5, z + h * 0.4), (r * 1.0, z + h * 0.5), (r * 0.35, z + h * 0.6), (0.02, z + h)], 8, x, y)


def chhatri(k, r, h, x=0, y=0, z=0, m=None, m2=None, n=8, dome=None, legs=True):
    """A domed kiosk on slim columns."""
    m, m2 = m or MARBLE, m2 or MARBLE2
    k.cyl(m2, r * 1.12, z, z + h * 0.05, x, y, 8, smooth=False)
    k.cyl(SHADE, r * 0.62, z, z + h * 0.45, x, y, 8, smooth=False)
    if legs:
        for i in range(n):
            a = TAU * (i + 0.5) / n
            k.box(m, r * 0.2, r * 0.2, h * 0.42, x + r * 0.88 * math.cos(a), y + r * 0.88 * math.sin(a), z + h * 0.04, math.degrees(a))
    k.lathe(m, [(r * 1.0, z + h * 0.42), (r * 1.32, z + h * 0.45), (r * 1.3, z + h * 0.48), (r * 0.95, z + h * 0.52)], n, x, y, False)
    k.lathe(dome or m, onion(r * 0.92, h * 0.4, z + h * 0.52, 1.08, 6), 12, x, y)
    finial(k, z + h * 0.9, h * 0.22, x, y)


def taj():
    k = K('taj')
    PL = 6.9                       # the great plinth's top
    # the plinth (95 m square), its blind arcade, and the stair at the front
    k.box(MARBLE2, 96, 96, 5 + 0.5, z=-5)
    k.box(MARBLE, 95, 95, PL - 0.5, z=0.5)
    k.box(MARBLE2, 96, 96, 0.5, z=PL - 0.1)
    for _ in k.around(4, 47.55):
        for i in range(-10, 11):
            if abs(i) < 2 and _ == 0:
                continue
            k.panel(MARBLE2, 3.3, 5.2, 3.4, i * 4.3, 0, 0.8)
            k.panel(M((0.5, 0.5, 0.5)), 2.4, 4.5, 3.0, i * 4.3, -0.1, 0.8)
    k.box(MARBLE2, 18.5, 4, 5 + 1.2, 0, -49.4, -5)
    for s in (-1, 1):
        for i in range(8):
            k.box(MARBLE, 1.0, 3, 0.86 * (i + 1), s * (8.7 - i), -49.2, 0)
    k.panel(SHADE, 3, 4.6, 3, 0, -51.45, 0)
    # the tomb: 57 m square with its corners cut, a great arch in each side between two storeys of lesser ones
    B, C, H = 56.6, 10.5, 24.0
    body = rect(B, B, chamfer=C)
    # (the core stands 3.9 m in, behind the arches' real depth; the arches' own slabs make up the whole face)
    k.prism(MARBLE2, rect(B - 7.8, B - 7.8, chamfer=C - 2.3), PL, PL + H - 0.5)
    k.prism(MARBLE, body, PL + H - 0.9, PL + H, bottom=True)
    k.prism(MARBLE2, [(x * 1.012, y * 1.012) for x, y in body], PL + H - 0.9, PL + H - 0.2)
    k.prism(MARBLE2, [(x * 1.012, y * 1.012) for x, y in body], PL, PL + 1.2)
    blue = M((0.5, 0.52, 0.55))
    for _ in k.around(4, B / 2):
        k.niche(MARBLE, MARBLE2, 21, 28.5, 12.6, 21.5, 13.5, 5.0, z=PL, out=1.3, n=7)
        k.panel(SHADE, 5.0, 8.2, 5.4, 0, 3.65, PL + 0.5)                      # the doorway in the arch, a window over it
        k.panel(SHADE, 4.4, 5.6, 3.4, 0, 3.65, PL + 11.0)
        for s in (-1, 1):                                                     # the verses inlaid in black round it
            k.box(INLAY, 0.7, 0.12, 24.2, s * 8.0, -1.36, PL + 0.8)
            k.box(blue, 0.25, 0.12, 27, s * 9.7, -1.36, PL + 0.6)
            for z in (0, 12.0):
                k.niche(MARBLE, MARBLE2, 7.4, 12.0, 4.6, 9.2, 5.8, 2.2, s * 14.15, 0, PL + z, n=5)
                k.panel(SHADE, 2.2, 4.8, 3.2, s * 14.15, 2.1, PL + 0.6 + z)
                k.box(MARBLE2, 7.4, 0.3, 0.35, s * 14.15, -0.1, PL + 11.0 + z)
            k.cyl(MARBLE2, 0.55, PL, PL + 32, s * 10.9, -1.2, 8)               # the slim pinnacles at its edges
            k.lathe(MARBLE, onion(0.9, 2.0, PL + 32, 1.1, 5), 8, s * 10.9, -1.2)
            finial(k, PL + 33.8, 1.8, s * 10.9, -1.2)
        k.box(INLAY, 16.7, 0.12, 0.7, 0, -1.36, PL + 25.0)
        k.box(MARBLE2, 21.6, 2.4, 0.7, 0, 0, PL + 28.3)
        for i in range(-6, 7):                                                # leaf-shaped merlons along the top
            k.panel(MARBLE, 1.2, 1.5, 0.5, i * 1.6, -1.1, PL + 28.9, 3)
    for _ in k.around(4, (B - C) / math.sqrt(2) + 0.02, 45):
        for z in (0, 12.0):
            k.niche(MARBLE, MARBLE2, 14.9, 12.0, 6.0, 9.6, 5.8, 2.6, 0, 0, PL + z, n=5)
            k.box(MARBLE2, 14.9, 0.3, 0.35, 0, -0.1, PL + 11.0 + z)
            k.panel(SHADE, 2.4, 5.0, 3.4, 0, 2.5, PL + 0.6 + z)
    for x, y in body:                                                         # and at every corner of the walls
        k.cyl(MARBLE2, 0.5, PL, PL + 27, x, y, 8)
        k.lathe(MARBLE, onion(0.8, 1.8, PL + 27, 1.1, 5), 8, x, y)
    # the four kiosks and the great dome on its drum: 73 m to the tip of the finial
    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        chhatri(k, 4.7, 14.0, x * 16.7, y * 16.7, PL + H, n=8)
    k.lathe(MARBLE, [(14.6, PL + H - 1), (14.6, PL + H + 1.4), (14.1, PL + H + 1.6), (14.1, PL + H + 9.6), (14.9, PL + H + 9.9), (14.9, PL + H + 10.5), (14.2, PL + H + 11)], 40, smooth=False, top=False)
    for i in range(28):
        with k.at(deg=360 * i / 28):
            k.panel(MARBLE2, 2.1, 5.4, 3.6, 0, -14.2, PL + H + 2.6, 3)
    dome = onion(14.2, 23.8, PL + H + 11, 1.1, 14)
    k.lathe(MARBLE, dome, 40)
    k.lathe(MARBLE2, [(4.6, PL + H + 32.2), (4.3, PL + H + 33.2), (2.2, PL + H + 34.3), (0.8, PL + H + 35.4)], 16)
    finial(k, PL + H + 34.6, 9.4)
    # the four minarets at the plinth's corners, leaning a hair outward, three balconies and a kiosk each
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        with k.at(sx * 47.3, sy * 47.5, 0):
            k.cyl(MARBLE2, 5.0, -4, PL + 0.4, n=8, smooth=False)
            zs, r = [PL, PL + 11.5, PL + 22.5, PL + 32.5], [2.85, 2.55, 2.3, 2.05]
            for i in range(3):
                k.lathe(MARBLE, [(r[i], zs[i]), (r[i + 1] + 0.1, zs[i + 1])], 16)
                k.lathe(MARBLE2, [(r[i + 1] + 0.1, zs[i + 1] - 1.2), (r[i + 1] + 1.4, zs[i + 1]), (r[i + 1] + 1.4, zs[i + 1] + 0.9)], 16, smooth=False)
                k.lathe(INLAY, [(r[i] + 0.04, zs[i] + 1.5), (r[i] + 0.02, zs[i] + 1.8)], 16, top=False)
            chhatri(k, 2.1, 9.2, 0, 0, PL + 32.6)
    # the mosque and its twin either side, red sandstone under three white domes, facing the tomb
    for x, deg in ((-138.1, 90), (140.2, -90)):
        with k.at(x, -1.2, 0, deg):
            k.box(REDSTONE2, 60, 27, 4, 0, 1, -3)
            k.box(REDSTONE, 55.7, 19, 13.5, 0, 1.5, 0)
            for s in (-1, 1):
                k.box(REDSTONE, 6.0, 4, 13.5, s * 24.8, -9.0, 0)
            k.box(MARBLE2, 56.3, 22.6, 0.6, 0, 0, 13.0)
            k.niche(REDSTONE, REDSTONE2, 15, 17.5, 9.4, 13.4, 8.2, 4.1, 0, -8, 1, out=4.2)
            for s in (-1, 1):
                k.box(MARBLE, 0.35, 0.12, 15, s * 5.9, -12.26, 1.3)
                k.panel(SHADE, 3.2, 5.4, 3.4, 0, -8.2, 1)
                k.panel(SHADE, 2.6, 5.0, 3.2, s * 14.8, -8.2, 1)
                k.niche(REDSTONE, REDSTONE2, 14.6, 12.5, 7.6, 10.2, 6.0, 2.9, s * 14.8, -8, 1, out=3.0)
                k.box(MARBLE, 11.8, 0.12, 0.3, s * 14.8, -11.1, 12.4)
                k.lathe(MARBLE, [(5.2, 13.5), (5.2, 15.8)] + onion(5.2, 9.0, 15.8, 1.12, 8), 20, s * 17.2)
                finial(k, 24.4, 3.0, s * 17.2)
                for t in (-1, 1):
                    k.cyl(REDSTONE2, 1.9, -3, 14, s * 27.8, t * 11, 8, smooth=False)
                    chhatri(k, 1.9, 6.4, s * 27.8, t * 11, 14, REDSTONE, REDSTONE2, dome=MARBLE)
            k.box(MARBLE, 11.8, 0.12, 0.35, 0, -12.26, 16.2)
            k.lathe(MARBLE, [(6.4, 13.5), (6.4, 17.2)] + onion(6.4, 11.4, 17.2, 1.12, 8), 24)
            finial(k, 28.2, 3.6)
    return k.done()


# ================================================================ the Sydney Opera House (1973; 65 m above the water)
def sphere_shell(k, m1, m2, rib, tip, foot, back, R=75.2, nu=9, nv=7, under=None):
    """Half of one shell: a triangle of a sphere (all the real ones come off one sphere of 75 m) between the tip of its
    ridge, its foot, and the back of its ridge. tip and back lie in the plane x = 0; foot out at +x or -x."""
    T, F, B = Vector(tip), Vector(foot), Vector(back)
    # the sphere of radius R through the three points, its centre on the inner side
    a, b = F - T, B - T
    n = a.cross(b)
    o = T + (n.cross(a) * b.length_squared + b.cross(n) * a.length_squared) / (2 * n.length_squared)
    n.normalize()
    d = math.sqrt(max(0.0, R * R - (o - T).length_squared))
    side = 1 if F.x > 0 else -1
    C = min((o + n * d, o - n * d), key=lambda c: c.x * side)

    def on(p, q, t):  # along the sphere from p to q
        u, v = p - C, q - C
        w = u.angle(v)
        return C + (u * math.sin((1 - t) * w) + v * math.sin(t * w)) / math.sin(w)
    # the ridge: the sphere cut by the plane x = 0, a circle there
    c0 = Vector((0, C.y, C.z))
    r0 = (T - c0).length
    aT, aB = math.atan2(T.z - C.z, T.y - C.y), math.atan2(B.z - C.z, B.y - C.y)
    ridge = [c0 + Vector((0, math.cos(lerp(aT, aB, i / nu)), math.sin(lerp(aT, aB, i / nu)))) * r0 for i in range(nu + 1)]
    lines = [[on(F, r, 0.02 + 0.98 * j / nv) for j in range(nv + 1)] for r in ridge]
    out = Vector((side, 0, 0.6))
    for i in range(nu):
        for j in range(nv):
            q = [lines[i][j], lines[i + 1][j], lines[i + 1][j + 1], lines[i][j + 1]]
            cen = sum(q, Vector()) / 4 - C
            k.face(m2 if (i + j) % 4 == 0 else m1, [tuple(p) for p in q], tuple(cen))
            k.face(under or rib, [tuple(C + (p - C) * 0.987) for p in q], tuple(-cen))
    for i in (0, nu):  # the thick rim along the mouth and the back edge
        for p, q in zip(lines[i], lines[i][1:]):
            a_, b_ = C + (p - C) * 0.987, C + (q - C) * 0.987
            k.face(rib, [tuple(p), tuple(q), tuple(b_), tuple(a_)], (0, (T - B).y * (1 if i == 0 else -1), 0))
    return lines[0]  # the rim, foot to tip


def opera():
    k = K('opera')
    white, cream, conc = M((0.76, 0.75, 0.71)), M((0.67, 0.65, 0.59)), M((0.55, 0.51, 0.45))
    gran, gran2 = M((0.55, 0.46, 0.42)), M((0.47, 0.39, 0.35))
    glass, bronze, warm = M((0.2, 0.2, 0.22)), M((0.42, 0.32, 0.22)), glow((1.0, 0.72, 0.38))
    ox, oy = -6.0, -20.0      # the landmark's point, from the map frame the outlines were read in
    mv = lambda pts: [(x - ox, y - oy) for x, y in pts]
    # the podium: the whole outline low, the two halls' bases on it, and the great steps up from the south
    low = mv([(-75.8, -85), (-56, -2.8), (-59, 12.6), (-54.6, 31.4), (-59.5, 32.4), (-55.5, 50.7), (-51.1, 52.2), (-38.7, 54.7), (-25.3, 54.7), (-19.3, 54.2), (-8.9, 51.7),
              (-1, 48.7), (2, 29.9), (-1.5, 29.4), (0, 15), (4.5, 14.1), (19.8, 33.9), (27.3, 32.9), (33.7, 31.4), (43.6, 27.4), (51.1, 22.5), (54.5, 18.5), (47.6, -10.2), (38.2, -23.1), (23.2, -85)])
    k.prism(gran, low, -6, 5.0)
    up = mv([(-73.5, -83), (-54.2, -2.8), (-56.6, 12.6), (-52.6, 40), (-28, 46), (-4, 40), (-2.5, 13), (5.5, 12), (19, 28), (40, 24), (51, 16), (45.5, -10.2), (36.2, -23.1), (22.0, -83)])
    k.prism(gran, up, 5.0, 11.0)
    k.prism(gran2, [(x * 1.004, y * 1.004) for x, y in up], 9.7, 10.3, top=False)
    with k.at(-29.0 - ox, -94.5 - oy, 0, -13.4):
        for i in range(12):
            k.box(gran if i % 2 else gran2, 88, 23 - i * 1.85, 11.0 / 12, 1.5, i * 0.925, 11.0 * i / 12)
    for p, q in zip(up, up[1:] + up[:1]):   # a band of dark windows under the halls' terrace
        a, b = Vector((*p, 0)), Vector((*q, 0))
        d = (b - a)
        if d.length < 9 or (a.y < -60 and b.y < -60):
            continue
        nrm = Vector((-d.y, d.x, 0)).normalized()
        nrm = -nrm if nrm.dot((a + b) / 2 - Vector((-6, 20, 0))) < 0 else nrm
        a, b = a + d * 0.06 + nrm * 0.12, b - d * 0.06 + nrm * 0.12
        k.face(glass, [(a.x, a.y, 6.4), (b.x, b.y, 6.4), (b.x, b.y, 8.2), (a.x, a.y, 8.2)], tuple(nrm))

    def hall(x, y, deg, S, shells):
        """A hall's row of shells along its axis (+y to the harbour): each (ridge tip y, tip height, half-width, feet y,
        back y, back height)."""
        with k.at(x - ox, y - oy, 0, deg):
            for tip, zt, w, fy, back, zb in shells:
                fz = 10.5
                rims = []
                for s in (-1, 1):
                    rims.append(sphere_shell(k, white, cream, conc, (0, tip, zt), (s * w, fy, fz), (0, back, zb), R=75.2 * S))
                # the glass hung in its mouth, from the rim down to the terrace, raked out like a visor
                d = 1 if tip > back else -1
                L = [Vector((p.x, p.y - d * 1.6, p.z - 0.6)) for p in rims[0]] + [Vector((p.x, p.y - d * 1.6, p.z - 0.6)) for p in rims[1][::-1][1:]]
                mid = lambda p: Vector((p.x * 0.93, lerp(p.y, fy + d * 3.5, 0.65), lerp(p.z, fz, 0.55)))
                low = lambda p: Vector((p.x * 0.9, fy + d * (6.0 - 5.0 * (p.x / w) ** 2), fz))
                for f, g, m in ((lambda p: p, mid, glass), (mid, low, glass)):
                    for i, (p, q) in enumerate(zip(L, L[1:])):
                        k.face(m if i % 3 else bronze, [tuple(f(p)), tuple(f(q)), tuple(g(q)), tuple(g(p))], (0, d, 0.3))
                for p, q in zip(L[2:-2], L[3:-2]):
                    a_, b_ = low(p), low(q)
                    k.face(warm, [(a_.x, a_.y + d * 0.25, fz + 0.3), (b_.x, b_.y + d * 0.25, fz + 0.3), (b_.x, b_.y + d * 0.2, fz + 1.7), (a_.x, a_.y + d * 0.2, fz + 1.7)], (0, d, 0))
            # the low side shells that close the gaps between one great shell and the next
            for (t0, z0, w0, f0, b0, zb0), (t1, z1, w1, f1, b1, zb1) in zip(shells, shells[1:]):
                for s in (-1, 1):
                    a, b, c = Vector((s * w0 * 0.98, f0, 10.5)), Vector((s * w1 * 0.98, f1, 10.5)), Vector((0, (b0 + (t1 if t1 > b1 else b1)) / 2, min(zb0 + 5, z1 - 6)))
                    N = 5
                    P = lambda u, v: a.lerp(b, u).lerp(c, v) + Vector((s * 4.0, 0, 3.0)) * math.sin(math.pi * v) * 0.8
                    for i in range(N):
                        for j in range(N):
                            q = [P(i / N, j / N), P((i + 1) / N, j / N), P((i + 1) / N, (j + 1) / N), P(i / N, (j + 1) / N)]
                            if j == N - 1:
                                q = q[:3]
                            k.face(cream if (i + j) % 3 else white, [tuple(p) for p in q], (s, 0, 0.6), both=True)
    # the concert hall (west), the Joan Sutherland Theatre (east), the restaurant by the steps
    hall(-29.0, 0, -1.8, 1.0, [(52, 36, 25.5, 36, 22, 14), (28, 50, 27.5, 18, 0, 17), (10, 65, 26, -8, -33, 16), (-72, 42, 16.5, -56, -33, 16)])
    hall(24.8, 0, -23.4, 0.86, [(31, 29, 18.5, 18, 8, 13), (12, 40, 19.5, 4, -10, 15), (-3, 53, 19, -16, -38, 15), (-67.5, 34, 12.5, -53, -38, 15)])
    hall(-56.0, -75.5, -13.4, 0.5, [(16, 24, 10.5, 7, -1, 12.5), (-27, 26, 10.5, -13, -1, 12.5)])
    return k.done()


# ================================================================ the Sydney Harbour Bridge (1932; 503 m span, 134 m)
def harbour():
    k = K('harbour')
    steel, steel2 = M((0.42, 0.45, 0.47)), M((0.34, 0.37, 0.39))
    stone, stone2 = M((0.63, 0.6, 0.55)), M((0.52, 0.49, 0.44))
    L = 503.0
    N = 28
    lo = lambda t: 4 + 108 * (1 - (2 * t - 1) ** 2)           # the lower chord, pin to pin
    hi = lambda t: 62 + 72 * (1 - abs(2 * t - 1) ** 2.15) if 0 < t < 1 else 62
    P = lambda i, f, s: (s * 17.6,   # (30 m apart in truth; the game's road is wider, and its lanes run at 15.4 and 19.8)
                          L * (i / N - 0.5), f(i / N))
    deck = 12.0
    for s in (-1, 1):
        for i in range(N):
            k.beam(steel, P(i, lo, s), P(i + 1, lo, s), 2.2, 2.6)
            k.beam(steel, P(i, hi, s), P(i + 1, hi, s), 2.0, 2.0)
            a, b = (lo, hi) if i < N / 2 else (hi, lo)
            k.beam(steel2, P(i, b, s), P(i + 1, a, s), 1.2, 1.2)
        for i in range(N + 1):
            k.beam(steel, P(i, lo, s), P(i, hi, s), 1.2, 1.4)
            if lo(i / N) > deck + 6:                               # the hangers down to the deck
                k.beam(steel2, P(i, lo, s), P(i, lambda t: deck, s), 0.6, 0.7)
    for i in range(N + 1):                                         # ties and a zigzag of bracing between the two trusses
        k.beam(steel2, P(i, hi, -1), P(i, hi, 1), 1.0, 1.0)
        if lo(i / N) > deck + 12:
            k.beam(steel2, P(i, lo, -1), P(i, lo, 1), 1.2, 1.2)
        if i < N:
            k.beam(steel2, P(i, hi, -1 if i % 2 else 1), P(i + 1, hi, 1 if i % 2 else -1), 0.7, 0.7)
    for i in (N // 2 - 3, N // 2 + 3):
        k.box(M((0.9, 0.9, 0.88)), 0.3, 0.3, 14, 0, L * (i / N - 0.5), hi(i / N))   # the flags' poles at the top
    k.lathe(glow((1.0, 0.2, 0.12)), [(0.8, 134.8), (0.8, 136.2)], 8)
    # the granite-faced pylons in pairs at each end, 89 m
    for sy in (-1, 1):
        for s in (-1, 1):
            # (the outer lane passes through an archway in the pylon)
            k.box(stone, 1.4, 25.7, 28, s * 17.5, sy * 283, -8)
            k.box(stone, 4.4, 25.7, 28, s * 23.8, sy * 283, -8)
            k.box(stone2, 5.2, 27.4, 14, s * 23.9, sy * 283, -8)
            with k.at(s * 21.4, sy * 283, 0, 90):
                k.loft(stone, [(rect(25.7, 9.2), 19), (rect(24.6, 8.8), 58), (rect(22.0, 7.8), 58), (rect(20.4, 7.2), 82)], top=False, bottom=True)
                k.box(stone2, 26.3, 9.8, 1.4, 0, 0, 19)
                k.box(stone2, 25.4, 9.5, 1.6, 0, 0, 57)
                k.box(stone, 21.6, 8.2, 2.0, 0, 0, 82)
                k.box(stone2, 17.6, 6.0, 3.2, 0, 0, 84)
                k.box(stone, 13.0, 5.0, 2.0, 0, 0, 87)
                for f, w in ((0, 9.2), (180, 9.2)):
                    with k.at(deg=f):
                        k.panel(stone2, 5.0, 26, 22, 0, -w / 2 + 0.05, 24)
                        k.panel(M((0.2, 0.2, 0.22)), 2.6, 18, 15, 0, -w / 2 - 0.05, 28)
                        for i in (-1, 0, 1):
                            k.panel(M((0.2, 0.2, 0.22)), 1.6, 9, None, i * 5, -4.0, 66)
    return k.done()


# ================================================================ Dubai: the Burj Al Arab (1999; 321 m)
def burj_al_arab():
    """A dhow's sail on its island: two steel wings meet in a V at the back, a curved white fabric wall closes the front
    between them. +y runs out from the V's point to the sail."""
    k = K('burjalarab')
    white, fab, fab2 = M((0.63, 0.66, 0.68)), M((0.75, 0.76, 0.76)), M((0.64, 0.67, 0.7))
    glass, blue, gold = M((0.34, 0.46, 0.55)), M((0.42, 0.55, 0.62)), M((0.8, 0.62, 0.28))
    H = 200.0
    # the plan at height z: the mast at the V's point (0, -48), the wings opening to the sail's edges (77 m apart), drawing in upward
    half = lambda z: 39 * (1 - (max(0, z) / 252) ** 2.1) ** 0.62 if z < 252 else 0
    front = lambda z: 44 - 84 * (max(0, z) / 268) ** 2.2
    P0 = -49.0
    zs = [-6, 0, 18, 36, 54, 72, 90, 108, 126, 144, 160, 176, 190, 202]
    for s in (-1, 1):
        for a, b in zip(zs, zs[1:]):
            q = [(0, P0, a), (s * half(a), front(a), a), (s * half(b), front(b), b), (0, P0, b)]
            k.face(white, q, (s, -0.6, 0))
            for f in range(max(1, int((b - a) / 4.5)) if a >= 0 else 0):   # the floors' window bands along each wing
                z0 = a + 4.5 * f + 1.2
                z1 = z0 + 2.2
                for u0, u1 in ((0.10, 0.34), (0.37, 0.62), (0.65, 0.9)):
                    pt = lambda u, z: (s * half(z) * u + s * 0.25, lerp(P0, front(z), u) - 0.2, z)
                    k.face(glass, [pt(u0, z0), pt(u1, z0), pt(u1, z1), pt(u0, z1)], (s, -0.6, 0))
            for t in (0, 0.355, 0.635, 1.0):                                 # the exposed frame: struts and ribs
                pt = lambda u, z: (s * half(z) * u + s * 0.7, lerp(P0, front(z), u) - 0.5, z)
                k.beam(fab, pt(t, a), pt(t, b), 1.5, 1.5)
        for za, zb in ((6, 66), (66, 126), (126, 180)):                      # and its great diagonal trusses
            pt = lambda u, z: (s * half(z) * u + s * 1.6, lerp(P0, front(z), u) - 1.0, z)
            k.beam(fab, pt(0.04, za), pt(0.97, zb), 2.4, 2.4)
            k.beam(fab2, pt(0.04, zb), pt(0.97, zb), 1.6, 2.2)
    # the sail: a taut wall of white fabric, bellied outward, its panels stretched between bows
    N = 12
    rows = []
    for z in zs:
        h, f = half(z), front(z)
        rows.append([(h * math.cos(math.pi * i / N), f + (6 + h * 0.36) * math.sin(math.pi * i / N), z) for i in range(N + 1)])
    for j in range(1, len(rows) - 1):
        for i in range(N):
            q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
            k.face(fab if (j % 2) else fab2, q, (q[0][0] + q[1][0], 30, 0))
        for i in range(N):
            k.beam(white, rows[j][i], rows[j][i + 1], 0.8, 0.8)
    k.grid(glass, rows[:2], closed=False)
    top = rows[-1]
    k.face(white, [(0, P0, 202)] + top, (0, 0, 1))
    # the mast rising past the roof in a curve to 321 m, braced back to the sail
    curve = [(P0 - 2, 0), (P0 - 3, 90), (P0 - 1, 180), (P0 + 7, 236), (P0 + 17, 282), (P0 + 24, 306)]
    for (a, z0), (b, z1) in zip(curve, curve[1:]):
        for s in (-1, 1):
            k.beam(fab, (s * 2.6, a, z0 - (6 if not z0 else 0)), (s * (2.6 if z1 < 300 else 0.3), b, z1), 2.0, 2.6)
        for t in range(5):
            y, z = lerp(a, b, t / 5), lerp(z0, z1, t / 5)
            k.beam(white, (-2.6, y, z), (2.6, y, z), 1.0, 1.0)
    k.tube(fab, (0, P0 + 24, 305), (0, P0 + 25, 321), 0.7, 6, 0.25)
    for s in (-1, 1):
        k.beam(fab, (s * half(202), front(202), 200), (s * 1.0, P0 + 12, 262), 1.6, 1.8)
    k.beam(fab, (0, front(202) + 8, 200), (0, P0 + 14, 266), 1.4, 1.6)
    # the restaurant slung out one side near the top, and the helipad on the other
    k.box(white, 34, 9, 6, 26, -8, 196)
    k.box(glass, 34.6, 9.4, 2.4, 26, -8, 198)
    k.lathe(white, [(2, 204), (12.4, 208.5), (12.4, 210)], 24, -4, -58 - 6)
    k.lathe(M((0.32, 0.5, 0.36)), [(11.4, 210), (11.4, 210.15)], 24, -4, -64)
    k.beam(fab, (-1, P0, 196), (-4, -62, 206), 2.4, 2.4)
    # the podium
    k.prism(fab2, [(-30, 58), (-44, 38), (-10, -58), (10, -58), (44, 38), (30, 58), (0, 68)], -6, 5)
    k.prism(gold, [(-30, 41), (30, 41), (26, 60), (0, 64), (-26, 60)], 5, 9)
    k.lathe(glow((0.6, 0.85, 1.0)), [(0.7, 320.6), (0.7, 321.8)], 6, 0, P0 + 25)
    return k.done()


# ================================================================ Singapore: Marina Bay Sands (2010; 207 m), the Merlion
def marina_bay_sands():
    k = K('mbs')
    slab, glass, glass2, rib = M((0.62, 0.64, 0.66)), M((0.3, 0.43, 0.51)), M((0.38, 0.51, 0.58)), M((0.73, 0.74, 0.74))
    hull, deck = M((0.76, 0.77, 0.77)), M((0.68, 0.6, 0.5))
    H = 193.0
    # each tower: two slabs leaning on one another, far apart at the ground, one from the 23rd floor up
    for (cx, cy), deg, L, base in (((-57.5, -92.2), 34.6, 58, 50), ((-1.1, 9.9), 24.8, 61, 50), ((33.0, 106.5), 15.7, 58, 44)):
        with k.at(cx, cy, 0, -deg):                      # (+y along the row, +x inland)
            T = 11.0
            lean = lambda z, s: s * (T / 2 + (base / 2 - T) * max(0.0, 1 - z / (88 if s < 0 else 118)) ** (1.4 if s < 0 else 1.9))
            zs = [-6, 0, 12, 24, 36, 48, 62, 76, 92, 108, 126, 150, 172, H]
            for s in (-1, 1):
                for a, b in zip(zs, zs[1:]):
                    xa, xb = lean(max(a, 0), s), lean(max(b, 0), s)
                    r = [[(x + i * T / 2, j * L / 2, z) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for x, z in ((xa, a), (xb, b))]
                    k.grid(slab, r)
                    # the glass on the outer face, balcony by balcony (the garden side), flush panes on the bay side
                    f = max(1, round((b - a) / 6))
                    for i in range(f):
                        z0, z1 = lerp(a, b, (i + 0.18) / f), lerp(a, b, (i + 0.82) / f)
                        if z0 < 0:
                            continue
                        x0, x1 = lean(z0, s) + s * (T / 2 + 0.25), lean(z1, s) + s * (T / 2 + 0.25)
                        for j in range(5):
                            y0, y1 = -L / 2 + L * (j + 0.06) / 5, -L / 2 + L * (j + 0.94) / 5
                            k.face(glass if (i + j) % 3 else glass2, [(x0, y0, z0), (x0, y1, z0), (x1, y1, z1), (x1, y0, z1)], (s, 0, 0))
                for e in (-1, 1):                          # the white edges that draw each tower's outline
                    for a, b in zip(zs[1:], zs[2:]):
                        for t in (-0.5, 0.5):
                            k.beam(rib, (lean(a, s) + t * T, e * L / 2, a), (lean(b, s) + t * T, e * L / 2, b), 1.0, 1.4)
            zs2 = [0, 12, 24, 36, 48, 62, 76, 92]          # the glass hall between the two legs
            for a, b in zip(zs2, zs2[1:]):
                for e in (-1, 1):
                    k.face(glass2, [(lean(a, -1), e * (L / 2 - 3), a), (lean(a, 1), e * (L / 2 - 3), a), (lean(b, 1), e * (L / 2 - 3), b), (lean(b, -1), e * (L / 2 - 3), b)], (0, e, 0))
            for e in (-1, 1):
                for z in range(96, 190, 6):
                    k.box(glass2, T * 1.7, 0.3, 3.6, 0, e * (L / 2 + 0.1), z)
    # the SkyPark: a 340 m ship laid across all three, 65 m of it out in the air
    out = [(31.2, 155.8), (35.4, 170.7), (42.5, 182), (48.5, 184.4), (55.1, 180.8), (59.3, 171.9), (62.2, 150.4), (59.3, 129.6), (55.1, 106.3), (49.7, 84.8), (43.1, 61.6), (33.6, 33.5), (19.3, 1.3), (4.3, -29.7), (-32.7, -90.5), (-67.9, -134.6),
           (-82.2, -130.5), (-97.8, -110.8), (-81, -90.5), (-53, -50.5), (-41, -31.5), (-22.5, 3.1), (-8.8, 34.1), (4.9, 69.3), (16.3, 104.5), (24, 133.7)]
    spine = [(48, 178), (45, 152), (40, 118), (30, 84), (18, 47), (0, 5), (-20, -34), (-50, -78), (-80, -118)]

    def shrink(p, t):
        best = min(((p[0] - x) ** 2 + (p[1] - y) ** 2, x, y) for (x0, y0), (x1, y1) in zip(spine, spine[1:]) for u in range(11) for x, y in [(lerp(x0, x1, u / 10), lerp(y0, y1, u / 10))])
        return lerp(p[0], best[1], t), lerp(p[1], best[2], t)
    out = ccw(out)
    k.loft(hull, [([shrink(p, 0.62) for p in out], H - 1), ([shrink(p, 0.22) for p in out], H + 3.5), (out, H + 8), (out, H + 9.5)], bottom=True, top=False)
    k.face(deck, [(x, y, H + 9.3) for x, y in out], (0, 0, 1))
    k.loft(glow((1.0, 0.9, 0.7)), [([shrink(p, -0.02) for p in out], H + 8.2), ([shrink(p, -0.02) for p in out], H + 8.7)], top=False)
    west = [(-8, 22), (0, 42), (8, 63), (15, 84)]                # the infinity pool along the bay side, gardens behind
    for (x0, y0), (x1, y1) in zip([(-36, -28), (-28, -14), (-18, 4)] + west[:1] + west, [(-28, -14), (-18, 4), (-8, 22)] + west[:1] + west[1:]):
        if (x0, y0) == (x1, y1):
            continue
        k.beam(M((0.25, 0.62, 0.78)), (x0 + 3, y0, H + 9.6), (x1 + 3, y1, H + 9.6), 7, 0.8)
    R = random.Random(4)
    for i in range(46):
        t = R.uniform(0, 7.0)
        a, b = spine[int(t) + 1 if t < 7 else 7], spine[min(8, int(t) + 2)]
        x, y = lerp(a[0], b[0], t % 1) + R.uniform(2, 11), lerp(a[1], b[1], t % 1) + R.uniform(-3, 3)
        h = R.uniform(3.5, 6)
        k.cyl(M((0.45, 0.35, 0.26)), 0.25, H + 9.3, H + 9.3 + h * 0.6, x, y, 5)
        k.lathe(M((0.3, 0.5, 0.27)), [(0.3, H + 9 + h * 0.45), (2.0, H + 9 + h * 0.7), (1.5, H + 9 + h), (0.1, H + 9.4 + h * 1.15)], 7, x, y, False)
    for x, y, w, d in ((-58, -88, 26, 14), (34, 100, 16, 24), (44, 146, 14, 20)):
        k.box(slab, w, d, 5.5, x, y, H + 9.3, 0)
        k.box(glass, w + 0.4, d + 0.4, 2.6, x, y, H + 10.5, 0)
    return k.done()


def merlion():
    """The Merlion (1972), 8.6 m: a lion's head on a fish's body, riding a wave, spouting into the bay. It looks -y."""
    k = K('merlion')
    st, st2, st3 = M((0.74, 0.74, 0.71)), M((0.6, 0.61, 0.6)), M((0.42, 0.44, 0.45))
    water = M((0.72, 0.86, 0.92))
    k.cyl(st3, 3.6, -3, 0.3, n=20)
    k.cyl(st2, 3.1, 0.3, 0.7, n=20)
    for i in range(18):                                          # the waves at its foot, their crests curling over
        a = TAU * i / 18
        h = 1.25 if i % 2 else 0.95
        q = [(1.5, 0.0, 0.5), (1.95, 0.55, 0.42), (2.2, 0.95, 0.3), (2.5, 1.1, 0.2), (2.78, 0.95, 0.11), (2.8, 0.74, 0.03)]
        for (r0, z0, w0), (r1, z1, w1) in zip(q, q[1:]):
            k.tube(st if i % 2 else st2, (r0 * math.cos(a), r0 * math.sin(a), 0.7 + z0 * h), (r1 * math.cos(a), r1 * math.sin(a), 0.7 + z1 * h), w0, 7, w1)
    # the body: an S from the tail's coil up to the chest, covered in scales
    spine = [(0.0, 0.5, 1.75), (0.35, 1.4, 1.7), (0.4, 2.4, 1.5), (0.2, 3.3, 1.35), (-0.05, 4.2, 1.4), (-0.25, 5.0, 1.45), (-0.3, 5.7, 1.2)]
    k.loft(st, [(circle(r, 14, 0, (0, y), r * 1.05), z) for y, z, r in spine], smooth=True)
    for j in range(9):
        z = 1.0 + j * 0.47
        y, r = prof([(b, a) for a, b, _ in spine], z), prof([(b, c) for _, b, c in spine], z)
        for i in range(12):
            a = TAU * (i + (j % 2) / 2) / 12
            with k.at((r + 0.02) * math.cos(a), y + (r * 1.05 + 0.02) * math.sin(a), z, math.degrees(a) + 90):
                k.panel(st2 if (i + j) % 3 else st, 0.62, -0.5, None, 0, -0.03, 0.5)
                k.face(st2, [(-0.32, -0.02, 0.45), (0.32, -0.02, 0.45), (0.2, -0.16, 0.08), (0, -0.2, -0.04), (-0.2, -0.16, 0.08)], (0, -1, 0))
    # the tail, sweeping up behind, and its fins
    tail = [(0, 1.6, 0.8, 0.9), (0, 2.6, 1.0, 0.75), (0, 3.2, 1.9, 0.6), (0, 3.1, 3.0, 0.45), (0, 2.6, 3.8, 0.3)]
    for a, b in zip(tail, tail[1:]):
        k.tube(st, a[:3], b[:3], a[3], 8, b[3])
    for s in (-1, 1):
        k.face(st2, [(0, 2.6, 3.6), (s * 1.3, 2.9, 5.0), (s * 0.9, 2.5, 5.3), (0, 2.3, 4.4)], (0, 1, 0), both=True)
        k.face(st2, [(s * 1.1, 0.1, 3.6), (s * 2.0, 0.7, 3.0), (s * 1.9, 0.8, 2.2), (s * 1.1, 0.4, 2.5)], (s, 0, 0), both=True)
    # the head: round cheeks and a broad muzzle, the mouth wide open, all in a mane that sweeps back in three rows
    def egg(m, x, y, z, a, b, c, tip=0.0, n=12):
        """An egg: half-sizes a (across), b (deep), c (up); tip: its front dips (degrees)."""
        t_, rows = rad(tip), []
        for j in range(8):
            t = math.pi * (j + 0.02) / 7.04
            row = []
            for i in range(n):
                u = TAU * i / n
                py, pz = b * math.sin(t) * math.sin(u), -c * math.cos(t)
                row.append((x + a * math.sin(t) * math.cos(u), y + py * math.cos(t_) - pz * math.sin(t_), z + py * math.sin(t_) + pz * math.cos(t_)))
            rows.append(row)
        k.grid(m, rows, smooth=True)
    egg(st, 0, 0.0, 6.7, 1.5, 1.45, 1.6)                                       # the skull
    egg(st, 0, 0.75, 6.1, 1.6, 1.2, 1.7)                                       # the mane's mass behind it
    egg(st, 0, -1.3, 7.05, 0.72, 0.75, 0.5, 12)                                # the brow and the bridge of the nose
    for s_ in (-1, 1):
        egg(st, s_ * 0.42, -1.95, 6.55, 0.5, 0.52, 0.36)                       # the two pads of the muzzle
        egg(st, s_ * 0.85, -1.05, 6.5, 0.55, 0.65, 0.6)                        # the cheeks
        egg(st, s_ * 0.5, -1.5, 7.42, 0.34, 0.3, 0.14, 0, 8)                   # the brows, frowning over the eyes
        egg(st3, s_ * 0.5, -1.72, 7.2, 0.17, 0.12, 0.13, 0, 8)                 # the eyes
        egg(st, s_ * 1.02, -0.45, 8.0, 0.3, 0.2, 0.42, 0, 8)                   # the ears
        egg(st3, s_ * 1.02, -0.6, 7.98, 0.17, 0.1, 0.26, 0, 8)
        k.lathe(M((0.8, 0.8, 0.78)), [(0.1, 6.05), (0.02, 5.8)][::-1], 6, s_ * 0.42, -2.1)                    # the fangs
    egg(st3, 0, -2.38, 6.85, 0.27, 0.14, 0.16, 0, 8)                           # the nose
    egg(st3, 0, -1.5, 6.12, 0.62, 0.62, 0.36)                                  # the dark of the mouth
    egg(st, 0, -1.55, 5.72, 0.6, 0.72, 0.26, -10)                              # the jaw
    for row_, (n, r0, sweep, z0, l, w) in enumerate(((9, 1.35, 0.55, 7.75, 1.5, 0.42), (11, 1.6, 0.6, 7.0, 1.6, 0.46), (13, 1.65, 0.62, 6.1, 1.6, 0.46))):
        for i in range(n):                                       # each lock: thick at the root, curling out to a point
            a = math.pi * (-0.17 + 1.34 * i / (n - 1))
            c, s_ = math.cos(a), math.sin(a)
            q = [(0.62, 0.25, 0.8), (0.95, 0.05, 1.0), (1.08, -0.3, 0.88), (1.09, -0.68, 0.62), (1.18, -0.98, 0.34), (1.36, -1.16, 0.03)]
            pts = [(r0 * f * c, 0.15 + r0 * f * s_, z0 + dz * l * 0.72) for f, dz, _ in q]
            for (p0, p1), (w0, w1) in zip(zip(pts, pts[1:]), zip([v[2] for v in q], [v[2] for v in q][1:])):
                k.tube(st2 if (i + row_) % 2 else st, p0, p1, w * w0, 7, w * w1)
    for i in range(5):                                           # and the forelock, brushed back from the brow
        x = (i - 2) * 0.42
        for (y0, z0, w0), (y1, z1, w1) in zip(((0.9, 8.0, 0.4), (0.1, 8.32, 0.42), (-0.6, 8.12, 0.34)), ((0.1, 8.32, 0.42), (-0.6, 8.12, 0.34), (-1.12, 7.78, 0.05))):
            k.tube(st2 if i % 2 else st, (x, y0, z0 - abs(x) * 0.25), (x * 1.12, y1, z1 - abs(x) * 0.25), w0, 7, w1)
    # the jet, arching out into the bay
    pts = [(0, -2.0 - 2.0 * t, 6.15 + 0.9 * t - 0.62 * t * t) for t in (i * 0.55 for i in range(9))]
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        k.tube(water, a, b, 0.11 + i * 0.02, 6, 0.13 + i * 0.02)
    k.lathe(water, [(0.75, pts[-1][2]), (0.4, pts[-1][2] + 0.35), (0.1, pts[-1][2] + 0.8)], 10, 0, pts[-1][1])       # and its splash
    return k.done()


# ================================================================ Tokyo Skytree (2012; 634 m)
def skytree():
    k = K('skytree')
    white, web, core = M((0.69, 0.73, 0.77)), M((0.4, 0.46, 0.52)), M((0.5, 0.56, 0.61))
    glass = M((0.3, 0.38, 0.45))
    n = 18

    def ring(z):
        """The section: a triangle at the street, a circle by 300 m."""
        t = min(1.0, max(0, z) / 300) ** 0.8
        rc = prof([(0, 23), (100, 18.5), (300, 14.0), (350, 13.0), (450, 8.5), (497, 7.0)], z)
        tri = prof([(0, 38.0), (300, 17)], z)
        out = []
        for i in range(n):
            a = TAU * i / n + math.pi / 2
            b = ((a - math.pi / 2 + math.pi / 3) % (TAU / 3)) - math.pi / 3        # from the nearest corner
            r3 = min(tri * 0.5 / max(0.2, math.cos(math.pi / 3 - abs(b))), tri * 0.95)
            r = lerp(r3, rc, t)
            out.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        return out
    zs = [-4, 14, 32, 51, 70, 90, 110, 131, 152, 174, 196, 219, 242, 266, 290, 316, 340]
    rows = [ring(z) for z in zs]
    k.grid(web, [[tuple(Vector((p.x * 0.86, p.y * 0.86, p.z))) for p in r] for r in rows], smooth=False)
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(n):
            q = (i + 1) % n
            big = i % 6 == 0
            k.tube(white, a[i], b[i], 1.25 if big else 0.62, 5 if big else 4)
            k.tube(white, a[i] if (i + j) % 2 else a[q], b[q] if (i + j) % 2 else b[i], 0.5, 3)
            k.tube(white, b[i], b[q], 0.45, 3)
    # the two decks: glazed cups flaring outward, the upper with its ramp winding round it
    k.lathe(white, [(13, 336), (16.5, 341), (20.5, 347), (21.5, 350)], 36, smooth=False)
    k.lathe(glass, [(21.0, 350), (22.6, 356.5)], 36, smooth=False)
    k.lathe(glow((1.0, 0.9, 0.7)), [(22.0, 349.6), (22.0, 350.4)], 36)
    k.lathe(white, [(22.9, 356.5), (22.9, 358), (17, 361), (12, 366)], 36, smooth=False)
    zs = [360, 378, 396, 414, 432, 446]
    rows = [ring(z) for z in zs]
    k.grid(web, [[tuple(Vector((p.x * 0.8, p.y * 0.8, p.z))) for p in r] for r in rows])
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(0, n, 2):
            q = (i + 2) % n
            k.tube(white, a[i], b[i], 0.6, 4)
            k.tube(white, a[i] if j % 2 else a[q], b[q] if j % 2 else b[i], 0.42, 3)
            k.tube(white, b[i], b[q], 0.42, 3)
    k.lathe(white, [(9, 440), (12.2, 445)], 30, smooth=False)
    k.lathe(glass, [(12.0, 445), (13.4, 450.5)], 30, smooth=False)
    k.lathe(glow((1.0, 0.9, 0.7)), [(12.9, 444.7), (12.9, 445.4)], 30)
    k.lathe(white, [(13.7, 450.5), (13.7, 452), (9, 455), (6.5, 460)], 30, smooth=False)
    k.lathe(white, [(6.0, 458), (6.0, 497), (3.4, 499)], 12)
    for z in range(464, 497, 6):
        k.lathe(web, [(6.5, z), (6.5, z + 1)], 12, smooth=False)
    for i, (z0, z1, r) in enumerate(((499, 530, 2.7), (530, 565, 2.3), (565, 600, 1.8), (600, 622, 1.2), (622, 634, 0.7))):
        k.cyl(white if i % 2 == 0 else core, r, z0, z1, n=8)
        k.lathe(core, [(r + 0.7, z1 - 1.2), (r + 0.7, z1)], 8)
    k.cyl(glow((1.0, 0.95, 0.9)), 0.9, 633.6, 635, n=6)
    k.lathe(M((0.62, 0.64, 0.65)), [(30, -5), (30, 6.5), (28, 8)], 3, phase=math.pi / 2, smooth=False)
    return k.done()


# ================================================================ Taipei 101 (2004; 508 m)
def taipei101():
    k = K('taipei101')
    glass, dark, trim = M((0.34, 0.5, 0.49)), M((0.26, 0.4, 0.4)), M((0.58, 0.68, 0.64))
    gold, pale = M((0.72, 0.62, 0.36)), M((0.7, 0.74, 0.72))

    def plan(w, notch=3.2):
        """A square whose corners step in twice, as the tower's do."""
        a, n = w / 2, notch
        q = [(a - 2 * n, -a), (a - 2 * n, -a + n), (a - n, -a + n), (a - n, -a + 2 * n), (a, -a + 2 * n)]
        out = []
        for i in range(4):
            c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][i]
            out += [(x * c - y * s, x * s + y * c) for x, y in q]
        return out

    def floors(m, w0, w1, z0, z1, step):
        for i in range(1, int((z1 - z0) / step)):
            z = z0 + i * step
            w = lerp(w0, w1, (z - z0) / (z1 - z0)) + 0.35
            k.loft(m, [(plan(w), z - 0.4), (plan(w), z + 0.4)], top=False)
    # the base: 25 floors drawing in to a waist, a coin on each face
    k.loft(glass, [(plan(62), -5), (plan(62), 3), (plan(48), 112)], top=True)
    floors(dark, 62, 48, 3, 112, 8.4)
    k.loft(trim, [(plan(49.5), 109), (plan(50.5), 114)], top=True)
    for _ in k.around(4, 24.4):
        with k.at(0, 0, 112):
            for r, m, d in ((5.6, gold, 1.6), (4.4, trim, 1.9)):
                rows = [[(r * math.cos(TAU * i / 20), y, r * math.sin(TAU * i / 20)) for i in range(20)] for y in (0.5, -d)]
                k.grid(m, rows)
                k.face(m, rows[1], (0, -1, 0))
            k.box(dark, 2.6, 0.4, 2.6, 0, -1.95, -1.3)
    # eight pagoda storeys of eight floors, each flaring outward to its eave
    z, h = 114.0, 33.4
    for i in range(8):
        k.loft(glass, [(plan(43.5), z), (plan(51.5), z + h - 2.6)], top=False)
        floors(dark, 43.5, 51.5, z, z + h - 2.6, 4.2)
        k.loft(trim, [(plan(51.5), z + h - 2.6), (plan(53.6), z + h - 1.8), (plan(53.6), z + h - 0.7), (plan(43.0), z + h)], top=True)
        k.loft(glow((0.95, 0.95, 0.75)), [(plan(51.9), z + h - 3.1), (plan(51.9), z + h - 2.6)], top=False)
        for _ in k.around(4, 25.4):                        # the ruyi clouds at the middle of every eave
            with k.at(0, 0, z + h - 1):
                k.box(trim, 5.6, 2.6, 3.0, 0, 0, -2.4)
                for s in (-1, 1):
                    k.box(gold, 1.6, 0.6, 1.6, s * 1.5, -1.5, -1.8)
        for _ in k.around(4, 34.6, 45):                    # and a dragon's head at each corner
            k.beam(pale, (0, 2.5, z + h - 2.2), (0, -1.6, z + h + 1.0), 1.4, 1.4)
        z += h
    # the crown: smaller tiers, the lantern and the spire
    for w0, w1, hh in ((36, 32, 9), (30, 34, 14), (22, 20, 11), (15, 17, 9), (10, 9, 8)):
        k.loft(glass, [(plan(w0, w0 * 0.07), z), (plan(w1, w0 * 0.07), z + hh - 1)], top=False)
        k.loft(trim, [(plan(w1 + 1.4, w0 * 0.07), z + hh - 1), (plan(w1 + 1.4, w0 * 0.07), z + hh)], top=True)
        z += hh
    for r, z1 in ((3.0, 452), (2.2, 470), (1.5, 488), (0.8, 503), (0.25, 508)):
        k.lathe(pale, [(r * 1.5, z), (r, z + 1.5), (r * 0.85, z1)], 10)
        z = z1
    k.cyl(glow((1.0, 0.3, 0.2)), 0.6, 506.8, 508.2, n=6)
    return k.done()


# ================================================================ the Oriental Pearl Tower (Shanghai, 1994; 468 m)
def oriental_pearl():
    k = K('pearl')
    conc, conc2 = M((0.68, 0.68, 0.67)), M((0.56, 0.57, 0.58))
    pink, pink2, steel = M((0.56, 0.27, 0.36)), M((0.45, 0.2, 0.29)), M((0.7, 0.72, 0.74))

    def pearl(r, z, n=28, band=True):
        """A sphere in facets of rosy glass, a gallery round its middle."""
        m = 14 if r > 10 else 8
        rows = [[(r * math.sin(math.pi * j / m) * math.cos(TAU * i / n), r * math.sin(math.pi * j / m) * math.sin(TAU * i / n), z - r * math.cos(math.pi * j / m)) for i in range(n)] for j in range(m + 1)]
        for j in range(m):
            for i in range(n):
                q = (i + 1) % n
                if j == 0 or j == m - 1:
                    p = [rows[j][i], rows[j][q], rows[j + 1][q]] if j else [rows[0][0], rows[1][q], rows[1][i]]
                    if j:
                        p = [rows[j][i], rows[j][q], rows[m][0]]
                else:
                    p = [rows[j][i], rows[j][q], rows[j + 1][q], rows[j + 1][i]]
                c = p[0]
                k.face(pink if (i + j) % 2 else pink2, p, (c[0], c[1], c[2] - z), smooth=r <= 10)
        if band:
            k.lathe(steel, [(r + 0.5, z - r * 0.14), (r + 1.4, z - r * 0.1), (r + 1.4, z + r * 0.02), (r + 0.4, z + r * 0.06)], n, smooth=False, top=False)
            k.lathe(M((0.2, 0.23, 0.28)), [(r + 1.5, z - r * 0.08), (r + 1.5, z)], n, smooth=False, top=False)
            k.lathe(glow((1.0, 0.55, 0.65)), [(r + 1.55, z + r * 0.02), (r + 1.55, z + r * 0.035)], n, top=False)
    # the entrance hall's round podium, three slanted legs and three great columns
    k.lathe(conc, [(33, -5), (33, 6), (30, 8)], 40, smooth=False)
    k.lathe(M((0.3, 0.42, 0.5)), [(33.2, 1), (33.2, 4.6)], 40, smooth=False, top=False)
    k.lathe(steel, [(26, 8), (24, 11)], 40, smooth=False)
    for i in range(3):
        a = TAU * i / 3 + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        k.cyl(conc, 4.5, 0, 252, 8.6 * c, 8.6 * s, 16)
        a += math.pi / 3
        c, s = math.cos(a), math.sin(a)
        k.tube(conc, (58 * c, 58 * s, -4), (10 * c, 10 * s, 80), 3.5, 12)
        k.lathe(conc2, [(6, -4), (6, 2), (4.5, 4)], 12, 56 * c, 56 * s)
        k.lathe(pink, [(3.6, 6), (5.6, 9), (6.2, 12), (5.6, 15), (3.6, 18)], 14, 49 * c, 49 * s)
    pearl(24.5, 96)
    for j in range(5):                                          # the five small ones strung between the two great ones
        with k.at():
            pearl(6.0, 140 + j * 24.5, 14, False)
        for i in range(3):                                      # and the ring beams that tie the columns
            a, b = TAU * i / 3 + math.pi / 2, TAU * (i + 1) / 3 + math.pi / 2
            z = 128 + j * 24.5
            k.beam(conc2, (8.6 * math.cos(a), 8.6 * math.sin(a), z), (8.6 * math.cos(b), 8.6 * math.sin(b), z), 3.0, 4.0)
    pearl(20.5, 275)
    k.lathe(conc, [(6.5, 290), (4.6, 297), (4.2, 341)], 16)
    for z in (302, 312, 322):
        k.lathe(conc2, [(5.2, z), (5.2, z + 1.4)], 16, smooth=False)
    pearl(7.5, 347, 20, True)
    k.lathe(steel, [(3.6, 353), (2.6, 356), (2.4, 380)], 12)
    for i, (z0, z1, r) in enumerate(((380, 405, 1.9), (405, 430, 1.4), (430, 452, 0.9), (452, 468, 0.4))):
        k.cyl(M((0.75, 0.3, 0.26)) if i % 2 else steel, r, z0, z1, n=8)
        k.lathe(conc2, [(r + 0.9, z0), (r + 0.9, z0 + 1.2)], 8)
    k.cyl(glow((1.0, 0.25, 0.2)), 0.7, 467.5, 469, n=6)
    return k.done()


# ================================================================ Istanbul: Hagia Sophia (537), the Blue Mosque (1616)
LEAD, LEAD2 = M((0.42, 0.46, 0.51)), M((0.33, 0.37, 0.42))


def half_dome(k, m, r, h, z, x=0, y=0, deg=0, n=14, rib=None, drum=0.0, wall=None):
    """Half a dome, its cut side against what stands at +y; open to -y."""
    with k.at(x, y, z, deg):
        arc = [math.pi + math.pi * i / n for i in range(n + 1)]
        if drum:
            k.grid(wall, [[(r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), q) for a in arc] for q in (-0.5, drum)], closed=False)
            for i in range(0, n, 1):
                a = arc[i] + math.pi / n / 2
                with k.at(r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), 0, math.degrees(a) + 90):
                    k.panel(SHADE, r * 0.1, drum * 0.75, drum * 0.55, 0, -0.12, drum * 0.12, 3)
        p = cap(r, h, drum, 6)
        rows = [[(q * math.cos(a), q * math.sin(a), zz) for a in arc] for q, zz in p]
        k.grid(m, rows, closed=False, smooth=True)
        if rib:
            for i in range(0, n + 1, 2):
                for a, b in zip(rows, rows[1:]):
                    k.beam(rib, a[i], b[i], r * 0.03, r * 0.03)


def big_dome(k, m, wall, r, h, z, drum, n=32, win=24, rib=LEAD2, x=0, y=0, fin=5.0):
    """A dome on a drum ringed with windows, lead ribs down it, a gilt finial on top."""
    k.lathe(wall, [(r * 1.06, z - 1), (r * 1.06, z + drum)], n, x, y, smooth=False)
    for i in range(win):
        with k.at(x, y, z, 360 * i / win):
            k.panel(SHADE, TAU * r / win * 0.45, drum * 0.75, drum * 0.55, 0, -r * 1.065, drum * 0.12, 3)
            k.box(wall, TAU * r / win * 0.28, r * 0.1, drum * 0.95, TAU * r / win / 2, -r * 1.07, 0)
    p = cap(r, h, z + drum, 9)
    k.lathe(m, [(r * 1.09, z + drum - 0.2), (r * 1.09, z + drum + 0.3)] + p, n, x, y)
    if rib:
        for i in range(win):
            a = TAU * (i + 0.5) / win
            for (r0, z0), (r1, z1) in zip(p[:-2], p[1:-1]):
                k.beam(rib, (x + r0 * math.cos(a), y + r0 * math.sin(a), z0), (x + r1 * math.cos(a), y + r1 * math.sin(a), z1), r * 0.022, r * 0.022)
    if fin:
        finial(k, z + drum + h - 0.3, fin, x, y)


def minaret(k, x, y, h, r, stone, trim, balconies, base=9.0, sq=None, cone=LEAD):
    """A pencil minaret: a square foot, fluted shaft, stalactite balconies, a lead cone. h to the finial's tip."""
    with k.at(x, y):
        k.prism(stone, rect(sq or r * 3.2, sq or r * 3.2), -4, base)
        k.lathe(stone, [((sq or r * 3.2) * 0.66, base), (r * 1.1, base + r * 1.6)], 8, phase=math.pi / 8, smooth=False)
        top = h * 0.8
        rr = r
        z = base
        for b in list(balconies) + [top]:
            k.lathe(stone, [(rr, z), (rr * 0.97, b)], 14, smooth=False)
            if b != top:
                k.lathe(trim, [(rr, b - r * 1.5), (rr + r * 0.75, b), (rr + r * 0.8, b + 0.9)], 14, smooth=False)
                rr *= 0.87
            z = b
        k.lathe(trim, [(rr * 1.15, top - 0.5), (rr * 1.15, top)], 14, smooth=False)
        k.lathe(cone, [(rr * 1.2, top), (0.12, h * 0.955)], 14)
        finial(k, h * 0.945, h * 0.055)


def outbuilding(k, m, poly, h, x, y, r, n=8, deg=22.5, wins=0):
    """A low stone annexe on the map's own outline, under a lead roof and a shallow dome."""
    p = ccw(poly)
    c = (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    grow = lambda f: [(c[0] + (q[0] - c[0]) * f, c[1] + (q[1] - c[1]) * f) for q in p]
    k.loft(m, [(p, -4), (p, h)], top=False)
    k.loft(LEAD2, [(grow(1.05), h), (grow(1.05), h + 0.35), (grow(0.86), h + 1.1)], bottom=True)
    with k.at(x, y, 0, deg):
        k.lathe(m, [(r, h + 0.4), (r, h + 1.9)], n, smooth=False, top=False)
        k.lathe(LEAD, [(r * 0.96, h + 1.8), (r * 1.05, h + 1.9)] + cap(r * 1.02, r * 0.6, h + 2.0, 5), 16)
        finial(k, h + 2.0 + r * 0.6, 1.4)
    for a, b in zip(p, p[1:] + p[:1]):
        L = math.dist(a, b)
        with k.at(*a, 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
            for i in range(int(L / 3.4)):
                k.panel(SHADE, 1.2, h * 0.5, h * 0.36, L * (i + 0.5) / int(L / 3.4), -0.06, h * 0.24, 4)


def hagia_sophia():
    """+x runs down the nave to the apse (south-east); -y faces the square."""
    k = K('hagiasophia')
    wall, wall2, stone = M((0.62, 0.46, 0.41)), M((0.54, 0.39, 0.34)), M((0.62, 0.59, 0.53))
    # the great square body with its galleries; the narthex before it, and the outer one
    k.prism(wall, rect(77, 74), -4, 17)
    k.prism(wall, rect(77, 46), 17, 26)
    k.prism(LEAD, rect(77.8, 74.8), 16.9, 17.5)
    k.prism(wall, rect(11.5, 72, (-43.9, 0)), -4, 18)
    k.prism(LEAD, rect(12.2, 73, (-43.9, 0)), 18, 18.6)
    k.prism(wall2, rect(8, 64, (-53.3, 0)), -4, 9)
    k.prism(LEAD, rect(8.6, 65, (-53.3, 0)), 9, 9.5)
    for y in range(-3, 4):
        with k.at(-57.35, y * 8.6, 0, -90):
            k.panel(SHADE, 3.4, 6.2, 4.2, 0, 0, 0.3)
    for s in (-1, 1):                                            # windows along the galleries, in two tiers
        with k.at(0, 0, 0, 0 if s < 0 else 180):
            for z, h, y in ((3, 4.6, 37.1), (10.4, 4.6, 37.1), (19, 4.6, 23.1)):
                for i in range(-9, 10):
                    if abs(abs(i * 3.9) - 15) < 4.4 and y > 30:
                        continue
                    k.panel(SHADE, 1.7, h, h * 0.8, i * 3.9, -y, z, 4)
            # the vast buttress piers Sinan and others piled against the dome's thrust
            for x in (-15.0, 15.0):
                k.prism(wall2, rect(7.4, 15, (x, -29.6)), -4, 32)
                k.gable(LEAD, 15.6, 8.2, 2.6, x, -29.6, 32, 90, wall2)
                k.prism(wall, rect(7.0, 9.0, (x, -40)), -4, 13)
                k.panel(SHADE, 2.0, 5, 4, x, -37.3, 22)
                k.panel(SHADE, 2.4, 6, 4.6, x, -44.6, 1)
            # the great tympanum wall under the dome's arch, its rows of windows
            k.niche(wall, wall2, 39, 41 - 24, 30, 15.2, 3.0, 1.8, 0, -22.6, 24, 2.0, 8)
            for z, n in ((26, 7), (31, 5)):
                for i in range(n):
                    k.panel(SHADE, 2.0, 3.9, 3.0, (i - (n - 1) / 2) * 3.8, -22.9, z)
    k.prism(wall, rect(39.5, 45.2), 24, 39.5)
    k.prism(LEAD, rect(40.4, 46.2), 39.5, 40.4)
    # the half domes east and west, and the smaller ones that open off them
    for x, deg in ((19.6, 90), (-19.6, -90)):
        half_dome(k, LEAD, 16.3, 13.0, 25.5, x, 0, deg, 16, LEAD2, 3.2, wall)
        for s in (-1, 1):
            k.lathe(wall, [(6.6, 17), (6.6, 23.5)], 12, x * 1.32, s * 14.6, smooth=False)
            k.lathe(LEAD, cap(6.8, 5.6, 23.5), 12, x * 1.32, s * 14.6)
    k.lathe(wall, [(7.2, -4), (7.2, 23)], 6, 39, 0, smooth=False, phase=math.pi / 6)     # the apse
    k.lathe(LEAD, cap(7.4, 5.2, 23), 12, 39, 0)
    for i in (-1, 0, 1):
        with k.at(39, 0, 0, 90 + i * 60):
            k.panel(SHADE, 2.2, 7, 5.6, 0, -6.35, 9)
    # the dome: broad and shallow on forty windows, 55.6 m to its crown
    big_dome(k, LEAD, wall, 16.6, 9.6, 40.2, 5.6, 40, 40)
    # the four minarets, no two pairs alike: thick stone ones at the west, a slim one north-east, brick south-east
    cream, brick = M((0.66, 0.62, 0.55)), M((0.55, 0.35, 0.29))
    for x, y in ((-53.3, 39.4), (-53.3, -32.9)):
        minaret(k, x, y, 62, 3.0, cream, stone, (38,), 16, 7.5)
    minaret(k, 52.7, 39.5, 60, 1.9, cream, stone, (37,), 14, 7.0)
    minaret(k, 43.5, -33.1, 60, 2.5, brick, stone, (37,), 17, 7.4)
    # the domed tombs and the fountain's kiosk that lean on it
    for x, y, r, h in ((-33, -41, 7.5, 9), (56, 14.6, 7.0, 8)):
        k.lathe(stone, [(r, -4), (r, h)], 8, x, y, smooth=False)
        k.lathe(LEAD, [(r * 0.96, h - 0.1), (r * 1.06, h)] + cap(r * 0.98, r * 0.72, h + 0.4), 16, x, y)
        finial(k, h + r * 0.72, 2, x, y)
    # what else stands in its yard, all of it low and domed: the fountain, the school, the clock-keeper's house, a store
    octo = lambda x, y, r: [(x + r * math.cos(math.radians(22.5 + 45 * i)), y + r * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    outbuilding(k, stone, octo(-27.6, -54.0, 8.6), 5.2, -27.6, -54.0, 7.0)
    outbuilding(k, stone, octo(-15.6, -77.7, 4.7), 3.6, -15.6, -77.7, 3.8)
    outbuilding(k, stone, octo(-61.8, -67.2, 8.2), 5.4, -61.8, -67.2, 6.6)
    outbuilding(k, stone, [(-42.4, -85.2), (-32.1, -86.0), (-33.0, -96.3), (-43.0, -95.7)], 5.0, -37.6, -90.8, 4.4)
    outbuilding(k, stone, [(-68.1, -81.9), (-54.9, -84.1), (-57.0, -94.0), (-69.8, -91.6)], 4.8, -62.4, -87.9, 4.2)
    # the sultans' three tombs in its garden, eight-sided under lead domes
    for x, y, r in ((-5.9, -85.0, 10.6), (11.9, -71.9, 11.8), (35.5, -76.2, 11.8)):
        with k.at(x, y, 0, 22.5):
            k.lathe(stone, [(r, -4), (r, 12.4)], 8, smooth=False, top=False)
            k.lathe(LEAD2, [(r + 0.5, 12.4), (r + 0.5, 12.9), (r * 0.82, 13.6)], 8, smooth=False)
            k.lathe(stone, [(r * 0.8, 13), (r * 0.8, 16)], 16, smooth=False, top=False)
            k.lathe(LEAD, [(r * 0.77, 15.9), (r * 0.85, 16)] + cap(r * 0.82, r * 0.62, 16.2, 6), 20)
            finial(k, 16 + r * 0.62, 2.6)
            for q in k.around(8, r * math.cos(math.pi / 8), 22.5):
                for z, h, sp in ((1.4, 3.6, None), (6.6, 3.8, 2.6)):
                    for sx in (-1, 1):
                        k.panel(SHADE, 1.5, h, sp, sx * r * 0.17, -0.05, z)
    return k.done()


def blue_mosque():
    """-y is the forecourt's side (north-west); +y points to Mecca."""
    k = K('bluemosque')
    st, st2, st3 = M((0.61, 0.6, 0.58)), M((0.51, 0.51, 0.51)), M((0.67, 0.66, 0.63))
    H = 21.0
    k.prism(st2, rect(66, 58, (0, 1)), -4, 8)
    k.prism(LEAD, rect(66.6, 58.6, (0, 1)), 8, 8.5)
    k.prism(st, rect(53.5, 53.5), -4, H)
    k.prism(LEAD, rect(54.4, 54.4), H, H + 0.6)
    for q in k.around(4, 26.8):
        for z, n, h in ((9.5, 9, 4.2), (15.2, 9, 4.0)):
            for i in range(n):
                k.panel(SHADE, 2.2, h, h * 0.75, (i - (n - 1) / 2) * 5.2, -0.05, z, 4)
    for s in (-1, 1):                                            # the open side galleries
        with k.at(deg=90 * s):
            for i in range(-6, 7):
                k.panel(SHADE, 3.0, 6.2, 4.0, i * 4.2, -33.1, 0.4, 5)
    # the cascade: four half domes off the great one, three little ones off each, domes at the corners
    k.prism(st, rect(32, 32), H, 32)
    k.prism(LEAD, rect(33, 33), 32, 32.8)
    for q in k.around(4, 15.6):
        k.niche(st3, st2, 26, 13.4, 21.5, 11.0, 0.5, 0.6, 0, -0.4, H, 0.7, 8)
        half_dome(k, LEAD, 11.2, 8.0, H + 0.5, 0, -0.4, 0, 14, LEAD2, 3.4, st)
        for a in (-1, 0, 1):
            with k.at(0, 0, 0, a * 58):
                half_dome(k, LEAD, 4.4, 3.4, H - 4.2, 0, -10.4, 0, 8, None, 4.6, st)
        for s in (-1, 1):                                        # the stepped buttresses beside each arch
            for i in range(3):
                k.box(st, 2.6, 3.0, 11.4 - i * 3, s * (14.6 + i * 2.4), -0.6, H)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        k.lathe(st, [(4.9, H), (4.9, H + 2.6)], 12, sx * 20.6, sy * 20.6, smooth=False)
        k.lathe(LEAD, cap(4.9, 4.0, H + 2.6), 16, sx * 20.6, sy * 20.6)
        finial(k, H + 6.4, 2.4, sx * 20.6, sy * 20.6)
        k.lathe(st3, [(2.5, H), (2.5, 35.5)], 8, sx * 15.6, sy * 15.6, smooth=False)       # the turrets that weigh down the piers
        k.lathe(LEAD, [(2.8, 35.5), (2.6, 37), (1.6, 38.8), (0.1, 40)], 8, sx * 15.6, sy * 15.6)
        finial(k, 39.8, 2.2, sx * 15.6, sy * 15.6)
    big_dome(k, LEAD, st, 12.6, 9.6, 32.6, 4.4, 36, 28, fin=6)
    # the forecourt: arcades under thirty small domes, a fountain, the great portal
    y0, y1, W = -83.0, -29.0, 32.0
    for x, y, w, d in ((-W + 4, (y0 + y1) / 2, 8, y1 - y0), (W - 4, (y0 + y1) / 2, 8, y1 - y0), (0, y0 + 4, 2 * W, 8), (0, y1 - 1, 2 * W, 6)):
        k.prism(st, rect(w, d, (x, y)), -4, 9.6)
        k.prism(LEAD, rect(w + 0.6, d + 0.6, (x, y)), 9.6, 10.1)
    for i in range(9):
        x = -W + 4 + i * 7.0
        for y in (y0 + 4, y1 - 1.4):
            k.lathe(LEAD, [(3.1, 10.0)] + cap(3.0, 2.6, 10.8, 4), 12, x, y)
    for i in range(1, 6):
        for s in (-1, 1):
            k.lathe(LEAD, [(3.1, 10.0)] + cap(3.0, 2.6, 10.8, 4), 12, s * (W - 4), y0 + 4 + i * 7.6)
    for i in range(-4, 5):
        if i:
            k.panel(SHADE, 2.4, 5, 3.6, i * 6.4, y0 - 0.05, 2)
        with k.at(0, y0 + 8.05, 0, 180):
            k.panel(SHADE, 4.0, 7.4, 4.8, i * 5.2, 0, 0.2)
        k.panel(SHADE, 4.0, 7.4, 4.8, i * 5.2, y1 - 4.05, 0.2)
    for s in (-1, 1):
        for i in range(-3, 4):
            with k.at(s * W, (y0 + y1) / 2 + i * 6.6, 0, 90 * s):
                k.panel(SHADE, 2.4, 5, 3.6, 0, -0.05, 2)
            with k.at(s * (W - 8), (y0 + y1) / 2 + i * 5.4, 0, -90 * s):
                k.panel(SHADE, 4.0, 7.4, 4.8, 0, -0.05, 0.2)
    k.niche(st3, st2, 9, 15, 5, 10, 6.4, 1.5, 0, y0, 0, 1.6)
    k.lathe(LEAD, cap(3.6, 3.2, 15, 5), 14, 0, y0 + 2)
    chhatri(k, 3.0, 7.0, 0, (y0 + y1) / 2, 0, st3, st2, 6, LEAD)
    # six minarets: four of three balconies at the hall's corners, two of two at the forecourt's
    for s in (-1, 1):
        for y in (28.6, -26.4):
            minaret(k, s * 32.0, y, 64, 1.9, st3, st2, (26, 35, 44), 11, 5.6)
        minaret(k, s * 31.4, y0 + 1.6, 55, 1.8, st3, st2, (24, 34), 10, 5.2)
    # the sultan's pavilion at its corner: two low wings of the same grey stone
    outbuilding(k, st2, [(-60, 22), (-60, 43), (-49, 43), (-49, 30), (-39, 30), (-39, 20), (-45, 20), (-45, 22)], 7.5, -54.5, 36.5, 4.2)
    return k.done()


# ================================================================ roofs of East Asia
def ring4(w, d, n=6):
    """A rectangle's outline, anticlockwise from (-w/2, -d/2), n points a side; and how near each is to a corner, 0..1."""
    x, y = w / 2, d / 2
    C = [(-x, -y), (x, -y), (x, y), (-x, y)]
    P, E_ = [], []
    for j in range(4):
        a, b = C[j], C[(j + 1) % 4]
        for i in range(n):
            t = i / n
            P.append((lerp(a[0], b[0], t), lerp(a[1], b[1], t))); E_.append(abs(2 * t - 1))
    return P, E_


def eaves(k, m, edge, under, w0, d0, z0, w1, d1, z1, lift=0.8, n=8, steps=3, thick=0.5, wall=None):
    """A tiled roof round a storey: from wide eaves that turn up at the corners, in and up over a hollow curve."""
    rows = []
    for j in range(steps + 1):
        t = j / steps
        P, E_ = ring4(lerp(w0, w1, t), lerp(d0, d1, t), n)
        rows.append([(x, y, z0 + (z1 - z0) * (0.62 * t + 0.38 * t * t) + lift * (1 - t) ** 2 * e ** 4) for (x, y), e in zip(P, E_)])
    k.grid(m, rows)
    k.grid(edge, [[(x, y, z - thick) for x, y, z in rows[0]], rows[0]])
    P, _ = ring4(*(wall or (w1, d1)), n)
    k.grid(under, [[(x, y, z0 - thick) for x, y in P], [(x, y, z - thick) for x, y, z in rows[0]]])
    for j in range(4):                                             # the hips
        for a, b in zip(rows, rows[1:]):
            k.beam(edge, a[j * n], b[j * n], 0.45, 0.45)
    return rows


# ================================================================ Beijing: the Hall of Prayer for Good Harvests (1420; 38 m)
def heaven():
    """The Temple of Heaven's round hall: three marble terraces, red columns, three blue-tiled roofs and a gold ball."""
    k = K('heaven')
    marble, marble2, pave = M((0.72, 0.72, 0.7)), M((0.56, 0.56, 0.55)), M((0.5, 0.49, 0.47))
    red, red2, gold = M((0.55, 0.16, 0.12)), M((0.38, 0.1, 0.08)), M((0.82, 0.62, 0.22))
    blue, blue2, green = M((0.1, 0.2, 0.42)), M((0.07, 0.13, 0.3)), M((0.12, 0.36, 0.34))
    for i, r in enumerate((44, 39, 33.5)):                          # the terraces, each with its balustrade
        z = i * 2.0
        k.lathe(marble2, [(r, z - (5 if not i else 0)), (r, z + 1.5)], 64, top=False, smooth=False)
        k.lathe(marble, [(r + 0.35, z + 1.5), (r + 0.35, z + 2.0)], 64, smooth=False, top=False)
        k.lathe(pave, [(r + 0.35, z + 2.0), (0.02, z + 2.001)], 64, smooth=False, top=False)
        n = 64 - i * 8
        for j in range(n):
            a = TAU * (j + 0.5) / n
            if min(abs(((a / (math.pi / 2)) % 1) - 0.0), abs(((a / (math.pi / 2)) % 1) - 1.0)) * r * math.pi / 2 < 4.4:
                continue                                           # (open where the stairs come up)
            with k.at(deg=math.degrees(a) + 90):
                k.box(marble, 0.35, 0.35, 1.5, 0, -r, z + 2.0)
                k.box(marble, TAU * r / n - 0.35, 0.18, 0.95, 0, -r, z + 2.0) if abs(math.sin(2 * a)) > 0.02 else None
        for q in range(4):                                         # stairs at the four quarters
            with k.at(deg=90 * q):
                for s in range(6):
                    k.box(marble if s % 2 else marble2, 8.0 if q % 2 == 0 else 5.0, 0.6, 2.0 - s * 0.33, 0, -r - 0.5 - s * 0.55, z)
                for sx in (-1, 1):
                    k.box(marble, 0.5, 3.6, 1.0, sx * (4.2 if q % 2 == 0 else 2.7), -r - 1.9, z + 0.9)
    Z = 6.0
    k.lathe(marble, [(15.4, Z), (15.4, Z + 0.7)], 48, smooth=False)
    k.lathe(red2, [(13.0, Z + 0.7), (13.0, Z + 7.4)], 36, smooth=False, top=False)
    for i in range(12):                                            # between the columns: doors to the south, lattice above
        with k.at(deg=30 * i + 15):
            for x in (-2.35, -0.78, 0.78, 2.35):
                k.panel(red, 1.35, 5.0, None, x, -13.15, Z + 0.9)
                k.panel(gold, 0.95, 2.6, None, x, -13.2, Z + 2.9)
                k.panel(red2, 0.7, 2.3, None, x, -13.25, Z + 3.05)
            k.panel(green, 6.4, 0.9, None, 0, -13.2, Z + 6.2)
        with k.at(deg=30 * i):
            k.cyl(red, 0.55, Z + 0.7, Z + 7.4, 0, -13.9, 10)

    def tier(r0, z0, r1, z1, rw, ribs):
        """One round roof: glazed tiles in ribs, painted eaves below."""
        k.lathe(green, [(rw, z0 - 1.9), (rw + 0.9, z0 - 1.0)], 36, smooth=False, top=False)
        k.lathe(gold, [(rw + 0.9, z0 - 1.0), (rw + 1.0, z0 - 0.75)], 36, smooth=False, top=False)
        k.lathe(green, [(rw + 1.0, z0 - 0.75), (r0 - 0.4, z0 - 0.3)], 36, smooth=False, top=False)
        k.lathe(gold, [(r0 - 0.2, z0 - 0.35), (r0, z0)], 48, smooth=False, top=False)
        P = [(lerp(r0, r1, t), z0 + (z1 - z0) * (0.5 * t + 0.5 * t * t)) for t in (0, 0.25, 0.5, 0.75, 1)]
        k.lathe(blue, P, 48, top=False)
        for i in range(ribs):
            c, s = math.cos(TAU * i / ribs), math.sin(TAU * i / ribs)
            for (ra, za), (rb, zb) in zip(P[::2], P[2::2]):
                k.beam(blue2, (ra * c, ra * s, za), (rb * c, rb * s, zb), 0.2, 0.3)
        k.lathe(gold, [(r1 + 0.25, z1 - 0.1), (r1 + 0.25, z1 + 0.35), (r1 - 0.2, z1 + 0.5)], 36, smooth=False)
    tier(17.6, Z + 9.0, 12.4, Z + 12.2, 13.2, 60)
    k.lathe(red2, [(11.6, Z + 12.4), (11.6, Z + 14.4)], 36, smooth=False, top=False)
    for i in range(24):
        with k.at(deg=15 * i):
            k.panel(green, 2.3, 1.4, None, 0, -11.75, Z + 12.7)
    tier(14.4, Z + 15.4, 9.2, Z + 18.6, 11.6, 48)
    k.lathe(red2, [(8.5, Z + 18.8), (8.5, Z + 20.8)], 32, smooth=False, top=False)
    for i in range(16):
        with k.at(deg=22.5 * i):
            k.panel(green, 2.5, 1.4, None, 0, -8.65, Z + 19.1)
    tier(11.4, Z + 21.8, 1.5, Z + 28.4, 8.5, 36)
    k.lathe(gold, [(1.7, Z + 28.4), (1.7, Z + 28.9), (0.9, Z + 29.2), (1.35, Z + 29.9), (1.45, Z + 30.5), (1.0, Z + 31.2), (0.4, Z + 31.5), (0.35, Z + 32.0), (0.02, Z + 32.4)], 16)
    with k.at(0, -12.6, Z + 16.0):                                  # the name board under the top eaves
        k.box(blue, 1.8, 0.3, 2.6, bottom=True)
        k.panel(gold, 1.1, 1.9, None, 0, -0.2, 0.35)
    return k.done()


# ================================================================ Beijing: the three great halls of the Forbidden City (1420, 1695)
# the outlines of their marble terrace, one list a tier, from OpenStreetMap
THREE_HALLS = json.loads(
    '[[[[-66.9,123.0],[-66.6,131.3],[-68.4,131.3],[-68.2,154.1],[64.2,153.3],[64.1,132.7],[62.2,132.7],[62.4,123.5],[57.3,123.7],[57.6,146.1],[-59.2,147.0]'
    ',[-59.5,123.2]],[[63.7,-10.6],[33.5,-10.6],[33.4,19.6],[-33.4,19.9],[-33.5,-11.3],[-66.5,-10.7],[-66.7,-3.3],[-68.0,-3.3],[-67.1,43.3],[-38.2,42.9],[-'
    '37.3,71.7],[-68.9,72.3],[-68.6,113.9],[-66.7,113.8],[-66.4,120.7],[-26.1,120.4],[-26.5,109.8],[26.3,109.5],[26.6,121.0],[62.3,120.8],[62.2,115.3],[64.'
    '0,115.2],[63.5,73.1],[34.2,73.2],[34.2,43.8],[65.4,43.4],[65.3,-3.4],[63.4,-3.3]],[[-66.5,-12.5],[-33.5,-12.7],[-33.7,-19.5],[33.2,-19.8],[33.4,-12.9]'
    ',[63.6,-12.9],[63.8,-20.7],[65.2,-20.8],[65.1,-39.6],[43.5,-39.8],[43.3,-76.4],[-44.7,-75.4],[-44.5,-40.6],[-68.3,-40.4],[-68.2,-21.2],[-66.8,-21.2]]]'
    ',[[[-59.5,123.2],[-59.2,147.0],[57.6,146.1],[57.3,123.7],[52.8,123.8],[52.8,140.7],[-54.4,141.9],[-54.5,123.1]],[[-59.2,-12.7],[-33.5,-12.7],[-33.7,-1'
    '9.5],[33.2,-19.8],[33.4,-12.9],[58.5,-12.7],[58.9,-34.3],[38.6,-34.1],[38.5,-67.0],[-38.4,-66.5],[-38.3,-35.3],[-59.0,-35.2]],[[-59.2,-10.9],[-59.0,37'
    '.2],[-29.2,37.1],[-28.9,77.4],[-60.0,77.9],[-59.5,120.5],[-26.1,120.4],[-26.5,109.8],[26.3,109.5],[26.6,121.0],[57.2,121.0],[57.3,77.9],[26.6,77.9],[2'
    '6.7,37.7],[58.8,37.1],[58.6,-10.9],[33.5,-10.6],[33.4,19.6],[-33.4,19.9],[-33.5,-11.3]]],[[[3.9,-59.2],[-32.7,-58.9],[-32.6,-27.8],[-53.3,-28.0],[-53.'
    '2,-12.4],[-33.5,-12.7],[-33.7,-19.5],[33.2,-19.8],[33.4,-12.9],[53.5,-13.1],[53.5,-28.6],[32.9,-28.4],[32.8,-59.6]],[[-53.2,-11.1],[-52.7,32.0],[-23.0'
    ',31.9],[-22.7,82.8],[-54.8,82.8],[-54.5,120.4],[-26.1,120.4],[-26.5,109.8],[26.3,109.5],[26.6,121.0],[52.7,121.1],[52.4,82.6],[21.2,82.7],[21.0,32.4],'
    '[54.0,31.8],[53.6,-10.8],[33.5,-10.6],[33.4,19.6],[-33.4,19.9],[-33.5,-11.3]]]]')


def forbidden_city():
    """The Hall of Supreme Harmony, with the Halls of Central and of Preserving Harmony behind it on one marble terrace."""
    k = K('forbidden')
    marble, marble2, pave = M((0.7, 0.7, 0.68)), M((0.55, 0.55, 0.54)), M((0.5, 0.49, 0.47))
    red, red2, gold = M((0.5, 0.17, 0.13)), M((0.36, 0.11, 0.09)), M((0.78, 0.58, 0.22))
    tile, tile2, green = M((0.57, 0.43, 0.2)), M((0.43, 0.31, 0.15)), M((0.14, 0.33, 0.33))
    Z = 8.7

    def inside(x, y, P):
        n = False
        for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
                n = not n
        return n
    for i, tier in enumerate(THREE_HALLS):
        tier = tier + [rect(69, 41), rect(55, 30, (0, 123.4))] if i == 2 else tier   # (the halls' own floors)
        z = i * 2.9
        for j, P in enumerate(tier):
            P = ccw([tuple(q) for q in P])
            k.prism(marble2, P, z - (5 if not i else 0), z + 2.4, top=False)
            k.prism(marble, P, z + 2.4, z + 2.9, top=False)
            k.face(pave, [(x, y, z + 2.9) for x, y in P], (0, 0, 1))
            for a, b in zip(P, P[1:] + P[:1]):                     # the balustrade, broken for the stairs
                L = math.dist(a, b)
                n = max(1, round(L / 6.5))
                nx, ny = (b[1] - a[1]) / L, (a[0] - b[0]) / L
                with k.at(*a, z + 2.9, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
                    for q in range(n):
                        t = (q + 0.5) / n
                        x, y = lerp(a[0], b[0], t), lerp(a[1], b[1], t)
                        if any(inside(x + nx * 2.2, y + ny * 2.2, o) for m, o in enumerate(tier) if m != j) or (abs(ny) > 0.7 and abs(x) < 14 and not -57 < y < 140):
                            continue
                        k.box(marble, 0.4, 0.4, 1.5, L * q / n + 0.2, 0.25, 0)
                        k.box(marble, L / n - 0.4, 0.2, 0.95, L * t + 0.2, 0.25, 0)
        k.box(marble2, (134, 117, 106)[i], 5, 2.9 + (5 if not i else 0), 0, -12, z - (5 if not i else 0) - 0.01)   # (the seam between two outlines)
    # the long stairs, south and north: the emperor's way between two others
    for y0, d in ((-58.5, -1), (141, 1)):
        for x, w in ((0.6, 9.0), (-10.3, 5.0), (11.3, 5.0)):
            for i in range(20):
                k.box(marble if i % 2 else marble2, w, 1.75, 1.6, x, y0 + d * (1.6 * i + 0.8), Z - 0.435 * (i + 1) - 1.6)
        for x in (-13.1, -5.9, 7.1, 14.1):
            k.beam(marble, (x, y0, Z + 0.35), (x, y0 + d * 32, 0.35), 0.45, 0.9)

    def body(w, d, z0, z1, nx, ny, doors):
        """Red columns in a row round red walls; latticed doors between them on the sides named."""
        k.box(red2, w - 1.4, d - 1.4, z1 - z0, 0, 0, z0)
        for q in range(4):
            a, e, n = (w, d, nx) if q % 2 == 0 else (d, w, ny)
            with k.at(deg=90 * q):
                for i in range(n + 1):
                    k.cyl(red, 0.5, z0, z1, (i / n - 0.5) * (a - 1.0), -e / 2 + 0.3, 8, top=False)
                k.panel(green, a, 1.5, None, 0, -e / 2 + 0.28, z1 - 1.5)
                k.panel(gold, a, 0.25, None, 0, -e / 2 + 0.22, z1 - 1.7)
                if q in doors:
                    b = (a - 1.0) / n
                    for i in range(n):
                        for s in (-1, 1):
                            x = (i + 0.5 - n / 2) * b + s * b * 0.21
                            k.panel(red, b * 0.38, z1 - z0 - 2.3, None, x, -e / 2 + 0.62, z0 + 0.2)
                            k.panel(gold, b * 0.27, (z1 - z0) * 0.36, None, x, -e / 2 + 0.56, z0 + (z1 - z0) * 0.34)
                            k.panel(red2, b * 0.21, (z1 - z0) * 0.32, None, x, -e / 2 + 0.52, z0 + (z1 - z0) * 0.36)

    def ribs(w0, d0, z0, w1, d1, z1, step):
        """The runs of round tiles down each slope."""
        g = lambda t: 0.62 * t + 0.38 * t * t
        f = lambda t: z0 + (z1 - z0) * lerp(g(int(t * 2.999) / 3), g((int(t * 2.999) + 1) / 3), t * 3 - int(t * 2.999)) + 0.1   # (the roof's own three flats)
        for q in range(4):
            a0, e0, a1, e1 = (w0, d0, w1, d1) if q % 2 == 0 else (d0, w0, d1, w1)
            n = int(a0 * 0.9 / step)
            with k.at(deg=90 * q):
                for i in range(n):
                    x = (i - (n - 1) / 2) * step
                    top = min(1.0, (a0 / 2 - abs(x)) / max(0.01, (a0 - a1) / 2)) if abs(x) > a1 / 2 else 1.0
                    ts = [0.02] + [q for q in (1 / 3, 2 / 3) if q < top - 0.03] + [top]
                    for t, u in zip(ts, ts[1:]):
                        k.face(tile2, [(x - 0.13, -lerp(e0, e1, t) / 2 - 0.05, f(t)), (x + 0.13, -lerp(e0, e1, t) / 2 - 0.05, f(t)), (x + 0.13, -lerp(e0, e1, u) / 2 - 0.05, f(u)), (x - 0.13, -lerp(e0, e1, u) / 2 - 0.05, f(u))], (0, -1, 1))

    def roof(w0, d0, z0, w1, d1, z1, wall, lift=1.0, step=2.5):
        eaves(k, tile, tile2, green, w0, d0, z0, w1, d1, z1, lift, 6, 3, 0.6, wall)
        ribs(w0, d0, z0, w1, d1, z1, step)

    def ridge(L, z):
        k.box(tile2, L, 0.9, 1.0, 0, 0, z - 0.2)
        for s in (-1, 1):                                          # the dragons that bite its ends
            k.box(tile, 1.5, 0.9, 2.6, s * L / 2, 0, z - 0.2, taper=0.7)
            k.box(tile2, 0.9, 0.7, 0.8, s * (L / 2 - 0.9), 0, z + 1.9)
    # the Hall of Supreme Harmony
    k.box(marble, 64, 37, 0.8, 0, 0, Z)
    body(60, 32.5, Z + 0.8, Z + 9.0, 11, 5, (0, 2))
    roof(67, 39.4, Z + 9.0, 54, 26.4, Z + 13.4, (58, 30.5))
    body(53.4, 25.8, Z + 13.2, Z + 17.2, 11, 5, ())
    roof(60.2, 32.6, Z + 17.4, 33, 0.8, Z + 27.4, (51, 23.6), 1.2)
    ridge(33, Z + 27.4)
    with k.at(0, -13.4, Z + 14.0):
        k.box(M((0.12, 0.2, 0.4)), 2.6, 0.4, 2.8, bottom=True)
        k.panel(gold, 1.6, 1.9, None, 0, -0.26, 0.45)
    # the Hall of Central Harmony, square under a gold ball
    with k.at(0, 64.5, 0):
        k.box(marble, 24, 24, 0.7, 0, 0, Z)
        body(21.6, 21.6, Z + 0.7, Z + 7.4, 5, 5, (0, 1, 2, 3))
        roof(27, 27, Z + 7.6, 1.6, 1.6, Z + 17.4, (20, 20), 1.0)
        k.lathe(gold, [(1.2, Z + 17.2), (1.3, Z + 17.9), (0.7, Z + 18.2), (1.1, Z + 19.0), (0.9, Z + 19.8), (0.1, Z + 20.6)], 12)
    # the Hall of Preserving Harmony
    with k.at(0, 123.4, 0):
        k.box(marble, 50, 25, 0.8, 0, 0, Z)
        body(46, 21.5, Z + 0.8, Z + 7.6, 9, 4, (0, 2))
        roof(53, 27.6, Z + 7.6, 41, 16, Z + 11.4, (44, 19.5))
        body(40.4, 15.4, Z + 11.2, Z + 14.4, 9, 4, ())
        roof(46.6, 21.6, Z + 14.6, 31, 0.8, Z + 22.8, (38, 13.4), 1.1)
        ridge(31, Z + 22.8)
    # the red walls either side that shut the inner court off
    for y in (0, 123.4):
        for s in (-1, 1):
            x0, x1 = (34, 51) if y == 0 else (27.5, 52)
            k.box(red, x1 - x0, 1.6, 5.6, s * (x0 + x1) / 2, y, Z - 0.5)
            k.gable(tile, x1 - x0, 2.8, 1.4, s * (x0 + x1) / 2, y, Z + 5.1)
    # bronze censers and the two great vats before the first hall
    for s in (-1, 1):
        for i in range(4):
            k.lathe(tile2, [(0.3, Z), (0.9, Z + 0.7), (0.8, Z + 1.4), (0.3, Z + 1.7), (0.7, Z + 2.2), (0.1, Z + 2.8)], 8, s * (9 + i * 6), -30 - i * 0.5)
    return k.done()


# ================================================================ Itsukushima's gate in the sea (Miyajima, 1875; 16.6 m)
def torii():
    k = K('torii')
    ver, ver2, bark, white = M((0.72, 0.24, 0.13)), M((0.56, 0.17, 0.1)), M((0.17, 0.14, 0.13)), M((0.7, 0.68, 0.62))
    stone, dark, gold = M((0.4, 0.4, 0.38)), M((0.12, 0.12, 0.13)), M((0.82, 0.62, 0.22))
    for s in (-1, 1):
        # the great trunk, left as it grew: thick and a little crooked, leaning in
        T = [(5.45, -4, 1.75), (5.42, 0, 1.65), (5.3, 3, 1.4), (5.18, 6.5, 1.25), (5.12, 10, 1.15), (5.05, 13.2, 1.1)]
        for (a, z0, r0), (b, z1, r1) in zip(T, T[1:]):
            k.tube(ver, (s * a, 0, z0), (s * b, 0, z1), r0, 14, r1)
        k.lathe(dark, [(1.95, -4), (1.95, 0.6), (1.6, 0.9)], 14, s * 5.42)
        for y in (-1, 1):                                          # its four props, tied to it above and below
            k.tube(ver, (s * 5.45, y * 4.6, -4), (s * 5.3, y * 3.9, 8.6), 0.72, 10, 0.62)
            k.lathe(dark, [(0.95, -4), (0.95, 0.5), (0.7, 0.7)], 10, s * 5.44, y * 4.35)
            k.box(bark, 2.0, 2.0, 0.3, s * 5.3, y * 3.9, 8.6, taper=0.8, bottom=True)
        for z in (3.4, 7.2):
            k.box(ver2, 0.45, 10.4, 0.8, s * 5.34, 0, z, bottom=True)
        k.box(bark, 3.0, 3.0, 0.35, s * 5.05, 0, 13.0, bottom=True)
    k.box(ver, 16.6, 0.8, 1.2, 0, 0, 10.0, bottom=True)               # the tie beam through both
    for s in (-1, 1):
        k.box(white, 0.1, 0.82, 1.22, s * 8.32, 0, 9.99)
    k.box(ver2, 0.5, 0.7, 2.2, 0, 0, 11.2)
    for y in (-1, 1):                                              # the name boards on both faces
        k.box(gold, 1.7, 0.16, 2.5, 0, y * 0.55, 11.0, bottom=True)
        k.box(dark, 1.4, 0.2, 2.2, 0, y * 0.56, 11.15, bottom=True)
        for i in range(3):
            k.box(gold, 0.7, 0.24, 0.35, 0, y * 0.56, 11.4 + i * 0.6, bottom=True)
    # the double lintel, sweeping up at the ends, under a roof of cypress bark
    N = 14
    lift = lambda x: 1.35 * abs(x) ** 2.4
    for i in range(N):
        a, b = 2 * i / N - 1, 2 * (i + 1) / N - 1
        for m, w, d, z, h in ((ver, 21.0, 1.5, 13.35, 0.9), (ver2, 21.8, 1.9, 14.25, 0.8), (white, 22.2, 2.3, 15.05, 0.25)):
            rows = [[(t * w / 2, y, z + lift(t) + (h if up else 0)) for y, up in ((-d / 2, 0), (-d / 2, 1), (d / 2, 1), (d / 2, 0))] for t in (a, b)]
            k.grid(m, [r[::-1] for r in rows])
            if i == 0:
                k.face(white if m is not white else bark, rows[0], (-1, 0, 0))
            if i == N - 1:
                k.face(white if m is not white else bark, rows[1], (1, 0, 0))
        w = 23.3
        for y in (-1, 1):
            q = lambda t, yy, zz: (t * w / 2, yy, 15.3 + lift(t) + zz)
            k.face(bark, [q(a, y * 1.7, 0.1), q(b, y * 1.7, 0.1), q(b, 0, 1.0), q(a, 0, 1.0)], (0, y, 1))
            k.face(bark, [q(a, y * 1.7, -0.15), q(b, y * 1.7, -0.15), q(b, y * 1.7, 0.1), q(a, y * 1.7, 0.1)], (0, y, 0))
            k.face(bark, [q(a, y * 1.7, -0.15), q(b, y * 1.7, -0.15), q(b, 0, -0.05), q(a, 0, -0.05)], (0, 0, -1))
        k.beam(ver2, q(a, 0, 1.0), q(b, 0, 1.0), 0.5, 0.4)
    for s in (-1, 1):
        with k.at(s * 11.66, 0, 15.3 + lift(1), 90 * s):               # the gable ends, a gold sun on one, a moon on the other
            k.face(ver2, [(-1.7, 0, -0.15), (1.7, 0, -0.15), (1.7, 0, 0.1), (0, 0, 1.0), (-1.7, 0, 0.1)], (0, -1, 0))
            k.face(gold, [(x, -0.05, 0.4 + z) for x, z in circle(0.26, 10)], (0, -1, 0))
    return k.done()


# ================================================================ Jerusalem: the Dome of the Rock (691; 34 m)
def dome_rock():
    k = K('rock')
    white, white2, tile, tile2 = M((0.66, 0.65, 0.62)), M((0.5, 0.5, 0.5)), M((0.13, 0.33, 0.5)), M((0.09, 0.22, 0.38))
    turq, gold, gold2, dark = M((0.2, 0.5, 0.52)), M((0.84, 0.6, 0.16)), M((0.68, 0.46, 0.1)), M((0.13, 0.15, 0.2))
    lead, yellow = M((0.42, 0.44, 0.46)), M((0.66, 0.55, 0.28))
    side = 20.4
    ap = 24.6                                                      # centre to a face
    octo = lambda a: [(a / math.cos(math.pi / 8) * math.cos(math.pi / 8 + TAU * i / 8), a / math.cos(math.pi / 8) * math.sin(math.pi / 8 + TAU * i / 8)) for i in range(8)]
    k.loft(white2, [(octo(ap + 1.6), -4), (octo(ap + 1.6), 0.4)])
    k.loft(white, [(octo(ap), 0.4), (octo(ap), 5.2)], top=False)
    k.loft(tile, [(octo(ap), 5.2), (octo(ap), 12.0)], top=False)
    for z, h, m, o in ((5.0, 0.35, white2, 0.12), (9.6, 0.25, turq, 0.08), (10.4, 1.15, tile2, 0.1), (11.75, 0.35, white2, 0.2)):
        k.loft(m, [(octo(ap + o), z), (octo(ap + o), z + h)], bottom=True)
    k.loft(lead, [(octo(ap - 0.4), 11.2), (octo(12.2), 14.4)], top=False)
    for i in range(8):
        with k.at(deg=45 * i):
            with k.at(y=-ap):
                for j in range(7):                                 # seven bays a side: marble below, a tiled window above
                    x = (j - 3) * 2.78
                    k.panel(white2, 2.2, 3.6, None, x, -0.05, 1.0)
                    k.panel(white, 1.5, 2.9, None, x, -0.08, 1.35)
                    k.panel(turq, 2.45, 4.0, 2.7, x, -0.05, 5.5)
                    k.panel(yellow if j in (0, 6) else white, 2.0, 3.6, 2.5, x, -0.08, 5.6)
                    k.panel(tile2 if j in (0, 6) else dark, 1.6, 3.2, 2.3, x, -0.11, 5.7)
                    if 0 < j < 6:                                  # the pierced screens in the windows
                        for zz in (0.8, 1.6, 2.3):
                            k.panel(turq, 1.5, 0.14, None, x, -0.13, 5.7 + zz)
                    k.panel(turq, 1.2, 0.5, None, x, -0.14, 10.7)      # the band of writing
                for j in range(20):
                    k.panel(white if j % 2 else turq, 0.42, 0.42, None, (j - 9.5) * 1.0, -0.12, 9.68)
            if i % 2 == 0:                                         # porches on the four doors
                with k.at(y=-ap):
                    k.niche(white, dark, 5.6, 5.6, 3.0, 4.8, 3.3, 1.2, 0, 0, 0.4, out=2.6)
                    for s in (-1, 1):
                        k.cyl(white2, 0.32, 0.4, 3.9, s * 2.1, -3.1, 8)
                        k.cyl(white2, 0.32, 0.4, 3.9, s * 3.4, -3.1, 8)
                    k.box(tile2, 7.6, 1.2, 0.7, 0, -3.0, 5.6, bottom=True)
                    k.box(white, 7.6, 1.2, 1.7, 0, -3.0, 3.9, bottom=True)
                    k.panel(dark, 3.0, 1.0, None, 0, -3.65, 3.6)
    # the drum
    k.lathe(white2, [(11.7, 13.0), (11.7, 14.6)], 32, smooth=False, top=False)
    k.lathe(tile, [(11.0, 14.6), (11.0, 20.2)], 32, smooth=False, top=False)
    k.lathe(tile2, [(11.15, 18.6), (11.15, 19.8)], 32, smooth=False, top=False)
    for i in range(16):
        with k.at(deg=22.5 * i):
            k.panel(white, 2.0, 3.4, 2.4, 0, -11.08, 14.9)
            k.panel(dark, 1.4, 2.8, 2.0, 0, -11.16, 15.1)
        with k.at(deg=22.5 * i + 11.25):
            k.panel(turq, 1.2, 3.0, None, 0, -11.12, 15.0)
            k.panel(white, 2.6, 0.35, None, 0, -11.2, 19.0)
    k.lathe(gold2, [(11.5, 20.0), (11.7, 20.4), (11.4, 20.9)], 40)
    P = [(11.1, 20.9), (11.35, 22.0), (11.3, 23.6), (10.8, 25.6), (9.8, 27.6), (8.3, 29.4), (6.3, 31.0), (4.0, 32.3), (1.8, 33.3), (0.4, 34.0)]
    k.lathe(gold, P, 40)
    for i in range(20):                                            # the seams of the gilt plates
        c, s = math.cos(TAU * i / 20), math.sin(TAU * i / 20)
        for a, b in zip(P, P[1:]):
            k.beam(gold2, (a[0] * c, a[0] * s, a[1]), (b[0] * c, b[0] * s, b[1]), 0.13, 0.16)
    k.lathe(gold2, [(0.5, 33.7), (0.3, 34.4), (0.55, 34.9), (0.2, 35.4), (0.38, 35.8), (0.1, 36.2)], 10)
    for i in range(9):                                             # the full ring of a crescent
        a, b = (math.pi * (0.62 + 1.76 * j / 9) for j in (i, i + 1))
        w = lambda j: 0.1 + 0.16 * math.sin(math.pi * j / 9)
        k.beam(gold, (0.85 * math.sin(a), 0, 37.1 + 0.85 * math.cos(a)), (0.85 * math.sin(b), 0, 37.1 + 0.85 * math.cos(b)), 0.18, w(i + 0.5) * 2)
    return k.done()


# ================================================================ Bangkok: Wat Arun (1851; 82 m)
def wat_arun():
    """The Temple of Dawn: a great prang of stepped, many-cornered tiers set with broken china, four lesser ones about it."""
    k = K('arun')
    pale, mid, dark = M((0.66, 0.65, 0.61)), M((0.54, 0.54, 0.51)), M((0.38, 0.4, 0.39))
    green, rose, gold = M((0.34, 0.47, 0.42)), M((0.58, 0.41, 0.38)), M((0.8, 0.6, 0.2))

    def redent(w, c=0.16):
        """A square with its corners stepped back twice (w: its width)."""
        a, s = w / 2, w * c / 2
        q = [(a, a - 2 * s), (a - s, a - 2 * s), (a - s, a - s), (a - 2 * s, a - s), (a - 2 * s, a)]
        out = []
        for i in range(4):
            c_, s_ = round(math.cos(i * math.pi / 2)), round(math.sin(i * math.pi / 2))
            out += [(x * c_ - y * s_, x * s_ + y * c_) for x, y in q]
        return out

    def tiers(prof_, n, tones, z0, z1, c=0.16):
        """Courses from z0 to z1, each a moulding: a slab standing out over a set-back band."""
        for i in range(n):
            a, b = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
            w = prof(prof_, a)
            h = b - a
            k.loft(tones[i % len(tones)], [(redent(w * 0.965, c), a), (redent(w * 0.955, c), a + h * 0.62)], top=False)
            k.loft(pale if i % 2 else mid, [(redent(w * 0.965, c), a + h * 0.62), (redent(w * 1.01, c), a + h * 0.74), (redent(w * 1.0, c), a + h * 0.97), (redent(w * 0.93, c), b)], top=True)
    # the ground terrace and its wall
    k.prism(dark, redent(57, 0.12), -4, 1.2)
    k.prism(pale, redent(55, 0.12), 1.2, 4.2)
    k.prism(mid, redent(55.6, 0.12), 4.2, 4.7, bottom=True)
    # three high terraces, narrowing steeply
    P = [(4.7, 34), (13, 29.5), (13.01, 27.5), (21, 23.5), (21.01, 21.5), (30, 17.6), (30.01, 16.2), (37, 13.4), (46, 10.8), (56, 9.6), (64, 8.6), (70, 6.8), (75, 3.6), (78, 1.0)]
    tiers(P, 6, (mid, green, pale), 4.7, 13)
    tiers(P, 6, (mid, rose, pale), 13, 21)
    tiers(P, 7, (mid, green, pale), 21, 30)
    tiers(P, 6, (rose, pale, green), 30, 37)
    for z, w, n in ((13, 28.3, 11), (21, 22.4, 9), (30, 16.8, 7)):         # their railings, and the giants that hold them up
        for q in range(4):
            with k.at(deg=90 * q):
                k.box(pale, w * 0.72, 0.4, 1.1, 0, -w / 2, z, bottom=True)
                for i in range(n):
                    x = (i - (n - 1) / 2) * w * 0.68 / n
                    if abs(x) > 1.8:
                        k.box(gold if i % 2 else green, 0.75, 0.6, 1.7, x, -w / 2 - 0.35, z - 2.0, taper=0.75, bottom=True)
    for q in range(4):                                             # a steep stair up each side
        with k.at(deg=90 * q):
            for (y0, z0), (y1, z1) in (((-20.4, 4.7), (-14.0, 13)), ((-14.6, 13), (-11.0, 21)), ((-11.6, 21), (-8.4, 30))):
                n = 10
                for i in range(n):
                    a, b = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
                    k.box(mid if i % 2 else pale, 2.6, abs(y1 - y0) / n + 1.6, b - a, 0, lerp(y0, y1, (i + 0.5) / n) + 0.8, a)
                for s in (-1, 1):
                    k.beam(pale, (s * 1.6, y0, z0 + 0.6), (s * 1.6, y1, z1 + 0.6), 0.5, 1.2)
            # the niche in the shaft with Indra on his elephant, a small prang over it
            with k.at(y=-7.0):
                k.niche(pale, dark, 4.2, 7.4, 2.2, 5.4, 3.4, 0.8, 0, 0, 30, out=1.4)
                k.box(green, 1.3, 0.5, 1.6, 0, -1.0, 30.4)
                k.cyl(gold, 0.45, 31.8, 33.2, 0, -1.0, 8, 0.2)
                k.lathe(pale, [(2.0, 37.2), (1.8, 38.4), (1.5, 39.0), (1.5, 40.4), (1.1, 42.6), (0.5, 44.2), (0.05, 45.6)], 10, 0, 0.3)
    # the shaft, ribbed like a corn cob to its rounded head
    tiers(P, 7, (pale, rose, mid, green), 37, 46, 0.2)
    tiers(P, 13, (pale, mid), 46, 75, 0.22)
    k.loft(pale, [(redent(3.6, 0.2), 75), (redent(1.6, 0.2), 77)])
    def trident(z, h):
        k.cyl(gold, h * 0.045, z, z + h, n=6, r2=h * 0.012)
        for i in range(4):
            with k.at(deg=90 * i):
                for j, (r, hh) in enumerate(((0.16, 0.42), (0.12, 0.7))):
                    k.tube(gold, (0, 0, z + h * (0.14 + j * 0.28)), (0, -h * r, z + h * (0.2 + j * 0.28)), h * 0.03, 5)
                    k.tube(gold, (0, -h * r, z + h * (0.2 + j * 0.28)), (0, -h * r * 0.9, z + h * hh), h * 0.03, 5, h * 0.008)
    trident(76.5, 5.5)
    # the four small prangs at the corners, the four pavilions between them
    for i in range(4):
        with k.at(deg=90 * i):
            with k.at(20.4, -20.4, 4.7, s=1.0):
                Q = [(0, 8.4), (4, 7.2), (4.01, 6.2), (9, 4.6), (14, 3.6), (20, 3.1), (24, 2.4), (27, 0.6)]
                for a, b, n, c, t in ((0, 4, 4, 0.16, (mid, green)), (4, 9, 4, 0.16, (pale, rose)), (9, 14, 3, 0.18, (pale, green)), (14, 27, 6, 0.2, (pale, mid))):
                    for j in range(n):
                        za, zb = lerp(a, b, j / n), lerp(a, b, (j + 1) / n)
                        w = prof(Q, za)
                        k.loft(t[j % 2], [(redent(w * 0.96, c), za), (redent(w * 0.94, c), lerp(za, zb, 0.65)), (redent(w, c), lerp(za, zb, 0.75)), (redent(w * 0.94, c), zb)])
                trident(26.8, 2.6)
            with k.at(y=-23.6, z=4.7):
                k.box(mid, 7.6, 6.4, 1.6)
                k.box(pale, 5.0, 4.4, 5.0, 0, 0, 1.6)
                for q, d_ in ((0, 2.2), (180, 2.2), (90, 2.5), (270, 2.5)):
                    with k.at(deg=q):
                        k.niche(pale, dark, 3.6, 4.6, 1.9, 3.7, 2.4, 0.7, 0, -d_, 1.6, out=0.9)
                for j in range(5):
                    w = 5.8 - j * 1.05
                    k.box(green if j % 2 else pale, w, w * 0.9, 1.1, 0, 0, 6.6 + j * 1.0, taper=0.84, bottom=True)
                k.cyl(gold, 0.32, 11.6, 15.0, n=8, r2=0.03)
    return k.done()


# ================================================================ Osaka Castle (the 1931 keep; 58 m)
def angkor():
    """Angkor Wat, facing west: three galleries one above and inside the other, and five lotus-bud towers on the topmost."""
    k = K('angkor')
    st, st2, st3 = M((0.47, 0.45, 0.41)), M((0.39, 0.38, 0.355)), M((0.3, 0.295, 0.28))
    pale, earth = M((0.54, 0.51, 0.46)), M((0.45, 0.43, 0.37))

    def extrude(m, q, L, out=True):
        """The profile q (y, z) drawn out along x."""
        for (y0, z0), (y1, z1) in zip(q, q[1:]):
            k.face(m, [(-L / 2, y0, z0), (L / 2, y0, z0), (L / 2, y1, z1), (-L / 2, y1, z1)], (0, z0 - z1, y1 - y0) if out else (0, z1 - z0, y0 - y1))

    def vault(L, w, z, h, ends=(-1, 1), m=st2, crest=True):
        """A corbelled roof: steep, a little swollen, with a crested ridge; w wide on the top of its walls."""
        q = [(-w / 2 - 0.35, z), (-w * 0.44, z + h * 0.4), (-w * 0.25, z + h * 0.78), (0, z + h), (w * 0.25, z + h * 0.78), (w * 0.44, z + h * 0.4), (w / 2 + 0.35, z)]
        extrude(m, q, L)
        if crest:
            k.box(st3, L, 0.35, 0.55, 0, 0, z + h - 0.1)
        if ends:
            for s in ends:
                # the leaf-shaped pediment standing over the end
                P = [(y * 1.18, z + (zz - z) * 1.22 - 0.2) for y, zz in q]
                k.face(st, [(s * (L / 2 + 0.35), y, zz) for y, zz in P], (s, 0, 0))
                k.face(st, [(s * (L / 2 - 0.1), y, zz) for y, zz in P], (-s, 0, 0))
                for (y0, z0), (y1, z1) in zip(P, P[1:]):
                    k.face(pale, [(s * (L / 2 - 0.1), y0, z0), (s * (L / 2 + 0.35), y0, z0), (s * (L / 2 + 0.35), y1, z1), (s * (L / 2 - 0.1), y1, z1)], (0, z0 - z1, y1 - y0))

    def porch(w, h, L, z, doors=True):
        """An arm reaching out along -y from the middle, L long, with a doorway in its gable and stairs down."""
        with k.at(0, -L / 2, 0, 90):
            k.box(st, L, w, h, 0, 0, z)
            vault(L + 0.2, w, z + h, w * 0.62, ends=(-1,), crest=False)
        if doors:
            with k.at(0, -L, z):
                k.panel(SHADE, w * 0.42, h * 0.78, None, 0, -0.06, 0)
                for s in (-1, 1):
                    k.box(pale, w * 0.12, 0.4, h * 0.86, s * w * 0.29, -0.2, 0)
                k.box(pale, w * 0.8, 0.45, h * 0.13, 0, -0.22, h * 0.8, bottom=True)

    def steps(w, z0, z1, run):
        """A stair down along -y from the edge at y = 0."""
        n = max(4, round((z1 - z0) / 1.05))
        for i in range(n):
            k.box(pale if i % 2 else st, w, run * (n - i) / n, (z1 - z0) / n, 0, -run * (n - i) / n / 2, z0 + (z1 - z0) * i / n)
        for s in (-1, 1):
            for j in range(2):
                k.box(st2, w * 0.14 + 0.5, run * (0.5 if j else 1.0), (z1 - z0) * 0.5, s * (w * 0.57 + 0.25), -run * (0.25 if j else 0.5), z0 + (z1 - z0) * 0.5 * j)

    def plinth(w, d, x, y, z0, z1, bands=2, lean=0.8):
        """A moulded base: courses that step in, each with its lip."""
        for i in range(bands):
            a, b, o = lerp(z0, z1, i / bands), lerp(z0, z1, (i + 1) / bands), lean * (bands - 1 - i) * 2
            h = b - a
            k.loft(st if i % 2 else st2, [([(px + x, py + y) for px, py in rect(w + o + g, d + o + g)], a + h * t) for g, t in ((0.9, 0), (0.9, 0.16), (0.1, 0.3), (0.1, 0.72), (0.7, 0.84), (0.7, 1))])

    def gallery(L, z, h, w, aisle=2.6, step=4.0):
        """A run of gallery along x, open to -y: square pillars and a half vault before the wall, the main vault behind."""
        k.box(st, L, 0.7, h, 0, w / 2 - 0.35, z)
        k.face(st3, [(-L / 2, -w / 2, z), (L / 2, -w / 2, z), (L / 2, -w / 2, z + h * 0.72), (-L / 2, -w / 2, z + h * 0.72)], (0, -1, 0))
        k.face(st, [(-L / 2, -w / 2, z + h * 0.7), (L / 2, -w / 2, z + h * 0.7), (L / 2, -w / 2, z + h), (-L / 2, -w / 2, z + h)], (0, -1, 0))
        vault(L, w, z + h, w * 0.5, ends=False)
        a, e = -w / 2 - aisle, h * 0.6
        extrude(st2, [(a - 0.35, z + e), (a + aisle * 0.25, z + e + 0.55), (-w / 2, z + h * 0.84)], L)
        k.box(pale, L, 0.6, 0.45, 0, a, z + e - 0.4, bottom=True)
        n = max(2, round(L / step))
        for i in range(n + 1):
            k.box(st, 0.55, 0.55, e - 0.4, -L / 2 + L * i / n, a, z)

    def tower(P, z, porchw, porchh, reach, tiers):
        """A lotus-bud tower: a cross of porches, then many-cornered tiers drawing in, each set about with pointed leaves."""
        def plan(w):
            a, s = w / 2, w * 0.1
            q = [(a, a - 3 * s), (a - s, a - 3 * s), (a - s, a - 2 * s), (a - 2 * s, a - 2 * s), (a - 2 * s, a - s), (a - 3 * s, a - s), (a - 3 * s, a)]
            out = []
            for i in range(4):
                c, s_ = round(math.cos(i * math.pi / 2)), round(math.sin(i * math.pi / 2))
                out += [(x * c - y * s_, x * s_ + y * c) for x, y in q]
            return out
        w = P[0][1]
        k.prism(st, plan(w), z, z + P[1][0])
        for q in range(4):
            with k.at(deg=90 * q):
                porch(porchw, porchh, reach, z)
                with k.at(0, 0, 0):
                    porch(porchw * 0.8, porchh * 1.45, reach * 0.72, z, doors=False)
        a0, a1 = P[1][0], P[-1][0]
        for i in range(tiers):                                     # thinner tiers as they climb
            f = lambda t: a0 + (a1 - a0) * (1 - (1 - t) ** 1.35)
            a, b = f(i / tiers), f((i + 1) / tiers)
            wa, wb = prof(P, a), prof(P, b)
            h = b - a
            k.loft(st2 if i % 2 else st, [(plan(wa * 1.0), z + a), (plan(wa * 1.06), z + a + h * 0.2), (plan(wa * 1.04), z + a + h * 0.3), (plan(wa * 0.9), z + a + h * 0.36), (plan(wb * 0.92), z + b)])
            for q in range(4):
                with k.at(0, 0, z + a + h * 0.3, 90 * q):
                    for x, y, s in ((0, 0.5, 1.25), (-0.2, 0.49, 0.95), (0.2, 0.49, 0.95), (-0.33, 0.4, 0.95), (0.33, 0.4, 0.95), (0.42, 0.3, 0.9)):
                        r, hh = wa * 0.075 * s, h * 0.85 * s
                        c = [(x * wa - r, -y * wa - r * 0.5, 0), (x * wa + r, -y * wa - r * 0.5, 0), (x * wa + r, -y * wa + r * 0.6, 0), (x * wa - r, -y * wa + r * 0.6, 0)]
                        for (c0, c1), o in zip(((c[0], c[1]), (c[1], c[2]), (c[3], c[0])), ((0, -1, 0.3), (1, 0, 0.3), (-1, 0, 0.3))):
                            k.face(st if (i + q) % 2 else st2, [c0, c1, (x * wa, -y * wa * 0.93, hh)], o)
        t = P[-1][1] / 2
        k.lathe(st2, [(t * 1.05, z + a1 - 0.2), (t * 1.25, z + a1 + t * 0.5), (t * 0.9, z + a1 + t * 1.1), (t * 0.55, z + a1 + t * 1.3), (t * 0.6, z + a1 + t * 1.7), (0.05, z + a1 + t * 2.7)], 10)

    # the first level: a broad terrace, its gallery looking outward on all four sides
    cx, cy, W, D = -13, 1, 202, 172
    plinth(W + 15, D + 15, cx, cy, -3, 4, 2, 0.9)
    k.face(earth, [(x + cx, y + cy, 4.02) for x, y in rect(W - 4, D - 4)], (0, 0, 1))
    for q in range(4):
        L, e = (W, D) if q % 2 == 0 else (D, W)
        with k.at(cx, cy, 0, 90 * q):
            with k.at(0, -e / 2):
                gallery(L, 4, 4.2, 4.4)
                with k.at(L / 2, 0):                                # the corner pavilion
                    for t in range(4):
                        with k.at(deg=90 * t):
                            if t in (0, 1):
                                porch(5.6, 5.0, 8.5, 4)
                            porch(4.4, 6.8, 6.0, 4, doors=False)
                doors = [(0, 1.0)] if q % 2 == 0 else [(0, 1.25), (-23, 0.95), (23, 0.95)]
                for x, s in doors:
                    with k.at(x - (cy if q == 1 else -cy if q == 3 else 0), 0):
                        for t in range(4):
                            with k.at(deg=90 * t):
                                if t in (0, 2):
                                    porch(6 * s, 5.2 * s, (10 if t == 0 else 8) * s, 4)
                                porch(4.8 * s, 7.4 * s, 6.5 * s, 4, doors=False)
                        with k.at(0, -10 * s):
                            steps(4.4 * s, -1, 4, 6)
    # the cross-shaped cloister that joins the west gate to the second level, and the libraries either side of it
    for y in (-21, 1, 25):
        for s in (-1, 1):
            with k.at(-89.5, y - s * 0.01, 0, 0 if s > 0 else 180):
                gallery(47, 4, 4.4, 4.0, 2.2, 4.4)
    for s in (-1, 1):
        with k.at(-91, 2, 0, 90 * s):
            gallery(44, 4, 4.4, 4.0, 2.2, 4.4)
        for x, y, z, L, w in ((-90, 2 + s * 68, 4, 16, 6), (-48, 1.5 + s * 15, 10.5, 9, 4.6)):
            with k.at(x, y):
                plinth(L + 3, w + 3, 0, 0, z, z + 1.6, 1)
                k.box(st, L, w, 3.8, 0, 0, z + 1.6)
                vault(L, w, z + 5.4, 2.4)
                for e in (0, 180):
                    with k.at(deg=e):
                        for i in range(4):
                            k.panel(SHADE, L * 0.1, 1.9, None, (i - 1.5) * L * 0.21, -w / 2 - 0.05, z + 2.6)
                    with k.at(deg=90 + e):
                        with k.at(0, -L / 2 + 0.5):
                            porch(w * 0.6, 3.0, 3.0, z + 1.6)
    # the second level: a high base, a closed gallery with barred windows, stubs of towers at the corners
    cx, cy, W, D = -7.5, 2, 115, 97
    plinth(W + 7, D + 7, cx, cy, 4, 10.5, 2, 0.7)
    for q in range(4):
        L, e = (W, D) if q % 2 == 0 else (D, W)
        with k.at(cx, cy, 10.5, 90 * q):
            with k.at(0, -e / 2):
                k.box(st, L, 4.2, 4.2)
                vault(L, 4.2, 4.2, 2.3, ends=False)
                n = round(L / 6)
                for i in range(n):
                    x = (i - (n - 1) / 2) * L / n
                    if abs(x) > 5 and abs(x) < L / 2 - 5:
                        k.panel(SHADE, 2.6, 2.2, None, x, -2.15, 1.1)
                        for j in range(4):
                            k.panel(pale, 0.24, 2.2, None, x + (j - 1.5) * 0.65, -2.22, 1.1)
                for x, w, h in ((0, 5.4, 5.2), (L / 2, 6.0, 5.4)):
                    with k.at(x, 0):
                        for t in range(4):
                            with k.at(deg=90 * t):
                                porch(w, h, 5.6, 0, doors=t < 2 if x else t % 2 == 0)
                        for i in range(3 if x else 1):
                            k.box(st2 if i % 2 else st, 6.4 - i * 1.0, 6.4 - i * 1.0, 1.7, 0, 0, h + 1.4 + i * 1.7, taper=0.9)
                with k.at(0, -5.6):
                    steps(3.6, -6.5, 0, 5)
    # the third level: a steep mountain of a base, a stair up it at every corner and gate, and the five towers
    cx, cy, R = -0.5, 0.7, 25.2
    plinth(2 * R + 8, 2 * R + 8, cx, cy, 10.5, 23, 3, 2.0)
    for q in range(4):
        with k.at(cx, cy, 0, 90 * q):
            for x in (-R, 0, R):
                with k.at(x, -R - 4.4):
                    steps(3.4, 10.5, 23, 7.4)
            with k.at(0, -R, 23):
                k.box(st, 2 * R, 4.0, 3.6)
                vault(2 * R, 4.0, 3.6, 2.4, ends=False)
                for i in range(12):
                    x = (i - 5.5) * 3.6
                    if abs(x) > 4:
                        k.panel(SHADE, 2.2, 1.9, None, x, -2.05, 1.0)
                        for j in range(3):
                            k.panel(pale, 0.22, 1.9, None, x + (j - 1) * 0.65, -2.12, 1.0)
                for t in range(4):
                    with k.at(deg=90 * t):
                        porch(4.6, 4.4, 4.6, 0, doors=t % 2 == 0)
            with k.at(0, -R / 2, 23, 90):                           # the arm of the cross that leads in to the middle
                k.box(st, R, 5.0, 4.4)
                vault(R, 5.0, 4.4, 2.8, ends=False)
            with k.at(R, -R):
                tower([(0, 8.6), (6.0, 8.6), (8.5, 8.8), (12, 7.9), (15, 6.4), (17.2, 4.4), (18.4, 2.6)], 23, 4.4, 4.2, 6.6, 7)
    tower([(0, 12.4), (12.5, 12.4), (17, 12.4), (23, 11.4), (28.5, 9.2), (33, 6.2), (36, 3.2)], 23, 6.4, 8.0, 11, 9)
    # the terrace before the west gate, where the causeway arrives, with its lions and serpent rail
    with k.at(-157, 2):
        for w, d in ((37, 11), (17, 23)):
            plinth(w, d, 0, 0, -2, 2.6, 1)
        k.box(st, 22, 9, 4.4, 26, 0, -2)
        for x, y, L, t in ((-13, 5, 11, 0), (-13, -5, 11, 0), (13, 5, 11, 0), (13, -5, 11, 0), (0, 11, 16, 0), (0, -11, 16, 0)):
            k.box(st2, L, 0.45, 0.45, x, y, 3.2, bottom=True)
            for i in range(4):
                k.box(st2, 0.4, 0.4, 0.65, x + (i - 1.5) * L * 0.3, y, 2.6)
        for q, r in ((0, 11.6), (180, 11.6), (270, 18.6)):
            with k.at(deg=q):
                with k.at(0, -r):
                    steps(5, -1, 2.6, 4.5)
                    for s in (-1, 1):
                        k.box(st2, 0.9, 1.5, 1.3, s * 4.1, 0.9, 2.6, taper=0.7)
                        k.cyl(st2, 0.5, 3.7, 4.7, s * 4.1, 0.3, 8, 0.35)
    return k.done()


def osaka_castle():
    k = K('osaka')
    wall, wall2, black = M((0.7, 0.7, 0.68)), M((0.54, 0.54, 0.53)), M((0.1, 0.11, 0.12))
    roof, roof2, under = M((0.28, 0.44, 0.39)), M((0.2, 0.32, 0.29)), M((0.56, 0.56, 0.54))
    gold, st, st2 = M((0.84, 0.63, 0.2)), M((0.46, 0.45, 0.43)), M((0.37, 0.36, 0.35))
    R = random.Random(5)
    # the stone base, its sides sweeping in, of great uneven blocks
    base = [(-6, 37.5, 41.4), (0, 37.5, 41.4), (4, 35.6, 39.5), (8, 34.4, 38.3), (12, 33.6, 37.5), (14, 33.4, 37.3)]
    k.loft(st, [(rect(w, d), z) for z, w, d in base])
    wd = lambda z: (prof([(b[0], b[1]) for b in base], z), prof([(b[0], b[2]) for b in base], z))
    for z in range(0, 14, 2):
        (w0, d0), (w1, d1) = wd(z), wd(z + 1.86)
        for deg, a, b, e0, e1 in ((0, w0, w1, d0, d1), (180, w0, w1, d0, d1), (90, d0, d1, w0, w1), (270, d0, d1, w0, w1)):
            with k.at(deg=deg):
                x = -a / 2
                while x < a / 2 - 1:
                    n = min(R.uniform(2.2, 4.6), a / 2 - x)
                    if R.random() < 0.5:
                        t = b / a
                        k.face(st2, [((x + 0.1), -e0 / 2 - 0.05, z), ((x + n - 0.1), -e0 / 2 - 0.05, z), ((x + n - 0.1) * t, -e1 / 2 - 0.05, z + 1.86), ((x + 0.1) * t, -e1 / 2 - 0.05, z + 1.86)], (0, -1, 0.2))
                    x += n

    # the lower base before it: a stair up from the south to a walled court, and the way in
    def court(x0, y0, x1, y1, z0, z1, faces):
        w, d, x, y = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
        k.loft(st, [([(px + x, py + y) for px, py in rect(w + g, d + g)], z) for z, g in ((z0, 1.6), (z0 + (z1 - z0) * 0.4, 0.8), (z1, 0.2))])
        for deg, L, e in faces:                                    # its great blocks, and the parapet along its edge
            with k.at(x, y, 0, deg):
                u = -L / 2 + 0.3
                while u < L / 2 - 1.5:
                    n = min(R.uniform(2.0, 4.2), L / 2 - 0.3 - u)
                    t = R.randrange(3)
                    k.box(st2, n - 0.2, 0.5, (z1 - z0) * 0.26, u + n / 2, -e / 2 - (0.42, 0.2, 0.02)[t], max(z0, 0) + (z1 - max(z0, 0)) * (0.05 + t * 0.32))
                    u += n
                k.box(wall, L, 0.5, 1.0, 0, -e / 2 + 0.3, z1)
                k.box(roof, L + 0.3, 1.0, 0.3, 0, -e / 2 + 0.3, z1 + 1.0, bottom=True)
    court(-14.2, -38, 17.2, -18, -4, 6, ((90, 20, 31.4), (270, 20, 31.4)))
    court(-14.2, -47.2, 0.2, -37, -4, 6, ((0, 14.4, 10.2), (270, 10.2, 14.4)))
    for i in range(14):
        k.box(st2 if i % 2 else st, 10.6, 9.6 * (14 - i) / 14, 6 / 14, 5.8, -37.6 - 9.6 * (14 - i) / 28, i * 6 / 14)
    k.box(st, 1.0, 9.6, 3.4, 11.4, -42.4)
    k.panel(black, 3.6, 4.2, None, 0, -20.3, 6)
    for x in (-2.2, 2.2):
        k.box(wall2, 0.6, 1.0, 4.6, x, -20.2, 6)
    k.box(roof, 6.6, 3.4, 0.5, 0, -20.6, 10.6, taper=0.8, bottom=True)

    def storey(w, d, z, h, band=black, nw=6, nd=7):
        """White plaster with a dark boarded skirt, and small paired windows."""
        k.box(wall, w, d, h, 0, 0, z)
        k.box(band, w + 0.16, d + 0.16, h * 0.3, 0, 0, z)
        for deg, a, e, n in ((0, w, d, nw), (180, w, d, nw), (90, d, w, nd), (270, d, w, nd)):
            with k.at(deg=deg):
                for i in range(n):
                    x = (i - (n - 1) / 2) * a * 0.86 / n
                    for s in (-0.6, 0.6):
                        k.panel(black, 0.75, h * 0.34, None, x + s, -e / 2 - 0.1, z + h * 0.42)

    def dormer(deg, off, z, w, h, depth, big=True):
        """A gable standing on a roof (chidori-hafu), its boards picked out in gold."""
        with k.at(deg=deg):
            with k.at(y=-off, z=z):
                a = w / 2
                C = [(1.0, 0.0), (0.6, 0.3), (0.28, 0.66), (0, 1.0)]    # (a gable's curved slope)
                L = [(-x * a, zz * h) for x, zz in C] + [(x * a, zz * h) for x, zz in C[-2::-1]]
                k.face(wall, [(x * 0.94, 0.5, zz * 0.94) for x, zz in L], (0, -1, 0))
                k.face(black, [(x * 0.5, 0.42, 0.3 + zz * 0.5) for x, zz in L], (0, -1, 0))
                for (x0, zz0), (x1, zz1) in zip(L, L[1:]):
                    up = (-(zz1 - zz0), 0, x1 - x0) if x1 > x0 else (zz1 - zz0, 0, x0 - x1)
                    k.face(roof, [(x0, -0.3, zz0 + 0.35), (x1, -0.3, zz1 + 0.35), (x1, depth, zz1 + 0.35), (x0, depth, zz0 + 0.35)], up)
                    k.beam(gold if big else roof2, (x0, -0.25, zz0 + 0.1), (x1, -0.25, zz1 + 0.1), 0.3, 0.6)
                k.beam(roof2, (0, -0.5, h + 0.55), (0, depth, h + 0.55), 0.6, 0.6)
                k.lathe(gold, [(0.45, h - 1.2), (0.45, h - 0.4), (0.1, h - 0.2)], 8, 0, -0.45)
    Z = 14.0
    storey(29.5, 33.5, Z, 6.6)
    eaves(k, roof, roof2, under, 34.5, 38.5, Z + 6.6, 25.6, 29.6, Z + 10.0, 1.0, wall=(29.5, 33.5))
    storey(25.2, 29.2, Z + 9.6, 5.4, nw=5, nd=6)
    eaves(k, roof, roof2, under, 30.0, 34.0, Z + 15.0, 20.6, 24.0, Z + 18.6, 1.0, wall=(25.2, 29.2))
    storey(20.2, 23.6, Z + 18.2, 4.8, nw=4, nd=5)
    eaves(k, roof, roof2, under, 24.6, 28.0, Z + 23.0, 16.0, 18.6, Z + 26.6, 0.9, wall=(20.2, 23.6))
    storey(15.6, 18.0, Z + 26.2, 4.0, nw=3, nd=4)
    eaves(k, roof, roof2, under, 19.4, 21.8, Z + 30.2, 13.2, 15.2, Z + 32.6, 0.8, wall=(15.6, 18.0))
    for deg in (0, 180):
        dormer(deg, 18.8, Z + 7.0, 12.0, 6.6, 7.0)
        dormer(deg, 13.6, Z + 23.4, 8.0, 4.4, 5.0)
    for deg in (90, 270):
        dormer(deg, 16.8, Z + 7.0, 10.0, 5.6, 6.6)
        with k.at(deg=deg):
            for s in (-1, 1):
                with k.at(x=s * 7.6):
                    dormer(0, 14.6, Z + 15.4, 8.4, 4.6, 5.4)
    # the lookout at the top: black and gold, tigers and cranes, a railed gallery about it
    T = Z + 32.4
    k.box(black, 12.6, 14.2, 5.4, 0, 0, T)
    k.box(roof2, 15.2, 16.8, 0.4, 0, 0, T + 0.9, bottom=True)
    for deg, a, e in ((0, 15.2, 16.8), (180, 15.2, 16.8), (90, 16.8, 15.2), (270, 16.8, 15.2)):
        with k.at(deg=deg):
            for z in (1.7, 2.3):
                k.box(M((0.5, 0.17, 0.11)), a, 0.16, 0.16, 0, -e / 2 + 0.1, T + z, bottom=True)
            for i in range(9):
                k.box(M((0.5, 0.17, 0.11)), 0.16, 0.16, 1.3, (i - 4) * a / 8.2, -e / 2 + 0.1, T + 1.2)
            f = -(e - 2.6) / 2 - 0.06
            for i in (-1, 0, 1):
                k.panel(M((0.42, 0.52, 0.55)), 2.6, 1.8, None, i * 3.5, f, T + 2.9)
            for s in (-1, 1):                                       # a golden tiger, crouched, on each side
                for x, z, w, h in ((0, 0.35, 1.9, 0.6), (0.95, 0.65, 0.7, 0.6), (-0.7, 0.05, 0.4, 0.5), (0.6, 0.05, 0.4, 0.5), (-1.15, 0.7, 0.3, 0.7)):
                    k.panel(gold, w, h, None, s * (3.2 - x), f - 0.05, T + 1.3 + z)
            for x in (-a / 2 + 1.4, a / 2 - 1.4):
                k.panel(gold, 0.35, 4.0, None, x, f - 0.03, T + 1.3)
    # its roof: hipped below, gabled above, gold dolphins on the ridge
    eaves(k, roof, roof2, under, 17.6, 19.6, T + 5.4, 9.0, 13.4, T + 8.6, 0.9, wall=(12.6, 14.2))
    with k.at(z=T + 8.5, deg=90):
        C = [(1.0, 0.0), (0.6, 0.32), (0.28, 0.66), (0, 1.0)]
        L = [(-x * 4.8, zz * 4.0) for x, zz in C] + [(x * 4.8, zz * 4.0) for x, zz in C[-2::-1]]
        for (a, za), (b, zb) in zip(L, L[1:]):
            k.face(roof, [(-7.4, a, za), (7.4, a, za), (7.4, b, zb), (-7.4, b, zb)], (0, a + b, 6))
            for s in (-1, 1):
                k.beam(gold, (s * 7.4, a, za - 0.1), (s * 7.4, b, zb - 0.1), 0.35, 0.6)
        for s in (-1, 1):
            k.face(wall, [(s * 6.7, y * 0.95, zz * 0.95) for y, zz in L], (s, 0, 0))
            k.face(gold, [(s * 6.8, y * 0.4, 0.5 + zz * 0.4) for y, zz in L], (s, 0, 0))
            k.lathe(gold, [(0.75, 4.3), (0.6, 5.0), (0.35, 5.8), (0.5, 6.5), (0.1, 7.1)], 8, s * 6.6, 0, ry=0.6)
        k.box(roof2, 14.6, 0.9, 0.9, 0, 0, 3.8, bottom=True)
    return k.done()


# ================================================================ N Seoul Tower (1971; 237 m)
def n_seoul():
    k = K('nseoul')
    con, con2, glass = M((0.6, 0.6, 0.58)), M((0.46, 0.46, 0.45)), M((0.26, 0.38, 0.46))
    white, red, steel = M((0.7, 0.71, 0.71)), M((0.62, 0.2, 0.15)), M((0.5, 0.53, 0.55))
    k.lathe(con2, [(12.8, -5), (12.8, 6.4), (13.4, 6.4), (13.4, 7.2), (6.4, 7.6)], 24, smooth=False)
    for i in range(24):
        with k.at(deg=15 * i):
            k.panel(glass, 2.3, 3.6, None, 0, -12.9, 1.0)
    k.lathe(con, [(6.4, 7.2), (4.95, 16), (4.75, 88)], 24, top=False)
    for i in range(8):                                             # the shaft's shadowed grooves
        with k.at(deg=45 * i):
            k.panel(con2, 0.9, 72, None, 0, -4.98, 15)
    for z in (30, 45, 60, 75):
        k.lathe(con2, [(5.05, z), (5.05, z + 0.5)], 24, smooth=False, top=False)
    # the lookout: a drum of decks in glass between white rings
    k.lathe(white, [(4.8, 84.5), (7.0, 86.5), (11.2, 89.2)], 32, top=False)
    for z, r, h in ((89.2, 11.6, 2.9), (93.0, 11.8, 2.9), (96.8, 11.6, 2.7)):
        k.lathe(white, [(r + 0.15, z - 0.9), (r + 0.15, z)], 32, smooth=False)
        k.lathe(glass, [(r - 0.25, z), (r - 0.15, z + h)], 32, smooth=False, top=False)
        for i in range(32):
            with k.at(deg=11.25 * i):
                k.box(white, 0.22, 0.3, h, 0, -r + 0.2, z)
    k.lathe(white, [(11.7, 99.5), (11.7, 100.4), (8.6, 101.4)], 32, smooth=False)
    k.lathe(steel, [(8.2, 101.2), (8.2, 106)], 24, smooth=False, top=False)
    k.lathe(glass, [(8.35, 102.4), (8.35, 104.6)], 24, smooth=False, top=False)
    k.lathe(white, [(8.8, 106), (8.8, 107), (4.8, 108.4), (4.8, 112), (3.4, 113)], 24, smooth=False)
    k.lathe(glow((0.35, 0.75, 1.0)), [(11.95, 91.9), (11.95, 92.15)], 32, smooth=False)
    k.lathe(glow((0.35, 0.75, 1.0)), [(11.95, 95.6), (11.95, 95.85)], 32, smooth=False)
    # the mast: an open lattice, red and white by turns, then the aerials
    segs = [(113, 2.7), (127, 2.5), (141, 2.3), (155, 2.0), (169, 1.6), (183, 1.2)]
    for i, ((z0, a), (z1, b)) in enumerate(zip(segs, segs[1:])):
        m = white if i % 2 else red
        for q in range(4):
            with k.at(deg=90 * q):
                k.beam(m, (a, a, z0), (b, b, z1), 0.42, 0.42)
                for j in range(4):
                    za, zb = lerp(z0, z1, j / 4), lerp(z0, z1, (j + 1) / 4)
                    ra, rb = lerp(a, b, j / 4), lerp(a, b, (j + 1) / 4)
                    k.beam(m, (-ra, -ra, za), (rb, -rb, zb), 0.22, 0.22)
                    k.beam(m, (ra, -ra, za), (-rb, -rb, zb), 0.22, 0.22)
                    k.beam(m, (-ra, -ra, za), (ra, -ra, za), 0.24, 0.24)
        k.lathe(con2, [(a + 1.2, z0 - 0.2), (a + 1.2, z0 + 0.25)], 16, smooth=False)
        k.cyl(steel, 0.7, z0, z1, n=8)
    for i, (z0, z1, r) in enumerate(((183, 194, 1.0), (194, 205, 0.85), (205, 216, 0.6), (216, 227, 0.4), (227, 237, 0.2))):
        k.cyl(red if i % 2 == 0 else white, r, z0, z1, n=8)
    k.lathe(glow((1.0, 0.2, 0.12)), [(0.4, 236.6), (0.4, 237.6)], 6)
    return k.done()


# ================================================================ Mumbai: the Gateway of India (1924; 26 m)
def gateway():
    k = K('gateway')
    st, st2, st3 = M((0.57, 0.51, 0.41)), M((0.45, 0.4, 0.32)), M((0.63, 0.58, 0.48))
    dark, jali = M((0.2, 0.17, 0.14)), M((0.36, 0.3, 0.22))
    k.box(st2, 47, 23.5, 5.0, 0, 0, -4.4)
    k.box(st2, 45.4, 21.8, 0.6, 0, 0, 0.6)
    Z = 1.2
    # the middle: a hall under a flat roof, open right through by its great arch
    for s in (-1, 1):
        k.box(st, 5.2, 20.0, 19.5, s * 7.5, 0, Z)
        k.box(st, 11.2, 13.4, 16.0, s * 15.8, 0, Z)                  # the wings
        for f in (0, 180):
            with k.at(deg=f):
                with k.at(x=s * 15.8, y=-6.7):
                    k.niche(st, dark, 11.2, 13.6, 5.4, 10.0, 6.6, 3.2, 0, 0, Z, out=0.7)
                    k.box(st3, 12.0, 1.2, 0.5, 0, -0.9, Z + 13.6, bottom=True)
                    k.box(jali, 5.4, 0.3, 2.6, 0, 1.6, Z + 7.0, bottom=True)
                    for i in range(9):
                        k.panel(jali, 0.7, 1.4, 0.9, (i - 4) * 1.18, -0.75, Z + 14.4)
        with k.at(s * 21.4, 0, 0, 90 * s):                              # the side ends
            for x in (-3.6, 3.6):
                k.panel(jali, 3.0, 8.0, 5.2, x, -0.05, Z + 2)
                k.panel(dark, 2.2, 6.6, 4.4, x, -0.1, Z + 2.3)
    for f in (0, 180):
        with k.at(deg=f):
            W = 15.4
            A = arch_pts(9.6, 15.4, 9.0, 8)
            face = [(-W / 2 - 2.4, 0), (-W / 2 - 2.4, 21.0), (W / 2 + 2.4, 21.0), (W / 2 + 2.4, 0)] + A[::-1]
            k.face(st, [(x, -10.6, Z + z) for x, z in face], (0, -1, 0))
            for a, b in zip(A, A[1:]):
                k.face(st2, [(a[0], -10.6, Z + a[1]), (b[0], -10.6, Z + b[1]), (b[0], 0, Z + b[1]), (a[0], 0, Z + a[1])], (-(a[0] + b[0]), 0, 9.0 - (a[1] + b[1]) / 2))
            for q, t in ((1.12, 0.25), (1.24, 0.16)):                  # mouldings about the arch
                B = arch_pts(9.6 * q, 15.4 * (1 + (q - 1) * 0.55), 9.0, 8)
                for a, b in zip(B, B[1:]):
                    k.beam(st3, (a[0], -10.7, Z + a[1]), (b[0], -10.7, Z + b[1]), t * 1.6, t * 1.6)
            for s in (-1, 1):                                       # jali screens stacked either side of it
                for z, h in ((2.0, 4.6), (7.6, 4.0), (12.6, 3.4)):
                    k.panel(st2, 2.0, h, h - 1.0, s * 8.0, -10.66, Z + z)
                    k.panel(dark, 1.3, h - 0.8, h - 1.5, s * 8.0, -10.72, Z + z + 0.25)
                k.lathe(st3, [(1.5, -1), (1.5, 1.4), (1.15, 1.8), (1.15, 20.6), (1.5, 21.2)], 8, s * 10.1, -10.1, smooth=False)
            for z, h, d in ((0.0, 1.2, 0.5), (17.4, 0.5, 0.5), (20.4, 1.0, 1.1)):
                if z < 5:
                    for s in (-1, 1):
                        k.box(st3, 5.2, d * 2, h, s * 7.6, -10.6, Z + z)
                else:
                    k.box(st3, W + 5, d * 2, h, 0, -10.6, Z + z, bottom=True)
            for i in range(15):                                      # brackets under the cornice, merlons over it
                k.box(st2, 0.45, 0.8, 1.0, (i - 7) * 1.28, -11.0, Z + 19.3, bottom=True)
                k.panel(st3, 0.9, 1.3, 0.7, (i - 7) * 1.28, -10.8, Z + 21.4)
    k.box(st2, 19.6, 21.0, 0.8, 0, 0, Z + 20.6, bottom=True)
    k.box(st, 17.0, 18.0, 1.6, 0, 0, Z + 21.2)
    k.box(st2, 9.8, 19.6, 4.0, 0, 0, Z + 16.2, bottom=True)
    k.lathe(st2, cap(6.6, 2.6, Z + 22.6), 20)
    for s in (-1, 1):
        k.lathe(st2, cap(4.4, 1.8, Z + 16.0), 16, s * 15.8, 0)
        for y in (-1, 1):                                            # the four turrets at the corners of the middle
            x, yy = s * 8.6, y * 8.6
            k.lathe(st, [(1.75, Z + 20), (1.75, Z + 22.4), (2.1, Z + 22.7), (2.1, Z + 23.0)], 8, x, yy, smooth=False)
            for i in range(8):
                a = TAU * i / 8 + 0.39
                k.cyl(st3, 0.16, Z + 23.0, Z + 25.0, x + 1.45 * math.cos(a), yy + 1.45 * math.sin(a), 5)
            k.lathe(dark, [(1.1, Z + 23.0), (1.1, Z + 25.0)], 8, x, yy)
            k.lathe(st3, [(2.2, Z + 25.0), (2.2, Z + 25.3), (1.6, Z + 25.5)], 8, x, yy, smooth=False)
            k.lathe(st, onion(1.55, 1.9, Z + 25.5, 1.05), 12, x, yy)
            k.cyl(st3, 0.12, Z + 27.2, Z + 28.4, x, yy, 5, 0.02)
    return k.done()


# ================================================================ New Delhi: India Gate (1931; 42 m)
def india_gate():
    k = K('indiagate')
    st, st2, red = M((0.58, 0.51, 0.41)), M((0.46, 0.4, 0.32)), M((0.42, 0.29, 0.24))
    dark = M((0.24, 0.2, 0.16))
    k.box(red, 31, 21, 4.6, 0, 0, -4)
    Z = 0.6
    W, D = 27.8, 17.9
    # two great piers, each pierced crossways by a lesser arch, and the vault of 9.1 m between them
    for s in (-1, 1):
        for y in (-1, 1):
            k.box(st, 9.35, 5.7, 31, s * 9.225, y * 6.1, Z)
        A = arch_pts(6.5, 14.6, 11.4, 6)
        for a, b in zip(A, A[1:]):
            k.face(st2, [(s * 4.55, a[0], Z + a[1]), (s * 4.55, b[0], Z + b[1]), (s * 13.9, b[0], Z + b[1]), (s * 13.9, a[0], Z + a[1])], (0, -(a[0] + b[0]), 11 - (a[1] + b[1]) / 2 - 3))
        for x, o in ((13.9, s), (4.55, -s)):
            k.face(st, [(s * x, yy, Z + z) for yy, z in [(-3.25, 0), (-3.25, 31), (3.25, 31), (3.25, 0)] + A[::-1]], (o, 0, 0))
    A = arch_pts(9.1, 22.9, 18.35, 9)
    for a, b in zip(A, A[1:]):
        if a[1] > 11 or b[1] > 11:
            k.face(st2, [(a[0], -8.95, Z + max(a[1], 15)), (b[0], -8.95, Z + max(b[1], 15)), (b[0], 8.95, Z + max(b[1], 15)), (a[0], 8.95, Z + max(a[1], 15))], (-(a[0] + b[0]), 0, -6))
    for f in (0, 180):
        with k.at(deg=f):
            k.face(st, [(x, -8.95, Z + z) for x, z in [(-4.56, 15), (-4.56, 31), (4.56, 31), (4.56, 15)] + [q for q in A[::-1] if q[1] >= 15]], (0, -1, 0))
            B = arch_pts(10.6, 23.9, 18.35, 9)
            for a, b in zip(B[1:-1], B[2:-1]):                       # the arch's moulded ring
                k.beam(st2, (a[0], -9.05, Z + a[1]), (b[0], -9.05, Z + b[1]), 0.5, 0.9)
            for s in (-1, 1):                                       # the sunk panels, the names cut in them
                k.panel(st2, 5.6, 11.5, None, s * 9.2, -9.0, Z + 4.2)
                k.panel(st, 5.0, 10.9, None, s * 9.2, -9.03, Z + 4.5)
                for i in range(9):
                    k.panel(st2, 4.2, 0.35, None, s * 9.2, -9.06, Z + 5.3 + i * 1.1)
                k.face(st2, [(s * 9.2 + x, -9.05, Z + 23.6 + z) for x, z in circle(1.7, 16)], (0, -1, 0))
                k.face(st, [(s * 9.2 + x, -9.1, Z + 23.6 + z) for x, z in circle(1.2, 16)], (0, -1, 0))
                k.box(st, 9.8, 0.6, 3.2, s * 9.225, -8.9, Z)
                k.box(st2, 9.7, 0.5, 0.6, s * 9.225, -8.95, Z + 17.6, bottom=True)
            # INDIA over the arch, with the years either side
            with k.at(0, -9.55, Z + 33.0):
                x = -5.6
                for ch in 'INDIA':
                    for a, b in {'I': [((0, 0), (0, 2))], 'N': [((0, 0), (0, 2)), ((0, 2), (1.3, 0)), ((1.3, 0), (1.3, 2))],
                                 'D': [((0, 0), (0, 2)), ((0, 2), (0.9, 1.7)), ((0.9, 1.7), (1.3, 1)), ((1.3, 1), (0.9, 0.3)), ((0.9, 0.3), (0, 0))],
                                 'A': [((0, 0), (0.7, 2)), ((0.7, 2), (1.4, 0)), ((0.3, 0.7), (1.1, 0.7))]}[ch]:
                        k.beam(dark, (x + a[0], 0, a[1]), (x + b[0], 0, b[1]), 0.2, 0.32)
                    x += 1.6 if ch == 'I' else 2.8
    # the cornice, the attic, and the steps up to the shallow bowl for the flame
    k.box(st2, W + 0.6, D + 0.6, 0.8, 0, 0, Z + 25.8, bottom=True)
    k.box(st, W, D, 5.6, 0, 0, Z + 31 - 0.1)
    k.box(st2, W + 0.8, D + 0.8, 0.7, 0, 0, Z + 31, bottom=True)
    k.box(st2, W + 1.6, D + 1.6, 0.6, 0, 0, Z + 36.2, bottom=True)
    k.box(st, W + 2.2, D + 1.9, 0.9, 0, 0, Z + 36.8, bottom=True)
    k.box(st, 23.1, 15.0, 1.4, 0, 0, Z + 37.7)
    k.box(st2, 18.3, 12.0, 1.3, 0, 0, Z + 39.1)
    k.lathe(st, [(4.6, Z + 40.3), (4.2, Z + 40.7), (5.2, Z + 41.6), (4.9, Z + 41.6), (0.02, Z + 41.0)], 24)
    return k.done()


# ================================================================ Casablanca: the Hassan II Mosque (1993; 200 m)
def hassan():
    k = K('hassan')
    st, st2, st3 = M((0.68, 0.65, 0.57)), M((0.56, 0.52, 0.45)), M((0.44, 0.41, 0.36))
    green, green2, zel, dark, gold = M((0.16, 0.42, 0.33)), M((0.1, 0.3, 0.24)), M((0.25, 0.5, 0.45)), M((0.17, 0.19, 0.21)), M((0.82, 0.62, 0.2))

    def tiled(w, d, z, h, w1, d1):
        """A green glazed roof with its ribs, hipped to a flat."""
        k.loft(green, [(rect(w, d), z), (rect(w1, d1), z + h)])
        for deg, a, a1, e, e1 in ((0, w, w1, d, d1), (180, w, w1, d, d1), (90, d, d1, w, w1), (270, d, d1, w, w1)):
            with k.at(deg=deg):
                n = int(a / 4)
                for i in range(n + 1):
                    u = i / n - 0.5
                    k.beam(green2, (u * a, -e / 2, z + 0.1), (u * a1, -e1 / 2, z + h + 0.1), 0.5, 0.4)

    def side(a, e, z, h, n, w, tall, m=st2):
        """A wall's row of horseshoe-headed bays."""
        for i in range(n):
            x = (i - (n - 1) / 2) * a / n
            k.panel(m, w * 1.35, tall * 1.12, tall * 0.78, x, -e / 2 - 0.08, z)
            k.panel(zel, w * 1.12, tall * 1.04, tall * 0.74, x, -e / 2 - 0.14, z)
            k.panel(dark, w * 0.86, tall * 0.94, tall * 0.7, x, -e / 2 - 0.2, z)
    faces = lambda w, d: ((0, w, d), (180, w, d), (90, d, w), (270, d, w))
    # the platform on the sea, then the hall in steps
    k.box(st3, 206, 108, 9, 0, 0, -8)
    k.box(st, 200, 96, 22, 0, 0, 1)
    k.box(st2, 201.4, 97.4, 1.6, 0, 0, 19.6, bottom=True)
    k.box(st, 183, 82.6, 14, 0, 0, 23)
    k.box(st2, 184.4, 84, 1.4, 0, 0, 34.8, bottom=True)
    tiled(186, 85.6, 37, 3.6, 170, 69.6)
    k.box(st, 169.4, 69, 8, 0, 0, 39.5)
    tiled(172.6, 72, 47.5, 6.5, 120, 40)
    k.box(st, 77.4, 40, 8, 3, 0, 48)
    tiled(81, 44, 55.6, 6.4, 50, 14)
    for deg, a, e in faces(200, 96):
        with k.at(deg=deg):
            side(a * 0.94, e, 2.2, 17, int(a / 14), 6.0, 13.5)
            for i in range(int(a / 5)):                             # merlons
                k.box(st, 2.2, 0.8, 1.6, (i - (int(a / 5) - 1) / 2) * 5, -e / 2 + 0.5, 23)
    for deg, a, e in faces(183, 82.6):
        with k.at(deg=deg):
            side(a * 0.95, e, 25.4, 8, int(a / 8), 3.4, 7.6)
    for deg, a, e in faces(169.4, 69):
        with k.at(deg=deg):
            side(a * 0.95, e, 41.4, 5, int(a / 8), 2.8, 5.0)
    for s in (-1, 1):                                              # the titanium gates in the short ends
        with k.at(deg=90 * s):
            for x, w, h in ((0, 13, 20), (-19, 9, 16), (19, 9, 16)):
                k.niche(st, dark, w + 6, h + 5, w, h, h * 0.66, 3.0, x, -100, 1, out=2.4)
                k.box(green, w + 7.4, 3.6, 1.2, x, -101.4, h + 6, bottom=True)
                k.panel(gold, w * 0.7, h * 0.62, h * 0.4, x, -99.5, 1)
    # the minaret, set cornerwise in the middle of the south side
    with k.at(-1.0, -63.2, 0, 45):
        k.box(st3, 34, 34, 9, 0, 0, -8)
        w0, w1, H = 25.0, 24.2, 160.0
        k.loft(st, [(rect(w0, w0), 0), (rect(w1, w1), H)], top=True)
        for q in range(4):
            with k.at(deg=90 * q):
                f = lambda z: -lerp(w0, w1, z / H) / 2
                k.niche(st, dark, 17, 24, 8.6, 18, 11.5, 1.6, 0, f(0), 0, out=1.2)
                k.panel(zel, 13, 3.4, None, 0, f(0) - 1.26, 19.4)
                for s in (-1, 1):                                    # the corner strips
                    k.box(st2, 1.6, 0.5, 158, s * 11.4, f(80) - 0.1, 0)
                for z, h in ((30, 34), (70, 30)):                     # tall fields of blind arches
                    for i in (-1, 0, 1):
                        k.panel(st2, 5.8, h, h - 5, i * 6.5, f(z) - 0.12, z)
                        k.panel(st, 4.6, h - 1.4, h - 5.6, i * 6.5, f(z) - 0.2, z + 0.2)
                        k.panel(dark, 1.8, 6.5, 5, i * 6.5, f(z) - 0.28, z + 4)
                        k.panel(dark, 1.8, 6.5, 5, i * 6.5, f(z) - 0.28, z + 15)
                # the great net of interlaced arches in green, and the tiled frieze under the gallery
                k.panel(green, 20.6, 43, None, 0, f(104) - 0.12, 104)
                for i in range(6):
                    for j in range(7):
                        x = (i - 2.5) * 3.4 + (1.7 if j % 2 else 0)
                        if abs(x) < 10:
                            for s in (-1, 1):
                                k.beam(st, (x, f(104) - 0.25, 104.5 + j * 6), (x + s * 1.7, f(104) - 0.25, 104.5 + j * 6 + 6), 0.5, 0.75)
                k.panel(zel, 20.6, 6, None, 0, f(150) - 0.15, 150.4)
                for i in range(9):
                    k.panel(st, 1.3, 4.6, 3.4, (i - 4) * 2.25, f(150) - 0.22, 151.0)
                for i in range(8):
                    k.box(st, 1.7, 0.9, 2.4, (i - 3.5) * 3.2, -12.6, H + 1.0)
        k.box(st2, 26.4, 26.4, 1.2, 0, 0, H - 0.2, bottom=True)
        k.box(st, 14, 14, 24, 0, 0, H)                              # the lantern
        for q in range(4):
            with k.at(deg=90 * q):
                k.panel(green, 11.4, 12, None, 0, -7.08, H + 9.5)
                for i in (-1, 0, 1):
                    k.panel(st2, 3.0, 8.5, 6.2, i * 3.9, -7.1, H + 0.8)
                    k.panel(dark, 1.7, 7, 5.4, i * 3.9, -7.16, H + 0.9)
                    for s in (-1, 1):
                        for j in range(3):
                            k.beam(st, (i * 3.8, -7.2, H + 9.6 + j * 4), (i * 3.8 + s * 1.9, -7.2, H + 13.6 + j * 4), 0.35, 0.5)
                for i in range(5):
                    k.box(st, 1.4, 0.7, 1.8, (i - 2) * 3.0, -6.8, H + 24.8)
        k.box(st2, 15, 15, 0.9, 0, 0, H + 23.9, bottom=True)
        k.loft(green, [(rect(11, 11), H + 24.8), (rect(1.4, 1.4), H + 31)])
        k.lathe(gold, [(0.6, H + 31), (1.6, H + 32.2), (1.6, H + 33), (0.5, H + 34.2), (1.15, H + 35.2), (0.35, H + 36.4), (0.75, H + 37.2), (0.2, H + 38), (0.05, H + 40)], 12)
        k.lathe(glow((0.5, 1.0, 0.7)), [(0.5, H + 40), (0.5, H + 40.8)], 6)
    # the arcade round its forecourt, pavilions at the turns, and the round school at its east end, on the map's outlines
    def arcade(poly, z, h, step, band=st2):
        p = ccw(poly)
        k.prism(st, p, -4, z + h)
        for a, b in zip(p, p[1:] + p[:1]):
            L = math.dist(a, b)
            with k.at(*a, 0, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
                k.box(band, L + 0.5, 0.5, 0.9, L / 2, -0.1, z + h - 1.6, bottom=True)
                k.box(green, L + 0.9, 0.9, 0.5, L / 2, -0.15, z + h - 0.1, bottom=True)
                n = int(L / step)
                for q in range(n):
                    x, w = L * (q + 0.5) / n, step * 0.62
                    k.panel(zel, w + 0.9, h * 0.72, h * 0.72 - w * 0.62, x, -0.06, z)
                    k.panel(dark, w, h * 0.66, h * 0.66 - w * 0.55, x, -0.12, z)
    arcade([(-62.4, -55.0), (-54.0, -55.1), (-54.1, -79.4), (-52.2, -86.2), (-48.0, -90.5), (-7.9, -112.1), (-1.8, -113.7), (4.5, -111.4), (44.5, -88.1), (48.4, -76.5), (49.1, -55.0),
            (58.1, -55.0), (58.5, -80.3), (49.0, -96.8), (9.0, -120.5), (-1.9, -125), (-12.8, -122.3), (-54.3, -102.2), (-62.5, -79.9)], 0, 13.5, 6.0)
    for q in ([(9.0, -120.5), (10.2, -122.5), (-1.9, -129.2), (-13.2, -123.8), (-7.0, -110.5), (-1.8, -113.7), (3.9, -109.9)],
              [(-54.3, -102.2), (-54.7, -103.8), (-64.9, -99.0), (-65.0, -80.0), (-52.1, -79.3), (-52.2, -86.2), (-47.1, -88.9)],
              [(49.4, -76.4), (58.3, -76.4), (60.0, -80.2), (60.2, -92.2), (49.6, -98.3), (44.0, -87.2), (49.3, -83.9)]):
        arcade(q, 0, 17, 5.6)
    arcade([(102.9, -46.0), (103.0, 40.1), (126.3, 40.5), (134.4, 38.5), (143.1, 34.4), (150.4, 29.0), (156.3, 22.3), (160.7, 14.6), (163.2, 5.8), (166.6, 6.0), (167.2, -12.8), (162.8, -13.1),
            (159.8, -21.3), (157.0, -26.0), (152.4, -32.6), (146.3, -37.5), (139.0, -41.9), (132.7, -44.3), (124.4, -46.2)], 0, 14.5, 5.2)
    for x, y, w, d in ((111.5, -36, 15, 15), (112.6, -2.9, 18.4, 18.5)):
        k.box(st, w, d, 5.6, x, y, 14.5)
        k.box(green, w + 1.4, d + 1.4, 2.2, x, y, 20.1, taper=0.72, bottom=True)
    k.lathe(st, [(8.6, 14.5), (8.6, 18.6)], 12, 127.8, -3.6, smooth=False)
    k.lathe(green, [(9.2, 18.6), (6.0, 20.8), (0.1, 22.4)], 12, 127.8, -3.6, smooth=False)
    return k.done()


# ================================================================ Petra: the Treasury (1st century; 39 m)
def petra():
    """Al-Khazneh, cut into its cliff: the porch of six columns, the broken pediment and the round tholos over it."""
    k = K('petra')
    rock, rock2, rock3 = M((0.52, 0.4, 0.33)), M((0.46, 0.34, 0.28)), M((0.57, 0.45, 0.37))
    cut, cut2, dark = M((0.63, 0.49, 0.4)), M((0.51, 0.38, 0.31)), M((0.2, 0.12, 0.1))
    R = random.Random(11)
    # the cliff: a mass of weathered sandstone in soft bands, running back into the hill on the left and falling away on
    # the right; a clean bay cut in the front of it, its floor FL above the slope's own middle
    W, B, FL, LOW, BROW = 13.0, 5.0, 3.4, -16.0, 44.0                # half the bay's width; how deep it is cut; ...
    xs = [-74, -70, -63, -56, -50, -44, -38, -33, -28, -23, -18, -W, -7, 0, 7, W, 18, 23, 28, 33, 38, 43, 47, 50]
    tops = [(-74, 16), (-63, 30), (-50, 40), (-38, 44), (-28, 52), (-13, 54), (0, 55), (13, 53), (23, 50), (33, 38), (43, 24), (50, -6)]
    lev = [LOW, -8, -2, 4, 10, 16, 21, 27, 33, 38.5, BROW]
    cols = []
    for i, x in enumerate(xs):
        bay = abs(x) <= W
        h = prof(tops, x) + (R.uniform(-1, 1) if bay else (-2.4, 2.8, 1.6, -1.8, 0.6, 3.2, -0.6)[i % 7])
        y0 = -1.0 if bay else (1.6, -2.4, -0.8, 2.6, 0.2, -2.8, -1.4)[i % 7] + max(0, abs(x) - 26) * (0.16 if x < 0 else 0.5)
        side = max(0, abs(x) - 40) * 0.12
        q = []
        for z in lev:
            zz = z if bay else lerp(LOW, h - 5, (z - LOW) / (BROW - LOW))
            q.append((x, y0 + max(0, zz) * 0.05 + (0 if bay else R.uniform(-0.7, 0.7)), zz))
        y1 = q[-1][1]
        q += [(x * 0.99, y1 + 0.8, h - 2.4), (x * 0.98, y1 + 3.6, h), (x * 0.96, y1 + 13, h + 2.5), (x * 0.95, y1 + 26 - side, h - 1), (x * 0.94, y1 + 38 - side * 2, h - 13), (x * 0.94, y1 + 46 - side * 3, LOW)]
        cols.append(q)
    tones = (rock2, rock2, rock, rock, rock3, rock, rock, rock2, rock, rock3, rock3, rock3, rock, rock, rock, rock2)
    for c, d in zip(cols, cols[1:]):
        inside = abs(c[0][0]) <= W and abs(d[0][0]) <= W
        for j in range(len(c) - 1):
            if inside and j < len(lev) - 1:
                continue
            out = (0, -1, 0.2) if j < len(lev) + 1 else (0, 0, 1) if j < len(lev) + 3 else (0, 1, 0.3)
            k.face(tones[j], [c[j], d[j], d[j + 1], c[j + 1]], out)
    for q, s in ((cols[0], -1), (cols[-1], 1)):
        k.face(rock2, q, (s, 0, 0))
    for q in cols:                                                  # the bay's sides, and the brow over it
        if abs(q[0][0]) == W:
            for j in range(len(lev) - 1):
                a, b = q[j], q[j + 1]
                k.face(cut2, [a, (a[0], B, a[2]), (b[0], B, b[2]), b], (-a[0], 0, 0))
    m = len(lev) - 1
    for c, d in zip(cols, cols[1:]):
        if abs(c[0][0]) <= W and abs(d[0][0]) <= W:
            k.face(cut2, [c[m], d[m], (d[m][0], B, BROW), (c[m][0], B, BROW)], (0, 0, -1))
    # the smooth back of the bay; a broad flight cut in the rock down to the valley's path
    k.face(cut, [(-W, B, -4), (W, B, -4), (W, B, BROW), (-W, B, BROW)], (0, -1, 0))
    k.box(cut2, 2 * W, 6.2, 8.0, 0, 2.3, FL - 7.4)
    for i in range(28):
        z = FL + 0.6 - 0.43 * (i + 1)
        k.box(rock3 if i % 2 else rock, 30, 1.6, 1.4, 1, -1.5 - 0.8 * i, z - 1.4)
    for x in (-15, 17):                                              # its rough shoulders
        for i in range(6):
            k.box(rock2, 3.4, 4.2, 9, x + R.uniform(-0.5, 0.5), -2.6 - 3.9 * i, FL - 0.4 - 1.95 * i - 8.0, R.uniform(-8, 8), 0.86)

    with k.at(z=FL):
        def column(x, y, z, h, r, m=cut):
            k.lathe(m, [(r * 1.4, z), (r * 1.4, z + 0.35), (r * 1.05, z + 0.6), (r, z + 0.8), (r * 0.88, z + h - 1.7)], 12, x, y, top=False)
            k.lathe(cut2, [(r * 0.9, z + h - 1.7), (r * 1.25, z + h - 1.1), (r * 1.15, z + h - 1.0), (r * 1.5, z + h - 0.3)], 10, x, y)
            k.box(m, r * 3, r * 3, 0.3, x, y, z + h - 0.3, bottom=True)
        # below: six columns, the porch behind the middle four, the door in its shade
        C = [-11.2, -6.6, -2.7, 2.7, 6.6, 11.2]
        for i, x in enumerate(C):
            column(x, 0.6 if 0 < i < 5 else 1.6, 0.6, 12.6, 0.82)
        k.box(cut, 5.2, 3.6, 12.6, -10.9, 3.4, 0.6)
        k.box(cut, 5.2, 3.6, 12.6, 10.9, 3.4, 0.6)
        k.face(cut2, [(-8.3, 4.6, 0.6), (8.3, 4.6, 0.6), (8.3, 4.6, 13.2), (-8.3, 4.6, 13.2)], (0, -1, 0))
        k.panel(cut, 4.6, 9.6, None, 0, 4.5, 0.6)
        k.panel(dark, 3.2, 8.2, None, 0, 4.4, 0.6)
        for s in (-1, 1):
            k.panel(dark, 1.7, 5.4, None, s * 6.0, 4.5, 0.6)
            k.lathe(cut2, [(0.7, 3.4), (0.55, 5.0), (0.85, 6.6), (0.4, 7.6), (0.5, 8.3), (0.1, 8.9)], 8, s * 10.9, 1.6)      # worn riders between the outer columns
        k.box(cut, 25.2, 3.6, 1.0, 0, 2.0, 13.2, bottom=True)
        k.box(cut2, 24.8, 3.4, 1.5, 0, 2.1, 14.2)
        for i in range(12):
            k.box(cut, 0.7, 0.3, 0.9, (i - 5.5) * 2.0, 0.35, 14.5, bottom=True)
        k.box(cut, 25.8, 4.2, 0.7, 0, 1.9, 15.7, bottom=True)
        with k.at(0, 1.2, 16.4):                                        # the low pediment
            k.face(cut2, [(-8.4, 0, 0), (8.4, 0, 0), (0, 0, 2.9)], (0, -1, 0))
            for s in (-1, 1):
                k.beam(cut, (s * 8.9, -0.4, 0.2), (0, -0.4, 3.2), 1.6, 0.6)
            k.lathe(cut, [(0.5, 2.9), (0.8, 3.5), (0.2, 4.6)], 8)
        k.box(cut2, 25.0, 3.4, 3.4, 0, 3.0, 16.4)
        k.box(cut, 25.6, 3.8, 0.6, 0, 2.9, 19.6, bottom=True)
        # above: the tholos between two halves of a broken pediment
        U = 20.2
        for s in (-1, 1):
            for x in (6.3, 11.3):
                column(s * x, 2.2, U, 9.6, 0.62)
            k.box(cut2, 6.4, 2.6, 9.6, s * 8.8, 4.4, U)
            k.lathe(cut, [(0.8, U + 1), (0.6, U + 2.6), (0.95, U + 4.4), (0.5, U + 5.6), (0.55, U + 6.4), (0.1, U + 7.0)], 8, s * 8.8, 2.8)
            k.box(cut, 7.4, 3.8, 1.7, s * 8.8, 3.0, U + 9.6, bottom=True)
            k.box(cut2, 7.8, 4.2, 0.5, s * 8.8, 2.9, U + 11.3, bottom=True)
            for y in (0.9,):
                k.face(cut2, [(s * 12.6, y + 0.3, U + 11.8), (s * 5.0, y + 0.3, U + 11.8), (s * 5.0, y + 0.3, U + 15.0)], (0, -1, 0))
                k.beam(cut, (s * 12.9, 2.6, U + 12.0), (s * 4.9, 2.6, U + 15.3), 4.0, 0.6)
            k.face(cut2, [(s * 5.0, 1.2, U + 11.8), (s * 5.0, B, U + 11.8), (s * 5.0, B, U + 15.0), (s * 5.0, 1.2, U + 15.0)], (-s, 0, 0))
            k.lathe(cut, [(0.7, U + 15.2), (0.4, U + 16.0), (0.7, U + 16.6), (0.1, U + 17.2)], 8, s * 10.6, 2.6)
        k.lathe(cut2, [(2.7, U), (2.7, U + 9.6)], 16, 0, 3.0, top=False)
        for i in range(6):
            a = math.pi * (1 + (i + 0.5) / 6)
            column(3.2 * math.cos(a), 3.0 + 3.2 * math.sin(a), U, 9.6, 0.42)
        k.lathe(cut, [(3.9, U + 9.6), (3.9, U + 11.2), (4.3, U + 11.4), (4.3, U + 11.9)], 20, 0, 3.0, smooth=False)
        k.lathe(cut, [(4.2, U + 11.9), (3.0, U + 13.6), (1.6, U + 15.2), (0.8, U + 16.2)], 20, 0, 3.0)
        k.lathe(cut2, [(1.1, U + 16.2), (0.7, U + 16.7), (1.25, U + 17.6), (1.2, U + 18.6), (0.5, U + 19.3), (0.1, U + 20.0)], 12, 0, 3.0)   # the urn
        k.lathe(cut, [(0.7, U + 1.2), (0.55, U + 3.2), (0.8, U + 4.8), (0.35, U + 5.9), (0.45, U + 6.7), (0.1, U + 7.4)], 8, 0, -0.1)
    return k.done()


# ================================================================ the Great Wall at Badaling (about 1505)
def great_wall():
    """2.9 km of it along its surveyed line, drawn on level ground: the game lifts it over the hills (landmarks.js:
    drape, path). Battlements to the north, a low wall to the south, a paved walk between, thirteen watchtowers."""
    k = K('greatwall')
    src = open(os.path.join(HERE, '..', 'src', 'data', 'greatWall.js'), encoding='utf8').read()
    data = json.loads(src[src.index('{'):src.rindex('}') + 1])
    st, st2, st3 = M((0.52, 0.49, 0.43)), M((0.43, 0.4, 0.35)), M((0.58, 0.55, 0.49))
    pave, pave2, dark = M((0.5, 0.48, 0.44)), M((0.42, 0.4, 0.37)), M((0.16, 0.14, 0.12))
    H = 6.0
    P = [Vector(p) for p in data['path']]
    N = []
    for i in range(len(P)):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        N.append(Vector((-d.y, d.x)))
    in_tower = lambda p: any((p - Vector(t[:2])).length < t[2] / 2 - 0.4 for t in data['towers'])
    at = lambda i, off, z: (P[i].x + N[i].x * off, P[i].y + N[i].y * off, z)
    # (the line runs from the south end north and round to the west: its right is the side the enemy came from)
    for i in range(len(P) - 1):
        j = i + 1
        for s in (-1, 1):
            out = (N[i].x * s, N[i].y * s, 0)
            q = lambda a, za, b, zb: [at(i, s * a, za), at(j, s * a, za), at(j, s * b, zb), at(i, s * b, zb)]
            k.face(st2, q(3.7, -9, 3.45, 0.9), out)                    # a battered foot of great blocks, brick over it
            k.face(st, q(3.4, 0.9, 2.95, H - 0.35), out)
            k.face(st3, q(3.12, H - 0.35, 3.12, H), out)               # the string course at the walk
        if in_tower((P[i] + P[j]) / 2):
            continue
        k.face(pave if i % 2 else pave2, [at(i, -2.95, H), at(j, -2.95, H), at(j, 2.95, H), at(i, 2.95, H)], (0, 0, 1))
        a, b = P[i], P[j]
        length = (b - a).length
        ang = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
        for s, top in ((1, 1.0), (-1, 0.8)):                           # the inner parapet, waist high; the outer, toothed
            q = lambda o, z: [at(i, s * o, z), at(j, s * o, z)]
            up = Vector((*N[i], 0)) * s
            for (o0, z0), (o1, z1), way in (((2.98, H), (2.98, H + top), up), ((2.98, H + top), (2.5, H + top), (0, 0, 1)), ((2.5, H + top), (2.5, H), -up)):
                k.face(st3 if way == (0, 0, 1) else st, q(o0, z0) + q(o1, z1)[::-1], tuple(way))
        with k.at((a.x + b.x) / 2, (a.y + b.y) / 2, H, ang):
            for t in (-0.25, 0.25):
                k.box(st, length * 0.27, 0.48, 1.45, t * length, -2.74, 0.4)
                k.panel(dark, 0.42, 0.45, None, t * length, -3.02, 1.05)
    for x, y, L, W, deg in data['towers']:
        # a watchtower astride it: the walk goes in at one arch and out at the other
        L, W = max(L, 9.0), max(W, 8.4)
        with k.at(x, y, 0, deg):
            k.loft(st2, [(rect(L + 1.4, W + 1.4), -9), (rect(L + 0.9, W + 0.9), 1.2)], top=False)
            k.loft(st, [(rect(L + 0.8, W + 0.8), 1.2), (rect(L, W), H)])
            k.box(st3, L + 0.5, W + 0.5, 0.4, 0, 0, H - 0.4, bottom=True)
            h = 5.0
            for s in (-1, 1):
                k.box(st, L, 0.9, h, 0, s * (W / 2 - 0.45), H)            # the side walls, three windows each
                with k.at(0, 0, 0, 0 if s < 0 else 180):
                    for i in (-1, 0, 1):
                        k.panel(st3, 1.5, 2.3, 1.55, i * L * 0.3, -W / 2 - 0.05, H + 1.2)
                        k.panel(dark, 1.05, 1.9, 1.3, i * L * 0.3, -W / 2 - 0.1, H + 1.35)
                with k.at(0, 0, 0, 90 * s):                            # the end walls, open by a wide arch
                    A = arch_pts(3.4, 3.4, 1.9, 5)
                    for o in (-1, 1):
                        k.face(st, [(px, -L / 2 + (0 if o < 0 else 0.9), H + z) for px, z in [(-W / 2 + 0.02, 0), (-W / 2 + 0.02, h), (W / 2 - 0.02, h), (W / 2 - 0.02, 0)] + A[::-1]], (0, o, 0))
                    for a, b in zip(A, A[1:]):
                        k.face(st2, [(a[0], -L / 2, H + a[1]), (b[0], -L / 2, H + b[1]), (b[0], -L / 2 + 0.9, H + b[1]), (a[0], -L / 2 + 0.9, H + a[1])], (-(a[0] + b[0]), 0, 1.9 - (a[1] + b[1]) / 2 - 0.4))
                    for i in (-1, 1):
                        k.panel(dark, 0.8, 1.5, 1.05, i * (W / 2 - 1.25), -L / 2 - 0.05, H + 1.6)
            k.box(pave2, L, W, 0.4, 0, 0, H + h, bottom=True)
            k.box(st3, L + 0.5, W + 0.5, 0.35, 0, 0, H + h + 0.1, bottom=True)
            for q in range(4):                                         # the battlements on its roof
                a, e = (L, W) if q % 2 == 0 else (W, L)
                with k.at(0, 0, H + h + 0.4, 90 * q):
                    k.box(st, a, 0.5, 0.7, 0, -e / 2 + 0.25, 0)
                    n = 4
                    for i in range(n):
                        k.box(st, a / n * 0.6, 0.5, 0.9, (i - (n - 1) / 2) * a / n, -e / 2 + 0.25, 0.7)
    return k.done()


# ---------------------------------------------------------------- the lot
LANDMARKS = [khufu, khafre, menkaure, giza_tombs, sphinx, taj, opera, harbour, burj_al_arab, marina_bay_sands, merlion, skytree, taipei101, oriental_pearl, hagia_sophia, blue_mosque, heaven, forbidden_city, torii, dome_rock, wat_arun, angkor, osaka_castle, n_seoul, gateway, india_gate, hassan, petra, great_wall]


def export():
    path = os.path.join(OUT, 'landmarks_east.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_normal_quantization=8)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')


for i, b in enumerate(LANDMARKS):
    place(b(), i * 1500.0)
export()
if PREVIEW:
    if ONLY:
        for o in [o for o in bpy.data.objects if o.name.startswith('asset_') and o.name[6:] not in ONLY]:
            for c in list(o.children):
                bpy.data.objects.remove(c)
            bpy.data.objects.remove(o)
    preview(PREVIEW, view=tuple(float(v) for v in os.environ.get('VIEW', '0.55,-1.4,0.42').split(',')), dist=float(os.environ.get('DIST', 2.1)), size=900)
print('DONE')
