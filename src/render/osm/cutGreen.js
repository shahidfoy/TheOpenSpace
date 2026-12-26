import { areaAt } from './bridgeAreas.js';

// THE PLANTED EDGE OF A CUTTING, where the map has green beside the tracks (the Yamanote line under Harajuku's bridges):
// a hedge along the fence, a tree now and then. Pushes to the tile's items (4 a shrub, 0 a tree)
export function cutGreen(vt, k, S, lines, items, blocked) {
  const areas = [];
  for (const layer of [vt.layers.landcover, vt.layers.landuse]) for (let f = 0; layer && f < layer.length; f++) {
    const e = layer.feature(f); if (e.type !== 3 || !/^(grass|wood|park)$/.test(e.properties.class)) continue;
    for (const r of e.loadGeometry()) { const X = r.map((q) => q.x * k), Z = r.map((q) => q.y * k); areas.push([r.flatMap((q) => [q.x * k, q.y * k]), Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]); }
  }
  const dug = lines.filter((L) => L.own && L.para); if (!areas.length || !dug.length) return;
  const C = 24, grid = new Map();
  for (const L of lines) for (let i = 0, P = L.pts, m = L.hw + (L.sw || 0) + (L.own ? 1.6 : 0.8); i + 3 < P.length; i += 2) {
    const s = [P[i], P[i + 1], P[i + 2] - P[i], P[i + 3] - P[i + 1], m];
    for (let a = Math.floor((Math.min(P[i], P[i + 2]) - m) / C); a <= Math.floor((Math.max(P[i], P[i + 2]) + m) / C); a++) for (let b = Math.floor((Math.min(P[i + 1], P[i + 3]) - m) / C); b <= Math.floor((Math.max(P[i + 1], P[i + 3]) + m) / C); b++) { const q = a + ',' + b, l = grid.get(q); if (l) l.push(s); else grid.set(q, [s]); }
  }
  const taken = (x, z) => (grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(([ax, az, dx, dz, m]) => { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * u - x, az + dz * u - z) < m; }) || blocked(x, z);
  const R = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const L of dug) for (const c of [0, 1]) {
    const P = L.pts, o = (c ? -1 : 1) * (L.hw + 2.9); let to = 0;
    for (let i = 0; i + 3 < P.length; i += 2) {
      if (!L.para[i + c] || !L.para[i + 2 + c]) continue;
      const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], l = Math.hypot(dx, dz); if (l < 0.1) continue;
      for (; to < l; to += 1.3) {
        const x = P[i] + (dx * to) / l - (dz / l) * o, z = P[i + 1] + (dz * to) / l + (dx / l) * o; if (x < 1 || z < 1 || x > S - 1 || z > S - 1 || taken(x, z)) continue;
        const w = Math.sign(o) * 3; if (!areaAt(areas, x, z) && !areaAt(areas, x - (dz / l) * w, z + (dx / l) * w) && !areaAt(areas, x + (dz / l) * w, z - (dx / l) * w)) continue;
        const r = R(x, z); items.push(4, x, z, r * 6.28, 0.7 + r * 0.35, r);
        if (r > 0.88) { const X = x - (dz / l) * w * 0.7, Z = z + (dx / l) * w * 0.7; if (!taken(X, Z)) items.push(0, X, Z, r * 40, 0.8 + (r - 0.88) * 3, r); }
      }
      to -= l;
    }
  }
}

// nothing stands on a railway's tracks on the ground
export function offTracks(lines, items) {
  const C = 32, W = 2.3, grid = new Map();
  for (const L of lines) if (L.own && !L.bridge && !L.paved && L.sub !== 'tram') for (let i = 0, P = L.pts; i + 3 < P.length; i += 2) {
    if (L.rise && Math.min(Math.abs(L.rise[i / 2]), Math.abs(L.rise[i / 2 + 1])) >= 1) continue;
    const s = [P[i], P[i + 1], P[i + 2] - P[i], P[i + 3] - P[i + 1]];
    for (let a = Math.floor((Math.min(P[i], P[i + 2]) - W) / C); a <= Math.floor((Math.max(P[i], P[i + 2]) + W) / C); a++) for (let b = Math.floor((Math.min(P[i + 1], P[i + 3]) - W) / C); b <= Math.floor((Math.max(P[i + 1], P[i + 3]) + W) / C); b++) { const q = a + ',' + b, l = grid.get(q); if (l) l.push(s); else grid.set(q, [s]); }
  }
  if (!grid.size) return;
  let w = 0;
  for (let i = 0; i + 5 < items.length; i += 6) {
    const x = items[i + 1], z = items[i + 2];
    if ((grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(([ax, az, dx, dz]) => { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * u - x, az + dz * u - z) < W; })) continue;
    for (let e = 0; e < 6; e++) items[w + e] = items[i + e];
    w += 6;
  }
  items.length = w;
}
