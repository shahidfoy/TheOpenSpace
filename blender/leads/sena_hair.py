# (part of sena.py) Studio's hair, fitted under the hood; the braids; what is hidden goes
hr, sc_ = STUDIO['hair'], STUDIO['scalp']; studio.soften(hr); studio.soften(sc_); of_ = islands(hr); lock_ = {}
for v, i in zip(hr.data.vertices, of_): lock_.setdefault(i, []).append(v.co.copy())
gone = {i for i, ps in lock_.items() if max(p.y for p in ps) < .012 or (max(p.y for p in ps) < .045 and max(p.z for p in ps) < 1.47)}; print('LOCKS', len(lock_), 'hidden', len(gone)) # under the hood's back nothing can be seen
n0 = {}; vs_ = {v.index for v, i in zip(hr.data.vertices, of_) if i in gone}
bm = bmesh.new(); bm.from_mesh(hr.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in vs_], context='VERTS'); bm.to_mesh(hr.data); bm.free(); of_ = islands(hr)
cut(sc_, lambda f: f.calc_center_median().y > -.03)
for o in (hr, sc_):
    for v in o.data.vertices: # what would come through the hood is drawn in
        d = v.co - HC; r = d.length; d.normalize(); h = HI.ray_cast(HC, d); lim = h[3] - .014 if h[0] else None
        if lim and r > lim: v.co = HC + d * lim
        if v.co.z < 1.40: v.co.y -= .010 * smooth(1.40, 1.36, v.co.z)
if MASKED: # the fringe lies under the mask
    for v in hr.data.vertices:
        q = smooth(.085, .065, abs(v.co.x)) * smooth(1.595, 1.565, v.co.z)
        if q: v.co.y = lerp(v.co.y, min(v.co.y, .083), q); v.co.z = lerp(v.co.z, 1.575 - (1.575 - v.co.z) * .25, q)
def polar(p): d = p - HC; return math.degrees(math.atan2(-d.x, d.y)), math.degrees(math.acos(clamp(d.z / max(d.length, 1e-6), -1, 1)))
HB = [(-60, 'R'), (0, 'C'), (60, 'L')]
for az, n in HB: a = math.radians(az); q = HC + V((-math.sin(a) * .10, math.cos(a) * .105, .045)); CHAINS.append((f'J_Sec_Hair{n}', 'J_Bip_C_Head', [q, q - V((0, 0, .07))]))
span = {}
for v, i in zip(hr.data.vertices, of_): a = span.setdefault(i, [9, -9, None]); a[1] = max(a[1], v.co.z); a[2] = v.co.copy() if v.co.z < a[0] else a[2]; a[0] = min(a[0], v.co.z)
it_ = iter(of_)
def hairw(p):
    lo_, hi_, tip = span[next(it_)]; az = polar(tip)[0]; n = min(HB, key=lambda b: abs(b[0] - az))[1]; return mix({'J_Bip_C_Head': 1}, {f'J_Sec_Hair{n}_1': 1}, .55 * smooth(.45, 1, (hi_ - p.z) / max(hi_ - lo_, 1e-4)))
bind(hr, hairw); bind(sc_, lambda p: {'J_Bip_C_Head': 1})
im_ = studio.lock_paint(hr, of_, polar, NAME + '-hair', OUT, '#2f3040', '#59607a', '#17161f', '#20202b')
for l in sc_.data.uv_layers[0].data: l.uv = (.5 / 64, .8)
sc_.data.uv_layers[0].name = hr.data.uv_layers[0].name
for o in (hr, sc_): set_part(o, 'hair')
add('hair', hr, sc_)
add('coat', coat, hood, roll, *ears); add('wear', top, shorts, leg_, cuff, *boots)
# what the clothes hide is not kept
cut(top, lambda f: not (f.calc_center_median().y < -.02 and 1.12 < f.calc_center_median().z < 1.31) and abs(f.calc_center_median().x) < .125)
cut(leg_, lambda f: f.calc_center_median().z > .345 or f.calc_center_median().z > .5)
cut(body, lambda f: (lambda c: abs(c.x) > .615 or (abs(c.x) > .57 and c.y > .012) or (abs(c.x) < .09 and c.z > 1.335))(f.calc_center_median()))
for o in (body,):
    for a in list(o.data.attributes):
        if a.name == 'part': o.data.attributes.remove(a)
