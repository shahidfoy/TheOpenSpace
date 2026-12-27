import { gradeAt } from './railGrade.js';

// where railway tracks on the ground cross a street: over(pts, run, half its width) → [[from, to] metres along it] where no
// fence or kerb stands. L: the lines as elevate has them (their own-way railways, with their heights)
export function trackGaps(L) {
  const C = 40, grid = new Map();
  for (const o of L) if (o.own && !o.bridge) for (let i = 1; i < o.x.length; i++) {
    if (o.grade && Math.abs(gradeAt(o.grade, o.d[i - 1])) > 1 && Math.abs(gradeAt(o.grade, o.d[i])) > 1) continue;
    for (let a = Math.floor(Math.min(o.x[i - 1], o.x[i]) / C); a <= Math.floor(Math.max(o.x[i - 1], o.x[i]) / C); a++) for (let b = Math.floor(Math.min(o.z[i - 1], o.z[i]) / C); b <= Math.floor(Math.max(o.z[i - 1], o.z[i]) / C); b++) { const k = a + ',' + b, l = grid.get(k); if (l) l.push([o, i]); else grid.set(k, [[o, i]]); }
  }
  return (pts, run, half) => {
    const out = []; if (!grid.size) return out;
    for (let i = 1; i < run.length; i++) {
      const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], ex = pts[i * 2] - ax, ez = pts[i * 2 + 1] - az, l = Math.hypot(ex, ez); if (l < 0.01) continue;
      const seen = new Set();
      for (let a = Math.floor(Math.min(ax, ax + ex) / C); a <= Math.floor(Math.max(ax, ax + ex) / C); a++) for (let b = Math.floor(Math.min(az, az + ez) / C); b <= Math.floor(Math.max(az, az + ez) / C); b++) for (const s of grid.get(a + ',' + b) || []) {
        if (seen.has(s)) continue; seen.add(s);
        const [o, j] = s, cx = o.x[j - 1], cz = o.z[j - 1], fx = o.x[j] - cx, fz = o.z[j] - cz, den = ex * fz - ez * fx; if (Math.abs(den) < 1e-6) continue;
        const u = ((cx - ax) * fz - (cz - az) * fx) / den, w = ((cx - ax) * ez - (cz - az) * ex) / den; if (u < 0 || u > 1 || w < 0 || w > 1) continue;
        if (o.grade && Math.abs(gradeAt(o.grade, o.d[j - 1] + (o.d[j] - o.d[j - 1]) * w)) > 0.6) continue;
        const sin = Math.max(0.35, Math.abs(den) / (l * Math.hypot(fx, fz))), cot = Math.sqrt(1 - sin * sin) / sin, d = run[i - 1] + l * u, r = 2.6 / sin + half * cot; out.push([d - r, d + r]);
      }
    }
    out.sort((p, q) => p[0] - q[0]);
    return out.reduce((A, q) => { const p = A[A.length - 1]; if (p && q[0] < p[1] + 4) p[1] = Math.max(p[1], q[1]); else A.push(q.slice()); return A; }, []);
  };
}
