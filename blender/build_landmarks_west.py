"""Builds the landmarks of Europe and the Americas (procedural, MIT) and exports public/models/landmarks_west.glb.

Run:  blender --background --factory-startup --python blender/build_landmarks_west.py -- public/models [preview_dir]
      ONLY=pisa,arc in the environment builds just those (for a quick look: don't ship that file)

Same rules as build_landmarks.py: metres, up = +Z, origin at the base centre, real heights and proportions, one flat
colour per part, `G_...` materials glow. A model's +Y is its `heading` in src/data/landmarksWest.js; footprints,
positions and part heights were read off OpenStreetMap (ODbL). These have thousands of small parts, so the parts are
gathered straight into one mesh per material (class Kit) instead of one Blender object each.
"""
import bpy
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
os.makedirs(OUT, exist_ok=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import reset, asset, mat, M as M0, place, preview  # noqa: E402

PI, TAU = math.pi, math.tau
sin, cos, hypot = math.sin, math.cos, math.hypot


def M(c):
    """A plain colour, for the game's light: full sun there burns pale stone out to a yellow glare, so pale colours go
    in darker and greyer than they should look (strong ones, a red bridge or a painted dome, as they are)."""
    if isinstance(c, str):
        return M0(c)
    hi, m = max(c), sum(c) / 3
    if hi - min(c) < 0.45:
        c = tuple(v + (m - v) * 0.22 for v in c)
    k = 1 - 0.2 * max(0.0, min(1.0, (hi - 0.5) / 0.45))
    return M0(tuple(v * k for v in c))


def G(name, rgb):
    return mat('G_' + name, rgb)


def ell(rx, ry, n, a0=0.0, a1=TAU, cx=0.0, cy=0.0):
    full = abs(a1 - a0 - TAU) < 1e-6
    k = n if full else n + 1
    return [(cx + rx * cos(a0 + (a1 - a0) * i / n), cy + ry * sin(a0 + (a1 - a0) * i / n)) for i in range(k)]


def rect(w, d, cx=0.0, cy=0.0):
    return [(cx - w / 2, cy - d / 2), (cx + w / 2, cy - d / 2), (cx + w / 2, cy + d / 2), (cx - w / 2, cy + d / 2)]


def wall(x, y, ang):
    """A vertical wall from (x, y) running along `ang`: (u along it, z, d into it) to a point. Its face looks to the
    right of the way it runs."""
    c, s = cos(ang), sin(ang)
    return lambda u, z, d=0.0: Vector((x + u * c - d * s, y + u * s + d * c, z))


def sides(w, d, cx=0.0, cy=0.0):
    """The four walls of a w x d block seen from outside: (wall function, length), south, east, north, west."""
    return [(wall(cx - w / 2, cy - d / 2, 0), w), (wall(cx + w / 2, cy - d / 2, PI / 2), d),
            (wall(cx + w / 2, cy + d / 2, PI), w), (wall(cx - w / 2, cy + d / 2, -PI / 2), d)]


class Kit:
    def __init__(self, name):
        self.name, self.m, self.tf = name, {}, Matrix.Identity(4)

    # ---- placing: `with k.at(x, y, z, turn):` moves everything built inside
    def at(self, x=0, y=0, z=0, rot=0, m=None):
        k, M4 = self, (m if m is not None else Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z'))

        class Ctx:
            def __enter__(s):
                s.old = k.tf
                k.tf = k.tf @ M4

            def __exit__(s, *a):
                k.tf = s.old
        return Ctx()

    def face(self, material, pts, out=None, smooth=False):
        """One face; `out` (a direction) turns it to look that way."""
        p = [Vector(q) for q in pts]
        if out is not None:
            n = Vector((0, 0, 0))
            for i in range(len(p)):
                n += (p[i] - p[0]).cross(p[(i + 1) % len(p)] - p[0])
            if n.dot(Vector(out)) < 0:
                p.reverse()
        V, F, S = self.m.setdefault(material.name, ([], [], []))
        b = len(V)
        V.extend(tuple(self.tf @ q) for q in p)
        F.append(tuple(range(b, b + len(p))))
        S.append(smooth)

    def loft(self, material, rings, cap0=False, cap1=True, smooth=False, closed=True):
        """A skin over rings of points (each counter-clockwise seen from above, bottom ring first)."""
        V, F, S = self.m.setdefault(material.name, ([], [], []))
        b, n = len(V), len(rings[0])
        for r in rings:
            V.extend(tuple(self.tf @ Vector(q)) for q in r)
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                j2 = (j + 1) % n
                F.append((b + i * n + j, b + i * n + j2, b + (i + 1) * n + j2, b + (i + 1) * n + j))
                S.append(smooth)
        for on, r, flip in ((cap0, rings[0], True), (cap1, rings[-1], False)):  # (own corners: a sharp edge)
            if on:
                b = len(V)
                V.extend(tuple(self.tf @ Vector(q)) for q in r)
                F.append(tuple(range(b, b + n))[::-1] if flip else tuple(range(b, b + n)))
                S.append(False)

    def prism(self, material, pts, z0, z1, top=None, cap0=False, cap1=True):
        """A flat outline (either way round) raised from z0 to z1; `top` is a different outline at z1."""
        a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
        t = top or pts
        if a < 0:
            pts, t = pts[::-1], t[::-1]
        self.loft(material, [[(x, y, z0) for x, y in pts], [(x, y, z1) for x, y in t]], cap0, cap1)

    def box(self, material, size, c, rot=0.0, top=None, cap0=True):
        """A box centred at c; `top` = (w, d) of its upper face if it tapers."""
        w, d, h = size
        with self.at(*c, rot):
            self.prism(material, rect(w, d), -h / 2, h / 2, rect(*top) if top else None, cap0)

    def cyl(self, material, r, z0, z1, x=0, y=0, n=12, r2=None, cap0=False, cap1=True, a0=0.0, smooth=True):
        r2 = r if r2 is None else r2
        A = [a0 + TAU * i / n for i in range(n)]
        if r2 < 1e-3:
            for i in range(n):
                a, b = A[i], A[i] + TAU / n
                self.face(material, [(x + r * cos(a), y + r * sin(a), z0), (x + r * cos(b), y + r * sin(b), z0), (x, y, z1)])
            return
        self.loft(material, [[(x + q * cos(a), y + q * sin(a), z) for a in A] for q, z in ((r, z0), (r2, z1))], cap0, cap1, smooth)

    def lathe(self, material, prof, x=0, y=0, n=16, smooth=False, a0=0.0, sx=1.0, sy=1.0, cap1=True, cap0=False):
        """A turned shape from [(radius, z), ...] bottom to top; smooth also rounds it along its height."""
        A = [a0 + TAU * i / n for i in range(n)]
        R = [[(x + r * sx * cos(a), y + r * sy * sin(a), z) for a in A] for r, z in ((max(r, 0.004), z) for r, z in prof)]
        if smooth:
            self.loft(material, R, cap0, cap1, True)
        else:
            for i in range(len(R) - 1):
                self.loft(material, R[i:i + 2], cap0 and i == 0, cap1 and i == len(R) - 2, True)

    def dome(self, material, r, z0, h, x=0, y=0, n=16, m=5, r1=0.0):
        t1 = math.acos(min(1, r1 / r))
        self.lathe(material, [(r * cos(t1 * i / m), z0 + h * sin(t1 * i / m) / sin(t1)) for i in range(m + 1)], x, y, n, True)

    def ball(self, material, r, c, n=12, m=7, sx=1.0, sy=1.0, sz=1.0):
        self.lathe(material, [(r * sin(PI * i / m), c[2] - r * sz * cos(PI * i / m)) for i in range(m + 1)], c[0], c[1], n, True, 0, sx, sy, False)

    def tube(self, material, a, b, r, n=6, r2=None, caps=True, smooth=None):
        a, b = Vector(a), Vector(b)
        d = b - a
        if d.length < 1e-4:
            return
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        with self.at(m=Matrix.Translation(a) @ q):
            self.cyl(material, r, 0, d.length, n=n, r2=r2, cap0=caps, cap1=caps, smooth=n > 4 if smooth is None else smooth)

    def rope(self, material, pts, r, n=5):
        for a, b in zip(pts, pts[1:]):
            self.tube(material, a, b, r, n, caps=False, smooth=True)

    def bar(self, material, a, b, w, h):
        """A square beam from a to b, h tall."""
        a, b = Vector(a), Vector(b)
        d = b - a
        s = Vector((-d.y, d.x, 0))
        s = s.normalized() * w / 2 if s.length > 1e-5 else Vector((w / 2, 0, 0))
        u = d.cross(s).normalized() * h / 2
        A, B = [a - s - u, a + s - u, a + s + u, a - s + u], [b - s - u, b + s - u, b + s + u, b - s + u]
        c = (a + b) / 2
        for i in range(4):
            q = [A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]]
            self.face(material, q, sum(q, Vector()) / 4 - c)
        self.face(material, A, -d)
        self.face(material, B, d)

    # ---- walls
    def pane(self, material, P, u, z, w, h, peak=0.0, d=-0.07, round_=False, n=6):
        """A window or panel on wall P, its foot's middle at (u, z); a pointed or round head rising `peak` over it."""
        q = [P(u - w / 2, z, d), P(u + w / 2, z, d)]
        if round_:
            q += [P(u + w / 2 * cos(PI * i / n), z + h + (peak or w / 2) * sin(PI * i / n), d) for i in range(n + 1)]
        elif peak:
            q += [P(u + w / 2, z + h, d), P(u + w * 0.3, z + h + peak * 0.62, d), P(u, z + h + peak, d), P(u - w * 0.3, z + h + peak * 0.62, d), P(u - w / 2, z + h, d)]
        else:
            q += [P(u + w / 2, z + h, d), P(u - w / 2, z + h, d)]
        self.face(material, q, P(u, z, -1) - P(u, z, 0))

    def arch(self, material, P, u0, w, z0, z1, a, zs, depth, back=None, n=8, rise=None, pointed=False, jamb=True, reveal=None):
        """One bay of wall P from u0, w wide, z0 to z1, with an arched opening of half-width a springing at zs: its
        face, the inside of the opening `depth` deep, and what closes it at the back (None: you see through)."""
        c, rise = u0 + w / 2, rise or a
        out = P(c, z0, -1) - P(c, z0, 0)
        A = []
        for i in range(n + 1):
            if pointed:
                t = -1 + 2 * i / n
                A.append((c + a * t, zs + rise * (1 - abs(t) ** 1.7)))
            else:
                A.append((c - a * cos(PI * i / n), zs + rise * sin(PI * i / n)))
        if w / 2 - a > 0.01:
            self.face(material, [P(u0, z0), P(c - a, z0), P(c - a, z1), P(u0, z1)], out)
            self.face(material, [P(c + a, z0), P(u0 + w, z0), P(u0 + w, z1), P(c + a, z1)], out)
        for p, q in zip(A, A[1:]):
            self.face(material, [P(*p), P(*q), P(q[0], z1), P(p[0], z1)], out)
        if depth:
            L = ([(c - a, z0)] if jamb else []) + A + ([(c + a, z0)] if jamb else [])
            for p, q in zip(L, L[1:]):
                m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                self.face(reveal or material, [P(*p), P(*q), P(*q, depth), P(*p, depth)], P(c, min(zs, max(m[1] - 0.01, z0)), 0) - P(*m))
        if back is not None:
            self.face(back, [P(c - a, z0, depth)] + [P(*p, depth) for p in A] + [P(c + a, z0, depth)], out)

    def gable(self, material, w, d, z, h, x=0, y=0, rot=0.0, end=None):
        """A pitched roof w wide, d long (its ridge along local y), h high; `end`: the material of its two gables."""
        with self.at(x, y, 0, rot):
            a, b = [(-w / 2, -d / 2, z), (w / 2, -d / 2, z), (0, -d / 2, z + h)], [(-w / 2, d / 2, z), (w / 2, d / 2, z), (0, d / 2, z + h)]
            self.face(material, [a[0], a[2], b[2], b[0]], (-1, 0, 0.2))
            self.face(material, [a[1], b[1], b[2], a[2]], (1, 0, 0.2))
            self.face(end or material, a, (0, -1, 0))
            self.face(end or material, b, (0, 1, 0))

    def pediment(self, material, field, w, z, h, x, y, rot, depth=1.0):
        """A triangular gable end looking to local -y: a raised rim round a sunk field."""
        with self.at(x, y, 0, rot):
            self.prism_y(material, [(-w / 2, z), (w / 2, z), (0, z + h)], 0, depth)
            t = 0.14 * h
            self.face(field, [(-w / 2 + t * 3.2, -0.05, z + t), (w / 2 - t * 3.2, -0.05, z + t), (0, -0.05, z + h - t * 1.3)], (0, -1, 0))

    def prism_y(self, material, tri, y0, y1):
        a, b = [(x, y0, z) for x, z in tri], [(x, y1, z) for x, z in tri]
        c = Vector((sum(p[0] for p in a) / len(a), (y0 + y1) / 2, sum(p[2] for p in a) / len(a)))
        self.face(material, a, (0, y0 - y1, 0))
        self.face(material, b, (0, y1 - y0, 0))
        for i in range(len(tri)):
            j = (i + 1) % len(tri)
            q = [Vector(p) for p in (a[i], a[j], b[j], b[i])]
            self.face(material, q, sum(q, Vector()) / 4 - c)

    def column(self, material, x, y, z0, h, r, n=10, cap=True, taper=0.84):
        if cap:
            self.box(material, (r * 2.7, r * 2.7, r * 0.5), (x, y, z0 + h - r * 0.25))
            self.cyl(material, r * taper, z0 + h - r * 1.1, z0 + h - r * 0.5, x, y, n, r * 1.3, cap1=False)
        self.cyl(material, r, z0, z0 + h - (r * 1.1 if cap else 0), x, y, n, r * taper, cap1=not cap)

    def steps(self, material, w, d, z0, z1, n, run, x=0, y=0):
        """A stepped platform: n steps, the top one w x d."""
        for i in range(n):
            q = 2 * run * (n - 1 - i)
            self.prism(material, rect(w + q, d + q, x, y), z0 + (z1 - z0) * i / n if i else z0 - 3, z0 + (z1 - z0) * (i + 1) / n)

    def done(self):
        e = asset(self.name)
        tris = 0
        for name, (V, F, S) in self.m.items():
            me = bpy.data.meshes.new(self.name)
            me.from_pydata(V, [], F)
            me.polygons.foreach_set('use_smooth', S)
            me.materials.append(bpy.data.materials[name])
            me.update()
            o = bpy.data.objects.new(self.name, me)
            bpy.context.scene.collection.objects.link(o)
            o.parent = e
            tris += sum(len(f) - 2 for f in F)
        print(f'  {self.name}: {tris} triangles')
        return e


def robe(k, material, rings, n=30, pleats=9, smooth=True):
    """A draped figure: rings (z, rx, ry, cx, cy, fold depth), bottom to top."""
    R = []
    for z, rx, ry, cx, cy, f in rings:
        r = []
        for i in range(n):
            a = TAU * i / n
            q = 1 + f * cos(pleats * a + z * 0.13)
            r.append((cx + rx * q * cos(a), cy + ry * q * sin(a), z))
        R.append(r)
    k.loft(material, R, False, True, smooth)


def spindle(k, material, x, y, z0, z1, r, n=12, m=10, pw=1.75, r1=0.12):
    """A tall bullet of a tower: straight at the foot, closing in a parabola."""
    k.lathe(material, [(max(r * (1 - (i / m) ** pw), r * r1), z0 + (z1 - z0) * i / m) for i in range(m + 1)], x, y, n, True)


# ---------------------------------------------------------------- outlines from OpenStreetMap, in each model's own frame
STAR = [(35.1, -18.8), (34.7, -35.2), (18.1, -34.2), (12.5, -47.8), (4.1, -39.2), (-1.7, -39.7), (-9.3, -48.2), (-16.4, -35.0),
        (-32.8, -34.6), (-32.6, -18.5), (-45.2, -12.9), (-35.0, -1.2), (-46.8, 9.6), (-32.9, 16.9), (-33.3, 37.0), (-17.9, 33.4),
        (0.4, 52.4), (18.8, 33.4), (35.2, 36.3), (35.3, 17.3), (49.2, 10.5), (37.8, -0.5), (49.3, -12.8)]
BELLS = [(15.0, 34.5, 98), (-15.7, 34.1, 98), (7.6, 34.2, 107), (-7.7, 34.0, 107),
         (-14.4, -36.5, 107), (14.0, -35.6, 107), (-7.2, -36.3, 112), (6.9, -35.7, 112)]
MARY = (-23.4, -0.4)
LOUVRE_SMALL = [(-45.5, -1.4), (45.6, -1.7), (0.0, -47.3)]
STONES = [('tri', [(-1.4, -9.4), (-0.9, -8.8), (-0.1, -8.3), (1.1, -7.8), (1.9, -7.5), (2.7, -7.4), (3.3, -7.5),
    (3.7, -8.2), (3.8, -8.9), (3.8, -9.6), (3.2, -10.4), (2.4, -10.8), (1.8, -11.0), (1.2, -11.6), (0.6, -11.9),
    (-0.3, -11.9), (-0.8, -11.5), (-1.3, -10.8), (-1.4, -10.1)]), ('one', [(-7.8, -4.5), (-6.7, -5.4), (-6.2, -6.2),
    (-6.4, -7.1), (-7.2, -7.3), (-8.0, -6.7), (-8.8, -5.6), (-8.6, -5.0)]), ('one', [(-11.5, 9.6), (-11.1, 10.1),
    (-10.8, 10.4), (-10.4, 10.7), (-9.9, 10.8), (-9.5, 10.6), (-9.2, 10.3), (-9.0, 10.0), (-9.1, 9.7), (-9.4, 9.3),
    (-9.7, 8.9), (-10.3, 8.5), (-10.7, 8.4), (-11.1, 8.7), (-11.3, 9.0)]), ('great', [(-3.5, -3.9), (-2.8, -3.3),
    (-2.1, -3.3), (-1.6, -4.0), (-1.9, -5.2), (-2.2, -5.8), (-3.1, -6.9), (-3.4, -7.0), (-4.3, -6.5), (-4.8, -5.9),
    (-4.8, -5.4)]), ('tri', [(-6.3, 3.2), (-7.1, 2.5), (-7.7, 1.7), (-8.3, 0.8), (-8.6, 0.1), (-8.8, -0.8), (-8.7,
    -1.6), (-8.5, -2.1), (-7.9, -2.6), (-7.4, -2.4), (-6.8, -1.7), (-6.2, -0.8), (-5.8, -0.1), (-5.3, 0.4), (-5.0,
    1.0), (-4.9, 1.7), (-5.2, 2.4), (-5.7, 2.9)]), ('arc', [(6.7, 11.5), (7.9, 12.7), (8.9, 12.2), (10.4, 10.9),
    (11.2, 10.1), (12.1, 8.9), (12.8, 7.9), (13.7, 6.3), (14.3, 5.4), (14.6, 4.2), (15.1, 3.2), (14.8, 2.6), (14.2,
    2.4), (13.7, 2.8), (13.1, 3.6), (12.6, 4.7), (12.2, 5.6), (11.9, 6.4), (11.3, 7.3), (10.5, 8.1), (9.7, 8.7),
    (8.7, 9.6), (7.8, 10.2), (6.9, 10.5)]), ('one', [(-13.7, -8.5), (-12.7, -9.5), (-12.2, -10.6), (-12.3, -11.6),
    (-13.1, -11.9), (-14.0, -11.3), (-14.7, -10.4), (-14.7, -9.3)]), ('low', [(-5.5, 14.2), (-6.5, 13.9), (-7.7,
    13.9), (-8.5, 13.8), (-9.0, 13.2), (-7.8, 12.4), (-6.5, 12.3), (-5.5, 12.5), (-4.8, 13.2), (-4.8, 13.8)]),
    ('pair', [(-12.5, 8.5), (-12.9, 8.1), (-13.7, 7.5), (-14.2, 6.9), (-14.6, 6.3), (-14.9, 5.5), (-15.2, 4.7),
    (-15.2, 4.1), (-14.9, 3.8), (-14.1, 3.9), (-13.3, 4.7), (-12.9, 5.4), (-12.4, 6.0), (-11.9, 6.5), (-11.6, 7.1),
    (-11.6, 7.7), (-11.9, 8.2)]), ('tri', [(5.3, -4.7), (6.2, -3.7), (6.7, -3.3), (7.2, -2.7), (7.8, -2.2), (8.7,
    -2.4), (9.3, -2.9), (9.6, -3.4), (9.5, -4.0), (8.9, -4.8), (8.3, -5.6), (7.7, -6.3), (7.0, -7.0), (6.5, -7.3),
    (5.5, -7.0), (5.1, -6.3), (5.1, -5.7)]), ('one', [(3.8, 13.7), (3.6, 12.3), (3.9, 11.8), (5.1, 11.4), (5.6,
    11.8), (5.8, 13.3), (5.2, 13.8)]), ('pair', [(14.6, -1.5), (14.1, -2.3), (14.1, -3.2), (13.9, -4.6), (14.1,
    -5.8), (14.4, -6.3), (15.2, -6.3), (15.7, -5.6), (16.0, -4.3), (16.0, -3.0), (15.7, -1.9), (15.1, -1.3)]),
    ('down', [(-6.6, -10.8), (-7.2, -11.7), (-8.0, -12.8), (-9.0, -13.7), (-9.2, -14.3), (-9.1, -14.7), (-7.7,
    -14.6), (-6.5, -14.1), (-5.5, -13.2), (-4.9, -12.2), (-5.2, -11.4), (-5.9, -10.9)]), ('pair', [(13.7, -7.1),
    (12.8, -8.0), (12.1, -8.8), (11.6, -9.6), (11.2, -10.4), (10.9, -11.4), (10.9, -12.0), (11.7, -12.4), (12.7,
    -12.0), (13.4, -11.2), (14.0, -10.2), (14.6, -9.2), (14.7, -8.3), (14.3, -7.3)]), ('one', [(9.1, -17.7), (9.8,
    -18.4), (9.5, -19.1), (8.6, -19.1), (8.1, -18.2), (8.5, -17.7)]), ('one', [(3.0, -15.3), (4.4, -15.0), (5.0,
    -15.0), (5.5, -15.8), (5.3, -16.7), (3.9, -17.1), (2.7, -16.5), (2.7, -15.8)]), ('down', [(-4.4, -8.4), (-5.3,
    -9.3), (-6.4, -10.0), (-7.5, -9.4), (-7.5, -8.5), (-6.8, -7.6), (-5.9, -6.6), (-5.2, -6.3), (-4.4, -6.7), (-3.8,
    -7.6)]), ('one', [(-2.2, 13.8), (-1.3, 13.9), (-0.4, 13.9), (-0.1, 13.4), (-0.0, 12.6), (-0.6, 12.3), (-1.7,
    12.3), (-2.8, 12.3), (-3.0, 13.0), (-2.8, 13.5)]), ('one', [(7.2, -16.3), (7.9, -15.6), (8.7, -15.3), (8.9,
    -16.1), (8.4, -16.7), (7.3, -17.1), (6.6, -16.7)]), ('down', [(-3.4, 5.8), (-2.8, 5.5), (-2.2, 4.9), (-1.4,
    4.4), (-0.1, 3.2), (-0.7, 2.6), (-1.7, 1.9), (-2.1, 1.9), (-2.8, 2.5), (-3.5, 3.1), (-4.1, 3.8), (-4.4, 4.3),
    (-4.1, 5.2)]), ('big', [(-1.2, 8.4), (-2.1, 7.8), (-2.5, 7.0), (-2.5, 6.1), (-2.1, 5.7), (-1.5, 5.5), (-0.8,
    5.9), (-0.3, 6.5), (0.2, 7.1), (-0.2, 7.7), (-0.7, 8.2)]), ('down', [(-1.9, -16.2), (-1.4, -17.6), (-1.0,
    -19.1), (-0.9, -20.4), (-1.9, -21.2), (-2.6, -21.1), (-3.2, -20.0), (-3.4, -18.7), (-3.8, -17.5), (-3.4, -16.2),
    (-2.6, -16.1)]), ('one', [(0.7, 14.2), (1.7, 14.2), (2.3, 14.1), (2.7, 13.3), (2.7, 12.5), (2.1, 11.9), (0.9,
    12.1), (0.4, 12.7), (0.4, 13.4)]), ('one', [(15.3, 2.1), (15.7, 1.2), (15.8, 0.3), (15.7, -0.3), (15.1, -0.5),
    (14.3, -0.4), (14.1, 0.6), (14.1, 1.6), (14.7, 2.0)]), ('one', [(-9.4, -9.9), (-8.4, -9.5), (-7.9, -9.9), (-8.1,
    -11.0), (-9.2, -11.3), (-9.8, -10.6)]), ('one', [(11.4, -14.6), (12.1, -14.9), (12.7, -15.4), (12.4, -16.3),
    (11.6, -16.7), (10.8, -16.4), (10.4, -15.7), (10.8, -14.9)]), ('low', [(-18.0, -0.4), (-17.7, -1.7), (-18.2,
    -2.5), (-19.4, -2.7), (-20.2, -2.0), (-19.8, -0.8), (-18.8, 0.5), (-18.2, 0.7)]), ('down', [(-5.2, -3.9), (-4.7,
    -2.5), (-4.1, -1.4), (-3.6, -0.6), (-2.8, -0.6), (-2.6, -1.2), (-2.8, -1.7), (-3.3, -2.8), (-3.8, -3.7), (-3.9,
    -4.2), (-4.2, -4.7), (-4.7, -5.0), (-5.4, -4.7)]), ('low', [(35.8, 27.8), (33.8, 26.3), (32.4, 24.5), (32.7,
    23.4), (33.4, 23.0), (35.9, 25.0), (37.3, 27.0), (37.3, 27.4)]), ('down', [(-1.8, -5.0), (-2.6, -4.1), (-4.0,
    -1.9), (-3.5, -1.3), (-2.2, -3.5), (-1.3, -4.7)]), ('down', [(-1.4, 1.0), (-0.3, 1.3), (0.7, 1.6), (0.5, 2.4),
    (-1.6, 1.7)]), ('down', [(1.0, 1.3), (-0.6, 0.3), (-0.2, -0.3), (1.4, 0.7)]), ('blue', [(2.8, -0.1), (3.0,
    -0.6), (3.3, -1.1), (3.8, -0.9), (4.2, -0.6), (3.7, 0.4), (3.2, 0.3)]), ('blue', [(2.0, 1.3), (1.6, 1.9), (1.9,
    2.3), (2.5, 2.6), (2.8, 2.1), (2.9, 1.8), (2.6, 1.5)]), ('blue', [(0.8, 2.5), (0.3, 3.1), (0.4, 3.5), (0.8,
    3.7), (1.4, 3.2), (1.1, 2.8)]), ('low', [(41.4, -23.1), (41.4, -22.6), (41.0, -22.1), (40.4, -21.6), (39.7,
    -21.3), (39.2, -21.3), (38.8, -21.6), (38.8, -22.1), (39.0, -22.9), (39.8, -23.3), (40.7, -23.5), (41.2,
    -23.5)]), ('low', [(-38.0, 17.8), (-38.6, 17.6), (-38.8, 17.3), (-39.0, 16.9), (-38.9, 16.4), (-38.6, 16.1),
    (-38.2, 16.1), (-37.9, 16.4), (-37.7, 16.9), (-37.7, 17.6)]), ('blue', [(4.0, 9.4), (3.6, 9.4), (3.7, 9.0),
    (4.2, 8.7), (4.3, 9.1)]), ('blue', [(5.6, 9.0), (5.1, 8.8), (5.1, 8.5), (5.4, 8.2), (5.9, 8.2), (6.0, 8.6),
    (5.9, 8.9)]), ('blue', [(6.7, 7.2), (6.3, 7.2), (6.1, 7.0), (6.1, 6.7), (6.6, 6.5), (6.9, 6.7), (6.9, 7.0)]),
    ('blue', [(8.4, 6.4), (8.1, 6.7), (7.7, 6.7), (7.6, 6.5), (7.6, 6.0), (8.1, 6.0), (8.4, 6.1)]), ('blue', [(9.9,
    4.4), (9.6, 4.7), (9.3, 4.6), (9.3, 4.2), (9.6, 3.9), (10.0, 3.9), (10.1, 4.2)]), ('down', [(12.0, -0.2), (10.2,
    -0.2), (10.1, -0.6), (10.3, -1.1), (11.9, -0.9), (12.0, -0.5)]), ('blue', [(11.5, 1.1), (11.2, 1.0), (11.1,
    0.7), (11.4, 0.3), (11.8, 0.5), (11.8, 0.9)]), ('blue', [(5.6, -13.1), (5.8, -12.6), (5.5, -12.3), (5.1, -12.4),
    (4.9, -12.7), (4.9, -12.9), (5.1, -13.2)]), ('one', [(2.1, -17.3), (1.1, -17.4), (0.5, -17.7), (0.5, -18.3),
    (0.9, -18.8), (1.7, -18.7), (2.2, -18.4), (2.2, -17.8)]), ('down', [(-13.3, -5.6), (-12.3, -4.1), (-12.3, -3.6),
    (-12.7, -3.6), (-13.6, -4.9), (-13.7, -5.3)]), ('down', [(-3.4, 8.6), (-3.3, 9.2), (-3.5, 10.2), (-4.0, 10.6),
    (-4.3, 10.3), (-4.1, 9.6), (-3.8, 8.7)]), ('blue', [(-2.3, -12.7), (-2.8, -12.4), (-3.2, -12.4), (-3.5, -12.7),
    (-3.4, -13.2), (-2.9, -13.3), (-2.6, -13.4), (-2.2, -13.2)])]
BASIL = [(-3.1, -25.9), (-2.8, -25.6), (-1.1, -29.3), (-0.8, -29.3), (0.2, -31), (-5.5, -34), (-6.2, -32.3), (-5.8,
    -32), (-8.2, -28.6), (-7.5, -28.3), (-13.9, -16.5), (-18.6, -15.2), (-20.6, -11.1), (-19.3, -7.1), (-26.3, 5.7),
    (-26.7, 5.3), (-30, 11.4), (-23.6, 14.7), (-23, 13.1), (-23.3, 12.7), (-20.6, 8.4), (-21.3, 8.4), (-19.6, 5),
    (-14.6, 7.7), (-12.2, 8), (-11.2, 11.7), (-7.8, 13.4), (-4.8, 12.4), (-0.4, 14.7), (-2.8, 19.1), (4.3, 22.8),
    (6.3, 18.8), (10, 20.8), (12, 20.1), (13, 18.1), (13, 16.4), (15.4, 15.4), (16, 14.4), (16.7, 12.7), (16.4, 10),
    (14, 8.7), (14, 6.7), (14.7, 6.3), (16.4, 3), (15.7, 1.3), (19.1, 1.3), (20.1, -1.1), (19.7, -2.4), (21.1,
    -4.1), (28.8, -1.7), (30.8, -10.1), (22.1, -12.5), (22.1, -11.8), (19.7, -12.5), (11.3, -15.8), (10, -15.8), (9,
    -19.9), (5.3, -21.6), (1.6, -20.2), (-4.5, -23.9)]
BASIL_UP = [(-14.9, -5.4), (-17.9, 0.6), (-10.2, 4.3), (-11.9, 8), (-10.9, 11.4), (-7.8, 13.1), (-4.5, 11.7), (-2.8,
    8.4), (4.3, 12.1), (7.6, 5.3), (11, 7.3), (14.3, 6.3), (16, 3), (15, 0), (11.7, -1.7), (14.7, -8.1), (7.6,
    -11.8), (9.6, -15.8), (8.6, -19.5), (5.3, -21.2), (1.6, -19.9), (-0.1, -15.8), (-7.5, -19.9), (-10.2, -14.2),
    (-14.2, -16.2), (-18.3, -14.8), (-19.9, -11.1), (-18.9, -7.1)]


# ---------------------------------------------------------------- the Statue of Liberty (New York, 1886; torch at 93 m)
def liberty():
    k = Kit('liberty')
    cu, cu2, stone, stone2 = M((0.45, 0.72, 0.63)), M((0.33, 0.57, 0.51)), M((0.8, 0.75, 0.66)), M((0.62, 0.57, 0.5))
    gold, dark = M((0.95, 0.74, 0.25)), M((0.2, 0.2, 0.2))
    # Fort Wood: the eleven-pointed star, from its outline on the map (turned to the statue's heading)
    star = STAR
    k.prism(stone2, star, -4, 8.6)
    k.prism(stone, [(x * 1.012, y * 1.012) for x, y in star], 8.6, 9.6)
    k.prism(M((0.42, 0.55, 0.3)), [(x * 0.95, y * 0.95) for x, y in star], 9.6, 9.75)   # its grass roof
    # the pedestal: a stepped foot, then a tapering block with a recessed loggia on each side
    k.prism(stone, rect(39.8, 39.8), 9, 13)
    k.prism(stone, rect(36, 36), 13, 14)
    k.prism(stone, rect(33, 33), 14, 18, rect(25.5, 25.5))
    k.prism(stone2, rect(20.5, 20.5), 18, 21)
    k.prism(stone, rect(19.2, 19.2), 21, 30, rect(18.4, 18.4))
    k.prism(stone, rect(18.8, 18.8), 30, 31.2)
    k.prism(stone, rect(17.4, 17.4), 31.2, 44, rect(16.0, 16.0))
    k.prism(stone, rect(17.6, 17.6), 43, 44.6)
    k.prism(stone, rect(19, 19), 44.6, 45.6)
    k.prism(stone, rect(15.5, 15.5), 45.6, 47)
    for P, L in sides(16.5, 16.5):
        k.pane(dark, P, L / 2, 32.5, 9.4, 8.6, d=-0.42)
        for i in range(5):
            u = L / 2 + (i - 2) * 2.35
            k.bar(stone, P(u, 32.4, -0.6), P(u, 41.2, -0.6), 0.75, 0.75)
        k.bar(stone, P(L / 2 - 5.2, 41.6, -0.5), P(L / 2 + 5.2, 41.6, -0.5), 0.9, 1.1)
    for P, L in sides(18.9, 18.9):
        for i in range(-4, 5):                                                    # the band of shields
            k.pane(stone2, P, L / 2 + i * 1.9, 27.0, 1.2, 1.4, d=-0.05)
        k.pane(dark, P, L / 2, 21.4, 2.2, 3.4, d=-0.1)
    # the figure, from its feet at 47 m; it looks along +y, the torch in its right hand (+x)
    with k.at(0, 0, 47):
        robe(k, cu, [(0, 5.9, 5.3, 0, 0, .085), (3, 5.6, 5.0, 0, 0, .09), (8, 5.15, 4.5, 0, 0, .08), (13, 4.85, 4.05, 0, 0, .07),
                     (18, 4.6, 3.55, 0, 0.1, .055), (21.5, 4.3, 3.05, 0, 0.15, .04), (24.5, 4.3, 2.8, 0, 0.1, .03), (26.6, 4.1, 2.5, 0, 0, .02),
                     (27.7, 2.9, 1.9, 0, 0, 0), (28.3, 1.35, 1.25, 0, 0.15, 0), (30, 1.15, 1.15, 0, 0.3, 0)], 54, 13)
        # the mantle: gathered on her left shoulder, falling in long curves to the right knee
        for i in range(8):
            f = i / 7
            k.rope(cu, [(-3.5, 1.4, 26.0 - f * 2.2), (-2.0, 3.1 + f * .25, 22.8 - f * 4.6), (1.0, 3.7 + f * .55, 18.8 - f * 6.4), (3.9, 2.5 + f * .7, 16.6 - f * 7.2), (5.0, -0.4, 15.4 - f * 7.4)], 0.46 - f * .12, 5)
        # and the end of it hanging from her left arm
        k.loft(cu, [[(-5.5, 2.4, z), (-4.2, 3.4 + o, z), (-3.2, 2.6, z), (-3.9, .4, z), (-5.6 - o, .2, z)] for z, o in ((7.5, .35), (13, .15), (19.8, 0))], True, True)
        for x, y in ((-5.0, 2.9), (-4.5, 3.4), (-3.7, 3.2)):
            k.rope(cu2, [(x, y, 19), (x - .05, y + .15, 13), (x - .1, y + .3, 7.7)], .15, 4)
        # the head: face, hair rolled back, the diadem and its seven rays
        k.ball(cu, 2.0, (0, 0.5, 32.2), 16, 9, 0.88, 1.0, 1.22)
        k.ball(cu2, 2.05, (0, -0.25, 32.5), 14, 8, 1.0, 0.95, 1.08)
        k.ball(cu2, 0.95, (0, -2.0, 31.6), 8, 5)
        k.prism_y(cu, [(-0.27, 31.5), (0.27, 31.5), (0.12, 32.9), (-0.12, 32.9)], 2.2, 2.95)
        for s in (-1, 1):
            k.ball(cu2, 0.3, (s * 0.72, 2.18, 32.75), 8, 4, 1.3, 0.6, 0.7)
        k.bar(cu2, (-0.5, 2.28, 30.95), (0.5, 2.28, 30.95), 0.3, 0.22)
        for i in range(12):
            a, b = PI * (i / 12) - 0.0, PI * ((i + 1) / 12)
            k.bar(cu, (2.15 * cos(a), 0.15 + 2.3 * sin(a), 34.0), (2.15 * cos(b), 0.15 + 2.3 * sin(b), 34.0), 0.4, 1.3)
        for i in range(7):
            a = PI * (0.08 + 0.84 * i / 6)
            d = Vector((cos(a), sin(a) * 0.62, 0.62)).normalized()
            p = Vector((2.0 * cos(a), 0.15 + 2.0 * sin(a), 34.5))
            k.tube(cu, p, p + d * 3.5, 0.3, 5, 0.04)
        # the raised arm, the torch and its gilded flame
        k.tube(cu, (3.0, 0, 25.2), (4.9, 0.5, 30.4), 1.75, 12, 1.5)
        k.tube(cu, (4.7, 0.45, 29.8), (5.6, 0.9, 36.4), 1.45, 12, 0.85)
        k.tube(cu2, (4.75, 0.45, 30.2), (4.5, 0.2, 27.0), 1.75, 12, 2.0)
        k.ball(cu, 1.0, (5.65, 0.95, 37.1), 10, 6, 1, 1, 1.15)
        with k.at(5.7, 1.0, 0):
            k.cyl(cu2, 0.35, 34.8, 39.2, n=8, r2=0.7)
            k.lathe(cu, [(0.7, 39.0), (1.0, 39.6), (2.1, 40.2), (2.1, 40.5)], n=16)
            for i in range(16):
                a = TAU * i / 16
                k.bar(cu2, (2.0 * cos(a), 2.0 * sin(a), 40.5), (2.0 * cos(a), 2.0 * sin(a), 41.5), 0.12, 0.12)
            k.lathe(cu2, [(2.08, 41.4), (2.08, 41.6)], n=16, cap1=False)
            k.cyl(cu2, 1.05, 40.5, 42.2, n=10, r2=1.25)
            k.lathe(G('flame', (1.0, 0.74, 0.25)), [(0.95, 42.2), (1.45, 43.0), (1.35, 44.0), (0.8, 45.1), (0.25, 46.0)], n=9, a0=0.2)
        # the left arm holding the tablet against her side
        k.tube(cu, (-3.3, 0, 25.4), (-4.7, 0.9, 20.6), 1.65, 12, 1.4)
        k.tube(cu, (-4.7, 0.8, 20.5), (-3.9, 3.7, 19.6), 1.25, 10, 0.75)
        with k.at(m=Matrix.Translation((-4.0, 3.2, 22.6)) @ Matrix.Rotation(0.42, 4, 'Z') @ Matrix.Rotation(-0.2, 4, 'X')):
            k.box(cu, (4.1, 0.6, 7.1), (0, 0, 0))
            k.box(cu2, (3.4, 0.7, 0.35), (0, 0.02, 1.1))
            k.box(cu2, (3.4, 0.7, 0.35), (0, 0.02, -0.3))
    # floodlights on the fort's roof
    for i in range(8):
        a = TAU * (i + .5) / 8
        k.box(G('lamp', (1.0, 0.95, 0.8)), (0.8, 0.8, 0.5), (24 * cos(a), 24 * sin(a), 10))
    return k.done()


# ---------------------------------------------------------------- the Colosseum (Rome, AD 80; 189 x 156 m, 48.5 m)
def colosseum():
    k = Kit('colosseum')
    trav, trav2, brick, dark = M((0.86, 0.77, 0.6)), M((0.74, 0.64, 0.48)), M((0.72, 0.5, 0.36)), M((0.24, 0.18, 0.14))
    A, B, a, b = 94.5, 78.0, 81.2, 65.0           # half-axes of the outer wall and of the inner ring behind it
    N = 80                                        # the arches all round
    # the bays, evenly spaced along the outer ellipse
    M_ = 2000
    L = [0.0]
    for i in range(M_):
        t = TAU * (i + 0.5) / M_
        L.append(L[-1] + hypot(A * sin(t), B * cos(t)) * TAU / M_)
    T, j = [], 0
    for i in range(N + 1):
        s = L[-1] * i / N
        while j < M_ and L[j + 1] < s:
            j += 1
        T.append(TAU * (j + (s - L[j]) / max(L[min(j + 1, M_)] - L[j], 1e-9)) / M_)

    def ring(rx, ry, i):
        """Bay i of an ellipse as a wall: u from 0 to 1 along it, d metres inward."""
        t0, t1 = T[i % N], T[i % N + 1]

        def P(u, z, d=0.0):
            t = t0 + (t1 - t0) * u
            return Vector(((rx - d) * cos(t), (ry - d) * sin(t), z))
        return P

    def arcade(rx, ry, i, z0, z1, m, depth, back, half=0.31):
        P0 = ring(rx, ry, i)
        w = (P0(1, 0) - P0(0, 0)).length
        P = lambda u, z, d=0.0: P0(u / w, z, d)
        r = w * half
        k.arch(m, P, 0, w, z0, z1, r, z0 + (z1 - z0) * 0.44, depth, back, 6)
        return P, w
    # the outer wall stands on the north side only: 4 storeys, three of arches and an attic
    lo, hi = 3, 39
    fl = [0, 10.5, 22.3, 34.0, 48.5]
    for i in range(lo, hi):
        for s in range(3):
            P, w = arcade(A, B, i, fl[s] - (2 if s == 0 else 0), fl[s + 1], trav, 3.0, dark)
            k.tube(trav, P(0, fl[s], -0.1), P(0, fl[s + 1] - 1.2, -0.1), 0.72, 6, caps=False)   # the half-columns
        P0 = ring(A, B, i)
        k.face(trav, [P0(0, 34), P0(1, 34), P0(1, 48.5), P0(0, 48.5)], P0(.5, 0, -1) - P0(.5, 0))
        k.bar(trav2, P0(0, 34.6, -0.2), P0(0, 46.6, -0.2), 1.1, 0.5)
        if i % 2:
            k.pane(dark, lambda u, z, d=0.0: P0(u, z, d), 0.5, 38.5, 0.2, 2.2)
        k.pane(trav2, lambda u, z, d=0.0: P0(u, z, d), 0.5, 43.4, 0.62, 0.7, d=-0.25)
        # entablatures, the wall's back and its top
        for z, h, o in ((10.0, 1.3, 0.75), (21.8, 1.3, 0.75), (33.5, 1.3, 0.75), (47.7, 1.7, 1.0)):
            q = [P0(0, z - h / 2, -o), P0(1, z - h / 2, -o), P0(1, z + h / 2, -o), P0(0, z + h / 2, -o)]
            k.face(trav, q, P0(.5, 0, -1) - P0(.5, 0))
            k.face(trav, [q[3], q[2], P0(1, z + h / 2, 0), P0(0, z + h / 2, 0)], (0, 0, 1))
            k.face(trav2, [q[0], q[1], P0(1, z - h / 2, 0), P0(0, z - h / 2, 0)], (0, 0, -1))
        k.face(trav2, [P0(0, 22, 2.6), P0(1, 22, 2.6), P0(1, 48.5, 2.6), P0(0, 48.5, 2.6)], P0(.5, 0, 1) - P0(.5, 0))
        k.face(trav, [P0(0, 48.5), P0(1, 48.5), P0(1, 48.5, 2.6), P0(0, 48.5, 2.6)], (0, 0, 1))
        # the terrace between the outer wall and the seating
        Q0 = ring(a, b, i)
        k.face(trav2, [P0(0, 34, 2.6), P0(1, 34, 2.6), Q0(1, 31), Q0(0, 31)], (0, 0, 1))
    # its two broken ends, shored with brick buttresses that step down to the lower ring
    for i, sg in ((lo, 1), (hi - 1, -1)):
        u = 0 if sg > 0 else 1
        P0, Q0 = ring(A, B, i), ring(a, b, i)
        step = [(0, 48.5), (3.2, 46), (5.2, 38), (8.2, 33), (11, 26), (13.1, 22)]
        for (d0, z0), (d1, z1) in zip(step, step[1:]):
            p, q = P0(u, 0, d0), P0(u, 0, d1)
            t = Vector((-(q - p).y, (q - p).x, 0)).normalized() * (-3.0 if sg > 0 else 3.0)
            for e in (Vector(), t):
                k.face(brick, [p + e, q + e, q + e + Vector((0, 0, z0)), p + e + Vector((0, 0, z0))], -t if e.length == 0 else t)
            k.face(brick, [p + Vector((0, 0, z0)), q + Vector((0, 0, z0)), q + t + Vector((0, 0, z0)), p + t + Vector((0, 0, z0))], (0, 0, 1))
            k.face(brick, [q + Vector((0, 0, z1 - 1)), q + t + Vector((0, 0, z1 - 1)), q + t + Vector((0, 0, z0)), q + Vector((0, 0, z0))], q - p)
        k.face(brick, [P0(u, 0), P0(u, 0) + t, P0(u, 48.5) + t, P0(u, 48.5)], P0(u, 0))
    # the inner ring, bare of its outer wall on the south side: two storeys of arches, a worn top
    rnd = random.Random(7)
    top = [rnd.uniform(22.6, 25.0) for _ in range(N + 1)]
    for i in list(range(hi - 1, N)) + [0, 1, 2, 3]:
        for s in range(2):
            P, w = arcade(a, b, i, fl[s] - (2 if s == 0 else 0), fl[s + 1], trav, 3.0, dark, 0.3)
            k.bar(trav, P(0, fl[s], -0.15), P(0, fl[s + 1], -0.15), 1.2, 0.6)
        P0 = ring(a, b, i)
        h0, h1 = top[i % N], top[(i + 1) % N]
        k.face(trav2, [P0(0, 22.3), P0(1, 22.3), P0(1, h1), P0(0, h0)], P0(.5, 0, -1) - P0(.5, 0))
        k.face(trav2, [P0(0, h0), P0(1, h1), P0(1, h1, 3), P0(0, h0, 3)], (0, 0, 1))
        for z in (10.2, 22.0):
            q = [P0(0, z - .5, -.6), P0(1, z - .5, -.6), P0(1, z + .5, -.6), P0(0, z + .5, -.6)]
            k.face(trav, q, P0(.5, 0, -1) - P0(.5, 0))
            k.face(trav, [q[3], q[2], P0(1, z + .5), P0(0, z + .5)], (0, 0, 1))
    # the seating, stepping down to the arena wall; ruined, so bare vault walls stand up between the wedges
    tiers = [(79, 62.8, 24, 31), (76, 60, 21, 28), (72, 56, 19, 23), (68, 52, 15.5, 18), (63.5, 47.5, 13.5, 13.5), (58, 42, 9.5, 9.5), (53, 36.5, 7, 7), (47.5, 31, 5, 5), (42.5, 25.5, 4, 4)]
    for q, ((rx0, ry0, zs0, zn0), (rx1, ry1, zs1, zn1)) in enumerate(zip(tiers, tiers[1:])):
        m = (trav2, brick, trav, brick)[q % 4]
        for i in range(N):
            nth = lo <= i < hi
            z0, z1 = (zn0 if nth else zs0), (zn1 if nth else zs1)
            P0, Q0 = ring(rx0, ry0, i), ring(rx1, ry1, i)
            k.face(m, [P0(0, z0), P0(1, z0), Q0(1, z0), Q0(0, z0)], (0, 0, 1))
            k.face(trav2, [Q0(0, z0), Q0(1, z0), Q0(1, z1), Q0(0, z1)], P0(.5, 0, 1) - P0(.5, 0))
            if q in (1, 3, 4) and i % 2 == q % 2:
                h = rnd.uniform(0.8, 3.2)
                k.bar(brick, P0(0, z0 + h / 2), Q0(0, z0 + h / 2), 0.9, h)
    k.face(trav2, [(42.5 * cos(t), 25.5 * sin(t), 0.35) for t in (TAU * i / 40 for i in range(40))], (0, 0, 1))
    for i in range(N):                                                                       # the arena wall
        P0 = ring(42.5, 25.5, i)
        k.face(trav, [P0(0, 0), P0(1, 0), P0(1, 4), P0(0, 4)], P0(.5, 0, 1) - P0(.5, 0))
    # the arena: its underground passages laid bare, and the piece of floor rebuilt at the east end
    for y in (-19, -15, -11, -7, -2.6, 2.6, 7, 11, 15, 19):
        x = 41 * math.sqrt(max(0, 1 - (y / 24.5) ** 2)) - 1.5
        x1 = min(x, 24)
        for x0 in range(int(-x), int(x1), 6):
            if (x0 + int(y * 3)) % 5:
                k.box(brick, (4.6, 1.0, 2.4), (min(x0 + 2.5, x1 - 2), y, 1.4))
    k.prism(M((0.8, 0.68, 0.48)), [p for p in ell(41, 24, 40) if p[0] > 24], 2.2, 2.9, cap0=True)
    # warm lamps inside the arches (the ruin is lit from within at night)
    lamp = G('arch', (1.0, 0.68, 0.34))
    for i in range(lo, hi):
        for s in range(3):
            P0 = ring(A, B, i)
            k.pane(lamp, P0, 0.5, fl[s] + 0.4, 0.14, 0.6, d=2.8)
    for i in list(range(hi, N)) + [0, 1, 2]:
        for s in range(2):
            k.pane(lamp, ring(a, b, i), 0.5, fl[s] + 0.4, 0.14, 0.6, d=2.8)
    ruin = M((0.42, 0.36, 0.31))
    # the walls left of the temple of Venus and Rome beside it, bare brick on their own mapped outline
    for h, ring in ((4.2, [(-109.7, -73.7), (-108.3, -73.6), (-108.0, -74.4), (-99.5, -74.2), (-99.4, -76.1), (-100.4, -75.9), (-100.1, -75.4), (-108.1, -75.4), (-108.0, -75.9), (-109.8, -76.0)]),
                    (4.2, [(-109.7, -68.4), (-108.2, -68.9), (-108.0, -69.2), (-99.6, -69.0), (-99.4, -70.9), (-100.4, -70.7), (-100.0, -70.1), (-108.1, -70.2), (-107.8, -71.1), (-109.8, -70.8)]),
                    (4.2, [(-109.5, -63.7), (-108.2, -63.6), (-107.9, -64.5), (-99.4, -64.3), (-99.2, -66.0), (-100.3, -65.6), (-107.9, -65.5), (-108.3, -66.0), (-109.6, -66.1)]),
                    (7.5, [(-128.6, -19.0), (-118.8, -18.7), (-118.7, -17.8), (-116.8, -17.6), (-116.9, -21.4), (-118.8, -21.1), (-118.7, -20.2), (-126.3, -20.1), (-126.4, -25.3), (-118.8, -25.4), (-119.2, -24.1), (-116.8, -24.2), (-117.0, -27.6), (-119.0, -27.4), (-118.9, -26.3), (-126.4, -26.3), (-126.7, -30.7), (-119.2, -30.7), (-118.9, -30.2), (-117.1, -30.0), (-116.9, -33.2), (-119.2, -33.2), (-119.1, -32.2), (-126.8, -32.1), (-126.7, -37.3), (-119.7, -37.1), (-119.4, -39.3), (-127.6, -39.0), (-127.6, -42.8), (-119.5, -42.7), (-119.5, -44.1), (-128.1, -44.0), (-128.1, -49.2), (-129.1, -49.0), (-128.9, -39.0), (-132.8, -39.0), (-133.0, -47.5), (-134.2, -48.0), (-133.9, -37.0), (-128.7, -37.0)]),
                    (4.2, [(-109.3, -47.4), (-107.7, -47.8), (-107.9, -48.4), (-104.2, -48.5), (-103.9, -49.3), (-109.3, -49.9)]),
                    (4.2, [(-109.4, -43.2), (-107.6, -43.1), (-107.7, -44.1), (-103.5, -44.0), (-103.2, -44.8), (-108.0, -44.6), (-107.6, -45.5), (-109.5, -45.7)]),
                    (4.2, [(-109.2, -38.5), (-107.9, -38.4), (-107.6, -39.3), (-105.2, -39.3), (-104.9, -40.2), (-109.3, -40.9)]),
                    (4.2, [(-109.5, -33.9), (-107.5, -34.0), (-106.6, -35.6), (-109.1, -36.1)]),
                    (4.2, [(-109.8, -53.8), (-107.8, -54.0), (-108.0, -55.1), (-101.9, -54.8), (-101.6, -55.6), (-107.8, -55.4), (-107.9, -56.4), (-109.5, -56.0)]),
                    (4.2, [(-109.4, -58.9), (-108.0, -58.9), (-108.2, -59.8), (-100.1, -59.7), (-99.2, -60.9), (-100.0, -61.2), (-100.2, -60.7), (-107.9, -60.6), (-108.1, -61.3), (-109.5, -61.2)])):
        k.prism(ruin, ring, -5, h)
    return k.done()


# ---------------------------------------------------------------- the Arc de Triomphe (Paris, 1836; 45 x 22 m, 49.5 m)
def arc():
    k = Kit('arc')
    st, st2, st3 = M((0.9, 0.85, 0.74)), M((0.78, 0.72, 0.61)), M((0.66, 0.6, 0.5))
    W, D = 45.0, 22.4
    a, zs, b, zb = 7.3, 21.9, 4.2, 14.5                       # the great arch and the two through the ends
    for P, L in (sides(W, D)[0], sides(W, D)[2]):
        k.arch(st, P, 0, L, 0, 34, a, zs, D, None, 16, jamb=False, reveal=st2)
        k.arch(st, P, 0, L, -2, 0, a, -1.9, 0, None, 2, rise=0.01)
        for z in (3.4,):
            for u, w in ((7.3, 14.6), (L - 7.3, 14.6)):
                k.bar(st, P(u - w / 2 - 0.6, z, 0), P(u + w / 2, z, 0), 1.4, 0.9)
        # impost and archivolt
        for u, w in ((7.6, 15.6), (L - 7.6, 15.6)):
            k.bar(st, P(u - w / 2, 21.3, 0), P(u + w / 2 - 0.3, 21.3, 0), 1.0, 1.1)
        k.rope(st2, [P(L / 2 - 7.9 * cos(PI * i / 14), zs + 7.9 * sin(PI * i / 14), -0.1) for i in range(15)], 0.5, 4)
        k.box(st, (1.6, 1.6, 3.0), P(L / 2, 30.7, -0.2))
        for s in (-1, 1):
            # the four great groups on their pedestals (La Marseillaise and the others): a crowd under a winged figure
            u = L / 2 + s * 14.6
            k.box(st, (8.6, 3.2, 5.2), P(u, 2.6, -0.9), atan(P))
            rnd = random.Random(int(u * 7))
            k.loft(st2, [[P(u + sx * w, z, d) for sx, d in ((-1, .3), (-.8, -.9), (.8, -.9), (1, .3))] for z, w in ((5.2, 3.9), (8.5, 3.6), (12, 2.7), (15.6, 1.2))], False, True)
            for row, (z, n, h, w) in enumerate(((5.2, 5, 4.6, 3.3), (8.2, 4, 4.2, 2.6))):
                for q in range(n):
                    x = (q / (n - 1) - .5) * 2 * w
                    lean = -x * .07 + rnd.uniform(-.12, .12)
                    with k.at(m=Matrix.Translation(P(u + x, z, -1.35 + .45 * row)) @ Matrix.Rotation(atan(P), 4, 'Z') @ Matrix.Rotation(lean, 4, 'Y')):
                        k.lathe(st, [(0.62, 0), (0.5, h * .4), (0.78, h * .74), (0.24, h * .85)], n=7)
                        k.ball(st, 0.42, (0, 0, h * .95), 7, 5)
                        r = rnd.choice((-1, 1))
                        k.tube(st, (r * .6, -.1, h * .72), (r * 1.25, -.5, h * rnd.uniform(.45, 1.12)), .24, 5, .16)
                        k.tube(st, (-r * .6, -.1, h * .72), (-r * .8, -.6, h * .42), .24, 5, .18)
                        k.tube(st, (r * .3, -.1, h * .4), (r * .75, -.5, 0), .36, 5, .2)
            for w_ in (-1, 1):                                                       # her wings, spread
                for q in range(4):
                    k.face(st, [P(u + w_ * .4, 15.2 - q * .5, -.95 - q * .06), P(u + w_ * (3.7 - q * .25), 18.6 - q * 1.25, -.8 - q * .06), P(u + w_ * (3.6 - q * .35), 17.0 - q * 1.25, -.8 - q * .06), P(u + w_ * .6, 13.6 - q * .5, -.95 - q * .06)], P(0, 0, -1) - P(0, 0))
            with k.at(m=Matrix.Translation(P(u, 12.0, -1.0)) @ Matrix.Rotation(atan(P), 4, 'Z')):
                k.lathe(st, [(1.05, 0), (0.62, 2.0), (0.8, 3.1), (0.26, 3.7)], n=9)
                k.ball(st, 0.52, (0, 0, 4.2), 8, 5)
                k.tube(st, (.6, 0, 3.0), (1.5, -.3, 5.2), .26, 5, .16)
                k.tube(st, (-.6, 0, 3.0), (-1.7, -.4, 2.4), .26, 5, .16)
            # the relief over each group
            k.box(st, (10.2, 0.7, 4.8), P(u, 26.4, 0.0), atan(P))
            k.pane(st3, P, u, 24.5, 9.2, 3.8, d=-0.42)
            for q in range(9):
                k.box(st2, (0.7, 0.5, 2.6), P(u - 4 + q, 25.9 + 0.3 * (q % 2), -0.5), atan(P))
            # Victories in the corners over the arch
            q0, q1 = P(L / 2 + s * 8.0, 26.6, -.25), P(L / 2 + s * 5.2, 30.4, -.3)
            k.tube(st2, q0, q1, .55, 7, .75)
            k.ball(st2, .5, P(L / 2 + s * 4.6, 31.2, -.3), 7, 5)
            k.tube(st2, q1, P(L / 2 + s * 2.9, 31.0, -.35), .24, 5)
            for q in range(3):
                k.face(st2, [P(L / 2 + s * 5.6, 30.0 - q * .4, -.2 - q * .05), P(L / 2 + s * (8.6 + q * .2), 32.6 - q * 1.1, -.12 - q * .05), P(L / 2 + s * (8.8 + q * .2), 31.4 - q * 1.1, -.12 - q * .05), P(L / 2 + s * 6.2, 29.0 - q * .4, -.2 - q * .05)], P(0, 0, -1) - P(0, 0))
    for P, L in (sides(W, D)[1], sides(W, D)[3]):
        k.arch(st, P, 0, L, 0, 34, b, zb, (W - 2 * a) / 2, None, 10, reveal=st2)
        k.arch(st, P, 0, L, -2, 0, b, -1.9, 0, None, 2, rise=0.01)
        k.box(st, (12, 0.7, 4.4), P(L / 2, 26.4, 0), atan(P))
        k.pane(st3, P, L / 2, 24.6, 11, 3.5, d=-0.42)
        k.rope(st2, [P(L / 2 - 4.7 * cos(PI * i / 10), zb + 4.7 * sin(PI * i / 10), -0.1) for i in range(11)], 0.4, 4)
        k.bar(st, P(-0.5, 21.3, 0), P(L + 0.5, 21.3, 0), 1.0, 1.1)
        k.bar(st, P(-0.5, 3.4, 0), P(L / 2 - b, 3.4, 0), 1.2, 0.9)
        k.bar(st, P(L / 2 + b, 3.4, 0), P(L + 0.5, 3.4, 0), 1.2, 0.9)
    # inside the great arch: the piers' walls, open to the side passages, carved with names
    for x, ang in ((-a, PI / 2), (a, -PI / 2)):
        P = wall(x, -D / 2 if x < 0 else D / 2, ang)
        k.arch(st, P, 0, D, 0, zs, b, zb, 0, None, 10)
        k.bar(st, P(0, 21.3, 0), P(D, 21.3, 0), 0.5, 1.0)
        for u in (4.0, D - 4.0):
            k.pane(st3, P, u, 6, 5.0, 12.5, d=-0.05)
    for i in range(1, 9):                                                          # coffers in the vault
        y = -D / 2 + D * i / 9
        k.rope(st, [(-(a - .1) * cos(PI * j / 12), y, zs + (a - .1) * sin(PI * j / 12)) for j in range(13)], 0.22, 4)
    # the frieze, the cornice on its brackets, the attic with its shields, the parapet
    k.prism(st, rect(W, D), 34, 38)
    for P, L in sides(W, D):
        n = int(L / 1.15)
        for i in range(n):
            k.box(st2, (0.55, 0.36, 2.0 + 0.25 * (i % 3)), P((i + .5) * L / n, 35.9, -0.1), atan(P))
    for P, L in sides(W + 1.4, D + 1.4):
        n = int(L / 1.6)
        for i in range(n):
            k.box(st, (0.7, 1.3, 0.9), P((i + .5) * L / n, 38.2, 0.0), atan(P))
    k.prism(st, rect(49.6, 27), 38.6, 40.4, cap0=True)
    k.prism(st, rect(W + 0.6, D + 0.6), 40.4, 47.2)
    for P, L in sides(W + 0.6, D + 0.6):
        n = 10 if L > 30 else 5
        for i in range(n):
            u = (i + .5) * L / n
            k.box(st, (0.8, 0.7, 6.0), P(u - L / n / 2, 43.6, 0), atan(P))
            with k.at(m=Matrix.Translation(P(u, 43.8, 0.05)) @ Matrix.Rotation(atan(P), 4, 'Z') @ Matrix.Rotation(PI / 2, 4, 'X')):
                k.cyl(st2, 1.35, 0, 0.35, n=14)
                k.cyl(st, 0.95, 0.35, 0.5, n=14)
    k.prism(st, rect(W + 2.6, D + 2.6), 47.2, 48.2, cap0=True)
    k.prism(st, rect(W + 1, D + 1), 48.2, 49.5)
    k.prism(st3, rect(W - 1, D - 1), 49.5, 49.55)
    # the eternal flame, and lamps up the vault
    k.cyl(M('dark'), 1.4, 0, 0.35, n=16)
    k.cyl(G('flame', (1.0, 0.7, 0.25)), 0.35, 0.35, 1.3, n=8, r2=0.0)
    for x in (-6.6, 6.6):
        for y in (-7, 7):
            k.box(G('lamp', (1.0, 0.86, 0.6)), (0.6, 0.9, 0.35), (x, y, 0.3))
    return k.done()


def atan(P):
    d = P(1, 0) - P(0, 0)
    return math.atan2(d.y, d.x)


# ---------------------------------------------------------------- Tower Bridge (London, 1894; towers 65 m, 244 m long)
def tower_bridge():
    k = Kit('towerbridge')
    st, st2, slate, dark = M((0.84, 0.79, 0.68)), M((0.66, 0.61, 0.52)), M((0.36, 0.4, 0.46)), M((0.16, 0.18, 0.22))
    blue, white, gold, win = M((0.3, 0.56, 0.74)), M((0.9, 0.92, 0.92)), M((0.9, 0.7, 0.24)), G('window', (1.0, 0.82, 0.5))
    Y, DZ = 41.2, 8.6                                  # the towers' distance from mid-span; the deck

    def turret(x, y, z0, z1, r, cone):
        k.cyl(st, r, z0, z1, x, y, 8, a0=PI / 8, smooth=False)
        for z in (z0 + (z1 - z0) * f for f in (0.3, 0.62, 1.0)):
            k.cyl(st, r + 0.3, z - 0.5, z + 0.2, x, y, 8, a0=PI / 8, cap0=True, smooth=False)
        k.cyl(slate, r + 0.1, z1 + 0.2, z1 + cone, x, y, 8, 0.0, a0=PI / 8)
        k.cyl(gold, 0.16, z1 + cone - 0.6, z1 + cone + 1.6, x, y, 5)
    for s in (-1, 1):
        y0 = s * Y
        # the pier: a great stone boat in the river
        pier = [(-24, 0), (-17, -9.5), (-9, -11.5), (9, -11.5), (17, -9.5), (24, 0), (17, 9.5), (9, 11.5), (-9, 11.5), (-17, 9.5)]
        k.prism(st2, [(x, y0 + y) for x, y in pier], -14, 5.6)
        k.prism(st, [(x * 1.02, y0 + y * 1.03) for x, y in pier], 5.6, 6.8)
        W, D = 15.0, 10.4                              # the tower between its turrets
        for i, (P, L) in enumerate(sides(W, D, 0, y0)):
            if i % 2 == 0:                             # the road's arch right through
                k.arch(st, P, 0, L, 6, 21, 4.6, 13.2, D, None, 8, 4.6, True, reveal=st2)
                k.face(st, [P(0, 21), P(L, 21), P(L, 47), P(0, 47)], P(0, 0, -1) - P(0, 0))
                k.rope(st2, [P(L / 2 + 5.0 * t, 13.2 + 5.2 * (1 - abs(t) ** 1.7), -0.1) for t in (-1, -.7, -.35, 0, .35, .7, 1)], 0.35, 4)
            else:
                k.face(st, [P(0, 6), P(L, 6), P(L, 47), P(0, 47)], P(0, 0, -1) - P(0, 0))
            for z in (21.5, 29.5, 37.5, 46.6):         # string courses
                k.bar(st, P(0, z, 0), P(L, z, 0), 0.7, 0.9)
            n = 3 if i % 2 == 0 else 2                 # Gothic windows, storey by storey
            for z, h in ((23, 3.4), (31, 3.6), (39.4, 4.2)):
                for q in range(n):
                    u = L * (q + .5) / n
                    k.pane(st2, P, u, z - .3, 2.9, h, 1.9, -0.05)
                    for dx in (-0.62, 0.62):
                        k.pane(win if (q + int(z)) % 2 else dark, P, u + dx, z, 0.95, h - .4, 1.0, -0.12)
            # a stepped gable with its own window over each face
            g = 6.4 if i % 2 == 0 else 5.2
            with k.at(*P(L / 2, 0, 0.3), atan(P)):
                k.prism_y(st, [(-g, 47), (g, 47), (g, 49), (0.7, 57.5), (-0.7, 57.5), (-g, 49)], -0.5, 0.8)
                k.cyl(gold, 0.15, 57.4, 59.2, 0, 0.1, 5)
            k.pane(win, P, L / 2, 49, 2.0, 2.4, 1.4, -0.3)
        for sx in (-1, 1):
            for sy in (-1, 1):
                turret(sx * W / 2, y0 + sy * D / 2, 6, 49.5, 1.9, 8.5)
        # the steep slate roof, its lantern and gilt finial
        k.prism(slate, rect(14.6, 10, 0, y0), 47, 58.5, rect(5.6, 2.6, 0, y0))
        k.prism(st, rect(5.2, 2.6, 0, y0), 58.5, 60)
        k.prism(slate, rect(4.6, 2.4, 0, y0), 60, 63.2, rect(0.6, 0.3, 0, y0))
        k.cyl(gold, 0.2, 63, 65, 0, y0, 6)
        # the abutment tower at the bank end
        ya = s * 138.0
        for i, (P, L) in enumerate(sides(17, 7, 0, ya)):
            if i % 2 == 0:
                k.arch(st, P, 0, L, -8, 21, 5.4, 12.2, 7, None, 8, 4.4, True, reveal=st2)
            else:
                k.face(st, [P(0, -8), P(L, -8), P(L, 21), P(0, 21)], P(0, 0, -1) - P(0, 0))
                k.pane(dark, P, L / 2, 11, 1.4, 3, 1.2)
            k.bar(st, P(0, 20.8, 0), P(L, 20.8, 0), 0.9, 1.0)
        k.prism(slate, rect(16, 6.4, 0, ya), 21, 26.5, rect(11, 0.6, 0, ya))
        for sx in (-1, 1):
            for sy in (-1, 1):
                turret(sx * 8.5, ya + sy * 3.5, -8, 22.5, 1.5, 5)
        # the suspended span: the chain (two curved chords with a web between, blue and white) and its hangers
        for sx in (-1, 1):
            x = sx * 9.0

            def chain(f, up):
                """From the main tower (f 0) down to the low point, then up to the abutment tower (f 1)."""
                y = Y + 5.4 + f * (134.6 - Y - 5.4)
                lo = 11.8 + (43.5 - 11.8) * (1 - f / 0.72) ** 2 if f < 0.72 else 11.8 + (20.5 - 11.8) * ((f - 0.72) / 0.28) ** 1.4
                thick = 3.6 * sin(PI * f / 0.72) if f < 0.72 else 1.6 * sin(PI * (f - 0.72) / 0.28)
                return Vector((x, s * y, lo + (max(thick, 0) + 0.5 if up else 0)))
            n = 18
            for i in range(n):
                f0, f1 = i / n, (i + 1) / n
                k.bar(blue, chain(f0, 1), chain(f1, 1), 0.7, 0.6)
                k.bar(blue, chain(f0, 0), chain(f1, 0), 0.7, 0.6)
                k.bar(white, chain(f0, i % 2), chain(f1, not i % 2), 0.35, 0.3)
                if i:
                    p = chain(f0, 0)
                    k.bar(white, p, (p.x, p.y, DZ), 0.24, 0.24)
            k.bar(blue, (x, s * (Y + 5.2), DZ + 0.2), (x, s * 134.5, DZ + 0.2), 0.7, 2.6)
            k.bar(white, (x, s * (Y + 5.2), DZ + 1.6), (x, s * 134.5, DZ + 1.6), 0.8, 0.3)
        k.box(st2, (18, 134.6 - Y - 5, 1.2), (0, s * (134.6 + Y + 5) / 2, DZ - 1.15))
        # half the bascule: the leaf, deep at the pier and thin at the middle
        for sx in (-1, 1):
            m = 8
            for i in range(m):
                y1, y2 = 31 * i / m, 31 * (i + 1) / m
                h1, h2 = 0.9 + 5.2 * (y1 / 31) ** 2, 0.9 + 5.2 * (y2 / 31) ** 2
                q = [(sx * 8.4, s * y1, DZ - .5), (sx * 8.4, s * y2, DZ - .5), (sx * 8.4, s * y2, DZ - .5 - h2), (sx * 8.4, s * y1, DZ - .5 - h1)]
                k.face(blue, q, (sx, 0, 0))
                k.face(blue, q, (-sx, 0, 0))
                k.bar(white, q[1], q[2], 0.4, 0.4)
            k.bar(blue, (sx * 8.7, 0, DZ + 0.3), (sx * 8.7, s * 36, DZ + 0.3), 0.5, 1.6)
            k.bar(white, (sx * 8.7, 0, DZ + 1.25), (sx * 8.7, s * 36, DZ + 1.25), 0.6, 0.25)
        k.box(st2, (16.4, 36, 0.8), (0, s * 18, DZ - 0.95))
    # the two high walkways: glazed lattice girders between the towers
    for sx in (-1, 1):
        x, L = sx * 5.6, 2 * (Y - 5.2)
        k.box(white, (3.4, L, 0.8), (x, 0, 40.4))
        k.box(slate, (3.6, L, 0.7), (x, 0, 46.2))
        k.box(M((0.42, 0.55, 0.62)), (2.8, L, 5.2), (x, 0, 43.4))
        for e in (-1, 1):
            xe = x + e * 1.65
            for i in range(14):
                y1, y2 = -L / 2 + L * i / 14, -L / 2 + L * (i + 1) / 14
                k.bar(blue, (xe, y1, 40.8), (xe, y2, 45.8), 0.25, 0.3)
                k.bar(blue, (xe, y1, 45.8), (xe, y2, 40.8), 0.25, 0.3)
                k.bar(white, (xe, y1, 40.6), (xe, y1, 46), 0.3, 0.3)
            k.bar(G('walk', (0.75, 0.9, 1.0)), (xe + e * .2, -L / 2, 40.2), (xe + e * .2, L / 2, 40.2), 0.2, 0.3)
    return k.done()


# ---------------------------------------------------------------- the Leaning Tower (Pisa, 1372; 56 m, 4 degrees)
def pisa():
    k = Kit('pisa')
    m, m2, dark = M((0.94, 0.91, 0.84)), M((0.8, 0.76, 0.68)), M((0.42, 0.38, 0.34))
    k.lathe(m2, [(11.5, -2), (11.5, 0.35), (9.0, 0.35)], n=32, cap1=False)
    k.cyl(m2, 9.4, 0, 0.4, n=32)
    # +y is the way it leans (nearly due south); the foot sinks into its ring on that side
    with k.at(m=Matrix.Translation((0, 0, 0.2)) @ Matrix.Rotation(-math.radians(3.97), 4, 'X')):
        R = 7.7
        k.cyl(m, R, -1.2, 11, n=45)
        for i in range(15):                             # the ground floor: blind arches between half-columns
            a = TAU * i / 15
            P = lambda u, z, d=0.0, a=a: Vector(((R - d) * cos(a + u / R), (R - d) * sin(a + u / R), z))
            k.tube(m, P(0, 0.4, -0.15), P(0, 7.8, -0.15), 0.34, 6)
            k.box(m, (1.0, 0.9, 0.5), P(0, 8.0, -0.15), a)
            w = TAU * R / 15
            k.rope(m, [P(w / 2 - 1.45 * cos(PI * j / 6), 8.2 + 1.45 * sin(PI * j / 6), -0.12) for j in range(7)], 0.26, 4)
            k.pane(m2, P, w / 2, 6.6, 0.9, 0.9, 0.7, -0.05) if i % 2 else None
        k.pane(dark, lambda u, z, d=0.0: Vector((u, -R + d, z)), 0, 0.4, 1.7, 3.6, 0.9, -0.12, True)
        z = 11.0
        for f in range(6):                              # six open galleries of thirty columns
            H = 6.1
            k.lathe(m, [(R - 0.2, z - 0.3), (R + 0.35, z), (R + 0.35, z + 0.3), (R - 1.6, z + 0.3)], n=45, cap1=False)
            k.cyl(m2, R - 1.35, z, z + H, n=30, cap1=False)
            for i in range(30):
                a = TAU * i / 30
                rr = R - 0.12
                w = TAU * rr / 30
                P = lambda u, zz, d=0.0, a=a: Vector(((rr - d) * cos(a + u / rr), (rr - d) * sin(a + u / rr), zz))
                k.tube(m, P(0, z + 0.3, 0.2), P(0, z + 3.9, 0.2), 0.19, 5)
                k.box(m, (0.6, 0.5, 0.35), P(0, z + 4.0, 0.2), a)
                k.arch(m, P, 0, w, z + 4.1, z + H, w * 0.4, z + 4.15, 0.45, None, 5)
                if i % 5 == f % 5:
                    k.pane(dark, lambda u, zz, d=0.0, a=a: Vector(((R - 1.35 - d) * cos(a + u / 6.3), (R - 1.35 - d) * sin(a + u / 6.3), zz)), 0.6, z + 0.4, 0.9, 2.2, 0.5)
            z += H
        k.lathe(m, [(R - 0.2, z - 0.3), (R + 0.35, z), (R + 0.35, z + 0.35)], n=45)
        # the bell chamber, set back, with its bells
        r = 5.4
        for i in range(12):
            a = TAU * i / 12
            w = TAU * r / 12
            P = lambda u, zz, d=0.0, a=a: Vector(((r - d) * cos(a + u / r), (r - d) * sin(a + u / r), zz))
            big = i % 2 == 0
            k.arch(m, P, 0, w, z + 0.3, z + 6.6, w * (0.36 if big else 0.2), z + (3.6 if big else 2.6), 0.9, M((0.2, 0.17, 0.15)), 6)
            k.tube(m, P(0, z + .3, -0.1), P(0, z + 5.4, -0.1), 0.2, 5)
            if big:
                k.lathe(M((0.55, 0.45, 0.25)), [(0.62, z + 2.6), (0.45, z + 3.1), (0.36, z + 3.8), (0.1, z + 4.0)], *P(w / 2, 0, 0.45)[:2], n=8)
        k.lathe(m, [(r, z + 6.4), (r + 0.4, z + 6.8), (r + 0.4, z + 7.3), (r - 0.4, z + 7.3), (r - .4, z + 7)], n=36)
        for i in range(36):
            a = TAU * i / 36
            k.bar(m2, ((R + .1) * cos(a), (R + .1) * sin(a), z + .3), ((R + .1) * cos(a), (R + .1) * sin(a), z + 1.4), 0.07, 0.07)
        k.lathe(m2, [(R + .1, z + 1.35), (R + .1, z + 1.45)], n=36, cap1=False)
        for i in range(6):
            a = TAU * i / 6
            k.box(G('lamp', (1.0, 0.9, 0.7)), (0.4, 0.4, 0.3), (6.5 * cos(a), 6.5 * sin(a), z + .5))
    return k.done()


# ---------------------------------------------------------------- Pisa Cathedral and its baptistery, beside the tower
def pisa_cathedral():
    k = Kit('pisacathedral')
    m, m2, band = M((0.94, 0.91, 0.84)), M((0.8, 0.76, 0.68)), M((0.6, 0.6, 0.58))
    lead, lead2, dark, wood = M((0.6, 0.62, 0.62)), M((0.52, 0.54, 0.55)), M((0.2, 0.2, 0.22)), M((0.36, 0.27, 0.2))
    tile, win = M((0.62, 0.42, 0.33)), G('window', (1.0, 0.8, 0.5))
    # the origin is under the dome; +y runs down the nave to the west front, 65 m off; +x is north

    def arcade(P, L, n, z0, z1, r=.24, lit=0):
        """Blind arches on half-columns along a wall, with a grey course at every other height and a cornice."""
        w = L / n
        for i in range(n + 1):
            k.tube(m, P(i * w, z0, -.12), P(i * w, z1 - w * .5 - 1.1, -.12), r, 4, caps=False)
            k.pane(m, P, i * w, z1 - w * .5 - 1.1, r * 3, .4, d=-.42)
        for i in range(n):
            c, zs = (i + .5) * w, z1 - w * .5 - .7
            k.rope(m, [P(c - w * .46 * cos(PI * j / 4), zs + w * .46 * sin(PI * j / 4), -.14) for j in range(5)], .17, 3)
            if i % 2:
                k.pane(dark if not lit or i % lit else win, P, c, z0 + (zs - z0) * .3, min(1.1, w * .3), (zs - z0) * .5, .5, -.06, True)
            else:                                       # Pisa's own ornament: a lozenge sunk in the head of the arch
                q = min(.8, w * .24)
                k.face(band, [P(c - q, zs - .2, -.07), P(c, zs - .2 - q, -.07), P(c + q, zs - .2, -.07), P(c, zs - .2 + q, -.07)], P(c, 0, -1) - P(c, 0, 0))
        k.bar(m2, P(0, z1, 0), P(L, z1, 0), .9, .5)
        for z in (z0 + 1.6, z0 + 3.2, z0 + 4.8):
            if z < z1 - w * .5 - 1.4:
                k.bar(band, P(0, z, 0), P(L, z, 0), .1, .3)

    def body(w, d, x, y, z0, z1, bay=5.2, skip=(), lit=0):
        """A box of a building with arcades on its four walls but those skipped."""
        k.prism(m, rect(w, d, x, y), z0, z1)
        for i, (P, L) in enumerate(sides(w, d, x, y)):
            if i not in skip:
                arcade(P, L, max(2, round(L / bay)), max(z0, .4), z1, lit=lit)

    # three broad steps of marble all round
    for i in range(3):
        g = 5.4 - i * 1.4
        for w, d, x, y in ((36, 90, 0, 20), (64.6, 25, -.4, -.3)):
            k.prism(m2, rect(w + g * 2, d + g * 2, x, y), -2, -.1 + i * .2)
    # the double aisles, the galleries over them, the nave; then the same crosswise for the transepts
    aisle, gal, top = 13.5, 20.5, 28.0
    body(36, 53, 0, 38.5, -1, aisle, skip=(0, 2))
    body(36, 12, 0, -18.8, -1, aisle, skip=(2,))
    body(64.6, 25, -.4, -.3, -1, aisle)
    for w, d, x, y, z in ((36, 53, 0, 38.5, 3.2), (36, 12, 0, -18.8, 3.2)):
        k.prism(lead, rect(w + .8, d + .4, x, y), aisle, aisle + z, rect(24.6, d + .4, x, y))
    body(24.6, 52.6, 0, 38.5, aisle, gal, 3.9, skip=(0, 2))
    k.prism(lead, rect(25.2, 53, 0, 38.5), gal, gal + 2.4, rect(14.2, 53, 0, 38.5))
    body(13.6, 88, 0, 20.5, gal, top, 4.2, skip=(2,), lit=3)
    k.gable(lead, 14.6, 88.6, top, 4.6, 0, 20.5, 0, m)
    k.prism(lead, rect(65.4, 25.6, -.4, -.3), aisle, aisle + 3.6, rect(65.4, 12.4, -.4, -.3))
    body(64.2, 11.8, -.4, -.3, aisle + 3, 24.4, 3.9, lit=3)
    k.gable(lead, 12.8, 64.8, 24.4, 4.2, -.4, -.3, PI / 2, m)
    # the round ends: the great apse in the east, a small one on either transept
    for x, y, r, a0, z1, z2 in ((0, -24.6, 8.6, PI, 14, 22.5), (-32.2, -.3, 5.4, PI / 2, 10, 15), (31.6, -.3, 5.4, -PI / 2, 10, 15)):
        pts = [(x + r * cos(a0 + PI * i / 14), y + r * sin(a0 + PI * i / 14)) for i in range(15)]
        k.prism(m, pts, -1, z2)
        for i in range(0, 14, 2):
            a, b = pts[i], pts[i + 2]
            c = pts[i + 1]
            L = hypot(b[0] - a[0], b[1] - a[1])
            P = wall(*[v + (q - (e + g_) / 2) for v, q, e, g_ in zip(a, c, a, b)], math.atan2(b[1] - a[1], b[0] - a[0]))
            arcade(P, L, 1, .4, z1)
            for j in range(3):                          # an open gallery of little columns above
                k.tube(m, P((j + .5) * L / 3, z1 + .4, -.5), P((j + .5) * L / 3, z2 - .9, -.5), .16, 5, caps=False)
            k.pane(dark, P, L / 2, z1 + .9, L * .8, z2 - z1 - 2.4, d=-.05)
            k.bar(m2, P(-.3, z2 - .4, 0), P(L + .3, z2 - .4, 0), 1.5, .6)
            k.bar(m2, P(-.3, z1 + .2, 0), P(L + .3, z1 + .2, 0), 1.4, .4)
            mid = (x + (c[0] - x) * 1.04, y + (c[1] - y) * 1.04)
            for p, q in ((a, c), (c, b)):
                k.face(tile, [(x + (p[0] - x) * 1.06, y + (p[1] - y) * 1.06, z2), (x + (q[0] - x) * 1.06, y + (q[1] - y) * 1.06, z2), (x, y, z2 + r * .42)], (mid[0] - x, mid[1] - y, r * 2))
    # the west front: seven blind arches with three doors, and four galleries of open columns, narrowing with the roofs
    yf = 65.0
    k.prism(m, rect(36.4, 1.6, 0, yf + .3), -1, 14.2)
    P = wall(18.2, yf + 1.1, PI)
    w = 36.4 / 7
    for i in range(8):
        k.tube(m, P(i * w, .4, -.2), P(i * w, 10.2, -.2), .42, 7, caps=False)
        k.box(m, (1.3, 1.3, .7), P(i * w, 10.4, -.2))
    for i in range(7):
        c = (i + .5) * w
        for rr, mt, t in ((2.42, m, .3), (1.95, band, .2)):
            k.rope(mt, [P(c - rr * cos(PI * j / 8), 10.8 + rr * sin(PI * j / 8), -.2) for j in range(9)], t, 3)
        if i in (1, 3, 5):
            h = 7.2 if i == 3 else 5.6
            k.pane(m2, P, c, .4, 3.4, h + .5, 1.7, -.08, True)
            k.pane(wood, P, c, .4, 2.5, h - .2, d=-.16)
            k.pane(M((0.45, 0.5, 0.55)), P, c, h + .5, 2.5, .3, 1.2, -.16, True)
        else:
            k.face(band, [P(c - 1.1, 9.4, -.07), P(c, 8.3, -.07), P(c + 1.1, 9.4, -.07), P(c, 10.5, -.07)], (0, 1, 0))
    for z in (2.2, 4.4, 6.6):
        for i in range(7):
            if i not in (1, 3, 5):
                k.bar(band, P(i * w + .4, z, 0), P((i + 1) * w - .4, z, 0), .12, .35)
    k.bar(m2, P(-.3, 14.2, 0), P(36.7, 14.2, 0), 1.8, .7)

    def gallery(z0, h, wd, n, lo=None):
        """An open gallery across the front, wd wide; `lo`: its ends slope down to this height over the aisles."""
        k.prism(m2, rect(wd, .8, 0, yf - .5), z0, z0 + h)
        k.bar(m2, (-wd / 2 - .3, yf + .2, z0 + h), (wd / 2 + .3, yf + .2, z0 + h), 2.2, .55)
        b = wd / n
        Q = wall(wd / 2, yf + .9, PI)
        for i in range(n + 1):
            k.tube(m, Q(i * b, z0 + .3, .15), Q(i * b, z0 + h - b * .5 - .9, .15), .17, 4, caps=False)
            k.box(m, (.5, .5, .3), Q(i * b, z0 + h - b * .5 - .8, .15))
        for i in range(n):
            k.arch(m, Q, i * b, b, z0 + h - b * .5 - .7, z0 + h, b * .42, z0 + h - b * .5 - .65, .4, None, 4, jamb=False)
        k.pane(win, Q, wd / 2, z0 + .6, 1.3, h * .5, .6, 1.25, True)
        for u in (.3, .7):
            k.pane(dark, Q, wd * u, z0 + .6, 1.1, h * .5, .5, 1.25, True)
    gallery(14.4, 5.4, 34.6, 18)
    for sg in (-1, 1):                                  # (the roofs of the aisles show as two slopes beside the next one)
        k.prism_y(m, [(sg * 9, 19.8), (sg * 17.6, 19.8), (sg * 9, 23.6)], yf - 1, yf + .9)
        k.bar(m2, (sg * 17.8, yf, 20), (sg * 9, yf, 23.9), 2.2, .5)
        for i in range(5):
            x = sg * (10 + i * 1.6)
            k.tube(m, (x, yf + 1, 19.9), (x, yf + 1, 23.1 - i * .7), .15, 5, caps=False)
    gallery(19.8, 5.0, 17.6, 9)
    gallery(24.8, 4.4, 15.4, 8)
    k.prism_y(m, [(-7.9, 29.2), (7.9, 29.2), (0, 34.4)], yf - 1, yf + .7)
    k.face(band, [(-4.4, yf + .75, 30), (4.4, yf + .75, 30), (0, yf + .75, 32.9)], (0, 1, 0))
    for sg in (-1, 1):
        k.bar(m2, (sg * 8.2, yf, 29.3), (0, yf, 34.7), 2.2, .5)
    k.cyl(m, .5, 34.4, 36.4, 0, yf, 8, .3)
    k.ball(m, .5, (0, yf, 36.7), 8, 5)
    # the oval dome in its crown of little gables
    rx, ry = 7.6, 9.6
    k.prism(m, rect(16.4, 19.4), top - 5, 31.2, rect(15.6, 19))
    k.prism(m, ell(rx, ry, 32), 30.5, 36.2)
    for i in range(16):
        a, b = TAU * i / 16, TAU * (i + 1) / 16
        p, q = (rx * 1.05 * cos(a), ry * 1.05 * sin(a)), (rx * 1.05 * cos(b), ry * 1.05 * sin(b))
        L = hypot(q[0] - p[0], q[1] - p[1])
        P = wall(p[0], p[1], math.atan2(q[1] - p[1], q[0] - p[0]))
        k.tube(m, P(0, 31.2), P(0, 37.8), .26, 5, r2=.12)
        k.pane(dark if i % 3 else win, P, L / 2, 32, L * .5, 2.4, .7, .12, True)
        k.face(m, [P(.1, 35.6, -.1), P(L - .1, 35.6, -.1), P(L / 2, 38.2, -.1)], P(0, 0, -1) - P(0, 0, 0))
        k.bar(m2, P(0, 35.5, 0), P(L, 35.5, 0), .5, .4)
    k.lathe(lead, [(cos(PI / 2 * i / 7), 35.6 + 10.6 * sin(PI / 2 * i / 7)) for i in range(7)] + [(.08, 46.2)], n=32, sx=rx, sy=ry, smooth=True)
    for i in range(16):
        a = TAU * i / 16
        k.rope(lead2, [(rx * 1.01 * cos(a) * cos(PI / 2 * j / 7), ry * 1.01 * sin(a) * cos(PI / 2 * j / 7), 35.7 + 10.6 * sin(PI / 2 * j / 7)) for j in range(0, 7, 2)], .12, 3)
    k.cyl(m, .7, 46, 47.4, n=8, r2=.4)
    k.ball(M((0.85, 0.68, 0.3)), .55, (0, 0, 47.9), 8, 5)

    # the baptistery, 141 m to the west: a drum of twenty arches, a gallery under gables and pinnacles, and its cone of
    # a dome, half in tiles and half in lead
    with k.at(-6.2, 141, 0):
        R = 17.6
        k.lathe(m2, [(R + 3, -2), (R + 3, .1), (R + 1.8, .1), (R + 1.8, .3), (R, .3)], n=40, cap1=False)
        k.lathe(m, [(R, -1), (R, 11.6), (R + .8, 11.9), (R + .8, 12.6), (R - .6, 12.6), (R - .6, 19.4), (R, 19.6), (R, 20.2), (R - 1.6, 20.6), (R - 1.6, 30.4), (R - .9, 30.8), (R - .9, 31.4)], n=40, cap1=False)
        for i in range(20):
            a = TAU * (i + .5) / 20 + PI / 2
            # one flat bay of the wall, L wide, at radius r
            def bay(r):
                L = 2 * r * math.tan(PI / 20)
                return wall(r * cos(a) + L / 2 * sin(a), r * sin(a) - L / 2 * cos(a), a + PI / 2), L
            P, L = bay(R)
            k.tube(m, P(0, .3, -.1), P(0, 7.8, -.1), .42, 6, caps=False)
            k.box(m, (1.2, 1.2, .6), P(0, 8, -.1), a)
            k.rope(m, [P(L / 2 - 2.2 * cos(PI * j / 6), 8.4 + 2.2 * sin(PI * j / 6), -.12) for j in range(7)], .28, 4)
            if i % 5 == 4:
                k.pane(m2, P, L / 2, .3, 3.2, 5.4, 1.6, -.14, True)
                k.pane(wood, P, L / 2, .3, 2.3, 4.9, d=-.22)
            else:
                k.pane(win if i % 4 == 1 else dark, P, L / 2, 3.4, 1.1, 3.2, .6, -.1, True)
            for j in range(3):                          # the gallery
                k.tube(m, P(L * j / 3, 12.6, -.1), P(L * j / 3, 16.4, -.1), .19, 5, caps=False)
                k.arch(m, P, L * j / 3, L / 3, 16.4, 19.4, L / 3 * .4, 16.6, .4, None, 4, jamb=False)
            k.face(m, [P(.2, 19.4, -.4), P(L - .2, 19.4, -.4), P(L / 2, 24.6, -.4)], P(0, 0, -1) - P(0, 0, 0))
            k.pane(band, P, L / 2, 20, 1.7, .5, .9, -.5, True)
            k.box(m, (1, 1, 5), P(0, 21.8, -.1), a)
            k.cyl(m, .7, 24.2, 27.2, *P(0, 0, -.1)[:2], 4, .05)
            P, L = bay(R - 1.6)
            k.pane(win if i % 3 == 0 else dark, P, L / 2, 24.6, 1.9, 3.4, .95, -.1, True)
            k.bar(m, P(0, 20.4, -.1), P(0, 31, -.1), .7, .6)
            k.face(m, [P(.4, 29.6, -.35), P(L - .4, 29.6, -.35), P(L / 2, 33.6, -.35)], P(0, 0, -1) - P(0, 0, 0))
        prof = [(16.8, 31.3), (16.2, 34.6), (14.6, 38.4), (12.0, 42.2), (8.6, 45.6), (5.0, 48.2)]
        for a0, mt in ((PI / 2 + PI, tile), (PI / 2, lead)):
            for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
                for i in range(12):
                    a, b = a0 + PI * i / 12, a0 + PI * (i + 1) / 12
                    k.face(mt, [(r0 * cos(a), r0 * sin(a), z0), (r0 * cos(b), r0 * sin(b), z0), (r1 * cos(b), r1 * sin(b), z1), (r1 * cos(a), r1 * sin(a), z1)], (cos((a + b) / 2), sin((a + b) / 2), .5))
        for i in range(12):
            a = TAU * i / 12
            k.rope(m2, [((r + .08) * cos(a), (r + .08) * sin(a), z + .05) for r, z in prof], .2, 4)
        k.cyl(m, 5.3, 47.8, 48.8, n=12)
        k.cyl(lead2, 4.6, 48.6, 53.4, n=12, r2=.5)
        k.cyl(M((0.45, 0.42, 0.36)), .3, 53, 55.4, n=6, r2=.2)
    return k.done()


# ---------------------------------------------------------------- the Sagrada Familia (Barcelona; 172.5 m)
def sagrada():
    k = Kit('sagrada')
    s1, s2, s3, dark = M((0.83, 0.75, 0.62)), M((0.7, 0.58, 0.44)), M((0.9, 0.85, 0.75)), M((0.25, 0.2, 0.17))
    glass = M((0.22, 0.34, 0.42))
    stain = [G('stain_' + n, c) for n, c in (('blue', (0.08, 0.2, 0.42)), ('green', (0.08, 0.3, 0.22)), ('amber', (0.42, 0.2, 0.06)), ('red', (0.38, 0.08, 0.07)))]
    # +y looks north-east, out of the Nativity front; the nave runs along x, its door (not built yet) at +x

    def spire(x, y, h, r, m, n=12, tip=(0.95, 0.78, 0.3), slots=True, z0=0):
        spindle(k, m, x, y, z0, h, r, n, 12, 1.9, 0.14)
        if slots:                                       # the tall louvred slots that spiral up the bell towers
            for i in range(0, n, 1):
                a = TAU * (i + .5) / n
                for q in range(5):
                    f0, f1 = 0.34 + q * 0.105 + 0.008 * i, 0.34 + q * 0.105 + 0.075 + 0.008 * i
                    if f1 > 0.92:
                        continue
                    R0, R1 = r * (1 - f0 ** 1.9) * 0.985 + .07, r * (1 - f1 ** 1.9) * 0.985 + .07
                    w0, w1 = R0 * 0.24, R1 * 0.24
                    c, s = cos(a), sin(a)
                    p = lambda R, w, f: (x + R * c - w * s, y + R * s + w * c, z0 + (h - z0) * f)
                    k.face(dark, [p(R0, -w0, f0), p(R0, w0, f0), p(R1, w1, f1), p(R1, -w1, f1)], (c, s, 0))
        t = M(tip)                                      # the mosaic pinnacle
        r1 = r * 0.16
        k.lathe(t, [(r1 * 1.3, h - 1), (r1 * 2.0, h + 1), (r1 * 1.2, h + 2.4), (r1 * 1.7, h + 4), (r1 * .5, h + 5.6)], x, y, 8)
        k.ball(s3, r1 * 1.3, (x, y, h + 6.4), 8, 5)
    # nave and aisles, transept and apse, with their steep gables and the forest of pinnacles
    def block(x0, x1, w, h, roof, m, bays):
        L, cx = x1 - x0, (x0 + x1) / 2
        k.prism(m, rect(L, w, cx, 0), -2, h)
        for sy in (-1, 1):
            P = wall(x0, -w / 2, 0) if sy < 0 else wall(x1, w / 2, PI)
            for i in range(bays):
                u = L * (i + .5) / bays
                bw = L / bays
                k.pane(s2, P, u, h * .34, bw * .66, h * .36, bw * .42, -0.06)
                k.pane(stain[(i + (sy > 0)) % 4], P, u, h * .36, bw * .5, h * .33, bw * .36, -0.14)
                k.bar(s3, P(u, h * .36, -.16), P(u, h * .74, -.16), .22, .16)
                k.bar(s3, P(u - bw * .25, h * .52, -.16), P(u + bw * .25, h * .52, -.16), .22, .16)
                k.pane(glass, P, u, h * .1, bw * .4, h * .13, bw * .3, -0.1)
                with k.at(*P(u, 0, 0.8), atan(P)):     # a gable over every bay, with its fruit basket on top
                    k.prism_y(s3, [(-bw * .48, h - .5), (bw * .48, h - .5), (0, h + bw * .9)], -0.4, 1.0)
                    k.pane(glass, lambda uu, z, d=0.0: Vector((uu, d - .4, z)), 0, h, bw * .22, bw * .22, bw * .16)
                    k.ball(M([(0.9, 0.35, 0.2), (0.95, 0.75, 0.2), (0.45, 0.62, 0.25)][i % 3]), 0.9, (0, 0.3, h + bw * .9 + .6), 7, 5)
                k.bar(m, P(u - bw / 2, -2, -.3), P(u - bw / 2, h + 1, -.3), 1.1, 1.1)
                k.cyl(s3, 0.8, h + 1, h + 6, *P(u - bw / 2, 0, -.3)[:2], 6, 0.0)
        if roof:
            k.gable(M((0.62, 0.56, 0.48)), w, L, h, roof, cx, 0, PI / 2)
    block(-22, 45, 44, 28, 0, s1, 8)
    block(-20, 45, 18, 46, 9, s1, 8)
    k.prism(s1, rect(30, 58), -2, 40)                   # the transept
    k.gable(M((0.62, 0.56, 0.48)), 15, 58, 44, 9)
    k.prism(s1, rect(15, 58), 40, 44)
    # the end wall over the door to come: a big gable with a rose
    with k.at(45, 0, 0, PI / 2):
        k.prism_y(s1, [(-9, 28), (9, 28), (9, 48), (0, 58), (-9, 48)], -1.2, 0)
        P = lambda u, z, d=0.0: Vector((u, -1.2 + d, z))
        k.pane(glass, P, 0, 32, 9, 6, 4.5, round_=True)
        for u in (-15, 15):
            k.pane(glass, P, u, 12, 5, 8, 3)
            k.pane(glass, P, u * .33, 8, 4, 9, 3)
    # the apse: a half ring of chapels with pointed gables and pinnacles
    for i in range(7):
        a = PI / 2 + PI * (i + .5) / 7
        x, y = -20 + 19 * cos(a), 19 * sin(a)
        k.cyl(s2, 5.0, -2, 26, x, y, 10, smooth=False)
        k.cyl(s1, 5.4, 26, 33, x, y, 10, 0.0)
        with k.at(x, y, 0, a + PI / 2):
            P = lambda u, z, d=0.0: Vector((u, -4.95 + d, z))
            k.pane(glass, P, 0, 9, 1.9, 9, 1.8, -0.1)
        k.cyl(s3, 0.9, 24, 38, -20 + 22.4 * cos(a + PI / 14), 22.4 * sin(a + PI / 14), 6, 0.0)
    k.cyl(s1, 15, -2, 40, -20, 0, 14, smooth=False)
    # the west sacristy under its pointed stone dome, and the low cloister wing by the south corner
    with k.at(-42.8, -28.4):
        k.prism(s1, rect(18, 21), -3, 20)
        for P, L in sides(18, 21):
            for i in range(3):
                k.pane(stain[i], P, (i + .5) * L / 3, 5, 2.4, 8, 2.4, -.1)
                k.bar(s1, P(i * L / 3, -3, -.3), P(i * L / 3, 21, -.3), 1.0, 1.0)
        spindle(k, s3, 0, 0, 19, 44, 8.6, 12, 10, 2.0, .06)
        for i in range(12):
            a = TAU * (i + .5) / 12
            k.box(glass, (.4, 1.2, 2.4), (7.7 * cos(a), 7.7 * sin(a), 25), a)
        k.ball(s3, .9, (0, 0, 44.6), 8, 5)
    k.prism(s1, rect(26, 7.4, 33.3, -36.2), -3, 13)
    k.gable(M((0.62, 0.56, 0.48)), 7.8, 26, 13, 4, 33.3, -36.2, PI / 2, s1)
    for i in range(5):
        k.pane(glass, wall(20.3, -39.9, 0), 2.6 + i * 5.2, 3, 2.4, 5, 2, -.1)
    # the bell towers, four over each side front, at their mapped places (measured from the central tower)
    for x, y, h in BELLS:
        nat = y > 0
        with k.at(x, y):
            k.box(s2 if nat else s1, (7.4, 7.4, 34), (0, 0, 15), 0)
        spire(x, y, h, 4.0, s2 if nat else s1, tip=(0.95, 0.72, 0.25) if nat else (0.9, 0.42, 0.25))
    # the Nativity front: three deep gabled porches dripping with carving
    k.prism(s2, rect(45, 9, 0, 33), -2, 24)
    for x, w, h in ((0, 13, 36), (-14, 10, 27), (14, 10, 27)):
        with k.at(x, 38.2, 0, PI):
            k.prism_y(s2, [(-w / 2, -2), (w / 2, -2), (w / 2, h * .55), (0, h), (-w / 2, h * .55)], -2.2, 3)
            P = lambda u, z, d=0.0: Vector((u, -2.2 + d, z))
            k.pane(dark, P, 0, 0, w * .56, h * .32, h * .22, -0.08)
            k.pane(stain[2], P, 0, h * .6, w * .2, h * .06, w * .12, -0.08)
            rnd = random.Random(int(h + x))
            for i in range(34):
                f = rnd.random()
                u = (-1 if i % 2 else 1) * (w * .5 - f * w * .42 * (1 if f > .5 else .4))
                k.ball(s1 if i % 3 else s3, rnd.uniform(.5, 1.0), (u, -2.4, h * (.22 + f * .62)), 6, 4)
    k.lathe(M((0.25, 0.5, 0.3)), [(3.2, 36), (2.4, 43), (1.2, 49), (0.1, 54)], 0, 37.5, 9)     # the cypress between the towers
    # the Passion front: a stark gable on six leaning bone-like columns
    k.prism(s1, rect(42, 7, 0, -30), -2, 26)
    for i in range(6):
        u = (i - 2.5) * 7
        k.tube(s3, (u * 1.35, -42, -1), (u * .82, -34, 23), 1.0, 7, 0.75)
    k.loft(s3, [[(-22, -44, 22), (22, -44, 22), (22, -30, 25), (-22, -30, 25)], [(-22, -44, 23.4), (22, -44, 23.4), (22, -30, 27), (-22, -30, 27)]], True)
    for i in range(16):
        u = (i - 7.5) * 2.6
        k.tube(s3, (u, -35, 25), (u * .96, -34, 40 - abs(u) * .62), .42, 5)
    k.bar(s3, (-21, -34.4, 26), (0, -34.4, 41), 1.4, 1.4)
    k.bar(s3, (21, -34.4, 26), (0, -34.4, 41), 1.4, 1.4)
    P = wall(-21, -33.5, 0)
    for u in (10, 21, 32):
        k.pane(dark, P, u, 0, 5, 7, 3)
    # the towers over the crossing: the four Evangelists, Mary with her star, and Jesus with the great cross
    k.prism(s1, ell(20, 20, 8, PI / 8, TAU + PI / 8), 38, 62)
    for a in range(4):
        t = PI / 4 + a * PI / 2
        x, y = 15.4 * cos(t), 15.4 * sin(t)
        spindle(k, s3, x, y, 36, 128, 5.6, 12, 12, 2.1, 0.16)
        for q in range(9):
            for i in range(6):
                b = TAU * (i + .5 * (q % 2)) / 6
                f = .12 + q * .085
                R = 5.6 * (1 - f ** 2.1) + .02
                p = lambda e, zz: (x + R * cos(b) - e * sin(b), y + R * sin(b) + e * cos(b), 36 + 92 * f + zz)
                k.face(glass, [p(-.7, 0), p(.7, 0), p(0.0, 4.6)], (cos(b), sin(b), 0))
        k.ball(s3, 1.3, (x, y, 129), 8, 5)
        for sg in (-1, 1):                              # the winged figure on top
            k.face(M('white'), [(x, y, 129), (x + sg * 3.4, y, 133.5), (x + sg * 2.2, y, 129.6)], (0, 1, 0))
            k.face(M('white'), [(x, y, 129), (x + sg * 3.4, y, 133.5), (x + sg * 2.2, y, 129.6)], (0, -1, 0))
        k.tube(M('white'), (x, y, 129), (x, y, 135), .7, 6, .2)
    mx, my = MARY
    spindle(k, s3, mx, my, 20, 122, 8.4, 14, 12, 1.9, .13)
    for q in range(11):
        for i in range(8):
            b = TAU * (i + .5 * (q % 2)) / 8
            f = .16 + q * .068
            R = 8.4 * (1 - f ** 1.9) + .02
            p = lambda e, zz: (mx + R * cos(b) - e * sin(b), my + R * sin(b) + e * cos(b), 20 + 102 * f + zz)
            k.face(glass, [p(-.9, 0), p(.9, 0), p(0.0, 4.8)], (cos(b), sin(b), 0.05))
    k.tube(s3, (mx, my, 120), (mx, my, 131), .7, 6, .3)
    star = G('star', (1.0, 0.95, 0.8))
    for i in range(6):                                  # its twelve-pointed star
        a = PI * i / 6
        d = Vector((cos(a) * .6, cos(a) * .8, sin(a))) * 3.6
        k.tube(star, Vector((mx, my, 134.4)), Vector((mx, my, 134.4)) + d, .8, 4, .05)
        k.tube(star, Vector((mx, my, 134.4)), Vector((mx, my, 134.4)) - d, .8, 4, .05)
    k.lathe(s1, [(12.5, 60), (11.5, 66), (9.2, 68)], n=12)
    spindle(k, s3, 0, 0, 60, 152, 9.6, 12, 14, 2.3, .28)
    for q in range(12):
        for i in range(12):
            b = TAU * (i + .5) / 12
            f = .03 + q * .073
            R = 9.6 * (1 - f ** 2.3) * .97 + .12
            w = R * .13
            p = lambda e, zz: (R * cos(b) - e * sin(b), R * sin(b) + e * cos(b), 60 + 92 * f + zz)
            k.face(glass if (q + i) % 3 else stain[2], [p(-w, 0), p(w, 0), p(0.0, 5.2)], (cos(b), sin(b), 0.05))
    k.lathe(M('white'), [(2.8, 151), (3.6, 153), (2.0, 155.5)], n=12)
    cross, glow = M((0.94, 0.96, 0.98)), G('cross', (0.96, 0.98, 1.0))   # the four-armed cross, 17 m tall, lights in its ends
    k.tube(glow, (0, 0, 172), (0, 0, 172.9), .9, 4)
    k.tube(cross, (0, 0, 155), (0, 0, 172.5), 1.5, 4, 1.9)
    for a in range(4):
        t = a * PI / 2
        k.tube(cross, (0, 0, 165.5), (6.7 * cos(t), 6.7 * sin(t), 165.5), 1.35, 4, 1.8)
        k.tube(glow, (6.6 * cos(t), 6.6 * sin(t), 165.5), (7.0 * cos(t), 7.0 * sin(t), 165.5), .9, 4)
    return k.done()


# ---------------------------------------------------------------- Christ the Redeemer (Rio, 1931; 30 m on an 8 m plinth)
def cristo():
    k = Kit('cristo')
    s, s2, base = M((0.86, 0.87, 0.82)), M((0.7, 0.72, 0.68)), M((0.42, 0.4, 0.38))
    # the terrace he stands on, and the black granite plinth with its chapel door
    k.prism(M((0.66, 0.63, 0.58)), ell(12.5, 12.5, 8, PI / 8, TAU + PI / 8), -6, 0.5)
    k.prism(base, ell(5.4, 5.4, 8, PI / 8, TAU + PI / 8), 0.5, 1.6)
    k.prism(base, ell(4.7, 4.7, 8, PI / 8, TAU + PI / 8), 1.6, 7.4, ell(4.2, 4.2, 8, PI / 8, TAU + PI / 8))
    k.prism(base, ell(4.8, 4.8, 8, PI / 8, TAU + PI / 8), 7.4, 8.2, cap0=True)
    k.pane(M('black'), lambda u, z, d=0.0: Vector((u, -4.5 + d, z)), 0, 1.6, 1.5, 2.6, .5)
    with k.at(0, 0, 8.2):
        # +y is the way he looks. The robe: narrow at the feet, straight folds, fuller at the chest
        robe(k, s, [(0, 2.75, 2.35, 0, 0, .05), (1, 2.6, 2.2, 0, 0, .07), (6, 2.45, 1.95, 0, 0, .07), (12, 2.5, 1.85, 0, 0, .06),
                    (17, 2.65, 1.8, 0, 0, .05), (20, 2.95, 1.75, 0, 0, .03), (23, 3.1, 1.6, 0, 0, .015), (24.4, 2.6, 1.35, 0, 0, 0),
                    (25.3, 1.2, 1.0, 0, 0.1, 0), (26.3, 0.85, 0.85, 0, 0.2, 0)], 44, 11)
        for x in (-.75, .75):                            # his feet
            k.ball(s, .7, (x, 2.3, .35), 8, 5, .8, 1.5, .7)
        # the arms, 28 m from hand to hand: deep sleeves hanging square from level arms
        for q in (-1, 1):
            sec = [(2.3, 1.5, 24.3, 19.6), (5, 1.3, 23.95, 19.7), (8, 1.1, 23.5, 20.1), (10.6, .95, 23.2, 20.6)]
            R = []
            for x, w, zt, zb in sec:
                r = [(q * x, -w * .55, zb), (q * x, w * .55, zb), (q * x, w, (zt * 2 + zb) / 3), (q * x, w * .75, zt - .25), (q * x, 0, zt), (q * x, -w * .75, zt - .25), (q * x, -w, (zt * 2 + zb) / 3)]
                R.append(r if q > 0 else r[::-1])
            k.loft(s, R, False, True)
            for i in range(4):                           # folds
                x = 3.6 + i * 1.9
                k.bar(s2, (q * x, 1.18 - i * .08, 22.6), (q * (x + .7), .85 - i * .06, 20.3), .16, .3)
            k.tube(s, (q * 10.2, 0, 22.3), (q * 12.4, 0, 22.2), .85, 8, .55)
            k.ball(s, .62, (q * 13.0, 0, 22.2), 8, 5, 1.7, 1.15, .5)
            k.tube(s, (q * 12.6, .4, 22.3), (q * 13.2, 1.0, 22.5), .2, 5)
        # the mantle: over his left shoulder, across the body in shallow folds, its end hanging down the right side
        for i in range(5):
            f = i * .55
            k.rope(s, [(-2.5, 1.0 - f * .1, 24.0 - f * .5), (-1.5, 1.72, 21.0 - f), (.2, 1.93, 18.2 - f * 1.15), (1.6, 1.42, 16.4 - f * 1.2), (2.35, .3, 15.7 - f * 1.2)], .24, 5)
        k.loft(s, [[(1.2, 1.55, z), (2.35, 1.0, z), (2.75, -.2, z), (2.2, -.2, z), (1.9, .8, z)] for z in (3.4, 9, 15.5)], True, True)
        for x in (-1.3, -.5, .4):
            k.rope(s2, [(x, 1.86, 11.5), (x * 1.1, 2.0, 6), (x * 1.15, 2.3, 1)], .13, 4)
        # the head, slightly bowed: long hair, beard
        k.ball(s, 1.35, (0, .55, 27.9), 14, 8, .82, .95, 1.3)
        k.ball(s2, 1.45, (0, .05, 27.9), 14, 8, 1.0, .85, 1.25)
        k.ball(s, .62, (0, 1.35, 26.75), 8, 5, .95, .8, 1.25)
        k.prism_y(s, [(-.16, 27.5), (.16, 27.5), (.07, 28.4), (-.07, 28.4)], 1.7, 2.15)
        for q in (-1, 1):
            k.ball(s2, .2, (q * .45, 1.62, 28.25), 6, 4, 1.3, .6, .6)
            k.tube(s2, (q * 1.15, -.1, 28), (q * 1.0, 0, 25.4), .5, 6, .4)
    lamp = G('lamp', (1.0, 0.96, 0.86))
    for i in range(6):
        a = TAU * i / 6
        k.box(lamp, (.6, .6, .4), (10.5 * cos(a), 10.5 * sin(a), .7))
    # the terrace's balustrade
    P8 = ell(12.2, 12.2, 8, PI / 8, TAU + PI / 8)
    for i in range(8):
        a, b = Vector((*P8[i], 0)), Vector((*P8[(i + 1) % 8], 0))
        if i in (1, 5):
            continue                                     # (open front and back, where the steps come up)
        k.bar(s, a + Vector((0, 0, 1.45)), b + Vector((0, 0, 1.45)), .35, .18)
        for j in range(9):
            p = a.lerp(b, j / 8)
            k.bar(s, p + Vector((0, 0, .5)), p + Vector((0, 0, 1.4)), .18, .18)
    return k.done()


# ---------------------------------------------------------------- the London Eye (2000; 135 m)
def london_eye():
    k = Kit('londoneye')
    w, w2, gl, st = M((0.95, 0.96, 0.97)), M((0.74, 0.78, 0.82)), M((0.5, 0.68, 0.8)), M((0.42, 0.45, 0.5))
    H, R = 69.0, 59.0                                    # the hub's height and the rim's radius; the wheel stands in the y-z plane
    p = lambda r, a, x=0.0: Vector((x, r * cos(a), H + r * sin(a)))
    N = 64
    for i in range(N):                                   # the rim: a triangular truss, two outer chords and one inner
        a, b = TAU * i / N, TAU * (i + 1) / N
        for x, r in ((-3.4, R + 1.6), (3.4, R + 1.6), (0, R - 4.0)):
            k.tube(w, p(r, a, x), p(r, b, x), 0.55, 6, caps=False)
        k.tube(w, p(R + 1.6, a, -3.4), p(R + 1.6, a, 3.4), 0.24, 4, caps=False)
        for s in (-1, 1):
            k.tube(w, p(R + 1.6, a, s * 3.4), p(R - 4, b, 0), 0.24, 4, caps=False)
            k.tube(w, p(R - 4, a, 0), p(R + 1.6, a, s * 3.4), 0.24, 4, caps=False)
    for i in range(32):                                  # spokes, to either end of the hub
        a = TAU * i / 32
        k.tube(w2, p(1.6, a, 5.0 if i % 2 else -5.0), p(R - 4, a, 0), 0.11, 3, caps=False)
    with k.at(m=Matrix.Translation((0, 0, H)) @ Matrix.Rotation(PI / 2, 4, 'Y')):
        k.cyl(w, 1.7, -7, 13, n=16, cap0=True)
        for z in (-5.4, 4.6):
            k.cyl(w2, 2.6, z, z + 0.8, n=16, cap0=True)
    glow = G('capsule', (0.75, 0.86, 1.0))
    for i in range(32):                                  # the capsules: glass eggs in two hoops, always level
        a = TAU * (i + .5) / 32
        c = p(R + 5.2, a)
        with k.at(*c):
            k.ball(gl, 1.95, (0, 0, 0), 10, 7, 2.0, 1.0, 1.0)
            for x in (-1.5, 1.5):
                with k.at(m=Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(PI / 2, 4, 'Y')):
                    k.lathe(w, [(2.0, -.2), (2.0, .2)], n=12, cap1=False)
            k.box(w, (6.2, 2.6, 0.5), (0, 0, -1.5))
            k.box(glow, (4.6, 0.3, 0.2), (0, 0, 1.9))
        k.tube(w, p(R + 1.4, a), p(R + 3.6, a), 0.5, 5)
    for i in range(0, N, 2):                             # the rim's lights
        a = TAU * i / N
        k.ball(G('rim', (0.55, 0.75, 1.0)), 0.5, p(R + 1.6, a, -3.9), 6, 4)
        k.ball(G('rim', (0.55, 0.75, 1.0)), 0.5, p(R + 1.6, a, 3.9), 6, 4)
    # the A-frame: two great tapering legs leaning out over the river from the bank, and the cables behind
    for s in (-1, 1):
        a, b, c = Vector((11.5, s * 1.2, H)), Vector((22, s * 6.0, 36)), Vector((34.5, s * 12.4, -1))
        k.tube(w, a, b, 1.0, 10, 1.75)
        k.tube(w, b, c, 1.75, 10, 1.0)
        k.box(st, (5, 5, 1.6), (34.5, s * 12.4, 0))
        for q in (-1, 1):
            k.tube(w2, (11.5, s * 1.0, H + .8), (62, s * 3.5 + q * 1.5, 0), 0.2, 5)
    k.box(st, (7, 14, 2.4), (62, 0, 0))
    # the boarding platform over the water, on its piles, and the two restraint towers beside the rim's foot
    k.box(w2, (13, 62, 0.9), (0, 0, 4.4))
    k.box(st, (12, 60, 0.5), (0, 0, 3.7))
    for y in range(-28, 29, 8):
        for x in (-5, 5):
            k.cyl(st, 0.55, -9, 4, x, y, 7)
    for x in (-6.4, 6.4):
        k.bar(w, (x, -31, 5.9), (x, 31, 5.9), .12, .12)
        for i in range(32):
            k.bar(w, (x, -31 + 2 * i, 4.8), (x, -31 + 2 * i, 5.9), .1, .1)
    for s in (-1, 1):
        for x in (-6.2, 6.2):
            k.box(w, (2.0, 13, 5.5), (x, s * 24, 12.5))
            k.tube(w, (x, s * 20, -2), (x, s * 21, 11), .6, 6)
            k.tube(w, (x, s * 28, -2), (x, s * 27, 11), .6, 6)
    return k.done()


# ---------------------------------------------------------------- the Brandenburg Gate (Berlin, 1791; 26 m)
def brandenburg():
    k = Kit('brandenburg')
    s, s2, s3, cu = M((0.86, 0.79, 0.64)), M((0.75, 0.67, 0.52)), M((0.62, 0.55, 0.43)), M((0.36, 0.6, 0.52))
    # +y looks east over Pariser Platz, as the Quadriga does. Six deep walls between five passages, a Doric
    # column at either end of each
    X = [-14.7, -9.2, -3.3, 3.3, 9.2, 14.7]
    k.prism(s2, rect(33, 13), -1.5, 0.12)
    for x in X:
        k.box(s2, (1.5, 9.4, 14), (x, 0, 7))
        for y in (-5.0, 5.0):
            k.cyl(s, 1.15, 0, 0.5, x, y, 14)
            k.cyl(s, 0.9, 0.5, 12.9, x, y, 14, 0.74)
            for i in range(14):                          # flutes, as thin shadow lines
                a = TAU * i / 14
                k.face(s2, [(x + .915 * cos(a - .05), y + .915 * sin(a - .05), .8), (x + .915 * cos(a + .05), y + .915 * sin(a + .05), .8), (x + .77 * cos(a + .05), y + .77 * sin(a + .05), 12.6), (x + .77 * cos(a - .05), y + .77 * sin(a - .05), 12.6)], (cos(a), sin(a), 0))
            k.cyl(s, 0.78, 12.9, 13.4, x, y, 14, 1.1)
            k.box(s, (2.4, 2.4, .5), (x, y, 13.65))
        for sd in (-1, 1):
            k.box(s3, (0.06, 4.6, 2.2), (x + sd * .77, 0, 9.5))      # the reliefs of Hercules
    k.box(s, (32.4, 12.2, 1.3), (0, 0, 14.5))
    k.box(s2, (32.2, 12.0, 1.5), (0, 0, 15.8))
    for P, L in sides(32.2, 12):                         # triglyphs
        n = round(L / 1.45)
        for i in range(n):
            k.box(s, (0.6, 0.24, 1.4), P((i + .5) * L / n, 15.8, 0), atan(P))
    k.box(s, (34.2, 13.4, 0.7), (0, 0, 16.9))
    # the attic, stepped up to the middle, with its relief
    k.box(s, (32.6, 8.2, 1.3), (0, 0, 17.8))
    k.box(s, (24, 7.6, 1.0), (0, 0, 18.7))
    k.box(s, (15.5, 9.2, 2.6), (0, 0, 19.0))
    k.box(s, (16.4, 10, .5), (0, 0, 20.4))
    for sg in (-1, 1):
        k.box(s3, (13.6, .1, 1.7), (0, sg * 4.62, 19.1))
        rnd = random.Random(5)
        for i in range(17):
            k.box(s, (.4, .22, rnd.uniform(1.0, 1.5)), (-6.3 + i * .79, sg * 4.68, 18.9))
    # the Quadriga: Victory in her chariot behind four horses abreast, facing east
    k.box(cu, (8.4, 5.6, .3), (0, .2, 20.75))
    for i in range(4):
        x = (i - 1.5) * 1.75
        with k.at(x, 1.2, 20.9, -(x) * .07):
            k.ball(cu, .72, (0, .2, 2.35), 9, 6, .82, 1.75, .95)
            k.tube(cu, (0, 1.1, 2.6), (0, 2.0, 4.0), .5, 7, .3)
            k.tube(cu, (0, 1.8, 4.05), (0, 2.65, 3.6), .32, 6, .18)
            k.tube(cu, (0, 1.0, 3.2), (0, 1.75, 4.3), .16, 4)
            for lx in (-.36, .36):
                k.tube(cu, (lx, -.8, 2.0), (lx, -.95, 0), .24, 5, .13)
            k.tube(cu, (-.36, 1.0, 2.0), (-.36, 1.15, 0), .22, 5, .13)
            k.tube(cu, (.36, 1.0, 2.0), (.36, 1.75, 1.25), .22, 5, .15)
            k.tube(cu, (.36, 1.75, 1.25), (.36, 1.6, .5), .15, 5, .12)
            k.tube(cu, (0, -1.0, 2.7), (0, -1.6, 1.0), .2, 5, .05)
    for x in (-1.1, 1.1):
        with k.at(m=Matrix.Translation((x, -1.9, 21.9)) @ Matrix.Rotation(PI / 2, 4, 'Y')):
            k.cyl(cu, 1.0, -.1, .1, n=14, cap0=True)
    k.prism(cu, ell(1.0, 1.0, 10, 0, TAU, 0, -1.7), 21.6, 23.1, ell(1.15, 1.2, 10, 0, TAU, 0, -1.7))
    with k.at(0, -1.8, 22.2):
        robe(k, cu, [(0, .55, .5, 0, 0, .08), (1.6, .5, .42, 0, 0, .06), (2.6, .55, .4, 0, 0, 0), (2.9, .2, .2, 0, 0, 0)], 14, 5)
        k.ball(cu, .33, (0, .03, 3.25), 8, 6)
        for q in (-1, 1):
            for sg in (-1, 1):
                k.face(cu, [(q * .2, -.35, 2.7), (q * 1.5, -.9, 3.9), (q * 1.35, -.8, 2.2), (q * .4, -.4, 1.2)], (0, sg, 0))
        k.tube(cu, (.5, .1, 2.5), (.95, .7, 2.6), .14, 5)
        k.tube(cu, (.95, .7, 0), (.95, .7, 4.6), .07, 5)
        with k.at(m=Matrix.Translation((.95, .7, 4.7)) @ Matrix.Rotation(PI / 2, 4, 'X')):
            k.lathe(cu, [(.5, -.09), (.6, 0), (.5, .09)], n=12, cap1=False)
        k.face(cu, [(.45, .7, 5.2), (1.45, .7, 5.2), (.95, .7, 4.95)], (0, 1, 0))
        k.face(cu, [(.45, .7, 5.2), (1.45, .7, 5.2), (.95, .7, 4.95)], (0, -1, 0))
    # the two gatehouses each side, little Doric temples round a plain hall
    for sg in (-1, 1):
        for (cx, cy, w, d, along) in ((24.9, 0.3, 15.8, 11.0, 0), (25.8, 14.7, 11.6, 17.4, 1)):
            cx *= sg
            k.prism(s2, rect(w, d, cx, cy), -1.5, .3)
            k.prism(s2, rect(w - 3.6, d - 3.6, cx, cy), .3, 9)
            nx, ny = (5, 4) if not along else (4, 6)
            for i in range(nx):
                for j in range(ny):
                    if 0 < i < nx - 1 and 0 < j < ny - 1:
                        continue
                    k.column(s, cx - w / 2 + .75 + (w - 1.5) * i / (nx - 1), cy - d / 2 + .75 + (d - 1.5) * j / (ny - 1), .3, 8.6, .5, 10)
            k.box(s, (w, d, 1.5), (cx, cy, 9.6))
            k.box(s, (w + .7, d + .7, .4), (cx, cy, 10.5))
            if along:
                k.gable(M((0.5, 0.42, 0.36)), w + .6, d + .6, 10.7, 2.2, cx, cy, 0, s)
            else:
                k.gable(M((0.5, 0.42, 0.36)), d + .6, w + .6, 10.7, 1.6, cx, cy, PI / 2, s)
    lamp = G('lamp', (1.0, 0.86, 0.6))
    for i in range(5):                                   # lamps in the passages
        k.box(lamp, (.5, .5, .25), ((X[i] + X[i + 1]) / 2, 0, 13.8))
    return k.done()


# ---------------------------------------------------------------- the Louvre Pyramid (Paris, 1989; 35.4 m square, 21.6 m)
def louvre():
    k = Kit('louvre')
    glass, steel, pav = M((0.55, 0.7, 0.78)), M((0.9, 0.93, 0.95)), M((0.72, 0.69, 0.64))
    warm = G('pyramid', (0.95, 0.72, 0.4))

    def pyramid(cx, cy, w, h, n, r, door=False):
        with k.at(cx, cy):
            top = Vector((0, 0, h))
            k.prism(pav, rect(w + .8, w + .8), -1.5, .35)
            for q in range(4):
                a = q * PI / 2
                T_ = lambda x, y, z, c=cos(a), s=sin(a): Vector((x * c - y * s, x * s + y * c, z))
                A, B = T_(-w / 2, -w / 2, .35), T_(w / 2, -w / 2, .35)
                out = T_(0, -1, .8)
                k.face(glass, [A, B, top], out)
                L = lambda u, t: A.lerp(B, u).lerp(top, t)          # u along the foot, t up to the top
                e = out.normalized() * .05
                for i in range(1, n):                               # the lozenge lattice: lines alongside each edge
                    f = i / n
                    k.tube(steel, A.lerp(B, f) + e, A.lerp(top, f) + e, r, 3, caps=False)
                    k.tube(steel, A.lerp(B, f) + e, B.lerp(top, 1 - f) + e, r, 3, caps=False)
                k.tube(steel, A, top, r * 2.4, 4)
                k.tube(steel, A, B, r * 2.4, 4)
                for i in range(1, n, 3):                            # the light of the hall below, along the foot
                    k.face(warm, [L((i - .3) / n, .015) + e, L((i + .3) / n, .015) + e, L((i + .3) / n, .04) + e, L((i - .3) / n, .04) + e], out)
            if door:
                k.box(steel, (5.4, 3.0, 3.6), (0, w / 2 - 1.3, 1.8))
                k.box(M('glassdk'), (4.4, .1, 3.0), (0, w / 2 + .23, 1.7))
    # +y is the entrance side, facing down the axis to the Tuileries
    pyramid(0, 0, 35.4, 21.6, 18, .085, True)
    for x, y in LOUVRE_SMALL:
        pyramid(x, y, 7.8, 4.9, 6, .06)
    return k.done()


# ---------------------------------------------------------------- Notre-Dame (Paris; towers 69 m, the spire 96 m)
def notre_dame():
    k = Kit('notredame')
    s, s2, lead, dark = M((0.87, 0.81, 0.68)), M((0.74, 0.67, 0.54)), M((0.5, 0.56, 0.62)), M((0.2, 0.18, 0.18))
    gl, win = M((0.24, 0.34, 0.5)), G('nave_glass', (0.16, 0.13, 0.36))
    # +y is the west front. Aisles and chapels, tribune, then the high nave under its steep lead roof
    y0, y1 = -34.0, 45.0
    L, cy = y1 - y0, (y0 + y1) / 2
    k.prism(s, rect(41, L, 0, cy), -2, 10)
    k.prism(lead, rect(40, L, 0, cy), 10, 11.4, rect(30, L, 0, cy))
    k.prism(s, rect(29, L, 0, cy), 10, 20)
    k.prism(lead, rect(28.6, L, 0, cy), 20, 22, rect(15, L, 0, cy))
    k.prism(s, rect(14.6, L + 8, 0, cy), 20, 33.5)
    k.gable(lead, 15.6, L + 6, 33.5, 10.5, 0, cy + 1)
    k.bar(s2, (0, y0, 44.2), (0, y1, 44.2), .4, .7)
    # the round east end: ambulatory, tribune and high apse, with a cone of a roof
    half = lambda r, n=12: ell(r, r, n, PI, TAU, 0, y0)
    k.prism(s, half(20.5), -2, 10)
    k.prism(lead, half(20), 10, 11.4, half(15))
    k.prism(s, half(14.5), 10, 20)
    k.prism(lead, half(14.3), 20, 22, half(7.5))
    k.prism(s, half(7.3), 20, 33.5)
    for a, b in zip(half(7.8), half(7.8)[1:]):
        k.face(lead, [(*a, 33.5), (*b, 33.5), (0, y0 + 1, 44)], ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - y0, 3))
    # every bay: windows, a buttress pier with its pinnacle, and the flying buttress leaping to the high wall
    def bay(fr):
        """fr(r, z, t): r out from the axis, t along the wall."""
        k.bar(s, fr(21.0, -2, 0), fr(21.0, 17, 0), 1.3, 2.2)
        k.bar(s, fr(21.4, 17, 0), fr(21.4, 21, 0), 1.0, 1.4)
        c = fr(21.4, 21, 0)
        k.cyl(s, .75, 21, 25, c.x, c.y, 5, 0.0)
        pts = [fr(20.8 - i * (13.4 / 7), 18.2 + 12.0 * sin(i / 7 * PI / 2), 0) for i in range(8)]
        for p, q in zip(pts, pts[1:]):
            k.bar(s, p, q, .55, .9)
        k.bar(s2, fr(20.8, 19.6, 0), fr(7.3, 31.6, 0), .6, .35)
    n = 11
    step = L / n
    for i in range(n):
        y = y0 + step * (i + .5)
        if -14 < y < 4:
            continue
        for sg in (-1, 1):
            bay(lambda r, z, t, sg=sg, y=y: Vector((sg * r, y - step / 2 + t, z)))
            P = wall(sg * 20.5, y, -PI / 2 if sg < 0 else PI / 2)
            k.pane(gl, P, 0, 2.5, 3.6, 3.6, 2.4, -.08)
            P = wall(sg * 14.5, y, -PI / 2 if sg < 0 else PI / 2)
            k.pane(gl, P, 0, 12.6, 2.6, 3.4, 1.8, -.08)
            P = wall(sg * 7.3, y, -PI / 2 if sg < 0 else PI / 2)
            for u in (-1.2, 1.2):
                k.pane(win if i % 2 else gl, P, u, 23.5, 1.9, 5.4, 1.8, -.08)
    for i in range(7):
        a = PI + PI * (i + .5) / 7
        c, q = cos(a), sin(a)
        bay(lambda r, z, t, c=c, q=q: Vector((r * c, y0 + r * q, z)))
        P = lambda u, z, d=0.0, a=a + PI / 14: Vector((((20.3 if z < 11 else 7.15) - d) * cos(a) - u * sin(a), y0 + ((20.3 if z < 11 else 7.15) - d) * sin(a) + u * cos(a), z))
        k.pane(gl, P, 0, 2.5, 3.0, 3.6, 2.2, -.12)
        k.pane(win, P, 0, 23.5, 1.7, 5.4, 1.6, -.12)
    # the transept with its rose windows
    ty = -5.1
    k.prism(s, rect(48, 14, 0, ty), -2, 33)
    k.gable(lead, 14.6, 48.4, 33, 10.5, 0, ty, PI / 2, s)
    for sg in (-1, 1):
        P = wall(sg * 24.0, ty, -PI / 2 if sg < 0 else PI / 2)
        k.pane(s2, P, 0, 16.4, 12.4, 6.2, 6.2, -.05, True, 12)
        k.pane(s2, P, 0, 15.4, 12.4, 7.2, d=-.05)
        rose(k, P, 0, 22.4, 5.9, s)
        for u in (-4.6, -2.3, 0, 2.3, 4.6):
            k.pane(gl, P, u, 11.2, 1.7, 3.2, 1.2, -.12)
        k.pane(dark, P, 0, 0, 3.6, 5.4, 2.8, -.12)
        for u in (-7, 7):
            k.bar(s, P(u, -2, -.3), P(u, 33, -.3), 1.8, 1.8)
            c = P(u, 0, -.3)
            k.cyl(s, 1.1, 33, 42, c.x, c.y, 8, 0.0)
        k.pane(gl, P, 0, 35, 2.6, 1.3, 1.3, -.12, True)
    # the spire over the crossing: lead-covered oak, crockets and the copper saints coming down its foot
    k.prism(lead, ell(3.4, 3.4, 8, PI / 8, TAU + PI / 8, 0, ty), 40, 49, ell(2.6, 2.6, 8, PI / 8, TAU + PI / 8, 0, ty))
    for z in (49, 56):
        for i in range(8):
            a = PI / 8 + TAU * i / 8
            k.bar(lead, (2.4 * cos(a), ty + 2.4 * sin(a), z), (2.3 * cos(a), ty + 2.3 * sin(a), z + 6.5), .45, .45)
            k.cyl(lead, .35, z + 6, z + 10, 2.6 * cos(a), ty + 2.6 * sin(a), 5, 0.0)
        k.cyl(dark, 1.7, z, z + 6.5, 0, ty, 8)
        k.cyl(lead, 2.9, z + 6.2, z + 7.0, 0, ty, 8, cap0=True)
    k.cyl(lead, 2.0, 62.5, 92, 0, ty, 8, 0.12)
    for i in range(9):
        z = 64 + i * 3
        r = 2.0 * (1 - (z - 62.5) / 31)
        for q in range(4):
            a = q * PI / 2 + PI / 4
            k.cyl(lead, .2, z, z + .9, (r + .1) * cos(a), ty + (r + .1) * sin(a), 4, .32)
    gold = M((0.95, 0.76, 0.3))
    k.bar(gold, (0, ty, 92), (0, ty, 95.2), .2, .2)
    k.bar(gold, (-.9, ty, 94), (.9, ty, 94), .2, .2)
    k.ball(gold, .35, (0, ty, 95.7), 6, 4)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i in range(3):
                f = i / 2
                with k.at(sx * (5.2 - 1.9 * f), ty + sy * (5.6 - 2.2 * f), 38.6 + 3.4 * f):
                    k.lathe(M((0.35, 0.58, 0.5)), [(.55, 0), (.45, 1.8), (.55, 2.4), (.14, 2.8), (.3, 3.1), (.1, 3.6)], n=6)
    # the west front: two square towers over three storeys, three deep portals, the gallery of kings and the rose
    W, D, F = 41.0, 14.0, 59.5
    k.prism(s, rect(W, D, 0, F - D / 2), -2, 43)
    P = wall(W / 2, F, PI)                               # (runs from +x to -x, looking +y)
    for u in (0.9, 14.2, 26.8, 40.1):
        k.bar(s, P(u, -2, -.8), P(u, 45, -.8), 2.3, 2.6)
    for u, w, h in ((7.5, 7.6, 5.0), (20.5, 9.0, 6.0), (33.5, 7.6, 5.0)):
        for q in range(4):                               # the portal's stepped arches
            f = 1 - q * .16
            k.pane((s2, s, s2, dark)[q], P, u, 0, w * f, h, h * .72 * f, -.12 - q * .05)
        k.pane(M((0.5, 0.2, 0.14)), P, u, 0, w * .42, h * .82, d=-.4)
        k.bar(s, P(u, 0, -.4), P(u, h * .82, -.4), .4, .4)
        k.pane(s, P, u, h * .86, w * .46, .5, h * .4, d=-.4)
    k.bar(s, P(0, 12.4, 0), P(W, 12.4, 0), 1.2, .8)
    k.pane(dark, P, W / 2, 13.0, W - 1.6, 4.0, d=-.1)
    for i in range(28):                                  # the kings
        u = 1.6 + (W - 3.2) * (i + .5) / 28
        c = P(u, 0, -.55)
        with k.at(c.x, c.y, 13.0):
            k.lathe(s, [(.42, 0), (.36, 1.9), (.44, 2.6), (.14, 2.9), (.26, 3.2), (.1, 3.6)], n=6)
    k.bar(s, P(0, 17.4, 0), P(W, 17.4, 0), 1.6, .9)
    rose(k, P, W / 2, 24.6, 5.4, s)
    for u in (7.5, 33.5):
        k.pane(s2, P, u, 19.4, 8.6, 5.2, 4.6, -.08)
        for q in (-2.0, 2.0):
            k.pane(gl, P, u + q, 19.6, 3.0, 4.6, 2.2, -.16)
        k.pane(gl, P, u, 26.4, 1.6, .8, .8, -.2, True)
    k.bar(s, P(0, 32.0, 0), P(W, 32.0, 0), 1.4, .9)
    for i in range(26):                                  # the great gallery: a screen of slender arches
        u = 1.0 + (W - 2) * i / 25
        k.bar(s, P(u, 32.4, -.8), P(u, 39.4, -.8), .32, .32)
        if i < 25:
            for q in range(4):
                t0, t1 = -1 + q / 2, -1 + (q + 1) / 2
                w = (W - 2) / 25
                k.bar(s, P(u + w * (t0 + 1) / 2, 39.4 + 1.6 * (1 - abs(t0) ** 1.6), -.8), P(u + w * (t1 + 1) / 2, 39.4 + 1.6 * (1 - abs(t1) ** 1.6), -.8), .25, .25)
    k.pane(s2, P, W / 2, 32.4, W, 9.6, d=-.04)
    k.bar(s, P(0, 42.6, -.4), P(W, 42.6, -.4), 2.2, 1.2)
    for x in (-13.6, 13.6):                              # the towers
        cy2 = F - 7
        k.prism(s, rect(13.4, 13.4, x, cy2), 43, 66.5)
        for P2, L2 in sides(13.4, 13.4, x, cy2):
            for u in (0, L2):
                k.bar(s, P2(u, 43, -.1), P2(u, 67.5, -.1), 2.3, 2.3)
            for u in (L2 / 2 - 2.5, L2 / 2 + 2.5):       # their tall paired openings, louvred
                k.pane(s2, P2, u, 45, 4.3, 13.5, 4.4, -.06)
                k.pane(dark, P2, u, 45.4, 3.2, 13.2, 3.6, -.14)
                for z in range(6):
                    k.bar(lead, P2(u - 1.4, 47 + z * 2.1, -.2), P2(u + 1.4, 47 + z * 2.1, -.2), .2, .5)
            k.bar(s, P2(-.6, 65.6, 0), P2(L2 + .6, 65.6, 0), 2.0, 1.2)
            for i in range(12):
                k.bar(s, P2(.5 + (L2 - 1) * i / 11, 67, -.6), P2(.5 + (L2 - 1) * i / 11, 68.4, -.6), .25, .25)
            k.bar(s, P2(-.4, 68.6, -.6), P2(L2 + .4, 68.6, -.6), .45, .4)
        k.prism(lead, rect(13.8, 13.8, x, cy2), 66.2, 67)
    return k.done()


def rose(k, P, u, z, r, frame):
    """A rose window: dark blue and violet glass behind stone tracery, twelve petals inside twenty-four."""
    blue, violet, ruby = G('rose_blue', (0.05, 0.1, 0.3)), G('rose_violet', (0.15, 0.06, 0.27)), G('rose_ruby', (0.3, 0.05, 0.1))
    q = lambda R, a, d: P(u + R * cos(a), z + R * sin(a), d)
    out = P(0, 0, -1) - P(0, 0)
    for i in range(24):
        a, b = TAU * i / 24, TAU * (i + 1) / 24
        k.face(frame, [q(r, a, -.3), q(r, b, -.3), q(r * .9, b, -.3), q(r * .9, a, -.3)], out)
        k.face(blue if i % 2 else violet, [q(r * .9, a, -.2), q(r * .9, b, -.2), q(r * .5, b, -.2), q(r * .5, a, -.2)], out)
        k.face(violet if (i // 2) % 2 else blue, [q(r * .5, a, -.2), q(r * .5, b, -.2), q(r * .14, b, -.2), q(r * .14, a, -.2)], out)
        k.bar(frame, q(r * (.52 if i % 2 else .14), a, -.25), q(r * .92, a, -.25), r * .035, .2)
        k.bar(frame, q(r * .5, a, -.25), q(r * .5, b, -.25), r * .05, .2)
        m = (a + b) / 2                                                   # (each petal closes in a round arch with a ruby eye over it)
        k.bar(frame, q(r * .76, a, -.25), q(r * .84, m, -.25), r * .03, .2)
        k.bar(frame, q(r * .84, m, -.25), q(r * .76, b, -.25), r * .03, .2)
        k.box(ruby, (r * .05, r * .05, r * .05), q(r * .87, a, -.24))
    k.face(frame, [q(r * .15, TAU * i / 8, -.3) for i in range(8)], out)


# ---------------------------------------------------------------- St Basil's Cathedral (Moscow, 1561; 65 m)
def st_basil():
    k = Kit('basil')
    br, wh, gr = M((0.7, 0.3, 0.22)), M((0.94, 0.91, 0.84)), M((0.3, 0.52, 0.36))
    gold, dark, roof = M((0.96, 0.76, 0.26)), M((0.2, 0.16, 0.16)), M((0.36, 0.5, 0.42))
    win = G('window', (1.0, 0.78, 0.45))
    R_, B_, G_, Y_, W_ = M((0.78, 0.16, 0.16)), M((0.14, 0.36, 0.7)), M((0.13, 0.5, 0.3)), M((0.95, 0.75, 0.2)), M((0.95, 0.94, 0.9))
    # the arcaded gallery on its high basement, then the block the chapels rise from (both as mapped)
    k.prism(br, BASIL, -2, 6.2)
    c0 = (sum(p[0] for p in BASIL) / len(BASIL), sum(p[1] for p in BASIL) / len(BASIL))
    k.prism(roof, [(c0[0] + (x - c0[0]) * 1.03, c0[1] + (y - c0[1]) * 1.03) for x, y in BASIL], 9.2, 9.6, cap0=True)
    k.prism(roof, BASIL, 9.6, 11.2, [(c0[0] + (x - c0[0]) * .8, c0[1] + (y - c0[1]) * .8) for x, y in BASIL])
    area = sum(BASIL[i][0] * BASIL[(i + 1) % len(BASIL)][1] - BASIL[(i + 1) % len(BASIL)][0] * BASIL[i][1] for i in range(len(BASIL)))
    ring = BASIL if area > 0 else BASIL[::-1]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        L = hypot(b[0] - a[0], b[1] - a[1])
        if L < 1.4:
            continue
        P = wall(a[0], a[1], math.atan2(b[1] - a[1], b[0] - a[0]))
        n = max(1, round(L / 2.7))
        w = L / n
        for i in range(n):
            k.arch(wh, P, i * w, w, 6.2, 9.2, w * .36, 7.2, .5, dark, 6, min(w * .4, 1.6))
            k.pane(wh, P, (i + .5) * w, 1.0, w * .62, 3.2, d=-.05)
            k.pane(dark, P, (i + .5) * w, 1.0, w * .46, 2.4, w * .23, -.1, True)
        k.bar(wh, P(0, 6.0, 0), P(L, 6.0, 0), .5, .45)
        k.bar(gr, P(0, 9.1, -.1), P(L, 9.1, -.1), .4, .3)
    k.prism(br, BASIL_UP, 6, 12.5)
    k.prism(roof, BASIL_UP, 12.5, 13)

    def drum(x, y, r, z0, z1, n=8, m=br, wins=True):
        k.cyl(m, r, z0, z1, x, y, n, a0=PI / n, smooth=False)
        for z in (z0 + .3, z1 - .4):
            k.cyl(wh, r + .3, z, z + .45, x, y, n, a0=PI / n, cap0=True, smooth=False)
        ri = r * cos(PI / n)
        for i in range(n):
            a = TAU * i / n
            P = lambda u, z, d=0.0, a=a: Vector((x + (ri - d) * cos(a) - u * sin(a), y + (ri - d) * sin(a) + u * cos(a), z))
            h = z1 - z0
            if wins:
                k.pane(wh, P, 0, z0 + h * .2, r * .36, h * .42, r * .18, -.08, True)
                k.pane(win if i % 2 else dark, P, 0, z0 + h * .24, r * .2, h * .38, r * .1, -.15, True)
            k.bar(wh, P(-r * .36, z0 + .4, 0), P(-r * .36, z1 - .4, 0), .22, .22)

    def kokosh(x, y, r, z, n, h, ms):
        """A ring of kokoshniks: ogee gables stacked like petals."""
        for i in range(n):
            a = TAU * (i + .5) / n
            w = TAU * r / n
            P = lambda u, zz, d=0.0, a=a: Vector((x + (r - d) * cos(a) - u * sin(a), y + (r - d) * sin(a) + u * cos(a), zz))
            k.pane(ms[0], P, 0, z, w * 1.02, h * .3, h * .7, 0.0)
            k.pane(ms[1], P, 0, z, w * .7, h * .26, h * .5, -.12)
        k.cyl(ms[0], r, z, z + h, x, y, n, r * .8, a0=0, smooth=False)

    def painted(x, y, r, z0, h, style, n=24, cross=True):
        """An onion dome, painted facet by facet."""
        prof = [(0.74, 0), (0.93, 0.09), (1.0, 0.2), (0.97, 0.32), (0.84, 0.44), (0.62, 0.55), (0.38, 0.66), (0.2, 0.78), (0.09, 0.9), (0.04, 1.0)]
        for j, ((r0, t0), (r1, t1)) in enumerate(zip(prof, prof[1:])):
            for i in range(n):
                m = style(i, j)
                a, b = TAU * i / n, TAU * (i + 1) / n
                q = [(x + r * r0 * cos(a), y + r * r0 * sin(a), z0 + h * t0), (x + r * r0 * cos(b), y + r * r0 * sin(b), z0 + h * t0),
                     (x + r * r1 * cos(b), y + r * r1 * sin(b), z0 + h * t1), (x + r * r1 * cos(a), y + r * r1 * sin(a), z0 + h * t1)]
                c = sum((Vector(p) for p in q), Vector()) / 4
                out = Vector((cos((a + b) / 2), sin((a + b) / 2), .1))
                if isinstance(m, tuple):                  # raised studs: a four-sided pyramid on the facet
                    tip = c + out * r * .11
                    for e in range(4):
                        k.face(m[e % 2], [q[e], q[(e + 1) % 4], tip], (Vector(q[e]) + Vector(q[(e + 1) % 4])) / 2 - c + out * r * .1)
                else:
                    k.face(m, q, out)
        z = z0 + h
        k.ball(gold, r * .12, (x, y, z + r * .06), 8, 5)
        if cross:
            k.bar(gold, (x, y, z), (x, y, z + 3.4), .16, .16)
            for dz, w in ((2.7, .5), (2.1, .95), (1.2, .55)):
                k.bar(gold, (x, y - w, z + dz), (x, y + w, z + dz), .16, .16)
    spiral = lambda a, b, n=2, t=1: (lambda i, j: a if ((i + t * j) // n) % 2 else b)
    zig = lambda a, b: (lambda i, j: a if (j * 2 + abs((i % 4) - 2)) // 2 % 2 else b)
    ribs = lambda a, b: (lambda i, j: a if (i // 2) % 2 else b)
    studs = lambda a, b: (lambda i, j: (a, b))
    # the four great octagonal towers on the axes (heights from the map: 38 to 45 m to the cross)
    for x, y, top, st in ((-15.8, -10.9, 41, ribs(G_, W_)), (-7.5, 9.2, 39, zig(B_, W_)), (12.3, 2.8, 39, studs(R_, G_)), (5.0, -17.1, 37, spiral(Y_, G_, 3))):
        z = top - 11.5
        drum(x, y, 5.4, 6, 17.5)
        kokosh(x, y, 5.2, 17.5, 8, 2.6, (br, wh))
        drum(x, y, 4.2, 19.6, z - 1.4)
        kokosh(x, y, 4.2, z - 1.6, 12, 1.5, (gr, R_))
        k.cyl(wh, 3.3, z - .4, z + .4, x, y, 16)
        painted(x, y, 4.75, z, 9.4, st)
    # the four small ones on the diagonals
    for x, y, top, st in ((-13, -.6, 27.5, spiral(R_, W_, 2)), (2.1, 7.1, 26.5, studs(G_, Y_)), (8.9, -6.0, 27.5, zig(R_, G_)), (-5.8, -13.7, 27.5, spiral(B_, W_, 2, -1))):
        z = top - 7.8
        drum(x, y, 3.7, 6, 14, 4, wins=False)
        kokosh(x, y, 3.7, 13.4, 8, 1.9, (br, wh))
        kokosh(x, y, 3.0, 15, 8, 1.6, (wh, gr))
        drum(x, y, 2.4, 16, z, 12)
        painted(x, y, 3.35, z, 6.4, st)
    # the little chapel of St Basil and the tent-roofed bell tower
    drum(9.8, 9.7, 2.6, 6, 15.6, 8)
    painted(9.8, 9.7, 3.0, 15.4, 5.8, spiral(G_, Y_, 2))
    drum(24.4, -6.6, 3.9, 0, 11.5, 8, wins=False)
    drum(24.4, -6.6, 3.4, 11.5, 19, 8)
    kokosh(24.4, -6.6, 3.4, 18.6, 8, 1.6, (gr, wh))
    k.cyl(gr, 3.4, 19.4, 28.6, 24.4, -6.6, 8, .5, a0=PI / 8, smooth=False)
    for i in range(8):
        a = PI / 8 + TAU * i / 8
        k.bar(Y_, (24.4 + 3.45 * cos(a), -6.6 + 3.45 * sin(a), 19.4), (24.4 + .5 * cos(a), -6.6 + .5 * sin(a), 28.6), .2, .2)
    painted(24.4, -6.6, .9, 28.4, 2.2, lambda i, j: gold, 12)
    # the middle: the Intercession's great tent
    x, y = -1.5, -4.0
    drum(x, y, 8.0, 6, 24, 8)
    for r, z, m in ((7.8, 24, (br, wh)), (7.0, 26.4, (gr, br)), (6.2, 28.6, (br, wh))):
        kokosh(x, y, r, z, 16, 2.8, m)
    drum(x, y, 5.2, 30.5, 40.5, 8)
    kokosh(x, y, 5.2, 40.2, 16, 2.0, (gr, wh))
    k.cyl(br, 5.0, 42, 55, x, y, 8, 1.25, a0=PI / 8, smooth=False)
    for i in range(8):
        a = PI / 8 + TAU * i / 8
        k.bar(wh, (x + 5.05 * cos(a), y + 5.05 * sin(a), 42), (x + 1.3 * cos(a), y + 1.3 * sin(a), 55), .3, .3)
        a += PI / 8
        for q in range(5):                                # stars and lozenges on the tent
            f = .1 + q * .17
            r = (5.0 - 3.75 * f) * cos(PI / 8) + .06
            w = r * .17
            p = lambda e, dz: (x + r * cos(a) - e * sin(a) - dz * .27 * cos(a), y + r * sin(a) + e * cos(a) - dz * .27 * sin(a), 42 + 13 * f + dz)
            k.face((gr, Y_, wh)[q % 3], [p(-w, 0), p(0, -w * 1.2), p(w, 0), p(0, w * 1.2)], (cos(a), sin(a), .3))
    drum(x, y, 1.5, 54.5, 57.5, 8)
    painted(x, y, 1.95, 57.3, 4.6, lambda i, j: gold, 16)
    return k.done()


# ---------------------------------------------------------------- the Parthenon (Athens, 438 BC; 69.5 x 30.9 m)
def parthenon():
    k = Kit('parthenon')
    s, s2, s3 = M((0.92, 0.85, 0.71)), M((0.82, 0.74, 0.6)), M((0.7, 0.62, 0.5))
    W, L, Z = 30.9, 69.5, 1.65
    # +y is the east front. Three great steps, then the ring of 8 by 17 Doric columns
    k.steps(s, W, L, 0, Z, 3, .7)
    X = [(-W / 2 + 1.0) + (W - 2.0) * i / 7 for i in range(8)]
    Y = [(-L / 2 + 1.0) + (L - 2.0) * i / 16 for i in range(17)]
    H = 10.4
    rnd = random.Random(3)

    def col(x, y, h=H, full=True):
        n = 14
        k.lathe(s, [(.95, Z), (.93, Z + h * .4), (.78, Z + h - (1.0 if full else 0))], x, y, n)
        for i in range(n):
            a = TAU * i / n
            f = lambda r, da, z: (x + r * cos(a + da), y + r * sin(a + da), z)
            k.face(s2, [f(.965, -.07, Z), f(.965, .07, Z), f(.8, .07, Z + h - 1.1), f(.8, -.07, Z + h - 1.1)], (cos(a), sin(a), 0))
        if full:
            k.cyl(s, .78, Z + h - 1.0, Z + h - .45, x, y, n, 1.05)
            k.box(s, (2.1, 2.1, .45), (x, y, Z + h - .22))
    gone_s = {7, 8}                                       # (the south side still has a gap from the explosion of 1687)
    for x in X:
        for y in (Y[0], Y[-1]):
            col(x, y)
    for j in range(1, 16):
        col(X[0], Y[j])
        col(X[-1], Y[j], *((rnd.uniform(3, 6), False) if j in gone_s else ()))
    # the inner porches: six columns at either end
    for sg in (-1, 1):
        for i in range(6):
            col(-9.8 + 19.6 * i / 5, sg * (L / 2 - 6.2), 9.6 if sg < 0 or i % 5 == 0 else rnd.uniform(4, 9.6), sg < 0 or i % 5 == 0)
    # what is left of the inner walls, broken to steps
    for sg in (-1, 1):
        for q in range(12):
            y = -24 + q * 4
            h = [10, 10, 8.6, 7, 5, 3.4, 2.4, 2.4, 3, 4.6, 6, 7.4][q] * (1 if sg < 0 else .8)
            k.box(s2, (1.2, 4.0, h), (sg * 10.4, y, Z + h / 2))
    for x, w, h in ((-7, 6, 9.6), (7, 6, 9.6), (0, 8, 1.2)):
        k.box(s2, (w, 1.3, h), (x, -24.6, Z + h / 2))
    k.box(s, (21, 48, .5), (0, 0, Z + .1))

    def entab(a, b, k0=1.0):
        """Architrave, frieze of triglyphs and metopes, cornice, from a to b."""
        a, b = Vector((*a, 0)), Vector((*b, 0))
        n = max(1, round((b - a).length / 2.15))
        u = lambda z: Vector((0, 0, z))
        k.bar(s, a + u(Z + H + .68), b + u(Z + H + .68), 1.9, 1.35)
        k.bar(s2, a + u(Z + H + 2.0), b + u(Z + H + 2.0), 1.75, 1.35)
        d = (b - a).normalized()
        o = Vector((d.y, -d.x, 0))
        for i in range(n):
            for e in (0, .5):
                p = a.lerp(b, (i + .25 + e) / n) + u(Z + H + 2.0)
                k.box(s, (.82, 2.0, 1.3), p, math.atan2(d.y, d.x))
        if k0:
            k.bar(s, a + u(Z + H + 2.95), b + u(Z + H + 2.95), 2.7, .5)
    xo, yo = W / 2 - 1.0, L / 2 - 1.0
    entab((-xo - .9, yo), (xo + .9, yo))
    entab((-xo - .9, -yo), (xo + .9, -yo))
    entab((-xo, -yo), (-xo, yo))
    entab((xo, -yo), (xo, Y[6] + .6))
    entab((xo, Y[9] - .6), (xo, yo))
    # the two pediments, broken: only their corners and lower courses still stand
    zt = Z + H + 3.2
    for sg in (-1, 1):
        y = sg * yo
        k.box(s2, (W - 1.2, 1.1, .5), (0, y, zt + .2))
        for q in (-1, 1):
            full = sg < 0
            n = 6 if full else 3
            k.prism_y(s2, [(q * 15.6, zt), (q * (15.6 - n * 2.2), zt), (q * (15.6 - n * 2.2), zt + n * 2.2 * .235)], y - .5, y + .5)
            k.bar(s, (q * 16, y, zt + .2), (q * (15.6 - n * 2.2), y, zt + n * 2.2 * .235 + .35), 2.2, .45)
        if sg < 0:
            k.prism_y(s2, [(-2.4, zt), (2.4, zt), (2.4, zt + 3.1), (0.6, zt + 3.5), (-2.4, zt + 3.0)], y - .5, y + .5)
    for i in range(24):                                   # fallen drums and blocks
        x, y = rnd.uniform(-12, 12), rnd.uniform(-20, 22)
        k.box(s3 if i % 2 else s2, (rnd.uniform(.8, 2), rnd.uniform(.8, 2), rnd.uniform(.5, 1.1)), (x, y, Z + .6), rnd.uniform(0, 3))
    lamp = G('lamp', (1.0, 0.85, 0.58))
    for y in range(-28, 29, 7):
        for x in (-12.6, 12.6):
            k.box(lamp, (.4, .4, .3), (x, y, Z + .2))
    # its neighbours on the rock (from their mapped footprints): the Erechtheion with its porch of maidens
    with k.at(-65, 3.5, 0, -8 * PI / 180):
        k.prism(s2, rect(13, 24), -3, .9)
        for w, d, x, y in ((11, .9, 0, -10.6), (.9, 20, -5.1, 0), (.9, 20, 5.1, 0)):
            k.prism(s2, rect(w, d, x, y), .9, 8.4)
        k.prism(s, rect(12.2, 23.4), 8.4, 9.6, cap0=True)
        k.gable(s2, 12.2, 1.0, 9.6, 2.2, 0, 11.2)
        for i in range(6):
            k.column(s, -5.1 + 10.2 * i / 5, 11, .9, 7.5, .42, 8)
        for i in range(4):
            k.pane(s3, wall(5.55, -8, PI / 2), 6 + i * 3.4, 4.4, 1.4, 2.4, d=-.06)
        k.prism(s2, rect(9, 12.4, -11.2, -9.6), -3, .3)                       # the north porch
        for x, y in ((-14.8, -14.8), (-14.8, -11.4), (-14.8, -7.9), (-14.8, -4.4), (-10.8, -14.8), (-10.8, -4.4)):
            k.column(s, x, y, .3, 7.4, .45, 8)
        k.prism(s, rect(9, 12.4, -11.2, -9.6), 7.7, 9, cap0=True)
        k.prism(s2, rect(3.6, 6.2, 7.3, -8.6), -3, 2.6)                       # the maidens
        for x, y in ((8.5, -11), (8.5, -9.4), (8.5, -7.8), (8.5, -6.2), (6.6, -11), (6.6, -6.2)):
            with k.at(x, y, 2.6):
                k.lathe(s, [(.36, 0), (.32, 1.0), (.25, 1.35), (.34, 1.75), (.12, 1.95), (.2, 2.15), (.3, 2.45)], n=8)
        k.prism(s, rect(4, 6.8, 7.4, -8.6), 5.05, 5.8, cap0=True)
    with k.at(-50.3, -13.3, 0, -4.3 * PI / 180):                              # the bare foundations of the old temple of Athena
        for w, d, x, y in ((13.4, 1.4, 0, -16.5), (13.4, 1.4, 0, 16.5), (1.4, 34, -6, 0), (1.4, 34, 6, 0), (9, 1, 0, -6), (9, 1, 0, 5), (1, 11, 0, -.5), (.9, 22, -3.4, -1), (.9, 22, 3.4, -1)):
            k.prism(s3, rect(w, d, x, y), -3, .55 + .35 * rnd.random())
    k.cyl(s2, 4.6, -3, .5, 0, 62.4, 20)                                       # the ring of the little temple of Rome
    k.cyl(s2, 4.0, .5, .9, 0, 62.4, 20)
    for i in range(9):
        a = TAU * i / 9
        if i not in (2, 3, 7):
            k.cyl(s, .42, .9, .9 + rnd.uniform(.5, 1.5), 3.3 * cos(a), 62.4 + 3.3 * sin(a), 8)
    for i in range(26):                                                       # numbered blocks and drums laid out by the restorers
        x, y = 32 + (i % 3) * 2.6 + rnd.uniform(-.4, .4), -12 + (i // 3) * 5.4 + rnd.uniform(-.8, .8)
        if i % 4:
            k.box(s2, (rnd.uniform(1, 1.8), rnd.uniform(1.4, 2.6), 1.9), (x, y, 0), rnd.uniform(-.2, .2))
        else:
            k.cyl(s, .85, -1, .85, x, y, 10)
    return k.done()


# ---------------------------------------------------------------- the Space Needle (Seattle, 1962; 184 m)
def space_needle():
    k = Kit('needle')
    w, w2, gl, gold = M((0.93, 0.92, 0.88)), M((0.72, 0.72, 0.7)), M((0.24, 0.32, 0.4)), M((0.86, 0.55, 0.24))
    # three pairs of steel legs, pinched at 114 m, flaring to carry the saucer
    R = lambda z: 15.0 + (4.0 - 15.0) * sin(min(z / 114, 1) * PI / 2) ** 1.05 if z < 114 else 4.0 + 7.5 * ((z - 114) / 38) ** 2
    Z = [-2, 12, 28, 46, 64, 82, 100, 114, 128, 140, 150]
    for q in range(3):
        a = TAU * q / 3 + PI / 2
        for sg in (-1, 1):
            p = lambda z: Vector((R(max(z, 0)) * cos(a) - sg * (1.0 + R(max(z, 0)) * .16) * sin(a), R(max(z, 0)) * sin(a) + sg * (1.0 + R(max(z, 0)) * .16) * cos(a), z))
            for z0, z1 in zip(Z, Z[1:]):
                k.bar(w, p(z0), p(z1), 1.25, 1.25)
        for z in (12, 28, 46, 64, 82, 100, 128, 140):
            f = lambda sg, z=z: Vector((R(z) * cos(a) - sg * (1.0 + R(z) * .16) * sin(a), R(z) * sin(a) + sg * (1.0 + R(z) * .16) * cos(a), z))
            k.bar(w, f(-1), f(1), .7, .9)
            k.bar(w2, f(0), (0, 0, z), .6, .8)
    k.cyl(w2, 2.5, -2, 152, n=6, smooth=False)
    for i in range(3):
        a = TAU * i / 3 + PI / 6
        k.box(gold, (1.6, 1.6, 2.6), (3.0 * cos(a), 3.0 * sin(a), 30 + i * 34), a)
    k.prism(w, ell(9.6, 9.6, 6), 30, 31.4, cap0=True)      # the Skyline level
    k.prism(gl, ell(9.0, 9.0, 6), 31.4, 35)
    k.prism(w, ell(9.6, 9.6, 6), 35, 36.2, cap0=True)
    k.cyl(gl, 9.2, 0, 6, n=24)
    k.cyl(w, 10, 6, 6.8, n=24, cap0=True)
    # the top house: ribs flaring under the halo, the restaurant, the deck, the roof and the mast
    k.lathe(w, [(4.5, 147), (8.5, 149.5), (15.4, 152)], n=36, cap1=False)
    k.cyl(gl, 14.6, 151.6, 155.4, n=36)
    k.lathe(w, [(15.4, 151.6), (21.0, 153.8), (21.0, 154.6), (15.0, 155.6)], n=48, cap1=False)
    for i in range(48):
        a = TAU * i / 48
        k.bar(w2, (9.0 * cos(a), 9.0 * sin(a), 149.3), (20.6 * cos(a), 20.6 * sin(a), 153.6), .22, .5)
    k.lathe(w, [(15.0, 155.4), (15.2, 156.2), (13.4, 157.4)], n=36)
    k.cyl(gl, 12.9, 157, 160.6, n=36)
    k.lathe(w, [(13.4, 160.4), (13.6, 161.2), (9.6, 163.6), (5.6, 165.2)], n=36)
    k.lathe(gl, [(5.4, 165.0), (5.4, 167.6)], n=20)
    k.lathe(w, [(6.0, 167.4), (5.6, 168.4), (1.4, 171.5), (.9, 173)], n=20)
    k.cyl(w, .8, 172.5, 180, n=8, r2=.35)
    k.cyl(M((0.9, 0.3, 0.14)), .3, 180, 183.6, n=6, r2=.1)
    k.ball(G('beacon', (1.0, 0.3, 0.2)), .5, (0, 0, 184), 7, 5)
    for i in range(24):
        a = TAU * i / 24
        k.box(G('halo', (1.0, 0.95, 0.85)), (.5, 1.0, .3), (21.05 * cos(a), 21.05 * sin(a), 154.2), a)
    k.lathe(G('deck', (1.0, 0.86, 0.6)), [(14.65, 152.6), (14.65, 153.1)], n=36, cap1=False)
    k.lathe(G('deck', (1.0, 0.86, 0.6)), [(12.95, 157.6), (12.95, 158.0)], n=36, cap1=False)
    return k.done()


# ---------------------------------------------------------------- the Washington Monument (1884; 169 m)
def washington():
    k = Kit('washmon')
    m0, m1, dark = M((0.93, 0.9, 0.83)), M((0.86, 0.81, 0.72)), M((0.25, 0.24, 0.24))
    w = lambda z: 16.8 + (10.5 - 16.8) * z / 152.4
    k.prism(m0, rect(w(0), w(0)), -2, 46, rect(w(46), w(46)))          # (the marble changes colour where work stopped in 1854)
    k.prism(m1, rect(w(46), w(46)), 46, 152.4, rect(w(152.4), w(152.4)))
    k.prism(m1, rect(10.5, 10.5), 152.4, 168.8, rect(.35, .35))
    k.prism(M((0.8, 0.82, 0.85)), rect(.4, .4), 168.7, 169.3, rect(.02, .02))
    for P, L in sides(10.5, 10.5):
        for u in (-1.35, 1.35):
            k.box(dark, (.9, .5, .7), P(L / 2 + u, 154.0, .12), atan(P))
            k.box(G('red', (1.0, 0.15, 0.1)), (.35, .3, .35), P(L / 2 + u * .55, 157.4, .95), atan(P))
    k.box(dark, (2.4, .2, 4.4), (w(1) / 2 + .02, 0, 2.2), PI / 2)
    # the plaza and its ring of fifty flags
    k.cyl(M((0.78, 0.76, 0.72)), 39, -2, .12, n=48)
    red, white, blue = M((0.75, 0.16, 0.2)), M((0.93, 0.93, 0.93)), M((0.16, 0.22, 0.45))
    for i in range(50):
        a = TAU * i / 50
        x, y = 36.5 * cos(a), 36.5 * sin(a)
        k.cyl(white, .07, 0, 7.6, x, y, 5, .04)
        for q in range(3):
            for sg in (-1, 1):
                k.face(blue if q == 2 else (red if q == 0 else white), [(x, y, 5.9 + q * .5), (x + 2.2, y + .3, 5.8 + q * .5), (x + 2.2, y + .3, 6.3 + q * .5), (x, y, 6.4 + q * .5)], (0, sg, 0))
    return k.done()


# ---------------------------------------------------------------- the United States Capitol (dome 88 m)
def capitol():
    k = Kit('capitol')
    w, w2, dark, roof = M((0.95, 0.94, 0.91)), M((0.82, 0.81, 0.78)), M((0.22, 0.25, 0.3)), M((0.66, 0.68, 0.68))
    win = G('window', (1.0, 0.85, 0.58))

    def block(x, y, wd, d, h, bays=None, base=5.0, front=(0, 1, 2, 3)):
        """A wing: rusticated basement, two storeys of windows between pilasters, entablature and balustrade."""
        k.prism(w2, rect(wd + .6, d + .6, x, y), -3, base)
        k.prism(w, rect(wd, d, x, y), base, h)
        k.prism(w, rect(wd + 1.6, d + 1.6, x, y), h - 2.6, h - 1.9, cap0=True)
        k.prism(roof, rect(wd - 1.6, d - 1.6, x, y), h, h + .4)
        for i, (P, L) in enumerate(sides(wd, d, x, y)):
            if i not in front:
                continue
            n = max(2, round(L / 4.2))
            for q in range(n):
                u = (q + .5) * L / n
                k.pane(win if (q * 7 + i) % 3 == 0 else dark, P, u, base + 1.8, 1.5, 3.6, .75, -.08, True)
                k.pane(win if (q * 5 + i) % 4 == 0 else dark, P, u, base + 9.0, 1.4, 2.6, d=-.08)
                k.pane(dark, P, u, 1.6, 1.3, 1.9, d=-.38)
                k.bar(w, P(u - L / n / 2, base + .4, -.12), P(u - L / n / 2, h - 2.6, -.12), .7, .5)
            k.bar(w, P(0, h + .3, .3), P(L, h + .3, .3), .5, .7)

    def portico(x, y, rot, wd, n, d, h, base=5.0, ped=5.0):
        """Columns under a pediment, standing out from a wall towards local -y."""
        with k.at(x, y, 0, rot):
            k.prism(w2, rect(wd, d, 0, -d / 2), -3, base)
            for i in range(n):
                u = -wd / 2 + .9 + (wd - 1.8) * i / (n - 1)
                k.column(w, u, -d + 1.0, base, h - base - 3.0, .62, 8)
                if i in (0, n - 1):
                    k.column(w, u, -d / 2, base, h - base - 3.0, .62, 8)
            k.box(w, (wd, d, 2.6), (0, -d / 2, h - 1.7))
            k.box(w, (wd + 1.4, d + .8, .5), (0, -d / 2, h - .3))
            if ped:
                k.gable(roof, wd + 1.2, d + .4, h, ped, 0, -d / 2, 0, w2)
                for q in (-1, 1):
                    k.bar(w, (q * (wd / 2 + .7), -d - .1, h + .2), (0, -d - .1, h + ped + .2), .8, .6)
                rnd = random.Random(int(wd))
                for i in range(11):
                    u = (i - 5) * wd * .062
                    hh = (ped - 1.4) * (1 - abs(u) / (wd * .5)) * rnd.uniform(.75, 1)
                    k.box(w, (.7, .4, hh), (u, -d - .25, h + .3 + hh / 2))
            # the steps up to it
            for i in range(10):
                k.prism(w, rect(wd * .82, 1.2, 0, -d - 11 + i * 1.2 - .1), -3, base * (i + 1) / 10)
    # +y looks west down the Mall. The old middle building, the two marble wings and the links between
    block(0, -1, 107, 38, 22)
    block(0, 12, 48, 24, 25)
    block(0, -20, 50, 16, 24)
    for sg in (-1, 1):
        block(sg * 60, -4, 16, 18, 20)
        block(sg * 91, -1, 44, 72, 25)
        portico(sg * 91, -37, 0, 42, 10, 9, 23, ped=6)
        portico(sg * 91, 35, PI, 38, 10, 6, 22.6, ped=0)
        portico(sg * (91 + 22), 0, sg * PI / 2, 34, 9, 5, 22.6, ped=0)
        k.cyl(w2, 9.4, 21, 25.5, sg * 39, 0, 20)            # the low domes over the old chambers
        k.dome(roof, 9.0, 25.5, 4.2, sg * 39, 0, 20, 4)
        k.cyl(w, 1.4, 29.4, 32, sg * 39, 0, 10)
    portico(0, -28, 0, 46, 12, 10, 22, ped=6)
    portico(0, 24, PI, 34, 10, 6, 22.6, ped=0)
    # the west terrace
    k.prism(w2, rect(196, 18, 0, 49), -6, 5.4)
    k.prism(M((0.5, 0.62, 0.38)), rect(192, 15, 0, 49), 5.4, 5.5)
    for i in range(33):
        k.pane(dark, wall(98, 58, PI), 3 + i * 5.93, 0, 2.2, 2.6, 1.1, -.08, True)
    # the dome: an octagonal base, a ring of columns, pilasters, the ribbed cap, the tholos, Freedom on top
    k.prism(w, ell(21.5, 21.5, 8, PI / 8, TAU + PI / 8), 22, 28)
    k.lathe(w, [(20.4, 28), (20.4, 31), (18.6, 31.4), (18.6, 33.4)], n=36)
    for i in range(36):
        a = TAU * i / 36
        k.column(w, 17.6 * cos(a), 17.6 * sin(a), 33.4, 8.6, .5, 6)
        P = lambda u, z, d=0.0: Vector(((14.9 - d) * cos(a + PI / 36 + u / 14.9), (14.9 - d) * sin(a + PI / 36 + u / 14.9), z))
        k.pane(win if i % 2 else dark, P, 0, 35.2, 1.3, 4.2, .65, -.06, True)
    k.cyl(w, 14.9, 33.4, 42.4, n=36, cap1=False)
    k.lathe(w, [(16.8, 41.9), (18.6, 42.6), (18.6, 43.6), (16.6, 43.8), (15.0, 44.6), (15.0, 50.4), (16.0, 51), (16.0, 51.8), (14.0, 52.2)], n=36)
    for i in range(36):
        a = TAU * i / 36
        P = lambda u, z, d=0.0: Vector(((15.0 - d) * cos(a + u / 15), (15.0 - d) * sin(a + u / 15), z))
        k.pane(dark, P, 0, 45.6, 1.2, 3.4, .6, -.08, True)
        k.bar(w, P(1.3, 44.6, -.1), P(1.3, 50.4, -.1), .55, .4)
    cap = [(13.6 * cos(t) ** .92 if t < 1.35 else 13.6 * cos(1.35) ** .92, 52.2 + 17.4 * sin(t) / sin(1.35)) for t in (1.35 * i / 8 for i in range(9))]
    k.lathe(w, cap, n=36, smooth=True)
    for i in range(24):
        a = TAU * i / 24
        for (r0, z0), (r1, z1) in zip(cap, cap[1:]):
            k.bar(w2 if i % 2 else w, (r0 * cos(a), r0 * sin(a), z0), (r1 * cos(a), r1 * sin(a), z1), .5, .5)
        if i % 2:
            for q in (1, 3, 5):
                r, z = cap[q]
                k.ball(dark, .55, ((r + .02) * cos(a + PI / 24), (r + .02) * sin(a + PI / 24), z), 5, 3)
    k.lathe(w, [(4.2, 69), (4.2, 70), (3.6, 70.2)], n=16)
    k.cyl(G('tholos', (1.0, 0.9, 0.68)), 1.9, 70.2, 76, n=12)
    for i in range(12):
        a = TAU * i / 12
        k.column(w, 2.9 * cos(a), 2.9 * sin(a), 70.2, 5.8, .26, 6)
    k.lathe(w, [(3.5, 76), (3.5, 76.8), (2.4, 77.4), (1.6, 79.2), (1.4, 81.6)], n=16)
    bronze = M((0.3, 0.42, 0.36))
    with k.at(0, 0, 81.6):
        robe(k, bronze, [(0, 1.05, .95, 0, 0, .08), (2.6, .8, .7, 0, 0, .06), (4.2, .85, .6, 0, 0, 0), (4.6, .25, .25, 0, 0, 0)], 16, 5)
        k.ball(bronze, .45, (0, 0, 5.1), 8, 6)
        k.cyl(bronze, .3, 5.4, 6.2, n=6, r2=0.0)
        k.tube(bronze, (.7, -.2, 4.0), (1.0, -.5, 1.4), .2, 5)
    return k.done()


# ---------------------------------------------------------------- Stonehenge (about 2500 BC; every stone as mapped)
def stonehenge():
    k = Kit('stonehenge')
    s, s2, blue, moss = M((0.68, 0.66, 0.6)), M((0.58, 0.56, 0.5)), M((0.42, 0.47, 0.5)), M((0.5, 0.55, 0.4))
    rnd = random.Random(11)

    def axis(r):
        cx, cy = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
        a, b = max(((p, q) for p in r for q in r), key=lambda e: hypot(e[0][0] - e[1][0], e[0][1] - e[1][1]))
        L = hypot(b[0] - a[0], b[1] - a[1])
        u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        t = [abs((p[0] - cx) * -u[1] + (p[1] - cy) * u[0]) for p in r]
        return cx, cy, u, L, max(t) * 2

    def stone(m, x, y, w, d, z0, h, ang, lean=0.0):
        """A rough upright: a lumpy, slightly tapering slab."""
        n, R = 9, []
        J = [rnd.uniform(.86, 1.06) for _ in range(n)]
        for i in range(5):
            f = i / 4
            q = (1.05, 1.0, .97, .93, .8)[i]
            r = []
            for j in range(n):
                a = TAU * j / n
                ca, sa = cos(a), sin(a)
                e = (abs(ca) ** 3 + abs(sa) ** 3) ** (-1 / 3)
                jj = J[j] * q * rnd.uniform(.96, 1.04)
                r.append((w / 2 * e * ca * jj, d / 2 * e * sa * jj + lean * f * h, z0 + (h - z0) * f + (rnd.uniform(-.12, .1) if i == 4 else 0)))
            R.append(r)
        with k.at(x, y, 0, ang):
            k.loft(m, R)

    def lintel(m, a, b, d, z, h):
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        with k.at((a.x + b.x) / 2, (a.y + b.y) / 2, z, math.atan2(b.y - a.y, b.x - a.x)):
            R = [[(x * L / 2 * q, y * d / 2 * q * rnd.uniform(.94, 1.04), zz) for x, y in ((-1, -1), (0, -1.05), (1, -1), (1, 1), (0, 1.05), (-1, 1))] for zz, q in ((0, .97), (h * .3, 1.02), (h * .8, 1.0), (h, .92))]
            k.loft(m, R, True)
    for kind, r in STONES:
        cx, cy, u, L, w = axis(r)
        ang = math.atan2(u[1], u[0])
        w = max(w, .5)
        if kind == 'arc':                                  # the famous run of the outer ring: four uprights, three lintels
            c = (-1.0, -1.6)
            A = sorted(math.atan2(p[1] - c[1], p[0] - c[0]) for p in r)
            R = 15.0
            pts = [(c[0] + R * cos(A[0] + .07 + (A[-1] - A[0] - .14) * i / 3), c[1] + R * sin(A[0] + .07 + (A[-1] - A[0] - .14) * i / 3)) for i in range(4)]
            for p in pts:
                stone(s, *p, 2.1, 1.15, -.8, 4.1, math.atan2(p[1] - c[1], p[0] - c[0]) + PI / 2)
            for p, q in zip(pts, pts[1:]):
                lintel(s2, p, q, 1.05, 4.05, .8)
        elif kind == 'pair':
            for e in (-1, 1):
                stone(s, cx + u[0] * e * (L / 2 - 1.05), cy + u[1] * e * (L / 2 - 1.05), 1.95, 1.1, -.8, 4.1, ang)
            lintel(s2, (cx - u[0] * L * .4, cy - u[1] * L * .4), (cx + u[0] * L * .4, cy + u[1] * L * .4), 1.05, 4.05, .8)
        elif kind == 'tri':                                # a trilithon
            for e in (-1, 1):
                stone(s, cx + u[0] * e * 1.45, cy + u[1] * e * 1.45, 2.2, 1.3, -.8, 5.9, ang)
            lintel(s2, (cx - u[0] * 2.4, cy - u[1] * 2.4), (cx + u[0] * 2.4, cy + u[1] * 2.4), 1.3, 5.85, 1.05)
        elif kind == 'great':                              # the one standing leg of the greatest
            stone(s, cx, cy, 2.5, 1.2, -.8, 7.0, ang)
            k.cyl(s, .3, 6.7, 7.25, cx, cy, 7, .22)          # its tenon
        elif kind == 'one':
            stone(s, cx, cy, min(L, 2.2), min(max(w, .9), 1.3), -.8, rnd.uniform(3.4, 4.1), ang)
        elif kind == 'big':
            stone(s, cx, cy, min(L, 2.4), 1.4, -.8, 5.4, ang)
        elif kind == 'blue':
            stone(blue, cx, cy, min(L, .95), min(w, .7), -.5, rnd.uniform(1.4, 2.3), ang, rnd.uniform(-.06, .06))
        else:                                              # fallen or a stump: its own outline, lying in the grass
            h = {'down': .75, 'low': 1.1}[kind]
            k.prism(s2, r, -.6, h, [(cx + (x - cx) * .82, cy + (y - cy) * .82) for x, y in r])
            k.prism(moss, [(cx + (x - cx) * .5, cy + (y - cy) * .5) for x, y in r], h, h + .03)
    return k.done()


# ---------------------------------------------------------------- St Peter's Basilica (Rome, 1626; 136.6 m)
def st_peters():
    k = Kit('stpeters')
    s, s2, dark, lead = M((0.93, 0.87, 0.75)), M((0.8, 0.73, 0.6)), M((0.24, 0.22, 0.22)), M((0.58, 0.64, 0.68))
    win, gold = G('window', (1.0, 0.82, 0.52)), M((0.95, 0.75, 0.3))
    # +y looks east over the square; the origin is the middle of the facade, the dome stands 125 m behind it
    DY = -125.0
    # nave, aisles, the crossing's three round arms
    k.prism(s, rect(60, 96, 0, -54), -3, 30)
    k.prism(s, rect(30, 180, 0, -100), 20, 44)
    k.gable(M((0.62, 0.55, 0.46)), 31, 90, 44, 6, 0, -50)
    k.prism(s, rect(112, 32, 0, DY), -3, 44)
    k.prism(s, rect(74, 82, 0, DY), -3, 44)
    for x, y, a in ((-56, DY, PI / 2), (56, DY, -PI / 2), (0, DY - 62, PI)):
        k.prism(s, ell(21, 21, 14, a, a + PI, x, y), -3, 44)
        k.prism(lead, ell(20, 20, 14, a, a + PI, x, y), 44, 50, ell(5, 5, 14, a, a + PI, x, y))
        for i in range(7):
            b = a + PI * (i + .5) / 7
            P = lambda u, z, d=0.0: Vector((x + (21.05 - d) * cos(b) - u * sin(b), y + (21.05 - d) * sin(b) + u * cos(b), z))
            k.pane(s2, P, 0, 12, 4.0, 7, 1.6, -.1)
            k.pane(dark, P, 0, 12.6, 2.6, 6, d=-.2)
            k.pane(dark, P, 0, 27, 2.4, 4, d=-.2)
            b2 = a + PI * i / 7
            k.bar(s, (x + 21 * cos(b2), y + 21 * sin(b2), -3), (x + 21 * cos(b2), y + 21 * sin(b2), 34), 1.8, 1.0)
    k.prism(s, rect(42, 30, 0, DY - 48), -3, 44)
    for z0, z1 in ((29.4, 31.2), (42.4, 44.2)):              # the cornices that run round the whole crossing
        for w, d, y in ((112, 32, DY), (74, 82, DY), (42, 30, DY - 48)):
            k.prism(s, rect(w + 1.8, d + 1.8, 0, y), z0, z1, cap0=True)
        for x, y in ((-56, DY), (56, DY), (0, DY - 62)):
            k.cyl(s, 22.0, z0, z1, x, y, 28, cap0=True)
    for sx in (-1, 1):                                       # windows and pilasters on its flat walls
        for x, y0 in ((37, DY + 41), (56, DY + 16), (37, DY - 41), (56, DY - 16)):
            q = 1 if y0 > DY else -1
            c = sx * (x - (8 if x == 56 else 5))
            P = wall(c + 6 * q, y0, PI if q > 0 else 0) if q > 0 else wall(c - 6, y0, 0)
            k.pane(s2, P, 6, 12, 4.0, 7, 1.6, -.1)
            k.pane(dark, P, 6, 12.6, 2.6, 6, d=-.2)
            k.pane(dark, P, 6, 34.5, 2.6, 4, d=-.2)
            for u in (1.8, 10.2):
                k.bar(s, P(u, -3, 0), P(u, 29.4, 0), 1.8, 1.0)
    for P, L, n in ((wall(-30, -6, -PI / 2), 78, 8), (wall(30, -84, PI / 2), 78, 8)):
        for i in range(n):
            u = (i + .5) * L / n
            k.pane(s2, P, u, 11, 4, 7, 1.6, -.06)
            k.pane(dark, P, u, 11.6, 2.6, 6, d=-.12)
            k.pane(dark, P, u, 24, 2.2, 3, d=-.12)
            k.bar(s, P(u - L / n / 2, -3, -.2), P(u - L / n / 2, 28, -.2), 1.8, .9)
        k.bar(s, P(0, 28.6, 0), P(L, 28.6, 0), 1.8, 1.2)
    # the facade: 114 m wide, a giant order of columns, the balcony, the attic and the thirteen statues
    W, H, F = 114.6, 45.4, 10.0
    k.prism(s, rect(W, 19, 0, F - 9.5), -3, H - 1)
    P = wall(W / 2, F, PI)
    k.prism(s, rect(48, 3.0, 0, F + 1.4), -3, 34)
    X = [3.2, 14, 20.6, 33.6, 40.2, 48.6, 66.0, 74.4, 81.0, 94.0, 100.6, 111.4]
    for i, u in enumerate(X):
        c = P(u, 0, -3.1 if 33 < u < 82 else -.4)
        if 13 < u < 101:
            k.column(s, c.x, c.y, 1.2, 27.4, 1.35, 12)
            k.box(s, (3.6, 3.6, 2.4), (c.x, c.y, 0))
        else:
            k.bar(s, (c.x, c.y, -3), (c.x, c.y, 28.6), 2.6, 1.0)
    for u, w in ((8.6, 6.2), (27.1, 5.4), (44.4, 4.0), (57.3, 7.4), (70.2, 4.0), (87.5, 5.4), (106, 6.2)):
        d = -3.0 if 33 < u < 82 else -.08
        k.pane(dark, P, u, 0, w, 9 if w > 5 else 7, w / 2 if u in (8.6, 106) else 0, d - .05, u in (8.6, 106))
        k.pane(s2, P, u, 13.4, w * .8, 1.2, d=d - .5)
        k.pane(s2, P, u, 14.4, w * .86, 8.6, 1.8, d - .06)
        k.pane(win if u == 57.3 else dark, P, u, 14.8, w * .56, 7.4, d=d - .12)
    k.box(M((0.6, 0.14, 0.14)), (4.6, .2, 2.2), P(57.3, 13.6, -3.7))
    k.bar(s, P(0, 30, 0), P(W, 30, 0), 2.6, 2.6)
    k.bar(s, P(31, 30, -3), P(83.6, 30, -3), 2.6, 2.6)
    k.bar(s, P(-.6, 31.9, -.4), P(W + .6, 31.9, -.4), 4.0, 1.0)
    k.bar(s, P(30.4, 31.9, -3.6), P(84.2, 31.9, -3.6), 4.0, 1.0)
    with k.at(0, F + 5.0, 0, PI):
        k.pediment(s, s2, 30, 32.4, 6.4, 0, 0, 0, 2.6)
    for i in range(9):
        k.pane(dark, P, 9 + i * 12.07, 35.4, 2.8, 4.0, d=-.08)
        k.pane(s2, P, 9 + i * 12.07 + 6, 34.4, 1.2, 7.4, d=-.1)
    k.bar(s, P(-.4, 43.4, -.2), P(W + .4, 43.4, -.2), 2.8, 1.0)
    k.bar(s, P(0, 44.8, 0), P(W, 44.8, 0), .8, 1.2)
    for i in range(13):
        c = P(23.5 + i * 5.63, 0, 0)
        with k.at(c.x, c.y, 45.4):
            k.lathe(s, [(1.0, 0), (.85, .8), (.75, 3.2), (.95, 4.2), (.3, 4.8), (.55, 5.3), (.2, 6.0)], n=8)
            if i == 6:
                k.bar(s, (1.1, 0, 0), (1.1, 0, 7.2), .22, .22)
                k.bar(s, (.4, 0, 6.2), (1.8, 0, 6.2), .22, .22)
            else:
                k.tube(s, (.6, 0, 3.9), (1.2, .5, 5.2 if i % 2 else 2.8), .25, 5)
    for u in (6.6, W - 6.6):                               # the two clocks
        c = P(u, 0, .4)
        k.box(s, (8, 1.4, 5), (c.x, c.y, 47.4))
        with k.at(m=Matrix.Translation((c.x, c.y + .8, 48)) @ Matrix.Rotation(-PI / 2, 4, 'X')):
            k.cyl(gold, 2.4, -.3, .1, n=20)
            k.cyl(M('white'), 2.0, .1, .2, n=20)
    for i in range(8):                                     # the steps
        k.prism(s2, rect(74 + i * 2, 1.6 + 2.0 * i, 0, F + 5 + i * 1.0), -3, 1.2 - i * .16)
    # the small domes either side of the great one
    for x in (-37, 37):
        k.prism(s, ell(9.5, 9.5, 8, PI / 8, TAU + PI / 8, x, -88), 28, 46)
        k.cyl(s, 7.6, 46, 53.5, x, -88, 16)
        for i in range(8):
            a = TAU * i / 8
            P2 = lambda u, z, d=0.0: Vector((x + (7.5 - d) * cos(a) - u * sin(a), -88 + (7.5 - d) * sin(a) + u * cos(a), z))
            k.pane(dark, P2, 0, 47.4, 2.0, 3.4, 1, -.15, True)
        k.cyl(s, 8.4, 53.2, 54, x, -88, 16, cap0=True)
        k.dome(lead, 7.6, 54, 7.4, x, -88, 16, 5)
        k.cyl(s, 1.5, 61, 65, x, -88, 8)
        k.cyl(lead, 1.7, 65, 67.4, x, -88, 8, 0.0)
    # Michelangelo's dome: the drum with its paired columns, sixteen ribs, three rings of dormers, the lantern
    with k.at(0, DY, 0):
        k.prism(s, ell(33, 33, 8, PI / 8, TAU + PI / 8), 42, 53)
        k.lathe(s, [(29.6, 53), (29.6, 57), (27.4, 57.4), (27.4, 59)], n=48)
        k.cyl(s, 23.6, 59, 75, n=48)
        for i in range(16):
            a = TAU * i / 16
            with k.at(0, 0, 0, a):
                k.box(s, (4.4, 3.0, 14.6), (24.6, 0, 66.3))
                for y in (-1.0, 1.0):
                    k.column(s, 27.4, y, 59, 12.6, .8, 8)
                k.box(s, (6.0, 4.2, 2.0), (25.4, 0, 72.8))
                k.box(s, (5.0, 3.4, 4.6), (24.6, 0, 76.6))
            with k.at(0, 0, 0, a + PI / 16):
                P2 = lambda u, z, d=0.0: Vector((23.55 - d, u, z))
                k.pane(s2, P2, 0, 61, 5.0, 7.6, 1.8, -.12)
                k.pane(win, P2, 0, 62, 3.0, 6.0, d=-.2)
        k.lathe(s, [(24.6, 73.4), (26.0, 74.6), (24.4, 75), (24.4, 79.2), (25.2, 79.8), (24.0, 80.4)], n=48)
        cap = [(23.6 * cos(t) ** .86, 80.4 + 31.4 * sin(t) / sin(1.38)) for t in (1.38 * i / 10 for i in range(11))]
        k.lathe(lead, cap, n=48, smooth=True)
        for i in range(16):
            a = TAU * i / 16
            for (r0, z0), (r1, z1) in zip(cap, cap[1:]):
                k.bar(M((0.78, 0.8, 0.78)), (r0 * cos(a), r0 * sin(a), z0), (r1 * cos(a), r1 * sin(a), z1), .4 + r0 * .055, .9)
            for q, e in ((2, 1.0), (4, .8), (6, .6)):
                r, z = cap[q]
                with k.at(0, 0, 0, a + PI / 16):
                    k.box(s, (1.6 * e, 2.0 * e, 2.4 * e), (r + .1, 0, z + .4))
                    k.box(dark, (.1, 1.2 * e, 1.5 * e), (r + .1 + .82 * e, 0, z + .4))
        k.lathe(s, [(6.6, 111), (6.6, 113), (5.4, 113.2)], n=24)
        k.cyl(G('lantern', (1.0, 0.88, 0.62)), 3.0, 113, 121, n=16)
        for i in range(16):
            a = TAU * i / 16
            k.column(s, 4.4 * cos(a), 4.4 * sin(a), 113.2, 7.6, .42, 6)
        k.lathe(s, [(5.4, 120.8), (5.4, 122), (4.0, 122.6), (3.0, 124)], n=24)
        k.lathe(lead, [(3.0, 124), (1.6, 127), (.8, 130)], n=16)
        k.ball(gold, 1.25, (0, 0, 131.2), 12, 8)
        k.bar(gold, (0, 0, 132.3), (0, 0, 136.6), .34, .34)
        k.bar(gold, (-1.3, 0, 135), (1.3, 0, 135), .34, .34)
    return k.done()


# ---------------------------------------------------------------- the Atomium (Brussels, 1958; 102 m)
def atomium():
    k = Kit('atomium')
    m, m2, gl = M((0.8, 0.84, 0.88)), M((0.6, 0.65, 0.7)), M((0.2, 0.26, 0.33))
    R, Z0, Z1 = 9.2, 11.8, 92.8
    D = (Z1 - Z0) / 3
    # a cube stood on its corner: a ball at each corner and one in the middle, tubes along every edge and diagonal
    lo = [Vector((38.2 * cos(a), 38.2 * sin(a), Z0 + D)) for a in (PI, PI / 3, -PI / 3)]
    up = [Vector((38.2 * cos(a), 38.2 * sin(a), Z0 + 2 * D)) for a in (0, 2 * PI / 3, -2 * PI / 3)]
    bot, mid, top = Vector((0, 0, Z0)), Vector((0, 0, (Z0 + Z1) / 2)), Vector((0, 0, Z1))
    lights = G('spark', (0.9, 0.96, 1.0))
    for c in [bot, mid, top] + lo + up:
        k.ball(m, R, c, 20, 11)
        for q in range(3):                                  # the seams of its plates
            z = (-.45, 0, .45)[q]
            r = math.sqrt(1 - z * z) * R
            k.lathe(m2, [(r + .05, c.z + z * R - .12), (r + .05, c.z + z * R + .12)], c.x, c.y, 22, cap1=False)
        for i in range(8):
            a = TAU * i / 8
            f = lambda t, w: c + Vector((sin(t) * cos(a) - w * sin(a), sin(t) * sin(a) + w * cos(a), -cos(t))) * (R + .06)
            for q in range(1, 9):                           # (flat strips: they are plate joints)
                t0, t1 = PI * q / 10, PI * (q + 1) / 10
                k.face(m2, [f(t0, -.009), f(t0, .009), f(t1, .009), f(t1, -.009)], f((t0 + t1) / 2, 0) - c)
        for i in range(12):                                 # portholes round the belly, and the night's sparkling dots
            a = TAU * (i + .5) / 12
            p = c + Vector((cos(a) * .985, sin(a) * .985, .17)) * R
            k.ball(gl, .75, p, 6, 3)
            for z in (-.6, .62):
                q = c + Vector((cos(a) * math.sqrt(1 - z * z), sin(a) * math.sqrt(1 - z * z), z)) * R
                k.ball(lights, .32, q, 4, 2)

    def tube(a, b, r=1.55):
        d = (b - a).normalized()
        k.tube(m, a + d * R * .97, b - d * R * .97, r, 10, caps=False)
        for f in (.02, .5, .98):
            p = (a + d * R).lerp(b - d * R, f)
            k.tube(m2, p - d * .3, p + d * .3, r + .15, 10)
    for a in lo:
        tube(bot, a)
        tube(a, mid)
        for b in up:
            if (a - b).length < 52:
                tube(a, b)
    for b in up:
        tube(b, top)
        tube(mid, b)
    tube(bot, mid, 1.7)
    tube(mid, top, 1.7)
    for a in lo:                                             # the three bipods under the lower balls
        o = Vector((a.x, a.y, 0)).normalized()
        t = Vector((-o.y, o.x, 0))
        for sg in (-1, 1):
            k.tube(m2, Vector((a.x, a.y, a.z - R * .8)) + t * sg * 2, Vector((a.x, a.y, -2)) - o * 6 + t * sg * 7, .8, 8)
        k.box(M('conc'), (6, 19, 1.0), Vector((a.x, a.y, .2)) - o * 6, math.atan2(o.y, o.x))
    # the round pavilion at the foot
    k.cyl(gl, 12.5, -2, 3.4, n=30)
    k.cyl(M('white'), 14, 3.4, 4.3, n=30, cap0=True)
    k.lathe(G('hall', (1.0, 0.88, 0.66)), [(12.6, 2.6), (12.6, 2.9)], n=30, cap1=False)
    return k.done()


# ---------------------------------------------------------------- El Castillo (Chichen Itza, about 900; 55 m square, 30 m)
def chichen():
    k = Kit('chichen')
    s, s2, s3, dark = M((0.84, 0.81, 0.72)), M((0.74, 0.7, 0.61)), M((0.62, 0.59, 0.51)), M((0.16, 0.14, 0.13))
    W, H, n = 55.3, 24.0, 9
    w = lambda i: W - (W - 19.6) * i / n
    for i in range(n):                                       # nine terraces with their sunk panels
        z0, z1 = H * i / n, H * (i + 1) / n
        k.prism(s if i % 2 == 0 else s2, rect(w(i), w(i)), z0 if i else -2, z1, rect(w(i) - .9, w(i) - .9))
        k.prism(s, rect(w(i) - .5, w(i) - .5), z1 - .4, z1 + .02, cap0=True)
        for P, L in sides(w(i) - .3, w(i) - .3):
            m = max(3, 9 - i)
            for q in range(m):
                for e in (0, 1):
                    u = (L / 2 + 5.4 + (q + .5) * (L / 2 - 6) / m) if e else (L / 2 - 5.4 - (q + .5) * (L / 2 - 6) / m)
                    k.pane(s3, P, u, z0 + .7, (L / 2 - 6) / m * .72, 1.25, d=-.02)
    # four stairs of 91 steps, with balustrades; +y is the north stair, the one with the serpents' heads
    for q in range(4):
        with k.at(0, 0, 0, q * PI / 2):
            y0, y1, m = 35.4, 9.8, 30
            for i in range(m):
                a = y0 - (y0 - y1) * i / m
                b = H * (i + 1) / m
                k.box(s, (7.6, (y0 - y1) / m, b + 2), (0, a - (y0 - y1) / m / 2, b / 2 - 1), cap0=False)
            for x in (-4.4, 4.4):
                k.bar(s, (x, y0 - .4, .2), (x, y1, H + .3), 1.2, 1.4)
                if q == 0:                                   # (Kukulkan: jaws open at the foot of the north stair)
                    k.box(s2, (1.7, 3.0, 1.3), (x, y0 + 1.6, .9))
                    k.box(s2, (1.7, 3.4, .5), (x, y0 + 1.9, .2))
                    k.tube(M((0.72, 0.4, 0.3)), (x, y0 + 2.4, .45), (x, y0 + 4.2, .55), .25, 5)
                    for e in (-1, 1):
                        k.ball(dark, .24, (x + e * .84, y0 + 2.0, 1.2), 6, 4)
                    k.box(s, (1.9, 1.2, 1.0), (x, y0 + .4, 1.9))
    # the temple on top
    k.prism(s, rect(18.6, 18.6), H, H + .5)
    k.prism(s, rect(13.6, 16.4), H + .5, H + 3.6)
    k.prism(s, rect(14.6, 17.4), H + 3.6, H + 4.2, cap0=True)
    k.prism(s2, rect(14, 16.8), H + 4.2, H + 5.6)
    k.prism(s, rect(14.8, 17.6), H + 5.6, H + 6.2, cap0=True)
    for i, (P, L) in enumerate(sides(13.6, 16.4)):
        k.pane(dark, P, L / 2, H + .5, 5.4 if i == 2 else 1.8, 2.6, d=-.06)
        if i == 2:
            for u in (-.95, .95):
                c = P(L / 2 + u, 0, -.1)
                k.cyl(s, .5, H + .5, H + 3.1, c.x, c.y, 9)
    for P, L in sides(14, 16.8):
        for i in range(3):
            k.box(s, (1.6, .4, 1.0), P(L * (i + .5) / 3, H + 4.9, 0), atan(P))
    return k.done()


# ---------------------------------------------------------------- the Gateway Arch (St Louis, 1965; 192 m high and wide)
def gateway_arch():
    k = Kit('gatewayarch')
    m, m2 = M((0.8, 0.84, 0.88)), M((0.68, 0.73, 0.78))
    FT = .3048
    hw, N = 299.2239, 44
    zc = lambda x: 693.8597 - 68.7672 * math.cosh(.0100333 * x)          # the weighted catenary, in feet
    # equal steps along the curve; the section is an equilateral triangle, its flat side out, 54 ft wide at the
    # ground and 17 ft at the top
    S, xs = [0.0], [-hw + 2 * hw * i / 4000 for i in range(4001)]
    for a, b in zip(xs, xs[1:]):
        S.append(S[-1] + hypot(b - a, zc(b) - zc(a)))
    R, j = [], 0
    for i in range(N + 1):
        s = S[-1] * i / N
        while j < 3999 and S[j + 1] < s:
            j += 1
        x = xs[j] + (xs[j + 1] - xs[j]) * (s - S[j]) / (S[j + 1] - S[j])
        if i in (0, N):
            x = -hw if i == 0 else hw
        z = zc(x)
        t = Vector((0, 1, -68.7672 * .0100333 * math.sinh(.0100333 * x))).normalized()
        n = Vector((0, -t.z, t.y))                                       # outward (up at the top)
        c = Vector((0, x, z))
        side = 54 + (17 - 54) * max(0, z) / 625.0925
        h = side * .8660254
        R.append([(c + n * h / 3 + Vector((side / 2, 0, 0))) * FT, (c + n * h / 3 - Vector((side / 2, 0, 0))) * FT, (c - n * h * 2 / 3) * FT])
    for a, b in zip(R, R[1:]):
        for e in range(3):
            f = (e + 1) % 3
            q = [a[e], a[f], b[f], b[e]]
            mid = sum(a + b, Vector()) / 6
            k.face(m if e != 0 else m2, q, sum(q, Vector()) / 4 - mid)
    for r in (R[0], R[-1]):                                              # down into the ground
        for e in range(3):
            f = (e + 1) % 3
            q = [r[e], r[f], r[f] + Vector((0, 0, -4)), r[e] + Vector((0, 0, -4))]
            k.face(m, q, sum(q, Vector()) / 4 - sum(r, Vector()) / 3 + Vector((0, 0, 2)))
    top = zc(0) * FT + 17 * .866 / 3 * FT
    for i in range(-7, 8):                                               # the gallery's windows at the top
        for sg in (-1, 1):
            k.box(M('glassdk'), (.12, .62, .3), (sg * 2.32, i * 1.05, top - 1.0 - abs(i) * .055), 0)
    for sg in (-1, 1):
        k.box(M((0.72, 0.7, 0.66)), (26, 26, 3), (0, sg * hw * FT, -1.4))
        for x in (-10, 10):
            k.box(G('flood', (1.0, 0.97, 0.9)), (1.2, 1.2, .4), (x, sg * (hw * FT - 2), .25))
    return k.done()


# ---------------------------------------------------------------- the Golden Gate Bridge (1937; towers 227 m, 1280 m between)
def golden_gate():
    k = Kit('goldengate')
    o, o2 = M((0.82, 0.31, 0.14)), M((0.64, 0.23, 0.12))
    conc, road = M((0.72, 0.69, 0.63)), M((0.32, 0.32, 0.34))
    Y, TW, DZ = 642.0, 13.7, 67.0                    # the towers' distance from mid-span; half the width between cables; the road
    dz = lambda y: DZ + 6.0 * (1 - min(abs(y) / Y, 1) ** 2) if abs(y) < Y else DZ - (abs(y) - Y) * .012
    for s in (-1, 1):
        y = s * Y
        k.prism(conc, ell(26, 15, 20, 0, TAU, 0, y), -20, 9)
        k.prism(conc, ell(23, 12, 20, 0, TAU, 0, y), 9, 13)
        # each leg in four stepped tiers, fluted like the rest of the Art Deco bridge
        tiers = [(13, 74, 7.6, 14.0), (74, 123, 6.9, 12.0), (123, 162, 6.2, 10.0), (162, 195, 5.3, 8.6), (195, 224, 4.3, 7.2)]
        for z0, z1, w, d in tiers:
            for sx in (-1, 1):
                x = sx * TW
                k.box(o, (w, d, z1 - z0), (x, y, (z0 + z1) / 2))
                for q in (-1, 1):
                    k.box(o2, (w * .22, d + .5, z1 - z0 - 1), (x + q * w * .26, y, (z0 + z1) / 2))
                    k.box(o2, (w + .5, d * .2, z1 - z0 - 1), (x, y + q * d * .24, (z0 + z1) / 2))
                k.box(o, (w + .8, d + .8, 1.2), (x, y, z1 - .6))
        for sx in (-1, 1):
            k.box(o, (5.4, 8.6, 3), (sx * TW, y, 225.4))
            k.ball(G('red', (1.0, 0.16, 0.1)), .7, (sx * TW, y, 227.8), 7, 5)
        # portal struts above the road, chamfered at their corners; X braces below it
        for z, h in ((116, 10.5), (156, 10), (189, 8.6), (219, 8)):
            k.box(o, (2 * TW, 4.4, h), (0, y, z))
            k.box(o2, (2 * TW - 8, 4.9, h * .5), (0, y, z))
            for i in range(-3, 4):
                k.box(o, (.7, 5.2, h * .5), (i * 2.6, y, z))
            for sx in (-1, 1):
                with k.at(0, y):
                    k.prism_y(o, [(sx * (TW - 2.4), z - h / 2), (sx * (TW - 7.2), z - h / 2), (sx * (TW - 2.4), z - h / 2 - 5)], -2, 2)
        for z0, z1 in ((15, 38), (38, 62)):
            for sx in (-1, 1):
                for e in (-1, 1):
                    k.bar(o, (sx * (TW - 3), y + e * 3, z0), (-sx * (TW - 3), y + e * 3, z1), 1.6, 2.0)
            k.box(o, (2 * TW, 6, 2.4), (0, y, z1))
    # the main cables and their hangers: over the towers, down to mid-span, out to the anchorages
    cab = lambda y: 78.5 + (223.6 - 78.5) * (y / Y) ** 2 if abs(y) <= Y else 223.6 - (abs(y) - Y) / 343 * (223.6 - 66) - 14 * sin(PI * (abs(y) - Y) / 343)
    E_ = Y + 343
    near, far, pale = Kit('goldengate_near'), Kit('goldengate_far'), M((0.84, 0.46, 0.34))
    ys = [-E_ + 343 * i / 10 for i in range(10)] + [-Y + 2 * Y * i / 44 for i in range(45)] + [Y + 343 * (i + 1) / 10 for i in range(10)]
    for sx in (-1, 1):
        k.rope(o, [(sx * TW, y, cab(y)) for y in ys], .95, 5)      # (cables and hangers stouter than real: thinner, they break up into dots from the shore)
        for i in range(-65, 65):
            y = (i + .5) * 15.2                              # (every 15 m, in pairs, like the real ones)
            if abs(abs(y) - Y) > 9 and cab(y) > dz(y) + 1:
                for q in (-.35, .35):
                    near.tube(o, (sx * TW, y + q, dz(y)), (sx * TW, y + q, cab(y)), .12, 4, caps=False, smooth=True)
                if i % 2 == 0:
                    far.tube(pale, (sx * TW, y, dz(y)), (sx * TW, y, cab(y)), .3, 3, caps=False, smooth=True)
    # the deck: the road on its deep stiffening truss
    n = 2 * int(E_ / 23)
    Yq = [-E_ + 2 * E_ * i / n for i in range(n + 1)]
    for i, (a, b) in enumerate(zip(Yq, Yq[1:])):
        za, zb = dz(a), dz(b)
        k.bar(road, (0, a, za - .75), (0, b, zb - .75), 26.6, .5)
        for sx in (-1, 1):
            x = sx * TW
            k.bar(o, (x, a, za - .7), (x, b, zb - .7), 1.0, 2.0)
            k.bar(o, (x, a, za - 8), (x, b, zb - 8), .9, 1.7)
            k.bar(o, (x, a, za - (0.5 if i % 2 else 8)), (x, b, zb - (8 if i % 2 else 0.5)), .9, .9)
            k.bar(o, (x, a, za - .5), (x, a, za - 8), .8, .8)
            k.bar(o2, (x, a, za + 1.2), (x, b, zb + 1.2), .25, .3)
            for q in (-1, 1):                                # (closed in behind the truss, or from afar only its dots are left)
                k.face(o2, [(x - sx * .3, a, za - 8), (x - sx * .3, b, zb - 8), (x - sx * .3, b, zb - .5), (x - sx * .3, a, za - .5)], (q, 0, 0))
        k.bar(o2, (-TW, a, za - 7.8), (TW, a, za - 7.8), .6, .8)
    # the concrete piers at the ends of the side spans, and the steel arch that carries the road over Fort Point
    rz = lambda y: dz(y) if abs(y) < 985 else dz(985) - (abs(y) - 985) * .065          # (the road comes down from there)
    conc2 = M((0.62, 0.59, 0.54))
    for y in (-984, -1097.6, 988):
        z1 = rz(y)
        for sx in (-1, 1):
            k.prism(conc2, rect(7, 12.6, sx * 15, y), -22, 5, rect(6.4, 12, sx * 15, y))
            k.prism(conc, rect(5.4, 11, sx * 15, y), 5, z1 - 9, rect(4.8, 10.4, sx * 15, y))
            for q in (-1, 0, 1):                                                       # flutes up its outer face
                k.box(conc2, (.5, 1.5, z1 - 26), (sx * 17.7, y + q * 3.1, z1 / 2 - 1))
            k.prism(conc2, rect(5.8, 11.4, sx * 15, y), z1 - 9, z1 - 7.6, cap0=True)
            k.prism(conc, rect(3.2, 9.6, sx * 15.8, y), z1 - 7.6, z1 + 3.4, rect(2.8, 8.4, sx * 15.8, y))
            k.box(conc2, (3.2, 8.8, .6), (sx * 15.8, y, z1 + 3.6))
        for z in (z1 * .45, z1 - 10.5):
            k.box(conc, (26, 5, 3.4), (0, y, z))
    a0, a1 = -989.4, -1092.2
    ym, hw = (a0 + a1) / 2, (a0 - a1) / 2
    lo = lambda y: 15 + (rz(ym) - 27) * (1 - ((y - ym) / hw) ** 2)                       # the arch's lower and upper ribs
    up = lambda y: lo(y) + 3.6 + 1.6 * ((y - ym) / hw) ** 2
    A = [a0 + (a1 - a0) * i / 12 for i in range(13)]
    for i, (a, b) in enumerate(zip(A, A[1:])):
        for sx in (-1, 1):
            x = sx * 13.2
            k.bar(o, (x, a, lo(a)), (x, b, lo(b)), 1.3, 1.2)
            k.bar(o, (x, a, up(a)), (x, b, up(b)), 1.3, 1.2)
            k.bar(o2, (x, a, lo(a) if i % 2 else up(a)), (x, b, up(b) if i % 2 else lo(b)), .7, .7)
            k.bar(o2, (x, b, lo(b)), (x, b, up(b)), .7, .7)
            # the truss under the road, and the posts that stand on the arch
            za, zb = rz(a) - 1.4, rz(b) - 1.4
            k.bar(o, (x, a, za), (x, b, zb), 1.0, 1.4)
            k.bar(o, (x, a, za - 5.2), (x, b, zb - 5.2), .9, 1.1)
            k.bar(o, (x, a, za - (0 if i % 2 else 5.2)), (x, b, zb - (5.2 if i % 2 else 0)), .7, .7)
            k.bar(o, (x, b, zb), (x, b, zb - 5.2), .7, .7)
            if i < 11 and zb - 5.2 - up(b) > 1:
                k.bar(o, (x, b, up(b)), (x, b, zb - 5.2), 1.0, 1.0)
        k.bar(o2, (-13.2, b, lo(b)), (13.2, b, lo(b)), .8, .8)
        k.bar(o2, (-13.2, b, up(b)), (13.2, b, up(b)), .8, .8)
        k.bar(o2, (-13.2 if i % 2 else 13.2, a, lo(a)), (13.2 if i % 2 else -13.2, b, lo(b)), .6, .6)
        k.bar(o2, (-13.2, b, rz(b) - 6.6), (13.2, b, rz(b) - 6.6), .8, .9)
    # the road goes on over the arch, and over the concrete housings its cables are anchored in at either end
    for a, b in ((-985, -1040), (-1040, -1102)):
        k.bar(road, (0, a, rz(a) - .75), (0, b, rz(b) - .75), 26.6, .5)
        for sx in (-1, 1):
            k.bar(o2, (sx * 13.4, a, rz(a) + 1.2), (sx * 13.4, b, rz(b) + 1.2), .25, .3)
    def housing(S, foot):
        """A run of concrete under the road from its sections (y, left, right): battered walls, buttresses, a parapet."""
        for (ya, la, ra), (yb, lb, rb) in zip(S, S[1:]):
            A = [(la, ya), (ra, ya), (rb, yb), (lb, yb)]
            za, zb = rz(ya) - .5, rz(yb) - .5
            k.face(road, [(la, ya, za), (ra, ya, za), (rb, yb, zb), (lb, yb, zb)], (0, 0, 1))
            for (xa, xb, e) in ((la, lb, -1), (ra, rb, 1)):
                k.face(conc, [(xa, ya, foot), (xb, yb, foot), (xb, yb, zb), (xa, ya, za)], (e, 0, 0))
                k.bar(conc2, (xa + e * .25, ya, za - 2.2), (xb + e * .25, yb, zb - 2.2), .7, 1.1)
                k.bar(conc, (xa, ya, za + .8), (xb, yb, zb + .8), .6, 1.9)
                m = max(1, round(abs(yb - ya) / 7.5))
                for i in range(m + 1):
                    t = i / m
                    x, y, z = xa + (xb - xa) * t, ya + (yb - ya) * t, za + (zb - za) * t
                    k.prism(conc2, rect(1.8, 1.7, x + e * .3, y), foot, z - 3, rect(1.1, 1.3, x + e * .2, y), cap1=True)
        for (y, l, r), e in ((S[0], -1), (S[-1], 1)):
            z = rz(y) - .5
            k.face(conc, [(l, y, foot), (r, y, foot), (r, y, z), (l, y, z)], (0, e * (1 if S[-1][0] > S[0][0] else -1), 0))
    housing([(992, -14, 14), (1024, -14, 14), (1058, -14, 14), (1091, -14, 14)], 12)
    for y0, y1, w, d in ((1014, 1050, 19.4, 7), (1050, 1084, 22.8, 9)):            # (stepped shoulders either side of it)
        z = rz(y1) - d
        k.prism(conc, rect(2 * w, y1 - y0, 0, (y0 + y1) / 2), 12, z)
        k.prism(conc2, rect(2 * w + 1, y1 - y0 + 1, 0, (y0 + y1) / 2), z - 1.6, z - .6, cap0=True)
        for sx in (-1, 1):
            for i in range(4):
                k.box(conc2, (.8, 1.6, z - 15), (sx * (w + .2), y0 + (i + .5) * (y1 - y0) / 4, (z + 11) / 2))
    housing([(-1102, -14, 14), (-1143, -13.8, 14.2), (-1164, -12, 15.8), (-1188, -7.6, 20), (-1203, -4.4, 23.8)], -4)
    k.prism(conc, rect(24, 41, -10.2, -1182.5), -4, 36)
    k.prism(conc2, rect(25, 42, -10.2, -1182.5), 34.4, 35.4, cap0=True)
    for i in range(5):
        k.box(conc2, (.8, 1.6, 36), (-22.4, -1165.5 - i * 8.5, 16))
    # Fort Point under the arch: brick walls round a courtyard, three tiers of arches looking into it
    brick, brick2, sill = M((0.56, 0.31, 0.24)), M((0.46, 0.25, 0.2)), M((0.7, 0.66, 0.6))
    gun, yard, white = M((0.17, 0.14, 0.14)), M((0.6, 0.55, 0.48)), M((0.88, 0.88, 0.85))
    out = [(16.5, -1067.3), (4, -1074.2), (.4, -1071.9), (1.4, -1030.8), (-7.5, -1024.8), (-8.5, -1020.4), (-4.6, -1013.7), (-.3, -1013.1), (9.1, -1018.7),
           (45.1, -999.3), (49.8, -998.8), (61.1, -1005.5), (70, -1000.7), (74.2, -1002), (77.8, -1009), (77, -1012.7), (67.5, -1018), (66.9, -1039.2)]
    inn = [(12, -1057), (12, -1029), (46, -1011), (56, -1017), (56, -1034)]
    to = [0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 4]                     # (the courtyard's corner behind each outer one)
    F0, F1 = 2.9, 16.4
    mid = Vector((36, -1031, 0))
    for i in range(len(out)):
        (xa, ya), (xb, yb), j = out[i], out[(i + 1) % len(out)], (i + 1) % len(out)
        L, a = math.hypot(xb - xa, yb - ya), math.atan2(yb - ya, xb - xa)
        P = wall((xa + xb) / 2, (ya + yb) / 2, a)
        if (P(0, 0, -1) - P(0, 0, 0)).dot(Vector((xa + xb, ya + yb, 0)) / 2 - mid) < 0:
            P = wall((xa + xb) / 2, (ya + yb) / 2, a + PI)
        N = P(0, 0, -1) - P(0, 0, 0)
        k.face(brick, [P(-L / 2, -3), P(L / 2, -3), P(L / 2, F1 + 1.1), P(-L / 2, F1 + 1.1)], N)
        k.face(brick2, [P(-L / 2, F1, .9), P(L / 2, F1, .9), P(L / 2, F1 + 1.1, .9), P(-L / 2, F1 + 1.1, .9)], -N)
        k.face(sill, [P(-L / 2, F1 + 1.1), P(L / 2, F1 + 1.1), P(L / 2, F1 + 1.1, .9), P(-L / 2, F1 + 1.1, .9)], (0, 0, 1))
        k.bar(sill, P(-L / 2, F1 - .3, -.1), P(L / 2, F1 - .3, -.1), .5, .4)
        m = int(L // 5.2)
        for q in range(m):
            for z in (F0 + 1.7, F0 + 6.0, F0 + 10.2):
                u = (q + .5 - m / 2) * 5.2
                k.pane(sill, P, u, z - .15, 1.5, 1.1, .5, -.05, True, 4)
                k.pane(gun, P, u, z, 1.0, .9, .4, -.09, True, 4)
        p, q = inn[to[i]], inn[to[j]]
        k.face(sill, [(xa, ya, F1), (xb, yb, F1), (*q, F1)] + ([(*p, F1)] if p != q else []), (0, 0, 1))
    k.face(yard, [(*p, F0 + .15) for p in inn], (0, 0, 1))
    for p, q in zip(inn, inn[1:] + inn[:1]):
        L, a = math.hypot(q[0] - p[0], q[1] - p[1]), math.atan2(q[1] - p[1], q[0] - p[0])
        P = wall((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, a)
        if (P(0, 0, -1) - P(0, 0, 0)).dot(mid - Vector((p[0] + q[0], p[1] + q[1], 0)) / 2) < 0:
            P = wall((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, a + PI)
        k.face(brick, [P(-L / 2, 0), P(L / 2, 0), P(L / 2, F1 + 1), P(-L / 2, F1 + 1)], P(0, 0, -1) - P(0, 0, 0))
        m = max(1, int(L // 4.4))
        for i in range(m):
            for t in range(3):
                k.pane(gun, P, (i + .5 - m / 2) * L / m, F0 + .3 + t * 4.4, L / m - 1.1, 1.9, (L / m - 1.1) / 2, -.06, True, 5)
        for t in (1, 2, 3):
            k.bar(sill, P(-L / 2, F0 + t * 4.4 - .2, -.12), P(L / 2, F0 + t * 4.4 - .2, -.12), .35, .3)
    k.cyl(white, 1.5, F1, F1 + 5.6, 68, -1009, 10, 1.1)                                # its little iron lighthouse
    k.cyl(gun, 1.7, F1 + 5.6, F1 + 5.9, 68, -1009, 10)
    k.cyl(G('lamp', (1.0, 0.82, 0.5)), .9, F1 + 5.9, F1 + 7.4, 68, -1009, 8)
    k.cyl(gun, 1.25, F1 + 7.4, F1 + 8.5, 68, -1009, 8, 0)
    lamp = G('lamp', (1.0, 0.82, 0.5))
    for i in range(-20, 21):
        for sx in (-1, 1):
            y = i * 46.0
            if abs(abs(y) - Y) < 12:
                continue
            k.bar(o2, (sx * 12.6, y, dz(y) - .5), (sx * 12.6, y, dz(y) + 8), .3, .3)
            k.box(lamp, (1.3, .6, .4), (sx * 12.0, y, dz(y) + 8))
    near.done()
    far.done()
    return k.done()


# ---------------------------------------------------------------- the skyscrapers: shared bits
def shaft(k, stone, dark, lit, w, d, z0, z1, cx=0.0, cy=0.0, pitch=3.1, gap=0.5, edge=2.2, seed=1):
    """A block with its windows in upright dark strips between stone piers, a few of them lit at night."""
    k.prism(stone, rect(w, d, cx, cy), z0, z1)
    rnd = random.Random(seed)
    for P, L in sides(w, d, cx, cy):
        n = max(1, int((L - 2 * edge) / pitch))
        for i in range(n):
            u = L / 2 + (i - (n - 1) / 2) * pitch
            k.pane(dark, P, u, z0 + 1.2, pitch * gap, z1 - z0 - 3.2, d=-.25)
            for _ in range(rnd.choice((0, 1)) + int((z1 - z0) / 50)):
                h = rnd.choice((2.2, 2.2, 5.8))
                if z1 - z0 > h + 5:
                    k.pane(lit, P, u, rnd.uniform(z0 + 2, z1 - h - 3), pitch * gap * .8, h, d=-.5)


# ---------------------------------------------------------------- the Empire State Building (New York, 1931; 443 m)
def empire():
    k = Kit('empire')
    s, s2, dark, steel = M((0.84, 0.79, 0.7)), M((0.72, 0.67, 0.58)), M((0.42, 0.42, 0.43)), M((0.74, 0.77, 0.8))
    lit = G('office', (0.72, 0.56, 0.34))
    # x runs along the block, west to east; the setbacks as the map has them
    shaft(k, s, dark, lit, 129.4, 59.6, -3, 24, 0, 1.6, 4.2, .55, 3, 1)
    for i, (w, d, z0, z1) in enumerate(((94.3, 50.5, 24, 75), (71.4, 50.5, 75, 90), (67.9, 41.5, 90, 115), (55.8, 41.5, 115, 255),
                                        (51.8, 37.7, 255, 290), (45.4, 29.1, 290, 310), (43.5, 27.0, 310, 320))):
        shaft(k, s, dark, lit, w, d, z0, z1, 0, -1.2, 4.1, .48, 2.6, i + 2)
        k.prism(s2, rect(w + .8, d + .8, 0, -1.2), z1 - 1.6, z1 + .5, cap0=True)
    # the long faces: a projecting bay either side of the middle all the way up the tower
    for y, a in ((-1.2 - 41.5 / 2, 0), (-1.2 + 41.5 / 2, PI)):
        for sx in (-1, 1):
            for z0, z1 in ((115, 255), (255, 286)):
                k.box(s, (2.0, 1.6, z1 - z0), (sx * 9.5, y, (z0 + z1) / 2))
                k.box(s, (2.0, 1.6, z1 - z0), (sx * 21.5, y, (z0 + z1) / 2))
    k.prism(dark, rect(20, 1.0, 0, -28.9), 3, 15)                       # the tall window over the doors
    # the 86th floor's terrace, then the mooring mast with its four winged buttresses, glass between them
    k.prism(steel, rect(37.3, 20.9, 0, -1.2), 320, 329)
    k.prism(s, rect(31, 17, 0, -1.2), 329, 333)
    with k.at(0, -1.2, 0):
        k.cyl(steel, 5.4, 333, 367, n=16, r2=4.8)
        glass = G('mast', (1.0, 0.95, 0.85))
        for i in range(4):
            with k.at(0, 0, 0, PI / 4 + i * PI / 2):
                k.box(steel, (3.4, 2.4, 14), (6.2, 0, 340))
                k.box(steel, (2.4, 2.0, 30), (5.2, 0, 350))
            with k.at(0, 0, 0, i * PI / 2):
                k.box(glass, (.3, 3.0, 27), (5.25, 0, 350))
        k.lathe(steel, [(5.6, 366), (6.3, 367), (6.3, 370), (5.4, 370.6), (5.4, 373), (4.6, 374), (4.2, 377.5), (2.6, 380), (1.7, 381)], n=20)
        k.lathe(glass, [(6.36, 368), (6.36, 369.2)], n=20, cap1=False)
        for r, z0, z1 in ((1.6, 381, 398), (1.15, 398, 418), (.7, 418, 432), (.3, 432, 443)):
            k.cyl(M((0.62, 0.65, 0.68)), r, z0, z1, n=8)
        for z in range(384, 418, 5):
            k.cyl(M((0.5, 0.53, 0.56)), 2.1, z, z + 1.2, n=8, cap0=True)
        k.ball(G('red', (1.0, 0.16, 0.1)), .8, (0, 0, 443.4), 6, 4)
    return k.done()


# ---------------------------------------------------------------- the Chrysler Building (New York, 1930; 319 m)
def chrysler():
    k = Kit('chrysler')
    s, s2, dark, steel, steel2 = M((0.86, 0.85, 0.82)), M((0.5, 0.51, 0.53)), M((0.42, 0.44, 0.48)), M((0.84, 0.87, 0.9)), M((0.6, 0.64, 0.68))
    lit = G('office', (0.72, 0.56, 0.34))
    for i, (w, d, z0, z1) in enumerate(((64, 62, -3, 50), (52.4, 50.8, 50, 70), (46.6, 45.6, 70, 80), (30.6, 39.8, 80, 90), (28.7, 35.3, 90, 185))):
        shaft(k, s, dark, lit, w, d, z0, z1, 0, -1.0 if z0 < 50 else 0, 3.8, .48, 2.4, i + 11)
        k.prism(s2, rect(w + .6, d + .6, 0, -1.0 if z0 < 50 else 0), z1 - 2.2, z1 + .4, cap0=True)
    shaft(k, s, dark, lit, 28.7, 19.2, 185, 201, 0, 0, 3.0, .5, 1.6, 21)
    shaft(k, s, dark, lit, 19.2, 35.3, 185, 201, 0, 0, 3.0, .5, 1.6, 22)
    # steel eagles leaning out from the corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            for x, y, z in ((14.3, 9.6, 200), (9.6, 17.6, 200), (14.3, 17.6, 184)):
                o = Vector((sx, sy, 0)).normalized()
                p = Vector((sx * x, sy * y, z))
                k.tube(steel, p - o, p + o * 2.6 + Vector((0, 0, .5)), .8, 6, .35)
    # the crown: seven steel sunbursts, one behind another on every side, each with its three-cornered windows
    k.prism(steel2, rect(24, 24), 200.5, 207)
    win = G('crown', (1.0, 0.95, 0.8))
    Z0 = 203.0
    levels = [(12.4, 12.6, 227), (11.0, 11.0, 236), (9.5, 9.5, 244.5), (8.0, 8.0, 252.5), (6.4, 6.5, 260), (4.9, 5.0, 267), (3.4, 3.6, 273.5)]
    for i, (w, L, zt) in enumerate(levels):
        H = zt - Z0
        for r in (0, PI / 2):
            with k.at(0, 0, 0, r):
                n = 14
                k.prism_y(steel, [(w * cos(PI * j / n), Z0 + H * sin(PI * j / n) ** .9) for j in range(n + 1)], -L, L)
                for q in (-1, 1):
                    m = (9, 7, 7, 5, 5, 3, 3)[i]
                    for j in range(m):
                        t = PI * (.5 + (j - (m - 1) / 2) / m * (.78 - .05 * i))
                        c, z = w * .86 * cos(t), Z0 + H * .9 * sin(t) ** .9
                        b = .085 * PI / (1 + .1 * i)
                        a0, a1 = (w * .74 * cos(t - b), Z0 + H * .76 * sin(t - b) ** .9), (w * .74 * cos(t + b), Z0 + H * .76 * sin(t + b) ** .9)
                        if min(a0[1], a1[1]) > (levels[i - 1][2] - 5 if i else 205):
                            k.face(win, [(a0[0], q * (L + .2), a0[1]), (a1[0], q * (L + .2), a1[1]), (c, q * (L + .2), z)], (0, q, 0))
                    # the rim of each sunburst
                    k.rope(steel2, [(w * cos(PI * j / 12), q * L, Z0 + H * sin(PI * j / 12) ** .9) for j in range(1, 12)], .22, 4)
    k.lathe(steel, [(3.6, 266), (2.5, 274), (1.7, 284), (1.0, 297), (.45, 310), (.12, 319)], n=8)
    return k.done()


# ---------------------------------------------------------------- the CN Tower (Toronto, 1976; 553 m)
def cn_tower():
    k = Kit('cntower')
    c, c2, w, gl, dark = M((0.78, 0.75, 0.7)), M((0.66, 0.63, 0.59)), M((0.92, 0.93, 0.94)), M((0.24, 0.3, 0.38)), M((0.36, 0.38, 0.42))
    red = G('ring', (1.0, 0.22, 0.2))
    legs = [math.radians(a) for a in (163, 283.5, 43.5)]             # where its three legs stand on the map
    out = lambda z: 8.0 + 20.2 * (1 - z / 332) ** 2.3
    Z = [-4, 0, 20, 45, 75, 110, 150, 200, 260, 332]
    k.lathe(c2, [(9.0, -4), (8.4, 120), (7.2, 332)], n=6, a0=legs[0] + PI / 6, cap1=False)
    for a in legs:
        with k.at(0, 0, 0, a):
            k.loft(c, [[(2, -(3.7 - z / 332 * 1.2), z), (out(max(z, 0)), -(3.0 - z / 332), z), (out(max(z, 0)), 3.0 - z / 332, z), (2, 3.7 - z / 332 * 1.2, z)] for z in Z])
        with k.at(0, 0, 0, a + PI / 3):                               # the glass lifts run up between the legs
            k.box(gl, (1.2, 2.6, 326), (7.4, 0, 165))
            for i in range(16):
                k.box(red, (.4, .5, 9), (8.0, 0, 14 + i * 20))
    # the main pod: the white radome ring under the decks
    k.lathe(c, [(8.0, 326), (13.5, 333), (15.5, 336)], n=36, cap1=False)
    k.lathe(w, [(15.5, 335), (20.4, 335.6), (22.6, 338), (22.9, 340.5), (22.2, 343.4), (20.2, 345)], n=36, cap0=True, smooth=True)
    k.lathe(gl, [(20.6, 345), (21.4, 348.6)], n=36, cap1=False)
    k.lathe(w, [(21.6, 348.4), (21.6, 349.6), (22.6, 349.8)], n=36, cap1=False, cap0=True)
    k.lathe(gl, [(22.4, 349.8), (23.0, 353.4)], n=36, cap1=False)
    k.lathe(w, [(23.2, 353.2), (23.4, 355.2), (22.6, 356), (18.6, 356.4)], n=36, cap0=True)
    k.lathe(dark, [(18.4, 356), (18.4, 361)], n=36, cap1=False)
    k.lathe(w, [(18.9, 360.6), (18.9, 362.4), (16.0, 363), (16.0, 367), (9, 370.5)], n=36, cap0=True)
    k.lathe(red, [(21.75, 348.7), (21.75, 349.3)], n=36, cap1=False)
    k.lathe(red, [(23.5, 354), (23.5, 354.7)], n=36, cap1=False)
    for i in range(24):
        a = TAU * i / 24
        for r0, r1, z0, z1 in ((20.75, 21.55, 345, 348.5), (22.55, 23.1, 349.8, 353.3)):
            k.bar(w, (r0 * cos(a), r0 * sin(a), z0), (r1 * cos(a), r1 * sin(a), z1), .3, .3)
    # the upper shaft, the SkyPod and the mast
    k.lathe(c, [(7.6, 368), (6.2, 441)], n=6, a0=legs[0] + PI / 6)
    k.lathe(w, [(6.2, 440), (9.6, 443), (11.4, 445)], n=28, cap1=False)
    k.lathe(gl, [(11.3, 445), (11.6, 448.4)], n=28, cap1=False)
    k.lathe(w, [(11.8, 448.2), (11.8, 450), (9.4, 451.4), (8.2, 455), (4.2, 457)], n=28, cap0=True)
    k.lathe(red, [(11.9, 448.7), (11.9, 449.4)], n=28, cap1=False)
    for r0, r1, z0, z1 in ((4.0, 3.6, 456, 486), (3.0, 2.6, 486, 509), (2.0, 1.7, 509, 531), (1.1, .5, 531, 553.3)):
        k.lathe(w, [(r0, z0), (r1, z1)], n=8)
        k.cyl(M((0.75, 0.2, 0.17)), r1 + .25, z1 - 2.4, z1 - .4, n=8, cap0=True)
    k.ball(red, .9, (0, 0, 553.6), 6, 4)
    return k.done()


# ---------------------------------------------------------------- the Duomo of Florence (dome 1436), its bell tower and baptistery
def florence():
    k = Kit('florence')
    w, w2, gr, pk = M((0.93, 0.91, 0.86)), M((0.8, 0.77, 0.71)), M((0.27, 0.4, 0.35)), M((0.8, 0.58, 0.52))
    tile, tile2, dark = M((0.6, 0.37, 0.28)), M((0.5, 0.3, 0.23)), M((0.2, 0.2, 0.21))
    win, gold = G('window', (1.0, 0.78, 0.46)), M((0.95, 0.75, 0.3))
    # the origin is the middle of the dome; +y runs down the nave to the west front, 108 m off
    O8 = lambda r, x=0, y=0: ell(r, r, 8, PI / 8, TAU + PI / 8, x, y)     # an octagon with its flats to the four sides

    def marble(P, L, z0, z1, n, eye=0.0, d=0.0):
        """A marble wall: white, framed in green, a row of green-edged panels, maybe a round window in each bay."""
        for z in (z0 + .4, (z0 + z1) / 2, z1 - .6):
            k.bar(gr, P(0, z, d), P(L, z, d), .24, .5)
        for i in range(n):
            u = (i + .5) * L / n
            for za, zb in ((z0 + 1.2, (z0 + z1) / 2 - .7), ((z0 + z1) / 2 + .7, z1 - 1.4)):
                if zb - za > 1.5 and not (eye and za > (z0 + z1) / 2):
                    k.pane(gr, P, u, za, L / n * .74, zb - za, d=d - .1)
                    k.pane(w, P, u, za + .4, L / n * .74 - .8, zb - za - .8, d=d - .2)
                    k.pane(pk, P, u, za + 1.0, L / n * .3, zb - za - 2.0, d=d - .3)

    def eight(r, x=0, y=0, only=range(8)):
        """The walls of an octagon seen from outside."""
        p = O8(r, x, y)
        for i in only:
            a, b = p[i % 8], p[(i + 1) % 8]
            yield wall(a[0], a[1], math.atan2(b[1] - a[1], b[0] - a[0])), hypot(b[0] - a[0], b[1] - a[1])

    # aisles, nave, and their tiled roofs
    y0, y1 = 20.0, 107.5
    L, cy = y1 - y0, (y0 + y1) / 2
    k.prism(w, rect(44.6, L, 0, cy), -3, 24)
    k.prism(tile, rect(45.6, L, 0, cy), 24, 29.5, rect(21, L, 0, cy))
    k.prism(w, rect(21.5, L, 0, cy), 24, 39.5)
    k.gable(tile, 23, L, 39.5, 5.5, 0, cy, 0, w)
    for sg in (-1, 1):
        P = wall(sg * 22.3, y0 if sg > 0 else y1, PI / 2 if sg > 0 else -PI / 2)
        marble(P, L, -.5, 23.5, 16)
        k.bar(w2, P(0, 23.6, 0), P(L, 23.6, 0), 1.4, .9)
        for i in range(4):
            u = (i + .5) * L / 4
            k.pane(w2, P, u, 8, 3.6, 9, 2.6, -.35)
            k.pane(win if i % 2 else dark, P, u, 8.4, 2.2, 8.4, 2.0, -.45)
            k.bar(w, P(i * L / 4, -3, -.2), P(i * L / 4, 24, -.2), 1.6, 1.2)
        P = wall(sg * 10.75, y0 if sg > 0 else y1, PI / 2 if sg > 0 else -PI / 2)
        for i in range(4):
            u = (i + .5) * L / 4
            c = P(u, 34.6, -.1)
            for r, m, d in ((2.5, gr, -.1), (2.1, w, -.18), (1.6, dark, -.26)):
                k.face(m, [P(u + r * cos(TAU * j / 14), 34.6 + r * sin(TAU * j / 14), d) for j in range(14)], (sg, 0, 0))
            k.bar(gr, P(i * L / 4, 30, 0), P(i * L / 4, 39.4, 0), .8, .4)
        k.bar(w2, P(0, 39.2, 0), P(L, 39.2, 0), 1.2, .8)
    # the west front: marble in three colours, three doors under pointed gables, rose windows
    P = wall(22.6, 108.0, PI)
    k.prism(w, rect(45.2, 2.6, 0, 107.2), -3, 28.5)
    k.prism(w, rect(23, 2.6, 0, 107.2), 28.5, 41)
    k.prism_y(w, [(-11.9, 41), (11.9, 41), (0, 46.6)], 105.9, 108.5)
    P = wall(22.6, 108.5, PI)
    marble(P, 45.2, 13.5, 28.0, 14)
    for u, a, h in ((7.0, 2.4, 6.4), (22.6, 3.1, 7.6), (38.2, 2.4, 6.4)):
        k.box(w2, (a * 2 + 2.6, 1.5, h + 4), (P(u, 0).x, P(u, 0).y, (h + 4) / 2 - .5))
        P1 = lambda uu, z, d=0.0, P=P: P(uu, z, d - .78)
        k.pane(gr, P1, u, 0, a * 2 + 1.2, h, a * 1.2, -.05)
        k.pane(w, P1, u, 0, a * 2 + .5, h, a, -.12)
        k.pane(M((0.4, 0.28, 0.2)), P1, u, 0, a * 2 - .6, h - .4, a * .7, -.2)
        k.prism_y(w2, [(-(u - 22.6) - a - 1.6, h + 3.2), (-(u - 22.6) + a + 1.6, h + 3.2), (-(u - 22.6), h + 9.4)], 108.5, 109.9)
        k.pane(gold, P1, u, h + 3.8, a * .9, .3, a * 1.5, -.68)
    for u in (.9, 14.4, 30.8, 44.3):                                      # the four piers with their pinnacles
        c = P(u, 0, -.2)
        for z in range(0, 40 if 10 < u < 35 else 27, 3):
            k.box(w if z // 3 % 2 else pk, (1.9, 2.0, 2.9), (c.x, c.y, z + 1.4))
        zt = 40 if 10 < u < 35 else 28
        k.cyl(w, 1.1, zt, zt + 5, c.x, c.y, 8, .1)
    for u, z, r in ((22.6, 33.8, 4.4), (7.4, 22.2, 2.6), (37.8, 22.2, 2.6)):
        rose(k, lambda uu, zz, d=0.0: P(uu, zz, d - .25), u, z, r, w2)
    k.bar(w2, P(0, 28.4, 0), P(45.2, 28.4, 0), 1.3, 1.1)
    k.bar(w2, P(11, 40.8, 0), P(34.2, 40.8, 0), 1.3, 1.1)
    for i in range(13):                                                   # the row of saints over the doors
        k.pane(gr, P, 13 + i * 1.6, 25.2, 1.1, 2.0, .8, -.4)
        k.box(w2, (.5, .4, 1.8), P(13 + i * 1.6, 26.1, -.6))
    # the crossing: an octagon, its three tribunes with half domes, and the little exedrae between
    k.prism(w, O8(28.6), -3, 41)
    for x, y in ((31.2, 0), (-31.2, 0), (0, -31.2)):
        k.prism(w, O8(19.0, x, y), -3, 24)
        k.prism(tile, O8(19.6, x, y), 24, 28, O8(11.6, x, y))
        k.prism(w, O8(11.2, x, y), 27, 35)
        k.prism(w2, O8(11.9, x, y), 34.4, 35.4, cap0=True)
        ring = [(11.6 * cos(t), 35.4 + 9.5 * sin(t)) for t in (PI / 2 * i / 5 for i in range(6))]
        k.lathe(tile, ring, x, y, 8, False, PI / 8)
        for P, LL in eight(19.0, x, y):
            m = P(LL / 2, 0)
            if hypot(m.x, m.y) < 29 or (abs(m.x) < 22 and m.y > 0):
                continue
            marble(P, LL, -.5, 23.5, 3)
            k.pane(w2, P, LL / 2, 8, 3.2, 8, 2.4, -.35)
            k.pane(win, P, LL / 2, 8.4, 1.9, 7.4, 1.9, -.45)
            k.bar(w2, P(0, 23.6, 0), P(LL, 23.6, 0), 1.3, .9)
        for P, LL in eight(11.2, x, y):
            m = P(LL / 2, 0)
            if hypot(m.x, m.y) > 27.5:
                k.pane(gr, P, LL / 2, 29, LL * .7, 4.4, d=-.1)
                k.pane(w, P, LL / 2, 29.4, LL * .6, 3.6, d=-.2)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        x, y = sx * 21.8, sy * 21.8
        k.cyl(w, 7.2, -3, 33, x, y, 14)
        k.cyl(w2, 7.7, 32.4, 33.4, x, y, 14, cap0=True)
        k.cyl(tile, 7.4, 33.4, 38.5, x, y, 14, .3)
        for i in range(5):
            a = math.atan2(sy, sx) + (i - 2) * .5
            P = lambda u, z, d=0.0, a=a: Vector((x + (7.05 - d) * cos(a) - u * sin(a), y + (7.05 - d) * sin(a) + u * cos(a), z))
            k.pane(gr, P, 0, 25.5, 2.0, 4.4, 1, -.1, True)
            k.pane(dark, P, 0, 25.9, 1.3, 3.8, .7, -.2, True)
    # the drum with its eight great eyes, then Brunelleschi's dome: eight tiled sails between white ribs
    k.prism(w, O8(28.4), 41, 54)
    for P, LL in eight(28.4):
        marble(P, LL, 41.5, 53.5, 6, 1)
        for r, m, d in ((4.0, gr, -.3), (3.5, w, -.4), (2.7, dark, -.5)):
            k.face(m, [P(LL / 2 + r * cos(TAU * j / 18), 48.4 + r * sin(TAU * j / 18), d) for j in range(18)], P(0, 0, -1) - P(0, 0))
        k.bar(w2, P(-.4, 54, 0), P(LL + .4, 54, 0), 1.8, 1.1)
    # (the one side that got its marble gallery)
    P, LL = list(eight(28.4))[6]
    k.bar(w, P(.5, 56, .3), P(LL - .5, 56, .3), 1.2, 2.6)
    cap = [(28.0 * (cos(t) ** .92), 54.5 + 37.0 * sin(t) / sin(1.36)) for t in (1.36 * i / 12 for i in range(13))]
    k.lathe(tile, cap, 0, 0, 8, False, PI / 8)
    for (r0, z0), (r1, z1) in zip(cap[::2], cap[2::2]):                      # courses in the tiling
        k.lathe(tile2, [(r1 + .12, z1 - .25), (r1 + .12, z1 + .1)], 0, 0, 8, False, PI / 8, cap1=False)
    for i in range(8):
        a = PI / 8 + i * PI / 4
        for (r0, z0), (r1, z1) in zip(cap, cap[1:]):
            k.bar(w, (r0 * cos(a), r0 * sin(a), z0), (r1 * cos(a), r1 * sin(a), z1), 1.5, 1.3)
        with k.at(0, 0, 0, a + PI / 8):                                    # the small round-headed openings up each sail
            for q in (2, 4, 6):
                r, z = cap[q]
                k.box(w2, (.7, 1.1, 1.1), (r * cos(PI / 8) + .1, 0, z + .6))
                k.box(dark, (.2, .7, .7), (r * cos(PI / 8) + .42, 0, z + .6))
    k.prism(w, O8(6.6), 90.5, 93)
    k.prism(w, O8(3.4), 93, 104)
    for i in range(8):                                                    # the lantern, its buttresses, cone, ball and cross
        a = PI / 8 + i * PI / 4
        k.bar(w, (5.6 * cos(a), 5.6 * sin(a), 93), (5.6 * cos(a), 5.6 * sin(a), 99), .8, .8)
        k.bar(w, (5.7 * cos(a), 5.7 * sin(a), 99), (3.4 * cos(a), 3.4 * sin(a), 102.4), .8, .9)
        with k.at(0, 0, 0, i * PI / 4):
            k.box(win, (.2, 1.2, 7.4), (3.2, 0, 98))
    k.prism(w2, O8(4.6), 103.4, 104.4, cap0=True)
    k.lathe(w, [(3.9, 104.4), (.5, 111)], 0, 0, 8, False, PI / 8)
    k.ball(gold, 1.15, (0, 0, 112), 12, 8)
    k.bar(gold, (0, 0, 113), (0, 0, 116.2), .25, .25)
    k.bar(gold, (-.9, 0, 115.2), (.9, 0, 115.2), .25, .25)
    # Giotto's bell tower, 85 m: corner buttresses, two blind storeys, two of paired windows, one of great triple ones
    with k.at(-32.3, 100.4, 0):
        k.prism(w, rect(13, 13), -3, 81)
        for sx in (-1, 1):
            for sy in (-1, 1):
                k.prism(w, ell(1.75, 1.75, 8, PI / 8, TAU + PI / 8, sx * 6.2, sy * 6.2), -3, 81)
                for z in range(3, 80, 6):
                    k.prism(gr, ell(1.82, 1.82, 8, PI / 8, TAU + PI / 8, sx * 6.2, sy * 6.2), z, z + .35)
                    k.prism(pk, ell(1.8, 1.8, 8, PI / 8, TAU + PI / 8, sx * 6.2, sy * 6.2), z + 1.6, z + 3.4)
        for z in (12, 24, 39.5, 55):
            k.prism(w2, rect(14.6, 14.6), z - .5, z + .5, cap0=True)
        for P, LL in sides(13, 13):
            c = LL / 2
            for z in (1.2, 6.4, 13.4, 18.6):
                for i in range(4):
                    k.pane(pk, P, c + (i - 1.5) * 2.2, z, 1.7, 3.9, d=-.1)
                    k.pane(gr, P, c + (i - 1.5) * 2.2, z + 1.0, .8, 1.7, d=-.2)
            for z, h in ((26, 7), (41.4, 7.4)):
                for u in (c - 2.4, c + 2.4):
                    k.pane(gr, P, u, z - .6, 3.7, h + .6, 3.4, -.12)
                    k.pane(w, P, u, z - .2, 3.2, h, 3.0, -.22)
                    for q in (-.68, .68):
                        k.pane(dark, P, u + q, z, 1.1, h - .6, 1.3, -.32)
            k.pane(gr, P, c, 57.0, 8.2, 13.8, 5.0, -.12)
            k.pane(w, P, c, 57.4, 7.6, 13.4, 4.6, -.22)
            for q in (-2.3, 0, 2.3):
                k.pane(dark, P, c + q, 58.4, 1.8, 11.4, 1.8, -.32)
        k.prism(w2, rect(14.4, 14.4), 79, 81.6, rect(17.6, 17.6), cap0=True)
        k.prism(w, rect(17.6, 17.6), 81.6, 84.7)
        k.prism(tile, rect(13, 13), 84.7, 86.4, rect(2, 2))
        for P, LL in sides(17.6, 17.6):
            for i in range(9):
                k.pane(gr, P, (i + .5) * LL / 9, 82.2, 1.2, 1.9, d=-.08)
                k.pane(dark, P, (i + .5) * LL / 9, 79.4, .9, 1.4, .6, .55)
    # the baptistery: green and white, its white pyramid of a roof, the gilded doors towards the cathedral
    with k.at(-.4, 152.8, 0):
        k.prism(w, O8(18.2), -3, 21.5)
        for P, LL in eight(18.2):
            for z in (.6, 8.6, 16.4, 20.6):
                k.bar(gr, P(0, z, 0), P(LL, z, 0), .3, .6)
            for i in range(3):
                u = (i + .5) * LL / 3
                k.pane(gr, P, u, 1.4, 3.7, 6.2, d=-.1)
                k.pane(w, P, u, 1.9, 2.9, 5.2, d=-.2)
                k.pane(gr, P, u, 9.4, 3.8, 3.6, 1.8, -.1, True)
                k.pane(w, P, u, 9.6, 3.0, 3.3, 1.4, -.2, True)
                k.pane(dark, P, u, 10.2, 1.0, 2.0, .5, -.3, True)
                k.pane(gr, P, u, 17.3, 3.0, 2.6, d=-.1)
                k.pane(w, P, u, 17.7, 2.2, 1.8, d=-.2)
            for u in (0, LL):
                k.bar(gr, P(u, -.5, 0), P(u, 21, 0), 1.1, .7)
        k.prism(w2, O8(19.0), 21.2, 22.2, cap0=True)
        k.lathe(w2, [(18.4, 22.2), (2.4, 32)], 0, 0, 8, False, PI / 8)
        for i in range(8):
            a = PI / 8 + i * PI / 4
            k.bar(w, (18.4 * cos(a), 18.4 * sin(a), 22.3), (2.4 * cos(a), 2.4 * sin(a), 32.1), .6, .4)
        k.prism(w, O8(1.7), 31.6, 36)
        k.lathe(w2, [(2.2, 36), (.1, 39)], 0, 0, 8, False, PI / 8)
        k.box(w, (13, 5, 15), (0, 19, 4.5))                                 # the square chancel on the west side
        for a in (0, PI, -PI / 2):                                         # its three pairs of doors
            with k.at(0, 0, 0, a):
                k.box(w2, (.8, 5.4, 7.2), (16.9, 0, 3.0))
                k.box(gold, (.3, 3.4, 5.4), (17.3, 0, 2.7))
                k.box(w2, (.36, .16, 5.4), (17.32, 0, 2.7))
    return k.done()


# ---------------------------------------------------------------- Wembley Stadium (London, 2007; the arch 134 m high)
def wembley():
    k = Kit('wembley')
    st, st2, gl, conc = M((0.86, 0.88, 0.9)), M((0.66, 0.69, 0.73)), M((0.34, 0.42, 0.5)), M((0.7, 0.69, 0.67))
    red, red2, turf, turf2, white = M((0.76, 0.14, 0.15)), M((0.6, 0.1, 0.12)), M((0.27, 0.52, 0.2)), M((0.32, 0.6, 0.24)), M((0.95, 0.96, 0.97))
    lit = G('window', (1.0, 0.88, 0.66))
    CY, N = 8.0, 56
    R = lambda rx, ry, z, p=2.0: [(rx * math.copysign(abs(cos(TAU * i / N)) ** (2 / p), cos(TAU * i / N)), CY + ry * math.copysign(abs(sin(TAU * i / N)) ** (2 / p), sin(TAU * i / N)), z) for i in range(N)]
    # the wall: a concourse, glass between fins, then the pale cladding leaning out to the roof's edge
    k.loft(conc, [R(141, 137, -6), R(141, 137, 6)], False, False)
    k.loft(gl, [R(140, 136, 6), R(141, 137, 22)], False, False)
    k.loft(st, [R(142, 138, 22), R(146, 141.5, 30), R(145.5, 141, 44), R(141, 137, 48)], False, False)
    for z, rx, ry in ((6, 142.4, 138.4), (14, 141.8, 137.8), (22, 143, 139)):
        k.loft(st2, [R(rx, ry, z - .5), R(rx, ry, z + .7), R(rx - 3, ry - 3, z + .7)], False, False)
    for i in range(N):
        a = TAU * i / N
        k.bar(st, (142 * cos(a), CY + 138 * sin(a), 6), (143 * cos(a), CY + 139 * sin(a), 22), .9, 1.4)
        if i % 2:
            b = TAU * (i + .5) / N
            t = Vector((-141 * sin(b), 137 * cos(b), 0)).normalized()
            P = lambda u, z, d=0.0: Vector(((141.2 - d) * cos(b), CY + (137.2 - d) * sin(b), z)) + t * u
            k.pane(lit, P, 0, 8.0, 7, 3.6, d=-.3)
            k.pane(lit, P, 0, 15.6, 7, 3.6, d=-.3)
    # the roof: a ring of white panels, higher over the long stands, open over the pitch
    inner = lambda z, g=0: R(70 + g, 47 + g, z, 5)
    k.loft(white, [R(141, 137, 48), R(118, 108, 53), inner(52)], False, False)
    k.loft(st2, [inner(49.6), inner(52.2)][::-1], False, False)
    k.loft(st2, [inner(49.6), R(139, 135, 45)], False, False)
    for i in range(0, N, 2):                                                    # its trusses, seen as ribs
        a, b, c = R(141, 137, 48.3)[i], R(118, 108, 53.3)[i], inner(52.3)[i]
        k.bar(st2, a, b, .8, .8)
        k.bar(st2, b, c, .8, .8)
    # three tiers of red seats down to the pitch
    tiers = [(R(137, 133, 44), R(116, 106, 28)), (R(118, 108, 24), R(104, 90, 17)), (R(106, 92, 14), R(63, 43, 1.6, 6))]
    for q, (a, b) in enumerate(tiers):
        m = 7 if q != 1 else 3
        for j in range(m):
            p = [tuple(u + (v - u) * j / m for u, v in zip(s_, t_)) for s_, t_ in zip(a, b)]
            r = [tuple(u + (v - u) * (j + 1) / m for u, v in zip(s_, t_)) for s_, t_ in zip(a, b)]
            for i in range(N):
                i1 = (i + 1) % N
                k.face(red if (j + i // 4) % 2 else red2, [p[i], p[i1], r[i1], r[i]], (0, 0, 1))
        if q < 2:
            nx = tiers[q + 1][0]
            for i in range(N):
                i1 = (i + 1) % N
                k.face(lit if q == 0 and i % 3 else conc, [b[i], b[i1], nx[i1], nx[i]], (-b[i][0], CY - b[i][1], 0))
    k.prism(conc, [(x, y) for x, y, z in R(63, 43, 0, 6)], .4, .6)
    for i in range(12):
        k.box(turf if i % 2 else turf2, (105 / 12, 68, .3), (-52.5 + 105 / 12 * (i + .5), CY, .75))
    line = M((0.98, 0.98, 0.98))
    for x in (-52.3, 0, 52.3):
        k.box(line, (.4, 68, .06), (x, CY, .95))
    for y in (-33.8, 33.8):
        k.box(line, (105, .4, .06), (0, CY + y, .95))
    for sx in (-1, 1):
        k.box(line, (.4, 40.3, .06), (sx * 36, CY, .95))
        for sy in (-1, 1):
            k.box(line, (16.5, .4, .06), (sx * 44.2, CY + sy * 20.1, .95))
        k.box(white, (.2, 7.4, .2), (sx * 52.6, CY, 3.3))
        for sy in (-1, 1):
            k.box(white, (.2, .2, 2.6), (sx * 52.6, CY + sy * 3.7, 2.1))
    k.rope(line, [(9.15 * cos(TAU * i / 24), CY + 9.15 * sin(TAU * i / 24), .95) for i in range(25)], .16, 4)
    # the arch: a lattice tube 315 m across, leaning north, its cables holding the north roof
    A = lambda t: Vector((-158 * cos(t), 47 + 52 * sin(t) ** .95, 2 + 131.5 * sin(t) ** .95))
    M_ = 32
    T = [PI * i / M_ for i in range(M_ + 1)]
    lean = Vector((0, 52, 131.5)).normalized()
    ring = []
    for t in T:
        d = (A(min(t + .02, PI)) - A(max(t - .02, 0))).normalized()
        n1 = d.cross(Vector((0, -lean.z, lean.y))).normalized()
        n2 = d.cross(n1).normalized()
        r = 3.6 * min(1, .25 + 1.6 * sin(t))
        ring.append([A(t) + (n1 * cos(TAU * j / 4) + n2 * sin(TAU * j / 4)) * r for j in range(4)])
    glow = G('arch_lamp', (0.95, 0.97, 1.0))
    for i, (a, b) in enumerate(zip(ring, ring[1:])):
        k.tube(st, A(T[i]), A(T[i + 1]), 1.5, 6, caps=False)                   # (a core, or from afar the lattice breaks up)
        for j in range(4):
            k.tube(white, a[j], b[j], .5, 4, caps=False)
            k.tube(white, a[j], b[(j + 1) % 4], .34, 3, caps=False)
            k.tube(white, a[j], a[(j + 1) % 4], .36, 3, caps=False)
        if 1 < i < M_ - 2 and i % 2:
            k.box(glow, (.9, .9, .9), A(T[i]) + Vector((0, 0, 1.9)))
    for sx in (-1, 1):
        k.box(conc, (12, 12, 10), (sx * 158, 47, -1))
    for i in range(5, M_ - 4, 2):
        p = A(T[i])
        for q in (-1, 1):
            k.tube(st2, p, (p.x * .72 + q * 7, 58 + 12 * (1 - abs(p.x) / 158), 52.6), .38, 3, caps=False)
    return k.done()


# ---------------------------------------------------------------- Brooklyn Bridge (New York, 1883; towers 84 m, main span 486 m)
def brooklyn():
    k, near, far = Kit('brooklyn'), Kit('brooklyn_near'), Kit('brooklyn_far')
    s, s2, s3 = M((0.72, 0.63, 0.52)), M((0.6, 0.52, 0.43)), M((0.8, 0.72, 0.6))
    tan, tan2, wire, pale = M((0.66, 0.57, 0.46)), M((0.5, 0.43, 0.35)), M((0.5, 0.48, 0.45)), M((0.62, 0.6, 0.57))
    wood, wood2 = M((0.5, 0.44, 0.37)), M((0.47, 0.41, 0.34))
    T, E_ = 243.5, 526.0                                    # the towers and the anchorages, from mid-span; z = 0 is the river
    dz = lambda y: 41 - 5 * (y / T) ** 2 if abs(y) < T else 36 - (abs(y) - T) * .032
    wz = lambda y: dz(y) + 4.6 * min(1, max(0, (E_ - abs(y)) / 90)) + .12      # the wooden walkway over the traffic
    cab = lambda y: 43.2 + 39 * (y / T) ** 2 if abs(y) <= T else 82.2 - (abs(y) - T) / (E_ - T) * 54 - 10 * sin(PI * (abs(y) - T) / (E_ - T))
    for sg in (-1, 1):
        with k.at(0, sg * T):
            k.prism(s2, rect(45, 19), -22, 3, rect(43.6, 17.4))
            k.prism(s, rect(43, 16.6), 3, 34.6, rect(42.6, 16.2))
            for z in (12, 23):
                k.prism(s2, rect(43.4, 17), z, z + .8, cap0=True)
            # above the road: a middle pier and two outer ones, with buttresses stepping in as they climb
            for x, w in ((0, 6.2), (-17, 8.9), (17, 8.9)):
                bx = x if not x else x - math.copysign(1.3, x)
                k.prism(s, rect(w, 7.6, x), 34, 77)
                k.prism(s, rect(6.2, 16.2, bx), 34, 52, rect(6.0, 15.4, bx))
                k.prism(s2, rect(6.5, 15.8, bx), 52, 53, rect(5.6, 13.8, bx))
                k.prism(s, rect(5.6, 13.8, bx), 53, 70, rect(5.4, 13, bx))
                k.prism(s2, rect(5.8, 13.4, bx), 70, 71, rect(5.0, 9, bx))
            # the pair of pointed arches the road runs through, their voussoirs and the wall over them
            for ang, y in ((0, -3.8), (PI, 3.8)):
                P = wall(-21.4 if not ang else 21.4, y, ang)
                for c in (13.6, 29.2):
                    k.arch(s, P, c - 4.7, 9.4, 34, 77, 4.68, 59.5, 7.6 if not ang else 0, rise=12, pointed=True, n=12)
                    A = [(c + 4.9 * t, 59.5 + 12.4 * (1 - abs(t) ** 1.7)) for t in (-1 + i / 6 for i in range(13))]
                    for p, q in zip(A, A[1:]):
                        k.bar(s3, P(*p, -.1), P(*q, -.1), .5, .9)
            k.prism(s2, rect(44.4, 9.6), 74.6, 75.6, cap0=True)
            k.prism(s, rect(43, 8.4), 75.6, 79)
            k.prism(s3, rect(45, 11), 79, 80.4, cap0=True)
            k.prism(s, rect(43, 9), 80.4, 83.4)
            k.prism(s2, rect(44, 10), 83.4, 84.3, cap0=True)
            for x in (-14, -2.7, 2.7, 14):                    # the saddles
                k.box(s3, (1.8, 9.8, 1.6), (x, 0, 82.2))
        # the anchorage: a great block of masonry with blind arches, the road going over it
        y0, y1 = sg * E_, sg * (E_ + (88 if sg > 0 else 65))
        zt, L = dz(E_ + 74) - 1.4, abs(y1 - y0)
        k.prism(s, rect(33, L, 0, (y0 + y1) / 2), -14, zt, rect(32, L - 1, 0, (y0 + y1) / 2))
        k.prism(s2, rect(33.6, L + .6, 0, (y0 + y1) / 2), zt - 1.6, zt - .5, cap0=True)
        k.bar(tan2, (0, y0, dz(y0) - 1.2), (0, y1, dz(y1) - 1.2), 30, 1.3)
        for x in (-14.6, 14.6):
            k.bar(s2, (x, y0, dz(y0) + .3), (x, y1, dz(y1) + .3), .9, 2.4)
        for x in (-1, 1):
            for i in range(5):
                P = wall(x * 16.5, (y0 + y1) / 2, PI / 2 * x)
                k.pane(s2, P, (i - 2) * L * .19, 0, 8.4, zt - 9.5, 4.2, -.12, True)
                k.pane(M((0.28, 0.25, 0.23)), P, (i - 2) * L * .19, 0, 7.0, zt - 9.8, 3.5, -.2, True)
    # the deck: the slab the road lies on, a truss along either edge, the walkway in the middle
    n = 88
    Y = [-E_ + 2 * E_ * i / n for i in range(n + 1)]
    for i, (a, b) in enumerate(zip(Y, Y[1:])):
        za, zb = dz(a), dz(b)
        k.bar(tan2, (0, a, za - 1.0), (0, b, zb - 1.0), 28, .9)
        for x in (-14.2, 14.2):
            tb = lambda p, q, r: k.tube(tan, p, q, r, 4, caps=False)
            tb((x, a, za + 4.4), (x, b, zb + 4.4), .42)
            tb((x, a, za - .4), (x, a, za + 4.4), .3)
            tb((x, a, za + (4.4 if i % 2 else 0)), (x, b, zb + (0 if i % 2 else 4.4)), .28)
            k.bar(tan, (x, a, za - .7), (x, b, zb - .7), .5, 2.0)
        k.bar(tan2, (-13.8, a, za - 2.0), (13.8, a, za - 2.0), .6, 1.4)
        wa, wb = wz(a), wz(b)
        if min(abs(abs(a) - T), abs(abs(b) - T)) > 10:
            k.bar(wood if i % 2 else wood2, (0, a, wa - .12), (0, b, wb - .12), 5.2, .24)
            for x in (-2.7, 2.7):
                k.tube(tan, (x, a, wa + 1.15), (x, b, wb + 1.15), .09, 4, caps=False)
                k.bar(tan, (x, a, wa - .45), (x, b, wb - .45), .24, .5)
                near.tube(tan, (x, a, wa + .6), (x, b, wb + .6), .05, 3, caps=False)
        for x in (-2.7, 2.7):
            k.tube(tan, (x, a, za - .5), (x, a, wa + 1.15), .14, 4, caps=False)
    # it parts in two to go round the middle pier of each tower, between the ends of the deck's own pieces, and rises and
    # falls with the rest of it. (landmarksWest.js brooklynWalk: what you walk on, and the rails)
    ya, yb = Y[63], Y[66]
    for sg in (-1, 1):
        R = [ya + (yb - ya) * i / 6 for i in range(7)]
        for p, q in zip(R, R[1:]):
            for x in (-1, 1):
                k.bar(wood, (x * 4.85, sg * p, wz(p) - .12), (x * 4.85, sg * q, wz(q) - .12), 3.3, .24)
                k.bar(tan, (x * 6.5, sg * p, wz(p) - .45), (x * 6.5, sg * q, wz(q) - .45), .24, .5)
                k.tube(tan, (x * 6.5, sg * p, wz(p) + 1.15), (x * 6.5, sg * q, wz(q) + 1.15), .09, 4, caps=False)
                near.tube(tan, (x * 6.5, sg * p, wz(p) + .6), (x * 6.5, sg * q, wz(q) + .6), .05, 3, caps=False)
                k.tube(tan, (x * 6.5, sg * p, wz(p) - .5), (x * 6.5, sg * p, wz(p) + 1.15), .1, 4, caps=False)
        for p, q in ((ya, T - 7.6), (T + 7.6, yb)):
            k.bar(wood2, (0, sg * p, wz(p) - .13), (0, sg * q, wz(q) - .13), 6.6, .24)
        for y in (ya, yb):
            for x in (-1, 1):
                k.tube(tan, (x * 2.7, sg * y, wz(y) + 1.15), (x * 6.5, sg * y, wz(y) + 1.15), .09, 4, caps=False)
                near.tube(tan, (x * 2.7, sg * y, wz(y) + .6), (x * 6.5, sg * y, wz(y) + .6), .05, 3, caps=False)
                k.tube(tan, (x * 6.5, sg * y, wz(y) - .5), (x * 6.5, sg * y, wz(y) + 1.15), .1, 4, caps=False)
    # four main cables, the hangers, and the stays fanning out from the tower tops that make its spider's web
    ys = [-E_ + (E_ - T) * i / 12 for i in range(12)] + [-T + 2 * T * i / 32 for i in range(33)] + [T + (E_ - T) * (i + 1) / 12 for i in range(12)]
    for x in (-14, -2.7, 2.7, 14):
        near.rope(wire, [(x, y, cab(y)) for y in ys], .34, 6)
        far.rope(pale, [(x, y, cab(y)) for y in ys], .75, 4)
        thin = lambda p, q, r=.06: near.tube(wire, p, q, r, 3, caps=False, smooth=True)
        for i in range(-69, 70):
            y = i * 7.6
            if cab(y) > dz(y) + 1.5 and abs(abs(y) - T) > 5:
                thin((x, y, dz(y)), (x, y, cab(y)))
                if i % 5 == 0 and abs(x) > 5:
                    far.bar(pale, (x, y, dz(y)), (x, y, cab(y)), .9, .2)
        for sg in (-1, 1):
            for e in (-1, 1):
                for i in range(1, 13):
                    y = sg * T + e * i * 10.0
                    if i * 10 < 118 and dz(y) + .5 < 81:
                        thin((x, sg * T + e * 4, 81.4), (x, y, dz(y)), .07)
                        if i % 3 == 0 and abs(x) > 5:
                            far.bar(pale, (x, sg * T + e * 4, 81.4), (x, y, dz(y)), .25, .8)
    lamp = G('lamp', (1.0, 0.86, 0.6))
    for i in range(-16, 17):
        for x in (-1, 1):
            y = i * 31.0 + 6
            k.box(lamp, (.5, .5, .6), (x * 2.7, y, wz(y) + 3.2))
            k.tube(tan2, (x * 2.7, y, wz(y)), (x * 2.7, y, wz(y) + 3.0), .1, 4, caps=False)
    near.done()
    far.done()
    return k.done()


# ---------------------------------------------------------------- the Manhattan Bridge (New York, 1909; towers 102 m, span 447 m)
def manhattan():
    """Slender blue steel towers, two cables down either side, and a deep double-decked truss: roads above, the subway
    a deck lower. The map draws the roads and the tracks themselves (their heights: landmarksWest.js manhattanRoad)."""
    k, near, far = Kit('manhattan'), Kit('manhattan_near'), Kit('manhattan_far')
    b, b2, b3 = M((0.39, 0.5, 0.6)), M((0.3, 0.39, 0.48)), M((0.49, 0.6, 0.69))
    s, s2, s3 = M((0.66, 0.62, 0.56)), M((0.54, 0.51, 0.46)), M((0.74, 0.7, 0.64))
    wire, pale, dark = M((0.34, 0.44, 0.54)), M((0.52, 0.62, 0.72)), M((0.3, 0.29, 0.28))
    T, E_, X = 223.2, 445.0, 20.6                            # the towers and the anchorages from mid-span; the legs' distance from the middle
    dz = lambda y: 43.5 - 3.2 * (y / T) ** 2 if abs(y) < T else 40.3 - (abs(y) - T) * .035
    cab = lambda y: 46.5 + 50.5 * (y / T) ** 2 if abs(y) <= T else 97 - (abs(y) - T) / (E_ - T) * 62 - 9 * sin(PI * (abs(y) - T) / (E_ - T))
    for sg in (-1, 1):
        with k.at(0, sg * T):
            zr = dz(T)
            k.prism(s2, rect(52, 21), -22, 3, rect(51, 20))
            k.prism(s, rect(50, 19), 3, 8.4, rect(49.4, 18.4))
            k.prism(s3, rect(51, 20), 8.4, 9.2, cap0=True)
            for sx in (-1, 1):
                # each leg: a box of plates narrowing as it climbs, ribbed at its corners, on a stepped foot
                tiers = [(9.2, 30, 4.2, 8.6), (30, 56, 3.9, 7.8), (56, 80, 3.6, 7.0), (80, 94, 3.4, 6.2)]
                k.box(b2, (5.4, 10.4, 1.6), (sx * X, 0, 10))
                for z0, z1, w, d in tiers:
                    k.box(b, (w, d, z1 - z0), (sx * X, 0, (z0 + z1) / 2))
                    for q in (-1, 1):
                        k.box(b3, (w + .3, .7, z1 - z0), (sx * X, q * (d / 2 - .3), (z0 + z1) / 2))
                    k.box(b2, (w * .45, d + .16, z1 - z0 - 3), (sx * X, 0, (z0 + z1) / 2))
                    k.box(b3, (w + .7, d + .7, .8), (sx * X, 0, z1))
                # the saddle's hood and the ball on its crown
                k.box(b2, (5.2, 9.4, 1.6), (sx * X, 0, 95))
                k.box(b, (4.2, 8.0, 2.6), (sx * X, 0, 97), 0, (3.4, 6.2))
                k.lathe(b3, [(1.5, 98.3), (1.1, 98.9), (.6, 99.4)], sx * X, 0, 10)
                k.ball(b3, 1.35, (sx * X, 0, 100.6), 12, 8)
                # curved brackets from the legs to the beam over the road
                for i in range(5):
                    t0, t1 = PI / 2 * i / 5, PI / 2 * (i + 1) / 5
                    f = lambda t: (sx * (X - 1.8 - 7 * (1 - cos(t))), 0, zr + 9 + 7.6 * sin(t))
                    k.bar(b, f(t0), f(t1), 1.6, 3.0)
            # the beam over the road, the lattice above it, and the arched head between the two crowns
            k.box(b, (2 * X, 4.6, 4.4), (0, 0, zr + 18.6))
            k.box(b3, (2 * X, 5.2, .6), (0, 0, zr + 21))
            k.box(b3, (2 * X, 5.2, .6), (0, 0, zr + 16.4))
            for i in range(-5, 6):
                k.box(b2, (.6, 5.0, 3.6), (i * 3.3, 0, zr + 18.6))
            zb, zt = zr + 21.3, 86.0
            for y in (-1.7, 1.7):
                for sx in (-1, 1):
                    for n in range(2):                       # two X braces side by side, meeting at the pair of posts in the middle
                        u0, u1 = (1.9, X - 1.8) if n else (X - 1.8, 1.9)
                        k.bar(b, (sx * u0, y, zb), (sx * u1, y, zt), .9, 1.2)
                    k.bar(b, (sx * 1.9, y, zb), (sx * 1.9, y, zt), 1.1, 1.1)
            k.box(b, (2 * X, 4.4, 3.0), (0, 0, zt + 1.4))
            H = [(-X + 2 * X * i / 16, zt + 2.9 + 6.2 * (1 - (2 * i / 16 - 1) ** 2)) for i in range(17)]
            for p, q in zip(H, H[1:]):
                k.bar(b3, (p[0], 0, p[1]), (q[0], 0, q[1]), 3.6, 1.2)
                m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                if m[1] - zt > 4:
                    k.bar(b2, (m[0], 0, zt + 2.8), (m[0], 0, m[1]), 1.6, .5)
            k.box(b3, (4.4, 4.6, 2.2), (0, 0, zt + 9.6))      # the cartouche in the middle
            # below the decks: crossed braces down to the pier
            for z0, z1 in ((10.5, zr - 12.4),):
                for y in (-2.4, 2.4):
                    k.bar(b, (-X, y, z0), (X, y, z1), 1.2, 1.5)
                    k.bar(b, (X, y, z0), (-X, y, z1), 1.2, 1.5)
                k.box(b, (2 * X, 6, 2.2), (0, 0, z1 + .3))
        # the anchorage: a great block of granite, the roads going over it between its two walls and their colonnades
        y0, y1, ym = sg * E_, sg * (E_ + 59), sg * (E_ + 29.5)
        zt = dz(E_) - 14.5
        # (Cherry Street goes through the Manhattan one, under a vault)
        for ya, yb in (((-504, -468.5), (-458.5, -445)) if sg < 0 else ((445, 504),)):
            k.prism(s, rect(49, yb - ya, 0, (ya + yb) / 2), -14, zt)
            k.prism(s2, rect(50, yb - ya + (1 if sg > 0 else 0), 0, (ya + yb) / 2), -14, 5)
        if sg < 0:
            for sx in (-1, 1):
                V = wall(sx * 24.5, -463.5, PI / 2 * sx)
                k.arch(s, V, -5, 10, 0, zt, 4.6, 11.2, 24.5, n=12, reveal=s2)
                for i in range(12):                          # the ring of stones round its mouth
                    a, b_ = PI * i / 12, PI * (i + 1) / 12
                    k.bar(s3, V(-5 * cos(a), 11.2 + 5 * sin(a), -.1), V(-5 * cos(b_), 11.2 + 5 * sin(b_), -.1), .5, .9)
            k.face(s, [(-24.5, -468.5, zt), (24.5, -468.5, zt), (24.5, -458.5, zt), (-24.5, -458.5, zt)], (0, 0, 1))
        for sx in (-1, 1):
            x = sx * 21.4
            k.prism(s, rect(6.4, 59, x, ym), zt - .5, 28.6)
            k.prism(s2, rect(7.4, 60, x, ym), 28.6, 29.6, cap0=True)
            k.prism(s3, rect(6.6, 59.2, x, ym), 29.6, 31.4)
            k.prism(s2, rect(7.4, 60, x, ym), 31.4, 32.2, cap0=True)
            k.prism(s, rect(5.6, 58.4, x, ym), 32.2, 33.4)
            P = wall(sx * 24.5, ym, PI / 2 * sx)
            for i in range(-3, 4):                           # tall blind arches along its sides, a round window over each
                if sg < 0 and abs(P(i * 8, 0).y + 463.5) < 8.5:
                    k.pane(dark, P, i * 8, 23, 3.0, 2.6, 1.5, -.16, True)
                    continue
                k.pane(s2, P, i * 8, 6.5, 6.2, 10.4, 3.1, -.16, True)
                k.pane(dark, P, i * 8, 6.5, 4.8, 10.2, 2.4, -.26, True)
                k.pane(dark, P, i * 8, 23, 3.0, 2.6, 1.5, -.16, True)
            for i in range(-4, 4):
                y, z0 = ym + (i + .5) * 8, 6
                if sg < 0 and abs(y + 463.5) < 6:
                    z0 = 17.4
                k.box(s3, (.9, 1.5, 28 - z0), (sx * 24.7, y, (28 + z0) / 2))
        P = wall(0, y0 - sg * .3, 0 if sg > 0 else PI)
        for u in (-12, 0, 12):
            k.pane(dark, P, u, -1, 7.5, max(1, zt - 9), 3.75, -.2, True)
    # the deck: a deep truss either side, the lower road's floor and the beams under the tracks
    n = 76
    Y = [-E_ + 2 * E_ * i / n for i in range(n + 1)]
    for i, (p, q) in enumerate(zip(Y, Y[1:])):
        za, zb = dz(p), dz(q)
        for sx in (-1, 1):
            x = sx * 18.75
            k.bar(b, (x, p, za - .3), (x, q, zb - .3), .7, 1.7)
            k.bar(b, (x, p, za - 5.8), (x, q, zb - 5.8), .5, .8)
            k.bar(b, (x, p, za - 11.4), (x, q, zb - 11.4), .7, 1.5)
            k.bar(b2, (x, p, za - (.5 if i % 2 else 11)), (x, q, zb - (11 if i % 2 else .5)), .55, .8)
            k.bar(b2, (x, p, za - .5), (x, p, za - 11), .55, .7)
            k.bar(b3, (x, p, za + 1.5), (x, q, zb + 1.5), .2, .25)
            near.bar(b3, (x, p, za + 1.0), (x, q, zb + 1.0), .1, .1)
            k.bar(b2, (x, p, za + .4), (x, p, za + 1.6), .2, .2)
        k.bar(b2, (-18.7, p, za - 11.3), (18.7, p, za - 11.3), .7, 1.3)
        k.bar(b2, (-18.7, p, za - 6.4), (18.7, p, za - 6.4), .6, .9)
    # two cables down either side, their hangers, and lamps along the rails
    ys = [-E_ + (E_ - T) * i / 11 for i in range(11)] + [-T + 2 * T * i / 32 for i in range(33)] + [T + (E_ - T) * (i + 1) / 11 for i in range(11)]
    for sx in (-1, 1):
        for x in (sx * 19.7, sx * 21.3):
            near.rope(wire, [(x, y, cab(y)) for y in ys], .36, 6)
        far.rope(pale, [(sx * 20.5, y, cab(y)) for y in ys], .95, 4)
        for i in range(-54, 55):
            y = i * 8.1
            if cab(y) > dz(y) + 2 and abs(abs(y) - T) > 6:
                for x in (sx * 19.7, sx * 21.3):
                    near.tube(wire, (x, y, dz(y) - .4), (x, y, cab(y)), .09, 3, caps=False, smooth=True)
                near.bar(b2, (sx * 18.6, y, dz(y) - .4), (sx * 21.5, y, dz(y) - .4), .3, .4)
                if i % 2 == 0:
                    far.tube(pale, (sx * 20.5, y, dz(y)), (sx * 20.5, y, cab(y)), .2, 3, caps=False, smooth=True)
    # a path hung outside the cables on either side (walkers on one, bicycles on the other), and a long stair down each
    # anchorage's flank to the street. (landmarksWest.js manhattanPaths: what you walk on)
    path, path2 = M((0.6, 0.6, 0.58)), M((0.42, 0.52, 0.47))
    for sx in (-1, 1):
        pm = path if sx > 0 else path2
        for i, (p, q) in enumerate(zip(Y, Y[1:])):
            za, zb = dz(p), dz(q)
            k.bar(pm, (sx * 25.15, p, za - .15), (sx * 25.15, q, zb - .15), 3.5, .3)
            k.bar(b2, (sx * 18.7, p, za - .7), (sx * 26.9, p, za - .7), .4, .8)
            for x in (23.45, 26.85):
                k.bar(b, (sx * x, p, za - .35), (sx * x, q, zb - .35), .25, .7)
                # (the outer rail stops short of the ends, where the path widens to the head of the stairs)
                y0, y1 = (max(p, -441), min(q, 441)) if x > 25 else (p, q)
                k.bar(b3, (sx * x, y0, dz(y0) + 1.2), (sx * x, y1, dz(y1) + 1.2), .12, .14)
                near.bar(b3, (sx * x, y0, dz(y0) + .65), (sx * x, y1, dz(y1) + .65), .07, .07)
                for t in range(4):
                    y = y0 + (y1 - y0) * t / 4
                    z = dz(y)
                    near.bar(b2, (sx * x, y, z), (sx * x, y, z + 1.2), .1, .1)
        for sg in (-1, 1):
            z0, st = dz(E_), lambda i: dz(E_) - .4 * i
            k.box(pm, (1.4, 4, .3), (sx * 26.9, sg * (E_ - 2), z0 - .1))
            # the rails round the head of the stairs, and across the path's end beside them
            for c in ([(26.85, 441), (27.55, 441), (27.55, 445)], [(23.45, 444.9), (25.35, 444.9)]):
                for (xa, ya), (xb, yb) in zip(c, c[1:]):
                    for h, w in ((1.2, .13), (.65, .07)):
                        k.bar(b3, (sx * xa, sg * ya, dz(ya) + h), (sx * xb, sg * yb, dz(yb) + h), w, w)
                for x, y in c:
                    k.bar(b2, (sx * x, sg * y, dz(y)), (sx * x, sg * y, dz(y) + 1.2), .1, .1)
            ya, yb = sg * E_, sg * (E_ + 57.6)
            for x in (25.35, 27.55):
                k.bar(b, (sx * x, ya, z0 - .5), (sx * x, yb, st(64) - .5), .2, .9)
                k.bar(b3, (sx * x, ya, z0 + 1.0), (sx * x, yb, st(64) + 1.0), .12, .14)
                for i in range(0, 65, 4):
                    k.bar(b2, (sx * x, sg * (E_ + i * .9), st(i) - .2), (sx * x, sg * (E_ + i * .9), st(i) + 1.0), .1, .1)
            k.bar(b2, (sx * 26.45, ya, z0 - .75), (sx * 26.45, yb, st(64) - .75), 2.1, .2)
            for i in range(64):
                near.box(pm, (2.1, .96, .4), (sx * 26.45, sg * (E_ + (i + .5) * .9), st(i + 1) - .1))
            for i in range(6, 56, 8):
                y = sg * (E_ + i * .9)
                if sg < 0 and abs(y + 463.5) < 6:
                    continue
                k.box(b2, (.45, .45, st(i) + 1), (sx * 27.3, y, (st(i) - 1) / 2 - .6))
                k.bar(b2, (sx * 24.6, y, st(i) - 1.1), (sx * 27.5, y, st(i) - 1.1), .35, .5)
    lamp = G('lamp', (1.0, 0.88, 0.66))
    for i in range(-14, 15):
        y = i * 31.0
        if abs(abs(y) - T) > 8:
            for sx in (-1, 1):
                k.tube(b2, (sx * 18.75, y, dz(y)), (sx * 18.75, y, dz(y) + 6.4), .13, 4, caps=False)
                k.box(lamp, (1.0, .5, .35), (sx * 18.3, y, dz(y) + 6.5))
    near.done()
    far.done()
    return k.done()


# ---------------------------------------------------------------- build and export
BUILD = [liberty, colosseum, arc, tower_bridge, pisa, sagrada, cristo, london_eye, brandenburg, louvre, notre_dame, st_basil,
         parthenon, space_needle, washington, capitol, stonehenge, st_peters, atomium, chichen, gateway_arch, golden_gate,
         empire, chrysler, cn_tower, florence, wembley, brooklyn, pisa_cathedral, manhattan]

if __name__ == '__main__':
    reset()
    for i, f in enumerate(b for b in BUILD if not ONLY or b.__name__ in ONLY):
        place(f(), i * 400.0)
    path = os.path.join(OUT, 'landmarks_west.glb')
    raw = os.path.join(tempfile.mkdtemp(), 'landmarks_west.glb')
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_yup=True, export_apply=True)
    # packed by a script of the game's own, which leaves out what the game can work out itself (needs npm install)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    subprocess.run(['node', os.path.join(root, 'scripts', 'slim-landmarks.mjs'), raw, os.path.abspath(path)], check=True, cwd=root)
    if os.environ.get('KEEP_RAW'):
        print(f'RAW {raw}')
    else:
        shutil.rmtree(os.path.dirname(raw))
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
    preview(PREVIEW, view=(0.8, 1.3, 0.35), dist=2.3, size=700)
    print('DONE')
