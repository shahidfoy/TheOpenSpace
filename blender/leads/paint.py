"""Paints textures by position: every texel knows where on the body it lies, so a stitch follows a hem and a seam
runs on across the pieces, wherever they are in the picture."""
from lib import *
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
_rng = np.random.default_rng(3); _G = _rng.random((32, 32, 32), np.float32)
def noise(P):
    i = np.floor(P).astype(int); f = (P - i).astype(np.float32); f = f * f * (3 - 2 * f); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                r = r + w * _G[(i[:, 0] + dx) % 32, (i[:, 1] + dy) % 32, (i[:, 2] + dz) % 32]
    return r
def fbm(P, o=3): return sum(noise(P * 2 ** k + 7.3 * k) / 2 ** k for k in range(o)) / sum(1 / 2 ** k for k in range(o))

def unwrap(o, margin=.004, angle=60):
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UVMap'); use(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=margin); bpy.ops.object.mode_set(mode='OBJECT')

def occlusion(obs, all_obs, rays=28, far=.07, seed=1):
    """how open the space over every vertex is: 1 open, 0 shut in"""
    tree = bvh(*all_obs); rnd = random.Random(seed); D = []
    while len(D) < rays:
        d = V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(); D.append(d)
    out = {}
    for o in obs:
        me = o.data; r = np.ones(len(me.vertices), np.float32)
        for v in me.vertices:
            n = v.normal; p = v.co + n * .0015; s = t = 0
            for d in D:
                k = d.dot(n)
                if k < 0: d = -d; k = -k
                if k < .1: continue
                h = tree.ray_cast(p, d, far); t += k; s += k * (1 if h[0] is None else h[3] / far)
            r[v.index] = s / t if t else 1
        out[o.name] = r
    return out

DRAFT = 2 if 'draft' in __import__('sys').argv else 1
class Bake:
    crease = 36 # from how sharp a fold (degrees) an edge gets a drawn line
    def __init__(self, o, size, ao=None, uv=0):
        size //= DRAFT; me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); self.size = size
        L = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', L); Vi = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', Vi)
        Pi = np.zeros(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', Pi)
        co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        no = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
        uvs = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[uv].data.foreach_get('uv', uvs); uvs = uvs.reshape(-1, 2)
        a = me.attributes.get('part'); prt = np.zeros(len(me.polygons), np.int32)
        if a: a.data.foreach_get('value', prt)
        T = uvs[L].reshape(-1, 3, 2) * size - .5; S = size
        self.P = np.zeros((S, S, 3), np.float32); self.N = np.zeros((S, S, 3), np.float32); self.id = np.full((S, S), -1, np.int16); self.A = np.ones((S, S), np.float32)
        aov = ao if ao is not None else np.ones(len(co), np.float32)
        Vt = Vi.reshape(-1, 3)
        for k in range(nt):
            t = T[k]; x0, y0 = np.floor(t.min(0) - .7).astype(int); x1, y1 = np.ceil(t.max(0) + .7).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, S - 1), min(y1, S - 1)
            if x1 < x0 or y1 < y0: continue
            d = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
            if abs(d) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            b1 = ((X - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (Y - t[0, 1])) / d
            b2 = ((t[1, 0] - t[0, 0]) * (Y - t[0, 1]) - (X - t[0, 0]) * (t[1, 1] - t[0, 1])) / d
            b0 = 1 - b1 - b2; e = -.6 / max(math.sqrt(abs(d)), 1); m = (b0 >= e) & (b1 >= e) & (b2 >= e)
            if not m.any(): continue
            yy, xx = Y[m], X[m]; w = np.stack([b0[m], b1[m], b2[m]], 1).astype(np.float32); i = Vt[k]
            self.P[yy, xx] = w @ co[i]; self.N[yy, xx] = w @ no[i]; self.id[yy, xx] = prt[Pi[k]]; self.A[yy, xx] = w @ aov[i]
        self.edgelines(o, uvs, prt, self.crease)
        self.m = self.id >= 0; self.d = self.D[self.m]; self.p = self.P[self.m]; self.n = self.N[self.m]; self.n /= np.maximum(np.linalg.norm(self.n, axis=1, keepdims=True), 1e-6)
        self.i = self.id[self.m]; self.ao = self.A[self.m]; self.c = np.zeros((len(self.p), 3), np.float32); self.e = np.zeros_like(self.c)
    def edgelines(self, o, uvs, prt, angle=36):
        """how far (metres) every texel is from the nearest hard edge, rim or change of material"""
        S = self.size; me = o.data; ed = {}
        for f in me.polygons:
            for li, k in zip(f.loop_indices, f.edge_keys): ed.setdefault(k, []).append(f.index)
        cs = math.cos(math.radians(angle)); hard = {k for k, f in ed.items() if len(f) != 2 or me.polygons[f[0]].normal.dot(me.polygons[f[1]].normal) < cs or prt[f[0]] != prt[f[1]]}
        near = np.full((S, S, 2), -1e4, np.float32); L3 = L2 = 0
        for f in me.polygons:
            n = len(f.vertices); l0 = f.loop_start
            for i in range(n):
                a, b = f.vertices[i], f.vertices[(i + 1) % n]; u, v = uvs[l0 + i] * S - .5, uvs[l0 + (i + 1) % n] * S - .5; q = np.hypot(*(v - u)); L3 += (me.vertices[a].co - me.vertices[b].co).length; L2 += q
                if (min(a, b), max(a, b)) not in hard: continue
                t = np.linspace(0, 1, int(q * 1.5) + 2)[:, None]; P = u + (v - u) * t; I = np.clip(np.round(P).astype(int), 0, S - 1); near[I[:, 1], I[:, 0]] = P
        self.texel = L3 / max(L2, 1e-6); yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); d = np.hypot(near[..., 0] - xx, near[..., 1] - yy)
        for _ in range(int(min(14, .0045 / self.texel)) + 1):
            for sh in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                q = np.roll(near, sh, (0, 1)); e = np.hypot(q[..., 0] - xx, q[..., 1] - yy); m = e < d; near[m] = q[m]; d = np.where(m, e, d)
        self.D = d * self.texel
    def bevel(self, sel, light='#8a8c98', dark='#0d0d11', w=.0011, k=.75, kd=.9):
        """a dark contour on every hard edge and a thin light line beside it"""
        self.blend((1 - sm(w * .55, w * .95, self.d)) * kd * sel, dark); self.blend(sm(w * .9, w * 1.2, self.d) * (1 - sm(w * 1.9, w * 2.5, self.d)) * k * sel, light)
    def seam(self, d, sel, light='#6a6b76', dark='#101014', w=.0010, k=.55, stitch=None, thread='#7b7c88', off=.0052):
        """a sewn seam: dark line, light lip; stitch = a length along it, for a row of stitches at each side"""
        self.blend((1 - sm(w * .5, w, d)) * sel, dark); self.blend(sm(w * .9, w * 1.2, d) * (1 - sm(w * 1.8, w * 2.4, d)) * k * sel, light)
        if stitch is not None: self.blend((1 - sm(.0004, .0008, np.abs(d - off))) * (((stitch / .0075) % 1) < .62) * .8 * sel, thread)
    def wedge(self, a, b, w, sel, col='#121218', k=.55, depth=.03, light=None):
        """one drawn fold from a to b: widest near a, a point at b, crisp on one side and soft on the other"""
        a, b = np.array(a, np.float32), np.array(b, np.float32); ab = b - a; L = float(np.linalg.norm(ab)); u = ab / L; i = np.nonzero(sel)[0]; q = self.p[i] - a; t = q @ u; m = (t > -.004) & (t < L); i, q, t = i[m], q[m], t[m]
        if not len(i): return
        n = self.n[i]; s = np.cross(n, u); s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-5); r = q - t[:, None] * u; c = (r * s).sum(1); h = np.abs((r * n).sum(1)); f = t / L
        c = c + w * 1.2 * np.sin(np.pi * f) * .5; ww = w * np.sin(np.pi * np.clip(f, 0, 1) ** .55) ** .8 + 1e-5; g = c / ww
        self.blend(sm(-1.02, -.94, g) * (1 - sm(-.2, 1.0, g)) * (h < depth) * k, col, i)
        if light: self.blend(sm(-1.30, -1.22, g) * (1 - sm(-1.08, -1.0, g)) * (h < depth) * .5, light, i)
    def shape(self, pts, col, sel, at, tx, ty, size=1.0, depth=.05, soft=.0005, grow=0.0, k=1.0):
        """a flat cut shape laid on the cloth: pts in its own plane, set at a point with two directions"""
        i = np.nonzero(sel)[0]; q = self.p[i] - np.array(at, np.float32); tx, ty = V(tx).normalized(), V(ty).normalized(); n = tx.cross(ty); u, v, w = (q @ np.array(a, np.float32) for a in (tx, ty, n))
        P = np.array(pts, np.float32) * size; r = float(np.abs(P).max()) * 1.5 + grow; m = (np.abs(w) < depth) & (np.abs(u) < r) & (np.abs(v) < r); i, u, v = i[m], u[m], v[m]
        if not len(i): return
        d = np.full(len(i), 9., np.float32); ins = np.zeros(len(i), bool)
        for a, b in zip(P, np.roll(P, -1, 0)):
            e = b - a; t = np.clip(((u - a[0]) * e[0] + (v - a[1]) * e[1]) / max(float(e @ e), 1e-12), 0, 1); d = np.minimum(d, np.hypot(u - a[0] - e[0] * t, v - a[1] - e[1] * t))
            c = (a[1] > v) != (b[1] > v); ins ^= c & (u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1] if b[1] != a[1] else 1e-9) + a[0])
        s = np.where(ins, d, -d) + grow; self.blend(sm(-soft, soft, s) * k, col, i)
    def wolf(self, sel, at, tx, ty, size, white='#ece8e2', main='#ee6a1c', dark='#17171d', rim=.0022):
        """his sign: a wolf's head from the front, cut from flat pieces"""
        two = lambda h: [h, [(-x, y) for x, y in h]]; S = lambda pts, c, **k: self.shape(pts, c, sel, at, tx, ty, size, **k)
        half = [(0, .40), (.20, .50), (.56, 1.0), (.66, .42), (.82, .16), (1.0, -.16), (.76, -.18), (.80, -.44), (.54, -.44), (.36, -.76), (0, -1.0)]; full = half + [(-x, y) for x, y in half[-2:0:-1]]
        S(full, dark, grow=rim * 2.2); S(full, main, grow=rim); S(full, white)
        for h in two([(.33, .53), (.52, .84), (.57, .42)]): S(h, main)
        for h in two([(.12, -.10), (.24, .10), (.62, .22), (.50, -.02), (.30, -.12)]): S(h, dark)
        for h in two([(.26, -.03), (.33, .06), (.47, .10), (.40, -.02)]): S(h, main)
        S([(0, .34), (.09, .16), (0, -.22), (-.09, .16)], main)
        for h in two([(.20, .44), (.30, .30), (.17, .20)]) + two([(.94, -.13), (.50, -.10), (.70, -.16)]) + two([(.74, -.40), (.42, -.24), (.56, -.40)]): S(h, main)
        S([(.15, -.52), (-.15, -.52), (-.08, -.66), (0, -.72), (.08, -.66)], dark)
        for h in two([(.02, -.72), (.26, -.62), (.03, -.80)]): S(h, dark)
    def part(self, *names): return np.isin(self.i, [part_id(x) for x in names])
    def fill(self, sel, col): self.c[sel] = hexc(col) if isinstance(col, str) else col
    def blend(self, w, col, sel=None):
        c = hexc(col) if isinstance(col, str) else np.asarray(col, np.float32)
        if sel is None: self.c += (c - self.c) * w[:, None]
        else: self.c[sel] += (c - self.c[sel]) * w[:, None]
    def glow(self, w, col, sel=None):
        c = hexc(col)
        if sel is None: self.e = np.maximum(self.e, c * w[:, None])
        else: self.e[sel] = np.maximum(self.e[sel], c * w[:, None])
    def crosses(self, marks, col, size=.011, w=.0016, parts=None, arms=2, depth=.012, bright=0):
        """a row of stitches: marks = [(centre, along, across)]"""
        sel = np.nonzero(self.part(*parts) if parts else np.ones(len(self.p), bool))[0]; Q = self.p[sel]
        for c, t, b in marks:
            q = Q - np.array(c, np.float32); near = np.abs(q).max(1) < size * 1.3
            if not near.any(): continue
            q = q[near]; x = q @ np.array(t, np.float32); y = q @ np.array(b, np.float32); n = V(t).cross(V(b)); z = np.abs(q @ np.array(n, np.float32))
            d = np.full(len(x), 9., np.float32)
            for k in range(arms):
                a = math.pi / arms * (k + (.5 if arms == 2 else 0)); u = x * math.cos(a) + y * math.sin(a); v = -x * math.sin(a) + y * math.cos(a)
                d = np.minimum(d, np.hypot(np.maximum(np.abs(u) - size * .72, 0), v))
            for g, cc, s in ((w * 1.7, None, .55), (w, col, 1)): # a dark edge, then the thread
                k = (1 - sm(g * .75, g * 1.25, d)) * (z < depth) * s
                self.blend(k, np.zeros(3, np.float32) if cc is None else cc, sel[near])
            if bright: self.glow((1 - sm(w * .6, w * 1.2, d)) * (z < depth) * bright, col, sel[near])
    def line(self, d, w, col, k=1.0, sel=None): # d: distance to a line, over all texels (or sel)
        a = (1 - sm(w * .6, w * 1.4, d)) * k; self.blend(a if sel is None else a * sel, col)
    def folds(self, sel, amount=.10, scale=(9, 9, 2.2), sharp=.12, seed=0.0):
        """painted folds: soft streaks with one crisp side"""
        q = self.p[sel]; f = fbm(q * np.array(scale, np.float32) + seed, 2); g = sm(.30, .70, f)
        k = f - .5; crease = np.exp(-(k / .012) ** 2) * sm(.35, .6, noise(q * 14 + seed)); lit = np.exp(-((k - .034) / .020) ** 2)
        self.c[sel] *= (1 + amount * (.55 * (g - .5) - 1.5 * crease + .6 * lit))[:, None]
    def finish(self, ao=.55, tint=(.86, .84, 1.0)):
        k = 1 - ao * (1 - np.clip(self.ao * 1.15, 0, 1)); self.c = self.c * (k[:, None] * (1 - (1 - k[:, None]) * (1 - np.array(tint, np.float32))))
    def image(self, name, out, emission=False, grow=10, half=True):
        S = self.size; a = np.zeros((S, S, 3), np.float32); a[self.m] = np.clip(self.e if emission else self.c, 0, 1); m = self.m.copy()
        for _ in range(0 if emission else grow): # bleed past the islands' edges
            s = np.zeros_like(a); n = np.zeros((S, S), np.float32)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                mm = np.roll(m, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * mm[..., None]; n += mm
            new = (~m) & (n > 0); a[new] = s[new] / n[new][:, None]; m |= new
        if not emission: a[~m] = a[m].mean(0)
        if half: a = a.reshape(S // 2, 2, S // 2, 2, 3).mean((1, 3))
        return save_png(name, a, out)

def save_png(name, a, out):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4); px = np.ones((h, w, 4), np.float32); px[..., :a.shape[2]] = a
    im.pixels.foreach_set(px.ravel()); im.filepath_raw = f'{out}/tex/{name}.png'; im.file_format = 'PNG'; os.makedirs(f'{out}/tex', exist_ok=True); im.save(); im.pack(); return im
def load_px(im):
    w, h = im.size; a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)

def edge_marks(o, where, inset=.016, step=.034, skip=.4, both=False):
    """places for stitches along the open edges of a sheet (call before it is given a thickness)"""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    es = [e for e in bm.edges if e.is_boundary and where((e.verts[0].co + e.verts[1].co) / 2)]
    left = set(es); marks = []
    while left:
        e = left.pop(); ch = [e.verts[0], e.verts[1]]; fc = [e.link_faces[0]]
        for end in (1, 0):
            while True:
                v = ch[-1] if end else ch[0]; nx = next((x for x in v.link_edges if x in left), None)
                if not nx: break
                left.discard(nx); w = nx.other_vert(v)
                if end: ch.append(w); fc.append(nx.link_faces[0])
                else: ch.insert(0, w); fc.insert(0, nx.link_faces[0])
        L = [0]
        for a, b in zip(ch, ch[1:]): L.append(L[-1] + (b.co - a.co).length)
        n = max(1, round((L[-1] - 0) / step)); k = 0
        for i in range(n):
            s = (i + .5) * L[-1] / n
            while k < len(L) - 2 and L[k + 1] < s: k += 1
            a, b = ch[k].co, ch[k + 1].co; p = a.lerp(b, (s - L[k]) / max(L[k + 1] - L[k], 1e-6)); t = (b - a).normalized(); nn = fc[k].normal
            q = nn.cross(t)
            if q.dot(fc[k].calc_center_median() - p) < 0: q = -q
            marks.append((p + q * inset, t, q))
    bm.free(); return marks
def path_marks(pts, tree, step=.03, closed=True):
    """places for stitches along a line of points, laid on the surface of tree"""
    P = [V(p) for p in pts] + ([V(pts[0])] if closed else []); L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
    n = max(1, round(L[-1] / step)); o = []; k = 0
    for i in range(n):
        s = (i + .5) * L[-1] / n
        while k < len(L) - 2 and L[k + 1] < s: k += 1
        p = P[k].lerp(P[k + 1], (s - L[k]) / max(L[k + 1] - L[k], 1e-6)); t = (P[k + 1] - P[k]).normalized(); q, nn, i_, d = tree.find_nearest(p); t = (t - nn * t.dot(nn)).normalized(); o.append((q, t, nn.cross(t)))
    return o

def hair_texture(name, out, root, mid, tip, shine, tip_from=.74, shine_k=1.0, S=1024, seed=5, line='#0b0b11', tip2=None):
    """four sorts of lock side by side, root at the top and tip at the bottom. Calm, as in cel animation: a dark root,
    one soft step across the lock, one or two long strand lines, and one thin broken band of shine (sorts 0 and 1)"""
    r = np.random.default_rng(seed); out_ = np.zeros((S, S, 3), np.float32); W = S // 4; y = np.linspace(1, 0, S, dtype=np.float32)[:, None]; x = np.linspace(-1, 1, W, dtype=np.float32)[None]
    y = 1 - y # 0 the root
    for k in range(4):
        c = hexc(root) + (hexc(mid) - hexc(root)) * sm(.0, .55, y)[..., None]; c = np.broadcast_to(c, (S, W, 3)).copy()
        t = sm(tip_from, 1.0, y) * np.ones((1, W), np.float32); c += (hexc(tip) - c) * (t * .45)[..., None]
        if k == 2 and tip2: # the locks underneath fade out in grey
            c += (hexc(tip2) - c) * (sm(.50, 1.0, y) * .80 * np.ones((1, W), np.float32))[..., None]
        bend = .30 + .12 * np.sin(y * 4 + k); c *= (1 - (.20 if k != 2 else 0) * sm(-.02, .02, x - bend))[..., None] # the side away from the light
        for j in range(2 if k != 2 else 0): # long strand lines that taper at both ends
            x0 = (-.45, .12)[j] + r.uniform(-.1, .1); y0, y1 = (.38, .55)[j] + r.uniform(-.05, .05), .985; q = np.clip((y - y0) / (y1 - y0), 0, 1); w = .030 * np.sin(np.pi * q ** .7) * (y > y0) * (y < y1) + 1e-6; d = np.abs(x - x0 * (1 - .6 * q))
            c += (hexc(line) - c) * ((1 - sm(w * .7, w, d)) * .75)[..., None]
        if k < 2: # the shine: a thin band whose edges run out in points, up and down
            m0 = (.235, .44)[k]; g_ = np.exp(-((y - m0 - .01) / .055) ** 2) * .22 * np.ones((1, W), np.float32)
            for j in range(9): # fine strokes along the hair, long ones among short ones
                x0 = -.72 + j * .18 + r.uniform(-.05, .05); hl = r.uniform(.022, .050) if j % 3 else r.uniform(.055, .085); hw = r.uniform(.045, .085); q = np.clip(1 - ((y - m0 - r.uniform(-.012, .018)) / hl) ** 2, 0, 1); g_ = np.maximum(g_, (1 - sm(hw * .75, hw, np.abs(x - x0) / np.maximum(q, 1e-3) ** .8)) * (q > 0) * r.uniform(.65, 1.0))
            c += (hexc(shine) - c) * (g_ * shine_k)[..., None]
        out_[:, k * W:(k + 1) * W] = c
    return save_png(name, np.clip(out_, 0, 1), out)
def sheet_texture(name, out, base, light, deep, tip, line, grey, S=1024, seed=3):
    """for hair made of broad sheets: nearly one colour. A lighter band where the crown turns, with a few big teeth; deeper
    towards the points, a soft drawn edge, one crease. 0 the sheets, 1 what lies underneath, 2 the nape, 3 the cap"""
    r = np.random.default_rng(seed); o = np.zeros((S, S, 3), np.float32); W = S // 4; y = np.linspace(0, 1, S, dtype=np.float32)[:, None]; x = np.linspace(-1, 1, W, dtype=np.float32)[None]; one = np.ones((S, W), np.float32)
    for k in range(4):
        c = np.broadcast_to(hexc(base), (S, W, 3)).copy(); mix_ = lambda col, m: c + (hexc(col) - c) * (m * one)[..., None]
        c = mix_(deep, (1 - sm(.0, .16, y)) * .6)
        if k == 0:
            teeth = .34 + .035 * np.abs(((x * 2.2 + .3) % 2) - 1) + .03 * np.abs(((x * 5.1) % 2) - 1); top = .19 + .025 * np.abs(((x * 3.1 + .7) % 2) - 1)
            c = mix_(light, sm(top - .035, top + .035, y) * (1 - sm(teeth - .008, teeth + .012, y)) * .75)
        if k in (1, 3): c = mix_(deep, .75)
        c = mix_(tip, sm(.62, 1.0, y) * (.55 if k == 0 else .25))
        if k == 2: c = mix_(grey, sm(.60, .98, y) * .85)
        c = mix_(line, sm(.80, .97, np.abs(x)) * (.70 if k != 3 else 0) * sm(.12, .4, y)) # the drawn edge
        q = np.clip((y - .50) / .48, 0, 1); w = .035 * np.sin(np.pi * q ** .8) + 1e-6
        if k in (0, 2): c = mix_(line, (1 - sm(w * .6, w, np.abs(x - .30 * (1 - q)))) * (y > .5) * .55)
        o[:, k * W:(k + 1) * W] = c
    return save_png(name, np.clip(o, 0, 1)[::-1].copy(), out) # (the first row is the bottom one)
def hair_uv(o):
    me = o.data; hv = me.attributes['hv'].data
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    for l in me.loops: a, b, k = hv[l.vertex_index].vector; me.uv_layers[0].data[l.index].uv = ((int(k) % 4 + .5 + b * .47) / 4, 1 - clamp(a, .01, .985))

def material(name, im, emit=None, alpha=False, double=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; b.inputs['Metallic'].default_value = 0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if alpha: nt.links.new(t.outputs[1], b.inputs['Alpha'])
    if emit: e = nt.nodes.new('ShaderNodeTexImage'); e.image = emit; nt.links.new(e.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    m.use_backface_culling = not double; return m
def put(o, m): o.data.materials.clear(); o.data.materials.append(m); [setattr(f, 'material_index', 0) for f in o.data.polygons]

# ---------------------------------------------------------------- the face
def fill_from_round(a, bad):
    """fill the bad texels from the good ones round them: coarse to fine, so big holes are smooth and small ones exact"""
    H, W = bad.shape; w = (~bad).astype(np.float32)
    if min(H, W) <= 2: k = max(w.sum(), 1e-6); return np.where(bad[..., None], (a * w[..., None]).sum((0, 1)) / k, a)
    q = lambda x: x.reshape(H // 2, 2, W // 2, 2, *x.shape[2:]).sum((1, 3))
    n = q(w); c = q(a * w[..., None]) / np.maximum(n, 1e-6)[..., None]; c = fill_from_round(c, n == 0)
    up = c.repeat(2, 0).repeat(2, 1); up = sum(np.roll(up, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9
    return np.where(bad[..., None], up, a)
def grow_mask(m, n):
    for _ in range(n): m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m
def clean_skin(im, also=None):
    """Kuro's skin without the pen marks, the painted underwear and socks: only his plain skin shading is left"""
    a = load_px(im)[..., :3].copy(); bg = a[0, 0] if also is None else a[4, a.shape[1] // 2]
    dark = a.max(2) < .66; grey = (a[..., 0] - a[..., 2] < .06) & (a.max(2) < .9)
    bad = grow_mask(dark | grey, 6) | grow_mask(np.abs(a - bg).max(2) < .012, 2)
    if also is not None: bad |= also
    f = fill_from_round(a, bad); s = f
    for _ in range(12): s = np.where(bad[..., None], (s + sum(np.roll(s, d, x) for d in (1, -1) for x in (0, 1))) / 5, f)
    return s
def clean_face(im, out, name, tone=(1, 1, 1), mouth=None, calm=.75):
    H, W = im.size[1], im.size[0]; yy, xx = np.mgrid[0:H, 0:W]; my = H - 1 - 485 / 640 * H # the row of the mouth
    f = clean_skin(im, (np.abs(yy - my + 6) < 30) & (np.abs(xx - W / 2) < 95))
    red = np.clip((f[..., 0] - f[..., 1] - .13) * 7, 0, 1) * (np.abs(yy - .463 * H) < .09 * H) * (np.abs(xx - W / 2) < .30 * W) * calm; f += (hexc('#f3d3b8') - f) * red[..., None] # less red round the eyes
    f = f * np.array(tone, np.float32)
    hw = mouth or 80
    d = np.abs(yy - my - 2.0 * (1 - ((xx - W / 2) / hw) ** 2)); k = np.clip(1 - sm(1.2, 3.4, d), 0, 1) * (np.abs(xx - W / 2) < hw) * (.62 + .38 * np.abs(xx - W / 2) / hw)
    f += (hexc('#8f4a40') - f) * k[..., None]
    k = np.exp(-(((yy - my + 20) / 5) ** 2 + ((xx - W / 2) / 26) ** 2)) * .28; f += (hexc('#d98f80') - f) * k[..., None]
    return f
def eye_px(top, mid, low, pupil, W=2048, H=1024, cx=503, cy=510, rx=248, ry=282, rings=None, glow='#d8f6ff'):
    """an anime iris: deep shade under the lid, a clear body, a lit crescent below, a slit-like pupil"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); a = np.zeros((H, W, 4), np.float32); u, v = (xx - cx) / rx, (yy - cy) / ry; r = np.hypot(u, v)
    c = hexc(low) + (hexc(mid) - hexc(low)) * sm(-.80, .05, v)[..., None]; c = c + (hexc(top) - c) * sm(.02, .62, v)[..., None]
    ang = np.arctan2(v, u); ray = np.sin(ang * 19) * .5 + np.sin(ang * 31 + 1) * .5; c *= (1 + .16 * sm(.1, .5, ray) * sm(.42, .55, r) * (1 - sm(.80, .84, r)))[..., None]
    k = (1 - sm(-.02, .03, np.hypot(u / .80, (v + .20) / .70) - 1)) * sm(.0, .05, np.hypot(u / .80, (v - .02) / .66) - 1) * (v < 0); c += (hexc(glow) - c) * (k * .75)[..., None] # the crescent
    if rings:
        for q in (.40, .60, .80): c += (hexc(rings) - c) * ((1 - sm(.012, .028, np.abs(r - q))) * .95)[..., None]
        c += (hexc('#ffffff') - c) * (1 - sm(.14, .17, r))[..., None]
    else:
        p = 1 - sm(.96, 1.03, np.hypot(u / .30, (v - .03) / .46)); c += (hexc(pupil) - c) * p[..., None]; q = (1 - sm(.0, .05, np.abs(np.hypot(u / .30, (v - .03) / .46) - 1.14) - .06)) * .35; c += (hexc(top) - c) * q[..., None]
    lid = sm(-.02, .03, v - .46 + .16 * u * u); c += (hexc(pupil) - c) * (lid * .62)[..., None] # the lid's shadow, hard-edged
    k = sm(.885, .915, r); c += (hexc(pupil) - c) * (k * .95)[..., None]
    a[..., :3] = np.clip(c, 0, 1); a[..., 3] = 1 - sm(.985, 1.005, r); return a
def brow_px(thick, W=1024, H=256, straight=.5, col='#1a1a20'):
    a = np.zeros((H, W, 4), np.float32); a[..., :3] = hexc(col); yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); yy = H - 1 - yy
    x = np.where(xx < W / 2, xx, W - 1 - xx); t = np.clip((x - 82) / (452 - 82), 0, 1) # 0 outer end, 1 inner end
    mid = 150 - 26 * np.sin(np.pi * np.clip(t * .8, 0, 1)) * (1 - straight * .6) - 4 * t; w = thick * np.clip(t * 2.2, 0, 1) ** .8 * (1 - .25 * sm(.85, 1, t))
    a[..., 3] = (1 - sm(-1.5, 1.5, np.abs(yy - mid) - w)) * (x > 84) * (x < 450); return a
def glint_px(W=1024, H=512, spots=((206, 320, 27, 30), (236, 348, 10, 10), (300, 190, 15, 17))):
    a = np.zeros((H, W, 4), np.float32); a[..., :3] = 1; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    for cx in (0, 520):
        for x, y, rx, ry in spots: a[..., 3] = np.maximum(a[..., 3], 1 - sm(.9, 1.1, np.hypot((xx - x - cx) / rx, (yy - y) / ry)))
    return a

def lacquer(out, S=256):
    """what a glossy thing mirrors, by the way it faces (a matcap, added to its colour): a tall window to the left, a
    smaller one, a bright horizon low down and a cool edge all round. For places without the street's own light"""
    y, x = np.mgrid[S - 1:-1:-1, 0:S].astype(np.float32); x = (x + .5) / S * 2 - 1; y = (y + .5) / S * 2 - 1; r = np.hypot(x, y); a = np.zeros((S, S, 3), np.float32)
    box = lambda cx, cy, w, h, t, e=.02: (lambda u, v: (1 - sm(w - e, w + e, np.abs(u))) * (1 - sm(h - e, h + e, np.abs(v))))((x - cx) * math.cos(t) + (y - cy) * math.sin(t), -(x - cx) * math.sin(t) + (y - cy) * math.cos(t))
    win = box(-.42, .46, .13, .22, .5) * (1 - .8 * box(-.42, .46, .012, .3, .5, .008)); a += win[..., None] * np.float32([.62, .64, .68]); a += (box(.50, .30, .035, .20, -.45) * .34)[..., None]
    a += (np.exp(-((r - .86) / .07) ** 2) * sm(-.2, -.7, y) * .30)[..., None] * np.float32([1, .75, .55]); a += (sm(.80, .98, r) * .32)[..., None] * np.float32([.75, .88, 1]); a[r > 1] = a[r <= 1].min()
    return save_png('lacquer', np.clip(a, 0, 1), out)
