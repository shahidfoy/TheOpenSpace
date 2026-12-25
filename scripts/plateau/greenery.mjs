// STREET GREEN FOR CENTRAL SHIBUYA: node scripts/plateau/greenery.mjs → src/data/shibuyaGreen.js
//
// The survey has only Meiji-dori's trees; every other street round the Scramble came out bare. This plants the rest the
// way Tokyo does: a row of trees just inside the kerb, one kind to a street, clipped hedges in stone-edged beds between
// them, the planted island by Hachiko and a few trees on the plaza. (Where each one stands is ours, not surveyed.)
//
// It reads the packed cells the game itself loads (public/plateau/shibuya), so what it keeps clear of is what is drawn:
// nothing on a carriageway or a shopping lane, WAY metres of clear pavement always left between a bed and whatever
// stands along the shops, no tree at a crossing, junction, lamp or sign, under a bridge, or with its crown in a wall.
// Run it again after build-shibuya.mjs changes the cells.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptDecoder } from 'meshoptimizer';

const DIR = 'public/plateau/shibuya/', OUT = 'src/data/shibuyaGreen.js';
const HALF = 700, C = 0.25, N = (HALF * 2) / C;
const KERB = 0.78, WIDE = 0.7; // m: the row's middle line inside the kerb, a bed's width
const WAY = 2.1;               // m: clear pavement past a bed
const REACH = 460;             // m from the Scramble: how far out it plants
const SCRAMBLE = 24;           // m round the crossing's middle: open sky, for its screens
let seed = 20261224;
const R = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

await MeshoptDecoder.ready;
const meta = JSON.parse(fs.readFileSync(DIR + 'meta.json'));
function layer(m, body, off) {
  const S = m.s || 12, V = new Uint8Array(m.v * S), I = new Uint32Array(m.i);
  MeshoptDecoder.decodeVertexBuffer(V, m.v, S, body.subarray(off, off + m.vb));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), m.i, 4, body.subarray(off + m.vb, off + m.vb + m.ib));
  const d = new DataView(V.buffer), P = new Float32Array(m.v * 3), K = new Uint16Array(m.v);
  for (let i = 0; i < m.v; i++) {
    P[i * 3] = m.ox + (d.getUint16(i * S, true) / 65535) * m.qs; P[i * 3 + 1] = m.y0 + (d.getUint16(i * S + 2, true) / 65535) * m.ys;
    P[i * 3 + 2] = m.oz + (d.getUint16(i * S + 4, true) / 65535) * m.qs; K[i] = d.getUint16(i * S + 6, true);
  }
  return { P, K, I, next: off + m.vb + m.ib };
}

// ---------------------------------------------------------------- the plan, as cells of 25 cm
const WALK = 1, ROAD = 2, WALL = 4, OVER = 8, THING = 16, CROSS = 32, LAMP = 64, TREE = 128; // (TREE: the survey's own)
const M = new Uint8Array(N * N), Y = new Float32Array(N * N), KIND = new Uint8Array(N * N);
const at = (x, z) => { const i = Math.floor((x + HALF) / C), j = Math.floor((z + HALF) / C); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
function raster(L, t, put) {
  const p = [0, 1, 2].map((e) => { const v = L.I[t + e] * 3; return [(L.P[v] + HALF) / C, (L.P[v + 2] + HALF) / C, L.P[v + 1]]; });
  const [a, b, c] = p, A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(A) < 1e-6) { for (const q of p) { const i = Math.floor(q[0]), j = Math.floor(q[1]); if (i >= 0 && j >= 0 && i < N && j < N) put(j * N + i, q[2]); } return; }
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.floor(Math.max(a[0], b[0], c[0])));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.floor(Math.max(a[1], b[1], c[1])));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const x = i + 0.5, y = j + 0.5;
    const w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / A, u = ((c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0])) / A, v = 1 - w - u;
    if (w >= 0 && u >= 0 && v >= 0) put(j * N + i, a[2] * u + b[2] * v + c[2] * w);
  }
}
const disc = (x, z, r, bit) => { for (let a = -r; a <= r; a += C) for (let b = -r; b <= r; b += C) if (a * a + b * b <= r * r) { const k = at(x + a, z + b); if (k >= 0) M[k] |= bit; } };
for (const ch of meta.chunks) {
  const b = zlib.inflateRawSync(fs.readFileSync(DIR + ch.file)), jl = b.readUInt32LE(4);
  const head = JSON.parse(b.subarray(8, 8 + jl).toString()), body = new Uint8Array(b.subarray(8 + jl));
  let off = 0;
  for (const k of ['bldg', 'road', 'frn', 'veg', 'brid']) {
    if (!head.layers[k]) continue;
    const L = layer(head.layers[k], body, off);
    off = L.next;
    for (let t = 0; t < L.I.length; t += 3) {
      const c = L.K[L.I[t]];
      if (k === 'road') raster(L, t, (q, y) => { M[q] |= c <= 2 ? ROAD : WALK; if (!(M[q] & ROAD) || c <= 2) KIND[q] = c; Y[q] = Math.max(Y[q], y); });
      else if (k === 'bldg') raster(L, t, (q) => { M[q] |= WALL; });
      else if (k === 'brid') raster(L, t, (q) => { M[q] |= OVER; });
      else if (k === 'veg') raster(L, t, (q) => { M[q] |= TREE; });
      else if (c === 10 || c === 11) raster(L, t, (q) => { M[q] |= CROSS; });
      else if (c === 32 || c === 33 || c === 46) raster(L, t, (q) => { M[q] |= LAMP; });
      // (what lies in the road's edge or runs along it, kerb, gutter, rail, is no obstacle: the beds stand just behind it)
      else if (c === 20 || (c >= 31 && c < 60 && c !== 45)) raster(L, t, (q) => { M[q] |= THING; });
    }
  }
}
for (let i = 0; i < meta.shops.length; i += 6) disc(meta.shops[i + 1], meta.shops[i + 2], 0.55, THING);
for (const l of meta.lights) disc(l[0], l[2], 0.3, LAMP);
for (const o of meta.open) disc(o[0] + 0.5, o[1] + 0.5, 1, OVER);
for (const s of meta.statues) disc(s.x, s.z, 2, THING);

// how far each cell is from the nearest one with any of `bits` (chamfer, m)
function far(test) {
  const D = new Float32Array(N * N).fill(1e3), a = C, b = C * Math.SQRT2;
  for (let q = 0; q < D.length; q++) if (test(q)) D[q] = 0;
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; D[q] = Math.min(D[q], D[q - 1] + a, D[q - N] + a, D[q - N - 1] + b, D[q - N + 1] + b); }
  for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const q = j * N + i; D[q] = Math.min(D[q], D[q + 1] + a, D[q + N] + a, D[q + N + 1] + b, D[q + N - 1] + b); }
  return D;
}
const dRoad = far((q) => M[q] & ROAD), dWall = far((q) => M[q] & WALL), dOver = far((q) => M[q] & OVER), dThing = far((q) => M[q] & (THING | LAMP));
const dCross = far((q) => M[q] & CROSS), dLamp = far((q) => M[q] & LAMP), dTree = far((q) => M[q] & TREE), dJunc = far((q) => KIND[q] === 2 && M[q] & ROAD);

const D = (F, x, z) => { const k = at(x, z); return k < 0 ? 0 : F[k]; };
const pave = (x, z) => { const k = at(x, z); return k >= 0 && (M[k] & WALK) && !(M[k] & (ROAD | WALL)) && KIND[k] === 3; };
// away from the kerb at (x, z)
const inward = (x, z) => { const e = 0.75, gx = D(dRoad, x + e, z) - D(dRoad, x - e, z), gz = D(dRoad, x, z + e) - D(dRoad, x, z - e), l = Math.hypot(gx, gz); return l > 0.6 ? [gx / l, gz / l] : null; };
// may a bed stand here, and is the way past it clear?
function bedOk(x, z, n) {
  if (!pave(x, z) || D(dThing, x, z) < 0.6 || D(dCross, x, z) < 3 || D(dOver, x, z) < 1.5 || D(dWall, x, z) < WAY + WIDE / 2) return false;
  for (let s = WIDE / 2; s <= WIDE / 2 + WAY; s += C) { const k = at(x + n[0] * s, z + n[1] * s); if (k < 0 || M[k] & (ROAD | WALL | THING | LAMP) || !(M[k] & WALK)) return false; }
  return true;
}
const treeOk = (x, z) => D(dCross, x, z) > 5 && D(dJunc, x, z) > 3 && D(dLamp, x, z) > 2.6 && D(dOver, x, z) > 4 && D(dTree, x, z) > 5 && D(dWall, x, z) > 2.6 && Math.hypot(x, z) > SCRAMBLE;

// ---------------------------------------------------------------- the rows, kerb by kerb
const seen = new Uint8Array(N * N), rows = [];
function trace(x, z, sgn) { // along the kerb, KERB inside it
  const out = [];
  for (let g = 0; g < 4000; g++) {
    const n = inward(x, z);
    if (!n) break;
    x += (KERB - D(dRoad, x, z)) * n[0] * 0.6 - n[1] * 0.25 * sgn; z += (KERB - D(dRoad, x, z)) * n[1] * 0.6 + n[0] * 0.25 * sgn;
    const k = at(x, z);
    if (k < 0 || !pave(x, z) || Math.abs(D(dRoad, x, z) - KERB) > 0.5 || (g > 3 && seen[k])) break;
    out.push([x, z]);
    if (g > 6) { const [a, b] = out[g - 6], r = 2; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const q = at(a + i * C, b + j * C); if (q >= 0) seen[q] = 1; } }
  }
  for (const [a, b] of out) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const q = at(a + i * C, b + j * C); if (q >= 0) seen[q] = 1; }
  return out;
}
for (let j = 40; j < N - 40; j += 2) for (let i = 40; i < N - 40; i += 2) {
  const q = j * N + i;
  if (seen[q] || KIND[q] !== 3 || !(M[q] & WALK) || Math.abs(dRoad[q] - KERB) > 0.2) continue;
  const x = (i + 0.5) * C - HALF, z = (j + 0.5) * C - HALF, a = trace(x, z, 1), b = trace(x, z, -1);
  const L = [...b.reverse(), ...a];
  if (L.length > 24 && Math.hypot(x, z) < REACH) rows.push(L);
}

const trees = [], beds = [], yAt = (x, z) => { let y = 0; for (const [a, b] of [[0, 0], [C, 0], [-C, 0], [0, C], [0, -C]]) { const k = at(x + a, z + b); if (k >= 0 && M[k] & WALK && Y[k]) { y = Y[k]; break; } } return y; };
const r2 = (v) => +v.toFixed(2);
const clearOf = (x, z, d) => trees.every((t) => Math.hypot(t[0] - x, t[2] - z) > d);
for (const L of rows) {
  // one kind of tree to a street: 0 zelkova, 1 ginkgo, 2 cherry
  const mid = L[L.length >> 1], near = trees.find((t) => Math.hypot(t[0] - mid[0], t[2] - mid[1]) < 40), kind = near ? near[5] : [0, 1, 0, 2][Math.floor(R() * 4)];
  const ok = L.map(([x, z]) => { const n = inward(x, z); return n && bedOk(x, z, n); });
  let next = R() * 5, run = [];
  const flush = () => {
    // a stretch of kerb with room: beds along it, broken every few metres to let people through to the road
    let i = 0;
    while (i < run.length) {
      const len = Math.round((2 + R() * 3.6) * 4), e = Math.min(run.length - 1, i + len);
      // (a bed is straight: cut short where the kerb bends away from it)
      let q = e;
      while (q > i + 5) { const [ax, az] = run[i], [bx, bz] = run[q], l = Math.hypot(bx - ax, bz - az) || 1; if (run.slice(i, q).every(([x, z]) => Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l < 0.1)) break; q--; }
      const [ax, az] = run[i], [bx, bz] = run[q];
      if (Math.hypot(bx - ax, bz - az) > 1.3 && R() < 0.62) beds.push([r2(ax), r2(yAt(ax, az)), r2(az), r2(bx), r2(yAt(bx, bz)), r2(bz), R() < 0.3 ? 1 : 0]);
      i = q + Math.round((1.6 + R() * 3) * 4);
    }
    run = [];
  };
  L.forEach(([x, z], i) => {
    next -= 0.25;
    if (ok[i]) run.push([x, z]); else flush();
    if (next > 0 || !ok[i] || !treeOk(x, z) || !clearOf(x, z, 7)) return;
    const wall = D(dWall, x, z), slim = wall < 3.6, k = slim ? 1 : kind, h = k === 1 ? 7.5 + R() * 2.5 : 7 + Math.min(2.2, (wall - 3.4) * 0.9) + R() * 0.8;
    trees.push([r2(x), r2(yAt(x, z)), r2(z), r2(h), r2(Math.min(1, (wall + 0.5) / (h * (k === 1 ? 0.24 : 0.46)))), k]);
    next = 8 + R() * 4;
  });
  flush();
}
// the island beside Hachiko, planted from edge to edge, and trees in round seats on the plaza (out of the line from the
// gate to the crossing, and of the statue's face)
const patch = [];
for (let z = 26; z < 56; z += 0.72) for (let x = 0; x < 18; x += 0.72) {
  const px = x + (R() - 0.5) * 0.2, pz = z + (R() - 0.5) * 0.2;
  if ([[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([a, b]) => { const k = at(px + a, pz + b); return k >= 0 && KIND[k] === 4 && !(M[k] & (THING | WALL | LAMP)); })) patch.push([r2(px), r2(yAt(px, pz)), r2(pz)]);
}
for (const [x, z, h, k] of [[10.5, 33.5, 7.5, 2], [8.2, 41, 8, 0]]) if (KIND[at(x, z)] === 4) trees.push([x, r2(yAt(x, z)), z, h, 0.9, k]); else console.log('not on the island', x, z);
const seats = [];
// (each tree's own square of soil lies along its kerb; none where a bed runs under it, nor on the island)
for (const t of trees) {
  const under = beds.some((b) => { const dx = b[3] - b[0], dz = b[5] - b[2], l = dx * dx + dz * dz, s = Math.max(0, Math.min(1, ((t[0] - b[0]) * dx + (t[2] - b[2]) * dz) / l)); return Math.hypot(b[0] + dx * s - t[0], b[2] + dz * s - t[2]) < 0.75; });
  const n = inward(t[0], t[2]);
  if (!under && n && KIND[at(t[0], t[2])] !== 4) t.push(r2(Math.atan2(n[0], -n[1])));
}
for (const [x, z, h, k] of [[21, 21.5, 7.6, 0], [37, 20.8, 7.8, 0], [23.4, 37.5, 7, 2]]) { if (D(dThing, x, z) < 1.4 || D(dWall, x, z) < 2.8 || !pave(x, z)) { console.log('no room on the plaza', x, z); continue; } trees.push([x, r2(yAt(x, z)), z, h, 0.9, k, 9]); seats.push([x, r2(yAt(x, z)), z]); }

const file = (n, a, per) => { const out = []; for (let i = 0; i < a.length; i += per) out.push('  ' + a.slice(i, i + per).map((v) => JSON.stringify(v)).join(', ') + ','); return `export const ${n} = [\n${out.join('\n')}\n];\n`; };
fs.writeFileSync(OUT, `// Made by scripts/plateau/greenery.mjs: don't edit by hand. Metres in the Shibuya zone's own frame (x east, z south).
// trees: [x, y, z, height, crown's width against the usual, kind (0 zelkova, 1 ginkgo, 2 cherry), and
// which way its square of soil lies (9: it stands in a round seat; none: in a bed or on the island)]
${file('TREES', trees, 6)}// hedges in stone-edged beds along the kerb: [x, y, z of one end, x, y, z of the other, 1: flowers along it]
${file('BEDS', beds, 4)}// the island by Hachiko: a bush at each [x, y, z]; and the round seats under the plaza's trees
${file('PATCH', patch, 8)}${file('SEATS', seats, 4)}`);
const c = (a, r) => a.filter((t) => Math.hypot(t[0], t[2]) < r).length;
console.log(`${rows.length} kerbs; ${trees.length} trees (${c(trees, 150)} within 150 m of the Scramble), ${beds.length} beds (${c(beds, 150)}), island ${patch.length}, seats ${seats.length}`);
