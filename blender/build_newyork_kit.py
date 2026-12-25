"""THE NEW YORK KIT: what stands along the finished stretch of Christopher Street (src/render/osm/cityStretch.js, placed by
src/data/stretch/newyork.js), built from plain shapes and exported to public/models/newyork_kit.glb.

Run:  blender --background --factory-startup --python blender/build_newyork_kit.py -- public/models [preview_dir]

The tools (the print sheet, the shapes, the baked corner shade, the two tiers, the export) are the Shibuya kit's: its script
is read in and its pieces and pictures are left out, so the two kits stay one family. What is New York about this one:
bottle green, brick red, taxi yellow and steel, and light the colour of a kitchen window. Every shop, paper and company on
it is made up; the lettering is set in Inter, which Blender ships (SIL OFL 1.1). MIT.
"""
import math
import os
import random

_here = os.path.dirname(os.path.abspath(__file__))
_kit = open(os.path.join(_here, 'build_shibuya_kit.py'), encoding='utf-8').read().rstrip()
_end = _kit.index("\nif __name__ == '__main__'")
assert "'shibuya_kit.glb'" in _kit
exec(compile(_kit[:_end].replace("'shibuya_kit.glb'", "'newyork_kit.glb'"), 'kit tools', 'exec'))
PIECES.clear()
SW, SH = 2048, 1024

BOTTLE, IRON, BROWN, TAXI = '#1f5345', '#23252e', '#8a5a45', '#f2b01e'
STONE, TERRA, SKY = '#cbbda6', '#c8623a', '#2c5f9e'
WARM = '#ffc676'       # (a bulb)


# ================================================================ the print sheet
def draw_sheet():
    # the lamps' banners
    c = Cell('ban_a', 3, 8, BOTTLE)
    c.arc(30, 40, 150, 12, TAXI, 0, 120).arc(30, 40, 118, 5, PAPER, 0, 120).fall(230, 26, ORANGE, 0, 512)
    c.text('THE', 60, 236, 34, PAPER, 'en', 0.02).text('VILLAGE', 88, 292, 50, PAPER, 'en', 0.035, 0, 158)
    c.text('AFTER', 66, 350, 40, TAXI, 'en', 0.035).text('DARK', 60, 398, 44, TAXI, 'en', 0.04).rect(20, 446, 90, 6, PAPER)
    c = Cell('ban_b', 3, 8, ORANGE)
    hills(c, 26, '#ff8a4d', 9, 9, 4)
    c.fall(250, 60, INK, 0, 512).text('WEST', 70, 270, 50, PAPER, 'en', 0.04, 0, 116).text('OF', 50, 322, 40, INK, 'en', 0.035).text('SIXTH', 66, 374, 46, PAPER, 'en', 0.04, 0, 112).rect(20, 430, 80, 6, PAPER)
    # the newsstand
    c = Cell('news', 10, 2, BOTTLE)
    c.rect(0, 0, 640, 8, TAXI).rect(0, 120, 640, 8, TAXI).text('LAST EDITION', 250, 66, 70, PAPER, 'en', 0.035, 0, 440).fall(520, 22, ORANGE, 8, 120).text('NEWS', 580, 48, 28, TAXI, 'en', 0.02, 0, 90).text('& GUM', 575, 84, 28, TAXI, 'en', 0.02, 0, 90)
    R = random.Random(8)
    names = ['ORBIT', 'KERB', 'BRICK', 'NOON', 'STOOP', 'TIDE', 'LOFT', 'METER', 'HUSH', 'PIER', 'ATLAS', 'DUSK']
    cols = [ORANGE, TAXI, '#d8322b', '#2f8f8a', '#e9e1cd', SKY, '#ff7a90', '#f2e3b0', '#3a3c47', '#7fb0a0']
    for n in 'ab':
        c = Cell('mags_' + n, 6, 4, '#2a2430')
        for r in range(3):
            c.rect(0, 80 + r * 86, 384, 5, '#0f0e14')
            for i in range(6):
                x, y, col = 5 + i * 63, 6 + r * 86, cols[R.randrange(len(cols))]
                fg = INK if col in (TAXI, '#e9e1cd', '#f2e3b0', '#7fb0a0', '#ff7a90') else PAPER
                c.rect(x, y, 56, 74, col).text(names[R.randrange(12)], x + 28, y + 13, 16, fg, 'en', 0.04, 0, 48)
                k = R.randrange(4)
                if k == 0:
                    c.disc(x + 28, y + 48, 17, fg).disc(x + 34, y + 44, 13, col)
                elif k == 1:
                    for q in range(4):
                        h = 12 + q * 8 % 23
                        c.rect(x + 8 + q * 11, y + 66 - h, 8, h, fg)
                elif k == 2:
                    c.poly([(x + 8, y + 68), (x + 30, y + 28), (x + 50, y + 68)], fg)
                else:
                    c.rect(x + 7, y + 28, 42, 26, fg).rect(x + 7, y + 60, 28, 4, fg)
    # the bookshop: its window, lit from inside, and its board
    c = Cell('books', 10, 5, '#ffb763')
    c.rect(0, 0, 640, 60, '#ffd694').rect(0, 0, 640, 14, '#fff0c8')
    spine = ['#a8432f', '#1f5345', '#e8792e', '#f3dfb0', '#2c4f7e', '#7a3550', '#d9a22c', '#5b3a29', '#c8c1a4', '#38605a']
    for r in range(3):
        y1, x = 122 + r * 84, 8
        while x < 628:
            w, h = R.randrange(9, 21), R.randrange(44, 66)
            if R.random() < 0.09:
                x += R.randrange(14, 40)
                continue
            col = spine[R.randrange(10)]
            c.rect(x, y1 - h, w - 2, h, col)
            if w > 13:
                c.rect(x + 2, y1 - h + 9, w - 6, 5, '#f3dfb0' if col != '#f3dfb0' else '#a8432f')
            x += w
        c.rect(0, y1, 640, 9, '#7c4a24')
    for x in (70, 205, 330, 470, 575):  # what is put out in front, face on
        k = R.randrange(10)
        c.rect(x - 32, 236, 66, 84, spine[k]).rect(x - 24, 248, 50, 9, '#fff0c8').disc(x + 1, 284, 16, '#ffd694')
    c = Cell('booksign', 12, 2, '#23362f')
    c.rect(8, 8, 752, 4, TAXI).rect(8, 116, 752, 4, TAXI).text('SECOND ORBIT', 300, 66, 72, '#ffe2a6', 'en', 0.03, 0, 500).fall(604, 14, ORANGE, 12, 116).text('USED', 680, 46, 32, '#ffe2a6', 'en', 0.02, 0, 120).text('BOOKS', 676, 86, 32, '#ffe2a6', 'en', 0.02, 0, 120)
    # the cart
    c = Cell('cart', 8, 2, '#ffcf4a')
    c.rect(0, 0, 512, 10, '#d8322b').rect(0, 118, 512, 10, '#d8322b').text('COMET DOGS', 288, 66, 62, '#a81f1a', 'en', 0.045, 0, 400).disc(40, 64, 24, '#d8322b').disc(48, 58, 18, '#ffcf4a')
    c = Cell('cartmenu', 4, 4, '#fff0cf')
    c.rect(0, 0, 256, 46, '#d8322b').text('HOT', 128, 24, 34, PAPER, 'en', 0.05)
    for i, (a, b) in enumerate((('DOG', '4'), ('PRETZEL', '3'), ('KNISH', '5'), ('COFFEE', '2'), ('SODA', '2'))):
        c.text(a, 86, 74 + i * 38, 28, INK, 'en', 0.03, 0, 130).text(b, 222, 74 + i * 38, 32, '#d8322b', 'en', 0.05)
    # the shed's boards
    for n, s, t in (('hoard_a', 'POST NO BILLS', ''), ('hoard_b', 'KESTREL', 'SIDEWALK SHEDS')):
        c = Cell(n, 10, 2, '#2c6b57')
        for x in range(0, 640, 128):
            c.rect(x, 0, 4, 128, '#225243')
        if t:
            c.rect(150, 22, 340, 84, PAPER).text(s, 310, 52, 50, BOTTLE, 'en', 0.045, 0, 280).text(t, 310, 90, 20, ORANGE, 'en', 0.03).fall(486, 12, ORANGE, 22, 106)
        else:
            c.text(s, 170, 70, 38, '#dfe6d2', 'en', 0.03, 0, 270).text(s, 490, 60, 38, '#dfe6d2', 'en', 0.03, 0, 270)
    # bills all the same
    c = Cell('bill_a', 3, 4, '#f2b01e')
    c.disc(110, 96, 62, '#d8322b').rect(100, 40, 14, 130, INK).disc(92, 170, 20, INK).text('NIGHT', 96, 206, 44, INK, 'en', 0.045, 0, 170).text('HORNS', 96, 238, 24, INK, 'en', 0.03)
    c = Cell('bill_b', 3, 4, '#1f3f63')
    c.rect(0, 150, 192, 106, '#0f1f33')
    for x, h in ((8, 60), (40, 92), (74, 48), (100, 110), (142, 76)):
        c.rect(x, 170 - h, 28, h + 86, '#0f1f33').rect(x + 6, 182 - h, 6, 8, TAXI).rect(x + 16, 200 - h, 6, 8, TAXI)
    c.disc(142, 42, 24, PAPER).text('ROOF', 74, 204, 40, PAPER, 'en', 0.045).text('CINEMA', 96, 236, 26, ORANGE, 'en', 0.035)
    c = Cell('bill_c', 3, 4, PAPER)
    c.text('LOST', 96, 36, 54, '#d8322b', 'en', 0.05).arc(96, 122, 56, 9, INK, 20, 330).disc(144, 92, 11, ORANGE).text('ONE ORBIT', 96, 202, 28, INK, 'en', 0.035, 0, 168)
    for i in range(8):
        c.rect(4 + i * 24, 222, 20, 34, '#e0d8c4').rect(12 + i * 24, 226, 4, 24, INK)
    c = Cell('bill_d', 3, 4, '#d8492b')
    hills(c, 20, '#ee7a52', 8, 9, 4)
    c.fall(170, 34, PAPER, 0, 256).text('OPEN', 78, 168, 48, PAPER, 'en', 0.045, 0, 136).text('MIC', 60, 216, 48, INK, 'en', 0.045)
    # signs
    for n, s in (('st_a', 'CHRISTOPHER ST'), ('st_b', 'NO HONKING')):
        c = Cell(n, 7, 1, '#1d6b45')
        c.rect(3, 3, 442, 3, PAPER).rect(3, 58, 442, 3, PAPER).text(s, 224, 33, 38, PAPER, 'en', 0.02, 0, 420)
    c = Cell('mail', 4, 2, SKY)
    c.fall(248, 30, ORANGE, 0, 128).text('RELAY', 100, 44, 48, PAPER, 'en', 0.04, 0, 170).text('POST', 74, 92, 40, PAPER, 'en', 0.035)
    c = Cell('tidy', 2, 2, ORANGE)
    c.text('TOSS', 64, 40, 34, PAPER, 'en', 0.05, 0, 108).text('IT IN', 64, 84, 32, INK, 'en', 0.05, 0, 108)
    c = Cell('board', 3, 4, '#22322d')
    c.text('SOUP', 96, 44, 48, '#ffe2a6', 'en', 0.02).rect(30, 76, 132, 4, ORANGE).text('of the', 96, 100, 24, PAPER, 'en', 0.0).text('NIGHT', 96, 138, 44, PAPER, 'en', 0.02).text('tomato', 96, 188, 30, '#ff9a6a', 'en', 0.0).text('+ grilled cheese', 96, 222, 20, PAPER, 'en', 0.0, 0, 168)
    c = Cell('pay', 2, 3, '#e8e2d0')
    c.rect(14, 16, 100, 50, '#35506a').text('P', 40, 42, 36, PAPER, 'en', 0.05).rect(70, 28, 34, 6, TAXI).rect(70, 42, 26, 6, PAPER)
    for i in range(6):
        c.rect(18 + (i % 3) * 32, 84 + (i // 3) * 30, 24, 20, '#3a3c47')
    c.rect(18, 152, 92, 10, INK).rect(18, 170, 60, 6, ORANGE)
    for n, t in (('num', '119'), ('num_b', '121')):
        c = Cell(n, 2, 1, '#ffdc98')
        c.text(t, 64, 33, 46, '#4a2a1a', 'en', 0.03)
    c = Cell('price', 2, 1, PAPER)
    c.text('2 / 3', 64, 33, 40, '#d8322b', 'en', 0.05)
    c = Cell('white', 1, 1, '#ffffff')


# ================================================================ plants
def leaves(p, x, y, z, r, h, seed, cols, blooms=None, n=30):
    """a bushy clump: broad leaves turned out from its middle, and flowers on top"""
    R = random.Random(seed)
    n = n // 2 if p.lo else n
    for i in range(n):
        a, e = i * 2.39996 + R.random(), math.asin(min(1, 0.05 + 0.95 * (i + 0.5) / n))
        q = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))
        k = 0.72 + R.random() * 0.36
        c = Vector((x + q[0] * r * k, y + q[1] * r * k, z + q[2] * h * k))
        out = Vector((q[0], q[1], q[2] * 0.6 + 0.25)).normalized()
        side = out.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(out)
        s = r * (0.42 + R.random() * 0.18) * (1.35 if p.lo else 1)
        V = [c - up * s * 0.7, c + side * s * 0.5 + out * s * 0.1, c + up * s * 0.75 + out * s * 0.35, c - side * s * 0.5 + out * s * 0.1]
        p.add(V, [[0, 1, 2, 3]], cols[i % len(cols)])
        p.add(V[::-1], [[0, 1, 2, 3]], cols[i % len(cols)])
    if blooms:
        for i in range(9 if not p.lo else 4):
            a, d = i * 2.39996 + seed, r * (0.35 + 0.6 * R.random())
            q = (x + math.cos(a) * d, y + math.sin(a) * d, z + h * (1.12 - 0.5 * (d / r) ** 2))
            p.lathe(blooms[i % len(blooms)], [(0, -0.03), (r * 0.2, 0.02), (r * 0.1, 0.06), (0, 0.05)], q, 6, rot=(R.random() * 40 - 20, R.random() * 40 - 20, 0))


GREENS = ('#4d8f4a', '#3a7a4a', '#6aa84a', '#2f6a48')
GERAN, MUMS = ('#e8412c', '#ff7a5a', '#ffb0a0'), ('#f2b01e', '#ff8a2a', '#ffd76a')


def pot(p, x, y, r, h, col=TERRA):
    p.lathe(col, [(r * 0.68, 0), (r * 0.92, h * 0.78), (r * 1.08, h * 0.8), (r * 1.08, h), (r * 0.86, h), (r * 0.8, h * 0.9), (0, h * 0.9)], (x, y, 0), 14)


# ================================================================ along the kerb
@piece('lamp')
def lamp(p):
    """the crook lamp: a fluted iron post, its arm curled over like a shepherd's staff, a warm bell hung from it on the
    front side, a banner behind"""
    p.lathe(IRON, [(0.32, 0), (0.32, 0.12), (0.24, 0.2), (0.22, 0.55), (0.26, 0.62), (0.2, 0.72), (0.17, 1.1), (0.21, 1.18), (0.12, 1.3)], n=12)
    p.lathe(IRON, [(0.105, 1.25), (0.07, 5.3)], n=10)
    p.lathe(ORANGE, [(0.13, 1.3), (0.13, 1.4), (0.1, 1.42)], n=12, fine=True)
    for z in (3.9, 5.25):
        p.lathe(IRON, [(0.08, -0.07), (0.13, 0), (0.08, 0.07)], (0, 0, z), 10)
    arc = [(0, -0.62 + 0.62 * math.cos(math.radians(a)), 5.3 + 0.78 * math.sin(math.radians(a))) for a in range(0, 200, 18)]
    p.tube(IRON, arc, 0.055, 6)
    end = arc[-1]
    # (the scroll in the crook: a curl that closes on itself)
    curl = [(0, -0.42 - (0.34 - 0.03 * k) * math.cos(0.62 * k), 5.42 + (0.34 - 0.03 * k) * math.sin(0.62 * k)) for k in range(-3, 10)]
    p.tube(IRON, [(0, -0.05, 4.66)] + curl, 0.026, 5, True)
    p.lathe(IRON, [(0.05, 0.12), (0.09, 0.02), (0.13, -0.05), (0.32, -0.2), (0.34, -0.26), (0.3, -0.26)], (0, end[1], end[2]), 14)
    p.lathe('#ffd592', [(0, -0.56), (0.13, -0.52), (0.22, -0.4), (0.25, -0.24), (0, -0.24)], (0, end[1], end[2]), 14, 'G')
    for z in (2.35, 4.2):
        p.tube(IRON, [(0, 0, z), (0, 0.82, z)], 0.022, 5)
    p.box(PAPER, (0.026, 0.66, 1.76), (0, 0.46, 3.275), 0)
    p.print('ban_a', 0.64, 1.74, (0.018, 0.46, 3.275), (0, 0, 90))
    p.print('ban_b', 0.64, 1.74, (-0.018, 0.46, 3.275), (0, 0, -90))


@piece('globe')
def globe(p):
    """the subway's lamp: a bottle green post with a big lit globe on it"""
    p.box(BOTTLE, (0.44, 0.44, 0.3), (0, 0, 0.15), 0.04)
    p.lathe(BOTTLE, [(0.18, 0.3), (0.16, 0.95), (0.2, 1.0), (0.2, 1.1), (0.1, 1.2)], n=12)
    p.lathe(BOTTLE, [(0.09, 1.2), (0.075, 2.75), (0.14, 2.82), (0.2, 2.96), (0.2, 3.02)], n=12)
    p.lathe(TAXI, [(0.21, 1.02), (0.21, 1.08)], n=12, fine=True)
    r = 0.29
    p.lathe('#ffe0a4', [(r * math.sin(math.radians(a)), 3.26 - r * math.cos(math.radians(a))) for a in (32, 55, 78, 100, 122, 145, 165)] + [(0, 3.26 + r)], n=18, kind='G')
    p.ring('#2f8f5f', r + 0.005, 0.022, (0, 0, 3.26), maj=20, mn=5)
    p.lathe(BOTTLE, [(0.07, 3.53), (0.06, 3.6), (0, 3.68)], n=8, fine=True)


@piece('hydrant')
def hydrant(p):
    p.lathe(IRON, [(0.23, 0), (0.23, 0.07), (0.15, 0.09), (0.14, 0.52), (0.18, 0.55), (0.18, 0.6)], n=14)
    p.lathe(GREY, [(0.17, 0.6), (0.17, 0.66), (0.13, 0.76), (0.05, 0.82), (0.05, 0.88), (0, 0.88)], n=14)
    for r in (0, 180):
        p.lathe(GREY, [(0.085, 0.1), (0.085, 0.22), (0.05, 0.24), (0.05, 0.28), (0, 0.28)], (0, 0, 0.42), 10, rot=(0, 90, r))
    p.lathe(ORANGE, [(0.11, 0.1), (0.11, 0.22), (0.06, 0.25), (0.06, 0.29), (0, 0.29)], (0, 0, 0.38), 12, rot=(90, 0, 0))
    p.tube(DARK, [(0.2, -0.04, 0.36), (0.18, -0.16, 0.24), (0.1, -0.24, 0.3)], 0.012, 4, True)


@piece('basket')
def basket(p):
    """the corner's wire basket, flared, full"""
    n = 18 if not p.lo else 9
    p.lathe(DARK, [(0.27, 0), (0.27, 0.05), (0, 0.05)], n=16)
    p.lathe('#3c5a50', [(0.255, 0.05), (0.335, 0.84)], n=16)   # (the bag, seen through the wire)
    for i in range(n):
        a = i / n * 6.28319
        c, s = math.cos(a), math.sin(a)
        p.tube(GREY, [(c * 0.275, s * 0.275, 0.03), (c * 0.36, s * 0.36, 0.86)], 0.014, 4)
    for r, z in ((0.3, 0.24), (0.33, 0.55), (0.37, 0.88)):
        p.ring(GREY, r, 0.022 if z < 0.8 else 0.034, (0, 0, z), maj=20, mn=5)
    p.box(DARK, (0.36, 0.02, 0.34), (0, -0.352, 0.55), 0, rot=(6, 0, 0))
    p.print('tidy', 0.32, 0.3, (0, -0.368, 0.55), (6, 0, 0))
    p.lathe('#e9e1cd', [(0.31, 0.82), (0.24, 0.94), (0.1, 0.98), (0, 0.95)], n=9, smooth=False)
    p.box('#c89b63', (0.26, 0.2, 0.12), (0.06, 0.04, 0.99), 0.01, rot=(12, 18, 25))
    p.lathe(PAPER, [(0.035, 0), (0.05, 0.16), (0, 0.16)], (-0.13, -0.08, 0.93), 8, rot=(20, -25, 0))


@piece('mailbox')
def mailbox(p):
    """the round-topped letter box"""
    for x in (-0.24, 0.24):
        for y in (-0.2, 0.2):
            p.box(INK, (0.08, 0.08, 0.2), (x, y, 0.1), 0.01)
    p.box(SKY, (0.64, 0.58, 0.76), (0, 0, 0.56), 0.03)
    top = [(0.29 * math.cos(math.radians(a)), 0.93 + 0.34 * math.sin(math.radians(a))) for a in range(0, 181, 20)]
    p.slab(SKY, top, -0.32, 0.32, axis='x')
    for a, b in ((-0.345, -0.3), (0.3, 0.345)):
        p.slab('#234d82', [(y * 1.05, 0.93 + (z - 0.93) * 1.05) for y, z in top], a, b, axis='x')
    p.box(INK, (0.46, 0.03, 0.045), (0, -0.215, 1.15), 0, rot=(-42, 0, 0))
    p.box(STEEL, (0.5, 0.05, 0.035), (0, -0.25, 1.1), 0.008)
    p.print('mail', 0.56, 0.28, (0, -0.293, 0.72))
    p.box(PAPER, (0.22, 0.012, 0.13), (0, -0.294, 0.42), 0, fine=True)
    for s in (-1, 1):
        p.print('mail', 0.5, 0.25, (s * 0.322, 0, 0.68), (0, 0, s * 90))


@piece('meter')
def meter(p):
    """where you pay to park"""
    p.box(DARK, (0.36, 0.3, 0.08), (0, 0, 0.04), 0.02)
    p.box(STEEL, (0.3, 0.24, 1.3), (0, 0, 0.72), 0.03)
    p.slab(IRON, [(-0.15, 1.36), (-0.15, 1.42), (0.13, 1.58), (0.15, 1.36)], -0.17, 0.17, axis='x')
    p.print('pay', 0.25, 0.375, (0, -0.124, 1.12))
    p.box(ORANGE, (0.31, 0.25, 0.06), (0, 0, 0.8), 0.01)


@piece('signs')
def signs(p):
    """the street's name, and what it asks of drivers, crossed on a post"""
    p.lathe(DARK, [(0.14, 0), (0.14, 0.06), (0.06, 0.1)], n=10)
    p.lathe(GREY, [(0.05, 0.05), (0.045, 3.2), (0.07, 3.22), (0, 3.3)], n=8)
    for cell, r, z in (('st_a', 0, 2.78), ('st_b', 90, 3.02)):
        p.at(rot=(0, 0, r))
        p.box(PAPER, (1.3, 0.03, 0.22), (0, 0, z), 0.004)
        print2(p, cell, 1.28, 0.2, (0, 0, z), 0.018)
    p.at()


@piece('stack')
def stack(p):
    """the striped chimney over a leaking steam main, in its little fence"""
    p.box(DARK, (0.95, 0.95, 0.08), (0, 0, 0.04), 0.02)
    p.lathe(ORANGE, [(0.36, 0.08), (0.36, 0.2), (0.3, 0.26)], n=16)
    z = 0.26
    for i in range(5):
        p.lathe((PAPER, ORANGE)[i % 2], [(0.29 - i * 0.008, z), (0.282 - i * 0.008, z + 0.42)], n=16)
        z += 0.42
    p.lathe(INK, [(0.27, z), (0.27, z + 0.05), (0.2, z + 0.05), (0.18, z - 0.1), (0, z - 0.1)], n=16)
    for a in range(4):
        p.at(rot=(0, 0, a * 90))
        p.tube(DARK, [(-0.45, -0.45, 0.05), (-0.45, -0.45, 1.0)], 0.028, 6)
        p.box(PAPER, (0.9, 0.03, 0.16), (0, -0.46, 0.86), 0.006)
        for k in range(4):
            p.slab(ORANGE, [(-0.42 + k * 0.22, 0.785), (-0.32 + k * 0.22, 0.785), (-0.25 + k * 0.22, 0.935), (-0.35 + k * 0.22, 0.935)], -0.478, -0.474)
    p.at()


# ================================================================ what trades on the pavement
@piece('newsstand')
def newsstand(p):
    """the newsstand: a bottle green hut, its hatch lit, papers stacked on the shelf and magazines either side"""
    W, D = 3.0, 1.3
    p.box(DARK, (W, D, 0.12), (0, 0, 0.06), 0.02)
    p.box(BOTTLE, (W, 0.08, 2.3), (0, D / 2 - 0.04, 1.27), 0.01)
    for s in (-1, 1):
        p.box(BOTTLE, (0.08, D, 2.3), (s * (W / 2 - 0.04), 0, 1.27), 0.01)
        p.print('hoard_a', 1.1, 0.24, (s * (W / 2 + 0.004), 0, 0.5), (0, 0, s * 90))
        for i, b in enumerate(('bill_a', 'bill_c') if s < 0 else ('bill_d', 'bill_b')):
            p.print(b, 0.5, 0.67, (s * (W / 2 + 0.005), -0.29 + i * 0.58, 1.55), (0, (1.5, -2)[i], s * 90))
        # the racks
        p.box(IRON, (0.96, 0.1, 1.66), (s * 0.98, -D / 2 + 0.06, 1.35), 0.02)
        p.print('mags_' + ('a' if s < 0 else 'b'), 0.88, 1.52, (s * 0.98, -D / 2, 1.36), kind='G', part=(0, 0, 0.67, 1), tint='#efdcb6')
        for z in (0.82, 1.33, 1.84):
            p.box(STEEL, (0.92, 0.05, 0.035), (s * 0.98, -D / 2 - 0.02, z - 0.18), 0.006, fine=True)
        p.box(TAXI, (0.05, 0.05, 1.7), (s * 0.475, -D / 2 + 0.03, 1.35), 0.01)
    # the hatch: a warm box, sweets on its shelves, and the counter with the day's papers
    p.box('#ffbd66', (0.9, 0.02, 1.2), (0, 0.42, 1.6), 0, 'G')
    p.print('mags_b', 0.86, 0.5, (0, 0.4, 1.86), kind='G', part=(0, 0, 1, 0.66), tint='#ffe2b0')
    p.box('#e0a055', (0.9, 0.9, 0.03), (0, 0, 2.2), 0, 'G')
    p.box(BOTTLE, (0.98, 0.1, 0.92), (0, -D / 2 + 0.06, 0.58), 0.02)
    p.box(WOOD, (2.9, 0.36, 0.06), (0, -D / 2 - 0.01, 0.52), 0.015)
    p.box('#c98f55', (1.0, 0.5, 0.06), (0, -D / 2 + 0.05, 1.06), 0.015)
    for i, x in enumerate((-1.2, -0.76, 0.76, 1.2, -0.05)):
        h = (0.16, 0.24, 0.2, 0.12, 0.18)[i]
        p.box('#e6dcc3', (0.36, 0.26, h), (x, -D / 2 - 0.05, 0.55 + h / 2), 0.008, rot=(0, 0, (3, -4, 2, 5, -3)[i]))
        p.box(INK, (0.3, 0.05, 0.004), (x, -D / 2 + 0.03, 0.552 + h), 0, fine=True)
        p.box(GREY, (0.14, 0.1, 0.004), (x - 0.07, -D / 2 - 0.07, 0.552 + h), 0, fine=True)
    for i in range(7):
        p.cyl((ORANGE, TAXI, '#2f8f8a', PAPER, '#d8322b')[i % 5], 0.045, 0.11, (-0.36 + i * 0.12, -D / 2 - 0.04, 1.09), 8, fine=True)
    # the roof, its lit board, a row of bulbs under the eave
    p.box(IRON, (W + 0.36, D + 0.7, 0.1), (0, -0.18, 2.47), 0.03)
    p.box(BOTTLE, (W + 0.2, 0.12, 0.56), (0, -D / 2 - 0.2, 2.8), 0.02)
    p.print('news', W + 0.1, 0.5, (0, -D / 2 - 0.265, 2.8), kind='G', tint='#ffdca8')
    for i in range(7):
        p.lathe(WARM, [(0, -0.1), (0.045, -0.06), (0.045, -0.02), (0.02, 0.01)], (-1.5 + i * 0.5, -D / 2 - 0.36, 2.41), 8, 'G')


@piece('cart')
def cart(p):
    """the hot dog cart: a steel box on wheels, a lit front, a pan with its lid up, a striped umbrella"""
    p.box('#c6cdd0', (1.7, 0.84, 0.66), (0, 0, 0.72), 0.04)
    p.box(STEEL, (1.78, 0.92, 0.05), (0, 0, 1.07), 0.015)
    p.print('cart', 1.5, 0.375, (0, -0.424, 0.86), kind='G')
    p.box('#d8322b', (1.62, 0.02, 0.07), (0, -0.425, 0.6), 0)
    for x in (-0.55, 0.55):
        for s in (-1, 1):
            p.ring(RUBBER, 0.24, 0.05, (x, s * 0.34, 0.29), (90, 0, 0), 18, 6, s > 0)
            p.lathe(TAXI, [(0.16, -0.03), (0.16, 0.03), (0, 0.04)], (x, s * 0.36, 0.29), 10, rot=(90, 0, 0), fine=s > 0)
    # on top: the pan and what is in it, a glass case lit inside, bottles
    p.box(DARK, (0.62, 0.52, 0.06), (0.42, 0.05, 1.12), 0.012)
    for i in range(5):
        p.lathe('#c4552c', [(0, 0), (0.035, 0.03), (0.035, 0.4), (0, 0.43)], (0.2 + i * 0.105, -0.17, 1.17), 6, rot=(-90, 0, 0), fine=i % 2 == 1)
    p.box(STEEL, (0.64, 0.03, 0.42), (0.42, 0.34, 1.34), 0.01, rot=(-14, 0, 0))
    p.box('#ffbe5e', (0.62, 0.5, 0.42), (-0.4, 0.08, 1.31), 0.01, 'G')
    p.box(STEEL, (0.7, 0.58, 0.04), (-0.4, 0.08, 1.54), 0.01)
    for i in range(3):
        p.ring('#8a4a1e', 0.075, 0.024, (-0.6 + i * 0.2, -0.185, 1.3), (90, 0, 0), 10, 5)
    for i, col in enumerate(('#d8322b', TAXI, '#e9e1cd')):
        p.cyl(col, 0.035, 0.17, (i * 0.09, -0.36, 1.1), 8, r2=0.03)
        p.lathe(col, [(0.015, 0), (0.006, 0.05), (0, 0.05)], (i * 0.09, -0.36, 1.27), 6, fine=True)
    p.box(IRON, (0.05, 0.44, 0.44), (0.885, 0, 0.8), 0.01)
    p.print('cartmenu', 0.42, 0.42, (0.915, 0, 0.8), (0, 0, 90), kind='G', tint='#ffe6bd')
    # the umbrella: eight gores, a straight valance
    p.tube(GREY, [(0, 0.1, 1.05), (0, 0.1, 2.72)], 0.03, 8)
    n = 8
    for i in range(n):
        col = ('#d8322b', '#ffd35a')[i % 2]
        a, b = i / n * 6.28319, (i + 1) / n * 6.28319
        P = [(0, 0.1, 2.74)] + [(math.cos(t) * r, 0.1 + math.sin(t) * r, z) for r, z in ((0.62, 2.6), (1.18, 2.24), (1.18, 2.09)) for t in (a, b)]
        for k in (1, -1):
            p.add(P, [q[::k] for q in ([0, 1, 2], [1, 3, 4, 2], [3, 5, 6, 4])], col if k > 0 else '#c98a4a')
    p.lathe(TAXI, [(0.05, 2.72), (0.05, 2.78), (0, 2.86)], (0, 0.1, 0), 8, fine=True)
    p.lathe(WARM, [(0, -0.12), (0.06, -0.08), (0.06, -0.02), (0.02, 0.02)], (0, -0.12, 2.32), 8, 'G')


@piece('produce')
def produce(p):
    """the grocer's steps: crates of fruit in three rows, and prices"""
    fruit = (('#e8792e', '#d8322b', '#8fbf3f', '#f2b01e'), ('#f2d13a', '#e8792e', '#7a3550', '#d8322b'), ('#6aa84a', '#f2b01e', '#d8322b', '#4d8f4a'))
    for r in range(3):
        y, z = -0.42 + r * 0.36, 0.42 + r * 0.24
        p.box(BOTTLE, (2.3, 0.06, z), (0, y - 0.17, z / 2), 0.01, fine=r > 0)
        for i in range(4):
            x, col = -0.84 + i * 0.56, fruit[r][i]
            p.box('#c98f55', (0.53, 0.35, 0.16), (x, y, z + 0.05), 0.01, rot=(14, 0, 0))
            p.box(col, (0.47, 0.29, 0.05), (x, y - 0.01, z + 0.12), 0.01, rot=(14, 0, 0))
            for k in range(12):
                u, v = (k % 4 - 1.5) * 0.112 + (k // 4 % 2) * 0.03, (k // 4 - 1) * 0.095
                p.lathe(col, [(0.03, -0.045), (0.06, 0.0), (0.045, 0.045), (0, 0.055)], (x + u, y - 0.01 + v, z + 0.17 + v * 0.25), 7, fine=True)
            p.print('price', 0.2, 0.1, (x, y - 0.2, z + 0.16), (-10, 0, 0))
    for s in (-1, 1):
        p.box(IRON, (0.05, 0.05, 1.0), (s * 1.12, 0.5, 0.5), 0.008)


@piece('board')
def board(p):
    for s in (-1, 1):
        p.at((0, s * 0.17, 0), (s * 11, 0, 0))
        p.box(WOOD, (0.62, 0.05, 1.02), (0, 0, 0.52), 0.015)
        p.print('board', 0.52, 0.8, (0, s * 0.03, 0.55), (0, 0, 0 if s < 0 else 180))
    p.at()


# ================================================================ the sidewalk shed
def shed(p, cell, end):
    """three metres of the scaffold shed over the pavement: along x, open below, its posts at y +-1.15; its boards face the
    street (front); a caged lamp under the deck"""
    for x in ((-1.45, 1.45) if end else (-1.45,)):
        for y in (-1.15, 1.15):
            p.tube(GREY, [(x, y, 0.05), (x, y, 2.75)], 0.05, 8)
            p.box(DARK, (0.26, 0.26, 0.05), (x, y, 0.025), 0.008)
            p.box(TAXI, (0.13, 0.13, 0.5), (x, y, 0.85), 0.02)
        for s in (-1, 1):
            p.tube(GREY, [(x, s * 1.15, 2.05), (x, s * 0.45, 2.7)], 0.03, 6, True)
        p.box(IRON, (0.12, 2.6, 0.16), (x, 0, 2.8), 0.012)
    for y in (-1.15, 1.15):
        p.box(IRON, (3.0, 0.1, 0.14), (0, y, 2.72), 0.012)
    p.box('#a97a4a', (3.0, 2.6, 0.07), (0, 0, 2.92), 0)
    for y in (-0.87, -0.29, 0.29, 0.87):
        p.box('#7d5633', (3.0, 0.03, 0.012), (0, y, 2.88), 0, fine=True)
    p.box('#2c6b57', (3.0, 0.07, 0.96), (0, -1.33, 3.36), 0)
    p.print(cell, 2.98, 0.62, (0, -1.368, 3.32))
    p.box(PAPER, (3.0, 0.1, 0.07), (0, -1.33, 3.86), 0.01)
    p.box(IRON, (0.2, 0.2, 0.05), (0, 0, 2.86), 0.01)
    p.lathe('#ffd592', [(0, -0.2), (0.075, -0.15), (0.09, -0.06), (0.05, 0)], (0, 0, 2.84), 10, 'G')
    for a in range(4):
        p.at((0, 0, 0), (0, 0, a * 45)).tube(DARK, [(-0.12, 0, 2.82), (-0.12, 0, 2.68), (0, 0, 2.6), (0.12, 0, 2.68), (0.12, 0, 2.82)], 0.01, 4, True)
    p.at()


piece('shed_a')(lambda p: shed(p, 'hoard_a', False))
piece('shed_b')(lambda p: shed(p, 'hoard_b', True))


# ================================================================ against the walls (the back at y = 0)
@piece('bookshop', True)
def bookshop(p):
    """a shopfront stood against a blank wall: a timber bay lit from inside, its board, lamps on brackets"""
    W, G = 3.3, '#2f4a40'
    p.box('#23362f', (W, 0.14, 3.0), (0, -0.07, 1.5), 0.01)
    p.box(IRON, (W + 0.04, 0.24, 0.14), (0, -0.12, 0.07), 0.02)
    # the bay: three sides, a warm room behind them
    B = [(-1.46, -0.12), (-1.12, -0.44), (1.12, -0.44), (1.46, -0.12)]
    for z0, z1, col in ((0.12, 0.72, G), (0.72, 0.8, '#c98f55'), (2.3, 2.42, G)):
        p.add([(x, y, z0) for x, y in B] + [(x, y, z1) for x, y in B], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6]], col)
    p.print('books', 2.24, 1.5, (0, -0.4, 1.55), kind='G', part=(0.1, 0, 0.85, 1))
    a = math.degrees(math.atan2(0.32, 0.34))
    for s in (-1, 1):
        p.print('books', 0.46, 1.5, (s * 1.28, -0.265, 1.55), (0, 0, s * a), kind='G', part=(0, 0, 0.15, 1) if s < 0 else (0.85, 0, 1, 1))
        for x, y in ((s * 1.12, -0.44), (s * 1.46, -0.12)):
            p.box(G, (0.08, 0.08, 1.56), (x, y, 1.56), 0.012)
        p.box('#23362f', (0.14, 0.2, 2.6), (s * (W / 2 - 0.07), -0.11, 1.3), 0.02)
        p.box(TAXI, (0.16, 0.22, 0.05), (s * (W / 2 - 0.07), -0.11, 0.86), 0.01, fine=True)
    for x in (-0.56, 0, 0.56):
        p.box(G, (0.05, 0.05, 1.56), (x, -0.44, 1.56), 0.008)
    p.box(G, (2.24, 0.05, 0.05), (0, -0.44, 1.98), 0.008)
    # the board and its lamps
    p.box('#23362f', (W + 0.06, 0.28, 0.56), (0, -0.18, 2.72), 0.03)
    p.print('booksign', 3.12, 0.5, (0, -0.324, 2.72), kind='G', tint='#f0c890')
    p.box('#c98f55', (W + 0.14, 0.4, 0.08), (0, -0.2, 3.04), 0.02)
    for x in (-1.05, 0, 1.05):
        p.tube(IRON, [(x, -0.36, 3.04), (x, -0.58, 3.14), (x, -0.7, 3.08)], 0.018, 5)
        p.lathe(IRON, [(0.03, 0.06), (0.05, 0.02), (0.12, -0.07), (0.11, -0.07)], (x, -0.7, 3.04), 10)
        p.lathe(WARM, [(0, -0.12), (0.06, -0.1), (0.08, -0.06), (0, -0.06)], (x, -0.7, 3.04), 8, 'G')


def stoop(p, num, door):
    """a brownstone's steps up to its door, iron rails, a lamp each side, pots on the treads"""
    for i in range(4):
        d = 1.46 - i * 0.32
        p.box((BROWN, '#94634d')[i % 2], (1.7, d, 0.19), (0, -d / 2, 0.095 + i * 0.19), 0.02)
        p.box('#b07a62', (1.74, 0.1, 0.05), (0, -d + 0.04, 0.165 + i * 0.19), 0.012, fine=True)
    # the door, its surround and the light over it
    p.box(STONE, (1.76, 0.2, 0.3), (0, -0.1, 3.4), 0.03)
    p.box(STONE, (1.96, 0.3, 0.1), (0, -0.15, 3.58), 0.03)
    for s in (-1, 1):
        p.box(STONE, (0.26, 0.18, 2.5), (s * 0.72, -0.09, 2.0), 0.025)
    p.box(door[0], (1.18, 0.06, 2.0), (0, -0.05, 1.76), 0.01)
    for s in (-1, 1):
        for z, h in ((1.18, 0.56), (2.1, 1.0)):
            p.box(door[1], (0.42, 0.02, h), (s * 0.27, -0.085, z), 0.004)
            p.box(door[2], (0.33, 0.02, h - 0.1), (s * 0.27, -0.095, z), 0.004, fine=True)
    p.lathe(TAXI, [(0.04, 0), (0.045, 0.03), (0, 0.05)], (0.08, -0.09, 1.66), 10, rot=(90, 0, 0))
    p.print(num, 0.9, 0.34, (0, -0.09, 2.98), kind='G')
    for s in (-1, 1):
        p.box(IRON, (0.12, 0.14, 0.06), (s * 0.72, -0.22, 2.55), 0.01)
        p.lathe(WARM, [(0.05, 0), (0.09, 0.05), (0.1, 0.26), (0.06, 0.3)], (s * 0.72, -0.26, 2.2), 8, 'G')
        p.lathe(IRON, [(0.12, 0.28), (0.06, 0.38), (0, 0.42)], (s * 0.72, -0.26, 2.2), 8)
        # the rail
        p.tube(IRON, [(s * 0.8, -1.42, 1.0), (s * 0.8, -0.32, 1.66), (s * 0.8, -0.1, 1.66)], 0.034, 6)
        p.tube(IRON, [(s * 0.8, -1.42, 0.05), (s * 0.8, -1.42, 1.0)], 0.045, 8)
        p.lathe(IRON, [(0.05, 1.0), (0.075, 1.07), (0.05, 1.14), (0, 1.17)], (s * 0.8, -1.42, 0), 8)
        for k in range(6):
            y = -1.24 + k * 0.18
            p.tube(IRON, [(s * 0.8, y, 0.2 + k * 0.1), (s * 0.8, y, 1.1 + k * 0.105)], 0.013, 4, True)
    p.at((0, 0, 0.19))
    pot(p, -0.52, -1.28, 0.14, 0.24)
    leaves(p, -0.52, -1.28, 0.26, 0.2, 0.26, 4, GREENS, GERAN, 22)
    p.at((0, 0, 0.38))
    pot(p, 0.54, -0.96, 0.13, 0.22, '#2f8f8a')
    leaves(p, 0.54, -0.96, 0.24, 0.18, 0.3, 9, GREENS, MUMS, 22)
    p.at()


@piece('stoop', True)
def stoop_a(p):
    stoop(p, 'num', ('#b8362a', '#8f261d', '#c94a3a'))


@piece('stoop_b', True)
def stoop_b(p):
    """next door's: the same mason, another number, another tin of paint"""
    stoop(p, 'num_b', ('#2b6a78', '#1d4c58', '#3f8a96'))


@piece('pots')
def pots(p):
    """three pots by a door"""
    for x, y, r, h, col, bl, s in ((-0.34, 0.03, 0.22, 0.4, TERRA, GERAN, 2), (0.14, 0.07, 0.17, 0.3, '#2f8f8a', MUMS, 5), (0.44, -0.07, 0.13, 0.2, '#d9a22c', None, 7)):
        pot(p, x, y, r, h, col)
        leaves(p, x, y, h, r * 1.35, 0.28 + r * 0.7, s, GREENS, bl, 26)


@piece('tub')
def tub(p):
    """a square planter with a clipped ball in it and small lamps wound round"""
    p.box('#2f4a40', (0.66, 0.66, 0.56), (0, 0, 0.3), 0.03)
    for z in (0.08, 0.54):
        p.box(TAXI, (0.68, 0.68, 0.035), (0, 0, z), 0.008)
    p.box('#4b3c34', (0.56, 0.56, 0.03), (0, 0, 0.58), 0)
    p.tube('#6b4a30', [(0, 0, 0.55), (0, 0, 0.95)], 0.045, 6)
    p.lathe('#35704a', [(0, 0.86), (0.3, 1.0), (0.37, 1.22), (0.28, 1.46), (0, 1.58)], n=12)
    leaves(p, 0, 0, 1.0, 0.36, 0.5, 11, GREENS, None, 60)
    leaves(p, 0, 0, 0.6, 0.3, 0.2, 12, GREENS, MUMS, 18)
    for i in range(16):
        a, z = i * 2.4, 0.98 + i * 0.034
        r = 0.42 * math.sqrt(max(0.05, 1 - ((z - 1.22) / 0.42) ** 2)) + 0.02
        p.lathe(WARM, [(0, -0.03), (0.03, 0), (0, 0.03)], (math.cos(a) * r, math.sin(a) * r, z), 6, 'G', fine=i % 2 == 1)


@piece('winbox', True)
def winbox(p):
    """a window box running over with flowers, on two brackets"""
    p.box('#2f4a40', (1.5, 0.28, 0.24), (0, -0.17, 0.12), 0.02)
    p.box(TAXI, (1.52, 0.3, 0.03), (0, -0.17, 0.22), 0.006, fine=True)
    for x in (-0.55, 0.55):
        p.tube(IRON, [(x, -0.02, -0.2), (x, -0.26, 0.0)], 0.018, 5)
    for i in range(5):
        leaves(p, -0.6 + i * 0.3, -0.18, 0.2, 0.17, 0.2, 20 + i, GREENS, (GERAN, MUMS)[i % 2], 14)
        leaves(p, -0.6 + i * 0.3, -0.31, 0.02, 0.1, 0.16, 30 + i, GREENS, None, 8)


@piece('bills', True)
def bills(p):
    """a run of bills pasted on a wall, old ones under new"""
    p.box('#6e4a3c', (2.9, 0.02, 1.62), (0, -0.01, 1.62), 0)
    for i, (cell, x, r) in enumerate((('bill_b', -1.05, 1.5), ('bill_a', -0.36, -1), ('bill_d', 0.36, 1), ('bill_c', 1.05, -2))):
        p.print(cell, 0.72, 0.96, (x, -0.03 - i * 0.002, 1.78 + (i % 2) * 0.06), (0, r, 0))
    for i, (x, s) in enumerate(((-1.1, 0.42), (-0.55, 0.4), (0.0, 0.42), (0.55, 0.4), (1.1, 0.42))):
        p.print('tidy', s, s, (x, -0.026, 1.06), (0, i * 3 - 6, 0), fine=True)


@piece('standpipe', True)
def standpipe(p):
    """the firemen's twin inlet"""
    p.box('#b8322a', (0.5, 0.03, 0.42), (0, -0.015, 0.78), 0.008)
    p.lathe('#c9962c', [(0.12, 0), (0.12, 0.12), (0.09, 0.2)], (0, 0, 0.72), 10, rot=(90, 0, 0))
    for s in (-1, 1):
        p.lathe('#c9962c', [(0.075, 0), (0.075, 0.17), (0.1, 0.18), (0.1, 0.24), (0, 0.25)], (s * 0.05, -0.14, 0.72), 10, rot=(90, 0, s * 38))


@piece('hatch')
def hatch(p):
    """the cellar's steel doors, shut, let into the pavement"""
    p.box(DARK, (1.5, 1.3, 0.03), (0, 0, 0.015), 0.004)
    for s in (-1, 1):
        p.box(STEEL, (0.7, 1.2, 0.03), (s * 0.36, 0, 0.032), 0.006)
        p.box(DARK, (0.05, 0.16, 0.03), (s * 0.09, -0.3, 0.05), 0.006, fine=True)
        for k in range(5):
            p.box('#a9b2b8', (0.6, 0.05, 0.008), (s * 0.36, -0.46 + k * 0.23, 0.05), 0, fine=True)


# ================================================================ strung over the street
def bulbs(p, sag, glow):
    """a metre of cord with bulbs on it, along x"""
    p.tube(INK, [(-0.5, 0, 0), (0.5, 0, 0)], 0.013, 4)
    for x in (-0.25, 0.25):
        p.cyl(INK, 0.032, 0.09, (x, 0, -0.1 - sag), 6, fine=True)
        p.lathe(glow, [(0, -0.27 - sag), (0.062, -0.21 - sag), (0.07, -0.16 - sag), (0.028, -0.09 - sag)], (x, 0, 0), 8, 'G')


piece('garland_a', True)(lambda p: bulbs(p, 0, '#ffcf82'))
piece('garland_b', True)(lambda p: bulbs(p, 0.02, '#ffb45c'))
piece('garland_c', True)(lambda p: bulbs(p, 0, '#ffe2a8'))

main()
