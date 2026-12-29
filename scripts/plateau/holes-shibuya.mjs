// node scripts/plateau/holes-shibuya.mjs [folder] [least m²]
// Can you see into a building? Each finished building, footed as the game does it, is looked at from eight sides; wherever
// the nearest face there is one seen from behind, there is a hole in it (the game doesn't draw a face from behind: you
// look right through). Lists the buildings with more than so many square metres of that, and those whose lowest wall hangs in the air
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const DIR = path.resolve(process.argv[2] || fileURLToPath(new URL('../../public/plateau/shibuya', import.meta.url))), LEAST = +(process.argv[3] || 2), SRC = new URL('../../src/render/osm/', import.meta.url);
const worker = fs.readFileSync(new URL('plateauWorker.js', SRC), 'utf8').replace(/\r/g, ''), main = fs.readFileSync(new URL('plateau.js', SRC), 'utf8').replace(/\r/g, '');
const fn = (s, n) => { const a = s.indexOf(`function ${n}(`); return s.slice(a, s.indexOf('\n}\n', a) + 2); };
const method = (n) => { const a = main.indexOf(`\n  ${n}(`) + 3; return main.slice(a, main.indexOf('\n  }\n', a) + 4); };
const take = (s, n) => new Function('MeshoptDecoder', `${fn(s, n)};return ${n}`)(MeshoptDecoder);
const decodeLayer = take(worker, 'decodeLayer'), wallFeet = take(worker, 'wallFeet');
const game = new Function(`return {${method('field')},${method('footing')}}`)();
const chunk = (f) => { const b = zlib.inflateRawSync(fs.readFileSync(path.join(DIR, f))), n = b.readUInt32LE(4); return { head: JSON.parse(b.subarray(8, 8 + n)), body: new Uint8Array(b.subarray(8 + n)) }; };
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8')), g = chunk('ground.bin'), n2 = g.head.n ** 2;
const z = { open: new Map((meta.open || []).map(([i, j, y]) => [i * 65536 + j, y])), ground: { ...g.head, H: new Uint16Array(g.body.slice(0, n2 * 2).buffer), M: g.body.slice(n2 * 2, n2 * 3) } };
for (const c of (meta.rail || '').split(' ').filter(Boolean)) { const [i, j, y] = c.split(',').map(Number); z.open.set(i * 65536 + j, y); }
take(main, 'levelOpenGround')(z.ground);

// (what lines the openings through buildings, tunnels.json: a building's own holes are behind it)
const file = path.join(DIR, 'tunnels.json'), bored = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { of: [], walls: [], ceil: [] };
const lining = new Map(bored.of.map((n) => [n, []]));
for (const c of [...bored.ceil, ...(bored.rest || [])]) lining.get(bored.of[c[10]]).push(c.slice(1, 10));
for (const [, ax, az, bx, bz, l0, l1, h0, h1, , , , of] of bored.walls) lining.get(bored.of[of]).push([ax, l0, az, bx, l1, bz, bx, h1, bz], [ax, l0, az, bx, h1, bz, ax, h0, az]);
const lined = (P, I, name) => { // a building's faces with those
  const L = lining.get(name);
  if (!L?.length) return [P, I];
  const Q = [], J = []; for (const v of I) { J.push(Q.length / 3); Q.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } for (const c of L) { J.push(Q.length / 3, Q.length / 3 + 1, Q.length / 3 + 2); Q.push(...c); }
  return [Float32Array.from(Q), J];
};
const RES = 0.5, rows = [];
function look(P, I, floor) { // floor: under it the walls run on into the ground, and nobody sees in there
  // → { m2, at: the middle of what is seen from behind, from: the side }
  let worst = { m2: 0 };
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2, dx = Math.cos(a), dz = Math.sin(a), n = P.length / 3, U = new Float32Array(n), D = new Float32Array(n), V = new Float32Array(n); // (seen a little from below, as from the street)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const i of new Set(I)) { const x = P[i * 3], y = P[i * 3 + 1], s = P[i * 3 + 2]; D[i] = x * dx + s * dz; U[i] = -x * dz + s * dx; V[i] = y + D[i] * -0.25; u0 = Math.min(u0, U[i]); u1 = Math.max(u1, U[i]); v0 = Math.min(v0, V[i]); v1 = Math.max(v1, V[i]); }
    const w = Math.ceil((u1 - u0) / RES) + 1, h = Math.ceil((v1 - v0) / RES) + 1; if (w * h > 4e6) continue;
    const Z = new Float32Array(w * h).fill(Infinity), B = new Uint8Array(w * h);
    for (let t = 0; t < I.length; t += 3) {
      const [i, j, l] = [I[t], I[t + 1], I[t + 2]], ax = (U[i] - u0) / RES, ay = (V[i] - v0) / RES, bx = (U[j] - u0) / RES, by = (V[j] - v0) / RES, cx = (U[l] - u0) / RES, cy = (V[l] - v0) / RES, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(det) < 1e-4) continue;
      const back = det < 0 ? 1 : 0;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.max(ay, by, cy); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.max(ax, bx, cx); x++) {
        const p = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
        if (p < -1e-3 || q < -1e-3 || p + q > 1.001) continue;
        const d = D[i] + p * (D[j] - D[i]) + q * (D[l] - D[i]), c = y * w + x;
        if (d < Z[c] - 0.05 || (d < Z[c] + 0.05 && !back)) { Z[c] = Math.min(d, Z[c]); B[c] = back; }
      }
    }
    // (only patches: a cell with all four round it too)
    let m = 0, sx = 0, sy = 0, sd = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const c = y * w + x; if (B[c] && v0 + y * RES + 0.25 * Z[c] > floor + 0.3 && B[c - 1] && B[c + 1] && B[c - w] && B[c + w]) { m++; sx += x; sy += y; sd += Z[c]; } }
    const m2 = m * RES * RES;
    if (m2 > worst.m2) { const u = u0 + (sx / m) * RES, d = sd / m, v = v0 + (sy / m) * RES; worst = { m2, at: [d * dx - u * dz, v + 0.25 * d, d * dz + u * dx], from: [-dx, -dz] }; }
  }
  return worst;
}
for (const { file } of meta.chunks) {
  const { head, body } = chunk(file), L = decodeLayer(head.layers.bldg, body, 0), n = L.pos.length / 3, base = Float32Array.from(head.table, (T) => T[4]), span = head.table.map((T) => (T[3] & 128 ? 1 : 0));
  const by = new Map(); for (let t = 0; t < L.idx.length; t += 3) { const b = L.code[L.idx[t]]; let a = by.get(b); if (!a) by.set(b, (a = [])); a.push(L.idx[t], L.idx[t + 1], L.idx[t + 2]); }
  const raw = new Map(); for (const [b, I] of by) raw.set(b, look(...lined(L.pos, I, `${file}:${b}`), base[b]).m2);
  game.footing(z, { pos: L.pos, nrm: L.nrm, idx: L.idx, bid: L.code, feet: wallFeet(L), uv: new Float32Array(n * 2), fac: new Float32Array(n * 4) }, { base, span }, []);
  for (const [b, I] of by) {
    if (meta.gone?.[file]?.includes(b)) continue;
    const r = look(...lined(L.pos, I, `${file}:${b}`), base[b]); let air = Infinity; for (const i of I) air = Math.min(air, L.pos[i * 3 + 1] - game.field(z, L.pos[i * 3], L.pos[i * 3 + 2]));
    if (r.m2 > LEAST || air > 0.3) rows.push([file, b, +r.m2.toFixed(1), +raw.get(b).toFixed(1), (r.at || [0, 0, 0]).map((v) => +v.toFixed(0)).join(','), (r.from || []).map((v) => +v.toFixed(2)).join(','), 'H ' + head.table[b][2], air > 0.3 ? `HANGS ${air.toFixed(1)}` : '']);
  }
}
rows.sort((a, b) => b[2] - a[2]);
console.log(`${rows.length} buildings; file, number, m² open (footed), m² open (as converted), at, seen from`);
for (const r of rows) console.log(r.join('  '));
