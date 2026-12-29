// ROOM TO PASS. The heights of a city's raised roads are settled together (osmWorker.js elevate), and where three or
// four of them cross within a few metres not every rule can be kept: here and there a road was left lying a metre or two
// under another, its walls across the lanes, and a car drove into them. Last of all those places are put right: the two
// are taken a storey apart, or, where there is no way to climb that far (or they lie along one another), brought level,
// so that one drives through on the surface of the other. What can't be done within the steepest slope stays as it was.
const FREE = 3.8, PASS = 3.45, LEVEL = 0.5, EDGE = 0.9;

// roads: { p: [point ...], s: [metres along ...], x, z: where each point is, hw, main: a highway's own lanes, bridge,
// layer }; flat: streets on the ground [ax, az, bx, bz, hw, road]; H: each point's height; fixed(v): it can't move.
// → { level: the spots that are level now, [road, metres along it, the other (or null: a street on the ground)] ...;
// bound: the roads that lie level with one another up there, or over a raised one, [road, road] ... }
export function makeRoom(roads, flat, H, fixed) {
  const C = 40, grid = new Map(), put = (ax, az, bx, bz, m, s) => { for (let i = Math.floor((Math.min(ax, bx) - m) / C); i <= Math.floor((Math.max(ax, bx) + m) / C); i++) for (let j = Math.floor((Math.min(az, bz) - m) / C); j <= Math.floor((Math.max(az, bz) + m) / C); j++) { const k = i * 8192 + j, l = grid.get(k); if (l) l.push(s); else grid.set(k, [s]); } };
  for (const q of roads) for (let j = 1; j < q.p.length; j++) put(q.x[j - 1], q.z[j - 1], q.x[j], q.z[j], q.hw + 1, [q.x[j - 1], q.z[j - 1], q.x[j], q.z[j], q, j]);
  for (const [ax, az, bx, bz, hw, q] of flat) put(ax, az, bx, bz, hw + 1, [ax, az, bx, bz, null, hw, q]);
  // every 3 m along each road: the roads its middle lies on, over or under. { o, s, a, b, t: between which of its points, q, c, d, u, run }
  const K = [], runs = [];
  for (const o of roads) {
    const last = new Map();
    for (let j = 1; j < o.p.length; j++) {
      const l = o.s[j] - o.s[j - 1], n = Math.max(1, Math.ceil(l / 3)), ex = o.x[j] - o.x[j - 1], ez = o.z[j] - o.z[j - 1], el = Math.hypot(ex, ez) || 1;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = o.x[j - 1] + ex * t, z = o.z[j - 1] + ez * t, s = o.s[j - 1] + l * t, got = new Map();
        for (const g of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) {
          const q = g[4]; if (q === o || (!q && !(o.main || o.ramp))) continue;
          if (q && !(o.main || o.ramp || q.main || q.ramp)) continue; // (streets alone keep their own rules)
          const fx = g[2] - g[0], fz = g[3] - g[1], l2 = fx * fx + fz * fz; if (l2 < 0.01) continue;
          const u = ((x - g[0]) * fx + (z - g[1]) * fz) / l2; if (u < 0 || u > 1) continue;
          const d = Math.hypot(g[0] + fx * u - x, g[1] + fz * u - z); if (d > (q ? q.hw : g[5]) + EDGE) continue;
          const key = q || g[6], was = got.get(key); if (was && was[2] <= d) continue;
          got.set(key, [g, u, d, Math.abs(ex * fx + ez * fz) / el / Math.sqrt(l2)]);
        }
        for (const [key, [g, u, away, cos]] of got) {
          const q = g[4]; let r = last.get(key);
          if (!r || s - r.to > 7) { r = { o, q, from: s, to: s, cos, K: [] }; last.set(key, r); runs.push(r); }
          // (ease: once it is well to one side it may begin to part, a metre for each)
          r.to = s; const c = { a: o.p[j - 1], b: o.p[j], t, c: q ? q.p[g[5] - 1] : -1, d: q ? q.p[g[5]] : -1, u, s, ease: Math.max(0, away - 0.6 * (q ? q.hw : g[5])) }; r.K.push(c); K.push(c);
        }
      }
    }
  }
  const dy = (h, c) => h[c.a] + (h[c.b] - h[c.a]) * c.t - (c.c < 0 ? 0 : h[c.c] + (h[c.d] - h[c.c]) * c.u);
  const H0 = Float64Array.from(H), heavy = new Uint8Array(H.length);
  for (const o of roads) if (o.main && !o.ramp) for (const v of o.p) heavy[v] = 1;
  // how each stretch stands: tight (a car can't pass), or as it should be, which it must stay
  const tight = [];
  for (const r of runs) {
    const D = r.K.map((c) => dy(H0, c)), lo = Math.min(...D.map(Math.abs)); r.sign = D.reduce((a, b) => a + b, 0) >= 0 ? 1 : -1;
    r.level = D.every((d) => Math.abs(d) < LEVEL + 0.1);
    if (!D.some((d) => Math.abs(d) >= LEVEL + 0.1 && Math.abs(d) < PASS)) { r.mode = r.level ? 'same' : lo >= PASS ? 'over' : null; r.keep = Math.min(lo, FREE); continue; }
    // (one road running on into another, or out of it: level as long as they lie on each other)
    const joins = D.some((d) => Math.abs(d) < LEVEL), way = r.cos > 0.85;
    const over = FREE - Math.min(...D.map((d) => d * r.sign)), same = Math.max(...D.map(Math.abs));
    if (r.q && r.o.bridge && r.q.bridge && r.o.layer !== r.q.layer && !joins) r.sign = r.o.layer > r.q.layer ? 1 : -1;
    // (pass: it comes out from under that road's middle first, and climbs to its side after)
    r.K.forEach((c, i) => { c.mid = !c.ease && Math.abs(D[i]) > 1.2 ? Math.sign(D[i]) : 0; });
    r.ask = joins ? (r.K.some((c) => c.mid) ? ['same', 'pass', 'near'] : ['same', 'near']) : way ? [...(same < over ? ['same', 'over'] : ['over', 'same']), 'pass'] : ['over', 'same'];
    // (a street and a highway never share a surface: apart where they cross, and along one another as they were)
    if (!r.q || !(r.o.main || r.o.ramp) !== !(r.q.main || r.q.ramp)) { if (way) { r.mode = null; r.keep = 0; continue; } r.ask = ['over']; }
    r.keep = FREE; tight.push(r);
  }
  const bound = [], bind = (h) => { const got = new Set(); for (const r of runs) if (r.q && r.K.some((c) => { const d = dy(h, c), y = h[c.a] + (h[c.b] - h[c.a]) * c.t; return Math.min(y, y - d) > 0.3 && Math.abs(d) < 8; })) { const k = r.o.o.fi + ':' + r.o.o.li + ' ' + r.q.o.fi + ':' + r.q.o.li; if (!got.has(k)) { got.add(k); bound.push([r.o.o, r.q.o]); } } return bound; };
  if (!tight.length) { return { level: [], bound: bind(H0) }; }
  const segs = [];
  for (const o of roads) for (let j = 1; j < o.p.length; j++) { const l = Math.max(0.3, o.s[j] - o.s[j - 1]), a = o.p[j - 1], b = o.p[j]; segs.push([a, b, l, Math.max((o.main && !o.ramp ? 0.065 : 0.105) * l, Math.abs(H0[b] - H0[a]))]); }
  const w = (v) => (v < 0 || fixed(v) ? 0 : heavy[v] ? 0.35 : 1);
  const W = Float32Array.from(H0, (_, v) => w(v));
  const solve = () => {
    const h = Float64Array.from(H0), act = runs.filter((r) => r.mode);
    const push = (c, e) => { // (move the two apart by e)
      const wa = W[c.a] * (1 - c.t), wb = W[c.b] * c.t, wc = c.c < 0 ? 0 : W[c.c] * (1 - c.u), wd = c.c < 0 ? 0 : W[c.d] * c.u, n = wa * (1 - c.t) + wb * c.t + wc * (1 - c.u) + wd * c.u;
      if (n < 1e-3) return; const f = e / Math.max(0.12, n);
      h[c.a] += f * wa; h[c.b] += f * wb; if (c.c >= 0) { h[c.c] -= f * wc; h[c.d] -= f * wd; }
    };
    for (let it = 0; it < 260; it++) {
      for (const r of act) for (const c of r.K) { const d = dy(h, c); if (r.mode === 'pass') { const e = c.mid ? FREE - d * c.mid : 0; if (e > 0) push(c, e * c.mid * 0.7); } else if (r.mode !== 'over') { const e = (r.ask ? 0.05 : LEVEL) + c.ease; if (Math.abs(d) > e) push(c, -Math.sign(d) * (Math.abs(d) - (r.ask ? c.ease : 0)) * 0.7); } else { const e = r.keep - d * r.sign; if (e > 0) push(c, e * r.sign * 0.7); } }
      for (let n = 0; n < segs.length; n++) { const [a, b, , m] = segs[it & 1 ? n : segs.length - 1 - n], d = h[b] - h[a], e = Math.abs(d) - m; if (e <= 0.002) continue; const wa = W[a], wb = W[b]; if (!wa && !wb) continue; const f = (Math.sign(d) * e) / (wa + wb); h[a] += f * wa; h[b] -= f * wb; }
      // (its slope changes gently, where it has been moved at all)
      if (it < 200) for (const o of roads) { const P = o.p, s = o.s; for (let j = 1; j + 1 < P.length; j++) { const v = P[j]; if (!W[v] || Math.abs(h[v] - H0[v]) < 0.05) continue; const a = s[j] - s[j - 1], b = s[j + 1] - s[j], c = h[P[j - 1]] + ((h[P[j + 1]] - h[P[j - 1]]) * a) / (a + b || 1); h[v] += (c - h[v]) * 0.12; } }
      for (let v = 0; v < h.length; v++) if (h[v] < 0) h[v] = Math.min(0, H0[v]); // (a railway on its way down to a tunnel stays down)
    }
    return h;
  };
  // (near: as level as can be, where the whole stretch can't; does it hold? each stretch that was tight, and what was well before)
  const good = (h, r) => (r.mode === 'near' ? true : r.mode === 'pass' ? r.K.every((c) => !c.mid || dy(h, c) * c.mid > PASS - 0.25) : r.mode === 'same' ? r.K.every((c) => Math.abs(dy(h, c)) < LEVEL + 0.1 + c.ease) : r.K.every((c) => dy(h, c) * r.sign > Math.min(r.keep, PASS) - 0.05));
  for (const r of tight) r.mode = r.ask[0];
  let h = null;
  for (let go = 0; go < 6; go++) {
    h = solve();
    const steep = new Set(); for (const [a, b, l, m] of segs) if (Math.abs(h[b] - h[a]) > m + 0.03 * l + 0.02) { steep.add(a); steep.add(b); }
    let more = false;
    for (const r of tight) if (r.mode && (!good(h, r) || r.K.some((c) => steep.has(c.a) || steep.has(c.b) || steep.has(c.c) || steep.has(c.d)))) { r.mode = r.ask[r.ask.indexOf(r.mode) + 1] || null; more = true; }
    if (!more) { // (what it cost elsewhere: a stretch that was free and is not any more lets go of the nearest it was moved for)
      const bad = runs.filter((r) => !r.ask && r.mode && !good(h, r)); if (!bad.length) break;
      for (const b of bad) for (const r of tight) if (r.mode && (r.o === b.o || r.q === b.o || r.o === b.q || (r.q && r.q === b.q))) { r.mode = null; more = true; }
      if (!more) break;
    }
  }
  for (let v = 0; v < h.length; v++) H[v] = h[v];
  return { level: tight.filter((r) => r.mode === 'same').flatMap((r) => r.K.map((c) => [r.o, c.s, r.q])), bound: bind(H) };
}
