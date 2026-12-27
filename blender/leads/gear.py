"""Straps, buckles, bags, keys, hair locks: the pieces both leads share."""
from lib import *

def band(name, trees, c, n, w, a0=0, a1=360, seg=28, lift=0.002, thick=0.003, R=0.42, part='belt', ref=V((0, 1, 0)), ease=2):
    """a strap round whatever the trees hold: cut by the plane through c with normal n, from angle a0 to a1
    (degrees from ref, turning towards n x ref). Returns the strap and its middle line [(point, outward)]"""
    c, n = V(c), V(n).normalized(); trees = trees if isinstance(trees, (list, tuple)) else [trees]
    u = (V(ref) - n * n.dot(V(ref))).normalized(); v = n.cross(u); full = abs(a1 - a0) >= 359.9
    ang = [math.radians(lerp(a0, a1, i / seg)) for i in range(seg if full else seg + 1)]
    def r_at(d, off):
        best = None
        for t in trees:
            h = t.ray_cast(c + n * off + d * R, -d, R)
            if h[0] is not None and (best is None or R - h[3] > best): best = R - h[3]
        return best
    rows = []
    for off in (-w / 2, w / 2):
        r = [r_at(u * math.cos(a) + v * math.sin(a), off) for a in ang]
        for i in range(len(r)):
            if r[i] is None: r[i] = next((r[(i + s * k) % len(r)] for k in range(1, len(r)) for s in (1, -1) if r[(i + s * k) % len(r)] is not None), 0.1)
        for _ in range(ease): # a strap spans small hollows
            q = [(r[(i - 1) % len(r)] + r[(i + 1) % len(r)]) / 2 if full or 0 < i < len(r) - 1 else r[i] for i in range(len(r))]
            r = [max(a, lerp(a, b, 0.7)) for a, b in zip(r, q)]
        rows.append(r)
    P = [[], [], [], []]; mid = []
    for i, a in enumerate(ang):
        d = u * math.cos(a) + v * math.sin(a); lo, hi = rows[0][i] + lift, rows[1][i] + lift
        P[0].append(c - n * w / 2 + d * lo); P[1].append(c - n * w / 2 + d * (lo + thick))
        P[2].append(c + n * w / 2 + d * (hi + thick)); P[3].append(c + n * w / 2 + d * hi)
        mid.append((c + d * ((lo + hi) / 2 + thick), d))
    return fix(grid(name, P, part, close=full)), mid

def pick(mid, i): # the frame on a strap: point, direction along it, outward
    n = len(mid); p, d = mid[i % n]; t = (mid[(i + 1) % n][0] - mid[(i - 1) % n][0]).normalized()
    return p, t, d

def buckle(p, t, d, h=0.036, w=0.030, bar=0.0068, th=0.0065, part='steel'):
    """a square frame with its prong; t runs along the strap, d outward"""
    M = basis(p + d * th * 0.6, t, d); o = []
    c = .09 * h
    def ring(s, z): X, Y, q = w / 2 - s, h / 2 - s, c - s * .6; return [(-X, -Y + q, z), (-X + q, -Y, z), (X - q, -Y, z), (X, -Y + q, z), (X, Y - q, z), (X - q, Y, z), (-X + q, Y, z), (-X, Y - q, z)]
    vs = [M @ V(q) for q in ring(0, 0) + ring(0, th * .6) + ring(bar * .28, th) + ring(bar, th) + ring(bar, 0)]
    fs = [(k * 8 + i, k * 8 + (i + 1) % 8, (k + 1) * 8 + (i + 1) % 8, (k + 1) * 8 + i) for k in range(4) for i in range(8)]
    o.append(fix(make('buckle', vs, fs, part, False)))
    o.append(box('prong', M @ Matrix.Translation((w * 0.12, 0, th * 0.8)), (w * 0.85, 0.0050, 0.0045), .0012, part=part))
    return o

def ring(name, M, r, t, seg=12, sides=5, part='steel', sx=1.0):
    pts = [M @ V((math.cos(a) * r * sx, math.sin(a) * r, 0)) for a in [2 * math.pi * i / seg for i in range(seg)]]
    z = (M.to_3x3() @ V((0, 0, 1))).normalized(); vs, fs = [], []; c = M @ V((0, 0, 0))
    for p in pts:
        o = (p - c).normalized()
        for k in range(sides):
            a = 2 * math.pi * k / sides; vs.append(p + o * math.cos(a) * t + z * math.sin(a) * t)
    for i in range(seg):
        for k in range(sides):
            j = (i + 1) % seg; fs.append((i * sides + k, i * sides + (k + 1) % sides, j * sides + (k + 1) % sides, j * sides + k))
    return fix(make(name, vs, fs, part))

def chain(p, n, step=0.011, r=0.0062, t=0.0015, face=V((0, -1, 0)), part='steel', d=V((0, 0, -1))):
    o = []
    for i in range(n):
        x = d; z = face if i % 2 else face.cross(d)
        o.append(ring('link', basis(p + d * step * (i + 0.5), x, z), r * 0.62, t, 8, 4, part, 1.5))
    return o, p + d * step * n

def key(p, L=0.045, face=V((0, -1, 0)), turn=0.0, part='brass'):
    """a flat old key hanging from its bow at p"""
    x = Matrix.Rotation(turn, 3, face) @ V((0, 0, -1)); M = basis(p, x, face)
    a = 0.009; o = [ring('bow', M @ Matrix.Translation((a, 0, 0)), a * 0.8, 0.0021, 10, 4, part)]
    b = [(a * 1.8, .0018), (L * .72, .0018), (L * .72, .010), (L * .80, .010), (L * .80, .0045), (L * .88, .0045), (L * .88, .0095), (L, .0095), (L, -.0018), (a * 1.8, -.0018)]
    o.append(extrude_outline('blade', b, M, 0.003, part)); return o

def charm(p, s=0.03, face=V((0, -1, 0)), part='charm', wide=1.0):
    """a flat wolf's or fox's head"""
    M = basis(p, V((0, 0, -1)), face)
    half = [(0.0, .30), (-.28, .52), (.30, .54), (.52, .40), (1.0, .10)]
    pts = [(x * s, y * s * wide) for x, y in half] + [(x * s, -y * s * wide) for x, y in half[::-1]]
    pts = [(p0 + 0.28 * s, q) for p0, q in pts]
    return [extrude_outline('charm', pts, M, 0.005, part)]

def pouch(name, size, M, part, nu=14, nv=8, bend=0.0, k=0.45):
    """a soft bag: x wide, y high, z out; flat at the back (z = 0); bend wraps it round a back of that radius"""
    W, H, D = size; vs, fs = [], []
    sp = lambda x, e: math.copysign(abs(x) ** e, x)
    for i in range(nv + 1):
        ph = -math.pi / 2 + math.pi * i / nv
        for j in range(nu):
            th = 2 * math.pi * j / nu
            x = sp(math.cos(ph), k) * sp(math.cos(th), k) * W / 2; z = (sp(math.cos(ph), k) * sp(math.sin(th), k) * .5 + .5) * D; y = sp(math.sin(ph), k) * H / 2
            z *= 1 - 0.18 * (x / (W / 2)) ** 2
            y -= 0.05 * H * (1 - (x / (W / 2)) ** 2) * (1 if y < 0 else 0.2)
            if bend: z -= x * x / (2 * bend)
            vs.append(M @ V((x, y, z)))
    for i in range(nv):
        for j in range(nu): a, b = i * nu + j, i * nu + (j + 1) % nu; fs.append((a, b, b + nu, a + nu))
    return fix(make(name, vs, fs, part))

def lock(pts, w, th=0.3, seg=8, part='hair', out=None, ridge=0.35, base=0.55, peak=0.35, c=V((0, 0.01, 1.67)), sides=6):
    """one lock of hair: a flat, slightly arched blade along the curve pts that ends in a point.
    Returns verts, faces, and for each vertex (along, across) for its texture"""
    vs, fs, uv = [], [], []; P = [bez(pts, i / seg) for i in range(seg + 1)]
    prof = [(-1, 0), (-.5, .75), (.0, 1), (.5, .75), (1, 0), (0, -.35)] if sides == 6 else [(-1, 0), (0, 1), (1, 0), (0, -.4)]
    m = len(prof)
    for i, p in enumerate(P[:-1]):
        s = i / seg; t = (P[min(i + 1, seg)] - P[max(i - 1, 0)]).normalized()
        o = (p - c); o = (o - t * o.dot(t)); o = o.normalized() if o.length > 1e-5 else V((0, 0, 1)); side = t.cross(o)
        k = lerp(base, 1, smooth(0, peak, s)) if s < peak else (1 - ((s - peak) / (1 - peak)) ** 1.7)
        for a, b in prof: vs.append(p + side * a * w / 2 * k + o * b * w * th * (0.35 + 0.65 * k)); uv.append((s, a))
    vs.append(P[-1]); uv.append((1, 0)); e = len(vs) - 1
    for i in range(seg - 1):
        for j in range(m): a, b = i * m + j, i * m + (j + 1) % m; fs.append((a, b, b + m, a + m))
    for j in range(m): fs.append(((seg - 1) * m + j, (seg - 1) * m + (j + 1) % m, e))
    return vs, fs, uv

def hair(name, locks, part='hair'):
    """locks -> one mesh; a point attribute 'hv' keeps (along, across, lock number)"""
    vs, fs, at = [], [], []
    for k, (v, f, uv) in enumerate(locks):
        n = len(vs); vs += v; fs += [tuple(n + i for i in q) for q in f]; at += [(a, b, k) for a, b in uv]
    o = make(name, vs, fs, part); a = o.data.attributes.new('hv', 'FLOAT_VECTOR', 'POINT')
    for i, x in enumerate(at): a.data[i].vector = x
    return fix(o)

MASK_ROWS = [(.103, .016), (.100, .030), (.094, .044), (.085, .057), (.074, .066), (.062, .0715), (.051, .0745), (.041, .0765), (.031, .0775), (.022, .078), (.013, .078), (.004, .0785), (-.004, .080), (-.012, .087), (-.0165, .0745), (-.022, .0755), (-.029, .080), (-.0335, .066), (-.039, .0665), (-.045, .070), (-.0495, .056), (-.056, .049), (-.063, .043), (-.070, .038), (-.077, .034), (-.084, .030), (-.091, .026), (-.098, .020), (-.104, .012), (-.107, .004)]
mask_w = lambda y: curve([(-.107, .004), (-.104, .012), (-.098, .020), (-.084, .030), (-.063, .043), (-.045, .058), (-.029, .068), (-.0165, .0745), (0, .0775), (.022, .078), (.041, .0765), (.062, .0715), (.074, .066), (.085, .057), (.094, .044), (.100, .030), (.103, .016)], y) # its outline without the fur
def mask_z(x, y, w, fox=False):
    """height of the carved face over its rim: a dome, brows that slope down to the nose, sunk eyes, cheekbones, a short muzzle"""
    x = abs(x); u = min(1, x / w); D = curve([(-.107, .012), (-.09, .024), (-.06, .034), (-.03, .042), (.01, .048), (.045, .050), (.07, .042), (.09, .027), (.103, .010)], y)
    z = D * (1 - u ** 2.5) ** .62 - .016 * (x / .08) ** 2.5
    r = curve([(-.107, .022), (-.099, .040), (-.088, .049), (-.074, .047), (-.05, .035), (-.025, .020), (.0, .009), (.025, .003), (.05, 0)], y) * (.50 if fox else 1); bw = curve([(-.107, .013), (-.085, .020), (-.05, .017), (-.01, .012), (.03, .010)], y) * (.85 if fox else 1)
    z += r * math.exp(-(max(0, x - bw * .55) / (bw * .85)) ** 2)
    a = math.radians(30); p, q = (x - .040) * math.cos(a) + (y - .016) * math.sin(a), -(x - .040) * math.sin(a) + (y - .016) * math.cos(a) # along and across the eye
    z -= .0085 * math.exp(-(p / .027) ** 4 - ((q + .001) / .0105) ** 2); z += .0055 * math.exp(-((p + .002) / .032) ** 4 - ((q - .0165) / .0075) ** 2); z += .0040 * math.exp(-((x - .050) / .018) ** 2 - ((y + .016) / .013) ** 2)
    m = y - mouth_y(x); z -= .0040 * math.exp(-(m / .0032) ** 2) * smooth(.036, .026, x); return z
mouth_y = lambda x: -.0985 + .0135 * smooth(.004, .030, x) + .010 * smooth(.022, .036, x) # a grin
def animal_mask(M, s=1.0, kind='wolf', nu=26):
    """a carved wolf's or fox's face. Local axes: x across, y up, z out; s = 1 is 16 cm wide. Returns the pieces"""
    fox = kind == 'fox'; rows = []; ax_ = (M.to_3x3() @ V((0, 0, 1)))
    for y, w in MASK_ROWS:
        f_ = .95 if fox else 1; w *= f_; w0 = mask_w(y) * f_; r = []
        for j in range(nu + 1): u = lerp(-1, 1, j / nu); u = math.copysign(abs(u) ** 1.12, u); x = u * w0; e = smooth(.72, 1, abs(u)); r.append(M @ (V((x + math.copysign((w - w0) * e, u), y - .005 * e * (-.05 < y < 0), mask_z(x, y, w0, fox))) * s))
        rows.append(r)
    o = fix(grid('mask', rows, 'mask'))
    if sum(f.normal.dot(ax_) * f.area for f in o.data.polygons) < 0: o.data.flip_normals()
    solid(o, .004 * s, 'maskin', 'mask'); out = [o]; N = 7
    for q in (-1, 1): # ears: curved shells, hollow in front with a rolled edge
        A, B, C = V((q * .047, .076, .018)), V((q * .058, .118, .021)), V((q * (.066 if fox else .062), .180 if fox else .165, .006)); wd = .029; P = []
        for i in range(N + 1):
            t = i / N; c = A.lerp(B, t).lerp(B.lerp(C, t), t); k = max(.02, (1 - t ** 1.7)) * (1 + .10 * math.sin(math.pi * t)); d = (B - A).lerp(C - B, t).normalized(); sd = V((d.y, -d.x, 0)) * q
            sec = [(math.cos(h), -.50 * math.sin(h)) for h in [math.pi * n / 6 for n in range(7)]] + [(-.90, .10), (-.72, .02), (-.36, -.16), (0, -.24), (.36, -.16), (.72, .02), (.90, .10)]
            P.append([M @ ((c + sd * (a * wd * k) + V((0, 0, b_ * wd * k))) * s) for a, b_ in sec])
        e = fix(grid('ear', P, 'mask', close=True)); n_ = len(P[0]); cen = [sum(r, V()) / n_ for r in P]
        if sum((f.center - min(cen, key=lambda c: (c - f.center).length)).dot(f.normal) for f in e.data.polygons if f.normal.dot(ax_) < -.2) < 0: e.data.flip_normals()
        quads = KDTree(N * n_) # the lining is what lies between the two rolled edges
        for i in range(N):
            for j in range(n_): quads.insert((P[i][j] + P[i][(j + 1) % n_] + P[i + 1][j] + P[i + 1][(j + 1) % n_]) / 4, i * n_ + j)
        quads.balance(); set_part(e, 'maskear', lambda f: 8 <= quads.find(sum((e.data.vertices[v].co for v in f.vertices), V()) / len(f.vertices))[1] % n_ <= 11 and f.normal.dot(ax_) > -.3); out.append(e)
    c = V((0, -.0815, mask_z(0, -.0815, .032, fox) + .001)); P = [] # the nose: a rounded triangle
    for i in range(7):
        t = math.pi * (i + .02) / 6.04; P.append([M @ ((c + V((math.cos(h) * math.sin(t) * .0135 * (1 + .28 * math.sin(h)), math.sin(h) * math.sin(t) * .0092, math.cos(t) * .0088))) * s) for h in [2 * math.pi * n / 12 for n in range(12)]])
    e = fix(grid('nose', P, 'masknose', close=True))
    if sum((f.center - M @ (c * s)).dot(f.normal) for f in e.data.polygons) < 0: e.data.flip_normals()
    out.append(e); return out

def paint_mask(b, M, s, main, second, eye, H=.100, eyeglow=0, ear=.106):
    """marks on a mask, in its own axes"""
    from paint import sm, hexc
    sel = b.part('mask'); I = np.array(M.inverted(), np.float32); q = (b.p[sel] @ I[:3, :3].T + I[:3, 3]) / s; x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    full = lambda k: (lambda f: (f.__setitem__(sel, k), f)[1])(np.zeros(len(b.p), np.float32)); G = lambda cx, cy, rx, ry: np.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)
    b.fill(sel, '#e4e0de'); b.blend(full(.40 * sm(.0, -.10, y)), '#c3bcc2'); b.blend(full(.45 * G(.030, -.040, .014, .030)), '#b9b1ba'); b.blend(full(.35 * G(.040, .004, .030, .010)), '#bdb3ba') # its form, softly
    def leaf(cx, cy, ang, L, w, flat=9, bend=0): # a brush stroke, pointed at both ends; flat: how high its upper edge may go
        a = math.radians(ang); u = (x - cx) * math.cos(a) + (y - cy) * math.sin(a); v = -(x - cx) * math.sin(a) + (y - cy) * math.cos(a) - bend * ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) ** 2
        t = np.clip(1 - (u / L) ** 2, 0, 1); return (1 - sm(-.0006, .0006, np.maximum(np.abs(v) - w * t, v - flat))) * (np.abs(u) < L)
    front = 1.0 * (y < .098)
    for a, c in ((leaf(.0415, .0185, 32, .0350, .0150, .0100, 4), main), (leaf(.0400, .0165, 31, .0290, .0118, .0072, 4), '#121015'), (leaf(.0385, .0140, 30, .0185, .0078, .0042, 4), eye)): b.blend(full(a * front), c)
    b.blend(full(leaf(.0345, .0125, 30, .0085, .0060, .0036, 4)), '#dff8ff' if eyeglow else eye)
    if eyeglow: b.glow(full(leaf(.0385, .0140, 30, .0185, .0078, .0042, 4)) * eyeglow, eye)
    for l in ((.0165, -.004, 66, .012, .0026), (.0165, .060, 100, .017, .0046, 9, 10), (.0195, .0525, 52, .0105, .0032), (.0590, -.004, 40, .0125, .0028, 9, 8), (.0540, -.0155, 42, .0095, .0024, 9, 8)): b.blend(full(leaf(*l) * front), main)
    my = -.0985 + .0135 * sm(.004, .030, x) + .010 * sm(.022, .036, x); m_ = (x < .036) * (z > -.01); b.blend(full((1 - sm(.0028, .0036, np.abs(y - my + .0010) / np.maximum(sm(.008, .024, x) * (1 - sm(.031, .036, x)), .02))) * m_), second); b.blend(full((1 - sm(.0007, .0013, np.abs(y - my - .0016))) * m_), '#1c1418')
    for dx, dy in ((.016, -.068), (.021, -.071), (.0185, -.0755)): b.blend(full(1 - sm(.0006, .0011, np.hypot(x - dx, y - dy))), '#5d5560') # whisker holes
    b.fill(b.part('maskin'), '#4a4550'); b.fill(b.part('masknose'), '#121216')
    s_ = b.part('maskear'); b.fill(s_, main); qe = (b.p[s_] @ I[:3, :3].T + I[:3, 3]) / s; t_ = np.clip((qe[:, 1] - .076) / .085, 0, 1); b.blend((1 - sm(.0, .55, t_)) * .55, '#7a2a08', s_)

# ---------------------------------------------------------------- boots
def outline(cx, cy, f, b, hw, n=20, e=2.0, s=1):
    o = []
    for i in range(n):
        a = 2 * math.pi * i / n; c, q = math.cos(a), math.sin(a); k = lerp(1, .82, clamp((f - .07) / .1)) # the toe is blunt
        y = math.copysign(abs(c) ** k, c) * (f if c > 0 else b); x = math.copysign(abs(q) ** (2 / e), q) * hw * (1 + .10 * clamp((f - .1) / .1) * smooth(.1, .8, c))
        o.append((s * max(cx + x, .0035), cy + y))
    return o
def boot(s, rows, sole=.012, tag='boot'):
    P = [[V((x, y, z)) for x, y in outline(cx, cy, f, b, hw, s=s)] for z, cx, cy, f, b, hw in rows]
    up = fix(grid(tag, P, tag, close=True)); z, cx, cy, f, b, hw = rows[-1]
    def slab(z0, z1, g, sel=None, part='sole'):
        q = outline(cx, cy, f + g, b + g, hw + g, 24, s=s); q = [p for p in q if sel is None or sel(p[1])]
        return extrude_outline('sole', q, Matrix.Translation((0, 0, (z0 + z1) / 2)), z1 - z0, part)
    return [up, slab(.022, .046, .010), slab(0, .023, .009, lambda y: y > .015), slab(0, .023, .009, lambda y: y < -.03)]

# ---------------------------------------------------------------- the lacquer masks: a slim, calm face, not an animal's head
SW = [(-.112, .003), (-.108, .013), (-.099, .023), (-.080, .036), (-.055, .049), (-.028, .060), (.0, .068), (.030, .0715), (.055, .069), (.076, .058), (.091, .040), (.099, .021), (.102, .004)]
sleek_w = lambda y: max(.002, float(np.interp(y, [a for a, _ in SW], [b for _, b in SW])))
def sleek_z(x, y, w):
    x = abs(x); u = min(1, x / w); D = curve([(-.112, .014), (-.08, .030), (-.03, .043), (.03, .046), (.07, .038), (.102, .014)], y); z = D * (1 - u ** 2.2) ** .60 - .010 * (x / .07) ** 2
    z += curve([(-.075, 0), (-.050, .0150), (-.035, .0110), (.0, .0045), (.03, 0)], y) * math.exp(-(x / .0095) ** 2) # a thin nose, highest at its tip
    z += .0060 * math.exp(-(x / .024) ** 2 - ((y + .060) / .024) ** 2); z += .0030 * math.exp(-((x - .034) / .026) ** 2 - ((y - .034) / .011) ** 2) # lips and brows
    a = math.radians(20); p, q = (x - .034) * math.cos(a) + (y - .012) * math.sin(a), -(x - .034) * math.sin(a) + (y - .012) * math.cos(a); return z - .0050 * math.exp(-(p / .026) ** 2 - (q / .011) ** 2)
def sleek_mask(M, s=1.0, kind='fox', nu=28, nv=34):
    ax_ = M.to_3x3() @ V((0, 0, 1)); rows = []
    for i in range(nv + 1):
        y = lerp(.102, -.112, .5 - .5 * math.cos(math.pi * i / nv)); w = sleek_w(y); rows.append([M @ (V((x, y, sleek_z(x, y, w))) * s) for x in [w * math.sin(math.pi / 2 * (j / nu * 2 - 1)) for j in range(nu + 1)]])
    o = fix(grid('mask', rows, 'mask'))
    if sum(f.normal.dot(ax_) * f.area for f in o.data.polygons) < 0: o.data.flip_normals()
    solid(o, .004 * s, 'maskin', 'mask'); out = [o]; N = 8; fox = kind == 'fox'
    for q in (-1, 1): # slim ears that grow out of the brow
        A, B, C = (V((q * .040, .074, .016)), V((q * .052, .118, .018)), V((q * .058, .178, .004))) if fox else (V((q * .046, .070, .014)), V((q * .060, .104, .014)), V((q * .072, .146, .000))); wd = .021 if fox else .024; P = []
        for i in range(N + 1):
            t = i / N; c = A.lerp(B, t).lerp(B.lerp(C, t), t); k = max(.015, 1 - t ** 1.8) * (1 + .12 * math.sin(math.pi * t)); d = (B - A).lerp(C - B, t).normalized(); sd = V((d.y, -d.x, 0)) * q
            sec = [(math.cos(h), -.55 * math.sin(h)) for h in [math.pi * n / 7 for n in range(8)]] + [(-.92, .10), (-.76, .02), (-.38, -.18), (0, -.27), (.38, -.18), (.76, .02), (.92, .10)]; P.append([M @ ((c + sd * (a * wd * k) + V((0, 0, b * wd * k))) * s) for a, b in sec])
        e = fix(grid('ear', P, 'mask', close=True)); nn = len(P[0]); qd = KDTree(N * nn)
        for i in range(N):
            for j in range(nn): qd.insert((P[i][j] + P[i][(j + 1) % nn] + P[i + 1][j] + P[i + 1][(j + 1) % nn]) / 4, j)
        qd.balance(); set_part(e, 'maskear', lambda f: 9 <= qd.find(f.center)[1] <= 12); out.append(e)
    return out
def paint_sleek(b, M, s, kind, main, second, eye, eyeglow=0):
    from paint import sm, hexc
    fox = kind == 'fox'; sel = b.part('mask'); I = np.array(M.inverted(), np.float32); q = (b.p[sel] @ I[:3, :3].T + I[:3, 3]) / s; x, y = np.abs(q[:, 0]), q[:, 1]; full = lambda k: (lambda f: (f.__setitem__(sel, k), f)[1])(np.zeros(len(b.p), np.float32))
    b.fill(sel, '#efebe8'); b.blend(full(.45 * sm(.01, -.11, y)), '#cbc2ca')
    def leaf(cx, cy, ang, L, w, bend=0, tail=1.0): # a brush stroke: full at the start (tail > 1: a long thin end)
        a = math.radians(ang); u = ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / L; v = -(x - cx) * math.sin(a) + (y - cy) * math.cos(a) - bend * (u * L) ** 2; t = np.clip(1 - np.abs(u) ** 2, 0, 1) ** .8 * np.where(u > 0, np.clip(1 - u, 0, 1) ** (tail - 1), 1); return (1 - sm(-.0004, .0004, np.abs(v) - w * t)) * (np.abs(u) < 1)
    front = 1.0 * (y < .096); ea = 24 if fox else 17; add = lambda k, c: b.blend(full(k * front), c)
    add(leaf(.0400, .0150, ea, .0330, .0105, 5), main); add(leaf(.0370, .0128, ea - 1, .0265, .0078, 5), '#141017'); core = leaf(.0345, .0112, ea - 2, .0175, .0050, 5); add(core, eye)
    if eyeglow: b.glow(full(core) * eyeglow, eye); add(leaf(.0330, .0106, ea - 2, .0085, .0032, 5), '#ffffff')
    if fox: marks = ((.0, .066, 90, .021, .0042), (.0125, .064, 72, .019, .0036, -9), (.0235, .058, 56, .014, .0028, -9), (.0300, .0330, 26, .017, .0024, 8, 1.5), (.0530, -.0100, 14, .0155, .0026, 10), (.0480, -.0235, 20, .0145, .0024, 10), (.0405, -.0360, 28, .0125, .0021, 10))
    else: marks = ((.0, .056, 90, .034, .0030), (.0110, .070, 80, .022, .0034), (.0350, .0360, 14, .024, .0036, 0, 1.6), (.0500, -.0160, -52, .026, .0034), (.0395, -.0240, -56, .021, .0024))
    for m in marks: add(leaf(*m), main)
    my = -.0745 + .0085 * sm(.004, .026, x) ** 1.5; 
    if fox: add((1 - sm(.0007, .0012, np.abs(y - my))) * (x < .025), '#2a161e'); add(np.clip(1 - np.hypot(x / .009, (y - my) / .0030), 0, 1) > .05, second)
    else: my = -.0760 - .006 * sm(.010, .034, x); add((1 - sm(.0012, .0018, np.abs(y - my))) * (x < .034), '#1b1118'); add((np.abs(x - .0205) < .0030 * np.clip((my - y) / -.010 + 1, 0, 1)) * (y > my - .010) * (y < my), '#1b1118')
    add(np.hypot(x / .0062, (y + .0525) / .0036) < 1, '#1b1118')
    for dx, dy in ((.020, -.055), (.026, -.058), (.0225, -.0625)): add(1 - sm(.0005, .0009, np.hypot(x - dx, y - dy)), '#6a5a64')
    b.fill(b.part('maskin'), '#3b3540'); s_ = b.part('maskear'); b.fill(s_, main); b.bevel(sel, '#ffffff', '#5a4a55', .0008, .3)
