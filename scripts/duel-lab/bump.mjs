// How smooth a run is: the height and turn of hips, chest, head and weapon, frame by frame. CLS=sniper SPEED=7.4 node scripts/duel-lab/bump.mjs [who]   (npm run dev must be running)
import { chrome } from '../creator-lab/chrome.mjs'; const E = process.env, c = await chrome({ port: +(E.PORT || 9674) });
try {
  const p = await c.page(`http://localhost:5173/scripts/duel-lab/?who=${process.argv[2] || 'emo'}&w=64&h=64&bump=${E.SPEED || 4.6}&cls=${E.CLS || 'sniper'}`, { w: 300, h: 300 }); await p.until('window.done', 60000);
  for (const [k, v] of Object.entries(JSON.parse(await p.run('JSON.stringify(window.result)')))) console.log(k.padEnd(14), v);
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 600)); } finally { await c.close(); process.exit(0); }
