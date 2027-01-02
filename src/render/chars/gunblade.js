import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { setArm } from './handIK.js';
import { RAGE_COLOR, shotgun } from './bladeKit.js';

// SWORD AND PISTOL AT ONCE: how the Duelist fights. The sword is in the right hand and the pistol in the left, always, whichever
// of the two is the weapon just then. The cuts are the katana pack's (katana.js); the left arm is led from here, over the clip:
// where the hand is, which way the barrel looks, how it is turned. Every cut has shots of its own, timed to the swing.
//
//   the line (attack, attack …)
//     1 Opening Word   a cut across, and a shot from under the sword arm as it passes
//     2 Second Opinion back across, and two shots, one over the other
//     3 Full Circle    a turn with the blade out, a shot for each of three foes on the way round
//     4 Fine Print     a thrust, and a shot along the blade
//     5 Last Word      two great cuts, the pistol turned once about the finger, and a blast that pushes you back
//   a pause after the second or the third, and then attack: the other line
//     1 Waltz          a turning step with the sword held out of the way, four shots
//     2 Counterpoint   cut, shot, cut, shot
//     3 Encore         both edges at once, and a blast
//   on guard         the pistol is put away: both hands on the sword
//   running          a cut in passing and a shot behind the back, without looking
//   upward           a rising cut, two shots after whoever it lifts
//   in the air       cut and shot, cut and shot, and a turn that rains six
//   frenzied         the whirlwind shoots too, at whoever is out of the blade's reach
//
// A shot: { at: when, in parts of the swing (0 its start, 1 its end; more: after it), pose, far: not the one being cut but another,
//   blast: a handful at once, and it throws whoever it hits }. They cost no ammunition.
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = THREE.MathUtils.clamp;
const SHOT = { dmg: 3, blast: 3.2, range: 26, far: 15, lead: 0.17, hold: 0.16 };
// where the left hand is, from its shoulder (forward, left, up; 1: an arm's length); dir: where the barrel looks when it looks at
// nobody; roll: the gun turned over on its side; aim: how far the hand goes out along the line to who is shot at
export const POSES = {
  low: { at: [0.22, 0.36, -0.82], dir: [0.62, 0.1, -0.78], roll: 0 },
  trail: { at: [-0.3, 0.28, -0.74], dir: [-0.35, 0.15, -0.9], roll: 0 },
  ready: { at: [0.34, -0.06, 0.16], dir: [0.3, -0.05, 0.95], roll: 0 },            // by the face, its barrel to the sky
  aim: { at: [0, 0, 0], dir: [1, 0, 0], roll: 0.12, aim: 0.93 },
  flat: { at: [0, 0, 0.06], dir: [1, 0, 0], roll: 1.45, aim: 0.9 },                // on its side
  under: { at: [0.1, -0.55, -0.26], dir: [1, 0, 0], roll: 0.75, aim: 0.55 },       // from under the sword arm
  close: { at: [0.08, -0.3, -0.24], dir: [1, 0, 0], roll: 0.3, aim: 0.4 },         // in against the ribs
  wide: { at: [0, 0.1, 0.02], dir: [0.1, 1, 0.05], roll: 0.5, aim: 0.95 },
  back: { at: [-0.22, 0.2, -0.4], dir: [-0.8, 0.6, 0.02], roll: 0.9, aim: 0.5 },   // out at the side and behind, without looking
};

// span: one stretch of a clip as a move; chain: a clip's hits one after another (katana.js)
export function gunblade(meta, rm, B, span, chain) {
  const one = (clip, a, b, o, extra) => span(meta, rm, clip, a, b, { ...o, speed: (o.speed || 1) * B.speed, extra }), first = chain(meta, rm, 'k_combo1', { speed: 1.2 * B.speed, minPeak: 25, gap: 0.09, limit: 5, base: { dmg: 12 }, last: {} });
  const S = (mv, name, ...shots) => Object.assign(mv, { name, shots });
  return {
    ground: [
      S(first[0], 'Opening Word', { at: 1.05, pose: 'under' }),
      S(first[1], 'Second Opinion', { at: 0.95, pose: 'aim' }, { at: 1.35, pose: 'flat' }),
      S(one('k_combo5', 3, 3, { lead: 0.1, tail: 0.14, speed: 1.1 }, { dmg: 13, cone: Math.PI, rangeM: 2.5 }), 'Full Circle', { at: 0.3, pose: 'wide', far: true }, { at: 0.6, pose: 'wide', far: true }, { at: 1, pose: 'aim', far: true }),
      S(one('k_thrust', 5, 5, { lead: 0.16, tail: 0.32, speed: 0.95 }, { dmg: 14 }), 'Fine Print', { at: 1.7, pose: 'aim' }),
      S(one('k_combo1', 5, 6, { lead: 0.12, tail: 0.6, speed: 1.05 }, { dmg: 22, finisher: true, hitstop: 0.1, twirl: 0.1 }), 'Last Word', { at: 2, pose: 'aim', blast: true }),
    ],
    pause: [
      S(one('k_swirl', 1, 1, { lead: 0.14, tail: 0.1, speed: 1.15 }, { dmg: 10, cone: Math.PI }), 'Waltz', { at: 0.12, pose: 'wide', far: true }, { at: 0.38, pose: 'wide', far: true }, { at: 0.66, pose: 'aim' }, { at: 0.95, pose: 'flat' }),
      S(one('k_combo3', 1, 2, { lead: 0.1, tail: 0.25, speed: 1.1 }, { dmg: 15 }), 'Counterpoint', { at: 0.42, pose: 'under' }, { at: 1.05, pose: 'aim' }),
      S(one('k_double_slash', 1, 1, { lead: 0.2, tail: 0.7, speed: 1.05 }, { dmg: 28, finisher: true, hitstop: 0.12, twirl: 0.1 }), 'Encore', { at: 1.55, pose: 'aim', blast: true }),
    ],
    run: [{ at: 1.05, pose: 'back' }],
    launch: [{ at: 0.9, pose: 'aim' }, { at: 1.35, pose: 'flat' }],
    air: [[{ at: 1, pose: 'aim' }], [{ at: 1, pose: 'flat' }], [0.1, 0.28, 0.46, 0.64, 0.82, 1].map((at, i) => ({ at, pose: i % 2 ? 'aim' : 'wide', far: i % 2 === 0, down: true }))],
  };
}
// when a shot goes off, in seconds of its move
const when = (mv, s) => mv.t[0] + mv.t[1] * Math.min(1, s.at) + Math.max(0, s.at - 1) * 0.17;

// A BODY HAS ENDS: how far round from the chest the left arm reaches (to its own side, and across), how far the shoulders turn against
// the hips and the face against the chest (radians). A clip may go past them by itself; nothing that is added here does
const REACH = [-0.95, 1.95], WAIST = 0.8, NECK = 1.05, NOD = 0.6, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// which way a pair of joints faces over the ground (left and right: the shoulders, or the hips)
const facing = (l, r) => { _p.setFromMatrixPosition(l.matrixWorld).sub(_w.setFromMatrixPosition(r.matrixWorld)); return Math.atan2(-_p.z, _p.x); };
// The same for a class without a hand of its own to lead (the Medium, the Sniper): a clip and what was laid over it may have turned the
// shoulders further round from the hips than they go, and what is too much is taken back out of the spine
export function easeWaist(S, most = 0.92) {
  const N = S.spineNodes, [l, r] = S.hipLegs; if (!N.length || !l || !r || !S.armL[0] || !S.armR[0]) return;
  for (const b of [l, r, S.armL[0], S.armR[0]]) b.updateWorldMatrix(true, false);
  const a = wrap(facing(S.armL[0], S.armR[0]) - facing(l, r)), over = Math.abs(a) - most; if (over <= 0 || Math.abs(a) > 2.6) return; // (nearly right round: the line of the shoulders stands on end, and says nothing)
  const Q = new THREE.Quaternion().setFromAxisAngle(UP, -Math.sign(a) * over / N.length); for (const b of N) turnW(b, Q);
}
const turnW = (b, q) => { b.parent.getWorldQuaternion(_pq); b.quaternion.premultiply(_r.copy(_pq).invert().multiply(q).multiply(_pq)); b.updateWorldMatrix(false, false); }; // (a bone turned about the world's own axes)
// (behind the back only once they are behind)
const poseOf = (s, mark, P) => (s.pose === 'back' && mark?.pos && (mark.pos.x - P.x) * Math.sin(P.yaw) + (mark.pos.z - P.z) * Math.cos(P.yaw) > 0.1 ? 'under' : s.pose);
const _pq = new THREE.Quaternion(), _r = new THREE.Quaternion(), _up = V(0, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = V(0, 0, 0), _y = V(0, 0, 0), _z = V(0, 0, 0), _sh = V(0, 0, 0), _w = V(0, 0, 0), _e = V(0, 0, 0), _p = V(0, 0, 0), _s = V(0, 0, 0);
export class OffHand {
  constructor(S) { this.S = S; this.at = V(0.16, 0.2, -0.8); this.q = new THREE.Quaternion(); this.w = 0; this.kick = 0; this.turn = 0; this.arm = 0; this.body = 0; this.point = null; this.pointT = 0; this.dir = V(0, 0, 1); this.swordK = 0; this.tw = 0; this.pole = V(0.5, -0.5, -0.8); this.nod = new THREE.Quaternion(); this.chest = null;
    const nb = (b) => S.ch.vrm?.humanoid?.getNormalizedBoneNode(b), leg = nb('leftUpperLeg'); this.legs = [leg, nb('rightUpperLeg')]; this.face = leg && leg.position.x < 0 ? -1 : 1; } // (older models look the other way along their bones)

  // ---- what the move has to say about it
  begin(a) { a.shot = 0; a.mark = null; a.twirled = false; this.turn = 0; }
  // the move is not over while there is a shot to come
  over(a) { const L = a.mv.shots; return L?.length ? when(a.mv, L[L.length - 1]) + 0.07 : 0; }
  // whom it is for: who is being cut, or another
  target(P, targets, s, a) {
    if (!s.far && a.target?.alive) return a.target;
    let best = null, bs = 1e9; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), c0 = this.chest ?? P.yaw;
    for (const t of targets) { if (!t.alive || Math.abs(t.pos.y - P.pos.y) > 9) continue; const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > (s.far ? SHOT.far : SHOT.range)) continue; const c = (dx * fx + dz * fz) / Math.max(d, 0.01); if (!s.far && c < 0.3) continue; const k = d * (1.5 - 0.5 * c) + (t === a.target ? 12 : 0) + (a.shotAt?.has(t) ? 8 : 0) + (s.far ? Math.max(0, Math.abs(wrap(Math.atan2(dx, dz) - c0) - 0.5) - 1.4) * 9 : 0); /* (another: one the arm can reach from how the chest stands) */ if (k < bs) { bs = k; best = t; } }
    return best;
  }
  step(dt, P, targets, t) {
    const a = this.S.act, L = a.mv.shots; if (!L) return;
    if (a.mv.whirl) { if ((a.wait = (a.wait ?? 0.12) - dt) < 0) { a.wait = 0.17; a.mark = this.target(P, targets, { far: true }, a); this.fire(P, targets, { pose: 'wide', far: true }, a); } return; }
    const s = L[a.shot]; if (!s) return; const at = when(a.mv, s);
    if (a.mv.twirl && !a.twirled && t > at - 0.42) { a.twirled = true; this.turn = 1; }
    if (a.mark === null && t > at - SHOT.lead) { a.mark = this.target(P, targets, s, a) || false; if (a.mark) (a.shotAt ||= new Set()).add(a.mark); }
    if (t >= at) { this.fire(P, targets, s, a); a.shot++; a.mark = null; }
  }
  // where the barrel should look: at whoever it is for, or the pose's own way
  lookAt(out, mark, yaw, s) {
    if (mark?.pos) return out.set(mark.pos.x, mark.pos.y + (mark.height || 1.7) * 0.62, mark.pos.z).sub(_sh).normalize();
    const d = POSES[s?.pose || 'aim'].dir, x = Math.sin(yaw), z = Math.cos(yaw); return out.set(x * d[0] + z * d[1], d[2] + (s?.down ? -0.55 : 0), z * d[0] - x * d[1]).normalize();
  }
  fire(P, targets, s, a) {
    const S = this.S, K = S.kit, M = S.cls.gun.dmg ?? 1; S.armL[0].getWorldPosition(_sh);
    const o = _sh.clone(), d = this.lookAt(V(0, 0, 0), a.mark, P.yaw, s), res = shotgun(o, d, targets, s.blast ? { range: 9, spread: 0.24, pellets: 9, world: S.world } : { range: SHOT.range, spread: 0.012, pellets: 1, world: S.world });
    for (const [t, n] of res.hits) S.hit(t, { dmg: (s.blast ? SHOT.blast : SHOT.dmg) * n * M, gun: true, off: true, heavy: !!s.blast, light: !s.blast, hitstop: s.blast ? 0.08 : 0.012 }, P, d);
    const g = S.gun, col = K.raging ? RAGE_COLOR : S.skin?.gun ?? S.glow; g.updateWorldMatrix(true, false); const from = g.localToWorld(_w.copy(g.userData.muzzle)).clone(); if (!(from.distanceTo(o) < 1.6)) from.copy(o).addScaledVector(d, 0.5);
    for (const q of res.shots) S.bullets.fire(from, q.to, { kind: q.kind, n: q.n, color: col });
    S.fx.sparksAt(from, s.blast ? 18 : 5, { dir: d, spread: s.blast ? 0.7 : 0.45, speed: s.blast ? 11 : 7, life: 0.13, width: 0.027, grav: 0, color: col });
    if (s.blast) { S.fx.ring(from, 1.1, { life: 0.22, color: col }); a.shove = 5.5; S.punchCb?.(0.5); }
    audio.play(s.blast ? 'fan' : 'pistol', { vol: s.blast ? 0.95 : 0.6, gap: 0.03 }); g.userData.fire(); this.kick = s.blast ? 1.5 : 1; S.shake = Math.max(S.shake, s.blast ? 0.4 : 0.1); K.mark(s.blast ? 'offBlast' : 'offShot');
  }
  // a friend's, as it is seen from here: the arm goes up along the shot
  seen(d) { this.point = d.clone().normalize(); this.pointT = 0.3; this.kick = 1; }

  // ---- the pose, after the clip and before the mesh
  pose(dt) {
    const S = this.S, L = S.hands?.left, R = S.hands?.right; if (!L?.ok || !S.armL[0]) return;
    dt = Math.min(dt, 0.05); this.kick = Math.max(0, this.kick - dt * 7); this.pointT = Math.max(0, this.pointT - dt); if (this.turn > 0) this.turn = Math.max(0, this.turn - dt / 0.34);
    const a = S.act, n = S.ch.currentName || '', gun = S.held === 'gun', yaw = S.ch.root.rotation.y, ek = (v) => 1 - Math.exp(-dt * v); L.trigger(Math.min(1, this.kick));
    // (on guard the pistol is put away and both hands are on the sword)
    const block = a?.kind === 'guard' || n.startsWith('k_block');
    if (block !== this.put) { this.put = block; if (block) { S.holsterGun(); S.gun.visible = !S.stance; } else { S.handL.add(S.gun); S.gun.scale.set(1, 1, 1); S.gun.visible = true; S.twoK = 0; this.w = 0; } }
    if (block) { S.seatKatana(); this.body += (0 - this.body) * ek(16); this.swordK *= 1 - ek(20); return; }
    // what it should be doing
    const W = { x: S.ch.root.position.x, z: S.ch.root.position.z, yaw }; let name = 'low', s = null, mark = null, want = 1, live = false, quick = 15;
    if (a?.kind === 'move' && a.mv.shots) {
      s = a.mv.shots[a.shot] || (a.mv.whirl ? { pose: 'wide', far: true } : null); const at = s && !a.mv.whirl ? when(a.mv, s) : 0, near = a.mv.whirl || (s && S.t > at - SHOT.lead), was = a.mv.shots[a.shot - 1];
      if (near) { mark = a.mark; name = poseOf(s, mark, W); live = true; quick = 30; } else if (was && S.t < when(a.mv, was) + SHOT.hold) { s = was; mark = a.last; name = poseOf(was, mark, W); live = true; } else name = a.mv.air ? 'trail' : s ? 'ready' : 'low';
      if (a.mark) a.last = a.mark;
    } else if (this.pointT > 0) { live = true; name = 'aim'; quick = 30; }
    else if (gun) { if (S.aimK > 0.02 && !a) { live = true; name = 'aim'; quick = 40; want = S.aimK; } else want = n === 'idle' || n === 'k_idle' ? 1 : 0.25; }
    else if (a && a.kind !== 'art') want = 0; // (a dash, a blow taken: the clip has the arm)
    else if (n !== 'k_idle') want = n.startsWith('k_') ? Math.max(0.35, this.two(n)) : 0.3;
    this.w += (want - this.w) * ek(live ? 32 : 14); S.twoK = 0;
    const H = POSES[name], [up, lo, hd] = S.armL;
    // (the left shoulder goes a little ahead of a shot, and the eyes along it)
    this.body += ((live ? 1 : 0) - this.body) * ek(16);
    for (const b of this.legs) b?.updateWorldMatrix(true, false); S.armR[0].updateWorldMatrix(true, false); up.updateWorldMatrix(true, false); let chest = facing(up, S.armR[0]); const hips = this.legs[1] ? facing(...this.legs) : yaw;
    _sh.setFromMatrixPosition(up.matrixWorld); let dir = null;
    if (live) { dir = this.point && this.pointT > 0 ? _x.copy(this.point) : gun && !a ? _x.copy(S.aimDir) : this.lookAt(_x, mark || null, yaw, s); this.dir.lerp(dir, ek(28)).normalize(); }
    const N = S.spineNodes, head = S.headNode;
    if (N.length) {
      // toward the shot, but never so that the waist is turned further than one goes
      const at = clamp(wrap(hips - chest), -3, 3), off = wrap(Math.atan2(this.dir.x, this.dir.z) - chest), lo_ = Math.min(0, at - WAIST), hi = Math.max(0, at + WAIST); // (at + what is added: between -WAIST and WAIST)
      const want = name === 'back' ? 0 : this.body * clamp(clamp(off, -1.6, 1.6) * 0.35 - (gun ? 0.5 : 0.3), -0.7, 0.5); this.tw += (clamp(want, lo_, hi) - this.tw) * ek(18); this.tw = clamp(clamp(this.tw, lo_, hi), at - 0.94, at + 0.94); // (a few of the recorded cuts go a little far too)
      // (and out of a deep bow the chest comes up: nobody shoots with their face to the floor)
      const top = N[N.length - 1]; _up.copy(UP).applyQuaternion(top.getWorldQuaternion(_pq)); _q.setFromUnitVectors(_up, UP); _q2.identity().slerp(_q, gun || name === 'back' ? 0 : 0.42 * THREE.MathUtils.smoothstep(_up.y, 0, 0.45) * this.body / N.length).premultiply(_q.setFromAxisAngle(UP, this.tw / N.length)); const Q = _q2.clone(); for (const b of N) turnW(b, Q);
      up.updateWorldMatrix(true, false); S.armR[0].updateWorldMatrix(true, false); chest = facing(up, S.armR[0]);
      // the eyes go along the shot, as far as a neck turns
      if (head && this.body > 0.01) {
        head.updateWorldMatrix(true, false); _up.set(0, 0, this.face).applyQuaternion(head.getWorldQuaternion(_pq)); const y = chest + clamp(wrap(Math.atan2(this.dir.x, this.dir.z) - chest), -NECK, NECK), p = clamp(Math.asin(clamp(this.dir.y, -1, 1)), -NOD, NOD), c = Math.cos(p);
        _q.setFromUnitVectors(_up, V(Math.sin(y) * c, Math.sin(p), Math.cos(y) * c)); this.nod.slerp(_q2.identity().slerp(_q, (gun ? 0.5 : 0.7) * this.body), ek(20)); turnW(head, this.nod); } else this.nod.identity();
    }
    // (in a cartwheel of a cut the line of the shoulders stands on end and says nothing for a moment: so no faster than a body spins)
    { const d = this.chest == null ? 9 : wrap(chest - this.chest); this.chest = chest = Math.abs(d) < 2.9 && Math.abs(d) > 24 * dt && dt > 0 ? wrap(this.chest + Math.sign(d) * 24 * dt) : chest; }
    for (const b of S.armL) b.updateWorldMatrix(true, false); _sh.setFromMatrixPosition(up.matrixWorld);
    const len = _sh.distanceTo(_p.setFromMatrixPosition(lo.matrixWorld)) + _p.distanceTo(_w.setFromMatrixPosition(hd.matrixWorld));
    _bq.setFromAxisAngle(UP, chest); const back = _q2.copy(_bq).invert(), D = V(...H.dir);
    // (in the chest's own frame: +Z ahead, +X left. The chest's, not the body's: a clip turns the one a long way from the other)
    const at = _e.set(H.at[1], H.at[2], H.at[0]), look = _y.set(D.y, D.z, D.x).normalize(); if (live && H.aim) {
      look.copy(dir).applyQuaternion(back); const y = clamp(Math.atan2(look.x, look.z), ...REACH), h = Math.hypot(look.x, look.z); look.set(Math.sin(y) * h, clamp(look.y, -0.85, 0.85), Math.cos(y) * h).normalize(); at.addScaledVector(look, H.aim - this.kick * 0.09); }
    // (across the body the hand passes in front of it)
    if (at.x < 0) at.z = Math.max(at.z, Math.min(0.5, 0.22 - at.x * 0.5));
    look.y += this.kick * (live ? 0.3 : 0.12); look.normalize();
    const X = look.clone(), Z = V(0, 0, 0).crossVectors(X, Math.abs(X.y) > 0.9 ? V(0, 0, -Math.sign(X.y)) : UP).normalize(), Y = V(0, 0, 0).crossVectors(Z, X); _q.setFromRotationMatrix(_m.makeBasis(X, Y, Z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), H.roll));
    const k = ek(live && this.kick > 0.6 ? 60 : quick); this.reach(at, k, dt); this.q.slerp(_q, k);
    if (this.w > 0.01) {
      const gq = _q.copy(_bq).multiply(this.q), hq = gq.multiply(_q2.copy(L.q).invert()), grip = _w.copy(this.at).applyQuaternion(_bq).multiplyScalar(len).add(_sh);
      setArm(up, lo, hd, grip.sub(_p.copy(L.centre).applyQuaternion(hq)), hq, _z.copy(this.pole).applyQuaternion(_bq), this.face, this.w, (this.rollL ||= {}));
    }
    // the pistol in it, turned about the finger before the last shot
    const g = S.gun; if (g.parent === S.handL) { g.quaternion.copy(L.q); g.position.copy(L.centre); if (this.turn > 0) { const u = 1 - this.turn, e = u * u * (3 - 2 * u); g.quaternion.multiply(_q.setFromAxisAngle(V(0, 0, 1), -e * Math.PI * 4)); L.curl(0.95 - 0.5 * Math.sin(u * Math.PI)); } }
    this.blade(dt, gun, R, yaw, ek);
  }
  // the hand on its way to where it should be: round the shoulder, not through it, by way of the front, and no faster than an arm goes.
  // And the elbow: below the arm when that is up, behind it when it hangs
  reach(to, k, dt) {
    const at = this.at, l0 = at.length(), l1 = to.length(), a = V(0, 0, 0).copy(at).divideScalar(l0 || 1), b = V(0, 0, 0).copy(to).divideScalar(l1 || 1); let w = a.angleTo(b);
    if (w > 2.2) { b.set(a.x * 0.2, -0.25, 1).normalize(); w = a.angleTo(b); }
    if (w > 1e-3) a.applyAxisAngle(V(0, 0, 0).crossVectors(a, b).normalize(), Math.min(w * k, 26 * dt)).normalize();
    at.copy(a).multiplyScalar(l0 + (l1 - l0) * k); if (at.x < 0 && at.z < 0.2) at.z += (0.2 - at.z) * Math.min(1, -at.x * 4);
    const h = THREE.MathUtils.smoothstep(-a.y, 0.72, 0.95); this.pole.lerp(V(0.55 - 0.1 * h, -1 + 0.75 * h, -0.2 - 0.8 * h), Math.min(1, dt * 16));
  }
  // with the pistol as the weapon, the sword is held low and back out of its way
  blade(dt, gun, R, yaw, ek) {
    const S = this.S; this.swordK += ((gun && !S.act ? 1 : 0) - this.swordK) * ek(12); if (this.swordK < 0.01 || !R?.ok) return; const [up, lo, hd] = S.armR; for (const b of S.armR) b.updateWorldMatrix(true, false); _sh.setFromMatrixPosition(up.matrixWorld);
    const len = _sh.distanceTo(_p.setFromMatrixPosition(lo.matrixWorld)) + _p.distanceTo(_w.setFromMatrixPosition(hd.matrixWorld)), aim = S.aimK * S.aimK, sway = Math.sin(S.now * 1.7) * 0.03; _bq.setFromAxisAngle(UP, yaw);
    const Y = V(-0.42 - 0.16 * aim, -0.5 + 0.06 * aim + sway, -0.74).normalize(), X = V(-0.2, -1, 0.3); X.addScaledVector(Y, -X.dot(Y)).normalize(); _q.setFromRotationMatrix(_m.makeBasis(X, Y, V(0, 0, 0).crossVectors(X, Y))).premultiply(_bq).multiply(_q2.copy(R.q).invert());
    const at = _w.set(-0.26 - 0.1 * aim, -0.84 + 0.05 * aim, -0.06 - 0.14 * aim).multiplyScalar(len).applyQuaternion(_bq).add(_sh).sub(_p.copy(R.centre).applyQuaternion(_q)); setArm(up, lo, hd, at, _q, _z.set(-0.6, -0.3, -1).applyQuaternion(_bq), this.face, this.swordK, (this.rollR ||= {}));
  }
  two(n) { const m = this.S.ch.katana.meta.clips[n]?.two, a = this.S.ch.current; return m && a ? m[Math.min(m.length - 1, Math.floor(a.time * 30))] || 0 : 0; }
}
// through the sights: the sword's blade up at the right of the picture (the pistol is at the left: gunView.js)
const FPS = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, -0.2, -0.62));
export function bladeFps(k, cam, vm) { if (k.parent !== cam) { cam.add(k); k.scale.set(1, 1, 1); } k.position.set(0.3 + (vm?.x || 0), -0.34 + (vm?.y || 0), -0.5); k.quaternion.copy(FPS); }
