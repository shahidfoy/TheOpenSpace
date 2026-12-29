import test from 'node:test';
import assert from 'node:assert/strict';
import { kitCells, kitCell, onTile } from '../src/render/osm/kerbKit.js';

test('how much of a kerb is on the tile', () => {
  assert.deepEqual(onTile(10, 10, 20, 10, 100), [0, 1]);
  assert.deepEqual(onTile(90, 10, 110, 10, 100), [0, 0.5]);
  assert.deepEqual(onTile(-10, 10, 10, 10, 100), [0.5, 1]);
  assert.equal(onTile(101, 10, 120, 10, 100), null);
  assert.equal(onTile(10, -5, 20, -5, 100), null);
});
test("a kerb that runs over the tile's edge stops there, its grates too", () => {
  // a road along x (z 0 to 5), its pavement from z 5 to 7.4: road edge, road far edge, pavement's two edges
  const X = [70, 90, 110, 130], Y = [], s = [], g = [];
  for (const x of X) Y.push(x, 0, 45, x, 0, 50, x, 0.1, 50, x, 0.1, 52.4);
  for (let i = 0; i < 3; i++) { const a = i * 4, b = a + 4; s.push(a + 1, b + 1, a + 2, b + 2, a + 3, b + 3, 1 | 8, 240); g.push(i, 0.25, i, 0.75); }
  const kit = { s, g }, cells = kitCells(kit, Y, 100);
  assert.deepEqual(cells.flatMap((c) => c.segs), [0, 1]);
  const at = cells.flatMap((c) => Array.from(kitCell(kit, Y, c, null).geometry.attributes.position.array)).filter((_, i) => i % 3 === 0);
  assert.ok(Math.abs(Math.max(...at) - 100) < 0.01, String(Math.max(...at)));
});
