import test from 'node:test';
import assert from 'node:assert/strict';
import { Bores, roadOpenings, stripOpening, topAt } from '../scripts/plateau/bore.mjs';

// a box as the survey gives a building: faces outwards, a floor and a roof
function box(x0, x1, y0, y1, z0, z1) {
  const P = [], N = [], tri = [];
  const quad = (pts, n) => { const s = P.length / 3; for (const p of pts) { P.push(...p); N.push(...n); } tri.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
  quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]); quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
  quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]); quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  return { P, N, tri, C: new Float32Array((P.length / 3) * 5) };
}
const through = (b, kind = 'road') => { const B = new Bores([stripOpening([[-30, -3, 0, -30, 3, 0], [30, -3, 0, 30, 3, 0]], kind, 4.7)]); return { B, cut: B.building(b.P, b.N, b.tri, b.C, 'c0.bin:0') }; };
const plan = (T) => T.reduce((s, c) => s + Math.abs((c[4] - c[1]) * (c[9] - c[3]) - (c[7] - c[1]) * (c[6] - c[3])) / 2, 0);

test('a street through a building leaves a level, square tunnel', () => {
  const { B, cut } = through(box(-10, 10, 0, 20, -12, 12)), J = B.json();
  assert.ok(Math.abs(plan(J.ceil) - 20 * 6) < 0.1, 'the ceiling covers the whole way through');
  assert.ok(J.ceil.every((c) => [c[2], c[5], c[8]].every((y) => Math.abs(y - 4.7) < 0.011)), 'and is level');
  const long = J.walls.reduce((s, w) => s + Math.hypot(w[3] - w[1], w[4] - w[2]), 0);
  assert.ok(Math.abs(long - 40) < 0.1, `both sides are lined: ${long}`);
  for (let t = 0; t < cut.tri.length; t += 3) { // nothing of the building is left in the way
    const c = [0, 1, 2].map((e) => (cut.P[cut.tri[t] * 3 + e] + cut.P[cut.tri[t + 1] * 3 + e] + cut.P[cut.tri[t + 2] * 3 + e]) / 3);
    assert.ok(!(Math.abs(c[2]) < 2.99 && c[1] < 4.69), `a face in the opening at ${c}`);
  }
  assert.equal(J.mouths.length, 2, 'a way in at each end');
});
test('roofs at two heights over one opening are both given a ceiling', () => {
  const a = box(-10, 0, 0, 20, -12, 12), b = box(0, 10, 0, 9, -12, 12), n = a.P.length / 3;
  const { B } = through({ P: [...a.P, ...b.P], N: [...a.N, ...b.N], tri: [...a.tri, ...b.tri.map((v) => v + n)], C: new Float32Array(n * 10) });
  assert.ok(Math.abs(plan(B.ceil) - 120) < 0.1);
});
test('a building wholly in the street goes', () => {
  const { B, cut } = through(box(-5, 5, 0, 12, -2, 2));
  assert.equal(cut.tri.length, 0); assert.equal(B.walls.length + B.ceil.length, 0);
});
test('a front a little over the kerb is cut back, and marked as no tunnel', () => {
  const { B, cut } = through(box(-10, 10, 0, 20, 2.4, 12));
  assert.ok(cut); assert.ok(B.walls.length && B.walls.every((w) => w[13] === 1));
  assert.equal(B.mouths().length, 0);
});
test('a building beside the street is left alone', () => assert.equal(through(box(-10, 10, 0, 20, 4, 12)).cut, null));
test('the outline of a carriageway comes out even, half a metre inside it', () => {
  const levels = (x, z) => (Math.abs(z) < 4 && Math.abs(x) < 40 ? [2 + x * 0.02] : []), under = new Map();
  for (let i = -10; i < 10; i++) for (let j = -8; j < 8; j++) under.set(i * 65536 + j, 0);
  const G = roadOpenings(levels, under, 4.7);
  assert.equal(G.length, 1);
  assert.ok(Math.abs(topAt(G[0], 5, 0) - (2 + 0.1 + 4.7)) < 0.05, 'its top keeps the clearance as the road climbs');
  assert.ok(G[0].z1 > 3 && G[0].z1 < 4 && G[0].loops[0].length < 14);
});
