"""THE PARIS KIT: what stands along the finished stretch in the Marais where the Paris walk lands
(src/data/stretch/paris.js, src/render/osm/cityStretch.js), built from plain shapes and exported to
public/models/paris_kit.glb.

Run:  blender --background --factory-startup --python blender/build_paris_kit.py -- public/models [preview_dir]

The same family as the Shibuya kit, and its shapes, corner shade and print sheet are borrowed from there
(build_shibuya_kit.py): thick features, small chamfers, two tiers, `K_` painted, `T_` tinted by the placing, `G_` lit at
night. What differs is the city: iron painted a deep green with a little brass, cream and dark red, wicker, and light the
colour of a candle. The advertising column, the kiosk, the drinking fountain and the lamps are our own drawings of things
every old city street in France has, not copies of the ones a maker owns; every café, show, paper and shop on them is made
up. Lettering: the fonts Blender ships (Inter, SIL OFL 1.1). MIT.
"""
import bpy
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_shibuya_kit as K  # noqa: E402
from build_shibuya_kit import Cell, INK, PAPER, ORANGE, STEEL, DARK, CONC, WOOD, MUSTARD, piece, print2, cycle  # noqa: E402

K.CELLS.clear()
K.PIECES.clear()
K.SW, K.SH = 2048, 512
GREEN, LEAF, IRON, BRASS = '#1f6a4e', '#2c8060', '#22302f', '#d9a441'
WINE, CREAM, CANE, MARBLE, WARM = '#a8302c', '#f3e6c8', '#c98d4a', '#e9e4d8', '#ffd08a'
FLAME = '#eaa655'  # the lanterns' glass: deeper than the bulbs, for there is much of it and it must not glare
NIGHT = '#232a55'


# ================================================================ the print sheet
def draw_sheet():
    # four posters for the column, each a big simple picture that reads from across the street
    c = Cell('show_a', 4, 6, NIGHT)  # a circus of the air
    for i in range(7):
        c.poly([(128, 40), (-60 + i * 62, 300), (-29 + i * 62, 300)], ('#c9382f', CREAM)[i % 2])
    c.disc(128, 40, 16, MUSTARD).rect(0, 288, 256, 96, WINE).text('CIRQUE', 128, 316, 44, CREAM, 'en', 0.011, 0, 210).text('DU GRAND SAUT', 128, 356, 24, MUSTARD, 'en', 0.011, 0, 216)
    c.arc(128, 214, 46, 7, INK, 200, 340).disc(128, 176, 15, INK)
    c = Cell('show_b', 4, 6, '#f0b63a')  # a concert on the roofs
    c.disc(182, 104, 62, CREAM)
    c.poly([(0, 260), (0, 196), (34, 160), (92, 160), (120, 196), (120, 260)], '#31406f').poly([(112, 260), (112, 216), (150, 176), (224, 176), (256, 208), (256, 260)], '#3f5186')
    for x, y in ((40, 140), (62, 140), (170, 152), (196, 152)):
        c.rect(x, y, 14, 34, '#c4552f')
    for x, y in ((26, 206), (62, 206), (146, 214), (190, 214)):
        c.rect(x, y, 22, 28, '#ffe08a')
    c.rect(0, 256, 256, 128, INK).text('LES TOITS', 128, 296, 46, '#f0b63a', 'en', 0.011, 0, 220).text('concert sous la lune', 128, 344, 21, CREAM, 'en', 0.01, 0, 220)
    c = Cell('show_c', 4, 6, '#1d8a86')  # an exhibition: the thing that fell
    for i in range(6):
        c.arc(210, 40, 70 + i * 40, 9, ('#2fa8a0', '#177370')[i % 2], 60, 220)
    c.fall(196, 44, ORANGE, 0, 262).disc(150, 246, 40, CREAM).disc(150, 246, 24, ORANGE)
    c.rect(0, 292, 256, 92, CREAM).text('COMÈTES', 128, 324, 48, INK, 'en', 0.011, 0, 222).text('une exposition', 128, 362, 20, WINE, 'en', 0.012)
    c = Cell('show_d', 4, 6, CREAM)  # a lantern fair
    for x, y, r, col in ((66, 96, 40, '#d8452f'), (186, 74, 32, '#e79a2c'), (140, 178, 50, '#2f7f6a')):
        c.rect(x - 1, -4, 3, y, INK).disc(x, y, r, col).rect(x - r * 0.45, y - r - 5, r * 0.9, 8, INK).rect(x - r * 0.45, y + r - 3, r * 0.9, 8, INK)
        for k in (-0.5, 0, 0.5):
            c.rect(x + k * r - 1.5, y - r * 0.8, 3, r * 1.6, CREAM)
    c.rect(0, 268, 256, 116, '#d8452f').text('FOIRE AUX', 128, 298, 30, CREAM, 'en', 0.011, 0, 190).text('LANTERNES', 128, 342, 42, CREAM, 'en', 0.011, 0, 228)
    # the kiosk: its lit wall of papers, and its board
    c = Cell('papers', 7, 4, '#6b4a2c')
    R = random.Random(8)
    cols = ('#d8452f', '#1d8a86', CREAM, '#f0b63a', NIGHT, '#e77d8a', '#5fa65a', '#f3f0e8')
    for r in range(3):
        c.rect(0, 80 + r * 86, 448, 7, '#3b2a1c')
        for k in range(9):
            x, col, h = 8 + k * 49, cols[(k * 3 + r * 5) % 8], 60 + R.randrange(10)
            y, fg = 80 + r * 86 - h, INK if col in (CREAM, '#f0b63a', '#f3f0e8', '#e77d8a') else CREAM
            c.rect(x, y, 43, h, col).rect(x + 4, y + 5, 35, 9, fg)
            if (k + r) % 3 == 0:
                c.disc(x + 22, y + 38, 13, fg)
            elif (k + r) % 3 == 1:
                c.poly([(x + 5, y + 56), (x + 20, y + 24), (x + 38, y + 56)], fg)
            else:
                for q in range(4):
                    c.rect(x + 5, y + 21 + q * 9, 33 - (q % 2) * 9, 4, fg)
    c = Cell('journaux', 6, 1, '#17523c')  # (dark: a pale board that is lit burns out at night)
    c.rect(0, 0, 384, 5, BRASS).rect(0, 59, 384, 5, BRASS).text('JOURNAUX', 192, 33, 42, '#ffdf9c', 'en', 0.011, 0, 330)
    c = Cell('valance', 8, 1, WINE)
    c.text('café  ·  vins  ·  tartes', 256, 30, 36, CREAM, 'en', 0.011, 0, 440)
    c = Cell('fleurs', 5, 1, GREEN)
    c.text('FLEURS', 160, 33, 42, CREAM, 'en', 0.011, 0, 230)
    c = Cell('livres', 5, 1, GREEN)
    c.text("LIVRES D'OCCASION", 160, 32, 27, CREAM, 'en', 0.011, 0, 290)
    # the chalk board: written by hand, so nothing on it is quite level
    c = Cell('ardoise', 4, 6, '#26302e')
    c.disc(90, 330, 90, '#2b3633').text('Ce soir', 128, 44, 48, '#f6f1e2', 'en', 0.012, -4).rect(40, 78, 176, 4, '#e8b04a')
    for i, (s, e) in enumerate((('soupe', '7'), ('gratin', '13'), ('tarte', '6'), ('café', '2'))):
        y = 116 + i * 48
        c.text(s, 82, y, 32, '#f6f1e2', 'en', 0.01, -2 + i, 118).text(e + ' €', 204, y + 1, 30, ('#f2a3a0', '#e8b04a')[i % 2], 'en', 0.012, 3 - i)
    c.arc(128, 336, 26, 5, '#f6f1e2', 0, 180).rect(100, 332, 56, 5, '#f6f1e2').arc(160, 342, 11, 4, '#f6f1e2', -90, 90)
    for x in (114, 128, 142):
        c.arc(x, 316, 7, 3, '#f2a3a0', 90, 270)
    c = Cell('lettres', 3, 1, '#f5c12f')
    c.text('LETTRES', 96, 32, 32, '#26356b', 'en', 0.011, 0, 160)
    c = Cell('prix', 2, 2, CREAM)
    c.text('4 €', 64, 50, 48, WINE, 'en', 0.011).text('le bouquet', 64, 98, 20, INK, 'en', 0.01, 0, 108)
    # wicker: a two-colour weave
    c = Cell('weave', 2, 2, CREAM)
    for j in range(8):
        for i in range(8):
            if (i + j) % 2:
                c.rect(i * 16, j * 16, 16, 16, '#b23a30')
    c = Cell('weave_b', 2, 2, CREAM)
    for j in range(8):
        for i in range(8):
            if (i + j) % 2:
                c.rect(i * 16, j * 16, 16, 16, '#2c6b58')
    c = Cell('white', 1, 1, '#ffffff')


# ================================================================ shapes of its own
def wrap(p, cell, r, a0, a1, z0, z1, kind='K', n=8):
    """a picture round a drum, from one angle to the other (degrees, 0 to the front, to the right)"""
    n = 3 if p.lo else n
    c, e = K.CELLS[cell], 2.0
    for i in range(n):
        A, B = (math.radians(a0 + (a1 - a0) * t / n) for t in (i, i + 1))
        V = [(math.sin(a) * r, -math.cos(a) * r, z) for a, z in ((A, z0), (B, z0), (B, z1), (A, z1))]
        u = [(c.x + e + (c.w - 2 * e) * t / n) / K.SW for t in (i, i + 1)]
        v = [1 - (c.y + c.h - e) / K.SH, 1 - (c.y + e) / K.SH]
        p.add(V, [[0, 1, 2, 3]], '#ffffff', kind, False, [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])


def lantern(p, x=0.0, y=0.0, z=0.0, s=1.0):
    """six panes of warm glass that widen upwards, an iron cap; z is its foot"""
    q = lambda prof: [(r * s, h * s) for r, h in prof]
    p.lathe(IRON, q([(0.05, -0.04), (0.17, 0.02), (0.17, 0.06), (0.12, 0.06)]), (x, y, z), 6, smooth=False)
    p.lathe(FLAME, q([(0.14, 0.05), (0.235, 0.56)]), (x, y, z), 6, 'G', smooth=False)
    for i in range(6):
        a = i / 6 * 6.283185
        c, d = math.cos(a), math.sin(a)
        p.tube(IRON, [(x + c * 0.147 * s, y + d * 0.147 * s, z + 0.04 * s), (x + c * 0.245 * s, y + d * 0.245 * s, z + 0.57 * s)], 0.017 * s, 4, True)
    p.lathe(IRON, q([(0.27, 0.55), (0.29, 0.6), (0.2, 0.71), (0.1, 0.78), (0.1, 0.84), (0.13, 0.86), (0.06, 0.93), (0, 0.94)]), (x, y, z), 6, smooth=False)
    p.lathe(BRASS, q([(0, 0.92), (0.045, 0.96), (0.045, 1.0), (0, 1.05)]), (x, y, z), 8, fine=True)


def post(p, h):
    """a cast-iron post: a stout foot in steps, a slim shaft with rings, a collar under the lantern"""
    p.lathe(IRON, [(0.29, 0), (0.29, 0.1), (0.22, 0.17), (0.19, 0.7), (0.235, 0.76), (0.235, 0.86), (0.13, 0.98), (0.1, 1.2)], n=12)
    p.lathe(IRON, [(0.095, 1.18), (0.068, h - 0.25), (0.115, h - 0.2), (0.115, h - 0.12), (0.06, h - 0.02)], n=10)
    p.lathe(BRASS, [(0.125, 1.16), (0.125, 1.22), (0.1, 1.24)], n=12)
    p.lathe(BRASS, [(0.1, h * 0.62), (0.1, h * 0.62 + 0.05), (0.07, h * 0.62 + 0.07)], n=10, fine=True)
    for i in range(8):  # the flutes of its foot
        a = i / 8 * 6.283185
        p.tube('#2f4240', [(math.cos(a) * 0.222, math.sin(a) * 0.222, 0.2), (math.cos(a) * 0.198, math.sin(a) * 0.198, 0.66)], 0.022, 5, True)


def leaves(p, at, r, n, cols, seed=1, flat=1.0):
    """a clipped ball of leaves: a dark core, and leaves standing off it all round"""
    x, y, z = at
    p.lathe('#23523a', [(0, -r * 0.86 * flat), (r * 0.62, -r * 0.6 * flat), (r * 0.86, 0), (r * 0.62, r * 0.6 * flat), (0, r * 0.86 * flat)], at, 10, smooth=False)
    R = random.Random(seed)
    m = n // 3 if p.lo else n
    k = 1.7 if p.lo else 1.0
    for i in range(m):
        h = 1 - 2 * (i + 0.5) / m
        a, s = i * 2.399963, math.sqrt(1 - h * h)
        N = K.Vector((math.cos(a) * s, math.sin(a) * s, h))
        t = N.orthogonal().normalized()
        t = (t * math.cos(R.random() * 6.28) + N.cross(t) * math.sin(R.random() * 6.28)).normalized()
        b = N.cross(t)
        w, l, o = 0.055 * k * (0.8 + R.random() * 0.5), 0.1 * k * (0.8 + R.random() * 0.5), r * (0.84 + R.random() * 0.12)
        c = K.Vector((N.x * o + x, N.y * o + y, N.z * o * flat + z))
        V = [c - t * l, c + b * w + N * 0.02, c + t * l + N * 0.06, c - b * w + N * 0.02]
        col = cols[R.randrange(len(cols))]
        p.add(V, [[0, 1, 2, 3]], col)
        p.add(V[::-1], [[0, 1, 2, 3]], col)


def bloom(p, x, y, z, r, col, eye='#f7d25a'):
    p.lathe(col, [(r * 0.35, -r * 0.5), (r, 0.0), (r * 0.8, r * 0.45), (r * 0.3, r * 0.4)], (x, y, z), 7, smooth=False)
    p.lathe(eye, [(r * 0.34, r * 0.36), (0, r * 0.62)], (x, y, z), 6, smooth=False, fine=True)


# ================================================================ the pieces
@piece('lamp')
def lamp(p):
    post(p, 3.5)
    p.tube(IRON, [(-0.34, 0, 3.12), (0.34, 0, 3.12)], 0.024, 6, True)  # (where the lamplighter's ladder leant)
    for s in (-1, 1):
        p.lathe(BRASS, [(0, -0.035), (0.035, 0), (0, 0.035)], (s * 0.36, 0, 3.12), 8, fine=True)
    lantern(p, 0, 0, 3.52, 1.12)


@piece('lamp_twin')
def lamp_twin(p):
    """two lanterns on scrolled arms, for the corner of a crossing"""
    post(p, 3.7)
    p.lathe(BRASS, [(0.05, 3.66), (0.1, 3.75), (0.05, 3.88), (0, 3.95)], n=10)
    for s in (-1, 1):
        p.tube(IRON, [(s * 0.05, 0, 2.95), (s * 0.3, 0, 2.98), (s * 0.52, 0, 3.12), (s * 0.6, 0, 3.3)], 0.034, 7)
        p.ring(IRON, 0.12, 0.022, (s * 0.24, 0, 3.15), (90, 0, 0), 14, 5, True)
        p.tube(IRON, [(s * 0.05, 0, 3.4), (s * 0.34, 0, 3.27), (s * 0.58, 0, 3.24)], 0.022, 6, True)
        lantern(p, s * 0.6, 0, 3.32, 0.95)


@piece('sconce', True)
def sconce(p):
    """a lantern on a bracket out of the wall; its point is the bracket's middle"""
    p.box(IRON, (0.16, 0.05, 0.46), (0, -0.025, 0), 0.015)
    p.tube(IRON, [(0, -0.03, 0.16), (0, -0.3, 0.26), (0, -0.5, 0.2)], 0.024, 6)
    p.tube(IRON, [(0, -0.03, -0.16), (0, -0.2, -0.06), (0, -0.3, 0.22)], 0.018, 5, True)
    p.tube(IRON, [(0, -0.5, 0.2), (0, -0.5, 0.1)], 0.016, 5)
    lantern(p, 0, -0.5, -0.72, 0.8)


@piece('column')
def column(p):
    """the advertising column: a green drum on a stone foot, posters round it, a lit ring under a scaled cap"""
    p.lathe(CONC, [(0.84, 0), (0.84, 0.12), (0.78, 0.18), (0, 0.18)], n=20)
    p.lathe(GREEN, [(0.76, 0.16), (0.76, 0.3), (0.68, 0.38), (0.66, 0.62), (0.7, 0.66), (0.7, 0.74), (0.63, 0.78)], n=20)
    p.lathe(GREEN, [(0.63, 0.76), (0.63, 2.86)], n=20)
    p.lathe(BRASS, [(0.665, 0.8), (0.665, 0.84)], n=20, fine=True)
    for i, cell in enumerate(('show_a', 'show_b', 'show_c')):
        a = i * 120
        wrap(p, cell, 0.648, a - 54, a + 54, 0.9, 2.74, 'G')
        t = math.radians(a + 60)
        p.at((math.sin(t) * 0.64, -math.cos(t) * 0.64, 0), (0, 0, a + 60)).box(LEAF, (0.1, 0.07, 1.98), (0, 0, 1.82), 0.02)
        p.at()
    p.lathe(WARM, [(0.72, 2.84), (0.72, 2.88)], n=20, kind='G')
    p.lathe(GREEN, [(0.64, 2.8), (0.7, 2.85), (0.74, 2.9), (0.92, 2.98), (0.95, 3.06), (0.95, 3.14), (0.86, 3.2)], n=20)
    p.lathe(BRASS, [(0.965, 3.07), (0.965, 3.12)], n=20)
    for i in range(10):  # little shells round the cornice
        a = i / 10 * 6.283185
        p.lathe(GREEN, [(0.1, 0), (0.1, 0.05), (0.05, 0.16), (0, 0.18)], (math.cos(a) * 0.86, math.sin(a) * 0.86, 3.14), 8, fine=True)
    p.lathe('#2d6f86', [(0.84, 3.18), (0.8, 3.36), (0.62, 3.62), (0.34, 3.84), (0.14, 3.94), (0.14, 4.02), (0.2, 4.06), (0.08, 4.12)], n=12, smooth=False)
    # our own mark on the top, not a pine cone: a small orbit round a falling point
    p.lathe(BRASS, [(0, 4.1), (0.09, 4.2), (0.06, 4.34), (0, 4.52)], n=8)
    p.ring(BRASS, 0.2, 0.022, (0, 0, 4.27), (24, 12, 0), 18, 6)


@piece('kiosk')
def kiosk(p):
    """the newspaper kiosk: a green house of iron and glass, open at the front, its papers lit"""
    W, D, H = 1.15, 0.85, 2.35  # half its width, half its depth, the eaves
    p.box(DARK, (2 * W + 0.06, 2 * D + 0.06, 0.12), (0, 0, 0.06), 0.03)
    for x in (-W + 0.07, W - 0.07):
        for y in (-D + 0.07, D - 0.07):
            p.box(GREEN, (0.15, 0.15, H - 0.1), (x, y, H / 2 + 0.05), 0.025)
            p.lathe(BRASS, [(0.06, 0), (0.06, 0.05), (0, 0.06)], (x, y - 0.075 if y < 0 else y + 0.075, 1.0), 8, rot=(90 if y < 0 else -90, 0, 0), fine=True)
    p.box(GREEN, (2 * W - 0.2, 0.08, H - 0.1), (0, D - 0.06, H / 2 + 0.05), 0.02)
    print_h = 1.3
    p.print('show_d', print_h * 0.667, print_h, (0.5, D - 0.012, 1.35), (0, 0, 180))
    p.print('show_c', print_h * 0.667, print_h, (-0.5, D - 0.012, 1.35), (0, 0, 180))
    for s in (-1, 1):  # its sides: a panel below, a poster in a frame above
        p.box(GREEN, (0.08, 2 * D - 0.2, 0.86), (s * (W - 0.06), 0, 0.54), 0.02)
        p.box(LEAF, (0.03, 1.1, 0.5), (s * (W - 0.012), 0, 0.54), 0.012, fine=True)
        p.box(IRON, (0.08, 2 * D - 0.2, 1.36), (s * (W - 0.07), 0, 1.64), 0.015)
        p.print('show_b' if s > 0 else 'show_a', 0.84, 1.26, (s * (W - 0.02), 0, 1.64), (0, 0, s * 90), 'G')
    # the shop: papers on the back wall, a counter with piles, more on a rack that leans out
    for s in (-1, 1):  # (and on the two side walls within: from aslant they are what you see of it)
        p.print('papers', 1.24, 1.26, (s * (W - 0.122), 0.1, 1.62), (0, 0, -s * 90), 'G', part=(0, 0, 0.6, 1))
    p.print('papers', 2 * W - 0.34, 1.26, (0, D - 0.13, 1.62), kind='G')
    p.box('#fff0cc', (2 * W - 0.4, 0.9, 0.03), (0, 0, H - 0.09), 0, 'G')
    p.box(GREEN, (2 * W - 0.2, 0.1, 0.82), (0, -D + 0.12, 0.5), 0.02)
    p.box(WOOD, (2 * W - 0.1, 0.62, 0.07), (0, -D + 0.26, 0.94), 0.02)
    p.print('papers', 2 * W - 0.3, 0.7, (0, -D - 0.06, 0.52), (-14, 0, 0), part=(0, 0.33, 1, 1))
    p.box(IRON, (2 * W - 0.24, 0.12, 0.05), (0, -D - 0.12, 0.17), 0.012)
    for i, col in enumerate((CREAM, '#e77d8a', '#f3f0e8', '#8fc3c4', MUSTARD)):
        p.box(col, (0.27, 0.34, 0.08 + (i * 7 % 4) * 0.035), (-0.78 + i * 0.39, -D + 0.24, 1.01 + (i * 7 % 4) * 0.0175), 0.006, rot=(0, 0, (i * 37) % 13 - 6))
        p.box(INK, (0.18, 0.05, 0.008), (-0.78 + i * 0.39, -D + 0.14, 1.055 + (i * 7 % 4) * 0.035), 0, fine=True)
    # the board, a scalloped edge, and the roof: two swept steps and a lit lantern light
    p.box(GREEN, (2 * W + 0.36, 2 * D + 0.36, 0.1), (0, 0, H + 0.03), 0.03)
    p.box(BRASS, (1.76, 0.06, 0.3), (0, -D - 0.16, H + 0.2), 0.02)
    p.print('journaux', 1.7, 0.27, (0, -D - 0.196, H + 0.2), kind='G')
    for f, n, half in ((0, 11, W + 0.17), (90, 8, D + 0.17), (180, 11, W + 0.17), (270, 8, D + 0.17)):
        o = (D if f % 180 == 0 else W) + 0.17
        p.at(rot=(0, 0, f))
        for i in range(n):
            w = 2 * half / n
            x = -half + w * (i + 0.5)
            p.slab((LEAF, CREAM)[i % 2], [(x - w / 2, H), (x + w / 2, H), (x + w / 2, H - 0.12), (x, H - 0.2), (x - w / 2, H - 0.12)], -o - 0.012, -o + 0.012, fine=True)
        p.at()
    prof = [(1.0, 0.08), (0.97, 0.2), (0.78, 0.42), (0.52, 0.54), (0.42, 0.56)]
    for (k0, h0), (k1, h1) in zip(prof, prof[1:]):
        a, b = (W + 0.12, D + 0.12), (W + 0.12, D + 0.12)
        V = [(sx * a[0] * k0, sy * a[1] * k0, H + h0) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(sx * b[0] * k1, sy * b[1] * k1, H + h1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        p.add(V, [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)], '#2d6f86')
    p.box(WARM, (0.86, 0.6, 0.2), (0, 0, H + 0.65), 0, 'G')
    p.box(GREEN, (1.1, 0.84, 0.07), (0, 0, H + 0.78), 0.025)
    p.lathe(BRASS, [(0.1, 0), (0.05, 0.08), (0.09, 0.16), (0, 0.34)], (0, 0, H + 0.81), 8)


@piece('fountain')
def fountain(p):
    """a drinking fountain: a waisted iron foot, a bowl with water in it, a small roof on four stems, one thread of water"""
    p.lathe(CONC, [(0.52, 0), (0.52, 0.1), (0.46, 0.14), (0, 0.14)], n=8, smooth=False)
    p.lathe(GREEN, [(0.4, 0.12), (0.4, 0.26), (0.26, 0.36), (0.2, 0.62), (0.28, 0.82), (0.44, 0.94), (0.47, 1.0), (0.47, 1.06), (0.4, 1.06), (0.36, 1.0), (0, 1.0)], n=16)
    p.lathe('#8fd0dc', [(0.38, 1.03), (0, 1.03)], n=16)
    p.ring(BRASS, 0.475, 0.022, (0, 0, 1.03), maj=24, mn=6)
    for i in range(4):
        a = math.radians(45 + i * 90)
        c, s = math.cos(a), math.sin(a)
        p.tube(GREEN, [(c * 0.4, s * 0.4, 1.02), (c * 0.33, s * 0.33, 1.3), (c * 0.31, s * 0.31, 1.62), (c * 0.38, s * 0.38, 1.9)], 0.034, 7)
        p.lathe(BRASS, [(0, -0.05), (0.055, 0), (0, 0.05)], (c * 0.315, s * 0.315, 1.45), 8, fine=True)
        p.box(LEAF, (0.16, 0.05, 0.3), (math.cos(a) * 0.235, math.sin(a) * 0.235, 0.56), 0.02, rot=(0, 0, 45 + i * 90 + 90), fine=True)
    p.lathe(GREEN, [(0.3, 1.86), (0.5, 1.9), (0.52, 1.97), (0.44, 2.03), (0.36, 2.2), (0.18, 2.36), (0.08, 2.4), (0.08, 2.46), (0.12, 2.49), (0, 2.6)], n=16)
    p.lathe(BRASS, [(0.525, 1.92), (0.525, 1.95)], n=16)
    p.lathe(BRASS, [(0.05, 1.7), (0.05, 1.88)], n=8)
    p.tube('#dff4f8', [(0, 0, 1.03), (0, 0, 1.72)], 0.014, 5)
    p.ring('#dff4f8', 0.1, 0.01, (0, 0, 1.035), maj=14, mn=4, fine=True)


def chair(p, x, y, turn, weave):
    """a café chair: bent cane, a woven seat and back"""
    p.at((x, y, 0), (0, 0, turn))  # (it looks to -y)
    p.lathe(CANE, [(0.2, 0.42), (0.225, 0.435), (0.225, 0.47), (0.2, 0.485)], n=14)
    p.print(weave, 0.31, 0.31, (0, 0, 0.488), (-90, 0, 0))
    p.lathe(CREAM, [(0.21, 0.4855), (0, 0.4857)], n=14)
    for sx in (-1, 1):
        p.tube(CANE, [(sx * 0.17, -0.14, 0.44), (sx * 0.2, -0.19, 0.01)], 0.019, 6)
        # the back leg goes on up and over as the frame of the back
        p.tube(CANE, [(sx * 0.19, 0.24, 0.01), (sx * 0.185, 0.17, 0.46), (sx * 0.2, 0.23, 0.72), (sx * 0.14, 0.27, 0.9), (0, 0.285, 0.95)], 0.021, 6)
        p.tube(CANE, [(sx * 0.2, 0.215, 0.68), (sx * 0.25, 0.02, 0.68), (sx * 0.2, -0.15, 0.62), (sx * 0.175, -0.15, 0.46)], 0.017, 6, True)
    p.ring(CANE, 0.175, 0.012, (0, 0, 0.17), maj=14, mn=4, fine=True)
    p.at()
    M = K.Matrix.Translation((x, y, 0)) @ K.Matrix.Rotation(math.radians(turn), 4, 'Z')
    keep, p.M = p.M, M
    for side in (0, 180):
        p.print(weave, 0.3, 0.33, (0, 0.236 + (0.012 if side else -0.012), 0.74), (-9 if not side else 9, 0, side), part=(0, 0, 0.75, 0.82))
    p.M = keep


def cafe(p, weave, lamp_):
    """a round table and two chairs, one either side (people sit in them: `seats` in the site's KIND, stretchTables.js)"""
    p.lathe(IRON, [(0.23, 0), (0.23, 0.03), (0.06, 0.07), (0.035, 0.12), (0.035, 0.68), (0.12, 0.72)], n=12)
    p.lathe(MARBLE, [(0, 0.715), (0.33, 0.715), (0.345, 0.73), (0.345, 0.75), (0.33, 0.76), (0, 0.76)], n=20)
    p.ring(BRASS, 0.348, 0.011, (0, 0, 0.738), maj=24, mn=5)
    chair(p, -0.65, 0, 90, weave)
    chair(p, 0.65, 0, -90, weave)
    for sx, sy in ((-1, 0.09), (1, -0.1)):  # a cup each
        p.lathe('#ffffff', [(0, 0.762), (0.07, 0.766), (0.075, 0.774), (0, 0.772)], (sx * 0.19, sy, 0), 12)
        p.lathe('#ffffff', [(0.024, 0.774), (0.042, 0.83), (0.036, 0.83), (0, 0.815)], (sx * 0.19, sy, 0), 10, fine=True)
        p.lathe('#5a3218', [(0.036, 0.822), (0, 0.8225)], (sx * 0.19, sy, 0), 10, fine=True)
    if lamp_:  # a candle in a glass
        p.lathe(BRASS, [(0.055, 0.762), (0.055, 0.78), (0, 0.78)], n=10)
        p.lathe('#ffc36a', [(0.042, 0.78), (0.058, 0.83), (0.05, 0.92), (0, 0.93)], n=10, kind='G')
    else:
        p.lathe('#9ccbd0', [(0.042, 0.762), (0.046, 0.86), (0.02, 0.92), (0.026, 0.97), (0, 0.97)], n=10)
        p.box(CREAM, (0.1, 0.006, 0.15), (0.06, 0.13, 0.835), 0, rot=(-14, 0, 12), fine=True)


piece('cafe_a')(lambda p: cafe(p, 'weave', True))
piece('cafe_b')(lambda p: cafe(p, 'weave_b', True))
piece('cafe_c')(lambda p: cafe(p, 'weave', False))


@piece('parasol')
def parasol(p):
    """the terrace's parasol, eight panels, a small lamp under it"""
    p.lathe(CONC, [(0.26, 0), (0.26, 0.07), (0.1, 0.12), (0, 0.12)], n=12)
    p.tube(WOOD, [(0, 0, 0.1), (0, 0, 2.66)], 0.027, 7)
    n, R, z0, z1, top = 8, 1.32, 2.14, 2.26, 2.72
    for i in range(n):
        a, b = i / n * 6.283185, (i + 1) / n * 6.283185
        A, B = (math.cos(a) * R, math.sin(a) * R), (math.cos(b) * R, math.sin(b) * R)
        col = (WINE, CREAM)[i % 2]
        q = [(A[0], A[1], z1), (B[0], B[1], z1), (0, 0, top)]
        p.add(q, [[0, 1, 2]], col)
        p.add([(x, y, z - 0.012) for x, y, z in q], [[2, 1, 0]], ('#c8574c', '#fbe9c4')[i % 2])  # (the light comes through)
        m = ((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)
        e = [(A[0], A[1], z1), (A[0], A[1], z0 + 0.03), (m[0], m[1], z0 - 0.02), (B[0], B[1], z0 + 0.03), (B[0], B[1], z1)]
        p.add(e, [[0, 1, 2, 3, 4]], (CREAM, WINE)[i % 2])
        p.add(e, [[4, 3, 2, 1, 0]], (CREAM, WINE)[i % 2])
        p.tube(WOOD, [(0, 0, 2.2), (A[0] * 0.6, A[1] * 0.6, 2.44)], 0.012, 4, True)
    p.lathe(BRASS, [(0.05, top - 0.02), (0.04, top + 0.05), (0, top + 0.12)], n=8)
    p.lathe(WARM, [(0.05, 2.0), (0.1, 2.05), (0.1, 2.12), (0.04, 2.16)], n=10, kind='G')


def awning(p, cell, col):
    """a striped awning over a shopfront, 3.2 m wide, 1.35 m deep: its point is the foot of its rail on the wall, at the
    pavement; five bulbs under its front edge"""
    W, z0, z1, D = 1.6, 2.98, 2.42, 1.35
    p.box(IRON, (2 * W + 0.06, 0.12, 0.12), (0, -0.06, z0 + 0.03), 0.02)
    n = 14
    for i in range(n):
        a, b = -W + 2 * W * i / n, -W + 2 * W * (i + 1) / n
        c = (col, CREAM)[i % 2]
        mid = [(-0.1, z0), (-D * 0.55, (z0 + z1) / 2 - 0.035), (-D, z1)]  # (it hangs a little)
        for (y0, h0), (y1, h1) in zip(mid, mid[1:]):
            q = [(a, y1, h1), (b, y1, h1), (b, y0, h0), (a, y0, h0)]
            p.add(q, [[0, 1, 2, 3]], c)
            p.add([(x, y, z - 0.012) for x, y, z in q], [[3, 2, 1, 0]], c)
        p.slab(c, [(a, z1), (b, z1), (b, z1 - 0.26), ((a + b) / 2, z1 - 0.32), (a, z1 - 0.26)], -D - 0.008, -D + 0.008)
    p.box(col, (2.42, 0.012, 0.24), (0, -D - 0.014, z1 - 0.13), 0)
    p.print(cell, 2.4, 0.22, (0, -D - 0.024, z1 - 0.13))
    p.tube(IRON, [(-W, -D, z1), (W, -D, z1)], 0.022, 6)
    for x in (-W + 0.05, W - 0.05):
        p.tube(IRON, [(x, -0.02, z0 - 0.45), (x, -D + 0.03, z1 - 0.01)], 0.018, 5)
    for i in range(5):
        x = -1.3 + i * 0.65
        p.tube(INK, [(x, -D + 0.12, z1 - 0.02), (x, -D + 0.12, z1 - 0.1)], 0.01, 4, True)
        p.lathe(WARM, [(0.02, 0.1), (0.055, 0.05), (0.04, 0), (0, -0.015)][::-1], (x, -D + 0.12, z1 - 0.2), 8, 'G')


piece('awning', True)(lambda p: awning(p, 'valance', WINE))


@piece('flowers')
def flowers(p):
    """the flower stall: three steps of buckets under a small striped roof"""
    for x in (-1.0, 1.0):
        for y in (-0.36, 0.44):
            p.tube(GREEN, [(x, y, 0), (x, y, 2.28 if y > 0 else 2.06)], 0.034, 6)
    for i, (y, z) in enumerate(((-0.34, 0.16), (-0.02, 0.44), (0.28, 0.72))):
        p.box(WOOD, (1.94, 0.32, 0.05), (0, y, z), 0.012)
        p.box('#8a5a33', (1.94, 0.03, z - 0.02), (0, y - 0.14, (z - 0.02) / 2), 0.008)
    R = random.Random(3)
    sets = (('#e8536a', '#f7b7c3'), ('#f2b632', '#f7dd7a'), ('#f6f1e6', '#f6e3b0'), ('#8a5fc0', '#b79be0'), ('#e8622c', '#f39a5a'), ('#d42f3c', '#ef6a6a'))
    for r, (y, z) in enumerate(((-0.35, 0.185), (-0.03, 0.465), (0.27, 0.745))):
        for k in range(5):
            x = -0.76 + k * 0.38 + (r % 2) * 0.04
            p.lathe(('#8fa3a8', '#6f8a86', '#a9b7b4')[(k + r) % 3], [(0.095, 0), (0.135, 0.24), (0.145, 0.25), (0.12, 0.25)], (x, y, z), 10)
            A, B = sets[(k * 2 + r * 3) % 6]
            p.lathe('#3d8a4c', [(0.1, 0.22), (0.18, 0.36), (0, 0.5)], (x, y, z), 7, smooth=False)
            if p.lo:  # (from afar a bucket is one spot of colour)
                p.lathe(A, [(0.19, 0.4), (0.12, 0.53), (0, 0.55)], (x, y, z), 6, smooth=False)
                continue
            for i in range(6):
                a, d = i * 1.05 + k, (0.14 if i else 0)
                q = (x + math.cos(a) * d, y + math.sin(a) * d * 0.9, z + 0.44 + R.random() * 0.09)
                p.lathe((A, B)[i % 2], [(0.025, -0.035), (0.07, 0.0), (0.05, 0.035), (0, 0.03)], q, 6, smooth=False)
    n = 10
    for i in range(n):  # the roof: stripes, a lettered edge
        a, b = -1.16 + 2.32 * i / n, -1.16 + 2.32 * (i + 1) / n
        p.slab((LEAF, CREAM)[i % 2], [(0.52, 2.32), (0.52, 2.35), (-0.62, 2.05), (-0.62, 2.02)], a, b, axis='x')
    p.box(GREEN, (2.32, 0.03, 0.24), (0, -0.63, 1.95), 0.008)
    p.print('fleurs', 1.1, 0.22, (0, -0.65, 1.95))
    p.box('#fff0cc', (1.8, 0.06, 0.04), (0, -0.44, 2.02), 0.008, 'G')
    p.print('prix', 0.2, 0.2, (-0.98, -0.53, 0.42), (-10, 0, 4), fine=True)
    p.print('prix', 0.2, 0.2, (0.42, -0.53, 0.3), (-10, 0, -6), fine=True)
    p.lathe('#6f8a86', [(0.14, 0), (0.19, 0.34), (0.2, 0.35), (0.17, 0.35)], (1.24, -0.28, 0), 12)  # sunflowers beside it
    for i in range(5):
        a = i * 1.257
        x, y, h = 1.24 + math.cos(a) * 0.12, -0.28 + math.sin(a) * 0.12, 0.86 + (i % 3) * 0.12
        p.tube('#3d8a4c', [(1.24, -0.28, 0.2), (x, y, h)], 0.014, 4, True)
        p.lathe('#f2b632', [(0.05, -0.012), (0.12, 0.012), (0.06, 0.024)], (x, y, h), 9, smooth=False, rot=(58, 0, i * 20 - 40))
        p.lathe('#5a3218', [(0.058, 0.022), (0, 0.036)], (x, y, h), 8, rot=(58, 0, i * 20 - 40))


@piece('books')
def books(p):
    """second-hand books on a trestle, in green boxes with their lids up"""
    for x in (-0.7, 0.7):
        for y in (-0.24, 0.24):
            p.tube(WOOD, [(x, y * 1.2, 0), (x, y * 0.7, 0.72)], 0.028, 6)
    p.box(WOOD, (1.74, 0.62, 0.05), (0, 0, 0.74), 0.012)
    R = random.Random(12)
    cols = ('#b23a30', CREAM, '#2c6b58', '#d9a441', '#35508f', '#e9e2cf', '#7a4a2c', '#1d8a86', '#e0797c')
    p.box(GREEN, (1.68, 0.56, 0.05), (0, 0, 0.79), 0.012)
    for y in (-0.27, 0.27):
        p.box(GREEN, (1.68, 0.04, 0.2), (0, y, 0.87), 0.01)
    for x in (-0.83, 0.0, 0.83):
        p.box(GREEN, (0.04, 0.56, 0.2), (x, 0, 0.87), 0.01)
    p.box(GREEN, (1.68, 0.05, 0.5), (0, 0.36, 1.19), 0.015, rot=(-14, 0, 0))
    p.print('livres', 1.4, 0.28, (0, 0.325, 1.21), (-14, 0, 0))
    for r, y in enumerate((-0.13, 0.12)):
        x = -0.78
        while x < 0.76:
            w = (0.034 + R.random() * 0.03) * (2.4 if p.lo else 1)
            if abs(x + w / 2) > 0.05:
                p.box(cols[R.randrange(9)], (w - 0.004, 0.17, 0.2 + R.random() * 0.07), (x + w / 2, y, 0.93), 0, rot=(R.random() * 6 - 12, 0, 0))
            x += w
    for i in range(4):
        p.box(cols[i * 2], (0.24, 0.17, 0.045), (1.0, 0.02, 0.025 + i * 0.046), 0.005, rot=(0, 0, i * 11 - 14), fine=True)


@piece('planter')
def planter(p):
    """an orange tree in a white box with feet, clipped round"""
    p.box(GREEN, (0.62, 0.62, 0.5), (0, 0, 0.33), 0.02)
    for f in range(4):
        p.at(rot=(0, 0, f * 90)).box(CREAM, (0.46, 0.03, 0.34), (0, -0.312, 0.33), 0.012)
        p.at()
    for x in (-0.29, 0.29):
        for y in (-0.29, 0.29):
            p.box(GREEN, (0.1, 0.1, 0.64), (x, y, 0.32), 0.018)
            p.lathe(BRASS, [(0.05, 0.64), (0.055, 0.69), (0, 0.74)], (x, y, 0), 8, fine=True)
    p.box('#4b3c34', (0.54, 0.54, 0.03), (0, 0, 0.585), 0)
    p.tube('#7a5638', [(0, 0, 0.56), (0.02, 0, 0.9), (0, 0, 1.25)], 0.036, 7)
    leaves(p, (0, 0, 1.52), 0.46, 210, ('#3f8a4c', '#2f7550', '#69a94c', '#4d9a56'), 4)
    for i in range(7):
        a, h = i * 2.4, 1.3 + (i * 0.37 % 0.45)
        r = math.sqrt(max(0.02, 0.2 - (h - 1.52) ** 2))
        p.lathe('#f08a24', [(0, -0.055), (0.052, -0.01), (0.052, 0.015), (0, 0.055)], (math.cos(a) * r, math.sin(a) * r, h), 8, fine=True)


@piece('hedge')
def hedge(p):
    """a long box of green and small flowers: it closes the end of a terrace"""
    p.box(GREEN, (1.3, 0.38, 0.42), (0, 0, 0.27), 0.02)
    p.box(BRASS, (1.32, 0.4, 0.03), (0, 0, 0.43), 0.008)
    for x in (-0.55, 0.55):
        p.box(IRON, (0.12, 0.36, 0.08), (x, 0, 0.04), 0.012)
    R = random.Random(9)
    for i in range(4):
        leaves(p, (-0.47 + i * 0.31, 0, 0.62), 0.23, 60, ('#3f8a4c', '#2f7550', '#5c9f4e'), i + 20)
    for i in range(16 if not p.lo else 6):
        bloom(p, -0.58 + R.random() * 1.16, -0.21 + R.random() * 0.24, 0.72 + R.random() * 0.14, 0.05 if not p.lo else 0.075, ('#e8536a', '#f6f1e6', '#f7b7c3')[i % 3])


@piece('bench')
def bench(p):
    """a slatted bench on two iron frames, green"""
    for x in (-0.72, 0.72):
        p.tube(IRON, [(x, -0.24, 0.0), (x, -0.2, 0.42), (x, 0.16, 0.4), (x, 0.3, 0.86)], 0.034, 7)
        p.tube(IRON, [(x, 0.28, 0.0), (x, 0.14, 0.42)], 0.034, 7)
        p.tube(IRON, [(x, -0.2, 0.42), (x, -0.22, 0.62), (x, 0.2, 0.64)], 0.024, 6, True)
    for i in range(4):
        p.box(LEAF, (1.84, 0.09, 0.045), (0, -0.2 + i * 0.112, 0.455 - i * 0.006), 0.014)
    for i in range(3):
        p.box(LEAF, (1.84, 0.045, 0.1), (0, 0.205 + i * 0.045, 0.56 + i * 0.135), 0.014, rot=(-18, 0, 0))


@piece('bollard')
def bollard(p):
    """the iron post at the kerb, a ball on its top"""
    p.lathe(IRON, [(0.13, 0), (0.13, 0.08), (0.085, 0.14), (0.065, 0.78), (0.09, 0.81), (0.09, 0.86), (0.05, 0.9)], n=12)
    p.lathe(CREAM, [(0.092, 0.82), (0.092, 0.85)], n=12, fine=True)
    p.lathe(IRON, [(0.03, 0.88), (0.09, 0.94), (0.105, 1.0), (0.09, 1.06), (0, 1.1)], n=12)


@piece('bikes')
def bikes(p):
    """two hoops in the pavement and the two bikes locked to them"""
    for x in (-0.62, 0.42):
        p.tube(IRON, [(x + 0.16, -0.36, 0.0), (x + 0.16, -0.36, 0.68), (x + 0.16, -0.24, 0.82), (x + 0.16, 0.24, 0.82), (x + 0.16, 0.36, 0.68), (x + 0.16, 0.36, 0.0)], 0.03, 8)
    cycle(p, -0.62, '#2c8060', True, 'K', 2)
    cycle(p, 0.42, CREAM, True, 'K', -2)
    p.at((-0.62, 0, 0))
    for i, col in enumerate((CANE, '#d79a55', CANE)):  # bread in the basket
        p.lathe(col, [(0, 0), (0.035, 0.05), (0.038, 0.46), (0, 0.52)], (-0.06 + i * 0.06, -0.64, 0.8), 7, rot=(8 - i * 7, i * 9 - 9, 0))
    p.at()


@piece('chalk')
def chalk(p):
    """the chalk board by the door"""
    for s in (-1, 1):
        p.at((0, s * 0.17, 0), (s * 10, 0, 0))
        p.box(WOOD, (0.66, 0.05, 1.08), (0, 0, 0.55), 0.015)
        p.print('ardoise', 0.56, 0.86, (0, s * 0.027, 0.58), (0, 0, 0 if s < 0 else 180))
    p.at()
    p.box(WOOD, (0.7, 0.12, 0.06), (0, 0, 1.08), 0.015, fine=True)


@piece('letters')
def letters(p):
    """a yellow letter box on its foot"""
    p.box(DARK, (0.36, 0.3, 0.08), (0, 0, 0.04), 0.02)
    p.box('#26356b', (0.2, 0.18, 0.62), (0, 0, 0.36), 0.02)
    p.box('#f5c12f', (0.56, 0.4, 0.72), (0, 0, 1.0), 0.05)
    p.slab('#f5c12f', [(-0.24, 1.34), (-0.24, 1.38), (0, 1.47), (0.24, 1.38), (0.24, 1.34)], -0.3, 0.3, axis='x')
    p.print('lettres', 0.45, 0.15, (0, -0.203, 1.06))
    p.box('#26356b', (0.42, 0.03, 0.06), (0, -0.2, 1.22), 0.008)
    p.box(CREAM, (0.24, 0.016, 0.2), (0, -0.2, 0.82), 0.004)


@piece('bin')
def bin_(p):
    """a hoop on a post with a green bag in it"""
    p.lathe(IRON, [(0.12, 0), (0.12, 0.05), (0.04, 0.08)], (0, 0.26, 0), 10)
    p.tube(IRON, [(0, 0.26, 0.05), (0, 0.26, 1.1)], 0.032, 7)
    p.ring(IRON, 0.215, 0.022, (0, 0, 0.95), maj=18, mn=6)
    p.lathe('#7fb98a', [(0.1, 0.28), (0.2, 0.36), (0.235, 0.6), (0.2, 0.93), (0.225, 0.99)], n=9, smooth=False)
    p.lathe('#2f4a3a', [(0.2, 0.9), (0, 0.8)], n=9, smooth=False)
    p.lathe(IRON, [(0.25, 1.14), (0.2, 1.2), (0, 1.23)], (0, 0.03, 0), 12)


def garland(p, kind):
    """a metre of the cord between the houses, along x, at its own height 0"""
    p.tube(INK, [(-0.505, 0, 0), (0.505, 0, 0)], 0.012, 4)
    for i in range(3):
        x = -0.333 + i * 0.333
        p.tube(INK, [(x, 0, 0), (x, 0, -0.07)], 0.016, 4, True)
        if kind == 'b' and i == 1:  # a paper lantern among the bulbs
            p.lathe('#ffb866', [(0.06, -0.38), (0.13, -0.32), (0.155, -0.23), (0.13, -0.14), (0.06, -0.08)], (x, 0, 0), 10, 'G')
            p.lathe(WINE, [(0.065, -0.085), (0.065, -0.06), (0, -0.06)], (x, 0, 0), 8)
            p.lathe(WINE, [(0, -0.4), (0.065, -0.4), (0.065, -0.375)], (x, 0, 0), 8)
        else:
            p.lathe(WARM, [(0, -0.17), (0.045, -0.13), (0.045, -0.1), (0.02, -0.06)], (x, 0, 0), 8, 'G')


for _k in 'abc':
    piece('garland_' + _k, True)(lambda p, k=_k: garland(p, k))


def main():
    draw_sheet()
    K.pack()
    png = os.path.join(K.WORK, 'sheet.png')
    K.print_sheet(png)
    K.reset()
    img = bpy.data.images.load(png)
    img.pack()
    sheet = {}
    for k in 'KTG':
        m = bpy.data.materials.new(k + '_print')
        m.use_nodes = True
        nt = m.node_tree
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
        sheet[k] = m
    only = os.environ.get('KIT_ONLY', '').split(',') if os.environ.get('KIT_ONLY') else None
    x = 0.0
    for name, (f, wall) in K.PIECES.items():
        if only and name not in only:
            continue
        n = []
        for lo in (False, True):
            p = K.Piece(lo)
            f(p)
            e = bpy.data.objects.new('asset_' + name + ('__lo' if lo else ''), None)
            bpy.context.scene.collection.objects.link(e)
            me = K.mesh(e.name[6:], p.parts, sheet, wall)
            o = bpy.data.objects.new(me.name, me)
            bpy.context.scene.collection.objects.link(o)
            o.parent = e
            e.location = (x, 9.0 if lo else 0.0, 0)
            n.append(sum(len(q.vertices) - 2 for q in me.polygons))
        print(f'{name:14s} {n[0]:6d} {n[1]:5d}')
        x += 6.0
    if not only:
        path = os.path.join(K.OUT, 'paris_kit.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, export_image_format='WEBP', export_image_quality=86,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
        print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
    if K.PREVIEW:
        K.shots()
    print('DONE')


main()
