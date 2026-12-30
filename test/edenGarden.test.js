// EDEN'S GARDEN ON FOOT: from the atrium's door you can walk to every part of it and back again, over the same boxes the
// game stands you on; nothing blocks a doorway, and the four rivers all reach the wall
import assert from 'node:assert/strict';
import { School } from '../src/sim/koi.js';
import { levelAt, roomAt, waterway } from '../src/render/eden/waterway.js';
import { BEDS, C, RAILS, RIVERS, RW, WALKS, Y, at, columns, ground, lagoon, polar, riverAt, wet } from '../src/render/eden/grounds.js';

const B = columns(), S = 0.25, N = Math.ceil((RW * 2 + 4) / S), X0 = C[0] - (N * S) / 2, Z0 = C[1] - (N * S) / 2, R = 0.3, H = 1.7, UP = 0.44;
assert.ok(B.length < 3600, `${B.length} boxes`);
for (const b of B) assert.ok(b.every(Number.isFinite) && b[3] > b[0] && b[4] > b[1] && b[5] > b[2], b.join());
// which boxes stand over each quarter metre (with the walker's girth)
const over = Array.from({ length: N * N }, () => []);
for (const b of B) {
  for (let j = Math.max(0, Math.floor((b[2] - R - Z0) / S)); j <= Math.min(N - 1, (b[5] + R - Z0) / S); j++) for (let i = Math.max(0, Math.floor((b[0] - R - X0) / S)); i <= Math.min(N - 1, (b[3] + R - X0) / S); i++) {
    const x = X0 + (i + 0.5) * S, z = Z0 + (j + 0.5) * S, dx = Math.max(b[0] - x, 0, x - b[3]), dz = Math.max(b[2] - z, 0, z - b[5]);
    if (dx * dx + dz * dz < R * R) over[j * N + i].push(b);
  }
}
// standing at height y there, where a step takes you: up onto what is low enough, or down (a drop counts only `down` far)
const step = (k, y, down) => { let f = -99; for (const b of over[k]) if (b[4] <= y + UP && b[4] > f) f = b[4]; if (f < y - down) return null; for (const b of over[k]) if (b[1] < f + H && b[4] > f + 0.001) return null; return f; };
function walk(r, a, y, down) {
  const [x, z] = at(r, a), i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S), seen = new Map(), Q = [];
  const visit = (k, f) => { const L = seen.get(k) || []; if (L.some((q) => Math.abs(q - f) < 0.05)) return; L.push(f); seen.set(k, L); Q.push([k, f]); };
  const f0 = step(j * N + i, y, 0.6); assert.ok(f0 != null, 'nowhere to stand at the start'); visit(j * N + i, f0);
  while (Q.length) { const [k, f] = Q.pop(), i = k % N, j = (k - i) / N; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + u >= 0 && i + u < N && j + v >= 0 && j + v < N) { const n = (j + v) * N + i + u, g = step(n, f, down); if (g != null) visit(n, g); } }
  return seen;
}
const seen = walk(30.5, 14.5, 0, 0.45), there = (S_, r, a, y) => { const [x, z] = at(r, a); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const L = S_.get(Math.floor((z - Z0) / S + j) * N + Math.floor((x - X0) / S + i)); if (L?.some((q) => Math.abs(q - y) < 0.35)) return true; } return false; };
const lost = WALKS.filter(([, r, a, y]) => !there(seen, r, a, y)).map((w) => w[0]);
assert.deepEqual(lost, [], 'cannot be walked to');
// (and nowhere that a jump or a fall leads to is a trap: from every part of the floor there is a way back to the door)
const back = [['lagoon', 11.5, 300, Y.bed], ['lagoon east', 13, 10, Y.bed], ...RIVERS.map((q) => [q.name, 23, riverAt(q, 23), Y.lowBed])];
for (const [n, r, a, y] of back) assert.ok(there(walk(r, a, y, 0.45), 30.5, 14.5, 0), `no way out of ${n}`);

// the rivers run from the lagoon to the wall without a break, apart from one another, and the lagoon rounds the rock
for (const q of RIVERS) for (let r = 13; r < 24.4; r += 0.25) { const [x, z] = at(r, riverAt(q, r)); assert.ok(wet(x, z).d > 0.8, `${q.name} dry at ${r}`); assert.ok(ground(x, z) <= Y.bed + 0.01 || ground(x, z) > -1, `${q.name} blocked at ${r}`); }
for (let a = 0; a < 360; a += 3) assert.ok(lagoon(a) > 10.6 && lagoon(a) < 17, `lagoon ${a}`);
assert.equal(new Set(BEDS.map((b) => b.a)).size, 10);
for (const { pts } of RAILS) for (const p of pts) assert.ok(polar(p[0], p[2])[0] < RW);
console.log(`edenGarden: ok (${B.length} boxes)`);

{ // koi in all the water: they never leave it, they go up every river and come back, and leap where it steps
  let s = 11; const w = waterway(36, () => ((s = (s * 16807) % 2147483647) / 2147483647)), S = new School(w.n, w), been = new Set(); let out = 0, leaps = 0, low = 0, high = 0; for (const f of S.fish) assert.ok(roomAt(f.x, f.z) > 0.2, 'begins on land');
  for (let i = 0; i < 60 * 240; i++) { S.step(1 / 60); leaps += S.splash.length; if (i % 6) continue; for (const f of S.fish) { if (roomAt(f.x, f.z) <= 0) out++; const q = wet(f.x, f.z); if (q.river >= 0 && q.r > 21) been.add(q.river); if (levelAt(f.x, f.z) < -4.4) low++; else high++; } }
  assert.equal(been.size, 4, `rivers visited: ${[...been]}`); assert.ok(!out && leaps > 10 && low > 0 && high > low, JSON.stringify({ out, leaps, low, high }));
}
