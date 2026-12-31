import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { box, post, hull, part, join, paint, light, field, decal, glass } from '../src/render/mission/relic.js';

const sane = (g) => { const p = g.attributes.position.array; assert.ok(p.length && p.every(Number.isFinite)); };

test('a painted piece carries its ink line in the same draw, a lit one has none', () => {
  const b = box(1, 0.5, 0.8), n = (b.index ? b.toNonIndexed() : b).attributes.position.count, p = part(b, 0xffffff), g = part(box(1, 0.5, 0.8), 0, { glow: 1 });
  sane(p); assert.equal(p.attributes.position.count, n * 2); assert.equal(g.attributes.position.count, n);
  const a = p.attributes.aC; assert.equal(a.getW(0), 0); assert.equal(a.getW(n), -1);
  p.computeBoundingBox(); assert.ok(p.boundingBox.max.x > 0.505 && p.boundingBox.max.x < 0.55, 'the line stands a little outside');
  const j = join([p, [g, [part(post(0.1, 0.1, 1), 0)]], part(hull([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]), 0)]); sane(j); assert.ok(j.attributes.normal);
});

// (three only takes an #include that begins its line: one in the middle of a line stays there, and the thing is never drawn)
test('every include of the shaders stands at the start of a line', () => {
  const G = new THREE.Group(); G.add(light(0xffffff, 1, 9), decal(0xffffff, 5), decal(0xffffff, 5, 1), field([1, 1, 1], 8, 0.9), new THREE.Mesh(box(1, 1, 1), paint(0xffffff)), new THREE.Mesh(box(1, 1, 1), glass(0xffffff)));
  let n = 0; G.traverse((o) => { if (!o.material) return; n++; for (const s of [o.material.vertexShader, o.material.fragmentShader]) for (const l of s.split('\n')) if (l.includes('#include')) assert.match(l, /^[ \t]*#include +<[\w.]+>/); });
  assert.equal(n, 7);
});
