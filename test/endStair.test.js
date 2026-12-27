import test from 'node:test';
import assert from 'node:assert/strict';
import { Obstacles, planStair } from '../src/render/osm/stationStairs.js';
import { cutDeck, openingOf } from '../src/render/osm/deckOpening.js';

// a narrow island between two tracks 5.6 m apart, 8 m over flat ground: its half beside the track at x = 200, from z = 160 to 240
const S = 400, Y = 8, line = (x, z0, z1) => Array.from({ length: (z1 - z0) / 5 + 1 }, (_, i) => ({ x, z: z0 + i * 5, s: i * 5 }));
const plan = (roads, more = {}) => {
  const P = line(200, 160, 240), N = P.map(() => [1, 0]), y = P.map(() => Y + 1.1), tracks = [200, 205.6].map((x) => { const T = line(x, 5, 395); return { P: T, y: T.map(() => Y) }; });
  const own = { P, N, y, lo: 1.55, hi: 2.8 }, twin = { P: line(205.6, 160, 240), N: P.map(() => [-1, 0]), y, lo: 1.55, hi: 2.8 };
  const g = planStair({ own, isle: true, P, N, y, side: 1, o0: 1.55, o1: 2.8, S, obs: new Obstacles(roads, tracks, [own, twin], () => 0), gnd: () => 0, wet: () => false, solid: () => false, ...more });
  let r; do r = g.next(); while (!r.done); return r.value;
};
const road = (z) => ({ pts: [100, z, 300, z], r: 4 });

test('a narrow island between two tracks has a stair on from its end, down to the street', () => {
  const D = plan([]); assert.ok(D?.end); const F = D.pieces[0], a = F.P[0], b = F.P.at(-1);
  assert.ok(Math.abs(a.z - 240) < 0.1 || Math.abs(a.z - 160) < 0.1, 'from the platform\'s end'); assert.ok(b.z > 240 || b.z < 160, 'and away from it');
  for (const p of F.P) assert.ok(Math.abs(p.x - 202.8) < 0.01, 'midway between the tracks');
  assert.ok(Math.abs(F.y[0] - 9.1) < 0.01 && F.y.at(-1) < 0.2);
});

test('it takes the end that has no road below, and neither where both have one', () => {
  assert.ok(plan([road(255)]).pieces[0].P.at(-1).z < 160);
  assert.equal(plan([road(255), road(145)]), null);
});

test('no such stair unless it is asked for', () => assert.equal(plan([], { isle: false }), null));

test('the deck is open over the stair, and nowhere else', () => {
  const F = plan([]).pieces[0], O = openingOf(F, 1.1), P = new Float32Array([201.4, 7.8, 90, 204.2, 7.8, 90, 204.2, 7.8, 310, 201.4, 7.8, 310, 0, 0, 0, 400, 0, 0, 400, 0, 400]);
  const C = cutDeck({ position: { array: P, itemSize: 3 }, aKind: { array: new Float32Array(7), itemSize: 1 } }, new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6]), [O]), Q = C.attrs.position;
  const over = (x, z, lo) => { for (let t = 0; t < C.index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => C.index[t + k] * 3); if (Q[a + 1] < lo) continue; const s = [[a, b], [b, c], [c, a]].map(([u, v]) => (Q[v] - Q[u]) * (z - Q[u + 2]) - (Q[v + 2] - Q[u + 2]) * (x - Q[u])); if (s.every((k) => k >= -1e-6) || s.every((k) => k <= 1e-6)) return true; } return false; };
  for (const p of F.P.slice(1, 8)) { assert.ok(!over(p.x, p.z, 5), 'open over the stair'); assert.ok(over(p.x - 1.2, p.z, 5) && over(p.x + 1.2, p.z, 5), 'closed beside it'); }
  assert.ok(over(202.8, 200, 5) && over(202.8, 100, 5) && over(202.8, 300, 5)); assert.equal(C.index.filter((v) => v < 7 && v > 3).length, 3, 'the street below as it was');
  let area = 0; for (let t = 0; t < C.index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => C.index[t + k] * 3); if (Q[a + 1] > 5) area += Math.abs((Q[b] - Q[a]) * (Q[c + 2] - Q[a + 2]) - (Q[c] - Q[a]) * (Q[b + 2] - Q[a + 2])) / 2; }
  const [p, q, r] = O.q, hole = Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(r[0] - q[0], r[1] - q[1]);
  assert.ok(Math.abs(area - (2.8 * 220 - hole)) < 0.05, 'nothing twice, nothing missing');
});

test('it starts where the whole island ends, not under its longer half', () => {
  const free = plan([]), z0 = free.pieces[0].P[0].z, end = Math.sign(free.pieces[0].P[1].z - z0);
  const other = plan([], { on: (x, z) => (z - z0) * end > 0 && (z - z0) * end < 9 });
  assert.ok(other && Math.abs(other.pieces[0].P[0].z - z0) > 20, 'from the other end');
  assert.equal(plan([], { on: () => true }), null);
});
