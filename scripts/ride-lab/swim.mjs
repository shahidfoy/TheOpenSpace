// Where can you swim? node scripts/ride-lab/swim.mjs [name,lat,lon …]   lands beside the water, asks every spot of it round you whether you would float or stand there, then walks into it for real
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'), [, , ...spots] = process.argv, c = await chrome({ port: +(process.env.PORT || 9551) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
// (its own end, with the browser closed: stopped from outside, it left one running that slowed every run after it)
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 100) * 1000);
try {
  const p = await c.page(site.url, { w: 800, h: 500, before: `localStorage.setItem('openspace_quality', 'low');` }); await p.until('!!window.__app?.shipView?.char', 60000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  for (const s of spots) {
    const [name, lat, lon] = s.split(','), t0 = Date.now();
    await p.run(`__app.shipView.earthDrop('spot', { id: 'swim-${name}', name: '${name}', sub: '', lat: ${lat}, lon: ${lon}, heading: 0, mode: 'walk' }, true); 1`); await wait(1500);
    if (!(await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && __app.earthView.walk.ctrl && !__app.earthView.walk.loading', 80000).then(() => 1, () => 0))) { console.log(name, 'did not land'); continue; }
    await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1'); await wait(1500);
    console.log(name, await p.run(`(() => { const V = __app.earthView, C = V.walk.ctrl, P = C.pos, n = { pool: {}, inland: {}, sea: {} }, bad = [], all = [];
      for (let i = -60; i <= 60; i++) for (let j = -60; j <= 60; j++) { const x = P.x + i * 3, z = P.z + j * 3, w = V.water.at(x, z, {}); if (!w) continue; const K = n[w.kind]; K.wet = (K.wet || 0) + 1;
        const f = w.y - C.H * 0.72, g = V.standAtXZ(x, z, w.y), over = g > w.base + 0.3; if (over) K.bridged = (K.bridged || 0) + 1; else if (g > f - 0.1 && w.bed < f - 0.1) { K.blocked = (K.blocked || 0) + 1; if (bad.length < 3) bad.push([+(g - w.base).toFixed(2), V.osm.plateau.insideSurvey(x, z)]); } else if (w.bed >= f - 0.1) K.shallow = (K.shallow || 0) + 1; else { K.swim = (K.swim || 0) + 1; const d = Math.hypot(i, j) + (w.shore < 4 ? 0 : 50); all.push({ d, x, z, y: w.y }); } }
      all.sort((a, b) => a.d - b.d); window.__all = all; window.__best = all[0]; return JSON.stringify({ n, bad, H: +C.H.toFixed(2) }); })()`));
    // (from the bank nearest to it, facing the water, W held down: do you swim, and do you go on doing it?)
    if (await p.run('!!window.__best')) {
      // (off the edge of the nearest water that opens up, facing the middle of it)
      console.log('   from', await p.run(`(() => { const V = __app.earthView, C = V.walk.ctrl; for (const b of window.__all) { const at = (r, a) => V.water.at(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r, {}); let A = null, m = 0; for (let a = 0; a < 6.28; a += 0.2) { const e = at(7, a), h = at(3, a); if (e && h && e.shore > m) { m = e.shore; A = a; } } const w = V.water.at(b.x, b.z, {}); if (A == null || m < w.shore + 3 || w.shore > 3) continue; const yaw = Math.atan2(Math.cos(A), Math.sin(A)); window.__best = b; C.spawn(C.pos.clone().set(b.x, b.y + 1, b.z), yaw); V.walk.camYaw = window.__cam = yaw + Math.PI; return JSON.stringify({ shore: +w.shore.toFixed(1), ahead: +m.toFixed(1), depth: +w.depth.toFixed(2), street: +(V.groundAtXZ(b.x, b.z) - w.base).toFixed(2), station: !!V.osm.rail?.under(b.x, b.z, () => true) }); } return 'no edge'; })()`));
      await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
      const S = []; for (let i = 0; i < 14; i++) { await wait(500); S.push(await p.run('(() => { const C = __app.earthView.walk.ctrl; const b = window.__best, V = __app.earthView; return C.state + " " + C.wet.toFixed(1) + " " + Math.hypot(b.x - C.pos.x, b.z - C.pos.z).toFixed(1) + "m" + (C.wall ? " wall" : "") + " cam" + (V.walk.camYaw - window.__cam).toFixed(1); })()')); if (S.filter((q) => q.startsWith('swim')).length > 5) break; }
      if (p.log.length) console.log('   LOG', [...new Set(p.log)].slice(-4).join('\n').slice(0, 1500));
      if (!S.at(-1).startsWith('swim')) console.log('   floors', await p.run(`(async () => { const V = __app.earthView, C = V.walk.ctrl, O = V.osm, out = [], q = V.standAtXZ, u = C.update; let on = false; const R = O.rail, fA = R.floorAt, un = R.under;
        V.standAtXZ = function (x, z, h) { const g = q.call(this, x, z, h); if (on && out.length < 8) out.push('stand(' + (x - C.pos.x).toFixed(2) + ',' + (z - C.pos.z).toFixed(2) + ', hint ' + h?.toFixed(3) + ') = ' + g.toFixed(3) + ' afloat ' + V.afloat(x, z, h) + ' inside ' + !!O.roadTunnels.inside + ' ground ' + V.groundAtXZ(x, z).toFixed(2) + ' floorAt ' + fA.call(R, x, z, h, true)); return g; };
        C.update = function (dt, I, ctx) { on = true; u.call(C, dt, I, ctx); on = false; }; const w = V.walk, sg = w.view.cameraRoom(C.pos.x, C.pos.z, C.pos.y);
        await new Promise((k) => setTimeout(k, 300)); delete V.standAtXZ; delete C.update; return JSON.stringify({ room: sg, y: C.pos.y, sub: un.call(R, C.pos.x, C.pos.z, () => true), slide: V.walk.railCols.length, out }, null, 1); })()`));
      if (!S.at(-1).startsWith('swim')) console.log('   held by', await p.run(`(() => { const V = __app.earthView, C = V.walk.ctrl, P = C.pos, w = V.water.at(P.x, P.z, {}), r = (v) => v == null ? v : +(v - (w?.base ?? 0)).toFixed(2), O = V.osm, g = V.groundAtXZ(P.x, P.z);
        return JSON.stringify({ y: r(P.y), bed: r(w?.bed), stand: r(V.standAtXZ(P.x, P.z, P.y)), g: r(g), street: r(O.streetAt(P.x, P.z, P.y, g + 0.05)), cut: r(O.cuts?.stand(P.x, P.z, P.y)), tun: r(O.roadTunnels?.stand(P.x, P.z, P.y)), below: O.plateau?.below(P.x, P.z, P.y), rail: r(O.rail?.floorAt(P.x, P.z, P.y, true)), railCut: r(O.railCuts?.floorAt(P.x, P.z)),
          bank: !!C.bank, vel: C.vel.length().toFixed(2), boxes: C.boxes.filter((b) => P.x > b.min.x - 0.5 && P.x < b.max.x + 0.5 && P.z > b.min.z - 0.5 && P.z < b.max.z + 0.5).map((b) => [b.kind, b.car ? 'car' : '', b.thin ? 'thin' : '', r(b.min.y), r(b.max.y)]).slice(0, 6), walking: V.walk.active }); })()`));
      // (and back, to the wall and out)
      if (S.at(-1).startsWith('swim')) { await p.shot(`${process.env.OUT || '.'}/swim-${name}-in.jpg`).catch(() => {}); await p.run('__app.earthView.walk.camYaw += Math.PI; 1'); const B = []; for (let i = 0; i < 24; i++) { await wait(500); B.push(await p.run('(() => { const C = __app.earthView.walk.ctrl; return C.state + " " + C.wet.toFixed(1); })()')); if (B.slice(-2).every((q) => q === 'ground 0.0')) break; } console.log('   and out:', B.join(' | ')); }
      await p.shot(`${process.env.OUT || '.'}/swim-${name}.jpg`).catch(() => {}); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
      console.log('   walking in:', S.join(' | '), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 900)); } finally { await c.close(); site.close(); process.exit(0); }
