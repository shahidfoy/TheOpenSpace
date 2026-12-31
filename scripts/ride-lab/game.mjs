// Riders in the game itself: node scripts/ride-lab/game.mjs <folder> <vehicle,vehicle,...>   (on the proving ground, W held, a picture each; hangar:<vehicle> for the bay).
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'); // (a build: `npm run build` first)
const [, , out, list = 'bicycle,jetski'] = process.argv, c = await chrome({ port: +(process.env.PORT || 9518) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
// (its own end, with the browser closed: stopped from outside, it left one running that slowed every run after it)
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 100) * 1000);
try {
  const p = await c.page(site.url, { w: 1280, h: 800 }); await p.until('!!window.__app?.shipView?.char', 90000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`{ const E = __app.state.earth; for (const t of ${JSON.stringify(list.split(',').map((t) => t.replace('hangar:', '')))}) if (!E.cars.includes(t)) E.cars.push(t); } 1`);
  p.snap = async (f) => { for (let i = 0; i < 4; i++) try { return await p.shot(f); } catch { await wait(700); } console.log('no picture', f); };
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1');
  const key = (type, k) => p.cdp('Input.dispatchKeyEvent', { type, code: 'Key' + k.toUpperCase(), key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  for (const t of list.split(',')) {
    if (t.startsWith('hangar:')) { const v = t.slice(7); await p.run('__app.shipView.go(__app.shipView.deck); __app.shipView.ctrl.spawn(new (__app.shipView.ctrl.pos.constructor)(0, 0, 30), 0); 1'); await p.until(`!!__app.shipView.garage?.bays.find((b) => b.type === '${v}')?.car?.loaded`, 60000); await wait(1500); await p.run(`__app.shipView.getOn('${v}')`); await wait(1800); await p.snap(`${out}/game-hangar-${v}.jpg`); await p.run('__app.shipView.getOff(); 1'); console.log(t); continue; }
    await p.run(`__app.shipView.testDrive('${t}'); 1`); await p.until(`__app.shipView.onTrack && __app.shipView.track.car?.type === '${t}' && __app.shipView.track.car.loaded && !!__app.shipView.track.off`, 60000); await wait(1500);
    await key('keyDown', 'w'); await wait(3500); await p.snap(`${out}/game-${t}.jpg`); await key('keyDown', 'd'); await wait(900); await p.snap(`${out}/game-${t}-turn.jpg`); await key('keyUp', 'd'); await key('keyUp', 'w');
    console.log(t, await p.run('JSON.stringify({ v: +__app.shipView.track.car.speed.toFixed(1), short: +(__app.shipView.char.short || 0).toFixed(3), rate: +(__app.shipView.track.car.rig?.rate || 0).toFixed(2) })'));
  }
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 8).join('\n').slice(0, 2000));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1500)); process.exitCode = 1; } finally { await c.close(); site.close(); }
