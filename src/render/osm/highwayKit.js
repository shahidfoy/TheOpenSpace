import * as THREE from 'three';
import { Bin } from './overRoad.js';

// WHAT STANDS ALONG A HIGHWAY, for one tile, fitted to its roads as they were placed (rd.lines' riseY; highway.js has
// their edges): a tunnel's mouth where one goes underground, crash cushions where two part, lamps and sound walls on
// the decks, and the overhead signs before an exit.
const C = { grass: [0.12, 0.17, 0.06], reflect: [0.8, 0.5, 0.08], wall: [0.36, 0.35, 0.33], pale: [0.47, 0.455, 0.42], cap: [0.3, 0.3, 0.29], tile: [0.42, 0.41, 0.37], dim: [0.12, 0.115, 0.105], dark: [0.022, 0.021, 0.022], black: [0.004, 0.004, 0.005], steel: [0.2, 0.21, 0.22], amber: [0.62, 0.36, 0.05], panel: [0.33, 0.37, 0.36], light: [1, 0.86, 0.62], lamp: [1, 0.9, 0.74], post: [0.27, 0.28, 0.28] };
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

// a tile's kit, a little at a time → { base, glow, signs: geometry with uv or null, texts }
export function* highwayKit(rd, S, ground, region, dense, out = null) {
  const B = new Bin(), G = new Bin(), solid = [], signs = [];
  const at = (L, i) => ground(L.pts[i * 2] / S, L.pts[i * 2 + 1] / S) + (L.riseY ? L.riseY[i] : 0) + 0.12;
  // ---- the tunnels' mouths
  for (const m of rd.mouths || []) {
    const L = rd.lines[m.line];
    if (!L || out?.(m.x, m.z)) continue;
    const i = m.e ? L.pts.length / 2 - 1 : 0, y = at(L, i), up = L.riseY ? L.riseY[i] : 0, w = m.hw + 0.75, dx = m.dx, dz = m.dz;
    let len = 0; for (let j = i; m.e ? j > 0 : j < L.pts.length / 2 - 1; j += m.e ? -1 : 1) { const q = j + (m.e ? -1 : 1); len += Math.hypot(L.pts[j * 2] - L.pts[q * 2], L.pts[j * 2 + 1] - L.pts[q * 2 + 1]); if (len > 12) break; }
    const low = up <= 2, back = Math.min(8, len * 0.6), F = -back, E = low ? 5.5 : 2.5; // (from where its front stands to past the line's end)
    // (its floor follows the road down to there)
    const P = (a, c, h) => [m.x + dx * a - dz * c, h, m.z + dz * a + dx * c];
    // (a road passing over it: all of it stays under that deck, or its headwall stood across the lanes up there)
    let deck = Infinity;
    for (const M of rd.lines) {
      if (M === L || /rail|transit|path|track/.test(M.cls)) continue;
      for (let j = 0; j + 1 < M.pts.length / 2; j++) {
        const ax = M.pts[j * 2], az = M.pts[j * 2 + 1], ex = M.pts[j * 2 + 2] - ax, ez = M.pts[j * 2 + 3] - az;
        if (Math.min(ax, ax + ex) > m.x + 40 || Math.max(ax, ax + ex) < m.x - 40 || Math.min(az, az + ez) > m.z + 40 || Math.max(az, az + ez) < m.z - 40) continue;
        const l2 = ex * ex + ez * ez || 1, r = Math.max(M.hw, M.edge ? Math.max(M.edge[j * 2], -M.edge[j * 2 + 1]) : 0) + 0.8;
        for (const a of [F - 0.5, (F + E) / 2, E]) for (const c of [-w - 1.2, -w / 2, 0, w / 2, w + 1.2]) {
          const q = P(a, c, 0), u = Math.max(0, Math.min(1, ((q[0] - ax) * ex + (q[2] - az) * ez) / l2));
          if (Math.hypot(ax + ex * u - q[0], az + ez * u - q[2]) > r) continue;
          const h = at(M, j) + (at(M, j + 1) - at(M, j)) * u;
          if (h > y + 3) deck = Math.min(deck, h);
        }
      }
    }
    const H = Math.min(y + 5, Math.max(y + 2.6, deck - 1.1)), T = Math.min(H + 0.7, deck - 0.3);
    // (a road may pass under it: then it stands on the deck alone)
    let under = false;
    if (up > 2) for (const M of rd.lines) { if (M === L || /rail|path|track/.test(M.cls)) continue; for (let j = 0; j + 1 < M.pts.length / 2 && !under; j++) { const ax = M.pts[j * 2], az = M.pts[j * 2 + 1], ex = M.pts[j * 2 + 2] - ax, ez = M.pts[j * 2 + 3] - az, l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((m.x - ax) * ex + (m.z - az) * ez) / l2)); if (Math.hypot(ax + ex * u - m.x, az + ez * u - m.z) < M.hw + w + 1 && (M.riseY ? M.riseY[j] : 0) < up - 2) under = true; } if (under) break; }
    const foot = y - 1.2, legs = up > 2 && !under;
    const quad = (a, b, c, d, col, bin = B) => bin.leaf(a, b, c, d, col);
    // (down on the ground its roof goes over into a bank behind the headwall and runs out: a box stood in the street)
    const kx = low ? -1.5 : E - 0.5, In = low ? 1.8 : E, top = (a) => (low && a > kx ? T + ((y + 0.05 - T) * (a - kx)) / (E - kx) : T), ceil = (a) => Math.min(H, top(a) - 0.4);
    for (const s of [-1, 1]) {
      const c = w * s, o = (w + 0.55) * s;
      quad(P(F, o, foot), P(kx, o, foot), P(kx, o, T), P(F, o, T), C.wall); quad(P(kx, o, foot), P(E, o, foot), P(E, o, top(E)), P(kx, o, T), C.wall); // outside
      // inside: tiled, fading into the dark
      const K = [[F, C.tile], [F + back * 0.3, C.dim], [F + back * 0.65, C.dark], [In, null]];
      for (let k = 0; k < 3; k++) quad(P(K[k][0], c, y - 0.4), P(K[k + 1][0], c, y - 0.4), P(K[k + 1][0], c, ceil(K[k + 1][0])), P(K[k][0], c, ceil(K[k][0])), K[k][1]);
      quad(P(F, c, foot), P(F, o, foot), P(F, o, H), P(F, c, H), C.pale); // the front's jambs
      for (let k = 0; k < 4; k++) if (F + 1.5 + k * back * 0.26 < kx) quad(P(F + 0.4 + k * back * 0.26, c * 0.55 - 0.22, H - 0.05), P(F + 1.5 + k * back * 0.26, c * 0.55 - 0.22, H - 0.05), P(F + 1.5 + k * back * 0.26, c * 0.55 + 0.22, H - 0.05), P(F + 0.4 + k * back * 0.26, c * 0.55 + 0.22, H - 0.05), C.light, G);
    }
    quad(P(F, -w, H), P(kx, -w, H), P(kx, w, H), P(F, w, H), C.dark); quad(P(kx, -w, H), P(In, -w, ceil(In)), P(In, w, ceil(In)), P(kx, w, H), C.black); // ceiling
    const g0 = low && !dense ? C.grass : C.cap, W = w + 0.55;
    quad(P(F, -W, T), P(kx, -W, T), P(kx, W, T), P(F, W, T), g0); quad(P(kx, -W, T), P(E, -W, top(E)), P(E, W, top(E)), P(kx, W, T), g0);
    const road = (d) => { let r = 0; for (let j = i; m.e ? j > 0 : j < L.pts.length / 2 - 1; j += m.e ? -1 : 1) { const q = j + (m.e ? -1 : 1), l = Math.hypot(L.pts[j * 2] - L.pts[q * 2], L.pts[j * 2 + 1] - L.pts[q * 2 + 1]); if (r + l >= d) return at(L, j) + ((at(L, q) - at(L, j)) * (d - r)) / (l || 1); r += l; } return y; }; // (its height d m before the end)
    for (const [a, b] of [[F + back * 0.62, F + back * 0.81], [F + back * 0.81, 0], [0, In]]) { const p = road(Math.max(0, -a)) + 0.16, q = road(Math.max(0, -b)) + 0.16; quad(P(a, -w, p), P(b, -w, q), P(b, w, q), P(a, w, p), C.black); } // the road, out of the light
    quad(P(In, -w, y - 0.4), P(In, w, y - 0.4), P(In, w, ceil(In)), P(In, -w, ceil(In)), C.black);
    if (!low && !m.run) quad(P(E + 0.05, -W, foot), P(E + 0.05, W, foot), P(E + 0.05, W, T), P(E + 0.05, -W, T), C.wall);
    if (m.run) { // (into the side of a building: closed all round, on along its way until it is behind the wall)
      const R = m.run, X = [[P(E, 0, 0), dx, dz]]; let d = 0;
      for (let j = 1; j < R.length; j++) { const l = Math.hypot(R[j][0] - R[j - 1][0], R[j][1] - R[j - 1][1]), n = R[Math.min(R.length - 1, j + 1)], q = Math.hypot(n[0] - R[j - 1][0], n[1] - R[j - 1][1]) || 1; d += l; if (d > E + 1) X.push([[R[j][0], 0, R[j][1]], (n[0] - R[j - 1][0]) / q, (n[1] - R[j - 1][1]) / q]); }
      const Q = (j, c, h) => [X[j][0][0] - X[j][2] * c, h, X[j][0][2] + X[j][1] * c];
      for (let j = 0; j + 1 < X.length; j++) {
        for (const s of [-1, 1]) {
          const o = W * s, r = (W + 0.3) * s;
          quad(Q(j, o, foot), Q(j + 1, o, foot), Q(j + 1, o, T), Q(j, o, T), C.wall);
          quad(Q(j, r, T - 0.35), Q(j + 1, r, T - 0.35), Q(j + 1, r, T + 0.12), Q(j, r, T + 0.12), C.cap); quad(Q(j, o, T - 0.35), Q(j + 1, o, T - 0.35), Q(j + 1, r, T - 0.35), Q(j, r, T - 0.35), C.cap); quad(Q(j, o, T + 0.12), Q(j + 1, o, T + 0.12), Q(j + 1, r, T + 0.12), Q(j, r, T + 0.12), C.cap);
        }
        quad(Q(j, -W, T), Q(j + 1, -W, T), Q(j + 1, W, T), Q(j, W, T), g0); quad(Q(j, -W, foot), Q(j + 1, -W, foot), Q(j + 1, W, foot), Q(j, W, foot), C.wall);
      }
    }
    // the headwall over it, a coping along its top
    const box = (a0, a1, c0, c1, lo, hi, col) => { const q = [P(a0, c0, 0), P(a0, c1, 0), P(a1, c1, 0), P(a1, c0, 0)].map((v) => [v[0], v[2]]); B.prism(q, lo, hi, col); };
    const top1 = Math.min(H + 1.9, deck - 0.5); box(F - 0.35, F + 0.35, -w - 1.1, w + 1.1, H, top1, C.pale); if (top1 + 0.3 < deck) box(F - 0.5, F + 0.5, -w - 1.25, w + 1.25, top1, top1 + 0.3 > deck - 0.2 ? deck - 0.2 : top1 + 0.3, C.cap);
    for (const s of [-1, 1]) box(F - 0.35, F + 0.35, s * (w + (s > 0 ? 0 : 1.1)), s * (w + (s > 0 ? 1.1 : 0)), foot, H, C.pale);
    if (up > 2) quad(P(F, -w - 0.55, foot), P(E, -w - 0.55, foot), P(E, w + 0.55, foot), P(F, w + 0.55, foot), C.wall); // its floor, from below
    if (legs) { box(F + 1, F + 2.2, -w * 0.5, w * 0.5, y - up - 1, foot, C.wall); box(E - 1.6, E - 0.4, -w * 0.5, w * 0.5, y - up - 1, foot, C.wall); } // (up in the air it stands on two piers)
    for (const s of [-1, 1]) { // ribs down its sides, a band along their top
      for (let a = F + 1.9; a < (low ? kx : E - 0.3); a += 2.3) box(a - 0.18, a + 0.18, s > 0 ? w + 0.5 : -w - 0.8, s > 0 ? w + 0.8 : -w - 0.5, foot, T - 0.35, C.pale);
      box(F + 0.3, low ? kx : E, s > 0 ? w + 0.5 : -w - 0.85, s > 0 ? w + 0.85 : -w - 0.5, T - 0.35, T + 0.12, C.cap);
    }
    solid.push({ x: m.x, z: m.z, dx, dz, w: w + 0.5, a: F + back * 0.75, b: E + 1, lo: y - 0.5, hi: T });
    yield;
  }
  // ---- crash cushions, one to a nose
  const N = [];
  for (const [x, z, tx, tz, li, i] of rd.noses || []) {
    const L = rd.lines[li], y = at(L, i), o = N.find((q) => Math.hypot(q.x / q.n - x, q.z / q.n - z) < 4 && Math.abs(q.y - y) < 2);
    if (o) { o.x += x; o.z += z; o.n++; o.tx += tx; o.tz += tz; } else N.push({ x, z, tx, tz, y, n: 1, up: L.riseY ? L.riseY[i] : 0 });
  }
  for (const q of N) {
    if (q.x < 0 || q.z < 0 || q.x > S * q.n || q.z > S * q.n || out?.(q.x / q.n, q.z / q.n)) continue;
    const l = Math.hypot(q.tx, q.tz) || 1, tx = q.tx / l, tz = q.tz / l, X = q.x / q.n, Z = q.z / q.n;
    const P = (a, c) => [X + tx * a - tz * c, Z + tz * a + tx * c];
    const box = (a0, a1, w0, w1, lo, hi, col) => B.prism([P(a0, -w0), P(a0, w0), P(a1, w1), P(a1, -w1)], q.y + lo, q.y + hi, col);
    for (let k = 0; k < 4; k++) box(0.1 + k * 0.62, 0.62 + k * 0.62, 0.46 - k * 0.04, 0.43 - k * 0.04, 0.02, 0.82, C.steel);
    box(2.6, 2.95, 0.32, 0.22, 0.02, 0.86, C.amber);
    yield;
  }
  // ---- on the decks: lamps at the outer edge, and sound walls in Asia's and Europe's cities
  let work = 0;
  // the highways by 32 m squares: does (x, z), y m up, lie in the lanes, on the shoulder or in the painted wedge of one?
  rd.lampAt = null;
  const G32 = new Map();
  rd.lines.forEach((L, li) => {
    if (/rail|transit|path|track/.test(L.cls)) return; // (any road: a street's bridge can come down beside a slip road)
    for (let i = 0; i + 3 < L.pts.length; i += 2) {
      const [ax, az, bx, bz] = L.pts.slice(i, i + 4), M = 16;
      for (let a = Math.floor((Math.min(ax, bx) - M) / 32); a <= (Math.max(ax, bx) + M) / 32; a++) for (let b = Math.floor((Math.min(az, bz) - M) / 32); b <= (Math.max(az, bz) + M) / 32; b++) { const c = a * 4096 + b, g = G32.get(c); if (g) g.push(li, i / 2); else G32.set(c, [li, i / 2]); }
    }
  });
  const inRoad = (x, z, y) => {
    const g = G32.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) || [];
    for (let j = 0; j < g.length; j += 2) {
      const L = rd.lines[g[j]], i = g[j + 1], P = L.pts, ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, l = Math.hypot(ex, ez);
      if (l < 0.02) continue;
      const u = ((x - ax) * ex + (z - az) * ez) / (l * l), o = ((z - az) * ex - (x - ax) * ez) / l;
      if (u < -0.02 || u > 1.02) continue;
      const E = (k) => (L.edge ? L.edge[i * 2 + k] + (L.edge[i * 2 + 2 + k] - L.edge[i * 2 + k]) * u : k ? -L.hw : L.hw);
      if (o < E(0) + 0.1 && o > E(1) - 0.1 && Math.abs(at(L, i) + (at(L, i + 1) - at(L, i)) * u - y) < 4.5) return true;
    }
    return false;
  };
  const lamps = function* (L, run) { // every 40 m or so on its barrier, where that stands whole for some metres either way and no other road lies there
    const P = L.pts, n = run.length;
    for (let k = 1; k * 40 < run[n - 1]; k++) { if ((++work & 7) === 0) yield; tries: for (const by of [0, 6, -6, 12, -12]) {
      const d = k * 40 + by;
      let i = 0; while (i + 2 < n && run[i + 1] < d) i++;
      const l = run[i + 1] - run[i], u = (d - run[i]) / l, ax = P[i * 2], az = P[i * 2 + 1], a = (P[i * 2 + 2] - ax) / l, b = (P[i * 2 + 3] - az) / l;
      if (l < 0.02 || u < 0 || u > 1 || Math.min(L.riseY[i], L.riseY[i + 1]) <= 1.5) continue;
      for (const s of [1, -1]) {
        const c = s > 0 ? 0 : 1; let whole = true;
        for (let j = i; j >= 0 && whole; j--) { whole = L.wall[j * 2 + c] === 1; if (d - run[j] > 5) break; }
        for (let j = i + 1; j < n && whole; j++) { whole = L.wall[j * 2 + c] === 1; if (run[j] - d > 5) break; }
        if (!whole) continue;
        const e = L.edge[i * 2 + c] + (L.edge[i * 2 + 2 + c] - L.edge[i * 2 + c]) * u + s * 0.22, x = ax + a * l * u - b * e, z = az + b * l * u + a * e, y = at(L, i) + (at(L, i + 1) - at(L, i)) * u;
        if (x < 0 || z < 0 || x > S || z > S || out?.(x, z) || inRoad(x, z, y)) continue;
        const V = (o, t, h) => [x - b * o * s + a * t, y + h, z + a * o * s + b * t];
        for (let q = 0; q < 4; q++) { const [o0, t0, o1, t1] = [[-0.09, -0.09, 0.09, -0.09], [0.09, -0.09, 0.09, 0.09], [0.09, 0.09, -0.09, 0.09], [-0.09, 0.09, -0.09, -0.09]][q]; B.leaf(V(o0, t0, 1), V(o1, t1, 1), V(o1 * 0.6, t1 * 0.6, 9), V(o0 * 0.6, t0 * 0.6, 9), C.post); }
        B.leaf(V(0, -0.05, 8.9), V(0, 0.05, 8.9), V(-2.4, 0.05, 9.5), V(-2.4, -0.05, 9.5), C.post);
        B.leaf(V(-1.7, -0.16, 9.42), V(-1.7, 0.16, 9.42), V(-2.9, 0.16, 9.62), V(-2.9, -0.16, 9.62), C.post);
        G.quad(V(-1.8, -0.12, 9.38), V(-1.8, 0.12, 9.38), V(-2.8, 0.12, 9.55), V(-2.8, -0.12, 9.55), C.lamp); G.quad(V(-2.8, -0.12, 9.55), V(-2.8, 0.12, 9.55), V(-1.8, 0.12, 9.38), V(-1.8, -0.12, 9.38), C.lamp);
        (rd.lampAt ||= []).push(x, y, z);
        break tries;
      }
    } }
  };
  for (let li = 0; li < rd.lines.length; li++) {
    const L = rd.lines[li];
    if (!L.edge || !L.wall || !L.riseY) continue;
    const P = L.pts, n = P.length / 2, run = [0];
    for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]));
    yield* lamps(L, run);
    let d = 0;
    for (let i = 0; i + 1 < n; i++) {
      const ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, l = Math.hypot(ex, ez);
      if (l < 0.02) continue;
      const nx = -ez / l, nz = ex / l, y0 = at(L, i), y1 = at(L, i + 1), high = Math.min(L.riseY[i], L.riseY[i + 1]) > 1.5, inn = ax > 0 && az > 0 && ax < S && az < S && !out?.(ax, az);
      if (high && inn) {
        if ((++work & 31) === 0) yield;
        const q = (u, o, h) => [ax + ex * u + nx * o, y0 + (y1 - y0) * u + h, az + ez * u + nz * o];
        // (reflectors on the barrier's coping, every 24 m)
        for (const s of [1, -1]) for (let k = Math.ceil(d / 24), c = s > 0 ? 0 : 1; k * 24 < d + l; k++) {
          if (L.wall[i * 2 + c] !== 1 || L.wall[i * 2 + 2 + c] !== 1) continue;
          const u = (k * 24 - d) / l, o = L.edge[i * 2 + c] + (L.edge[i * 2 + 2 + c] - L.edge[i * 2 + c]) * u + s * 0.2;
          B.leaf(q(u, o - 0.06, 1.05), q(u, o + 0.06, 1.05), q(u, o + 0.06, 1.24), q(u, o - 0.06, 1.24), C.reflect);
        }
        if (dense && (region.asia || region.eu)) for (const s of [1, -1]) {
          const k = s > 0 ? 0 : 1, mid = d + l / 2;
          if (L.wall[i * 2 + k] !== 1 || L.wall[i * 2 + 2 + k] !== 1 || hash(Math.floor(mid / 220) + li * 7, k) > 0.42) continue;
          const o0 = L.edge[i * 2 + k] + s * 0.2, o1 = L.edge[i * 2 + 2 + k] + s * 0.2;
          B.leaf(q(0, o0, 1), q(1, o1, 1), q(1, o1, 2.7), q(0, o0, 2.7), C.panel);
          for (let j = Math.ceil(d / 4); j * 4 < d + l; j++) { const u = (j * 4 - d) / l, o = o0 + (o1 - o0) * u - s * 0.05, w = 0.07 / l; B.leaf(q(u - w, o, 1), q(u + w, o, 1), q(u + w, o, 2.8), q(u - w, o, 2.8), C.post); }
        }
      }
      d += l;
    }
  }
  // ---- the signs before an exit: a gantry over the way, its panels green or blue as the country has them
  for (const s of rd.exits || []) {
    const L = rd.lines[s.line];
    if (!L || signs.length >= 24 || out?.(s.x, s.z)) continue;
    const y = at(L, s.i), X = s.x, Z = s.z, tx = s.tx, tz = s.tz, P = (a, c, h) => [X + tx * a - tz * c, y + h, Z + tz * a + tx * c], lo = s.lo - 0.6, hi = s.hi + 0.6;
    const post = (c) => B.prism([[-0.17, -0.17], [-0.17, 0.17], [0.17, 0.17], [0.17, -0.17]].map(([a, o]) => { const p = P(a, c + o, 0); return [p[0], p[2]]; }), y - 0.4, y + 7.6, C.post);
    post(lo); post(hi);
    for (const h of [6.2, 7.4]) for (const a of [-0.25, 0.25]) { B.leaf(P(a, lo, h), P(a, hi, h), P(a, hi, h + 0.14), P(a, lo, h + 0.14), C.post); }
    const n = Math.max(3, Math.round((hi - lo) / 1.6));
    for (let k = 0; k < n; k++) { const a = lo + ((hi - lo) * k) / n, b = lo + ((hi - lo) * (k + 1)) / n, u = k % 2 ? 6.25 : 7.45, v = k % 2 ? 7.45 : 6.25; B.leaf(P(-0.25, a, u), P(-0.25, b, v), P(-0.25, b, v + 0.09), P(-0.25, a, u + 0.09), C.post); }
    const W = Math.min(4.4, (hi - lo) * 0.46), HH = W * 0.5, mid = 6.85;
    // (the exit's over its own side, the way on over the rest)
    const ce = s.side > 0 ? hi - 0.5 - W / 2 : lo + 0.5 + W / 2, cw = s.side > 0 ? lo + 0.5 + W / 2 : hi - 0.5 - W / 2;
    for (const [c, txt, exit] of [[ce, s.to, 1], [cw, s.on, 0]]) {
      if (!txt) continue;
      B.leaf(P(-0.31, c - W / 2 - 0.06, mid - HH / 2 - 0.06), P(-0.31, c + W / 2 + 0.06, mid - HH / 2 - 0.06), P(-0.31, c + W / 2 + 0.06, mid + HH / 2 + 0.06), P(-0.31, c - W / 2 - 0.06, mid + HH / 2 + 0.06), C.post);
      // (seen by who comes toward it: its left is the way's left)
      signs.push({ v: [P(-0.36, c - W / 2, mid - HH / 2), P(-0.36, c + W / 2, mid - HH / 2), P(-0.36, c + W / 2, mid + HH / 2), P(-0.36, c - W / 2, mid + HH / 2)], txt, exit, side: s.side, n: [-tx, 0, -tz] });
    }
    yield;
  }
  yield;
  const base = B.p.length ? B.geometry() : null;
  yield;
  const glow = G.p.length ? G.geometry() : null;
  yield;
  return { base, glow, signs: signs.length ? signBoard(signs, region) : null, solid };
}

// the panels in one mesh with one drawing: { geo, map }
function signBoard(list, region) {
  const cols = 4, rows = Math.ceil(list.length / cols), W = 256, H = 128, cv = document.createElement('canvas');
  cv.width = cols * W; cv.height = rows * H;
  const c = cv.getContext('2d'), pos = [], uv = [], nrm = [];
  const blue = region.uk || region.eu, bg = blue ? '#1d4fa0' : '#0f6b4a';
  list.forEach((s, i) => {
    const X = (i % cols) * W, Y = Math.floor(i / cols) * H;
    c.save(); c.translate(X, Y);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = c.fillStyle = '#f1efe6'; c.lineWidth = 4; c.beginPath(); c.roundRect(7, 7, W - 14, H - 14, 12); c.stroke();
    // an arrow: up for the way on, slanted to its side for the exit
    const ax = s.exit ? (s.side > 0 ? W - 42 : 42) : W / 2, left = s.exit && s.side < 0;
    c.save(); c.translate(ax, s.exit ? H / 2 : 98); c.rotate(s.exit ? (s.side > 0 ? 0.8 : -0.8) : 0); if (!s.exit) c.scale(0.62, 0.62);
    c.fillRect(-5, -8, 10, 38); c.beginPath(); c.moveTo(0, -32); c.lineTo(21, -4); c.lineTo(-21, -4); c.fill(); c.restore();
    const x0 = s.exit ? (left ? 74 : 20) : 20, wide = s.exit ? W - 94 : W - 40, lines = String(s.txt).split('\n');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, k) => {
      let f = lines.length > 1 ? 34 : 42; do { c.font = `700 ${f}px "Helvetica Neue", Arial, "Noto Sans JP", "Yu Gothic", sans-serif`; f -= 2; } while (f > 13 && c.measureText(l).width > wide);
      const y = s.exit ? H / 2 + (k - (lines.length - 1) / 2) * 38 : 42 + (k - (lines.length - 1) / 2) * 30;
      c.fillText(l, x0 + wide / 2, y + 2, wide);
    });
    c.restore();
    const u0 = (X + 1) / cv.width, u1 = (X + W - 1) / cv.width, v0 = 1 - (Y + H - 1) / cv.height, v1 = 1 - (Y + 1) / cv.height, Q = s.v, U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...Q[k]); uv.push(...U[k]); nrm.push(...s.n); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { geo, map };
}
