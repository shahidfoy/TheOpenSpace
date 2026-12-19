"""Builds the street pedestrians' body parts, hair and clothes (procedural, MIT) and exports public/models/people.glb.

Run:  /home/claude/bpyenv/bin/python blender/build_people.py -- /tmp/people   (then draco-compress, see the end)

The pedestrians are drawn instanced (src/render/osm/streetPeople.js): one InstancedMesh per part, each posed per
person by the animation code. So every part here is a separate object, named by its key in that file, with its
origin at its joint, in the same frames and sizes the primitive fallback uses:
  hip joint at 0.86 m, thigh 0.40, shin 0.40, shoulder 1.37 (0.51 above the hip), upper arm 0.27, forearm 0.25,
  head joint 1.565 (the head's centre); a person faces -z (three.js), +x is their left.
Everything is written in three.js coordinates (y up, front -z) and converted on the way into Blender (glTF y-up
export converts it back).

Per-vertex data the people shader reads (glTF custom attributes, three.js lowercases them):
  _FX  vec3  a fixed colour (linear RGB) for this vertex
  _PZ  vec3  weights: x = the person's second colour, y = third colour, z = the fixed colour
             (base = the part's own instance colour; the shader mixes in that order)
  _PK  vec2  x = occlusion (0 none .. 1 black: folds, creases, under the collar), y = kind
             (0 cloth, 1 skin, 2 hair, 3 metal/plastic with a sharp highlight)
  _PH  vec2  hair: x = a random number per lock (the highlight band's jag), y = 0 root .. 1 tip
The head also has UVs: a front projection onto the face atlas the game draws at load time (eyes, brows, mouth).
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else '/tmp/people')
os.makedirs(OUT, exist_ok=True)
random.seed(7)

HIP, THIGH, SHIN, SHOULDER, UPPER, FORE, HEAD = 0.86, 0.4, 0.4, 1.37, 0.27, 0.25, 1.565
TAU = math.pi * 2


def B(p):  # three.js -> Blender
    return (p[0], -p[2], p[1])


def T(v):  # Blender -> three.js
    return Vector((v[0], v[2], -v[1]))


def lin(h):
    c = [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- mesh plumbing
OBJS = {}


def _apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me2 = bpy.data.meshes.new_from_object(ev)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me2
    bpy.data.meshes.remove(old)


def _recalc(me):
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()


def _attr(me, name, typ, vals):
    a = me.attributes.get(name) or me.attributes.new(name, typ, 'POINT')
    a.data.foreach_set('vector', [c for v in vals for c in v])


DEFAULT = dict(fx=(0, 0, 0), pz=(0, 0, 0), occ=0.0, kind=0, ph=(0, 0))


def build(name, verts, faces, subdiv=1, paint=None, solid=0.0, solid_off=-1.0, smooth=True, flip=False, recalc=True):
    """verts in three.js coordinates; paint(p, n) -> dict(fx, pz, occ, kind, ph) per vertex (three.js coords)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if recalc:
        _recalc(me)
    if solid:
        m = ob.modifiers.new('so', 'SOLIDIFY')
        m.thickness = solid
        m.offset = solid_off
        m.use_even_offset = True
        m.use_rim = True
    if subdiv:
        m = ob.modifiers.new('sd', 'SUBSURF')
        m.levels = subdiv
        m.render_levels = subdiv
        m.uv_smooth = 'PRESERVE_BOUNDARIES'
    if solid or subdiv:
        _apply_mods(ob)
    me = ob.data
    if recalc:
        _recalc(me)
    if flip:
        for p in me.polygons:
            p.flip()
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    paint_obj(ob, paint)
    return ob


def paint_obj(ob, paint):
    me = ob.data
    me.update()
    fx, pz, pk, ph = [], [], [], []
    for v in me.vertices:
        p = T(v.co)
        n = T(v.normal)
        d = dict(DEFAULT)
        if paint:
            d.update(paint(p, n) or {})
        fx.append(tuple(d['fx']))
        # zones are stored as signed distances (metres, + inside), so the shader can draw their edges crisp
        # wherever they fall inside a face; plain weights become a distance-like ramp through w = 0.5
        sd = d.get('sd') or tuple((w - 0.5) * 0.1 for w in d['pz'])
        pz.append(tuple(0.5 + 0.5 * max(-1.0, min(1.0, v * 20.0)) for v in sd))
        pk.append((d['occ'], float(d['kind'])))
        ph.append(tuple(d['ph']))
    _attr(me, '_fx', 'FLOAT_VECTOR', fx)
    _attr(me, '_pz', 'FLOAT_VECTOR', pz)
    _attr(me, '_pk', 'FLOAT2', pk)
    _attr(me, '_ph', 'FLOAT2', ph)


def join(name, objs):
    objs = [o for o in objs if o]
    if len(objs) == 1:
        objs[0].name = name
        objs[0].data.name = name
        OBJS[name] = objs[0]
        return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    ob = objs[0]
    ob.name = name
    ob.data.name = name
    OBJS[name] = ob
    return ob


def done(name, ob):
    ob.name = name
    ob.data.name = name
    OBJS[name] = ob
    return ob


# ---------------------------------------------------------------- shape builders
def sexp(c, p):
    return math.copysign(abs(c) ** (2.0 / p), c)


def ring(y, X, Zf, Zb=None, n=16, cx=0.0, cz=0.0, pf=2.0, pb=2.0, disp=None):
    """A closed loop at height y; theta 0 = front (-z), going towards +x (the person's left)."""
    Zb = Zf if Zb is None else Zb
    pts = []
    for j in range(n):
        th = j / n * TAU
        s, c = math.sin(th), math.cos(th)
        p = pf if c >= 0 else pb
        x = cx + X * sexp(s, p)
        z = cz - (Zf if c >= 0 else Zb) * sexp(c, p)
        v = Vector((x, y, z))
        if disp:
            v = disp(v, th)
        pts.append(v)
    return pts


def loft(rings, cap0=True, cap1=True, closed=True):
    n = len(rings[0])
    verts, faces = [], []
    for r in rings:
        verts += [tuple(p) for p in r]
    m = n if closed else n - 1
    for i in range(len(rings) - 1):
        for j in range(m):
            a, b = i * n + j, i * n + (j + 1) % n
            faces.append((a, b, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    if cap0:
        c = sum((Vector(p) for p in rings[0]), Vector()) / n
        verts.append(tuple(c))
        ci = len(verts) - 1
        for j in range(n):
            faces.append((ci, (j + 1) % n, j))
    if cap1:
        k = (len(rings) - 1) * n
        c = sum((Vector(p) for p in rings[-1]), Vector()) / n
        verts.append(tuple(c))
        ci = len(verts) - 1
        for j in range(n):
            faces.append((ci, k + j, k + (j + 1) % n))
    return verts, faces


def profile_loft(name, prof, n=16, subdiv=1, paint=None, cap0=True, cap1=True, solid=0.0, **kw):
    """prof: list of dicts for ring()."""
    rs = [ring(n=n, **p) for p in prof]
    v, f = loft(rs, cap0, cap1)
    return build(name, v, f, subdiv=subdiv, paint=paint, solid=solid, **kw)


def ellipsoid(name, c, r, nu=12, nv=8, paint=None, subdiv=0, rot=None):
    verts, faces = [], []
    for i in range(1, nv):
        ph = math.pi * i / nv
        for j in range(nu):
            th = TAU * j / nu
            v = Vector((math.sin(ph) * math.sin(th) * r[0], math.cos(ph) * r[1], -math.sin(ph) * math.cos(th) * r[2]))
            if rot:
                v = rot @ v
            verts.append(tuple(v + Vector(c)))
    top = len(verts)
    verts.append(tuple(Vector(c) + ((rot @ Vector((0, r[1], 0))) if rot else Vector((0, r[1], 0)))))
    verts.append(tuple(Vector(c) + ((rot @ Vector((0, -r[1], 0))) if rot else Vector((0, -r[1], 0)))))
    for i in range(nv - 2):
        for j in range(nu):
            a, b = i * nu + j, i * nu + (j + 1) % nu
            faces.append((a, b, b + nu, a + nu))
    for j in range(nu):
        faces.append((top, (j + 1) % nu, j))
        k = (nv - 2) * nu
        faces.append((top + 1, k + j, k + (j + 1) % nu))
    return build(name, verts, faces, subdiv=subdiv, paint=paint)


def tube(name, path, radius, n=8, subdiv=0, paint=None, flat=1.0, up=Vector((0, 0, 1)), cap=True, tip=False):
    """A tube along a list of points; radius(t) or a number; flat squashes the section along `up` x tangent."""
    rings = []
    m = len(path)
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(i + 1, m - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
        a = up.cross(t)
        if a.length < 1e-5:
            a = Vector((1, 0, 0)).cross(t)
        a.normalize()
        b = t.cross(a).normalized()
        r = radius(i / (m - 1)) if callable(radius) else radius
        rr = []
        for j in range(n):
            th = TAU * j / n
            rr.append(p + a * math.cos(th) * r + b * math.sin(th) * r * flat)
        rings.append(rr)
    if tip:
        v, f = loft(rings[:-1], cap, False)
        last = len(rings) - 2
        v.append(tuple(path[-1]))
        ti = len(v) - 1
        for j in range(n):
            f.append((last * n + j, last * n + (j + 1) % n, ti))
        return build(name, v, f, subdiv=subdiv, paint=paint)
    v, f = loft(rings, cap, cap)
    return build(name, v, f, subdiv=subdiv, paint=paint)


def bezier(p0, p1, p2, p3, k):
    p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
    out = []
    for i in range(k + 1):
        t = i / k
        u = 1 - t
        out.append(p0 * u * u * u + p1 * 3 * u * u * t + p2 * 3 * u * t * t + p3 * t * t * t)
    return out


# ---------------------------------------------------------------- painters
def skin(occ_fn=None):
    def f(p, n):
        return dict(kind=1, occ=occ_fn(p, n) if occ_fn else 0.0)
    return f


def cloth(trim=None, occ_fn=None, w3=None, fixed=None, metal=None):
    """trim(p, n) -> weight of the second colour; w3 -> third colour; fixed(p, n) -> (weight, rgb)."""
    def f(p, n):
        d = dict(kind=0, occ=occ_fn(p, n) if occ_fn else 0.0)
        w2 = trim(p, n) if trim else 0.0
        x3 = w3(p, n) if w3 else 0.0
        wf, col = (0.0, (0, 0, 0))
        if fixed:
            wf, col = fixed(p, n)
        if metal and metal(p, n) > 0.5:
            d['kind'] = 3
        d['pz'] = (w2, x3, wf)
        d['fx'] = col
        return d
    return f


# ---------------------------------------------------------------- head and face
# The head's profile (head frame: centre at 0, chin at -0.13, crown at +0.128): half-width, front and back depth.
HEADP = [
    (-0.133, 0.012, 0.050, 0.012),
    (-0.124, 0.034, 0.066, 0.028),
    (-0.108, 0.058, 0.082, 0.050),
    (-0.088, 0.082, 0.094, 0.072),
    (-0.062, 0.100, 0.104, 0.094),
    (-0.032, 0.110, 0.110, 0.110),
    (0.000, 0.114, 0.112, 0.118),
    (0.035, 0.116, 0.110, 0.122),
    (0.068, 0.110, 0.100, 0.118),
    (0.095, 0.094, 0.082, 0.100),
    (0.114, 0.068, 0.058, 0.072),
    (0.125, 0.036, 0.030, 0.038),
]


def head_r(y):
    """(X, Zf, Zb) of the skull at height y (head frame), clamped."""
    if y <= HEADP[0][0]:
        return HEADP[0][1:]
    for a, b in zip(HEADP, HEADP[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(mix(a[k], b[k], t) for k in (1, 2, 3))
    return (0.0, 0.0, 0.0)


def head_surface(d):
    """distance from the head centre to the skull along unit direction d (approx, by stepping out)."""
    r = 0.0
    for _ in range(40):
        r += 0.004
        p = d * r
        if p.y > 0.129 or p.y < -0.135:
            return r
        X, Zf, Zb = head_r(p.y)
        z = Zf if p.z < 0 else Zb
        if X <= 0 or (p.x / X) ** 2 + (p.z / max(z, 1e-4)) ** 2 > 1:
            return r
    return r


def head():
    def disp(v, th):
        # flatter cheeks, a soft cheekbone, a narrow chin that points forward a little
        y = v.y
        if v.z < 0:
            front = -v.z / 0.11
            # cheek fullness under the eyes
            v.x *= 1 + 0.03 * math.exp(-((y + 0.06) / 0.03) ** 2)
            # a little brow ridge and a nose bridge (tiny, it's anime)
            if abs(v.x) < 0.02 and -0.07 < y < -0.01:
                v.z -= 0.004 * (1 - abs(v.x) / 0.02) * math.sin((y + 0.07) / 0.06 * math.pi) * front
        return v
    prof = [dict(y=y, X=X, Zf=Zf, Zb=Zb, pf=2.3, pb=2.0, cz=0.0, disp=disp) for y, X, Zf, Zb in HEADP]
    for p in prof[:3]:
        p['cz'] = -0.012  # the chin sits forward
    ob = profile_loft('head', prof, n=16, subdiv=1, paint=None)
    # ears: little ovals on the sides, tucked under the hair mostly
    ears = [ellipsoid('ear', (s * 0.111, -0.022, 0.012), (0.014, 0.03, 0.02), nu=8, nv=6) for s in (-1, 1)]
    ob = join('head', [ob] + ears)

    def pnt(p, n):
        # a faint warm shade under the jaw and at the neck line; blush on the cheeks comes from the face atlas
        occ = 0.18 * smoothstep(-0.095, -0.13, p.y) * smoothstep(-0.02, 0.06, p.z)
        return dict(kind=1, occ=occ)
    paint_obj(ob, pnt)
    # the face atlas: a front projection, 0.26 m across, centred at (0, -0.02)
    me = ob.data
    uv = me.uv_layers.new(name='UVMap')
    co = [T(v.co) for v in me.vertices]
    vals = []
    for lp in me.loops:
        p = co[lp.vertex_index]
        vals += [0.5 + p.x / 0.26, 0.5 + (p.y + 0.02) / 0.26]
    uv.data.foreach_set('uv', vals)
    return ob


def face_mask():
    """a surgical face mask over the nose, mouth and chin, conforming to the face, with loops to the ears"""
    rings = []
    for i in range(7):
        y = mix(-0.04, -0.128, i / 6)
        rr = []
        for j in range(15):
            th = mix(-1.45, 1.45, j / 14)
            d = Vector((math.sin(th), 0.0, -math.cos(th)))
            d.y = y / 0.11
            d.normalize()
            r = head_surface(d) + 0.006 + 0.004 * math.cos(th)
            p = d * r
            if i == 0:
                p.y += 0.006 * (1 - abs(th) / 1.45)
            rr.append(p)
        rings.append(rr)
    v, f = loft(rings, False, False, closed=False)
    ob = build('mask', v, f, subdiv=0, solid=0.003, solid_off=1,
               paint=lambda p, n: dict(occ=0.12 * (0.5 + 0.5 * math.sin(p.y * 160)) * (1 if abs(p.x) < 0.07 else 0)))
    loops = [tube('loop', [Vector((s * 0.1, -0.05, -0.03)), Vector((s * 0.12, -0.03, 0.0)), Vector((s * 0.12, -0.06, 0.02)), Vector((s * 0.105, -0.095, -0.02))],
                  0.0018, n=4) for s in (-1, 1)]
    return join('mask', [ob] + loops)


def glasses():
    parts = []
    for sx in (-1, 1):
        cx, cy = sx * 0.046, -0.026
        z0 = -(head_r(cy)[1] * math.cos(0.42) + 0.013)
        pts = []
        for k in range(13):
            a = TAU * k / 12
            pts.append(Vector((cx + 0.027 * sexp(math.cos(a), 3.2), cy + 0.019 * sexp(math.sin(a), 3.2), z0 + 0.004 * abs(math.cos(a)) * sx * math.copysign(1, math.cos(a)))))
        parts.append(tube('rim', pts, 0.0022, n=4, paint=lambda p, n: dict(kind=3), cap=False))
        parts.append(tube('arm', [Vector((sx * 0.073, cy + 0.005, z0 + 0.008)), Vector((sx * 0.11, cy + 0.006, -0.04)), Vector((sx * 0.118, cy + 0.0, 0.03))], 0.002, n=4,
                          paint=lambda p, n: dict(kind=3)))
    parts.append(tube('bridge', bezier((-0.019, -0.02, -0.122), (-0.008, -0.014, -0.126), (0.008, -0.014, -0.126), (0.019, -0.02, -0.122), 4), 0.0018, n=4,
                      paint=lambda p, n: dict(kind=3)))
    return join('glasses', parts)


def neck():
    prof = [dict(y=y, X=X, Zf=X * 0.95, Zb=X * 1.05) for y, X in ((-0.01, 0.052), (0.02, 0.041), (0.06, 0.038), (0.1, 0.04))]
    return done('neck', profile_loft('neck', prof, n=12, subdiv=0, paint=skin(lambda p, n: 0.15 * smoothstep(0.07, 0.1, p.y))))


# ---------------------------------------------------------------- hair
HAIR_ALL = []


def scalp_point(th, el, out=0.012):
    """a point just outside the skull: th around (0 = front, +x left), el elevation (rad) from the centre."""
    d = Vector((math.sin(th) * math.cos(el), math.sin(el), -math.cos(th) * math.cos(el))).normalized()
    return d * (head_surface(d) + out), d


def push_out(p, clear):
    """push a point out of the skull (and out of the neck/shoulders below it) by `clear`."""
    p = Vector(p)
    if p.length < 1e-6:
        return p
    if p.y > -0.12:
        d = p.normalized()
        r = head_surface(d) + clear
        if p.length < r:
            p = d * r
    else:
        # below the jaw: stay outside a body column (neck, then shoulders/back/chest)
        sh = smoothstep(-0.13, -0.24, p.y)
        X = mix(0.06, 0.2, sh)
        Zf = mix(0.06, 0.13, sh)
        Zb = mix(0.07, 0.13, sh)
        z = Zf if p.z < 0 else Zb
        k = (p.x / X) ** 2 + (p.z / z) ** 2
        if k < 1:
            s = 1 / math.sqrt(max(k, 1e-6))
            p = Vector((p.x * s, p.y, p.z * s))
            p += Vector((p.x, 0, p.z)).normalized() * clear
    return p


def lock(root_th, root_el, ctrl, width, thick, segs=7, nsec=5, cup=0.35, out=0.006, clear=0.008, rnd=None,
         taper=1.4, tip_w=0.0, twist=0.0, path=None):
    """One lock of hair: a flat, tapered strip with a little thickness, from a root on the scalp along a bezier.
    ctrl: (p1, p2, p3) offsets: p1 relative to the root, p2 and p3 absolute (head frame)."""
    root, d = scalp_point(root_th, root_el, out)
    if path is None:
        p1 = root + Vector(ctrl[0])
        path = bezier(root, p1, ctrl[1], ctrl[2], segs)
    path = [path[0]] + [push_out(q, clear + thick * 0.5) for q in path[1:]]
    rnd = random.random() if rnd is None else rnd
    rings = []
    m = len(path)
    for i, p in enumerate(path):
        t = i / (m - 1)
        tg = (path[min(i + 1, m - 1)] - path[max(i - 1, 0)]).normalized()
        radial = Vector(p).normalized() if Vector(p).length > 1e-4 else d
        if p.y < -0.12:
            radial = Vector((p.x, 0, p.z)).normalized() if Vector((p.x, 0, p.z)).length > 1e-4 else radial
        wdir = tg.cross(radial)
        if wdir.length < 1e-4:
            wdir = Vector((1, 0, 0))
        wdir.normalize()
        if twist:
            wdir = (wdir * math.cos(twist * t) + radial * math.sin(twist * t)).normalized()
        ndir = wdir.cross(tg).normalized()
        w = width * mix(1.0, tip_w, t ** taper) * (0.85 + 0.15 * math.sin(t * math.pi))
        th_ = thick * mix(1.0, 0.25, t)
        rr = []
        for j in range(nsec):
            a = TAU * j / nsec
            cx, cy = math.cos(a), math.sin(a)
            # a lens section cupped round the head
            q = p + wdir * cx * w * 0.5 + ndir * (cy * th_ * 0.5 - cup * w * 0.5 * (cx * cx - 0.5) * 0.5)
            rr.append(q)
        rings.append(rr)
    v, f = loft(rings[:-1], True, False)
    last = len(rings) - 2
    v.append(tuple(path[-1]))
    ti = len(v) - 1
    for j in range(nsec):
        f.append((last * nsec + j, last * nsec + (j + 1) % nsec, ti))

    def pnt(pp, nn, rnd=rnd, path=path):
        # along: nearest path point index
        best, bi = 1e9, 0
        for i, q in enumerate(path):
            dd = (q - pp).length_squared
            if dd < best:
                best, bi = dd, i
        t = bi / (len(path) - 1)
        return dict(kind=2, ph=(rnd, t), occ=0.12 * (1 - smoothstep(0.0, 0.25, t)))
    return build('lock', v, f, subdiv=0, paint=pnt)


def hair_cap(name, low_front=0.05, low_side=-0.03, low_back=-0.09, out=0.014, rough=0.0, n=26, rows=8, top_flat=1.0,
             back_puff=0.0, side_puff=0.0):
    """The hair mass over the skull, down to a hairline that runs low_front -> low_side -> low_back."""
    rings = []
    for i in range(rows + 1):
        t = i / rows
        rr = []
        for j in range(n):
            th = TAU * j / n
            c = math.cos(th)  # 1 front, -1 back
            low = mix(low_side, low_front, c) if c > 0 else mix(low_side, low_back, -c)
            el_low = math.asin(max(-0.99, min(0.99, low / 0.12)))
            el = mix(el_low, math.pi / 2 * 0.999, t ** 0.9)
            d = Vector((math.sin(th) * math.cos(el), math.sin(el), -c * math.cos(el))).normalized()
            r = head_surface(d) + out * (1 + back_puff * max(0, -c) * math.sin(math.pi * t) + side_puff * abs(math.sin(th)) * math.sin(math.pi * t))
            if rough:
                r += rough * math.sin(th * 7 + t * 9) * math.sin(math.pi * t)
            p = d * r
            if top_flat != 1.0:
                p.y = p.y * mix(1.0, top_flat, smoothstep(0.3, 1.0, t))
            rr.append(p)
        rings.append(rr)
    v, f = loft(rings, False, True)

    def pnt(p, nn):
        return dict(kind=2, ph=(0.5 + 0.5 * math.sin(math.atan2(p.x, -p.z) * 9), 0.15), occ=0.0)
    return build(name, v, f, subdiv=0, paint=pnt)


def bangs(n=7, span=1.35, len_=0.115, width=0.05, tip_y=-0.005, sweep=0.0, center_part=False, thick=0.02, el=0.72, curve=0.02,
          blunt=False):
    """A fringe: one sheet cut into points, with a few locks over it for depth."""
    out = [fringe(span=span * 1.05, tip_y=tip_y, points=max(4, n - 1), sweep=sweep * 1.6, blunt=blunt, depth=0.028 if n > 6 else 0.034)]
    sel = set(random.sample(range(n), max(2, n // 3))) if not blunt else set()
    for i in range(n):
        u = (i / (n - 1) - 0.5) if n > 1 else 0.0
        th = u * span
        if center_part:
            th += math.copysign(0.08, u) if abs(u) > 1e-3 else 0.0
        root, d = scalp_point(th, el)
        ty = tip_y + (0.012 * (abs(u) * 2) ** 2 if not blunt else 0.0) + (0.008 * math.sin(i * 2.3) if not blunt else 0.0)
        tx = math.sin(th) * 0.11 + sweep * (0.6 + 0.4 * (1 - abs(u) * 2))
        tp = Vector((tx, ty, 0))
        tp.z = -(head_r(ty)[1] * math.cos(min(1.2, abs(tx) / 0.11 * 1.1)) + 0.016)
        mid = Vector((mix(root.x, tp.x, 0.5), mix(root.y, tp.y, 0.45) + 0.01, 0))
        mid.z = -(head_r(mid.y)[1] * math.cos(min(1.2, abs(mid.x) / 0.11)) + 0.03 + curve)
        if i not in sel:
            continue
        out.append(lock(th, el, ((0, 0.01, -0.04), mid, tp), width * (1.4 if not blunt else 1.45), thick, segs=7,
                        tip_w=0.55 if blunt else 0.05, taper=1.0 if blunt else 2.2))
    return out


def skull_at(th, y, off):
    """a point on the skull at angle th (0 front) and height y, pushed out by off (horizontally)"""
    X, Zf, Zb = head_r(y)
    c = math.cos(th)
    z = Zf if c >= 0 else Zb
    p = Vector((X * math.sin(th), y, -z * c))
    h = Vector((p.x, 0, p.z))
    if h.length > 1e-5:
        p += h.normalized() * off
    return p


def fringe(span=1.5, top_y=0.075, tip_y=0.0, points=6, depth=0.03, sweep=0.0, out=0.016, lift=0.035, blunt=False, puff=0.012):
    """the fringe as one curved sheet over the forehead, its lower edge cut into points (or straight, blunt)"""
    C = points * 4
    R = 6
    rings = []
    for i in range(R + 1):
        t = i / R
        rr = []
        for j in range(C + 1):
            u = j / C
            th = (u - 0.5) * span
            ph = u * points
            fr = ph - math.floor(ph)
            tri = 1 - abs(2 * fr - 1)            # 1 at a point, 0 between
            yb = tip_y + (0.0 if blunt else depth * (1 - tri) ** 1.3) + lift * (abs(u - 0.5) * 2) ** 2.2
            y = mix(top_y, yb, t)
            th2 = th + sweep * t * (1 - abs(u - 0.5))
            off = out + puff * math.sin(math.pi * min(1.0, t * 1.15)) + 0.004 * t
            rr.append(skull_at(th2, y, off))
        rings.append(rr)
    v, f = loft(rings, False, False, closed=False)
    rnd = [random.random() for _ in range(points + 1)]

    def pnt(p, n):
        th = math.atan2(p.x, -p.z)
        k = int(max(0, min(points, (th / span + 0.5) * points)))
        return dict(kind=2, ph=(rnd[k], 0.5 + 0.5 * smoothstep(top_y, tip_y, p.y)), occ=0.1 * smoothstep(top_y - 0.01, top_y + 0.01, p.y))
    return build('fringe', v, f, subdiv=0, paint=pnt)


def side_locks(length=0.13, width=0.042, fwd=0.0, curl=0.0, x=0.105, el=0.35, blunt=False, n=1, spread=0.25):
    """Locks framing the face in front of the ears."""
    out = []
    for s in (-1, 1):
        for k in range(n):
            th = s * (1.05 + k * spread)
            root, d = scalp_point(th, el)
            tip = Vector((s * (x + 0.012 * k + curl * 0.4), 0.02 - length, -0.06 + fwd + 0.03 * k))
            mid = Vector((s * (x + 0.02), mix(root.y, tip.y, 0.5), -0.05 + fwd + 0.025 * k))
            out.append(lock(th, el, ((s * 0.01, 0, -0.01), mid, tip), width, 0.014, segs=7, tip_w=0.5 if blunt else 0.0,
                            taper=1.0 if blunt else 1.3))
    return out


def back_locks(n=9, length=0.17, width=0.06, flare=0.03, el=0.1, span=(1.6, 4.68), flip=0.0, thick=0.016, wave=0.0,
               blunt=False, rnd_len=0.25, twist=0.0):
    """A row of locks round the back and sides of the head, hanging down."""
    out = []
    a0, a1 = span
    for i in range(n):
        th = mix(a0, a1, i / (n - 1))
        root, d = scalp_point(th, el)
        L = length * (1 + rnd_len * (random.random() - 0.5))
        hor = Vector((math.sin(th), 0, -math.cos(th)))
        tip = root + hor * (flare + flip) + Vector((0, -L, 0))
        mid = root + hor * (flare * 0.8 + 0.02) + Vector((0, -L * 0.5, 0))
        if wave:
            mid += hor.cross(Vector((0, 1, 0))) * wave * math.sin(i * 1.7)
        out.append(lock(th, el, (hor * 0.02 + Vector((0, 0.005, 0)), mid, tip), width, thick, segs=8,
                        tip_w=0.6 if blunt else 0.0, taper=1.0 if blunt else 1.5, twist=twist * (random.random() - 0.5)))
    return out


def top_spikes(n=7, length=0.09, width=0.055, back=0.6, up=0.02, el0=0.75, spread=1.0):
    """Short locks on the crown pointing back and out (male cuts)."""
    out = []
    for i in range(n):
        th = (i / max(1, n - 1) - 0.5) * 2.2 * spread
        el = el0 + 0.15 * math.sin(i * 2.1)
        root, d = scalp_point(th, el, 0.004)
        hor = Vector((math.sin(th), 0, -math.cos(th)))
        dirv = (Vector((0, 0, 1)) * back + hor * 0.4 + Vector((0, up, 0))).normalized()
        tip = root + dirv * length + d * 0.02
        mid = root + dirv * length * 0.5 + d * 0.025
        out.append(lock(th, el, (d * 0.015, mid, tip), width, 0.018, segs=5, out=0.004))
    return out


def tail(root_th, root_el, pts, width=0.075, thick=0.05, n=3, tie=True, spread=0.02):
    """A ponytail / twin tail: a bundle of a few thick locks along one path, with a hair tie at the root."""
    out = []
    root, d = scalp_point(root_th, root_el, 0.01)
    for k in range(n):
        off = Vector(((k - (n - 1) / 2) * spread, 0.0, 0.0))
        path = bezier(root + d * 0.01, root + d * 0.05 + off, Vector(pts[0]) + off * 1.5, Vector(pts[1]) + off * 2.2, 9)
        out.append(lock(root_th, root_el, None, width, thick, segs=9, nsec=7, cup=0.1, path=path, clear=0.01, taper=1.6))
    tie_ob = None
    if tie:
        c = root + d * 0.035
        tie_ob = ellipsoid('tie', tuple(c), (0.026, 0.026, 0.026), nu=10, nv=6,
                           paint=lambda p, n: dict(kind=0, pz=(1.0, 0, 0)))  # the second colour: the tie
    return out, tie_ob


def bun(c, r=0.06):
    ob = ellipsoid('bunball', c, (r, r * 0.85, r), nu=14, nv=9,
                   paint=lambda p, n: dict(kind=2, ph=(0.5 + 0.5 * math.sin(p.x * 120 + p.y * 80), 0.3)))
    return ob


def curls(n=16, r=0.035, out=0.03, el_range=(-0.1, 1.2), rough=1.0):
    obs = []
    for i in range(n):
        th = random.random() * TAU
        el = mix(el_range[0], el_range[1], random.random() ** 0.8)
        if math.cos(th) > 0.6 and el < 0.4:
            el = 0.45 + random.random() * 0.3  # keep the face clear
        p, d = scalp_point(th, el, out * 0.6)
        rr = r * (0.8 + 0.4 * random.random()) * rough
        obs.append(ellipsoid('curl', tuple(p), (rr, rr * 0.85, rr), nu=8, nv=6,
                             paint=lambda p_, n_, k=random.random(): dict(kind=2, ph=(k, 0.2))))
    return obs


def hair_styles():
    S = {}
    # short: a neat cut, a fringe, short sides, a few locks on the crown swept back
    random.seed(11)
    S['short'] = [hair_cap('cap', 0.07, -0.02, -0.075, out=0.016)] + bangs(6, span=1.25, len_=0.1, tip_y=0.018, width=0.052) \
        + side_locks(0.07, 0.04, x=0.108, el=0.3) + back_locks(8, 0.06, 0.06, flare=0.02, el=0.05, rnd_len=0.4) + top_spikes(6, 0.07, 0.06)
    # bob: chin length, full sides curling in, straight fringe
    random.seed(12)
    S['bob'] = [hair_cap('cap', 0.06, -0.04, -0.08, out=0.018, side_puff=0.4)] + bangs(8, span=1.45, tip_y=0.0, width=0.048, blunt=True) \
        + side_locks(0.16, 0.05, fwd=0.01, x=0.112, el=0.3, n=2, spread=0.35) + back_locks(11, 0.16, 0.06, flare=0.04, el=0.15, span=(1.3, 4.98), flip=-0.035, rnd_len=0.12)
    # long: past the shoulders, side locks down the front
    random.seed(13)
    S['long'] = [hair_cap('cap', 0.06, -0.03, -0.08, out=0.016)] + bangs(7, span=1.4, tip_y=-0.004, width=0.05, center_part=True) \
        + side_locks(0.3, 0.05, fwd=-0.02, x=0.115, el=0.3, n=2, spread=0.3) + back_locks(12, 0.48, 0.07, flare=0.05, el=0.25, span=(1.4, 4.88), rnd_len=0.15)
    # ponytail: pulled back, a high tail
    random.seed(14)
    tl, tie = tail(math.pi, 0.35, ((0, -0.05, 0.2), (0, -0.33, 0.2)), width=0.07, thick=0.045, n=3)
    S['pony'] = [hair_cap('cap', 0.06, -0.02, -0.07, out=0.011)] + bangs(7, span=1.35, tip_y=0.008, width=0.048) \
        + side_locks(0.14, 0.035, x=0.11, el=0.3) + tl + [tie]
    # twin tails: high on the sides, swinging out
    random.seed(15)
    S['twin'] = [hair_cap('cap', 0.06, -0.03, -0.08, out=0.012)] + bangs(7, span=1.4, tip_y=0.002, width=0.048, center_part=True) \
        + side_locks(0.15, 0.04, x=0.112, el=0.3)
    for s in (-1, 1):
        tl, tie = tail(s * 1.85, 0.55, ((s * 0.2, -0.05, 0.08), (s * 0.18, -0.4, 0.07)), width=0.065, thick=0.042, n=3)
        S['twin'] += tl + [tie]
    # bun: tied up on top, a few loose strands
    random.seed(16)
    S['bun'] = [hair_cap('cap', 0.06, -0.03, -0.07, out=0.011), bun((0, 0.12, 0.07), 0.06)] + bangs(6, span=1.3, tip_y=0.012, width=0.05) \
        + side_locks(0.17, 0.025, x=0.108, el=0.28)
    # curly: lots of round curls
    random.seed(17)
    S['curly'] = [hair_cap('cap', 0.07, -0.02, -0.07, out=0.02, rough=0.004)] + curls(22, 0.04, el_range=(-0.15, 1.3))
    # buzz: close-cropped
    random.seed(18)
    S['buzz'] = [hair_cap('cap', 0.075, -0.01, -0.07, out=0.006)]
    # side-swept fringe with one long lock in front
    random.seed(19)
    S['side'] = [hair_cap('cap', 0.065, -0.025, -0.075, out=0.016)] + bangs(6, span=1.2, tip_y=0.01, width=0.055, sweep=0.06) \
        + [lock(-1.05, 0.35, ((0.0, 0, -0.01), Vector((-0.115, -0.02, -0.07)), Vector((-0.1, -0.12, -0.07))), 0.04, 0.014)] \
        + back_locks(8, 0.08, 0.06, flare=0.02, el=0.05, rnd_len=0.3) + top_spikes(5, 0.07, 0.06)
    # wolf cut: shaggy layers, longer at the nape
    random.seed(20)
    S['wolf'] = [hair_cap('cap', 0.06, -0.03, -0.08, out=0.02, rough=0.003)] + bangs(7, span=1.4, tip_y=0.0, width=0.05) \
        + side_locks(0.15, 0.045, x=0.115, el=0.32, n=2, spread=0.35) + back_locks(9, 0.15, 0.07, flare=0.05, el=0.22, rnd_len=0.5) \
        + back_locks(7, 0.24, 0.065, flare=0.03, el=-0.05, span=(2.3, 3.98), rnd_len=0.3) + top_spikes(6, 0.08, 0.06, back=0.4, up=0.03)
    # hime: blunt fringe, blunt cheek locks, long straight back
    random.seed(21)
    S['hime'] = [hair_cap('cap', 0.06, -0.03, -0.08, out=0.015)] + bangs(8, span=1.4, tip_y=0.014, width=0.048, blunt=True) \
        + side_locks(0.15, 0.05, x=0.113, el=0.3, blunt=True) + back_locks(12, 0.5, 0.075, flare=0.04, el=0.25, span=(1.45, 4.83), blunt=True, rnd_len=0.04)
    # long waves
    random.seed(22)
    S['wavy'] = [hair_cap('cap', 0.06, -0.03, -0.08, out=0.02, side_puff=0.3)] + bangs(6, span=1.35, tip_y=0.004, width=0.052, sweep=0.02) \
        + side_locks(0.26, 0.055, fwd=-0.02, x=0.12, el=0.3, n=2, spread=0.3) + back_locks(11, 0.42, 0.075, flare=0.07, el=0.25, span=(1.4, 4.88), wave=0.035, twist=1.5)
    # mohawk: shaved sides, a crest of spikes
    random.seed(23)
    S['mohawk'] = [hair_cap('cap', 0.07, 0.0, -0.07, out=0.005)] + [
        lock(math.pi * (1 - i / 6) if i else 0.0, 0.95 - abs(i - 3) * 0.05, ((0, 0.04, 0), Vector((0, 0.18 - abs(i - 3) * 0.01, -0.09 + i * 0.04)),
             Vector((0, 0.2 - abs(i - 2.5) * 0.015, -0.06 + i * 0.045))), 0.05, 0.02, segs=5) for i in range(7)]
    # afro: a big round volume
    random.seed(24)
    S['afro'] = [hair_cap('cap', 0.07, -0.03, -0.07, out=0.07, rough=0.006, back_puff=0.3, side_puff=0.3)] + curls(16, 0.05, out=0.08, el_range=(0.1, 1.3))
    # messy: shaggy all over
    random.seed(25)
    S['messy'] = [hair_cap('cap', 0.065, -0.025, -0.075, out=0.018, rough=0.004)] + bangs(7, span=1.4, tip_y=0.01, width=0.05, sweep=0.02) \
        + side_locks(0.09, 0.045, x=0.112, el=0.3) + back_locks(10, 0.09, 0.065, flare=0.05, el=0.12, rnd_len=0.6, flip=0.03) \
        + top_spikes(9, 0.09, 0.06, back=0.2, up=0.05, spread=1.3)
    # side ponytail
    random.seed(26)
    tl, tie = tail(1.9, 0.2, ((0.2, -0.08, 0.04), (0.19, -0.36, 0.02)), width=0.07, thick=0.045, n=3)
    S['sidepony'] = [hair_cap('cap', 0.06, -0.03, -0.075, out=0.012)] + bangs(7, span=1.35, tip_y=0.004, width=0.05, sweep=-0.02) \
        + side_locks(0.16, 0.04, x=0.112, el=0.3) + tl + [tie]
    for k, objs in S.items():
        join(k, objs)


# ---------------------------------------------------------------- body
def torso(name, fem):
    # hip joint at 0 up to the neck at 0.53; shoulders at 0.51 (the arms hang from x = +-0.19)
    def disp(v, th, fem=fem):
        if fem and v.z < 0:
            for s in (-1, 1):
                d = ((v.x - s * 0.062) / 0.06) ** 2 + ((v.y - 0.33) / 0.065) ** 2
                v.z -= 0.032 * math.exp(-d * 1.4)
        if not fem and v.z < 0:
            d = ((v.y - 0.37) / 0.07) ** 2
            v.z -= 0.008 * math.exp(-d) * (1 - min(1, abs(v.x) / 0.15))
        # shoulder blades / back
        if v.z > 0 and 0.3 < v.y < 0.47:
            v.z += 0.006
        return v
    w = 0.92 if fem else 1.0
    prof = [
        dict(y=-0.065, X=0.152 * (1.03 if fem else 1), Zf=0.096, Zb=0.102),
        dict(y=-0.02, X=0.139 * (1.03 if fem else 1), Zf=0.089, Zb=0.095),
        dict(y=0.06, X=0.123 * (0.95 if fem else 1), Zf=0.08, Zb=0.084),
        dict(y=0.14, X=0.122 * (0.9 if fem else 1), Zf=0.078, Zb=0.08),
        dict(y=0.22, X=0.133 * w, Zf=0.085, Zb=0.083),
        dict(y=0.3, X=0.147 * w, Zf=0.095, Zb=0.087),
        dict(y=0.38, X=0.155 * w, Zf=0.095, Zb=0.088),
        dict(y=0.44, X=0.16 * w, Zf=0.086, Zb=0.083),
        dict(y=0.485, X=0.15 * w, Zf=0.075, Zb=0.075),
        dict(y=0.52, X=0.1, Zf=0.055, Zb=0.06),
        dict(y=0.555, X=0.05, Zf=0.042, Zb=0.045),
    ]
    for p in prof:
        p['disp'] = disp
        p.setdefault('pf', 2.2)
        p.setdefault('pb', 2.2)

    def pnt(p, n):
        # a ribbed neckline in the second colour (a tee's collar), a fold under the chest, a shade under the arms
        col = p.y - 0.53
        occ = 0.12 * math.exp(-((p.y - 0.25) / 0.03) ** 2) * (1 if p.z < 0 else 0) * (0 if fem else 0.5)
        occ += 0.15 * smoothstep(0.12, 0.16, abs(p.x)) * math.exp(-((p.y - 0.42) / 0.05) ** 2)
        if fem:
            occ += 0.18 * math.exp(-((p.y - 0.28) / 0.02) ** 2) * (1 if p.z < -0.08 else 0)
        # the print on the chest: a bold original mark in the third colour (a ring and a bar)
        g = -0.05
        if p.z < -0.04:
            dx, dy = p.x, p.y - 0.33
            r = math.hypot(dx, dy)
            g = max(0.005 - abs(r - 0.045), min(0.032 - abs(dx), 0.008 - abs(dy)))
        return dict(kind=0, occ=occ, sd=(col, g, -0.05))
    return done(name, profile_loft(name, densify_prof(prof), n=20, subdiv=0, paint=pnt, cap0=False))


def hips():
    prof = [
        dict(y=-0.085, X=0.07, Zf=0.06, Zb=0.07),
        dict(y=-0.06, X=0.122, Zf=0.072, Zb=0.085),
        dict(y=0.0, X=0.13, Zf=0.076, Zb=0.088),
        dict(y=0.04, X=0.12, Zf=0.07, Zb=0.078),
        dict(y=0.06, X=0.1, Zf=0.06, Zb=0.065),
    ]

    def pnt(p, n):
        # a waistband
        return dict(occ=0.18 * math.exp(-((p.y - 0.085) / 0.006) ** 2), pz=(0, 0, 0))
    return done('hips', profile_loft('hips', densify_prof(prof), n=16, subdiv=0, paint=pnt))


def densify(rads, k=2):
    """insert k-1 Catmull-Rom points between profile entries (t, X, Z), so unsubdivided limbs taper smoothly."""
    out = []
    m = len(rads)
    for i in range(m - 1):
        p0, p1, p2, p3 = rads[max(i - 1, 0)], rads[i], rads[i + 1], rads[min(i + 2, m - 1)]
        for j in range(k):
            t = j / k
            out.append(tuple(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                                    + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t) for c in range(3)))
    out.append(rads[-1])
    return out


def densify_prof(prof, k=2):
    keys = ['y', 'X', 'Zf', 'Zb', 'cz', 'pf', 'pb']
    rows = [tuple(p.get(kk, p.get('Zf') if kk == 'Zb' else (0.0 if kk == 'cz' else 2.0)) for kk in keys) for p in prof]
    out = []
    m = len(rows)
    for i in range(m - 1):
        p0, p1, p2, p3 = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, m - 1)]
        for j in range(k):
            t = j / k
            vals = [0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                           + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t) for c in range(len(keys))]
            d = dict(zip(keys, vals))
            if prof[i].get('disp'):
                d['disp'] = prof[i]['disp']
            out.append(d)
    out.append(dict(prof[-1]))
    return out


def limb(name, L, rads, n=10, paint=None, front_bulge=None, back_bulge=None, z0=0.0, subdiv=0, cap0=True, cap1=True):
    """A tapered limb hanging from its joint at 0 down to -L. rads: list of (t, X, Z)."""
    if not subdiv:
        rads = densify(rads)
    prof = []
    for t, X, Z in rads:
        def disp(v, th, t=t):
            if front_bulge and v.z < 0:
                v.z -= front_bulge(t) * (-v.z / max(Z, 1e-4)) ** 2
            if back_bulge and v.z > 0:
                v.z += back_bulge(t) * (v.z / max(Z, 1e-4)) ** 2
            return v
        prof.append(dict(y=-L * t, X=X, Zf=Z, Zb=Z, cz=z0, disp=disp))
    return done(name, profile_loft(name, prof, n=n, subdiv=subdiv, paint=paint, cap0=cap0, cap1=cap1))


def body_parts():
    # thighs: full at the top, slim at the knee, a soft front muscle
    limb('thigh', THIGH, [(-0.02, 0.064, 0.066), (0.15, 0.074, 0.077), (0.5, 0.064, 0.066), (0.85, 0.052, 0.053), (1.04, 0.047, 0.048)],
         front_bulge=lambda t: 0.006 * math.sin(t * math.pi), paint=skin())
    # shins: a calf at the back, a slim ankle
    limb('shin', SHIN, [(-0.02, 0.05, 0.05), (0.2, 0.052, 0.056), (0.4, 0.047, 0.048), (0.75, 0.035, 0.036), (0.95, 0.031, 0.032), (1.05, 0.03, 0.033)],
         back_bulge=lambda t: 0.012 * math.exp(-((t - 0.28) / 0.15) ** 2), paint=skin())
    limb('upper', UPPER, [(-0.08, 0.048, 0.048), (0.1, 0.05, 0.048), (0.5, 0.043, 0.042), (0.95, 0.037, 0.036), (1.05, 0.036, 0.035)], paint=skin())
    limb('fore', FORE, [(-0.06, 0.037, 0.036), (0.15, 0.038, 0.036), (0.6, 0.032, 0.029), (0.95, 0.026, 0.022), (1.04, 0.025, 0.021)], paint=skin())
    # wide trousers: straight, roomy, with a crease line and a couple of folds at the knee
    def trouser_pnt(hem):
        def f(p, n):
            occ = 0.0
            ang = math.atan2(p.x, -p.z)
            occ += 0.1 * math.exp(-((p.y - hem) / 0.012) ** 2)
            occ += 0.14 * (0.5 + 0.5 * math.sin(ang * 3 + p.y * 40)) * math.exp(-((p.y + 0.36) / 0.05) ** 2)
            return dict(occ=occ)
        return f
    limb('thighWide', THIGH, [(-0.06, 0.09, 0.09), (0.2, 0.09, 0.092), (0.6, 0.085, 0.086), (1.04, 0.08, 0.08)], paint=trouser_pnt(-0.5))
    limb('shinWide', SHIN, [(-0.04, 0.078, 0.078), (0.3, 0.08, 0.08), (0.7, 0.084, 0.085), (0.96, 0.088, 0.09), (0.99, 0.086, 0.088)],
         paint=trouser_pnt(-0.39), cap1=True)
    # long sleeves of a jacket: roomier, a cuff in the second colour, a fold at the elbow
    limb('upperJ', UPPER, [(-0.05, 0.036, 0.036), (0.04, 0.056, 0.055), (0.15, 0.059, 0.057), (0.6, 0.055, 0.053), (0.95, 0.052, 0.05), (1.06, 0.05, 0.048)],
         paint=lambda p, n: dict(occ=0.18 * math.exp(-((p.y + 0.24) / 0.02) ** 2) * (1 if p.z < 0 else 0.3)))
    limb('foreJ', FORE, [(-0.06, 0.05, 0.048), (0.3, 0.05, 0.047), (0.75, 0.046, 0.043), (0.82, 0.047, 0.044), (0.98, 0.044, 0.041), (1.02, 0.036, 0.033)],
         paint=lambda p, n: dict(sd=(-0.2 - p.y, -0.05, -0.05), occ=0.12 * math.exp(-((p.y + 0.04) / 0.02) ** 2)))
    hand()
    neck()


def hand():
    # a relaxed hand: palm, a mitten of fingers curled a little, a thumb
    y0 = -FORE
    palm = profile_loft('palm', [
        dict(y=y0 + 0.005, X=0.024, Zf=0.017, Zb=0.017),
        dict(y=y0 - 0.025, X=0.034, Zf=0.014, Zb=0.016),
        dict(y=y0 - 0.055, X=0.034, Zf=0.013, Zb=0.014),
        dict(y=y0 - 0.085, X=0.028, Zf=0.011, Zb=0.012, cz=-0.008),
        dict(y=y0 - 0.1, X=0.018, Zf=0.008, Zb=0.009, cz=-0.015),
    ], n=10, subdiv=0, paint=skin(lambda p, n: 0.12 * smoothstep(y0 - 0.05, y0 - 0.06, p.y) * (1 if p.z < 0 else 0)))
    # the hand's palm faces the body (x); the thumb points forward
    thumb = tube('thumb', bezier((0.0, y0 - 0.02, -0.012), (0.0, y0 - 0.035, -0.028), (0.002, y0 - 0.05, -0.035), (0.004, y0 - 0.062, -0.036), 4),
                 lambda t: mix(0.011, 0.008, t), n=6, subdiv=0, paint=skin())
    # rotate so the palm faces inward (+-x is decided by the side, the arms mirror by scale): squash in x
    ob = join('hand', [palm, thumb])
    for v in ob.data.vertices:
        p = T(v.co)
        p = Vector((p.z * 0.9, p.y, -p.x * 0.75))  # palm across, facing the thigh
        v.co = B(p)
    ob.data.update()
    _recalc(ob.data)
    return ob


def shoes():
    # a chunky sneaker: a thick sole in the second colour, a toe box, a heel tab and a side panel in the third
    ground = -SHIN - 0.066
    def sneaker(name, scale=1.0, boot=False):
        L0, L1 = 0.075, -0.19  # heel, toe (z)
        rings = []
        n = 14
        for i in range(9):
            t = i / 8
            z = mix(L0, L1, t)
            # height of the upper along the foot, and the width
            h = mix(0.1, 0.05, smoothstep(0.25, 0.95, t)) if not boot else mix(0.13, 0.065, smoothstep(0.3, 0.95, t))
            if t > 0.92:
                h *= 0.75
            wd = mix(0.042, 0.05, smoothstep(0.0, 0.6, t)) * (1.0 - 0.35 * smoothstep(0.85, 1.0, t))
            wd *= scale
            rr = []
            for j in range(n):
                a = TAU * j / n
                s, c = math.sin(a), math.cos(a)
                x = wd * sexp(s, 2.6)
                y = ground + 0.004 + (h * 0.5) * (1 + sexp(c, 2.6))
                rr.append(Vector((x, y, z)))
            rings.append(rr)
        v, f = loft(rings, True, True)

        def pnt(p, n, boot=boot):
            sole_sd = (ground + 0.034 - p.y) if not boot else (ground + 0.043 - p.y)
            sole = 1.0 if sole_sd > 0 else 0.0
            occ = 0.25 * math.exp(-((p.y - (ground + 0.036)) / 0.004) ** 2)
            panel = -0.05
            if not boot and abs(p.x) > 0.028:
                # a diagonal side panel
                k = (p.z + 0.03) + (p.y - ground) * 0.9
                panel = min(0.014 - abs(k), -sole_sd - 0.004, p.z + 0.1)
            # laces: little dark bars across the instep
            lace = 0.0
            if p.y > ground + 0.05 and -0.13 < p.z < -0.02 and abs(p.x) < 0.02:
                lace = 0.5 * (0.5 + 0.5 * math.cos((p.z + 0.02) * 220))
            return dict(sd=(sole_sd, panel, -0.05), occ=occ + lace * (0.6 if boot else 0.35))
        return done(name, build(name, v, f, subdiv=0, paint=pnt))
    sneaker('shoe')
    sneaker('boot', 1.12, boot=True)
    # a boot's shaft up the shin, with buckled straps
    limb('bootShaft', SHIN, [(0.42, 0.057, 0.06), (0.6, 0.055, 0.058), (0.9, 0.05, 0.054), (1.02, 0.05, 0.053)], n=12,
         paint=lambda p, n: dict(sd=(max(0.008 - abs(p.y + 0.2), 0.008 - abs(p.y + 0.28)), -0.05, -0.05),
                                 occ=0.2 * math.exp(-((p.y + 0.168) / 0.006) ** 2)), cap0=False)
    limb('thighSock', THIGH, [(0.42, 0.074, 0.075), (0.6, 0.069, 0.071), (0.85, 0.06, 0.061), (1.04, 0.055, 0.056)], n=12,
         paint=lambda p, n: dict(sd=(0.009 - abs(p.y + 0.19), -0.05, -0.05)), cap0=False, cap1=False)


# ---------------------------------------------------------------- clothes (torso frame: the hip joint at 0)
def shell(name, prof, n=20, open_front=0.0, thick=0.012, paint=None, subdiv=1, cap_top=False, collar=None):
    """A garment shell: lofted rings, optionally open at the front (a gap of open_front radians at theta 0)."""
    if not subdiv:
        prof = densify_prof(prof)
    if open_front:
        # rebuild each ring as an open arc from +gap to 2pi-gap
        rings = []
        for p in prof:
            q = dict(p)
            pts = []
            for j in range(n + 1):
                th = open_front + (TAU - 2 * open_front) * j / n
                pts.append(ring(n=1, **{**q, 'disp': None})[0] if False else _ring_at(q, th))
            rings.append(pts)
        v, f = loft(rings, False, False, closed=False)
    else:
        rings = [ring(n=n, **p) for p in prof]
        v, f = loft(rings, False, cap_top)
    return build(name, v, f, subdiv=subdiv, paint=paint, solid=thick, solid_off=1)


def _ring_at(p, th):
    X, Zf = p['X'], p['Zf']
    Zb = p.get('Zb', Zf)
    pf, pb = p.get('pf', 2.0), p.get('pb', 2.0)
    s, c = math.sin(th), math.cos(th)
    pp = pf if c >= 0 else pb
    v = Vector((p.get('cx', 0) + X * sexp(s, pp), p['y'], p.get('cz', 0) - (Zf if c >= 0 else Zb) * sexp(c, pp)))
    if p.get('disp'):
        v = p['disp'](v, th)
    return v


def lapel_disp(top, depth=0.025):
    """fold the front edges outward near the top: lapels and a collar."""
    def d(v, th):
        if v.z < 0 and v.y > top:
            k = smoothstep(top, top + 0.1, v.y) * (1 - min(1, abs(v.x) / 0.12))
            v.z -= depth * k
            v.x += math.copysign(0.012 * k, v.x)
        return v
    return d


def clothes():
    torso_w = lambda y: (0.145 if y < 0.22 else 0.17)

    # an open jacket (also blazers and track tops): stand collar, open front, trim on the hem and the zip edges
    def jacket_pnt(p, n):
        ang = abs(math.atan2(p.x, -p.z))
        hem = 1 - smoothstep(-0.0, 0.025, p.y)
        edge = 1 - smoothstep(0.3, 0.36, ang)
        collar = smoothstep(0.545, 0.56, p.y)
        occ = 0.2 * math.exp(-((p.y - 0.53) / 0.01) ** 2) + 0.1 * (1 - smoothstep(0.0, 0.07, abs(p.x))) * smoothstep(0.1, 0.4, p.y)
        # pocket flaps
        if p.z < -0.05 and 0.07 < abs(p.x) < 0.14 and 0.1 < p.y < 0.115:
            occ += 0.35
        occ += 0.12 * (0.5 + 0.5 * math.sin(p.y * 60 + ang * 3)) * math.exp(-((p.y - 0.06) / 0.05) ** 2)  # folds at the waist
        return dict(sd=(max(0.025 - p.y, p.y - 0.548), -0.05, -0.05), occ=occ)
    prof = [
        dict(y=-0.04, X=0.178, Zf=0.12, Zb=0.125),
        dict(y=0.1, X=0.172, Zf=0.116, Zb=0.12),
        dict(y=0.25, X=0.178, Zf=0.122, Zb=0.118),
        dict(y=0.4, X=0.18, Zf=0.116, Zb=0.11),
        dict(y=0.455, X=0.183, Zf=0.106, Zb=0.104),
        dict(y=0.495, X=0.165, Zf=0.093, Zb=0.093),
        dict(y=0.53, X=0.118, Zf=0.078, Zb=0.082),
        dict(y=0.575, X=0.086, Zf=0.07, Zb=0.074),
    ]
    for p in prof:
        p['disp'] = lapel_disp(0.38, 0.018)
    done('jacket', shell('jacket', prof, n=26, open_front=0.28, thick=0.012, paint=jacket_pnt, subdiv=0))

    # a hoodie: closed, a kangaroo pocket, drawstrings in the second colour, ribbed hem
    def hoodie_pnt(p, n):
        ang = math.atan2(p.x, -p.z)
        hem = 1 - smoothstep(0.0, 0.03, p.y)
        occ = 0.0
        pocket = p.z < -0.08 and abs(p.x) < 0.1 and 0.04 < p.y < 0.2
        if pocket and abs(p.y - 0.2) < 0.012:
            occ = 0.18
        strings = 1.0 if (p.z < -0.08 and abs(abs(p.x) - 0.035) < 0.006 and 0.38 < p.y < 0.5) else 0.0
        occ += 0.05 * (0.5 + 0.5 * math.sin(p.y * 55 + ang * 4)) * math.exp(-((p.y - 0.05) / 0.06) ** 2)
        st = min(0.006 - abs(abs(p.x) - 0.035), 0.06 - abs(p.y - 0.44)) if p.z < -0.08 else -0.05
        return dict(sd=(max(0.03 - p.y, st), -0.05, -0.05), occ=occ)
    prof = [
        dict(y=-0.035, X=0.172, Zf=0.115, Zb=0.12),
        dict(y=0.02, X=0.18, Zf=0.122, Zb=0.125),
        dict(y=0.15, X=0.182, Zf=0.124, Zb=0.124),
        dict(y=0.3, X=0.184, Zf=0.122, Zb=0.116),
        dict(y=0.42, X=0.18, Zf=0.11, Zb=0.108),
        dict(y=0.465, X=0.178, Zf=0.1, Zb=0.1),
        dict(y=0.505, X=0.155, Zf=0.088, Zb=0.092),
        dict(y=0.54, X=0.104, Zf=0.075, Zb=0.085),
        dict(y=0.565, X=0.072, Zf=0.062, Zb=0.07),
    ]
    done('hoodie', shell('hoodie', prof, n=26, thick=0.012, paint=hoodie_pnt, subdiv=0))

    # the hood lying on the back and shoulders: a thick soft cowl
    hv = []
    rings = []
    for i in range(7):
        t = i / 6
        y = mix(0.49, 0.6, t)
        X = mix(0.13, 0.085, t)
        Zf = mix(0.06, 0.02, t)
        Zb = mix(0.115, 0.1, t)
        cz = mix(0.02, 0.07, t)
        rr = []
        for j in range(17):
            th = mix(0.75, TAU - 0.75, j / 16)
            rr.append(_ring_at(dict(y=y, X=X, Zf=Zf, Zb=Zb, cz=cz), th))
        rings.append(rr)
    v, f = loft(rings, False, False, closed=False)
    done('hood', build('hood', v, f, subdiv=0, solid=0.022, solid_off=1,
                       paint=lambda p, n: dict(occ=0.25 * smoothstep(0.62, 0.5, p.y) * (1 if n.z < 0 else 0))))

    # a cropped jacket: ends at the ribs, big collar, ribbed hem in the second colour
    prof = [
        dict(y=0.27, X=0.182, Zf=0.126, Zb=0.125),
        dict(y=0.36, X=0.188, Zf=0.124, Zb=0.12),
        dict(y=0.44, X=0.188, Zf=0.112, Zb=0.11),
        dict(y=0.475, X=0.182, Zf=0.104, Zb=0.104),
        dict(y=0.51, X=0.16, Zf=0.094, Zb=0.096),
        dict(y=0.54, X=0.124, Zf=0.085, Zb=0.09),
        dict(y=0.585, X=0.1, Zf=0.085, Zb=0.088),
    ]
    for p in prof:
        p['disp'] = lapel_disp(0.42, 0.02)
    done('crop', shell('crop', prof, n=26, open_front=0.32, thick=0.014, subdiv=0,
                       paint=lambda p, n: dict(sd=(max(0.3 - p.y, p.y - 0.565), -0.05, -0.05),
                                               occ=0.2 * math.exp(-((p.y - 0.535) / 0.01) ** 2))))

    # a puffer: quilted bands, a high collar, a zip
    rings = []
    for i in range(13):
        y = mix(-0.03, 0.62, i / 12)
        q = math.sin(i / 12 * math.pi * 5.5) ** 2
        X = mix(0.205, 0.21, i / 12) + 0.016 * q
        if y > 0.5:
            X = mix(0.2, 0.11, smoothstep(0.5, 0.56, y)) + 0.01 * q
        Z = mix(0.15, 0.15, i / 12) + 0.014 * q
        if y > 0.5:
            Z = mix(0.13, 0.095, smoothstep(0.5, 0.56, y))
        rings.append(ring(y=y, X=X, Zf=Z, Zb=Z * 1.02, n=20, pf=2.3, pb=2.3))
    v, f = loft(rings, False, False)

    def puff_pnt(p, n):
        q = math.sin(((p.y + 0.03) / 0.65) * math.pi * 5.5)
        occ = 0.28 * (1 - smoothstep(0.0, 0.25, abs(q)))
        zip_ = 1.0 if (p.z < 0 and abs(p.x) < 0.006) else 0.0
        return dict(occ=occ + 0.3 * zip_, pz=(0, 0, 0))
    done('puffer', build('puffer', v, f, subdiv=0, solid=0.014, solid_off=1, paint=puff_pnt))

    # a long coat: to the knee, open with lapels, a flare at the hem, a back vent
    prof = [
        dict(y=-0.48, X=0.255, Zf=0.17, Zb=0.19),
        dict(y=-0.25, X=0.218, Zf=0.145, Zb=0.16),
        dict(y=-0.02, X=0.19, Zf=0.125, Zb=0.13),
        dict(y=0.12, X=0.178, Zf=0.118, Zb=0.122),
        dict(y=0.28, X=0.184, Zf=0.124, Zb=0.118),
        dict(y=0.42, X=0.184, Zf=0.116, Zb=0.112),
        dict(y=0.465, X=0.185, Zf=0.106, Zb=0.104),
        dict(y=0.505, X=0.163, Zf=0.094, Zb=0.094),
        dict(y=0.54, X=0.118, Zf=0.08, Zb=0.088),
        dict(y=0.6, X=0.1, Zf=0.085, Zb=0.088),
    ]
    for p in prof:
        p['disp'] = lapel_disp(0.3, 0.03)

    def coat_pnt(p, n):
        ang = math.atan2(p.x, -p.z)
        occ = 0.14 * (0.5 + 0.5 * math.sin(ang * 5)) * smoothstep(-0.05, -0.45, p.y)  # folds down the skirt
        occ += 0.3 * (1 if (p.z > 0.1 and abs(p.x) < 0.006 and p.y < -0.15) else 0)
        occ += 0.18 * math.exp(-((p.y - 0.06) / 0.008) ** 2)
        return dict(occ=occ)
    done('coat', shell('coat', prof, n=28, open_front=0.2, thick=0.012, paint=coat_pnt, subdiv=0))

    # a vest: a sleeveless harness top with pockets
    prof = [
        dict(y=0.17, X=0.178, Zf=0.122, Zb=0.12),
        dict(y=0.3, X=0.182, Zf=0.124, Zb=0.118),
        dict(y=0.42, X=0.178, Zf=0.11, Zb=0.106),
        dict(y=0.5, X=0.13, Zf=0.09, Zb=0.092),
        dict(y=0.555, X=0.09, Zf=0.075, Zb=0.08),
    ]
    done('vest', shell('vest', prof, n=24, open_front=0.22, thick=0.014, subdiv=0,
                       paint=lambda p, n: dict(pz=(1.0 if (p.z < -0.05 and 0.05 < abs(p.x) < 0.13 and 0.22 < p.y < 0.3) else 0.0, 0, 0),
                                               occ=0.25 * (1 if abs(p.y - 0.3) < 0.006 and p.z < 0 else 0))))

    # skirts: a pleated one (the school-uniform and street look) and a long A-line with soft folds
    def pleats(v, th, k=16, a=0.012):
        r = Vector((v.x, 0, v.z))
        tri = abs(((th / TAU * k) % 1.0) - 0.5) * 2 - 0.5
        f = 1 + a * tri * 8 * smoothstep(-0.02, -0.12, v.y)
        return Vector((v.x * f, v.y, v.z * f))
    prof = [dict(y=y, X=X, Zf=X * 0.7, Zb=X * 0.74, disp=pleats) for y, X in ((0.0, 0.152), (-0.06, 0.18), (-0.16, 0.225), (-0.28, 0.27), (-0.3, 0.272))]
    done('skirt', shell('skirt', prof, n=48, thick=0.008, subdiv=0,
                        paint=lambda p, n: dict(occ=0.2 * smoothstep(0.004, -0.004, Vector((p.x, 0, p.z)).length - 0.0) * 0
                                                + 0.15 * (1 - smoothstep(0.0, 0.5, abs(math.sin(math.atan2(p.x, -p.z) * 8 * 2)))) * smoothstep(-0.05, -0.2, p.y)
                                                + 0.25 * math.exp(-((p.y + 0.015) / 0.008) ** 2))))

    def folds(v, th):
        f = 1 + 0.05 * math.sin(th * 7 + 0.6) * smoothstep(-0.1, -0.6, v.y)
        return Vector((v.x * f, v.y, v.z * f))
    prof = [dict(y=y, X=X, Zf=X * 0.72, Zb=X * 0.76, disp=folds) for y, X in ((0.0, 0.152), (-0.1, 0.178), (-0.35, 0.215), (-0.62, 0.25), (-0.64, 0.251))]
    done('longSkirt', shell('longSkirt', prof, n=36, thick=0.008, subdiv=0,
                            paint=lambda p, n: dict(occ=0.16 * (0.5 + 0.5 * math.sin(math.atan2(p.x, -p.z) * 7 + 0.6 + math.pi)) * smoothstep(-0.1, -0.5, p.y))))

    # shorts (per leg, thigh frame)
    limb('shorts', 0.2, [(-0.3, 0.088, 0.088), (0.2, 0.087, 0.088), (0.9, 0.083, 0.084), (1.0, 0.082, 0.083)], n=14,
         paint=lambda p, n: dict(occ=0.2 * math.exp(-((p.y + 0.18) / 0.01) ** 2)), cap0=True, cap1=False)

    # a collar for coats (the old torus): fold-over, two points at the front
    rings = []
    for i in range(4):
        t = i / 3
        rr = []
        for j in range(21):
            th = mix(0.35, TAU - 0.35, j / 20)
            X = mix(0.1, 0.13, t)
            Z = mix(0.085, 0.105, t)
            y = mix(0.575, 0.52, t) - (0.04 * t * max(0.0, math.cos(th)) ** 3)
            rr.append(_ring_at(dict(y=y, X=X, Zf=Z, Zb=Z), th))
        rings.append(rr)
    v, f = loft(rings, False, False, closed=False)
    done('collar', build('collar', v, f, subdiv=0, solid=0.01, solid_off=1))

    # a backpack: a rounded pack with a front pocket, straps over the shoulders in the second colour
    pack = profile_loft('pack', [
        dict(y=0.12, X=0.11, Zf=0.04, Zb=0.06, cz=0.18),
        dict(y=0.16, X=0.13, Zf=0.05, Zb=0.075, cz=0.18),
        dict(y=0.3, X=0.135, Zf=0.05, Zb=0.08, cz=0.18),
        dict(y=0.42, X=0.12, Zf=0.045, Zb=0.07, cz=0.18),
        dict(y=0.46, X=0.08, Zf=0.035, Zb=0.05, cz=0.18),
    ], n=16, subdiv=1, paint=lambda p, n: dict(pz=(1.0 if (p.z > 0.23 and 0.16 < p.y < 0.28 and abs(p.x) < 0.09) else 0.0, 0, 0),
                                                 occ=0.3 * (1 if (p.z > 0.22 and abs(p.y - 0.285) < 0.006 and abs(p.x) < 0.09) else 0)))
    straps = []
    for s in (-1, 1):
        path = [Vector((s * 0.08, 0.44, 0.15)), Vector((s * 0.1, 0.53, 0.07)), Vector((s * 0.105, 0.53, -0.04)), Vector((s * 0.1, 0.44, -0.12)),
                Vector((s * 0.11, 0.3, -0.13)), Vector((s * 0.12, 0.17, -0.11)), Vector((s * 0.12, 0.15, 0.13))]
        straps.append(tube('strap', path, 0.012, n=6, flat=0.35, up=Vector((s, 0, 0)), paint=lambda p, n: dict(pz=(1.0, 0, 0))))
    join('backpack', [pack] + straps)
    # a crossbody strap: over the left shoulder, across the chest to the right hip, round the back
    path = [Vector((-0.115, 0.535, 0.0)), Vector((-0.095, 0.5, -0.075)), Vector((-0.04, 0.42, -0.118)), Vector((0.05, 0.28, -0.125)),
            Vector((0.13, 0.15, -0.105)), Vector((0.18, 0.08, -0.02)), Vector((0.15, 0.12, 0.1)), Vector((0.0, 0.33, 0.115)),
            Vector((-0.1, 0.5, 0.08)), Vector((-0.115, 0.535, 0.0))]
    # a messenger bag at the hip, hung from the shoulder (bag frame: the top of the right shoulder)
    def rbox(name, c, hx, hy, hz, r=0.6, paint=None, n=12):
        prof = [dict(y=c[1] + hy * k, X=hx * w, Zf=hz * w, Zb=hz * w, cx=c[0], cz=c[2], pf=4.0, pb=4.0)
                for k, w in ((-1.0, 0.7), (-0.92, 0.96), (-0.5, 1.0), (0.5, 1.0), (0.92, 0.96), (1.0, 0.7))]
        return profile_loft(name, prof, n=n, subdiv=0, paint=paint)
    bag = rbox('bag', (0.025, -0.4, 0.05), 0.035, 0.1, 0.125,
               paint=lambda p, n: dict(pz=(1.0 if (p.x < -0.005 and p.y > -0.44) or p.y > -0.31 else 0.0, 0, 0),
                                       occ=0.3 * (1 if abs(p.y + 0.44) < 0.005 and p.x < 0 else 0)))
    strap = tube('bstrap', [Vector((-0.03, 0.03, 0.0)), Vector((0.0, 0.035, 0.0)), Vector((0.03, -0.1, 0.03)), Vector((0.03, -0.3, 0.05))], 0.011, n=5, flat=0.35,
                 up=Vector((0, 0, 1)), paint=lambda p, n: dict(pz=(1.0, 0, 0)))
    join('shoulderBag', [bag, strap])
    tote = rbox('totebag', (0.03, -0.5, 0.03), 0.04, 0.15, 0.16,
                paint=lambda p, n: dict(occ=0.12 * (0.5 + 0.5 * math.sin(p.z * 60)) * smoothstep(-0.4, -0.62, p.y)))
    handles = [tube('handle', bezier((0.03, -0.36, s * 0.09), (0.01, -0.1, s * 0.05), (-0.01, 0.03, s * 0.02), (-0.02, 0.035, 0.0), 6), 0.008, n=5,
                    paint=lambda p, n: dict(pz=(1.0, 0, 0))) for s in (-1, 1)]
    join('tote', [tote] + handles)
    done('crossbody', tube('crossbody', path, 0.013, n=6, flat=0.3, up=Vector((0, 0, -1)), cap=False))


def build_all():
    head()
    face_mask()
    glasses()
    hair_styles()
    torso('torso', False)
    torso('torsoF', True)
    hips()
    body_parts()
    shoes()
    clothes()


def export():
    # only the parts, nothing else
    for ob in list(bpy.context.scene.objects):
        if ob.name not in OBJS:
            bpy.data.objects.remove(ob)
    path = os.path.join(OUT, 'people_raw.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_attributes=True, export_materials='NONE', export_texcoords=True, export_normals=True)
    tris = 0
    for ob in OBJS.values():
        tris += sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB), {len(OBJS)} parts, {tris} tris')
    for k, ob in sorted(OBJS.items()):
        print(f'  {k}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} tris')


reset()
build_all()
export()
print('DONE')
