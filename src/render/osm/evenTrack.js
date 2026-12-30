// A TRACK LIES EVEN. Laid on the ground point by point it went up and down with every bump of the height map, and a ride
// with it. Real track runs level or on one long slope: here it is drawn tight, like a string, between the lowest and the
// highest it may lie at each point, through all the pieces that run on into one another, and its bends are eased. No three.js in here
// (test/evenTrack.test.js).
const DEEPEST = -5, GIVE = 0.06; // (tracks on five levels, as under Grand Central: how steeply a line leaves the place where it must keep clear of another there. At STEEP, less than the ramps between the levels, the lower ones were drawn up in among the upper)
const JOIN = 1.5, STEEP = 0.05, EASED = 24, MOST = 14, ON = 1.6, DEEP = 7, APART = 5.6, SOFT = 0.8; // (a branch: how near its end lies to the line, how far apart in height the map may have them, from where on they are two tubes)
// m: ends that meet; the steepest left alone; how far a bend is drawn out; how far a steep piece may leave its place

// WHERE ONE LINE BRANCHES OFF ANOTHER: T ends on the middle of U and runs on as it does. The map has the two on different levels
// as often as not, metres apart, and the one's tube ran through the other's. -> a Map track -> a Map track -> the stretches of
// the first [from, to] (metres along it) where it has not yet left the second
export function switches(tracks) {
  const C = 32, at = new Map(), out = new Map(), ends = [], add = (A, B, r) => { let m = out.get(A); if (!m) out.set(A, (m = new Map())); const l = m.get(B); if (l) l.push(r); else m.set(B, [r]); };
  for (const U of tracks) for (let j = 0; j + 1 < U.P.length; j++) { const a = U.P[j], b = U.P[j + 1]; for (const k of new Set([Math.floor(a.x / C) + ',' + Math.floor(a.z / C), Math.floor(b.x / C) + ',' + Math.floor(b.z / C)])) { const l = at.get(k); if (l) l.push([U, j]); else at.set(k, [[U, j]]); } }
  // the nearest of each track round the point i of T (only: that one): { d, h, s: metres along it, cos, tip: is that its end? }
  const round = (T, i, only) => {
    const { x, z } = T.P[i], q = T.P[i + 1] || T.P[i], o = T.P[i + 1] ? T.P[i] : T.P[i - 1], tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1, best = new Map();
    for (let p = -1; p <= 1; p++) for (let r = -1; r <= 1; r++) for (const [U, j] of at.get((Math.floor(x / C) + p) + ',' + (Math.floor(z / C) + r)) || []) {
      if (U === T || (only && U !== only)) continue; const a = U.P[j], b = U.P[j + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, f = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = Math.hypot(a.x + dx * f - x, a.z + dz * f - z), was = best.get(U);
      if (!was || d < was.d) best.set(U, { d, h: Math.abs(U.y[j] + (U.y[j + 1] - U.y[j]) * f - T.y[i]), s: a.s + (b.s - a.s) * f, cos: Math.abs(tx * dx + tz * dz) / (tl * Math.sqrt(l2)), tip: (!j && f <= 0) || (j === U.P.length - 2 && f >= 1) });
    }
    return best;
  };
  for (const T of tracks) if (T.P.length > 1) for (const e of [0, T.P.length - 1]) { const o = T.P[e ? e - 1 : 1], l = Math.hypot(o.x - T.P[e].x, o.z - T.P[e].z) || 1; ends.push({ T, e, x: T.P[e].x, z: T.P[e].z, u: [(o.x - T.P[e].x) / l, (o.z - T.P[e].z) / l] }); }
  for (const { T, e, x, z, u } of ends) {
    const on = ends.some((E) => E.T !== T && Math.hypot(E.x - x, E.z - z) < JOIN && E.u[0] * u[0] + E.u[1] * u[1] < -0.8); // (it goes on as the next piece: no branch)
    for (const [U, b] of round(T, e)) {
      if (b.tip || !(b.d < 3 && b.h < 1.2) && !(!on && b.d < ON && b.h < DEEP && b.cos > 0.9)) continue;
      // (as far as the two run together)
      const st = e ? -1 : 1; let lo = b.s, hi = b.s, i = e; while (T.P[i + st]) { const c = round(T, i + st, U).get(U); if (!c || c.d > APART || c.cos < 0.9 || Math.abs(c.s - b.s) > 900) break; i += st; lo = Math.min(lo, c.s); hi = Math.max(hi, c.s); }
      const r = [T.P[e].s, T.P[i].s].sort((p, q) => p - q); add(T, U, [r[0] - 12, r[1] + 12]); add(U, T, [lo - 12, hi + 12]);
    }
  }
  return out;
}
const within = (R, s) => !!R && R.some(([a, b]) => s >= a && s <= b);

// tracks: [{ P: [{x, z, s}], y }], y is changed; room(T, i) -> [how far down, how far up it may go there]; fixed(T, i): stays where
// it is; loose(T, i) -> [down, up] where the track is too steep, or null: room there for one long slope instead; must(T, i) ->
// [lowest, highest] it has to lie between, clear of another line (apart), or null; beside(T, U): do they lie level where they
// run side by side?
export function* evenOut(tracks, room, fixed = () => false, loose = null, must = () => null, beside = null) {
  const base = new Map(); let n = 0; for (const T of tracks) { base.set(T, n); n += T.P.length; }
  if (!n) return;
  const forks = loose ? switches(tracks) : new Map(), forked = (T, i, U) => within(forks.get(T)?.get(U), T.P[i].s);
  // one point for the ends that meet (and an end on the middle of another: a switch)
  const top = new Int32Array(n), find = (i) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; }; for (let i = 0; i < n; i++) top[i] = i;
  const C = 16, at = new Map();
  yield;
  for (const T of tracks) for (let i = 0; i < T.P.length; i++) { const k = Math.floor(T.P[i].x / C) + ',' + Math.floor(T.P[i].z / C), l = at.get(k); if (l) l.push([T, i]); else at.set(k, [[T, i]]); }
  for (const T of tracks) for (const e of [0, T.P.length - 1]) {
    yield; const { x, z } = T.P[e]; let b = null, bd = 4.5;
    for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const [U, j] of at.get((Math.floor(x / C) + p) + ',' + (Math.floor(z / C) + q)) || []) {
      if (U === T) continue; const end = !j || j === U.P.length - 1, d = Math.hypot(U.P[j].x - x, U.P[j].z - z), h = Math.abs(U.y[j] - T.y[e]);
      if (end && d < JOIN && h < 12) top[find(base.get(U) + j)] = find(base.get(T) + e);
      else if (!end && (h < 0.6 || forked(T, e, U)) && d < bd) { bd = d; b = [U, j]; }
    }
    if (b) top[find(base.get(b[0]) + b[1])] = find(base.get(T) + e);
  }
  // (a branch still on its line: one track, one height)
  for (const [T, m] of forks) for (const U of m.keys()) { yield; for (let i = 0; i < T.P.length; i++) if (forked(T, i, U)) {
    const { x, z } = T.P[i]; let b = -1, bd = 4.4; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const [V, j] of at.get((Math.floor(x / C) + p) + ',' + (Math.floor(z / C) + q)) || []) if (V === U) { const d = Math.hypot(U.P[j].x - x, U.P[j].z - z); if (d < bd) { bd = d; b = j; } }
    if (b < 0) continue; const q = U.P[b + 1] || U.P[b], o = U.P[b + 1] ? U.P[b] : U.P[b - 1], l = Math.hypot(q.x - o.x, q.z - o.z) || 1; if (Math.abs((x - U.P[b].x) * (q.z - o.z) - (z - U.P[b].z) * (q.x - o.x)) / l < ON) top[find(base.get(U) + b)] = find(base.get(T) + i);
  } }
  const Y = new Float64Array(n), W = new Float64Array(n), lo = new Float64Array(n).fill(-1e9), hi = new Float64Array(n).fill(1e9), E = [], pin = new Uint8Array(n);
  for (const T of tracks) { const b = base.get(T); T.y.forEach((y, i) => { const v = find(b + i); Y[v] += y; W[v]++; }); }
  for (let v = 0; v < n; v++) if (W[v]) Y[v] /= W[v];
  for (const T of tracks) {
    yield; const b = base.get(T);
    for (let i = 0; i < T.P.length; i++) { const v = find(b + i); if (fixed(T, i)) { if (!pin[v]) { pin[v] = 1; Y[v] = T.y[i]; } } }
    for (let i = 1; i < T.P.length; i++) { const a = find(b + i - 1), c = find(b + i); if (a !== c) E.push([a, c, Math.max(0.5, T.P[i].s - T.P[i - 1].s)]); }
  }
  yield;
  const way = Array.from({ length: n }, () => []); for (const [a, c, l] of E) { way[a].push([c, l]); way[c].push([a, l]); }
  // TWO TRACKS SIDE BY SIDE lie at one height, as through a station: apart by a metre or three, the one ran under the
  // platform of the other. Each point is tied to the next track's nearest
  const uneven = [];
  if (beside) for (const T of tracks) {
    yield; const b = base.get(T), n1 = T.P.length - 1;
    for (let i = 0; i <= n1; i++) {
      const p = T.P[i], a = find(b + i), u0 = T.P[Math.max(0, i - 1)], u1 = T.P[Math.min(n1, i + 1)], ux = u1.x - u0.x, uz = u1.z - u0.z, ul = Math.hypot(ux, uz) || 1, near = new Map();
      for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) for (const [U, j] of at.get((Math.floor(p.x / C) + c) + ',' + (Math.floor(p.z / C) + d)) || []) {
        if (U === T || Math.abs(U.y[j] - T.y[i]) > DEEP) continue; const q = U.P[j], l = Math.hypot(q.x - p.x, q.z - p.z); if (l > 9 || l >= (near.get(U)?.[0] ?? 1e9) || !(Math.abs(U.y[j] - T.y[i]) <= 3.6 && beside(T, U)) && !(l < 7 && forked(T, i, U))) continue; // (a branch: level till they are a tube apart)
        const v0 = U.P[Math.max(0, j - 1)], v1 = U.P[Math.min(U.P.length - 1, j + 1)], vx = v1.x - v0.x, vz = v1.z - v0.z; if (Math.abs(ux * vx + uz * vz) < 0.94 * ul * (Math.hypot(vx, vz) || 1)) continue;
        near.set(U, [l, j]);
      }
      for (const [U, [, j]] of near) { const c = find(base.get(U) + j); if (c === a) continue; way[a].push([c, 4]); way[c].push([a, 4]); const d = Math.abs(Y[a] - Y[c]); if (d > 0.5) uneven.push([a, d], [c, d]); }
    }
  }
  // where it is too steep: room as far round as a gentler slope needs
  const free = new Float64Array(n);
  if (loose) { const todo = [];
    for (const [v, d] of uneven) { const r = 30 + d * 28; if (free[v] < r) { free[v] = r; todo.push(v); } }
    for (const T of tracks) { const b = base.get(T); for (let i = 0; i < T.P.length; i++) { const m = must(T, i), v = find(b + i), d = m ? Math.max(0, m[0] - Y[v], Y[v] - m[1]) : 0; if (d > 0.05) { free[v] = Math.max(free[v], 30 + d * 28); todo.push(v); } } }
    for (const [a, c, l] of E) { const d = Math.abs(Y[a] - Y[c]); if (d / l > STEEP) for (const v of [a, c]) { const r = Math.min(260, 30 + d * 28); if (free[v] < r) { free[v] = r; todo.push(v); } } }
    while (todo.length) { const v = todo.pop(); for (const [u, l] of way[v]) if (free[v] - l > free[u] + 0.01) { free[u] = free[v] - l; todo.push(u); } } }
  for (const T of tracks) { yield; const b = base.get(T); for (let i = 0; i < T.P.length; i++) {
    const v = find(b + i); let r = room(T, i); const w = free[v] > 0 && loose(T, i); if (w) r = [Math.max(r[0], Math.min(w[0], MOST)), Math.min(w[1], Math.max(r[1], MOST))];
    lo[v] = Math.max(lo[v], T.y[i] - r[0]); hi[v] = Math.min(hi[v], T.y[i] + r[1]);
  } }
  // (clear of another line, as far as a train can climb from what stays where it is; and down to there and up again by degrees)
  const soft = new Float64Array(n); // (how much of that room its bends may take back)
  const lim = [new Float64Array(n).fill(1e9), new Float64Array(n).fill(1e9)]; let any = false; // (how high at the most; how low, the other way up)
  for (const T of tracks) { const b = base.get(T); for (let i = 0; i < T.P.length; i++) { const m = must(T, i), v = find(b + i); if (!m || pin[v]) continue; any = true; lim[0][v] = Math.min(lim[0][v], m[1]); lim[1][v] = Math.min(lim[1][v], -m[0]); } }
  const give = tracks.some((T) => T.layer <= DEEPEST) ? GIVE : STEEP;
  if (any) for (const [k, up] of [[0, 1], [1, -1]]) {
    yield; const spread = (A) => { const todo = []; for (let v = 0; v < n; v++) if (A[v] < 1e8) todo.push(v); for (let h = 0; h < todo.length; h++) { const v = todo[h]; for (const [u, l] of way[v]) if (A[v] + give * l < A[u] - 0.001) { A[u] = A[v] + give * l; todo.push(u); } } return A; };
    const from = new Float64Array(n).fill(1e9); for (let v = 0; v < n; v++) if (pin[v] && top[v] === v) from[v] = -up * Y[v]; spread(from);
    const L = lim[k]; for (let v = 0; v < n; v++) if (L[v] < 1e8 && from[v] < 1e8) L[v] = Math.max(L[v], -from[v]); spread(L);
    for (let v = 0; v < n; v++) { if (L[v] > 1e8) continue; if (up > 0) { if (L[v] < hi[v]) { soft[v] = SOFT; hi[v] = L[v]; lo[v] = Math.min(lo[v], L[v] - (free[v] > 0 ? 3 : 0)); } } else if (-L[v] > lo[v]) { soft[v] = SOFT; lo[v] = -L[v]; hi[v] = Math.max(hi[v], lo[v]); } }
  }
  const own = []; for (let v = 0; v < n; v++) if (top[v] === v && W[v]) { if (pin[v]) lo[v] = hi[v] = Y[v]; else if (hi[v] < lo[v]) { lo[v] = hi[v] = (hi[v] + lo[v]) / 2; soft[v] = 2 * SOFT; } own.push(v); }
  yield;
  const mid = (v) => { let s = 0, w = 0; for (const [u, l] of way[v]) { s += Y[u] / l; w += 1 / l; } return w ? s / w : Y[v]; };
  const often = Math.max(1, Math.round(6000 / n)); // (rounds a slice: a frame is short)
  // (over-relaxed: a span of a hundred points settles in some hundred rounds)
  for (let it = 0, more = 1; it < 240 && more > 0.002; it++) { if (it % often === 0) yield; more = 0; for (const v of own) { const y = Math.max(lo[v], Math.min(hi[v], Y[v] + 1.85 * (mid(v) - Y[v]))); more = Math.max(more, Math.abs(y - Y[v])); Y[v] = y; } own.reverse(); }
  // its bends drawn out
  const N = Y.slice(), step = 8;
  for (let it = 0; it < Math.round((EASED / step) ** 2 * 2); it++) { if (it % often === 0) yield; for (const v of own) if (!pin[v] && way[v].length) { let s = 0, w = 0; for (const [u, l] of way[v]) { s += Y[u] / l; w += 1 / l; } N[v] = Math.max(lo[v] - soft[v], Math.min(hi[v] + soft[v], (Y[v] + s / w) / 2)); } Y.set(N); }
  for (const T of tracks) { const b = base.get(T); for (let i = 0; i < T.P.length; i++) T.y[i] = Y[find(b + i)]; }
}

// TWO LINES ONE OVER THE OTHER. The map says which is the lower (layer), but each goes up and down for reasons of its own,
// and where they crossed they often lay at one height, the walls of the one across the track of the other. -> a Map track ->
// [[lowest, highest] or null, for each point] that keeps them gap m apart: the lower goes down, or if that is held(T, i),
// the upper up as far as top(T, i) lets it. wide: how near beside each other they may pass (m)
export function* apart(tracks, gap, wide, held = () => false, top = () => 1e9) {
  const out = new Map(), Y = new Map(tracks.map((T) => [T, T.y.slice()])), C = 32, at = new Map();
  for (const T of tracks) for (let i = 0; i + 1 < T.P.length; i++) { const a = T.P[i], b = T.P[i + 1], n = new Set([Math.floor(a.x / C) + ',' + Math.floor(a.z / C), Math.floor(b.x / C) + ',' + Math.floor(b.z / C)]); for (const k of n) { const l = at.get(k); if (l) l.push([T, i]); else at.set(k, [[T, i]]); } }
  // the point of O nearest (x, z), if within wide and not at an end of it (there it is run on from): [height, segment, share, sine]
  const beside = (T, i) => {
    const { x, z } = T.P[i], q = T.P[i + 1] || T.P[i], o = T.P[i + 1] ? T.P[i] : T.P[i - 1], best = new Map(), tx = q.x - o.x, tz = q.z - o.z, tl = Math.hypot(tx, tz) || 1;
    for (let p = -1; p <= 1; p++) for (let r = -1; r <= 1; r++) for (const [O, j] of at.get((Math.floor(x / C) + p) + ',' + (Math.floor(z / C) + r)) || []) {
      if (O === T) continue; const a = O.P[j], b = O.P[j + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, f = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = Math.hypot(a.x + dx * f - x, a.z + dz * f - z), was = best.get(O);
      if (d < (was ? was.d : 1e9)) best.set(O, { d, j, f, sin: Math.abs(tx * dz - tz * dx) / (tl * Math.sqrt(l2)) });
    }
    return [...best].filter(([O, b]) => b.d < wide + 4 * b.sin && !(b.j === 0 && b.f <= 0) && !(b.j === O.P.length - 2 && b.f >= 1));
  };
  // (a line that comes out of another at a switch is at its height there, and no tunnel over or under it)
  const joins = switches(tracks), joined = (T, i, O) => within(joins.get(T)?.get(O), T.P[i].s);
  const put = (T, i, k, v) => { let m = out.get(T); if (!m) out.set(T, (m = T.P.map(() => null))); const q = (m[i] ||= [-1e9, 1e9]); q[k] = k ? Math.min(q[1], v) : Math.max(q[0], v); };
  for (const T of [...tracks].sort((a, b) => b.layer - a.layer)) { yield; const y = Y.get(T); for (let i = 0; i < T.P.length; i++) for (const [O, b] of beside(T, i)) {
    const oy = Y.get(O), h = oy[b.j] + (oy[b.j + 1] - oy[b.j]) * b.f; if (joined(T, i, O) || Math.abs(h - y[i]) >= gap) continue;
    // (T the lower of the two; on one level, only where one already passes some way over the other)
    if (O.layer < T.layer || (O.layer === T.layer && (b.sin < 0.35 || h - y[i] < 2.5))) continue;
    if (!held(T, i)) { const v = h - gap; put(T, i, 1, v); y[i] = Math.min(y[i], v); for (const j of [b.j, b.j + 1]) put(O, j, 0, oy[j] - 0.2); /* (nor does the upper one sag on to it) */ }
    else for (const j of [b.j, b.j + 1]) if (!held(O, j)) { const v = Math.min(y[i] + gap, top(O, j)); if (v > oy[j]) { put(O, j, 0, v); oy[j] = v; } }
  } }
  return out;
}

// the ground without its bumps, for what lies under it: a smooth surface through means of squares step m wide; gnd(x, z), S: the tile's side (m)
export function* evenGround(gnd, S, step = 64) {
  const n = Math.ceil((S + 160) / step) + 4, o = -80 - step * 1.5, H = new Float64Array(n * n), c = step / 3;
  for (let j = 0; j < n; j++) { yield; for (let i = 0; i < n; i++) { let s = 0; for (const a of [-c, 0, c]) for (const b of [-c, 0, c]) s += gnd(Math.max(-60, Math.min(S + 60, o + i * step + a)), Math.max(-60, Math.min(S + 60, o + j * step + b))); H[j * n + i] = s / 9; } }
  const w = (f) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
  return (x, z) => {
    const u = Math.max(1, Math.min(n - 3.001, (x - o) / step)), v = Math.max(1, Math.min(n - 3.001, (z - o) / step)), i = Math.floor(u), j = Math.floor(v), a = w(u - i), b = w(v - j);
    let s = 0; for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) s += a[p] * b[q] * H[(j + q - 1) * n + i + p - 1]; return s;
  };
}
