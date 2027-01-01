# GENBU, the tortoise that carries an island, half asleep in a warm lake at sunset
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; from skies import *
OUT, SIZE, N = args(); begin(); YAW = rotz(-1.06); W = lambda p: np.asarray(p, float) @ YAW.T  # (its own front is +x)
SK, SKD, BEL, MOSS, GRASS = rgb('#5f9c86'), rgb('#1d4a4c'), rgb('#e0d6a0'), rgb('#4f8f2e'), rgb('#7fb83a')
# ---- the shell: horn plates with their rings of growth, a rim of smaller ones, moss where it is flat
RX = A(1.32, 1.06, .92); cells = np.array([[math.sin(r * 1.5) * math.cos(a), math.sin(r * 1.5) * math.sin(a), math.cos(r * 1.5)] for a, r in [(0, 0), *[(i * math.pi / 3, .36) for i in range(6)], *[(i * math.pi / 6 + .26, .70) for i in range(12)]]])
def shell(d, fine=True):  # d: directions → where the shell is, its colour, how near a groove
    k = np.sort(d @ cells.T, -1); e = (k[..., -1] - k[..., -2]); el = d[..., 2]; rim = sm(.30, .20, el); an = np.arctan2(d[..., 1], d[..., 0]); se = np.abs((an / (2 * math.pi) * 22) % 1 - .5) * 2; er = np.minimum((1 - se) * .10, np.abs(el - .25) * .45 + .0); e = np.where(rim > .5, er, np.minimum(e, np.abs(el - .25) * .45)); wob = e + .010 * noise(d * 9) + .004 * noise(d * 30)
    up = sm(.006, .045, wob) ** .6; rings = np.sin(wob * 150 + (.5 * noise(d * 5))) * sm(.02, .05, wob) * .0060; s = 1 + .125 * up + rings + .018 * fbm(d * 7, 4) + .05 * sm(.12, .3, wob) * (rim < .5) + .13 * rim * sm(-.1, .2, el) - .10 * sm(.06, -.12, el); P = d * RX * s[..., None]
    c = rgb('#0a1a24') + (rgb('#1f5a58') - rgb('#0a1a24')) * (up ** 2)[..., None]; c = c + (rgb('#6ab08c') - c) * (sm(.05, .24, wob) * .55)[..., None]; c = c * (.72 + .45 * sm(-.004, .004, rings))[..., None] * (.85 + .5 * fbm(d * 18, 4))[..., None]; return P, np.clip(c, .004, 1), wob
n, m = 1700, 640; a = np.linspace(0, 2 * np.pi, n, endpoint=False)[None]; t = np.linspace(.0, 1.78, m)[:, None]; d = np.stack(np.broadcast_arrays(np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.cos(t)), -1).reshape(-1, 3); P, c, wob = shell(d); i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij'); q = lambda x, y: (x * n + y % n).ravel(); UP = A(0, 0, .20)
mo = sm(.10, .44, fbm(d * 3.1 + 4, 4) + .9 * (d[:, 2] - .80)); mesh(W(P + UP), np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], 1), mat('shell', attr=True, rough=.42, coat=.25, bump=(34, .35, .02)), col=c + (MOSS * .35 - c) * (mo * .8)[:, None], name='shell')
SH = bpy.data.objects['shell']; a_ = SH.data.attributes.new('vein', 'FLOAT', 'POINT'); a_.data.foreach_set('value', (sm(.0085, .002, wob) * (1 - mo) * sm(-.25, .0, d[:, 2]) * np.clip(.75 + .7 * fbm(d * 4, 3), .15, 1.3)).astype(np.float32)); N_ = SH.data.materials[0].node_tree; b_ = next(q for q in N_.nodes if q.type == 'BSDF_PRINCIPLED'); t_ = N_.nodes.new('ShaderNodeAttribute'); t_.attribute_name = 'vein'; k_ = N_.nodes.new('ShaderNodeMath'); k_.operation = 'MULTIPLY'; k_.inputs[1].default_value = 5; N_.links.new(t_.outputs['Fac'], k_.inputs[0]); N_.links.new(k_.outputs[0], b_.inputs['Emission Strength']); b_.inputs['Emission Color'].default_value = (*rgb('#ffb040'), 1)  # (gold light in the grooves)
fm = furmat(rough=.5)
def moss():
    k = 90000; d = unit(R.normal(size=(k, 3))); d[:, 2] = np.abs(d[:, 2]); w = sm(.12, .44, fbm(d * 3.1 + 4, 4) + .9 * (d[:, 2] - .80)); d = d[(w > R.uniform(0, 1, k)) & (d[:, 2] > .12)]; P, _, wb = shell(d); nn = unit(d / RX); c = MOSS + (rgb('#a8cc48') - MOSS) * (R.uniform(0, 1, len(d)) ** 2 * .8)[:, None]; c = c * (.6 + .4 * sm(.0, .05, wb))[:, None]; grow(W(P + UP), W(nn), W(R.normal(size=(len(d), 3)) + A(0, 0, -.9)), .035 * R.uniform(.5, 1.4, len(d)), c, fm, k=9, spread=.016, w=.0016, lift=.55, clump=.35, curl=.6, seg=5)
moss()
# ---- skin: scales that swell and crack, from a form
def scaled(f, size, deep=.012, bare=None):
    def g(p):  # (the scales only near the skin: that is where the time goes)
        o = np.array(f(p)); k = np.abs(o) < .05; q = p[k]
        if len(q): d1, d2, _ = voro(q / size + .25 * noise(q * 6)[..., None]); o[k] -= deep * (1 if bare is None else 1 - bare(q)) * (sm(.0, .30, d2 - d1) ** .7) + .004 * fbm(q * 14, 3)
        return o
    return g
def hide(f, p, size, pale):
    d1, d2, w = voro(p / size + .25 * noise(p * 6)[..., None]); e = sm(.02, .26, d2 - d1)[..., None]; c = SKD * .6 + (SK * (1 + .22 * w[..., None]) - SKD * .6) * e; c = c + (rgb('#b8cc88') - c) * (sm(.30, .0, d1) * .45)[..., None]; c = c + (BEL * (.45 + .55 * e) - c) * pale(p)[..., None]; return np.clip(c * (.85 + .35 * fbm(p * 5, 3))[..., None], .004, 1)
sk = mat('hide', attr=True, rough=.48, coat=.18, bump=(70, .3, .008), sss=.0)
# the neck and the head: a long skull, a hooked beak, heavy brows, one eye half open
HP = A(1.96, -.04, 1.16); HM = rotz(.10) @ roty(.20) * 1.12
nk = chain([(.95, 0, .36), (1.42, .0, .36), (1.72, -.02, .74), (1.88, -.04, 1.06)], [.40, .35, .27, .23], .10)
two = lambda f: (lambda p: np.minimum(f(p), f(p * A(1, -1, 1))))
beak = join(.05, limb((.30, 0, -.01), (.52, 0, -.055), .150, .105), limb((.52, 0, -.05), (.635, 0, -.160), .085, .022), limb((.22, 0, .07), (.50, 0, .025), .06, .035))
skull = join(.06, ball((0, 0, .03), (.33, .255, .205)), limb((.12, 0, 0), (.34, 0, -.02), .20, .155), beak, two(limb((.0, .175, .135), (.37, .105, .095), .066, .040)), two(ball((-.06, .18, -.07), (.17, .10, .13))), limb((.0, 0, -.15), (.46, 0, -.205), .135, .060))
skull = less(.010, skull, lambda p: np.maximum(np.abs(p[..., 2] + .145 + .035 * np.sin(p[..., 0] * 9) + .16 * np.clip(.20 - p[..., 0], 0, 1) * -1) - .008, .06 - p[..., 0]), two(ball((.285, .165, .030), (.092, .070, .066))), two(ball((.585, .042, .0), .014)))
horn = [two(chain([(-.06, .13, .19), (-.24, .20, .30), (-.44, .22, .33), (-.58, .20, .42)], [.060, .046, .030, .006], .02)), two(chain([(-.14, .20, .06), (-.30, .29, .10), (-.42, .32, .18)], [.045, .030, .005], .02))]
crest = [limb((.20 - i * .12, 0, .20 + .015 * (i == 1)), (.13 - i * .14, 0, .27 + .02 * math.sin(i)), .045, .010) for i in range(4)] + horn
hd = moved(join(.03, skull, *crest), HP, HM / 1.12, 1.12); bare = lambda p: np.clip(sm(.33, .42, hl(p)[..., 0]) + sm(.215, .25, hl(p)[..., 2]), 0, 1); hl = lambda p: (p - HP) @ HM / 1.2544; hn = scaled(join(.09, nk, hd), .042, .0075, bare)
P, F = skin(lambda p: join(.05, hn)(p), (.8, -.62, -.15), (2.85, .62, 1.85), 340); hl = lambda p: (p - HP) @ HM / 1.2544
pale = lambda p: np.clip(sm(-.12, -.20, hl(p)[..., 2]) * sm(-.3, .0, hl(p)[..., 0]) * .6 + sm(.9, .3, p[..., 2]) * sm(.05, .30, (p[..., 0] - 1.2) * .5 - (p[..., 2] - .45) * .5), 0, 1)
hc = hide(None, P, .042, pale); bq = bare(P)[:, None]; hp_ = hl(P); hornc = rgb('#2c2620') + (rgb('#e8cf98') - rgb('#2c2620')) * np.clip(.62 + .35 * fbm(hp_ * A(5, 30, 30), 4) + .4 * sm(.42, .66, hp_[:, 0]) + 1.2 * sm(-.25, -.55, hp_[:, 0]), 0, 1)[:, None]; hc = hc + (hornc - hc) * bq; lips = np.abs(hp_[:, 2] + .145 + .035 * np.sin(hp_[:, 0] * 9)) < .012
hc = np.where((lips & (hp_[:, 0] > .1))[:, None], hc * .25, hc); mesh(W(P), F, sk, col=hc, name='head')
def eyes():
    for s in (1, -1):
        c = A(.285, s * .136, .032); pP, pF = skin(ball(c, .074), c - .085, c + .085, 60); q = (pP - c) / .074; f = unit(A(.80, s * .85, .0)); e = np.arccos(np.clip(q @ f, -1, 1)); C = rgb('#ffb41e') + (rgb('#c8480c') - rgb('#ffb41e')) * sm(.30, .62, e)[:, None]; C = C * (1 - sm(.62, .74, e))[:, None] + .004; pu = np.hypot((q - f)[:, 0] * 2.6, (q - f)[:, 2] * .9); C = C * (1 - .97 * sm(.30, .22, pu))[:, None]; mesh(W(pP @ HM.T + HP), pF, mat('eye', attr='glow', rough=.08, coat=1, ek=2.4), col=C)
        lid = less(.004, ball(c, .084), lambda p, c=c: p[..., 2] - c[2] - .018 + .22 * (p[..., 0] - c[0])); lP, lF = skin(moved(lid, (0, 0, 0)), c - .1, c + .1, 60); mesh(W(lP @ HM.T + HP), lF, mat('lid', rgb('#3c7468'), .5, bump=(90, .4, .006)))
eyes()
def beard():
    k = 900; k = 420; x = R.uniform(.06, .36, k); y = R.normal(size=k) * .035; Q = np.stack([x, y, -.262 + .0 * x], 1) @ HM.T + HP; wh = rgb('#f6fbf4', .95); grow(W(Q), W(np.repeat(A(0, 0, -1)[None], k, 0)), W(np.stack([-.25 + 0 * x, y * 2, -1 + 0 * x], 1)), (.10 + .26 * sm(.18, .0, np.abs(x - .22))) * R.uniform(.55, 1.15, k), np.repeat(wh[None], k, 0), fm, k=26, spread=.016, w=.0016, lift=.9, clump=.86, curl=.9, drop=.1, seg=10)
    for s in (1, -1):
        tube([W(HP + HM @ A(*v)) for v in ((.50, s * .10, -.05), (.60, s * .24, -.10), (.50, s * .36, -.26), (.44, s * .40, -.44), (.50, s * .50, -.58), (.46, s * .60, -.66))], lambda t: .013 * (1 - t) + .002, mat('wsk', rgb('#f2e8c8'), .4), n=60)
beard()
# ---- the legs, wading; claws
def legs():
    for s, x0, r in ((-1, .80, 1), (1, .80, 1), (-1, -.78, .95)):
        f = chain([(x0, s * .62, .34), (x0 + .18, s * 1.02, .30), (x0 + .30, s * 1.16, -.05), (x0 + .36, s * 1.20, -.3)], [.33 * r, .30 * r, .25 * r, .27 * r], .08); P, F = skin(scaled(f, .060, .010), (x0 - .45, min(s * .3, s * 1.6), -.35), (x0 + .8, max(s * .3, s * 1.6), .75), 190); mesh(W(P), F, sk, col=hide(None, P, .060, lambda p: 0 * p[..., 0]), name='leg')
legs()
# ---- the island: rock with turf on it, steps to a shrine, pines, a cherry in flower
ROCK = lambda p: join(.10, ball((-.05, 0, 1.13), (.74, .58, .20)), ball((-.32, .10, 1.28), (.40, .36, .26)), ball((-.46, .20, 1.50), (.22, .22, .24)), ball((.34, -.12, 1.18), (.34, .30, .16)))(p) + .055 * fbm(p * 4.2, 5) + .030 * np.abs(noise(p * A(9, 9, 2.5))) - .01
P, F = skin(ROCK, (-1.0, -.85, .85), (.9, .85, 1.95), 260); g = grad(ROCK, P, .008); tu = sm(.50, .78, g[:, 2] + .18 * noise(P * 9)); c = rgb('#8a7f8c') * (.55 + .6 * np.clip(.5 + .7 * fbm(P * A(8, 8, 3), 5), 0, 1))[:, None]; c = c + (GRASS * .4 - c) * tu[:, None]; mesh(W(P), F, mat('rock', attr=True, rough=.85, bump=(40, .6, .02)), col=c, name='rock')
def turf():
    Q = seeds(P, F, 26000, lambda p: 1.); g = grad(ROCK, Q, .008); k = g[:, 2] + .18 * noise(Q * 9) > .62; Q = Q[k]; c = GRASS + (rgb('#d4dc5a') - GRASS) * (R.uniform(0, 1, len(Q)) ** 2)[:, None]; c = c * np.clip(.75 + .5 * noise(Q * 6), .4, 1.2)[:, None]; grow(W(Q), W(g[k]), W(R.normal(size=(len(Q), 3))), .035 * R.uniform(.6, 1.6, len(Q)), c, fm, k=8, spread=.012, w=.0017, lift=.8, clump=.2, curl=.7, seg=5)
turf(); bark = mat('bark', rgb('#5a3a2c'), .85, bump=(30, .9, .03))
def pad(o, r, col, L=.07, k=900, w=.0021, flat=.42):  # a cushion of needles
    d = unit(R.normal(size=(k, 3))); d[:, 2] = np.where(d[:, 2] < -.25, -d[:, 2], d[:, 2]); q = o + d * A(r, r * .9, r * flat) * (R.uniform(.55, 1, k) ** .4)[:, None]; c = col * (.42 + .75 * sm(-.2, .9, d[:, 2]))[:, None] + rgb('#ffcf7a') * (.10 * sm(.4, 1, d[:, 2]))[:, None]; grow(W(q), W(d), W(d + A(0, 0, .7)), L * R.uniform(.7, 1.2, k), c, fm, k=14, spread=.006, w=w, lift=.55, clump=-1.6, curl=.15, seg=4)
def pine(o, s, lean, seed):
    o = A(*o); T = [o, o + A(lean * .20, .02, .16) * s, o + A(lean * .06, .05, .34) * s, o + A(lean * .30, .02, .52) * s, o + A(lean * .24, 0, .66) * s]; tube([W(v) for v in T], lambda t: .040 * s * (1 - .7 * t), bark, n=60, m=14)
    for i, (x, y, z, r) in enumerate(((.30, .0, .72, .17), (.02, .12, .60, .15), (.52, -.05, .56, .16), (-.16, -.05, .44, .17), (.42, .10, .36, .15), (-.02, -.18, .33, .13))): e = o + A(lean * x, y, z) * s; b = T[min(4, int(z * 6))]; tube([W(b), W((b + e) / 2 + A(0, 0, -.02) * s), W(e - A(0, 0, .03) * s)], .011 * s, bark, n=14, m=8); pad(e, r * s, rgb('#2f8048'), .06 * s, 800)
pine((-.46, .16, 1.66), 1.05, 1, 1); pine((.44, -.22, 1.26), .72, 1, 2); pine((-.72, -.20, 1.22), .74, -1, 3)
def cherry(o, s):
    o = A(*o); T = [o, o + A(.04, -.02, .16) * s, o + A(-.03, -.04, .30) * s]; tube([W(v) for v in T], lambda t: .045 * s * (1 - .4 * t), bark, n=40, m=14)
    for i in range(13):
        a = i * 2.4; r = .30 * math.sqrt((i + .5) / 13); e = o + A(math.cos(a) * r, math.sin(a) * r, .50 - r * .45 + .03 * math.sin(i * 5)) * s; tube([W(T[2]), W((T[2] + e) / 2 + A(0, 0, -.03) * s), W(e)], .010 * s, bark, n=14, m=8); k = 520; d = unit(R.normal(size=(k, 3))); q = e + d * (.135 * s * R.uniform(.3, 1, k) ** .5)[:, None]; c = rgb('#ff9cc0') + (rgb('#fff0f4') - rgb('#ff9cc0')) * np.clip(.25 + .5 * d[:, 2] + .4 * R.uniform(-1, 1, k), 0, 1)[:, None]; grow(W(q), W(d), W(R.normal(size=(k, 3))), .020 * s, c * (.6 + .4 * sm(-.8, .5, d[:, 2]))[:, None], fm, k=5, spread=.010 * s, w=.0062 * s, lift=.6, clump=-.5, curl=.1, seg=3)
cherry((.10, -.42, 1.22), .92)
def box(c, s, m, r=0, z0=0): X = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]) * A(*s) @ rotz(r).T + A(*c); o = mesh(W(X), [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], m, smooth=False); b = o.modifiers.new('b', 'BEVEL'); b.width = min(s) * .12; b.segments = 2; return o
red, wood, slate, gold, glow = mat('red', rgb('#d8331c'), .45, coat=.3), mat('wood', rgb('#7a4428'), .6, bump=(30, .3, .01)), mat('slate', rgb('#2c4a5c'), .45, bump=(60, .4, .008)), mat('gold', rgb('#ffc24a'), .25, metal=1), emit('glow', rgb('#ffb04a'), 5)
def shrine(o, s, tiers=3):  # a little tower with swept eaves, its windows lit
    o = A(*o); z = 0
    for i in range(tiers):
        w = (.20 - .035 * i) * s; h = .105 * s; box(o + A(0, 0, z + h / 2), (w, w, h), glow); [box(o + A(x * w / 2, y * w / 2, z + h / 2), (.016 * s, .016 * s, h), red) for x in (-1, 0, 1) for y in (-1, 0, 1) if x or y]; [box(o + A(0, 0, z + k * h), (w * 1.1, w * 1.1, .012 * s), red) for k in (.08, .55, .95)]; z += h; e = w * 1.05; k = 25; u, v = np.meshgrid(np.linspace(-1, 1, k), np.linspace(-1, 1, k), indexing='ij'); m_ = np.maximum(np.abs(u), np.abs(v)); cor = np.abs(u * v) / np.maximum(m_, .01); X = np.stack([u * e, v * e, z + .085 * s * (1 - m_) ** 1.0 * .95 + .030 * s * (cor ** 3) * m_ ** 4 - .012 * s * np.sin(m_ * 3.1)], -1).reshape(-1, 3); ii, jj = np.meshgrid(np.arange(k - 1), np.arange(k - 1), indexing='ij'); q = lambda a, b: (a * k + b).ravel(); ob = mesh(W(X + o), np.stack([q(ii, jj), q(ii + 1, jj), q(ii + 1, jj + 1), q(ii, jj + 1)], 1), slate, smooth=False); md = ob.modifiers.new('s', 'SOLIDIFY'); md.thickness = .012 * s
        for r in range(-5, 6): [tube([W(o + M @ A(r / 5 * e * .98 * f, e * f, z + .085 * s * (1 - f) * .95 + .004 * s + .03 * s * abs(r / 5) ** 3 * f ** 4)) for f in (max(.12, abs(r / 5) * .999), .6 if abs(r) < 3 else .9, 1.0)], .0055 * s, slate, n=8, m=6) for M in (np.eye(3), rotz(math.pi / 2), rotz(math.pi), rotz(-math.pi / 2)) if abs(r) < 5]
        z += .055 * s
    tube([W(o + A(0, 0, z)), W(o + A(0, 0, z + .17 * s))], lambda t: .010 * s * (1 - t * .7), gold, n=8); [mesh(*[lambda q: q][0]((lambda X, Y: (W(X), Y))(*skin(ball(o + A(0, 0, z + k * s), .016 * s), o + A(-.03, -.03, z + k * s - .03), o + A(.03, .03, z + k * s + .03), 16))), gold) for k in (.06, .10, .14)]
shrine((-.14, .0, 1.34), 1.35)
def torii(o, s, r): o = A(*o); M = rotz(r); [tube([W(o + M @ A(0, y * .125 * s, -.05 * s)), W(o + M @ A(0, y * .112 * s, .27 * s))], .014 * s, red, n=6, m=16) for y in (-1, 1)]; box(o + A(0, 0, .215 * s), (.02 * s, .29 * s, .022 * s), red, r); tube([W(o + M @ A(0, y, .285 * s + 1.1 * y * y / s)) for y in np.linspace(-.20, .20, 7) * s], .018 * s, red, n=20, m=8); tube([W(o + M @ A(0, y, .309 * s + 1.1 * y * y / s)) for y in np.linspace(-.215, .215, 7) * s], .012 * s, mat('blk', rgb('#201420'), .5), n=20, m=8); box(o + A(0, 0, .25 * s), (.018 * s, .04 * s, .045 * s), gold, r)
torii((.48, -.02, 1.24), .95, -.1); [box((.44 - i * .055, -.01, 1.235 + i * .020), (.06, .15, .03), mat('step', rgb('#b0a8a8'), .8), -.05) for i in range(6)]
# ---- the lake, with the sky in it
def lake():
    m_ = mat('lake', rgb('#0d3a48'), .05, spec=.8); N_ = m_.node_tree; b = next(n for n in N_.nodes if n.type == 'BSDF_PRINCIPLED'); co = N_.nodes.new('ShaderNodeTexCoord'); mp = N_.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.1, 2.6, 1); N_.links.new(co.outputs['Object'], mp.inputs[0]); last = None
    for sc, st, ds in ((2.2, .55, .10), (9, .40, .022), (34, .22, .006)): t = N_.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = sc; t.inputs['Detail'].default_value = 4; N_.links.new(mp.outputs[0], t.inputs['Vector']); u = N_.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = st; u.inputs['Distance'].default_value = ds; N_.links.new(t.outputs[0], u.inputs['Height']); last and N_.links.new(last.outputs[0], u.inputs['Normal']); last = u
    N_.links.new(last.outputs[0], b.inputs['Normal']); mesh([[-40, -9, 0], [40, -9, 0], [40, 40, 0], [-40, 40, 0]], [[0, 1, 2, 3]], m_, smooth=False, name='lake')
    def ring(c, r, seed, e=1.0, w=.10):  # foam where something stands in the water
        a = np.linspace(0, 2 * np.pi, 400, endpoint=False); k = 9000; a = R.uniform(0, 6.283, k); q = R.exponential(.35, k) * w * 2; rr = r + q + .05 * noise(np.stack([np.cos(a) * 3, np.sin(a) * 3, 0 * a + seed], 1)); Q = A(*c) + np.stack([np.cos(a) * rr, np.sin(a) * rr * e, 0 * a + .004], 1); keep = noise(W(Q) * 9 + seed) > -.3 + q; Q = Q[keep]; T_ = np.stack([-np.sin(a[keep]), np.cos(a[keep]) * e, 0 * a[keep]], 1); L = R.uniform(.02, .09, len(Q)); t = np.linspace(-.5, .5, 4)[None, :, None]; hair(W((Q[:, None] + T_[:, None] * L[:, None, None] * t).reshape(-1, 3)), len(Q), 4, np.repeat(rgb('#fff6ee')[None], len(Q), 0), furmat('foam', .25), .0035, name='foam')
    ring((0, 0, 0), 1.30, 1, .86); ring((1.14, -1.18, 0), .27, 2); ring((1.14, 1.18, 0), .27, 3); ring((-.44, -1.18, 0), .27, 4); ring((1.33, 0, 0), .40, 5)
lake()
def sky():
    n = 1300; u, v = grid(n); c = gradient(n, (0, '#ffb070', 1.1), (.20, '#ff9a6a', 1.), (.42, '#e8708c', .9), (.70, '#7a58b4', .8), (1, '#2c3a8c', .7)); d = np.hypot(u - .70, v - .36); c = c + rgb('#ffd890', 1.3) * (np.exp(-(d / .16) ** 2))[..., None]; c = c + (rgb('#fff6d0', 2.4) - c) * sm(.050, .046, d)[..., None]; sheet('sky', c, (0, 30, 8), (34, 26))
    sheet('c1', clouds(n, 1, .02, '#ffc49c', '#b06a98', 5, 4.0, lx=.10, top=.80, edge='#ffe6b0'), (0, 28, 8.2), (36, 15)); sheet('c2', clouds(n, 4, .03, '#ffdcb8', '#c87890', 6, 2.6, lx=.10, top=.66, edge='#fff0c8'), (0, 26, 4.6), (32, 8.4))
    sheet('h1', hills(n, 3, 2.6, .52, .66, '#ffa890', '#7a62a8', '#ffc4a8', 1, .30), (0, 25, 3.3), (32, 9)); sheet('h2', hills(n, 8, 4.4, .46, .46, '#d87878', '#5c468e', '#ffa080', 1), (0, 22, 1.7), (30, 5)); sheet('m1', clouds(n, 7, -.02, '#ffe8d0', '#f0a098', 7, 1.4, soft=.3, top=.5), (0, 20, .85), (28, 2.4)); sheet('h3', hills(n, 12, 6.0, .42, .42, '#8a5a7c', '#332e62', '#e88880', 1), (-1, 18, .8), (28, 2.8)); sheet('m2', clouds(n, 9, -.04, '#fff4e4', '#f8b8a8', 8, 1.3, soft=.35, top=.45), (0, 7, .25), (18, 1.2)); m3 = clouds(n, 5, -.06, '#fff8ec', '#f0b8b0', 6, 1.3, soft=.4, top=.45); m3[..., 3] *= .7; sheet('m3', m3, (0, -2.6, -.02), (8, .8))
sky()
def petals():
    pm = mat('petal', rgb('#ffb8cc'), .5, emit=rgb('#ff9cba'), ek=.25)
    for i in range(38): u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(-1, 1, 6), indexing='ij'); w = np.sin(np.pi * u ** .8) * .5; X = np.stack([(u - .5), w * v, .3 * (v * w) ** 2 + .25 * (u - .5) ** 2], -1).reshape(-1, 3) * R.uniform(.035, .06); ii, jj = np.meshgrid(np.arange(8), np.arange(5), indexing='ij'); q = lambda a, b: (a * 6 + b).ravel(); o = mesh(X, np.stack([q(ii, jj), q(ii + 1, jj), q(ii + 1, jj + 1), q(ii, jj + 1)], 1), pm); o.location = (R.uniform(-2.2, 2.2), R.uniform(-3, .5), R.uniform(.1, 2.9)); o.rotation_euler = R.uniform(0, 6.28, 3)
petals()
world(rgb('#a080c0'), .55); light('SUN', (5.5, 9, 5), (0, 0, .6), rgb('#ffb070'), 4.2, .03); light('SUN', (4.5, -8, 5), (0, 0, .6), rgb('#ffe8d4'), 3.6, .10); light('AREA', (-5, -3, 2.5), (0, 0, .8), rgb('#7a8cff'), 160, 3)
FACE = os.environ.get('FACE'); camera((.55, -9.2, 1.05), (1.10, 0, 1.02) if FACE else (.14, 0, 1.06), 8 if FACE else 21.5, .02); render(OUT, SIZE, N)
