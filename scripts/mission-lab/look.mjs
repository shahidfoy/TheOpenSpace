// Looks at places of a mission's street: node scripts/mission-lab/look.mjs <folder> <lat> <lon> "x,z,yaw;x,z,yaw;…" (npm run dev must be running)
// A picture from each place (metres from the middle, yaw in radians), and how high the ground is there
import { chrome } from '../creator-lab/chrome.mjs';
const [, , out, lat, lon, spots, name = 'look'] = process.argv, url = process.env.URL || 'http://localhost:5173/', wait = (ms) => new Promise((k) => setTimeout(k, ms)), c = await chrome({ port: +(process.env.PORT || 9571) });
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, 200000);
try {
  const p = await c.page(`${url}?notitle`, { w: 1100, h: 620, before: "localStorage.setItem('openspace_quality','medium');" });
  await p.until('!!window.__app?.shipView?.char', 90000); await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('spot', { name: 'Look', sub: 'on foot', lat: ${lat}, lon: ${lon}, mode: 'walk', heading: 0 }); 1`);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && __app.earthView.walk.ctrl && !__app.earthView.walk.loading', 150000); await wait(+(process.env.WAIT || 12) * 1000);
  await p.run('document.querySelectorAll("button").forEach((b) => /^skip$/i.test(b.textContent.trim()) && b.click()); 1');
  let i = 0; for (const s of spots.split(';')) { const [x, z, yaw] = s.split(',').map(Number);
    const y = await p.run(`(() => { const V = __app.earthView, P = V.walk.ctrl, y = V.standAtXZ(${x}, ${z}); P.spawn(P.pos.clone().set(${x}, y + 0.2, ${z}), ${yaw}); V.camYaw = V.walk.camYaw = ${yaw} + Math.PI; V.walk.camPitch = 0.05; V.walk.snap = true; return +y.toFixed(2); })()`); await wait(3500); await p.shot(`${out}/${name}-${i}.jpg`, 80); console.log(i++, x, z, 'ground', y); }
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1200)); } finally { await c.close(); process.exit(0); }
