// How fast the skateboard goes (metres a second, each second), on the phone's own buttons: node scripts/ride-lab/speed.mjs <folder>   pushed, then with SPRINT held, then let go; and OLLIE
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'), out = process.argv[2], c = await chrome({ port: +(process.env.PORT || 9591) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 85) * 1000);
try {
  const p = await c.page(site.url, { w: 844, h: 390, before: `localStorage.setItem('openspace_quality', 'low');` }); await p.until('!!window.__app?.shipView?.char', 60000);
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('spot', { id: 'speed', name: 'speed', sub: '', lat: 51.7655, lon: -1.2610, heading: 0, mode: 'walk' }, true); 1`); await wait(1000);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 65000);
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1');
  await p.run('__app.earthView.swapVehicle("skateboard"); 1'); await p.until('__app.earthView.drive.car?.type === "skateboard" && __app.earthView.drive.car.loaded', 8000); await wait(600);
  // (a straight, level, empty road without end: what is measured is the board)
  await p.run(`(() => { const D = __app.earthView.drive, c = D.car, y = c.pos.y, up = c.update, at = c.pos.clone(); c.update = function (dt, I, env) { up.call(this, dt, I, { ground: () => y, cols: [] }); window.__run = this.pos.distanceTo(at); if (window.__run > 60) { this.pos.x = at.x; this.pos.z = at.z; } this.sync(); }; })(); 1`);
  console.log('buttons', await p.run(`JSON.stringify(['up', 'boost', 'mine'].map((h) => { const b = document.querySelector('.controls .hold.' + h), a = getComputedStyle(b, '::after').content; return (a && a !== 'none' && a !== 'normal' ? a : b.textContent.trim()) + (b.offsetParent ? '' : ' (hidden)'); }))`));
  const at = async (sel) => p.run(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`), v = () => p.run('+__app.earthView.drive.car.speed.toFixed(1)');
  const finger = (type, pts) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const [jx, jy] = await at('#joy'), B = await at('.controls .hold.boost'), U = await at('.controls .hold.up'), go = [jx, jy - 50], log = async (n) => { const L = []; for (let i = 0; i < n; i++) { await wait(1000); L.push(await v()); } return L.join(' '); };
  await finger('touchStart', [[jx, jy]]); await finger('touchMove', [go]); console.log('push', await log(+(process.env.PUSH || 8)));
  await finger('touchStart', [go, B]); console.log('sprint', await log(+(process.env.SPRINT || 6))); await p.shot(`${out}/speed.jpg`).catch(() => {});
  await finger('touchEnd', [go]); console.log('let go', await log(4));
  await finger('touchEnd', []); await wait(300); await finger('touchStart', [U]); await wait(200); console.log('ollie', await p.run('__app.earthView.drive.car.air')); await finger('touchEnd', []);
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 5).join('\n').slice(0, 1200));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 900)); } finally { await c.close(); site.close(); process.exit(0); }
