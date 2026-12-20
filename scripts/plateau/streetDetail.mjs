// STREET DETAIL WHERE THE SURVEY DIDN'T GO. PLATEAU's street furniture (a vehicle laser scan) covers Meiji-dori and
// Route 246; everywhere else the road surfaces are surveyed but bare. Along every kerb (where carriageway meets
// pavement in the surveyed polygons) this lays what Tokyo streets have there: the kerb stone, the concrete gutter
// strip on the road side with a drain grate every ~12 m, a street lamp every ~28 m, and on the busier roads the white
// guard-pipe rail at the pavement's edge (left open at junctions and crossings). Where the survey has the real
// thing near by (its gutters, lamps, fences), nothing is added.
export const CODES = { kerb: 24, gutter: 25, grate: 26, rail: 45, lampHead: 46, lamp: 32 };
const CELL = 4;

class Grid {
  constructor() { this.m = new Map(); }
  key(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  add(x, z, v) { const k = this.key(x, z); let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(v); }
  near(x, z, r, fn) {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.m.get(`${i},${j}`); if (a) for (const v of a) if (fn(v)) return true; }
    return false;
  }
}

export class StreetDetail {
  constructor() {
    this.car = [];          // carriageway / junction triangles [x, y, z × 3, kind]
    this.walk = new Grid(); // pavement triangles, for heights
    this.carGrid = new Grid();
    this.have = new Grid(); // the survey's own furniture: { x, z, code }
    this.lights = [];       // where the lamps light the ground: [x, y, z]
    this.surveyLamps = [];
  }
  roadTris(P, tri, kind) {
    for (let t = 0; t < tri.length; t += 3) {
      const q = [tri[t], tri[t + 1], tri[t + 2]].flatMap((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
      if (kind === 1 || kind === 2) { this.car.push([...q, kind]); this.carGrid.add((q[0] + q[3] + q[6]) / 3, (q[2] + q[5] + q[8]) / 3, q); }
      else this.walk.add((q[0] + q[3] + q[6]) / 3, (q[2] + q[5] + q[8]) / 3, q);
    }
  }
  furniture(x, z, code) { this.have.add(x, z, { x, z, code }); if (code === 32) this.surveyLamps.push([x, z]); }
  walkY(x, z, G = this.walk) {
    let y = null;
    G.near(x, z, 6, (q) => {
      const det = (q[5] - q[8]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[2] - q[8]);
      if (Math.abs(det) < 1e-9) return false;
      const l1 = ((q[5] - q[8]) * (x - q[6]) + (q[6] - q[3]) * (z - q[8])) / det, l2 = ((q[8] - q[2]) * (x - q[6]) + (q[0] - q[6]) * (z - q[8])) / det, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) return false;
      y = l1 * q[1] + l2 * q[4] + l3 * q[7];
      return true;
    });
    return y;
  }

  // the kerbs: carriageway edges used by one triangle only, with pavement just outside
  kerbs() {
    const key = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`;
    const count = new Map();
    for (const q of this.car) for (let e = 0; e < 3; e++) {
      const a = e, b = (e + 1) % 3, ka = key(q[a * 3], q[a * 3 + 2]), kb = key(q[b * 3], q[b * 3 + 2]);
      const k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      count.set(k, (count.get(k) || 0) + 1);
    }
    // junction areas (kind 2) mark where rails stop
    const junction = new Grid();
    for (const q of this.car) if (q[9] === 2) junction.add((q[0] + q[3] + q[6]) / 3, (q[2] + q[5] + q[8]) / 3, [(q[0] + q[3] + q[6]) / 3, (q[2] + q[5] + q[8]) / 3]);
    const out = [];
    for (const q of this.car) for (let e = 0; e < 3; e++) {
      const a = e, b = (e + 1) % 3, c = (e + 2) % 3, ka = key(q[a * 3], q[a * 3 + 2]), kb = key(q[b * 3], q[b * 3 + 2]);
      if (count.get(ka < kb ? ka + '|' + kb : kb + '|' + ka) !== 1) continue;
      const ax = q[a * 3], ay = q[a * 3 + 1], az = q[a * 3 + 2], bx = q[b * 3], by = q[b * 3 + 1], bz = q[b * 3 + 2];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      let nx = -dz, nz = dx; // (outward: away from the triangle's third corner)
      if (nx * (q[c * 3] - ax) + nz * (q[c * 3 + 2] - az) > 0) { nx = -nx; nz = -nz; }
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, wy = this.walkY(mx + nx * 0.6, mz + nz * 0.6);
      if (wy == null) continue; // (not a kerb: a building's foot, the zone's edge)
      // (nor where the road goes on past the edge: a seam between two road polygons, with a pavement polygon under it)
      if (this.walkY(mx + nx * 0.6, mz + nz * 0.6, this.carGrid) != null) continue;
      const nearJ = junction.near(mx, mz, 3, ([jx, jz]) => Math.hypot(jx - mx, jz - mz) < 7);
      out.push({ ax, ay, az, bx, by, bz, L, dx, dz, nx, nz, wy, nearJ, kind: q[9] });
    }
    return out;
  }

  // the pieces, as triangles: [{ code, P: [x, y, z...], N: [...], I: [...] }]
  build(crossBars) {
    const parts = [];
    const quad = (code, pts, n) => parts.push({ code, P: pts.flat(), N: Array(4).fill(n).flat(), I: [0, 2, 1, 0, 3, 2] });
    const block = (code, cx, cy, cz, dx, dz, along, across, h) => { // an upright box, long side along (dx, dz)
      const nx = -dz, nz = dx, c = [];
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.push([cx + dx * s * along / 2 + nx * t * across / 2, cz + dz * s * along / 2 + nz * t * across / 2]);
      const P = [], N = [], I = [];
      const face = (pts, n) => { const b = P.length / 3; for (const p of pts) P.push(...p); for (let k = 0; k < 4; k++) N.push(...n); I.push(b, b + 2, b + 1, b, b + 3, b + 2); };
      face(c.map(([x, z]) => [x, cy + h, z]).reverse(), [0, 1, 0]);
      for (let k = 0; k < 4; k++) {
        const [x0, z0] = c[k], [x1, z1] = c[(k + 1) % 4], ex = x1 - x0, ez = z1 - z0, l = Math.hypot(ex, ez) || 1;
        face([[x0, cy, z0], [x1, cy, z1], [x1, cy + h, z1], [x0, cy + h, z0]], [ez / l, 0, -ex / l]);
      }
      parts.push({ code, P, N, I });
    };
    const K = this.kerbs();
    const lamps = new Grid(), grates = new Grid();
    const near = (code, x, z, r) => this.have.near(x, z, r, (v) => v.code === code && Math.hypot(v.x - x, v.z - z) < r);
    const onCrossing = (x, z) => crossBars.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 7);
    let nk = 0, nl = 0, nr = 0, ng = 0;
    for (const k of K) {
      const { ax, ay, az, bx, by, bz, L, dx, dz, nx, nz, wy } = k;
      const top = Math.max(wy, Math.max(ay, by) + 0.08) + 0.04;
      // the kerb stone: on the edge, 0.18 m wide, up to the pavement and a touch over
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, my = Math.min(ay, by) - 0.05;
      block(CODES.kerb, mx + nx * 0.06, my, mz + nz * 0.06, dx, dz, L + 0.02, 0.18, top - my);
      nk++;
      // the gutter strip: 0.4 m of pale concrete on the road side (unless the survey's own gutter is here)
      if (!near(22, mx, mz, 2.5)) {
        const g = [[ax, ay + 0.012, az], [bx, by + 0.012, bz], [bx - nx * 0.4, by + 0.012, bz - nz * 0.4], [ax - nx * 0.4, ay + 0.012, az - nz * 0.4]];
        quad(CODES.gutter, nx * dz - nz * dx > 0 ? g : g.slice().reverse(), [0, 1, 0]);
      }
      // along it: grates, lamps, rails
      for (let s = 0.5; s < L; s += 1.0) {
        const x = ax + dx * s, z = az + dz * s, y = ay + (by - ay) * (s / L);
        if (!grates.near(x, z, 12, () => true) && !near(21, x, z, 4)) {
          grates.add(x, z, 1); ng++;
          const gx = x - nx * 0.2, gz = z - nz * 0.2, P = [];
          for (const [u, v] of [[-0.3, -0.18], [0.3, -0.18], [0.3, 0.18], [-0.3, 0.18]]) P.push([gx + dx * u + nx * v, y + 0.02, gz + dz * u + nz * v]);
          quad(CODES.grate, nx * dz - nz * dx > 0 ? P : P.slice().reverse(), [0, 1, 0]);
        }
        if (!lamps.near(x, z, 26, () => true) && !near(32, x, z, 14) && !onCrossing(x, z)) {
          lamps.add(x, z, 1); nl++;
          const px = x + nx * 0.55, pz = z + nz * 0.55, h = k.kind === 2 ? 9 : 7.5;
          block(CODES.lamp, px, wy, pz, dx, dz, 0.16, 0.16, h);                       // the pole
          const ex = px - nx * 1.4, ez = pz - nz * 1.4;                                   // the arm, out over the road
          block(CODES.lamp, (px + ex) / 2, wy + h - 0.1, (pz + ez) / 2, -nz, nx, 1.5, 0.1, 0.1);
          block(CODES.lampHead, ex, wy + h - 0.25, ez, dx, dz, 0.35, 0.7, 0.16);
          this.lights.push([+ex.toFixed(2), +((wy + y) / 2).toFixed(2), +ez.toFixed(2)]);
        }
      }
      // the guard rail: posts every 2 m, two rails; on the straight runs only (not at junctions or crossings)
      if (!k.nearJ && L > 1.5 && !near(30, mx, mz, 3) && !onCrossing(mx, mz)) {
        const rx = nx * 0.35, rz = nz * 0.35;
        for (let s = 0; s <= L; s += 2) block(CODES.rail, ax + dx * s + rx, wy, az + dz * s + rz, dx, dz, 0.07, 0.07, 0.85);
        for (const hh of [0.42, 0.8]) block(CODES.rail, mx + rx, wy + hh, mz + rz, dx, dz, L, 0.05, 0.05);
        nr++;
      }
    }
    // (every triangle wound to face its own normal: front faces only are drawn)
    for (const p of parts) for (let t = 0; t < p.I.length; t += 3) {
      const [a, b, c] = [p.I[t], p.I[t + 1], p.I[t + 2]], A = p.P;
      const ux = A[b * 3] - A[a * 3], uy = A[b * 3 + 1] - A[a * 3 + 1], uz = A[b * 3 + 2] - A[a * 3 + 2];
      const vx = A[c * 3] - A[a * 3], vy = A[c * 3 + 1] - A[a * 3 + 1], vz = A[c * 3 + 2] - A[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * p.N[a * 3] + ny * p.N[a * 3 + 1] + nz * p.N[a * 3 + 2] < 0) { p.I[t + 1] = c; p.I[t + 2] = b; }
    }
    for (const [x, z] of this.surveyLamps) { const y = this.walkY(x, z); if (y != null) this.lights.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]); }
    console.log(`street detail: ${nk} kerb runs, ${ng} grates, ${nl} lamps, ${nr} rail runs`);
    return parts;
  }
}
