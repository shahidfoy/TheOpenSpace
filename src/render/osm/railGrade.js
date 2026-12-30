import { bridgeAreas, flatOn } from './bridgeAreas.js';

// THE RAILWAYS' OWN HEIGHTS. A railway over a street was settled with the roads: a switch held it to the ground like a
// street's junction does, each track took its own way up, and a tile knew nothing of a bridge just past its edge. North of
// Shinjuku eleven tracks lay across Yasukuni-dori at eleven heights. Here a railway's height at a place follows from the map
// round it alone, so every track of a line, and the tile next door, come to the same one: it stands clear of what it
// bridges, and goes down from there on both sides no steeper than G (a railway's bank); tracks side by side are level.
// A level crossing holds it down, as far as STEEP allows.
// Where a line goes underground it is down there at the tunnel's mouth, as real ones are: an open ramp between two walls,
// 1 in 25, from the street down to the portal (MOUTH).
const STEP = 8, G = 0.03, STEEP = 0.055, SIDE = 6.2, NEAR = 350, LONG = 80, C = 24;
const MOUTH = 6.84, RAMP = 0.04, HARD = 0.07, HARDEST = 0.115, DOWN = 230, GAP = 45; // m: how deep a tunnel begins (railways.js COVER, less what a rail lies over its bed); its ramp; a gap in the open this short is roofed over (railways.js lid)
const ALIKE = 200; // m along the line from a known level crossing: the crossings there are level ones too
const LOW = 3.6; // m: over a street under a low bridge (levelBridges.js)
export const RAIL_REACH = 300; // how far past the tile's edge the map matters (m)
const SKIP = new Set(['tram', 'monorail', 'funicular']);
export const isRail = (p) => (p.class === 'rail' || p.class === 'transit') && !SKIP.has(p.subclass);

// lines: [{ x, z (points, m), rail, bridge, layer }], roads and railways, the tile's own and what lies round it
// → each railway line's heights { s: metres along, y }, on line.g; LV: { over (over a street), up (per layer), storey }
export function railGrade(lines, LV, keep = () => false) { // keep(x, z): a surveyed place, whose railways have their own heights
  const deep = lines.filter((o) => o.tunnel); if (deep.length) lines = lines.filter((o) => !o.tunnel); // (the railways' tunnels: only where they begin)
  const R = [], X = [], at = new Map(), px = [], pz = [], own = [], E = [];
  const lev = (o) => (o.bridge ? Math.max(1, o.layer) : 0), ends = new Map();
  // (a bridge and the plain track it ends on share their point; two levels crossing at one point of the map do not)
  const node = (x, z, o) => {
    const i0 = Math.round(x * 2), j0 = Math.round(z * 2);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = at.get(((i0 + a) * 65536 + j0 + b) * 8 + lev(o)); if (v != null && Math.hypot(px[v] - x, pz[v] - z) < 0.5) return v; }
    const v = px.length; px.push(x); pz.push(z); own.push(o); at.set((i0 * 65536 + j0) * 8 + lev(o), v); return v;
  };
  for (const o of lines) {
    if (!o.rail) { X.push(o); continue; }
    R.push(o); o.v = []; o.s = []; o.d = [];
    let d = 0;
    for (let i = 0; i < o.x.length; i++) {
      if (i) {
        const l = Math.hypot(o.x[i] - o.x[i - 1], o.z[i] - o.z[i - 1]), n = Math.ceil(l / STEP);
        for (let k = 1; k < n; k++) { o.s.push(d + (l * k) / n); const v = px.length; px.push(o.x[i - 1] + ((o.x[i] - o.x[i - 1]) * k) / n); pz.push(o.z[i - 1] + ((o.z[i] - o.z[i - 1]) * k) / n); own.push(o); o.v.push(v); }
        d += l;
      }
      o.d.push(d); o.s.push(d);
      const v = node(o.x[i], o.z[i], o); o.v.push(v);
      { const k = Math.round(o.x[i] * 2) + ',' + Math.round(o.z[i] * 2), l = ends.get(k), e = [o, v, !i || i === o.x.length - 1]; if (l) l.push(e); else ends.set(k, [e]); }
    }
    for (let j = 1; j < o.v.length; j++) if (o.v[j] !== o.v[j - 1]) E.push([o.v[j - 1], o.v[j], o.s[j] - o.s[j - 1]]);
  }
  const tips = new Map(); for (const o of deep) for (const i of [0, o.x.length - 1]) { const k = Math.floor(o.x[i] / 4) + ',' + Math.floor(o.z[i] / 4), l = tips.get(k); if (l) l.push([o.x[i], o.z[i]]); else tips.set(k, [[o.x[i], o.z[i]]]); }
  const mouthAt = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of tips.get((Math.floor(x / 4) + a) + ',' + (Math.floor(z / 4) + b)) || []) if (Math.hypot(q[0] - x, q[1] - z) < 1.5) return true; return false; };
  const mouths = []; // [line, metres along it]
  if (deep.length) for (const o of R) { const n = o.x.length - 1, E2 = [0, n].filter((i) => mouthAt(o.x[i], o.z[i]) && !keep(o.x[i], o.z[i])); if (E2.length > 1 && o.d[n] <= GAP && !o.bridge) continue; for (const i of E2) mouths.push([o, o.d[i]]); }
  if (!mouths.length && !lines.some((o) => o.bridge)) return;
  for (const l of ends.values()) for (let i = 1; i < l.length; i++) for (let j = 0; j < i; j++) if (l[i][1] !== l[j][1] && (l[i][2] || l[j][2])) E.push([l[j][1], l[i][1], 0]); // (one that ends there joins what it ends on)
  const N = px.length, segs = new Map(), same = [], put = (o, i, r, k) => {
    const a = [o.x[i - 1], o.z[i - 1], o.x[i] - o.x[i - 1], o.z[i] - o.z[i - 1], o, i];
    for (let p = Math.floor((Math.min(o.x[i - 1], o.x[i]) - r) / C); p <= Math.floor((Math.max(o.x[i - 1], o.x[i]) + r) / C); p++) for (let q = Math.floor((Math.min(o.z[i - 1], o.z[i]) - r) / C); q <= Math.floor((Math.max(o.z[i - 1], o.z[i]) + r) / C); q++) { const kk = k + p + ',' + q, l = segs.get(kk); if (l) l.push(a); else segs.set(kk, [a]); }
  };
  for (const o of X) { o.d = [0]; for (let i = 1; i < o.x.length; i++) { put(o, i, 0, 'x'); o.d.push(o.d[i - 1] + Math.hypot(o.x[i] - o.x[i - 1], o.z[i] - o.z[i - 1])); } }
  for (const o of R) for (let i = 1; i < o.x.length; i++) put(o, i, SIDE, 'r');
  // (two tiles' pieces of one track lie over each other for some metres past the edge between them: joined where either ends)
  for (const o of R) for (const e of [0, o.x.length - 1]) {
    const x = o.x[e], z = o.z[e], f = e ? e - 1 : 1, tx = o.x[f] - x, tz = o.z[f] - z, tl = Math.hypot(tx, tz) || 1;
    for (const c of segs.get('r' + Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      const w = c[4], l2 = c[2] * c[2] + c[3] * c[3]; if (w === o || l2 < 0.01 || lev(w) !== lev(o) || Math.abs(tx * c[2] + tz * c[3]) < 0.98 * tl * Math.sqrt(l2)) continue;
      const u = ((x - c[0]) * c[2] + (z - c[1]) * c[3]) / l2; if (u < 0 || u > 1 || Math.hypot(c[0] + c[2] * u - x, c[1] + c[3] * u - z) > 0.9) continue;
      const sw = w.d[c[5] - 1] + u * Math.sqrt(l2), v = o.v[e ? o.v.length - 1 : 0]; let k = 0; while (k < w.s.length - 2 && w.s[k + 1] < sw) k++;
      E.push([v, w.v[k], Math.abs(sw - w.s[k])], [v, w.v[k + 1], Math.abs(w.s[k + 1] - sw)]);
      if (o.bridge && w.bridge) same.push([o, w]);
    }
  }
  const need = new Float64Array(N), up = new Float64Array(N).fill(1e6), over = [], under = [], plain = []; // over: [line, along it, half width, lower line, along that]
  const hold = (o, s, w, y, A = need, f = Math.max) => { // (and the point before and after: no corner of it hangs lower)
    const n = o.s.length; let a = 0, b = n - 1;
    while (a < n - 1 && o.s[a + 1] <= s - w) a++; while (b > 0 && o.s[b - 1] >= s + w) b--;
    for (let j = a; j <= b; j++) A[o.v[j]] = f(A[o.v[j]], y);
  };
  for (const o of R) for (let i = 1; i < o.x.length; i++) {
    const ax = o.x[i - 1], az = o.z[i - 1], ex = o.x[i] - ax, ez = o.z[i] - az, l = Math.hypot(ex, ez), seen = new Set();
    if (l < 0.3) continue;
    for (let p = Math.floor(Math.min(ax, ax + ex) / C); p <= Math.floor(Math.max(ax, ax + ex) / C); p++) for (let q = Math.floor(Math.min(az, az + ez) / C); q <= Math.floor(Math.max(az, az + ez) / C); q++) for (const k of ['x', 'r']) for (const a of segs.get(k + p + ',' + q) || []) {
      const w = a[4]; if (seen.has(a) || w === o) continue; seen.add(a);
      const den = ex * a[3] - ez * a[2], L2 = Math.hypot(a[2], a[3]), sin = Math.abs(den) / (l * L2 || 1);
      if (sin < 0.12) continue;
      const t = ((a[0] - ax) * a[3] - (a[1] - az) * a[2]) / den, u = ((a[0] - ax) * ez - (a[1] - az) * ex) / den;
      if (t < -1e-3 || t > 1.001 || u < -1e-3 || u > 1.001) continue; // (often at a point they share)
      const s = o.d[i - 1] + t * l;
      if (!w.rail) {
        if (w.bridge && lev(w) > lev(o)) { if (!keep(ax + ex * t, az + ez * t)) under.push([o, s, Math.min(40, (w.hw + 2) / sin), w, w.d[a[5] - 1] + u * L2]); }
        else if (!o.bridge && !w.bridge) { if (w.car) plain.push([o, s, Math.min(30, (w.hw + 2.5) / sin)]); } // (a level crossing)
        else if (o.bridge && o.low != null && !w.bridge) hold(o, s, (w.hw + 1) / sin, Math.max(0, Math.min(LOW, 0.05 * Math.min(o.low & 1 ? s : 1e9, o.low & 2 ? o.d[o.d.length - 1] - s : 1e9)))); // (between two level crossings: as much room as there is)
        else if (o.bridge && lev(o) > lev(w)) hold(o, s, Math.min(40, (w.hw + 4) / sin), LV.over + (w.bridge ? LV.storey + LV.up * (Math.min(3, w.layer || 1) - 1) : 0));
      } else if (lev(o) > lev(w) && t > 0.001 && t < 0.999) over.push([o, s, Math.min(25, 4 / sin), w, w.d[a[5] - 1] + u * L2, sin]);
    }
  }
  // a long bridge is a viaduct, and stands at its height all along: its pieces, end to end
  const top = R.map((_, i) => i), find = (i) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; }, id = new Map(R.map((o, i) => [o, i])), box = new Map();
  for (const l of ends.values()) { const B = l.filter(([o,, e]) => o.bridge && e); for (let i = 1; i < B.length; i++) top[find(id.get(B[i][0]))] = find(id.get(B[0][0])); }
  for (const [a, b] of same) top[find(id.get(a))] = find(id.get(b));
  for (const o of R) if (o.bridge) { const f = find(id.get(o)), b = box.get(f) || [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < o.x.length; i++) { b[0] = Math.min(b[0], o.x[i]); b[1] = Math.min(b[1], o.z[i]); b[2] = Math.max(b[2], o.x[i]); b[3] = Math.max(b[3], o.z[i]); } box.set(f, b); }
  // (each value handed on along the lines, less g a metre: the highest that reaches a point stays)
  const spread = (A, g) => { for (let it = 0, more = true; more && it < 80; it++) { more = false; for (const [a, b, l] of E) { if (A[a] - g * l > A[b] + 1e-4) { A[b] = A[a] - g * l; more = true; } if (A[b] - g * l > A[a] + 1e-4) { A[a] = A[b] - g * l; more = true; } } E.reverse(); } };
  // (but comes down to a tunnel's mouth, as steep as it must)
  const on = new Float64Array(N).fill(-1e6); for (const [o, s] of mouths) hold(o, s, 0, 0, on); if (mouths.length) spread(on, 1);
  for (const o of R) if (o.bridge && o.low == null) { const b = box.get(find(id.get(o))); if (Math.hypot(b[2] - b[0], b[3] - b[1]) > LONG) for (const v of o.v) { const h = Math.min(LV.over + LV.up * (Math.min(3, Math.max(1, o.layer)) - 1), -on[v] * STEEP - MOUTH); if (h > 0) need[v] = Math.max(need[v], h); } }
  // how far each point is from a bridge of its own line: a plain track beside a bridge goes up with it if it comes to one
  // itself close by (the map's bridges don't all begin at the same place); one that doesn't stays down beside the ramp
  const far = new Float64Array(N).fill(-1e6); for (const o of R) if (o.bridge) for (const v of o.v) far[v] = 0;
  spread(far, 1); for (let v = 0; v < N; v++) far[v] = -far[v];
  // tracks side by side
  for (const o of R) for (let j = 0; j < o.v.length; j++) {
    const v = o.v[j], x = px[v], z = pz[v], a = o.v[Math.max(0, j - 1)], b = o.v[Math.min(o.v.length - 1, j + 1)], tx = px[b] - px[a], tz = pz[b] - pz[a], tl = Math.hypot(tx, tz) || 1;
    for (const s of segs.get('r' + Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
      const w = s[4]; if (w === o) continue;
      const l2 = s[2] * s[2] + s[3] * s[3]; if (l2 < 0.01) continue;
      const u = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / l2; if (u < 0 || u > 1 || Math.abs(tx * s[2] + tz * s[3]) < 0.96 * tl * Math.sqrt(l2)) continue;
      if (Math.hypot(s[0] + s[2] * u - x, s[1] + s[3] * u - z) > SIDE) continue;
      const sw = w.d[s[5] - 1] + u * Math.sqrt(l2); let k = 0; while (k < w.s.length - 2 && w.s[k + 1] < sw) k++;
      const near = far[v] < NEAR, nearW = Math.min(far[w.v[k]], far[w.v[k + 1]]) < NEAR;
      if (o.bridge && w.bridge ? lev(o) !== lev(w) : near !== nearW) continue;
      if ((-on[v] < DOWN) !== (Math.max(-on[w.v[k]], -on[w.v[k + 1]]) < DOWN)) continue; // (one goes down into a tunnel there, and the one beside it goes on over the streets)
      E.push([v, w.v[k], Math.abs(sw - w.s[k])], [v, w.v[k + 1], Math.abs(w.s[k + 1] - sw)]);
    }
  }
  // a crossing known to be on the level (levelBridges.js) stays so, and so do the others the line comes to close by (as the four
  // south of Shinjuku): a bridge among them is only as high as the track can climb from there
  const known = R.filter((o) => o.known), most = known.length ? new Float64Array(N).fill(-1e6) : null, limit = () => { if (most) for (let v = 0; v < N; v++) need[v] = Math.min(need[v], -most[v]); };
  if (most) {
    const c = most.slice(); for (const o of known) for (const v of o.v) c[v] = 0; spread(c, 1);
    for (const q of plain) { const [o, s] = q; q.level = o.s.some((v, j) => Math.abs(v - s) <= STEP && -c[o.v[j]] < ALIKE); if (q.level) hold(o, s, 0, 0, most); }
    for (const o of known) for (const v of o.v) most[v] = 0;
    spread(most, STEEP); limit();
  }
  // one railway over another, from the lowest up. The lower one keeps the height it has without the upper: the two are
  // often one line further on, and would push each other up without end
  const Y = need.slice(); spread(Y, G);
  for (let l = 0; l < 4; l++) {
    const X = over.filter(([,,, q]) => lev(q) === l).map(([o, s, w, q, sq, sin]) => { let k = 0; while (k < q.s.length - 2 && q.s[k + 1] < sq) k++; return [o, s, w, q, sq, sin, k, Math.max(Y[q.v[k]], Y[q.v[k + 1]])]; });
    let more = false;
    for (const [o, s, w, q, sq, sin, k, y0] of X) {
      if (sin < 0.4 && far[q.v[k]] < 80) continue; // (a crossover between two tracks of one line, not a flyover)
      hold(q, sq, Math.min(25, 4 / sin), y0, up, Math.min);
      const y = y0 + LV.storey + 0.3;
      if (o.s.some((v, j) => Math.abs(v - s) <= w + STEP && Y[o.v[j]] < y - 0.05)) { hold(o, s, w, y, Y); hold(o, s, w, y); more = true; }
    }
    if (more) spread(Y, G);
  }
  // a level crossing holds the track down. Where that can't be, close by a bridge, the street goes through under the track:
  // an opening in its bank as wide as the road and its pavements
  for (let it = 0; it < 3; it++) {
    const low = need.slice(); spread(low, STEEP);
    let more = false;
    for (const q of plain) if (!q.open && !q.level) {
      const [o, s, w] = q; let top = 0; o.s.forEach((v, j) => { if (Math.abs(v - s) <= STEP) top = Math.max(top, low[o.v[j]]); });
      if (top > 1) { q.open = more = true; hold(o, s, w, LV.over); hold(o, s, w, LV.over, Y); (o.open ||= []).push([s - w, s + w]); }
    }
    limit(); if (!more) break;
    spread(Y, G);
  }
  for (const q of plain) if (!q.open) hold(q[0], q[1], 0, 0, up, Math.min);
  // (what keeps a track from going down: a level crossing. One that passes over it doesn't, there is only the more room: by Osaka
  // station the tracks lay on the street at the mouths of their tunnels, 7 m over them, for the viaduct above)
  const cross = new Float64Array(N).fill(1e6); for (const q of plain) if (!q.open) hold(q[0], q[1], 0, 0, cross, Math.min);
  // a street over the railway with no room to climb (Jingu-bashi by Harajuku, the bridges at Ebisu and Meguro) stays about
  // level, and the railway goes under it in a cutting. A level crossing or a bridge of its own close by holds it up
  const dip = new Float64Array(N).fill(1e6), room = climbs(X);
  for (const [o, s, w, q, sq] of under) {
    const h = q.main ? LV.over : q.flat ? 0 : // (flat: on a bridge whose outline is mapped, level with the street)
      Math.min(LV.over, room(q, sq)), y = LV.over - h < 0.6 ? 0 : h - LV.over; // (what the street climbs, the railway needn't go down)
    if (y < 0) hold(o, s, w, y, dip, Math.min);
    (q.under ||= []).push([o, s, sq]);
  }
  const neg = (A) => { for (let v = 0; v < N; v++) A[v] = -A[v]; }, least = need.slice();
  for (let v = 0; v < N; v++) if (!(need[v] > 0)) least[v] = cross[v] < 1 ? cross[v] : -1e6; // (cross: still only where a level crossing holds it)
  spread(least, STEEP);
  neg(up); spread(up, STEEP); neg(up); neg(dip); spread(dip, G); neg(dip);
  let sharp = 0.07, by = null; // (how steep it is near a mouth with no room, and how far from one)
  if (mouths.length) { const down = new Float64Array(N).fill(-1e6); for (const [o, s] of mouths) hold(o, s, 4, MOUTH, down); spread(down, RAMP);
    // (a viaduct ends right before the mouth, as at Meguro: the ramp there as steep as a metro climbs)
    const hard = need.slice(); for (let v = 0; v < N; v++) if (!(need[v] > 0)) hard[v] = cross[v] < 1 ? cross[v] : -1e6;
    spread(hard, HARD);
    // (and where even that is too gentle to get down from the street before it, steeper still: better than a step in the track)
// (and where not even that is enough, the crossing being right at the mouth, as steep as it takes: over a few metres of track)
    for (const steep of [HARDEST, 0.15, 0.2]) {
      const stuck = mouths.filter(([o, s]) => hard[o.v[s ? o.v.length - 1 : 0]] > 0.3 - MOUTH); if (!stuck.length) break;
      sharp = steep; by = new Float64Array(N).fill(-1e6); const most = need.slice(); for (const [o, s] of stuck) hold(o, s, 0, 0, by); spread(by, 1); for (let v = 0; v < N; v++) if (!(need[v] > 0)) most[v] = cross[v] < 1 ? cross[v] : -1e6; spread(most, steep); for (let v = 0; v < N; v++) if (-by[v] < DOWN) hard[v] = most[v]; }
    for (let v = 0; v < N; v++) { dip[v] = Math.min(dip[v], -down[v]); const f = Math.max(0, Math.min(1, (-down[v] - 2) / 8)); if (f < 1 && hard[v] < least[v]) least[v] = hard[v] + (least[v] - hard[v]) * f; }
  }
  for (let v = 0; v < N; v++) Y[v] = Math.max(least[v], Math.min(Y[v], up[v], dip[v]));
  // (a level crossing left less than a metre off the street: the last of it on a steeper bit of track)
  const cap = new Float64Array(N).fill(1e6);
  for (const [o, s, w, open] of plain.map((q) => [...q, q.open])) if (!open && Math.abs(gradeAt({ s: o.s, y: o.v.map((v) => Y[v]) }, s)) < 1) hold(o, s, w, 0, cap, Math.min);
  const caps = cap.slice(); neg(cap); spread(cap, 0.07); neg(cap);
  if (by) { neg(caps); spread(caps, sharp); neg(caps); for (let v = 0; v < N; v++) if (-by[v] < DOWN) cap[v] = caps[v]; }
  for (let v = 0; v < N; v++) Y[v] = Math.max(-cap[v], Math.min(cap[v], Y[v]));
  for (const q of X) if (q.under) q.rails = q.under.map(([o, s, sq]) => [sq, gradeAt({ s: o.s, y: o.v.map((v) => Y[v]) }, s)]);
  for (const o of R) o.g = { s: o.s, y: o.v.map((v) => Y[v]), open: o.open };
}
// how high a street's bridge gets where it crosses a railway: from its next junction on either side, which stays on the
// ground, up a slope of 1 in 25. (line, metres along it) → m
function climbs(X) {
  const at = new Map(), key = (o, i) => Math.round(o.x[i] * 2) + ',' + Math.round(o.z[i] * 2);
  for (const o of X) if (o.car) for (let i = 0; i < o.x.length; i++) {
    const k = key(o, i); let a = at.get(k); if (!a) at.set(k, (a = { on: [], ways: [] })); a.on.push([o, i]);
    for (const j of [i - 1, i + 1]) if (o.x[j] != null) { const d = Math.atan2(o.z[j] - o.z[i], o.x[j] - o.x[i]); if (!a.ways.some((e) => Math.cos(e - d) > 0.94)) a.ways.push(d); }
  }
  const run = (o, i, dir, D, deep) => { // on along the road to where it meets another
    for (;;) {
      const a = at.get(key(o, i)); if (a?.ways.length > 2 || D > 170) return D;
      if (o.x[i + dir] == null) {
        const n = deep < 12 && a?.on.find(([q, j]) => q !== o && (j === 0 || j === q.x.length - 1) && !(Math.abs(q.d[q.d.length - 1] - o.d[o.d.length - 1]) < 0.5 && a.on.length > 1 && q.x[j ? j - 1 : 1] === o.x[i - dir]));
        return n ? run(n[0], n[1] + (n[1] ? -1 : 1), n[1] ? -1 : 1, D + Math.abs(n[0].d[n[1]] - n[0].d[n[1] + (n[1] ? -1 : 1)]), deep + 1) : 1e3; // (an end on nothing: the map goes on past there)
      }
      D += Math.abs(o.d[i + dir] - o.d[i]); i += dir;
    }
  };
  return (o, s) => { let i = 1; while (i < o.d.length - 1 && o.d[i] < s) i++; return 0.04 * Math.min(run(o, i, 1, o.d[i] - s, 0), run(o, i - 1, -1, s - o.d[i - 1], 0)); };
}
// a line's height, metres along it
export function gradeAt({ s, y }, d) {
  const n = s.length; if (d <= s[0]) return y[0]; if (d >= s[n - 1]) return y[n - 1];
  let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m; }
  return y[a] + ((y[b] - y[a]) * (d - s[a])) / Math.max(1e-6, s[b] - s[a]);
}
// the railway beside a place on a track: beside(id, x, z, nx, nz, h, reach) → how far off its middle is to that side (m; 0: none
// there at the like height). The deck goes on to the middle between two tracks, with no wall there
export function trackSides(L) {
  const g = new Map(), Q = 24;
  for (const o of L) if (o.own) for (let i = 1; i < o.x.length; i++) for (let p = Math.floor((Math.min(o.x[i - 1], o.x[i]) - 18) / Q); p <= Math.floor((Math.max(o.x[i - 1], o.x[i]) + 18) / Q); p++) for (let q = Math.floor((Math.min(o.z[i - 1], o.z[i]) - 18) / Q); q <= Math.floor((Math.max(o.z[i - 1], o.z[i]) + 18) / Q); q++) { const k = p + ',' + q, l = g.get(k); if (l) l.push([o, i]); else g.set(k, [[o, i]]); }
  return (id, x, z, nx, nz, h, reach) => {
    let best = 0;
    for (const [o, i] of g.get(Math.floor(x / Q) + ',' + Math.floor(z / Q)) || []) {
      if (o.fi + ':' + o.li === id) continue;
      const ex = o.x[i] - o.x[i - 1], ez = o.z[i] - o.z[i - 1], den = nx * ez - nz * ex; if (Math.abs(den) < 1e-6) continue; // (straight across from here)
      const t = ((o.x[i - 1] - x) * ez - (o.z[i - 1] - z) * ex) / den, u = ((o.x[i - 1] - x) * nz - (o.z[i - 1] - z) * nx) / den;
      if (t < 0.3 || t > reach || u < -0.02 || u > 1.02) continue;
      const y = o.grade ? gradeAt(o.grade, o.d[i - 1] + (o.d[i] - o.d[i - 1]) * u) : 0;
      if (Math.abs(y - h) < 1.3 && (!best || t < best)) best = t;
    }
    return best;
  };
}
// what lies past the tile's edges: the transportation layers of those of its neighbours that a railway of its own comes near
// (load(dx, dy) → a tile's layer or null) → [{ x, z, rail, bridge, layer, hw, car }]
export async function railsRound(layer, k, ext, roadOf, load) {
  if (!layer) return [];
  const m = RAIL_REACH / k, side = new Set();
  for (let f = 0; f < layer.length; f++) {
    const e = layer.feature(f); if (e.type !== 2 || !isRail(e.properties) || e.properties.brunnel === 'tunnel') continue;
    for (const l of e.loadGeometry()) for (const q of l) { const a = [q.x < m ? -1 : 0, q.x > ext - m ? 1 : 0], b = [q.y < m ? -1 : 0, q.y > ext - m ? 1 : 0]; for (const dx of a) for (const dy of b) if (dx || dy) side.add(dx + ',' + dy); }
  }
  const out = [];
  await Promise.all([...side].map(async (q) => { const [dx, dy] = q.split(',').map(Number), L = await load(dx, dy).catch(() => null); if (L) gather(L, k, roadOf, out, dx * ext, dy * ext, (x, z) => x > -m && z > -m && x < ext + m && z < ext + m); }));
  return out;
}
// a railway's tunnel, as railGrade takes it
export const tunnelOf = (l, k, ox = 0, oy = 0) => ({ x: l.map((q) => (q.x + ox) * k), z: l.map((q) => (q.y + oy) * k), rail: true, tunnel: true });
function gather(layer, k, roadOf, out, ox, oy, keep) {
  const areas = bridgeAreas(layer, k, 1e5);
  for (let f = 0; f < layer.length; f++) {
    const e = layer.feature(f), p = e.properties, w = roadOf(p), rail = isRail(p); if (e.type !== 2 || w == null || p.indoor || (p.brunnel === 'tunnel' && !rail)) continue;
    if (p.brunnel === 'tunnel') { for (const l of e.loadGeometry()) if (l.length > 1 && l.some((q) => keep(q.x + ox, q.y + oy))) out.push(tunnelOf(l, k, ox, oy)); continue; }
    if (!rail && (p.class === 'rail' || p.class === 'transit')) continue;
    for (const l of e.loadGeometry()) if (l.length > 1 && l.some((q) => keep(q.x + ox, q.y + oy))) out.push({ x: l.map((q) => (q.x + ox) * k), z: l.map((q) => (q.y + oy) * k), rail, bridge: p.brunnel === 'bridge', low: p.low, known: p.known, layer: +p.layer || 0, hw: w, car: p.class !== 'service', main: p.class === 'motorway', flat: p.brunnel === 'bridge' && !rail && !/motorway|trunk/.test(p.class) && flatOn(areas, l.map((q) => q.x * k), l.map((q) => q.y * k)) });
  }
}
