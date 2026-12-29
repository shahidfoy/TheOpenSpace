// Takes the creator's tiles by itself: node scripts/creator-lab/shoot.mjs "<which, as a pattern>" [port] [part/of]   (receive.mjs must be running; then tiles.mjs makes them small)
import { chrome } from './chrome.mjs';
const [, , match = '.', port = 9451, part = '1/1'] = process.argv, [a, n] = part.split('/').map(Number), c = await chrome({ port: +port });
try { const p = await c.page('http://localhost:5173/scripts/creator-lab/tiles.html', { w: 500, h: 500 }); await p.until('document.title.startsWith("ready")', 60000);
  await p.run(`{ const m = new RegExp(${JSON.stringify(match)}); LIST.splice(0, LIST.length, ...LIST.filter(([k]) => m.test(k)).filter((_, i) => i % ${n} === ${a - 1})); go(/./); 0 }`); await p.until('window.DONE === true', 560000); console.log(part, await p.run('JSON.stringify([LIST.length, ERR.map((e) => e.slice(0, 200))])'), p.log.slice(0, 3));
} catch (e) { console.log('FAILED', String(e).slice(0, 400)); } finally { await c.close(); }
