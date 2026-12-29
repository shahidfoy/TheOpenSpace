import assert from 'node:assert/strict';
import { rampsOf, cutLine, withRamps } from '../src/render/osm/tunnelRamps.js';
import { railGrade } from '../src/render/osm/railGrade.js';
const LV = { over: 6.4, up: 2.5, storey: 5.4 }, B = (P, o = {}) => ({ P, rail: true, bridge: true, layer: 1, ...o }), T = (P) => ({ P, rail: true, tunnel: true, layer: -1 }), street = (x) => ({ P: [[x, -50], [x, 50]], street: true, layer: 0 });
{ // a viaduct that ends on a tunnel: its last stretch is open track, up to the first street under it
  const v = B([[0, 0], [600, 0]]), t = T([[600, 0], [1200, 0]]), R = rampsOf([v, t, street(530)]);
  assert.ok(Math.abs(R.get(v)[1] - 56) < 1 && R.get(v)[0] === 0, `${R.get(v)}`); assert.ok(R.get(t)[0] > 90 && R.get(t)[1] === 0, `${R.get(t)}`); // (and the tunnel begins further in, for the way down)
  const far = rampsOf([v, t, street(300)]); assert.ok(far.get(v)[1] > 120 && !far.has(t)); // (room enough before the mouth)
  const near = rampsOf([v, t, street(530), street(640)]); assert.ok(near.get(t)[0] <= 26.1); // (not under a street over the tunnel)
}
{ // plain track that goes into a tunnel is left as it is
  assert.equal(rampsOf([{ P: [[0, 0], [600, 0]], rail: true, layer: 0 }, T([[600, 0], [900, 0]])]).size, 0);
}
{ // nor is a surveyed place
  const L = [B([[0, 0], [600, 0]]), T([[600, 0], [1200, 0]])]; assert.ok(rampsOf(L).size); assert.equal(rampsOf(L, (x) => x > 500 && x < 700).size, 0);
}
{ // cut to the metre, nothing lost
  const [a, b, c] = cutLine([{ x: 0, y: 0 }, { x: 100, y: 0 }], 1, 0, 30); assert.equal(a, null); assert.equal(b.at(-1).x, 70); assert.equal(c[0].x, 70); assert.equal(c.at(-1).x, 100);
}
{ // the layer reads as before, with the ramp a line of its own, and the track comes all the way down
  const F = [[{ class: 'transit', subclass: 'subway', brunnel: 'bridge', layer: 1 }, [[0, 0], [600, 0]]], [{ class: 'transit', subclass: 'subway', brunnel: 'tunnel', layer: -1 }, [[600, 0], [1200, 0]]], [{ class: 'secondary' }, [[400, -50], [400, 50]]]];
  const raw = { length: 3, extent: 4096, feature: (i) => ({ type: 2, extent: 4096, properties: F[i][0], loadGeometry: () => [F[i][1].map(([x, y]) => ({ x, y }))] }) }, L = withRamps(raw, 1);
  assert.ok(L.length > 3); const lines = []; let m = 0;
  for (let i = 0; i < L.length; i++) { const e = L.feature(i), p = e.properties; for (const g of e.loadGeometry()) { const rail = p.class === 'transit'; if (rail) for (let j = 1; j < g.length; j++) m += Math.hypot(g[j].x - g[j - 1].x, g[j].y - g[j - 1].y); lines.push({ x: g.map((q) => q.x), z: g.map((q) => q.y), rail, tunnel: p.brunnel === 'tunnel', bridge: p.brunnel === 'bridge', layer: p.layer || 0, hw: 5, car: true }); } }
  assert.ok(Math.abs(m - 1200) < 0.01); railGrade(lines, LV);
  const R = lines.filter((o) => o.rail && !o.tunnel), end = R.find((o) => o.x.at(-1) > 550), up = R.find((o) => o.bridge);
  assert.ok(end.g.y.at(-1) < -6.5, `${end.g.y.at(-1)}`); assert.ok(up.g.y[Math.floor((400 / up.g.s.at(-1)) * (up.g.y.length - 1))] > 6.3);
  for (const o of R) for (let i = 1; i < o.g.y.length; i++) assert.ok(Math.abs(o.g.y[i] - o.g.y[i - 1]) <= 0.115 * (o.g.s[i] - o.g.s[i - 1]) + 0.01);
}
console.log('tunnelRamps: ok');
