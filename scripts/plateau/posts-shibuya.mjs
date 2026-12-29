// node scripts/plateau/posts-shibuya.mjs [lanes.json] [folder]
// What holds up a building that a street or the railway was opened through (bore.mjs)? Reads the finished chunks, finds
// the parts more than 7 m from any wall or column that reaches the ground, and writes into meta.json:
//   posts  [x, z, soffit] of a column each, clear of the traffic lanes and the tracks (plateau.js posts)
//   gone   chunk file → buildings that stood wholly in the road or on the railway, of which only a roof was left in the air
// Run it after build-shibuya.mjs. lanes.json: the game's own streets in the zone's metres, [half width, on a bridge?, class,
// [x, z, x, z, ...]] each (osmLayer.js roads less the zone group's position); left out: roads-shibuya.json, the same streets
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { RAILWAY } from './rail-shibuya.mjs';

await MeshoptDecoder.ready;
const DIR = process.argv[3] ? pathToFileURL(path.resolve(process.argv[3]) + path.sep) : new URL('../../public/plateau/shibuya/', import.meta.url), SRC = new URL('../../src/render/osm/', import.meta.url);
const lanes = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter((l) => !l[1]) : JSON.parse(fs.readFileSync(new URL('roads-shibuya.json', import.meta.url), 'utf8')).map(([hw, ...p]) => [hw, 0, '', p]);
// the game's own decoding and footing, so that what is measured is what is drawn
const worker = fs.readFileSync(new URL('plateauWorker.js', SRC), 'utf8'), main = fs.readFileSync(new URL('plateau.js', SRC), 'utf8');
const fn = (s, n) => { const a = s.indexOf(`function ${n}(`); return s.slice(a, s.indexOf('\n}\n', a) + 2); };
const method = (n) => { const a = main.indexOf(`\n  ${n}(`) + 3; return main.slice(a, main.indexOf('\n  }\n', a) + 4); };
const take = (s, n) => new Function('MeshoptDecoder', `${fn(s, n)};return ${n}`)(MeshoptDecoder);
const decodeLayer = take(worker, 'decodeLayer'), wallFeet = take(worker, 'wallFeet'), carCells = take(worker, 'carCells');
const game = new Function(`return {${method('field')},${method('footing')}}`)();
const chunk = (f) => { const b = zlib.inflateRawSync(fs.readFileSync(new URL(f, DIR))), n = b.readUInt32LE(4); return { head: JSON.parse(b.subarray(8, 8 + n)), body: new Uint8Array(b.subarray(8 + n)) }; };

const meta = JSON.parse(fs.readFileSync(new URL('meta.json', DIR), 'utf8')), g = chunk('ground.bin'), n2 = g.head.n ** 2;
const z = { open: new Map((meta.open || []).map(([i, j, y]) => [i * 65536 + j, y])), ground: { ...g.head, H: new Uint16Array(g.body.slice(0, n2 * 2).buffer), M: g.body.slice(n2 * 2, n2 * 3) } };
for (const c of (meta.rail || '').split(' ').filter(Boolean)) { const [i, j, y] = c.split(',').map(Number); z.open.set(i * 65536 + j, y); }
take(main, 'levelOpenGround')(z.ground);
const field = (x, s) => game.field(z, x, s), key = (i, j) => i * 65536 + j;

const ceil = new Map(), stand = new Set(), car = new Set(), high = new Map(), all = [];
const footed = (P, N, I, of) => { // (the squares under a wall that reaches the ground)
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = I[t + e] * 3, b = I[t + (e + 1) % 3] * 3;
    if (Math.abs(N[a + 1]) >= 0.5) continue;
    const n = Math.ceil(Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2]) * 2) + 1;
    for (let q = 0; q <= n; q++) { const f = q / n, x = P[a] + (P[b] - P[a]) * f, s = P[a + 2] + (P[b + 2] - P[a + 2]) * f; if (P[a + 1] + (P[b + 1] - P[a + 1]) * f < field(x, s) + 0.3) { stand.add(key(Math.floor(x), Math.floor(s))); if (of) high.set(of(I[t]), false); } }
  }
};
for (const { file } of meta.chunks) {
  const { head, body } = chunk(file), B = {}; let off = 0;
  for (const [k, l] of Object.entries(head.layers)) { B[k] = decodeLayer(l, body, off); off = B[k].next; }
  const L = B.bldg, n = L.pos.length / 3, base = Float32Array.from(head.table, (T) => T[4]), span = head.table.map((T) => (T[3] & 128 ? 1 : 0));
  game.footing(z, { pos: L.pos, nrm: L.nrm, idx: L.idx, bid: L.code, feet: wallFeet(L), uv: new Float32Array(n * 2), fac: new Float32Array(n * 4) }, { base, span }, []);
  const name = (v) => `${file}:${L.code[v]}`;
  for (let i = 0; i < n; i++) if (!high.has(name(i))) high.set(name(i), true);
  footed(L.pos, L.nrm, L.idx, name);
  if (B.frn) footed(B.frn.pos, B.frn.nrm, B.frn.idx.filter((_, i, A) => B.frn.code[A[i - (i % 3)]] === 47)); // (the spans' columns)
  for (const c of B.road ? carCells(B.road) : []) car.add(key(c & 65535, c >>> 16));
  all.push([L, name, span]);
}
for (const [L, name, span] of all) for (let t = 0; t < L.idx.length; t += 3) {
  const [a, b, c] = [0, 1, 2].map((e) => L.idx[t + e] * 3).map((i) => [L.pos[i], L.pos[i + 1], L.pos[i + 2]]), D = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
  if (Math.abs(D) < 0.005) continue;
  for (let i = Math.floor(Math.min(a[0], b[0], c[0])); i <= Math.max(a[0], b[0], c[0]); i++) for (let j = Math.floor(Math.min(a[2], b[2], c[2])); j <= Math.max(a[2], b[2], c[2]); j++) {
    const x = i + 0.5 - a[0], s = j + 0.5 - a[2], u = (x * (c[2] - a[2]) - (c[0] - a[0]) * s) / D, v = ((b[0] - a[0]) * s - x * (b[2] - a[2])) / D;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]), o = ceil.get(key(i, j));
    if (!o || y < o.y) ceil.set(key(i, j), { i, j, y, name: name(L.idx[t]), span: span[L.code[L.idx[t]]] });
  }
}
// (what was opened has a ceiling and sides of its own: tunnels.json, bore.mjs)
const bored = JSON.parse(fs.readFileSync(new URL('tunnels.json', DIR), 'utf8'));
for (const [, ...c] of bored.ceil) {
  const [a, b, d] = [c.slice(0, 3), c.slice(3, 6), c.slice(6, 9)], D = (b[0] - a[0]) * (d[2] - a[2]) - (d[0] - a[0]) * (b[2] - a[2]);
  if (Math.abs(D) < 0.005) continue;
  for (let i = Math.floor(Math.min(a[0], b[0], d[0])); i <= Math.max(a[0], b[0], d[0]); i++) for (let j = Math.floor(Math.min(a[2], b[2], d[2])); j <= Math.max(a[2], b[2], d[2]); j++) {
    const x = i + 0.5 - a[0], s = j + 0.5 - a[2], u = (x * (d[2] - a[2]) - (d[0] - a[0]) * s) / D, v = ((b[0] - a[0]) * s - x * (b[2] - a[2])) / D, y = a[1] + u * (b[1] - a[1]) + v * (d[1] - a[1]), o = ceil.get(key(i, j));
    if (u >= 0 && v >= 0 && u + v <= 1 && o && y < o.y) o.y = y;
  }
}
for (const [, x0, s0, x1, s1, l0, l1] of bored.walls) { const n = Math.ceil(Math.hypot(x1 - x0, s1 - s0) * 2) + 1; for (let q = 0; q <= n; q++) { const x = x0 + ((x1 - x0) * q) / n, s = s0 + ((s1 - s0) * q) / n; if (Math.min(l0, l1) < field(x, s) + 0.3) stand.add(key(Math.floor(x), Math.floor(s))); } }
// the JR station itself, its hall and the roofs over its platforms: the game's own platforms, columns and gates stand in
// it (shibuyaStation.js), and people walk through
const station = (x, s) => x > 40 && x < 285 && s > 20 && s < 390;
// left out: nothing of it reaches the ground, and it hangs where a street or the railway was opened
const inOpen = new Map();
for (const q of ceil.values()) { const o = inOpen.get(q.name) || [0, 0, station(q.i, q.j)]; o[z.open.has(key(q.i, q.j)) ? 0 : 1]++; inOpen.set(q.name, o); }
const gone = {};
for (const [k, [a, b, st]] of inOpen) if (!st && high.get(k) && a > 20 && b < a * 0.1) { const [f, i] = k.split(':'); (gone[f] ||= []).push(+i); console.log('left out', k, a, 'm²'); }

const hang = new Map();
for (const [k, q] of ceil) if (!gone[q.name.split(':')[0]]?.includes(+q.name.split(':')[1])) { if (q.y > field(q.i + 0.5, q.j + 0.5) + 2.5 && !stand.has(k)) hang.set(k, q); else stand.add(k); }
const onCar = (x, s) => { for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) if (car.has(key(Math.floor((x + a) * 2) + 8192, Math.floor((s + b) * 2) + 8192))) return true; return false; };
const onRail = (x, s) => RAILWAY.some(([c, d, , e, f], i) => { const p = RAILWAY[i - 1]; if (!p) return false; const m0 = (p[1] + p[4]) / 2, t = (s - m0) / ((d + f) / 2 - m0 || 1e-9); if (t < 0 || t > 1) return false; const l = p[0] + (c - p[0]) * t, r = p[3] + (e - p[3]) * t; return x > Math.min(l, r) - 1 && x < Math.max(l, r) + 1; });
const onLane = (x, s) => lanes.some(([hw, , , p]) => { for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], u = Math.max(0, Math.min(1, ((x - p[i]) * ex + (s - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(p[i] + ex * u - x, p[i + 1] + ez * u - s) < hw + 1) return true; } return false; });
const posts = [], seen = new Set(), REACH = 7, STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
for (const k0 of hang.keys()) {
  if (seen.has(k0)) continue;
  const cells = [], q = [k0], far = new Map(); seen.add(k0);
  while (q.length) { const k = q.pop(), { i, j } = hang.get(k); cells.push(k); for (const [a, b] of STEP) { const m = key(i + a, j + b); if (stand.has(m)) far.set(k, 1); if (hang.has(m) && !seen.has(m)) { seen.add(m); q.push(m); } } }
  for (const k of far.keys()) { const { i, j } = hang.get(k); for (const [a, b] of STEP) { const m = key(i + a, j + b); if (hang.has(m) && !far.has(m)) far.set(m, far.get(k) + 1); } } // (a Map hands out what is added while it is walked: breadth first)
  const P = cells.map((k) => hang.get(k)), mid = (f) => P.reduce((s, p) => s + f(p), 0) / P.length, x = mid((p) => p.i), s = mid((p) => p.j), h = mid((p) => p.y - field(p.i + 0.5, p.j + 0.5));
  if (station(x, s)) continue;
  const need = new Set(cells.filter((k) => (far.get(k) ?? 99) > REACH && !hang.get(k).span)), all0 = need.size;
  if (all0 < 8) continue;
  const spots = P.filter((p) => !p.span && !onLane(p.i + 0.5, p.j + 0.5) && !onRail(p.i + 0.5, p.j + 0.5)).map((p) => ({ ...p, w: onCar(p.i + 0.5, p.j + 0.5) ? 1 : 1.25 }));
  let put = 0;
  for (;;) {
    let best = null, most = 7;
    for (const p of spots) {
      if (posts.some((o) => Math.hypot(o[0] - p.i - 0.5, o[1] - p.j - 0.5) < 6)) continue;
      let n = 0; for (const k of need) { const c = hang.get(k); if (Math.hypot(c.i - p.i, c.j - p.j) <= REACH) n++; }
      if (n * p.w > most) { most = n * p.w; best = p; }
    }
    if (!best) break;
    posts.push([best.i + 0.5, best.j + 0.5, +best.y.toFixed(2)]); put++;
    for (const k of [...need]) { const c = hang.get(k); if (Math.hypot(c.i - best.i, c.j - best.j) <= REACH) need.delete(k); }
  }
  console.log(`over ${x.toFixed(0)}, ${s.toFixed(0)}: ${cells.length} m², ${put} columns, ${need.size} of ${all0} m² still over ${REACH} m from one`);
}
console.log(posts.length, 'columns');
fs.writeFileSync(new URL('meta.json', DIR), JSON.stringify({ ...meta, posts, gone }, null, 1));
