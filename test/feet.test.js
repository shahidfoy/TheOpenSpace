import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { liftFeet } from '../src/render/osm/hallCut.js';

// two buildings, a wall 10 m long and 9 m high each, from 4 m under the ground (at 20 m); a passage under the first
const wall = {}, S = 4;
const make = () => {
  const P = [], uv = [], bid = [], I = [];
  [[0, 0], [1, 50]].forEach(([b, x]) => { const s = P.length / 3; for (const [u, y] of [[0, -S], [10, -S], [10, 9], [0, 9]]) { P.push(x + u, 20 + y, 5); uv.push(u / 3, y); bid.push(b); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); });
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(uv), 2)); geometry.setIndex(I);
  return { g: { children: [{ material: wall, geometry }] }, b: { bid }, geometry, uv0: geometry.attributes.uv };
};
const run = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };

test('a building over a passage stops above its ceiling, and no other changes', () => {
  const { g, b, geometry, uv0 } = make(), n = run(liftFeet(g, b, [20, 20], (x) => (x > 4 && x < 6 ? 17.8 : null), wall)), { position: P, uv } = geometry.attributes;
  assert.equal(n, 1);
  assert.ok(P.getY(0) > 17.8 && P.getY(1) > 17.8 && P.getY(0) < 20, 'over the ceiling, still in the ground');
  assert.equal(P.getY(2), 29); assert.equal(P.getY(4), 16);
  assert.ok(Math.abs(uv.getY(0) - (P.getY(0) - 20)) < 1e-4, 'its windows are where they were');
  assert.equal(uv0.getY(0), -S, 'the tile keeps its own for the next time it is built');
});

test('a wall never ends above the ground', () => {
  const { g, b, geometry } = make(); run(liftFeet(g, b, [20, 20], () => 21, wall));
  assert.ok(geometry.attributes.position.getY(0) < 20);
});
