// Pictures of the street's people: node scripts/crowd-lab/shoot.mjs <file.json> [port]   ([{ name, list, opt }] → art-src/crowd/<name>.jpg). Needs the dev server
import fs from 'node:fs'; import { chrome } from '../creator-lab/chrome.mjs';
const [, , file, port = 9512] = process.argv, jobs = JSON.parse(fs.readFileSync(file, 'utf8')), c = await chrome({ port: +port });
try {
  const p = await c.page(process.env.LAB || 'http://localhost:5173/scripts/crowd-lab/index.html', { w: 1600, h: 900 });
  await p.until('document.title==="ready"', 90000);
  for (const j of jobs) {
    const list = Array.isArray(j.list) ? j.list : JSON.parse(await p.run(`JSON.stringify(LAB.keys().filter((k)=>/${j.list}/.test(k)).map((key)=>({key})))`));
    const o = await p.run(`LAB.shot(${JSON.stringify(list)}, ${JSON.stringify(j.opt || {})})`);
    fs.writeFileSync(`art-src/crowd/${j.name}.jpg`, Buffer.from(o.url.split(',')[1], 'base64')); console.log(j.name, j.say ? o.out.map((x) => x.join(' | ')).join('\n') : '');
  }
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 6).join('\n').slice(0, 1500));
} catch (e) { console.log('FAILED', String(e).slice(0, 1500)); process.exitCode = 1; } finally { await c.close(); }
