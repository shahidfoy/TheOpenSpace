"""THE SHIBUYA KIT: what stands along the finished stretch from Hachiko up to the 109 (src/render/osm/heroStretch.js,
placed by src/data/heroStretch.js), built here from plain shapes and exported to public/models/shibuya_kit.glb.

Run:  blender --background --factory-startup --python blender/build_shibuya_kit.py -- public/models [preview_dir]

One family: features 15-30 % thicker than life, 1-3 cm chamfers, a small palette (ink, paper, burnt orange, warm greys,
and one loud colour a piece), its own corner shade baked into the vertex colours, and one picture (the print sheet) for
everything lettered or drawn: labels, banners, posters, wraps. The print sheet is drawn here too, from flat shapes and
the fonts Blender ships (Noto Sans CJK and Inter, SIL OFL 1.1). Every shop, drink and company on it is made up. MIT.

Unlike the street kit (build_street.py) each piece is one mesh with its colours and UVs kept, in two tiers:
`asset_<name>` up to 5k triangles, for close by, and `asset_<name>__lo` a few hundred, for further off. Materials: `K_`
painted, `T_` painted and tinted by the placing, `G_` lit at night.
Conventions as there: front = -Y, up = +Z (the game: front +Z, up +Y); a piece for a wall has its back at y = 0.
"""
import bpy
import math
import os
import random
import sys
import tempfile
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
WORK = PREVIEW or tempfile.mkdtemp(prefix='kit-')  # (not Blender's own: that goes at every reset)
os.makedirs(WORK, exist_ok=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import lin, preview, reset  # noqa: E402

INK, PAPER, ORANGE = '#1d1b26', '#f1ebdc', '#ff5a1f'
STEEL, GREY, DARK, CONC, WOOD = '#8f9aa3', '#b9bab6', '#3a3c47', '#bdb7aa', '#a8713f'
TEAL, MUSTARD, RED, PINK, CYAN, GREEN, NAVY = '#1f8a8c', '#f2b01e', '#d8322b', '#ff3f8e', '#35c4e8', '#2f9a5a', '#26356b'
GLASS, RUBBER = '#7fb0bd', '#24232b'
AMBER = '#ffb14d'  # what a lamp gives after dark


def rgb(c):
    if isinstance(c, str):
        return tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return c


# ================================================================ the print sheet
SW, SH, U = 2048, 1280, 64  # its size in pixels, and the unit cells are given in
SHEET, CELLS = [], {}       # shapes [(polygons, colour)] in pixels, y down; name → x, y, w, h
_font = {}


class Cell:
    """One drawing on the sheet, in its own pixels from its top left corner; everything is cut off at its edge."""

    def __init__(self, name, w, h, bg):
        self.w, self.h, self.name, self.ops = w * U, h * U, name, []
        self.rect(0, 0, self.w, self.h, bg)
        CELLS[name] = self

    def poly(self, pts, col):
        for axis, lim, sign in ((0, 0, 1), (0, self.w, -1), (1, 0, 1), (1, self.h, -1)):  # cut off at each edge in turn
            out = []
            for i, p in enumerate(pts):
                q = pts[i - 1]
                a, b = (q[axis] - lim) * sign, (p[axis] - lim) * sign
                if (a < 0) != (b < 0):
                    t = a / (a - b)
                    out.append((q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t))
                if b >= 0:
                    out.append(p)
            pts = out
            if len(pts) < 3:
                return self
        self.ops.append(('p', pts, col))
        return self

    def rect(self, x, y, w, h, col):
        return self.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col)

    def disc(self, x, y, r, col, n=40):
        return self.poly([(x + math.cos(i / n * 6.28319) * r, y + math.sin(i / n * 6.28319) * r) for i in range(n)], col)

    def arc(self, x, y, r, w, col, a0=0.0, a1=360.0, n=48):
        """part of a ring, w thick"""
        for i in range(n):
            a, b = math.radians(a0 + (a1 - a0) * i / n), math.radians(a0 + (a1 - a0) * (i + 1.04) / n)
            self.poly([(x + math.cos(t) * q, y + math.sin(t) * q) for t, q in ((a, r), (b, r), (b, r - w), (a, r - w))], col)
        return self

    def fall(self, x, w, col, y0=0, y1=None):
        """the falling line, 12 degrees off upright: x is where it is at the top"""
        y1 = self.h if y1 is None else y1
        k = math.tan(math.radians(12))
        return self.poly([(x, y0), (x + w, y0), (x + w - (y1 - y0) * k, y1), (x - (y1 - y0) * k, y1)], col)

    def slats(self, col, step, w, y0=0, y1=None):
        x = -step
        y1 = self.h if y1 is None else y1
        while x < self.w + (y1 - y0) * 0.22 + step:
            self.fall(x, w, col, y0, y1)
            x += step
        return self

    def text(self, s, x, y, size, col, font='jp', bold=0.02, spin=0, wide=None):
        """centred on x, y; size is its height in pixels; wide squeezes it into that many"""
        self.ops.append(('t', s, x, y, size, col, font, bold, spin, wide))
        return self

    def down(self, s, x, y0, y1, col, size=None, **k):
        """a column of characters, top to bottom"""
        step = (y1 - y0) / len(s)
        for i, ch in enumerate(s):
            if ch in 'ー〜':
                self.text(ch, x, y0 + step * (i + 0.5), size or step * 0.92, col, spin=90, **k)
            else:
                self.text(ch, x, y0 + step * (i + 0.5), size or step * 0.92, col, **k)
        return self


def hills(c, y, col, n=5, amp=10, w=2.5):
    """contour lines, as on a survey map"""
    for k in range(n):
        pts = [(x, y + k * amp * 1.5 + math.sin(x / c.w * 5 + k * 0.7) * amp + math.sin(x / c.w * 11 + k) * amp * 0.35) for x in range(-8, c.w + 16, 8)]
        for a, b in zip(pts, pts[1:]):
            c.poly([a, b, (b[0], b[1] + w), (a[0], a[1] + w)], col)


def draw_sheet():
    # banners on the lamps
    c = Cell('ban_a', 3, 8, INK)
    c.arc(170, -10, 120, 14, ORANGE, 60, 200).arc(170, -10, 150, 4, PAPER, 60, 200).fall(206, 26, ORANGE, 0, 512)
    c.down('道玄坂', 80, 130, 440, PAPER, 92, bold=0.035).text('DOGENZAKA', 66, 476, 24, PAPER, 'en', 0.01, 0, 104)
    c = Cell('ban_b', 3, 8, ORANGE)
    hills(c, 26, '#ff8a4d', 9, 9, 4)
    c.fall(250, 60, INK, 0, 512).down('渋谷', 84, 170, 400, PAPER, 100, bold=0.035).rect(20, 440, 100, 5, PAPER).text('SHIBUYA', 72, 470, 24, PAPER, 'en', 0.01)
    # shop flags
    for n, bg, fg, s in (('flag_a', '#e8412c', PAPER, 'らーめん'), ('flag_b', TEAL, PAPER, '営業中'), ('flag_c', MUSTARD, INK, '古着市')):
        c = Cell(n, 2, 6, bg)
        c.fall(150, 22, INK if n != 'flag_c' else RED).rect(0, 0, 128, 10, INK)
        c.down(s, 62, 34, 356, fg, 78 if len(s) < 4 else 72, bold=0.035)
    # the lit signs that stand out by the doors
    def stand(n, bg, fg, s, sub, pic):
        c = Cell(n, 3, 5, bg)
        pic(c)
        c.down(s, 96, 118, 262, fg, 66 if len(s) == 2 else 48, bold=0.03).rect(0, 274, 192, 46, fg).text(sub, 96, 297, 25, bg, 'jp', 0.02, 0, 172)
    stand('stand_a', '#fff3d2', '#7a2d14', '喫茶', '珈琲ソラ 2F', lambda c: (c.arc(96, 62, 36, 9, '#7a2d14'), c.disc(96, 62, 18, ORANGE), c.arc(140, 62, 18, 7, '#7a2d14', -90, 90)))
    stand('stand_b', NAVY, '#ffe6a0', '酒場', 'つきみ 地下1F', lambda c: (c.disc(96, 62, 40, '#ffe6a0'), c.disc(114, 50, 34, NAVY)))
    stand('stand_c', '#ff3f8e', '#fff3f0', '歌う', 'うたごや 24H', lambda c: [c.rect(28 + i * 20, 62 - h, 12, h * 2, '#fff3f0') for i, h in enumerate((10, 24, 38, 20, 42, 26, 12))])
    stand('stand_d', '#e9f3ee', '#1c6b55', '古着', 'ヨリミチ 3F', lambda c: (c.poly([(40, 36), (74, 24), (118, 24), (152, 36), (138, 66), (124, 60), (124, 100), (68, 100), (68, 60), (54, 66)], '#1c6b55'), c.fall(112, 9, ORANGE, 24, 100)))
    # posters
    c = Cell('ad_a', 4, 6, '#18b2b8')
    c.disc(128, 170, 104, '#ffd84a').arc(128, 170, 122, 6, PAPER)
    for i in range(12):
        c.poly([(128 + math.cos(i * 0.5236 + d) * r, 170 + math.sin(i * 0.5236 + d) * r) for d, r in ((-0.07, 126), (0.07, 126), (0, 190))], PAPER)
    c.poly([(92, 78), (164, 78), (172, 92), (172, 250), (164, 264), (92, 264), (84, 250), (84, 92)], INK).rect(90, 92, 76, 158, ORANGE).rect(94, 80, 68, 9, GREY)
    c.fall(172, 18, PAPER, 92, 250).down('ソラ', 122, 112, 232, PAPER, 52, bold=0.04)
    c.rect(0, 292, 256, 92, INK).text('そらソーダ', 128, 326, 46, PAPER, bold=0.03, wide=236).text('FALLS RIGHT THROUGH YOU', 128, 364, 15, '#ffd84a', 'en', 0.012, 0, 220)
    c = Cell('ad_b', 4, 6, '#2a1f4a')
    for i in range(9):
        c.arc(60, 330, 60 + i * 34, 15, (ORANGE, PINK, '#7b4bd0')[i % 3], -95, 5)
    c.disc(60, 330, 34, PAPER).rect(0, 0, 256, 100, '#2a1f4a').text('夜のラジオ', 128, 40, 46, PAPER, bold=0.03, wide=226).text('87.5', 200, 356, 38, PAPER, 'en', 0.02).text('NIGHT RADIO', 84, 80, 18, ORANGE, 'en', 0.01)
    c = Cell('ad_c', 4, 6, '#f7e9c4')
    c.disc(190, 96, 58, RED)
    for k in range(6):
        for i in range(-1, 6):
            for r, col in ((40, '#2a4f8c'), (28, '#f7e9c4'), (16, '#2a4f8c')):
                c.poly([(i * 60 + (k % 2) * 30 + math.cos(-t * 0.31416) * r, 262 + k * 22 + math.sin(-t * 0.31416) * r) for t in range(11)], col)
    c.down('湯', 70, 40, 160, INK, 116, bold=0.035).text('さかの湯', 80, 190, 34, INK, bold=0.03).text('朝6時から', 80, 222, 22, RED, bold=0.02)
    # the district's map
    c = Cell('map', 4, 5, PAPER)
    for a, b, w in (((-10, 210), (270, 120), 26), ((128, 340), (150, -10), 22), ((-10, 60), (150, 175), 15), ((140, 165), (270, 250), 18), ((60, 330), (30, -10), 9), ((200, 330), (225, -10), 9)):
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized() * w / 2
        c.poly([(a[0] - d.y, a[1] + d.x), (b[0] - d.y, b[1] + d.x), (b[0] + d.y, b[1] - d.x), (a[0] + d.y, a[1] - d.x)], '#c9c0ac')
    c.rect(168, 60, 60, 44, '#a9cdb0').rect(180, 200, 60, 90, '#9fb6d0').arc(140, 165, 34, 6, ORANGE).disc(140, 165, 13, ORANGE)
    c.rect(0, 0, 256, 44, INK).text('現在地  YOU ARE HERE', 128, 22, 21, PAPER, bold=0.015, wide=236).rect(0, 292, 256, 28, ORANGE).text('渋谷駅前', 128, 306, 20, PAPER, bold=0.02)
    c = Cell('times', 3, 4, PAPER)
    c.rect(0, 0, 192, 40, TEAL).text('のりば', 60, 20, 26, PAPER, bold=0.02).disc(164, 20, 15, PAPER).text('3', 164, 20, 24, TEAL, 'en', 0.02)
    for r in range(9):
        c.rect(10, 50 + r * 22, 22, 17, INK if r % 2 else TEAL)
        for k in range(6):
            if (r * 7 + k * 5) % 6 < 5:
                c.rect(42 + k * 24, 54 + r * 22, 16, 9, '#5f5c66')
    # wraps for the roadside cabinets
    c = Cell('wrap_a', 5, 5, PINK)
    c.slats('#ff6aa8', 44, 22).disc(230, 90, 62, '#ffe14d').poly([(-10, 330), (60, 190), (110, 236), (180, 130), (250, 226), (330, 160), (330, 330)], INK).poly([(-10, 330), (70, 240), (130, 280), (200, 220), (330, 300), (330, 330)], CYAN)
    c.text('落書禁止', 92, 40, 40, PAPER, bold=0.03)
    c = Cell('wrap_b', 5, 5, CYAN)
    for i in range(6):
        c.arc(320, 320, 60 + i * 56, 28, (PAPER, INK, ORANGE)[i % 3], 175, 275)
    c.disc(82, 84, 72, PAPER).text('坂', 82, 84, 100, INK, bold=0.04)
    # shutters: the slats are painted in, so a flat panel reads as a shutter from a step away
    def ribs(c, light, dark):
        for y in range(0, c.h, 16):
            c.rect(0, y + 11, c.w, 5, dark).rect(0, y, c.w, 2, light)
    c = Cell('shut_a', 7, 5, '#d9d2c2')
    ribs(c, '#efe8d8', '#a39c90')
    c.disc(330, 130, 86, ORANGE).fall(300, 40, INK, 0, 320).poly([(-10, 330), (-10, 210), (80, 160), (150, 220), (240, 150), (330, 240), (460, 190), (460, 330)], '#2b6f8a')
    for i in range(3):
        c.arc(90 + i * 130, 330, 62, 14, PAPER, 180, 360)
    for y in range(0, c.h, 16):
        c.rect(0, y + 12, c.w, 3, '#4b4450' if y > 200 else '#8d8078')
    c.text('本日休業', 112, 66, 50, INK, bold=0.035)
    c = Cell('shut_b', 7, 5, '#5f7f86')
    ribs(c, '#7d9ca2', '#46616a')
    c.rect(60, 90, 84, 116, PAPER).text('貸店舗', 102, 124, 26, RED, bold=0.03).rect(74, 150, 56, 5, INK).rect(74, 164, 56, 5, INK).rect(74, 178, 36, 5, INK)
    c.poly([(210, 118), (262, 108), (268, 150), (216, 160)], MUSTARD).disc(300, 170, 24, PINK).text('渦', 300, 170, 30, PAPER, bold=0.03).poly([(330, 90), (400, 98), (396, 128), (326, 120)], INK).text('UZU', 363, 109, 22, CYAN, 'en', 0.02, -6)
    # rail cloths, stall cloths, boards
    c = Cell('cloth_a', 8, 2, PAPER)
    c.rect(0, 0, 512, 12, ORANGE).rect(0, 116, 512, 12, ORANGE).text('歩道は ゆっくり', 226, 64, 64, INK, bold=0.03, wide=360).fall(500, 40, ORANGE).fall(446, 10, ORANGE)
    c = Cell('cloth_b', 8, 2, TEAL)
    hills(c, 4, '#38a5a4', 9, 8, 3)
    c.text('坂の上まで 商店街', 256, 64, 56, PAPER, bold=0.03, wide=430)
    c = Cell('stall', 6, 2, RED)
    c.rect(0, 0, 384, 8, INK).rect(0, 120, 384, 8, INK).text('中華そば', 192, 64, 84, PAPER, bold=0.04, wide=330)
    c = Cell('works', 4, 3, '#ffb21a')
    c.rect(0, 0, 256, 52, INK).text('工事中', 128, 26, 42, '#ffb21a', bold=0.03).text('ご迷惑を おかけします', 128, 84, 22, INK, bold=0.02, wide=232).rect(16, 104, 224, 4, INK)
    c.text('舗装の補修  12月末まで', 128, 128, 19, INK, bold=0.015, wide=224).rect(0, 154, 256, 38, PAPER).text('カルガモ道路', 128, 173, 22, INK, bold=0.02)
    c = Cell('slant', 6, 1, PAPER)
    c.slats(ORANGE, 48, 24)
    for n, s, e, bg in (('way_a', 'ハチ公前広場', 'HACHIKO SQ.', INK), ('way_b', 'センター街', 'CENTER GAI', ORANGE), ('way_c', '道玄坂上', 'DOGENZAKA-UE', TEAL)):
        c = Cell(n, 5, 1, bg)
        c.text(s, 116, 22, 34, PAPER, bold=0.02, wide=196).text(e, 116, 50, 14, PAPER, 'en', 0.005).text({'way_a': '60m', 'way_b': '40m', 'way_c': '180m'}[n], 272, 32, 26, PAPER, 'en', 0.01)
    # a drinks machine's window: three shelves of its own brands
    c = Cell('drinks', 4, 4, '#c3d3dc')
    cols = (ORANGE, TEAL, INK, MUSTARD, RED, GREEN, '#6a4fc0', PAPER)
    for r in range(3):
        y = 72 + r * 84  # (the shelf: what stands on it, its edge, a button for each)
        c.rect(0, y - 72, 256, 5, PAPER).rect(0, y, 256, 12, '#4a5361')
        for k in range(6):
            x, col, tall = 23 + k * 42, cols[(r * 3 + k * 5) % 8], (r + k // 2) % 3
            top = y - (44 if tall else 40)
            c.poly([(x - 14, y), (x - 14, top), (x - (5 if tall else 11), top - (12 if tall else 4)), (x + (5 if tall else 11), top - (12 if tall else 4)), (x + 14, top), (x + 14, y)], col)
            c.rect(x - 14, y - 27, 28, 12, PAPER if col != PAPER else ORANGE).disc(x, y - 21, 4, INK, 12).rect(x + 8, top + 1, 3, 40 if tall else 36, '#ffffff')
            if tall:
                c.rect(x - 6, top - 18, 12, 7, INK if col != INK else ORANGE)
            c.rect(x - 11, y + 3, 22, 6, (GREEN, RED, '#2f6fd0')[(r + k) % 3])
    c = Cell('uzu', 4, 1, INK)
    c.arc(30, 32, 22, 6, CYAN, 0, 300).arc(30, 32, 11, 5, ORANGE, 120, 420).text('UZU', 116, 32, 46, PAPER, 'en', 0.03).text('渦', 208, 32, 44, CYAN, bold=0.03)
    # small print
    c = Cell('volt', 2, 2, '#ffcf1f')
    c.poly([(70, 12), (34, 62), (60, 62), (48, 92), (92, 46), (66, 46), (84, 12)], INK).rect(0, 98, 128, 30, INK).text('高電圧', 64, 113, 24, '#ffcf1f', bold=0.02)
    c = Cell('fan', 2, 2, '#4a4e58')
    for r in (60, 48, 36, 24, 12):
        c.arc(64, 64, r, 4.5, '#cfd3d3')
    for a in range(8):
        c.poly([(64 + math.cos(a * 0.7854 + d) * r, 64 + math.sin(a * 0.7854 + d) * r) for d, r in ((-0.6, 5), (-0.035, 60), (0.035, 60), (0.6, 5))], '#cfd3d3')
    c.disc(64, 64, 10, '#cfd3d3')
    c = Cell('vent', 2, 2, '#8d928f')
    for y in range(8, 124, 15):
        c.rect(8, y, 112, 8, '#3d4048')
    c = Cell('mesh', 2, 2, '#2b2a33')
    for k in range(-8, 16):
        c.poly([(k * 16, 0), (k * 16 + 4, 0), (k * 16 + 132, 128), (k * 16 + 128, 128)], '#8b97a0').poly([(k * 16, 128), (k * 16 + 4, 128), (k * 16 + 132, 0), (k * 16 + 128, 0)], '#8b97a0')
    c = Cell('phone', 3, 1, '#2f9a5a')
    c.text('公衆電話', 96, 32, 38, PAPER, bold=0.025, wide=172)
    c = Cell('keys', 2, 2, '#1f7a46')
    for i in range(12):
        c.rect(18 + (i % 3) * 32, 10 + (i // 3) * 28, 26, 21, PAPER)
    for i, (n, s, col) in enumerate((('bin_a', 'かん', ORANGE), ('bin_b', 'びん', TEAL), ('bin_c', 'もえる', MUSTARD))):
        c = Cell(n, 2, 1, col)
        c.text(s, 64, 32, 36, PAPER if i < 2 else INK, bold=0.025, wide=110)
    c = Cell('stop', 2, 2, PAPER)
    c.disc(64, 64, 62, TEAL).disc(64, 64, 50, PAPER).text('バス', 64, 50, 36, TEAL, bold=0.03).text('BUS', 64, 86, 24, TEAL, 'en', 0.02)
    c = Cell('beer', 3, 1, MUSTARD)
    c.text('くじら麦酒', 96, 32, 30, RED, bold=0.03, wide=176)
    c = Cell('parcel', 3, 2, PAPER)
    c.rect(0, 88, 192, 40, ORANGE).text('とどけ丸', 96, 44, 46, INK, bold=0.035, wide=170).fall(172, 14, INK, 88, 128)
    c = Cell('menu', 4, 1, '#f4e2b4')
    for i, s in enumerate(('醤油', '味噌', '塩', '餃子', 'ビール')):
        c.rect(4 + i * 50, 3, 46, 58, PAPER).rect(4 + i * 50, 3, 46, 6, RED).text(s, 27 + i * 50, 36, 24, INK, bold=0.02, wide=40)
    c = Cell('lantern', 2, 2, '#ff4a24')
    c.rect(0, 0, 128, 14, INK).rect(0, 114, 128, 14, INK).text('麺', 64, 64, 84, PAPER, bold=0.04)
    c = Cell('share', 3, 1, CYAN)
    c.text('KOROGARI', 96, 32, 28, INK, 'en', 0.03, 0, 168)
    c = Cell('white', 1, 1, '#ffffff')
    # the streets off the crossing, each with a hand of its own
    c = Cell('spine', 1, 8, INK)
    c.fall(120, 16, ORANGE).down('ここは渋谷', 32, 70, 440, PAPER, 40, bold=0.03)
    c = Cell('gate', 10, 2, PINK)
    c.slats('#ff5c9f', 64, 30).rect(0, 0, 640, 9, '#e09a1e').rect(0, 119, 640, 9, '#e09a1e')  # (a deep yellow: it is lit from behind, and a pale one blazes)
    c.text('センター街', 302, 66, 88, INK, bold=0.13, wide=440).text('センター街', 300, 62, 84, '#fffdf4', bold=0.05, wide=425).disc(566, 64, 40, '#e8a824').text('渋', 566, 64, 54, INK, bold=0.04).disc(44, 64, 26, '#e8a824').arc(44, 64, 40, 6, PAPER, 200, 520)
    c = Cell('under', 8, 1, INK)
    c.rect(0, 0, 512, 5, CYAN).text('地下鉄入口', 150, 34, 40, PAPER, bold=0.04).text('TO THE TRAINS', 372, 34, 30, CYAN, 'en', 0.03)
    c = Cell('gacha', 2, 3, PAPER)
    c.rect(0, 0, 128, 96, '#bfe0ea')
    R = random.Random(3)
    for i in range(30):
        x, y = 12 + (i % 6) * 21 + R.random() * 4, 88 - (i // 6) * 17 - R.random() * 5
        c.disc(x, y, 10.5, (PINK, MUSTARD, CYAN, GREEN, ORANGE, '#7b4bd0')[R.randrange(6)], 14).poly([(x - 10, y), (x + 10, y), (x + 7, y + 7), (x, y + 10), (x - 7, y + 7)], PAPER)
    c.rect(0, 94, 128, 26, ORANGE).text('ガチャ', 64, 107, 22, PAPER, bold=0.03).disc(44, 150, 21, INK).disc(44, 150, 15, STEEL).rect(26, 146, 36, 8, INK).rect(84, 132, 30, 40, INK).text('300', 99, 184, 14, INK, 'en', 0.02)
    c = Cell('chochin', 2, 3, '#ff7a2a')
    for y in range(20, 180, 14):
        c.rect(0, y, 128, 3, '#e05a14')
    c.rect(0, 0, 128, 14, INK).rect(0, 178, 128, 14, INK).down('道玄坂', 64, 20, 174, INK, 46, bold=0.04)
    c = Cell('live', 4, 6, INK)
    for i in range(7):
        c.poly([(128, 210), (128 + math.cos(i * 0.9 - 0.2) * 330, 210 + math.sin(i * 0.9 - 0.2) * 330), (128 + math.cos(i * 0.9 + 0.12) * 330, 210 + math.sin(i * 0.9 + 0.12) * 330)], (CYAN, ORANGE, '#7b4bd0')[i % 3])
    c.disc(128, 210, 74, PAPER).disc(128, 210, 66, INK).disc(128, 210, 22, ORANGE).arc(128, 210, 50, 3, '#5f5c66').arc(128, 210, 38, 3, '#5f5c66')
    c.rect(0, 0, 256, 84, INK).text('坂の上音頭', 128, 42, 46, PAPER, bold=0.035, wide=230).rect(0, 326, 256, 58, ORANGE).text('今夜 25時  B2F', 128, 355, 28, INK, bold=0.03, wide=226)
    c = Cell('tile', 5, 4, '#f3e6cc')
    for i in range(10):
        for y in (0, 224):
            c.poly([(i * 32, y + 16), (i * 32 + 16, y), (i * 32 + 32, y + 16), (i * 32 + 16, y + 32)], ('#1f5fa8', '#d8752b')[i % 2])
    for i in range(8):
        for x in (0, 288):
            c.poly([(x, i * 32 + 16), (x + 16, i * 32), (x + 32, i * 32 + 16), (x + 16, i * 32 + 32)], ('#d8752b', '#1f5fa8')[i % 2])
    c.text('スペイン坂', 160, 96, 48, '#1f5fa8', bold=0.035, wide=226).text('SPAIN-ZAKA', 160, 146, 22, '#b4532a', 'en', 0.015).arc(160, 210, 46, 5, '#d8752b', 200, 340)
    c = Cell('park', 4, 2, '#1d6f8a')
    hills(c, 10, '#2f8aa5', 7, 9, 3)
    c.text('みやした', 128, 50, 48, PAPER, bold=0.035, wide=200).text('ROOFTOP PARK', 128, 96, 19, '#ffe14d', 'en', 0.012)


def pack():
    """the biggest first, each in the first free place of the sheet"""
    GW, GH = SW // U, SH // U
    taken = [[False] * GW for _ in range(GH)]
    for c in sorted(CELLS.values(), key=lambda c: (-min(c.w, c.h), -c.w * c.h)):
        w, h = c.w // U, c.h // U
        spot = next(((x, y) for y in range(GH - h + 1) for x in range(GW - w + 1) if not any(taken[y + j][x + i] for j in range(h) for i in range(w))), None)
        assert spot, f'the sheet is full at {c.name}'
        for j in range(h):
            for i in range(w):
                taken[spot[1] + j][spot[0] + i] = True
        c.x, c.y = spot[0] * U, spot[1] * U
    print('sheet used', sum(map(sum, taken)), 'of', GW * GH)


def print_sheet(path):
    """the sheet as a picture: every shape flat on a plane, a hair over the one before, seen from straight above"""
    reset()
    sc = bpy.context.scene
    fd = os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts')
    fonts = {'jp': bpy.data.fonts.load(os.path.join(fd, 'Noto Sans CJK Regular.woff2')), 'en': bpy.data.fonts.load(os.path.join(fd, 'Inter.woff2'))}
    mats = {}

    def flat(col):
        col = rgb(col)
        if col not in mats:
            m = bpy.data.materials.new('f')
            m.diffuse_color = lin(col) + (1,)
            mats[col] = m
        return mats[col]
    z = 0.0
    for c in CELLS.values():
        for op in c.ops:
            z += 0.004
            if op[0] == 'p':
                me = bpy.data.meshes.new('s')
                me.from_pydata([((c.x + p[0]), -(c.y + p[1]), z) for p in op[1]], [], [list(range(len(op[1])))[::-1]])
                me.materials.append(flat(op[2]))
                sc.collection.objects.link(bpy.data.objects.new('s', me))
            else:
                _, s, x, y, size, col, font, bold, spin, wide = op
                cu = bpy.data.curves.new('t', 'FONT')
                cu.body, cu.font, cu.align_x, cu.align_y = s, fonts[font], 'CENTER', 'CENTER'
                cu.size = size * (1.85 if font == 'jp' else 1.0)  # (the CJK font's em is nearly twice its characters)
                cu.offset, cu.resolution_u = bold * size * (0.55 if font == 'jp' else 1.0), 3
                cu.materials.append(flat(col))
                o = bpy.data.objects.new('t', cu)
                sc.collection.objects.link(o)
                bpy.context.view_layer.update()
                bb = [Vector(v) for v in o.bound_box]
                x0, x1, y0, y1 = min(v.x for v in bb), max(v.x for v in bb), min(v.y for v in bb), max(v.y for v in bb)
                k = min(1.0, wide / (x1 - x0)) if wide and x1 > x0 else 1.0
                R = Matrix.Rotation(-math.radians(spin), 4, 'Z')
                off = R @ Vector((-(x0 + x1) / 2 * k, -(y0 + y1) / 2, 0))
                o.matrix_world = Matrix.Translation((c.x + x + off.x, -(c.y + y) + off.y, z)) @ R @ Matrix.Diagonal((k, 1, 1, 1))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale, cam.data.clip_end = 'ORTHO', SW, 1000
    cam.location = (SW / 2, -SH / 2, 100 + z)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_shadows, sh.show_cavity, sh.show_object_outline = 'FLAT', 'MATERIAL', False, False, False
    sc.display.render_aa = '16'
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = SW, SH, 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


# ================================================================ shapes
class Piece:
    """What one piece is made of, for one tier: lo leaves out chamfers and whatever is marked fine."""

    def __init__(self, lo):
        self.lo, self.parts = lo, []
        self.M = Matrix()

    def add(self, V, F, col, kind='K', smooth=False, uv=None):
        self.parts.append(([self.M @ Vector(v) for v in V], F, rgb(col), kind, smooth, uv))

    def at(self, loc=(0, 0, 0), rot=(0, 0, 0)):
        """what is added next stands here (degrees); at() alone puts it back"""
        self.M = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        return self

    def box(self, col, size, loc, bevel=0.015, kind='K', fine=False, rot=None):
        if self.lo and fine:
            return
        x, y, z = (s / 2 for s in size)
        b = 0 if self.lo and bevel < 0.05 else min(bevel, x * 0.49, y * 0.49, z * 0.49)
        T = Matrix.Translation(loc)
        if rot:
            T = T @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        V, F = [], []

        def face(*p):
            n = (Vector(p[1]) - Vector(p[0])).cross(Vector(p[2]) - Vector(p[0]))
            p = p if n.dot(sum((Vector(q) for q in p), Vector())) > 0 else p[::-1]
            F.append(list(range(len(V), len(V) + len(p))))
            V.extend(T @ Vector(q) for q in p)
        S = (-1, 1)
        for s in S:
            face((s * x, -y + b, -z + b), (s * x, y - b, -z + b), (s * x, y - b, z - b), (s * x, -y + b, z - b))
            face((-x + b, s * y, -z + b), (x - b, s * y, -z + b), (x - b, s * y, z - b), (-x + b, s * y, z - b))
            face((-x + b, -y + b, s * z), (x - b, -y + b, s * z), (x - b, y - b, s * z), (-x + b, y - b, s * z))
        if b:
            for s in S:
                for t in S:
                    face((s * x, t * (y - b), -z + b), (s * (x - b), t * y, -z + b), (s * (x - b), t * y, z - b), (s * x, t * (y - b), z - b))
                    face((s * x, -y + b, t * (z - b)), (s * (x - b), -y + b, t * z), (s * (x - b), y - b, t * z), (s * x, y - b, t * (z - b)))
                    face((-x + b, s * y, t * (z - b)), (-x + b, s * (y - b), t * z), (x - b, s * (y - b), t * z), (x - b, s * y, t * (z - b)))
                    for r in S:
                        face((s * x, t * (y - b), r * (z - b)), (s * (x - b), t * y, r * (z - b)), (s * (x - b), t * (y - b), r * z))
        self.add(V, F, col, kind)

    def lathe(self, col, prof, loc=(0, 0, 0), n=16, kind='K', fine=False, rot=None, smooth=True):
        """a turned shape: prof is [(radius, height), ...] from the bottom up"""
        if self.lo and fine:
            return
        n = max(6, n // 2) if self.lo else n
        if self.lo and len(prof) > 4:
            prof = [prof[0]] + prof[1:-1:2] + [prof[-1]]
        T = Matrix.Translation(loc)
        if rot:
            T = T @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
            V = [T @ Vector((math.cos(i / n * 6.283185) * r, math.sin(i / n * 6.283185) * r, h)) for r, h in ((r0, h0), (r1, h1)) for i in range(n)]
            F = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
            if r0 < 1e-5:
                F = [[i, n + (i + 1) % n, n + i] for i in range(n)]
            elif r1 < 1e-5:
                F = [[i, (i + 1) % n, n + i] for i in range(n)]
            self.add(V, F, col, kind, smooth and abs(h1 - h0) > 1e-5)

    def cyl(self, col, r, h, loc, n=16, r2=None, bevel=0.01, rot=None, kind='K', fine=False):
        """upright from loc; bevelled rims"""
        r2 = r if r2 is None else r2
        b = 0 if self.lo else min(bevel, r * 0.45, r2 * 0.45, h * 0.45)
        p = [(0, 0), (r - b, 0), (r, b), (r2, h - b), (r2 - b, h), (0, h)] if b else [(0, 0), (r, 0), (r2, h), (0, h)]
        lo, self.lo = self.lo, False  # (its own thinning out, not the profile's)
        if lo and fine:
            self.lo = lo
            return
        self.lathe(col, p, loc, max(6, n // 2) if lo else n, kind, False, rot)
        self.lo = lo

    def tube(self, col, pts, r, n=8, fine=False, kind='K'):
        """a pipe through the points, mitred at its bends"""
        if self.lo and fine:
            return
        n = 4 if self.lo else n
        P = [Vector(p) for p in pts]
        side = None
        rings = []
        for i, p in enumerate(P):
            a = (p - P[i - 1]).normalized() if i else None
            b = (P[i + 1] - p).normalized() if i < len(P) - 1 else None
            t = (a + b).normalized() if a and b else (a or b)
            if side is None:
                side = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
            side = (side - t * side.dot(t)).normalized()
            up = t.cross(side)
            k = 1 / max(0.5, a.dot(t)) if a and b else 1
            rings.append([p + (side * math.cos(q) + up * math.sin(q)) * r * k for q in (j / n * 6.283185 + 0.7854 for j in range(n))])
        for A, B in zip(rings, rings[1:]):
            self.add(A + B, [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], col, kind, n > 4)
        if not fine:
            self.add(rings[0], [list(range(n))[::-1]], col, kind)
            self.add(rings[-1], [list(range(n))], col, kind)

    def ring(self, col, R, r, loc, rot=(0, 0, 0), maj=20, mn=6, fine=False):
        if self.lo and fine:
            return
        if self.lo:
            maj, mn = max(8, maj // 2), 3
        T = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        V = [T @ Vector((math.cos(a) * (R + math.cos(b) * r), math.sin(a) * (R + math.cos(b) * r), math.sin(b) * r)) for a in (i / maj * 6.283185 for i in range(maj)) for b in (j / mn * 6.283185 for j in range(mn))]
        self.add(V, [[i * mn + j, ((i + 1) % maj) * mn + j, ((i + 1) % maj) * mn + (j + 1) % mn, i * mn + (j + 1) % mn] for i in range(maj) for j in range(mn)], col, 'K', True)

    def slab(self, col, pts, y0, y1, kind='K', fine=False, axis='y'):
        """a flat outline [(x, z)...] with thickness from y0 to y1 (axis 'x': [(y, z)...] between two x)"""
        if self.lo and fine:
            return
        P = (lambda a, d, h: (a, d, h)) if axis == 'y' else (lambda a, d, h: (d, a, h))
        area = sum(pts[i - 1][0] * p[1] - p[0] * pts[i - 1][1] for i, p in enumerate(pts))
        if (area < 0) == (axis == 'y'):
            pts = pts[::-1]
        n = len(pts)
        self.add([P(a, y0, h) for a, h in pts], [list(range(n))], col, kind)
        self.add([P(a, y1, h) for a, h in pts], [list(range(n))[::-1]], col, kind)
        for i in range(n):
            a, b = pts[i - 1], pts[i]
            self.add([P(a[0], y0, a[1]), P(a[0], y1, a[1]), P(b[0], y1, b[1]), P(b[0], y0, b[1])], [[0, 1, 2, 3]], col, kind)

    def print(self, cell, w, h, loc, rot=(0, 0, 0), kind='K', fine=False, part=(0, 0, 1, 1), bow=0.0, n=1, tint='#ffffff'):
        """a picture from the sheet, w by h, its middle at loc, facing -Y (turned by rot); part: the piece of it shown;
        bow: bent out in the middle, in n strips"""
        if self.lo and fine:
            return
        c, e = CELLS[cell], 2.0
        u0, u1, v0, v1 = c.x + e + part[0] * (c.w - 2 * e), c.x + e + part[2] * (c.w - 2 * e), c.y + e + part[1] * (c.h - 2 * e), c.y + e + part[3] * (c.h - 2 * e)
        T = Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        for i in range(n):
            a, b = i / n, (i + 1) / n
            f = lambda t: -bow * math.sin(t * math.pi)
            V = [T @ Vector(p) for p in ((w * (a - 0.5), f(a), -h / 2), (w * (b - 0.5), f(b), -h / 2), (w * (b - 0.5), f(b), h / 2), (w * (a - 0.5), f(a), h / 2))]
            uv = [((u0 + (u1 - u0) * q) / SW, 1 - v / SH) for q, v in ((a, v1), (b, v1), (b, v0), (a, v0))]
            self.add(V, [[0, 1, 2, 3]], tint, kind, False, uv)


# ================================================================ the pieces
PIECES = {}


def piece(name, wall=False):
    def reg(f):
        PIECES[name] = (f, wall)
        return f
    return reg


def print2(p, cell, w, h, loc, t=0.03, **k):
    """printed on both sides"""
    p.print(cell, w, h, (loc[0], loc[1] - t, loc[2]), **k)
    p.print(cell, w, h, (loc[0], loc[1] + t, loc[2]), (0, 0, 180), **k)


@piece('lamp')
def lamp(p):
    """the avenue's lamp: a stout ink post, two lit heads on swept arms, two banners; the big head over the road (front)"""
    p.lathe(INK, [(0.3, 0), (0.3, 0.1), (0.21, 0.16), (0.19, 0.95), (0.23, 1.0), (0.23, 1.1), (0.13, 1.16)], n=12)
    p.lathe(INK, [(0.125, 1.1), (0.085, 7.3), (0, 7.32)], n=12)
    p.lathe(ORANGE, [(0.15, 1.16), (0.15, 1.42), (0.12, 1.44)], n=12)
    p.lathe(ORANGE, [(0.14, 5.12), (0.14, 5.24), (0.1, 5.26)], n=12, fine=True)
    p.box(DARK, (0.17, 0.05, 0.34), (0, -0.19, 0.55), 0.01, fine=True)
    for s, L, z in ((-1, 1.75, 7.05), (1, 0.95, 5.9)):
        p.tube(INK, [(0, 0, z - 0.75), (0, s * L * 0.42, z - 0.1), (0, s * L * 0.72, z)], 0.055)
        p.slab(INK, [(s * L * 0.6, z + 0.1), (s * L * 0.68, z + 0.17), (s * (L + 0.28), z + 0.12), (s * (L + 0.36), z), (s * L * 0.6, z - 0.03)], -0.17, 0.17, axis='x')
        p.slab(ORANGE, [(s * (L + 0.22), z + 0.15), (s * (L + 0.29), z + 0.14), (s * (L + 0.37), z + 0.01), (s * (L + 0.3), z + 0.01)], -0.176, 0.176, fine=True, axis='x')
        # (a deep amber glass under the head, seen from the side as well as from below: a thin white plate looked pale)
        y0, y1 = L * 0.64, L + 0.26
        p.slab(AMBER, [(s * y0, z - 0.02), (s * y1, z + 0.005), (s * (y1 - 0.1), z - 0.13), (s * (y0 + 0.12), z - 0.15)], -0.135, 0.135, 'G', axis='x')
        p.box('#fff0cf', (0.12, (y1 - y0) * 0.5, 0.012), (0, s * (y0 + y1) / 2, z - 0.147), 0, 'G')
    for s, cell in ((-1, 'ban_a'), (1, 'ban_b')):
        x = s * 0.47
        for z in (3.02, 5.0):
            p.tube(DARK, [(0, 0, z), (s * 0.82, 0, z)], 0.024, 6)
        p.lathe(ORANGE, [(0.04, -0.04), (0.04, 0.04), (0, 0.04)], (s * 0.82, 0, 5.0), 8, fine=True)
        p.box(PAPER, (0.68, 0.028, 1.88), (x, 0, 4.01), 0.0)
        print2(p, cell, 0.66, 1.86, (x, 0, 4.01), 0.022)


@piece('shelter')
def shelter(p):
    """the bus stop's roof: its open side is the front; a lit poster at one end, a bench, the times"""
    W = 3.7
    for x in (-W / 2 + 0.1, W / 2 - 0.1):
        p.box(INK, (0.14, 0.14, 2.5), (x, 0.42, 1.25), 0.02)
        p.box(ORANGE, (0.18, 0.18, 0.2), (x, 0.42, 0.1), 0.02)
    p.slab(PAPER, [(0.62, 2.5), (0.62, 2.62), (-0.72, 2.84), (-0.82, 2.8), (-0.82, 2.7)], -W / 2, W / 2, axis='x')
    p.slab(ORANGE, [(-0.76, 2.7), (-0.835, 2.71), (-0.835, 2.79), (-0.76, 2.84)], -W / 2 - 0.02, W / 2 + 0.02, axis='x')
    p.box('#fff3d8', (W - 0.7, 0.12, 0.035), (0, 0.05, 2.555), 0, 'G', rot=(-9, 0, 0))
    # glass at the back, in a frame of three: with a printed band, so nobody walks into it
    for i in range(3):
        x = (i - 1) * 1.13
        p.box(DARK, (1.12, 0.06, 0.07), (x, 0.44, 0.34), 0.01)
        p.box(DARK, (1.12, 0.06, 0.07), (x, 0.44, 2.28), 0.01)
        # (nothing is painted where the glass is: a flat pane of any colour read as a board. Its cut edge, two glints on
        # the falling line and the printed band say it is there)
        for e in (-0.53, 0.53):
            p.box('#a9cfd4', (0.014, 0.022, 1.86), (x + e, 0.44, 1.31), 0, fine=True)
        for a, w in ((-0.3, 0.05), (-0.2, 0.018)):
            p.slab('#d3e8ea', [(x + a, 0.42), (x + a + w, 0.42), (x + a + w + 0.38, 2.2), (x + a + 0.38, 2.2)], 0.436, 0.444)
        print2(p, 'slant', 1.06, 0.12, (x, 0.44, 1.25), 0.008, tint='#e8e4dc')
    for x in (-0.565, 0.565):
        p.box(INK, (0.07, 0.08, 2.1), (x, 0.44, 1.3), 0.01)
    # the bench: three slats on two feet, an arm between the seats
    for i in range(3):
        p.box(WOOD, (2.2, 0.12, 0.05), (-0.25, 0.02 + i * 0.135, 0.46), 0.012)
    for x in (-1.1, 0.6):
        p.box(INK, (0.08, 0.38, 0.42), (x, 0.15, 0.22), 0.015)
    p.box(ORANGE, (0.06, 0.36, 0.05), (-0.25, 0.14, 0.66), 0.015, fine=True)
    p.box(ORANGE, (0.05, 0.05, 0.2), (-0.25, 0.25, 0.56), 0.01, fine=True)
    # the poster box, seen from up and down the street
    p.box(INK, (0.24, 1.16, 1.98), (W / 2 - 0.1, -0.12, 1.27), 0.03)
    p.box(DARK, (0.18, 0.9, 0.3), (W / 2 - 0.1, -0.12, 0.15), 0.02)
    p.print('ad_a', 1.0, 1.72, (W / 2 + 0.028, -0.12, 1.3), (0, 0, 90), 'G')
    p.print('ad_b', 1.0, 1.72, (W / 2 - 0.228, -0.12, 1.3), (0, 0, -90), 'G')
    p.print('times', 0.5, 0.66, (-1.13, 0.4, 1.62))
    p.box(PAPER, (0.56, 0.03, 0.72), (-1.13, 0.425, 1.62), 0.01)


@piece('busstop')
def busstop(p):
    """the stop's own post: a round lit sign on a heavy foot"""
    p.lathe(INK, [(0.27, 0), (0.27, 0.07), (0.2, 0.13), (0, 0.13)], n=16)
    p.cyl(PAPER, 0.045, 2.35, (0, 0, 0.1), 10)
    p.cyl(ORANGE, 0.055, 0.3, (0, 0, 0.5), 10, fine=True)
    p.lathe(TEAL, [(0, -0.06), (0.3, -0.06), (0.32, -0.04), (0.32, 0.04), (0.3, 0.06), (0, 0.06)], (0, 0, 2.55), 24, rot=(90, 0, 0))
    print2(p, 'stop', 0.5, 0.5, (0, 0, 2.55), 0.065, kind='G')
    p.box(INK, (0.46, 0.07, 0.62), (0, 0, 1.55), 0.015)
    print2(p, 'times', 0.4, 0.55, (0, 0, 1.55), 0.04)


@piece('phone_box')
def phone_box(p):
    """a telephone box with a green telephone in it"""
    p.box(DARK, (1.02, 1.02, 0.12), (0, 0, 0.06), 0.03)
    for x in (-0.44, 0.44):
        for y in (-0.44, 0.44):
            p.box(ORANGE, (0.1, 0.1, 2.12), (x, y, 1.16), 0.02)
    for a in range(4):
        p.at(rot=(0, 0, a * 90))
        for z in (0.22, 0.82, 2.14):
            p.box(ORANGE, (0.8, 0.07, 0.07), (0, -0.44, z), 0.012)
        if a:
            p.box(PAPER, (0.8, 0.04, 0.54), (0, -0.43, 0.52), 0.01)
    p.at()
    p.box(PAPER, (0.8, 0.03, 1.3), (0, 0.43, 1.48), 0)
    p.box('#f2f0e6', (0.84, 0.84, 0.04), (0, 0, 2.2), 0, 'G')
    p.slab(ORANGE, [(-0.56, 2.24), (-0.56, 2.34), (-0.4, 2.5), (0.4, 2.5), (0.56, 2.34), (0.56, 2.24)], -0.56, 0.56)
    for a in range(4):
        p.at(rot=(0, 0, a * 90)).print('phone', 0.74, 0.2, (0, -0.566, 2.3), kind='G')
    p.at()
    p.box(DARK, (0.78, 0.34, 0.05), (0, 0.24, 1.0), 0.012)
    p.box(GREEN, (0.4, 0.26, 0.46), (0, 0.27, 1.28), 0.03)
    p.print('keys', 0.17, 0.17, (0.08, 0.136, 1.24))
    p.box(INK, (0.24, 0.02, 0.07), (0.04, 0.136, 1.42), 0, fine=True)
    p.tube('#1f7a46', [(-0.17, 0.1, 1.14), (-0.17, 0.1, 1.44)], 0.036, 8)
    p.tube(RUBBER, [(-0.17, 0.1, 1.14), (-0.2, 0.06, 0.9), (-0.08, 0.1, 0.8), (0, 0.14, 0.98)], 0.012, 5, True)
    p.box(MUSTARD, (0.26, 0.2, 0.08), (0.24, 0.22, 1.07), 0.01, fine=True)


@piece('stall')
def stall(p):
    """the ramen cart: a counter with a lit tray of bowls, a roof with a cloth round it, a lantern, stools in front"""
    for x in (-0.95, 0.95):
        for y in (-0.42, 0.46):
            p.box(WOOD, (0.1, 0.1, 2.3), (x, y, 1.18), 0.015)
    p.box('#8a5a33', (2.06, 0.92, 0.72), (0, 0.04, 0.68), 0.025)
    for i in range(5):  # boards
        p.box('#a8713f', (0.37, 0.03, 0.62), (-0.8 + i * 0.4, -0.43, 0.68), 0.012)
    p.box('#c98f55', (2.4, 0.42, 0.07), (0, -0.56, 1.07), 0.02)
    p.box('#c98f55', (2.1, 0.62, 0.06), (0, 0.2, 1.07), 0.015)
    for x in (-0.7, 0.7):  # wheels
        p.ring(RUBBER, 0.27, 0.05, (x, -0.02, 0.31), (90, 0, 0), 20, 6)
        p.cyl(ORANGE, 0.12, 0.62, (x, 0.29, 0.31), 12, rot=(90, 0, 0))
        p.ring(RUBBER, 0.27, 0.05, (x, 0.5, 0.31), (90, 0, 0), 16, 6, True)
    # the kitchen: two stock pots, a gas ring, a stack of bowls, the menu on strips
    p.cyl(STEEL, 0.2, 0.32, (-0.62, 0.2, 1.1), 18)
    p.cyl(GREY, 0.21, 0.04, (-0.62, 0.2, 1.42), 18)
    p.cyl(STEEL, 0.16, 0.24, (-0.18, 0.24, 1.1), 16)
    p.cyl(DARK, 0.03, 0.05, (-0.62, 0.2, 1.46), 8, fine=True)
    for i in range(5):
        p.lathe((RED, PAPER)[i % 2], [(0.05, 0), (0.12, 0.055), (0.125, 0.06), (0, 0.045)], (0.3, 0.16, 1.1 + i * 0.045), 12, fine=i > 0)
    for i in range(3):
        p.lathe(RED, [(0.06, 0), (0.13, 0.08), (0.12, 0.08), (0.05, 0.03), (0, 0.03)], (-0.55 + i * 0.55, -0.56, 1.105), 14)
        p.cyl('#e7a94c', 0.115, 0.012, (-0.55 + i * 0.55, -0.56, 1.165), 14, bevel=0, fine=True)
        p.box(PAPER, (0.012, 0.24, 0.012), (-0.4 + i * 0.55, -0.56, 1.12), 0, fine=True, rot=(0, 0, 14))
    p.cyl(INK, 0.045, 0.15, (0.86, -0.5, 1.1), 10)
    p.cyl(RED, 0.035, 0.17, (0.98, -0.62, 1.1), 10, r2=0.025, fine=True)
    p.print('menu', 1.8, 0.3, (0, 0.405, 1.86))
    p.box('#8a5a33', (1.9, 0.04, 1.2), (0, 0.45, 1.7), 0.01)
    # the roof, its cloth, its lamps
    p.slab(NAVY, [(-0.92, 2.26), (-0.92, 2.34), (0.06, 2.72), (0.72, 2.46), (0.72, 2.38), (0.06, 2.62)], -1.24, 1.24, axis='x')
    p.box(WOOD, (2.6, 0.12, 0.12), (0, 0.06, 2.7), 0.02)
    p.box('#ffe2a8', (1.5, 0.07, 0.05), (0, -0.1, 2.3), 0.01, 'G')
    p.tube(WOOD, [(-1.15, -0.8, 2.24), (1.15, -0.8, 2.24)], 0.025, 6)
    p.box(RED, (2.06, 0.016, 0.44), (0, -0.815, 2.0), 0)
    p.print('stall', 2.04, 0.44, (0, -0.826, 2.0))
    for k in (-1, 0, 1):  # (the slits in the cloth)
        p.box(INK, (0.016, 0.02, 0.28), (k * 0.51, -0.82, 1.9), 0, fine=True)
    for x in (-1.24, 1.24):
        p.lathe('#ff4a24', [(0.06, 0), (0.15, 0.07), (0.17, 0.2), (0.15, 0.33), (0.06, 0.4)], (x, -0.62, 1.72), 14, 'G')
        p.cyl(INK, 0.075, 0.05, (x, -0.62, 2.11), 10)
        p.cyl(INK, 0.075, 0.04, (x, -0.62, 1.69), 10)
        p.tube(INK, [(x, -0.62, 2.16), (x, -0.62, 2.34)], 0.012, 4)
        p.print('lantern', 0.2, 0.26, (x, -0.8, 1.92), kind='G', bow=0.02, n=2)
    for i in range(3):  # stools
        x = -0.72 + i * 0.72
        p.cyl(RED, 0.18, 0.08, (x, -1.12, 0.46), 16, bevel=0.03)
        p.cyl(STEEL, 0.035, 0.44, (x, -1.12, 0.03), 8)
        p.cyl(DARK, 0.17, 0.04, (x, -1.12, 0), 14)
        p.ring(STEEL, 0.12, 0.014, (x, -1.12, 0.2), maj=12, mn=4, fine=True)
    p.at((0.78, 0.86, 0)).lathe('#c9ccc8', [(0.15, 0), (0.17, 0.06), (0.17, 0.5), (0.08, 0.62), (0.08, 0.7), (0, 0.7)], n=14)  # the gas bottle
    p.at()


@piece('vend_pair')
def vend_pair(p):
    """two drinks machines and the bin between them, all of one make"""
    for x, col, kind in ((-0.82, PAPER, 'T'), (0.82, INK, 'K')):
        p.at((x, 0, 0))
        p.box(col, (1.06, 0.76, 1.86), (0, 0, 1.0), 0.045, kind)
        p.box(DARK, (1.0, 0.7, 0.09), (0, 0, 0.045), 0.01)
        p.box(ORANGE, (1.1, 0.8, 0.12), (0, 0, 1.96), 0.03)
        p.box(DARK, (0.94, 0.05, 1.02), (0, -0.375, 1.32), 0.015)
        p.print('drinks', 0.86, 0.92, (0, -0.404, 1.32), kind='G')
        p.print('uzu', 0.86, 0.19, (0, -0.392, 0.68), kind='G')
        p.box(DARK, (0.62, 0.05, 0.24), (-0.1, -0.375, 0.3), 0.02)
        p.box('#0f0e14', (0.52, 0.02, 0.15), (-0.1, -0.402, 0.29), 0)
        p.box(GREY, (0.18, 0.05, 0.3), (0.36, -0.375, 0.36), 0.012)
        p.box('#56e08a', (0.09, 0.02, 0.05), (0.36, -0.404, 0.44), 0, 'G', fine=True)
        p.box(INK, (0.09, 0.02, 0.018), (0.36, -0.402, 0.32), 0, fine=True)
        p.print('uzu', 0.6, 0.3, (0.538, 0, 1.45), (0, 0, 90)) if x > 0 else p.print('uzu', 0.6, 0.3, (-0.538, 0, 1.45), (0, 0, -90))
    p.at((0, 0.02, 0))
    p.box(TEAL, (0.46, 0.5, 1.0), (0, 0, 0.52), 0.035)
    p.box(PAPER, (0.5, 0.54, 0.1), (0, 0, 1.06), 0.03)
    for x in (-0.11, 0.11):
        p.cyl('#14131a', 0.075, 0.02, (x, -0.25, 0.84), 12, bevel=0, rot=(90, 0, 0))
        p.ring(PAPER, 0.085, 0.014, (x, -0.262, 0.84), (90, 0, 0), 14, 4)
    p.print('bin_a', 0.36, 0.18, (0, -0.258, 0.5))
    p.at()


@piece('transformer')
def transformer(p, wrap='wrap_a'):
    """the city's own cabinets: a ground transformer on its plinth, wrapped in a print"""
    p.box(CONC, (1.32, 0.68, 0.16), (0, 0, 0.08), 0.03)
    p.box('#8fa39a', (1.2, 0.56, 1.28), (0, 0, 0.8), 0.035)
    p.slab('#7c9188', [(-0.33, 1.44), (-0.33, 1.5), (0.33, 1.54), (0.33, 1.44)], -0.64, 0.64, axis='x')
    p.print(wrap, 1.1, 1.08, (0, -0.287, 0.84))
    p.print(wrap, 1.1, 1.08, (0, 0.287, 0.84), (0, 0, 180))
    p.box('#2b2a33', (0.014, 0.012, 1.1), (0, -0.29, 0.84), 0)
    for s in (-1, 1):
        p.print('vent', 0.36, 0.34, (s * 0.607, 0, 1.12), (0, 0, s * 90))
        p.print('volt', 0.2, 0.2, (s * 0.607, 0, 0.72), (0, 0, s * 90), fine=True)
    p.box(DARK, (0.05, 0.04, 0.18), (0.07, -0.3, 0.86), 0.01)
    for x in (-0.52, 0.52):
        p.cyl(DARK, 0.03, 0.03, (x, -0.28, 0.24), 8, rot=(90, 0, 0), fine=True)


@piece('transformer_b')
def transformer_b(p):
    transformer(p, 'wrap_b')


def cycle(p, x, frame, basket=True, kind='K', lean=0.0):
    """a city bike along y, its front wheel to -y; fat tyres"""
    p.at((x, 0, 0), (0, lean, 0))
    for y in (-0.53, 0.53):
        p.ring(RUBBER, 0.31, 0.042, (0, y, 0.355), (0, 90, 0), 24, 6)
        p.ring(STEEL, 0.27, 0.014, (0, y, 0.355), (0, 90, 0), 20, 4, True)
        p.cyl(STEEL, 0.045, 0.1, (-0.05, y, 0.355), 8, rot=(0, 90, 0))
        for k in range(4):
            a = k * 0.7854 + 0.3
            p.tube(STEEL, [(0, y + math.cos(a) * 0.29, 0.355 + math.sin(a) * 0.29), (0, y - math.cos(a) * 0.29, 0.355 - math.sin(a) * 0.29)], 0.006, 4, True)
        p.tube(frame, [(0, y + math.cos(math.radians(a)) * 0.385, 0.355 + math.sin(math.radians(a)) * 0.385) for a in (20, 55, 90, 125, 160)], 0.03, 6, True, kind)
    p.tube(frame, [(0, 0.53, 0.355), (0, 0.03, 0.36), (0, -0.38, 0.84)], 0.036, 8, kind=kind)
    p.tube(frame, [(0, 0.03, 0.36), (0, 0.14, 0.82)], 0.034, 8, kind=kind)
    p.tube(frame, [(0, 0.53, 0.355), (0, 0.13, 0.74)], 0.024, 6, kind=kind)
    p.tube(frame, [(0, -0.53, 0.355), (0, -0.39, 0.9)], 0.03, 8, kind=kind)
    p.tube(STEEL, [(0, -0.39, 0.88), (0, -0.36, 1.0)], 0.026, 6)
    p.tube(STEEL, [(-0.29, -0.24, 1.04), (-0.2, -0.36, 1.03), (0.2, -0.36, 1.03), (0.29, -0.24, 1.04)], 0.019, 6)
    for s in (-1, 1):
        p.tube(INK, [(s * 0.285, -0.25, 1.04), (s * 0.31, -0.13, 1.04)], 0.028, 6, True)
    p.box(INK, (0.17, 0.27, 0.075), (0, 0.13, 0.89), 0.03)
    p.cyl(DARK, 0.1, 0.03, (0.035, 0.03, 0.36), 12, rot=(0, 90, 0), fine=True)
    p.box(DARK, (0.17, 0.36, 0.03), (0, 0.5, 0.77), 0.008)
    p.box('#ff3a2a', (0.07, 0.03, 0.05), (0, 0.69, 0.75), 0, 'G', fine=True)
    if basket:
        for z in (0.76, 0.88, 1.0):
            p.tube(STEEL, [(-0.18, -0.5, z), (-0.2, -0.78, z), (0.2, -0.78, z), (0.18, -0.5, z), (-0.18, -0.5, z)], 0.014, 5, z == 0.88)
        p.box(DARK, (0.36, 0.28, 0.025), (0, -0.64, 0.75), 0, fine=True)
        for q in ((-0.19, -0.77), (0, -0.78), (0.19, -0.77), (-0.18, -0.51), (0.18, -0.51), (-0.19, -0.64), (0.19, -0.64)):
            p.tube(STEEL, [(q[0], q[1], 0.76), (q[0], q[1], 1.0)], 0.01, 4, True)
    p.at()


@piece('bike_rack')
def bike_rack(p):
    """a rack of four, three of them taken"""
    for i in range(4):
        x = -0.96 + i * 0.64
        p.tube(PAPER, [(x + 0.17, -0.62, 0.02), (x + 0.17, -0.62, 0.72), (x + 0.17, -0.3, 0.82), (x + 0.17, 0.0, 0.72), (x + 0.17, 0.0, 0.02)], 0.032, 8)
    for y in (-0.62, 0.0):
        p.box(DARK, (2.5, 0.09, 0.05), (0, y, 0.025), 0.01)
    cycle(p, -0.96, ORANGE, True, 'K', 2)
    cycle(p, -0.32, TEAL, True, 'K', -1.5)
    cycle(p, 0.96, PAPER, False, 'K', 1.5)


@piece('share_bikes')
def share_bikes(p):
    """bikes for hire in their dock, and its post"""
    p.box(DARK, (2.7, 0.3, 0.09), (0, -0.66, 0.045), 0.02)
    for i in range(3):
        x = -0.7 + i * 0.68
        p.box(INK, (0.16, 0.2, 0.62), (x, -0.78, 0.36), 0.03)
        p.box(CYAN, (0.12, 0.04, 0.1), (x, -0.89, 0.56), 0.01, fine=True)
        cycle(p, x, CYAN, False)
        p.at((x, 0, 0)).box(PAPER, (0.26, 0.2, 0.22), (0, -0.62, 0.86), 0.03)
        p.print('share', 0.24, 0.09, (0, -0.724, 0.87), fine=True)
        p.at()
    p.box(INK, (0.34, 0.2, 1.5), (-1.3, -0.68, 0.75), 0.03)
    p.box(CYAN, (0.38, 0.24, 0.14), (-1.3, -0.68, 1.54), 0.03)
    p.print('share', 0.31, 0.11, (-1.3, -0.784, 1.3), kind='G')
    p.box('#bff3ff', (0.2, 0.02, 0.24), (-1.3, -0.785, 1.05), 0, 'G')


@piece('scooter')
def scooter(p):
    """the delivery scooter, its box behind"""
    for y, w in ((-0.62, 0.075), (0.56, 0.085)):
        p.ring(RUBBER, 0.2, w, (0, y, 0.275), (0, 90, 0), 20, 8)
        p.cyl(STEEL, 0.14, 0.12, (-0.06, y, 0.275), 14, rot=(0, 90, 0))
        p.cyl(DARK, 0.06, 0.15, (-0.075, y, 0.275), 8, rot=(0, 90, 0), fine=True)
    p.slab(PAPER, [(-0.52, 0.34), (-0.42, 0.26), (0.05, 0.24), (0.8, 0.42), (0.82, 0.64), (0.6, 0.72), (0.12, 0.7), (0.02, 0.36), (-0.34, 0.36), (-0.38, 0.86), (-0.48, 0.98), (-0.58, 0.94)], -0.16, 0.16, 'T', axis='x')
    p.box(PAPER, (0.44, 0.07, 0.54), (0, -0.5, 0.68), 0.03, 'T', rot=(-12, 0, 0))
    p.box(ORANGE, (0.45, 0.074, 0.12), (0, -0.498, 0.58), 0.02, rot=(-12, 0, 0))
    p.slab(PAPER, [(-0.9, 0.38), (-0.84, 0.52), (-0.62, 0.6), (-0.42, 0.52), (-0.42, 0.46), (-0.62, 0.53), (-0.8, 0.46), (-0.86, 0.36)], -0.1, 0.1, 'T', axis='x')
    p.tube(STEEL, [(0.0, -0.62, 0.28), (0, -0.5, 0.94)], 0.035, 8)
    p.box(PAPER, (0.3, 0.2, 0.17), (0, -0.52, 1.05), 0.04, 'T')
    p.lathe('#fff2cf', [(0.08, 0), (0.08, 0.02), (0, 0.035)], (0, -0.615, 1.06), 14, 'G', rot=(90, 0, 0))
    p.tube(INK, [(-0.34, -0.42, 1.1), (-0.2, -0.5, 1.1), (0.2, -0.5, 1.1), (0.34, -0.42, 1.1)], 0.026, 6)
    for s in (-1, 1):
        p.tube(DARK, [(s * 0.2, -0.5, 1.1), (s * 0.26, -0.52, 1.28)], 0.011, 4, True)
        p.lathe(INK, [(0, -0.012), (0.065, -0.012), (0.065, 0.012), (0, 0.012)], (s * 0.27, -0.52, 1.33), 12, rot=(90, 0, 0), fine=True)
    p.box(INK, (0.27, 0.6, 0.11), (0, 0.34, 0.77), 0.04)
    p.box(ORANGE, (0.58, 0.54, 0.52), (0, 0.78, 1.1), 0.05)
    p.box(INK, (0.6, 0.56, 0.05), (0, 0.78, 1.26), 0.015)
    for s in (-1, 1):
        p.print('parcel', 0.4, 0.27, (s * 0.297, 0.78, 1.05), (0, 0, s * 90))
    p.print('parcel', 0.4, 0.27, (0, 1.056, 1.04), (0, 0, 180))
    p.box('#ff3a2a', (0.2, 0.03, 0.07), (0, 0.83, 0.56), 0.01, 'G')
    p.box(PAPER, (0.2, 0.02, 0.12), (0, 0.86, 0.42), 0.005, fine=True)
    p.tube(STEEL, [(0.2, 0.1, 0.24), (0.21, 0.5, 0.26), (0.21, 0.78, 0.36)], 0.045, 8)
    p.tube(DARK, [(-0.12, 0.05, 0.26), (-0.27, 0.14, 0.02)], 0.018, 5)


@piece('works')
def works(p):
    """a square of paving up: the barriers round it, the sand and the lifted slabs, the lamp, the board that says sorry"""
    W, D = 2.5, 1.5
    p.box('#6b5a4c', (W - 0.5, D - 0.4, 0.05), (0, 0, 0.025), 0)
    p.lathe('#cfa878', [(0.52, 0.02), (0.4, 0.16), (0.2, 0.3), (0.05, 0.36), (0, 0.36)], (0.5, 0.05, 0), 10, smooth=False)
    for i in range(4):
        p.box((CONC, '#a9a396')[i % 2], (0.56, 0.56, 0.07), (-0.56 + i * 0.012, 0.05, 0.09 + i * 0.076), 0.01, rot=(0, 0, i * 5 - 6))
    p.tube(WOOD, [(0.62, 0.0, 0.28), (0.86, 0.32, 1.2)], 0.024, 6)
    p.box(DARK, (0.2, 0.03, 0.26), (0.56, -0.08, 0.24), 0.01, rot=(24, 0, -30), fine=True)

    def barrier(x, y, L, r):
        p.at((x, y, 0), (0, 0, r))
        for s in (-1, 1):
            p.tube(MUSTARD, [(s * (L / 2 - 0.16), -0.2, 0.03), (s * (L / 2 - 0.16), 0, 0.98), (s * (L / 2 - 0.16), 0.2, 0.03)], 0.03, 6)
            p.box(RUBBER, (0.16, 0.5, 0.05), (s * (L / 2 - 0.16), 0, 0.025), 0.012, fine=True)
        for z in (0.5, 0.86):
            p.box(PAPER, (L, 0.05, 0.2), (0, 0, z), 0.015)
            print2(p, 'slant', L - 0.04, 0.17, (0, 0, z), 0.03)
        p.at()
    barrier(0, -D / 2, 2.4, 0)
    barrier(0, D / 2, 2.4, 0)
    barrier(-W / 2, 0, 1.3, 90)
    barrier(W / 2, 0, 1.3, 90)
    for x, y in ((-W / 2, -D / 2), (W / 2, -D / 2)):
        p.cyl(DARK, 0.035, 0.14, (x, y, 1.0), 8, fine=True)
        p.lathe('#ffb21a', [(0.05, 0), (0.09, 0.03), (0.09, 0.12), (0.05, 0.17), (0, 0.18)], (x, y, 1.12), 12, 'G')
    p.at((-0.35, -D / 2 - 0.05, 0))
    p.box(INK, (1.06, 0.05, 0.82), (0, 0, 1.22), 0.012)
    p.print('works', 1.0, 0.76, (0, -0.032, 1.22))
    p.print('works', 1.0, 0.76, (0, 0.032, 1.22), (0, 0, 180))
    p.at()


@piece('cone')
def cone(p):
    p.box(ORANGE, (0.42, 0.42, 0.06), (0, 0, 0.03), 0.02)
    p.lathe(ORANGE, [(0.165, 0.05), (0.13, 0.28)], n=14)
    p.lathe(PAPER, [(0.132, 0.28), (0.098, 0.5)], n=14)
    p.lathe(ORANGE, [(0.098, 0.5), (0.05, 0.78), (0.03, 0.8), (0, 0.8)], n=14)


@piece('bollard')
def bollard(p):
    p.lathe(INK, [(0.16, 0), (0.16, 0.08), (0.11, 0.12), (0.11, 0.66)], n=16)
    p.lathe(ORANGE, [(0.115, 0.66), (0.115, 0.78)], n=16)
    p.lathe(INK, [(0.13, 0.78), (0.13, 0.86), (0.08, 0.95), (0, 0.97)], n=16)


@piece('bins')
def bins(p):
    """three bins in one frame, for cans, for bottles and for the rest"""
    p.box(INK, (1.62, 0.56, 0.09), (0, 0, 0.045), 0.02)
    for i, (cell, col) in enumerate((('bin_a', ORANGE), ('bin_b', TEAL), ('bin_c', MUSTARD))):
        x = (i - 1) * 0.52
        p.box(PAPER, (0.48, 0.48, 0.8), (x, 0, 0.49), 0.03)
        p.slab(col, [(-0.25, 0.89), (-0.25, 1.0), (0.05, 1.16), (0.25, 1.16), (0.25, 0.89)], x - 0.245, x + 0.245, axis='x')
        p.print(cell, 0.36, 0.18, (x, -0.244, 0.62))
        if i < 2:
            p.lathe('#14131a', [(0.085, 0), (0, 0.001)], (x, -0.112, 1.082), 14, rot=(62, 0, 0))
            p.ring(PAPER, 0.095, 0.014, (x, -0.112, 1.082), (62, 0, 0), 14, 4, True)
        else:
            p.box('#14131a', (0.32, 0.02, 0.09), (x, -0.112, 1.082), 0, rot=(-28, 0, 0))
    for s in (-1, 1):
        p.box(INK, (0.05, 0.5, 1.1), (s * 0.79, 0, 0.58), 0.015)


@piece('planter')
def planter(p):
    """a stout tub of blade-leaved plants"""
    p.box(CONC, (0.8, 0.8, 0.56), (0, 0, 0.32), 0.05)
    p.box(ORANGE, (0.82, 0.82, 0.07), (0, 0, 0.2), 0.02)
    p.box('#cfc8b9', (0.88, 0.88, 0.1), (0, 0, 0.6), 0.03)
    p.box('#4b3c34', (0.68, 0.68, 0.04), (0, 0, 0.635), 0)
    R = random.Random(5)
    for i in range(26 if not p.lo else 12):
        a, d, h, out = R.random() * 6.283, R.random() * 0.24, 0.5 + R.random() * 0.45, 0.1 + R.random() * 0.24
        c, s, w = math.cos(a), math.sin(a), 0.045 + R.random() * 0.02
        P = [(d + out * t * t, 0.64 + h * t, w * (1 - t) ** 0.6 * (0.8 + t * 0.7)) for t in ((0, 0.4, 0.75, 1) if not p.lo else (0, 0.6, 1))]
        for (r0, z0, w0), (r1, z1, w1) in zip(P, P[1:]):
            V = [(c * r0 - s * w0, s * r0 + c * w0, z0), (c * r0 + s * w0, s * r0 - c * w0, z0), (c * r1 + s * w1, s * r1 - c * w1, z1), (c * r1 - s * w1, s * r1 + c * w1, z1)]
            col = ('#3d8a55', '#2f7550', '#6aa84a')[i % 3]
            p.add(V, [[0, 1, 2, 3]], col)
            p.add(V[::-1], [[0, 1, 2, 3]], col)


@piece('letterbox')
def letterbox(p):
    p.box(DARK, (0.4, 0.36, 0.1), (0, 0, 0.05), 0.02)
    p.box(DARK, (0.24, 0.24, 0.5), (0, 0, 0.32), 0.02)
    p.box(RED, (0.66, 0.54, 0.78), (0, 0, 0.94), 0.05)
    p.slab(RED, [(-0.31, 1.32), (-0.31, 1.4), (-0.16, 1.48), (0.29, 1.48), (0.29, 1.32)], -0.36, 0.36, axis='x')
    for x in (-0.16, 0.16):
        p.box(PAPER, (0.28, 0.03, 0.12), (x, -0.27, 1.16), 0.01)
        p.box('#14131a', (0.23, 0.02, 0.035), (x, -0.283, 1.17), 0)
    p.box(PAPER, (0.34, 0.02, 0.24), (0, -0.272, 0.84), 0.008)
    for k in range(3):
        p.box(INK, (0.26, 0.012, 0.018), (0, -0.284, 0.92 - k * 0.06), 0, fine=True)


@piece('guide')
def guide(p):
    """the district's map on a lit post"""
    p.box(DARK, (1.16, 0.44, 0.12), (0, 0, 0.06), 0.03)
    p.box(INK, (0.98, 0.24, 2.2), (0, 0, 1.2), 0.035)
    p.slab(ORANGE, [(-0.52, 2.28), (-0.52, 2.44), (0.52, 2.55), (0.52, 2.28)], -0.15, 0.15)
    for r in (0, 180):
        p.at(rot=(0, 0, r)).print('map', 0.86, 1.08, (0, -0.128, 1.5), kind='G')
        p.print('way_a', 0.86, 0.17, (0, -0.128, 0.84))
        p.print('way_c', 0.86, 0.17, (0, -0.128, 0.65))
        p.print('way_b', 0.86, 0.17, (0, -0.128, 0.46))
        p.at(rot=(0, 0, r + 90)).print('spine', 0.21, 1.9, (0, -0.498, 1.24), kind='G')
    p.at()


@piece('fingers')
def fingers(p):
    """a post of pointing boards"""
    p.lathe(INK, [(0.18, 0), (0.18, 0.08), (0.075, 0.14), (0.065, 2.95), (0.09, 2.98), (0.05, 3.08), (0, 3.1)], n=12)
    for i, (cell, r, z) in enumerate((('way_a', 0, 2.72), ('way_b', 62, 2.42), ('way_c', 178, 2.12))):
        p.at(rot=(0, 0, r))
        col = (INK, ORANGE, TEAL)[i]
        p.slab(col, [(0.02, z - 0.13), (1.2, z - 0.13), (1.255, z + 0.13), (0.02, z + 0.13)], -0.03, 0.03)
        p.print(cell, 1.08, 0.215, (0.61, -0.036, z))
        p.print(cell, 1.08, 0.215, (0.61, 0.036, z), (0, 0, 180))
        p.lathe(DARK, [(0.09, -0.15), (0.09, 0.15), (0, 0.15)], (0, 0, z), 10, fine=True)
    p.at()


@piece('bench')
def bench(p):
    for x in (-0.72, 0.72):
        p.box(CONC, (0.24, 0.5, 0.4), (x, 0, 0.2), 0.04)
    for i in range(4):
        p.box(WOOD if i != 3 else ORANGE, (1.96, 0.12, 0.07), (0, -0.21 + i * 0.14, 0.44), 0.015)


# ---------------------------------------------------------------- what a shop puts out
def stand(p, cell):
    """the lit sign by the door: a slab on a foot, a picture each side, its cable"""
    p.box(DARK, (0.66, 0.46, 0.08), (0, 0, 0.04), 0.025)
    p.box(INK, (0.62, 0.26, 1.16), (0, 0, 0.68), 0.05)
    p.box(ORANGE, (0.64, 0.28, 0.05), (0, 0, 0.16), 0.012)
    print2(p, cell, 0.53, 0.96, (0, 0, 0.72), 0.134, kind='G')
    p.tube(RUBBER, [(0.2, 0.14, 0.1), (0.24, 0.3, 0.015), (0.1, 0.42, 0.015)], 0.014, 5, True)


for _c in 'abcd':
    piece('stand_' + _c)(lambda p, c=_c: stand(p, 'stand_' + c))


def flag(p, cell):
    """a shop's flag on its weighted foot"""
    p.box(DARK, (0.4, 0.4, 0.09), (0, 0, 0.045), 0.03)
    p.cyl(PAPER, 0.05, 0.14, (0, 0, 0.08), 10, fine=True)
    p.tube(PAPER, [(0, 0, 0.08), (0, 0, 2.42)], 0.022, 6)
    p.tube(PAPER, [(-0.02, 0, 2.36), (0.6, 0, 2.36)], 0.018, 5)
    c, n = CELLS[cell], 1 if p.lo else 5  # (the cloth bellies out a little, from the pole)
    for i in range(n):
        for s in (-1, 1):
            z0, z1 = 2.34 - 1.72 * i / n, 2.34 - 1.72 * (i + 1) / n
            f = lambda z: 0.05 * math.sin((2.34 - z) * 2.1)
            V = [(0.03, f(z1) + s * 0.004, z1), (0.6, f(z1) * 1.6 + s * 0.004, z1), (0.6, f(z0) * 1.6 + s * 0.004, z0), (0.03, f(z0) + s * 0.004, z0)]
            u = [(c.x + 2) / SW, (c.x + c.w - 2) / SW]
            u = u if s < 0 else u[::-1]
            v = [1 - (c.y + 2 + (c.h - 4) * t) / SH for t in ((i + 1) / n, i / n)]
            uv = [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])]
            p.add(V if s < 0 else V[::-1], [[0, 1, 2, 3]], '#ffffff', 'K', False, uv if s < 0 else uv[::-1])


for _c in 'abc':
    piece('flag_' + _c)(lambda p, c=_c: flag(p, 'flag_' + c))


@piece('aboard')
def aboard(p):
    for s in (-1, 1):
        p.at((0, s * 0.17, 0), (s * 11, 0, 0))
        p.box(WOOD, (0.62, 0.05, 1.02), (0, 0, 0.52), 0.015)
        p.box('#24352f', (0.52, 0.02, 0.84), (0, s * 0.028, 0.55), 0)
        p.print('ad_c', 0.5, 0.75, (0, s * 0.042, 0.56), (0, 0, 0 if s < 0 else 180))
    p.at()


@piece('crates')
def crates(p):
    """beer crates and a pair of kegs"""
    def crate(x, y, z, r, col):
        p.at((x, y, z), (0, 0, r))
        p.box(col, (0.5, 0.38, 0.3), (0, 0, 0.16), 0.025)
        p.box('#16151c', (0.42, 0.3, 0.02), (0, 0, 0.31), 0)
        for s in (-1, 1):
            p.print('beer', 0.4, 0.13, (0, s * 0.194, 0.17), (0, 0, 0 if s < 0 else 180))
            p.box('#16151c', (0.02, 0.14, 0.06), (s * 0.246, 0, 0.24), 0, fine=True)
        for i in range(12):
            q = (-0.15 + (i % 4) * 0.1, -0.09 + (i // 4) * 0.09)
            p.cyl('#7a4a1e', 0.032, 0.06, (q[0], q[1], 0.3), 7, bevel=0, fine=True)
            p.cyl(PAPER, 0.02, 0.02, (q[0], q[1], 0.36), 6, bevel=0, fine=True)
        p.at()
    crate(-0.3, 0, 0, 3, MUSTARD)
    crate(-0.28, 0.01, 0.32, -4, RED)
    crate(-0.31, 0, 0.64, 6, MUSTARD)
    crate(0.26, 0.03, 0, -8, RED)
    for x, y in ((0.75, 0.02),):
        p.lathe(STEEL, [(0.17, 0), (0.19, 0.04), (0.17, 0.09), (0.18, 0.12), (0.18, 0.44), (0.17, 0.47), (0.19, 0.52), (0.17, 0.56), (0.14, 0.5), (0, 0.5)], (x, y, 0), 16)


@piece('trolley')
def trolley(p):
    """a hand truck with boxes on it"""
    for s in (-1, 1):
        p.tube(TEAL, [(s * 0.2, 0.1, 0.12), (s * 0.2, 0.22, 1.2), (s * 0.1, 0.3, 1.32)], 0.026, 6)
        p.ring(RUBBER, 0.1, 0.035, (s * 0.26, 0.16, 0.135), (0, 90, 0), 14, 6)
    p.tube(TEAL, [(-0.1, 0.3, 1.32), (0.1, 0.3, 1.32)], 0.026, 6)
    p.box(STEEL, (0.5, 0.36, 0.03), (0, -0.08, 0.06), 0.006)
    for i, (w, h) in enumerate(((0.52, 0.36), (0.46, 0.3), (0.36, 0.24))):
        z = 0.08 + (0, 0.37, 0.68)[i]
        p.box('#c89b63', (w, 0.36, h), (0.01 * i, -0.08, z + h / 2), 0.012, rot=(0, 0, (2, -4, 7)[i]))
        p.box('#e8d9b4', (0.06, 0.365, h + 0.004), (0.01 * i, -0.08, z + h / 2), 0, rot=(0, 0, (2, -4, 7)[i]), fine=True)


@piece('umbrellas')
def umbrellas(p):
    """the wet-day stand"""
    p.box(DARK, (0.62, 0.3, 0.05), (0, 0, 0.03), 0.015)
    for z in (0.2, 0.62):
        p.tube(STEEL, [(-0.29, -0.13, z), (0.29, -0.13, z), (0.29, 0.13, z), (-0.29, 0.13, z), (-0.29, -0.13, z)], 0.018, 6)
    for x in (-0.29, 0.29):
        for y in (-0.13, 0.13):
            p.tube(STEEL, [(x, y, 0.04), (x, y, 0.64)], 0.018, 6)
    for i, col in enumerate((ORANGE, '#dfe9ea', NAVY, PINK)):
        x = -0.2 + i * 0.135
        p.lathe(col, [(0.012, 0), (0.05, 0.4), (0.03, 0.66), (0.015, 0.7), (0, 0.7)], (x, 0.05 * (-1) ** i, 0.06), 8, rot=(4 * (-1) ** i, i * 3 - 4, 0))
        p.tube(WOOD, [(x + 0.02, 0.0, 0.72), (x + 0.03, 0.0, 0.88), (x + 0.08, 0, 0.9), (x + 0.085, 0, 0.84)], 0.014, 5, True)


@piece('boxes')
def boxes(p):
    """flattened cardboard tied up, and two bags for the morning"""
    for i in range(6):
        p.box(('#c89b63', '#b98a54')[i % 2], (0.72 - i * 0.03, 0.05, 0.6 - (i % 3) * 0.05), (0, -0.13 + i * 0.055, 0.31), 0.006, rot=(-9, 0, 0))
    p.box(PAPER, (0.025, 0.4, 0.62), (0, 0, 0.31), 0, rot=(-9, 0, 0), fine=True)
    for x, y, r, col in ((0.62, 0.0, 0.26, '#e9edf0'), (0.98, 0.08, 0.22, '#3f7fc4')):
        p.lathe(col, [(0.1, 0), (r, 0.1), (r * 1.02, 0.24), (r * 0.6, 0.44), (0.05, 0.5), (0.09, 0.6), (0, 0.58)], (x, y, 0), 9, smooth=False)


# ---------------------------------------------------------------- on the walls (the back at y = 0)
@piece('ac_stack', True)
def ac_stack(p):
    """two outdoor units on a bracket, their pipes in a cover running up"""
    for i in range(2):
        z = i * 0.86
        p.box(PAPER, (0.98, 0.4, 0.72), (0, -0.28, z + 0.42), 0.035)
        p.ring(GREY, 0.27, 0.03, (-0.14, -0.484, z + 0.43), (90, 0, 0), 20, 4)
        p.print('fan', 0.52, 0.52, (-0.14, -0.486, z + 0.43))
        p.print('vent', 0.22, 0.5, (0.35, -0.484, z + 0.43), fine=True)
        for x in (-0.36, 0.36):
            p.box(DARK, (0.07, 0.5, 0.06), (x, -0.25, z + 0.03), 0.01)
        p.tube(PAPER, [(0.49, -0.2, z + 0.24), (0.62, -0.2, z + 0.24), (0.62, -0.07, z + 0.34)], 0.045, 8)
    p.box('#d9d3c4', (0.14, 0.12, 3.2), (0.62, -0.06, 1.7), 0.02)
    for z in (0.7, 1.9, 3.1):
        p.box(GREY, (0.2, 0.14, 0.06), (0.62, -0.06, z), 0.01, fine=True)


@piece('meters', True)
def meters(p):
    """meter boxes, a switch board and their conduits"""
    p.box('#9fada4', (0.72, 0.26, 0.92), (-0.3, -0.14, 1.35), 0.025)
    p.box(DARK, (0.012, 0.012, 0.84), (-0.3, -0.272, 1.35), 0)
    p.print('volt', 0.18, 0.18, (-0.48, -0.276, 1.55))
    p.box(DARK, (0.04, 0.04, 0.14), (-0.24, -0.28, 1.35), 0.01, fine=True)
    for i in range(2):
        x = 0.32 + i * 0.36
        p.box(GREY, (0.3, 0.17, 0.42), (x, -0.09, 1.5), 0.02)
        p.lathe('#dff0f0', [(0.105, 0), (0.105, 0.05), (0.07, 0.09), (0, 0.095)], (x, -0.175, 1.56), 14, rot=(90, 0, 0))
        p.box(INK, (0.11, 0.012, 0.035), (x, -0.262, 1.57), 0, fine=True)
        p.tube(GREY, [(x, -0.07, 1.3), (x, -0.07, 0.9 - i * 0.1), (0.05, -0.07, 0.9 - i * 0.1), (0.05 - i * 0.07, -0.07, 0.04)], 0.028, 6)
        p.tube(GREY, [(x, -0.07, 1.7), (x, -0.07, 3.1)], 0.028, 6)
    p.tube(DARK, [(-0.45, -0.08, 0.9), (-0.45, -0.08, 0.04)], 0.045, 8)
    p.tube(DARK, [(-0.15, -0.08, 1.8), (-0.15, -0.08, 3.1)], 0.045, 8)


@piece('pipes', True)
def pipes(p):
    """rainwater, gas and a cable tray, up the wall together"""
    p.tube('#c9b79a', [(-0.2, -0.13, 0.05), (-0.2, -0.13, 4.3)], 0.075, 10)
    for z in (0.5, 1.9, 3.3):
        p.lathe('#b09b7c', [(0.095, -0.05), (0.095, 0.05)], (-0.2, -0.13, z), 10)
        p.box(DARK, (0.24, 0.05, 0.05), (-0.2, -0.03, z), 0.008, fine=True)
    p.tube(MUSTARD, [(0.02, -0.08, 0.55), (0.02, -0.08, 2.5), (0.34, -0.08, 2.8), (0.34, -0.08, 4.3)], 0.035, 8)
    p.lathe(RED, [(0.09, -0.012), (0.09, 0.012), (0, 0.012)], (0.02, -0.16, 1.15), 10, rot=(90, 0, 0), fine=True)
    p.tube(MUSTARD, [(0.02, -0.08, 0.55), (0.02, -0.02, 0.45)], 0.035, 8)
    for x, c in ((0.5, INK), (0.56, INK), (0.62, '#2f4f8a'), (0.68, INK)):
        p.tube(c, [(x, -0.09, 0.3), (x + 0.02, -0.1, 1.6), (x, -0.09, 4.3)], 0.022, 5, fine=x > 0.6)
    for x in (0.43, 0.75):
        p.box(GREY, (0.03, 0.12, 4.1), (x, -0.07, 2.25), 0.006)
    for k in range(9):
        p.box(GREY, (0.32, 0.03, 0.035), (0.59, -0.05, 0.4 + k * 0.46), 0, fine=True)


@piece('duct', True)
def duct(p):
    """a kitchen's exhaust, up the wall on its straps"""
    p.box('#a7b0b4', (0.6, 0.46, 0.5), (0, -0.27, 2.55), 0.03)
    p.print('vent', 0.44, 0.34, (0, -0.504, 2.56))
    p.box('#b9c2c5', (0.44, 0.38, 3.2), (0, -0.23, 4.3), 0.03)
    for z in (3.0, 3.8, 4.6, 5.4):
        p.box('#8b959a', (0.5, 0.43, 0.07), (0, -0.235, z), 0.012)
    p.slab('#a7b0b4', [(-0.42, 5.8), (-0.62, 6.2), (-0.62, 6.32), (-0.04, 6.32), (-0.04, 5.8)], -0.25, 0.25, axis='x')
    p.box('#16151c', (0.42, 0.02, 0.32), (0, -0.555, 6.05), 0, rot=(26, 0, 0), fine=True)


@piece('shutter_a', True)
def shutter_a(p, cell='shut_a', hood=ORANGE):
    """a roller shutter down for the day, its hood over it"""
    p.box(DARK, (2.96, 0.06, 2.62), (0, -0.03, 1.33), 0)
    n = 1 if p.lo else 17  # (each slat stands a little out over the one below, printed with its own strip of the picture)
    for i in range(n):
        z0, z1 = 0.1 + 2.44 * i / n, 0.1 + 2.44 * (i + 1) / n
        c = CELLS[cell]
        v0, v1 = 1 - (c.y + 2 + (c.h - 4) * (1 - i / n)) / SH, 1 - (c.y + 2 + (c.h - 4) * (1 - (i + 1) / n)) / SH
        u0, u1 = (c.x + 2) / SW, (c.x + c.w - 2) / SW
        p.add([(-1.38, -0.075, z0), (1.38, -0.075, z0), (1.38, -0.1, z1), (-1.38, -0.1, z1)], [[0, 1, 2, 3]], '#ffffff', 'K', False, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        if n > 1:
            p.add([(-1.38, -0.1, z0), (1.38, -0.1, z0), (1.38, -0.075, z0), (-1.38, -0.075, z0)], [[3, 2, 1, 0]], '#6d6660')
    for s in (-1, 1):
        p.box(GREY, (0.12, 0.17, 2.62), (s * 1.44, -0.085, 1.31), 0.015)
    p.box(hood, (3.06, 0.34, 0.36), (0, -0.17, 2.74), 0.05)
    p.box(AMBER, (2.5, 0.09, 0.04), (0, -0.27, 2.545), 0, 'G')
    p.box(DARK, (2.78, 0.12, 0.1), (0, -0.09, 0.06), 0.015)
    p.box(DARK, (0.2, 0.03, 0.06), (0, -0.16, 0.1), 0.008, fine=True)


@piece('shutter_b', True)
def shutter_b(p):
    shutter_a(p, 'shut_b', TEAL)


@piece('postboard', True)
def postboard(p):
    """a notice board with its own lamp"""
    p.box(INK, (2.5, 0.09, 1.5), (0, -0.045, 1.65), 0.02)
    for i, (cell, w, h) in enumerate((('ad_b', 0.72, 1.08), ('ad_c', 0.72, 1.08), ('ad_a', 0.72, 1.08))):
        p.print(cell, w, h, ((i - 1) * 0.79, -0.098, 1.6 + (0.02, -0.03, 0.01)[i]), (0, (1.4, -1, 0.8)[i], 0))
    p.slab(ORANGE, [(-0.36, 2.44), (-0.36, 2.5), (0.0, 2.58), (0.0, 2.44)], -1.32, 1.32, axis='x')
    p.box('#fff0cf', (2.2, 0.07, 0.035), (0, -0.24, 2.425), 0, 'G')


@piece('cloth_a', True)
def cloth_a(p, cell='cloth_a'):
    """a printed cloth tied along the guard rail: hung in front of it and over it, both sides"""
    for s in (-1, 1):
        n = 1 if p.lo else 6
        c = CELLS[cell]
        for i in range(n):
            a, b = i / n, (i + 1) / n
            f = lambda t: s * (0.075 + 0.018 * math.sin(t * 14 + s))
            x0, x1 = (a - 0.5) * 2.2 * -s, (b - 0.5) * 2.2 * -s
            u = [(c.x + 2 + (c.w - 4) * t) / SW for t in (a, b)]
            v = [1 - (c.y + c.h - 2) / SH, 1 - (c.y + 2) / SH]
            p.add([(x0, f(a), 0.22), (x1, f(b), 0.22), (x1, f(b) * 0.8, 0.83), (x0, f(a) * 0.8, 0.83)], [[0, 1, 2, 3]], '#ffffff', 'K', False, [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])
    p.box(PAPER, (2.2, 0.13, 0.02), (0, 0, 0.835), 0)
    for x in (-1.04, 0, 1.04):
        p.box(INK, (0.05, 0.17, 0.05), (x, 0, 0.82), 0.01, fine=True)


@piece('cloth_b', True)
def cloth_b(p):
    cloth_a(p, 'cloth_b')


# ---------------------------------------------------------------- Center-gai: loud and young
@piece('gate')
def gate(p):
    """the arch over the mouth of the lane: two stout posts and the street's name, lit, on both sides"""
    W = 3.7
    for s in (-1, 1):
        x = s * W
        p.box(DARK, (0.62, 0.62, 0.16), (x, 0, 0.08), 0.03)
        p.box('#ffe14d', (0.44, 0.44, 0.9), (x, 0, 0.6), 0.04)
        p.box(INK, (0.34, 0.34, 4.0), (x, 0, 3.0), 0.03)
        for z in (1.35, 1.75, 2.15):
            p.slab(PINK, [(x - 0.18, z), (x + 0.18, z + 0.08), (x + 0.18, z + 0.26), (x - 0.18, z + 0.18)], -0.18, 0.18)
        p.lathe('#e8963a', [(0.1, 0), (0.17, 0.08), (0.17, 0.22), (0.06, 0.34), (0, 0.35)], (x, 0, 5.62), 14, 'G')
        p.box(INK, (0.26, 0.26, 0.6), (x, 0, 5.3), 0.02)
    p.box(INK, (W * 2 + 0.9, 0.36, 1.42), (0, 0, 5.05 - 0.2), 0.05)
    print2(p, 'gate', W * 2 + 0.7, 1.3, (0, 0, 4.85), 0.19, kind='G')
    # the arch over it: a band bent up in the middle, with bulbs along it
    n = 14 if not p.lo else 7
    for i in range(n):
        a, b = (i / n - 0.5) * 2, ((i + 1) / n - 0.5) * 2
        f = lambda t: 5.6 + 0.72 * (1 - t * t)
        p.slab('#ffe14d', [(a * (W + 0.35), f(a)), (b * (W + 0.35), f(b)), (b * (W + 0.35), f(b) + 0.16), (a * (W + 0.35), f(a) + 0.16)], -0.12, 0.12)
        p.lathe('#fff0c0', [(0, -0.05), (0.06, 0), (0, 0.06)], ((a + b) / 2 * (W + 0.35), -0.15, f((a + b) / 2) + 0.07), 6, 'G', fine=True)
        p.lathe('#fff0c0', [(0, -0.05), (0.06, 0), (0, 0.06)], ((a + b) / 2 * (W + 0.35), 0.15, f((a + b) / 2) + 0.07), 6, 'G', fine=True)
    for x in (-2.2, 0, 2.2):
        p.tube(INK, [(x, 0, 5.5), (x, 0, 5.66 + 0.72 * (1 - (x / 4.05) ** 2))], 0.03, 6)


@piece('gacha')
def gacha(p):
    """two rows of capsule machines on a rack"""
    p.box(DARK, (1.86, 0.5, 0.14), (0, 0, 0.07), 0.02)
    for r in range(2):
        for i in range(4):
            x, z = -0.69 + i * 0.46, 0.5 + r * 0.7
            col = (PINK, '#ffe14d', CYAN, ORANGE)[(i + r * 2) % 4]
            p.box(col, (0.44, 0.42, 0.68), (x, 0.01, z), 0.03)
            p.print('gacha', 0.38, 0.57, (x, -0.204, z), kind='G' if r else 'K')
            p.box('#14131a', (0.12, 0.05, 0.08), (x + 0.1, -0.21, z - 0.25), 0.01, fine=True)
    p.box(PINK, (1.9, 0.46, 0.1), (0, 0, 1.6), 0.03)
    p.box('#ffe9a8', (1.7, 0.05, 0.05), (0, -0.21, 1.57), 0, 'G')


@piece('tees')
def tees(p):
    """a rail of old clothes put out on the pavement"""
    for s in (-1, 1):
        p.tube(STEEL, [(s * 0.72, 0, 0.1), (s * 0.72, 0, 1.52)], 0.024, 6)
        p.tube(STEEL, [(s * 0.72, -0.26, 0.09), (s * 0.72, 0.26, 0.09)], 0.026, 6)
        for y in (-0.26, 0.26):
            p.cyl(RUBBER, 0.045, 0.04, (s * 0.72 - 0.02, y, 0.045), 8, rot=(0, 90, 0), fine=True)
    p.tube(STEEL, [(-0.78, 0, 1.5), (0.78, 0, 1.5)], 0.024, 6)
    p.tube(STEEL, [(-0.72, 0, 0.2), (0.72, 0, 0.2)], 0.018, 5)
    cols = (RED, NAVY, MUSTARD, PAPER, '#6a4fc0', TEAL, '#7a5a3c', PINK, INK, '#7d9a4c')
    n = 13 if not p.lo else 7
    for i in range(n):
        x, L, w = -0.62 + 1.24 * i / (n - 1), 0.62 + (i * 5 % 4) * 0.09, 0.23 + (i % 3) * 0.02
        p.at((x, 0, 0), (0, 0, (i * 7 % 5 - 2) * 5))
        t = 0.03 if not p.lo else 0.06
        # (shoulders, a sleeve either side, the hem)
        p.slab(cols[i % 10], [(-0.07, 1.42), (0.07, 1.42), (w, 1.34), (w + 0.05, 1.02), (w - 0.03, 1.0), (w - 0.04, 1.42 - L), (-w + 0.04, 1.42 - L), (-w + 0.03, 1.0), (-w - 0.05, 1.02), (-w, 1.34)], -t, t, axis='x')
        p.tube(DARK, [(0, 0, 1.42), (0, 0, 1.5)], 0.008, 4, True)
    p.at()
    p.box(PAPER, (0.34, 0.02, 0.24), (0.3, -0.33, 1.2), 0.005, rot=(0, 0, 0), fine=True)
    p.box(RED, (0.3, 0.012, 0.08), (0.3, -0.344, 1.25), 0, fine=True)
    p.tube(DARK, [(0.3, -0.33, 1.32), (0.3, 0, 1.5)], 0.008, 4, True)


# ---------------------------------------------------------------- Dogenzaka: lanterns up the hill, and what is on tonight
@piece('chochin')
def chochin(p):
    """a stand of paper lanterns, two rows of four"""
    for s in (-1, 1):
        p.box(WOOD, (0.11, 0.11, 2.75), (s * 1.02, 0, 1.38), 0.015)
        p.box(DARK, (0.2, 0.52, 0.1), (s * 1.02, 0, 0.05), 0.02)
        p.tube(WOOD, [(s * 1.02, 0.24, 0.08), (s * 1.02, 0.02, 0.8)], 0.03, 5)
    for z in (0.86, 1.75, 2.66):
        p.box(WOOD, (2.3, 0.09, 0.09), (0, 0, z), 0.012)
    p.slab(INK, [(-0.32, 2.74), (0, 2.9), (0.32, 2.74), (0.32, 2.68), (0, 2.83), (-0.32, 2.68)], -1.32, 1.32, axis='x')
    for r in range(2):
        for i in range(4):
            x, z = -0.735 + i * 0.49, 0.98 + r * 0.89
            p.lathe('#ff8a35', [(0.1, 0), (0.19, 0.08), (0.215, 0.32), (0.19, 0.56), (0.1, 0.64)], (x, 0, z), 12, 'G')
            for h in (-0.03, 0.62):
                p.cyl(INK, 0.115, 0.05, (x, 0, z + h), 10, bevel=0)
            p.print('chochin', 0.27, 0.42, (x, -0.2, z + 0.32), kind='G', bow=0.035, n=1 if p.lo else 3)


@piece('pillar')
def pillar(p):
    """a round column of bills: what is on tonight, up and down the hill"""
    p.lathe(INK, [(0.56, 0), (0.56, 0.14), (0.47, 0.2)], n=20)
    p.lathe('#e8dfca', [(0.45, 0.18), (0.45, 2.56)], n=20)
    p.lathe(INK, [(0.47, 2.52), (0.6, 2.58), (0.6, 2.68), (0.3, 2.92), (0.09, 2.98), (0, 3.12)], n=20)
    p.lathe(AMBER, [(0.5, 2.5), (0.56, 2.56)], n=20, kind='G')
    n = 1 if p.lo else 5
    for k, cell in enumerate(('live', 'ad_c', 'live', 'ad_b')):
        # (each bill bent round the column, in strips)
        c = CELLS[cell]
        a0 = math.radians(k * 90 - 90 - 38)
        for i in range(n):
            a, b = a0 + math.radians(76) * i / n, a0 + math.radians(76) * (i + 1) / n
            V = [(math.cos(t) * 0.458, math.sin(t) * 0.458, z) for t, z in ((a, 0.72), (b, 0.72), (b, 1.68), (a, 1.68))]
            u = [(c.x + 2 + (c.w - 4) * t) / SW for t in (i / n, (i + 1) / n)]
            v = [1 - (c.y + c.h - 2) / SH, 1 - (c.y + 2) / SH]
            for d in (0, 0.92) if k % 2 else (0.42,):
                p.add([(q[0], q[1], q[2] + d - (0.36 if k % 2 else 0)) for q in V], [[0, 1, 2, 3]], '#ffffff', 'K', False, [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])


# ---------------------------------------------------------------- Miyashita: the park let down onto the pavement
@piece('blocks')
def blocks(p):
    """seats cut like steps, two colours, and grass growing between them"""
    p.box(CYAN, (0.86, 0.72, 0.42), (-0.86, 0, 0.21), 0.04)
    p.box('#ffe14d', (0.66, 0.72, 0.66), (0.98, 0, 0.33), 0.04)
    p.box(CONC, (1.02, 0.72, 0.5), (0.12, 0, 0.25), 0.03)
    p.box('#4b3c34', (0.88, 0.58, 0.03), (0.12, 0, 0.5), 0)
    for s in (-1, 1):  # (a line of light under the seats' edge, on both sides)
        p.box('#39c6d2', (0.8, 0.02, 0.05), (-0.86, s * 0.362, 0.33), 0, 'G')
        p.box('#39c6d2', (0.6, 0.02, 0.05), (0.98, s * 0.362, 0.57), 0, 'G')
    p.print('park', 0.8, 0.36, (0.12, -0.364, 0.25))
    p.print('park', 0.8, 0.36, (0.12, 0.364, 0.25), (0, 0, 180))
    R = random.Random(11)
    for i in range(34 if not p.lo else 12):
        x, y, a, h, out = 0.12 + (R.random() - 0.5) * 0.78, (R.random() - 0.5) * 0.5, R.random() * 6.283, 0.3 + R.random() * 0.4, 0.05 + R.random() * 0.2
        c, s, w = math.cos(a), math.sin(a), 0.022 if not p.lo else 0.05
        q = [(x, y, 0.5, w), (x + c * out * 0.4, y + s * out * 0.4, 0.5 + h * 0.6, w * 0.8), (x + c * out, y + s * out, 0.5 + h, 0.004)]
        for A, B in zip(q, q[1:]):
            V = [(A[0] - s * A[3], A[1] + c * A[3], A[2]), (A[0] + s * A[3], A[1] - c * A[3], A[2]), (B[0] + s * B[3], B[1] - c * B[3], B[2]), (B[0] - s * B[3], B[1] + c * B[3], B[2])]
            col = ('#7fae4a', '#5c9a4e', '#b7b45a')[i % 3]
            p.add(V, [[0, 1, 2, 3]], col)
            p.add(V[::-1], [[0, 1, 2, 3]], col)


@piece('glowpost')
def glowpost(p):
    """a waist-high lamp along the park's edge"""
    p.lathe(INK, [(0.17, 0), (0.17, 0.07), (0.1, 0.12), (0.1, 0.66)], n=14)
    p.lathe('#a9eef2', [(0.085, 0.66), (0.085, 0.88)], n=14, kind='G')
    p.lathe(INK, [(0.12, 0.88), (0.12, 0.95), (0.05, 1.0), (0, 1.0)], n=14)
    for a in range(3):
        p.box(INK, (0.02, 0.02, 0.24), (math.cos(a * 2.094) * 0.095, math.sin(a * 2.094) * 0.095, 0.77), 0, fine=True)


@piece('panel')
def panel(p):
    """a case of bills lit from inside, on both its faces: it stands round what the survey has as a bare box by the kerb"""
    p.box(DARK, (2.06, 0.64, 0.14), (0, 0, 0.07), 0.03)
    p.box(INK, (1.98, 0.54, 1.96), (0, 0, 1.06), 0.04)
    p.slab(CYAN, [(-1.03, 2.04), (-1.03, 2.12), (1.03, 2.24), (1.03, 2.04)], -0.31, 0.31)
    for r, cells in ((0, ('ad_b', 'live')), (180, ('ad_c', 'ad_a'))):
        p.at(rot=(0, 0, r))
        for x, cell in zip((-0.47, 0.47), cells):
            p.print(cell, 0.86, 1.29, (x, -0.278, 1.24), kind='G')
        p.print('park', 0.6, 0.3, (-0.6, -0.278, 0.38))
        p.box('#39c6d2', (1.9, 0.02, 0.04), (0, -0.28, 0.2), 0, 'G')
    p.at()
    for s in (-1, 1):
        p.print('spine', 0.2, 1.6, (s * 0.998, 0, 1.1), (0, 0, s * 90), kind='G')


@piece('booth')
def booth(p):
    """the same for the survey's bare telephone box: a cabin with frosted panes, lit"""
    p.box(DARK, (1.12, 1.12, 0.12), (0, 0, 0.06), 0.03)
    p.box('#d9d2b8', (0.96, 0.96, 1.5), (0, 0, 1.52), 0, 'G')
    p.box(TEAL, (0.98, 0.98, 0.66), (0, 0, 0.44), 0.02)
    for x in (-0.48, 0.48):
        for y in (-0.48, 0.48):
            p.box(TEAL, (0.1, 0.1, 2.24), (x, y, 1.2), 0.02)
    for a in range(4):
        p.at(rot=(0, 0, a * 90))
        p.box(TEAL, (0.9, 0.05, 0.07), (0, -0.49, 1.5), 0.01)
        p.print('phone', 0.8, 0.22, (0, -0.545, 2.38), kind='G')
    p.at()
    p.slab(TEAL, [(-0.54, 2.24), (-0.54, 2.5), (-0.4, 2.62), (0.4, 2.62), (0.54, 2.5), (0.54, 2.24)], -0.54, 0.54)


@piece('stairtrim')
def stairtrim(p):
    """what the survey's stair heads went without: a name and a light over the way in, and a line of light along their
    walls. Its middle is the stair head's own, the way in to the front"""
    p.box(INK, (2.44, 0.12, 0.46), (0, -6.2, 3.38), 0.02)
    p.print('under', 2.3, 0.34, (0, -6.264, 3.38), kind='G')
    p.print('under', 2.3, 0.34, (0, -6.136, 3.38), (0, 0, 180), kind='G')
    p.box(AMBER, (0.16, 2.9, 0.05), (0, -4.4, 3.2), 0, 'G')
    p.box(INK, (0.24, 3.0, 0.05), (0, -4.4, 3.235), 0.01)
    for s in (-1, 1):
        p.box(PAPER, (0.024, 9.9, 0.3), (s * 1.15, 0, 0.5), 0)
        p.box(CYAN, (0.03, 9.9, 0.07), (s * 1.152, 0, 0.28), 0)
        p.box(PAPER, (0.024, 9.6, 0.2), (s * 0.965, 0, 0.5), 0)  # (and inside, along the way down)
        p.box('#39c6d2', (0.03, 9.6, 0.03), (s * 0.965, 0, 0.66), 0, 'G')
        for i in range(9 if not p.lo else 5):
            n = 9 if not p.lo else 5
            y = -4.9 + (i + 0.5) * 9.8 / n
            p.slab(ORANGE, [(y - 0.12, 0.36), (y, 0.36), (y + 0.06, 0.64), (y - 0.06, 0.64)], min(s * 1.14, s * 1.168), max(s * 1.14, s * 1.168), axis='x')
        p.box('#39c6d2', (0.03, 9.9, 0.03), (s * 1.152, 0, 0.7), 0, 'G')


@piece('decks')
def decks(p):
    """a rack of skateboards for hire"""
    p.box(INK, (1.3, 0.5, 0.08), (0, 0, 0.04), 0.02)
    for z, y in ((0.42, -0.1), (0.95, 0.06)):
        p.tube(CYAN, [(-0.62, y, z), (0.62, y, z)], 0.026, 6)
    for s in (-1, 1):
        p.tube(CYAN, [(s * 0.62, -0.2, 0.06), (s * 0.62, 0.12, 1.12), (s * 0.62, 0.22, 0.06)], 0.026, 6)
    for i, col in enumerate((ORANGE, '#ffe14d', PINK, TEAL, PAPER)):
        p.at((-0.46 + i * 0.23, -0.12, 0.09), (-9, 0, 0))
        p.slab(col, [(-0.07, 0), (-0.1, 0.06), (-0.1, 0.74), (-0.07, 0.8), (0.07, 0.8), (0.1, 0.74), (0.1, 0.06), (0.07, 0)], -0.012, 0.012)
        p.slab(INK, [(-0.1, 0.34), (0.1, 0.38), (0.1, 0.46), (-0.1, 0.42)], -0.016, -0.012, fine=True)
        for z in (0.16, 0.64):
            p.box(STEEL, (0.15, 0.035, 0.035), (0, -0.04, z), 0.005, fine=True)
            for s in (-1, 1):
                p.cyl(PAPER if col != PAPER else ORANGE, 0.03, 0.035, (s * 0.08 - 0.017, -0.05, z), 8, rot=(0, 90, 0), fine=True)
    p.at()


# ---------------------------------------------------------------- Spain-zaka: pots, tiles and lamps on the walls
def lathe_pot(p, x, y, r, h, col, leaf, bloom, seed):
    p.lathe(col, [(r * 0.62, 0), (r * 0.98, h * 0.86), (r * 1.1, h * 0.88), (r * 1.1, h), (r * 0.9, h), (0, h * 0.94)], (x, y, 0), 14)
    R = random.Random(seed)
    # (a mound of leaves, faceted like a gem, with the flowers standing on it)
    k, H = 1.35 * r, h * 0.92
    p.lathe(leaf, [(k * 0.75, 0), (k * 1.05, r * 0.5), (k * 0.8, r * 1.15), (k * 0.35, r * 1.5), (0, r * 1.6)], (x, y, H), 9, smooth=False)
    for i in range(16 if not p.lo else 6):
        a, e = R.random() * 6.283, 0.25 + R.random() * 1.1
        q = (x + math.cos(a) * math.cos(e) * k * 1.06, y + math.sin(a) * math.cos(e) * k * 1.06, H + r * 0.3 + math.sin(e) * r * 1.25)
        s = 0.035 + R.random() * 0.02
        p.lathe(bloom[i % len(bloom)], [(0, -s * 0.5), (s, 0), (0, s * 0.8)], q, 6, smooth=False)


@piece('pots')
def pots(p):
    """three terracotta pots in flower"""
    lathe_pot(p, -0.42, 0.02, 0.24, 0.44, '#c4663a', '#3f8a4c', ('#ff5a6e', '#ff8a96'), 2)
    lathe_pot(p, 0.12, -0.06, 0.18, 0.3, '#d98a52', '#5a9a48', ('#fff0dc', '#ffd84a'), 3)
    lathe_pot(p, 0.5, 0.06, 0.21, 0.56, '#2f69ad', '#3f8a4c', ('#ff7a2a', '#ffb14d'), 4)


@piece('walllamp', True)
def walllamp(p):
    """a wrought bracket and its lantern"""
    p.box(INK, (0.1, 0.03, 0.44), (0, -0.015, 2.72), 0.01)
    p.tube(INK, [(0, -0.02, 2.62), (0, -0.2, 2.86), (0, -0.4, 2.9), (0, -0.4, 2.8)], 0.017, 6)
    p.tube(INK, [(0, -0.02, 2.82), (0, -0.14, 2.76), (0, -0.2, 2.86)], 0.012, 5, True)
    p.lathe(INK, [(0.03, 0.34), (0.15, 0.24), (0.15, 0.2)], (0, -0.4, 2.46), 6, smooth=False)
    p.lathe(AMBER, [(0.07, -0.1), (0.12, 0.2)], (0, -0.4, 2.46), 6, 'G', smooth=False)
    p.lathe(INK, [(0, -0.15), (0.08, -0.12), (0.08, -0.09)], (0, -0.4, 2.46), 6, smooth=False)


@piece('tiles', True)
def tiles(p):
    """the street's name in painted tiles, a little roof over it"""
    p.box('#b4532a', (1.36, 0.05, 1.12), (0, -0.025, 1.8), 0.012)
    p.print('tile', 1.25, 1.0, (0, -0.053, 1.8))
    p.slab('#c4663a', [(-0.24, 2.36), (-0.24, 2.4), (0, 2.52), (0, 2.4)], -0.76, 0.76, axis='x')
    for i in range(7):
        p.tube('#d27a4a', [(-0.66 + i * 0.22, -0.25, 2.4), (-0.66 + i * 0.22, 0, 2.53)], 0.05, 6, True)


@piece('cafe')
def cafe(p):
    """a round table for two"""
    p.lathe(INK, [(0.2, 0), (0.2, 0.03), (0.035, 0.07), (0.03, 0.7)], n=12)
    p.lathe('#2f69ad', [(0, 0.7), (0.33, 0.7), (0.34, 0.715), (0.34, 0.735), (0, 0.735)], n=20)
    p.lathe(PAPER, [(0.04, 0.735), (0.05, 0.8), (0.04, 0.8), (0, 0.75)], (0.12, -0.08, 0), 10, fine=True)
    for s in (-1, 1):
        p.at((s * 0.6, 0.04, 0), (0, 0, s * 80))
        p.cyl('#d8752b', 0.19, 0.035, (0, 0, 0.44), 14)
        for a in range(4):
            c, q = math.cos(a * 1.5708 + 0.785), math.sin(a * 1.5708 + 0.785)
            p.tube(INK, [(c * 0.13, q * 0.13, 0.44), (c * 0.2, q * 0.2, 0.0)], 0.013, 5)
        p.tube(INK, [(-0.16, 0.12, 0.45), (-0.17, 0.2, 0.84), (0, 0.24, 0.92), (0.17, 0.2, 0.84), (0.16, 0.12, 0.45)], 0.015, 5)
        p.tube(INK, [(-0.165, 0.18, 0.7), (0.165, 0.18, 0.7)], 0.012, 4, True)
    p.at()


def garland(p, col, cut):
    """a metre of the lines strung over the street, along x: a flag cut on the falling line, a small lamp beside it"""
    p.tube(INK, [(-0.5, 0, 0), (0.5, 0, 0)], 0.014, 4)
    k = 0.6 * math.tan(math.radians(12))
    for s in (-1, 1):
        for c, x0, x1 in ((col, -0.3, 0.1), (cut, 0.1, 0.17)):
            V = [(x0 - k, s * 0.004, -0.62), (x1 - k, s * 0.004, -0.62), (x1, s * 0.004, -0.02), (x0, s * 0.004, -0.02)]
            p.add(V if s < 0 else V[::-1], [[0, 1, 2, 3]], c)
    p.cyl(INK, 0.03, 0.07, (0.36, 0, -0.08), 6, fine=True)
    p.lathe('#ffd9a0', [(0, -0.21), (0.055, -0.16), (0.055, -0.12), (0.02, -0.07)], (0.36, 0, 0), 8, 'G')


for _n, _c, _d in (('garland_a', ORANGE, PAPER), ('garland_b', PAPER, ORANGE), ('garland_c', TEAL, PAPER)):
    piece(_n, True)(lambda p, c=_c, d=_d: garland(p, c, d))


@piece('fragment')
def fragment(p):
    """a piece of something that came down, hung in a scaffold: OFF until the owner wants the story (heroStretch.js)"""
    S, H = 1.9, 5.6
    for x in (-S, S):
        for y in (-S, S):
            p.box(CONC, (0.62, 0.62, 0.3), (x, y, 0.15), 0.04)
            p.tube(MUSTARD, [(x, y, 0.3), (x, y, H)], 0.06, 8)
            p.cyl(INK, 0.09, 0.1, (x, y, H - 0.04), 8, fine=True)
    for z in (1.1, 3.3, H - 0.12):
        for s in (-S, S):
            p.tube(STEEL, [(-S, s, z), (S, s, z)], 0.045, 6)
            p.tube(STEEL, [(s, -S, z), (s, S, z)], 0.045, 6)
    for s in (-S, S):
        p.tube(STEEL, [(-S, s, 1.1), (S, s, 3.3)], 0.032, 6)
        p.tube(STEEL, [(s, S, 1.1), (s, -S, 3.3)], 0.032, 6)
    for a in range(4):
        p.at(rot=(0, 0, a * 90))
        p.box(PAPER, (3.1, 0.05, 0.24), (0, -S, 0.84), 0.015)
        p.print('slant', 3.06, 0.2, (0, -S - 0.03, 0.84))
    p.at()
    # the thing itself: a torn curve of hull, hung on the falling line, its broken edge still hot
    R = random.Random(11)
    p.at((0.1, 0, 3.05), (8, 12, 24))
    nu, nv = (7, 5) if p.lo else (16, 9)
    G = {}
    for i in range(nu + 1):
        for j in range(nv + 1):
            a, h = -1.25 + 2.5 * i / nu, -1.7 + 3.3 * j / nv
            e = 0.26 * R.random() if j in (0, nv) or i in (0, nu) else 0.03 * R.random()
            r = 1.12 - 0.1 * h * 0.35 - e * 0.6
            G[i, j] = [Vector((math.sin(a) * q, -math.cos(a) * q + 0.55, h - (e if j == nv else -e if j == 0 else 0))) for q in (r, r - 0.13)]
    hole = {(4, 5), (5, 5), (5, 6), (10, 2), (11, 2), (6, 5)} if not p.lo else set()
    for i in range(nu):
        for j in range(nv):
            if (i, j) in hole:
                continue
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            col = INK if (i // 2 + j // 2) % 3 else '#3b3946'
            if j == nv // 2 + 1:
                col = PAPER
            p.add([G[k][0] for k in q], [[0, 1, 2, 3]], col)
            p.add([G[k][1] for k in q], [[3, 2, 1, 0]], '#6a4a3e')
            for d, (a, b) in (((i, j - 1), (0, 1)), ((i + 1, j), (1, 2)), ((i, j + 1), (2, 3)), ((i - 1, j), (3, 0))):
                if d in hole or not (0 <= d[0] < nu and 0 <= d[1] < nv):
                    o, w = G[q[a]], G[q[b]]
                    p.add([o[0], w[0], w[1], o[1]], [[3, 2, 1, 0]], '#ff7a2a', 'G')
    for h in (-1.1, -0.2, 0.7):  # its ribs
        p.tube(STEEL, [(math.sin(a) * 0.93, -math.cos(a) * 0.93 + 0.55, h) for a in (-1.1, -0.66, -0.22, 0.22, 0.66, 1.1)], 0.05, 6)
    for k in range(5):
        p.tube((ORANGE, INK, CYAN)[k % 3], [(-0.3 + k * 0.15, -0.3, -0.9), (-0.34 + k * 0.18, 0.1, -1.4), (-0.4 + k * 0.2, 0.05, -1.9 - 0.1 * (k % 2))], 0.022, 5, True)
    p.at()
    for x, y in ((-S, -S), (S, -S), (S, S), (-S, S)):
        p.tube(INK, [(x, y, H - 0.1), (x * 0.25, y * 0.2, 4.35)], 0.026, 5)
    for a in (45, 225):  # the work lamps at its foot
        p.at((math.cos(math.radians(a)) * 1.35, math.sin(math.radians(a)) * 1.35, 0), (0, 0, a - 90))
        p.box(INK, (0.44, 0.16, 0.32), (0, 0, 0.42), 0.03, rot=(-35, 0, 0))
        p.box('#ff9a4a', (0.36, 0.02, 0.24), (0, 0.072, 0.47), 0, 'G', rot=(-35, 0, 0))
        p.tube(DARK, [(-0.2, 0, 0.03), (-0.2, 0, 0.4), (0.2, 0, 0.4), (0.2, 0, 0.03)], 0.02, 5)
    p.at()


# ================================================================ into meshes
def rays(n=26):
    out = []
    for i in range(n):  # evenly over a half ball, more of them near the pole
        z, a = math.sqrt(1 - (i + 0.5) / n), i * 2.399963
        s = math.sqrt(1 - z * z)
        out.append(Vector((math.cos(a) * s, math.sin(a) * s, z)))
    return out


RAYS, REACH = rays(), 0.75


def mesh(name, parts, sheet, wall):
    """one mesh; its colours carry the corner shade: how much of the air round each corner its neighbours take away"""
    V, F, cols, kinds, smooth, uvs = [], [], [], [], [], []
    wc = CELLS['white']
    w = ((wc.x + wc.w / 2) / SW, 1 - (wc.y + wc.h / 2) / SH)
    for vs, fs, col, kind, sm, uv in parts:
        b = len(V)
        V.extend(vs)
        for f in fs:
            F.append([b + i for i in f])
            cols.append(col)
            kinds.append(kind)
            smooth.append(sm)
            uvs.append([uv[i] for i in f] if uv else [w] * len(f))
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    order = sorted(set(kinds))
    for k in order:
        me.materials.append(sheet[k])
    me.polygons.foreach_set('material_index', [order.index(k) for k in kinds])
    me.polygons.foreach_set('use_smooth', smooth)
    lay = me.uv_layers.new(name='UVMap')
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    tree = BVHTree.FromPolygons(V, F)
    nrm = [n.vector.copy() for n in me.corner_normals]
    for p in me.polygons:
        base = lin(cols[p.index])
        for li, uv in zip(p.loop_indices, uvs[p.index]):
            lay.data[li].uv = uv
            k = 1.0
            if kinds[p.index] != 'G':
                n = nrm[li]
                q = V[me.loops[li].vertex_index]
                o = q + (p.center - q) * 0.08 + p.normal * 0.012
                t = n.orthogonal().normalized()
                bt = n.cross(t)
                hid = 0.0
                for r in RAYS:
                    d = t * r.x + bt * r.y + n * r.z
                    hit = tree.ray_cast(o, d, REACH)[3]
                    if not wall and d.z < -0.05:  # (the pavement it stands on)
                        g = -o.z / d.z
                        hit = g if hit is None else min(hit, g)
                    if wall and d.y > 0.05:  # (the wall behind it)
                        g = -o.y / d.y
                        hit = g if hit is None else min(hit, g)
                    if hit is not None and hit < REACH:
                        hid += 1 - max(hit, 0) / REACH
                k = 1 - 0.72 * min(1, hid / len(RAYS) * 1.25)
            # (the shade is a cool one: red goes first)
            at.data[li].color = (base[0] * k ** 1.15, base[1] * k ** 1.05, base[2] * k ** 0.92, 1)
    me.color_attributes.active_color = at
    return me


def main():
    draw_sheet()
    pack()
    png = os.path.join(WORK, 'sheet.png')
    print_sheet(png)
    reset()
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
        m.diffuse_color = (1, 1, 1, 1)
        sheet[k] = m
    only = os.environ.get('KIT_ONLY', '').split(',') if os.environ.get('KIT_ONLY') else None
    x = 0.0
    for name, (f, wall) in PIECES.items():
        if only and name not in only:
            continue
        n = []
        for lo in (False, True):
            p = Piece(lo)
            f(p)
            e = bpy.data.objects.new('asset_' + name + ('__lo' if lo else ''), None)
            bpy.context.scene.collection.objects.link(e)
            me = mesh(e.name[6:], p.parts, sheet, wall)
            o = bpy.data.objects.new(me.name, me)
            bpy.context.scene.collection.objects.link(o)
            o.parent = e
            e.location = (x, 9.0 if lo else 0.0, 0)
            n.append(sum(len(q.vertices) - 2 for q in me.polygons))
        print(f'{name:14s} {n[0]:6d} {n[1]:5d}')
        x += 6.0
    path = os.path.join(OUT, 'shibuya_kit.glb')
    if not only:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, export_image_format='WEBP', export_image_quality=88,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
        print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
    if PREVIEW:
        shots()
    print('DONE')


def shots():
    """what each piece looks like: its colours and prints, with soft light"""
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    sc.view_settings.view_transform = 'Standard'
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.9, 1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.75
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3.2, (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(sun)
    for m in bpy.data.materials:  # (the corner shade over the print)
        if not m.use_nodes or not m.name.endswith('_print'):
            continue
        nt = m.node_tree
        a, mx = nt.nodes.new('ShaderNodeVertexColor'), nt.nodes.new('ShaderNodeMix')
        a.layer_name, mx.data_type, mx.blend_type = 'Color', 'RGBA', 'MULTIPLY'
        mx.inputs[0].default_value = 1
        t = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
        b = nt.nodes['Principled BSDF']
        nt.links.new(t.outputs['Color'], mx.inputs[6])
        nt.links.new(a.outputs['Color'], mx.inputs[7])
        nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.8
    sc.render.resolution_x = sc.render.resolution_y = 480
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    for root in [o for o in sc.objects if o.name.startswith('asset_')]:
        kids = [o for o in root.children if o.type == 'MESH']
        for o in sc.objects:
            if o.type == 'MESH':
                o.hide_render = o not in kids
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in kids for c in o.bound_box]
        lo, hi = (Vector(tuple(f(q[i] for q in pts) for i in range(3))) for f in (min, max))
        c, r = (lo + hi) / 2, (hi - lo).length / 2
        cam.location = c + Vector((0.62, -1.4, 0.5)).normalized() * r * 2.75
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREVIEW, root.name[6:] + '.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':  # (the cities' kits borrow its shapes: build_paris_kit.py)
    main()
