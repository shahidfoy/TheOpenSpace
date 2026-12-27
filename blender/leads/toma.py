"""Toma, the Stray Wolf. blender -b --factory-startup -P blender/leads/toma.py [-- mask]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *; from gear import *; from paint import *
MARKS = {}; PR = dict(legs=.050, shoulder=.034, head=.070, eyes=.0, jaw=.09, boots=.10, arm=.12, size=.985)
MASKED = 'mask' in sys.argv; BASE = 'toma'; NAME = 'toma_masked' if MASKED else 'toma'; RND = random.Random(7); CHAINS = []; KEYW = []
import studio; from studio import STUDIO, islands, tint
arm, face, body = studio.load_studio(OUT + '/studio/toma_studio_full.vrm', .042, [(0, .035), (.15, .036), (.607, .023), (.99, 0)], [(0, 0), (.15, .004), (.6, .008), (1.04, .006), (1.22, -.012), (1.40, .026), (1.44, .033), (1.49, .030), (1.58, .033)])
skin = Skin(body); B0 = bvh(body)
R = {} # every finished piece, by the material it goes to
def add(mat, *o):
    for x in o: R.setdefault(mat, []).extend(x if isinstance(x, (list, tuple)) else [x])
W = lambda p: skin.at(p)
isarm = lambda w: sum(x for b, x in w.items() if any(k in b for k in ('UpperArm', 'LowerArm', '_Hand', 'Index', 'Middle', 'Ring', 'Little', 'Thumb')))
isleg = lambda w: sum(x for b, x in w.items() if any(k in b for k in ('UpperLeg', 'LowerLeg', 'Foot', 'Toe')))

# ---- cargo trousers: wide in the leg, gathered into a knitted cuff over the shoes
def off_tr(p): return min(tr_wide(p), lerp(max(abs(p.x) - .005, .002), 1, smooth(.84, .92, p.z))) # (the inside of a leg never crosses to the other)
def tr_wide(p): return curve([(.175, .019), (.215, .020), (.245, .042), (.30, .056), (.40, .050), (.52, .046), (.62, .046), (.75, .038), (.90, .024), (1.0, .014), (1.08, .010)], p.z) + .005 * math.sin(p.z * 62 + p.x * 26 + p.y * 14) * smooth(.52, .30, p.z) * smooth(.22, .26, p.z)
tr = shell('trousers', body, lambda c, w: .165 < c.z < 1.10 and isarm(w) < .1, off_tr, 4, .008, B0)
for v in tr.data.vertices:
    if v.co.z < .93: v.co.x = math.copysign(max(abs(v.co.x), .003), v.co.x)
bisect(tr, (0, 0, .182), (0, 0, -1)); bind(tr, W); studio.part_legs(tr); studio.one_leg(tr)

# ---- a plain tee, worn loose over the trousers and a little longer than the jacket
def cloth_w(p): # what hangs at the hips follows the legs only a little
    w = W(p); q = {}
    for b_, v in w.items():
        if 'UpperLeg' in b_: q['J_Bip_C_Hips'] = q.get('J_Bip_C_Hips', 0) + v * .55; q[b_] = q.get(b_, 0) + v * .45
        else: q[b_] = q.get(b_, 0) + v
    return norm(q)
top = shell('top', body, lambda c, w: c.z > .93 and isarm(w) < .5 and abs(c.x) < (.17 if c.z > 1.15 else .30) and (c.z < 1.50) and not (abs(c.x) < .06 and c.z > 1.485), lambda p: curve([(.95, .026), (1.02, .024), (1.10, .020), (1.17, .009), (1.21, .007)], p.z), 6, .005, bvh(body, tr))
tt_ = bvh(top, tr); ZH = (1.050, 1.034, 1.012, .990, .972, .962); RH = [] # its lower edge: one clean ring round the hips
for z_ in ZH:
    r_ = []
    for k in range(48):
        d = V((math.sin(2 * math.pi * k / 48), math.cos(2 * math.pi * k / 48), 0)); h = tt_.ray_cast(d * .5 + V((0, 0, z_)), -d, .5); r_.append((.5 - h[3]) if h[0] else 0)
    r_ = [max(r_[(k + j) % 48] for j in (-1, 0, 1)) for k in range(48)]
    for _ in range(3): r_ = [(r_[k - 1] + 2 * r_[k] + r_[(k + 1) % 48]) / 4 for k in range(48)]
    RH.append(r_)
for i in range(1, len(ZH)): RH[i] = [max(a, b - .004) for a, b in zip(RH[i], RH[i - 1])] # it hangs, it does not cling
hem = fix(grid('top', [[V((math.sin(2 * math.pi * k / 48) * (r + .0035), math.cos(2 * math.pi * k / 48) * (r + .0035), z_)) for k, r in enumerate(row)] for z_, row in zip(ZH, RH)], 'top', close=True))
if sum(f.normal.dot(V((f.center.x, f.center.y, 0))) for f in hem.data.polygons) < 0: hem.data.flip_normals()
bisect(top, (0, 0, 1.040), (0, 0, -1)); top = join('top', [top, hem]); bind(top, cloth_w)

# ---- boots
ROWS = [(.215, .053, -.028, .050, .048, .044), (.20, .053, -.027, .052, .048, .044),
        (.165, .051, -.024, .062, .049, .045), (.135, .050, -.022, .086, .052, .047), (.11, .050, -.022, .122, .056, .050), (.085, .050, -.022, .158, .059, .054), (.062, .050, -.022, .178, .061, .057), (.040, .050, -.022, .186, .062, .058)]
boots = []
for s in (1, -1): boots += boot(s, ROWS)
leg = lambda p: skin.at(V((p.x, p.y, max(p.z, .05))), 6)
def wboot(p, S=None):
    S = S or ('R' if p.x > 0 else 'L')
    if p.z > .19: return mix({f'J_Bip_{S}_Foot': 1}, {f'J_Bip_{S}_LowerLeg': 1}, smooth(.10, .21, p.z))
    return mix(mix({f'J_Bip_{S}_Foot': 1}, {f'J_Bip_{S}_LowerLeg': 1}, smooth(.10, .21, p.z)), {f'J_Bip_{S}_ToeBase': 1}, smooth(.075, .125, p.y) * (1 - smooth(.10, .21, p.z)))
for i, o in enumerate(boots): bind(o, lambda p, S='RL'[i // 4]: wboot(p, S))

# ---- a short jacket, open; its left sleeve is cut off for the arm
coat = shell('coat', body, lambda c, w: .965 < c.z < 1.54 and c.x > -.22 and c.x < .612 and not (abs(c.x) > .20 and c.z < 1.2), lambda p: (.024 + .012 * smooth(.2, .36, p.x) + .005 * math.sin(p.x * 74) * smooth(.36, .46, p.x) * smooth(.56, .53, p.x) - .021 * smooth(.535, .562, p.x)) if p.x > .17 else curve([(.985, .036), (1.005, .038), (1.075, .050), (1.2, .044), (1.36, .030), (1.47, .014)], p.z), 8, .012, bvh(top, body, tr))
bisect(coat, (-.138, 0, 1.45), (-1, 0, .16), lambda c: c.z > 1.30); bisect(coat, (.592, 0, 1.4), (1, 0, 0), lambda c: c.x > .4)
bisect(coat, (0, 0, .995), (0, .06, -1), lambda c: abs(c.x) < .25); bisect(coat, (0, 0, 1.507), (0, .12, 1), lambda c: abs(c.x) < .17)
for s in (1, -1): bisect(coat, (s * .056, 0, 1.45), (s * -1, 0, -.055), lambda c, s=s: c.y > .0 and c.x * s > -.002 and c.x * s < .2)
bm = bmesh.new(); bm.from_mesh(coat.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0006); seen = set(); isl = [] # loose bits left by the cuts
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
for k in range(60): # the cloth over the small of the back lies smooth: dents fill outwards, nothing sinks in
    vs = [v for v in bm.verts if v.co.y < .01 and 1.010 < v.co.z < 1.20 and abs(v.co.x) < .16 and not v.is_boundary]
    to = {v: sum((e.other_vert(v).co for e in v.link_edges), V((0, 0, 0))) / len(v.link_edges) for v in vs}
    for v, q in to.items():
        c = v.co; w = .5 * smooth(1.010, 1.030, c.z) * smooth(1.20, 1.16, c.z) * smooth(.01, -.02, c.y); r0, r1 = math.hypot(c.x, c.y), math.hypot(q.x, q.y); g = max(1, r0 / r1) # as far out as it was, or further
        v.co = c.lerp(V((q.x * g, q.y * g, q.z)), w)
under = bvh(top, tr) # and the lower edge keeps clear of the shirt, measured outwards from the middle
for k in range(3):
    for v in bm.verts:
        if v.co.z > 1.12 or abs(v.co.x) > .25: continue
        r0 = math.hypot(v.co.x, v.co.y); d = V((v.co.x, v.co.y, 0)) / r0; need = 0
        for dz in (-.012, 0, .012):
            for t in (-.12, 0, .12):
                e = Matrix.Rotation(t, 3, 'Z') @ d; h = under.ray_cast(e * .5 + V((0, 0, v.co.z + dz)), -e, .5)
                if h[0]: need = max(need, (.5 - h[3]) * math.cos(t))
        g = need + lerp(.014, .008, smooth(1.07, 1.12, v.co.z)) - r0
        if g > 0: v.co += d * g
    if k < 2: relax(bm, 1, .4, lambda v: v.co.z < 1.12 and abs(v.co.x) < .25 and not v.is_boundary)
bm.to_mesh(coat.data); bm.free(); set_part(coat, 'coat'); coatw = cloth_w
MARKS['coat'] = edge_marks(coat, lambda p: p.x < -.10 and p.z > 1.30, .014, .030); solid(coat, .005, 'lining', 'coat'); bind(coat, coatw)

# ---- a short knitted stand-up collar (HOOD=1 brings the old hood and its cords back)
HOOD = os.environ.get('HOOD') == '1'
CT = bvh(coat, top); hood = []
ph = [math.radians(lerp(26, 334, i / 30)) for i in range(31)]
for a in ph:
    d = V((-math.sin(a), math.cos(a), 0)); b = smooth(0, 1, (1 - math.cos(a)) / 2); sd = abs(math.sin(a)); c = V((0, -.012, 0))
    zr = lerp(1.500, 1.578, b); rr = .094 + .018 * sd + .008 * b
    pr = [(.066, 1.475), (.078, 1.500 + .02 * b), (rr - .012, zr - .008), (rr, zr), (rr + .014, zr - .010), (rr + .026 + .012 * b, lerp(1.475, 1.515, b)),
          (rr + .026 + .024 * b, lerp(1.455, 1.475, b)), (rr + .018 + .020 * b, lerp(1.445, 1.440, b)), (rr + .004 + .004 * b, lerp(1.432, 1.418 - .030 * smooth(.85, 1, b), b ** 1.5))]
    if not HOOD:
        f = smooth(-1, .2, -math.cos(a)); rb = .081 + .018 * sd; zr = lerp(1.512, 1.553, f); zb = lerp(1.462, 1.488, f) + .012 * sd; m_ = (zr + zb) / 2; e = smooth(0, .22, min(a - ph[0], ph[-1] - a)); zr = lerp(zb + .020, zr, .35 + .65 * e)
        pr = [(rb - .010, zb - .012), (rb - .009, zb + .006), (rb - .008, (zr + zb) / 2), (rb - .005, zr - .005), (rb, zr), (rb + .006, zr - .004), (rb + .006, (zr + zb) / 2), (rb + .007, zb + .006), (rb + .008, zb - .008)]
    hood.append([c + d * r + V((0, 0, z)) for r, z in pr])
P = [list(r) for r in zip(*hood)]
hood = grid('hood', P, 'hood'); bm = bmesh.new(); bm.from_mesh(hood.data)
for v in bm.verts: # rest on the shoulders and the back
    q, n, i, dist = CT.find_nearest(v.co)
    if not HOOD: continue
    if q and (v.co - q).dot(n) < .008: v.co += n * (.008 - (v.co - q).dot(n))
if not HOOD: # the collar's foot is sewn on: each column leans in or out to where the jacket is, inner and outer wall together
    nc = len(P[0]); bm.verts.ensure_lookup_table(); ax = V((0, -.012, 0)); RR = []
    for k in range(nc):
        u = P[4][k] - ax; w = V((u.x, u.y, 0)).length; u = V((u.x, u.y, 0)) / w; z0 = P[7][k].z
        for m in range(12):
            h = CT.ray_cast(ax + u * .4 + V((0, 0, z0 - .003 * m)), -u, .4)
            if h[0] and (h[0] - ax).dot(u) > .055: break
        RR.append((u, w, (h[0] - ax).dot(u) if h[0] else w, z0 - .003 * m))
    for k, (u, w, R_, z_) in enumerate(RR):
        near = [RR[int(clamp(k + d, 0, nc - 1))] for d in range(-4, 5)]; R_ = sum(n_[2] for n_ in near) / 9; z_ = sum(n_[3] for n_ in near) / 9; top_z = P[4][k].z; R_ = min(R_, w + .022)
        for row, r_, zz in ((0, R_ - .012, z_ - .012), (1, R_ - .009, z_ + .004), (2, lerp(R_, w, .55) - .008, (z_ + top_z) / 2), (6, lerp(R_, w, .55) + .006, (z_ + top_z) / 2), (7, R_ + .0045, z_ + .002), (8, R_ - .004, z_ - .009)): bm.verts[row * nc + k].co = ax + u * r_ + V((0, 0, zz))
relax(bm, 1, .4 if HOOD else .15); bm.to_mesh(hood.data); bm.free(); fix(hood)
if sum(f.normal.dot(f.center - V((0, -.012, 1.50))) for f in hood.data.polygons if f.center.z < 1.47) < 0: hood.data.flip_normals()
nc = len(P[0]); a_ = hood.data.attributes['part'] # the first three rings are the orange inside
for f in hood.data.polygons:
    if max(f.vertices) < nc * 4: a_.data[f.index].value = part_id('lining')
rim = [V(hood.data.vertices[nc * 3 + i].co) for i in range(nc)]; low_ = [V(hood.data.vertices[nc * 5 + i].co) for i in range(nc)]
HT = bvh(hood); MARKS['hood'] = [] if not HOOD else path_marks([r.lerp(l, .45) for r, l in zip(rim, low_)], HT, .034, False)
bind(hood, lambda p: mix({'J_Bip_C_UpperChest': 1}, {'J_Bip_C_Neck': 1}, .35 * smooth(1.50, 1.58, p.z)))

exec(open(os.path.join(os.path.dirname(__file__), 'toma_gear.py'), encoding='utf8').read())
exec(open(os.path.join(os.path.dirname(__file__), 'toma_hair.py'), encoding='utf8').read())
exec(open(os.path.join(os.path.dirname(__file__), 'finish.py'), encoding='utf8').read())
