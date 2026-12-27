# (part of sena.py) belts, rounds, gloves, the mechanical leg, the bag, the tails, the fox mask
allt, coat_t, top_t, leg_t = bvh(shorts, top), bvh(coat), bvh(top), bvh(leg_)
def strap(mat, trees, c, n, w, a0=0, a1=360, seg=24, buckles=(), W_=None, part='belt', bh=None, bw=.026, **k):
    o, mid = band('strap', trees, c, n, w, a0, a1, seg, part=part, **k); W_ = W_ or W; bind(o, W_); add(mat, o)
    for i in buckles:
        p, t, d = pick(mid, i)
        for b in buckle(p, t, d, bh or w * 1.45, bw): rigid(b, W_(p)); add(mat, b)
        q, t, d = pick(mid, i + 2); l = box('loop', basis(q + d * .001, t, d), (.007, w * 1.14, .005), part=part); rigid(l, W_(q)); add(mat, l)
    return mid
for z in (1.146, 1.110, 1.074): strap('gear', allt, (0, .035, z), (0, 0, 1), .027, seg=30, buckles=[0], bw=.024)
hip = strap('gear', allt, (0, .015, 1.000), (-.20, -.04, 1), .032, seg=32, buckles=[1, 28], lift=.004)
for z in (.700, .640): strap('gear', leg_t, (-.083, .0, z), (.06, 0, 1), .027, seg=18, buckles=[1], R=.14)
for s in (1, -1): strap('gear', coat_t, (s * .222, -.025, 1.300), (1, 0, 0), .026, seg=18, buckles=[2], R=.12, ref=V((0, .5, .85)))
strap('gear', bvh(top, body), (0, -.022, 1.374), (0, .16, 1), .020, seg=22, buckles=[0], bw=.024, R=.2, W_=lambda p: {'J_Bip_C_Neck': 1})
for z in (.330, .285): strap('gear', bvh(boots[0]), (-.0815, -.045, z), (0, 0, 1), .018, seg=16, buckles=[4], W_=wboot, R=.14, bw=.020, thick=.0025)
# the rounds across her chest, and the bag's strap down her back, one line over her right shoulder
CN = V((-.70, 0, .70)); CC = V((-.005, .02, 1.190)); mid = strap('gear', top_t, CC, CN, .034, -74, 74, 26, ref=V((0, 1, 0)))
L = [0]
for (a, _), (b, _) in zip(mid, mid[1:]): L.append(L[-1] + (b - a).length)
nr = int(L[-1] / .0165); k = 0
for i in range(1, nr):
    s = i * L[-1] / nr
    while L[k + 1] < s: k += 1
    u = (s - L[k]) / (L[k + 1] - L[k]); p = mid[k][0].lerp(mid[k + 1][0], u); d = mid[k][1].lerp(mid[k + 1][1], u).normalized(); t = (mid[k + 1][0] - mid[k][0]).normalized(); x = d.cross(t).normalized(); x = x if x.z > 0 else -x; c = p + d * .0040
    for o in (tube('round', [c - x * .021, c + x * .013], .0052, 7, 'brass'), tube('tip', [c + x * .013, c + x * .021, c + x * .028], lambda t: lerp(.0046, .0008, t), 7, 'copper')): rigid(o, W(p)); add('gear', o)
    if i % 2: o = box('loop', basis(c + d * .0035, x, d), (.013, .0145, .0065), .001, 'belt'); rigid(o, W(p)); add('gear', o)
strap('gear', coat_t, (.078, .0, 1.195), (-.97, 0, .24), .026, 112, 244, 20, buckles=[12], ref=V((0, 1, 0)), ease=6)
# pass card on its cord
cord = [V((s * x, y, z)) for s, x, y, z in ((1, .040, -.005, 1.352), (1, .030, .040, 1.330), (1, .012, .075, 1.306), (1, 0, .085, 1.296), (-1, .012, .075, 1.306), (-1, .030, .040, 1.330), (-1, .040, -.005, 1.352))]
def on(p, tree, lift):
    h = tree.ray_cast(V((p.x, .5, p.z)), V((0, -1, 0))); return V((p.x, max(h[0].y + lift, p.y if lift > .02 else -9), p.z)) if h[0] else p
cord = [on(p, top_t, .005) for p in cord]; o = tube('cord', [on(bez(cord, i / 24), top_t, .0045) for i in range(25)], .0020, 5, 'steel'); bind(o, W); add('gear', o)
q = on(V((0, 0, 1.290)), top_t, .007)
for o in (ring('ring', basis(q, (1, 0, 0), (0, 1, 0)), .0075, .0016, 12, 4), box('card', basis(on(V((0, 0, 1.254)), top_t, .010), (1, 0, 0), (0, 1, .25)), (.030, .044, .003), .001, 'card')): rigid(o, W(q)); add('gear', o)

# ---- fingerless gloves
glove = shell('glove', body, lambda c, w: .500 < abs(c.x) < .650, lambda p: .0026, 1, .0016, None)
for s in (1, -1):
    bisect(glove, (s * .636, 0, 1.30), (s, 0, 0)); bisect(glove, (s * .597, .030, 1.29), (s * .75, .66, 0), lambda c, s=s: c.x * s > 0 and c.y > .016 and c.x * s < .62)
bind(glove, W); add('wear', glove)
for s in (1, -1): strap('gear', bvh(glove), (s * .548, -.018, 1.297), (1, 0, 0), .017, seg=14, buckles=[1], R=.09, bw=.020, ref=V((0, 0, 1)))

# ---- the mechanical leg, her right
ax = lambda z: V((curve([(.10, .080), (.4, .082), (.6, .0770), (.85, .084)], z), curve([(.10, -.018), (.15, -.032), (.3, -.044), (.42, -.045), (.5, -.028), (.6, -.006), (.85, .001)], z), z))
TH, SHN, FT, TO = (f'J_Bip_R_{n}' for n in ('UpperLeg', 'LowerLeg', 'Foot', 'ToeBase')); A0 = bvh(body, sel=lambda c: c.x > .003 and c.z < .90)
dr = lambda a: V((math.sin(math.radians(a)), math.cos(math.radians(a)), 0)) # 0 the front, 90 the outer side
def rad(c, d): h = A0.ray_cast(c + d * .14, -d, .14); return (.14 - h[3]) if h[0] else .045
def plate(z0, z1, a0, a1, off, thick, part, nz=4, na=6, taper=(0, 0), swell=0.0, crest=0.0):
    P = []
    for i in range(nz + 1):
        t = i / nz; z = lerp(z0, z1, t); c = ax(z); row = []; m = (a0 + a1) / 2; hw = (a1 - a0) / 2 * (1 - lerp(*taper, t))
        for j in range(na + 1): u = j / na * 2 - 1; d = dr(m + u * hw); row.append(c + d * (max(rad(c, d), .030) + off + swell * math.sin(math.pi * t) + crest * max(0, 1 - abs(u) * 1.6)))
        P.append(row)
    for _ in range(2):
        for r in P:
            for j in range(1, len(r) - 1): r[j] = r[j].lerp((r[j - 1] + r[j + 1]) / 2, .4)
    o = fix(grid('plate', P, part)); m = ax((z0 + z1) / 2)
    if sum(f.normal.dot(f.center - m) for f in o.data.polygons) < 0: o.data.flip_normals()
    return solid(o, thick, part, part)
def mech(o, b=None): rigid(o, b) if b else bind(o, W); add('mech', o); return o
def slot(z, a, off, size, part='glow', bone=None): c = ax(z); d = dr(a); return mech(box('slot', basis(c + d * (rad(c, d) + off), V((0, 0, 1)), d), size, .0012, part), bone)
# thigh: a cuff, a big front plate in lighter metal, side and back plates
mech(plate(.772, .752, -180, 180, .006, .005, 'core', 2, 24), TH)
mech(plate(.750, .640, -62, 66, .007, .006, 'light', 6, 10, (0, .38), .005, .004), TH); mech(plate(.735, .672, -30, 34, .016, .004, 'plate', 4, 6, (.05, .55), .002, .003), TH)
mech(plate(.745, .600, 74, 140, .006, .005, 'plate', 6, 6, (.05, .30), .004), TH); mech(plate(.745, .600, -140, -70, .004, .005, 'plate', 6, 6, (.05, .30), .003), TH); mech(plate(.740, .610, 150, 210, .006, .005, 'plate', 6, 6, (.0, .3), .004), TH)
mech(plate(.636, .598, -46, 50, .006, .005, 'plate', 3, 8, (.05, .25), .003), TH)
for k in range(3): slot(.728 - k * .017, 82, .013, (.0045, .012, .004), bone=TH)
# knee: a pointed cap, a disc at each side
KN = {TH: .5, SHN: .5}
mech(plate(.590, .505, -50, 50, .012, .007, 'light', 6, 8, (.45, .50), .009, .007), KN); mech(plate(.576, .520, -92, 92, .004, .005, 'core', 3, 14, (.1, .1), .002), KN)
def disc(c, d, rs, bone):
    c, d = V(c), V(d).normalized(); u = V((0, 0, 1)); u = (u - d * u.dot(d)).normalized(); v = d.cross(u)
    for r, h, prt in rs:
        P = [[c + d * z + (u * math.cos(a) + v * math.sin(a)) * r * k for a in [2 * math.pi * i / 16 for i in range(16)]] for z, k in ((-.010, 1), (h * .8, 1), (h, .88), (h, .01))]; o = fix(grid('disc', P, prt, close=True))
        if sum(f.normal.dot(f.center - c) for f in o.data.polygons) < 0: o.data.flip_normals()
        mech(o, bone)
RS = lambda k: ((.031 * k, .011 * k, 'plate'), (.023 * k, .014 * k, 'glow'), (.018 * k, .0165 * k, 'core'), (.009 * k, .0185 * k, 'glow'), (.005 * k, .0195 * k, 'plate'))
kc = ax(.548); disc(kc + V((rad(kc, dr(90)) + .004, 0, 0)), (1, 0, 0), RS(1), KN); disc(kc - V((rad(kc, dr(-90)) + .001, 0, 0)), (-1, 0, 0), RS(.8), KN)
# shin and calf
mech(plate(.492, .270, -56, 58, .008, .006, 'plate', 9, 10, (.12, .42), .007, .006), SHN); mech(plate(.486, .395, -34, 36, .019, .005, 'light', 5, 6, (.35, .55), .004, .005), SHN); mech(plate(.340, .262, -30, 32, .018, .005, 'light', 4, 6, (.5, .15), .003, .003), SHN)
mech(plate(.486, .290, 66, 122, .006, .005, 'plate', 7, 5, (.05, .35), .006), SHN); mech(plate(.486, .290, -122, -64, .004, .005, 'plate', 7, 5, (.05, .35), .004), SHN); mech(plate(.480, .270, 130, 230, .006, .006, 'plate', 8, 8, (.1, .35), .008), SHN)
for k in range(4): slot(.440 - k * .020, 64, .016, (.012, .006, .005), bone=SHN)
mech(plate(.252, .222, -180, 180, .008, .005, 'core', 2, 20), SHN); mech(plate(.246, .230, -60, 60, .014, .004, 'light', 2, 8, (.1, .1)), SHN)
f_ = lambda z, a, r: ax(z) + dr(a) * r
for a in (152, 208): mech(tube('piston', [f_(.262, a, .050), f_(.225, a, .050)], .0060, 8, 'core'), SHN); mech(tube('rod', [f_(.230, a, .050), f_(.165, a, .046)], .0036, 7, 'rod'), {SHN: .5, FT: .5}); mech(tube('piston', [f_(.172, a, .047), f_(.140, a, .046)], .0066, 8, 'core'), FT)
cb = [f_(z, a, r) for z, a, r in ((.655, 58, .083), (.61, 68, .070), (.56, 60, .066), (.50, 66, .058), (.45, 74, .056))]; mech(tube('cable', [bez(cb, i / 14) for i in range(15)], .0048, 6, 'cable'))
wf = lambda p: mix(mix({FT: 1}, {SHN: 1}, smooth(.13, .22, p.z)), {TO: 1}, smooth(.055, .105, p.y) * (1 - smooth(.10, .18, p.z)))
def footshape(rows, s=1): return fix(grid('foot', [[V((x, y, z)) for x, y in outline(cx, cy, f, b, hw, s=s)] for z, cx, cy, f, b, hw in rows], 'core', close=True))
FR = [(.215, .079, -.038, .040, .040, .036), (.165, .079, -.032, .052, .044, .037), (.135, .079, -.028, .076, .048, .039), (.11, .079, -.026, .110, .052, .042), (.085, .079, -.026, .143, .056, .045), (.06, .079, -.026, .161, .058, .048), (.038, .079, -.026, .169, .059, .049)]
foot = footshape(FR); bind(foot, wf); add('mech', foot); ft_t = bvh(foot); sole = extrude_outline('sole', outline(.079, -.026, .175, .065, .055, 24), Matrix.Translation((0, 0, .034)), .024, 'sole'); bind(sole, wf); add('mech', sole)
for g in (lambda y: y > .010, lambda y: y < -.032): o = extrude_outline('sole', [p for p in outline(.079, -.026, .174, .064, .054, 24) if g(p[1])], Matrix.Translation((0, 0, .0115)), .023, 'sole'); bind(o, wf); add('mech', o)
def toepl(ys, hw, off, part, th=.005): # scales over the instep, from the shin to the toe
    P = []
    for y in ys:
        row = []
        for j in range(9): u = j / 8 * 2 - 1; x = .079 + u * hw; h = ft_t.ray_cast(V((.079, y - .012, .055)) + (V((u * .95, .35, 1.15 - .75 * abs(u) ** 1.5)).normalized()) * .3, -(V((u * .95, .35, 1.15 - .75 * abs(u) ** 1.5)).normalized()), .3); row.append((h[0] if h[0] else V((x, y, .1))) + V((u * .95, .35, 1)).normalized() * off)
        P.append(row)
    o = fix(grid('toe', P, part)); c = V((.079, sum(ys) / len(ys), .05))
    if sum(f.normal.dot(f.center - c) for f in o.data.polygons) < 0: o.data.flip_normals()
    solid(o, th, part, part); bind(o, wf); add('mech', o)
toepl((-.004, .012, .026), .040, .005, 'light'); toepl((.024, .040, .054), .042, .006, 'plate'); toepl((.052, .066, .080), .044, .007, 'light'); toepl((.078, .094, .110, .124), .046, .007, 'plate')
ac = V((.079, -.036, .150)); disc(ac + V((.037, 0, 0)), (1, 0, 0), RS(.72), FT); disc(ac - V((.037, 0, 0)), (-1, 0, 0), RS(.62), FT)
limb = body.copy(); limb.data = body.data.copy(); bpy.context.scene.collection.objects.link(limb); cut(limb, lambda f: f.calc_center_median().x > .004 and .175 < f.calc_center_median().z < .845)
while limb.data.uv_layers: limb.data.uv_layers.remove(limb.data.uv_layers[0])
studio.one_leg(limb, .87); set_part(limb, 'limb'); add('mech', limb)

# ---- the bag on her lower back, its belt, what hangs on it
h = coat_t.ray_cast(V((0, -1, 1.045)), V((0, 1, 0))); n_ = V((0, -1, .10)).normalized(); MB = basis(h[0] - n_ * .002, V((1, 0, 0)), n_); MB = MB if (MB.to_3x3() @ V((0, 1, 0))).z > 0 else MB @ Matrix.Rotation(math.pi, 4, 'Z')
wb = {'J_Bip_C_Hips': .65, 'J_Bip_C_Spine': .35}; bag = pouch('bag', (.215, .112, .062), MB, 'bag', 20, 10, bend=.24); rigid(bag, wb); add('gear', bag); P3 = lambda x, y, z: MB @ V((x, y, z - x * x / .48))
strap('gear', coat_t, (0, .02, 1.055), (0, .0, 1), .030, 78, 282, 26, part='pinkbelt', ref=V((0, 1, 0)), lift=.003, ease=8, W_=lambda p: mix(W(p), wb, .7))
zp = tube('zip', [P3(lerp(-.082, .082, k / 12), .022, .0600 - .010 * (lerp(-1, 1, k / 12)) ** 2) for k in range(13)], .0024, 5, 'steel'); rigid(zp, wb); add('gear', zp)
trim = tube('trimline', [P3(lerp(-.090, .090, k / 12), .036, .0530 - .008 * (lerp(-1, 1, k / 12)) ** 2) for k in range(13)], .0024, 5, 'pinkbelt'); rigid(trim, wb); add('gear', trim)
F = V((0, -1, 0)); sgx = (MB.to_3x3() @ V((1, 0, 0))).x; KEYS = []
def hang(x, y, n, fn):
    q = P3(x * sgx, y, .060); q.y -= .010; o = [ring('ring', basis(q + V((0, 0, -.006)), (1, 0, 0), F), .009, .0017, 12, 4)]; c, e = chain(q + V((0, 0, -.014)), n, .013, .0074, .0018); KEYS.append(o + c + fn(e))
def bell(e):
    c = e + V((0, -.004, -.017)); P = [[c + V((math.cos(a) * r, math.sin(a) * r, z)) for a in [2 * math.pi * i / 14 for i in range(14)]] for r, z in [(.0165 * math.sin(math.pi * (k + .06) / 8.12), .0165 * math.cos(math.pi * (k + .06) / 8.12)) for k in range(9)]]
    return [fix(grid('bell', P, 'bell', close=True)), ring('band', basis(c, (1, 0, 0), (0, 0, 1)), .0165, .0016, 16, 4), ring('eye', basis(c + V((0, 0, .019)), (1, 0, 0), F), .004, .0013, 8, 4)]
hang(.040, -.020, 3, bell); hang(.068, -.012, 1, lambda e: charm(e + V((0, 0, .004)), .040, F, wide=1.05) + key(e + V((.004, .001, -.040)), .046, F, .1, 'steel'))
for k, o in enumerate(KEYS):
    top_ = max((v.co for x in o for v in x.data.vertices), key=lambda c: c.z).copy(); CHAINS.append((f'J_Sec_Keys{k + 1}', 'J_Bip_C_Hips', [top_, top_ - V((0, 0, .055)), top_ - V((0, 0, .11))]))
    for x in o: bind(x, lambda p, k=k, t=top_: mix({f'J_Sec_Keys{k + 1}_1': 1}, {f'J_Sec_Keys{k + 1}_2': 1}, smooth(.035, .075, t.z - p.z))); add('gear', x)
# a chain that swings from the hip belt, her left
p, t, d = pick(hip, 5); A = p + d * .004; p, t, d = pick(hip, 10); B = p + d * .004; pts = [A.lerp(B, i / 13) + V((A.lerp(B, .5).x * .10, .012, 0)) * math.sin(math.pi * i / 13) - V((0, 0, .075 * math.sin(math.pi * i / 13))) for i in range(14)]
for i, (a, b) in enumerate(zip(pts, pts[1:])):
    x = (b - a).normalized(); o = V((-1, .6, 0)).normalized(); o = (o - x * o.dot(x)).normalized(); l = ring('link', basis((a + b) / 2, x, o if i % 2 else o.cross(x)), .0052, .0016, 8, 4, 'steel', 1.7); rigid(l, {'J_Bip_C_Hips': .8, 'J_Bip_L_UpperLeg': .2}); add('gear', l)

# ---- three tails, each on its chain
for k, x in enumerate((.105, 0, -.105)):
    a = V((x * .85, -.112, .935)); b = V((x * 1.0, -.190 - .012 * (x == 0), .800)); n = 7; d = (b - a).normalized(); nm = f'J_Sec_Tail{k + 1}'
    links = [ring('link', basis(a.lerp(b, (i + .5) / n), d, V((1, 0, 0)) if i % 2 else V((1, 0, 0)).cross(d)), .0078, .0024, 10, 5, 'steel', 1.6) for i in range(n)]
    pt = [b, b + V((x * .10, -.018, -.10)), b + V((x * .28, -.040, -.22)), b + V((x * .50, -.052, -.34)), b + V((x * .66, -.046, -.45))]; cp = tube('cap', [b + V((0, 0, .008)), b - V((0, 0, .004)), b - V((0, 0, .022))], lambda t: lerp(.009, .017, t), 10, 'steel')
    rT = lambda t: curve([(0, .012), (.18, .030), (.45, .048), (.66, .050), (.85, .034), (1, .001)], t); tl = tube('tail', [bez(pt, i / 22) for i in range(23)], rT, 14, 'tail', ell=(1, .86)); locks_ = []
    for j in range(46): # fur: tufts that lie along it and stand off a little at their points
        s = .10 + .78 * ((j * .618) % 1); an = j * 2.3999; c = bez(pt, s); tt = (bez(pt, s + .03) - bez(pt, s - .03)).normalized(); u = V((1, 0, 0)); u = (u - tt * u.dot(tt)).normalized(); v = tt.cross(u); o = u * math.cos(an) + v * math.sin(an) * .86; r = rT(s); L_ = lerp(.085, .12, RND.random()) * lerp(.75, 1, smooth(.1, .4, s)); e_ = min(s + L_ / .47, 1.03); c2 = bez(pt, min(e_, 1)) + tt * .47 * max(0, e_ - 1); r2 = rT(min(e_, 1))
        locks_.append(lock([c + o * r * .90, bez(pt, (s + min(e_, 1)) / 2) + o * (rT((s + min(e_, 1)) / 2) + .004), c2 + o * (r2 + .010)], .034 * lerp(.7, 1, r / .05), .22, 5, out=o, base=.35, peak=.45, c=c - o * .3, sides=4))
    fur = hair('tuft', locks_, 'tail'); fur.data.attributes.remove(fur.data.attributes['hv'])
    TL = [bez(pt, i / 60) for i in range(61)]; kd = KDTree(61); [kd.insert(q, i) for i, q in enumerate(TL)]; kd.balance()
    CHAINS.append((nm, 'J_Bip_C_Hips', [a, b, bez(pt, .30), bez(pt, .60), bez(pt, .82), pt[-1]]))
    def tw(p, nm=nm, kd=kd, a=a, b=b):
        if p.z > b.z + .001: t = clamp((p - a).dot(b - a) / (b - a).length_squared); return mix({f'{nm}_1': 1}, {f'{nm}_2': 1}, smooth(.85, 1.1, t))
        s = kd.find(p)[1] / 60; j = curve([(0, 1.0), (.30, 2.0), (.60, 3.0), (.82, 4.0), (1, 4.6)], s); j = min(j, 4.0); i = min(int(j), 3); return mix({f'{nm}_{i + 1}': 1}, {f'{nm}_{i + 2}': 1}, smooth(.15, .85, j - i))
    for o in links: bind(o, lambda p, nm=nm: {f'{nm}_1': 1})
    add('gear', *links); [bind(o, tw) for o in (cp, tl, fur)]; add('gear', cp); add('fur', tl, fur)
    MARKS.setdefault('tail', []).append((b, pt[-1]))

# ---- on the hood: the lens at her right temple
def onhood(x, z, d=V((0, 1, 0))): h = HT.ray_cast(V((x, 0, z)) + d * .4, -d); return h[0], h[1]
p, n = onhood(.074, 1.612, V((.30, 1, .25)).normalized()); LENS = (p.copy(), n.copy()); hp = {'J_Bip_C_Head': 1}
def lens(rs):
    u = V((0, 0, 1)); u = (u - n * u.dot(n)).normalized(); v = n.cross(u)
    for r, z0, z1, k1, prt in rs:
        P = [[p + n * z + (u * math.cos(a) + v * math.sin(a)) * r * k for a in [2 * math.pi * i / 20 for i in range(20)]] for z, k in ((-.012, 1), (z0, 1), (z1, k1), (z1 - (.0015 if prt == 'core' else 0), .01))]; o = fix(grid('lens', P, prt, close=True))
        if sum(f.normal.dot(f.center - p) for f in o.data.polygons) < 0: o.data.flip_normals()
        rigid(o, hp); add('mech', o)
lens([(.027, .003, .007, .86, 'core'), (.021, .007, .010, .86, 'plate'), (.0165, .009, .0115, .80, 'core'), (.0125, .0115, .0145, .72, 'glow')])
# ---- the fox mask: at the left of the hood, or on her face
if MASKED: MM = basis(V((0, .082, 1.482)), (-1, 0, 0), (0, 1, .02)); MS = 1.0
else:
    d = V((-.62, .80, .16)).normalized(); h = HT.ray_cast(V((-.03, -.01, 1.585)) + d * .4, -d); d2 = V((-.52, .85, .12)).normalized(); MM = basis(h[0] + d * .004, V((d2.y, -d2.x, 0)), d2) @ Matrix.Rotation(math.radians(-6), 4, 'Z'); MS = .70
if (MM.to_3x3() @ V((0, 1, 0))).z < 0: MM = MM @ Matrix.Rotation(math.pi, 4, 'Z')
for o in sleek_mask(MM, MS, 'fox'): rigid(o, 'J_Bip_C_Head'); add('mask', o)
