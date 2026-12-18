// Shrink the Tripo3D originals (scripts/tripo-generate.mjs) into game-ready files:
//   ../game-assets/vehicles/<name>/original.glb  →  public/vehicles/<name>.glb
// Draco geometry + 1024 px WebP textures (about 4.5 MB → 0.2–0.4 MB each), with glTF-Transform's CLI.
//
//   node scripts/build-vehicles.mjs [name ...]      (no names = every original found)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SRC = path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets'), 'vehicles');
const OUT = path.resolve('public', 'vehicles');
fs.mkdirSync(OUT, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(SRC).filter((n) => fs.existsSync(path.join(SRC, n, 'original.glb')));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
for (const n of names) {
  const src = path.join(SRC, n, 'original.glb'), dst = path.join(OUT, `${n}.glb`);
  if (!fs.existsSync(src)) { console.warn(`${n}: no original`); continue; }
  execFileSync(npx, ['-y', '@gltf-transform/cli@4', 'optimize', src, dst, '--compress', 'draco', '--texture-compress', 'webp', '--texture-size', '1024'], { stdio: 'inherit', shell: process.platform === 'win32' });
  console.log(`${n}: ${(fs.statSync(dst).size / 1024).toFixed(0)} KB`);
}
