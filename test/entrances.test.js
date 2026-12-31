// The ways down from the street: clear of every shop you can go into, where the real ones are, and a way on from their doors
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOPFRONTS, inFront } from '../src/data/shops.js';
import { ARCADES } from '../src/data/arcades.js';
import { EXITS, ROOFS, PAVILIONS } from '../src/data/shibuyaExits.js';
import { surveyed, shells, beforeShop, numberAt } from '../src/render/osm/under/realExits.js';
import { planUnder, OPEN, WELL_HW } from '../src/render/osm/under/plan.js';
import { pavementWays } from '../src/render/osm/pavementWay.js';
import { Field } from '../src/render/osm/under/field.js';
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; }, none = () => false;

test('every arcade is among the shops the street keeps clear of', () => { for (const A of ARCADES) assert.ok(SHOPFRONTS.includes(A)); });
test('no entrance is planned before a shop, whichever shop it is', () => {
  for (const A of SHOPFRONTS) { // (a street before it, a passage under that, and the map's entrance right at its door)
    const S = 600, cx = A.x - 300, cz = A.z - 300, n = [Math.sin(A.yaw), Math.cos(A.yaw)], t = [n[1], -n[0]], at = (o, a) => [300 + n[0] * o + t[0] * a, 300 + n[1] * o + t[1] * a], off = (x, z) => (x - 300) * n[0] + (z - 300) * n[1], [gx, gz] = at(4, 0);
    const plan = run(planUnder({ S, road: (x, z, m) => off(x, z) > 12 - m, solid: (x, z) => off(x, z) < 0.5 || inFront(x + cx, z + cz, 0.5, 7.5), barred: none, walks: [{ pts: [...at(20, -90), ...at(20, 90)], level: -1, layer: -1 }], gates: [{ x: gx, z: gz, name: 'A' }], halls: [{ P: [at(20, -30), at(20, 30)], hw: 7, holes: [] }] }));
    assert.ok(plan.exits.length > 0, `${A.id}: there is still a way in`);
    for (const X of plan.exits) assert.ok(!beforeShop([X.m[0] + cx, X.m[1] + cz], X.u), `${A.id}: ${X.no} stands before it`);
  }
});
test('the surveyed entrances stand where the survey has them, with their real numbers, and before no shop', () => {
  const known = [...ROOFS, ...PAVILIONS]; assert.equal(surveyed.length, known.length);
  for (const X of surveyed) {
    const R = known.find((r) => r.no === X.no), E = EXITS.find((e) => e[0] === X.no), s = (X.m[0] - R.open[0]) * R.down[0] + (X.m[1] - R.open[1]) * R.down[1];
    assert.ok(E && Math.hypot(E[1] - X.m[0], E[2] - X.m[1]) < 12, `${X.no} is by the map's`); assert.ok(s >= 0 && s + OPEN < R.len + 1, `${X.no} is on its spot`); assert.ok(!beforeShop(X.m, X.u), `${X.no} leaves the shops free`);
  }
  assert.equal(new Set(EXITS.map((e) => e[0])).size, EXITS.length); assert.equal(numberAt(25.4, -10.4), 'A7a'); assert.equal(numberAt(0, 300), null);
});
test('a stair whose place is known goes exactly there', () => {
  const fixed = { m: [300, 320], u: [0, -1] }, plan = run(planUnder({ S: 600, road: none, solid: () => true, barred: none, walks: [], gates: [{ x: 300, z: 320, name: '', no: 'B9', fixed }], halls: [{ P: [[260, 296], [340, 296]], hw: 7, holes: [] }] }));
  const X = plan.exits.find((e) => e.no === 'B9'); assert.ok(X); assert.deepEqual(X.m, fixed.m); assert.deepEqual(X.u, fixed.u);
});
test('from a door the pavement leads on, round what stands there and never into the road', () => {
  const D = { x: 0, z: 0, out: [0, -1] }, wall = (x, z) => x > 3 && x < 5 && z > -20 && z < 10, free = (x, z) => x > -4 && x < 12 && !wall(x, z) && !(Math.abs(x) < 2.2 && z > -0.3 && z < 7), W = run(pavementWays(D, free, () => 0));
  assert.ok(W.length >= 2, 'more ways than one');
  for (const P of W) { const e = P[P.length - 1]; assert.ok(Math.hypot(e[0], e[1]) > 25, 'a good way off'); for (let i = 1; i + 1 < P.length; i++) for (let f = 0; f <= 1; f += 0.1) assert.ok(free(P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f)); }
  assert.deepEqual(run(pavementWays(D, none, () => 0)), []);
  assert.deepEqual(run(pavementWays(D, free, (x, z) => (z < -6 ? 3 : 0))).filter((P) => P.some((q) => q[1] < -7)), [], 'not up a wall');
});
test('the shell of a surveyed entrance goes, and no real building with it', () => {
  const box = (bi, x, z, a, b) => ({ bi, x0: x - a, x1: x + a, z0: z - b, z1: z + b });
  assert.deepEqual(shells([box(4, 156.9, -48.2, 1.4, 5.6), box(5, 156.9, -48.2, 12, 20), box(6, 140, -48, 1.4, 5.6)]), [4]); assert.deepEqual(shells(null), []);
});
test('a stair whose place is known joins the station, not a stub that is nearer', () => {
  const fixed = { m: [300, 320], u: [0, -1] }, plan = run(planUnder({ S: 600, road: none, solid: () => true, barred: none, walks: [{ pts: [303, 304, 303, 309], level: -1, layer: -1 }], gates: [{ x: 300, z: 320, name: '', no: 'B9', fixed }], halls: [{ P: [[260, 270], [340, 270]], hw: 7, holes: [] }] }));
  assert.ok(plan.exits.some((e) => e.no === 'B9'));
});
test('the pavilions at the scramble stand on their real outlines, one way in towards the crossing and one towards the railway', () => {
  const OUT = { A7a: [[24.3, -13.9], [29.6, -8.1], [27.2, -5.9], [21.9, -11.7]], A7b: [[37.5, -5.4], [37.2, -2.3], [45.8, -1.6], [46, -4.6]] };
  for (const P of PAVILIONS) {
    const c = [0, 1].map((k) => OUT[P.no].reduce((s, q) => s + q[k], 0) / 4), m = [0, 1].map((k) => P.open[k] + (P.down[k] * P.len) / 2);
    assert.ok(Math.hypot(c[0] - m[0], c[1] - m[1]) < 0.5, P.no); assert.ok(Math.abs(Math.hypot(...P.down) - 1) < 0.01);
    const X = surveyed.find((q) => q.no === P.no); assert.equal(X.roof.kind, 'pavilion'); assert.equal(X.hw, P.hw);
  }
  const [a, b] = PAVILIONS; assert.ok(a.down[0] > 0 && a.down[1] > 0); assert.ok(b.down[0] < -0.9);
});
test('nothing stops you in the middle of a passage where no wall is drawn, and the walls still do', () => {
  const F = new Field(600, () => 20); let bare = 0, kept = 0; // (three passages round a corner of ground so small that the field never gets to 0 in it)
  for (let k = 0; k < 12; k++) { const x = 60 + k * 40, r = 2.7 + k * 0.05, P = [0, 1, 2].map((i) => [x + Math.cos(i * 2.094) * 2 * r, 100 + Math.sin(i * 2.094) * 2 * r]); for (let i = 0; i < 3; i++) F.put([P[i], P[(i + 1) % 3]], 2.6); }
  for (let x = 45; x < 520; x += 0.23) for (let z = 85; z < 115; z += 0.23) {
    const d = F.d(x, z); let wall = d >= 0; for (let a = 0; a < 6.28 && !wall; a += 0.1) for (const q of [0.1, 0.2, 0.28]) wall ||= F.d(x + Math.cos(a) * q, z + Math.sin(a) * q) >= 0;
    if (d < -0.3) assert.ok(F.stand(x, z)); else if (d >= 0) assert.ok(!F.stand(x, z)); else if (!wall && F.stand(x, z)) bare++; else if (wall && !F.stand(x, z)) kept++;
  }
  assert.ok(bare > 0, 'open floor is open'); assert.ok(kept > 100, 'walls hold');
});
