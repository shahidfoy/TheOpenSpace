// Pictures of a place from any point in the air or on the ground, in a build:
//   node scripts/sg-lab/shoot.mjs <out folder> <shots.json> [only,these]
// shots.json: { at: [lat, lon], shots: { name: { from: [lat, lon, m above the sea], to: [lat, lon, m], hour?, fov?, stand?: [lat, lon] } } }
// (env: DIST the build, SET the quality, W H the size, WAIT the most seconds to let the city fill in: it goes on as soon as all within NEAR m stands; JS run once after landing)
import fs from 'node:fs'; import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from '../ride-lab/serve.mjs';
const [, , out, file, only] = process.argv, J = JSON.parse(fs.readFileSync(file)), site = await serve(process.env.DIST || 'dist'), wait = (ms) => new Promise((k) => setTimeout(k, ms));
// a value as it is written into the page's code: its JSON, with what could end a string or a script escaped
const lit = (v) => JSON.stringify(v).replace(/[<>\/\u2028\u2029]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
fs.mkdirSync(out, { recursive: true });
const c = await chrome({ port: +(process.env.PORT || 9611) }), W = +(process.env.W || 1280), H = +(process.env.H || 720);
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 400) * 1000);
try {
  const p = await c.page(site.url, { w: W, h: H, before: `localStorage.setItem('openspace_quality', '${process.env.SET || 'high'}');` });
  await p.until('!!window.__app?.shipView?.char', 90000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('spot', { id: 'sg', name: 'sg', sub: '', lat: ${J.at[0]}, lon: ${J.at[1]}, heading: ${J.heading || 0}, mode: 'walk' }, true); 1`);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 260000);
  await p.run(`(() => { const E = __app.earthView, V = E.walk.pos.clone().constructor, was = E.update.bind(E); E.hourOverride = 13;
    window.__at = ([la, lo, h]) => { const q = new V(); E.osm.geo.project(la, lo, q); q.y = h; return q; };
    E.update = (...a) => { const r = was(...a), C = window.__cam; if (C) { E.camera.position.copy(__at(C.from)); E.camera.up.set(0, 1, 0); E.camera.lookAt(__at(C.to)); E.camera.near = 0.3; if (C.fov) E.camera.fov = C.fov; E.camera.updateProjectionMatrix(); E.camera.updateMatrixWorld(); } return r; };
    document.head.append(Object.assign(document.createElement('style'), { textContent: '${process.env.HUD ? '' : '#ui, #hud, body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important }'}' })); return 1; })()`);
  if (process.env.JS) console.log('JS', await p.run(process.env.JS));
  const full = async (most) => { await p.until(`__app.earthView.osm.settled(${+(process.env.NEAR || 500)})`, most * 1000).catch(() => console.log('(still filling in)')); await wait(600); };
  await full(+(process.env.WAIT || 20));
  for (const [name, s] of Object.entries(J.shots)) {
    if (only && !only.split(',').includes(name)) continue;
    await p.run(`(() => { const E = __app.earthView; window.__cam = ${s.from ? lit(s) : 'null'}; E.hourOverride = ${s.hour ?? 13}; E.skyAcc = 99; const S = ${lit(s.stand || null)}; if (S) { const q = __at([S[0], S[1], 0]); q.y = S[2] ?? E.groundAtXZ(q.x, q.z) + 0.5; E.walk.ctrl.spawn(q, 0); } return 1; })()`);
    if (s.stand) { await wait(1200); await full(8); } else await wait(700); await p.shot(`${out}/${name}.jpg`, 90); console.log(name);
  }
  if (process.env.AFTER) console.log('AFTER', await p.run(process.env.AFTER));
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 12).join('\n').slice(0, 3000));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1500)); } finally { await c.close(); site.close(); process.exit(0); }
