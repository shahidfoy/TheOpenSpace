import earcut from 'earcut';
import { Bin } from './overRoad.js';
import { ShibuyaGreen } from './shibuyaGreen.js';
import { vegKit, loadVeg } from './vegetation.js';
import { inDeck } from '../../data/trackDecks.js';

// A DECK OVER THE TRACKS (data/trackDecks.js): a slab of pale concrete on columns, its wall over the street, what grows on
// it, and past the street the lattice portals that carry the wires. You can stand on it, and walk in under it
const SLAB = 0.8, WALL = 1.1; // the slab's depth; the wall round it, over its top
const C = { wall: [0.62, 0.61, 0.57], cap: [0.7, 0.69, 0.65], seam: [0.36, 0.35, 0.33], soffit: [0.05, 0.052, 0.056], beam: [0.085, 0.085, 0.09], post: [0.3, 0.3, 0.29], pave: [0.42, 0.33, 0.27], joint: [0.3, 0.235, 0.19], lawn: [0.13, 0.24, 0.06], edge: [0.5, 0.49, 0.45], glass: [0.12, 0.17, 0.2], steel: [0.105, 0.09, 0.08], yellow: [0.72, 0.5, 0.03], black: [0.03, 0.03, 0.035] };
const clip = (R, a, b, c) => { const o = []; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c; if (u <= 0) o.push(p); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };

// a straight bar from a to b, w thick
export function bar(B, a, b, w, col) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, e = d.map((v) => v / l), s = Math.abs(e[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], n = (p) => { const m = Math.hypot(...p) || 1; return p.map((v) => (v / m) * w * 0.5); }, u = n(cr(e, s)), v = n(cr(u, e));
  const at = (o, i, j) => [0, 1, 2].map((k) => o[k] + u[k] * i + v[k] * j), K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) % 4]; B.quad(at(a, ...q), at(a, ...p), at(b, ...p), at(b, ...q), col); }
}

// the deck D over the ground gnd: rail(x, z) → the nearest track's [how far, its rails' height]
export class TrackDeck {
  constructor(D, gnd, base) { this.D = D; this.gnd = gnd; this.high = base + D.high; }
  has(x, z, m = 0) { return inDeck(this.D.ring, x, z, m); }
  top(x, z) { const [a, b] = this.D.land, k = Math.max(0, Math.min(1, (z - a) / (b - a))); return z >= b ? this.high : this.gnd(x, z) + 0.12 + (this.high - this.gnd(x, z) - 0.12) * k; }
  soffit(x, z) { return this.has(x, z, 0.4) ? this.top(x, z) - SLAB : Infinity; }
  *build({ rail, floors, guards }) {
    const { D, gnd } = this, B = new Bin(), R = D.ring, top = (x, z) => this.top(x, z);
    const sheet = (ring, up, col, down = false) => { const T = earcut(ring.flat()); for (let k = 0; k < T.length; k += 3) { const v = [0, 1, 2].map((q) => { const [x, z] = ring[T[k + q]]; return [x, top(x, z) + up, z]; }), n = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]); if ((n > 0) === !down) B.tri(v[0], v[1], v[2], col); else B.tri(v[0], v[2], v[1], col); } };
    // its top and its underside, in strips where it comes down to the ground
    const cuts = [-1e6, ...[0, 0.25, 0.5, 0.75, 1].map((k) => D.land[0] + (D.land[1] - D.land[0]) * k), 1e6];
    for (let i = 0; i + 1 < cuts.length; i++) { const P = clip(clip(R, 0, -1, -cuts[i]), 0, 1, cuts[i + 1]); if (P.length < 3) continue; sheet(P, 0, C.pave); sheet(P, -SLAB, C.soffit, true); }
    yield;
    // paving joints
    const xs = R.map((q) => q[0]), zs = R.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const strip = (a, b, wx, wz) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k < n; k++) { const p = (u) => [a[0] + ((b[0] - a[0]) * u) / n, a[1] + ((b[1] - a[1]) * u) / n], s = p(k), e = p(k + 1); if (![s, e].every((q) => this.has(...q) && !inDeck(D.lawn, ...q) && !inDeck(D.hut, ...q))) continue; const v = (q, g) => [q[0] + wx * g, top(...q) + 0.012, q[1] + wz * g]; B.leaf(v(s, -1), v(e, -1), v(e, 1), v(s, 1), C.joint); } };
    for (let x = x0; x < x1; x += 2) strip([x, z0], [x, z1], 0.025, 0); yield;
    for (let z = z0; z < z1; z += 2) strip([x0, z], [x1, z], 0, 0.025); yield;
    // the wall round it, in panels; over the street it hangs lower
    for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[(i + 1) % R.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), m = Math.max(1, Math.round(l / 3)), sg = inDeck(R, (a[0] + b[0]) / 2 - (dz / l) * 0.3, (a[1] + b[1]) / 2 + (dx / l) * 0.3) ? 1 : -1, nx = (-dz / l) * sg, nz = (dx / l) * sg;
      if (a[1] <= D.land[0] && b[1] <= D.land[0]) continue; // (open to the ground there)
      const drop = i ? SLAB + 0.25 : SLAB + 0.75;
      for (let k = 0; k < m; k++) {
        const p = [a[0] + (dx * k) / m, a[1] + (dz * k) / m], q = [a[0] + (dx * (k + 1)) / m, a[1] + (dz * (k + 1)) / m], tp = top(...p), tq = top(...q), v = ([x, z], y, o) => [x + nx * o, y, z + nz * o];
        B.leaf(v(p, tp - drop, 0), v(q, tq - drop, 0), v(q, tq + WALL, 0), v(p, tp + WALL, 0), C.wall); B.leaf(v(p, tp - drop, 0.25), v(q, tq - drop, 0.25), v(q, tq + WALL, 0.25), v(p, tp + WALL, 0.25), C.wall);
        B.leaf(v(p, tp + WALL, -0.06), v(q, tq + WALL, -0.06), v(q, tq + WALL, 0.31), v(p, tp + WALL, 0.31), C.cap); B.leaf(v(p, tp + WALL, -0.06), v(q, tq + WALL, -0.06), v(q, tq + WALL - 0.14, -0.06), v(p, tp + WALL - 0.14, -0.06), C.cap); B.leaf(v(p, tp - drop, 0), v(q, tq - drop, 0), v(q, tq - drop, 0.25), v(p, tp - drop, 0.25), C.seam);
        const s = [p[0] + (dx / l) * 0.04, p[1] + (dz / l) * 0.04]; B.leaf(v(p, tp - drop, -0.012), v(s, tp - drop, -0.012), v(s, tp + WALL - 0.14, -0.012), v(p, tp + WALL - 0.14, -0.012), C.seam);
        guards.push([p[0] + nx * 0.12, p[1] + nz * 0.12, tp, q[0] + nx * 0.12, q[1] + nz * 0.12, tq]);
        // its other sides are walled up to the slab, where no track goes through
        const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, gp = gnd(...p) - 0.4, gq = gnd(...q) - 0.4;
        if (i && rail(mx, mz)[0] > 3.4 && tp - drop > gp + 0.6) { B.leaf(v(p, gp, 0.02), v(q, gq, 0.02), v(q, tq - drop, 0.02), v(p, tp - drop, 0.02), C.post); if (tp - drop > gp + 2) guards.push([p[0], p[1], gp + 0.4, q[0], q[1], gq + 0.4]); }
      }
      yield;
    }
    // columns between the tracks, in rows square to the street, a beam over each row
    const [A, Z] = R, L = Math.hypot(Z[0] - A[0], Z[1] - A[1]), ux = (Z[0] - A[0]) / L, uz = (Z[1] - A[1]) / L, ix = uz, iz = -ux; // (along the street, and in under the deck)
    const col = (x, z, w) => { const g = gnd(x, z), t = top(x, z) - SLAB, r = rail(x, z), f = Math.min(g, r[0] < 7 ? r[1] - 0.6 : g) - 0.4; if (t - g < 2.4) return; B.prism([[x - ux * w - ix * w, z - uz * w - iz * w], [x - ux * w + ix * w, z - uz * w + iz * w], [x + ux * w + ix * w, z + uz * w + iz * w], [x + ux * w - ix * w, z + uz * w - iz * w]], f, t, C.post); const c = [[-w, -w], [w, w]].map(([p, q]) => [x + ux * p + ix * q, z + uz * p + iz * q]); guards.push([c[0][0], c[0][1], g, c[1][0], c[1][1], g]); };
    for (let d = 1; d < 130; d += 8) {
      let last = -9, from = null, to = null;
      for (let s = -24; s < L + 40; s += 0.4) {
        const x = A[0] + ux * s + ix * d, z = A[1] + uz * s + iz * d; if (!this.has(x, z)) continue; from ??= [x, z]; to = [x, z];
        const [r] = rail(x, z); if (r < 2.5 || s - last < 5) continue; if (!this.has(x - ux * 0.5, z - uz * 0.5)) continue;
        if (!(rail(x + ux * 0.4, z + uz * 0.4)[0] <= r || r > 5)) continue; // (midway between two)
        last = s; col(x, z, 0.38);
      }
      if (from && Math.hypot(to[0] - from[0], to[1] - from[1]) > 4) { const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 6); for (let k = 0; k < n; k++) { const p = (e) => { const x = from[0] + ((to[0] - from[0]) * e) / n, z = from[1] + ((to[1] - from[1]) * e) / n; return [x, top(x, z) - SLAB - 0.22, z]; }; bar(B, p(k), p(k + 1), 0.5, C.beam); } }
      yield;
    }
    // the lawn in its stone edge, and the pale hut of the lifts
    sheet(D.lawn, 0.16, C.lawn);
    for (let i = 0; i < D.lawn.length; i++) { const p = D.lawn[i], q = D.lawn[(i + 1) % D.lawn.length]; bar(B, [p[0], top(...p) + 0.08, p[1]], [q[0], top(...q) + 0.08, q[1]], 0.24, C.edge); }
    { const h = D.hut, y = top(...h[0]), cx = h.reduce((a, q) => a + q[0], 0) / h.length, cz = h.reduce((a, q) => a + q[1], 0) / h.length, big = (k) => h.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]), wind = (P) => (P.reduce((a, q, i) => { const n = P[(i + 1) % P.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0) > 0 ? P.slice().reverse() : P);
      B.prism(wind(h), y - 0.1, y + 0.5, C.wall); B.prism(wind(big(0.97)), y + 0.5, y + 3, C.glass); B.prism(wind(h), y + 3, y + 3.9, C.wall, C.cap); B.prism(wind(big(1.08)), y + 3.9, y + 4.1, C.cap);
      for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length], n = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2); for (let k = 0; k < n; k++) { const x = p[0] + ((q[0] - p[0]) * k) / n, z = p[1] + ((q[1] - p[1]) * k) / n; bar(B, [cx + (x - cx) * 0.985, y + 0.5, cz + (z - cz) * 0.985], [cx + (x - cx) * 0.985, y + 3, cz + (z - cz) * 0.985], 0.12, C.wall); } guards.push([p[0], p[1], y, q[0], q[1], y]); } }
    // what you stand on: strips of it from the street to where it meets the ground
    { const n = Math.ceil((z1 - z0) / 4), mx = (x0 + x1) / 2, F = Array.from({ length: n + 1 }, (_, k) => ({ x: mx, z: z0 + ((z1 - z0) * k) / n, s: k * 4 }));
      floors.push({ P: F, N: F.map(() => [-1, 0]), y: F.map((q) => (q.z >= D.land[1] ? this.high : top(q.x, q.z))), lo: x0 - mx - 1, hi: x1 - mx + 1, plat: true, under: false, ring: R.flat() }); }
    this.bin = B;
    this.plants = { TREES: D.trees.map(([x, z, h, w, k]) => [x, top(x, z), z, h, w, k, null]), BEDS: D.hedges.flatMap(([ax, az, bx, bz]) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 9)); return Array.from({ length: n }, (_, k) => { const p = (e) => { const x = ax + ((bx - ax) * e) / n, z = az + ((bz - az) * e) / n; return [x, top(x, z), z]; }; return [...p(k), ...p(k + 1), 0]; }); }), PATCH: [], SEATS: [] };
  }
  // the plants, once their shapes have come in
  grow(mats, leaves, quality, g) { loadVeg(); if (this.green || !vegKit()) return; this.green = new ShibuyaGreen(mats, leaves, quality, this.plants); g.add(this.green.group); }
  dispose() { this.green?.trees?.dispose(); this.green?.low?.dispose(); this.green = null; }
}

// a lattice portal over the tracks at p [x, z], across them along n, from a to b (m from p); y: the rails' height
export function portal(B, p, n, a, b, y, gnd) {
  const at = (o, h, f = 0) => [p[0] + n[0] * o + n[1] * f, y + h, p[1] + n[1] * o - n[0] * f], LO = 6.3, HI = 7.3, m = Math.max(2, Math.round((b - a) / 1.2));
  for (const f of [-0.22, 0.22]) {
    bar(B, at(a, LO, f), at(b, LO, f), 0.09, C.steel); bar(B, at(a, HI, f), at(b, HI, f), 0.09, C.steel);
    for (let k = 0; k < m; k++) { const o = a + ((b - a) * k) / m, e = a + ((b - a) * (k + 1)) / m; bar(B, at(o, k % 2 ? LO : HI, f), at(e, k % 2 ? HI : LO, f), 0.055, C.steel); }
  }
  for (const o of [a, b]) {
    const q = at(o, 0), foot = gnd(q[0], q[2]) - y - 0.3, N = Math.round((HI + 0.4 - foot) / 0.75);
    for (const f of [-0.26, 0.26]) for (const e of [-0.18, 0.18]) bar(B, at(o + e, foot, f), at(o + e, HI + 0.4, f), 0.08, C.steel);
    for (let k = 0; k < N; k++) { const h0 = foot + ((HI + 0.4 - foot) * k) / N, h1 = foot + ((HI + 0.4 - foot) * (k + 1)) / N, s = k % 2 ? 1 : -1; for (const e of [-0.18, 0.18]) bar(B, at(o + e, h0, 0.26 * s), at(o + e, h1, -0.26 * s), 0.05, C.steel); }
  }
}
// a length of the yellow and black railing by a crossing's gates, from a to b on the ground
export function stripes(B, a, b, y) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.3)), at = (s, h) => [a[0] + ((b[0] - a[0]) * s) / l, y(a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l) + h, a[1] + ((b[1] - a[1]) * s) / l];
  for (let k = 0; k <= n; k++) for (let q = 0; q < 4; q++) bar(B, at((l * k) / n, q * 0.27 - (q ? 0 : 0.1)), at((l * k) / n, (q + 1) * 0.27), 0.12, q % 2 ? C.black : C.yellow);
  for (const h of [0.5, 0.95]) { const m = Math.ceil(l / 0.3); for (let k = 0; k < m; k++) bar(B, at((l * k) / m, h), at((l * (k + 1)) / m, h), 0.07, k % 2 ? C.black : C.yellow); }
}
