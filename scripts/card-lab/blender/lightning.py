# LIGHTNING, after photographs of it: one thin white channel, kinked at every scale; branches a good deal thinner that fork, fork
# again and fade before they get anywhere; the colour only in the halo; and the cloud and the rain round it lit up
from parts import *
def kinks(a, b, r, lv, rough=.13):  # halfway between two points, again and again, each time a little aside
    P = np.array([a, b], float)
    for i in range(lv): d = P[1:] - P[:-1]; l = np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1); m = (P[1:] + P[:-1]) / 2 + n * np.clip(r.normal(size=(len(d), 1)), -2.2, 2.2) * rough * (1.15 if i < 2 else .95); Q = np.empty((len(P) * 2 - 1, 2)); Q[::2] = P; Q[1::2] = m; P = Q
    return P
def strike(a, b, seed, forks=9, w=1.):  # → lists of (points, how bright from root to end, how thick)
    r = np.random.default_rng(seed); M = kinks(a, b, r, 7); L = np.linalg.norm(A(*b) - A(*a)); out = [(M, np.ones(len(M)), w)]
    def grow_(P, dep, n, k, wd, reach):
        for _ in range(n):
            i = int(len(P) * r.uniform(.06, .92)); j = min(len(P) - 1, i + max(2, len(P) // 8)); d = unit(P[j] - P[i] + 1e-9); q = r.choice([-1, 1]) * r.uniform(.35, 1.05); d = A(d[0] * math.cos(q) - d[1] * math.sin(q), d[0] * math.sin(q) + d[1] * math.cos(q)); l = reach * r.uniform(.35, 1.) * (1 - .5 * i / len(P)); B = kinks(P[i], P[i] + d * l, r, 6 if dep == 0 else 5, .15); t = np.linspace(0, 1, len(B)); out.append((B, k * (1 - t) ** .8 + .03, wd)); dep < 2 and grow_(B, dep + 1, r.integers(2, 5) if dep == 0 else r.integers(0, 3), k * .5, wd * .62, l * .5)
    grow_(M, 0, forks, .42, .30 * w, L * .42); return out
def soft(im, s):  # blurred, s in parts of its width
    n = im.shape[0]; p = np.pad(im, n // 2); f = np.fft.rfft2(p); y = np.fft.fftfreq(2 * n)[:, None]; x = np.fft.rfftfreq(2 * n)[None]; return np.fft.irfft2(f * np.exp(-2 * (np.pi * s * n) ** 2 * (x * x + y * y)), s=p.shape)[n // 2:-(n // 2), n // 2:-(n // 2)].clip(0)
def shine(name, c, at, size, k=1., rot=None):  # a picture that only adds light
    o = sheet(name, np.concatenate([c, np.ones((*c.shape[:2], 1))], -1), at, size, rot, k); N = o.data.materials[0].node_tree; q = lambda t: next(n for n in N.nodes if n.type == t); ad = N.nodes.new('ShaderNodeAddShader'); N.links.new(q('EMISSION').outputs[0], ad.inputs[0]); N.links.new(q('BSDF_TRANSPARENT').outputs[0], ad.inputs[1]); N.links.new(ad.outputs[0], q('OUTPUT_MATERIAL').inputs[0]); return o
def lightning(bolts, y, size, mid, hue, th=.012, glow=1., cloud=.8, n=640, seed=1, core=(1, 1, 1)):
    """bolts: from strike(), in metres across (x) and up (z). y: how far off; size, mid: what of it the halo covers"""
    el = emit('bolt', (1, 1, 1), 1, True); by = {}; im = np.zeros((n, n)); core = A(*core)
    for P, k, w in (q for b in bolts for q in b):
        by.setdefault(len(P), []).append((P, k, w)); s = np.linspace(0, len(P) - 1, len(P) * 7); X = np.stack([np.interp(s, np.arange(len(P)), P[:, i]) for i in (0, 1)], 1); kk = np.interp(s, np.arange(len(P)), k) * w * np.linalg.norm(np.gradient(X, axis=0), axis=1); i = ((X[:, 0] - mid[0]) / size + .5) * (n - 1); j = ((X[:, 1] - mid[1]) / size + .5) * (n - 1); ok = (i > 0) & (i < n - 1) & (j > 0) & (j < n - 1); np.add.at(im, (j[ok].astype(int), i[ok].astype(int)), kk[ok] / size)
    for q in by.values():
        P = np.stack([np.insert(a, 1, y, axis=1) for a, _, _ in q]); K = np.stack([b for _, b, _ in q])[..., None]; main = np.array([w > .5 for *_, w in q])[:, None, None]; C = np.where(main, core * 26 + hue * 3, (core * .55 + hue * .6) * 15) * K
        for mn in (True, False):
            i = [x for x, (*_, w) in enumerate(q) if (w > .5) == mn]
            if i: strands(P[i], C[i], np.array([q[x][2] for x in i]) * th, el, 'bolt', .25 if mn else .8).visible_shadow = False
    im *= n; f = (fbm(np.stack([*[g * 5 for g in grid(n)], np.full((n, n), seed * 3.3)], -1), 5) * .9 + .75).clip(.12, 1.8); u, v = grid(n); edge = sm(0, .12, u) * sm(1, .88, u) * sm(0, .10, v) * sm(1, .90, v)
    a, b, c_, d = soft(im, .0022), soft(im, .010), soft(im, .045), soft(im, .15); g = (hue * .5 + core * .5) * (a * .8)[..., None] + hue * (b * 1.1 + c_ * 2.6 * (1 - cloud + cloud * f) + d * 7.0 * (1 - cloud + cloud * f ** 1.5))[..., None]; shine('halo', g * edge[..., None] * glow, (mid[0], y + .05, mid[1]), (size, size))
def arcs(c, ends, r, hue, hot, w, k=10.):  # what leaps from a core to its splinters: the same, in the small, and in space
    L = []; C = []; W = []
    for e in ends:
        P = np.array([c, e], float)
        for i in range(5): d = P[1:] - P[:-1]; l = np.linalg.norm(d, axis=1, keepdims=True); m = (P[1:] + P[:-1]) / 2 + R.normal(size=d.shape) * l * .12; Q = np.empty((len(P) * 2 - 1, 3)); Q[::2] = P; Q[1::2] = m; P = Q
        t = np.linspace(0, 1, 33)[:, None]; L.append(P); C.append((hot + (hue - hot) * t) * (1.2 - t * .9)); W.append(w)
        for _ in range(3): i = R.integers(4, 26); d = (P[i + 4] - P[i]); d = d + R.normal(size=3) * np.linalg.norm(d) * .9; s = np.linspace(0, 1, 33)[:, None]; B = P[i] + d * s * R.uniform(.8, 2.); j = np.cumsum(R.normal(size=(33, 3)), 0); j = (j - j[0]) * np.linalg.norm(d) * .035; L.append(B + j); C.append((hue * .8 + hot * .2) * (1 - s) * .7); W.append(w * .4)
    o = strands(np.stack(L), np.stack(C), np.array(W), emit('arc', (1, 1, 1), k, True), 'arc', .5); o.visible_shadow = False; return o
