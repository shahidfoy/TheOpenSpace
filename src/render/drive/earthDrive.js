import * as THREE from 'three';
import { fit } from './parts.js';
import { ownModel, vehicleModel, VEHICLE_SPECS } from './vehicleModels.js';
import { paintMat } from '../water/boats.js';
import { insidePoly } from '../osm/streetParkour.js';
import { emit } from '../../sim/state.js';
import { haptic } from '../../telegram.js';
import { setPose, clearPose } from '../chars/poses.js';
import { ride, rides } from './ride.js';
import { leftHandTraffic, roadId } from '../osm/streetLife.js';
import { lean } from '../lean.js';
import { DriveFx } from './driveFx.js';
import { ranAtCar } from '../chars/tumble.js';
import { tricks } from './skateTricks.js';
import { railsNear } from '../osm/grindRails.js';
import { StreetRides } from '../osm/streetRides.js';
import { audio } from '../../audio/audio.js';
import { Skid } from '../../audio/skid.js';
import { steerHelp, cornerBrake, laneHelp, gripOf } from './driveHelp.js';
import { locker } from '../../sim/locker.js';

// DRIVING ON REAL ROADS. An arcade car model built for phones rather than a rigid-body engine: the world is
// already a terrain height function plus OpenStreetMap building outlines, so the car samples the ground under
// its four wheels (ride height, pitch and roll, slopes that speed you up or slow you down, jumps off crests)
// and collides as three circles against the building outlines. Grip pulls the velocity toward the way the car
// points; the handbrake (Space) drops rear grip and lets it slide.
//
// STREET RACES: a route is grown along the real road network from where you are (follow the road, at each end
// take the connecting road that keeps the heading), with a glowing gate every ~180 m. Beat your best time.

const G = 9.81;
// brake: deceleration from the brakes alone (m/s²); rolling and air drag add ~0.5 more. Road cars stop at about
// 1 g (100 km/h to rest in ~38 m), performance cars a little harder, heavy vehicles and bicycles well short of it.
// lat: the most cornering a tall, heavy vehicle takes before it would tip (in g); the rest go by their grip.
export const CARS = {
  sedan: { vmax: 52, accel: 7.5, brake: 9.8, steer: 0.6, grip: 7, wheelbase: 2.55 },
  taxi: { vmax: 50, accel: 7, brake: 9.5, steer: 0.58, grip: 7, wheelbase: 2.7 },
  police: { vmax: 64, accel: 9.5, brake: 11, steer: 0.58, grip: 8.5, wheelbase: 2.85, siren: true },
  van: { vmax: 40, accel: 5, brake: 8, steer: 0.5, grip: 6, wheelbase: 3.1, lat: 0.8 },
  bus: { vmax: 26, accel: 3, brake: 6.5, steer: 0.42, grip: 6, wheelbase: 6.3, lat: 0.5 },
  truck: { vmax: 30, accel: 3.6, brake: 6.5, steer: 0.45, grip: 6, wheelbase: 4.7, lat: 0.55 },
  sports: { vmax: 86, accel: 12, brake: 11.5, steer: 0.55, grip: 10, wheelbase: 2.5 },
  kei: { vmax: 38, accel: 6.5, brake: 9, steer: 0.68, grip: 7.5, wheelbase: 2.25 }, // slow, but it turns on a coin
  tokyotaxi: { vmax: 48, accel: 7, brake: 9.5, steer: 0.6, grip: 7, wheelbase: 2.75 },
  londoncab: { vmax: 46, accel: 6.5, brake: 9.5, steer: 0.72, grip: 7, wheelbase: 2.95 }, // the famous tight turning circle
  muscle: { vmax: 80, accel: 13.5, brake: 10, steer: 0.5, grip: 7.5, wheelbase: 3.05 }, // all shove, loose at the back
  supercar: { vmax: 100, accel: 14.5, brake: 12.5, steer: 0.55, grip: 12, wheelbase: 2.74 },
  suv: { vmax: 54, accel: 7.5, brake: 9.5, steer: 0.56, grip: 7, wheelbase: 2.8, lat: 0.95 },
  pickup: { vmax: 52, accel: 7.5, brake: 9, steer: 0.5, grip: 6.8, wheelbase: 3.7, lat: 0.9 },
  minivan: { vmax: 48, accel: 6.5, brake: 9, steer: 0.55, grip: 6.8, wheelbase: 3.0, lat: 0.85 },
  ambulance: { vmax: 46, accel: 6, brake: 8, steer: 0.5, grip: 6.5, wheelbase: 4.0, lat: 0.7, siren: true },
  firetruck: { vmax: 34, accel: 4, brake: 7, steer: 0.44, grip: 6, wheelbase: 5.7, lat: 0.5, siren: true },
  policebike: { vmax: 76, accel: 11, brake: 10, steer: 0.5, grip: 9.5, wheelbase: 1.45, bike: true, seat: 0.97, wid: 0.8, riderZ: 0.2, siren: true },
  // two wheels: lean into turns, a rider on the seat (seat: height of the saddle, m)
  motorbike: { vmax: 72, accel: 10.5, brake: 9.5, steer: 0.5, grip: 9, wheelbase: 1.45, bike: true, seat: 0.97, wid: 0.75, riderZ: 0.2 },
  moped: { vmax: 17, accel: 5, brake: 7.5, steer: 0.62, grip: 8, wheelbase: 1.22, bike: true, seat: 0.93, wid: 0.6, riderZ: 0.3 },
  bicycle: { vmax: 13, accel: 2.4, brake: 5.5, steer: 0.62, grip: 8, wheelbase: 1.05, bike: true, seat: 0.9, wid: 0.6, riderZ: 0.3, pedal: true },
  // (it leans less than a bike, turns in its own length, and rolls on a long way)
  skateboard: { vmax: 11.5, accel: 3.4, dash: [1.5, 2.2], brake: 4.5, steer: 0.6, grip: 9, wheelbase: 0.9, bike: true, seat: 0, wid: 0.45, pedal: true, lean: 0.4, board: true },
  // ON THE WATER (see Car.updateBoat): turn = yaw rate at full lock (rad/s), lat = how fast sideways drift dies,
  // draft = how deep the hull sits at rest (m), buoy = how stiffly it rides the swell, plane = how much it lifts
  // onto the plane at speed. ride: the driver shows (seat: saddle or deck height; stand: on the deck at the wheel)
  jetski: { boat: true, vmax: 25, accel: 8.5, turn: 1.9, lat: 2.4, draft: 0.26, buoy: 3.4, plane: 0.5, wid: 1.15, ride: true, pose: 'bike', seat: 0.78, riderZ: 0.42, engine: 'bike' },
  speedboat: { boat: true, vmax: 23, accel: 5.5, turn: 1.05, lat: 1.9, draft: 0.42, buoy: 2.3, plane: 0.6, wid: 2.3, ride: true, pose: 'helm', stand: true, seat: 0.66, riderZ: 0.62 },
  fishingboat: { boat: true, vmax: 8.5, accel: 1.5, turn: 0.5, lat: 1.5, draft: 0.95, buoy: 1.4, plane: 0, wid: 3.1 },
};
export const BOATS = new Set(Object.keys(CARS).filter((k) => CARS[k].boat));
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _pre = new THREE.Vector3(); // (the board's speed before it met anything)
const _wc = {}, _wb = {}; // (scratch: the water under and ahead of a vehicle)
// the underglow's pool of light on the road: a soft rounded rectangle
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 24; i++) {
    const k = i / 24, ins = 2 + k * 24;
    g.fillStyle = `rgba(255,255,255,${0.012 + k * k * 0.07})`;
    g.beginPath(); g.roundRect(ins, ins, 64 - ins * 2, 128 - ins * 2, 30 - k * 20); g.fill();
  }
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

export class Car {
  static night = 0; // set by the view each frame: underglow burns brighter after dark
  // model: which of the kind's real cars it is (vehicleModels.js); any, if not said
  constructor(type, model = null) {
    this.type = type;
    this.spec = CARS[type] || CARS.sedan;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3(); // world velocity (m/s)
    this.yaw = 0; this.pitch = 0; this.roll = 0; this.steer = 0;
    this.air = false;
    this.health = 1; // 0: wrecked (smoking, no drive)
    this.aLong = 0; this.aLat = 0; this.vPrev = 0; this.landed = 0;
    this.len = VEHICLE_SPECS[type]?.len || 4.2; this.wid = this.spec.wid || 1.85;
    vehicleModel(type, model).then((m) => {
      this.group.add(m); this.model = m.userData.real || null;
      this.hgt = m.userData.size?.y;
      // a boat's body colour is its own (the garage repaints it)
      if (this.spec.boat && !m.userData.rig) { const pm = (this.boatPaint = paintMat(VEHICLE_SPECS[type]?.color ?? 0xffffff)); m.traverse((o) => { if (o.material?.name === 'boat-paint') o.material = pm; }); }
      this.rig = m.userData.rig || null; // the Blender-kit vehicles: wheels, suspension, switchable lights
      if (this.paint != null && this.rig?.paint) { this.rig.paint.color.setHex(this.paint); this.rig.paintBase = this.rig.paint.color.clone(); } // a car taken from the traffic keeps its colour
      this.loaded = true; this.outfit?.(); // (what you have bolted on to it: parts.js)
      if (this.driver !== undefined) this.rig?.setDriver?.(this.driver);
      if (this.custom) this.applyCustom(this.custom);
      if (m.userData.size && !m.userData.proxy && !this.spec.boat) { this.wid = this.spec.bike ? Math.min(0.9, m.userData.size.x) : Math.min(this.rig ? (m.userData.size.z > 6 ? 2.5 : 1.9) : 2.2, m.userData.size.x); /* (mirrors don't count) */ this.len = m.userData.size.z; }
    });
  }

  // who is seen at the wheel: a character's id, or null for nobody (never told: a passer-by, as in a patrol car)
  setDriver(id) { this.driver = id; this.rig?.setDriver?.(id); }

  get wrecked() { return this.health <= 0; }

  // your garage's work on this car: paint (hex) and neon underglow (hex, or null)
  applyCustom(cu) {
    this.custom = cu;
    if (!this.loaded) return;
    if (this.boatPaint) { if (cu.paint != null) this.boatPaint.color.setHex(cu.paint); return; } // (boats: no underglow)
    if (cu.paint != null && this.rig?.paint) { this.rig.paint.color.setHex(cu.paint); this.rig.paintBase = this.rig.paint.color.clone(); }
    if (cu.glow != null && !this.spec.bike) {
      if (!this.glow) {
        this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
        this.glow.position.y = 0.06; this.glow.renderOrder = 2;
        this.glow.onBeforeRender = () => { this.glow.material.opacity = 0.35 + 0.65 * Car.night; };
        this.group.add(this.glow);
      }
      this.glow.scale.set(this.wid * 2.3, 1, this.len * 1.35);
      this.glow.material.color.setHex(cu.glow);
      this.glow.visible = true;
    } else if (this.glow) this.glow.visible = false;
  }

  // the rig: the body squats, dives and rolls on a spring over the wheels; the wheels roll with the road and
  // the front ones steer; a hard landing bounces it
  animate(dt) {
    const r = this.rig;
    if (!r) return;
    if (r.animate) return r.animate(this, dt); // (one with moving parts of its own: the bicycle)
    const S = this.susp || (this.susp = { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0 });
    const bike = this.spec.bike;
    const tp = THREE.MathUtils.clamp(this.aLong * 0.006, -0.06, 0.045);
    const tr = bike ? 0 : THREE.MathUtils.clamp(this.aLat * 0.0075, -0.075, 0.075);
    const k = 150, c = 12;
    S.pv += ((tp - S.p) * k - S.pv * c) * dt; S.p += S.pv * dt;
    S.rv += ((tr - S.r) * k - S.rv * c) * dt; S.r += S.rv * dt;
    if (this.landed) { S.hv -= this.landed * 1.6; S.pv += (Math.random() - 0.5) * this.landed; this.landed = 0; }
    S.hv += ((this.air ? 0.04 : 0) - S.h) * k * dt - S.hv * c * dt; S.h += S.hv * dt;
    r.body.rotation.set(S.p, 0, S.r);
    r.body.position.y = 0.55 + THREE.MathUtils.clamp(S.h, -0.12, 0.08);
    const R0 = r.wheels[0]?.R || 0.33;
    r.spin -= (this.air ? this.spinAir || 0 : this.speed / R0) * dt;
    if (!this.air) this.spinAir = this.speed / R0;
    for (const w of r.wheels) { w.node.rotation.set(r.spin * (R0 / w.R), w.front ? -this.steer * (bike ? 0.6 : 1.3) : 0, 0); if (w.hold) w.hold.rotation.y = w.node.rotation.y; }
  }

  get speed() { return this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw); } // signed, along the nose

  place(x, z, yaw, ground) {
    this.pos.set(x, ground(x, z), z);
    this.yaw = yaw; this.vel.set(0, 0, 0); this.air = false; this.hF = null;
    this.sync();
  }

  // I: { throttle -1..1, steer -1..1 (right +), handbrake, boost, help: driven by you (driveHelp.js) }; env: { ground(x, z), cols, road }
  update(dt, I, env) {
    if (this.spec.boat) return this.updateBoat(dt, I, env);
    // driven into deep water: it floats a moment, fills and goes down (the drive gets you out to swim)
    const wc = env.water?.at(this.pos.x, this.pos.z, _wc);
    if (wc && (this.flood != null || this.pos.y < wc.y - 0.35)) return this.sink(dt, wc);
    const s = this.spec;
    if (s.board) { if (tricks(this, dt, I, env)) { this.sync(); this.animate(dt); return; } I.handbrake = false; } // (Space is the ollie)
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let v = this.vel.x * fx + this.vel.z * fz; // forward
    let side = this.vel.x * rx + this.vel.z * rz;
    const [dashV, dashA] = s.dash || [1.25, 1.6], vmax = s.vmax * (I.boost ? dashV : 1); this.dash = !!I.boost; // (dash: how much further and harder Shift takes it)
    // ground under the wheels
    const hb = this.len * 0.36, hw = this.wid * 0.42;
    const H = (a, b) => env.ground(this.pos.x + fx * a + rx * b, this.pos.z + fz * a + rz * b);
    const hFL = H(hb, -hw), hFR = H(hb, hw), hRL = H(-hb, -hw), hRR = H(-hb, hw);
    const gy = (hFL + hFR + hRL + hRR) / 4;
    // a kerb under the front wheels: the ground there jumps more than the slope explains. The body kicks, the car
    // loses a little speed and you hear it (mounting the pavement at speed is a jolt, not a smooth ramp)
    const hF = (hFL + hFR) / 2;
    if (this.hF != null && !this.air) {
      const step = hF - this.hF - Math.tan(this.pitch) * Math.abs(this.vPrev) * dt;
      if (Math.abs(step) > 0.07 && Math.abs(this.vPrev) > 3) {
        const k = Math.min(1, Math.abs(step) * Math.abs(this.vPrev) * 0.35);
        this.landed = Math.max(this.landed, k * (step > 0 ? 0.6 : 0.3));
        if (step > 0) { this.vel.multiplyScalar(1 - Math.min(0.12, k * 0.08)); if (k > 0.4) { haptic('light'); audio.play('kerb', { vol: Math.min(1.2, k), gap: 0.12 }); } }
      }
    }
    this.hF = hF;
    const grounded = this.pos.y <= gy + 0.25 && this.vel.y <= 2;
    if (grounded) {
      // engine, brakes, reverse
      const t = this.wrecked ? Math.min(0, I.throttle) * 0.3 : I.throttle; // a wreck only coasts
      this.braking = (t < 0 && v > 0.5) || (t > 0 && v < -0.5) || (!!I.handbrake && Math.abs(v) > 1);
      // how hard the tyres are sliding: sideways speed, wheelspin from a standing start, locked-wheel braking
      this.slip = Math.min(1, Math.max(Math.abs(side) / 6, t > 0.5 && v > 0 && v < 9 && s.accel > 9 ? 0.4 * (1 - v / 9) : 0, this.braking && Math.abs(v) > 12 ? 0.3 : 0));
      if (s.pedal) this.slip = 0;
      if (t > 0) v += (v < -0.5 ? s.brake : s.accel * (1 - Math.max(0, v) / vmax) * (I.boost ? dashA : 1)) * t * dt;
      else if (t < 0) v += (v > 0.5 ? -s.brake : -s.accel * 0.6 * (v < -s.vmax * 0.25 ? 0 : 1)) * -t * dt;
      // rolling resistance + air drag
      v -= Math.sign(v) * Math.min(Math.abs(v), (0.5 + 0.0016 * v * v) * dt);
      // slopes: gravity along the nose
      const slope = ((hFL + hFR) - (hRL + hRR)) / 2 / (2 * hb);
      v -= G * Math.sin(Math.atan(slope)) * dt;
      // steering: less lock at speed; yaw rate from the bicycle model
      // the tyres can only pull so hard: about 1 g for a road car, more for grippy ones. Asking for a tighter turn
      // than that at speed washes the front out (understeer, the tyres squeal) instead of the car turning on a pin.
      // The handbrake lets the rear step out, so a drift still rotates well past it.
      const cap = ((s.lat ?? (0.8 + s.grip * 0.035)) * G * (I.help ? gripOf(I.handbrake) : I.handbrake ? 1.7 : 1)) / Math.max(Math.abs(v), 1);
      const lock = s.steer * (1 - 0.65 * Math.min(1, Math.abs(v) / 45));
      this.help = !!I.help;
      if (I.help) {
        this.steer = steerHelp(dt, { want: I.steer, now: this.steer, lock, v, cap, wheelbase: s.wheelbase });
        this.heldT = Math.abs(I.steer) > 0.75 ? (this.heldT || 0) + dt : 0;
        if (!I.handbrake) v -= Math.sign(v) * cornerBrake({ want: I.steer, held: this.heldT, v, cap }) * dt;
        if (env.road && !I.handbrake) this.yaw += laneHelp({ yaw: this.yaw, dx: env.road.dx, dz: env.road.dz, want: I.steer, v }) * dt;
      } else this.steer += (THREE.MathUtils.clamp(I.steer, -1, 1) * lock - this.steer) * Math.min(1, dt * 8);
      let yawRate = (v * Math.tan(this.steer)) / s.wheelbase;
      this.skid = s.pedal ? 0 : (this.skids ||= new Skid()).update(dt, { v, side, ask: yawRate, cap, hand: !!I.handbrake }); // (what you hear of it)
      if (Math.abs(yawRate) > cap) {
        if (!s.pedal) this.slip = Math.max(this.slip, Math.min(0.8, (Math.abs(yawRate) / cap - 1) * 0.5));
        yawRate = Math.sign(yawRate) * cap;
      }
      this.yaw += yawRate * dt * (I.handbrake ? 1.35 : 1);
      // grip: sideways velocity bleeds off (much less with the handbrake: drift)
      const grip = I.handbrake ? s.grip * 0.18 : s.grip;
      side *= Math.exp(-grip * dt);
      if (I.handbrake) v -= Math.sign(v) * Math.min(Math.abs(v), 4 * dt);
      const nfx = Math.sin(this.yaw), nfz = -Math.cos(this.yaw), nrx = Math.cos(this.yaw), nrz = Math.sin(this.yaw);
      this.vel.x = nfx * v + nrx * side;
      this.vel.z = nfz * v + nrz * side;
      // ride the ground: follow it down unless it falls away faster than gravity would (a crest → air)
      const drop = this.pos.y - gy;
      if (drop > 0.05 && this.vel.y <= 0) this.vel.y -= G * dt;
      else this.vel.y = 0;
      if (this.pos.y < gy) this.pos.y = gy;
      // body tilt from the wheels
      this.pitch += (Math.atan(slope) - this.pitch) * Math.min(1, dt * 10);
      // positive roll lifts the right side; bikes lean into the turn instead (right turn → right side down)
      const rollT = s.bike ? THREE.MathUtils.clamp(-Math.atan((v * yawRate) / G), -(s.lean || 0.75), s.lean || 0.75) : Math.atan(((hFR + hRR) - (hFL + hRL)) / 2 / (2 * hw));
      this.roll += (rollT - this.roll) * Math.min(1, dt * (s.bike ? 5 : 10));
      // how the car is being thrown about (for the suspension)
      this.aLong += ((v - this.vPrev) / Math.max(dt, 1e-3) - this.aLong) * Math.min(1, dt * 10);
      this.aLat += (v * yawRate - this.aLat) * Math.min(1, dt * 10);
      this.vPrev = v;
      this.air = false;
    } else {
      this.slip = 0;
      this.vel.y -= G * dt;
      this.air = true;
      this.pitch *= 1 - dt * 0.5;
    }
    this.pos.addScaledVector(this.vel, dt);
    // leaving a crest fast: keep the vertical speed the slope was giving us
    const g2 = env.ground(this.pos.x, this.pos.z);
    if (this.pos.y < g2) {
      if (this.air && this.vel.y < -3) { this.landed = Math.min(1, -this.vel.y / 12); if (this.vel.y < -6) haptic('medium'); }
      this.pos.y = g2; if (this.vel.y < 0) this.vel.y = 0;
    }
    else if (grounded && this.pos.y - g2 < 0.6 && v * v < 900) this.pos.y = g2; // stick to the road unless really flying
    this.inThrottle = I.throttle; this.inSteer = I.steer;
    // a deck ahead too low to go under: you stop at its edge
    if (env.low && !this.air) {
      const d = Math.sign(this.vel.x * fx + this.vel.z * fz), a = d * this.len * 0.46;
      if (d && [-0.4, 0, 0.4].some((b) => env.low(this.pos.x + fx * a + rx * b * this.wid, this.pos.z + fz * a + rz * b * this.wid, this.pos.y))) {
        const hit = Math.hypot(this.vel.x, this.vel.z);
        this.pos.x -= this.vel.x * dt; this.pos.z -= this.vel.z * dt;
        this.vel.x *= -0.2; this.vel.z *= -0.2;
        if (hit > 7) { haptic(hit > 18 ? 'heavy' : 'medium'); this.crash = Math.min(1, hit / 25); this.impact = hit; this.health = Math.max(0, this.health - (hit - 5) / 55 * (this.hurt ?? 1)); audio.hit(Math.min(1, hit / 22)); }
      }
    }
    this.collide(env.cols);
    this.sync();
    this.animate(dt);
  }

  // a car in deep water: a big splash going in, then it bobs low for a few seconds with the air in the cabin, noses
  // down (the engine's weight) and settles on the bed. The engine's dead once it's under
  sink(dt, w) {
    if (this.flood == null) { this.flood = 0; this.splashIn = Math.min(1, 0.45 + Math.abs(this.vel.y) / 10 + Math.hypot(this.vel.x, this.vel.z) / 30); }
    this.flood += dt;
    this.slip = 0; this.braking = false; this.air = false;
    const k = Math.exp(-1.6 * dt);
    this.vel.x *= k; this.vel.z *= k;
    const floatY = Math.max(w.bed + 0.1, w.y - 0.75 - Math.max(0, this.flood - 1.2) * 0.45);
    this.vel.y += ((floatY - this.pos.y) * 3 - this.vel.y * 2.2) * dt;
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < w.bed) { this.pos.y = w.bed; this.vel.y = Math.max(0, this.vel.y); }
    this.pitch += (-0.3 - this.pitch) * Math.min(1, dt * 0.6);
    this.roll += (0.08 - this.roll) * Math.min(1, dt * 0.4);
    this.health = Math.max(0, this.health - dt * 0.3);
    this.inThrottle = 0; this.inSteer = 0;
    this.sync();
    this.animate(dt);
  }

  // ON THE WATER. The hull floats where the surface is: four points along it (bow, stern, both sides) read the water
  // under them, the hull rises and falls toward the mean (buoyancy: pushed up the deeper it sits, gravity otherwise,
  // so it leaves the water off a crest at speed and lands with a slap) and pitches and rolls with the slope between
  // them. A propeller (or jet) drives it along the nose; the water drags; sideways it slides until the keel bites,
  // so a fast turn skids out. At speed a planing hull lifts its bow and rides higher. Shallows and beaches ground it;
  // quays and banks stop it.
  updateBoat(dt, I, env) {
    const s = this.spec, W = env.water;
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let v = this.vel.x * fx + this.vel.z * fz, side = this.vel.x * rx + this.vel.z * rz;
    const hb = this.len * 0.4, hw = this.wid * 0.42;
    const P = this._hull ||= [{}, {}, {}, {}, {}];
    const probe = (o, a, b) => {
      const x = this.pos.x + fx * a + rx * b, z = this.pos.z + fz * a + rz * b, w = W?.at(x, z, o.w ||= {});
      o.x = x; o.z = z; o.wet = !!w; o.y = w ? w.y : null; o.bed = w ? w.bed : env.ground(x, z);
      return o;
    };
    const B = probe(P[0], hb, 0), S = probe(P[1], -hb, 0), L = probe(P[2], 0, -hw), R = probe(P[3], 0, hw), C = probe(P[4], 0, 0);
    const pts = [B, S, L, R];
    const wet = pts.filter((q) => q.wet);
    const surf = wet.length ? wet.reduce((a, q) => a + q.y, 0) / wet.length : C.bed;
    // planing: up on the plane from about a third of top speed (the hull rides higher, the bow lifts and settles)
    const spd = Math.abs(v), plane = (s.plane || 0) * THREE.MathUtils.smoothstep(spd, s.vmax * 0.25, s.vmax * 0.55);
    const draft = s.draft * (1 - 0.45 * plane);
    // buoyancy along the vertical: how deep the hull's bottom sits in the water
    const d = wet.length ? surf - (this.pos.y - draft) : -1;
    const inWater = d > 0;
    let ay = -G;
    // (at rest the hull sits `draft` deep; bobbing at about sqrt(g / draft): a jet ski is lively, a fishing boat slow)
    if (inWater) ay += G * Math.min(d, draft * 2.5) / draft - this.vel.y * 0.7 * Math.sqrt(G / draft);
    this.vel.y += ay * dt;
    // aground: the bed (or the land) under the hull
    const bedTop = Math.max(...pts.map((q) => q.bed), C.bed);
    const keel = this.pos.y - draft * 1.1;
    const aground = keel <= bedTop + 0.02;
    const water = inWater || wet.length >= 2 || aground; // (in the air off a crest the controls go light)
    if (water) {
      // (aground, the prop only churns: enough to back off a beach, not to drive up it)
      const t = (this.wrecked ? 0 : I.throttle) * (aground && !inWater ? 0.35 : 1);
      this.braking = false; this.slip = 0;
      // thrust (reverse is weak), with the water's drag (it carries far less way off than a road)
      if (t > 0) v += s.accel * t * (1 - Math.max(0, v) / (s.vmax * (I.boost ? 1.15 : 1))) * (I.boost ? 1.3 : 1) * dt;
      else if (t < 0) v += (v > 0.5 ? s.accel * 1.1 : s.accel * 0.4 * (v < -4 ? 0 : 1)) * t * dt;
      v -= v * (0.06 + 0.004 * Math.abs(v)) * dt + Math.sign(v) * Math.min(Math.abs(v), 0.15 * dt);
      // steering: a rudder (or the jet nozzle) needs water flowing past it; a jet ski steers on its throttle too
      const flow = THREE.MathUtils.clamp((Math.abs(v) + (s.pose === 'bike' ? 2.5 * Math.abs(t) : 0.6 * Math.abs(t))) / 6, 0, 1);
      const want = THREE.MathUtils.clamp(I.steer, -1, 1) * s.turn * flow * (1 - 0.35 * Math.min(1, Math.abs(v) / s.vmax)) * (v < -0.3 ? -1 : 1);
      this.yawRate = (this.yawRate || 0) + (want - (this.yawRate || 0)) * Math.min(1, dt * 2.6);
      this.yaw += this.yawRate * dt;
      // the keel: sideways drift dies off (less so with Space: a jet ski's power slide)
      side *= Math.exp(-s.lat * (I.handbrake ? 0.35 : 1) * dt);
      // the swell pushes you down its slope a little
      const sx = (B.wet && S.wet ? (B.y - S.y) / (2 * hb) : 0), sz = (L.wet && R.wet ? (R.y - L.y) / (2 * hw) : 0);
      side -= sz * G * 0.25 * dt; v -= sx * G * 0.25 * dt;
      // spray and wake for the effects (read by the drive)
      this.wake = Math.min(1, Math.abs(v) / s.vmax);
    } else { this.yawRate = (this.yawRate || 0) * Math.exp(-dt); this.wake = 0; }
    if (aground) {
      // grinding on the bottom or up a beach: it stops fast, and the throttle only shoves a little
      const k = Math.exp(-(wet.length ? 3 : 6) * dt);
      v *= k; side *= k;
      if (this.pos.y < bedTop + draft * 1.1) { this.pos.y = bedTop + draft * 1.1; if (this.vel.y < 0) this.vel.y = 0; }
    }
    const nfx = Math.sin(this.yaw), nfz = -Math.cos(this.yaw), nrx = Math.cos(this.yaw), nrz = Math.sin(this.yaw);
    this.vel.x = nfx * v + nrx * side; this.vel.z = nfz * v + nrz * side;
    // a quay or a high bank ahead stops the boat (the water's edge where the land stands above the water)
    const step = (this.len * 0.5 + 0.3) * Math.sign(v || 1);
    for (const off of [0, -0.4, 0.4]) {
      const x = this.pos.x + nfx * step + nrx * off * this.wid, z = this.pos.z + nfz * step + nrz * off * this.wid;
      if (W?.at(x, z, _wb)) continue;
      const g = env.ground(x, z);
      if (g > surf + 0.3 || (g > this.pos.y - draft + 0.2)) {
        const into = this.vel.x * nfx * Math.sign(v || 1) + this.vel.z * nfz * Math.sign(v || 1);
        if (into > 0) {
          this.vel.x -= 1.4 * into * nfx * Math.sign(v || 1); this.vel.z -= 1.4 * into * nfz * Math.sign(v || 1);
          this.vel.x -= off * nrx * into * 0.5; this.vel.z -= off * nrz * into * 0.5;
          if (into > 4) { this.impact = into * 1.2; this.crash = Math.min(1, into / 18); this.health = Math.max(0, this.health - (into - 4) / 60); haptic(into > 10 ? 'heavy' : 'medium'); audio.hit(Math.min(1, into / 16)); }
        }
        break;
      }
    }
    const wasAir = this.air;
    this.air = !inWater && !aground;
    this.pos.addScaledVector(this.vel, dt);
    if (wasAir && inWater && this.vel.y < -2.5) { this.landed = Math.min(1, -this.vel.y / 8); this.slap = this.landed; if (this.vel.y < -5) haptic('medium'); }
    // the hull's attitude: the surface's slope under it, the bow up on the plane (most as it climbs onto it), into
    // the turn (a jet ski leans like a bike), a squat under power
    const pitchW = B.wet && S.wet ? Math.atan((B.y - S.y) / (2 * hb)) : 0, rollW = L.wet && R.wet ? Math.atan((R.y - L.y) / (2 * hw)) : 0;
    const climb = (s.plane || 0) * THREE.MathUtils.smoothstep(spd, s.vmax * 0.12, s.vmax * 0.35) * (1 - THREE.MathUtils.smoothstep(spd, s.vmax * 0.45, s.vmax * 0.8));
    const pt = this.air ? this.pitch - 0.25 * dt : pitchW + 0.14 * climb + 0.035 * plane + 0.02 * Math.max(0, I.throttle) * (s.plane ? 1 : 0.4);
    const lean = s.pose === 'bike' ? 0.85 : s.plane ? 0.3 : 0.15, maxLean = s.pose === 'bike' ? 0.6 : 0.3;
    const rt = this.air ? this.roll * 0.98 : rollW + THREE.MathUtils.clamp(-Math.atan((v * (this.yawRate || 0)) / G) * lean, -maxLean, maxLean);
    const kA = (s.buoy || 2) * 1.6;
    this.pv = (this.pv || 0) + ((pt - this.pitch) * kA * kA - (this.pv || 0) * kA * 0.9) * dt; this.pitch += this.pv * dt;
    this.rv = (this.rv || 0) + ((rt - this.roll) * kA * kA - (this.rv || 0) * kA * 0.8) * dt; this.roll += this.rv * dt;
    this.aLong = 0; this.aLat = 0; this.vPrev = v;
    this.inThrottle = I.throttle; this.inSteer = I.steer;
    this.surf = surf; this.draftNow = draft;
    this.collide(env.cols);
    this.sync();
    this.rig?.animate?.(this, dt);
  }

  // three circles along the body against building outlines
  collide(cols) {
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), r = this.wid * 0.5;
    let hit = 0, scraped = false;
    for (const k of [-0.32, 0, 0.32]) {
      const cx = this.pos.x + fx * this.len * k, cz = this.pos.z + fz * this.len * k;
      for (const b of cols) {
        if (b.min.y > this.pos.y + 1.4 || b.max.y < this.pos.y + 0.2) continue;
        if (cx < b.min.x - r || cx > b.max.x + r || cz < b.min.z - r || cz > b.max.z + r) continue;
        const P = b.poly;
        let nx, nz, push;
        if (b.rail) {
          // a highway's wall: it turns you along itself, whichever piece of it you touch. (Each piece is a box, and the
          // short face at its end counted too: with your side against the wall, every joint, 15 m apart, could stop you
          // dead from 160 km/h)
          const ex = P[2] - P[0], ez = P[3] - P[1], L = Math.hypot(ex, ez) || 1, along = ((cx - P[0]) * ex + (cz - P[1]) * ez) / L;
          if (along < -0.3 || along > L + 0.3) continue;
          // (from its road side outward, square to it. Taken along its end, which is cut slantwise where two pieces meet,
          // a long piece stopped a car metres away from it)
          let mx = -ez / L, mz = ex / L, W = (P[6] - P[0]) * mx + (P[7] - P[1]) * mz;
          if (W < 0) { mx = -mx; mz = -mz; W = -W; }
          const s = (cx - P[0]) * mx + (cz - P[1]) * mz;
          if (s <= -r || s >= W + r) continue;
          const vm = this.vel.x * mx + this.vel.z * mz, back = s < 0 || (s <= W && (vm > 0.01 || (vm > -0.01 && s < W / 2))); // (into it: back the way you came)
          nx = back ? -mx : mx; nz = back ? -mz : mz;
          push = Math.min(back ? r + s : r + W - s, 0.9); // (far in, past its open end: eased out, not thrown)
        } else {
        // nearest edge
        let best = Infinity, px = 0, pz = 0;
        for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) {
          const ax = P[j], az = P[j + 1], ex = P[i] - ax, ez = P[i + 1] - az, L = ex * ex + ez * ez;
          let u = L > 0 ? ((cx - ax) * ex + (cz - az) * ez) / L : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const qx = ax + ex * u, qz = az + ez * u, d = (cx - qx) ** 2 + (cz - qz) ** 2;
          if (d < best) { best = d; px = qx; pz = qz; }
        }
        const d = Math.sqrt(best), inside = insidePoly(P, cx, cz);
        if (!inside && d >= r) continue;
        // a building opened over a road (b.open): drive on under the opening
        if (b.open) { const o = b.open(inside ? cx : px, inside ? cz : pz, this.pos.y); if (o != null && this.pos.y + 1.4 < o) continue; }
        nx = inside ? px - cx : cx - px; nz = inside ? pz - cz : cz - pz;
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        push = inside ? d + r : r - d;
        }
        // scraping along a wall: sparks where the body touches it
        const tang = Math.abs(this.vel.x * -nz + this.vel.z * nx);
        if (tang > 4) this.scrape = { x: cx - nx * r, y: this.pos.y + 0.45, z: cz - nz * r, k: Math.min(1, tang / 20), nx, nz };
        this.pos.x += nx * push; this.pos.z += nz * push;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) { hit = Math.max(hit, -vn); this.vel.x -= 1.35 * vn * nx; this.vel.z -= 1.35 * vn * nz; if (!b.rail || !scraped) this.vel.multiplyScalar(this.help ? 1 - 0.15 * Math.min(1, -vn / 8) : 0.85); if (b.rail) scraped = true; } // (once a frame along a wall, however many of its pieces the car touches)
        // your own car, brushing a wall: its nose comes round to run along it, so it slides by and is not stuck there
        if (this.help && vn < 0 && tang > 2.5) { const way = Math.sign(this.vel.x * -nz + this.vel.z * nx) * (this.speed < 0 ? -1 : 1); const off = Math.atan2(-nz * way, -nx * way) - this.yaw; this.yaw += Math.max(-0.05, Math.min(0.05, Math.atan2(Math.sin(off), Math.cos(off)) * 0.14)); }
      }
    }
    if (hit > 7) {
      haptic(hit > 18 ? 'heavy' : 'medium');
      this.crash = Math.min(1, hit / 25);
      this.impact = hit; // the drive reads it (hit-stop, sparks), then clears it
      this.health = Math.max(0, this.health - (hit - 5) / 55 * (this.hurt ?? 1));
      audio.hit(Math.min(1, hit / 22));
    }
  }

  sync() {
    this.group.position.copy(this.pos);
    _e.set(this.pitch, -this.yaw, this.roll, 'YXZ');
    this.group.quaternion.setFromEuler(_e);
  }
}

// ---------------------------------------------------------------- races
// A course along the real roads from where the car stands: gates every `spacing` m. It goes with the traffic on
// motorways and trunk roads (and where it can on one-way streets), keeps to the level it is on (a street under a viaduct never leads on to the viaduct), and at a junction takes
// the straightest, widest way on: a race flows, it doesn't turn back on itself or dive into an alley.
// height(road, i, u, x, z): the road's surface there; banned: roads it may not use; near(x, z): the road vertices round there, [road, index] each
function routeFrom(start, carYaw, height, banned, near, total = 2600, spacing = 180) {
  const fx = Math.sin(carYaw), fz = -Math.cos(carYaw);
  const strict = (r) => r.oneway && (r.cls === 'motorway' || r.cls === 'trunk');
  let road = start.road, i = start.i, dir = strict(road) || start.dx * fx + start.dz * fz >= 0 ? 1 : -1;
  const used = new Set([road, ...banned]);
  const gates = [], path = [start.x, start.z], on = [road], ys = []; // (path: the line of it, for the guide ribbon; the road and height at each point)
  let x = start.x, z = start.z, y = height(road, i, start.u || 0, x, z), acc = 0, len = 0, hx = start.dx * dir, hz = start.dz * dir;
  ys.push(y);
  for (let guard = 0; guard < 400 && len < total; guard++) {
    const P = road.pts, n = P.length / 2;
    // walk this road to its end in `dir`
    let k = dir > 0 ? i + 1 : i;
    while (k >= 0 && k < n && len < total) {
      const nx = P[k * 2], nz = P[k * 2 + 1], d = Math.hypot(nx - x, nz - z);
      if (d > 0.01) {
        const ny = height(road, k, 0, nx, nz);
        hx = (nx - x) / d; hz = (nz - z) / d;
        let t = 0;
        while (acc + d - t >= spacing) { t += spacing - acc; acc = 0; const u = t / d; gates.push({ x: x + (nx - x) * u, y: y + (ny - y) * u, z: z + (nz - z) * u, dx: hx, dz: hz, hw: road.hw }); }
        acc += d - t; len += d; y = ny;
        path.push(nx, nz); on.push(road); ys.push(ny);
      }
      x = nx; z = nz; k += dir;
    }
    if (len >= total) break;
    // connect: a road with a vertex within 14 m, at this height, that heads on the way we're going
    let best = null, bs = -Infinity;
    for (const [r, j] of near(x, z)) {
      if (used.has(r)) continue;
      const Q = r.pts, m = Q.length / 2;
      {
        const d = Math.hypot(Q[j * 2] - x, Q[j * 2 + 1] - z);
        if (d > 14) continue;
        let level = null;
        for (const dd of strict(r) ? [1] : [1, -1]) {
          const j2 = j + dd;
          if (j2 < 0 || j2 >= m) continue;
          const ex = Q[j2 * 2] - Q[j * 2], ez = Q[j2 * 2 + 1] - Q[j * 2 + 1], l = Math.hypot(ex, ez) || 1;
          const dot = (ex * hx + ez * hz) / l;
          if (dot < -0.25) continue; // (a right-angle turn is a corner; doubling back isn't)
          level ??= Math.abs(height(r, j, 0, Q[j * 2], Q[j * 2 + 1]) - y) < 2;
          if (!level) continue;
          const score = dot * 1.6 + r.hw * 0.08 - d * 0.03 + (r.cls === road.cls ? 0.25 : 0) - (r.oneway && dd < 0 ? 0.5 : 0) - (r.link && !road.link ? 0.3 : 0); // (stay on the main road, not off at a slip road)
          if (score > bs) { bs = score; best = { r, j, dd }; }
        }
      }
    }
    if (!best) break;
    road = best.r; dir = best.dd; used.add(road);
    x = road.pts[best.j * 2]; z = road.pts[best.j * 2 + 1];
    i = dir > 0 ? best.j : best.j - 1; // the walk above starts at i + 1 (forward) or i (backward)
    y = height(road, best.j, 0, x, z);
    path.push(x, z); on.push(road); ys.push(y);
  }
  return { gates, len, path, on, ys };
}

// On a wide road something may stand in part of it (a slip road climbing away beside a highway, its wall over the inside
// lane): the course moves across to the clear lanes there, easing over and back
const DODGE = [0, 1.5, -1.5, 3, -3, 4.5, -4.5];
function roundWalls(view, { path, on, ys }) {
  const n = path.length / 2, off = new Float32Array(n), run = [0], posts = [];
  let cx = Infinity, cz = Infinity, any = false;
  const dir = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = path[b * 2] - path[a * 2], dz = path[b * 2 + 1] - path[a * 2 + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const free = (i, o) => {
    const ax = path[i * 2], az = path[i * 2 + 1], ex = path[i * 2 + 2] - ax, ez = path[i * 2 + 3] - az, L = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(L / 3));
    for (let k = 0; k <= m; k++) for (const w of [-1.1, 0, 1.1]) {
      const u = k / m, x = ax + ex * u - (ez / (L || 1)) * (o + w), z = az + ez * u + (ex / (L || 1)) * (o + w), y = ys[i] + (ys[i + 1] - ys[i]) * u;
      for (const c of posts) if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z && c.min.y < y + 1.4 && c.max.y > y + 0.2 && insidePoly(c.poly, x, z)) return false;
    }
    return true;
  };
  for (let i = 0; i + 1 < n; i++) {
    run.push(run[i] + Math.hypot(path[i * 2 + 2] - path[i * 2], path[i * 2 + 3] - path[i * 2 + 1]));
    const r = on[i + 1];
    if ((r.cls !== 'motorway' && r.cls !== 'trunk') || r.hw < 4) continue;
    if (Math.hypot(path[i * 2] - cx, path[i * 2 + 1] - cz) > 40) { cx = path[i * 2]; cz = path[i * 2 + 1]; posts.length = 0; view.osm.postsNear(cx, cz, 66, posts); }
    if (free(i, 0)) continue;
    const o = DODGE.find((v) => Math.abs(v) <= r.hw - 1.6 && free(i, v));
    if (o) { any = true; for (const j of [i, i + 1]) if (Math.abs(o) > Math.abs(off[j])) off[j] = o; }
  }
  if (!any) return;
  const P = path.slice();
  for (let i = 0; i < n; i++) {
    let o = off[i];
    for (const s of [-1, 1]) for (let j = i + s; j >= 0 && j < n && Math.abs(run[j] - run[i]) < 60; j += s) { const v = off[j] * (1 - Math.abs(run[j] - run[i]) / 60); if (Math.abs(v) > Math.abs(o)) o = v; }
    if (o) { const [dx, dz] = dir(i); P[i * 2] -= dz * o; P[i * 2 + 1] += dx * o; }
  }
  for (let i = 0; i < P.length; i++) path[i] = P[i];
}

// Driven in the mind before the flag drops: along the course on the surfaces as they are, from the car's own height.
// Returns where it first goes wrong, { i: index of the path point, x, z }: off on to another level (two ramps mapped one
// over the other), up a step, or into something standing in the lane; null when it's clean all the way
function tryCourse(view, { path, ys }, y0) {
  const cols = [], posts = [];
  let h = y0, cx = Infinity, cz = Infinity;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const ax = path[i], az = path[i + 1], L = Math.hypot(path[i + 2] - ax, path[i + 3] - az), n = Math.max(1, Math.ceil(L / 3)), a = ys[i / 2], b = ys[i / 2 + 1];
    for (let k = 1; k <= n; k++) {
      const x = ax + ((path[i + 2] - ax) * k) / n, z = az + ((path[i + 3] - az) * k) / n, y = view.standAtXZ(x, z, h + 0.1);
      if (Math.abs(y - h) > 0.5 + 0.3 * (L / n) || Math.abs(y - (a + ((b - a) * k) / n)) > 3.6) return { i, x, z };
      h = y;
      if (Math.hypot(x - cx, z - cz) > 60) { cx = x; cz = z; view.osm.collidersNear(x, z, 66, cols); posts.length = 0; view.osm.postsNear(x, z, 66, posts); }
      for (const l of [cols, posts]) for (const c of l) if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z && c.min.y < y + 1.3 && c.max.y > y + 0.3 && insidePoly(c.poly, x, z) && !(c.open && y + 1.4 < (c.open(x, z) ?? -Infinity))) return { i, x, z };
    }
  }
  return null;
}

function gateMesh(r) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x46e0ff).multiplyScalar(2.2), transparent: true, opacity: 0.85, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 8, 40, Math.PI), mat);
  g.add(ring);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x46e0ff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  g.add(fill);
  g.userData.mat = mat;
  return g;
}

export class EarthDrive {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.car = null;
    this.cols = []; this.colT = 0;
    this.camYaw = 0; this.camT = 0;
    this.race = null;
    this.gateGroup = new THREE.Group();
    view.scene.add(this.gateGroup);
    this.parked = []; // cars left where you got out
    this.street = new StreetRides(view, (type, c) => { const car = new Car(type, c.model); if (c.paint != null) car.paint = c.paint; car.setDriver(null); return car; }, lean); // (and what stands parked in the street, for anyone to take)
    this.fx = new DriveFx(view.scene); // skid marks, tyre smoke, sparks, damage smoke, car lights
    this.timeScale = 1; // hit-stop on big crashes, slow motion on big jumps (the world runs at this rate too)
    this.hitStop = 0; this.slow = 1; this.airT = 0;
    this.nearMiss = new Map(); // traffic car → { touched, t } while it's alongside
    this.combo = 0; this.comboT = 0;
  }

  // a roadside mechanic: fix the car where it stands (garages arrive with the Phase 3 garage and safehouse)
  repairCost() { return this.car ? Math.round((1 - this.car.health) * 300) : 0; }
  repair() {
    const c = this.car, s = this.view.app.state, cost = this.repairCost();
    if (!c || cost <= 0) return;
    if (s.wallet.credits < cost) { emit('toast', { text: `Repair needs ${cost} credits`, kind: 'bad' }); return; }
    s.wallet.credits -= cost;
    c.health = 1;
    emit('changed');
    emit('toast', { text: `Repaired · −${cost} credits`, kind: 'good' });
    audio.blip(true);
  }

  // passing traffic close at speed without touching it: a bonus, more for a chain of them
  nearMisses(dt) {
    const c = this.car, life = this.view.life;
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (!life?.cars) return;
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = Math.sin(c.yaw);
    const fast = Math.abs(c.speed) > 15;
    for (const t of life.cars) {
      if (!t.live || Math.abs(t.pos.y - c.pos.y) > 2.6) continue; // (not one on the road over or under yours)
      const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z;
      const along = dx * fx + dz * fz, side = Math.abs(dx * rx + dz * rz);
      const reach = (t.len || 4.4) / 2 + c.len / 2;
      const gap = side - 0.95 - c.wid / 2;
      let st = this.nearMiss.get(t);
      if (Math.abs(along) < reach && gap < 1.2) {
        if (!st) { st = { touched: false, fast }; this.nearMiss.set(t, st); }
        if (gap < 0.05) st.touched = true;
        st.fast = st.fast && fast;
      } else if (st) {
        this.nearMiss.delete(t);
        if (!st.touched && st.fast && !c.wrecked) {
          this.combo++; this.comboT = 4;
          const bonus = 15 * this.combo;
          this.view.app.state.wallet.credits += bonus;
          emit('changed');
          emit('toast', { text: `NEAR MISS${this.combo > 1 ? ` ×${this.combo}` : ''} · +${bonus}`, kind: 'good' });
          haptic('light'); audio.blip(true);
        }
      }
    }
    if (this.nearMiss.size > 40) this.nearMiss.clear();
  }

  // spawn a car on the nearest road to (x, z) (or right there if none is loaded) and get in
  // y: the height you're at, so a car called up on a surveyed expressway comes to its deck, and one called in the
  // street under it to the street
  spawnNear(x, z, type = 'sedan', yawHint = 0, y = null) {
    const P = this.view.osm.plateau, lane = y == null ? null : P?.expressLane(x, y, z, yawHint);
    const zoned = y != null && !lane && P?.inside(x, z);
    const r = lane ? null : this.view.osm.nearestRoad(x, z, 300, 2.4, false, zoned ? (q) => q.cls === 'motorway' : null);
    const car = new Car(type, ownModel(type));
    const cu = locker.wrap(this.view.app.state.earth?.custom?.[type]); // your garage's paint and underglow
    if (cu) car.applyCustom(cu); fit(car);
    this.view.scene.add(car.group);
    const hint = r ? this.view.osm.roadHeightAt(r) : undefined; // on a bridge: its deck, not the street below
    const ground = (a, b) => this.view.standAtXZ(a, b, hint);
    if (lane) car.place(lane.x, lane.z, lane.yaw, (a, b) => this.view.standAtXZ(a, b, lane.y + 0.5));
    else if (r) {
      let yaw = Math.atan2(r.dx, -r.dz);
      if (Math.cos(yaw - yawHint) < 0) yaw += Math.PI;
      // keep to the correct side of the centreline on two-way roads (left in Japan, the UK, Australia, ...)
      const lht = leftHandTraffic(this.view.info.lat, this.view.info.lon);
      const off = r.road.oneway ? 0 : r.road.hw * 0.5 * (lht ? -1 : 1);
      car.place(r.x + Math.cos(yaw) * off, r.z + Math.sin(yaw) * off, yaw, ground);
    } else car.place(x, z, yawHint, ground);
    this.enter(car);
    return car;
  }

  enter(car) {
    this.parked = this.parked.filter((c) => c !== car);
    this.car = car;
    car.setDriver(this.view.walk.ch?.def?.id || 'emo');
    // bikes carry your character on the saddle (loaded first if you arrived without walking)
    const mount = (ch) => {
      if (this.car !== car || !ch) return;
      if (rides(car.type)) { ride(car, ch); this.rider = ch; return; }
      car.group.add(ch.root);
      ch.root.position.set(0, car.spec.stand ? car.spec.seat : car.spec.seat - ch.height * 0.5, car.spec.riderZ ?? 0.12);
      ch.root.rotation.set(0, Math.PI, 0); // the character faces +z, the bike -z
      ch.root.visible = true;
      setPose(ch, car.spec.pose);
      this.rider = ch;
    };
    if (car.spec.bike || car.spec.ride) { if (this.view.walk.ch) mount(this.view.walk.ch); else this.view.walk.loadChar().then(mount).catch(() => {}); }
    this.active = true;
    this.camYaw = car.yaw; this.snap = true; this.colT = 0;
  }

  // step out: the car stays parked; returns where you stand (beside the driver's door)
  exit() {
    if (!this.car) return null;
    const c = this.car;
    this.active = false;
    c.vel.set(0, 0, 0);
    c.braking = false; c.slip = 0;
    if (c.grind || c.spec.board) { c.grind = null; c.air = false; c.trick = null; c.pos.y = Math.min(c.pos.y, this.view.standAtXZ(c.pos.x, c.pos.z, c.pos.y)); c.sync(); } // (off a rail: the board drops to the street)
    audio.engine.set({ on: false }); audio.tyres.set(0);
    this.fx.park(c);
    c.setDriver(null);
    this.timeScale = 1; this.slow = 1; this.hitStop = 0;
    this.parked.push(c);
    if (this.parked.length > 4) { const old = this.parked.shift(); this.view.scene.remove(old.group); }
    this.endRace(false);
    this.car = null;
    if (this.rider) { clearPose(this.rider); this.view.scene.add(this.rider.root); this.rider.root.rotation.set(0, 0, 0); this.rider = null; }
    const lx = -Math.cos(c.yaw), lz = -Math.sin(c.yaw);
    if (c.flood != null) { const w = this.view.water.at(c.pos.x, c.pos.z, _wb); if (w) { c.pos.y = w.bed; c.pitch = -0.2; c.sync(); } } // (it settles on the bottom)
    if (c.spec.boat || c.flood != null) {
      // off a boat (or out of a sinking car): onto a bank or quay within a step or two of either side, else into the water
      const W = this.view.water;
      for (const d of [c.wid * 0.5 + 0.7, c.wid * 0.5 + 1.5]) for (const sd of [1, -1]) {
        const x = c.pos.x + lx * d * sd, z = c.pos.z + lz * d * sd;
        if (W.at(x, z, _wb)) continue;
        const g = this.view.standAtXZ(x, z, (c.surf ?? c.pos.y) + 2);
        if (g < (c.surf ?? c.pos.y) + 2.2) return { pos: new THREE.Vector3(x, g + 0.1, z), yaw: Math.PI - c.yaw };
      }
      const w = W.at(c.pos.x, c.pos.z, _wb);
      return { pos: new THREE.Vector3(c.pos.x + lx * (c.wid * 0.5 + 0.6), (w ? w.y : c.pos.y) - 0.3, c.pos.z + lz * (c.wid * 0.5 + 0.6)), yaw: Math.PI - c.yaw };
    }
    return { pos: new THREE.Vector3(c.pos.x + lx * (c.wid * 0.5 + 0.8), c.pos.y + 0.3, c.pos.z + lz * (c.wid * 0.5 + 0.8)), yaw: Math.PI - c.yaw };
  }

  // a boat of yours on the water near (x, z): right there if you're swimming, else the nearest water deep enough
  // within ~150 m, pointing away from the shore. null if there's none
  spawnBoat(x, z, type = 'jetski', yawHint = 0) {
    const W = this.view.water, need = (CARS[type]?.draft || 0.4) * 2 + 0.3;
    let best = null;
    const ok = (px, pz) => { const w = W.at(px, pz, _wb); return w && w.depth > need && w.shore > 2.5 ? w.shore : 0; };
    if (ok(x, z)) best = { x, z };
    for (let r = 6; r <= 150 && !best; r += 6) {
      let bs = 0;
      for (let k = 0, n = Math.ceil(r / 3); k < n; k++) {
        const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, sh = ok(px, pz);
        if (sh > bs) { bs = sh; best = { x: px, z: pz }; }
      }
    }
    if (!best) return null;
    // point it out over the water: the way the shore gets farther
    let yaw = yawHint, far = -1;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, w = W.at(best.x + Math.sin(a) * 12, best.z - Math.cos(a) * 12, _wb);
      const sh = w ? w.shore + 2 * Math.cos(a - yawHint) : -1;
      if (sh > far) { far = sh; yaw = a; }
    }
    const car = new Car(type, ownModel(type));
    const cu = locker.wrap(this.view.app.state.earth?.custom?.[type]);
    if (cu) car.applyCustom(cu);
    this.view.scene.add(car.group);
    const w = W.at(best.x, best.z, _wb);
    car.place(best.x, best.z, yaw, () => w.y);
    this.view.water.fx.splash(best.x, w.y, best.z, 0.35);
    this.enter(car);
    return car;
  }

  // the boats you left on the water ride the swell where they are
  floatParked(dt) {
    const W = this.view.water;
    for (const c of this.parked) {
      if (!c.spec.boat || !c.loaded) continue;
      if (c.pos.distanceToSquared(this.view.camera.position) > 600 * 600) continue;
      c.updateBoat(Math.min(dt, 0.05), { throttle: 0, steer: 0 }, { water: W, ground: (x, z) => this.view.standAtXZ(x, z, c.pos.y), cols: [] });
      c.vel.x *= Math.exp(-0.6 * dt); c.vel.z *= Math.exp(-0.6 * dt); // (a mooring, more or less)
    }
  }

  nearestParked(p, r = 4) {
    let best = null, bd = r;
    for (const c of this.parked) { if (c.flood != null) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (d < bd + (c.spec.boat ? c.len * 0.4 : 0)) { bd = d; best = c; } } // (a sunk car stays sunk)
    return best;
  }

  // on whatever stands parked beside you in the street: out of the scenery, and a real one under you
  takeStreet(p, yaw) {
    const S = this.street, r = S.near(p); if (!r) return false;
    const { car, at, yaw: as } = r.take();
    this.view.scene.add(car.group);
    car.place(at.x, at.z, as ?? S.facing(p, yaw), (a, b) => this.view.standAtXZ(a, b, at.y));
    this.enter(car); return true;
  }

  shift(dx, dz) {
    this.street.shift(dx, dz);
    for (const c of [this.car, ...this.parked]) if (c) { c.pos.x -= dx; c.pos.z -= dz; c.sync(); }
    if (this.race) for (const g of this.race.gates) { g.x -= dx; g.z -= dz; g.mesh.position.x -= dx; g.mesh.position.z -= dz; }
    if (this.race) for (let i = 0; i < this.race.path.length; i += 2) { this.race.path[i] -= dx; this.race.path[i + 1] -= dz; }
    this.colT = 0;
    this.fx.shift(dx, dz);
  }

  // ---------------- races
  startRace(id = 'street') {
    const c = this.car;
    if (!c) return false;
    const osm = this.view.osm, height = (r, i, u, x, z) => osm.roadHeightAt({ road: r, i, u, x, z }) - 0.3;
    // (the road the car is on, by its height: up on a viaduct that, under it the street)
    const up = osm.onMotorway(c.pos), hx = Math.sin(c.yaw), hz = -Math.cos(c.yaw), other = (r) => (r.cls === 'motorway') !== up;
    // (and the carriageway that goes the way it faces, where there are two)
    const against = (r) => { if (!r.oneway || (r.cls !== 'motorway' && r.cls !== 'trunk')) return false; const P = r.pts; let b = 0, bd = Infinity; for (let k = 0; k + 3 < P.length; k += 2) { const d = (P[k] - c.pos.x) ** 2 + (P[k + 1] - c.pos.z) ** 2; if (d < bd) { bd = d; b = k; } } return (P[b + 2] - P[b]) * hx + (P[b + 3] - P[b + 1]) * hz < 0; };
    const start = osm.nearestRoad(c.pos.x, c.pos.z, 24, 2.4, false, (r) => other(r) || against(r)) || osm.nearestRoad(c.pos.x, c.pos.z, 60, 2.4, false, other);
    if (!start) { emit('toast', { text: 'No road here to race on', kind: 'bad' }); return false; }
    // a course that drives: where one doesn't, that road is ruled out and another way tried; the last resort is the
    // best of them, up to where it went wrong
    const banned = new Set(), C = 16, grid = new Map();
    for (const r of osm.roads()) for (let j = 0; j < r.pts.length / 2; j++) { const k = Math.floor(r.pts[j * 2] / C) * 65536 + Math.floor(r.pts[j * 2 + 1] / C), l = grid.get(k); if (l) l.push([r, j]); else grid.set(k, [[r, j]]); }
    const near = (x, z) => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = grid.get((Math.floor(x / C) + i) * 65536 + Math.floor(z / C) + j); if (l) o.push(...l); } return o; };
    let best = null;
    for (let k = 0; k < 40; k++) {
      const R = routeFrom(start, c.yaw, height, banned, near);
      roundWalls(this.view, R);
      const bad = tryCourse(this.view, R, c.pos.y);
      if (bad) { // (its clean part, by the gates it passes)
        let l = 0; const far = []; for (let i = 0; i < bad.i; i += 2) l += Math.hypot(R.path[i + 2] - R.path[i], R.path[i + 3] - R.path[i + 1]);
        for (const g of R.gates) if (far.length < Math.floor(l / 180)) far.push(g);
        banned.add(R.on[bad.i / 2 + 1]);
        R.path = R.path.slice(0, bad.i + 2); R.on = R.on.slice(0, bad.i / 2 + 1); R.gates = far; R.len = far.length * 180;
      }
      if (!best || R.len > best.len + 1) best = R;
      if (!bad && R.gates.length >= 12) { best = R; break; }
      if (!bad) { const end = R.on[R.on.length - 1]; if (end === start.road) break; banned.add(end); } // (a dead end: back a road, and another way)
    }
    const { gates, len, path, on } = best;
    if (gates.length < 4) { emit('toast', { text: 'Not enough road here for a race · drive somewhere busier', kind: 'bad' }); return false; }
    this.endRace(false);
    for (const g of gates) {
      const r = Math.max(5, g.hw + 3);
      g.mesh = gateMesh(r);
      g.mesh.position.set(g.x, this.view.standAtXZ(g.x, g.z, g.y + 0.5), g.z);
      g.mesh.rotation.y = Math.atan2(g.dx, g.dz) + Math.PI / 2; // the arch spans the road
      g.mesh.visible = false;
      g.r = r;
      this.gateGroup.add(g.mesh);
    }
    // (a record per course: by where it starts and which way it goes, not its length alone)
    const at = this.view.info, g0 = gates[0];
    const key = `race:${id}:${Math.round(len / 100)}:${at.lat.toFixed(3)},${at.lon.toFixed(3)}:${(Math.round((Math.atan2(g0.dx, -g0.dz) * 4) / Math.PI) + 8) % 8}`;
    let rec = null;
    try { rec = +localStorage.getItem(`openspace_${key}`) || null; } catch {}
    this.race = { gates, len, path, next: 0, t: -3, key, best: rec, id, roads: new Set(on.map(roadId)) }; // (roads: StreetLife keeps their traffic thin)
    emit('toast', { text: `Street race · ${gates.length} gates · ${(len / 1000).toFixed(1)} km of real road`, kind: 'good' });
    return true;
  }

  endRace(done) {
    const R = this.race;
    if (!R) return;
    for (const g of R.gates) this.gateGroup.remove(g.mesh);
    this.race = null;
    this.view.gps?.guide(null);
    if (!done) return;
    const t = R.t, rec = !R.best || t < R.best;
    if (rec) try { localStorage.setItem(`openspace_${R.key}`, String(t)); } catch {}
    const reward = Math.round(80 + R.len / 20 + (rec ? 150 : 0));
    const s = this.view.app.state;
    s.wallet.credits += reward;
    emit('changed');
    if (this.car) this.view.life?.cheer?.(this.car.pos.x, this.car.pos.z, 60);
    emit('toast', { text: `Finish · ${t.toFixed(2)} s${rec ? ' · NEW BEST' : ` · best ${R.best.toFixed(2)} s`} · +${reward} credits`, kind: 'good' });
    haptic('heavy');
  }

  updateRace(dt) {
    const R = this.race;
    if (!R) return;
    R.t += dt;
    const c = this.car;
    R.gates.forEach((g, i) => {
      g.mesh.visible = i >= R.next && i < R.next + 3;
      if (g.mesh.visible) g.mesh.userData.mat.opacity = i === R.next ? 0.6 + 0.35 * Math.sin(this.view.time * 6) : 0.35;
    });
    R.on = this.view.gps?.guide(R.path, c.pos, this.view.time, R.on || 0) ?? 0; // (the way to go, on the road ahead)
    if (R.t < 0) { c.vel.multiplyScalar(0); return; } // countdown: hold at the line
    const g = R.gates[R.next];
    if (Math.hypot(c.pos.x - g.x, c.pos.z - g.z) < g.r + 1.5 && Math.abs(c.pos.y - g.y) < 7) {
      R.next++;
      haptic('light');
      if (R.next >= R.gates.length) this.endRace(true);
    }
  }

  get raceInfo() {
    const R = this.race;
    if (!R) return null;
    return { t: R.t, gate: R.next, gates: R.gates.length, best: R.best, km: R.len / 1000 };
  }

  // ---------------- per frame
  // spray and wake: a fan of spray off the bow and a rooster tail off the jet at speed, foam rings left along the
  // track, a slap when the hull lands; a car going in throws up a wall of water
  waterFx(dt, c) {
    const fx = this.view.water.fx;
    if (c.splashIn) { const w = this.view.water.at(c.pos.x, c.pos.z, _wb); if (w) fx.splash(c.pos.x, w.y, c.pos.z, c.splashIn); c.splashIn = 0; }
    if (!c.spec.boat || c.surf == null) return;
    const fwx = Math.sin(c.yaw), fwz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = Math.sin(c.yaw), y = c.surf;
    const sp = Math.abs(c.speed), k = c.wake || 0;
    if (c.slap) { fx.splash(c.pos.x, y, c.pos.z, Math.min(0.8, c.slap)); c.slap = 0; }
    if (c.air || sp < 1.5) fx.wakePoint(null); else fx.wakePoint(c.pos.x - fwx * c.len * 0.45, y, c.pos.z - fwz * c.len * 0.45, c.wid * 0.35);
    if (c.air) return;
    this.wakeT = (this.wakeT || 0) - dt;
    if (sp > 1.2 && this.wakeT <= 0) {
      this.wakeT = THREE.MathUtils.clamp(2.4 / sp, 0.06, 0.5);
      const sx = c.pos.x - fwx * c.len * 0.5, sz = c.pos.z - fwz * c.len * 0.5;
      fx.addRing(sx, y, sz, c.wid * 0.35, 0.8 + sp * 0.12, 3.2, 0.35 + 0.4 * k);
    }
    // the bow wave and the stern's spray
    const n = Math.random() < dt * 60 * k ? 1 + Math.floor(k * 3) : 0;
    for (let i = 0; i < n; i++) {
      const sd = Math.random() < 0.5 ? -1 : 1, bx = c.pos.x + fwx * c.len * 0.3 + rx * sd * c.wid * 0.45, bz = c.pos.z + fwz * c.len * 0.3 + rz * sd * c.wid * 0.45;
      fx.drop(bx, y + 0.1, bz, c.vel.x * 0.4 + rx * sd * (1.5 + sp * 0.12), 1 + sp * 0.07, c.vel.z * 0.4 + rz * sd * (1.5 + sp * 0.12), 0.7);
      if (c.spec.pose === 'bike' && k > 0.25) { // a jet ski's rooster tail
        const tx = c.pos.x - fwx * c.len * 0.5, tz = c.pos.z - fwz * c.len * 0.5;
        fx.drop(tx, y + 0.15, tz, c.vel.x * 0.3 - fwx * (2 + sp * 0.2) + (Math.random() - 0.5), 2.5 + sp * 0.12, c.vel.z * 0.3 - fwz * (2 + sp * 0.2) + (Math.random() - 0.5), 1.0);
      }
    }
  }

  // the cars round the board: the traffic, the patrol cars, yours, and those that stand in the street
  *about(c) { for (const t of this.view.life?.cars || []) if (t.live) yield t; yield* this.view.police?.cops || []; for (const t of this.parked) if (!t.spec.boat && !t.spec.board) yield t; yield* this.street.whole(c.pos); }
  // whoever could be drawing a light trail: you, the patrol cars, the traffic
  *fast(c) { if (!c.spec.boat) yield c; yield* this.view.police?.cops || []; for (const t of this.view.life?.cars || []) if (t.live) yield t; }

  update(dtReal, I, camera) {
    const c = this.car;
    // time: a few frames of hit-stop on a big crash; slow motion while flying high off a jump
    if (c.impact) { if (c.impact > 14) this.hitStop = 0.05 + Math.min(0.08, c.impact / 400); this.fx.sparkBurst(c, c.impact); c.impact = 0; }
    this.hitStop -= dtReal;
    const g0 = this.view.standAtXZ(c.pos.x, c.pos.z, c.pos.y);
    this.airT = c.air ? this.airT + dtReal : 0;
    const big = c.air && this.airT > 0.3 && c.pos.y - g0 > 2.5;
    this.slow += ((big ? 0.35 : 1) - this.slow) * Math.min(1, dtReal * (big ? 4 : 8));
    this.timeScale = this.hitStop > 0 ? 0.05 : this.slow;
    const dt = dtReal * this.timeScale;
    this.colT -= dt;
    if (this.colT <= 0) { this.view.osm.collidersNear(c.pos.x, c.pos.z, 120, this.cols); this.view.osm.postsNear(c.pos.x, c.pos.z, 60, this.cols); this.colT = 0.2; }
    // the road you are on, a little ahead (driveHelp.js lines you up with it)
    if (!c.spec.boat && (this.roadT = (this.roadT || 0) - dt) <= 0) {
      this.roadT = 0.12; const r = this.view.osm.nearestRoad(c.pos.x + c.vel.x * 0.35, c.pos.z + c.vel.z * 0.35, 14);
      this.road = r && r.d < r.road.hw + 1 ? r : null;
    }
    // the surface at the level the car is on: up on a bridge deck it stays on the deck, under it on the street
    const ground = (x, z) => this.view.standAtXZ(x, z, c.pos.y);
    // (a skateboard: the guard rails round you, to grind on)
    if (c.spec.board && (this.railT = (this.railT || 0) - dt) <= 0) { this.railT = 0.25; railsNear(this.view.osm, c.pos.x, c.pos.z, 14, (this.rails ||= [])); }
    if (c.spec.board) _pre.copy(c.vel);
    c.update(Math.min(dt, 0.05), { throttle: I.move.y, steer: I.move.x, jump: !!I.jump, handbrake: !!I.jump || I.lift < 0, boost: !!I.boost, help: true }, { ground, rails: c.spec.board ? this.rails : null, cols: this.cols, road: this.road, water: this.view.osm.roadTunnels.inside ? null : this.view.water, low: (x, z, y) => this.view.tooLow(x, z, y) });
    if (c.popped || c.locked) { haptic(c.locked ? 'medium' : 'light'); audio.play('kerb', { vol: c.locked ? 1 : 0.7, gap: 0.05 }); c.popped = c.locked = 0; }
    // a skateboard into a car, or a car into it: off you fly
    if (c.spec.board && !c.grind && !this.thrown) {
      const h = ranAtCar(c.pos, _pre, this.about(c));
      if (h) {
        this.thrown = true; const up = Math.min(3, 1 + Math.hypot(_pre.x, _pre.z) * 0.12), push = { x: _pre.x * 0.9 + h.vx * 0.6, z: _pre.z * 0.9 + h.vz * 0.6, up };
        haptic('heavy'); audio.hit(Math.min(1, h.into / 14)); audio.play('runover'); this.fx.sparkBurst(c, h.into);
        setTimeout(() => { this.thrown = false; if (this.car === c) this.view.wipeOut(push); }, 0);
      }
    }
    this.waterFx(dtReal, c);
    // a car that went into deep water: once it's filling, out you get, swimming
    if (c.flood != null && c.flood > 1.6 && !this.bailed) {
      this.bailed = true;
      emit('toast', { text: 'The car is flooding · swim for it', kind: 'bad' });
      haptic('heavy');
      setTimeout(() => { this.bailed = false; if (this.car === c) this.view.exitCar(); }, 0);
    }
    this.updateRace(dt);
    this.nearMisses(dt);
    this.rider?.update(dt);
    this.fx.update(dt, c, this.view.osm.U.uNight.value, ground, camera, this.view.time, this.view.osm.U.uWet.value);
    this.fx.trails.update(dt, this.fast(c), this.view.osm.U.uNight.value, camera);
    // sound (the gears and revs are audio/gearbox.js's)
    const slip = c.air || c.spec.boat ? 0 : c.slip || 0;
    audio.engine.set({ on: !c.spec.pedal && !c.wrecked && c.flood == null, type: c.type, v: c.speed, vmax: c.spec.vmax, throttle: c.speed < -0.5 ? -I.move.y : I.move.y, boost: !!I.boost, slip, air: !!c.air, health: c.health });
    audio.tyres.set(c.air || c.spec.boat || !c.slip ? 0 : c.skid || 0, c.speed, { body: c.spec.bike ? 1.14 : c.spec.wheelbase > 3.8 ? 0.78 : c.spec.grip > 9 ? 1.06 : 1, brake: c.air || c.spec.boat ? 0 : Math.max(0, c.speed > 1 ? -I.move.y : 0) });
    // chase camera: behind and above, swinging round with the car; drag to look around
    this.camT = (this.camT || 0) + I.lookX * 0.006;
    this.camT *= Math.exp(-1.5 * dt);
    const ky = 1 - Math.exp(-dt * 5);
    this.camYaw += Math.atan2(Math.sin(c.yaw - this.camYaw), Math.cos(c.yaw - this.camYaw)) * ky;
    const yaw = this.camYaw + this.camT, sp = Math.abs(c.speed);
    const long = c.spec.boat ? Math.max(0, c.len - 4.8) : 0; // (a long boat: the camera stands off further)
    // low and close behind a car, so the street stands up round you; up over a tall one's roof, and further off a long one
    const boat = c.spec.boat, over = boat ? 0 : Math.max(0, c.len - 5), tall = boat ? 0 : Math.max(0, (c.hgt || 1.4) - 1.6);
    const dist = (boat ? 7.5 : 6.3) + sp * (boat ? 0.05 : 0.02) + long * 1.1 + over * 0.9, hgt = (boat ? 2.6 : 1.9) + sp * 0.006 + long * 0.45 + tall * 1.15;
    const want = _v.set(c.pos.x - Math.sin(yaw) * dist, c.pos.y + hgt, c.pos.z + Math.cos(yaw) * dist);
    { const R = this.view.cameraRoom(want.x, want.z, c.pos.y + 1); want.y = Math.min(Math.max(want.y, R.lo + 0.8), R.hi - 0.5); }
    const ws = this.view.osm.roadTunnels.inside ? null : this.view.water.surfaceAt(want.x, want.z);
    if (ws != null) want.y = Math.max(want.y, ws + 0.8);
    // under a bridge (a boat on a river, a car on the street below): keep the camera beneath the deck, not inside it
    const deck = this.view.osm.streetAt(want.x, want.z, want.y + 3, want.y);
    if (deck != null && deck > c.pos.y + 1.6 && deck < want.y + 2.2) want.y = Math.max(c.pos.y + 0.9, Math.min(want.y, deck - 1.4));
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.addScaledVector(c.vel, boat ? 0 : dt * 0.6).lerp(want, 1 - Math.exp(-dtReal * 10));
    if (c.crash) { camera.position.x += (Math.random() - 0.5) * c.crash * 0.4; camera.position.y += (Math.random() - 0.5) * c.crash * 0.3; c.crash *= Math.exp(-dt * 6); if (c.crash < 0.02) c.crash = 0; }
    // it looks where you are going: further up the road with speed, into the bend, and it leans into it with the car
    const bend = boat ? 0 : THREE.MathUtils.clamp((c.aLat || 0) / G, -1, 1);
    this.camLean = (this.camLean || 0) + (bend - (this.camLean || 0)) * (1 - Math.exp(-dt * 3.5));
    const ahead = boat ? 4 : 6 + sp * 0.2, off = this.camLean * (1 + sp * 0.06);
    camera.lookAt(_f.set(c.pos.x + Math.sin(c.yaw) * ahead + Math.cos(c.yaw) * off, c.pos.y + (boat ? 1.2 : 1.45 + tall * 0.5), c.pos.z - Math.cos(c.yaw) * ahead + Math.sin(c.yaw) * off));
    if (Math.abs(this.camLean) > 0.001) camera.rotateZ(-this.camLean * 0.065);
    // speed widens the lens a little
    const fov = 60 + 14 * THREE.MathUtils.smoothstep(sp, 6, 45);
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dtReal * 3); camera.updateProjectionMatrix(); }
  }
}
