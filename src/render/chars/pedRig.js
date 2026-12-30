import * as THREE from 'three';

// HANDS THAT REACH AND HOLD, for the people in the street (npcVrm.js Figure). A pose here says where a hand is, which way its palm
// and its fingers point; the shoulder, elbow and wrist follow. Everything is on the normalized rig (every bone at rest unturned,
// arms out, palms down), in the wearer's own directions: o outward (to that hand's side), u up, f forward, in metres of a person
// with an arm of 48 cm from shoulder to wrist (REF): smaller people reach less far.
const REF = 0.48, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], PARTS = ['Proximal', 'Intermediate', 'Distal'], THUMB = ['Metacarpal', 'Proximal', 'Distal'];
// how far each joint of the fingers bends (first, second, last), a little more toward the little finger (lag), and the thumb: brought over the palm, bent, its tip bent
export const GRIPS = {
  relax: { f: [0.38, 0.56, 0.36], lag: 0.1, t: [0.72, 0.3, 0.3] },
  open: { f: [0.08, 0.14, 0.1], lag: 0.03, t: [0.05, 0, 0.05] },
  fist: { f: [1.25, 1.5, 1.0], lag: 0.03, t: [0.95, 0.5, 0.65] },
  loose: { f: [0.75, 1.0, 0.6], lag: 0.07, t: [0.55, 0.3, 0.3] },   // (running, a pocket)
  phone: { f: [0.42, 0.72, 0.62], lag: 0.1, t: [0.62, 0.3, 0.25] },  // round its back, the thumb over the screen
  ear: { f: [0.38, 0.62, 0.5], lag: 0.05, t: [0.55, 0.1, 0.1] },
  cup: { f: [0.62, 0.78, 0.5], lag: 0.03, t: [1.0, 0.1, 0.25] },
  point: { f: [1.25, 1.5, 1.0], lag: 0.03, t: [0.95, 0.5, 0.65], index: [0.04, 0.05, 0.05] },
};
const _S = V(), _E = V(), _d = V(), _p = V(), _n = V(), _x = V(), _y = V(), _z = V(), _W = V(), _u = V(), _l = V();
const _m = new THREE.Matrix4(), _qa = Q(), _qb = Q(), _qc = Q(), _qt = Q(), _par = Q(), _s = V();
const basis = (x, y, out) => { _x.copy(x).normalize(); _y.copy(y).addScaledVector(_x, -y.dot(_x)).normalize(); _z.crossVectors(_x, _y); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

export class PedRig {
  // node(name): the normalized bone; v1: a VRM 1.0 rig (it faces +Z; the older ones -Z)
  constructor(node, rig, v1) {
    this.node = node; this.rig = rig;
    const f = v1 ? 1 : -1;
    this.F = new THREE.Vector3(0, 0, f); this.U = new THREE.Vector3(0, 1, 0);
    this.side = {};
    for (const [side, sg] of [['left', 1], ['right', -1]]) {
      const O = new THREE.Vector3(sg * f, 0, 0), up = node(`${side}UpperArm`), lo = node(`${side}LowerArm`), ha = node(`${side}Hand`), k = node(`${side}MiddleProximal`);
      if (!up || !lo || !ha) continue;
      const A = { O, up, lo, ha, a: lo.position.length(), b: ha.position.length(), h: (k ? k.position.length() : 0.075) / 0.075, joints: [], centre: V(), q: Q() };
      A.arm0 = basis(O, this.F, Q()).invert();                      // upper arm and forearm: along the arm, and the way the elbow folds
      A.hand0 = basis(O, _p.set(0, -1, 0), Q()).invert();           // the hand: its fingers, and its palm
      const flex = V().crossVectors(O, _p.set(0, -1, 0)), over = V().crossVectors(this.F, _p.set(0, -1, 0)), td = V().copy(O).add(this.F).normalize(), tb = V().crossVectors(td, _p.set(0, -1, 0)).normalize();
      FINGERS.forEach((n, i) => PARTS.forEach((p, j) => { const b = node(`${side}${n}${p}`); if (b) A.joints.push({ b, i, j, ax: flex }); }));
      THUMB.forEach((p, j) => { const b = node(`${side}Thumb${p}`); if (b) A.joints.push({ b, i: 4, j, ax: j ? tb : over }); });
      this.side[side] = A;
    }
    this.ok = !!(this.side.left && this.side.right);
    if (this.ok) this.k = (this.side.right.a + this.side.right.b) / REF;
    this.mid = V(); this.eye = V(); this.headAt = V();
    this.legs = { left: node('leftUpperLeg'), right: node('rightUpperLeg') }; this.leg = { left: V(), right: V() };
    this.head = node('head'); this.neck = node('neck'); this.fwd = this.F;
  }
  // where shoulders and eyes are now (call once the legs, hips and spine are posed)
  measure() {
    this.rig.updateMatrixWorld(true);
    this.mid.setFromMatrixPosition(this.side.left.up.matrixWorld).add(_p.setFromMatrixPosition(this.side.right.up.matrixWorld)).multiplyScalar(0.5);
    if (this.head) this.headAt.setFromMatrixPosition(this.head.matrixWorld); else this.headAt.copy(this.mid).y += 0.16;
    for (const s of ['left', 'right']) if (this.legs[s]) this.leg[s].setFromMatrixPosition(this.legs[s].matrixWorld);
    this.eye.copy(this.headAt).addScaledVector(this.U, 0.07 * this.k).addScaledVector(this.F, 0.07 * this.k);
  }
  // a direction, or a place counted from between the shoulders
  dir(side, o, u, f, out = V()) { return out.set(0, 0, 0).addScaledVector(this.side[side].O, o).addScaledVector(this.U, u).addScaledVector(this.F, f); }
  at(side, o, u, f, out = V()) { return this.dir(side, o * this.k, u * this.k, f * this.k, out).add(this.mid); }

  // a place counted from the hip joint, or from the head
  hip(side, o, u, f, out = V()) { return this.dir(side, o * this.k, u * this.k, f * this.k, out).add(this.leg[side]); }
  face(side, o, u, f, out = V()) { return this.dir(side, o * this.k, u * this.k, f * this.k, out).add(this.headAt); }

  // the wrist to `wrist`, the fingers along `fingers`, the palm facing `palm`; the elbow toward `pole`. All in the rig's frame
  reach(side, wrist, fingers, palm, pole, w = 1) {
    const A = this.side[side];
    _S.setFromMatrixPosition(A.up.matrixWorld); _W.copy(wrist).sub(_S);
    const L = THREE.MathUtils.clamp(_W.length(), Math.abs(A.a - A.b) + 0.01, (A.a + A.b) * 0.995); _d.copy(_W).normalize();
    const c = THREE.MathUtils.clamp((A.a * A.a + L * L - A.b * A.b) / (2 * A.a * L), -1, 1);
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    _E.copy(_d).multiplyScalar(A.a * c).addScaledVector(_p, A.a * Math.sqrt(1 - c * c));   // the elbow, from the shoulder
    _u.copy(_E).normalize(); _l.copy(_d).multiplyScalar(L).sub(_E).normalize();             // along the upper arm, along the forearm
    _n.copy(_l).addScaledVector(_u, -_l.dot(_u)); if (_n.lengthSq() < 1e-6) _n.copy(this.F);
    basis(_u, _n, _qa).multiply(A.arm0);
    _n.copy(_u).multiplyScalar(-1).addScaledVector(_l, _u.dot(_l)); if (_n.lengthSq() < 1e-6) _n.copy(this.F);
    basis(_l, _n, _qb).multiply(A.arm0);
    basis(fingers, palm, _qc).multiply(A.hand0);
    // turning the palm is the forearm's work as much as the wrist's: more than half of the twist goes to it
    _qt.copy(_qb).invert().multiply(_qc); const s = _qt.x * A.O.x, tw = 2 * Math.atan2(s, _qt.w), t = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.6;
    _qb.multiply(_qt.setFromAxisAngle(A.O, t));
    A.up.parent.matrixWorld.decompose(_s, _par, _s);
    set(A.up, _par, _qa, w); set(A.lo, _qa, _qb, w); set(A.ha, _qb, _qc, w);
    A.q.copy(_qc); A.wrist = (A.wrist || V()).copy(_S).addScaledVector(_d, L);
  }
  // an arm that hangs: its palm in to the thigh, whatever the clip has the wrist do (w: how much of that)
  hang(side, w) {
    const A = this.side[side]; A.ha.quaternion.slerp(_qa.identity(), w);
    _qt.copy(A.lo.quaternion); const t = 2 * Math.atan2(_qt.x * A.O.x, _qt.w); A.lo.quaternion.multiply(_qa.setFromAxisAngle(A.O, -Math.atan2(Math.sin(t), Math.cos(t)) * w));
  }
  // the fingers as in GRIPS[name], blended toward another
  grip(side, name, k = 1, from = 'relax', wiggle = 0) {
    const G = GRIPS[name], R = GRIPS[from];
    for (const j of this.side[side].joints) {
      const of = (g) => (j.i === 4 ? g.t[j.j] : j.i === 0 && g.index ? g.index[j.j] : g.f[j.j] * (1 + g.lag * (j.i - 1)));
      j.b.quaternion.setFromAxisAngle(j.ax, of(R) + (of(G) - of(R)) * k + (j.i === 4 && j.j ? wiggle : 0));
    }
  }
  // the middle of the closed hand, in the rig's frame (what is carried hangs from there)
  fist(side, out) { const A = this.side[side]; A.ha.updateWorldMatrix(true, false); return out.set(0, -0.028 * A.h, 0).addScaledVector(A.O, 0.082 * A.h).applyMatrix4(A.ha.matrixWorld); }
  // the head to look down by pitch and to its left by yaw (radians, in the world, whatever the body leans)
  look(yaw, pitch, roll = 0, w = 1) {
    const N = this.neck, H = this.head; if (!H) return;
    const f = this.F.z; yaw += this.turn || 0; // (turn: to whoever they are with, or have noticed)
    for (const [b, k] of N ? [[N, 0.42], [H, 0.58]] : [[H, 1]]) { _qa.setFromEuler(_eu.set(f * pitch * k, yaw * k, f * roll * k, 'YXZ')); b.quaternion.slerp(_qa, w); }
  }
  // a phone held in this hand with its middle at C, its screen toward `to`. The hand comes at it from below, its fingers across the
  // back. out: the phone's own frame (x across, y up the screen, z out of the screen)
  // over: which way the fingers go across it (or, with nothing said, away from the holding hand's side)
  phone(side, C, to, out, { lean = 0.85, pole = null, long = null, wiggle = 0, grip = 'phone', over = null } = {}) {
    const A = this.side[side], h = A.h, n = V().subVectors(to, C).normalize(), y = (long ? long.clone() : V().copy(this.U)); y.addScaledVector(n, -y.dot(n)).normalize();
    const inn = V().crossVectors(y, n); if (over ? inn.dot(over) < 0 : inn.dot(A.O) > 0) inn.negate(); // (across the screen, away from the holding hand's side)
    const d = V().copy(y).multiplyScalar(Math.cos(lean)).addScaledVector(inn, Math.sin(lean));
    const wrist = V().copy(C).addScaledVector(d, -0.088 * h).addScaledVector(n, -0.026 * h).addScaledVector(y, -0.012 * h);
    this.reach(side, wrist, d, n, pole || this.dir(side, 0.35, -1, -0.25)); this.grip(side, grip, 1, 'relax', wiggle);
    if (out) out.makeBasis(V().crossVectors(y, n), y, n).setPosition(C);
  }
  // something upright in the fist (a cup, an umbrella's handle), its middle at C. ax: which way it stands; inward: how far the fingers point across the body
  upright(side, C, out, { ax = this.U, inward = 0.55, r = 0.036, grip = 'cup', pole = null } = {}) {
    const A = this.side[side], h = A.h, f = V().copy(this.F).multiplyScalar(Math.sqrt(1 - inward * inward)).addScaledVector(A.O, -inward); f.addScaledVector(ax, -f.dot(ax)).normalize();
    const p = V().crossVectors(f, ax); if (p.dot(A.O) > 0) p.negate(); // (the palm faces in)
    const wrist = V().copy(C).addScaledVector(f, -0.078 * h).addScaledVector(p, -(r + 0.012 * h));
    this.reach(side, wrist, f, p, pole || this.dir(side, 0.3, -1, -0.35)); this.grip(side, grip);
    if (out) { const z = V().copy(this.F).addScaledVector(ax, -this.F.dot(ax)).normalize(); out.makeBasis(V().crossVectors(ax, z), ax, z).setPosition(C); }
  }
}
const _eu = new THREE.Euler();
function set(b, parent, world, w) { _qt.copy(parent).invert().multiply(world); if (w >= 1) b.quaternion.copy(_qt); else b.quaternion.slerp(_qt, w); }
