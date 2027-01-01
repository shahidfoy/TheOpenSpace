import test from 'node:test';
import assert from 'node:assert/strict';
import { JrPlan, PLAT, under } from '../src/render/osm/jr/plan.js';
import { area, inside, minus, triangles, facing } from '../src/render/osm/jr/shapes.js';
import { cutTriangles } from '../src/render/osm/jr/clear.js';
import { onSeg } from '../src/render/osm/onSeg.js';
import { ISLES, FLIGHTS } from '../src/data/shibuyaJr.js';
import { jrLevel } from '../src/data/shibuyaRail.js';

const plan = new JrPlan(() => 15), strips = plan.strips().map((f) => ({ ...f, P: f.P.map(([x, z]) => ({ x, z })), plat: true, part: true })), halls = plan.floors();
const floor = (x, z, y) => {
  let best = null; const put = (h) => { if (h != null && Math.abs(h - y) < 0.6 && (best == null || Math.abs(h - y) < Math.abs(best - y))) best = h; };
  for (const f of strips) put(onSeg(f, 0, x, z)); for (const h of halls) if (inside(x, z, h.ring) && !h.holes.some((K) => inside(x, z, K))) put(h.y(x, z));
  return best;
};
const cross = (a, b, c, d) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const shut = (a, b, y) => plan.walls.some((w) => (w.ya == null ? w.y0 : Math.min(w.ya, w.yb)) < y + 1.4 && (w.ya == null ? w.y1 : Math.max(w.ya, w.yb)) > y + 0.3 && cross(a, b, w.a, w.b));
// everywhere one gets to on foot from a point, half a metre at a time
const reach = (x0, z0, y0) => {
  const H = 0.5, seen = new Map(), key = (i, j, y) => `${i},${j},${Math.round(y / 2.5)}`, Q = [[Math.round(x0 / H), Math.round(z0 / H), y0]]; seen.set(key(...Q[0]), Q[0]);
  for (let n = 0; n < Q.length; n++) { const [i, j, y] = Q[n]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = floor((i + a) * H, (j + b) * H, y); if (h == null || shut([i * H, j * H], [(i + a) * H, (j + b) * H], y)) continue; const k = key(i + a, j + b, h); if (!seen.has(k)) { const q = [i + a, j + b, h]; seen.set(k, q); Q.push(q); } } }
  return (x, z, y, r = 1.6) => Q.some((q) => Math.hypot(q[0] * H - x, q[1] * H - z) < r && Math.abs(q[2] - y) < 0.8);
};
const at = reach(60, 46, 15.05);

test('from the Hachiko exit you walk through the gate and up to both platforms', () => {
  assert.ok(at(89, 32, 15.05), 'the way through to Miyamasuzaka'); assert.ok(at(88, 66, 15.05), 'past the gate');
  for (const F of plan.flights.filter((f) => f.hall === 'hachiko')) assert.ok(at(...F.I.at(F.s0 - F.dir * 1.2, (F.lo + F.hi) / 2), F.y0), F.id);
});
test('every stair joins its platform and its hall, and every hall and way out is reached', () => {
  for (const F of plan.flights) { const m = (F.lo + F.hi) / 2; assert.ok(at(...F.I.at(F.s0 - F.dir * 1.2, m), F.y0), `${F.id}: platform`); assert.ok(at(...F.I.at(F.s1 + F.dir * 2.6, m), F.y1), `${F.id}: hall`); }
  for (const M of plan.mouths()) assert.ok(at(M.c[0] - M.out[0], M.c[1] - M.out[1], M.y), M.id);
  for (const D of plan.down) { assert.ok(at(...D.at(1, 0), D.y(1)), `${D.id}: top`); assert.ok(at(...D.at(D.L - 0.5, 0), D.y1), `${D.id}: foot`); }
  assert.ok(at(133, 71, 29.8), 'over to the Ginza line');
});
test('both platforms are whole: from end to end on both sides of every stair', () => {
  for (const [k, I] of Object.entries(plan.isles)) for (let s = I.from + 2; s < I.to - 1; s += 4) for (const g of [-1, 1]) { const p = I.at(s, g * (I.half(s) - 0.7)); assert.ok(at(...p, I.y(s), 1), `${k} ${g} at ${s}`); }
});
test('the lifts open on to a floor you can stand on', () => {
  for (const q of plan.lifts) for (const e of q.stops) { assert.ok(at(...e.stand, e.y, 0.9), `${q.id} at ${e.hall}`); assert.ok(!shut(e.stand, [q.x + e.t[0] * 1.5, q.z + e.t[1] * 1.5], e.y), `${q.id} at ${e.hall}: something in front of its doors`); }
});
test('no stair is steeper than one can walk, and there is headroom over every one', () => {
  for (const F of plan.flights) { assert.ok(Math.abs(F.y1 - F.y0) / Math.abs(F.s1 - F.s0) < 0.62, F.id); if (!F.up) assert.ok((F.I.rail == null && F.isle < 'c' ? under(F.foot[1]) : F.I.under(F.s1)) - F.y(F.open[1]) > 2.3, F.id); }
  assert.equal(new Set(FLIGHTS.map((f) => f.id)).size, FLIGHTS.length);
});
test('the platforms keep clear of the trains', () => { // (a car is 1.45 m to its side; the lines' middles are 1.55 m off the edges)
  for (const { line } of Object.values(ISLES)) for (const [, , half] of line) assert.ok(half > 2 && half < 7);
  assert.ok(Math.abs(plan.isles.a.y(100) - jrLevel(plan.isles.a.at(100)[1]) - PLAT) < 1e-6);
});
test('the halls are cut into triangles with nothing lost, and a piece cut out leaves the rest', () => {
  for (const h of plan.halls) { const A = triangles(h.ring).reduce((s, t) => s + Math.abs(area(t)), 0); assert.ok(Math.abs(A - Math.abs(area(h.ring))) < 0.5, h.id); }
  const left = minus([[0, 0], [4, 0], [4, 4], [0, 4]], facing([[1, 1], [3, 1], [3, 3], [1, 3]])); assert.ok(Math.abs(left.reduce((s, p) => s + Math.abs(area(p)), 0) - 12) < 1e-6);
});
test('a wall through a hall is opened as high as the hall, and stays over it', () => {
  // a wall 10 m high along x = 5, seen by its two triangles; the hall is 4 m high
  const pos = [5, 0, 0, 5, 0, 10, 5, 10, 10, 5, 10, 0], room = [{ ring: facing([[4, 3], [6, 3], [6, 7], [4, 7]]), y0: -1, y1: 4 }];
  const got = cutTriangles([0, 1, 2, 0, 2, 3].map((i) => pos.slice(i * 3, i * 3 + 3)), room); let A = 0;
  for (let i = 0; i < got.length; i += 3) { const [a, b, c] = got.slice(i, i + 3); A += Math.abs((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])) / 2; assert.ok(![a, b, c].every((p) => p[2] > 3.1 && p[2] < 6.9 && p[1] < 3.9)); }
  assert.ok(Math.abs(A - 84) < 1e-3, String(A));
});

test('no wall stands across a stair or an escalator', () => {
  const J = new JrPlan(() => 15.05), side = (p, q, s) => (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]), cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  for (const F of J.flights) for (const [o, w] of F.lanes) for (let s = Math.min(F.s0, F.past); s < Math.max(F.s0, F.past) - 0.2; s += 0.2) for (let e = o - w + 0.45; e < o + w - 0.44; e += 0.1) {
    const a = F.I.at(s, e), b = F.I.at(s + 0.2, e), y = F.y(s + 0.1);
    for (const W of J.walls) assert.ok(!(W.y0 < y + 1.9 && W.y1 > y + 0.5 && (cross(a, b, W.a, W.b) || (W.kind === 'wall' && (s - F.s0) * F.dir > 0 && (F.s1 - s) * F.dir > 0.4 && [W.a, W.b].some((q) => Math.hypot(q[0] - a[0], q[1] - a[1]) < 0.15)))), `${F.id} at ${s.toFixed(1)}: ${W.kind} ${W.hall || ''}`);
  }
});
