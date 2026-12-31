import test from 'node:test';
import assert from 'node:assert/strict';
import { bankWalls, openings, wallPoly } from '../src/render/osm/bankWalls.js';

// a railway along x, 100 m, 6 m up, a wall 2 m out on one side (the other side meets the next track)
const line = (y = [6, 6, 6]) => ({ pts: [0, 0, 50, 0, 100, 0], riseY: y, bank: new Float32Array([2, 0, 2, 0, 2, 0]) }), flat = () => 10;

test('a raised railway has a solid wall from under the street to just under its rails, on the side that has one', () => {
  const W = bankWalls(line(), flat); assert.ok(W.length >= 12);
  for (const w of W) { assert.ok(Math.abs(Math.abs(w[1]) - 2) < 1e-6 && Math.sign(w[1]) === Math.sign(W[0][1])); assert.ok(w[4] < 10 && w[5] > 15.5 && w[5] < 16); }
  assert.ok(Math.abs(W.reduce((s, w) => s + Math.hypot(w[2] - w[0], w[3] - w[1]), 0) - 100) < 0.01, 'no slits');
  const p = wallPoly(...W[0]); assert.equal(p.length, 8);
});

test('no wall where it comes down to the street', () => {
  const W = bankWalls(line([0, 6, 6]), flat); assert.ok(Math.min(...W.map((w) => w[0])) > 4); assert.equal(bankWalls(line([0, 0.5, 0]), flat).length, 0);
});

test('a street that goes through stays open, one beside it or up over it opens nothing', () => {
  const W = bankWalls(line(), flat), at = (x) => (w) => Math.min(w[0], w[2]) <= x && Math.max(w[0], w[2]) >= x;
  const O = openings(W, [{ pts: [40, -30, 40, 30], hw: 3 }], flat); assert.ok(O.length < W.length); for (const x of [37, 40, 43]) assert.ok(!O.some(at(x)), `${x}`); assert.ok(O.some(at(10)) && O.some(at(80)));
  assert.equal(openings(W, [{ pts: [0, 5, 100, 5], hw: 4 }], flat).length, W.length);
  assert.equal(openings(W, [{ pts: [40, -30, 40, 30], rise: [12, 12], hw: 3 }], flat).length, W.length);
});

test('nothing of the mission lies inside the railway\'s bank, and the way under the tracks is open', async () => {
  const { MAP } = await import('../src/data/missions/shibuya.js'), { Grid } = await import('../src/sim/mission/grid.js'), G = new Grid(MAP.grid);
  for (const z of [-60, -45, -30]) for (const x of [64, 70, 76]) assert.ok(!G.open(x, z), `${x} ${z}`);
  assert.ok(G.open(55, 3) && G.open(68, 3));
  const F = G.field(MAP.start.x, MAP.start.z); for (const l of ['keys', 'caches', 'anchors', 'zones', 'packs']) for (const o of MAP[l]) assert.ok(F[G.idx(o.x, o.z)] >= 0, `${o.id || 'pack'} ${o.x} ${o.z}`);
});
