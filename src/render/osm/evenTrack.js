// A TRACK LIES EVEN. Laid on the ground point by point it went up and down with every bump of the height map, and a ride
// with it. Real track runs level or on one long slope: here it is drawn tight, like a string, between the lowest and the
// highest it may lie at each point, through all the pieces that run on into one another, and its bends are eased. No three.js in here
// (test/evenTrack.test.js).
const JOIN = 1.5, STEEP = 0.05, EASED = 24, MOST = 14; // m: ends that meet; the steepest left alone; how far a bend is drawn out; how far a steep piece may leave its place

// tracks: [{ P: [{x, z, s}], y }], y is changed; room(T, i) -> [how far down, how far up it may go there]; fixed(T, i): stays where
// it is; loose(T, i) -> [down, up] where the track is too steep, or null: room there for one long slope instead
export function* evenOut(tracks, room, fixed = () => false, loose = null) {
  const base = new Map(); let n = 0; for (const T of tracks) { base.set(T, n); n += T.P.length; }
  if (!n) return;
  // one point for the ends that meet (and an end on the middle of another: a switch)
  const top = new Int32Array(n), find = (i) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; }; for (let i = 0; i < n; i++) top[i] = i;
  const C = 16, at = new Map();
  yield;
  for (const T of tracks) for (let i = 0; i < T.P.length; i++) { const k = Math.floor(T.P[i].x / C) + ',' + Math.floor(T.P[i].z / C), l = at.get(k); if (l) l.push([T, i]); else at.set(k, [[T, i]]); }
  for (const T of tracks) for (const e of [0, T.P.length - 1]) {
    yield; const { x, z } = T.P[e]; let b = null, bd = 4.5;
    for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const [U, j] of at.get((Math.floor(x / C) + p) + ',' + (Math.floor(z / C) + q)) || []) {
      if (U === T) continue; const end = !j || j === U.P.length - 1, d = Math.hypot(U.P[j].x - x, U.P[j].z - z), h = Math.abs(U.y[j] - T.y[e]);
      if (end && d < JOIN && h < 2.5) top[find(base.get(U) + j)] = find(base.get(T) + e);
      else if (!end && h < 0.6 && d < bd) { bd = d; b = [U, j]; }
    }
    if (b) top[find(base.get(b[0]) + b[1])] = find(base.get(T) + e);
  }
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
  // where it is too steep: room as far round as a gentler slope needs
  const free = new Float64Array(n);
  if (loose) { const todo = []; for (const [a, c, l] of E) { const d = Math.abs(Y[a] - Y[c]); if (d / l > STEEP) for (const v of [a, c]) { const r = Math.min(260, 30 + d * 28); if (free[v] < r) { free[v] = r; todo.push(v); } } }
    while (todo.length) { const v = todo.pop(); for (const [u, l] of way[v]) if (free[v] - l > free[u] + 0.01) { free[u] = free[v] - l; todo.push(u); } } }
  for (const T of tracks) { yield; const b = base.get(T); for (let i = 0; i < T.P.length; i++) {
    const v = find(b + i); let r = room(T, i); const w = free[v] > 0 && loose(T, i); if (w) r = [Math.max(r[0], Math.min(w[0], MOST)), Math.min(w[1], Math.max(r[1], MOST))];
    lo[v] = Math.max(lo[v], T.y[i] - r[0]); hi[v] = Math.min(hi[v], T.y[i] + r[1]);
  } }
  const own = []; for (let v = 0; v < n; v++) if (top[v] === v && W[v]) { if (pin[v]) lo[v] = hi[v] = Y[v]; else if (hi[v] < lo[v]) lo[v] = hi[v] = (hi[v] + lo[v]) / 2; own.push(v); }
  yield;
  const mid = (v) => { let s = 0, w = 0; for (const [u, l] of way[v]) { s += Y[u] / l; w += 1 / l; } return w ? s / w : Y[v]; };
  const often = Math.max(1, Math.round(6000 / n)); // (rounds a slice: a frame is short)
  // (over-relaxed: a span of a hundred points settles in some hundred rounds)
  for (let it = 0, more = 1; it < 240 && more > 0.002; it++) { if (it % often === 0) yield; more = 0; for (const v of own) { const y = Math.max(lo[v], Math.min(hi[v], Y[v] + 1.85 * (mid(v) - Y[v]))); more = Math.max(more, Math.abs(y - Y[v])); Y[v] = y; } own.reverse(); }
  // its bends drawn out
  const N = Y.slice(), step = 8;
  for (let it = 0; it < Math.round((EASED / step) ** 2 * 2); it++) { if (it % often === 0) yield; for (const v of own) if (!pin[v] && way[v].length) { let s = 0, w = 0; for (const [u, l] of way[v]) { s += Y[u] / l; w += 1 / l; } N[v] = Math.max(lo[v], Math.min(hi[v], (Y[v] + s / w) / 2)); } Y.set(N); }
  for (const T of tracks) { const b = base.get(T); for (let i = 0; i < T.P.length; i++) T.y[i] = Y[find(b + i)]; }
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
