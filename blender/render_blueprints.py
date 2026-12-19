"""Renders orthographic blueprints of the kit vehicles (public/models/vehicles.glb): side, front, back and top on a white
sheet, plus a three-quarter view, all at one scale per vehicle. They are the reference for the detailed bodies
(scripts/tripo-generate.mjs --hq, multiview image-to-3D): the generated body keeps the kit's real proportions,
wheel and light positions, which the game's vehicle rig needs.

Run:  blender --background --factory-startup --python blender/render_blueprints.py -- <out_dir> [names...]
      → <out_dir>/<name>/{left,front,back,right,top,three}.png
"""
import os
import sys
import math

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'blueprints')
ONLY = set(argv[1:])
SIZE = 1024

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('public/models/vehicles.glb'))
roots = [o for o in bpy.data.objects if o.name.startswith('asset_') and o.parent is None]

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_cavity = True
sc.display.shading.show_object_outline = True
sc.display.shading.object_outline_color = (0.05, 0.05, 0.08)
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new('w') if not sc.world else sc.world
sc.display.shading.background_type = 'VIEWPORT'
sc.display.shading.background_color = (1, 1, 1)
sc.render.resolution_x = sc.render.resolution_y = SIZE
sc.view_settings.view_transform = 'Standard'

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
sc.camera = cam


def bounds(root):
    pts = []
    for o in [root] + list(root.children_recursive):
        if o.type == 'MESH':
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


# the kit's front is -Y (Blender) after glTF import's axis swap the file's +Z front is -Y here as well
VIEWS = {
    'front': (Vector((0, -1, 0)), 0),
    'back': (Vector((0, 1, 0)), 0),
    'left': (Vector((1, 0, 0)), 0),    # the driver's left side (+X)
    'right': (Vector((-1, 0, 0)), 0),
    'top': (Vector((0, 0, 1)), 0),
}

for root in roots:
    name = root.name[6:]
    if ONLY and name not in ONLY:
        continue
    for r in roots:
        hide = r is not root
        for o in [r] + list(r.children_recursive):
            o.hide_render = hide
    lo, hi = bounds(root)
    c = (lo + hi) / 2
    ext = max(hi - lo) * 1.12
    d = os.path.join(OUT, name)
    os.makedirs(d, exist_ok=True)
    for v, (dirv, _) in VIEWS.items():
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = ext
        cam.location = c + dirv * (ext * 3)
        cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Z' if v == 'top' else 'Y').to_euler() if v == 'top' else (-dirv).to_track_quat('-Z', 'Y').to_euler()
        if v == 'top':
            cam.rotation_euler = (0, 0, 0)
        sc.render.filepath = os.path.join(d, f'{v}.png')
        bpy.ops.render.render(write_still=True)
    cam.data.type = 'PERSP'
    cam.data.lens = 50
    dirv = Vector((0.75, -1.0, 0.45)).normalized()
    cam.location = c + dirv * (ext * 1.25)
    cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(d, 'three.png')
    bpy.ops.render.render(write_still=True)
    print(f'{name}: {d}')
