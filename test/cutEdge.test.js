import assert from 'node:assert/strict';
import { cutEdge } from '../src/render/osm/cutEdge.js';
// a railway along z = 9, down in its cutting from x = 50 on; a street along z = 0, 4 m either side
const R = cutEdge([[[0, 9, 200, 9], (d) => (d > 50 ? -3 : 0), 1.5]]);
assert.equal(R(20, 0, 0, 1, 4, 3.2), 3.2); // not down yet
assert.ok(Math.abs(R(100, 0, 0, 1, 4, 3.2) - (9 - 4 - 1.5 - 1.45)) < 1e-9); // as wide as there is room
assert.equal(R(100, 0, 0, -1, 4, 3.2), 3.2); // its other side is free
assert.equal(R(100, 9, 1, 0, 4, 3.2), 3.2); // a street across it keeps its pavements
assert.equal(R(100, 5, 0, 1, 4, 3.2), 0); // no room at all
assert.equal(cutEdge([[[0, 0, 9, 0], () => 0, 1.5]]), null);
console.log('cutEdge: ok');
