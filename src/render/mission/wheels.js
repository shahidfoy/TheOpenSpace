import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { UNLOCK } from '../../data/loot.js';
import { VEH_NAME } from '../../data/vehicles.js';
import { locker } from '../../sim/locker.js';
import { fit, fits } from '../drive/parts.js';

// DRIVING ON A MISSION, where the mission lets you (data/missions.js drive): one vehicle of your own waits where you are set
// down. You drive into the Ryfts with it: how hard it strikes them goes by how fast you are, and it costs the vehicle
// something, more against a big one. Their blows find it too, and you in it a little. Wrecked, you are out of it, and another
// comes after a while. What you have bolted on to it from earlier missions (drive/parts.js) counts here: the gun on the roof
// picks its own targets.
export const AGAIN_S = 45;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), RANK = { common: 0.05, elite: 0.3, ward: 0.35, miniboss: 0.62, boss: 0.75 };
// what of yours can come along, and which does (the board's VEHICLE row)
export const missionCars = (app, CARS) => (app.state.earth?.cars || []).filter((k) => CARS[k] && fits(CARS[k]));
export const missionCar = (app, CARS) => { const L = missionCars(app, CARS), w = app.state.earth?.missionCar; return L.includes(w) ? w : L.sort((a, b) => CARS[b].vmax - CARS[a].vmax)[0] || 'sedan'; };

export class Wheels {
  constructor(M) { this.M = M; this.on = !!M.mission.drive; this.car = null; this.hitAt = new Map(); this.gunT = 0; this.waitT = 0; this.shots = []; }
  get drive() { return this.M.view.drive; }
  get driving() { return this.on && this.drive.active && !!this.drive.car; }
  // brought round: by the start as it begins, else by you
  async bring(at, type = null) {
    if (!this.on) return null; const M = this.M, V = M.view, { Car, CARS } = await import('../drive/earthDrive.js'); if (M.over || V.mission !== M) return null;
    if (type && (!CARS[type] || !fits(CARS[type]))) { M.hud.warn('Not that one, not here'); return null; }
    type ||= missionCar(M.app, CARS); const spot = this.spot(at, type); if (!spot) { M.hud.warn('No room for it here'); return null; }
    const old = this.car; if (old && old !== this.drive.car) this.away(old); const { ownModel } = await import('../drive/vehicleModels.js').catch(() => ({}));
    const c = (this.car = new Car(type, ownModel?.(type) ?? null)), cu = locker.wrap(M.app.state.earth?.custom?.[type]); if (cu) c.applyCustom(cu); fit(c); c.setDriver(null);
    V.scene.add(c.group); c.place(spot.x + M.off.x, spot.z + M.off.z, spot.yaw, (a, b) => V.standAtXZ(a, b)); this.drive.parked.push(c); return c;
  }
  // clear ground near a place, along the street that is there
  spot(at, type) {
    const M = this.M, G = M.S.grid, V = M.view, r = V.osm.nearestRoad(at.x + M.off.x, at.z + M.off.z, 40), yaw = r ? Math.atan2(r.dx, -r.dz) : Math.PI - (at.yaw || 0), L = type === 'bus' || type === 'truck' || type === 'firetruck' ? 5 : 2.6;
    const free = (x, z) => G.open(x, z) && [-L, L].every((k) => G.open(x + Math.sin(yaw) * k, z - Math.cos(yaw) * k)) && [-1.6, 1.6].every((k) => G.open(x + Math.cos(yaw) * k, z + Math.sin(yaw) * k));
    for (let d = 4; d < 30; d += 1.6) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + d, x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d; if (free(x, z)) return { x, z, yaw }; }
    return null;
  }
  away(c) { c.group.removeFromParent(); this.drive.parked = this.drive.parked.filter((q) => q !== c); if (this.car === c) this.car = null; }
  // asked for from the menu
  call(type) {
    const M = this.M; if (!this.on) return M.hud.warn(M.mission.why || 'No driving on this one'); if (M.downed || this.driving) return; if (this.waitT > 0) return M.hud.warn(`The next one comes in ${Math.ceil(this.waitT)} s`);
    const m = M.mine(); if (m) { this.waitT = 20; if (type) M.app.state.earth.missionCar = type; this.bring(m, type).then((c) => { if (c) { audio.play('call', { vol: 0.6 }); M.hud.announce('YOUR RIDE IS HERE', VEH_NAME[c.type] || '', '#59d8ff'); } }); }
  }
  near(P) { return this.on && !this.driving ? this.drive.nearestParked(P, 3.6) : null; }
  getIn(c) { const V = this.M.view; if (!c || c.wrecked || V.walk.held || V.walk.loading) return; V.walk.sword?.temporal.stop(); V.walk.stop(); this.drive.enter(c); }
  out() { if (this.drive.active) this.M.view.exitCar(); }

  // ---------------- each frame at the wheel
  step(dt) {
    this.waitT = Math.max(0, this.waitT - dt); const M = this.M; this.fly(dt); if (!this.driving) return;
    const c = this.drive.car, W = M.view.walk, P = W.ctrl, S = M.S, v = c.speed, sp = Math.abs(v), fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    // (who you are to the mission is where the car is)
    if (P) { P.pos.copy(c.pos); P.yaw = Math.PI - c.yaw; P.vel.copy(c.vel); }
    const x = c.pos.x - M.off.x, z = c.pos.z - M.off.z, hl = c.len / 2, hw = c.wid / 2;
    for (const f of S.foes.values()) {
      if (f.st === 'dead' || f.st === 'rise') continue; const r = f.T.radius * (f.scale || 1), dx = f.x - x, dz = f.z - z; if (Math.abs(dx) + Math.abs(dz) > 14 + r) continue;
      if (f.T.hover > 1.3 && f.T.rank !== 'boss' && !(f.y < 0)) continue; // (over the roof)
      const along = dx * fx + dz * fz, side = dx * -fz + dz * fx, oa = Math.abs(along) - hl, os = Math.abs(side) - hw; if (oa > r || os > r || Math.hypot(Math.max(0, oa), Math.max(0, os)) > r) continue;
      const big = f.T.rank !== 'common', last = this.hitAt.get(f.id) || -9, into = sp * (oa > os ? 1 : 0.5);
      if (into > 5 && M.t - last > 0.55) {
        this.hitAt.set(f.id, M.t); const cost = RANK[f.T.rank] ?? 0.1, d = Math.min(400, (into * into * 0.2 + into * 3.4) * (c.ram || 1));
        M.link.claim({ t: 'hit', f: f.id, d: Math.round(d), m: 'h', z: Math.min(0.3, into / 90) }); M.foes.get(f.id)?.model.flash();
        c.health = Math.max(0, c.health - (big ? cost * 0.13 : 0.012) * (c.hurt || 1) * Math.min(1.6, into / 18)); c.vel.multiplyScalar(1 - Math.min(0.85, cost / Math.sqrt(c.ram || 1)));
        const at = _a.set(f.x + M.off.x, c.pos.y + 0.8, f.z + M.off.z); M.fx?.sparksAt(at, big ? 34 : 16, { color: f.T.color, speed: 6 + into * 0.4, life: 0.5, width: 0.045, floor: c.pos.y }); M.fx?.ring(at.setY(c.pos.y + 0.1), big ? 5 : 2.4, { color: f.T.color, life: 0.35 });
        audio.hit(Math.min(1, into / 24)); audio.play(big ? 'hitBig' : 'runover', { gap: 0.06 }); haptic(big ? 'heavy' : 'medium'); c.crash = Math.max(c.crash || 0, Math.min(0.8, into / 30) * (big ? 1 : 0.4));
      }
      // (a great one is not pushed aside: you are)
      if (big && (f.T.poise || f.T.rank === 'ward')) { const l = Math.hypot(dx, dz) || 1, push = Math.min(0.5, r + Math.min(hw, 1) - Math.max(0, Math.hypot(Math.max(0, oa), Math.max(0, os)))) * 0.35; c.pos.x -= (dx / l) * push; c.pos.z -= (dz / l) * push; }
    }
    if (this.hitAt.size > 60) this.hitAt.clear();
    this.gun(dt, c, x, z);
    if (c.wrecked) this.wreck(c);
  }
  // the gun on the roof: the nearest of them in the open, by itself
  gun(dt, c, x, z) {
    const g = c.gun, T = c.turret; if (!g) return; this.gunT -= dt; const S = this.M.S, M = this.M; let best = null, bd = 42;
    if (!(this.aimT > 0) || !S.foes.get(this.aimed) || S.foes.get(this.aimed).st === 'dead') { this.aimT = 0.3; for (const f of S.foes.values()) { if (f.st === 'dead' || f.st === 'rise' || f.st === 'idle' || f.shield) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd && S.grid.clear(x, z, f.x, f.z)) { bd = d; best = f; } } this.aimed = best?.id ?? null; } else this.aimT -= dt;
    const f = this.aimed != null ? S.foes.get(this.aimed) : null; if (T) { const to = f ? Math.atan2(f.x - x, f.z - z) + c.yaw - Math.PI : 0; T.rotation.y += Math.atan2(Math.sin(to - T.rotation.y), Math.cos(to - T.rotation.y)) * Math.min(1, dt * 12); T.position.z += (0 - T.position.z) * Math.min(1, dt * 12); }
    if (!f || this.gunT > 0) return; this.gunT = g.every; if (T) T.position.z = 0.12;
    const a = (T ? T.getWorldPosition(_a) : _a.copy(c.pos).setY(c.pos.y + 1.7)).clone(); a.y += 0.25; const b = M.at(f.x, f.z, f.T.hover + f.T.height * 0.5, _b).clone();
    M.link.claim({ t: 'hit', f: f.id, d: g.shot, m: 'g', z: 0 }); M.foes.get(f.id)?.model.flash(); this.bolt(a, b, UNLOCK[locker.worn('mount')]?.look.color ?? 0x6f8cff); audio.play('pistol', { vol: 0.4, rate: 1.25, gap: 0.04 });
    if (M.link.coop) M.link.claim({ t: 'shot', a: M.zone(a), b: M.zone(b), k: 'mount' }, true);
  }
  // a bolt on its way (the walk's own are not drawn while you drive)
  bolt(a, b, color) { let q = this.shots.find((s) => !s.m.visible); if (!q) { q = { m: new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.5), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })) }; q.m.frustumCulled = false; this.M.scene.add(q.m); this.shots.push(q); } q.m.material.color.setHex(color).multiplyScalar(2.2); q.a = a; q.b = b; q.t = 0; q.T = Math.max(0.03, a.distanceTo(b) / 120); q.m.position.copy(a); q.m.lookAt(b); q.m.visible = true; q.c = color; }
  fly(dt) { for (const q of this.shots) if (q.m.visible) { q.t += dt; q.m.position.lerpVectors(q.a, q.b, Math.min(1, q.t / q.T)); if (q.t >= q.T) { q.m.visible = false; this.M.fx?.sparksAt(q.b, 7, { color: q.c, speed: 6, life: 0.3, width: 0.03 }); } } }

  // a blow found the car: most of it stays in the metal
  struck(h) {
    const c = this.drive.car, M = this.M, open = c.stock?.bike || c.spec.bike; c.health = Math.max(0, c.health - (h.dmg / 130) * (c.hurt || 1)); M.fight.hp = Math.max(1, M.fight.hp - h.dmg * (open ? 0.5 : 0.14)); M.fight.hurtT = 0;
    c.crash = Math.max(c.crash || 0, 0.6); audio.hit(0.7); haptic('heavy'); M.fx?.sparksAt(_a.copy(c.pos).setY(c.pos.y + 1), 22, { color: 0xffb060, speed: 8, life: 0.5, width: 0.04, floor: c.pos.y }); if (h.rush || h.r > 8) { c.vel.multiplyScalar(0.4); }
  }
  wreck(c) {
    const M = this.M; this.waitT = AGAIN_S; M.fx?.sparksAt(_a.copy(c.pos).setY(c.pos.y + 1), 70, { color: 0xff8a3d, speed: 13, life: 0.9, width: 0.05, floor: c.pos.y }); M.fx?.ring(_a.setY(c.pos.y + 0.1), 7, { color: 0xff8a3d, life: 0.6 }); audio.play('hitBig', { rate: 0.5 });
    this.out(); this.car = c; M.hud.announce('IT IS DONE FOR', `Another can come in ${AGAIN_S} s: the menu, or G where this one stands`, '#ff8a3d');
  }
  // what the others are told: [kind, model, paint, pitch, roll]
  said() { if (!this.driving) return null; const c = this.drive.car, r = (v) => Math.round(v * 100) / 100; return [c.type, c.model || 0, c.custom?.paint ?? null, r(c.pitch), r(c.roll)]; }
  dispose() { if (this.driving) this.out(); if (this.car && this.drive.car !== this.car) this.away(this.car); for (const q of this.shots) { q.m.removeFromParent(); q.m.geometry.dispose(); q.m.material.dispose(); } this.shots = []; }
}
