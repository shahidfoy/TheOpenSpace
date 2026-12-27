// WHERE A ROAD GOES UNDER THE GROUND, AND HOW IT GETS DOWN THERE. The map has a road tunnel as a line on the ground like any
// other road. Its road needs some seventy metres to come down as far as a tunnel's ceiling and what lies over it: an open cut
// between walls, before the place where the tunnel begins on the map or some way into it, as far as nothing crosses there.
// This works that out for a tile, from the map alone (the worker); roadTunnels.js builds it on the ground.
//   DEEP: how far under the ground the road lies where the roof begins; ROOM: from the road to the ceiling
export const DEEP = 5, ROOM = 4.4, STEEP = 0.105;
// how much lower than others a tunnel lies where it leaves the tile, by its level on the map (the tile next door has it so too)
export const lower = (layer) => (Math.min(3, Math.max(1, -(layer || -1))) - 1) * 5.6;
const EASY = 0.07, ROUND = 12, WALL = 0.5, C = 24, STEP = 5;

// the way down, R m long: how deep it is t m along, level at both ends → 0..DEEP
export function descent(t, R) {
  if (t <= 0) return 0;
  if (t >= R) return DEEP;
  const c = Math.min(ROUND, R / 4), g = DEEP / (R - c);
  return t < c ? (g * t * t) / (2 * c) : t < R - c ? g * (t - c / 2) : DEEP - (g * (R - t) ** 2) / (2 * c);
}
export const slopeOf = (R) => DEEP / (R - Math.min(ROUND, R / 4));
const LEAST = (() => { let r = 40; while (slopeOf(r) > STEEP) r++; return r; })(), BEST = Math.ceil(DEEP / EASY + ROUND);

// (how narrow a street beside a cut may be made: its lanes, without the room they are drawn with)
const slim = (p, w) => Math.min(w, p.ramp && p.oneway ? 2.1 : 3.4);
const key = (q) => Math.round(q.x) + ',' + Math.round(q.y);
const lens = (l, k) => { const r = [0]; for (let i = 1; i < l.length; i++) r.push(r[i - 1] + Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y) * k); return r; };
export const BESIDE = 4.6; // m: two of different levels this far apart run side by side, nearer than that one over the other
const TUBE = 5.2, TAPER = 0.07, ease = (u) => u * u * (3 - 2 * u); // how far a one-way tunnel reaches to either side at most; how fast a road down there widens

// feats, tunnels: [properties, [half width, kind, class], lines of tile points]; k: m to a tile point; S: the tile's size, m;
// width(p, spec): half a road's width; built(x, z): in a building?
// → { portals: [{ x, z, dx, dz, on, why, R, lead, in }], ways, at: portal of a tile point }
//   on: can it be built; R: the length of its way down; lead: how much of that lies before the mapped mouth; in: how much after it
//   ways: the roads down there, each from where its cut begins: { pts, run (m along), hi, lo (how far it reaches to its right
//   and left at each point), hw, cls, link, oneway, layer, ends: [{ id, R (its way down), shut, edge }, the other], joins }
// and what lies in a cut is taken off the roads in feats; a road that ends at a mouth there is no room for is marked shut
export function planTunnels({ feats, tunnels, k, S, width, built = () => false, bare = () => false }) {
  const none = { portals: [], ways: [], at: new Map() };
  if (!tunnels.length) return none;
  // ---- the surface: its roads, tracks and paths by cells, and which of its roads come to each point
  const grid = new Map(), ends = new Map(), under = new Map();
  feats.forEach(([p, spec, geom], fi) => geom.forEach((l, li) => {
    if (spec[1] === 0) l.forEach((q, i) => { const c = key(q); (ends.get(c) || ends.set(c, []).get(c)).push([fi, li, i]); });
    if (p.brunnel === 'bridge' || (p.class === 'path' && p.subclass !== 'pedestrian')) return; // (footpaths aren't drawn)
    const w = spec[1] === 0 ? width(p, spec) : spec[1] === 1 ? 2 : 0;
    for (let i = 1; i < l.length; i++) {
      const s = [l[i - 1].x * k, l[i - 1].y * k, l[i].x * k, l[i].y * k, w, fi, li, spec[1], spec[1] ? w : slim(p, w)], m = w + 9;
      for (let a = Math.floor((Math.min(s[0], s[2]) - m) / C); a <= (Math.max(s[0], s[2]) + m) / C; a++) for (let b = Math.floor((Math.min(s[1], s[3]) - m) / C); b <= (Math.max(s[1], s[3]) + m) / C; b++) { const c = a * 65536 + b, g = grid.get(c); if (g) g.push(s); else grid.set(c, [s]); }
    }
  }));
  tunnels.forEach(([, , geom], ti) => geom.forEach((l, li) => l.forEach((q, i) => { const c = key(q); (under.get(c) || under.set(c, []).get(c)).push([ti, li, i]); })));
  const inTile = (q) => q.x * k >= 0 && q.y * k >= 0 && q.x * k <= S && q.y * k <= S;

  // ---- the mouths: a tunnel's end that one road on the surface goes on from
  const P = [];
  for (const [c, T] of under) {
    if (T.length !== 1) continue;
    const [ti, li, i] = T[0], [p, spec, geom] = tunnels[ti], l = geom[li], A = ends.get(c) || [];
    if ((i !== 0 && i !== l.length - 1) || !inTile(l[i]) || !A.length) continue;
    const q = l[i], n = l[i ? i - 1 : 1], d = Math.hypot(n.x - q.x, n.y - q.y) || 1;
    const m = { x: q.x * k, z: q.y * k, dx: (n.x - q.x) / d, dz: (n.y - q.y) / d, hw: width(p, spec), min: p.oneway ? 2.3 : 3.4, sum: p.oneway ? 5.4 : 6.8, c, on: false, own: new Set(), ti, li, i, a: 0, b: 0, why: '', cls: p.class, high: p.layer > 0 };
    P.push(m);
    const [fi, lj, j] = A[0], F = feats[fi];
    if (A.length > 1 || (j !== 0 && j !== F[2][lj].length - 1)) { m.why = 'fork'; continue; }
    // back along the road, as far as it runs on by itself
    m.chain = []; let at = [fi, lj, j], s = 0; const seen = new Set();
    m.out = [[0, m.x, m.z]];
    walk: while (at && !seen.has(at[0] + ':' + at[1])) {
      const [f, a, e] = at, L = feats[f][2][a]; seen.add(f + ':' + a);
      if (feats[f][0].brunnel === 'bridge') break;
      m.own.add(f + ':' + a); m.chain.push([f, a, e, s]);
      m.hw = Math.max(m.hw, width(feats[f][0], feats[f][1]));
      for (let v = e, st = e ? -1 : 1; L[v + st]; v += st) {
        s += Math.hypot(L[v + st].x - L[v].x, L[v + st].y - L[v].y) * k;
        if (!inTile(L[v + st])) { s = 0; for (let w = 1; w < m.out.length; w++) s = m.out[w][0]; break walk; }
        m.out.push([s, L[v + st].x * k, L[v + st].y * k]);
        const o = (ends.get(key(L[v + st])) || []).filter(([g, b]) => g !== f || b !== a), last = !L[v + st * 2];
        if (s > BEST + 12) break walk;
        if (!last && o.length) break walk;
        if (last) { at = o.length === 1 && (o[0][2] === 0 || o[0][2] === feats[o[0][0]][2][o[0][1]].length - 1) ? o[0] : null; }
      }
    }
    // on into the tunnel, to where it ends, forks or leaves the tile
    m.inn = [[0, m.x, m.z]]; let out = Infinity, g = 0, t = T[0], other = false; const been = new Set();
    go: while (t && !been.has(t[0] + ':' + t[1])) {
      const L = tunnels[t[0]][2][t[1]], e = t[2]; been.add(t[0] + ':' + t[1]);
      for (let v = e, st = e ? -1 : 1; L[v + st]; v += st) {
        g += Math.hypot(L[v + st].x - L[v].x, L[v + st].y - L[v].y) * k; m.inn.push([g, L[v + st].x * k, L[v + st].y * k]);
        const o = under.get(key(L[v + st])).filter(([a, b]) => a !== t[0] || b !== t[1]), last = !L[v + st * 2];
        if (g > 2 * BEST) break go;
        if (!inTile(L[v + st])) out = m.inn[m.inn.length - 2][0];
        if (!inTile(L[v + st]) || (o.length && !last) || o.length > 1) break go;
        if (last) { if (!o.length) other = true; t = o[0]; }
      }
    }
    m.most = Math.min(other ? (g - 8) / 2 : g - 8, out - 2 - lower(p.layer) / 0.1); // (down before the tile's edge: over there it is a tunnel already)
  }
  // ---- those side by side are one: the two halves of an avenue go down together
  const G = P.map((_, i) => i), root = (i) => (G[i] === i ? i : (G[i] = root(G[i])));
  for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) {
    const a = P[i], b = P[j], x = b.x - a.x, z = b.z - a.z, al = x * a.dx + z * a.dz, ac = Math.abs(z * a.dx - x * a.dz);
    if (a.dx * b.dx + a.dz * b.dz > 0.9 && Math.abs(al) < 40 && ac < a.hw + b.hw + 2 * WALL + 1) G[root(i)] = root(j);
  }
  const point = (l, s) => { let i = 1; while (i < l.length - 1 && l[i][0] < s) i++; const a = l[i - 1], b = l[i] || a, u = Math.min(1, (s - a[0]) / (b[0] - a[0] || 1)); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, b[1] - a[1], b[2] - a[2]]; };
  const groups = new Map(); P.forEach((m, i) => { const r = root(i); (groups.get(r) || groups.set(r, []).get(r)).push(m); });
  for (const M of groups.values()) {
    const own = new Set(M.flatMap((m) => [...m.own]));
    const side = (m, o) => { const t = (o.z - m.z) * m.dx - (o.x - m.x) * m.dz; return Math.abs(t) < 0.5 ? 0 : t; }; // (how far o lies to the right of m)
    // is the ground free there, for a road as wide as this one is, or as narrow as it may be where others run close beside it?
    // → how far it may reach to its right and left, or null
    const free = (m, l, s) => {
      const [x, z, ex, ez] = point(l, s), n = Math.hypot(ex, ez) || 1, out = [m.hw, m.hw];
      for (const [ax, az, bx, bz, w, f, a, kind, least] of grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) {
        if (own.has(f + ':' + a)) continue;
        const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const px = ax + dx * u - x, pz = az + dz * u - z, d = Math.hypot(px, pz);
        if (kind === 2 || Math.abs(ex * dx + ez * dz) < 0.8 * n * Math.hypot(dx, dz)) { if (d < (kind === 2 ? 1.5 : w + 1.5)) { m.hit = [s, kind, 'x', d]; return null; } continue; }
        const c = (pz * ex - px * ez) / n > 0 ? 0 : 1, r = d - least - WALL;
        if (r < m.min) { m.hit = [s, kind, 'side', d, w]; return null; }
        out[c] = Math.min(out[c], r);
      }
      for (const o of M) if (o !== m) { const t = side(m, o); if (t) out[t > 0 ? 0 : 1] = Math.min(out[t > 0 ? 0 : 1], Math.abs(t) / 2 - 0.2); }
      if (out[0] + out[1] < m.sum) { m.hit = [s, 0, 'narrow', ...out]; return null; }
      return out;
    };
    for (const m of M) {
      if (!m.chain || m.why) { m.why ||= 'fork'; continue; }
      const far = m.out[m.out.length - 1][0], q = M[0];
      for (m.a = 0; m.a + 2 <= far && free(m, m.out, m.a + 2); m.a += 2);
      for (m.b = 0; m.b + 2 <= m.most && free(m, m.inn, m.b + 2) && !built(...point(m.inn, m.b + 2)); m.b += 2);
      m.o = (m.x - q.x) * q.dx + (m.z - q.z) * q.dz;
    }
    if (M.some((m) => m.why || m.high || bare(m.x, m.z))) { for (const m of M) m.why ||= m.high ? 'high' : 'beside'; continue; }
    const s0 = Math.max(...M.map((m) => m.o - m.a)), s1 = Math.min(...M.map((m) => m.o + m.b));
    if (s1 - s0 < LEAST) { for (const m of M) m.why = `short ${Math.round(m.a)}+${Math.round(m.b)}`; continue; }
    // as gently as there is room for, and before the mouth if it can be
    const R = Math.min(BEST, s1 - s0), hi = Math.min(s1, Math.max(s0 + R, Math.max(...M.map((m) => m.o))));
    for (const m of M) { m.on = true; m.R = R; m.in = hi - m.o; m.lead = R - m.in; }
  }
  // ---- a tunnel with one way in and none out is no use: its ways in stay shut with the rest
  const T = [], byNode = new Map(), up = []; const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
  tunnels.forEach(([p, spec, geom], ti) => geom.forEach((l, li) => { if (l.length > 1 && !(p.layer > 0) && l.some(inTile)) { up.push(T.length); T.push({ p, spec, l, ti, li, exits: 0 }); } }));
  T.forEach((t, i) => t.l.forEach((q) => { const c = key(q); if (byNode.has(c)) up[top(i)] = top(byNode.get(c)); else byNode.set(c, i); }));
  const at = new Map(P.map((m) => [m.c, m]));
  T.forEach((t, i) => { const r = T[top(i)]; for (const q of [t.l[0], t.l[t.l.length - 1]]) if (!inTile(q) || at.get(key(q))?.on) r.exits++; });
  for (const m of P) if (m.on && T[top(byNode.get(m.c))].exits < 2) { m.on = false; m.why = 'one way in'; }
  const open = T.filter((t, i) => { const r = T[top(i)]; return r.exits > 1 || (r.exits && !P.some((m) => top(byNode.get(m.c) ?? -1) === top(i))); });

  // ---- the surface roads end where the cuts begin
  const gone = new Set();
  for (const m of P) {
    if (!m.on) { if (!m.high && !bare(m.x, m.z)) for (const [f, a] of m.chain || []) feats[f][2][a].shut = true; continue; }
    const q = m.chain[0], first = feats[q[0]][2][q[1]];
    if (m.lead < 0.5) { const add = []; for (const [s, x, z] of m.inn) if (s > 0.5 && s < -m.lead - 0.5) add.push([x, z]); if (m.lead < -0.5) add.push(point(m.inn, -m.lead)); const L = add.map(([x, z]) => ({ x: Math.round(x / k), y: Math.round(z / k) })); if (q[2]) first.push(...L); else first.unshift(...L.reverse()); continue; }
    for (const [f, a, e, s0] of m.chain) {
      const l = feats[f][2][a], r = lens(l, k), n = r[r.length - 1]; if (s0 >= m.lead - 0.01) continue;
      if (s0 + n <= m.lead + 0.6) { gone.add(l); continue; }
      const d = m.lead - s0, o = e ? l.slice().reverse() : l.slice(), c = [], ro = e ? r.map((v) => n - v).reverse() : r, [x, z] = point(ro.map((v, i) => [v, o[i].x * k, o[i].y * k]), d);
      c.push({ x: Math.round(x / k), y: Math.round(z / k) }); o.forEach((v, i) => { if (ro[i] > d + 0.5) c.push(v); });
      if (e) c.reverse(); l.length = 0; l.push(...c);
    }
  }
  if (gone.size) for (const F of feats) F[2].forEach((l, i) => { l.id = i; });
  if (gone.size) for (const F of feats) if (F[2].some((l) => gone.has(l))) F[2] = F[2].filter((l) => !gone.has(l));

  // ---- the roads down there
  const ways = open.map((t) => {
    let l = t.l.map((q) => [q.x * k, q.y * k]), E = [t.l[0], t.l[t.l.length - 1]].map((q) => ({ id: key(q), m: at.get(key(q)) }));
    if (t.p.oneway < 0) { l.reverse(); E.reverse(); }
    const ends = E.map(({ id, m }, e) => {
      if (!m) return { id, shut: under.get(id).length < 2 && inTile({ x: l[e ? l.length - 1 : 0][0] / k, y: l[e ? l.length - 1 : 0][1] / k }) };
      if (!m.on) return { id, shut: true };
      return { id: 'p' + id, R: m.R, lead: m.lead, wide: m.hw, twin: (groups.get(root(P.indexOf(m))) || []).length > 1 };
    });
    // (from where its cut begins)
    for (const e of [0, 1]) {
      const m = E[e].m; if (!m?.on) continue; if (e) l.reverse();
      if (m.lead > 0.5) l = [...m.out.filter(([s]) => s > 0.5 && s < m.lead - 0.5).map((v) => [v[1], v[2]]).reverse(), ...l], l.unshift(point(m.out, m.lead).slice(0, 2));
      else { let d = -m.lead; while (l.length > 2 && d > 0) { const n = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]); if (n > d + 0.5) { l[0] = [l[0][0] + ((l[1][0] - l[0][0]) * d) / n, l[0][1] + ((l[1][1] - l[0][1]) * d) / n]; break; } d -= n; l.shift(); } }
      if (e) l.reverse();
    }
    // only what lies in this tile, a point every few metres
    const cutAt = (a, b) => { let u = 1; for (const c of [0, 1]) { if (b[c] < 0) u = Math.min(u, a[c] / (a[c] - b[c])); if (b[c] > S) u = Math.min(u, (S - a[c]) / (b[c] - a[c])); } return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
    const isIn = ([x, z]) => x >= 0 && z >= 0 && x <= S && z <= S;
    for (const e of [0, 1]) { if (e) l.reverse(); let i = 0; while (i < l.length && !isIn(l[i])) i++; if (i && i < l.length) { const c = cutAt(l[i], l[i - 1]); l = [c, ...l.slice(i)]; ends[e] = { id: `e${Math.round(c[0])},${Math.round(c[1])}`, edge: true }; } else if (i) l = []; if (e) l.reverse(); }
    const pts = [], run = []; let s = 0;
    l.forEach((q, i) => {
      if (i) { const a = l[i - 1], n = Math.hypot(q[0] - a[0], q[1] - a[1]); if (n < 0.3 && i < l.length - 1) return; const c = Math.max(1, Math.ceil(n / STEP)); for (let j = 1; j < c; j++) { pts.push(a[0] + ((q[0] - a[0]) * j) / c, a[1] + ((q[1] - a[1]) * j) / c); run.push(s + (n * j) / c); } s += n; }
      pts.push(q[0], q[1]); run.push(s);
    });
    return { pts, run, total: s, ends, hw: width(t.p, t.spec), cls: t.p.class, link: !!t.p.ramp, oneway: !!t.p.oneway, layer: Math.min(-1, t.p.layer || -1), nodes: new Set(t.l.map(key)) };
  }).filter((w) => w.run.length > 1 && w.total > 1);
  // how far each reaches to its sides: its own width, less where another runs close beside it, there or (in a cut) on the street
  for (const w of ways) {
    const n = w.run.length, P2 = w.pts; w.hi = new Float32Array(n).fill(w.hw); w.lo = new Float32Array(n).fill(w.hw);
    w.joins = ways.filter((o) => o !== w && [...o.nodes].some((c) => w.nodes.has(c))).map((o) => ways.indexOf(o));
    const cutTo = w.ends.map((e) => (e.R || 0) + 2);
    for (let i = 0; i < n; i++) {
      const x = P2[i * 2], z = P2[i * 2 + 1], a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let ex = P2[b * 2] - P2[a * 2], ez = P2[b * 2 + 1] - P2[a * 2 + 1]; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
      const near = (ax, az, bx, bz, f) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = ((x - ax) * dx + (z - az) * dz) / l2; if (u < -0.02 || u > 1.02 || Math.abs(ex * dx + ez * dz) < 0.8 * Math.sqrt(l2)) return; const t = (az + dz * u - z) * ex - (ax + dx * u - x) * ez, W = t > 0 ? w.hi : w.lo; W[i] = Math.min(W[i], Math.max(2.2, f(Math.abs(t)))); };
      for (const o of ways) if (o !== w && !w.joins.includes(ways.indexOf(o))) for (let j = 0; j + 1 < o.run.length; j++) { const ax = o.pts[j * 2], az = o.pts[j * 2 + 1]; if (Math.abs(ax - x) < 30 && Math.abs(az - z) < 30) near(ax, az, o.pts[j * 2 + 2], o.pts[j * 2 + 3], (d) => (d > (o.layer === w.layer ? 0.5 : BESIDE) ? d / 2 - 0.2 : 99)); } // (the two halves of an avenue are at times mapped on levels of their own)
      if ((w.ends[0].R && w.run[i] < cutTo[0]) || (w.ends[1].R && w.total - w.run[i] < cutTo[1])) {
        const own = new Set(P.flatMap((m) => (m.on ? [...m.own] : [])));
        for (const [ax, az, bx, bz, , f, a2, kind, least] of grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) if (kind !== 2 && !own.has(f + ':' + a2)) near(ax, az, bx, bz, (d) => d - least - WALL);
      }
    }
    for (const W of [w.hi, w.lo]) {
      if (w.oneway) for (let i = 0; i < n; i++) if (!(w.run[i] < cutTo[0] - 2) && !(w.total - w.run[i] < cutTo[1] - 2)) W[i] = Math.min(W[i], TUBE);
      // (at the tile's edge as wide as a little way in: what runs beside it over there isn't known here, and the two tiles' halves have to meet)
      for (const e of [0, 1]) if (w.ends[e].edge) { const s = (i) => (e ? w.total - w.run[i] : w.run[i]); let j = e ? n - 1 : 0; while (w.run[e ? j - 1 : j + 1] !== undefined && s(j) < 16) j += e ? -1 : 1; for (let i = 0; i < n; i++) if (s(i) < 16) W[i] = W[j]; }
      for (const d of [1, -1]) for (let i = d > 0 ? 1 : n - 2; i >= 0 && i < n; i += d) W[i] = Math.min(W[i], W[i - d] + TAPER * Math.abs(w.run[i] - w.run[i - d])); // (narrower by degrees)
      for (let k = 0; k < 6; k++) for (let i = 1; i < n - 1; i++) W[i] = Math.min(W[i], (W[i - 1] + W[i + 1]) / 2 + 0.03); // (and no corner in its lines)
      for (const e of [0, 1]) if (w.ends[e].R) for (let i = 0; i < n; i++) { const s = e ? w.total - w.run[i] : w.run[i]; if (s < 14) W[i] = Math.max(W[i], w.ends[e].wide * (1 - ease(s / 14)) + W[i] * ease(s / 14)); } // (from as wide as the street is)
    }
    w.hw = Math.min(w.hw, ...Array.from(w.hi, (v, i) => (v + w.lo[i]) / 2)); w.pts = Float32Array.from(w.pts); w.run = Float32Array.from(w.run);
  }
  // and the streets beside a cut as narrow as they have to be for it (line.slim: half its width)
  const cuts = new Set(P.flatMap((m) => (m.on ? [...m.own] : [])));
  for (const w of ways) for (let i = 0; i < w.run.length; i++) {
    if (!(w.ends[0].R && w.run[i] < w.ends[0].R + 1) && !(w.ends[1].R && w.total - w.run[i] < w.ends[1].R + 1)) continue;
    const x = w.pts[i * 2], z = w.pts[i * 2 + 1], a = Math.max(0, i - 1), b = Math.min(w.run.length - 1, i + 1), ex = w.pts[b * 2] - w.pts[a * 2], ez = w.pts[b * 2 + 1] - w.pts[a * 2 + 1], n = Math.hypot(ex, ez) || 1;
    if ((w.ends[0].R && w.run[i] < 12) || (w.ends[1].R && w.total - w.run[i] < 12)) continue;
    for (const [ax, az, bx, bz, r, f, a2, kind, least] of grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []) {
      if (kind || cuts.has(f + ':' + a2)) continue;
      const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * u - x, pz = az + dz * u - z, d = Math.hypot(px, pz), t = (pz * ex - px * ez) / n, l = feats[f][2].find((q) => q.id === a2) || feats[f][2][a2];
      const room = d - (t > 0 ? w.hi[i] : w.lo[i]) - WALL; if (l && room < r) l.slim = Math.max(least, Math.min(l.slim || r, room));
    }
  }
  for (const w of ways) delete w.nodes;
  return { portals: P, ways, at };
}
