import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ShibuyaGreen, Faces } from './shibuyaGreen.js';
import { vehicleModel } from '../drive/vehicleModels.js';

// WHERE THE SURVEY RUNS OUT. At the end of the surveyed expressway its road data stops, and neither the survey nor the map
// has a building or a street on what is left there: thousands of square metres of bare paving (the corner at Shinsen).
// Any such open patch near the place the survey ended is laid out as such corners are in Tokyo: a clipped hedge in a
// stone bed all along its edge with trees behind it, a mesh fence, and inside, a car park with its bays painted, a way in
// from the street, wheel stops and a few parked cars. Nothing here is higher than a tree: no building is made up.
// All of it follows the patch's own outline, worked out from the survey's ground grid, the map's streets and paths and its
// buildings, so nothing of it stands on any of those.
const NEAR_END = 130, LEAST = 900;   // m round the survey's end; m2 of open ground worth laying out
const HEDGE = 2.4, TREE = 4.1, FENCE = 5.2, LOT = 5.5, BAY = 6.2; // m in from the patch's edge
const GATE = 4.2, SEEN = 230;        // half the width of the way in; how far the car park is drawn (m)
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const TAR = lin(0x7b7d82), LOT_TAR = lin(0x6c6e75), PAINT = lin(0xe9e6dc), STONE = lin(0xb4aea4), POST = lin(0x7d8a86), RAIL = lin(0x93a09b);
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

// how far each cell of the n x n grid is from the nearest one that isn't open (m), round corners too
function distances(open, n, cell) {
  const D = new Float32Array(n * n), d = cell * Math.SQRT2;
  for (let k = 0; k < n * n; k++) D[k] = open[k] ? 1e6 : 0;
  const step = (k, q, w) => { if (D[q] + w < D[k]) D[k] = D[q] + w; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    if (!i || !j || i === n - 1 || j === n - 1) { D[k] = Math.min(D[k], cell * 0.5); } // (the zone's edge counts as one)
    if (i) step(k, k - 1, cell); if (j) { step(k, k - n, cell); if (i) step(k, k - n - 1, d); if (i < n - 1) step(k, k - n + 1, d); }
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i;
    if (i < n - 1) step(k, k + 1, cell); if (j < n - 1) { step(k, k + n, cell); if (i < n - 1) step(k, k + n + 1, d); if (i) step(k, k + n - 1, d); }
  }
  // (eased, so its lines run straight past the grid's steps)
  let A = D;
  for (let it = 0; it < 3; it++) { const B = A.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (A[k] > 0) B[k] = (A[k] * 4 + A[k - 1] + A[k + 1] + A[k - n] + A[k + n]) / 8; } A = B; }
  return A;
}

// the lines along which f(i, j) = level over the cells [i0, i1) x [j0, j1), as chains of points
function contour(f, at, level, [i0, j0, i1, j1]) {
  const next = new Map(), key = (p) => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50), from = new Map();
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const Q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [...at(a, b), f(a, b)]);
    for (const T of [[Q[0], Q[1], Q[2]], [Q[0], Q[2], Q[3]]]) {
      const cut = [];
      for (let e = 0; e < 3; e++) {
        const a = T[e], b = T[(e + 1) % 3];
        if ((a[2] >= level) === (b[2] >= level)) continue;
        const t = (level - a[2]) / (b[2] - a[2]);
        cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] >= level]);
      }
      if (cut.length !== 2) continue;
      const [p, q] = cut[0][2] ? cut : [cut[1], cut[0]]; // (the open ground always on the same hand)
      next.set(key(p), [p, q]); from.set(key(q), key(p));
    }
  }
  const out = [];
  while (next.size) {
    let k = next.keys().next().value;
    for (let n = 0; n < 4000 && from.has(k) && next.has(from.get(k)); n++) { k = from.get(k); if (n > 3990) break; }
    const L = [next.get(k)[0]];
    while (next.has(k)) { const [, q] = next.get(k); next.delete(k); L.push(q); k = key(q); }
    if (L.length > 6) out.push(L);
  }
  return out;
}
// a surface of the road shader's own asphalt, as the survey's carriageways are drawn (plateauWorker.js roadAttrs)
function asphalt(p, col, mats, name) {
  const n = p.length / 3, g = new THREE.BufferGeometry(), set = (k, a, w) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)), rep = (v) => Float32Array.from({ length: n * v.length }, (_, i) => v[i % v.length]);
  set('position', p, 3); set('normal', rep([0, 1, 0]), 3); set('color', rep(col), 3);
  set('uv', Float32Array.from({ length: n * 2 }, (_, i) => (i & 1 ? (p[(i >> 1) * 3] + p[(i >> 1) * 3 + 2]) * 0.7071 : 0.5)), 2);
  set('aRd', rep([3, 30, 1, 13]), 4); set('aJn', rep([0, 0]), 2); set('aKind', rep([0]), 1); set('aMg', rep([0, 0]), 2);
  g.computeBoundingSphere(); g.boundingSphere.radius += 5;
  const m = new THREE.Mesh(g, mats.road);
  m.name = name; m.receiveShadow = true; m.renderOrder = 2;
  return m;
}
// a chain walked in steps of len: [x, z, tx, tz] at each
function walked(L, len) {
  const out = []; let acc = 0, last = L[0];
  out.push([L[0][0], L[0][1]]);
  for (let i = 1; i < L.length; i++) {
    let d = Math.hypot(L[i][0] - last[0], L[i][1] - last[1]);
    while (acc + d >= len) { const t = (len - acc) / d; last = [last[0] + (L[i][0] - last[0]) * t, last[1] + (L[i][1] - last[1]) * t]; out.push([last[0], last[1]]); d = Math.hypot(L[i][0] - last[0], L[i][1] - last[1]); acc = 0; }
    acc += d; last = L[i];
  }
  return out;
}
function inRing(x, z, P) { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < ((P[j] - P[i]) * (z - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; }

export class BareGround {
  // z: the zone; layer: the map's tiles; field(x, z): the zone's ground. Returns with this.group empty where there is nothing to do
  constructor(z, layer, field, mats, quality) {
    this.group = new THREE.Group(); this.group.name = 'plateau-bare-ground'; this.solids = [];
    const G = z.ground, { n, cell, half, M } = G, ends = G.wasAt;
    if (!ends?.length) return;
    const ox = z.group.position.x, oz = z.group.position.z, open = new Uint8Array(n * n);
    let i0 = n, j0 = n, i1 = 0, j1 = 0;
    for (const [x, s] of ends) { i0 = Math.min(i0, (x - NEAR_END + half) / cell); i1 = Math.max(i1, (x + NEAR_END + half) / cell); j0 = Math.min(j0, (s - NEAR_END + half) / cell); j1 = Math.max(j1, (s + NEAR_END + half) / cell); }
    const box = [i0, j0, i1, j1].map((v) => Math.max(0, Math.min(n - 1, Math.floor(v)))), X = (i) => -half + (i + 0.5) * cell;
    for (let j = box[1]; j <= box[3]; j++) for (let i = box[0]; i <= box[2]; i++) open[j * n + i] = M[j * n + i] === 0 && !z.express?.at?.(X(i), X(j), 3) ? 1 : 0;
    // what the map has there: its streets with their pavements, its paths, its buildings
    const shut = (x0, z0, x1, z1, hit) => { for (let j = Math.max(box[1], Math.floor((z0 + half) / cell)); j <= Math.min(box[3], Math.floor((z1 + half) / cell)); j++) for (let i = Math.max(box[0], Math.floor((x0 + half) / cell)); i <= Math.min(box[2], Math.floor((x1 + half) / cell)); i++) if (open[j * n + i] && hit(X(i), X(j))) open[j * n + i] = 0; };
    const streets = [];
    for (const t of layer.tiles.values()) {
      if (!t.mesh || !t.roads) continue;
      for (const L of [t.roads, t.paths || []]) for (const r of L) {
        if (r.tunnel === 'tube') continue;
        const P = r.pts, w = r.hw + (r.sw || 0) + (L === t.roads ? 1 : 0.6);
        for (let k = 0; k + 3 < P.length; k += 2) {
          const ax = P[k] - ox, az = P[k + 1] - oz, ex = P[k + 2] - ox - ax, ez = P[k + 3] - oz - az, L2 = ex * ex + ez * ez || 1;
          if (Math.max(ax, ax + ex) < X(box[0]) - 20 || Math.min(ax, ax + ex) > X(box[2]) + 20 || Math.max(az, az + ez) < X(box[1]) - 20 || Math.min(az, az + ez) > X(box[3]) + 20) continue;
          if (L === t.roads && r.cls !== 'motorway') streets.push([ax, az, ex, ez, L2, r]);
          if (r.rise?.some((v) => v > 4)) continue; // (up on a deck: its piers are looked after by the layer)
          shut(Math.min(ax, ax + ex) - w, Math.min(az, az + ez) - w, Math.max(ax, ax + ex) + w, Math.max(az, az + ez) + w, (x, s) => { const u = Math.max(0, Math.min(1, ((x - ax) * ex + (s - az) * ez) / L2)); return Math.hypot(ax + ex * u - x, az + ez * u - s) < w; });
        }
      }
      for (const c of (t.cols ||= layer.buildingCols(t))) shut(c.min.x - ox - 1, c.min.z - oz - 1, c.max.x - ox + 1, c.max.z - oz + 1, (x, s) => [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => inRing(x + a + ox, s + b + oz, c.poly)));
    }
    this.join(z, streets, field, mats, box, X);
    const D = distances(open, n, cell);
    // each patch deep enough to hold something, by itself
    const seen = new Uint8Array(n * n), TREES = [], BEDS = [], PATCH = [];
    this.lots = [];
    for (let k0 = 0; k0 < n * n; k0++) {
      if (seen[k0] || D[k0] < HEDGE + 0.6) continue;
      const q = [k0]; seen[k0] = 1;
      let deep = 0; const b = [n, n, 0, 0], own = new Set(q);
      for (let h = 0; h < q.length; h++) {
        const k = q[h], i = k % n, j = (k - i) / n;
        deep = Math.max(deep, D[k]); b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], j); b[2] = Math.max(b[2], i); b[3] = Math.max(b[3], j);
        for (const p of [k - 1, k + 1, k - n, k + n]) if (!seen[p] && D[p] >= HEDGE + 0.6) { seen[p] = 1; own.add(p); q.push(p); }
      }
      if (q.length * cell * cell < LEAST || deep < 14 || !ends.some(([x, s]) => q.some((k) => Math.hypot(X(k % n) - x, X((k - (k % n)) / n) - s) < NEAR_END))) continue;
      this.lay({ D, n, X, cell, own, box: [b[0] - 3, b[1] - 3, b[2] + 4, b[3] + 4].map((v) => Math.max(0, Math.min(n - 2, v))), field, streets, TREES, BEDS, PATCH, half, mats, quality });
    }
    if (!TREES.length && !BEDS.length) return;
    // (the hedges, trees and their beds: the same as the rest of Shibuya's)
    this.green = new ShibuyaGreen(mats, layer.props.foliage(), quality, { TREES, BEDS, PATCH, SEATS: [] });
    this.group.add(this.green.group);
  }

  // THE STREET THAT ENDS BEFORE THE JUNCTION: the map's streets are left out within 14 m of the survey's paving (surveyCover),
  // and where a street comes in from outside that left it ending in the open, short of the crossing it leads to. Those
  // metres of it are drawn here, on to the survey's own asphalt
  join(z, streets, field, mats, box, X) {
    const { n, cell, half, M, cover } = z.ground, p = [];
    const at = (x, s) => { const i = Math.floor((x + half) / cell), j = Math.floor((s + half) / cell); return i < box[0] || j < box[1] || i > box[2] || j > box[3] ? -1 : j * n + i; };
    for (const [ax, az, ex, ez, L2, r] of streets) {
      if (r.rise?.some((v) => v > 0.3)) continue;
      const L = Math.sqrt(L2), tx = ex / L, tz = ez / L, k = Math.ceil(L), w = r.hw;
      for (let q = 0; q < k; q++) {
        const u0 = (q / k) * L - 0.15, u1 = ((q + 1) / k) * L + 0.15, c = at(ax + (tx * (u0 + u1)) / 2, az + (tz * (u0 + u1)) / 2);
        if (c < 0 || !cover[c] || M[c] & 2) continue;
        if (M[c] & 1 && [-1, 1].every((e) => { const o = at(ax + tx * u0 + tz * w * 0.8 * e, az + tz * u0 - tx * w * 0.8 * e); return o < 0 || M[o] & 1; })) continue; // (the survey's own street)
        const V = (u, o) => { const x = ax + tx * u + tz * o, s = az + tz * u - tx * o; return [x, field(x, s) + 0.09, s]; };
        for (const [o0, o1] of [[-w, 0], [0, w]]) { const a = V(u0, o0), b = V(u1, o0), c2 = V(u1, o1), d = V(u0, o1); p.push(...a, ...b, ...c2, ...a, ...c2, ...d); }
      }
    }
    if (p.length) this.group.add(asphalt(p, TAR, mats, 'bare-ground-street'));
  }

  lay({ D, n, X, cell, own, box, field, streets, TREES, BEDS, PATCH, half, mats, quality }) {
    const id = this.lots.length * 1000 + 7;
    const deepAt = (x, z) => { // how far in from the patch's edge
      const u = (x + half) / cell - 0.5, v = (z + half) / cell - 0.5, i = Math.max(0, Math.min(n - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v))), a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), k = j * n + i;
      if (!own.has(k) && !own.has(k + 1) && !own.has(k + n) && !own.has(k + n + 1)) return 0;
      return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + n] * (1 - a) + D[k + n + 1] * a) * b;
    };
    const f = (i, j) => (own.has(j * n + i) || D[j * n + i] < HEDGE + 0.6 ? D[j * n + i] : 0), at = (i, j) => [X(i), X(j)];
    const lines = (level) => contour(f, at, level, box);
    // the way in: on the stretch of its edge nearest a small street (a main road only if there is no other)
    let gate = null, gd = 1e9;
    for (const L of lines(HEDGE)) for (const [x, z] of walked(L, 3)) for (const [ax, az, ex, ez, L2, r] of streets) {
      const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)), px = ax + ex * u, pz = az + ez * u, d = Math.hypot(px - x, pz - z);
      const cost = d + (r.cls === 'trunk' || r.cls === 'primary' ? 12 : 0) + (r.ramp ? 8 : 0);
      if (d > 45 || cost >= gd || deepAt((x + px) / 2, (z + pz) / 2) > HEDGE + 1) continue;
      gd = cost; gate = { x, z, dx: (px - x) / (d || 1), dz: (pz - z) / (d || 1) };
    }
    const way = (x, z, w = GATE) => { if (!gate) return false; const u = (x - gate.x) * gate.dx + (z - gate.z) * gate.dz; return u > -13 && u < 8 && Math.abs((x - gate.x) * gate.dz - (z - gate.z) * gate.dx) < w; };
    const y = (x, z) => field(x, z);
    // the hedge, in runs that follow the ground
    let s = 0;
    for (const L of lines(HEDGE)) {
      const P = walked(L, 4.8);
      for (let i = 1; i < P.length; i++, s++) {
        const [ax, az] = P[i - 1], [bx, bz] = P[i];
        if (way(ax, az, GATE + 0.6) || way(bx, bz, GATE + 0.6) || way((ax + bx) / 2, (az + bz) / 2, GATE + 0.6) || s % 9 === 8) continue; // (a gap to step through now and then)
        BEDS.push([ax, y(ax, az), az, bx, y(bx, bz), bz, s % 7 === 3 ? 1 : 0]);
      }
    }
    s = 0;
    for (const L of lines(TREE)) for (const [x, z] of walked(L, 8.6)) { s++; if (!way(x, z, GATE + 1.6)) TREES.push([x, y(x, z), z, 6.2 + 2.6 * rnd(id + s, 1), 0.92, rnd(id + s, 2) < 0.62 ? 0 : 2, 0]); }
    // the fence: posts, two rails and a mesh of thin wires you see through
    const F = new Faces(), T = new Faces();
    for (const L of lines(FENCE)) {
      const P = walked(L, 2.4);
      for (let i = 1; i < P.length; i++) {
        const [ax, az] = P[i - 1], [bx, bz] = P[i];
        if (way(ax, az) || way(bx, bz)) continue;
        const ya = y(ax, az), yb = y(bx, bz), l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l;
        const bar = (u0, u1, h0, h1, w, col) => { // (a flat bar, seen from both sides, and its top)
          const p = (u, h, o) => [ax + (bx - ax) * u - tz * o, ya + (yb - ya) * u + h, az + (bz - az) * u + tx * o];
          F.quad(p(u0, h0, w), p(u1, h0, w), p(u1, h1, w), p(u0, h1, w), col); F.quad(p(u1, h0, -w), p(u0, h0, -w), p(u0, h1, -w), p(u1, h1, -w), col);
          F.quad(p(u0, h1, w), p(u1, h1, w), p(u1, h1, -w), p(u0, h1, -w), col);
        };
        bar(0, 0.06 / l, -0.2, 1.24, 0.03, POST); bar(0, 1, 1.14, 1.19, 0.02, RAIL); bar(0, 1, 0.16, 0.2, 0.02, RAIL);
        for (let q = 1; q < 12; q++) bar(q / 12, q / 12 + 0.012 / l, 0.2, 1.14, 0.006, RAIL);
        const o = 0.08;
        this.solids.push({ ring: [ax - tz * o, az + tx * o, bx - tz * o, bz + tx * o, bx + tz * o, bz - tx * o, ax + tz * o, az - tx * o], y0: Math.min(ya, yb) - 0.3, y1: Math.max(ya, yb) + 1.24 });
      }
    }
    // the tarmac, to a clean line inside the fence, and the way in through the hedge
    const UP = 0.05, vert = (x, z, h) => [x, y(x, z) + h, z];
    const tar = [];
    const flat = (poly, h, col) => { for (let i = 1; i + 1 < poly.length; i++) { const a = vert(...poly[0], h), b = vert(...poly[i], h), c = vert(...poly[i + 1], h), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; if (!col) { tar.push(...a, ...(up ? b : c), ...(up ? c : b)); continue; } T.p.push(...a, ...(up ? b : c), ...(up ? c : b)); for (let e = 0; e < 3; e++) { T.n.push(0, 1, 0); T.c.push(...col); } } };
    for (let j = box[1]; j < box[3]; j++) for (let i = box[0]; i < box[2]; i++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      if (q.every(([a, b]) => f(a, b) < LOT)) continue;
      const v = q.map(([a, b]) => [...at(a, b), f(a, b)]);
      for (const t of [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]) {
        const out = [];
        for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if (a[2] >= LOT) out.push([a[0], a[1]]); if ((a[2] >= LOT) !== (b[2] >= LOT)) { const w = (LOT - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]); } }
        if (out.length > 2) flat(out, UP);
      }
    }
    if (gate) for (let u = -9; u < 5; u++) {
      const w = GATE - 0.5, p = (a, b) => [gate.x + gate.dx * a + gate.dz * b, gate.z + gate.dz * a - gate.dx * b];
      if (deepAt(...p(u + 0.5, 0)) < LOT + 0.3) flat([p(u, -w), p(u + 1, -w), p(u + 1, w), p(u, w)], UP);
    }
    // its bays: rows of two, nose to nose, with a lane between them, square to the patch's longest side
    const turn = new Float32Array(36);
    for (const L of lines(LOT)) { const P = walked(L, 3); for (let i = 3; i < P.length; i++) { const dx = P[i][0] - P[i - 3][0], dz = P[i][1] - P[i - 3][1], a = (Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI / 2); turn[Math.floor((a / (Math.PI / 2)) * 36) % 36] += Math.hypot(dx, dz); } }
    let best = 0; for (let i = 0; i < 36; i++) if (turn[i] + turn[(i + 1) % 36] * 0.5 + turn[(i + 35) % 36] * 0.5 > turn[best] + turn[(best + 1) % 36] * 0.5 + turn[(best + 35) % 36] * 0.5) best = i;
    const W = 2.5, LEN = 5, LANE = 6.4;
    const rows = (rot, off) => {
      const c = Math.cos(rot), sn = Math.sin(rot), mx = X((box[0] + box[2]) >> 1), mz = X((box[1] + box[3]) >> 1), R = Math.max(box[2] - box[0], box[3] - box[1]) * cell, pt = (u, v) => [mx + c * u - sn * v, mz + sn * u + c * v], out = [];
      for (let v = -R + off; v < R; v += LEN * 2 + LANE) for (const sd of [0, 1]) for (let u = -R; u < R; u += W) {
        const v0 = v + sd * LEN, P = [pt(u, v0), pt(u + W, v0), pt(u + W, v0 + LEN), pt(u, v0 + LEN)];
        if ([...P, pt(u + W / 2, v0 + LEN / 2), pt(u + W / 2, sd ? v0 + LEN + 3 : v0 - 3)].every(([x, z]) => deepAt(x, z) > BAY && !way(x, z, GATE + 0.8))) out.push({ u, v0, sd, pt, rot });
      }
      return out;
    };
    // (of the ways to set the rows out, the one with the most bays)
    let bays = [];
    const a0 = ((best + 0.5) / 36) * (Math.PI / 2);
    for (const rot of [a0, a0 + Math.PI / 2]) for (let off = 0; off < LEN * 2 + LANE; off += 1.4) { const R = rows(rot, off); if (R.length > bays.length) bays = R; }
    const line = (pt, u0, v0, u1, v1) => { // (a painted line 12 cm wide, in pieces that follow the ground)
      const l = Math.hypot(u1 - u0, v1 - v0), k = Math.max(1, Math.ceil(l / 1.7)), nu = (-(v1 - v0) / l) * 0.06, nv = ((u1 - u0) / l) * 0.06;
      for (let i = 0; i < k; i++) { const a = i / k, b = (i + 1) / k, p = (t, s) => pt(u0 + (u1 - u0) * t + nu * s, v0 + (v1 - v0) * t + nv * s); flat([p(a, -1), p(b, -1), p(b, 1), p(a, 1)], UP + 0.025, PAINT); }
    };
    const done = new Set();
    this.cars ||= [];
    bays.forEach((b, i) => {
      const { u, v0, sd, pt } = b;
      for (const e of [u, u + W]) { const k = Math.round(e * 10) + ',' + Math.round(v0 * 10); if (!done.has(k)) { done.add(k); line(pt, e, v0, e, v0 + LEN); } }
      if (!sd) line(pt, u, v0 + LEN, u + W, v0 + LEN);
      // (its two wheel stops)
      const vs = sd ? v0 + 0.9 : v0 + LEN - 0.9;
      for (const o of [0.45, 1.45]) {
        const c = [pt(u + o, vs - 0.07), pt(u + o + 0.6, vs - 0.07), pt(u + o + 0.6, vs + 0.07), pt(u + o, vs + 0.07)], lo = c.map((p) => vert(...p, UP - 0.02)), hi = c.map((p) => vert(...p, UP + 0.1));
        F.quad(hi[3], hi[2], hi[1], hi[0], STONE); for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; F.quad(lo[e], hi[e], hi[g], lo[g], STONE); }
      }
      if (rnd(id + i, 7) < 0.34) this.cars.push({ at: pt(u + W / 2, v0 + LEN / 2 + (sd ? 0.1 : -0.1)), yaw: -b.rot + (rnd(id + i, 8) < 0.7 ? (sd ? 0 : Math.PI) : sd ? Math.PI : 0), n: id + i });
    });
    const lot = T.mesh(mats.mark, 'bare-ground-bays'), fence = F.mesh(mats.prop, 'bare-ground-fence');
    lot.renderOrder = 3; fence.castShadow = quality !== 'mobile';
    this.group.add(asphalt(tar, LOT_TAR, mats, 'bare-ground-lot'), lot, fence);
    this.lots.push({ lot, fence, bays: bays.length, gate, field, c: lot.geometry.boundingSphere.center });
  }

  update(px, pz, quality) {
    this.green?.update(px, pz);
    for (const L of this.lots || []) {
      const d = Math.hypot(px - L.c.x, pz - L.c.z);
      L.fence.visible = d < SEEN;
      if (d < SEEN - 30 && !L.parked) this.park(L, quality); // (the cars are fetched when you first come near)
      if (L.parked) L.parked.visible = d < SEEN;
    }
  }
  park(L, quality) {
    L.parked = new THREE.Group(); L.parked.name = 'bare-ground-cars'; this.group.add(L.parked);
    const most = quality === 'mobile' || quality === 'low' ? 3 : quality === 'medium' ? 6 : 9, KIND = ['kei', 'sedan', 'minivan', 'suv', 'kei', 'van'];
    // (every so-manieth of them, so they stand about all over it and not in one end)
    const step = Math.max(1, this.cars.length / most);
    const all = this.cars.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step)).slice(0, most).map((C) => this.stand(L, C, KIND[C.n % KIND.length]));
    Promise.all(all).then((cars) => { L.standing = cars.filter(Boolean); this.standing = this.lots.flatMap((q) => q.standing || []); this.weld(L.standing.map((c) => c.g), L.parked); });
  }
  // one of them, for you to drive off in (streetRides.js)
  stand(L, C, type) {
    return vehicleModel(type).then((m) => {
      const S = m.userData.size, hl = (S?.z || 4.2) / 2, hw = Math.min(1, (S?.x || 1.8) / 2), g = new THREE.Group(), [x, z] = C.at, y = L.field(x, z) + 0.05;
      g.add(m); g.position.set(x, y, z); g.rotation.y = C.yaw;
      const c = Math.cos(C.yaw), s = Math.sin(C.yaw);
      const solid = { ring: [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]), y0: y - 0.2, y1: y + 1.4 }; this.solids.push(solid);
      g.updateMatrix(); const it = { g, type, model: m.userData.real, hw, hl, paint: m.userData.rig?.paint?.color.getHex() ?? null, off: () => this.takeOut(L, it, solid) };
      return it;
    }).catch(() => null);
  }
  // (the others are put together again without it)
  takeOut(L, c, solid) {
    L.standing.splice(L.standing.indexOf(c), 1); this.standing.splice(this.standing.indexOf(c), 1); this.solids.splice(this.solids.indexOf(solid), 1);
    for (const m of [...L.parked.children]) { m.removeFromParent(); m.geometry.dispose(); }
    this.weld(L.standing.map((q) => q.g), L.parked);
  }
  // they never move: the parts of all of them that share a material made one shape (a car is some forty parts, and each was
  // drawn by itself, once more for its shadow)
  weld(cars, into) {
    const by = new Map();
    for (const g of cars) {
      g.updateMatrixWorld(true);
      g.traverseVisible((o) => {
        if (!o.isMesh || Array.isArray(o.material) || o.isSkinnedMesh || o.isInstancedMesh) return;
        const M = o.material, A = o.geometry.attributes, names = Object.keys(A).filter((k) => /^(position|normal|uv|color)$/.test(k)).sort();
        const key = [M.type, M.color?.getHex(), M.map?.uuid, M.emissive?.getHex(), M.emissiveMap?.uuid, M.normalMap?.uuid, M.roughnessMap?.uuid, M.transparent, M.opacity, M.metalness, M.roughness, M.side, M.customProgramCacheKey?.toString().length, names, names.map((k) => A[k].itemSize)].join('|');
        const n = new THREE.BufferGeometry(); // (plain numbers: the kits pack theirs, each in its own way)
        for (const k of names) { const S = A[k], v = new Float32Array(S.count * S.itemSize); for (let i = 0; i < S.count; i++) for (let c = 0; c < S.itemSize; c++) v[i * S.itemSize + c] = S.getComponent(i, c); n.setAttribute(k, new THREE.BufferAttribute(v, S.itemSize)); }
        n.setIndex(o.geometry.index ? Array.from(o.geometry.index.array) : Array.from({ length: A.position.count }, (_, i) => i));
        n.applyMatrix4(o.matrixWorld);
        let e = by.get(key); if (!e) by.set(key, (e = { M, shade: false, L: [] }));
        e.L.push(n); e.shade ||= o.castShadow && !M.transparent;
      });
    }
    for (const { M, shade, L } of by.values()) {
      const geo = mergeGeometries(L); if (!geo) continue;
      geo.computeBoundingSphere(); geo.boundingSphere.radius += 5;
      const m = new THREE.Mesh(geo, M); m.castShadow = shade; m.receiveShadow = true; into.add(m);
    }
  }
  solidsNear(x, z, r, visit) {
    this.green?.solidsNear(x, z, r, visit);
    for (const S of this.solids) if (Math.abs(S.ring[0] - x) < r + 6 && Math.abs(S.ring[1] - z) < r + 6) visit(S);
  }
}
