// node scripts/plateau/blocked-shibuya.mjs [folder]
// Does a building still stand in a street or on the railway? Walks every street of the map in the square
// (roads-shibuya.json: down its middle and 1.2 m either side) and the tracks, and lists where a building is solid between
// knee height and a van's roof over them
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { RAILWAY } from './rail-shibuya.mjs';

await MeshoptDecoder.ready;
const DIR = path.resolve(process.argv[2] || fileURLToPath(new URL('../../public/plateau/shibuya', import.meta.url)));
const worker = fs.readFileSync(new URL('../../src/render/osm/plateauWorker.js', import.meta.url), 'utf8').replace(/\r/g, ''), at = worker.indexOf('function decodeLayer(');
const decodeLayer = new Function('MeshoptDecoder', `${worker.slice(at, worker.indexOf('\n}\n', at) + 2)};return decodeLayer`)(MeshoptDecoder);
const chunk = (f) => { const b = zlib.inflateRawSync(fs.readFileSync(path.join(DIR, f))), n = b.readUInt32LE(4); return { head: JSON.parse(b.subarray(8, 8 + n)), body: new Uint8Array(b.subarray(8 + n)) }; };
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8')), g = chunk('ground.bin'), H = new Uint16Array(g.body.slice(0, g.head.n ** 2 * 2).buffer);
const ground = (x, z) => { const c = (v) => Math.max(0, Math.min(g.head.n - 1, Math.floor((v + g.head.half) / g.head.cell))); return g.head.min + H[c(z) * g.head.n + c(x)] / 100; };
const roads = new Map(), builds = new Map(), bin = (M, T, of) => { for (let i = Math.floor(Math.min(T[0], T[3], T[6]) / 8); i <= Math.max(T[0], T[3], T[6]) / 8; i++) for (let j = Math.floor(Math.min(T[2], T[5], T[8]) / 8); j <= Math.max(T[2], T[5], T[8]) / 8; j++) { const k = i * 65536 + j; let a = M.get(k); if (!a) M.set(k, (a = [])); a.push([T, of]); } };
for (const { file } of meta.chunks) {
  const { head, body } = chunk(file); let off = 0;
  for (const [k, l] of Object.entries(head.layers)) {
    const L = decodeLayer(l, body, off); off = L.next; if (k !== 'bldg' && k !== 'road') continue;
    for (let t = 0; t < L.idx.length; t += 3) { const of = L.code[L.idx[t]]; if (k === 'bldg' ? meta.gone?.[file]?.includes(of) : of > 2) continue; bin(k === 'bldg' ? builds : roads, [0, 1, 2].flatMap((e) => { const i = L.idx[t + e] * 3; return [L.pos[i], L.pos[i + 1], L.pos[i + 2]]; }), `${file}:${of}`); }
  }
}
{ const f = path.join(DIR, 'tunnels.json'); if (fs.existsSync(f)) { const b = JSON.parse(fs.readFileSync(f, 'utf8')); for (const c of b.ceil) bin(builds, c.slice(1, 10), null); } } // (an opening's ceiling: tunnels.json)
const plumb = (M, x, z) => { const out = []; for (const [T, of] of M.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8)) || []) { const D = (T[3] - T[0]) * (T[8] - T[2]) - (T[6] - T[0]) * (T[5] - T[2]); if (Math.abs(D) < 1e-5) continue; const u = ((x - T[0]) * (T[8] - T[2]) - (T[6] - T[0]) * (z - T[2])) / D, v = ((T[3] - T[0]) * (z - T[2]) - (x - T[0]) * (T[5] - T[2])) / D; if (u >= 0 && v >= 0 && u + v <= 1) out.push([T[1] + u * (T[4] - T[1]) + v * (T[7] - T[1]), D < 0 ? 1 : -1, of]); } return out; };
const hits = new Map(), test = (x, z, y, hi, what) => {
  const all = plumb(builds, x, z), under = all.filter((h) => h[2] == null).map((h) => h.slice(0, 2)), by = new Map();
  for (const [h, s, of] of all) if (of != null) { let a = by.get(of); if (!a) by.set(of, (a = [...under])); a.push([h, s]); }
  for (const [of, L] of by) { L.sort((a, b) => b[0] - a[0]); let n = 0, top = 0; for (const [h, s] of [...L, [-1e3, -1]]) { if (s > 0) { if (!n) top = h; n++; } else if (n && !--n && top > y + 0.6 && h < y + hi) { const k = what + ' ' + of; let e = hits.get(k); if (!e) hits.set(k, (e = { m: 0, x, z, top: 0 })); e.m++; e.top = Math.max(e.top, top - y); } } }
};
const walk = (p, fn) => { for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz), n = Math.ceil(l); for (let k = 0; k < n; k++) for (const o of [0, 1.2, -1.2]) fn(p[i] + (dx * k) / n - (dz / l) * o, p[i + 1] + (dz * k) / n + (dx / l) * o); } };
JSON.parse(fs.readFileSync(new URL('./roads-shibuya.json', import.meta.url), 'utf8')).forEach(([, ...p]) => walk(p, (x, z) => { if (Math.abs(x) > 695 || Math.abs(z) > 695) return; const l = plumb(roads, x, z).map((r) => r[0]);
  if (!l.length) for (let a = 0; a < 6.2; a += 0.4) for (const r of [4, 9]) if (plumb(roads, x + Math.cos(a) * r, z + Math.sin(a) * r).length) return; // (the map's line a little off: the street itself is open beside it)
  test(x, z, l.length ? Math.min(...l) : ground(x, z), 4.2, l.length ? 'street' : 'unsurveyed street'); }));
for (let i = 1; i < RAILWAY.length; i++) { const A = RAILWAY[i - 1], B = RAILWAY[i]; for (let u = 0.05; u < 1; u += 0.05) for (let t = 0; t < 1; t += 0.1) { const at = (R, e) => R[e] + (R[e + 3] - R[e]) * u; test(at(A, 0) + (at(B, 0) - at(A, 0)) * t, at(A, 1) + (at(B, 1) - at(A, 1)) * t, A[2] + (B[2] - A[2]) * t, 6.5, 'railway'); } }
const rows = [...hits].sort((a, b) => b[1].m - a[1].m);
console.log(`${rows.length} buildings in the way`);
for (const [k, e] of rows) console.log(k, `${e.m} points, first at ${e.x.toFixed(0)}, ${e.z.toFixed(0)}, up to ${e.top.toFixed(1)} m over it`);
