// The height of floor f (its line P with normals N, heights y, from lo to hi beside it) at (x, z) by its stretch i, or null: not on it
export function onSeg(f, i, x, z) {
  const P = f.P, a = P[i], b = P[i + 1], ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1;
  const t = ((x - a.x) * ex + (z - a.z) * ez) / L2;
  if (f.part && f.P.length === 2) { // (a stretch of a station's hall: between its two ends' own normals, as it is drawn. Square to its line, there was a gap a metre
    // wide right across the outside of a bend, with no floor, and you walked into it as into a wall: the end of Yoyogi-koen's platform was shut off by one)
    const [n, m] = f.N; let u = t;
    for (let k = 0; k < 4; k++) { const w = Math.max(-0.5, Math.min(1.5, u)), nx = n[0] + (m[0] - n[0]) * w, nz = n[1] + (m[1] - n[1]) * w, d = ex * nz - ez * nx; if (Math.abs(d) < 1e-6) break; u = ((x - a.x) * nz - (z - a.z) * nx) / d; }
    const past = 0.05 / Math.sqrt(L2); if (u < -past || u > 1 + past) return null;
    const w = Math.max(0, Math.min(1, u)), nx = n[0] + (m[0] - n[0]) * w, nz = n[1] + (m[1] - n[1]) * w, o = ((x - a.x - ex * w) * nx + (z - a.z - ez * w) * nz) / (nx * nx + nz * nz || 1);
    return o < f.lo - 0.05 || o > f.hi + 0.05 ? null : f.y[0] + (f.y[1] - f.y[0]) * w;
  }
  const past = f.part ? 0.05 : f.plat && !f.under ? 0.3 : Infinity; // (a platform goes no further than it is long: its floor ran on through the air to the end of the grid's cell, over the steps down from its end)
  if ((i === 0 && t * Math.sqrt(L2) < -past) || (i + 2 === P.length && (t - 1) * Math.sqrt(L2) > past)) return null;
  if ((t < -0.12 && i > 0) || (t > 1.12 && i + 2 < P.length)) return null; // (the neighbouring segment's; overlapping a little: on the outside of a bend there was a sliver between the two with no floor, and no train stopped at Shibuya, whose middle is on one)
  const u = Math.max(0, Math.min(1, t)), px = a.x + ex * u, pz = a.z + ez * u;
  if (f.plat) { // across: between the platform's two edge offsets (signed, left +)
    const n = f.N[i], o = (x - px) * n[0] + (z - pz) * n[1];
    if (o < f.lo - 0.05 || o > f.hi + 0.05) return null;
  } else if (Math.hypot(x - px, z - pz) > f.hw + 0.05) return null;
  return f.y[i] + (f.y[i + 1] - f.y[i]) * u;
}
