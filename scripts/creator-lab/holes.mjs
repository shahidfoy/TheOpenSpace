// Does skin show through shorts and trousers when they run? node scripts/creator-lab/holes.mjs [port] [part/of] [which, as a pattern]   (what is painted how: holes.js)
import { chrome } from './chrome.mjs';
const [, , port = 9473, part = '1/1', match = '.'] = process.argv, [a, n] = part.split('/').map(Number), c = await chrome({ port: +port }); let bad = 0;
try { const p = await c.page('http://localhost:5173/scripts/creator-lab/tiles.html', { w: 400, h: 400 }); await p.until('document.title.startsWith("ready")', 60000);
  const l = JSON.parse(await p.run(`(async () => { window.HOLES = (await import('/scripts/creator-lab/holes.js')).holes; const { BOTTOMS } = await import('/src/creator/catalog.js'), out = []; for (const b in BOTTOMS) if (/legs|wide|shorts/.test(BOTTOMS[b].shape)) for (const s of [1, 3, 5]) for (const male of [false, true]) if (BOTTOMS[b].who.includes(male ? 'M' : 'F') && !(male && s !== 3)) out.push({ male, top: BOTTOMS[b].swim ? 'Sporty swim top' : 'Vest', bottom: b, hips: s, butt: s }); return JSON.stringify(out); })()`)).filter((q) => new RegExp(match).test(q.bottom)).filter((_, i) => i % n === a - 1);
  for (const q of l) { const [w, where] = JSON.parse(await p.run(`HOLES(${JSON.stringify(q)}).then(JSON.stringify)`)); if (w > 3) bad++; console.log(w > 3 ? 'BAD' : 'ok ', q.bottom, q.male ? 'male' : 'size ' + q.hips, w, w ? where : ''); }
  console.log(part, l.length, 'looked at,', bad, 'with holes', p.log.slice(0, 1));
} catch (e) { bad++; console.log('FAILED', String(e).slice(0, 500)); } finally { await c.close(); } process.exitCode = bad ? 1 : 0;
