// node scripts/plateau/ground-shibuya.mjs [--write]
// Does the ground grid lie where the street is drawn? The survey's own heights sag beside the expressway's cutting, by up to
// seven metres over a strip eight wide, while its road surfaces run on level over them. Feet and tyres keep to what is
// drawn, but whatever asks for the ground alone (a drop, the props, the map's streets from the square's edge on) went down
// into it, and at the edge there was a step across the road. Every paved cell with a street drawn over it that hangs in the
// air is listed; --write gives those beside the cutting that street's height in ground.bin (the others are bridges, over a
// river, a railway or a way through, and the ground under them is right)
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const DIR = fileURLToPath(new URL('../../public/plateau/shibuya', import.meta.url)), worker = fs.readFileSync(new URL('../../src/render/osm/plateauWorker.js', import.meta.url), 'utf8').replace(/\r/g, '');
const a0 = worker.indexOf('function decodeLayer('), decodeLayer = new Function('MeshoptDecoder', `${worker.slice(a0, worker.indexOf('\n}\n', a0) + 2)};return decodeLayer`)(MeshoptDecoder);
const file = (f) => { const b = zlib.inflateRawSync(fs.readFileSync(path.join(DIR, f))), n = b.readUInt32LE(4); return { magic: b.subarray(0, 8 + n), head: JSON.parse(b.subarray(8, 8 + n)), body: new Uint8Array(b.subarray(8 + n)) }; };
const G = file('ground.bin'), { n, cell, half, min } = G.head, n2 = n * n, H = new Uint16Array(G.body.slice(0, n2 * 2).buffer), M = G.body.slice(n2 * 2, n2 * 3);
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8')), top = new Float32Array(n2).fill(Infinity); // (the lowest street drawn over each cell's middle)
for (const { file: f } of meta.chunks) {
  const { head, body } = file(f); let off = 0;
  for (const k of ['bldg', 'road']) {
    const m = head.layers[k]; if (!m) continue; const L = decodeLayer(m, body, off); off = L.next; if (k !== 'road') continue;
    const P = L.pos;
    for (let t = 0; t < L.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((e) => L.idx[t + e] * 3), det = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(det) < 1e-6) continue;
      const lo = (k) => Math.max(0, Math.ceil((Math.min(P[a + k], P[b + k], P[c + k]) + half) / cell - 0.5)), hi = (k) => Math.min(n - 1, Math.floor((Math.max(P[a + k], P[b + k], P[c + k]) + half) / cell - 0.5));
      for (let j = lo(2); j <= hi(2); j++) for (let i = lo(0); i <= hi(0); i++) {
        const x = (i + 0.5) * cell - half, z = (j + 0.5) * cell - half, u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / det, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / det;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const y = u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1], q = j * n + i; if (y < top[q]) top[q] = y;
      }
    }
  }
}
const hist = {}, off = new Map(); let seen = 0;
for (let k = 0; k < n2; k++) if (M[k] & 1 && top[k] < Infinity) { const d = top[k] - min - H[k] / 100; seen++; const h = Math.round(d); hist[h] = (hist[h] || 0) + 1; if (d > 0.45 && d < 8.5) off.set(k, d); }
console.log('paved cells with a street over them', seen, 'by how far it hangs (m)', JSON.stringify(hist));
const done = new Set(), rows = [];
for (const k of off.keys()) { if (done.has(k)) continue; const Q = [k], C = []; done.add(k); while (Q.length) { const q = Q.pop(); C.push(q); for (const d of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) if (off.has(q + d) && !done.has(q + d)) { done.add(q + d); Q.push(q + d); } } rows.push([C.length, Math.max(...C.map((q) => off.get(q))), C.reduce((s, q) => s + (q % n), 0) / C.length * cell - half, C.reduce((s, q) => s + Math.floor(q / n), 0) / C.length * cell - half]); }
rows.sort((a, b) => b[0] - a[0]); for (const r of rows.slice(0, 25)) console.log(r.map((v) => +v.toFixed(1)).join('  '));
console.log(rows.length, 'places,', off.size, 'cells');
// (the cutting: the sections of the line that lie a metre and more under the street beside them; its own floor is left alone)
const cut = JSON.parse(fs.readFileSync(path.join(DIR, 'expressway.json'), 'utf8')).lines[0].s.filter((q) => Math.max(q[11], q[12]) > q[1] + 1 && q[11] > -900 && q[12] > -900), mend = [];
for (let k = 0; k < n2; k++) {
  const bare = !(M[k] & 2) && top[k] === Infinity; if (!off.has(k) && !bare) continue; // (bare: no street is drawn there, at the square's very edge: the one beside the line, then)
  const x = ((k % n) + 0.5) * cell - half, z = (Math.floor(k / n) + 0.5) * cell - half; let b = null, bd = 1e9; for (const q of cut) { const d = Math.hypot(q[0] - x, q[2] - z); if (d < bd) { bd = d; b = q; } }
  if (!b || bd > 40) continue; const o = -(x - b[0]) * b[4] + (z - b[2]) * b[3]; if (o > b[5] - 0.5 && o < b[6] + 0.5 || (!bare && Math.abs(top[k] - (o < 0 ? b[11] : b[12])) > 1.5)) continue;
  if (bare) { const v = o < 0 ? b[11] : b[12]; if (bd > 32 || min + H[k] / 100 > v - 1) continue; top[k] = v; } mend.push(k);
}
console.log('beside the cutting:', mend.length);
if (process.argv.includes('--write') && mend.length) {
  for (const k of mend) H[k] = Math.round((top[k] - min) * 100);
  fs.writeFileSync(path.join(DIR, 'ground.bin'), zlib.deflateRawSync(Buffer.concat([G.magic, Buffer.from(H.buffer), Buffer.from(M), Buffer.from(G.body.slice(n2 * 3))]), { level: 9 }));
  console.log('ground.bin mended');
}
