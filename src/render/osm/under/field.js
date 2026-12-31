// THE CONCOURSE'S FLOOR PLAN AS A FIELD: at every metre of a tile, how far it is to the nearest wall (d < 0: on the floor,
// > 0: in the ground). Passages laid over one another run together by themselves, corners and all, so there is never a gap
// or a wall across where two of them meet; and one number answers where you may walk, where the walls stand and how a
// ray runs between them (surfaces.js traces its reflections in it). Kept in blocks of 8 x 8 m, only where there is a floor.
import { DEPTH } from './plan.js';

const B = 8, W = B + 1, FAR = 6, OUT = 0.2;
const RING = 3; // (how many blocks of the next tile's floor are known too, for the light and the reflections: they stopped as at a wall there)
const cell = (i, j) => (i + 8) * 4096 + j + 8;
const KEEP = 0.3, ROUND = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6) * KEEP, Math.sin((i * Math.PI) / 6) * KEEP]); // (how far from a wall feet keep, and the points that far round them)
export const CEIL = 3.2; // the concourse's height (m)

export class Field {
  // gnd(x, z): the street's height over a tile point; drop(x, z): how much lower than a storey under it the floor lies there (roads.js);
  // level: the height of a floor that lies level, whatever the street over it does (a real station's lower storeys: under/shibuya.js)
  constructor(S, gnd, drop = null, level = null) {
    this.level = level;
    this.S = S; this.n = Math.round(S / B); this.b = S / this.n; this.h = this.b / B; // (b: a block's side; h: a cell's, 1 m or a hair off it, so that tiles meet)
    this.gnd = gnd; this.drop = drop; this.blocks = new Map(); this.lat = new Map(); this.wells = [];
  }
  block(i, j, make) {
    if (i < -RING || j < -RING || i >= this.n + RING || j >= this.n + RING) return null;
    const k = cell(i, j); let q = this.blocks.get(k);
    if (!q && make) this.blocks.set(k, (q = new Float32Array(W * W).fill(FAR)));
    return q;
  }
  // a strip along P: [[x, z]], hw to either side
  put(P, hw) {
    const { b, h } = this, r = hw + 2;
    for (let k = 0; k + 1 < P.length; k++) {
      const [ax, az] = P[k], ex = P[k + 1][0] - ax, ez = P[k + 1][1] - az, L2 = ex * ex + ez * ez || 1e-6;
      for (let i = Math.floor((Math.min(ax, ax + ex) - r) / b); i <= Math.floor((Math.max(ax, ax + ex) + r) / b); i++) for (let j = Math.floor((Math.min(az, az + ez) - r) / b); j <= Math.floor((Math.max(az, az + ez) + r) / b); j++) {
        const cx = (i + 0.5) * b, cz = (j + 0.5) * b, f = Math.max(0, Math.min(1, ((cx - ax) * ex + (cz - az) * ez) / L2));
        if (Math.hypot(ax + ex * f - cx, az + ez * f - cz) > r + b * 0.71) continue;
        const D = this.block(i, j, true); if (!D) continue;
        for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) {
          const x = i * b + u * h, z = j * b + v * h, g = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)), d = Math.hypot(ax + ex * g - x, az + ez * g - z) - hw;
          if (d < D[u * W + v]) D[u * W + v] = d;
        }
      }
    }
  }
  // a room by its outline: [[x, z], …]
  fill(R) {
    const { b, h } = this, r = 2, xs = R.map((p) => p[0]), zs = R.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - r) / b); i <= Math.floor((Math.max(...xs) + r) / b); i++) for (let j = Math.floor((Math.min(...zs) - r) / b); j <= Math.floor((Math.max(...zs) + r) / b); j++) {
      const D = this.block(i, j, true); if (!D) continue;
      for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const d = fromRing(R, i * b + u * h, j * b + v * h); if (d < D[u * W + v]) D[u * W + v] = d; }
    }
  }
  // a stairwell X { m: its first step, u: which way it runs, run, hw, c0: from where along it, walls and all, it stands in
  // the concourse } is in the way: no floor there (its own steps go through it), and a doorway at its end, m + u * run
  carve(X) {
    this.wells.push(X);
    const { b, h } = this, w = X.hw + 0.25, c0 = X.cc ?? X.c0 - 0.6 /* (cc: where a long stair, its ceiling sloping with it, first comes up into this floor) */, [mx, mz] = X.m, [ux, uz] = X.u, r = X.run + 3;
    for (let i = Math.floor((mx - r) / b); i <= Math.floor((mx + r) / b); i++) for (let j = Math.floor((mz - r) / b); j <= Math.floor((mz + r) / b); j++) {
      const D = this.block(i, j); if (!D) continue;
      for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) {
        const dx = i * b + u * h - mx, dz = j * b + v * h - mz, s = dx * ux + dz * uz, a = Math.abs(dz * ux - dx * uz);
        const qs = Math.max(c0 - s, s - X.run), qa = a - w, d = Math.max(qs, qa) < 0 ? Math.max(qs, qa) : Math.hypot(Math.max(qs, 0), Math.max(qa, 0));
        if (-d > D[u * W + v]) D[u * W + v] = -d;
      }
    }
  }
  // what is in the floor's way for good, how(x, z): how far inside it that point is (< 0: outside): the floor ends at a wall before it
  keepOut(how) {
    const { b, h } = this;
    for (const [k, D] of this.blocks) { const i = Math.floor(k / 4096) - 8, j = (k % 4096) - 8; if (Math.min(...D) >= OUT) continue;
      for (let u = 0; u < W; u++) for (let v = 0; v < W; v++) { const q = how(i * b + u * h, j * b + v * h); if (q > D[u * W + v]) D[u * W + v] = q; } }
  }
  d(x, z) {
    if (x < -0.5 || z < -0.5 || x > this.S + 0.5 || z > this.S + 0.5) return FAR; // (further out it is for the next tile to say)
    const { b, h } = this, i = Math.floor(x / b), j = Math.floor(z / b), D = this.block(i, j); if (!D) return FAR;
    const fu = (x - i * b) / h, fv = (z - j * b) / h, u = Math.min(B - 1, Math.floor(fu)), v = Math.min(B - 1, Math.floor(fv)), p = fu - u, q = fv - v, k = u * W + v;
    return (D[k] * (1 - p) + D[k + W] * p) * (1 - q) + (D[k + 1] * (1 - p) + D[k + W + 1] * p) * q;
  }
  // may feet stand here: on the floor, and not up against a wall. (Where two passages run together the field can come near 0 in
  // the middle of the floor and never reach it: no wall is drawn there, and you stopped at nothing. So a wall has to be there)
  stand(x, z) {
    const d = this.d(x, z); if (d < -KEEP) return true; if (d >= 0) return false;
    for (const [a, b] of ROUND) if (this.d(x + a, z + b) >= 0) return false;
    return true;
  }
  // the floor's height: a storey under the street, evened out, never less than that under a dip in it
  corner(i, j) {
    if (this.level != null) return this.level;
    const k = (i + 8) * 4096 + j + 8; let y = this.lat.get(k); if (y !== undefined) return y;
    let sum = 0, lo = Infinity; const x = i * this.b, z = j * this.b;
    for (const [a, c] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12], [20, 20], [-20, 20], [20, -20], [-20, -20]]) { const g = this.gnd(x + a, z + c); sum += g; if (g < lo) lo = g; }
    y = Math.min(sum / 9, lo + 1.1) - DEPTH - (this.drop?.(x, z) || 0); this.lat.set(k, y); return y;
  }
  y(x, z) {
    const { b } = this, i = Math.floor(x / b), j = Math.floor(z / b), p = x / b - i, q = z / b - j;
    return (this.corner(i, j) * (1 - p) + this.corner(i + 1, j) * p) * (1 - q) + (this.corner(i, j + 1) * (1 - p) + this.corner(i + 1, j + 1) * p) * q;
  }

  edge(x, z) { return Math.min(x, z, this.S - x, this.S - z) < 1e-3; }
  // the floor in pieces and the walls round it. floor(poly: [[x, z], …]) for each convex piece; returns the walls as
  // straight runs: [[ax, az, bx, bz, metres along]], the floor on their left
  * trace(floor) {
    const { b, h } = this, segs = new Map(), key = (x, z) => `${Math.round(x * 200)},${Math.round(z * 200)}`;
    let work = 0;
    for (const [k, D] of this.blocks) {
      if ((++work & 15) === 0) yield;
      const i = Math.floor(k / 4096) - 8, j = (k % 4096) - 8, x0 = i * b, z0 = j * b; if (i < 0 || j < 0 || i >= this.n || j >= this.n) continue; // (the next tile's)
      let most = -Infinity, least = Infinity; for (const d of D) { if (d > most) most = d; if (d < least) least = d; }
      if (least >= OUT) continue;
      if (most < 0) { floor([[x0, z0], [x0 + b, z0], [x0 + b, z0 + b], [x0, z0 + b]]); continue; }
      for (let u = 0; u < B; u++) for (let v = 0; v < B; v++) {
        const c = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]], d = c.map(([p, q]) => D[p * W + q]);
        if (d.every((q) => q >= OUT)) continue;
        const P = [], cut = [];
        // (the floor and the ceiling run on a hand's breadth into the wall, which is drawn straighter than the field has it)
        for (let e = 0; e < 4; e++) {
          const f = (e + 1) % 4, A = c[e], C = c[f], a = d[e] - OUT, b2 = d[f] - OUT;
          if (a < 0) P.push([x0 + A[0] * h, z0 + A[1] * h]);
          if ((a < 0) !== (b2 < 0)) { const g = a / (a - b2); P.push([x0 + (A[0] + (C[0] - A[0]) * g) * h, z0 + (A[1] + (C[1] - A[1]) * g) * h]); }
        }
        for (let e = 0; e < 4; e++) {
          const f = (e + 1) % 4, A = c[e], C = c[f];
          if ((d[e] < 0) !== (d[f] < 0)) { const g = d[e] / (d[e] - d[f]), q = [x0 + (A[0] + (C[0] - A[0]) * g) * h, z0 + (A[1] + (C[1] - A[1]) * g) * h]; cut.push([q, d[e] < 0]); }
        }
        if (P.length > 2) floor(P);
        // (a wall from where the outline leaves the floor to where it comes back on to it)
        for (let e = 0; e < cut.length; e++) if (cut[e][1]) { const a = cut[e][0], c2 = cut[(e + 1) % cut.length][0]; if (Math.hypot(a[0] - c2[0], a[1] - c2[1]) > 1e-4) segs.set(key(...a), [a, c2]); }
      }
    }
    // end to end, then drawn straight
    const runs = [], ends = new Set([...segs.values()].map(([, q]) => key(...q)));
    const walk = (k) => {
      const P = []; let s = segs.get(k); while (s) { segs.delete(k); if (!P.length) P.push(s[0]); P.push(s[1]); k = key(...s[1]); s = segs.get(k); }
      if (P.length < 2) return;
      const keep = straight(P, 0.17), n = keep.length - 1, on = [0]; for (let q = 0; q < n; q++) on.push(on[q] + Math.hypot(keep[q + 1][0] - keep[q][0], keep[q + 1][1] - keep[q][1]));
      // (from the tile's edge, whichever end is at it, as the next tile counts its own: the joints meet. Both are: half from either)
      const from = !this.edge(...keep[n]) ? n : this.edge(...keep[0]) ? n >> 1 : 0;
      for (let q = 0; q < n; q++) { const at = on[q] - (q >= from ? on[n] : 0); for (const r of this.doors(...keep[q], ...keep[q + 1])) runs.push([...r, at]); }
    };
    for (const k of [...segs.keys()]) if (!ends.has(k)) walk(k); // (those that end at the tile's edge first)
    yield;
    for (const k of [...segs.keys()]) if (segs.has(k)) walk(k);
    return runs;
  }
  // a wall's run, but for the doorways at the feet of the stairs
  doors(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    for (const X of this.wells) {
      const [ux, uz] = X.u, fx = X.m[0] + ux * X.run, fz = X.m[1] + uz * X.run, WELL_HW = X.hw;
      if (Math.abs(dx * ux + dz * uz) > 0.35) continue;
      const m = (fx - ax) * dx + (fz - az) * dz; if (m < -WELL_HW - 0.4 || m > L + WELL_HW + 0.4) continue;
      const px = ax + dx * m - fx, pz = az + dz * m - fz; if (Math.hypot(px, pz) > 0.8) continue;
      const out = []; if (m - WELL_HW > 0.03) out.push([ax, az, ax + dx * (m - WELL_HW), az + dz * (m - WELL_HW)]); if (m + WELL_HW < L - 0.03) out.push([ax + dx * (m + WELL_HW), az + dz * (m + WELL_HW), bx, bz]);
      return out;
    }
    return [[ax, az, bx, bz]];
  }
  // the field round (x, z) for the shader: n x n samples a cell apart from cell (i0, j0) on
  window(i0, j0, n, out, paint) {
    const { blocks } = this;
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const x = i0 + u, z = j0 + v, D = blocks.get(cell(x >> 3, z >> 3)), k = (v * n + u) * 4, c = paint?.get(x * 65536 + z);
      out[k] = c ? c[0] : 0; out[k + 1] = c ? c[1] : 0; out[k + 2] = c ? c[2] : 0; out[k + 3] = D ? D[(x & 7) * W + (z & 7)] : FAR;
    }
  }
}
// how far (x, z) is from the outline R (< 0: inside)
export function fromRing(R, x, z) {
  let d = Infinity, odd = false;
  for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
    const [ax, az] = R[j], ex = R[i][0] - ax, ez = R[i][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(ax + ex * f - x, az + ez * f - z));
    if (az > z !== az + ez > z && x < (ex * (z - az)) / ez + ax) odd = !odd;
  }
  return odd ? -d : d;
}
// the convex piece Q less the oblong hole { m, u, s0, s1, w } (from s0 to s1 along u, w to either side): what is left of it, in convex pieces
export function less(Q, { m: [mx, mz], u: [ux, uz], s0, s1, w }) {
  const out = [], S = ([x, z]) => (x - mx) * ux + (z - mz) * uz, A = ([x, z]) => (z - mz) * ux - (x - mx) * uz;
  let P = Q;
  for (const far of [(p) => s0 - S(p), (p) => S(p) - s1, (p) => -w - A(p), (p) => A(p) - w]) { // (> 0: past that side of it)
    const off = [], on = [];
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = far(p), b = far(q); (a > 0 ? off : on).push(p); if (a > 0 !== b > 0) { const f = a / (a - b), c = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; off.push(c); on.push(c); } });
    if (off.length > 2) out.push(off); P = on; if (P.length < 3) break;
  }
  return out;
}
// Where tile A's floor runs up to its edge and the next tile B has none to go on with (each plans its own passages: a hall
// close by the edge reaches over it, or B left out a dead end): [[from, to]] in metres along A's edge. east: B lies east or
// west of A, else north or south; far: at A's end of that axis (B east or south), else at its start. B null: nothing under the street there
export function oneSided(A, B, east, far) {
  const at = (F, end, s) => { const e = end ? F.S - 1e-4 : 1e-4; return east ? F.d(e, s) : F.d(s, e); }, out = [], e = far ? A.n - 1 : 0, n = Math.round(A.b / 0.1);
  let run = null;
  for (let j = 0; j < A.n; j++) {
    if (!(east ? A.block(e, j) : A.block(j, e))) { run = null; continue; }
    for (let i = 0; i < n; i++) {
      const s = (j + i / n) * A.b, open = at(A, far, s) < 0 && !(B && at(B, !far, (s * B.S) / A.S) < 0);
      if (!open) run = null; else if (run) run[1] = s; else out.push((run = [s, s]));
    }
  }
  return out.filter(([a, b]) => b - a > 0.1);
}
// a line's needless points dropped (those within tol of the straight between the ones kept)
function straight(P, tol) {
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const go = [[0, P.length - 1]];
  while (go.length) {
    const [a, b] = go.pop(); if (b - a < 2) continue;
    const [ax, az] = P[a], ex = P[b][0] - ax, ez = P[b][1] - az, l = Math.hypot(ex, ez); let m = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = l > 0.01 ? Math.abs((P[i][0] - ax) * ez - (P[i][1] - az) * ex) / l : Math.hypot(P[i][0] - ax, P[i][1] - az); if (d > m) { m = d; at = i; } }
    if (m > tol) { keep[at] = 1; go.push([a, at], [at, b]); }
  }
  return P.filter((_, i) => keep[i]);
}

// WHERE TWO TILES MEET. Each is a square turned a hair against the next, as the meridians run together: along the edge
// they share they are up to a hand's breadth apart at one end (22 cm at Shibuya) and overlap by as much at the other, and
// the rows north and south of one are a little narrower or wider. The street hides it; in a station there was a slit
// through floor, wall and ceiling. So every point on an edge goes half way to where the next tile has it, as that one's does.
// S: the tile's side; north, south: its neighbours'; turn: how far the next one east is turned against it (radians)
export const TILE_EDGE = 0.12; // m: how far a platform's hall runs on over the edge (shibuyaLay.js)
const LAP = 0.003; // m: and a hair over it
export function meeting(S, north, south, turn) {
  const e = (S * turn) / 4, at = 1e-3;
  return (x, z) => {
    let X = x, Z = z; const u = (2 * x) / S - 1, v = (2 * z) / S - 1;
    if (x > S - at) X += e * v + LAP; else if (x < at) X -= e * v + LAP;
    if (z > S - at) { X += ((south - S) / 4) * u; Z += LAP; } else if (z < at) { X += ((north - S) / 4) * u; Z -= LAP; }
    return [X, Z];
  };
}
