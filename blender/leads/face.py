# (part of toma.py and sena.py) skin, eyes and brows: Kuro's plain skin shading, everything drawn on it is new
def base_img(n): return bpy.data.images.load(f'{OUT}/base/emo-{n}.png')
def set_img(m, im, alpha=False, emit=None):
    for n in list(m.node_tree.nodes): m.node_tree.nodes.remove(n)
    nt = m.node_tree; b = nt.nodes.new('ShaderNodeBsdfPrincipled'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0], o.inputs[0]); b.name = 'Principled BSDF'; b.inputs['Roughness'].default_value = .9
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if alpha: nt.links.new(t.outputs[1], b.inputs['Alpha'])
    if emit: e = nt.nodes.new('ShaderNodeTexImage'); e.image = emit; nt.links.new(e.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
def do_face(skin_px, iris, brow, lash='#1a1518', iris_glow=None, glint=None, tone=(1, 1, 1), thick=5):
    """iris = (his or her right eye, left eye)"""
    P = BASE + '-'
    a = iris[0].copy(); w = a.shape[1]; k = np.roll(iris[1], round(.506 * w), 1); a[:, w // 2:] = k[:, w // 2:]
    im = {'Face_00_SKIN': save_png(P + 'face', skin_px, OUT), 'EyeIris': save_png(P + 'iris', a, OUT), 'FaceBrow': save_png(P + 'brow', brow, OUT), 'EyeHighlight': save_png(P + 'glint', glint if glint is not None else glint_px(), OUT)}
    for n, src in (('FaceEyelash', 'M00_000_00_FaceEyelash_00'), ('FaceEyeline', 'M00_000_00_FaceEyeline_00')):
        q = load_px(base_img(src)); al = q[..., 3]; al = sm(.10, .45, al)
        for _ in range(thick): al = np.maximum(al, np.maximum(np.roll(al, 1, 0), np.roll(al, -1, 0)) * .97)
        u_ = np.linspace(0, 1, q.shape[1])[None]; inner = np.exp(-((np.minimum(np.abs(u_ - .47), np.abs(u_ - .53)) / .055) ** 2)); q[..., :3] = hexc(lash) + (hexc('#6b2a2c') - hexc(lash)) * (inner * .8)[..., None] * np.ones(q.shape[:2] + (1,)); q[..., 3] = al; im[n] = save_png(P + n[4:].lower(), q, OUT)
    ew = np.ones((128, 256, 3), np.float32) * hexc('#f6f2f4'); yy = np.linspace(0, 1, 128)[:, None, None]; ew = ew + (hexc('#b9b2cc') - ew) * sm(.565, .59, yy); im['EyeWhite'] = save_png(P + 'white', ew, OUT)
    im['FaceMouth'] = base_img('M00_000_00_FaceMouth_00'); im['FaceMouth'].pack(); im['EyeExtra'] = save_png(P + 'extra', np.zeros((8, 8, 4), np.float32), OUT)
    for m in face.data.materials:
        k = next(k for k in im if k in m.name); e = None
        if k == 'EyeIris' and iris_glow is not None: e = save_png(P + 'iris-glow', iris_glow, OUT)
        set_img(m, im[k], k in ('EyeIris', 'FaceBrow', 'EyeHighlight', 'FaceEyelash', 'FaceEyeline', 'EyeExtra'), e)
def do_body(tone=(1, 1, 1)):
    set_img(body.data.materials[0], save_png(BASE + '-body', np.clip(clean_skin(base_img('M00_001_00_Body_00')) * np.array(tone, np.float32), 0, 1), OUT))
    keep = body.data.materials[0]; body.data.materials.clear(); body.data.materials.append(keep)

def face_shadow(px, blockers, light=(-.10, .42, 1.0), k=.55, col=(.93, .76, .76), n=512, above=1.612):
    """the hard shadow the fringe throws on the brow, painted in"""
    me = face.data; mi = next(i for i, m in enumerate(me.materials) if 'Face_00_SKIN' in m.name); t = face.copy(); t.data = me.copy(); bpy.context.scene.collection.objects.link(t); t.shape_key_clear(); cut(t, lambda f: f.material_index == mi)
    import paint; d0 = paint.DRAFT; paint.DRAFT = 1; b = Bake(t, n); paint.DRAFT = d0; tree = bvh(*blockers); L_ = V(light).normalized(); hit = np.zeros((n, n), np.float32)
    ys, xs = np.nonzero(b.m)
    for i, (y_, x_) in enumerate(zip(ys, xs)):
        p = V(b.p[i]); nn = V(b.n[i])
        if p.z < above or nn.y < .1: continue
        if tree.ray_cast(p + L_ * .004, L_, .055)[0]: hit[y_, x_] = 1
    for _ in range(3): hit = (hit + sum(np.roll(hit, s, a) for s in (1, -1) for a in (0, 1))) / 5
    H = px.shape[0]; q = H // n; big = hit.repeat(q, 0).repeat(q, 1)
    for _ in range(3): big = (big + sum(np.roll(big, s, a) for s in (1, -1) for a in (0, 1))) / 5
    w = sm(.42, .56, big) * k; bpy.data.objects.remove(t); return px * (1 - w[..., None] * (1 - np.array(col, np.float32)))
