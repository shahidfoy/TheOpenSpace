// The ready-made characters' pictures: node scripts/creator-lab/looks.mjs see [id,id]  (large, to look at, in art-src/looks)
//                                      node scripts/creator-lab/looks.mjs ship          (the small ones the game shows). Needs ffmpeg
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { chrome } from './chrome.mjs';
const [, , how = 'see', only = '', port = 9421] = process.argv, D = 'art-src/looks/', T = 'public/characters/creator/tiles/', c = await chrome({ port: +port }); fs.mkdirSync(D, { recursive: true });
try {
  const p = await c.page('http://localhost:5173/scripts/creator-lab/looks.html', { w: 500, h: 900 }); await p.until('document.title==="ready"', 60000); console.log('lost:', await p.run('lost()')); const all = await p.run('IDS'), ids = all.filter((x) => !only || only.split(',').includes(x));
  for (const id of ids) { fs.writeFileSync(`${D}${id}.png`, Buffer.from(await p.run(`take(${all.indexOf(id)})`), 'base64')); if (how === 'ship') execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${D}${id}.png`, '-vf', 'scale=168:336:flags=lanczos', '-c:v', 'libwebp', '-quality', '82', `${T}look-${id}.webp`]); }
  if (ids.length > 1) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...ids.flatMap((i) => ['-i', `${D}${i}.png`]), '-filter_complex', `${ids.map((_, i) => `[${i}]scale=320:-1[a${i}];`).join('')}${ids.map((_, i) => `[a${i}]`).join('')}xstack=inputs=${ids.length}:layout=${ids.map((_, i) => `${(i % 6) * 320}_${Math.floor(i / 6) * 640}`).join('|')}:fill=0xd6dbe5`, '-frames:v', '1', '-q:v', '3', D + 'sheet.jpg']);
  console.log(ids.length, 'taken', p.log.slice(0, 3));
} catch (e) { console.log('FAILED', String(e).slice(0, 500)); } finally { await c.close(); }
