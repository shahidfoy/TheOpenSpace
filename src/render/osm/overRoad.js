import * as THREE from 'three';

// WHAT STANDS ROUND A RAISED ROAD, drawn after the real ones and fitted to the road as the game built it:
//   tollGate   the office over an expressway's toll booths. The map has it as any other outline with a height, and it came
//              out as a block of flats on the ground with the road through it (Umeda, Osaka). It stands on the deck: a
//              roof over the lanes on posts, a glass storey, and its folded roof
//   gateTower  Osaka's Gate Tower Building: round, 72 m, with an exit ramp through its fifth to seventh floors in a
//              tube of its own (data/landmarksEast.js)
const C = { stone: [0.30, 0.262, 0.215], pale: [0.50, 0.485, 0.45], glass: [0.045, 0.105, 0.20], glass2: [0.08, 0.17, 0.29], lit: [0.30, 0.36, 0.38], dark: [0.055, 0.045, 0.04], grey: [0.26, 0.265, 0.26], steel: [0.10, 0.11, 0.12], roof: [0.16, 0.21, 0.17] };
export const vary = (i, j) => { const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return s - Math.floor(s); };

export class Bin {
  p = []; n = []; c = [];
  tri(a, b, d, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    if (l < 1e-7) return;
    for (const q of [a, b, d]) { this.p.push(...q); this.n.push(x / l, y / l, z / l); this.c.push(...col); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // a quad seen from both sides
  leaf(a, b, c, d, col) { this.quad(a, b, c, d, col); this.quad(d, c, b, a, col); }
  // a solid between two outlines of the same corners, in plan [x, z] counter-clockwise seen from above, lo and hi: heights
  prism(P, lo, hi, col, top = col) {
    const L = (i) => (typeof lo === 'function' ? lo(P[i]) : lo), H = (i) => (typeof hi === 'function' ? hi(P[i]) : hi), n = P.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([P[i][0], L(i), P[i][1]], [P[j][0], L(j), P[j][1]], [P[j][0], H(j), P[j][1]], [P[i][0], H(i), P[i][1]], col); }
    for (let i = 1; i + 1 < n; i++) { this.tri([P[0][0], H(0), P[0][1]], [P[i][0], H(i), P[i][1]], [P[i + 1][0], H(i + 1), P[i + 1][1]], top); this.tri([P[0][0], L(0), P[0][1]], [P[i + 1][0], L(i + 1), P[i + 1][1]], [P[i][0], L(i), P[i][1]], col); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const inRing = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < ((P[j] - P[i]) * (z - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };

// a tile's raised highways as points every metre: f(x, z, height, along x, along z, half its width, line)
function decks(lines, ground, S, f) {
  for (const L of lines) {
    if (!L.riseY || !/^(motorway|trunk)$/.test(L.cls)) continue;
    const P = L.pts;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l = Math.hypot(ex, ez), n = Math.max(1, Math.ceil(l));
      for (let k = 0; k < n; k++) { const u = k / n, x = P[i] + ex * u, z = P[i + 1] + ez * u, r = L.riseY[i / 2] + (L.riseY[i / 2 + 1] - L.riseY[i / 2]) * u; if (r > 3) f(x, z, r + ground(x / S, z / S), ex / (l || 1), ez / (l || 1), L.hw, L); }
    }
  }
}

// ring: the building's outline [x, z, ...] in tile metres → { base, glow }, or null where no road is up there
export function tollGate(ring, lines, ground, S) {
  let y = -Infinity, ux = 1, uz = 0;
  decks(lines, ground, S, (x, z, h, ax, az) => { if (h > y && inRing(ring, x, z)) { y = h; ux = ax; uz = az; } });
  if (y === -Infinity) return null;
  // the outline as a rectangle along the road
  let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) { const a = ring[i] * ux + ring[i + 1] * uz, c = -ring[i] * uz + ring[i + 1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  // (never narrower than the lanes it stands over: its posts are outside their walls)
  decks(lines, ground, S, (x, z, h, ax, az, hw) => { if (Math.abs(h - y) > 1.5 || !inRing(ring, x, z)) return; const c = -x * uz + z * ux; c0 = Math.min(c0, c - hw - 1); c1 = Math.max(c1, c + hw + 1); });
  const at = (a, c) => [a * ux - c * uz, a * uz + c * ux], B = new Bin(), G = new Bin();
  const box = (A0, A1, C0, C1, lo, hi, col, top) => B.prism([at(A0, C0), at(A0, C1), at(A1, C1), at(A1, C0)], lo, hi, col, top);
  const F = y + 5.6, R = F + 3.3, am = (a0 + a1) / 2;
  for (const a of [a0 + 0.8, am, a1 - 0.8]) for (const c of [c0 + 0.25, c1 - 0.25]) box(a - 0.3, a + 0.3, c - 0.3, c + 0.3, y - 1.2, F, C.grey);
  box(a0 - 1.2, a1 + 1.2, c0 - 0.6, c1 + 0.6, F, F + 0.55, C.pale, C.grey);
  // the glass storey, its panes between posts
  const g0 = a0 + 1, g1 = a1 - 1, h0 = c0 + 0.8, h1 = c1 - 0.8;
  box(g0, g1, h0, h1, F + 0.55, F + 1.15, C.steel);
  const K = [[g0, h0], [g0, h1], [g1, h1], [g1, h0]];
  K.forEach(([a, c], i) => {
    const [b, d] = K[(i + 1) % 4], n = Math.max(2, Math.round(Math.hypot(b - a, d - c) / 1.8));
    for (let k = 0; k < n; k++) {
      const q = (u, h) => { const [X, Z] = at(a + (b - a) * u, c + (d - c) * u); return [X, h, Z]; }, e = 0.05;
      const lit = vary(i, k) < 0.3;
      (lit ? G : B).quad(q((k + e) / n, F + 1.15), q((k + 1 - e) / n, F + 1.15), q((k + 1 - e) / n, R), q((k + e) / n, R), lit ? C.lit : k % 2 ? C.glass : C.glass2);
      B.quad(q((k + 1 - e) / n, F + 1.15), q((k + 1 + e) / n, F + 1.15), q((k + 1 + e) / n, R), q((k + 1 - e) / n, R), C.pale);
    }
  });
  // its roof: level over the middle, folded up to either end and out over the lanes
  const fold = [[a0 - 2.6, 1.7], [a0 + (a1 - a0) * 0.3, 0], [a0 + (a1 - a0) * 0.7, 0], [a1 + 2.6, 1.7]];
  for (let i = 0; i < 3; i++) {
    const [p, u] = fold[i], [q, v] = fold[i + 1], P = [at(p, c0 - 1.1), at(p, c1 + 1.1), at(q, c1 + 1.1), at(q, c0 - 1.1)], h = [u, u, v, v];
    const up = (e) => (w) => R + h[P.indexOf(w)] + e;
    B.prism(P, up(0), up(0.4), C.steel, C.roof);
  }
  return { base: B.geometry(), glow: G.p.length ? G.geometry() : null };
}

// lines: the tile's roads, (cx, cz) the tower's middle in the tile, foot its ground → { base, glow, solid }, or null
// while no raised road passes it
export function gateTower(lines, ground, S, cx, cz, foot) {
  const R = 12, way = [];
  decks(lines, ground, S, (x, z, h, ux, uz, hw, L) => { const d = Math.hypot(x - cx, z - cz); if (d < R + 3) way.push({ x: x - cx, z: z - cz, y: h - foot, ux, uz, hw, L, d }); });
  if (!way.length) return null;
  // (the one that goes nearest its middle, and nothing beside it)
  const mid = way.reduce((a, b) => (b.d < a.d ? b : a)), T = way.filter((q) => q.L === mid.L || (Math.abs(q.y - mid.y) < 1.5 && q.ux * mid.ux + q.uz * mid.uz > 0.7));
  T.sort((a, b) => a.x * mid.ux + a.z * mid.uz - b.x * mid.ux - b.z * mid.uz);
  const w = mid.hw + 1, lo = mid.y - 1.5, hi = mid.y + 5.4, B = new Bin(), G = new Bin();
  const inTube = (x, z) => T.some((q) => Math.abs((x - q.x) * q.ux + (z - q.z) * q.uz) < 0.8 && Math.abs(-(x - q.x) * q.uz + (z - q.z) * q.ux) < w + 0.35);
  const N = 72, dir = Array.from({ length: N + 1 }, (_, i) => [Math.cos((i / N) * Math.PI * 2), Math.sin((i / N) * Math.PI * 2)]);
  // the wall from y0 to y1, open where the road comes through (i: around it; anticlockwise seen from above is -i)
  const wall = (y0, y1, r0, r1, col, bin = B) => {
    for (let i = 0; i < N; i++) {
      const a = dir[i + 1], b = dir[i];
      if (y1 > lo && y0 < hi && inTube((a[0] + b[0]) / 2 * R, (a[1] + b[1]) / 2 * R)) continue;
      const c = typeof col === 'function' ? col(i) : col;
      (c === C.lit ? G : bin).quad([a[0] * r0, y0, a[1] * r0], [b[0] * r0, y0, b[1] * r0], [b[0] * r1, y1, b[1] * r1], [a[0] * r1, y1, a[1] * r1], c);
    }
  };
  // one floor after another: a band of stone, a band of windows set back in it, a sill below and a head above
  const floors = (from, to, n) => {
    const h = (to - from) / n;
    for (let f = 0; f < n; f++) {
      const y = from + f * h, s = y + h * 0.3, e = y + h * 0.78;
      wall(y, s, R, R, C.stone); wall(s, s, R, R - 0.3, C.stone);
      wall(s, e, R - 0.3, R - 0.3, (i) => (vary(i >> 1, f + from) < 0.16 ? C.lit : vary(i >> 1, f * 3 + from) < 0.5 ? C.glass : C.glass2));
      wall(e, e, R - 0.3, R, C.stone); wall(e, y + h, R, R, C.stone);
    }
  };
  wall(-4, 0.4, R, R, C.dark);
  floors(0.4, lo, Math.max(2, Math.round(lo / 3.7)));
  wall(lo, hi, R, R, C.stone);
  floors(hi, 62.6, Math.round((62.6 - hi) / 4.3));
  wall(62.6, 67.2, R + 0.12, R + 0.12, C.pale);
  // its crown: dark, leaning out, a flat rim and the landing pad within it
  wall(67.2, 67.2, R + 0.12, R + 0.5, C.dark); wall(67.2, 71.2, R + 0.5, R + 1.3, C.dark); wall(71.2, 71.9, R + 1.3, R + 1.3, C.steel); wall(71.9, 71.9, R + 1.3, R - 0.6, C.grey);
  const disc = (r, y, col) => { for (let i = 0; i < N; i++) B.tri([0, y, 0], [dir[i + 1][0] * r, y, dir[i + 1][1] * r], [dir[i][0] * r, y, dir[i][1] * r], col); };
  for (let i = 0; i < N; i++) { const a = dir[i], b = dir[i + 1], r = R - 0.6; B.quad([a[0] * r, 70.6, a[1] * r], [b[0] * r, 70.6, b[1] * r], [b[0] * r, 71.9, b[1] * r], [a[0] * r, 71.9, a[1] * r], C.steel); }
  disc(R - 0.6, 70.6, C.grey); disc(5.2, 70.66, C.pale); disc(4.7, 70.7, C.roof);
  // its two cores, across the road from each other: a strip of glass between round piers, the height of the building
  for (const s of [-1, 1]) {
    const nx = -mid.uz * s, nz = mid.ux * s, P = (a, r) => [nx * r - nz * a, nz * r + nx * a];
    for (const a of [-2.7, 2.7]) { const [px, pz] = P(a, R - 0.1), ring = Array.from({ length: 14 }, (_, i) => [px + Math.cos((-i / 7) * Math.PI) * 1.05, pz + Math.sin((-i / 7) * Math.PI) * 1.05]); B.prism(ring, -2, 66.4, C.stone); }
    for (let k = 0; k < 18; k++) { const y0 = 0.4 + k * 3.66, y1 = y0 + 3.5, a = P(1.7, R + 0.55), b = P(-1.7, R + 0.55); B.leaf([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], k % 2 ? C.glass : C.glass2); B.leaf([a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y1 + 0.16, b[1]], [a[0], y1 + 0.16, a[1]], C.steel); }
  }
  // the tube the road runs in: walls and a ceiling right through and a little way out either side, a frame at its mouths
  const inside = T.filter((q) => Math.hypot(q.x, q.z) < R + 2.2), E = (q, c, y) => [q.x - q.uz * c, y, q.z + q.ux * c];
  for (let i = 0; i + 1 < inside.length; i++) {
    const p = inside[i], q = inside[i + 1];
    if (Math.hypot(q.x - p.x, q.z - p.z) > 3 || Math.hypot(q.x - p.x, q.z - p.z) < 0.05) continue;
    for (const c of [-w, w]) { const o = c + Math.sign(c) * 0.35; B.leaf(E(p, c, lo), E(q, c, lo), E(q, c, hi), E(p, c, hi), C.pale); B.leaf(E(p, o, lo), E(q, o, lo), E(q, o, hi + 0.35), E(p, o, hi + 0.35), C.grey); }
    B.leaf(E(p, -w, hi), E(q, -w, hi), E(q, w, hi), E(p, w, hi), C.pale); B.leaf(E(p, -w - 0.35, hi + 0.35), E(q, -w - 0.35, hi + 0.35), E(q, w + 0.35, hi + 0.35), E(p, w + 0.35, hi + 0.35), C.grey);
    B.leaf(E(p, -w - 0.35, lo), E(q, -w - 0.35, lo), E(q, w + 0.35, lo), E(p, w + 0.35, lo), C.grey);
    if (i % 4 === 1) for (const c of [-w * 0.5, w * 0.5]) G.leaf(E(p, c - 0.12, hi - 0.04), E(q, c - 0.12, hi - 0.04), E(q, c + 0.12, hi - 0.04), E(p, c + 0.12, hi - 0.04), [1, 0.97, 0.88]);
  }
  for (const q of [inside[0], inside[inside.length - 1]]) { // (the mouth's edge, between the tube's two skins)
    for (const c of [-w, w]) { const o = c + Math.sign(c) * 0.35; B.leaf(E(q, c, lo), E(q, o, lo), E(q, o, hi + 0.35), E(q, c, hi + 0.35), C.steel); }
    B.leaf(E(q, -w, hi), E(q, w, hi), E(q, w, hi + 0.35), E(q, -w, hi + 0.35), C.steel);
  }
  return { base: B.geometry(), glow: G.geometry(), solid: [[0, 0, R, 0, lo], [0, 0, R, 0, 70.6, hi]] };
}
