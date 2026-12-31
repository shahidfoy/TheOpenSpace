// A friend riding (render/together.js), with nobody at the other end: node scripts/ride-lab/friend.mjs <folder> <vehicle,...>   ('foot': getting off)
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'), [, , out, list = 'bicycle,moped,skateboard,speedboat,foot'] = process.argv, c = await chrome({ port: +(process.env.PORT || 9581) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 90) * 1000);
try {
  const p = await c.page(site.url, { w: 800, h: 500, before: `localStorage.setItem('openspace_quality', 'medium');` }); await p.until('!!window.__app?.shipView?.char', 60000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('spot', { id: 'friend', name: 'friend', sub: '', lat: 51.7655, lon: -1.2610, heading: 0, mode: 'walk' }, true); 1`); await wait(1000);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 70000); console.log('landed');
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } __app.earthView.hourOverride = 13; 1');
  // (they go round you in a ring of 5 m)
  await p.run(`(() => { const V = __app.earthView, T = __app.together, P = V.walk.ctrl.pos; __app.missions.crew = { role: 'host', me: 'p1', roster: [{ id: 'p1', name: 'You' }, { id: 'p2', name: 'Friend', char: 'emo' }], where() {}, call() {}, quit() {} };
    window.__kind = null; let a = 0; setInterval(() => { a += 0.06; const R = 4.5, x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R, g = V.toGlobe(x, z), k = window.__kind;
      const w = { k: 'street', n: 'here', la: g.lat, lo: g.lon, y: V.standAtXZ(x, z, P.y), yaw: a + Math.PI, g: true, a: ['idle', 0, 1, 0] }; if (k && k !== 'foot') Object.assign(w, { car: k, paint: null, p: 0, r: -0.15 }); T.hear('p2', w); }, 100); })(); 1`);
  for (const t of list.split(',')) {
    await p.run(`window.__kind = '${t}'; 1`); await p.until(t === 'foot' ? `(() => { const m = __app.together.show?.mates?.list.get('p2'); return m?.ch && !m.sat; })()` : `(() => { const T = __app.together, m = T.show?.mates?.list.get('p2'), q = T.cars.get('p2')?.car; return m?.ch && q?.type === '${t}' && q.loaded && m.sat === q; })()`, 25000); await wait(+(process.env.WAIT || 1200));
    console.log(t, await p.run(`(() => { const T = __app.together, m = T.show.mates.list.get('p2'), r = m.ch.root, q = T.cars.get('p2')?.car, h = r.position.clone(); m.ch.vrm.humanoid.getNormalizedBoneNode('hips').getWorldPosition(h); const V = __app.earthView, d = V.camera.position; return JSON.stringify({ posed: !!m.ch.onPose, inScene: (() => { let o = r; while (o.parent) o = o.parent; return !!o.isScene; })(), hips: +(h.y - m.pos.y).toFixed(2), off: +Math.hypot(h.x - m.pos.x, h.z - m.pos.z).toFixed(2), short: +(m.ch.short || 0).toFixed(3), steer: q && +q.steer.toFixed(2), v: q && +q.speed.toFixed(1), seen: r.visible }); })()`));
    // (a look at them, close to)
    await p.run(`(() => { const T = __app.together, V = __app.earthView, m = T.show.mates.list.get('p2'); V.walk.camYaw = Math.atan2(m.pos.x - V.walk.ctrl.pos.x, m.pos.z - V.walk.ctrl.pos.z) + Math.PI + 0.5; })(); 1`); await wait(250); await p.shot(`${out}/friend-${t}.jpg`).catch(() => {});
  }
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 5).join('\n').slice(0, 1200));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 900)); } finally { await c.close(); site.close(); process.exit(0); }
