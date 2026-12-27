# (part of toma.py) belts, bag, keys, mask
legs_t, coat_t, top_t = bvh(tr), bvh(coat), bvh(top)
allt = bvh(tr, top); sk_coat = None
def strap(mat, trees, c, n, w, a0=0, a1=360, seg=24, buckles=(), W_=None, part='belt', bh=None, bw=.028, **k):
    o, mid = band('strap', trees, c, n, w, a0, a1, seg, part=part, **k)
    W_ = W_ or W; bind(o, W_); add(mat, o)
    for i in buckles:
        p, t, d = pick(mid, i)
        for b in buckle(p, t, d, bh or w * 1.45, bw): rigid(b, W_(p)); add(mat, b)
        q, t, d = pick(mid, i + 2); keep_ = box('loop', basis(q + d * .001, t, d), (.008, w * 1.14, .005), part=part); rigid(keep_, W_(q)); add(mat, keep_)
    return mid
# chest strap: in front over the top, behind over the coat
CN = V((.62, 0, .78)) # his left shoulder is up, his right ribs are down
strap('gear', [top_t, coat_t], (0, 0, 1.320), CN, .030, -100, 78, 20, buckles=[13], ref=V((0, 1, 0)), ease=4)
backmid = strap('gear', coat_t, (0, 0, 1.305), CN, .032, 75, 285, 24, ref=V((0, 1, 0)), W_=lambda p: coatw(p) if p.z < 1.2 else W(p))
# ---- glove, right hand
glove = shell('glove', body, lambda c, w: c.x > .585 and c.x < .728 and not (c.y > .098), lambda p: .0035, 1, .002, None)
bisect(glove, (.724, 0, 1.43), (1, 0, 0)); bisect(glove, (.67, .095, 1.41), (.5, .8, 0), lambda c: c.y > .075)
bind(glove, W); add('wear', glove)

exec(open(os.path.join(os.path.dirname(__file__), 'toma_arm.py'), encoding='utf8').read())
# ---- the sling bag on the upper back
i = min(range(len(backmid)), key=lambda k: abs(backmid[k][0].x - .035)); p, t, d = pick(backmid, i)
if t.x < 0: t = -t
MB = basis(p + d * .001, t, d) # x to his right and down, y up, z out
bag = pouch('bag', (.214, .092, .054), MB, 'bag', 18, 10, bend=.34); wb = mix(W(p), {'J_Bip_C_UpperChest': 1}, .6)
rigid(bag, wb); add('gear', bag)
P3 = lambda x, y, z: MB @ V((x, y, z - x * x / .68))
zp = tube('zip', [P3(lerp(-.082, .082, k / 10), .030, .0545 - .010 * (lerp(-1, 1, k / 10)) ** 2) for k in range(11)], .0028, 5, 'steel'); rigid(zp, wb); add('gear', zp)
F = V((0, -1, 0)); KEYS = []
def hang(x, y, n, fn):
    q = P3(x, y, .050); q.y -= .006; o = [ring('ring', basis(q + V((0, 0, -.006)), (1, 0, 0), F), .008, .0016, 12, 4)]
    c, e = chain(q + V((0, 0, -.013)), n); o += c; o += fn(e); KEYS.append(o); return o
def ringkeys(e):
    o = [ring('ring', basis(e + V((0, 0, -.012)), (1, 0, 0), F), .013, .0018, 16, 4)]
    for a, L in ((-.30, .050), (.02, .058), (.32, .048)): o += key(e + V((-.020 * a, -.003 - .003 * (a > 0), -.022)), L, F, a)
    return o
def bits(e):
    o = charm(e + V((0, 0, .002)), .036, F); M = basis(e + V((.016, -.002, -.018)), (0, 0, -1), F)
    return o + [tube('bolt', [M @ V((x, 0, 0)) for x in (-.012, .016)], .0034, 6, 'brass'), box('nut', M @ Matrix.Translation((-.014, 0, 0)), (.006, .011, .010), .001, 'brass')]
keysA = hang(.099, -.030, 2, ringkeys)

MARKS['bag'] = [(P3(x, .004, .0545 - .010 * (x / .09) ** 2), (MB.to_3x3() @ V((1, 0, 0))), (MB.to_3x3() @ V((0, 1, 0)))) for x in [lerp(-.075, .075, k / 6) for k in range(7)]]
for k, o in enumerate((keysA,)):
    top_ = max((v.co for x in o for v in x.data.vertices), key=lambda c: c.z).copy(); CHAINS.append((f'J_Sec_Keys{k + 1}', 'J_Bip_C_UpperChest', [top_, top_ - V((0, 0, .055)), top_ - V((0, 0, .11))]))
    for x in o: bind(x, lambda p, k=k, t=top_: mix({f'J_Sec_Keys{k + 1}_1': 1}, {f'J_Sec_Keys{k + 1}_2': 1}, smooth(.035, .075, t.z - p.z))); add('gear', x)
# the hood's cords
for s in (1, -1) if HOOD else ():
    p0 = V((s * .058, .118, 1.452)); P_ = [p0]
    for z_ in (1.425, 1.39, 1.35, 1.31): q, n_, i_, d_ = bvh(coat, top).find_nearest(V((s * (.058 + (1.452 - z_) * .06), .15, z_))); P_.append(V((s * (.058 + (1.452 - z_) * .06), max(q.y, .09) + .009, z_)))
    if s < 0: P_ = [V((p.x, p.y, p.z - .035 * k / 4)) for k, p in enumerate(P_)]
    P_ = [V(p) for p in P_]; cd = [tube('cord', [bez(P_, i / 10) for i in range(11)], .0036, 6, 'cord'), tube('cordtip', [P_[-1] + V((0, 0, .003)), P_[-1] - V((0, 0, .026))], .0052, 8, 'cable2')]
    n__ = f"J_Sec_Strap{'R' if s > 0 else 'L'}"; CHAINS.append((n__, 'J_Bip_C_UpperChest', [P_[1], P_[3], P_[-1] - V((0, 0, .026))]))
    for o in cd: bind(o, lambda p, n__=n__, P_=P_: mix(mix({'J_Bip_C_UpperChest': 1}, {n__ + '_1': 1}, smooth(P_[1].z + .01, P_[2].z, p.z)), {n__ + '_2': 1}, smooth(P_[2].z, P_[4].z, p.z))); add('gear', o)
# a cargo pocket on each thigh, and one loose orange strap under the left one
for sg in (1, -1):
    d_ = V((sg, .12, 0)).normalized(); h_ = bvh(tr, sel=lambda c: c.x * sg > .004).ray_cast(V((sg * .08, 0, .735)) + d_ * .3, -d_, .4); nn_ = V((h_[1].x, h_[1].y, h_[1].z * .6)).normalized(); pm = basis(h_[0] - nn_ * .007, V((0, 0, 1)).cross(nn_), nn_)
    for o in (pouch('pocket', (.112, .128, .024), pm, 'pocket', 16, 8, bend=.085, k=.30), pouch('flap', (.120, .046, .027), pm @ Matrix.Translation((0, .044, .004)), 'pocket', 16, 6, bend=.085, k=.28), box('snap', pm @ Matrix.Translation((0, .032, .031)), (.016, .011, .005), .0015, 'cable2')): rigid(o, W(h_[0])); add('gear', o)
strap('gear', bvh(tr, sel=lambda c: c.x < 0), (-.083, 0, .640), (0, 0, 1), .017, seg=24, buckles=[3], R=.18, ref=V((-.5, 1, 0)))

# ---- the wolf: a key chain at his right hip; or, in the other outfit, a mask on his face
h_ = bvh(tr, top, coat).ray_cast(V((.118, .5, 1.004)), V((0, -1, 0))); p0 = h_[0] + V((.004, .010, -.004)); FF = V((.45, .9, 0)).normalized(); SD = V((0, 0, 1)).cross(FF)
o = [ring('ring', basis(p0 + V((0, 0, -.008)), SD, FF), .011, .0020, 14, 4)]; c, e = chain(p0 + V((0, 0, -.018)), 5, .012, .0072, .0018, FF); o += c + [ring('ring', basis(e + V((0, 0, -.012)), SD, FF), .013, .0019, 16, 4)]
MC = basis(e + V((0, 0, -.052)) + SD * .013 + FF * .004, SD, FF); MC = MC if (MC.to_3x3() @ V((0, 1, 0))).z > 0 else MC @ Matrix.Rotation(math.pi, 4, 'Z'); o += sleek_mask(MC, .30, 'wolf', 12, 14); # the wolf, small
o += key(e + V((0, 0, -.022)) - SD * .010, .054, FF, .16) + key(e + V((0, 0, -.022)) - SD * .018 - FF * .003, .046, FF, .42, 'steel')
CHAINS.append(('J_Sec_Keys3', 'J_Bip_C_Hips', [p0, p0 - V((0, 0, .06)), p0 - V((0, 0, .13))]))
for x in o: bind(x, lambda p: mix({'J_Sec_Keys3_1': 1}, {'J_Sec_Keys3_2': 1}, smooth(.045, .085, p0.z - p.z))); add('gear', x)
if MASKED:
    MM = basis(V((0, .086, 1.630)), (-1, 0, 0), (0, 1, .02)); MS = 1.12
    if (MM.to_3x3() @ V((0, 1, 0))).z < 0: MM = MM @ Matrix.Rotation(math.pi, 4, 'Z')
    for o in sleek_mask(MM, MS, 'wolf'): rigid(o, 'J_Bip_C_Head'); add('mask', o)
