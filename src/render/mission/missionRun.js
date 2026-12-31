import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { MATERIALS, TIERS, UNLOCK, CACHES } from '../../data/loot.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { locker } from '../../sim/locker.js';
import { RULES } from '../../sim/mission/sim.js';
import { RYFTS } from '../../data/ryfts.js';
import { makeRyft, ryftClock } from './ryftModels.js';
import { Hazards } from './hazards.js';
import { Breach } from './breach.js';
import { Props } from './props.js';
import { Mates } from './mates.js';
import { bodyLine } from '../chars/bodyNet.js';

// A MISSION ON THIS MACHINE: the rules (sim/mission, here or at the host's: `link`) put on to the real street. It lends the
// Ryfts to the street fight as foes (osm/streetFight.js `foreign`), so every cut, shot, lock-on and team strike works on them
// as it does on a street gang, and says of each blow only that it was struck: what it did is the mission's to say. Your
// own body is yours: where you are, whether a blow found you, what health you have left.
//
//   link: { S: the mission's state (sim or replica), me: your id, coop, local, claim(m), step(dt), drain() }
const YELLOW = new THREE.Color(1, 0.8, 0.15), RED = new THREE.Color(1, 0.16, 0.2), VIOLET = 0xb06bff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();


export class MissionRun {
  constructor(app, link, { map, mission, difficulty }, hud) {
    Object.assign(this, { app, link, map, mission, difficulty, hud, view: app.earthView, me: link.me, S: link.S });
    const V = this.view; this.scene = V.scene;
    const o = V.toScene(mission.lat, mission.lon); this.off = { x: o.x, z: o.z };
    this.floors = new Map(); this.foes = new Map(); this.t = 0; this.sendT = 0; this.downed = false; this.near = null; this.log = []; this.found = []; this.myKills = 0; // (found, myKills: for a results screen without the host's word)
    this.settle(true); // (how high the ground is as they are set down)
    this.breach = new Breach(this.scene, map, { off: this.off, floor: (x, z) => this.floor(x, z), grid: this.S.grid, few: app.quality === 'mobile' || app.quality === 'low' });
    this.props = new Props(this); this.hazGroup = new THREE.Group(); this.hazGroup.name = 'hazards'; this.scene.add(this.hazGroup); this.haz = new Hazards(this, this.hazGroup); this.mates = new Mates(this);
    this.foreign = { state: 'fight', name: 'Ryfts', style: { name: 'Ryfts', col: VIOLET }, thugs: [], x: 0, z: 0 };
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
    const m = this.map, L = (this.marks ||= [m.start, m.core, m.beacon, m.ravager, m.breach, ...m.keys, ...m.anchors, ...m.caches, ...m.packs, ...m.zones].map((p) => ({ x: p.x + this.off.x, z: p.z + this.off.z, y: null })));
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

  // (one of each kind of thing that appears later, under the loading picture: their shaders are made there and not in the first fight)
  warm() {
    // (the great ones' shapes too, and the skiff's, and what can lie about: each came in with a jolt when it first turned up)
    const at = this.at(this.map.start.x, this.map.start.z, 0.2), kinds = Object.entries(RYFTS).map(([k, T]) => makeRyft(k, T, 1)), G = new THREE.Group(), skiff = this.props.craft(), was = skiff.parent;
    kinds.forEach((m, i) => { m.root.position.set(4 + i * 3, 0, 3); G.add(m.root); }); this.props.samples().forEach((m, i) => { m.position.set(3 + i, 1, 0); G.add(m); });
    skiff.visible = true; skiff.position.set(9, 5, 6); G.add(skiff); G.position.copy(at); this.scene.add(G);
    this.dummy = { dispose: () => { skiff.visible = false; was.add(skiff); G.removeFromParent(); for (const m of kinds) m.dispose(); } };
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
    this.settle(true); this.place(x, z, s.yaw); this.started = true; this.S.drain?.();
    if (this.S.sealed) { this.breach.close(); V.lifeK = 1; } // (come in late)
    this.hud.show(this); this.hud.announce(this.mission.short, 'Shibuya · 18:21', '#b46bff');
    audio.play('crew');
  }
  place(x, z, yaw = null) {
    const P = this.P, W = this.view.walk; if (!P) return;
    P.pos.copy(this.at(x, z, 0.3)); P.vel.set(0, 0, 0); P.action = null; P.state = 'air'; P.grounded = false; if (yaw != null) { P.yaw = yaw; W.camYaw = yaw + Math.PI; W.camPitch = 0.08; }
    W.safe = { pos: P.pos.clone(), yaw: P.yaw }; W.snap = true; W.colT = 0;
  }
  end() {
    this.dummy?.dispose();
    const V = this.view, F = this.fight, W = V.walk;
    if (V.mission === this) V.mission = null;
    if (this.was) { V.lifeK = 1; W.solo = this.was.solo || false; V.life.setQuality(this.app.quality, this.app.set); }
    if (this.started && F.foreign === this.foreign) { F.foreign = null; F.rules = null; F.lock = null; F.chain = null; F.hp = 100; }
    this.unhook(); if (this.downed && W.sword) { W.sword.act = null; if (this.P) this.P.action = null; }
    this.breach.dispose(); this.props.dispose(); this.haz.dispose(); this.hazGroup.removeFromParent(); this.mates.dispose();
    for (const f of this.foes.values()) f.model.dispose(); this.foes.clear(); this.hud.hide();
  }

  // ---------------- each frame, before your own step (earthView.updateOnFoot). real: s. It may take controls away (I)
  update(real, I) {
    const W = this.view.walk, F = this.fight, P = this.P, S = this.S;
    if (!P) return;
    this.hook(W.sword);
    // alone the whole mission takes part in your slow motion; with others it runs on
    const dt = this.link.coop ? real : real * F.beat() * (W.sword?.arts?.calm ?? 1);
    this.dt = dt; this.t += real; ryftClock(dt); this.settle();
    this.link.step(dt);
    for (const e of this.link.drain()) this.event(e);
    if (!this.view.mission) return; // (that was the end of it)
    // (the mission is this big; past it there is only the ordinary evening)
    const lim = (S.grid.n * S.grid.cell) / 2 + 5, px = P.pos.x - this.off.x, pz = P.pos.z - this.off.z;
    if (Math.abs(px) > lim || Math.abs(pz) > lim) { P.pos.x = this.off.x + THREE.MathUtils.clamp(px, -lim, lim); P.pos.z = this.off.z + THREE.MathUtils.clamp(pz, -lim, lim); this.hud.warn('The city goes on from here. The breach does not'); }
    this.syncFoes(dt); this.haz.update(dt);
    if (this.downed) this.lying(I); else this.reach(I);
    this.tellMe(real);
    if (W.sword) { const z = this.map.zones.find((q) => q.kind === 'surge' && Math.hypot(q.x - px, q.z - pz) < q.r); W.sword.temporal.regenK = z ? 3 : 1; }
    this.breach.sway(dt); this.props.update(real); this.mates.update(real);
    this.hud.frame(this, real);
  }
  // a frame in which you are not looking (the street menu, or the page behind another one): the mission goes on without you
  idle(dt) {
    this.link.step(dt); this.t += dt; this.settle();
    for (const e of this.link.drain()) this.event(e);
    if (!this.view.mission) return;
    this.syncFoes(dt); this.haz.update(dt); this.tellMe(dt);
  }

  // ---------------- you, for the others
  mine() {
    const P = this.P, a = this.view.walk.sword?.act; if (!P || this.downed || this.S.over) return null;
    const from = a?.kind === 'dash' ? { x: a.from.x - this.off.x, z: a.from.z - this.off.z } : null, x = P.pos.x - this.off.x, z = P.pos.z - this.off.z;
    return { x, z, up: P.pos.y - this.floor(x, z), from };
  }
  tellMe(dt) {
    const P = this.P, W = this.view.walk; if (!P) return;
    if (!this.link.local && (this.sendT -= dt) > 0) return;
    this.sendT = 0.07;
    const x = P.pos.x - this.off.x, z = P.pos.z - this.off.z, r = (v) => Math.round(v * 100) / 100;
    this.link.claim({ t: 'me', x: r(x), z: r(z), h: r(P.pos.y - this.floor(x, z)), yaw: r(P.yaw), hp: Math.round(this.fight.hp), en: Math.round(W.sword?.temporal.energy || 0), a: bodyLine(P, W.ch, W.sword) }, true);
  }
  fall() {
    if (this.downed) return;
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
    F.hp = e.how === 'recall' ? 100 : 45; F.graceT = 2; for (const m of W.squad || []) { m.down = false; m.hp = Math.max(m.hp, e.how === 'recall' ? 100 : 45); }
    if (S) S.act = null; this.P.action = null; if (e.how === 'recall') this.place(e.x, e.z);
    S?.fx.ring(_v.copy(this.P.pos).setY(this.P.pos.y + 0.1), 5, { life: 0.6, color: 0x6fe8ff }); audio.play('awaken', { rate: 1.2 });
  }

  // ---------------- what your sword, your gun and your arts do, said to the mission
  hook(S) {
    if (S === this.sword) return;
    this.unhook(); this.sword = S; if (!S) return;
    S.temporal.live = this.link.coop;
    S.temporal.onArt = (k, d) => {
      const id = (t) => t?.rid ?? null, c = { t: 'art', k };
      if (k === 'tdash') c.fs = d.fs.map(id).filter((x) => x != null); else if (k === 'slowaim') c.on = d.on; else if (d.f) c.f = id(d.f);
      if (k === 'counter' ? d.f : k !== 'echo') this.link.claim(c);
      if (this.link.coop && d.on !== false && !(k === 'counter' && d.f)) { const m = this.mine(); if (m) this.link.claim({ t: 'fx', k, x: m.x, z: m.z, h: m.up, f: c.f }); }
    };
    if (this.link.coop) { const B = S.bullets, was = B.fire; B.fire = (a, b, o) => { was.call(B, a, b, o); this.link.claim({ t: 'shot', a: this.zone(a), b: this.zone(b), k: S.kit.scope ? 'rifle' : 'pistol' }, true); }; this.unfire = () => { B.fire = was; }; }
  }
  unhook() { if (!this.sword) return; this.sword.temporal.onArt = null; this.sword.temporal.live = false; this.sword.temporal.regenK = 1; this.unfire?.(); this.unfire = null; this.sword = null; }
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
  take(id, dmg, mv) {
    const f = this.S.foes.get(id), q = this.foes.get(id); if (!f || !q) return { dmg: 0, dead: false };
    const m = (mv.gun ? 'g' : '') + (mv.echo ? 'e' : '') + (mv.zone ? 'z' : '') + (mv.heavy || mv.launch || mv.chain || mv.assist ? 'h' : '') + (mv.finisher ? 'x' : ''), was = f.hp, dazed = f.st === 'dazed', marked = f.mark > 0;
    this.link.claim({ t: 'hit', f: id, d: Math.round(dmg * 10) / 10, m, z: Math.round((mv.daze || 0) * 100) / 100 });
    let d = was - f.hp;
    if (!this.link.local) { d = dmg * (marked ? 1.45 : 1) * (dazed ? 1.5 : f.T.armour || 1); f.hp = Math.max(1, f.hp - d); }
    else if (d <= 0) return { miss: f.st !== 'dead' && f.st !== 'rise', dmg: 0 };
    q.model.flash();
    return { dmg: d, dead: this.link.local && f.st === 'dead', dazed: this.link.local && !dazed && f.st === 'dazed', marked };
  }

  // ---------------- a blow of theirs found you (hazards.js)
  glint(h) { const q = this.foes.get(h.f); if (q && h.k !== 'circle') this.fight.glint(q.th, h.tell === 'red' ? RED : YELLOW); }
  struck(h) {
    const q = this.foes.get(h.f), W = this.view.walk; if (!q || !W.sword || this.downed) return;
    const g = Object.create(q.th); Object.assign(g, { T: { ...q.th.T, dmg: h.dmg, tell: h.tell }, vel: new THREE.Vector3(), daze: 0, state: '' });
    if (h.k === 'circle' && Math.hypot(h.x - (this.P.pos.x - this.off.x), h.z - (this.P.pos.z - this.off.z)) > 0.4) g.pos = this.at(h.x, h.z);
    if (this.fight.strike(g, this.P, W.sword) === 'parry') this.link.claim({ t: 'parry', f: h.f });
  }
  landed(h) {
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
      if (!S.bossDone && near(this.map.core)) set('core', 'WAKE THE RIFTBORN', 'A great deal harder. Far better paid');
      if (near(this.map.beacon)) S.beaconCd > 0 ? set(null, 'NO SIGNAL YET', `${Math.ceil(S.beaconCd)} s`) : set('beacon', 'CALL THE SKIFF', `It takes ${RULES.callT} s, and they will hear it`);
    }
    for (const c of S.caches) if (!c.open && near(c)) ready(c) ? set(c.id, 'OPEN', CACHES[c.kind].name) : set(null, 'SEALED', 'Its guards hold it shut');
    const id = I.use && this.near?.id ? this.near.id : null;
    if (id !== this.using || (id && (this.useT = (this.useT || 0) - this.dt) <= 0)) { this.useT = 0.2; if (id || this.using) this.link.claim({ t: 'use', id, on: !!id }); this.using = id; }
    this.useK = id && this.player?.using === id ? Math.min(1, this.player.useK || 0) : 0;
  }

  // ---------------- what happened
  event(e) {
    const S = this.S, H = this.hud, q = e.f != null ? this.foes.get(e.f) : null, f = e.f != null ? S.foes.get(e.f) : null, fx = this.fx, who = (id) => (id === this.me ? 'You' : S.players.get(id)?.name || 'Somebody'), my = e.p === this.me;
    if (e.to && e.to !== this.me) return;
    this.log.push(e.e); if (this.log.length > 60) this.log.shift();
    switch (e.e) {
      case 'haz': this.haz.add({ ...e }); break;
      case 'nohaz': this.haz.cancel(e.f); break;
      case 'rise': if (f) { fx?.ring(this.at(f.x, f.z, 0.12, _v), f.T.rank === 'common' ? 1.8 : 4, { life: 0.6, color: VIOLET }); fx?.sparksAt(this.at(f.x, f.z, 0.3, _v), 10, { color: VIOLET, speed: 5, life: 0.6, width: 0.04, dir: _w.set(0, 1, 0), spread: 0.6 }); } break;
      case 'blink': { const a = this.at(e.x, e.z, 1.2, _v); fx?.sparksAt(a, 16, { color: 0x38e1ff, speed: 6, life: 0.35, width: 0.03, grav: 0 }); if (q) { this.haz.cancel(e.f); if (this.fight.lock === q.th && Math.random() < 0.5) this.fight.lock = null; } audio.play('dash', { rate: 1.6, vol: 0.35, gap: 0.08 }); break; }
      case 'miss': if (q && !this.link.local) this.fight.fx('dmg', { th: q.th, n: 'MISS', tone: 'gun' }); break;
      case 'kill': if (my) this.myKills++; if (q) { q.th.alive = false; this.haz.cancel(e.f); const at = _v.copy(q.th.pos).setY(q.th.pos.y + q.th.height * 0.5); fx?.sparksAt(at, q.th.big ? 60 : 24, { color: f?.T.color ?? VIOLET, speed: q.th.big ? 14 : 9, life: 0.7, width: 0.045, floor: q.th.pos.y }); fx?.ring(at.setY(q.th.pos.y + 0.1), q.th.big ? 9 : 2.4, { life: 0.5, color: f?.T.color ?? VIOLET }); if (!my || !this.link.local) { if (this.fight.lock === q.th) this.fight.lock = null; audio.play('ko', { vol: 0.45, gap: 0.08 }); } if (q.th.big) H.announce(`${(f?.name || 'IT').toUpperCase()} IS DOWN`, '', '#ffb840'); } break;
      case 'dazed': if (q) { this.haz.cancel(e.f); fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 3.4, { color: 0xffd23f, life: 0.5 }); if (q.th.big) H.announce('CORE OPEN', 'Everything you have, now', '#ffd23f'); } break;
      case 'freeze': if (q) fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 2.6, { color: 0x6fe8ff, life: 0.5 }); break;
      case 'mark': if (q && !my) fx?.ring(_v.copy(q.th.pos).setY(q.th.pos.y + 0.1), 2, { color: 0xff8ad0, life: 0.5 }); break;
      case 'key': H.announce(`ECHO ${e.n} OF ${S.keys.length}`, `${who(e.p)} took it`, '#b98cff'); audio.play('awaken', { rate: 0.9 + e.n * 0.12 }); break;
      case 'cache': { const c = this.map.caches.find((x) => x.id === e.id); fx?.sparksAt(this.at(c.x, c.z, 1, _v), 22, { color: c.kind === 'vault' ? 0xffb840 : 0x5fe08a, speed: 6, life: 0.6, width: 0.03 }); audio.play('land', { rate: 1.3 }); break; }
      case 'anchor': H.announce('ANCHOR SET', 'Stay in its ring until it closes', '#59d8ff'); audio.play('call'); break;
      case 'anchored': H.announce(`ANCHOR ${e.n} OF ${S.anchors.length} HOLDS`, '', '#6dffb0'); audio.play('perfect'); break;
      case 'sealed': this.unfreeze(); H.announce('TIME RESTARTS', 'The Scramble is yours. Leave now, or see what is behind it', '#6dffb0'); audio.play('ultEnd'); break;
      case 'ravager': H.announce('RAVAGER', 'Dodge red, parry yellow, open its core', '#ff7a2a'); audio.play('call', { rate: 0.6 }); break;
      case 'boss': this.breach.reopen(); H.announce('THE RIFTBORN', 'Hour Without Hands', '#ff3d8a'); audio.play('ultEnd', { rate: 0.6 }); break;
      case 'bossphase': H.announce(e.n === 2 ? 'IT WINDS BACK' : 'THE LAST HOUR', e.n === 2 ? 'Faster, and it calls for help' : 'Get out of the great circle', '#ff3d8a'); this.breach.want = 1; audio.play('awaken', { rate: 0.6 }); break;
      case 'call': H.announce('SKIFF ON ITS WAY', `Hold the pad for ${RULES.callT} s`, '#ff8a3d'); audio.play('call'); break;
      case 'missed': H.announce('IT COULD NOT WAIT', 'Call it again', '#ff4a4a'); break;
      case 'phase': if (e.p === 'ravager') H.announce('ALL THREE ECHOES', 'Something heavy has heard them: to the Scramble', '#ff7a2a'); else if (e.p === 'anchors') H.announce('THE SCRAMBLE IS OPEN', 'Set the three anchors', '#59d8ff'); else if (e.p === 'land') H.announce('THE SKIFF IS DOWN', 'Everybody into the ring', '#6dffb0'); else if (e.p === 'choice' && S.bossDone) this.breach.close(); break;
      case 'loot': { const m = MATERIALS[e.item]; H.loot(m.name, e.n, TIERS[m.tier]); if (my || TIERS[m.tier].n >= 2) audio.play('perfect', { rate: 1.3 + TIERS[m.tier].n * 0.1, vol: 0.3, gap: 0.05 }); break; }
      case 'gift': if (e.unlock && !UNLOCK[e.unlock] || e.relic && !COLLECTIBLE[e.relic]) break; if (e.unlock) this.found.push(e.unlock); if (e.unlock) { const u = UNLOCK[e.unlock], dup = locker.unlock(e.unlock); H.gift(u.name, dup ? `You had it: ${dup.fragment} fragments instead` : 'Secured: yours whatever happens', TIERS[u.tier]); } else { const c = COLLECTIBLE[e.relic]; H.gift(c.name, 'A relic for Eden, if you get out with it', TIERS[c.rarity]); } audio.play('perfect', { rate: 0.8 }); break;
      case 'heal': if (my) { this.fight.hp = Math.min(100, this.fight.hp + e.n); fx?.sparksAt(_v.copy(this.P.pos).setY(this.P.pos.y + 1), 14, { color: 0x6dffb0, speed: 4, life: 0.6, width: 0.03, grav: -2 }); audio.play('perfect', { rate: 1.6, vol: 0.3 }); } break;
      case 'down': if (my) this.fall(); else H.announce(`${who(e.p).toUpperCase()} IS DOWN`, 'Get them up', '#ff4a4a'); break;
      case 'up': if (my) this.rise(e); else if (e.how === 'revive') H.warn(`${who(e.p)} is back on their feet`); break;
      case 'lost': if (!my) H.warn(`${who(e.p)} is out of the mission`); break;
      case 'join': if (!my && this.started) H.warn(`${e.name} ${e.back ? 'is back' : 'has joined'}`); break;
      case 'left': if (!my) H.warn(`${e.name} has left`); break;
      case 'shot': if (!my && this.sword) { const a = new THREE.Vector3(e.a[0] + this.off.x, e.a[1], e.a[2] + this.off.z), b = new THREE.Vector3(e.b[0] + this.off.x, e.b[1], e.b[2] + this.off.z); if ([a.x, a.y, b.x, b.y].every(Number.isFinite)) { Object.getPrototypeOf(this.sword.bullets).fire.call(this.sword.bullets, a, b, { kind: 'air', color: e.k === 'rifle' ? 0xff4fa8 : 0x39d8ff, speed: e.k === 'rifle' ? 420 : undefined }); audio.play(e.k, { vol: 0.35, gap: 0.05 }); } } break;
      case 'art': if (!my) { this.mates.art(e.p, e.k); const at = this.at(e.x, e.z, 0.12, _v); fx?.ring(at, e.k === 'slowaim' ? 5 : 2.6, { life: 0.5, color: ['slowaim', 'mark', 'echo'].includes(e.k) ? 0xff8ad0 : 0x6fe8ff }); } break;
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
    if (ph === 'ravager') out.push({ x: m.ravager.x, z: m.ravager.z, name: 'Scramble', kind: 'fight', col: '#ff7a2a' });
    if (ph === 'anchors') for (const a of S.anchors) if (a.k < 1) out.push({ x: a.x, z: a.z, name: a.on ? `${Math.round(a.k * 100)}%` : 'Anchor', kind: 'anchor', col: a.blocked && a.on ? '#ff4a4a' : '#59d8ff' });
    if (ph === 'choice') { out.push({ x: m.beacon.x, z: m.beacon.z, name: 'Call the skiff', kind: 'out', col: '#ff8a3d' }); if (!S.bossDone) out.push({ x: m.core.x, z: m.core.z, name: 'Riftborn', kind: 'boss', col: '#ff3d8a' }); }
    if (ph === 'extract' || ph === 'land') out.push({ x: m.beacon.x, z: m.beacon.z, name: ph === 'land' ? 'Get in' : 'Hold the pad', kind: 'out', col: '#6dffb0' });
    return out;
  }
}
