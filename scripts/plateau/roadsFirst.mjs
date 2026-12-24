// ROADS FIRST. The survey's road surfaces stop where its laser car could not see, and that is just where a street runs
// under a building: Meiji-dori ended at a brick wall, the Ginza line's station, which stands over it on piers. The map
// knows the street goes on (roads-shibuya.json: OpenStreetMap's drivable roads in the square, ODbL, as the game lays
// them: half-width, then x, z, ...). Where one leaves the survey's carriageway and comes back to it within a block, the
// stretch between is laid here, and like any carriageway it opens what stands on it (carve.mjs).
import fs from 'node:fs';
const MAX = 75, STEP = 1.5; // the longest gap taken for one (m)

// levels(x, z) → the survey's carriageway heights there; under(x, z): is a building's footprint over it? (a gap in the
// open is a kerb, an island or a plaza the map's line cuts across, and stays as surveyed). Returns [{ P, N, tri }]
export function missingRoads(levels, under, half) {
  const roads = JSON.parse(fs.readFileSync(new URL('./roads-shibuya.json', import.meta.url), 'utf8')), out = [];
  let metres = 0;
  for (const [lane, ...p] of roads) {
    const hw = lane + (lane > 4.5 ? 1.6 : 0); // (a main road's halves meet in the middle)
    const S = []; // the line, a point every STEP metres: x, z, along, and the survey's height or null
    let s = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.ceil(L / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) { const x = p[i] + ((p[i + 2] - p[i]) * k) / n, z = p[i + 1] + ((p[i + 3] - p[i + 1]) * k) / n, l = levels(x, z); S.push({ x, z, s: s + (L * k) / n, y: l.length ? Math.min(...l) : null }); }
      s += L;
    }
    for (let a = 0; a < S.length; a++) {
      if (S[a].y != null || a === 0) continue;
      let b = a; while (b < S.length && S[b].y == null) b++;
      const A = S[a - 1], B = S[b];
      if (B && B.s - A.s <= MAX && B.s - A.s > 3 && Math.abs(A.y - B.y) < 0.12 * (B.s - A.s) + 0.3 && S.slice(a, b).every((q) => Math.abs(q.x) < half - 5 && Math.abs(q.z) < half - 5) && S.slice(a, b).filter((q) => under(q.x, q.z)).length > (b - a) * 0.4) {
        // (on over the survey's own road a little at both ends: its edge is ragged there, and left holes in Meiji-dori)
        const from = Math.max(0, a - 6), run = S.slice(from, b + 6).filter((q, i) => { const k = from + i; return (k >= a - 1 && k <= b) || q.y != null; }), P = [], N = [], tri = [];
        run.forEach((q, i) => {
          const u = run[Math.max(0, i - 1)], v = run[Math.min(run.length - 1, i + 1)], dx = v.x - u.x, dz = v.z - u.z, l = Math.hypot(dx, dz) || 1, y = (q.y != null && (q.s < A.s || q.s > B.s) ? q.y : A.y + ((B.y - A.y) * (q.s - A.s)) / (B.s - A.s)) + 0.012;
          for (const o of [hw, -hw]) { P.push(q.x - (dz / l) * o, y, q.z + (dx / l) * o); N.push(0, 1, 0); }
          if (i) { const k = i * 2; tri.push(k - 2, k, k - 1, k - 1, k, k + 1); }
        });
        // (wound to face up)
        const nrm = (P[tri[1] * 3 + 2] - P[tri[0] * 3 + 2]) * (P[tri[2] * 3] - P[tri[0] * 3]) - (P[tri[1] * 3] - P[tri[0] * 3]) * (P[tri[2] * 3 + 2] - P[tri[0] * 3 + 2]);
        if (nrm < 0) for (let t = 0; t < tri.length; t += 3) [tri[t + 1], tri[t + 2]] = [tri[t + 2], tri[t + 1]];
        out.push({ P, N, tri, at: [Math.round(A.x), Math.round(A.z), Math.round(B.x), Math.round(B.z)], len: B.s - A.s });
        metres += B.s - A.s;
      }
      a = b;
    }
  }
  console.log(`roads first: ${out.length} gaps in the survey's streets laid, ${metres.toFixed(0)} m: ${out.map((g) => g.at.join(',')).join(' | ')}`);
  return out;
}
