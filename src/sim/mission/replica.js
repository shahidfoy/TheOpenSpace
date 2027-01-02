import { RYFTS, ALPHA } from '../../data/ryfts.js';
import { STATES, TYPES } from './foes.js';
import { Grid } from './grid.js';
import { stagesOf } from './stages.js';

// THE MISSION AS A GUEST SEES IT: the same fields as the real one (sim.js), filled from what the host sends ten times a
// second and run on smoothly between two of them. Nothing is decided here.
const LAG = 0.12; // (s behind the newest picture, so that there is nearly always a next one to go toward)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Replica {
  constructor({ map, mission }) {
    this.map = map; this.mission = mission; this.grid = new Grid(map.grid);
    this.players = new Map(); this.foes = new Map(); this.drops = new Map();
    this.keys = map.keys.map((k) => ({ ...k, got: false, ready: false })); this.anchors = map.anchors.map((a) => ({ ...a, on: false, k: 0 }));
    this.caches = map.caches.map((c) => ({ ...c, open: false, ready: false, hid: !!c.after }));
    this.stages = stagesOf(map); this.gate = { n: 0, late: 0, t: 0, T: 0 }; this.siege = { n: 0, of: map.siege?.waves.length || 0, left: 0 };
    this.t = 0; this.phase = this.stages[0]; this.phaseT = 0; this.recalls = 0; this.extractT = 0; this.leave = 0; this.bossDone = false; this.beaconCd = 0;
    this.last = -1; this.clock = 0;
  }
  get over() { return this.phase === 'won' || this.phase === 'lost'; }
  get sealed() { return !this.stages.includes(this.phase); }
  take(s) {
    if (!s || s.t <= this.last) return; // (late, and out of date)
    this.last = s.t;
    Object.assign(this, { phase: s.ph, phaseT: s.pt, recalls: s.rc, extractT: s.x, leave: s.lv, bossDone: !!s.bd, beaconCd: s.bc });
    if (!this.clock || Math.abs(s.t - LAG - this.clock) > 0.6) this.clock = s.t - LAG;
    const push = (o, x, z, y, yaw) => { const Q = (o.q ||= []); Q.push({ t: s.t, x, z, y, yaw }); if (Q.length > 8) Q.shift(); if (Q.length === 1) { o.x = x; o.z = z; o.y = y; o.yaw = yaw; } };
    const seen = new Set();
    for (const [id, x, z, h, yaw, hp, fl, bleed, name, cls, char, anim, held, using, useK, ride] of s.P) {
      seen.add(id);
      let p = this.players.get(id); if (!p) this.players.set(id, (p = { id, x, z, h, yaw }));
      Object.assign(p, { hp, down: !!(fl & 1), lost: !!(fl & 2), gone: !!(fl & 4), slowAim: fl & 8 ? 1 : 0, inside: !!(fl & 16), bot: !!(fl & 32), bleed, name, cls, char, anim, held, using: using || null, useK, ride: ride || null, haul: s.H[id] || {} });
      push(p, x, z, h, yaw);
    }
    for (const id of this.players.keys()) if (!seen.has(id)) this.players.delete(id);
    seen.clear();
    for (const [id, ty, x, z, y, yaw, st, t, hp, max, daze, fl, phase, atk, timeK] of s.F) {
      seen.add(id);
      let f = this.foes.get(id);
      if (!f) { const type = TYPES[ty], alpha = !!(fl & 1); this.foes.set(id, (f = { id, type, T: RYFTS[type], alpha, name: alpha ? ALPHA.name : RYFTS[type].name, scale: alpha ? ALPHA.scale : 1 })); }
      Object.assign(f, { st: STATES[st], t, hp, max, daze, mark: fl & 2 ? 1 : 0, slowT: fl & 4 ? 1 : 0, frozen: fl & 8 ? 1 : 0, shield: !!(fl & 16), timeK, phase, atk: atk ? f.T.attacks.find((a) => a.id === atk) || null : null });
      push(f, x, z, y, yaw);
    }
    for (const id of this.foes.keys()) if (!seen.has(id)) this.foes.delete(id);
    s.K.forEach((v, i) => { this.keys[i].got = v === 2; this.keys[i].ready = v === 1; });
    s.A.forEach(([on, k, b], i) => Object.assign(this.anchors[i], { on: !!on, k, blocked: !!b }));
    s.C.forEach((v, i) => { this.caches[i].hid = v === 3; this.caches[i].open = v === 2; this.caches[i].ready = v === 1; });
    if (s.G) Object.assign(this.gate, { n: s.G[0], late: s.G[1], t: s.G[2], T: s.G[3] }); if (s.W) Object.assign(this.siege, { n: s.W[0], left: s.W[1] });
    const D = new Map(); for (const [id, item, n, x, z] of s.D) D.set(id, this.drops.get(id) || { id, item, n, x, z }); this.drops = D;
  }
  step(dt) {
    // (the clock runs a hair faster or slower to stay LAG behind)
    this.clock += dt * (1 + Math.max(-0.1, Math.min(0.1, (this.last - LAG - this.clock) * 0.6)));
    this.t = this.clock;
    const run = (o, y) => {
      const Q = o.q; if (!Q?.length) return;
      while (Q.length > 2 && Q[1].t <= this.clock) Q.shift();
      const a = Q[0], b = Q[1] || a, k = b.t > a.t ? Math.max(0, Math.min(1.25, (this.clock - a.t) / (b.t - a.t))) : 1;
      const far = Math.hypot(b.x - a.x, b.z - a.z) > 6; // (a blink, or a recall: there at once)
      const q = far ? (k >= 0.5 ? 1 : 0) : k;
      o.x = a.x + (b.x - a.x) * q; o.z = a.z + (b.z - a.z) * q; o[y] = a.y + (b.y - a.y) * q; o.yaw = a.yaw + wrap(b.yaw - a.yaw) * Math.min(1, q);
    };
    for (const f of this.foes.values()) { run(f, 'y'); if (!f.frozen) f.t += dt * (f.timeK ?? 1); }
    for (const p of this.players.values()) run(p, 'h');
    this.gate.t = Math.max(0, this.gate.t - dt);
    if (this.phase === 'extract' || this.phase === 'land') this.extractT = Math.max(0, this.extractT - dt);
  }
}
