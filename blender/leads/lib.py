"""Shared tools for building the two lead characters (toma.py, sena.py) on a VRoid body.

Axes after import: the model faces +Y, its left is -X, up is +Z. Metres.
"""
import bpy, bmesh, math, os, random, shutil, tempfile
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.environ.get('LEADS_OUT', 'D:/TAMAMO/game-assets/characters/leads')

V = Vector
lerp = lambda a, b, t: a + (b - a) * t
clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x))
def smooth(a, b, x):
    t = clamp((x - a) / (b - a)) if a != b else float(x >= b)
    return t * t * (3 - 2 * t)
def curve(pts, x):
    """piecewise smooth interpolation through [(x, value or tuple)]"""
    if x <= pts[0][0]: return pts[0][1]
    for (a, va), (b, vb) in zip(pts, pts[1:]):
        if x <= b:
            t = smooth(a, b, x)
            return tuple(lerp(p, q, t) for p, q in zip(va, vb)) if isinstance(va, tuple) else lerp(va, vb, t)
    return pts[-1][1]
def bez(p, t):
    """a smooth curve through control points (Catmull-Rom), t in 0..1"""
    n = len(p) - 1; f = clamp(t) * n; i = min(int(f), n - 1); u = f - i
    a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n)]
    return 0.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)

# ---------------------------------------------------------------- the base
SOURCE = {} # the base's own hair, for locks.py
def load_base(vrm, lift=0.0, scale=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tmp = os.path.join(tempfile.mkdtemp(), 'base.glb'); shutil.copy(os.path.join(REPO, 'public/characters', vrm), tmp)
    bpy.ops.import_scene.gltf(filepath=tmp)
    ob = bpy.data.objects
    arm, face, body = ob['Armature'], ob['Face'], ob['Body']
    hair0 = next(o for o in ob if o.name.startswith('Hair') and o.type == 'MESH')
    for o in list(ob):
        if o not in (arm, face, body, hair0): bpy.data.objects.remove(o)
    M = Matrix.Translation((0, 0, lift)) @ Matrix.Scale(scale, 4)
    # the figure is a millimetre off its own middle
    dx = -(arm.data.bones['J_Bip_L_UpperLeg'].head_local.x + arm.data.bones['J_Bip_R_UpperLeg'].head_local.x) / 2
    M = M @ Matrix.Translation((dx, 0, 0))
    for o in (face, body): o.data.transform(M, shape_keys=True)
    arm.data.transform(M); hair0.data.transform(M); SOURCE['hair'] = hair0.data; bpy.data.objects.remove(hair0)
    use(arm); bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for b in list(eb):
        if b.name.startswith(('J_Sec', 'Hair', 'HairJoint')): eb.remove(b)
    r = eb['Root']; r.head.z -= lift; r.tail.z -= lift
    bpy.ops.object.mode_set(mode='OBJECT')
    b = body.data; skin = [i for i, m in enumerate(b.materials) if 'SKIN' in m.name][0]
    cut(body, lambda f: f.material_index == skin)
    keep = {b.name for b in arm.data.bones}
    for o in (face, body):
        for g in list(o.vertex_groups):
            if g.name not in keep: o.vertex_groups.remove(g)
    return arm, face, body

def use(o):
    bpy.context.view_layer.update()
    for x in list(bpy.context.view_layer.objects):
        if x: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def cut(o, keep):
    """keep only the faces for which keep(face) is true"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.index_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context='FACES')
    bm.to_mesh(o.data); bm.free(); o.data.update()

def bvh(*obs, sel=None):
    vs, fs = [], []
    for o in obs:
        n = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[n + i for i in p.vertices] for p in o.data.polygons if sel is None or sel(p.center)]
    return BVHTree.FromPolygons(vs, fs)

# ---------------------------------------------------------------- new objects
def make(name, verts, faces, part='', smooth_=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', [smooth_] * len(me.polygons))
    set_part(o, part or name)
    return o

PARTS = []
def part_id(p):
    if p not in PARTS: PARTS.append(p)
    return PARTS.index(p)
def set_part(o, p, sel=None):
    a = o.data.attributes.get('part') or o.data.attributes.new('part', 'INT', 'FACE')
    i = part_id(p)
    for f in o.data.polygons:
        if sel is None or sel(f): a.data[f.index].value = i

def shell(name, src, keep, off, smoothing=6, lo=0.004, tree=None):
    """a garment grown off the body: the faces keep(centre, weights) picks, moved out by off(co) and smoothed"""
    bm = bmesh.new(); bm.from_mesh(src.data)
    dl = bm.verts.layers.deform.active; names = [g.name for g in src.vertex_groups]
    def w(f):
        r = {}
        for v in f.verts:
            for g, x in v[dl].items(): r[names[g]] = r.get(names[g], 0) + x / len(f.verts)
        return r
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median(), w(f))], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bm.normal_update()
    for v, n in [(v, v.normal.copy()) for v in bm.verts]: v.co += n * off(v.co)
    relax(bm, smoothing)
    if tree: push(bm, tree, lo)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for m in src.data.materials: pass
    for f in me.polygons: f.use_smooth = True; f.material_index = 0
    for a in list(me.uv_layers): me.uv_layers.remove(a)
    set_part(o, name)
    return o

def relax(bm, n, k=0.5, sel=lambda v: True):
    for _ in range(n):
        new = {}
        for v in bm.verts:
            if not sel(v): continue
            if v.is_boundary:
                nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            else: nb = [e.other_vert(v) for e in v.link_edges]
            if nb: new[v] = v.co.lerp(sum((x.co for x in nb), V((0, 0, 0))) / len(nb), k)
        for v, c in new.items(): v.co = c

def push(bm, tree, lo):
    for v in bm.verts:
        p, n, i, d = tree.find_nearest(v.co)
        if p is None: continue
        s = (v.co - p).dot(n)
        if s < lo: v.co += n * (lo - s)

def bisect(o, co, no, where=lambda c: True, drop=True):
    """cut o along a plane and drop what lies on the normal's side, among the faces where(centre) picks"""
    bm = bmesh.new(); bm.from_mesh(o.data); co, no = V(co), V(no).normalized()
    fs = [f for f in bm.faces if where(f.calc_center_median())]
    g = list({x for f in fs for x in (f, *f.edges, *f.verts)})
    bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, dist=1e-4)
    if drop: bmesh.ops.delete(bm, geom=[f for f in bm.faces if where(f.calc_center_median()) and (f.calc_center_median() - co).dot(no) > 1e-5], context='FACES')
    bm.to_mesh(o.data); bm.free(); o.data.update()

def grid(name, P, part='', close=False, flip=False):
    """a sheet from rows of points; close joins the last column to the first"""
    R, C = len(P), len(P[0]); vs = [p for row in P for p in row]; fs = []
    for i in range(R - 1):
        for j in range(C if close else C - 1):
            a, b, c, d = i * C + j, i * C + (j + 1) % C, (i + 1) * C + (j + 1) % C, (i + 1) * C + j
            fs.append((a, d, c, b) if flip else (a, b, c, d))
    return make(name, vs, fs, part)

def frames(pts, up=V((0, 0, 1))):
    """for each point of a path: tangent, side, normal (no sudden twist)"""
    out = []; n = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if n is None:
            n = up - t * up.dot(t)
            if n.length < 1e-3: n = V((0, 1, 0)) - t * t.y
        else: n = n - t * n.dot(t)
        n.normalize(); out.append((t, t.cross(n), n.copy()))
    return out

def tube(name, pts, rad, sides=8, part='', closed=False, caps=True, up=V((0, 0, 1)), ell=(1, 1)):
    """a pipe along pts; rad is a number or rad(t); ell flattens it (side, normal)"""
    fr = frames(pts, up); n = len(pts); P = []
    for i, (p, (t, s, nn)) in enumerate(zip(pts, fr)):
        r = rad(i / (n - 1)) if callable(rad) else rad
        P.append([p + s * math.cos(a) * r * ell[0] + nn * math.sin(a) * r * ell[1] for a in [2 * math.pi * k / sides for k in range(sides)]])
    vs = [p for row in P for p in row]; fs = []
    for i in range(n if closed else n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides; j = (i + 1) % n
            fs.append((a, b, j * sides + (k + 1) % sides, j * sides + k))
    if caps and not closed: fs += [tuple(range(sides))[::-1], tuple((n - 1) * sides + k for k in range(sides))]
    return fix(make(name, vs, fs, part))

def fix(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o

def box(name, M, size, bevel=0.0, part='', seg=1):
    """a box of size (x, y, z) set by the matrix M"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES', profile=0.7)
    bm.transform(M); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); set_part(o, part or name)
    return o

def basis(p, x, z):
    """a matrix at p whose x axis is x and whose z axis is as near z as can be"""
    x = V(x).normalized(); z = V(z); z = (z - x * z.dot(x)).normalized(); y = z.cross(x)
    return Matrix.Translation(p) @ Matrix((x, y, z)).transposed().to_4x4()

def extrude_outline(name, pts2, M, depth, part=''):
    """a flat cut shape (points in x, y) given a thickness along z"""
    n = len(pts2); vs = [M @ V((x, y, s * depth / 2)) for s in (1, -1) for x, y in pts2]
    fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = fix(make(name, vs, fs, part, False)); bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free(); return o

def solid(o, thick, part_in, part_rim):
    """give a cloth sheet an inner side and a rim: thickness grows inward"""
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = -1; m.use_even_offset = False
    n = len(o.data.polygons); apply(o)
    a = o.data.attributes['part']; i, r = part_id(part_in), part_id(part_rim)
    for f in o.data.polygons:
        if f.index >= 2 * n: a.data[f.index].value = r
        elif f.index >= n: a.data[f.index].value = i
    return o

def apply(o):
    use(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def join(name, obs):
    obs = [o for o in obs if o]; use(obs[0])
    for o in obs: o.select_set(True)
    bpy.ops.object.join(); o = obs[0]; o.name = o.data.name = name; return o

# ---------------------------------------------------------------- weights
def weights_of(o, i):
    return {o.vertex_groups[g.group].name: g.weight for g in o.data.vertices[i].groups if g.weight > 1e-4}

class Skin:
    """the weights of one or more meshes, to be read at any point near them"""
    def __init__(self, *obs):
        self.w = []; self.kd = KDTree(sum(len(o.data.vertices) for o in obs))
        for o in obs:
            for v in o.data.vertices: self.kd.insert(v.co, len(self.w)); self.w.append(weights_of(o, v.index))
        self.kd.balance()
    def at(self, p, n=4):
        r = {}
        for co, i, d in self.kd.find_n(p, n):
            k = 1 / (d + 1e-3)
            for b, x in self.w[i].items(): r[b] = r.get(b, 0) + x * k
        return norm(r)

def norm(w):
    w = dict(sorted(w.items(), key=lambda x: -x[1])[:4]); s = sum(w.values()) or 1
    return {b: x / s for b, x in w.items()}
def mix(a, b, t):
    r = {k: x * (1 - t) for k, x in a.items()}
    for k, x in b.items(): r[k] = r.get(k, 0) + x * t
    return r

def bind(o, fn):
    """weigh every vertex by fn(co) -> {bone: weight}"""
    o.vertex_groups.clear(); gs = {}
    for v in o.data.vertices:
        for b, x in norm(fn(v.co)).items():
            if x < 0.004: continue
            if b not in gs: gs[b] = o.vertex_groups.new(name=b)
            gs[b].add([v.index], x, 'REPLACE')
    return o
def rigid(o, w): # every vertex the same
    w = norm(w if isinstance(w, dict) else {w: 1}); return bind(o, lambda p: w)
