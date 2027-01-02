import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { MATERIALS, TIERS, UNLOCK, CACHES } from '../../data/loot.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { locker } from '../../sim/locker.js';
import { RULES } from '../../sim/mission/sim.js';
import { RYFTS } from '../../data/ryfts.js';
import { makeRyft, ryftClock } from './ryftModels.js';
import { loadRyft } from './ryftMesh.js'; import { dropGoddess } from './goddess.js';
import { Hazards } from './hazards.js';
import { Breach } from './breach.js';
import { Props } from './props.js';
import { Mates } from './mates.js';
import { Wheels } from './wheels.js';
import { clearTrees } from '../osm/kitTiers.js';
import { GATE_R } from '../../sim/mission/stages.js';
import { VEH_NAME } from '../../data/vehicles.js';
import { bodyLine } from '../chars/bodyNet.js';
import { Squad } from './squad.js';

// A MISSION ON THIS MACHINE: the rules (sim/mission, here or at the host's: `link`) put on to the real street. It lends the
// Ryfts to the street fight as foes (osm/streetFight.js `foreign`), so every cut, shot, lock-on and team strike works on them
// as it does on a street gang, and says of each blow only that it was struck: what it did is the mission's to say. Your
// own body is yours: where you are, whether a blow found you, what health you have left. So are your AI teammates' (squad.js),
// where the rules are on this machine: link.team says who they are.
//
//   link: { S: the mission's state (sim or replica), me: your id, coop, local, claim(m), step(dt), drain() }
const YELLOW = new THREE.Color(1, 0.8, 0.15), RED = new THREE.Color(1, 0.16, 0.2), VIOLET = 0xb06bff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), css = (n) => `#${(n >>> 0).toString(16).padStart(6, '0')}`;

// who can be met on a map; and their bodies, sent for while the street comes in. One that does not come is asked for again when it turns up
const met = (m) => { const L = new Set(['courser', 'ward', m.boss || m.god, ...(m.hunt || []).map((h) => h.type), ...m.foes.common, ...m.foes.elite, ...m.packs.flatMap((p) => p.of), ...m.keys.flatMap((k) => k.guard), ...m.caches.flatMap((c) => c.guard || []), ...(m.siege?.waves.flat() || [])]); return Object.keys(RYFTS).filter((k) => L.has(k)); }
export const fetchRyfts = (map) => Promise.all(met(map).filter((k) => !RYFTS[k].glass).map((k) => loadRyft(k).catch((e) => console.warn(e))));

export class MissionRun {
  constructor(app, link, { map, mission, difficulty }, hud) {
    Object.assign(this, { app, link, map, mission, difficulty, hud, view: app.earthView, me: link.me, S: link.S });
    const V = this.view; this.scene = V.scene;
    const o = V.toScene(mission.lat, mission.lon); this.off = { x: o.x, z: o.z };
    this.floors = new Map(); this.foes = new Map(); this.t = 0; this.sendT = 0; this.downed = false; this.near = null; this.log = []; this.found = []; this.myKills = 0; // (found, myKills: for a results screen without the host's word)
    this.settle(true); // (how high the ground is as they are set down)
    this.great = RYFTS[map.boss || map.god]; this.hue = css(this.great?.color ?? VIOLET); this.wheels = new Wheels(this); // (great: who is behind the tear)
    this.breach = new Breach(this.scene, map, { color: mission.id === 'shibuya-breach' ? null : this.great?.color, off: this.off, floor: (x, z) => this.floor(x, z), grid: this.S.grid, few: app.quality === 'mobile' || app.quality === 'low' });
    this.trees = clearTrees(map.core.x + this.off.x, map.core.z + this.off.z, this.great?.god ? 34 : 24); // (room to see who comes through: the tear has had the trees)
    this.props = new Props(this); this.hazGroup = new THREE.Group(); this.hazGroup.name = 'hazards'; this.scene.add(this.hazGroup); this.haz = new Hazards(this, this.hazGroup); this.mates = new Mates(this);
    this.foreign = { state: 'fight', name: 'Ryfts', style: { name: 'Ryfts', col: VIOLET }, thugs: [], x: 0, z: 0 };
    this.squad = link.team?.length ? new Squad(this, link.team) : null;
  }
  // the street's height at a place of the zone (kept: it is asked for by everything that stands on it)
  floor(x, z) {
    const k = `${Math.round(x * 1.5)},${Math.round(z * 1.5)}`; let y = this.floors.get(k);
    if (y === undefined) { y = this.view.standAtXZ(x + this.off.x, z + this.off.z); if (this.floors.size > 6000) this.floors.clear(); this.floors.set(k, y); }
    return y;
  }
  // (the street can still be coming in when the mission is laid over it, on a slow line or when you press Play early: the ground
  // then stands metres off where it ends up, and an echo set down on that hung in the air out of reach. So the places that
  // matter are looked at again all the time, and as soon as one has moved everything is set down anew)
  settle(all = false) {
    const m = this.map, L = (this.marks ||= [m.start, m.core, m.beacon, m.breach, ...(m.siege ? [m.siege] : []), ...(m.hunt || []), ...(m.gates || []), ...m.keys, ...m.anchors, ...m.caches, ...m.packs, ...m.zones].map((p) => ({ x: p.x + this.off.x, z: p.z + this.off.z, y: null })));
    for (let i = all ? L.length : 1; i > 0; i--) {
      const p = L[(this.markI = ((this.markI ?? -1) + 1) % L.length)];
      const y = this.view.standAtXZ(p.x, p.z), was = p.y; if (was != null && Math.abs(y - was) < 0.1) continue;
      p.y = y; if (was == null) continue;
      for (const q of L) q.y = this.view.standAtXZ(q.x, q.z);
      this.floors.clear(); this.breach.lay(); this.props.lay(); return;
    }
  }
  at(x, z, up = 0, out = new THREE.Vector3()) { return out.set(x + this.off.x, this.floor(x, z) + up, z + this.off.z); }
  get P() { return this.view.walk.ctrl; }
  get fight() { return this.view.fight; }
  get player() { return this.S.players.get(this.me); }

  // (the great ones' shapes too, and the skiff's, and what can lie about: each came in with a jolt when it first turned up)
  // (one of each kind of thing that appears later, under the loading picture: their shaders are made there and not in the first fight)
  warm() {
    const at = this.at(this.map.start.x, this.map.start.z, 0.2), kinds = met(this.map).map((k) => makeRyft(k, RYFTS[k], 1)), G = new THREE.Group(), skiff = this.props.craft(), was = skiff.parent;
    kinds.forEach((m, i) => { m.root.position.set(4 + i * 3, 0, 3); G.add(m.root); }); this.props.samples().forEach((m, i) => { m.position.set(3 + i, 1, 0); G.add(m); });
    skiff.visible = true; skiff.position.set(9, 5, 6); G.add(skiff); G.position.copy(at); this.scene.add(G);
    this.dummy = { dispose: () => { skiff.visible = false; was.add(skiff); G.removeFromParent(); for (const m of kinds) m.dispose(true); } };
    this.haz.add({ k: 'circle', f: -1, x: this.map.start.x, z: this.map.start.z, r: 1, T: 9, tell: 'red' }); this.haz.put(this.haz.list[0]);
  }

  // ---------------- in and out
  begin() {
    this.dummy?.dispose(); this.dummy = null; this.haz.clear();
    const V = this.view, W = V.walk, F = this.fight, p = this.player, s = this.map.start, x = p?.x ?? s.x, z = p?.z ?? s.z;
    this.was = { solo: W.solo };
    V.mission = this; W.solo = this.link.coop;
    V.life.setQuality(this.app.quality, { ...this.app.set, cars: 0.3 * (this.app.set.cars ?? 1) }); V.lifeK = 0; // (the crowd stands where 18:21 left it)
    F.crews = []; F.foreign = this.foreign; F.hp = 100; F.lock = null; F.chain = null; F.rules = { live: this.link.coop, solo: this.link.coop, down: () => this.fall() };
    for (const m of W.squad || []) { m.hp = 100; m.down = false; }
    if (!this.link.coop && !this.squad) { this.was.squad = W.squad; W.squad = W.member ? [W.member] : W.squad; this.was.cur = W.cur; W.cur = 0; } // (nobody came along)
    this.settle(true); this.place(x, z, s.yaw); for (const B of this.squad?.list || []) this.squad.put(B); this.started = true; this.S.drain?.();
    if (this.S.sealed) { this.breach.close(); V.lifeK = 1; } // (come in late)
    this.hud.show(this); this.hud.announce(this.mission.short, this.mission.at, this.hue);
    if (this.wheels.on) this.wheels.bring({ x, z, yaw: s.yaw }).catch((e) => console.warn('your car did not come', e));
    audio.play('crew');
  }
  place(x, z, yaw = null) {
    const P = this.P, W = this.view.walk; if (!P) return;
    P.pos.copy(this.at(x, z, 0.3)); P.vel.set(0, 0, 0); P.action = null; P.state = 'air'; P.grounded = false; if (yaw != null) { P.yaw = yaw; W.camYaw = yaw + Math.PI; W.camPitch = 0.08; }
    W.safe = { pos: P.pos.clone(), yaw: P.yaw }; W.snap = true; W.colT = 0;
  }
  end() {
    this.dummy?.dispose(); this.over = true; this.wheels.dispose();
    const V = this.view, F = this.fight, W = V.walk;
    if (V.mission === this) V.mission = null;
    if (this.was) { V.lifeK = 1; W.solo = this.was.solo || false; V.life.setQuality(this.app.quality, this.app.set); }
    if (this.started && F.foreign === this.foreign) { F.foreign = null; F.rules = null; F.lock = null; F.chain = null; F.hp = 100; }
    this.unhook(); this.squad?.dispose(); if (this.was?.squad && !W.relay) { W.squad = this.was.squad; W.cur = this.was.cur; } if (this.downed && W.sword) { W.sword.act = null; if (this.P) this.P.action = null; }
    this.breach.dispose(); this.props.dispose(); this.haz.dispose(); this.hazGroup.removeFromParent(); this.mates.dispose();
    for (const f of this.foes.values()) f.model.dispose(); this.foes.clear(); dropGoddess(); this.trees(); this.hud.hide();
  }

  // ---------------- each frame, before your own step (earthView.updateOnFoot). real: s. It may take controls away (I)
  update(real, I) {
    const W = this.view.walk, F = this.fight, P = this.P, S = this.S, car = this.wheels.driving ? this.view.drive.car : null;
    if (!P) return;
    if (car) { P.pos.copy(car.pos); P.yaw = Math.PI - car.yaw; P.vel.copy(car.vel); } // (at the wheel you are where the car is)
    this.hook(W.sword);
    // alone the whole mission takes part in your slow motion; with others it runs on
    const dt = this.link.coop ? real : real * F.beat() * (W.sword?.arts?.calm ?? 1);
    this.dt = dt; this.t += real; ryftClock(dt); this.settle();
    this.link.step(dt);
    for (const e of this.link.drain()) this.event(e);
    if (!this.view.mission) return; // (that was the end of it)
    // (the mission is this big; past it there is only the ordinary evening)
    const lim = (S.grid.n * S.grid.cell) / 2 + 5, px = P.pos.x - this.off.x, pz = P.pos.z - this.off.z;
    if (Math.abs(px) > lim || Math.abs(pz) > lim) { P.pos.x = this.off.x + THREE.MathUtils.clamp(px, -lim, lim); P.pos.z = this.off.z + THREE.MathUtils.clamp(pz, -lim, lim); this.hud.warn('The city goes on from here. The breach does not'); if (car) { car.pos.x = P.pos.x; car.pos.z = P.pos.z; car.vel.multiplyScalar(0.3); } }
    this.syncFoes(dt); this.squad?.step(dt); this.haz.update(dt);
    this.wheels.step(dt); if (!this.view.mission) return;
    if (this.downed) this.lying(I); else this.reach(I);
    this.tellMe(real);
    if (W.sword) { const z = this.map.zones.find((q) => q.kind === 'surge' && Math.hypot(q.x - px, q.z - pz) < q.r); W.sword.temporal.regenK = z ? 3 : 1; }
    this.come = false; for (const f of S.foes.values()) if (f.T === this.great && f.st !== 'dead') this.come = true; this.breach.sway(dt, this.come); this.props.update(real); this.mates.update(real);
    this.hud.frame(this, real);
  }
  // a frame in which you are not looking (the street menu, or the page behind another one): the mission goes on without you
  idle(dt) {
    this.link.step(dt); this.t += dt; this.settle();
    for (const e of this.link.drain()) this.event(e);
    if (!this.view.mission) return;
    this.syncFoes(dt); this.squad?.step(dt); this.haz.update(dt); this.tellMe(dt);
  }

  // ---------------- you, for the others
  mine() {
    const P = this.P, a = this.wheels.driving ? null : this.view.walk.sword?.act; if (!P || this.downed || this.S.over) return null;
    const from = a?.kind === 'dash' ? { x: a.from.x - this.off.x, z: a.from.z - this.off.z } : null, x = P.pos.x - this.off.x, z = P.pos.z - this.off.z;
    return { id: this.me, x, z, up: P.pos.y - this.floor(x, z), from };
  }
  // everybody whose body is on this machine, for the blows
  bodies() { const m = this.mine(), L = this.squad ? this.squad.mine() : []; if (m) L.unshift(m); return L; }
  tellMe(dt) {
    const P = this.P, W = this.view.walk; if (!P) return;
    if (!this.link.local && (this.sendT -= dt) > 0) return;
    this.sendT = 0.07;
    const x = P.pos.x - this.off.x, z = P.pos.z - this.off.z, r = (v) => Math.round(v * 100) / 100;
    this.link.claim({ t: 'me', x: r(x), z: r(z), h: r(P.pos.y - this.floor(x, z)), yaw: r(P.yaw), hp: Math.round(this.fight.hp), en: Math.round(W.sword?.temporal.energy || 0), ...(this.wheels.driving ? { v: this.wheels.said() } : { a: bodyLine(P, W.ch, W.sword) }) }, true);
  }
  fall() {
    if (this.downed) return; this.wheels.out();
    this.downed = true; this.fight.hp = 0; this.link.claim({ t: 'down' }); const S = this.view.walk.sword, P = this.P;
    if (S) { S.temporal.stop(); S.arts?.stop(); S.act = { kind: 'art' }; S.t = 0; P.action = S; }
    this.view.walk.ch?.play('k_hit2', { fade: 0.1, time: 0.05, speed: 0.35, restart: true });
    haptic('heavy'); audio.play('ko', { rate: 0.7 });
  }
  lying(I) {
    const P = this.P, use = I.use || I.attack, ch = this.view.walk.ch;
    if (use && (this.S.recalls > 0) && this.t - (this.fellAt ||= this.t) > 1.2) { this.link.claim({ t: 'recall' }); }
    I.move.x = I.move.y = 0; for (const k of ['jump', 'boost', 'mine', 'attack', 'attackHold', 'heavy', 'spin', 'guard', 'guardKey', 'guardBtn', 'rmb', 'dodge', 'launch', 'swap', 'rage', 'squad', 'lockSwitch']) I[k] = 0;
    I.arts?.fill(0); P.vel.x *= 0.85; P.vel.z *= 0.85;
    if (ch) { ch.root.rotation.x = 0; this.tip = Math.min(1, (this.tip || 0) + this.dt * 3); }
  }
  rise(e) {
    this.downed = false; this.fellAt = null; this.tip = 0; const W = this.view.walk, S = W.sword, F = this.fight;
    F.hp = e.how === 'recall' ? 100 : 45; F.graceT = 2; if (!W.relay) for (const m of W.squad || []) { m.down = false; m.hp = Math.max(m.hp, e.how === 'recall' ? 100 : 45); }
    if (S) S.act = null; this.P.action = null; if (e.how === 'recall') this.place(e.x, e.z);
    S?.fx.ring(_v.copy(this.P.pos).setY(this.P.pos.y + 0.1), 5, { life: 0.6, color: 0x6fe8ff }); audio.play('awaken', { rate: 1.2 });
  }

  // ---------------- what your sword, your gun and your arts do, said to the mission
  hook(S) {
    if (S === this.sword) return;
    this.unhook(); this.sword = S; if (!S) return;
    S.temporal.live = this.link.coop;
    S.temporal.onArt = (k, d) => {
      const c = this.artOf(k, d);
      if (k === 'counter' ? d.f : k !== 'echo') this.link.claim(c);
      if (this.link.coop && d.on !== false && !(k === 'counter' && d.f)) { const m = this.mine(); if (m) this.link.claim({ t: 'fx', k, x: c.x ?? m.x, z: c.z ?? m.z, h: m.up, f: c.f }); }
    };
    S.onGive = this.link.coop || this.squad ? (n, shrine) => { this.link.claim({ t: 'give', n, s: shrine ? 1 : 0 }); } : null; // (what a medium gives to the others)
    if (this.link.coop) this.unfire = this.tellShots(S);
  }
  // an art as the mission is told of it
  artOf(k, d) { const id = (t) => t?.rid ?? null, c = { t: 'art', k }; if (k === 'tdash') c.fs = d.fs.map(id).filter((x) => x != null); else if (k === 'slowaim') c.on = d.on; else if (d.at) { c.x = d.at.x - this.off.x; c.z = d.at.z - this.off.z; } else if (d.f) c.f = id(d.f); return c; }
  // and what flies out of a weapon: yours, or an AI teammate's (by). → how to stop it
  tellShots(S, by = null) { const B = S.bullets, was = B.fire; B.fire = (a, b, o) => { was.call(B, a, b, o); const m = { t: 'shot', a: this.zone(a), b: this.zone(b), k: o?.gust ? 'gust' : o?.fan ? (o.up ? 'fanup' : 'fan') : o?.star ? 'star' : o?.charm ? 'charm' : S.kit.scope ? 'rifle' : 'pistol' }; if (by) this.S.claim(by, m); else this.link.claim(m, true); }; return () => { B.fire = was; }; }
  // (what you held down is let go: you are about to be somebody else)
  letUse() { if (this.using) this.link.claim({ t: 'use', id: null, on: false }); this.using = null; this.useK = 0; this.near = null; }
  unhook() { if (!this.sword) return; this.sword.temporal.onArt = null; this.sword.onGive = null; this.sword.temporal.live = false; this.sword.temporal.regenK = 1; this.unfire?.(); this.unfire = null; this.sword = null; }
  zone(p) { return [p.x - this.off.x, p.y, p.z - this.off.z].map((v) => Math.round(v * 10) / 10); }

  // ---------------- the Ryfts, as foes of the street fight
  syncFoes(dt) {
    const L = this.foreign.thugs; L.length = 0;
    for (const f of this.S.foes.values()) {
      let q = this.foes.get(f.id); if (!q) this.foes.set(f.id, (q = this.meet(f)));
      const th = q.th, dead = f.st === 'dead';
      this.at(f.x, f.z, f.T.hover + (f.y || 0), th.pos);
      th.hp = f.hp; th.max = f.max; th.daze = f.st === 'dazed' ? 1 : Math.min(0.99, f.daze); th.state = f.st === 'dazed' ? 'dazed' : f.st; th.alive = !dead && f.hp > 0; th.yaw = f.yaw;
      th.tip.copy(th.pos); th.tip.y += th.height * 0.62; th.tip.x += Math.sin(f.yaw) * th.radius * 1.4; th.tip.z += Math.cos(f.yaw) * th.radius * 1.4;
      q.model.root.position.copy(th.pos); q.model.root.rotation.y = f.yaw; q.model.pose(f, dt); q.seen = this.t;
      if (th.alive && f.st !== 'rise') L.push(th);
      if (f.st === 'dazed' && Math.random() < dt * 14) this.fx?.sparksAt(_v.copy(th.pos).setY(th.pos.y + th.height * 0.6), 2, { color: 0xffd23f, speed: 4, life: 0.4, width: 0.03 });
    }
    for (const [id, q] of this.foes) if (q.seen !== this.t) { q.th.alive = false; q.model.dispose(); this.foes.delete(id); }
    // (the fight's own chain prompt asks for a foe that is dazed)
    const c = this.fight.chain; if (c && !c.th.alive) this.fight.chain = null;
  }
  get fx() { return this.view.walk.sword?.fx; }
  meet(f) {
    const T = f.T, s = f.scale || 1, model = makeRyft(f.type, T, s); this.scene.add(model.root);
    const th = {
      rid: f.id, T: { hp: T.hp, dmg: 10, tell: 'yellow', daze: T.daze, poise: T.rank !== 'common' }, type: f.type, crew: this.foreign, pos: new THREE.Vector3(), vel: new THREE.Vector3(), tip: new THREE.Vector3(),
      radius: T.radius * s, height: T.height * s, scale: s, alive: true, hp: f.hp, max: f.max, daze: 0, state: f.st, look: null, slowUntil: 0, woundUntil: 0, big: T.rank === 'boss' || T.rank === 'miniboss', temporal: () => {},
    };
    th.hit = (dmg, dir, mv) => this.fight.damage(th, dmg, dir, mv);
    th.take = (dmg, mv) => this.take(f.id, dmg, mv);
    return { th, model };
  }
  // a blow struck: sent on, and what it did (at the host's, or alone, known at once; else guessed, and put right by the next word from there)
  // (by: an AI teammate's)
  take(id, dmg, mv, by = null) {
    const f = this.S.foes.get(id), q = this.foes.get(id); if (!f || !q) return { dmg: 0, dead: false };
    const m = (mv.gun ? 'g' : '') + (mv.echo ? 'e' : '') + (mv.zone ? 'z' : '') + (mv.heavy || mv.launch || mv.chain || mv.assist ? 'h' : '') + (mv.finisher ? 'x' : '') + (mv.slow ? 's' : ''), was = f.hp, dazed = f.st === 'dazed', marked = f.mark > 0;
    const hit = { t: 'hit', f: id, d: Math.round(dmg * 10) / 10, m, z: Math.round((mv.daze || 0) * 100) / 100 }; if (by) this.S.claim(by, hit); else this.link.claim(hit);
    let d = was - f.hp;
    if (!this.link.local) { d = dmg * (marked ? 1.45 : 1) * (dazed ? 1.5 : f.T.armour || 1); f.hp = Math.max(1, f.hp - d); }
    else if (d <= 0) return { miss: f.st !== 'dead' && f.st !== 'rise', dmg: 0 };
    q.model.flash();
    return { dmg: d, dead: this.link.local && f.st === 'dead', dazed: this.link.local && !dazed && f.st === 'dazed', marked };
  }

  // ---------------- a blow of theirs found you (hazards.js)
  glint(h) { const q = this.foes.get(h.f); if (q && h.k !== 'circle') this.fight.glint(q.th, h.tell === 'red' ? RED : YELLOW); }
  struck(h, b) {
    const q = this.foes.get(h.f), W = this.view.walk, ai = b.id !== this.me; if (!q || !W.sword || (this.downed && !ai)) return;
    if (this.wheels.driving && !ai) return this.wheels.struck(h);
    const g = Object.create(q.th); Object.assign(g, { T: { ...q.th.T, dmg: h.dmg, tell: h.tell }, vel: new THREE.Vector3(), daze: 0, state: '' });
    if (h.k === 'circle' && Math.hypot(h.x - b.x, h.z - b.z) > 0.4) g.pos = this.at(h.x, h.z);
    if (ai) return this.squad?.struck(h, b.id, g);
    if (this.fight.strike(g, this.P, W.sword) === 'parry') this.link.claim({ t: 'parry', f: h.f });
  }
  landed(h) {
    if (h.k === 'beam') { audio.play('ult', { vol: 0.5, gap: 0.3 }); return; } if (h.k === 'donut') { const a = this.at(h.x, h.z, 0.3, _v); this.fx?.ring(a, h.r, { life: 0.7, color: 0xff5a3a }); this.fx?.ring(a, (h.r + h.r0) / 2, { life: 0.5, color: 0xffb060 }); }
    const at = this.at(h.x, h.z, 0.15, _v), big = h.r > 4 || h.k === 'line' || h.k === 'ring', d = Math.hypot(at.x - this.P.pos.x, at.z - this.P.pos.z), S = this.sword;
    if (h.k !== 'melee') { this.fx?.ring(at, h.k === 'line' ? 3 : h.r, { life: 0.4, color: h.tell === 'red' ? 0xff3a4a : 0xffc02a }); this.fx?.sparksAt(at, big ? 24 : 12, { color: VIOLET, speed: 9, life: 0.5, width: 0.04, floor: at.y }); }
    if (d < 40) audio.play(big ? 'hitBig' : 'slash', { vol: Math.max(0.15, 0.7 - d / 60), rate: big ? 0.6 : 0.75, gap: 0.05 });
    if (big && S && d < 22) S.shake = Math.max(S.shake, 0.5 * (1 - d / 26));
  }

  // ---------------- what can be done here, held down (G, or the button)
  reach(I) {
    const S = this.S, m = this.mine(); this.near = null; if (!m) return;
    const near = (o, r = RULES.reach) => Math.hypot(o.x - m.x, o.z - m.z) < r && Math.abs(m.up) < 5, ready = (o) => (S.usable ? o.up && !S.guarded(o.id) : o.ready), set = (id, label, sub = '') => { this.near ||= { id, label, sub }; };
    const down = this.mates.nearest(m, RULES.reach); if (down) set(`rev:${down.id}`, 'GET THEM UP', down.name);
    for (const k of S.keys) if (!k.got && near(k)) ready(k) ? set(k.id, 'TAKE THE ECHO', k.name) : set(null, 'GUARDED', 'Clear the Ryfts round it');
    if (S.phase === 'anchors') for (const a of S.anchors) if (!a.on && near(a)) set(a.id, 'START THE ANCHOR', 'Then hold the ring round it');
    if (S.phase === 'choice') {
      if (!S.bossDone && this.map.boss && near(this.map.core)) set('core', `WAKE ${this.called}`, 'A great deal harder. Far better paid');
      if (near(this.map.beacon)) S.beaconCd > 0 ? set(null, 'NO SIGNAL YET', `${Math.ceil(S.beaconCd)} s`) : set('beacon', 'CALL THE SKIFF', `It takes ${RULES.callT} s, and they will hear it`);
    }
    for (const c of S.caches) if (!c.open && !c.hid && near(c)) ready(c) ? set(c.id, 'OPEN', CACHES[c.kind].name) : set(null, 'SEALED', 'Its guards hold it shut');
    const C = this.wheels.near(this.P.pos); if (C && !this.near) C.wrecked ? set(this.wheels.waitT > 0 ? null : 'car+', this.wheels.waitT > 0 ? 'WRECKED' : 'CALL ANOTHER', this.wheels.waitT > 0 ? `The next one comes in ${Math.ceil(this.wheels.waitT)} s` : 'This one is done for') : set('car', 'GET IN', VEH_NAME[C.type] || 'Your ride');
    if (this.near?.id?.startsWith?.('car')) { if ((I.use && !this.carHeld) || (this.near.id === 'car' && I.dodge && !this.fight.engaged(this.P.pos, 9))) { I.dodge = 0; this.near.id === 'car' ? this.wheels.getIn(C) : this.wheels.call(C.type); this.near = null; } this.carHeld = !!I.use; if (this.using) { this.link.claim({ t: 'use', id: null, on: false }); this.using = null; } this.useK = 0; return; } this.carHeld = !!I.use;
    const id = I.use && this.near?.id ? this.near.id : null;
    if (id !== this.using || (id && (this.useT = (this.useT || 0) - this.dt) <= 0)) { this.useT = 0.2; if (id || this.using) this.link.claim({ t: 'use', id, on: !!id }); this.using = id; }
    this.useK = id && this.player?.using === id ? Math.min(1, this.player.useK || 0) : 0;
  }

  get called() { const n = this.great?.name.toUpperCase() || 'IT'; return n.startsWith('THE ') || this.map.god || !['RIFTBORN'].includes(n) ? n : `THE ${n}`; }

  // ---------------- what happened
  event(e) {
    const S = this.S, H = this.hud, q = e.f != null ? this.foes.get(e.f) : null, f = e.f != null ? S.foes.get(e.f) : null, fx = this.fx, who = (id) => (id === this.me ? 'You' : S.players.get(id)?.name || 'Somebody'), my = e.p === this.me;
    if (e.to && e.to !== this.me) return;
    const ai = e.p != null && !my && !!this.squad?.has(e.p); if (ai) { this.squad.event(e); if (e.e === 'shot' || e.e === 'art') return; } // (one of ours: seen as it was done)
    this.log.push(e.e); if (this.log.length > 60) this.log.shift();
    switch (e.e) {
      case 'haz': this.haz.add({ ...e }); break;
      case 'nohaz': this.haz.cancel(e.f); break;
      case 'rise': if (f) { fx?.ring(this.at(f.x, f.z, 0.12, _v), f.T.rank === 'common' ? 1.8 : 4, { life: 0.6, color: VIOLET }); fx?.sparksAt(this.at(f.x, f.z, 0.3, _v), 10, { color: VIOLET, speed: 5, life: 0.6, width: 0.04, dir: _w.set(0, 1, 0), spread: 0.6 }); } break;
      case 'blink': { const a = this.at(e.x, e.z, 1.2, _v); fx?.sparksAt(a, 16, { color: 0x38e1ff, speed: 6, life: 0.35, width: 0.03, grav: 0 }); if (q) { this.haz.cancel(e.f); if (this.fight.lock === q.th && Math.random() < 0.5) this.fight.lock = null; } audio.play('dash', { rate: 1.6, vol: 0.35, gap: 0.08 }); break; }
      case 'miss': if (q && !this.link.local) this.fight.fx('dmg', { th: q.th, n: 'MISS', tone: 'gun' }); break;
      case 'warded': case 'block': if (q) { if (!(this.t - (q.wardT || -9) < 0.5)) { q.wardT = this.t; this.fight.fx('dmg', { th: q.th, n: e.e === 'block' ? 'BLOCKED' : 'WARDED', tone: 'gun' }); } fx?.sparksAt(_v.copy(q.th.tip), 6, { color: f?.T.color ?? VIOLET, speed: 7, life: 0.25, width: 0.03 }); if (e.e === 'block' && !this.toldFront) { this.toldFront = true; H.warn('Its shield is in front: go round it, or make it strike first'); } if (e.e === 'warded' && !this.toldWard) { this.toldWard = true; H.warn('Break the wards round it first'); } } break;
      case 'shield': if (q) { const c = f?.T.color ?? VIOLET; fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 14, { color: c, life: 0.8 }); if (!e.on) { H.announce('ITS WARDS ARE GONE', 'Now', '#6dffb0'); fx?.sparksAt(_v.copy(q.th.pos).setY(q.th.pos.y + q.th.height * 0.5), 60, { color: c, speed: 15, life: 0.8, width: 0.05, floor: q.th.pos.y }); audio.play('ultEnd', { rate: 1.3 }); } else this.haz.cancel(e.f); } break;
      case 'ward': H.warn(`${e.left} ward${e.left > 1 ? 's' : ''} left`); audio.play('perfect', { rate: 1.1 }); break;
      case 'mend': if (q) fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 7, { color: 0x5dff9a, life: 0.7 }); break;
      case 'gate': { const g = this.map.gates.find((x) => x.id === e.id); H.announce(`RIFT ${e.n} OF ${e.of}`, e.n < e.of ? 'The next one is open' : '', '#59d8ff'); if (g) { fx?.ring(this.at(g.x, g.z, 0.3, _v), 9, { color: 0x59d8ff, life: 0.5 }); fx?.sparksAt(this.at(g.x, g.z, 2.5, _v), 40, { color: 0x8ae6ff, speed: 12, life: 0.6, width: 0.04 }); } audio.play('awaken', { rate: 0.9 + e.n * 0.07, vol: 0.8 }); break; }
      case 'gates': if (e.clean) H.announce('NOT ONE TOO LATE', 'Five crystals and three filaments more', '#6dffb0'); break;
      case 'late': H.announce('IT CLOSED', 'It opens again, and something came out', '#ff4a4a'); audio.play('call', { rate: 0.7 }); break;
      case 'wave': H.announce(e.n === e.of ? 'THE LAST WAVE' : `WAVE ${e.n} OF ${e.of}`, '', '#ffb35c'); audio.play('call', { rate: 0.8 }); break;
      case 'held': H.announce('IT HOLDS', '', '#6dffb0'); audio.play('perfect'); break;
      case 'kill': if (my) this.myKills++; if (q) { q.th.alive = false; this.haz.cancel(e.f); const at = _v.copy(q.th.pos).setY(q.th.pos.y + q.th.height * 0.5); fx?.sparksAt(at, q.th.big ? 60 : 24, { color: f?.T.color ?? VIOLET, speed: q.th.big ? 14 : 9, life: 0.7, width: 0.045, floor: q.th.pos.y }); fx?.ring(at.setY(q.th.pos.y + 0.1), q.th.big ? 9 : 2.4, { life: 0.5, color: f?.T.color ?? VIOLET }); if (!my || !this.link.local) { if (this.fight.lock === q.th) this.fight.lock = null; audio.play('ko', { vol: 0.45, gap: 0.08 }); } if (q.th.big) H.announce(`${(f?.name || 'IT').toUpperCase()} IS DOWN`, '', '#ffb840'); } break;
      case 'dazed': if (q) { this.haz.cancel(e.f); fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 3.4, { color: 0xffd23f, life: 0.5 }); if (q.th.big) H.announce('CORE OPEN', 'Everything you have, now', '#ffd23f'); } break;
      case 'freeze': if (q) fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 2.6, { color: 0x6fe8ff, life: 0.5 }); break;
      case 'mark': if (q && !my) fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 2, { color: 0xff8ad0, life: 0.5 }); break;
      case 'key': H.announce(`ECHO ${e.n} OF ${S.keys.length}`, `${who(e.p)} took it`, '#b98cff'); audio.play('awaken', { rate: 0.9 + e.n * 0.12 }); break;
      case 'cache': { const c = this.map.caches.find((x) => x.id === e.id); fx?.sparksAt(this.at(c.x, c.z, 1, _v), 22, { color: { crate: 0x5fe08a, coffer: 0xb05cff, vault: 0xffb840, hoard: 0xff5a3a, reliquary: 0xffe9a0 }[c.kind], speed: 7, life: 0.6, width: 0.03 }); audio.play('land', { rate: 1.3 }); break; }
      case 'anchor': H.announce('ANCHOR SET', 'Stay in its ring until it closes', '#59d8ff'); audio.play('call'); break;
      case 'anchored': H.announce(`ANCHOR ${e.n} OF ${S.anchors.length} HOLDS`, '', '#6dffb0'); audio.play('perfect'); break;
      case 'sealed': this.unfreeze(); H.announce('TIME RESTARTS', this.map.god ? 'Open what it kept, and call the skiff' : 'Leave now, or see what is behind it', '#6dffb0'); audio.play('ultEnd'); break;
      case 'hunted': { const T = f?.T || RYFTS[this.map.hunt[0].type]; H.announce(T.name.toUpperCase(), T.name === 'Harrier' ? 'Get out from under its dives' : 'Dodge red, parry yellow, open its core', css(T.color)); audio.play('call', { rate: 0.6 }); break; }
      case 'boss': this.breach.reopen(); H.announce(this.called, this.great.title || 'Hour Without Hands', this.hue, this.great.god); audio.play('ultEnd', { rate: this.great.god ? 0.45 : 0.6 }); if (this.sword) this.sword.shake = this.great.god ? 1.2 : 0.7; break;
      case 'bossphase': { const s = f?.T.say?.[e.n - 2] || (e.n === 2 ? ['IT WINDS BACK', 'Faster, and it calls for help'] : ['THE LAST HOUR', 'Get out of the great circle']); H.announce(s[0], s[1], css(f?.T.color ?? 0xff3d8a)); } this.breach.want = 1; audio.play('awaken', { rate: 0.6 }); break;
      case 'call': H.announce('SKIFF ON ITS WAY', `Hold the pad for ${RULES.callT} s`, '#ff8a3d'); audio.play('call'); break;
      case 'missed': H.announce('IT COULD NOT WAIT', 'Call it again', '#ff4a4a'); break;
      case 'phase': if (e.p === 'hunt') H.announce('SOMETHING HEAVY', `It has heard you: to ${this.map.hunt.map((h) => h.name).join(' and ')}`, '#ff7a2a'); else if (e.p === 'anchors') H.announce('THE WAY IS OPEN', `Set the ${['', 'one', 'two', 'three', 'four'][this.map.anchors.length]} anchors`, '#59d8ff'); else if (e.p === 'siege') H.announce('THEY ARE COMING', `Hold ${this.map.siege.name}`, '#ffb35c'); else if (e.p === 'gates') H.announce('THE RIFTS ARE OPEN', 'One after another, and not for long', '#59d8ff'); else if (e.p === 'god') H.announce('IT KNOWS YOU ARE HERE', `To ${this.map.core.name || 'the tear'}`, this.hue); else if (e.p === 'land') H.announce('THE SKIFF IS DOWN', 'Everybody into the ring', '#6dffb0'); else if (e.p === 'choice' && S.bossDone) this.breach.close(); break;
      case 'loot': { const m = MATERIALS[e.item]; H.loot(m.name, e.n, TIERS[m.tier]); if (my || TIERS[m.tier].n >= 2) audio.play('perfect', { rate: 1.3 + TIERS[m.tier].n * 0.1, vol: 0.3, gap: 0.05 }); break; }
      case 'gift': if (e.unlock && !UNLOCK[e.unlock] || e.relic && !COLLECTIBLE[e.relic]) break; if (e.unlock) this.found.push(e.unlock); if (e.unlock) { const u = UNLOCK[e.unlock], dup = locker.unlock(e.unlock); H.gift(u.name, dup ? `You had it: ${dup.fragment} fragments instead` : 'Secured: yours whatever happens', TIERS[u.tier]); } else { const c = COLLECTIBLE[e.relic]; H.gift(c.name, 'A relic for Eden, if you get out with it', TIERS[c.rarity]); } audio.play('perfect', { rate: 0.8 }); break;
      case 'heal': if (my) { this.fight.hp = Math.min(100, this.fight.hp + e.n); fx?.sparksAt(_v.copy(this.P.pos).setY(this.P.pos.y + 1), 14, { color: 0x6dffb0, speed: 4, life: 0.6, width: 0.03, grav: -2 }); if (!e.soft) audio.play('perfect', { rate: 1.6, vol: 0.3 }); } break;
      case 'down': if (my) this.fall(); else H.announce(`${who(e.p).toUpperCase()} IS DOWN`, 'Get them up', '#ff4a4a'); break;
      case 'up': if (my) this.rise(e); else if (e.how === 'revive') H.warn(`${who(e.p)} is back on their feet`); break;
      case 'lost': if (!my) H.warn(`${who(e.p)} is out of the mission`); break;
      case 'join': if (!my && this.started && !e.bot) H.warn(`${e.name} ${e.back ? 'is back' : 'has joined'}`); break;
      case 'left': if (!my) H.warn(`${e.name} has left`); break;
      case 'shot': if (!my && this.sword) { const a = new THREE.Vector3(e.a[0] + this.off.x, e.a[1], e.a[2] + this.off.z), b = new THREE.Vector3(e.b[0] + this.off.x, e.b[1], e.b[2] + this.off.z); const own = this.mates.list.get(e.p)?.sword; if (['fan', 'fanup', 'gust'].includes(e.k)) { if (own?.cls.fan) { if (e.k === 'gust') own.blowGust(a, b.sub(a).normalize()); else own.spin(a, b, e.k === 'fanup'); } } else if ([a.x, a.y, b.x, b.y].every(Number.isFinite)) { Object.getPrototypeOf(this.sword.bullets).fire.call(this.sword.bullets, a, b, { kind: 'air', charm: e.k === 'charm', star: e.k === 'star', color: e.k === 'charm' || e.k === 'star' ? 0x4dffb0 : e.k === 'rifle' ? 0xff4fa8 : e.k === 'mount' ? 0x8a9cff : 0x39d8ff, speed: e.k === 'rifle' ? 420 : undefined }); if (e.k === 'charm' || e.k === 'star') audio.play('slash', { vol: 0.2, rate: 1.7, gap: 0.05 }); else audio.play(e.k === 'mount' ? 'pistol' : e.k, { vol: 0.35, gap: 0.05 }); } } break;
      case 'art': if (!my) { const at = this.at(e.x, e.z, 0.12, _v); this.mates.art(e.p, e.k, this.at(e.x, e.z)); if (['mend', 'seal', 'shrine'].includes(e.k)) break; fx?.ring(at, e.k === 'slowaim' ? 5 : 2.6, { life: 0.5, color: e.k === 'decoy' ? 0x4dffb0 : ['slowaim', 'mark', 'echo'].includes(e.k) ? 0xff8ad0 : 0x6fe8ff }); } break;
      case 'result': this.app.missions.over(e.r); break;
      default:
    }
  }
  // time starts again: the crowd wakes up where it stood, and runs
  unfreeze() {
    this.breach.close(); const L = this.view.life; this.view.lifeK = 1;
    for (const p of [this.map.core, ...this.map.keys]) L.panic?.(p.x + this.off.x, p.z + this.off.z, 60);
    if (this.sword) { this.sword.shake = 1; this.fx?.ring(this.at(this.map.core.x, this.map.core.z, 0.2), 26, { life: 1.2, color: 0x6dffb0 }); }
  }

  // ---------------- where to go: { x, z, name, kind } for the screen's edge
  goals() {
    const S = this.S, m = this.map, out = [], ph = S.phase;
    for (const p of S.players.values()) if (p.id !== this.me && p.down && !p.lost && !p.gone) out.push({ x: p.x, z: p.z, name: p.name, kind: 'help', col: '#ff4a4a' });
    if (ph === 'keys') for (const k of S.keys) { if (!k.got) out.push({ x: k.x, z: k.z, name: k.name.replace(' echo', ''), kind: 'key', col: '#b98cff' }); }
    if (ph === 'hunt') { let any = false; for (const f of S.foes.values()) if (f.T.rank === 'miniboss' && f.st !== 'dead') { any = true; out.push({ x: f.x, z: f.z, name: f.T.name, kind: 'fight', col: '#ff7a2a' }); } if (!any) for (const h of m.hunt) out.push({ x: h.x, z: h.z, name: h.name, kind: 'fight', col: '#ff7a2a' }); }
    if (ph === 'gates') { const g = m.gates[S.gate.n], q = m.gates[S.gate.n + 1]; if (g) out.push({ x: g.x, z: g.z, name: `${Math.ceil(Math.max(0, S.gate.t))} s`, kind: 'gate', col: S.gate.t < 6 ? '#ff4a4a' : '#59d8ff' }); if (q) out.push({ x: q.x, z: q.z, name: 'then', kind: 'gate', col: '#5a7fa8' }); }
    if (ph === 'siege') out.push({ x: m.siege.x, z: m.siege.z, name: m.siege.name, kind: 'fight', col: '#ffb35c' });
    if (ph === 'god') { let w = 0; for (const f of S.foes.values()) if (f.T.rank === 'ward' && f.st !== 'dead') { w++; out.push({ x: f.x, z: f.z, name: 'Ward', kind: 'boss', col: '#ffe9a0' }); } if (!w && !this.come) out.push({ x: m.core.x, z: m.core.z, name: this.great.name, kind: 'boss', col: this.hue }); }
    if (S.bossDone) for (const c of S.caches) if (c.after && !c.open && !c.hid) out.push({ x: c.x, z: c.z, name: c.kind === 'reliquary' ? 'Reliquary' : 'Hoard', kind: 'key', col: '#ffe9a0' });
    { const c = this.wheels.car, P = this.P; if (c && !c.wrecked && !this.wheels.driving && P && Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) > 9) out.push({ x: c.pos.x - this.off.x, z: c.pos.z - this.off.z, name: 'Your ride', kind: 'car', col: '#9aa4c0' }); }
    if (ph === 'anchors') for (const a of S.anchors) if (a.k < 1) out.push({ x: a.x, z: a.z, name: a.on ? `${Math.round(a.k * 100)}%` : 'Anchor', kind: 'anchor', col: a.blocked && a.on ? '#ff4a4a' : '#59d8ff' });
    if (ph === 'choice') { out.push({ x: m.beacon.x, z: m.beacon.z, name: 'Call the skiff', kind: 'out', col: '#ff8a3d' }); if (!S.bossDone && m.boss) out.push({ x: m.core.x, z: m.core.z, name: this.great.name, kind: 'boss', col: this.hue }); }
    if (ph === 'extract' || ph === 'land') out.push({ x: m.beacon.x, z: m.beacon.z, name: ph === 'land' ? 'Get in' : 'Hold the pad', kind: 'out', col: '#6dffb0' });
    return out;
  }
}
