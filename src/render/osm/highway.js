// HIGHWAYS, AS THEY ARE BUILT. The map gives each carriageway as one line down its middle, and a slip road's line runs
// right to the middle of the road it joins: drawn as a band of one width about it, it lay slantwise across that road's
// lanes, its edge lines and its wall with it. Here each cross-section of a motorway or a trunk road gets its own two
// edges, from what else runs there at the same height the same way:
//   - where it lies over a greater road (a slip road over the road it joins) it stops at that road's edge, and its far
//     edge comes in no quicker than TAPER, so what is left is a lane beside the road that narrows away;
//   - two of one rank (a fork, the halves of one road) stop at the line halfway between them;
//   - once two have parted the strip between them is paved (and hatched: ground.js) until it is GORE wide. There
//     their walls begin, at one nose.
// The rule asks only what lies at that spot, so the tiles either side of an edge come to the same answer. The lines
// themselves stay where they were: traffic, the way-finding and the heights go by them.
// Also here: the ends where a road runs on into a tunnel the city doesn't have (mouths).
const C = 32, GORE = 2.4, TAPER = 14, LANE = 3.4, SAME = 0.6, UNDER = 1.8, STOREY = 4.2, OVER = 3.3, COS = 0.6;

export class Highways {
  // feats: [properties, spec, geometry]; k: metres a tile unit; EL: the raised roads' heights (elevate), or null; half(p):
  // a slip road's share of its class's half width; dead(x, z): does a road that isn't drawn (a tunnel) go on from there?
  constructor(feats, k, S, EL, share, dug) { // dug(x, z): in a highway's cut (heights are over its floor there, a street's over the street: they never meet)
    this.dug = dug;
    this.S = S; this.L = []; this.by = new Map(); this.grid = new Map(); this.stamp = 0;
    const ends = new Map();
    feats.forEach(([p, spec, geom], fi) => {
      if (spec[1] !== 0 || (spec[2] > 5 && !(spec[2] === 6 && p.brunnel === 'bridge'))) return; // (a street, 2 up, only stands in as what they join; so does a service road on a bridge: the ramps of the bus station at the George Washington Bridge ended at a wall across the slip road they join)
      geom.forEach((line, li) => {
        if (line.length < 2) return;
        const id = fi + ':' + li, n = line.length, x = [], z = [], d = [];
        for (let i = 0; i < n; i++) { x.push(line[i].x * k); z.push(line[i].y * k); d.push(i ? d[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0); }
        const o = { id, x, z, d, n, total: d[n - 1], link: p.ramp ? 1 : 0, cls: spec[2], st: spec[2] > 1, one: Math.sign(p.oneway || 0), hw: spec[0] * share(p), f: EL?.prof.get(id)?.f || null, h0: 0, h1: 0, seen: 0, end: [null, null], memo: new Map(), hops: !!EL?.hops.has(id) };
        if (o.total < 0.5) return;
        if (!o.st) { this.L.push(o); this.by.set(id, o); }
        for (const e of [0, 1]) { const i = e ? n - 1 : 0, kk = Math.round(line[i].x) + ',' + Math.round(line[i].y), a = ends.get(kk); if (a) a.push([o, e]); else ends.set(kk, [[o, e]]); }
        for (let i = 1; i < n; i++) {
          const m = 14, s = [o, i];
          for (let a = Math.floor((Math.min(x[i - 1], x[i]) - m) / C); a <= Math.floor((Math.max(x[i - 1], x[i]) + m) / C); a++) for (let b = Math.floor((Math.min(z[i - 1], z[i]) - m) / C); b <= Math.floor((Math.max(z[i - 1], z[i]) + m) / C); b++) { const c = a * 4096 + b, l = this.grid.get(c); if (l) l.push(s); else this.grid.set(c, [s]); }
        }
      });
    });
    // one carriageway in two pieces: the next one is no neighbour, and where they differ in width each comes half way
    for (const A of ends.values()) for (const a of A) for (const b of A) {
      if (a[0] === b[0]) continue;
      (a[0].meet ||= [[], []])[a[1]].push(b);
      const u = this.leave(a), v = this.leave(b);
      if (u[0] * v[0] + u[1] * v[1] > -0.8) continue;
      (a[0].next ||= new Set()).add(b[0]);
      // (also where a slip road leaves or joins right there: the wide piece ended as a step in the wall, across a lane. Not
      // two streets: those are drawn as wide as they are, and the slip road that starts on them would lie short of their edge)
      const like = (q) => q[0].link === a[0].link && q[0].st === a[0].st;
      if (like(b) && (A.length === 2 || (!a[0].st && A.filter(like).length === 2))) a[0].end[a[1]] = (a[0].hw + b[0].hw) / 2;
      // (they look across at the joint the same way, or a neighbour lay at two distances and two heights there: a step across the road)
      if (A.length === 2 && !a[0].st && !b[0].st && a[1] !== b[1]) { const e = a[1] ? a : b, f = a[1] ? b : a, g = this.tan(...e), h = this.tan(...f), x = g[0] + h[0], z = g[1] + h[1], l = Math.hypot(x, z) || 1; (a[0].tie ||= [])[a[1]] = [x / l, z / l]; }
    }
  }
  leave([o, e]) { const i = e ? o.n - 1 : 0; let j = i; do j += e ? -1 : 1; while (j > 0 && j < o.n - 1 && Math.hypot(o.x[j] - o.x[i], o.z[j] - o.z[i]) < 8); const l = Math.hypot(o.x[j] - o.x[i], o.z[j] - o.z[i]) || 1; return [(o.x[j] - o.x[i]) / l, (o.z[j] - o.z[i]) / l]; }
  // the way it runs right at its end e
  tan(o, e) { const s = e ? -1 : 1, i = e ? o.n - 1 : 0; let j = i + s; while (j > 0 && j < o.n - 1 && Math.abs(o.d[j] - o.d[i]) < 0.01) j += s; const l = (Math.hypot(o.x[j] - o.x[i], o.z[j] - o.z[i]) || 1) * s; return [(o.x[j] - o.x[i]) / l, (o.z[j] - o.z[i]) / l]; }
  rise(o, d) { return o.f ? o.f(d) : 0; }
  // its height as it is built: a lane lies in the plane of the road it runs beside, right up to the nose, and goes over
  // into its own climb after that. (By its own line alone it was already up to 1.3 m off there, and the wedge split open.)
  level(o, d) {
    if (!o.f) return 0;
    const T = this.ease(o), u = Math.max(0, Math.min(T.length - 1.001, d / 2)), i = Math.floor(u);
    return Math.max(0, o.f(d) + (T.length < 2 ? T[0] || 0 : T[i] + (T[i + 1] - T[i]) * (u - i)));
  }
  // where o lies against another road, every 2 m: how much higher that one is there, NaN elsewhere
  beside(o) {
    if (o.bes) return o.bes;
    const n = Math.max(2, Math.ceil(o.total / 2) + 1), T = new Float32Array(n).fill(NaN);
    for (let i = 0; i < n; i++) {
      const E = this.edges(o, Math.min(o.total, i * 2)), a = E.a && E.da != null, b = E.b && E.db != null;
      // (one that climbs away from beside it is let go the more, the higher it is)
      if (a || b) { const v = ((a ? E.da : 0) + (b ? E.db : 0)) / (a && b ? 2 : 1), u = Math.max(0, Math.min(1, (Math.abs(v) - 0.1) / 0.8)); T[i] = v * (1 - u * u * (3 - 2 * u)); }
    }
    return (o.bes = T);
  }
  // (where roads meet end to end they come to one height, each on its own way there)
  ease(o) {
    if (o.ez) return o.ez;
    const out = Float32Array.from(this.eased(o)), n = out.length, M = Math.min(18, n - 1);
    for (const e of [0, 1]) {
      const h = o.f(e ? o.total : 0), own = this.eased(o)[e ? n - 1 : 0]; let sum = own, c = 1;
      for (const [q, f] of o.meet?.[e] || []) if (q.f && !q.st && Math.abs(q.f(f ? q.total : 0) - h) < 0.3) { const Q = this.eased(q); sum += Q[f ? Q.length - 1 : 0]; c++; }
      const v = sum / c - own;
      if (Math.abs(v) > 0.005) for (let k = 0; k <= M; k++) { const u = 1 - k / (M || 1); out[e ? n - 1 - k : k] += v * u * u * (3 - 2 * u); }
    }
    return (o.ez = out);
  }
  eased(o) {
    if (o.ez0) return o.ez0;
    // (no further than a tile sees past its own edge, or the tile next to it would come to another height)
    const T = this.beside(o), n = T.length, D = Math.max(8, Math.floor((this.S * 0.014) / 2)), out = new Float32Array(n), last = (e) => {
      for (const q of o.next || []) if (q.link === o.link && q.f) for (const f of [0, 1]) {
        const i = e ? o.n - 1 : 0, j = f ? q.n - 1 : 0;
        if (Math.hypot(q.x[j] - o.x[i], q.z[j] - o.z[i]) > 0.5) continue;
        const Q = this.beside(q); for (let s = 0; s < Math.min(D, Q.length); s++) { const v = Q[f ? Q.length - 1 - s : s]; if (v === v) return [s, v]; }
      }
      return [1e9, 0];
    };
    const w = (s) => { const u = Math.max(0, 1 - s / D); return u * u * (3 - 2 * u); };
    let [s, v] = last(0); const A = [], B = [];
    for (let i = 0; i < n; i++) { if (T[i] === T[i]) { s = 0; v = T[i]; } A.push([s, v]); s++; }
    [s, v] = last(1);
    for (let i = n - 1; i >= 0; i--) { if (T[i] === T[i]) { s = 0; v = T[i]; } B[i] = [s, v]; s++; }
    for (let i = 0; i < n; i++) {
      if (T[i] === T[i]) { out[i] = T[i]; continue; }
      const [a, x] = A[i], [b, y] = B[i];
      out[i] = a + b < 2 * D ? (x * w(a) * b + y * w(b) * a) / (a + b || 1) : x * w(a) + y * w(b);
    }
    // (a neighbour that changes, or a kink where it begins, rounded off)
    for (let k = 0; k < 6; k++) for (let i = 1, was = out[0]; i + 1 < n; i++) { const h = out[i]; out[i] = (was + 2 * h + out[i + 1]) / 4; was = h; }
    return (o.ez0 = out);
  }
  // THE HATCHING of a paved wedge: its bars lie square to one bearing (0 to 11, in 15 degrees) all along it, by where they
  // are in the world (ground.js), so they run on over the joints of the road's pieces and the edges of the tiles. By the
  // way along each piece a bar broke in two at every one. It goes on past the wedge between the two edge lines, till they
  // meet in a point. → that bearing d m along o on side sd, or -1: no hatching there
  hatch(o, d, sd) {
    if (!o.hat) {
      o.hat = o.hat0 || []; o.hat0 = o.hat;
      for (const e of [0, 1]) for (let q = o, f = e, far = 0; q && far < 45;) { [q, f] = this.onward(q, f); if (!q) break; for (const s of [1, -1]) for (let t = 0; t <= Math.min(q.total, 45 - far); t += 2) this.wedge(q, f ? q.total - t : t, s); far += q.total; f = 1 - f; }
      for (const s of [1, -1]) for (let t = 0; t <= o.total; t += 2) this.wedge(o, t, s);
    }
    for (const h of o.hat) if (h[0] === sd && d > h[1] - 0.05 && d < h[2] + 0.05) return h[3];
    return -1;
  }
  // the piece that goes on from o's end e, the way o runs, and which of its ends is there
  onward(o, e) { return (o.meet?.[e] || []).filter(([q, f]) => !q.st && f !== e && o.next?.has(q)).sort((a, b) => Math.abs(a[0].link - o.link) - Math.abs(b[0].link - o.link))[0] || [null, 0]; }
  wedge(o, d, sd) {
    const is = (q, t) => { const E = this.edges(q, t); return sd > 0 ? E.b : E.a; };
    if (is(o, d) !== 2 || o.hat0?.some((h) => h[0] === sd && d >= h[1] && d <= h[2])) return;
    // [piece, m along it] from there on one way for as long as ok
    const go = (q, t, w, ok) => {
      const out = [];
      for (let k = 0; k < 400; k++) {
        const e = w > 0 ? q.total : 0; let u = Math.abs(e - t) < 0.01 ? null : w > 0 ? Math.min(e, t + 2) : Math.max(e, t - 2), p = q;
        if (u === null) { const [n, f] = this.onward(q, w > 0 ? 1 : 0); if (!n) break; p = n; u = f ? n.total : 0; }
        if (!ok(p, u)) { if (p === q) { let a = t, b = u; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (ok(q, m)) a = m; else b = m; } out.push([q, a]); } break; }
        out.push([p, u]); q = p; t = u;
      }
      return out;
    };
    const on = (q, t) => is(q, t) === 2, R = [...go(o, d, -1, on).reverse(), [o, d], ...go(o, d, 1, on)], inside = ([q, t]) => { const P = this.at(q, t); return P.x >= 0 && P.z >= 0 && P.x < this.S && P.z < this.S; };
    // (its bearing where it crosses the tile's edge, which the tile beyond sees as well; else where it begins)
    let at = R[0];
    for (let i = 1; i < R.length; i++) if (R[i][0] === R[i - 1][0] && inside(R[i]) !== inside(R[i - 1])) { let a = R[i - 1][1], b = R[i][1]; const s = inside(R[i - 1]); for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (inside([R[i][0], m]) === s) a = m; else b = m; } at = [R[i][0], a]; break; }
    // (square to the greatest road there, as every wedge beside it is, and slanted the same whichever road lays it: two
    // lay it at once in places, and at a tile's edge it can go from one to the other)
    const P = this.at(...at), H = this.rise(...at), rank = (q) => q.link * 10 + q.cls; let best = rank(at[0]), tx = P.tx, tz = P.tz;
    for (const [q, t, dq] of this.across(...at).values()) {
      if (q.st || Math.abs(t) > 18 || Math.abs(this.rise(q, dq) - H) > UNDER || rank(q) > best) continue;
      const T = this.at(q, dq), c = Math.sign(T.tx * tx + T.tz * tz) || 1;
      if (rank(q) < best) { best = rank(q); tx = tz = 0; }
      tx += T.tx * c; tz += T.tz * c;
    }
    const v = ((Math.round(Math.atan2(tz - 1.2 * tx, tx + 1.2 * tz) / (Math.PI / 12)) % 12) + 12) % 12;
    // on to its point: where the shoulder it lies on has narrowed away
    const slim = (q, t) => { const E = this.edges(q, t); return E.w - (sd > 0 ? E.hi : -E.lo); };
    for (const w of [-1, 1]) {
      let m = 0; const T = go(...R[w > 0 ? R.length - 1 : 0], w, (q, t) => { if (m++ > 34) return false; return is(q, t) !== 2; }), k = T.findIndex(([q, t]) => slim(q, t) > 1.25);
      if (k >= 0 && k < 23 && T.slice(1, k).every(([q, t]) => is(q, t) === 1)) { const X = T.slice(0, k + 2); if (w > 0) R.push(...X); else R.unshift(...X.reverse()); }
    }
    for (const q of new Set(R.map((r) => r[0]))) { const t = R.filter((r) => r[0] === q).map((r) => r[1]); (q.hat0 ||= []).push([sd, Math.min(...t), Math.max(...t), v]); }
  }
  // half its width d m along, eased into the next piece's over 30 m
  half(o, d) {
    let w = o.hw;
    for (const e of [0, 1]) if (o.end[e] != null) { const u = Math.max(0, 1 - (e ? o.total - d : d) / 30); w += (o.end[e] - o.hw) * u * u * (3 - 2 * u); }
    return w;
  }
  at(o, d) {
    if (o.tie) { const e = d < 0.001 ? 0 : d > o.total - 0.001 ? 1 : -1, t = o.tie[e], i = e ? o.n - 1 : 0; if (t) return { x: o.x[i], z: o.z[i], tx: t[0], tz: t[1] }; }
    let lo = 0, hi = o.n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (o.d[m] <= d) lo = m; else hi = m; }
    while (o.d[hi] - o.d[lo] < 1e-6 && (lo > 0 || hi < o.n - 1)) { if (hi < o.n - 1) hi++; else lo--; }
    const l = o.d[hi] - o.d[lo] || 1e-9, u = Math.max(0, Math.min(1, (d - o.d[lo]) / l)), tx = (o.x[hi] - o.x[lo]) / l, tz = (o.z[hi] - o.z[lo]) / l;
    return { x: o.x[lo] + tx * l * u, z: o.z[lo] + tz * l * u, tx, tz };
  }
  // what crosses o's cross-section d m along: [the other road, how far across (+: o's normal side), how far along it, the
  // cosine between them]
  across(o, d, P) {
    // (asked several times over for one spot: its edges, both its sides, the look between two spots)
    const kept = !P && (o.acr ||= new Map()).get(d);
    if (kept) return kept;
    const own = !P; P ||= this.at(o, d);
    const nx = -P.tz, nz = P.tx, out = new Map(), W = 22, dug = !o.st && this.dug?.(P.x, P.z);
    for (const [q, i] of this.grid.get(Math.floor(P.x / C) * 4096 + Math.floor(P.z / C)) || []) {
      if (q === o || (dug && q.st)) continue;
      const ex = q.x[i] - q.x[i - 1], ez = q.z[i] - q.z[i - 1], rx = q.x[i - 1] - P.x, rz = q.z[i - 1] - P.z, f = ex * P.tx + ez * P.tz;
      // (P + n t = A + e u)
      const u = -(rx * P.tx + rz * P.tz) / f;
      if (!(u >= -1e-6 && u <= 1 + 1e-6)) continue;
      const l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-3) continue;
      const c = f / l;
      if (Math.abs(c) < COS) continue;
      const t = (rx + ex * u) * nx + (rz + ez * u) * nz;
      if (Math.abs(t) > W) continue;
      const was = out.get(q);
      if (!was || Math.abs(t) < Math.abs(was[1])) out.set(q, [q, t, q.d[i - 1] + (q.d[i] - q.d[i - 1]) * u, c]);
    }
    if (own) o.acr.set(d, out);
    return out;
  }
  // does road o's end (0 its first point, 1 its last) lie in a greater road? (a lane that goes on into another slip road
  // doesn't narrow towards that)
  ends(o, e) {
    const m = (o.ein ||= []);
    if (m[e] == null) { m[e] = false; for (const [q, t, dq] of this.across(o, e ? o.total : 0).values()) if (!q.st && Math.abs(t) < 1.5 && (o.link !== q.link ? o.link > q.link : o.cls > q.cls) && Math.abs(this.rise(q, dq) - this.rise(o, e ? o.total : 0)) < SAME) m[e] = true; }
    return m[e];
  }
  // has slip road q, d m along it, a second greater road close by on the side away from o?
  between(q, d, o) {
    const A = this.across(q, d), s = Math.sign(A.get(o)?.[1] || 0), h = this.rise(q, d);
    if (s) for (const [g, t, dg, c] of A.values()) if (g !== o && !g.st && t * s < -0.6 && (q.link !== g.link ? q.link > g.link : q.cls > g.cls)) { const off = Math.abs(this.rise(g, dg) - h); if (off > SAME && off < STOREY + 1.6 && Math.abs(t) - this.half(g, dg) / Math.abs(c) < 3) return true; }
    return false;
  }
  // how far (m) it is from there to where road o joins a greater one. (Not to a tile's edge, or where it goes on in another
  // piece: 48 m before that a ramp's lane went from one side to the other within a stride, a hole beside it)
  toEnd(o, d) { return Math.min(this.ends(o, 0) ? d : 1e9, this.ends(o, 1) ? o.total - d : 1e9); }
  // how much width (m) greater road o gives to slip road q, d m along that, which runs in the gap between it and another at the
  // same height: the gap is made a lane wide, half by each
  spare(q, d, o, wall = false) {
    const A = this.across(q, d), me = A.get(o), h = this.rise(q, d); let give = 0;
    if (!me || Math.abs(this.rise(o, me[2]) - h) > SAME) return 0;
    const a = Math.abs(me[1]) - this.half(o, me[2]) / Math.abs(me[3]);
    if (a > 3.6 && !wall) return 0;
    // (wall: the way they go is not the same, and the wall between them stands on o's side of the line. One of known width (data/lanes.js) has its shoulder to give)
    if (wall) { const w = this.half(q, d); return q.one && o.one && q.one * o.one * me[3] < 0 ? (o.hw < 4.2 ? 0.9 : 0.5) * Math.max(0, Math.min(1, (w - a) / 1.5, a + 0.8)) : 0; }
    for (const [g, t, dg, c] of A.values()) if (g !== o && !g.st && t * me[1] < 0 && (q.link !== g.link ? q.link > g.link : q.cls > g.cls) && Math.abs(this.rise(g, dg) - h) < SAME) {
      const b = Math.abs(t) - this.half(g, dg) / Math.abs(c); // (by degrees, as its line comes out of either)
      give = Math.max(give, Math.min(0.9, Math.max(0, 3.6 - a - b) / 2) * Math.max(0, Math.min(1, a + 0.8, b + 0.8)));
    }
    return give;
  }
  // o's two edges d m along (m from its middle, + its normal side) and what is there:
  // { lo, hi, a, b: at lo and at hi: 0 its own edge, 1 cut off at another road, 2 paved over to one; da, db: how much
  // higher that road lies there (the surface meets it), qa, qb: which road, how far along it, our share of the way to it }
  edges(o, d) {
    const key = Math.round(d * 20), m = o.memo.get(key);
    if (m) return m;
    if (o.st) { const w = this.half(o, d), E = { lo: -w, hi: w, a: 0, b: 0, w }; o.memo.set(key, E); return E; }
    const w = this.half(o, d), h = this.rise(o, d), E = { lo: -w, hi: w, a: 0, b: 0, w };
    o.memo.set(key, E);
    let top = 1e9, bot = -1e9, topD = 0, botD = 0, topQ = null, botQ = null; const apart = [], yields = []; // (as far as the greater roads either side let it)
    for (const [q, t0, dq, c] of this.across(o, d).values()) {
      const off = Math.abs(this.rise(q, dq) - h);
      if (o.next?.has(q) || off > (q.st || o.st || o.link === q.link ? STOREY : STOREY + 1.6) || (off > SAME && (q.st ? !o.link || Math.abs(c) < 0.95 : Math.abs(c) < 0.9))) continue; // (a slip road coming down beside a street leaves that its lane)
      const wq = this.half(q, dq) / Math.abs(c), same = !o.one || !q.one || o.one * q.one * c > 0;
      let t = t0;
      // (the two in one point: the side it lies on a little further along)
      if (Math.abs(t) < 0.4) for (const s of [6, -6, 12, -12]) { const v = d + s > 0 && d + s < o.total ? this.across(o, d + s).get(q) : null; if (v && Math.abs(v[1]) > Math.abs(t) + 0.2) { t = Math.sign(v[1]) * Math.max(0.01, Math.abs(t)); break; } }
      const sd = t >= 0 ? 1 : -1, less = q.st ? !!o.link : o.link !== q.link ? o.link > q.link : o.cls !== q.cls ? o.cls > q.cls : false, more = q.st ? !o.link : o.link !== q.link ? o.link < q.link : o.cls !== q.cls ? o.cls < q.cls : false;
      const mine = sd > 0 ? E.hi : -E.lo; let near = sd * t - wq; // (that road's nearer edge, and ours on that side)
      // (beside one another at different heights, but not one over the other: they can't share the ground. Each keeps to
      // its side, with its own wall, and stays a lane wide, its line inside it)
      if (off > SAME) {
        // (a slip road that hops over or dives under (elevate): one over the middle of the other, with room for a car between, on its way from one side of it to the other: it
        // passes over, each as wide as it is. Not one that comes out from under it along its edge)
        if (off > OVER && (o.hops || q.hops) && Math.abs(t) < 3.5) { const A = this.across(o, Math.max(0, d - 30)).get(q), B = this.across(o, Math.min(o.total, d + 30)).get(q); if (A && B && A[1] * B[1] < 0) continue; }
        // (no room for a lane beside a greater road that lies a little higher or lower: that one gives up some of its
        // width there, down to two narrow lanes, and the lane is laid to the far side of its own line, which stays in it)
        const by = Math.max(0, Math.min(1, STOREY + 1.6 - off)), low = Math.min(1, (off - SAME) / 0.5), wide = less ? wq : E.w, at = !q.st && !o.st && (less || more) && sd * t > 0.6 ? wide - Math.max(0, wide - Math.max(6.4 - wide, sd * t - ((more ? this.between(q, dq, o) : this.between(o, d, q)) ? 1.8 : 1.2))) * by * low : wide;
        // (wedge: it climbs out of that road's surface here, and its edge comes in from there. Else the lane keeps its line all along)
        const wedge = Math.min(this.toEnd(o, d), Math.abs(t) / Math.sqrt(Math.max(1e-4, 1 - c * c))) > LANE * TAPER;
        if (!more) apart.push([sd, less ? sd * t - at - 0.2 : (near + mine) / 2 - 0.2, less && !q.st ? by : 0, less && wedge ? 1 : low, wedge, !less]); else if (at < wide - 0.01) yields.push([sd, at]);
        continue;
      }
      // (a ramp that climbs out of the road it still lies in: it rises from that one's surface as a wedge. Cut off along
      // it till it stood clear, it began with a step. Its lane opens while the two are level but for a kerb's height: later, cars stayed down on the road)
      if (less && off > 0.06 && near < 1.8 && [15, -15].some((s) => { const v = d + s > 0 && d + s < o.total ? this.across(o, d + s).get(q) : null; return v && sd * v[1] - wq < 1.8 && Math.abs(this.rise(q, v[2]) - this.rise(o, d + s)) > SAME; })) { const e = this.toEnd(o, d), l = Math.abs(t) / Math.sqrt(Math.max(1e-4, 1 - c * c)); apart.push([sd, near - 0.2, !q.st && Math.min(e, l) > LANE * TAPER ? 1 : 0, Math.min(1, Math.max(0, off - 0.08) / 0.3)]); continue; }
      // (beside a street a little higher or lower the slip road keeps its line and a wheel's width more: cut off at it, a car dropped off its edge)
      if (less && q.st && off > 0.1 && near < 1.8) { apart.push([sd, near - 0.2, 0, 0]); continue; }
      const dy = this.rise(q, dq) - h, meet = (f) => { if (sd > 0) { E.db = dy * f; E.qb = [q, dq, f]; } else { E.da = dy * f; E.qa = [q, dq, f]; } };
      if (less) {
        if (!q.st) near += this.spare(o, d, q);
        // (where that road has itself given up width on our side, to one that lies over it: from its edge as it is. Cut off
        // at its full width, the strip between the two was nobody's: a hole to the ground, 4 m wide)
        if (!q.st) { const Q = this.edges(q, dq), f = c * sd > 0, e = f ? -Q.lo : Q.hi; if (!(f ? Q.a : Q.b) && Q.hi - Q.lo > 0.3) near = Math.max(near, sd * t - e / Math.abs(c)); }
        if (sd > 0) { const v = Math.max(near, -E.w); if (v < top) { top = v; topD = dy; topQ = [q, dq, 1]; } } else { const v = Math.min(-near, E.w); if (v > bot) { bot = v; botD = dy; botQ = [q, dq, 1]; } }
        if (near < mine - 0.02) {
          meet(1);
          // the lane beside it, narrowing: by how far it is to where this road's line ends in that one
          const end = this.toEnd(o, d), sn = Math.sqrt(Math.max(1e-4, 1 - c * c)), tail = same ? Math.min(LANE, Math.max(Math.min(end, Math.abs(t) / sn) / TAPER, near + 1.7)) : 0; // (and never narrower than its own line and half a lane past it: one that turns off sharply was 2 m wide)
          const far = Math.max(sd > 0 ? -E.lo : E.hi, tail - near); // (our far edge, on the other side)
          if (sd > 0) { E.hi = near; E.b = 1; E.lo = Math.min(E.hi, -far); } else { E.lo = -near; E.a = 1; E.hi = Math.max(E.lo, far); }
        } else if (same && near < mine + GORE) { meet(1); if (sd > 0) { E.hi = near; E.b = 2; } else { E.lo = -near; E.a = 2; } }
      } else if (!more) {
        const gap = near - mine;
        // (halfway between the two, along the line that halves their angle, by their whole widths: where three part at once, halves of what was left lay apart, a hole between them)
        if (near < E.w - 0.02) { const v = (sd * t * Math.abs(c)) / (1 + Math.abs(c)) + (E.w - wq * Math.abs(c)) / 2; if (v < mine) { meet(0.5); if (sd > 0) { E.hi = Math.max(E.lo, v); E.b = 1; } else { E.lo = Math.min(E.hi, -v); E.a = 1; } } } else if (same && gap < GORE && gap > -0.021) {
          // (the wedge is laid and hatched by the left one of the two, whole: half by each, their stripes never met)
          const f = o.one && q.one ? (sd * o.one > 0 ? 1 : 0) : 0.5;
          if (f) { meet(f); if (sd > 0) { E.hi += gap * f; E.b = 2; } else { E.lo -= gap * f; E.a = 2; } }
        }
      }
    }
    for (const [sd, v, by, low, wedge = true, like] of apart) {
      const mine = sd > 0 ? E.hi : -E.lo, back = sd > 0 ? -E.lo : E.hi; if (v >= mine) continue;
      if (by) { // (as far to the other side as there is room: to the next road there, or halfway to its like)
        let room = Math.max(4.4, 4.4 - v);
        for (const [q, t, dq, c] of this.across(o, d).values()) if (t * sd < -0.4 && !o.next?.has(q) && Math.abs(this.rise(q, dq) - h) < STOREY) room = Math.min(room, q.link === o.link && !q.st ? Math.abs(t) / 2 : Math.abs(t) - this.half(q, dq) / Math.abs(c) - 0.2);
        const want = wedge ? v + Math.max(0, 1 - v) * low : Math.max(v, 1.8 - 0.8 * low), u = mine + (Math.min(mine, want) - mine) * by, b = Math.max(Math.min(back, Math.max(room, 1.8)), Math.min(room, 4.4 - u));
        if (sd > 0) { E.hi = u; E.lo = -b; } else { E.lo = -u; E.hi = b; }
        continue;
      }
      // (beside its like at another height, and lying open to a greater road on its other side: just its half. Kept a lane
      // wide there too, the two stood with their walls in one another's lane. And with its own whole width on the
      // other side it gives up a little more on this one: its like may have a third road beyond it)
      const u = like && (sd > 0 ? E.a : E.b) === 1 && (sd > 0 ? E.qa : E.qb)?.[2] === 1 ? Math.min(mine, Math.max(v, -back)) : Math.min(mine, Math.max(v, 4.4 - back, like && back > 3.4 ? 1.3 : 1.8)); if (sd > 0) E.hi = u; else E.lo = -u;
    }
    if (!o.link) for (const [q, t, dq, c] of this.across(o, d).values()) if (q.link && !q.st && !o.next?.has(q) && Math.abs(t) > 1) { const v = Math.max(this.spare(q, dq, o), this.spare(q, dq, o, true)); if (v > 0.01) yields.push([t > 0 ? 1 : -1, E.w - v]); }
    // (where a service road on a bridge runs into its end, it is as wide as it can be: between the two was a hole)
    if (o.link) for (const e of [0, 1]) { const near = e ? o.total - d : d; if (near < 7 && (o.meet?.[e] || []).some(([q]) => q.cls === 6)) { const g = Math.min(1, (7 - near) / 3); E.lo = Math.min(E.lo, E.lo + (-w - E.lo) * g); E.hi = Math.max(E.hi, E.hi + (w - E.hi) * g); } }
    for (const [sd, v] of yields) if (sd > 0) E.hi = Math.min(E.hi, v); else E.lo = Math.max(E.lo, -v);
    if (E.hi > top) { E.hi = top; E.b = 1; E.db = topD; E.qb = topQ; } if (E.lo < bot) { E.lo = bot; E.a = 1; E.da = botD; E.qa = botQ; }
    if (E.lo > E.hi) E.lo = E.hi = (E.lo + E.hi) / 2;
    return E;
  }
  // how deep (m) scene point (x, z) at height h lies in another road's surface, whichever way that runs; < 0 outside
  within(o, x, z, h, up = SAME) { // (up: how far above h it may lie)
    let best = -1e9; const dug = !o.st && this.dug?.(x, z);
    for (const [q, i] of this.grid.get(Math.floor(x / C) * 4096 + Math.floor(z / C)) || []) {
      if (q === o || o.next?.has(q) || (dug && q.st)) continue;
      const ax = q.x[i - 1], az = q.z[i - 1], ex = q.x[i] - ax, ez = q.z[i] - az, g = (x - ax) * ex + (z - az) * ez, l2 = ex * ex + ez * ez;
      if (g < 0 || g > l2 || l2 < 1e-6) continue;
      const l = Math.sqrt(l2), u = g / l, t = ((z - az) * ex - (x - ax) * ez) / l;
      if (Math.abs(t) > 14) continue;
      const d = q.d[i - 1] + u;
      { const v = this.rise(q, d) - h; if (v < -SAME || v > up) continue; }
      const Q = this.edges(q, d);
      if (Q.hi - Q.lo > 0.3) best = Math.max(best, Math.min(Q.hi - t, t - Q.lo));
    }
    return best;
  }
  // at o's edge on side sd (d m along): { w: is there a wall (0 none: a road goes on there; 1; 2 a thin one, with another
  // road close behind it), gore: a paved wedge lies there, 1 laid by this road, 2 by that one, dash: a lesser road's lane runs along inside it (its edge line is broken there) }
  side(o, d, sd) {
    const E = this.edges(o, d), at = sd > 0 ? E.hi : -E.lo, was = sd > 0 ? E.b : E.a, h = this.rise(o, d);
    let w = 1, dash = 0;
    if (E.hi - E.lo < 0.3) return { w: 0, dash };
    { const P = this.at(o, d), e = sd * (at + 0.12); if (this.within(o, P.x - P.tz * e, P.z + P.tx * e, h, UNDER) > 0.25) w = 0; }
    for (const [q, t, dq, c] of this.across(o, d).values()) {
      if (o.next?.has(q)) continue;
      const dh = Math.abs(this.rise(q, dq) - h);
      if (dh > 6) continue;
      const Q = this.edges(q, dq), k = 1 / Math.abs(c), same = !o.one || !q.one || o.one * q.one * c > 0;
      // (a ramp that crosses into it from over the other carriageway, drawn on neither: a way through all the same)
      if (q.link && !q.st && dh < SAME && (Math.abs(c) < 0.92 || (!o.link && Q.hi - Q.lo < 0.3)) && Math.abs(sd * t - at) < 2.6) return { w: 0, dash: 0, gore: 0 };
      if (Q.hi - Q.lo < 0.3) continue;
      // (its two edges, on our side sd)
      const u = sd * (t + (c > 0 ? Q.lo : -Q.hi) * k), v = sd * (t + (c > 0 ? Q.hi : -Q.lo) * k), near = Math.min(u, v), far = Math.max(u, v);
      if (far < at + 0.3) continue;
      if (dh < (near < at - 0.3 ? 1.3 : SAME) && near < at + (was && (sd > 0 ? E.qb : E.qa)?.[0] === q ? 0.8 : 0.25) && same) { const facing = (c > 0) === (sd > 0) ? Q.a : Q.b; return { w: 0, dash: facing === 1 && !was ? 1 : 0, gore: was === 2 ? 1 : facing === 2 ? 2 : 0 }; }
      // (where a two-way ramp parts, the wall between them waits till there is room for it beside the lane)
      if (dh < 2 && !same && at < 2.1 && near < at + 0.8) return { w: 0, dash: 0, gore: 0 };
      if (w && near < at + 3.4) w = 2;
    }
    return { w, dash };
  }
  // everything about o along its length: [[d, E (edges), [wall on the + side, on the - side], [broken line, ...], [gore, ...]]]
  // at its own points (run) and wherever it changes in between
  along(o, run) {
    if (o.prof) return o.prof;
    const T = o.f && this.ease(o), at = (d) => { const E = this.edges(o, d), p = this.side(o, d, 1), m = this.side(o, d, -1); return [d, E, [p.w, m.w], [p.dash, m.dash], [p.gore | 0, m.gore | 0], o.f ? this.level(o, d) : 0]; };
    const kind = (v) => v[1].a * 243 + v[1].b * 81 + v[2][0] * 27 + v[2][1] * 9 + v[3][0] * 2 + v[3][1];
    const out = [], V = run.map(at);
    const put = (A, B, depth) => { // between two looks at it
      if (B[0] - A[0] < 0.35) return;
      if (kind(A) !== kind(B)) { const M = at((A[0] + B[0]) / 2); put(A, M, depth + 1); out.push(M); put(M, B, depth + 1); }
    };
    for (let i = 0; i + 1 < V.length; i++) {
      out.push(V[i]);
      const a = V[i][0], b = V[i + 1][0], m = Math.ceil((b - a) / 2);
      if (m < 2) { put(V[i], V[i + 1], 0); continue; }
      const P = [V[i]]; let any = this.across(o, a).size + this.across(o, b).size > 0;
      const smp = []; for (let j = 1; j < m; j++) { const d = a + ((b - a) * j) / m; smp.push(d); any ||= this.across(o, d).size > 0 || !!(T && Math.abs(T[Math.min(T.length - 1, Math.round(d / 2))]) > 0.03); }
      if (!any && kind(V[i]) === kind(V[i + 1]) && Math.abs(V[i][1].w - V[i + 1][1].w) < 0.02 && a > 32 && b < o.total - 32) continue;
      for (const d of smp) P.push(at(d)); P.push(V[i + 1]);
      // (of the looks between, those off the straight line from the last one kept to the next)
      let k = 0;
      for (let j = 1; j < P.length; j++) {
        let need = kind(P[j]) !== kind(P[k]);
        if (!need && j + 1 < P.length) for (let q = k + 1; q <= j && !need; q++) { const f = (P[q][0] - P[k][0]) / (P[j + 1][0] - P[k][0]); for (const e of ['lo', 'hi']) if (Math.abs(P[k][1][e] + (P[j + 1][1][e] - P[k][1][e]) * f - P[q][1][e]) > 0.05) need = true; if (Math.abs(P[k][5] + (P[j + 1][5] - P[k][5]) * f - P[q][5]) > 0.04) need = true; }
        if (!need) continue;
        if (kind(P[j]) !== kind(P[k])) { if (j - 1 > k) out.push(P[j - 1]); put(P[j - 1], P[j], 0); }
        if (j < P.length - 1) out.push(P[j]);
        k = j;
      }
    }
    out.push(V[V.length - 1]);
    // (no scraps of wall a stride long, and no gaps like that in one)
    for (const s of [0, 1]) for (const on of [1, 0]) for (let i = 1; i < out.length; i++) {
      if (!!out[i][2][s] !== !!on || !!out[i - 1][2][s] === !!on) continue;
      let j = i; while (j + 1 < out.length && !!out[j + 1][2][s] === !!on) j++;
      if (j + 1 < out.length && out[j][0] - out[i][0] < (on ? 5 : 1.2)) for (let q = i; q <= j; q++) out[q][2][s] = on ? 0 : out[i - 1][2][s];
      i = j;
    }
    // (a wall that starts at the nose of a wedge comes up over its first 4 m)
    const add = [];
    for (let i = 1; i < out.length; i++) for (const s of [0, 1]) if (!!out[i][2][s] !== !!out[i - 1][2][s] && (out[i][4][s] || out[i - 1][4][s])) add.push(out[i][0] + (out[i][2][s] ? 4 : -4));
    for (const d of add) { const i = out.findIndex((v) => v[0] > d); if (i > 0 && d - out[i - 1][0] > 0.5 && out[i][0] - d > 0.5) out.splice(i, 0, at(d)); }
    this.smooth(o, out, at);
    return (o.prof = out);
  }
  // A WALL RUNS ON. Where something begins or ends beside a road (another deck, a pier's room) its edge came in by metres
  // from one look to the next, and the wall broke off there and went on a lane further in. The wide side comes in to it
  // by degrees instead, a metre in ten, or as gently as the piece has room for
  // (the points it takes for that, marked mid, have no say in the road's height: osmLayer.js)
  smooth(o, out, at) {
    const jumps = [];
    for (const s of [0, 1]) {
      const v = (q) => (s ? -q[1].lo : q[1].hi), own = (q) => q[2][s] && !(s ? q[1].a : q[1].b);
      for (let i = 1; i < out.length; i++) {
        const A = out[i - 1], B = out[i], e = v(B) - v(A), l = B[0] - A[0];
        if (!own(A) || !own(B) || Math.abs(e) < 0.4 || l > Math.abs(e) * 3) continue;
        const w = e > 0 ? 1 : -1, d = e > 0 ? A[0] : B[0], room = e > 0 ? o.total - d : d, low = v(e > 0 ? A : B), r = Math.min(low < 2.2 ? 3 : 10, (room - 0.5) / Math.abs(e)); // (short where the wall comes close to the line cars go by)
        if (r > 1.5) jumps.push([s, w, d, low, r, Math.abs(e)]);
      }
    }
    for (const [, w, d, , r, e] of jumps) for (const f of [0.25, 0.5, 0.75, 1]) {
      const u = d + w * r * e * f, i = out.findIndex((q) => q[0] > u);
      if (i > 0 && u - out[i - 1][0] > 0.6 && out[i][0] - u > 0.6) { const q = at(u), n = out[i - 1]; q[2] = n[2].slice(); q[3] = n[3].slice(); q[4] = n[4].slice(); q.mid = true; out.splice(i, 0, q); }
    }
    for (const [s, w, d, low, r0] of jumps) {
      const on = []; let r = r0;
      for (let i = w > 0 ? 0 : out.length - 1; i >= 0 && i < out.length; i += w) {
        const q = out[i], u = (q[0] - d) * w, was = s ? -q[1].lo : q[1].hi;
        if (u <= 0.01) continue;
        if (!q[2][s] || (s ? q[1].a : q[1].b) || was <= low + u / r0) break;
        on.push([i, u, was]);
        if ((w > 0 ? i === out.length - 1 : !i)) r = Math.min(r, u / (was - low)); // (it is as wide as the next piece where it ends)
      }
      if (r > 1) for (const [i, u] of on) {
        const q = out[i], E = q[1], m = low + u / r;
        if (m < (s ? -E.lo : E.hi) && m + (s ? E.hi : -E.lo) >= 4.4) q[1] = s ? { ...E, lo: -m } : { ...E, hi: m }; // (never less than a lane and its shoulders)
      }
    }
  }
  // where a slip road leaves a main road: [main road, m along it, the side it goes off to (+: right of the way), slip road]
  exits() {
    const out = [];
    for (const o of this.L) {
      if (!o.link || o.one <= 0 || o.total < 12) continue;
      let at = null;
      for (const [q, t, dq, c] of this.across(o, Math.min(o.total * 0.7, 25)).values()) if (!q.link && !q.st && q.one > 0 && c > 0.8 && Math.abs(t) < 14 && Math.abs(this.rise(q, dq) - this.rise(o, Math.min(o.total * 0.7, 25))) < 1.5) at = [q, dq, t > 0 ? -1 : 1, o];
      if (!at) continue;
      const P = this.across(o, 1).get(at[0]); // (it starts in that road)
      if (!P || Math.abs(P[1]) > 3) continue;
      // (along its pieces, to where it comes out)
      let e = o; const seen = new Set([o]);
      for (let g = 0; g < 9; g++) { const n = [...(e.next || [])].find((q) => !seen.has(q) && q.link && q.one > 0 && Math.hypot(q.x[0] - e.x[e.n - 1], q.z[0] - e.z[e.n - 1]) < 1); if (!n) break; seen.add(n); e = n; }
      at[3] = e; out.push(at);
    }
    return out;
  }
}

// ---- WHERE A ROAD GOES UNDERGROUND
// The city's road tunnels aren't there: a road that ran into one stopped in the air over a street, and its traffic with
// it. Such an end gets a tunnel's mouth (tunnelMouth.js). tun: the tunnels left out, [properties, spec, geometry]; line
// ends that lie on one and on no road that is drawn (up(id, e): how high that end is) → { x, z, dx, dz (on into the tunnel), hw, id, e: which end }
export function mouths(feats, tun, k, S, share, up = () => 0) {
  const T = new Set(), at = new Map(), key = (q) => Math.round(q.x) + ',' + Math.round(q.y), out = [];
  for (const [, , geom] of tun) for (const l of geom) for (const q of l) T.add(key(q));
  if (!T.size) return out;
  feats.forEach(([p, spec, geom], fi) => {
    if (spec[1] !== 0) return;
    geom.forEach((l, li) => l.forEach((q, i) => {
      const c = key(q);
      if (!T.has(c)) return;
      const A = at.get(c) || at.set(c, []).get(c), end = i === 0 || i === l.length - 1;
      if (l.length < 2 || !end || spec[2] > 4) { A.stop = true; return; } // (a road goes through there)
      if (spec[2] > 1 && !(up(fi + ':' + li, i ? 1 : 0) > 1.5)) { A.stop = true; return; } // (a street on the ground dips under something and comes up again: left open)
      let j = i; do j += i ? -1 : 1; while (j > 0 && j < l.length - 1 && Math.hypot(l[j].x - q.x, l[j].y - q.y) * k < 9);
      const n = Math.hypot(q.x - l[j].x, q.y - l[j].y) || 1;
      A.push({ x: q.x * k, z: q.y * k, dx: (q.x - l[j].x) / n, dz: (q.y - l[j].y) / n, hw: spec[0] * share(p), id: fi + ':' + li, e: i ? 1 : 0 });
    }));
  });
  for (const A of at.values()) {
    const [a, b] = A;
    if (A.stop || !a || A.length > 3 || a.x < 0 || a.z < 0 || a.x >= S || a.z >= S) continue;
    // (two that part right at the mouth go in as one; one that carries on in the other is no mouth)
    if (A.some((p) => A.some((q) => p.dx * q.dx + p.dz * q.dz < 0.3))) continue;
    if (b) { const m = { ...a, ids: A }; m.dx = A.reduce((s, q) => s + q.dx, 0); m.dz = A.reduce((s, q) => s + q.dz, 0); const l = Math.hypot(m.dx, m.dz) || 1; m.dx /= l; m.dz /= l; m.hw = Math.max(...A.map((q) => q.hw + 8 * Math.sqrt(Math.max(0, 1 - (q.dx * m.dx + q.dz * m.dz) ** 2)))); out.push(m); } else out.push({ ...a, ids: A });
  }
  return out;
}
