import * as THREE from 'three';

// SITTING DOWN. A seat: { x, y, z, ry, h, half, arc, both, round, edge, text }: the middle of its edge-to-edge, the floor under it, the way you
// face, how high it is, how far to either side of the middle there is room, the radius it curves with (its middle in front),
// and whether you may face the other way too. edge: it is deep, and given by its front edge: you sit back in it as far as your
// thighs are long. You sit where you walked up to it, thighs level and feet on the floor whatever
// the length of your legs, and are up again as soon as you move.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = new THREE.Euler(), Q = new THREE.Quaternion(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (k) => k * k * (3 - 2 * k);

// the place on it nearest to p, off which nobody is sitting: { x, z, ry }
export function placeOn(s, p, taken = []) {
  if (s.round) { const a = Math.atan2(p.x - s.x, p.z - s.z); return { x: s.x + Math.sin(a) * s.round, z: s.z + Math.cos(a) * s.round, ry: a }; } // (a ring to sit on, facing out)
  const at = (u) => { if (!s.arc) return { x: s.x + Math.cos(s.ry) * u, z: s.z - Math.sin(s.ry) * u, ry: s.ry }; const a = u / s.arc, cx = s.x + Math.sin(s.ry) * s.arc, cz = s.z + Math.cos(s.ry) * s.arc, d = s.ry + Math.PI - a; return { x: cx + Math.sin(d) * s.arc, z: cz + Math.cos(d) * s.arc, ry: d - Math.PI }; };
  let best = null, bd = 1e9; const n = s.half ? 8 : 0; for (let i = -n; i <= n; i++) { const q = at(n ? (i / n) * s.half : 0), d = Math.hypot(q.x - p.x, q.z - p.z) + (taken.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < 0.5) ? 9 : 0); if (d < bd) { bd = d; best = q; } }
  if (s.both && (p.x - s.x) * Math.sin(s.ry) + (p.z - s.z) * Math.cos(s.ry) < 0) best.ry += Math.PI;
  return best;
}

export class Sitter {
  // from: where they stood, and stand again
  constructor(ch, seat, place, from, yaw, sword = null) {
    Object.assign(this, { sword, ch, seat, place, from: from.clone(), yaw0: yaw, k: 0, t: 0, up: false, was: ch.onPose }); const H = (this.H = ch.vrm.humanoid), b = (n) => H.getNormalizedBoneNode(n), y = (n) => b(n).getWorldPosition(V());
    ch.play('idle', { fade: 0.2 }); ch.root.updateMatrixWorld(true); const R = ch.root.getWorldPosition(V()), hip = y('leftUpperLeg'), knee = y('leftLowerLeg'), foot = y('leftFoot');
    this.rest = V().setFromMatrixPosition(b('hips').matrixWorld).y - R.y; this.thigh = hip.distanceTo(knee); this.shin = knee.distanceTo(foot); this.drop = this.rest - (hip.y - R.y);
    // (measured mid-stride they would come out short: the rest pose's own numbers, where the rig has them)
    const P = H.normalizedRestPose; if (P?.leftLowerLeg?.position && P?.leftFoot?.position) { const k = ch.root.getWorldScale(V()).y * (H.normalizedHumanBonesRoot?.getWorldScale(V()).y / ch.root.getWorldScale(V()).y || 1); this.thigh = V(...P.leftLowerLeg.position).length() * k; this.shin = V(...P.leftFoot.position).length() * k; }
    if (seat.edge) { const d = this.thigh - 0.045; this.place = { ...place, x: place.x - Math.sin(place.ry) * d, z: place.z - Math.cos(place.ry) * d }; } // (the knees just clear of it)
    this.sole = 0.085 * (ch.height / 1.6); this.flesh = 0.075 * (ch.height / 1.6);
    ch.onPose = (dt) => { this.was?.(dt); this.pose(); };
  }
  pose() {
    const k = sm(this.k), H = this.H, h = this.seat.h + this.flesh - this.sole, L = this.shin, over = Math.max(0, Math.min(0.9, (h - L) / this.thigh)), down = Math.asin(over), fwd = h < L ? Math.min(0.75, Math.acos(h / L)) : 0.06, up = Math.PI / 2 - down, t = this.t, sway = Math.sin(t * 0.5) * 0.02;
    const set = (n, x, y, z, w = 1) => { const b = H.getNormalizedBoneNode(n); if (b) b.quaternion.slerp(Q.setFromEuler(E.set(x, y, z)), k * w); };
    for (const [s, m] of [['left', 1], ['right', -1]]) {
      const swing = 0.035 * Math.sin(t * 0.37 + m); set(`${s}UpperLeg`, up, 0, -m * (0.15 + swing * 0.4)); set(`${s}LowerLeg`, -up + fwd + swing, 0, m * 0.1); set(`${s}Foot`, -fwd * 0.9 - swing, 0, 0);
    }
    set('spine', -0.03 + sway, 0, 0, 0.8); set('chest', -0.02, Math.sin(t * 0.23) * 0.03, 0, 0.6); set('neck', 0.03, Math.sin(t * 0.31) * 0.16, 0, 0.7); set('head', 0.02 + 0.04 * Math.sin(t * 0.21), Math.sin(t * 0.31) * 0.2, 0.03 * Math.sin(t * 0.27), 0.7);
    this.rest_(k, H);
  }
  // the hands lie on the thighs, palms down, or on the sword that lies across them: the arms are worked out from where the shoulders
  // and the knees have come to be, so they rest there on any body
  rest_(k, H) {
    if (k < 0.01) return; const node = (n) => H.getNormalizedBoneNode(n), rig = H.normalizedHumanBonesRoot; if (!rig) return; const u = this.ch.height / 1.6, at = (n) => { const b = node(n); b.updateWorldMatrix(true, false); return rig.worldToLocal(b.getWorldPosition(V())); }, inv = new THREE.Quaternion(), lap = this.seat.soft && this.sword && !this.sword.gone, mx = new THREE.Matrix4();
    rig.updateWorldMatrix(true, false); const g = rig.getWorldScale(V()).x, up = V(0, 1, 0);
    // (where the sword lies: a point of it and the way it runs)
    let so = null, sd = null; if (lap && this.sword.sitQ) { const M = this.sword.mount; M.updateWorldMatrix(true, false); so = rig.worldToLocal(M.getWorldPosition(V())); sd = rig.worldToLocal(M.localToWorld(V(0, 1, 0).applyQuaternion(this.sword.sitQ))).sub(so).normalize(); }
    for (const s of ['left', 'right']) {
      const [U, L, W] = ['UpperArm', 'LowerArm', 'Hand'].map((n) => node(s + n)); if (!U || !L || !W) continue; const o = Math.sign(L.position.x) || 1, left = s === 'left' ? o : -o, f = left, S = at(s + 'UpperArm'), hip = at(s + 'UpperLeg'), knee = at(s + 'LowerLeg'), a = L.position.length(), b = W.position.length();
      const th = knee.clone().sub(hip).normalize(), top = up.clone().addScaledVector(th, -th.y).normalize(), T = hip.clone().lerp(knee, lap ? 0.4 : 0.5).addScaledVector(top, ((lap ? 0.15 : 0.092) * u) / g).addScaledVector(V(o, 0, 0), ((lap ? 0.035 : 0.012) * u) / g);
      const palm = top.clone().addScaledVector(th, 0.16).normalize(), fin = th.clone().addScaledVector(V(-o, 0, 0), 0.2).normalize();
      // (over it from above: the palm on the scabbard, square to it, the fingers down its far side and round)
      if (so) { const mid = hip.clone().lerp(knee, 0.6), q = so.clone().addScaledVector(sd, mid.clone().sub(so).dot(sd) + (s === 'right' ? -0.03 : 0.03) * u / g); fin.set(0, 0, f).addScaledVector(sd, -sd.z * f).normalize(); palm.copy(up).addScaledVector(sd, -sd.y).normalize(); fin.addScaledVector(palm, -0.3).normalize(); palm.addScaledVector(fin, -palm.dot(fin)).normalize(); T.copy(q).addScaledVector(palm, (0.021 + (s === 'right' ? 0.027 : 0.013) * u) / g).addScaledVector(fin, -0.94 * Math.abs(node(s + 'MiddleProximal')?.position.x || (0.08 * u) / g) + (s === 'right' ? (0.006 * u) / g : 0)); /* (the right a little further over it) */ this.hold = q; }
      const d = T.clone().sub(S), l = Math.min(d.length(), (a + b) * 0.985); d.normalize(); const c = (a * a + l * l - b * b) / (2 * a * l), pole = V(o * 0.62, -0.25, -f * 0.75).addScaledVector(d, -V(o * 0.62, -0.25, -f * 0.75).dot(d)).normalize(), dU = d.clone().multiplyScalar(c).addScaledVector(pole, Math.sqrt(Math.max(0, 1 - c * c))), E1 = S.clone().addScaledVector(dU, a), dL = S.clone().addScaledVector(d, l).sub(E1).normalize();
      // (a bone's own frame at rest: the arm along x, bending forward: so its hinge is y)
      const z = dL.clone().addScaledVector(dU, -dL.dot(dU)).normalize().multiplyScalar(f), hinge = V().crossVectors(z, dU.clone().multiplyScalar(o)).normalize(), frame = (x, y) => { const zz = V().crossVectors(x, y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(mx.makeBasis(x, V().crossVectors(zz, x), zz)); };
      const wU = frame(dU.clone().multiplyScalar(o), hinge), wL = frame(dL.clone().multiplyScalar(o), hinge), wH = frame(fin.addScaledVector(palm, -fin.dot(palm)).normalize().multiplyScalar(o), palm);
      // (half the hand's turn is taken by the forearm, as it is in you)
      const rel = wL.clone().invert().multiply(wH), tw = new THREE.Quaternion(rel.x, 0, 0, rel.w).normalize(); wL.multiply(new THREE.Quaternion().slerp(tw, 0.55));
      const par = U.parent; par.updateWorldMatrix(true, false); const pq = rig.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(par.getWorldQuaternion(inv)).invert(); U.quaternion.slerp(pq.multiply(wU), k); L.quaternion.slerp(wU.clone().invert().multiply(wL), k); W.quaternion.slerp(wL.clone().invert().multiply(wH), k);
      if (so) { this.grip(node, s, o, f, k, this.hold.clone().sub(S.addScaledVector(d, l)).applyQuaternion(inv.copy(wH).invert()), sd.clone().applyQuaternion(inv), (s === 'right' ? 0.0275 : 0.0225) / g + ((s === 'right' ? 0.011 : 0.0075) * u) / g, /* (the right hand lies on the cord, which is thicker, and holds it loosely) */ (0.021 * u) / g, s === 'right' ? 1 : 0); continue; }
      const curl = 0.13; for (const [n, q] of [['Index', 0.8], ['Middle', 1], ['Ring', 1.1], ['Little', 1.25]]) for (const [j, w] of [['Proximal', 1], ['Intermediate', 1.1], ['Distal', 0.7]]) node(s + n + j)?.quaternion.slerp(Q.setFromEuler(E.set(0, j === 'Proximal' ? (n === 'Index' ? 1 : n === 'Little' ? -1 : 0) * 0.05 * o * f : 0, -o * curl * q * w)), k);
      for (const [j, y] of [['Metacarpal', 0.12], ['Proximal', 0.16], ['Distal', 0.1]]) node(s + 'Thumb' + j)?.quaternion.slerp(Q.setFromEuler(E.set(0, -o * f * y * 0.6, -o * y)), k);
    }
  }
  // a hand closes round what it holds: each joint of each finger bends until its bone comes up against it, so the fist is as tight
  // as the thing is thick, on any hand; the thumb lies down its near side. (A, d: a line through its middle, r: how thick, in the hand's own frame; loose: 1, the fingers only rest over it, a little apart)
  grip(node, s, o, f, k, A, d, r, tip, loose = 0) {
    const far = (p) => { const w = p.clone().sub(A); return w.addScaledVector(d, -w.dot(d)).length(); }, z = V(0, 0, 1), turn = new THREE.Quaternion();
    for (const n of ['Index', 'Middle', 'Ring', 'Little']) {
      const J = ['Proximal', 'Intermediate', 'Distal'].map((j) => node(s + n + j)); if (!J[0]) continue; const p = J[0].position.clone(); let bent = 0;
      J.forEach((b, i) => { if (!b) return; const len = J[i + 1]?.position.length() || tip, v = V(), most = [1.45, 1.75, 1.1][i]; let a = i ? 0 : -0.2; for (; a < most; a += 0.035) { v.set(o * len, 0, 0).applyQuaternion(turn.setFromAxisAngle(z, -o * (bent + a + 0.035))); if (Math.min(far(v.clone().multiplyScalar(0.55).add(p)), far(v.clone().add(p))) < r) break; }
        if (a > 0) a *= 1 - loose * [0.1, 0.3, 0.45][i]; bent += a; p.add(v.set(o * len, 0, 0).applyQuaternion(turn.setFromAxisAngle(z, -o * bent))); b.quaternion.slerp(Q.setFromAxisAngle(z, -o * a), k); if (loose && !i) b.quaternion.multiply(turn.setFromAxisAngle(V(0, 1, 0), { Index: 1, Middle: 0.25, Ring: -0.45, Little: -1.1 }[n] * 0.09 * -o * f * k)); });
    }
    const was = new THREE.Quaternion(), now = new THREE.Quaternion(), T = ['Metacarpal', 'Proximal', 'Distal'].map((j) => node(s + 'Thumb' + j)), way = loose ? [V(o * 0.5, -0.3, f * 0.8), V(o * 0.4, -0.42, f * 0.8), V(o * 0.5, -0.25, f * 0.8)] : [V(o * 0.6, -0.5, f * 0.6), V(o * 0.42, -0.5, f * 0.75), V(o * 0.55, -0.2, f * 0.8)]; // (loose: the thumb lies along by the first finger)
    T.forEach((b, i) => { if (!b) return; const rest = (T[i + 1] || b).position.clone().normalize(); now.setFromUnitVectors(rest, way[i].normalize()); b.quaternion.slerp(was.invert().multiply(now), k); was.copy(now); });
  }
  stand() { this.up = true; }
  // the body where it is by now, between standing and sitting
  put() {
    const k = sm(this.k), p = this.place, r = this.ch.root, s = this.seat;
    r.position.set(this.from.x + (p.x - this.from.x) * k, this.from.y + (s.y + s.h + this.flesh - this.rest + this.drop - this.from.y) * k, this.from.z + (p.z - this.from.z) * k); r.rotation.set(0, this.yaw0 + wrap(p.ry - this.yaw0) * sm(Math.min(1, this.k * 1.5)), 0);
  }
  // → true once they are on their feet
  update(dt) {
    this.t += dt; this.k = Math.max(0, Math.min(1, this.k + (this.up ? -dt / 0.32 : dt / 0.55))); const k = sm(this.k), s = this.seat; this.put();
    this.sword?.sitWith(k, !!s.soft, this.thigh); this.ch.update(dt); if (this.up && this.k <= 0) { this.ch.onPose = this.was || null; return true; } return false;
  }
}
// what the room asks: 'Sit down' at every seat, after everything else that can be done there
export function buildSeats(A, seats = []) { for (const s of seats) A.interact.unshift({ pos: V(s.x, s.y, s.z), r: 1.05 + (s.half || 0) * 0.7, text: s.text || 'Sit down', act: 'sit', arg: s }); }
