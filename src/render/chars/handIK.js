import * as THREE from 'three';

// Arm helpers shared by the VRM characters and the mech: a two-bone IK that puts a hand on a world-space point
// (the off hand on the sword's handle, the gun arm on its aim line), and the centre of a fist from its finger joints.

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _ba = new THREE.Vector3(), _bc = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3();
const _qu = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const _d1 = new THREE.Quaternion(), _d2 = new THREE.Quaternion(), _q = new THREE.Quaternion();
const _u0 = new THREE.Quaternion(), _l0 = new THREE.Quaternion(), _h0 = new THREE.Quaternion();
const _s = new THREE.Vector3();

const worldQ = (o, out) => { o.matrixWorld.decompose(_v, out, _s); return out; };

// Rotates `upper` and `lower` so `hand` lands on `target` (world). The elbow keeps bending in the plane it is
// already in (or toward `pole`, a world direction, when the arm is straight). The hand keeps its world orientation
// unless handQ (world) is given. weight blends from the animated pose. Bones must share uniform scale.
export function twoBoneIK(upper, lower, hand, target, weight = 1, { pole = null, handQ = null } = {}) {
  if (weight <= 0.001) return;
  upper.updateWorldMatrix(true, false); lower.updateWorldMatrix(true, false); hand.updateWorldMatrix(true, false);
  _a.setFromMatrixPosition(upper.matrixWorld); _b.setFromMatrixPosition(lower.matrixWorld); _c.setFromMatrixPosition(hand.matrixWorld);
  const lab = _a.distanceTo(_b), lcb = _b.distanceTo(_c);
  _t.copy(target).sub(_a);
  const lat = THREE.MathUtils.clamp(_t.length(), Math.abs(lab - lcb) * 1.02 + 1e-4, (lab + lcb) * 0.998);
  _t.normalize();
  _ba.copy(_a).sub(_b); _bc.copy(_c).sub(_b);
  const ang0 = _ba.angleTo(_bc);
  const ang1 = Math.acos(THREE.MathUtils.clamp((lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb), -1, 1));
  _n.crossVectors(_ba, _bc);
  if (_n.lengthSq() < 1e-8 * lab * lab * lcb * lcb) {
    if (pole) _n.crossVectors(_ba, pole); else _n.set(0, 1, 0).cross(_ba);
    if (_n.lengthSq() < 1e-10) _n.set(1, 0, 0);
  }
  _n.normalize();
  _d1.setFromAxisAngle(_n, ang1 - ang0);
  // the wrist after the elbow bend, then swing the whole arm onto the target line
  _v.copy(_bc).applyQuaternion(_d1).add(_b).sub(_a).normalize();
  _d2.setFromUnitVectors(_v, _t);
  worldQ(upper, _qu); worldQ(lower, _ql); worldQ(hand, _qh);
  _u0.copy(upper.quaternion); _l0.copy(lower.quaternion); _h0.copy(hand.quaternion);
  const through = (child, parentOldWorld, parentNewWorld, childNewWorld, out) => {
    // child's direct parent may sit below the driven bone (twist bones): carry the rest offset through
    worldQ(child.parent, _qp);
    _q.copy(parentOldWorld).invert().multiply(_qp);              // driven bone -> direct parent
    return out.copy(parentNewWorld).multiply(_q).invert().multiply(childNewWorld);
  };
  const nu = _d2.clone().multiply(_qu), nl = _d2.clone().multiply(_d1).multiply(_ql);
  const nh = handQ ? handQ.clone() : _qh.clone();
  // upper: local = parentWorld^-1 * newWorld
  worldQ(upper.parent, _qp);
  const lu = _qp.clone().invert().multiply(nu);
  const ll = through(lower, _qu, nu, nl, new THREE.Quaternion());
  const lh = through(hand, _ql, nl, nh, new THREE.Quaternion());
  upper.quaternion.copy(_u0).slerp(lu, weight);
  lower.quaternion.copy(_l0).slerp(ll, weight);
  hand.quaternion.copy(_h0).slerp(lh, weight);
  upper.updateWorldMatrix(false, true);
}

// An arm of a VRM humanoid put together as an arm is, whatever the clip had it do: the elbow toward `pole` (a world direction), its
// hinge square to the bend, and a hand that has to be turned over turned by the forearm first (half of it, as far as one goes) and
// by the wrist only as far as a wrist goes. What neither can do is left out: the hand is then not quite as asked (handQ, world), but
// it is still a hand. face: which way the model looks along its own bones (+1 or -1). The bones must have the rest pose at identity.
// keep: an object of the caller's, one an arm, which remembers from one picture to the next.
const TURN = 1.25, WRIST = 1.0, _m4 = new THREE.Matrix4(), _f = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(), _x1 = new THREE.Vector3(), _y1 = new THREE.Vector3(), _z1 = new THREE.Vector3(), _mb = new THREE.Matrix4();
const frame = (a, n, m) => m.makeBasis(a, n, _z1.crossVectors(a, n));
export function setArm(up, lo, hd, target, handQ, pole, face, weight = 1, keep = null) {
  if (weight <= 0.001) return;
  for (const b of [up, lo, hd]) b.updateWorldMatrix(true, false);
  _a.setFromMatrixPosition(up.matrixWorld); const A = _b.setFromMatrixPosition(lo.matrixWorld).distanceTo(_a), B = _c.setFromMatrixPosition(hd.matrixWorld).distanceTo(_b);
  _t.copy(target).sub(_a); const d = THREE.MathUtils.clamp(_t.length(), Math.abs(A - B) * 1.05 + 1e-4, (A + B) * 0.985); _t.normalize();
  // the elbow: on the circle both bones leave it, where the pole points
  _n.copy(pole).addScaledVector(_t, -pole.dot(_t)); if (_n.lengthSq() < 1e-6) _n.set(_t.y, -_t.x, 0.01); _n.normalize();
  const x = (A * A + d * d - B * B) / (2 * d), h = Math.sqrt(Math.max(0, A * A - x * x));
  _e.copy(_t).multiplyScalar(x).addScaledVector(_n, h); _w.copy(_t).multiplyScalar(d).sub(_e).normalize(); _e.normalize();
  const bend = _f.crossVectors(_e, _w).normalize(); // (the hinge)
  // the same three, on the body at rest: along the bone, and the hinge an elbow has there (it bends forward)
  const rest = (child, out) => { _x1.copy(child.position).normalize(); _y1.set(0, 0, face).cross(_x1).negate().normalize(); return out.setFromRotationMatrix(frame(_x1, _y1, _mb)).invert(); };
  const nu = _qu.setFromRotationMatrix(frame(_e, bend, _m4)).multiply(rest(lo, _q)), nl = _ql.setFromRotationMatrix(frame(_w, bend, _m4)).multiply(rest(hd, _q));
  // the hand: how far it is turned about the forearm, and how far bent
  _qh.copy(nl).invert().multiply(handQ); if (_qh.w < 0) _qh.set(-_qh.x, -_qh.y, -_qh.z, -_qh.w);
  _x1.copy(hd.position).normalize(); const s = _x1.x * _qh.x + _x1.y * _qh.y + _x1.z * _qh.z, turn = 2 * Math.atan2(s, _qh.w), t0 = Math.atan2(Math.sin(turn), Math.cos(turn)); let t = t0;
  if (keep) { if (keep.t != null && Math.abs(t - keep.t) > Math.PI) { const o = t - Math.sign(t) * Math.PI * 2; if (Math.abs(o) < Math.PI + 0.7) t = o; } keep.t = t; } // (half round is as far one way as the other: it stays on the side it was on)
  _d1.setFromAxisAngle(_x1, t0); _d2.copy(_qh).multiply(_q.copy(_d1).invert()); if (_d2.w < 0) _d2.set(-_d2.x, -_d2.y, -_d2.z, -_d2.w); // (bent after turned)
  const a = 2 * Math.acos(Math.min(1, _d2.w)); if (a > WRIST) _d2.slerp(_q.identity(), 1 - WRIST / a);
  const arm = THREE.MathUtils.clamp(t * 0.5, -TURN, TURN), wrist = THREE.MathUtils.clamp(t - arm, -TURN * 0.8, TURN * 0.8);
  _d1.setFromAxisAngle(_x1, arm); nl.multiply(_d1); _qh.copy(_d1).invert().multiply(_d2).multiply(_d1).multiply(_q.setFromAxisAngle(_x1, wrist));
  worldQ(up.parent, _qp); up.quaternion.slerp(_l0.copy(_qp).invert().multiply(nu), weight); lo.quaternion.slerp(_u0.copy(nu).invert().multiply(nl), weight); hd.quaternion.slerp(_qh, weight);
  up.updateWorldMatrix(false, true);
}

// ---------------- hands of a VRM humanoid ----------------
// Measured once on the rest pose (T-pose, palms down), in the hand bone's own frame: where a handle sits in the fist
// (under the first finger bones, along the knuckle row), which way it runs, and finger poses that close around it.
// The katana pack and the Mixamo clips leave the fingers open, so the grip is posed here.
// A thumb is different on every model (how long, which way it stands out), so its grip is not a set of angles: it is found, once a hand,
// by bending its three joints until the tip lies where it should, no part of it in the handle and nothing bent further than a thumb goes.
// p: its joints at rest (hand frame); to: where the tip goes; C, A: the handle's middle and the way it runs; r: how far to keep from that
const thumbs = new Map();
function thumbTo(p, hinge, to, C, A, r, size) {
  const V3 = () => new THREE.Vector3(), key = [...p, hinge, to, C, A].flatMap((v) => v.toArray().map((x) => x.toFixed(4))).join(); if (thumbs.has(key)) return thumbs.get(key);
  const d01 = p[1].clone().sub(p[0]), d12 = p[2].clone().sub(p[1]), d23 = d12.clone().multiplyScalar(0.85), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), h = new THREE.Quaternion(), ax = V3(), J = [V3(), V3(), V3(), V3()], w = V3();
  const at = (u) => { const a = Math.hypot(u[0], u[1], u[2]); q0.setFromAxisAngle(ax.set(u[0], u[1], u[2]).divideScalar(a || 1), a); J[0].copy(p[1]).sub(p[0]).applyQuaternion(q0).add(p[0]); q1.copy(q0).multiply(h.setFromAxisAngle(hinge, u[3])); J[1].copy(d12).applyQuaternion(q1).add(J[0]); q2.copy(q1).multiply(h.setFromAxisAngle(hinge, u[4])); J[2].copy(d23).applyQuaternion(q2).add(J[1]); J[3].copy(J[1]).lerp(J[2], 0.5); return a; };
  const cost = (u) => { const a = at(u); let e = (J[2].distanceTo(to) / size) ** 2 * 9000 + Math.max(0, a - 0.95) ** 2 * 9 + a * a * 0.12 + (u[3] - 0.45) ** 2 * 0.25 + (u[4] - 0.5) ** 2 * 0.25; for (let i = 3; i < 5; i++) e += Math.max(0, -u[i]) ** 2 * 30 + Math.max(0, u[i] - 1.25) ** 2 * 30; for (const j of J) { w.copy(j).sub(C); const near = Math.sqrt(Math.max(0, w.lengthSq() - w.dot(A) ** 2)) / size; if (near < r) e += (r - near) ** 2 * 60000; } return e; };
  let best = null, be = 1e9;
  for (const s of [[0, 0, 0], [0.5, 0, 0], [-0.5, 0, 0], [0, 0.5, 0], [0, -0.5, 0], [0, 0, 0.5], [0, 0, -0.5]]) { const u = [...s, 0.4, 0.4]; let e = cost(u), k = 0.3; for (let n = 0; n < 60 && k > 0.004; n++) { let on = false; for (let i = 0; i < 5; i++) for (const d of [k, -k]) { u[i] += d; const x = cost(u); if (x < e) { e = x; on = true; } else u[i] -= d; } if (!on) k *= 0.5; } if (e < be) { be = e; best = u; } }
  at(best); const out = [q0.clone(), new THREE.Quaternion().setFromAxisAngle(hinge, best[3]), new THREE.Quaternion().setFromAxisAngle(hinge, best[4])]; if (thumbs.size > 60) thumbs.clear(); thumbs.set(key, out); return out;
}
const GRIP = [1.2, 1.5, 1.05], RELAX = [0.28, 0.42, 0.3], PULL = [0.5, 0.78, 0.42], THUMB = [1.15, 0.55, 0.6], WRAP = [0.42, 1.25, 0.95], WRAP_THUMB = [1.2, 0.5, 0.5];
const STRAIGHT = new THREE.Quaternion(), PINCH = { Index: 0.5, Middle: 0.66, Ring: 0.82, Little: 0.9, Thumb: 0.85 };
export class Hand {
  // node(b): the normalized bone for a humanoid bone name; root: the VRM scene; side: 'left' | 'right'
  constructor(node, root, side) {
    this.hand = node(`${side}Hand`);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.hand.matrixWorld).invert();
    const P = (b) => { const n = node(b); return n ? new THREE.Vector3().setFromMatrixPosition(n.matrixWorld).applyMatrix4(inv) : null; };
    const K = ['Index', 'Middle', 'Ring', 'Little'].map((f) => P(`${side}${f}Proximal`));
    this.ok = K.every(Boolean);
    if (!this.ok) return;
    // rest directions in the hand frame; the palm faces down in the T-pose
    const hq = new THREE.Quaternion(); this.hand.matrixWorld.decompose(_v, hq, _s);
    const rq = new THREE.Quaternion(); root.matrixWorld.decompose(_v, rq, _s);
    this.palm = new THREE.Vector3(0, -1, 0).applyQuaternion(rq).applyQuaternion(hq.clone().invert()).normalize();
    this.axis = K[0].clone().sub(K[3]).normalize();                       // knuckle row, little -> index
    this.width = K[0].distanceTo(K[3]);
    const kn = K.reduce((a, k) => a.add(k), new THREE.Vector3()).multiplyScalar(0.25);
    this.dir = kn.clone().addScaledVector(this.axis, -kn.dot(this.axis)).normalize();   // toward the fingers
    const hs = this.width / 0.067;                                        // hand size against the pack's mannequin
    this.size = hs;
    this.centre = kn.clone().addScaledVector(this.dir, 0.012 * hs).addScaledVector(this.palm, 0.027 * hs);
    // a held object's frame in the hand: +Y along the knuckle row out of the thumb side, +X toward the knuckles
    const X = this.dir.clone().addScaledVector(this.axis, -this.dir.dot(this.axis)).normalize();
    this.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, this.axis, new THREE.Vector3().crossVectors(X, this.axis)));
    // finger joints: flex about (bone direction x palm normal), measured in each joint's parent frame at rest
    this.joints = []; let around = null, along = null;
    const tp = ['Metacarpal', 'Proximal', 'Distal'].map((f) => P(`${side}Thumb${f}`));
    if (tp.every(Boolean)) {
      const on = (d, a, n) => this.centre.clone().addScaledVector(this.dir, d * hs).addScaledVector(this.axis, a * this.width).addScaledVector(this.palm, n * hs), way = tp[2].clone().sub(tp[1]).normalize(), hinge = new THREE.Vector3().crossVectors(way, this.palm).normalize();
      // round a handle the tip comes to lie on the fingers that are already there; on a pistol it lies forward along its side
      around = thumbTo(tp, hinge, on(0.006, -0.02, 0.034), this.centre, this.axis, 0.022, hs); along = thumbTo(tp, hinge, on(0.026, 0.62, 0.023), this.centre, this.axis, 0.022, hs);
    }
    for (const f of ['Index', 'Middle', 'Ring', 'Little', 'Thumb']) {
      const parts = f === 'Thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'];
      let lastAxis = null;
      parts.forEach((part, i) => {
        const n = node(`${side}${f}${part}`), c = node(`${side}${f}${parts[i + 1]}`);
        if (!n) return;
        let ax = lastAxis;
        if (c) {
          const d = P(`${side}${f}${parts[i + 1]}`).sub(P(`${side}${f}${part}`)).normalize();
          ax = new THREE.Vector3().crossVectors(d, this.palm).normalize();
          // the thumb swings from beside the index finger down under the handle, closing the loop from below
          if (f === 'Thumb' && i === 0) ax = new THREE.Vector3().crossVectors(this.axis, this.palm).normalize();
          lastAxis = ax;
        }
        if (!ax) return;
        const grip = f === 'Thumb' ? THUMB[i] : GRIP[i] * (f === 'Little' ? 1.06 : f === 'Index' ? 0.94 : 1);
        const relax = f === 'Thumb' ? [0.15, 0.1, 0.15][i] : RELAX[i] * (f === 'Little' ? 1.3 : f === 'Index' ? 0.8 : 1);
        this.joints.push({ n, f, thumb: f === 'Thumb' ? i : -1, i, ax, grip: f === 'Thumb' && around ? around[i] : new THREE.Quaternion().setFromAxisAngle(ax, grip), pull: f === 'Thumb' && along ? along[i] : new THREE.Quaternion().setFromAxisAngle(ax, f === 'Index' ? PULL[i] : grip), relax: new THREE.Quaternion().setFromAxisAngle(ax, relax) });
      });
    }
  }
  // two fingers raised, the others folded under the thumb (k: how much of it, from relaxed)
  sign(k) { for (const j of this.joints) { const up = j.f === 'Index' || j.f === 'Middle'; j.n.quaternion.copy(j.relax); if (up) j.n.quaternion.slerp(STRAIGHT, k * 0.9); else j.n.quaternion.slerp(j.grip, k * 0.95); } }
  // a fan at its rivet: the thumb on one face of it, the fingers on the other, the lower ones closed under it
  pinch() { for (const j of this.joints) j.n.quaternion.copy(j.relax).slerp(j.grip, PINCH[j.f]); }
  // k: 0 relaxed .. 1 closed around a handle
  curl(k) { for (const j of this.joints) j.n.quaternion.copy(j.relax).slerp(j.grip, k); }
  // a pistol in it: the first finger through the guard (k: how far it is pulled), the thumb along the frame
  trigger(k = 0) { for (const j of this.joints) { j.n.quaternion.copy(j.pull); if (k > 0 && j.f === 'Index') j.n.quaternion.slerp(j.grip, k * 0.4); } }
  // a hand resting round the handle of a sheathed sword: the fingers down over the outside of it and under, the thumb over the top
  wrap(k) {
    // (the thumb swings over to the palm's side, and from there round the handle to meet them)
    const round = _n.crossVectors(this.palm, this.dir).normalize(), over = this.joints.find((j) => j.thumb === 0);
    if (over) _u0.setFromAxisAngle(over.ax, WRAP_THUMB[0]); else _u0.identity();
    _ba.copy(round).applyQuaternion(_l0.copy(_u0).invert());
    for (const j of this.joints) {
      if (j.thumb < 0) _q.setFromAxisAngle(j.ax, WRAP[j.i]); else if (j.thumb === 0) _q.setFromAxisAngle(round, 0.3).multiply(_u0); else _q.setFromAxisAngle(_ba, WRAP_THUMB[j.i]);
      j.n.quaternion.slerp(_q, k);
    }
  }
}
