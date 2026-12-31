// A drop on any point of the Earth comes down where you can walk away from it (src/render/safeSpot.js, src/data/navIndex.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { roomAt, buried, insideRing, wallDist } from '../src/render/safeSpot.js';

const box = (x0, z0, x1, z1, y1 = 20, y0 = 0) => ({ poly: [x0, z0, x1, z0, x1, z1, x0, z1], min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } });
const near = (B) => () => B, flat = () => 0;

test('an open street is free, a courtyard with no way out is not', () => {
  assert.ok(roomAt(near([]), flat, 0, 0));
  const yard = [box(-20, -20, 20, -10), box(-20, 10, 20, 20), box(-20, -12, -10, 12), box(10, -12, 20, 12)];
  assert.ok(!roomAt(near(yard), flat, 0, 0));
  assert.ok(roomAt(near(yard.slice(0, 3)), flat, 0, 0), 'one side open: you walk out there');
});
test('a roof overhead, or a kerb, shuts nobody in', () => {
  assert.ok(roomAt(near([box(-40, -40, 40, 40, 9, 5)]), flat, 0, 0));
  assert.ok(roomAt(near([box(-3, -3, 3, 3, 0.2)]), flat, 0, 0));
});
test('in a wall or under the ground is found; in a station, or beside the wall, is not', () => {
  const view = (cols, o = {}) => ({ groundAtXZ: flat, standAtXZ: () => 0, afloat: () => false, walk: { cols }, osm: { rail: { inStation: () => !!o.station, under: () => null, floorAt: () => null } } });
  assert.equal(buried(view([box(-5, -5, 5, 5)]), { x: 0, y: 0, z: 0 }), 'wall');
  assert.equal(buried(view([box(-5, -5, 5, 5)]), { x: 5.3, y: 0, z: 0 }), null);
  assert.equal(buried(view([box(-5, -5, 5, 5)]), { x: 0, y: 20, z: 0 }), null, 'up on its roof');
  assert.equal(buried(view([]), { x: 0, y: -6, z: 0 }), 'ground');
  assert.equal(buried(view([], { station: true }), { x: 0, y: -6, z: 0 }), null);
});
test('the outline helpers', () => {
  const P = [0, 0, 10, 0, 10, 10, 0, 10];
  assert.ok(insideRing(P, 5, 5) && !insideRing(P, 15, 5)); assert.equal(wallDist(P, 5, 2), 2);
});
