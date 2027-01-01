# THE PEOPLE, as people.js hands them over: meshes, pictures, joints. Skin with light in it, shine along the hair, weave in the cloth
import json, base64
from parts import *
def person(id, tone=(1, 1, 1), face=.55, skin_=.22, cloth=1., worn=None, skip=()):
    """tone: what colour the light on the face is; face: how much of the face is painted light. Gives the joints, by name"""
    J = json.load(open(f'art-src/mythics/people/{id}.json')); f4 = lambda s, k: np.frombuffer(base64.b64decode(s), np.float32).reshape(-1, k).astype(float); I = {}; M = {}
    for k, p in J['pics'].items(): im = bpy.data.images.new(k, p['w'], p['h'], alpha=True); im.colorspace_settings.name = 'sRGB'; im.pixels.foreach_set((np.frombuffer(base64.b64decode(p['d']), np.uint8) / 255).astype(np.float32)); im.pack(); I[k] = im
    for n, q in enumerate(J['out']):
        if any(x in q['mat'] for x in skip): continue
        P, N = f4(q['p'], 3), f4(q['n'], 3); P, N = (np.stack([X[:, 0], -X[:, 2], X[:, 1]], 1) for X in (P, N)); F = np.frombuffer(base64.b64decode(q['i']), np.uint32).reshape(-1, 3).astype(int); uv = None
        if q['uv']:
            uv = f4(q['uv'], 2)
            if q['tm']: t = np.array(q['tm']).reshape(3, 3).T; uv = uv @ t[:2, :2].T + t[:2, 2]
        if q['clear'] and q['face']: P = P + N * .0004 * (2 if 'ighlight' in q['mat'] else 1)
        key = (q['mat'], q['map'], tuple(q['colour'])); m = M.get(key)
        if m is None: m = M[key] = stuff(q, I, np.array(tone), face, skin_, cloth, worn or {})
        o = mesh(P, F, m, name=q['mat'] or 'worn', uv=uv)
        if len(o.data.vertices) == len(N): o.data.normals_split_custom_set_from_vertices(N)
        if q['clear']: o.visible_shadow = False
    return {k: v3(*v) for k, v in J['marks'].items()}
def stuff(q, I, tone, face, skin_, cloth, worn):
    c = A(*q['colour']); nm = q['mat']; hexc = '%02x%02x%02x' % tuple(int(round(255 * (12.92 * x if x < .0031308 else 1.055 * x ** (1 / 2.4) - .055))) for x in c)
    if q['worn'] and hexc in worn: return worn[hexc]
    isf = q['face']; skin = 'SKIN' in nm; hr = q['hair']; cl = 'CLOTH' in nm; gold = hexc in ('ffce4a', 'ffce3a')
    o = dict(rough=.45, spec=.3)
    if hr: o = dict(rough=.42, spec=.3, coat=.06)
    elif skin: o = dict(rough=.5, spec=.25, sss=.12)
    elif 'Horns' in nm: o = dict(rough=.25, coat=.6)
    elif 'Sole' in nm or 'Boot' in nm or 'Strap' in nm: o = dict(rough=.38, coat=.15)
    elif cl: o = dict(rough=.78, sheen=.03, spec=.22, bump=(420, .22 * cloth, .0016))
    elif gold: o = dict(rough=.20, metal=1., bump=(30, .1, .004))
    elif q['worn'] and hexc == 'f0dca8': o = dict(rough=.9, sheen=.3, bump=(260, .9, .004))
    elif q['worn'] and hexc == 'ffffff': o = dict(rough=.8, sss=.2)
    elif q['worn']: o = dict(rough=.1, coat=1., sss=.15)
    m = mat(nm or hexc, np.clip(c, 0, 1), **o); N = m.node_tree; L = N.links.new; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in N.nodes if n.type == 'OUTPUT_MATERIAL'); col = None; alp = None
    if q['map']: t = N.nodes.new('ShaderNodeTexImage'); t.image = I[q['map']]; x = N.nodes.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = np.minimum(c, 1.6); L(t.outputs['Color'], x.inputs[0]); col = x.outputs[0]; alp = t.outputs['Alpha']; L(col, b.inputs['Base Color'])
    last = b.outputs[0]; k = face if isf else skin_ if skin else .10 if hr else .0
    if 'EYE' in nm and 'White' not in nm: k = .9
    if k and col is not None:
        g = N.nodes.new('ShaderNodeVectorMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = tone * (.66 if isf or skin else 1.); L(col, g.inputs[0]); e = N.nodes.new('ShaderNodeEmission'); L(g.outputs[0], e.inputs[0]); x = N.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = k; L(last, x.inputs[1]); L(e.outputs[0], x.inputs[2]); last = x.outputs[0]
    if max(q['glow']) > .05:
        e = N.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*q['glow'], 1); e.inputs[1].default_value = 1
        if q.get('lights'): t2 = N.nodes.new('ShaderNodeTexImage'); t2.image = I[q['lights']]; y = N.nodes.new('ShaderNodeVectorMath'); y.operation = 'MULTIPLY'; y.inputs[1].default_value = q['glow']; L(t2.outputs['Color'], y.inputs[0]); L(y.outputs[0], e.inputs[0])
        x = N.nodes.new('ShaderNodeAddShader'); L(last, x.inputs[0]); L(e.outputs[0], x.inputs[1]); last = x.outputs[0]
    if alp is not None and (q['clear'] or q['cut']):
        if q['cut'] and not q['clear']: z = N.nodes.new('ShaderNodeMath'); z.operation = 'GREATER_THAN'; z.inputs[1].default_value = q['cut']; L(alp, z.inputs[0]); alp = z.outputs[0]
        T = N.nodes.new('ShaderNodeBsdfTransparent'); x = N.nodes.new('ShaderNodeMixShader'); L(alp, x.inputs[0]); L(T.outputs[0], x.inputs[1]); L(last, x.inputs[2]); last = x.outputs[0]
    L(last, out.inputs[0]); return m
# ---- cloth that flies: w wide, along P, folded
def cloth(P, w, mat_, up=(0, 0, 1), n=420, m=90, fold=.25, folds=3.2, name='cloth', seed=0., col=None, th=.002):
    C = fine(P, n); T, U, S_ = frames(C, up); t = np.linspace(0, 1, n)[:, None]; a = np.linspace(-1, 1, m)[None]; ww = np.array([w(x) for x in t[:, 0]])[:, None] if callable(w) else w; h = fold * ww * (np.sin(a * folds * 2.2 + t * 7 + seed + 1.5 * np.sin(t * 5 + seed)) * .5 + .30 * (1 - 2 * np.abs(np.sin(a * 5.3 + t * 11 + seed * 2 + 2.2 * noise(np.stack([a * 1.1 + 0 * t, t * 6 + 0 * a, 0 * a + 0 * t + seed + 9], -1))))) + .10 * np.sin(a * 17 + t * 23 + 3 * np.sin(t * 9)) + .5 * noise(np.stack([a * 1.6 + 0 * t, t * 9 + 0 * a, 0 * a + 0 * t + seed], -1))) * (.4 + .6 * t); V = C[:, None] + U[:, None] * (a * ww)[..., None] * .92 + S_[:, None] * h[..., None]; i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'); q = lambda x, y: (x * m + y).ravel(); o = mesh(V.reshape(-1, 3), np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], 1), mat_, name=name, uv=np.stack([np.tile(a[0] * .5 + .5, n), np.repeat(t[:, 0], m)], 1), col=None if col is None else col(np.repeat(t[:, 0], m), np.tile(a[0], n))); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = th; return o
def silk(name, rough=.62):  # threads both ways, no gloss but along the folds, and light comes through it
    m = mat(name, attr=True, rough=rough, sheen=.25, spec=.28, sss=.12); N = m.node_tree; L = N.links.new; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); uv = N.nodes.new('ShaderNodeUVMap'); last = None
    for d, sc in (('X', 52.), ('Y', 420.)): w = N.nodes.new('ShaderNodeTexWave'); w.bands_direction = d; w.inputs['Scale'].default_value = sc; L(uv.outputs[0], w.inputs['Vector']); u = N.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .35; u.inputs['Distance'].default_value = .0009; L(w.outputs[1], u.inputs['Height']); last and L(last.outputs[0], u.inputs['Normal']); last = u
    L(last.outputs[0], b.inputs['Normal']); return m
