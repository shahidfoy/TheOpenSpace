# THE SCULPTOR'S KIT in Blender: forms run together and skinned (sculpt), fur grown from them hair by hair (fur, plume),
# materials, light and the camera. x to the right, y away from us, z up
import bpy, math, sys, os
import numpy as np
from mathutils import Vector, Matrix
R = np.random.default_rng(7)
A = lambda *v: np.array(v, float)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h, k=1.0):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4) * k
# ---- noise over points, smooth, -1..1
_P = R.integers(0, 1 << 30, 4096)
def _h(i): i = i.astype(np.int64); return (_P[(i[..., 0] * 73856093 ^ i[..., 1] * 19349663 ^ i[..., 2] * 83492791) & 4095] & 0xffff) / 32767.5 - 1
def noise(p):
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); o = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): o = o + _h(i + A(x, y, z)) * (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
    return o
def fbm(p, n=4): return sum(noise(p * 2.03 ** i + i * 7.7) * .5 ** i for i in range(n)) / 1.6
def voro(p):  # how far to the nearest seed and the next, and a number for the nearest
    i = np.floor(p); d1 = np.full(p.shape[:-1], 9.); d2 = d1.copy(); w = d1.copy()
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                c = i + A(x, y, z); q = c + .5 + .42 * np.stack([_h(c), _h(c + 37), _h(c + 91)], -1); d = np.linalg.norm(p - q, axis=-1); n = d < d1
                d2 = np.where(n, d1, np.minimum(d2, d)); w = np.where(n, _h(c + 53), w); d1 = np.where(n, d, d1)
    return d1, d2, w
# ---- forms: how far p is outside them
def ball(c, r):
    c = A(*c); r = A(*(r if hasattr(r, '__len__') else (r, r, r)))
    def f(p): q = (p - c) / r; k = np.linalg.norm(q, axis=-1); g = np.linalg.norm(q / r, axis=-1); return k * (k - 1) / np.maximum(g, 1e-6)
    return f
def limb(a, b, r0, r1=None):
    a, b = A(*a), A(*b); r1 = r0 if r1 is None else r1; d = b - a; L = d @ d
    def f(p): q = p - a; t = np.clip(q @ d / L, 0, 1); return np.linalg.norm(q - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
    return f
def chain(P, r, k=.04): return join(k, *[limb(P[i], P[i + 1], r[i], r[i + 1]) for i in range(len(P) - 1)])
def join(k, *F):
    def f(p):
        d = F[0](p)
        for g in F[1:]: e = g(p); h = np.clip(.5 + .5 * (e - d) / k, 0, 1); d = e + (d - e) * h - k * h * (1 - h)
        return d
    return f
def less(k, f, *G):
    def q(p):
        d = f(p)
        for g in G: e = -g(p); h = np.clip(.5 - .5 * (d - e) / k, 0, 1); d = d + (e - d) * h + k * h * (1 - h)
        return d
    return q
def both(f): return lambda p: np.minimum(f(p), f(p * A(-1, 1, 1)))
def moved(f, at=(0, 0, 0), rot=None, s=1):
    M = np.array(rot) if rot is not None else np.eye(3); at = A(*at); return lambda p: f((p - at) @ M / s) * s
def rotz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def rotx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def roty(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
# a skin over a form (surface nets), n cells to its longest side
def skin(f, lo, hi, n=160):
    lo, hi = A(*lo), A(*hi); s = (hi - lo).max() / n; N = np.ceil((hi - lo) / s).astype(int) + 1
    D = np.stack([f(np.stack(np.meshgrid(lo[0] + np.arange(i, min(i + 1, N[0])) * s, lo[1] + np.arange(N[1]) * s, lo[2] + np.arange(N[2]) * s, indexing='ij'), -1))[0] for i in range(N[0])]).astype(np.float32)
    c = [D[x:N[0] - 1 + x, y:N[1] - 1 + y, z:N[2] - 1 + z] for x in (0, 1) for y in (0, 1) for z in (0, 1)]; C = [(x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)]
    inn = sum((q < 0).astype(int) for q in c); on = (inn > 0) & (inn < 8); idx = np.full(on.shape, -1); idx[on] = np.arange(on.sum()); w = np.argwhere(on); P = np.zeros((len(w), 3)); m = np.zeros(len(w)); q = [x[on] for x in c]
    for a in range(8):
        for b in range(a + 1, 8):
            if sum(abs(np.subtract(C[a], C[b]))) != 1: continue
            k = (q[a] < 0) != (q[b] < 0); t = np.where(k, q[a] / np.where(k, q[a] - q[b], 1), 0); P += np.where(k[:, None], A(*C[a]) + (A(*C[b]) - A(*C[a])) * t[:, None], 0); m += k
    P = lo + (w + P / m[:, None]) * s; F = []
    for ax in range(3):
        sl = [slice(1, -1)] * 3; a = D < 0; u, v = [(1, 2), (2, 0), (0, 1)][ax]; sh = [0, 0, 0]; sh[ax] = 1
        A0 = a[:-1, :-1, :-1]; B0 = a[sh[0]:N[0] - 1 + sh[0], sh[1]:N[1] - 1 + sh[1], sh[2]:N[2] - 1 + sh[2]]; e = np.argwhere(A0 != B0); e = e[(e[:, u] > 0) & (e[:, v] > 0)]; U, W = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[v]
        g = lambda o: idx[o[:, 0], o[:, 1], o[:, 2]]; fq = np.stack([g(e - U - W), g(e - W), g(e), g(e - U)], 1); ins = A0[e[:, 0], e[:, 1], e[:, 2]]; fq = np.where(ins[:, None], fq, fq[:, ::-1]); F.append(fq[(fq >= 0).all(1)])
    return P, np.concatenate(F)
def grad(f, P, e=.003): return unit(np.stack([f(P + d * e) - f(P - d * e) for d in np.eye(3)], -1))
def mesh(P, F, mat=None, smooth=True, col=None, name='m', uv=None):
    me = bpy.data.meshes.new(name); F = np.asarray(F); k = F.shape[1]; me.vertices.add(len(P)); me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32)); me.update(calc_edges=True); me.validate()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if col is not None: a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    if uv is not None: l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(uv, np.float32)[F.ravel()].ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def sculpt(f, lo, hi, n, mat, col=None, name='m'): P, F = skin(f, lo, hi, n); return mesh(P, F, mat, col=col(P) if col else None, name=name)
# ---- long forms swept along a curve
def curve(P, n=60):
    P = np.array(P, float); Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); o = []
    for i in range(len(P) - 1):
        a, b, c, d = Q[i:i + 4]; t = np.linspace(0, 1, 40, endpoint=i == len(P) - 2)[:, None]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    o = np.concatenate(o); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]); s = np.linspace(0, L[-1], n); return np.stack([np.interp(s, L, o[:, i]) for i in range(3)], 1)
def frames(C, up=(0, 0, 1)):
    T = unit(np.gradient(C, axis=0)); u = A(*up); U = np.zeros_like(C)
    for i in range(len(C)): u = unit(u - T[i] * (u @ T[i])); U[i] = u
    return T, U, np.cross(T, U)
def tube(P, r, mat, n=60, m=20, up=(0, 0, 1), flat=1, col=None, ridge=None, name='t', raw=False):
    C = curve(P, n); T, U, S = frames(C, up); t = np.linspace(0, 1, n); w = np.array([r(x) for x in t]) if callable(r) else np.full(n, r); a = np.linspace(0, 2 * np.pi, m, endpoint=False); k = np.ones((n, m)) if ridge is None else ridge(t[:, None], a[None])
    V = C[:, None] + (S[:, None] * np.sin(a)[None, :, None] + U[:, None] * np.cos(a)[None, :, None] * flat) * (w[:, None] * k)[..., None]; V = V.reshape(-1, 3); i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij'); q = lambda x, y: (x * m + y % m).ravel(); F = np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], 1)
    tt = np.repeat(t, m); uv = np.stack([np.tile(np.arange(m) / m, n), tt], 1); return (V, F, tt) if raw else mesh(V, F, mat, col=None if col is None else col(tt), name=name, uv=uv)
# ---- fur. Q: roots, N: which way the skin looks there, D: which way it lies, L: how long; each root is a lock of k hairs
def grow(Q, N, D, L, col, mat, k=30, spread=.03, w=.0016, clump=.75, lift=.35, curl=.25, seg=7, drop=0., tip=None, name='fur', wild=.25):
    n = len(Q); L = np.broadcast_to(L, (n,)).astype(float); spread = np.broadcast_to(spread, (n,)).astype(float); lift = np.broadcast_to(lift, (n,)).astype(float)
    D = unit(D - N * (D * N).sum(-1, keepdims=True)); B = np.cross(N, D); d = unit(D * (1 - lift[:, None]) + N * lift[:, None] + R.normal(size=(n, 3)) * .12 * wild / .25)
    bend = R.normal(size=(n, 1)) * curl; t = np.linspace(0, 1, seg)[None, :, None]; G = Q[:, None] + d[:, None] * L[:, None, None] * t + (B * bend + D * .35 * lift[:, None] * 1.)[:, None] * L[:, None, None] * t ** 2 * .5 + A(0, 0, -1) * (drop * L[:, None, None] * t ** 2)
    a = R.uniform(0, 2 * np.pi, (n, k)); q = np.sqrt(R.uniform(0, 1, (n, k))) * spread[:, None]; off = D[:, None] * (np.cos(a) * q)[..., None] + B[:, None] * (np.sin(a) * q)[..., None] - N[:, None] * (q * .15)[..., None]
    s = 1 - clump * sm(0, .9, t) ** .8; l = R.uniform(.72, 1.05, (n, k, 1, 1)); fr = R.normal(size=(n, k, 1, 3)) * (L[:, None, None, None] * .05 * wild / .25)
    T = np.linspace(0, 1, seg)[None, None, :, None]; gi = T * l * (seg - 1); i0 = np.clip(np.floor(gi).astype(int), 0, seg - 2); f = gi - i0; ix = np.arange(n)[:, None, None]; g = G[ix, i0[..., 0]] * (1 - f) + G[ix, i0[..., 0] + 1] * f
    P = (g + off[:, :, None] * s[:, None] + fr * T ** 2).reshape(-1, 3); m = n * k
    C = np.repeat(col, k, 0) if len(col) == n else col; C = np.clip(C * R.uniform(.86, 1.08, (m, 1)), 0, 9); hair(P, m, seg, C, mat, w, np.repeat(L, k), tip, name); return m
def hair(P, m, seg, C, mat, w, L=None, tip=None, name='fur'):
    h = bpy.data.hair_curves.new(name); h.add_curves([seg] * m); h.points.foreach_set('position', P.astype(np.float32).ravel()); t = np.tile(np.linspace(0, 1, seg), m); ww = np.repeat(np.broadcast_to(w, (m,)), seg)
    a = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); a.data.foreach_set('value', (ww * (1 - t ** 2.2 * .92)).astype(np.float32)); c = np.repeat(C, seg, 0)
    if tip is not None: c = c + (np.asarray(tip) - c) * (sm(.45, 1, t) * .6)[:, None]
    a = h.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, t[:, None]], 1).astype(np.float32).ravel()); h.materials.append(mat); o = bpy.data.objects.new(name, h); bpy.context.scene.collection.objects.link(o); return o
def seeds(P, F, n, want=None):  # n points spread over a skin; want(p): how many there, 0..1
    P = np.asarray(P); F = np.asarray(F); T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F; a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; x = np.cross(b - a, c - a); ar = np.linalg.norm(x, axis=1); ar[~np.isfinite(ar)] = 0
    if want is not None: ar = ar * np.clip(want((a + b + c) / 3), 0, None)
    i = R.choice(len(T), n, p=ar / ar.sum()); u, v = R.uniform(size=(2, n, 1)); s = np.sqrt(u); return a[i] * (1 - s) + b[i] * s * (1 - v) + c[i] * s * v
# ---- materials
def mat(name, col=(.8, .8, .8), rough=.6, attr=False, emit=None, ek=1, metal=0, sheen=0, sss=0, spec=.4, coat=0, trans=0, bump=None, alpha=None, ior=1.45):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); I = b.inputs; I['Base Color'].default_value = (*col, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Specular IOR Level'].default_value = spec; I['Sheen Weight'].default_value = sheen; I['Coat Weight'].default_value = coat; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = ior; I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = (.1, .04, .03)
    if attr: a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; N.links.new(a.outputs['Color'], I['Base Color'])
    if emit is not None: I['Emission Color'].default_value = (*emit, 1); I['Emission Strength'].default_value = ek
    if attr == 'glow': N.links.new(a.outputs['Color'], I['Emission Color']); I['Emission Strength'].default_value = ek
    if bump:
        sc, k, dist = bump[:3]; t = N.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = sc; t.inputs['Detail'].default_value = 8; c = N.nodes.new('ShaderNodeTexCoord'); N.links.new(c.outputs['Object'], t.inputs['Vector']); u = N.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = k; u.inputs['Distance'].default_value = dist; N.links.new(t.outputs['Fac'] if 'Fac' in t.outputs else t.outputs[0], u.inputs['Height']); N.links.new(u.outputs['Normal'], I['Normal'])
    return m
def furmat(name='fur', glow=0., rough=.55):  # light goes some way through it
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; N.nodes.clear(); a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; d = N.nodes.new('ShaderNodeBsdfDiffuse'); t = N.nodes.new('ShaderNodeBsdfTranslucent'); x = N.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = .42; g = N.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = rough; y = N.nodes.new('ShaderNodeMixShader'); y.inputs[0].default_value = .06; o = N.nodes.new('ShaderNodeOutputMaterial'); L = N.links.new
    L(a.outputs['Color'], d.inputs['Color']); L(a.outputs['Color'], t.inputs['Color']); L(d.outputs[0], x.inputs[1]); L(t.outputs[0], x.inputs[2]); L(x.outputs[0], y.inputs[1]); L(g.outputs[0], y.inputs[2]); last = y.outputs[0]
    if glow: e = N.nodes.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = glow; L(a.outputs['Color'], e.inputs['Color']); s = N.nodes.new('ShaderNodeAddShader'); L(last, s.inputs[0]); L(e.outputs[0], s.inputs[1]); last = s.outputs[0]
    L(last, o.inputs['Surface']); return m
def emit(name, col, k=1, attr=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; N.nodes.clear(); e = N.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*col, 1); e.inputs['Strength'].default_value = k; o = N.nodes.new('ShaderNodeOutputMaterial'); N.links.new(e.outputs[0], o.inputs['Surface'])
    if attr: a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; N.links.new(a.outputs['Color'], e.inputs['Color'])
    return m
# a painted sheet: an image as light, with holes where it is clear
def image(name, a): h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; b = np.ones((h, w, 4), np.float32); b[..., :a.shape[2]] = a; im.pixels.foreach_set(b.ravel()); im.pack(); return im
def sheet(name, a, at, size, rot=None, k=1., lit=False):
    im = image(name, a); m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; N.nodes.clear(); t = N.nodes.new('ShaderNodeTexImage'); t.image = im; t.extension = 'EXTEND'; e = N.nodes.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = k; c = N.nodes.new('ShaderNodeBsdfTransparent'); x = N.nodes.new('ShaderNodeMixShader'); o = N.nodes.new('ShaderNodeOutputMaterial'); L = N.links.new; L(t.outputs['Color'], e.inputs['Color']); L(t.outputs['Alpha'], x.inputs[0]); L(c.outputs[0], x.inputs[1]); L(e.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs['Surface'])
    w, h = size; P = np.array([[-w / 2, 0, -h / 2], [w / 2, 0, -h / 2], [w / 2, 0, h / 2], [-w / 2, 0, h / 2]]) ; P = (P if rot is None else P @ np.array(rot).T) + A(*at); ob = mesh(P, [[0, 1, 2, 3]], m, smooth=False, name=name, uv=[[0, 0], [1, 0], [1, 1], [0, 1]]); ob.visible_shadow = False; ob['flat'] = 1; return ob
# ---- the picture
def begin():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; s.view_settings.view_transform = 'Khronos PBR Neutral'; return s
def world(col, k=1): b = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = k
def camera(at, to, fov, roll=0, focus=None, f=2.8):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = at; q = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y'); o.rotation_euler = (q.to_matrix() @ Matrix.Rotation(roll, 3, 'Z')).to_euler(); c.angle = math.radians(fov); c.clip_end = 500; bpy.context.scene.camera = o
    if focus is not None: c.dof.use_dof = True; c.dof.focus_distance = (Vector(focus) - Vector(at)).length; c.dof.aperture_fstop = f
    return o
def light(kind, at, to, col, k, size=1, name='l'):
    l = bpy.data.lights.new(name, kind); l.color = col; l.energy = k
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def cut(s):  # for the art prints (prints.js): a figure alone, on nothing. KEEP, HIDE: which objects, by name
    import re; keep, hide = os.environ.get('KEEP'), os.environ.get('HIDE', '^$')
    for o in s.objects:
        if o.type != 'LIGHT' and (o.get('flat') or re.match(hide, o.name) or (keep and not re.match(keep, o.name))): o.hide_render = True
    s.camera.data.dof.use_dof = False; s.render.film_transparent = True
def render(out, size=1000, samples=96, bounces=6):
    s = bpy.context.scene; r = s.render; r.resolution_x = r.resolution_y = size; r.resolution_percentage = 100; s.cycles.samples = samples; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .02; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = bounces; s.cycles.transparent_max_bounces = 24; s.cycles.sample_clamp_indirect = 6; r.film_transparent = False; os.environ.get('CUT') and cut(s); r.image_settings.color_mode = 'RGBA' if os.environ.get('CUT') else 'RGB'; r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '16'; r.filepath = out; bpy.ops.render.render(write_still=True)
def args(): a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; return a[0], int(a[1]) if len(a) > 1 else 1000, int(a[2]) if len(a) > 2 else 64
