// HOW FAST THE GAME RUNS, measured the same way each time: node scripts/perf-lab/run.mjs [scene] [options]
//   scene     shibuya (on foot, default) | shinjuku (motorbike, riding) | eden
//   --dist d  the build to measure (default dist: run `npm run build` first)
//   --secs n  how long to look after you have landed (default 30)
//   --set q   ultra | high | mobile | low (default: what the game picks by itself)
//   --wait n  let it settle for so long first, and say how that went too (before: the city goes on being built for a minute or more after you land)
//   --still   stay where you land;  --go: walk or ride on (what each scene does by itself: shinjuku goes, the others stand)
//   --throttle n  a processor n times slower
//   --profile f   what the page's thread was at once you had landed, by function, to f (build with --minify false to read the names)
//   --shot f  a picture at the end
//   --ask f   a script to run in the page at the end; what it comes to is printed too
// Prints one line of JSON. Compare two builds one after the other, never side by side, with no other game open: each is
// slowed by whatever else the machine does. It opens a Chrome of its own, without a window.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chrome } from '../creator-lab/chrome.mjs';
import { summary } from './summary.mjs';

const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, has = (k) => A.includes('--' + k);
const scene = A[0] && !A[0].startsWith('--') ? A[0] : 'shibuya', secs = +opt('secs', 30), root = path.resolve(opt('dist', 'dist'));
const DROPS = { shibuya: 'tokyo-walk', shinjuku: 'tokyo-moto', eden: null };
if (!(scene in DROPS)) throw new Error(`no such scene: ${scene} (${Object.keys(DROPS).join(', ')})`);
const go = has('go') || (scene === 'shinjuku' && !has('still'));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
  fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/?notitle`;

// every frame: when it came, how long our own script took in it, and how much of that went into building the city
const RECORD = `(() => { const real = requestAnimationFrame.bind(window), L = window.__frames = []; let cur = null;
  window.requestAnimationFrame = (f) => real((now) => { const t = performance.now(); if (!cur || cur.now !== now) L.push(cur = { now, t, busy: 0, build: 0 }); f(now); cur.busy += performance.now() - t; cur.build = window.__app?.earthView?.osm?.buildMs || 0; }); })();`;

const c = await chrome({ port: 9541 });
try {
  const p = await c.page(url, { w: 1920, h: 1080, before: RECORD + (opt('set') ? `localStorage.setItem('openspace_quality', '${opt('set')}');` : '') });
  await p.until('!!window.__app?.shipView?.char', 90000);
  if (has('throttle')) await p.cdp('Emulation.setCPUThrottlingRate', { rate: +opt('throttle') });
  await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); 1');
  let load = 0;
  if (DROPS[scene]) {
    const t0 = Date.now();
    await p.run(`__app.shipView.earthDrop('act', '${DROPS[scene]}'); 1`);
    await p.until('!__app.loader.active && __app.mode === "earth" && (__app.earthView.walk.active || __app.earthView.drive.active)', 200000);
    load = (Date.now() - t0) / 1000;
  } else await new Promise((k) => setTimeout(k, 4000));
  await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1'); // (the how-to card)
  await p.run('window.__landed = performance.now(); 1');
  if (opt('wait')) await new Promise((k) => setTimeout(k, +opt('wait') * 1000));
  if (go) await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  if (has('profile')) { await p.cdp('Profiler.enable'); await p.cdp('Profiler.setSamplingInterval', { interval: 500 }); await p.cdp('Profiler.start'); }
  await p.run('window.__from = performance.now(); 1');
  await new Promise((k) => setTimeout(k, secs * 1000));
  const got = JSON.parse(await p.run(`JSON.stringify({ frames: __frames.filter((f) => f.t >= __from), before: __frames.filter((f) => f.t >= __landed && f.t < __from), heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576), set: __app.set, quality: __app.quality,
    building: !!(__app.earthView.osm?.building || __app.earthView.osm?.rail?.job), tiles: [...(__app.earthView.osm?.tiles?.values() || [])].map((t) => (t.mesh ? (t.plain ? 'p' : 'B') : t.state[0])).join('') })`));
  if (has('profile')) {
    const { profile } = await p.cdp('Profiler.stop'), self = new Map(), by = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '(nameless)'} ${path.basename(f.url)}:${f.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + profile.timeDeltas[i]); });
    const n = got.frames.length || 1;
    fs.writeFileSync(opt('profile'), [...self].sort((a, b) => b[1] - a[1]).slice(0, 150).map(([k, us]) => `${(us / 1000 / n).toFixed(3)} ms a frame  ${k}`).join('\n'));
    fs.writeFileSync(opt('profile') + '.cpuprofile', JSON.stringify(profile));
  }
  if (go) await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  if (has('ask')) console.log(await p.run(fs.readFileSync(opt('ask'), 'utf8')));
  if (has('shot')) await p.shot(opt('shot'));
  console.log(JSON.stringify({ scene, dist: path.basename(root), load: +load.toFixed(1), ...summary(got.frames, 10), ...(opt('wait') ? { before: summary(got.before, 30) } : {}), heapMB: got.heap, quality: got.quality, people: got.set.people ?? 1, building: got.building, tiles: got.tiles, errors: [...new Set(p.log)].slice(0, 3).map((e) => String(e).slice(0, 200)) }));
} finally { await c.close(); server.close(); }
