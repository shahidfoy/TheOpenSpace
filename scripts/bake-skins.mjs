// Finds the skins of Eden's cats and fox beforehand (src/render/eden/skins.js says why):   node scripts/bake-skins.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'; import { registerHooks } from 'node:module'; import { spawnSync } from 'node:child_process';
const kind = process.argv[2]; if (!kind) { for (const k of ['high', 'small']) spawnSync(process.execPath, [process.argv[1], k], { stdio: 'inherit' }); process.exit(); }
registerHooks({ load: (u, c, next) => u.endsWith('/audio/audio.js') ? { format: 'module', shortCircuit: true, source: 'export const audio = {};' } : next(u, c) });
const { setLean } = await import('../src/render/lean.js'), { listen, shapes } = await import('../src/render/eden/fauna.js'), { keyOf, pack } = await import('../src/render/eden/skins.js');
setLean(kind === 'small' ? 'mobile' : 'high'); const L = []; listen((name, h, n, { P, N, I }) => { L.push({ k: keyOf(name, h, n), P: P.slice(), N: N.slice(), I: I.slice() }); }); shapes();
const file = new URL(`../public/eden/skins-${kind}.bin`, import.meta.url), raw = pack(L), z = zlib.deflateRawSync(raw, { level: 9 }); fs.mkdirSync(new URL('.', file), { recursive: true }); fs.writeFileSync(file, z); console.log(kind, L.map((q) => `${q.k.split('|')[0]} ${q.P.length / 3}`).join(', '), `${Math.round(raw.length / 1024)} kB, packed ${Math.round(z.length / 1024)} kB`);
