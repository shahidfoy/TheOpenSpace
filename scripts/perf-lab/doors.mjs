// HOW LONG A DOOR TAKES: into an arcade in Shibuya and out again, from the key to the lights: node scripts/perf-lab/doors.mjs [options]
//   --dist d  the build to measure (default dist: run `npm run build` first);  --set q   ultra | high | mobile | low
//   --phone   a phone's size, and a processor four times slower;               --shot f  a picture of the dark half way (f: its folder and first letters)
//   --walk    the first go: ten seconds near the door before it, as when you walk up (without: straight in, the worst there is)
//   --once    only the first go, which is the slow one;  --settle n   s to stand about in the street before it
//   --profile f   what the page was at during it (a .cpuprofile), and every call to the graphics chip that took over 30 ms
//   --port n  the debugging port (two at once need two)
// For each go: ms from the key until the dark lifts, the longest single stop in it, and how long the page stood still in all
// (every stop over 50 ms). `near`: the stop as you come up to the door, where the room is made ahead. One line of JSON a go.
import fs from 'node:fs'; import path from 'node:path'; import { chrome } from '../creator-lab/chrome.mjs'; import { serve } from '../ride-lab/serve.mjs';
import { doorstep } from '../../src/render/arcade/front.js'; import { ARCADES } from '../../src/data/arcades.js';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, has = (k) => A.includes('--' + k), phone = has('phone');
const root = path.resolve(opt('dist', 'dist')), { url, close } = await serve(root), c = await chrome({ port: +opt('port', 9543) });
const RECORD = `(() => { const real = requestAnimationFrame.bind(window), L = window.__ticks = []; let last = 0; const f = (t) => { const n = performance.now(); if (last) L.push([last, n - last]); last = n; real(f); }; real(f); })();`;
// (set down at the door, which is not how you get there: so the street there has a few seconds to settle, with the arcade told to wait)
const IN_PAGE = `window.__go = async (x, z, seen, fresh) => {
  const E = __app.earthView, W = E.walk, wait = (ms) => new Promise((r) => setTimeout(r, ms)), Z = E.osm.plateau.zones.find((q) => q.Z.id === 'shibuya' && q.group).group.position, V = W.pos.clone();
  const put = (dx, dz) => { V.set(x + dx + Z.x, 0, z + dz + Z.z); V.y = E.groundAtXZ(V.x, V.z) + 0.1; W.stop(); W.start(V.clone(), 0); };
  const stops = (from) => { const L = __ticks.filter(([t, d]) => t + d > from && d > 50).map((q) => q[1]); return { worst: Math.round(Math.max(0, ...L)), still: Math.round(L.reduce((a, b) => a + b, 0)) }; };
  E.police.stars = 0; put(0, 0); if (fresh) { E.arcade.aheadT = 1e9; await wait(7000); E.arcade.aheadT = 0; } let t = performance.now(); if (seen) await wait(seen); const near = stops(t);
  for (let i = 0; i < 100 && !E.arcade.near(); i++) await wait(50); if (!E.arcade.near()) return { failed: 'not at the door' };
  t = performance.now(); const shown = []; const said = setInterval(() => { const s = document.querySelector('.busy-spin.on'); if (s && !shown.length) shown.push(Math.round(performance.now() - t)); }, 16);
  if (!E.arcade.enter()) return { failed: 'the door did not open' }; const until = async (f, most = 30000) => { const s = performance.now(); while (!f() && performance.now() - s < most) await wait(10); };
  await until(() => !E.arcade.going); const go = { ms: Math.round(performance.now() - t), ...stops(t), spinner: shown[0] ?? null, inside: E.arcade.active }; clearInterval(said);
  await wait(1500); t = performance.now(); E.arcade.leave(); await until(() => !E.arcade.going); const out = { ms: Math.round(performance.now() - t), ...stops(t) }; await wait(1200); out.after = stops(t).still - out.still;
  return { near, go, out }; };`;
try {
  const p = await c.page(url, phone ? { w: 412, h: 915, dpr: 2, mobile: true, before: RECORD } : { w: 1920, h: 1080, before: RECORD + (opt('set') ? `localStorage.setItem('openspace_quality', '${opt('set')}');` : '') });
  await p.until('!!window.__app?.shipView?.char', 90000); await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  await p.run("__app.shipView.earthDrop('act', 'tokyo-walk'); 1"); await p.until('!__app.loader.active && __app.mode === "earth" && __app.earthView.walk.active', 200000); await p.run(IN_PAGE + '1');
  if (phone) await p.cdp('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (has('settle')) await new Promise((k) => setTimeout(k, +opt('settle') * 1000));
  if (has('profile')) {
    await p.run(`(() => { const gl = __app.renderer.getContext(), L = window.__slow = []; for (let o = gl; o; o = Object.getPrototypeOf(o)) for (const k of Object.getOwnPropertyNames(o)) { let f; try { f = gl[k]; } catch { continue; } if (typeof f !== 'function' || k === 'constructor' || Object.hasOwn(gl, k) && o !== gl) continue;
      gl[k] = function (...a) { const t = performance.now(); try { return f.apply(gl, a); } finally { const d = performance.now() - t; if (d > 30) L.push([Math.round(t), k, Math.round(d), new Error().stack.split('\\n').slice(2, 14).map((q) => q.trim().split(' ')[1]).join(' < ')]); } }; } })(); 1`);
    await p.cdp('Profiler.enable'); await p.cdp('Profiler.setSamplingInterval', { interval: 1000 }); await p.cdp('Profiler.start');
  }
  const [G, T, M] = ARCADES, say = (what, r) => console.log(JSON.stringify({ dist: path.basename(root), what, ...r })), go = (B, seen, fresh = false) => p.run(`__go(${doorstep(B)}, ${seen}, ${fresh})`);
  const first = go(T, has('walk') ? 10000 : 0, true); if (has('shot')) for (let i = 0; i < 6; i++) { await new Promise((k) => setTimeout(k, i ? 500 : 7700)); await p.shot(`${opt('shot')}${i}.jpg`); }
  say(has('walk') ? 'walked up to, first ever' : 'straight in, first ever', await first);
  if (has('profile')) { fs.writeFileSync(opt('profile'), JSON.stringify((await p.cdp('Profiler.stop')).profile)); console.log((await p.run('__slow.map((q) => q.join("  ")).join("\\n")'))); }
  if (!has('once')) say('the same again', await go(T, 500));
  if (!has('once')) { say('another, walked up to', await go(G, 6000)); say('another, straight in', await go(M, 0)); }
  const e = [...new Set(p.log)]; if (e.length) console.log('errors:', e.slice(0, 4).map((q) => String(q).slice(0, 200)));
} finally { await c.close(); close(); }
