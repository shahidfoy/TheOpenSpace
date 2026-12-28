import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cutHalls, hall, TOP } from '../src/render/osm/hallCut.js';

// boxes [x0, x1, z0, z1, from, to] as the worker hands a tile's buildings on, in one cell
const wall = {}, mats = { wall, ceil: {}, side: {}, trim: {}, joint: {} };
function tile(boxes) {
  const pos = [], nrm = [], fac = [], bid = [], idx = [], b = { bid, fpXZ: [], fpOff: [0], fpH: [], fpMin: [] };
  boxes.forEach(([x0, x1, z0, z1, y0, y1], i) => {
    const quad = (p, n, f) => { const s = pos.length / 3; for (const v of p) { pos.push(...v); nrm.push(...n); fac.push(f, 0, 0, 0); bid.push(i); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }, lo = y0 || -4;
    quad([[x0, lo, z1], [x1, lo, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], 0); quad([[x1, lo, z0], [x0, lo, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], 0);
    quad([[x1, lo, z1], [x1, lo, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], 0); quad([[x0, lo, z0], [x0, lo, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], 0);
    quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], 20);
    b.fpXZ.push(x0, z0, x1, z0, x1, z1, x0, z1); b.fpOff.push(b.fpXZ.length); b.fpH.push(y1); b.fpMin.push(y0);
  });
  const g = new THREE.Group(), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); geo.setAttribute('aFac', new THREE.Float32BufferAttribute(fac, 4)); geo.setIndex(idx);
  g.add(new THREE.Mesh(geo, wall));
  return { g, b, base: boxes.map(() => 0) };
}
const road = (o = {}) => { const P = []; for (let x = -40; x <= 40; x += 5) P.push({ x, z: 0 }); return Object.assign(hall(P, P.map(() => [0, 1]), P.map(() => 0), -4, 4), { road: true }, o); };
const run = ({ g, b, base }, halls) => { const it = cutHalls(g, b, base, halls, mats); for (;;) { const r = it.next(); if (r.done) return r.value; } };
const drawn = (g) => g.children.filter((m) => m.material === wall).reduce((n, m) => n + Math.min(m.geometry.index.count, m.geometry.drawRange.count), 0) / 3;

test('a street under a house: lined on both sides, a level ceiling, two ways in', () => {
  const t = tile([[-12, 12, -15, 15, 0, 20]]), T = run(t, [road()]);
  const long = T.walls.reduce((s, w) => s + Math.hypot(w[3] - w[1], w[4] - w[2]), 0); assert.ok(Math.abs(long - 48) < 3.1, `${long}`);
  for (const w of T.walls) { const z = (w[2] + w[4]) / 2, l = Math.hypot(w[3] - w[1], w[4] - w[2]); assert.ok(((w[3] - w[1]) / l) * -z > 0, 'the road lies on its left'); }
  const area = T.ceil.reduce((s, c) => s + Math.abs((c[4] - c[1]) * (c[9] - c[3]) - (c[7] - c[1]) * (c[6] - c[3])) / 2, 0); assert.ok(Math.abs(area - 24 * 8) < 0.1); assert.ok(T.ceil.every((c) => Math.abs(c[2] - TOP) < 0.11));
  assert.equal(T.mouths.length, 2);
  for (const m of T.mouths) { assert.ok(Math.abs(Math.abs(m[1]) - 12) < 0.05, `at the very face: ${m[1]}`); assert.ok(m[7] * m[1] > 0, 'its sign faces out'); }
});
test('a house that stands in the road goes, and the one on top of it', () => {
  const t = tile([[-5, 5, -3, 3, 0, 9], [-4, 4, -2, 2, 9, 15], [10, 20, 8, 20, 0, 9]]); run(t, [road()]);
  assert.deepEqual([...t.b.gone].sort(), [0, 1]); assert.equal(drawn(t.g), 10); assert.equal(t.b.fpH[0], 0); assert.equal(t.b.fpH[2], 9);
  run(t, [road()]); assert.equal(t.b.gone.size, 2);
});
test('a front in a lane goes back to the kerb, without a tunnel\'s fittings', () => {
  const T = run(tile([[-12, 12, 2, 15, 0, 20]]), [road({ edge: true })]);
  assert.ok(T.walls.length && T.walls.every((w) => w[13] === 1)); assert.equal(T.mouths.length, 0);
});
