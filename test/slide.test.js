import test from 'node:test';
import assert from 'node:assert/strict';
import { slideAlong } from '../src/render/osm/under/slide.js';

const walk = (heading, at, n = 100) => {
  let p = { x: 0, z: 0 };
  for (let i = 0; i < n; i++) { const x = p.x + Math.cos(heading) * 0.06, z = p.z + Math.sin(heading) * 0.06, q = at(x, z) ? { x, z } : slideAlong(p, x, z, at); if (q) p = { x: q.x, z: q.z }; }
  return p;
};

test('you slide along a wall whichever way it runs', () => {
  for (let deg = 0; deg < 360; deg += 7) {
    const w = (deg * Math.PI) / 180, at = (x, z) => -x * Math.sin(w) + z * Math.cos(w) < 0.2; // (a wall along w, on the left)
    const p = walk(w + 0.6, at), along = p.x * Math.cos(w) + p.z * Math.sin(w);
    assert.ok(along > 3.5, `wall at ${deg}: ${along.toFixed(2)} m`); assert.ok(at(p.x, p.z));
  }
});

test('walking straight at a wall, you stop', () => {
  const at = (x) => x < 0.2, p = walk(0, at);
  assert.ok(p.x < 0.2 && Math.abs(p.z) < 0.6);
});
