import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { CHARACTERS, picOf } from '../chars/vrmChar.js';
import { CLASSES, classOf } from '../chars/classes.js';
import { HumanSword } from '../chars/katana.js';
import { Stances } from '../chars/stances.js';
import { SWIFT } from '../chars/parkour.js';
import { worldOfHeight } from '../chars/bullets.js';
import { Tap, bodyLine } from '../chars/bodyNet.js';
import { StreetParkour } from '../osm/streetParkour.js';
import { SwordFx } from '../mech/swordFx.js';
import { decide, freshMind } from '../../sim/mission/botMind.js';
import { defOfCode, isMade } from '../../creator/mine.js';
import { ROLES, SWAP_CD } from '../earthWalk.js';

// YOUR AI TEAMMATES, in the flesh. On the machine that has the rules (yours alone, or the host's) each has a body of its own, and
// it is the same body yours is: the character, the controller that keeps it out of the walls, the weapons and every move of the
// class. Only the presses come from elsewhere: the mind (sim/mission/botMind.js) says what it would press. What they do goes to the
// mission as anybody's does, under their own id. Guests see them as they see everybody (mates.js).
//
// ALONE you can be any of them (swapTo): the two bodies stay where they are, and the one you leave goes on by itself. The
// squad's portraits, their keys and the street fight's "next of the squad" all come through there (earthWalk.js relay).
const _v = new THREE.Vector3(), r2 = (v) => Math.round(v * 100) / 100, HEAR = 32;
const WEIGHT = 0.5, SKIN = 0.62; // what a blow of theirs is worth against one of yours, and how much of one they feel: the mission is still yours to win

export class Squad {
  // M: the mission on this machine (missionRun.js). cards: who comes along: [{ id, name, char, cls, made, wear }]
  constructor(M, cards) {
    this.M = M; this.list = []; this.hot = false; const W = M.view.walk;
    this.solo = !M.link.coop; this.was = { squad: W.squad, cur: W.cur };
    const used = new Set([W.member]), lead = W.member; this.lead = lead;
    for (const [i, c] of cards.entries()) {
      const made = isMade(c.char) && ((c.made && defOfCode(c.made, c.char)) || null), def = CHARACTERS.find((q) => q.id === c.char) || made || CHARACTERS[0];
      // (one of the city's own squad is here already, or on the way)
      let m = (W.squad || []).find((q) => q.def.id === def.id && !used.has(q)); if (m) used.add(m); else { m = { def, key: W.keyOf(def), ch: null, loading: null, ...(ROLES[def.id] || ROLES.rachael), thumb: picOf(def.thumb) }; m.own = true; }
      Object.assign(m, { hp: 100, down: false, cls: c.cls });
      const B = { m, id: c.id, slot: i, wear: c.wear, mind: freshMind(i), P: null, sword: null, cols: [], colT: 0, swapT: 0, guardT: 0, graceT: 0, hurtT: 9, stuckT: 0, tipK: 0, wrap: new WeakMap(), targets: [], I: null };
      B.input = { move: { x: 0, y: 0 }, lookX: 0, lookY: 0, arts: [0, 0, 0] }; this.list.push(B);
    }
    if (this.solo && lead) {
      lead.cls = classOf(lead.def.id).id; lead.born = lead.cls; lead.down = false; W.squad = [lead, ...this.list.map((B) => B.m)]; W.cur = 0; W.relay = this; W.squad.forEach((m) => W.roleOf(m));
    }
    this.ready = (async () => { for (const B of [...this.list]) { if (this.over) return; await this.load(B); } })();
  }
  has(id) { return this.list.some((B) => B.id === id); }
  of(id) { return this.list.find((B) => B.id === id) || null; }
  // (somebody came or went while it runs: a friend takes an AI's place)
  async load(B) {
    const V = this.M.view, W = V.walk, c = await W.loadMember(B.m); if (!c || this.over || B.off) return;
    W.fx ||= new SwordFx(V.scene); const cls = CLASSES.find((q) => q.id === B.m.cls) || CLASSES[0];
    B.sword = c.katana ? (Array.isArray(B.wear) ? new HumanSword(c, W.fx, V.scene, cls, B.wear) : new HumanSword(c, W.fx, V.scene, cls)) : null; if (!B.sword) return;
    B.sword.stance = new Stances(c, V); B.P = this.body(c); this.wire(B); this.put(B); c.root.visible = true; c.root.name = 'squad-mate';
  }
  body(c) { const V = this.M.view, P = new StreetParkour(c, (x, z, h) => V.standAtXZ(x, z, h), (b, x, z) => V.osm?.roofAt(b, x, z) ?? null); P.pace(SWIFT); return P; }
  // where the mission has it
  put(B) { const p = this.M.S.players.get(B.id); if (p && B.P) { B.P.spawn(this.M.at(p.x, p.z, 0.1), p.yaw || 0); B.P.state = 'ground'; B.P.grounded = true; B.colT = 0; } }

  // what its weapon does is said to the mission under its own name, and nothing of it shakes your screen
  wire(B) {
    const M = this.M, S = B.sword, V = M.view, say = (m) => M.S.claim(B.id, m);
    Object.assign(S, { flashCb: null, punchCb: null, stopCb: null, onFire: null, onGunHit: null, aim: null, cam: null, ads: false, locked: null });
    S.world = worldOfHeight((x, z) => V.groundAtXZ(x, z)); S.temporal.live = true; S.onHeal = (n) => this.heal(B, n); S.onGive = (n, shrine) => say({ t: 'give', n, s: shrine ? 1 : 0 });
    S.temporal.onArt = (k, d) => { const c = M.artOf(k, d); if (k === 'counter' ? d.f : k !== 'echo') say(c); if (M.link.coop && d.on !== false && !(k === 'counter' && d.f)) { const p = M.S.players.get(B.id); say({ t: 'fx', k, x: c.x ?? p.x, z: c.z ?? p.z, h: p.h, f: c.f }); } };
    if (M.link.coop && !B.tap) { B.tap = new Tap(() => ({ shots: false })); M.tellShots(S, B.id); }
  }
  heal(B, n) { if (!B.m.down) B.m.hp = Math.min(100, B.m.hp + n); }

  // ---------------- each frame (before the blows are looked at: missionRun.js)
  step(dt) {
    const M = this.M, S = M.S; if (this.over) return; const W = M.view.walk, car = M.wheels.driving ? M.view.drive.car : null, was = audio.dim;
    if (this.solo) { const me = S.players.get(M.me), m = W.member; if (me && m) { const c = classOf(m.def.id).id; if (m === this.lead && c !== m.born) m.cls = m.born = c; me.cls = m.cls; } }
    for (const B of this.list) {
      const p = S.players.get(B.id); if (!p || p.gone) { this.drop(B); continue; }
      if (!B.P) { S.claim(B.id, { t: 'me', x: p.x, z: p.z, h: 0, yaw: p.yaw, hp: B.m.hp }); continue; }
      const near = B.P.pos.distanceTo(M.view.camera.position); audio.dim = 0.55 * Math.max(0, 1 - near / HEAR);
      for (let left = dt; left > 1e-5; left -= 0.05) this.one(B, p, Math.min(left, 0.05), car);
    }
    audio.dim = was; this.list = this.list.filter((B) => !B.off); this.apart(dt);
  }
  one(B, p, dt, car) {
    const M = this.M, S = M.S, V = M.view, W = V.walk, P = B.P, c = B.m.ch, sw = B.sword, off = M.off;
    B.graceT -= dt; B.hurtT += dt; B.swapT -= dt; B.guardT -= dt; if (c.spring) c.spring.breeze = W.air || null;
    if (p.down !== B.m.down) { B.m.down = p.down; if (p.down) this.lay(B); else this.up(B, p); }
    // along with you, in the car: out of sight, and out again beside it
    if (car && !p.down && (B.inside || P.pos.distanceTo(car.pos) < 14)) { if (!B.inside) { B.inside = true; sw.update(0, null, P, [], false); c.root.visible = false; } P.pos.copy(car.pos); P.vel.set(0, 0, 0); return this.say(B, true); }
    if (B.inside) { B.inside = false; const a = 2.1 * B.slot + P.yaw, q = S.grid.snap(P.pos.x - off.x + Math.sin(a) * 2.6, P.pos.z - off.z + Math.cos(a) * 2.6, 12) || p; P.spawn(M.at(q.x, q.z, 0.1), P.yaw); c.root.visible = true; B.colT = 0; }
    if (p.down) { // (on their back, where they fell)
      B.tipK = Math.min(1, B.tipK + dt * 3.2); const k = B.tipK * B.tipK * (3 - 2 * B.tipK); P.pos.y = M.floor(P.pos.x - off.x, P.pos.z - off.z); c.root.position.copy(P.pos).setY(P.pos.y + 0.18 * k); c.root.rotation.set(-1.45 * k, P.yaw, 0, 'YXZ'); c.update(dt); return this.say(B);
    }
    if (B.hurtT > 7) B.m.hp = Math.min(100, B.m.hp + 5 * dt);
    const K = sw.kit, can = { gun: K.gun, ult: K.canUlt(), rage: !K.breathes && K.canRage(), raging: K.raging, dash: K.canDash(), arts: sw.temporal.arts.filter((a) => sw.temporal.ready(a)).map((a) => a.id), busy: !!sw.act };
    B.mind.stuckT = B.stuckT; const I = decide(S, p, B.mind, M.haz.list, can, dt); B.I = I;
    if (I.warp) { this.puff(P.pos); P.spawn(M.at(I.warp.x, I.warp.z, 0.1), P.yaw); p.moved = 3; B.stuckT = 0; B.colT = 0; this.puff(P.pos); }
    const th = I.foe != null ? M.foes.get(I.foe)?.th : null, foe = th?.alive ? this.as(B, th) : null, J = B.input;
    // (the stick, in the frame of where it looks: at the foe, else where it goes)
    const look = foe ? Math.atan2(foe.pos.x - P.pos.x, foe.pos.z - P.pos.z) : I.x || I.z ? Math.atan2(I.x, I.z) : P.yaw, cy = look + Math.PI, fx = -Math.sin(cy), fz = -Math.cos(cy);
    J.move.y = I.x * fx + I.z * fz; J.move.x = I.x * Math.cos(cy) - I.z * Math.sin(cy); J.boost = I.run; J.jump = I.jump || (B.stuckT > 1.1 && B.stuckT < 1.3);
    if (I.guard) B.guardT = 0.3; J.guard = J.guardKey = B.guardT > 0 && !K.gun;
    J.attackHold = I.attack && !J.guard; J.attack = J.attackHold && !sw.act ? 1 : 0; J.dodge = I.dodge ? 1 : 0; J.spin = I.ult ? 1 : 0; J.heavy = 0; J.rage = I.rage ? 1 : 0; J.launch = 0; J.swap = 0;
    if (I.far !== K.gun && !sw.act && B.swapT <= 0) { J.swap = 1; B.swapT = 1.3; }
    sw.temporal.arts.forEach((a, i) => { J.arts[i] = a.id === I.art ? 1 : 0; });
    // what it can strike: the one it is after when that is near, else whatever is there
    const reach = K.scope ? 90 : 46, T = B.targets; T.length = 0; if (foe && foe.pos.distanceTo(P.pos) < 6 && !sw.arts?.marks) T.push(foe); else for (const t of M.foreign.thugs) if (t.alive && Math.abs(t.pos.x - P.pos.x) < reach && Math.abs(t.pos.z - P.pos.z) < reach) T.push(this.as(B, t));
    // (the ultimates that want a second press)
    if (sw.act?.kind === 'aim' && sw.t > 0.4) J.attack = 1;
    if (sw.arts?.marks) { const A = sw.arts; if (!A.marks.length) A.marks = T.filter((t) => t.pos.distanceTo(P.pos) < 60).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 4); J.attack = A.t > 0.6 ? 1 : 0; J.dodge = 0; J.guard = J.guardKey = false; }
    sw.camYaw = cy; sw.locked = foe; if (sw.stance) sw.stance.P = P; B.tap?.attach(sw, P);
    const pdt = sw.update(dt, J, P, T, true), x0 = P.pos.x, z0 = P.pos.z;
    if ((B.colT -= dt) <= 0) { B.colT = 0.35 + B.slot * 0.03; V.osm.collidersNear(P.pos.x, P.pos.z, 16, B.cols); }
    P.lastWall = P.wall?.box || null; P.wallCool = 0.5; P.wallPush = 0; // (no climbing: a wall is a wall)
    if (!B.safe || P.grounded) (B.safe ||= { pos: new THREE.Vector3(), yaw: 0 }).pos.copy(P.pos);
    P.update(pdt, J, { boxes: B.cols, camYaw: cy, killY: M.floor(P.pos.x - off.x, P.pos.z - off.z) - 30, spawn: B.safe, water: null });
    const want = Math.hypot(I.x, I.z) > 0.3 && !sw.act, went = Math.hypot(P.pos.x - x0, P.pos.z - z0) / Math.max(pdt, 1e-3); B.stuckT = want && went < 0.7 ? B.stuckT + dt : Math.max(0, B.stuckT - dt * (want ? 2 : 0.3));
    { const e = V.camera.position, n = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); c.root.visible = !(n < (c.root.visible ? 1.1 : 1.35) && e.y < P.pos.y + 2.2); } // (right before your eyes: not in the way)
    this.say(B); S.claim(B.id, { t: 'use', id: I.use, on: !!I.use }); if (B.tap) { const L = B.tap.take(); if (L.length) M.app.missions.crew?.passAct(B.id, L); }
  }
  // a foe as this one sees it: the same one, but a blow on it is this one's
  as(B, th) { let t = B.wrap.get(th); if (!t) { t = Object.create(th); t.hit = (dmg, dir, mv) => this.M.take(th.rid, dmg * WEIGHT, mv, B.id); B.wrap.set(th, t); } return t; }
  say(B, inside = false) {
    const M = this.M, P = B.P, x = P.pos.x - M.off.x, z = P.pos.z - M.off.z;
    M.S.claim(B.id, { t: 'me', x: r2(x), z: r2(z), h: inside ? 0 : r2(P.pos.y - M.floor(x, z)), yaw: r2(P.yaw), hp: B.m.hp, en: B.sword.temporal.energy, in: inside ? 1 : 0, ...(M.link.coop ? { a: bodyLine(P, B.m.ch, B.sword) } : {}) });
  }
  // nobody stands in anybody
  apart(dt) {
    const me = this.M.P, L = this.list.filter((B) => B.P && !B.inside && !B.m.down); if (!me) return;
    for (const B of L) for (const o of [me, ...L.map((q) => q.P)]) { if (o === B.P || B.sword.act) continue; const dx = B.P.pos.x - o.pos.x, dz = B.P.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d > 0.75 || Math.abs(B.P.pos.y - o.pos.y) > 1.5) continue; const k = ((0.75 - d) / (d || 1)) * Math.min(1, dt * 8), x = B.P.pos.x + (d ? dx : 1) * k, z = B.P.pos.z + dz * k; if (this.M.S.grid.open(x - this.M.off.x, z - this.M.off.z)) { B.P.pos.x = x; B.P.pos.z = z; } }
  }

  // ---------------- blows that find them (hazards.js)
  mine() { const o = this.M.off, out = []; for (const B of this.list) { if (!B.P || B.inside || B.m.down) continue; const a = B.sword.act, x = B.P.pos.x - o.x, z = B.P.pos.z - o.z; out.push({ id: B.id, x, z, up: B.P.pos.y - this.M.floor(x, z), from: a?.kind === 'dash' ? { x: a.from.x - o.x, z: a.from.z - o.z } : null }); } return out; }
  struck(h, id, g) {
    const B = this.of(id); if (!B?.P || B.m.down) return; const S = B.sword, was = audio.dim; audio.dim = 0.5 * Math.max(0, 1 - B.P.pos.distanceTo(this.M.view.camera.position) / HEAR);
    const r = S.temporal.catch(g, B.P) ? 'counter' : S.takeHit(g.pos, B.P);
    if (r === 'block') { const at = _v.copy(B.P.pos).setY(B.P.pos.y + 1.1); if (h.tell === 'red') this.hurt(B, h.dmg * 0.6); else { S.fx.sparksAt(at, 18, { color: 0xffe08a, speed: 9, life: 0.4, width: 0.03 }); if (S.t < 0.32) this.M.S.claim(id, { t: 'parry', f: h.f }); } } else if (r === 'hit') this.hurt(B, h.dmg);
    audio.dim = was;
  }
  hurt(B, d) { d *= SKIN * (B.graceT > 0 ? 0.35 : 1); B.graceT = 0.6; B.hurtT = 0; B.m.hp -= d; if (B.m.hp > 0) return; B.m.hp = 0; this.M.S.claim(B.id, { t: 'down' }); }
  event(e) { const B = this.of(e.p); if (!B) return; if (e.e === 'heal') this.heal(B, e.n); else if (e.e === 'up' && e.how === 'recall' && B.P) { this.put(B); this.puff(B.P.pos); } }
  lay(B) { const S = B.sword, P = B.P; B.m.hp = 0; B.tipK = 0; B.mind.foe = null; S.temporal.stop(P); S.arts?.stop(); S.update(0, null, P, [], false); P.action = null; P.vel.set(0, 0, 0); B.m.ch.play?.('idle', { fade: 0.3 }); }
  up(B, p) { B.m.hp = Math.max(1, p.hp); B.hurtT = 0; B.graceT = 2; B.stuckT = 0; B.sword.act = null; B.P.action = null; B.P.state = 'ground'; B.P.grounded = true; B.m.ch.root.rotation.set(0, B.P.yaw, 0, 'YXZ'); this.M.fx?.ring(_v.copy(B.P.pos).setY(B.P.pos.y + 0.1), 3, { life: 0.5, color: 0x6fe8ff }); }
  puff(at) { this.M.fx?.sparksAt(_v.copy(at).setY(at.y + 1), 16, { color: 0x6fe8ff, speed: 5, life: 0.4, width: 0.03, grav: 0 }); }

  // ---------------- alone: be another of them. forced: the one you were went down
  swapTo(i, fight, forced = false) {
    const M = this.M, W = M.view.walk, m = W.squad[i], B = this.list.find((q) => q.m === m), old = W.member, P = W.ctrl;
    if (!this.solo || !B?.P || !P || i === W.cur || m.down || M.downed || M.S.over || M.wheels.driving || (!forced && (W.swapCd > 0 || !W.active))) return false;
    if (!forced && ['mantle', 'climb', 'wallrun'].includes(P.state)) return false; if (W.held) W.letGo();
    const mine = W.sword, far = P.pos.distanceTo(B.P.pos), id = B.id;
    if (!M.S.swap(M.me, id)) return false;
    M.letUse(); mine.arts?.stop(); mine.update(0, null, P, [], false); P.action = null; W.lower(); M.unhook(); if (fight) old.hp = forced ? 0 : fight.hp;
    // (the bodies change hands, and nobody moves)
    const P2 = B.P, sw2 = B.sword; B.m = old; B.P = P; B.sword = mine; B.mind = freshMind(B.slot); B.cols = []; B.colT = 0; B.stuckT = 0; B.graceT = 0.5; B.guardT = 0; B.wrap = new WeakMap(); P.legs = null; P.boost = null; if (mine.kit) mine.kit.boost = null; this.wire(B); // (drinks and Mythics cards are yours: they go with you)
    sw2.arts?.marks && sw2.arts.cancel(); W.cur = i; W.ch = m.ch; W.ctrl = P2; W.take(sw2); sw2.locked = null; P2.wallCool = 0; P2.lastWall = null; W.safe = { pos: P2.pos.clone(), yaw: P2.yaw }; W.colT = 0; W.swapCd = SWAP_CD; W.snap = far > 16; M.hook(sw2);
    if (far > 6) W.camYaw = P2.yaw + Math.PI;
    if (fight) { fight.hp = m.hp; fight.lock = null; fight.graceT = Math.max(fight.graceT || 0, 0.5); fight.onSwap(P2, old, m, forced || far > 14); }
    if (forced) { old.down = true; this.lay(B); M.S.claim(id, { t: 'down' }); }
    return true;
  }

  // ---------------- the end
  drop(B) { B.off = true; B.sword?.dispose(); const c = B.m.ch; if (c) { c.onPose = null; c.root.visible = false; c.root.rotation.set(0, 0, 0); if (B.m.own || !(this.was.squad || []).includes(B.m)) { c.root.removeFromParent(); c.dispose(); B.m.ch = null; B.m.loading = null; } } delete B.m.cls; B.P = B.sword = null; }
  dispose() {
    if (this.over) return; const W = this.M.view.walk;
    // (you are yourself again, where you stand)
    if (this.solo && this.lead && W.member !== this.lead) { const B = this.list.find((q) => q.m === this.lead); if (B?.P && W.ctrl) { const P = W.ctrl, sw = W.sword, m = W.member; B.P.pos.copy(P.pos); B.P.vel.set(0, 0, 0); B.P.yaw = P.yaw; W.lower(); if (this.lead.ch) this.lead.ch.root.visible = W.active; W.ctrl = B.P; W.ch = this.lead.ch; W.ch.root.rotation.set(0, P.yaw, 0, 'YXZ'); W.ctrl.state = 'ground'; W.ctrl.grounded = true; W.ctrl.action = null; B.sword.act = null; W.take(B.sword); B.m = m; B.P = P; B.sword = sw; } }
    this.over = true; for (const B of this.list) this.drop(B); this.list = [];
    if (W.relay === this) { W.relay = null; W.squad = this.was.squad; W.cur = Math.max(0, W.squad.indexOf(this.lead)); for (const m of W.squad) { delete m.cls; m.hp = 100; m.down = false; W.roleOf(m); } }
  }
}
