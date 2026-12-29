// A LINE'S BENDS, ROUNDED: the map draws a curve as a few straight pieces, and a train, its rails and a platform beside them
// turned on the spot at each corner, by up to 36 degrees. No metro bends tighter than some 50 m; so each corner is
// spread along the track either way, moved no more than MOST. P: points { x, z, s } some metres apart; its ends stay put
// (the next piece, or the next tile, goes on from there).
const TIGHT = 7, MOST = 2.4; // degrees from one point to the next; m
const turn = (a, b, c) => { const u = Math.atan2(b.z - a.z, b.x - a.x), v = Math.atan2(c.z - b.z, c.x - b.x); return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) * 57.3; };
export function easeBends(P, S = Infinity) {
  const n = P.length; if (n < 4) return P;
  // (how much each point may give: all of it round a sharp corner, none on a straight, nor by the tile's edge)
  const k = new Float32Array(n); let any = false;
  for (let i = 1; i < n - 1; i++) if (turn(P[i - 1], P[i], P[i + 1]) > TIGHT) { any = true; for (let j = Math.max(1, i - 7); j <= Math.min(n - 2, i + 7); j++) k[j] = Math.max(k[j], 1 - Math.abs(j - i) / 8); }
  if (!any) return P;
  for (let i = 0; i < n; i++) if (Math.min(P[i].x, P[i].z, S - P[i].x, S - P[i].z) < 6) k[i] = 0;
  const Q = P.map((p) => ({ ...p }));
  // (each bend by itself, until its middle has moved as far as it may: held back point by point, it kept a corner at either end)
  for (let i = 1; i < n - 1; i++) { if (!k[i]) continue; const a = i; while (i < n - 1 && k[i]) i++;
    for (let it = 0, far = 0; it < 60 && far < MOST; it++) {
      const R = []; for (let j = a; j < i; j++) { const u = Q[j - 1], v = Q[j + 1], q = Q[j], la = Math.hypot(q.x - u.x, q.z - u.z), lb = Math.hypot(v.x - q.x, v.z - q.z), f = la / (la + lb || 1); R.push([q.x + (u.x + (v.x - u.x) * f - q.x) * 0.5 * k[j], q.z + (u.z + (v.z - u.z) * f - q.z) * 0.5 * k[j]]); }
      const w = Math.max(...R.map(([x, z], m) => Math.hypot(x - P[a + m].x, z - P[a + m].z))); if (w > MOST) break; far = w;
      R.forEach(([x, z], m) => { Q[a + m].x = x; Q[a + m].z = z; });
    } }
  for (let i = 1; i < n; i++) Q[i].s = Q[i - 1].s + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].z - Q[i - 1].z);
  return Q;
}
