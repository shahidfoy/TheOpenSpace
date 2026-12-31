// THE SIDES OF A RAISED RAILWAY OR ROAD, SOLID. On its way up to a bridge, and all along where it runs high through a town,
// the map's railway stands between walls that go down to the street (osmWorker.js draws them, and says in L.bank how far out
// they stand: 0 where there is none). They were only drawn: on foot you went in through the railway's wall by Miyashita and
// out of its other side.
const STEP = 0.7, HALF = 0.15; // lower than this it is a step, not a wall; half its thickness (m)

// the walls of a line as [x0, z0, x1, z1, foot, top], in its tile's metres; gnd(x, z): how high the ground is there
export function bankWalls(L, gnd, skip = null) {
  const out = [], P = L.pts, B = L.bank, Y = L.riseY, n = P.length / 2;
  if (!B || !Y) return out;
  // (out from the line at a point: square to it, and at a bend so far that both stretches keep their distance)
  const at = (i, c) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), u = [P[i * 2] - P[a * 2], P[i * 2 + 1] - P[a * 2 + 1]], v = [P[b * 2] - P[i * 2], P[b * 2 + 1] - P[i * 2 + 1]];
    const lu = Math.hypot(...u), lv = Math.hypot(...v), p = lu > 1e-4 ? u.map((q) => q / lu) : v.map((q) => q / (lv || 1)), q = lv > 1e-4 ? v.map((e) => e / lv) : p;
    let nx = -(p[1] + q[1]), nz = p[0] + q[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const k = (B[i * 2 + c] / Math.max(0.5, -nx * p[1] + nz * p[0])) * (c ? -1 : 1);
    return [P[i * 2] + nx * k, P[i * 2 + 1] + nz * k];
  };
  for (const c of [0, 1]) for (let i = 0; i + 1 < n; i++) {
    if (!B[i * 2 + c] || !B[i * 2 + 2 + c]) continue;
    let y0 = Y[i], y1 = Y[i + 1], a = at(i, c), b = at(i + 1, c);
    if (Math.max(y0, y1) < STEP || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) continue;
    // (from where it is higher than a step; in pieces of 8 m or so: a sloping one is no taller than it is there)
    const from = y0 < STEP ? (STEP - y0) / (y1 - y0) : 0, to = y1 < STEP ? (y0 - STEP) / (y0 - y1) : 1, m = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) * (to - from)) / 8));
    for (let k = 0; k < m; k++) {
      const p = (f) => { const u = from + ((to - from) * f) / m, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, cx = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * u, cz = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * u; return [x, z, gnd(x, z), gnd(cx, cz) + y0 + (y1 - y0) * u]; }, s = p(k), e = p(k + 1);
      if (skip?.((s[0] + e[0]) / 2, (s[1] + e[1]) / 2)) continue;
      // (a little under what lies on it, so whoever is up there never meets it)
      const lo = Math.min(s[2], e[2]) - 0.5, hi = Math.min(s[3], e[3]) - 0.1;
      if (hi - lo > STEP + 0.3) out.push([s[0], s[1], e[0], e[1], lo, hi]);
    }
  }
  return out;
}

// WHERE A STREET GOES THROUGH: a road or a path that runs into a wall at its own height goes on under the railway (the map
// says no more than that it does), so it is open there, as wide as the street. ways: { pts, rise, hw }; gnd as above
export function openings(walls, ways, gnd) {
  const C = 32, cells = new Map(), gaps = [], key = (x, z) => Math.floor(x / C) * 65536 + Math.floor(z / C);
  const over = (x0, z0, x1, z1, f) => { for (let i = Math.floor(Math.min(x0, x1) / C); i <= Math.floor(Math.max(x0, x1) / C); i++) for (let j = Math.floor(Math.min(z0, z1) / C); j <= Math.floor(Math.max(z0, z1) / C); j++) f(i * 65536 + j); };
  for (const w of walls) over(w[0], w[1], w[2], w[3], (k) => { const l = cells.get(k); if (l) l.push(w); else cells.set(k, [w]); });
  if (!cells.size) return walls;
  for (const { pts: P, rise, hw } of ways) for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], az = P[i + 1], ex = P[i + 2] - ax, ez = P[i + 3] - az, le = Math.hypot(ex, ez); if (le < 0.05) continue;
    over(ax, az, ax + ex, az + ez, (k) => {
      for (const w of cells.get(k) || []) {
        const fx = w[2] - w[0], fz = w[3] - w[1], d = ex * fz - ez * fx, lf = Math.hypot(fx, fz); if (Math.abs(d) < 1e-6) continue;
        const u = ((w[0] - ax) * fz - (w[1] - az) * fx) / d, v = ((w[0] - ax) * ez - (w[1] - az) * ex) / d; if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) continue;
        const x = ax + ex * u, z = az + ez * u, y = gnd(x, z) + (rise ? rise[i / 2] + (rise[i / 2 + 1] - rise[i / 2]) * u : 0);
        if (y + 1.8 > w[4] && y < w[5] - 0.4) gaps.push([x, z, (hw + 0.6) / Math.max(0.35, Math.abs(d) / (le * lf)), y]);
      }
    });
  }
  if (!gaps.length) return walls;
  const at = new Map(); for (const g of gaps) over(g[0] - g[2], g[1] - g[2], g[0] + g[2], g[1] + g[2], (k) => { const l = at.get(k); if (l) l.push(g); else at.set(k, [g]); });
  const near = (w, g) => { const ex = w[2] - w[0], ez = w[3] - w[1], u = Math.max(0, Math.min(1, ((g[0] - w[0]) * ex + (g[1] - w[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(w[0] + ex * u - g[0], w[1] + ez * u - g[1]) < g[2] && g[3] < w[5] - 0.4; };
  return walls.filter((w) => { let open = false; over(w[0], w[1], w[2], w[3], (k) => { open ||= (at.get(k) || []).some((g) => near(w, g)); }); return !open; });
}

// the same as something to run into: its four corners in plan
export function wallPoly(x0, z0, x1, z1) {
  const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / l) * HALF, nz = ((x1 - x0) / l) * HALF;
  return new Float32Array([x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, x0 - nx, z0 - nz]);
}
