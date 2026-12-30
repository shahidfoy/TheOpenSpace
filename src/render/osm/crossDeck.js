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
      out.push({ x, z, top: gnd(x, z) + rise + LIFT + PANEL + 0.015, hw: L.hw, sin: den / (l * m), cos: (ex * fx + ez * fz) / (l * m), tx: fx / m, tz: fz / m, rx: ex / l, rz: ez / l, rise });
    }
  }
  return out;
}

// the track's heights y (its rails are 0.2 over them) brought to the streets it crosses: level over each, eased out over 24 m
// (and sloping with the road there, q.tilt m up per m along the track: over a street on a hillside one side of it hung in the
// air, and the other lay under the asphalt)
const dirAt = (P, b, q) => { const a = P[Math.max(0, b - 1)], c = P[Math.min(P.length - 1, b + 1)]; return (c.x - a.x) * q.tx + (c.z - a.z) * q.tz < 0 ? -1 : 1; };
export function toStreets(P, y, X) {
  const D = [];
  for (const q of X) {
    let b = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i].x - q.x, P[i].z - q.z); if (d < bd) { bd = d; b = i; } }
    let h = y[b]; for (const e of [b - 1, b + 1]) if (P[e]) { const l = Math.hypot(P[e].x - P[b].x, P[e].z - P[b].z) || 1, u = ((q.x - P[b].x) * (P[e].x - P[b].x) + (q.z - P[b].z) * (P[e].z - P[b].z)) / (l * l); if (u > 0) h = y[b] + (y[e] - y[b]) * Math.min(1, u); }
    if (Math.abs(q.top - 0.2 - h) < 0.6) D.push([P[b].s + ((q.x - P[b].x) * q.tx + (q.z - P[b].z) * q.tz) * dirAt(P, b, q), q.top - 0.2, q.hw / Math.abs(q.sin) + 6, (q.tilt || 0) * dirAt(P, b, q)]);
  }
  if (!D.length) return y;
  return y.map((v, i) => { let w = 0, s = 0, m = 0; for (const [at, d, r, tilt] of D) { const o = P[i].s - at, k = Math.max(0, Math.min(1, 1 - (Math.abs(o) - r) / 24)), e = k * k * (3 - 2 * k); w += e; s += (d + tilt * Math.max(-r, Math.min(r, o)) - v) * e; m = Math.max(m, e); } return w ? v + (s / w) * m : v; });
}

// the crossings of tracks side by side on one street, each lot in order along it. (The map may cut a street in two between
// two tracks, or draw the second half the other way round.)
export function together(X) {
  const left = new Set(X), out = [];
  for (const q of X) {
    if (!left.delete(q)) continue;
    const G = [q], { rx, rz } = q, u = (p) => (p.x - q.x) * rx + (p.z - q.z) * rz;
    for (let more = true; more;) {
      more = false;
      for (const p of left) {
        if (Math.abs((p.x - q.x) * rz - (p.z - q.z) * rx) > 3 || Math.abs(p.rx * rx + p.rz * rz) < 0.94 || Math.abs(p.rise - q.rise) > 0.3) continue;
        if (!G.some((e) => Math.abs(u(e) - u(p)) * Math.abs(p.sin) < 9.5)) continue;
        left.delete(p); G.push(p); more = true;
      }
    }
    out.push(G.sort((a, b) => u(a) - u(b)).map((p) => (p === q ? p : { ...p, rx, rz })));
  }
  return out;
}

// ONE SURFACE OVER ALL THE TRACKS OF A CROSSING, from kerb to kerb and along the tracks at both its ends, flush with their
// rails and as high as the road is really drawn. (Each track had panels of its own, laid by the ground: on a road that is
// smoother than the ground one half lay under the asphalt, and the other stuck out of it like planks thrown down.)
// X: what streetsOver found, each with its gauge; high(x, z): the road as drawn; paint: { road, walk } (trackDecks.js);
// railY(q, x, z): the top of q's rails there, as they are laid; known(x, z): is the road there known yet? paved(x, z): is a pavement drawn there? (the rails lay under it: it goes on over that too, to its far edge)
const STEEL = [0.34, 0.34, 0.35], WHITE = [0.72, 0.72, 0.7];
const WALK = 4.4; // m: a painted crossing's pavement, beside the road
export function* surfaces(B, X, high, paint, paved = () => false, railY = (q) => q.top - 0.015, known = null) {
  const grey = [0.115, 0.112, 0.11], path = [0.17, 0.167, 0.16], dark = [0.035, 0.035, 0.038];
  for (const G of together(X)) {
    yield;
    const a = G[0], nx = -a.rz, nz = a.rx, W = Math.max(...G.map((q) => q.hw)) - 0.02;
    // (wait for the road as it is drawn, all round it: while it was not known yet a guess took its place, and the asphalt came through)
    if (known) { const R = W + 7, l0 = (G[0].x - a.x) * a.rx + (G[0].z - a.z) * a.rz - 16, l1 = (G.at(-1).x - a.x) * a.rx + (G.at(-1).z - a.z) * a.rz + 16; for (let u = l0; u <= l1; u += 1.5) for (let v = -R; v <= R; v += 1.5) while (!known(a.x + a.rx * u + nx * v, a.z + a.rz * u + nz * v)) yield; }
    // (v: m across the road; q's track there is k·v further along it)
    const k = (q) => (q.tx * a.rx + q.tz * a.rz) / (q.tx * nx + q.tz * nz), e = (q) => (q.g / 2 + 0.9) / Math.abs(q.tx * nx + q.tz * nz);
    const lie = G.map((q) => (q.x - a.x) * a.rx + (q.z - a.z) * a.rz), off = G.map((q) => (q.x - a.x) * nx + (q.z - a.z) * nz);
    // (its ends run along the outermost track there: near a switch that is not the same one all the way across)
    const side = (sg, v, m = 0) => { const s = G.reduce((b, q, i) => { const w = lie[i] + k(q) * (v - off[i]) + sg * (e(q) + m); return sg < 0 ? Math.min(b, w) : Math.max(b, w); }, sg < 0 ? Infinity : -Infinity); return [a.x + nx * v + a.rx * s, a.z + nz * v + a.rz * s]; };
    // the rails' height at u along the road, v across it: from track to track (railY(q, v): one's own, as it is laid)
    const rail = (u, v) => { let lo = -1, hi = -1, dl = Infinity, dh = Infinity; for (let i = 0; i < G.length; i++) { const w = u - lie[i] - k(G[i]) * (v - off[i]); if (w >= 0 && w < dl) { dl = w; lo = i; } if (w < 0 && -w < dh) { dh = -w; hi = i; } } const y = (i) => railY(G[i], a.x + nx * v + a.rx * (lie[i] + k(G[i]) * (v - off[i])), a.z + nz * v + a.rz * (lie[i] + k(G[i]) * (v - off[i]))); if (lo < 0) return y(hi); if (hi < 0) return y(lo); const p = y(lo); return p + ((y(hi) - p) * dl) / (dl + dh); };
    // the surface: level with them, and never under the road
    const lift = (x, z, h) => { const u = (x - a.x) * a.rx + (z - a.z) * a.rz, v = (x - a.x) * nx + (z - a.z) * nz; return Math.max(high(x, z) + a.rise + 0.03, rail(u, v)) + h; };
    const band = function* (v0, v1, col, up = 0) {
      const n = Math.max(1, Math.ceil((v1 - v0) / 1.4)), had = [];
      for (let r = 0; r <= n; r++) {
        const v = v0 + ((v1 - v0) * r) / n, L = side(-1, v), R = side(1, v), m = Math.max(1, Math.round((lie.at(-1) + 2 * e(a)) / 1.6)), row = [];
        const put = (x, w, on) => { row.push([x, on ? lift(x, w, up) : high(x, w) + a.rise + 0.004 + up, w]); }, away = (e) => 0.9 + 5 * Math.max(0, lift(...e, 0) - high(...e) - a.rise - 0.1); // (up to it over 0.9 m, more where it is high)
        put(...side(-1, v, away(L)), false); for (let c = 0; c <= m; c++) put(L[0] + ((R[0] - L[0]) * c) / m, L[1] + ((R[1] - L[1]) * c) / m, true); put(...side(1, v, away(R)), false); had.push(row);
        if ((r & 3) === 3) yield;
      }
      for (let r = 0; r < n; r++) for (let c = 0; c + 1 < had[r].length; c++) B.leaf(had[r][c], had[r + 1][c], had[r + 1][c + 1], had[r][c + 1], col);
    };
    yield* band(-W, W, paint?.road || grey);
    const out = [-1, 1].map((sg) => { let o = 0; for (let d = 0.3; d < 5.4; d += 0.4) { const v = sg * (W + d); if (!G.every((q, i) => { const s = lie[i] + k(q) * (v - off[i]); return paved(a.x + nx * v + a.rx * s, a.z + nz * v + a.rz * s); })) break; o = d; } return o < 0.8 ? 0 : o; });
    if (paint) out.fill(WALK);
    if (out[0]) yield* band(-W - out[0], -W, paint?.walk || path); if (out[1]) yield* band(W, W + out[1], paint?.walk || path);
    // each rail's head, flush, and the groove for the wheels inside it; the lines along a painted road
    const line = (i, o0, o1, V0, V1, over, col) => { const q = G[i], c = 1 / Math.abs(q.tx * nx + q.tz * nz); const n = Math.ceil((V1 - V0) / 1.4), at = (r, o) => { const v = V0 + ((V1 - V0) * r) / n, s = lie[i] + k(q) * (v - off[i]) + o * c, x = a.x + nx * v + a.rx * s, w = a.z + nz * v + a.rz * s; return [x, lift(x, w, over), w]; }; for (let r = 0; r < n; r++) B.leaf(at(r, o0), at(r + 1, o0), at(r + 1, o1), at(r, o1), col); };
    for (const [V0, V1] of [[-W, W], [-W - out[0], -W], [W, W + out[1]]]) if (V1 > V0) for (let i = 0; i < G.length; i++) for (const g of [-1, 1]) {
      const r = (g * G[i].g) / 2; line(i, r - 0.04, r + 0.04, V0, V1, 0.004, STEEL); line(i, r - g * 0.11, r - g * 0.04, V0, V1, 0.003, dark);
    }
    if (paint) for (const v of [-W, W - 0.16]) yield* band(v, v + 0.16, WHITE, 0.003);
  }
}

// is (x, z) on a street at ground level, r m past its edge? (boxes: a Map for one row of questions)
export const inStreet = (lines, x, z, r, boxes) => lines.some((L) => {
  if (!CAR.test(L.cls) || L.bridge) return false;
  const P = L.pts, w = (L.hw || 3) + r, b = boxes.get(P) || boxOf(P); boxes.set(P, b); if (x < b[0] - w || x > b[2] + w || z < b[1] - w || z > b[3] + w) return false;
  for (let i = 0; i + 3 < P.length; i += 2) { const ex = P[i + 2] - P[i], ez = P[i + 3] - P[i + 1], u = Math.max(0, Math.min(1, ((x - P[i]) * ex + (z - P[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if ((P[i] + ex * u - x) ** 2 + (P[i + 1] + ez * u - z) ** 2 < w * w) return true; }
  return false;
});
