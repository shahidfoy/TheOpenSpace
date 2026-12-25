"""Models and bakes the street's leaves: the foliage atlas (public/textures/veg/), procedural, MIT.

Run:  blender --background --factory-startup --python blender/build_foliage.py -- public/textures/veg

Every leaf is a small modelled mesh (folded along its midrib, curled at the tip, with its own veins), set on twigs into
sprays, vines, tufts of grass and flowers. The whole atlas is laid out on one sheet and photographed from straight above
twice: once for colour (flat painted tints, a two-tone fold, soft shade where leaves lie over one another; no light of
its own beyond that, the game lights it) and once for the leaves' own normals. Bark is painted from noise below.

Out:  leaves.webp (colour, alpha cut-out), leaves-n.webp (red, green: the leaf's normal; blue: how open it lies, 0 deep
in the spray .. 1 on top), and half-size ones for phones. The cells (CELLS) must match src/render/veg/atlas.js.
"""
import math
import os
import subprocess
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/textures/veg')
os.makedirs(OUT, exist_ok=True)
W, H = 2048, 2560

# name: x, y (from the top), width, height in pixels
CELLS = {
    'broad': (0, 0, 512, 512), 'broad2': (512, 0, 512, 512), 'ginkgo': (1024, 0, 512, 512), 'plane': (1536, 0, 512, 512),
    'maple': (0, 512, 512, 512), 'blossom': (512, 512, 512, 512), 'small': (1024, 512, 512, 512), 'needle': (1536, 512, 512, 512),
    'bamboo': (0, 1024, 512, 512), 'tropical': (512, 1024, 512, 512), 'olive': (1024, 1024, 512, 512), 'ivy': (1536, 1024, 512, 512),
    'frond': (0, 1536, 256, 512), 'strand': (256, 1536, 128, 512), 'strand2': (384, 1536, 128, 512),
    'grass': (512, 1536, 512, 256), 'weeds': (512, 1792, 256, 256), 'sprig': (768, 1792, 256, 256),
    'flowers': (1024, 1536, 512, 512),
    'fern': (1536, 1536, 256, 256), 'hedge': (1792, 1536, 256, 256), 'moss': (1536, 1792, 512, 256),
}
BARKS = [('brown', 256), ('pine', 256), ('birch', 256), ('palm', 256), ('grey', 256), ('plane', 256), ('bamboo', 128), ('cactus', 128), ('vine', 128), ('stem', 128)]


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ---------------------------------------------------------------- leaf shapes
# long leaves: half width along the leaf (0 at the stalk .. 1 at the tip)
def profile(kind, t):
    if kind == 'oval':
        return 0.27 * np.sin(np.pi * t ** 0.85) ** 0.85 * (1 + 0.09 * (np.arange(len(t)) % 2))
    if kind == 'round':
        return 0.36 * np.sin(np.pi * t ** 0.8) ** 0.75
    if kind == 'lance':
        return 0.085 * np.sin(np.pi * t ** 0.7) ** 0.8
    if kind == 'olive':
        return 0.12 * np.sin(np.pi * t ** 0.9) ** 0.8
    if kind == 'needle':
        return 0.018 * (1 - t ** 3)
    if kind == 'blade':
        return 0.028 * (1 - t ** 1.6) * (0.75 + 0.5 * np.sin(np.pi * np.minimum(1, t * 1.4)))
    if kind == 'petal':
        return 0.4 * np.sin(np.pi * t ** 1.25 * 0.93) ** 0.8
    if kind == 'big':
        return 0.36 * np.sin(np.pi * t ** 0.72) ** 0.8 * (1 - 0.22 * (np.arange(len(t)) % 3 == 1) * (t > 0.2) * (t < 0.9))
    raise KeyError(kind)


# lobed leaves: the right half of the outline, stalk to tip, drawn round a centre
LOBED = {
    'ivy': (0.40, [(0, 0.10), (0.16, -0.03), (0.36, 0.03), (0.50, 0.22), (0.36, 0.38), (0.47, 0.62), (0.24, 0.66), (0.12, 0.86), (0, 1.0)]),
    'ivy2': (0.36, [(0, 0.08), (0.2, -0.05), (0.42, 0.1), (0.46, 0.34), (0.32, 0.58), (0.14, 0.82), (0, 1.0)]),
    'plane': (0.40, [(0, 0.08), (0.22, -0.02), (0.44, 0.02), (0.36, 0.2), (0.62, 0.36), (0.50, 0.44), (0.56, 0.66), (0.34, 0.60), (0.2, 0.68), (0.14, 0.86), (0, 1.02)]),
    'maple': (0.36, [(0, 0.10), (0.24, -0.04), (0.15, 0.16), (0.52, 0.2), (0.24, 0.36), (0.50, 0.70), (0.15, 0.54), (0.10, 0.72), (0, 1.0)]),
    'ginkgo': (0.50, [(0, 0.0), (0.05, 0.3), (0.44, 0.60), (0.55, 0.76), (0.47, 0.88), (0.33, 0.95), (0.20, 0.99), (0.08, 0.97), (0, 0.80)]),
    'clover': (0.5, [(0, 0.0), (0.16, 0.2), (0.4, 0.55), (0.38, 0.85), (0.18, 0.98), (0, 0.88)]),
}
VEIN = {'ivy': 1, 'ivy2': 1, 'plane': 1, 'maple': 1, 'ginkgo': 2, 'clover': 3, 'needle': 3, 'blade': 3, 'petal': 3, 'lance': 4, 'olive': 4}


def leaf_mesh(kind, fold, curl, wave=0.0):
    """(verts n x 3, faces, uv n x 2, edge n): along +y, facing +z, one long"""
    if kind in LOBED:
        cy, half = LOBED[kind]
        half = np.array(half)
        ring = np.concatenate([half, half[-2:0:-1] * [-1, 1]])
        n = len(ring)
        c = np.array([0, cy])
        mid = c + (ring - c) * 0.55
        xy = np.concatenate([[c], mid, ring])
        edge = np.concatenate([[0], np.full(n, 0.3), np.ones(n)])
        F = []
        for i in range(n):
            j = (i + 1) % n
            F.append((0, 1 + j, 1 + i))
            F.append((1 + i, 1 + j, 1 + n + j, 1 + n + i))
    else:
        rows = {'needle': 3, 'blade': 7, 'lance': 6, 'olive': 5, 'petal': 6}.get(kind, 14)
        t = np.linspace(0, 1, rows)
        hw = profile(kind, np.clip(t, 0.0, 1.0))
        us = np.array([-1, -0.5, 0, 0.5, 1]) if rows > 3 else np.array([-1, 0, 1])
        m = len(us)
        xy = np.array([(u * w, y) for y, w in zip(t, hw) for u in us])
        edge = np.array([abs(u) for _ in t for u in us])
        F = [(r * m + k, r * m + k + 1, (r + 1) * m + k + 1, (r + 1) * m + k) for r in range(rows - 1) for k in range(m - 1)]
    x, y = xy[:, 0], xy[:, 1]
    z = -fold * np.abs(x) - curl * y * y + wave * np.sin(y * 11 + x * 7) * edge * 0.05
    return np.column_stack([x, y, z]), F, xy, edge


class Sheet:
    """One mesh for the whole atlas; each cell's leaves are placed in cell units (-1..1 across the shorter side)."""

    def __init__(self):
        self.v, self.f, self.tint, self.luv, self.n = [], [], [], [], 0

    def cell(self, name, seed):
        x, y, w, h = CELLS[name]
        self.w2, self.h2 = w / 2, h / 2
        self.cx, self.cy = x + w / 2, -(y + h / 2)
        self.s = min(w, h) / 2
        self.ax, self.ay = self.w2 / self.s, self.h2 / self.s  # the cell's half extents in cell units
        self.R = np.random.RandomState(seed)
        self.name = name
        return self

    def add(self, V, F, tint, uv, edge, kind=0, openness=1.0):
        # (kept inside its own cell, whatever a leaf's reach: a sliver of the next plant showed along a card's edge)
        V = V.copy()
        mx, my = self.ax * 0.965, self.ay * 0.975
        V[:, 0] = np.clip(V[:, 0], -mx, mx)
        V[:, 1] = np.clip(V[:, 1], -my, my)
        P = np.column_stack([self.cx + V[:, 0] * self.s, self.cy + V[:, 1] * self.s, V[:, 2] * self.s])
        k = self.n
        self.v.append(P)
        self.f += [tuple(i + k for i in q) for q in F]
        self.tint.append(np.column_stack([np.tile(tint, (len(V), 1)), np.full(len(V), openness)]))
        self.luv.append(np.column_stack([uv, edge, np.full(len(V), kind / 10)]))
        self.n += len(V)

    def leaf(self, kind, p, d, up, L, tint, fold=0.35, curl=0.25, openness=1.0, wave=0.5):
        V, F, uv, edge = leaf_mesh(kind, fold, curl, wave)
        d = np.asarray(d, float)
        d /= np.linalg.norm(d) + 1e-9
        side = np.cross(d, np.asarray(up, float))
        side /= np.linalg.norm(side) + 1e-9
        n = np.cross(side, d)
        Q = np.asarray(p, float) + L * (V[:, :1] * side + V[:, 1:2] * d + V[:, 2:] * n)
        self.add(Q, F, tint, uv, edge, VEIN.get(kind, 0), openness)

    def stem(self, pts, r0, r1, tint):
        """a thin stalk along pts: a ribbon rounded off toward the viewer"""
        pts = np.asarray(pts, float)
        V, F, E = [], [], []
        for i, p in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
            s = np.array([d[1], -d[0], 0.0])
            s /= np.linalg.norm(s) + 1e-9
            r = r0 + (r1 - r0) * i / (len(pts) - 1)
            V += [p - s * r, p + np.array([0, 0, r]), p + s * r]
            E += [1, 0, 1]
            if i:
                a = (i - 1) * 3
                F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
        V = np.array(V)
        self.add(V, F, tint, np.zeros((len(V), 2)) + [0.3, 0.5], np.array(E) * 0.4, 3)


def tints(R, pal, k=0.10):
    """a leaf's own colour: somewhere between the palette's, a little lighter or darker"""
    w = R.dirichlet(np.full(len(pal), 0.55))
    c = sum(hexc(h) * a for h, a in zip(pal, w))
    return np.clip(c * (1 + R.uniform(-k, k)), 0, 1)


def twig(R, a, r0, r1, z0, z1, bend=0.35, n=7):
    """a twig running out from near the middle of the cell, sagging as it goes"""
    b = R.uniform(-bend, bend)
    out = []
    for t in np.linspace(0, 1, n):
        r = r0 + (r1 - r0) * t
        out.append((math.sin(a + b * t) * r, math.cos(a + b * t) * r, z0 + (z1 - z0) * t ** 1.4))
    return np.array(out)


def spray(S, kind, pal, L, twigs, per, reach=0.80, wood='#6b5a44', bare=0.0, fill=16, flat=0.9, lay=0.9, kinds=None, droop=0.18):
    """A spray of leaves seen from outside the crown: twigs in three tiers, the lowest longest, leaves alternate along
    them, a few more over the middle; the tips stand clear so the outline is made of leaves, not of a ball"""
    R = S.R
    kinds = kinds or [kind]
    for tier in range(3):
        k = twigs[tier]
        a0 = R.uniform(0, 6.28)
        for q in range(k):
            a = a0 + (q + R.uniform(-0.3, 0.3)) / k * 6.283
            rr = reach * (1.0, 0.78, 0.5)[tier] * R.uniform(0.74, 1.0) - L * 0.62
            zt = (0.0, 0.22, 0.42)[tier]
            T = twig(R, a, 0.02, max(0.12, rr), zt + 0.12, zt - 0.1)
            # (each twig starts from its own spot, off to one side: from one middle they made a pinwheel)
            hub = np.array([R.normal(0, 0.15), R.normal(0, 0.15), 0])
            T = T + hub * (1 - np.linspace(0, 1, len(T)))[:, None]
            S.stem(T, 0.012, 0.005, hexc(wood) * R.uniform(0.8, 1.1))
            m = per[tier]
            opn = (0.3, 0.66, 1.0)[tier]
            for i in range(m):
                t = bare + (1 - bare) * (i + 0.6) / m
                j = min(len(T) - 2, int(t * (len(T) - 1)))
                fr = t * (len(T) - 1) - j
                p = T[j] * (1 - fr) + T[j + 1] * fr
                d = T[j + 1] - T[j]
                d = d / (np.linalg.norm(d) + 1e-9)
                last = i == m - 1
                off = 0 if last else (1 if (i + q) % 2 else -1) * R.uniform(0.6, 1.15)
                ca, sa = math.cos(off), math.sin(off)
                dd = np.array([d[0] * ca + d[1] * sa, -d[0] * sa + d[1] * ca - droop, R.uniform(-0.25, 0.12)])
                up = np.array([R.uniform(-1, 1) * (1 - lay * 0.5), R.uniform(-1, 1) * (1 - lay * 0.5), flat + 0.3])
                S.leaf(kinds[R.randint(len(kinds))], p, dd, up, L * R.uniform(0.72, 1.12) * (1.0 if last else 0.95), tints(R, pal), R.uniform(0.15, 0.5), R.uniform(0.05, 0.4), opn)
    for i in range(fill):
        a, r = R.uniform(0, 6.28), math.sqrt((i + R.uniform()) / fill) * reach * 0.46
        d = np.array([math.sin(a) * 0.6 + R.normal(0, 0.8), math.cos(a) * 0.6 + R.normal(0, 0.8) - droop, R.uniform(-0.1, 0.25)])
        S.leaf(kinds[R.randint(len(kinds))], (math.sin(a) * r - d[0] * L * 0.4, math.cos(a) * r - d[1] * L * 0.4, 0.62 + 0.12 * (1 - r) - i * 0.006), d, (R.uniform(-0.4, 0.4), R.uniform(-0.4, 0.4), 1), L * R.uniform(0.7, 1.05), tints(R, pal), R.uniform(0.15, 0.45), R.uniform(0.1, 0.35), 1.0)


def flower(S, p, r, pal, eye='#e0a63c', petals=5, tilt=0.3):
    R = S.R
    a0 = R.uniform(0, 6.28)
    c = tints(R, pal, 0.05)
    up = np.array([R.uniform(-tilt, tilt), R.uniform(-tilt, tilt), 1])
    for k in range(petals):
        a = a0 + k / petals * 6.283
        S.leaf('petal', np.asarray(p) + [math.sin(a) * r * 0.08, math.cos(a) * r * 0.08, 0], (math.sin(a), math.cos(a), 0.25), up, r, c * R.uniform(0.95, 1.03), -0.2, 0.35, 1.0, 0)
    for k in range(3):
        a = k * 2.1 + a0
        S.leaf('petal', np.asarray(p) + [math.sin(a) * r * 0.02, math.cos(a) * r * 0.02, r * 0.12], (math.sin(a), math.cos(a), 0), up, r * 0.24, hexc(eye), 0, 0, 1.0, 0)


S = Sheet()
GREENS = ['#5f7d47', '#7d9150', '#4c7656', '#8c9a58', '#567a4c']
S.cell('broad', 11)
spray(S, 'oval', GREENS, 0.36, (11, 9, 6), (6, 5, 4), 0.94)
S.cell('broad2', 12)
spray(S, 'oval', GREENS, 0.33, (8, 6, 4), (6, 5, 3), 0.95, fill=7, bare=0.2)
S.cell('ginkgo', 13)
spray(S, 'ginkgo', ['#7c9452', '#94a457', '#688a50', '#a3ab60'], 0.32, (10, 8, 6), (6, 5, 4), 0.94, fill=15, wood='#7a6a52', droop=0.3)
S.cell('plane', 14)
spray(S, 'plane', ['#667f48', '#849352', '#557a52', '#93995a'], 0.42, (9, 7, 5), (4, 4, 3), 0.95, fill=10, droop=0.25)
S.cell('maple', 15)
spray(S, 'maple', ['#a8483a', '#c4633f', '#8d3b3b', '#d07f4a'], 0.36, (10, 8, 6), (5, 4, 4), 0.94, fill=14, wood='#5b4038', droop=0.22)
S.cell('small', 16)
spray(S, 'round', ['#6e8b4c', '#8b9c54', '#567c50', '#9ba75f'], 0.25, (13, 10, 7), (8, 6, 5), 0.94, fill=26)
S.cell('bamboo', 17)
spray(S, 'lance', ['#6f9150', '#8ba458', '#5b8450', '#a0ad66'], 0.62, (12, 9, 7), (4, 4, 3), 0.96, wood='#8a9a5a', fill=20, droop=0.5)
S.cell('olive', 18)
spray(S, 'olive', ['#7f8f74', '#96a488', '#687a62', '#a9b39a'], 0.36, (13, 10, 7), (8, 7, 5), 0.95, wood='#7d766a', fill=20)
S.cell('tropical', 19)
spray(S, 'big', ['#3f7a57', '#5a8d58', '#33695a', '#78a062'], 0.72, (8, 6, 4), (2, 2, 2), 0.97, fill=8, droop=0.4)
S.cell('ivy', 20)
IVY = ['#4a6f4c', '#5f8050', '#3d6350', '#76905a', '#53774a']
spray(S, 'ivy', IVY, 0.33, (12, 10, 7), (6, 5, 4), 0.95, wood='#6a5a45', fill=20, kinds=['ivy', 'ivy', 'ivy2'], droop=0.35)
S.cell('sprig', 21)
spray(S, 'ivy', IVY + ['#93a465'], 0.42, (5, 3, 0), (4, 3, 1), 0.95, wood='#6a5a45', fill=3, kinds=['ivy', 'ivy2'], droop=0.35)
S.cell('hedge', 22)
spray(S, 'round', ['#55784a', '#6d8b50', '#446c50', '#829858'], 0.32, (12, 9, 7), (5, 4, 4), 0.97, fill=22)
S.cell('blossom', 23)
spray(S, 'oval', ['#9a7a58', '#8f9060'], 0.2, (9, 5, 0), (3, 2, 1), 0.92, wood='#5b4640', fill=0)
for i in range(120):
    a, r = S.R.uniform(0, 6.28), math.sqrt(S.R.uniform()) * 0.82
    r = r * (0.86 + 0.14 * math.sin(a * 5 + 1))
    flower(S, (math.sin(a) * r, math.cos(a) * r, 0.1 + 0.4 * (1 - r) + i * 0.002), S.R.uniform(0.1, 0.145), ['#f1c3d2', '#fbe3ea', '#e6a5bd'], '#c9607f', tilt=0.6)

# pine: tufts of needles on a few twigs
S.cell('needle', 24)
R = S.R
for q in range(30):
    a, r = q * 2.4 + R.uniform(-0.3, 0.3), 0.64 * math.sqrt((30 - q) / 30) * R.uniform(0.85, 1.0)
    c = np.array([math.sin(a) * r, math.cos(a) * r, q * 0.02])
    ax = np.array([math.sin(a), math.cos(a), 0.5])
    n = 30
    for k in range(n):
        s = R.normal(0, 0.75)
        d = np.array([ax[0] * math.cos(s) + ax[1] * math.sin(s), -ax[0] * math.sin(s) + ax[1] * math.cos(s) + 0.15, R.uniform(-0.2, 0.6)])
        S.leaf('needle', c, d, (0, 0, 1), R.uniform(0.26, 0.40), tints(R, ['#456a58', '#557a5a', '#3a5f56', '#6d8b63']) * (0.8 + 0.25 * q / 29), 0, 0.2, 0.35 + 0.65 * q / 29, 0)

# one palm frond, stalk at the bottom
S.cell('frond', 25)
R = S.R
for i in range(58):
    t = 0.05 + 0.92 * i / 58
    y = -1.9 + 3.75 * t
    ln = 0.95 * math.sin(min(1, t * 1.05 + 0.08) * math.pi) ** 0.55 + 0.12
    for s in (-1, 1):
        a = s * (1.25 - 0.62 * t) + R.uniform(-0.06, 0.06)
        S.leaf('lance', (0, y, 0.2 - 0.002 * i), (math.sin(a), math.cos(a) - 0.1, -0.15), (s * 0.5, 0, 1), ln, tints(R, ['#5f8450', '#7a9656', '#4d7656']), 0.8, 0.15, 0.6 + 0.4 * (i % 2), 0)
S.stem([(0, y, 0.25) for y in np.linspace(-1.95, 1.7, 8)], 0.035, 0.01, hexc('#8d9460'))

# hanging vines, rooted at the bottom of their cell and running up it (the game hangs them the other way up)
for name, seed, Lf, gap in (('strand', 26, 0.62, 0.20), ('strand2', 27, 0.46, 0.30)):
    S.cell(name, seed)
    R = S.R
    path = lambda y: 0.16 * math.sin(y * 1.5 + seed)
    S.stem([(path(y), y, 0) for y in np.linspace(-3.95, 3.6, 24)], 0.045, 0.015, hexc('#6d6248'))
    y, i = -3.8, 0
    while y < 3.35:
        t = (y + 3.8) / 7.3
        s = 1 if i % 2 else -1
        a = s * R.uniform(0.7, 1.5)
        S.leaf('ivy' if R.uniform() < 0.7 else 'ivy2', (path(y), y, 0.05 + 0.1 * R.uniform()), (math.sin(a), math.cos(a), 0.1), (s * 0.3, 0.2, 1), Lf * R.uniform(0.75, 1.15) * (1.1 - 0.55 * t), tints(R, IVY + (['#93a465'] if t > 0.6 else [])), 0.35, 0.3, R.uniform(0.5, 1.0))
        y += gap * R.uniform(0.7, 1.3) * (1 - 0.3 * t)
        i += 1

# grass: blades from the bottom edge, seed heads here and there
S.cell('grass', 28)
R = S.R
for i in range(170):
    x = R.uniform(-1.75, 1.75)
    hgt = R.uniform(0.7, 1.75) * (1 - 0.32 * abs(x) / 1.75)
    ln = R.normal(0, 0.28) + x * 0.12
    S.leaf('blade', (x, -0.99, i * 0.002), (ln, 1, 0), (R.uniform(-0.9, 0.9), 0, 1), hgt, tints(R, ['#65824a', '#83944f', '#4f7650', '#a0a363']) * (0.72 + 0.3 * i / 170), 0.3, R.uniform(-0.3, 0.5), 0.35 + 0.65 * i / 170, 0)

# weeds: a rosette of jagged leaves, clover and a dandelion or two, from the bottom edge
S.cell('weeds', 29)
R = S.R
for i in range(26):
    a = R.uniform(-1.35, 1.35)
    S.leaf('oval' if i % 3 else 'lance', (R.uniform(-0.35, 0.35), -0.97, i * 0.012), (math.sin(a), math.cos(a) * 0.9 + 0.15, 0.1), (0, -0.4, 1), R.uniform(0.6, 1.25), tints(R, ['#66854c', '#81964f', '#527a52']) * (0.75 + 0.3 * i / 26), 0.4, 0.4, 0.35 + 0.65 * i / 26)
for i in range(9):
    x, y = R.uniform(-0.8, 0.8), R.uniform(-0.3, 0.45)
    S.stem([(x * 0.4, -0.97, 0.3), (x * 0.8, (y - 0.97) / 2, 0.35), (x, y, 0.4)], 0.014, 0.01, hexc('#7f9258'))
    if i < 3:
        flower(S, (x, y, 0.45), 0.15, ['#e3bd4e', '#ecd06c'], '#c98f32', petals=11, tilt=0.6)
    else:
        for k in range(3):
            a = k * 2.094 + R.uniform(0, 0.5)
            S.leaf('clover', (x, y, 0.42), (math.sin(a), math.cos(a), 0), (0, 0, 1), 0.24, tints(R, ['#6f9155', '#84a060']), 0.3, 0.1)

S.cell('fern', 30)
R = S.R
for f in range(13):
    a = f / 13 * 6.283 + R.uniform(-0.15, 0.15)
    ln = R.uniform(0.75, 0.95)
    T = twig(R, a, 0.03, ln, 0.3 - f * 0.01, 0.0, 0.3, 16)
    S.stem(T, 0.014, 0.005, hexc('#7a8a55'))
    c = tints(R, ['#5c8150', '#769253', '#4a7355'])
    for i in range(1, 15):
        t = i / 15
        d = T[i + 1] - T[i]
        d = d / np.linalg.norm(d)
        for s in (-1, 1):
            dd = np.array([d[0] * 0.35 + s * d[1], d[1] * 0.35 - s * d[0], 0.05])
            S.leaf('olive', T[i], dd, (0, 0, 1), 0.27 * math.sin((1 - t) * 2.5 + 0.35), c * R.uniform(0.92, 1.08), 0.3, 0.2, 0.55 + 0.45 * (f % 2), 0)

S.cell('flowers', 31)
spray(S, 'round', ['#587b4c', '#708c52', '#476d50'], 0.27, (12, 9, 6), (6, 5, 4), 0.93, fill=16)
R = S.R
for i in range(46):
    a, r = R.uniform(0, 6.28), math.sqrt(R.uniform()) * 0.8
    pal = [['#e08aa6', '#f0b6c6'], ['#f4ece0', '#ffffff'], ['#a493cf', '#c4b6e2'], ['#e08aa6', '#d86f93']][int((a * 1.3 + r * 2) % 4)]
    flower(S, (math.sin(a) * r, math.cos(a) * r, 0.65 + i * 0.003), R.uniform(0.09, 0.14), pal, tilt=0.6)

# what grows round a trunk and along a wall's foot: a torn patch of moss and soil, clover and short blades over it
S.cell('moss', 32)
R = S.R
n = 72
ph = R.uniform(0, 6.28, 5)
ring = []
for i in range(n):
    a = i / n * 6.283
    r = 0.80 + 0.07 * math.sin(a * 3 + ph[0]) + 0.06 * math.sin(a * 7 + ph[1]) + 0.05 * math.sin(a * 13 + ph[2]) 
    ring.append((math.sin(a) * r * 2, math.cos(a) * r, 0))
V = np.array([(0, 0, 0)] + ring)
S.add(V, [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)], hexc('#7a6e5c'), V[:, :2] * 0 + [0.3, 0.5], np.zeros(n + 1), 3, 0.5)
for i in range(520):
    a, r = R.uniform(0, 6.28), R.uniform(0.25, 1) ** 0.6
    x, y = math.sin(a) * r * 1.62, math.cos(a) * r * 0.8
    q = R.uniform()
    dens = math.sin(x * 4 + 1) * math.sin(y * 6 + 2) + R.normal(0, 0.35)
    if dens < -0.2:
        continue
    if q < 0.55:
        S.leaf('round', (x, y, 0.02 + i * 0.0004), (R.normal(), R.normal(), 0.15), (0, 0, 1), R.uniform(0.09, 0.16), tints(R, ['#6b7f4c', '#84915a', '#58754f']), 0.2, 0.2, 0.8)
    elif q < 0.75:
        for k in range(3):
            b = k * 2.094 + a
            S.leaf('clover', (x, y, 0.05 + i * 0.0004), (math.sin(b), math.cos(b), 0), (0, 0, 1), 0.10, tints(R, ['#6f9155', '#88a060'], 0.05), 0.3, 0.1)
    else:
        for k in range(4):
            S.leaf('blade', (x, y, 0.05 + i * 0.0004), (R.normal(), R.normal(), 0.3), (0, 0, 1), R.uniform(0.2, 0.36), tints(R, ['#76894e', '#8f9a5c']), 0.3, 0.3)

# ---------------------------------------------------------------- the sheet in Blender
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
me = bpy.data.meshes.new('sheet')
me.from_pydata(np.concatenate(S.v).tolist(), [], S.f)
for nm, data in (('tint', S.tint), ('luv', S.luv)):
    at = me.attributes.new(nm, 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate(data).astype(np.float32).ravel())
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
me.update()
ob = bpy.data.objects.new('sheet', me)
sc.collection.objects.link(ob)
print('leaves: %d faces' % len(me.polygons))
cam = bpy.data.cameras.new('cam')
cam.type = 'ORTHO'
cam.ortho_scale = H
cam.clip_end = 5000
co = bpy.data.objects.new('cam', cam)
co.location = (W / 2, -H / 2, 2000)
sc.collection.objects.link(co)
sc.camera = co
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.film_transparent = True
sc.render.engine = 'CYCLES'
sc.cycles.samples = 48
sc.cycles.use_denoising = False
sc.cycles.pixel_filter_type = 'GAUSSIAN'
sc.cycles.filter_width = 1.2
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.color_depth = '16'


class X:
    """a shader value: node maths written as sums"""
    tree = None

    def __init__(self, s):
        self.s = s

    @staticmethod
    def op(o, *a):
        n = X.tree.nodes.new('ShaderNodeMath')
        n.operation = o
        for i, v in enumerate(a):
            if isinstance(v, X):
                X.tree.links.new(v.s, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return X(n.outputs[0])

    def __add__(a, b): return X.op('ADD', a, b)
    def __radd__(a, b): return X.op('ADD', b, a)
    def __sub__(a, b): return X.op('SUBTRACT', a, b)
    def __rsub__(a, b): return X.op('SUBTRACT', b, a)
    def __mul__(a, b): return X.op('MULTIPLY', a, b)
    def __rmul__(a, b): return X.op('MULTIPLY', b, a)
    def f(a, o, *b): return X.op(o, a, *b)

    def step(a, lo, hi):
        n = X.tree.nodes.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        X.tree.links.new(a.s, n.inputs['Value'])
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = lo, hi
        return X(n.outputs['Result'])


def material(which):
    m = bpy.data.materials.new(which)
    m.use_nodes = True
    t = X.tree = m.node_tree
    t.nodes.clear()
    N, Lk = t.nodes.new, t.links.new

    def attr(name):
        a = N('ShaderNodeAttribute')
        a.attribute_name = name
        s = N('ShaderNodeSeparateColor')
        Lk(a.outputs['Color'], s.inputs[0])
        return [X(s.outputs[i]) for i in range(3)] + [X(a.outputs['Alpha'])], a.outputs['Color']
    (_, _, _, opn), col = attr('tint')
    (x, y, edge, kind), _ = attr('luv')
    geo = N('ShaderNodeNewGeometry')
    ns = N('ShaderNodeSeparateXYZ')
    Lk(geo.outputs['Normal'], ns.inputs[0])
    nx, ny, nz = (X(ns.outputs[i]) for i in range(3))
    ao = N('ShaderNodeAmbientOcclusion')
    ao.samples = 12
    ao.inputs['Distance'].default_value = 60
    aov = X(ao.outputs['AO'])
    em = N('ShaderNodeEmission')
    out = N('ShaderNodeOutputMaterial')
    Lk(em.outputs[0], out.inputs[0])
    comb = N('ShaderNodeCombineColor')
    if which == 'normal':
        vals = (nx * 0.5 + 0.5, ny * 0.5 + 0.5, (aov * 0.6 + 0.4) * opn)
        for i, v in enumerate(vals):
            Lk(v.s, comb.inputs[i])
        Lk(comb.outputs[0], em.inputs[0])
        return m
    ax = x.f('ABSOLUTE')
    is_ = lambda k: (kind * 10).f('COMPARE', k, 0.3)
    mid = 1 - ax.step(0.008, 0.024)
    sd = ((y - ax * 0.8) * 7.0).f('FRACT')
    side = 1 - (sd - 0.5).f('ABSOLUTE').step(0.02, 0.13)
    ang = x.f('ARCTAN2', y - 0.06)
    rad = ((x * x) + (y - 0.06) * (y - 0.06)).f('SQRT')
    palm = mid
    for a in (0.62, 1.2):
        palm = palm.f('MAXIMUM', 1 - ((ang.f('ABSOLUTE') - a).f('SINE').f('ABSOLUTE') * rad).step(0.007, 0.022))
    fan = 1 - ((ang * 9.0).f('FRACT') - 0.5).f('ABSOLUTE').step(0.05, 0.25)
    vein = is_(0) * mid.f('MAXIMUM', side * 0.45) + is_(1) * palm + is_(2) * fan * 0.4 + is_(4) * mid * 0.7
    # the painter's two tones: the half of the leaf tipped toward the upper left takes the light, with a clean step at the fold
    key = nx * -0.45 + ny * 0.55 + nz * 0.7
    lit = key.step(0.60, 0.78)
    val = (0.80 + 0.26 * lit) * (0.86 + 0.18 * y.f('MINIMUM', 1.0)) + vein * 0.10 + edge.step(0.82, 1.0) * 0.07
    shade = (aov * (0.55 + 0.45 * opn)).step(0.12, 0.85)
    mixn = N('ShaderNodeMix')
    mixn.data_type = 'RGBA'
    Lk(shade.s, mixn.inputs['Factor'])
    cols = [s for s in mixn.inputs if s.type == 'RGBA']
    mul = N('ShaderNodeVectorMath')
    mul.operation = 'MULTIPLY'
    Lk(col, mul.inputs[0])
    mul.inputs[1].default_value = (0.50, 0.63, 0.70)  # (deep in the spray: cooler, never black)
    Lk(mul.outputs[0], cols[0])
    Lk(col, cols[1])
    sc_ = N('ShaderNodeVectorMath')
    sc_.operation = 'SCALE'
    Lk([o for o in mixn.outputs if o.type == 'RGBA'][0], sc_.inputs[0])
    Lk(val.s, sc_.inputs['Scale'])
    Lk(sc_.outputs[0], em.inputs[0])
    return m


def shoot(which):
    me.materials.clear()
    me.materials.append(material(which))
    sc.view_settings.view_transform = 'Raw'  # (the tints are display colours already: kept as they are)
    f = os.path.join(bpy.app.tempdir, which + '.png')
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    a = np.empty(W * H * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(H, W, 4)[::-1].copy()  # (top row first)


try:  # (the graphics chip if there is one Cycles can use; the processor does as well, slower)
    pr = bpy.context.preferences.addons['cycles'].preferences
    for ty in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            pr.compute_device_type = ty
            pr.get_devices()
            if any(d.type == ty for d in pr.devices):
                for d in pr.devices:
                    d.use = d.type == ty
                sc.cycles.device = 'GPU'
                break
        except Exception:
            pass
except Exception as e:
    print('cpu', e)
rgba, nrm = shoot('colour'), shoot('normal')


# ---------------------------------------------------------------- bark, from noise that joins up all round and up and down
def noise(w, h, nx_, ny_, seed):
    g = np.random.RandomState(seed).uniform(size=(ny_, nx_))
    x = np.arange(w) / w * nx_
    y = np.arange(h) / h * ny_
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, (y - yi)[:, None]
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    g2 = lambda j, i: g[np.ix_(j % ny_, i % nx_)]
    return (g2(yi, xi) * (1 - fx) + g2(yi, xi + 1) * fx) * (1 - fy) + (g2(yi + 1, xi) * (1 - fx) + g2(yi + 1, xi + 1) * fx) * fy


def cells(w, h, n, seed, sx=1.0, sy=1.0, wob=16):
    """distance to the nearest and second nearest of n points, and which: plates"""
    r = np.random.RandomState(seed)
    P = r.uniform(size=(n, 2)) * [w, h]
    X_, Y_ = np.meshgrid(np.arange(w), np.arange(h))
    X_ = X_ + (noise(w, h, 9, 14, seed + 1) - 0.5) * wob + (noise(w, h, 24, 40, seed + 2) - 0.5) * wob * 0.5
    Y_ = Y_ + (noise(w, h, 9, 14, seed + 3) - 0.5) * wob * 2
    d1, d2, idn = np.full((h, w), 1e9), np.full((h, w), 1e9), np.zeros((h, w), int)
    for i, (px, py) in enumerate(P):
        dx = np.abs(X_ - px)
        dx = np.minimum(dx, w - dx) * sx
        dy = np.abs(Y_ - py)
        dy = np.minimum(dy, h - dy) * sy
        d = np.hypot(dx, dy)
        near = d < d1
        d2 = np.where(near, d1, np.minimum(d2, d))
        idn = np.where(near, i, idn)
        d1 = np.where(near, d, d1)
    return d1, d2, idn


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(t, cols):
    cols = np.array([hexc(c) for c in cols])
    t = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(t.astype(int), len(cols) - 2)
    f = (t - i)[..., None]
    return cols[i] * (1 - f) + cols[i + 1] * f


def bark(name, w, h=512):
    n1, n2 = noise(w, h, 5, 4, 3), noise(w, h, 16, 24, 4)
    fine = noise(w, h, 48, 60, 5)
    wob = lambda a, k: np.take_along_axis(a, (np.arange(w)[None] + (noise(w, h, 4, 7, 9) * k).astype(int)) % w, 1)
    if name in ('brown', 'vine', 'stem'):
        r = wob(noise(w, h, 13 if w > 128 else 7, 5, 6), 40)
        ht = 0.7 * (1 - np.abs(r * 2 - 1)) + 0.2 * n2 + 0.1 * fine
        ht = ss(0.15, 0.85, ht)
        cols = {'brown': ['#4a3f3d', '#6a5a50', '#8a7462', '#a58d74'], 'vine': ['#4b4a3a', '#6b6448', '#8a8060'], 'stem': ['#5a5240', '#7c7250', '#979066']}[name]
    elif name == 'pine':
        d1, d2, idn = cells(w, h, 60, 7, 1.7, 0.55, 14)
        gap = ss(1, 15, d2 - d1)
        ht = gap * (0.62 + 0.38 * np.random.RandomState(2).uniform(size=60)[idn]) * (0.85 + 0.15 * fine)
        cols = ['#443a3c', '#65504a', '#84675a', '#a08573']
    elif name == 'birch':
        ht = 0.82 + 0.18 * n1
        c = ramp(n1, ['#cfcac2', '#e6e2da', '#efece6'])
        rs = np.random.RandomState(8)
        for _ in range(46):
            cx, cy, l, t = rs.uniform(0, w), rs.uniform(0, h), rs.uniform(10, 70), rs.uniform(1.5, 5)
            X_, Y_ = np.meshgrid(np.arange(w), np.arange(h))
            dx = np.abs(X_ - cx)
            dx = np.minimum(dx, w - dx)
            k = ss(1.15, 0.8, np.hypot(dx / l, (np.minimum(np.abs(Y_ - cy), h - np.abs(Y_ - cy))) / t))[..., None]
            c = c * (1 - k) + hexc('#5a5254') * k
            ht = ht - 0.4 * k[..., 0]
        return c, ht
    elif name == 'palm':
        y = (np.arange(h)[:, None] / h * 26 + 0.35 * noise(w, h, 4, 2, 3)) % 1
        ht = (0.25 + 0.75 * y ** 0.7) * (0.8 + 0.2 * fine)
        cols = ['#57504a', '#7f7464', '#9d907a', '#b3a68e']
    elif name == 'grey':
        ht = 0.55 + 0.25 * (n1 - 0.5) + 0.25 * (n2 - 0.5) + 0.12 * fine
        cols = ['#5f5e60', '#7f7d7a', '#9a9890', '#adaaa0']
    elif name == 'plane':  # (a London plane sheds its bark in plates: cream, olive and grey-brown patches)
        d1, d2, idn = cells(w, h, 60, 12, 1.5, 0.6, 40)
        k = np.random.RandomState(5).randint(0, 4, 60)[idn]
        c = np.array([hexc(q) for q in ('#979283', '#b5af9b', '#a5a18d', '#8b8679')])[k]
        e = ss(0, 5, d2 - d1)
        ht = np.array([0.8, 0.35, 0.55, 0.95])[k] * (0.85 + 0.15 * e) + 0.08 * fine
        return c * (0.93 + 0.07 * e + 0.08 * (n2 - 0.5))[..., None], ht
    elif name == 'bamboo':
        y = np.arange(h)[:, None] / h * 6 % 1
        ring_ = np.exp(-((y - 0.5) / 0.02) ** 2)
        ht = np.broadcast_to(0.6 + 0.4 * ring_, (h, w))
        c = ramp(0.5 + 0.35 * (n1 - 0.5) + 0.12 * np.sin(np.arange(w) / w * 6.283)[None], ['#6d8850', '#87a05c', '#a3b272'])
        k = np.exp(-((y - 0.475) / 0.012) ** 2)[..., None]
        return c * (1 - 0.45 * k) + 0.12 * ring_[..., None], ht
    else:  # cactus
        u = np.arange(w)[None] / w * 6 % 1
        ht = np.broadcast_to(np.sin(u * np.pi) ** 0.6, (h, w)).copy()
        c = ramp(ht * 0.8 + 0.2 * n1, ['#47684e', '#5f8259', '#7f9a68'])
        dots = (np.abs(u - 0.5) < 0.05) & ((np.arange(h)[:, None] % 32) < 5)
        return np.where(dots[..., None], hexc('#ddd4b4'), c), ht
    c = ramp(ht * 0.85 + 0.15 * n1, cols)
    mossy = ss(0.62, 0.8, n1)[..., None] * (0.35 if name in ('brown', 'grey') else 0)
    return c * (1 - mossy) + hexc('#77805a') * mossy, ht


x0 = 0
for name, w in BARKS:
    c, ht = bark(name, w)
    dx = np.roll(ht, 1, 1) - np.roll(ht, -1, 1)
    dy = np.roll(ht, -1, 0) - np.roll(ht, 1, 0)  # (rows run down, up is +)
    k = 2.2
    nl = np.sqrt((dx * k) ** 2 + (dy * k) ** 2 + 1)
    rgba[2048:, x0:x0 + w, :3] = c
    rgba[2048:, x0:x0 + w, 3] = 1
    nrm[2048:, x0:x0 + w] = np.stack([dx * k / nl * 0.5 + 0.5, dy * k / nl * 0.5 + 0.5, 0.55 + 0.45 * np.clip(ht, 0, 1), np.ones_like(ht)], -1)
    x0 += w

# ---------------------------------------------------------------- leaf colour run out past the leaves' edges
# (or the smaller mips would mix in black round every leaf); straight colour, not premultiplied


def bleed(a, rest):
    out = a[..., :3].copy()
    al = a[..., 3]
    know = al > 0.35
    for name, (x, y, w, h) in CELLS.items():
        s = np.s_[y:y + h, x:x + w]
        c, k = out[s].copy(), know[s].copy()
        base = c[k].mean(0) if rest is None else np.array(rest)
        for _ in range(24):
            acc, n = np.zeros_like(c), np.zeros(k.shape)
            for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
                kk = np.roll(k, sh, ax)
                acc += np.roll(c, sh, ax) * kk[..., None]
                n += kk
            new = ~k & (n > 0)
            c[new] = acc[new] / n[new][:, None]
            k |= new
        c[~k] = base
        out[s] = c
    return out


def save(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(np.clip(a, 0, 1)[::-1].astype(np.float32).ravel())
    f = os.path.join(bpy.app.tempdir, name + '.png')
    im.file_format = 'PNG'
    im.filepath_raw = f
    im.save()
    return f


col = np.dstack([bleed(rgba, None), rgba[..., 3]])
nn = np.dstack([bleed(nrm, (0.5, 0.5, 0.6)), np.ones((H, W))])
fc, fn = save('leaves', col), save('leaves-n', nn)
# WebP through the project's own sharp (it can keep the colour under the clear pixels, `exact`; Blender's can't)
js = """const s=require('sharp');const [c,n,o]=process.argv.slice(1);(async()=>{
await s(c).webp({quality:82,alphaQuality:90,exact:true,effort:6}).toFile(o+'/leaves.webp');
const k=await s(c).removeAlpha().resize(1024,1280).png().toBuffer(),a=await s(c).extractChannel(3).resize(1024,1280).png().toBuffer();
await s(k).joinChannel(a).webp({quality:80,alphaQuality:90,exact:true,effort:6}).toFile(o+'/leaves-s.webp');
await s(n).removeAlpha().resize(1024,1280).webp({quality:82,effort:6}).toFile(o+'/leaves-n.webp');})()"""
subprocess.run(['node', '-e', js, fc, fn, OUT], check=True, cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
print('wrote', OUT, {f: os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)})
