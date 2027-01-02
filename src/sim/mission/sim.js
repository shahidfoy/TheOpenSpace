import { DIFF } from '../../data/missions.js';
import { CACHES, MATERIALS } from '../../data/loot.js';
import { artsOf } from '../../data/temporalArts.js';
import { ALPHA } from '../../data/ryfts.js';
import { cleanBody } from '../together.js';
import { Grid } from './grid.js';
import { rng } from './rng.js';
import { rollMaterials, rollRelic, rollUnlocks } from './rolls.js';
import { makeFoe, stepFoe, interrupt, wake, sidestep, STATES, TYPES } from './foes.js';
import { enter, stepGates, stepSiege, raiseWards, wardDown, stagesOf } from './stages.js';
import { cleanRide } from '../together.js';

// THE MISSION ITSELF, without a picture: who is in it, what the Ryfts do, what has been done and what it was worth. Alone
// you run it on your own machine; together the host's runs it for everybody, and what the others send are requests: "I hit
// this", "I am holding that". Here it is decided whether they count (claim). It knows nothing of the page or of three.js,
// so the tests play it through (test/mission.test.js).
//
// AI TEAMMATES are players like any other here, marked `bot`: what they do comes in through claim() too, from the mind and the
// body they have on this machine (botMind.js, render/mission/squad.js). They find nothing, hold nothing up and never use a lift.
//
//   phases: the mission's own stages in its own order (map.stages), then choice ⇄ boss → extract → land → won | lost
//     keys: take the echoes · hunt: bring down what is named · anchors: hold three rings · siege: wave after wave ·
//     gates: through the rifts one after another, by car if you can · god: the one all of it was for (stages.js)
//   out:    emit(kind, data): what everybody has to hear once. `to`: for one player only
//   state:  the live fields themselves (this.foes, this.players …) for the picture on this machine, pack() for the others
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const RULES = {
  anchorT: 36, anchorR: 9, anchorBlock: 4.5,     // s to charge one, how near you have to be, how near a Ryft has to be to disturb it
  callT: 50, landT: 45, leaveT: 3.5,             // s until the skiff is there, how long it waits, how long everybody has to be aboard
  wipeT: 2.5,                                    // s a crew lies there with nobody left standing, until it is over
  bleedT: 32, recalls: 2,                        // s a fallen one lasts; how often the skiff can pull somebody back up
  botUpT: 40,                                    // s an AI teammate lies there before it gets up by itself, hurt
  reach: 3.4, pick: 2.4, wakePack: 46,
  bot: 0.7, botGreat: 0.85,                      // an AI teammate: how much of a player it is for how many come at you, and for how much the great ones have in them
  botRing: 0.5, botLure: 6,                      // how much of one for charging an anchor beside you; and how many m further off than you it looks to a Ryft
  // for each one of you beyond the first: what a Ryft has more in it, by its rank; how much oftener the great ones strike; how much faster an anchor charges
  crew: { common: 0.15, elite: 0.25, great: 0.7, haste: 0.15, ring: 0.2 },
  hold: { key: 1.5, anchor: 1, core: 2.4, beacon: 1.6, revive: 2.6 },
};

export class MissionSim {
  constructor({ map, mission, difficulty = 'standard', seed = (Math.random() * 1e9) | 0 }) {
    this.map = map; this.mission = mission; this.diff = DIFF[difficulty] || DIFF.standard; this.R = rng(seed);
    this.grid = new Grid(map.grid);
    this.players = new Map(); this.foes = new Map(); this.drops = new Map(); this.decoys = new Map(); this.seals = []; // (a medium's: render/chars/mediumArts.js)
    this.stages = stagesOf(map); this.stage = 0;
    this.nextId = 1; this.t = 0; this.phase = this.stages[0]; this.phaseT = 0; this.events = [];
    this.gate = { n: 0, late: 0, t: 0, T: 0 }; this.siege = { n: 0, of: map.siege?.waves.length || 0, left: 0, ids: [] }; this.hunted = null; this.bossId = null;
    this.keys = map.keys.map((k) => ({ ...k, got: false, up: false }));
    this.anchors = map.anchors.map((a) => ({ ...a, on: false, k: 0, blocked: false }));
    this.caches = map.caches.map((c) => ({ ...c, open: false, up: !c.guard && !c.after, hid: !!c.after })); // (after: 'boss': it is what the boss was sitting on)
    this.packs = map.packs.map((p) => ({ ...p, up: false }));
    this.recalls = RULES.recalls; this.bossDone = false; this.extractT = 0; this.leave = 0; this.spawnT = 14; this.beaconCd = 0;
    this.stats = { kills: 0, elites: 0, bosses: [], caches: 0 };
    this.fields = new Map();
  }
  emit(e, d = {}) { this.events.push({ e, ...d }); }
  drain() { const E = this.events; this.events = []; return E; }
  setPhase(p) { this.phase = p; this.phaseT = 0; this.emit('phase', { p }); }
  get over() { return this.phase === 'won' || this.phase === 'lost'; }
  // the stage is done: on to the next one of this mission, or the place is yours
  nextStage() {
    const p = this.stages[++this.stage];
    if (p) { this.setPhase(p); enter(this, p); } else this.seal();
  }
  seal() {
    this.setPhase('choice'); this.spawnT = 25; this.emit('sealed');
    for (const f of this.foes.values()) if ((f.T.rank === 'common' || f.T.rank === 'ward') && f.st !== 'dead') { interrupt(this, f); f.hp = 0; f.st = 'dead'; f.t = 0; this.emit('kill', { f: f.id, p: null }); }
  }
  // who comes here: this mission's own mix
  common() { return this.R.pick(this.map.foes?.common || ['shadling']); }
  elite() { return this.R.pick(this.map.foes?.elite || ['stalker']); }

  // ---------------- who is in it
  addPlayer(id, { name = 'Pilot', cls = 'duelist', char = 'emo', bot = false } = {}) {
    const was = this.players.get(id);
    if (was) { was.gone = false; was.name = name; was.cls = cls; was.char = char; this.emit('join', { p: id, name, back: true }); return was; }
    const s = this.map.start, n = this.players.size, q = this.grid.snap(s.x - n * 1.6, s.z + (n % 2 ? 1.6 : -1.6) * (n > 0 ? 1 : 0)) || s;
    const p = {
      id, name: String(name).slice(0, 18), cls, char, bot: !!bot, inside: !!bot, x: q.x, z: q.z, h: 0, yaw: s.yaw, hp: 100, down: false, lost: false, gone: false, bleed: 0, anim: null, seen: this.t,
      haul: {}, relics: [], unlocks: [], stats: { kills: 0, dmg: 0, revives: 0, falls: 0 }, budget: 2400, gift: 30, shrine: null, using: null, useT: 0, artT: {}, slowAim: 0, moved: 1,
    };
    this.players.set(id, p);
    this.emit('join', { p: id, name: p.name, bot: p.bot });
    return p;
  }
  // you and an AI teammate change places: each body stays where it is, with what it is and how it does; what was found and done
  // stays with who found and did it
  swap(a, b) {
    const p = this.players.get(a), q = this.players.get(b); if (!p || !q || p === q || p.gone || q.gone || p.lost || q.lost) return false;
    for (const k of ['name', 'cls', 'char', 'x', 'z', 'h', 'yaw', 'hp', 'down', 'bleed', 'anim', 'en', 'artT', 'gift', 'shrine', 'slowAim', 'budget', 'held', 'ride', 'inside', 'seen']) [p[k], q[k]] = [q[k], p[k]];
    for (const o of [p, q]) { o.moved = 3; o.using = null; o.useT = 0; o.useK = 0; }
    for (const f of this.foes.values()) { if (f.target === a) f.target = b; else if (f.target === b) f.target = a; [f.threat[a], f.threat[b]] = [f.threat[b] || 0, f.threat[a] || 0]; }
    const A = this.decoys.get(`d:${a}`), B = this.decoys.get(`d:${b}`); for (const [id, d] of [[a, B], [b, A]]) if (d) { d.id = `d:${id}`; this.decoys.set(d.id, d); } else this.decoys.delete(`d:${id}`);
    this.fields.delete(a); this.fields.delete(b); return true;
  }
  removePlayer(id) { const p = this.players.get(id); if (!p || p.gone) return; p.gone = true; p.using = null; this.emit('left', { p: id, name: p.name }); }
  // (how many of you there are, for how much comes at you. force: to the fraction; count: in whole Ryfts)
  force(bot = RULES.bot) { let n = 0; for (const p of this.players.values()) if (!p.gone && !p.lost) n += p.bot ? bot : 1; return Math.max(1, n); }
  count() { return Math.round(this.force()); }
  // a crew with nobody left standing: no lift comes for it any more (the only player there is still has them)
  get wiped() { const L = [...this.players.values()].filter((p) => !p.gone); return L.filter((p) => !p.bot).length > 1 && !L.some((p) => this.up(p)); }
  // who a Ryft is after: one of you, or a medium's paper double
  prey(id) { return this.players.get(id) || this.decoys.get(id); }
  up(p) { return !!p && !p.gone && !p.down && !p.lost; }
  near(x, z, r) { for (const p of this.players.values()) if (this.up(p) && Math.hypot(p.x - x, p.z - z) < r) return p; return null; }

  // who a drop goes to. (What heals is not for a teammate of yours who hardly needs it)
  taker(d) { for (const p of this.players.values()) if (this.up(p) && !p.inside && Math.hypot(p.x - d.x, p.z - d.z) < RULES.pick && !(p.bot && d.item === 'heal' && p.hp > 70)) return p; return null; }

  // ---------------- what the players send
  claim(id, m) {
    const p = this.players.get(id);
    if (!p || p.gone || this.over || !m) return;
    switch (m.t) {
      case 'me': {
        const x = num(m.x, p.x), z = num(m.z, p.z), far = Math.hypot(x - p.x, z - p.z), dt = Math.max(0.05, this.t - p.seen);
        p.seen = this.t;
        // (nobody crosses the map between two messages: such a step is taken only as far as anyone could run and dash)
        const max = 14 + dt * (m.v ? 78 : 32), k = p.moved > 0 || far <= max ? 1 : max / far;
        p.moved = Math.max(0, p.moved - 1);
        const lim = (this.grid.n * this.grid.cell) / 2 + 40;
        p.x = clamp(p.x + (x - p.x) * k, -lim, lim); p.z = clamp(p.z + (z - p.z) * k, -lim, lim);
        p.h = clamp(num(m.h), -20, 200); p.yaw = num(m.yaw); p.hp = clamp(num(m.hp, 100), 0, 100); p.anim = m.a ? cleanBody(m.a) : null; p.ride = m.v ? cleanRide(m.v) : null; p.held = m.w || ''; p.en = clamp(num(m.en), 0, 200); if (p.bot) p.inside = !!m.in;
        break;
      }
      case 'hit': return this.hitFrom(p, m);
      case 'art': return this.artFrom(p, m);
      // a medium's fan and shrine give life to the others: a little at a time, and only so much of it
      case 'give': {
        if (p.cls !== 'medium' || !this.up(p)) return;
        const o = m.s ? (p.shrine && this.t - p.shrine.at < 10 ? { ...p.shrine, r: 8 } : null) : { x: p.x, z: p.z, r: 9 }, n = Math.min(clamp(num(m.n), 0, 6), p.gift); if (!o || n <= 0) return;
        let any = false; for (const q of this.players.values()) if (q !== p && this.up(q) && q.hp < 100 && Math.hypot(q.x - o.x, q.z - o.z) < o.r) { any = true; this.emit('heal', { p: q.id, n, soft: 1 }); }
        if (any) p.gift -= n; return;
      }
      case 'parry': { const f = this.foes.get(m.f); if (f && this.up(p) && this.reach(p, f, 9)) { f.daze += f.T.rank === 'common' ? 0.5 : f.T.rank === 'elite' ? 0.35 : f.T.rank === 'miniboss' ? 0.09 : 0.05; this.stagger(f, p, 5, true); this.openCore(f); } return; }
      case 'use': { const u = m.on ? this.usable(p, m.id) : null; if (u?.id !== p.using) { p.using = u?.id ?? null; p.useT = 0; } return; }
      case 'down': if (this.up(p)) this.fall(p); return;
      case 'recall': if (p.down && !p.lost) this.recall(p); return;
      case 'shot': this.emit('shot', { p: id, a: (m.a || []).slice(0, 3).map((v) => num(v)), b: (m.b || []).slice(0, 3).map((v) => num(v)), k: ['rifle', 'mount', 'charm', 'star', 'fan', 'fanup', 'gust'].includes(m.k) ? m.k : 'pistol' }); return;
      case 'fx': if (['tdash', 'counter', 'slice', 'mark', 'echo', 'slowaim', 'mend', 'seal', 'decoy', 'shrine', 'ping'].includes(m.k)) this.emit('art', { p: id, k: m.k, x: num(m.x), z: num(m.z), h: num(m.h), f: m.f ?? null }); return;
      default:
    }
  }
  reach(p, f, r) { return Math.hypot(p.x - f.x, p.z - f.z) < r + f.T.radius; }

  // a blow somebody says they landed: near enough, not more than a class can do, and to a Ryft that is really there
  hitFrom(p, m) {
    const f = this.foes.get(m.f), fl = String(m.m || '');
    if (!f || f.st === 'dead' || !this.up(p)) return;
    if (!this.reach(p, f, fl.includes('g') || fl.includes('e') ? 150 : fl.includes('z') ? 30 : 15)) return;
    let d = clamp(num(m.d), 0, 420);
    d = Math.min(d, p.budget); if (d <= 0) return;
    p.budget -= d;
    wake(this, f);
    // a Stalker sees a shot coming, unless time has been taken from it
    if (fl.includes('g') && f.T.blink && f.blinkCd <= 0 && f.st !== 'dazed' && f.frozen <= 0 && f.mark <= 0 && f.slowT <= 0 && this.timeAt(f.x, f.z) >= 1 && this.R() < f.T.blink.dodge && sidestep(this, f, p)) { this.emit('miss', { f: f.id, to: p.id }); return; }
    const heavy = fl.includes('h') || fl.includes('x');
    // (a god behind its wards: as good as nothing gets through. A Bastion from the front: little, and only what is heavy)
    if (f.shield) { d *= 0.03; this.emit('warded', { f: f.id, to: p.id }); }
    const face = f.T.front && !['dazed', 'act', 'rest'].includes(f.st) && f.frozen <= 0 && Math.abs(Math.atan2(Math.sin(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw), Math.cos(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw))) < f.T.front;
    if (face) { d *= heavy ? 0.4 : 0.12; this.emit('block', { f: f.id, to: p.id }); }
    if (f.mark > 0) d *= f.markK || 1.4;
    if (f.st === 'dazed') d *= 1.5; else if (f.T.armour) d *= f.T.armour;
    f.hp -= d; p.stats.dmg += d;
    f.threat[p.id] = (f.threat[p.id] || 0) + d;
    if (f.hp <= 0) return this.kill(f, p);
    if (f.st !== 'dazed' && !f.shield) f.daze += d * f.T.daze * (fl.includes('x') ? 1.6 : 1) + clamp(num(m.z), 0, 0.4) * (f.T.rank === 'common' ? 1 : f.T.rank === 'elite' ? 0.5 : 0.1);
    if (fl.includes('s') && p.cls === 'medium') { f.slowK = f.slowT > 0 ? Math.min(f.slowK, 0.55) : 0.55; f.slowT = Math.max(f.slowT, 2.2); } // (a charm stuck to it)
    this.openCore(f);
    if (f.st !== 'dazed') this.stagger(f, p, heavy ? 6 : 2.4, heavy);
    if (f.T.phases) { const at = f.T.phases.filter((q) => f.hp <= f.max * q).length - 1; if (at > f.phase) this.nextPhase(f, at); }
  }
  openCore(f) {
    if (f.daze < 1 || f.st === 'dazed' || f.st === 'dead' || f.st === 'rise') return;
    interrupt(this, f); f.st = 'dazed'; f.t = 0; f.daze = 1; f.y = 0;
    this.emit('dazed', { f: f.id });
  }
  stagger(f, p, v, heavy) {
    if (f.st === 'dead' || f.st === 'dazed' || f.st === 'rise' || f.T.poise || f.frozen > 0) return;
    if (f.T.rank === 'elite' && (!heavy || f.reelCd > 0)) return;
    if (!heavy && (f.st === 'wind' || f.reelCd > 0)) return;
    interrupt(this, f);
    const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz) || 1;
    f.vx = (dx / l) * v; f.vz = (dz / l) * v; f.st = 'reel'; f.t = heavy ? 0 : 0.22; f.reelCd = f.T.rank === 'elite' ? 2.2 : 0.5;
  }
  nextPhase(f, n) {
    f.phase = n; interrupt(this, f); f.st = 'rest'; f.t = -1.1; f.cd = 0.4; f.daze = Math.min(f.daze, 0.6);
    for (const id in f.cds) f.cds[id] = Math.min(f.cds[id], 2.5);
    this.emit('bossphase', { f: f.id, n: n + 1 });
    if (f.T.god) raiseWards(this, f);
    for (let i = 0; i < (f.T.god ? 1 : 2) + this.count(); i++) this.pressure(this.common(), 14, 26);
  }
  freeze(f, s) {
    const k = f.T.rank === 'boss' ? 0.3 : f.T.rank === 'miniboss' ? 0.5 : 1;
    interrupt(this, f); if (f.st === 'wind' || f.st === 'act') { f.st = 'chase'; f.t = 0; f.cd = Math.max(f.cd, 0.5); f.y = 0; }
    f.frozen = Math.max(f.frozen, s * k);
  }
  artFrom(p, m) {
    // the medium's ultimate: whoever is down inside it gets up
    if (m.k === 'shrine') {
      if (p.cls !== 'medium' || !this.up(p) || (p.shrine && this.t - p.shrine.at < 15)) return;
      p.shrine = { x: p.x, z: p.z, at: this.t };
      for (const q of this.players.values()) if (q.down && !q.lost && !q.gone && Math.hypot(q.x - p.x, q.z - p.z) < 8) { this.raise(q, 60); p.stats.revives++; this.emit('up', { p: q.id, by: p.id, how: 'revive' }); }
      return;
    }
    const A = artsOf(p.cls).find((a) => a.id === m.k);
    if (!A || !this.up(p)) return;
    if (m.k === 'slowaim' && !m.on) { p.slowAim = 0; return; }
    if (this.t - (p.artT[A.id] ?? -99) < A.cd * 0.8) return;
    p.artT[A.id] = this.t;
    const foe = (id, r) => { const f = this.foes.get(id); return f && f.st !== 'dead' && this.reach(p, f, r) ? f : null; };
    if (A.id === 'tdash') for (const id of (m.fs || []).slice(0, 24)) { const f = foe(id, A.dist + 8); if (f) { f.slowT = A.slowT; f.slowK = A.slow; wake(this, f); } }
    if (A.id === 'counter' || A.id === 'slice') { const f = foe(m.f, 16); if (f) { this.freeze(f, A.id === 'counter' ? A.freeze : 1.7); if (A.id === 'counter') { f.daze += f.T.poise ? 0.08 : 0.25; this.openCore(f); } wake(this, f); this.emit('freeze', { f: f.id }); } }
    if (A.id === 'mend') for (const q of this.players.values()) if (q !== p && this.up(q) && Math.hypot(q.x - p.x, q.z - p.z) < A.r + 1) this.emit('heal', { p: q.id, n: A.heal });
    if (A.id === 'seal' || A.id === 'decoy') {
      // (laid where they say, as far as it can be thrown)
      const r = A.range ? A.range + 4 : 6, x = num(m.x, p.x), z = num(m.z, p.z), k = Math.min(1, r / Math.max(0.01, Math.hypot(x - p.x, z - p.z))), at = { x: p.x + (x - p.x) * k, z: p.z + (z - p.z) * k };
      if (A.id === 'seal') this.seals.push({ ...at, r: A.r, t: A.dur, k: A.slow });
      else { this.decoys.set(`d:${p.id}`, { id: `d:${p.id}`, ...at, h: 0, yaw: p.yaw, t: A.dur, pull: A.pull }); for (const f of this.foes.values()) if (f.st !== 'dead' && Math.hypot(f.x - at.x, f.z - at.z) < A.pull) { f.thinkT = 0; wake(this, f); } }
    }
    if (A.id === 'slowaim') p.slowAim = 10; // (the most a full meter pays for; the player says when it ends)
    if (A.id === 'mark') { const f = foe(m.f, A.range + 10); if (f) { f.mark = A.dur; f.markK = A.mul; wake(this, f); this.emit('mark', { f: f.id, p: p.id }); } }
  }
  // how fast time goes at a point, for the Ryfts
  timeAt(x, z) {
    let k = 1;
    for (const q of this.map.zones || []) if (!this.sealed || q.kind === 'surge') { if (Math.hypot(q.x - x, q.z - z) < q.r) k = q.kind === 'still' ? 0.5 : Math.max(k, 1.25); }
    for (const q of this.seals) if (Math.hypot(q.x - x, q.z - z) < q.r) k = Math.min(k, q.k);
    for (const p of this.players.values()) if (p.slowAim > 0 && this.up(p) && Math.hypot(p.x - x, p.z - z) < 55) k = Math.min(k, 0.35);
    return k;
  }
  get sealed() { return !this.stages.includes(this.phase); }

  // ---------------- falling and getting up
  fall(p) { p.down = true; p.hp = 0; p.bleed = p.bot ? RULES.botUpT : RULES.bleedT; p.stats.falls++; p.using = null; p.slowAim = 0; this.emit('down', { p: p.id }); }
  raise(p, hp, at = null) { p.down = false; p.hp = hp; p.bleed = 0; p.moved = 3; if (at) { p.x = at.x; p.z = at.z; p.h = 0; } }
  recall(p) {
    if (this.recalls <= 0 || this.wiped) return;
    this.recalls--;
    // somewhere near, clear of them
    const F = this.grid.field(p.x, p.z); let at = null, bs = -1e9;
    for (let i = 0; i < 60; i++) {
      const a = this.R() * 6.28, r = 12 + this.R() * 16, q = this.grid.snap(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 4);
      if (!q || F[this.grid.idx(q.x, q.z)] < 0) continue;
      let d = 40; for (const f of this.foes.values()) d = Math.min(d, Math.hypot(f.x - q.x, f.z - q.z));
      if (d > bs) { bs = d; at = q; }
    }
    const none = ![...this.players.values()].some((q) => this.up(q)); this.raise(p, 100, at || { x: p.x, z: p.z });
    this.emit('up', { p: p.id, x: p.x, z: p.z, how: 'recall' });
    // (nobody was left standing: it brings your AI teammates along)
    if (none) for (const q of this.players.values()) if (q.bot && q.down && !q.gone) { const s = this.grid.snap(p.x + (this.R() - 0.5) * 6, p.z + (this.R() - 0.5) * 6, 8) || p; this.raise(q, 70, s); this.emit('up', { p: q.id, x: q.x, z: q.z, how: 'recall' }); }
  }

  // ---------------- things to hold
  usable(p, id) {
    if (!this.up(p)) return null;
    const at = (o, extra = {}) => (Math.hypot(o.x - p.x, o.z - p.z) < RULES.reach + 0.6 && Math.abs(p.h || 0) < 6 ? { id, ...extra } : null);
    const k = this.keys.find((q) => q.id === id); if (k) return k.up && !k.got && !this.guarded(k.id) ? at(k, { T: RULES.hold.key }) : null;
    const c = this.caches.find((q) => q.id === id); if (c) return c.up && !c.open && !this.guarded(c.id) ? at(c, { T: CACHES[c.kind].hold }) : null;
    const a = this.anchors.find((q) => q.id === id); if (a) return this.phase === 'anchors' && !a.on ? at(a, { T: RULES.hold.anchor }) : null;
    if (id === 'core') return this.phase === 'choice' && !this.bossDone && this.map.boss ? at(this.map.core, { T: RULES.hold.core }) : null;
    if (id === 'beacon') return this.phase === 'choice' && this.beaconCd <= 0 ? at(this.map.beacon, { T: RULES.hold.beacon }) : null;
    if (String(id).startsWith('rev:')) { const q = this.players.get(id.slice(4)); return q && q !== p && q.down && !q.lost && !q.gone ? at(q, { T: RULES.hold.revive }) : null; }
    return null;
  }
  guarded(g) { for (const f of this.foes.values()) if (f.group === g && f.st !== 'dead') return true; return false; }
  used(p, id) {
    p.using = null; p.useT = 0;
    const k = this.keys.find((q) => q.id === id), c = this.caches.find((q) => q.id === id), a = this.anchors.find((q) => q.id === id);
    if (k) {
      k.got = true; const n = this.keys.filter((q) => q.got).length;
      this.emit('key', { id, n, p: p.id });
      this.give('crystal', 2); this.give('fragment', 4);
      for (let i = 0; i < 2 + this.count(); i++) this.pressure(this.common(), 16, 30);
      if (n === this.keys.length && this.phase === 'keys') this.nextStage();
    } else if (c) {
      c.open = true; this.stats.caches++;
      this.emit('cache', { id, p: p.id });
      this.spill(c.x, c.z, rollMaterials(CACHES[c.kind].materials, this.R, this.diff.loot));
      this.gifts(c.kind, this.map.boss || this.map.god);
      if (this.R() < CACHES[c.kind].heal) this.drop('heal', 1, c.x, c.z);
    } else if (a) { a.on = true; this.emit('anchor', { id, p: p.id }); this.spawnT = 2; }
    else if (id === 'core') { this.setPhase('boss'); const f = makeFoe(this, this.map.boss, this.map.core.x, this.map.core.z, { awake: true }); this.bossId = f.id; this.emit('boss', { f: f.id }); }
    else if (id === 'beacon') { this.setPhase('extract'); this.extractT = RULES.callT; this.spawnT = 3; this.emit('call', { p: p.id }); }
    else { const q = this.players.get(id.slice(4)); if (q?.down) { this.raise(q, 45); p.stats.revives++; this.emit('up', { p: q.id, by: p.id, how: 'revive' }); } }
  }

  // ---------------- loot
  give(id, n) { for (const p of this.players.values()) if (!p.gone && !p.lost) p.haul[id] = (p.haul[id] || 0) + n; }
  drop(id, n, x, z) { const a = this.R() * 6.28, r = 0.6 + this.R() * 1.3, q = this.grid.open(x + Math.sin(a) * r, z + Math.cos(a) * r) ? { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r } : { x, z }; const d = { id: this.nextId++, item: id, n, x: q.x, z: q.z, t: 0 }; this.drops.set(d.id, d); }
  spill(x, z, list) { for (const [id, n] of Object.entries(list)) this.drop(id, n, x, z); }
  // skins and relics: everybody in the mission rolls their own
  gifts(kind, from = null) {
    for (const p of this.players.values()) {
      if (p.gone || p.lost || p.bot) continue;
      const r = rollRelic(kind, this.R, this.diff.loot, from);
      for (const u of rollUnlocks(kind, this.R, this.diff.loot, from)) { p.unlocks.push(u); this.emit('gift', { to: p.id, unlock: u }); }
      if (r) { p.relics.push(r); this.emit('gift', { to: p.id, relic: r }); }
    }
  }
  kill(f, p) {
    interrupt(this, f); f.hp = 0; f.st = 'dead'; f.t = 0;
    if (f.T.rank === 'ward') { this.emit('kill', { f: f.id, p: p?.id ?? null }); this.spill(f.x, f.z, rollMaterials(f.T.drops, this.R, this.diff.loot)); return wardDown(this, f); }
    if (p) p.stats.kills++;
    this.stats.kills++; if (f.T.rank === 'elite') this.stats.elites++;
    this.emit('kill', { f: f.id, p: p?.id ?? null });
    this.spill(f.x, f.z, rollMaterials(f.T.drops, this.R, this.diff.loot * (f.alpha ? 2 : 1)));
    if (this.R() < (f.T.rank === 'common' ? 0.09 : f.T.rank === 'elite' ? 0.5 : 1)) this.drop('heal', 1, f.x, f.z);
    if (f.T.rank === 'miniboss') { this.stats.bosses.push(f.T.name); this.gifts('ravager', f.type); if (this.phase === 'hunt' && this.hunted && !this.hunted.some((id) => { const o = this.foes.get(id); return o && o.st !== 'dead'; })) this.nextStage(); }
    if (f.T.rank === 'boss') {
      this.stats.bosses.push(f.T.name); this.gifts(f.T.god ? 'god' : 'boss', f.type); this.bossDone = true; if (f.T.god) this.stats.gods = (this.stats.gods || 0) + 1;
      for (const c of this.caches) if (c.after) { c.hid = false; c.up = true; }
      for (const o of this.foes.values()) if (o !== f && (o.T.rank === 'common' || o.T.rank === 'ward') && o.st !== 'dead') { interrupt(this, o); o.st = 'dead'; o.t = 0; o.hp = 0; this.emit('kill', { f: o.id, p: null }); }
      if (this.phase === 'god') this.nextStage(); else if (this.phase === 'boss') { this.setPhase('choice'); this.spawnT = 30; }
    }
  }

  // ---------------- more of them
  load() { let n = 0; for (const f of this.foes.values()) if (f.st !== 'dead' && f.awake) n += f.T.score; return n; }
  cap() { const n = this.force() - 1, k = this.diff.press; return Math.round((this.phase === 'anchors' ? 11 + 6 * n : this.phase === 'extract' || this.phase === 'land' ? 13 + 7 * n : this.phase === 'boss' || this.phase === 'god' ? 5 + 5 * n : 8 + 5 * n) * k); }
  // may another small one go for this player now?
  tokens(f, p) { let n = 0; for (const o of this.foes.values()) if (o !== f && o.target === p.id && (o.st === 'wind' || o.st === 'act')) n++; return n < (this.diff.press > 1.2 ? 3 : 2); }
  fieldOf(p) {
    let F = this.fields.get(p.id); const k = this.grid.idx(p.x, p.z);
    if (!F) this.fields.set(p.id, (F = { a: null, k: -2, t: -9 }));
    if (F.k !== k && this.t - F.t > 0.3) { F.a = this.grid.field(p.x, p.z, F.a); F.k = k; F.t = this.t; }
    return F.a;
  }
  // one more, out of sight, on a way that leads to somebody
  pressure(type, near = 22, far = 40) {
    const all = [...this.players.values()].filter((p) => this.up(p)); if (!all.length) return null;
    const p = this.R.pick(all), F = this.fieldOf(p) || this.grid.field(p.x, p.z), G = this.grid;
    for (let i = 0; i < 40; i++) {
      const a = this.R() * 6.28, r = near + this.R() * (far - near), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, k = G.idx(x, z);
      if (k < 0 || !G.ok[k] || F[k] < 0 || F[k] * G.cell > far * 1.9) continue;
      if (i < 25 && G.clear(x, z, p.x, p.z) && r < far * 0.7) continue;
      const q = G.at(k); return makeFoe(this, type, q.x, q.z, { awake: true });
    }
    return null;
  }
  direct(dt) {
    const M = this.map;
    // the packs in the streets, the guards of the echoes and of the vault: there once somebody comes near
    const pack = (o, of, group) => { o.up = true; of.forEach((type, i) => { const a = (i / of.length) * 6.28, q = this.grid.snap(o.x + Math.sin(a) * 3.2, o.z + Math.cos(a) * 3.2, 10); if (q) makeFoe(this, type, q.x, q.z, { group }); }); };
    const team = (of) => (this.count() > 1 ? [...of, ...Array(this.count() - 1).fill('shadling')] : of);
    this.packs.forEach((p, i) => { if (!p.up && this.near(p.x, p.z, RULES.wakePack)) pack(p, team(p.of), `p${i}`); });
    for (const k of this.keys) if (!k.up && this.near(k.x, k.z, RULES.wakePack)) pack(k, team(k.guard), k.id);
    for (const c of this.caches) if (!c.up && !c.hid && this.near(c.x, c.z, RULES.wakePack)) pack(c, team(c.guard), c.id);
    if (this.phase === 'hunt' && !this.hunted && (M.hunt.some((h) => this.near(h.x, h.z, 55)) || this.phaseT > 25)) this.hunted = M.hunt.map((h) => { const f = makeFoe(this, h.type, h.x, h.z, { awake: true }); this.emit('hunted', { f: f.id }); return f.id; });
    if (this.phase === 'god' && this.bossId == null && (this.near(M.core.x, M.core.z, 50) || this.phaseT > 30)) { const f = makeFoe(this, M.god, M.core.x, M.core.z, { awake: true }); this.bossId = f.id; this.emit('boss', { f: f.id }); }
    if (this.phase === 'gates') stepGates(this, dt); else if (this.phase === 'siege') return stepSiege(this, dt); // (a siege brings its own)
    // and the pressure: slow while you look round, quick while something is being held
    if ((this.spawnT -= dt) > 0) return;
    const busy = this.phase === 'anchors' ? this.anchors.some((a) => a.on && a.k < 1) : this.phase === 'extract' || this.phase === 'land', k = this.diff.press;
    this.spawnT = (busy ? 5.5 : this.phase === 'boss' || this.phase === 'god' ? 18 : this.phase === 'hunt' ? 16 : Math.max(9, 24 - this.t / 60)) / k;
    const n = busy ? 2 + this.count() : 1 + (this.t > 300 ? 1 : 0), cap = this.cap();
    for (let i = 0; i < n && this.load() < cap; i++) this.pressure(this.R() < (busy ? 0.16 : 0.07) + Math.min(0.12, this.t / 6000) && this.load() + 4 <= cap ? this.elite() : this.common());
  }

  // ---------------- the step. dt: s, at most a tenth
  step(dt) {
    if (this.over) return;
    this.t += dt; this.phaseT += dt; this.beaconCd = Math.max(0, this.beaconCd - dt);
    for (const p of this.players.values()) {
      p.budget = Math.min(2400, p.budget + dt * 900); p.gift = Math.min(40, p.gift + dt * 12); p.slowAim = Math.max(0, p.slowAim - dt);
      if (p.gone || p.lost) continue;
      if (p.bot) { if (p.down && [...this.players.values()].some((q) => q !== p && this.up(q)) && (p.bleed -= dt) <= 0) { this.raise(p, 30); this.emit('up', { p: p.id, how: 'self' }); } }
      else if (p.down && !this.wiped) { p.bleed -= dt * ([...this.players.values()].some((q) => q.using === `rev:${p.id}`) ? 0.2 : 1); if (p.bleed <= 0) { if (this.recalls > 0) this.recall(p); else { p.lost = true; this.emit('lost', { p: p.id }); } } }
      if (p.using) { const u = this.usable(p, p.using); if (!u) { p.using = null; p.useT = 0; } else { p.useT += dt; p.useK = p.useT / u.T; if (p.useT >= u.T) this.used(p, p.using); } }
    }
    this.direct(dt);
    for (const q of this.seals) q.t -= dt; if (this.seals.length) this.seals = this.seals.filter((q) => q.t > 0); for (const q of this.decoys.values()) if ((q.t -= dt) <= 0) this.decoys.delete(q.id);
    for (const f of this.foes.values()) if (!stepFoe(this, f, dt)) this.foes.delete(f.id);
    this.apart();
    // what lies about goes to whoever walks over it, and through them to everybody
    for (const d of this.drops.values()) {
      d.t += dt;
      const p = d.t > 0.5 && this.taker(d);
      if (!p) continue;
      this.drops.delete(d.id);
      if (d.item === 'heal') this.emit('heal', { p: p.id, n: 35 }); else { this.give(d.item, d.n); this.emit('loot', { item: d.item, n: d.n, p: p.id }); }
    }
    if (this.phase === 'anchors') this.stepAnchors(dt);
    if (this.phase === 'extract') { this.extractT -= dt; if (this.extractT <= 0) { this.setPhase('land'); this.extractT = RULES.landT; this.leave = 0; } }
    else if (this.phase === 'land') this.stepLand(dt);
    // nobody left who could still get up?
    const all = [...this.players.values()].filter((p) => !p.gone), here = all.filter((p) => !p.bot);
    if (here.length && here.every((p) => p.lost || (p.down && this.recalls <= 0 && !all.some((q) => this.up(q))))) return this.finish('lost');
    this.wipeT = this.wiped ? (this.wipeT || 0) + dt : 0; if (this.wipeT >= RULES.wipeT) this.finish('lost');
  }
  // they keep out of each other
  apart() {
    const L = [...this.foes.values()].filter((f) => f.st !== 'dead');
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = a.x - b.x, dz = a.z - b.z, m = (a.T.radius * a.scale + b.T.radius * b.scale) * 0.9, d = Math.hypot(dx, dz);
      if (d >= m) continue;
      const k = ((m - d) * 0.5) / (d || 1), ka = a.T.poise ? 0 : b.T.poise ? 2 : 1, kb = b.T.poise ? 0 : a.T.poise ? 2 : 1, x = d ? dx : 0.01 * (a.id % 3), z = d ? dz : 0.01;
      if (this.grid.open(a.x + x * k * ka, a.z + z * k * ka)) { a.x += x * k * ka; a.z += z * k * ka; }
      if (this.grid.open(b.x - x * k * kb, b.z - z * k * kb)) { b.x -= x * k * kb; b.z -= z * k * kb; }
    }
  }
  stepAnchors(dt) {
    let done = 0;
    for (const a of this.anchors) {
      if (a.k >= 1) { done++; continue; }
      if (!a.on) continue;
      let n = 0, ai = 0; for (const p of this.players.values()) if (this.up(p) && Math.hypot(p.x - a.x, p.z - a.z) < RULES.anchorR) p.bot ? ai++ : n++;
      if (ai) n = Math.max(1, n + ai * RULES.botRing); // (one of them alone holds it as well as you do; beside you they add a little)
      a.blocked = false; for (const f of this.foes.values()) if (f.st !== 'dead' && f.frozen <= 0 && Math.hypot(f.x - a.x, f.z - a.z) < RULES.anchorBlock) a.blocked = true;
      a.held = n > 0;
      const T = RULES.anchorT * (1 + 0.15 * (this.count() - 1));
      a.k = clamp(a.k + dt * (n ? ((1 + RULES.crew.ring * (n - 1)) * (a.blocked ? (this.count() > 1 ? 0.35 : 0.55) : 1)) / T : -1 / (this.count() > 1 ? 100 : 180)), 0, 1); // (alone you cannot hold the ring and clear it at once)
      if (a.k >= 1) { done++; this.emit('anchored', { id: a.id, n: this.anchors.filter((q) => q.k >= 1).length }); this.give('crystal', 2); }
    }
    if (done === this.anchors.length) this.nextStage();
  }
  aboard(p) { const b = this.map.beacon; return Math.hypot(p.x - b.x, p.z - b.z) < b.r + 1; }
  stepLand(dt) {
    this.extractT -= dt;
    const live = [...this.players.values()].filter((p) => !p.gone && !p.lost && !p.bot), standing = live.filter((p) => this.up(p));
    const all = standing.length > 0 && live.every((p) => this.aboard(p));
    this.leave = all ? this.leave + dt : 0;
    if (this.leave >= RULES.leaveT) return this.finish('won');
    if (this.extractT > 0) return;
    if (standing.some((p) => this.aboard(p))) return this.finish('won');
    this.setPhase('choice'); this.beaconCd = 15; this.spawnT = 6; this.emit('missed'); // (it could not wait: call it again)
  }

  // ---------------- the end, and what everybody takes home
  finish(how) {
    this.setPhase(how);
    this.results = {};
    const L = [...this.players.values()], ai = L.filter((p) => p.bot).length;
    for (const p of L) {
      if (p.bot) continue;
      const out = how === 'won' && !p.lost && !p.gone && this.aboard(p), haul = { ...p.haul };
      const bonus = {};
      if (out) { bonus.fragment = Math.round((12 + this.keys.filter((k) => k.got).length * 3) * this.diff.loot); bonus.crystal = Math.round(3 * this.diff.loot); if (this.bossDone) bonus.heart = this.stats.gods ? 3 : 1; }
      this.results[p.id] = {
        out, how, mission: this.mission.id, difficulty: this.diff.id, time: Math.round(this.t), boss: this.bossDone, god: !!this.stats.gods, team: L.length - ai, ai,
        kept: out ? haul : {}, bonus, lost: out ? {} : haul, relics: out ? p.relics : [], lostRelics: out ? [] : p.relics, unlocks: p.unlocks,
        kills: p.stats.kills, dmg: Math.round(p.stats.dmg), revives: p.stats.revives, falls: p.stats.falls, all: { ...this.stats },
      };
      this.emit('result', { to: p.id, r: this.results[p.id] });
    }
  }
  static worth(list) { return Object.entries(list || {}).reduce((s, [id, n]) => s + (MATERIALS[id]?.value || 0) * n, 0); }

  // ---------------- for the others: everything that moves, small
  pack() {
    const r = (v) => Math.round(v * 100) / 100;
    return {
      t: r(this.t), ph: this.phase, pt: r(this.phaseT), rc: this.recalls, x: r(this.extractT), lv: r(this.leave), bd: this.bossDone ? 1 : 0, bc: r(this.beaconCd),
      P: [...this.players.values()].map((p) => [p.id, r(p.x), r(p.z), r(p.h), r(p.yaw), Math.round(p.hp), (p.down ? 1 : 0) | (p.lost ? 2 : 0) | (p.gone ? 4 : 0) | (p.slowAim > 0 ? 8 : 0) | (p.inside ? 16 : 0) | (p.bot ? 32 : 0), r(p.bleed), p.name, p.cls, p.char, p.anim, p.held || '', p.using || 0, r(p.useK || 0), p.ride || 0]),
      F: [...this.foes.values()].map((f) => [f.id, TYPES.indexOf(f.type), r(f.x), r(f.z), r(f.y), r(f.yaw), STATES.indexOf(f.st), r(f.t), Math.ceil(f.hp), f.max, r(Math.min(1, f.daze)), (f.alpha ? 1 : 0) | (f.mark > 0 ? 2 : 0) | (f.slowT > 0 || f.timeK < 0.9 ? 4 : 0) | (f.frozen > 0 ? 8 : 0) | (f.shield ? 16 : 0), f.phase, f.atk?.id || 0, r(f.timeK ?? 1)]),
      K: this.keys.map((k) => (k.got ? 2 : k.up && !this.guarded(k.id) ? 1 : 0)), A: this.anchors.map((a) => [a.on ? 1 : 0, Math.round(a.k * 1000) / 1000, a.blocked ? 1 : 0]),
      G: [this.gate.n, this.gate.late, r(this.gate.t), r(this.gate.T)], W: [this.siege.n, this.siege.left],
      C: this.caches.map((c) => (c.hid ? 3 : c.open ? 2 : c.up && !this.guarded(c.id) ? 1 : 0)), D: [...this.drops.values()].map((d) => [d.id, d.item, d.n, r(d.x), r(d.z)]),
      H: Object.fromEntries([...this.players.values()].map((p) => [p.id, p.haul])),
    };
  }
}
export const alphaName = ALPHA.name;
