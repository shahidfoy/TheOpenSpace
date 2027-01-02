import * as THREE from 'three';
import { VrmChar, CHARACTERS } from '../chars/vrmChar.js';
import { HumanSword } from '../chars/katana.js';
import { CLASSES } from '../chars/classes.js';
import { lightUp } from '../chars/charLight.js';
import { Aura } from '../chars/aura.js';
import { cleanWear } from '../chars/arsenal.js';
import { clearPose, setPose } from '../chars/poses.js';
import { standOnWall } from '../chars/wallRun.js';
import { UNLOCK } from '../../data/loot.js';
import { sink } from '../osm/under/sunk.js';
import { defOfCode, isMade } from '../../creator/mine.js';
import { SwordFx } from '../mech/swordFx.js';
import { replay } from '../chars/bodyNet.js';
import { heightOf } from '../../sim/together.js';

// THE OTHERS in a mission, as they are on their own machines: their character, their weapon in their hand, the clip they
// are in and how far into it. Where they are comes from the mission (x, z, height over the street); out of one, from
// render/together.js (world: it gives the height itself, y).
const ROUND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const WEAPON = ['', 'sword', 'gun'], WARM_MS = 6000, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export class Mates {
  constructor(M) { this.M = M; this.list = new Map(); }
  update(dt) {
    const S = this.M.S; if (this.fx) this.fx.update(dt);
    for (const p of S.players.values()) {
      if (p.id === this.M.me || p.gone || this.M.squad?.has(p.id)) continue; // (an AI teammate this machine plays has a body already: squad.js)
      let m = this.list.get(p.id);
      const wear = this.M.app.missions.crew?.roster.find((r) => r.id === p.id)?.wear || [], key = `${p.char}|${p.cls}|${wear[2] || ''}|${wear[3] || ''}`;
      if (m && m.char !== key) { this.drop(m); m = null; }
      if (!m) { m = { id: p.id, char: key, wear, ch: null, pos: new THREE.Vector3(), clip: '' }; this.list.set(p.id, m); this.load(m, p); }
      this.step(m, p, dt);
    }
    for (const [id, m] of this.list) { const p = S.players.get(id); if (!p || p.gone) { this.drop(m); this.list.delete(id); } }
  }
  async load(m, p) {
    const V = this.M.view, made = isMade(p.char) && defOfCode(this.M.app.missions.crew?.roster.find((r) => r.id === p.id)?.made, p.char), def = made || (!isMade(p.char) && CHARACTERS.find((c) => c.id === p.char)) || CHARACTERS[0];
    try {
      const c = await VrmChar.loadLook(def, {}).catch((e) => { if (!made) throw e; console.warn('their own character could not be made here', e); return VrmChar.loadLook(CHARACTERS[0], {}); });
      lightUp(c);
      await Promise.race([c.warm(V.app.renderer, V.scene, V.camera, V.app.post?.composer?.readBuffer), wait(WARM_MS)]); // (a driver that never says it is done kept them out of the picture for good)
      if (m.off) { c.dispose(); return; }
      m.ch = c; V.scene.add(c.root); c.root.name = 'mission-mate';
      // (nobody has made the effects yet where you have not walked, but come driving, say: without them the friend was never there)
      if (!V.walk.fx) V.walk.fx = this.fx = new SwordFx(V.scene);
      if (c.katana) { m.sword = new HumanSword(c, V.walk.fx, V.scene, CLASSES.find((x) => x.id === p.cls) || CLASSES[0], cleanWear(p.cls, m.wear)); m.sword.legs = { leg: 0 }; }
      m.hook = c.onPose;
    } catch (e) { console.warn('a team-mate could not be drawn', e); if (m.off || (m.tries = (m.tries || 0) + 1) > 3) return; if (m.ch) { m.ch.root.removeFromParent(); m.ch.dispose(); m.ch = null; } await wait(2500 * m.tries); if (!m.off) this.load(m, m.p || p); }
  }
  step(m, p, dt) {
    const M = this.M, x = p.x + M.off.x, z = p.z + M.off.z;
    m.pos.set(x, heightOf(p, M.world, (a, b) => M.floor(a, b)), z); m.p = p;
    if (p.ride || m.wheel) this.wheel(m, p, dt);
    if (!m.ch) return;
    const [clip, time, speed, held, na, ga, aim, up, leg, rage] = p.anim || ['idle', 0, 1, 0];
    const c = m.ch; c.root.visible = !p.lost && !p.hid && !p.inside; if (!m.sat) { c.root.position.copy(m.pos); c.root.rotation.set(0, p.yaw + (leg || 0), 0); }
    if (m.sat) { /* (as they sit) */ } else if (p.down) { c.root.rotation.x = -1.45; c.root.position.y += 0.18; } else c.root.rotation.x = 0;
    if (m.sat && (!p.seat || m.sat !== p.on)) { m.sat = null; clearPose(c); c.onPose = m.hook || null; M.view.scene.add(c.root); c.root.position.copy(m.pos); c.root.rotation.set(0, p.yaw, 0); m.clip = ''; }
    if (p.seat) { p.seat(c, !m.sat); m.sat = p.on; } // (on a bench, a motorbike, behind somebody on one: render/together.js. p.on: what they are on, and it must be said, or they sit down anew each frame and are never seen to)
    sink(c.root, !!M.view.osm?.rail?.sunk(m.pos.x, m.pos.y, m.pos.z)); // (on a station's steps)

    // (running up a wall, awakened: feet to it, as on their own screen)
    const wall = Number.isFinite(na) && Number.isFinite(ga) && !p.down && !m.sat; if (wall) m.wall = [na, ga];
    m.wallK = Math.max(0, Math.min(1, (m.wallK || 0) + (wall ? dt * 7 : -dt * 6)));
    if (m.wallK > 0 && !m.sat && !p.down) standOnWall(c.root, m.wall[0], m.wall[1], m.wallK, 0.3, c.height * 0.95);
    if (m.sat) { /* (the saddle has them) */ } else if (speed === 0) this.led(m, c, clip, time, dt);
    else if (clip && (clip !== m.clip || m.led)) { m.clip = clip; m.led = false; c.play(clip, { fade: 0.12, time: time || 0, speed: speed ?? 1, restart: true }); }
    else if (c.current) { c.current.timeScale = speed ?? 1; if (Math.abs(c.current.time - time) > 0.4 && !/idle|run|walk|sprint/.test(clip)) c.current.time = time; } // (their stride as fast as it is by now, not as it was at the first step)
    const wear = M.app.missions.crew?.roster.find((r) => r.id === p.id)?.wear || [];
    (m.aura ||= new Aura(M.scene)).update(dt, c.root, c.height, UNLOCK[wear[1]]?.look || null);
    if (m.sword) {
      const s = m.sword, on = Number.isFinite(aim) && held === 2; s.skin = UNLOCK[wear[0]]?.look || null; s.now += dt; s.kit.stance = !!rage; s.updateLook(dt, m); s.hold(WEAPON[held] || ''); s.gun.userData.update?.(dt); s.ground = null; s.temporal.updateFace(dt);
      if (s.katana.userData.fold) { const f = Math.max(0, Math.min(1, s.foldK + (s.drawn ? -dt : dt) * 7)); if (f !== s.foldK) s.katana.userData.fold(s.foldK = f); } // (the scythe opens in the hand)
      // the gun arm up on what they aim at, the shot's kick, the bolts under way
      if (on) s.aimDir.set(Math.sin(aim) * Math.cos(up), Math.sin(up), Math.cos(aim) * Math.cos(up)); s.legs.leg = m.sat ? 0 : leg || 0;
      s.aimK += ((on ? 1 : 0) - s.aimK) * Math.min(1, dt * (on ? 22 : 7)); s.recoil = Math.max(0, s.recoil - dt * 7); s.bullets.update(dt); s.updateBeam(dt);
    }
    if (c.spring) c.spring.breeze = M.view.walk?.air || null; // (the same wind as in yours)
    c.update(dt);
    if (m.sword) m.sword.updateTrail(!!m.led && held === 1 && (m.pace || 0) > 0.3);
  }
  // a clip led by hand: every blow is a stretch of a longer clip, gone through now fast, now slow. Its time comes a few times a
  // second, and is followed evenly from one to the next. (Sent as if it ran by itself, a blow stood still or was over at once)
  led(m, c, clip, time, dt) {
    if (clip !== m.clip || !m.led || time < m.to - 0.02 || time - m.at > 1) { m.clip = clip; m.led = true; m.at = m.to = time; m.pace = 0; m.since = 0; c.play(clip, { fade: 0.08, time, speed: 0, restart: true }); }
    else { m.since += dt; if (time !== m.to) { m.pace = Math.min(8, (time - m.at) / Math.max(0.05, Math.min(0.15, m.since))); m.to = time; m.since = 0; } else if (m.since > 0.25) m.pace = 0; m.at = Math.min(m.to, m.at + m.pace * dt); }
    c.scrub(m.at);
  }
  // a friend at the wheel, on a mission (render/together.js draws those of the city): the vehicle where they are, and they in it
  wheel(m, p, dt) {
    const R = p.ride, out = () => { if (!m.wheel) return; m.wheel.car?.group.removeFromParent(); m.wheel = null; p.hid = false; if (p.onWheel) { p.seat = null; p.on = null; p.onWheel = false; } };
    if (!R || p.down) return out(); if (m.wheel && (m.wheel.k !== R[0] || (m.wheel.m && R[1] && m.wheel.m !== R[1]))) out();
    if (!m.wheel) { const w = (m.wheel = { k: R[0], m: R[1], car: null }); Promise.all([import('../drive/earthDrive.js'), import('../drive/ride.js')]).then(([{ Car, CARS }, ride]) => { if (m.wheel !== w || m.off) return; w.car = new Car(Object.hasOwn(CARS, w.k) ? w.k : 'sedan', w.m || null); w.ride = ride; if (R[2] != null) w.car.applyCustom({ paint: R[2] }); w.car.setDriver(p.char); this.M.view.scene.add(w.car.group); }).catch((e) => console.warn('a friend\'s car could not be drawn', e)); }
    const w = m.wheel, q = w.car; p.hid = true; if (!q) return; const v = q.speed; q.vel.copy(m.pos).sub(q.pos).divideScalar(Math.max(dt, 1e-3)); if (q.vel.length() > 120) q.vel.set(0, 0, 0); q.pos.copy(m.pos); q.yaw = Math.PI - p.yaw; q.pitch = R[3] || 0; q.roll = R[4] || 0; q.inThrottle = q.speed > v ? 1 : 0; q.sync(); q.animate(dt);
    if (q.spec.bike || q.spec.ride) { p.hid = false; p.on = q; p.onWheel = true; p.seat ||= (ch, first) => { const s = q.spec; if (w.ride.rides(q.type)) { if (first) w.ride.ride(q, ch); ch.root.position.set(0, 0, 0); ch.root.rotation.set(0, Math.PI, 0); return; } if (first) setPose(ch, s.pose); q.group.updateMatrixWorld(); q.group.localToWorld(ch.root.position.set(0, s.stand ? s.seat : s.seat - ch.height * 0.5, s.riderZ ?? 0.12)); ch.root.quaternion.copy(q.group.quaternion).multiply(ROUND); }; }
  }
  // what the weapon of one of them does (bodyNet.js)
  acted(id, L) { const m = this.list.get(id); if (m?.ch && !m.p?.lost) replay(L, m, this.M.view.walk?.fx, this.M.view.camera?.position); }
  // one of them used an art: the paper it leaves is left here too
  art(id, k, at = null) { const m = this.list.get(id); if (m?.sword && m.ch?.root.visible) m.sword.temporal.seen(String(k), m, at); }
  // for the lamps' sake: fallen, somebody to go to
  nearest(P, r) { let best = null; for (const p of this.M.S.players.values()) { const d = Math.hypot(p.x - P.x, p.z - P.z); if (p.id !== this.M.me && p.down && !p.lost && !p.gone && d < r) { r = d; best = p; } } return best; }
  drop(m) { m.off = true; m.wheel?.car?.group.removeFromParent(); m.wheel = null; m.aura?.clear(); m.sword?.dispose(); if (m.ch) { m.ch.root.removeFromParent(); m.ch.dispose(); m.ch = null; } }
  dispose() { for (const m of this.list.values()) this.drop(m); this.list.clear(); if (this.fx) this.fx.update(9); } // (what still hung in the air is over)
}
