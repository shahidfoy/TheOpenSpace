import earcut from 'earcut';
import { Bin } from './overRoad.js';

// WHAT CROSSES A RAILWAY'S CUTTING AT STREET LEVEL AND IS NO ROAD BRIDGE (railGrade.js lowers the tracks): a footpath gets a
// deck with railings, to stand on; a building over the tracks gets a floor of concrete, high enough for a train and its wire

const C = { deck: [0.33, 0.32, 0.31], rail: [0.34, 0.38, 0.37], slab: [0.3, 0.29, 0.28] };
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
export function overCuts({ lines, B, base, gnd, S, floors, guards }) {
  const cut = cutPoints(lines); if (!cut.length) return null;
  const G = 12, grid = new Map(), out = new Bin();
  for (const q of cut) { const k = Math.floor(q[0] / G) * 65536 + Math.floor(q[1] / G), l = grid.get(k); if (l) l.push(q); else grid.set(k, [q]); }
  const near = (x, z, r) => { const a = Math.floor(x / G), b = Math.floor(z / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get((a + i) * 65536 + b + j) || []) if (Math.hypot(q[0] - x, q[1] - z) < q[5] + r) return q; return null; };
  for (const L of lines) {
    if (L.cls !== 'path' || !L.bridge || L.riseY?.some((v) => v > 0.3)) continue;
    const Q = []; for (let i = 0; i + 3 < L.pts.length; i += 2) { const x = L.pts[i], z = L.pts[i + 1], dx = L.pts[i + 2] - x, dz = L.pts[i + 3] - z, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 1.5)); for (let k = i ? 1 : 0; k <= n; k++) Q.push({ x: x + (dx * k) / n, z: z + (dz * k) / n }); }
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
