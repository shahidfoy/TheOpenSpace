"""Re-encodes images as WebP, for scripts/slim-vrm.mjs --webp.

  blender --background --factory-startup --python blender/webp.py -- <list.json> <quality> [max size]

list.json: [[source path, webp path], ...]. Saved straight from the pixels (no view transform), alpha kept.
max size: images bigger than this on either side are scaled down to it, keeping their proportions.
"""
import json
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
pairs = json.load(open(args[0]))
quality = int(args[1])
max_size = int(args[2]) if len(args) > 2 else 0
for src, dst in pairs:
    img = bpy.data.images.load(src)
    w, h = img.size[0], img.size[1]  # (loads the pixels: images load lazily)
    if max_size and max(w, h) > max_size:
        f = max_size / max(w, h)
        img.scale(max(1, round(w * f)), max(1, round(h * f)))
    img.file_format = 'WEBP'
    try:
        img.save(filepath=dst, quality=quality)
    except Exception as e:  # leave that one as it was
        print('webp failed', src, e)
    bpy.data.images.remove(img)
