import { piece, frameOf } from './stationStairs.js';

// THE WAY DOWN TO A STATION IN A RAILWAY'S CUTTING (railCuts.js): from the street a few steps up over the parapet of the
// cutting's wall, a footbridge out over the platform, and a flight down along it. Laid out as stationStairs.js draws them.
const SLOPE = 0.6, HW = 0.8, OVER = 1.2; // (OVER: the footbridge over the street, clear of the parapet and the trains' wire)

const off = (L, x, z) => { // how far (x, z) is from a line's middle, and how high the line runs there
  let bd = 1e9, y = 0;
  const P = L.pts, R = L.riseY;
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], u = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(P[i] + ex * u - x, P[i + 1] + ez * u - z);
    if (d < bd) { bd = d; y = R ? R[i / 2] + (R[i / 2 + 1] - R[i / 2]) * u : 0; }
  }
  return [bd, y];
};
export const nearLine = (L, x, z, r) => off(L, x, z)[0] < r;
// the height of the rails at a place, or null off the tracks
export const railAt = (lines, x, z, gnd) => { for (const L of lines) if (L.own) { const [d, y] = off(L, x, z); if (d < 2.4) return gnd(x, z) + y + 0.3; } return null; };
export const nearCut = (L, x, z) => { const [d, y] = off(L, x, z); return y < -0.05 && d < 9; };
// where the parapets of a line's cutting stand, as what keeps you out of it: [x, z, y, x, z, y]
export function cutGuards(L, gnd) {
  const out = []; if (!L.para || !L.riseY) return out;
  const P = L.pts, n = P.length / 2, o = L.hw + 1.15, at = (i, sd) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1, x = P[i * 2] - (dz / l) * o * sd, z = P[i * 2 + 1] + (dx / l) * o * sd; return [x, z, gnd(x, z)]; };
  for (const c of [0, 1]) for (let i = 0; i + 1 < n; i++) if (L.para[i * 2 + c] && L.para[i * 2 + 2 + c]) out.push([...at(i, c ? -1 : 1), ...at(i + 1, c ? -1 : 1)]);
  return out;
}
// o: { P, N, y, side, o0, o1, S, gnd, inCut(x, z), solid(x, z, y), road(x, z), rail(x, z) → its height or null } → { pieces, hole: null }, or null
export function cutStair({ P, N, y, side, o0, o1, S, gnd, inCut, solid, road, rail, square }) {
  const m = P.length >> 1, deep = gnd(P[m].x, P[m].z) - y[m];
  if (deep < 0.9) return null;
  const at = frameOf(P, N), L = P[P.length - 1].s - P[0].s, mid = side * Math.max(Math.abs(o0) + 1, Math.min(Math.abs(o1) - HW - 0.1, (Math.abs(o0) + Math.abs(o1)) / 2 + 0.4));
  for (let k = 0; k < 40; k++) {
    const s = L / 2 + (k & 1 ? -1 : 1) * (k >> 1) * 5; if (s < 12 || s > L - 12) continue;
    for (const out of [side, -side]) {
      const q0 = at(s, mid), top = gnd(q0.x, q0.z) + OVER; let w = 0, ok = true;
      for (; w < 34; w++) { const q = at(s, mid + out * w); if (q.x < 0 || q.z < 0 || q.x > S || q.z > S || solid(q.x, q.z, top) || (w && (rail(q.x, q.z) ?? -1e4) + 5 > top)) { ok = false; break; } /* (a train and its wire pass under it) */ if (w > 1 && !inCut(q.x, q.z)) break; }
      if (!ok || w >= 34) continue;
      const land = [0, 1, 2, 3, 4].map((e) => at(s, mid + out * (w + 0.6 + e * 0.5))), e = land[4];
      if (land.some((q) => solid(q.x, q.z, top - OVER) || road(q.x, q.z))) continue;
      for (const d of [1, -1]) {
        const run = Math.ceil((top - y[m]) / SLOPE); if (s + d * (run + 2) < 1 || s + d * (run + 2) > L - 1) continue;
        const n = Math.max(2, Math.ceil((w + 0.6 + HW) / 2)), D = Array.from({ length: n + 1 }, (_, i) => at(s, mid + out * (w + 0.6) * (1 - i / n) - (i === n ? out * HW : 0)));
        const end = at(s + d * (run + HW), mid), yEnd = y[end.i] + (y[end.i + 1] - y[end.i]) * end.f, F = Array.from({ length: run + 1 }, (_, i) => at(s + d * (HW + i), mid));
        // (not up through a bridge that lies over the tracks there: overCuts.js)
        if (square && (D.some((q) => square(q.x, q.z)) || F.some((q, i) => top + ((yEnd - top) * i) / run > gnd(q.x, q.z) - 3.4 && square(q.x, q.z)))) continue;
        const g = gnd(e.x, e.z) + 0.12;
        return { hole: null, dir: d, pieces: [piece('deck', HW, D, D.map(() => top)), piece('flight', HW, F, F.map((_, i) => top + ((yEnd - top) * i) / run)), piece('flight', HW, land, land.map((_, i) => top + ((g - top) * i) / 4))] };
      }
    }
  }
  return null;
}
