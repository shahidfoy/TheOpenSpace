import test from 'node:test';
import assert from 'node:assert/strict';
import { planTunnels, descent, DEEP, STEEP, ROOM } from '../src/render/osm/tunnelPlan.js';
import { settle } from '../src/render/osm/roadTunnels.js';

// a tile of 1600 m, a point of it to the metre; a road straight across it at y, with a tunnel from x = a to b
const S = 1600, k = 1, spec = [5, 0, 1], pt = (x, y) => ({ x, y }), prim = (o = {}) => ({ class: 'primary', ...o });
const across = (y, a, b, p = {}) => ({ feats: [[prim(p), spec, [[pt(-28, y), pt(a, y)]]], [prim(p), spec, [[pt(b, y), pt(S + 28, y)]]]], tunnels: [[prim({ brunnel: 'tunnel', ...p }), spec, [[pt(a, y), pt(b, y)]]]] });
const plan = (...parts) => planTunnels({ feats: parts.flatMap((p) => p.feats), tunnels: parts.flatMap((p) => p.tunnels), k, S, width: (p, s) => s[0] });
const steepest = (w) => { let m = 0; for (let i = 1; i < w.run.length; i++) m = Math.max(m, Math.abs(w.y[i] - w.y[i - 1]) / Math.max(1, w.run[i] - w.run[i - 1])); return m; };
const flat = () => 0;

test('the way down goes from the street to the depth of a tunnel without a step', () => {
  assert.equal(descent(0, 84), 0); assert.equal(descent(84, 84), DEEP);
  for (let t = 1; t <= 84; t++) { const d = descent(t, 84) - descent(t - 1, 84); assert.ok(d >= -1e-9 && d < STEEP, `${t}: ${d}`); }
});

test('a road tunnel with room at both ends is open right through, and none of it steep', () => {
  const A = across(800, 500, 1100), R = plan(A);
  assert.equal(R.portals.filter((m) => m.on).length, 2); assert.equal(R.ways.length, 1);
  const [w] = settle(R.ways, flat, () => null, S);
  assert.ok(steepest(w) < STEEP + 0.01); assert.ok(Math.min(...w.y) < -ROOM); assert.ok(Math.abs(w.y[0]) < 0.3 && Math.abs(w.y.at(-1)) < 0.3);
  // the street is taken back to where the cut begins
  assert.ok(Math.max(...A.feats[0][2][0].map((q) => q.x)) <= w.pts[0] + 1);
});

test('where a street crosses just before the mouth and the tunnel is short there is no way down: the road is closed there', () => {
  const A = across(800, 700, 760); A.feats.push([prim(), spec, [[pt(690, 500), pt(690, 1100)]]], [prim(), spec, [[pt(770, 500), pt(770, 1100)]]]);
  const R = plan(A); assert.equal(R.portals.filter((m) => m.on).length, 0); assert.equal(R.ways.length, 0); assert.ok(A.feats[0][2][0].shut);
});

test('a way down ends before the edge of the tile, and the next one has its half at the same height', () => {
  const ground = (x, z) => 10 + z * 0.01, L = plan(across(800, 1300, 1700)), [w] = settle(L.ways, ground, () => null, S), e = w.ends.findIndex((q) => q.edge);
  assert.ok(e >= 0 && w.total > w.ends[1 - e].R);
  const N = plan({ feats: [[prim(), spec, [[pt(600, 800), pt(S + 28, 800)]]]], tunnels: [[prim({ brunnel: 'tunnel' }), spec, [[pt(-28, 800), pt(600, 800)]]]] }), [v] = settle(N.ways, ground, () => null, S), f = v.ends.findIndex((q) => q.edge);
  assert.ok(Math.abs((e ? w.y.at(-1) : w.y[0]) - (f ? v.y.at(-1) : v.y[0])) < 0.01);
});

test('one tunnel under another either has room for it or runs at its height, never half a storey apart', () => {
  const one = across(800, 300, 1300, { layer: -1 }), up = across(0, 0, 0), turn = (l) => l.map((q) => pt(q.y, q.x));
  const o = across(800, 300, 1300, { layer: -2 }); up.feats = o.feats.map(([p, s, g]) => [p, s, g.map(turn)]); up.tunnels = o.tunnels.map(([p, s, g]) => [p, s, g.map(turn)]);
  const W = settle(plan(one, up).ways, flat, () => null, S); assert.equal(W.length, 2);
  const at = (w) => { let b = 0, d = Infinity; for (let i = 0; i < w.run.length; i++) { const h = Math.hypot(w.pts[i * 2] - 800, w.pts[i * 2 + 1] - 800); if (h < d) { d = h; b = i; } } return w.y[b]; };
  const [a, b] = [W.find((w) => w.layer === -1), W.find((w) => w.layer === -2)], gap = at(a) - at(b);
  assert.ok(gap > ROOM || Math.abs(gap) < 0.6, `gap ${gap}`);
});

test('a slip road that has only just left the street does not have the tunnel beside it up there with it', () => {
  // the tunnel right across, and a road beside it, 8 m off, that goes down into it from a mouth in its middle
  const line = (x0, x1, y) => { const pts = [], run = []; for (let x = x0; x <= x1; x += 5) { pts.push(x, y(x)); run.push(x - x0); } return { pts, run, total: x1 - x0, hi: run.map(() => 5), lo: run.map(() => 5), hw: 3.7, layer: -1 }; };
  const main = { ...line(100, 900, () => 800), ends: [{ R: 84 }, { R: 84 }], joins: [1] }, slip = { ...line(450, 700, (x) => 808 - Math.max(0, x - 600) * 0.08), ends: [{ R: 84 }, { id: 'a' }], joins: [0] };
  const [w] = settle([main, slip], flat, () => null, S);
  for (let i = 0; i < w.run.length; i++) if (w.run[i] > 90 && w.run[i] < 710) assert.ok(w.dep[i] > 3.5, `${w.run[i]} m along it is ${w.dep[i].toFixed(1)} m down`);
});

test('down a steep hill a tunnel keeps under the street', () => {
  const hill = (x) => 40 - 0.2 * Math.max(0, Math.min(60, x - 640)), depth = (R) => { const [w] = settle(R.ways, hill, () => null, S); assert.ok(steepest(w) < 0.26); return Math.min(...Array.from(w.run, (s, i) => (s > 90 && s < w.total - 90 ? w.dep[i] : 9))); };
  assert.ok(depth(plan(across(800, 500, 1100))) > ROOM - 0.4);
});
