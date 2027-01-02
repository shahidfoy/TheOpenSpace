"""What the landmark builders of Asia and Singapore share: outlines and profiles, and class K, which writes a building's many
repeated parts straight into one mesh per material rather than making them one Blender object at a time. MIT, like the kits."""
import bpy
import math
from contextlib import contextmanager
from mathutils import Matrix, Vector
from toolkit import asset, mat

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
        if both:                       # (its back has corners of its own: shared, a rounded face's two normals would cancel out)
            if smooth:
                k = len(V)
                V.extend(V[-len(pts):])
            F.append(list(range(k, k + len(pts)))[::-1])
            S.append(smooth)

    def grid(self, m, rows, closed=True, smooth=False, both=False):
        """Quads between rows of points (each row anticlockwise from above, going up: the faces look out)."""
        _, V, F, S = self._g(m)
        k, n = len(V), len(rows[0])
        for r in rows:
            V.extend((self.T @ Vector(p))[:] for p in r)
        back = len(V) - k if both and smooth else 0
        V.extend(V[k:k + back])
        for j in range(len(rows) - 1):
            for i in range(n if closed else n - 1):
                a, b = k + j * n + i, k + j * n + (i + 1) % n
                q = [a, b, b + n, a + n]
                F.append(q); S.append(smooth)
                if both:
                    F.append([v + back for v in q[::-1]]); S.append(smooth)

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

    def cone(self, m, p, way, r, l, n=4):
        """A small point (a flower's spike) from p, l long the way given, r at its foot."""
        p, way = Vector(p), Vector(way).normalized()
        s = way.cross(Vector((0, 0, 1)) if abs(way.z) < 0.9 else Vector((1, 0, 0))).normalized()
        u = s.cross(way)
        ring = [p + (s * math.cos(TAU * i / n) + u * math.sin(TAU * i / n)) * r for i in range(n)]
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            self.face(m, [tuple(a), tuple(b), tuple(p + way * l)], tuple((a + b) / 2 - p + way * 0.2))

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
