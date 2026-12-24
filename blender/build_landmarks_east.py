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
SAND, SAND2, SAND3 = M((0.82, 0.69, 0.47)), M((0.76, 0.62, 0.41)), M((0.68, 0.55, 0.36))
CASING = M((0.86, 0.78, 0.62))


def pyramid(k, base, h, courses, casing=0.0, seed=1, x=0, y=0, cap_flat=0.0):
    """A pyramid in stone courses, each a little step, their colours varying as the weathered stone does; `casing`:
    the share at the top that keeps its smooth facing."""
    R = random.Random(seed)
    tones = [SAND, SAND, SAND2, SAND2, SAND3]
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
            lo, hi = rect(a, a), rect(a - (a - b) * 0.35, a - (a - b) * 0.35)
            k.loft(m, [(lo, z if i else -8.0), (hi, z1), (rect(b, b), z1)], top=False)
            # blocks weathered loose on the ledges and gaps where others fell
            for _ in range(int(base / 40) + 1):
                s, u, w = R.randrange(4), R.uniform(-0.46, 0.46) * b, R.uniform(2, 5) * h / 139 + 0.6
                with k.at(deg=90 * s):
                    k.box(R.choice(tones), w, w * 0.7, (z1 - z) * R.uniform(0.3, 0.6), u, -(b / 2 + (a - b) * 0.16), z1 - 0.02)
            z = z1
        if casing:
            a = side(z)
            k.loft(CASING, [(rect(a + 2.2, a + 2.2), z), (rect(0.6, 0.6), h)], bottom=True)
        else:
            k.face(SAND, rect3(side(z), side(z), z), (0, 0, 1))


def khufu():
    k = K('khufu')
    pyramid(k, 230.3, 146.6, 48, seed=3, cap_flat=8.0)
    # the entrance on the north face, under its great gabled blocks
    with k.at(7, 115.2 - 15 * 0.79, 15, 180):
        k.box(SAND3, 12, 6, 9, 0, 1, -2)
        k.panel(M((0.16, 0.12, 0.09)), 4.5, 6.5, 3.2, 0, -2.1, -1)
        for s in (-1, 1):
            k.beam(SAND, (s * 5.2, -2.3, 3.5), (0, -2.3, 7.6), 1.4, 1.5)
    # the three queens' pyramids along its east side
    for i, y in enumerate((-34.0, -92.5, -144.0)):
        pyramid(k, 47, 30 if i else 24, 12, seed=11 + i, x=192.3, y=y, cap_flat=6 if i == 0 else 3)
    return k.done()


def khafre():
    k = K('khafre')
    pyramid(k, 215.3, 143.5, 46, casing=0.24, seed=5)
    return k.done()


def menkaure():
    k = K('menkaure')
    pyramid(k, 105, 65.5, 24, seed=7, cap_flat=3.5)
    # the breach a sultan's men cut in its north face
    with k.at(0, 40.0, 14, 180):
        k.panel(M((0.42, 0.33, 0.21)), 7, 22, None, 0, -4.2, 0)
    for i, (x, y) in enumerate(((50.0, -98.4), (4.1, -98.4), (-43.7, -97.7))):
        pyramid(k, 38 if i == 0 else 33, 28 if i == 0 else 21, 9 if i == 0 else 5, seed=21 + i, x=x, y=y, cap_flat=1 if i == 0 else 5)
    return k.done()


# The tombs in rows about the pyramids (low flat mastabas), as mapped: x, y (metres east and north of the landmark's
# point), length, width, turn. The game lays this one over the ground (`drape`).
TOMBS = '''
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
    for t in TOMBS.split():
        x, y, w, d, a = (int(v) for v in t.split(','))
        h = min(5.0, 1.6 + 0.16 * min(w, d)) * R.uniform(0.7, 1.05)
        m = R.choice((SAND, SAND2, SAND2, SAND3))
        with k.at(x, y, 0, 90 - a):
            k.loft(m, [(rect(w, d), -2.5), (rect(w - 1.0, d - 1.0), h)], top=False)
            k.face(R.choice((SAND, SAND2)), rect3(w - 1.0, d - 1.0, h), (0, 0, 1))
    for r in RUINS:
        r = ccw([tuple(p) for p in r])
        h = R.uniform(2.2, 4.0)
        k.prism(R.choice((SAND2, SAND3)), r, -2.5, h)
    return k.done()


def sphinx():
    """The Great Sphinx: 73 m long, 20 m tall, looking due east; a lion's worn, layered body and a king's head."""
    k = K('sphinx')
    body, dark, head = SAND2, SAND3, M((0.8, 0.68, 0.48))
    # the body, from the rump to the chest: rounded sections across, in the bands its rock is laid in
    secs = [(-36, 3.0, 5.5), (-34, 6.5, 9.5), (-29, 9.2, 11.6), (-20, 9.4, 11.8), (-10, 7.6, 11.4), (0, 6.6, 11.3), (9, 6.6, 11.6), (15, 7.4, 11.2), (19.5, 7.0, 9.5), (21, 5.0, 6.0)]
    shape = [(1.0, 0.0), (1.05, 0.16), (0.98, 0.18), (1.03, 0.4), (0.92, 0.43), (0.95, 0.66), (0.78, 0.7), (0.66, 0.92), (0.3, 1.0)]
    rows = []
    for x, w, h in secs:
        half = [(x, w * a, h * b if b else -4.0) for a, b in shape]
        rows.append(half + [(p[0], -p[1], p[2]) for p in half[::-1]])
    for i in range(len(shape) * 2 - 1):  # (a colour per band)
        m = dark if i % 4 == 1 or i % 4 == 2 and i > 9 else body
        k.grid(m, [[r[i], r[i + 1]] for r in rows], closed=False, both=False)
    k.face(body, rows[0], (-1, 0, 0)); k.face(body, rows[-1], (1, 0, 0))
    for s in (-1, 1):
        # hind legs folded along the flanks, and the long forepaws, toes and all
        k.loft(body, [(circle(8, 12, 0, (-24, s * 9.0), 2.6), -4), (circle(8, 12, 0, (-24, s * 9.0), 2.6), 4.5), (circle(6, 12, 0, (-24.5, s * 8.4), 1.8), 7.2)], smooth=False)
        k.box(body, 15, 3.2, 3.4 + 4, -12, s * 9.6, -4)
        k.loft(CASING, [(rect(19, 4.8, (29.5, s * 5.4)), -4), (rect(19, 4.8, (29.5, s * 5.4)), 3.0), (rect(18, 3.6, (29.2, s * 5.4)), 4.2)])
        for j in range(4):
            k.lathe(CASING, [(0.85, -3), (0.85, 2.2), (0.55, 3.0), (0.1, 3.3)], 8, 39.2, s * 5.4 + (j - 1.5) * 1.2)
    k.box(CASING, 0.8, 2.2, 3.6 + 1, 23.5, 0, -1)  # the Dream Stele between the paws
    # the neck, and the head in its royal headcloth (nemes), flaring behind the ears and falling to the shoulders
    k.loft(dark, [(circle(4.6, 12, 0, (12.4, 0), 4.0), 9.5), (circle(3.4, 12, 0, (12.4, 0), 3.0), 13.0)], smooth=True)
    nemes = [(10.6, 3.2, 3.6), (11.6, 3.5, 4.6), (13.2, 3.5, 5.0), (15.0, 3.4, 5.1), (17.0, 3.3, 4.5), (18.6, 3.1, 3.5), (19.7, 2.4, 2.4), (20.2, 1.0, 1.1)]
    ring = lambda a, b, cx: [(cx + a * math.cos(t) * (0.82 if math.cos(t) > 0 else 1.0), b * math.sin(t)) for t in (TAU * i / 16 for i in range(16))]
    for (z0, a0, b0), (z1, a1, b1) in zip(nemes, nemes[1:]):
        for j in range(2):  # (the cloth's stripes)
            f0, f1 = j / 2, (j + 1) / 2
            k.loft(head if j else dark, [(ring(lerp(a0, a1, f0), lerp(b0, b1, f0), 12.2), lerp(z0, z1, f0)), (ring(lerp(a0, a1, f1), lerp(b0, b1, f1), 12.2), lerp(z0, z1, f1))], top=z1 > 20 and j == 1)
    # the face: broad, level-browed, its nose gone
    f = [(12.6, 0.5, 1.7), (13.3, 1.5, 2.5), (14.4, 2.0, 2.9), (16.0, 2.1, 3.1), (17.3, 2.1, 3.0), (18.1, 1.8, 2.7), (18.5, 1.2, 2.3)]
    k.loft(head, [([(13.6 + a * max(-0.3, math.cos(t)) * 1.0, b * math.sin(t)) for t in (TAU * i / 16 for i in range(16))], z) for z, a, b in f], bottom=True, smooth=True)
    for s in (-1, 1):
        k.box(dark, 0.5, 1.5, 0.5, 15.35, s * 1.25, 16.7)                 # brows
        k.box(M((0.36, 0.27, 0.17)), 0.35, 1.1, 0.45, 15.3, s * 1.2, 16.1)  # eyes
        k.lathe(head, [(0.3, 14.6), (0.75, 15.4), (0.8, 16.3), (0.3, 16.9)], 8, 13.2, s * 4.1)  # ears
    k.box(dark, 0.5, 0.9, 1.1, 15.55, 0, 15.0)                            # where the nose was
    k.box(M((0.45, 0.34, 0.22)), 0.4, 1.7, 0.25, 15.45, 0, 14.25)         # mouth
    k.box(head, 0.5, 1.5, 0.35, 15.5, 0, 13.85)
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
    k.prism(MARBLE, body, PL, PL + H)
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
            for z in (0, 11.8):
                k.niche(MARBLE, MARBLE2, 7.2, 11.0, 4.6, 8.6, 5.2, 2.2, s * 14.2, 0, PL + 0.6 + z, out=0.35, n=5)
                k.panel(SHADE, 2.2, 4.4, 2.8, s * 14.2, 1.8, PL + 0.8 + z)
            k.cyl(MARBLE2, 0.55, PL, PL + 32, s * 10.9, -1.2, 8)               # the slim pinnacles at its edges
            k.lathe(MARBLE, onion(0.9, 2.0, PL + 32, 1.1, 5), 8, s * 10.9, -1.2)
            finial(k, PL + 33.8, 1.8, s * 10.9, -1.2)
        k.box(INLAY, 16.7, 0.12, 0.7, 0, -1.36, PL + 25.0)
        k.box(MARBLE2, 21.6, 2.4, 0.7, 0, 0, PL + 28.3)
        for i in range(-6, 7):                                                # leaf-shaped merlons along the top
            k.panel(MARBLE, 1.2, 1.5, 0.5, i * 1.6, -1.1, PL + 28.9, 3)
    for _ in k.around(4, (B - C) / math.sqrt(2) + 0.02, 45):
        for z in (0, 11.8):
            k.niche(MARBLE, MARBLE2, 8.6, 11.0, 5.4, 8.8, 5.2, 2.4, 0, 0, PL + 0.6 + z, out=0.35, n=5)
            k.panel(SHADE, 2.2, 4.4, 2.8, 0, 2.0, PL + 0.8 + z)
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
            k.box(REDSTONE, 55.7, 22, 13.5, 0, 0, 0)
            k.box(MARBLE2, 56.3, 22.6, 0.6, 0, 0, 12.6)
            k.niche(REDSTONE, REDSTONE2, 15, 17.5, 9.4, 13.4, 8.2, 3.5, 0, -11, 1, out=1.2)
            for s in (-1, 1):
                k.box(MARBLE, 0.35, 0.12, 15, s * 5.9, -12.26, 1.3)
                k.panel(SHADE, 3.2, 5.4, 3.4, 0, -8.6, 1)
                k.niche(REDSTONE, REDSTONE2, 13, 13.4, 7.6, 10.2, 6.0, 3.0, s * 16.4, -11, 1, out=0.5)
                k.box(MARBLE, 11.8, 0.12, 0.3, s * 16.4, -11.6, 12.0)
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
    white, cream, conc = M((0.86, 0.85, 0.81)), M((0.79, 0.77, 0.7)), M((0.66, 0.6, 0.53))
    gran, gran2 = M((0.66, 0.52, 0.45)), M((0.57, 0.45, 0.39))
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
    stone, stone2 = M((0.72, 0.68, 0.6)), M((0.6, 0.56, 0.49))
    L = 503.0
    N = 28
    lo = lambda t: 4 + 108 * (1 - (2 * t - 1) ** 2)           # the lower chord, pin to pin
    hi = lambda t: 62 + 72 * (1 - abs(2 * t - 1) ** 2.15) if 0 < t < 1 else 62
    P = lambda i, f, s: (s * 15.0, L * (i / N - 0.5), f(i / N))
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
            with k.at(s * 20.4, sy * 283, 0, 90):
                k.box(stone2, 28, 12, 6 + 8, 0, 0, -8)
                k.loft(stone, [(rect(25.7, 10.4), 6), (rect(24.6, 9.8), 58), (rect(22.0, 8.6), 58), (rect(20.4, 8.0), 82)], top=False)
                k.box(stone2, 25.4, 10.6, 1.6, 0, 0, 57)
                k.box(stone, 21.6, 9.0, 2.0, 0, 0, 82)
                k.box(stone2, 17.6, 6.6, 3.2, 0, 0, 84)
                k.box(stone, 13.0, 5.0, 2.0, 0, 0, 87)
                for f, w in ((0, 10.45), (180, 10.45)):
                    with k.at(deg=f):
                        k.panel(stone2, 5.0, 26, 22, 0, -w / 2 + 0.05, 24)
                        k.panel(M((0.2, 0.2, 0.22)), 2.6, 18, 15, 0, -w / 2 - 0.05, 28)
                        for i in (-1, 0, 1):
                            k.panel(M((0.2, 0.2, 0.22)), 1.6, 9, None, i * 5, -4.45, 66)
    return k.done()


# ================================================================ Dubai: the Burj Al Arab (1999; 321 m)
def burj_al_arab():
    """A dhow's sail on its island: two steel wings meet in a V at the back, a curved white fabric wall closes the front
    between them. +y runs out from the V's point to the sail."""
    k = K('burjalarab')
    white, fab, fab2 = M((0.74, 0.76, 0.77)), M((0.86, 0.87, 0.86)), M((0.7, 0.73, 0.75))
    glass, blue, gold = M((0.34, 0.46, 0.55)), M((0.42, 0.55, 0.62)), M((0.8, 0.62, 0.28))
    H = 200.0
    # the plan at height z: the mast at the V's point (0, -48), the wings opening to the sail's edges, drawing in upward
    half = lambda z: 50 * (1 - (max(0, z) / 252) ** 2.1) ** 0.62 if z < 252 else 0
    front = lambda z: 40 - 80 * (max(0, z) / 268) ** 2.2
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
    k.prism(fab2, [(-34, 40), (-54, 28), (-10, -58), (10, -58), (54, 28), (34, 58), (0, 68), (-34, 58)], -6, 5)
    k.prism(gold, [(-30, 41), (30, 41), (26, 60), (0, 64), (-26, 60)], 5, 9)
    k.lathe(glow((0.6, 0.85, 1.0)), [(0.7, 320.6), (0.7, 321.8)], 6, 0, P0 + 25)
    return k.done()


# ================================================================ Singapore: Marina Bay Sands (2010; 207 m), the Merlion
def marina_bay_sands():
    k = K('mbs')
    slab, glass, glass2, rib = M((0.72, 0.74, 0.75)), M((0.38, 0.52, 0.6)), M((0.48, 0.61, 0.68)), M((0.82, 0.83, 0.82))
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
    st, st2, st3 = M((0.82, 0.82, 0.79)), M((0.7, 0.71, 0.69)), M((0.55, 0.57, 0.57))
    water = M((0.72, 0.86, 0.92))
    k.cyl(st3, 3.6, -5, 0.3, n=20)
    k.cyl(st2, 3.1, 0.3, 0.7, n=20)
    for i in range(14):                                          # the curling waves at its foot
        a = TAU * i / 14
        with k.at(2.0 * math.cos(a), 2.0 * math.sin(a), 0.6, math.degrees(a)):
            k.lathe(M((0.45, 0.62, 0.7)), [(0.75, 0), (0.6, 0.6), (0.3, 1.1 + 0.3 * (i % 2)), (0.05, 1.3 + 0.3 * (i % 2))], 7, ry=0.7)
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
    # the head: a mane of thick locks round a broad muzzle, the mouth open
    k.lathe(st, [(1.0, 5.2), (1.65, 5.9), (1.75, 6.8), (1.45, 7.7), (0.8, 8.25), (0.05, 8.45)], 14, 0, 0.1)
    for ring_, (r, z, n, l) in enumerate(((1.72, 5.7, 13, 0.75), (1.82, 6.5, 13, 0.75), (1.62, 7.3, 11, 0.65), (1.1, 7.95, 8, 0.5))):
        for i in range(n):
            a = TAU * (i + 0.5 * (ring_ % 2)) / n
            if math.sin(a) < -0.72 and ring_ < 3:
                continue
            p = (r * math.cos(a), 0.1 + r * math.sin(a), z)
            k.tube(st2 if (i + ring_) % 2 else st, (p[0] * 0.8, p[1] * 0.8, z + 0.35), (p[0] * 1.14, p[1] * 1.14, z - l * 0.55), 0.36, 6, 0.08)
    k.lathe(st, [(0.4, 5.75), (0.95, 6.1), (1.0, 6.9), (0.75, 7.5), (0.2, 7.75)], 12, 0, -1.15)           # the face
    k.box(st, 1.15, 1.0, 0.55, 0, -2.0, 6.65, taper=0.85)                                                    # the muzzle
    k.box(st2, 0.95, 0.75, 0.3, 0, -1.9, 5.95)                                                               # the jaw
    k.box(st3, 0.85, 0.5, 0.45, 0, -1.95, 6.23)
    k.box(st3, 0.42, 0.2, 0.22, 0, -2.46, 7.02)                                                              # nose
    for s in (-1, 1):
        k.box(st3, 0.28, 0.12, 0.17, s * 0.45, -2.03, 7.28)                                                  # eyes
        k.box(st, 0.45, 0.2, 0.13, s * 0.47, -2.0, 7.47)
        k.lathe(st, [(0.3, 7.7), (0.3, 8.0), (0.05, 8.35)], 6, s * 0.95, -0.45)                              # ears
    # the jet, arching out into the bay
    pts = [(0, -2.2 - 2.0 * t, 6.4 + 0.9 * t - 0.62 * t * t) for t in (i * 0.55 for i in range(8))]
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        k.tube(water, a, b, 0.2 + i * 0.035, 6, 0.235 + i * 0.035)
    return k.done()


# ================================================================ Tokyo Skytree (2012; 634 m)
def skytree():
    k = K('skytree')
    white, web, core = M((0.76, 0.8, 0.83)), M((0.5, 0.56, 0.62)), M((0.58, 0.64, 0.69))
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
    pink, pink2, steel = M((0.66, 0.26, 0.38)), M((0.52, 0.19, 0.31)), M((0.7, 0.72, 0.74))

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
        k.tube(conc, (48 * c, 48 * s, -4), (9 * c, 9 * s, 92), 3.5, 12)
        k.lathe(conc2, [(6, -4), (6, 2), (4.5, 4)], 12, 47 * c, 47 * s)
        k.lathe(pink, [(0.1, -5.5), (4.4, -3), (5.5, 0), (4.4, 3), (0.1, 5.5)][:0] or [(5.2, 0.5), (5.8, 3), (4.6, 6)], 14, 47 * c, 47 * s)
    pearl(25, 93)
    for j in range(5):                                          # the five small ones strung between the two great ones
        with k.at():
            pearl(6.0, 140 + j * 24.5, 14, False)
        for i in range(3):                                      # and the ring beams that tie the columns
            a, b = TAU * i / 3 + math.pi / 2, TAU * (i + 1) / 3 + math.pi / 2
            z = 128 + j * 24.5
            k.beam(conc2, (8.6 * math.cos(a), 8.6 * math.sin(a), z), (8.6 * math.cos(b), 8.6 * math.sin(b), z), 3.0, 4.0)
    pearl(22.5, 272)
    k.lathe(conc, [(6.5, 290), (4.6, 297), (4.2, 334)], 16)
    for z in (302, 312, 322):
        k.lathe(conc2, [(5.2, z), (5.2, z + 1.4)], 16, smooth=False)
    pearl(8.0, 342, 20, True)
    k.lathe(steel, [(3.6, 349), (2.6, 352), (2.4, 380)], 12)
    for i, (z0, z1, r) in enumerate(((380, 405, 1.9), (405, 430, 1.4), (430, 452, 0.9), (452, 468, 0.4))):
        k.cyl(M((0.75, 0.3, 0.26)) if i % 2 else steel, r, z0, z1, n=8)
        k.lathe(conc2, [(r + 0.9, z0), (r + 0.9, z0 + 1.2)], 8)
    k.cyl(glow((1.0, 0.25, 0.2)), 0.7, 467.5, 469, n=6)
    return k.done()


# ================================================================ Istanbul: Hagia Sophia (537), the Blue Mosque (1616)
LEAD, LEAD2 = M((0.5, 0.54, 0.58)), M((0.4, 0.44, 0.48))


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


def hagia_sophia():
    """+x runs down the nave to the apse (south-east); -y faces the square."""
    k = K('hagiasophia')
    wall, wall2, stone = M((0.7, 0.47, 0.39)), M((0.6, 0.39, 0.32)), M((0.72, 0.68, 0.6))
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
            k.niche(wall, wall2, 39, 41 - 24, 30, 15.2, 3.0, 1.8, 0, -22.6, 24, 0.5, 8)
            for z, n in ((26, 7), (31, 5)):
                for i in range(n):
                    k.panel(SHADE, 2.0, 3.9, 3.0, (i - (n - 1) / 2) * 3.8, -21.4, z)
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
    cream, brick = M((0.76, 0.7, 0.61)), M((0.66, 0.36, 0.27))
    for x, y in ((-53.3, 39.4), (-53.3, -32.9)):
        minaret(k, x, y, 62, 3.0, cream, stone, (38,), 16, 7.5)
    minaret(k, 52.7, 39.5, 60, 1.9, cream, stone, (37,), 14, 7.0)
    minaret(k, 43.5, -33.1, 60, 2.5, brick, stone, (37,), 17, 7.4)
    # the domed tombs and the fountain's kiosk that lean on it
    for x, y, r, h in ((-33, -41, 7.5, 9), (56, 14.6, 7.0, 8)):
        k.lathe(stone, [(r, -4), (r, h)], 8, x, y, smooth=False)
        k.lathe(LEAD, [(r * 1.06, h)] + cap(r * 0.98, r * 0.72, h + 0.4), 16, x, y)
        finial(k, h + r * 0.72, 2, x, y)
    return k.done()


def blue_mosque():
    """-y is the forecourt's side (north-west); +y points to Mecca."""
    k = K('bluemosque')
    st, st2, st3 = M((0.68, 0.67, 0.64)), M((0.58, 0.58, 0.57)), M((0.74, 0.73, 0.69))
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
        half_dome(k, LEAD, 11.2, 8.6, H + 0.5, 0, 0, 0, 14, LEAD2, 3.4, st)
        k.niche(st3, st2, 26, 13.4, 21.5, 11.0, 0.5, 0.6, 0, -0.4, H, 0.3, 8)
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
    k.niche(st3, st2, 9, 15, 5, 10, 6.4, 2.4, 0, y0, 0, 1.6)
    k.lathe(LEAD, cap(3.6, 3.2, 15, 5), 14, 0, y0 + 2)
    chhatri(k, 3.0, 7.0, 0, (y0 + y1) / 2, 0, st3, st2, 6, LEAD)
    # six minarets: four of three balconies at the hall's corners, two of two at the forecourt's
    for s in (-1, 1):
        for y in (28.6, -26.4):
            minaret(k, s * 32.0, y, 64, 1.9, st3, st2, (26, 35, 44), 11, 5.6)
        minaret(k, s * 31.4, y0 + 1.6, 55, 1.8, st3, st2, (24, 34), 10, 5.2)
    return k.done()


# ---------------------------------------------------------------- the lot
LANDMARKS = [khufu, khafre, menkaure, giza_tombs, sphinx, taj, opera, harbour, burj_al_arab, marina_bay_sands, merlion, skytree, taipei101, oriental_pearl, hagia_sophia, blue_mosque]


def export():
    path = os.path.join(OUT, 'landmarks_east.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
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
    preview(PREVIEW, view=(0.55, -1.4, 0.42), dist=2.1, size=900)
print('DONE')
