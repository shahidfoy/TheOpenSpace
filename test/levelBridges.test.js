// A railway's bridge with level crossings on it: plain track there, a low bridge between them
import assert from 'node:assert/strict';
import { cutLevel, lowRise, onTheLevel, spotsOf } from '../src/render/osm/levelBridges.js';
import { railGrade } from '../src/render/osm/railGrade.js';
const line = [{ x: 0, y: 0 }, { x: 300, y: 0 }], spots = [[12, 1], [280, -2]];
{ // cut to the metre, nothing lost; one that is not on it does nothing
  const c = cutLevel(line, 1, spots), l = (L) => L.at(-1).x - L[0].x; assert.equal(c.plain.length, 2); assert.equal(c.low.length, 2);
  assert.equal(c.plain.reduce((s, L) => s + l(L), 0) + c.low.reduce((s, [L]) => s + l(L), 0), 300); assert.deepEqual(c.low.map(([, a, b]) => [a, b]), [[true, true], [true, false]]);
  assert.equal(cutLevel(line, 1, [[150, 9]]), null);
}
{ // the tile with it, and its heights: on the ground at both crossings, low over the street between, no steeper than 7 %
  const F = [[{ class: 'rail', brunnel: 'bridge', layer: 1 }, line], [{ class: 'minor' }, [{ x: 150, y: -40 }, { x: 150, y: 40 }]], [{ class: 'minor' }, [{ x: 12, y: -40 }, { x: 12, y: 40 }]], [{ class: 'minor' }, [{ x: 280, y: -40 }, { x: 280, y: 40 }]]];
  const raw = { length: 4, extent: 4096, feature: (i) => ({ type: 2, extent: 4096, properties: F[i][0], loadGeometry: () => [F[i][1]] }) }, L = onTheLevel(raw, 1, spots), O = [];
  assert.equal(onTheLevel(raw, 1, [[900, 900]]), raw);
  for (let i = 0; i < L.length; i++) { const e = L.feature(i), p = e.properties; for (const g of e.loadGeometry()) O.push({ x: g.map((q) => q.x), z: g.map((q) => q.y), rail: p.class === 'rail', bridge: p.brunnel === 'bridge', low: p.low, layer: p.layer || 0, hw: 3, car: true }); }
  railGrade(O, { over: 6.4, up: 2.5, storey: 5.4 });
  const at = (x) => { for (const o of O) if (o.rail && x >= o.x[0] && x <= o.x.at(-1)) { const s = x - o.x[0]; let i = 1; while (i < o.g.s.length - 1 && o.g.s[i] < s) i++; return o.g.y[i - 1] + ((o.g.y[i] - o.g.y[i - 1]) * (s - o.g.s[i - 1])) / (o.g.s[i] - o.g.s[i - 1] || 1); } };
  assert.ok(Math.abs(at(12)) < 0.3 && Math.abs(at(280)) < 0.3, `${at(12)} ${at(280)}`); assert.ok(at(150) > 3.4 && at(150) < 4, `${at(150)}`);
  assert.ok(O.every((o) => !o.g?.open)); for (let x = 2; x <= 298; x += 2) assert.ok(Math.abs(at(x) - at(x - 2)) < 0.141, `${x}: ${[-2, 0, 2].map((o) => at(x + o))}`);
  // (a real bridge 60 m on from the crossing: as high as the track can climb, and the crossing stays a crossing)
  const M = [{ x: [0, 40], z: [0, 0], rail: true, known: 1 }, { x: [40, 100], z: [0, 0], rail: true }, { x: [100, 130], z: [0, 0], rail: true, bridge: true, layer: 1 }, { x: [20, 20], z: [-30, 30], hw: 3, car: true }, { x: [115, 115], z: [-30, 30], hw: 4, car: true }];
  railGrade(M, { over: 6.4, up: 2.5, storey: 5.4 }); assert.ok(M[0].g.y.slice(1, -1).every((y) => Math.abs(y) < 0.05) && !M[0].open && !M[1].open, `${M[0].g.y}`); assert.ok(M[2].g.y[1] > 3 && M[2].g.y[1] < 4.5, `${M[2].g.y}`);
  // (another street over the track between the two: a level crossing as well, not an opening in a bank)
  const Q = [{ x: [0, 40], z: [0, 0], rail: true, known: 1 }, { x: [40, 100], z: [0, 0], rail: true }, { x: [100, 130], z: [0, 0], rail: true, bridge: true, layer: 1 }, { x: [20, 20], z: [-30, 30], hw: 3, car: true }, { x: [60, 60], z: [-30, 30], hw: 3, car: true }, { x: [115, 115], z: [-30, 30], hw: 4, car: true }];
  railGrade(Q, { over: 6.4, up: 2.5, storey: 5.4 }); assert.ok(!Q[1].open && Math.min(...Q[1].g.y.map(Math.abs).slice(1, 4)) < 0.05, `${Q[1].g.y}`); assert.ok(Q[2].g.y[1] > 2 && Q[2].g.y[1] < 3.5, `${Q[2].g.y}`);
}
{ // over a dip in the ground it goes straight, and comes down to its crossings
  const at = Array.from({ length: 31 }, (_, i) => i * 10), g = at.map((s) => 30 - 5 * Math.sin((s / 300) * Math.PI)), H = lowRise(g, at, at.map(() => 0), 3).map((v, i) => v + g[i]);
  assert.ok(H.every((v) => Math.abs(v - 30) < 0.01));
  const K = lowRise(at.map(() => 0), at, at.map((s) => (s === 150 ? 3.6 : 0)), 3); assert.ok(K[0] === 0 && K[30] === 0 && K[15] === 3.6 && K.every((v, i) => !i || Math.abs(v - K[i - 1]) <= 0.51));
}
{ const S = spotsOf(14549, 6451, 16384, 1984.52, [3568469, 13970012, 100, 100]); assert.equal(S.length, 1); assert.ok(Math.hypot(S[0][0] - 1801, S[0][1] - 921) < 8, `${S}`); }
console.log('levelBridges: ok');
