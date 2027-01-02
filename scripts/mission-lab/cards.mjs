// The board's pictures of things: every Ryft and everything in the locker, each on nothing (public/missions/<id>.webp).
//   node scripts/mission-lab/cards.mjs <folder> [id …]      (npm run dev must be running)
import sharp from 'sharp'; import { chrome } from '../creator-lab/chrome.mjs'; import { UNLOCKS } from '../../src/data/loot.js'; import { RYFTS } from '../../src/data/ryfts.js';
const [, , out, ...only] = process.argv, c = await chrome({ port: +(process.env.PORT || 9583) }); setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, 110000); let sum = 0;
try {
  const p = await c.page(`${process.env.URL || 'http://localhost:5173/'}scripts/mission-lab/?show=cards`, { w: 900, h: 900 }); await p.until('window.__ready', 40000);
  for (const [kind, id] of [...Object.keys(RYFTS).map((k) => ['foe', k]), ...UNLOCKS.map((u) => ['it', u.id])]) { if (only.length && !only.includes(id)) continue;
    try { const u = await p.run(`window.__card('${kind}', '${id}')`), f = `${out}/${id}.webp`, r = await sharp(Buffer.from(u.split(',')[1], 'base64')).webp({ quality: 82, alphaQuality: 80 }).toFile(f); sum += r.size; } catch (e) { console.log(id, String(e).slice(0, 400)); } }
  console.log('bytes', sum); if (p.log.length) console.log([...new Set(p.log)].slice(0, 5).join('\n').slice(0, 900));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 900)); } finally { await c.close(); process.exit(0); }
