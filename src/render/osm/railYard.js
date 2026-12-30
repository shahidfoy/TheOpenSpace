import earcut from 'earcut';

// THE GRAVEL OF A RAILWAY'S OWN GROUND, where the map has it (landuse railway): from track to track and out to the fence.
// The tracks ran over the city's paving stones, each on a strip of ballast of its own.
const CELL = 4, NEAR = 7, LIFT = 0.07; // m: a piece of it; how far from a track it goes; over the ground
const clip = (R, a, b, c) => { const o = []; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c; if (u <= 0) o.push(p); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };

// (in the map worker) the outlines in a tile's metres
export function yardsOf(vt, k) {
  const L = vt.layers.landuse, out = [];
  for (let f = 0; L && f < L.length; f++) { const e = L.feature(f); if (e.type === 3 && e.properties.class === 'railway') for (const r of e.loadGeometry()) if (r.length > 3) out.push(r.flatMap((q) => [q.x * k, q.y * k])); }
  return out;
}

// G: a Geo (railways.js); tracks: { P, y, tunnel }; not where a track goes down into the ground, nor under one up on a bridge
export function* gravel(G, yards, tracks, gnd, S) {
  const pts = new Map(), key = (a, b) => a * 65536 + b, C = 8;
  let n = 0;
  for (const T of tracks) {
    if (T.sub === 'tram' || T.sub === 'monorail') continue;
    for (let i = 0; i + 1 < T.P.length; i++) {
      const p = T.P[i], q = T.P[i + 1], m = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 3)); if ((++n & 127) === 0) yield;
      for (let j = 0; j < m; j++) { const u = j / m, x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u, d = T.y[i] + (T.y[i + 1] - T.y[i]) * u - gnd(x, z), c = key(Math.floor(x / C), Math.floor(z / C)); if (d < -6 || (T.tunnel && d < -4)) continue; const l = pts.get(c); if (l) l.push([x, z, d]); else pts.set(c, [[x, z, d]]); }
    }
  }
  const ok = (x, z) => { let on = false; const a = Math.floor(x / C), b = Math.floor(z / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of pts.get(key(a + i, b + j)) || []) { const d = Math.hypot(q[0] - x, q[1] - z); if (q[2] < -0.35 && d < 5.2) return false; if (d < NEAR && Math.abs(q[2]) < 1.3) on = true; } return on; };
  const done = new Set(), v = (x, z) => [x, gnd(x, z) + LIFT, z], uv = (x, z) => [x / 2.4, z / 2.4];
  for (const Y of yards) {
    const R = []; for (let i = 0; i < Y.length; i += 2) if (!i || Math.hypot(Y[i] - Y[i - 2], Y[i + 1] - Y[i - 1]) > 0.2) R.push([Y[i], Y[i + 1]]);
    if (R.length < 3) continue;
    const xs = R.map((q) => q[0]), zs = R.map((q) => q[1]), i0 = Math.floor(Math.max(0, Math.min(...xs)) / CELL), i1 = Math.floor((Math.min(S, Math.max(...xs)) - 0.01) / CELL), j0 = Math.floor(Math.max(0, Math.min(...zs)) / CELL), j1 = Math.floor((Math.min(S, Math.max(...zs)) - 0.01) / CELL);
    for (let i = i0; i <= i1; i++) {
      yield; let col = null;
      for (let j = j0; j <= j1; j++) {
        const x = i * CELL, z = j * CELL, k = key(i, j); if (done.has(k) || !ok(x + CELL / 2, z + CELL / 2)) continue;
        col ||= clip(clip(R, -1, 0, -x), 1, 0, Math.min(S, x + CELL)); if (col.length < 3) break;
        const P = clip(clip(col, 0, -1, -z), 0, 1, Math.min(S, z + CELL)); if (P.length < 3) continue;
        // (a whole square of it, as most are)
        if (P.length === 4 && P.every(([a, b]) => (a === x || a === x + CELL) && (b === z || b === z + CELL))) { const q = [[x, z], [x, z + CELL], [x + CELL, z + CELL], [x + CELL, z]]; G.quad(...q.map((c) => v(...c)), [0, 1, 0], q.flatMap((c) => uv(...c))); done.add(k); continue; }
        const T = earcut(P.flat()); let area = 0;
        for (let t = 0; t < T.length; t += 3) {
          let [a, b, c] = [P[T[t]], P[T[t + 1]], P[T[t + 2]]]; const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); area += Math.abs(d) / 2; if (Math.abs(d) < 0.02) continue; if (d > 0) [b, c] = [c, b];
          G.quad(v(...a), v(...b), v(...c), v(...c), [0, 1, 0], [...uv(...a), ...uv(...b), ...uv(...c), ...uv(...c)]);
        }
        if (area > CELL * CELL * 0.98) done.add(k);
      }
    }
  }
}
