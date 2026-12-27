# (part of toma.py) the mechanical arm, his left. Built as a machine, not as plates on a sleeve: a ribbed core, bundles of
# artificial muscle, layered armour with chamfered rims, a hinge that turns the way the elbow does, and a jointed hand.
# Directions round the arm (degrees): 0 is up in this pose and outward when the arm hangs, 90 the front, -90 the back, 180 his side
UA, LA, HA = 'J_Bip_L_UpperArm', 'J_Bip_L_LowerArm', 'J_Bip_L_Hand'; SH = {UA: .7, 'J_Bip_L_Shoulder': .3}; EL = {UA: .5, LA: .5}
bone_ = lambda n: arm.data.bones[n].head_local.copy()
def slice_(x, w=.012):
    ps = [v.co for v in body.data.vertices if abs(v.co.x + x) < w and v.co.z > 1.25]; y, z = [p.y for p in ps], [p.z for p in ps]
    return (min(y) + max(y)) / 2, (min(z) + max(z)) / 2, (max(y) - min(y)) / 2, (max(z) - min(z)) / 2
SX = (.20, .26, .32, .37, .43, .50, .56, .61); SL = [slice_(x) for x in SX]; print('ARM', [[round(a, 4) for a in s] for s in SL])
def ax(x): # the arm's middle line, measured on the figure
    x = abs(x); return V((-x, curve([(a, s[0]) for a, s in zip(SX, SL)], x), curve([(a, s[1]) for a, s in zip(SX, SL)], x)))
def rad_(a): a = math.radians(a); return V((0, math.sin(a), math.cos(a)))
def at(x, a, r): return ax(x) + rad_(a) * r
def mech(o, bone=None):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); la = bm.faces.layers.int.get('part'); inn = part_id('inner')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[la] == inn], context='FACES'); bm.to_mesh(o.data); bm.free() # nobody sees the inner sides, and they would eat the picture
    rigid(o, bone) if bone else bind(o, W); add('mech', o); return o
def armor(rows, part, bone, nx=2, na=8, th=.005, drop=.004, cham=.0032):
    """a plate cut to shape: rows = (x, from angle, to angle, radius) down the arm. Its rim is chamfered all round, its sides fall away by drop"""
    X = []
    for i, (p, q) in enumerate(zip(rows, rows[1:])):
        for k in range(nx): X.append([lerp(a, b, k / nx) for a, b in zip(p, q)])
    X.append(list(rows[-1])); first, last = X[0], X[-1]; L = abs(last[0] - first[0]); e = min(.0035 / L, .1)
    inner = lambda t: [curve([(r[0], r[j]) for r in X], lerp(first[0], last[0], t)) for j in range(4)]
    X = [first, inner(e)] + X[1:-1] + [inner(1 - e), last]; P = []
    for i, (x, lo, hi, r) in enumerate(X):
        end = i in (0, len(X) - 1); half = max(math.radians(hi - lo) / 2 * r, 1e-4); eu = min(.0035 / half, .45)
        us = [-1, -1 + eu] + [lerp(-1 + eu, 1 - eu, j / (na - 2)) for j in range(1, na - 2)] + [1 - eu, 1]
        P.append([at(x, lerp(lo, hi, (u + 1) / 2), r - drop * abs(u) ** 2.2 - (cham if end or abs(u) == 1 else 0)) for u in us])
    o = fix(grid('plate', P, part)); m = ax((first[0] + last[0]) / 2)
    if sum(f.normal.dot(f.center - ax(f.center.x)) for f in o.data.polygons) < 0: o.data.flip_normals()
    solid(o, th, 'inner', part); return mech(o, bone)
def ringed(xs, part, bone, seg=18, sq=(1, 1)):
    """a turned part round the arm: xs = (x, radius)"""
    P = [[ax(x) + V((0, math.sin(a) * r * sq[0], math.cos(a) * r * sq[1])) for a in [2 * math.pi * k / seg for k in range(seg)]] for x, r in xs]
    return mech(fix(grid('ring', P, part, close=True)), bone)
def turned(c, d, prof, part, bone, seg=16):
    """a turned part on any axis d through c: prof = (height, radius)"""
    M = basis(c, d.orthogonal(), d); P = [[M @ V((math.cos(a) * r, math.sin(a) * r, h)) for a in [2 * math.pi * k / seg for k in range(seg)]] for h, r in prof]
    return mech(fix(grid('turned', P, part, close=True)), bone)
def bolt(x, a, r, bone, s=.0042): d = rad_(a); return turned(at(x, a, r), d, [(-.003, s), (.0012, s), (.0022, s * .75), (.0022, .0004)], 'rod', bone, 6)
def blade(pts, c, xd, yd, depth, part, bone, bev=.0025):
    """a flat cut piece with a chamfered outline"""
    n = V(xd).cross(V(yd)).normalized(); xd, yd = V(xd), V(yd); g = V((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts), 0)); P = []
    for h, k in ((-1, .0), (-1, 1), (-.45, 2), (.45, 2), (1, 1), (1, .0)):
        row = []
        for u, v in pts:
            d = V((u, v, 0)) - g; f = 0 if k == 0 else 1 - (bev / max(d.length, bev * 1.5) if k == 1 else 0); q = g + d * f; row.append(V(c) + xd * q.x + yd * q.y + n * (h * depth / 2))
        P.append(row)
    return mech(fix(grid('blade', P, part, close=True)), bone)

# ---- the core, and where it meets the shoulder
stub = body.copy(); stub.data = body.data.copy(); bpy.context.scene.collection.objects.link(stub)
cut(stub, lambda f: -.185 < f.calc_center_median().x < -.150 and f.calc_center_median().z > 1.2); stub.data.uv_layers.remove(stub.data.uv_layers[0]); set_part(stub, 'limb'); add('mech', stub)
def core(x0, x1, n, r, bone=None):
    xs = []
    for i in range(n): a, b = lerp(x0, x1, i / n), lerp(x0, x1, (i + 1) / n); q = r((a + b) / 2); xs += [(a, q * .86), (lerp(a, b, .25), q), (lerp(a, b, .75), q)]
    return ringed(xs + [(x1, r(x1) * .86)], 'limb', bone, 12)
core(.205, .345, 7, lambda x: .027, UA); core(.335, .405, 5, lambda x: .023); core(.395, .600, 9, lambda x: curve([(.395, .027), (.47, .030), (.60, .021)], x), LA)
ringed([p for k in range(4) for p in ((.166 + k * .0085, .0455), (.169 + k * .0085, .0490), (.1725 + k * .0085, .0490))] + [(.200, .040)], 'limb', UA)
ringed([(.198, .030), (.200, .043), (.213, .0445), (.217, .041), (.221, .041), (.223, .037), (.224, .028)], 'core', UA)
# ---- artificial muscle: spindles that swell in the middle and run into metal ends
def muscle(x0, x1, a, r, w, bone):
    ps = [at(lerp(x0, x1, t), a, r + .006 * math.sin(math.pi * t)) for t in [i / 10 for i in range(11)]]
    mech(tube('muscle', ps, lambda t: w * (.48 + .52 * math.sin(math.pi * clamp(t, .02, .98)) ** .7), 8, 'muscle', up=rad_(a)), bone)
    for p, q in ((ps[0], ps[1]), (ps[-1], ps[-2])): mech(tube('ferrule', [p - (q - p) * .3, p + (q - p) * .55], w * .66, 8, 'rod', up=rad_(a)), bone)
for a in (84, 112, 140, -84, -112, -140): muscle(.226, .336, a, .030, .0105, UA)
for a in (76, 102, 128, -78, -104, -130): muscle(.408, .545, a, .030, .0100, LA)
# ---- shoulder: a dome with a deep second plate under it
def cap(c, r, sq, part, bone, tilt, n=10, m=5, amax=100, point=0.0):
    P = []
    for i in range(m + 2):
        rim = i == m + 1; t_ = min(i, m) / m; row = []
        for j in range(n + 1):
            u = lerp(-1, 1, j / n); t = math.radians(sq) * u; k = .955 if rim else 1; ph = math.radians(amax * (1 - point * abs(u) ** 1.3)) * t_ + (math.radians(2.5) if rim else 0)
            row.append(V(c) + Matrix.Rotation(tilt, 3, 'Y') @ V((-math.cos(ph) * r[0] * k, math.sin(ph) * math.sin(t) * r[1] * k, math.sin(ph) * math.cos(t) * r[2] * k)))
        P.append(row)
    o = fix(grid('cap', P, part)); cc = V(c)
    if sum((f.normal.dot(f.center - cc) for f in o.data.polygons)) < 0: o.data.flip_normals()
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(o.data); bm.free()
    solid(o, .005, 'inner', part); return mech(o, bone)
cap((-.166, .008, 1.424), (.052, .060, .059), 122, 'core', SH, math.radians(72), 14, 4, amax=94)
cap((-.158, .008, 1.427), (.060, .066, .067), 120, 'plate', SH, math.radians(60), 16, 6, amax=88, point=.18)
cap((-.153, .008, 1.430), (.068, .072, .073), 112, 'white', SH, math.radians(56), 16, 6, amax=64, point=.30)
SHOULDER = [V((-.153, .008, 1.430)), math.radians(56)]
# ---- upper arm
armor([(.222, -64, 64, .0465), (.262, -76, 72, .0520), (.306, -58, 56, .0510), (.341, -20, 20, .0450)], 'plate', UA)
armor([(.232, -22, 34, .0535), (.258, -36, 40, .0590), (.292, -34, 30, .0585), (.326, -7, 5, .0510)], 'white', UA, na=7)
armor([(.232, 156, 204, .0410), (.260, 150, 210, .0440), (.300, 152, 208, .0430), (.326, 166, 194, .0390)], 'plate', UA, na=6)
ringed([(.330, .026), (.332, .035), (.341, .035), (.343, .026)], 'core', UA)
# ---- elbow: one axle from the outer to the inner side, a cap at the back, and a blade that lengthens the forearm past it
E_ = ax(abs(bone_(LA).x)); up_ = V((0, 0, 1))
turned(E_, up_, [(-.036, .001), (-.036, .017), (-.033, .020), (-.028, .020), (-.028, .026), (.028, .026), (.028, .0285), (.036, .0285), (.039, .0255), (.039, .0195), (.0365, .0185), (.0365, .001)], 'core', EL, 20)
turned(E_, up_, [(.0360, .0185), (.0385, .0175), (.0385, .0125), (.0360, .0115)], 'glow', EL, 20)
turned(E_, up_, [(.036, .0112), (.0415, .0105), (.0430, .0085), (.0430, .001)], 'rod', EL, 12)
turned(E_, -up_, [(.034, .013), (.0395, .012), (.0405, .010), (.0405, .001)], 'rod', EL, 12)
bl = [(-.106, -.036), (-.060, -.052), (-.012, -.060), (.044, -.088), (.018, -.047), (-.020, -.034), (-.070, -.026)] # x towards the shoulder, y to the front
blade(bl, E_ + V((0, 0, .004)), (1, 0, 0), (0, 1, 0), .017, 'accent', LA, .004)
# ---- forearm: heavy, widest under the elbow
armor([(.404, -40, 36, .0455), (.428, -74, 66, .0545), (.474, -80, 72, .0575), (.532, -66, 58, .0500), (.584, -44, 40, .0405)], 'plate', LA, na=10)
armor([(.396, -5, 7, .0545), (.424, -24, 28, .0620), (.466, -40, 36, .0655), (.500, -33, 29, .0622), (.512, -30, 24, .0606)], 'white', LA, na=8)
armor([(.521, -19, 17, .0560), (.540, -18, 16, .0545), (.560, -15, 13, .0510)], 'screen', LA, na=6, cham=.002) # where the plate has gone: a readout
armor([(.418, 152, 208, .0420), (.452, 142, 218, .0460), (.510, 146, 214, .0430), (.566, 160, 200, .0360)], 'plate', LA, na=7)
for s in (1, -1): # a light set in the seam at each side of the white plate, only on the forearm
    ps = [at(x, s * a + 1, r) for x, a, r in ((.438, 45, .0575), (.470, 50, .0588), (.505, 45, .0560))]; mech(tube('light', ps, .0030, 6, 'neon'), LA)
for a in (88,): # one piston in the open side
    mech(tube('piston', [at(.420, a, .047), at(.478, a, .049)], .0072, 10, 'core', up=rad_(a)), LA); mech(tube('rod', [at(.474, a, .049), at(.548, a, .041)], .0040, 8, 'rod', up=rad_(a)), LA); mech(tube('piston', [at(.538, a, .042), at(.558, a, .039)], .0060, 8, 'core', up=rad_(a)), LA)
cb = [at(x, a, r) for x, a, r in ((.226, -118, .046), (.28, -122, .056), (.335, -128, .058), (.385, -130, .056), (.43, -126, .054), (.475, -120, .044))]
mech(tube('cable', [bez(cb, i / 16) for i in range(17)], .0050, 7, 'cable'))
for x, a, r, b_ in ((.268, 60, .0495, UA), (.268, -64, .0495, UA), (.440, 60, .053, LA), (.520, 52, .0495, LA), (.520, -58, .0495, LA)): bolt(x, a, r, b_)
# ---- repairs: a scrap plate riveted over the upper arm's edge, a copper pipe, and wiring nobody put back
armor([(.268, 22, 74, .0590), (.290, 18, 78, .0600), (.318, 26, 70, .0560)], 'scrap', UA, na=6, cham=.0015)
for x, a, r in ((.274, 30, .0588), (.274, 66, .0588), (.311, 33, .0570), (.311, 63, .0570)): bolt(x, a, r, UA, .0034)
armor([(.436, -84, -46, .0590), (.462, -88, -42, .0605), (.486, -80, -50, .0580)], 'scrap', LA, na=6, cham=.0015)
for x, a, r in ((.442, -76, .0586), (.442, -54, .0586), (.480, -74, .0580), (.480, -56, .0580)): bolt(x, a, r, LA, .0034)
def wire(pts, r, part, bone=None):
    q = [at(x, a, h) for x, a, h in pts]
    w_ = [bez(q, i / 20) for i in range(21)]
    for _ in range(4): w_ = [w_[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(w_, w_[1:], w_[2:])] + [w_[-1]]
    mech(tube('wire', w_, r, 6, part), bone)
wire([(.205, 78, .044), (.26, 96, .066), (.31, 104, .070), (.37, 84, .062), (.42, 98, .062), (.452, 92, .047)], .0030, 'wirea')
wire([(.205, 90, .044), (.25, 116, .060), (.32, 90, .076), (.38, 108, .058), (.43, 84, .058), (.462, 100, .046)], .0026, 'wireb')
wire([(.207, 66, .045), (.27, 84, .062), (.33, 74, .060), (.38, 92, .064), (.425, 76, .054)], .0024, 'wirec')
wire([(.206, -70, .044), (.27, -92, .062), (.33, -84, .068), (.39, -100, .060), (.44, -92, .048)], .0028, 'wirea')
wire([(.206, -84, .044), (.26, -112, .058), (.32, -96, .064), (.36, -118, .056), (.41, -100, .046)], .0024, 'wireb')
wire([(.520, 74, .048), (.556, 96, .056), (.590, 82, .050), (.622, 70, .026)], .0024, 'wirea')
wire([(.516, 84, .046), (.560, 108, .052), (.596, 92, .044), (.624, 84, .024)], .0022, 'wirec')
mech(tube('pipe', [at(x, a, r) for x, a, r in ((.405, -60, .052), (.418, -90, .058), (.470, -100, .0575), (.540, -98, .050), (.568, -86, .043))], .0046, 8, 'copper'), LA)
# ---- wrist
ringed([(.574, .024), (.576, .0345), (.588, .0355), (.592, .0325), (.595, .0325), (.598, .0350), (.606, .0335), (.609, .024)], 'core', LA, 20, (1.06, .94))
ringed([(.5905, .0325), (.5905, .0345), (.5975, .0345), (.5975, .0325)], 'accent', LA, 20, (1.06, .94))
# ---- the hand: a palm in three pieces, and jointed fingers
FN = ('Index', 'Middle', 'Ring', 'Little'); K_ = {f: bone_(f'J_Bip_L_{f}1') for f in FN}; w0 = bone_(HA); kc = sum((K_[f] for f in FN), V((0, 0, 0))) / 4; kc.z -= .001; w1 = ax(.612)
def loft(secs, part, bone, n=12, e=2.6):
    """rounded sections (centre, along, half width, half height)"""
    P = []
    for c, d, hw, hh in secs:
        M = basis(c, d, (0, 0, 1)); row = []
        for k in range(n):
            a = 2 * math.pi * (k + .5) / n; ca, sa = math.cos(a), math.sin(a); q = (abs(ca) ** e + abs(sa) ** e) ** (-1 / e); row.append(M @ V((0, ca * q * hw, sa * q * hh)))
        P.append(row)
    P = [[sum(P[0], V((0, 0, 0))) / n] * n] + P + [[sum(P[-1], V((0, 0, 0))) / n] * n]; o = fix(grid('loft', P, part, close=True))
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); return mech(fix(o), bone)
D_ = (kc - w1).normalized(); L_ = (kc - w1).length; pc = lambda t: w1.lerp(kc, t)
loft([(pc(-.10), D_, .017, .015), (pc(.06), D_, .020, .016)], 'rod', HA)
loft([(pc(.03), D_, .022, .0135), (pc(.25), D_, .029, .0150), (pc(.62), D_, .0355, .0140), (pc(.88), D_, .0365, .0115), (pc(.94), D_, .034, .009)], 'core', HA)
zt = V((0, 0, 1)); yt = zt.cross(D_).normalized()
def back_(pts, h, part, th=.006): # a shaped plate on the back of the hand; pts in (along 0..1, across in metres)
    n_ = len(pts); g = V((sum(p[0] for p in pts) / n_, sum(p[1] for p in pts) / n_, 0)); P = []
    for k, dz in ((1, 0), (1, th * .55), (.88, th), (0, th + .0012)): P.append([pc(lerp(g.x, u, k)) + yt * lerp(g.y, v, k) + zt * (h - 14 * lerp(g.y, v, k) ** 2 * .4 + dz) for u, v in pts])
    return mech(fix(grid('back', P, part, close=True)), HA)
back_([(.10, .013), (.34, .026), (.80, .035), (.92, .024), (.92, -.024), (.80, -.035), (.34, -.027), (.10, -.013)], .0105, 'plate', .006)
back_([(.02, .006), (.30, .018), (.64, .022), (.80, .008), (.80, -.008), (.64, -.022), (.30, -.018), (.02, -.006)], .0155, 'white', .0055)
turned(pc(.47) + zt * .0205, zt, [(-.003, .0085), (.0015, .0082), (.0026, .0065), (.0026, .001)], 'core', HA, 14); turned(pc(.47) + zt * .0215, zt, [(-.001, .0055), (.0024, .0052), (.0032, .0036), (.0032, .0004)], 'neon', HA, 12)
def digit(names, w, h, thumb=False):
    b = [bone_(n) for n in names]
    for k in range(3):
        p, q = b[k], b[k + 1]; d = (q - p).normalized(); l = (q - p).length; bn = names[k]; s = 1 - .09 * k; W_, H_ = w * s, h * s; side = zt.cross(d).normalized()
        if thumb and k == 0: loft([(p.lerp(q, -.05), d, W_ * 1.25, H_ * 1.2), (p.lerp(q, .5), d, W_ * 1.35, H_ * 1.3), (p.lerp(q, .86), d, W_, H_)], 'core', bn, 10)
        turned(p - side * W_ * 1.02, side, [(0, .0008), (0, H_ * .74), (.0010, H_ * .86), (W_ * 2.04 - .0010, H_ * .86), (W_ * 2.04, H_ * .74), (W_ * 2.04, .0008)], 'rod', bn, 10) # the joint's pin
        if not (thumb and k == 0):
            tip = k == 2; loft([(p.lerp(q, .16), d, W_ * .80, H_ * .80), (p.lerp(q, .30), d, W_, H_), (p.lerp(q, .72), d, W_ * .97, H_ * .95), (p.lerp(q, .88 if not tip else .95), d, W_ * (.82 if not tip else .74), H_ * (.78 if not tip else .66))] + ([(p.lerp(q, 1.06), d, W_ * .42, H_ * .34)] if tip else []), 'core', bn, 8, 3)
        c = p.lerp(q, .52) + zt * H_ * .80; ln = l * (.66 if k < 2 else .74); M = basis(c, d, zt); P = [] # its back plate, narrower towards the tip
        for g, dz in ((1, 0), (1, .0024), (.74, .0042), (0, .0046)): P.append([M @ V((x_ * ln / 2 * g, y_ * W_ * g, dz)) for x_, y_ in ((-1, .55), (-.72, .98), (.62, .90), (1, .45), (1, -.45), (.62, -.90), (-.72, -.98), (-1, -.55))])
        mech(fix(grid('tile', P, 'white' if k == 0 and not thumb or thumb and k == 1 else 'plate', close=True)), bn)
for f in FN: digit([f'J_Bip_L_{f}{k}' for k in (1, 2, 3)] + [f'J_Bip_L_{f}3_end'], .0076 if f != 'Little' else .0068, .0080 if f != 'Little' else .0072)
digit(['J_Bip_L_Thumb1', 'J_Bip_L_Thumb2', 'J_Bip_L_Thumb3', 'J_Bip_L_Thumb3_end'], .0088, .0088, True)
