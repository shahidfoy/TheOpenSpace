// SHIBUYA'S SIGNS: what makes the place itself from any rooftop. Two kinds, placed from the buildings' real walls:
//  - rooftop billboards: a sign panel on a steel truss on the roof's edge over a street (nearly every block round
//    the Scramble, Dogenzaka and Center-gai carries one);
//  - blade signs: tall narrow vertical signs standing off a building's front at its corner, read along the street.
// Only where they are: placements, sizes and facing. The artwork is the game's own (src/render/osm/signs.js: shop
// words and made-up names, no real brands).
const D = Math.PI / 180;
const CORE = [[0, 0, 420], [-130, -30, 220], [-60, -90, 200]]; // the Scramble, Dogenzaka/109, Center-gai: (x, z, reach)

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const nearCore = (x, z) => Math.max(...CORE.map(([cx, cz, r]) => 1 - Math.hypot(x - cx, z - cz) / r));

export class Signage {
  constructor() { this.walls = []; }
  // fed by the converter: a building's walls (long, upright faces), with its use and height
  building(P, tri, lo, hi, cx, cz, usage, hash) {
    const k = nearCore(cx, cz);
    if (k <= 0 || hi - lo < 7) return;
    // merge the wall triangles of one face: by facing (5°) and plane offset (0.5 m)
    const faces = new Map();
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-6 || Math.abs(ny / l) > 0.2) continue;
      const h = Math.hypot(nx, nz); nx /= h; nz /= h;
      const ang = Math.round(Math.atan2(nx, nz) / (5 * D)), off = Math.round((P[a] * nx + P[a + 2] * nz) / 0.5);
      const key = `${ang},${off}`;
      let f = faces.get(key);
      if (!f) faces.set(key, (f = { nx, nz, t0: Infinity, t1: -Infinity, y0: Infinity, y1: -Infinity, d: P[a] * nx + P[a + 2] * nz }));
      for (const q of [a, b, c]) {
        const t = P[q] * nz - P[q + 2] * nx; // (along the face: t = (x, z) · (nz, -nx))
        f.t0 = Math.min(f.t0, t); f.t1 = Math.max(f.t1, t); f.y0 = Math.min(f.y0, P[q + 1]); f.y1 = Math.max(f.y1, P[q + 1]);
      }
    }
    for (const f of faces.values()) {
      if (f.t1 - f.t0 < 5 || f.y1 - f.y0 < 6) continue;
      this.walls.push({ ...f, lo, hi, k, usage, hash, cx, cz });
    }
  }

  // after the ground is known: which walls face a street, and the signs on them
  place(field) {
    const boards = [], blades = [];
    const street = (x, z) => (field.covered(x, z) & 1) && !(field.covered(x, z) & 2);
    const taken = []; // (billboards kept apart: ≥ 14 m)
    const byBuilding = new Map();
    for (const w of this.walls) {
      const tm = (w.t0 + w.t1) / 2, mx = w.d * w.nx + tm * w.nz, mz = w.d * w.nz - tm * w.nx;
      // facing a street: road surface 4-10 m out from the wall's middle and its quarter points
      let s = 0;
      for (const q of [0.25, 0.5, 0.75]) {
        const t = w.t0 + (w.t1 - w.t0) * q, x = w.d * w.nx + t * w.nz, z = w.d * w.nz - t * w.nx;
        for (const o of [4, 7, 10]) if (street(x + w.nx * o, z + w.nz * o)) { s++; break; }
      }
      if (s < 2) continue;
      w.mx = mx; w.mz = mz; w.len = w.t1 - w.t0;
      const B = `${w.cx.toFixed(1)},${w.cz.toFixed(1)}`;
      let L = byBuilding.get(B); if (!L) byBuilding.set(B, (L = []));
      L.push(w);
    }
    for (const L of byBuilding.values()) {
      L.sort((a, b) => b.len - a.len);
      const w = L[0], r = rng(w.hash * 7 + 3), H = w.hi - w.lo;
      const heading = Math.atan2(w.nx, -w.nz) / D; // (compass: the way the sign faces)
      // rooftop billboard: on mid-rise blocks (the tall towers have none), likelier the nearer the Scramble
      if (H >= 9 && H <= 62 && w.y1 > w.hi - 3 && r() < 0.25 + 0.6 * w.k && !taken.some(([x, z]) => Math.hypot(x - w.mx, z - w.mz) < 14)) {
        const bw = Math.min(22, Math.max(6, w.len * (0.55 + 0.35 * r()))), bh = Math.max(3.5, Math.min(9, bw * (0.32 + 0.22 * r())));
        const back = 1.2 + r() * 2; // (set back from the roof edge)
        boards.push({
          x: +(w.mx - w.nx * back).toFixed(2), z: +(w.mz - w.nz * back).toFixed(2), y: +w.y1.toFixed(2),
          heading: +heading.toFixed(1), w: +bw.toFixed(1), h: +bh.toFixed(1), lift: +(1.5 + r() * 4.5).toFixed(1), seed: (w.hash % 997) + 1,
        });
        taken.push([w.mx, w.mz]);
      }
      // blade sign: shops and offices on the shopping streets, at one end of the street face
      if (H >= 8 && H <= 70 && r() < 0.35 + 0.55 * w.k) {
        const end = r() < 0.5 ? 0.08 : 0.92, t = w.t0 + (w.t1 - w.t0) * end;
        const x = w.d * w.nx + t * w.nz + w.nx * 0.9, z = w.d * w.nz - t * w.nx + w.nz * 0.9;
        const y0 = w.lo + 4 + r() * 2.5, bh = Math.min(w.y1 - y0 - 0.5, 5 + r() * 12);
        if (bh > 4) blades.push({ x: +x.toFixed(2), z: +z.toFixed(2), y: +y0.toFixed(2), heading: +(heading + 90).toFixed(1), h: +bh.toFixed(1), w: +(0.8 + r() * 0.7).toFixed(2), seed: ((w.hash >>> 3) % 997) + 1 });
      }
    }
    console.log(`signs: ${boards.length} rooftop billboards, ${blades.length} blade signs`);
    return { boards, blades };
  }
}
