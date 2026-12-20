import * as THREE from 'three';

// SWIMMING, procedurally, on the VRM's normalized humanoid (laid over the idle clip through VrmChar.onPose, like
// poses.js), so every character swims without extra animation files. Three strokes blended by how fast you go:
//  - treading water (still): upright, hands sculling in front at chest height, an eggbeater kick
//  - breaststroke (swimming): arms sweep out from overhead and pull in under the chest, then shoot forward again,
//    a frog kick between pulls, the head up to see
//  - front crawl (Shift): arms windmill alternately (the recovering arm out of the water over the back), a steady
//    flutter kick, the head turning to breathe every stroke
// The body's own tilt toward horizontal is the controller's (Parkour.animate); here the limbs. The character faces
// +Z with +X on its left; arms rest along ±X (T-pose).

const L = new THREE.Vector3(1, 0, 0), R = new THREE.Vector3(-1, 0, 0);
const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const TAU = Math.PI * 2;

// point a bone (resting along `rest`) along a weighted sum of directions (body space)
function aim(H, bone, rest, dirs) {
  const n = H.getNormalizedBoneNode(bone);
  if (!n) return;
  _d.set(0, 0, 0);
  for (const [w, v] of dirs) if (w > 1e-4) _d.addScaledVector(v, w);
  if (_d.lengthSq() < 1e-6) return;
  n.quaternion.setFromUnitVectors(rest, _d.normalize());
}
function rot(H, bone, x, y, z) {
  const n = H.getNormalizedBoneNode(bone);
  if (n) n.rotation.set(x, y, z);
}
// a closed path of directions, keyed over the cycle 0..1, sampled with smooth steps between keys
function path(keys, t, out) {
  t = ((t % 1) + 1) % 1;
  for (let i = 0; i < keys.length; i++) {
    const [ta, a] = keys[i], [tb0, b] = keys[(i + 1) % keys.length], tb = tb0 <= ta ? tb0 + 1 : tb0;
    if (t >= ta && t < tb) { let k = (t - ta) / (tb - ta); k = k * k * (3 - 2 * k); return out.set(a[0], a[1], a[2]).lerp(_f.set(b[0], b[1], b[2]), k).normalize(); }
  }
  return out.set(keys[0][1][0], keys[0][1][1], keys[0][1][2]).normalize();
}
// the left arm's breaststroke (body space: +Y up the spine, i.e. ahead when lying flat; +Z the belly side, i.e. down)
const BREAST = [[0.0, [0.12, 1, 0.25]], [0.3, [0.9, 0.55, 0.35]], [0.55, [0.45, -0.05, 0.95]], [0.7, [0.1, 0.35, 0.95]], [0.85, [0.08, 0.95, 0.4]]];
const mirror = (v) => _e.set(-v.x, v.y, v.z);
const _bl = new THREE.Vector3(), _cl = new THREE.Vector3(), _cr = new THREE.Vector3(), _tl = new THREE.Vector3(), _tr = new THREE.Vector3();

// s: { phase (cycles), move 0..1 (treading → swimming), crawl 0..1 (breaststroke → crawl) }
export function swimPose(H, s) {
  const wT = 1 - s.move, wB = s.move * (1 - s.crawl), wC = s.move * s.crawl, p = s.phase;
  // treading: hands sculling in and out in front of the chest, just under the surface
  const sc = Math.sin(p * TAU * 1.6);
  _tl.set(0.55 + 0.25 * sc, -0.45, 0.75);
  _tr.set(-(0.55 - 0.25 * sc), -0.45, 0.75);
  // breaststroke: both arms together
  path(BREAST, p, _bl);
  // crawl: windmill, the right arm half a cycle on (pull under the body, out of the water over the back)
  const a = p * TAU, b = a + Math.PI;
  _cl.set(0.18, Math.cos(a), Math.sin(a) * (Math.sin(a) > 0 ? 1 : 0.7));
  _cr.set(-0.18, Math.cos(b), Math.sin(b) * (Math.sin(b) > 0 ? 1 : 0.7));
  aim(H, 'leftUpperArm', L, [[wT, _tl], [wB, _bl], [wC, _cl]]);
  aim(H, 'rightUpperArm', R, [[wT, _tr], [wB, mirror(_bl).clone()], [wC, _cr]]);
  // elbows: soft in the scull, bent as the breaststroke pulls in, high (bent) on the crawl's recovery
  const bendB = Math.max(0, Math.sin(((p - 0.35) / 0.45) * Math.PI)) * ((p % 1) > 0.35 && (p % 1) < 0.8 ? 1 : 0);
  const recL = Math.max(0, -Math.sin(a)), recR = Math.max(0, -Math.sin(b));
  rot(H, 'leftLowerArm', 0, -(0.35 * wT + 1.1 * bendB * wB + 0.9 * recL * wC), 0);
  rot(H, 'rightLowerArm', 0, 0.35 * wT + 1.1 * bendB * wB + 0.9 * recR * wC, 0);
  rot(H, 'leftHand', 0, 0, 0.3 * sc * wT); rot(H, 'rightHand', 0, 0, 0.3 * sc * wT);
  // legs: an eggbeater (treading), a frog kick after each pull (breaststroke), a flutter (crawl)
  const egg = Math.sin(p * TAU * 1.2), kick = Math.max(0, Math.sin(((p - 0.55) % 1) * TAU)), fl = Math.sin(p * TAU * 3);
  const hipL = wT * (0.65 + 0.25 * egg) + wB * (0.15 + 0.85 * kick) + wC * (0.12 + 0.32 * fl);
  const hipR = wT * (0.65 - 0.25 * egg) + wB * (0.15 + 0.85 * kick) + wC * (0.12 - 0.32 * fl);
  const spread = wB * 0.45 * kick + wT * 0.25;
  rot(H, 'leftUpperLeg', hipL, 0, -spread); rot(H, 'rightUpperLeg', hipR, 0, spread);
  rot(H, 'leftLowerLeg', -(wT * (1.0 + 0.35 * egg) + wB * 1.5 * kick + wC * (0.2 + 0.15 * Math.max(0, fl))), 0, 0);
  rot(H, 'rightLowerLeg', -(wT * (1.0 - 0.35 * egg) + wB * 1.5 * kick + wC * (0.2 + 0.15 * Math.max(0, -fl))), 0, 0);
  rot(H, 'leftFoot', -0.5 * (wB + wC), 0, 0); rot(H, 'rightFoot', -0.5 * (wB + wC), 0, 0); // toes pointed
  // the body and head: flat for the strokes (the controller tilts the whole body); the head looks ahead in the
  // breaststroke, turns to breathe on the crawl
  rot(H, 'spine', -0.08 * wT + 0.05 * wB, 0.12 * Math.sin(a) * wC, 0);
  rot(H, 'chest', 0, 0.15 * Math.sin(a) * wC, 0);
  const breathe = Math.max(0, Math.sin(a - 0.6)) ** 2;
  rot(H, 'neck', 0.15 * wT + 0.75 * wB + 0.2 * wC, 0, 0);
  rot(H, 'head', 0.1 * wB, 0.9 * breathe * wC, 0);
}
