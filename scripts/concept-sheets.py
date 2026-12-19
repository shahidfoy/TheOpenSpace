"""Turns a kit vehicle's blueprint views into a detailed concept sheet with OpenAI image editing, then crops it back
into the four views Tripo's multiview image-to-3D takes.

  python scripts/concept-sheets.py [name ...]     (no names = every blueprint without a concept yet)

Reads OPENAI_API_KEY from the environment or the untracked .env.local (never printed).
In:  <assets>/blueprints/<name>/{front,left,back,right}.png   (blender/render_blueprints.py)
Out: <assets>/concepts/<name>/{sheet_in,sheet,front,left,back,right}.png
The sheet is a 2 x 2 grid (front | left / back | right) so the four views are drawn together and agree.
"""
import base64
import io
import json
import os
import re
import sys
import urllib.error
import urllib.request
import uuid

from PIL import Image

ROOT = os.path.abspath(os.environ.get('TOS_ASSETS') or os.path.join(os.getcwd(), '..', '..', 'game-assets'))
BP, OUT = os.path.join(ROOT, 'blueprints'), os.path.join(ROOT, 'concepts')
ORDER = ['front', 'left', 'back', 'right']
CELL = 512

DESC = {
    'hatchback': 'compact Japanese five-door hatchback, pearl white',
    'coupe': 'two-door sports coupe, glossy red',
    'taxi': 'city taxi sedan, yellow, roof taxi sign',
    'tokyotaxi': 'tall boxy modern Japanese taxi, deep navy blue with a gold pinstripe, gold roof lamp',
    'londoncab': 'rounded black hackney carriage cab',
    'police': 'police patrol sedan, black and white panels, red and blue light bar',
    'van': 'white delivery van with a sliding side door',
    'kei': 'tiny boxy Japanese kei car, cream',
    'muscle': 'classic American muscle car, orange with black stripes',
    'supercar': 'wedge-shaped mid-engine supercar, lime green',
    'bus': 'low-floor city bus, teal and white',
    'truck': 'box truck, white cargo box, orange cab',
    'ambulance': 'white ambulance with red and blue stripes and roof lights, no red cross and no medical emblems or symbols',
    'firetruck': 'red fire engine with a ladder on top',
    'moped': 'retro step-through moped scooter, mint green',
    'sportbike': 'sport motorcycle with a full fairing, blue and white',
    'policebike': 'white police motorcycle with blue lights and panniers',
    'heli': 'police helicopter, dark blue and white',
}


def key():
    if os.environ.get('OPENAI_API_KEY'):
        return os.environ['OPENAI_API_KEY'].strip()
    m = re.search(r'^OPENAI_API_KEY=(.+)$', open('.env.local', encoding='utf8').read(), re.M)
    if not m:
        sys.exit('OPENAI_API_KEY not set (environment or .env.local)')
    return m.group(1).strip()


def sheet_in(name):
    s = Image.new('RGB', (CELL * 2, CELL * 2), 'white')
    for i, v in enumerate(ORDER):
        im = Image.open(os.path.join(BP, name, f'{v}.png')).convert('RGB').resize((CELL, CELL), Image.LANCZOS)
        s.paste(im, ((i % 2) * CELL, (i // 2) * CELL))
    return s


def edit(img, prompt, k):
    buf = io.BytesIO()
    img.save(buf, 'PNG')
    b = uuid.uuid4().hex
    parts = []
    for n, v in (('model', os.environ.get('TOS_IMAGE_MODEL', 'gpt-image-2')), ('prompt', prompt), ('size', '1024x1024'), ('quality', 'high'), ('n', '1')):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{n}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="sheet.png"\r\nContent-Type: image/png\r\n\r\n'.encode() + buf.getvalue() + b'\r\n')
    parts.append(f'--{b}--\r\n'.encode())
    req = urllib.request.Request('https://api.openai.com/v1/images/edits', data=b''.join(parts), method='POST',
                                 headers={'Authorization': f'Bearer {k}', 'Content-Type': f'multipart/form-data; boundary={b}'})
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            j = json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f'OpenAI {e.code}: {e.read().decode(errors="replace")[:400]}')
    return Image.open(io.BytesIO(base64.b64decode(j['data'][0]['b64_json']))).convert('RGB')


def main():
    k = key()
    names = [a for a in sys.argv[1:] if not a.startswith('--')] or sorted(os.listdir(BP))
    for name in names:
        d = os.path.join(OUT, name)
        if os.path.exists(os.path.join(d, 'right.png')):
            print(f'{name}: already done')
            continue
        os.makedirs(d, exist_ok=True)
        src = sheet_in(name)
        src.save(os.path.join(d, 'sheet_in.png'))
        prompt = (
            f'This is a 2x2 orthographic blueprint sheet of one vehicle: a {DESC.get(name, name)}. Top-left is the front view, '
            'top-right the left side, bottom-left the back view, bottom-right the right side. Redraw it as a high-end video '
            'game vehicle concept turnaround sheet of the SAME vehicle: keep exactly the same layout, the same four views, '
            'the same silhouette, proportions, wheel positions, window and light placement and colours, and the same scale '
            'in every view. Add rich, believable detail: sculpted body panels and creases, panel gaps, detailed headlight '
            'and tail light clusters, grille, mirrors, door handles, tinted glass with reflections, detailed alloy wheels and '
            'tyres, clean glossy paint with soft highlights. Stylised modern anime game art rendering, crisp and clean. Pure '
            'white background, no shadows on the ground, no text, no labels, no logos, no badges, no number plates, no people.')
        out = edit(src, prompt, k)
        out.save(os.path.join(d, 'sheet.png'))
        w, h = out.size
        for i, v in enumerate(ORDER):
            x, y = (i % 2) * w // 2, (i // 2) * h // 2
            out.crop((x, y, x + w // 2, y + h // 2)).save(os.path.join(d, f'{v}.png'))
        print(f'{name}: {d}')


main()
