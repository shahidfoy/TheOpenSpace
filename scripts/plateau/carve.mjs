// Cars first: wherever the survey has a carriageway under a building or a bridge's stairs and ramps (a bus
// terminal inside a tower's ground floor, a street through a block, steps landing on the lanes), the solid
// over the road is opened up to the road's clearance (Japan's 建築限界 is 4.5 m: 4.7 here). The faces near the
// road are first cut into pieces about a metre across, so the opening follows the kerb lines; then every point
// well inside a carriageway (0.6 m in: a wall on the kerb line stays where it is, an alley's houses keep their
// fronts) and below the clearance comes up to it. A bridge deck that carries a road is left alone: only its
// parts standing on a road below (stairs, ramps, piers) are cut back. The opened cells (1 m, local) are kept
// for the colliders, so you walk and drive through where the eye sees through.
const CELL = 8, IN = 0.6;

export class Carve {
  constructor(clear = 4.7) {
    this.clear = clear;
    this.grid = new Map();
    this.open = new Map(); // 'i,j' (1 m cells) → the opening's top, local y
    this.lifted = 0;
  }
  road(P, tri) {
    for (let t = 0; t < tri.length; t += 3) {
      const q = [];
      for (let e = 0; e < 3; e++) { const v = tri[t + e]; q.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      const i0 = Math.floor(Math.min(q[0], q[3], q[6]) / CELL), i1 = Math.floor(Math.max(q[0], q[3], q[6]) / CELL);
      const j0 = Math.floor(Math.min(q[2], q[5], q[8]) / CELL), j1 = Math.floor(Math.max(q[2], q[5], q[8]) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(q); }
    }
  }
  // the carriageway's heights at (x, z), every level (a street under a viaduct carrying another)
  levels(x, z) {
    const a = this.grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)), out = [];
    if (!a) return out;
    for (const q of a) {
      const det = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8]);
      if (Math.abs(det) < 1e-9) continue;
      const l1 = ((q[5] - q[8]) * (x - q[6]) + (q[6] - q[3]) * (z - q[8])) / det, l2 = ((q[8] - q[2]) * (x - q[6]) + (q[0] - q[6]) * (z - q[8])) / det, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      out.push(l1 * q[1] + l2 * q[4] + l3 * q[7]);
    }
    return out;
  }
  // the road a point at height y stands over, if it is well inside the lanes (all of a ring 0.6 m round it too)
  roadUnder(x, z, y) {
    let best = null;
    for (const ry of this.levels(x, z)) if (y > ry - 15 && y < ry + this.clear - 0.01 && (best == null || Math.abs(ry - y) < Math.abs(best - y))) best = ry;
    if (best == null) return null;
    for (const [dx, dz] of [[IN, 0], [-IN, 0], [0, IN], [0, -IN], [IN * 0.7, IN * 0.7], [-IN * 0.7, IN * 0.7], [IN * 0.7, -IN * 0.7], [-IN * 0.7, -IN * 0.7]]) {
      if (!this.levels(x + dx, z + dz).some((ry) => Math.abs(ry - best) < 0.6)) return null;
    }
    return best;
  }
  near(x0, x1, z0, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) if (this.grid.has(i + ',' + j)) return true;
    return false;
  }
  // a feature's triangles (indices into P, N; extra: per-vertex arrays of numbers to carry along, e.g. colours):
  // returns { P, N, tri, extra } with the new points appended, or null when nothing here stands on a road.
  // bridge: only triangles that rise off a road below the clearance are cut back (not a deck carrying the road)
  mesh(P, N, tri, extra = [], bridge = false) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const v of tri) { x0 = Math.min(x0, P[v * 3]); x1 = Math.max(x1, P[v * 3]); z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]); }
    if (!this.near(x0, x1, z0, z1)) return null;
    // a quick look: does any point of this feature, on a 1 m grid over its faces, stand on a road below the clearance?
    const Pn = Array.from(P), Nn = Array.from(N), En = extra.map((a) => Array.from(a)), out = [];
    const mid = new Map();
    const split = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      let m = mid.get(k);
      if (m !== undefined) return m;
      m = Pn.length / 3;
      for (let e = 0; e < 3; e++) { Pn.push((Pn[a * 3 + e] + Pn[b * 3 + e]) / 2); Nn.push((Nn[a * 3 + e] + Nn[b * 3 + e]) / 2); }
      for (let x = 0; x < extra.length; x++) { const w = extra[x].w; for (let e = 0; e < w; e++) En[x].push((En[x][a * w + e] + En[x][b * w + e]) / 2); }
      mid.set(k, m);
      return m;
    };
    let touched = false;
    const lo = (v) => Pn[v * 3 + 1];
    // (a bridge blocks only what it brings down within a lorry's height: stairs, ramps, piers; a viaduct a little
    // under the clearance is no obstacle, and is left alone)
    const reach = bridge ? 3.5 : this.clear;
    const rise = (a, b, c) => { // (does this triangle come within reach of a road under it?)
      const ys = [lo(a), lo(b), lo(c)], ymin = Math.min(...ys), ymax = Math.max(...ys);
      // (sampled at the corners, the edges' midpoints and the middle: a big face can cover a lane off its centre)
      for (const [wa, wb, wc] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
        const x = wa * Pn[a * 3] + wb * Pn[b * 3] + wc * Pn[c * 3], z = wa * Pn[a * 3 + 2] + wb * Pn[b * 3 + 2] + wc * Pn[c * 3 + 2];
        if (this.levels(x, z).some((ry) => ymin < ry + reach && ymax > (bridge ? ry + 0.3 : ry - 15))) return true;
      }
      return false;
    };
    const near1 = (a, b, c) => { // (is any road within this triangle's box?)
      const xs = [Pn[a * 3], Pn[b * 3], Pn[c * 3]], zs = [Pn[a * 3 + 2], Pn[b * 3 + 2], Pn[c * 3 + 2]];
      return this.near(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
    };
    // (a bridge's obstacles by their shape: a stair or ramp is an inclined face, a pier a wall over 3 m tall; the
    // low walls along a deck, a median barrier or a parapet, are neither and stay)
    const shape = (a, b, c) => {
      if (!bridge) return true;
      const ux = Pn[b * 3] - Pn[a * 3], uy = Pn[b * 3 + 1] - Pn[a * 3 + 1], uz = Pn[b * 3 + 2] - Pn[a * 3 + 2], vx = Pn[c * 3] - Pn[a * 3], vy = Pn[c * 3 + 1] - Pn[a * 3 + 1], vz = Pn[c * 3 + 2] - Pn[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) return false;
      const k = Math.abs(ny) / l, ys = [lo(a), lo(b), lo(c)];
      return (k > 0.2 && k < 0.97) || (k <= 0.2 && Math.max(...ys) - Math.min(...ys) > 3);
    };
    const ok = [];
    const stack = [];
    for (let t = 0; t < tri.length; t += 3) stack.push([tri[t], tri[t + 1], tri[t + 2], 0, null]);
    while (stack.length) {
      let [a, b, c, d, q] = stack.pop();
      if (d === 0 && !near1(a, b, c)) { out.push(a, b, c); ok.push(false); continue; }
      if (q == null) q = shape(a, b, c);
      if (!q) { out.push(a, b, c); ok.push(false); continue; }
      // the longest edge across the ground
      const L = (p, q) => Math.hypot(Pn[p * 3] - Pn[q * 3], Pn[p * 3 + 2] - Pn[q * 3 + 2]);
      const e = [[a, b, c, L(a, b)], [b, c, a, L(b, c)], [c, a, b, L(c, a)]].sort((u, v) => v[3] - u[3])[0];
      if (e[3] > 1.0 && d < 14 && rise(a, b, c)) { const m = split(e[0], e[1]); stack.push([e[0], m, e[2], d + 1, q], [m, e[1], e[2], d + 1, q]); continue; }
      out.push(a, b, c); ok.push(true);
    }
    // lift
    const up = new Map();
    for (let t = 0; t < out.length; t += 3) {
      const tv = [out[t], out[t + 1], out[t + 2]];
      if (!ok[t / 3]) continue;
      if (bridge) { // (only what rises off a road: some corner above the road but below the clearance)
        const hit = tv.some((v) => { const ry = this.roadUnder(Pn[v * 3], Pn[v * 3 + 2], Pn[v * 3 + 1]); return ry != null && Pn[v * 3 + 1] > ry + 0.3 && Pn[v * 3 + 1] < ry + reach; });
        if (!hit) continue;
      }
      for (const v of tv) {
        if (up.has(v)) continue;
        const ry = this.roadUnder(Pn[v * 3], Pn[v * 3 + 2], Pn[v * 3 + 1]);
        up.set(v, ry);
      }
    }
    // (a bridge: only what is above the road surface comes up; a deck carrying the road stays put)
    if (bridge) for (const [v, ry] of up) {
      if (ry == null) continue;
      const y = Pn[v * 3 + 1];
      // (nor what holds up a road just above it: a ramp's underside where it comes down onto the street)
      if (y <= ry + 0.3 || y >= ry + reach || this.levels(Pn[v * 3], Pn[v * 3 + 2]).some((r2) => r2 >= y - 0.3 && r2 <= y + 3)) up.set(v, null);
    }
    const was = new Map();
    for (const [v, ry] of up) {
      if (ry == null) continue;
      const y = ry + this.clear;
      was.set(v, y);
      Pn[v * 3 + 1] = y;
      touched = true; this.lifted++;
      const i = Math.floor(Pn[v * 3]), j = Math.floor(Pn[v * 3 + 2]);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const k = (i + di) + ',' + (j + dj); const o = this.open.get(k); if (o == null || y < o) this.open.set(k, y); }
    }
    if (!touched) return null;
    // (a bridge's stair or ramp foot, left sloping from the road up to the opening: gone)
    let keep = out;
    if (bridge) {
      keep = [];
      for (let t = 0; t < out.length; t += 3) {
        const tv = [out[t], out[t + 1], out[t + 2]], top = Math.max(...tv.map((v) => was.get(v) ?? -Infinity));
        if (top > -Infinity && tv.some((v) => !was.has(v) && Pn[v * 3 + 1] < top - 0.5)) continue;
        keep.push(...tv);
      }
    }
    return { P: Pn, N: Nn, tri: keep, extra: En };
  }
  // a bridge's walls and decks where they stand in the way itself, from lo over it up to hi: cut out, in pieces about a
  // metre across, each sliced level at lo and at hi (dropped whole, they left a row of teeth along the ceiling). Nothing
  // comes up in their place, as a building's floor does. Returns { P, N, tri }, or null
  cutOut(P, N, tri, lo = 0.5, hi = this.clear - 0.5) {
    const Pn = Array.from(P), Nn = Array.from(N), mid = new Map(), out = [], stack = [];
    let gone = 0;
    const split = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (!mid.has(k)) { mid.set(k, Pn.length / 3); for (let e = 0; e < 3; e++) { Pn.push((Pn[a * 3 + e] + Pn[b * 3 + e]) / 2); Nn.push((Nn[a * 3 + e] + Nn[b * 3 + e]) / 2); } }
      return mid.get(k);
    };
    for (let t = 0; t < tri.length; t += 3) stack.push([tri[t], tri[t + 1], tri[t + 2], 0]);
    while (stack.length) {
      const [a, b, c, d] = stack.pop(), at = (e) => [Pn[a * 3 + e], Pn[b * 3 + e], Pn[c * 3 + e]];
      const X = at(0), Y = at(1), Z = at(2), y0 = Math.min(...Y), y1 = Math.max(...Y);
      if (!this.near(Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z))) { out.push(a, b, c); continue; }
      const x = (X[0] + X[1] + X[2]) / 3, z = (Z[0] + Z[1] + Z[2]) / 3, y = (Y[0] + Y[1] + Y[2]) / 3;
      const L = (p, q) => Math.hypot(Pn[p * 3] - Pn[q * 3], Pn[p * 3 + 1] - Pn[q * 3 + 1], Pn[p * 3 + 2] - Pn[q * 3 + 2]);
      const e = [[a, b, c, L(a, b)], [b, c, a, L(b, c)], [c, a, b, L(c, a)]].sort((u, v) => v[3] - u[3])[0];
      if (e[3] > 1.2 && d < 16) {
        // (is any of it in the way? its corners, the middles of its edges and its own)
        // (a long one is split before it is asked: a forty-metre wall's few points all missed the doorway in it)
        let hit = e[3] > 5;
        for (const [wa, wb, wc] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) if (this.levels(wa * X[0] + wb * X[1] + wc * X[2], wa * Z[0] + wb * Z[1] + wc * Z[2]).some((r) => y1 > r + lo && y0 < r + hi)) { hit = true; break; }
        if (hit) { const m = split(e[0], e[1]); stack.push([e[0], m, e[2], d + 1], [m, e[1], e[2], d + 1]); continue; }
      } else {
        const r = this.levels(x, z).find((v) => y1 > v + lo + 0.01 && y0 < v + hi - 0.01);
        if (r != null) {
          gone++;
          for (const [h, s] of [[r + hi, 1], [r + lo, -1]]) { // (what of it is over the top of the gap, and under its foot)
            const v = [a, b, c], poly = [];
            for (let k = 0; k < 3; k++) {
              const p = v[k], q = v[(k + 1) % 3], dp = (Pn[p * 3 + 1] - h) * s, dq = (Pn[q * 3 + 1] - h) * s;
              if (dp >= 0) poly.push(p);
              if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const f = dp / (dp - dq), m = Pn.length / 3; for (let e = 0; e < 3; e++) { Pn.push(Pn[p * 3 + e] + (Pn[q * 3 + e] - Pn[p * 3 + e]) * f); Nn.push(Nn[p * 3 + e] + (Nn[q * 3 + e] - Nn[p * 3 + e]) * f); } poly.push(m); }
            }
            for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
          }
          continue;
        }
      }
      out.push(a, b, c);
    }
    return gone ? { P: Pn, N: Nn, tri: out, gone } : null;
  }
  // the opened cells for the meta: [i, j, y (0.1 m)] runs
  cells() { return [...this.open].map(([k, y]) => { const [i, j] = k.split(',').map(Number); return [i, j, Math.round(y * 10) / 10]; }); }
}
