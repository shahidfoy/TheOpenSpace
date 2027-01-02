// A turn on the Singapore Flyer, in a build: node scripts/sg-lab/ride.mjs <out folder>   (env: DIST, SET, W, H, PORT)
// Stands at its terminal, boards, looks out at four heights, sits, goes outside, gets off; then walks the Skyway, the Helix
// and into both domes. Every step says ok or BAD, and ends with the frame rate on the wheel.
import fs from 'node:fs'; import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from '../ride-lab/serve.mjs';
const out = process.argv[2], site = await serve(process.env.DIST || 'dist'), wait = (ms) => new Promise((k) => setTimeout(k, ms));
// a value as it is written into the page's code: its JSON, with what could end a string or a script escaped
const lit = (v) => JSON.stringify(v).replace(/[<>\/\u2028\u2029]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
fs.mkdirSync(out, { recursive: true });
const c = await chrome({ port: +(process.env.PORT || 9613) });
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, 280000);
let bad = 0; const say = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, more); };
try {
  const p = await c.page(site.url, { w: +(process.env.W || 1280), h: +(process.env.H || 720), before: `localStorage.setItem('openspace_quality', '${process.env.SET || 'high'}');` });
  await p.until('!!window.__app?.shipView?.char', 90000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('spot', { id: 'sg', name: 'sg', sub: '', lat: 1.289896, lon: 103.863247, heading: 25, mode: 'walk' }, true); 1`);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 200000);
  await p.run(`(() => { const E = window.E = __app.earthView; E.hourOverride = 17.3; window.V = E.walk.pos.clone().constructor;
    for (const b of document.querySelectorAll('button, a, span')) if (/^\\s*SKIP\\s*$/i.test(b.textContent)) b.click();
    window.lm = (id) => E.osm.landmarks.items.find((i) => i.L.id === id);
    window.put = (id, x, y, z) => { const q = lm(id).g.localToWorld(new V(x, z, -y)); E.walk.letGo(); E.walk.ctrl.spawn(q, 0); return q.y; };
    window.rel = (id) => { const q = lm(id).g.worldToLocal(E.walk.pos.clone()); return [q.x, -q.z, q.y].map((v) => +v.toFixed(2)); }; return 1; })()`);
  await p.until('__app.earthView.osm.settled(300) && !!__app.earthView.osm.landmarks?.wheel', 60000).catch(() => {});
  const has = await p.run('({ wheel: !!E.osm.landmarks.wheel, items: !!E.osm.landmarks.items })'); say(has.wheel && has.items, 'the wheel stands', JSON.stringify(has));
  say((await p.run('E.rideNear()')) === 'wheel', 'the wheel can be boarded where you arrive', await p.run('String(E.rideNear())'));
  await p.shot(`${out}/0-gate.jpg`, 88);
  const G = await p.run('(() => { const q = lm("flyer").g.worldToLocal(E.walk.pos.clone()); return [q.x, -q.z, q.y]; })()'); console.log('   standing at', G.map((v) => v.toFixed(1)).join(' '));
  await p.run('put("flyer", 9, 2, 1.5); 1'); await wait(900);
  say((await p.run('E.rideNear()')) === 'wheel', 'the wheel can be boarded in its court', JSON.stringify(await p.run('rel("flyer")')));
  await p.shot(`${out}/1-court.jpg`, 88);
  await p.run('E.boardTrain(); 1'); await wait(1500);
  const a = await p.run('E.ride.info && ({ up: E.ride.info.up, kind: E.ride.kind })'); say(a?.kind === 'wheel', 'aboard', JSON.stringify(a));
  await p.shot(`${out}/2-platform.jpg`, 88);
  await wait(6000); const b = await p.run('E.ride.info.up'); say(b !== a.up, 'it moves', `${a.up.toFixed(2)} → ${b.toFixed(2)} m in 6 s`);
  // (into another capsule, further round, rather than wait four minutes)
  const to = (deg) => p.run(`(() => { const R = E.ride, w = R.w, q = new V(); let best = 0, bd = 1e9; const t = ${deg} * Math.PI / 180; for (let i = 0; i < 28; i++) { w.cabAt(i, q); const d = Math.hypot(q.y / 73 - Math.sin(t), -q.z / 73 - Math.cos(t)); if (d < bd) { bd = d; best = i; } } R.i = w.mine = best; w.cabAt(best, q); R.a = Math.atan2(q.y, -q.z); return 1; })()`);
  for (const [n, deg, yaw] of [['3-quarter', 0, -2.5], ['4-top', 90, -2.5], ['5-top-gardens', 90, -0.9], ['6-down', 180, 2.6]]) { await to(deg); await p.run(`E.ride.yaw = ${yaw}; E.ride.pitch = -0.22; 1`); await wait(1500); await p.shot(`${out}/${n}.jpg`, 88); console.log('  ', n, (await p.run('E.ride.info.up')).toFixed(1), 'm'); }
  await p.run('E.ride.toggleSeat(); 1'); await wait(500); say(await p.run('E.ride.info.seated'), 'sits down');
  await p.run('E.ride.toggleOutside(); 1'); await to(60); await p.run('E.ride.camDist = 40; 1'); await wait(1200); await p.shot(`${out}/7-outside.jpg`, 88);
  await p.run('E.hourOverride = 20.5; E.skyAcc = 99; E.ride.camDist = 190; E.ride.oyaw = 1.4; 1'); await wait(1800); await p.shot(`${out}/8-night.jpg`, 88);
  await p.run('E.ride.toggleOutside(); E.ride.toggleSeat(); E.ride.yaw = -2.5; 1'); await wait(1200); await p.shot(`${out}/9-night-in.jpg`, 88);
  const fps = await p.run('new Promise((k) => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t > 4000 ? k(n / 4) : requestAnimationFrame(f); }; requestAnimationFrame(f); })'); console.log('   frames a second on the wheel', fps);
  await p.run('E.hourOverride = 13; E.skyAcc = 99; E.alightTrain ? E.alightTrain() : 0; 1'); await wait(1800);
  const g = await p.run('({ walk: E.walk.active, ride: E.ride.active, at: rel("flyer"), gh: E.walk.pos.y - E.groundAtXZ(E.walk.pos.x, E.walk.pos.z) })'); say(g.walk && !g.ride && Math.abs(g.gh) < 1.5, 'back on the ground', JSON.stringify(g)); await p.shot(`${out}/a-off.jpg`, 88);
  // ---- on foot: what should hold you up does
  const hold = async (name, id, pt, low) => { await p.run(`put("${id}", ${pt.join(', ')}); 1`); await wait(1800); const r = await p.run(`rel("${id}")`); say(r[2] > low, name, `stands at ${r[2]} m`); await p.shot(`${out}/w-${name.replace(/\W+/g, '-')}.jpg`, 88); };
  for (const [name, id, pt, low] of JSON.parse(process.env.SPOTS || '[]')) await hold(name, id, pt, low);
  // and on foot along a way, W held down: [name, landmark, start [x, y, z], [[x, y, z?], …], how near counts as there]
  for (const [name, id, a, way, near = 1.2] of JSON.parse(process.env.WALKS || '[]')) {
    await p.run(`put("${id}", ${a.join(', ')}); 1`); await wait(1500);
    const r = await p.run(`new Promise((done) => { const g = lm("${id}").g, W = ${lit(way)}, T = new V(), key = (t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w', bubbles: true })); let i = 0, t0 = performance.now(), best = 1e9;
      const f = () => { const P = E.walk.pos, b = W[i], q = g.worldToLocal(P.clone()), d = Math.hypot(q.x - b[0], -q.z - b[1]); best = Math.min(best, d);
        if (d < ${near}) { i++; best = 1e9; t0 = performance.now(); } if (i >= W.length || performance.now() - t0 > 6000) { key('keyup'); return done({ got: i, of: W.length, at: [q.x, -q.z, q.y].map((v) => +v.toFixed(1)), best: +best.toFixed(1) }); }
        g.localToWorld(T.set(W[i][0], 0, -W[i][1])); E.walk.camYaw = Math.atan2(P.x - T.x, P.z - T.z); key('keydown'); requestAnimationFrame(f); }; f(); })`);
    const z = way.at(-1)[2]; say(r.got === r.of && (z == null || Math.abs(r.at[2] - z) < 0.8), `walks: ${name}`, JSON.stringify(r)); await p.shot(`${out}/x-${name.replace(/\W+/g, '-')}.jpg`, 88);
  }
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 10).join('\n').slice(0, 2500));
} catch (e) { bad++; console.log('FAILED', String(e.stack || e).slice(0, 1200)); } finally { console.log(bad ? `${bad} BAD` : 'all ok'); await c.close(); site.close(); process.exit(bad ? 1 : 0); }
