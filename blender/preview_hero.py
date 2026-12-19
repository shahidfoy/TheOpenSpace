"""Builds the hero coupe alone and renders it in EEVEE under a city environment (glossy paint, glass, chrome) from
four angles, for checking the model against the art direction's car references.

Run:  blender --background --factory-startup --python blender/preview_hero.py -- <out_dir>
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from toolkit import reset  # noqa: E402
import hero_coupe  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'hero_preview')
os.makedirs(OUT, exist_ok=True)

reset()
root = hero_coupe.build()
tris = 0
for o in root.children_recursive:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print(f'TRIS {tris}')

sc = bpy.context.scene
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        sc.render.engine = eng
        break
    except TypeError:
        pass
sc.render.resolution_x, sc.render.resolution_y = 1280, 800
sc.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
nt = w.node_tree
env = nt.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', 'city.exr'))
nt.links.new(env.outputs['Color'], nt.nodes['Background'].inputs['Color'])
nt.nodes['Background'].inputs['Strength'].default_value = 1.0
# a ground plane to sit on
bpy.ops.mesh.primitive_plane_add(size=30)
g = bpy.context.object
gm = bpy.data.materials.new('ground')
gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.05, 0.055, 1)
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.7
g.data.materials.append(gm)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3.0
sun.rotation_euler = (math.radians(50), 0, math.radians(35))
sc.collection.objects.link(sun)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 50
sc.collection.objects.link(cam)
sc.camera = cam
c = Vector((0, 0, 0.6))
for name, v, d in (('front34', (1.0, -1.5, 0.45), 6.2), ('rear34', (-1.1, 1.4, 0.5), 6.2), ('side', (1, 0, 0.12), 6.5), ('wheel', (1.0, -0.55, 0.12), 2.4)):
    tgt = c if name != 'wheel' else Vector((hero_coupe.WX, hero_coupe.YF, hero_coupe.R))
    cam.location = tgt + Vector(v).normalized() * d
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
print('DONE')
