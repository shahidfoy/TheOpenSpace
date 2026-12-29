import { isRail } from './railGrade.js';

// WHERE A RAISED LINE GOES STRAIGHT INTO A TUNNEL. On the map a bridge often ends on a tunnel's first point: the Manhattan
// Bridge at Chrystie Street, the Docklands railway at Bank's end, Meguro. The one stood 9 m up there, the other lay 7 m down.
// A real one comes down between the two on an open ramp: the last of the bridge is drawn as plain track (railGrade.js brings
// it down), as far out as the first street it goes over, and if that is too near for a train to get down from there, the
// tunnel begins some way further in, before the first street over it. It works on the tile as it comes, so that everyone
// who reads it, the tile next door too, has the same. No three.js in here (test/tunnelRamps.test.js).
const NEAR = 1.5, DEEP = 6.84, OVER = 6.4, UP = 2.5, GRADE = 0.068, CLEAR = 14; // m: ends that meet; a mouth's depth and a bridge's height (railGrade.js); the steepest ramp; how far off a street it stays
const PLAIN = 125, IN = 120, LEAST = 12, STREET = /^(motorway|trunk|primary|secondary|tertiary|minor)$/;
const run = (P) => { const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return d; };
const cross = (a, b, c, d) => { // how far along a-b the line c-d crosses it (0…1), or null
  const ex = b[0] - a[0], ez = b[1] - a[1], fx = d[0] - c[0], fz = d[1] - c[1], den = ex * fz - ez * fx; if (Math.abs(den) < 0.12 * Math.hypot(ex, ez) * Math.hypot(fx, fz) || !den) return null;
  const t = ((c[0] - a[0]) * fz - (c[1] - a[1]) * fx) / den, u = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / den; return t > -1e-3 && t < 1.001 && u > -1e-3 && u < 1.001 ? t : null;
};

// lines: [{ P: [[x, z] in metres], rail, street, bridge, tunnel, layer }] → a Map line → [from its first point, from its last]: how
// many metres of it are open track from there. keep(x, z): a surveyed place, whose railways have heights of their own
export function rampsOf(lines, keep = () => false) {
  const out = new Map(), rails = lines.filter((o) => o.rail), solid = lines.filter((o) => (o.street || o.rail) && !o.tunnel); for (const o of rails) o.d = run(o.P);
  const mouths = [], lev = (o) => (o.bridge ? Math.max(1, o.layer) : 0), at = (o, e) => o.P[e ? o.P.length - 1 : 0], meets = (p, o) => [0, 1].filter((e) => Math.hypot(at(o, e)[0] - p[0], at(o, e)[1] - p[1]) < NEAR);
  // what crosses o, metres along it from its end e: [[how far, what]], the nearest first
  const over = (o, e, W) => { const D = o.d[o.d.length - 1], L = []; for (const w of W) if (w !== o) for (let i = 1; i < o.P.length; i++) for (let j = 1; j < w.P.length; j++) { const t = cross(o.P[i - 1], o.P[i], w.P[j - 1], w.P[j]); if (t != null) { const s = o.d[i - 1] + t * (o.d[i] - o.d[i - 1]); L.push([e ? D - s : s, w]); } } return L.sort((a, b) => a[0] - b[0]); };
  for (const T of rails) if (T.tunnel) for (const e of [0, 1]) { if (keep(...at(T, e))) continue;
    // on along the track in the open
    let p = at(T, e), s = 0, last = T, raised = false, need = 0, way = Infinity; const pieces = [];
    while (s < 260) {
      const next = rails.map((o) => !o.tunnel && o !== last && !pieces.some((q) => q.o === o) ? [o, meets(p, o)] : [o, []]).find(([, m]) => m.length); if (!next) break;
      const [o, [f]] = next, D = o.d[o.d.length - 1]; pieces.push({ o, f, s, D }); if (o.bridge && s < PLAIN) raised = true;
      for (const [d, w] of over(o, f, solid)) { const h = !o.bridge ? (w.street && !w.bridge ? 0 : null) : lev(w) < lev(o) ? OVER + UP * (Math.min(3, lev(o)) - 1) * (w.rail ? 1 : 0) + (w.rail && !lev(w) ? -UP * (Math.min(3, lev(o)) - 1) : 0) : null; if (h == null || (w.rail && d < 3)) continue; if (o.bridge) way = Math.min(way, s + d); need = Math.max(need, (DEEP + h) / GRADE - (s + d) + 6); }
      s += D; p = at(o, 1 - f); last = o;
    }
    if (!raised) continue; // (plain track all the way: it comes down as it is)
    const roof = over(T, e, solid.filter((w) => w.street && !w.bridge))[0], into = Math.min(need, IN, T.d[T.d.length - 1] * 0.45, (roof ? roof[0] : Infinity) - CLEAR);
    mouths.push({ T, e, p: at(T, e), pieces, open: Math.min(PLAIN, way - CLEAR), into: into < LEAST ? 0 : into });
  }
  // (two tracks beside each other: the same for both)
  for (const M of mouths) { const L = mouths.filter((N) => N !== M && Math.hypot(N.p[0] - M.p[0], N.p[1] - M.p[1]) < 22); M.o2 = Math.min(M.open, ...L.map((N) => N.open)); M.i2 = Math.min(M.into, ...L.map((N) => N.into)); }
  for (const M of mouths) {
    const put = (o, e, l) => { if (l < 4) return; let q = out.get(o); if (!q) out.set(o, (q = [0, 0])); q[e] = Math.max(q[e], l); };
    put(M.T, M.e, M.i2);
    for (const { o, f, s, D } of M.pieces) if (o.bridge && M.o2 > s) put(o, f, M.o2 - s > D - 6 ? D : M.o2 - s);
  }
  return out;
}

// a line of the map's own points cut at the given metres along it → [first, middle, last], null where there is none
export function cutLine(L, k, a, b) {
  const d = run(L.map((q) => [q.x * k, q.y * k])), D = d[d.length - 1]; if (a + b >= D - 1) return [L, null, null];
  const at = (s) => { let i = 1; while (i < d.length - 1 && d[i] < s) i++; const f = (s - d[i - 1]) / (d[i] - d[i - 1] || 1), p = L[i - 1], q = L[i]; return [i, { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f }]; };
  const [i, p] = a > 0 ? at(a) : [0, null], [j, q] = b > 0 ? at(D - b) : [L.length, null];
  return [p && [...L.slice(0, i), p], [...(p ? [p] : []), ...L.slice(i, j), ...(q ? [q] : [])], q && [q, ...L.slice(j)]];
}

// the tile's transportation layer with its ramps drawn, to be read just as the layer itself; k: metres to a unit of it; keep: as above
export function withRamps(layer, k, keep) {
  if (!layer) return layer;
  const lines = [], tun = [], up = [];
  for (let f = 0; f < layer.length; f++) { const e = layer.feature(f), p = e.properties; if (e.type !== 2 || p.indoor || !isRail(p)) continue; if (p.brunnel === 'tunnel') tun.push(e); else if (p.brunnel === 'bridge') up.push(e); }
  if (!tun.length || !up.length) return layer; // (nearly every tile)
  for (let f = 0; f < layer.length; f++) { const e = layer.feature(f), p = e.properties, rail = isRail(p), street = STREET.test(p.class); if (e.type !== 2 || p.indoor || (!rail && !street)) continue;
    e.loadGeometry().forEach((g, li) => { if (g.length > 1) lines.push({ f, li, P: g.map((q) => [q.x * k, q.y * k]), rail, street, bridge: p.brunnel === 'bridge', tunnel: p.brunnel === 'tunnel', layer: +p.layer || 0 }); }); }
  const R = rampsOf(lines, keep); if (!R.size) return layer;
  const by = new Map(); for (const [o, q] of R) { let m = by.get(o.f); if (!m) by.set(o.f, (m = new Map())); m.set(o.li, q); }
  const made = [], had = new Map(), like = (e, properties, G) => ({ type: e.type, extent: e.extent, id: e.id, properties, loadGeometry: () => G.map((l) => l.map((q) => ({ x: q.x, y: q.y }))) });
  for (const [f, m] of by) { const e = layer.feature(f), kept = [], open = []; e.loadGeometry().forEach((l, li) => { const q = m.get(li); if (!q) return kept.push(l); const D = run(l.map((v) => [v.x * k, v.y * k])).at(-1), [a, b, c] = q[0] >= D - 1 || q[1] >= D - 1 || q[0] + q[1] >= D - 1 ? [l, null, null] : cutLine(l, k, ...q); if (a) open.push(a); if (b) kept.push(b); if (c) open.push(c); });
    const { brunnel, layer: _, ...plain } = e.properties; had.set(f, like(e, e.properties, kept)); made.push(like(e, plain, open)); }
  return { extent: layer.extent, name: layer.name, version: layer.version, length: layer.length + made.length, feature: (i) => (i < layer.length ? had.get(i) || layer.feature(i) : made[i - layer.length]) };
}
