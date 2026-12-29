// Both packs worn across, on every hoodie, from four sides: art-src/looks/straps-*.jpg. node scripts/creator-lab/straps.mjs F|M [port]
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { chrome } from './chrome.mjs';
const [, , who = 'F', port = 9423] = process.argv, D = 'art-src/looks/', male = who === 'M', c = await chrome({ port: +port }), l = [];
try { const p = await c.page('http://localhost:5173/scripts/creator-lab/looks.html', { w: 500, h: 600 }); await p.until('document.title==="ready"', 60000);
  for (let k = 0, n = await p.run(`strapped(${male})`); k < n; k++) { const o = await p.run(`strap(${k})`); o.forEach((b) => { const f = `${D}st-${male ? 'M' : 'F'}-${l.length}.jpg`; fs.writeFileSync(f, Buffer.from(b, 'base64')); l.push(f); }); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...l.flatMap((f) => ['-i', f]), '-filter_complex', l.map((_, i) => `[${i}]scale=240:-1[a${i}];`).join('') + l.map((_, i) => `[a${i}]`).join('') + `xstack=inputs=${l.length}:layout=${l.map((_, i) => `${i % 8 * 240}_${Math.floor(i / 8) * 297}`).join('|')}`, '-frames:v', '1', '-q:v', '3', `${D}straps-${male ? 'M' : 'F'}.jpg`]); console.log(l.length, p.log.slice(0, 3));
} catch (e) { console.log('FAILED', String(e).slice(0, 500)); } finally { await c.close(); for (const f of l) fs.rmSync(f, { force: true }); }
