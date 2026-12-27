# (part of toma.py) colours. Flat, clean tones; the form comes from seams, bevel lines and a few drawn folds
import os
OR, ORG = '#ee6a1c', '#ff9d33'; T = NAME; INK = '#0e0e13'
for k, o in OBJ.items():
    if k != 'hair': unwrap(o) # (the hair has its own: a new one here scrambles it)
AO = occlusion(list(OBJ.values()), [*OBJ.values(), face, body])
one = lambda b: np.ones(len(b.p), bool)
def tone(b, s, top, low, z0, z1): # a big piece runs a little from one tone to another
    k = sm(z0, z1, b.p[s][:, 2])[:, None]; b.c[s] = hexc(low) + (hexc(top) - hexc(low)) * k
def leather(b, *names, c='#26262d', light='#6c6d7a'): s = b.part(*names); b.fill(s, c); b.bevel(s, light, INK, .0010, .7)
def metal(b, *names, c='#a9acb8', hi='#eef0f7', lo='#6b6e7c'):
    s = b.part(*names); b.fill(s, c); n = b.n[s]; h = n[:, 2]; b.c[s] = np.where((h > .55)[:, None], hexc(hi), np.where((h < -.35)[:, None], hexc(lo), b.c[s])); b.bevel(s, hi, '#2a2b34', .0005, .7)
both = lambda pts: [(tuple((s * p[0], *p[1:])) , tuple((s * q[0], *q[1:])), w) for p, q, w in pts for s in (1, -1)]
# ---- clothes on the body
b = Bake(OBJ['wear'], 2048, AO[OBJ['wear'].name]); x, y, z = b.p.T
s = b.part('top'); tone(b, s, '#1d1d23', '#15151a', 1.05, 1.40); TK = dict(light='#4a4a55', dark='#08080b', thread='#5c5c68')
b.seam(np.abs(np.hypot(x / .070, (z - 1.490) / .034) - 1) * .034 + 9 * (y < 0), s, stitch=x, **TK); b.seam(np.abs(np.abs(x) - .128), s, **TK); b.seam(np.abs(z - .974), s, stitch=x, off=.0032, **TK)
for k in range(3): # three claw marks across the front
    x0, z0, L_ = .034 - k * .030, 1.372 - k * .012, (.235, .250, .215)[k]; cl = []
    for sd in (1, -1):
        e = [(-x0 - .044 * t + sd * .0072 * math.sin(math.pi * t ** .72) ** .8, z0 - L_ * t) for t in [n / 14 for n in range(15)]]; cl += e if sd > 0 else e[::-1]
    f_ = s & (y > .02); zc = z0 - L_ / 2; b.shape([(u_, w_ - zc) for u_, w_ in cl], '#a8440c', f_, (0, .1, zc), (-1, 0, 0), (0, 0, 1), depth=.2, grow=.0012); b.shape([(u_, w_ - zc) for u_, w_ in cl], OR, f_, (0, .1, zc), (-1, 0, 0), (0, 0, 1), depth=.2)
for a_, b_, w_ in both([((.105, .06, 1.095), (.045, .108, 1.130), .010), ((.115, .04, 1.125), (.070, .09, 1.195), .009), ((.100, .08, 1.270), (.050, .11, 1.240), .009), ((.09, .09, 1.40), (.045, .10, 1.36), .008)]): b.wedge(a_, b_, w_, s, '#0a0a0e', .8, .035, '#3a3a45')
s = b.part('trousers'); tone(b, s, '#968f82', '#7c756a', .25, .95) # washed sand grey: the one light, warm piece under a black jacket
TRK = dict(light='#b5ad9f', dark='#3a3530', thread='#c4bcae')
b.seam(np.abs(y + .003 + (z - .6) * .02) + 9 * (np.abs(x) < .08), s, stitch=z, **TRK); b.seam(np.abs(x) + 9 * (y < 0) + 9 * (z < .965), s, stitch=z, **TRK)
for sg in (1, -1):
    b.seam(np.abs((sg * x - .085) - (1.055 - z) * .45) + 9 * (y < 0) + 9 * (z < .95), s, stitch=z, **TRK); kn = np.maximum(np.abs(sg * x - .066) - .046, np.abs(z - .620) - .085); q_ = (y > .012) & (sg * x > 0)
    if sg < 0: b.blend((1 - sm(-.0005, .0005, kn)) * q_ * s, '#3d3a39'); b.seam(np.abs(kn) + 9 * ~q_, s, stitch=x + z, **TRK); b.seam(np.abs(z - .620 - .35 * np.abs(sg * x - .066) + .015) + 9 * (kn > 0) + 9 * ~q_, s, **TRK)
for a_, b_, w_ in both([((.014, .086, .945), (.066, .074, .878), .010), ((.112, .030, .555), (.046, .055, .538), .011), ((.026, .030, .528), (.090, .040, .506), .011), ((.116, .010, .500), (.050, .036, .482), .012), ((.022, .010, .470), (.092, .026, .452), .012), ((.116, -.01, .452), (.050, .024, .436), .010),
    ((.110, -.05, .60), (.045, -.07, .585), .011), ((.024, -.06, .565), (.095, -.08, .548), .011), ((.112, -.08, .51), (.05, -.10, .49), .011), ((.03, -.07, .93), (.10, -.07, .885), .012)]): b.wedge(a_, b_, w_, s, '#4b453e', .5, .04, '#b0a89a')
for a_, b_, w_ in both([((.110, .02, .30), (.040, .035, .285), .012), ((.010, .02, .262), (.090, .035, .245), .012), ((.112, .015, .225), (.045, .035, .205), .013), ((.105, -.07, .27), (.045, -.08, .25), .012)]): b.wedge(a_, b_, w_, s, '#4b453e', .55, .045, '#b0a89a')
cf = s & (z < .226); b.blend(cf * 1.0, '#24242b'); rr = np.arctan2(y + .03, np.abs(x) - .055) * .055; b.blend((np.abs(((rr / .0060) % 1) - .5) < .15) * cf * .85, '#121218'); b.seam(np.abs(z - .226), s, **TRK) # the knitted cuff
kx, kz = x - .066, z - .625; r = np.maximum(np.abs(kx * .95 + kz * .25) - .042, np.abs(kz * .97 - kx * .22) - .078) + 9 * (y < .012) # the patch on his right knee
b.blend((1 - sm(-.0004, .0004, r)) * s, '#26262e'); b.seam(np.abs(r), s, k=.8); mk = []
for pts in ([(.030, .690), (.052, .668), (.072, .648), (.092, .628)], [(.092, .628), (.078, .606), (.064, .584), (.056, .560)]):
    for px, pz in pts:
        h = legs_t.ray_cast(V((px, .4, pz)), V((0, -1, 0)))
        if h[0]: t_ = V((1, 0, 0)); t_ = (t_ - h[1] * t_.dot(h[1])).normalized(); mk.append((h[0], t_, h[1].cross(t_)))
b.crosses(mk, OR, .0100, .0014, ('trousers',))
s = b.part('scarf'); b.fill(s, '#2e2e37')
for k in range(11): # long folds that run round
    a0 = k * .62; r_, z_ = (.094, 1.488) if k % 2 else (.082, 1.520); pa = lambda a, dz: (math.sin(a) * r_, math.cos(a) * r_ * .95 + .006, z_ + dz + (-.010 * max(0, math.cos(a)) if k % 2 else 0)); b.wedge(pa(a0, .012), pa(a0 + .75, -.006), .009, s, '#15151c', .9, .05, '#565764')
s = b.part('glove'); b.fill(s, '#25252c'); b.bevel(s, '#70717d', INK, .0010, .7); b.seam(np.abs(x - .606), s, stitch=y * 1.0 + z); b.blend(((np.abs(x - .598) < .0045) & s) * 1.0, OR)
kn = np.hypot((x - .672) / .015, (y - .030) / .034); b.blend((1 - sm(.98, 1.02, kn)) * (z > 1.42) * s, '#3b3c46'); b.seam(np.abs(kn - 1) * .015 + 9 * (z < 1.42), s)
s = b.part('boot'); b.fill(s, '#2a2a32'); cx_ = np.interp(z, [.1, .2], [.050, .053]); u = np.abs(x) - cx_; fr_ = (y > .012) & (z > .100) & (z < .205) & (y < .115) # high canvas shoes
b.bevel(s, '#6f707d', INK, .0010, .6); b.blend((np.abs(u) < .020) * fr_ * s * 1.0, '#191920'); b.seam(np.abs(np.abs(u) - .0215) + 9 * ~fr_, s, stitch=z + y); lz_ = np.where(z > .135, z, .135 - (y - .06) * .75); d_ = np.abs(((lz_ / .015) % 1) - .5) * .015 + 9 * ~fr_ + 9 * (np.abs(u) > .0185); b.blend((1 - sm(.0036, .0042, d_)) * s, INK); b.blend((1 - sm(.0024, .0030, d_)) * s, OR)
tc = np.hypot(u * 1.10, (y - .064)) - .070; b.blend(sm(-.0004, .0004, tc) * (z < .105) * (y > .07) * s, '#e6e3df'); b.seam(np.abs(tc) + 9 * (z > .105) + 9 * (y < .07), s, light='#ffffff', dark='#5a5760'); hl = (y < -.052) & (z < .105); b.blend(hl * s * 1.0, '#e6e3df'); b.seam(np.abs(np.maximum(y + .052, z - .105)) + 9 * (y > .0), s); b.blend((np.abs(u) < .009) * (y < -.05) * (z > .115) * s * 1.0, OR)
s = b.part('sole'); b.fill(s, '#e9e6e2'); b.blend(((z > .0310) & (z < .0370) & s).astype(np.float32), OR); b.seam(np.abs(z - .0335), s); lug = ((((y + np.abs(x) * .4) / .019) % 1) < .24) & (z < .0195) & (np.abs(b.n[:, 2]) < .6); b.blend(lug * s * 1.0, '#a29da2'); b.bevel(s, '#ffffff', '#3c3a44', .0009, .6)
b.finish(.42); im = b.image(T + '-wear', OUT, half=False); put(OBJ['wear'], material('N00_000_00_Wear_00_CLOTH', im))
# ---- coat and hood
Bake.crease = 80; b = Bake(OBJ['coat'], 2048, AO[OBJ['coat'].name]); Bake.crease = 36; x, y, z = b.p.T; back = y < 0
s = b.part('coat'); tone(b, s, '#373740', '#2b2b34', .45, 1.35); lin = b.part('lining'); hd = b.part('hood')
yk = s & (z > 1.345 + .12 * np.abs(x)); b.blend(yk * 1.0, '#26262e'); b.seam(np.abs(z - 1.345 - .12 * np.abs(x)), s, stitch=x)
b.seam(np.abs(x) + 9 * (~back) + 9 * (z > 1.345), s, stitch=z); sx = np.where(z > 1.08, .070 + .16 * np.clip(z - 1.08, 0, 1) ** 1.5, .070 + (1.08 - z) * .07); b.seam(np.abs(np.abs(x) - sx) + 9 * (~back) + 9 * (z > 1.345), s, stitch=z)
b.blend((np.abs(z - 1.345 - .12 * np.abs(x)) < .0021) * (s & back & (np.abs(x) < .20)) * 1.0, OR) # one orange line under the hood; the rest of the back stays plain
b.seam(np.abs(y + .012) + 9 * (np.abs(x) < .1) + 9 * (z > 1.34), s, stitch=z); vt = (np.abs(x) < .0016 + .010 * np.clip((.66 - z) / .22, 0, 1)) & back & (z < .66); b.blend(vt * s * 1.0, '#0b0b0f') # the vent
bd = np.full(len(b.p), 9., np.float32); idx = np.nonzero(s)[0]; Q = b.p[idx]
for c, t, a_ in MARKS['coat']:
    q = Q - np.array(c, np.float32); v = q @ np.array(a_, np.float32); m = (np.abs(q @ np.array(t, np.float32)) < .0205) & (np.abs(v) < .028) & (np.linalg.norm(q, axis=1) < .036); i = idx[m]; bd[i] = np.minimum(bd[i], v[m] - .0145)
b.blend((bd < 0) * s * 1.0, '#202027'); b.seam(np.abs(bd), s); b.bevel(s, '#7c7d8b', INK, .0011, .8)
for a_, b_, w_ in both([((.052, -.105, 1.03), (.066, -.205, .56), .020), ((.120, -.09, 1.02), (.150, -.165, .62), .018), ((.165, -.03, 1.00), (.215, -.06, .60), .016), ((.150, .05, 1.0), (.190, .07, .66), .014), ((.10, .09, 1.10), (.085, .11, 1.22), .010)]): b.wedge(a_, b_, w_, s & (bd > 0), '#17171e', .85, .06, '#50515d')
rb = s & (((z < 1.033) & (np.abs(x) < .25)) | (x > .552)); b.blend(rb * 1.0, '#24242c'); rr = np.where(x > .5, np.arctan2(y - .02, z - 1.424) * .045, np.arctan2(x, y) * .16); b.blend((np.abs(((rr / .0062) % 1) - .5) < .14) * rb * .85, '#121218'); b.seam(np.where(x > .5, np.abs(x - .552), np.abs(z - 1.033)), s); b.blend((np.where(x > .5, np.abs(x - .566), np.abs(z - 1.021)) < .0026) * rb * 1.0, OR) # knitted hem and cuff, one orange line
b.seam(np.abs(x - .165) + 9 * (z < 1.3), s, stitch=y + z)
for x0, x1, c_ in ((.300, .322, '#e6e3de'), (.328, .337, OR)): b.blend(((x > x0) & (x < x1) & s) * 1.0, c_); b.seam(np.minimum(np.abs(x - x0), np.abs(x - x1)), s, k=0) # two bands round the sleeve
for a_, b_, w_ in [((.356, .038, 1.432), (.282, .030, 1.460), .008), ((.352, .042, 1.416), (.286, .036, 1.424), .007), ((.384, .038, 1.418), (.462, .040, 1.424), .007), ((.382, .036, 1.404), (.446, .012, 1.390), .008), ((.548, .040, 1.440), (.500, .036, 1.460), .009), ((.546, .046, 1.416), (.490, .036, 1.406), .010), ((.36, -.02, 1.43), (.29, -.03, 1.455), .008)]: b.wedge(a_, b_, w_, s, '#17171e', .85, .04, '#50515d')
for sg in (1, -1): b.seam(np.abs((sg * x - .108) * .9 + (z - 1.115) * .45) + 9 * (np.abs(z - 1.115) > .036) + 9 * (y < .02), s, stitch=z) # pockets
if HOOD:
    tone(b, hd, '#34343d', '#282830', 1.42, 1.56); b.seam(np.abs(x) + 9 * (~back), hd, stitch=z); b.seam(np.abs(np.abs(x) - .062 - .5 * (z - 1.45)) + 9 * (~back) + 9 * (z > 1.545), hd, stitch=z); b.bevel(hd, '#7c7d8b', INK, .0011, .8)
    for a_, b_, w_ in both([((.165, -.03, 1.462), (.120, -.115, 1.485), .008), ((.158, .02, 1.455), (.150, -.05, 1.500), .011), ((.10, .09, 1.452), (.14, .04, 1.492), .010)]): b.wedge(a_, b_, w_, hd, '#15151c', .9, .06, '#50515d')
else: # ribbed like the hem, with the same orange line
    b.fill(hd, '#24242c'); rr = np.arctan2(x, y + .012) * .10; b.blend((np.abs(((rr / .0056) % 1) - .5) < .14) * hd * .85, '#121218'); fr = np.clip((1 - y / np.maximum(np.hypot(x, y + .012), 1e-4)) / 1.2, 0, 1); zr = 1.512 + .041 * fr * fr * (3 - 2 * fr)
    b.blend((np.abs(z - zr + .016) < .0024) * hd * 1.0, OR); b.bevel(hd, '#7c7d8b', INK, .0011, .8)
if os.environ.get('BACK') == 'mark': h = coat_t.ray_cast(V((-.088, -.5, 1.128)), V((0, 1, 0))); n_ = V((h[1].x, h[1].y, 0)).normalized(); b.wolf(s & back, h[0], V((0, 0, 1)).cross(n_), (0, 0, 1), .027, rim=.0012) # a small wolf by the hem
h = coat_t.ray_cast(V((.110, .5, 1.310)), V((0, -1, 0))); d_ = V((h[1].x, h[1].y, 0)).normalized(); tx = V((0, 0, 1)).cross(d_); rd = [(math.sin(t) * 1.35, math.cos(t) * 1.35) for t in [2 * math.pi * n / 24 for n in range(24)]] # and a small round patch on the chest
for g_, c_ in ((.0042, INK), (.0030, OR), (0, '#25252d')): b.shape(rd, c_, s & ~back, h[0], tx, (0, 0, 1), .0165, grow=g_)
b.wolf(s & ~back, h[0] - V((0, 0, .001)), tx, (0, 0, 1), .0158, rim=.0004)
b.fill(lin, '#d2571a'); b.blend(sm(.95, 1.25, z) * .55 * lin * (z < 1.40), '#7c3412')
for k in range(-6, 7): b.wedge((k * .032, -.10 - .06 * (1 - abs(k) / 7), 1.0), (k * .040, -.12 - .08 * (1 - abs(k) / 7), .47), .013, lin, '#8f360e', .9, .12, '#f58a42')
b.bevel(lin, '#ffa866', '#5e2208', .0010, .6)
b.crosses([m for m in MARKS['coat'] if m[0].z < 1.405], OR, .0125, .0015, ('coat',), depth=.010, bright=.25)
if HOOD: b.crosses(MARKS['hood'], OR, .0135, .0016, ('hood',), depth=.014, bright=.25)
b.finish(.42); im = b.image(T + '-coat', OUT, half=False); em = b.image(T + '-coat-glow', OUT, True); put(OBJ['coat'], material('N00_000_01_Coat_00_CLOTH', im, em))
# ---- straps, bag, mask: one picture
gear = OBJ['gear']; unwrap(gear)
b = Bake(gear, 2048, occlusion([gear], [*OBJ.values(), face, body])['gear']); x, y, z = b.p.T
leather(b, 'belt', c='#26262d'); metal(b, 'steel'); metal(b, 'brass', c='#b9964a', hi='#f7dfa0', lo='#6d5120')
s = b.part('bag', 'pocket'); b.fill(s, '#30313a'); b.fill(b.part('pocket'), '#878074'); I = np.array(MB.inverted(), np.float32); q = b.p @ I[:3, :3].T + I[:3, 3]; g_ = b.part('bag'); r_ = np.abs(q[:, 1] + .006 * 0) ; b.blend((q[:, 1] > .030) * g_ * 1.0, '#25252d'); b.seam(np.abs(q[:, 1] - .030), g_, stitch=q[:, 0]); b.seam(np.abs(np.abs(q[:, 0]) - .092), g_, stitch=q[:, 1]); b.blend((np.abs(q[:, 0]) > .092) * g_ * 1.0, '#25252d')
b.wedge(MB @ V((-.070, -.036, .04)), MB @ V((-.030, -.012, .05)), .009, g_, '#17171e', .9, .04, '#50515d'); b.wedge(MB @ V((.074, -.030, .04)), MB @ V((.040, -.006, .05)), .008, g_, '#17171e', .9, .04, '#50515d')
b.crosses(MARKS['bag'], OR, .0125, .0016, ('bag',), depth=.02); b.bevel(b.part('pocket'), '#b5ad9f', '#2c2824', .0011, .8)
b.fill(b.part('charm'), OR); b.bevel(b.part('charm'), '#ffd09a', '#6b2608', .0011, .9); s = b.part('cord'); b.fill(s, '#1b1b21'); b.blend((((z / .006 + np.arctan2(y, x) * 2) % 1) < .35) * s * 1.0, '#4b4c57'); metal(b, 'cable2', c=OR, hi='#ffc089', lo='#9a3d0c')
paint_sleek(b, MC, .30, 'wolf', '#ee5a12', '#c9400c', '#17374a')
b.finish(.42); im = b.image(T + '-gear', OUT, half=False); put(gear, material('N00_000_02_Gear_00_ACC', im))
# ---- the mask: lacquer, with a picture of its own (vrm.mjs and charLight.js know the name)
mk = OBJ.get('mask')
if mk:
    unwrap(mk); b = Bake(mk, 1024, occlusion([mk], [mk])['mask']); paint_sleek(b, MM, MS, 'wolf', '#ee5a12', '#c9400c', '#22b4ff', eyeglow=.8); b.finish(.25)
    im = b.image(T + '-mask', OUT, half=False); em = b.image(T + '-mask-glow', OUT, True); put(mk, material('N00_000_04_Mask_00_LACQ', im, em)); lacquer(OUT)
# ---- the arm
b = Bake(OBJ['mech'], 2048, AO[OBJ['mech'].name]); x, y, z = b.p.T; X = np.abs(x); cy, cz = (np.interp(X, SX, [q_[k] for q_ in SL]) for k in (0, 1)); ang = np.degrees(np.arctan2(y - cy, z - cz)); fo = X > abs(E_.x)
s = b.part('limb'); b.fill(s, '#1a1b22'); b.bevel(s, '#3d3f4c', '#0b0b0f', .0009, .7)
RQ = b.p; edge_ = 1 - sm(.0, .0060, b.d) # rust: starts at rims and rivets, runs down the hanging arm in streaks, stays in clean flat tones
RF = .56 * fbm(RQ * 42 + 3.1, 3) + .30 * fbm(RQ * np.array((16, 120, 120), np.float32) + 9.7, 2) + .14 * noise(RQ * 210) + .13 * edge_
def rust(s, amt, k=1.0, bare='#4a4c58'):
    f = RF + (amt[s] if np.ndim(amt) and len(amt) != len(RF) else amt); w = lambda t, e=.006: sm(t - e, t + e, f) * s * k
    b.blend(w(.56, .03) * .55, '#b5834f'); b.blend(w(.600), bare); b.blend(w(.618), '#8f4319'); b.blend(w(.640) * (noise(RQ * 95 + 5) > .52), '#c8642a'); b.blend(w(.690), '#5a2712'); b.blend(w(.730) * (noise(RQ * 160) > .55), '#2e150d')
def scratches(s, col, k=.8): b.blend((np.abs(noise(RQ * np.array((30, 260, 260), np.float32) + 2) - .5) < .012) * (noise(RQ * 33 + 8) > .60) * s * k, col)
s = b.part('muscle'); b.fill(s, '#2a2b34'); b.seam(np.abs((X * 210) % 1 - .5) / 210, s, light='#4a4c5a', dark='#0e0e13', w=.0008)
s = b.part('plate'); b.fill(s, '#343744'); n = b.n[s]; b.blend(sm(.42, .47, n[:, 2] * .75 + n[:, 1] * .45) * .9, '#454957', s); b.blend((1 - sm(-.30, -.24, n[:, 2] * .75 + n[:, 1] * .45)) * .8, '#262833', s) # three clean tones
b.seam(np.where(fo, np.abs(X - .452 - np.abs(ang) * .00022), np.abs(X - .288 + np.abs(ang) * .00018)) + 9 * (X > .60) + 9 * (X < .225), s, light='#6d7080', w=.0009)
for k in range(3): b.seam(np.where(fo, np.abs(X - .536 - k * .0085), 9) + 9 * (np.abs(np.abs(ang) - 40) > 9), s, light='#6d7080', dark='#0b0b0f', w=.0018) # cooling slots
hz = s & fo & (X > .545) & (X < .575) & (np.abs(ang) < 90); b.blend(hz * 1.0, '#d9981f'); b.blend((((X * 95 + ang / 26) % 1) < .5) * hz, '#17171c') # hazard stripes above the wrist
scratches(s, '#8d92a3'); rust(s, -.012 - .02 * (X > .622))
hnd = X > .622; b.bevel(s & ~hnd, '#a4a9ba', INK, .0009, .85); b.bevel(s & hnd, '#5a5e6e', INK, .0006, .3, .5)
s = b.part('core'); b.fill(s, '#20212a'); rust(s, -.030, .9, '#3a3c47'); b.bevel(s & ~hnd, '#777b8b', INK, .0008, .8)
s = b.part('white'); b.fill(s, '#ddd5c6'); n = b.n[s]; b.blend((1 - sm(.36, .42, n[:, 2] * .8 + n[:, 1] * .42)) * .8, '#aca4a4', s); b.blend(sm(.50, .53, fbm(RQ * 26 + 4, 2)) * s * .30, '#a8977c')
ha = X > .60; b.seam(np.where(fo, np.abs(X - .438 - np.abs(ang) * .0003), np.abs(X - .306 + np.abs(ang) * .00025)) + 9 * ha + 9 * (X < .225), s, light='#ffffff', dark='#6d6b78', w=.0008)
ln = lambda d, w: 1 - sm(w - .0006, w + .0006, np.abs(d)); b.blend(np.maximum(ln(X - .494 + np.abs(ang) * .0004, .0042), ln(X - .506 + np.abs(ang) * .0004, .0016)) * s * fo * ~ha, OR); b.blend(ln(X - .247 - np.abs(ang) * .0003, .0030) * s * (X > .225) * ~fo, OR) # one arrow on each plate
sh_ = s & (X < .235); d_ = Matrix.Rotation(SHOULDER[1], 3, 'Y') @ V((-math.cos(.62), 0, math.sin(.62))); tx = d_.cross(V((0, 1, 0))).normalized(); ty = V((0, 1, 0)); h = SHOULDER[0] + V((d_.x * .068, 0, d_.z * .073))
if tx.x < 0: tx = -tx
b.wolf(sh_, h, ty, tx, .021, white='#26272f', main=OR, dark='#ece9e4', rim=.0004) # his sign on the shoulder, dark on white
scratches(s, '#6f6a66'); rust(s, -.022 - .13 * (1 - sm(.018, .027, np.linalg.norm(RQ - np.array(h, np.float32), axis=1))))
b.bevel(s & ~hnd, '#f3ead9', '#2c2320', .0010, .45); b.bevel(s & hnd, '#ffffff', '#6d6b78', .0006, .2, .5)
s = b.part('accent'); b.fill(s, OR); n = b.n[s]; b.blend((1 - sm(.30, .36, n[:, 2])) * .7, '#b34708', s); scratches(s, '#5b2a14'); rust(s, -.020); b.bevel(s, '#ffb27a', INK, .0010, .7)
s = b.part('scrap'); b.fill(s, '#7a4a2c'); b.blend(sm(.47, .49, fbm(RQ * 34 + 6, 3)) * s, '#96562a'); b.blend(sm(.55, .57, fbm(RQ * 48 + 1, 3)) * s, '#4d2817'); b.blend(sm(.60, .61, fbm(RQ * 60 + 12, 2)) * s, '#6d7180'); scratches(s, '#c98a55'); b.bevel(s, '#c9854c', '#1a0e0a', .0011, .8)
s = b.part('copper'); b.fill(s, '#a65f34'); b.blend(sm(.4, .46, b.n[:, 2]) * s, '#dc9560'); b.blend(sm(.55, .57, fbm(RQ * 55, 2)) * s, '#4f9482')
for q_, c_, h_ in (('wirea', '#1fa9b8', '#7eeaf2'), ('wireb', '#c42a35', '#ff7d78'), ('wirec', '#d9a21f', '#ffe08a')): s = b.part(q_); b.fill(s, c_); b.blend(sm(.45, .5, b.n[:, 2]) * s * .8, h_)
s = b.part('neon'); b.fill(s, '#27d3ea'); b.blend(sm(.0008, .0018, b.d) * .7 * s, '#d8fbff'); b.glow(s * 1.0, '#18c8ec')
s = b.part('screen'); b.fill(s, '#07161c'); r_ = np.floor(X * 330); on = (((X * 330) % 1) < .55) & ((ang + 14) / 27 < .25 + .75 * ((np.sin(r_ * 12.9898) * 43758.5453) % 1)) & (ang > -14) & (b.d > .0022); b.blend(on * s * 1.0, '#52ecff'); b.glow(on * s * 1.0, '#1fd0f0'); b.bevel(s, '#6a7484', INK, .0010, .8)
s = b.part('rod'); b.fill(s, '#7d8190'); n = b.n[s]; b.blend(sm(.45, .52, n[:, 2]) * 1.0, '#b9bdca', s); b.blend((1 - sm(-.3, -.24, n[:, 2])) * 1.0, '#4d505e', s); rust(s, -.04, .9); s = b.part('glow'); b.fill(s, ORG); b.blend(sm(.0008, .0018, b.d) * .75 * s, '#ffe3ad'); b.glow(s * 1.0, '#ff8a1e'); s = b.part('cable'); b.fill(s, '#25262f'); b.seam(np.abs(((X * 130) % 1) - .5) / 130, s, light='#5a5c6a', dark='#0b0b0f', w=.0008); b.blend((np.abs(((X * 18) % 1) - .5) < .07) * s * 1.0, OR)
b.finish(.42); im = b.image(T + '-arm', OUT, half=False); em = b.image(T + '-arm-glow', OUT, True); put(OBJ['mech'], material('N00_000_03_Arm_00_MECH', im, em))
# ---- hair, face, skin
put(OBJ['hair'], material('N00_000_Hair_00_HAIR', im_)); OBJ['hair'].data.materials[0].use_backface_culling = False
for m in [*face.data.materials, *body.data.materials]: # as they were drawn in Studio
    q = load_px(STUDIO[m.name]); k = 'Face_00_SKIN' in m.name; flat = k or 'Body_00' in m.name or 'EyeWhite' in m.name or 'Mouth' in m.name
    if k: q = q[..., :3] if MASKED else face_shadow(q[..., :3], [OBJ['hair']], above=1.624)
    set_img(m, save_png(T + '-' + m.name.split('_')[3].lower(), q[..., :3] if flat else q, OUT), not flat)
