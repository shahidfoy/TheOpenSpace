"""Builds the Earth street props (procedural, MIT) and exports public/models/street.glb.

Run:  blender --background --factory-startup --python blender/build_street.py -- public/models [preview_dir]

The look is the urban anime street of the game's art direction (docs/EARTH_ART_DIRECTION.md): chunky, bevelled
shapes, clean flat colour blocks, a few small readable details (bolts, bands, stickers), slightly exaggerated
proportions. No textures: every part is one flat colour, and the game bakes the colours into vertex colours.

Conventions (Blender space): front = -Y, up = +Z, right = +X (glTF: front +Z, up +Y in three.js).
Each asset is an empty named `asset_<name>` with its mesh parts as children. Material names say how the game
treats a part:  `T_...` is tinted per instance (a car's paint, a tree's leaves),  `G_...` glows (lamps, the vending
machine's display, signal lights),  anything else keeps its colour. An empty `crown` inside an asset marks the
centre its foliage normals point away from (soft, blob-shaded crowns).
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
os.makedirs(OUT, exist_ok=True)


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import *  # noqa: E402,F401,F403  (materials, primitives, preview)
from toolkit import _finish  # noqa: E402,F401


# ---------------------------------------------------------------- the assets
def vending():
    e = asset('vending')
    body = M('white', 'T_')
    box(e, body, (1.0, 0.74, 1.78), (0, 0, 0.95), bevel=0.035)
    box(e, M('dark'), (1.04, 0.78, 0.07), (0, 0, 1.87), bevel=0.02)              # the top cap
    box(e, M('black'), (0.98, 0.7, 0.07), (0, 0, 0.035), bevel=0.01)             # plinth
    # the display: a dark frame, a lit back panel, three shelves of bottles and cans, a price button under each
    box(e, M('dark'), (0.88, 0.05, 0.98), (0, -0.36, 1.27), bevel=0.015)
    box(e, mat('G_display', (0.86, 0.92, 0.98)), (0.8, 0.02, 0.9), (0, -0.385, 1.27))
    accents = [(1, 0.3, 0.45), (0.15, 0.7, 0.95), (1, 0.82, 0.2), (0.98, 0.5, 0.15), (0.45, 0.85, 0.4), (0.95, 0.95, 0.95), (0.6, 0.4, 0.95)]
    for r in range(3):
        z = 0.92 + r * 0.29
        box(e, mat('G_shelf', (0.95, 0.97, 1.0)), (0.8, 0.06, 0.012), (0, -0.4, z - 0.005))
        for c in range(6):
            col = accents[(r * 5 + c * 3) % len(accents)]
            x = -0.32 + c * 0.128
            tall = (r + c) % 3 != 0  # cans and bottles
            cyl(e, mat('G_' + 'p%d' % ((r * 5 + c * 3) % len(accents)), col), 0.037, 0.19 if tall else 0.13, (x, -0.42, z + (0.1 if tall else 0.07)), r2=0.02 if tall else None, verts=6)
            box(e, M((0.1, 0.45, 0.95) if c % 2 else (0.95, 0.25, 0.3)), (0.05, 0.03, 0.025), (x, -0.39, z - 0.035))
    # the lower front: a logo band, the coin and card panel, the pickup flap
    box(e, M('red'), (0.9, 0.02, 0.12), (0, -0.375, 0.68))
    box(e, M('midgrey'), (0.2, 0.04, 0.32), (0.33, -0.375, 0.42), bevel=0.012)
    box(e, M('black'), (0.05, 0.05, 0.012), (0.33, -0.39, 0.5))
    box(e, mat('G_card', (0.3, 1.0, 0.6)), (0.07, 0.05, 0.03), (0.33, -0.39, 0.4))
    box(e, M('dark'), (0.6, 0.06, 0.2), (-0.1, -0.37, 0.24), bevel=0.02)
    box(e, M('black'), (0.54, 0.02, 0.15), (-0.1, -0.395, 0.24))
    # side vents and a sticker
    box(e, M('midgrey'), (0.02, 0.4, 0.22), (0.505, 0.05, 0.3))  # side vent panel
    box(e, M('yellow'), (0.012, 0.16, 0.16), (-0.506, -0.1, 1.1))
    return e


def bicycle():
    """A city bike ('mamachari'): front -Y. The frame is tinted."""
    e = asset('bicycle')
    fr = M('white', 'T_')
    tyre, steel = M('rubber'), M('steel')
    for y in (-0.52, 0.52):
        ring(e, tyre, 0.33, 0.032, (0, y, 0.35), rot=(0, math.pi / 2, 0), maj=22, mn=6)
        ring(e, steel, 0.3, 0.012, (0, y, 0.35), rot=(0, math.pi / 2, 0), maj=22, mn=4)
        cyl(e, steel, 0.035, 0.09, (0, y, 0.35), rot=(0, math.pi / 2, 0), verts=8)
        for k in range(6):  # spokes
            a = k * math.pi / 6
            tube(e, steel, (0, y + math.cos(a) * 0.3, 0.35 + math.sin(a) * 0.3), (0, y - math.cos(a) * 0.3, 0.35 - math.sin(a) * 0.3), 0.004, verts=4)
        # mudguard: an arc over the top of the wheel
        for k in range(7):
            a0, a1 = math.radians(20 + k * 20), math.radians(40 + k * 20)
            tube(e, fr, (0, y + math.cos(a0) * 0.37, 0.35 + math.sin(a0) * 0.37), (0, y + math.cos(a1) * 0.37, 0.35 + math.sin(a1) * 0.37), 0.02, verts=6)
    # a step-through frame
    tube(e, fr, (0, 0.52, 0.35), (0, 0.02, 0.4), 0.024)
    tube(e, fr, (0, 0.02, 0.4), (0, -0.36, 0.86), 0.028)
    tube(e, fr, (0, 0.02, 0.4), (0, 0.12, 0.84), 0.026)
    tube(e, fr, (0, 0.52, 0.35), (0, 0.12, 0.84), 0.02)
    tube(e, fr, (0, -0.52, 0.35), (0, -0.38, 0.92), 0.022)
    tube(e, steel, (0, -0.38, 0.92), (0, -0.4, 1.0), 0.02)
    tube(e, steel, (-0.27, -0.36, 1.02), (0.27, -0.36, 1.02), 0.014)
    for s in (-1, 1):
        cyl(e, M('rubber'), 0.022, 0.1, (s * 0.3, -0.36, 1.02), rot=(0, math.pi / 2, 0), verts=8)
    box(e, M('black'), (0.13, 0.26, 0.06), (0, 0.1, 0.9), bevel=0.025)              # saddle
    tube(e, steel, (0, 0.12, 0.84), (0, 0.11, 0.88), 0.016)
    cyl(e, M('midgrey'), 0.09, 0.02, (0.04, 0.02, 0.4), rot=(0, math.pi / 2, 0), verts=14)  # chainring
    box(e, fr, (0.04, 0.5, 0.06), (0.06, 0.28, 0.4))                                # the chain guard
    # front basket (wire: a frame and a few bars) and a rear rack
    bk = M('steel')
    box(e, M('midgrey'), (0.34, 0.26, 0.02), (0, -0.62, 0.78))
    for x in (-0.17, 0.17):
        for y in (-0.75, -0.49):
            tube(e, bk, (x, y, 0.78), (x, y, 0.98), 0.008, verts=4)
    for z in (0.88, 0.98):
        for a, b in [((-0.17, -0.75), (0.17, -0.75)), ((-0.17, -0.49), (0.17, -0.49)), ((-0.17, -0.75), (-0.17, -0.49)), ((0.17, -0.75), (0.17, -0.49))]:
            tube(e, bk, (a[0], a[1], z), (b[0], b[1], z), 0.008, verts=4)
    box(e, M('dark'), (0.18, 0.34, 0.02), (0, 0.5, 0.74))
    tube(e, M('dark'), (0, 0.66, 0.74), (0, 0.52, 0.35), 0.01, verts=4)
    box(e, mat('G_tail', (1.0, 0.2, 0.15)), (0.06, 0.02, 0.04), (0, 0.68, 0.72))
    tube(e, steel, (0.05, 0.25, 0.36), (0.18, 0.4, 0.02), 0.01, verts=4)            # kickstand
    return e


def scooter():
    """A 50 cc step-through scooter: front -Y, shell tinted."""
    e = asset('scooter')
    sh, tyre, dark = M('white', 'T_'), M('rubber'), M('dark')
    for y, r in ((-0.6, 0.24), (0.55, 0.24)):
        ring(e, tyre, r - 0.06, 0.065, (0, y, r), rot=(0, math.pi / 2, 0), maj=18, mn=6)
        cyl(e, M('steel'), r - 0.1, 0.1, (0, y, r), rot=(0, math.pi / 2, 0), verts=12)
    ball(e, sh, 1.0, (0, 0.45, 0.58), scale=(0.24, 0.42, 0.22))                     # the rear body
    box(e, M('black'), (0.26, 0.6, 0.1), (0, 0.32, 0.82), bevel=0.05)               # seat
    box(e, sh, (0.3, 0.6, 0.06), (0, -0.08, 0.3), bevel=0.03)                       # floorboard
    box(e, sh, (0.36, 0.12, 0.7), (0, -0.44, 0.66), rot=(math.radians(-14), 0, 0), bevel=0.05)  # leg shield
    ball(e, sh, 1.0, (0, -0.62, 0.38), scale=(0.13, 0.22, 0.12))                    # front mudguard
    tube(e, M('steel'), (0, -0.6, 0.24), (0, -0.5, 1.0), 0.025)
    tube(e, dark, (-0.32, -0.48, 1.04), (0.32, -0.48, 1.04), 0.018)
    box(e, sh, (0.3, 0.18, 0.12), (0, -0.52, 1.04), bevel=0.04)                     # headset
    box(e, mat('G_head', (1.0, 0.96, 0.82)), (0.12, 0.02, 0.08), (0, -0.615, 1.04))
    box(e, mat('G_rear', (1.0, 0.15, 0.12)), (0.14, 0.02, 0.05), (0, 0.87, 0.6))
    for s in (-1, 1):
        tube(e, dark, (s * 0.22, -0.48, 1.06), (s * 0.28, -0.46, 1.22), 0.008, verts=4)
        box(e, M('glassdk'), (0.07, 0.015, 0.05), (s * 0.28, -0.46, 1.24))
    box(e, M('black'), (0.2, 0.16, 0.02), (0, 0.86, 0.44))                          # plate
    box(e, M('white'), (0.17, 0.02, 0.1), (0, 0.85, 0.37))
    return e


def cone():
    e = asset('cone')
    o, w = M('orange'), M('white')
    box(e, o, (0.38, 0.38, 0.04), (0, 0, 0.02), bevel=0.02)
    cyl(e, o, 0.15, 0.68, (0, 0, 0.38), r2=0.025, verts=14)
    cyl(e, w, 0.122, 0.1, (0, 0, 0.3), r2=0.104, verts=14)
    cyl(e, w, 0.084, 0.08, (0, 0, 0.5), r2=0.07, verts=14)
    return e


def barrier():
    """A roadworks barrier: two A-frame feet and a striped rail, a flashing lamp on top."""
    e = asset('barrier')
    for x in (-0.8, 0.8):
        tube(e, M('white'), (x, -0.25, 0.0), (x, 0, 0.95), 0.025)
        tube(e, M('white'), (x, 0.25, 0.0), (x, 0, 0.95), 0.025)
        box(e, M('black'), (0.12, 0.62, 0.05), (x, 0, 0.025), bevel=0.015)
    for z in (0.82, 0.5):
        for i in range(8):
            box(e, M('yellow' if i % 2 else 'black'), (0.22, 0.04, 0.16), (-0.77 + i * 0.22, 0, z))
    cyl(e, M('dark'), 0.05, 0.05, (0.0, 0, 0.93), verts=10)
    cyl(e, mat('G_amber', (1.0, 0.6, 0.1)), 0.07, 0.1, (0.0, 0, 1.0), verts=12)
    return e


def aboard():
    """A café A-board: two chalkboards in wooden frames leaning together, chalk lines on the front."""
    e = asset('aboard')
    lean = math.radians(12)
    for s in (-1, 1):
        rot = (-s * lean, 0, 0)
        y = s * 0.11
        box(e, M('wood'), (0.56, 0.035, 0.94), (0, y, 0.46), rot=rot, bevel=0.012)
        box(e, M('chalk'), (0.46, 0.045, 0.74), (0, y, 0.48), rot=rot)
    # chalk lines (the menu) and a drawn coffee cup, on the front board (front -Y)
    fz = lambda z: (0, -0.11 - 0.025 - (z - 0.46) * math.tan(lean), z)
    for i, wdt in enumerate([0.34, 0.24, 0.3, 0.2, 0.28]):
        x0, y0, z0 = fz(0.74 - i * 0.09)
        box(e, M('white'), (wdt, 0.01, 0.022), (x0 - (0.34 - wdt) / 2 + 0.02, y0, z0), rot=(-(-1) * lean, 0, 0))
    x0, y0, z0 = fz(0.26)
    box(e, M('yellow'), (0.12, 0.01, 0.09), (0.08, y0, z0), rot=(lean, 0, 0))
    box(e, M((1, 0.45, 0.6)), (0.12, 0.01, 0.022), (-0.1, y0, z0 + 0.04), rot=(lean, 0, 0))
    return e


def planter():
    e = asset('planter')
    box(e, M('conc'), (0.9, 0.45, 0.42), (0, 0, 0.21), bevel=0.03)
    box(e, M('midgrey'), (0.94, 0.49, 0.05), (0, 0, 0.42), bevel=0.015)
    box(e, M('soil'), (0.82, 0.38, 0.04), (0, 0, 0.43))
    leaf = M('white', 'T_')
    for x, y, z, r in [(-0.24, 0, 0.62, 0.26), (0.06, 0.04, 0.66, 0.3), (0.3, -0.04, 0.6, 0.24), (-0.05, -0.08, 0.84, 0.2), (0.2, 0.06, 0.82, 0.17)]:
        ball(e, leaf, r, (x, y, z), sub=1)
    for x in (-0.3, 0.12):   # a few flowers
        ball(e, M((1.0, 0.4, 0.62)), 0.05, (x, -0.2, 0.74), sub=1)
    ball(e, M('yellow'), 0.05, (0.32, -0.18, 0.7), sub=1)
    marker(e, 'crown', (0, 0, 0.55))
    return e


def hydrant():
    e = asset('hydrant')
    b = M('white', 'T_')
    cyl(e, M('dark'), 0.16, 0.06, (0, 0, 0.03), verts=12, bevel=0.01)
    cyl(e, b, 0.12, 0.08, (0, 0, 0.1), verts=12)
    cyl(e, b, 0.1, 0.5, (0, 0, 0.38), verts=14)
    cyl(e, b, 0.125, 0.06, (0, 0, 0.62), verts=14)
    ball(e, b, 0.11, (0, 0, 0.66), scale=(1, 1, 0.75))
    cyl(e, M('steel'), 0.03, 0.06, (0, 0, 0.75), verts=5)
    for a in (0, math.pi):
        d = Vector((math.cos(a), math.sin(a), 0))
        cyl(e, b, 0.045, 0.12, tuple(d * 0.13 + Vector((0, 0, 0.45))), rot=(0, math.pi / 2, a), verts=10)
        cyl(e, M('steel'), 0.05, 0.03, tuple(d * 0.2 + Vector((0, 0, 0.45))), rot=(0, math.pi / 2, a), verts=6)
    cyl(e, b, 0.06, 0.1, (0, -0.14, 0.42), rot=(math.pi / 2, 0, 0), verts=10)
    cyl(e, M('steel'), 0.066, 0.04, (0, -0.2, 0.42), rot=(math.pi / 2, 0, 0), verts=6)
    return e


def bollard():
    """A corner bollard: a chunky steel post on the kerb, painted (tinted per region), with two white reflective
    bands, a dark rounded cap and a bolted base plate."""
    e = asset('bollard')
    paint = M('white', 'T_')
    box(e, M('dark'), (0.2, 0.2, 0.03), (0, 0, 0.015), bevel=0.012)
    for x, y in ((-0.07, -0.07), (0.07, -0.07), (-0.07, 0.07), (0.07, 0.07)):
        cyl(e, M('steel'), 0.012, 0.02, (x, y, 0.035), verts=6)
    cyl(e, paint, 0.075, 0.78, (0, 0, 0.42), verts=16, bevel=0.0)
    for z in (0.6, 0.7):
        cyl(e, M('white'), 0.078, 0.045, (0, 0, z), verts=16)
    cyl(e, M('dark'), 0.08, 0.04, (0, 0, 0.83), verts=16)
    ball(e, M('dark'), 0.075, (0, 0, 0.85), scale=(1, 1, 0.45), sub=2)
    return e


def trash():
    """A kerbside pile of tied rubbish bags (tinted) beside a small bin."""
    e = asset('trash')
    bag = M('white', 'T_')
    for x, y, s in [(-0.25, 0.05, 1.0), (0.15, 0.1, 0.9), (-0.02, -0.22, 0.85), (0.32, -0.18, 0.75), (-0.1, 0.0, 0.7)]:
        z = 0.24 * s if s > 0.72 else 0.5
        ball(e, bag, 0.28 * s, (x, y, z), scale=(1.0, 0.9, 0.85), sub=2)
        cyl(e, bag, 0.05 * s, 0.12 * s, (x, y, z + 0.27 * s), r2=0.015, verts=6)
    cyl(e, M('greenpaint'), 0.22, 0.75, (0.75, 0.05, 0.375), verts=14)
    cyl(e, M('dark'), 0.235, 0.05, (0.75, 0.05, 0.76), verts=14)
    return e


def lamp():
    """A modern street lamp: plinth, tapered pole, a swept arm over the road (-Y) and a flat head; the lens glows."""
    e = asset('lamp')
    p = M('greenpaint')
    cyl(e, p, 0.17, 0.5, (0, 0, 0.25), verts=10, bevel=0.01)
    cyl(e, p, 0.095, 6.6, (0, 0, 3.8), r2=0.065, verts=10)
    pts = [(0, 0, 7.0), (0, -0.25, 7.25), (0, -0.6, 7.35), (0, -1.0, 7.3), (0, -1.4, 7.15)]
    for a, b in zip(pts, pts[1:]):
        tube(e, p, a, b, 0.05, verts=8)
    box(e, M('dark'), (0.32, 0.62, 0.12), (0, -1.55, 7.08), bevel=0.04)
    box(e, mat('G_lamp', (1.0, 0.92, 0.75)), (0.24, 0.5, 0.02), (0, -1.55, 7.01))
    box(e, M('white'), (0.02, 0.36, 0.5), (0.1, 0.0, 3.4))       # a banner bracket with a small flag
    box(e, M('red'), (0.01, 0.34, 0.48), (0.11, -0.2, 3.4))
    return e


def pole():
    """A Japanese concrete utility pole: striped guard at the foot, step bolts, two cross-arms with insulators,
    two transformer cans, a number plate and a small lamp arm out over the road (-Y). The cross-arms run across the
    street (along Y), at 9.6 m and 8.9 m: the game hangs the wires that run along the street from their insulators."""
    e = asset('pole')
    cyl(e, M('conc'), 0.18, 10.6, (0, 0, 5.3), r2=0.12, verts=8)
    for i in range(9):  # the yellow and black guard
        cyl(e, M('yellow' if i % 2 == 0 else 'black'), 0.19, 0.2, (0, 0, 0.1 + i * 0.2), verts=8, cap=False)
    box(e, M('blue'), (0.02, 0.24, 0.34), (0.19, 0, 2.6))       # the pole number plate
    box(e, M('white'), (0.022, 0.18, 0.05), (0.19, 0, 2.66))
    for z, w in ((9.6, 1.9), (8.9, 1.5)):
        box(e, M('dark'), (0.1, w, 0.1), (0, 0, z), bevel=0.01)
        tube(e, M('dark'), (0, -w * 0.35, z - 0.05), (0, 0, z - 0.45), 0.02, verts=4)
        for k in range(3 if w > 1.6 else 2):
            y = -w / 2 + 0.12 + k * (w - 0.24) / (2 if w > 1.6 else 1)
            cyl(e, M('white'), 0.05, 0.14, (0, y, z + 0.12), verts=6)
    for y, z in ((0.32, 8.1), (-0.32, 7.4)):
        cyl(e, M('grey'), 0.22, 0.75, (0.3, y, z), verts=10)
        cyl(e, M('midgrey'), 0.24, 0.05, (0.3, y, z + 0.4), verts=10)
        tube(e, M('dark'), (0.3, y, z + 0.4), (0.0, 0, 8.9), 0.015, verts=4)
    tube(e, M('dark'), (0, 0, 6.0), (0, -1.0, 6.05), 0.03)
    box(e, M('dark'), (0.2, 0.36, 0.1), (0, -1.05, 5.98), bevel=0.03)
    box(e, mat('G_lamp', (1.0, 0.92, 0.75)), (0.14, 0.28, 0.02), (0, -1.05, 5.92))
    return e


def signal(side):
    """A Japanese-style traffic signal: a grey pole at the kerb, an arm reaching over the road (+X for 'R', -X for
    'L'), a horizontal three-lamp head with visors facing -Y (green lit), and a pedestrian signal lower down."""
    s = 1 if side == 'R' else -1
    e = asset('signal_' + side)
    g = M('grey')
    cyl(e, g, 0.12, 5.6, (0, 0, 2.8), r2=0.09, verts=10)
    cyl(e, M('midgrey'), 0.16, 0.3, (0, 0, 0.15), verts=10)
    tube(e, g, (0, 0, 5.2), (s * 3.2, 0, 5.3), 0.06)
    tube(e, g, (0, 0, 4.6), (s * 1.6, 0, 5.2), 0.035)
    hx = s * 2.6
    box(e, M('midgrey'), (1.15, 0.24, 0.36), (hx, 0, 5.05), bevel=0.04)
    # the lenses are dark: the game lights the one its junction's phase calls for, at the lamp_* markers
    for k, col in enumerate([(0.1, 0.3, 0.26), (0.36, 0.3, 0.12), (0.34, 0.1, 0.1)]):
        x = hx + s * (-0.36 + k * 0.36)
        cyl(e, M(col), 0.13, 0.03, (x, -0.125, 5.05), rot=(math.pi / 2, 0, 0), verts=16)
        marker(e, 'lamp_%d' % k, (x, -0.15, 5.05))  # 0 green, 1 amber, 2 red
        # a visor over each lamp: an open half tube
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.16, depth=0.2, location=(x, -0.22, 5.05), rotation=(math.pi / 2, 0, 0), end_fill_type='NOTHING')
        v = bpy.context.object
        bm = bmesh.new()
        bm.from_mesh(v.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0], context='FACES')
        bm.to_mesh(v.data)
        bm.free()
        _finish(v, e, M('midgrey'), 0, True)
        v.modifiers.new('solid', 'SOLIDIFY').thickness = 0.015
    # pedestrian signal (red man lit), a blue road-name sign
    box(e, M('midgrey'), (0.32, 0.22, 0.62), (s * 0.24, -0.05, 2.75), bevel=0.03)
    box(e, M((0.32, 0.12, 0.1)), (0.24, 0.02, 0.22), (s * 0.24, -0.165, 2.88))
    box(e, M((0.1, 0.26, 0.22)), (0.24, 0.02, 0.22), (s * 0.24, -0.165, 2.6))
    marker(e, 'walk_stop', (s * 0.24, -0.18, 2.88))
    marker(e, 'walk_go', (s * 0.24, -0.18, 2.6))
    box(e, M('blue'), (1.2, 0.03, 0.34), (s * 1.0, -0.05, 4.62), bevel=0.01)
    box(e, M('white'), (0.9, 0.035, 0.06), (s * 1.0, -0.06, 4.66))
    box(e, M('white'), (0.6, 0.035, 0.04), (s * 1.0, -0.06, 4.55))
    return e


def tree():
    """A broadleaf street tree: a flared trunk that forks, and a crown of overlapping soft clumps (tinted)."""
    e = asset('tree')
    bk = M('bark')
    cyl(e, bk, 0.2, 0.5, (0, 0, 0.25), r2=0.14, verts=8)
    cyl(e, bk, 0.14, 2.6, (0, 0, 1.75), r2=0.1, verts=8)
    for a, b, r in [((0, 0, 2.8), (0.7, 0.2, 3.9), 0.07), ((0, 0, 2.8), (-0.6, -0.3, 3.8), 0.07), ((0, 0, 2.9), (0.1, -0.1, 4.4), 0.08), ((0.3, 0.1, 3.3), (0.9, -0.5, 3.7), 0.045)]:
        tube(e, bk, a, b, r, verts=6)
    leaf = M('white', 'T_')
    for x, y, z, r in [(0, 0, 4.3, 1.55), (1.05, 0.25, 3.8, 1.15), (-0.95, -0.4, 3.85, 1.1), (0.15, -0.1, 5.25, 1.05), (-0.45, 0.85, 4.4, 0.95), (0.7, -0.85, 4.5, 0.95), (-0.2, 0.2, 3.3, 0.9)]:
        ball(e, leaf, r, (x, y, z), scale=(1, 1, 0.88), sub=2)
    marker(e, 'crown', (0, 0, 4.2))
    return e


def conifer():
    e = asset('conifer')
    cyl(e, M('bark'), 0.12, 1.6, (0, 0, 0.8), r2=0.09, verts=7)
    leaf = M('white', 'T_')
    for z, r, h in [(1.9, 1.7, 2.4), (3.2, 1.35, 2.2), (4.4, 1.0, 2.0), (5.5, 0.62, 1.6)]:
        cyl(e, leaf, r, h, (0, 0, z), r2=0.06, verts=10)
    marker(e, 'crown', (0, 0, 3.4))
    return e


def shrub():
    e = asset('shrub')
    leaf = M('white', 'T_')
    for x, y, z, r in [(0, 0, 0.55, 0.62), (0.5, 0.2, 0.42, 0.46), (-0.48, -0.22, 0.4, 0.44), (0.1, -0.42, 0.4, 0.4), (-0.1, 0.45, 0.42, 0.4)]:
        ball(e, leaf, r, (x, y, z), scale=(1, 1, 0.85), sub=1)
    marker(e, 'crown', (0, 0, 0.35))
    return e


def watertower():
    """A New York rooftop water tower: a wooden barrel with iron hoops on a steel stand, a conical roof."""
    e = asset('watertower')
    st = M('dark')
    for x in (-1.1, 1.1):
        for y in (-1.1, 1.1):
            tube(e, st, (x, y, 0), (x * 0.9, y * 0.9, 2.2), 0.07, verts=6)
    for z in (0.9, 2.2):
        for a, b in [((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))]:
            tube(e, st, (a[0], a[1], z), (b[0], b[1], z), 0.05, verts=4)
    tube(e, st, (-1.05, -1.05, 0.1), (1.0, -1.0, 2.1), 0.03, verts=4)
    box(e, M('darkwood'), (2.5, 2.5, 0.12), (0, 0, 2.3))
    cyl(e, M('wood'), 1.35, 3.2, (0, 0, 3.95), verts=20, smooth=False)            # flat-shaded staves
    for z in (2.7, 3.4, 4.1, 4.8, 5.4):
        ring(e, M('black'), 1.37, 0.025, (0, 0, z), maj=24, mn=4)
    cyl(e, M('darkwood'), 1.5, 1.1, (0, 0, 6.1), r2=0.05, verts=20, smooth=False)
    cyl(e, M('dark'), 0.06, 0.3, (0, 0, 6.75), verts=6)
    for i in range(10):  # a ladder up the side
        box(e, st, (0.4, 0.03, 0.03), (0, -1.42, 2.5 + i * 0.3))
    for x in (-0.2, 0.2):
        tube(e, st, (x, -1.42, 2.4), (x, -1.42, 5.45), 0.018, verts=4)
    return e


def tank():
    """A Tokyo rooftop water tank: an FRP panel box on a steel stand, with a ladder and pipes."""
    e = asset('tank')
    box(e, M('dark'), (2.6, 1.9, 0.5), (0, 0, 0.25), bevel=0.02)
    box(e, M((0.82, 0.86, 0.84)), (2.4, 1.7, 1.8), (0, 0, 1.4), bevel=0.04)
    for i in range(5):     # panel seams
        box(e, M((0.68, 0.72, 0.72)), (0.035, 1.74, 1.84), (-1.2 + i * 0.6, 0, 1.4))
    for z in (0.8, 1.4, 2.0):
        box(e, M((0.68, 0.72, 0.72)), (2.44, 1.74, 0.035), (0, 0, z))
    cyl(e, M('midgrey'), 0.3, 0.12, (0.6, 0.3, 2.36), verts=12)
    tube(e, M('steel'), (-1.2, -0.9, 0.6), (-1.6, -0.9, 0.6), 0.06)
    tube(e, M('steel'), (-1.6, -0.9, 0.6), (-1.6, -0.9, 0.0), 0.06)
    for i in range(7):
        box(e, M('steel'), (0.4, 0.03, 0.03), (0.8, -0.9, 0.5 + i * 0.28))
    return e


# ---------------------------------------------------------------- facade kit (wall-mounted, placed near the camera)
# Wall plane at y = 0, the piece stands out toward -Y (front); the game lines each one up with the windows the facade
# shader paints (src/render/osm/facadeKit.js).
def fescape(flip):
    """A New York fire escape landing over two bays (5.6 m): grated floor, a railing, and the stair up to the next
    storey (3.5 m) running left to right ('a') or right to left ('b')."""
    e = asset('fescape_' + ('b' if flip else 'a'))
    ir = M('black')
    W, D = 5.6, 1.0
    box(e, ir, (W, D, 0.05), (0, -D / 2, 0.025))  # landing
    for i in range(1, 8):
        box(e, M('dark'), (0.02, D - 0.06, 0.055), (-W / 2 + i * W / 8, -D / 2, 0.03))  # grating bars
    for x in (-W / 2, W / 2):  # end rails
        tube(e, ir, (x, 0, 0.95), (x, -D, 0.95), 0.018)
    tube(e, ir, (-W / 2, -D, 0.95), (W / 2, -D, 0.95), 0.022)  # top rail
    tube(e, ir, (-W / 2, -D, 0.5), (W / 2, -D, 0.5), 0.014)
    for i in range(0, 15):
        x = -W / 2 + i * W / 14
        box(e, ir, (0.02, 0.02, 0.95), (x, -D, 0.475))
    for x in (-W / 2, W / 2):
        tube(e, ir, (x, -D, 0.0), (x, 0, -0.55), 0.02)  # brackets under the landing
    # the stair: two stringers and treads, from this landing up to the next
    sg = -1 if flip else 1
    x0, x1, z1, y = -sg * 2.1, sg * 1.9, 3.5, -0.55
    for dy in (-0.22, 0.22):
        tube(e, ir, (x0, y + dy, 0.05), (x1, y + dy, z1), 0.02)
    n = 13
    for i in range(1, n):
        t = i / n
        box(e, M('dark'), (0.14, 0.46, 0.02), (x0 + (x1 - x0) * t, y, 0.05 + (z1 - 0.05) * t))
    tube(e, ir, (x0, y - 0.24, 0.95), (x1, y - 0.24, z1 + 0.9), 0.014)  # hand rail
    return e


def balcony():
    """A Haussmann continuous balcony, one bay (2.6 m): a stone slab on corbels and wrought-iron railing with curls."""
    e = asset('balcony')
    W, D = 2.6, 0.62
    box(e, M('stone'), (W, D, 0.14), (0, -D / 2, -0.07), bevel=0.02)
    for x in (-0.65, 0.65):
        box(e, M('stone'), (0.18, 0.42, 0.3), (x, -0.21, -0.28), bevel=0.03)  # corbels
    ir = M('black')
    tube(e, ir, (-W / 2, -D + 0.04, 0.96), (W / 2, -D + 0.04, 0.96), 0.026, verts=6)
    box(e, ir, (W, 0.02, 0.03), (0, -D + 0.04, 0.08))
    box(e, ir, (W, 0.02, 0.025), (0, -D + 0.04, 0.82))
    for i in range(16):
        x = -W / 2 + (i + 0.5) * W / 16
        box(e, ir, (0.016, 0.016, 0.74), (x, -D + 0.04, 0.45))
    for i in range(4):  # ironwork curls
        x = -W / 2 + (i + 0.5) * W / 4
        bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.012, major_segments=10, minor_segments=3,
                                         location=(x, -D + 0.04, 0.45), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.object
        _finish(o, e, ir, 0.0, False, 1)
    return e


def balconette():
    """A Haussmann balconette: a shallow iron guard across one French window (1.4 m)."""
    e = asset('balconette')
    W, D = 1.4, 0.22
    box(e, M('stone'), (W + 0.1, D + 0.04, 0.1), (0, -D / 2, -0.05), bevel=0.015)
    ir = M('black')
    for z in (0.06, 0.74):
        box(e, ir, (W, 0.025, 0.03), (0, -D, z))
    for x in (-W / 2, W / 2):
        box(e, ir, (0.025, D, 0.025), (x, -D / 2, 0.74))
    for i in range(8):
        x = -W / 2 + (i + 0.5) * W / 8
        box(e, ir, (0.014, 0.014, 0.68), (x, -D, 0.4))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.16, minor_radius=0.012, major_segments=10, minor_segments=3,
                                     location=(0, -D, 0.4), rotation=(math.pi / 2, 0, 0))
    _finish(bpy.context.object, e, ir, 0.0, False, 1)
    return e


def ac_wall():
    """An outdoor AC unit on wall brackets: the East Asian (and New York) facade's signature."""
    e = asset('ac_wall')
    box(e, M('acwhite'), (0.8, 0.28, 0.56), (0, -0.2, 0.28), bevel=0.025)
    cyl(e, M('dark'), 0.2, 0.03, (-0.1, -0.345, 0.28), rot=(math.pi / 2, 0, 0), verts=18)
    for i in range(5):
        box(e, M('midgrey'), (0.4, 0.012, 0.012), (-0.1, -0.36, 0.14 + i * 0.07))  # fan guard bars
    for x in (0.25, 0.33):
        box(e, M('midgrey'), (0.03, 0.012, 0.4), (x, -0.345, 0.28))  # side louvres
    for x in (-0.3, 0.3):
        box(e, M('steel'), (0.04, 0.36, 0.04), (x, -0.18, -0.02))  # brackets
        tube(e, M('steel'), (x, 0, -0.3), (x, -0.34, -0.02), 0.015)
    tube(e, M('acwhite'), (0.4, -0.15, 0.2), (0.55, 0, 0.2), 0.03)  # the pipe cover into the wall
    return e


def window_box():
    """A London window box: a painted planter under the sill with flowers (tinted per window)."""
    e = asset('window_box')
    box(e, M('darkwood'), (1.0, 0.22, 0.2), (0, -0.13, 0.1), bevel=0.02)
    for x in (-0.36, 0.36):
        box(e, M('black'), (0.04, 0.2, 0.04), (x, -0.1, -0.04))
    fl = M('white', 'T_')
    for i, (x, z, r) in enumerate([(-0.38, 0.25, 0.09), (-0.18, 0.28, 0.11), (0.02, 0.24, 0.09), (0.22, 0.29, 0.1), (0.4, 0.25, 0.08)]):
        ball(e, M('leaf'), r * 1.05, (x, -0.13, z - 0.02), sub=1)
        ball(e, fl, r * 0.55, (x + 0.03, -0.2, z + 0.05), sub=1)
    marker(e, 'crown', (0, -0.13, 0.15))
    return e



def balc_jp():
    """A Japanese apartment ('mansion') balcony, one bay (3.0 m): a concrete slab with a drip edge, a painted panel
    front (tinted per building) under a steel hand rail, and a drain spout."""
    e = asset('balc_jp')
    W, D = 3.0, 0.95
    box(e, M((0.84, 0.82, 0.78)), (W, D, 0.16), (0, -D / 2, 0.08), bevel=0.02)          # slab
    box(e, M((0.7, 0.68, 0.64)), (W, 0.05, 0.05), (0, -D + 0.02, -0.02))                # drip edge
    box(e, M('white', 'T_'), (W - 0.06, 0.05, 0.72), (0, -D + 0.05, 0.52), bevel=0.012)  # the panel front
    for x in (-W / 2 + 0.03, W / 2 - 0.03):
        box(e, M('white', 'T_'), (0.05, D - 0.08, 0.72), (x, -D / 2 - 0.02, 0.52))       # side panels
    st = M('steel')
    tube(e, st, (-W / 2, -D + 0.05, 1.08), (W / 2, -D + 0.05, 1.08), 0.03, verts=6)       # hand rail
    for i in range(5):
        x = -W / 2 + 0.06 + i * (W - 0.12) / 4
        box(e, st, (0.03, 0.03, 0.22), (x, -D + 0.05, 0.97))
    cyl(e, M('midgrey'), 0.03, 0.18, (W / 2 - 0.25, -D + 0.12, -0.06), verts=6)          # drain spout
    return e


def laundry():
    """Washing out to dry on a balcony: a pole on two hangers and a row of shirts, towels and a futon over the rail."""
    e = asset('laundry')
    st = M('steel')
    for x in (-1.1, 1.1):
        tube(e, st, (x, -0.05, 1.95), (x, -0.55, 1.75), 0.015, verts=5)
    tube(e, M('blue'), (-1.25, -0.55, 1.75), (1.25, -0.55, 1.75), 0.018, verts=6)
    cloth = [(0.95, 0.95, 0.93), (0.62, 0.78, 0.92), (0.95, 0.7, 0.74), (0.2, 0.24, 0.36), (0.98, 0.86, 0.4), (0.7, 0.86, 0.7)]
    x = -1.05
    for i, (w, h) in enumerate([(0.42, 0.55), (0.3, 0.7), (0.46, 0.5), (0.24, 0.45), (0.4, 0.62)]):
        c = cloth[(i * 2 + 1) % len(cloth)]
        box(e, M(c), (w, 0.025, h), (x + w / 2, -0.55, 1.74 - h / 2), bevel=0.008)
        x += w + 0.07
    # a futon airing over the hand rail
    box(e, M(cloth[(3 + 2) % len(cloth)]), (1.1, 0.06, 0.5), (0.55, -0.98, 0.86), rot=(0.12, 0, 0), bevel=0.02)
    box(e, M(cloth[5]), (1.1, 0.06, 0.32), (0.55, -0.9, 1.18), rot=(-0.5, 0, 0), bevel=0.02)
    return e


def pipe():
    """A downpipe, 1 m (stretched to the wall's height): round pipe stood off the wall; tinted per building."""
    e = asset('pipe')
    cyl(e, M('white', 'T_'), 0.055, 1.0, (0, -0.1, 0.5), verts=8, cap=False)
    box(e, M('white', 'T_'), (0.06, 0.1, 0.012), (0, -0.05, 0.5))  # a bracket ring every metre (stretches thin)
    return e


def meters():
    """Utility meters by a door: an electric meter box, a gas meter on its pipework, a junction box and conduits."""
    e = asset('meters')
    box(e, M((0.86, 0.86, 0.82)), (0.36, 0.14, 0.5), (-0.25, -0.07, 1.45), bevel=0.02)   # meter cabinet
    box(e, M('glassdk'), (0.2, 0.02, 0.14), (-0.25, -0.145, 1.52))
    box(e, M((0.72, 0.74, 0.7)), (0.3, 0.2, 0.34), (0.22, -0.1, 1.0), bevel=0.03)        # gas meter
    cyl(e, M('yellow'), 0.025, 1.0, (0.12, -0.08, 0.5), verts=6)                         # gas pipe up from the ground
    tube(e, M('yellow'), (0.12, -0.08, 1.0), (0.12, -0.08, 1.25), 0.025, verts=6)
    cyl(e, M('midgrey'), 0.02, 1.2, (-0.35, -0.05, 2.3), verts=6)                         # conduits up the wall
    cyl(e, M('midgrey'), 0.02, 1.2, (-0.15, -0.05, 2.3), verts=6)
    box(e, M('grey'), (0.22, 0.1, 0.18), (-0.25, -0.05, 2.95), bevel=0.015)              # junction box
    return e


# ---------------------------------------------------------------- shopfront bays (one per ground-floor bay of a shop)
# Modelled for a 3.0 m bay (the game stretches each to the wall's bay width) and the shop ground floor the facade
# shader paints: glass from 0.13 m to 3.1 m, the fascia from 3.27 m to 4.21 m with the shop's sign on it 0.14 m out.
# The frame stands proud of the painted glass (which still shows the lit shop behind it) and boxes in the fascia
# band without covering the sign. Pilasters and the fascia box are tinted per building.
SF_W, SF_GLASS, SF_ALU = 3.0, 3.1, (0.74, 0.76, 0.78)


def sf_frame():
    """A shopfront bay: tinted pilasters, an aluminium glazing frame with a door, kick plate and handle, and a
    fascia box (ledge and cap) around the sign band, with a warm light strip under the ledge."""
    e = asset('sf_frame')
    W, G = SF_W, SF_GLASS
    tint, alu = M('white', 'T_'), M(SF_ALU)
    for x in (-W / 2 + 0.07, W / 2 - 0.07):                                          # pilasters (half on each bay)
        box(e, tint, (0.14, 0.2, 4.32), (x, -0.1, 2.16), bevel=0.012)
        box(e, M('dark'), (0.15, 0.21, 0.3), (x, -0.105, 0.15))                       # a dark plinth foot
    gx = W / 2 - 0.15
    box(e, M('dark'), (2 * gx, 0.09, 0.14), (0, -0.045, 0.07))                        # kick plate
    box(e, alu, (2 * gx, 0.09, 0.07), (0, -0.07, 0.17))                               # sill bar
    box(e, alu, (2 * gx, 0.09, 0.08), (0, -0.07, G))                                  # head bar
    box(e, alu, (2 * gx, 0.07, 0.05), (0, -0.06, 2.32))                               # transom
    for x in (-gx, gx, -0.42, 0.52):                                                  # jambs and mullions
        box(e, alu, (0.07, 0.09, G - 0.17), (x, -0.07, (G + 0.17) / 2))
    box(e, alu, (0.05, 0.07, 2.12), (-1.05 + 0.08, -0.06, 1.24))                     # the door's meeting stile
    tube(e, M('steel'), (-0.56, -0.16, 0.85), (-0.56, -0.16, 1.55), 0.017, verts=6)  # pull handle
    for z in (0.85, 1.55):
        box(e, M('steel'), (0.03, 0.08, 0.03), (-0.56, -0.11, z))
    box(e, M((0.95, 0.85, 0.3)), (0.22, 0.012, 0.12), (-1.2, -0.115, 1.35))         # an 'open' sticker on the door
    # the fascia box: a ledge under the sign band and a cap over it, standing 0.42 m out (the sign is at 0.14 m)
    box(e, tint, (W, 0.42, 0.1), (0, -0.21, 3.21), bevel=0.015)
    box(e, tint, (W, 0.46, 0.11), (0, -0.23, 4.27), bevel=0.02)
    box(e, M('dark'), (W, 0.03, 0.05), (0, -0.43, 3.21))                             # a dark drip line on the ledge
    box(e, M((1.0, 0.86, 0.62), 'G_'), (W - 0.3, 0.07, 0.02), (0, -0.33, 3.155))     # light strip under the ledge
    for x in (-0.9, 0.9):                                                              # two downlights in the cap
        cyl(e, M((1.0, 0.9, 0.72), 'G_'), 0.05, 0.02, (x, -0.32, 4.21), verts=10)
    return e


def sf_shutter():
    """A closed bay: a ribbed roller shutter (tinted) down from a shutter box, in steel guide rails, with a bottom
    bar and a lock."""
    e = asset('sf_shutter')
    W, G = SF_W - 0.3, SF_GLASS
    tint = M('white', 'T_')
    box(e, tint, (W, 0.015, G), (0, -0.16, G / 2))                                     # the curtain
    n = 34
    for i in range(n):                                                                 # ribs
        box(e, tint, (W, 0.03, 0.022), (0, -0.175, 0.12 + i * (G - 0.2) / (n - 1)))
    box(e, M('grey'), (W + 0.06, 0.3, 0.26), (0, -0.17, G + 0.1), bevel=0.02)        # shutter box
    for x in (-W / 2 - 0.02, W / 2 + 0.02):
        box(e, M('midgrey'), (0.06, 0.12, G), (x, -0.13, G / 2))                       # guide rails
    box(e, M('midgrey'), (W, 0.06, 0.08), (0, -0.19, 0.06))                           # bottom bar
    box(e, M('dark'), (0.08, 0.05, 0.1), (0.2, -0.23, 0.12))                          # padlock
    return e


def sf_lattice():
    """An izakaya front: a dark timber koshi lattice over the glass, slats on rails, on a timber sill."""
    e = asset('sf_lattice')
    W, G = SF_W - 0.3, SF_GLASS
    wd = M((0.3, 0.2, 0.13))
    n = 30
    for i in range(n):
        x = -W / 2 + 0.05 + i * (W - 0.1) / (n - 1)
        box(e, wd, (0.035, 0.04, G - 0.3), (x, -0.13, 0.2 + (G - 0.3) / 2))
    for z in (0.2, 1.15, 2.25, G - 0.08):
        box(e, wd, (W, 0.06, 0.06), (0, -0.12, z))
    box(e, M((0.24, 0.16, 0.1)), (W + 0.1, 0.22, 0.12), (0, -0.11, 0.06), bevel=0.01)  # sill
    return e


def sf_canopy():
    """A thin concrete canopy (hisashi) over a bay, a little above the sign band's ledge: shade over the glass."""
    e = asset('sf_canopy')
    box(e, M((0.82, 0.81, 0.78)), (SF_W, 0.85, 0.08), (0, -0.425, 3.12), bevel=0.01)
    box(e, M((0.62, 0.61, 0.59)), (SF_W, 0.04, 0.14), (0, -0.85, 3.1))
    return e


# ---------------------------------------------------------------- shopfront layer (against the wall, back at y = 0)
def awning(striped):
    """A deep shop awning, one 2.4 m module (the game sets several side by side): a fabric canopy sloping 1.3 m out
    from 3.0 m to 2.55 m, a straight valance at the front and cheeks at the ends, on two steel arms. The fabric is
    tinted per shop; the striped one has white stripes over the tint."""
    e = asset('awning_stripe' if striped else 'awning')
    W, D, z0, z1 = 2.4, 1.3, 3.0, 2.55
    fab = M('white', 'T_')
    ang = math.atan2(z0 - z1, D)
    L = math.hypot(D, z0 - z1)
    box(e, fab, (W, L, 0.03), (0, -D / 2, (z0 + z1) / 2), rot=(ang, 0, 0))
    if striped:
        n = 8
        for i in range(0, n, 2):
            x = -W / 2 + (i + 0.5) * W / n
            box(e, M('white'), (W / n, L + 0.002, 0.034), (x, -D / 2, (z0 + z1) / 2 + 0.002), rot=(ang, 0, 0))
    box(e, fab, (W, 0.03, 0.26), (0, -D, z1 - 0.13))                                   # valance
    if striped:
        for i in range(0, 8, 2):
            box(e, M('white'), (W / 8, 0.034, 0.262), (-W / 2 + (i + 0.5) * W / 8, -D, z1 - 0.13))
    box(e, M('white'), (W, 0.035, 0.03), (0, -D - 0.002, z1 - 0.245))                  # hem piping
    for x in (-W / 2 + 0.015, W / 2 - 0.015):                                           # cheeks
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in [(x, 0, z0), (x, -D, z1), (x, -D, z1 - 0.26), (x, 0, z0 - 0.5)]]
        bm.faces.new(vs)
        me = bpy.data.meshes.new('cheek')
        bm.to_mesh(me)
        o = bpy.data.objects.new('cheek', me)
        bpy.context.scene.collection.objects.link(o)
        sol = o.modifiers.new('sol', 'SOLIDIFY')
        sol.thickness = 0.03
        _finish(o, e, fab)
    for x in (-W / 2 + 0.2, W / 2 - 0.2):                                               # folding arms
        tube(e, M('steel'), (x, 0, z0 - 0.75), (x, -D + 0.05, z1 - 0.02), 0.018, verts=6)
    box(e, M('dark'), (W, 0.1, 0.12), (0, -0.05, z0 + 0.04), bevel=0.02)                 # the roller box
    return e


def noren():
    """A noren: a split cloth curtain hanging across a shop's doorway from a wooden rod at 2.25 m (tinted)."""
    e = asset('noren')
    box(e, M('darkwood'), (1.6, 0.05, 0.05), (0, -0.16, 2.27))
    for x in (-0.78, 0.78):
        box(e, M('darkwood'), (0.04, 0.16, 0.04), (x, -0.08, 2.27))
    cloth = M('white', 'T_')
    for i in range(4):
        x = -0.6 + i * 0.4
        box(e, cloth, (0.37, 0.02, 0.85), (x, -0.16, 1.82), bevel=0.005)
        box(e, M('white'), (0.2, 0.024, 0.2), (x, -0.165, 1.9))                     # the crest (a pale roundel)
    return e


def stools():
    """Three counter stools in a row (red seats, tinted; chrome legs and a foot ring)."""
    e = asset('stools')
    seat = M('white', 'T_')
    for x in (-0.6, 0.0, 0.6):
        cyl(e, seat, 0.19, 0.08, (x, 0, 0.7), verts=14, bevel=0.02)
        cyl(e, M('steel'), 0.035, 0.66, (x, 0, 0.35), verts=8)
        ring(e, M('steel'), 0.14, 0.012, (x, 0, 0.28), maj=12, mn=4)
        cyl(e, M('dark'), 0.17, 0.03, (x, 0, 0.015), verts=12)
    return e


def menu_case():
    """A restaurant's display case of plastic food: a wooden cabinet, a lit glass case with dishes on two shelves,
    a price strip; it glows from inside."""
    e = asset('menu_case')
    box(e, M('darkwood'), (1.1, 0.45, 0.8), (0, -0.25, 0.4), bevel=0.02)
    box(e, M('black'), (1.14, 0.49, 0.05), (0, -0.25, 0.82))
    box(e, mat('G_case', (0.95, 0.92, 0.82)), (1.04, 0.38, 0.6), (0, -0.25, 1.15))
    box(e, M('dark'), (1.12, 0.47, 0.05), (0, -0.25, 1.47), bevel=0.01)
    dish = [(0.95, 0.55, 0.2), (0.85, 0.3, 0.2), (0.98, 0.86, 0.5), (0.5, 0.72, 0.35), (0.92, 0.92, 0.88), (0.7, 0.42, 0.28)]
    for r, z in enumerate((0.88, 1.12)):
        for c in range(3):
            x = -0.34 + c * 0.34
            cyl(e, M('white'), 0.12, 0.03, (x, -0.3, z), verts=12)
            ball(e, M(dish[(r * 3 + c) % len(dish)]), 0.09, (x, -0.3, z + 0.06), scale=(1, 1, 0.6), sub=1)
            box(e, M('white'), (0.16, 0.012, 0.04), (x, -0.45, z - 0.01))
    box(e, M('red'), (1.04, 0.02, 0.08), (0, -0.475, 0.72))
    return e


def sign_stand():
    """A standing shop sign on the pavement: a tall lit box on a weighted base, a coloured frame (tinted) and a
    glowing face with bold blocks of lettering (unreadable shapes, no real text)."""
    e = asset('sign_stand')
    box(e, M('dark'), (0.6, 0.45, 0.1), (0, 0, 0.05), bevel=0.02)
    box(e, M('white', 'T_'), (0.5, 0.28, 1.6), (0, 0, 0.95), bevel=0.025)
    for y in (-0.145, 0.145):
        box(e, mat('G_signface', (0.98, 0.95, 0.88)), (0.4, 0.01, 1.42), (0, y, 0.95))
        for i, h in enumerate((0.2, 0.17, 0.2, 0.15, 0.18)):
            box(e, mat('G_signink', (0.75, 0.12, 0.12)), (0.26, 0.012, h), (0, y * 1.03, 1.5 - i * 0.24))
    box(e, M('white', 'T_'), (0.56, 0.32, 0.06), (0, 0, 1.78), bevel=0.02)
    return e


def lantern():
    """A pair of red paper lanterns on a bracket by an izakaya's door, at about 2.4 m; they glow."""
    e = asset('lantern')
    for x in (-0.55, 0.55):
        tube(e, M('black'), (x, 0, 2.75), (x, -0.4, 2.75), 0.015, verts=5)
        cyl(e, M('black'), 0.006, 0.12, (x, -0.4, 2.69), verts=4)
        ball(e, mat('G_lantern', (1.0, 0.3, 0.18)), 0.2, (x, -0.4, 2.4), scale=(1, 1, 1.35), sub=2)
        cyl(e, M('black'), 0.13, 0.05, (x, -0.4, 2.67), verts=10)
        cyl(e, M('black'), 0.13, 0.05, (x, -0.4, 2.13), verts=10)
        box(e, M('black'), (0.12, 0.01, 0.26), (x, -0.61, 2.4))  # a painted character band (abstract)
    return e


def plants():
    """A cluster of potted plants by a shop door: terracotta and glazed pots, leaves tinted."""
    e = asset('plants')
    leaf = M('white', 'T_')
    for (x, y, r, h, pc) in [(-0.3, -0.05, 0.2, 0.36, (0.76, 0.42, 0.3)), (0.12, -0.1, 0.16, 0.3, (0.22, 0.34, 0.5)), (0.42, 0.0, 0.13, 0.24, (0.88, 0.85, 0.78))]:
        cyl(e, M(pc), r, h, (x, y, h / 2), r2=r * 0.78, verts=12)
        cyl(e, M('soil'), r * 0.92, 0.02, (x, y, h - 0.01), verts=12)
        for k, (dx, dy, dz, rr) in enumerate([(0, 0, 0.28, 0.24), (0.1, 0.05, 0.42, 0.18), (-0.1, -0.03, 0.4, 0.17), (0.02, -0.06, 0.58, 0.13)]):
            ball(e, leaf, rr * r / 0.2, (x + dx * r / 0.2, y + dy, h + dz * r / 0.2), sub=1)
    box(e, M('wood'), (0.3, 0.3, 0.06), (0.12, -0.1, 0.0))
    marker(e, 'crown', (0, -0.05, 0.6))
    return e


def crates():
    """Stacked plastic drink crates and a cardboard box behind a shop."""
    e = asset('crates')
    cols = [(0.86, 0.2, 0.18), (0.95, 0.75, 0.15), (0.2, 0.42, 0.75)]
    for i, (x, z) in enumerate([(-0.25, 0.15), (-0.25, 0.45), (0.22, 0.15), (-0.25, 0.75)]):
        c = M(cols[i % 3])
        box(e, c, (0.45, 0.34, 0.28), (x, 0, z), bevel=0.02)
        box(e, M('dark'), (0.36, 0.36, 0.2), (x, 0, z + 0.02))
    box(e, M((0.72, 0.56, 0.38)), (0.4, 0.34, 0.32), (0.22, 0.0, 0.45), bevel=0.01)
    box(e, M((0.82, 0.76, 0.6)), (0.4, 0.06, 0.32), (0.22, -0.15, 0.45))
    return e


# ---------------------------------------------------------------- street furniture (against walls and kerbs)
def util_box():
    """A roadside electrical cabinet: a big grey-green box on a plinth, vents, a warning sticker and flyers."""
    e = asset('util_box')
    body = M('white', 'T_')
    box(e, M('conc'), (1.0, 0.6, 0.12), (0, 0, 0.06), bevel=0.02)
    box(e, body, (0.9, 0.5, 1.25), (0, 0, 0.74), bevel=0.03)
    box(e, body, (0.96, 0.56, 0.06), (0, 0, 1.38), bevel=0.02)
    for x in (-0.22, 0.22):
        box(e, M('midgrey'), (0.38, 0.01, 1.05), (x, -0.255, 0.72))
    for i in range(5):
        box(e, M('dark'), (0.2, 0.012, 0.02), (0.22, -0.262, 1.1 + i * 0.04))
    box(e, M('yellow'), (0.12, 0.012, 0.1), (-0.22, -0.262, 1.12))
    box(e, M((0.95, 0.95, 0.92)), (0.18, 0.012, 0.24), (-0.25, -0.262, 0.8))
    box(e, M((0.98, 0.6, 0.7)), (0.14, 0.012, 0.18), (0.2, -0.262, 0.62))
    return e


def bins():
    """A pair of recycling bins: one for cans and bottles, one for burnables, round and slot openings."""
    e = asset('bins')
    for x, c in ((-0.3, (0.2, 0.5, 0.85)), (0.3, (0.3, 0.6, 0.35))):
        box(e, M(c), (0.5, 0.45, 0.85), (x, 0, 0.43), bevel=0.04)
        box(e, M('dark'), (0.52, 0.47, 0.06), (x, 0, 0.88), bevel=0.02)
        cyl(e, M('black'), 0.09, 0.02, (x, -0.226, 0.66), rot=(math.pi / 2, 0, 0), verts=12)
        box(e, M('white'), (0.36, 0.01, 0.08), (x, -0.228, 0.42))
    return e


def bike_rack():
    """A row of three steel hoop stands for bicycles (2.2 m)."""
    e = asset('bike_rack')
    st = M('steel')
    for x in (-0.8, 0.0, 0.8):
        for y in (-0.35, 0.35):
            tube(e, st, (x, y, 0.0), (x, y, 0.62), 0.03, verts=8)
        tube(e, st, (x, -0.35, 0.62), (x, 0.35, 0.62), 0.03, verts=8)
    return e


def signpost():
    """A street signpost: a slim galvanised pole with a no-entry disc (red, a white bar) and a rectangular blue plate,
    both with plain grey backs. The symbols lie on the front faces only: as deep as the discs they came through the
    back and flickered there."""
    e = asset('signpost')
    cyl(e, M('steel'), 0.035, 2.8, (0, 0, 1.4), verts=8)
    cyl(e, M('red'), 0.3, 0.02, (0, -0.055, 2.45), rot=(math.pi / 2, 0, 0), verts=20)
    cyl(e, M('steel'), 0.3, 0.012, (0, -0.041, 2.45), rot=(math.pi / 2, 0, 0), verts=20)
    box(e, M('white'), (0.42, 0.012, 0.1), (0, -0.069, 2.45))
    box(e, M('blue'), (0.5, 0.02, 0.3), (0, -0.055, 1.98))
    box(e, M('steel'), (0.5, 0.012, 0.3), (0, -0.041, 1.98))
    box(e, M('white'), (0.12, 0.012, 0.16), (-0.12, -0.069, 1.98))
    cyl(e, M('steel'), 0.04, 0.04, (0, 0, 2.8), verts=8)
    return e


def planter_long():
    """A long concrete kerbside planter with a low hedge."""
    e = asset('planter_long')
    box(e, M('conc'), (1.8, 0.55, 0.5), (0, 0, 0.25), bevel=0.03)
    box(e, M('soil'), (1.7, 0.45, 0.04), (0, 0, 0.5))
    leaf = M('white', 'T_')
    for i in range(6):
        ball(e, leaf, 0.24 + 0.04 * (i % 2), (-0.72 + i * 0.29, 0.0, 0.66 + 0.03 * (i % 3)), scale=(1.1, 1, 0.9), sub=1)
    marker(e, 'crown', (0, 0, 0.55))
    return e


def ac_ground():
    """An outdoor AC condenser standing on the ground against a wall (alleys, shop sides), with its pipework."""
    e = asset('ac_ground')
    box(e, M('dark'), (0.86, 0.36, 0.1), (0, -0.2, 0.05))
    box(e, M('acwhite'), (0.8, 0.3, 0.6), (0, -0.2, 0.4), bevel=0.025)
    cyl(e, M('dark'), 0.2, 0.03, (-0.1, -0.355, 0.4), rot=(math.pi / 2, 0, 0), verts=18)
    for i in range(5):
        box(e, M('midgrey'), (0.4, 0.012, 0.012), (-0.1, -0.37, 0.26 + i * 0.07))
    tube(e, M('acwhite'), (0.42, -0.15, 0.35), (0.42, -0.04, 0.35), 0.03, verts=6)
    cyl(e, M('acwhite'), 0.035, 1.4, (0.42, -0.04, 1.05), verts=6)
    return e


def valance():
    """A shop's cloth valance, one 2.4 m module: a banner hung from a rod at 3.0 m across the top of the shopfront,
    with a scalloped hem and a pale wave band (tinted per shop), like the noren-style fronts of noodle bars."""
    e = asset('valance')
    W = 2.4
    box(e, M('darkwood'), (W, 0.06, 0.06), (0, -0.12, 3.02))
    cloth = M('white', 'T_')
    box(e, cloth, (W, 0.02, 0.42), (0, -0.14, 2.8))
    n = 6
    for i in range(n):  # the scallops: half discs under the banner
        x = -W / 2 + (i + 0.5) * W / n
        cyl(e, cloth, W / n / 2, 0.02, (x, -0.14, 2.59), rot=(math.pi / 2, 0, 0), verts=12)
        cyl(e, M('white'), W / n / 2 * 0.55, 0.024, (x, -0.142, 2.66), rot=(math.pi / 2, 0, 0), verts=10)
    box(e, M('white'), (W, 0.024, 0.05), (0, -0.142, 2.95))
    return e

# ---------------------------------------------------------------- building kit, part 2 (wall depth above the shops)
# Small Japanese blocks (the shader's style 3: a 2.6 m bay, 3.2 m storeys, the window 0.56 of the bay wide from 0.3
# to 0.84 of the storey), their open corridors and stairs, office slab ledges and mullion fins, rooftop AC plant.
WJ_W, WJ_H = 1.46, 1.73


def win_surround(e):
    """The window's aluminium surround and a concrete sill, standing out from the wall (origin: the sill's centre)."""
    alu = M(SF_ALU)
    W, H = WJ_W, WJ_H
    for x in (-W / 2 - 0.025, W / 2 + 0.025):
        box(e, alu, (0.05, 0.08, H + 0.05), (x, -0.04, H / 2))
    box(e, alu, (W + 0.1, 0.08, 0.05), (0, -0.04, H + 0.025))
    box(e, alu, (W, 0.05, 0.04), (0, -0.025, H * 0.5))                             # the sliding sashes' meeting rail
    box(e, alu, (0.04, 0.05, H), (0.05, -0.03, H / 2))                              # and their meeting stile
    box(e, M('conc'), (W + 0.24, 0.16, 0.07), (0, -0.08, -0.035), bevel=0.01)        # sill
    box(e, M('dark'), (W + 0.24, 0.02, 0.02), (0, -0.16, -0.06))                    # its drip groove


def win_hood():
    """A small block's window under a hisashi: a thin concrete hood over the window, on top of the surround."""
    e = asset('win_hood')
    win_surround(e)
    W, H = WJ_W, WJ_H
    box(e, M('white', 'T_'), (W + 0.36, 0.42, 0.07), (0, -0.21, H + 0.16), bevel=0.012)  # the hood (tinted)
    box(e, M('dark'), (W + 0.36, 0.02, 0.02), (0, -0.41, H + 0.115))
    return e


def win_grille():
    """A ground or corridor window behind an aluminium security grille (vertical bars on two rails)."""
    e = asset('win_grille')
    win_surround(e)
    W, H = WJ_W, WJ_H
    alu = M((0.62, 0.64, 0.66))
    for z in (0.12, H - 0.12):
        box(e, alu, (W + 0.08, 0.14, 0.035), (0, -0.12, z))
    for i in range(12):
        box(e, alu, (0.03, 0.03, H - 0.1), (-W / 2 + (i + 0.5) * W / 12, -0.18, H / 2))
    return e


CO_W, CO_D, CO_FH = 2.6, 1.25, 3.2


def corridor():
    """An open-air corridor (sotorouka) along a small block, one bay: a slab with a drip edge, a tinted steel
    railing over a solid lower panel, and a ceiling light under the slab above."""
    e = asset('corridor')
    W, D = CO_W, CO_D
    box(e, M((0.8, 0.79, 0.76)), (W, D, 0.18), (0, -D / 2, -0.09), bevel=0.015)       # slab
    box(e, M((0.62, 0.61, 0.6)), (W, 0.05, 0.05), (0, -D + 0.025, -0.2))               # drip edge
    box(e, M((0.4, 0.42, 0.43)), (W, D - 0.1, 0.01), (0, -D / 2, 0.005))                # non-slip floor sheet
    tint = M('white', 'T_')
    box(e, tint, (W, 0.06, 0.55), (0, -D + 0.03, 0.275), bevel=0.01)                   # the solid lower panel
    tube(e, tint, (-W / 2, -D + 0.03, 1.1), (W / 2, -D + 0.03, 1.1), 0.032, verts=6)  # hand rail
    box(e, tint, (W, 0.03, 0.03), (0, -D + 0.03, 0.56))
    for i in range(14):
        box(e, tint, (0.025, 0.025, 0.52), (-W / 2 + (i + 0.5) * W / 14, -D + 0.03, 0.83))
    box(e, M((1.0, 0.9, 0.7), 'G_'), (0.28, 0.12, 0.05), (0.4, -D * 0.5, CO_FH - 0.205))  # ceiling light (above)
    cyl(e, M('midgrey'), 0.035, 0.2, (W / 2 - 0.2, -D + 0.12, -0.22), verts=6)           # drain spout
    return e


def stair_jp():
    """An open steel stair up one storey (3.2 m) beside a corridor: tinted stringers, chequer-plate treads and
    landing, a railing; it climbs toward +X, outside the corridor's line."""
    e = asset('stair_jp')
    tint = M('white', 'T_')
    y, w = -CO_D - 0.5, 0.9
    x0, x1, n = -2.0, 1.4, 16
    for dy in (-w / 2, w / 2):
        tube(e, tint, (x0, y + dy, 0.0), (x1, y + dy, CO_FH), 0.05, verts=4)            # stringers
    for i in range(n):
        t = (i + 0.5) / n
        box(e, M((0.5, 0.52, 0.54)), (0.28, w - 0.06, 0.04), (x0 + (x1 - x0) * t, y, CO_FH * t))
    box(e, M((0.5, 0.52, 0.54)), (1.0, w + 0.45, 0.08), (x1 + 0.5, y + 0.2, CO_FH - 0.04))  # landing onto the corridor
    tube(e, tint, (x0, y - w / 2, 1.0), (x1, y - w / 2, CO_FH + 1.0), 0.025, verts=6)  # outer hand rail
    for i in range(1, 6):
        t = i / 6
        box(e, tint, (0.03, 0.03, 1.0), (x0 + (x1 - x0) * t, y - w / 2, CO_FH * t + 0.5))
    for x in (x1 + 1.0,):
        box(e, tint, (0.03, w + 0.45, 0.03), (x, y + 0.2, CO_FH + 1.05))
    tube(e, tint, (x0 + 0.1, y - w / 2, -0.02), (x0 + 0.1, y - w / 2, -3.2), 0.05, verts=4)  # a post to the flight below
    return e


def of_ledge():
    """An office's slab edge, 1 m (stretched along the wall): a deep concrete band with a metal sunshade blade."""
    e = asset('of_ledge')
    box(e, M('white', 'T_'), (1.0, 0.34, 0.3), (0, -0.17, 0.15))
    box(e, M('dark'), (1.0, 0.02, 0.03), (0, -0.34, -0.01))
    box(e, M((0.58, 0.6, 0.62)), (1.0, 0.36, 0.035), (0, -0.4, 2.2))                   # the sunshade blade
    return e


def of_fin():
    """An office mullion fin, 1 m tall (stretched to the storeys): a deep aluminium fin between window bays."""
    e = asset('of_fin')
    box(e, M('white', 'T_'), (0.09, 0.4, 1.0), (0, -0.2, 0.5))
    box(e, M((0.4, 0.42, 0.44)), (0.1, 0.03, 1.0), (0, -0.4, 0.5))
    return e


def roof_ac():
    """Rooftop AC plant: three outdoor units with top fans on a steel frame, their pipes in a covered tray."""
    e = asset('roof_ac')
    st = M('steel')
    box(e, st, (3.4, 1.1, 0.08), (0, 0, 0.3))
    for x in (-1.6, 1.6):
        for yy in (-0.5, 0.5):
            box(e, st, (0.08, 0.08, 0.3), (x, yy, 0.15))
    for i, x in enumerate((-1.1, 0.0, 1.1)):
        box(e, M('acwhite'), (1.0, 0.8, 1.5), (x, 0, 1.09), bevel=0.03)
        for z in range(6):
            box(e, M('midgrey'), (0.9, 0.82, 0.015), (x, 0, 0.45 + z * 0.17))         # side louvres
        cyl(e, M('dark'), 0.34, 0.05, (x, 0, 1.86), verts=16)                           # fan opening
        for k in range(3):
            box(e, M('midgrey'), (0.7, 0.02, 0.02), (x, -0.2 + k * 0.2, 1.89))          # fan guard
    box(e, M('acwhite'), (3.2, 0.22, 0.16), (0, 0.66, 0.42))                             # pipe tray
    return e


# ---------------------------------------------------------------- the dressing pass: variants and new furniture
def vending_b():
    """A second drinks machine: a tall glass-fronted cooler with a big lit panel of bottles behind the door, a round
    selection dial and a canopy top; the body is tinted."""
    e = asset('vending_b')
    body = M('white', 'T_')
    box(e, body, (1.06, 0.78, 1.84), (0, 0, 0.98), bevel=0.03)
    box(e, body, (1.12, 0.9, 0.1), (0, -0.04, 1.93), bevel=0.03)                 # the canopy lip
    box(e, mat('G_topband', (0.98, 0.96, 0.9)), (0.96, 0.02, 0.14), (0, -0.396, 1.78))
    box(e, M('black'), (1.0, 0.72, 0.07), (0, 0, 0.035), bevel=0.01)
    box(e, M('dark'), (0.74, 0.05, 1.22), (-0.1, -0.38, 1.04), bevel=0.02)       # the glass door's frame
    box(e, mat('G_display', (0.86, 0.92, 0.98)), (0.66, 0.02, 1.12), (-0.1, -0.402, 1.04))
    accents = [(0.15, 0.7, 0.95), (1, 0.3, 0.45), (0.45, 0.85, 0.4), (1, 0.82, 0.2), (0.95, 0.95, 0.95)]
    for r in range(4):
        z = 0.58 + r * 0.27
        box(e, mat('G_shelf', (0.95, 0.97, 1.0)), (0.64, 0.05, 0.012), (-0.1, -0.41, z - 0.005))
        for c in range(5):
            col = accents[(r * 2 + c) % len(accents)]
            cyl(e, mat('G_' + 'q%d' % ((r * 2 + c) % len(accents)), col), 0.04, 0.2, (-0.36 + c * 0.13, -0.42, z + 0.1), r2=0.022, verts=6)
    box(e, M('steel'), (0.03, 0.05, 0.5), (0.24, -0.43, 1.05), bevel=0.01)       # the door handle
    cyl(e, M('midgrey'), 0.09, 0.04, (0.39, -0.4, 1.25), rot=(math.pi / 2, 0, 0), verts=16)  # the selection dial
    cyl(e, M('black'), 0.05, 0.05, (0.39, -0.42, 1.25), rot=(math.pi / 2, 0, 0), verts=12)
    box(e, mat('G_card', (0.3, 1.0, 0.6)), (0.12, 0.04, 0.05), (0.39, -0.4, 1.0))
    box(e, M('dark'), (0.2, 0.05, 0.14), (0.39, -0.39, 0.3), bevel=0.015)        # the pickup flap
    box(e, M('midgrey'), (0.02, 0.5, 0.3), (0.535, 0.05, 0.32))
    return e


def bicycle_b():
    """A second city bike: a diamond frame, straight bars, a child seat over the rear wheel and a front lamp; the
    frame is tinted."""
    e = asset('bicycle_b')
    fr = M('white', 'T_')
    tyre, steel = M('rubber'), M('steel')
    for y in (-0.5, 0.5):
        ring(e, tyre, 0.32, 0.03, (0, y, 0.34), rot=(0, math.pi / 2, 0), maj=22, mn=6)
        ring(e, steel, 0.29, 0.011, (0, y, 0.34), rot=(0, math.pi / 2, 0), maj=22, mn=4)
        cyl(e, steel, 0.033, 0.09, (0, y, 0.34), rot=(0, math.pi / 2, 0), verts=8)
        for k in range(6):
            a = k * math.pi / 6
            tube(e, steel, (0, y + math.cos(a) * 0.29, 0.34 + math.sin(a) * 0.29), (0, y - math.cos(a) * 0.29, 0.34 - math.sin(a) * 0.29), 0.004, verts=4)
    tube(e, fr, (0, 0.5, 0.34), (0, 0.04, 0.38), 0.022)
    tube(e, fr, (0, 0.04, 0.38), (0, 0.1, 0.86), 0.026)
    tube(e, fr, (0, 0.1, 0.84), (0, -0.36, 0.84), 0.024)                      # the top tube: a diamond frame
    tube(e, fr, (0, 0.04, 0.38), (0, -0.36, 0.8), 0.028)
    tube(e, fr, (0, 0.5, 0.34), (0, 0.1, 0.84), 0.018)
    tube(e, fr, (0, -0.5, 0.34), (0, -0.37, 0.9), 0.022)
    tube(e, steel, (0, -0.37, 0.9), (0, -0.38, 0.98), 0.02)
    tube(e, steel, (-0.29, -0.38, 0.98), (0.29, -0.38, 0.98), 0.014)
    for s in (-1, 1):
        cyl(e, M('rubber'), 0.022, 0.1, (s * 0.31, -0.38, 0.98), rot=(0, math.pi / 2, 0), verts=8)
    box(e, M('black'), (0.12, 0.25, 0.06), (0, 0.12, 0.93), bevel=0.025)
    tube(e, steel, (0, 0.1, 0.86), (0, 0.11, 0.91), 0.016)
    cyl(e, M('midgrey'), 0.09, 0.02, (0.04, 0.04, 0.38), rot=(0, math.pi / 2, 0), verts=14)
    box(e, M('dark'), (0.2, 0.36, 0.02), (0, 0.48, 0.72))                       # the rear rack...
    seat = M((0.95, 0.82, 0.3))                                                 # ...and a child seat on it
    box(e, M('dark'), (0.3, 0.32, 0.06), (0, 0.5, 0.78), bevel=0.02)
    box(e, seat, (0.32, 0.06, 0.42), (0, 0.66, 0.98), bevel=0.03)
    for sx in (-1, 1):
        box(e, seat, (0.04, 0.3, 0.2), (sx * 0.15, 0.52, 0.9), bevel=0.015)
    cyl(e, M('dark'), 0.04, 0.07, (0, -0.47, 0.78), rot=(math.pi / 2, 0, 0), verts=10)
    cyl(e, mat('G_lamp', (1.0, 0.95, 0.8)), 0.03, 0.01, (0, -0.51, 0.78), rot=(math.pi / 2, 0, 0), verts=10)
    tube(e, steel, (0.05, 0.25, 0.35), (0.18, 0.4, 0.02), 0.01, verts=4)
    return e


def post_box():
    """A red pillar post box: a round body, a domed cap, two slots and a small white notice plate (no emblem)."""
    e = asset('post_box')
    red = M((0.82, 0.1, 0.1))
    box(e, M('conc'), (0.56, 0.56, 0.08), (0, 0, 0.04), bevel=0.02)
    cyl(e, red, 0.24, 1.08, (0, 0, 0.62), verts=24)
    cyl(e, red, 0.27, 0.06, (0, 0, 1.18), verts=24, bevel=0.015)
    ball(e, red, 0.25, (0, 0, 1.2), scale=(1, 1, 0.45), sub=2)
    for x in (-0.09, 0.09):
        box(e, M('black'), (0.13, 0.05, 0.025), (x, -0.225, 1.02))
        box(e, red, (0.16, 0.06, 0.04), (x, -0.23, 1.055), bevel=0.01)
    box(e, M('white'), (0.2, 0.012, 0.13), (0, -0.24, 0.8))
    for i in range(3):
        box(e, M('dark'), (0.14, 0.014, 0.012), (0, -0.247, 0.83 - i * 0.03))
    box(e, M('dark'), (0.12, 0.012, 0.08), (0, -0.24, 0.5))
    return e


def guardrail():
    """A white pedestrian guard fence along the kerb (2 m): posts and a top rail, two lower rails, and a round
    plate of the ward's (abstract) mark in the middle."""
    e = asset('guardrail')
    w = M('white')
    for x in (-0.98, 0.98):
        cyl(e, w, 0.035, 0.82, (x, 0, 0.41), verts=10)
        cyl(e, w, 0.045, 0.03, (x, 0, 0.83), verts=10)
    tube(e, w, (-1.0, 0, 0.8), (1.0, 0, 0.8), 0.03, verts=10)
    for z in (0.32, 0.56):
        tube(e, w, (-0.98, 0, z), (0.98, 0, z), 0.018, verts=8)
    for k in range(9):
        x = -0.8 + k * 0.2
        if abs(x) > 0.2:
            tube(e, w, (x, 0, 0.32), (x, 0, 0.56), 0.012, verts=6)
    cyl(e, w, 0.16, 0.03, (0, 0, 0.56), rot=(math.pi / 2, 0, 0), verts=20)
    cyl(e, M('green' if 'green' in C else (0.2, 0.55, 0.35)), 0.12, 0.034, (0, 0, 0.56), rot=(math.pi / 2, 0, 0), verts=20)
    box(e, M('white'), (0.1, 0.036, 0.1), (0, 0, 0.56), rot=(0, math.pi / 4, 0))
    return e


def bench():
    """A street bench: slatted wooden seat and back on dark cast-steel legs, an armrest in the middle."""
    e = asset('bench')
    leg = M('dark')
    for x in (-0.75, 0.75):
        box(e, leg, (0.06, 0.5, 0.42), (x, 0.0, 0.21), bevel=0.012)
        box(e, leg, (0.06, 0.08, 0.48), (x, 0.24, 0.62), rot=(-0.18, 0, 0), bevel=0.012)
    for i in range(4):
        box(e, M('wood'), (1.7, 0.1, 0.035), (0, -0.18 + i * 0.12, 0.44), bevel=0.01)
    for i in range(3):
        box(e, M('wood'), (1.7, 0.035, 0.08), (0, 0.27 + i * 0.03, 0.58 + i * 0.12), rot=(-0.18, 0, 0), bevel=0.01)
    box(e, leg, (0.05, 0.4, 0.04), (0, 0.0, 0.62), bevel=0.012)
    box(e, leg, (0.05, 0.04, 0.18), (0, -0.18, 0.53))
    return e


def nobori(variant):
    """A shop's banner flag on its pole: a tall cloth (tinted), a header band and blocks of bold abstract lettering
    (no real words), weighted by a water-filled base."""
    e = asset('nobori' + ('_b' if variant else ''))
    cloth = M('white', 'T_')
    cyl(e, M('midgrey'), 0.2, 0.12, (0, 0, 0.06), verts=16)                       # the water base
    cyl(e, M('steel'), 0.016, 2.6, (0, 0, 1.3), verts=8)
    tube(e, M('steel'), (0, 0, 2.55), (0.48, 0, 2.55), 0.01, verts=6)
    box(e, cloth, (0.46, 0.012, 1.85), (0.25, 0, 1.6))
    head = M((0.95, 0.95, 0.92) if not variant else (0.12, 0.12, 0.14))
    box(e, head, (0.46, 0.016, 0.16), (0.25, 0, 2.44))
    ink = M('black') if not variant else M((0.96, 0.94, 0.88))
    blocks = [(0.12, 2.15, 0.22, 0.2), (0.12, 1.88, 0.22, 0.18), (0.12, 1.6, 0.22, 0.22), (0.12, 1.32, 0.22, 0.2)] if not variant else \
        [(0.06, 2.12, 0.16, 0.18), (0.06, 1.86, 0.16, 0.2), (0.06, 1.58, 0.16, 0.18), (0.27, 2.1, 0.12, 0.16), (0.27, 1.9, 0.12, 0.12)]
    for (x, z, w, h) in blocks:  # glyph-like blocks: a frame and two strokes each
        box(e, ink, (w, 0.018, 0.03), (0.25 + x - 0.12, 0, z + h / 2))
        box(e, ink, (0.03, 0.018, h), (0.25 + x - 0.12 - w / 2 + 0.04, 0, z))
        box(e, ink, (w * 0.8, 0.018, 0.03), (0.25 + x - 0.12, 0, z))
        box(e, ink, (0.03, 0.018, h * 0.8), (0.25 + x - 0.12 + w / 4, 0, z - 0.02))
    box(e, M('red') if not variant else M('yellow'), (0.46, 0.016, 0.09), (0.25, 0, 0.72))
    return e


def garbage_net():
    """A neighbourhood rubbish point on collection morning: bags piled against the wall under a blue net (tinted)
    weighted with a few stones, and a small notice board on a stake."""
    e = asset('garbage_net')
    bag = [(0.92, 0.92, 0.9), (0.85, 0.86, 0.8), (0.95, 0.94, 0.88), (0.6, 0.7, 0.85)]
    for i, (x, y, r, z) in enumerate([(-0.5, 0.05, 0.28, 0.24), (-0.1, 0.1, 0.32, 0.27), (0.32, 0.04, 0.27, 0.23), (0.62, 0.12, 0.22, 0.19),
                                      (-0.3, 0.0, 0.25, 0.5), (0.14, 0.02, 0.26, 0.52), (0.45, 0.06, 0.2, 0.44)]):
        ball(e, M(bag[i % 4]), r, (x, y, z), scale=(1.0, 0.9, 0.95), sub=1)
        ball(e, M(bag[i % 4]), r * 0.22, (x + 0.04, y, z + r * 0.95), scale=(1, 1, 1.4), sub=1)  # the tied neck
    # the net: a low skirt over the bottom of the pile, weighted at its edge, and a coarse mesh of cords over the top
    net = M('white', 'T_')
    ball(e, net, 0.6, (0.05, 0.02, 0.04), scale=(1.55, 0.62, 0.42), sub=2)
    for k in range(7):
        x = -0.7 + k * 0.23
        tube(e, net, (x, -0.33, 0.12), (x + 0.05, 0.05, 0.78), 0.012, verts=4)
    for z in (0.42, 0.62):
        tube(e, net, (-0.8, -0.24 + (z - 0.42) * 0.6, z), (0.85, -0.2 + (z - 0.42) * 0.6, z), 0.012, verts=4)
    for x in (-0.75, 0.3, 0.85):
        ball(e, M('stone'), 0.07, (x, -0.28, 0.06), sub=1)
    tube(e, M('wood'), (-0.95, 0.25, 0.0), (-0.95, 0.25, 1.0), 0.02, verts=6)
    box(e, M('white'), (0.36, 0.02, 0.26), (-0.95, 0.24, 0.92), bevel=0.01)
    for i in range(4):
        box(e, M('dark'), (0.26, 0.024, 0.014), (-0.95, 0.235, 1.0 - i * 0.05))
    box(e, M('red'), (0.3, 0.024, 0.03), (-0.95, 0.235, 0.83))
    return e


def plant_tall():
    """A tall potted plant at a shop door: a big glazed pot, a slim trunk and layered leaf clusters (tinted)."""
    e = asset('plant_tall')
    cyl(e, M((0.2, 0.24, 0.3)), 0.26, 0.5, (0, 0, 0.25), r2=0.2, verts=16)
    cyl(e, M((0.28, 0.32, 0.38)), 0.27, 0.05, (0, 0, 0.5), verts=16)
    cyl(e, M('soil'), 0.24, 0.02, (0, 0, 0.51), verts=14)
    tube(e, M('bark'), (0, 0, 0.5), (0.03, 0.02, 1.4), 0.025, verts=6)
    tube(e, M('bark'), (0.02, 0.01, 1.0), (-0.12, -0.05, 1.35), 0.015, verts=6)
    leaf = M('white', 'T_')
    for (x, y, z, r) in [(0.03, 0.02, 1.55, 0.26), (-0.14, -0.06, 1.38, 0.2), (0.18, 0.08, 1.3, 0.18), (0.0, -0.1, 1.2, 0.17), (0.05, 0.12, 1.72, 0.16)]:
        ball(e, leaf, r, (x, y, z), scale=(1.1, 1.0, 0.85), sub=1)
    marker(e, 'crown', (0, 0, 1.4))
    return e


def styro_garden():
    """A pavement garden in white polystyrene boxes: herbs, a tomato frame and a watering can."""
    e = asset('styro_garden')
    leaf = M('white', 'T_')
    for i, (x, y, w) in enumerate([(-0.45, 0, 0.5), (0.1, 0.02, 0.56), (0.6, -0.02, 0.4)]):
        box(e, M('offwhite'), (w, 0.36, 0.26), (x, y, 0.13), bevel=0.01)
        box(e, M('soil'), (w - 0.04, 0.32, 0.02), (x, y, 0.26))
        for k in range(3):
            ball(e, leaf, 0.1 + 0.02 * ((i + k) % 2), (x - w / 3 + k * w / 3, y, 0.34 + 0.03 * (k % 2)), sub=1)
    for x in (0.0, 0.2):
        tube(e, M('greenpaint'), (x, 0.1, 0.26), (x, 0.1, 0.95), 0.008, verts=4)
    tube(e, M('greenpaint'), (0.0, 0.1, 0.8), (0.2, 0.1, 0.8), 0.008, verts=4)
    for (x, z) in [(0.06, 0.62), (0.15, 0.72), (0.1, 0.5)]:
        ball(e, leaf, 0.08, (x, 0.08, z), sub=1)
        ball(e, M('red'), 0.03, (x + 0.03, 0.03, z - 0.04), sub=1)
    can = M((0.3, 0.62, 0.8))
    cyl(e, can, 0.09, 0.2, (0.95, -0.05, 0.1), verts=12)
    tube(e, can, (0.95, -0.05, 0.14), (0.95, -0.28, 0.28), 0.015, verts=6)
    marker(e, 'crown', (0, 0, 0.35))
    return e


def delineator():
    """A flexible kerb post: an orange body with white reflective bands, on a black base."""
    e = asset('delineator')
    cyl(e, M('black'), 0.13, 0.05, (0, 0, 0.025), verts=14)
    cyl(e, M('orange'), 0.04, 0.8, (0, 0, 0.45), verts=12)
    for z in (0.62, 0.74):
        cyl(e, M('white'), 0.042, 0.05, (0, 0, z), verts=12)
    ball(e, M('orange'), 0.042, (0, 0, 0.85), scale=(1, 1, 0.6), sub=1)
    return e


def fire_buckets():
    """The red fire buckets on a little stand outside a house or shop, and a sign on the wall above them (blank)."""
    e = asset('fire_buckets')
    red = M((0.84, 0.12, 0.1))
    box(e, M('dark'), (0.5, 0.3, 0.03), (0, 0, 0.4))
    for x in (-0.22, 0.22):
        tube(e, M('dark'), (x, -0.1, 0.0), (x, -0.1, 0.4), 0.012, verts=4)
        tube(e, M('dark'), (x, 0.1, 0.0), (x, 0.1, 0.4), 0.012, verts=4)
    for (x, z) in [(-0.11, 0.53), (0.11, 0.53), (0.0, 0.68)]:
        cyl(e, red, 0.11, 0.24, (x, 0, z), r2=0.085, verts=14)
        box(e, M('white'), (0.1, 0.01, 0.06), (x, -0.105, z + 0.02))
    box(e, red, (0.36, 0.02, 0.22), (0, 0.17, 1.2), bevel=0.01)
    box(e, M('white'), (0.28, 0.024, 0.04), (0, 0.165, 1.24))
    box(e, M('white'), (0.2, 0.024, 0.04), (0, 0.165, 1.16))
    return e


def ashtray():
    """A smoking stand: a steel cylinder with a ringed top, and a small standing sign on a post beside it (blank)."""
    e = asset('ashtray')
    cyl(e, M('steel'), 0.16, 0.75, (0, 0, 0.375), verts=16)
    cyl(e, M('dark'), 0.17, 0.05, (0, 0, 0.76), verts=16)
    cyl(e, M('black'), 0.12, 0.02, (0, 0, 0.79), verts=16)
    cyl(e, M('dark'), 0.17, 0.04, (0, 0, 0.02), verts=16)
    cyl(e, M('steel'), 0.02, 1.2, (0.4, 0, 0.6), verts=8)
    box(e, M((0.95, 0.95, 0.92)), (0.32, 0.02, 0.24), (0.4, -0.02, 1.12), bevel=0.01)
    box(e, M((0.2, 0.5, 0.75)), (0.32, 0.024, 0.06), (0.4, -0.022, 1.21))
    cyl(e, M('dark'), 0.06, 0.014, (0.4, -0.032, 1.08), rot=(math.pi / 2, 0, 0), verts=14)
    return e


def build_all():
    builders = [vending, bicycle, scooter, cone, barrier, aboard, planter, hydrant, trash, lamp, pole,
                lambda: signal('R'), lambda: signal('L'), tree, conifer, shrub, watertower, tank,
                lambda: fescape(False), lambda: fescape(True), balcony, balconette, ac_wall, window_box, bollard,
                balc_jp, laundry, pipe, meters,
                lambda: awning(False), lambda: awning(True), noren, stools, menu_case, sign_stand, lantern, plants, crates,
                util_box, bins, bike_rack, signpost, planter_long, ac_ground, valance,
                sf_frame, sf_shutter, sf_lattice, sf_canopy,
                win_hood, win_grille, corridor, stair_jp, of_ledge, of_fin, roof_ac,
                vending_b, bicycle_b, post_box, guardrail, bench, lambda: nobori(False), lambda: nobori(True), garbage_net,
                plant_tall, styro_garden, delineator, fire_buckets, ashtray]
    x = 0.0
    for b in builders:
        e = b()
        place(e, x)
        x += 4.0


def export():
    path = os.path.join(OUT, 'street.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')


reset()
build_all()
export()
preview(PREVIEW)
print('DONE')
