import * as THREE from 'three';
import { Car } from './earthDrive.js';
import { vehicleModel } from './vehicleModels.js';
import { emit } from '../../sim/state.js';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { HEAT, LET_OFF, CALL, ESCALATE, starsAfter, gapOf, paceOf, Trail } from './chase.js';

// THE POLICE AND THE WANTED LEVEL. Crimes the city sees earn stars (0..5):
//   knocking someone down, carjacking, ramming a police car, running a red light in front of the police.
// What civilians report tops out at two stars; what the police see themselves at three; ramming them, five.
// HOW HARD THEY CHASE goes by the stars (chase.js): one star is a car that follows you with its lights on and lets you
// go after a while; from four on there are several, they nudge you now and then, and the helicopter comes, with a
// searchlight at night. They keep a distance behind a moving car, drive the way you drove, and know where you are only
// while they see you: out of sight, they make for where they saw you last, look about there and give up. Stop with one
// beside you for some seconds and you're busted (a fine, the stars gone).
//
//   police.crime(kind, x, z)      kinds: 'ped', 'jack', 'cop', 'red'
//   police.update(dt, player)     player: { pos, vel, car (or null on foot) }
//   police.info                   { stars, seen, bust 0..1 }

const SEE = 75; // how far a cop sees a crime (m)
const _v = new THREE.Vector3();

export class Police {
  constructor(view) {
    this.view = view;
    this.stars = 0;
    this.cops = [];
    this.heli = null;
    this.seenT = 0; this.lostT = 0; this.bustT = 0; this.chaseT = 0; this.coolT = {};
    this.cols = []; this.colT = 0;
    this.trail = new Trail(); // the way you drove
    this.last = null; // where they saw you last
    this.met = false; // has any of them seen you yet? (until then they come to where the call was)
    this.nextT = 0; this.slowT = 0;
    this.prev = null;
    this.info = { stars: 0, seen: false, bust: 0 };
  }

  // any police near (x, z) — pursuers or a patrol car in the traffic
  copNear(x, z, r = SEE, y = null) {
    const on = (c) => y == null || Math.abs(c.pos.y - y) < 4;
    for (const c of this.cops) if (on(c) && Math.hypot(c.pos.x - x, c.pos.z - z) < r) return true;
    for (const c of this.view.life.cars) if (c.live && c.type === 'police' && on(c) && Math.hypot(c.pos.x - x, c.pos.z - z) < r) return true;
    return false;
  }

  // y: its height, so people and patrol cars on the road over or under it don't see it
  crime(kind, x, z, y = null) {
    const now = performance.now() / 1000;
    if ((this.coolT[kind] || 0) > now) return; // one crime of a kind counts once every few seconds
    this.coolT[kind] = now + (kind === 'cop' ? 8 : 4);
    const cop = this.copNear(x, z, SEE, y);
    if (kind !== 'cop' && !cop && (kind === 'red' || !this.view.life.witnesses(x, z, y))) return; // nobody saw it
    const n = starsAfter(this.stars, kind, cop);
    if (cop || kind === 'cop') this.lostT = 0;
    if (n === this.stars) { if (this.stars === 1) this.chaseT = 0; return; }
    this.stars = n; this.lostT = 0; this.chaseT = 0; this.last = { x, z };
    emit('toast', { text: `${'★'.repeat(this.stars)} WANTED · ${{ ped: 'hit and run', jack: 'car theft', cop: 'assaulting an officer', red: 'ran a red light' }[kind]}`, kind: 'bad' });
    haptic('heavy');
    // the patrol car that saw it joins the chase
    for (const c of this.view.life.cars) {
      if (!c.live || c.type !== 'police' || Math.hypot(c.pos.x - x, c.pos.z - z) > 150 || this.cops.length >= this.want()) continue;
      this.view.life.park(c);
      this.addCop(c.pos.x, c.pos.z, c.yaw, c.pos.y);
    }
  }

  // a job that brings the police with it (a getaway): straight to n stars
  setStars(n) {
    if (this.stars >= n) return;
    this.stars = n; this.lostT = 0; this.chaseT = 0; this.met = false;
    emit('toast', { text: `${'★'.repeat(n)} WANTED`, kind: 'bad' });
    haptic('heavy');
  }

  want() { return HEAT[this.stars]?.cars || 0; }

  // hint: the height it is at (a patrol car, or the road it starts on), so on a bridge it starts on the deck
  addCop(x, z, yaw, hint) {
    const c = new Car('police');
    c.place(x, z, yaw, (a, b) => this.view.standAtXZ(a, b, hint));
    c.ai = { stuckT: 0, backT: 0, flash: Math.random() * 6 };
    this.view.scene.add(c.group);
    this.cops.push(c);
    return c;
  }

  // a pursuit car on a road out of sight, 80 to 130 m away, facing you: behind you if you are driving, not round the
  // next corner in front of you
  spawnCop(P, V) {
    const v = Math.hypot(V.x, V.z), back = Math.atan2(-V.z, -V.x);
    for (let i = 0; i < 6; i++) {
      const a = v > 5 ? back + (Math.random() - 0.5) * 2.4 : Math.random() * Math.PI * 2, d = 80 + Math.random() * 50;
      const r = this.view.osm.nearestRoad(P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 60);
      if (!r || Math.hypot(r.x - P.x, r.z - P.z) < 65) continue;
      const y = this.view.osm.roadHeightAt(r);
      if (this.view.life.seen(r.x, y ?? P.y, r.z)) continue;
      let yaw = Math.atan2(r.dx, -r.dz);
      if (Math.sin(yaw) * (P.x - r.x) - Math.cos(yaw) * (P.z - r.z) < 0) yaw += Math.PI;
      return this.addCop(r.x, r.z, yaw, y);
    }
    return null;
  }

  removeCop(c) {
    this.view.scene.remove(c.group);
    this.cops = this.cops.filter((q) => q !== c);
  }

  clear() {
    for (const c of [...this.cops]) this.removeCop(c);
    this.dropHeli();
    this.stars = 0; this.bustT = 0; this.lostT = 0; this.chaseT = 0; this.nextT = 0;
    this.met = false; this.last = null; this.trail.clear();
    audio.siren.set(0); audio.rotor.set(0);
  }

  update(dt, player) {
    const P = player.pos, V = player.vel;
    const life = this.view.life, night = this.view.osm.U.uNight.value;
    // red lights (driving only)
    if (player.car && this.prev) {
      if (Math.abs(player.car.speed) > 4 && life.signals.ranRed(this.prev.x, this.prev.z, P.x, P.z, player.car.yaw)
        && Math.abs(P.y - this.view.groundAtXZ(P.x, P.z)) < 2.6 && !this.view.osm.onMotorway(P)) this.crime('red', P.x, P.z, P.y); // (the light is the street's, not the viaduct's over it)
    }
    this.prev = player.car ? { x: P.x, z: P.z } : null;
    if (!this.stars) {
      if (this.cops.length || this.heli) this.clear();
      this.info.stars = 0; this.info.seen = false; this.info.bust = 0;
      return;
    }
    // building colliders around you, shared by every pursuer
    this.colT -= dt;
    if (this.colT <= 0) { this.view.osm.collidersNear(P.x, P.z, 220, this.cols); this.view.osm.postsNear(P.x, P.z, 160, this.cols); this.colT = 0.3; }
    const H = HEAT[this.stars], v = Math.hypot(V.x, V.z);
    this.trail.add(P.x, P.y, P.z);
    this.slowT = v < 3 ? this.slowT + dt : 0;
    const stopped = !player.car || this.slowT > 1.5; // (pulled up, not only braking for a corner)
    // they come one after the other, and none while they don't know where you are
    if ((this.nextT -= dt) <= 0 && this.cops.length < H.cars && !(this.met && this.lostT > 0)) this.nextT = this.spawnCop(P, V) ? 4 : 0.5;
    const lost = this.met && this.lostT > 0.8 && this.last, at = lost || P;
    let seen = false, near = Infinity;
    [...this.cops].forEach((c, i) => {
      const rx = P.x - c.pos.x, rz = P.z - c.pos.z, d = Math.hypot(rx, rz);
      if (Math.abs(P.y - c.pos.y) < 4) near = Math.min(near, d); // (no arrest from the street under your bridge)
      if (d < H.see) seen = true;
      // fallen far behind (or wrecked a while): out of the chase; the next one is some time coming
      if (d > (this.met ? 320 : 190) || (c.wrecked && (c.ai.deadT = (c.ai.deadT || 0) + dt) > 6)) { this.removeCop(c); this.nextT = Math.max(this.nextT, this.met ? 8 : 1); return; }
      const gap = gapOf(this.stars, i, this.chaseT), lunge = gap < H.gap;
      let tx = at.x - c.pos.x, tz = at.z - c.pos.z, pace = paceOf({ stars: this.stars, d, v, gap, stopped, foot: !player.car, coming: !this.met });
      const far = Math.hypot(tx, tz), way = lost || lunge || (stopped && d < 20) ? null : this.trail.ahead(c.pos.x, c.pos.y, c.pos.z, 8 + c.speed * 0.5);
      if (!lost) c.ai.search = false; else if (far < 18) c.ai.search = true; // (there, and you aren't: along the street, looking about)
      if (lost) pace = Math.min(H.top, c.ai.search ? 9 : 16);
      if (way) { tx = way.x - c.pos.x; tz = way.z - c.pos.z; }
      else if (far > 30 || c.ai.search) {
        // far off: follow the street it's on, on its own side, whichever way leads toward you (at the junctions the
        // nearest road becomes the cross street, and it turns)
        if ((c.ai.roadT = (c.ai.roadT || 0) - dt) <= 0) { c.ai.road = this.view.osm.nearestRoad(c.pos.x, c.pos.z, 25); c.ai.roadT = 0.25; }
        const r = c.ai.road;
        if (r) {
          const dl = Math.hypot(r.dx, r.dz) || 1, on = c.ai.search ? r.dx * Math.sin(c.yaw) - r.dz * Math.cos(c.yaw) : r.dx * tx + r.dz * tz;
          const s = on >= 0 ? 1 : -1, ux = (r.dx / dl) * s, uz = (r.dz / dl) * s, o = life.lht ? -2 : 2;
          tx = r.x + ux * 18 - uz * o - c.pos.x; tz = r.z + uz * 18 + ux * o - c.pos.z;
        }
      } else if (!stopped) { const lead = Math.min(1.2, d / 30); tx += V.x * lead; tz += V.z * lead; }
      // you come straight at it: it waits at its side of the road, and follows once you are past
      if (!lost && !stopped && this.stars < 4 && v > 5 && d < 60 && -rx * V.x - rz * V.z > 0.6 * d * v) pace = 0;
      const want = Math.atan2(tx, -tz), err = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
      const I = { throttle: THREE.MathUtils.clamp((pace - c.speed) / 3, -1, 1), steer: THREE.MathUtils.clamp(err * 2.2, -1, 1), handbrake: Math.abs(err) > 1.3 && c.speed > 8, boost: this.stars > 3 && d > 60 };
      if (I.throttle < 0 && c.speed < 1) I.throttle = 0; // (standing, not into reverse)
      // brake for the corner: the tyres hold about 1 g, so a sharp turn has to be taken slower (flat out, it slid
      // wide into the corner building)
      if (Math.abs(err) > 0.3 && c.speed > Math.max(9, 30 - Math.abs(err) * 25) + 2) I.throttle = -1;
      if (Math.abs(err) > 2.2 && d < 25 && pace > 1) { I.throttle = -1; I.steer = -I.steer; } // behind it: reverse round
      // stuck against a wall: back out
      if (c.ai.backT > 0) { c.ai.backT -= dt; I.throttle = -1; I.steer = -Math.sign(err || 1); }
      else if (I.throttle > 0.2 && Math.abs(c.speed) < 1.2) { if ((c.ai.stuckT += dt) > 1.2) { c.ai.backT = 1.1; c.ai.stuckT = 0; } }
      else c.ai.stuckT = 0;
      // the surface under each wheel at the level the car is on (a bridge deck, or the street under it)
      const ground = (a, b) => this.view.standAtXZ(a, b, c.pos.y);
      c.update(Math.min(dt, 0.05), I, { ground, cols: this.cols, low: (x, z, y) => this.view.tooLow(x, z, y) });
      if (player.car) this.ram(player.car, c);
      for (const o of this.cops) if (o !== c) this.ram(c, o, true);
      for (const t of life.cars) if (t.live && Math.abs(t.pos.x - c.pos.x) < 8 && Math.abs(t.pos.z - c.pos.z) < 8) life.bump(c, t, true);
      this.lamps(c, night, dt);
    });
    this.updateHeli(dt, P, night);
    if (this.heli && this.stars >= 4 && Math.hypot(this.heli.pos.x - P.x, this.heli.pos.z - P.z) < 120) seen = true;
    // the chase: at one star they tire of it, at two a long one brings a third; unseen long enough, they give up
    if (seen) {
      this.met = true; this.lostT = 0; this.chaseT += dt; this.last = { x: P.x, z: P.z };
      if (this.stars === 1 && this.chaseT > LET_OFF && !stopped) { emit('toast', { text: 'They let you off with a warning', kind: 'good' }); this.clear(); return; }
      if (this.stars === 2 && this.chaseT > ESCALATE) { this.stars = 3; this.chaseT = 0; emit('toast', { text: '★★★ The chase goes on · another unit', kind: 'bad' }); }
    } else if ((this.lostT += dt) > (this.met ? H.lose : CALL[this.stars])) { emit('toast', { text: this.met ? 'You lost them · wanted level cleared' : 'They never found you · wanted level cleared', kind: 'good' }); this.clear(); return; }
    // busted: stopped with a cop right beside you (on foot at the low levels you can run from it)
    const still = player.car ? Math.abs(player.car.speed) < 2 : this.stars > 2 || v < 3;
    if (near < (player.car ? 7.5 : 5) && still) this.bustT += dt; else this.bustT = Math.max(0, this.bustT - dt * 2);
    if (this.bustT > H.bust) { this.busted(); return; }
    audio.siren.set(this.stars ? Math.max(0, 1 - near / 160) : 0);
    this.info.stars = this.stars; this.info.seen = seen; this.info.bust = Math.min(1, this.bustT / H.bust);
  }

  busted() {
    const W = this.view.app?.state?.wallet;
    const fine = 150 * this.stars;
    if (W) { W.credits = Math.max(0, W.credits - fine); emit('changed'); }
    emit('toast', { text: `BUSTED · fined ${fine} credits`, kind: 'bad' });
    haptic('heavy');
    this.clear();
  }

  // car against car: two circles each, push apart, trade momentum; hard hits hurt
  ram(a, b, quiet = false) {
    if (Math.abs(a.pos.y - b.pos.y) > 2.6) return; // (one on a deck, the other in the street under it)
    const r = 1.05;
    const af = [Math.sin(a.yaw), -Math.cos(a.yaw)], bf = [Math.sin(b.yaw), -Math.cos(b.yaw)];
    for (const i of [-0.28, 0.28]) for (const j of [-0.28, 0.28]) {
      const ax = a.pos.x + af[0] * a.len * i, az = a.pos.z + af[1] * a.len * i;
      const bx = b.pos.x + bf[0] * b.len * j, bz = b.pos.z + bf[1] * b.len * j;
      let nx = ax - bx, nz = az - bz;
      const d = Math.hypot(nx, nz);
      if (d >= 2 * r || d < 1e-4) continue;
      nx /= d; nz /= d;
      const push = (2 * r - d) * 0.5;
      a.pos.x += nx * push; a.pos.z += nz * push; b.pos.x -= nx * push; b.pos.z -= nz * push;
      const vn = (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz;
      if (vn < 0) {
        const J = -vn * 0.6;
        a.vel.x += J * nx; a.vel.z += J * nz; b.vel.x -= J * nx; b.vel.z -= J * nz;
        if (-vn > 5) {
          for (const c of [a, b]) c.health = Math.max(0, c.health - ((-vn - 4) / 90) * (!quiet && c === a ? HEAT[this.stars]?.hurt ?? 1 : 1));
          if (!quiet) { a.crash = Math.min(1, -vn / 20); a.impact = -vn; audio.hit(Math.min(1, -vn / 22)); if (Math.abs(a.inThrottle || 0) > 0.1 && -(a.vel.x * nx + a.vel.z * nz) > 9) this.crime('cop', b.pos.x, b.pos.z, b.pos.y); /* only when you drove into them */ }
        }
      }
      a.sync(); b.sync();
    }
  }

  // the light bar: red and blue double flashes, headlights on
  lamps(c, night, dt) {
    const L = c.rig?.lights;
    if (!L) return;
    c.ai.flash += dt;
    const t = c.ai.flash % 0.8, on = (k) => (t > k && t < k + 0.07) || (t > k + 0.13 && t < k + 0.2);
    if (L.beaconR) L.beaconR.emissiveIntensity = on(0) ? 6 : 0.2;
    if (L.beaconB) L.beaconB.emissiveIntensity = on(0.4) ? 6 : 0.2;
    if (L.head) L.head.emissiveIntensity = night > 0.35 ? 2.2 : 0.4;
    if (L.brake) L.brake.emissiveIntensity = c.braking ? 2.4 : night > 0.35 ? 0.9 : 0.05;
    if (c.rig.paint) c.rig.paint.color.setHex(0x1a1b20).multiplyScalar(0.45 + 0.55 * c.health);
  }

  // the helicopter: circles over you at 4+ stars; at night a searchlight beam and a pool of light on the street
  updateHeli(dt, P, night) {
    if (this.stars < 4) {
      this.dropHeli();
      audio.rotor.set(0);
      return;
    }
    if (!this.heli) {
      const g = new THREE.Group();
      const h = { group: g, pos: new THREE.Vector3(P.x + 200, P.y + 60, P.z), yaw: 0, t: 0, rig: null };
      vehicleModel('heli').then((m) => { g.add(m); h.rig = m.userData.rig; });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1, 20, 1, true).translate(0, -0.5, 0),
        // front faces only: from inside the beam (the chase camera often is) it isn't drawn at all
        new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false }));
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      h.beam = beam; h.pool = pool;
      this.view.scene.add(g, beam, pool);
      this.heli = h;
      emit('toast', { text: '🚁 Police helicopter overhead', kind: 'bad' });
    }
    const h = this.heli;
    h.t += dt;
    const a = h.t * 0.25, R = 28;
    const tx = P.x + Math.cos(a) * R, tz = P.z + Math.sin(a) * R, ty = this.view.groundAtXZ(P.x, P.z) + 48;
    const k = 1 - Math.exp(-dt * 0.9);
    const vx = (tx - h.pos.x) * k, vz = (tz - h.pos.z) * k;
    h.pos.x += vx; h.pos.z += vz; h.pos.y += (ty - h.pos.y) * k;
    const want = Math.atan2(P.x - h.pos.x, -(P.z - h.pos.z));
    h.yaw += Math.atan2(Math.sin(want - h.yaw), Math.cos(want - h.yaw)) * (1 - Math.exp(-dt * 1.5));
    h.group.position.copy(h.pos);
    h.group.quaternion.setFromEuler(new THREE.Euler(-Math.min(0.25, Math.hypot(vx, vz) / dt * 0.01), -h.yaw, 0, 'YXZ'));
    if (h.rig) {
      for (const r of h.rig.rotors) r.node.rotation[r.axis] += dt * (r.axis === 'y' ? 28 : 40);
      const L = h.rig.lights;
      const f = h.t % 1;
      if (L.beaconR) L.beaconR.emissiveIntensity = f < 0.08 ? 6 : 0.2;
      if (L.beaconB) L.beaconB.emissiveIntensity = f > 0.5 && f < 0.58 ? 6 : 0.2;
      if (L.head) L.head.emissiveIntensity = night > 0.35 ? 4 : 0.5;
    }
    // the searchlight from the nose down to you
    const lit = night > 0.35;
    h.beam.visible = h.pool.visible = lit;
    if (lit) {
      const gy = this.view.groundAtXZ(P.x, P.z) + 0.15;
      const from = _v.set(h.pos.x, h.pos.y - 0.5, h.pos.z);
      const L = Math.hypot(P.x - from.x, gy - from.y, P.z - from.z);
      h.beam.position.copy(from);
      h.beam.scale.set(1, L, 1);
      h.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(P.x - from.x, gy - from.y, P.z - from.z).normalize());
      h.pool.position.set(P.x, gy, P.z);
    }
    audio.rotor.set(Math.max(0, 1 - Math.hypot(h.pos.x - P.x, h.pos.z - P.z) / 250));
  }

  dropHeli() {
    if (!this.heli) return;
    this.view.scene.remove(this.heli.group, this.heli.beam, this.heli.pool);
    this.heli = null;
  }

  shift(dx, dz) {
    for (const c of this.cops) { c.pos.x -= dx; c.pos.z -= dz; c.sync(); }
    if (this.heli) { this.heli.pos.x -= dx; this.heli.pos.z -= dz; }
    if (this.prev) { this.prev.x -= dx; this.prev.z -= dz; }
    if (this.last) { this.last.x -= dx; this.last.z -= dz; }
    this.trail.shift(dx, dz);
    this.colT = 0;
  }
}
