"""THE SHOPS BEHIND THE GLASS: twelve shop interiors, modelled here from plain shapes with made-up names and
labels, lit and rendered into one atlas that the street shader looks into (src/render/osm/shading/rooms.js).

  blender -b --factory-startup --python-exit-code 1 --python blender/build_rooms.py -- [--only 0,3] [--size 1024]
          [--spp 96] [--work <scratch folder>] [--out public/textures/rooms] [--depth]

Each room is ROOM metres (6 wide, 5 deep, 3.35 high), seen by a pinhole EYE metres out in front of the glass, whose
picture is exactly the pane. Two pictures come out of it: how it looks lit by its own lamps (rooms.webp), and how deep
each point of it lies, with a mask of what glows (rooms-data.webp). With the depth the shader can look round a counter
from wherever you stand, so the furniture has true parallax out of one picture.

The painted look is made afterwards from the render: light in a few soft steps, richer colour, and a violet ink line
wherever one thing stops and another begins. A room already rendered stays in the work folder (npz), so --only redoes
one and the atlas is put together again from the rest; --depth keeps their light and takes only the depth anew. MIT, like the kits; no outside models, pictures or fonts beyond
the ones Blender ships."""
import math
import os
import random
import sys

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def opt(k, d):
    return A[A.index(k) + 1] if k in A else d


W, D, H, EYE, EYEZ = 6.0, 5.0, 3.35, 7.0, 1.6
SIZE = int(opt('--size', 1024))           # a room's width in the atlas (its height: 9/16 of it)
SPP = int(opt('--spp', 96))
WORK = opt('--work', os.path.join(ROOT, 'node_modules', '.cache', 'rooms'))
OUT = opt('--out', os.path.join(ROOT, 'public', 'textures', 'rooms'))
R = random.Random(7)

# ---------------------------------------------------------------- shapes
_m = {}


def lin(v):
    return ((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return c


def mat(c, glow=0.0, rough=0.55, metal=0.0, tex=None):
    """c: display colour. glow: how strongly it shines. tex: 'wood', 'tile', 'check' ... a painted pattern on it"""
    c = rgb(c)
    k = (c, glow, rough, metal, tex)
    if k in _m:
        return _m[k]
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N.get('Principled BSDF')
    col = tuple(lin(v) for v in c) + (1,)
    b.inputs['Base Color'].default_value = col
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = col
        b.inputs['Emission Strength'].default_value = glow
    if tex:
        kind, c2, sx, sy, sz = tex
        co = N.new('ShaderNodeNewGeometry')
        mp = N.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (sx, sy, sz)
        L.new(co.outputs['Position'], mp.inputs['Vector'])
        if kind == 'check':
            t = N.new('ShaderNodeTexChecker')
            t.inputs['Scale'].default_value = 1
            f = t.outputs['Fac']
        elif kind == 'wood':
            t = N.new('ShaderNodeTexNoise')
            t.inputs['Scale'].default_value = 1
            t.inputs['Detail'].default_value = 3
            f = t.outputs[0]
        else:  # joints: a line at every whole number
            t = N.new('ShaderNodeTexBrick')
            t.offset = 0.0 if kind == 'tile' else 0.5
            t.inputs['Scale'].default_value = 1
            t.inputs['Mortar Size'].default_value = 0.03
            t.inputs['Brick Width'].default_value = 1
            t.inputs['Row Height'].default_value = 1
            f = t.outputs['Fac']
        L.new(mp.outputs[0], t.inputs['Vector'])
        x = N.new('ShaderNodeMix')
        x.data_type = 'RGBA'
        x.inputs[6].default_value = col
        x.inputs[7].default_value = tuple(lin(v) for v in rgb(c2)) + (1,)
        L.new(f, x.inputs[0])
        L.new(x.outputs[2], b.inputs['Base Color'])
    _m[k] = m
    return m


def obj(vs, fs, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    me = bpy.data.meshes.new('o')
    me.from_pydata(vs, [], fs)
    if smooth:
        me.polygons.foreach_set('use_smooth', [len(f) == 4 for f in fs])
    o = bpy.data.objects.new('o', me)
    o.location, o.rotation_euler = loc, rot
    me.materials.append(m if isinstance(m, bpy.types.Material) else mat(m))
    o.pass_index = 1 if any(n.type == 'BSDF_PRINCIPLED' and n.inputs['Emission Strength'].default_value > 0 for n in me.materials[0].node_tree.nodes) else 0
    bpy.context.scene.collection.objects.link(o)
    return o


def box(m, x, y, z, w, d, h, rz=0.0, rx=0.0, ry=0.0):
    """x, y: its middle; z: its foot"""
    w, d = w / 2, d / 2
    v = [(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w, -d, h), (w, -d, h), (w, d, h), (-w, d, h)]
    return obj(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, (x, y, z), (rx, ry, rz))


def lathe(m, x, y, z, prof, n=14, rot=(0, 0, 0), sy=1.0):
    """prof: [(radius, height), ...] from the foot up"""
    v, f = [], []
    for r, h in prof:
        for i in range(n):
            a = i / n * math.tau
            v.append((r * math.cos(a), r * math.sin(a) * sy, h))
    for j in range(len(prof) - 1):
        for i in range(n):
            k = (i + 1) % n
            f.append((j * n + i, j * n + k, j * n + n + k, j * n + n + i))
    f.append(tuple(range(n - 1, -1, -1)))
    f.append(tuple((len(prof) - 1) * n + i for i in range(n)))
    return obj(v, f, m, (x, y, z), rot, True)


def cyl(m, x, y, z, r, h, n=14, r2=None, rot=(0, 0, 0)):
    return lathe(m, x, y, z, [(r, 0), (r if r2 is None else r2, h)], n, rot)


def ball(m, x, y, z, r, sx=1, sy=1, sz=1, n=12):
    p = [(r * math.sin(a), -r * math.cos(a)) for a in [math.pi * i / 8 for i in range(9)]]
    p[0], p[-1] = (0.001, -r), (0.001, r)
    o = lathe(m, x, y, z, p, n)
    o.scale = (sx, sy, sz)
    return o


def rod(m, a, b, r, n=8):
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    o = cyl(m, *a, r, (b - a).length, n)
    o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return o


def cord(x, y, z, r):
    """what a lamp hangs from. In the picture but not in its depth (render): one texel wide and metres before the wall, it
    came apart into a ladder of dashes as soon as you looked at it from the side"""
    rod(INKY, (x, y, z), (x, y, H), r)['cord'] = 1


def ring(m, x, y, z, r, t, rot=(0, 0, 0), n=28, a0=0.0, a1=math.tau):
    v, f, k = [], [], 6
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        for j in range(k):
            b = j / k * math.tau
            q = r + t * math.cos(b)
            v.append((q * math.cos(a), q * math.sin(a), t * math.sin(b)))
    for i in range(n):
        for j in range(k):
            f.append((i * k + j, (i + 1) * k + j, (i + 1) * k + (j + 1) % k, i * k + (j + 1) % k))
    return obj(v, f, m, (x, y, z), rot, True)


def slab(m, pts, x, y, z, t=0.02, face=0.0, s=1.0, tip=0.0):
    """a flat shape: pts in (across, up), t thick, turned to face (0: the street, 1: +x side ...)"""
    n = len(pts)
    v = [(p[0] * s, -t / 2, p[1] * s) for p in pts] + [(p[0] * s, t / 2, p[1] * s) for p in pts]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    return obj(v, f, m, (x, y, z), (0, tip, face))


FD = os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts')
_font = {}


def text(s, x, y, z, size, m, face=0.0, bold=0.012, tip=0.0, up=False, wide=None):
    """lettering standing on a wall, centred on (x, z). up: written downwards, as on a Japanese banner"""
    cjk = any(ord(c) > 0x2E80 for c in s)
    f = 'Noto Sans CJK Regular.woff2' if cjk else 'Inter.woff2'
    if f not in _font:
        _font[f] = bpy.data.fonts.load(os.path.join(FD, f))
    if cjk:  # (its glyphs come out at under half the height the size says)
        size, bold = size * 2.1, bold * 0.4
    c = bpy.data.curves.new('t', 'FONT')
    c.font, c.size, c.align_x, c.align_y = _font[f], size, 'CENTER', 'CENTER'
    c.body = '\n'.join(s) if up else s
    c.space_line = 0.86 if up else 1
    c.extrude, c.offset = 0.004, bold * size
    c.materials.append(m if isinstance(m, bpy.types.Material) else mat(m))
    o = bpy.data.objects.new('t', c)
    o.location, o.rotation_euler = (x, y, z), (math.pi / 2, tip, face)
    o.pass_index = 1 if any(n.type == 'BSDF_PRINCIPLED' and n.inputs['Emission Strength'].default_value > 0 for n in c.materials[0].node_tree.nodes) else 0
    bpy.context.scene.collection.objects.link(o)
    if wide:
        bpy.context.view_layer.update()
        if o.dimensions.x > wide:
            o.scale = (wide / o.dimensions.x,) * 3
    return o


def light(x, y, z, w, d, power, c=(1, 1, 1), rot=(0, 0, 0)):
    l = bpy.data.lights.new('l', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, d, power, tuple(lin(v) for v in rgb(c))
    o = bpy.data.objects.new('l', l)
    o.location, o.rotation_euler = (x, y, z), rot
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)


def spot(x, y, z, power, c=(1, 1, 1), r=0.08):
    l = bpy.data.lights.new('l', 'POINT')
    l.energy, l.color, l.shadow_soft_size = power, tuple(lin(v) for v in rgb(c)), r
    o = bpy.data.objects.new('l', l)
    o.location = (x, y, z)
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)


# ---------------------------------------------------------------- goods
def shell(floor, wall, ceil, side=None, skirt=None):
    box(floor, 0, D / 2, -0.1, W + 0.4, D + 0.4, 0.1)
    box(ceil, 0, D / 2, H, W + 0.4, D + 0.4, 0.1)
    box(wall, 0, D + 0.05, 0, W, 0.1, H)
    for s in (-1, 1):
        box(side or wall, s * (W / 2 + 0.05), D / 2, 0, 0.1, D + 0.2, H)
        if skirt:
            box(skirt, s * (W / 2 - 0.01), D / 2, 0, 0.03, D, 0.14)
    if skirt:
        box(skirt, 0, D - 0.01, 0, W, 0.03, 0.14)


def bottle(c, x, y, z, h=0.3, r=0.04, label=None, cap=None, glow=0):
    lathe(mat(c, glow, 0.15), x, y, z, [(r, 0), (r, h * 0.6), (r * 0.4, h * 0.78), (r * 0.4, h * 0.95)], 10)
    if label:
        lathe(label, x, y, z + h * 0.15, [(r * 1.06, 0), (r * 1.06, h * 0.3)], 10)
    cyl(cap or '#d8c88a', x, y, z + h * 0.93, r * 0.48, h * 0.08, 8)


def goods(kind, x0, x1, y, z, h, pal, side=0, gap=0.0):
    """a shelf's row of one kind of thing from x0 to x1 (or along y, on a side wall: side -1 left, 1 right)"""
    def at(u, back=0.0):
        return (u, y + back) if not side else (side * (W / 2 - y - back), u)
    rz = 0 if not side else -side * math.pi / 2
    u, c, left = x0, None, 0
    while u < x1 - 0.04:
        if left <= 0:
            c, left = R.choice(pal), R.randint(2, 5)  # (a few of the same side by side, as a shop faces them up)
        left -= 1
        w = {'box': 0.13, 'can': 0.075, 'bottle': 0.09, 'book': 0.035, 'bag': 0.2, 'jar': 0.13, 'fold': 0.3, 'shoe': 0.24, 'sleeve': 0.33, 'plush': 0.26, 'tall': 0.1, 'tub': 0.1, 'small': 0.085}[kind]
        if kind == 'book':
            w = R.uniform(0.025, 0.06)
        px, py = at(u + w / 2)
        q = min(h, {'can': 0.13, 'bottle': 0.27, 'jar': 0.2, 'fold': 0.2, 'shoe': 0.14, 'plush': 0.3, 'tub': 0.11, 'small': 0.12}.get(kind, h * R.uniform(0.78, 0.92)))
        if kind in ('box', 'tall', 'small'):
            box(c, px, py, z, w * 0.92, 0.12, q, rz)
            dx, dy = (0, -0.063) if not side else (-side * 0.063, 0)
            box(R.choice(['#f6f1e4', '#23202c', '#f3c53a', '#f6f1e4']), px + dx, py + dy, z + q * 0.52, w * 0.66, 0.006, q * 0.26, rz)
            box('#f6f1e4', px + dx, py + dy, z + q * 0.2, w * 0.5, 0.006, q * 0.07, rz)
        elif kind == 'can':
            cyl(c, px, py, z, 0.034, q, 10)
            cyl('#e8e8ea', px, py, z + q * 0.42, 0.0352, q * 0.2, 10)
        elif kind == 'tub':
            cyl(c, px, py, z, 0.038, q, 10, 0.045)
            cyl('#f6f1e4', px, py, z + q, 0.047, 0.012, 10)
        elif kind == 'bottle':
            bottle(c, px, py, z, q, 0.036, R.choice(['#f6f1e4', '#f3c53a', '#d9452e']), R.choice(['#f6f1e4', '#d9452e', '#2a4fa8']))
        elif kind == 'jar':
            cyl(c, px, py, z, 0.055, q * 0.8, 12)
            cyl('#efe6d0', px, py, z + q * 0.8, 0.05, q * 0.14, 12)
            cyl('#f6f1e4', px, py, z + q * 0.2, 0.0565, q * 0.32, 12)
        elif kind == 'book':
            box(c, px, py, z, w * 0.94, 0.16, h * R.uniform(0.66, 0.92), rz)
        elif kind == 'bag':
            v = [(-w * .46, 0), (w * .46, 0), (w * .5, q * .1), (w * .43, q * .5), (w * .48, q * .92), (w * .46, q), (-w * .46, q), (-w * .48, q * .92), (-w * .43, q * .5), (-w * .5, q * .1)]
            slab(c, v, px, py, z, 0.07, rz)
            dx, dy = (0, -0.04) if not side else (-side * 0.04, 0)
            ball(R.choice(['#f6f1e4', '#f3c53a', '#23202c']), px + dx, py + dy, z + q * 0.5, w * 0.27, *((1, 0.1, 1) if not side else (0.1, 1, 1)))
        elif kind == 'fold':
            for i in range(R.randint(3, 6)):
                box(c if R.random() < 0.6 else R.choice(pal), px, py, z + i * 0.045, w * 0.86, 0.26, 0.04, rz)
        elif kind == 'shoe':
            for s in (-0.055, 0.055):
                X, Y = (px + s, py) if not side else (px, py + s)
                box('#f6f1e4', X, Y, z, 0.085, 0.24, 0.03, rz)
                box(c, X, Y, z + 0.03, 0.08, 0.22, 0.05, rz)
                ox, oy = (0, 0.06) if not side else (side * 0.06, 0)
                box(c, X + ox, Y + oy, z + 0.08, 0.075, 0.1, 0.05, rz)
        elif kind == 'sleeve':
            sleeve(px, py, z, 0.31, rz)
        elif kind == 'plush':
            plush(px, py, z, 0.13, c)
        u += w + gap


INKY, PAPER, FLAME = '#1c1a26', '#f4efe2', '#ff5a1f'
POP = ['#e8402c', '#f3b52a', '#2f6fd0', '#2fa06a', '#f07fa8', '#f4efe2', '#7a4fc0', '#ff7a2a', '#36b8c9']


def sleeve(x, y, z, s, rz=0.0, lean=0.0):
    """a record in its sleeve: a bold cover of two or three shapes"""
    a, b, c = R.sample(POP + [INKY], 3)
    box(a, x, y, z, s, 0.012, s, rz)
    n = (math.sin(rz), -math.cos(rz))
    t = (math.cos(rz), math.sin(rz))
    k = R.randint(0, 4)

    def on(u, v, off=0.009):
        return x + t[0] * u + n[0] * off, y + t[1] * u + n[1] * off, z + v
    fl = (1, 0.04, 1) if abs(t[0]) > 0.5 else (0.04, 1, 1)
    if k == 0:
        ball(b, *on(0, s * 0.52), s * 0.32, *fl, n=20)
        ball(c, *on(0, s * 0.52, 0.02), s * 0.13, *fl, n=16)
    elif k == 1:
        slab(b, [(-s / 2, 0), (s / 2, 0), (s / 2, s * 0.75), (-s / 2, s * 0.25)], *on(0, 0), 0.006, rz)
        ball(c, *on(-s * 0.18, s * 0.72, 0.014), s * 0.12, *fl, n=16)
    elif k == 2:
        for i in range(4):
            slab(b if i % 2 else c, [(-s / 2, 0), (s / 2, s * 0.12), (s / 2, s * 0.22), (-s / 2, s * 0.1)], *on(0, s * 0.1 + i * s * 0.17), 0.006, rz)
    elif k == 3:
        slab(b, [(-s * 0.36, s * 0.12), (s * 0.36, s * 0.12), (0, s * 0.85)], *on(0, 0), 0.006, rz)
        box(c, *on(0, s * 0.86, 0.01), s * 0.6, 0.004, s * 0.07, rz)
    else:
        box(b, *on(0, s * 0.12), s * 0.76, 0.004, s * 0.5, rz)
        box(c, *on(-s * 0.1, s * 0.72), s * 0.5, 0.004, s * 0.12, rz)


def plush(x, y, z, r, c, ear=None):
    ear = ear or R.choice(['cat', 'bear', 'bun'])
    ball(c, x, y, z + r * 0.75, r * 0.85)
    ball(c, x, y - r * 0.2, z + r * 1.9, r * 0.8)
    for s in (-1, 1):
        if ear == 'bun':
            ball(c, x + s * r * 0.32, y, z + r * 3.0, r * 0.22, 1, 1, 2.6)
        elif ear == 'bear':
            ball(c, x + s * r * 0.6, y, z + r * 2.5, r * 0.28)
        else:
            cyl(c, x + s * r * 0.5, y, z + r * 2.35, r * 0.3, r * 0.6, 8, 0.004)
        ball(INKY, x + s * r * 0.3, y - r * 0.93, z + r * 2.0, r * 0.1)
        ball(c, x + s * r * 0.8, y - r * 0.5, z + r * 0.9, r * 0.32)
        ball(c, x + s * r * 0.5, y - r * 0.75, z + r * 0.25, r * 0.36)
    ball(PAPER, x, y - r * 0.9, z + r * 1.65, r * 0.24)


def rack(board, x0, x1, y, zs, dep=0.32, side=0, post=True, back=None):
    """shelf boards along the back wall (y from its face) or a side wall"""
    mid, L = (x0 + x1) / 2, x1 - x0
    for z in zs:
        if side:
            box(board, side * (W / 2 - dep / 2), mid, z - 0.03, dep, L, 0.03)
        else:
            box(board, mid, y, z - 0.03, L, dep, 0.03)
    if post:
        for e in (x0, x1):
            if side:
                box(board, side * (W / 2 - dep / 2), e, 0, dep, 0.035, zs[-1] + 0.4)
            else:
                box(board, e, y, 0, 0.035, dep, zs[-1] + 0.4)
    if back:
        if side:
            box(back, side * (W / 2 - 0.012), mid, 0, 0.02, L, zs[-1] + 0.4)
        else:
            box(back, mid, y + dep / 2 - 0.01, 0, L, 0.02, zs[-1] + 0.4)


def stool(x, y, seat, leg='#b9bcc2', h=0.72):
    cyl(leg, x, y, 0, 0.17, 0.03, 16)
    cyl(leg, x, y, 0, 0.03, h, 8)
    ring(leg, x, y, h * 0.38, 0.13, 0.012)
    cyl(seat, x, y, h, 0.18, 0.08, 18)


def lantern(x, y, z, r, c, s=None, glow=1.6):
    """a paper lantern: ribs, black caps and a word"""
    p = [(r * 0.55, 0), (r * 0.9, r * 0.35), (r, r * 0.9), (r, r * 1.5), (r * 0.9, r * 2.05), (r * 0.55, r * 2.4)]
    lathe(mat(c, glow), x, y, z, p, 18)
    for i in range(5):
        ring(mat(tuple(v * 0.75 for v in rgb(c)), glow * 0.6), x, y, z + r * (0.35 + i * 0.42), r * (0.93 if i in (0, 4) else 1.0), 0.006)
    cyl(INKY, x, y, z - 0.03, r * 0.56, 0.05, 14)
    cyl(INKY, x, y, z + r * 2.38, r * 0.56, 0.05, 14)
    cord(x, y, z + r * 2.4, 0.008)
    if s:
        text(s, x, y - r * 1.02, z + r * 1.2, r * 0.42 if len(s) > 1 else r * 0.8, INKY, up=len(s) > 1, bold=0.03)


def pend(x, y, z, r, c, inside='#ffe0a0', glow=6, k=0):
    if k == 0:
        lathe(c, x, y, z, [(r, 0), (r * 0.85, r * 0.45), (r * 0.25, r * 0.8), (r * 0.12, r * 1.1)], 18)
        ball(mat(inside, glow), x, y, z + 0.02, r * 0.5)
    else:
        ball(mat(inside, glow), x, y, z + r, r)
        cyl(c, x, y, z + r * 1.8, r * 0.4, r * 0.4, 12)
    cord(x, y, z + r, 0.007)


def tee(x, y, z, c, face=0.0, s=1.0, long=False, art=True):
    """a shirt or jacket on its hanger, z: where it hangs from"""
    L = 1.0 if long else 0.7
    v = [(-.07, 0), (.07, 0), (.24, -.07), (.4, -.3), (.29, -.37), (.23, -.26), (.24, -L), (-.24, -L), (-.23, -.26), (-.29, -.37), (-.4, -.3), (-.24, -.07)]
    slab(c, v, x, y, z - 0.06, 0.07, face, s)
    nx, ny = math.sin(face), -math.cos(face)
    ring('#c9ccd2', x, y, z, 0.03, 0.005, (math.pi / 2, 0, face), 12)
    if art and R.random() < 0.75:
        c2 = R.choice([k for k in POP + [INKY] if k != c])
        k = R.random()
        fl = (1, 0.06, 1) if abs(nx) < 0.5 else (0.06, 1, 1)
        if k < 0.4:
            ball(c2, x + nx * 0.036, y + ny * 0.036, z - 0.34 * s, 0.11 * s, *fl, n=16)
        elif k < 0.7:
            box(c2, x + nx * 0.036, y + ny * 0.036, z - 0.42 * s, 0.46 * s, 0.01, 0.1 * s, face)
        else:
            slab(c2, [(-.12, -.1), (.12, -.02), (.12, .08), (-.12, 0)], x + nx * 0.037, y + ny * 0.037, z - 0.33 * s, 0.008, face, s)


def dummy(x, y, c, c2, z0=0.0, hat=None, coat=False):
    """a shop dummy: a stand, a turned torso dressed in a top and a skirt or trousers. No face, no head"""
    cyl('#c9b48a', x, y, z0, 0.2, 0.03, 18)
    cyl('#c9b48a', x, y, z0, 0.018, 0.8, 8)
    lathe(c2, x, y, z0 + 0.45, [(0.27, 0), (0.24, 0.2), (0.16, 0.5)], 16, sy=0.7)
    lathe(c, x, y, z0 + (0.72 if coat else 0.92), [(0.24 if coat else 0.17, 0), (0.15, 0.3), (0.2, 0.52), (0.19, 0.64), (0.07, 0.72)] if coat else [(0.17, 0), (0.15, 0.08), (0.2, 0.32), (0.19, 0.44), (0.07, 0.52)], 16, sy=0.62)
    cyl('#efe0c0', x, y, z0 + 1.42, 0.06, 0.1, 12)
    ball('#c9b48a', x, y, z0 + 1.54, 0.045)
    for s in (-1, 1):
        rod(c, (x + s * 0.17, y, z0 + 1.34), (x + s * 0.27, y - 0.03, z0 + 0.86), 0.055, 10)
    if hat:
        cyl(hat, x, y, z0 + 1.6, 0.17, 0.02, 18)
        cyl(hat, x, y, z0 + 1.6, 0.11, 0.12, 18, 0.09)


def pot(x, y, z, s=1.0, c='#d8683a', k=0):
    cyl(c, x, y, z, 0.11 * s, 0.2 * s, 14, 0.15 * s)
    g = ['#2f7a48', '#3f9a56', '#24603e', '#6fb04a']
    if k == 0:
        for i in range(16):
            a, t = i * 2.4, 0.25 + (i % 5) * 0.16
            l = 0.32 * s
            v = [(0, 0), (0.07 * s, l * 0.5), (0, l), (-0.07 * s, l * 0.5)]
            o = slab(g[i % 4], v, x + math.cos(a) * 0.05 * s, y + math.sin(a) * 0.05 * s, z + 0.2 * s + (i // 5) * 0.11 * s, 0.008)
            o.rotation_euler = (0.25 * math.sin(a), t * (1 if math.cos(a) > 0 else -1), 0)
    else:
        for i in range(9):
            a = i * 2.4
            ball(g[i % 4], x + math.cos(a) * 0.12 * s, y + math.sin(a) * 0.12 * s, z + (0.32 + 0.07 * (i % 4)) * s, 0.11 * s)


def neon(pts, x, y, z, c, s=1.0, r=0.016, face=0.0, close=False, glow=9):
    m = mat(c, glow)
    ca, sa = math.cos(face), math.sin(face)
    q = [(x + p[0] * s * ca, y + p[0] * s * sa, z + p[1] * s) for p in pts]
    for a, b in zip(q, q[1:] + (q[:1] if close else [])):
        rod(m, a, b, r, 6)


def tube(x0, y0, x1, y1, z, c='#ffffff', glow=5, w=0.12):
    box(mat(c, glow), (x0 + x1) / 2, (y0 + y1) / 2, z, abs(x1 - x0) + w, abs(y1 - y0) + w, 0.03)


def posters(side, ys, z=1.5, w=0.5, h=0.7, frame=INKY):
    """framed prints along a side wall: two or three plain shapes each"""
    for y in ys:
        q = R.uniform(-0.12, 0.12)
        a, b, c = R.sample(POP, 3)
        X = lambda d: side * (W / 2 - d)
        box(frame, X(0.015), y, z + q, 0.03, w + 0.06, h + 0.06)
        box(a, X(0.034), y, z + q + 0.03, 0.01, w, h)
        ball(b, X(0.042), y + R.uniform(-.08, .08), z + q + h * 0.62, w * 0.3, 0.03, 1, 1, n=20)
        slab(c, [(-w / 2, 0), (w / 2, 0), (w / 2, h * 0.42), (-w / 2, h * 0.2)], X(0.046), y, z + q + 0.03, 0.006, -side * math.pi / 2)


def wood(c, c2, along='x'):
    return mat(c, 0, 0.5, 0, ('wood', c2, *((1.5, 14, 14) if along == 'x' else (14, 14, 1.5) if along == 'z' else (14, 1.5, 14))))


# ---------------------------------------------------------------- THE TWELVE SHOPS
def ramen():
    red, dk = '#d8361f', wood('#6d3d22', '#4f2a18')
    shell(mat('#8f3626', tex=('tile', '#6d2419', 3.3, 3.3, 3.3)), wood('#d99a55', '#c07f3e', 'z'), '#6b4028', wood('#c98745', '#ad6d32', 'z'), '#4a2616')
    # the counter you sit at, its red stools with their backs to the street, and the kitchen behind it
    box(dk, 0.2, 1.75, 0, 5.2, 0.1, 1.02)
    box(wood('#e8b46c', '#d29a50'), 0.2, 1.68, 1.02, 5.4, 0.55, 0.06)
    box(red, 0.2, 1.69, 0.1, 5.2, 0.02, 0.07)
    for i in range(6):
        stool(-2.15 + i * 0.94, 1.05, red)
    for i in range(5):
        x = -1.9 + i * 0.98
        c = R.choice([red, '#23202c', PAPER, '#2a4fa8'])
        lathe(c, x, 1.62, 1.08, [(0.05, 0), (0.055, 0.025), (0.15, 0.12), (0.155, 0.13)], 18)
        cyl('#e9b04c', x, 1.62, 1.185, 0.14, 0.02, 18)
        ball('#f8f2dc', x - 0.04, 1.58, 1.21, 0.045, 1, 1, 0.5)
        ball('#f0a020', x - 0.04, 1.57, 1.225, 0.022, 1, 1, 0.6)
        box('#1f3a2c', x + 0.08, 1.66, 1.17, 0.08, 0.01, 0.13)
        ball('#e8708c', x + 0.03, 1.54, 1.21, 0.035, 1, 1, 0.4)
        cyl('#23202c', x + 0.36, 1.7, 1.08, 0.04, 0.13, 10)
        for j in range(4):
            rod('#e2b070', (x + 0.35 + j * 0.008, 1.7, 1.12), (x + 0.32 + j * 0.03, 1.7, 1.33), 0.005, 5)
        bottle('#3a1f16', x + 0.5, 1.72, 1.08, 0.18, 0.03, red, red)
    # the kitchen: ranges, stockpots, a hood, bowls stacked on a shelf
    box(mat('#c3c8cc', 0, 0.3, 0.6), 0, 4.45, 0, 5.6, 0.8, 0.92)
    for x, r, h in [(-2.1, 0.3, 0.55), (-1.35, 0.3, 0.55), (1.2, 0.26, 0.4), (1.9, 0.3, 0.6)]:
        cyl(mat('#d3d7da', 0, 0.3, 0.6), x, 4.4, 0.92, r, h, 22)
        cyl('#f1d9a0', x, 4.4, 0.92 + h, r * 0.92, 0.012, 22)
        ring('#8b9096', x, 4.4, 0.92 + h, r, 0.018)
    box(mat('#aab0b5', 0, 0.35, 0.6), 0, 4.5, 2.35, 5.7, 0.9, 0.3)
    box(mat('#ffcf7a', 3), 0, 4.2, 2.33, 5.0, 0.12, 0.02)
    box(dk, 0, 4.85, 1.92, 5.6, 0.28, 0.04)
    for i in range(17):
        c = R.choice([red, PAPER, '#23202c', '#2a4fa8'])
        for j in range(R.randint(2, 4)):
            lathe(c, -2.6 + i * 0.325, 4.8, 1.96 + j * 0.055, [(0.06, 0), (0.14, 0.09)], 14)
    # the short split curtain over the pass, one character to a panel
    rod(dk, (-2.9, 2.35, 2.72), (2.9, 2.35, 2.72), 0.03)
    for i, s in enumerate('らーめん炎火'):
        x = -2.35 + i * 0.94
        slab(red, [(-.45, 0), (.45, 0), (.45, .56), (-.45, .56)], x, 2.35, 2.16, 0.02)
        text(s, x, 2.32, 2.43, 0.42, PAPER, bold=0.03)
    # menu slips down both walls
    for s in (-1, 1):
        for i, t in enumerate(['しょうゆ', 'みそ味', 'しお味', '味玉', '餃子', '大盛り', '特製', '炒飯']):
            y = 0.5 + i * 0.33
            box([PAPER, '#f6cf52'][i % 2], s * 2.985, y, 1.35, 0.012, 0.2, 0.78)
            text(t, s * 2.97, y, 1.74, 0.085, [red, INKY][i % 2], -s * math.pi / 2, up=True, bold=0.03)
    for i in range(4):
        lantern(-2.35 + i * 1.57, 0.55, 2.42, 0.2, '#ff4a2a', '拉麺' if i % 2 else '炎')
    for x in (-1.6, 0, 1.6):
        pend(x, 1.7, 2.1, 0.13, INKY)
        spot(x, 1.6, 2.05, 22, '#ffc070')
    light(0, 3.4, 3.2, 5, 1.6, 170, '#ffd59a')
    light(0, 0.7, 3.25, 5, 0.8, 60, '#ffb070')


def izakaya():
    dk, md = wood('#4a2c1c', '#33201a'), wood('#8a5530', '#6b3f22')
    shell(wood('#7a4a2a', '#5c3620'), wood('#5a3622', '#43281a', 'z'), '#2f2020', wood('#6a4128', '#4f301e', 'z'), dk)
    # the raised tatami floor with low tables, a wall of sake barrels, bottles kept for regulars
    box(md, -0.9, 3.0, 0, 4.2, 3.0, 0.34)
    for i in range(3):
        box(mat('#b9b06a', tex=('wood', '#a59c58', 30, 2, 2)), -2.25 + i * 1.36, 3.0, 0.34, 1.3, 2.9, 0.03)
    for x, y in [(-2.05, 2.5), (-0.35, 2.5), (-1.2, 3.9)]:
        box(md, x, y, 0.66, 1.0, 0.66, 0.05)
        for a in (-0.42, 0.42):
            box(dk, x + a, y, 0.37, 0.06, 0.5, 0.29)
        for a in (-0.3, 0.32):
            box(R.choice(['#c8402c', '#2a3f78']), x + a, y - 0.55, 0.37, 0.42, 0.4, 0.07)
        bottle('#2f6a48', x - 0.25, y, 0.71, 0.34, 0.045, PAPER)
        for a in (0, 0.18):
            cyl('#f0b43a', x + a, y - 0.1, 0.71, 0.05, 0.14, 12)
            cyl('#fff6e0', x + a, y - 0.1, 0.85, 0.052, 0.035, 12)
        cyl(PAPER, x + 0.34, y + 0.1, 0.71, 0.11, 0.02, 16)
        for j in range(3):
            ball('#a8562a', x + 0.3 + j * 0.05, y + 0.1, 0.75, 0.03)
    for r, n in enumerate((4, 3, 2)):
        for i in range(n):
            x = -2.35 + i * 0.68 + r * 0.34
            z = 0.34 + r * 0.6
            cyl('#efe3c4', x, 4.62, z, 0.31, 0.56, 20)
            for q in (0.06, 0.48):
                ring('#c79a4c', x, 4.62, z + q, 0.315, 0.018)
            ball(['#d8361f', '#2a3f78', INKY][(i + r) % 3], x, 4.33, z + 0.29, 0.17, 1, 0.1, 1, n=20)
            text('寿鶴福酒松波月花鳥'[(i + r * 4) % 9], x, 4.305, z + 0.29, 0.22, PAPER, bold=0.03)
    # the bar on the right, its shelf of bottles, and wooden menu plaques
    box(md, 2.0, 2.6, 0, 0.6, 3.6, 1.05)
    box(wood('#b9773f', '#9c5f30', 'y'), 1.95, 2.6, 1.05, 0.8, 3.7, 0.06)
    for i in range(4):
        stool(1.3, 1.2 + i * 0.85, '#c8402c', '#33201a', 0.68)
    for z in (1.5, 1.95, 2.4):
        box(md, 2.86, 2.6, z - 0.04, 0.28, 3.9, 0.04)
        goods('bottle', 0.8, 4.4, 0.14, z, 0.3, ['#2f6a48', '#6b3a20', '#e8e0c8', '#2a3f78', '#7fb0a0'], side=1, gap=0.02)
    for i, t in enumerate(['焼き鳥', '枝豆', '冷奴', '刺身', 'だし巻', '唐揚げ', '日本酒']):
        box(wood('#e2bd80', '#cfa564', 'z'), 0.15 + i * 0.3, 4.96, 1.35, 0.24, 0.03, 1.1)
        text(t, 0.15 + i * 0.3, 4.93, 1.9, 0.125, INKY, up=True, bold=0.03)
    slab('#2a3f78', [(-.5, 0), (.5, 0), (.5, .7), (-.5, .7)], 0.2, 0.35, 2.3, 0.02)
    slab('#2a3f78', [(-.5, 0), (.5, 0), (.5, .7), (-.5, .7)], -0.84, 0.35, 2.3, 0.02)
    text('酒', 0.2, 0.33, 2.65, 0.46, PAPER, bold=0.03)
    text('処', -0.84, 0.33, 2.65, 0.46, PAPER, bold=0.03)
    for i in range(5):
        lantern(-2.4 + i * 1.2, 1.25, 2.38, 0.2, '#ff5a30' if i % 2 else '#ffe6b0', '酒' if i % 2 else '呑')
        spot(-2.4 + i * 1.2, 1.25, 2.2, 14, '#ff9a50')
    posters(-1, (0.8, 1.55, 2.3, 3.05, 3.8), 1.35)
    posters(1, (0.45,), 1.5)
    plush(2.55, 0.45, 0.0, 0.24, PAPER, 'cat')
    ring('#d8361f', 2.55, 0.42, 0.3, 0.17, 0.03)
    for x, y in [(-1.8, 3.2), (0.2, 3.4)]:
        pend(x, y, 2.05, 0.2, '#e8d2a0', '#ffd890', 5, 1)
        spot(x, y, 1.95, 40, '#ffb868')
    light(1.6, 2.6, 3.0, 1.2, 3.5, 60, '#ffb060')
    light(0, 0.6, 3.2, 5, 0.8, 30, '#ff9a60')


def konbini():
    white, st = '#f2f4f5', mat('#d8dde0', 0, 0.35, 0.3)
    shell(mat('#e9edef', 0, 0.3, 0, ('tile', '#c4ccd1', 1.7, 1.7, 1.7)), white, '#eef1f2', white, '#8fa0a8')
    # the wall of cold drinks behind its glass doors
    box('#274a86', 0, 4.9, 2.42, 6, 0.3, 0.5)
    text('ひえひえ COLD DRINKS', 0, 4.74, 2.66, 0.3, mat('#ffffff', 2.0), bold=0.03)
    for i in range(6):
        x = -2.5 + i
        box(st, x - 0.5, 4.5, 0, 0.06, 0.5, 2.42)
        box(mat('#dff4ff', 1.2), x, 4.97, 0.3, 0.94, 0.02, 2.1)
        for j in range(5):
            z = 0.36 + j * 0.41
            box('#c9d6dd', x, 4.75, z - 0.025, 0.94, 0.4, 0.025)
            goods(R.choice(['bottle', 'can', 'bottle']), x - 0.44, x + 0.44, 4.62, z, 0.33, [['#38b06a', '#f07a24', '#2f7fd8'], ['#d8361f', '#f3b52a', PAPER], ['#7a4fc0', '#36b8c9', '#f07fa8'], ['#5a3320', '#efe0c0', '#2f7fd8']][R.randint(0, 3)])
        box(st, x + 0.38, 4.22, 0.9, 0.03, 0.04, 0.7)
        box(st, x, 4.3, 0.2, 1.0, 0.05, 0.06)
    # two low rows of shelves with snacks, a rack of magazines in the window
    for cx in (-1.75, 0.35):
        box(white, cx, 2.65, 0, 1.3, 0.12, 1.42)
        for j, z in enumerate((0.16, 0.5, 0.84, 1.14)):
            box(st, cx, 2.45, z - 0.03, 1.34, 0.42, 0.03)
            goods('bag' if j % 2 == 0 else 'tub', cx - 0.64, cx + 0.62, 2.34, z, 0.27, R.sample(POP, 4))
            box('#f3b52a' if j % 2 else '#d8361f', cx, 2.232, z - 0.045, 1.34, 0.01, 0.045)
        box(FLAME, cx, 2.62, 1.42, 1.3, 0.05, 0.28)
        text(['おかし SNACKS', 'カップめん'][cx > 0], cx, 2.59, 1.56, 0.17, PAPER, bold=0.03, wide=1.2)
    box(st, -1.6, 0.5, 0, 2.3, 0.3, 0.3)
    for j, z in enumerate((0.32, 0.72)):
        for i in range(8):
            c, c2 = R.sample(POP, 2)
            box(c, -2.6 + i * 0.28, 0.42 + j * 0.16, z, 0.25, 0.02, 0.36, 0, -0.2)
            box(c2, -2.6 + i * 0.28, 0.44 + j * 0.16, z + 0.05, 0.19, 0.02, 0.14, 0, -0.2)
            box(PAPER, -2.6 + i * 0.28, 0.47 + j * 0.16, z + 0.25, 0.2, 0.02, 0.06, 0, -0.2)
    # the counter: till, hot case, a stand of rice balls
    box(white, 2.1, 1.9, 0, 0.8, 2.4, 0.95)
    box('#274a86', 1.69, 1.9, 0.35, 0.02, 2.4, 0.2)
    box(FLAME, 1.69, 1.9, 0.24, 0.02, 2.4, 0.08)
    box(st, 2.1, 1.9, 0.95, 0.9, 2.5, 0.04)
    box(mat('#ffcf80', 2.5), 2.05, 1.05, 1.0, 0.6, 0.5, 0.02)
    for z in (1.02, 1.24):
        for i in range(5):
            ball('#c97a30', 1.85 + i * 0.1, 0.95, z + 0.05, 0.05)
        box(st, 2.05, 1.05, z + 0.19, 0.64, 0.54, 0.02)
    box('#d8361f', 2.05, 1.05, 1.45, 0.66, 0.56, 0.12)
    text('HOT', 2.05, 0.765, 1.51, 0.12, PAPER, bold=0.04)
    box(INKY, 2.1, 2.2, 1.0, 0.4, 0.35, 0.3)
    box(mat('#8fe0ff', 1.5), 2.1, 2.0, 1.12, 0.32, 0.02, 0.2)
    for j, z in enumerate((1.7, 2.05, 2.4)):
        box(st, 2.86, 2, z - 0.03, 0.26, 2.6, 0.03)
        goods('small', 0.8, 3.2, 0.13, z, 0.2, [PAPER, '#d8361f', '#2f7fd8', '#2fa06a', '#f3b52a'], side=1)
    for y in (0.7, 2.0, 3.3):
        for x in (-1.7, 0.6):
            tube(x - 0.65, y, x + 0.65, y, H - 0.04, '#f2fbff', 9)
    light(0, 2.4, 3.25, 5.5, 4.2, 330, '#eef8ff')


def clothes():
    shell(wood('#d9b48a', '#c79d70'), '#f3d7d2', '#f7ece6', '#f0cbc6', PAPER)
    gold = mat('#d9b25a', 0, 0.3, 0.8)
    # rails down both walls, the best pieces facing out on the back wall, dummies in the window
    pal = ['#f07fa8', '#2f6fd0', PAPER, '#f3b52a', '#2fa06a', INKY, '#e8402c', '#7a4fc0', '#36b8c9', '#c9a27a']
    for s in (-1, 1):
        for z in (1.32, 2.55):
            rod(gold, (s * 2.6, 1.2, z), (s * 2.6, 4.7, z), 0.02)
            for y in (1.2, 4.7):
                rod(gold, (s * 2.6, y, z), (s * 3.0, y, z), 0.015)
            i = 0
            y = 1.32
            while y < 4.65:
                tee(s * 2.6, y, z - 0.02, R.choice(pal), s * 0.12, 0.8, z > 2, False)
                y += R.uniform(0.09, 0.16)
        box(PAPER, s * 2.75, 2.95, 2.75, 0.5, 3.7, 0.03)
        goods('shoe', 1.2, 4.7, 0.25, 2.78, 0.2, pal, side=s, gap=0.05)
    for i in range(5):
        x = -1.9 + i * 0.95
        tee(x, 4.86, 2.42, pal[(i * 3 + 1) % len(pal)], 0, 1.05, i % 2 == 0)
    box(wood('#c99a66', '#b28450'), 0, 4.8, 0.72, 4.4, 0.34, 0.04)
    goods('fold', -2.1, 2.1, 4.75, 0.76, 0.3, pal)
    box(wood('#c99a66', '#b28450'), 0, 4.8, 0.3, 4.4, 0.34, 0.04)
    goods('fold', -2.1, 2.1, 4.75, 0.34, 0.3, pal)
    neon([(-0.75, 0), (0, 0.32), (0.75, 0), (-0.75, 0)], 0, 4.9, 2.72, '#ff5a9a', 0.8)
    neon([(0, 0.32), (0, 0.45), (0.1, 0.5), (0.14, 0.42)], 0, 4.9, 2.72, '#ff5a9a', 0.8)
    # a table of folded knits in the middle, a mirror, a rug
    cyl('#c86a86', 0, 2.8, 0, 1.25, 0.012, 32)
    cyl(PAPER, 0, 2.8, 0.013, 1.05, 0.006, 32)
    cyl(wood('#c99a66', '#b28450'), 0, 2.8, 0.68, 0.72, 0.05, 28)
    cyl(gold, 0, 2.8, 0, 0.05, 0.68)
    for i in range(6):
        a = i * math.tau / 6
        for j in range(5):
            box(pal[(i + j // 3) % 10], 0.46 * math.cos(a), 2.8 + 0.46 * math.sin(a), 0.73 + j * 0.05, 0.28, 0.24, 0.045, a)
    pot(0, 2.8, 0.73, 1.1, PAPER)
    box(PAPER, 0, 0.62, 0, 5.4, 0.9, 0.2)
    dummy(-2.05, 0.65, '#e8402c', INKY, 0.2, hat=INKY, coat=True)
    dummy(-0.95, 0.75, '#f3b52a', '#2f6fd0', 0.2)
    dummy(1.35, 0.7, '#2f6fd0', PAPER, 0.2, coat=True)
    dummy(2.35, 0.6, '#f07fa8', '#7a4fc0', 0.2, hat='#c9a27a')
    for x, c in ((0.0, '#7a4fc0'), (0.42, FLAME)):
        box(c, x, 0.6, 0.2, 0.3, 0.16, 0.26)
        ring(c, x, 0.6, 0.46, 0.08, 0.012, (math.pi / 2, 0, 0))
    for x in (-2, -0.7, 0.7, 2):
        for y in (1.1, 3.2):
            cyl(mat('#fff0d0', 12), x, y, H - 0.03, 0.09, 0.02)
            spot(x, y, H - 0.2, 42, '#ffe6cc')
    light(0, 2.4, 3.25, 5, 4, 120, '#fff0e8')


def bar():
    shell(wood('#3a2230', '#2a1824'), '#33203f', '#1c1526', mat('#3a2446', tex=('tile', '#2a1a36', 2, 2, 2)), '#1a1220')
    dk = wood('#4a2530', '#341a24')
    # the back bar: glass shelves lit from behind, every colour of bottle
    box(dk, 0, 4.75, 0, 5.0, 0.5, 1.0)
    for x in (-2.5, -0.85, 0.85, 2.5):
        box(dk, x, 4.8, 1.0, 0.12, 0.4, 2.1)
    box(dk, 0, 4.8, 3.02, 5.12, 0.4, 0.14)
    for cx, c in ((-1.67, '#ff9a3a'), (0, '#ff4f9a'), (1.67, '#ff9a3a')):
        box(mat(c, 1.5), cx, 4.98, 1.02, 1.5, 0.02, 2.0)
        for z in (1.12, 1.62, 2.12, 2.6):
            box(mat('#ffe0b0', 0.9), cx, 4.8, z - 0.03, 1.54, 0.3, 0.025)
            goods('bottle' if z < 2.5 else 'jar', cx - 0.72, cx + 0.72, 4.72, z, 0.36, ['#2f7a48', '#8a3a1c', '#d8a040', '#c9dfe8', '#2a4fa8', '#b02a3a', '#e8e0c8'], gap=0.015)
    # the long counter with its brass foot rail, stools, glasses, three lamps over it
    box(dk, -0.2, 2.75, 0, 4.9, 0.55, 1.05)
    for i in range(8):
        box(wood('#6a3440', '#54283a', 'z'), -2.4 + i * 0.63, 2.465, 0.16, 0.5, 0.02, 0.76)
    box(wood('#a55a3a', '#86452c'), -0.2, 2.68, 1.05, 5.1, 0.75, 0.07)
    rod(mat('#e0b050', 0, 0.25, 0.8), (-2.7, 2.3, 0.2), (2.3, 2.3, 0.2), 0.025)
    for i in range(5):
        stool(-2.1 + i * 0.95, 1.85, '#c8304a', '#d9ad55', 0.76)
    for x in (-2.0, -1.1, 0.3, 1.2, 1.9):
        c = R.choice(['#ff8a3a', '#ff4f7a', '#5ad0c0', '#f6e060'])
        cyl('#d8e4ea', x, 2.5, 1.12, 0.045, 0.008, 12)
        cyl('#d8e4ea', x, 2.5, 1.12, 0.006, 0.1, 6)
        lathe(mat(c, 0.5), x, 2.5, 1.22, [(0.006, 0), (0.075, 0.09)], 14)
    cyl(mat('#c9ccd4', 0, 0.2, 0.9), -0.45, 2.6, 1.12, 0.05, 0.2, 12, 0.06)
    for i in range(3):
        cyl(mat('#e0b050', 0, 0.25, 0.8), 0.75 + i * 0.11, 2.75, 1.12, 0.03, 0.34, 10)
        box(INKY, 0.75 + i * 0.11, 2.7, 1.42, 0.04, 0.05, 0.18)
    for x in (-1.9, -0.2, 1.5):
        pend(x, 2.6, 2.05, 0.2, '#2f9a8a', '#ffd080', 8)
        spot(x, 2.6, 1.95, 45, '#ffb868')
    # booths by the window, a round table each, a neon glass
    for s in (-1, 1):
        box('#8a2038', s * 2.7, 0.95, 0, 0.55, 1.5, 0.45)
        box('#a02a44', s * 2.88, 0.95, 0.45, 0.2, 1.5, 0.65)
        cyl(dk, s * 1.95, 0.9, 0.68, 0.36, 0.04, 22)
        cyl(INKY, s * 1.95, 0.9, 0, 0.04, 0.68)
        cyl(mat('#ffb050', 6), s * 1.95, 0.9, 0.72, 0.045, 0.09, 12)
        spot(s * 1.95, 0.9, 0.95, 9, '#ff9a50')
    neon([(-.35, .5), (.35, .5), (0, 0), (-.35, .5)], -2.97, 3.2, 1.7, '#3ae0ff', 1.1, face=-math.pi / 2)
    neon([(0, 0), (0, -.4), (-.2, -.4), (.2, -.4)], -2.97, 3.2, 1.7, '#3ae0ff', 1.1, face=-math.pi / 2)
    neon([(-.6, -.12), (-.2, .14), (.2, -.12), (.6, .14)], 2.97, 3.2, 2.0, '#ff4fc0', 1.0, face=math.pi / 2)
    posters(-1, (1.0, 1.7, 4.3), 1.5, frame='#c79a4c')
    posters(1, (1.0, 1.7, 4.3), 1.5, frame='#c79a4c')
    text('BAR ORBITA', 0, 4.58, 3.09, 0.14, mat('#ffd080', 4), bold=0.03)
    light(0, 1.0, 3.2, 5, 1.0, 46, '#a070ff')
    light(0, 3.8, 3.2, 4.6, 0.5, 70, '#ff9a60')
    spot(-2.6, 3.2, 1.9, 22, '#3ac0ff')


def cafe():
    dk = wood('#8a5a36', '#6f4528')
    gr = '#2f6a52'
    shell(wood('#c9935c', '#b07b45'), mat(gr, tex=('brick', '#285a46', 4, 4, 8)), '#efe6d4', '#e9dcc2', '#1f4a3a')
    box(gr, -2.98, D / 2, 0, 0.03, D, 1.1)
    box(gr, 2.98, D / 2, 0, 0.03, D, 1.1)
    # the counter: a cake case, the espresso machine, a grinder, cups
    box(PAPER, 0.7, 3.4, 0, 4.0, 0.7, 1.0)
    box(mat(PAPER, tex=('tile', '#cfc4ac', 8, 8, 8)), 0.7, 3.04, 0.1, 4.0, 0.02, 0.8)
    box(dk, 0.7, 3.38, 1.0, 4.15, 0.85, 0.06)
    st = mat('#d8dcdf', 0, 0.25, 0.8)
    box('#c8402c', 1.6, 3.5, 1.08, 0.95, 0.5, 0.42)
    box(st, 1.6, 3.24, 1.16, 0.85, 0.06, 0.1)
    box(st, 1.6, 3.45, 1.5, 1.0, 0.55, 0.05)
    for a in (-0.25, 0.25):
        cyl(INKY, 1.6 + a, 3.18, 1.26, 0.045, 0.07)
        rod(INKY, (1.6 + a, 3.18, 1.29), (1.6 + a, 2.98, 1.27), 0.014)
        cyl(PAPER, 1.6 + a, 3.17, 1.1, 0.045, 0.06, 12, 0.055)
    for j in range(2):
        for i in range(8):
            cyl(PAPER if j else '#36b8c9', 1.2 + i * 0.115, 3.5, 1.55 + j * 0.07, 0.04, 0.06, 10, 0.05)
    cyl(INKY, 2.35, 3.5, 1.06, 0.09, 0.32)
    lathe('#c9b8a0', 2.35, 3.5, 1.38, [(0.06, 0), (0.13, 0.22)], 14)
    box(mat('#ffe0a8', 1.6), -0.45, 3.5, 1.1, 1.3, 0.04, 0.5)
    for z in (1.08, 1.33):
        box(st, -0.45, 3.35, z, 1.36, 0.4, 0.02)
        for i in range(6):
            x = -1.0 + i * 0.22
            k = (i + int(z * 10)) % 3
            if k == 0:
                cyl(R.choice(['#f4d6c0', '#6a3a22', '#f3b52a']), x, 3.25, z + 0.02, 0.085, 0.09, 14)
                ball('#e8402c', x, 3.25, z + 0.13, 0.025)
            elif k == 1:
                ring('#c97a30', x, 3.25, z + 0.06, 0.05, 0.035, n=14)
            else:
                box('#f4efe2', x, 3.25, z + 0.02, 0.13, 0.13, 0.04)
                box('#e8708c', x, 3.25, z + 0.06, 0.13, 0.13, 0.05)
    box(st, -0.45, 3.35, 1.62, 1.4, 0.44, 0.03)
    # the chalk board, shelves of beans and cups behind
    box(dk, -0.3, 4.95, 1.95, 3.2, 0.05, 1.1)
    box('#23302c', -0.3, 4.92, 2.0, 3.08, 0.02, 1.0)
    text('COFFEE', -1.1, 4.9, 2.78, 0.26, '#f4efe2', bold=0.03)
    for i, t in enumerate(['drip      450', 'latte     520', 'mocha   560']):
        text(t, -1.1, 4.9, 2.5 - i * 0.18, 0.15, ['#f6cf52', PAPER, '#f0a0b8'][i])
    cyl('#f4efe2', 0.55, 4.9, 2.2, 0.17, 0.01, 18, rot=(math.pi / 2, 0, 0))
    lathe(PAPER, 0.55, 4.89, 2.25, [(0.12, 0), (0.2, 0.32)], 14, sy=0.05)
    neon([(-.08, 0), (0, .1), (-.06, .2), (.03, .32)], 0.45, 4.88, 2.62, '#f6cf52', 0.8, 0.012, glow=1.5)
    neon([(-.08, 0), (0, .1), (-.06, .2), (.03, .32)], 0.65, 4.88, 2.62, '#f6cf52', 0.8, 0.012, glow=1.5)
    for z in (1.25, 1.75, 2.25):
        box(dk, 2.2, 4.8, z - 0.04, 1.4, 0.3, 0.04)
        goods(['jar', 'bag', 'tub'][int(z * 2) % 3], 1.55, 2.85, 4.75, z, 0.32, ['#6a3a22', '#c98745', PAPER, gr, FLAME])
    # tables in the window
    for x, y in [(-1.9, 0.95), (0.0, 1.15), (1.9, 0.95)]:
        cyl(dk, x, y, 0.7, 0.38, 0.04, 24)
        cyl(INKY, x, y, 0, 0.035, 0.7)
        cyl(INKY, x, y, 0, 0.2, 0.02, 16)
        cyl(PAPER, x - 0.12, y - 0.1, 0.74, 0.08, 0.012, 14)
        cyl(R.choice([FLAME, '#36b8c9', PAPER]), x - 0.12, y - 0.1, 0.752, 0.04, 0.06, 12, 0.052)
        pot(x + 0.13, y + 0.1, 0.74, 0.5, PAPER, 1)
        for s in (-1, 1):
            cx = x + s * 0.62
            cyl('#c8402c', cx, y, 0.44, 0.19, 0.035, 18)
            for a in range(4):
                b = a * math.pi / 2 + 0.78
                rod(dk, (cx + 0.12 * math.cos(b), y + 0.12 * math.sin(b), 0.44), (cx + 0.17 * math.cos(b), y + 0.17 * math.sin(b), 0), 0.013)
            for a in (-0.13, 0, 0.13):
                rod(dk, (cx + s * 0.17, y + a, 0.46), (cx + s * 0.22, y + a, 0.86), 0.012)
            rod(dk, (cx + s * 0.22, y - 0.17, 0.87), (cx + s * 0.22, y + 0.17, 0.87), 0.022)
    posters(-1, (0.9, 1.6, 3.7), 1.45)
    posters(1, (0.9, 1.6, 3.2, 3.9), 1.45)
    pot(-2.65, 2.6, 0, 2.4, '#d8683a')
    pot(2.7, 2.2, 0, 2.0, PAPER)
    for i in range(6):
        pot(-2.6 + i * 1.04, 0.35, 2.72, 0.62, '#d8683a', i % 2)
    rod(INKY, (-2.9, 0.35, 2.71), (2.9, 0.35, 2.71), 0.025)
    for x in (-1.9, 0.0, 1.9):
        pend(x, 1.6, 2.1, 0.22, FLAME if x == 0 else '#f3b52a', '#fff0c0', 7)
        spot(x, 1.6, 2.0, 50, '#ffe0b0')
    light(0, 3.2, 3.25, 5, 2.4, 190, '#ffeccc')
    light(0, 0.8, 3.25, 5, 1.0, 40, '#fff0d8')


def pharmacy():
    wh, gn = '#f4f8f6', '#1fa068'
    shell(mat('#eef4f1', 0, 0.25, 0, ('tile', '#cfdcd6', 1.7, 1.7, 1.7)), wh, '#f6faf8', wh, gn)
    # the lit green cross and the dispensary: drawers to the ceiling, a white counter
    box(gn, 0, 4.9, 2.45, 6, 0.25, 0.62)
    text('くすり PHARMACY', 0.45, 4.76, 2.76, 0.34, mat('#ffffff', 2), bold=0.035)
    for a, b in ((0.42, 0.14), (0.14, 0.42)):
        box(mat('#d8ffe8', 5), -1.72, 4.74, 2.76 - b / 2, a, 0.05, b)
    for i in range(12):
        for j in range(6):
            x, z = -2.3 + i * 0.42, 0.95 + j * 0.24
            if j < 2:
                box('#dcebe4', x, 4.85, z, 0.4, 0.2, 0.22)
                box(gn, x, 4.74, z + 0.09, 0.1, 0.02, 0.025)
    for z in (1.5, 1.86, 2.2):
        box('#cfe4da', 0, 4.8, z - 0.03, 5.2, 0.3, 0.03)
        goods('jar' if z > 2 else 'small', -2.55, 2.55, 4.72, z, 0.24, [wh, '#8a4a22', '#8a4a22', '#36b8c9'] if z > 2 else [wh, '#36b8c9', gn, '#2f6fd0', '#f07fa8'], gap=0.01)
    box(wh, 0.2, 3.5, 0, 3.6, 0.6, 1.0)
    box(gn, 0.2, 3.19, 0.62, 3.6, 0.02, 0.14)
    box('#dcebe4', 0.2, 3.46, 1.0, 3.75, 0.75, 0.05)
    for a, b in ((0.3, 0.1), (0.1, 0.3)):
        box(gn, 0.2, 3.185, 0.3 - b / 2 + 0.1, a, 0.02, b)
    box(INKY, 1.4, 3.5, 1.05, 0.38, 0.3, 0.3)
    box(mat('#aef0d0', 1.5), 1.4, 3.34, 1.12, 0.3, 0.02, 0.2)
    for i in range(3):
        bottle(['#36b8c9', gn, '#f07fa8'][i], -0.9 + i * 0.16, 3.4, 1.05, 0.26, 0.05, wh, wh)
    # white shelving down both sides and two low stands of tubes and boxes in the middle
    for s in (-1, 1):
        rack(wh, 0.9, 4.5, 0, (0.2, 0.62, 1.04, 1.46, 1.88), 0.3, s, back='#dcebe4')
        for j, z in enumerate((0.2, 0.62, 1.04, 1.46, 1.88)):
            goods(['box', 'tall', 'small', 'bottle', 'box'][(j + (s > 0)) % 5], 0.95, 4.45, 0.17, z, 0.32, [wh, '#36b8c9', '#2f6fd0', gn, '#f07fa8', '#f3b52a'], side=s, gap=0.004)
            box(gn, s * 2.69, 2.7, z - 0.05, 0.012, 3.6, 0.045)
    for cx in (-1.2, 1.2):
        for j in range(3):
            w = 1.25 - j * 0.3
            box(wh, cx, 1.55, j * 0.36, w, 1.0 - j * 0.26, 0.34)
            goods(['tall', 'bottle', 'small'][j], cx - w / 2 + 0.03, cx + w / 2 - 0.02, 1.12 + j * 0.13, 0.35 + j * 0.36 if j else 0.0, 0.3, [['#f07fa8', wh, '#f3b52a'], ['#36b8c9', wh, gn], ['#2f6fd0', wh, '#e8402c']][j], gap=0.01)
        box('#f3d02a', cx, 1.5, 1.35, 0.6, 0.02, 0.34)
        text('お買得', cx, 1.485, 1.52, 0.18, '#e8402c', bold=0.04)
        rod('#c9ccd2', (cx, 1.55, 1.0), (cx, 1.55, 1.4), 0.012)
    # stacked tissue packs in the window
    for r, n in enumerate((9, 8, 7)):
        for i in range(n):
            x = -1.7 + i * 0.36 + r * 0.18 - 0.05
            box(['#9fd8ef', wh, '#f7b8cc'][(i + r) % 3], x, 0.45, r * 0.2, 0.34, 0.3, 0.19)
            box([wh, '#2f7fd8', wh][(i + r) % 3], x, 0.295, r * 0.2 + 0.05, 0.2, 0.01, 0.09)
    for x in (-1.6, 0, 1.6):
        box(mat('#f4fffa', 7), x, 1.2, H - 0.03, 0.9, 0.5, 0.02)
        box(mat('#f4fffa', 7), x, 3.0, H - 0.03, 0.9, 0.5, 0.02)
    light(0, 2.4, 3.25, 5.5, 4.2, 330, '#f2fff8')


def cabinet(x, y, c, c2, face, title):
    """an arcade cabinet: raked screen, control deck, lit header. face: which way it looks (0: the street)"""
    ca, sa = math.cos(face), math.sin(face)

    def P(u, v):
        return x + u * ca - v * sa, y + u * sa + v * ca
    side = [(0.4, 0), (-0.38, 0), (-0.38, 0.75), (-0.42, 0.88), (-0.1, 0.98), (0.04, 1.5), (-0.24, 1.58), (-0.24, 1.86), (0.4, 1.86)]
    for s in (-0.36, 0.36):
        p = P(s, 0)
        slab(c, side, p[0], p[1], 0, 0.04, face + math.pi / 2)
    box(c2, *P(0, 0.2), 0, 0.7, 0.36, 1.84, face)
    box(c2, *P(0, -0.1), 0, 0.7, 0.5, 0.78, face)
    box(INKY, *P(0, -0.24), 0.8, 0.7, 0.34, 0.08, face, 0.25)
    for i, k in enumerate(('#ff3a5a', '#f6d030', '#3ae0ff')):
        cyl(mat(k, 2), *P(0.04 + i * 0.1, -0.24), 0.89, 0.03, 0.03, 10)
    q = P(-0.18, -0.24)
    cyl('#c9ccd2', *q, 0.88, 0.01, 0.1, 6)
    ball('#ff3a3a', *q, 1.0, 0.035)
    m = mat(R.choice(['#3a50ff', '#a03aff', '#ff3aa0', '#20c0e0', '#20d080']), 2.2)
    box(m, *P(0, -0.06), 0.98, 0.6, 0.02, 0.5, face, -0.25)
    for i in range(7):  # (what is on the screen: blocks and a figure of a few squares)
        u, v = R.uniform(-0.24, 0.24), R.uniform(0.04, 0.42)
        box(mat(R.choice(['#ffffff', '#ffe050', '#ff5a5a', '#60ffd0']), 3), *P(u, -0.085 + v * 0.25), 0.98 + v, 0.07, 0.02, 0.05, face, -0.25)
    box(mat(c2, 1.4), *P(0, -0.23), 1.6, 0.7, 0.03, 0.24, face)
    p = P(0, -0.255)
    text(title, p[0], p[1], 1.72, 0.17, mat('#ffffff', 3.5), face, bold=0.05, wide=0.62)


def arcade():
    shell(mat('#2a1c50', tex=('check', '#3c2470', 2, 2, 2)), '#241a48', '#140f28', '#2c1e58', '#ff3aa0')
    cs = [('#e8306a', '#ffd030', 'METEO'), ('#2a60ff', '#ff5a1f', 'KAIJU'), ('#20b0a0', '#ff3aa0', 'ZIG-9'), ('#f3a020', '#6a30e0', 'DRIFT'), ('#7a30e0', '#20c0e0', 'NOVA'), ('#e8402c', '#2a60ff', 'PUNCH')]
    for i, (a, b, t) in enumerate(cs):
        cabinet(-2.25 + i * 0.9, 4.35, a, b, 0, t)
    for i in range(3):
        a, b, t = cs[(i * 2 + 1) % 6]
        cabinet(-2.5, 1.55 + i * 0.95, a, b, math.pi / 2, t)
        a, b, t = cs[(i * 2 + 2) % 6]
        cabinet(2.5, 1.55 + i * 0.95, a, b, -math.pi / 2, t)
    for i in range(4):
        stool(-1.35 + i * 0.9, 3.45, ['#ff3aa0', '#3ae0ff'][i % 2], '#6a6a80', 0.5)
    # two claw machines in the window, heaped with toys
    for cx, c, c2 in ((-1.35, '#ff4f9a', '#ffd030'), (1.35, '#2ac0e0', '#ff5a1f')):
        box(c, cx, 0.95, 0, 1.5, 1.0, 0.78)
        box(c2, cx, 0.44, 0.1, 1.3, 0.02, 0.12)
        text('とれるかな?', cx, 0.43, 0.45, 0.2, PAPER, bold=0.04)
        box(mat('#fff2fa', 1.1), cx, 1.42, 0.78, 1.44, 0.03, 1.2)
        for s in (-0.72, 0.72):
            for y in (0.47, 1.43):
                box(PAPER, cx + s, y, 0.78, 0.06, 0.06, 1.2)
        box(c, cx, 0.95, 1.98, 1.56, 1.06, 0.36)
        text('CLAW!' if cx < 0 else 'GET!!', cx, 0.4, 2.16, 0.28, mat('#ffffff', 4), bold=0.05)
        for i in range(12):
            box(mat('#fff0a0' if i % 2 else '#ffffff', 5), cx - 0.72 + i * 0.131, 0.41, 1.99, 0.05, 0.02, 0.05)
        for i in range(16):
            plush(cx - 0.55 + (i % 6) * 0.22 + R.uniform(-.04, .04), 0.65 + (i // 6) * 0.27, 0.78 + (i // 6) * 0.08, 0.1, R.choice(['#ffb0cc', '#fff0d0', '#90d8ff', '#f3d050', '#b090ff', '#ff8a5a', '#90e0a0']))
        cyl('#c9ccd2', cx + 0.1, 0.9, 1.55, 0.05, 0.43, 8)
        for a in range(3):
            b = a * 2.09
            rod('#e8eaee', (cx + 0.1, 0.9, 1.56), (cx + 0.1 + 0.13 * math.cos(b), 0.9 + 0.13 * math.sin(b), 1.44), 0.012)
            rod('#e8eaee', (cx + 0.1 + 0.13 * math.cos(b), 0.9 + 0.13 * math.sin(b), 1.44), (cx + 0.1 + 0.04 * math.cos(b), 0.9 + 0.04 * math.sin(b), 1.32), 0.012)
        spot(cx, 0.75, 1.9, 26, '#ffffff')
    neon([(-2.8, 0), (-1.4, .35), (0, 0), (1.4, .35), (2.8, 0)], 0, 4.93, 2.55, '#ff3aa0', 1.0, 0.03)
    neon([(-2.8, 0), (-1.4, .35), (0, 0), (1.4, .35), (2.8, 0)], 0, 4.93, 2.42, '#3ae0ff', 1.0, 0.03)
    text('GAME', 0, 4.93, 2.95, 0.5, mat('#ffe050', 6), bold=0.05)
    for s, c in ((-1, '#ff3aa0'), (1, '#3ae0ff')):
        tube(s * 2.9, 0.3, s * 2.9, 4.7, 3.2, c, 8, 0.05)
        tube(s * 1.2, 0.3, s * 1.2, 4.7, H - 0.04, c, 8, 0.05)
        light(s * 2.0, 2.5, 3.2, 1, 4, 90, c)
    light(0, 3, 3.2, 3, 2, 50, '#a080ff')


def loaf(x, y, z, k, rz=0.0):
    g = R.choice(['#c9802f', '#d9973f', '#b56a24', '#e0a850'])
    if k == 0:  # a round
        ball(g, x, y, z + 0.06, 0.11, 1, 1, 0.65)
        for a in (-0.04, 0.04):
            box('#f3dba8', x + a, y - 0.01, z + 0.125, 0.012, 0.14, 0.01)
    elif k == 1:  # a tin loaf
        box(g, x, y, z, 0.17, 0.26, 0.1)
        lathe(g, x, y - 0.13, z + 0.1, [(0.085, 0), (0.085, 0.26)], 12, rot=(-math.pi / 2, 0, 0))
    elif k == 2:  # a croissant
        for i in range(5):
            a = math.pi * (0.15 + 0.175 * i)
            ball(g, x + 0.09 * math.cos(a), y - 0.09 * math.sin(a) + 0.05, z + 0.04, 0.045 if i in (1, 2, 3) else 0.03)
    elif k == 3:  # a bun with a cut of red or green
        ball(g, x, y, z + 0.045, 0.075, 1, 1, 0.75)
        ball(R.choice(['#d8361f', '#6a3a22', '#f6e8c8', '#5a9a40']), x, y, z + 0.09, 0.04, 1, 1, 0.5)
    else:
        ring(g, x, y, z + 0.04, 0.06, 0.035, n=14)


def bakery():
    lt, dk = wood('#e0b27a', '#cd9b60'), wood('#9a6236', '#7d4c28')
    shell(mat('#d98f5a', tex=('tile', '#b8713f', 2.4, 2.4, 2.4)), '#fbf0d6', '#fdf6e8', mat('#f8e6c0', tex=('tile', '#e6cf9f', 4, 4, 4)), dk)
    # the oven in the back wall, a brick arch with fire in it, and loaves on racks to both sides
    br = mat('#b5532f', tex=('brick', '#e0b48a', 5, 5, 10))
    box(br, 0, 4.8, 0, 2.0, 0.4, 2.3)
    slab(INKY, [(-.55, 0), (.55, 0), (.55, .4)] + [(.55 * math.cos(a), .4 + .45 * math.sin(a)) for a in [math.pi * i / 10 for i in range(1, 10)]] + [(-.55, .4)], 0, 4.59, 0.9, 0.02)
    slab(mat('#ff8a2a', 3), [(-.42, 0), (.42, 0), (.38, .22), (.2, .14), (.05, .36), (-.12, .15), (-.3, .28)], 0, 4.57, 0.93, 0.02)
    ring('#e0b48a', 0, 4.58, 1.3, 0.6, 0.05, (math.pi / 2, 0, 0), 20, 0, math.pi)
    for i in range(5):
        loaf(-0.4 + i * 0.2, 4.45, 0.9, 0)
    box(lt, 0, 4.45, 0.84, 1.8, 0.5, 0.06)
    text('パン BAKERY', 0, 4.58, 2.06, 0.26, PAPER, bold=0.04)
    for s in (-1, 1):
        cx = s * 2.05
        for j, z in enumerate((0.5, 1.0, 1.5, 2.0, 2.45)):
            box(lt, cx, 4.68, z - 0.04, 1.75, 0.6, 0.04, 0, 0.16)
            for i in range(7 if j % 2 else 6):
                for r in range(2):
                    loaf(cx - 0.72 + i * (0.24 if j % 2 else 0.28), 4.5 + r * 0.26, z + r * 0.045, (j + (s > 0) * 2) % 5)
        for e in (-0.88, 0.88):
            box(dk, cx + e, 4.7, 0, 0.05, 0.6, 2.85)
        # baskets of baguettes standing by the walls
        for y in (1.7, 2.7):
            cyl(mat('#b98447', tex=('brick', '#8f5f2c', 12, 12, 24)), s * 2.6, y, 0, 0.24, 0.62, 16, 0.3)
            for i in range(11):
                a = i * 2.4
                r = 0.05 + 0.02 * i / 2
                x0, y0 = s * 2.6 + r * math.cos(a), y + r * math.sin(a)
                g = R.choice(['#d9973f', '#c9802f', '#e0a850'])
                rod(g, (x0, y0, 0.2), (x0 + 0.12 * math.cos(a), y0 + 0.12 * math.sin(a), 1.16 + R.uniform(-.08, .1)), 0.045, 8)
        for z in (1.65, 2.15):
            box(lt, s * 2.8, 2.2, z - 0.04, 0.4, 2.2, 0.04)
            for i in range(8):
                loaf(s * 2.76, 1.25 + i * 0.27, z, 1 if z < 2 else 0)
    # the table in the middle: trays of buns; the cake case in the window
    box(dk, 0, 2.5, 0, 2.4, 0.9, 0.72)
    box(lt, 0, 2.5, 0.72, 2.6, 1.05, 0.05)
    for i in range(3):
        x = -0.85 + i * 0.85
        box('#d8c8a8', x, 2.4, 0.78, 0.76, 0.6, 0.02)
        for a in range(4):
            for b in range(3):
                loaf(x - 0.27 + a * 0.18, 2.2 + b * 0.2, 0.8, [2, 3, 4][i])
        box(PAPER, x, 2.0, 0.8, 0.26, 0.012, 0.15)
        text(['¥180', '¥220', '¥160'][i], x, 1.99, 0.875, 0.1, '#c8402c', bold=0.04)
    box(PAPER, 0, 0.75, 0, 3.8, 0.7, 0.42)
    box('#c8402c', 0, 0.39, 0.12, 3.8, 0.02, 0.16)
    box(mat('#fff0c8', 1.6), 0, 1.08, 0.44, 3.7, 0.03, 0.72)
    for z in (0.43, 0.82):
        box('#e8eef0', 0, 0.75, z, 3.76, 0.6, 0.02)
        for i in range(12):
            x = -1.7 + i * 0.31
            k = (i + (z > 0.5)) % 4
            if k == 0:
                cyl('#fff4e0', x, 0.68, z + 0.02, 0.12, 0.13, 18)
                for a in range(6):
                    ball('#e8303a', x + 0.08 * math.cos(a * 1.05), 0.68 + 0.08 * math.sin(a * 1.05), z + 0.17, 0.025)
            elif k == 1:
                cyl('#5a2f1c', x, 0.68, z + 0.02, 0.11, 0.1, 18)
                ball(PAPER, x, 0.68, z + 0.14, 0.04)
            elif k == 2:
                box('#f7e2a0', x, 0.68, z + 0.02, 0.16, 0.22, 0.05)
                box('#f49ab0', x, 0.68, z + 0.07, 0.16, 0.22, 0.06)
            else:
                for a in (-0.055, 0.055):
                    ball(R.choice(['#f49ab0', '#a8d8a0', '#f6e08a']), x + a, 0.62, z + 0.06, 0.045, 1, 1, 0.7)
    box(PAPER, 0, 0.75, 1.18, 3.84, 0.74, 0.04)
    for i in range(4):
        x = -1.5 + i
        cyl(PAPER, x, 0.75, 1.22, 0.05, 0.14, 12, 0.03)
        cyl(PAPER, x, 0.75, 1.36, 0.2, 0.015, 20)
        for a in range(7):
            loaf(x + 0.12 * math.cos(a * 0.9), 0.75 + 0.12 * math.sin(a * 0.9), 1.375, 3)
    for x in (-1.8, -0.6, 0.6, 1.8):
        pend(x, 1.5, 2.3, 0.2, '#c8402c' if abs(x) > 1 else PAPER, '#ffe6a8', 7)
        spot(x, 1.5, 2.2, 42, '#ffecc8')
    light(0, 3.2, 3.25, 5, 2.6, 210, '#fff4e0')


def salon():
    mint, lav = '#a8dccb', '#cdb8e8'
    shell(mat(PAPER, 0, 0.2, 0, ('check', '#2b2838', 1.8, 1.8, 1.8)), mint, '#f4f6f2', lav, PAPER)
    # five mirrors ringed with bulbs, a chair before each, hood dryers on the right
    for i in range(4):
        x = -2.1 + i * 1.2
        box(PAPER, x, 4.93, 1.02, 0.96, 0.06, 1.5)
        box(mat('#dff2f6', 0.35), x, 4.89, 1.1, 0.78, 0.02, 1.34)
        slab(mat('#ffffff', 0.8), [(-.3, .15), (-.16, .15), (.24, 1.1), (.1, 1.1)], x, 4.875, 1.15, 0.004)
        for k in range(6):
            for s in (-0.435, 0.435):
                ball(mat('#fff0c8', 9), x + s, 4.87, 1.14 + k * 0.25, 0.035)
        box('#c9a27a', x, 4.72, 0.88, 1.0, 0.4, 0.05)
        for k in range(5):
            bottle(R.choice(POP), x - 0.38 + k * 0.1, 4.75, 0.93, R.uniform(0.14, 0.24), 0.03, PAPER, INKY)
        c = [FLAME, '#e85a9a', '#2f8fa8', '#f3b52a'][i]
        y = 3.75
        cyl('#c9ccd2', x, y, 0, 0.26, 0.04, 20)
        cyl('#c9ccd2', x, y, 0, 0.045, 0.42)
        box(c, x, y, 0.42, 0.56, 0.54, 0.14)
        box(c, x, y - 0.27, 0.52, 0.54, 0.12, 0.62, 0, 0.12)
        for s in (-0.31, 0.31):
            box(INKY, x + s, y + 0.02, 0.68, 0.06, 0.46, 0.05)
            rod('#c9ccd2', (x + s, y - 0.12, 0.45), (x + s, y - 0.12, 0.68), 0.014)
        rod('#c9ccd2', (x - 0.2, y + 0.4, 0.2), (x + 0.2, y + 0.4, 0.2), 0.02)
    for i in range(3):
        y = 1.3 + i * 0.95
        box('#e85a9a', 2.55, y, 0.42, 0.56, 0.56, 0.14)
        box('#e85a9a', 2.8, y, 0.5, 0.12, 0.54, 0.6)
        cyl('#c9ccd2', 2.55, y, 0, 0.06, 0.42)
        rod('#c9ccd2', (2.9, y, 0), (2.9, y, 1.9), 0.022)
        lathe(PAPER, 2.6, y, 1.34, [(0.25, 0), (0.27, 0.14), (0.2, 0.32), (0.05, 0.38)], 20)
        lathe('#e85a9a', 2.6, y, 1.32, [(0.262, 0), (0.262, 0.05)], 20)
        rod('#c9ccd2', (2.6, y, 1.7), (2.9, y, 1.8), 0.016)
    # the reception desk, products, a pole of stripes, plants
    box(PAPER, -1.9, 1.7, 0, 1.6, 0.5, 1.02)
    for i in range(7):
        slab(['#e85a9a', '#2f8fa8'][i % 2], [(-.05, 0), (.05, 0), (.22, .8), (.12, .8)], -2.6 + i * 0.22, 1.44, 0.1, 0.01)
    box('#c9a27a', -1.9, 1.68, 1.02, 1.7, 0.62, 0.05)
    pot(-2.4, 1.7, 1.07, 1.0, '#e85a9a')
    for k in range(6):
        bottle(POP[k], -1.85 + k * 0.1, 1.62, 1.07, 0.2, 0.034, PAPER, INKY)
    for z in (1.3, 1.7, 2.1):
        box(PAPER, -2.85, 3.0, z - 0.03, 0.28, 2.4, 0.03)
        goods('bottle', 1.9, 4.1, 0.14, z, 0.28, ['#e85a9a', '#2f8fa8', '#f3b52a', PAPER, '#7a4fc0'], side=-1, gap=0.02)
    cyl(PAPER, 0.75, 0.6, 0, 0.15, 0.25, 16)
    cyl(PAPER, 0.75, 0.6, 0.25, 0.11, 1.3, 16)
    for i in range(9):
        for k, c in enumerate(('#e8303a', '#2f6fd0')):
            ring(mat(c, 0.7), 0.75, 0.6, 0.34 + i * 0.14 + k * 0.07, 0.108, 0.02, (0.35, 0, 0), 16)
    ball(mat('#ffffff', 2), 0.75, 0.6, 1.66, 0.14)
    text('hair SALON', 0.2, 4.9, 2.86, 0.42, mat('#ff6aa8', 5), bold=0.03)
    pot(2.6, 0.55, 0, 2.0, '#2f8fa8')
    box('#e85a9a', -0.55, 0.65, 0.0, 1.3, 0.5, 0.42)
    box('#d0457f', -0.55, 0.88, 0.42, 1.3, 0.12, 0.36)
    for x in (-2, -0.7, 0.7, 2):
        pend(x, 2.7, 2.5, 0.16, PAPER, '#fff6e0', 6, 1)
        spot(x, 2.7, 2.4, 34, '#fff0dc')
    light(0, 2.4, 3.25, 5, 4, 210, '#fff6f0')


def records():
    dk, or_ = wood('#7a4526', '#5f331b'), '#e8912a'
    shell(wood('#9a5a34', '#7f4726'), '#f0b03a', '#2b2030', '#d8662a', INKY)
    # the wall of sleeves facing out, the racks you flick through, a listening corner
    for j in range(4):
        z = 0.98 + j * 0.42
        box(dk, 0, 4.92, z - 0.03, 5.2, 0.12, 0.03)
        for i in range(14):
            sleeve(-2.42 + i * 0.372, 4.87, z, 0.34)
    text('RECORDS', -0.9, 4.93, 2.95, 0.42, mat('#ff4f3a', 5), bold=0.05)
    text('レコード買取', 1.6, 4.93, 2.92, 0.24, INKY, bold=0.04)
    for s in (-1, 1):
        for j in range(3):
            z = 1.35 + j * 0.42
            box(dk, s * 2.93, 2.9, z - 0.03, 0.12, 3.6, 0.03)
            for i in range(9):
                sleeve(s * 2.9, 1.35 + i * 0.385, z, 0.34, -s * math.pi / 2)
    for cx, cy in ((-1.55, 3.3), (0.0, 3.3), (1.55, 3.3), (-1.55, 1.9), (0.0, 1.9)):
        box(dk, cx, cy, 0, 1.36, 0.86, 0.5)
        box(dk, cx, cy - 0.42, 0.5, 1.36, 0.04, 0.2)
        for r in range(3):
            for k in range(4):
                sleeve(cx - 0.5 + k * 0.333, cy - 0.28 + r * 0.24 + R.uniform(-.02, .02), 0.52 + r * 0.05, 0.31)
        box(PAPER, cx, cy - 0.45, 0.24, 0.7, 0.012, 0.16)
        text(R.choice(['JAZZ', 'CITY POP', 'DUB', 'TECHNO', 'SOUL', 'ROCK']), cx, cy - 0.46, 0.32, 0.12, INKY, bold=0.04)
    # the counter with two turntables, amplifiers, big speakers in the window
    box('#c8402c', 1.7, 1.75, 0, 1.5, 0.6, 0.98)
    box(INKY, 1.7, 1.73, 0.98, 1.6, 0.72, 0.05)
    for a in (-0.4, 0.4):
        box('#c9ccd2', 1.7 + a, 1.7, 1.03, 0.62, 0.5, 0.08)
        cyl(INKY, 1.64 + a, 1.7, 1.11, 0.2, 0.02, 26)
        cyl(FLAME, 1.64 + a, 1.7, 1.13, 0.07, 0.006, 16)
        rod('#f0f0f0', (1.92 + a, 1.85, 1.16), (1.76 + a, 1.6, 1.15), 0.01)
    for s in (-1, 1):
        x = s * 2.45
        box(wood('#5a3420', '#40241a', 'z'), x, 0.65, 0, 0.72, 0.5, 1.5)
        box(INKY, x, 0.395, 0.06, 0.62, 0.02, 1.38)
        for z, r in ((0.4, 0.25), (0.95, 0.18), (1.28, 0.08)):
            ring('#c9ccd2', x, 0.38, z, r, 0.018, (math.pi / 2, 0, 0))
            lathe('#5a5866', x, 0.385, z, [(r, 0), (r * 0.3, 0.06)], 20, rot=(-math.pi / 2, 0, 0))
            ball(FLAME if r > 0.2 else '#c9ccd2', x, 0.4, z, r * 0.32)
    for i in range(5):  # sleeves standing in the window
        sleeve(-1.45 + i * 0.7, 0.55, 0.42, 0.42)
    box(dk, 0, 0.6, 0, 3.4, 0.5, 0.42)
    for r, c in ((0.62, INKY), (0.6, '#1c1a26'), (0.22, FLAME), (0.05, PAPER)):
        cyl(c, 2.1, 3.9 - (0.7 - r) * 0.02, 2.55, r, 0.02, 40, rot=(math.pi / 2, 0, 0))
    for r in (0.3, 0.38, 0.46, 0.54):
        ring('#4a4658', 2.1, 3.87, 2.55, r, 0.006, (math.pi / 2, 0, 0), 40)
    cord(2.1, 3.9, 3.1, 0.01)
    neon([(.42 * math.cos(a / 24 * math.tau) * 1.6, .42 * math.sin(a / 24 * math.tau) * 1.6) for a in range(25)], 2.1, 3.94, 2.55, '#ff5a1f', 1.0, 0.022)
    for x in (-2, -0.65, 0.65, 2):
        for y in (1.2, 3.0):
            rod(INKY, (x, y, H - 0.12), (x, y + 0.14, H - 0.24), 0.06, 12)
            ball(mat('#ffe8b8', 10), x, y + 0.15, H - 0.26, 0.045)
            spot(x, y + 0.2, H - 0.35, 42, '#ffdca0')
    light(0, 3.4, 3.2, 5, 2, 110, '#ffe4b8')
    light(0, 0.8, 3.2, 5, 1, 34, '#ffc890')


def flower(x, y, z, c, r=0.05):
    ball(c, x, y, z, r, 1, 1, 0.8)
    ball('#f6d850' if c != '#f3b52a' else '#7a4020', x, y - r * 0.5, z + r * 0.45, r * 0.4)


def florist():
    shell(mat('#b8b0a0', tex=('brick', '#938b7c', 2.2, 2.2, 2.2)), mat('#dfeadb', tex=('brick', '#c4d4c0', 3, 3, 9)), '#f0f2e8', '#e6eede', '#3a5a44')
    zinc = mat('#aab6ba', 0, 0.35, 0.6)
    gs = ['#2f7a48', '#3f9a56', '#24603e', '#6fb04a']
    pal = ['#f05a8a', '#f3b52a', '#fff4ec', '#e8302c', '#b070e0', '#ff8a3a', '#f7a8c0', '#5a80e8']

    def bucket(x, y, z, c, s=1.0, tall=0.42):
        cyl(R.choice([zinc, zinc, '#4a7a68', '#d8683a']), x, y, z, 0.12 * s, 0.3 * s, 16, 0.16 * s)
        for i in range(17):
            a, r = i * 2.4, 0.21 * s * math.sqrt(i / 17)
            px, py, pz = x + r * math.cos(a), y + r * math.sin(a), z + (0.3 + tall) * s - r * 0.5 + R.uniform(-.03, .03)
            if i % 3 == 0:
                rod('#3f8a4a', (x + r * 0.3 * math.cos(a), y + r * 0.3 * math.sin(a), z + 0.25 * s), (px, py, pz), 0.008, 5)
            flower(px, py, pz, c if i % 6 else '#fff4ec', 0.078 * s)
            if i % 2:
                ball(gs[i % 4], x + r * 1.15 * math.cos(a), y + r * 1.15 * math.sin(a), z + (0.3 + tall * 0.45) * s, 0.06 * s, 1, 1, 1.3)
    # steps of buckets climbing to the back wall, more in the window, plants hung overhead
    for j in range(4):
        box(wood('#a9835a', '#8f6b45'), -0.6, 4.75 - j * 0.46, 0, 4.6, 0.46, 1.36 - j * 0.38)
        for i in range(10):
            bucket(-2.66 + i * 0.455, 4.75 - j * 0.46, 1.36 - j * 0.38, pal[(i + j * 3) % 8], 0.85, 0.32)
    for i in range(8):
        bucket(-2.6 + i * 0.7 + (0.2 if i > 3 else 0), 0.6, 0, pal[(i * 3 + 1) % 8], 1.15, 0.4)
    for i in range(5):
        bucket(-2.35 + i * 0.62, 1.45, 0, pal[(i * 5 + 2) % 8], 1.1, 0.5)
    # the wrapping bench with ribbon and paper rolls, a painted sign, climbing green
    box(wood('#c9a070', '#b08758'), 2.0, 2.9, 0, 1.5, 0.7, 0.92)
    box('#3a5a44', 2.0, 2.53, 0.2, 1.3, 0.02, 0.5)
    text('はな', 2.0, 2.51, 0.45, 0.32, PAPER, bold=0.04)
    box(PAPER, 2.0, 2.86, 0.92, 1.6, 0.85, 0.04)
    for i in range(5):
        c = pal[i]
        rod(c, (2.62, 4.93, 1.3 + i * 0.2), (1.8, 4.93, 1.3 + i * 0.2), 0.05, 12)
        cyl(pal[(i + 3) % 8], 1.45 + i * 0.13, 3.1, 0.96, 0.055, 0.05, 14)
    # a bouquet on the bench
    slab('#f7d8e0', [(0, 0), (.24, .5), (-.24, .5)], 2.25, 2.7, 0.96, 0.1)
    for i in range(9):
        flower(2.25 + R.uniform(-.2, .2), 2.68, 1.48 + R.uniform(-.05, .1), pal[i % 8], 0.07)
    for i in range(9):
        x, y = -2.6 + i * 0.65, 0.9 + (i % 3) * 0.9
        cord(x, y, 2.75, 0.006)
        cyl('#d8683a', x, y, 2.56, 0.1, 0.18, 14, 0.14)
        for k in range(26):  # (a mop of leaves spilling over the rim)
            a, d = k * 2.4, k / 26
            o = slab(gs[k % 4], [(0, 0.09), (0.05, 0), (0, -0.13), (-0.05, 0)], x + (0.12 + 0.1 * math.sin(d * 3)) * math.cos(a), y + (0.12 + 0.1 * math.sin(d * 3)) * math.sin(a), 2.84 - d * 0.36, 0.012, a)
            o.scale = (1.5, 1.5, 1.5)
    for s in (-1, 1):
        for z in (1.35, 1.95):
            box(wood('#a9835a', '#8f6b45', 'y'), s * 2.84, 2.6, z, 0.3, 3.4, 0.035)
            for i in range(8):
                pot(s * 2.82, 1.1 + i * 0.44, z + 0.035, 0.8, R.choice(['#d8683a', PAPER, '#4a7a68']), i % 2)
    text('FLEUR FLOWER', -0.7, 4.92, 2.95, 0.34, '#e8302c', bold=0.04)
    for x in (-1.9, 0, 1.9):
        pend(x, 2.0, 2.45, 0.15, '#3a5a44', '#fff2cc', 7)
        spot(x, 2.0, 2.35, 48, '#fff0d0')
    light(0, 2.6, 3.25, 5, 4, 260, '#fdfff0')
    light(0, 0.6, 3.25, 5, 0.8, 40, '#fffbe8')


ROOMS = [ramen, izakaya, konbini, clothes, bar, cafe, pharmacy, arcade, bakery, salon, records, florist]
# how bright each one's picture comes out (the middle grey of a room aimed at): a bar is meant to be darker than a chemist's
FRONT = [190, 120, 330, 300, 80, 240, 380, 90, 420, 330, 260, 560]  # a lamp over the glass, on what stands in the window
KEY = [0.36, 0.29, 0.54, 0.47, 0.26, 0.4, 0.54, 0.32, 0.47, 0.47, 0.37, 0.46]


# ---------------------------------------------------------------- the camera and the pictures
def scene():
    global _m, _font
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _m, _font = {}, {}
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        P = bpy.context.preferences.addons['cycles'].preferences
        for t in ('OPTIX', 'CUDA', 'METAL', 'HIP'):
            try:
                P.compute_device_type = t
                P.get_devices()
                if any(d.type == t for d in P.devices):
                    for d in P.devices:
                        d.use = d.type == t
                    sc.cycles.device = 'GPU'
                    break
            except TypeError:
                continue
    except KeyError:
        pass
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.75, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.12
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location, cam.rotation_euler = (0, -EYE, EYEZ), (math.pi / 2, 0, 0)
    cam.data.sensor_width, cam.data.lens = 36, 36 * EYE / W
    cam.data.shift_y = (H / 2 - EYEZ) / W
    cam.data.clip_end = 50
    sc.render.resolution_x, sc.render.resolution_y = SIZE * 2, round(SIZE * 2 * H / W)
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    sc.view_settings.view_transform = 'Raw'
    return sc


def shot(sc, name):
    p = os.path.join(WORK, name + '.exr')
    sc.render.filepath = p
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(p)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    os.remove(p)
    return a.reshape(h, w, 4)[:, :, :3]


def probe(kind):
    """a material that paints what is where, instead of light: 'data' (depth, which object, glows), 'normal'"""
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    e, o = N.new('ShaderNodeEmission'), N.new('ShaderNodeOutputMaterial')
    L.new(e.outputs[0], o.inputs[0])
    g = N.new('ShaderNodeNewGeometry')
    if kind == 'normal':
        L.new(g.outputs['Normal'], e.inputs[0])
        return m
    s, c, i = N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeCombineXYZ'), N.new('ShaderNodeObjectInfo')
    L.new(g.outputs['Position'], s.inputs[0])
    L.new(s.outputs[1], c.inputs[0])
    L.new(i.outputs['Random'], c.inputs[1])
    L.new(i.outputs['Object Index'], c.inputs[2])
    L.new(c.outputs[0], e.inputs[0])
    return m


def render(i):
    global R
    R = random.Random(100 + i)
    sc = scene()
    ROOMS[i]()
    light(0, -0.5, 3.0, 5.5, 0.5, FRONT[i], '#fff2e0', (math.radians(62), 0, 0))
    print('room', i, ROOMS[i].__name__, len(bpy.data.objects), 'objects', flush=True)
    c = sc.cycles
    c.samples, c.use_denoising, c.max_bounces = SPP, True, 5
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    f = os.path.join(WORK, f'{i}.npz')
    lit = np.load(f)['lit'] if '--depth' in A else shot(sc, 'lit')
    c.samples, c.use_denoising, c.pixel_filter_type = 1, False, 'BOX'
    sc.render.filter_size = c.filter_width = 0.01
    vl = bpy.context.view_layer
    vl.material_override = probe('data')
    data = shot(sc, 'data')
    vl.material_override = probe('normal')
    nrm = shot(sc, 'nrm')
    vl.material_override = probe('data')
    for o in bpy.data.objects:
        o.hide_render = o.hide_render or 'cord' in o
    back = shot(sc, 'back')[..., 0]
    np.savez_compressed(f, lit=lit.astype(np.float16), data=data, back=back, nrm=nrm.astype(np.float16))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def paint(i):
    """the render turned into a painting: exposure, light in soft steps, colour, ink"""
    z = np.load(os.path.join(WORK, f'{i}.npz'))
    lit, data, nrm = z['lit'].astype(np.float32), z['data'], z['nrm'].astype(np.float32)
    dep, oid, glow = data[..., 0], data[..., 1], np.clip(data[..., 2], 0, 1)
    lum = lit @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    ref = np.exp(np.mean(np.log(lum[glow < 0.5] + 1e-3)))
    x = np.maximum(lit * (KEY[i] ** 2.2 / ref), 0)
    x = np.where(x > 0.6, 0.6 + 0.4 * (1 - np.exp(-(x - 0.6) / 0.4)), x)  # (lamps roll off instead of clipping to flat colour)
    d = np.clip(x, 0, 1) ** (1 / 2.2)
    l = np.maximum(d.max(-1), 1e-3)
    q = l * 7
    st = (np.floor(q) + smooth(0.3, 0.7, q - np.floor(q))) / 7
    d *= (1 + 0.6 * (st / l - 1))[..., None]
    g = d.mean(-1, keepdims=True)
    d = np.clip(g + (d - g) * 1.22, 0, 1)
    # ink: where the object, the depth or the way a face looks changes from one pixel to the next
    e = np.zeros_like(dep)
    for ax in (0, 1):
        s = lambda a: np.roll(a, -1, ax)
        k = np.maximum((np.abs(s(oid) - oid) > 1e-5) * smooth(0.004, 0.02, np.abs(s(dep) - dep)) * 0.75 + (np.abs(s(oid) - oid) > 1e-5) * 0.25, smooth(0.1, 0.25, np.abs(s(dep) - dep)))
        k = np.maximum(k, 0.6 * smooth(0.35, 0.7, 1 - (s(nrm) * nrm).sum(-1)))
        e = np.maximum(e, np.maximum(k, np.roll(k, 1, ax)))
    # (further back the line thins out, or a shelf of cans would be all ink)
    e *= (1 - 0.45 * np.clip(dep / D, 0, 1)) * (1 - 0.75 * glow)
    ink = np.array([0.13, 0.08, 0.17], np.float32)
    d = d * (1 - 0.8 * e[..., None]) + ink * 0.8 * e[..., None]
    h, w = dep.shape
    h2, w2 = h // 2, w // 2
    small = d[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2, 3).mean((1, 3))
    # depth: the nearer of each four (a thin thing in front keeps its place); 1 at the back wall
    dd = np.clip(z['back'][:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2).min((1, 3)) / D, 0, 1)
    gg = glow[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2).mean((1, 3))
    return small, np.stack([dd, gg, np.zeros_like(dd)], -1)


def save(a, path, q):
    h, w = a.shape[:2]
    im = bpy.data.images.new('out', w, h, alpha=False, is_data=True)
    p = np.ones((h, w, 4), np.float32)
    p[..., :3] = a
    im.pixels.foreach_set(p.ravel())
    im.file_format = 'WEBP'
    im.save(filepath=path, quality=q)
    bpy.data.images.remove(im)
    print(path, w, h, os.path.getsize(path) // 1024, 'KB', flush=True)


def shrink(a, n, how):
    h, w = a.shape[0] // n, a.shape[1] // n
    b = a[:h * n, :w * n].reshape(h, n, w, n, -1)
    return how(b, (1, 3))


os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
only = [int(v) for v in opt('--only', '').split(',') if v] if '--only' in A else range(12)
for i in only:
    render(i)
have = [i for i in range(12) if os.path.exists(os.path.join(WORK, f'{i}.npz'))]
th, tw = round(SIZE * H / W), SIZE
C, G = np.zeros((th * 3, tw * 4, 3), np.float32), np.zeros((th * 3, tw * 4, 3), np.float32)
G[..., 0] = 1
for i in have:
    a, b = paint(i)
    if a.shape[1] != tw:
        continue
    r, c = i // 4, i % 4
    n = min(th, a.shape[0])
    C[r * th:r * th + n, c * tw:(c + 1) * tw] = a[:n]
    G[r * th:r * th + n, c * tw:(c + 1) * tw] = b[:n]
save(C, os.path.join(OUT, 'rooms.webp'), 84)
save(G, os.path.join(OUT, 'rooms-data.webp'), 100)
save(shrink(C, 2, np.mean), os.path.join(OUT, 'rooms-s.webp'), 82)
save(shrink(G, 2, np.min), os.path.join(OUT, 'rooms-data-s.webp'), 100)
