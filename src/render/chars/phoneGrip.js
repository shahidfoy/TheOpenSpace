import * as THREE from 'three';

// HOW A HAND HOLDS A PHONE, worked out for each hand by itself (the player's, everyone's in the street). As people do it: the phone lies
// slantwise across the fingers, one long edge at the root of the thumb; the fingers go across its back and their tips come round the far
// edge; the thumb lies over the near edge onto the glass. Nothing goes through the phone: each finger is bent joint by joint until it
// lies on it, whatever the length of the fingers and the size of the hand.
export const PHONE = { w: 0.07, h: 0.146, d: 0.0095 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp } = THREE.MathUtils;
const NAMES = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'], FINGER = ['Proximal', 'Intermediate', 'Distal'], THUMB = ['Metacarpal', 'Proximal', 'Distal'];
const KNOWN = new Map(); // (hands of one make hold it alike: worked out once)
const _q = new THREE.Quaternion(), _p = V(), _e = V(), _r = V();

// node(name): the normalized bone (`${side}IndexProximal`…); dir, palm, axis: the hand's own directions at rest, in its frame: along the fingers,
// out of the palm, from the little finger to the index. lean: how far the phone's top tips from the fingers toward the thumb (rad).
// thumb: 'glass' over the screen, 'edge' along the side of it (at the ear). under: room left at its back for another hand's fingers.
// Gives back { at: the phone's frame in the hand's (y up the screen, z out of it), set(k): the fingers put there (k: from how they are now), k: the phone's size }
export function phoneGrip(node, side, { dir, palm, axis }, { lean = 0.95, thumb = 'glass', under = 0 } = {}) {
  const D = V().copy(dir).normalize(), N = V().copy(palm).addScaledVector(D, -palm.dot(D)).normalize(), A = V().copy(axis).addScaledVector(D, -axis.dot(D)).addScaledVector(N, -axis.dot(N)).normalize();
  const base = NAMES.map((f) => node(`${side}${f}${f === 'Thumb' ? 'Metacarpal' : 'Proximal'}`));
  if (base.some((b) => !b)) return null;
  const root = base.map((b) => b.position.clone()), size = clamp(root[0].distanceTo(root[3]) / 0.062, 0.8, 1.25), k = clamp(size, 0.88, 1.08), w = PHONE.w * k, h = PHONE.h * k, t = PHONE.d;
  const c = Math.cos(lean), s = Math.sin(lean), Y = V().addScaledVector(D, c).addScaledVector(A, s), E = V().addScaledVector(D, -s).addScaledVector(A, c), X = V().crossVectors(Y, N), sg = Math.sign(X.dot(E)); // (E: across it, to the thumb's side)
  // the back of it on the roots of the fingers, its near edge just behind them
  const mid = root.slice(0, 4).reduce((a, b) => a.add(b), V()).multiplyScalar(0.25), r0 = 0.0085 * size;
  const C = mid.clone().addScaledVector(N, r0 + 0.011 * size + t / 2 + under).addScaledVector(E, -(w / 2 - 0.012 * size)).addScaledVector(Y, 0.026 * k);
  // how far a point in the hand is from the phone (below 0: in it), and where it is on it
  const on = (p, o) => { _p.subVectors(p, C); return o.set(_p.dot(E), _p.dot(Y), _p.dot(N)); };
  const away = (o) => { const x = Math.abs(o.x) - w / 2, y = Math.abs(o.y) - h / 2, z = Math.abs(o.z) - t / 2; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)); };
  const joints = [], key = [side, lean, thumb, under, ...[D, N, A].flatMap((v) => v.toArray().map((x) => x.toFixed(2))), ...NAMES.flatMap((f) => (f === 'Thumb' ? THUMB : FINGER).flatMap((p) => node(`${side}${f}${p}`)?.position.toArray().map((x) => x.toFixed(4)) || '-'))].join();
  const known = KNOWN.get(key), found = known || [];
  NAMES.forEach((f, i) => {
    const T = i === 4, parts = (T ? THUMB : FINGER).map((p) => node(`${side}${f}${p}`));
    if (parts.some((p) => !p)) return;
    const L1 = parts[1].position.clone(), L2 = parts[2].position.clone(), L3 = L2.clone().multiplyScalar(T ? 0.85 : 0.8), line = L1.clone().normalize();
    const flex = V().crossVectors(T ? line : D, N).normalize(), over = V().crossVectors(A, N).normalize(), r = (T ? 0.0088 : i === 3 ? 0.0066 : 0.0076) * size;
    // a: the joints' angles. Fingers: [bend, bend, bend, sideways]; the thumb: [over the palm, in its plane, bend, bend]
    const turn = (a, j, q) => {
      if (T) return j === 0 ? q.setFromAxisAngle(over, a[0]).multiply(_q.setFromAxisAngle(N, a[1])) : q.setFromAxisAngle(flex, a[j + 1]);
      return j === 0 ? q.setFromAxisAngle(N, a[3]).multiply(_q.setFromAxisAngle(flex, a[0])) : q.setFromAxisAngle(flex, a[j]);
    };
    const q = [0, 1, 2].map(() => new THREE.Quaternion()), P = [root[i].clone(), V(), V(), V()], W = new THREE.Quaternion();
    const lay = (a) => { W.identity(); [L1, L2, L3].forEach((l, j) => { turn(a, j, q[j]); W.multiply(q[j]); P[j + 1].copy(l).applyQuaternion(W).add(P[j]); }); };
    // where the tip is to be: round the far edge as far along it as the finger lies; the thumb: on the glass near its own edge
    const aim = V();
    if (T) aim.set(thumb === 'edge' ? w / 2 + r : w / 2 - 0.02 * k, thumb === 'edge' ? 0.03 : 0.012, thumb === 'edge' ? 0 : t / 2 + r);
    else { on(root[i], aim); aim.y = clamp(aim.y + (w * c) / s * 0.8, -h / 2 + 0.008, h / 2 - 0.02); aim.x = -(w / 2 + r * 0.9); aim.z = thumb === 'edge' ? 0 : t / 2 + 0.001; }
    const lo = T ? [-0.3, -0.7, -0.25, -0.35] : [-0.15, 0.04, 0.03, -0.16], hi = T ? [1.3, 0.7, 0.9, 1.1] : [1.35, 1.7, 1.15, 0.16];
    const cost = (a) => {
      lay(a); let e = 0;
      for (let j = 0; j < 3; j++) for (let m = j ? 0 : 1; m <= 4; m++) {
        const g = away(on(_r.lerpVectors(P[j], P[j + 1], m / 4), _e)) - r * (j === 2 ? 0.92 : 1);
        if (g < 0) e += g * g * 90;
        // (in front of the glass only the last joint of a finger; and the finger along the back, not standing off it)
        else if (!T && j < 2) e += g * g * 0.5;
        if (!T && j < 2 && _e.z > t / 2 && Math.abs(_e.x) < w / 2) e += 0.01;
      }
      on(P[3], _e); e += _e.distanceToSquared(aim) * (T ? 1.6 : 1.2);
      e += T ? 2e-5 * (a[1] * a[1] + a[2] * a[2] + a[3] * a[3]) : 4e-5 * ((a[2] - a[1] * 0.62) ** 2 + 4 * a[3] * a[3] + 0.3 * (a[1] - a[0]) ** 2);
      return e;
    };
    let a = known?.[i] || null, best = Infinity;
    if (!a) for (const from of T ? [[0.5, 0, 0.1, 0.2], [0.9, 0.3, 0.2, 0.3], [0.2, -0.3, 0.3, 0.3]] : [[0.1, 0.4, 0.3, 0], [0.3, 0.9, 0.6, 0], [0, 1.2, 0.8, 0]]) {
      const b = from.slice(); let e = cost(b);
      for (let step = 0.3; step > 0.006; ) {
        let got = false;
        for (let d = 0; d < 4; d++) for (const u of [step, -step]) { const v = b[d]; b[d] = clamp(v + u, lo[d], hi[d]); const n = cost(b); if (n < e - 1e-12) { e = n; got = true; } else b[d] = v; }
        if (!got) step *= 0.55;
      }
      if (e < best) { best = e; a = b; }
    }
    found[i] = a; lay(a); parts.forEach((b, j) => joints.push({ b, q: q[j].clone(), tap: T && j > 0, flex }));
  });
  if (!known) KNOWN.set(key, found);
  const at = new THREE.Matrix4().makeBasis(X, Y, N).setPosition(C);
  // tap: the thumb moved a little (rad), writing
  const set = (m = 1, tap = 0) => { for (const j of joints) { _q.copy(j.q); if (tap && j.tap) _q.multiply(_qt.setFromAxisAngle(j.flex, -tap)); if (m >= 1) j.b.quaternion.copy(_q); else j.b.quaternion.slerp(_q, m); } };
  return { at, k, set, dir: D, palm: N, lean, sg };
}
const _qt = new THREE.Quaternion();
// the hand's turn that brings its phone to face along n with its top along y; the frame everything is in is the caller's
const _x = V(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
export function handFor(grip, C, n, y, q, wrist, z = 1) {
  _p.copy(y).addScaledVector(n, -y.dot(n)).normalize(); _x.crossVectors(_p, n);
  q.setFromRotationMatrix(_m.makeBasis(_x, _p, n)).multiply(_q.setFromRotationMatrix(_m2.extractRotation(grip.at)).invert());
  wrist.copy(C).sub(_r.setFromMatrixPosition(grip.at).multiplyScalar(z).applyQuaternion(q));
}
