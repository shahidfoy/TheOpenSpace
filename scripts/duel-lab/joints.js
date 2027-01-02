// HOW FAR A BODY IS BENT, joint by joint, as a person would feel it (degrees, and metres for the last two). What no one can do is over its LIMIT.
//   waist   the shoulders turned against the hips        bend    the chest leant over against the hips
//   neck    the face turned away from the chest          reachL/R  the upper arm drawn back behind the line of the shoulders
//   wristL/R  the hand bent against the forearm          rollL/R   the hand turned about the forearm, from how it lies at rest
//   ribsL/R  how deep the forearm is inside the body      jerk    the most any of the joints turned in one sixtieth of a second
import * as THREE from 'three';
export const LIMIT = { waist: 55, bend: 75, neck: 82, reachL: 62, reachR: 62, wristL: 78, wristR: 78, rollL: 105, rollR: 105, ribsL: 0.05, ribsR: 0.05, jerk: 60 };
const V = () => new THREE.Vector3(), deg = 180 / Math.PI, pos = (b, o) => o.setFromMatrixPosition(b.matrixWorld);
export class Joints {
  constructor(ch) {
    const H = ch.vrm.humanoid, n = (b) => H.getNormalizedBoneNode(b); this.b = Object.fromEntries(['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand', 'leftMiddleProximal', 'rightMiddleProximal'].map((k) => [k, n(k)]));
    this.face = n('leftUpperLeg').position.x < 0 ? -1 : 1; this.top = this.b.upperChest || this.b.chest || this.b.spine; this.was = new Map(); this.u = ch.baseHeight / 1.65;
  }
  read() {
    const b = this.b, o = {}, q = new THREE.Quaternion(); b.hips.updateWorldMatrix(true, true);
    const ll = pos(b.leftUpperLeg, V()), rl = pos(b.rightUpperLeg, V()), la = pos(b.leftUpperArm, V()), ra = pos(b.rightUpperArm, V()), hip = ll.clone().add(rl).multiplyScalar(0.5), neck = la.clone().add(ra).multiplyScalar(0.5);
    const hq = b.hips.getWorldQuaternion(new THREE.Quaternion()), cq = this.top.getWorldQuaternion(new THREE.Quaternion()), d = hq.clone().invert().multiply(cq), ax = V().set(0, 1, 0);
    o.waist = Math.abs(2 * Math.atan2(d.y, d.w)) * deg; if (o.waist > 180) o.waist = 360 - o.waist; o.bend = ax.clone().applyQuaternion(d).angleTo(ax) * deg;
    const f = V().set(0, 0, this.face).applyQuaternion(b.head.getWorldQuaternion(q)).applyQuaternion(cq.clone().invert()); o.neck = f.angleTo(V().set(0, 0, this.face)) * deg;
    const spine = neck.clone().sub(hip), sl = spine.length(), up = spine.clone().normalize(), fwd = V().set(0, 0, this.face).applyQuaternion(cq);
    for (const [s, k] of [['left', 'L'], ['right', 'R']]) {
      const A = pos(b[s + 'UpperArm'], V()), E = pos(b[s + 'LowerArm'], V()), W = pos(b[s + 'Hand'], V()), F = b[s + 'MiddleProximal'] ? pos(b[s + 'MiddleProximal'], V()) : W, arm = E.clone().sub(A).normalize(), fore = W.clone().sub(E).normalize();
      o['reach' + k] = Math.max(0, Math.asin(THREE.MathUtils.clamp(-arm.dot(fwd), -1, 1)) * deg); o['wrist' + k] = F === W ? 0 : F.clone().sub(W).normalize().angleTo(fore) * deg;
      const h = b[s + 'Hand'].quaternion, t = Math.abs(2 * Math.atan2(h.x, h.w)) * deg; o['roll' + k] = t > 180 ? 360 - t : t;
      let in_ = 0; for (let i = 0; i <= 8; i++) { const p = E.clone().lerp(W, i / 8), r = p.clone().sub(hip), y = r.dot(up); if (y < 0 || y > sl * 0.95) continue; r.addScaledVector(up, -y); in_ = Math.max(in_, 0.1 * this.u - r.length()); } o['ribs' + k] = in_;
    }
    let j = 0; for (const [k, n] of Object.entries(b)) { if (!n || k === 'hips' || /Hand|Proximal/.test(k)) continue; const w = this.was.get(k); if (w) { { const a = w.angleTo(n.quaternion) * deg; if (a > j) { j = a; this.jerked = k; } } w.copy(n.quaternion); } else this.was.set(k, n.quaternion.clone()); } o.jerk = j;
    return o;
  }
}
