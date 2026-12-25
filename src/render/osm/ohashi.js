import { Bin } from './overRoad.js';

// OHASHI JUNCTION, Tokyo: where the Shuto Expressway's Route 3, high over the street, meets its Central Circular deep
// under it. The ramps between them wind down four loops inside one oval shell of concrete, 175 by 130 m, round an open
// court; its roof climbs from 11 m to 35 m as the loops do, and is a public garden (Meguro Sky Garden). The map has the
// shell as a flat ring ten metres high, and the ramps, which go on in it as tunnels, stopped on its roof.
// x east, z south of its middle; where the ramps come in they have their own mouths (highwayKit.js).
const OUT = [102, 30, 114, 46, 128, 71, 133, 86, 134, 100, 133, 113, 130, 122, 126, 131, 119, 139, 111, 146, 101, 153, 88, 158, 75, 159, 60, 157, 48, 153, 38, 149, 26, 140, -2, 115, -15, 101, -22, 87, -27, 74, -27, 58, -25, 43, -19, 28, -9, 14, 8, 3, 22, 0, 44, -1, 74, 9];
const INN = [18, 28, 7, 35, -1, 46, -4, 58, -2, 71, 1, 86, 7, 98, 15, 108, 27, 119, 38, 126, 62, 134, 74, 135, 86, 133, 95, 128, 102, 121, 106, 114, 109, 105, 109, 97, 107, 85, 103, 71, 96, 58, 85, 45, 75, 34, 61, 28, 47, 24, 34, 24];
const MID = [53, 79], N = 108, LOW = 12, HIGH = 33, TOP = -0.85; // (TOP: the way its high end faces, where the ramps come in)
const C = { con: [0.40, 0.385, 0.35], con2: [0.38, 0.366, 0.334], pale: [0.47, 0.455, 0.42], dark: [0.05, 0.05, 0.055], base: [0.27, 0.262, 0.245], grass: [0.115, 0.2, 0.05], grass2: [0.15, 0.235, 0.065], soil: [0.13, 0.095, 0.06], path: [0.46, 0.41, 0.33], wood: [0.33, 0.21, 0.12], rail: [0.3, 0.31, 0.3], lit: [0.15, 0.12, 0.075] };
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

// how far out an outline is from the middle, at angle a
function reach(P, a) {
  const c = Math.cos(a), s = Math.sin(a); let best = 0;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ax = P[j] - MID[0], az = P[j + 1] - MID[1], ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], d = c * ez - s * ex;
    if (Math.abs(d) < 1e-9) continue;
    const u = (ax * ez - az * ex) / d, t = (ax * s - az * c) / d;
    if (u > 0 && t >= -1e-6 && t <= 1 + 1e-6) best = Math.max(best, u);
  }
  return best;
}

// → { base, glow, solid, plants }
export function ohashiJunction() {
  const B = new Bin(), G = new Bin(), A = (i) => (i / N) * Math.PI * 2, smooth = (P) => { let r = Array.from({ length: N }, (_, i) => reach(P, A(i))); for (let k = 0; k < 2; k++) r = r.map((v, i) => (r[(i + N - 1) % N] + 2 * v + r[(i + 1) % N]) / 4); return r; };
  const ro = smooth(OUT), ri = smooth(INN), h = Array.from({ length: N }, (_, i) => LOW + (HIGH - LOW) * (0.5 + 0.5 * Math.cos(A(i) - TOP)));
  const at = (r, i, y) => { const k = i % N, a = A(k); return [Math.cos(a) * r[k], y, Math.sin(a) * r[k]]; };
  // a point across the roof: u 0 at the court's side .. 1 outside
  const roof = (i, u, up = 0) => { const k = i % N, a = A(k), r = ri[k] + (ro[k] - ri[k]) * u; return [Math.cos(a) * r, h[k] + up, Math.sin(a) * r]; };
  // along a wall: between post i and i + 1, u 0..1, set back by d (into the building)
  const wall = (r, i, u, y, d) => { const p = at(r, i, y), q = at(r, i + 1, y), x = p[0] + (q[0] - p[0]) * u, z = p[2] + (q[2] - p[2]) * u, l = Math.hypot(x, z), s = r === ro ? -d : d; return [x + (x / l) * s, y, z + (z / l) * s]; };
  for (let i = 0; i < N; i++) for (const r of [ro, ri]) {
    const k = (i + 1) % N, flip = r === ri, Q = (a, b, c, d, col, bin = B) => (flip ? bin.quad(a, b, c, d, col) : bin.quad(b, a, d, c, col)); // (from its open side)
    const y0 = -1.5, F = 3.6, tier = 5.4, lo = Math.min(h[i], h[k]) - 1.6, n = Math.max(1, Math.floor((lo - F) / tier)), c = i % 2 ? C.con : C.con2;
    Q(wall(r, i, 0, y0, 0), wall(r, i, 1, y0, 0), wall(r, i, 1, F, 0), wall(r, i, 0, F, 0), C.base);
    // tier on tier of arched bays, deep in the shell
    for (let t = 0; t < n; t++) {
      const a = F + t * tier, b = a + tier, s = a + 0.7, e = b - 0.75, m = e - 1.0, D = flip ? 0.35 : 0.8;
      const O = [[0.14, s], [0.86, s], [0.86, m], [0.72, e - 0.3], [0.5, e], [0.28, e - 0.3], [0.14, m]], V = O.map(([u, y]) => wall(r, i, u, y, 0)), W = O.map(([u, y]) => wall(r, i, u, y, D));
      const P = (u, y) => wall(r, i, u, y, 0);
      Q(P(0, a), P(1, a), P(1, s), P(0, s), c);
      Q(P(0, s), V[0], V[6], P(0, m), c); Q(V[1], P(1, s), P(1, m), V[2], c);
      Q(P(0, m), V[6], V[5], P(0, b), c); Q(V[2], P(1, m), P(1, b), V[3], c);
      Q(P(0, b), V[5], V[4], P(0.5, b), c); Q(V[4], V[3], P(1, b), P(0.5, b), c);
      for (let q = 0; q < 7; q++) { const w = (q + 1) % 7; Q(V[q], V[w], W[w], W[q], q === 0 ? C.pale : C.base); }
      const lit = !flip && rnd(i * 7 + t, 3) < 0.16;
      for (let q = 1; q + 1 < 7; q++) { const T = [W[0], W[q], W[q + 1]]; if (!flip) T.reverse(); (lit ? G : B).tri(T[0], T[1], T[2], lit ? C.lit : C.dark); }
      if (t) { Q(wall(r, i, 0, a - 0.16, -0.14), wall(r, i, 1, a - 0.16, -0.14), wall(r, i, 1, a + 0.16, -0.14), wall(r, i, 0, a + 0.16, -0.14), C.pale); Q(wall(r, i, 0, a + 0.16, -0.14), wall(r, i, 1, a + 0.16, -0.14), wall(r, i, 1, a + 0.16, 0), wall(r, i, 0, a + 0.16, 0), C.pale); }
    }
    // plain above, up to the parapet that climbs with the roof
    const a = F + n * tier, up = 1.15;
    Q(wall(r, i, 0, a, 0), wall(r, i, 1, a, 0), at(r, i + 1, h[k] + up), at(r, i, h[i] + up), c);
    const I = (j) => { const p = at(r, j, 0), l = Math.hypot(p[0], p[2]), s = flip ? 0.4 : -0.4; return [p[0] + (p[0] / l) * s, h[j % N] + up, p[2] + (p[2] / l) * s]; }, p = I(i), q = I(i + 1);
    B.leaf(at(r, i, h[i] + up), at(r, i + 1, h[k] + up), q, p, C.pale);
    B.leaf(p, q, [q[0], q[1] - up, q[2]], [p[0], p[1] - up, p[2]], C.con2);
  }
  // the garden: a path that wanders from one side of the roof to the other, lawn and beds beside it
  const TREES = [], PATCH = [], way = (i) => 0.5 + 0.17 * Math.sin(A(i) * 7) + 0.06 * Math.sin(A(i) * 3 + 1), W = 0.075;
  for (let i = 0; i < N; i++) {
    const p = way(i), q = way(i + 1);
    const S = (u0, v0, u1, v1, col, up = 0) => B.leaf(roof(i, u0, up), roof(i + 1, v0, up), roof(i + 1, v1, up), roof(i, u1, up), col);
    S(0.02, 0.02, 0.13, 0.13, C.soil, 0.12); S(0.13, 0.13, p - W, q - W, i % 6 < 3 ? C.grass : C.grass2, 0.08); S(p - W, q - W, p + W, q + W, i % 12 === 5 ? C.wood : C.path, 0.1);
    S(p + W, q + W, 0.87, 0.87, i % 8 < 4 ? C.grass2 : C.grass, 0.08); S(0.87, 0.87, 0.98, 0.98, C.soil, 0.12);
    // (hedges and shrubs along both parapets, small trees on the lawns)
    for (const u of [0.075, 0.925]) for (let k = 0; k < 2; k++) { const a = roof(i, u + (rnd(i, k + 4) - 0.5) * 0.03), b = roof(i + 1, u), f = (k + rnd(i, k + 9)) / 2; PATCH.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.1, a[2] + (b[2] - a[2]) * f]); }
    if (i % 2 === 0) { const s = rnd(i, 1) < 0.5 ? (0.13 + p - W) / 2 : (0.87 + p + W) / 2, t = roof(i, s); TREES.push([t[0], t[1], t[2], 3.6 + 2.4 * rnd(i, 2), 1.05, (rnd(i, 3) * 3) | 0]); }
    if (i % 3 === 0) { const t = roof(i, p > 0.5 ? 0.3 : 0.7); PATCH.push([t[0], t[1] + 0.05, t[2]]); }
  }
  const solid = [];
  for (let i = 0; i < N; i += 2) {
    const k = (i + 1) % N, a = A(k), rm = (ro[k] + ri[k]) / 2, wide = (2 * Math.PI * 2 * ro[k]) / N + 0.6;
    solid.push([Math.cos(a) * rm, -Math.sin(a) * rm, wide, ro[k] - ri[k], h[k] + 0.1, -6, ((a + Math.PI / 2) * 180) / Math.PI]);
  }
  return { base: B.geometry(), glow: G.p.length ? G.geometry() : null, solid, plants: { TREES, BEDS: [], PATCH, SEATS: [] } };
}
