"""THE HERO COUPE: a hand-built, detailed street car (our own design: a 90s-style widebody two-door coupe) to the
standard of docs/EARTH_ART_DIRECTION.md's car references: sculpted smooth panels (cross-sections lofted and
subdivided), bolt-on flares with rivets, real light clusters, intakes, vents, a wing, diffuser and quad exhaust, and
revolved tyres on deep-dish five-spoke rims.

Same rig as the kit (blender/build_vehicles.py): asset_coupe, front -Y, the driver's left +X, wheel_FL/FR/RL/RR empties
on the axles, T_paint_* tinted per car, G_* lights. Surface materials the game shades on their own (glossy paint,
reflective glass, chrome, rubber, satin trim) are named S_<kind>_<name>.
"""
import math

import bpy
import bmesh
from mathutils import Vector

from toolkit import asset, marker, lin, _mats

PI = math.pi
L, W, R, TW = 4.4, 1.96, 0.335, 0.27      # length, width over the flares, wheel radius, tyre width
YF, YR = -1.38, 1.36                       # axles (front is -Y)
WX = W / 2 - TW / 2 - 0.035                # the wheels' centre plane


# ---------------------------------------------------------------- materials
def smat(name, rgb, rough=0.5, metal=0.0, emit=None):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    c = lin(rgb) + (1.0,)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = c
    _mats[name] = m
    return m


def materials(colour):
    return {
        'paint': smat('T_paint_coupe', colour, 0.25),
        'glass': smat('S_glass_dark', (0.07, 0.085, 0.1), 0.05),
        'chrome': smat('S_chrome_bright', (0.86, 0.87, 0.88), 0.12, 1.0),
        'rim': smat('S_chrome_rim', (0.74, 0.75, 0.76), 0.25, 1.0),
        'rubber': smat('S_rubber_tyre', (0.075, 0.075, 0.08), 0.85),
        'trim': smat('S_trim_black', (0.05, 0.05, 0.055), 0.45),
        'grille': smat('S_trim_grille', (0.025, 0.025, 0.03), 0.6),
        'disc': smat('S_chrome_disc', (0.42, 0.42, 0.43), 0.45, 1.0),
        'housing': smat('S_trim_housing', (0.12, 0.12, 0.13), 0.2),
        'plate': smat('plate', (0.93, 0.93, 0.9), 0.4),
        'head': smat('G_head', (1.0, 0.96, 0.86), 0.2, 0, 1.0),
        'brake': smat('G_brake', (0.95, 0.08, 0.1), 0.2, 0, 1.0),
        'rev': smat('G_rev', (0.94, 0.94, 0.94), 0.2, 0, 1.0),
        'indL': smat('G_indL', (1.0, 0.58, 0.08), 0.2, 0, 1.0),
        'indR': smat('G_indR', (1.0, 0.58, 0.08), 0.2, 0, 1.0),
    }


# ---------------------------------------------------------------- mesh helpers
def link(me, name, parent, mats, smooth=True):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    for m in mats:
        o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for o2 in bpy.context.selected_objects:
        o2.select_set(False)
    o.select_set(True)
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)


def subsurf(o, levels=2):
    md = o.modifiers.new('sub', 'SUBSURF')
    md.levels = md.render_levels = levels
    return md


def loft(name, parent, rings, face_mat, mats, cap=True, levels=2, crease=None):
    """rings: [[(x, y, z) ...], ...] closed loops of equal length, front to back. face_mat(i, k): material index of
    the quad between ring i and i + 1, edge k. Subdivided (Catmull-Clark) and applied: smooth sculpted panels."""
    bm = bmesh.new()
    V = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for i in range(len(V) - 1):
        for k in range(n):
            f = bm.faces.new((V[i][k], V[i][(k + 1) % n], V[i + 1][(k + 1) % n], V[i + 1][k]))
            f.material_index = face_mat(i, k)
    if cap:
        f0 = bm.faces.new(list(reversed(V[0])))
        f1 = bm.faces.new(V[-1])
        f0.material_index = f1.material_index = face_mat(-1, -1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if crease:
        layer = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        for e in bm.edges:
            w = crease(e)
            if w:
                e[layer] = w
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = link(me, name, parent, mats)
    subsurf(o, levels)
    apply_all(o)
    return o


def ring_from_half(half, y):
    """A closed cross-section loop from its right half [(x, z) from the bottom centre round to the top centre]."""
    pts = [(x, y, z) for x, z in half]
    pts += [(-x, y, z) for x, z in reversed(half[1:-1])]
    return pts


def revolve(name, parent, prof, segs, mats, mat_of=lambda k: 0, smooth=True):
    """A solid of revolution about the X axis: prof [(x, r), ...] an open outline (first and last at r ~ 0 or not)."""
    bm = bmesh.new()
    rings = []
    for s in range(segs):
        a = 2 * PI * s / segs
        rings.append([bm.verts.new((x, math.cos(a) * r, math.sin(a) * r)) for x, r in prof])
    for s in range(segs):
        A, B = rings[s], rings[(s + 1) % segs]
        for k in range(len(prof) - 1):
            f = bm.faces.new((A[k], A[k + 1], B[k + 1], B[k]))
            f.material_index = mat_of(k)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(me, name, parent, mats, smooth)


def rbox(parent, material, size, loc, rot=(0, 0, 0), bevel=0.01, segs=2, name='part'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    o.parent = parent
    if bevel:
        md = o.modifiers.new('bev', 'BEVEL')
        md.width, md.segments = bevel, segs
        apply_all(o)
    for p in o.data.polygons:
        p.use_smooth = bevel > 0
    return o


def rcyl(parent, material, r, h, loc, rot=(0, 0, 0), verts=16, bevel=0.0, name='cyl'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    o.parent = parent
    if bevel:
        md = o.modifiers.new('bev', 'BEVEL')
        md.width, md.segments, md.limit_method = bevel, 2, 'ANGLE'
        apply_all(o)
    for p in o.data.polygons:
        p.use_smooth = abs(p.normal.z) < 0.9 if rot == (0, 0, 0) else True
    return o


def hit(o, origin, direction):
    """Where a ray hits the object (world space), or None."""
    mw = o.matrix_world
    inv = mw.inverted()
    ok, loc, nrm, _ = o.ray_cast(inv @ Vector(origin), (inv.to_3x3() @ Vector(direction)).normalized())
    return (mw @ loc, (mw.to_3x3() @ nrm).normalized()) if ok else (None, None)


def interp(keys, y):
    """Piecewise-linear (smoothed) interpolation of tuples keyed by y."""
    if y <= keys[0][0]:
        return keys[0][1]
    for (y0, a), (y1, b) in zip(keys, keys[1:]):
        if y0 <= y <= y1:
            t = (y - y0) / (y1 - y0)
            t = t * t * (3 - 2 * t)
            return tuple(u + (v - u) * t for u, v in zip(a, b))
    return keys[-1][1]


# ---------------------------------------------------------------- the body
# body plan, y → (half width, bottom z, top z (hood / deck))
# body plan, y → (half width, bottom z, top z at the fender line, how far the hood / deck centre dips below it)
BODY = [
    (-2.2, (0.66, 0.3, 0.58, 0.02)), (-2.15, (0.84, 0.26, 0.62, 0.03)), (-1.95, (0.92, 0.23, 0.7, 0.07)),
    (-1.38, (0.95, 0.22, 0.79, 0.12)), (-0.7, (0.93, 0.22, 0.79, 0.04)), (0.2, (0.92, 0.22, 0.8, 0.0)),
    (1.0, (0.94, 0.22, 0.83, 0.02)), (1.4, (0.96, 0.22, 0.88, 0.07)), (1.9, (0.93, 0.24, 0.84, 0.03)),
    (2.12, (0.86, 0.28, 0.8, 0.01)), (2.2, (0.7, 0.33, 0.77, 0.0)),
]
BODY_Y = [-2.22, -2.17, -2.08, -1.92, -1.7, -1.38, -1.0, -0.62, -0.2, 0.3, 0.8, 1.15, 1.36, 1.65, 1.9, 2.07, 2.17, 2.23]


def body_half(y):
    hw, zb, zt, dip = interp(BODY, y)
    # fender tops stand above the dipped hood / deck centre: the sculpted shoulder of a sports car
    return [(0, zb), (hw - 0.2, zb), (hw - 0.03, zb + 0.07), (hw, zb + 0.2), (hw + 0.012, zt - 0.2), (hw - 0.02, zt - 0.06),
            (hw - 0.12, zt), (hw - 0.3, zt - dip * 0.7), (hw * 0.3, zt - dip), (0, zt - dip)]


def deck(y):
    """The top of the body at the centre (hood / deck), for things that sit on it."""
    hw, zb, zt, dip = interp(BODY, y)
    return zt - dip


# the greenhouse, y → (base half width, top half width, roof z); its base sits on the body's top line
CAB = [(-0.64, (0.8, 0.79, 0.0)), (-0.4, (0.8, 0.7, 0.96)), (0.05, (0.79, 0.62, 1.18)), (0.55, (0.79, 0.6, 1.22)),
       (1.0, (0.8, 0.61, 1.19)), (1.45, (0.81, 0.66, 1.06)), (1.88, (0.83, 0.78, 0.9))]


def cab_half(y):
    hwb, hwt, zr = interp(CAB, y)
    zb = interp(BODY, y)[2] - interp(BODY, y)[3] * 0.4 + 0.01
    zr = max(zr, zb + 0.015)
    return [(0, zb - 0.08), (hwb, zb - 0.08), (hwb, zb), (hwt, zr - 0.07), (hwt - 0.025, zr - 0.02), (hwt - 0.09, zr - 0.003), (hwt * 0.4, zr + 0.01), (0, zr + 0.012)]


def build(name='coupe', colour=(0.92, 0.92, 0.9)):
    Mt = materials(colour)
    e = asset(name)
    # ---- the lower body: lofted sections, subdivided, arches cut, bolt-on flares
    n0 = len(ring_from_half(body_half(0), 0))
    nr = len(BODY_Y)
    # crisp ends: the nose and tail caps' edges creased, so subdivision rounds them only a little
    body = loft(name + '_body', e, [ring_from_half(body_half(y), y) for y in BODY_Y], lambda i, k: 0, [Mt['paint']], levels=2,
                crease=lambda ed: 0.75 if all(v.index < n0 or v.index >= (nr - 1) * n0 for v in ed.verts) else 0)
    for (sx, y) in [(1, YF), (-1, YF), (1, YR), (-1, YR)]:
        # the arch: cut only through the body's side, not the hood
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R + 0.05, depth=0.36, location=(sx * (W / 2 + 0.04), y, R + 0.02), rotation=(0, PI / 2, 0))
        c = bpy.context.object
        md = body.modifiers.new('arch', 'BOOLEAN')
        md.operation, md.object = 'DIFFERENCE', c
        apply_all(body)
        bpy.data.objects.remove(c, do_unlink=True)
    # inner wheel wells (dark tubs) so the arches don't show the empty body
    for (sx, y) in [(1, YF), (-1, YF), (1, YR), (-1, YR)]:
        rcyl(e, Mt['grille'], R + 0.03, 0.22, (sx * 0.56, y, R - 0.03), rot=(0, PI / 2, 0), verts=32, name='well')  # inboard of the wheel
    # ---- the greenhouse: dark glass, painted roof and fastback sail panels, glass windscreen and rear window
    CY = [-0.64, -0.52, -0.4, -0.15, 0.05, 0.3, 0.55, 0.8, 1.0, 1.25, 1.45, 1.68, 1.88]

    def cab_mat(i, k):
        if i < 0 or k in (0, 1, 13):
            return 0                                         # hidden base: paint
        side = k in (2, 12)
        roof = 3 <= k <= 11
        y0 = CY[i]
        if y0 < 0.05:
            return 1                                         # windscreen and the front side glass
        if side:
            return 1 if y0 < 1.25 else 0                     # side windows, then the fastback's painted sail
        if roof:
            if k in (3, 11):                                 # roof edges (drip rails): black trim
                return 2 if y0 < 1.45 else 1
            return 0 if y0 < 1.45 else 1                     # roof, then the rear window
        return 0
    loft(name + '_cab', e, [ring_from_half(cab_half(y), y) for y in CY], cab_mat, [Mt['paint'], Mt['glass'], Mt['trim']], levels=2)
    # ---- flares: a bolted arc over each wheel, standing proud of the body, with rivets
    for (sx, y) in [(1, YF), (-1, YF), (1, YR), (-1, YR)]:
        flare(e, Mt, sx, y)
    # ---- side detail: skirts, door shut lines, handles, mirrors, fuel cap
    for s in (1, -1):
        side_line(e, body, Mt['trim'], s, (-0.62, 0.28), (-0.62, 0.76))        # door front shut line
        side_line(e, body, Mt['trim'], s, (0.95, 0.28), (0.95, 0.8))           # door rear shut line
        p, n = hit(body, (s * 3, 0.72, 0.66), (-s, 0, 0))
        if p:
            rbox(e, Mt['trim'], (0.03, 0.17, 0.035), (p.x + s * 0.012, 0.72, 0.66), bevel=0.012, name='handle')
        rbox(e, Mt['trim'], (0.05, YR - YF - 2 * R - 0.3, 0.11), (s * 0.935, (YF + YR) / 2, 0.25), bevel=0.008, name='skirt')
        mirror(e, Mt, s)
    # ---- front: headlight clusters, bumper intake, splitter, fog lamps, hood vents
    front(e, body, Mt)
    rear(e, body, Mt)
    # ---- wing on two stands
    zt = deck(2.0)
    for s in (1, -1):
        rbox(e, Mt['trim'], (0.035, 0.12, 0.26), (s * 0.55, 2.0, zt + 0.12), rot=(-0.15, 0, 0), bevel=0.01, name='wingstand')
    rbox(e, Mt['trim'], (1.72, 0.3, 0.035), (0, 2.03, zt + 0.27), rot=(-0.08, 0, 0), bevel=0.014, name='wing')
    for s in (1, -1):
        rbox(e, Mt['trim'], (0.02, 0.34, 0.11), (s * 0.87, 2.03, zt + 0.25), bevel=0.006, name='endplate')
    # antenna
    rcyl(e, Mt['trim'], 0.006, 0.5, (-0.55, 1.55, 1.27), rot=(0.25, 0, 0), verts=6, name='antenna')
    # ---- wheels
    for tag, (s, y) in {'FL': (1, YF), 'FR': (-1, YF), 'RL': (1, YR), 'RR': (-1, YR)}.items():
        wheel(e, Mt, tag, (s * WX, y, R), s)
    return e


def side_line(e, body, m, s, a, b):
    """A shut line on the body side: a thin dark strip following the panel from a (y, z) to b (y, z)."""
    pa, _ = hit(body, (s * 3, a[0], a[1]), (-s, 0, 0))
    pb, _ = hit(body, (s * 3, b[0], b[1]), (-s, 0, 0))
    if not (pa and pb):
        return
    n = 6
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        z0, z1 = a[1] + (b[1] - a[1]) * t0, a[1] + (b[1] - a[1]) * t1
        p0, _ = hit(body, (s * 3, a[0], z0), (-s, 0, 0))
        p1, _ = hit(body, (s * 3, a[0], z1), (-s, 0, 0))
        if not (p0 and p1):
            continue
        mid = (p0 + p1) / 2
        d = p1 - p0
        ang = math.atan2(d.x, d.z)
        rbox(e, m, (0.006, 0.008, d.length + 0.004), (mid.x + s * 0.001, a[0], mid.z), rot=(0, ang, 0), bevel=0, name='shut')


def flare(e, Mt, s, y):
    """A bolted-on fender flare: an arc of rounded section standing out of the arch, rivets along it."""
    segs, r0, r1 = 22, R + 0.05, R + 0.11
    xo = s * (interp(BODY, y)[0] - 0.035)
    ring = []
    for i in range(segs + 1):
        a = math.radians(-12 + i * (204 / segs))
        ca, sa = math.cos(a), math.sin(a)
        ring.append([(xo + s * dx, y - ca * rr, R + 0.02 + sa * rr) for dx, rr in ((-0.05, r1 - 0.02), (0.035, r1), (0.065, (r0 + r1) / 2), (0.05, r0), (-0.05, r0))])
    bm = bmesh.new()
    V = [[bm.verts.new(p) for p in r] for r in ring]
    for i in range(segs):
        for k in range(4):
            bm.faces.new((V[i][k], V[i][k + 1], V[i + 1][k + 1], V[i + 1][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('flare')
    bm.to_mesh(me)
    bm.free()
    o = link(me, 'flare', e, [Mt['paint']])
    md = o.modifiers.new('solid', 'SOLIDIFY')
    md.thickness = 0.012
    subsurf(o, 1)
    apply_all(o)
    for i in range(1, 9):
        a = math.radians(-2 + i * (184 / 9))
        rr = r1 - 0.03
        rcyl(e, Mt['chrome'], 0.011, 0.012, (xo + s * 0.07, y - math.cos(a) * rr, R + 0.02 + math.sin(a) * rr), rot=(0, PI / 2, 0), verts=8, name='rivet')


def mirror(e, Mt, s):
    y, z = -0.42, interp(BODY, -0.42)[2] + 0.08
    x = s * 0.93
    rbox(e, Mt['trim'], (0.12, 0.04, 0.03), (x, y, z - 0.03), bevel=0.01, name='mirrorstalk')
    m = rbox(e, Mt['paint'], (0.12, 0.08, 0.075), (x + s * 0.08, y + 0.02, z), bevel=0.03, segs=3, name='mirror')
    rbox(e, Mt['glass'], (0.1, 0.004, 0.058), (x + s * 0.08, y + 0.062, z), bevel=0.0, name='mirrorglass')


def on_surface(e, body, m, size, origin, direction, out=0.0, bevel=0.01, name='part'):
    """A part set onto the body where a ray hits it, turned to the surface (its local -Y along the normal)."""
    p, n = hit(body, origin, direction)
    if not p:
        return None, None
    o = rbox(e, m, size, tuple(p + n * out), bevel=bevel, name=name)
    o.rotation_euler = n.to_track_quat('-Y', 'Z').to_euler()
    return o, (p, n)


def front(e, body, Mt):
    for s in (1, -1):
        # the headlight: a slim dark housing set into the nose's upper edge, two projectors and an LED brow
        x = s * 0.6
        o, pn = on_surface(e, body, Mt['housing'], (0.4, 0.06, 0.1), (x, -4, 0.55), (0, 1, 0), out=-0.012, bevel=0.02, name='headhousing')
        if pn:
            p, n = pn
            q = n.to_track_quat('-Y', 'Z').to_euler()
            for dx in (-0.09, 0.09):
                for m, r, d, nm in ((Mt['chrome'], 0.04, 0.0, 'projring'), (Mt['head'], 0.03, 0.006, 'projector')):
                    c = rcyl(e, m, r, 0.02, tuple(p + n * (0.02 + d) + Vector((dx, 0, -0.01))), verts=20, name=nm)
                    c.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
            b = rbox(e, Mt['head'], (0.34, 0.012, 0.014), tuple(p + n * 0.03 + Vector((0, 0, 0.035))), bevel=0.004, name='brow')
            b.rotation_euler = q
        on_surface(e, body, Mt['indL' if s > 0 else 'indR'], (0.1, 0.02, 0.03), (s * 0.84, -4, 0.48), (0, 1, 0), out=0.004, bevel=0.006, name='indicator')
    # the bumper intake: a dark recessed mouth with slats, a splitter lip under it
    o, pn = on_surface(e, body, Mt['grille'], (1.0, 0.05, 0.16), (0, -4, 0.37), (0, 1, 0), out=-0.012, bevel=0.03, name='intake')
    if pn:
        p, n = pn
        for k in range(3):
            sl = rbox(e, Mt['trim'], (0.94, 0.012, 0.01), tuple(p + n * 0.01 + Vector((0, 0, -0.045 + k * 0.045))), bevel=0, name='slat')
            sl.rotation_euler = n.to_track_quat('-Y', 'Z').to_euler()
    p, n = hit(body, (0, -4, 0.3), (0, 1, 0))
    if p:
        rbox(e, Mt['trim'], (1.66, 0.14, 0.02), (0, p.y - 0.03, 0.235), bevel=0.008, name='splitter')
    on_surface(e, body, Mt['plate'], (0.34, 0.01, 0.1), (0, -4, 0.5), (0, 1, 0), out=0.005, bevel=0.004, name='plate')
    # hood vents: louvres either side of the centre, following the hood
    for s in (1, -1):
        for k in range(5):
            y = -1.45 + k * 0.065
            o, pn = on_surface(e, body, Mt['grille'], (0.24, 0.035, 0.016), (s * 0.36, y, 3), (0, 0, -1), out=0.002, bevel=0.005, name='louvre')


def rear(e, body, Mt):
    # the tail: a full-width dark light bar, round brake lamps at the ends, amber and white inside
    p, n = hit(body, (0, 4, 0.68), (0, -1, 0))
    ty = p.y if p else 2.17
    rbox(e, Mt['housing'], (1.5, 0.07, 0.15), (0, ty - 0.015, 0.68), bevel=0.03, name='tailbar')
    for s in (1, -1):
        for dx in (0.6, 0.42):
            rcyl(e, Mt['chrome'], 0.07, 0.02, (s * dx, ty + 0.02, 0.68), rot=(PI / 2, 0, 0), verts=24, name='tailring')
            rcyl(e, Mt['brake'], 0.058, 0.03, (s * dx, ty + 0.025, 0.68), rot=(PI / 2, 0, 0), verts=24, name='taillamp')
        rbox(e, Mt['indL' if s > 0 else 'indR'], (0.1, 0.02, 0.05), (s * 0.24, ty + 0.025, 0.68), bevel=0.008, name='rearind')
        rbox(e, Mt['rev'], (0.08, 0.02, 0.05), (s * 0.12, ty + 0.025, 0.68), bevel=0.008, name='reverse')
    # number plate in its recess, the diffuser with fins, quad exhausts
    p, n = hit(body, (0, 4, 0.5), (0, -1, 0))
    py = p.y if p else 2.18
    rbox(e, Mt['trim'], (0.42, 0.03, 0.14), (0, py - 0.005, 0.52), bevel=0.01, name='platerecess')
    rbox(e, Mt['plate'], (0.36, 0.012, 0.11), (0, py + 0.012, 0.52), bevel=0.004, name='plate')
    p, n = hit(body, (0, 4, 0.32), (0, -1, 0))
    dy = p.y if p else 2.15
    rbox(e, Mt['grille'], (1.3, 0.22, 0.12), (0, dy - 0.05, 0.27), bevel=0.02, name='diffuser')
    for k in range(-3, 4):
        rbox(e, Mt['trim'], (0.012, 0.26, 0.1), (k * 0.17, dy - 0.03, 0.25), bevel=0, name='fin')
    for s in (1, -1):
        for dx in (0.5, 0.36):
            rcyl(e, Mt['chrome'], 0.042, 0.16, (s * dx, dy + 0.02, 0.29), rot=(PI / 2, 0, 0), verts=20, name='exhaust')
            rcyl(e, Mt['grille'], 0.032, 0.03, (s * dx, dy + 0.1, 0.29), rot=(PI / 2, 0, 0), verts=20, name='exhaustin')


def spoke(w, m, s, face, a, r0=0.06, r1=0.224):
    """A broad flat spoke: narrow at the hub, wide at the lip, its hub end set back (the dish), edges bevelled."""
    ca, sa = math.cos(a), math.sin(a)
    rad = Vector((0, -sa, ca))      # out along the spoke
    tan = Vector((0, ca, sa))       # across it
    bm = bmesh.new()
    vs = []
    for r, hw, back in ((r0, 0.022, 0.035), (r1, 0.048, 0.0)):
        for dx in (0.0, -0.026):
            for t in (-hw, hw):
                p = rad * r + tan * t
                p.x = s * (face + dx - back)
                vs.append(bm.verts.new(p))
    # vs: hub [front-, front+, back-, back+], lip [front-, front+, back-, back+]
    q = lambda *i: bm.faces.new([vs[k] for k in i])
    q(0, 1, 5, 4); q(2, 6, 7, 3); q(0, 4, 6, 2); q(1, 3, 7, 5); q(0, 2, 3, 1); q(4, 5, 7, 6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('spoke')
    bm.to_mesh(me)
    bm.free()
    o = link(me, 'spoke', w, [m], smooth=False)
    md = o.modifiers.new('bev', 'BEVEL')
    md.width, md.segments = 0.007, 2
    apply_all(o)
    return o


def wheel(e, Mt, tag, loc, s):
    """Tyre (revolved, rounded shoulders, sidewall bulge), a deep-dish rim with a polished lip, five spokes, centre
    cap and lug nuts, and the brake disc behind; all on the axle empty, outer face toward s."""
    w = marker(e, 'wheel_' + tag, loc)
    h = TW / 2
    # the tyre: x across, r radius; from the inner bead round the tread to the outer bead
    tyre = [(-h + 0.03, 0.235), (-h, 0.26), (-h - 0.005, 0.29), (-h + 0.01, R - 0.012), (-h + 0.035, R), (-0.05, R + 0.001),
            (-0.045, R - 0.006), (-0.035, R), (0.035, R), (0.045, R - 0.006), (0.05, R + 0.001), (h - 0.035, R),
            (h - 0.01, R - 0.012), (h + 0.005, 0.29), (h, 0.26), (h - 0.03, 0.235)]
    t = revolve('tyre', w, [(s * x, r) for x, r in tyre], 40, [Mt['rubber']])
    # the rim barrel (dark inside) and the polished lip on the outer face
    revolve('barrel', w, [(s * x, r) for x, r in ((-h + 0.03, 0.232), (h - 0.05, 0.232))], 40, [Mt['housing']])
    revolve('lip', w, [(s * x, r) for x, r in ((h - 0.05, 0.236), (h - 0.03, 0.245), (h - 0.025, 0.238), (h - 0.06, 0.226), (h - 0.09, 0.22))], 40, [Mt['rim']])
    # five spokes from the hub to the lip, set back (the dish)
    face = h - 0.06
    for k in range(5):
        a = k * 2 * PI / 5
        r0, r1 = 0.06, 0.222
        mid = (r0 + r1) / 2
        spoke(w, Mt['rim'], s, face, a)
    revolve('hub', w, [(s * x, r) for x, r in ((face - 0.07, 0.0), (face - 0.07, 0.085), (face - 0.03, 0.08), (face - 0.01, 0.05), (face - 0.005, 0.0))], 24, [Mt['rim']])
    rcyl(w, Mt['trim'], 0.03, 0.012, (s * (face - 0.002), 0, 0), rot=(0, PI / 2, 0), verts=16, name='cap')
    for k in range(5):
        a = k * 2 * PI / 5 + PI / 5
        rcyl(w, Mt['chrome'], 0.011, 0.02, (s * (face - 0.012), -math.sin(a) * 0.055, math.cos(a) * 0.055), rot=(0, PI / 2, 0), verts=6, name='lug')
    # the rim's dark back face (so the spokes don't show the arch through them)
    rcyl(w, Mt['housing'], 0.232, 0.01, (s * (-0.07), 0, 0), rot=(0, PI / 2, 0), verts=32, name='rimback')
    # brake disc behind the spokes
    rcyl(w, Mt['disc'], 0.17, 0.025, (s * (-0.02), 0, 0), rot=(0, PI / 2, 0), verts=32, name='disc')
    return w
