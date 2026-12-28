import test from 'node:test';
import assert from 'node:assert/strict';
import { RoadsBelow } from '../src/render/osm/under/roads.js';
import { Field } from '../src/render/osm/under/field.js';
import { planUnder, clearOf, DEPTH, RUN } from '../src/render/osm/under/plan.js';

// a road tunnel along z = 800, 5.3 m under flat ground, 5 m to either side; a subway line beside or across it
const S = 1600, way = (dep) => { const n = 321, w = { pts: new Float32Array(n * 2), run: new Float32Array(n), dep: new Float32Array(n).fill(dep), hi: new Float32Array(n).fill(5), lo: new Float32Array(n).fill(5) }; for (let i = 0; i < n; i++) { w.pts[i * 2] = i * 5; w.pts[i * 2 + 1] = 800; w.run[i] = i * 5; } return w; };
const tunnel = (dep) => ({ ways: [way(dep)] }), list = (T, x, z, m) => (T.ways && Math.abs(z - 800) < 5 + m ? [{ y: -T.ways[0].dep[0], open: false, off: Math.max(0, Math.abs(z - 800) - 5) }] : []);
const line = (f) => ({ depth: 12.4, P: Array.from({ length: 401 }, (_, i) => { const [x, z] = f(i * 4); return { x, z }; }) });

test('a station by a road tunnel lies under it, level all along its platforms, and the line comes up again without a steep stretch', () => {
  const R = new RoadsBelow(tunnel(5.3), S, [line((s) => [s, 806])], [{ x: 800, z: 806 }], list);
  assert.ok(-DEPTH - R.drop(800, 806) + 3.2 < -5.3 - 0.4, 'the concourse\'s ceiling is under the road');
  for (let x = 700; x <= 900; x += 10) assert.ok(Math.abs(R.drop(x, 806) - R.drop(800, 806)) < 1e-6);
  for (let x = 4; x < S; x += 4) assert.ok(Math.abs(R.drop(x, 806) - R.drop(x - 4, 806)) / 4 < 0.08, `${x}`);
  assert.equal(R.drop(0, 806), 0); assert.equal(R.drop(S, 806), 0); // (as the tile next door has it)
});

test('a line under a shallow tunnel stays where it is, and one that crosses a deep one goes under it', () => {
  const across = [line((s) => [800, s])]; assert.equal(new RoadsBelow(tunnel(5.3), S, across, [], list).drop(800, 800), 0);
  const d = new RoadsBelow(tunnel(10.9), S, across, [], list).drop(800, 800); assert.ok(-12.4 - d + 5.4 < -10.9 - 0.4);
  assert.equal(new RoadsBelow(tunnel(22), S, across, [], list).drop(800, 800), 0, 'it is over that one');
});

test('a stair to a hall that lies lower is longer, no steeper', () => {
  const R = new RoadsBelow(tunnel(5.3), S, [line((s) => [s, 806])], [{ x: 800, z: 806 }], list);
  assert.ok(Math.abs(R.run(800, 806) / RUN - (DEPTH + R.drop(800, 806)) / DEPTH) < 1e-6);
  assert.ok(R.well({ m: [800, 790], u: [0, 1], run: 18 }, () => -9, () => 0), 'one down across the lanes is not built');
  assert.ok(!R.well({ m: [800, 830], u: [0, 1], run: 18 }, () => -9, () => 0));
});

test('a mapped passage goes up to the tunnel from either side, and none is planned through it', () => {
  const dug = (x) => Math.abs(x - 300) < 9, parts = clearOf([[200, 300], [400, 300]], dug); assert.equal(parts.length, 2);
  for (const P of parts) for (const [x] of P) assert.ok(!dug(x));
  assert.deepEqual(clearOf([[1, 1], [9, 9]], () => false), [[[1, 1], [9, 9]]]);
  const g = planUnder({ S: 600, road: () => false, solid: () => false, barred: dug, dug, walks: [{ pts: [150, 300, 450, 300], level: -1, layer: -1 }], gates: [], halls: [] });
  let r; do r = g.next(); while (!r.done);
  assert.ok(r.value.strips.length > 0); for (const s of r.value.strips) for (let k = 1; k < s.P.length; k++) for (let i = 0; i <= 20; i++) assert.ok(!dug(s.P[k - 1][0] + ((s.P[k][0] - s.P[k - 1][0]) * i) / 20));
});

test('whatever is planned, the floor ends at a wall before a road tunnel at its own height, and runs on over a deep one', () => {
  for (const [dep, clear] of [[5.3, true], [16, false]]) {
    const F = new Field(1600, () => 0), R = new RoadsBelow(tunnel(dep), S, [], [], list); F.put([[800, 700], [800, 900]], 3);
    F.keepOut((x, z) => R.inside(x, z, F.y(x, z)));
    for (let z = 795; z <= 805; z++) assert.equal(F.d(800, z) > 0, clear); assert.ok(F.d(800, 780) < -1);
  }
});

test('a line on its way up to its mouth goes over the road or under it, whichever is nearer, and its fixed end stays', () => {
  const track = (y) => ({ P: Array.from({ length: 76 }, (_, i) => ({ x: 800, z: 650 + i * 4, s: i * 4 })), y: Array(76).fill(y) });
  const clash = (X, dep) => X.P.some((p, i) => Math.abs(p.z - 800) < 5.5 && X.y[i] - 0.2 < -dep + 4.4 && X.y[i] + 5.4 > -dep);
  for (const [dep, y, up] of [[11.1, -7.6, true], [5.9, -9.2, false]]) {
    const X = track(y), R = new RoadsBelow(tunnel(dep), S, [], [], list); assert.ok(clash(X, dep)); assert.ok(R.clear(X, () => 0));
    assert.ok(!clash(X, dep)); assert.equal(X.y[0], y); assert.equal(X.y[75], y); assert.equal(X.y[37] > y, up);
    for (let i = 1; i < 76; i++) assert.ok(Math.abs(X.y[i] - X.y[i - 1]) / 4 < 0.12);
  }
  const X = track(-20); assert.ok(!new RoadsBelow(tunnel(5.3), S, [], [], list).clear(X, () => 0)); assert.ok(X.y.every((v) => v === -20));
});

test('a stair with only one side over a tunnel\'s corner is not built either', () => {
  const corner = (T, x, z, m) => (x > 801.2 - m && z > 800 && z < 806 ? [{ y: -4.8, open: false, off: Math.max(0, 801.2 - x) }] : []);
  const R = new RoadsBelow(tunnel(5.3), S, [], [], corner); assert.ok(R.well({ m: [800, 790], u: [0, 1], run: 18 }, () => -9, () => 0));
});
