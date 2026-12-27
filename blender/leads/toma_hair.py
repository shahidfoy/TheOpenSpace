# (part of toma.py) the two heads of hair, the port behind the ear
HC = V((0, .012, 1.672)); HR = V((.092, .104, .110)); TILT = 0.0
def skull(th, az, L=0.0):
    a, t = math.radians(az), math.radians(th); n = V((-math.sin(a) * math.sin(t), math.cos(a) * math.sin(t), math.cos(t)))
    if TILT: n = Matrix.Rotation(-TILT, 3, 'X') @ n
    return HC + V((n.x * HR.x, n.y * HR.y, n.z * HR.z)) + n * L
J = lambda a, b: RND.uniform(a, b)
sideness = lambda az: abs(((az + 180) % 360) - 180) # 0 front .. 180 back
def cap_(limit, L=.004, part='hair'):
    P = [[skull(limit(az) * i / 7, az, L) for az in [360 * k / 24 for k in range(24)]] for i in range(8)]
    o = fix(grid('cap_', P, part, close=True)); a = o.data.attributes.new('hv', 'FLOAT_VECTOR', 'POINT')
    for v in o.data.vertices: a.data[v.index].vector = (.10, 0, 3)
    return o
def hair(name, locks, part='hair'):
    """[Lock] -> one mesh; the point attribute 'hv' keeps (along, across, which picture it wears)"""
    vs, fs, at = [], [], []
    for l in locks: v, f, uv, k = l.data(HC); n = len(vs); vs += v; fs += [tuple(n + i for i in q) for q in f]; at += [(a, b, k) for a, b in uv]
    o = make(name, vs, fs, part); a = o.data.attributes.new('hv', 'FLOAT_VECTOR', 'POINT')
    for i, x in enumerate(at): a.data[i].vector = x
    return fix(o)
def polar(p): d = p - HC; return math.degrees(math.atan2(-d.x, d.y)), math.degrees(math.acos(clamp(d.z / d.length, -1, 1)))
limit = lambda az: curve([(0, 50), (40, 54), (70, 78), (95, 100), (130, 118), (180, 122)], sideness(az))
hr = STUDIO['hair']; sc_ = STUDIO['scalp'] # made in VRoid Studio, and kept as it is: its locks, its shading, its picture
for v in hr.data.vertices: # the ends at the back stop above the hood instead of lying spread on it
    q = smooth(.03, -.03, v.co.y) * smooth(1.625, 1.56, v.co.z)
    if q: v.co.z = lerp(v.co.z, 1.60 - (1.60 - v.co.z) * (.62 if HOOD else .80), q); v.co.x *= 1 - .10 * q; v.co.y = lerp(v.co.y, max(v.co.y, -.118), q)
HB = [(-40, 62), (0, 58), (40, 62), (105, 84), (180, 92), (255, 84)] # where the hair's joints sit: azimuth, polar angle
for k, (az, t) in enumerate(HB): CHAINS.append((f'J_Sec_Hair{k + 1}', 'J_Bip_C_Head', [skull(t, az, .02), skull(t + 34, az, .03)]))
of_ = islands(hr); lock = {}
for v, i in zip(hr.data.vertices, of_): lock.setdefault(i, []).append(v.co.copy())
def joint(ps):
    top, low = max(p.z for p in ps), min(p.z for p in ps); tip = min(ps, key=lambda p: p.z); az, t = polar(tip)
    return (0 if t < 96 else 1 + min(range(6), key=lambda k: abs((az - HB[k][0] + 180) % 360 - 180))), top, max(top - low, 1e-4)
JT = {i: joint(ps) for i, ps in lock.items()}; print('LOCKS', len(JT)); it_ = iter(of_)
def hairw(p): # a lock hangs on one joint, or it is torn between two; the short ones on top stay with the head
    k, top, h = JT[next(it_)]; return {'J_Bip_C_Head': 1} if not k else mix({'J_Bip_C_Head': 1}, {f'J_Sec_Hair{k}_1': 1}, .45 * smooth(.50, 1.0, (top - p.z) / h))
bind(hr, hairw); bind(sc_, lambda p: {'J_Bip_C_Head': 1})
if MASKED: # the fringe is pushed up under the mask
    for v in hr.data.vertices:
        az, t = polar(v.co); q = smooth(62, 46, sideness(az)) * smooth(1.70, 1.68, v.co.z)
        if q: v.co.z = lerp(v.co.z, 1.70 - (1.70 - v.co.z) * .12, q); v.co.y = lerp(v.co.y, min(v.co.y, .098), q)
im_ = studio.lock_paint(hr, of_, polar, 'tomam-hair', OUT, '#cfd2dd', '#ffffff', '#9a9eb2', '#b4b8c8') if MASKED else studio.head_paint(hr, polar, 'toma-hair', OUT)
for l in sc_.data.uv_layers[0].data: l.uv = (.5 / 64, .8) if MASKED else (.5, .06) # one plain tone under the locks
sc_.data.uv_layers[0].name = hr.data.uv_layers[0].name
for o in (hr, sc_): set_part(o, 'hair')
add('hair', hr, sc_)
if MASKED: # the strap that holds the mask
    on = bvh(hr, face, sel=lambda c: ((c.x - HC.x) / HR.x) ** 2 + ((c.y - HC.y) / HR.y) ** 2 + (max(c.z - HC.z, 0) / HR.z) ** 2 < 1.38 ** 2) # it is tied over the hair; the ends that flick out stay free
    strap('gear', on, (0, .0, 1.655), (0, -.10, 1), .022, 48, 312, 40, buckles=[33], R=.30, ease=14, lift=.0025, W_=lambda p: {'J_Bip_C_Head': 1})
# the port behind his left ear
q = V((-.094, -.030, 1.640))
for r, h, prt in ((.011, .005, 'plate'), (.006, .007, 'glow')):
    P = [[q + V((-z, math.cos(a) * r * k, math.sin(a) * r * k)) for a in [2 * math.pi * i / 12 for i in range(12)]] for z, k in ((-.004, 1), (h, 1), (h, .01))]
    o = fix(grid('port', P, prt, close=True)); rigid(o, 'J_Bip_C_Head'); add('mech', o)
add('coat', coat, hood); add('wear', top, tr, *boots)

# what the clothes hide is not kept
cut(top, lambda f: f.calc_center_median().z < 1.03 or abs(f.calc_center_median().x) < .112 and not (abs(f.calc_center_median().x) < .105 and f.calc_center_median().y < -.012 and 1.10 < f.calc_center_median().z < 1.43))
la = coat.data.attributes['part']; keepf = {f.index for f in coat.data.polygons if la.data[f.index].value != part_id('lining') or f.center.x > .56 or f.center.z < 1.025 or (f.center.y > .03 and abs(f.center.x) < .13) or (f.center.x < -.10 and f.center.z > 1.33)}
cut(coat, lambda f: f.index in keepf)
cut(body, lambda f: (lambda c: c.x > .565 or (abs(c.x) < .09 and c.z > 1.440))(f.calc_center_median()))
for a in list(body.data.attributes):
    if a.name == 'part': body.data.attributes.remove(a)
