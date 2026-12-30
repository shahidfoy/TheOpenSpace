// How the chest and hips move by themselves. VRM's own spring is stepped once a drawn frame, so what it does depends on
// the screen, and its figures for the chest are meant for standing still: at a run here it turns right round. This is a
// plain damped spring instead: the tip of each bone hangs on a spring from where the body holds it, stepped in fixed
// small steps, and what the bone shows of it eases into a limit it can't pass. It always comes back to the modelled shape.
import * as THREE from 'three';

const STEP = 1 / 240;
// from the smallest size to the biggest: swings a second, damping (1 = no swing back), share of the movement shown,
// and the furthest a bone may lean (radians)
const BUST = { hz: [6, 4.2], damp: [0.31, 0.22], feel: [0.57, 0.72], lean: [0.115, 0.27] };
const HIPS = { hz: [8, 6], damp: [0.34, 0.28], feel: [0.56, 0.62], lean: [0.062, 0.145] };
const mix = ([a, b], k) => a + (b - a) * k;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// a made character's file says its size by its stiffness (creator-lab/body.js: chest 3.4 for A to 2.2 for E, hips 5.4
// to 2.4); VRoid's usual chest figure says nothing about size, so it gets the middle one
export function softTune(name, stiffness) {
  const bust = /Bust/i.test(name), T = bust ? BUST : HIPS;
  const big = bust ? (stiffness < 1.5 ? 0.5 : clamp01((3.4 - stiffness) / 1.2)) : clamp01((5.4 - stiffness) / 3);
  const second = /2$/.test(name); // (the bone nearer the tip adds a little of its own, quicker)
  return { w: 2 * Math.PI * mix(T.hz, big) * (second ? 1.35 : 1), z: mix(T.damp, big), feel: mix(T.feel, big) * (second ? 0.5 : 1), lean: mix(T.lean, big) * (second ? 0.5 : 1) };
}

// p on a spring from a point that went from a0 to a1 in dt (v: its speed). Plain arrays in, changed in place.
export function springStep(p, v, a0, a1, dt, w, z) {
  const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n;
  for (let k = 0; k < 3; k++) {
    const va = (a1[k] - a0[k]) / dt;
    for (let i = 0; i < n; i++) { // (pulled to where the point is at the step's start, or at speed it would sit ahead of it)
      const a = a0[k] + va * h * i;
      v[k] += (w * w * (a - p[k]) - 2 * z * w * (v[k] - va)) * h;
      p[k] += v[k] * h;
    }
  }
}

const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _x = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Matrix4();
export class SoftBone {
  // bone: turned about its own root; tail: its tip in its own space
  constructor(bone, tail, tune) {
    bone.matrixAutoUpdate = true; // (VRM's own spring had switched it off, and set the matrix itself)
    Object.assign(this, { bone, tail: tail.clone(), axis: tail.clone().normalize(), rest: bone.quaternion.clone(), tune, p: null, v: [0, 0, 0], a: [0, 0, 0] });
  }

  // center: the trailing centre the hair works in too (so a steady run, a turn or a teleport pulls at nothing)
  update(dt, center) {
    if (!(dt > 0)) return;
    const b = this.bone, T = this.tune;
    b.quaternion.copy(this.rest);
    b.updateWorldMatrix(true, false); // (where the body holds it now, the bone before it already swung)
    _o.setFromMatrixPosition(b.matrixWorld);
    _a.copy(this.tail).applyMatrix4(b.matrixWorld);
    const len = _a.distanceTo(_o);
    _c.copy(center.matrixWorld).invert();
    const a1 = _x.copy(_a).applyMatrix4(_c).toArray();
    if (!this.p) { this.p = [...a1]; this.a = a1; return; }
    springStep(this.p, this.v, this.a, a1, Math.min(dt, 0.1), T.w, T.z);
    this.a = a1;
    _x.set(this.p[0] - a1[0], this.p[1] - a1[1], this.p[2] - a1[2]);
    const far = _x.length(), most = len * T.lean;
    if (!(far > 1e-7)) { if (!Number.isFinite(far)) { this.p = null; this.v = [0, 0, 0]; } return; }
    _x.multiplyScalar(most * Math.tanh(far * T.feel / most) / far).applyQuaternion(center.quaternion); // (the centre stands in the world by itself)
    // the bone turns so its tip points there
    _a.add(_x).applyMatrix4(_m.copy(b.matrixWorld).invert()).normalize();
    b.quaternion.copy(this.rest).multiply(_q.setFromUnitVectors(this.axis, _a));
    b.updateMatrixWorld(true);
  }
}
