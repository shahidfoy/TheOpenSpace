# RAIJIN, goddess of thunder, over her own storm: her hair white and lifted by it, a cloak of midnight, gold where she is armed
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from people import *; from lightning import *; from skies import *
OUT, SIZE, N = args(); begin(); K = person('straw', tone=(1.75, 1.62, 1.6), face=.55); H = K['head']; GD = mat('gold', rgb('#e8b040'), .22, metal=1, bump=(40, .25, .004))
for m in bpy.data.materials:  # (her eyes are lit from within: nearly white, the iris a ring of pale light)
    if 'EyeIris' in m.name or 'EyeHighlight' in m.name: nt = m.node_tree; o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*rgb('#8fd0ff' if 'Iris' in m.name else '#ffffff'), 1); e.inputs[1].default_value = 1.5; x = next((n for n in nt.nodes if n.type == 'MIX_SHADER' and o.inputs[0].links[0].from_node == n), None); nt.links.new(e.outputs[0], x.inputs[2] if x else o.inputs[0])
def brows():  # the game's are white on white hair; these are dark, and firm: low at the nose, rising outward
    bpy.context.view_layer.update(); hid = []
    for o in bpy.data.objects:
        if o.type == 'MESH' and any('FaceBrow' in m.name for m in o.data.materials if m): o.hide_render = True
    I = [np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in bpy.data.objects if o.type == 'MESH' and any('EyeIris' in m.name for m in o.data.materials if m)]; V = np.concatenate(I); mid = V[:, 0].mean(); F_ = [o for o in bpy.data.objects if o.type == 'MESH' and any('Face_00_SKIN' in m.name for m in o.data.materials if m)][0]
    for s in (-1, 1):
        e = V[(V[:, 0] - mid) * s > 0]; c = e.mean(0); h = np.ptp(e[:, 2]); P = []
        for t in np.linspace(0, 1, 9):
            x = c[0] + s * h * (-.62 + 1.55 * t); z = c[2] + h * (.74 + .50 * t - .34 * t ** 3); ok, p, n, _ = F_.ray_cast(Vector((x, -2.5, z)), Vector((0, 1, 0)))
            if ok: P.append(A(*p) + A(0, -.0012, 0))
        print('BROW', s, len(P), c.round(3), round(float(h), 4)); tube(P, lambda t: .0024 * math.sin(.55 + 2.4 * t) + .0003, mat('browline', rgb('#1c2038'), .6), n=60, m=10, name='brow')
brows()
def arms():  # fuller forearms and wrists than the game gives her, and fitted bracers of gold on them
    L = [o for o in bpy.data.objects if o.type == 'MESH']
    for s in ('left', 'right'):
        el, wr, pm = K[s + 'LowerArm'], K[s + 'Hand'], K[s + 'Palm']; d = wr - el; l = np.linalg.norm(d); d = d / l; near = []
        for o in L:
            n = len(o.data.vertices); V = np.empty(n * 3); o.data.vertices.foreach_get('co', V); V = V.reshape(-1, 3); q = V - el; t = q @ d / l; ax = el + d * (t * l)[:, None]; r = np.linalg.norm(V - ax, axis=1); on = (r < .055) & (t > -.1) & (t < 1.5)
            if not on.any(): continue
            k = 1 + .38 * np.exp(-((t - .98) / (np.where(t < .98, .40, .17))) ** 2) + .10 * np.exp(-((t - .35) / .3) ** 2); w = on * sm(.055, .042, r); V = V + (V - ax) * ((k - 1) * w)[:, None]; o.data.vertices.foreach_set('co', V.ravel()); o.data.update(); near += [(a, b) for a, b in zip(t[on], r[on] * k[on])]
        N_ = np.array(near); at = lambda t: max(.016, np.percentile(N_[np.argsort(np.abs(N_[:, 0] - t))[:14]][:, 1], 85)); prof = [(t, at(t)) for t in (.52, .62, .72, .82, .92)]; print('ARM', s, [(t, round(float(r), 4)) for t, r in prof]); rr = lambda t: float(np.interp(t, [p[0] for p in prof], [p[1] for p in prof]))
        u = unit(np.cross(d, A(0, 1, 0))); v = np.cross(d, u); ring = np.linspace(0, 2 * np.pi, 49)
        tube([el + d * l * t for t in np.linspace(.54, .93, 9)], lambda x: rr(.54 + .39 * x) + .0035 + .0028 * (abs(x - .5) * 2) ** 3, GD, n=90, m=40, ridge=lambda t, a: 1 + .030 * np.sin(a * 2 + t * 26) ** 8 + .0 * t, name='bracer')
        for t, w in ((.54, .0052), (.735, .0036), (.93, .0052)): tube([el + d * l * t + (u * math.cos(a) + v * math.sin(a)) * (rr(t) + .0055) for a in ring], lambda x, w=w: w, GD, n=160, m=12, name='bracer')
        g = el + d * l * .735; n = unit(A(0, -1, 0) - d * (A(0, -1, 0) @ d)); g = g + n * (rr(.735) + .006); P, F = skin(ball(tuple(g), (.012, .009, .012)), g - .03, g + .03, 40); mesh(P, F, mat('gem3', rgb('#0722a0'), .05, coat=1, emit=rgb('#0a3cff'), ek=.06), name='bracer')
arms()
def hair():  # a long mane: every lock grows from her scalp, leaves it the way it grows, and is then taken by the wind. Broad blades that narrow to a point
    C0 = H + A(0, .025, .085); tones = [ramp((0, rgb('#18225e')), (.3, rgb('#33479c')), (1, rgb('#4a66c4'))), ramp((0, rgb('#4a5cae')), (.25, rgb('#8fa2e0')), (.7, rgb('#b4c4f6')), (1, rgb('#7f9cec'))), ramp((0, rgb('#a4b0de')), (.2, rgb('#e2e7fa')), (.75, rgb('#f6f7ff')), (1, rgb('#b6c8fc')))]
    def way(a, wind, L, ph, dep, amp, curl):
        p = C0 + A(math.sin(a) * .080, dep, math.cos(a) * .092); P = [p]; n = 24
        for q in range(n): t = (q + .5) / n; b = a + (wind - a) * sm(.0, .40, t) + amp * sm(.06, .5, t) * math.sin(ph + t * 5.6) + curl * t ** 2.4; p = p + A(math.sin(b), .03 * math.cos(ph + t * 4), math.cos(b)) * L / n; P.append(p)
        return P[::2]
    def blade(h, P, r, k, c, bow=.3, w=.00095):  # k hairs side by side over a bowed ribbon, darker at its sides and in streaks, all running to its point
        C = fine(P, 90); T, U, S_ = frames(C, (0, -1, 0)); seg = 46; t = np.linspace(0, 1, seg)[None] * R.uniform(.80, 1.0, (k, 1)) ** .6; i = np.clip(t * 89, 0, 88.999); j = i.astype(int); f = (i - j)[..., None]; ev = lambda X: X[j] * (1 - f) + X[j + 1] * f; e = R.uniform(-1, 1, (k, 1)); wd = r * np.minimum(1, .42 + 1.9 * t) * np.clip(1 - t, 0, 1) ** .78
        st = .5 + .5 * noise(np.stack([e[:, 0] * 3.1, 0 * e[:, 0] + R.uniform(0, 90), 0 * e[:, 0]], -1)); sh = (.62 + .48 * st) * (1 - .42 * np.abs(e[:, 0]) ** 3); V = ev(C) + ev(S_) * (e * wd)[..., None] + ev(U) * ((np.sqrt(1 - e * e * .98) - .5) * wd * bow * 2 + R.normal(size=(k, 1)) * .0015)[..., None]; h.add(V, c(t) * (sh * R.uniform(.9, 1.08, k))[:, None, None], w)
    for lay, (n, r, k, dep) in enumerate(((17, .105, 2600, .085), (19, .070, 1900, .050), (17, .046, 1300, .018))):
        h = Hair()
        for i in range(n):
            q = (i + R.uniform(-.2, .2)) / (n - 1); a = -2.3 + 4.6 * q; right = a > .55; f = (a - .55) / 1.75 if right else (a + 2.3) / 2.85; ph = q * 7.5 + lay * .9; z = R.uniform(.78, 1.12)
            P = way(a, 1.62 + .75 * f, (.62 - .10 * f) * z, ph, dep, .42, -.95) if right else way(a, -2.25 + .98 * f, (.74 + .18 * math.sin(f * 3.0)) * z, ph, dep, .42, .55); blade(h, P, r * R.uniform(.7, 1.15), k, tones[lay])
        h.lay(furmat('mane%d' % lay, .04 + .05 * lay, .28), name='mane')
    h = Hair()  # (slips of hair that have got away from the rest)
    for i in range(12): a = R.choice([-1, 1]) * R.uniform(.9, 2.2); l = a < .55; blade(h, way(a, (-1.65 if l else 1.9) + R.normal() * .25, R.uniform(.55, .95) * (1 if l else .72), R.uniform(0, 6), .06, .25, (.6 if l else -.9) * R.uniform(.4, 1.6)), R.uniform(.006, .014), 130, tones[2])
    h.lay(furmat('mane3', .15, .28), name='mane')
hair()
def cloak():
    ch = K['chest']; out = silk('cloak'); ln = silk('lining', .5); edge = lambda a, k: sm(k, k + .03, np.abs(a))[:, None]
    dark = lambda t, a: (lambda c: c + (rgb('#f0bc4a') - c) * edge(a, .91))(ramp((0, rgb('#1c2a6c')), (.5, rgb('#16205a')), (1, rgb('#0c1238')))(t)); pale = lambda t, a: (lambda c: c + (rgb('#ffe2a0') - c) * edge(a, .94))(ramp((0, rgb('#2f6ad8')), (.5, rgb('#4c9cf0')), (1, rgb('#a8e0ff')))(t))
    for s in (-1, 1):
        k = 1. if s > 0 else .9; u = .08 if s > 0 else 0
        cloth([ch + A(s * .03, .09, .10), ch + A(s * .22, .17, .14 + u), ch + A(s * .48, .26, .02 + u), ch + A(s * .78 * k, .20, .12 + u), ch + A(s * 1.10 * k, .30, .02 + u), ch + A(s * 1.45, .2, .20 + u)], lambda t: .07 + .40 * sm(0, .6, t), out, up=(0, .25, 1), fold=.30, folds=4.2, seed=2. + s, col=dark, name='cloak', n=520, m=130)
        cloth([ch + A(s * .02, .10, .02), ch + A(s * .20, .24, -.16), ch + A(s * .42, .34, -.42), ch + A(s * .74, .30, -.56), ch + A(s * 1.05, .40, -.80), ch + A(s * 1.4, .34, -.86)], lambda t: .06 + .36 * sm(0, .55, t), ln, up=(s * .5, .2, 1), fold=.34, folds=3.8, seed=7. + s, col=pale, name='lining', n=520, m=130)
cloak()
def dress():
    b = K['hips']; m = silk('dress'); g = lambda t, a: (lambda c: c + (rgb('#f0bc4a') - c) * sm(.86, .90, np.abs(a))[:, None])(ramp((0, rgb('#f4f6ff')), (.55, rgb('#dfe6ff')), (1, rgb('#8fa8f0')))(t))
    for x, y, e, sd in ((.02, -.135, (-.10, -.30, -.62), 1.), (-.12, -.02, (-.36, .02, -.66), 3.), (.13, .0, (.34, .10, -.60), 5.), (0, .12, (.08, .42, -.62), 8.)): cloth([b + A(x, y, .07), b + A(x * 1.25 + e[0] * .15, y * 1.25 + e[1] * .2, -.12), b + A(x + e[0] * .55, y + e[1] * .55 - .05, e[2] * .52), b + A(x + e[0] * .8 - .05, y + e[1] * .8, e[2] * .8), b + A(x + e[0] * 1.3, y + e[1], e[2] * 1.08)], lambda t: .062 + .085 * t, m, up=(1, .25 * np.sign(x), 0), fold=.34, folds=2.8, seed=sd, col=g, name='dress')
    a = np.linspace(0, 2 * np.pi, 97)
    for z, r, w in ((.075, .128, .016), (.105, .122, .011), (.045, .136, .011)): tube([b + A(math.cos(x) * r, math.sin(x) * r * .86 + .005, z) for x in a[::4]], lambda t, w=w: w, GD, n=240, m=16, name='belt')
    o = b + A(.015, -.172, .080); P, F = skin(ball(tuple(o), (.040, .020, .040)), o - .06, o + .06, 60); mesh(P, F, mat('gem', rgb('#0722a0'), .06, coat=1, emit=rgb('#0a3cff'), ek=.06), name='belt')
    n = K['neck']
    for i, (r, z, w) in enumerate(((.070, .012, .010), (.088, -.012, .012), (.108, -.034, .014))): tube([n + A(math.cos(x) * r, math.sin(x) * r * .82 - .008 * i, z - .018 * i * max(0, -math.sin(x))) for x in a[::4]], lambda t, w=w: w, GD, n=240, m=16, name='collar')
    for s in ('left', 'right'):
        p = K[s + 'UpperArm']; d = 1 if s == 'left' else -1
        for i in range(3): tube([p + A(d * (.005 - .012 * i), -.072 + .012 * i, .028 - .030 * i), p + A(d * (.055 - .004 * i), -.030, .066 - .022 * i), p + A(d * (.066 - .004 * i), .030, .050 - .022 * i)], lambda t: .021 * math.sin(.35 + t * 2.4), GD, n=40, m=14, flat=.5, name='pauldron')
dress()
def trim():  # gold laid over her front: wherever a line from the front meets her
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); sc = bpy.context.scene; n, b = K['neck'], K['hips']
    def on(x, z): h, p, q, *_ = sc.ray_cast(dg, (x, -2.5, z), (0, 1, 0)); return A(*p) + A(*q) * .003 if h else None
    top, low = n[2] - .088, b[2] + .118; path = lambda f: [q for q in (on(f(t), top + (low - top) * t) for t in np.linspace(0, 1, 26)) if q is not None]; cx = lambda t: n[0] + (b[0] - n[0]) * t + .012
    for s in (-1, 1):
        for o, w in ((0, .0062), (.016, .0036)): tube(path(lambda t: cx(t) + s * (.006 + o + .085 * (1 - sm(0, .52, t)) + .060 * sm(.52, 1, t))), lambda t, w=w: w, GD, n=200, m=12, name='trim')
    g = on(cx(.5), top + (low - top) * .5) + A(0, -.006, 0); P, F = skin(ball(tuple(g), (.019, .011, .026)), g - .04, g + .04, 50); mesh(P, F, mat('gem2', rgb('#0722a0'), .05, coat=1, emit=rgb('#0a3cff'), ek=.06), name='trim')
trim()
world(rgb('#4a62b0'), .5); light('AREA', (1.5, -3.6, 3.2), H, rgb('#fff6ec'), 150, .8); light('AREA', (-2.4, 1.2, 2.6), H, rgb('#6ab0ff'), 420, .6); light('AREA', (2.4, 1.3, 2.2), H, rgb('#ffe2a8'), 330, .6); light('AREA', (0, -3, -.4), K['hips'], rgb('#5a8cff'), 60, 2)
for s, c in (('left', '#bfe4ff'), ('right', '#bfe4ff')): light('POINT', K[s + 'Palm'] + A(0, -.12, .08), (0, 0, 0), rgb(c), 5, .05)
camera((.0, -5.2, .95), (-.02, 0, 1.225), 21.6, -.02, H, 9)
from bpy_extras.object_utils import world_to_camera_view as wv; bpy.context.view_layer.update(); print('HANDS', [[round(v, 3) for v in (q.x, 1 - q.y)] for q in (wv(bpy.context.scene, bpy.context.scene.camera, Vector(K[s + 'Palm'])) for s in ('left', 'right'))])
render(OUT, SIZE, N)
