import test from 'node:test';
import assert from 'node:assert/strict';
import { findLedge } from '../src/render/osm/ledge.js';

const box = (x0, z0, x1, z1, y0, y1, more = {}) => ({ poly: [x0, z0, x1, z0, x1, z1, x0, z1], min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 }, ...more });
// you hold the wall at z = 0 of a building behind it (z > 0), 0.3 m off it
const from = (boxes, lip = 10, roof = () => null) => findLedge({ boxes, roof, at: { x: 5, y: lip - 1, z: -0.3 }, n: { x: 0, z: -1 }, lip, R: 0.3, H: 1.6 });

test('a flat roof behind a parapet: over the edge and down onto it', () => {
  const L = from([box(0, 0, 10, 10, 0, 10)], 10, () => 9.1);
  assert.equal(L.y, 9.1); assert.equal(L.lip, 10); assert.ok(Math.abs(L.z - 0.45) < 1e-9);
});
test('a steep roof: on its slope, not inside it', () => {
  const L = from([box(0, 0, 10, 10, 0, 10)], 10, (b, x, z) => 10 + z * 2);
  assert.ok(Math.abs(L.y - (10 + L.z * 2)) < 1e-9); assert.equal(L.lip, L.y);
});
test('two outlines over one another: on the higher', () => {
  assert.equal(from([box(0, 0, 10, 10, 0, 10), box(0, 0.1, 10, 9, 0, 10.4)]).y, 10.4);
});
test('a taller wall close behind, a railing, or nothing there: no', () => {
  assert.equal(from([box(0, 0, 10, 10, 0, 10), box(0, 0.05, 10, 10, 0, 20)]), null);
  assert.equal(from([box(0, 0, 10, 10, 0, 10, { fence: true })]), null);
  assert.equal(from([box(0, 0, 10, 0.1, 0, 10)]), null);
});
test('the roof next door will do where this one is too narrow', () => {
  const L = from([box(0, 0, 10, 0.2, 0, 10), box(0, 0.2, 10, 8, 0, 9.5)]);
  assert.equal(L.y, 9.5);
});
