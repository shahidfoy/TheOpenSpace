import * as THREE from 'three';
import { setPose, clearPose } from '../chars/poses.js';
import { skate } from './skate.js';

// SOMEBODY ON A BIKE (or a jet ski): sitting on its seat, a hand closed round each grip, a foot on each peg, board or pedal,
// whoever they are and however long their arms and legs. Where the seat, grips and pegs are was measured on each model;
// the back leans as far as the arms need, and the limbs are bent to reach. All worked out each frame from where the
// parts are now, so the hands go with the bars as they turn and the feet go round with the cranks.

// seat: [height, z] of the saddle where you sit. grip: the middle of the right grip, and which way its bar runs outward.
// thick: the grip's radius. foot: where the ball of the right foot rests, and toe: how far the toes point down there. lean: how far the back may lean (least,
// most). slide: how far forward on the saddle short arms may move. bend: how straight the arms are (1: straight). knee: how far out the knees go. (Right side; the left is its mirror image. Front at -z)
export const FIT = {
  moped: { seat: [0.735, 0.17], grip: [0.272, 0.963, -0.262], bar: [0.09, -0.004, 0.036], thick: 0.016, foot: [0.115, 0.306, -0.17], toe: 0, lean: [0.02, 0.4], slide: 0.06, bend: 0.93, knee: 0.12 },
  motorbike: { seat: [0.825, 0.32], grip: [0.3, 0.842, -0.383], bar: [0.095, -0.03, 0.045], thick: 0.018, foot: [0.235, 0.396, 0.255], toe: 0.25, lean: [0.5, 1.16], slide: 0.13, bend: 0.93, knee: 0.5 },
  policebike: { seat: [0.805, 0.3], grip: [0.415, 1.147, -0.232], bar: [0.12, -0.025, 0.075], thick: 0.026, foot: [0.3, 0.277, -0.3], toe: -0.12, lean: [-0.02, 0.42], slide: 0.16, bend: 0.93, knee: 0.55 },
  bicycle: { pedals: true, lean: [0.5, 1.05], bend: 0.95, knee: 0.1, hood: true, grip: [0.199, 0.925, -0.437], bar: [0.05, -0.8, 0.55], tops: { grip: [0.135, 0.901, -0.308], bar: [0.1, 0, -0.008] }, hips: 0.075 },
  jetski: { seat: [0.8, 0.36], grip: [0.305, 0.985, -0.23], bar: [0.11, -0.01, 0.03], foot: [0.36, 0.17, -0.12], toe: 0, lean: [0.05, 0.55], slide: 0.16, bend: 0.92, knee: 0.35 },
};
export const rides = (type) => !!FIT[type] || type === 'skateboard';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _x = new THREE.Vector3();
const posOf = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
// the turn that takes a bone along `bone`, bending toward `ref`, to one along `dir` bending toward `side`
function aim(out, bone, ref, dir, side) {
  const basis = (m, d, r) => { _x.copy(r).addScaledVector(d, -r.dot(d)).normalize(); return m.makeBasis(d, _x, _w.crossVectors(d, _x)); };
  basis(_m, dir, side); basis(_m2, bone, ref); return out.setFromRotationMatrix(_m.multiply(_m2.transpose()));
}
const setWorldQ = (o, q) => { o.parent.matrixWorld.decompose(_s, _pq, _w); o.quaternion.copy(_pq.invert()).multiply(q); };

// Bends an arm or a leg so that its end is at `target` (world), its middle toward `pole`; the end is turned to `endQ`.
// ref: which way (in the rested body) the middle joint bends. All bones rest unturned (the normalized humanoid).
// → how far short it falls (0: it reaches)
export function limb(up, lo, end, target, pole, ref, endQ, rest, scale, twist = 0) {
  up.updateWorldMatrix(true, false); posOf(up, _a);
  const A = lo.position.length() * scale, B = end.position.length() * scale, far = _d.copy(target).sub(_a).length(), D = THREE.MathUtils.clamp(far, Math.abs(A - B) + 1e-3, (A + B) * 0.998);
  _d.normalize(); _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  const x = (A * A - B * B + D * D) / (2 * D), h = Math.sqrt(Math.max(0, A * A - x * x));
  _e.copy(_a).addScaledVector(_d, x).addScaledVector(_p, h);                 // the elbow or knee
  const wrist = _l.copy(_a).addScaledVector(_d, D).clone(), side = _p.clone(), r = _u.copy(ref).applyQuaternion(rest).clone();
  aim(_q, lo.position.clone().normalize().applyQuaternion(rest), r, _w.copy(_e).sub(_a).normalize().clone(), side); setWorldQ(up, _q.clone().multiply(rest));
  up.updateWorldMatrix(false, true);
  const bone = end.position.clone().normalize().applyQuaternion(rest), dir = wrist.sub(_e).normalize();
  // (the forearm takes its share of the hand's roll, so the wrist is not wrung)
  if (twist) { const h2 = r.clone().applyQuaternion(rest.clone().invert()).applyQuaternion(endQ); h2.addScaledVector(dir, -h2.dot(dir)); const s2 = side.clone().addScaledVector(dir, -side.dot(dir)); if (h2.lengthSq() > 1e-4) { const ang = Math.atan2(_w.crossVectors(s2, h2).dot(dir), s2.dot(h2)); side.copy(s2).applyAxisAngle(dir, ang * twist); } }
  aim(_q, bone, r, dir, side); setWorldQ(lo, _q.clone().multiply(rest)); lo.updateWorldMatrix(false, true);
  setWorldQ(end, endQ); end.updateWorldMatrix(false, true);
  return Math.max(0, far - D);
}

// how a body is made: its bones and lengths, in its own units (measured once, on the rested body)
export function bodyOf(ch) {
  const H = ch.vrm.humanoid, n = (b) => H.getNormalizedBoneNode(b), hips = n('hips'), rest = H.normalizedRestPose?.hips?.position, hipY = rest ? rest[1] : hips.position.y;
  const chain = (...b) => b.reduce((v, k) => { const o = n(k); return o ? v.add(o.position) : v; }, new THREE.Vector3());
  const leg = n('leftUpperLeg'), foot = n('leftFoot'), toes = n('leftToes'), toe = toes ? toes.position : new THREE.Vector3(0, -0.06, -0.12), f = Math.sign(toe.z) || 1; // f: +1 when the body faces +z in its own space
  const ankle = hipY + chain('leftUpperLeg', 'leftLowerLeg', 'leftFoot').y;
  return { H, n, f, hips, home: new THREE.Vector3(...(rest || hips.position.toArray())), ankle, thigh: n('leftLowerLeg').position.length(), shin: foot.position.length(), drop: -leg.position.y,
    ball: new THREE.Vector3(0, -ankle, toe.z), arm: n('leftLowerArm').position.length() + n('leftHand').position.length(), left: Math.sign(leg.position.x) || 1,
    legs: ['left', 'right'].map((s) => ({ s, k: s === 'right' ? 1 : -1, up: n(`${s}UpperLeg`), lo: n(`${s}LowerLeg`), end: n(`${s}Foot`), toes: n(`${s}Toes`) })),
    arms: ['left', 'right'].map((s) => ({ s, k: s === 'right' ? 1 : -1, up: n(`${s}UpperArm`), lo: n(`${s}LowerArm`), end: n(`${s}Hand`), hand: ch.hands?.[s] })) };
}

const SPINE = [['hips', 0.42], ['spine', 0.24], ['chest', 0.2], ['upperChest', 0.14]];
// the back leant forward by `lean`, `roll` to a side, the head kept up to look where you are going and turned by `look`
export function back(B, lean, roll = 0, look = 0) {
  const s = -B.f, has = B.n('upperChest');
  for (const [b, k] of SPINE) B.n(b)?.rotation.set(-s * lean * (k + (b === 'chest' && !has ? 0.14 : 0)), 0, roll * k * B.f);
  B.n('neck')?.rotation.set(s * lean * 0.42, look * 0.4, -roll * 0.4 * B.f); B.n('head')?.rotation.set(s * lean * 0.42, look * 0.6, -roll * 0.4 * B.f);
}

// → how to take them off again. The character's root is the car's child from now on
export function ride(car, ch) {
  if (car.type === 'skateboard') return skate(car, ch);
  const F = FIT[car.type], root = ch.root, B = bodyOf(ch); let lean = null, fitted = null, t = 0, look = 0, sway = 0;
  car.group.add(root); root.position.set(0, 0, 0); root.rotation.set(0, Math.PI, 0); root.visible = true;
  const carQ = new THREE.Quaternion(), rest = new THREE.Quaternion(), grip = new THREE.Vector3(), bar = new THREE.Vector3(), foot = new THREE.Vector3(), seat = new THREE.Vector3(), q = new THREE.Quaternion(), pole = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), hx = new THREE.Vector3(), ref = { leg: new THREE.Vector3(0, 0, B.f), arm: new THREE.Vector3(0, 0, -B.f) };
  const out = (o) => o.set(0, 0, 0);
  // the hips put where the seat is, with the back leant by L
  const sit = (L, roll, S) => {
    back(B, L, roll, look); B.hips.position.copy(B.home);
    root.position.set(0, 0, 0); root.updateMatrix(); B.hips.updateWorldMatrix(true, true);
    posOf(B.legs[0].up, v).add(posOf(B.legs[1].up, w)).multiplyScalar(0.5); w.copy(seat).sub(v);
    car.group.matrixWorld.decompose(_s, q, hx); root.position.copy(w.applyQuaternion(q.invert()).divideScalar(hx.x)); root.updateMatrix(); root.updateWorldMatrix(false, true);
  };
  if (car.rig?.grip) Object.assign(F, car.rig.grip); // (a model that says itself where its grips are)
  let slid = 0, hold = F; // (the brake hoods; the tops of the bars for arms too short for them)
  const handle = (k, frame) => { const u = car.rig?.bars?.position.y || 0, G = hold.grip, b = hold.bar; grip.set(k * G[0], G[1] + u * 0.955, G[2] + u * 0.295).applyMatrix4(frame); bar.set(k * b[0], b[1], b[2]).transformDirection(frame); };
  setPose(ch, 'ride', (H, dt) => {
    const rig = car.rig; t += dt; if (!rig && !F.seat) return; // (its saddle comes with its model)
    if (car.show) rig?.animate?.(car, dt);
    car.group.updateWorldMatrix(true, false); car.group.matrixWorld.decompose(_s, carQ, hx);
    B.hips.parent.updateWorldMatrix(true, false); B.hips.parent.matrixWorld.decompose(_s, rest, hx); const S = hx.x, cs = car.group.matrixWorld.getMaxScaleOnAxis();
    // the bike's own movement: its body dips and rolls on its springs, and what is bolted to it goes along
    let body = car.group.matrixWorld; if (rig?.body?.parent) { rig.body.updateWorldMatrix(true, false); body = _bm.copy(rig.body.matrixWorld).multiply(_bi); }
    if (F.pedals && rig?.post && fitted !== rig) { // the saddle is set to their legs: nearly straight with a pedal at its lowest
      const reach = (B.thigh + B.shin) * S / cs * 0.945, low = 0.272 - 0.165 * 0.956 + (-B.ball.y) * S / cs + 0.012, dz = 0.12; fitted = rig; lean = null;
      rig.post((low + Math.sqrt(Math.max(0, reach * reach - dz * dz)) - F.hips * S / cs - 0.272) / 0.955);
    }
    if (rig?.seat) { rig.seat.updateWorldMatrix(true, false); seat.set(0, 0, 0).applyMatrix4(rig.seat.matrixWorld); } else seat.set(0, F.seat[0], F.seat[1] - slid).applyMatrix4(body);
    seat.addScaledVector(v.copy(Y).applyQuaternion(carQ), (F.hips ?? 0.082) * S);
    const barsOf = rig?.turn; if (barsOf) barsOf.updateWorldMatrix(true, false);
    const frame = barsOf ? _fm.copy(barsOf.matrixWorld).multiply(barsOf.userData.zero) : body;
    ch.leant = lean;
    if (lean == null) { // how far they lean: until the arms reach the grips, a little bent
      const want = B.arm * S * F.bend, tries = F.tops ? [[F, 0], [F, 0.05], [F, 0.1], [F.tops, 0.05], [F.tops, 0.1]] : [0, 0.25, 0.5, 0.75, 1].map((k) => [F, 0, k * (F.slide || 0)]), from = seat.clone(), ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(carQ);
      for (const [h, up, on = 0] of tries) { hold = h; slid = on; seat.copy(from).addScaledVector(ahead, on * cs); rig?.stem?.(up); let best = 1e9; handle(1, frame);
      for (let i = 0; i <= 24; i++) { const L = F.lean[0] + (F.lean[1] - F.lean[0]) * (i / 24); sit(L, 0, S); const d = Math.abs(posOf(B.arms[1].up, v).distanceTo(grip) - want - 0.03 * S); if (d < best - 1e-4) { best = d; lean = L; } }
      if (best < 0.02) break; }
    }
    const turnIn = THREE.MathUtils.clamp(car.spec.boat ? (car.inSteer || 0) * 0.4 : car.steer || 0, -0.6, 0.6); look += (-turnIn * 0.7 - look) * Math.min(1, dt * 5);
    // (pushing hard on the pedals rocks the shoulders; an engine's rider only breathes)
    sway += ((F.pedals ? Math.min(1, Math.abs(rig?.rate || 0)) * 0.05 : 0) - sway) * Math.min(1, dt * 3);
    sit(lean + Math.sin(t * 1.7) * 0.008, Math.sin(rig?.angle || 0) * sway, S);
    // the feet
    for (const L of B.legs) {
      let toe = F.toe || 0;
      if (F.pedals && rig?.pedals) { const p = rig.pedals[L.s]; p.updateWorldMatrix(true, false); posOf(p, foot); const a = rig.angle + (L.k > 0 ? 0 : Math.PI); toe = 0.16 + 0.2 * Math.sin(a - 0.6); foot.addScaledVector(v.copy(Y).applyQuaternion(carQ), 0.01); }
      else foot.set(L.k * F.foot[0], F.foot[1], F.foot[2]).applyMatrix4(body);
      q.copy(rest).multiply(_q.setFromAxisAngle(X, B.f * toe)); // (toes down)
      foot.sub(v.copy(B.ball).multiplyScalar(S).applyQuaternion(q));
      pole.set(L.k * F.knee, 0.45, -1).applyQuaternion(carQ); limb(L.up, L.lo, L.end, foot, pole, ref.leg, q, rest, S);
      if (L.toes) out(L.toes.rotation);
    }
    // the hands: the palm over the grip, thumb inward, fingers forward over it and closed
    for (const A of B.arms) {
      if (!A.hand?.ok) continue; handle(A.k, frame);
      const inY = bar.negate(), fwd = v.copy(grip).sub(posOf(A.up, w)).normalize().multiplyScalar(0.55).add(w.set(0, hold.hood ? 0.1 : 0.12, -0.5).applyQuaternion(carQ));
      hx.copy(fwd).addScaledVector(inY, -fwd.dot(inY)).normalize(); q.setFromRotationMatrix(_m.makeBasis(hx, inY, w.crossVectors(hx, inY))).multiply(_q.copy(A.hand.q).invert());
      const r = (F.thick || 0.0165) / S - 0.007 * A.hand.size; // (what the fist closes on by itself is 7 mm round: a thicker grip pushes the palm off, and the fingers stay further open)
      grip.sub(w.copy(A.hand.centre).addScaledVector(A.hand.palm, r * 0.8).multiplyScalar(S).applyQuaternion(q));
      pole.set(A.k * 0.75, hold.hood ? -0.9 : -0.7, 0.25).applyQuaternion(carQ); ch.short = limb(A.up, A.lo, A.end, grip, pole, ref.arm, q, rest, S, 0.5);
      A.hand.curl(hold.hood ? 0.8 : THREE.MathUtils.clamp(1 - r * 22, 0.6, 1));
    }
  });
  return () => clearPose(ch);
}
const _bm = new THREE.Matrix4(), _fm = new THREE.Matrix4(), _bi = new THREE.Matrix4().makeTranslation(0, -0.55, 0);
