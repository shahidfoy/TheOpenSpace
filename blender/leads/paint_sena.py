# (part of sena.py) colours: black, plum and hot pink
PK, PL, PLUM, INK, BLK = '#d62a7c', '#ff6fc4', '#4d2154', '#0e0d13', '#2b2b35'; T = NAME
for o in OBJ.values(): unwrap(o)
AO = occlusion(list(OBJ.values()), [*OBJ.values(), face, body])
def tone(b, s, top, low, z0, z1): k = sm(z0, z1, b.p[s][:, 2])[:, None]; b.c[s] = hexc(low) + (hexc(top) - hexc(low)) * k
def leather(b, *names, c='#24242c', light='#6c6d7a'): s = b.part(*names); b.fill(s, c); b.bevel(s, light, INK, .0010, .7)
def metal(b, *names, c='#a9acb8', hi='#eef0f7', lo='#6b6e7c'):
    s = b.part(*names); b.fill(s, c); h = b.n[s][:, 2]; b.c[s] = np.where((h > .55)[:, None], hexc(hi), np.where((h < -.35)[:, None], hexc(lo), b.c[s])); b.bevel(s, hi, '#2a2b34', .0005, .7)
both = lambda pts: [(tuple((s * p[0], *p[1:])), tuple((s * q[0], *q[1:])), w) for p, q, w in pts for s in (1, -1)]
# ---- on the body
b = Bake(OBJ['wear'], 2048, AO[OBJ['wear'].name]); x, y, z = b.p.T; X = np.abs(x)
s = b.part('top'); tone(b, s, '#5b2a63', '#43194a', 1.0, 1.34); b.seam(np.abs(X - .060 - .18 * np.clip(1.16 - z, -.1, .1)) + 9 * (y < 0) + 9 * (z > 1.30), s, light='#8a4c92', dark='#24092b', stitch=z, thread='#8a4c92')
b.seam(np.abs(z - 1.300 + .10 * X) + 9 * (y < -.02), s, light='#8a4c92', dark='#24092b'); b.blend((z > 1.332) * s * 1.0, '#3b1542'); b.seam(np.abs(z - 1.332), s, light='#8a4c92', dark='#24092b')
for a_, b_, w_ in both([((.085, .060, 1.215), (.020, .108, 1.225), .009), ((.080, .075, 1.180), (.030, .110, 1.165), .009), ((.070, .085, 1.055), (.020, .110, 1.030), .010), ((.095, .04, 1.03), (.050, .10, 1.005), .010), ((.060, .05, 1.30), (.022, .085, 1.262), .008)]): b.wedge(a_, b_, w_, s, '#2a0c31', .85, .04, '#8d4f96')
s = b.part('shorts'); b.fill(s, '#383742'); g = np.arctan2(x, y) * .125 # the plaid
def stripe(u, per, off, w): return (np.abs(((u + off) / per + .5) % 1 - .5) * per < w / 2)
for u in (g, z):
    b.blend(stripe(u, .052, 0, .019) * s * .55, '#1d1c25'); b.blend(stripe(u, .052, .026, .0032) * s * .75, '#77748a'); b.blend(stripe(u, .052, .0345, .0016) * s * .55, '#8f5a94')
b.seam(np.abs(z - .806) + 9 * (z > .83), s, stitch=g); b.seam(X + 9 * (z < .87), s); b.seam(np.abs(X - .128 + (z - .9) * .1) + 9 * (y < .02) + 9 * (z < .90), s); b.fill(b.part('dark'), '#15141b')
for a_, b_, w_ in both([((.012, .080, .905), (.075, .080, .870), .012), ((.016, .074, .880), (.085, .080, .835), .011), ((.13, .04, .86), (.09, .08, .80), .012), ((.03, -.085, .90), (.10, -.085, .85), .014)]): b.wedge(a_, b_, w_, s, '#14131a', .85, .05, '#5c5a6a')
s = b.part('legging'); tone(b, s, '#2e2e38', '#25252e', .3, .8); b.seam(np.abs(y + .004 + (z - .5) * .03) + 9 * (X < .08), s, stitch=z)
for a_, b_, w_ in [((-.035, .025, .565), (-.085, .045, .548), .007), ((-.115, .015, .560), (-.085, .042, .572), .007), ((-.040, .0, .520), (-.095, .020, .505), .008), ((-.02, .05, .80), (-.08, .07, .765), .009)]: b.wedge(a_, b_, w_, s, '#131319', .85, .04, '#545562')
s = b.part('cuff'); b.fill(s, PK); b.bevel(s, '#ff86b8', '#5e0f38', .0010, .6); b.wedge((-.05, .0, .412), (-.07, .01, .372), .008, s, '#8d1650', .9, .03, '#ff7fb4'); b.wedge((-.11, .005, .412), (-.098, .012, .374), .008, s, '#8d1650', .9, .03, '#ff7fb4')
s = b.part('glove'); b.fill(s, '#24242c'); b.bevel(s, '#70717d', INK, .0009, .7); kn = np.hypot((X - .592) / .013, (y + .020) / .026); b.blend((1 - sm(.98, 1.02, kn)) * (z > 1.30) * s, '#3b3c46'); b.seam(np.abs(kn - 1) * .013 + 9 * (z < 1.30), s); b.blend((np.abs(X - .629) < .0016) * s * 1.0, PK)
s = b.part('boot'); tone(b, s, '#2d2d36', '#24242c', .05, .36); cx_ = np.interp(z, [.1, .2, .25, .31, .37], [.079, .0795, .080, .0815, .0815]); u = X - cx_; fr_ = (y > -.012) & (z < .362) & (z > .112) & (b.n[:, 1] > .1)
b.bevel(s, '#6f707d', INK, .0010, .7); b.blend((np.abs(u) < .017) * fr_ * s * 1.0, '#17171d'); b.seam(np.abs(np.abs(u) - .0185) + 9 * ~fr_, s, stitch=z); ph_ = (z - .112) / .024; zig = np.abs((ph_ % 2) - 1) * 2 - 1
for sg in (1, -1): d_ = np.abs(u - sg * zig * .0150) * .78 + 9 * ~fr_ + 9 * (np.abs(u) > .0158); b.blend((1 - sm(.0021, .0027, d_)) * s, INK); b.blend((1 - sm(.0012, .0018, d_)) * s, PK)
for sg in (1, -1): r = np.hypot(u - sg * .0170, ((z - .112 + .012) % .024) - .012) + 9 * ~fr_; b.blend((1 - sm(.0030, .0036, r)) * s, INK); b.blend((1 - sm(.0018, .0024, r)) * s, '#d9dbe3')
tc = np.hypot(u * 1.15, y - .030) - .070; b.blend(sm(-.0004, .0004, tc) * (z < .115) * (y > .04) * s, '#363640'); b.seam(np.abs(tc) + 9 * (z > .115) + 9 * (y < .04), s, stitch=x + y); b.seam(np.abs(y + .036) + 9 * (z < .17) + 9 * (X < cx_), s, stitch=z)
s = b.part('sole'); b.fill(s, '#1d1c23'); b.blend(((z > .0335) & (z < .0420) & s) * 1.0, PK); lug = ((((y + X * .4) / .018) % 1) < .24) & (z < .0195) & (np.abs(b.n[:, 2]) < .6); b.blend(lug * s * 1.0, '#08080b'); b.bevel(s, '#5b5c68', INK, .0009, .6)
b.finish(.42); im = b.image(T + '-wear', OUT, half=False); put(OBJ['wear'], material('N00_000_00_Wear_00_CLOTH', im))
# ---- jacket, hood, ears
b = Bake(OBJ['coat'], 2048, AO[OBJ['coat'].name]); x, y, z = b.p.T; X = np.abs(x); back = y < 0
s = b.part('coat'); tone(b, s, '#33343f', '#292933', .65, 1.30); b.seam(X + 9 * ~back + 9 * (z > 1.31), s, stitch=z); arm_ = X > .135
b.seam(np.abs(X - .062 - .20 * np.clip(z - 1.10, 0, 1) - .22 * np.clip(1.10 - z, 0, 1)) + 9 * ~back + 9 * arm_, s, stitch=z); b.seam(np.abs(X - .135 + .10 * (z - 1.28)) + 9 * (z < 1.19), s, stitch=z); b.seam(np.abs(y + .025) + 9 * (z > 1.29) + 9 * (X < .16), s, stitch=X)
b.seam(np.abs(z - 1.285 - .06 * X) + 9 * ~back + 9 * arm_, s, stitch=x)
for a_, b_, w_ in both([((.06, -.10, 1.02), (.09, -.17, .88), .016), ((.13, -.06, 1.03), (.19, -.13, .82), .017), ((.15, .02, 1.02), (.24, .05, .76), .017), ((.10, .10, 1.02), (.19, .15, .70), .016), ((.12, .03, 1.09), (.085, .06, 1.20), .011), ((.10, -.035, 1.09), (.070, -.06, 1.20), .012), ((.150, .01, 1.262), (.19, .01, 1.300), .010), ((.33, .02, 1.33), (.27, .02, 1.30), .009), ((.34, .025, 1.28), (.28, .02, 1.268), .009), ((.37, .03, 1.31), (.50, .045, 1.335), .012), ((.37, .03, 1.29), (.50, .055, 1.275), .013), ((.36, -.06, 1.32), (.49, -.09, 1.34), .012), ((.36, -.07, 1.29), (.50, -.10, 1.27), .013)]): b.wedge(a_, b_, w_, s, '#14141b', .85, .06, '#50515f')
hd = b.part('hood'); tone(b, hd, '#31323d', '#272731', 1.36, 1.62); up_ = z > 1.40; b.seam(X + 9 * (z < 1.385) + 9 * (y > .085), hd, stitch=y + z); b.seam(np.abs(X - .088 + .22 * np.clip(z - 1.50, 0, 1)) + 9 * (y > -.06) + 9 * ~up_, hd, stitch=z)
b.bevel(hd, '#5d5e6c', INK, .0010, .5)
for a_, b_, w_ in both([((.03, -.185, 1.41), (.09, -.16, 1.47), .012), ((.145, -.03, 1.42), (.12, -.12, 1.47), .013), ((.10, .05, 1.38), (.145, .0, 1.44), .012), ((.05, .09, 1.62), (.10, .02, 1.655), .010), ((.02, -.16, 1.60), (.07, -.17, 1.56), .010), ((.15, -.02, 1.345), (.10, -.12, 1.355), .010)]): b.wedge(a_, b_, w_, hd, '#14141b', .85, .06, '#50515f')
s = b.part('trim'); b.fill(s, PK); b.blend((1 - sm(.0006, .0010, b.d)) * .5 * s, '#ff8fc0')
lin = b.part('lining', 'hoodin'); b.fill(lin, '#8c1c62'); b.blend(sm(1.0, 1.25, z) * .5 * lin * (X < .3), '#4c1040'); b.blend(b.part('hoodin') * sm(.06, -.06, y) * .75, '#3a0d33'); b.blend((1 - sm(.36, .50, X)) * (X > .3) * lin * .7, '#3a0d33')
for k in range(-6, 7): b.wedge((k * .026, -.07 - .05 * (1 - abs(k) / 7), 1.0), (k * .036, -.10 - .08 * (1 - abs(k) / 7), .84), .012, lin, '#5a0f40', .9, .12, '#d1478f')
s = b.part('earin'); b.fill(s, PK); b.blend((1 - sm(1.60, 1.66, z)) * s * .7, '#7d1550'); b.bevel(s, '#ff8abf', '#6a1040', .0009, .6)
b.crosses(MARKS['coat'], PK, .0135, .0016, ('coat',), arms=3, depth=.012, bright=.15)
def surf(px, pz, turn=0): q, n = onhood(px, pz, V((px * 4, 1, .35)).normalized()); t = V((1, 0, 0)); t = (t - n * t.dot(n)).normalized(); return (q, Matrix.Rotation(turn, 3, n) @ t, (n.cross(Matrix.Rotation(turn, 3, n) @ t)))
b.crosses([surf(-.012, 1.640, .15)], PK, .024, .0026, ('hood',), depth=.02, bright=.25); b.crosses([surf(.052, 1.572, .3), surf(-.052, 1.600, -.2)] if MASKED else [surf(.108, 1.560, .3)], PK, .011, .0016, ('hood',), depth=.02, bright=.2)
b.finish(.42); im = b.image(T + '-coat', OUT, half=False); em = b.image(T + '-coat-glow', OUT, True); put(OBJ['coat'], material('N00_000_01_Coat_00_CLOTH', im, em))
# ---- straps, rounds, bag, keys
gear = OBJ['gear']; b = Bake(gear, 2048, AO[gear.name]); x, y, z = b.p.T
leather(b, 'belt'); leather(b, 'pinkbelt', c='#b8246c', light='#ff86b8'); metal(b, 'steel', c='#8f919d', hi='#d3d5de', lo='#565864'); metal(b, 'bell', c='#c9ccd6', hi='#ffffff', lo='#777a88'); metal(b, 'brass', c='#c09a48', hi='#ffe6a4', lo='#6d5120'); metal(b, 'copper', c='#b5623a', hi='#ffc09a', lo='#6a2f18'); metal(b, 'card', c='#d3d5dd', hi='#ffffff', lo='#9a9dab')
s = b.part('card'); lz = z - z[s].mean(); b.blend((np.abs(lz - x * .9) < .0022) * s * (np.abs(x) < .011), '#3b3b46'); b.blend((np.abs(lz - .016) < .0012) * s * (np.abs(x) < .010), PK)
g_ = b.part('bag'); b.fill(g_, PLUM); I = np.array(MB.inverted(), np.float32); q = b.p @ I[:3, :3].T + I[:3, 3]; kw = dict(light='#8a4c92', dark='#23092a', thread='#a067a8'); b.blend((q[:, 1] > .022) * g_ * 1.0, '#401747'); b.seam(np.abs(q[:, 1] - .022), g_, stitch=q[:, 0], **kw); b.seam(np.abs(np.abs(q[:, 0]) - .086), g_, stitch=q[:, 1], **kw); b.blend((np.abs(q[:, 0]) > .086) * g_ * 1.0, '#401747')
for a_, b_ in (((-.070, -.042, .04), (-.020, -.012, .055)), ((.074, -.036, .04), (.030, -.004, .055)), ((-.02, -.050, .05), (.02, -.020, .06))): b.wedge(MB @ V(a_), MB @ V(b_), .009, g_, '#24092b', .9, .04, '#8d4f96')
s = b.part('charm'); b.fill(s, PK); b.bevel(s, '#ff9cc8', '#5e0f38', .0011, .9)
b.finish(.42); im = b.image(T + '-gear', OUT, half=False); put(gear, material('N00_000_02_Gear_00_ACC', im))
# ---- tails
fu = OBJ['fur']; b = Bake(fu, 2048, AO[fu.name]); x, y, z = b.p.T; s = b.part('tail'); f = fbm(b.p * np.float32([120, 120, 9]), 2); b.fill(s, '#2a2a35'); b.blend(sm(.55, .60, f) * .40 * s, '#1d1d26'); b.blend(sm(.41, .37, f) * .25 * s, '#454655'); pk = np.zeros(len(b.p), np.float32)
for k, (p0, p1) in enumerate(MARKS['tail']):
    m = s & (np.argmin(np.stack([np.hypot(x - (q0.x + (q1.x - q0.x) * np.clip((q0.z - z) / .45, 0, 1) ** 1.15), 0) for q0, q1 in MARKS['tail']]), 0) == k); cxx = p0.x + (p1.x - p0.x) * np.clip((p0.z - z) / .45, 0, 1) ** 1.15; cyy = p0.y + (p1.y - p0.y) * np.clip((p0.z - z) / .45, 0, 1); a_ = np.arctan2(x - cxx, y - cyy) / (2 * np.pi)
    saw = np.abs(((a_ * 8) % 1) - .5) * 2; pk = np.where(m, sm(-.0012, .0012, p0.z - .262 + .034 * saw - z), pk)
b.blend(pk, '#cf2673'); b.blend(pk * sm(.52, .60, f) * .6, '#94164f'); b.blend(pk * sm(.44, .38, f) * .5, '#ff6aa8'); b.bevel(s, '#5b5c6a', INK, .0008, .35)
b.finish(.45); im = b.image(T + '-fur', OUT, half=False); put(fu, material('N00_000_05_Fur_00_CLOTH', im))
# ---- the mask
mk = OBJ['mask']; unwrap(mk); b = Bake(mk, 1024, occlusion([mk], [mk])['mask']); paint_sleek(b, MM, MS, 'fox', '#c21f63', '#a3124c', '#ff5fd0' if MASKED else '#2a1420', eyeglow=.85 if MASKED else 0)
if MASKED: # one eye pink, one green, like her own
    e_ = (b.e.sum(1) > .02) & (b.p[:, 0] < 0); k = np.clip(b.e[e_].max(1), 0, 1)[:, None]; b.e[e_] = k * hexc('#46e07c'); b.c[e_] += (hexc('#6ff09a') - b.c[e_]) * k
b.finish(.25); im = b.image(T + '-mask', OUT, half=False); em = b.image(T + '-mask-glow', OUT, True) if MASKED else None; put(mk, material('N00_000_04_Mask_00_LACQ', im, em)); lacquer(OUT)
# ---- the leg and the lens
b = Bake(OBJ['mech'], 2048, AO[OBJ['mech'].name]); x, y, z = b.p.T; zz = [.10, .15, .3, .42, .5, .6, .85]; cy = np.interp(z, zz, [-.018, -.032, -.044, -.045, -.028, -.006, .001]); cx = np.interp(z, [.10, .4, .6, .85], [.080, .082, .077, .084]); ang = np.arctan2(x - cx, y - cy); turn = lambda a: np.abs((ang - a + np.pi) % (2 * np.pi) - np.pi); lg = z < .85
s = b.part('limb'); b.fill(s, '#1b1b22'); b.seam(np.abs((z * 36) % 1 - .5) / 36, s, light='#41424e')
for k in range(6): w_ = (1 - sm(.0016, .0022, turn(-2.6 + k * 1.05 + .20 * np.sign(np.sin(z * 40 + k * 1.7))) * .045)) * (np.sin(z * 21 + k * 2.1) > -.8) * s; b.blend(w_, PL); b.glow(w_, '#ff3fb4')
s = b.part('plate'); b.fill(s, '#383944'); n = b.n[s]; b.blend(sm(.30, .36, n[:, 1] * .8 + n[:, 2] * .3) * .75, '#494b58', s); b.bevel(s, '#aeb2c2', INK, .0010, .8)
s_ = b.part('plate') & lg
for a0, lo, hi in ((.62, .655, .735), (-.62, .610, .720), (.55, .300, .470), (-.60, .330, .450), (1.62, .31, .46), (2.9, .31, .45), (1.85, .62, .73)):
    d_ = turn(a0 + .10 * np.sign(np.sin(z * 55))) * .050; rng = (z > lo) * (z < hi) * s_; b.blend((1 - sm(.0021, .0027, d_)) * rng, INK); w_ = (1 - sm(.0011, .0016, d_)) * rng; b.blend(w_, PL); b.glow(w_, '#ff3fb4')
b.seam(np.minimum(np.abs(z - .690), np.minimum(np.abs(z - .420), np.abs(z - .345))) + 9 * ~lg, s_, light='#8a8d9c')
s = b.part('light'); b.fill(s, '#8d8b93'); n = b.n[s]; b.blend(sm(.40, .46, n[:, 1] * .8 + n[:, 2] * .35) * .8, '#b9b6bb', s); b.bevel(s, '#f1eff2', '#26252e', .0011, .85); v_ = np.abs((z - .700) - np.abs(turn(.03)) * .050) + 9 * (z < .66); b.seam(v_, s, light='#dcdadf', dark='#33323c'); f = fbm(b.p[s] * 46, 2); b.blend(sm(.66, .72, f) * .30, '#5f5d68', s)
s = b.part('core'); b.fill(s, '#22222a'); b.bevel(s, '#7f8290', INK, .0010, .7); metal(b, 'rod'); s = b.part('glow'); b.fill(s, PL); b.blend(sm(.0014, .0028, b.d) * .8 * s, '#ffe2f6'); b.glow(s * 1.0, '#ff3fb4'); s = b.part('cable'); b.fill(s, '#a81f66'); b.seam(np.abs(((z * 70) % 1) - .5) / 70, s, light='#ff86b8', dark='#4d0c2e')
s = b.part('sole'); b.fill(s, '#1d1c23'); b.blend(((z > .0290) & (z < .0350) & s) * 1.0, PL); b.glow(((z > .0290) & (z < .0350) & s) * .6, '#ff3fb4'); b.bevel(s, '#5b5c68', INK, .0009, .6)
b.finish(.42); im = b.image(T + '-leg', OUT, half=False); em = b.image(T + '-leg-glow', OUT, True); put(OBJ['mech'], material('N00_000_03_Leg_00_MECH', im, em))
# ---- hair, face, skin
put(OBJ['hair'], material('N00_000_Hair_00_HAIR', im_)); OBJ['hair'].data.materials[0].use_backface_culling = False
def face_uv(p): # where on the picture a place on her face lies
    me = face.data; mi = next(i for i, m in enumerate(me.materials) if 'Face_00_SKIN' in m.name); best = min(((me.vertices[me.loops[l].vertex_index].co - V(p)).length, l) for f in me.polygons if f.material_index == mi for l in f.loop_indices); l = best[1]; v0 = me.vertices[me.loops[l].vertex_index].co; u = me.uv_layers[0].data[l].uv; return np.array(u), best[0]
def front_face(px, pz): t = bvh(face, sel=None); h = t.ray_cast(V((px, .5, pz)), V((0, -1, 0))); return h[0]
for m in [*face.data.materials, *body.data.materials]:
    q = load_px(STUDIO[m.name]).copy(); k = 'Face_00_SKIN' in m.name; flat = k or 'Body_00' in m.name or 'EyeWhite' in m.name or 'Mouth' in m.name; H, W_ = q.shape[:2]; e = None; yy, xx = np.mgrid[0:H, 0:W_].astype(np.float32)
    if k:
        q = q[..., :3]; q = q if MASKED else face_shadow(q, [OBJ['hair'], OBJ['coat']], above=1.47)
        def uvp(px, pz): u, d = face_uv(front_face(px, pz)); return u * [W_, H]
        a_, b_ = uvp(-.030, 1.440), uvp(-.030, 1.462); u = uvp(-.0545, 1.4475); r = np.hypot(xx - u[0], yy - u[1]) / W_; q = q + (hexc('#2a171b') - q) * (1 - sm(.0024, .0032, r))[..., None] # the mark under her left eye
        L_ = [uvp(px, pz) for px, pz in ((.050, 1.452), (.053, 1.438), (.049, 1.428), (.052, 1.416))] # a fine seam under the eye that was made
        for a_, b_ in zip(L_, L_[1:]): t_ = np.clip(((xx - a_[0]) * (b_ - a_)[0] + (yy - a_[1]) * (b_ - a_)[1]) / max(((b_ - a_) ** 2).sum(), 1), 0, 1); r = np.hypot(xx - a_[0] - t_ * (b_ - a_)[0], yy - a_[1] - t_ * (b_ - a_)[1]) / W_; q = q + (hexc('#8a4a52') - q) * ((1 - sm(.0007, .0014, r)) * .75)[..., None]
        q = q.astype(np.float32)
    if 'EyeIris' in m.name: # her right eye is made: rings of light
        r = np.hypot((xx / W_ - .2520) / .108, (yy / H - (1 - .5080)) / .243); on = (xx < W_ / 2) * (r < .93); c = q[..., :3]; al = q[..., 3] > .3
        c = np.where((on & (r < .93))[..., None], hexc('#a8127c') + (hexc('#f04cc0') - hexc('#a8127c')) * sm(.75, .1, r)[..., None], c)
        for g in (.36, .60, .82): c = c + (hexc('#ffd9f4') - c) * ((1 - sm(.018, .038, np.abs(r - g))) * on)[..., None]
        c = c + (hexc('#ffffff') - c) * ((1 - sm(.13, .19, r)) * on)[..., None]; q[..., :3] = c; e = np.zeros_like(c); e = c * (on * .35)[..., None]; e = save_png(T + '-iris-glow', e.astype(np.float32), OUT)
    set_img(m, save_png(T + '-' + m.name.split('_')[3].lower(), q[..., :3] if flat else q, OUT), not flat, e)
