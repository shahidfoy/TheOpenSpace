import * as THREE from 'three';
import { vehicleModel, VEHICLE_SPECS } from './vehicleModels.js';
import { insidePoly } from '../osm/streetParkour.js';
import { emit } from '../../sim/state.js';
import { haptic } from '../../telegram.js';
import { setPose, clearPose } from '../chars/poses.js';
import { leftHandTraffic } from '../osm/streetLife.js';
import { DriveFx } from './driveFx.js';
import { audio } from '../../audio/audio.js';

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
  ambulance: { vmax: 46, accel: 6, brake: 8, steer: 0.5, grip: 6.5, wheelbase: 4.0, lat: 0.7, siren: true },
  firetruck: { vmax: 34, accel: 4, brake: 7, steer: 0.44, grip: 6, wheelbase: 5.7, lat: 0.5, siren: true },
  policebike: { vmax: 76, accel: 11, brake: 10, steer: 0.5, grip: 9.5, wheelbase: 1.45, bike: true, seat: 0.97, wid: 0.8, riderZ: 0.2, siren: true },
  // two wheels: lean into turns, a rider on the seat (seat: height of the saddle, m)
  motorbike: { vmax: 72, accel: 10.5, brake: 9.5, steer: 0.5, grip: 9, wheelbase: 1.45, bike: true, seat: 0.97, wid: 0.75, riderZ: 0.2 },
  moped: { vmax: 17, accel: 5, brake: 7.5, steer: 0.62, grip: 8, wheelbase: 1.22, bike: true, seat: 0.93, wid: 0.6, riderZ: 0.3 },
  bicycle: { vmax: 13, accel: 2.4, brake: 5.5, steer: 0.62, grip: 8, wheelbase: 1.05, bike: true, seat: 0.9, wid: 0.6, riderZ: 0.3, pedal: true },
};
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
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
  constructor(type) {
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
    vehicleModel(type).then((m) => {
      this.group.add(m);
      this.rig = m.userData.rig || null; // the Blender-kit vehicles: wheels, suspension, switchable lights
      if (this.paint != null && this.rig?.paint) { this.rig.paint.color.setHex(this.paint); this.rig.paintBase = this.rig.paint.color.clone(); } // a car taken from the traffic keeps its colour
      this.loaded = true;
      if (this.custom) this.applyCustom(this.custom);
      if (m.userData.size && !m.userData.proxy) { this.wid = this.spec.bike ? Math.min(0.9, m.userData.size.x) : Math.min(this.rig ? (m.userData.size.z > 6 ? 2.5 : 1.9) : 2.2, m.userData.size.x); /* (mirrors don't count) */ this.len = m.userData.size.z; }
    });
  }

  get wrecked() { return this.health <= 0; }

  // your garage's work on this car: paint (hex) and neon underglow (hex, or null)
  applyCustom(cu) {
    this.custom = cu;
    if (!this.loaded) return;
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
    for (const w of r.wheels) w.node.rotation.set(r.spin * (R0 / w.R), w.front ? -this.steer * (bike ? 0.6 : 1.3) : 0, 0);
  }

  get speed() { return this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw); } // signed, along the nose

  place(x, z, yaw, ground) {
    this.pos.set(x, ground(x, z), z);
    this.yaw = yaw; this.vel.set(0, 0, 0); this.air = false; this.hF = null;
    this.sync();
  }

  // I: { throttle -1..1, steer -1..1 (right +), handbrake, boost }; env: { ground(x, z), cols }
  update(dt, I, env) {
    const s = this.spec;
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let v = this.vel.x * fx + this.vel.z * fz; // forward
    let side = this.vel.x * rx + this.vel.z * rz;
    const vmax = s.vmax * (I.boost ? 1.25 : 1);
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
        if (step > 0) { this.vel.multiplyScalar(1 - Math.min(0.12, k * 0.08)); if (k > 0.4) { haptic('light'); audio.hit(Math.min(0.5, k * 0.4)); } }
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
      if (t > 0) v += (v < -0.5 ? s.brake : s.accel * (1 - Math.max(0, v) / vmax) * (I.boost ? 1.6 : 1)) * t * dt;
      else if (t < 0) v += (v > 0.5 ? -s.brake : -s.accel * 0.6 * (v < -s.vmax * 0.25 ? 0 : 1)) * -t * dt;
      // rolling resistance + air drag
      v -= Math.sign(v) * Math.min(Math.abs(v), (0.5 + 0.0016 * v * v) * dt);
      // slopes: gravity along the nose
      const slope = ((hFL + hFR) - (hRL + hRR)) / 2 / (2 * hb);
      v -= G * Math.sin(Math.atan(slope)) * dt;
      // steering: less lock at speed; yaw rate from the bicycle model
      const want = THREE.MathUtils.clamp(I.steer, -1, 1) * s.steer * (1 - 0.65 * Math.min(1, Math.abs(v) / 45));
      this.steer += (want - this.steer) * Math.min(1, dt * 8);
      let yawRate = (v * Math.tan(this.steer)) / s.wheelbase;
      // the tyres can only pull so hard: about 1 g for a road car, more for grippy ones. Asking for a tighter turn
      // than that at speed washes the front out (understeer, the tyres squeal) instead of the car turning on a pin.
      // The handbrake lets the rear step out, so a drift still rotates well past it.
      const cap = ((s.lat ?? (0.8 + s.grip * 0.035)) * G * (I.handbrake ? 1.7 : 1)) / Math.max(Math.abs(v), 1);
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
      const rollT = s.bike ? THREE.MathUtils.clamp(-Math.atan((v * yawRate) / G), -0.75, 0.75) : Math.atan(((hFR + hRR) - (hFL + hRL)) / 2 / (2 * hw));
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
    this.collide(env.cols);
    this.sync();
    this.animate(dt);
  }

  // three circles along the body against building outlines
  collide(cols) {
    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), r = this.wid * 0.5;
    let hit = 0;
    for (const k of [-0.32, 0, 0.32]) {
      const cx = this.pos.x + fx * this.len * k, cz = this.pos.z + fz * this.len * k;
      for (const b of cols) {
        if (b.min.y > this.pos.y + 1.4 || b.max.y < this.pos.y + 0.2) continue;
        if (cx < b.min.x - r || cx > b.max.x + r || cz < b.min.z - r || cz > b.max.z + r) continue;
        // nearest edge
        let best = Infinity, px = 0, pz = 0;
        const P = b.poly;
        for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) {
          const ax = P[j], az = P[j + 1], ex = P[i] - ax, ez = P[i + 1] - az, L = ex * ex + ez * ez;
          let u = L > 0 ? ((cx - ax) * ex + (cz - az) * ez) / L : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const qx = ax + ex * u, qz = az + ez * u, d = (cx - qx) ** 2 + (cz - qz) ** 2;
          if (d < best) { best = d; px = qx; pz = qz; }
        }
        const d = Math.sqrt(best), inside = insidePoly(P, cx, cz);
        if (!inside && d >= r) continue;
        // a building opened over a road (b.open): drive on under the opening
        if (b.open) { const o = b.open(inside ? cx : px, inside ? cz : pz); if (o != null && this.pos.y + 1.4 < o) continue; }
        let nx = inside ? px - cx : cx - px, nz = inside ? pz - cz : cz - pz;
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        const push = inside ? d + r : r - d;
        // scraping along a wall: sparks where the body touches it
        const tang = Math.abs(this.vel.x * -nz + this.vel.z * nx);
        if (tang > 4) this.scrape = { x: cx - nx * r, y: this.pos.y + 0.45, z: cz - nz * r, k: Math.min(1, tang / 20), nx, nz };
        this.pos.x += nx * push; this.pos.z += nz * push;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) { hit = Math.max(hit, -vn); this.vel.x -= 1.35 * vn * nx; this.vel.z -= 1.35 * vn * nz; this.vel.multiplyScalar(0.85); }
      }
    }
    if (hit > 7) {
      haptic(hit > 18 ? 'heavy' : 'medium');
      this.crash = Math.min(1, hit / 25);
      this.impact = hit; // the drive reads it (hit-stop, sparks), then clears it
      this.health = Math.max(0, this.health - (hit - 5) / 55);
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
function routeFrom(osm, start, carYaw, total = 2600, spacing = 180) {
  const fx = Math.sin(carYaw), fz = -Math.cos(carYaw);
  let road = start.road, i = start.i, dir = start.dx * fx + start.dz * fz >= 0 ? 1 : -1;
  const used = new Set([road]);
  const gates = [];
  let x = start.x, z = start.z, acc = 0, len = 0;
  const all = osm.roads();
  for (let guard = 0; guard < 400 && len < total; guard++) {
    const P = road.pts, n = P.length / 2;
    // walk this road to its end in `dir`
    let k = dir > 0 ? i + 1 : i;
    while (k >= 0 && k < n && len < total) {
      const nx = P[k * 2], nz = P[k * 2 + 1], d = Math.hypot(nx - x, nz - z);
      if (d > 0.01) {
        let t = 0;
        while (acc + d - t >= spacing) { t += spacing - acc; acc = 0; const u = t / d; gates.push({ x: x + (nx - x) * u, z: z + (nz - z) * u, dx: (nx - x) / d, dz: (nz - z) / d, hw: road.hw }); }
        acc += d - t; len += d;
      }
      x = nx; z = nz; k += dir;
    }
    if (len >= total) break;
    // connect: a road with a vertex within 14 m that heads on the way we're going
    const hx = gates.length ? gates[gates.length - 1].dx : fx, hz = gates.length ? gates[gates.length - 1].dz : fz;
    let best = null, bs = -Infinity;
    for (const r of all) {
      if (used.has(r)) continue;
      const Q = r.pts, m = Q.length / 2;
      for (let j = 0; j < m; j++) {
        const d = Math.hypot(Q[j * 2] - x, Q[j * 2 + 1] - z);
        if (d > 14) continue;
        for (const dd of [1, -1]) {
          const j2 = j + dd;
          if (j2 < 0 || j2 >= m) continue;
          const ex = Q[j2 * 2] - Q[j * 2], ez = Q[j2 * 2 + 1] - Q[j * 2 + 1], l = Math.hypot(ex, ez) || 1;
          const dot = (ex * hx + ez * hz) / l;
          if (dot < 0.15) continue;
          const score = dot + r.hw * 0.08 - d * 0.02;
          if (score > bs) { bs = score; best = { r, j, dd }; }
        }
      }
    }
    if (!best) break;
    road = best.r; dir = best.dd; used.add(road);
    x = road.pts[best.j * 2]; z = road.pts[best.j * 2 + 1];
    i = dir > 0 ? best.j : best.j - 1; // the walk above starts at i + 1 (forward) or i (backward)
  }
  return { gates, len };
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
    this.fx = new DriveFx(view.scene); // skid marks, tyre smoke, sparks, damage smoke, car lights, speed lines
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
      if (!t.live) continue;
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
  spawnNear(x, z, type = 'sedan', yawHint = 0) {
    const r = this.view.osm.nearestRoad(x, z, 300);
    const car = new Car(type);
    const cu = this.view.app.state.earth?.custom?.[type]; // your garage's paint and underglow
    if (cu) car.applyCustom(cu);
    this.view.scene.add(car.group);
    const hint = r ? this.view.osm.roadHeightAt(r) : undefined; // on a bridge: its deck, not the street below
    const ground = (a, b) => this.view.standAtXZ(a, b, hint);
    if (r) {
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
    // bikes carry your character on the saddle (loaded first if you arrived without walking)
    const mount = (ch) => {
      if (this.car !== car || !ch) return;
      car.group.add(ch.root);
      ch.root.position.set(0, car.spec.seat - ch.height * 0.5, car.spec.riderZ ?? 0.12);
      ch.root.rotation.set(0, Math.PI, 0); // the character faces +z, the bike -z
      ch.root.visible = true;
      // on a bicycle the legs turn the cranks, at a cadence that follows the road speed (one turn per ~2 m)
      let crank = 0;
      setPose(ch, car.spec.pedal ? 'bicycle' : 'bike', car.spec.pedal ? (H, dt) => {
        crank += (car.speed / 2.1) * Math.PI * 2 * dt;
        for (const [side, ph] of [['left', 0], ['right', Math.PI]]) {
          const a = Math.sin(crank + ph), b = Math.cos(crank + ph);
          const up = H.getNormalizedBoneNode(`${side}UpperLeg`), lo = H.getNormalizedBoneNode(`${side}LowerLeg`), ft = H.getNormalizedBoneNode(`${side}Foot`);
          if (up) up.rotation.x = 1.6 + 0.3 * a;
          if (lo) lo.rotation.x = -1.45 - 0.4 * a + 0.15 * b;
          if (ft) ft.rotation.x = 0.15 * b;
        }
      } : null);
      this.rider = ch;
    };
    if (car.spec.bike) { if (this.view.walk.ch) mount(this.view.walk.ch); else this.view.walk.loadChar().then(mount).catch(() => {}); }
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
    audio.engine.set({ on: false }); audio.tyres.set(0);
    this.fx.park(c);
    this.timeScale = 1; this.slow = 1; this.hitStop = 0;
    this.parked.push(c);
    if (this.parked.length > 4) { const old = this.parked.shift(); this.view.scene.remove(old.group); }
    this.endRace(false);
    this.car = null;
    if (this.rider) { clearPose(this.rider); this.view.scene.add(this.rider.root); this.rider.root.rotation.set(0, 0, 0); this.rider = null; }
    const lx = -Math.cos(c.yaw), lz = -Math.sin(c.yaw);
    return { pos: new THREE.Vector3(c.pos.x + lx * (c.wid * 0.5 + 0.8), c.pos.y + 0.3, c.pos.z + lz * (c.wid * 0.5 + 0.8)), yaw: Math.PI - c.yaw };
  }

  nearestParked(p, r = 4) {
    let best = null, bd = r;
    for (const c of this.parked) { const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  shift(dx, dz) {
    for (const c of [this.car, ...this.parked]) if (c) { c.pos.x -= dx; c.pos.z -= dz; c.sync(); }
    if (this.race) for (const g of this.race.gates) { g.x -= dx; g.z -= dz; g.mesh.position.x -= dx; g.mesh.position.z -= dz; }
    this.colT = 0;
    this.fx.shift(dx, dz);
  }

  // ---------------- races
  startRace(id = 'street') {
    const c = this.car;
    if (!c) return false;
    const start = this.view.osm.nearestRoad(c.pos.x, c.pos.z, 60);
    if (!start) { emit('toast', { text: 'No road here to race on', kind: 'bad' }); return false; }
    const { gates, len } = routeFrom(this.view.osm, start, c.yaw);
    if (gates.length < 4) { emit('toast', { text: 'Not enough road here for a race · drive somewhere busier', kind: 'bad' }); return false; }
    this.endRace(false);
    for (const g of gates) {
      const r = Math.max(5, g.hw + 3);
      g.mesh = gateMesh(r);
      g.mesh.position.set(g.x, this.view.groundAtXZ(g.x, g.z), g.z);
      g.mesh.rotation.y = Math.atan2(g.dx, g.dz) + Math.PI / 2; // the arch spans the road
      g.mesh.visible = false;
      g.r = r;
      this.gateGroup.add(g.mesh);
    }
    const key = `race:${id}:${Math.round(len / 100)}`;
    let best = null;
    try { best = +localStorage.getItem(`openspace_${key}`) || null; } catch {}
    this.race = { gates, len, next: 0, t: -3, key, best, id };
    emit('toast', { text: `Street race · ${gates.length} gates · ${(len / 1000).toFixed(1)} km of real road`, kind: 'good' });
    return true;
  }

  endRace(done) {
    const R = this.race;
    if (!R) return;
    for (const g of R.gates) this.gateGroup.remove(g.mesh);
    this.race = null;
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
    if (R.t < 0) { c.vel.multiplyScalar(0); return; } // countdown: hold at the line
    const g = R.gates[R.next];
    if (Math.hypot(c.pos.x - g.x, c.pos.z - g.z) < g.r + 1.5) {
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
    // the surface at the level the car is on: up on a bridge deck it stays on the deck, under it on the street
    const ground = (x, z) => this.view.standAtXZ(x, z, c.pos.y);
    c.update(Math.min(dt, 0.05), { throttle: I.move.y, steer: I.move.x, handbrake: !!I.jump || I.lift < 0, boost: !!I.boost }, { ground, cols: this.cols });
    this.updateRace(dt);
    this.nearMisses(dt);
    this.rider?.update(dt);
    this.fx.update(dt, c, this.view.osm.U.uNight.value, ground, camera, this.view.time);
    // sound: revs follow the road speed through a simple gearbox (cars) or rise straight up (bikes)
    const kmh = Math.abs(c.speed) * 3.6, bikeK = c.spec.bike && !c.spec.pedal;
    let rpm;
    if (bikeK) rpm = Math.min(1, kmh / 160);
    else { const top = c.spec.vmax * 3.6, gear = Math.min(5, Math.floor((kmh / top) * 5)); rpm = Math.min(1, ((kmh / top) * 5 - gear) * 0.75 + 0.12 + gear * 0.04); }
    // a wreck splutters: the revs drop and stumble
    if (c.health < 0.25) rpm = rpm * 0.6 + Math.random() * 0.12 * (1 - c.health * 4);
    audio.engine.set({ on: !c.spec.pedal && !c.wrecked, rpm, load: Math.max(0, I.move.y) * (I.boost ? 1 : 0.75), kind: bikeK ? 'bike' : 'car' });
    audio.tyres.set(c.slip || 0);
    // chase camera: behind and above, swinging round with the car; drag to look around
    this.camT = (this.camT || 0) + I.lookX * 0.006;
    this.camT *= Math.exp(-1.5 * dt);
    const ky = 1 - Math.exp(-dt * 5);
    this.camYaw += Math.atan2(Math.sin(c.yaw - this.camYaw), Math.cos(c.yaw - this.camYaw)) * ky;
    const yaw = this.camYaw + this.camT, sp = Math.abs(c.speed);
    const dist = 7.5 + sp * 0.05, hgt = 2.6 + sp * 0.01;
    const want = _v.set(c.pos.x - Math.sin(yaw) * dist, c.pos.y + hgt, c.pos.z + Math.cos(yaw) * dist);
    want.y = Math.max(want.y, this.view.groundAtXZ(want.x, want.z) + 0.8);
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.lerp(want, 1 - Math.exp(-dtReal * 10));
    if (c.crash) { camera.position.x += (Math.random() - 0.5) * c.crash * 0.4; camera.position.y += (Math.random() - 0.5) * c.crash * 0.3; c.crash *= Math.exp(-dt * 6); if (c.crash < 0.02) c.crash = 0; }
    camera.lookAt(_f.set(c.pos.x + Math.sin(c.yaw) * 4, c.pos.y + 1.2, c.pos.z - Math.cos(c.yaw) * 4));
    // speed widens the lens a little
    const fov = 62 + Math.min(14, sp * 0.18);
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dtReal * 3); camera.updateProjectionMatrix(); }
    this.fx.speedLines(dtReal, c, camera);
  }
}
