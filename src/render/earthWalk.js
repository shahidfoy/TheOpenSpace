import * as THREE from 'three';
import { VrmChar, CHARACTERS, lookKey } from './chars/vrmChar.js';
import { StreetParkour, insidePoly } from './osm/streetParkour.js';
import { HumanSword } from './chars/katana.js';
import { SwordFx } from './mech/swordFx.js';
import { worldOfHeight } from './chars/bullets.js';
import { carBodies, carHit } from './osm/carBodies.js';
import { haptic } from '../telegram.js';

// ON FOOT ON EARTH: your character (the one picked in the ship's wardrobe) walks, sprints, jumps, climbs and
// wall-runs anywhere on the real planet. The ground is the streamed terrain; the walls are the OpenStreetMap
// buildings around you, so every real building can be climbed and every roof stood on. Third-person camera,
// pulled in when a building gets between it and you. The character carries the training sim's katana and
// pistol (chars/katana.js): street fights are in osm/streetFight.js.

const CHAR_KEY = 'openspace_char2';
// THE SQUAD: the character picked in the wardrobe leads, the other two come along. 1 / 2 / 3 (or a portrait)
// switches who you play, each with their own health; in a fight the one coming in dashes in with an assist strike,
// and swapping just after a parry makes it a PERFECT ASSIST (slow motion, a heavy blow). A benched member makes
// the chain strike, and when the one you play goes down the next steps in.
export const ROLES = {
  rachael: { role: 'BLADE', col: '#e8343f', dmg: 1, daze: 1, line: 'Stay sharp.', assist: 'Behind you!' },
  remi: { role: 'SWIFT', col: '#36d6c8', dmg: 0.88, daze: 1.4, line: 'Too slow!', assist: 'Tag me in!' },
  emo: { role: 'BREAKER', col: '#ffb020', dmg: 1.32, daze: 0.85, line: 'Move.', assist: 'My turn.' },
};
export const SWAP_CD = 1.2;
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3();

export class EarthWalk {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.ch = null; this.ctrl = null;
    this.cols = []; this.colT = 0;
    this.camYaw = 0; this.camPitch = 0.1; this.camDist = 3.0;
    this.loading = null;
  }

  // the squad, the leader (the wardrobe's pick) first
  buildSquad() {
    let id = null;
    try { id = localStorage.getItem(CHAR_KEY); } catch {}
    const lead = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
    const order = [lead, ...CHARACTERS.filter((c) => c !== lead)].slice(0, 3);
    if (this.squad && this.squad.map((m) => m.def.id).join() === order.map((d) => d.id).join() && this.squad[0].key === this.keyOf(lead)) return;
    for (const m of this.squad || []) if (m.ch && m.ch !== this.ch) { this.view.scene.remove(m.ch.root); m.ch.dispose(); }
    this.squad = order.map((def) => ({ def, key: this.keyOf(def), ch: null, loading: null, hp: 100, down: false, ...ROLES[def.id] || ROLES.rachael,
      thumb: `${import.meta.env.BASE_URL}characters/${def.thumb}` }));
    this.cur = 0;
  }
  keyOf(def) {
    return lookKey(def, this.view.app.shipView?.look?.(def.id) || {});
  }
  loadMember(m) {
    return (m.loading ||= (async () => {
      const c = await VrmChar.loadLook(m.def, this.view.app.shipView?.look?.(m.def.id) || {});
      c.key = m.key;
      await c.warm(this.view.app?.renderer, this.view.scene, this.view.camera, this.view.app?.post?.composer?.readBuffer);
      c.root.visible = false;
      this.view.scene.add(c.root);
      m.ch = c;
      return c;
    })().catch((e) => { console.warn('squad member failed to load', m.def.id, e); m.loading = null; return null; }));
  }
  get member() { return this.squad?.[this.cur] || null; }

  async loadChar() {
    this.buildSquad();
    const m = this.member;
    if (this.ch && this.ch === m.ch) return this.ch;
    const c = await this.loadMember(m);
    this.attach(c);
    // the other two load in the background, one after the other
    setTimeout(() => { (async () => { for (const o of this.squad) if (!o.ch) await this.loadMember(o); })(); }, 2500);
    return c;
  }

  // play as character c: the body, and the katana and pistol on it
  attach(c) {
    if (this.ch && this.ch !== c) this.ch.root.visible = false;
    this.ch = c;
    if (!c.root.parent) this.view.scene.add(c.root);
    this.fx ||= new SwordFx(this.view.scene);
    this.sword?.dispose();
    this.sword = c.katana ? new HumanSword(c, this.fx, this.view.scene) : null;
    if (this.sword) {
      this.sword.flashCb = (col, a) => this.view.fight?.fx('flash', { col, a });
      this.sword.punchCb = (k) => { this.punch = Math.max(this.punch || 0, k); this.view.fight?.fx('punch', { k }); };
      this.sword.stopCb = (t) => { if (this.view.fight) this.view.fight.hitStop(t); else this.sword.hitstop = Math.max(this.sword.hitstop, t); };
      this.sword.world = worldOfHeight((x, z) => this.view.groundAtXZ(x, z));
    }
    return c;
  }

  // switch to squad member i. forced: the one you play went down (no cooldown). Returns true if it happened
  swapTo(i, fight, forced = false) {
    const P = this.ctrl, m = this.squad?.[i];
    if (!P || !m || i === this.cur || m.down || (!forced && (this.swapCd > 0 || !this.active))) return false;
    if (!m.ch) { this.loadMember(m); this.view.fight?.fx('squadwait', { name: m.def.name }); return false; }
    if (P.state === 'mantle' || P.state === 'climb') return false;
    P.action = null; // (a swap cuts into whatever move was on: the one coming in moves at once)
    const old = this.member;
    if (fight) old.hp = fight.hp;
    if (this.sword) this.sword.update(0, null, P, [], false); // sheathe
    const vel = P.vel.clone();
    this.cur = i;
    this.attach(m.ch);
    P.ch = m.ch; P.H = Math.max(1.2, m.ch.height * 0.95);
    P.vel.copy(vel);
    m.ch.root.visible = true;
    m.ch.play?.(P.grounded ? 'idle' : 'jump', { fade: 0.05 });
    this.swapCd = SWAP_CD;
    if (fight) { fight.hp = m.hp; fight.onSwap(P, old, m, forced); }
    return true;
  }

  // step out at scene point `pos`, facing `yaw` (radians, scene frame: 0 = -z / north)
  async start(pos, yaw) {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const c = await this.loadChar();
      this.ctrl = new StreetParkour(c, (x, z, hint) => this.view.standAtXZ(x, z, hint), (b, x, z) => this.view.osm?.roofAt(b, x, z) ?? null);
      this.ctrl.spawn(pos.clone(), yaw);
      this.safe = { pos: pos.clone(), yaw };
      this.camYaw = yaw + Math.PI; this.snap = true; // behind the character (same convention as the ship)
      c.root.visible = true;
      this.active = true;
      this.colT = 0;
    })().finally(() => { this.loading = null; });
    return this.loading;
  }

  stop() {
    this.active = false;
    if (this.sword && this.ctrl) this.sword.update(0, null, this.ctrl, [], false); // sheathe
    if (this.ch) this.ch.root.visible = false;
  }

  // floating-origin recentre
  shift(dx, dz) {
    if (!this.ctrl) return;
    this.ctrl.pos.x -= dx; this.ctrl.pos.z -= dz;
    this.safe.pos.x -= dx; this.safe.pos.z -= dz;
    this.colT = 0;
  }

  get pos() { return this.ctrl.pos; }

  // the foe the combat camera frames: the nearest one in the fight, within 12 m
  framed(P, fight) {
    let best = null, bd = 12;
    for (const c of fight.crews) {
      if (c.state !== 'fight') continue;
      for (const t of c.thugs) { const d = t.alive ? Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) : 99; if (d < bd) { bd = d; best = t; } }
    }
    return best;
  }

  // the water round you: a splash going in, rings off your strokes, a wake of ripples as you wade
  waterFx(dt, P) {
    const W = this.view.water, fx = W.fx;
    const w = W.at(P.pos.x, P.pos.z, this.wq ||= {});
    if (P.splash) { if (w) fx.splash(P.pos.x, w.y, P.pos.z, P.splash); P.splash = 0; }
    if (!w) return;
    const hs = Math.hypot(P.vel.x, P.vel.z);
    this.rippleT = (this.rippleT || 0) - dt;
    if (P.state === 'swim') {
      if (this.rippleT <= 0) {
        this.rippleT = hs > 0.4 ? (P.crawling ? 0.35 : 0.7) : 1.4;
        fx.addRing(P.pos.x, w.y, P.pos.z, 0.35, 0.7 + hs * 0.3, 1.8, hs > 0.4 ? 0.55 : 0.3);
        if (P.crawling) fx.burst(P.pos.x + Math.sin(P.yaw) * 0.7, w.y, P.pos.z + Math.cos(P.yaw) * 0.7, 6, 1.6, 0.5);
      }
    } else if (P.grounded && P.wet > 0.12 && hs > 0.8 && this.rippleT <= 0) {
      this.rippleT = 0.32;
      fx.addRing(P.pos.x, w.y, P.pos.z, 0.25, 0.9, 1.2, 0.4);
      if (hs > 4) fx.burst(P.pos.x, w.y, P.pos.z, 5, 1.8, 0.8);
    }
  }

  update(dt, I, camera, fight = null) {
    this.swapCd = Math.max(0, (this.swapCd || 0) - dt);
    if (I.squad) this.swapTo(I.squad - 1, fight);
    const P = this.ctrl, S = this.sword;
    this.colT -= dt;
    if (this.colT <= 0) { this.view.osm.collidersNear(P.pos.x, P.pos.z, 90, this.cols); this.view.osm.rail?.railsNear(P.pos.x, P.pos.z, 12, this.cols); this.colT = 0.25; }
    this.camYaw -= I.lookX * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004, -0.6, 1.2);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (I.zoom || 1), 1.8, 14);
    const g = this.view.cameraRoom(P.pos.x, P.pos.z, P.pos.y).lo;
    // the sword first: its hit-stop slows the body for a beat (C cycles the camera here, so K alone awakens)
    let pdt = Math.min(dt, 0.05);
    const swimming = P.state === 'swim';
    if (S && swimming) S.update(0, null, P, [], false); // (the blade stays sheathed in the water)
    else if (S) {
      S.camYaw = this.camYaw;
      if (fight?.counterT > 0 && (I.attack || I.attackHold) && S.act?.kind !== 'dash') fight.lunge(P);
      pdt = S.update(pdt, { ...I, rage: 0 }, P, fight ? fight.targets(P) : [], true);
      this.fx.update(dt);
    }
    // locked on: the camera swings round behind you to hold the target
    if (I.lookX || I.lookY) this.lookT = 0; else this.lookT = (this.lookT || 0) + dt;
    const foe = fight?.lock || (fight && this.framed(P, fight));
    this.fightK = THREE.MathUtils.clamp((this.fightK || 0) + (foe ? dt : -dt) * 1.5, 0, 1);
    if (fight?.lock) {
      const L = fight.lock.pos, want = Math.atan2(-(L.x - P.pos.x), -(L.z - P.pos.z));
      this.camYaw += Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw)) * Math.min(1, dt * 5);
      this.camPitch += (0.3 - this.camPitch) * Math.min(1, dt * 3);
    } else if (foe && this.lookT > 0.8) {
      // the soft lock: in a fight the camera eases round, only once you leave the stick alone, until the nearest foe
      // sits inside the middle of the frame (it never fights your hand)
      const L = foe.pos, want = Math.atan2(-(L.x - P.pos.x), -(L.z - P.pos.z)), off = Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw));
      const ex = Math.sign(off) * Math.max(0, Math.abs(off) - 0.45);
      this.camYaw += ex * Math.min(1, dt * 2.2);
      this.camPitch += (0.22 - this.camPitch) * Math.min(1, dt * 1.2);
    }
    const was = this._was ||= new THREE.Vector3(); was.copy(P.pos);
    // (the cars first: between one and a wall, the wall holds)
    const cars0 = carBodies(this.view, P.pos.x, P.pos.z, 8, (this.carBoxes ||= []));
    P.update(pdt, I, {
      boxes: cars0.length ? [...cars0, ...this.cols] : this.cols, camYaw: this.camYaw, killY: g - 60, spawn: this.safe,
      water: this.view.water,
    });
    if ((this.hitT = (this.hitT || 0) - dt) <= 0 && carHit(cars0, P)) { this.hitT = 1.2; haptic('heavy'); }
    // below the street, the passages' walls hold you: no floor of the railway under you there, back you go
    const rail = this.view.osm?.rail, under = P.pos.y < g - 1.8;
    if (under && rail && rail.floorAt(P.pos.x, P.pos.z, P.pos.y + 0.3) == null) { P.pos.x = was.x; P.pos.z = was.z; P.vel.x = 0; P.vel.z = 0; }
    this.waterFx(dt, P);
    // remember a safe spot to come back to after a bad fall
    if (P.grounded && P.state === 'ground') { this.safeT = (this.safeT || 0) + dt; if (this.safeT > 1) { this.safe.pos.copy(P.pos); this.safe.yaw = P.yaw; this.safeT = 0; } }

    // camera: orbit behind, pulled in front of buildings, kept above the ground
    const head = _v.copy(P.pos); head.y += P.H * 0.88;
    const dir = _d.set(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    // (fine steps, and a clear margin round the camera itself so the near plane never slices into a wall it slides along)
    // (a building opened over a road, b.open: below the opening it is not there)
    const cars = this.view.osm?.rail?.trains?.carsNear(head.x, head.z) || [];
    const inCar = (x, y, z) => cars.some(([cx, cz, c, s, w, l, y0, y1]) => y > y0 && y < y1 && Math.abs((x - cx) * c - (z - cz) * s) < w && Math.abs((x - cx) * s + (z - cz) * c) < l);
    const within = (b, x, y, z) => y > b.min.y && y < b.max.y && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && insidePoly(b.poly, x, z) && !(b.open && y < (b.open(x, z, y) ?? -Infinity));
    // (on a platform inside the station's own building, which the survey has in a dozen pieces: they are no walls to the
    // camera there. It sat in your head)
    const hall = this.view.osm?.rail?.floorAt(P.pos.x, P.pos.z, P.pos.y + 0.1) != null && this.cols.some((b) => within(b, head.x, head.y, head.z));
    const solid = (x, y, z) => (cars.length && inCar(x, y, z)) || (!hall && this.cols.some((b) => b.kind !== 'rail' && within(b, x, y, z)));
    const clear = (s) => { const x = head.x + dir.x * s, y = head.y + dir.y * s, z = head.z + dir.z * s; return !solid(x, y, z) && !solid(x + 0.22, y, z) && !solid(x - 0.22, y, z) && !solid(x, y, z + 0.22) && !solid(x, y, z - 0.22); };
    // a fight pulls the camera back a little, so you and the foes around you share the frame
    const want0 = this.camDist + 1.1 * this.fightK * THREE.MathUtils.smoothstep(this.camDist, 1.8, 3.5);
    let dist = want0;
    for (let s = 0.4; s < dist + 0.15; s += 0.15) if (!clear(Math.min(s, dist))) { dist = Math.max(0.3, s - 0.2); break; }
    const blocked = dist < want0 - 0.01;
    const want = head.clone().addScaledVector(dir, dist);
    if (under) { // in a passage: the camera stays close, under its ceiling
      want.copy(head).addScaledVector(dir, Math.min(dist, 2.4));
      want.y = THREE.MathUtils.clamp(want.y, P.pos.y + 0.5, P.pos.y + 2.9);
    } else { const R = this.view.cameraRoom(want.x, want.z, P.pos.y + 1); want.y = Math.min(Math.max(want.y, R.lo + 0.35), R.hi - 0.35); }
    const ws = this.view.water.surfaceAt(want.x, want.z); // (and never under the water)
    if (ws != null) want.y = Math.max(want.y, ws + 0.35);
    this.shakeOff ||= new THREE.Vector3();
    camera.position.sub(this.shakeOff); this.shakeOff.set(0, 0, 0);        // (last frame's shake comes off first)
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.lerp(want, 1 - Math.exp(-dt * 14));
    // eased out, never in: when a wall cuts in the camera jumps to the safe distance at once (no frames inside it)
    if (blocked && camera.position.distanceTo(head) > dist + 0.05) camera.position.sub(head).setLength(dist).add(head);
    // frame like the references: aim a little above the head, so you stand just below the middle of the screen with
    // the street ahead in view (less so when the camera is pulled in close or looks down from high)
    const aim = _a.copy(head); aim.y += 0.3 * THREE.MathUtils.smoothstep(dist, 0.8, 2.4) * (1 - THREE.MathUtils.smoothstep(this.camPitch, 0.5, 1.1));
    // the target's pull: the aim leans a quarter of the way toward the foe, so both stay in shot
    if (foe && this.fightK > 0) {
      const w = 0.25 * this.fightK * Math.min(1, 6 / Math.max(1, Math.hypot(foe.pos.x - head.x, foe.pos.z - head.z)));
      this.aimF ||= new THREE.Vector3();
      this.aimF.set(foe.pos.x, foe.pos.y + foe.height * 0.6, foe.pos.z);
      aim.lerp(this.aimF, w);
    }
    camera.lookAt(aim);
    // a slightly longer lens than the flight camera's (a portrait screen keeps the wide one)
    // (a heavy blow punches the lens in for a moment, in real time so it plays through the hit-stop)
    const rdt = this.view.fight ? dt / Math.max(0.03, this.view.fight.timeScale()) : dt;
    this.punch = Math.max(0, (this.punch || 0) - rdt * 4);
    const fov = (camera.aspect < 1 ? 62 : 55) - this.punch * 6;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, this.punch > 0 ? 1 : dt * 3); camera.updateProjectionMatrix(); }
    // the shake: a kick along the blow, then a jitter that dies away
    const sk = S?.shake || 0;
    if (sk > 0) {
      const k = sk * 0.07, D = S.shakeDir;
      this.shakeOff.set((Math.random() - 0.5) * k + (D ? D.x * k * 0.6 : 0), (Math.random() - 0.5) * k, (Math.random() - 0.5) * k * 0.5 + (D ? D.z * k * 0.6 : 0));
      camera.position.add(this.shakeOff);
    }
    camera.near = 0.08;
    // squeezed against a wall the camera would sit inside your head: hide the body instead
    if (this.ch) this.ch.root.visible = camera.position.distanceTo(head) > 0.75;
  }
}
