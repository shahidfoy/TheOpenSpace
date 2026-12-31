// Riding what stands in the street: node scripts/ride-lab/street.mjs <folder> [drop] [kind,kind,…]   (bicycle, moped, whole tokyotaxi, traffic) lands once; for each kind: walks up to the nearest parked thing of that kind, takes a picture, gets on (E), takes another, rides
import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from './serve.mjs';
const site = await serve(process.env.DIST || 'dist'); // (a build: `npm run build` first)
const [, , out, drop = 'tokyo-walk', kinds = 'bicycle'] = process.argv, c = await chrome({ port: +(process.env.PORT || 9521) }), wait = (ms) => new Promise((k) => setTimeout(k, ms));
// (its own end, with the browser closed: stopped from outside, it left one running that slowed every run after it)
setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 100) * 1000);
try {
  const p = await c.page(site.url, { w: 960, h: 600, before: `localStorage.setItem('openspace_quality', '${process.env.SET || 'medium'}');` }); await p.until('!!window.__app?.shipView?.char', 90000);
  let kind = ''; const snap = async (n) => { for (let i = 0; i < 4; i++) try { return await p.shot(`${out}/street-${kind.replace(' ', '-')}-${n}.jpg`); } catch { await wait(700); } console.log('no picture', n); };
  const key = async (code, k, ms = 90) => { const e = { code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }; await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...e }); await wait(ms); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...e }); };
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run(`__app.shipView.earthDrop('act', '${drop}'); 1`);
  await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active && !__app.earthView.walk.loading', 260000);
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1'); await wait(1000);
  for (kind of kinds.split(',')) {
  console.log('==', kind); await p.run('window.__to = 0; 1');
  console.log(await p.run(`(() => { const V = __app.earthView, S = V.drive.street, P = V.walk.ctrl.pos, n = {}; const L = S.found(P, 400); for (const q of L) n[q.type] = (n[q.type] || 0) + 1;
    const z = V.osm.plateau.zones.find((q) => q.state === 'ready' && q.group?.visible), T = z ? [...(z.bare?.standing || []), ...(z.west?.standing || [])] : []; for (const t of T) n['whole ' + t.type] = (n['whole ' + t.type] || 0) + 1;
    let at = null; if ('${kind}'.startsWith('whole')) { const t = T.find((q) => 'whole ' + q.type === '${kind}'); if (t) { at = t.g.position.clone().applyMatrix4(z.group.matrixWorld); at.x += 2.2; } }
    else { const xy = (q) => [q.m.instanceMatrix.array[q.i * 16 + 12], q.m.instanceMatrix.array[q.i * 16 + 14]], alone = (q) => L.every((o) => o === q || o.type === q.type || Math.hypot(xy(o)[0] - xy(q)[0], xy(o)[1] - xy(q)[1]) > 4), Q = L.filter((q) => q.type === '${kind}').sort((a, b) => a.d - b.d), q = Q.find(alone) || Q[0]; if (q) { const M = q.m.instanceMatrix.array, o = q.i * 16; at = P.clone().set(M[o + 12] - M[o + 8] * 1.7, M[o + 13], M[o + 14] - M[o + 10] * 1.7).applyMatrix4(q.g.matrixWorld); window.__to = Math.atan2(M[o + 8], M[o + 10]); } }
    if ('${kind}' === 'traffic') { const c = V.life.cars.filter((c) => c.live && c.model).sort((a, b) => a.pos.distanceTo(P) - b.pos.distanceTo(P))[0]; if (c) { at = c.pos.clone(); at.x += Math.cos(c.yaw) * 1.6; at.z += Math.sin(c.yaw) * 1.6; } }
    if (at) { V.walk.ctrl.spawn(at, window.__to || 0); V.camYaw = window.__to || 0; } return JSON.stringify({ n, at: !!at }); })()`));
  if (kind !== 'traffic') { await p.until('__app.earthView.info.nearStreet', 9000).catch(() => console.log('nothing to ride')); await wait(400); await snap('near');
    if (process.env.LOOK) for (let i = 1; i < 4; i++) { await wait(900); await snap('near' + i); console.log(await p.run(`(() => { const S = __app.earthView.drive.street; return JSON.stringify(S.stood.map((s) => ({ t: s.type, on: s.on, vis: s.car.group.visible, inScene: !!s.car.group.parent, far: s.car.rig?.isFar, paint: s.car.rig?.paint?.color.getHexString(), at: s.car.group.position.toArray().map((v) => +v.toFixed(1)), pos: s.car.pos.toArray().map((v) => +v.toFixed(1)), zeroed: s.m.instanceMatrix.array[s.i * 16] === 0, meshes: (() => { let n = 0, v = 0; s.car.group.traverseVisible((o) => { if (o.isMesh) { n++; v += o.geometry.attributes.position?.count || 0; } }); return [n, v]; })() }))); })()`)); } }
  console.log(await p.run('(() => { const V = __app.earthView, S = V.drive.street; return JSON.stringify({ stood: S.stood.map((s) => [s.type, s.on, +s.car.pos.distanceTo(V.walk.pos).toFixed(1)]), offer: V.info.nearStreet, prompt: document.querySelector("[data-act=takeStreet]")?.textContent }); })()'));
  const MESH = `const mesh = (g) => { const L = []; g?.traverse?.((o) => { if (o.isMesh && o.geometry?.attributes.position) L.push(o.geometry.attributes.position.count); }); return L.sort((a, b) => a - b).join(); };`;
  if (kind === 'traffic') console.log(await p.run(`(async () => { ${MESH} const V = __app.earthView, c = V.life.nearestTraffic(V.walk.pos.x, V.walk.pos.z, 4, V.walk.pos.y); if (!c) return 'no car beside us'; const was = [c.type, c.model, c.rig?.paint?.color.getHex(), mesh(c.group)]; V.takeTraffic(); const d = V.drive.car; for (let i = 0; i < 60 && !d?.loaded; i++) await new Promise((k) => setTimeout(k, 50)); return JSON.stringify({ was, now: [d?.type, d?.model, d?.rig?.paint?.color.getHex(), mesh(d?.group)] }); })()`)); else
  await key('KeyE', 'e'); await p.until('__app.earthView.drive.active', 6000).catch(() => console.log('did not get on')); await wait(900); await snap('on');
  await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 }); await wait(2500); await snap('riding'); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  console.log(await p.run('JSON.stringify({ driving: __app.earthView.drive.active, type: __app.earthView.drive.car?.type, model: __app.earthView.drive.car?.model, v: __app.earthView.drive.car?.speed, short: __app.earthView.walk.ch?.short })'));
  await p.run('(() => { const V = __app.earthView; if (V.drive.active) { V.drive.car.speed = 0; V.exitCar?.(); } return 1; })()'); await wait(300);
  if (!(await p.run('__app.earthView.walk.active'))) { await key('KeyE', 'e'); await p.until('__app.earthView.walk.active && __app.earthView.walk.ctrl && !__app.earthView.walk.loading', 8000); }
  }
  if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 10).join('\n').slice(0, 2500));
} catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1500)); } finally { await c.close(); site.close(); process.exit(0); }
