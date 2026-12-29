import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.self ??= {}; // (the module is a worker's)
const { fitBetween } = await import('../src/render/osm/osmWorker.js');

const pt = (x, y) => ({ x, y }), minor = [3.4, 0, 5], street = (o = {}, spec = minor) => [[{ class: 'minor', ...o }, spec, [[pt(0, 0), pt(50, 0), pt(100, 0)]]]];
// houses on both sides, w metres from the middle, between two points along it
const houses = (w, a = 0, b = 100) => (x, z) => x > a && x < b && Math.abs(z) > w, none = () => false;

test('a street with room keeps its width, a narrow one fits between its houses', () => {
  const A = street(); assert.equal(fitBetween(A, 1, houses(5), none), 0); assert.equal(A[0][1], minor);
  const B = street(); fitBetween(B, 1, houses(3.6), none); assert.ok(B[0][1][0] < 3.4 && B[0][1][0] >= 2.5 && B[0][1][0] <= 3.6 - 0.4, `${B[0][1][0]}`);
  assert.equal(minor[0], 3.4, 'the others of its kind are as they were');
});
test('it never gets too narrow for a car', () => { const A = street(); fitBetween(A, 1, houses(1.5), none); assert.equal(A[0][1][0], 2.5); const B = street({ class: 'service' }, [2.4, 0, 6]); fitBetween(B, 1, houses(1.5), none); assert.equal(B[0][1][0], 1.8); });
test('only from junction to junction, and all of it is still there', () => {
  const A = street(); fitBetween(A, 1, houses(2.9, 60, 90), (q) => q.x === 50);
  assert.deepEqual(A.map((F) => [F[1][0] < 3.4, F[2][0].map((q) => q.x)]), [[false, [0, 50]], [true, [50, 100]]]);
});
test('bridges, slip roads and highways are left alone, and a house right across is no reason', () => {
  for (const o of [{ brunnel: 'bridge' }, { ramp: 1 }]) assert.equal(fitBetween(street(o), 1, houses(2.5), none), 0);
  assert.equal(fitBetween(street({}, [6.5, 0, 1]), 1, houses(3), none), 0);
  assert.equal(fitBetween(street(), 1, (x) => x > 20 && x < 40, none), 0);
});
test('a small street mapped too near one side moves to the middle, its ends stay put', () => {
  const lop = (x, z) => z > 41.6 || z < 33, at40 = () => [[{ class: 'minor' }, minor, [[pt(0, 40), pt(50, 40), pt(100, 40)]]]];
  const A = at40(); fitBetween(A, 1, lop, none);
  const P = A.flatMap((F) => F[2][0]), mid = P.filter((q) => q.x > 30 && q.x < 70);
  assert.deepEqual([P[0], P[P.length - 1]], [pt(0, 40), pt(100, 40)]);
  assert.ok(mid.length > 3 && mid.every((q) => q.y < 38.5 && q.y > 36.8), JSON.stringify(mid));
  const B = at40(); fitBetween(B, 1, lop, none, 50); // (the tile ends at 50: there it is where the next tile has it)
  assert.ok(B.flatMap((F) => F[2][0]).filter((q) => q.x >= 49).every((q) => Math.abs(q.y - 40) < 0.3));
});
test('the pavement of a narrowed street goes on to the house walls', () => {
  const A = street(); fitBetween(A, 1, (x, z) => z > 3.3 || z < -6, () => true); // (junctions at every point: it can hardly move)
  for (const [, [w, , , usual, more]] of A) { assert.equal(usual, 3.4); assert.ok(w + 2.4 + more >= 6 && more <= 3, `${w} + 2.4 + ${more}`); }
});
