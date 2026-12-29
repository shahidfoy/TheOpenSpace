import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SoftBone, softTune, springStep } from '../src/render/chars/softBody.js';

// a bone 6 cm long on a body that bobs `amp` metres, `hz` times a second; the furthest its tip gets from its place
function bob(fps, { amp = 0.04, hz = 3, stiffness = 2.2, secs = 4 } = {}) {
  const ribs = new THREE.Object3D(), bone = new THREE.Object3D(), center = new THREE.Object3D();
  ribs.add(bone); center.updateMatrixWorld(true);
  const s = new SoftBone(bone, new THREE.Vector3(0, 0, 0.06), softTune('J_Sec_L_Bust1', stiffness));
  let far = 0;
  for (let t = 0; t < secs; t += 1 / fps) {
    ribs.position.y = amp * Math.sin(2 * Math.PI * hz * t);
    s.update(1 / fps, center);
    far = Math.max(far, bone.quaternion.angleTo(new THREE.Quaternion()));
  }
  return { far, bone, s, center };
}

test('the chest moves the same at 30, 60 and 144 frames a second', () => {
  const a = bob(30).far, b = bob(60).far, c = bob(144).far;
  assert.ok(b > 0.05, `it moves (${b})`);
  assert.ok(Math.abs(a - b) < b * 0.12 && Math.abs(c - b) < b * 0.12, `${a} ${b} ${c}`);
});

test('it can never lean past its limit, however hard it is thrown', () => {
  const lean = softTune('J_Sec_L_Bust1', 2.2).lean;
  const { far } = bob(60, { amp: 0.6, hz: 4 });
  assert.ok(far <= Math.atan(lean) * 1.1 + 0.01, `${far} against ${lean}`);
});

test('a bigger size moves more, and all come to rest where they were modelled', () => {
  assert.ok(bob(60, { stiffness: 2.2 }).far > bob(60, { stiffness: 3.4 }).far * 1.5);
  const { bone, s, center } = bob(60);
  for (let i = 0; i < 180; i++) s.update(1 / 60, center);
  assert.ok(bone.quaternion.angleTo(new THREE.Quaternion()) < 1e-3);
});

test('a steady run pulls at nothing', () => {
  const p = [0, 0, 0], v = [0, 0, 0];
  let a = [0, 0, 0];
  for (let i = 0; i < 240; i++) { const b = [0, 0, a[2] + 8 / 60]; springStep(p, v, a, b, 1 / 60, 28, 0.3); a = b; }
  assert.ok(Math.abs(p[2] - a[2]) < 1e-3);
});
