"""Re-encodes images as WebP, for scripts/slim-vrm.mjs --webp.

  blender --background --factory-startup --python blender/webp.py -- <list.json> <quality>

list.json: [[source path, webp path], ...]. Saved straight from the pixels (no view transform), alpha kept.
"""
import json
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:]
pairs = json.load(open(args[0]))
quality = int(args[1])
for src, dst in pairs:
    img = bpy.data.images.load(src)
    img.size[0]  # (loads the pixels: images load lazily)
    img.file_format = 'WEBP'
    try:
        img.save(filepath=dst, quality=quality)
    except Exception as e:  # leave that one as it was
        print('webp failed', src, e)
    bpy.data.images.remove(img)
