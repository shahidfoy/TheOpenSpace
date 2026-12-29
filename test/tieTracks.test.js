// ONE TUNNEL ACROSS TWO MAP TILES (src/render/osm/under/tieTracks.js): as high on one side of the edge as on the other
import assert from 'node:assert/strict';
import { follow, heightOn, tie } from '../src/render/osm/under/tieTracks.js';

const line = (x0, x1, y, z = 0) => { const P = []; for (let x = x0; x <= x1; x += 5) P.push({ x, z, s: x - x0 }); return { P, y: P.map(() => y), g: P.map(() => 20) }; };
const at = (T, x) => T.y[T.P.findIndex((p) => p.x === x)], steep = (T) => Math.max(...T.y.slice(1).map((v, i) => Math.abs(v - T.y[i]) / (T.P[i + 1].s - T.P[i].s)));
// the next tile's, beside this one: found along it, not where another crosses it
const O = line(0, 40, 6); assert.equal(heightOn(O, 12, 0.5, 1, 0).y, 6); assert.equal(heightOn(O, 12, 0.5, 0, 1), null); assert.equal(heightOn(O, 12, 3, 1, 0), null); assert.equal(heightOn(O, 60, 0, 1, 0), null);
const wantOf = (T, to, h) => new Map([[T, T.P.map((p) => (p.x <= to ? h : null))]]);
{ // the change goes on through the next piece, and is gone by degrees
  const A = line(0, 60, 0), B = line(60, 600, 0); tie([A, B], wantOf(A, 30, 6));
  assert.equal(at(A, 0), 6); assert.equal(at(A, 30), 6); assert.ok(Math.abs(at(A, 60) - at(B, 60)) < 1e-9, 'no step between two pieces'); assert.ok(at(B, 60) > 5); assert.equal(at(B, 400), 0);
  assert.ok(steep(A) < 0.07 && steep(B) < 0.07, `${steep(A)} ${steep(B)}`);
}
{ // a mouth stays where it is; a branch comes along; another line over it does not
  const A = line(0, 200, 0), C = line(100, 160, 0, 1), over = line(0, 200, 8); tie([A, C, over], wantOf(A, 20, 4), [[A, A.P.length - 1]]);
  assert.equal(at(A, 20), 4); assert.ok(Math.abs(at(A, 200)) < 1e-3, 'the mouth'); assert.ok(Math.abs(at(C, 100) - at(A, 100)) < 0.05, 'the branch'); assert.ok(over.y.every((y) => y === 8));
}
{ // both ends: each as its neighbour has it
  const A = line(0, 300, 0), W = new Map([[A, A.P.map((p) => (p.x <= 20 ? 5 : p.x >= 280 ? -3 : null))]]); tie([A], W); assert.equal(at(A, 20), 5); assert.equal(at(A, 280), -3); assert.ok(steep(A) < 0.09, steep(A));
}
{ const A = line(0, 100, 0); assert.equal(tie([A], wantOf(A, 20, 0)), 0, 'nothing to do'); }
{ // a crossover: another line runs over to this one and away, and this one is followed all along; what it lacks the piece it runs on as has
  const own = line(0, 60, -10, 0.3), on = line(60, 100, -10), Z = { P: Array.from({ length: 21 }, (_, i) => ({ x: i * 5, z: (i - 10) * 0.3 })), y: Array(21).fill(-30) }, Q = line(0, 100, 0).P.map((p) => [p.x, p.z, 1, 0]);
  assert.ok(follow(Q, [Z, own, on]).every((h) => h?.y === -10)); assert.ok(follow([null, ...Q], [own])[0] === null);
}
{ // a mouth just past the last point the next tile has goes with that: no step at the edge
  const A = line(0, 200, 0), W = new Map([[A, A.P.map((p, i) => (i > 0 && p.x <= 40 ? -5 : null))]]); tie([A], W, [[A, 0]]); assert.equal(A.y[0], -5);
}
console.log('tieTracks: ok');
