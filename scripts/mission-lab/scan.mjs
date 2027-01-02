// The walk grid of a mission's area, without opening a browser by hand: node scripts/mission-lab/scan.mjs <name> <lat> <lon> [cells] [folder]
// (npm run dev must be running.) It stands in the real street, waits for the blocks round it, runs scripts/mission-grid-console.js
// there and hands the rows to build-mission-grid.mjs. Written to the folder too: the rows, and a picture from above
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import sharp from 'sharp'; import { chrome } from '../creator-lab/chrome.mjs';
const [, , name, lat, lon, N = '110', out = '.'] = process.argv, url = process.env.URL || 'http://localhost:5173/', wait = (ms) => new Promise((k) => setTimeout(k, ms)), c = await chrome({ port: +(process.env.PORT || 9541) });
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, 400000);
try {
  const p = await c.page(`${url}?notitle&drop=at&at=${lat},${lon}`, { w: 900, h: 600, before: "localStorage.setItem('openspace_quality','medium');" });
  await p.until('!!window.__app?.shipView', 90000); await wait(2500);
  if (!(await p.run('__app.mode === "earth"'))) await p.run(`__app.shipView.earthDrop('spot', { name: 'Scan', sub: 'on foot', lat: ${lat}, lon: ${lon}, mode: 'walk', heading: 0 }); 1`);
  await p.until('__app.mode === "earth" && __app.earthView.walk.active && __app.earthView.walk.ctrl && !__app.earthView.walk.loading', 240000);
  await wait(+(process.env.WAIT || 30) * 1000);
  // (the middle of the grid is the zone's own middle: the metres of the mission's map are counted from there)
  const o = await p.run(`(() => { const V = __app.earthView, o = V.toScene(${lat}, ${lon}); return { x: o.x, z: o.z }; })()`); console.log('middle', o);
  const code = fs.readFileSync(new URL('../mission-grid-console.js', import.meta.url), 'utf8').replace(/^\/\/.*$/gm, '').replace('at=(k)=>(k-N/2+.5)*C,rows=[]', `at=(k)=>(k-N/2+.5)*C,rows=[],OX=${o.x},OZ=${o.z}`).replace('const x=at(i),z=at(j),', 'const x=at(i)+OX,z=at(j)+OZ,');
  await p.run(`window.__gridN = ${N}; window.copy = (t) => { window.__rows = t; }; 1`); console.log(await p.run(code));
  const rows = await p.run('window.__rows'); fs.writeFileSync(`${out}/${name}.txt`, rows);
  const L = rows.split('\n'), n = L.length, px = Buffer.alloc(n * n * 3); L.forEach((r, j) => { for (let i = 0; i < n; i++) { const v = r[i] === '.' ? 235 : 40; px.fill(v, (j * n + i) * 3, (j * n + i) * 3 + 3); } });
  const S = 8, lines = []; for (let m = -Math.floor(n * 1.5 / 50) * 50; m <= n * 1.5; m += 50) { const q = (m / 3 + n / 2) * S; lines.push(`<path d="M${q} 0V${n * S}M0 ${q}H${n * S}" stroke="${m ? '#e05a2a' : '#1a7cff'}" stroke-width="${m ? 1 : 3}" opacity=".7"/><text x="${q + 3}" y="14" font-size="14" fill="#d02a10">${m}</text><text x="3" y="${q - 3}" font-size="14" fill="#d02a10">${m}</text>`); }
  await sharp(px, { raw: { width: n, height: n, channels: 3 } }).resize(n * S, n * S, { kernel: 'nearest' }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n * S}" height="${n * S}">${lines.join('')}</svg>`) }]).png().toFile(`${out}/${name}.png`);
  await p.shot(`${out}/${name}-street.jpg`);
  console.log(execFileSync(process.execPath, ['scripts/build-mission-grid.mjs', `${out}/${name}.txt`, name]).toString());
  if (p.log.length) console.log([...new Set(p.log)].slice(0, 5).join('\n').slice(0, 800));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1500)); } finally { await c.close(); process.exit(0); }
