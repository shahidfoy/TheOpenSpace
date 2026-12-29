// A TUNNEL ACROSS TWO MAP TILES. Each tile has its lines cut off a little past its edge and works out how deep they lie by
// what it knows of: a mouth, a piece at another level, a road tunnel in the way. The next tile does not know of that one,
// and the tubes of one line met metres apart in height, with the sky between. So a tile built beside one that stands takes
// that one's heights where both have the line, and goes over to its own by degrees along the track, through the pieces it
// runs on as. No three.js in here (test/tieTracks.test.js).
const NEAR = 1.5, GRADE = 25, LEAST = 80, MOUTH = 150; // m: pieces that meet; the way over, for each metre of height, and at least; how far a mouth is felt
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// the height of the track O ({ P: [{x, z}], y }) beside (x, z), going (ux, uz), or null: { y, g, d }, g the ground it was laid under, d how far off it is
export function heightOn(O, x, z, ux, uz, near = NEAR) {
  let b = null, bd = near;
  for (let i = 0; i + 1 < O.P.length; i++) {
    const p = O.P[i], q = O.P[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1e-6, f = ((x - p.x) * dx + (z - p.z) * dz) / (l * l);
    if (f < -0.01 || f > 1.01 || Math.abs(ux * dx + uz * dz) / l < 0.9) continue;
    const d = Math.hypot(p.x + dx * f - x, p.z + dz * f - z); if (d >= bd) continue;
    bd = d; b = { d, y: O.y[i] + (O.y[i + 1] - O.y[i]) * f, g: O.g ? O.g[i] + (O.g[i + 1] - O.g[i]) * f : null };
  }
  return b;
}

// the same along a whole track: Q: [[x, z, ux, uz] or null] its points as the next tile sees them, O: that tile's tracks -> [{ y, g } or null].
// The one that lies on it best, then for what that one has not got the next best, if it goes on at that height: at a
// crossover two lines run a stride apart, and point by point it jumped from one to the other
export function follow(Q, O) {
  const all = O.map((Y) => { const H = Q.map((q) => q && heightOn(Y, ...q, 1)), on = H.filter(Boolean); return { H, n: on.length, off: on.reduce((a, h) => a + h.d, 0) / (on.length || 1) }; }).filter((c) => c.n);
  all.sort((a, b) => b.n * (1 - b.off) - a.n * (1 - a.off));
  const W = Q.map(() => null);
  all.forEach(({ H }, k) => { const was = W.slice(), fits = (i) => { for (let d = 1; d <= 2; d++) for (const j of [i - d, i + d]) if (was[j] && H[j]) return Math.abs(H[j].y - was[j].y) < 0.3; return !was.some((w, j) => w && Math.abs(j - i) < 6 && Math.abs(w.y - H[i].y) > 1); };
    H.forEach((h, i) => { if (h && !W[i] && (!k || fits(i))) W[i] = h; }); });
  return W;
}

// tracks: [{ P: [{x, z, s}], y }], y is changed; want: a Map track -> [height or null, for each point], as the tiles round it
// have it; mouths: [[track, point]], where one runs on in the open and stays as high as it is
export function tie(tracks, want, mouths = []) {
  // (a mouth right where the next tile's track leaves off goes with it: left up at the ground, it stood as a wall across its own line)
  for (const [T, i] of mouths) { const W = want.get(T), h = W && W[i] == null ? W[i ? i - 1 : 1] : null; if (h != null) W[i] = h; }
  // the pieces that run on into one another: an end, and the nearest point of any other within reach of it
  const link = new Map(), add = (T, i, U, j) => { let m = link.get(T); if (!m) link.set(T, (m = new Map())); let l = m.get(i); if (!l) m.set(i, (l = [])); l.push([U, j]); };
  const box = new Map(tracks.map((T) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of T.P) { b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.z); b[2] = Math.max(b[2], p.x); b[3] = Math.max(b[3], p.z); } return [T, b]; }));
  for (const T of tracks) for (const e of [0, T.P.length - 1]) for (const U of tracks) {
    if (U === T) continue; const { x, z } = T.P[e], b = box.get(U); if (x < b[0] - 4 || z < b[1] - 4 || x > b[2] + 4 || z > b[3] + 4) continue;
    let at = -1, bd = 3; U.P.forEach((q, j) => { const end = !j || j === U.P.length - 1, d = Math.hypot(q.x - x, q.z - z); if (d < Math.min(bd, end ? NEAR : 3) && Math.abs(U.y[j] - T.y[e]) < 0.5) { bd = d; at = j; } });
    if (at >= 0) { add(T, e, U, at); add(U, at, T, e); }
  }
  // where the change is known: at the last point of each stretch the next tile has too, and at a mouth (none)
  const src = [];
  for (const [T, W] of want) W.forEach((h, i) => { if (h != null && (W[i - 1] == null || W[i + 1] == null)) { const d = h - T.y[i]; src.push({ T, i, d, L: Math.max(LEAST, Math.abs(d) * GRADE) }); } });
  if (!src.some((q) => Math.abs(q.d) > 0.02)) return 0;
  for (const [T, i] of mouths) if (want.get(T)?.[i] == null) src.push({ T, i, d: 0, L: MOUTH });
  const sum = new Map(); // track -> [[weight, weighted change] of each point]
  for (const q of src) {
    const far = new Map(), todo = [[q.T, q.i, 0]];
    while (todo.length) {
      const [T, i, s0] = todo.pop(); let D = far.get(T); if (!D) far.set(T, (D = new Float64Array(T.P.length).fill(Infinity)));
      for (const st of [1, -1]) for (let k = st > 0 ? i : i - 1; k >= 0 && k < T.P.length; k += st) {
        const s = s0 + Math.abs(T.P[k].s - T.P[i].s); if (s >= q.L || s >= D[k] || (s > 0 && want.get(T)?.[k] != null)) break; // (what the next tile has too is settled)
        D[k] = s; for (const [U, j] of link.get(T)?.get(k) || []) if (!(far.get(U)?.[j] <= s)) todo.push([U, j, s]);
      }
    }
    for (const [T, D] of far) { let A = sum.get(T); if (!A) sum.set(T, (A = T.P.map(() => [0, 0]))); D.forEach((s, k) => { if (s >= q.L) return; const e = ease(1 - s / q.L), w = e / Math.max(s, 0.01); A[k][0] += w; A[k][1] += w * q.d * e; }); }
  }
  for (const [T, A] of sum) A.forEach(([w, v], k) => { if (w > 0) T.y[k] += v / w; });
  for (const [T, W] of want) W.forEach((h, i) => { if (h != null) T.y[i] = h; });
  return src.length;
}
