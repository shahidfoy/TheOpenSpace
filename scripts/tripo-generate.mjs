// Generate low-poly vehicle and gear models with the Tripo3D API (text → 3D).
//
//   node scripts/tripo-generate.mjs [name ...]      (no names = everything not generated yet)
//   node scripts/tripo-generate.mjs --hq [name ...]  the detailed street set (cars, furniture, trees) → <assets>/hq/
//   node scripts/tripo-generate.mjs --veg [name ...] the world's vegetation (species by region) → <assets>/veg/
//
// Reads TRIPO_API_KEY from the environment or the untracked .env.local; the key is never printed.
// Originals land OUTSIDE the repo, like the other source assets:
//   ../game-assets/vehicles/<name>/original.glb (+ preview.png, task.json)
// (override the folder with TOS_ASSETS). scripts/build-vehicles.mjs then shrinks them into public/.
// Each model costs ~30 API credits; Tripo keeps outputs for 7 days, so they're downloaded at once.

import fs from 'node:fs';
import path from 'node:path';

const API = 'https://openapi.tripo3d.ai/v3';
const MODEL = 'v3.1-20260211';
const HQ = process.argv.includes('--hq'), VEG = process.argv.includes('--veg');
const OUT = path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets'), VEG ? 'veg' : HQ ? 'hq' : 'vehicles');

// Generic designs only: no real makes, logos or liveries.
const NEG = 'logo, text, brand, emblem, license plate, people, driver, rider, ground, base, pedestal';
// THE DETAILED STREET SET: high-detail bodies for the rigged kit vehicles (the game cuts the baked wheels out and
// keeps its own spinning, steering ones), and the street furniture and trees. Anime game-art look to sit with the
// cel-shaded city: clean shapes, crisp panel lines, hand-painted colour; no real makes or logos.
const CAR = 'high quality stylized anime game vehicle, clean crisp panel lines, detailed headlights and tail lights, tinted windows, hand-painted PBR textures, modern anime city art style, side view symmetric, centered, no driver, no logo';
const PROP = 'high quality stylized anime game prop, clean shapes, hand-painted PBR textures, modern anime city art style, centered, standing upright';
export const HQ_ITEMS = {
  hatchback: `a compact Japanese five-door hatchback car, pearl white paint, ${CAR}`,
  coupe: `a sleek two-door sports coupe, glossy red paint, ${CAR}`,
  taxi: `a classic city taxi sedan, yellow paint with a roof taxi sign, ${CAR}`,
  tokyotaxi: `a tall boxy modern Japanese taxi, deep navy blue paint, roof lamp, ${CAR}`,
  londoncab: `a rounded black hackney carriage cab, upright tall roof, ${CAR}`,
  police: `a police patrol sedan, black and white panels, red and blue roof light bar, ${CAR}`,
  van: `a white boxy delivery van, sliding side door, ${CAR}`,
  kei: `a tiny boxy Japanese kei car, cream paint, ${CAR}`,
  muscle: `a classic American muscle car, orange paint with black stripes, ${CAR}`,
  supercar: `a wedge-shaped mid-engine supercar, lime green paint, ${CAR}`,
  bus: `a low-floor city bus, teal and white livery, large windows, ${CAR}`,
  truck: `a box truck with a white cargo box and orange cab, ${CAR}`,
  ambulance: `a white ambulance van with red stripes and roof lights, ${CAR}`,
  firetruck: `a red fire engine with a ladder on top, ${CAR}`,
  moped: `a retro step-through moped scooter, mint green, ${CAR}`,
  sportbike: `a modern sport motorcycle with full fairing, blue and white, ${CAR}`,
  policebike: `a white police motorcycle with blue lights and panniers, ${CAR}`,
  heli: `a police helicopter, dark blue and white, ${CAR}`,
  lamp: `a modern Japanese street lamp, slim dark green pole with a curved arm and flat LED head, ${PROP}`,
  pole: `a Japanese concrete utility pole with cross-arms, insulators, transformer cans and yellow and black striped guard at the base, ${PROP}`,
  vending: `a Japanese drink vending machine, rows of colourful bottles behind glass, buttons, ${PROP}`,
  bicycle: `a Japanese city bicycle mamachari with a front basket, silver, ${PROP}`,
  scooter: `a small parked 50cc scooter, white, ${PROP}`,
  tree_zelkova: `a street tree, zelkova, full rounded canopy of layered leaf clumps, slim trunk, ${PROP}`,
  tree_ginkgo: `a street tree, ginkgo, tall conical canopy of bright leaf clumps, ${PROP}`,
  tree_cherry: `a cherry blossom tree, soft pink blossom clumps, dark trunk, ${PROP}`,
  shrub: `a low clipped hedge shrub clump, ${PROP}`,
  planter: `a rectangular concrete planter box with flowers and shrubs, ${PROP}`,
  acunit: `an outdoor air conditioner unit with a fan grille, white, ${PROP}`,
  bench: `a modern city bench, wooden slats and metal frame, ${PROP}`,
  busstop: `a modern bus stop shelter with glass panels and a bench, no text, ${PROP}`,
  hydrant: `a red fire hydrant, ${PROP}`,
  cone: `an orange traffic cone with a reflective white band, ${PROP}`,
  barrier: `a yellow and black striped road barrier, ${PROP}`,
  bins: `two street recycling bins, blue and green, ${PROP}`,
};
// THE VEGETATION: one plant per species, light enough to instance by the thousand (the game picks species by
// region, latitude, height and terrain: src/render/osm/vegetation.js). Same anime look as the street.
const PLANT = 'stylized anime open-world game asset, hand-painted textures, clean readable leaf clumps, soft cel-shaded look, single plant, centered, standing upright, no ground, no base, no pot';
const VEG_NEG = 'pot, planter, vase, ground, base, pedestal, platform, rocks, soil disc, grass base, text, logo, people';
export const VEG_ITEMS = {
  pine_jp: `a Japanese black pine tree, twisted leaning dark trunk, flat layered cloud-shaped pads of dark green needles, ${PLANT}`,
  fir: `a tall slender mountain fir tree, narrow conical shape, dense tiers of dark blue-green drooping branches, ${PLANT}`,
  palm: `a coconut palm tree, tall gently curved ringed trunk, crown of long arching green fronds, ${PLANT}`,
  birch: `a silver birch tree, slim white bark trunk with black marks, light airy crown of small bright green leaves, ${PLANT}`,
  cypress: `an Italian cypress tree, very tall narrow dark green column, ${PLANT}`,
  bamboo: `a clump of tall green bamboo stalks with leafy tops, ${PLANT}`,
  acacia: `an African savanna acacia tree, thin forked trunk, flat wide umbrella-shaped canopy, ${PLANT}`,
  cactus: `a saguaro cactus, tall ribbed green column with two upturned arms, ${PLANT}`,
  scrub: `a low dry Mediterranean scrub bush, olive and sage green, small leaves, ${PLANT}`,
  grass: `a clump of tall wild meadow grass tufts with a few seed heads, ${PLANT}`,
  oak: `a broad old oak tree, thick trunk, wide spreading rounded canopy of rich green leaf clumps, ${PLANT}`,
  maple_jp: `a Japanese maple tree, graceful branches, layered canopy of bright red leaves, ${PLANT}`,
  olive: `an olive tree, gnarled twisted grey trunk, silvery grey-green rounded canopy, ${PLANT}`,
  tropical: `a tropical rain tree, short trunk splitting into wide spreading limbs, broad umbrella canopy of lush green leaves, ${PLANT}`,
  cherry_bloom: `a Japanese cherry tree in full bloom, dark spreading trunk and branches, dense clouds of soft pink blossom, ${PLANT}`,
  cherry_leaf: `a Japanese cherry tree in summer, dark spreading trunk and branches, rounded canopy of fresh green leaves, ${PLANT}`,
};
export const ITEMS = VEG ? VEG_ITEMS : HQ ? HQ_ITEMS : {
  sedan: 'a generic modern four-door hatchback car, compact family car, smooth body panels, silver paint, black tyres, game asset, centered, no driver',
  sports: 'a generic sleek two-seat sports car, low wide body, red paint, black wheels, game asset, centered, no driver',
  taxi: 'a generic yellow city taxi sedan with a roof sign, game asset, centered, no driver',
  van: 'a generic white delivery van, boxy, game asset, centered, no driver',
  motorbike: 'a generic modern sport motorcycle, dark grey fairing, game asset, centered, side stand up, no rider',
  bicycle: 'a generic road bicycle, thin tyres, drop handlebars, matte black frame, game asset, centered, no rider',
  plane: 'a generic small single-engine propeller airplane, high wing, white with blue stripe, game asset, centered',
  glider: 'a hang glider, triangular fabric delta wing with aluminium frame and control bar, orange and white sail, game asset, centered, no pilot',
  skis: 'a pair of alpine skis side by side with bindings, blue and white, game asset, centered',
  snowboard: 'a single snowboard with two bindings, black and green graphic, game asset, centered',
};

function apiKey() {
  if (process.env.TRIPO_API_KEY) return process.env.TRIPO_API_KEY.trim();
  try {
    const m = /^TRIPO_API_KEY=(.+)$/m.exec(fs.readFileSync('.env.local', 'utf8'));
    if (m) return m[1].trim();
  } catch {}
  throw new Error('TRIPO_API_KEY not set (environment or .env.local)');
}
const KEY = apiKey();
const H = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, url, body) {
  const r = await fetch(API + url, { method, headers: H, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.code !== 0) throw new Error(`${method} ${url}: HTTP ${r.status} ${j.code ?? ''} ${j.message || j.error_message || ''}`);
  return j.data;
}
async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

// a vehicle with a blueprint (blender/render_blueprints.py → <assets>/blueprints/<name>/{front,left,back,right}.png) is
// built from its four views (multiview image-to-3D): the kit's own proportions, arches and lights, in full detail
const BLUEPRINTS = path.resolve(OUT, '..', 'blueprints');
async function upload(file) {
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(file)], { type: 'image/png' }), path.basename(file));
  const r = await fetch(API + '/files', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.code !== 0) throw new Error(`upload ${path.basename(file)}: HTTP ${r.status} ${j.message || ''}`);
  return j.data.file_token;
}

async function generate(name) {
  const dir = path.join(OUT, name);
  if (fs.existsSync(path.join(dir, 'original.glb'))) { console.log(`${name}: already generated`); return; }
  fs.mkdirSync(dir, { recursive: true });
  // prefer the detailed concept views (scripts/concept-sheets.py) over the bare blueprint
  const cp = path.join(OUT, '..', 'concepts', name), bp = fs.existsSync(path.join(cp, 'right.png')) ? cp : path.join(BLUEPRINTS, name);
  const multi = HQ && fs.existsSync(path.join(bp, 'front.png'));
  const common = { model: MODEL, texture: true, pbr: true, texture_quality: HQ || VEG ? 'detailed' : 'standard', smart_low_poly: true, face_limit: VEG ? 4000 : HQ ? 16000 : 9000, auto_size: true };
  const { task_id } = multi
    ? await call('POST', '/generation/multiview-to-model', {
      ...common, geometry_quality: 'detailed',
      inputs: await Promise.all(['front', 'left', 'back', 'right'].map(async (v) => ({ [v]: await upload(path.join(bp, `${v}.png`)) }))),
    })
    : await call('POST', '/generation/text-to-model', { ...common, prompt: ITEMS[name], negative_prompt: VEG ? VEG_NEG : NEG });
  console.log(`${name}: task ${task_id}`);
  const t0 = Date.now();
  for (;;) {
    await sleep(3000);
    const d = await call('GET', `/tasks/${task_id}`);
    if (d.status === 'success') {
      await download(d.output.model_url, path.join(dir, 'original.glb'));
      if (d.output.rendered_image_url) await download(d.output.rendered_image_url, path.join(dir, 'preview.png')).catch(() => {});
      fs.writeFileSync(path.join(dir, 'task.json'), JSON.stringify({ name, task_id, prompt: multi ? `blueprint views: ${bp}` : ITEMS[name], model: MODEL, credits: d.credits_consumed, generated: new Date().toISOString(), source: 'Tripo3D API (paid account; outputs owned by the account holder)' }, null, 2));
      console.log(`${name}: done (${d.credits_consumed ?? '?'} credits, ${Math.round((Date.now() - t0) / 1000)} s)`);
      return;
    }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(d.status)) throw new Error(`${name}: ${d.status} ${d.error_code ?? ''} ${d.error_message ?? ''}`);
    if (Date.now() - t0 > 15 * 60e3) throw new Error(`${name}: timed out (task ${task_id})`);
  }
}

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const names = args.length ? args : Object.keys(ITEMS);
const bad = names.filter((n) => !ITEMS[n]);
if (bad.length) { console.error(`unknown: ${bad.join(', ')} (known: ${Object.keys(ITEMS).join(', ')})`); process.exit(1); }
let failed = 0;
// a few at a time
for (let i = 0; i < names.length; i += 3) {
  const res = await Promise.allSettled(names.slice(i, i + 3).map(generate));
  for (const r of res) if (r.status === 'rejected') { failed++; console.error(String(r.reason?.message || r.reason)); }
}
console.log(`finished · ${names.length - failed} ok, ${failed} failed · ${OUT}`);
process.exit(failed ? 1 : 0);
