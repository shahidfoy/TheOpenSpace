# THE NEKOMATA over the wet roofs, and the fires that follow her
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from people import *; from lightning import *; from skies import *
OUT, SIZE, N = args(); begin(); K = person('step', tone=(1.0, .92, 1.08), skip=('CatTail',)); H = K['head']; B = K['hips']
def tails():
    G = Hair(); c = ramp((0, rgb('#0c0814')), (.5, rgb('#1c1030')), (.72, rgb('#5a2ac0')), (.9, rgb('#a86aff')), (1, rgb('#e8d8ff')))
    for s, Q in enumerate(((( -.07, .03, .0), (-.34, .16, .02), (-.60, .08, .04), (-.86, .22, .0), (-.92, .50, -.04), (-.74, .64, -.06)), ((-.07, .0, -.02), (-.32, -.02, -.10), (-.56, -.18, -.14), (-.86, -.20, -.12), (-1.06, .0, -.1), (-1.02, .22, -.1)))):
        C = fine([B + v3(*q) for q in Q], 300); T, U, S_ = frames(C); n = 15000; i = R.integers(0, 292, n); t = i / 299; a = R.uniform(0, 2 * np.pi, n); r = .020 + .018 * np.sin(np.clip(t * 1.15, 0, 1) * np.pi) ** .7; nn = S_[i] * np.cos(a)[:, None] + U[i] * np.sin(a)[:, None]; p = C[i] + nn * r[:, None]; L = (.050 + .045 * sm(.2, .8, t)) * R.uniform(.7, 1.2, n); d = unit(T[i] * 1.0 + nn * .55 + R.normal(size=(n, 3)) * .12); q = np.linspace(0, 1, 6)[None, :, None]; X = p[:, None] + d[:, None] * L[:, None, None] * q + (T[i][:, None] * .35 - A(0, 0, .15)) * L[:, None, None] * q ** 2; G.add(X, (c(t)[:, None] * (.55 + .9 * q)) * R.uniform(.75, 1.2, (n, 1, 1)), .0009); tube(C[::12], lambda t: .019 + .016 * math.sin(min(1, t * 1.15) * math.pi) ** .7, mat('core', rgb('#0c0814'), .9), n=100, name='core')
    G.lay(furmat('tail', .10, .35), name='tail')
tails()
def scarf():
    n = K['neck']; m = silk('scarf', .7); c = lambda t, a: ramp((0, rgb('#c00c24')), (.6, rgb('#e81c34')), (1, rgb('#ff5a30')))(t) * (1 - .5 * sm(.84, .88, np.abs(a)) * sm(.97, .94, np.abs(a)))[:, None] * (1 + .5 * sm(.93, .95, t))[:, None]; u = unit(v3(.25, 1, .2)); e1 = unit(np.cross(u, A(0, 1, 0))); e2 = np.cross(u, e1); a = np.linspace(0, 2 * np.pi, 20); [cloth([n + u * (dz - .005) + (e1 * np.cos(x) + e2 * np.sin(x)) * (.078 + .006 * k) for x in a], .030, m, up=tuple(u), fold=.5, folds=2., seed=k * 2., n=160, m=24, col=lambda t, a: rgb('#d81028') * (1 - .3 * np.abs(a))[:, None]) for k, dz in enumerate((-.022, .018))]
    for dy, L, s in ((.03, 1., 0.), (-.05, .78, 2.)): cloth([n + v3(-.05, .0, -.05), n + v3(-.26 * L, .12 + dy, -.14), n + v3(-.50 * L, .0 + dy, -.18), n + v3(-.78 * L, .18 + dy * 2, -.2), n + v3(-1.10 * L, .04 + dy * 2, -.2)], lambda t: .034 + .062 * t, m, up=(0, -.45, 1), fold=.42, seed=s, col=c, name='scarf')
scarf()
def roof():  # a ridge of fired tiles under her, wet
    t_ = mat('tile', attr=True, rough=.14, coat=1., spec=.7, bump=(30, .35, .004)); O = A(-.1, 0, min(K['leftFoot'][2], K['rightFoot'][2]) - .17); D = unit(A(1, -.16, .06)); W_ = unit(A(.16, 1, 0)); V, F, C = [], [], []; n0 = 0
    def add(P, f, c): nonlocal n0; V.append(P); F.append(f + n0); C.append(c); n0 += len(P)
    for side in (1, -1):
        for row in range(9):
            for i in range(-16, 17):
                n, m = 9, 8; a = np.linspace(0, np.pi, n); l = np.linspace(0, 1, m); aa, ll = np.meshgrid(a, l, indexing='ij'); x = i * .17 + np.cos(aa) * (.050 + .004 * ll); dn = row * .17 + ll * .20 + .06; z = -dn * .62 + np.sin(aa) * .050 + .016 * ll; P = O + D * x[..., None] - W_ * (dn * .80 * side)[..., None] + A(0, 0, 1) * z[..., None]; I_, J_ = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); q = lambda u, v: (u * m + v).ravel(); add(P.reshape(-1, 3), np.stack([q(I_, J_), q(I_ + 1, J_), q(I_ + 1, J_ + 1), q(I_, J_ + 1)], 1), np.tile(rgb('#2c3350') * R.uniform(.6, 1.25), (n * m, 1)) * (.35 + .65 * ll.reshape(-1, 1)))
                a = np.linspace(-1, 1, n); aa, ll = np.meshgrid(a, l, indexing='ij'); x = (i + .5) * .17 + aa * .05; z = -dn[0][None] * .62 * np.ones((n, 1)) + (aa ** 2 - 1) * .022 + .012 * ll; P = O + D * x[..., None] - W_ * (np.broadcast_to(dn[0], (n, m)) * .80 * side)[..., None] + A(0, 0, 1) * z[..., None]; add(P.reshape(-1, 3), np.stack([q(I_, J_), q(I_ + 1, J_), q(I_ + 1, J_ + 1), q(I_, J_ + 1)], 1), np.tile(rgb('#232a44') * R.uniform(.6, 1.2), (n * m, 1)) * (.3 + .7 * ll.reshape(-1, 1)))
    mesh(np.concatenate(V), np.concatenate(F), t_, col=np.concatenate(C), name='tiles')
    for i in range(-9, 10): q = O + D * i * .30 + A(0, 0, .055); tube([q - D * .155, q + D * .15], lambda t: .070 + .012 * (t > .86), t_, n=24, m=30, flat=.9, col=lambda t: np.tile(rgb('#323a5c'), (len(t), 1)) * (.7 + .5 * (t > .86))[:, None], name='ridge')
    for dz, w in ((-.012, .085), (-.045, .10)): tube([O - D * 3 + A(0, 0, dz + .02), O + D * 3 + A(0, 0, dz + .02)], lambda t: w, t_, n=20, m=4, flat=.18, col=lambda t: np.tile(rgb('#262c48'), (len(t), 1)), name='course')
roof()
def town():  # lit windows, far down and far off
    V, F, C = [], [], []; wall = []; r = np.random.default_rng(8)
    for k in range(150):
        y = r.uniform(5, 15); x = r.uniform(-.34, .34) * (y + 4.7); w, h = r.uniform(.35, .9), r.uniform(.5, 2.3) * (.75 + y * .035); z0 = -3.2; top = z0 + 1.7 + h; P = np.array([[x - w / 2, y, z0], [x + w / 2, y, z0], [x + w / 2, y, top], [x - w / 2, y, top]]); wall.append(P); nx, nz = int(w / .055), int((top - z0) / .075); warm = [rgb('#ffb44a'), rgb('#ffd88a'), rgb('#ff5a9a'), rgb('#5ad0ff'), rgb('#b07aff')]; hue = warm[r.choice(5, p=[.4, .3, .1, .1, .1])]
        for i in range(nx):
            for j in range(nz):
                if r.uniform() < .36: a, b = x - w / 2 + (i + .22) / nx * w, z0 + (j + .25) / nz * (top - z0); d, e = .56 / nx * w, .5 / nz * (top - z0); n0 = len(V) * 4; V.append([[a, y - .01, b], [a + d, y - .01, b], [a + d, y - .01, b + e], [a, y - .01, b + e]]); F.append([n0, n0 + 1, n0 + 2, n0 + 3]); C.append(np.tile((hue if r.uniform() < .8 else warm[r.integers(5)]) * r.uniform(.25, 1.3) * (1 - y * .03), (4, 1)))
    mesh(np.concatenate(wall), np.arange(len(wall) * 4).reshape(-1, 4), mat('house', rgb('#0e0a26'), .5), smooth=False); mesh(np.concatenate(V), np.array(F), emit('window', (1, 1, 1), 2.2, True), smooth=False, col=np.concatenate(C))
town()
def moon(n=1000):
    u, v = grid(n); x, y = (u - .5) * 2.5, (v - .5) * 2.5; r = np.hypot(x, y); z = np.sqrt(np.clip(1 - r * r, 0, 1)); p = np.stack([x, y, z], -1); f = fbm(p * 1.7 + 4, 6); g = fbm(p * 6 + 2, 6); c = rgb('#ffeec4') * (.94 - .46 * sm(-.05, .35, f) + .14 * g)[..., None]; q = p * 5.5; d1, _, w = voro(q); rr = .16 + .14 * np.abs(w); ring = np.exp(-((d1 - rr) / .035) ** 2) - .45 * sm(rr, rr * .5, d1); c = c * (1 + .16 * ring * (np.abs(w) > .45))[..., None]; c = c * (.72 + .38 * z ** .5)[..., None]; a = sm(1.0, .992, r); h = np.exp(-np.maximum(r - 1, 0) * 7) * .55 * sm(1.25, 1.0, r); return np.concatenate([c * a[..., None] * 1.05 + (rgb('#b8a0ff') * 1.1) * (1 - a)[..., None], np.maximum(a, h)[..., None]], -1)
def sky():
    n = 800; c = gradient(n, (0, '#8a4ac8', .8), (.3, '#4a2aa0', .7), (.65, '#1c1256', .6), (1, '#080628', .55)); s = np.random.default_rng(3).uniform(size=(n, n)) > .9988; c = c + (s * R.uniform(.2, 1.6, (n, n)))[..., None] * sm(.35, .7, grid(n)[1])[..., None]; sheet('sky', c, (0, 20, 2.2), (17, 14)); sheet('moon', moon(), (-1.55, 18.5, 2.75), (7.6, 7.6)); sheet('c', clouds(n, 91, -.02, '#b890ff', '#2a1660', 6, 3.4, soft=.3, top=.8, edge='#fff0d8'), (0, 17.5, 2.6), (17, 5)); m = clouds(n, 94, .02, '#a070f0', '#3a1c80', 5, 1.5, soft=.5, top=.6); m[..., 3] *= .6; sheet('haze', m, (0, 4.2, -.6), (11, 2.6))
sky()
def fires():
    for i, (x, y, z, s) in enumerate(((-.86, .5, .34, .52), (-.30, .8, 1.50, .40), (.84, .4, .62, .50), (.62, -.35, .16, .36), (-.50, -.5, .10, .38), (.92, 1.2, 1.50, .40))): p = A(x, y, z); sheet(f'f{i}', flame(i + 2), p, (s * .9, s), roty(.35 * (-1 if i % 2 else .6)), 1.1); light('POINT', p + A(0, -.1, -s * .15), (0, 0, 0), rgb('#4ab8ff'), 7 * s, .1)
fires(); motes(240, (-1.3, -1.4, 0), (1.3, 1.4, 2.2), np.stack([rgb('#7ae0ff'), rgb('#b08aff')]), (.0010, .0032), 7, (-.02, 0, .01), 'spark')
world(rgb('#3a2e80'), .34); light('AREA', (2.4, -3.2, 2.6), H, rgb('#fff0f4'), 92, .9); light('AREA', (-1.8, 2.6, 2.6), (0, 0, .8), rgb('#ffe6c0'), 260, 1.1); light('AREA', (2.2, 1.5, .8), (0, 0, .8), rgb('#8a5aff'), 130, .8); light('AREA', (-2.4, -2.2, .6), (0, 0, .7), rgb('#4aa8ff'), 34, 1.2)
camera((.10, -4.7, .78), (.0, 0, .86), 22.5, .05, H, 11); render(OUT, SIZE, N)
