import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LEAN, flipPose, flipTurn, sailAt, tucked, turnAt } from '../src/render/chars/flipPose.js';

const up = (q) => new THREE.Vector3(0, 1, 0).applyQuaternion(q), ahead = (q) => new THREE.Vector3(0, 0, 1).applyQuaternion(q), q = new THREE.Quaternion();
test('a flip begins as you stood on the wall and ends upright', () => {
  for (const kind of ['over', 'kick']) {
    flipTurn(q, kind, 0, 0); assert.ok(up(q).z < -0.8 && ahead(q).y > 0.8); // (the wall is ahead, +z: the head away from it, going up)
    flipTurn(q, kind, 1, 0); assert.ok(up(q).y > 0.999);
    assert.ok(Math.abs(ahead(q).z - (kind === 'kick' ? -1 : 1)) < 1e-3); // (over: on across the roof; off: away from the wall)
  }
});
test('it goes one way all through, fastest while tucked', () => {
  for (const kind of ['over', 'kick']) { let last = LEAN, best = 0, at = 0; for (let k = 0.02; k <= 1.0001; k += 0.02) { const o = turnAt(kind, k).over, d = (o - last) * (kind === 'kick' ? -1 : 1); assert.ok(d > 0); if (d > best) { best = d; at = k; } last = o; } assert.ok(tucked(at) > 0.9); }
});
test('over the edge: clear of it in the middle, down where the footing is', () => {
  const a = new THREE.Vector3(0, -1, 0), b = new THREE.Vector3(1.2, -0.9, 0), p = new THREE.Vector3(); let top = -9;
  for (let k = 0; k <= 1; k += 0.05) { sailAt(p, a, b, 1, k); top = Math.max(top, p.y); if (p.x > 0.3 && p.x < 0.6) assert.ok(p.y > 0.5); }
  assert.ok(Math.abs(top - 1) < 0.05); sailAt(p, a, b, 1, 1); assert.ok(p.distanceTo(b) < 1e-6);
});
for (const s of [1, -1]) test(`tucked: knees to the chest, heels under, facing ${s > 0 ? '+z' : '-z'}`, () => {
  const B = {}, H = { getNormalizedBoneNode: (n) => (B[n] ||= Object.assign(new THREE.Object3D(), {})) }; H.getNormalizedBoneNode('leftLowerArm').position.x = 0.2 * s; flipPose(H, 0.48);
  const d = (n) => new THREE.Vector3(0, -1, 0).applyQuaternion(H.getNormalizedBoneNode(n).quaternion); assert.ok(d('leftUpperLeg').z * s > 0.7); assert.ok(d('leftLowerLeg').z * s < -0.6);
});
