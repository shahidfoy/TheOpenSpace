import { LEVEL_ON_BRIDGE } from '../../data/levelBridges.js';

// WHERE A STREET CROSSES A RAILWAY'S BRIDGE ON THE LEVEL. The map draws many a railway over a dip or a stream as one long
// bridge, level crossings and all, as south of Shinjuku; taken for a viaduct like the others it stood 6 m up, over the very
// streets that cross it at its rails. Those crossings are known (data/levelBridges.js): round each the track is plain track on the
// ground, and what is left of the bridge between them is a low one, that keeps as level as it can (railGrade.js, osmLayer.js
// bridgeLift). No three.js in here (test/levelBridges.test.js).
const HALF = 11, NEAR = 5, LEAST = 8; // m: the plain track to each side of a crossing; how far off the line it may be mapped; the shortest piece of bridge
const isRail = (p) => (p.class === 'rail' || p.class === 'transit') && !/^(tram|monorail|funicular)$/.test(p.subclass);

// the crossings in and round tile (x, y) of n by n, S metres wide: [[x, z] in its metres]
export function spotsOf(x, y, n, S, list = LEVEL_ON_BRIDGE) {
  const out = [];
  for (let i = 0; i + 1 < list.length; i += 2) {
    const u = ((list[i + 1] / 1e5 + 180) / 360) * n - x; if (u < -0.05 || u > 1.05) continue;
    const s = Math.sin((list[i] / 1e5 / 180) * Math.PI), v = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - y; if (v < -0.05 || v > 1.05) continue;
    out.push([u * S, v * S]);
  }
  return out;
}

// the stretch a..b (metres) of the line L of the map's own points, whose points lie at d along it
function part(L, d, a, b) {
  const at = (s) => { let i = 1; while (i < d.length - 1 && d[i] < s) i++; const f = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); return { x: L[i - 1].x + (L[i].x - L[i - 1].x) * f, y: L[i - 1].y + (L[i].y - L[i - 1].y) * f }; };
  return [at(a), ...L.filter((_, i) => d[i] > a + 0.05 && d[i] < b - 0.05).map((q) => ({ x: q.x, y: q.y })), at(b)];
}
// a bridge's line cut at the crossings on it: { plain: [lines], low: [[line, is its first end by a crossing?, is its last?]] }, or null
export function cutLevel(L, k, spots) {
  const d = [0]; for (let i = 1; i < L.length; i++) d.push(d[i - 1] + Math.hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y) * k);
  const D = d.at(-1), on = [];
  for (const [x, z] of spots) {
    let best = NEAR, s = null;
    for (let i = 1; i < L.length; i++) { const ax = L[i - 1].x * k, az = L[i - 1].y * k, ex = L[i].x * k - ax, ez = L[i].y * k - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(ax + ex * u - x, az + ez * u - z); if (q < best) { best = q; s = d[i - 1] + u * (d[i] - d[i - 1]); } }
    if (s != null) on.push([Math.max(0, s - HALF), Math.min(D, s + HALF)]);
  }
  if (!on.length) return null;
  on.sort((a, b) => a[0] - b[0]);
  const R = []; for (const [a, b] of on) { const q = R.at(-1); if (q && a - q[1] < LEAST) q[1] = Math.max(q[1], b); else R.push([a, b]); }
  if (R[0][0] < LEAST) R[0][0] = 0; if (D - R.at(-1)[1] < LEAST) R.at(-1)[1] = D;
  const low = []; let s = 0; for (const [a, b] of R) { if (a > s) low.push([part(L, d, s, a), s > 0, true]); s = b; } if (s < D) low.push([part(L, d, s, D), true, false]);
  return { plain: R.map(([a, b]) => part(L, d, a, b)), low };
}

// the tile's transportation layer with those bridges so cut (each low piece has low: 1 its first end by a crossing, 2 its last, 3 both)
export function onTheLevel(layer, k, spots) {
  if (!layer || !spots.length) return layer;
  const had = new Map(), made = [], like = (e, properties, G) => ({ type: e.type, extent: e.extent, id: e.id, properties, loadGeometry: () => G.map((l) => l.map((q) => ({ x: q.x, y: q.y }))) });
  for (let f = 0; f < layer.length; f++) {
    const e = layer.feature(f), p = e.properties; if (e.type !== 2 || p.brunnel !== 'bridge' || !isRail(p)) continue;
    const kept = [], open = []; let any = false; const { brunnel, layer: _, ...plain } = p;
    for (const l of e.loadGeometry()) { const c = l.length > 1 && cutLevel(l, k, spots); if (!c) { kept.push(l); continue; } any = true; open.push(...c.plain); for (const [q, a, b] of c.low) made.push(like(e, { ...p, low: (a ? 1 : 0) + (b ? 2 : 0) }, [q])); }
    if (any) { had.set(f, like(e, p, kept)); made.push(like(e, { ...plain, known: 1 }, open)); }
  }
  if (!made.length) return layer;
  return { extent: layer.extent, name: layer.name, version: layer.version, length: layer.length + made.length, feature: (i) => (i < layer.length ? had.get(i) || layer.feature(i) : made[i - layer.length]) };
}

// how high a low bridge stands over the ground g at each of its points (at: metres along; low as above; rise: what it needs over
// its streets): straight from end to end over the dips, down to a crossing no steeper than 1 in 20
export function lowRise(g, at, rise, low) {
  const m = g.length, T = at[m - 1] || 1, need = Array.from(g, (v, i) => v + Math.max(0, rise[i])), a = need[0], b = need[m - 1], H = need.map((v, i) => Math.max(v, a + ((b - a) * at[i]) / T));
  for (let i = 1; i < m; i++) H[i] = Math.max(H[i], H[i - 1] - 0.015 * (at[i] - at[i - 1]));
  for (let i = m - 2; i >= 0; i--) H[i] = Math.max(H[i], H[i + 1] - 0.015 * (at[i + 1] - at[i]));
  return H.map((v, i) => Math.max(need[i], Math.min(v, low & 1 ? a + 0.05 * at[i] : 1e9, low & 2 ? b + 0.05 * (T - at[i]) : 1e9)) - g[i]);
}
