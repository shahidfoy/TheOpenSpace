// Generate low-poly vehicle and gear models with the Tripo3D API (text → 3D).
//
//   node scripts/tripo-generate.mjs [name ...]      (no names = everything not generated yet)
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
const OUT = path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets'), 'vehicles');

// Generic designs only: no real makes, logos or liveries.
const NEG = 'logo, text, brand, emblem, license plate, people, driver, rider, ground, base, pedestal';
export const ITEMS = {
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

async function generate(name) {
  const dir = path.join(OUT, name);
  if (fs.existsSync(path.join(dir, 'original.glb'))) { console.log(`${name}: already generated`); return; }
  fs.mkdirSync(dir, { recursive: true });
  const { task_id } = await call('POST', '/generation/text-to-model', {
    prompt: ITEMS[name], negative_prompt: NEG, model: MODEL,
    texture: true, pbr: true, texture_quality: 'standard', smart_low_poly: true, face_limit: 9000, auto_size: true,
  });
  console.log(`${name}: task ${task_id}`);
  const t0 = Date.now();
  for (;;) {
    await sleep(3000);
    const d = await call('GET', `/tasks/${task_id}`);
    if (d.status === 'success') {
      await download(d.output.model_url, path.join(dir, 'original.glb'));
      if (d.output.rendered_image_url) await download(d.output.rendered_image_url, path.join(dir, 'preview.png')).catch(() => {});
      fs.writeFileSync(path.join(dir, 'task.json'), JSON.stringify({ name, task_id, prompt: ITEMS[name], model: MODEL, credits: d.credits_consumed, generated: new Date().toISOString(), source: 'Tripo3D API (paid account; outputs owned by the account holder)' }, null, 2));
      console.log(`${name}: done (${d.credits_consumed ?? '?'} credits, ${Math.round((Date.now() - t0) / 1000)} s)`);
      return;
    }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(d.status)) throw new Error(`${name}: ${d.status} ${d.error_code ?? ''} ${d.error_message ?? ''}`);
    if (Date.now() - t0 > 15 * 60e3) throw new Error(`${name}: timed out (task ${task_id})`);
  }
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ITEMS);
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
