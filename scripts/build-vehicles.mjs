// Shrink the Tripo3D originals (scripts/tripo-generate.mjs) into game-ready files:
//   ../game-assets/vehicles/<name>/original.glb  →  public/vehicles/<name>.glb
// Draco geometry + 1024 px WebP textures (about 4.5 MB → 0.2–0.4 MB each), with glTF-Transform's CLI.
//
//   node scripts/build-vehicles.mjs [name ...]      (no names = every original found)
//   node scripts/build-vehicles.mjs --hq [name ...] the detailed street set: <assets>/hq → public/hq (2048 px for
//                                                   vehicles, 1024 px for street furniture and trees)
//   node scripts/build-vehicles.mjs --veg [name ...] the vegetation: <assets>/veg → public/veg (512 px: plants are
//                                                   drawn by the thousand, a few metres tall on screen at most)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HQ = process.argv.includes('--hq'), VEG = process.argv.includes('--veg');
const SRC = path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets'), VEG ? 'veg' : HQ ? 'hq' : 'vehicles');
const OUT = path.resolve('public', VEG ? 'veg' : HQ ? 'hq' : 'vehicles');
const PROPS = new Set(['lamp', 'pole', 'vending', 'bicycle', 'scooter', 'shrub', 'planter', 'acunit', 'bench', 'busstop', 'hydrant', 'cone', 'barrier', 'bins']);
fs.mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const names = args.length ? args : fs.readdirSync(SRC).filter((n) => fs.existsSync(path.join(SRC, n, 'original.glb')));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
for (const n of names) {
  const src = path.join(SRC, n, 'original.glb'), dst = path.join(OUT, `${n}.glb`);
  if (!fs.existsSync(src)) { console.warn(`${n}: no original`); continue; }
  // street furniture and trees are drawn by the hundred: thinned to a few thousand triangles each
  const prop = HQ && (PROPS.has(n) || n.startsWith('tree'));
  const thin = VEG ? ['--simplify', 'true', '--simplify-ratio', '0.7', '--simplify-error', '0.003']
    : prop ? ['--simplify', 'true', '--simplify-ratio', n.startsWith('tree') ? '0.18' : '0.25', '--simplify-error', '0.004'] : ['--simplify', 'false'];
  execFileSync(npx, ['-y', '@gltf-transform/cli@4', 'optimize', src, dst, '--compress', 'draco', '--texture-compress', 'webp', '--texture-size', VEG ? '512' : HQ && !prop ? '2048' : '1024', ...thin], { stdio: 'inherit', shell: process.platform === 'win32' });
  console.log(`${n}: ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
}
