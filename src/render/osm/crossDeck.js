// WHERE THE TRACKS CROSS A STREET ON THE LEVEL: they come down to it, and the road runs over them on panels laid between
// and beside the rails (they stood up through it like two black kerbs).
const CAR = /^(motorway|trunk|primary|secondary|tertiary|minor|service|busway)$/;
const LIFT = 0.12, PANEL = 0.1; // m: the road over the ground, the panels over the road (about as high as the pavements)

// the box round a line's points [x0, z0, x1, z1]: a tile's every track is held against its every street, and nearly all of
// them are nowhere near each other. (Never kept with the line: a junction may still move its points, osmLayer.js)
export function boxOf(P) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < P.length; i += 2) { const x = P[i], z = P[i + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (z < b[1]) b[1] = z; if (z > b[3]) b[3] = z; }
  return b;
}

// where line R crosses the streets on the level: [{ x, z, top, hw, sin, cos, L }] (top: the rails' height there)
export function streetsOver(R, lines, gnd) {
  const out = []; if (!R.own || R.bridge || R.paved) return out;
  const Q = R.pts, [x0, z0, x1, z1] = boxOf(Q);
  for (const L of lines) {
    if (!CAR.test(L.cls) || L.bridge) continue;
    const P = L.pts, b = boxOf(P); if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue;
    for (let i = 0; i + 3 < P.length; i += 2) if (Math.min(P[i], P[i + 2]) <= x1 && Math.max(P[i], P[i + 2]) >= x0 && Math.min(P[i + 1], P[i + 3]) <= z1 && Math.max(P[i + 1], P[i + 3]) >= z0) for (let j = 0; j + 3 < Q.length; j += 2) {
      if (Math.min(Q[j], Q[j + 2]) > Math.max(P[i], P[i + 2]) || Math.max(Q[j], Q[j + 2]) < Math.min(P[i], P[i + 2]) || Math.min(Q[j + 1], Q[j + 3]) > Math.max(P[i + 1], P[i + 3]) || Math.max(Q[j + 1], Q[j + 3]) < Math.min(P[i + 1], P[i + 3])) continue;
      const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], fx = Q[j + 2] - Q[j], fz = Q[j + 3] - Q[j + 1], l = Math.hypot(ex, ez), m = Math.hypot(fx, fz), den = ex * fz - ez * fx;
      if (l < 0.01 || m < 0.01 || Math.abs(den) / (l * m) < 0.35) continue;
      const a = ((Q[j] - P[i]) * fz - (Q[j + 1] - P[i + 1]) * fx) / den, b = ((Q[j] - P[i]) * ez - (Q[j + 1] - P[i + 1]) * ex) / den; if (a < 0 || a >= 1 || b < 0 || b >= 1) continue;
      const at = (r, k, u) => (r ? r[k / 2] + (r[k / 2 + 1] - r[k / 2]) * u : 0), rise = at(L.riseY, i, a); if (Math.abs(at(R.riseY, j, b) - rise) > 0.7) continue;
      const x = P[i] + ex * a, z = P[i + 1] + ez * a;
      out.push({ x, z, top: gnd(x, z) + rise + LIFT + PANEL + 0.015, hw: L.hw, sin: den / (l * m), cos: (ex * fx + ez * fz) / (l * m), tx: fx / m, tz: fz / m, rise });
    }
  }
  return out;
}

// the track's heights y (its rails are 0.2 over them) brought to the streets it crosses: level over each, eased out over 24 m
export function toStreets(P, y, X) {
  const D = [];
  for (const q of X) {
    let b = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i].x - q.x, P[i].z - q.z); if (d < bd) { bd = d; b = i; } }
    let h = y[b]; for (const e of [b - 1, b + 1]) if (P[e]) { const l = Math.hypot(P[e].x - P[b].x, P[e].z - P[b].z) || 1, u = ((q.x - P[b].x) * (P[e].x - P[b].x) + (q.z - P[b].z) * (P[e].z - P[b].z)) / (l * l); if (u > 0) h = y[b] + (y[e] - y[b]) * Math.min(1, u); }
    const d = q.top - 0.2 - h; if (Math.abs(d) < 0.6) D.push([P[b].s, d, q.hw / Math.abs(q.sin) + 6]);
  }
  if (!D.length) return y;
  return y.map((v, i) => { let w = 0, s = 0, m = 0; for (const [at, d, r] of D) { const k = Math.max(0, Math.min(1, 1 - (Math.abs(P[i].s - at) - r) / 24)), e = k * k * (3 - 2 * k); w += e; s += d * e; m = Math.max(m, e); } return w ? v + (s / w) * m : v; });
}

// the panels over one track at one street: between the rails and 0.75 m beside them, sloping down to the road at both edges
export function panels(B, q, gnd, gauge) {
  const g = gauge / 2, nx = -q.tz, nz = q.tx, cot = q.cos / q.sin, half = (q.hw - 0.02) / Math.abs(q.sin), grey = [0.3, 0.29, 0.28], dark = [0.05, 0.05, 0.055];
  // (o: metres beside the track's middle, e: which of the road's edges, h: over the road)
  const at = (o, e, h) => { const u = e * half + o * cot, x = q.x + q.tx * u + nx * o, z = q.z + q.tz * u + nz * o; return [x, gnd(x, z) + q.rise + LIFT + h, z]; };
  const strip = (o0, h0, o1, h1, col) => { const n = Math.max(1, Math.ceil(half / 1.5)); for (let k = 0; k < n; k++) { const a = -1 + (2 * k) / n, b = -1 + (2 * (k + 1)) / n; B.leaf(at(o0, a, h0), at(o0, b, h0), at(o1, b, h1), at(o1, a, h1), col); } };
  strip(-g + 0.13, PANEL, g - 0.13, PANEL, grey);
  for (const s of [1, -1]) {
    strip(s * (g + 0.06), PANEL, s * (g + 0.75), PANEL, grey); strip(s * (g + 0.75), PANEL, s * (g + 1.6), 0.004, grey);
    strip(s * (g - 0.13), PANEL - 0.03, s * (g + 0.06), PANEL - 0.03, dark); // (the wheels' groove)
  }
}

// is (x, z) on a street at ground level, r m past its edge? (boxes: a Map for one row of questions)
export const inStreet = (lines, x, z, r, boxes) => lines.some((L) => {
  if (!CAR.test(L.cls) || L.bridge) return false;
  const P = L.pts, w = (L.hw || 3) + r, b = boxes.get(P) || boxOf(P); boxes.set(P, b); if (x < b[0] - w || x > b[2] + w || z < b[1] - w || z > b[3] + w) return false;
  for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], u = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if ((P[i] + ex * u - x) ** 2 + (P[i + 1] + ez * u - z) ** 2 < w * w) return true; }
  return false;
});
