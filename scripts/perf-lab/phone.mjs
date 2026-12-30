// HOW MUCH MEMORY A PHONE NEEDS: node scripts/perf-lab/phone.mjs [drop,drop...] [options]     (default tokyo-moto,nyc-drive: side by side)
//   --dist d   the build to measure (default dist)     --secs n  how long to travel (default 30)     --set q  mobile | low (default: what the game picks)
//   --then d   and afterwards back to Eden and down to drop d, as somebody does who plays on     --shot f  a picture at the end (f-<drop>.jpg)
//   --census   and what holds it: the page's arrays by where they hang, its objects by what made them (build with --minify false)
//   --tight    as a phone with little memory (or one the game has crashed on: render/crashGuard.js)
//   --ios      say it is an iPhone
// A phone closes a page somewhere past a gigabyte or so, without a word. You are moved 45 m along the streets every 1.5 s, so that
// districts come and go, and every few seconds it is counted, in MB, after tidying up: heap (objects), arrays (the page's own numbers),
// tex / buf / rb (what is on the graphics chip: pictures, shapes, targets), canvas (2D pictures being held). One line of JSON a drop.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chrome } from '../creator-lab/chrome.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, has = (k) => A.includes('--' + k);
const drops = (A[0] && !A[0].startsWith('--') ? A[0] : 'tokyo-moto,nyc-drive').split(','), secs = +opt('secs', 30), root = path.resolve(opt('dist', 'dist'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Content-Length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/?notitle`;

// every picture, shape and target sent to the graphics chip, and what was let go of
const COUNT = `(() => {
  const P = WebGL2RenderingContext.prototype, M = window.__gl = { tex: 0, buf: 0, rb: 0, peak: 0, big: new Map() }, size = new WeakMap(), unit = new Map(), bound = {}; let at = 0;
  const kind = (o, k, n) => { const was = size.get(o) || 0; size.set(o, n); M[k] += n - was; const all = M.tex + M.buf + M.rb; if (all > M.peak) M.peak = all; };
  const wrap = (n, f) => { const was = P[n]; P[n] = function (...a) { const r = was.apply(this, a); try { f(this, a, r); } catch {} return r; }; };
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x8D62: 2, 0x8051: 4, 0x8C41: 4, 0x881A: 8, 0x881B: 8, 0x8814: 16, 0x8815: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x81A5: 2, 0x81A6: 4, 0x88F0: 4, 0x8CAC: 4, 0x8C3A: 4, 0x8236: 4 };
  const get = (t) => unit.get(at + ':' + (t >= 0x8515 && t <= 0x851A ? 0x8513 : t));
  const lv = new WeakMap(), level = (o, key, n) => { let m = lv.get(o); if (!m) lv.set(o, m = new Map()); m.set(key, n); let s = 0; for (const v of m.values()) s += v; kind(o, 'tex', s); };
  wrap('activeTexture', (g, [u]) => { at = u; }); wrap('bindTexture', (g, [t, o]) => unit.set(at + ':' + t, o));
  wrap('texImage2D', (g, a) => { const o = get(a[0]); let w, h; if (a.length >= 9) { w = a[3]; h = a[4]; } else { const s = a[5]; w = s.videoWidth || s.naturalWidth || s.width; h = s.videoHeight || s.naturalHeight || s.height; } level(o, a[0] + ':' + a[1], w * h * (BPP[a[2]] || 4)); });
  wrap('texStorage2D', (g, [t, n, f, w, h]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i); kind(get(t), 'tex', s * (BPP[f] || 4) * (t === 0x8513 ? 6 : 1)); });
  wrap('texStorage3D', (g, [t, n, f, w, h, d]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i); kind(get(t), 'tex', s * d * (BPP[f] || 4)); });
  wrap('texImage3D', (g, a) => level(get(a[0]), '3:' + a[1], a[3] * a[4] * a[5] * (BPP[a[2]] || 4)));
  wrap('generateMipmap', (g, [t]) => { const o = get(t), m = lv.get(o); if (m) { let s = 0; for (const [k, v] of m) if (k.endsWith(':0')) s += v; level(o, 'mips', s / 3); } });
  wrap('deleteTexture', (g, [o]) => { if (o) kind(o, 'tex', 0); });
  wrap('bindBuffer', (g, [t, b]) => { bound[t] = b; }); wrap('bufferData', (g, [t, d]) => { if (bound[t]) kind(bound[t], 'buf', typeof d === 'number' ? d : d?.byteLength || 0); }); wrap('deleteBuffer', (g, [o]) => { if (o) kind(o, 'buf', 0); });
  let rb; wrap('bindRenderbuffer', (g, [, o]) => { rb = o; }); wrap('renderbufferStorage', (g, [, f, w, h]) => kind(rb, 'rb', w * h * (BPP[f] || 4))); wrap('renderbufferStorageMultisample', (g, [, n, f, w, h]) => kind(rb, 'rb', w * h * n * (BPP[f] || 4))); wrap('deleteRenderbuffer', (g, [o]) => { if (o) kind(o, 'rb', 0); });
  const from = window.__from = new WeakMap(), C = window.__canvas = [], make = document.createElement.bind(document); document.createElement = (n, ...a) => { const e = make(n, ...a); if (String(n).toLowerCase() === 'canvas') { C.push(new WeakRef(e)); from.set(e, (new Error().stack.split('\\n').slice(2, 7).map((l) => (/at (\\S+) /.exec(l) || [])[1] || '?')).join(' < ')); } return e; };
})();`;
const LOOK = `(() => { const m = 1048576, g = __gl, v = __app.earthView; let cv = 0; for (const r of __canvas) { const c = r.deref(); if (c && c !== __app.renderer.domElement) cv += c.width * c.height * 4; }
  return JSON.stringify({ tex: Math.round(g.tex / m), buf: Math.round(g.buf / m), rb: Math.round(g.rb / m), canvas: Math.round(cv / m), chipPeak: Math.round(g.peak / m), q: __app.quality, tiles: [...(v.osm?.tiles?.values() || [])].filter((t) => t.mesh).length, held: v.osm?.tiles?.size || 0, geo: __app.renderer.info.memory.geometries, texn: __app.renderer.info.memory.textures }); })()`;
// the page's arrays, each counted once, under the first four steps of the way to it
const CENSUS = `(() => { const v = __app.earthView, seen = new Set(), by = new Map(), Q = [];
  const add = (o, k) => { if (o && typeof o === 'object' && !seen.has(o)) { seen.add(o); Q.push([o, k]); } };
  for (const t of v.osm.tiles.values()) { for (const k in t.data || {}) add(t.data[k], 'tile.data.' + k); for (const k in t) if (k !== 'data' && k !== 'mesh' && k !== 'props') add(t[k], 'tile.' + k); t.mesh?.traverse((o) => { if (o.geometry) add(o.geometry, 'tile mesh ' + (o.name || o.userData.kind || [].concat(o.material)[0]?.name || o.type)); if (o.instanceMatrix) add(o.instanceMatrix, 'tile instances'); }); }
  add(__app.sound.audio, 'audio'); for (const k in v.osm) if (k !== 'view' && k !== 'tiles') add(v.osm[k], 'osm.' + k); for (const k in v.life) if (k !== 'view' && k !== 'osm') add(v.life[k], 'life.' + k); for (const k in v) if (k !== 'app' && k !== 'osm' && k !== 'life') add(v[k], 'earth.' + k); for (const k in __app) add(__app[k], 'app.' + k);
  for (let i = 0; i < Q.length && i < 6e6; i++) { const [o, k] = Q[i]; if (ArrayBuffer.isView(o)) { if (!seen.has(o.buffer)) { seen.add(o.buffer); by.set(k, (by.get(k) || 0) + o.buffer.byteLength); } continue; } if (o instanceof ArrayBuffer) { by.set(k, (by.get(k) || 0) + o.byteLength); continue; } if (typeof AudioBuffer !== 'undefined' && o instanceof AudioBuffer) { by.set(k + ' sound', (by.get(k + ' sound') || 0) + o.length * o.numberOfChannels * 4); continue; } if (o instanceof ImageBitmap || o instanceof HTMLImageElement) { by.set(k + ' picture', (by.get(k + ' picture') || 0) + o.width * o.height * 4); continue; } if (o instanceof Node || o === window) continue; if (o instanceof Map) { for (const [a, b] of o) { add(a, k); add(b, k); } continue; } if (o instanceof Set) { for (const a of o) add(a, k); continue; } for (const q of Object.keys(o)) { let x; try { x = o[q]; } catch { continue; } add(x, k.split('.').length < 4 && !/^\\d+$/.test(q) && !Array.isArray(o) ? k + '.' + q : k); } }
  let all = 0; for (const n of by.values()) all += n; return 'all ' + Math.round(all / 1048576) + '\\n' + [...by].sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, n]) => (n / 1048576).toFixed(1).padStart(7) + '  ' + k).join('\\n'); })()`;
// what is on the graphics chip, by what it hangs on
const CHIP = `(() => { const by = new Map(), seen = new Set(), put = (k, n) => by.set(k, (by.get(k) || 0) + n);
  const tex = (t, k) => { const s = t?.source; if (!t?.isTexture || seen.has(s)) return; seen.add(s); const d = s.data; const w = d?.width || t.image?.width || 0, h = d?.height || t.image?.height || 0; put('tex ' + k, w * h * (d?.depth || 1) * (t.type === 1016 ? 8 : 4) * (t.generateMipmaps ? 1.33 : 1)); };
  const label = (o, r) => { const L = []; for (let q = o; q && q !== r && L.length < 9; q = q.parent) if (q.name || q.userData.kind) L.push(q.name || q.userData.kind); const M = [].concat(o.material)[0]; return L.slice(-1)[0] || M?.name || o.type + ' ' + (M?.type || '') + ' ' + Object.keys(o.userData).join(',') + ' ' + (o.geometry ? Object.keys(o.geometry.attributes).join(',') : ''); };
  const go = (root, name) => root?.traverse?.((o) => { const k = name + ' ' + label(o, root); if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); let n = 0; for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if (a && !seen.has(a.data || a)) { seen.add(a.data || a); n += (a.data?.array || a.array)?.byteLength || a.count * a.itemSize * (a.normalized ? 1 : 4); } put('buf ' + k, n); } if (o.instanceMatrix) put('buf inst ' + k, o.instanceMatrix.count * 64); for (const m of [].concat(o.material || [])) { for (const q in m) tex(m[q], k); for (const q in m.uniforms || {}) tex(m.uniforms[q]?.value, k); } if (o.skeleton?.boneTexture) tex(o.skeleton.boneTexture, 'bones'); });
  const v = __app.earthView; go(v.osm.group, 'osm'); go(v.life.group, 'life'); go(v.terrain, 'ground'); for (const k in __app) { const q = __app[k]; if (q?.scene?.traverse) go(q.scene, k); }
  for (const r of __canvas) { const c = r.deref(); if (c && c !== __app.renderer.domElement) put('canvas ' + c.width + 'x' + c.height + ' ' + __from.get(c), c.width * c.height * 4); }
  return [...by].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, n]) => (n / 1048576).toFixed(1).padStart(7) + '  ' + k).join('\\n'); })()`;
// along the streets, whatever is in the way
const GO = `(() => { const v = __app.earthView, L = v.life; let g = null; const W = {}; window.__trip = 0;
  window.__go = setInterval(() => { try { if (!v.drive.active || !L.idx?.car.length) return;
    if (!g || !L.resolve(g)) { const e = L.idx.car.filter((q) => q.r.org === v.origin && q.v + 1 < q.r.pts.length / 2 && Math.hypot(q.x - v.pos.x, q.z - v.pos.z) < 200)[0]; if (!e) return; g = { r: e.r, v: e.v, dir: 1, t: 0, k: 0, side: 0, sideTo: 0, speed: 10, temper: 1, plans: new Map() }; }
    if (!L.step(g, 45)) { g = null; return; } L.route(g, 0, W); const c = v.drive.car; c.pos.set(W.x, v.standAtXZ(W.x, W.z), W.z); c.yaw = Math.atan2(W.dx, -W.dz); c.vel.set(W.dx * 8, 0, W.dz * 8); c.health = 1; window.__trip += 45; } catch (e) { g = null; } }, 1500); })(); 1`;

const UA = has('ios') ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
async function one(drop, i) { // (a browser each: a page behind another one stands still)
  const c = await chrome({ port: +opt('port', 9561) + i }); try { return await run(c, drop); } finally { await c.close(); }
}
async function run(c, drop) {
  const p = await c.page('about:blank', { w: 412, h: 915, dpr: 2.6, mobile: true, before: COUNT + `;window.__errs = []; addEventListener('error', (e) => __errs.push(String(e.message))); addEventListener('unhandledrejection', (e) => __errs.push(String(e.reason))); { const w = console.warn, x = console.error; console.warn = (...a) => { __errs.push('warn ' + a.map(String).join(' ').slice(0, 200)); w(...a); }; console.error = (...a) => { __errs.push('error ' + a.map(String).join(' ').slice(0, 300)); x(...a); }; };` + (has('tight') ? `try { localStorage.setItem('openspace_lighter', '1,0'); } catch {}` : '') + (opt('set') ? `try { localStorage.setItem('openspace_quality', '${opt('set')}'); } catch {}` : '') });
  await p.cdp('Emulation.setUserAgentOverride', { userAgent: UA }); await p.cdp('HeapProfiler.enable'); if (has('census')) await p.cdp('HeapProfiler.startSampling', { samplingInterval: 65536 }); await p.cdp('Page.navigate', { url });
  const rows = [], look = async (what) => { await p.cdp('HeapProfiler.collectGarbage'); const h = await p.cdp('Runtime.getHeapUsage'), g = JSON.parse(await p.run(LOOK)), arrays = Math.round((h.backingStorageSize || 0) / 1048576), heap = Math.round(h.usedSize / 1048576); rows.push({ what, all: heap + arrays + g.tex + g.buf + g.rb + g.canvas, heap, arrays, ...g }); };
  const land = async (d) => { await p.run(`__app.shipView.earthDrop('act', '${d}'); 1`); await p.until('!__app.loader.active && __app.mode === "earth" && (__app.earthView.walk.active || __app.earthView.drive.active)', 150000); await p.run('for (const b of document.querySelectorAll("button, a, span, div")) if (!b.children.length && /^skip$/i.test(b.textContent.trim())) { b.click(); break; } 1'); };
  try {
    await p.until('!!window.__app?.shipView?.char', 90000); await p.run('for (const b of document.querySelectorAll("button")) if (/ENGAGE/i.test(b.textContent)) b.click(); __app.sound.audio.start(); 1'); await look('eden');
    const t0 = Date.now(); await land(drop); const load = Math.round((Date.now() - t0) / 1000); await look('landed'); await p.run(GO);
    for (let i = 1; i <= 5; i++) { await new Promise((k) => setTimeout(k, secs * 200)); await look(`${i * secs / 5} s, ${await p.run('Math.round(__trip)')} m`); }
    if (opt('shot')) { await p.run('clearInterval(__go); 1'); await new Promise((k) => setTimeout(k, 2500)); } if (opt('shot')) await p.shot(`${opt('shot')}-${drop}.jpg`, 85);
    if (opt('then')) { await p.run(`clearInterval(__go); __app.returnToEden(); 1`); await new Promise((k) => setTimeout(k, 4000)); await look('eden again'); if (opt('shot')) await p.shot(`${opt('shot')}-eden.jpg`, 85); if (opt('then') !== 'home') { await land(opt('then')); await look('landed again'); if (opt('shot')) await p.shot(`${opt('shot')}-again.jpg`, 85); } }
    console.log(drop, 'page errors:', await p.run('JSON.stringify(window.__errs || [])'));
    if (has('census')) {
      console.log(drop, 'ARRAYS (MB)\n' + await p.run(CENSUS)); const by = new Map();
      console.log(drop, 'CHIP (MB)\n' + await p.run(CHIP));
      const walk = (n, up) => { const own = `${n.callFrame.functionName || '?'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`, k = n.callFrame.url ? own : `${n.callFrame.functionName} < ${up}`, v = by.get(k) || 0; by.set(k, v + n.selfSize); for (const q of n.children) walk(q, n.callFrame.url ? own : up); };
      walk((await p.cdp('HeapProfiler.getSamplingProfile')).profile.head); console.log(drop, 'OBJECTS (MB)\n' + [...by].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => (n / 1048576).toFixed(1).padStart(7) + '  ' + k).join('\n'));
    }
    return { drop, load, rows, log: p.log.slice(-5) };
  } catch (e) { return { drop, rows, error: e.message, log: p.log.slice(-8) }; }
}
try { for (const r of await Promise.all(drops.map(one))) { console.log(`${r.drop}: loaded in ${r.load} s${r.error ? ' FAILED ' + r.error : ''}${r.log.length ? '\n  ' + r.log.join('\n  ') : ''}`); console.table(r.rows); } } finally { server.close(); }
process.exit(0);
