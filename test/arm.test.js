import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setArm } from '../src/render/chars/handIK.js';

// An arm is put together as one is: it gets where it should, the elbow bends one way only, and a wrist stays a wrist
const V = (x, y, z) => new THREE.Vector3(x, y, z), at = (b) => V(0, 0, 0).setFromMatrixPosition(b.matrixWorld);
const arm = (side) => { const root = new THREE.Object3D(), up = new THREE.Object3D(), lo = new THREE.Object3D(), hd = new THREE.Object3D(); root.add(up); up.add(lo); lo.add(hd); up.position.set(0.15 * side, 1.4, 0); lo.position.set(0.25 * side, 0, 0); hd.position.set(0.25 * side, 0, 0); root.updateMatrixWorld(true); return { root, up, lo, hd }; };
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; })();

for (const side of [1, -1]) test(`an arm (${side > 0 ? 'left' : 'right'}) reaches what it can, and bends only as one does`, () => {
  const { up, lo, hd } = arm(side), pole = V(0.5 * side, -1, -0.3);
  for (let i = 0; i < 400; i++) {
    up.quaternion.set(rnd(), rnd(), rnd(), rnd()).normalize(); lo.quaternion.set(rnd(), rnd(), rnd(), rnd()).normalize(); // (whatever a clip left)
    const to = V(rnd(), rnd(), rnd()).normalize().multiplyScalar(0.15 + 0.3 * Math.abs(rnd())).add(V(0.15 * side, 1.4, 0)), q = new THREE.Quaternion(rnd(), rnd(), rnd(), rnd()).normalize();
    setArm(up, lo, hd, to, q, pole, 1);
    assert.ok(at(hd).distanceTo(to) < 1e-3, 'the hand is there');
    // the forearm folds forward about the elbow's own hinge (and may turn about its length)
    const f = V(side, 0, 0).applyQuaternion(lo.quaternion); assert.ok(f.z > -1e-3 && Math.abs(f.y) < 1e-3, `the elbow is not bent backwards: ${f.toArray().map((v) => v.toFixed(2))}`);
    const bend = V(side, 0, 0).angleTo(V(side, 0, 0).applyQuaternion(hd.quaternion)); assert.ok(bend < 1.01, `the wrist: ${bend.toFixed(2)}`);
  }
});
test('weight 0 leaves the arm alone', () => { const { up, lo, hd } = arm(1), q = up.quaternion.clone(); setArm(up, lo, hd, V(0, 1, 0.3), new THREE.Quaternion(), V(0, -1, 0), 1, 0); assert.ok(up.quaternion.equals(q)); });
