import earcut from 'earcut';
import { Bin } from './overRoad.js';
import { railRun } from './railBridges.js';

// WHAT CROSSES A RAILWAY'S CUTTING AT STREET LEVEL AND IS NO ROAD BRIDGE (railGrade.js lowers the tracks): a footpath gets a
// deck with railings, to stand on; a building over the tracks gets a floor of concrete, high enough for a train and its wire

const C = { deck: [0.33, 0.32, 0.31], rail: [0.34, 0.38, 0.37], slab: [0.3, 0.29, 0.28], pave: [0.47, 0.45, 0.41], joint: [0.33, 0.315, 0.29] };
const ROOM = 4.7, THICK = 0.55; // from the rails up to a building's floor; the floor's own thickness

// where the tracks lie in a cutting: [x, z, height, along x, along z, half its width], every 2 m
function cutPoints(lines) {
  const out = [];
  for (const L of lines) {
    if (!L.own || !L.riseY) continue;
    const P = L.pts;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const a = L.riseY[i / 2], b = L.riseY[i / 2 + 1]; if (a > -1 && b > -1) continue;
      const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(l / 2));
      for (let k = 0; k <= n; k++) out.push([P[i] + (dx * k) / n, P[i + 1] + (dz * k) / n, a + ((b - a) * k) / n, dx / l, dz / l, L.hw]);
    }
  }
  return out;
}
// does this footpath cross a railway in its cutting?
export function overCut(lines, L) {
  const P = L.pts, cut = cutPoints(lines);
  for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], l2 = ex * ex + ez * ez || 1; if (cut.some((q) => { const u = Math.max(0, Math.min(1, ((q[0] - P[i]) * ex + (q[1] - P[i + 1]) * ez) / l2)); return (P[i] + ex * u - q[0]) ** 2 + (P[i + 1] + ez * u - q[1]) ** 2 < 2.3; })) return true; }
  return false;
}
const inside = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
// the part of an outline where a·x + b·z <= c
const clip = (R, a, b, c) => { const o = []; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c; if (u <= 0) o.push(p); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };

// lines: the tile's; B, base: its buildings' outlines and feet. Pushes to floors and guards (railways.js) → a geometry, or null
export function* overCuts({ lines, areas = [], paras = [], B, base, gnd, S, floors, guards }) {
  const out = new Bin(), K = { post: [0.2, 0.23, 0.22], bar: [0.3, 0.33, 0.32] };
  // a fence on the wall of every cutting, and along the top of a bank as high as a man
  let work = 0;
  for (const [ax, az, ay, bx, bz, by] of paras) { if ((++work & 15) === 0) yield; if (ax > 0 && az > 0 && ax < S && az < S) railRun(out, K, [ax, az], ay + 0.33, [bx, bz], by + 0.33, 1.15, 0.2); }
  for (const L of lines) {
    if (!L.own || L.bridge || !L.riseY || L.sub === 'tram') continue;
    const P = L.pts, n = P.length / 2;
    for (let i = 0; i + 1 < n; i++) {
      if ((++work & 15) === 0) yield;
      if (L.riseY[i] < 1.5 || L.riseY[i + 1] < 1.5 || P[i * 2] < 0 || P[i * 2 + 1] < 0 || P[i * 2] > S || P[i * 2 + 1] > S) continue;
      const dx = P[i * 2 + 2] - P[i * 2], dz = P[i * 2 + 3] - P[i * 2 + 1], l = Math.hypot(dx, dz); if (l < 0.5) continue;
      for (const c of [0, 1]) {
        if (L.gap?.[i * 2 + c] > 0 || L.gap?.[i * 2 + 2 + c] > 0) continue;
        const o = (c ? -1 : 1) * (L.hw + 0.02), m = Math.ceil(l / 3), at = (k) => [P[i * 2] + (dx * k) / m - (dz / l) * o, P[i * 2 + 1] + (dz * k) / m + (dx / l) * o], y = (k) => { const q = at(k); return gnd(q[0], q[1]) + L.riseY[i] + ((L.riseY[i + 1] - L.riseY[i]) * k) / m; };
        for (let k = 0; k < m; k++) railRun(out, K, at(k), y(k), at(k + 1), y(k + 1), 1.05, 0);
      }
    }
  }
  const cut = cutPoints(lines); if (!cut.length) return out.p.length ? out.geometry() : null;
  const G = 12, grid = new Map();
  for (const q of cut) { const k = Math.floor(q[0] / G) * 65536 + Math.floor(q[1] / G), l = grid.get(k); if (l) l.push(q); else grid.set(k, [q]); }
  const near = (x, z, r) => { const a = Math.floor(x / G), b = Math.floor(z / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get((a + i) * 65536 + b + j) || []) if (Math.hypot(q[0] - x, q[1] - z) < q[5] + r) return q; return null; };
  // a bridge with no street on it (Jingu-bashi before Harajuku station): a paved square, railings along its open edges
  yield;
  for (const A of areas) {
    if ((++work & 15) === 0) yield;
    const R = []; for (let i = 0; i < A.length; i += 2) if (!i || Math.hypot(A[i] - A[i - 2], A[i + 1] - A[i - 1]) > 0.3) R.push([A[i], A[i + 1]]);
    if (R.length > 3 && Math.hypot(R[0][0] - R[R.length - 1][0], R[0][1] - R[R.length - 1][1]) < 0.3) R.pop();
    const cx = R.reduce((a, q) => a + q[0], 0) / R.length, cz = R.reduce((a, q) => a + q[1], 0) / R.length;
    if (R.length < 3 || cx < 0 || cz < 0 || cx > S || cz > S || !cut.some((q) => inside(R, q[0], q[1]))) continue;
    if (lines.some((L) => L.street && L.bridge && /^(primary|secondary|tertiary|minor)$/.test(L.cls) && inside(R, L.pts[2 * (L.pts.length >> 2)], L.pts[2 * (L.pts.length >> 2) + 1]))) continue;
    const Y = R.map((q) => gnd(q[0], q[1]) + 0.09), tri = earcut(R.flat()), v = (k, y) => [R[k][0], Y[k] + y, R[k][1]];
    for (let k = 0; k < tri.length; k += 3) for (const [y, c] of [[0, C.pave], [-0.9, C.deck]]) { out.tri(v(tri[k], y), v(tri[k + 1], y), v(tri[k + 2], y), c); out.tri(v(tri[k + 2], y), v(tri[k + 1], y), v(tri[k], y), c); }
    let long = 0; for (let k = 0; k < R.length; k++) { const m = (k + 1) % R.length, l = Math.hypot(R[m][0] - R[k][0], R[m][1] - R[k][1]); if (l > Math.hypot(R[(long + 1) % R.length][0] - R[long][0], R[(long + 1) % R.length][1] - R[long][1])) long = k; }
    const yAt = (x, z) => gnd(x, z) + 0.09;
    for (let k = 0; k < R.length; k++) {
      const m = (k + 1) % R.length, [ax, az] = R[k], dx = R[m][0] - ax, dz = R[m][1] - az, l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.round(l / 2)), sg = inside(R, ax + dx / 2 - (dz / l) * 0.5, az + dz / 2 + (dx / l) * 0.5) ? 1 : -1;
      out.leaf(v(k, -0.9), v(m, -0.9), v(m, 0), v(k, 0), C.deck);
      const p = (s) => [ax + (dx * s) / n - (dz / l) * 0.15 * sg, az + (dz * s) / n + (dx / l) * 0.15 * sg];
      for (let s = 0; s < n; s++) { // (open: the tracks lie past it)
        const a = p(s), b = p(s + 1), x = (a[0] + b[0]) / 2 + (dz / l) * 1.2 * sg, z = (a[1] + b[1]) / 2 - (dx / l) * 1.2 * sg; if (!near(x, z, 1.6)) continue;
        railRun(out, K, a, yAt(...a), b, yAt(...b), 1.1); guards.push([a[0], a[1], yAt(...a), b[0], b[1], yAt(...b)]);
      }
    }
    { // its paving's joints, and what you stand on: strips along it
      const [ax, az] = R[long], m = (long + 1) % R.length, l = Math.hypot(R[m][0] - ax, R[m][1] - az), ux = (R[m][0] - ax) / l, uz = (R[m][1] - az) / l;
      const O = R.map((q) => -(q[0] - ax) * uz + (q[1] - az) * ux), T = R.map((q) => (q[0] - ax) * ux + (q[1] - az) * uz), lo = Math.min(...O), hi = Math.max(...O), t0 = Math.min(...T), t1 = Math.max(...T), pt = (s, o) => [ax + ux * s - uz * o, az + uz * s + ux * o];
      const line = (s0, o0, s1, o1, wx, wz) => { const n = Math.ceil(Math.hypot(s1 - s0, o1 - o0)); for (let k = 0; k < n; k++) { const f = (e) => pt(s0 + ((s1 - s0) * e) / n, o0 + ((o1 - o0) * e) / n), a = f(k), b = f(k + 1); if (!inside(R, ...a) || !inside(R, ...b)) continue; const q = (e, sd) => [e[0] + wx * sd, yAt(...e) + 0.006, e[1] + wz * sd]; out.leaf(q(a, -1), q(b, -1), q(b, 1), q(a, 1), C.joint); } };
      for (let o = lo; o < hi; o += 1.8) line(t0, o, t1, o, -uz * 0.02, ux * 0.02);
      for (let s = t0; s < t1; s += 1.8) line(s, lo, s, hi, ux * 0.02, uz * 0.02);
      const n = Math.max(2, Math.ceil((t1 - t0) / 4)), F = Array.from({ length: n + 1 }, (_, k) => { const q = pt(t0 + ((t1 - t0) * k) / n, 0); return { x: q[0], z: q[1], s: k * 4 }; });
      floors.push({ P: F, N: F.map(() => [-uz, ux]), y: F.map((q) => yAt(q.x, q.z)), lo, hi, plat: true, under: false, ring: R.flat() });
    }
  }
  for (const L of lines) {
    if (L.cls !== 'path' || !L.bridge || L.riseY?.some((v) => v > 0.3)) continue;
    const Q = []; for (let i = 0; i + 3 < L.pts.length; i += 2) { const x = L.pts[i], z = L.pts[i + 1], dx = L.pts[i + 2] - x, dz = L.pts[i + 3] - z, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 1.5)); for (let k = i ? 1 : 0; k <= n; k++) Q.push({ x: x + (dx * k) / n, z: z + (dz * k) / n }); }
    yield;
    const over = Q.map((q) => !!near(q.x, q.z, 4.5));
    for (let a = 0; a < Q.length; a++) {
      if (!over[a]) continue;
      let b = a; while (b + 1 < Q.length && over[b + 1]) b++;
      const P = Q.slice(Math.max(0, a - 1), b + 2); a = b + 1; if (P.length < 2) continue;
      const w = Math.max(1, L.hw), N = P.map((p, i) => { const u = P[Math.max(0, i - 1)], v = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(v.x - u.x, v.z - u.z) || 1; return [-(v.z - u.z) / l, (v.x - u.x) / l]; });
      const y = P.map((p) => gnd(p.x, p.z) + 0.1), at = (i, o) => [P[i].x + N[i][0] * o, P[i].z + N[i][1] * o];
      floors.push({ P: P.map((p, i) => ({ ...p, s: i * 1.5 })), N, y, hw: w, stair: true });
      for (let i = 0; i + 1 < P.length; i++) {
        const bar = (o0, o1, lo, hi, col) => { const R = [at(i, o0), at(i, o1), at(i + 1, o1), at(i + 1, o0)], h = [y[i], y[i], y[i + 1], y[i + 1]]; out.prism(R, (v) => h[R.indexOf(v)] + lo, (v) => h[R.indexOf(v)] + hi, col); };
        bar(-w - 0.15, w + 0.15, -0.5, 0, C.deck);
        for (const sd of [1, -1]) {
          const e = sd * (w + 0.06), o0 = e - 0.03, o1 = e + 0.03, A = at(i, e), Z = at(i + 1, e);
          bar(o0, o1, 1.72, 1.8, C.rail); bar(o0, o1, 0.08, 0.14, C.rail);
          for (let k = 0; k < 10; k++) { const t = k / 10, r = k ? 0.012 : 0.035, x = A[0] + (Z[0] - A[0]) * t, z = A[1] + (Z[1] - A[1]) * t, h = y[i] + (y[i + 1] - y[i]) * t; out.prism([[x - r, z - r], [x - r, z + r], [x + r, z + r], [x + r, z - r]], h, h + 1.75, C.rail); }
          guards.push([A[0], A[1], y[i], Z[0], Z[1], y[i + 1]]);
        }
      }
    }
  }
  if (B?.fpOff && base) for (let i = 0; i < B.fpH.length; i++) {
    if ((i & 255) === 255) yield;
    let R = []; for (let k = B.fpOff[i]; k < B.fpOff[i + 1]; k += 2) R.push([B.fpXZ[k], B.fpXZ[k + 1]]);
    if (R.length < 3) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of R) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const H = []; for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(z0 / G); b <= Math.floor(z1 / G); b++) for (const q of grid.get(a * 65536 + b) || []) if (inside(R, q[0], q[1])) H.push(q);
    if (!H.length) continue;
    const [,,, dx, dz] = H[H.length >> 1]; let lo = 1e9, hi = -1e9, floor = -1e9; // (the strip of the cutting, across it)
    for (const q of H) { const o = -q[0] * dz + q[1] * dx; lo = Math.min(lo, o - q[5] - 2.4); hi = Math.max(hi, o + q[5] + 2.4); floor = Math.max(floor, gnd(q[0], q[1]) + Math.max(-THICK, q[2] + ROOM)); }
    if (floor + THICK > base[i] + B.fpH[i] - 1 || (B.fpMin[i] || 0) + base[i] > floor + THICK) continue;
    R = clip(clip(R, -dz, dx, hi), dz, -dx, -lo); if (R.length < 3) continue;
    const tri = earcut(R.flat()), top = floor + THICK, v = (k, y) => [R[k][0], y, R[k][1]];
    for (let k = 0; k < tri.length; k += 3) for (const y of [floor, top]) { out.tri(v(tri[k], y), v(tri[k + 1], y), v(tri[k + 2], y), C.slab); out.tri(v(tri[k + 2], y), v(tri[k + 1], y), v(tri[k], y), C.slab); }
    for (let k = 0; k < R.length; k++) { const m = (k + 1) % R.length; out.leaf(v(k, floor), v(m, floor), v(m, top), v(k, top), C.slab); }
  }
  return out.p.length ? out.geometry() : null;
}
