# (part of toma.py and sena.py) bones, joining, a quick look
def add_bones():
    use(arm); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones
    for name, parent, pts in CHAINS:
        par = eb[parent]
        for j in range(len(pts) - 1):
            b = eb.new(f'{name}_{j + 1}'); b.head = pts[j]; b.tail = pts[j + 1]; b.parent = par; par = b
        b = eb.new(f'{name}_end'); b.head = pts[-1]; b.tail = pts[-1] + (pts[-1] - pts[-2]) * .3; b.parent = par
    bpy.ops.object.mode_set(mode='OBJECT')
add_bones()
OBJ = {}
for k, l in R.items(): OBJ[k] = join(k, l)
studio.part_legs(OBJ['gear'], .80); studio.one_leg(OBJ['gear'], .80)
for o in OBJ.values():
    o.parent = arm; m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm
def quick():
    """toon-shaded copies of the materials, for the pictures only"""
    for o in [*OBJ.values(), face, body]:
        for sl in o.material_slots:
            m0 = sl.material; q = m0.copy(); nt = q.node_tree; b = nt.nodes['Principled BSDF']; N = nt.nodes.new; L_ = nt.links.new; out = nt.nodes['Material Output'] if 'Material Output' in nt.nodes else [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
            src = b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None; fl = any(k in m0.name for k in ('EYE', '_FACE'))
            d = N('ShaderNodeBsdfDiffuse'); s = N('ShaderNodeShaderToRGB'); r = N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .22; r.color_ramp.elements[1].position = .34
            r.color_ramp.elements[0].color = (1, 1, 1, 1) if fl else ((.86, .70, .74, 1) if 'SKIN' in m0.name else (.58, .56, .66, 1)); r.color_ramp.elements[1].color = (1.12, 1.12, 1.12, 1) if not fl else (1, 1, 1, 1)
            L_(d.outputs[0], s.inputs[0]); L_(s.outputs[0], r.inputs[0]); mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; L_(r.outputs[0], mx.inputs[6])
            if src: L_(src, mx.inputs[7])
            else: mx.inputs[7].default_value = b.inputs['Base Color'].default_value
            ad = N('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs[0].default_value = 1; L_(mx.outputs[2], ad.inputs[6]); ad.inputs[7].default_value = (0, 0, 0, 1)
            if b.inputs['Emission Color'].links: L_(b.inputs['Emission Color'].links[0].from_socket, ad.inputs[7])
            e = N('ShaderNodeEmission'); L_(ad.outputs[2], e.inputs[0]); t = N('ShaderNodeBsdfTransparent'); ms = N('ShaderNodeMixShader')
            if b.inputs['Alpha'].links: L_(b.inputs['Alpha'].links[0].from_socket, ms.inputs[0])
            else: ms.inputs[0].default_value = 1
            L_(t.outputs[0], ms.inputs[1]); L_(e.outputs[0], ms.inputs[2]); L_(ms.outputs[0], out.inputs[0]); q.surface_render_method = 'BLENDED' if fl else 'DITHERED'; sl.material = q
def scene():
    s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE'; s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .55, .58, 1)
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera = c; c.data.type = 'ORTHO'
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 3; l.data.use_shadow = False; c_ = l; s.collection.objects.link(l); l.parent = c; l.rotation_euler = (math.radians(-35), math.radians(-30), 0)
def shot(name, yaw, z, scale, res=(700, 1000), x=0, pitch=0):
    c = bpy.context.scene.camera; c.data.ortho_scale = scale; a = math.radians(yaw + 180); p = math.radians(pitch); bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = res
    c.location = V((math.sin(a) * 5 * math.cos(p), -math.cos(a) * 5 * math.cos(p), z + 5 * math.sin(p))) + V((math.cos(a), math.sin(a), 0)) * x; c.rotation_euler = (math.pi / 2 - p, 0, a)
    bpy.context.scene.render.filepath = f'{OUT}/shots/{name}.png'; bpy.ops.render.render(write_still=True)
def pose(**k):
    for b in arm.pose.bones: b.rotation_mode = 'XYZ'; b.rotation_euler = (0, 0, 0)
    for n, (axis, deg) in k.items(): # a turn about a world axis
        b = arm.pose.bones[n]; M = b.bone.matrix_local.to_3x3(); b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = (M.inverted() @ Matrix.Rotation(math.radians(deg), 3, V(axis)) @ M).to_quaternion()
    bpy.context.view_layer.update()
APOSE = dict(J_Bip_L_UpperLeg=((0, 1, 0), 5), J_Bip_R_UpperLeg=((0, 1, 0), -5), J_Bip_L_UpperArm=((0, 1, 0), -68), J_Bip_R_UpperArm=((0, 1, 0), 68))
exec(open(os.path.join(os.path.dirname(__file__), 'face.py'), encoding='utf8').read())
exec(open(os.path.join(os.path.dirname(__file__), 'paint_' + BASE + '.py'), encoding='utf8').read())
def warp_toma(p, wide=1):
    """from VRoid's figure to a longer one: longer legs, broader shoulders, a smaller head, finer jaw, heavy boots and arm"""
    x, y, z = p; s = 1 if x > 0 else -1
    if z < .46: k = 1 + PR['boots'] * (1 - smooth(.38, .46, z)); x = s * (.0035 + (abs(x) - .0035) * k) if abs(x) > .0035 else x; y = -.02 + (y + .02) * k; z = z * (1 + PR['boots'] * .5) if z < .05 else z + .05 * PR['boots'] * .5
    if p.z > 1.2 and x < -.165 and PR['arm']:
        c = ax(x); k = 1 + PR['arm'] * smooth(.165, .24, -x) * (1 - .45 * smooth(.60, .66, -x)); y, z = c.y + (y - c.y) * k, c.z + (z - c.z) * k
    x += wide * s * PR['shoulder'] * smooth(.06, .16, abs(x)) * smooth(1.24, 1.40, z)
    if z > 1.49 and abs(p.x) < .20: # the head, from the neck up
        k = 1 - PR['head'] * smooth(1.49, 1.56, z); x, y, z = x * k, y * k, 1.50 + (z - 1.50) * k
        ex, ez = abs(p.x) - .033, p.z - 1.604; g = math.exp(-(ex / .030) ** 2 - (ez / .020) ** 2) * smooth(.045, .07, p.y) * PR['eyes']; x += s * ex * .45 * g; z += ez * g # larger eyes
        t = smooth(1.60, 1.525, p.z) * smooth(-.02, .05, p.y) * smooth(1.50, 1.53, p.z); x *= 1 - PR['jaw'] * t
    z += PR['legs'] * clamp((p.z - .16) / .80); return V((x, y, z)) * PR['size']
warp = warp_toma if BASE == 'toma' else WARP
def reshape():
    for o in [*OBJ.values(), face, body]:
        warp = (lambda p: warp_toma(p, 0)) if BASE == 'toma' and o in (OBJ['hair'], face) else globals()['warp'] # (broad shoulders, but not broad hair)
        blocks = o.data.shape_keys.key_blocks if o.data.shape_keys else None
        if blocks:
            for kb in blocks:
                for d in kb.data: d.co = warp(d.co)
            for v, d in zip(o.data.vertices, blocks[0].data): v.co = d.co
        else:
            for v in o.data.vertices: v.co = warp(v.co)
        o.data.update()
    use(arm); bpy.ops.object.mode_set(mode='EDIT')
    for b in [(b, warp(b.head), warp(b.tail)) for b in arm.data.edit_bones]:
        if b[0].name != 'Root': b[0].use_connect = False
    for b, h, t in [(b, warp(b.head), warp(b.tail)) for b in arm.data.edit_bones]:
        if b.name != 'Root': b.head, b.tail = h, t if (t - h).length > .002 else h + V((0, 0, .01))
    bpy.ops.object.mode_set(mode='OBJECT')
reshape()
studio.round_light(OBJ['hair'], warp(V((0, -.005, 1.62)) if BASE == 'toma' else V(HC)), own=.03 if BASE == 'toma' and not MASKED else .10)
tri = {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in OBJ.items()}; print('TRIS', tri, sum(tri.values()), 'with face and body', sum(tri.values()) + sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (face, body)))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend')
exec(open(os.path.join(os.path.dirname(__file__), 'export.py'), encoding='utf8').read()); export()
if 'quick' in sys.argv:
    quick(); scene(); pose(**APOSE); n = NAME
    for v, y in (('f', 0), ('s', 90), ('b', 180), ('q', -35), ('t', 145)): shot(f'{n}-{v}', y, .92, 2.0)
    shot(f'{n}-h1', -25, 1.60, .62, (900, 900)); shot(f'{n}-h2', 90, 1.60, .62, (900, 900)); shot(f'{n}-h3', 180, 1.45, .75, (900, 900))
