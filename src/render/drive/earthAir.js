import * as THREE from 'three';
import { vehicleModel } from './vehicleModels.js';
import { setPose, clearPose } from '../chars/poses.js';
import { emit } from '../../sim/state.js';
import { haptic } from '../../telegram.js';

// LIGHT AIRCRAFT AND HANG GLIDERS. A small energy model: speed trades with height (gravity along the flight
// path), drag grows with speed², lift holds you up only above the stall. The plane has a throttle (W / S);
// the glider has none and sinks ~1 m/s at its best speed, so it stays up only on rising air:
//   ridge lift: the real live wind (Open-Meteo, where you are) blowing up the real terrain slope beneath you
//   thermals:   fixed, seeded columns of rising air over sunny ground in daytime (wider, weaker higher up)
// Bank with the stick (A / D) to turn (rate = g·tan(bank) / v); pitch with W / S on the glider.

const G = 9.81;
export const AIRCRAFT = {
  plane: { vmin: 24, vbest: 45, vmax: 72, thrust: 4.2, drag: 0.0011, sinkBest: 2.2, model: 'plane', pose: null, seat: 0 },
  glider: { vmin: 8.5, vbest: 11.5, vmax: 26, thrust: 0, drag: 0.004, sinkBest: 1.05, model: 'glider', pose: 'glide', seat: 0.3 },
};
const _v = new THREE.Vector3(), _e = new THREE.Euler();

export class EarthAir {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.bank = 0; this.speed = 0; this.throttle = 0.6; this.vy = 0;
    this.lift = 0;
    this.camYaw = 0;
  }

  async start(kind, pos, yaw, speed) {
    this.kind = kind;
    this.spec = AIRCRAFT[kind];
    this.pos.copy(pos); this.yaw = yaw; this.pitch = 0; this.bank = 0; this.speed = speed ?? this.spec.vbest; this.vy = 0;
    this.throttle = 0.7;
    this.group.clear();
    this.view.scene.add(this.group);
    vehicleModel(this.spec.model).then((m) => { if (this.kind === kind) this.group.add(m); });
    // the pilot: hanging prone under the glider; inside the plane they aren't seen
    const ch = this.view.walk.ch || (await this.view.walk.loadChar().catch(() => null));
    if (ch && this.spec.pose) {
      this.group.add(ch.root);
      // lying along the keel, head forward (-z), face down; the root is at the feet
      ch.root.position.set(0, this.spec.seat, ch.height * 0.5);
      ch.root.rotation.set(Math.PI / 2 - 0.15, Math.PI, 0, 'YXZ');
      ch.root.visible = true;
      setPose(ch, this.spec.pose);
      this.pilot = ch;
    }
    this.active = true;
    this.camYaw = yaw; this.snap = true;
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    if (this.pilot) { clearPose(this.pilot); this.view.scene.add(this.pilot.root); this.pilot.root.rotation.set(0, 0, 0); this.pilot.root.visible = false; this.pilot = null; }
    this.view.scene.remove(this.group);
  }

  shift(dx, dz) { this.pos.x -= dx; this.pos.z -= dz; }

  // rising air at (x, z) (m/s): ridge lift from the live wind on the slope + thermals
  updraft(x, z, agl) {
    const v = this.view, wx = v.wx;
    const ws = wx?.wind ?? 5, from = ((wx?.windFrom ?? 270) * Math.PI) / 180;
    // wind blows toward (from + 180°): east = sin, north = cos → scene x = east, z = -north
    const wvx = -Math.sin(from) * ws, wvz = Math.cos(from) * ws;
    const e = 25, h0 = v.groundAtXZ(x, z);
    const gx = (v.groundAtXZ(x + e, z) - h0) / e, gz = (v.groundAtXZ(x, z + e) - h0) / e;
    // air pushed up the slope: wind · uphill gradient, strongest close to the ridge
    const ridge = Math.max(0, -(wvx * gx + wvz * gz)) * 1.6 * Math.exp(-Math.max(0, agl) / 350);
    // thermals on a 1.2 km grid, one column per cell at a seeded spot, daytime only
    const day = v.sunDir ? THREE.MathUtils.smoothstep(v.sunDir.y, 0.05, 0.4) : 1;
    let th = 0;
    const C = 1200, ox = v.originM.x + x, oz = v.originM.z + z;
    const cx = Math.floor(ox / C), cz = Math.floor(oz / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const h = Math.sin((cx + i) * 127.1 + (cz + j) * 311.7) * 43758.5453, f = h - Math.floor(h);
      if (f < 0.45) continue;
      const tx = (cx + i + 0.2 + 0.6 * (f * 7 % 1)) * C, tz = (cz + j + 0.2 + 0.6 * (f * 13 % 1)) * C;
      const r = 90 + agl * 0.15, d = Math.hypot(ox - tx, oz - tz);
      th = Math.max(th, (2.2 + f * 2.5) * Math.exp(-((d / r) ** 2)) * Math.exp(-Math.max(0, agl) / 1800));
    }
    return ridge + th * day;
  }

  update(dt, I, camera) {
    const S = this.spec;
    const g0 = this.view.groundAtXZ(this.pos.x, this.pos.z), agl = this.pos.y - g0;
    // controls
    this.bank += (I.move.x * 0.85 - this.bank) * Math.min(1, dt * 2.5);
    if (S.thrust) this.throttle = THREE.MathUtils.clamp(this.throttle + I.move.y * 0.5 * dt, 0, 1);
    // plane: W / S throttle, ▲ / ▼ (R / F) pitch; glider: W pushes the bar out (nose down, faster), S pulls in
    const pitchT = S.thrust ? (I.lift > 0 ? 0.25 : I.lift < 0 ? -0.25 : 0.02) : -I.move.y * 0.3;
    this.pitch += (pitchT - this.pitch) * Math.min(1, dt * 2);
    // speed: thrust − drag − gravity along the path
    const stall = THREE.MathUtils.smoothstep(this.speed, S.vmin * 0.8, S.vmin * 1.1);
    const thrust = S.thrust * this.throttle * (I.boost ? 1.4 : 1);
    this.speed += (thrust - S.drag * this.speed * this.speed * (1 + Math.abs(this.bank)) - G * Math.sin(this.pitch)) * dt;
    this.speed = THREE.MathUtils.clamp(this.speed, 2, S.vmax);
    // vertical: the path climb, minus the polar sink (rising away from best speed), plus rising air
    const dv = (this.speed - S.vbest) / S.vbest;
    const sink = S.sinkBest * (1 + 2.2 * dv * dv) / Math.max(0.3, Math.cos(this.bank)) + (1 - stall) * 6;
    this.lift = this.updraft(this.pos.x, this.pos.z, agl);
    this.vy = this.speed * Math.sin(this.pitch) - sink + this.lift;
    if (stall < 0.5) this.pitch += (-0.35 - this.pitch) * Math.min(1, dt); // stalled: the nose drops
    // turn
    this.yaw += ((G * Math.tan(this.bank)) / Math.max(this.speed, 5)) * dt;
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    this.pos.x += fx * this.speed * Math.cos(this.pitch) * dt;
    this.pos.z += fz * this.speed * Math.cos(this.pitch) * dt;
    this.pos.y += this.vy * dt;
    // touchdown
    const g = this.view.groundAtXZ(this.pos.x, this.pos.z);
    let landed = null;
    if (this.pos.y <= g + (this.kind === 'glider' ? 1.6 : 1.2)) {
      this.pos.y = g + 1.2;
      const soft = this.speed < S.vbest * 1.25 && this.vy > -4 && Math.abs(this.bank) < 0.35;
      landed = soft ? 'landed' : 'crashed';
      haptic(soft ? 'medium' : 'heavy');
      emit('toast', { text: soft ? `Touchdown · ${this.kind === 'glider' ? 'nice flare' : 'wheels down'}` : 'Hard landing! You walk away from it', kind: soft ? 'good' : 'bad' });
    }
    this.group.position.copy(this.pos);
    _e.set(this.pitch, -this.yaw, -this.bank, 'YXZ');
    this.group.quaternion.setFromEuler(_e);
    this.pilot?.update(dt);
    // chase camera
    this.camYaw += Math.atan2(Math.sin(this.yaw - this.camYaw), Math.cos(this.yaw - this.camYaw)) * (1 - Math.exp(-dt * 3));
    const dist = this.kind === 'glider' ? 9 : 14, up = this.kind === 'glider' ? 2.5 : 4;
    const want = _v.set(this.pos.x - Math.sin(this.camYaw) * dist, this.pos.y + up, this.pos.z + Math.cos(this.camYaw) * dist);
    want.y = Math.max(want.y, this.view.groundAtXZ(want.x, want.z) + 1);
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.lerp(want, 1 - Math.exp(-dt * 6));
    camera.lookAt(this.pos.x + fx * 10, this.pos.y + 0.5, this.pos.z + fz * 10);
    return landed;
  }

  get info() {
    return { kind: this.kind, speed: this.speed, vy: this.vy, lift: this.lift, throttle: this.spec?.thrust ? this.throttle : null };
  }
}
