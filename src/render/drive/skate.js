import * as THREE from 'three';
import { setPose, clearPose } from '../chars/poses.js';
import { back, bodyOf, limb } from './ride.js';
import { deckAt } from './skateboard.js';

// SOMEBODY ON A SKATEBOARD, left foot forward: standing sideways over its two trucks with soft knees, looking where they go,
// leaning into the turn; and when you ask for speed, they turn to the front, the back foot comes down beside the board,
// pushes away behind and steps back on. Every limb is reached to where it has to be, so it holds for any build.
const FRONT = -0.185, REAR = 0.215, CYCLE = 1.12, REST = 0.3; // m: the feet along the board; s: a push, and the glide after it at least
const S01 = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
// where the back foot is in a push (u: 0 to 1), beside the board and along it, and how high its sole
export function pushFoot(u, out) {
  // (out to the side first, then forward: past the other foot, not through it. And back in only once it is behind it)
  const D = deckAt(0, REAR), G = 0.265, FROM = 0.02, TO = 0.52;
  if (u < 0.22) { const k = u / 0.22; return out.set(G * S01(k, 0, 0.62), D * (1 - S01(k, 0.35, 1)) + 0.05 * Math.sin(Math.PI * k), mix(REAR, FROM, S01(k, 0.3, 1))); }
  if (u < 0.56) { const k = (u - 0.22) / 0.34; return out.set(G, 0, mix(FROM, TO, k * (0.6 + 0.4 * k))); }
  const k = Math.min(1, (u - 0.56) / 0.38); return out.set(G * (1 - S01(k, 0.4, 0.96)), D * S01(k, 0, 0.6) + 0.13 * Math.sin(Math.PI * Math.pow(k, 0.8)), mix(TO, REAR, S01(k, 0, 0.75)));
}
export function skate(car, ch) {
  const root = ch.root, B = bodyOf(ch), carQ = new THREE.Quaternion(), rest = new THREE.Quaternion(), inner = new THREE.Quaternion(), rq = new THREE.Quaternion(), q = new THREE.Quaternion(), fq = new THREE.Quaternion();
  const foot = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), pole = new THREE.Vector3(), s3 = new THREE.Vector3(), leg = new THREE.Vector3(0, 0, B.f), hip = new THREE.Vector3();
  let u = -1, wait = 0, on = 0, turn = 0, crouch = 0, t = 0, air = 0, slide = 0;
  car.group.add(root); root.position.set(0, 0, 0); root.rotation.set(0, Math.PI / 2, 0); root.visible = true;
  setPose(ch, 'ride', (H, dt) => {
    const rig = car.rig; t += dt; if (car.show) rig?.animate?.(car, dt);
    const speed = car.show ? 0 : car.speed, ask = !car.show && (car.inThrottle || 0) > 0.05 && speed > -0.5 && speed < car.spec.vmax * (car.dash ? car.spec.dash[0] : 1) * 0.97 && !car.air && !car.grind;
    if (u >= 0) { u += dt / (CYCLE - 0.16 * Math.min(1, speed / 8) - (car.dash ? 0.26 : 0)); if (u >= 1 || car.air || car.grind) { u = -1; wait = REST; } } else { wait -= dt; if (ask && wait <= 0) u = 0; }
    const K = u < 0 ? 0 : S01(u, 0, 0.17) * (1 - S01(u, 0.66, 0.96)), ease = Math.min(1, dt * 9), st = THREE.MathUtils.clamp(car.show ? 0 : car.steer || 0, -0.5, 0.5);
    on += (K - on) * Math.min(1, dt * 16); turn += (st - turn) * ease; air += ((car.air ? 1 : 0) - air) * Math.min(1, dt * 7); slide += ((car.grind ? 1 : 0) - slide) * Math.min(1, dt * 8);
    crouch += (0.055 + Math.abs(turn) * 0.1 + air * 0.13 + slide * 0.11 + (car.inThrottle < -0.05 ? 0.07 : 0) + Math.min(0.045, Math.max(0, speed) * 0.004) - crouch) * Math.min(1, dt * 6);
    // turned to the side they stand to, or half way round to the front
    const face = mix(Math.PI / 2 + 0.22, Math.PI - 0.32, on); root.rotation.set(0, face, 0); root.position.set(0, 0, 0);
    car.group.updateWorldMatrix(true, false); car.group.matrixWorld.decompose(w, carQ, s3); const cs = s3.x;
    root.updateMatrix(); B.hips.parent.updateWorldMatrix(true, false); B.hips.parent.matrixWorld.decompose(w, rest, s3); const S = s3.x;
    root.matrixWorld.decompose(w, rq, s3); inner.copy(rq).invert().multiply(rest);
    // the hips: between the feet; in a push over the front one, and low enough for the other to reach the street
    const long = (B.thigh + B.shin) * S / cs, sole = B.ankle * S / cs, D = deckAt(0, FRONT); u < 0 ? foot.set(0, deckAt(0, REAR), REAR) : pushFoot(u, foot);
    const spread = (REAR - FRONT) / 2, stand = Math.sqrt((long * 0.985) ** 2 - spread * spread) + sole + D - crouch * (long / 0.8);
    const hz = mix(0.012, FRONT + 0.075, on), reach = Math.hypot(foot.x - 0.04, foot.z - hz), low = Math.min(long * 0.955 + sole + D, Math.sqrt(Math.max(0.09, (long * 0.992) ** 2 - reach * reach)) + sole + foot.y + 0.035);
    hip.set(mix(-0.035, 0.035, on), mix(stand, low, on) + Math.sin(t * 1.9) * 0.003, hz);
    back(B, mix(0.2 + crouch * 1.6, 0.34, on), 0, 0); B.hips.position.copy(B.home);
    // … looking ahead: the back takes some of the turn, the neck and head the rest
    const ahead = Math.PI - face - turn * 0.7, sp = B.n('spine'), chest = B.n('chest'); sp.rotation.y = ahead * 0.13; if (chest) chest.rotation.y = ahead * 0.13; B.n('neck').rotation.y = ahead * 0.3; B.n('head').rotation.y = ahead * 0.4;
    B.hips.updateWorldMatrix(true, true); v.setFromMatrixPosition(B.legs[0].up.matrixWorld).add(w.setFromMatrixPosition(B.legs[1].up.matrixWorld)).multiplyScalar(0.5);
    w.copy(hip).applyMatrix4(car.group.matrixWorld).sub(v).applyQuaternion(q.copy(carQ).invert()).divideScalar(cs); root.position.add(w); root.updateMatrix(); root.updateWorldMatrix(false, true);
    const deck = rig?.deck; deck?.updateWorldMatrix(true, false); let short = 0;
    for (const G of B.legs) {
      const rear = G.k > 0, push = rear && u >= 0, way = rear ? mix(Math.PI / 2 - 0.05, Math.PI - 0.1, on) : mix(Math.PI / 2 + 0.42, Math.PI - 0.42, on);
      // (the sole flat on the board, tilting with it; the heel lifts as the push runs out behind)
      const heel = push ? 0.75 * S01(u, 0.36, 0.56) * (1 - S01(u, 0.62, 0.86)) : 0;
      if (push) pushFoot(u, foot).applyMatrix4(car.group.matrixWorld); else { foot.set(0, 0, rear ? REAR : FRONT); foot.y = deckAt(0, foot.z); if (deck) foot.applyMatrix4(deck.matrixWorld); else foot.applyMatrix4(car.group.matrixWorld); }
      fq.copy(carQ).multiply(q.setFromAxisAngle(Y, way)).multiply(inner).multiply(q.setFromAxisAngle(X, B.f * heel));
      v.copy(B.ball); v.z *= mix(0.5, 1, heel); foot.sub(v.multiplyScalar(S).applyQuaternion(fq)); if (heel) foot.y += 0.012 * heel;
      pole.set(Math.sin(way) * 0.9, 0.25, Math.cos(way) * 0.9 + (rear ? 0.05 : -0.05) * (1 - on)).applyQuaternion(carQ);
      short = Math.max(short, limb(G.up, G.lo, G.end, foot, pole, leg, fq, rest, S)); if (G.toes) G.toes.rotation.set(-B.f * heel * 0.8, 0, 0);
    }
    // the arms hang loose and out to the sides, further as they turn or fly; they swing against the push
    const swing = on * Math.sin((u < 0 ? 0 : u) * Math.PI * 2 - 0.6), open = Math.min(0.75, Math.abs(turn) * 1.1 + air * 0.7 + slide * (0.62 + 0.12 * Math.sin(t * 5)) + Math.min(0.2, Math.abs(speed) * 0.018));
    for (const A of B.arms) { const k = -A.k, sw = A.k > 0 ? swing : -swing; A.up.rotation.set(0, -k * (0.24 + 0.42 * sw), k * (1.12 - open)); A.lo.rotation.set(0, -k * (0.5 + 0.25 * on), 0); A.end.rotation.set(0, 0, -k * 0.12); A.hand?.curl?.(0.3); }
    ch.leant = 0; ch.short = short;
  });
  return () => clearPose(ch);
}
