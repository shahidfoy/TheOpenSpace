import sys, math; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *
arm, face, body = load_base(sys.argv[-1], 0.03, float(sys.argv[-2]))
t = bvh(body)
print('SECT z: front back left(+x) | centre y')
for z in [x / 100 for x in range(160, 0, -5)]:
    r = []
    for d in ((0, 1, 0), (0, -1, 0), (1, 0, 0), (.7, .7, 0), (.7, -.7, 0)):
        d = V(d).normalized(); h = t.ray_cast(V((0, 0, z)) + d * .6, -d, .6); r.append(round(.6 - h[3], 3) if h[0] else None)
    print('SECT', z, r)
for x in [.12, .14, .15, .16, .18, .22, .3, .37, .45, .55, .6, .63]:
    v = [p.co for p in body.data.vertices if abs(p.co.x - x) < .012 and p.co.z > 1.2]
    if v: print('ARM', x, 'z', round(min(p.z for p in v), 3), round(max(p.z for p in v), 3), 'y', round(min(p.y for p in v), 3), round(max(p.y for p in v), 3))
for z in (.9, .8, .7, .6, .5, .4, .3, .2, .15, .1, .05):
    v = [p.co for p in body.data.vertices if abs(p.co.z - z) < .015 and p.co.x > 0]
    print('LEG', z, 'x', round(min(p.x for p in v), 3), round(max(p.x for p in v), 3), 'y', round(min(p.y for p in v), 3), round(max(p.y for p in v), 3))
f = [v.co for v in face.data.vertices]
for z in [x / 100 for x in range(int(min(p.z for p in f) * 100) + 1, int(max(p.z for p in f) * 100) + 1, 2)]:
    v = [p for p in f if abs(p.z - z) < .011]; print('HEAD', z, 'x', round(max(p.x for p in v), 3), 'y', round(min(p.y for p in v), 3), round(max(p.y for p in v), 3))
for b in arm.data.bones:
    if any(k in b.name for k in ('_C_', '_R_Upper', '_R_Lower', '_R_Hand', '_R_Foot', '_R_Toe', 'R_FaceEye', '_R_Index', '_R_Thumb')): print('BONE', b.name, [round(x, 3) for x in b.head_local])
print('MESH', len(body.data.polygons), len(face.data.polygons), [m.name for m in face.data.materials])
