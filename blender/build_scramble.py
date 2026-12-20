"""Builds the Scramble's statues (procedural, MIT) and exports public/models/scramble.glb.

Run:  blender --background --factory-startup --python blender/build_scramble.py -- public/models [preview_dir]

Shibuya's two meeting-place statues, at life size, for the PLATEAU zone round the Scramble (src/render/osm/plateau.js
places them at their real spots, scripts/plateau/build-shibuya.mjs STATUES):
  hachiko  the bronze Akita sitting up on its granite pedestal outside the station's Hachikō exit; his left ear
           droops, as the real dog's did, and his tail curls over his back. Faces +Y (the game turns it east,
           toward the station, as in photos of the plaza).
  moyai    the two-faced head of Niijima koga stone, ~2.5 m, on a low stone base (since January 2025 in the west
           plaza of Shibuya Fukuras on Route 246). Its main face looks +Y.
Same conventions as the other kits: metres, up = +Z, origin at the base centre, flat colours. The bodies are
metaballs turned into meshes, so they read as cast and carved rather than stacked primitives.
"""
import bpy
import math
import os
import sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 and argv[1] != '-' else None
os.makedirs(OUT, exist_ok=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from toolkit import *  # noqa: E402,F401,F403
from toolkit import _finish  # noqa: E402

BRONZE = (0.29, 0.25, 0.19)      # weathered bronze, rubbed brighter where hands touch (the paws)
BRONZE_RUB = (0.52, 0.41, 0.26)
GRANITE = (0.66, 0.64, 0.6)
GRANITE_DK = (0.5, 0.49, 0.47)
KOGA = (0.56, 0.57, 0.52)        # Niijima koga stone: grey with a green cast, porous
KOGA_DK = (0.33, 0.34, 0.31)


def part(t, co, r, rot=(0, 0, 0)):
    """One body part, a raw mesh: an ellipsoid ('E', centre, radii) or a capsule ('C', from, to, radius)."""
    if t == 'E':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=co, rotation=[math.radians(v) for v in rot])
        o = bpy.context.object
        o.scale = r
    else:
        a, b, rad = Vector(co), Vector(r[0]), r[1]
        d = b - a
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=rad, depth=d.length, location=(a + b) / 2)
        o = bpy.context.object
        o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        for q in (a, b):  # rounded ends
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=rad, location=q)
            bpy.context.object.select_set(True)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.join()
        o = bpy.context.object
    return o


def blob(parent, material, parts, voxel=0.012, smooth=8):
    """Overlapping parts fused into one smooth cast surface: joined, voxel-remeshed (the joins fill in, like a
    sculpt), smoothed and thinned."""
    objs = [part(*p) for p in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join()
    o = bpy.context.object
    for name, kind, setup in (
        ('remesh', 'REMESH', lambda m: (setattr(m, 'mode', 'VOXEL'), setattr(m, 'voxel_size', voxel))),
        ('smooth', 'SMOOTH', lambda m: (setattr(m, 'factor', 0.8), setattr(m, 'iterations', smooth))),
        ('dec', 'DECIMATE', lambda m: setattr(m, 'ratio', 0.12)),
    ):
        m = o.modifiers.new(name, kind)
        setup(m)
        bpy.ops.object.modifier_apply(modifier=name)
    return _finish(o, parent, material, 0, True)


def hachiko():
    e = asset('hachiko')
    stone, stone_dk = M(GRANITE), M(GRANITE_DK)
    # the pedestal: a stepped plinth, the block (a dark bronze plaque on its front), a thin cap
    box(e, stone_dk, (1.36, 1.0, 0.16), (0, 0, 0.08), bevel=0.02)
    box(e, stone, (1.12, 0.8, 0.92), (0, 0, 0.62), bevel=0.02)
    box(e, stone, (1.2, 0.88, 0.07), (0, 0, 1.115), bevel=0.015)
    box(e, M(BRONZE), (0.5, 0.02, 0.3), (0, 0.405, 0.7), bevel=0.005)
    z, S = 1.15, 1.08  # (the statue is a touch over life size)

    def P(x, y, zz):
        return (x * S, y * S, z + zz * S)

    def R(*r):
        return tuple(v * S for v in r)
    body = [
        ('E', P(0, -0.12, 0.2), R(0.2, 0.24, 0.2)),                    # rump
        ('E', P(0, 0.0, 0.42), R(0.17, 0.16, 0.3), (-22, 0, 0)),       # back and belly, leaning up
        ('E', P(0, 0.12, 0.55), R(0.175, 0.16, 0.18)),                 # deep chest
        ('E', P(0, 0.15, 0.72), R(0.125, 0.12, 0.15), (-15, 0, 0)),    # thick neck
        ('E', P(0, 0.19, 0.86), R(0.125, 0.13, 0.11)),                 # broad head
        ('E', P(0, 0.33, 0.825), R(0.06, 0.12, 0.055), (6, 0, 0)),     # muzzle, a dog's length
        ('E', P(0, 0.31, 0.795), R(0.05, 0.09, 0.03)),                 # jaw
        ('E', P(0, 0.445, 0.84), R(0.03, 0.026, 0.024)),               # nose
    ]
    for sx in (-1, 1):
        body += [
            ('E', P(sx * 0.12, -0.06, 0.18), R(0.09, 0.2, 0.16)),                                  # thighs
            ('E', P(sx * 0.065, 0.2, 0.83), R(0.07, 0.07, 0.065)),                                 # cheeks
            ('E', P(sx * 0.09, 0.12, 0.47), R(0.07, 0.08, 0.12)),                                  # shoulders
            ('C', P(sx * 0.07, 0.15, 0.45), (P(sx * 0.075, 0.19, 0.04), 0.046 * S)),               # front legs
            ('E', P(sx * 0.075, 0.22, 0.025), R(0.046, 0.07, 0.03)),                               # front paws
            ('E', P(sx * 0.13, 0.06, 0.03), R(0.05, 0.09, 0.035)),                                 # hind paws
        ]
    blob(e, M(BRONZE), body)
    for sx in (-1, 1):  # the eyes (dark), and the paws rubbed bright
        ball(e, M((0.12, 0.1, 0.08)), 0.018 * S, P(sx * 0.055, 0.285, 0.885), scale=(1, 0.6, 0.8))
        ball(e, M(BRONZE_RUB), 0.04 * S, P(sx * 0.075, 0.245, 0.03), scale=(1, 1.4, 0.55))
    # ears: the right one up, the left one folded down (Hachikō's own)
    cyl(e, M(BRONZE), 0.042 * S, 0.085 * S, P(0.07, 0.17, 0.975), rot=(math.radians(-12), math.radians(16), 0), verts=10, r2=0.012)
    cyl(e, M(BRONZE), 0.042 * S, 0.085 * S, P(-0.115, 0.18, 0.925), rot=(math.radians(-25), math.radians(-75), 0), verts=10, r2=0.012)
    # the tail, curled up over the rump
    ring(e, M(BRONZE), 0.07 * S, 0.035 * S, P(0, -0.29, 0.4), rot=(math.radians(60), 0, 0), maj=16, mn=8)
    return e


def moyai():
    e = asset('moyai')
    koga, koga_dk = M(KOGA), M(KOGA_DK)
    box(e, koga_dk, (1.3, 1.1, 0.3), (0, 0, 0.15), bevel=0.04)
    head = [
        ('E', (0, 0, 1.4), (0.5, 0.42, 1.1)),          # the long head
        ('E', (0, 0, 0.55), (0.52, 0.45, 0.3)),        # its heavy foot
    ]
    for sy in (1, -1):  # a face each side
        head += [
            ('E', (0, sy * 0.36, 1.8), (0.32, 0.07, 0.06)),                       # brow ridge
            ('C', (0, sy * 0.41, 1.72), ((0, sy * 0.47, 1.3), 0.07)),             # long nose
            ('E', (0, sy * 0.42, 1.3), (0.11, 0.06, 0.05)),                       # nostrils
            ('E', (0, sy * 0.39, 1.05), (0.17, 0.06, 0.05)),                      # pouting lips
            ('E', (0, sy * 0.33, 0.85), (0.2, 0.08, 0.08)),                       # chin
        ]
    for sx in (-1, 1):
        head.append(('E', (sx * 0.48, 0, 1.55), (0.05, 0.12, 0.25)))              # ears
    blob(e, koga, head, voxel=0.02, smooth=6)
    for sy in (1, -1):  # the carved eyes and mouth line
        for sx in (-1, 1):
            ball(e, koga_dk, 1.0, (sx * 0.16, sy * 0.385, 1.62), scale=(0.08, 0.035, 0.05))
        box(e, koga_dk, (0.22, 0.03, 0.022), (0, sy * 0.437, 1.05))
    return e


def merge():
    for root in [o for o in bpy.data.objects if o.name.startswith('asset_')]:
        groups = {}
        for o in [c for c in root.children if c.type == 'MESH']:
            groups.setdefault(o.data.materials[0].name, []).append(o)
        for objs in groups.values():
            if len(objs) < 2:
                continue
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            bpy.ops.object.convert(target='MESH')
            bpy.ops.object.join()


reset()
place(hachiko(), 0.0)
place(moyai(), 3.0)
merge()
path = os.path.join(OUT, 'scramble.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print(f'EXPORTED {path} ({os.path.getsize(path) // 1024} KB)')
preview(PREVIEW, view=(1.0, 1.2, 0.3), dist=2.2, size=640)
print('DONE')
