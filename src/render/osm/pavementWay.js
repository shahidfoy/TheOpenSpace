// THE WAY ON FROM A STATION'S DOOR where the map's streets are no guide: a surveyed square draws its own, so none of the lines
// stationCross.js goes by are there, and whoever came up the stairs had nowhere to go: gone, on the top step. Here the pavement
// round the door is felt out, a metre at a time, and up to MOST walks are found over it, each to a spot well away. In the
// tile's own metres; free(x, z): may someone walk there?; high(x, z): the pavement's height. A generator (a door takes a while).
const REACH = 46, FAR = 32, MOST = 4, APART = 12, STEP = 0.45; // m: how far it looks; how long a walk is, at least; between two ends; a kerb nobody is sent over
const NEXT = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export function* pavementWays(D, free, high) {
  const x0 = D.x + D.out[0] * 1.9, z0 = D.z + D.out[1] * 1.9, key = (i, j) => (i + 512) * 1024 + j + 512, known = new Map(), at = (i, j) => { const k = key(i, j); let c = known.get(k); if (c === undefined) { const x = x0 + i, z = z0 + j; known.set(k, (c = free(x, z) ? { i, j, x, z, y: high(x, z), d: Infinity, up: null } : null)); } return c; };
  const s0 = at(0, 0); if (!s0) return []; s0.d = 0; const rings = [[s0]], seen = []; let n = 0;
  for (let r = 0; r < rings.length; r++) for (const c of rings[r] || []) { // (by whole metres walked: near enough to the shortest way)
    if (c.done) continue; c.done = true; seen.push(c); if (c.d > REACH) continue;
    for (const [a, b, l] of NEXT) {
      const q = at(c.i + a, c.j + b); if ((++n & 31) === 0) yield;
      if (!q || q.done || Math.abs(q.y - c.y) > STEP * l || c.d + l >= q.d - 1e-6 || (a && b && (!at(c.i + a, c.j) || !at(c.i, c.j + b)))) continue;
      q.d = c.d + l; q.up = c; (rings[Math.max(r, Math.floor(q.d))] ||= []).push(q);
    }
  }
  const clear = (a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z), m = Math.ceil(l / 0.5); for (let k = 1; k < m; k++) if (!free(a.x + ((b.x - a.x) * k) / m, a.z + ((b.z - a.z) * k) / m)) return false; return true; };
  let ends = seen.filter((c) => c.d >= FAR); if (!ends.length) { const f = seen[seen.length - 1]; ends = f.d >= 8 ? [f] : []; }
  const picked = []; for (const c of ends.sort((a, b) => b.d - a.d)) { if (picked.length >= MOST) break; if (!picked.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < APART)) picked.push(c); }
  const out = [];
  for (const e of picked) {
    const P = []; for (let q = e; q; q = q.up) P.push(q); P.reverse(); const W = [P[0]]; let i = 0;
    while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 12); for (; j > i + 1; j--) if (clear(P[i], P[j])) break; W.push(P[j]); i = j; yield; }
    out.push([[D.x + D.out[0] * 1.1, D.z + D.out[1] * 1.1, -1], ...W.map((q) => [q.x, q.z, -1])]);
  }
  return out;
}
