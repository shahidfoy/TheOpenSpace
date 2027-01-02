import * as THREE from 'three';
import { audio } from '../../audio/audio.js';
import { ENERGY, artsOf } from '../../data/temporalArts.js';
import { locker } from '../../sim/locker.js';
import { Doubles, papersOf } from './paper.js';
import { JADE, mediumTurns, sealFace } from './mediumArts.js';

// TEMPORAL ENERGY and what it pays for (data/temporalArts.js has the numbers): three arts for each class on Z, X and V,
// wherever the class fights: the streets, the training sim, a mission. It belongs to a HumanSword (chars/katana.js),
// which calls it once a frame and tells it of every hit.
//
// What an art does to a foe is told to the foe: t.temporal(kind, data) when it has one (a Ryft: the host of the mission
// decides), else by the clocks the street's thugs and the training bots read: slowUntil, freezeUntil, markUntil.
// What you leave behind is paper (paper.js): a double in your own pose that tears into its sheets, or for a moment only its
// outline and its light.
// `calm`: how fast the world goes against you, read by the view that drives it, like the sniper's breath.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const BEGIN = { tdash: 'dash', counter: 'raise', slice: 'cut', slowaim: 'slowDown', mark: 'pin', echo: 'leaveOne', mend: 'mend', seal: 'seal', decoy: 'stand' }; // (the last three: mediumArts.js)
const CYAN = 0x6fe8ff, ROSE = 0xff8ad0;

export class TemporalKit {
  constructor(S, scene) {
    this.S = S; this.scene = scene; this.arts = artsOf(S.cls.id); this.color = S.cls.fan ? JADE : S.cls.gun.scope ? ROSE : CYAN;
    this.seals = []; this.faces = []; this.lure = null; // (the medium's: seals on the ground, what shows them, the double they go for)
    this.max = ENERGY.max + locker.bonusEnergy(); this.energy = this.max * 0.6; this.regenK = 1;
    this.cd = {}; this.on = null; this.calm = 1; this.live = false; // (live: others are here too, the world is not ours to slow)
    this.window = 0; this.cutting = null; this.echo = null; this.last = null; this.events = [];
    this.doubles = new Doubles(S.ch, scene, S.cls.glow); this.sheets = papersOf(scene); this.guard = null; this.tags = []; this.sparedT = 0;
  }
  get(id) { return this.arts.find((a) => a.id === id); }
  ready(a) { return (this.cd[a.id] || 0) <= 0 && this.energy >= a.cost; }
  spend(a) { this.energy -= a.cost; this.cd[a.id] = a.cd; this.S.kit.mark(a.id); }
  gain(mv) { this.energy = Math.min(this.max, this.energy + (mv.zone || mv.art ? 0 : mv.gun ? (mv.head || mv.dmg > 40 ? ENERGY.scoped : ENERGY.gun) : ENERGY.hit)); }
  tell(kind, data = {}) { this.onArt?.(kind, data); }

  // ---------------- each frame, on your own time
  update(dt, I, P, targets, enabled) {
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.updateFace(dt);
    if (!enabled) { this.stop(P); return; }
    this.sparedT -= dt; this.hang = Math.max(0, (this.hang || 0) - dt);   // (hang: s the camera stays behind to see the paper)
    this.energy = Math.min(this.max, this.energy + dt * ENERGY.regen * this.regenK);
    if (this.window > 0 && (this.window = Math.max(0, this.window - dt)) === 0) { this.guard?.end(); this.guard = null; } // (nobody took it: the charms fall)
    const busy = ['climb', 'mantle', 'wallrun', 'swim'].includes(P.state), hurt = this.S.act?.kind === 'hit' || this.S.act?.kind === 'aim';
    this.arts.forEach((a, i) => { if (I?.arts?.[i] && !busy) { if (this.on === a.id) this.off(); else if (!hurt) this.use(a, P, I, targets); } });
    if (this.on === 'slowaim') { const a = this.get('slowaim'); this.energy -= dt * (a.drain + ENERGY.regen); if (this.energy <= 0) { this.energy = 0; this.off(); } else if (this.S.kit.gun) this.S.kit.aimT = Math.max(this.S.kit.aimT, 0.4); } // (the rifle stays up for as long as it lasts)
    const want = this.on === 'slowaim' && !this.live ? this.get('slowaim').slow : 1;
    this.calm += (want - this.calm) * Math.min(1, dt * 8); if (Math.abs(this.calm - want) < 0.01) this.calm = want;
    if (this.cutting) this.cuts(dt, P);
    if (this.echo) this.echoing(dt, P);
    if (this.lure || this.seals.length) this.mediumStep(dt, P, targets);
  }
  deny(a) { this.S.flashCb?.('#7fd4ff', 0.03); this.denied = { id: a.id, t: performance.now() }; audio.play('reload', { vol: 0.35, rate: 1.5, gap: 0.2 }); }
  use(a, P, I, targets) {
    if (!this.ready(a) || this.cutting) return this.deny(a);
    const S = this.S;
    if (S.act?.kind === 'guard') S.end(P);
    this[BEGIN[a.id]](a, P, I, targets);
  }

  // ---------------- the Duelist's
  dash(a, P, I, targets) {
    const S = this.S, d = S.dirFrom(P, I).clone(), from = P.pos.clone();
    this.spend(a);
    // as far as nothing stands in the way (the body is moved in steps, by the same controller that keeps it out of walls)
    this.hang = 0.34; this.doubles.leave({ hold: 0.42, tear: 0.65, dir: d }); // (before the body moves: the pose you were in)
    this.sheets.burst(_a.copy(from).setY(from.y + 1), 10, { r: 0.35, speed: 3.4, dir: d, floor: from.y });
    S.act = { kind: 'dash', dir: d, dist: a.dist, dur: 0.2, from, gun: false, ult: false, air: !P.grounded, up: false, zone: null, art: true, flow: S.stick > 0.5, shed: 0 };
    S.t = 0; S.hits.clear(); P.action = S; P.yaw = Math.atan2(d.x, d.z); S.drawnT = 3;
    S.ch.play('k_rush', { fade: 0.02, time: 2.45, restart: true }); S.ch.scrub(2.45);

    const met = targets.filter((t) => t.alive && Math.abs(t.pos.y - from.y) < 3 && this.beside(t.pos, from, d, a.dist) < 1.9 + t.radius);
    for (const t of met) { this.slowFoe(t, a); S.hits.add(t); } // (cut here, not once more by the dash's own sweep)
    this.tell('tdash', { fs: met });
    for (const t of met) S.hit(t, { dmg: a.dmg, light: true, hitstop: 0.02, art: true }, P, d);
    S.fx.ring(_a.copy(from).setY(from.y + 0.06), 2.6, { life: 0.4, color: this.color });
    S.fx.sparksAt(_a.copy(from).setY(from.y + 1), 22, { dir: d, spread: 0.4, speed: 16, life: 0.3, width: 0.03, grav: 0, color: this.color });
    audio.play('dash', { rate: 1.35, gap: 0 }); S.punchCb?.(0.5); S.flashCb?.('#6fe8ff', 0.05);
  }
  beside(p, from, d, len) { const x = p.x - from.x, z = p.z - from.z, k = Math.max(0, Math.min(len, x * d.x + z * d.z)); return Math.hypot(x - d.x * k, z - d.z * k); }

  // a dash of any kind leaves its outline along the way (HumanSword.step, k: how far through it)
  shed(P, A, k) {
    const n = A.art ? 4 : A.ult ? 5 : 3;
    if (A.shed < n && k >= (A.shed + 0.35) / n) { A.shed++; this.image(P, 0.26 + A.shed * 0.05); if (!A.art && A.shed === 1) this.sheets.burst(_a.copy(P.pos).setY(P.pos.y + 0.9), 3, { r: 0.3, speed: 1.6, floor: P.pos.y }); }
  }
  image(P, life = 0.32) { return this.doubles.image(life); }
  // a blow went through where you were, in the middle of a dash: it hit paper
  spared(P) {
    if (this.sparedT > 0) return; this.sparedT = 0.5;
    this.doubles.leave({ hold: 0.12, tear: 0.5 }); this.sheets.burst(_a.copy(P.pos).setY(P.pos.y + 1.1), 14, { r: 0.4, speed: 3, floor: P.pos.y });
  }

  // the stance: blade up, charms going round you. The first blow to land lands on one of them
  raise(a, P) {
    const S = this.S;
    if (S.kit.gun) S.swap(P, 'sword');
    this.spend(a); this.window = a.window; S.drawnT = 3;
    this.dial(P, 1.5, a.window); this.guard?.end();
    this.guard = this.sheets.ring(P.pos, 8, { r: 0.85, h: S.ch.height * 0.62, life: a.window, spin: 7, tilt: 0.3 });
    S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.06), 1.8, { life: a.window, color: CYAN });
    audio.play('parry', { rate: 0.7, vol: 0.6 }); this.tell('counter', { raise: true });
  }
  // a blow is about to land (StreetFight.strike, SparBots, the Ryfts' hazards): does the counter catch it?
  catch(from, P) {
    if (this.window <= 0) return false;
    const a = this.get('counter'), S = this.S; this.window = 0; this.guard?.end(); this.guard = null;
    this.energy = Math.min(this.max, this.energy + 12);
    // SUBSTITUTION: what it struck is paper. You are behind it
    const dbl = this.doubles.leave({ hold: 0.3, tear: 0.45 }); this.sheets.burst(_a.copy(P.pos).setY(P.pos.y + 1.1), 22, { r: 0.4, speed: 3.6, floor: P.pos.y });
    if (S.act) S.end(P);
    if (from && this.behind(from, P)) { this.image(P, 0.4); P.vel.set(0, 0, 0); this.events.push('swapped'); } else this.doubles.tear(dbl, 0.4);
    if (from) {
      const d = _d.set(from.pos.x - P.pos.x, 0, from.pos.z - P.pos.z).normalize().clone();
      P.yaw = Math.atan2(d.x, d.z);
      this.freeze(from, a.freeze); this.tell('counter', { f: from });
      if (Math.hypot(from.pos.x - P.pos.x, from.pos.z - P.pos.z) < 7) { this.riposte(P, d); S.hit(from, { dmg: a.back, heavy: true, hitstop: 0.09, art: true }, P, d); }
    }
    S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.1), 5, { life: 0.5, color: CYAN });
    S.fx.sparksAt(_a.copy(P.pos).setY(P.pos.y + 1.2), 34, { speed: 11, life: 0.5, width: 0.03, color: CYAN, grav: 0 });
    audio.play('perfect', { gap: 0 }); S.flashCb?.('#6fe8ff', 0.12); this.events.push('counter');
    return true;
  }

  // the cut out of it: the last of the chain, from its swing on
  riposte(P, d) {
    const S = this.S, mv = S.moves.ground[S.moves.ground.length - 1]; if (S.kit.gun) S.swap(P, 'sword');
    S.ch.play(mv.clip, { fade: 0.03, time: mv.seg[1], restart: true }); S.act = { kind: 'art', mv, from: mv.seg[1], to: mv.seg[3], t: 0, dur: 0.42 }; S.t = 0; P.action = S; S.drawnT = 3;
    S.fx.crescent(_a.copy(P.pos).setY(P.pos.y + 1.15), _b.set(d.z, 0.15, -d.x).normalize(), _d.copy(d), -1.4, 1.5, 0.07, { radius: 2.4, innerFrac: 0.62, life: 0.3, color: 0xffffff });
  }
  // to the far side of a foe, if there is room to stand there; else to one side of it. Is there none you stay where you are
  behind(t, P) {
    const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, l = Math.hypot(dx, dz); if (l > 9 || !P.roomAt || Math.abs(t.pos.y - P.pos.y) > 1.6) return false;
    const a = Math.atan2(dx, dz), r = (t.radius || 0.5) + 1.25;
    for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const x = t.pos.x + Math.sin(a + o) * r, z = t.pos.z + Math.cos(a + o) * r; if (P.roomAt(x, z)) { P.pos.x = x; P.pos.z = z; return true; } }
    return false;
  }

  cuts(dt, P) {
    const C = this.cutting, S = this.S, a = this.get('slice');
    C.t += dt; P.vel.set(0, 0, 0);
    const t = C.f, r = (t.radius || 0.5) + 1.25;
    // the body is where the cut is: through the swing of each in turn, then the last, held (P.drawOff: drawn there; you stand where you stood)
    if (C.mv) { const k = Math.min(1, (C.t - C.at0) / C.span); S.ch.scrub(C.mv.seg[1] - 0.06 + (C.mv.seg[2] + 0.05 - C.mv.seg[1]) * k); }
    if (C.n < a.hits) {
      if (C.t < C.next) return;
      C.next = C.t + 0.075; C.n++;
      // round it, a cut from each side
      const an = C.a0 + C.n * 2.4; C.at.set(t.pos.x + Math.sin(an) * r, P.pos.y, t.pos.z + Math.cos(an) * r);
      if (C.n > 1) this.image(P, 0.42);
      (P.drawOff ||= new THREE.Vector3()).copy(C.at).sub(P.pos); P.yaw = Math.atan2(t.pos.x - C.at.x, t.pos.z - C.at.z);
      C.mv = S.moves.ground[C.n % S.moves.ground.length]; C.at0 = C.t; C.span = 0.075; S.ch.play(C.mv.clip, { fade: 0, time: C.mv.seg[1] - 0.06, restart: true });
      this.sheets.burst(_a.copy(C.at).setY(C.at.y + 1.1), 2, { r: 0.4, speed: 2.4, floor: P.pos.y });
      const c = _a.set(t.pos.x, t.pos.y + (t.height || 1.7) * (0.35 + 0.4 * Math.random()), t.pos.z), tilt = (Math.random() - 0.5) * 2.2;
      _b.set(Math.sin(an + 1.57), Math.sin(tilt), Math.cos(an + 1.57)).normalize(); _d.set(-Math.sin(an) * 0.4, Math.cos(tilt), -Math.cos(an) * 0.4).normalize();
      S.fx.crescent(c, _b, _d, -1.3, 2.6, 0.06, { radius: (t.radius || 0.5) + 1.5, innerFrac: 0.8, life: 0.28, color: C.n % 2 ? 0xffffff : CYAN });
      if (t.alive) S.hit(t, { dmg: a.dmg, light: true, hitstop: 0.012, art: true }, P, _b.set(-Math.sin(an), 0, -Math.cos(an)));
      audio.play('slash', { rate: 1.2 + C.n * 0.05, vol: 0.7, gap: 0 });
    } else if (C.t > C.next + 0.2) {
      this.image(P, 0.5); this.cutting = null; S.end(P); P.drawOff?.set(0, 0, 0);
      P.pos.copy(C.home); P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
      const d = _b.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).clone();
      if (t.alive) S.hit(t, { dmg: a.end, heavy: true, finisher: true, hitstop: 0.13, art: true, dazeAdd: 0.3 }, P, d);
      S.fx.ring(_a.copy(t.pos).setY(t.pos.y + 0.1), 5, { life: 0.5, color: CYAN });
      audio.play('slashBig', { gap: 0 }); this.riposte(P, d); this.sheets.burst(_a.copy(t.pos).setY(t.pos.y + 1.2), 24, { r: 0.8, speed: 4, floor: P.pos.y });
    }
  }
  cut(a, P, I, targets) {
    const S = this.S, t = (S.locked?.alive && S.locked) || S.nearestTarget(P, targets, a.range, S.camForward()) || S.nearestTarget(P, targets, a.range);
    if (!t) return this.deny(a);
    if (S.kit.gun) S.swap(P, 'sword');
    this.spend(a); this.freeze(t, 1.7); this.tell('slice', { f: t });
    // beside it at once, blade out
    const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, k = Math.max(0, l - (t.radius || 0.5) - 1.3);
    this.doubles.leave({ hold: 0.7, tear: 0.6 });
    P.pos.x += (dx / l) * k; P.pos.z += (dz / l) * k; P.yaw = Math.atan2(dx, dz); P.vel.set(0, 0, 0);
    S.act = { kind: 'art' }; S.t = 0; P.action = S; S.drawnT = 3;
    S.ch.play('k_rush', { fade: 0.03, time: 0.7, speed: 0.25, restart: true });
    this.cutting = { f: t, t: 0, n: 0, next: 0.16, a0: Math.atan2(-dx, -dz), home: P.pos.clone(), at: new THREE.Vector3() };
    this.dial(P, 3.2, 1, t.pos); audio.play('ult', { rate: 1.3, vol: 0.8 }); S.punchCb?.(0.8); S.flashCb?.('#6fe8ff', 0.1);
  }

  // ---------------- the Sniper's
  slowDown(a, P) {
    this.energy -= a.cost; this.on = 'slowaim'; this.S.kit.mark('slowaim');
    if (!this.S.kit.gun) this.S.swap(P, 'gun');
    this.steady(P, null, 0.9); this.image(P, 0.6);
    this.sheets.ring(P.pos, 6, { r: 1.15, h: this.S.ch.height * 0.6, life: 1.6, spin: 0.7, tilt: 0.4 }); // (charms that all but hang in the air: time, slowed)
    this.dial(P, 4, 0.9); audio.play('awaken', { rate: 0.75, vol: 0.7 }); this.S.flashCb?.('#ff8ad0', 0.08); this.tell('slowaim', { on: true });
  }
  off() { if (this.on !== 'slowaim') return; const a = this.get('slowaim'); this.on = null; this.cd.slowaim = a.cd; this.tell('slowaim', { on: false }); audio.play('reload', { rate: 0.8, vol: 0.5 }); }
  pin(a, P, I, targets) {
    const t = this.under(P, targets, a.range);
    if (!t) return this.deny(a);
    this.spend(a);
    if (t.temporal) t.temporal('mark', a); else { t.markUntil = this.S.now + a.dur; t.markMul = a.mul; }
    this.tell('mark', { f: t }); this.dial(P, (t.radius || 0.5) + 0.9, 0.8, t.pos);
    // the rifle comes up, a thin line of light, and three charms fly down it and stay on the foe as long as the mark does
    const S = this.S, h = (t.height || 1.7) * 0.6, to = _b.copy(t.pos).setY(t.pos.y + h).clone(), from = _a.copy(P.pos).setY(P.pos.y + S.ch.height * 0.78).clone(), d = to.clone().sub(from).normalize();
    this.steady(P, d, 0.7); from.addScaledVector(d, 0.7);
    S.beam.set(from, to, 0.035, 0.9, 1); S.beamT = 0.35; S.recoil = Math.max(S.recoil, 0.35);
    const until = S.now + a.dur; this.tags.push(this.sheets.ring(t.pos, 3, { r: (t.radius || 0.5) + 0.4, h, life: a.dur, spin: 1.6, size: 1.5 + (t.height || 1.7) * 0.25, from, tilt: 0.18, ok: () => t.alive !== false && S.now < until }));
    if (this.tags.length > 4) this.tags.shift().end();
    S.fx.sparksAt(to, 18, { color: ROSE, speed: 5, life: 0.5, width: 0.03, grav: 0 });
    audio.play('marked', { gap: 0 });
  }
  // the rifle up to the shoulder, on d (or the way you look), for s
  steady(P, d, s) {
    const S = this.S, K = S.kit; if (!K.gun) S.swap(P, 'gun');
    if (d) S.aimDir.copy(d); else if (!S.aim) { const y = S.camForward(); S.aimDir.set(Math.sin(y), 0, Math.cos(y)); }
    K.aimT = Math.max(K.aimT, s);
  }
  // what the crosshair is on, or nearly
  under(P, targets, range) {
    const S = this.S, A = S.aim;
    if (S.locked?.alive) return S.locked;
    const o = A ? A.o : _a.copy(P.pos).setY(P.pos.y + 1.4).clone(), y = S.camForward(), d = A ? A.d : _b.set(Math.sin(y), 0, Math.cos(y)).clone();
    let best = null, bs = 0.13;
    for (const t of targets) {
      if (!t.alive) continue;
      _d.copy(t.pos).setY(t.pos.y + (t.height || 1.7) * 0.55).sub(o); const l = _d.length(); if (l > range) continue;
      const off = Math.acos(Math.min(1, _d.dot(d) / (l || 1))) - (t.radius || 0.5) / Math.max(2, l) + l * 0.0004;
      if (off < bs) { bs = off; best = t; }
    }
    return best;
  }
  leaveOne(a, P, I, targets) {
    if (!this.last) { const t = this.under(P, targets, 110); if (!t) return this.deny(a); }
    this.spend(a);
    const g = this.doubles.leave({ hold: a.dur, tear: 0.7 }); // (of paper, in the pose you had, rifle and all)
    this.sheets.burst(_a.copy(P.pos).setY(P.pos.y + 1.1), 8, { r: 0.4, speed: 2, floor: P.pos.y });
    this.echo = { n: a.shots, t: a.dur, at: P.pos.clone(), queue: [], g };
    if (this.last && this.S.now - this.last.at < 6 && this.last.t?.alive) this.echo.queue.push({ ...this.last, wait: 0.35 });
    this.S.fx.ring(_a.copy(P.pos).setY(P.pos.y + 0.06), 2.4, { life: 0.5, color: ROSE }); audio.play('call', { rate: 1.2, vol: 0.7 }); this.tell('echo', {});
  }
  echoing(dt, P) {
    const E = this.echo, S = this.S;
    E.t -= dt;
    for (const q of E.queue) {
      if (q.done || (q.wait -= dt) > 0) continue;
      q.done = true; E.n--;
      const t = q.t, from = _a.copy(E.at).setY(E.at.y + 1.4).clone();
      if (t?.alive) {
        const to = _b.copy(t.pos).setY(t.pos.y + (t.height || 1.7) * 0.62).clone(), d = to.clone().sub(from).normalize();
        S.bullets.fire(from, to, { kind: 'target', color: ROSE, speed: 420 });
        this.sheets.burst(from, 7, { r: 0.35, speed: 2.6, dir: d.clone().negate(), floor: E.at.y }); // (each shot costs it some of itself)
        S.fx.sparksAt(from.clone().addScaledVector(d, 0.8), 8, { dir: d, spread: 0.5, speed: 8, life: 0.15, width: 0.03, grav: 0, color: ROSE });
        S.hit(t, { dmg: q.dmg * this.get('echo').share, gun: true, echo: true, art: true, hitstop: 0.03 }, P, d);
        audio.play('rifle', { vol: 0.5, rate: 1.35, gap: 0 });
      }
    }
    E.queue = E.queue.filter((q) => !q.done);
    if (E.n <= 0 || E.t <= 0) { this.doubles.tear(E.g, 0.7); this.echo = null; }
  }

  // ---------------- told of each hit (HumanSword.hit)
  onHit(t, mv, dmg) {
    this.gain({ ...mv, dmg });
    if (mv.gun && !mv.echo) {
      this.last = { t, dmg, at: this.S.now };
      if (this.echo && this.echo.queue.length < this.echo.n) this.echo.queue.push({ ...this.last, wait: this.get('echo').wait });
    }
  }
  // how much harder it hits a marked one (a Ryft's mark is counted by the mission)
  mul(t) { return t.markUntil > this.S.now ? t.markMul || 1.4 : 1; }
  slowFoe(t, a) { if (!t.temporal) { t.slowUntil = this.S.now + a.slowT; t.slowT = a.slowT; } }
  freeze(t, s) { if (!t.temporal) t.freezeUntil = this.S.now + s; }

  // the cut out of a counter or a slice plays itself out (HumanSword.step)
  playOut(dt, P, A) {
    A.t += dt; const k = Math.min(1, A.t / A.dur); this.S.ch.scrub(A.from + (A.to - A.from) * (1 - (1 - k) ** 1.6));
    P.vel.x *= Math.exp(-dt * 12); P.vel.z *= Math.exp(-dt * 12); if (k >= 1 || (k > 0.55 && (this.S.stick > 0.5 || this.S.buf))) this.S.end(P);
  }
  // what a friend's arts leave behind, seen from here (render/mission/missionRun.js)
  // (at: where, if it is not where they stand)
  seen(k, P, at = null) {
    if (k === 'mend') this.mended(P, 9); else if (k === 'seal') { if (at) this.laid(at, this.get('seal') || { r: 5.5, dur: 6 }); } else if (k === 'shrine') this.S.arts?.raise?.(at || P.pos); else if (k === 'decoy') this.doubles.leave({ hold: 5, tear: 0.35 });
    else if (k === 'tdash') this.doubles.leave({ hold: 0.38, tear: 0.6 }); else if (k === 'slice' || k === 'counter') { this.doubles.leave({ hold: 0.5, tear: 0.5 }); this.sheets.burst(_a.copy(P.pos).setY(P.pos.y + 1.1), 14, { r: 0.4, speed: 3, floor: P.pos.y }); }
    else if (k === 'echo') this.doubles.leave({ hold: 6, tear: 0.7 }); else this.doubles.image(0.5);
  }

  // ---------------- a clock face on the ground
  dial(P, r, life, at = P.pos) {
    this.face ||= (() => { const m = this.S.cls.fan ? sealFace(this.color) : clockFace(this.color); this.scene.add(m); return m; })();
    this.face.position.copy(at); this.face.position.y += 0.08; this.face.scale.setScalar(r); this.face.visible = true; this.faceT = 0; this.faceL = life;
  }
  updateFace(dt) {
    this.doubles.update(dt); if (this.faces.length || this.seals.length) this.faceStep(dt);
    if (this.face?.visible) { this.faceT += dt; const k = this.faceT / this.faceL; if (k >= 1) this.face.visible = false; else { this.face.material.opacity = 0.75 * (1 - k * k); this.face.rotation.y -= dt * 2.5; } }
  }
  stop(P = null) {
    if (this.on) this.off(); this.window = 0; this.calm = 1; this.guard?.end(); this.guard = null;
    if (this.echo) { this.doubles.tear(this.echo.g, 0.4); this.echo = null; }
    if (this.lure) { this.doubles.tear(this.lure.g, 0.3); this.lure = null; } for (const q of this.seals) q.m.visible = false; this.seals = [];
    if (this.cutting) this.cutting = null; if (P) P.drawOff?.set(0, 0, 0);
  }
  dispose() {
    this.stop();
    for (const t of this.tags) t.end();
    this.doubles.dispose(); for (const m of this.faces) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
    if (this.face) { this.face.removeFromParent(); this.face.material.dispose(); }
  }
}
Object.assign(TemporalKit.prototype, mediumTurns);

// a clock's face, flat on the ground, one metre in radius
let faceTex = null;
export function clockTexture() {
  return (faceTex ||= (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke();
    for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 60) * Math.PI * 2); g.fillRect(-(i % 5 ? 1 : 3), -116, i % 5 ? 2 : 6, i % 5 ? 9 : 24); g.restore(); }
    g.fillRect(-3, -78, 6, 78); g.save(); g.rotate(2.1); g.fillRect(-4, -54, 8, 54); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })());
}
export function clockFace(color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: clockTexture(), color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 4; m.visible = false; m.name = 'clock-face';
  return m;
}
