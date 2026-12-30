// WHERE A STREET'S PAVEMENT ENDS AT A RAILWAY'S CUTTING. Two streets with a light railway going down into its tunnel between
// them (Flower Street in Los Angeles) had their pavements laid right over the way down. How wide the pavement can be beside
// the street, at any place along it; no less for a railway it bridges.
const CC = 32, WALL = 1.45; // m: from a track's bed to the outside of its cutting's wall (railCuts.js SHOULDER and the wall's top)

// rails: [[points x, z in turn, (d) => how high it lies there, its bed's half width], …] -> room(x, z, nx, nz, hw, most): how
// many metres of pavement fit at (x, z) of a street hw wide either side, on its side (nx, nz)
export function cutEdge(rails, deep = -0.3) {
  const cells = new Map();
  for (const [P, f, hw] of rails) for (let i = 2, d = 0; i < P.length; i += 2) {
    const l = Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]), m = Math.max(1, Math.ceil(l / 4)); if (l < 1e-6) continue;
    for (let q = 0; q < m; q++) {
      const a = (l * q) / m, b = (l * (q + 1)) / m; if (f(d + (a + b) / 2) > deep) continue;
      const tx = (P[i] - P[i - 2]) / l, tz = (P[i + 1] - P[i - 1]) / l, g = [P[i - 2] + tx * a, P[i - 1] + tz * a, tx, tz, b - a, hw];
      const k = Math.floor(g[0] / CC) + ',' + Math.floor(g[1] / CC), c = cells.get(k); if (c) c.push(g); else cells.set(k, [g]);
    }
    d += l;
  }
  if (!cells.size) return null;
  return (x, z, nx, nz, hw, most) => {
    let room = most; const cx = Math.floor(x / CC), cz = Math.floor(z / CC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, pz, tx, tz, l, w] of cells.get(cx + a + ',' + (cz + b)) || []) {
      if (Math.abs(tx * nx + tz * nz) > 0.4) continue; // (across it: a street over the railway)
      const u = Math.max(0, Math.min(l, (x - px) * tx + (z - pz) * tz)), dx = px + tx * u - x, dz = pz + tz * u - z, out = dx * nx + dz * nz;
      if (out <= 0 || Math.abs(dx * nz - dz * nx) > 2) continue;
      room = Math.min(room, Math.max(0, out - hw - w - WALL));
    }
    return room;
  };
}
