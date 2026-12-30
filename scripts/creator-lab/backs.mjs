// Every hairstyle from behind, standing and running, on sheets, and how much bare skull shows: node scripts/creator-lab/backs.mjs <name> [ids|all] [recipe as json] [port] [pages at once]   → art-src/backs-<name>-<n>.jpg
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { chrome } from './chrome.mjs';
const [, , name = 'now', only = 'all', extra = '{}', port = 9481, many = 4] = process.argv, c = await chrome({ port: +port }), D = 'art-src/backs/', PER = 6; fs.mkdirSync(D, { recursive: true }); let bad = 0;
try {
  const open = async () => { const p = await c.page('http://localhost:5173/scripts/creator-lab/backs.html', { w: 400, h: 400 }); await p.until('document.title==="ready"', 90000); return p; }, first = await open(), ids = (await first.run('IDS')).filter((x) => only === 'all' || only.split(',').includes(x)), files = [], todo = [...ids.entries()], log = [];
  // (several pages side by side, each taking the next style that is left)
  await Promise.all(Array.from({ length: Math.min(+many, ids.length) }, async (_, k) => { const p = k ? await open() : first; for (let t; (t = todo.shift());) { const [i, id] = t, [img, [worst, sum, where]] = await p.run(`strip(${JSON.stringify(id)}, ${extra})`), f = `${D}${name}-${id}.jpg`; fs.writeFileSync(f, Buffer.from(img, 'base64')); files[i] = f; if (worst > 40) bad++; console.log(worst > 40 ? 'BARE' : 'ok  ', id, worst, sum, worst ? where : ''); } log.push(...p.log.slice(0, 2)); }));
  for (let i = 0; i < files.length; i += PER) { const l = files.slice(i, i + PER); execFileSync('ffmpeg', ['-y', '-v', 'error', ...l.flatMap((f) => ['-i', f]), ...(l.length > 1 ? ['-filter_complex', `vstack=inputs=${l.length}`] : []), '-q:v', '3', `art-src/backs-${name}-${i / PER + 1}.jpg`]); }
  console.log(ids.length, 'looked at,', bad, 'with bare skull', log);
} catch (e) { bad++; console.log('FAILED', String(e).slice(0, 700)); } finally { await c.close(); } process.exitCode = bad ? 1 : 0;
