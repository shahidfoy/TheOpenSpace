import { FLORA, EXPEDITION_SEEDS } from '../data/flora.js';
import { COLLECTIBLES, COLLECTIBLE, RARITY } from '../data/collectibles.js';
import { MODE } from '../data/gameModes.js';
import { mixture, mixKey, MIX_RD } from '../data/reagents.js';

// EDEN: the mothership's own progress, kept apart from the economy save (sim/state.js) in its own local key.
// The loop: expeditions turn up seeds and samples → the Garden grows the seeds (real time, also while you're away)
// → the Lab analyses the samples → both earn research data (RD) → RD buys Eden's upgrades, which grow plants
// faster, find more on expeditions, analyse quicker and open more beds.

const KEY = 'openspace_eden';
const now = () => Date.now();

export const UPGRADES = {
  hydro: { name: 'Hydroponics', desc: 'Plants grow faster: −15 % growing time a level.', costs: [20, 45, 90], icon: '❋' },
  beds: { name: 'Garden Expansion', desc: 'Opens two more hydroponic beds a level.', costs: [35, 90], icon: '▦' },
  scanner: { name: 'Expedition Scanner', desc: 'More seeds and better odds of a discovery on every expedition.', costs: [25, 60, 120], icon: '◉' },
  lab: { name: 'Analysis Array', desc: 'Samples are analysed faster: −30 % a level.', costs: [30, 80], icon: '⌬' },
};
export const LIVERIES = {
  pearl: { name: 'Pearl', hull: '#e9edf2', accent: '#58e4ff' },
  midnight: { name: 'Midnight', hull: '#262b36', accent: '#7f8cff' },
  crimson: { name: 'Crimson', hull: '#a3202c', accent: '#ffd0a0' },
  solar: { name: 'Solar Gold', hull: '#d8a640', accent: '#fff2c0' },
  violet: { name: 'Nebula', hull: '#5a3a9a', accent: '#ff7ce0' },
  verdant: { name: 'Verdant', hull: '#2f6a4e', accent: '#b6ff7a' },
};
export const THEMES = {
  cyan: { name: 'Glacier', color: '#58e4ff' }, violet: { name: 'Nebula', color: '#a37bff' }, amber: { name: 'Hearth', color: '#ffb35a' },
  rose: { name: 'Sakura', color: '#ff86c4' }, emerald: { name: 'Canopy', color: '#5fe08a' },
};
export const BASE_PLOTS = 6, MAX_PLOTS = 10, DISPLAY_SLOTS = 3;
const ANALYSIS_S = { common: 30, uncommon: 45, rare: 70, epic: 100, legendary: 140, mythic: 200 };
const ANALYSIS_RD = { common: 5, uncommon: 10, rare: 20, epic: 40, legendary: 80, mythic: 160 };

function fresh() {
  const found = {};
  for (const c of COLLECTIBLES) if (c.start) found[c.id] = { at: now(), analyzed: true };
  return {
    v: 1, mode: 'open', livery: 'pearl', theme: 'cyan', rd: 10,
    seeds: { lumen: 3, sakura: 1 },
    plots: Array.from({ length: MAX_PLOTS }, () => ({ sp: null, at: 0 })),
    found, display: ['heartstone'],
    upgrades: { hydro: 0, beds: 0, scanner: 0, lab: 0 },
    analysis: null, log: [], visits: {}, mixes: {}, lastMix: null, sort: null, pets: 0, ember: 0, grown: {}, // (ember: which form the fox is in, 1 its galaxy; sort: the sorting bench, ui/sortBench.js)
    ride: { car: null, bike: null }, suit: 'factory', nav: { recent: [], saved: [], last: null },
  };
}

const listeners = new Set();
export const eden = {
  s: null,
  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    const f = fresh();
    this.s = s && s.v === 1 ? { ...f, ...s, upgrades: { ...f.upgrades, ...s.upgrades } } : f;
    while (this.s.plots.length < MAX_PLOTS) this.s.plots.push({ sp: null, at: 0 });
    return this;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch {} },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  changed(what) { this.save(); for (const fn of listeners) fn(what); },

  // something brought back by other means than an expedition (a mission's relic): to the Lab with it. False: you have one
  bring(id) {
    if (!COLLECTIBLE[id] || this.s.found[id]) return false;
    this.s.found[id] = { at: now(), analyzed: false }; this.changed('found');
    return true;
  },

  // ---------------- game mode, looks
  setMode(id) { if (MODE[id]) { this.s.mode = id; this.changed('mode'); } },
  setLivery(id) { if (LIVERIES[id]) { this.s.livery = id; this.changed('livery'); } },
  // the vehicle of its kind (car, bike, boat) you take down with you; the flight suit's skin
  setRide(kind, type) { this.s.ride = { ...this.s.ride, [kind]: type }; this.changed('garage'); },
  setSuit(id) { this.s.suit = id; this.changed('garage'); },
  // the navigation table's memory: where you went lately, what you starred
  went(id) { const N = this.s.nav; N.last = id; N.recent = [id, ...N.recent.filter((x) => x !== id)].slice(0, 8); this.changed('nav'); },
  star(id) { const N = this.s.nav; N.saved = N.saved.includes(id) ? N.saved.filter((x) => x !== id) : [id, ...N.saved].slice(0, 40); this.changed('nav'); },
  setTheme(id) { if (THEMES[id]) { this.s.theme = id; this.changed('theme'); } },

  // ---------------- the garden
  plotsOpen() { return BASE_PLOTS + this.s.upgrades.beds * 2; },
  growTime(sp) { return FLORA[sp].grow * 60000 * (1 - 0.15 * this.s.upgrades.hydro); },
  // 0..1 how grown the plant in plot i is (0 for an empty bed)
  growth(i) {
    const p = this.s.plots[i];
    return p?.sp ? Math.min(1, (now() - p.at) / this.growTime(p.sp)) : 0;
  },
  plant(i, sp) {
    const p = this.s.plots[i];
    if (!p || p.sp || i >= this.plotsOpen() || !(this.s.seeds[sp] > 0)) return false;
    this.s.seeds[sp]--;
    p.sp = sp; p.at = now();
    this.changed('garden');
    return true;
  },
  // → { sp, seeds, rd, specimen } or null when not ready
  harvest(i) {
    const p = this.s.plots[i];
    if (!p?.sp || this.growth(i) < 1) return null;
    const F = FLORA[p.sp], sp = p.sp;
    const seeds = F.yield[0] + Math.floor(Math.random() * (F.yield[1] - F.yield[0] + 1));
    this.s.seeds[sp] = (this.s.seeds[sp] || 0) + seeds;
    this.s.rd += F.rd;
    p.sp = null; p.at = 0;
    this.s.grown = { ...this.s.grown, [sp]: (this.s.grown?.[sp] || 0) + 1 }; // (what the Garden's bays show)
    // the first of some flowers goes to the museum, pressed
    const spec = { lumen: 'pressed-lumen', sakura: 'pressed-sakura', voidbloom: 'void-sample' }[sp];
    const specimen = spec && !this.s.found[spec] ? spec : null;
    if (specimen) this.s.found[specimen] = { at: now(), analyzed: true };
    this.changed('garden');
    return { sp, seeds, rd: F.rd, specimen };
  },

  // ---------------- the collection and the lab
  count() { return Object.keys(this.s.found).length; },
  isFound(id) { return !!this.s.found[id]; },
  analyzed(id) { return !!this.s.found[id]?.analyzed; },
  analysisTime(id) { return ANALYSIS_S[COLLECTIBLE[id].rarity] * 1000 * (1 - 0.3 * this.s.upgrades.lab); },
  startAnalysis(id) {
    if (this.s.analysis || !this.s.found[id] || this.s.found[id].analyzed) return false;
    this.s.analysis = { id, at: now(), dur: this.analysisTime(id) };
    this.changed('lab');
    return true;
  },
  analysisK() { const a = this.s.analysis; return a ? Math.min(1, (now() - a.at) / a.dur) : 0; },
  // finish the running analysis if its time is up → the finished item's id
  tickAnalysis() {
    const a = this.s.analysis;
    if (!a || this.analysisK() < 1) return null;
    this.s.analysis = null;
    const f = this.s.found[a.id];
    if (f) { f.analyzed = true; this.s.rd += ANALYSIS_RD[COLLECTIBLE[a.id].rarity]; }
    // the lab breeds a Void Bloom seed from its first epic sample
    if (COLLECTIBLE[a.id].rarity === 'epic' || COLLECTIBLE[a.id].rarity === 'legendary') this.s.seeds.voidbloom = (this.s.seeds.voidbloom || 0) + 1;
    this.changed('lab');
    return a.id;
  },
  // two reagents into the flask → { name, color, text, first } or null (the same one twice does nothing)
  mix(a, b) {
    const m = mixture(a, b), k = mixKey(a, b);
    if (!m) return null;
    const first = !this.s.mixes[k];
    if (first) { this.s.mixes[k] = now(); this.s.rd += MIX_RD; }
    this.s.lastMix = k;
    this.changed('mix');
    return { ...m, first };
  },
  setDisplay(slot, id) {
    if (slot < 0 || slot >= DISPLAY_SLOTS || (id && !this.s.found[id])) return;
    const d = this.s.display;
    if (id) { const j = d.indexOf(id); if (j >= 0) d[j] = null; }
    d[slot] = id || null;
    this.changed('display');
  },

  // ---------------- upgrades
  upgradeCost(k) { return UPGRADES[k].costs[this.s.upgrades[k]] ?? null; },
  buyUpgrade(k) {
    const c = this.upgradeCost(k);
    if (c == null || this.s.rd < c) return false;
    this.s.rd -= c; this.s.upgrades[k]++;
    this.changed('upgrades');
    return true;
  },

  // ---------------- expeditions: what you bring back
  // dest: destination id; secs on the ground → { secs, seeds: {sp: n}, found: [ids], rd }
  // place: its own name, when it is one of the many under 'earth'
  expedition(dest, secs, place = null) {
    const S = this.s, sc = S.upgrades.scanner, out = { dest, secs, seeds: {}, found: [], rd: 0, place };
    S.visits[dest] = (S.visits[dest] || 0) + 1;
    if (secs >= 45) {
      const pool = EXPEDITION_SEEDS[dest] || ['lumen'];
      const n = 1 + (Math.random() < 0.25 * sc ? 1 : 0) + (secs > 600 ? 1 : 0);
      for (let i = 0; i < n; i++) { const sp = pool[(Math.random() * pool.length) | 0]; out.seeds[sp] = (out.seeds[sp] || 0) + 1; S.seeds[sp] = (S.seeds[sp] || 0) + 1; }
    }
    if (secs >= 90) {
      const tries = 1 + (sc >= 2 ? 1 : 0) + (secs > 900 ? 1 : 0);
      for (let t = 0; t < tries; t++) {
        if (Math.random() > 0.6 + 0.13 * sc) continue;
        const pool = COLLECTIBLES.filter((c) => c.origin === dest && !S.found[c.id]);
        if (!pool.length) { out.rd += 5; continue; }
        let r = Math.random() * pool.reduce((a, c) => a + RARITY[c.rarity].weight, 0);
        const pick = pool.find((c) => (r -= RARITY[c.rarity].weight) <= 0) || pool[0];
        S.found[pick.id] = { at: now(), analyzed: false };
        out.found.push(pick.id);
      }
    }
    out.rd += Math.min(20, Math.floor(secs / 60) * 2);
    S.rd += out.rd;
    S.log.unshift({ dest, ...(place && { place }), at: now(), secs: Math.round(secs), found: out.found.length });
    S.log.length = Math.min(S.log.length, 20);
    this.changed('expedition');
    return out;
  },
};
eden.load();
