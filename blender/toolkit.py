"""Shared helpers for the procedural Blender kits (build_street.py, build_vehicles.py): flat-colour materials,
chunky primitives, asset roots and markers, and workbench preview renders. MIT, like the kits."""
import bpy
import bmesh  # noqa: F401  (re-exported for the kits)
import math
import os
from mathutils import Vector, Matrix  # noqa: F401

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- materials (display sRGB in, linear stored)
_mats = {}


def lin(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def mat(name, rgb):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    c = lin(rgb) + (1.0,)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = 0.6
    if name.startswith('G_'):
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = 1.0
    m.diffuse_color = c  # the workbench preview colour
    _mats[name] = m
    return m


# a small shared palette, in display colour
C = {
    'white': (0.94, 0.94, 0.92), 'offwhite': (0.88, 0.87, 0.83), 'grey': (0.62, 0.63, 0.64), 'midgrey': (0.45, 0.46, 0.48),
    'dark': (0.2, 0.21, 0.23), 'black': (0.09, 0.09, 0.1), 'conc': (0.7, 0.69, 0.66), 'steel': (0.55, 0.58, 0.6),
    'greenpaint': (0.22, 0.3, 0.28), 'orange': (1.0, 0.45, 0.1), 'yellow': (1.0, 0.82, 0.12), 'red': (0.86, 0.16, 0.16),
    'wood': (0.55, 0.42, 0.32), 'darkwood': (0.34, 0.26, 0.2), 'chalk': (0.14, 0.2, 0.17), 'soil': (0.3, 0.22, 0.16),
    'blue': (0.16, 0.42, 0.82), 'bark': (0.42, 0.31, 0.23), 'rubber': (0.13, 0.13, 0.14), 'glassdk': (0.16, 0.19, 0.24),
    'stone': (0.9, 0.86, 0.76), 'acwhite': (0.86, 0.87, 0.85), 'leaf': (0.3, 0.5, 0.26),
}


def M(key_or_rgb, prefix=''):
    if isinstance(key_or_rgb, str):
        return mat(prefix + key_or_rgb, C[key_or_rgb])
    return mat(prefix + 'c_%02x%02x%02x' % tuple(int(v * 255) for v in key_or_rgb), key_or_rgb)


# ---------------------------------------------------------------- primitives
def _finish(o, parent, material, bevel=0.0, smooth=False, segs=1):
    o.data.materials.clear()
    o.data.materials.append(material)
    o.parent = parent
    if bevel > 0:
        md = o.modifiers.new('bevel', 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(40)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(parent, material, size, loc, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, parent, material, bevel)


def cyl(parent, material, r, h, loc, rot=(0, 0, 0), verts=12, r2=None, smooth=True, bevel=0.0, cap=True):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot, end_fill_type='NGON' if cap else 'NOTHING')
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot, end_fill_type='NGON' if cap else 'NOTHING')
    o = _finish(bpy.context.object, parent, material, bevel, smooth)
    if smooth:  # keep the caps flat: only the sides are smooth
        for p in o.data.polygons:
            p.use_smooth = abs(p.normal.z) < 0.7 if rot == (0, 0, 0) else p.use_smooth
    return o


def ball(parent, material, r, loc, scale=(1, 1, 1), sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, parent, material, 0, True)


def ring(parent, material, R, r, loc, rot=(0, 0, 0), maj=20, mn=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mn, location=loc, rotation=rot)
    return _finish(bpy.context.object, parent, material, 0, True)


def tube(parent, material, a, b, r, verts=8):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(parent, material, r, d.length, (a + b) / 2, verts=verts)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    return o


def asset(name):
    e = bpy.data.objects.new('asset_' + name, None)
    bpy.context.scene.collection.objects.link(e)
    return e


def marker(parent, name, loc):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    e.location = loc
    return e


def place(e, x):
    """Spread the assets out along X (for the preview only: the game reads each asset relative to its own root)."""
    e.location.x = x


def preview(PREVIEW, view=(0.9, -1.4, 0.55), dist=3.0, size=520, suffix=''):
    """Workbench renders of each asset (flat colours, cavity and outlines), for checking the look."""
    if not PREVIEW:
        return
    os.makedirs(PREVIEW, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'MATERIAL'
    sh.show_cavity = True
    sh.show_object_outline = True
    sh.show_shadows = True
    sc.render.resolution_x, sc.render.resolution_y = size, size
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.clip_end = 100000  # (landmarks are hundreds of metres tall)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for root in [o for o in sc.objects if o.name.startswith('asset_')]:
        kids = [o for o in root.children_recursive if o.type == 'MESH']
        others = [o for o in sc.objects if o.type == 'MESH' and o not in kids]
        for o in others:
            o.hide_render = True
        for o in kids:
            o.hide_render = False
        pts = [o.matrix_world @ Vector(c) for o in kids for c in o.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        c, rad = (lo + hi) / 2, (hi - lo).length / 2
        cam.location = c + Vector(view).normalized() * rad * dist
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.view_layer.update()
        sc.render.filepath = os.path.join(PREVIEW, root.name[6:] + suffix + '.png')
        bpy.ops.render.render(write_still=True)
