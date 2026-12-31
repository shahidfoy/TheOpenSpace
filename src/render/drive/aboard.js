import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { FIT, bodyOf } from './ride.js';
import { clearPose, setPose } from '../chars/poses.js';

// RIDING ALONG: you in a friend's vehicle (render/together.js draws it where they drive it). On a motorbike or a jet ski you sit
// up behind them; in a car you are behind its glass, like whoever drives. You are still on foot as far as the street knows
// (earthWalk.js held), only that your place is the vehicle's. E when it has slowed: out, beside it. (How many fit: sim/seats.js)
export const SLOW = 5; // m/s: slow enough to get in or out
export const shows = (type) => !!FIT[type]?.seat || type === 'speedboat';

// a character on it as a passenger, their root the vehicle's child
export function pillion(car, ch, seat = 1) {
  car.group.add(ch.root); ch.root.rotation.set(0, Math.PI, 0); ch.root.visible = true;
  if (car.type === 'speedboat') { clearPose(ch); ch.play('idle', { fade: 0.1 }); ch.root.position.set(seat === 1 ? 0.5 : seat === 2 ? -0.5 : 0, car.spec.seat, 1.35 + (seat > 2 ? 0.4 : 0)); return; }
  const F = FIT[car.type], B = bodyOf(ch), k = ch.root.scale.y * ch.vrm.scene.scale.y;
  ch.root.position.set(0, F.seat[0] + 0.13 - B.home.y * k, F.seat[1] + 0.36);
  setPose(ch, 'pillion');
}

const _o = new THREE.Vector3();
export class Aboard {
  constructor(walk, { id, name, car, seat }) {
    Object.assign(this, { walk, id, name, car, seat }); const ch = walk.ch; this.was = ch.onPose; this.at = car.pos.clone(); this.shown = shows(car.type);
    if (this.shown) pillion(car, ch, seat); else ch.root.visible = false;
    walk.snap = true; walk.camYaw = -car.yaw;
  }
  get slow() { return Math.abs(this.car.speed) < SLOW; }
  shift(dx, dz) { this.at.x -= dx; this.at.z -= dz; }
  update(dt, I) {
    const W = this.walk, P = W.ctrl, c = this.car, v = c.speed;
    P.vel.copy(c.vel); P.yaw = Math.PI - c.yaw; P.state = 'ground'; P.grounded = true; if (this.shown) W.ch.update(dt);
    if (W.lookT > 1.2 && Math.abs(v) > 2) { const d = -c.yaw - W.camYaw; W.camYaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 2.5); }
    audio.engine.set({ on: !c.spec.pedal, type: c.type, v, vmax: c.spec.vmax, throttle: c.inThrottle || (v > (this.v0 || 0) ? 1 : 0), boost: false, slip: 0, air: !!c.air, health: 1 }); this.v0 = v;
    if (I.dodge && this.slow) this.out();
  }
  // the vehicle has been put where it is by now: you, and the camera, with it
  settle(camera) {
    const c = this.car, d = _o.copy(c.pos).sub(this.at); this.at.copy(c.pos); this.walk.ctrl.pos.copy(c.pos); camera.position.add(d); camera.updateMatrixWorld(); if (!this.shown) this.walk.ch.root.visible = false;
  }
  out() {
    const W = this.walk, c = this.car, V = W.view, ch = W.ch; if (W.aboard !== this) return; W.aboard = null; audio.engine.set({ on: false });
    clearPose(ch); ch.onPose = this.was || null; V.scene.add(ch.root); ch.root.visible = W.active; ch.root.rotation.set(0, Math.PI - c.yaw, 0);
    const s = this.seat === 2 ? -1 : 1, r = (c.wid || 1.9) * 0.5 + 0.8, x = c.pos.x + Math.cos(c.yaw) * r * s, z = c.pos.z + Math.sin(c.yaw) * r * s, y = V.standAtXZ(x, z, c.pos.y + 0.3), P = W.ctrl; // (the second on the right, the third on the left)
    P.spawn(new THREE.Vector3(x, Math.max(c.spec.boat ? -1e9 : c.pos.y - 1, y) + 0.1, z), Math.PI - c.yaw); P.jumpHeld = true;
  }
}
