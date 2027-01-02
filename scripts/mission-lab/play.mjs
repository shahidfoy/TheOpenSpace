// A mission as the player has it, in a browser without a window: import { play } from it, or
//   node scripts/mission-lab/play.mjs <folder> <mission id>      starts it and takes two pictures
// `npm run build` first (or DEV=http://localhost:5173/). W, H, MOBILE, SET (quality), PORT, LIMIT (s).
import { pathToFileURL } from 'node:url'; import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from '../ride-lab/serve.mjs';
const wait = (ms) => new Promise((k) => setTimeout(k, ms));
export async function play(out, mission, f, { before = '', board = false } = {}) {
  const site = process.env.DEV ? { url: process.env.DEV, close() {} } : await serve(process.env.DIST || 'dist'), c = await chrome({ port: +(process.env.PORT || 9571) });
  setTimeout(async () => { console.log('out of time'); await c.close(); process.exit(1); }, +(process.env.LIMIT || 150) * 1000);
  try {
    const p = await c.page(site.url, { w: +(process.env.W || 1280), h: +(process.env.H || 720), mobile: !!process.env.MOBILE, dpr: 1, before: `localStorage.setItem('openspace_quality', '${process.env.SET || 'medium'}');${before}` });
    await p.until('!!window.__app?.shipView?.char', 90000); await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
    const snap = async (n) => { for (let i = 0; i < 4; i++) try { return await p.shot(`${out}/${n}.jpg`, 88); } catch { await wait(700); } console.log('no picture', n); };
    const key = async (code, k, ms = 90) => { const e = { code, key: k, windowsVirtualKeyCode: k.length > 1 ? 32 : k.toUpperCase().charCodeAt(0) }; await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...e }); await wait(ms); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...e }); };
    if (!board) {
      await p.until('__app.missions.possible', 20000).catch(() => {}); await wait(800);
      console.log(mission, 'start:', await p.run(`__app.missions.go({ mission: '${mission}', difficulty: 'standard' }).then((v) => v)`));
      await p.until('__app.missions.state === "running"', +(process.env.LIMIT || 150) * 900); await p.run(`window.R = __app.missions.run; window.S = R.S; window.goTo = (o, dx = 0, dz = 4) => { const q = S.grid.snap(o.x + dx, o.z + dz, 12) || o; R.place(q.x, q.z, Math.atan2(o.x - q.x, o.z - q.z)); S.players.get(R.me).moved = 3; }; window.clear = (t = () => true) => { for (const f of [...S.foes.values()]) if (f.st !== 'dead' && t(f)) S.kill(f, S.players.get(R.me)); }; window.skip = () => { for (const b of document.querySelectorAll('button, a, span, div')) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) b.click(); }; skip(); window.face = (o) => { const P = R.P, W = R.view.walk; P.yaw = Math.atan2(o.x + R.off.x - P.pos.x, o.z + R.off.z - P.pos.z); W.camYaw = P.yaw + Math.PI; W.camPitch = 0.05; W.snap = true; }; window.safe = () => { R.fight.graceT = 1e9; R.fight.hp = 100; R.struck = () => {}; }; 1`); await wait(1500);
    }
    await f({ p, snap, key, wait, run: (js) => p.run(js) });
    if (p.log.length) console.log('LOG', [...new Set(p.log)].slice(0, 8).join('\n').slice(0, 2500));
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 1500)); } finally { await c.close(); site.close(); process.exit(0); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [, , out, id] = process.argv; await play(out, id, async ({ snap, wait }) => { await snap(`${id}-1`); await wait(4000); await snap(`${id}-2`); }); }
