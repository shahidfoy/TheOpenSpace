# THE FOUR RYFTS: black glass round a lit core, in a city at night in the rain, and behind each the tear it came through.
# Their shapes are the game's (ryfts.js writes ryfts.json); WHO=shadling|stalker|ravager|riftborn
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); from lightning import *; from skies import *
OUT, SIZE, N = args(); begin(); WHO = os.environ.get('WHO', 'stalker'); DATA = json.load(open(os.path.join(os.path.dirname(__file__), 'ryfts.json')))
LOOK = {  # its colour; the other light; haze; camera: from, to, lens; the tear: where, how big, how it leans
    'shadling': dict(c='#8a3cff', hot='#e6c8ff', o='#ff5a9a', haze='#2a1858', cam=((.55, -4.0, .74), (.20, 0, .76), 37), tear=((-1.5, 5.2, 2.3), (6.5, 6.5), .25)),
    'stalker': dict(c='#14b8ff', hot='#d0fbff', o='#ff3a8a', haze='#0c2c5c', cam=((-.75, -6.6, .75), (.0, 0, 1.66), 39), tear=((-1.45, 5.5, 3.0), (8.5, 8.5), -.18)),
    'ravager': dict(c='#ff5a10', hot='#ffe2a8', o='#4a7aff', haze='#4a1a26', cam=((1.3, -9.6, 1.25), (-.10, 0, 2.05), 37), tear=((2.6, 8, 4.4), (12, 12), .26)),
    'riftborn': dict(c='#ff1f78', hot='#ffd0e4', o='#3aa0ff', haze='#3a1250', cam=((-1.2, -16.5, 1.3), (0, 0, 4.0), 33), tear=((0, 9, 6.5), (19, 19), .0)),
}[WHO]
C, HOT, O, HAZE = rgb(LOOK['c']), rgb(LOOK['hot']), rgb(LOOK['o']), rgb(LOOK['haze']); BIG = {'shadling': 1, 'stalker': 1.4, 'ravager': 2.2, 'riftborn': 4}[WHO]
class T:  # a shorter way to write a material
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED'); s.o = next(n for n in s.t.nodes if n.type == 'OUTPUT_MATERIAL')
    def n(s, k, **a): q = s.t.nodes.new('ShaderNode' + k); [setattr(q, x, y) for x, y in a.items()]; return q
    def l(s, a, b): s.t.links.new(a, b)
    def put(s, i, v): s.l(v, i) if hasattr(v, 'links') else setattr(i, 'default_value', v)
    def ma(s, op, a, b=0., c=0.): q = s.n('Math', operation=op); [s.put(q.inputs[i], v) for i, v in enumerate((a, b, c))]; return q.outputs[0]
    def ss(s, v, a, b): q = s.n('MapRange', interpolation_type='SMOOTHSTEP'); s.put(q.inputs[0], v); q.inputs[1].default_value = a; q.inputs[2].default_value = b; return q.outputs[0]
    def mix(s, f, a, b, kind='MIX'): q = s.n('Mix', data_type='RGBA', blend_type=kind); I = [i for i in q.inputs if i.type == 'RGBA']; s.put(q.inputs[0], f); s.put(I[0], a if hasattr(a, 'links') else (*a, 1)); s.put(I[1], b if hasattr(b, 'links') else (*b, 1)); return [o for o in q.outputs if o.type == 'RGBA'][0]
    def haze(s, far, k=1.):  # the further off, the more it is lost in lit rain
        d = s.n('CameraData').outputs['View Distance']; f = s.ma('SUBTRACT', 1., s.ma('EXPONENT', s.ma('DIVIDE', d, -far))); lp = s.n('LightPath'); e = s.n('Emission'); e.inputs[0].default_value = (*HAZE, 1); e.inputs[1].default_value = k; x = s.n('MixShader'); s.l(f, x.inputs[0]); s.l(s.b.outputs[0], x.inputs[1]); s.l(e.outputs[0], x.inputs[2]); s.l(x.outputs[0], s.o.inputs[0]); return s.m
def glass():  # cut black glass: rounded bright edges, chips, cracks with the core's light in them, points that burn
    m = T('glass'); b = m.b; g = m.n('NewGeometry'); tc = m.n('TexCoord').outputs['Object']; at = m.n('Attribute', attribute_name='tip').outputs['Fac']; near = m.n('Attribute', attribute_name='near').outputs['Fac']
    bv = m.n('Bevel', samples=8); bv.inputs[0].default_value = .012 * BIG; dt = m.n('VectorMath', operation='DOT_PRODUCT'); m.l(bv.outputs[0], dt.inputs[0]); m.l(g.outputs['Normal'], dt.inputs[1]); edge = m.ss(m.ma('SUBTRACT', 1., dt.outputs['Value']), .004, .10)
    def noi(sc, det=6, dis=0.): q = m.n('TexNoise'); q.inputs['Scale'].default_value = sc / BIG; q.inputs['Detail'].default_value = det; q.inputs['Distortion'].default_value = dis; m.l(tc, q.inputs['Vector']); return q.outputs[0]
    n1, n2 = noi(9, 3), noi(70, 6); ch = m.n('TexVoronoi', feature='SMOOTH_F1'); ch.inputs['Scale'].default_value = 13 / BIG; m.l(tc, ch.inputs['Vector']); h = m.ma('ADD', m.ma('MULTIPLY', ch.outputs['Distance'], .6), m.ma('MULTIPLY', n2, .10))
    bp = m.n('Bump'); bp.inputs['Strength'].default_value = .38; bp.inputs['Distance'].default_value = .030 * BIG; m.l(h, bp.inputs['Height']); m.l(bv.outputs[0], bp.inputs['Normal']); m.l(bp.outputs[0], b.inputs['Normal'])
    w = m.n('VectorMath', operation='ADD'); nn = m.n('TexNoise'); nn.inputs['Scale'].default_value = 6 / BIG; m.l(tc, nn.inputs['Vector']); sc = m.n('VectorMath', operation='SCALE'); sc.inputs['Scale'].default_value = .12 * BIG; m.l(nn.outputs['Color'], sc.inputs[0]); m.l(tc, w.inputs[0]); m.l(sc.outputs[0], w.inputs[1]); v = m.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = 3.6 / BIG; m.l(w.outputs[0], v.inputs['Vector']); cr = v.outputs['Distance']
    veil = m.ss(noi(3.2, 2), .46, .60); line = m.ma('MULTIPLY', m.ss(cr, .020, .004), veil); soft = m.ma('MULTIPLY', m.ss(cr, .16, .0), m.ma('MULTIPLY', veil, .05)); tip = m.ma('POWER', at, 2.6)
    hot = m.mix(m.ss(at, .62, 1.), C, HOT); k = m.ma('ADD', m.ma('MULTIPLY', line, m.ma('ADD', 1.4, m.ma('MULTIPLY', near, 7.))), m.ma('ADD', soft, m.ma('ADD', m.ma('MULTIPLY', tip, m.ma('ADD', .9, m.ma('MULTIPLY', n1, 2.6))), m.ma('MULTIPLY', edge, m.ma('ADD', .16, m.ma('ADD', m.ma('MULTIPLY', at, 1.9), m.ma('MULTIPLY', near, 1.1))))))); m.l(hot, b.inputs['Emission Color']); m.l(k, b.inputs['Emission Strength'])
    m.l(m.mix(m.ss(n1, .3, .7), (.006, .005, .012), tuple(C * .035 + .006)), b.inputs['Base Color']); m.l(m.ma('ADD', .05, m.ma('MULTIPLY', m.ss(n2, .45, .7), .20)), b.inputs['Roughness']); b.inputs['IOR'].default_value = 1.9; b.inputs['Specular IOR Level'].default_value = .8; b.inputs['Coat Weight'].default_value = .6; b.inputs['Coat Roughness'].default_value = .03; b.inputs['Thin Film Thickness'].default_value = 380; return m.m
GL = glass(); CORE = emit('core', HOT, 9); CASE = mat('case', HOT, .0, trans=1, ior=1.3)
def ryft(key, at=(0, 0, 0), M=np.eye(3), s=1.):
    d = DATA[key]; P = np.array(d['pos']).reshape(-1, 3); tip, core = np.array(d['tip']), np.array(d['core']) > 0; c = P[core].mean(0); r = np.abs(P[core] - c).max(); nr = np.exp(-np.linalg.norm(P - c, axis=1) / (r * 3.2)); W = lambda p: (p * s) @ M.T + A(*at); k = ~core; Q = W(P[k]); o = mesh(Q, np.arange(len(Q)).reshape(-1, 3), GL, smooth=False, name=key)
    for n, v in (('tip', tip[k]), ('near', nr[k])): a = o.data.attributes.new(n, 'FLOAT', 'POINT'); a.data.foreach_set('value', v.astype(np.float32))
    cc = W(c[None])[0]; rs = r * s; sculpt(lambda p: ball(tuple(cc), rs * .62)(p) + .10 * rs * noise(p * 5 / rs), cc - rs, cc + rs, 50, CORE, name='core'); light('POINT', cc - A(0, rs * 1.3, 0), (0, 0, 0), C, (12 if WHO == 'ravager' else 22) * (rs / .15) ** 2, rs * .6)
    # a cage of cut glass round it, and light that leaps from it to its splinters
    V = W(P[core]); V = cc + (V - cc) * 1.12; mesh(V, np.arange(len(V)).reshape(-1, 3), CASE, smooth=False, name='cage').visible_shadow = False
    E = Q[(tip[k] < .1)]; E = E[np.linalg.norm(E - cc, axis=1) < rs * 7]; arcs(cc, E[R.integers(0, len(E), 16)], rs, C, HOT, .0022 * BIG * s)
    # splinters that have come loose and not fallen
    ends = Q[tip[k] > .9]; n = 260; b = ends[R.integers(0, len(ends), n)]; dr = unit(b - cc); p = b + dr * (R.exponential(.16, (n, 1)) - .10) * BIG * s + R.normal(size=(n, 3)) * .07 * BIG * s; splint(p, .011 * BIG * s * (1 + R.exponential(.9, n)), dr); return cc
OCT = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1.6], [0, 0, -2.6]]) * A(.5, .32, 1); OF = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])
def splint(p, s, d=None):
    V = []; 
    for i in range(len(p)): z = unit((d[i] if d is not None else 0) + R.normal(size=3) * (.5 if d is not None else 1)); x = unit(np.cross(z, R.normal(size=3))); V.append((OCT[OF.ravel()] * s[i]) @ np.stack([x, np.cross(z, x), z]) + p[i])
    V = np.concatenate(V); o = mesh(V, np.arange(len(V)).reshape(-1, 3), GL, smooth=False, name='splinters'); a = o.data.attributes.new('tip', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.tile((OF.ravel() == 4) * .8, len(p)).astype(np.float32))
# ---- the storm: where the lightning comes down, and the cloud it comes out of
def storm():
    (tx, ty, tz), (w, _), _ = LOOK['tear']; B = []; top = tz + w * .62; r = np.random.default_rng(4)
    for i, (x0, x1, lo, wd, sd) in enumerate({'shadling': [(-.10, .05, -.5, 1., 41), (.34, .52, -.38, .5, 15)], 'stalker': [(.05, -.06, -.5, 1., 22), (-.28, -.20, -.5, .5, 33)], 'ravager': [(-.06, .06, -.5, 1., 28), (-.42, -.34, -.34, .45, 7)], 'riftborn': [(-.20, -.27, -.5, 1., 52), (.22, .30, -.5, .8, 13), (.0, .05, -.1, .5, 6)]}[WHO]): B.append(strike((tx + x0 * w, top), (tx + x1 * w, tz + lo * w * 1.02), sd, 10 if wd == 1 else 6, wd))
    lightning(B, ty, w * 1.9, (tx, tz + .1 * w), C * .8 + HOT * .10, th=.0085 * BIG ** .9, glow=1.5, seed=BIG); q = clouds(900, 61 + BIG, .05, LOOK['hot'], LOOK['haze'], 5, 2.2, soft=.4, top=.6, k=.55)[::-1]; q[..., 3] *= .85; sheet('base', q, (tx, ty + .6, tz + w * .52), (w * 2.4, w * .75)); light('AREA', (tx, ty - .6, tz), (0, 0, tz * .5), C * .7 + HOT * .3, 200 * BIG ** 2, w * .22).visible_glossy = False
storm()
# ---- the city, built of boxes: windows, ledges, signs, tanks; and the wet street
def city():
    w = T('wall'); uv = w.n('UVMap', uv_map='uv').outputs[0]; sp = w.n('SeparateXYZ'); w.l(uv, sp.inputs[0]); fx, fy = w.ma('FRACT', sp.outputs[0]), w.ma('FRACT', sp.outputs[1]); fl = w.n('VectorMath', operation='FLOOR'); w.l(uv, fl.inputs[0]); wn = w.n('TexWhiteNoise', noise_dimensions='2D'); w.l(fl.outputs[0], wn.inputs['Vector']); q = w.n('SeparateColor'); w.l(wn.outputs['Color'], q.inputs[0])
    pane = w.ma('MULTIPLY', w.ma('MULTIPLY', w.ma('GREATER_THAN', fx, .14), w.ma('LESS_THAN', fx, .86)), w.ma('MULTIPLY', w.ma('GREATER_THAN', fy, .20), w.ma('LESS_THAN', fy, .84))); bar = w.ma('GREATER_THAN', w.ma('ABSOLUTE', w.ma('SUBTRACT', fx, .5)), .018); on = w.ma('MULTIPLY', w.ma('MULTIPLY', pane, bar), w.ma('GREATER_THAN', wn.outputs['Value'], .64)); tone = w.mix(w.ma('GREATER_THAN', q.outputs[0], .55), rgb('#ffb060'), rgb('#8ad0ff')); tone = w.mix(w.ma('GREATER_THAN', q.outputs[1], .86), tone, tuple(O)); grad_ = w.ma('ADD', .35, w.ma('MULTIPLY', fy, .9))
    w.l(tone, w.b.inputs['Emission Color']); w.l(w.ma('MULTIPLY', w.ma('MULTIPLY', on, grad_), w.ma('ADD', .25, w.ma('MULTIPLY', q.outputs[2], 1.6))), w.b.inputs['Emission Strength']); w.l(w.mix(pane, (.035, .033, .055), (.008, .009, .016)), w.b.inputs['Base Color']); w.l(w.ma('SUBTRACT', .55, w.ma('MULTIPLY', pane, .47)), w.b.inputs['Roughness']); WALL = w.haze(26 * BIG ** .7, .55)
    d = T('dark'); d.b.inputs['Base Color'].default_value = (.03, .028, .05, 1); d.b.inputs['Roughness'].default_value = .4; DARK_ = d.haze(26 * BIG ** .7, .55); bx, bu, dx, sg, sc = [], [], [], [], []
    def box(L, U, x0, x1, y0, y1, z0, z1, cell=None, seed=0):
        for a, b, n in (((x0, y0), (x1, y0), x1 - x0), ((x1, y0), (x1, y1), y1 - y0), ((x1, y1), (x0, y1), x1 - x0), ((x0, y1), (x0, y0), y1 - y0)): L.append([(*a, z0), (*b, z0), (*b, z1), (*a, z1)]); cell and U.append([(seed, 0), (seed + round(n / cell), 0), (seed + round(n / cell), round((z1 - z0) / cell / 1.1)), (seed, round((z1 - z0) / cell / 1.1))])
        L.append([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]); cell and U.append([(0, 0)] * 4)
    r = np.random.default_rng({'shadling': 3, 'stalker': 8, 'ravager': 5, 'riftborn': 11}[WHO]); K = BIG ** .55; side = 3.1 * K
    for s in (-1, 1):
        y = -2. * K
        while y < 60 * K:
            w_ = r.uniform(2.4, 5) * K; h = r.uniform(5, 15) * K * (1 + y / 60); x0 = side + r.uniform(0, .8) * K; x1 = x0 + 6 * K; cell = .62 * K * r.choice([.8, 1, 1.25]); sd = int(r.integers(0, 900)) * 7; X = (x0, x1) if s > 0 else (-x1, -x0); box(bx, bu, *X, y, y + w_, 0, h, cell, sd)
            for z in np.arange(r.uniform(1, 2) * K, h, r.uniform(1.4, 3) * K): e = .09 * K; box(dx, None, X[0] - e, X[1] + e, y - e, y + w_ + e, z, z + .07 * K)
            for _ in range(3): a = r.uniform(.3, 1) * K; px = s * (x0 + r.uniform(.3, 3) * K); py = y + r.uniform(.2, .8) * w_; box(dx, None, px - a / 2, px + a / 2, py - a / 2, py + a / 2, h, h + a * r.uniform(.6, 2))
            box(dx, None, s * (x0 + K) - .02 * K, s * (x0 + K) + .02 * K, y + w_ / 2, y + w_ / 2 + .04 * K, h, h + r.uniform(1, 3) * K)
            for _ in range(2):  # a sign that hangs out over the street
                z = r.uniform(.25, .8) * min(h, 8 * K); hh = r.uniform(.7, 2.0) * K; ww = r.uniform(.3, .6) * K; yy = y + r.uniform(.1, .9) * w_; a, b = s * x0, s * (x0 - ww); box(dx, None, min(a, b) - .03 * K, max(a, b) + .03 * K, yy, yy + .12 * K, z - .03 * K, z + hh + .03 * K); c = [C, O, rgb('#ffb060'), rgb('#40e0d0')][int(r.integers(4))]; m = max(1, int(hh / ww))
                for i in range(m * 2):  # (strokes, as of writing)
                    q0 = z + hh * (i + .25) / (m * 2); q1 = q0 + hh * .28 / (m * 2); g = min(a, b) + ww * r.uniform(.12, .35); sg.append([(g, yy - .01, q0), (g + ww * r.uniform(.3, .5), yy - .01, q0), (g + ww * r.uniform(.3, .5), yy - .01, q1), (g, yy - .01, q1)]); sc += [c] * 4
            y += w_ + r.uniform(0, .5) * K
    for i in range(16): w_ = r.uniform(4, 9) * K; x = (i - 7.5) * 6 * K + r.uniform(-1, 1); y = r.uniform(62, 90) * K; box(bx, bu, x, x + w_, y, y + 5, 0, r.uniform(10, 34) * K, 1.1 * K, int(r.integers(0, 900)) * 7)
    q = lambda L: (np.array(L, float).reshape(-1, 3), np.arange(len(L) * 4).reshape(-1, 4)); mesh(*q(bx), WALL, smooth=False, uv=np.array(bu, float).reshape(-1, 2), name='towers'); mesh(*q(dx), DARK_, smooth=False, name='ledges'); mesh(*q(sg), emit('sign', (1, 1, 1), 5, True), smooth=False, col=np.array(sc), name='signs')
    g = T('street'); tc = g.n('TexCoord').outputs['Object']; n1 = g.n('TexNoise'); n1.inputs['Scale'].default_value = .9 / K; n1.inputs['Detail'].default_value = 5; g.l(tc, n1.inputs['Vector']); n2 = g.n('TexNoise'); n2.inputs['Scale'].default_value = 60 / K; n2.inputs['Detail'].default_value = 6; g.l(tc, n2.inputs['Vector']); pud = g.ss(n1.outputs[0], .44, .54); g.l(g.ma('ADD', .02, g.ma('MULTIPLY', pud, g.ma('ADD', .10, g.ma('MULTIPLY', n2.outputs[0], .32)))), g.b.inputs['Roughness']); g.b.inputs['Base Color'].default_value = (.012, .012, .02, 1); g.b.inputs['IOR'].default_value = 1.7
    v = g.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = .55 / K; wv = g.n('VectorMath', operation='ADD'); g.l(tc, wv.inputs[0]); g.l(n1.outputs['Color'], wv.inputs[1]); g.l(wv.outputs[0], v.inputs['Vector']); crk = g.ss(v.outputs['Distance'], .0, .03); h = g.ma('ADD', g.ma('MULTIPLY', g.ma('MULTIPLY', n2.outputs[0], pud), .5), g.ma('MULTIPLY', crk, .8)); bp = g.n('Bump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .03 * K; g.l(h, bp.inputs['Height']); g.l(bp.outputs[0], g.b.inputs['Normal'])
    if WHO in ('ravager', 'riftborn'): dd = g.n('VectorMath', operation='LENGTH'); g.l(tc, dd.inputs[0]); fade = g.ss(dd.outputs['Value'], 4.5 * K, .5 * K); g.b.inputs['Emission Color'].default_value = (*(C * .8 + HOT * .2), 1); g.l(g.ma('MULTIPLY', g.ma('MULTIPLY', g.ss(v.outputs['Distance'], .035, .0), fade), 7), g.b.inputs['Emission Strength'])
    a = 200; mesh([[-a, -a, 0], [a, -a, 0], [a, a, 0], [-a, a, 0]], [[0, 1, 2, 3]], g.haze(26 * BIG ** .7, .55), smooth=False, name='street')
city()
c0 = {'shadling': lambda: [ryft('shadling-b', (2.1, 4.2, 0), rotz(-.5)), ryft('shadling', (.05, 0, .10), rotz(1.12) @ rotx(.10))][-1], 'stalker': lambda: ryft('stalker', (0, 0, .28), rotz(.12)), 'ravager': lambda: ryft('ravager', (0, 0, 0), rotz(.22) @ rotx(-.06)), 'riftborn': lambda: ryft('riftborn', (0, 0, .35), rotz(-.10))}[WHO]()
def rubble(n, r0, r1, s): a = R.uniform(0, 6.28, n); r = R.uniform(r0, r1, n); p = np.stack([np.cos(a) * r, np.sin(a) * r * .8, R.uniform(.02, .10, n) * BIG], 1); splint(p, s * (1 + R.exponential(.8, n)))
rubble(90, .5 * BIG, 2.2 * BIG, .012 * BIG); n = 40; splint(np.stack([R.uniform(-2.2, 2.2, n), R.uniform(-.5, 4, n), R.uniform(.2, 3.2, n)], 1) * BIG ** .9, .018 * BIG * (1 + R.exponential(.8, n)))
if WHO == 'ravager':  # the street broken up under it
    rk = mat('slab', rgb('#16131c'), .32, bump=(6, .6, .05), spec=.6)
    for i in range(26): a = i * 2.4; r = 1.9 + .12 * i; z = R.uniform(.15, .5) * (1.0 if math.sin(a) > -.35 else .28); M = rotz(a) @ roty(-R.uniform(.25, .8)) @ rotz(R.uniform(0, 3)); q = np.array([[x, y, z_] for z_ in (-.5, .5) for x, y in ((-1, -.8), (.9, -1), (1.1, .7), (-.5, 1))]) * A(.55, .55, .22) * R.uniform(.5, 1.1) * (1 if math.sin(a) > -.35 else .6); o = mesh(q @ M.T + A(math.cos(a) * r, math.sin(a) * r * .8, z * .4), [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], rk, smooth=False, name='slab'); b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 2
def air():  # rain, and sparks off the tear
    k = 2600; cam = A(*LOOK['cam'][0]); p = np.stack([R.uniform(-3.5, 3.5, k), R.uniform(-2.5, 7, k), R.uniform(-.2, 5.5, k)], 1) * BIG ** .8; l = R.uniform(.10, .34, k) * BIG ** .8; d = unit(A(.10, 0, -1)); hair((p[:, None] + d * (np.linspace(0, 1, 2)[None, :, None] * l[:, None, None])).reshape(-1, 3), k, 2, np.repeat((HAZE * 1.2 + C * .25 + .12)[None], k, 0) * R.uniform(.3, 1.3, (k, 1)), emit('rain', (1, 1, 1), .8, True), .0011 * BIG ** .8, name='rain'); k = 420; p = np.stack([R.normal(size=k) * 1.3, R.uniform(-1.2, 4, k), R.uniform(.05, 3, k)], 1) * BIG ** .9; v = R.normal(size=(k, 3)) * .03 * BIG; hair((p[:, None] + np.linspace(0, 1, 2)[None, :, None] * v[:, None]).reshape(-1, 3), k, 2, np.repeat((C * .6 + HOT * .4)[None], k, 0), emit('spark', (1, 1, 1), 8, True), R.uniform(.0010, .0028, k) * BIG ** .9, name='spark')
air()
def mist(): m = clouds(700, 7 + BIG, -.02, LOOK['c'], LOOK['haze'], 5, 1.4, soft=.4, top=.5, k=.5); m[..., 3] *= .55; sheet('mist', m, (0, 3.2 * BIG ** .8, .7 * BIG ** .8), (14 * BIG ** .8, 2.4 * BIG ** .8)); n = m.copy(); n[..., 3] *= .6; sheet('mist2', n[:, ::-1], (0, 1.2 * BIG, .25 * BIG ** .8), (12 * BIG ** .8, 1.3 * BIG ** .8))
mist()
world(HAZE, .5); h = LOOK['cam'][1][2]; far = A(*LOOK['cam'][0]); D = np.linalg.norm(far)
light('AREA', (-.75 * D, -.45 * D, h + .5 * D), (0, 0, h), rgb('#c8d4ff'), 9 * D * D, .28 * D); light('AREA', (.85 * D, -.1 * D, h + .1 * D), (0, 0, h), O, 11 * D * D, .22 * D); light('AREA', (-.8 * D, .5 * D, h + .2 * D), (0, 0, h), C, 14 * D * D, .25 * D); light('AREA', (.2 * D, -1.1 * D, .15 * D), (0, 0, h), HAZE * 2 + .1, 3 * D * D, .5 * D)
camera(*LOOK['cam'], -.02, tuple(c0), 5 if BIG < 2 else 2.8); render(OUT, SIZE, N)
