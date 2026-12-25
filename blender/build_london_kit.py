"""THE LONDON KIT: what stands on the finished stretch at Covent Garden (src/data/stretch/london.js, put up by
src/render/osm/cityStretch.js), built here from plain shapes and exported to public/models/london_kit.glb.

Run:  blender --background --factory-startup --python blender/build_london_kit.py -- public/models [preview_dir]

The same family as the Shibuya kit, and made with its tools: the print sheet, the shapes, the corner shade and the
preview pictures are taken from build_shibuya_kit.py as they are, so a chamfer or a shadow is the same in both cities.
Only what is drawn and what is built is London's: black iron with a little gold, post-box red, bottle green, cream, and
the warm lamps that make its islands at night. Every pub, stall and company here is made up, and so is the lettering on
the telephone box and the pillar box: no crown, no cypher, no roundel. Font: Inter (SIL OFL 1.1), as Blender ships it.
Conventions as there: front = -Y, up = +Z; a piece for a wall has its back at y = 0. MIT.
"""
# flake8: noqa: F821,F811 (the names come from the Shibuya kit)
import os

# the Shibuya kit's tools, without its last lines (which would build Shibuya) and without its pieces
_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_shibuya_kit.py')
with open(_src, encoding='utf-8') as _f:
    _code = _f.read().rstrip()
_end = _code.rfind("\nif __name__ == '__main__':")
assert _end > 0
exec(compile(_code[:_end] + '\n', _src, 'exec'), globals())
PIECES.clear()
SW, SH = 2048, 768

INK, IRON, GOLD, PAPER = '#1b1a22', '#25252f', '#dba43c', '#f3ead6'
RED, OXBLOOD, GREEN, BLUE, ORANGE = '#cf2a1e', '#7c2030', '#1e5142', '#27477f', '#ff5a1f'
OAK, OAK_B, OAK_D, STONE, STEEL, GLASS = '#a56f3e', '#96633a', '#70472a', '#b9b1a2', '#98a1a8', '#b9d3d6'
LAMP = '#f0b25e'
LEAF, LEAF_D, LEAF_L = '#4f8a45', '#2f6340', '#83ad4e'
WARM, WARMER = '#ffdf9e', '#ffc873'
PINK, LILAC, YELLOW, WHITE = '#ef5f8c', '#8f6ad0', '#ffc832', '#fff6e6'


def slate(c):
    """a chalk board, wiped more than once"""
    for i in range(7):
        c.fall(30 + i * c.w / 6, 16 + (i * 7) % 13, '#2c3133')
    return c


def draw_sheet():
    # the pub's board: a comet over a kettle, on the falling line
    c = Cell('pub', 5, 6, BLUE)
    c.rect(0, 0, 320, 12, GOLD).rect(0, 372, 320, 12, GOLD).rect(0, 0, 12, 384, GOLD).rect(308, 0, 12, 384, GOLD)
    c.disc(160, 150, 92, '#365b9c').disc(160, 150, 74, '#4c77b8')
    c.poly([(214, 30), (262, 46), (170, 172), (138, 160)], ORANGE).poly([(230, 34), (250, 41), (166, 160), (150, 154)], YELLOW)
    c.poly([(98, 176), (196, 176), (214, 232), (80, 232)], PAPER).rect(74, 230, 146, 14, INK).rect(118, 162, 58, 16, PAPER).disc(147, 156, 9, GOLD)
    c.arc(147, 172, 62, 11, INK, 200, 340).poly([(204, 196), (242, 170), (250, 180), (212, 222)], PAPER)
    c.rect(12, 262, 296, 84, INK).text('THE COMET', 160, 287, 34, GOLD, 'en', 0.03, 0, 270).text('& KETTLE', 160, 324, 34, PAPER, 'en', 0.03, 0, 230)
    # lettering strips
    c = Cell('telephone', 5, 1, WHITE)
    c.text('TELEPHONE', 160, 32, 40, INK, 'en', 0.02, 0, 290)
    c = Cell('letters', 3, 2, WHITE)
    c.rect(0, 0, 192, 26, INK).text('LETTERS', 96, 13, 18, WHITE, 'en', 0.02)
    for i, s in enumerate(('MON - FRI   5.30 PM', 'SATURDAY   12 NOON', 'NEXT  TUES')):
        c.text(s, 96, 46 + i * 27, 15, INK, 'en', 0.012, 0, 168)
    c.rect(18, 116, 156, 4, RED)
    c = Cell('flowers', 8, 1, GREEN)
    c.text('BLOOM & BARROW', 256, 32, 42, PAPER, 'en', 0.03, 0, 440).disc(18, 32, 9, PINK).disc(494, 32, 9, YELLOW)
    c = Cell('fruit', 8, 1, OXBLOOD)
    c.text('PIP & SONS   FRUITERERS', 256, 32, 38, PAPER, 'en', 0.03, 0, 470)
    c = Cell('tea', 8, 1, BLUE)
    c.text('SECOND CUP  TEA & BUNS', 256, 32, 38, PAPER, 'en', 0.03, 0, 460)
    # the market's shop names, over its open front
    for n, t, col in (('shop_a', 'LARK & LANTERN', GREEN), ('shop_b', 'THISTLE & TWINE', OXBLOOD), ('shop_c', 'NUMBER NINE', BLUE), ('shop_d', 'MARKET ROW', INK)):
        c = Cell(n, 8, 1, col)
        c.rect(6, 5, 500, 2, GOLD).rect(6, 57, 500, 2, GOLD).text(t, 256, 32, 40, PAPER, 'en', 0.03, 0, 440)
    # awning cloth: broad stripes, a gold hem
    for n, a in (('cloth_g', GREEN), ('cloth_r', RED)):
        c = Cell(n, 6, 2, PAPER)
        for i in range(6):
            c.rect(i * 64, 0, 32, 128, a)
        c.rect(0, 116, 384, 12, GOLD)
    # chalk boards
    c = slate(Cell('chalk_a', 3, 5, '#24282a'))
    c.text('TODAY', 96, 34, 32, WHITE, 'en', 0.012).rect(34, 58, 124, 4, YELLOW)
    c.text('PIE', 96, 100, 60, YELLOW, 'en', 0.02).text('& MASH', 96, 150, 36, WHITE, 'en', 0.012).text('9.50', 96, 200, 40, PINK, 'en', 0.012)
    c.arc(96, 292, 54, 6, WHITE, 180, 360).rect(38, 290, 116, 6, WHITE)
    for i in range(3):
        c.fall(76 + i * 24, 5, WHITE, 220, 236)
    c = slate(Cell('chalk_b', 3, 5, '#24282a'))
    c.text('FRESH', 96, 36, 38, WHITE, 'en', 0.014).text('FLOWERS', 96, 76, 32, PINK, 'en', 0.014, 0, 168)
    for x, y, col in ((60, 156, PINK), (104, 134, YELLOW), (138, 170, LILAC)):
        c.poly([(x - 2, y), (x + 3, y), (100, 262), (94, 262)], LEAF_L)
        for i in range(6):
            c.disc(x + math.cos(i * 1.047) * 14, y + math.sin(i * 1.047) * 14, 10, col, 14)
        c.disc(x, y, 8, WHITE, 14)
    c.text('5 A BUNCH', 96, 290, 27, YELLOW, 'en', 0.012, 0, 164)
    c = slate(Cell('chalk_c', 4, 2, '#24282a'))
    c.text('TEA 2.20   BUN 1.80', 128, 40, 23, WHITE, 'en', 0.01, 0, 228).text('SOUP OF THE DAY', 128, 84, 23, YELLOW, 'en', 0.01, 0, 220)
    # way signs
    for n, s, t in (('way_a', 'The Piazza', '1 min'), ('way_b', 'Strand', '5 min'), ('way_c', 'Seven Dials', '6 min')):
        c = Cell(n, 5, 1, IRON)
        c.rect(0, 0, 320, 4, GOLD).rect(0, 60, 320, 4, GOLD).text(s, 118, 32, 32, PAPER, 'en', 0.015, 0, 190).text(t, 268, 32, 18, GOLD, 'en', 0.01)
    c = Cell('map', 4, 5, PAPER)
    for a, b, w in (((20, -10), (120, 340), 20), ((-10, 120), (270, 60), 18), ((-10, 250), (270, 190), 14), ((190, -10), (240, 340), 12), ((-10, 30), (60, 330), 8)):
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized() * w / 2
        c.poly([(a[0] - d.y, a[1] + d.x), (b[0] - d.y, b[1] + d.x), (b[0] + d.y, b[1] - d.x), (a[0] + d.y, a[1] - d.x)], '#cdbf9f')
    c.rect(104, 112, 84, 72, '#d8923f').disc(84, 150, 11, ORANGE).arc(84, 150, 24, 5, ORANGE)
    c.rect(0, 0, 256, 40, INK).text('YOU ARE HERE', 128, 20, 23, PAPER, 'en', 0.02).rect(0, 290, 256, 30, GREEN).text('COVENT GARDEN', 128, 305, 18, PAPER, 'en', 0.015)
    # front pages and picture cards on the kiosk
    c = Cell('papers', 6, 3, INK)
    for i in range(4):
        x = 8 + i * 94
        c.rect(x, 10, 86, 172, (PAPER, '#f7d9c4', WHITE, '#dfe6e0')[i]).rect(x + 6, 18, 74, 20, (INK, OXBLOOD, BLUE, GREEN)[i]).text(('EVENTIDE', 'THE LODGER', 'LAMPLIGHT', 'WEATHER')[i], x + 43, 28, 13, WHITE, 'en', 0.01, 0, 66)
        c.rect(x + 6, 46, 74, 58, ('#7d8f99', '#d08a5a', '#4f8a8c', '#9a86b8')[i]).disc(x + 30 + i * 8, 74, 17, (YELLOW, PAPER, ORANGE, WHITE)[i])
        for k in range(6):
            c.rect(x + 6 + (k % 2) * 39, 112 + (k // 2) * 21, 33, 12, '#8c8788')
    c = Cell('cards', 4, 3, OAK_D)
    for i in range(20):
        x, y = 6 + (i % 5) * 50, 4 + (i // 5) * 47
        c.rect(x, y, 44, 40, (BLUE, '#e89a4c', '#5b9c8a', RED, '#e7d08c', LILAC, '#3d7ab8')[i * 3 % 7]).disc(x + 12 + (i * 7) % 20, y + 13, 8, (PAPER, YELLOW)[i % 2], 14).rect(x, y + 27, 44, 13, (INK, GREEN, PAPER)[i % 3])
    for n, s, col in (('tag_a', '3 FOR 2', YELLOW), ('tag_b', '1.20', WHITE), ('tag_c', 'RIPE!', '#ffb0a0')):
        Cell(n, 2, 1, col).text(s, 64, 32, 34, INK, 'en', 0.025, 0, 112)
    Cell('bin', 2, 1, IRON).text('LITTER', 64, 32, 28, GOLD, 'en', 0.02)
    Cell('bin2', 2, 1, IRON).text('RECYCLE', 64, 32, 25, '#9fd0a4', 'en', 0.02, 0, 116)
    c = Cell('keys', 2, 2, STEEL)
    for i in range(12):
        c.rect(18 + (i % 3) * 32, 10 + (i // 3) * 28, 26, 21, INK).rect(28 + (i % 3) * 32, 17 + (i // 3) * 28, 6, 7, PAPER)
    Cell('busk', 4, 1, PAPER).text('ANY SONG  ANY WEATHER', 128, 32, 21, OXBLOOD, 'en', 0.02, 0, 236)
    c = Cell('grille', 2, 2, '#2b2a33')
    for y in range(6, 126, 10):
        for x in range(6, 126, 10):
            c.rect(x, y, 5, 5, '#5a5a66')
    Cell('white', 1, 1, '#ffffff')


# ================================================================ green things
def leaves(p, x, y, z, r, seed, flowers=(PINK, WHITE), n=26, squash=0.75, hang=0.0, size=1.0):
    """a round of plants: a dark heart, leaves turned out of it, blossom on top. hang: how far it trails over its pot"""
    R = random.Random(seed)
    p.lathe(LEAF_D if hang else '#3a7340', [(0, -r * squash * 0.6), (r * 0.76, -r * squash * 0.42), (r * 0.94, r * squash * 0.05), (r * 0.7, r * squash * 0.6), (0, r * squash * 0.86)], (x, y, z), 9)
    if p.lo:  # (from further off: a few big patches of its colours)
        s = r * 0.3
        for i in range(5):
            a = i * 1.257 + seed
            p.lathe(flowers[i % len(flowers)] if i % 3 else LEAF_L, [(0, -s * 0.6), (s, 0), (0, s * 0.6)], (x + math.cos(a) * r * 0.75, y + math.sin(a) * r * 0.75, z + r * squash * (0.2 + 0.4 * (i % 2))), 6, smooth=False)
        return

    def both(V, col, back=LEAF_D):
        F = list(range(len(V)))
        p.add([tuple(q) for q in V], [F], col)
        p.add([tuple(q) for q in V], [F[::-1]], back)
    for i in range(int(n * 1.2)):
        a, h = R.random() * 6.283, R.random() * 1.25 - 0.35
        q = math.sqrt(max(0, 1 - h * h * 0.8))
        d = Vector((math.cos(a) * q, math.sin(a) * q, h * squash))
        c = Vector((x, y, z)) + d * r * (0.76 + R.random() * 0.14)
        s = r * (0.24 + R.random() * 0.14) * size
        t = Vector((-math.sin(a), math.cos(a), 0))
        u = (d * 0.65 + Vector((0, 0, 0.55 - R.random() * 0.9))).normalized()
        both([c - t * s * 0.3, c + t * s * 0.3, c + t * s * 0.55 + u * s * 0.5, c + t * s * 0.25 + u * s * 0.95, c - t * s * 0.25 + u * s * 0.95, c - t * s * 0.55 + u * s * 0.5], (LEAF, LEAF_L, LEAF_L, LEAF)[R.randrange(4)], LEAF)
    n = int(n * 1.5)
    for i in range(n):  # blossom: a five-sided cup with a light eye
        a, h = i * 2.399963 + seed, 0.05 + 0.92 * ((i + 0.5) / n)
        d = Vector((math.cos(a) * math.sqrt(1 - h * h), math.sin(a) * math.sqrt(1 - h * h), h * squash))
        c = Vector((x, y, z)) + d * r * (0.88 + R.random() * 0.08)
        s = r * (0.17 + R.random() * 0.08) * size
        dn = d.normalized()
        t = dn.orthogonal().normalized()
        bt = dn.cross(t)
        at = lambda q, k, up: tuple(c + (t * math.cos(q) + bt * math.sin(q)) * s * k + dn * s * up)
        ring = [at(q * 1.2566, 1, 0.45) for q in range(5)]
        col = flowers[R.randrange(len(flowers))]
        p.add([tuple(c)] + ring, [[0, 1 + q, 1 + (q + 1) % 5] for q in range(5)], col)
        p.add([at(q * 2.0944, 0.36, 0.34) for q in range(3)], [[0, 1, 2]], YELLOW if col != YELLOW else OAK_D)
    for i in range(9 if hang else 0):
        a, L = i * 0.698 + seed, hang * (0.6 + R.random() * 0.5)
        q = Vector((x + math.cos(a) * r * 0.92, y + math.sin(a) * r * 0.92, z - r * 0.1))
        t, o = Vector((-math.sin(a), math.cos(a), 0)) * r * 0.13, Vector((math.cos(a), math.sin(a), 0)) * r * 0.16
        both([q - t, q + t, q + t * 0.8 + o - Vector((0, 0, L * 0.45)), q + t * 0.45 + o * 0.6 - Vector((0, 0, L * 0.85)), q - t * 0.45 + o * 0.6 - Vector((0, 0, L * 0.85)), q - t * 0.8 + o - Vector((0, 0, L * 0.5))], (LEAF, LEAF_L)[i % 2], LEAF)


def ball(p, x, y, z, r, seed):
    """a clipped ball of box: lighter on top, small leaves standing out of it"""
    R, n, m = random.Random(seed), 8 if p.lo else 16, 5 if p.lo else 10
    at = lambda i, j: (x + math.cos(i / n * 6.283185) * math.sin(j / m * math.pi) * r, y + math.sin(i / n * 6.283185) * math.sin(j / m * math.pi) * r, z - math.cos(j / m * math.pi) * r)
    for j in range(m):
        for i in range(n):
            col = (LEAF_D, '#37693f', '#43793f', LEAF)[min(3, j * 4 // m)]
            q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            q = q[1:] if j == 0 else q[:3] if j == m - 1 else q
            p.add(q, [list(range(len(q)))], col, smooth=True)
    for i in range(0 if p.lo else 150):
        h, a = 1 - 2 * (i + 0.5) / 150, i * 2.399963
        d = Vector((math.cos(a) * math.sqrt(1 - h * h), math.sin(a) * math.sqrt(1 - h * h), h))
        t = d.orthogonal().normalized()
        t, s = (t * math.cos(a * 3) + d.cross(t) * math.sin(a * 3)), 0.05 + R.random() * 0.03
        u, c = d.cross(t), Vector((x, y, z)) + d * r * 0.985
        p.add([tuple(c - u * s), tuple(c + t * s * 0.5 + d * 0.012), tuple(c + u * s + d * 0.03), tuple(c - t * s * 0.5 + d * 0.012)], [[0, 1, 2, 3]], (LEAF, LEAF_L, '#5f9a48')[i % 3] if h > -0.3 else '#43793f')


def basket(p, x, y, z, seed, cols=(PINK, WHITE, LILAC)):
    """a hanging basket, its hook at z"""
    for a in range(3):
        p.tube(IRON, [(x, y, z), (x + math.cos(a * 2.094) * 0.23, y + math.sin(a * 2.094) * 0.23, z - 0.46)], 0.008, 4, True)
    p.lathe(OAK_D, [(0, -0.72), (0.13, -0.68), (0.23, -0.56), (0.25, -0.46), (0, -0.46)], (x, y, z), 12)
    leaves(p, x, y, z - 0.4, 0.31, seed, cols, 24, 0.7, 0.42)


def lantern(p, x, y, z, s=1.0):
    """a four-sided glass lantern on its foot at z: lit panes in an iron cage, a vented cap"""
    a, b, h = 0.15 * s, 0.23 * s, 0.46 * s
    p.box(IRON, (a * 2.3, a * 2.3, 0.05 * s), (x, y, z + 0.025 * s), 0.01)
    C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for i in range(4):
        (u0, v0), (u1, v1) = C[i], C[(i + 1) % 4]
        V = [(x + u0 * a, y + v0 * a, z + 0.05 * s), (x + u1 * a, y + v1 * a, z + 0.05 * s), (x + u1 * b, y + v1 * b, z + h), (x + u0 * b, y + v0 * b, z + h)]
        p.add(V, [[0, 1, 2, 3]], LAMP, 'G')
        p.tube(IRON, [V[0], V[3]], 0.017 * s, 4)
        p.tube(IRON, [V[3], V[2]], 0.02 * s, 4)
    q = b * 1.18
    T = [(x + u * q, y + v * q, z + h) for u, v in C] + [(x + u * a * 0.55, y + v * a * 0.55, z + h + 0.2 * s) for u, v in C]
    p.add(T, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [3, 2, 1, 0]], IRON)
    p.box(IRON, (a * 1.3, a * 1.3, 0.09 * s), (x, y, z + h + 0.235 * s), 0.012)
    p.lathe(GOLD, [(0.035 * s, 0), (0.05 * s, 0.05 * s), (0, 0.14 * s)], (x, y, z + h + 0.28 * s), 8)


# ================================================================ the pieces
@piece('lamp_b')  # (the same lamp with a softer light: src/data/stretch/london.js)
@piece('lamp')
def lamp(p):
    """the street's lamp: a turned iron post with a gold band, a big lantern, two baskets under it"""
    p.lathe(IRON, [(0.27, 0), (0.27, 0.12), (0.2, 0.18), (0.17, 0.72), (0.21, 0.78), (0.21, 0.86), (0.12, 0.94)], n=12)
    p.lathe(IRON, [(0.115, 0.9), (0.08, 3.5), (0.13, 3.56), (0.13, 3.62), (0.07, 3.68), (0.06, 3.96), (0.13, 4.08), (0, 4.08)], n=12)
    for r, z in ((0.215, 0.8), (0.14, 3.56)):
        p.lathe(GOLD, [(r, 0), (r, 0.045), (r - 0.04, 0.05)], (0, 0, z), 12, fine=True)
    p.box(GOLD, (0.12, 0.03, 0.16), (0, -0.19, 0.48), 0.012, fine=True)
    p.tube(IRON, [(-0.62, 0, 3.3), (0.62, 0, 3.3)], 0.026, 6)
    for s in (-1, 1):
        p.tube(IRON, [(s * 0.1, 0, 2.94), (s * 0.3, 0, 3.02), (s * 0.44, 0, 3.27)], 0.02, 5)
        p.lathe(GOLD, [(0, -0.04), (0.042, 0), (0, 0.05)], (s * 0.64, 0, 3.3), 8, fine=True)
        basket(p, s * 0.52, 0, 3.27, 3 + s, (PINK, WHITE, LILAC) if s < 0 else (RED, YELLOW, WHITE))
    lantern(p, 0, 0, 4.06, 1.45)


@piece('phone_box')
def phone_box(p):
    """the red telephone box: small panes, a domed roof, a lit strip that only says what it is"""
    p.box(INK, (0.98, 0.98, 0.1), (0, 0, 0.05), 0.02)
    p.box(RED, (0.94, 0.94, 0.2), (0, 0, 0.19), 0.02)
    for x in (-0.41, 0.41):
        for y in (-0.41, 0.41):
            p.box(RED, (0.12, 0.12, 1.92), (x, y, 1.22), 0.022)
    for a in range(4):
        p.at(rot=(0, 0, a * 90))
        p.box(RED, (0.72, 0.07, 0.2), (0, -0.4, 0.38), 0.012)
        p.box(RED, (0.72, 0.07, 0.09), (0, -0.4, 2.13), 0.012)
        p.box(GLASS, (0.7, 0.012, 1.62), (0, -0.375, 1.28), 0) if a else None  # (the door's panes are left open to see in)
        for x in (-0.24, 0.24):
            p.box(RED, (0.026, 0.05, 1.62), (x, -0.4, 1.28), 0)
        for i in range(7):
            p.box(RED, (0.72, 0.045, 0.026), (0, -0.4, 0.68 + i * 0.2), 0, fine=i % 2 == 1)
        p.box(RED, (0.96, 0.1, 0.3), (0, -0.43, 2.33), 0.02)
        p.print('telephone', 0.7, 0.15, (0, -0.486, 2.34), kind='G')
        p.slab(RED, [(-0.5, 2.48), (0.5, 2.48), (0.44, 2.56), (0.24, 2.64), (0, 2.67), (-0.24, 2.64), (-0.44, 2.56)], -0.5, -0.4)
    p.at()
    p.lathe(RED, [(0.49, 2.49), (0.47, 2.58), (0.34, 2.68), (0, 2.73)], n=16)
    p.box(GOLD, (0.05, 0.05, 0.2), (0.34, -0.47, 1.2), 0.01)  # the door's pull
    p.box(WARM, (0.5, 0.5, 0.03), (0, 0, 2.13), 0, 'G')
    # what is in it
    p.box('#3a3942', (0.7, 0.03, 1.5), (0, 0.33, 1.2), 0)
    p.box(INK, (0.4, 0.2, 0.62), (0, 0.24, 1.36), 0.02)
    p.print('keys', 0.17, 0.17, (0.07, 0.136, 1.34))
    p.tube(INK, [(-0.13, 0.1, 1.2), (-0.13, 0.1, 1.5)], 0.034, 7)
    p.box(STEEL, (0.6, 0.24, 0.04), (0, 0.22, 0.92), 0.01, fine=True)


@piece('pillar_box')
def pillar_box(p):
    """the red pillar box, for letters: its plate has the hours and nobody's initials"""
    p.lathe(INK, [(0.27, 0), (0.27, 0.2), (0.25, 0.23)], n=20)
    p.lathe(RED, [(0.25, 0.2), (0.25, 0.24), (0.235, 0.27), (0.235, 1.3), (0.265, 1.34), (0.285, 1.37), (0.285, 1.43), (0.25, 1.48), (0.15, 1.54), (0, 1.56)], n=20)
    p.lathe(RED, [(0.247, 0), (0.247, 0.04), (0.23, 0.05)], (0, 0, 0.98), 20, fine=True)
    p.box(RED, (0.31, 0.07, 0.15), (0, -0.215, 1.19), 0.02)
    p.box('#120d10', (0.25, 0.02, 0.045), (0, -0.247, 1.19), 0)
    p.box(RED, (0.33, 0.03, 0.62), (0, -0.226, 0.6), 0.008)
    p.print('letters', 0.24, 0.16, (0, -0.245, 0.76))
    p.cyl(GOLD, 0.02, 0.02, (0.11, -0.235, 0.52), 8, rot=(90, 0, 0), fine=True)


@piece('bollard')
def bollard(p):
    """an iron bollard, turned like an old gun barrel, with a white band to see it by"""
    p.lathe(IRON, [(0.15, 0), (0.15, 0.07), (0.115, 0.12), (0.1, 0.62), (0.125, 0.66), (0.125, 0.7), (0.095, 0.74), (0.09, 0.84), (0.12, 0.88), (0.115, 0.95), (0.06, 1.02), (0, 1.03)], n=12)
    p.lathe(PAPER, [(0.112, 0), (0.11, 0.1)], (0, 0, 0.48), 12)
    p.lathe(GOLD, [(0.128, 0), (0.128, 0.035)], (0, 0, 0.665), 12, fine=True)


@piece('railing')
def railing(p):
    """two metres of area railing: spear heads, a gold ball on the end posts"""
    for z in (0.14, 0.9):
        p.box(IRON, (2.0, 0.045, 0.045), (0, 0, z), 0.006)
    n = 8 if p.lo else 15
    for i in range(n):
        x = -0.93 + 1.86 * i / (n - 1)
        p.tube(IRON, [(x, 0, 0), (x, 0, 1.0)], 0.013, 4)
        p.lathe(IRON, [(0.012, 0), (0.034, 0.05), (0, 0.16)], (x, 0, 1.0), 6, fine=True, smooth=False)
    for x in (-1, 1):
        p.box(IRON, (0.08, 0.08, 1.1), (x, 0, 0.55), 0.012)
        p.lathe(GOLD, [(0.03, 0), (0.06, 0.05), (0.045, 0.11), (0, 0.13)], (x, 0, 1.1), 8)


def wheel(p, x, y, r, col):
    """a spoked barrow wheel, standing across x"""
    z, n = r + 0.03, 2 if p.lo else 4
    p.ring(INK, r, 0.032, (x, y, z), (0, 90, 0), 24, 6)
    p.ring(col, r - 0.045, 0.026, (x, y, z), (0, 90, 0), 24, 4)
    p.cyl(GOLD, 0.075, 0.14, (x - 0.07, y, z), 10, rot=(0, 90, 0))
    for k in range(n):
        c, s = math.cos(k * math.pi / n + 0.2) * r * 0.93, math.sin(k * math.pi / n + 0.2) * r * 0.93
        p.tube(col, [(x, y + c, z + s), (x, y - c, z - s)], 0.021, 4)


def barrow(p, col, cloth, name):
    """a market barrow: a sloped tray between two big wheels, a striped awning on four poles, two lamps under it"""
    for x in (-1.12, 1.12):
        wheel(p, x, 0.12, 0.42, col)
    p.box(col, (2.06, 1.0, 0.14), (0, 0.02, 0.72), 0.02)
    p.box(OAK, (2.0, 0.94, 0.05), (0, 0.02, 0.81), 0.01)
    p.box(col, (2.1, 0.05, 0.24), (0, -0.5, 0.76), 0.015)
    p.print(name, 1.96, 0.21, (0, -0.529, 0.77))
    for x in (-0.86, 0.86):  # its legs and its handles
        p.box(OAK_D, (0.08, 0.08, 0.66), (x, -0.4, 0.33), 0.012)
        p.tube(OAK, [(x, 0.5, 0.74), (x, 0.92, 0.84)], 0.03, 6)
        for y in (-0.44, 0.48):
            p.tube(OAK_D, [(x * 1.12, y, 0.7), (x * 1.12, y, 2.36 if y < 0 else 2.38)], 0.027, 6)
    # the awning: the cloth from above and from below, its hem hanging over the front
    A = [(-0.86, 2.2), (-0.1, 2.52), (0.62, 2.36)]
    for (y0, z0), (y1, z1) in zip(A, A[1:]):
        L, ang, y, z = math.hypot(y1 - y0, z1 - z0), math.degrees(math.atan2(z1 - z0, y1 - y0)), (y0 + y1) / 2, (z0 + z1) / 2
        p.print(cloth, 2.44, L, (0, y, z + 0.012), (ang - 90, 0, 0), part=(0, 0, 1, 0.6))
        p.print(cloth, 2.44, L, (0, y, z - 0.012), (ang + 90, 0, 0), part=(0, 0, 1, 0.6), tint='#c9b8a0')
    p.print(cloth, 2.44, 0.24, (0, -0.872, 2.09), part=(0, 0.4, 1, 1))
    p.print(cloth, 2.44, 0.24, (0, -0.852, 2.09), (0, 0, 180), part=(0, 0.4, 1, 1), tint='#c9b8a0')
    for x in (-0.55, 0.55):
        p.tube(INK, [(x, -0.2, 2.46), (x, -0.2, 2.2)], 0.008, 4, True)
        p.lathe(IRON, [(0.15, 0), (0.05, 0.1), (0, 0.11)], (x, -0.2, 2.1), 12)
        p.lathe(WARMER, [(0, -0.075), (0.065, -0.03), (0.065, 0.02), (0, 0.03)], (x, -0.2, 2.09), 8, 'G')


def pot(p, x, y, z, r, h, col=STEEL):
    p.lathe(col, [(r * 0.78, 0), (r, h), (r * 0.9, h), (r * 0.86, h * 0.8), (0, h * 0.8)], (x, y, z), 10)


@piece('barrow_flowers')
def barrow_flowers(p):
    barrow(p, GREEN, 'cloth_g', 'flowers')
    sets = ((PINK, WHITE), (YELLOW, ORANGE), (LILAC, WHITE), (RED, PINK), (WHITE, YELLOW), (LILAC, PINK), (ORANGE, RED), (PINK, LILAC))
    p.box(OAK, (1.94, 0.44, 0.13), (0, 0.24, 0.9), 0.01)
    for k in range(8):
        x, y, z = -0.72 + (k % 4) * 0.48, (-0.28, 0.18)[k // 4], (0.83, 0.98)[k // 4]
        pot(p, x, y, z, 0.15, 0.26, (STEEL, '#6f8f8b')[k % 2])
        leaves(p, x, y, z + 0.4, 0.21, 20 + k, sets[k], 8, 0.85, size=1.4)
    for i, x in enumerate((-0.62, -0.18, 0.3, 0.72)):  # buckets on the ground before it
        y = -0.8 - 0.05 * (i % 2)
        pot(p, x, y, 0, 0.16, 0.32, (STEEL, '#54706c', STEEL, OXBLOOD)[i])
        leaves(p, x, y, 0.5, 0.22, 40 + i, sets[(i * 3 + 1) % 8], 8, 0.9, size=1.4)
    p.print('tag_a', 0.24, 0.13, (0.05, -0.545, 1.0), (-10, 0, 0))


@piece('barrow_fruit')
def barrow_fruit(p):
    barrow(p, OXBLOOD, 'cloth_r', 'fruit')
    cols = ('#e2412c', '#f39a26', '#8fbf3d', '#f2cf3a', '#7a3a78', '#ea6a3a', '#5a9a3c', '#d42a3a')
    R = random.Random(5)
    for k in range(8):  # crates tipped to the buyer, heaped with fruit
        p.at((-0.72 + (k % 4) * 0.48, -0.24 + (k // 4) * 0.46, 0.92 + (k // 4) * 0.2), (14, 0, 0))
        p.box(OAK, (0.45, 0.42, 0.05), (0, 0, -0.06), 0)
        for s in (-1, 1):
            p.box(OAK, (0.45, 0.025, 0.14), (0, s * 0.21, 0), 0)
            p.box(OAK_D, (0.025, 0.42, 0.14), (s * 0.215, 0, 0), 0)
        p.box(cols[k], (0.4, 0.37, 0.09), (0, 0, 0.0), 0)
        for i in range(0 if p.lo else 11):
            f = 0.88 + R.random() * 0.2
            p.lathe(tuple(min(1, q * f) for q in rgb(cols[k])), [(0.056, 0), (0.042, 0.038), (0, 0.054)], ((i % 4 - 1.5) * 0.098 + R.random() * 0.012, (i // 4 - 1) * 0.115, 0.07 + 0.02 * R.random()), 5)
        p.print(('tag_a', 'tag_b', 'tag_c')[k % 3], 0.2, 0.1, (0.04, -0.2, 0.16), (-14, 0, 0), fine=k % 2 == 0)
    p.at()
    for i, x in enumerate((-0.6, 0.0, 0.58)):  # and full crates below
        p.box((OAK, '#b98a4e')[i % 2], (0.52, 0.36, 0.3), (x, -0.76, 0.15), 0)
        for z in (0.1, 0.2):
            p.box(OAK_D, (0.53, 0.37, 0.018), (x, -0.76, z), 0, fine=True)
        p.box(cols[i * 2 + 1], (0.45, 0.3, 0.09), (x, -0.76, 0.32), 0.035)


@piece('kiosk')
def kiosk(p):
    """the tea kiosk: a green hut with a lantern roof, a counter under its lifted shutter, papers and cards on its sides"""
    p.box(INK, (2.1, 1.5, 0.14), (0, 0, 0.07), 0.02)
    p.box(GREEN, (2.0, 1.4, 0.86), (0, 0, 0.55), 0.02)
    for i in range(4):
        p.box('#2b6a57', (0.4, 0.03, 0.56), (-0.72 + i * 0.48, -0.705, 0.55), 0.012)
    for x in (-0.95, 0.95):
        for y in (-0.65, 0.65):
            p.box(GREEN, (0.12, 0.12, 1.5), (x, y, 1.66), 0.015)
    p.box(GREEN, (1.8, 0.06, 1.42), (0, 0.66, 1.66), 0)
    for s in (-1, 1):
        p.box(GREEN, (0.06, 1.24, 1.42), (s * 0.95, 0, 1.66), 0)
        p.print('papers' if s < 0 else 'cards', 1.12, 0.78, (s * 0.985, 0, 1.66), (0, 0, s * 90))
        p.box(GOLD, (0.05, 1.2, 0.05), (s * 0.99, 0, 1.23), 0.01)
    p.box(OAK, (2.1, 0.44, 0.06), (0, -0.74, 1.01), 0.015)
    p.box('#ffcf86', (1.7, 0.03, 1.05), (0, 0.6, 1.72), 0, 'G')  # the lit back wall, its shelves of tins
    n = 5 if p.lo else 9
    for r in range(2):
        z = 1.42 + r * 0.42
        p.box(OAK_D, (1.68, 0.2, 0.035), (0, 0.5, z), 0)
        for i in range(n):
            p.cyl((RED, BLUE, GOLD, GREEN, PAPER)[(i + r * 2) % 5], 0.065, 0.2, (-0.72 + i * 1.44 / (n - 1), 0.48, z + 0.02), 8, bevel=0)
    p.cyl(STEEL, 0.17, 0.44, (-0.55, 0.05, 1.04), 14)  # the urn
    p.lathe(STEEL, [(0.17, 0), (0.1, 0.09), (0, 0.11)], (-0.55, 0.05, 1.48), 12)
    p.tube(GOLD, [(-0.55, -0.12, 1.16), (-0.55, -0.2, 1.16), (-0.55, -0.2, 1.1)], 0.018, 5, True)
    p.lathe(GLASS, [(0.2, 0), (0.2, 0.18), (0.12, 0.27), (0, 0.29)], (0.52, -0.7, 1.05), 14)  # buns under glass
    for i in range(3):
        p.lathe(WHITE, [(0.03, 0), (0.05, 0.07), (0.043, 0.07), (0, 0.055)], (-0.2 + i * 0.13, -0.8, 1.04), 9, fine=True)
    # roof: a deep band with the name on it, a leaded slope, a small lantern on top
    p.box(BLUE, (2.3, 1.7, 0.34), (0, 0, 2.55), 0.02)
    p.box(GOLD, (2.34, 1.74, 0.045), (0, 0, 2.73), 0.01)
    p.print('tea', 2.1, 0.27, (0, -0.856, 2.55), kind='G')
    for s in (-1, 1):
        p.print('tea', 1.5, 0.2, (s * 1.156, 0, 2.55), (0, 0, s * 90))
    V = [(x, y, z) for q, w, z in ((1.12, 0.82, 2.75), (0.34, 0.2, 3.12)) for x, y in ((-q, -w), (q, -w), (q, w), (-q, w))]
    p.add(V, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]], '#4e5d68')
    p.box(GREEN, (0.5, 0.36, 0.16), (0, 0, 3.18), 0.02)
    p.lathe(GOLD, [(0.05, 0), (0.08, 0.07), (0, 0.24)], (0, 0, 3.26), 8)
    # the shutter, up for the day, with a row of bulbs along it
    p.slab('#2b6a57', [(-0.72, 2.34), (-0.7, 2.38), (-1.28, 2.24), (-1.28, 2.2)], -0.94, 0.94, axis='x')
    for i in range(5):
        p.lathe(WARMER, [(0, -0.06), (0.045, -0.02), (0.02, 0.04)], (-0.76 + i * 0.38, -1.2, 2.18), 7, 'G')
    p.print('chalk_c', 0.72, 0.36, (0.5, -0.725, 0.56))


def half_pint(p, x, y, z):
    p.lathe('#c9772a', [(0, 0), (0.034, 0), (0.044, 0.11), (0, 0.11)], (x, y, z), 10)
    p.lathe(WHITE, [(0.044, 0.11), (0.046, 0.14), (0, 0.145)], (x, y, z), 10)


def candle(p, x, y, z):
    p.lathe(IRON, [(0.07, 0), (0.07, 0.03), (0.05, 0.04)], (x, y, z), 10, fine=True)
    p.lathe(WARMER, [(0.04, 0.03), (0.045, 0.13), (0, 0.13)], (x, y, z), 8, 'G')


@piece('pub_bench')
def pub_bench(p):
    """a pub's bench table, one piece with its seats; two glasses somebody hasn't finished"""
    for i in range(5):
        p.box((OAK, OAK_B)[i % 2], (1.7, 0.135, 0.045), (0, -0.29 + i * 0.145, 0.75), 0.01)
    for s in (-1, 1):
        for i in range(2):
            p.box((OAK, OAK_B)[i], (1.7, 0.13, 0.045), (0, s * (0.6 + i * 0.14), 0.45), 0.01)
        for x in (-0.6, 0.6):
            p.tube(OAK_D, [(x, s * 0.24, 0.72), (x, s * 0.56, 0.0)], 0.05, 4)
    for x in (-0.6, 0.6):
        p.box(OAK_D, (0.07, 1.5, 0.09), (x, 0, 0.39), 0.01)
        p.box(OAK_D, (0.07, 0.72, 0.07), (x, 0, 0.7), 0.01)
    half_pint(p, -0.3, -0.16, 0.775)
    half_pint(p, 0.42, 0.14, 0.775)
    candle(p, 0.02, 0.02, 0.775)


@piece('cask')
def cask(p):
    """a barrel to stand your glass on"""
    p.lathe(OAK, [(0.25, 0), (0.31, 0.22), (0.33, 0.45), (0.31, 0.68), (0.25, 0.9), (0, 0.9)], n=16)
    for z, r in ((0.08, 0.28), (0.3, 0.327), (0.58, 0.327), (0.8, 0.285)):
        p.lathe(IRON, [(r + 0.004, 0), (r + 0.008, 0.05), (r - 0.02, 0.052)], (0, 0, z), 16)
    p.lathe(OAK_D, [(0, 0.9), (0.36, 0.9), (0.38, 0.92), (0.38, 0.95), (0, 0.96)], n=18)
    half_pint(p, 0.12, -0.1, 0.955)
    candle(p, -0.12, 0.05, 0.955)


@piece('pub_post')
def pub_post(p):
    """the pub's sign on its own post: a painted board hung from a scrolled arm, a lamp over each face"""
    p.lathe(IRON, [(0.24, 0), (0.24, 0.1), (0.15, 0.18), (0.13, 0.6), (0.16, 0.66), (0.09, 0.74)], n=12)
    p.lathe(IRON, [(0.085, 0.7), (0.065, 4.25), (0, 4.26)], n=10)
    p.lathe(GOLD, [(0.05, 0), (0.1, 0.08), (0.06, 0.17), (0, 0.24)], (0, 0, 4.24), 10)
    p.tube(IRON, [(0, 0, 4.0), (1.22, 0, 4.0)], 0.032, 6)
    p.tube(IRON, [(0.05, 0, 3.3), (0.14, 0, 3.75), (0.4, 0, 3.97)], 0.022, 5)
    p.lathe(GOLD, [(0, -0.05), (0.05, 0), (0, 0.06)], (1.24, 0, 4.0), 8)
    for x in (0.36, 1.0):
        p.tube(INK, [(x, 0, 4.0), (x, 0, 3.84)], 0.012, 4)
    p.box(OAK_D, (0.96, 0.08, 1.16), (0.68, 0, 3.26), 0.02)
    print2(p, 'pub', 0.86, 1.05, (0.68, 0, 3.26), 0.043, kind='G')
    for s in (-1, 1):
        p.tube(IRON, [(0.68, 0, 4.02), (0.68, s * 0.3, 4.08), (0.68, s * 0.34, 3.98)], 0.014, 4)
        p.lathe(IRON, [(0.09, 0), (0.03, 0.09), (0, 0.09)], (0.68, s * 0.34, 3.92), 10)
        p.lathe(WARMER, [(0, -0.03), (0.06, 0), (0, 0.02)], (0.68, s * 0.34, 3.92), 8, 'G')
    p.tube(IRON, [(0, 0, 2.7), (-0.2, 0, 2.9), (-0.4, 0, 2.87)], 0.018, 5)
    basket(p, -0.4, 0, 2.87, 9, (YELLOW, ORANGE, WHITE))


@piece('wall_lantern', True)
def wall_lantern(p):
    p.box(IRON, (0.14, 0.04, 0.4), (0, -0.02, 0.05), 0.012)
    p.tube(IRON, [(0, -0.03, -0.08), (0, -0.2, -0.16), (0, -0.36, -0.06), (0, -0.36, 0.02)], 0.02, 6)
    lantern(p, 0, -0.36, 0.02, 0.85)


@piece('wall_basket', True)
def wall_basket(p):
    p.box(IRON, (0.05, 0.03, 0.5), (0, -0.015, -0.1), 0.008)
    p.tube(IRON, [(0, -0.02, 0.1), (0, -0.46, 0.12)], 0.016, 5)
    p.tube(IRON, [(0, -0.02, -0.28), (0, -0.2, -0.06), (0, -0.36, 0.11)], 0.013, 5)
    basket(p, 0, -0.44, 0.11, 14, (RED, PINK, WHITE))


def fascia(p, col, cell, cloth):
    """the top of a market shop, 5.3 m of it, hung under the brick: a painted board with its name between two brackets, a
    moulded cornice, small lamps over it, a striped awning, and a plain panel behind that down to the shop's glass"""
    w = 5.3
    p.box(col, (w, 0.06, 0.68), (0, -0.01, -0.34), 0)
    p.box(PAPER, (w, 0.12, 0.07), (0, -0.04, -0.68), 0)
    p.box(col, (w, 0.1, 1.0), (0, -0.03, 0.5), 0)
    p.box(PAPER, (w, 0.2, 0.08), (0, -0.08, 0.02), 0)
    p.box(PAPER, (w, 0.22, 0.09), (0, -0.09, 0.97), 0)
    p.box(PAPER, (w, 0.36, 0.08), (0, -0.16, 1.055), 0.015)
    p.box(col, (4.52, 0.05, 0.64), (0, -0.1, 0.49), 0)
    p.print(cell, 4.4, 0.55, (0, -0.128, 0.49))
    for x in (-w / 2 + 0.13, w / 2 - 0.13):
        p.box(PAPER, (0.26, 0.2, 0.86), (x, -0.08, 0.49), 0)
        p.box(PAPER, (0.2, 0.14, 0.2), (x, -0.2, 0.82), 0)
        p.box(GOLD, (0.12, 0.03, 0.34), (x, -0.19, 0.42), 0, fine=True)
    for x in (-1.5, 0, 1.5):
        p.tube(IRON, [(x, -0.3, 1.0), (x, -0.42, 0.98), (x, -0.42, 0.93)], 0.014, 4, True)
        p.box(WARMER, (0.34, 0.07, 0.05), (x, -0.42, 0.9), 0, 'G')
    y0, z0, y1, z1 = -0.12, -0.02, -0.98, -0.5
    L, ang = math.hypot(y1 - y0, z1 - z0), math.degrees(math.atan2(z0 - z1, y0 - y1))
    for x in (-1.26, 1.26):  # (two widths of the cloth, so its stripes stay narrow)
        at = (x, (y0 + y1) / 2, (z0 + z1) / 2)
        p.print(cloth, 2.52, L, at, (ang - 90, 0, 0), part=(0, 0, 1, 0.6))
        p.print(cloth, 2.52, L, (x, at[1], at[2] - 0.02), (ang + 90, 0, 0), part=(0, 0, 1, 0.6), tint='#c9b8a0')
        p.print(cloth, 2.52, 0.2, (x, y1 - 0.01, z1 - 0.09), part=(0, 0.45, 1, 1))
        p.print(cloth, 2.52, 0.2, (x, y1 + 0.01, z1 - 0.09), (0, 0, 180), part=(0, 0.45, 1, 1), tint='#c9b8a0')
    for x in (-2.5, 2.5):
        p.tube(IRON, [(x, -0.02, -0.02), (x, y1, z1)], 0.018, 4)


@piece('shop_a', True)
def shop_a(p):
    fascia(p, GREEN, 'shop_a', 'cloth_g')


@piece('shop_b', True)
def shop_b(p):
    fascia(p, OXBLOOD, 'shop_b', 'cloth_r')


@piece('shop_c', True)
def shop_c(p):
    fascia(p, BLUE, 'shop_c', 'cloth_g')


@piece('shop_d', True)
def shop_d(p):
    fascia(p, INK, 'shop_d', 'cloth_r')


@piece('wall_hook', True)
def wall_hook(p):
    """where the strings of bulbs are made fast: an iron plate with an eye"""
    p.box(IRON, (0.16, 0.05, 0.3), (0, -0.02, 0), 0)
    p.tube(IRON, [(0, -0.02, 0.0), (0, -0.2, 0.0), (0, -0.24, 0.05)], 0.022, 4)
    p.box(GOLD, (0.09, 0.09, 0.09), (0, -0.22, 0.03), 0)


def aboard(p, cell):
    for s in (-1, 1):
        p.at((0, s * 0.2, 0), (s * 11, 0, 0))
        p.box(OAK, (0.6, 0.045, 1.02), (0, 0, 0.55), 0.012)
        p.print(cell, 0.5, 0.84, (0, s * 0.026, 0.58), (0, 0, 0 if s < 0 else 180))
    p.at()
    p.box(OAK_D, (0.62, 0.08, 0.05), (0, 0, 1.05), 0.012)


piece('aboard_a')(lambda p: aboard(p, 'chalk_a'))
piece('aboard_b')(lambda p: aboard(p, 'chalk_b'))


@piece('planter')
def planter(p):
    """a black square tub with a ball of box, bedding round its foot"""
    p.box(IRON, (0.72, 0.72, 0.62), (0, 0, 0.33), 0.03)
    p.box(INK, (0.8, 0.8, 0.09), (0, 0, 0.63), 0.02)
    for a in range(4):
        p.at(rot=(0, 0, a * 90)).box(GOLD, (0.5, 0.012, 0.025), (0, -0.365, 0.5), 0, fine=True)
    p.at()
    p.tube(OAK_D, [(0, 0, 0.6), (0, 0, 1.2)], 0.035, 6)
    ball(p, 0, 0, 1.44, 0.4, 31)
    for i in range(4):
        a = 0.785 + i * 1.571
        leaves(p, math.cos(a) * 0.29, math.sin(a) * 0.29, 0.74, 0.19, 50 + i, ((PINK, WHITE), (LILAC, WHITE))[i % 2], 8, 0.8, size=1.2)


@piece('trough')
def trough(p):
    """a long stone trough of lavender and geraniums"""
    p.box(STONE, (1.7, 0.5, 0.42), (0, 0, 0.23), 0.04)
    p.box('#a59d8f', (1.78, 0.56, 0.08), (0, 0, 0.44), 0.025)
    for i in range(6):
        leaves(p, -0.68 + i * 0.272, 0.03 * (-1) ** i, 0.56, 0.23, 60 + i, ((LILAC, '#a98ae0'), (RED, PINK), (WHITE, PINK))[i % 3], 11, 0.95, size=1.15)


@piece('bench')
def bench(p):
    """a park bench: oak slats on scrolled iron ends"""
    for i in range(4):
        p.box(OAK, (1.7, 0.095, 0.04), (0, -0.2 + i * 0.115, 0.46), 0.01)
    for i in range(3):
        p.box(OAK, (1.7, 0.04, 0.095), (0, 0.24 + i * 0.035, 0.6 + i * 0.125), 0.01, rot=(-14, 0, 0))
    for x in (-0.8, 0.8):
        p.tube(IRON, [(x, -0.24, 0.0), (x, -0.22, 0.42), (x, 0.2, 0.42), (x, 0.36, 0.95)], 0.027, 6)
        p.tube(IRON, [(x, 0.3, 0.0), (x, 0.2, 0.42)], 0.027, 6)
        p.tube(IRON, [(x, -0.22, 0.42), (x, -0.26, 0.66), (x, 0.26, 0.68)], 0.022, 6)


@piece('bins')
def bins(p):
    """two iron litter bins on one plinth"""
    p.box(INK, (1.16, 0.56, 0.08), (0, 0, 0.04), 0.015)
    for x, cell, col in ((-0.28, 'bin', GOLD), (0.28, 'bin2', '#8cc295')):
        p.box(IRON, (0.5, 0.46, 0.98), (x, 0, 0.56), 0.03)
        p.box(INK, (0.54, 0.5, 0.09), (x, 0, 1.08), 0.03)
        p.box('#0d0c12', (0.34, 0.02, 0.13), (x, -0.232, 0.91), 0)
        p.box(col, (0.42, 0.014, 0.022), (x, -0.234, 0.8), 0)
        p.print(cell, 0.34, 0.17, (x, -0.236, 0.62))


@piece('guide')
def guide(p):
    """the way signs: three iron fingers on a post, the map at eye height"""
    p.lathe(IRON, [(0.2, 0), (0.2, 0.08), (0.12, 0.15), (0.1, 0.5), (0.065, 0.56)], n=12)
    p.lathe(IRON, [(0.055, 0.5), (0.05, 3.2), (0, 3.21)], n=10)
    p.lathe(GOLD, [(0.04, 0), (0.08, 0.07), (0.05, 0.14), (0, 0.18)], (0, 0, 3.2), 10)
    for i, (cell, a) in enumerate((('way_a', 0), ('way_b', 90), ('way_c', 200))):
        p.at((0, 0, 3.0 - i * 0.24), (0, 0, a))
        p.slab(IRON, [(0.05, -0.095), (1.0, -0.095), (1.1, 0), (1.0, 0.095), (0.05, 0.095)], -0.018, 0.018)
        print2(p, cell, 0.9, 0.17, (0.52, 0, 0), 0.02)
    p.at()
    p.box(IRON, (0.6, 0.06, 0.76), (0, -0.06, 1.5), 0.02)
    p.print('map', 0.54, 0.68, (0, -0.095, 1.5))


@piece('cafe')
def cafe(p):
    """a round table and two chairs outside a door"""
    p.lathe(IRON, [(0.22, 0), (0.2, 0.03), (0.03, 0.06), (0.025, 0.7), (0, 0.7)], n=12)
    p.lathe(PAPER, [(0, 0.7), (0.34, 0.7), (0.35, 0.72), (0.34, 0.74), (0, 0.74)], n=18)
    p.lathe(WHITE, [(0.03, 0), (0.05, 0.065), (0.043, 0.065), (0, 0.05)], (0.1, -0.08, 0.745), 9, fine=True)
    candle(p, -0.08, 0.06, 0.745)
    for s in (-1, 1):
        col = (GREEN, RED)[s > 0]
        p.at((s * 0.62, 0, 0), (0, 0, s * -82))
        for x in (-0.17, 0.17):
            p.tube(IRON, [(x, -0.18, 0), (x, -0.15, 0.44)], 0.015, 5)
            p.tube(IRON, [(x, 0.2, 0), (x, 0.16, 0.44), (x, 0.24, 0.88)], 0.015, 5)
        p.box(col, (0.4, 0.38, 0.04), (0, 0, 0.46), 0.015)
        for z in (0.62, 0.74, 0.86):
            p.box(col, (0.38, 0.02, 0.07), (0, 0.16 + (z - 0.44) * 0.18, z), 0.006, rot=(-10, 0, 0))
    p.at()


@piece('busker')
def busker(p):
    """a player's pitch while they are off for a tea: amplifier, stool, microphone, a guitar in its open case"""
    p.box(INK, (0.52, 0.34, 0.5), (-0.62, 0.22, 0.27), 0.03)
    p.print('grille', 0.44, 0.32, (-0.62, 0.047, 0.22))
    p.box(GOLD, (0.44, 0.012, 0.03), (-0.62, 0.046, 0.43), 0, fine=True)
    p.box('#ff5a3a', (0.03, 0.012, 0.03), (-0.44, 0.046, 0.47), 0, 'G', fine=True)
    p.cyl(OAK, 0.17, 0.05, (0.1, 0.3, 0.56), 14)
    for a in range(3):
        c, s = math.cos(a * 2.094), math.sin(a * 2.094)
        p.tube(OAK_D, [(0.1 + c * 0.1, 0.3 + s * 0.1, 0.56), (0.1 + c * 0.2, 0.3 + s * 0.2, 0)], 0.02, 5)
    p.cyl(INK, 0.15, 0.03, (0.06, -0.12, 0), 14)
    p.tube(STEEL, [(0.06, -0.12, 0.02), (0.06, -0.12, 1.3), (0.1, 0.04, 1.42)], 0.013, 5)
    p.lathe(INK, [(0.02, 0), (0.035, 0.08), (0.028, 0.14), (0, 0.16)], (0.1, 0.03, 1.4), 8, rot=(-60, 0, 0))
    p.at((0.1, -0.62, 0), (0, 0, 82))  # the open case, a guitar and a few coins in it
    out = [(-0.1, 0.62), (0.1, 0.62), (0.12, 0.1), (0.21, 0.0), (0.19, -0.2), (0.24, -0.38), (0.16, -0.56), (-0.16, -0.56), (-0.24, -0.38), (-0.19, -0.2), (-0.21, 0.0), (-0.12, 0.1)]
    n = len(out)
    for k, z1, col in ((1.0, 0.11, INK), (0.9, 0.116, OXBLOOD), (0.62, 0.17, '#d98a3a')):
        P = [(x * k, y * k - (0.1 if k < 0.7 else 0)) for x, y in (out if k > 0.7 else out[3:11])]
        n = len(P)
        V = [(x, y, z) for z in (0.0, z1) for x, y in P]
        p.add(V, [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)] + [list(range(n, 2 * n))[::-1]], col)
    p.box(OAK_D, (0.055, 0.62, 0.03), (0, 0.26, 0.165), 0)
    p.cyl(INK, 0.045, 0.006, (0, -0.2, 0.17), 10, bevel=0, fine=True)
    for i in range(6):
        p.cyl(GOLD, 0.017, 0.006, (0.12 - 0.05 * (i % 3), -0.46 + 0.05 * (i // 3), 0.118), 7, bevel=0, fine=True)
    p.at((0.72, -0.3, 0), (-12, 0, -16)).box(OAK_D, (0.62, 0.03, 0.2), (0, 0, 0.14), 0.008)
    p.print('busk', 0.58, 0.15, (0, -0.018, 0.14))
    p.at()


@piece('crates')
def crates(p):
    """empties and stock behind the stalls"""
    R = random.Random(3)
    for x, z, w, a, fill in ((-0.4, 0, 0.6, 4, '#7a3a78'), (0.26, 0, 0.62, -6, '#8fbf3d'), (-0.34, 0.34, 0.6, -8, '#f39a26')):
        p.at((x, 0, z), (0, 0, a))
        for s in (-1, 1):
            for h in (0.07, 0.17, 0.27):
                p.box(OAK, (w, 0.022, 0.08), (0, s * 0.19, h), 0)
                p.box(OAK_B, (0.022, 0.36, 0.08), (s * (w / 2 - 0.012), 0, h), 0)
        p.box(OAK_D, (w - 0.03, 0.36, 0.03), (0, 0, 0.03), 0)
        p.box(fill, (w - 0.06, 0.34, 0.12), (0, 0, 0.24), 0.04)
        for i in range(12):
            p.lathe(fill, [(0.052, 0), (0.038, 0.034), (0, 0.048)], ((i % 4 - 1.5) * 0.13, (i // 4 - 1) * 0.1, 0.3 + R.random() * 0.02), 7, fine=True)
    p.at()


# the lines over the lane, a metre at a time: bulbs on a cord, now and then a small pennant
def bulbs(p, flag=None):
    p.tube(INK, [(-0.5, 0, 0), (0.5, 0, 0)], 0.012, 4)
    for x in (-0.25, 0.25):
        p.cyl(INK, 0.024, 0.06, (x, 0, -0.075), 6, fine=True)
        p.lathe(WARM, [(0, -0.2), (0.05, -0.155), (0.055, -0.12), (0.022, -0.07)], (x, 0, 0), 7, 'G')
    for s in (-1, 1) if flag else ():
        V = [(-0.13, s * 0.004, -0.02), (0.13, s * 0.004, -0.02), (0.02, s * 0.004, -0.36)]
        p.add(V if s > 0 else V[::-1], [[0, 1, 2]], flag)


for _n, _c in (('garland_a', None), ('garland_b', RED), ('garland_c', PAPER)):
    piece(_n, True)(lambda p, c=_c: bulbs(p, c))


def main():
    """as the Shibuya kit's own, into a glb of London's name"""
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
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        m.diffuse_color = (1, 1, 1, 1)
        sheet[k] = m
    only = [n for n in os.environ.get('KIT_ONLY', '').split(',') if n]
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
    if not only:
        path = os.path.join(OUT, 'london_kit.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, export_image_format='WEBP', export_image_quality=86,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
        print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
    if PREVIEW:
        shots()
    print('DONE')


main()
