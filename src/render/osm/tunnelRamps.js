import { isRail } from './railGrade.js';
import { onKeio } from '../../data/shibuyaKeio.js';

// WHERE A RAISED LINE GOES STRAIGHT INTO A TUNNEL. On the map a bridge often ends on a tunnel's first point: the Manhattan
// Bridge at Chrystie Street, the Docklands railway at Bank's end, Meguro. The one stood 9 m up there, the other lay 7 m down.
// A real one comes down between the two on an open ramp: the last of the bridge is drawn as plain track (railGrade.js brings
// it down), as far out as the first street it goes over, and if that is too near for a train to get down from there, the
// tunnel begins some way further in, before the first street over it. It works on the tile as it comes, so that everyone
// who reads it, the tile next door too, has the same. No three.js in here (test/tunnelRamps.test.js).
const NEAR = 1.5, DEEP = 6.84, OVER = 6.4, UP = 2.5, GRADE = 0.068, CLEAR = 14; // m: ends that meet; a mouth's depth and a bridge's height (railGrade.js); the steepest ramp; how far off a street it stays
const PLAIN = 125, IN = 120, LEAST = 12, GAP = 45, SHED = 160, STREET = /^(motorway|trunk|primary|secondary|tertiary|minor)$/;
const CRUMB = 6; // m: a tunnel no longer than this, with open track at both its ends, is none
const run = (P) => { const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return d; };
const cross = (a, b, c, d) => { // how far along a-b the line c-d crosses it (0…1), or null
  const ex = b[0] - a[0], ez = b[1] - a[1], fx = d[0] - c[0], fz = d[1] - c[1], den = ex * fz - ez * fx; if (Math.abs(den) < 0.12 * Math.hypot(ex, ez) * Math.hypot(fx, fz) || !den) return null;
  const t = ((c[0] - a[0]) * fz - (c[1] - a[1]) * fx) / den, u = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / den; return t > -1e-3 && t < 1.001 && u > -1e-3 && u < 1.001 ? t : null;
};

// lines: [{ P: [[x, z] in metres], rail, street, bridge, tunnel, layer }] → a Map line → [from its first point, from its last]: how
// many metres of it are open track from there. keep(x, z): a surveyed place, whose railways have heights of their own
// cut(x, z): is that where the tile cuts its lines off? Two that are cut off at one spot there needn't be one line: the Jubilee Line
// under Waterloo East's viaduct had a ramp up to it)
export function rampsOf(lines, keep = () => false, cut = () => false) {
  const out = new Map(), rails = lines.filter((o) => o.rail), solid = lines.filter((o) => (o.street || o.rail) && !o.tunnel); for (const o of rails) o.d = run(o.P);
  const mouths = [], lev = (o) => (o.bridge ? Math.max(1, o.layer) : 0), at = (o, e) => o.P[e ? o.P.length - 1 : 0], meets = (p, o) => [0, 1].filter((e) => Math.hypot(at(o, e)[0] - p[0], at(o, e)[1] - p[1]) < NEAR);
  // what crosses o, metres along it from its end e: [[how far, what]], the nearest first
  const over = (o, e, W) => { const D = o.d[o.d.length - 1], L = []; for (const w of W) if (w !== o) for (let i = 1; i < o.P.length; i++) for (let j = 1; j < w.P.length; j++) { const t = cross(o.P[i - 1], o.P[i], w.P[j - 1], w.P[j]); if (t != null) { const s = o.d[i - 1] + t * (o.d[i] - o.d[i - 1]); L.push([e ? D - s : s, w]); } } return L.sort((a, b) => a[0] - b[0]); };
  for (const T of rails) if (T.tunnel) for (const e of [0, 1]) { if (keep(...at(T, e)) || cut(...at(T, e))) continue;
    // (a few metres in the open between two tunnels, as at Shinsen: roofed over, railways.js lid)
    { const p = at(T, e), g = rails.find((o) => !o.tunnel && !o.bridge && o.d[o.d.length - 1] <= GAP && meets(p, o).length); if (g && rails.some((U) => U.tunnel && U !== T && meets(at(g, 1 - meets(p, g)[0]), U).length)) continue; }
    // on along the track in the open
    let p = at(T, e), s = 0, last = T, raised = false, need = 0, way = Infinity; const pieces = [];
    while (s < 260) {
      const next = rails.map((o) => !o.tunnel && o !== last && !pieces.some((q) => q.o === o) ? [o, meets(p, o)] : [o, []]).find(([, m]) => m.length); if (!next) break;
      const [o, [f]] = next, D = o.d[o.d.length - 1]; pieces.push({ o, f, s, D }); if (o.bridge && s < PLAIN) raised = true;
      for (const [d, w] of over(o, f, solid)) { const h = !o.bridge ? (w.street && !w.bridge ? 0 : null) : lev(w) < lev(o) ? OVER + UP * (Math.min(3, lev(o)) - 1) * (w.rail ? 1 : 0) + (w.rail && !lev(w) ? -UP * (Math.min(3, lev(o)) - 1) : 0) : null; if (h == null || (w.rail && d < 3)) continue; if (o.bridge) way = Math.min(way, s + d); need = Math.max(need, (DEEP + h) / GRADE - (s + d) + 6); }
      s += D; p = at(o, 1 - f); last = o;
    }
    if (!raised && need < LEAST) continue; // (plain track all the way, and room enough: it comes down as it is)
    const roof = over(T, e, solid.filter((w) => w.street && !w.bridge))[0], into = Math.min(need, IN, T.d[T.d.length - 1] * (rails.some((U) => U.tunnel && U !== T && meets(at(T, 1 - e), U).length) ? 0.85 : 0.45), /* (all but the end of a piece that goes on as another) */ (roof ? roof[0] : Infinity) - CLEAR);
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

// A RAISED LINE THROUGH A BUILDING is a tunnel on the map too, but one above the street (layer 1 and up): the Ginza line's
// depot in Shibuya Mark City, Osaka's Umeda, Gleisdreieck in Berlin. Laid under the ground like the others, the trains fell
// from their viaduct into the cellar at its wall. They go on as they came: on a bridge (from which a ramp may lead down to a real tunnel, below), or on the ground.
// And one with no level at all, a short one with no street over it, is track on the ground in a shed or under a house: the
// platforms of Shinjuku, the depots of half the world's trains. (A tram's short underpass likewise: it has no ramps; and its depot, however long.)
// lines as above → a Map line → 'bridge' or 'plain'. ext: the tile's side (m), past which nobody knows how a line goes on (a crumb of a tunnel, two metres long, goes with what it is part of)
const shed = (o, lines) => { const l = run(o.P).at(-1); return l < 6 || (l <= SHED && !lines.some((w) => w.street && !w.tunnel && !w.bridge && o.P.some((p, i) => i && w.P.some((q, j) => j && cross(o.P[i - 1], p, w.P[j - 1], q) != null)))); };
export function indoors(lines, ext = Infinity) {
  const out = new Map(), T = lines.filter((o) => o.rail && o.tunnel && (o.layer > 0 || (o.tram ? (o.yard && !o.layer) || run(o.P).at(-1) <= SHED : run(o.P).at(-1) < CRUMB || (!o.layer && shed(o, lines))))), rest = T.length ? lines.filter((o) => o.rail && !T.includes(o)) : [], tips = (o) => [o.P[0], o.P[o.P.length - 1]], meet = (a, b) => tips(a).some((p) => tips(b).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < NEAR)),
    onto = (a, b) => tips(a).some(([x, z]) => b.P.some((q, i) => { if (!i) return false; const o = b.P[i - 1], ex = q[0] - o[0], ez = q[1] - o[1], u = Math.max(0, Math.min(1, ((x - o[0]) * ex + (z - o[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(o[0] + ex * u - x, o[1] + ez * u - z) < NEAR; })); // (a siding's switch, on the middle of another)
  const left = new Set(T);
  for (const o of T) { if (!left.delete(o)) continue;
    const L = [o]; for (const a of L) for (const b of left) if (onto(a, b) || onto(b, a)) { left.delete(b); L.push(b); }
    const on = rest.filter((r) => L.some((a) => meet(a, r))), off = L.some((a) => tips(a).some(([x, z]) => x <= 0 || z <= 0 || x >= ext || z >= ext));
    const as = on.some((r) => r.bridge) ? 'bridge' : on.some((r) => r.tunnel) ? null : on.length ? 'plain' : off && L.some((a) => a.layer > 0) ? 'bridge' : null;
    if (as) for (const a of L) out.set(a, as);
  }
  return out;
}
const linesOf = (layer, k, want, trams = false) => { const out = []; for (let f = 0; f < layer.length; f++) { const e = layer.feature(f), p = e.properties, tram = trams && p.subclass === 'tram', rail = isRail(p) || tram, street = STREET.test(p.class); if (e.type !== 2 || p.indoor || !want(rail, street)) continue;
  e.loadGeometry().forEach((g, li) => { if (g.length > 1) out.push({ f, li, P: g.map((q) => [q.x * k, q.y * k]), rail, street, tram, yard: p.service === 'yard', bridge: p.brunnel === 'bridge', tunnel: p.brunnel === 'tunnel', layer: +p.layer || 0 }); }); } return out; };
const like = (e, properties, G) => ({ type: e.type, extent: e.extent, id: e.id, properties, loadGeometry: () => G.map((l) => l.map((q) => ({ x: q.x, y: q.y }))) });
const withMore = (layer, had, made) => ({ extent: layer.extent, name: layer.name, version: layer.version, length: layer.length + made.length, feature: (i) => (i < layer.length ? had.get(i) || layer.feature(i) : made[i - layer.length]) });
function outOfCellar(layer, k) {
  let any = false; for (let f = 0; f < layer.length && !any; f++) { const p = layer.feature(f).properties; any = p.brunnel === 'tunnel' && (p.subclass === 'tram' || isRail(p)); } if (!any) return layer;
  const R = indoors(linesOf(layer, k, (rail, street) => rail || street, true), (layer.feature(0).extent || 4096) * k); if (!R.size) return layer;
  const by = new Map(), had = new Map(), made = []; for (const [o, as] of R) { let m = by.get(o.f); if (!m) by.set(o.f, (m = new Map())); m.set(o.li, as); }
  for (const [f, m] of by) { const e = layer.feature(f), G = e.loadGeometry(), { brunnel, layer: lv, ...plain } = e.properties, of = (as) => G.filter((_, i) => m.get(i) === as);
    had.set(f, like(e, e.properties, G.filter((_, i) => !m.has(i)))); if (of('bridge').length) made.push(like(e, { ...e.properties, brunnel: 'bridge' }, of('bridge'))); if (of('plain').length) made.push(like(e, plain, of('plain'))); }
  return withMore(layer, had, made);
}

// KEIO'S STATION IN SHIBUYA is a tunnel on the map, under the ground like any other; it is on the second floor of Mark City.
// What of its line runs through the building is a bridge, as far as the hill it goes into (data/shibuyaKeio.js).
// at(x, z): the metres of the tile -> of the surveyed square, or null: it is nowhere near
export function upInHouse(layer, k, at) {
  const S = (layer.length ? layer.feature(0).extent || 4096 : 4096) * k, in_ = (q) => onKeio(...at(q.x * k, q.y * k), 0.5), had = new Map(), made = [];
  if (![[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]].some(([x, z]) => { const p = at(x, z); return p && Math.hypot(p[0] + 225, p[1] - 145) < S; })) return layer;
  for (let f = 0; f < layer.length; f++) { const e = layer.feature(f), p = e.properties; if (e.type !== 2 || p.brunnel !== 'tunnel' || !isRail(p) || p.subclass === 'subway') continue;
    const under = [], up = [];
    for (const l of e.loadGeometry()) { let P = [l[0]], was = in_(l[0]);
      for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], now = in_(b);
        if (now !== was) { let u = 0, v = 1; for (let n = 0; n < 24; n++) { const m = (u + v) / 2; if (in_({ x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m }) === was) u = m; else v = m; } const q = { x: a.x + (b.x - a.x) * v, y: a.y + (b.y - a.y) * v }; P.push(q); (was ? up : under).push(P); P = [q]; was = now; }
        P.push(b); }
      (was ? up : under).push(P); }
    if (up.length) { had.set(f, like(e, p, under)); made.push(like(e, { ...p, brunnel: 'bridge', layer: 1, house: true }, up)); } }
  return made.length ? withMore(layer, had, made) : layer;
}

// the tile's transportation layer with its ramps drawn, to be read just as the layer itself; k: metres to a unit of it; keep: as above
export function withRamps(layer, k, keep) {
  if (!layer) return layer;
  if (keep?.square) layer = upInHouse(layer, k, keep.square);
  layer = outOfCellar(layer, k);
  const tun = [], up = [];
  for (let f = 0; f < layer.length; f++) { const e = layer.feature(f), p = e.properties; if (e.type !== 2 || p.indoor || !isRail(p)) continue; if (p.brunnel === 'tunnel') tun.push(e); else if (p.brunnel === 'bridge') up.push(e); }
  if (!tun.length || !up.length) return layer; // (nearly every tile)
  const lines = linesOf(layer, k, (rail, street) => rail || street);
  let [w, n, e, s] = [1e9, 1e9, -1e9, -1e9]; for (const o of lines) for (const [x, z] of o.P) { w = Math.min(w, x); n = Math.min(n, z); e = Math.max(e, x); s = Math.max(s, z); }
  const S = (layer.feature(0).extent || 4096) * k, cut = (x, z) => (x < 0 && x < w + 1) || (z < 0 && z < n + 1) || (x > S && x > e - 1) || (z > S && z > s - 1);
  const R = rampsOf(lines, keep, cut); if (!R.size) return layer;
  const by = new Map(); for (const [o, q] of R) { let m = by.get(o.f); if (!m) by.set(o.f, (m = new Map())); m.set(o.li, q); }
  const made = [], had = new Map();
  for (const [f, m] of by) { const e = layer.feature(f), kept = [], open = []; e.loadGeometry().forEach((l, li) => { const q = m.get(li); if (!q) return kept.push(l); const D = run(l.map((v) => [v.x * k, v.y * k])).at(-1), [a, b, c] = q[0] >= D - 1 || q[1] >= D - 1 || q[0] + q[1] >= D - CRUMB ? [l, null, null] : cutLine(l, k, ...q); if (a) open.push(a); if (b) kept.push(b); if (c) open.push(c); });
    const { brunnel, layer: _, ...plain } = e.properties; had.set(f, like(e, e.properties, kept)); made.push(like(e, plain, open)); }
  return withMore(layer, had, made);
}

// WHERE A TUNNEL COMES UP JUST PAST THE TILE'S EDGE. Cut off there, a tile knew nothing of it and laid its end of the line at
// full depth: by Naka-Meguro the next tile's mouth lay 12 m over it. load(dx, dy) -> the transportation layer of the tile next
// door (with its ramps) or null -> a Map 'feature:line' -> [from its first point, from its last]: how many metres on the mouth is (0: none known)
const AHEAD = 300;
export async function mouthsRound(layer, k, ext, load) {
  const out = new Map(), S = ext * k, had = new Map(), ends = [];
  for (const o of linesOf(layer, k, (rail) => rail)) if (o.tunnel) for (const e of [0, 1]) { const [x, z] = o.P[e ? o.P.length - 1 : 0], dx = x < 0 ? -1 : x > S ? 1 : 0, dy = z < 0 ? -1 : z > S ? 1 : 0; if (dx || dy) ends.push([o, e, x, z, dx, dy]); }
  const all = (dx, dy) => { const q = dx + ',' + dy; if (!had.has(q)) had.set(q, load(dx, dy).then((L) => (L ? linesOf(L, k, (rail) => rail) : []), () => [])); return had.get(q); };
  await Promise.all(ends.map(async ([o, e, x, z, dx, dy]) => {
    const p = o.P[e ? o.P.length - 1 : 0], q = o.P[e ? o.P.length - 2 : 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, L = await all(dx, dy), d = onward(L, [x - dx * S, z - dy * S], [(p[0] - q[0]) / l, (p[1] - q[1]) / l], o.layer);
    if (d) { const key = o.f + ':' + o.li, m = out.get(key) || [0, 0]; m[e] = d; out.set(key, m); }
  }));
  return out;
}
// from the point p on a tunnel, going u: how far along the lines L it comes out into the open (0: not within AHEAD)
export function onward(L, p, u, layer) {
  let best = null, bd = NEAR; for (const o of L) if (o.tunnel ? o.layer === layer : !o.bridge) for (let i = 1; i < o.P.length; i++) { const [ax, az] = o.P[i - 1], ex = o.P[i][0] - ax, ez = o.P[i][1] - az, l = Math.hypot(ex, ez) || 1, f = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - az) * ez) / (l * l))), c = (ex * u[0] + ez * u[1]) / l, d = Math.hypot(ax + ex * f - p[0], az + ez * f - p[1]); if (Math.abs(c) > 0.9 && d < bd) { bd = d; best = [o, i, f * l, c > 0 ? 1 : 0]; } }
  if (!best) return 0; if (!best[0].tunnel) return 0.5; // (it is out already)
  let [o, i, a, fwd] = best; const r = run(o.P); let s = fwd ? r.at(-1) - r[i - 1] - a : r[i - 1] + a; const seen = new Set([o]);
  for (;;) {
    if (s > AHEAD) return 0; const [x, z] = o.P[fwd ? o.P.length - 1 : 0], at = L.filter((w) => !seen.has(w)).map((w) => [w, [0, 1].find((e) => { const q = w.P[e ? w.P.length - 1 : 0]; return Math.hypot(q[0] - x, q[1] - z) < NEAR; })]).filter(([, e]) => e != null);
    if (at.some(([w]) => !w.tunnel)) return Math.max(0.5, s);
    const next = at[0]; if (!next) return 0; seen.add(next[0]); o = next[0]; fwd = next[1] ? 0 : 1; s += run(o.P).at(-1);
  }
}
