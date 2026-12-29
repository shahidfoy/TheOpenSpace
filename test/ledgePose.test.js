import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ledgePose } from '../src/render/chars/ledgePose.js';

// a body whose left arm lies along s: +1 faces +z (VRM 1), -1 faces -z (VRM 0)
const bone = (x) => { const o = new THREE.Object3D(); o.position.x = x; return o; };
const body = (s) => { const B = {}; return { getNormalizedBoneNode: (n) => (B[n] ||= bone(n === 'leftLowerArm' ? 0.2 * s : 0)) }; };
for (const s of [1, -1]) test(`the knee comes up in front and the shin folds back under it, facing ${s > 0 ? '+z' : '-z'}`, () => {
  const H = body(s); ledgePose(H, { k: 0.4 });
  const thigh = new THREE.Vector3(0, -1, 0).applyQuaternion(H.getNormalizedBoneNode('rightUpperLeg').quaternion);
  const shin = new THREE.Vector3(0, -1, 0).applyQuaternion(H.getNormalizedBoneNode('rightLowerLeg').quaternion);
  assert.ok(thigh.z * s > 0.7); assert.ok(shin.z * s < -0.5);
  const hand = new THREE.Vector3(s, 0, 0).applyQuaternion(H.getNormalizedBoneNode('leftUpperArm').quaternion);
  assert.ok(hand.y < -0.4); assert.ok(hand.x * s > 0);
});
