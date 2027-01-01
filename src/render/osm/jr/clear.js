import { jrLevel } from '../../../data/shibuyaRail.js';
import { JrPlan } from './plan.js';
import { boxOf, inside } from './shapes.js';

// THE SURVEYED BUILDINGS MAKE WAY for the station's rooms: the survey has them whole, as closed blocks over the tracks and
// beside them, and the gates' halls lie inside them. As a piece of the city comes in, whatever of its walls and floors runs
// through one of the rooms is cut out of it (the rooms' own walls stand there), and the cells over the rooms are marked open.
// room: { ring (convex, facing), y0, y1 }

// polygon P (corners [x, y, z, …]) split by a x + b y + c z >= d: [in, out]
function part(P, a, b, c, d) {
  const S = P.map((p) => a * p[0] + b * p[1] + c * p[2] - d), E = 1e-4;
  if (S.every((s) => s >= -E)) return [P, null]; if (S.every((s) => s <= E)) return [null, P];
  const I = [], O = [];
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], s = S[i], t = S[(i + 1) % P.length]; if (s >= -E) I.push(p); if (s <= E) O.push(p); if ((s > E && t < -E) || (s < -E && t > E)) { const f = s / (s - t), m = p.map((v, k) => v + (q[k] - v) * f); I.push(m); O.push(m); } }
  return [I.length > 2 ? I : null, O.length > 2 ? O : null];
}
// triangles (three corners after one another, any values following x, y, z) with the rooms cut out of them; null: none of it touched
export function cutTriangles(T, rooms) {
  const out = [], B = rooms.map((r) => boxOf(r.ring));
  for (let i = 0; i < T.length; i += 3) {
    let L = [[T[i], T[i + 1], T[i + 2]]];
    rooms.forEach((r, k) => {
      const [x0, x1, z0, z1] = B[k];
      L = L.flatMap((P) => {
        if (P.every((p) => p[0] < x0) || P.every((p) => p[0] > x1) || P.every((p) => p[2] < z0) || P.every((p) => p[2] > z1) || P.every((p) => p[1] <= r.y0) || P.every((p) => p[1] >= r.y1)) return [P];
        const keep = []; let left = P;
        const take = (a, b, c, d) => { if (!left) return; const [i_, o] = part(left, a, b, c, d); if (o) keep.push(o); left = i_; };
        take(0, 1, 0, r.y0); take(0, -1, 0, -r.y1);
        for (let e = 0; e < r.ring.length; e++) { const [ax, az] = r.ring[e], [bx, bz] = r.ring[(e + 1) % r.ring.length], ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez); take(-ez / l, 0, ex / l, (ex * az - ez * ax) / l); }
        return left ? keep : [P];
      });
    });
    for (const P of L) for (let k = 1; k + 1 < P.length; k++) out.push(P[0], P[k], P[k + 1]);
  }
  return out;
}
// one mesh of a piece of the city: its triangles through the rooms cut, the corners that takes added to its end
export function clearMesh(M, rooms) {
  const box = rooms.map((r) => boxOf(r.ring)), X0 = Math.min(...box.map((b) => b[0])), X1 = Math.max(...box.map((b) => b[1])), Z0 = Math.min(...box.map((b) => b[2])), Z1 = Math.max(...box.map((b) => b[3])), P = M.pos, n = P.length / 3;
  const keep = [], hit = [];
  for (let t = 0; t < M.idx.length; t += 3) {
    const a = M.idx[t], b = M.idx[t + 1], c = M.idx[t + 2], xs = [P[a * 3], P[b * 3], P[c * 3]], ys = [P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]], zs = [P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs);
    if (x1 < X0 || x0 > X1 || z1 < Z0 || z0 > Z1 || !rooms.some((r, k) => x1 > box[k][0] && x0 < box[k][1] && z1 > box[k][2] && z0 < box[k][3] && y1 > r.y0 && y0 < r.y1)) keep.push(a, b, c); else hit.push(a, b, c);
  }
  if (!hit.length) return 0;
  // (every value kept per corner, whatever its name: as many of them as there are corners)
  const lists = Object.keys(M).filter((k) => k !== 'idx' && k !== 'far' && ArrayBuffer.isView(M[k]) && M[k].length % n === 0 && M[k].length).map((k) => [k, M[k].length / n]).sort((p, q) => (q[0] === 'pos') - (p[0] === 'pos'));
  const corner = (i) => lists.flatMap(([k, w]) => Array.from(M[k].subarray(i * w, i * w + w))), got = cutTriangles(hit.map(corner), rooms);
  for (const [j, [k, w]] of lists.entries()) {
    const o = lists.slice(0, j).reduce((s, l) => s + l[1], 0), A = new M[k].constructor((n + got.length) * w); A.set(M[k]);
    got.forEach((c, i) => { for (let e = 0; e < w; e++) A[(n + i) * w + e] = c[o + e]; }); M[k] = A;
  }
  M.idx = Uint32Array.from([...keep, ...got.map((_, i) => n + i)]);
  return hit.length / 3;
}
// a loose thing of the street (a post, a bench) that stood where a room is now: none of it is drawn
export function dropIn(M, rooms) {
  const P = M.pos, B = rooms.map((r) => boxOf(r.ring)), hit = (v) => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return rooms.some((r, k) => x > B[k][0] && x < B[k][1] && z > B[k][2] && z < B[k][3] && y > r.y0 && y < r.y1 && inside(x, z, r.ring)); };
  for (const k of ['idx', 'far']) { const I = M[k]; if (!I) continue; const keep = []; for (let t = 0; t < I.length; t += 3) if (!hit(I[t]) && !hit(I[t + 1]) && !hit(I[t + 2])) keep.push(I[t], I[t + 1], I[t + 2]); if (keep.length < I.length) M[k] = Uint32Array.from(keep); }
}
// the metre cells over the rooms, open up to each room's ceiling: into open, Map(i * 65536 + j -> height) (plateau.js)
export function openCells(open, rooms) {
  for (const r of rooms) { const [x0, x1, z0, z1] = boxOf(r.ring); for (let i = Math.floor(x0 - 0.5); i <= x1 + 0.5; i++) for (let j = Math.floor(z0 - 0.5); j <= z1 + 0.5; j++) if ([[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => inside(i + a, j + b, r.ring))) { const k = i * 65536 + j; open.set(k, Math.max(r.y1, open.get(k) ?? -Infinity)); } }
}
// (x, y, z, r) -> whether something r wide standing there reaches into a room (roofKit.js: the roof it stood on is gone)
export function roomsAt(rooms) {
  const B = rooms.map((r) => boxOf(r.ring)), O = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  return (x, y, z, r) => rooms.some((q, k) => y > q.y0 - 0.5 && y < q.y1 - 0.02 && x > B[k][0] - r && x < B[k][1] + r && z > B[k][2] - r && z < B[k][3] + r && O.some(([a, b]) => inside(x + a * r, z + b * r, q.ring)));
}
// the sides of the way that was opened through the station's buildings for its tracks (tunnels.json walls), from the parapet
// of the deck up: under it the station has walls of its own
// THE STREET THAT RUNS THROUGH UNDER KEIO'S PLATFORMS was opened a storey too high for them: its walls end under their deck,
// and none of its ceiling is left inside the station (the deck is the ceiling there). bored: tunnels.json, changed
// doors: the ways into the station from it, whose lines run along its side: no wall across them
export function underHall(bored, rooms, doors = []) {
  const R = rooms.filter((r) => r.y0 > 19 && r.y0 < 21), at = (x, z) => R.find((r) => inside(x, z, r.ring)), low = (q, i, x, z) => { const r = at(x, z); if (r) q[i] = Math.min(q[i], r.y0); };
  for (const { a, b } of doors) bored.walls = bored.walls.flatMap((w) => { // (a stretch that runs across the door: what is left of it to either side)
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], on = (x, z) => [(x - a[0]) * d[0] + (z - a[1]) * d[1], Math.abs((x - a[0]) * d[1] - (z - a[1]) * d[0])], [p, u] = on(w[1], w[2]), [q, v] = on(w[3], w[4]); if (u > 0.8 || v > 0.8 || Math.max(p, q) < 0 || Math.min(p, q) > L) return [w];
    const cut = (f, g) => { const m = w.slice(), at = (i, t) => w[i] + (w[i + 1] - w[i]) * t; m[1] = w[1] + (w[3] - w[1]) * f; m[2] = w[2] + (w[4] - w[2]) * f; m[3] = w[1] + (w[3] - w[1]) * g; m[4] = w[2] + (w[4] - w[2]) * g; for (const i of [5, 7, 9]) { m[i] = at(i, f); m[i + 1] = at(i, g); } m[11] = w[11] + Math.hypot(w[3] - w[1], w[4] - w[2]) * f; return m; }, F = [0, L].map((s) => (s - p) / (q - p)).sort((x, y) => x - y);
    return [F[0] > 0.02 ? cut(0, F[0]) : null, F[1] < 0.98 ? cut(F[1], 1) : null].filter(Boolean);
  });
  bored.walls = bored.walls.map((w) => { if (bored.regions[w[0]].kind !== 'road') return w; const q = w.slice(), m = at((w[1] + w[3]) / 2, (w[2] + w[4]) / 2); if (m) { q[7] = Math.min(q[7], m.y0); q[8] = Math.min(q[8], m.y0); } return q; });
  bored.ceil = bored.ceil.flatMap((c) => { if (bored.regions[c[0]].kind !== 'road' || ![1, 4, 7].some((i) => R.some((r) => Math.hypot(r.ring[0][0] - c[i], r.ring[0][1] - c[i + 2]) < 40))) return [c]; const T = cutTriangles([c.slice(1, 4), c.slice(4, 7), c.slice(7, 10)], R), out = []; for (let i = 0; i < T.length; i += 3) out.push([c[0], ...T[i], ...T[i + 1], ...T[i + 2], ...c.slice(10)]); return out; });
  bored.mouths = bored.mouths.map((m) => { const q = m.slice(); low(q, 5, (m[1] + m[3]) / 2, (m[2] + m[4]) / 2); low(q, 6, (m[1] + m[3]) / 2, (m[2] + m[4]) / 2); return q; });
}
export function overDeck(walls, regions) {
  return walls.flatMap((w) => {
    const x = (w[1] + w[3]) / 2, z = (w[2] + w[4]) / 2; if (regions[w[0]].kind !== 'rail' || !JrPlan.onDeck(x, z)) return [w];
    const y = jrLevel(z) + 0.7, q = w.slice(); q[5] = Math.max(w[5], y); q[6] = Math.max(w[6], y);
    return Math.min(q[7] - q[5], q[8] - q[6]) > 0.1 ? [q] : [];
  });
}
