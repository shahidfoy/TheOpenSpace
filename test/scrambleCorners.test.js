import test from 'node:test';
import assert from 'node:assert/strict';
import { CORNERS } from '../src/data/scrambleCorners.js';
import { WALLS, Wall, cornerScreens, cornerSolids } from '../src/render/osm/corners.js';
import { PAINT, scramblePaint } from '../src/render/osm/scramblePaint.js';

const INSIDE = { white: [40, -40], whiteScreen: [40, -40], stair: [42, -25], signs: [-55, 32], slimWhite: [-54, -35], slimRed: [-46, -35], slim: [-41, -30], glass: [-12, -43] };

test('every front looks away from its own building', () => {
  for (const [id, W] of Object.entries(WALLS)) for (const g of W.seg) {
    const m = [g.a[0] + (g.d[0] * g.l) / 2, g.a[1] + (g.d[1] * g.l) / 2], c = INSIDE[id];
    assert.ok((m[0] - c[0]) * g.n[0] + (m[1] - c[1]) * g.n[1] > 0, `${id} at ${m.map((v) => v.toFixed(1))}`);
  }
});

test('a rounded corner is round, and its length adds up', () => {
  const W = new Wall([[0, 10], [0, 0], [-10, 0]], 4), [a, b] = W.arcs[0];
  assert.ok(Math.abs(b - a - 2 * Math.PI) < 0.05 && Math.abs(W.len - (12 + 2 * Math.PI)) < 0.05);
  for (const p of W.pieces(a, b, 1).flat()) assert.ok(Math.abs(Math.hypot(p.x + 4, p.z - 4) - 5) < 0.05);
});

test('the screens: the one that lay across three fronts let go, ours added once however often it is asked', () => {
  const was = [{ id: 'qfront_main' }, { id: 'magnet_mid' }], once = cornerScreens(was), twice = cornerScreens(once);
  assert.deepEqual(twice.map((S) => S.id), once.map((S) => S.id));
  assert.ok(!once.some((S) => S.id === 'magnet_mid'));
  for (const S of once.slice(1)) { assert.ok(S.pos.every(Number.isFinite) && S.uv.length / 2 === S.pos.length / 3 && S.w > 3 && S.h > 3); assert.ok(Math.min(...S.pos.filter((_, i) => i % 3 === 1)) > 20); }
});

test('nothing solid hangs low enough to walk into', () => {
  for (const s of cornerSolids()) { assert.ok(s.y0 > 19 && s.y1 > s.y0 && s.ring.length >= 8 && s.ring.every(Number.isFinite)); }
});

test('the white block is white but for its stair tower; no corner keeps the coloured trims', () => {
  const C = CORNERS.find((c) => c.id === 'white');
  assert.equal(C.look(30, -42, -20).on, 1);
  assert.equal(C.look(42, -18, -10).style, 0);
  assert.equal(C.look(30.7, -16, -14.5).style, 0);
  for (const c of CORNERS) assert.equal(c.look(0, 0, -99).off & 32, 32);
});

test('the paint lies on the two streets, facing up', () => {
  for (const [pts] of PAINT) for (const [x, z] of pts) assert.ok((z <= -29 && x > 7 && x < 33) || (x <= -28 && z > -13 && z < 5), `${x}, ${z}`);
  const g = scramblePaint(() => 15, null).geometry, P = g.attributes.position, I = g.index;
  for (let t = 0; t < I.count; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => I.getX(t + k)), ux = P.getX(b) - P.getX(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vz = P.getZ(c) - P.getZ(a); assert.ok(uz * vx - ux * vz > 0); }
});
