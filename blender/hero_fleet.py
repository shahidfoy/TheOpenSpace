"""THE HERO FLEET: the hand-built traffic of the game's cities, to the hero coupe's standard (blender/hero_coupe.py):
sculpted lofted panels (cross-sections, subdivided), arches cut into the body, recessed dark glass with pillars,
shut lines, real light clusters set into the surfaces, bumpers, grilles, mirrors and detailed revolved wheels.
Our own generic designs: no real makes, badges, logos or liveries.

Two families, one rig (blender/build_vehicles.py's header):
  cars    (Tokyo taxi, hatchback, kei, police saloon, supercar): a lower body lofted from plan tables, y -> (half
          width, bottom, top at the shoulder, how far the bonnet / deck dips), and a greenhouse lofted on top, y ->
          (base half width, top half width, roof); glass, roof and pillars picked per panel
  boxes   (van, bus, truck, ambulance, fire engine): rounded-box cabs and bodies lofted the same way, glass and doors
          as panels set onto them
Front -Y, the driver's left +X; wheel_FL/FR/RL/RR empties on the axles; T_paint_* tinted per car; G_* lights;
S_<kind>_<name> surfaces the game shades itself (glass, chrome, rubber, trim).
"""
import math

import bpy
import bmesh
from mathutils import Vector

from toolkit import asset, marker
from hero_coupe import smat, loft, ring_from_half, revolve, rbox, rcyl, hit, interp, apply_all, spoke, on_surface

PI = math.pi


# ---------------------------------------------------------------- materials (shared across the fleet)
def mats(name, colour):
    return {
        'paint': smat('T_paint_' + name, colour, 0.25),
        'glass': smat('S_glass_dark', (0.07, 0.085, 0.1), 0.05),
        'chrome': smat('S_chrome_bright', (0.86, 0.87, 0.88), 0.12, 1.0),
        'rim': smat('S_chrome_rim', (0.74, 0.75, 0.76), 0.25, 1.0),
        'rimdk': smat('S_trim_rimdark', (0.2, 0.21, 0.23), 0.35),
        'steel': smat('S_trim_steelwheel', (0.6, 0.62, 0.65), 0.35),
        'rubber': smat('S_rubber_tyre', (0.075, 0.075, 0.08), 0.85),
        'trim': smat('S_trim_black', (0.05, 0.05, 0.055), 0.45),
        'bumper': smat('S_trim_bumper', (0.16, 0.165, 0.18), 0.5),
        'grille': smat('S_trim_grille', (0.025, 0.025, 0.03), 0.6),
        'disc': smat('S_chrome_disc', (0.42, 0.42, 0.43), 0.45, 1.0),
        'housing': smat('S_trim_housing', (0.12, 0.12, 0.13), 0.2),
        'plate': smat('plate', (0.93, 0.93, 0.9), 0.4),
        'platetxt': smat('platetext', (0.12, 0.32, 0.18), 0.4),
        'white': smat('fleet_white', (0.94, 0.94, 0.92), 0.4),
        'gold': smat('fleet_gold', (0.86, 0.64, 0.26), 0.3),
        'red': smat('fleet_red', (0.84, 0.08, 0.1), 0.4),
        'yellow': smat('fleet_yellow', (0.98, 0.8, 0.12), 0.4),
        'blue': smat('fleet_blue', (0.12, 0.3, 0.75), 0.4),
        'alu': smat('fleet_alu', (0.82, 0.84, 0.86), 0.35),
        'ribs': smat('fleet_ribs', (0.68, 0.7, 0.72), 0.35),
        'well': smat('S_trim_well', (0.03, 0.03, 0.035), 0.8),
        'head': smat('G_head', (1.0, 0.96, 0.86), 0.2, 0, 1.0),
        'brake': smat('G_brake', (0.95, 0.08, 0.1), 0.2, 0, 1.0),
        'rev': smat('G_rev', (0.94, 0.94, 0.94), 0.2, 0, 1.0),
        'indL': smat('G_indL', (1.0, 0.58, 0.08), 0.2, 0, 1.0),
        'indR': smat('G_indR', (1.0, 0.58, 0.08), 0.2, 0, 1.0),
        'sign': smat('G_sign', (1.0, 0.86, 0.35), 0.2, 0, 1.0),
        'beaconR': smat('G_beaconR', (1.0, 0.1, 0.16), 0.2, 0, 1.0),
        'beaconB': smat('G_beaconB', (0.15, 0.35, 1.0), 0.2, 0, 1.0),
    }


# ---------------------------------------------------------------- shapes
def car_half(BODY):
    def half(y):
        hw, zb, zt, dip = interp(BODY, y)
        return [(0, zb), (hw - 0.18, zb), (hw - 0.03, zb + 0.06), (hw, zb + 0.18), (hw + 0.01, zt - 0.17), (hw - 0.02, zt - 0.05),
                (hw - 0.11, zt), (hw - 0.28, zt - dip * 0.7), (hw * 0.3, zt - dip), (0, zt - dip)]
    return half


def box_half(KEYS):
    """A rounded box section: y -> (half width, bottom, top, top corner radius)."""
    def half(y):
        hw, zb, zt, rt = interp(KEYS, y)
        rb = 0.08
        return [(0, zb), (hw - rb, zb), (hw - rb * 0.3, zb + rb * 0.3), (hw, zb + rb), (hw, zt - rt), (hw - rt * 0.3, zt - rt * 0.3), (hw - rt, zt), (0, zt)]
    return half


def cab_half(CAB, BODY):
    def half(y):
        hwb, hwt, zr = interp(CAB, y)
        hw, zb0, zt, dip = interp(BODY, y)
        zb = zt - dip * 0.4 + 0.01
        zr = max(zr, zb + 0.015)
        return [(0, zb - 0.08), (hwb, zb - 0.08), (hwb, zb), (hwt, zr - 0.07), (hwt - 0.025, zr - 0.02), (hwt - 0.09, zr - 0.003), (hwt * 0.4, zr + 0.01), (0, zr + 0.012)]
    return half


def cut_arches(e, Mt, body, W, R, axles, depth=0.45):
    for y in axles:
        for sx in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R + 0.05, depth=depth, location=(sx * (W / 2 + depth / 2 - 0.16), y, R + 0.02), rotation=(0, PI / 2, 0))
            c = bpy.context.object
            md = body.modifiers.new('arch', 'BOOLEAN')
            md.operation, md.object = 'DIFFERENCE', c
            apply_all(body)
            bpy.data.objects.remove(c, do_unlink=True)
            rcyl(e, Mt['well'], R + 0.03, 0.24, (sx * (W / 2 - 0.3), y, R - 0.02), rot=(0, PI / 2, 0), verts=32, name='well')


def oriented(e, m, size, p, n, out=0.0, name='part', bevel=0.006):
    o = rbox(e, m, size, tuple(p + n * out), bevel=bevel, name=name)
    o.rotation_euler = n.to_track_quat('-Y', 'Z').to_euler()
    return o


def strip(e, body, m, s, y, z0, z1, w=0.012, d=0.01, out=0.002, name='shut', n=6):
    """A strip on the body side, vertical (y fixed) from z0 to z1, following the panel (shut lines, pillars)."""
    for i in range(n):
        za, zb = z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n
        pa, _ = hit(body, (s * 4, y, za), (-s, 0, 0))
        pb, _ = hit(body, (s * 4, y, zb), (-s, 0, 0))
        if not (pa and pb):
            continue
        mid, dv = (pa + pb) / 2, pb - pa
        rbox(e, m, (d, w, dv.length + 0.004), (mid.x + s * out, y, mid.z), rot=(0, math.atan2(dv.x, dv.z), 0), bevel=0, name=name)


def band(e, body, m, s, y0, y1, z0, z1, step=0.18, out=0.004, name='band'):
    """A coloured band on the body side between y0 and y1, z0 to z1, in short pieces following the surface."""
    k = max(1, int((y1 - y0) / step))
    for i in range(k):
        y = y0 + (y1 - y0) * (i + 0.5) / k
        pa, _ = hit(body, (s * 4, y, z0), (-s, 0, 0))
        pb, _ = hit(body, (s * 4, y, z1), (-s, 0, 0))
        if not (pa and pb):
            continue
        mid, dv = (pa + pb) / 2, pb - pa
        rbox(e, m, (0.008, (y1 - y0) / k + 0.004, dv.length), (mid.x + s * out, y, mid.z), rot=(0, math.atan2(dv.x, dv.z), 0), bevel=0, name=name)


def mirror(e, Mt, s, x, y, z, paint=True, arm=0.08):
    rbox(e, Mt['trim'], (arm + 0.04, 0.04, 0.03), (x + s * arm / 2, y, z - 0.03), bevel=0.01, name='mirrorstalk')
    rbox(e, Mt['paint'] if paint else Mt['trim'], (0.12, 0.08, 0.09), (x + s * (arm + 0.05), y + 0.02, z), bevel=0.03, segs=3, name='mirror')
    rbox(e, Mt['glass'], (0.1, 0.004, 0.07), (x + s * (arm + 0.05), y + 0.062, z), bevel=0.0, name='mirrorglass')


def lamp(e, body, Mt, side, x, z, w, h, lens, ring=False, inset=-0.01, dirn=None):
    """A light cluster set into the nose (side -1, ray from the front) or tail (side 1): a dark housing on the
    surface, the glowing lens in it, a chrome ring if asked."""
    d = dirn or (0, -side, 0)
    o = Vector((x, side * 8, z)) if dirn is None else Vector((x, 0, z)) - Vector(d) * 8
    p, n = hit(body, tuple(o), d)
    if not p:
        return None
    oriented(e, Mt['housing'], (w + 0.04, 0.05, h + 0.04), p, n, out=inset, name='lamphousing', bevel=0.012)
    if ring:
        c = rcyl(e, Mt['chrome'], min(w, h) / 2 + 0.012, 0.02, tuple(p + n * 0.01), verts=24, name='lampring')
        c.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
        c = rcyl(e, Mt[lens], min(w, h) / 2, 0.025, tuple(p + n * 0.014), verts=24, name='lens')
        c.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
    else:
        oriented(e, Mt[lens], (w, 0.02, h), p, n, out=0.012, name='lens', bevel=0.008)
    return p, n


def plate(e, Mt, p, n, out=0.006):
    oriented(e, Mt['plate'], (0.33, 0.012, 0.165), p, n, out=out, name='plate', bevel=0.004)
    oriented(e, Mt['platetxt'], (0.24, 0.006, 0.05), p + Vector((0, 0, -0.025)), n, out=out + 0.008, name='platetext', bevel=0)
    oriented(e, Mt['platetxt'], (0.12, 0.006, 0.03), p + Vector((0, 0, 0.045)), n, out=out + 0.008, name='platetext', bevel=0)


# ---------------------------------------------------------------- wheels
def hwheel(e, Mt, tag, loc, s, R, TW, style='alloy'):
    """A detailed wheel: a revolved tyre with rounded shoulders and tread grooves, a rim barrel and lip, and the face
    by style: 'alloy' (five spokes, hub, lug nuts), 'steel' (a pressed dish under a hubcap), 'heavy' (a truck's deep
    dish, a raised hub and eight studs); a brake disc behind. On the axle empty, outer face toward s."""
    w = marker(e, 'wheel_' + tag, loc)
    h, Ri = TW / 2, R * 0.68
    tyre = [(-h + 0.03, Ri + 0.004), (-h, Ri + 0.03), (-h - 0.006, (Ri + R) / 2), (-h + 0.01, R - 0.012), (-h + 0.035, R),
            (-h * 0.35, R + 0.001), (-h * 0.3, R - 0.007), (-h * 0.2, R), (h * 0.2, R), (h * 0.3, R - 0.007), (h * 0.35, R + 0.001),
            (h - 0.035, R), (h - 0.01, R - 0.012), (h + 0.006, (Ri + R) / 2), (h, Ri + 0.03), (h - 0.03, Ri + 0.004)]
    revolve('tyre', w, [(s * x, r) for x, r in tyre], 36, [Mt['rubber']])
    revolve('barrel', w, [(s * x, r) for x, r in ((-h + 0.03, Ri), (h - 0.04, Ri))], 32, [Mt['housing']])
    face = h - 0.05
    if style == 'alloy':
        revolve('lip', w, [(s * x, r) for x, r in ((h - 0.04, Ri + 0.004), (h - 0.025, Ri + 0.012), (h - 0.02, Ri + 0.005), (h - 0.05, Ri - 0.008))], 32, [Mt['rim']])
        for k in range(5):
            spoke(w, Mt['rim'], s, face, k * 2 * PI / 5, r0=R * 0.17, r1=Ri - 0.01)
        revolve('hub', w, [(s * x, r) for x, r in ((face - 0.07, 0.0), (face - 0.07, R * 0.25), (face - 0.03, R * 0.24), (face - 0.01, R * 0.15), (face - 0.005, 0.0))], 20, [Mt['rim']])
        rcyl(w, Mt['trim'], R * 0.09, 0.012, (s * (face - 0.002), 0, 0), rot=(0, PI / 2, 0), verts=14, name='cap')
        for k in range(5):
            a = k * 2 * PI / 5 + PI / 5
            rcyl(w, Mt['chrome'], 0.011, 0.02, (s * (face - 0.012), -math.sin(a) * R * 0.165, math.cos(a) * R * 0.165), rot=(0, PI / 2, 0), verts=6, name='lug')
    elif style == 'steel':
        # the pressed steel dish, its vent slots, and a domed plastic hubcap over the middle
        revolve('dish', w, [(s * x, r) for x, r in ((face - 0.04, Ri), (face, Ri - 0.01), (face - 0.01, Ri * 0.7), (face - 0.03, Ri * 0.55), (face - 0.03, 0.0))], 28, [Mt['steel']])
        for k in range(8):
            a = k * 2 * PI / 8
            rbox(w, Mt['housing'], (0.012, 0.06, 0.028), (s * (face - 0.005), -math.sin(a) * Ri * 0.8, math.cos(a) * Ri * 0.8), rot=(a, 0, 0), bevel=0, name='slot')
        revolve('hubcap', w, [(s * x, r) for x, r in ((face - 0.02, Ri * 0.62), (face + 0.012, Ri * 0.58), (face + 0.03, Ri * 0.35), (face + 0.034, 0.0))], 28, [Mt['rim']])
    else:
        revolve('dish', w, [(s * x, r) for x, r in ((face - 0.08, Ri), (face, Ri - 0.012), (face - 0.02, Ri * 0.8), (face - 0.07, Ri * 0.5), (face - 0.07, 0.0))], 28, [Mt['white']])
        revolve('hub', w, [(s * x, r) for x, r in ((face - 0.07, R * 0.3), (face + 0.03, R * 0.28), (face + 0.06, R * 0.16), (face + 0.07, 0.0))], 20, [Mt['steel']])
        for k in range(8):
            a = k * 2 * PI / 8
            rcyl(w, Mt['chrome'], 0.016, 0.03, (s * (face - 0.06), -math.sin(a) * R * 0.38, math.cos(a) * R * 0.38), rot=(0, PI / 2, 0), verts=6, name='stud')
        for k in range(6):
            a = k * 2 * PI / 6 + 0.3
            rbox(w, Mt['housing'], (0.02, 0.09, 0.05), (s * (face - 0.03), -math.sin(a) * Ri * 0.68, math.cos(a) * Ri * 0.68), rot=(a, 0, 0), bevel=0, name='hole')
    rcyl(w, Mt['housing'], Ri, 0.01, (s * (-h + 0.04), 0, 0), rot=(0, PI / 2, 0), verts=28, name='rimback')
    rcyl(w, Mt['disc'], Ri * 0.75, 0.025, (s * (-0.01), 0, 0), rot=(0, PI / 2, 0), verts=28, name='disc')
    return w


def wheels(e, Mt, W, R, TW, axles, style, inset=0.03):
    wx = W / 2 - TW / 2 - inset
    yF, yR = axles
    for tag, (s, y) in {'FL': (1, yF), 'FR': (-1, yF), 'RL': (1, yR), 'RR': (-1, yR)}.items():
        hwheel(e, Mt, tag, (s * wx, y, R), s, R, TW, style)


# ---------------------------------------------------------------- a car from its plan tables
def car(name, colour, P, cab_paint=None):
    """P: L, W, R, TW, axles, BODY, BODY_Y, CAB, CY, ws (windscreen ends), side (side glass ends), rear (rear glass
    from), pillars [y], doors [y], wheel style. Returns (asset, body, cab, materials)."""
    Mt = mats(name, colour)
    e = asset(name)
    half = car_half(P['BODY'])
    n0, nr = len(ring_from_half(half(0), 0)), len(P['BODY_Y'])
    body = loft(name + '_body', e, [ring_from_half(half(y), y) for y in P['BODY_Y']], lambda i, k: 0, [Mt['paint']], levels=2,
                crease=lambda ed: 0.75 if all(v.index < n0 or v.index >= (nr - 1) * n0 for v in ed.verts) else 0)
    cut_arches(e, Mt, body, P['W'], P['R'], P['axles'])
    CY, ws, side, rear = P['CY'], P['ws'], P['side'], P['rear']

    def cab_mat(i, k):
        if i < 0 or k in (0, 1, 13):
            return 0
        y0 = CY[i]
        if y0 < ws:
            return 1
        if k in (2, 11):                                     # the side glass (each side's window edge)
            return 1 if y0 < side else 0
        if 3 <= k <= 10:
            if y0 >= rear:
                return 1
            return 2 if k in (3, 10) else 0                 # drip rails
        return 0
    ch = cab_half(P['CAB'], P['BODY'])
    cab = loft(name + '_cab', e, [ring_from_half(ch(y), y) for y in CY], cab_mat, [cab_paint or Mt['paint'], Mt['glass'], Mt['trim']], levels=2)
    # pillars between the side windows, shut lines and handles on the doors, a sill
    for s in (1, -1):
        for y in P.get('pillars', ()):
            hwb, hwt, zr = interp(P['CAB'], y)
            zb = interp(P['BODY'], y)[2]
            strip(e, cab, Mt['trim'], s, y, zb + 0.01, zr - 0.06, w=0.07, d=0.012, out=0.004, name='pillar')
        for y in P.get('doors', ()):
            zt = interp(P['BODY'], y)[2]
            strip(e, body, Mt['trim'], s, y, 0.34, zt - 0.04, name='shut')
        for y in P.get('handles', ()):
            zt = interp(P['BODY'], y)[2]
            p, n = hit(body, (s * 4, y, zt - 0.14), (-s, 0, 0))
            if p:
                rbox(e, Mt['trim'], (0.03, 0.16, 0.035), (p.x + s * 0.012, y, zt - 0.14), bevel=0.012, name='handle')
        yF, yR = P['axles']
        rbox(e, Mt['trim'], (0.05, yR - yF - 2 * P['R'] - 0.32, 0.1), (s * (interp(P['BODY'], 0)[0] - 0.02), (yF + yR) / 2, 0.29), bevel=0.008, name='sill')
    wheels(e, Mt, P['W'], P['R'], P['TW'], P['axles'], P.get('wheel', 'alloy'))
    return e, body, cab, Mt


def bumpers(e, body, Mt, W, zf, zr, hf=0.16, hr=0.16, m=None):
    for side, z, h in ((-1, zf, hf), (1, zr, hr)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            rbox(e, m or Mt['bumper'], (W * 0.94, 0.12, h), (0, p.y + side * 0.03, z), bevel=0.04, segs=3, name='bumper')


def roof_z(P, y):
    return interp(P['CAB'], y)[2] + 0.012


# ---------------------------------------------------------------- the cars
def tokyo_taxi():
    """The Tokyo cab: a tall, upright one-and-a-half-box taxi in deep indigo with a gold waistline, a short bonnet,
    a big glasshouse, a sliding rear door, fender mirrors and the lit andon lamp on the roof."""
    P = dict(L=4.4, W=1.7, R=0.31, TW=0.2, axles=(-1.42, 1.35), wheel='steel',
             BODY=[(-2.2, (0.7, 0.33, 0.66, 0.0)), (-2.14, (0.8, 0.28, 0.75, 0.02)), (-1.95, (0.84, 0.25, 0.86, 0.04)),
                   (-1.42, (0.85, 0.24, 0.96, 0.05)), (-1.0, (0.85, 0.24, 1.0, 0.03)), (0.0, (0.85, 0.24, 1.02, 0.0)),
                   (1.35, (0.85, 0.24, 1.03, 0.0)), (1.95, (0.84, 0.25, 1.03, 0.0)), (2.14, (0.8, 0.28, 1.0, 0.0)), (2.2, (0.72, 0.33, 0.96, 0.0))],
             BODY_Y=[-2.22, -2.17, -2.08, -1.92, -1.7, -1.42, -1.15, -0.8, -0.3, 0.3, 0.8, 1.15, 1.35, 1.6, 1.85, 2.05, 2.15, 2.21],
             CAB=[(-1.25, (0.8, 0.79, 0.0)), (-1.05, (0.8, 0.74, 1.32)), (-0.72, (0.8, 0.71, 1.72)), (0.0, (0.8, 0.71, 1.76)),
                  (1.2, (0.8, 0.71, 1.76)), (1.92, (0.8, 0.71, 1.73)), (2.08, (0.8, 0.74, 1.3)), (2.14, (0.8, 0.77, 1.45))],
             CY=[-1.25, -1.14, -1.02, -0.9, -0.72, -0.45, 0.0, 0.5, 1.0, 1.45, 1.85, 2.0, 2.14],
             ws=-0.72, side=1.85, rear=1.85, pillars=[0.22, 1.42], doors=[-1.0, 0.18, 1.38], handles=[-0.15, 1.0])
    e, body, cab, Mt = car('tokyotaxi', (0.1, 0.12, 0.22), P)
    for s in (1, -1):
        band(e, body, Mt['gold'], s, -1.95, 2.0, 0.9, 0.93, name='waist')          # the gold waistline
        strip(e, body, Mt['trim'], s, 1.3, 0.92, 0.98, w=0.02)                       # the sliding door's rail end
        p, n = hit(body, (s * 4, 0.8, 0.98), (-s, 0, 0))
        if p:
            rbox(e, Mt['trim'], (0.025, 1.05, 0.025), (p.x + s * 0.01, 0.8, 0.985), bevel=0.006, name='rail')
        # fender mirrors on slim stalks, the old Tokyo cab's signature
        zt = interp(P['BODY'], -1.78)[2]
        rcyl(e, Mt['trim'], 0.01, 0.16, (s * 0.7, -1.78, zt + 0.08), verts=6, name='fenderstalk')
        rbox(e, Mt['trim'], (0.07, 0.1, 0.07), (s * 0.7, -1.76, zt + 0.17), bevel=0.02, name='fendermirror')
        rbox(e, Mt['glass'], (0.05, 0.004, 0.05), (s * 0.7, -1.71, zt + 0.17), bevel=0, name='mirrorglass')
        lamp(e, body, Mt, -1, s * 0.56, 0.72, 0.3, 0.13, 'head')
        lamp(e, body, Mt, -1, s * 0.78, 0.6, 0.08, 0.05, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.74, 0.96, 0.1, 0.42, 'brake')                    # tall tail lamps up the corners
        lamp(e, body, Mt, 1, s * 0.74, 0.66, 0.1, 0.08, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.5, 0.66, 0.1, 0.06, 'rev')
    # the chrome-framed grille between the lamps, three bars
    r = lamp(e, body, Mt, -1, 0, 0.7, 0.62, 0.17, 'head')
    if r:
        p, n = r
        oriented(e, Mt['grille'], (0.62, 0.02, 0.17), p, n, out=0.014, name='grille')
        for k in range(3):
            oriented(e, Mt['chrome'], (0.6, 0.012, 0.014), p + Vector((0, 0, -0.05 + k * 0.05)), n, out=0.026, name='bar', bevel=0)
    bumpers(e, body, Mt, P['W'], 0.4, 0.42, hf=0.2, hr=0.2)
    for side, z in ((-1, 0.48), (1, 0.62)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            plate(e, Mt, p, n, out=0.05 if side < 0 else 0.008)
    # the andon roof lamp on its base
    zr = roof_z(P, -0.25)
    rbox(e, Mt['trim'], (0.38, 0.22, 0.04), (0, -0.25, zr + 0.02), bevel=0.012, name='andonbase')
    rbox(e, Mt['sign'], (0.3, 0.13, 0.17), (0, -0.25, zr + 0.13), bevel=0.04, segs=3, name='andon')
    rcyl(e, Mt['trim'], 0.006, 0.36, (0.3, 1.6, roof_z(P, 1.6) + 0.15), rot=(0.3, 0, 0), verts=6, name='antenna')
    return e


def hatchback():
    """A compact five-door hatch: a short bonnet, a rising waist, a steep hatch with a roof spoiler."""
    P = dict(L=4.0, W=1.78, R=0.32, TW=0.22, axles=(-1.3, 1.3), wheel='alloy',
             BODY=[(-2.0, (0.72, 0.3, 0.62, 0.0)), (-1.94, (0.84, 0.27, 0.7, 0.02)), (-1.75, (0.88, 0.25, 0.8, 0.05)),
                   (-1.3, (0.89, 0.24, 0.9, 0.06)), (-0.8, (0.88, 0.24, 0.95, 0.03)), (0.0, (0.88, 0.24, 0.97, 0.0)),
                   (1.3, (0.89, 0.24, 1.0, 0.0)), (1.8, (0.87, 0.25, 0.99, 0.0)), (1.95, (0.82, 0.28, 0.96, 0.0)), (2.0, (0.72, 0.32, 0.9, 0.0))],
             BODY_Y=[-2.02, -1.97, -1.88, -1.72, -1.5, -1.3, -1.05, -0.7, -0.2, 0.3, 0.8, 1.1, 1.3, 1.55, 1.75, 1.9, 1.97, 2.01],
             CAB=[(-0.85, (0.83, 0.82, 0.0)), (-0.7, (0.83, 0.76, 1.08)), (-0.35, (0.83, 0.68, 1.42)), (0.1, (0.83, 0.66, 1.5)),
                  (1.0, (0.83, 0.66, 1.5)), (1.5, (0.83, 0.68, 1.45)), (1.85, (0.83, 0.75, 1.2)), (1.97, (0.83, 0.78, 1.1))],
             CY=[-0.85, -0.76, -0.64, -0.5, -0.35, -0.1, 0.3, 0.7, 1.05, 1.35, 1.55, 1.78, 1.97],
             ws=-0.35, side=1.35, rear=1.55, pillars=[0.42], doors=[-0.7, 0.38, 1.3], handles=[-0.05, 0.95])
    e, body, cab, Mt = car('hatchback', (0.62, 0.66, 0.72), P)
    for s in (1, -1):
        lamp(e, body, Mt, -1, s * 0.6, 0.72, 0.34, 0.11, 'head')
        lamp(e, body, Mt, -1, s * 0.8, 0.62, 0.07, 0.05, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.7, 0.88, 0.26, 0.14, 'brake')
        lamp(e, body, Mt, 1, s * 0.5, 0.88, 0.1, 0.06, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.3, 0.5, 0.1, 0.05, 'rev')
        mirror(e, Mt, s, s * 0.83, -0.62, 1.0)
    r = hit(body, (0, -8, 0.5), (0, 1, 0))
    if r[0]:
        oriented(e, Mt['grille'], (0.8, 0.03, 0.14), r[0], r[1], out=-0.01, name='intake', bevel=0.02)
        for k in range(2):
            oriented(e, Mt['trim'], (0.76, 0.012, 0.012), r[0] + Vector((0, 0, -0.03 + k * 0.06)), r[1], out=0.006, name='slat', bevel=0)
    bumpers(e, body, Mt, P['W'], 0.38, 0.4, m=Mt['paint'])
    for side, z in ((-1, 0.45), (1, 0.6)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            plate(e, Mt, p, n, out=0.05 if side < 0 else 0.008)
    zr = roof_z(P, 1.75)
    rbox(e, Mt['paint'], (1.3, 0.28, 0.04), (0, 1.78, zr - 0.02), rot=(-0.15, 0, 0), bevel=0.015, name='spoiler')
    rbox(e, Mt['brake'], (0.4, 0.02, 0.02), (0, 1.9, zr - 0.04), bevel=0, name='thirdbrake')
    for s in (1, -1):
        rbox(e, Mt['trim'], (0.04, 1.3, 0.035), (s * 0.6, 0.55, roof_z(P, 0.55) + 0.02), bevel=0.01, name='roofrail')
    return e


def kei():
    """A kei car: a tall box on tiny wheels, all window, a stubby nose and big round-cornered lamps."""
    P = dict(L=3.4, W=1.48, R=0.27, TW=0.17, axles=(-1.12, 1.12), wheel='steel',
             BODY=[(-1.7, (0.6, 0.3, 0.66, 0.0)), (-1.65, (0.7, 0.27, 0.74, 0.01)), (-1.5, (0.73, 0.25, 0.84, 0.02)),
                   (-1.12, (0.74, 0.24, 0.92, 0.02)), (0.0, (0.74, 0.24, 0.96, 0.0)), (1.12, (0.74, 0.24, 0.98, 0.0)),
                   (1.55, (0.73, 0.25, 0.98, 0.0)), (1.66, (0.7, 0.28, 0.96, 0.0)), (1.7, (0.62, 0.32, 0.94, 0.0))],
             BODY_Y=[-1.72, -1.68, -1.6, -1.48, -1.3, -1.12, -0.85, -0.4, 0.0, 0.4, 0.85, 1.12, 1.3, 1.48, 1.6, 1.68, 1.72],
             CAB=[(-1.3, (0.7, 0.69, 0.0)), (-1.15, (0.7, 0.66, 1.2)), (-0.9, (0.7, 0.64, 1.68)), (-0.6, (0.7, 0.64, 1.74)),
                  (1.2, (0.7, 0.64, 1.74)), (1.52, (0.7, 0.65, 1.7)), (1.64, (0.7, 0.68, 1.1)), (1.69, (0.7, 0.67, 1.45))],
             CY=[-1.3, -1.2, -1.08, -0.96, -0.82, -0.6, -0.2, 0.3, 0.8, 1.2, 1.48, 1.6, 1.69],
             ws=-0.82, side=1.48, rear=1.48, pillars=[0.15, 1.32], doors=[-0.95, 0.12, 1.2], handles=[-0.25, 0.85])
    e, body, cab, Mt = car('kei', (0.95, 0.9, 0.82), P, cab_paint=None)
    for s in (1, -1):
        lamp(e, body, Mt, -1, s * 0.5, 0.76, 0.22, 0.2, 'head', ring=True)
        lamp(e, body, Mt, -1, s * 0.66, 0.6, 0.07, 0.05, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.64, 1.0, 0.11, 0.34, 'brake')
        lamp(e, body, Mt, 1, s * 0.64, 0.74, 0.1, 0.07, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.4, 0.5, 0.08, 0.05, 'rev')
        mirror(e, Mt, s, s * 0.7, -0.98, 1.02)
    r = hit(body, (0, -8, 0.78), (0, 1, 0))
    if r[0]:
        oriented(e, Mt['white'], (0.5, 0.02, 0.06), r[0], r[1], out=0.008, name='grillebar', bevel=0.01)
    bumpers(e, body, Mt, P['W'], 0.38, 0.4, hf=0.2, hr=0.2)
    for side, z in ((-1, 0.48), (1, 0.62)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            plate(e, Mt, p, n, out=0.05 if side < 0 else 0.008)
    for s in (1, -1):
        rbox(e, Mt['trim'], (0.035, 2.2, 0.035), (s * 0.58, 0.3, roof_z(P, 0.3) + 0.02), bevel=0.01, name='roofrail')
    return e


def police():
    """A three-box patrol saloon: black below, white above, a red and blue light bar, a push bar."""
    P = dict(L=4.6, W=1.8, R=0.32, TW=0.22, axles=(-1.45, 1.4), wheel='steel',
             BODY=[(-2.3, (0.72, 0.3, 0.62, 0.0)), (-2.24, (0.84, 0.27, 0.7, 0.02)), (-2.0, (0.89, 0.25, 0.8, 0.05)),
                   (-1.45, (0.9, 0.24, 0.88, 0.06)), (-0.7, (0.9, 0.24, 0.92, 0.02)), (0.5, (0.9, 0.24, 0.95, 0.0)),
                   (1.4, (0.9, 0.24, 0.98, 0.03)), (2.05, (0.88, 0.26, 0.99, 0.03)), (2.24, (0.82, 0.3, 0.96, 0.01)), (2.3, (0.72, 0.34, 0.9, 0.0))],
             BODY_Y=[-2.32, -2.27, -2.18, -2.0, -1.75, -1.45, -1.1, -0.7, -0.2, 0.4, 0.9, 1.2, 1.4, 1.65, 1.9, 2.1, 2.22, 2.31],
             CAB=[(-0.72, (0.85, 0.84, 0.0)), (-0.58, (0.85, 0.77, 1.05)), (-0.2, (0.85, 0.68, 1.42)), (0.3, (0.85, 0.66, 1.48)),
                  (0.95, (0.85, 0.66, 1.47)), (1.35, (0.85, 0.7, 1.3)), (1.62, (0.85, 0.8, 1.02)), (1.7, (0.85, 0.84, 0.0))],
             CY=[-0.72, -0.64, -0.52, -0.38, -0.2, 0.05, 0.35, 0.65, 0.95, 1.15, 1.35, 1.52, 1.7],
             ws=-0.2, side=1.15, rear=1.15, pillars=[0.5], doors=[-0.62, 0.48, 1.28], handles=[0.1, 1.15])
    Mt0 = mats('police', (0.1, 0.1, 0.12))
    e, body, cab, Mt = car('police', (0.1, 0.1, 0.12), P, cab_paint=Mt0['white'])
    for s in (1, -1):
        band(e, body, Mt['white'], s, -2.1, 2.15, 0.66, 0.94, name='whiteupper')   # the white upper half
        lamp(e, body, Mt, -1, s * 0.6, 0.7, 0.34, 0.11, 'head')
        lamp(e, body, Mt, -1, s * 0.8, 0.6, 0.07, 0.05, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.66, 0.84, 0.3, 0.12, 'brake')
        lamp(e, body, Mt, 1, s * 0.42, 0.84, 0.1, 0.06, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.25, 0.84, 0.08, 0.06, 'rev')
        mirror(e, Mt, s, s * 0.85, -0.5, 1.0, paint=False)
    for side in (-1,):
        p, n = hit(body, (0, -8, 0.68), (0, 1, 0))
        if p:
            oriented(e, Mt['grille'], (0.7, 0.03, 0.12), p, n, out=-0.005, name='grille', bevel=0.02)
    bumpers(e, body, Mt, P['W'], 0.38, 0.42)
    for side, z in ((-1, 0.45), (1, 0.6)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            plate(e, Mt, p, n, out=0.05 if side < 0 else 0.008)
    # the light bar, a push bar on the nose
    zr = roof_z(P, 0.55)
    rbox(e, Mt['trim'], (1.2, 0.28, 0.06), (0, 0.55, zr + 0.03), bevel=0.02, name='lightbarbase')
    rbox(e, Mt['beaconR'], (0.55, 0.22, 0.12), (0.3, 0.55, zr + 0.12), bevel=0.04, segs=3, name='beacon')
    rbox(e, Mt['beaconB'], (0.55, 0.22, 0.12), (-0.3, 0.55, zr + 0.12), bevel=0.04, segs=3, name='beacon')
    rbox(e, Mt['trim'], (0.12, 0.24, 0.1), (0, 0.55, zr + 0.11), bevel=0.02, name='speaker')
    p, n = hit(body, (0, -8, 0.5), (0, 1, 0))
    if p:
        y0 = p.y - 0.14
        rbox(e, Mt['trim'], (1.0, 0.06, 0.06), (0, y0, 0.66), bevel=0.02, name='pushbar')
        rbox(e, Mt['trim'], (1.0, 0.06, 0.06), (0, y0, 0.42), bevel=0.02, name='pushbar')
        for s in (1, -1):
            rbox(e, Mt['trim'], (0.06, 0.2, 0.4), (s * 0.46, y0 + 0.08, 0.54), bevel=0.02, name='pushbar')
    return e


def supercar():
    """A mid-engine supercar: a low wedge, a cab-forward bubble, deep side intakes, light blades and a fixed wing."""
    P = dict(L=4.5, W=2.0, R=0.34, TW=0.3, axles=(-1.42, 1.32), wheel='alloy',
             BODY=[(-2.25, (0.75, 0.22, 0.42, 0.0)), (-2.18, (0.9, 0.2, 0.48, 0.02)), (-1.9, (0.98, 0.19, 0.56, 0.04)),
                   (-1.42, (1.0, 0.19, 0.66, 0.08)), (-0.7, (0.97, 0.19, 0.72, 0.06)), (0.3, (0.96, 0.19, 0.8, 0.02)),
                   (1.32, (1.0, 0.19, 0.86, 0.06)), (1.9, (0.98, 0.2, 0.84, 0.03)), (2.18, (0.92, 0.24, 0.8, 0.0)), (2.25, (0.8, 0.28, 0.76, 0.0))],
             BODY_Y=[-2.27, -2.22, -2.12, -1.95, -1.72, -1.42, -1.05, -0.7, -0.25, 0.3, 0.8, 1.1, 1.32, 1.6, 1.88, 2.08, 2.18, 2.26],
             CAB=[(-1.0, (0.78, 0.77, 0.0)), (-0.85, (0.78, 0.7, 0.85)), (-0.4, (0.76, 0.6, 1.08)), (0.1, (0.74, 0.56, 1.13)),
                  (0.6, (0.74, 0.56, 1.1)), (1.2, (0.76, 0.62, 0.98)), (1.75, (0.78, 0.74, 0.88)), (1.9, (0.78, 0.77, 0.0))],
             CY=[-1.0, -0.9, -0.75, -0.55, -0.35, -0.1, 0.15, 0.4, 0.65, 0.9, 1.2, 1.5, 1.88],
             ws=-0.35, side=0.65, rear=1.2, pillars=[], doors=[-0.75, 0.75], handles=[])
    e, body, cab, Mt = car('supercar', (0.55, 0.9, 0.12), P)
    for s in (1, -1):
        # side intakes behind the doors
        p, n = hit(body, (s * 4, 0.95, 0.48), (-s, 0, 0))
        if p:
            oriented(e, Mt['grille'], (0.55, 0.04, 0.22), p, n, out=-0.01, name='intake', bevel=0.03)
            for k in range(3):
                oriented(e, Mt['trim'], (0.012, 0.02, 0.2), p + Vector((0, -0.18 + k * 0.18, 0)), n, out=0.006, name='strake', bevel=0)
        lamp(e, body, Mt, -1, s * 0.62, 0.42, 0.42, 0.05, 'head')   # light blades on the nose
        lamp(e, body, Mt, -1, s * 0.86, 0.42, 0.08, 0.04, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.62, 0.66, 0.5, 0.05, 'brake')
        lamp(e, body, Mt, 1, s * 0.86, 0.6, 0.08, 0.04, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.3, 0.6, 0.08, 0.04, 'rev')
        mirror(e, Mt, s, s * 0.8, -0.55, 0.84)
        rbox(e, Mt['trim'], (0.04, 0.1, 0.3), (s * 0.55, 2.0, interp(P['BODY'], 2.0)[2] + 0.12), rot=(-0.15, 0, 0), bevel=0.01, name='wingstand')
    zt = interp(P['BODY'], 2.0)[2]
    rbox(e, Mt['trim'], (1.86, 0.32, 0.035), (0, 2.04, zt + 0.3), rot=(-0.08, 0, 0), bevel=0.014, name='wing')
    for s in (1, -1):
        rbox(e, Mt['trim'], (0.02, 0.36, 0.12), (s * 0.94, 2.04, zt + 0.28), bevel=0.006, name='endplate')
    p, n = hit(body, (0, -8, 0.3), (0, 1, 0))
    if p:
        oriented(e, Mt['grille'], (1.2, 0.04, 0.12), p, n, out=-0.01, name='intake', bevel=0.03)
        rbox(e, Mt['trim'], (1.8, 0.16, 0.02), (0, p.y - 0.03, 0.21), bevel=0.008, name='splitter')
    for k in range(5):
        on_surface(e, body, Mt['grille'], (0.9, 0.035, 0.016), (0, 1.0 + k * 0.12, 3), (0, 0, -1), out=0.002, bevel=0.005, name='louvre')
    p, n = hit(body, (0, 8, 0.34), (0, -1, 0))
    if p:
        rbox(e, Mt['grille'], (1.3, 0.2, 0.14), (0, p.y - 0.06, 0.3), bevel=0.02, name='diffuser')
        for k in range(-3, 4):
            rbox(e, Mt['trim'], (0.012, 0.24, 0.12), (k * 0.17, p.y - 0.04, 0.28), bevel=0, name='fin')
        for x in (-0.12, 0.12):
            rcyl(e, Mt['chrome'], 0.055, 0.14, (x, p.y + 0.02, 0.44), rot=(PI / 2, 0, 0), verts=20, name='exhaust')
            rcyl(e, Mt['grille'], 0.042, 0.03, (x, p.y + 0.09, 0.44), rot=(PI / 2, 0, 0), verts=20, name='exhaustin')
    return e


# ---------------------------------------------------------------- the box family
def side_window(e, Mt, s, x, y, z, ly, lz, frame=0.035):
    """A flush side window on a flat flank: a black rubber frame, the dark glass a touch inside it."""
    rbox(e, Mt['trim'], (0.02, ly + 2 * frame, lz + 2 * frame), (x + s * 0.004, y, z), bevel=0.012, name='winframe')
    rbox(e, Mt['glass'], (0.02, ly, lz), (x + s * 0.012, y, z), bevel=0.01, name='winglass')


def cab_front(e, Mt, body, W, zg, hg, rake=0.12, wfrac=0.9):
    """A cab-over / bus face: the big raked windscreen in a black frame, one wiper per side."""
    p, n = hit(body, (0, -8, zg), (0, 1, 0))
    if not p:
        return None
    rbox(e, Mt['trim'], (W * wfrac + 0.08, 0.03, hg + 0.08), (0, p.y - 0.004, zg), rot=(-rake, 0, 0), bevel=0.03, name='wsframe')
    rbox(e, Mt['glass'], (W * wfrac, 0.03, hg), (0, p.y - 0.02, zg), rot=(-rake, 0, 0), bevel=0.025, name='windscreen')
    for x in (-W * 0.22, W * 0.2):
        rbox(e, Mt['trim'], (0.02, 0.02, hg * 0.55), (x, p.y - 0.04, zg - hg * 0.2), rot=(-rake, 0.5, 0), bevel=0, name='wiper')
    return p


def tall_mirror(e, Mt, s, x, y, z, reach=0.22, h=0.32):
    """A van / truck mirror: a tubular arm out from the door and a tall dark mirror head with its glass."""
    rbox(e, Mt['trim'], (reach, 0.035, 0.035), (x + s * reach / 2, y, z - h * 0.35), bevel=0.012, name='mirrorarm')
    rbox(e, Mt['trim'], (reach, 0.035, 0.035), (x + s * reach / 2, y, z + h * 0.35), bevel=0.012, name='mirrorarm')
    rbox(e, Mt['trim'], (0.08, 0.1, h), (x + s * reach, y, z), bevel=0.025, segs=3, name='mirror')
    rbox(e, Mt['glass'], (0.07, 0.004, h - 0.04), (x + s * reach, y + 0.051, z), bevel=0, name='mirrorglass')


def van():
    """A one-box delivery van: a short sloping nose, a tall windscreen and a high flat roof, glass only up front,
    a sliding side door, twin rear doors."""
    P = dict(L=5.0, W=1.96, R=0.34, TW=0.23, axles=(-1.6, 1.55), wheel='steel',
             BODY=[(-2.5, (0.82, 0.32, 0.72, 0.0)), (-2.44, (0.92, 0.28, 0.82, 0.02)), (-2.2, (0.97, 0.26, 0.96, 0.05)),
                   (-1.6, (0.98, 0.25, 1.08, 0.03)), (-1.0, (0.98, 0.25, 1.12, 0.0)), (2.3, (0.98, 0.25, 1.12, 0.0)),
                   (2.45, (0.95, 0.27, 1.12, 0.0)), (2.5, (0.88, 0.3, 1.1, 0.0))],
             BODY_Y=[-2.52, -2.47, -2.38, -2.22, -2.0, -1.6, -1.25, -0.8, 0.0, 0.8, 1.3, 1.55, 1.85, 2.15, 2.35, 2.46, 2.51],
             CAB=[(-1.95, (0.95, 0.94, 0.0)), (-1.75, (0.95, 0.9, 1.5)), (-1.35, (0.95, 0.9, 2.1)), (-1.0, (0.95, 0.92, 2.2)),
                  (2.3, (0.95, 0.92, 2.2)), (2.44, (0.95, 0.93, 2.16)), (2.49, (0.95, 0.93, 2.05))],
             CY=[-1.95, -1.85, -1.72, -1.55, -1.35, -1.1, -0.6, 0.2, 1.0, 1.8, 2.25, 2.4, 2.49],
             ws=-1.35, side=-0.6, rear=9, pillars=[], doors=[-1.55, -0.55, 0.75], handles=[-1.0, 0.55])
    e, body, cab, Mt = car('van', (0.94, 0.94, 0.92), P)
    W = P['W']
    for s in (1, -1):
        band(e, body, Mt['blue'], s, -2.3, 2.4, 0.88, 0.96, name='stripe')            # a plain livery stripe
        p, n = hit(cab, (s * 4, 0.2, 1.55), (-s, 0, 0))
        if p:
            rbox(e, Mt['trim'], (0.03, 1.4, 0.03), (p.x + s * 0.012, 0.1, 1.95), bevel=0.008, name='sliderail')
        lamp(e, body, Mt, -1, s * 0.66, 0.82, 0.3, 0.16, 'head')
        lamp(e, body, Mt, -1, s * 0.88, 0.72, 0.07, 0.06, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.86, 1.25, 0.12, 0.5, 'brake')                     # tall tail lamps either side
        lamp(e, body, Mt, 1, s * 0.86, 0.9, 0.12, 0.1, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.86, 1.56, 0.12, 0.08, 'rev')
        tall_mirror(e, Mt, s, s * 0.95, -1.55, 1.3, reach=0.14, h=0.26)
    r = hit(body, (0, -8, 0.78), (0, 1, 0))
    if r[0]:
        oriented(e, Mt['grille'], (0.9, 0.03, 0.18), r[0], r[1], out=-0.005, name='grille', bevel=0.02)
        for k in range(3):
            oriented(e, Mt['trim'], (0.86, 0.012, 0.016), r[0] + Vector((0, 0, -0.06 + k * 0.06)), r[1], out=0.008, name='slat', bevel=0)
    bumpers(e, body, Mt, W, 0.4, 0.4, hf=0.22, hr=0.2)
    for side, z in ((-1, 0.5), (1, 0.62)):
        p, n = hit(body, (0, side * 8, z), (0, -side, 0))
        if p:
            plate(e, Mt, p, n, out=0.06 if side < 0 else 0.008)
    p, n = hit(cab, (0, 8, 1.6), (0, -1, 0))
    if p:
        rbox(e, Mt['trim'], (0.014, 0.02, 1.4), (0, p.y + 0.005, 1.45), bevel=0, name='doorsplit')
        for s in (1, -1):
            rbox(e, Mt['glass'], (0.6, 0.02, 0.4), (s * 0.42, p.y + 0.004, 1.85), bevel=0.04, name='rearglass')
            rbox(e, Mt['trim'], (0.03, 0.04, 0.16), (s * 0.08, p.y + 0.02, 1.2), bevel=0.01, name='handle')
    rbox(e, Mt['brake'], (0.3, 0.03, 0.04), (0, 2.46, 2.17), bevel=0.008, name='thirdbrake')
    return e


def bus():
    """A city bus: a long rounded shell, the deep windscreen and lit destination sign, a dark window band split by
    pillars, two glazed doors on the kerb side, a roof pod and rabbit-ear mirrors."""
    L, W, R, TW = 11.0, 2.5, 0.5, 0.3
    axles = (-3.3, 3.0)
    Mt = mats('bus', (0.16, 0.62, 0.55))
    e = asset('bus')
    body = rbox(e, Mt['paint'], (W, L, 2.66), (0, 0, 0.32 + 1.33), bevel=0.16, segs=4, name='bus_shell')
    cut_arches(e, Mt, body, W, R, axles, depth=0.5)
    rbox(e, Mt['white'], (W + 0.012, L - 0.5, 0.36), (0, 0.05, 2.74), bevel=0.04, name='roofband')
    cab_front(e, Mt, body, W, 1.95, 1.5, rake=0.05, wfrac=0.9)
    p, _ = hit(body, (0, -8, 2.75), (0, 1, 0))
    if p:
        rbox(e, Mt['trim'], (1.9, 0.04, 0.34), (0, p.y - 0.01, 2.78), bevel=0.02, name='signframe')
        rbox(e, Mt['sign'], (1.76, 0.03, 0.24), (0, p.y - 0.03, 2.78), bevel=0.01, name='destsign')
    for s in (1, -1):
        x = s * W / 2
        rbox(e, Mt['trim'], (0.02, 8.9, 1.26), (x + s * 0.004, 0.6, 2.0), bevel=0.02, name='bandframe')
        rbox(e, Mt['glass'], (0.02, 8.8, 1.14), (x + s * 0.012, 0.6, 2.0), bevel=0.015, name='band')
        for i in range(9):
            rbox(e, Mt['trim'], (0.03, 0.09, 1.16), (x + s * 0.016, -3.8 + i * 1.1, 2.0), bevel=0, name='pillar')
        rbox(e, Mt['trim'], (0.03, L - 0.6, 0.05), (x + s * 0.01, 0, 1.34), bevel=0, name='rubstrip')
        band(e, body, Mt['white'], s, -5.2, 5.2, 0.5, 0.62, step=0.6, name='skirtband')
        # rabbit-ear mirrors: arms forward of the face, heads hanging down
        rbox(e, Mt['trim'], (0.04, 0.4, 0.04), (s * (W / 2 - 0.05), -5.62, 2.6), rot=(0.4, 0, 0), bevel=0.01, name='mirrorarm')
        rbox(e, Mt['trim'], (0.1, 0.1, 0.36), (s * (W / 2 + 0.05), -5.78, 2.3), bevel=0.03, segs=3, name='mirror')
        lamp(e, body, Mt, -1, s * 0.92, 0.72, 0.36, 0.18, 'head')
        lamp(e, body, Mt, -1, s * 1.12, 0.72, 0.08, 0.12, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 1.05, 0.95, 0.16, 0.32, 'brake')
        lamp(e, body, Mt, 1, s * 1.05, 0.62, 0.16, 0.1, 'indL' if s > 0 else 'indR')
        lamp(e, body, Mt, 1, s * 0.8, 0.62, 0.12, 0.1, 'rev')
    for y in (-4.55, 0.6):  # doors on the kerb side: two glazed leaves in a black frame
        x = -W / 2
        rbox(e, Mt['trim'], (0.03, 1.24, 2.22), (x - 0.008, y, 1.45), bevel=0.02, name='doorframe')
        for k in (-1, 1):
            rbox(e, Mt['glass'], (0.03, 0.52, 2.0), (x - 0.02, y + k * 0.28, 1.47), bevel=0.02, name='doorglass')
        rbox(e, Mt['alu'], (0.04, 0.02, 1.9), (x - 0.026, y, 1.47), bevel=0, name='doorseal')
    p, _ = hit(body, (0, 8, 2.0), (0, -1, 0))
    if p:
        rbox(e, Mt['trim'], (W * 0.8, 0.03, 0.95), (0, p.y + 0.004, 2.05), bevel=0.04, name='rearframe')
        rbox(e, Mt['glass'], (W * 0.74, 0.03, 0.85), (0, p.y + 0.012, 2.05), bevel=0.03, name='rearwindow')
        rbox(e, Mt['grille'], (1.4, 0.03, 0.5), (0, p.y + 0.008, 1.2), bevel=0.02, name='enginegrille')
        for k in range(5):
            rbox(e, Mt['trim'], (1.36, 0.03, 0.02), (0, p.y + 0.02, 1.02 + k * 0.09), bevel=0, name='slat')
    rbox(e, Mt['alu'], (1.6, 2.6, 0.3), (0, 0.8, 3.1), bevel=0.08, segs=3, name='roofpod')       # the air-con pod
    for k in range(4):
        rbox(e, Mt['grille'], (1.3, 0.4, 0.02), (0, -0.2 + k * 0.65, 3.25), bevel=0.01, name='podvent')
    for side, z in ((-1, 0.6), (1, 0.75)):
        p, n = hit(body, (0, side * 8, 0.6), (0, -side, 0))
        if p:
            rbox(e, Mt['bumper'], (W * 0.98, 0.2, 0.34), (0, p.y + side * 0.06, 0.48), bevel=0.06, segs=3, name='bumper')
            plate(e, Mt, Vector((0, p.y + side * 0.16, z)), Vector((0, side, 0)))
    wx = W / 2 - TW / 2 - 0.04
    for tag, (s, y) in {'FL': (1, axles[0]), 'FR': (-1, axles[0]), 'RL': (1, axles[1]), 'RR': (-1, axles[1])}.items():
        hwheel(e, Mt, tag, (s * wx, y, R), s, R, TW, 'heavy')
    return e


def cabover(e, Mt, W, y0, y1, z0, z1, axle, R):
    """A cab-over-engine truck cab: a rounded shell, raked windscreen, side windows, step wells, roof visor."""
    cab = rbox(e, Mt['paint'], (W, y1 - y0, z1 - z0), (0, (y0 + y1) / 2, (z0 + z1) / 2), bevel=0.14, segs=4, name='cab')
    cut_arches(e, Mt, cab, W, R, (axle,), depth=0.5)
    zg = z1 - 0.62
    cab_front(e, Mt, cab, W, zg, 0.86, rake=0.1, wfrac=0.88)
    for s in (1, -1):
        x = s * W / 2
        side_window(e, Mt, s, x, y0 + 0.75, zg + 0.05, 0.75, 0.7)
        rbox(e, Mt['trim'], (0.02, 0.012, z1 - z0 - 0.5), (x + s * 0.004, y0 + 1.25, (z0 + z1) / 2 + 0.1), bevel=0, name='shut')
        rbox(e, Mt['trim'], (0.03, 0.16, 0.035), (x + s * 0.014, y0 + 1.05, zg - 0.45), bevel=0.012, name='handle')
        rbox(e, Mt['alu'], (0.2, 0.5, 0.04), (x - s * 0.05, axle + 0.75, z0 + 0.1), bevel=0.01, name='step')
        tall_mirror(e, Mt, s, x, y0 + 0.2, zg + 0.1, reach=0.26, h=0.42)
    p, n = hit(cab, (0, -8, z0 + 0.45), (0, 1, 0))
    if p:
        rbox(e, Mt['grille'], (W * 0.62, 0.03, 0.42), (0, p.y - 0.005, z0 + 0.55), bevel=0.03, name='grille')
        for k in range(4):
            rbox(e, Mt['chrome'], (W * 0.6, 0.02, 0.025), (0, p.y - 0.02, z0 + 0.4 + k * 0.1), bevel=0, name='bar')
    rbox(e, Mt['trim'], (W * 0.9, 0.3, 0.05), (0, y0 + 0.12, z1 + 0.02), rot=(0.15, 0, 0), bevel=0.02, name='visor')
    for k in range(-2, 3):
        rbox(e, Mt['indL'], (0.09, 0.05, 0.04), (k * 0.3, y0 + 0.05, z1 + 0.06), bevel=0.01, name='marker')
    return cab


def heavy_lamps(e, Mt, cab, W, z, L):
    for s in (1, -1):
        lamp(e, cab, Mt, -1, s * (W / 2 - 0.3), z, 0.32, 0.18, 'head')
        lamp(e, cab, Mt, -1, s * (W / 2 - 0.08), z, 0.1, 0.12, 'indL' if s > 0 else 'indR')
        y = L / 2 - 0.08
        rbox(e, Mt['housing'], (0.62, 0.06, 0.18), (s * (W / 2 - 0.42), y, 0.82), bevel=0.02, name='lamphousing')
        rbox(e, Mt['brake'], (0.2, 0.04, 0.13), (s * (W / 2 - 0.25), y + 0.025, 0.82), bevel=0.01, name='lens')
        rbox(e, Mt['indL' if s > 0 else 'indR'], (0.16, 0.04, 0.13), (s * (W / 2 - 0.45), y + 0.025, 0.82), bevel=0.01, name='lens')
        rbox(e, Mt['rev'], (0.12, 0.04, 0.13), (s * (W / 2 - 0.62), y + 0.025, 0.82), bevel=0.01, name='lens')


def truck():
    """A cab-over box truck: the rounded cab, a ladder chassis, a ribbed aluminium box with a roller door, fuel tank,
    side guards and mud flaps."""
    L, W, R, TW = 7.2, 2.3, 0.46, 0.28
    axles = (-2.5, 2.2)
    Mt = mats('truck', (0.9, 0.42, 0.12))
    e = asset('truck')
    cab = cabover(e, Mt, W, -3.6, -1.6, 0.55, 2.7, axles[0], R)
    rbox(e, Mt['trim'], (W * 0.72, 5.4, 0.28), (0, 0.9, 0.72), bevel=0.02, name='chassis')
    box = rbox(e, Mt['alu'], (W + 0.08, 5.15, 2.55), (0, 1.0, 2.2), bevel=0.04, segs=2, name='cargobox')
    for s in (1, -1):
        x = s * (W / 2 + 0.04)
        for i in range(17):
            rbox(e, Mt['ribs'], (0.03, 0.05, 2.45), (x + s * 0.012, -1.45 + i * 0.306, 2.2), bevel=0, name='rib')
        rbox(e, Mt['paint'], (0.02, 4.9, 0.36), (x + s * 0.03, 1.0, 1.45), bevel=0.01, name='livery')
        rbox(e, Mt['trim'], (0.03, 5.1, 0.05), (x + s * 0.02, 1.0, 3.44), bevel=0, name='toprail')
        rbox(e, Mt['trim'], (0.03, 5.1, 0.05), (x + s * 0.02, 1.0, 0.96), bevel=0, name='botrail')
        rbox(e, Mt['alu'], (0.04, 2.6, 0.04), (s * (W / 2 - 0.02), 0.1, 0.62), bevel=0.01, name='sideguard')
        rbox(e, Mt['alu'], (0.04, 2.6, 0.04), (s * (W / 2 - 0.02), 0.1, 0.42), bevel=0.01, name='sideguard')
        rcyl(e, Mt['alu'], 0.24, 0.9, (s * 0.82, -0.9, 0.66), rot=(PI / 2, 0, 0), verts=20, name='tank')
        rbox(e, Mt['trim'], (0.36, 1.1, 0.05), (s * (W / 2 - 0.16), axles[1], 1.0), bevel=0.01, name='mudguard')
        rbox(e, Mt['trim'], (0.36, 0.02, 0.42), (s * (W / 2 - 0.16), axles[1] + 0.6, 0.62), bevel=0.01, name='mudflap')
    for k in range(12):  # the roller door at the back
        rbox(e, Mt['ribs'], (W - 0.1, 0.03, 0.17), (0, 3.585, 1.12 + k * 0.19), bevel=0.01, name='roller')
    rbox(e, Mt['trim'], (W - 0.06, 0.06, 0.06), (0, 3.6, 3.44), bevel=0, name='doorhead')
    rbox(e, Mt['trim'], (W, 0.12, 0.14), (0, 3.45, 0.55), bevel=0.02, name='underrun')
    rbox(e, Mt['bumper'], (W * 0.98, 0.26, 0.3), (0, -3.68, 0.66), bevel=0.06, segs=3, name='bumper')
    plate(e, Mt, Vector((0, -3.82, 0.66)), Vector((0, -1, 0)))
    plate(e, Mt, Vector((0, 3.53, 0.58)), Vector((0, 1, 0)))
    heavy_lamps(e, Mt, cab, W, 0.98, L)
    wx = W / 2 - TW / 2 - 0.04
    for tag, (s, y) in {'FL': (1, axles[0]), 'FR': (-1, axles[0]), 'RL': (1, axles[1]), 'RR': (-1, axles[1])}.items():
        hwheel(e, Mt, tag, (s * wx, y, R), s, R, TW, 'heavy')
    return e


def ambulance():
    """The city ambulance: the van's cab with a high white box body behind, a red band, the cross, chevrons on the
    back doors, light bars front and back."""
    P = dict(L=5.8, W=2.08, R=0.36, TW=0.24, axles=(-2.0, 2.0), wheel='steel',
             BODY=[(-2.9, (0.86, 0.32, 0.72, 0.0)), (-2.84, (0.97, 0.28, 0.82, 0.02)), (-2.6, (1.02, 0.26, 0.96, 0.05)),
                   (-2.0, (1.03, 0.25, 1.08, 0.03)), (-1.4, (1.03, 0.25, 1.12, 0.0)), (2.75, (1.03, 0.25, 1.12, 0.0)),
                   (2.85, (1.0, 0.27, 1.12, 0.0)), (2.9, (0.92, 0.3, 1.1, 0.0))],
             BODY_Y=[-2.92, -2.87, -2.78, -2.62, -2.4, -2.0, -1.65, -1.2, -0.4, 0.6, 1.5, 2.0, 2.4, 2.7, 2.84, 2.91],
             CAB=[(-2.35, (1.0, 0.99, 0.0)), (-2.15, (1.0, 0.95, 1.5)), (-1.75, (1.0, 0.95, 2.1)), (-1.4, (1.0, 0.97, 2.2)),
                  (-1.0, (1.0, 0.97, 2.2))],
             CY=[-2.35, -2.25, -2.12, -1.95, -1.75, -1.5, -1.25, -1.0],
             ws=-1.75, side=-1.0, rear=9, pillars=[], doors=[-1.95], handles=[-1.4])
    e, body, cab, Mt = car('ambulance', (0.96, 0.96, 0.94), P)
    W = 2.12
    bx = rbox(e, Mt['paint'], (W, 3.95, 2.25), (0, 0.9, 1.78), bevel=0.08, segs=3, name='boxbody')
    for s in (1, -1):
        x = s * W / 2
        rbox(e, Mt['red'], (0.02, 3.8, 0.26), (x + s * 0.004, 0.9, 1.28), bevel=0.005, name='redband')
        rbox(e, Mt['blue'], (0.02, 3.8, 0.06), (x + s * 0.004, 0.9, 1.46), bevel=0, name='blueline')
        side_window(e, Mt, s, x, -0.55, 2.15, 0.55, 0.45)
        rbox(e, Mt['red'], (0.02, 0.14, 0.5), (x + s * 0.006, 1.35, 2.2), bevel=0, name='cross')
        rbox(e, Mt['red'], (0.02, 0.5, 0.14), (x + s * 0.006, 1.35, 2.2), bevel=0, name='cross')
        rbox(e, Mt['trim'], (0.02, 0.012, 1.9), (x + s * 0.004, 0.35, 1.8), bevel=0, name='shut')
        rbox(e, Mt['beaconR' if s > 0 else 'beaconB'], (0.05, 0.24, 0.13), (x + s * 0.02, 2.75, 2.75), bevel=0.02, name='beacon')
        rbox(e, Mt['beaconB' if s > 0 else 'beaconR'], (0.05, 0.24, 0.13), (x + s * 0.02, -1.0, 2.75), bevel=0.02, name='beacon')
        band(e, body, Mt['red'], s, -2.75, -1.05, 0.92, 1.0, name='redband')
        tall_mirror(e, Mt, s, s * 1.02, -1.95, 1.3, reach=0.16, h=0.28)
        lamp(e, body, Mt, -1, s * 0.7, 0.82, 0.3, 0.16, 'head')
        lamp(e, body, Mt, -1, s * 0.92, 0.72, 0.07, 0.06, 'indL' if s > 0 else 'indR')
        y = 2.88
        rbox(e, Mt['housing'], (0.16, 0.05, 0.72), (s * (W / 2 - 0.12), y, 1.1), bevel=0.02, name='lamphousing')
        rbox(e, Mt['brake'], (0.12, 0.04, 0.3), (s * (W / 2 - 0.12), y + 0.02, 1.25), bevel=0.01, name='lens')
        rbox(e, Mt['indL' if s > 0 else 'indR'], (0.12, 0.04, 0.14), (s * (W / 2 - 0.12), y + 0.02, 0.98), bevel=0.01, name='lens')
        rbox(e, Mt['rev'], (0.12, 0.04, 0.12), (s * (W / 2 - 0.12), y + 0.02, 0.82), bevel=0.01, name='lens')
    for i in range(6):  # chevrons on the back doors, red and yellow
        rbox(e, Mt['red'] if i % 2 else Mt['yellow'], (0.24, 0.02, 0.8), (-0.75 + i * 0.3, 2.885, 1.05), rot=(0, 0.55, 0), bevel=0, name='chevron')
    rbox(e, Mt['trim'], (0.014, 0.02, 2.0), (0, 2.89, 1.78), bevel=0, name='doorsplit')
    for s in (1, -1):
        rbox(e, Mt['glass'], (0.6, 0.02, 0.4), (s * 0.45, 2.885, 2.35), bevel=0.04, name='rearglass')
    zr = 2.2
    rbox(e, Mt['trim'], (1.5, 0.3, 0.07), (0, -1.55, zr + 0.04), bevel=0.02, name='lightbarbase')
    rbox(e, Mt['beaconR'], (0.62, 0.24, 0.13), (0.36, -1.55, zr + 0.14), bevel=0.04, segs=3, name='beacon')
    rbox(e, Mt['beaconB'], (0.62, 0.24, 0.13), (-0.36, -1.55, zr + 0.14), bevel=0.04, segs=3, name='beacon')
    rbox(e, Mt['alu'], (1.2, 1.0, 0.16), (0, 1.4, 2.98), bevel=0.05, name='roofac')
    r = hit(body, (0, -8, 0.78), (0, 1, 0))
    if r[0]:
        oriented(e, Mt['grille'], (0.9, 0.03, 0.18), r[0], r[1], out=-0.005, name='grille', bevel=0.02)
    bumpers(e, body, Mt, P['W'], 0.4, 0.4, hf=0.22, hr=0.2)
    p, n = hit(body, (0, -8, 0.5), (0, 1, 0))
    if p:
        plate(e, Mt, p, n, out=0.06)
    return e


def firetruck():
    """A fire engine: a red crew cab, a pump body with roller lockers in aluminium, a ladder on the roof, light bars."""
    L, W, R, TW = 8.4, 2.45, 0.5, 0.3
    axles = (-3.0, 2.7)
    Mt = mats('firetruck', (0.82, 0.07, 0.07))
    e = asset('firetruck')
    cab = cabover(e, Mt, W, -4.2, -1.55, 0.55, 2.8, axles[0], R)
    for s in (1, -1):  # the crew cab's rear windows
        side_window(e, Mt, s, s * W / 2, -2.25, 2.2, 0.6, 0.62)
    rbox(e, Mt['trim'], (W * 0.72, 6.3, 0.3), (0, 0.9, 0.72), bevel=0.02, name='chassis')
    rbox(e, Mt['paint'], (W, 5.7, 2.05), (0, 1.3, 1.85), bevel=0.06, segs=3, name='pumpbody')
    for s in (1, -1):
        x = s * W / 2
        for i in range(4):  # roller-shutter lockers
            yc = -0.85 + i * 1.32
            rbox(e, Mt['trim'], (0.02, 1.2, 1.5), (x + s * 0.004, yc, 1.95), bevel=0.01, name='lockerframe')
            for r_ in range(10):
                rbox(e, Mt['alu'], (0.02, 1.12, 0.13), (x + s * 0.012, yc, 1.28 + r_ * 0.145), bevel=0.006, name='shutter')
        rbox(e, Mt['white'], (0.02, 8.0, 0.1), (x + s * 0.004, 0.05, 1.04), bevel=0, name='stripe')
        rbox(e, Mt['yellow'], (0.02, 8.0, 0.05), (x + s * 0.006, 0.05, 0.95), bevel=0, name='stripe')
        rbox(e, Mt['trim'], (0.36, 1.5, 0.05), (s * (W / 2 - 0.17), axles[1], 1.04), bevel=0.01, name='mudguard')
        for yy in (-1.3, 3.9):
            rcyl(e, Mt['chrome'], 0.035, 0.5, (s * 0.92, yy, 3.1), verts=8, name='ladderpost')
        rcyl(e, Mt['chrome'], 0.04, 5.4, (s * 0.92, 1.3, 3.35), rot=(PI / 2, 0, 0), verts=10, name='ladderrail')
        rbox(e, Mt['beaconR'], (0.05, 0.22, 0.13), (x + s * 0.02, 4.0, 2.75), bevel=0.02, name='beacon')
    for i in range(18):
        rcyl(e, Mt['chrome'], 0.02, 1.84, (0, -1.2 + i * 0.3, 3.35), rot=(0, PI / 2, 0), verts=6, name='rung')
    zr = 2.8
    rbox(e, Mt['trim'], (2.0, 0.32, 0.08), (0, -3.95, zr + 0.06), bevel=0.02, name='lightbarbase')
    for x in (-0.5, 0.5):
        rbox(e, Mt['beaconR'], (0.9, 0.26, 0.14), (x, -3.95, zr + 0.17), bevel=0.04, segs=3, name='beacon')
    rbox(e, Mt['chrome'], (W * 0.98, 0.3, 0.34), (0, -4.3, 0.7), bevel=0.06, segs=3, name='bumper')
    plate(e, Mt, Vector((0, -4.46, 0.7)), Vector((0, -1, 0)))
    for s in (1, -1):
        rbox(e, Mt['beaconR'], (0.14, 0.05, 0.14), (s * 0.45, -4.24, 1.48), bevel=0.02, name='grillebeacon')
    rbox(e, Mt['trim'], (W, 0.14, 0.14), (0, 4.1, 0.55), bevel=0.02, name='underrun')
    heavy_lamps(e, Mt, cab, W, 1.05, L)
    wx = W / 2 - TW / 2 - 0.04
    for tag, (s, y) in {'FL': (1, axles[0]), 'FR': (-1, axles[0]), 'RL': (1, axles[1]), 'RR': (-1, axles[1])}.items():
        hwheel(e, Mt, tag, (s * wx, y, R), s, R, TW, 'heavy')
    return e
