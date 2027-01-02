"""Builds Marina Bay, Singapore (procedural, MIT) and exports public/models/landmarks_singapore.glb: the Singapore Flyer
(its terminal, its wheel and one of its capsules apart, for the wheel turns), the Supertree Grove with its Skyway and the
Golden and Silver Gardens' trees, the Flower Dome, the Cloud Forest, the Helix Bridge, the ArtScience Museum, the
Esplanade, and The Shoppes with the halls behind them.

Run:  blender --background --factory-startup --python blender/build_landmarks_singapore.py -- public/models [preview_dir] [id,id]
      (ids: build and preview only those, and write no file)

The same conventions as build_landmarks_east.py, and one more: `W_...` materials are glass you can see through. Where
things stand, and every floor you can walk on, is in src/data/marinaBay.js, which the game reads too. Heights are the
engineers' (Arup, Atelier One, Grant Associates, Wilkinson Eyre); how things look is after photographs on Wikimedia
Commons.
"""
import bpy
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
ONLY = argv[2].split(',') if len(argv) > 2 else None
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from toolkit import M, mat, place, preview, reset  # noqa: E402
from landmark_kit import K, TAU, ccw, circle, glow, lerp, prof, rad, rect  # noqa: E402

reset()

_src = open(os.path.join(HERE, '..', 'src', 'data', 'marinaBay.js'), encoding='utf8').read()
DATA = json.loads(_src[_src.index('= {') + 2:_src.rindex('}') + 1])

glass = lambda c=(0.55, 0.72, 0.74): mat('W_%02x%02x%02x' % tuple(int(v * 255) for v in c), c)
WHITE, PALE, GREY, MID, DARK = M((0.86, 0.87, 0.86)), M((0.72, 0.73, 0.72)), M((0.55, 0.57, 0.58)), M((0.38, 0.4, 0.42)), M((0.17, 0.18, 0.21))
STEEL = M((0.64, 0.67, 0.69))
PAVE, PAVE2, STONE = M((0.62, 0.6, 0.55)), M((0.54, 0.52, 0.48)), M((0.5, 0.45, 0.38))
GREENS = [M(c) for c in ((0.2, 0.38, 0.2), (0.27, 0.47, 0.22), (0.36, 0.55, 0.25), (0.17, 0.32, 0.22), (0.45, 0.6, 0.3))]
BLOOMS = [M(c) for c in ((0.72, 0.24, 0.42), (0.85, 0.45, 0.25), (0.62, 0.3, 0.6), (0.9, 0.72, 0.3), (0.86, 0.6, 0.68))]
BARK = M((0.42, 0.35, 0.28))
WATER = M((0.5, 0.74, 0.8))


def polar(x, y, r, a):
    return x + r * math.cos(a), y + r * math.sin(a)


def centre(P):
    return sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)


def shrink(P, d):
    """An outline drawn in by about d metres (out, where d is less than nothing)."""
    P, out = ccw(P), []
    for i, p in enumerate(P):
        a, b = Vector(P[i - 1]), Vector(P[(i + 1) % len(P)])
        t = (b - a).normalized()
        out.append((p[0] - t.y * d, p[1] + t.x * d))
    return out


def resample(P, n, closed=False):
    """n + 1 points evenly along a line (n round a closed one)."""
    P = [Vector(p) for p in P] + ([Vector(P[0])] if closed else [])
    L = [0.0]
    for a, b in zip(P, P[1:]):
        L.append(L[-1] + (b - a).length)
    out, j = [], 0
    for i in range(n if closed else n + 1):
        s = L[-1] * i / n
        while j < len(P) - 2 and L[j + 1] < s:
            j += 1
        out.append(tuple(P[j].lerp(P[j + 1], (s - L[j]) / max(1e-6, L[j + 1] - L[j]))))
    return out


def tuft(k, R, p, out, size, m, n=4):
    """A plant growing off a wall (or up, where `out` is up) at p: a rosette of pointed leaves."""
    o = Vector(out).normalized()
    s = o.cross(Vector((0, 0, 1)) if abs(o.z) < 0.9 else Vector((1, 0, 0))).normalized()
    u = s.cross(o)
    turn = R.uniform(0, TAU)
    for i in range(n):
        a = turn + TAU * (i + R.uniform(-0.2, 0.2)) / n
        d = s * math.cos(a) + u * math.sin(a)
        l = size * R.uniform(0.7, 1.15)
        w = d.cross(o) * l * 0.36
        b, mid, tip = Vector(p), Vector(p) + d * l * 0.5 + o * l * 0.42, Vector(p) + d * l + o * l * 0.3 - Vector((0, 0, l * 0.12))
        k.face(m, [tuple(b), tuple(mid - w), tuple(tip), tuple(mid + w)], tuple(o), both=True)


def blossom(k, near, R, x, y, z, m):
    """A clump in flower: a few open heads over their leaves (from far off only the biggest), each with its eye."""
    for i in range(6):
        px, py = polar(x, y, R.uniform(0.05, 0.5), R.uniform(0, TAU))
        h, r, t = R.uniform(0.2, 0.5), R.uniform(0.13, 0.22), R.uniform(0, TAU)
        w, lean = (k if i < 2 else near), Vector((R.uniform(-0.35, 0.35), R.uniform(-0.35, 0.35), 1)).normalized()
        c = Vector((px, py, z + h))
        s = lean.cross(Vector((1, 0, 0))).normalized()
        u = s.cross(lean)
        ring = [c + (s * math.cos(t + TAU * q / 10) + u * math.sin(t + TAU * q / 10)) * (r if q % 2 else r * 0.5) + lean * (0.06 if q % 2 else 0) for q in range(10)]
        for q in range(0, 10, 2):
            w.face(m, [tuple(c), tuple(ring[q]), tuple(ring[q + 1]), tuple(ring[(q + 2) % 10])], tuple(lean))
        near.cone(BLOOMS[3], c + lean * 0.01, lean, r * 0.3, 0.05)
        near.tube(GREENS[1], (px, py, z - 0.1), tuple(c), 0.018, 3)


def bush(k, R, x, y, z, r, h, m, n=7):
    """A rounded clump."""
    k.lathe(m, [(r * 0.7, z), (r, z + h * 0.35), (r * 0.82, z + h * 0.72), (r * 0.3, z + h)], n, x, y, smooth=True, phase=R.uniform(0, 1))


def palm(k, R, x, y, z, h, near=None):
    lean_ = R.uniform(-0.1, 0.1) * h, R.uniform(-0.1, 0.1) * h
    k.tube(BARK, (x, y, z - 0.3), (x + lean_[0], y + lean_[1], z + h), 0.22, 6, 0.13)
    for i in range(11):
        a = TAU * i / 11 + R.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-d.y, d.x, 0))
        l, t = h * 0.22 + 1.4, Vector((x + lean_[0], y + lean_[1], z + h))
        q = [(0, 0, 0.1), (0.4, 0.5, 0.42), (0.75, 0.25, 0.36), (1.0, -0.35, 0.04)]
        for (a0, z0, w0), (a1, z1, w1) in zip(q, q[1:]):
            P = [t + d * a0 * l + Vector((0, 0, z0)), t + d * a1 * l + Vector((0, 0, z1))]
            for e in (-1, 1):
                k.face(GREENS[1 + i % 2], [tuple(P[0]), tuple(P[1]), tuple(P[1] + s * e * w1 * 1.5 - Vector((0, 0, w1 * 0.7))), tuple(P[0] + s * e * w0 * 1.5 - Vector((0, 0, w0 * 0.7)))], (0, 0, 1), both=True)


def spiral(k, S, step, under, rail, fine, posts=True, ramp=False, n=None, inner=True):
    """The stair (or the ramp of low steps) round (x, y) that marinaBay.js describes; the game steps on the same ones."""
    n = n or round((S['z1'] - S['z0']) / (0.14 if ramp else 0.26))
    r = lambda q, t: lerp(S[q][0], S[q][1], t) if isinstance(S[q], list) else S[q]
    A = lambda t: rad(S['a0'] + S['sweep'] * t)
    last = None
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        z = lerp(S['z0'], S['z1'], t1)
        q = [(*polar(S['x'], S['y'], r(w, t), A(t)), z) for w, t in (('r0', t0), ('r1', t0), ('r1', t1), ('r0', t1))]
        k.face(step, q, (0, 0, 1))
        d = 0.32
        lo = [(a, b, c - d) for a, b, c in q]
        k.face(under, lo, (0, 0, -1))
        k.face(under, [q[0], q[1], lo[1], lo[0]], (q[0][0] - q[3][0], q[0][1] - q[3][1], 0))
        for a, b, s in ((0, 3, -1), (1, 2, 1)):
            k.face(rail, [q[a], q[b], lo[b], lo[a]], (s * (q[a][0] - S['x']), s * (q[a][1] - S['y']), 0))
        if i % (4 if ramp else 3) == 0 or i == n - 1:
            tops = [(*polar(S['x'], S['y'], r(w, t1) + e, A(t1)), z + 1.1) for w, e in (('r0', 0.06), ('r1', -0.06))]
            for p, was, side in zip(tops, last or (None, None), (0, 1)):
                if side == 0 and not inner:
                    continue
                fine.tube(rail, (p[0], p[1], z), p, 0.035, 4)
                if was:
                    fine.tube(rail, was, p, 0.05, 4)
                    fine.tube(rail, (was[0], was[1], was[2] - 0.5), (p[0], p[1], p[2] - 0.5), 0.025, 3)
            last = tops


def deck(k, line, w, top, side, fine, rail, thick=0.5, rails=True, closed=False, open_at=None):
    """A walkway along [(x, y, z), ...], w wide, with its railings."""
    P = [Vector(p) for p in line]
    n = len(P)
    N = []
    for i in range(n):
        a, b = (P[i - 1], P[(i + 1) % n]) if closed else (P[max(0, i - 1)], P[min(n - 1, i + 1)])
        d = b - a
        N.append(Vector((-d.y, d.x, 0)).normalized())
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        q = [P[i] - N[i] * w / 2, P[j] - N[j] * w / 2, P[j] + N[j] * w / 2, P[i] + N[i] * w / 2]
        k.face(top, [tuple(p) for p in q], (0, 0, 1))
        lo = [p - Vector((0, 0, thick)) for p in q]
        k.face(side, [tuple(p) for p in lo], (0, 0, -1))
        k.face(side, [tuple(p) for p in (q[0], q[1], lo[1], lo[0])], tuple(-N[i]))
        k.face(side, [tuple(p) for p in (q[3], q[2], lo[2], lo[3])], tuple(N[i]))
        if not rails:
            continue
        for s in (-1, 1):
            if open_at and open_at((P[i] + P[j]) / 2 + N[i] * s * w / 2, s):
                continue
            a, b = P[i] + N[i] * s * (w / 2 - 0.06), P[j] + N[j] * s * (w / 2 - 0.06)
            m = max(1, round((b - a).length / 1.6))
            for h, rr in ((1.12, 0.05), (0.75, 0.022), (0.4, 0.022)):
                fine.tube(rail, tuple(a + Vector((0, 0, h))), tuple(b + Vector((0, 0, h))), rr, 4)
            for e in range(m):
                p = a.lerp(b, e / m)
                fine.tube(rail, tuple(p), (p.x, p.y, p.z + 1.12), 0.03, 4)


# ================================================================ the Singapore Flyer (2008; 165 m)
F = DATA['flyer']
HUB, RING, RIM = F['hub'], F['ring'], F['rim']
COL = 13.5                       # the columns stand this far either side of the wheel's plane


def flyer():
    """What stands still: the terminal (three storeys round an open court), the two columns, their stays and the platform
    under the lowest capsules. +y: along the wheel; +x: its axle."""
    k = K('flyer')
    fine = K('flyer_near')
    wall, band, shop = M((0.78, 0.78, 0.75)), M((0.6, 0.62, 0.62)), M((0.3, 0.42, 0.47))
    warm = glow((1.0, 0.8, 0.5))
    T = ccw(F['terminal'])
    # the building: each storey a little further out than the glass under it, round a court open to the sky
    core = (9, 2)
    court = ccw([(core[0] + 25 * math.cos(a), core[1] + 17 * math.sin(a)) for a in (TAU * i / 28 for i in range(28))])
    H = [0.4, 4.9, 9.2, 13.4]
    n = 84
    P, C = resample(T, n, True), None
    k.prism(MID, T, -9, H[0], True)
    k.face(PAVE, [(x, y, H[0] + 0.03) for x, y in shrink(T, 0.3)], (0, 0, 1))
    way = lambda p: abs(p[1]) < 5.2 or (abs(p[0] - 9) < 4.5)      # the passages through to the court
    for s in range(3):
        z0, z1 = H[s], H[s + 1]
        d = 2.6 if s == 0 else 1.5
        G, O = shrink(P, d), shrink(P, -0.2 if s == 2 else 0.0)
        for i in range(n):
            j = (i + 1) % n
            a, b, c, e = G[i], G[j], O[i], O[j]
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            out = (m[0] - core[0], m[1] - core[1], 0)
            top = z1 - 0.75
            if s == 0 and way(m):
                continue
            k.face(shop if (i * 7 + s * 3) % 5 else M((0.42, 0.55, 0.58)), [(*a, z0), (*b, z0), (*b, top), (*a, top)], out)
            if i % 2 == 0:
                k.tube(PALE, (*a, z0), (*a, top), 0.14, 4)
            if s == 0 and i % 3 == 0:
                k.face(warm, [(*lerp2(a, b, 0.12), z0 + 2.75), (*lerp2(a, b, 0.88), z0 + 2.75), (*lerp2(a, b, 0.88), z0 + 3.2), (*lerp2(a, b, 0.12), z0 + 3.2)], out)
        k.grid(wall, [[(*p, top + 0.0) for p in O], [(*p, z1 + (1.0 if s == 2 else 0.35)) for p in O]])
        ring_face(k, wall, O, G, z1 - 0.75, -1)
        ring_face(k, warm, shrink(P, 0.7), shrink(P, 1.0), z1 - 0.77, -1)
        I = resample(court, n, True)
        if s < 2:
            ring_face(k, band, O, G, z1 + 0.35, 1)
        for p, q in zip(I, I[1:] + I[:1]):
            if s or not way(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)):
                k.face(shop if s else band, [(*p, z0), (*q, z0), (*q, z1 - 0.75), (*p, z1 - 0.75)], (core[0] - p[0], core[1] - p[1], 0))
        if s:
            Iw = shrink(court, 1.3)
            k.grid(wall, [[(*p, z0 - 0.4) for p in Iw[::-1]], [(*p, z0 + 0.9) for p in Iw[::-1]]])
    # the four ways through the ring, lined, with a light down the middle of each
    def wall_at(along, off, sign):
        """Where the line `off` to the side of a passage's middle comes out through the outer wall."""
        hits = []
        for a, b in zip(T, T[1:] + T[:1]):
            u, v = (1, 0) if along else (0, 1)
            if (a[u] > off) != (b[u] > off):
                hits.append(a[v] + (b[v] - a[v]) * (off - a[u]) / (b[u] - a[u]))
        return (max(hits) if sign > 0 else min(hits)) - sign * 0.35
    for along, lo, hi, inner in ((True, -5.2, 5.2, core[0] - 22), (True, -5.2, 5.2, core[0] + 22), (False, 4.5, 13.5, core[1] - 14), (False, 4.5, 13.5, core[1] + 14)):
        sign = 1 if inner > core[0 if along else 1] else -1
        z = H[1] - 0.8
        out = [wall_at(along, lo, sign), wall_at(along, hi, sign)]
        at = (lambda v, off: (v, off)) if along else (lambda v, off: (off, v))
        k.face(PALE, [(*at(inner, lo), z), (*at(out[0], lo), z), (*at(out[1], hi), z), (*at(inner, hi), z)], (0, 0, -1))
        for off, o, e in ((lo, out[0], 1), (hi, out[1], -1)):
            k.face(shop, [(*at(inner, off), H[0]), (*at(o, off), H[0]), (*at(o, off), z), (*at(inner, off), z)], (*at(0, e), 0))
        m, l = at((inner + out[0]) / 2, (lo + hi) / 2), abs(out[0] - inner) * 0.8
        k.box(warm, l if along else 0.5, 0.5 if along else l, 0.06, *m, z - 0.08, bottom=True)
    # the roof over it, green in parts, with its court cut out
    bridge(k, PALE, resample(T, n, True), nearest(resample(T, n, True), resample(court, n, True)), H[3] + 0.2)
    O = shrink(P, 2.0)
    bridge(k, GREENS[0], O, nearest(O, resample(shrink(court, -3), n, True)), H[3] + 0.34, skip=lambda m: abs(m[1]) < 9 or abs(m[0] - 9) < 4)
    R = random.Random(7)
    for i in range(70):
        x, y = R.choice(O)
        t = R.uniform(0.05, 0.5)
        x, y = lerp(x, core[0], t), lerp(y, core[1], t)
        if abs(y) > 11 and math.hypot((x - 9) / 30, (y - 2) / 22) > 1:
            bush(k, R, x, y, H[3] + 0.3, R.uniform(0.8, 1.7), R.uniform(0.9, 1.9), R.choice(GREENS))
    # the court: palms, a pool and the rain forest garden in it
    k.face(GREENS[1], [(*p, H[0] + 0.1) for p in shrink(court, 8)], (0, 0, 1))
    k.face(WATER, [(9 + 9 * math.cos(a), 2 + 5 * math.sin(a), H[0] + 0.16) for a in (TAU * i / 20 for i in range(20))], (0, 0, 1))
    for i in range(14):
        a = TAU * i / 14
        palm(k, R, 9 + 13.5 * math.cos(a), 2 + 7.2 * math.sin(a), H[0], R.uniform(7, 11))
    for i in range(40):
        a, t = R.uniform(0, TAU), R.uniform(0.75, 1)
        bush(k, R, 9 + 15 * t * math.cos(a), 2 + 8 * t * math.sin(a), H[0], R.uniform(0.5, 1.1), R.uniform(0.6, 1.5), R.choice(GREENS + BLOOMS[:2]), 6)
    # the platform: a deck along the wheel on each side of the capsules' way, glass balustrades, a light roof over each
    D = F['deck']
    for s in (-1, 1):
        x0 = s * 6.2
        k.box(PALE, 5.0, 46, 0.5, x0, 0, D - 0.5, bottom=True)
        for y in range(-20, 21, 8):
            k.tube(MID, (x0, y, H[3] - 1), (x0, y, D - 0.4), 0.28, 8)
        k.box(glass(), 0.08, 46, 1.1, s * 8.6, 0, D)
        k.box(STEEL, 0.14, 46, 0.1, s * 8.6, 0, D + 1.1)
        for e in (-1, 1):
            k.box(glass(), 5.0, 0.08, 1.1, x0, e * 23, D)
        k.box(warm, 0.2, 46, 0.06, s * 3.75, 0, D + 0.01)
    # the columns: 2.85 m tubes, white, each on its own block of a foot, with a ladder cage and a bearing at the top
    for s in (-1, 1):
        x = s * COL
        k.lathe(WHITE, [(2.3, -9), (2.3, 1.2), (1.5, 2.2), (1.425, 4), (1.425, HUB - 3), (1.9, HUB - 2.2), (1.9, HUB + 2.0), (1.1, HUB + 2.7)], 20, x, 0)
        for z in range(18, 86, 12):
            k.lathe(PALE, [(1.5, z), (1.5, z + 0.4)], 20, x, 0, smooth=False, top=False)
        k.lathe(glow((1.0, 0.3, 0.25)), [(0.3, HUB + 2.7), (0.3, HUB + 3.3)], 8, x, 0)
        k.tube(STEEL, (x - s * 5.5, 0, HUB), (x + s * 2.6, 0, HUB), 1.3, 18)
        # four stays a side, each six 100 mm cables, from the axle's end down to blocks in the gardens either side
        for e in (-1, 1):
            foot = (s * 62, e * 42, 0.5)
            for j in range(6):
                a, b = (j % 3 - 1) * 0.28, (j // 3 - 0.5) * 0.3
                fine.tube(WHITE, (x + s * 2.0, e * 0.6 + a, HUB + b), (foot[0] + b, foot[1] + a * 1.5, foot[2]), 0.06, 4)
            k.tube(WHITE, (x + s * 2.0, e * 0.6, HUB), foot, 0.17, 5)
            with k.at(foot[0], foot[1], 0, math.degrees(math.atan2(e * 42, s * (62 - COL)))):
                k.loft(PALE, [(rect(6, 4), -9), (rect(6, 4), 0.2), (rect(3, 2.4), 1.6)])
    k.done()
    fine.done()
    return bpy.data.objects['asset_flyer']


def lerp2(a, b, t):
    return lerp(a[0], b[0], t), lerp(a[1], b[1], t)


def ring_face(k, m, A, B, z, up):
    for i in range(len(A)):
        j = (i + 1) % len(A)
        k.face(m, [(*A[i], z), (*A[j], z), (*B[j], z), (*B[i], z)], (0, 0, up))


def nearest(A, B):
    """B's points taken in the order that lies best along A's."""
    n = len(A)
    o = min(range(n), key=lambda o: sum((A[i][0] - B[(i + o) % n][0]) ** 2 + (A[i][1] - B[(i + o) % n][1]) ** 2 for i in range(0, n, 3)))
    return [B[(i + o) % n] for i in range(n)]


def bridge(k, m, A, B, z, skip=None):
    for i in range(len(A)):
        j = (i + 1) % len(A)
        if skip and skip(((A[i][0] + B[i][0]) / 2, (A[i][1] + B[i][1]) / 2)):
            continue
        k.face(m, [(*A[i], z), (*A[j], z), (*B[j], z), (*B[i], z)], (0, 0, 1))


def flyer_wheel():
    """The wheel about its own hub (origin there), in the plane of y and z: a ladder of a rim on 112 cables, and the hub."""
    k = K('flyer_wheel')
    w = K('flyer_cables')
    n = 112
    A = lambda i: TAU * i / n
    at = lambda x, r, a: (x, r * math.cos(a), r * math.sin(a))
    X = 1.7
    for s in (-1, 1):
        k.grid(WHITE, hoop(s * X, RIM, 0.42, n, 8), smooth=True, both=False)
    k.grid(PALE, hoop(0, RIM - 1.5, 0.2, n, 5), smooth=True)
    for i in range(n):
        k.tube(WHITE, at(-X, RIM, A(i)), at(X, RIM, A(i)), 0.2, 5)
        k.tube(PALE, at((-1) ** i * X, RIM, A(i)), at(-(-1) ** i * X, RIM, A(i + 1)), 0.11, 4)
        s = 1 if i % 2 else -1
        k.tube(PALE, at(s * X, RIM, A(i)), at(0, RIM - 1.5, A(i + 1)), 0.1, 4)
        # the spokes, from the rim to the two flanges of the hub, half of them pulling one way round and half the other
        w.tube(WHITE, at(s * 0.4, RIM - 1.3, A(i)), at(s * 5.0, 1.9, A(i) + (0.9 if i % 4 < 2 else -0.9)), 0.045, 4)
    # the lights on both its faces: one strip a bay, lit in turn by the game (their own material there)
    for i in range(n * 2):
        for s in (-1, 1):
            a0, a1 = TAU * (i + 0.14) / (n * 2), TAU * (i + 0.86) / (n * 2)
            r0, r1, x = RIM - 0.36, RIM + 0.36, s * (X + 0.44)
            k.face(glow((1.0, 1.0, 1.0)), [at(x, r0, a0), at(x, r0, a1), at(x, r1, a1), at(x, r1, a0)], (s, 0, 0))
    # the arms that hold the capsules' rings
    for i in range(F['cabs']):
        a = TAU * i / F['cabs']
        for s in (-1, 1):
            for e in (-0.018, 0.018):
                k.tube(WHITE, at(s * X, RIM + 0.2, a + e), at(s * 1.9, RING - 2.05, a + e * 0.4), 0.16, 5)
    with_x(k, STEEL, [(1.25, -6.4), (1.25, 6.4)], 20)
    for s in (-1, 1):
        with_x(k, WHITE, sorted([(2.3, s * 4.7), (2.3, s * 5.3)], key=lambda p: p[1]), 24)
    k.done()
    w.done()
    return bpy.data.objects['asset_flyer_wheel']


def hoop(x, R, r, n, m):
    """A torus round the x axis, as rows for grid (closed in both ways)."""
    rows = []
    for j in range(m + 1):
        b = -TAU * j / m
        rows.append([(x + r * math.sin(b), (R + r * math.cos(b)) * math.cos(TAU * i / n), (R + r * math.cos(b)) * math.sin(TAU * i / n)) for i in range(n)])
    return rows


def with_x(k, m, p, n=16, smooth=True, ends=True, x0=0):
    """A lathe lying along x: [(r, x), ...], x rising."""
    rows = [[(x0 + x, -r * math.sin(TAU * i / n), r * math.cos(TAU * i / n)) for i in range(n)][::-1] for r, x in p]
    k.grid(m, [r[::-1] for r in rows], smooth=smooth)
    if ends:
        k.face(m, rows[0], (-1, 0, 0)); k.face(m, rows[-1], (1, 0, 0))


def flyer_cab():
    """A capsule about its own middle: 7 m of glass tube lying along the axle, 4 m across; a door in each end. It is seen
    from the street and from inside, so both sides of everything are drawn."""
    k = K('flyer_cab')
    R, L, FL = 2.0, 3.5, -1.3
    n = 24
    ring = lambda x, r: [(x, r * math.cos(TAU * i / n), r * math.sin(TAU * i / n)) for i in range(n)]
    warm = glow((1.0, 0.86, 0.66))
    # the tube: glass from knee height to over your head, white shell below it and a light ceiling above
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n
        mid = math.degrees((a0 + a1) / 2) % 360
        q = [(-L, R * math.cos(a0), R * math.sin(a0)), (L, R * math.cos(a0), R * math.sin(a0)), (L, R * math.cos(a1), R * math.sin(a1)), (-L, R * math.cos(a1), R * math.sin(a1))]
        out = (0, math.cos(rad(mid)), math.sin(rad(mid)))
        solid = 218 < mid < 322 or 62 < mid < 118
        k.face((WHITE if mid > 180 else PALE) if solid else glass((0.6, 0.74, 0.78)), q, out, smooth=True, both=solid)
    for x in (-L, -1.17, 1.17, L):                                  # slim frames between the panes
        for i in range(n):
            a0, a1 = TAU * i / n, TAU * (i + 1) / n
            k.beam(STEEL, (x, R * math.cos(a0), R * math.sin(a0)), (x, R * math.cos(a1), R * math.sin(a1)), 0.09, 0.09)
    for x in (-1.9, 1.9):                                           # the two rings it turns in, and the rollers under them
        k.grid(WHITE, [[(p[0] + x, p[1], p[2]) for p in r] for r in hoop(0, R + 0.24, 0.13, 32, 6)], smooth=True)
        for a in (-130, -50, 40, 140):
            y, z = (R + 0.1) * math.cos(rad(a)), (R + 0.1) * math.sin(rad(a))
            k.box(MID, 0.34, 0.3, 0.3, x, y, z - 0.15, bottom=True)
    for z, y in ((-0.72, 1.86), (0.9, 1.78)):                       # the rails along the panes
        for s in (-1, 1):
            k.beam(STEEL, (-L, s * y, z), (L, s * y, z), 0.06, 0.06)
    # the floor, and what is in it: two dark benches back to back along the middle
    wf = math.sqrt(R * R - FL * FL)
    k.face(M((0.3, 0.32, 0.35)), [(-L, -wf, FL), (L, -wf, FL), (L, wf, FL), (-L, wf, FL)], (0, 0, 1))
    for s in (-1, 1):
        k.box(warm, 2 * L - 0.3, 0.07, 0.04, 0, s * (wf - 0.06), FL + 0.02)
    k.box(DARK, 2.9, 0.95, 0.14, 0, 0, FL + 0.38, bottom=True)
    k.box(MID, 2.3, 0.5, 0.38, 0, 0, FL)
    k.box(M((0.24, 0.46, 0.5)), 2.84, 0.05, 0.02, 0, 0, FL + 0.52)
    # the ceiling's light, and the air from it
    k.box(warm, 4.4, 0.5, 0.05, 0, 0, 1.83, bottom=True)
    k.box(MID, 1.6, 0.9, 0.34, 0, 0, 2.0)
    # the ends: a white rim, two sliding doors of glass
    for s in (-1, 1):
        x = s * L
        for i in range(n):
            a0, a1 = TAU * i / n, TAU * (i + 1) / n
            k.face(WHITE, [(x, R * math.cos(a0), R * math.sin(a0)), (x, R * math.cos(a1), R * math.sin(a1)), (x, 1.72 * math.cos(a1), 1.72 * math.sin(a1)), (x, 1.72 * math.cos(a0), 1.72 * math.sin(a0))], (s, 0, 0), both=True)
        inner = [(x, 1.72 * math.cos(TAU * i / n), max(FL, 1.72 * math.sin(TAU * i / n))) for i in range(n)]
        k.face(glass((0.6, 0.74, 0.78)), inner, (s, 0, 0))
        k.face(WHITE, [(x, 1.72 * math.cos(a), 1.72 * math.sin(a)) for a in (rad(d) for d in range(-131, -48, 9))], (s, 0, 0), both=True)
        for y in (-0.92, 0, 0.92):
            k.box(STEEL, 0.1, 0.07, 2.75 if y == 0 else 2.55, x, y, FL, bottom=True)
        k.box(WHITE, 0.14, 2.2, 0.16, x, 0, 1.2, bottom=True)
        k.box(glow((0.35, 0.9, 0.7)), 0.16, 0.6, 0.06, x, 0, 1.25)
    return k.done()


# ================================================================ the Supertrees (2012; 25 to 50 m)
ROD, ROD2, ROD3 = M((0.56, 0.2, 0.42)), M((0.66, 0.3, 0.5)), M((0.42, 0.17, 0.38))


def tree_rod(H, C, T, flare=1):
    """The skin of steel round the trunk: [(height, how far out), ...]: close up the trunk, then out nearly flat."""
    return [(-2, T * (1 + 0.42 * flare) + 0.3), (H * 0.06, T * (1 + 0.36 * flare) + 0.3), (H * 0.25, T * (1 + 0.18 * flare) + 0.28), (H * 0.5, T * 1.04 + 0.3), (H * 0.64, T * 1.04 + 0.5), (H * 0.75, T * 1.6), (H * 0.84, C * 0.42), (H * 0.91, C * 0.72), (H * 0.96, C * 0.98), (H, C * 1.16)]


# What grows on them: over 150 kinds on the real ones, set out in drifts. Each drift: its plant, its leaves' colours, its flowers'
DRIFTS = [
    ('fern', ((0.3, 0.52, 0.2), (0.38, 0.6, 0.24)), None), ('fern', ((0.16, 0.34, 0.17), (0.22, 0.42, 0.2)), None), ('leaf', ((0.2, 0.4, 0.19), (0.27, 0.47, 0.22)), (0.9, 0.5, 0.62)),
    ('bromeliad', ((0.5, 0.2, 0.2), (0.6, 0.27, 0.2)), (0.95, 0.36, 0.24)), ('air', ((0.62, 0.69, 0.6), (0.54, 0.62, 0.55)), None), ('fern', ((0.46, 0.62, 0.24), (0.52, 0.68, 0.3)), None),
    ('bromeliad', ((0.33, 0.47, 0.22), (0.42, 0.5, 0.22)), (0.96, 0.74, 0.25)), ('leaf', ((0.36, 0.22, 0.34), (0.44, 0.26, 0.38)), (0.86, 0.5, 0.8)), ('vine', ((0.24, 0.45, 0.2), (0.32, 0.54, 0.24)), None),
]
DRIFT_M = [([M(c) for c in leaves], f and M(f)) for _, leaves, f in DRIFTS]


def drift(a, t, seed):
    """Which drift grows at angle a, t up the trunk: blots that run slantwise, no two trees the same."""
    u, v = a / TAU * 5, t * 6.5
    best, which = 9, 0
    for q in range(-1, 2):
        for w in range(-1, 2):
            cu, cv = math.floor(u) + q, math.floor(v) + w
            R = random.Random(seed * 7919 + (cu % 5) * 131 + cv * 17)
            d = (cu + R.random() - u) ** 2 + ((cv + R.random() - v) * 0.8) ** 2
            if d < best:
                best, which = d, R.choice((0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 6, 7, 8))
    return which


def frond(k, m, p, o, d, l, w, droop, parts=2):
    """A leaf from p: out along o and off along d, l long and w wide, its tip let down by droop."""
    p = Vector(p)
    side = d.cross(o)
    side = side.normalized() if side.length > 1e-4 else Vector((0, 0, 1))
    at = lambda t: p + (o * 0.62 * math.sin(t * 2.2) + d * t) * l - Vector((0, 0, droop * l * t * t))
    half = lambda t: side * w * (math.sin(math.pi * min(0.98, 0.16 + t * 0.84)))
    ts = [q / parts for q in range(parts)]
    for a, b in zip(ts, ts[1:]):
        k.face(m, [tuple(at(a) - half(a)), tuple(at(b) - half(b)), tuple(at(b) + half(b)), tuple(at(a) + half(a))], tuple(o + Vector((0, 0, 0.4))))
    a = ts[-1]
    k.face(m, [tuple(at(a) - half(a)), tuple(at(1)), tuple(at(a) + half(a))], tuple(o + Vector((0, 0, 0.4))))


def planted(k, R, p, o, kind, leaves, flower, size):
    """One plant on the wall at p, which faces o."""
    o = Vector(o).normalized()
    s = Vector((-o.y, o.x, 0)).normalized()
    up = Vector((0, 0, 1))
    way = lambda a: s * math.cos(a) + up * math.sin(a)
    m = R.choice(leaves)
    if kind == 'fern':                                             # a crown of long fronds that arch out and hang
        for i in range(6):
            frond(k, R.choice(leaves), p, o, way(0.35 + i * 0.5 + R.uniform(-0.25, 0.25)), size * R.uniform(0.9, 1.35), size * 0.13, 1.15)
    elif kind == 'bromeliad':                                      # a stiff rosette, its flower standing in the middle
        for i in range(7):
            frond(k, R.choice(leaves), p, o * 1.25, way(TAU * i / 7 + R.uniform(-0.2, 0.2)) * 0.75, size * R.uniform(0.6, 0.8), size * 0.1, 0.1)
        if flower and R.random() < 0.6:
            q = Vector(p) + o * size * 0.3
            k.cone(flower, q, o + up * 0.7, size * 0.1, size * 0.62)
    elif kind == 'air':                                            # Spanish moss and its like: a grey tuft, threads hanging from it
        for i in range(6):
            frond(k, R.choice(leaves), p, o * 0.9, way(TAU * i / 6), size * 0.5, size * 0.045, 0.3)
        for i in range(3):
            q = Vector(p) + o * 0.25 + s * (i - 1) * size * 0.2
            k.face(m, [tuple(q - s * 0.07), tuple(q + s * 0.07), tuple(q + s * 0.02 - up * size * R.uniform(0.8, 1.5))], tuple(o))
    elif kind == 'leaf':                                           # a bush of broad leaves, in flower here and there
        for i in range(7):
            a = R.uniform(0, TAU)
            frond(k, R.choice(leaves), Vector(p) + way(a) * size * 0.2, o, way(a), size * R.uniform(0.5, 0.75), size * 0.2, 0.35)
        if flower and R.random() < 0.45:
            for i in range(3):
                q = Vector(p) + o * size * 0.5 + way(R.uniform(0, TAU)) * size * 0.35
                k.cone(flower, q, o, size * 0.14, size * 0.12)
    else:                                                          # a creeper let down the wall, leaf under leaf
        x, l = 0, size * R.uniform(1.6, 2.8)
        for i in range(8):
            q = Vector(p) + o * 0.3 - up * l * i / 8 + s * math.sin(i * 1.7) * 0.12
            frond(k, R.choice(leaves), q, o, (s * (1 if i % 2 else -1) - up * 0.6).normalized(), size * 0.34, size * 0.12, 0.4)


def supertree(k, near, far, x, y, H, C, T, seed, disc=False, stair=False):
    """A concrete trunk under a living coat from foot to neck, with a skin of purple rods that climbs it and opens into the crown."""
    R = random.Random(seed)
    flare = 0 if stair else 1                                      # (two have a stair wound close round them: a slim foot, and no bed)
    Q = tree_rod(H, C, T, flare)
    top = H * 0.77
    r = lambda z: T * (0.98 + 0.42 * flare * (1 - max(0, min(1, z / (H * 0.6)))) ** 1.5)
    k.lathe(M((0.16, 0.25, 0.16)), [(r(0), -6), (r(0), 0), (r(top), top)], 14, x, y)
    # the coat as it looks from across the garden: lumps of every size, each in its drift's colours
    nz, n = int(top / 0.95), 22
    lump = [[R.uniform(0.02, 0.62) * (1 if 1 < j < nz - 1 else 0.5) for i in range(n)] for j in range(nz + 1)]
    pt = lambda i, j: (*polar(x, y, r(top * j / nz) + lump[j][i % n], TAU * (i + 0.5 * (j % 2)) / n), top * j / nz)
    for j in range(nz):
        for i in range(n):
            a = TAU * (i + 0.5) / n
            leaves, _ = DRIFT_M[drift(a, (j + 0.5) / nz, seed)]
            A, B, C_, D_ = pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)
            o = (math.cos(a), math.sin(a), 0.2)
            for tri in ((A, B, C_), (A, C_, D_)) if (i + j) % 2 else ((A, B, D_), (B, C_, D_)):
                k.face(R.choice(leaves), list(tri), o)
    k.lathe(PALE, [(T * 0.86, H * 0.74), (T * 0.72, H * 0.8), (T * 0.95, H * 0.86)], 14, x, y)
    # and up close: the plants themselves, thick enough to hide the wall, straggling at the top
    for i in range(int(T * H * 8.5)):
        t = R.random()
        z, a = 0.3 + t * (top - 0.3), R.uniform(0, TAU)
        if t > 0.93 and R.random() < 0.4:
            continue
        w = drift(a, z / top, seed)
        o = (math.cos(a), math.sin(a), 0.12)
        planted(near, R, (*polar(x, y, r(z) + 0.3, a), z), o, DRIFTS[w][0], *DRIFT_M[w], R.uniform(0.6, 0.95) if stair and z < 24 else R.uniform(0.95, 1.9))
    # the bed it stands in: a kerb, and bushes, ferns and flowers packed inside it
    bed = T * 1.4 + 3.2
    if not stair:
        k.lathe(PAVE2, [(bed, -6), (bed, 0.45), (bed - 0.4, 0.45), (bed - 0.4, 0.25)], 28, x, y, smooth=False)
        k.face(M((0.2, 0.26, 0.15)), [(*polar(x, y, bed - 0.3, TAU * i / 28), 0.3) for i in range(28)], (0, 0, 1))
    for i in range(0 if stair else int(bed * 9)):
        a, d = R.uniform(0, TAU), R.uniform(T * 1.4 + 0.5, bed - 0.8)
        px, py = polar(x, y, d, a)
        h = lerp(2.2, 0.8, (d - T * 1.4) / 3.2) * R.uniform(0.7, 1.2)
        if i % 2:
            bush(k, R, px, py, 0.1, R.uniform(0.5, 0.95), h, R.choice(GREENS), 6)
        w = R.choice((0, 2, 3, 5, 6, 7))
        o = Vector((math.cos(a) * 0.6, math.sin(a) * 0.6, 1)).normalized()
        planted(near, R, (px, py, 0.3 + h * 0.6), o, 'fern' if DRIFTS[w][0] == 'fern' else 'bromeliad', *DRIFT_M[w], R.uniform(0.9, 1.5))
    # the rods: sixteen stout ones climb all the way, then fork and fork again like antlers, no two alike
    out = lambda z: prof(Q, z)
    Z = [q[0] for q in Q]
    N = 16
    w = TAU / N
    P = lambda a, z, lift=0: (*polar(x, y, out(z), a), z + lift)
    wob = lambda q: R.uniform(-q, q) * w
    for i in range(N):
        a = TAU * i / N
        for za, zb in zip(Z[:7], Z[1:7]):
            k.tube(ROD if i % 2 else ROD2, P(a, za), P(a, zb), 0.09 if zb < H * 0.6 else 0.15, 5)
        for s in (-1, 1):
            b, zb = a + s * w * 0.25 + wob(0.05), lerp(Z[6], Z[7], R.uniform(0.75, 1.1))
            k.tube(ROD, P(a, Z[6]), P(b, zb), 0.15, 5, 0.12)
            for e in (-1, 1):
                c, zc = b + e * w * 0.125 + wob(0.035), lerp(Z[7], Z[8], R.uniform(0.8, 1.25))
                k.tube(ROD if e > 0 else ROD2, P(b, zb), P(c, zc), 0.1, 4, 0.08)
                for g in (-1, 1):
                    d, zd = c + g * w * 0.07 + wob(0.03), lerp(Z[8], H, R.uniform(0.72, 1.0))
                    near.tube(ROD, P(c, zc), P(d, zd), 0.06, 4, 0.045)
                    near.tube(ROD2, P(d, zd), P(d + wob(0.05), min(H, zd + H * 0.012), R.uniform(0.1, 0.5)), 0.04, 3)
                far.tube(ROD2, P(c, zc), P(c, H), 0.1, 3)
                if R.random() < 0.75:                              # a tie across to the next
                    near.tube(ROD2, P(c, zc), P(c + w * 0.25, zc), 0.045, 3)
        # the diagonals of the trunk's skin
        for za, zb in zip(Z[1:6], Z[2:6]):
            near.tube(ROD3, P(a, za), P(a + w, zb), 0.06, 4)
            near.tube(ROD3, P(a + w, za), P(a, zb), 0.06, 4)
    for z, rr, where in ((Z[4], 0.1, k), (Z[5], 0.1, k), (Z[6], 0.11, k), (Z[7], 0.07, k), (lerp(Z[6], Z[7], 0.5), 0.05, near)):
        for i in range(48):
            where.tube(ROD if where is k else ROD2, P(TAU * i / 48, z), P(TAU * (i + 1) / 48, z), rr, 4)
    # the white disc in the crown, lit from inside at night, ribs across it
    dr, dz = C * 0.46, H * 0.885
    k.lathe(PALE, [(T * 0.95, H * 0.84), (dr * 0.94, dz - 0.5), (dr, dz - 0.25), (dr, dz)], 28, x, y, smooth=False)
    k.face(WHITE, [(*polar(x, y, dr, TAU * i / 28), dz) for i in range(28)], (0, 0, 1))
    for i in range(14):
        a = TAU * i / 14
        k.beam(GREENS[4], (*polar(x, y, T * 0.5, a), dz + 0.12), (*polar(x, y, dr, a), dz + 0.12), 0.2, 0.2)
    # lights up in the neck, and at the crown's tips
    k.lathe(glow((1.0, 0.35, 0.8)), [(T * 1.02, H * 0.775), (T * 1.02, H * 0.775 + 0.5)], 14, x, y, smooth=False, top=False)
    k.lathe(glow((0.6, 0.4, 1.0)), [(dr * 0.965, dz - 0.44), (dr * 1.005, dz - 0.27)], 28, x, y, smooth=False, top=False)
    for i in range(32):
        px, py, pz = P(TAU * (i + 0.5) / 32, lerp(Z[8], H, 0.5))
        k.box(glow((1.0, 0.45, 0.85) if i % 2 else (0.55, 0.5, 1.0)), 0.3, 0.3, 0.2, px, py, pz, bottom=True)
    if disc:
        # the tallest carries a terrace: an open-air ring, glass round it, and a room under it
        k.lathe(PALE, [(T * 1.3, H * 0.89), (T * 2.3, H * 0.92), (T * 2.5, H * 0.94)], 28, x, y, smooth=False)
        k.lathe(glass(), [(T * 2.2, H * 0.94), (T * 2.5, H * 0.985)], 28, x, y, smooth=False, top=False)
        k.lathe(PALE, [(T * 2.4, H * 0.985), (C * 0.8, H + 0.1), (C * 0.8, H + 0.5)], 36, x, y, smooth=False)
        k.lathe(glass(), [(C * 0.8, H + 0.5), (C * 0.81, H + 1.7)], 36, x, y, smooth=False, top=False)
        k.lathe(glow((1.0, 0.8, 0.5)), [(C * 0.805, H + 0.15), (C * 0.805, H + 0.4)], 36, x, y, smooth=False, top=False)


def trees(name, D, seed):
    k, near, far = K(name), K(name + '_near'), K(name + '_far')
    for i, (x, y, H, C, T) in enumerate(D['trees']):
        supertree(k, near, far, x, y, H, C, T, seed + i, disc=name == 'grove' and i == 0, stair=any(math.hypot(x - S['x'], y - S['y']) < 1 for S in D.get('stairs', ())))
    return k, near, far


def grove():
    G = DATA['grove']
    k, near, far = trees('grove', G, 10)
    # the Skyway: a yellow walk slung between the two 42 m trees, 22 m up
    gold, under = M((0.93, 0.66, 0.16)), M((0.82, 0.5, 0.12))
    S = G['skyway']
    z, w = S['z'], S['width']
    rings = S['rings']
    gap = lambda p, s: any(abs((p.xy - Vector(r[:2])).length - r[2]) < w / 2 for r in rings)
    L = [(x, y, z) for x, y in S['line']]
    deck(k, L, w, PAVE2, gold, near, gold, 0.45, open_at=gap)
    line = [Vector(p[:2]) for p in L]
    for (x, y, r), st in zip(rings, G['stairs']):
        end = rad(st['a0'] + st['sweep'])
        top = Vector(polar(x, y, st['r1'], end))

        def gate(p, s, x=x, y=y, top=top):                         # open where the walk comes in, and to its stair
            inner = (p.xy - Vector((x, y))).length < r
            return (p.xy - top).length < 1.5 if inner else min((p.xy - q).length for q in line) < w * 0.75
        deck(k, [(*polar(x, y, r, TAU * i / 28), z) for i in range(28)], w - 0.2, PAVE2, gold, near, gold, 0.45, closed=True, open_at=gate)
        spiral(k, st, STEEL, MID, gold, near)
        for i in range(8):                                         # the ring hangs off its tree
            a = TAU * (i + 0.5) / 8
            k.tube(ROD, (*polar(x, y, r + 1.0, a), z - 0.3), (*polar(x, y, 3.6, a), z + 12), 0.07, 4)
            k.tube(ROD3, (*polar(x, y, r, a), z - 0.4), (*polar(x, y, 3.0, a), z - 3), 0.12, 5)
    for i, p in enumerate(L[1:-1]):
        t = rings[0] if i < len(L) * 0.5 else rings[1]
        if i % 2 == 0:
            for s in (-1, 1):
                near.tube(STEEL, (p[0] + s * 0.9, p[1], z), (t[0] + s * 1.5, t[1], z + 15), 0.035, 4)
    for a, b in zip(L, L[1:]):
        for s in (-1, 1):
            d = (Vector(b) - Vector(a)).normalized()
            o = Vector((-d.y, d.x, 0)) * s * (w / 2 - 0.02)
            k.beam(glow((1.0, 0.78, 0.35)), tuple(Vector(a) + o - Vector((0, 0, 0.25))), tuple(Vector(b) + o - Vector((0, 0, 0.25))), 0.1, 0.08)
    near.done(); far.done()
    return k.done()


def golden():
    k, near, far = trees('golden', DATA['golden'], 30)
    near.done(); far.done()
    return k.done()


def silver():
    k, near, far = trees('silver', DATA['silver'], 40)
    near.done(); far.done()
    return k.done()


# ================================================================ the cooled conservatories (2012; Wilkinson Eyre)
def dome_shape(D):
    """The glass shell over an outline, as arches from its one long side to the other: arch(i, v, lift) → a point."""
    P = D['outline']
    a, b = D['west'], D['east']
    n = D['ribs'] * 2
    chain = lambda i, j: [P[(i + q) % len(P)] for q in range(((j - i) % len(P)) + 1)]
    # (the outline runs clockwise or not, as the map has it: one side is read forwards, the other backwards)
    A, B = resample(chain(a, b), n), resample(chain(b, a)[::-1], n)
    e = math.log(0.5) / math.log(D['peak'])

    def arch(i, v, lift=0.0):
        """i: 0 to n along it; v: 0 to 1 from side A over the top to side B; lift: how far outside the glass."""
        i0 = min(n - 1, int(i))
        p, q = Vector(A[i0]).lerp(Vector(A[i0 + 1]), i - i0), Vector(B[i0]).lerp(Vector(B[i0 + 1]), i - i0)
        u = min(1, max(0, i / n))
        h = D['height'] * max(0.0, math.sin(math.pi * u ** e)) ** 0.72
        t = math.pi * v
        c = -math.cos(t)
        c = math.copysign(abs(c) ** 0.86, c)
        m, half = (p + q) / 2, (q - p) / 2
        k = 1 + lift / max(8.0, half.length)
        m2 = m + half * c * k
        return Vector((m2.x, m2.y, D['floor'] + (h + lift) * max(0.0, math.sin(t)) ** 0.8))
    return arch, n


def dome(k, near, D):
    """The shell: glass, its white mullions, the great arches outside it, its foot and its doors."""
    arch, n = dome_shape(D)
    m = 22
    dx, dy = centre(D['door'])
    door = lambda p: p.z < 6 and math.hypot(p.x - dx, p.y - dy) < 7
    tones = [glass((0.56, 0.72, 0.74)), glass((0.62, 0.77, 0.77))]
    cx, cy = centre(D['outline'])
    for i in range(n):
        for j in range(m):
            q = [arch(i, j / m), arch(i + 1, j / m), arch(i + 1, (j + 1) / m), arch(i, (j + 1) / m)]
            c = sum(q, Vector()) / 4
            if door(c):
                continue
            k.face(tones[(i * 3 + j) % 5 == 0], [tuple(p) for p in q], (c.x - cx, c.y - cy, c.z * 1.2))
            # the frames: a fine lattice on the glass, the ribs of it every other bay heavier
            near.tube(WHITE, tuple(q[0]), tuple(q[3]), 0.07, 3)
            near.tube(WHITE, tuple(q[0]), tuple(q[1]), 0.06, 3)
            near.tube(PALE, tuple(q[0]), tuple(q[2]), 0.04, 3)
    for i in range(2, n - 1, 2):                                     # the arches, standing clear of the glass on short struts
        N = 30
        pts = [arch(i, v / N, 1.5) for v in range(N + 1)]
        for a, b in zip(pts, pts[1:]):
            k.tube(WHITE, tuple(a), tuple(b), 0.46, 6)
        for v in range(3, N - 1, 3):
            k.tube(WHITE, tuple(pts[v]), tuple(arch(i, v / N)), 0.13, 4)
        for e in (0, N):
            k.cyl(PALE, 0.9, -5, D['floor'] + 0.5, pts[e].x, pts[e].y, 8)
    O = ccw(D['outline'])
    k.loft(PAVE2, [(shrink(O, -0.5), -6), (shrink(O, -0.5), D['floor'] - 0.02)])
    k.face(PAVE, [(*p, D['floor'] + 0.02) for p in shrink(O, 0.4)], (0, 0, 1))
    k.grid(WHITE, [[(*p, D['floor']) for p in shrink(O, -0.35)], [(*p, D['floor'] + 0.5) for p in shrink(O, -0.2)]])
    # the doors: a white frame standing out of the shell, a step in front of it
    a, b = D['door']
    deg = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    if (Vector((math.sin(rad(deg)), -math.cos(rad(deg)))) @ Vector((dx - cx, dy - cy))) < 0:
        deg += 180
    with k.at(dx, dy, D['floor'], deg):                             # (-y: out of doors)
        for s in (-1, 1):
            k.box(WHITE, 0.6, 9, 5.2, s * 5.6, -0.5, -1)
            k.box(glass(), 0.1, 2.8, 3.6, s * 2.9, -3.4, 0)
        k.box(WHITE, 11.8, 9.6, 0.6, 0, -0.6, 4.2, bottom=True)
        k.box(glow((1.0, 0.86, 0.6)), 9.6, 0.2, 0.25, 0, -5.3, 3.85, bottom=True)
        k.box(PAVE2, 12, 4, 3, 0, -6.5, -3)
        k.box(PAVE2, 12, 1.2, 3, 0, -9, -3.3)
    return arch, n


def flower_dome():
    k, near = K('flower'), K('flower_near')
    D = DATA['flower']
    dome(k, near, D)
    R = random.Random(3)
    Z = D['floor']
    O = [Vector(p) for p in ccw(D['outline'])]

    def room(x, y):
        """How far inside the outline (x, y) is (less than nothing: outside)."""
        best, inside = 1e9, False
        for p, q in zip(O, O[1:] + O[:1]):
            e = q - p
            t = max(0, min(1, (Vector((x, y)) - p).dot(e) / e.length_squared))
            best = min(best, (p + e * t - Vector((x, y))).length)
            if (p.y > y) != (q.y > y) and x < (q.x - p.x) * (y - p.y) / (q.y - p.y) + p.x:
                inside = not inside
        return best if inside else -best
    # the Flower Field: a long bed in the middle in sweeps of colour, a path all round it, and planted banks up to the glass
    soil = M((0.33, 0.26, 0.2))
    fx, fy, fa, fb = -14, 6, 38, 17
    E = lambda s, n=40: [(fx + fa * s * math.cos(TAU * i / n) + 3 * s * math.sin(TAU * i / n * 2), fy + fb * s * math.sin(TAU * i / n)) for i in range(n)]
    k.loft(STONE, [(E(1.02), Z - 0.1), (E(1.02), Z + 0.35)], top=False)
    k.face(soil, [(*p, Z + 0.3) for p in E(1.0)], (0, 0, 1))
    for i in range(1150):
        a, t = R.uniform(0, TAU), math.sqrt(R.uniform(0, 1)) * 0.96
        x, y = fx + fa * t * math.cos(a) + 3 * t * math.sin(a * 2), fy + fb * t * math.sin(a)
        band = int((x * 0.11 + math.sin(y * 0.2) * 1.2 + 40) % 5)
        m = BLOOMS[band]
        tuft(k, R, (x, y, Z + 0.22), (0, 0, 1), R.uniform(0.35, 0.6), R.choice(GREENS), 4)
        blossom(k, near, R, x, y, Z + 0.25, m)
    for i in range(420):
        x, y = R.uniform(-80, 76), R.uniform(-48, 54)
        d = room(x, y)
        g = math.hypot((x - fx) / (fa + 7), (y - fy) / (fb + 7))
        if 2.4 < d < 11 and g > 1 and math.hypot(x - 65, y + 31) > 17:
            r = R.uniform(0.7, 1.7)
            bush(k, R, x, y, Z - 0.1, r, r * R.uniform(0.8, 1.5), R.choice(GREENS + GREENS + BLOOMS[:3]), 7)
    # the baobabs: swollen grey trunks with a small crown of bare-looking branches
    bark, bark2 = M((0.56, 0.5, 0.44)), M((0.48, 0.42, 0.37))
    for x, y, h, r in D['baobabs']:
        k.lathe(bark, [(r * 1.15, Z - 0.3), (r, Z + 0.6), (r * 1.06, Z + h * 0.3), (r * 0.8, Z + h * 0.62), (r * 0.42, Z + h * 0.8), (r * 0.2, Z + h * 0.84)], 14, x, y)
        for i in range(9):
            a = TAU * i / 9 + R.uniform(-0.2, 0.2)
            p = Vector((*polar(x, y, r * 0.3, a), Z + h * 0.76))
            q = Vector((*polar(x, y, r * 1.5, a), Z + h * R.uniform(0.92, 1.05)))
            k.tube(bark2, tuple(p), tuple(q), r * 0.16, 5, r * 0.07)
            for e in range(3):
                s = q + Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(0.2, 1))) * r * 0.5
                k.tube(bark2, tuple(q), tuple(s), r * 0.06, 4, 0.03)
                bush(k, R, s.x, s.y, s.z - 0.3, r * 0.42, r * 0.5, GREENS[1 + e % 2], 6)
    # date palms and olives
    for x, y, h in D['palms']:
        palm(k, R, x, y, Z, h)
    for x, y in D['olives']:
        k.tube(bark2, (x, y, Z - 0.2), (x + 0.3, y, Z + 2.2), 0.4, 6, 0.2)
        for e in range(6):
            a = TAU * e / 6
            bush(k, R, x + 0.3 + 1.1 * math.cos(a), y + 1.1 * math.sin(a), Z + 1.9 + (e % 2) * 0.7, 1.15, 1.5, M((0.43, 0.5, 0.36)) if e % 2 else M((0.36, 0.44, 0.31)), 7)
    lamps(k, [(x, y) for x, y in D['lamps']], Z)
    near.done()
    return k.done()


def lamps(k, P, z):
    for x, y in P:
        k.tube(DARK, (x, y, z), (x, y, z + 3.2), 0.06, 5)
        k.lathe(glow((1.0, 0.85, 0.6)), [(0.14, z + 3.2), (0.24, z + 3.35), (0.24, z + 3.7), (0.05, z + 3.85)], 8, x, y)


def cloud_forest():
    k, near = K('cloud'), K('cloud_near')
    D = DATA['cloud']
    dome(k, near, D)
    R = random.Random(5)
    Z, Hh, W = D['floor'], D['hill'], D['walk']
    x0, y0, top = Hh['x'], Hh['y'], Hh['top']
    # Cloud Mountain: 35 m of planted rock, drawn in and out as it climbs
    n = 40
    rk = [M((0.3, 0.33, 0.3)), M((0.25, 0.3, 0.27))]
    rad_ = lambda z, a: lerp(Hh['r'], Hh['r1'], (z - Z) / (top - Z)) * (1 + 0.045 * math.sin(a * 5 + z * 0.35) + 0.035 * math.sin(a * 9 - z * 0.8)) - 0.9
    zs = [Z - 0.3 + (top - Z + 0.3) * i / 14 for i in range(15)]
    fall = lambda a: abs((a - math.pi + math.pi) % TAU - math.pi) < 0.26     # where the water comes down: to the west, over the doors
    for za, zb in zip(zs, zs[1:]):
        for i in range(n):
            a, b = TAU * i / n, TAU * (i + 1) / n
            wet = fall((a + b) / 2)
            m = rk[0] if wet else R.choice(GREENS[:4] + [rk[0]])
            k.face(m, [(*polar(x0, y0, rad_(za, a), a), za), (*polar(x0, y0, rad_(za, b), b), za), (*polar(x0, y0, rad_(zb, b), b), zb), (*polar(x0, y0, rad_(zb, a), a), zb)], (math.cos(a), math.sin(a), 0), smooth=False)
            if wet:
                for s in range(3):
                    u = lerp(a, b, (s + 0.2) / 3), lerp(a, b, (s + 0.75) / 3)
                    k.face(glow((0.72, 0.9, 0.95)) if (i + s) % 3 == 0 else M((0.78, 0.9, 0.93)), [(*polar(x0, y0, rad_(za, a) + 0.5, u[0]), za), (*polar(x0, y0, rad_(za, a) + 0.5, u[1]), za), (*polar(x0, y0, rad_(zb, a) + 0.5, u[1]), zb), (*polar(x0, y0, rad_(zb, a) + 0.5, u[0]), zb)], (-1, 0, 0))
    k.face(PAVE2, [(*polar(x0, y0, rad_(top, TAU * i / n), TAU * i / n), top) for i in range(n)], (0, 0, 1))
    for i in range(2300):
        z, a = R.uniform(Z, top), R.uniform(0, TAU)
        if fall(a):
            continue
        m = R.choice(BLOOMS) if R.random() < 0.16 else R.choice(GREENS)
        tuft(k, R, (*polar(x0, y0, rad_(z, a) - 0.05, a), z), (math.cos(a), math.sin(a), 0.3), R.uniform(0.6, 1.25), m)
    k.lathe(PAVE2, [(9, top - 0.4), (10.6, top - 0.4), (10.6, top + 0.01)], 36, x0, y0, smooth=False)
    end = rad(W['a0'] + W['sweep'])
    for i in range(24):
        a, b = TAU * i / 24, TAU * (i + 1) / 24
        if math.cos((a + b) / 2 - end) < 0.97:
            k.face(glass(), [(*polar(x0, y0, 10.5, a), top), (*polar(x0, y0, 10.5, b), top), (*polar(x0, y0, 10.5, b), top + 1.1), (*polar(x0, y0, 10.5, a), top + 1.1)], (math.cos(a), math.sin(a), 0))
            near.tube(WHITE, (*polar(x0, y0, 10.5, a), top + 1.12), (*polar(x0, y0, 10.5, b), top + 1.12), 0.05, 4)
    # the Lost World on its top: a pool, and pitcher plants round it
    k.face(WATER, [(*polar(x0, y0, 4.2, TAU * i / 20), top + 0.08) for i in range(20)], (0, 0, 1))
    k.lathe(STONE, [(4.6, top), (4.6, top + 0.35), (4.1, top + 0.35)], 20, x0, y0, smooth=False, top=False)
    for i in range(120):
        a, d = R.uniform(0, TAU), R.uniform(4.7, 5.9)
        tuft(k, R, (*polar(x0, y0, d, a), top), (0, 0, 1), R.uniform(0.5, 1.0), R.choice(GREENS + BLOOMS[:3]), 5)
    # the walk round it, from the floor to the top
    spiral(k, W, PAVE, GREY, WHITE, near, ramp=True)
    nb = round((W['z1'] - W['z0']) / 0.14)
    for i in range(4, nb - 6, 9):
        t = i / nb
        a, z = rad(W['a0'] + W['sweep'] * t), lerp(W['z0'], W['z1'], t)
        k.tube(WHITE, (*polar(x0, y0, lerp(*W['r1'], t) - 0.3, a), z - 0.3), (*polar(x0, y0, lerp(*W['r0'], t) - 1.6, a), z - 3.4), 0.16, 5)
    # the pool it falls into, and the forest floor
    k.face(WATER, [(x0 - 21 + 5.5 * math.cos(a), y0 + 9 * math.sin(a), Z + 0.1) for a in (TAU * i / 24 for i in range(24))], (0, 0, 1))
    O = ccw(D['outline'])
    ring_ = resample(shrink(O, 4.2), 110, True)
    for i, (x, y) in enumerate(ring_):
        if math.hypot(x + 46, y - 12) > 13:
            r = R.uniform(1.0, 2.1)
            bush(k, R, x + R.uniform(-1, 1), y + R.uniform(-1, 1), Z - 0.1, r, r * R.uniform(0.9, 1.9), R.choice(GREENS + BLOOMS[:1]), 7)
    for i in range(0, 110, 9):
        x, y = resample(shrink(O, 6.5), 110, True)[i]
        if math.hypot(x + 46, y - 12) > 14:
            palm(k, R, x, y, Z, R.uniform(6, 11))
    lamps(k, [(-34, 6), (-30, 22), (-22, -24), (2, 30), (30, 14), (38, -14), (24, -36), (-2, -36)], Z)
    near.done()
    return k.done()


# ================================================================ the Helix Bridge (2010; Cox, Architects 61 and Arup)
def helix():
    k, near, far = K('helix'), K('helix_near'), K('helix_far')
    D = DATA['helix']
    L = resample(D['line'], 96)
    n = len(L) - 1
    z = lambda t: lerp(D['ends'][0], D['ends'][1], t) + (D['crown'] - 4.1) * math.sin(math.pi * t) ** 0.7
    P = [Vector((*p, z(i / n))) for i, p in enumerate(L)]
    tan = [(P[min(n, i + 1)] - P[max(0, i - 1)]).normalized() for i in range(n + 1)]
    side = [Vector((t.y, -t.x, 0)).normalized() for t in tan]

    def on(s, r, a):
        """A point r out from the bridge's axis, turned a round it, s (0 to n) along."""
        i = min(n - 1, int(s))
        f = s - i
        c, d = P[i].lerp(P[i + 1], f), side[i].lerp(side[i + 1], f)
        return c + Vector((0, 0, 2.6)) + d * r * math.cos(a) + Vector((0, 0, r * math.sin(a)))
    pods = []
    for t in D['pods']:
        i = round(t * n)
        pods.append(P[i] + side[i] * (D['width'] / 2 + 3.0) * (-1 if side[i].x > 0 else 1))
    deck(k, [tuple(p) for p in P], D['width'], PAVE2, MID, near, STEEL, 0.45, open_at=lambda p, s: any((p - c).length < 4.6 for c in pods))
    steel, steel2 = M((0.7, 0.72, 0.73)), M((0.58, 0.61, 0.63))
    # two spirals of stainless tube, wound opposite ways: six tubes 10.8 m across outside, five 9.4 m inside
    N = 420
    turns = 7.0
    for m, r, c, way in ((6, 5.4, steel, 1), (5, 4.7, steel2, -1)):
        for j in range(m):
            pts = [on(n * i / N, r, way * TAU * (turns * i / N) + TAU * j / m) for i in range(N + 1)]
            for i in range(0, N, 2):
                k.tube(c, tuple(pts[i]), tuple(pts[i + 2]), 0.137, 5)
    for i in range(1, 44):                                           # the hoops between the two, a short strut from each tube to them
        t = i / 44
        for j in range(20):
            a, b = TAU * j / 20, TAU * (j + 1) / 20
            near.tube(steel2, tuple(on(n * t, 5.05, a)), tuple(on(n * t, 5.05, b)), 0.07, 4)
        for m, r, way in ((6, 5.4, 1), (5, 4.7, -1)):
            for j in range(m):
                a = way * TAU * turns * t + TAU * j / m
                near.tube(steel2, tuple(on(n * t, r, a)), tuple(on(n * t, 5.05, a)), 0.06, 4)
        # its lights, red and green by turns in the letters of DNA, hung from the hoops
        for a, c in ((0.9, (1.0, 0.35, 0.55)), (2.24, (0.4, 0.95, 0.7))):
            p = on(n * t, 4.86, a)
            k.box(glow(c), 0.3, 0.3, 0.16, p.x, p.y, p.z, bottom=True)
    # canopies of glass and mesh over parts of it
    for i in range(6, n - 6):
        if (i // 7) % 2:
            continue
        for j in range(5):
            a, b = 0.65 + j * 0.37, 0.65 + (j + 1) * 0.37
            q = [on(i, 4.62, a), on(i + 1, 4.62, a), on(i + 1, 4.62, b), on(i, 4.62, b)]
            k.face(glass() if (i + j) % 3 else STEEL, [tuple(p) for p in q], (0, 0, 1), both=True)
    for t, c in zip(D['pods'], pods):                                # four decks over the bay, where its piers stand
        i = round(t * n)
        poly = circle(5.2, 24, 0, (c.x, c.y))
        k.prism(STEEL, poly, c.z - 0.6, c.z - 0.02, bottom=True)
        k.face(PAVE, [(*p, c.z + 0.01) for p in circle(5.1, 24, 0, (c.x, c.y))], (0, 0, 1))
        for a, b in zip(poly, poly[1:] + poly[:1]):
            m = (Vector(a) + Vector(b)) / 2
            if (m - P[i].xy).length > D['width'] / 2 + 1.2:
                k.face(glass(), [(*a, c.z), (*b, c.z), (*b, c.z + 1.1), (*a, c.z + 1.1)], (m.x - c.x, m.y - c.y, 0))
                near.tube(STEEL, (*a, c.z + 1.12), (*b, c.z + 1.12), 0.05, 4)
        for s in (-1, 1):                                            # splayed legs into the water
            for e in (-1, 1):
                k.tube(STEEL, tuple(P[i] + side[i] * s * 0.8 + tan[i] * e * 0.8 - Vector((0, 0, 9 + c.z))), tuple(P[i] + side[i] * s * 3.2 + tan[i] * e * 2.6 - Vector((0, 0, 0.5))), 0.42, 8, 0.3)
        k.lathe(PALE, [(3.2, -9), (3.2, 0.6), (2.6, 1.1)], 16, P[i].x, P[i].y, smooth=False)
    for i in (0, n):                                                 # abutments, down into the quays
        s = -1 if i == 0 else 1
        a = P[i]
        with k.at(a.x, a.y, 0, math.degrees(math.atan2(tan[i].y, tan[i].x))):
            k.box(PAVE2, 9, D['width'] + 1.5, a.z + 8 - 0.03, s * 4, 0, -8)
    near.done(); far.done()
    return k.done()


# ================================================================ the ArtScience Museum (2011; Safdie Architects, Arup)
def artscience():
    """Ten petals 36 degrees apart round a basin with a hole in it, on a lattice drum and ten raking columns. After the
    engineers' section and description (The Arup Journal 1/2012, pp48-51): the top, the underside and the sides of every
    petal are parts of flattened spheres, round on plan about the museum's own axis; the tallest reaches 62 m, the lowest
    34, and they go down clockwise from it. The curves below were read off that section."""
    k, near = K('artscience'), K('artscience_near')
    D = DATA['artscience']
    skin, skin2, seam, metal, metal2 = M((0.87, 0.87, 0.85)), M((0.83, 0.83, 0.82)), M((0.66, 0.67, 0.67)), M((0.6, 0.62, 0.64)), M((0.54, 0.56, 0.59))
    pane, mull = M((0.2, 0.3, 0.34)), M((0.9, 0.9, 0.88))
    mx, my = D['middle']
    FOOT, RIM, S18 = 11.2, 12.0, math.tan(rad(18))
    N, Q = 26, 8
    with k.at(mx, my), near.at(mx, my):
        for deg, h in D['petals']:
            tall = (h - 34) / 28                                        # 0 the lowest petal, 1 the tallest
            # the underside: a spheroid Ro across, widest at zc
            Ro, zc, B = lerp(33.5, 47, tall), lerp(40, 50, tall), lerp(33.5, 42.1, tall)
            ro = lambda z: Ro * math.sqrt(max(0, 1 - ((zc - z) / B) ** 2))
            # the top: another, its lowest point over the museum's axis
            Ri, C = lerp(40, 42.3, tall), lerp(29, 34, tall)
            zi = lambda q: 26 + C * (1 - math.cos(q))
            qe = math.acos(max(-1, 1 - (h - 26) / C))
            q0 = math.asin(RIM / Ri)
            ze = h - lerp(4.3, 0.3, tall)                                # (the cut at its tip: slanting on the low ones, level on the high)
            under = even([(ro(z), z) for z in (lerp(FOOT, ze, i / 80) for i in range(81))], N)
            over = even([(Ri * math.sin(q), zi(q)) for q in (lerp(q0, qe, i / 80) for i in range(81))], N)
            # how far it spreads either side: its whole tenth of the circle low down, and from where the petals part, in
            # by a curve to the tip (23 m across at its widest and 13 at the tip)
            part = lerp(16.5, 23.0, tall)
            tip = lerp(5.9, 6.7, tall)

            def half(r, z):
                full = r * S18 * 0.995
                if z <= part:
                    return full
                t = (z - part) / (h - part)
                return min(full, lerp(min(ro(part) * S18, 11.9), tip, t ** lerp(0.9, 1.25, tall)))
            W = [half(r, z) for r, z in under]
            row = lambda r, z, w: [(r * math.cos(a), r * math.sin(a), z) for a in (math.asin(min(0.99, w / r)) * (2 * q / Q - 1) for q in range(Q + 1))]
            lo = [row(r, z, w) for (r, z), w in zip(under, W)]
            hi = [row(r, z, min(w, r * S18 * 0.995)) for (r, z), w in zip(over, W)]
            with k.at(deg=deg), near.at(deg=deg):
                k.grid(skin, lo, closed=False, smooth=True)
                k.grid(skin2, [r[::-1] for r in hi], closed=False, smooth=True)
                for e, s_ in ((0, -1), (Q, 1)):                          # its two sides, in panels of bead-blasted steel
                    for i in range(N):
                        a, b, c, d = lo[i][e], lo[i + 1][e], hi[i + 1][e], hi[i][e]
                        m = metal if i % 2 else metal2
                        k.face(m, [a, b, c, d], (0, s_, 0))
                        if i % 2 == 0 and i > 6:
                            near.tube(seam, a, d, 0.05, 3)
                # the window in its tip: a white frame, dark glass set back in it, four mullions
                A, E = [Vector(p) for p in lo[-1]], [Vector(p) for p in hi[-1]]
                for q in range(Q):
                    f0, f1 = (q / Q), ((q + 1) / Q)
                    k.face(mull, [tuple(A[q]), tuple(A[q + 1]), tuple(E[q + 1]), tuple(E[q])], (1, 0, 0.6))
                    if 0 < q < Q - 1:
                        n_ = Vector((1, 0, lerp(0.8, 3, tall))).normalized() * 0.12
                        k.face(pane, [tuple(p + n_) for p in (A[q].lerp(E[q], 0.14), A[q + 1].lerp(E[q + 1], 0.14), E[q + 1].lerp(A[q + 1], 0.14), E[q].lerp(A[q], 0.14))], tuple(n_))
                        k.beam(mull, tuple(A[q] + n_), tuple(E[q] + n_), 0.16, 0.16)
                for P in (A, E):
                    for a, b in zip(P, P[1:]):
                        k.beam(mull, tuple(a), tuple(b), 0.5, 0.5)
                for a, b in ((A[0], E[0]), (A[-1], E[-1])):
                    k.beam(mull, tuple(a), tuple(b), 0.5, 0.5)
                # the lines where its panels meet: along it, and round it every few metres
                for i in range(4, N, 4):
                    for a, b in zip(lo[i], lo[i][1:]):
                        near.tube(seam, a, b, 0.035, 3)
                for i in range(6, N):
                    near.tube(seam, lo[i][Q // 2], lo[min(N, i + 1)][Q // 2], 0.03, 3)
                if h == max(p[1] for p in D['petals']):                  # the one picture window low on the tallest, in its deep white box
                    z = 26.5
                    with k.at(ro(z) + 0.2, 2.4, z - 2):
                        k.box(mull, 3.0, 6.4, 4.4, 0, 0, 0, bottom=True)
                        k.box(pane, 0.1, 5.2, 3.2, 1.52, 0, 0.6, bottom=True)
                # the raking column under it, a flat dark blade from the pond up to the ring all the petals start from
                for (r0, z0), (r1, z1) in (((13.2, -6), (17.6, FOOT + 0.6)),):
                    k.face(DARK, [(r0 + 0.75, -1.15, z0), (r0 + 0.75, 1.15, z0), (r1 + 0.6, 0.95, z1), (r1 + 0.6, -0.95, z1)], (1, 0, 0))
                    k.face(DARK, [(r0 - 0.75, -1.15, z0), (r0 - 0.75, 1.15, z0), (r1 - 0.6, 0.95, z1), (r1 - 0.6, -0.95, z1)], (-1, 0, 0))
                    for s_ in (-1, 1):
                        k.face(MID, [(r0 - 0.75, s_ * 1.15, z0), (r0 + 0.75, s_ * 1.15, z0), (r1 + 0.6, s_ * 0.95, z1), (r1 - 0.6, s_ * 0.95, z1)], (0, s_, 0))
        r0 = 33.5 * math.sqrt(1 - ((40 - FOOT) / 33.5) ** 2)
        # underneath: a flat ring, lit from the pond, between the petals' feet and the lattice
        flat = lambda m, a, b, z, up, n=60: [k.face(m, [(a * math.cos(t), a * math.sin(t), z), (b * math.cos(t), b * math.sin(t), z), (b * math.cos(u), b * math.sin(u), z), (a * math.cos(u), a * math.sin(u), z)], (0, 0, up)) for t, u in ((TAU * i / n, TAU * (i + 1) / n) for i in range(n))]
        flat(skin, 9.4, r0 + 0.1, FOOT + 0.02, -1)
        k.lathe(glow((1.0, 0.78, 0.5)), [(r0 - 1.2, FOOT - 0.12), (r0 - 1.2, FOOT + 0.05)], 50, smooth=False, top=False)
        k.lathe(glow((1.0, 0.78, 0.5)), [(10.2, FOOT - 0.14), (10.2, FOOT + 0.05)], 50, smooth=False, top=False)
        # the lattice: straight white tubes leaning both ways, which draw a drum with a waist; water falls down its middle
        for i in range(22):
            for w in (-1, 1):
                a, b = TAU * i / 22, TAU * (i / 22 + w * 0.11)
                k.tube(WHITE, (9.9 * math.cos(a), 9.9 * math.sin(a), -2), (9.9 * math.cos(b), 9.9 * math.sin(b), FOOT + 0.1), 0.2, 6)
        k.lathe(glass((0.5, 0.66, 0.7)), [(8.6, 0), (8.6, FOOT)], 30, smooth=False, top=False)
        k.lathe(M((0.74, 0.88, 0.94)), [(0.75, 0.2), (0.6, 24)], 10, top=False)
        k.lathe(WATER, [(5.5, 0), (5.5, 0.3)], 30)
        # the basin of the roof: the petals run into a white ring, inside it the dish that sends the rain down the hole
        flat(skin2, 9.2, RIM + 0.15, 27.37, 1)
        for i in range(50):
            a0, a1 = TAU * i / 50, TAU * (i + 1) / 50
            for (ra, za), (rb, zb) in zip([(2.6, 23.7), (4.2, 24.5), (6.4, 25.6), (9.2, 27.0)], [(4.2, 24.5), (6.4, 25.6), (9.2, 27.0), (9.2, 27.37)]):
                k.face(skin, [(ra * math.cos(a0), ra * math.sin(a0), za), (rb * math.cos(a0), rb * math.sin(a0), zb), (rb * math.cos(a1), rb * math.sin(a1), zb), (ra * math.cos(a1), ra * math.sin(a1), za)], (-math.cos(a0) * 0.5, -math.sin(a0) * 0.5, 1))
        flat(pane, 0, 2.6, 23.72, 1, 24)
        k.lathe(seam, [(9.25, 27.37), (9.25, 27.62)], 50, smooth=False, top=False)
        # the way in: a faceted pavilion of glass leaning out from under the petals, and the glazed lift beside the drum
        with k.at(deg=D['door']), near.at(deg=D['door']):
            base, roof_ = [(16, -8), (33, -10.5), (36.5, 2), (31, 9.5), (16, 8)], [(15, -7), (36, -8), (38, 2.5), (30, 11.5), (15, 9)]
            hz = [10.4, 8.2, 7.2, 8.6, 10.4]
            for a in range(5):
                b = (a + 1) % 5
                P = [Vector((*base[a], 0)), Vector((*base[b], 0)), Vector((*roof_[b], hz[b])), Vector((*roof_[a], hz[a]))]
                mid = (P[0] + P[1]) / 2 - Vector((25, 0, 0))
                if a != 4:
                    k.face(glass((0.42, 0.6, 0.64)), [tuple(p) for p in P], tuple(mid))
                    n_ = 7
                    for i in range(n_ + 1):
                        k.tube(PALE, tuple(P[0].lerp(P[1], i / n_)), tuple(P[3].lerp(P[2], i / n_)), 0.09, 4)
                    for v in (0.33, 0.66, 1.0):
                        k.tube(PALE, tuple(P[0].lerp(P[3], v)), tuple(P[1].lerp(P[2], v)), 0.09, 4)
            top_ = [(*p, z) for p, z in zip(roof_, hz)]
            for a, b, c in ((0, 1, 2), (0, 2, 3), (0, 3, 4)):
                k.face(glass((0.42, 0.6, 0.64)), [top_[a], top_[b], top_[c]], (0, 0, 1))
                k.tube(PALE, top_[a], top_[c], 0.12, 4)
            k.face(PAVE, [(*p, 0.12) for p in base], (0, 0, 1))
            k.box(glow((1.0, 0.86, 0.62)), 0.3, 6, 0.3, 33.5, -3, 5.2, bottom=True)
        # two white open stairs down from the galleries
        for deg in D['stairs']:
            with k.at(deg=deg):
                x = 22.5
                top = 14.0
                k.tube(WHITE, (x, 0, -4), (x, 0, top), 0.35, 8)
                for i in range(int(top / 1.75)):
                    z = 1.4 + i * 1.75
                    k.box(WHITE, 4.6, 2.5, 0.22, x, (0.9 if i % 2 else -0.9), z, bottom=True)
                    k.box(WHITE, 4.6, 0.12, 1.1, x, (2.1 if i % 2 else -2.1), z)
                    for e in (-1, 1):
                        k.box(WHITE, 0.12, 2.5, 1.1, x + e * 2.25, (0.9 if i % 2 else -0.9), z)
                        k.beam(WHITE, (x + e * 1.6, -1.6, z + (0 if i % 2 else 0.1)), (x + e * 1.6, 1.6, z + (1.75 if i % 2 == 0 else -1.6)), 1.1, 0.2)
        # the lily pond it stands in, with the way across to the doors
        k.lathe(PALE, [(37.5, -6), (37.5, 0.12), (36.8, 0.12)], 72, smooth=False, top=False)
        k.face(M((0.16, 0.27, 0.28)), [(36.9 * math.cos(TAU * i / 72), 36.9 * math.sin(TAU * i / 72), 0.06) for i in range(72)], (0, 0, 1))
        Rn = random.Random(2)
        for i in range(620):
            a, r = Rn.uniform(0, TAU), math.sqrt(Rn.uniform(0.1, 0.96)) * 36.5
            if abs((a - rad(D['door']) + math.pi) % TAU - math.pi) * r < 11:
                continue
            x, y, w = r * math.cos(a), r * math.sin(a), Rn.uniform(0.45, 0.95)
            k.face(Rn.choice(GREENS[1:4]), [(*polar(x, y, w, TAU * q / 7 + a), 0.1 + (i % 5) * 0.006) for q in range(7)], (0, 0, 1))
            if i % 6 == 0:
                tuft(k, Rn, (x, y, 0.14), (0, 0, 1), 0.5, BLOOMS[i // 6 % 2 * 4], 5)
    # the promenade's canopies: a thin white roof of slats on a beam, its posts down the middle
    for P in D['canopies']:
        n = len(P) // 2
        A, E = (P[:2], [P[3], P[2]]) if len(P) == 4 else ([P[0], P[7], P[6], P[5]], [P[1], P[2], P[3], P[4]]) if P[0][0] > 20 else (P[:4], P[:3:-1])
        k.prism(WHITE, P, 3.55, 3.7)
        m = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(A, E)]
        for a, b in zip(m, m[1:]):
            k.beam(PALE, (*a, 3.4), (*b, 3.4), 0.35, 0.35)
        for a, b in zip(zip(A, E), zip(A[1:], E[1:])):
            for i in range(9):
                t = (i + 0.5) / 9
                p, q = [(lerp(a[s][0], b[s][0], t), lerp(a[s][1], b[s][1], t), 3.78) for s in (0, 1)]
                near.beam(PALE, p, q, 0.16, 0.16)
                if i == 4:
                    c = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                    k.tube(WHITE, (*c, -1), (*c, 3.5), 0.2, 8)
    near.done()
    return k.done()


def even(P, n):
    """n + 1 points evenly along a curve."""
    return resample(P, n)


# ================================================================ the Esplanade (2002; DP Architects, Michael Wilford): "the durians"
def esplanade():
    k, near = K('esplanade'), K('esplanade_near')
    D = DATA['esplanade']
    wall, trim, pane = M((0.66, 0.58, 0.5)), M((0.56, 0.49, 0.43)), M((0.3, 0.42, 0.46))
    alu, alu2, alu3 = M((0.72, 0.72, 0.68)), M((0.6, 0.61, 0.58)), M((0.82, 0.81, 0.76))
    base = ccw(D['base'])
    Zb = 10.0
    k.loft(wall, [(base, -11), (base, Zb)], top=False)
    k.grid(trim, [[(*p, Zb - 0.9) for p in shrink(base, -0.5)], [(*p, Zb + 0.5) for p in shrink(base, -0.5)]])
    fill(k, M((0.52, 0.5, 0.46)), base, Zb)
    for p, q in zip(base, base[1:] + base[:1]):                       # shopfronts and terraces along its foot
        a, b = Vector(p), Vector(q)
        L = (b - a).length
        if L < 2.5:
            continue
        t = (b - a) / L
        o = Vector((t.y, -t.x))
        m = max(1, round(L / 4.2))
        for i in range(m):
            for z0, z1, mm in ((0.3, 3.9, pane), (5.2, 8.6, pane)):
                u, v = a + t * L * (i + 0.1) / m + o * 0.08, a + t * L * (i + 0.9) / m + o * 0.08
                k.face(mm, [(u.x, u.y, z0), (v.x, v.y, z0), (v.x, v.y, z1), (u.x, u.y, z1)], (o.x, o.y, 0))
            u, v = a + t * L * (i + 0.1) / m + o * 0.14, a + t * L * (i + 0.9) / m + o * 0.14
            k.face(glow((1.0, 0.82, 0.52)), [(u.x, u.y, 3.4), (v.x, v.y, 3.4), (v.x, v.y, 3.8), (u.x, u.y, 3.8)], (o.x, o.y, 0))
    R = random.Random(8)
    for name, H in (('hall', 32.0), ('theatre', 32.0)):
        O = resample(ccw(D[name]), 64, True)
        c = Vector(centre(O))
        N = 15
        # the shell: the outline drawn in as it climbs, rounder towards the top
        mean = sum((Vector(p) - c).length for p in O) / len(O)

        def at(i, v, lift=0.0):
            p = Vector(O[i % 64]) - c
            s = math.cos(v * math.pi / 2) ** 0.62
            rnd = p.normalized() * mean
            p = p.lerp(rnd, v * 0.5) * (s + lift / mean)
            return Vector((c.x + p.x, c.y + p.y, 2.0 + (H - 2.0 + lift) * math.sin(v * math.pi / 2) ** 0.9))
        k.loft(M((0.3, 0.34, 0.36)), [(ccw(D[name]), -11), ([tuple(at(i, 0).xy) for i in range(64)], 2.0)], top=False)
        for j in range(N):
            v0, v1 = j / N * 0.985, (j + 1) / N * 0.985
            k.grid(pane, [[tuple(at(i, v0)) for i in range(64)], [tuple(at(i, v1)) for i in range(64)]])
            step = 1 if j < 10 else 2 if j < 13 else 4
            for i in range(0, 64, step):
                # a hood over each pane: a bent triangle of aluminium, its point thrown out and down; they open wider
                # on the sides that take the low sun (east and west) and lie nearly flat to the north and south
                a, b, t0, t1 = at(i, v0), at(i + step, v0), at(i, v1), at(i + step, v1)
                n = (at(i, (v0 + v1) / 2, 1) - at(i, (v0 + v1) / 2)).normalized()
                face = abs(n.x)
                out = 0.5 + 2.0 * face * (1 - 0.35 * j / N)
                tip = (a + b) / 2 * 0.6 + (t0 + t1) / 2 * 0.4 + n * out
                m1, m2 = (alu, alu2) if (i + j) % 2 else (alu3, alu)
                k.face(m1, [tuple(t0), tuple(tip), tuple(t0.lerp(t1, 0.5))], tuple(n + Vector((0, 0, 0.4))), both=True)
                k.face(m2, [tuple(t1), tuple(tip), tuple(t0.lerp(t1, 0.5))], tuple(n + Vector((0, 0, 0.4))), both=True)
                k.face(m2, [tuple(a.lerp(t0, 0.5)), tuple(tip), tuple(t0)], tuple(n), both=True)
                k.face(m1, [tuple(b.lerp(t1, 0.5)), tuple(tip), tuple(t1)], tuple(n), both=True)
                if (i * 3 + j * 5) % 11 == 0 and j < 9:
                    q = (a + b + t0 + t1) / 4 + n * 0.12
                    u = (b - a) * 0.3
                    k.face(glow((1.0, 0.78, 0.45)), [tuple(q - u - Vector((0, 0, 0.3))), tuple(q + u - Vector((0, 0, 0.3))), tuple(q + u + Vector((0, 0, 0.3))), tuple(q - u + Vector((0, 0, 0.3)))], tuple(n))
        k.lathe(alu, [(3.0, H - 0.6), (2.2, H + 0.25), (0.05, H + 0.6)], 16, c.x, c.y)
        # the ring of glass it sits in
        for i in range(0, 64, 2):
            p = at(i, 0, 1.4)
            near.tube(PALE, (p.x, p.y, 1), (at(i, 0.1).x, at(i, 0.1).y, at(i, 0.1).z), 0.1, 4)
    near.done()
    return k.done()


def fill(k, m, poly, z):
    """A flat roof over any outline, hollows and all."""
    from mathutils.geometry import tessellate_polygon
    for t in tessellate_polygon([[Vector((*p, 0)) for p in poly]]):
        k.face(m, [(*poly[i], z) for i in t], (0, 0, 1))


NAMES = ('AURELIA', 'MERIDIAN', 'NOOR & CO', 'KESTREL', 'PAPER CRANE', 'LUMEN', 'ORCHID ROW', 'HALCYON', 'TIDE', 'SABLE', 'VERMILION', 'ATELIER NINE', 'KOPI HOUSE', 'MOONCAKE', 'GILT', 'NORTHLIGHT', 'SILK ROAD', 'PERANAKAN')  # shops of our own: no real makes


def words(k, m, s, size, p, right, up):
    """Raised letters in the font Blender ships, in the middle at p, reading along `right`."""
    c = bpy.data.curves.new('t', 'FONT')
    c.font = bpy.data.fonts.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'fonts', 'Inter.woff2'), check_existing=True)
    c.size, c.align_x, c.align_y, c.body, c.extrude, c.resolution_u, c.offset = size, 'CENTER', 'CENTER', s, 0.04, 2, size * 0.012
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    r, u = Vector(right).normalized(), Vector(up).normalized()
    n = r.cross(u)
    V = [tuple(Vector(p) + r * v.co.x + u * v.co.y + n * v.co.z) for v in me.vertices]
    for f in me.polygons:
        q = f.normal
        k.face(m, [V[i] for i in f.vertices], tuple(r * q.x + u * q.y + n * q.z))
    bpy.data.objects.remove(o)


def vault(t):
    """The arcade's glass vault, t 0 (by the water) to 1 (against the halls): how far across, and how high over its floor."""
    a = rad(125) * t
    return 0.622 - 0.572 * math.cos(a), 5.5 + 13.5 * math.sin(a)


def shade(t, up=0.0):
    """The roof of slats hung over it: out past the glass over the promenade, and level where it meets the halls."""
    u = lerp(-0.17, 1.0, t)
    return u, 12.3 + up + 8.9 * math.sin(min(1.0, t / 0.68) * math.pi / 2) - 1.4 * max(0, t - 0.68) / 0.32


def step_z(h, t):
    """A step of a hall's roof, t 0 at its crest to 1 at its foot by the avenue."""
    return h - (h - 22.4) * t ** 1.9


def shoppes():
    """The Shoppes at Marina Bay Sands and the three halls behind them. After "The podium roofs" (The Arup Journal 1/2012,
    pp32-36): over the convention centre, the casino and the theatres a roof of stepped arcs to the east of a curved crest and
    one smooth sheet, curved the other way, to the west; along the water a glazed arcade under light roofs of slats, which
    hang on stays from tall raking tubes. Every step, its height and the outlines are the map's."""
    k, near, sails = K('shoppes'), K('shoppes_near'), K('shoppes_sails')
    D, R = DATA['shoppes'], random.Random(31)
    roof, roof2, under_ = M((0.84, 0.83, 0.79)), M((0.77, 0.76, 0.73)), M((0.36, 0.38, 0.41))
    sheet, hung, blade = M((0.52, 0.56, 0.6)), M((0.66, 0.67, 0.66)), M((0.7, 0.68, 0.62))
    frame, slab, pane, pane2, clad = M((0.88, 0.87, 0.83)), M((0.74, 0.73, 0.69)), M((0.17, 0.27, 0.31)), M((0.23, 0.35, 0.38)), M((0.66, 0.67, 0.67))
    warm, soft, blue = glow((1.0, 0.8, 0.5)), glow((1.0, 0.9, 0.72)), glow((0.25, 0.42, 1.0))
    clear = glass((0.5, 0.68, 0.68))
    deck, V = D['deck'], lambda p, z: Vector((p[0], p[1], z))

    # ---- the halls: five floors of white frames with their glass set back, a planted terrace on top, and the roof over that
    for H in D['halls']:
        P = ccw([tuple(p) for p in H['outline']])
        c = centre(P)
        fill(k, slab, P, deck)
        for a, b in zip(P, P[1:] + P[:1]):
            A, B = Vector(a), Vector(b)
            L = (B - A).length
            d = (B - A) / L
            o = Vector((d.y, -d.x))                                      # (out)
            n = max(1, round(L / 9))
            at = lambda s, z, out=0.0: (A.x + d.x * s + o.x * out, A.y + d.y * s + o.y * out, z)
            k.face(clad, [at(0, -6, -1.6), at(L, -6, -1.6), at(L, 1.2, -1.6), at(0, 1.2, -1.6)], (*o, 0))
            for f in range(4):
                z0, z1 = 1.2 + f * 4.7, 1.2 + (f + 1) * 4.7
                for i in range(n):
                    s0, s1 = L * i / n, L * (i + 1) / n
                    lit = R.random()
                    m = warm if lit < 0.07 else soft if lit < 0.11 else pane2 if lit < 0.5 else pane
                    k.face(m, [at(s0, z0, -1.5), at(s1, z0, -1.5), at(s1, z1, -1.5), at(s0, z1, -1.5)], (*o, 0))
                    for q in (1, 2):
                        near.beam(PALE, at(lerp(s0, s1, q / 3), z0, -1.45), at(lerp(s0, s1, q / 3), z1, -1.45), 0.14, 0.14)
                k.face(slab, [at(0, z1 - 0.1, 0), at(L, z1 - 0.1, 0), at(L, z1 - 0.1, -1.6), at(0, z1 - 0.1, -1.6)], (0, 0, 1))
                k.face(slab, [at(0, z1 - 0.8, 0), at(L, z1 - 0.8, 0), at(L, z1 - 0.8, -1.6), at(0, z1 - 0.8, -1.6)], (0, 0, -1))
                k.face(frame, [at(0, z1 - 0.8, 0), at(L, z1 - 0.8, 0), at(L, z1 - 0.1, 0), at(0, z1 - 0.1, 0)], (*o, 0))
                near.beam(PALE, at(0, z0 + 1.0, -0.15), at(L, z0 + 1.0, -0.15), 0.07, 0.07)
            for i in range(n + 1):
                k.beam(frame, at(L * i / n, -6, -0.5), at(L * i / n, deck + 0.9, -0.5), 0.9, 0.95)
            k.face(frame, [at(0, deck - 0.2, 0.05), at(L, deck - 0.2, 0.05), at(L, deck + 0.95, 0.05), at(0, deck + 0.95, 0.05)], (*o, 0), both=True)
            for i in range(int(L / 2.6)):                                # the hedge round its terrace
                x, y, _ = at((i + 0.5) * 2.6, 0, -1.7)
                bush(k, R, x, y, deck, R.uniform(1.0, 1.5), R.uniform(1.1, 2.0), R.choice(GREENS + [BLOOMS[0]] if R.random() < 0.15 else GREENS), 6)
        # the crest: the steps' ends by the water, and how far the smooth sheet runs from there to the terrace's edge
        S = H['steps']
        n = len(S)
        side = [(Vector(S[0]['a'][0]), Vector(S[0]['b'][0]))] if n == 1 else [(Vector(s['a'][0]), Vector(s['b'][0])) for s in S]
        mids = [(a + b) / 2 for a, b in side]
        ways = [(Vector(s['a'][0]) + Vector(s['b'][0]) - Vector(s['a'][1]) - Vector(s['b'][1])).normalized() for s in S]
        knots = [(mids[0] * 1.5 - mids[1] * 0.5, ways[0], S[0]['h'])] + [((mids[i] + mids[i + 1]) / 2, (ways[i] + ways[i + 1]).normalized(), (S[i]['h'] + S[i + 1]['h']) / 2) for i in range(n - 1)] + [(mids[-1] * 1.5 - mids[-2] * 0.5, ways[-1], S[-1]['h'])]

        def reach(p, w):
            """From p along w to the hall's edge."""
            best = 60.0
            for a, b in zip(P, P[1:] + P[:1]):
                a, e = Vector(a), Vector(b) - Vector(a)
                den = w.x * e.y - w.y * e.x
                if abs(den) > 1e-6:
                    q = a - p
                    t, u = (q.x * e.y - q.y * e.x) / den, (q.x * w.y - q.y * w.x) / den
                    if t > 0 and -0.001 <= u <= 1.001:
                        best = min(best, t)
            return best
        rows = []
        far = [max(4.0, reach(p, w) - 7.0) for p, w, h in knots]
        far[0], far[-1] = min(far[0], far[1]), min(far[-1], far[-2])       # (past a corner it would run on over the next one)
        for (p, w, h), r in zip(knots, far):
            rows.append([tuple(V(p + w * r * (1 - t), lerp(deck + 0.5, h - 0.35, t ** 1.55))) for t in (i / 10 for i in range(11))])
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(10):
                sails.face(sheet, [r0[i], r0[i + 1], r1[i + 1], r1[i]], (0, 0, 1), smooth=True)
            for i in range(11):
                if i < 10:
                    near.tube(PALE, r0[i], r0[i + 1], 0.07, 3)
            k.beam(frame, r0[0], r1[0], 0.5, 0.5)
            near.tube(blue, (r0[0][0], r0[0][1], r0[0][2] + 0.35), (r1[0][0], r1[0][1], r1[0][2] + 0.35), 0.09, 4)
        # its steps: each an arc over the hall, its edge away from the highest one tipped up over the next
        top = max(range(n), key=lambda i: S[i]['h'])
        for i, s in enumerate(S):
            N = 12
            E = [resample(s[e], N) for e in 'ab']
            tip = [0.9 if (i < top and e == 0) or (i > top and e == 1) or i == top else 0.0 for e in (0, 1)]
            if (Vector(S[0]['a'][3]) - mids[-1]).length < (Vector(S[0]['b'][3]) - mids[-1]).length:
                tip = tip[::-1]
            Z = [[step_z(s['h'], t / N) + tip[e] * (1 - t / N * 0.6) for t in range(N + 1)] for e in (0, 1)]
            X = [[V(E[e][t], Z[e][t]) for t in range(N + 1)] for e in (0, 1)]
            for t in range(N):
                k.face(roof, [tuple(X[0][t]), tuple(X[0][t + 1]), tuple(X[1][t + 1]), tuple(X[1][t])], (0, 0, 1))
                k.face(under_, [tuple(p - Vector((0, 0, 0.5))) for p in (X[0][t], X[0][t + 1], X[1][t + 1], X[1][t])], (0, 0, -1))
                for e in (0, 1):
                    a, b = X[e][t], X[e][t + 1]
                    out = (X[e][t] - X[1 - e][t])
                    first = (i == 0 or i == n - 1) and (V(E[e][6], 0) - V(mids[n // 2], 0)).length > (V(E[1 - e][6], 0) - V(mids[n // 2], 0)).length
                    k.face(frame, [tuple(a), tuple(b), tuple(b - Vector((0, 0, 0.55))), tuple(a - Vector((0, 0, 0.55)))], tuple(out))
                    lo = (lambda p: deck) if first else (lambda p: p.z - 3.0)
                    q = out.normalized() * -0.7
                    q.z = 0
                    a, b = a + q, b + q
                    if first:                                            # the great arch at the end of the hall: glass below, white metal with a few slots over it
                        za, zb = min(a.z - 0.5, deck + 4.2), min(b.z - 0.5, deck + 4.2)
                        k.face(pane2, [(a.x, a.y, deck), (b.x, b.y, deck), (b.x, b.y, zb), (a.x, a.y, za)], tuple(out))
                        k.face(clad, [(a.x, a.y, za), (b.x, b.y, zb), (b.x, b.y, b.z - 0.5), (a.x, a.y, a.z - 0.5)], tuple(out))
                        k.beam(frame, (a.x, a.y, deck), (a.x, a.y, a.z - 0.5), 0.3, 0.3)
                        k.beam(frame, (a.x, a.y, za), (b.x, b.y, zb), 0.3, 0.3)
                        for f in (7.2, 10.2):
                            if min(a.z, b.z) > deck + f + 2 and t % 3:
                                g = out.normalized() * 0.06
                                k.face(pane, [(a.x + g.x, a.y + g.y, deck + f), (b.x + g.x, b.y + g.y, deck + f), (b.x + g.x, b.y + g.y, deck + f + 1.3), (a.x + g.x, a.y + g.y, deck + f + 1.3)], tuple(out))
                    else:
                        k.face(under_, [(a.x, a.y, lo(a)), (b.x, b.y, lo(b)), (b.x, b.y, b.z - 0.5), (a.x, a.y, a.z - 0.5)], tuple(out))
                    if t % 2 == 0:
                        near.tube(roof2, tuple(X[0][t] + Vector((0, 0, 0.07))), tuple(X[1][t] + Vector((0, 0, 0.07))), 0.05, 3)
            for t, w in ((0, 1), (N, -1)):                               # its two ends: a white edge, and down to the terrace
                a, b = X[0][t], X[1][t]
                out = tuple(Vector((*ways[i], 0)) * w)
                k.face(frame, [tuple(a), tuple(b), tuple(b - Vector((0, 0, 0.9))), tuple(a - Vector((0, 0, 0.9)))], out)
                k.face(pane2 if t else under_, [tuple(a - Vector((0, 0, 0.9))), tuple(b - Vector((0, 0, 0.9))), (b.x, b.y, deck if t else b.z - 3), (a.x, a.y, deck if t else a.z - 3)], out)
        # trees on the terrace along the water, under the stays
        for p, w, h in knots[1:-1]:
            q = p + w * max(4.0, reach(p, w) - 4.2)
            R.random() < 0.9 and palm(k, R, q.x, q.y, deck, R.uniform(4.5, 6.5))

    # ---- between them: low blocks with a planted roof and a ridge of glass
    for L in D['links']:
        P = ccw([tuple(p) for p in L['outline']])
        z = L['top']
        fill(k, slab, P, z)
        for a, b in zip(P, P[1:] + P[:1]):
            A, B = Vector(a), Vector(b)
            n = max(1, round((B - A).length / 6))
            o = Vector(((B - A).y, -(B - A).x, 0))
            k.face(frame, [(*a, z - 1.4), (*b, z - 1.4), (*b, z + 0.9), (*a, z + 0.9)], tuple(o), both=True)
            for i in range(n):
                p, q = A.lerp(B, i / n), A.lerp(B, (i + 1) / n)
                floors = round((z - 1.4) / 3.6)
                for f in range(floors):
                    z0, z1 = (z - 1.4) * f / floors, (z - 1.4) * (f + 1) / floors
                    k.face(R.choice((soft, pane2, pane2, pane2, pane, pane, pane)), [(*p, z0 if f else -6), (*q, z0 if f else -6), (*q, z1), (*p, z1)], tuple(o))
                    k.beam(frame, (*p, z1), (*q, z1), 0.5, 0.45)
                    k.beam(PALE, (*p.lerp(q, 0.5), z0), (*p.lerp(q, 0.5), z1), 0.16, 0.16)
                k.beam(frame, (*p, -6), (*p, z - 0.5), 0.5, 0.5)
            for i in range(int((B - A).length / 2.8)):
                p = A.lerp(B, (i + 0.5) * 2.8 / (B - A).length) - Vector((o.x, o.y)).normalized() * 1.5
                bush(k, R, p.x, p.y, z, R.uniform(1.0, 1.6), R.uniform(1.0, 1.9), R.choice(GREENS), 6)

    # ---- the arcade: a vault of glass on white ribs, shops along the halls inside it, and its roof of slats
    masts = []
    for A in D['arcades']:
        n, (f0, f1) = A['bays'], A['floor']
        W, I = resample(A['water'], n), resample(A['land'], n)
        fl = lambda i, f0=f0, f1=f1, n=n: lerp(f0, f1, i / n)
        at = lambda i, u, z, W=W, I=I: Vector((lerp(W[i][0], I[i][0], u), lerp(W[i][1], I[i][1], u), z))
        on = lambda i, t: at(i, vault(t)[0], vault(t)[1] + fl(i))
        for i in range(n + 1):
            T = [on(i, j / 14) for j in range(15)]
            end = i in (0, n)
            for a, b in zip(T, T[1:]):
                k.beam(frame, tuple(a), tuple(b), 0.9 if end else 0.28, 0.8 if end else 0.5)
            k.beam(frame, tuple(at(i, 0.05, -4)), tuple(at(i, 0.05, fl(i) + 5.6)), 0.7, 0.7)
            if i == n:
                break
            U = [on(i + 1, j / 14) for j in range(15)]
            for j in range(14):
                hi = j >= 10                                             # (solid where it runs in under the halls)
                k.face(frame if hi else clear, [tuple(T[j]), tuple(T[j + 1]), tuple(U[j + 1]), tuple(U[j])], tuple(T[j] - at(i, 0.6, 3)), both=True)
                if j and not hi:
                    k.tube(frame, tuple(T[j]), tuple(U[j]), 0.07, 4)
                if not hi:
                    for q in (1, 2):
                        near.tube(PALE, tuple(T[j].lerp(U[j], q / 3)), tuple(T[j + 1].lerp(U[j + 1], q / 3)), 0.045, 3)
            # its floor, and under the vault by the water the shop fronts that look out on the promenade
            k.face(PAVE, [tuple(at(i, 0.0, fl(i))), tuple(at(i, 1, fl(i))), tuple(at(i + 1, 1, fl(i + 1))), tuple(at(i + 1, 0.0, fl(i + 1)))], (0, 0, 1))
            for u0, u1, m in ((0.14, 0.17, STONE), (0.27, 0.57, PALE), (0.69, 0.72, STONE)):   # bands of stone in it, a diamond in every bay
                k.face(m, [tuple(at(i, u0, fl(i) + 0.012)), tuple(at(i, u1, fl(i) + 0.012)), tuple(at(i + 1, u1, fl(i + 1) + 0.012)), tuple(at(i + 1, u0, fl(i + 1) + 0.012))], (0, 0, 1))
            m_ = lambda v, u: tuple(at(i, u, fl(i) + 0.024).lerp(at(i + 1, u, fl(i + 1) + 0.024), v))
            k.face(STONE, [m_(0.5, 0.3), m_(0.86, 0.42), m_(0.5, 0.54), m_(0.14, 0.42)], (0, 0, 1))
            k.face(PAVE, [(x, y, z + 0.012) for x, y, z in (m_(0.5, 0.34), m_(0.74, 0.42), m_(0.5, 0.5), m_(0.26, 0.42))], (0, 0, 1))
            for e in (0.24, 0.6):                                        # benches along it
                near.beam(M((0.5, 0.36, 0.24)), m_(0.3, e)[:2] + (fl(i) + 0.45,), m_(0.55, e)[:2] + (fl(i) + 0.45,), 0.55, 0.12) if i % 2 else None
                near.beam(MID, m_(0.33, e)[:2] + (fl(i) + 0.2,), m_(0.52, e)[:2] + (fl(i) + 0.2,), 0.3, 0.4) if i % 2 else None
            k.face(slab, [tuple(at(i, 0.0, -6)), tuple(at(i, 0.0, fl(i))), tuple(at(i + 1, 0.0, fl(i + 1))), tuple(at(i + 1, 0.0, -6))], tuple(at(i, 0, 0) - at(i, 1, 0)))
            for e, z in ((0.04, 5.5), (0.04, 4.3)):
                k.beam(frame, tuple(at(i, e, fl(i) + z)), tuple(at(i + 1, e, fl(i + 1) + z)), 0.9 if z > 5 else 0.35, 0.5 if z > 5 else 0.2)
            lo = [at(i, 0.05, fl(i)), at(i + 1, 0.05, fl(i + 1)), at(i + 1, 0.05, fl(i + 1) + 5.5), at(i, 0.05, fl(i) + 5.5)]
            k.face(clear, [tuple(p) for p in lo], tuple(at(i, 0, 0) - at(i, 1, 0)), both=True)
            for q in (1, 2):
                k.beam(frame, tuple(lo[0].lerp(lo[1], q / 3)), tuple(lo[3].lerp(lo[2], q / 3)), 0.12, 0.12)
            # the shops: three floors of them against the halls, the upper two along galleries
            inn = tuple(at(i, 0, 0) - at(i, 1, 0))
            for s in range(3):
                z, u = s * 4.7, 0.86 if s == 0 else 0.93                 # (a front; the shop's room is behind it)
                a, b = at(i, u, fl(i) + z), at(i + 1, u, fl(i + 1) + z)
                up = Vector((0, 0, 1))
                for q in range(2):
                    p0, p1 = a.lerp(b, q / 2 + 0.03), a.lerp(b, q / 2 + 0.47)
                    o = Vector(inn).normalized()
                    d, W_ = (p1 - p0).normalized(), (p1 - p0).length
                    at_ = lambda x, z_, y=0.0: tuple(p0 + d * x + up * z_ - o * y)        # (along the front, up, and back into the shop)
                    wall = R.choice((M((0.8, 0.74, 0.64)), M((0.62, 0.66, 0.68)), M((0.74, 0.6, 0.52)), M((0.5, 0.42, 0.36)), M((0.84, 0.83, 0.8))))
                    sgn = R.choice((DARK, WHITE, M((0.45, 0.12, 0.14)), M((0.12, 0.28, 0.3)), M((0.62, 0.5, 0.3))))
                    DEEP = 1.15
                    # a room behind the glass: its back, sides, floor and a lit ceiling
                    k.face(wall, [at_(0, 0.1, DEEP), at_(W_, 0.1, DEEP), at_(W_, 3.1, DEEP), at_(0, 3.1, DEEP)], inn)
                    k.face(MID, [at_(0, 0.1), at_(W_, 0.1), at_(W_, 0.1, DEEP), at_(0, 0.1, DEEP)], (0, 0, 1))
                    k.face(R.choice((warm, soft, soft)), [at_(0, 3.1), at_(W_, 3.1), at_(W_, 3.1, DEEP), at_(0, 3.1, DEEP)], (0, 0, -1))
                    for x in (0, W_):
                        k.face(wall, [at_(x, 0.1), at_(x, 0.1, DEEP), at_(x, 3.1, DEEP), at_(x, 3.1)], tuple(d * (1 if x == 0 else -1)))
                    # shelves with bags, boxes and bottles on them, and a lit panel over the lower ones
                    for x0 in (W_ * 0.06, W_ * 0.66):
                        x1 = x0 + W_ * 0.28
                        k.face(soft, [at_(x0, 2.35, DEEP - 0.04), at_(x1, 2.35, DEEP - 0.04), at_(x1, 2.85, DEEP - 0.04), at_(x0, 2.85, DEEP - 0.04)], inn)
                        for z_ in (0.7, 1.25, 1.8):
                            near.beam(DARK, at_(x0, z_, DEEP - 0.22), at_(x1, z_, DEEP - 0.22), 0.4, 0.05)
                            for g in range(4):
                                c, h_ = Vector(at_(lerp(x0 + 0.15, x1 - 0.15, g / 3), z_ + 0.03, DEEP - 0.24)), R.uniform(0.14, 0.36)
                                near.box(R.choice(BLOOMS + [DARK, WHITE, sgn]), R.uniform(0.12, 0.3), 0.18, h_, c.x, c.y, c.z, deg=math.degrees(math.atan2(d.y, d.x)))
                    c = Vector(at_(W_ * 0.5, 0.1, DEEP * 0.55))          # a table in its window
                    near.box(sgn, W_ * 0.2, 0.55, 0.75, c.x, c.y, c.z, deg=math.degrees(math.atan2(d.y, d.x)))
                    near.box(R.choice(BLOOMS), 0.3, 0.2, 0.3, c.x, c.y, c.z + 0.75, deg=math.degrees(math.atan2(d.y, d.x)))
                    k.face(clear, [at_(0, 0.1, 0.02), at_(W_, 0.1, 0.02), at_(W_, 3.1, 0.02), at_(0, 3.1, 0.02)], inn)
                    for x in (0, W_ * 0.38, W_ * 0.62, W_):
                        k.beam(sgn, at_(x, 0, -0.03), at_(x, 3.1, -0.03), 0.1, 0.12)
                    k.beam(sgn, at_(0, 3.5, 0), at_(W_, 3.5, 0), 0.35, 0.85)
                    if s == 0:
                        words(near, WHITE if sgn is not WHITE else DARK, R.choice(NAMES), 0.46, at_(W_ / 2, 3.5, -0.2), tuple(d if d.cross(up).dot(o) > 0 else -d), (0, 0, 1))
                k.face(frame, [tuple(a + up * 3.9), tuple(b + up * 3.9), tuple(b + up * 4.7), tuple(a + up * 4.7)], inn)
                k.beam(frame, tuple(a + Vector(inn).normalized() * 0.1), tuple(a + Vector(inn).normalized() * 0.1 + up * 4.7), 0.7, 0.5)
                if s:
                    g0, g1 = at(i, 0.78, fl(i) + z), at(i + 1, 0.78, fl(i + 1) + z)
                    k.face(slab, [tuple(a), tuple(b), tuple(g1), tuple(g0)], (0, 0, 1))
                    k.face(frame, [tuple(p - up * 0.6) for p in (a, b, g1, g0)], (0, 0, -1))
                    k.face(frame, [tuple(g0 - up * 0.6), tuple(g1 - up * 0.6), tuple(g1), tuple(g0)], inn)
                    k.face(clear, [tuple(g0), tuple(g1), tuple(g1 + up * 1.1), tuple(g0 + up * 1.1)], inn, both=True)
                    k.beam(STEEL, tuple(g0 + up * 1.12), tuple(g1 + up * 1.12), 0.1, 0.07)
                    near.beam(soft, tuple(g0.lerp(a, 0.4) - up * 0.63), tuple(g1.lerp(b, 0.4) - up * 0.63), 0.5, 0.06)
            if i % 2 == 0 and 0 < i < n - 1:                             # down its middle: planters and benches
                p = at(i, 0.42, fl(i))
                k.lathe(frame, [(1.5, p.z), (1.7, p.z + 0.7), (1.3, p.z + 0.7)], 14, p.x, p.y)
                palm(k, R, p.x, p.y, p.z + 0.6, 5.2)
                palm(k, R, p.x + 0.3, p.y + 0.2, p.z + 0.6, 4.1)
                for q in range(5):
                    bush(k, R, *polar(p.x, p.y, 0.8, q * 1.26), p.z + 0.6, 0.45, 0.6, R.choice(GREENS), 6)
        # the two ends: a wall of glass in the arch, the doors under it, the name over those
        for i, s in ((0, -1), (n, 1)):
            j = 1 if i == 0 else n - 1
            o = (at(i, 0.5, 0) - at(j, 0.5, 0)).normalized()
            F = fl(i)
            arc = [vault(t / 24) for t in range(25)]
            k.face(clear, [tuple(at(i, arc[0][0], F + 5.5))] + [tuple(at(i, u, F + z)) for u, z in arc] + [tuple(at(i, arc[-1][0], F + 5.5))], tuple(o), both=True)
            over = lambda u: max([z for (a, z), (b, _) in zip(arc, arc[1:]) if a <= u <= b] or [5.5])
            for q in range(1, 12):
                u = lerp(arc[0][0], arc[-1][0], q / 12)
                k.beam(frame, tuple(at(i, u, F + 5.5)), tuple(at(i, u, F + over(u))), 0.14, 0.2)
            for z in (8.2, 10.9, 13.6, 16.3):
                us = [u for u in (q / 100 for q in range(5, 96)) if over(u) > z]
                k.beam(frame, tuple(at(i, us[0], F + z)), tuple(at(i, us[-1], F + z)), 0.12, 0.14)
            k.beam(frame, tuple(at(i, 0.02, F + 5.3)), tuple(at(i, 0.98, F + 5.3)), 1.3, 1.1)
            for u in (0.05, 0.2, 0.32, 0.68, 0.8, 0.95):
                k.beam(frame, tuple(at(i, u, -4)), tuple(at(i, u, F + 5.3)), 0.8, 0.8)
            for u0, u1 in ((0.05, 0.2), (0.2, 0.32), (0.68, 0.8), (0.8, 0.95)):
                k.face(clear, [tuple(at(i, u0, F)), tuple(at(i, u1, F)), tuple(at(i, u1, F + 4.8)), tuple(at(i, u0, F + 4.8))], tuple(o), both=True)
            side_ = (at(i, 1, 0) - at(i, 0, 0)).normalized() * (1 if (at(i, 1, 0) - at(i, 0, 0)).cross(Vector((0, 0, 1))).dot(o) > 0 else -1)
            words(k, DARK, 'THE SHOPPES AT MARINA BAY SANDS', 0.95, tuple(at(i, 0.5, F + 5.3) + o * 0.72), tuple(side_), (0, 0, 1))
            for q in range(6):                                           # the steps down from its doors
                z = F - q * 0.28
                a, b = at(i, 0.3, z) + o * (q * 0.5), at(i, 0.7, z) + o * (q * 0.5)
                c_ = (a + b) / 2 + o * 0.5
                k.beam(PAVE2, tuple(a + o * 0.25 - Vector((0, 0, 1.5))), tuple(b + o * 0.25 - Vector((0, 0, 1.5))), 0.5, 3.0)
        masts.append((at, fl, n, 0.0, 0.0))

    PZ = D['plaza']
    W, I = resample(PZ['water'], PZ['bays']), resample(PZ['land'], PZ['bays'])
    masts.append((lambda i, u, z, W=W, I=I: Vector((lerp(W[i][0], I[i][0], u), lerp(W[i][1], I[i][1], u), z)), lambda i: 0.0, PZ['bays'], 5.5, 0.36))

    # the roofs of slats, each on its box rafters, and the raking tubes they hang from
    for at, fl, n, up, cut in masts:
        M_ = 16
        ts = [lerp(cut, 1, j / M_) for j in range(M_ + 1)]
        on = lambda i, t: at(i, shade(t)[0], shade(t, up)[1] + fl(i))
        for i in range(n + 1):
            T = [on(i, t) for t in ts]
            for a, b in zip(T, T[1:]):
                k.beam(frame, tuple(a - Vector((0, 0, 0.5))), tuple(b - Vector((0, 0, 0.5))), 0.34, 0.85)
            if i == n:
                break
            U = [on(i + 1, t) for t in ts]
            for j in range(M_):
                if ts[j] > 0.55:                                         # solid by the halls
                    k.face(hung, [tuple(T[j]), tuple(T[j + 1]), tuple(U[j + 1]), tuple(U[j])], (0, 0, 1), smooth=True)
                    k.face(frame, [tuple(p - Vector((0, 0, 0.12))) for p in (T[j], T[j + 1], U[j + 1], U[j])], (0, 0, -1))
                else:
                    for q in (0.0, 0.5):                                 # and open slats over the water side, each a deep blade
                        a, b = T[j].lerp(T[j + 1], q), U[j].lerp(U[j + 1], q)
                        d = (T[j + 1] - T[j]).normalized() * 0.42
                        k.face(blade, [tuple(a), tuple(b), tuple(b + d + Vector((0, 0, 0.14))), tuple(a + d + Vector((0, 0, 0.14)))], (0, 0, 1))
                        k.face(roof2, [tuple(a), tuple(b), tuple(b + d + Vector((0, 0, 0.14))), tuple(a + d + Vector((0, 0, 0.14)))], (0, 0, -1))
                        k.face(roof2, [tuple(a), tuple(b), tuple(b - Vector((0, 0, 0.3))), tuple(a - Vector((0, 0, 0.3)))], tuple(at(i, 0, 0) - at(i, 1, 0)), both=True)
            k.beam(frame, tuple(T[0]), tuple(U[0]), 0.3, 0.4)
        for i in range(1, n, 3):
            foot, head = at(i, 1.03, 19.5), at(i, 0.93, 34.5 + up * 0.6)
            k.tube(WHITE, tuple(foot), tuple(foot.lerp(head, 0.5)), 0.34, 10, 0.5)
            k.tube(WHITE, tuple(foot.lerp(head, 0.5)), tuple(head), 0.5, 10, 0.24)
            k.lathe(glow((1.0, 0.3, 0.25)), [(0.16, head.z), (0.16, head.z + 0.3)], 6, head.x, head.y)
            for e in (-1, 0, 1):
                j = max(0, min(n, i + e))
                for t in (max(cut, 0.12), 0.5) if e == 0 else (max(cut, 0.3),):
                    k.tube(WHITE, tuple(head - Vector((0, 0, 0.4))), tuple(on(j, t)), 0.07, 4)
                k.tube(WHITE, tuple(head - Vector((0, 0, 0.4))), tuple(at(i, 1.25, deck) + (at(j, 1, 0) - at(i, 1, 0)) * 0.5), 0.07, 4)

    # ---- over the plaza, from one hall's terrace to the next: a footbridge hung from two tied arches
    a, b = V(D['plaza']['land'][0], deck + 0.9), V(D['plaza']['land'][1], deck + 0.9)
    d = (b - a).normalized()
    a, b = a - d * 5, b + d * 5
    s = Vector((d.y, -d.x, 0))
    for e in (-1, 1):
        Q = [a.lerp(b, i / 16) + s * e * 2.3 for i in range(17)]
        T = [p + Vector((0, 0, 6.2 * math.sin(math.pi * i / 16))) + s * e * 1.2 * math.sin(math.pi * i / 16) for i, p in enumerate(Q)]
        for i in range(16):
            k.tube(WHITE, tuple(T[i]), tuple(T[i + 1]), 0.3, 8)
            k.beam(WHITE, tuple(Q[i]), tuple(Q[i + 1]), 0.35, 0.6)
            k.face(clear, [tuple(Q[i]), tuple(Q[i + 1]), tuple(Q[i + 1] + Vector((0, 0, 1.2))), tuple(Q[i] + Vector((0, 0, 1.2)))], tuple(s * e), both=True)
            if i:
                k.tube(STEEL, tuple(Q[i]), tuple(T[i]), 0.05, 4)
    k.face(M((0.5, 0.38, 0.28)), [tuple(p) for p in (a - s * 2.3, b - s * 2.3, b + s * 2.3, a + s * 2.3)], (0, 0, 1))
    k.face(frame, [tuple(p - Vector((0, 0, 0.3))) for p in (a - s * 2.3, b - s * 2.3, b + s * 2.3, a + s * 2.3)], (0, 0, -1))

    # ---- the Rain Oculus: a great dish of glass in the plaza, water going round in it and down the hole
    x, y, r = D['oculus']
    for m, q in ((PALE, [(r + 0.9, -4), (r + 0.9, 0.75), (r, 0.8)]),):
        k.lathe(m, q, 56, x, y, smooth=False, top=False)
    dish = [(0.9, 0.12), (3, 0.16), (6, 0.28), (9, 0.5), (r, 0.78)]
    for i in range(56):
        a0, a1 = TAU * i / 56, TAU * (i + 1) / 56
        for (ra, za), (rb, zb) in zip(dish, dish[1:]):
            k.face(WATER if (i + int(ra)) % 7 else WHITE, [(*polar(x, y, ra, a0 + ra * 0.12), za), (*polar(x, y, rb, a0 + rb * 0.12), zb), (*polar(x, y, rb, a1 + rb * 0.12), zb), (*polar(x, y, ra, a1 + ra * 0.12), za)], (0, 0, 1))
    k.face(DARK, [(*polar(x, y, 0.95, TAU * i / 20), 0.125) for i in range(20)], (0, 0, 1))
    for i in range(14):
        p, q = polar(x, y, r - 0.1, TAU * i / 14), polar(x, y, 1.2, TAU * i / 14)
        k.tube(STEEL, (*p, 0.86), (*q, 0.3), 0.06, 4)
    for i in range(28):
        p, q = polar(x, y, r + 0.6, TAU * i / 28), polar(x, y, r + 0.6, TAU * (i + 1) / 28)
        k.tube(STEEL, (*p, 1.75), (*q, 1.75), 0.05, 5)
        k.face(clear, [(*p, 0.8), (*q, 0.8), (*q, 1.7), (*p, 1.7)], (p[0] - x, p[1] - y, 0), both=True)

    # ---- the crystal in the bay: leaning planes of glass, no two alike, over the water
    cx, cy = -25.5, 171.5
    ring = [(-47, 173), (-38.5, 155), (-22.5, 144), (-3, 179), (-9.5, 190), (-33, 201)]
    low = [(cx + (px - cx) * f, cy + (py - cy) * f) for (px, py), f in zip(ring, (0.7, 0.86, 0.72, 0.68, 0.8, 0.7))]
    high = [(cx + (px - cx) * f + 2, cy + (py - cy) * f) for (px, py), f in zip(ring, (0.9, 0.66, 0.8, 0.78, 0.6, 0.84))]
    zm, zh = (6.5, 9.5, 5.5, 8.5, 6, 9), (15, 19.5, 13.5, 16, 20.5, 14)
    dark_, darker = M((0.3, 0.44, 0.49)), M((0.22, 0.34, 0.4))
    k.prism(PALE, [(cx + (px - cx) * 1.06, cy + (py - cy) * 1.06) for px, py in ring], -9, -0.4)
    for i in range(6):
        j = (i + 1) % 6
        L0, L1 = Vector((*low[i], -0.4)), Vector((*low[j], -0.4))
        M0, M1 = Vector((*ring[i], zm[i])), Vector((*ring[j], zm[j]))
        H0, H1 = Vector((*high[i], zh[i])), Vector((*high[j], zh[j]))
        for q, (a, b, c_) in enumerate(((L0, L1, M1), (L0, M1, M0), (M0, M1, H1), (M0, H1, H0))):
            o = (a + b + c_) / 3 - Vector((cx, cy, 8))
            k.face((dark_, darker, darker, dark_)[q] if i % 2 else (darker, dark_, dark_, darker)[q], [tuple(a), tuple(b), tuple(c_)], tuple(o))
            for e, f in ((a, b), (b, c_), (c_, a)):
                k.tube(frame, tuple(e), tuple(f), 0.16, 5)
            g = o.normalized() * 0.08
            for v in range(1, 7):
                k.tube(PALE, tuple(a.lerp(b, v / 7) + g), tuple(a.lerp(c_, v / 7) + g), 0.05, 3)
                near.tube(PALE, tuple(b.lerp(c_, v / 7) + g), tuple(a.lerp(c_, v / 7) + g), 0.04, 3)
                if v % 2 == 0 and q < 2:
                    p0, p1 = a.lerp(b, v / 7), a.lerp(c_, v / 7)
                    k.tube(soft, tuple(p0.lerp(p1, 0.1) + g * 1.5), tuple(p0.lerp(p1, 0.9) + g * 1.5), 0.07, 3)
    top_ = Vector((cx + 1, cy, 17.5))
    for i in range(6):
        k.face(dark_ if i % 2 else darker, [(*high[i], zh[i]), (*high[(i + 1) % 6], zh[(i + 1) % 6]), tuple(top_)], (0, 0, 1))
        k.tube(frame, (*high[i], zh[i]), tuple(top_), 0.14, 5)

    # ---- the ball of glass on the water further south: rings of shade behind its panes, more of them higher up
    x, y, r = D['dome']
    Z = 4.0
    k.cyl(PALE, r + 2.6, -9, -0.5, x, y, 48, smooth=False)
    for j in range(13):
        a0, a1 = lerp(-0.28, 1.45, j / 13), lerp(-0.28, 1.45, (j + 1) / 13)
        p0, p1 = (r * math.cos(a0), Z + r * math.sin(a0)), (r * math.cos(a1), Z + r * math.sin(a1))
        k.lathe(clear, [p0, p1], 40, x, y, top=False)
        k.lathe(PALE, [(p0[0] + 0.02, p0[1] - 0.05), (p0[0] + 0.02, p0[1] + 0.05)], 40, x, y, smooth=False, top=False)
        if j > 1:
            w = lerp(0.5, 2.0, j / 13)
            k.loft(frame, [(circle(p0[0] - 0.15, 40, at=(x, y)), p0[1] - 0.06), (circle(max(0.3, p0[0] - w), 40, at=(x, y)), p0[1] + 0.02)], top=False)
            k.grid(roof2, [[(*polar(x, y, max(0.3, p0[0] - w), -TAU * i / 40), p0[1] + 0.05) for i in range(40)], [(*polar(x, y, p0[0] - 0.15, -TAU * i / 40), p0[1] + 0.05) for i in range(40)]])
    for i in range(20):
        t = [(*polar(x, y, (r + 0.03) * math.cos(a), TAU * i / 20), Z + (r + 0.03) * math.sin(a)) for a in (lerp(-0.28, 1.45, j / 10) for j in range(11))]
        for a, b in zip(t, t[1:]):
            k.tube(PALE, a, b, 0.06, 3)
    k.lathe(soft, [(r - 1.6, 0.1), (r - 1.6, 0.35)], 40, x, y, smooth=False, top=False)
    k.face(PAVE, [(*polar(x, y, r - 0.4, TAU * i / 40), 0.06) for i in range(40)], (0, 0, 1))
    for i in range(9):
        p = polar(x, y, 9.5, TAU * i / 9)
        k.box(M((0.6, 0.47, 0.34)), 3.4, 1.2, 0.9, *p, 0.06, deg=math.degrees(TAU * i / 9) + 90)
        q = polar(x, y, 5.6, TAU * i / 9)
        k.lathe(PALE, [(0.7, 0.06), (0.7, 0.7)], 10, *q)
        bush(k, R, *q, 0.7, 0.9, 1.6, R.choice(GREENS), 7)
    near.done()
    sails.done()
    return k.done()


# ---------------------------------------------------------------- the lot
BUILD = {'flyer': flyer, 'flyer_wheel': flyer_wheel, 'flyer_cab': flyer_cab, 'grove': grove, 'golden': golden, 'silver': silver,
         'flower': flower_dome, 'cloud': cloud_forest, 'helix': helix, 'artscience': artscience, 'esplanade': esplanade, 'shoppes': shoppes}
for i, (name, f) in enumerate((n, f) for n, f in BUILD.items() if not ONLY or n in ONLY):
    f()
    for o in [o for o in bpy.data.objects if o.name.startswith('asset_') and not o.location.x]:
        place(o, 1.0 + i * 600.0)
if not ONLY:
    os.makedirs(OUT, exist_ok=True)
    path, tmp = os.path.join(OUT, 'landmarks_singapore.glb'), tempfile.mkdtemp()
    raw = os.path.join(tmp, 'landmarks_singapore.glb')
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_yup=True, export_apply=True)
    # (packed by the game's own script, which leaves out what the game can work out itself: needs npm install)
    subprocess.run(['node', os.path.join(HERE, '..', 'scripts', 'slim-landmarks.mjs'), raw, path], check=True, cwd=os.path.dirname(HERE))
    shutil.rmtree(tmp)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
if PREVIEW:
    for name in [o.name for o in bpy.data.objects if o.name.startswith('asset_')]:   # (the fine parts are shown with what they belong to)
        o = bpy.data.objects[name]
        for end, to in (('_near', ''), ('_sails', ''), ('_cables', '_wheel')):
            if name.endswith(end):
                for c in list(o.children):
                    c.parent = bpy.data.objects[name[:-len(end)] + to]
        if not o.children:
            bpy.data.objects.remove(o)
    if os.environ.get('NOGLASS'):
        for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials[0].name.startswith('W_')]:
            bpy.data.objects.remove(o)
    preview(PREVIEW, view=tuple(float(v) for v in os.environ.get('VIEW', '0.55,-1.4,0.42').split(',')), dist=float(os.environ.get('DIST', 2.1)), size=900, suffix=os.environ.get('SUFFIX', ''))
print('DONE')
