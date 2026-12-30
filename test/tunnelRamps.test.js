import assert from 'node:assert/strict';
import { rampsOf, cutLine, withRamps, indoors, onward } from '../src/render/osm/tunnelRamps.js';
import { ginzaRail, inGinzaCut, cutLine as cutAt } from '../src/data/shibuyaRail.js';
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
{ // a raised line through a building stays up; one on the ground stays on it; what comes from below is left alone
  const I = (P) => ({ P, rail: true, tunnel: true, layer: 1 }), v = B([[0, 0], [100, 0]]), a = I([[100, 0], [200, 0]]), b = I([[200, 0], [300, 0]]), siding = I([[150, 0.4], [170, 9]]);
  const R = indoors([v, a, b, siding, T([[300, 0], [400, 0]])], 1000); assert.deepEqual([a, b, siding].map((o) => R.get(o)), ['bridge', 'bridge', 'bridge']); assert.equal(R.size, 3);
  assert.equal(indoors([{ P: [[0, 0], [100, 0]], rail: true, layer: 0 }, a], 1000).get(a), 'plain');
  assert.equal(indoors([T([[0, 0], [100, 0]]), a], 1000).size, 0); // (nothing raised near it)
  assert.equal(indoors([I([[-5, 9], [40, 9]])], 1000).size, 1); // (over the tile's edge)
}
{ // the Ginza line: no step from its depot to its tunnel, and no steeper than a metro climbs
  let last = null; for (let x = -345; x <= 376; x += 5) { const y = ginzaRail(x); if (last != null) assert.ok(Math.abs(y - last) / 5 < 0.052, `${x}`); last = y; }
  assert.ok(inGinzaCut(345, cutAt(345)) && !inGinzaCut(300, cutAt(300)) && !inGinzaCut(345, cutAt(345) + 6));
}
{ // a shed with no level of its own: track on the ground; with a street over it, or if it runs on into a real tunnel, not
  const O = (P) => ({ P, rail: true, layer: 0 }), H = { P: [[0, 0], [60, 0]], rail: true, tunnel: true, layer: 0 }, a = O([[-50, 0], [0, 0]]);
  assert.equal(indoors([a, H], 1000).get(H), 'plain');
  assert.equal(indoors([a, H, { P: [[30, -20], [30, 20]], street: true, layer: 0 }], 1000).size, 0);
  assert.equal(indoors([a, H, T([[60, 0], [90, 0]])], 1000).size, 0);
  assert.equal(indoors([a, { ...H, P: [[0, 0], [400, 0]] }], 1000).size, 0);
}
{ // a mouth past the tile's edge: through two pieces, as far as the open track
  const L = [T([[-20, 0], [50, 0]]), T([[120, 0], [50, 0]]), { P: [[120, 0], [300, 0]], rail: true, layer: 0 }];
  assert.ok(Math.abs(onward(L, [10, 0.4], [1, 0], L[0].layer) - 110) < 0.1); assert.equal(onward(L.slice(0, 2), [10, 0], [1, 0], L[0].layer), 0); assert.equal(onward(L, [10, 0], [-1, 0], L[0].layer), 0);
}
{ // a few metres in the open between two tunnels stay as they are
  assert.equal(rampsOf([T([[0, 0], [100, 0]]), { P: [[100, 0], [116, 0]], rail: true, layer: 0 }, T([[116, 0], [300, 0]]), { P: [[108, -20], [108, 20]], street: true, layer: 0 }]).size, 0);
}
{ // a viaduct over a tunnel's mouth is no reason to stay up on the street
  const L = (x, z, o) => ({ x, z, hw: 1.6, layer: 0, ...o }), O = L([0, 300], [0, 0], { rail: true });
  railGrade([O, L([300, 500], [0, 0], { rail: true, tunnel: true }), L([280, 280], [-150, 150], { rail: true, bridge: true, layer: 2 })], LV); assert.ok(O.g.y.at(-1) < -6.7, `${O.g.y.at(-1)}`);
}
{ // a viaduct and a tunnel cut off at one spot by the tile's edge are two lines, not one with a ramp
  const F = [[{ class: 'rail', brunnel: 'bridge', layer: 1 }, [[3000, 100], [4160, 100]]], [{ class: 'transit', subclass: 'subway', brunnel: 'tunnel', layer: -3 }, [[3000, 900], [4160, 100]]]], of = (d) => ({ length: 2, extent: 4096, feature: (i) => ({ type: 2, extent: 4096, properties: F[i][0], loadGeometry: () => [F[i][1].map(([x, y]) => ({ x: x - d, y }))] }) });
  const a = of(0), b = of(900); assert.equal(withRamps(a, 1), a); assert.ok(withRamps(b, 1).length > 2);
}
{ // two metres of tunnel in the middle of a siding are none; at the end of a real one they are part of it
  const O = (P) => ({ P, rail: true, layer: 0 }), c = T([[100, 0], [102, 0]]); assert.equal(indoors([O([[0, 0], [100, 0]]), c, O([[102, 0], [200, 0]])], 1000).get(c), 'plain'); assert.equal(indoors([O([[0, 0], [100, 0]]), c, T([[102, 0], [400, 0]])], 1000).size, 0);
}
{ // a tram depot is a hall, however long its tracks; the same tracks under a street are a tunnel
  const T2 = (yard) => ({ ...T([[0, 0], [250, 0]]), layer: 0, tram: true, yard }), O = { P: [[250, 0], [400, 0]], rail: true, layer: 0 }, a = T2(true), b = T2(false);
  assert.equal(indoors([a, O], 1000).get(a), 'plain'); assert.equal(indoors([b, O], 1000).size, 0);
}
console.log('tunnelRamps: ok');
