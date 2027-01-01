import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { flipPose, flipTurn, sailAt } from './flipPose.js';

// THE AWAKENED WALL RUN: while either class is awakened (Bloodline Awakening, Hold Breath: P.awake, chars/katana.js) any
// tall plain wall is a floor. Run at it and you go straight up; run along it and you go sideways; anything between goes
// between. It costs nothing. Jump kicks you off, with your air jump back, so two walls make a way up; at the top you
// vault over on to the roof. For the controller (chars/parkour.js), which owns the body and what it touches: this says
// how you move on the wall and how the body stands on it, feet to the wall.
//   P.wr: { n, dir: smoothed, for the picture; still, off, side, up: seconds; burst: a dash up it }
export const WALL = { up: 10.5, side: 11, lift: 0.1, out: 8, over: 9.2, burst: 25, burstT: 0.26, rest: 0.5, reach: 0.55 };
const UP = new THREE.Vector3(0, 1, 0);
const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;

// a wall there is something to run on: no railing, bicycle, car or lamp post, and nothing marked smooth
export const runnable = (b) => !!b && !b.smooth && !b.rail && !b.fence && !b.thin && !b.car && !b.slope && !b.door && b.kind !== 'rail' && b.kind !== 'post';

// touching a wall, on the ground or in the air: do you take to it? wish: the stick, on the ground plane (0..1)
export function takeWall(P, wish) {
  const w = P.wall, v = P.vel;
  if (!P.awake || !w || w.inner || !runnable(w.box) || (P.wallCool > 0 && w.box === P.lastWall)) return false;
  const tall = w.box.max.y - P.pos.y, into = -wish.dot(w.n);
  _t.crossVectors(UP, w.n);
  const along = v.dot(_t);
  if (tall < P.H * (P.grounded ? 1.6 : 1.3)) return false; // (a low one you vault, as ever)
  if (P.grounded ? !(into > 0.55 && P.runMemo > 3) : !(into > 0.35 || (Math.abs(along) > 5 && into > -0.2))) return false;
  P.state = 'wallrun'; P.wallPush = 0;
  P.wr = { n: w.n.clone(), dir: new THREE.Vector3(), still: 0, off: 0, side: 0, up: 0, burst: 0, was: P.pos.clone() };
  if (P.grounded) { P.pos.y += 0.05; P.grounded = false; P.coyote = 0; }
  v.copy(_t).multiplyScalar(along); v.y = Math.max(P.vel.y, 7);
  P.wr.dir.copy(into > 0.5 ? UP : _t).multiplyScalar(into > 0.5 ? 1 : Math.sign(along) || 1);
  audio.play('dash', { vol: 0.4, rate: 1.45, gap: 0.1 });
  return true;
}

export function leaveWall(P, x, y, z) { P.vel.set(x, y, z); P.leaveWall('air'); P.wallCool = 0.22; }

// one frame of it. Returns true when you went over the top
export function runWall(P, dt, wish, jumpEdge) {
  const W = P.wr, v = P.vel, n = P.wall.n, b = P.wall.box;
  _t.crossVectors(UP, n);
  const into = -wish.dot(n); let al = wish.dot(_t), up = into > 0.2 ? into : 0;
  if (!P.awake) return leaveWall(P, v.x * 0.5 + n.x * 2.5, Math.min(v.y, 3), v.z * 0.5 + n.z * 2.5), false; // (it ran out)
  if (jumpEdge) {
    // off it, with what you had along it; the stick away from the wall or along it bends the leap
    const s = v.dot(_t) * 0.75, r = Math.max(0, v.y) * 0.12;
    leaveWall(P, n.x * WALL.out + _t.x * s, WALL.over + r, n.z * WALL.out + _t.z * s);
    P.airJumps = 1; P.yaw = Math.atan2(P.vel.x, P.vel.z); flip(P, 'kick', 0.74, P.yaw - Math.PI);
    P.ch.play('jump', { time: 0.25, fade: 0.06, speed: 1.2, restart: true });
    audio.play('dash', { vol: 0.5, rate: 1.2, gap: 0.05 });
    return false;
  }
  // the end of the house: its corner turns away under you. Another wall goes on just behind it, or you fly off with your speed
  if (into < -0.1 && n.dot(W.n) < 0.997 && Math.abs(v.dot(_t)) > 6) {
    const on = clingTo(P, P.pos.y + P.H * 0.3, b, 0.9);
    if (on) { P.wall = on; const s = Math.min(on.d - P.R, 0.12); if (s > 0) { P.pos.x -= on.n.x * s; P.pos.z -= on.n.z * s; } return runWall(P, dt, wish, false); }
    leaveWall(P, v.x + n.x * 2, Math.max(v.y, 3.5), v.z + n.z * 2); return false;
  }
  W.off = into < -0.6 ? W.off + dt : 0;
  if (W.off > 0.12) { leaveWall(P, n.x * 4.5 + v.x * 0.6, Math.max(v.y * 0.4, 2), n.z * 4.5 + v.z * 0.6); return false; } // (the stick away from it: let go)
  if (up && Math.abs(al) < 0.25) al = 0;
  let rise = Math.max(up, Math.abs(al) * WALL.lift);
  if (W.side > 0.07) { rise = Math.max(rise, 0.8); al *= 0.15; }                // (a corner ahead: up it goes)
  if (W.up > 0.28 && !al) { leaveWall(P, n.x * 5, 3, n.z * 5); return false; }  // (something hangs over you: off, and round it)
  const l = Math.hypot(al, rise);
  W.still = l < 0.15 ? W.still + dt : 0;
  if (W.still > WALL.rest) { leaveWall(P, n.x * 1.5, -1, n.z * 1.5); return false; }
  W.burst = Math.max(0, W.burst - dt);
  const k = 1 - Math.exp(-(W.burst > 0 ? 40 : 12) * dt), sp = l < 0.15 ? 0 : W.burst > 0 ? WALL.burst : (WALL.side * Math.abs(al) + WALL.up * rise) / (Math.abs(al) + rise) * Math.min(1, l * 1.2);
  const ts = sp ? (al / l) * sp : 0, tu = sp ? (rise / l) * sp : W.still > 0.2 ? -1.5 : 0;
  const cs = v.dot(_t), s = cs + (ts - cs) * k, y = v.y + (tu - v.y) * k;
  W.wantS = ts; W.wantY = tu; W.was.copy(P.pos); // (what you are after, not what you have: whatever stops you takes that away each frame)
  if (sp) _d.copy(_t).multiplyScalar(ts).addScaledVector(UP, tu).normalize(); else _d.copy(W.dir);
  W.dir.lerp(_d, 1 - Math.exp(-14 * dt)); if (W.dir.lengthSq() < 0.05) W.dir.copy(_d); W.dir.normalize();
  P.wrSpeed = Math.hypot(s, y);
  P.yaw = Math.abs(W.dir.y) > 0.8 ? Math.atan2(-n.x, -n.z) : Math.atan2(W.dir.x - n.x * Math.max(0, W.dir.y), W.dir.z - n.z * Math.max(0, W.dir.y));
  v.set(_t.x * s - n.x * 2, y, _t.z * s - n.z * 2);
  // the top: over it, on to the roof, with your speed. (A taller block that goes on above it is more wall)
  if (P.pos.y + P.H * 0.58 > b.max.y) {
    const on = clingTo(P, P.pos.y + P.H * 0.9);
    if (on && on.box !== b) P.wall = on;
    else if (rise > 0.3 || tu > 2) {
      P.runMemo = 8.5;
      if (P.tryMantle(b, n)) { sail(P); audio.play('dash', { vol: 0.45, rate: 1.1, gap: 0.05 }); return true; }
      v.y = Math.min(v.y, 0); W.up = 0;
    } else v.y = Math.min(v.y, 0);
  }
  return false;
}

// after the body has been moved: is there still wall beside you? (round a bend, across a joint between two houses)
export function keepWall(P, dt) {
  const W = P.wr;
  _t.crossVectors(UP, W.n);
  const ds = Math.abs((P.pos.x - W.was.x) * _t.x + (P.pos.z - W.was.z) * _t.z), dy = P.pos.y - W.was.y;
  W.side = Math.abs(W.wantS || 0) > 3 && ds < Math.abs(W.wantS) * dt * 0.3 ? W.side + dt : Math.max(0, W.side - dt * 0.5);
  W.up = (W.wantY || 0) > 3 && dy < W.wantY * dt * 0.25 ? W.up + dt : 0;
  if (P.wall && (P.wall.inner || !runnable(P.wall.box))) P.wall = null;
  if (!P.wall) {
    const c = clingTo(P, P.pos.y + P.H * 0.3);
    if (!c) { leaveWall(P, P.vel.x, Math.max(P.vel.y, 2.5), P.vel.z); return; }
    P.wall = c;
    const s = Math.min(c.d - P.R, 9 * dt); if (s > 0) { P.pos.x -= c.n.x * s; P.pos.z -= c.n.z * s; }
  }
  W.n.lerp(P.wall.n, 1 - Math.exp(-16 * dt)).normalize();
}
// the nearest wall in reach that is there at height y and faces much as the last did
function clingTo(P, y, not = null, same = 0.35) {
  let best = null, bd = P.R + WALL.reach;
  for (const b of P.boxes) {
    if (b === not || y >= b.max.y || P.pos.y + P.H <= b.min.y || !runnable(b)) continue;
    if (P.pos.x < b.min.x - bd || P.pos.x > b.max.x + bd || P.pos.z < b.min.z - bd || P.pos.z > b.max.z + bd) continue;
    const e = P.edgeOf(b, P.pos.x, P.pos.z); if (e.d >= bd || e.d < 1e-4) continue;
    const nx = (P.pos.x - e.cx) / e.d, nz = (P.pos.z - e.cz) / e.d;
    if (nx * P.wr.n.x + nz * P.wr.n.z < same) continue;
    if (b.open) { const o = b.open(e.cx, e.cz, P.pos.y); if (o != null && P.pos.y + P.H <= o) continue; }
    bd = e.d; best = { n: new THREE.Vector3(nx, 0, nz), box: b, d: e.d };
  }
  return best;
}

// a dash on the wall: the way you are going, much faster
export function burstWall(P) { if (P.state !== 'wallrun' || !P.wr) return false; P.wr.burst = WALL.burstT; P.vel.addScaledVector(P.wr.dir, 10); return true; }

// ---------------- what is seen
// (from how the body stands this moment, whatever that is)
export function flip(P, kind, dur, yaw) { P.flip = { t: 0, dur, kind, yaw, q: P.ch.root.quaternion.clone(), at: P.ch.root.position.clone().sub(P.pos) }; P.ch.overlay = P.flipHook ||= () => P.flip && flipPose(P.ch.vrm.humanoid, P.flip.t); }
// over the top: thrown up clear of the edge, and down on the roof behind it, in one turn (the footing is found: tryMantle)
function sail(P) {
  const m = P.mantle; m.sail = { from: m.from, peak: Math.max(m.to.y, m.end.y) + P.H * 0.62 }; m.hop = false; m.t = 0; m.dur = 0.76; m.keep = 7; P.yaw = m.yaw;
  P.ch.play('fall', { fade: 0.14 }); flip(P, 'over', m.dur, m.yaw);
}
// one frame of that, for the controller. Returns true once you are down
export function sailOn(P, dt) { const m = P.mantle; m.t = Math.min(1, m.t + dt / m.dur); sailAt(P.pos, m.sail.from, m.end, m.sail.peak, m.t); return m.t >= 1; }

// how somebody stands on a wall: na: the way it faces (radians round, 0 = +z), ga: the way they go on it (0 = along it to
// the left of who faces it, a quarter turn = up). The same for you and for your friends, whose two angles come over the net
export const wallAngles = (W) => { _t.crossVectors(UP, W.n); return [Math.atan2(W.n.x, W.n.z), Math.atan2(W.dir.y, W.dir.dot(_t))]; };
const _n = new THREE.Vector3();
export function standOnWall(root, na, ga, k, R, H) {
  _n.set(Math.sin(na), 0, Math.cos(na)); _t.crossVectors(UP, _n);
  _z.copy(_t).multiplyScalar(Math.cos(ga)).addScaledVector(UP, Math.sin(ga)).normalize();
  _y.copy(_n).addScaledVector(UP, 0.55).addScaledVector(_z, -_z.dot(_y)).normalize(); // (leaning up the wall a little when you go along it)
  _y.addScaledVector(_z, -_y.dot(_z)).normalize(); _x.crossVectors(_y, _z);
  _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  root.quaternion.slerp(_q, k);
  root.position.addScaledVector(_n, -(R - 0.03) * k); root.position.y += H * 0.34 * k * Math.max(0, _z.y);
}
// (called by the controller once the root has its plain place and turn)
export function poseWall(P, root, dt) {
  const on = P.state === 'wallrun' && P.wr;
  P.wallK = clamp((P.wallK || 0) + (on ? dt * 7 : -dt * 6), 0, 1);
  if (on) P.wallA = wallAngles(P.wr);
  if (P.wallK > 0 && P.wallA) standOnWall(root, P.wallA[0], P.wallA[1], P.wallK * P.wallK * (3 - 2 * P.wallK), P.R, P.H);
  const F = P.flip, H = P.H * 0.5;
  if (F) {
    F.t += dt / F.dur;
    if (F.t >= 1 || on || (P.grounded && P.state !== 'mantle')) { P.flip = null; if (P.ch.overlay === P.flipHook) P.ch.overlay = null; if (F.t < 1) P.unflip = { k: 1, q: P.lastFlip.clone() }; } // (down early: the rest of it in a moment, not at once)
    else {
      const k = Math.min(1, F.t / 0.16), e = k * k * (3 - 2 * k); flipTurn(_q0, F.kind, F.t, F.yaw); // (out of how you stood, into the turn)
      _y.set(0, H, 0).applyQuaternion(_q0); _x.set(0, H, 0).sub(_y); // (about the middle of you)
      root.quaternion.copy(F.q).slerp(_q0, e); root.position.copy(P.pos).addScaledVector(F.at, 1 - e).addScaledVector(_x, e); (P.lastFlip ||= new THREE.Quaternion()).copy(root.quaternion); P.wallK = 0;
    }
  } else if (P.unflip) {
    const U = P.unflip; if ((U.k -= dt * 8) <= 0) P.unflip = null;
    else { _q0.copy(root.quaternion).slerp(U.q, U.k * U.k); _y.set(0, H, 0).applyQuaternion(root.quaternion); _x.set(0, H, 0).applyQuaternion(_q0); root.position.add(_y).sub(_x); root.quaternion.copy(_q0); }
  }
}
