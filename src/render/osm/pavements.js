// WHERE PEOPLE MAY WALK. Everybody follows a line of the map, a way's middle and so far to its side; but that spot can lie
// in the lanes of another street: the other half of an avenue mapped as two, a mapped footpath under a street drawn
// wider than it is mapped, a bridge both halves share. So: is a point in any street's lanes, and is a crossing there?
const LANES = /^(motorway|trunk|primary|secondary|tertiary|busway)$/, C = 32;
const ZEBRA = 5.2; // m past a junction's reach: its zebra, as the road is painted (osmWorker reach, shading/ground.js)

export class Pavements {
  constructor() { this.grid = new Map(); }
  // streets with lanes, and lanes' worth of back street: one with pavements of its own
  static laned(r) { return LANES.test(r.cls) || (r.cls === 'minor' && r.sw > 0); }
  // a bridge with a pavement (osmWorker street): how wide on its + and - side; none: nobody walks there
  static walks(r) { return !r.bridge || !!(r.pave && (r.pave[0] || r.pave[1])); }
  add(r, x, z, R) {
    if (!Pavements.laned(r)) return;
    const P = r.pts, w = r.wide || r.hw; let s = 0;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ax = P[i], az = P[i + 1], ex = P[i + 2] - ax, ez = P[i + 3] - az, l = Math.hypot(ex, ez), e = { r, i: i / 2, ax, az, ex, ez, l, s, w }; s += l;
      if (l < 0.01 || Math.min(Math.abs(ax - x), Math.abs(ax + ex - x)) > R || Math.min(Math.abs(az - z), Math.abs(az + ez - z)) > R) continue;
      for (let a = Math.floor((Math.min(ax, ax + ex) - w) / C); a <= Math.floor((Math.max(ax, ax + ex) + w) / C); a++) for (let b = Math.floor((Math.min(az, az + ez) - w) / C); b <= Math.floor((Math.max(az, az + ez) + w) / C); b++) {
        const k = a * 65536 + b, q = this.grid.get(k); if (q) q.push(e); else this.grid.set(k, [e]);
      }
    }
  }
  // 0: no lanes at (x, z); 1: lanes, at a junction or its zebra; 2: lanes, away from any crossing.
  // rise: how high over the ground whoever asks walks (streets on other levels don't count)
  at(x, z, rise = 0) {
    let out = 0;
    for (const e of this.grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) {
      const u = Math.max(0, Math.min(1, ((x - e.ax) * e.ex + (z - e.az) * e.ez) / (e.l * e.l))), dx = e.ax + e.ex * u - x, dz = e.az + e.ez * u - z;
      if (dx * dx + dz * dz > e.w * e.w) continue;
      const R = e.r.rise; if (Math.abs((R ? R[e.i] + (R[e.i + 1] - R[e.i]) * u : 0) - rise) > 2.5) continue;
      if (this.crossing(e.r, e.s + e.l * u)) return 1;
      out = 2;
    }
    return out;
  }
  // is there a junction, or its zebra, s metres along street r?
  crossing(r, s) {
    const J = r.jx; if (J) for (let j = 0; j + 2 < J.length; j += 3) if (s > J[j] - J[j + 1] - ZEBRA && s < J[j] + J[j + 2] + ZEBRA) return true;
    return false;
  }
}
