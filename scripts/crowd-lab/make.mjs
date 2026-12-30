// Builds the ordinary people of cast.mjs with the character creator: node scripts/crowd-lab/make.mjs [name...]   → art-src/crowd/raw/<name>.vrm (this PC only)
// Then pack.mjs makes them small enough for a crowd. Needs the dev server. Four at a time
import fs from 'node:fs'; import { chrome } from '../creator-lab/chrome.mjs'; import { PEOPLE } from './cast.mjs';
const only = process.argv.slice(2), todo = Object.keys(PEOPLE).filter((k) => !only.length || only.includes(k)), c = await chrome({ port: 9517 });
fs.mkdirSync('art-src/crowd/raw', { recursive: true });
try {
  await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await c.page('http://localhost:5173/scripts/crowd-lab/blank.html', { w: 200, h: 200 }); await p.until('document.title==="blank"');
    for (let k; (k = todo.shift());) {
      const b = await p.run(`(async () => { const { build } = await import('/src/creator/build.js'), { clean } = await import('/src/creator/recipe.js'), { PEOPLE } = await import('/scripts/crowd-lab/cast.mjs'), q = Object.values(PEOPLE)[${Object.keys(PEOPLE).indexOf(k)}], r = clean(q), lost = [...Object.entries(q.gear || {}).filter(([k, v]) => r.gear[k] !== v).map(([k]) => k), ...['top', 'bottom', 'coat'].filter((k) => (q[k] || null) !== r[k])];
        const { bytes, tris } = await build(r, { size: 1024 }), f = new FileReader(); f.readAsDataURL(new Blob([bytes])); await new Promise((k) => { f.onload = k; }); return JSON.stringify([f.result.split(',')[1], tris, lost]); })()`);
      const [data, tris, lost] = JSON.parse(b), bin = Buffer.from(data, 'base64'); fs.writeFileSync(`art-src/crowd/raw/${k}.vrm`, bin); console.log(k, (bin.length / 1e6).toFixed(1), 'MB', tris, lost.length ? 'NOT WORN: ' + lost : '');
    }
  }));
} catch (e) { console.log('FAILED', String(e).slice(0, 900)); process.exitCode = 1; } finally { await c.close(); }
