import * as THREE from 'three';
import { makeJunk } from './models.js';
import { glowSprite } from './shaders.js';
import { emit } from '../sim/state.js';
import { haptic } from '../telegram.js';

// RE-ENTRY DEBRIS: the last few kilometres of a decaying orbit. Between ~80 and 140 km, dead
// satellites, payload adapters and spent stages are sinking out of LEO and about to burn up. Your
// craft's tractor beam grabs anything you pass close to (the capture radius grows with speed, so a
// hypersonic pass still catches it); the salvage rides along and is delivered to Eden when you
// return to orbit. Pieces stream in ahead of the craft and are recycled once they fall behind, so
// the field is endless but the hold is not.

const BAND_LO = 82000, BAND_HI = 138000; // where the debris lives (m)
const BURN = 76000; // below this a piece burns up
const ACTIVE = 70000; // the field only exists while the craft is this high
const COUNT = 18;
const RES = { metal: 3, silicon: 2, ore: 0.6 }; // same mix as the LEO belt (bodies.js FIELDS.earth)
const COLD = new THREE.Color(0x9fd8ff), HOT = new THREE.Color(0xff8a3a);

const v = new THREE.Vector3(), fwdH = new THREE.Vector3(), side = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
function pickRes() {
  let x = Math.random() * Object.values(RES).reduce((a, b) => a + b, 0);
  for (const r in RES) if ((x -= RES[r]) <= 0) return r;
  return 'metal';
}

export class ReentryDebris {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.pieces = [];
    for (let i = 0; i < COUNT; i++) {
      const mesh = makeJunk(i);
      const scale = rnd(0.9, 1.7);
      mesh.scale.setScalar(scale);
      const glow = glowSprite(0x9fd8ff, 70, 1.4); // world-size beacon so a piece reads from kilometres away
      glow.material.opacity = 0.7;
      const g = new THREE.Group();
      g.add(mesh, glow);
      this.group.add(g);
      this.pieces.push({ g, mesh, glow, scale, vel: new THREE.Vector3(), spin: new THREE.Vector3().randomDirection().multiplyScalar(rnd(0.1, 0.5)), live: false, pull: -1, from: new THREE.Vector3(), res: 'metal', t: 0 });
    }
    this.hold = {};
    this.cap = 30;
    this.fullWarned = -99;
    this.time = 0;
    this.seeded = false;
  }

  total() { return Object.values(this.hold).reduce((a, b) => a + b, 0); }
  // hand the salvage over (on return to orbit) and empty the hold
  take() { const h = this.hold; this.hold = {}; return h; }
  reset() { this.seeded = false; for (const p of this.pieces) p.live = false; }
  // floating-origin recentre: the world moved by (-dx, -dz)
  shift(dx, dz) { for (const p of this.pieces) { p.g.position.x -= dx; p.g.position.z -= dz; p.from.x -= dx; p.from.z -= dz; } }

  // how far ahead pieces are seeded: a few seconds to ~15 s of travel
  range(speed) { return THREE.MathUtils.clamp(speed * 14, 4000, 90000); }

  spawn(p, pos, speed, fwd, initial) {
    fwdH.set(fwd.x, 0, fwd.z);
    if (fwdH.lengthSq() < 1e-6) fwdH.set(0, 0, -1);
    fwdH.normalize();
    side.set(-fwdH.z, 0, fwdH.x);
    const R = this.range(speed);
    const d = initial ? rnd(0.12, 1) * R : rnd(0.55, 1) * R;
    const lat = (Math.random() - 0.5) * 2 * (300 + speed * 0.09);
    p.g.position.copy(pos).addScaledVector(fwdH, d).addScaledVector(side, lat);
    p.g.position.y = THREE.MathUtils.clamp(pos.y + rnd(-500, 500), BAND_LO, BAND_HI);
    // slow drift relative to the flight corridor, and a steady sink: it's all coming down
    p.vel.set(rnd(-25, 25), rnd(-70, -15), rnd(-25, 25));
    p.g.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
    p.mesh.scale.setScalar(p.scale);
    p.res = pickRes();
    p.tons = 2 + Math.round(Math.random() * 4);
    p.live = true;
    p.pull = -1;
    p.g.visible = true;
  }

  // craft: world position, speed (m/s), forward unit vector. Returns HUD markers for the nearest pieces.
  update(dt, craftPos, speed, fwd, camera) {
    this.time += dt;
    const on = craftPos.y > ACTIVE;
    this.group.visible = on;
    if (!on) { this.seeded = false; return []; }
    if (!this.seeded) { for (const p of this.pieces) this.spawn(p, craftPos, speed, fwd, true); this.seeded = true; }
    const R = this.range(speed), capture = 120 + speed * 0.07; // ~650 m at orbital speed
    fwdH.set(fwd.x, 0, fwd.z).normalize();
    const full = this.total() >= this.cap;
    const near = [];
    for (const p of this.pieces) {
      if (!p.live) { this.spawn(p, craftPos, speed, fwd, false); continue; }
      // being reeled in by the tractor beam
      if (p.pull >= 0) {
        p.pull += dt / 0.45;
        const k = Math.min(1, p.pull);
        p.g.position.lerpVectors(p.from, craftPos, k * k);
        p.mesh.scale.setScalar(p.scale * (1 - 0.8 * k));
        p.glow.material.opacity = 0.9 * (1 - k);
        if (k >= 1) {
          const got = Math.min(p.tons, this.cap - this.total());
          if (got > 0) {
            this.hold[p.res] = (this.hold[p.res] || 0) + got;
            emit('toast', { text: `+${got} t ${p.res} salvaged · hold ${this.total()}/${this.cap} t`, kind: 'good' });
            haptic('light');
          }
          p.live = false;
        }
        continue;
      }
      p.g.position.addScaledVector(p.vel, dt);
      p.g.rotation.x += p.spin.x * dt; p.g.rotation.y += p.spin.y * dt; p.g.rotation.z += p.spin.z * dt;
      // the lower it sinks, the hotter it glows; below BURN it's gone
      const heat = 1 - THREE.MathUtils.smoothstep(p.g.position.y, BURN + 2000, 100000);
      p.glow.material.color.copy(COLD).lerp(HOT, heat).multiplyScalar(1.4 + heat * 1.6);
      p.glow.material.opacity = 0.7;
      v.copy(p.g.position).sub(craftPos);
      const dist = v.length();
      const ahead = v.dot(fwdH);
      // beacon keeps a readable size on screen however far away it is
      p.glow.scale.setScalar(Math.max(70 + heat * 60, dist * 0.02));
      if (p.g.position.y < BURN || ahead < -3000 || dist > R * 1.6) { p.live = false; continue; }
      if (dist < capture) {
        if (full) {
          if (this.time - this.fullWarned > 6) {
            this.fullWarned = this.time;
            emit('toast', { text: 'Salvage hold full · climb above 80 km and return to orbit to deliver it to Eden', kind: 'bad' });
          }
        } else { p.pull = 0; p.from.copy(p.g.position); }
      }
      near.push({ p, dist });
    }
    near.sort((a, b) => a.dist - b.dist);
    const W = innerWidth, H = innerHeight, out = [];
    for (const { p, dist } of near.slice(0, 3)) {
      v.copy(p.g.position).project(camera);
      const behind = v.z > 1;
      out.push({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, on: !behind && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, behind, label: 'SALVAGE', km: dist / 1000, kind: 'salvage' });
    }
    return out;
  }
}
