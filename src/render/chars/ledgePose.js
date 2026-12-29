import * as THREE from 'three';

// OVER A LEDGE, on the VRM's normalized humanoid, laid over whatever clip plays (VrmChar.overlay): a hand planted on the
// edge, the lead knee driven up and over, the other leg after it. The left hand is the one that plants: the right may be
// holding the sword. k: 0..1 through the move; tuck: how high the knees come (a vault over a wall: 1, a step up: 0.75)
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _r = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function ledgePose(H, { k, tuck = 1 }) {
  const w = ss(0, 0.18, k) * (1 - ss(0.72, 1, k));
  if (w < 0.01) return;
  // which way this body faces: the left arm lies along +x where forward is +z (VRM 1), along -x where it is -z (VRM 0)
  const s = (H.getNormalizedBoneNode('leftLowerArm')?.position.x ?? 1) < 0 ? -1 : 1;
  const toward = (bone, q, f) => { const n = H.getNormalizedBoneNode(bone); if (n) n.quaternion.slerp(q, f); };
  // side: 1 the left, -1 the right; out, up, forward
  const arm = (bone, side, o, y, z, f) => toward(bone, _q.setFromUnitVectors(_r.set(side * s, 0, 0), _d.set(side * s * o, y, z * s).normalize()), f);
  const bend = (bone, x) => toward(bone, _q.setFromAxisAngle(X, x * s), w); // (above 0: forward and down)
  const over = ss(0.25, 0.8, k); // the planted hand goes from ahead of you to behind as you pass over it
  arm('leftUpperArm', 1, 0.3, mix(-0.55, -0.95, Math.sin(over * Math.PI)), mix(0.85, -0.55, over), w);
  toward('leftLowerArm', _q.setFromAxisAngle(Y, -0.25), w);
  arm('rightUpperArm', -1, 0.75, -0.6, mix(-0.35, 0.3, over), w * 0.6);
  const lead = Math.sin(ss(0, 0.75, k) * Math.PI), trail = Math.sin(ss(0.2, 1, k) * Math.PI); // the knees, one after the other
  bend('rightUpperLeg', -1.75 * lead * tuck); bend('rightLowerLeg', 1.7 * lead * tuck);
  bend('leftUpperLeg', -1.25 * trail * tuck + 0.35 * (1 - over)); bend('leftLowerLeg', 1.75 * trail * tuck);
  bend('spine', 0.32 * Math.sin(k * Math.PI)); bend('neck', -0.2 * Math.sin(k * Math.PI));
}
