import { busy } from '../ui/busy.js';
import { slideAlong } from './osm/under/slide.js';
import * as THREE from 'three';
import { VrmChar, CHARACTERS, lookKey, picOf } from './chars/vrmChar.js';
import { StreetParkour, insidePoly } from './osm/streetParkour.js';
import { SWIFT } from './chars/parkour.js';
import { HumanSword } from './chars/katana.js';
import { Aura } from './chars/aura.js';
import { CLASSES, classOf } from './chars/classes.js';
import { armsKey } from './chars/arsenal.js';
import { worldOfStreet } from './chars/sniperKit.js';
import { GunView } from './chars/gunView.js';
import { Stances } from './chars/stances.js';
import { Arrivals, Composer } from './vistas.js';
import { SwordFx } from './mech/swordFx.js';
import { worldOfHeight } from './chars/bullets.js';
import { carBodies, carHit } from './osm/carBodies.js';
import { trainCars, trainBoxes, trainHit } from './osm/trainBodies.js';
import { bumpPeople } from './osm/bumps.js';
import { StreetSeats } from './osm/streetSeats.js';
import { VendSpots } from './osm/vendSpots.js';
import { Sitter, placeOn } from './eden/seats.js';
import { PlayerDoll } from './chars/playerDoll.js';
import { nearestEdge } from './osm/ledge.js';
import { audio } from '../audio/audio.js';
import { lightUp } from './chars/charLight.js';
import { haptic } from '../telegram.js';
import { sink } from './osm/under/sunk.js';
import { breezeAt } from './chars/breeze.js';

// ON FOOT ON EARTH: your character (the one picked in the ship's wardrobe) walks, sprints, jumps, climbs and
// wall-runs anywhere on the real planet. The ground is the streamed terrain; the walls are the OpenStreetMap
// buildings around you, so every real building can be climbed and every roof stood on. Third-person camera,
// pulled in when a building gets between it and you. The character carries the training sim's katana and
// pistol (chars/katana.js): street fights are in osm/streetFight.js.

const CHAR_KEY = 'openspace_char2';
// THE SQUAD: the character picked in the wardrobe leads, the other two come along. 1 / 2 / 3 (or a portrait)
// switches who you play, each with their own health; in a fight the one coming in dashes in with an assist strike,
// and swapping just after a parry makes it a PERFECT ASSIST (slow motion, a heavy blow). A benched member makes
// the chain strike, and when the one you play goes down the next steps in. On a mission they are all out there at once, and it is
// the mission's to say who is who (render/mission/squad.js, `relay`).
export const ROLES = {
  rachael: { role: 'BLADE', col: '#e8343f', dmg: 1, daze: 1, line: 'Stay sharp.', assist: 'Behind you!' },
  remi: { role: 'SWIFT', col: '#36d6c8', dmg: 0.88, daze: 1.4, line: 'Too slow!', assist: 'Tag me in!' },
  toma: { role: 'BLADE', col: '#ee5a12', dmg: 1, daze: 1, line: 'Stay close.', assist: 'Got your back!' },
  sena: { role: 'SWIFT', col: '#ff2f8e', dmg: 0.88, daze: 1.4, line: 'Eyes on you.', assist: 'Left side!' },
  emo: { role: 'BREAKER', col: '#ffb020', dmg: 1.32, daze: 0.85, line: 'Move.', assist: 'My turn.' },
};
export const SWAP_CD = 1.2;
// WHERE YOU STAND IN THE PICTURE. true: left of the middle and head to foot, the camera at chest height looking a little up,
// so the street's far end is beside you and not behind your back. false: in the middle and closer, as it was. Fights, a
// target locked on, a phone held upright, the water and the passages under the street have the old framing either way.
export const OFF_CENTRE = true;
// (side: how far right of you the camera goes, per metre of its distance; far: its distance against the zoom's own; high: the
// height it circles, a share of yours; down: how much lower it flies than the zoomed-in camera, rad; up: how far above that
// height it aims, per metre of distance)
const WIDE = { side: 0.205, far: 1.22, high: 0.7, down: 0.1, up: 0.1 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const KNOCK = 4.2; // m/s: a car slower than this only shoves you aside
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3();

export class EarthWalk {
  constructor(view) {
    this.view = view;
    this.active = false;
    this.ch = null; this.ctrl = null;
    this.cols = []; this.railCols = []; this.colT = 0;
    this.seats = new StreetSeats(view); this.vends = new VendSpots(view); this.sat = null; this.doll = null; this.lowK = 0; // sitting on a bench; knocked down
    this.farCols = [];                    // (the walls as far as a rifle shoots)
    this.camYaw = 0; this.camPitch = 0.1; this.camDist = 3.0;
    this.loading = null;
    this.wideK = OFF_CENTRE ? 1 : 0; this.side = 0;
    this.arrivals = new Arrivals(view); this.composer = new Composer(view);
    this.compose = true; // (false: the camera never turns by itself; for taking pictures)
  }

  // the squad, the leader (the wardrobe's pick) first
  buildSquad() {
    if (this.relay) return;
    let id = null;
    try { id = localStorage.getItem(CHAR_KEY); } catch {}
    const lead = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
    const order = [lead, ...CHARACTERS.filter((c) => c !== lead)].slice(0, 3);
    if (this.squad && this.squad.map((m) => m.def.id).join() === order.map((d) => d.id).join() && this.squad[0].key === this.keyOf(lead)) return;
    for (const m of this.squad || []) if (m.ch && m.ch !== this.ch) { this.view.scene.remove(m.ch.root); m.ch.dispose(); }
    this.squad = order.map((def) => ({ def, key: this.keyOf(def), ch: null, loading: null, hp: 100, down: false, ...ROLES[def.id] || ROLES.rachael,
      thumb: picOf(def.thumb) }));
    this.squad.forEach((m) => this.roleOf(m));
    this.cur = 0;
  }
  // the class's own word for what they do, and its weight, over the character's
  roleOf(m) {
    const c = this.clsOf(m), R = ROLES[m.def.id] || ROLES.rachael;
    Object.assign(m, c.role ? { role: c.role, dmg: 1, daze: 1 } : { role: R.role, dmg: R.dmg, daze: R.daze });
  }
  // (what they fight with: their own, unless a mission's menu said otherwise)
  clsOf(m) { return (m?.cls && CLASSES.find((c) => c.id === m.cls)) || classOf(m?.def.id); }
  // the class of whoever is out there was changed (the menus): other weapons
  rearm() {
    this.squad?.forEach((m) => this.roleOf(m));
    if (!this.ch || !this.sword || this.sword.key === armsKey(this.clsOf(this.member))) return;
    if (this.ctrl) this.ctrl.action = null;
    this.attach(this.ch);
  }
  keyOf(def) {
    return lookKey(def, this.view.app.shipView?.look?.(def.id) || {});
  }
  loadMember(m) {
    return (m.loading ||= (async () => {
      const c = await VrmChar.loadLook(m.def, this.view.app.shipView?.look?.(m.def.id) || {});
      c.key = m.key;
      lightUp(c);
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
    if (this.ch && this.ch === m.ch) { this.rearm(); return this.ch; }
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
    this.sword = c.katana ? new HumanSword(c, this.fx, this.view.scene, this.clsOf(this.member?.ch === c ? this.member : { def: c.def })) : null;
    if (this.sword) this.take(this.sword);
    return c;
  }
  // this weapon is yours now: what it does shakes your screen, and your health is what it mends
  take(S) {
    this.sword = S;
    {
      this.sword.stance ||= new Stances(S.ch, this.view); this.sword.gun.visible = this.sword.kit.scope;
      this.sword.flashCb = (col, a) => this.view.fight?.fx('flash', { col, a });
      this.sword.punchCb = (k) => { this.punch = Math.max(this.punch || 0, k); this.view.fight?.fx('punch', { k }); };
      this.sword.stopCb = (t) => { if (this.view.fight) this.view.fight.hitStop(t); else this.sword.hitstop = Math.max(this.sword.hitstop, t); };
      this.sword.onHeal = (n) => { this.view.fight?.heal(n); if (!this.relay) for (const m of this.squad || []) if (!m.down && m !== this.member) m.hp = Math.min(100, m.hp + n); }; // (a medium's: for everyone you walk with)
      const ground = worldOfHeight((x, z) => this.view.groundAtXZ(x, z));
      this.sword.assist = true;
      this.sword.world = this.sword.kit.scope || this.sword.kit.sights ? worldOfStreet(ground, () => this.farCols) : ground;
      this.sword.onFire = () => this.gunView?.fired(); this.sword.onGunHit = (k) => this.gunView?.hit(k);
    }
  }

  // switch to squad member i. forced: the one you play went down (no cooldown). Returns true if it happened
  swapTo(i, fight, forced = false) {
    if (this.solo) return false; // (a mission with others: each of you is one)
    if (this.relay) return this.relay.swapTo(i, fight, forced);
    const P = this.ctrl, m = this.squad?.[i];
    if (!P || !m || i === this.cur || m.down || (!forced && (this.swapCd > 0 || !this.active))) return false;
    if (!m.ch) { busy.during(this.loadMember(m), m.def.name); this.view.fight?.fx('squadwait', { name: m.def.name }); return false; }
    if (P.state === 'mantle' || P.state === 'climb') return false;
    if (this.held) { if (!forced) return false; this.letGo(); } // (sitting, or down on the ground)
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
      this.ctrl.pace(SWIFT); this.ctrl.spawn(pos.clone(), yaw);
      this.safe = { pos: pos.clone(), yaw };
      this.camYaw = yaw + Math.PI; this.snap = true; // behind the character (same convention as the ship)
      c.root.visible = true;
      this.active = true;
      this.colT = 0;
    })().finally(() => { this.loading = null; });
    return this.loading;
  }

  stop() {
    this.active = false; this.letGo();
    if (this.view.fight) this.view.fight.breathK = 1;
    this.sword?.arts?.stop();
    this.lower();
    if (this.sword && this.ctrl) this.sword.update(0, null, this.ctrl, [], false); // sheathe
    if (this.ch) this.ch.root.visible = false;
    this.aura?.update(0, null); // (or it would stay standing where you got into the car)
  }

  // thrown, face the way you face (0: -z), push m/s; you get up by yourself
  fall(pos, face, push) {
    this.letGo(); if (!this.ch || !this.ctrl) return; const P = this.ctrl; P.pos.copy(pos); P.yaw = Math.PI - face; P.vel.set(0, 0, 0);
    this.doll = PlayerDoll.start(this.view, this.ch, P, null, null, push); this.snap = false; // (the camera comes along from where it was)
  }
  // the crosshair and the scope away, the mouse let go
  lower() { if (this.gunView) { this.gunView.hide(); this.view.app.input?.setAim?.(false); } }

  // floating-origin recentre
  shift(dx, dz) {
    if (!this.ctrl) return;
    this.ctrl.pos.x -= dx; this.ctrl.pos.z -= dz;
    this.safe.pos.x -= dx; this.safe.pos.z -= dz;
    this.doll?.shift(dx, dz); this.seats.list = []; if (this.sat) for (const p of [this.sat.from, this.sat.place, this.sat.seat]) { p.x -= dx; p.z -= dz; } this.aboard?.shift(dx, dz);
    this.colT = 0;
  }

  get pos() { return this.ctrl.pos; }

  // ---------------- not on your feet: on a bench, knocked down, or riding along with a friend (drive/aboard.js)
  get held() { return !!(this.sat || this.doll || this.aboard); }
  climbIn(A) { const P = this.ctrl; this.sword?.arts?.stop(); this.sword?.update(0, null, P, [], false); this.lower(); P.action = null; P.vel.set(0, 0, 0); this.ch.overlay = null; this.aboard = A; haptic('light'); }
  letGo() { this.aboard?.out(); if (this.doll) { this.doll.end(); this.doll = null; } if (this.sat) this.standUp(true); this.lowK = 0; }
  // the seat you could take from where you stand (osm/streetSeats.js)
  get seatNear() { const P = this.ctrl; return this.active && !this.loading && P?.grounded && P.state === 'ground' && !P.action && !this.held && !this.view.fight?.engaged(P.pos, 14) ? this.seats.near(P.pos) : null; }
  // the vending machine you stand before (osm/vendSpots.js)
  get vendNear() { const P = this.ctrl; return this.active && !this.loading && P?.grounded && P.state === 'ground' && !this.held && !this.view.fight?.engaged(P.pos, 14) ? this.vends.near(P.pos) : null; }
  sitDown() {
    const s = this.seatNear, P = this.ctrl; if (!s || !this.ch) return false;
    this.sword?.update(0, null, P, [], false); this.lower(); P.vel.set(0, 0, 0);
    this.sat = new Sitter(this.ch, s, placeOn(s, P.pos), P.pos, P.yaw, this.sword); P.pos.set(this.sat.place.x, s.y, this.sat.place.z); haptic('light'); return true;
  }
  standUp(now = false) {
    const s = this.sat; if (!s) return; if (!now) { s.stand(); return; }
    this.sat = null; s.sword?.sitWith(0, !!s.seat.soft); s.ch.onPose = s.was || null; const P = this.ctrl; P?.spawn(s.from, s.ch.root.rotation.y); if (P) { P.state = 'ground'; P.grounded = true; P.jumpHeld = true; }
  }
  seated(dt, I, fight) {
    const s = this.sat, P = this.ctrl; if (I.dodge || I.jump || I.attack || I.heavy || Math.hypot(I.move.x, I.move.y) > 0.35 || (fight && fight.hurtT < 0.1)) s.stand();
    if (s.update(dt)) this.standUp(true); else P.yaw = s.ch.root.rotation.y;
  }
  // run down by a car, or a car of a train: you go limp, lie where you come to rest, and get up again
  knockDown(c, down = false) {
    if (this.doll) return true; if (this.sat) this.standUp(true); const P = this.ctrl, F = this.view.fight, v = Math.hypot(c.vel?.x || 0, c.vel?.z || 0) || Math.abs(c.speed || 0);
    P.action = null; this.sword?.arts?.stop(); this.sword?.update(0, null, P, [], false); this.lower();
    const D = PlayerDoll.start(this.view, this.ch, P, c, down ? this.railCols : null); if (!D) return false;
    this.doll = D; P.vel.set(0, 0, 0); P.mantle = null; P.wall = null; this.ch.overlay = null;
    audio.play('runover', { vol: c.rail ? 1.2 : 1 }); haptic('heavy'); this.punch = 1; this.view.life?.panic(P.pos.x, P.pos.z, 13, null, P.pos.y);
    // (it hurts, and it never kills: that is left to a fight)
    if (F) { F.hurt(Math.max(0, Math.min(c.rail ? 40 : Math.min(30, v * 2), F.hp - 5))); F.graceT = 3; F.lock = null; }
    return true;
  }
  fallen(dt, I) {
    const D = this.doll, P = this.ctrl, up = !D.update(dt, !!(I.jump || I.dodge || I.attack || Math.hypot(I.move.x, I.move.y) > 0.35));
    P.pos.copy(D.s.pos); P.yaw = Math.PI - D.s.yaw; P.vel.set(0, 0, 0); if (!up) { P.state = 'ground'; P.grounded = true; return; }
    // (thrown where a tunnel has no floor to walk on: back to where you last stood)
    const p = D.s.pos, V = this.view; if (p.y < V.groundAtXZ(p.x, p.z) - 1.8 && V.osm?.rail?.under(p.x, p.z, () => true) && V.osm.rail.floorAt(p.x, p.z, p.y + 0.3) == null) p.copy(this.safe.pos);
    this.doll = null; P.spawn(D.s.pos, P.yaw); P.jumpHeld = true; if (!D.body.gone) { P.state = 'ground'; P.grounded = true; }
  }

  // the foe the combat camera frames: the nearest one in the fight, within 12 m
  framed(P, fight) {
    let best = null, bd = 12;
    for (const c of fight.sides) {
      if (c.state !== 'fight') continue;
      for (const t of c.thugs) { const d = t.alive ? Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) : 99; if (d < bd) { bd = d; best = t; } }
    }
    return best;
  }

  // the water round you: a splash going in, rings off your strokes, a wake of ripples as you wade
  // what stands where a stair to a station goes down is not there any more (nor drawn: shading/common.js clearWays)
  clearCols() {
    const rail = this.view.osm.rail; if (!rail) return; let n = 0;
    for (const b of this.cols) { const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2; if (b.max.x - b.min.x < 4 && b.max.z - b.min.z < 4 && rail.under(x, z, (U, lx, lz) => U.inOpening(lx, lz))) continue; this.cols[n++] = b; }
    this.cols.length = n;
  }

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
    const P = this.ctrl, S = this.sword, held = this.held;
    // the wind of the day in your hair and clothes, in gusts. Below the street there is none
    const below = this.view.osm?.roadTunnels?.inside || P.pos.y < this.view.cameraRoom(P.pos.x, P.pos.z, P.pos.y).lo - 1.8;
    this.airK = (this.airK ?? 1) + ((below ? 0 : 1) - (this.airK ?? 1)) * Math.min(1, dt * 2);
    breezeAt((this.air ||= new THREE.Vector3()), this.view.osm?.U?.uTime.value ?? performance.now() / 1000, this.view.wx, this.airK, P.pos); // (on the trees' clock: the gust that leans them over is the one you feel)
    if (this.ch?.spring) this.ch.spring.breeze = this.air;
    // a rifle out, or the Duelist's pistol: the crosshair and the mouse to move it, the view over the shoulder or, aiming, from the
    // eyes (through the scope, or with the pistol held up before you)
    const kit = S?.kit.scope || S?.kit.sights ? S.kit : null, out_ = !!kit?.gun && P.state !== 'swim' && !held, rifle = out_ && kit.scope;
    let ads = 0, sens = 1;
    if (kit) {
      const G = (this.gunView ||= new GunView()), aim = G.aiming(I, out_ ? kit : null);
      ads = G.update(dt, out_, aim, { lookX: I.lookX, lookY: I.lookY, kit, on: S.aimOn, speed: Math.hypot(P.vel.x, P.vel.z) / 4 });
      sens = G.sens(kit); G.begin(camera);
      this.view.app.input?.setAim?.(out_ && !this.view.app.hud?.panel);
      S.aim = out_ ? G.ray() : null; S.cam = camera; S.vm = G.vm; S.ads = ads > 0.05; S.locked = fight?.lock || null;
    } else if (this.gunView && !this.gunView.el.hidden) this.lower();
    const lock = ads > 0.05 ? null : fight?.lock || null;
    this.colT -= dt;
    if (this.colT <= 0) { this.view.osm.collidersNear(P.pos.x, P.pos.z, 90, this.cols); this.railCols.length = 0; this.view.osm.rail?.railsNear(P.pos.x, P.pos.z, 12, this.railCols); this.view.osm.roadTunnels.walls(P.pos.x, P.pos.z, 12, this.railCols); this.clearCols(); this.cols.push(...this.railCols); if (out_) this.view.osm.collidersNear(P.pos.x, P.pos.z, 130, this.farCols); else if (kit?.sights) this.farCols.length = 0; /* (its shots between the cuts are close ones) */ this.colT = 0.25; }
    this.camYaw -= I.lookX * 0.006 * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + I.lookY * 0.004 * sens, out_ ? -1.1 : -0.6, 1.2);
    this.camDist = THREE.MathUtils.clamp(this.camDist * (I.zoom || 1), 1.8, 14);
    const g = this.view.cameraRoom(P.pos.x, P.pos.z, P.pos.y).lo;
    // the sword first: its hit-stop slows the body for a beat (C cycles the camera here, so B alone awakens)
    let pdt = Math.min(dt, 0.05);
    const swimming = P.state === 'swim';
    if (S && (swimming || held)) S.update(0, null, P, [], false); // (the blade stays sheathed in the water)
    else if (S) {
      S.camYaw = this.camYaw;
      if (!rifle && ads < 0.05 && fight?.counterT > 0 && (I.attack || I.attackHold) && S.act?.kind !== 'dash') fight.lunge(P);
      pdt = S.update(pdt, { ...I, rage: 0 }, P, fight ? fight.targets(P, rifle ? 130 : out_ ? 90 : 30) : [], true);
      this.fx.update(dt);
    }
    if (fight) fight.breathK = Math.min(S?.arts?.calm ?? 1, S?.temporal?.calm ?? 1); // (you move at your own pace while the street slows)
    if (S?.stance) S.stance.P = P;
    // locked on: the camera swings round behind you to hold the target
    if (I.lookX || I.lookY) this.lookT = 0; else this.lookT = (this.lookT || 0) + dt;
    const foe = lock || (fight && !rifle && ads < 0.05 && this.framed(P, fight)); // (with a rifle, or aiming, the aim is your own)
    this.fightK = THREE.MathUtils.clamp((this.fightK || 0) + (foe ? dt : -dt) * 1.5, 0, 1);
    if (lock) {
      const L = lock.pos, want = Math.atan2(-(L.x - P.pos.x), -(L.z - P.pos.z));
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
    // (down in a station, or on its steps, only what stands there is in your way: the buildings' walls over it reach down
    // through it, and you climbed them back up to the street. Its platforms too: the traffic overhead ran you down there)
    const sub = this.view.osm?.rail, down = !!sub?.under(P.pos.x, P.pos.z, (U, x, z) => P.pos.y < g - 0.1 && U.inWell(x, z)) || !!sub?.inStation(P.pos.x, P.pos.y, P.pos.z);
    const cars0 = down || this.aboard ? [] : carBodies(this.view, P.pos.x, P.pos.z, 8, (this.carBoxes ||= []));
    // (and the trains, wherever you are: beside a platform, on a level crossing, on the rails)
    const run = trainCars(this.view, P.pos.x, P.pos.z, 4), rolling = trainBoxes(run, (this.trainBox ||= [])), over = !this.doll && !this.aboard && trainHit(run, P.pos);
    if (over) this.knockDown(over, down);
    const boxes = down ? (rolling.length ? [...rolling, ...this.railCols] : this.railCols) : cars0.length || rolling.length ? [...rolling, ...cars0, ...this.cols] : this.cols;
    if (this.doll) this.fallen(pdt, I); else if (this.sat) this.seated(pdt, I, fight); else if (this.aboard) this.aboard.update(pdt, I); else P.update(pdt, I, {
      boxes, camYaw: this.camYaw, killY: g - 60, spawn: this.safe,
      water: this.view.osm.roadTunnels.inside ? null : this.view.water,
    });
    if (!this.held) {
      // (standing on a train's roof you go where it goes)
      if (P.grounded) for (const b of rolling) if (Math.abs(P.pos.y - b.top) < 0.12 && insidePoly(b.poly, P.pos.x, P.pos.z)) { P.pos.addScaledVector(b.car.vel, pdt); break; }
      if (bumpPeople(this.view.life, P, (x, z) => !boxes.some((b) => P.pos.y + P.H > b.min.y && P.pos.y < b.max.y - 0.45 && x > b.min.x - P.R && x < b.max.x + P.R && z > b.min.z - P.R && z < b.max.z + P.R && (insidePoly(b.poly, x, z) || nearestEdge(b.poly, x, z).d < P.R * 0.9))) && (this.bumpT = (this.bumpT || 0)) < performance.now()) { this.bumpT = performance.now() + 500; audio.play('land', { vol: 0.5, gap: 0.2 }); haptic('light'); }
      const hit = (this.hitT = (this.hitT || 0) - dt) <= 0 && carHit(cars0, P);
      if (hit) { this.hitT = 1.2; haptic('heavy'); if (Math.abs(hit.vel ? Math.hypot(hit.vel.x, hit.vel.z) : hit.speed || 0) > KNOCK) this.knockDown(hit); }
      // (a ramp's solid foot: along its wall, or back. Whoever is in there already walks out)
      const Os = this.view.osm;
      if (!down && P.pos.y < g + 0.9 && Os?.inRamp(P.pos.x, P.pos.z, P.pos.y) && !Os.inRamp(was.x, was.z, was.y)) {
        const q = slideAlong(was, P.pos.x, P.pos.z, (x, z) => !Os.inRamp(x, z, was.y)), v = q ? Math.max(0, P.vel.x * q.ux + P.vel.z * q.uz) : 0;
        P.pos.x = q ? q.x : was.x; P.pos.z = q ? q.z : was.z; P.vel.x = q ? q.ux * v : 0; P.vel.z = q ? q.uz * v : 0;
      }
    }
    // below the street, the passages' walls hold you: no floor of the railway under you there, along the wall you go, or back
    const rail = this.view.osm?.rail, under = P.pos.y < g - 1.8 && !this.view.afloat(P.pos.x, P.pos.z, P.pos.y);
    if (under && rail && !this.held && rail.floorAt(P.pos.x, P.pos.z, P.pos.y + 0.3) == null) {
      const at = (x, z) => rail.floorAt(x, z, P.pos.y + 0.3) != null, x = P.pos.x, z = P.pos.z;
      const q = slideAlong(was, x, z, at), v = q ? Math.max(0, P.vel.x * q.ux + P.vel.z * q.uz) : 0;
      P.pos.x = q ? q.x : was.x; P.pos.z = q ? q.z : was.z; P.vel.x = q ? q.ux * v : 0; P.vel.z = q ? q.uz * v : 0;
    }
    // (on the steps down from the pavement you are drawn before the lid of the opening: under/concourse.js)
    sink(this.ch?.root, !!rail?.sunk(P.pos.x, P.pos.y, P.pos.z));
    if (!this.aboard) this.waterFx(dt, P);
    // remember a safe spot to come back to after a bad fall
    if (P.grounded && P.state === 'ground' && !this.held) { this.safeT = (this.safeT || 0) + dt; if (this.safeT > 1) { this.safe.pos.copy(P.pos); this.safe.yaw = P.yaw; this.safeT = 0; } }

    // camera: orbit behind, pulled in front of buildings, kept above the ground
    // (lower while you sit, or lie in the road)
    this.lowK += ((this.doll ? this.doll.low * 0.55 : this.sat ? 0.24 * this.sat.k : 0) - this.lowK) * (1 - Math.exp(-dt * 5)); const tall = P.H * (1 - this.lowK);
    const head = _v.copy(P.pos); head.y += tall * 0.88;
    // (fine steps, and a clear margin round the camera itself so the near plane never slices into a wall it slides along)
    // (a building opened over a road, b.open: below the opening it is not there)
    const cars = this.view.osm?.rail?.trains?.carsNear(head.x, head.z) || [];
    const inCar = (x, y, z) => cars.some(([cx, cz, c, s, w, l, y0, y1]) => y > y0 && y < y1 && Math.abs((x - cx) * c - (z - cz) * s) < w && Math.abs((x - cx) * s + (z - cz) * c) < l);
    const within = (b, x, y, z) => y > b.min.y && y < b.max.y && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && insidePoly(b.poly, x, z) && !(b.open && y < (b.open(x, z, y) ?? -Infinity));
    // (on a platform inside the station's own building, which the survey has in a dozen pieces: they are no walls to the
    // camera there. It sat in your head)
    const hall = this.view.osm?.rail?.floorAt(P.pos.x, P.pos.z, P.pos.y + 0.1) != null && this.cols.some((b) => within(b, head.x, head.y, head.z));
    // the framing: the old one in the middle, or off centre (OFF_CENTRE), eased from one to the other
    const upright = camera.aspect < 1, plain = !OFF_CENTRE || upright || under || hall || swimming || !!foe || rifle || !!this.aboard;
    this.wideK = this.snap ? (plain ? 0 : 1) : THREE.MathUtils.clamp(this.wideK + (plain ? -dt : dt) * 1.7, 0, 1);
    const wk = this.wideK * this.wideK * (3 - 2 * this.wideK), mix = (a, b, k) => a + (b - a) * k;
    // an arrival (vistas.js) borrows the camera: low on the pavement, looking up. What is held down goes on; a new press ends it
    const busy = under || hall || swimming || !!foe || rifle || P.state !== 'ground' || !!this.doll || !!this.aboard || !!S?.act;
    const press = !!(I.attack || I.jump || I.dodge || I.heavy || I.spin || I.guard || I.launch || I.swap || I.squad || I.attackHold), stick = Math.hypot(I.move.x, I.move.y) > 0.3;
    const touched = (press && !this.pressed) || (stick && !this.stuck) || Math.abs(I.lookX) + Math.abs(I.lookY) > 1.5;
    this.pressed = press; this.stuck = stick;
    // a fight pulls the camera back a little, so you and the foes around you share the frame
    const far0 = this.camDist + (this.aboard ? this.aboard.car.len * 0.75 : 0) + 1.1 * this.fightK * THREE.MathUtils.smoothstep(this.camDist, 1.8, 3.5);
    this.fallK = THREE.MathUtils.clamp((this.fallK || 0) + (this.doll ? dt * 5 : -dt * 1.2), 0, 1); // (thrown over a car: from further back and above, and the car is no wall to it)
    const far1 = far0 * mix(1, WIDE.far, wk) + 1.4 * this.fallK;
    // only what the camera could reach is asked about, some of it many times over. Cars standing still are walls to it too
    const reach = Math.max(far1, 4.1) + 2.2, near = (this.nearCols ||= []); near.length = 0;
    const by = (b) => { if (b.kind !== 'rail' && head.x > b.min.x - reach && head.x < b.max.x + reach && head.z > b.min.z - reach && head.z < b.max.z + reach) near.push(b); };
    // (what you sit on, and the table by it, is round you: no wall to the camera)
    const mine = (b) => this.sat && b.max.y < P.pos.y + 3.6 && head.x > b.min.x - 0.6 && head.x < b.max.x + 0.6 && head.z > b.min.z - 0.6 && head.z < b.max.z + 0.6;
    if (!hall) for (const b of this.cols) if (!mine(b)) by(b);
    if (!this.doll) for (const b of cars0) if (Math.abs(b.car.vel ? Math.hypot(b.car.vel.x, b.car.vel.z) : b.car.speed || 0) < 0.5 && !within(b, head.x, P.pos.y + 0.4, head.z)) by(b);
    // (of those, the ones along one line of it: it is felt out every 15 cm, five points at a time)
    let line = near; const some = (this.lineCols ||= []);
    const along = (x0, z0, x1, z1, m) => {
      const ax = Math.min(x0, x1) - m, bx = Math.max(x0, x1) + m, az = Math.min(z0, z1) - m, bz = Math.max(z0, z1) + m;
      some.length = 0;
      for (const b of near) if (b.max.x > ax && b.min.x < bx && b.max.z > az && b.min.z < bz) some.push(b);
      line = some;
    };
    const solid = (x, y, z) => (cars.length && inCar(x, y, z)) || line.some((b) => within(b, x, y, z));
    const open = (x, y, z, m) => !solid(x, y, z) && !solid(x + m, y, z) && !solid(x - m, y, z) && !solid(x, y, z + m) && !solid(x, y, z - m);
    let pivY = P.pos.y + 0.8, pitch = 0;
    // the camera's yaw; `side` metres to its right first, then `dist` back. out: how much of the side step is free;
    // back: how far it can go from there
    const camTo = (yaw) => _d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const out = (yaw, side) => { const c = Math.cos(yaw), s = -Math.sin(yaw), g = Math.sign(side), n = Math.abs(side); along(P.pos.x, P.pos.z, P.pos.x + c * side, P.pos.z + s * side, 0.25); if (!some.length && !cars.length) return side; for (let d = 0.15; d < n + 0.15; d += 0.15) { const e = Math.min(d, n) * g; if (!open(P.pos.x + c * e, pivY, P.pos.z + s * e, 0.22)) return Math.max(0, d - 0.2) * g; } return side; };
    const back = (yaw, side, far, m) => {
      const d = camTo(yaw), x0 = P.pos.x + Math.cos(yaw) * side, z0 = P.pos.z - Math.sin(yaw) * side;
      along(x0, z0, x0 + d.x * far, z0 + d.z * far, m + 0.02);
      if (!some.length && !cars.length) return far;
      // (with your back to the wall there may be no room at all: it stays in your head, and you are not drawn)
      for (let s = 0.1; s < far + 0.15; s += 0.15) { const t = Math.min(s, far); if (!open(x0 + d.x * t, pivY + d.y * t, z0 + d.z * t, m)) return Math.max(0.04, s - 0.2); }
      return far;
    };
    const A = this.arrivals; A.camYaw = this.camYaw;
    A.update(dt, P, busy, touched, upright || this.view.app?.quality === 'mobile', (y) => back(y, 0, 4.1, 0.3) / 4.1);
    const ak = A.on ? A.k : 0;
    const want0 = mix(far1, 4.1, ak);
    // running up or along a wall: it looks up it with you, or swings in behind, unless you turn it yourself
    if (P.state === 'wallrun' && P.wr && this.lookT > 0.5) {
      const d = P.wr.dir, ahead = Math.hypot(d.x, d.z);
      this.camPitch += ((d.y > 0.5 ? -0.5 : 0.08) - this.camPitch) * Math.min(1, dt * 2.6);
      if (ahead > 0.7 && I.move.y > 0.6) this.camYaw += wrap(Math.atan2(-d.x + P.wr.n.x * 0.35, -d.z + P.wr.n.z * 0.35) - this.camYaw) * Math.min(1, dt * 2.6);
    } else if (this.wasWall && this.lookT > 0.5) { this.camPitch += (0.12 - this.camPitch) * Math.min(1, dt * 4); if (Math.abs(this.camPitch - 0.12) < 0.03) this.wasWall = false; }
    if (P.state === 'wallrun') this.wasWall = true; else if (this.lookT < 0.2) this.wasWall = false;
    pitch = mix(this.camPitch - WIDE.down * wk, 0, ak); pitch = Math.max(pitch, mix(pitch, 0.36, this.fallK));
    pivY = P.pos.y + mix(tall * mix(0.88, WIDE.high, wk), A.on?.low ?? 0, ak);
    // standing about: it turns to the best view (vistas.js), and any input gives it back
    const idle = !touched && !press && !stick && !I.lookX && !I.lookY && (I.zoom || 1) === 1 && !busy && !S?.kit.gun && S?.held !== 'sword' && !A.on && !upright && this.compose;
    if (!idle) this.composer.reset();
    else {
      const Y = P.pos.y;
      this.camYaw = this.composer.update(dt, P, this.camYaw, false,
        (x, y, z) => this.cols.some((b) => b.kind !== 'rail' && b.max.y > Y + 3 && within(b, x, y, z)), (yaw) => back(yaw, out(yaw, want0 * WIDE.side * wk), want0, 0.4) / want0);
      if (this.composer.go) this.camPitch += (0.1 - this.camPitch) * Math.min(1, dt * 0.9);
    }
    const yaw = this.camYaw + (A.on ? wrap(A.yaw - this.camYaw) * ak : 0);
    // a wall on that side: the camera slides across in front of it before it comes any closer
    const wish = Math.min(want0 * WIDE.side * wk, 1.5);
    if (wish < 0.02) this.sideTo = wish;
    else if ((this.sideT = (this.sideT || 0) - dt) <= 0 || this.snap) {
      this.sideT = 0.12;
      let bs = -Infinity, bk = 1;
      for (const k of [1, 0.45, 0, -0.5, -1]) {
        const o = out(yaw, wish * k), s = Math.min(want0, back(yaw, o, want0, 0.4)) - Math.abs(k * wish - o) - (1 - k) * 0.35 + (k === this.sideK ? 0.3 : 0);
        if (s > bs) { bs = s; bk = k; }
      }
      this.sideK = bk;
    }
    if (wish >= 0.02) this.sideTo = wish * (this.sideK ?? 1);
    this.side = this.snap ? this.sideTo : this.side + (this.sideTo - this.side) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.side) > 0.01) { const o = out(yaw, this.side); if (Math.abs(o) < Math.abs(this.side)) this.side = o; }
    let sd = this.side, free = back(yaw, sd, want0, 0.22);
    // (pulled in, the step aside shrinks with it, or you leave the picture)
    if (Math.abs(sd) > 0.26 * free) { sd = Math.sign(sd) * 0.26 * free; free = Math.min(free, back(yaw, sd, free, 0.22)); }
    // (squeezed right up behind you it climbs back to your head: from the chest it had your back for a view)
    const close = (1 - THREE.MathUtils.smoothstep(free, 1.3, 2.7)) * Math.max(wk, ak), low = pivY;
    if (close > 0) { pivY = mix(low, P.pos.y + tall * 0.92, close); free = back(yaw, sd, Math.min(want0, free + 0.3), 0.22); }
    const blocked = free < want0 - 0.01;
    // in at once, out again at a walk: past a pole it does not pump
    this.boom = this.snap || !(this.boom > 0) ? free : Math.min(free, this.boom + dt * (2.5 + want0 * 1.4));
    const dist = this.boom, dir = camTo(yaw);
    const piv = (this.piv ||= new THREE.Vector3()).set(P.pos.x + Math.cos(yaw) * sd, pivY, P.pos.z - Math.sin(yaw) * sd);
    const want = piv.clone().addScaledVector(dir, dist);
    if (under) { // in a passage: the camera stays close, under its ceiling
      const room = (x, y, z) => rail?.under(x, z, (U, a, b, h) => U.open(a, y - h, b)), far = Math.min(dist, 3.4);
      if (room(piv.x, piv.y, piv.z)) { let t = 0; for (let s = 0.2; s <= far; s += 0.2) { if (!room(piv.x + dir.x * s, piv.y + dir.y * s, piv.z + dir.z * s)) break; t = s; } want.copy(piv).addScaledVector(dir, Math.max(0.3, t - 0.1)); }
      else { want.copy(piv).addScaledVector(dir, Math.min(dist, 2.4)); want.y = THREE.MathUtils.clamp(want.y, P.pos.y + 0.5, P.pos.y + 2.9); }
    } else { const R = this.view.cameraRoom(want.x, want.z, P.pos.y + 1); want.y = Math.min(Math.max(want.y, R.lo + 0.35), R.hi - 0.35); }
    const ws = this.view.osm.roadTunnels.inside ? null : this.view.water.surfaceAt(want.x, want.z); // (and never under the water)
    if (ws != null) want.y = Math.max(want.y, ws + 0.35);
    this.shakeOff ||= new THREE.Vector3();
    camera.position.sub(this.shakeOff); this.shakeOff.set(0, 0, 0);        // (last frame's shake comes off first)
    if (this.snap) { camera.position.copy(want); this.snap = false; } else camera.position.lerp(want, 1 - Math.exp(-dt * mix(S?.temporal?.hang > 0 ? 2.2 : 14, 22, ak))); // (it hangs back a moment to see what you left behind)
    // eased out, never in: when a wall cuts in the camera jumps to the safe distance at once (no frames inside it)
    if (blocked && camera.position.distanceTo(piv) > dist + 0.05) camera.position.sub(piv).setLength(dist).add(piv);
    // (and whatever it is still easing across, it never eases through a wall)
    line = near;
    if (near.length && !open(camera.position.x, camera.position.y, camera.position.z, 0.12)) camera.position.copy(want);
    // frame like the references: aim a little above the head, so you stand just below the middle of the screen with
    // the street ahead in view (less so when the camera is pulled in close or looks down from high). Off centre the aim is
    // beside you and rises with the distance, which keeps your feet in the picture at any zoom
    const aim = _a.copy(piv);
    aim.y += mix(mix(0.3, WIDE.up * dist, wk) * THREE.MathUtils.smoothstep(dist, 0.8, 2.4) * (1 - THREE.MathUtils.smoothstep(this.camPitch, 0.5, 1.1)), Math.tan((A.on?.tilt || 0) * Math.PI / 180) * dist, ak);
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
    const rdt = this.view.fight ? dt / Math.max(0.03, this.view.fight.beat()) : dt;
    this.punch = Math.max(0, (this.punch || 0) - rdt * 4);
    // (and it opens with your speed: a sprint, a dash, a run up a wall)
    const pace = this.held ? 0 : THREE.MathUtils.clamp((P.vel.length() - P.run - 1.5) / 9, 0, 1) * (P.grounded || P.state === 'wallrun' || S?.act?.kind === 'dash' ? 1 : 0.6);
    this.paceK = (this.paceK || 0) + (pace - (this.paceK || 0)) * Math.min(1, rdt * 5);
    const fov = mix(mix(camera.aspect < 1 ? 62 : 55, A.on?.fov ?? 55, ak) + this.paceK * 9 - this.punch * 6, this.gunView?.fov(kit) ?? 55, ads);
    if (ak > 0 || ads > 0) { camera.fov = fov; camera.updateProjectionMatrix(); }
    else if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, this.punch > 0 ? 1 : dt * 3); camera.updateProjectionMatrix(); }
    // the shake: a kick along the blow, then a jitter that dies away
    const sk = S?.shake || 0;
    if (sk > 0) {
      const k = sk * 0.07, D = S.shakeDir;
      this.shakeOff.set((Math.random() - 0.5) * k + (D ? D.x * k * 0.6 : 0), (Math.random() - 0.5) * k, (Math.random() - 0.5) * k * 0.5 + (D ? D.z * k * 0.6 : 0));
      camera.position.add(this.shakeOff);
    }
    if (kit) this.gunView.apply(camera, _a.copy(P.pos).setY(P.pos.y + P.H * 0.92), out(this.camYaw, 0.5));
    camera.near = 0.08;
    S?.foldScabbard(dt, solid);
    // squeezed against a wall the camera would sit inside your head: hide the body instead
    if (this.ch) this.ch.root.visible = camera.position.distanceTo(head) > 0.75 && (this.aboard?.shown ?? true);
    (this.aura ||= new Aura(this.view.scene)).update(dt, this.ch?.root, this.ch?.height); // (what you wear from the missions)
  }
}
