import * as THREE from 'three';

// THE SOMERSAULT of the awakened (wallRun.js): how far round the body is, and what it does with itself. It was a stiff jump (or
// the climbing clip) spun once about its middle. A body turns fast only while it is small: so you leave long, pull the knees in,
// go round, and open again before the ground is there. Two of them:
//   over   off the top of a wall, forwards, on to the roof
//   kick   away from a wall, backwards, with half a twist, so that you come out of it facing where you fly
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _a = new THREE.Quaternion(), _r = new THREE.Vector3(), _d = new THREE.Vector3();
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LEAN = -1.07; // on the wall: feet to it, the head out and a little up (wallRun.js standOnWall)

// how far over (radians, forwards) and how far about yourself at k: 0..1. Slow, fast while tucked, slow
export const turnAt = (kind, k) => { const e = 0.35 * k + 0.65 * ss(0.06, 0.94, k); return kind === 'kick' ? { over: LEAN + (-Math.PI * 2 - LEAN) * e, twist: Math.PI * ss(0.42, 0.95, k) } : { over: LEAN + (Math.PI * 2 - LEAN) * e, twist: 0 }; };
// yaw: the way you faced going up the wall
export const flipTurn = (out, kind, k, yaw) => { const t = turnAt(kind, k); return out.setFromAxisAngle(UP, yaw + t.twist).multiply(_a.setFromAxisAngle(X, t.over)); };
export const tucked = (k) => ss(0.08, 0.3, k) * (1 - ss(0.64, 0.9, k));

// laid over the clip that plays, on the VRM's normalized humanoid: knees to the chest, one a little behind the other, the back
// round, the left hand on the shin; the right, which may hold the sword, trails out of the way. k: 0..1 through it
export function flipPose(H, k) {
  const w = tucked(k), reach = ss(0, 0.12, k) * (1 - ss(0.12, 0.34, k)), open = ss(0.62, 0.86, k) * (1 - ss(0.94, 1, k)); if (w + reach + open < 0.01) return;
  const s = (H.getNormalizedBoneNode('leftLowerArm')?.position.x ?? 1) < 0 ? -1 : 1; // (which way this body faces: ledgePose.js)
  const toward = (bone, q, f) => { const n = H.getNormalizedBoneNode(bone); if (n && f > 0.001) n.quaternion.slerp(q, Math.min(1, f)); };
  const bend = (bone, x, f = w) => toward(bone, _q.setFromAxisAngle(X, x * s), f);
  const arm = (bone, side, o, y, z, f) => toward(bone, _q.setFromUnitVectors(_r.set(side * s, 0, 0), _d.set(side * s * o, y, z * s).normalize()), f);
  // off: both arms thrown up, the body long
  arm('leftUpperArm', 1, 0.35, 0.9, 0.35, reach); arm('rightUpperArm', -1, 0.45, 0.85, 0.2, reach); bend('spine', -0.14, reach);
  // round
  bend('leftUpperLeg', -2.15); bend('leftLowerLeg', 2.3); bend('rightUpperLeg', -1.75); bend('rightLowerLeg', 2.05); bend('leftFoot', 0.55); bend('rightFoot', 0.6);
  bend('spine', 0.42); bend('chest', 0.3); bend('neck', 0.28); bend('head', 0.18);
  arm('leftUpperArm', 1, 0.28, -0.5, 0.8, w); toward('leftLowerArm', _q.setFromAxisAngle(UP, -0.7), w); arm('rightUpperArm', -1, 0.95, -0.15, -0.5, w * 0.85);
  // and out: one foot ahead to land on, the arms wide
  bend('rightUpperLeg', -0.75, open * 0.8); bend('rightLowerLeg', 0.5, open * 0.8); bend('leftUpperLeg', 0.12, open * 0.8); bend('leftLowerLeg', 0.55, open * 0.8);
  arm('leftUpperArm', 1, 0.95, 0.1, 0.25, open * 0.7); arm('rightUpperArm', -1, 0.95, -0.05, -0.3, open * 0.7);
}

// the way through the air from one place to another over the edge between: up to `peak` and down, as what is thrown goes
export function sailAt(out, a, b, peak, k) {
  const up = Math.sqrt(Math.max(0.01, peak - a.y)), dn = Math.sqrt(Math.max(0.01, peak - b.y)), kp = up / (up + dn), f = ss(0.1, 1, k);
  const y = k < kp ? peak - up * up * ((kp - k) / kp) ** 2 : peak - dn * dn * ((k - kp) / (1 - kp)) ** 2;
  return out.set(a.x + (b.x - a.x) * f, y, a.z + (b.z - a.z) * f);
}
