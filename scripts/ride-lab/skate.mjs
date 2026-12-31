// Ollies and grinds in the city: node scripts/ride-lab/skate.mjs <folder> [drop]   lands, puts the skateboard in the street beside a guard rail, rolls at it, pops, and says what came of it, with pictures
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'), [, , out, drop = 'tokyo-walk'] = process.argv, c = await chrome({ port: +(process.env.PORT || 9561) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 100) * 1000);
try {
  const p = await c.page(site.url, { w: 960, h: 600, before: `localStorage.setItem('openspace_quality', '${process.env.SET || 'medium'}');` }); await p.until('!!window.__app?.shipView?.char', 60000);
  const snap = async (n) => { for (let i = 0; i < 4; i++) try { return await p.shot(`${out}/skate-${n}.jpg`); } catch { await wait(300); } };
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('act', '${drop}', true); 1`); await wait(1000);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 80000);
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1'); await wait(500);
  await p.run('__app.earthView.swapVehicle("skateboard"); 1'); await p.until('__app.earthView.drive.car?.type === "skateboard" && __app.earthView.drive.car.loaded', 8000); await wait(700);
  console.log('rails', await p.run(`(() => { const V = __app.earthView, D = V.drive, m = V.osm, L = []; const add = (R, g, k) => { for (let i = 0; i < (R?.length || 0); i += 6) { const a = D.car.pos.clone().fromArray(R, i).applyMatrix4(g), b = a.clone().fromArray(R, i + 3).applyMatrix4(g); L.push({ a, b, k, l: a.distanceTo(b) }); } };
    for (const t of m.tiles.values()) for (const q of t.kit?.cells || []) if (q.mesh?.parent) add(q.mesh.userData.rails, q.mesh.matrixWorld, 'map'); for (const z of m.plateau.zones) if (z.group) for (const q of z.chunks) add(q.rails, z.group.matrixWorld, 'survey');
    const n = {}; for (const s of L) n[s.k] = (n[s.k] || 0) + 1; const P = D.car.pos, kind = '${process.env.RAILS || ''}';
    const near = L.filter((s) => s.l > 5 && (!kind || s.k === kind)).sort((s, t) => s.a.distanceTo(P) - t.a.distanceTo(P)), over = near.slice(0, 60).map((s) => { const mx = (s.a.x + s.b.x) / 2, mz = (s.a.z + s.b.z) / 2; return +((s.a.y + s.b.y) / 2 - V.standAtXZ(mx, mz, s.a.y)).toFixed(2); }).sort((a, b) => a - b);
    // in the road beside it, 9 m back, turned a little toward it
    const s = near[0]; if (!s) return JSON.stringify(n); const ux = (s.b.x - s.a.x) / s.l, uz = (s.b.z - s.a.z) / s.l, h = (x, z) => V.standAtXZ(x, z, s.a.y), side = h(s.a.x - uz * 1.2, s.a.z + ux * 1.2) < h(s.a.x + uz * 1.2, s.a.z - ux * 1.2) ? 1 : -1, x = s.a.x - uz * 0.95 * side - ux * 6, z = s.a.z + ux * 0.95 * side - uz * 6;
    window.__rail = s; const yaw = Math.atan2(ux, -uz); D.car.place(x, z, yaw + side * -0.09, (a, b) => V.standAtXZ(a, b, s.a.y)); D.car.vel.set(Math.sin(D.car.yaw) * 7, 0, -Math.cos(D.car.yaw) * 7); D.camYaw = yaw; D.snap = true;
    return JSON.stringify({ n, over: [over[0], over[over.length >> 1], over[over.length - 1]], l: +s.l.toFixed(1), kind: s.k, side }); })()`));
  // (watched every frame from inside the game; Space when the rail's start is a jump away)
  await p.run(`window.__log = []; window.__best = { top: 0, grind: 0 }; (() => { const V = __app.earthView, D = V.drive, s = window.__rail, y0 = D.car.pos.y; let last = '', hit = false; const step = () => { const c = D.car; if (!c) return; const d = Math.hypot(c.pos.x - s.a.x, c.pos.z - s.a.z), st = c.grind ? 'grind' : c.air ? 'air' : 'street';
    if (!hit && d < 4.6) { hit = true; __app.input.touch = __app.input.touch; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })), 120); }
    window.__best.top = Math.max(window.__best.top, c.pos.y - y0); if (c.grind) { const L = (window.__best.speeds ||= []); if (c.grind.t > L.length * 0.25) L.push(+c.grind.v.toFixed(1)); } if (c.grind) window.__best.grind = Math.max(window.__best.grind, c.grind.len); if (st !== last) { last = st; window.__log.push(st + ' ' + (c.pos.y - V.standAtXZ(c.pos.x, c.pos.z, c.pos.y)).toFixed(2) + 'm ' + c.speed.toFixed(1) + 'm/s'); } requestAnimationFrame(step); }; step(); })(); 1`);
  await p.until('__app.earthView.drive.car?.air', 6000).catch(() => console.log('no ollie')); await snap('ollie'); await p.until('__app.earthView.drive.car?.grind', 3000).then(() => wait(350), () => console.log('no grind')); await snap('grind'); await wait(1500); await snap('after');
  console.log(await p.run('JSON.stringify({ log: window.__log, best: window.__best, short: __app.earthView.walk.ch?.short })')); if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 5).join('\n').slice(0, 1200));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 900)); } finally { await c.close(); site.close(); process.exit(0); }
