"""Sena, the Shrine Fox. blender -b --factory-startup -P blender/leads/sena.py [-- mask]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *; from gear import *; from paint import *
MARKS = {}; MASKED = 'mask' in sys.argv; BASE = 'sena'; NAME = 'sena_masked' if MASKED else 'sena'; RND = random.Random(11); CHAINS = []
import studio; from studio import STUDIO, islands
arm, face, body = studio.load_studio(OUT + '/studio/sena_studio.vrm', .030, [(0, 0)], [(0, 0)])
skin = Skin(body); B0 = bvh(body); HC = V((0, -.020, 1.500))
def WARP(p):
    """longer legs, a slightly smaller head, a boot with weight"""
    x, y, z = p
    if x < 0 and z < .42: k = 1 + .10 * (1 - smooth(.34, .42, z)); x = -.081 + (x + .081) * k; y = -.03 + (y + .03) * k
    x += math.copysign(.006 * smooth(.05, .12, abs(x)) * smooth(1.16, 1.28, z), x)
    if z > 1.33 and abs(p.x) < .24: k = 1 - .055 * smooth(1.33, 1.42, z); x, y, z = x * k, y * k, 1.35 + (z - 1.35) * k
    return V((x, y, z + .100 * clamp((p.z - .16) / .72)))
R = {}
def add(mat, *o):
    for x in o: R.setdefault(mat, []).extend(x if isinstance(x, (list, tuple)) else [x])
W = lambda p: skin.at(p)
isarm = lambda w: sum(x for b, x in w.items() if any(k in b for k in ('UpperArm', 'LowerArm', '_Hand', 'Index', 'Middle', 'Ring', 'Little', 'Thumb')))

# ---- top: plum, high neck, no sleeves to speak of (they are inside the jacket)
top = shell('top', body, lambda c, w: .98 < c.z < 1.385 and abs(c.x) < .16, lambda p: lerp(.006, .0035, smooth(1.32, 1.37, p.z)), 5, .0032, B0); bind(top, W)
# ---- plaid shorts, a little wide at the hem
shorts = shell('shorts', body, lambda c, w: .775 < c.z < 1.05 and isarm(w) < .1, lambda p: curve([(.78, .024), (.86, .015), (.95, .012), (1.05, .010)], p.z), 7, .009, B0)
for v in shorts.data.vertices:
    if v.co.z < .855: v.co.x = math.copysign(max(abs(v.co.x), .0035), v.co.x)
bisect(shorts, (0, 0, .790), (0, 0, -1)); bisect(shorts, (0, 0, 1.040), (0, 0, 1)); bind(shorts, W); studio.part_legs(shorts, .84); studio.one_leg(shorts); solid(shorts, .004, 'dark', 'shorts')
# ---- her left leg: a black legging, a tall boot with a pink cuff
leg_ = shell('legging', body, lambda c, w: .28 < c.z < .875 and c.x < 0 and isarm(w) < .1, lambda p: .0028, 2, .002, B0); bind(leg_, W); studio.one_leg(leg_, .87)
ROWS = [(.375, .0815, -.045, .056, .056, .049), (.36, .0815, -.045, .055, .055, .048), (.31, .0815, -.044, .052, .052, .045), (.25, .080, -.041, .048, .049, .041), (.20, .0795, -.037, .046, .046, .038),
        (.165, .079, -.032, .054, .046, .038), (.135, .079, -.028, .078, .049, .040), (.11, .079, -.026, .112, .053, .043), (.085, .079, -.026, .146, .057, .046), (.06, .079, -.026, .165, .059, .049), (.038, .079, -.026, .173, .060, .050)]
boots = boot(-1, ROWS)
def wboot(p, S='L'):
    k = smooth(.10, .21, p.z); return mix(mix({f'J_Bip_{S}_Foot': 1}, {f'J_Bip_{S}_LowerLeg': 1}, k), {f'J_Bip_{S}_ToeBase': 1}, smooth(.055, .105, p.y) * (1 - k))
for o in boots: bind(o, wboot)
P = [] # the cuff: folded over the boot's edge, higher on the outside
for r_, z_ in ((.000, .368), (.0035, .400), (.0070, .418), (.0115, .416), (.0125, .400), (.0110, .376), (.0085, .362)):
    P.append([V((x * 1 + math.copysign(0, x), y, z_ + .006 * math.sin(3 * a) - .010 * math.cos(a) * (z_ > .37))) for a, (x, y) in zip([2 * math.pi * i / 20 for i in range(20)], outline(.0815, -.045, .047 + r_, .047 + r_, .042 + r_, s=-1))])
cuff = fix(grid('cuff', P, 'cuff', close=True)); bind(cuff, lambda p: {'J_Bip_L_LowerLeg': 1})

# ---- the jacket: open, wide sleeves, two long points in front, short behind
def off_coat(p):
    x = abs(p.x); return curve([(.10, curve([(1.06, .020), (1.2, .022), (1.32, .016)], p.z)), (.16, .015), (.26, .018), (.36, .030), (.46, .046), (.55, .062)], x)
coat = shell('coat', body, lambda c, w: 1.065 < c.z < 1.375 and abs(c.x) < .560 and not (abs(c.x) < .2 and c.z < 1.05), off_coat, 9, .011, bvh(top, body))
for s in (1, -1): bisect(coat, (s * .528, 0, 1.30), (s, 0, -.10), lambda c, s=s: c.x * s > .4) # the sleeve is longer below
bisect(coat, (0, 0, 1.10), (0, 0, -1), lambda c: abs(c.x) < .2); bisect(coat, (0, -.03, 1.352), (0, .30, 1), lambda c: abs(c.x) < .09)
for s in (1, -1): bisect(coat, (s * .052, 0, 1.35), (-s, 0, -.03), lambda c, s=s: c.y > .02 and -.002 < c.x * s < .1)
bm = bmesh.new(); bm.from_mesh(coat.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.003); seen = set(); isl = []
for v in bm.verts:
    if v in seen: continue
    st, g = [v], []; seen.add(v)
    while st:
        x = st.pop(); g.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    isl.append(g)
isl.sort(key=len); print('COAT islands', [len(g) for g in isl]); bmesh.ops.delete(bm, geom=[v for g in isl[:-1] for v in g], context='VERTS')
for v in bm.verts: # a round, falling sleeve instead of the arm's own shape
    x = abs(v.co.x); t = smooth(.24, .50, x)
    if t:
        c = V((v.co.x, -.025, 1.301)); d = v.co - c; d.x = 0; r = d.length; u = d.normalized(); q = curve([(.24, .046), (.36, .056), (.46, .071), (.55, .086)], x) * (1 + .10 * max(0, -u.z)) + .004 * math.sin(4 * math.atan2(u.y, u.z) + 1) * smooth(.36, .5, x); v.co = c + u * lerp(r, q, t)
low = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - 1.10) < .004 and abs(v.co.x) < .2 for v in e.verts)]
ring_ = {v for e in low for v in e.verts}; th0 = lambda p: math.atan2(-p.x, p.y) % (2 * math.pi) # 0 front, her left first
base = {v: v.co.copy() for v in ring_}; Z0, N = 1.10, 10; cloth = bvh(shorts, leg_, top, body); CY = .035
def skirt(p0, t):
    a0 = th0(p0 - V((0, CY, 0))); fa = lerp(0, math.radians(38), t ** 1.2); a = lerp(fa, 2 * math.pi - fa, a0 / (2 * math.pi)); back = (1 - math.cos(a)) / 2; q0 = abs(a0 - math.pi) / math.pi # 1 at the front edge, 0 at the back
    zl = curve([(0, .872), (.35, .835), (.62, .775), (.85, .670), (1, .600)], q0); z = lerp(Z0, zl, t); cy = lerp(CY, .0, smooth(0, .5, t)); d = V((-math.sin(a), math.cos(a), 0)); r0 = V((p0.x, p0.y - CY, 0)).length
    f = clamp((Z0 - z) / .46); e = 1 / math.sqrt((math.sin(a) / lerp(.10, .240, f ** .62)) ** 2 + (math.cos(a) / lerp(.10, lerp(.20, .27, back), f ** .62)) ** 2)
    r = lerp(r0, e, smooth(0, .35, t)) + .009 * t * math.sin(a * 7 + .6) * smooth(.15, .5, back)
    p = V((0, cy, z)) + d * r; q, n, i, dist = cloth.find_nearest(p)
    if q and (p - q).dot(n) < .013: p += d * (.013 - (p - q).dot(n))
    return p
prev = {v: v for v in ring_}
for k in range(1, N + 1):
    new = {v: bm.verts.new(skirt(base[v], k / N)) for v in ring_}
    for e in low: a, b = e.verts; f = bm.faces.new((prev[a], prev[b], new[b], new[a])); f.smooth = True
    prev = new
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); relax(bm, 4, .5, lambda v: not v.is_boundary and 1.0 < v.co.z < 1.16 and abs(v.co.x) < .2); bm.to_mesh(coat.data); bm.free(); set_part(coat, 'coat')
if sum(f.normal.dot(f.center - V((0, .03, f.center.z))) for f in coat.data.polygons if f.center.z < 1.05) < 0: coat.data.flip_normals()
CA = [44, 90, 136, 180, 224, 270, 316]; CZ = [1.04, .90, .76, .62]; sk = bvh(coat)
for k, a in enumerate(CA):
    d = V((-math.sin(math.radians(a)), math.cos(math.radians(a)), 0)); pts = []
    for z in CZ: c = V((0, .01, z)); h = sk.ray_cast(c + d * .5, -d, .5); pts.append(c + d * ((.5 - h[3]) if h[0] and h[3] < .42 else (.22 if z < .8 else .17)))
    CHAINS.append((f'J_Sec_Coat{k + 1}', 'J_Bip_C_Hips', pts))
def coatw(p):
    if abs(p.x) > .19 and p.z > 1.14: return W(p)
    t = smooth(1.10, 1.00, p.z)
    if t <= 0: return W(p)
    a = math.degrees(th0(p - V((0, .01, 0)))); k = 0
    while k < len(CA) - 2 and a > CA[k + 1]: k += 1
    u = clamp((a - CA[k]) / (CA[k + 1] - CA[k])); r = {}; j = clamp((CZ[0] - p.z) / .14, 0, 2.0); j0 = min(int(j), 1); f = smooth(0, 1, j - j0)
    for kk, x in ((k, 1 - u), (k + 1, u)):
        for jj, y in ((j0, 1 - f), (j0 + 1, f)): b = f'J_Sec_Coat{kk + 1}_{jj + 1}'; r[b] = r.get(b, 0) + x * y
    return mix({'J_Bip_C_Hips': .6, 'J_Bip_C_Spine': .4} if p.z < 1.06 else W(p), r, t)
MARKS['coat'] = edge_marks(coat, lambda p: abs(p.x) > .4, .034, .040); solid(coat, .004, 'lining', 'trim'); bind(coat, coatw)

# ---- the hood, up: arches from the front edge to the nape
SIL = [V((0, y, z)) for y, z in ((.112, 1.612), (.060, 1.672), (-.030, 1.696), (-.115, 1.668), (-.172, 1.590), (-.190, 1.500), (-.180, 1.420), (-.150, 1.368))]
def hood_at(v, t, L=0.0):
    S = bez(SIL, v); A = V((0, lerp(.060, -.085, v ** .8), lerp(1.322, 1.352, v))); c = math.cos(math.pi * t); u = abs(c); p, q = lerp(1.55, 2.3, smooth(0, .35, v)), lerp(.66, .52, smooth(0, .35, v))
    h = max(0, 1 - u ** p) ** q; w = curve([(0, .134), (.35, .152), (.7, .146), (1, .118)], v); b = curve([(0, .062), (.3, .088), (1, .092)], v)
    x = w * math.copysign(u ** .9, c) * lerp(b / w, 1, smooth(0, .42, h)); m = A + (S - A) * h
    m.y += .030 * smooth(.25, .0, v) * math.sin(math.pi * min(h, 1)) * .0 - .012 * (1 - v) * math.sin(math.pi * h); return V((x, m.y, m.z))
NV, NT = 16, 34; hood = grid('hood', [[hood_at(i / NV, j / NT) for j in range(NT + 1)] for i in range(NV + 1)], 'hood')
if sum(f.normal.dot(f.center - HC) for f in hood.data.polygons) < 0: hood.data.flip_normals()
HT = bvh(hood); HI = HT; solid(hood, .006, 'hoodin', 'trim')
hoodw = lambda p: mix(mix({'J_Bip_C_UpperChest': 1}, {'J_Bip_C_Neck': 1}, smooth(1.315, 1.35, p.z)), {'J_Bip_C_Head': 1}, smooth(1.335, 1.41, p.z)); bind(hood, hoodw)
P = [] # the cloth that gathers on the shoulders: a soft roll, open in front
CT = bvh(coat, top)
for i in range(29):
    a = math.radians(lerp(34, 326, i / 28)); b = (1 - math.cos(a)) / 2; d = V((-math.sin(a), math.cos(a), 0)); sd = abs(math.sin(a)); r = lerp(.074, .112, b) + .030 * sd; z = lerp(1.335, 1.372, b) - .008 * sd; k = lerp(.65, 1, smooth(0, .3, b)); c = V((0, -.022, 0)); row = []
    for m in range(10): g = 2 * math.pi * m / 10; q = c + d * (r + .034 * k * math.cos(g)) + V((0, 0, z + .025 * k * math.sin(g))); row.append(q)
    P.append(row)
roll = fix(grid('roll', P, 'hood', close=True)); bm = bmesh.new(); bm.from_mesh(roll.data)
for v in bm.verts:
    q, n, i, dist = CT.find_nearest(v.co)
    if q and (v.co - q).dot(n) < .004: v.co += n * (.004 - (v.co - q).dot(n))
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); relax(bm, 1, .35, lambda v: True); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(roll.data); bm.free(); bind(roll, lambda p: mix({'J_Bip_C_UpperChest': 1}, {'J_Bip_C_Neck': 1}, .5 * smooth(1.34, 1.40, p.z)))
ears = []
for s, S in ((1, 'R'), (-1, 'L')): # the hood's fox ears
    h = HT.ray_cast(V((s * .092, -.010, 1.9)), V((0, 0, -1))); B = h[0] - V((0, 0, .016)); up_ = V((s * .30, -.02, 1)).normalized(); sd = V((1, 0, -.30 * s)).normalized(); fw = sd.cross(up_); fw = fw if fw.y > 0 else -fw; tw = Matrix.Rotation(-s * math.radians(16), 3, up_); sd, fw = tw @ sd, tw @ fw; H_, wd = .150, .049; P = []
    for i in range(9):
        t = i / 8; k = max(.015, (1 - t ** 1.55) ** .9) * (1 + .10 * math.sin(math.pi * t)); c = B + up_ * H_ * t + sd * (s * .016 * t * t) - fw * (.016 * t * t)
        sec = [(math.cos(g), -.52 * math.sin(g)) for g in [math.pi * n / 7 for n in range(8)]] + [(-.90, .07), (-.74, .00), (-.38, -.20), (0, -.29), (.38, -.20), (.74, .00), (.90, .07)]
        P.append([c + sd * (x * wd * k) + fw * (y * wd * k) for x, y in sec])
    e = fix(grid('ear', P, 'hood', close=True)); nn = len(P[0]); qd = KDTree(8 * nn)
    for i in range(8):
        for j in range(nn): qd.insert((P[i][j] + P[i][(j + 1) % nn] + P[i + 1][j] + P[i + 1][(j + 1) % nn]) / 4, j)
    qd.balance(); set_part(e, 'earin', lambda f: 9 <= qd.find(f.center)[1] <= 13); n_ = f'J_Sec_Ear{S}'; CHAINS.append((n_, 'J_Bip_C_Head', [B + up_ * .03, B + up_ * .09, B + up_ * H_])); tufts = []
    for x, L, o_, f_ in ((.040, .030, .25, -.004), (.036, .024, .1, .008)): # fur at the outer foot of the ear
        p0 = B + sd * (s * x) + up_ * .020 + fw * f_; tufts.append(lock([p0, p0 + (sd * s * o_ + up_ * .1) * L * .5 , p0 + (sd * s * (o_ + .3) - up_ * .45) * L], .026, .35, 4, c=B - up_ * .1))
    for x, L in ((-.016, .070), (.004, .088), (.020, .062)): # and inside it
        p0 = B + sd * x + up_ * .010 + fw * .006; tufts.append(lock([p0, p0 + up_ * L * .5 + fw * .006, p0 + up_ * L + sd * x * .3 + fw * .001], .019, .3, 4, c=B - fw * .1))
    from gear import hair as hair_
    ft = hair_('tuft', tufts[:2], 'hood'); fi = hair_('tuft', tufts[2:], 'earin')
    for o in (e, ft, fi):
        while o.data.attributes.get('hv'): o.data.attributes.remove(o.data.attributes['hv'])
        bind(o, lambda p, B=B, up_=up_, n_=n_: (lambda h: mix(mix({'J_Bip_C_Head': 1}, {n_ + '_1': 1}, smooth(.022, .055, h)), {n_ + '_2': 1}, smooth(.07, .11, h)))((p - B).dot(up_))); ears.append(o)
here = os.path.dirname(__file__)
for f_ in ('sena_gear.py', 'sena_hair.py', 'finish.py'): exec(compile(open(os.path.join(here, f_), encoding='utf8').read(), f_, 'exec'))
