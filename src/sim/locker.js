import { UNLOCK, MATERIALS, CORE } from '../data/loot.js';

// THE LOCKER: what the extraction missions have earned you, for good. Its own key, apart from the economy save
// (sim/state.js) and Eden's progress (sim/eden.js): nothing in here can touch those. Materials come in from a mission
// that was got out of; skins, auras and wraps the moment they are found; the temporal core is stepped up at the bench.
const KEY = 'openspace_locker';
const fresh = () => ({ v: 1, mats: {}, own: {}, on: {}, core: 0, runs: { won: 0, lost: 0, best: {}, bosses: 0, kills: 0, coop: 0 }, seen: {}, log: [], pilot: '', team: null });
const listeners = new Set();
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };

export const locker = {
  s: null,
  load() {
    const s = read(), f = fresh();
    this.s = s && s.v === 1 ? { ...f, ...s, runs: { ...f.runs, ...s.runs } } : f;
    // (something put on that is no longer there, or never was yours: off)
    for (const [slot, id] of Object.entries(this.s.on)) if (UNLOCK[id]?.slot !== slot || !this.s.own[id]) delete this.s.on[slot];
    return this;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private window: not kept */ } },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  changed(what) { this.save(); for (const fn of listeners) fn(what); },

  // ---------------- skins, auras, wraps
  owns(id) { return !!this.s.own[id]; },
  worn(slot) { return this.s.on[slot] || null; },
  look(slot) { return UNLOCK[this.s.on[slot]]?.look || null; },
  // yours from now on. Returns what it is worth instead, if you had it already
  unlock(id) {
    const u = UNLOCK[id]; if (!u) return null;
    if (this.owns(id)) { const n = 10 * (1 + ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'].indexOf(u.tier)); this.add({ fragment: n }); return { fragment: n }; }
    this.s.own[id] = Date.now(); this.changed('own');
    return null;
  },
  // a car's own paint and underglow, with the wrap you wear over them (if there is one)
  wrap(custom) { const L = this.look('wrap'); return L ? { ...custom, paint: L.paint, glow: L.glow } : custom; },
  wear(slot, id) { if (id && (!this.owns(id) || UNLOCK[id].slot !== slot)) return; if (id) this.s.on[slot] = id; else delete this.s.on[slot]; if (id) this.s.seen[id] = 1; this.changed('wear'); },

  // ---------------- materials and the bench
  has(id) { return this.s.mats[id] || 0; },
  can(price) { return !!price && Object.entries(price).every(([k, n]) => this.has(k) >= n); },
  add(list) { for (const [k, n] of Object.entries(list || {})) if (MATERIALS[k] && n > 0) this.s.mats[k] = this.has(k) + Math.round(n); this.changed('mats'); },
  pay(price) { if (!this.can(price)) return false; for (const [k, n] of Object.entries(price)) this.s.mats[k] -= n; return true; },
  craft(id) { const u = UNLOCK[id]; if (!u?.price || this.owns(id) || !this.pay(u.price)) return false; this.unlock(id); return true; },
  corePrice() { return this.s.core < CORE.max ? CORE.cost(this.s.core) : null; },
  upgradeCore() { const p = this.corePrice(); if (!p || !this.pay(p)) return false; this.s.core++; this.changed('core'); return true; },
  bonusEnergy() { return (this.s?.core || 0) * CORE.per; },

  // ---------------- a mission's end (sim/mission/sim.js results): what was carried out comes in here, once.
  // The unlocks came in as they were found (unlock)
  bank(r) {
    const R = this.s.runs;
    if (r.out) { R.won++; if (r.boss) R.bosses++; const k = `${r.mission}:${r.difficulty}`; if (!R.best[k] || r.time < R.best[k]) R.best[k] = r.time; } else R.lost++;
    if (r.team > 1) R.coop++;
    R.kills += r.kills || 0;
    this.s.log.unshift({ at: Date.now(), mission: r.mission, difficulty: r.difficulty, out: r.out, time: r.time, boss: r.boss, team: r.team }); this.s.log.length = Math.min(12, this.s.log.length);
    this.add(r.kept); this.add(r.bonus);
    this.changed('run');
  },
};
locker.load();
