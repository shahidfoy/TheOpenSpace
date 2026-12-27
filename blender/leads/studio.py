"""A lead made in VRoid Studio (VRM 0.0 export): its face, eyes, body and hair are kept as they are; the figure is only set on
the measurements that the clothes were cut to (the first draft's skeleton)."""
from lib import *
from paint import load_px, save_png, hexc, sm
STUDIO = {}
def tab(t, z): return curve(t, z)
def load_studio(path, lift, dx, dy):
    """dx, dy: [(height, shift)]: how far the legs come in, and how far the figure moves forward, by height"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tmp = os.path.join(tempfile.mkdtemp(), 'base.glb'); shutil.copy(path, tmp); bpy.ops.import_scene.gltf(filepath=tmp); ob = bpy.data.objects
    arm = next(o for o in ob if o.type == 'ARMATURE'); ms = [o for o in ob if o.type == 'MESH' and o.data.materials]; has = lambda o, k: any(k in m.name for m in o.data.materials)
    face = next(o for o in ms if has(o, 'EyeIris')); body = next(o for o in ms if has(o, 'Body_00_SKIN')); hair = next(o for o in ms if has(o, '_Hair_00_HAIR'))
    face.name, body.name = 'Face', 'Body'; print('STUDIO', arm.name, len(face.data.shape_keys.key_blocks) - 1)
    for o in list(ob):
        if o not in (arm, face, body, hair): bpy.data.objects.remove(o)
    def at(p):
        x, y, z = p; z += lift
        if z < 1.0 and abs(x) < .25: x -= math.copysign(tab(dx, z) * min(1, abs(x) / .03), x)
        return V((x, y + tab(dy, z), z))
    for o in (face, body, hair):
        o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
        if o.data.shape_keys:
            for kb in o.data.shape_keys.key_blocks:
                q = np.zeros(len(kb.data) * 3, np.float32); kb.data.foreach_get('co', q); q = q.reshape(-1, 3)
                kb.data.foreach_set('co', np.array([at(p) for p in q.astype(float)], np.float32).ravel())
            for v, d in zip(o.data.vertices, o.data.shape_keys.key_blocks[0].data): v.co = d.co
        else:
            for v in o.data.vertices: v.co = at(v.co)
        o.data.update()
    use(arm); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones
    for b in list(eb):
        if b.name.startswith(('J_Sec', 'Hair')): eb.remove(b)
    for b in eb: b.use_connect = False
    new = [(b, at(b.head), at(b.tail)) for b in eb if b.name != 'Root']
    for b, h, t in new: b.head, b.tail = h, t if (t - h).length > .002 else h + V((0, 0, .01))
    for b in [b for b in eb if b.name.startswith('J_Bip') and not b.children and b.parent and b.name[-1] in '23']: # the ends that VRoid leaves out now
        e = eb.new(b.name + '_end'); d = (b.head - b.parent.head) * .8; e.head = b.head + d; e.tail = e.head + d * .3; e.parent = b; b.tail = e.head
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in (face, body, hair):
        for m in o.data.materials:
            m.name = m.name.replace(' (Instance)', ''); im = [n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and any(l.to_socket.name in ('Base Color', 'Color', 'A', 'B') for l in n.outputs[0].links)]
            if im: STUDIO[m.name] = im[0]
    print('PICTURES', {k: tuple(v.size) for k, v in STUDIO.items()})
    # the hair drawn on the scalp goes with the hair
    sc = body.copy(); sc.data = body.data.copy(); bpy.context.scene.collection.objects.link(sc); k = next(i for i, m in enumerate(sc.data.materials) if 'HairBack' in m.name); cut(sc, lambda f: f.material_index == k); STUDIO['scalp'] = sc; STUDIO['hair'] = hair
    k = next(i for i, m in enumerate(body.data.materials) if 'Body_00_SKIN' in m.name); cut(body, lambda f: f.material_index == k)
    keep = {b.name for b in arm.data.bones}
    for o in (face, body):
        for g in list(o.vertex_groups):
            if g.name not in keep: o.vertex_groups.remove(g)
    return arm, face, body
def soften(o):
    """one smooth skin: VRoid's reduced hair comes with every facet apart"""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(me); bm.free()
    if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
    me.update()
def one_leg(o, z=.84):
    """below the crotch nothing hangs on both legs"""
    ix = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        if v.co.z > z: continue
        own, w = '_R_' if v.co.x > 0 else '_L_', {ix[g.group]: g.weight for g in v.groups}; bad = [b for b in w if any(k in b for k in ('UpperLeg', 'LowerLeg', 'Foot', 'Toe')) and own not in b]
        for b in bad:
            c = b.replace('_L_', '_#_').replace('_R_', '_L_').replace('_#_', '_R_'); o.vertex_groups[b].remove([v.index]); (o.vertex_groups.get(c) or o.vertex_groups.new(name=c)).add([v.index], w[b] + w.get(c, 0), 'REPLACE')
def part_legs(o, z=.80):
    """cuts what still spans from leg to leg"""
    vs = o.data.vertices; bm = bmesh.new(); bm.from_mesh(o.data); bad = [f for f in bm.faces if max(v.co.z for v in f.verts) < z and min(v.co.x for v in f.verts) < -.0005 and max(v.co.x for v in f.verts) > .0005]
    print('LEGS', o.name, len(bad)); bmesh.ops.delete(bm, geom=bad, context='FACES'); bm.to_mesh(o.data); bm.free()
def lock_paint(o, of, polar, name, out, body, shine, tip, shade, ring=(34, 50), n=64):
    """each lock one clean tone (u), painted by how far down the head it is (v): a shine ring, and darker ends"""
    rnd = np.random.default_rng(5); W, H = n * 8, 512; col = {i: k % n for k, i in enumerate(sorted(set(of)))}; uv = o.data.uv_layers[0].data
    t = [polar(v.co)[1] / 150 for v in o.data.vertices]
    for l in o.data.loops: uv[l.index].uv = ((col[of[l.vertex_index]] + .5) / n, .01 + .98 * min(t[l.vertex_index], 1))
    a = np.zeros((H, W, 3), np.float32); v = (np.linspace(0, 1, H) * 150)[:, None]
    for k in range(n):
        j = rnd.uniform(-3, 3); tone = rnd.uniform(0, .2); c = hexc(body) + (hexc(shade) - hexc(body)) * tone; c = np.ones((H, 1), np.float32) * c
        g = sm(ring[0] + j - 2, ring[0] + j + 1, v) * (1 - sm(ring[1] + j * 1.6 - 2, ring[1] + j * 1.6 + 1, v)); c = c + (hexc(shine) - c) * g * .12; c = c + (hexc(tip) - c) * sm(80, 128, v) * .8; a[:, k * 8:k * 8 + 8] = c[:, None]
    return save_png(name, a, out)
def head_paint(o, polar, name, out, body='#2b2c37', root='#20212a', low='#24252f', sheen='#5d6480', tip='#80849a', tips=(98, 136), W=2048, H=512):
    """hair painted by where it is on the head, not by which lock it is: u goes round the head, v from the crown down. Locks
    lie through each other, so two of them at one place must have one colour, or their faces show as patches"""
    rnd = np.random.default_rng(3); uv = o.data.uv_layers[0].data; q = [polar(v.co) for v in o.data.vertices]
    for f in o.data.polygons: # (a face over the seam at the back stays in one piece)
        a0 = None
        for l in f.loop_indices:
            az, t = q[o.data.loops[l].vertex_index]; a0 = az if a0 is None else a0; az = a0 + (az - a0 + 180) % 360 - 180; uv[l].uv = (az / 360 + .5, min(t, 150) / 150)
    v = (np.linspace(0, 1, H) * 150)[:, None]; u = np.linspace(0, 1, W, endpoint=False)
    def saw(n): # points of uneven length round the head, joined at the seam
        c = np.cumsum(rnd.uniform(.6, 1.4, n)); c = np.concatenate([[0], c / c[-1]]); h = rnd.uniform(.35, 1, n); k = np.clip(np.searchsorted(c, u, 'right') - 1, 0, n - 1); f = (u - c[k]) / (c[k + 1] - c[k]); return ((1 - np.abs(f * 2 - 1)) * h[k])[None]
    a = np.ones((H, W, 1), np.float32) * hexc(body); mix_ = lambda a, c, w: a + (hexc(c) - a) * w[..., None]
    a = mix_(a, root, np.broadcast_to(1 - sm(8, 34, v), (H, W))); a = mix_(a, low, np.broadcast_to(sm(62, 100, v), (H, W)))
    up, dn = 40 - 7 * saw(46), 49 + 11 * saw(38); a = mix_(a, sheen, sm(up - .7, up + .7, v) * (1 - sm(dn - .7, dn + .7, v)) * .60)
    t0 = tips[0] + 16 * saw(60); a = mix_(a, tip, sm(t0, t0 + tips[1] - tips[0], v) * .80)
    return save_png(name, np.clip(a, 0, 1).astype(np.float32), out)
def round_light(o, c, own=.10):
    """lights the hair as one round shape with a little of each lock's own form"""
    me = o.data; me.update(); me.normals_split_custom_set_from_vertices([tuple(((v.co - c).normalized() * (1 - own) + v.normal * own).normalized()) for v in me.vertices])
def islands(o):
    """which lock each vertex belongs to"""
    me = o.data; ids = {}; par = []
    of = [ids.setdefault(tuple(round(x, 5) for x in v.co), len(ids)) for v in me.vertices]; par = list(range(len(ids)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in me.edges: a, b = (find(of[i]) for i in e.vertices); par[a] = b
    return [find(i) for i in of]
def tint(im, ramp, name, out):
    """the picture's own light and dark, in new colours: [(brightness 0..1, colour)]"""
    a = load_px(im); g = a[..., :3] @ np.array([.3, .59, .11], np.float32); s = g[a[..., 3] > .5] if (a[..., 3] > .5).any() else g; lo, hi = np.percentile(s, 1), np.percentile(s, 99.7); t = np.clip((g - lo) / max(hi - lo, 1e-4), 0, 1)
    xs = [x for x, _ in ramp]; cs = np.array([hexc(c) for _, c in ramp]); c = np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32); return save_png(name, c, out), t
