# The downloaded characters, opened in another program altogether: blender -b -P scripts/creator-lab/vrm_blender.py   (after vrm.mjs) -> art-src/vrm/*.png
import bpy, glob, os, shutil, math, mathutils
for f in sorted(glob.glob('art-src/vrm/*.vrm')):
    bpy.ops.wm.read_factory_settings(use_empty=True); g = f[:-4] + '.glb'; shutil.copy(f, g); bpy.ops.import_scene.gltf(filepath=os.path.abspath(g)); os.remove(g)
    M = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')]; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    P = [o.matrix_world @ mathutils.Vector(c) for o in M for c in o.bound_box]; lo, hi = min(p.z for p in P), max(p.z for p in P); empty = [i.name for i in bpy.data.images if i.size[0] == 0 and i.type == 'IMAGE']
    print('CHECK', os.path.basename(f), 'meshes', len(M), 'bones', len(arm.data.bones), 'height %.3f' % (hi - lo), 'pictures', len(bpy.data.images), 'unread', empty, 'shape keys', max(len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0 for o in M))
    for o in bpy.data.objects: o.hide_render = o.name.startswith('Icosphere')
    b = next(b for b in arm.pose.bones if 'L_UpperArm' in b.name); b.rotation_mode = 'XYZ'; s = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.05; cam.location = (1.5, 4, (lo + hi) / 2); cam.rotation_euler = (math.pi / 2, 0, math.pi - math.atan2(1.5, 4))
    s.render.engine = 'BLENDER_EEVEE'; w = bpy.data.worlds.new('w'); s.world = w; w.color = (.6, .64, .72); s.eevee.taa_render_samples = 16; s.render.film_transparent = False; s.view_settings.view_transform = 'Standard'; s.render.resolution_x = s.render.resolution_y = 480; s.render.filepath = os.path.abspath(f[:-4] + '.png'); bpy.ops.render.render(write_still=True)
