// Pictures of riders: node scripts/ride-lab/shoot.mjs <jobs.json> <folder>   ([[{ who, on, ... }, ...]]: a file for each list, a row for each job). Needs the dev server
import fs from 'node:fs'; import sharp from 'sharp'; import { chrome } from '../creator-lab/chrome.mjs';
const [, , file, out] = process.argv, jobs = JSON.parse(fs.readFileSync(file, 'utf8')), c = await chrome({ port: 9517 });
try {
  const p = await c.page(process.env.LAB || 'http://localhost:5174/scripts/ride-lab/index.html', { w: 1600, h: 900 });
  await p.until('document.title==="ready"', 90000);
  for (const [name, list] of Object.entries(jobs)) {
    const rows = []; for (const j of list) rows.push(Buffer.from((await p.run(j.probe ? `LAB.probe(${JSON.stringify(j.probe)}, ${JSON.stringify(j.at)})` : j.plan ? `LAB.plan(${JSON.stringify(j.plan)}, ${JSON.stringify(j.from)}, ${JSON.stringify(j.opt || {})})` : `LAB.shot(${JSON.stringify(j)})`)).split(',')[1], 'base64'));
    const m = await sharp(rows[0]).metadata(); let y = 0; const put = []; for (const b of rows) { const q = await sharp(b).metadata(); put.push({ input: b, left: 0, top: y }); y += q.height; }
    await sharp({ create: { width: m.width, height: y, channels: 3, background: '#ccc' } }).composite(put).jpeg({ quality: 90 }).toFile(`${out}/${name}.jpg`); console.log(name);
  }
  const said = await p.run('[...new Set(window.said || [])].join(String.fromCharCode(10))'); if (said) console.log(said);
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 6).join('\n').slice(0, 1800));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1800)); process.exitCode = 1; } finally { await c.close(); }
