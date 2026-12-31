import { BODIES } from '../data/bodies.js';
import { COLLECTIBLES } from '../data/collectibles.js';
import { GOALS, TECHS } from '../data/economy.js';
import { FLORA_IDS } from '../data/flora.js';
import { UNLOCKS } from '../data/loot.js';
import { DIFFICULTY, MISSIONS } from '../data/missions.js';
import { MIX_COUNT } from '../data/reagents.js';
import { VISTAS } from '../data/vistas.js';

// HOW MUCH OF IT ALL YOU HAVE SEEN AND DONE, for the Star Loom in the Garden (render/eden/starLoom.js). It only reads what the saves
// already hold. Two sums: what is there to be DISCOVERED (places, things, plants, reactions) and what is there to be COMPLETED
// (objectives, technologies, missions). Each strand counts the same in its sum, whatever its length; what you were given at the
// start is shown but not counted, so everybody begins at nothing.
// strand: { id, name, of: 'found' | 'done', n, all, k: 0..1, hint, c }

const own = (o) => Object.keys(o || {}).filter((k) => o[k]), strand = (id, of, name, c, have, all, free, hint) => { const n = have.length, f = free.length; return { id, of, name, c, n, all: all.length, k: all.length > f ? Math.max(0, Math.min(1, (n - f) / (all.length - f))) : 1, hint }; };

// s: the game's save (sim/state.js), e: Eden's (sim/eden.js), l: the locker's (sim/locker.js), seen: ids of vistas; upgrades: Eden's own ({ id: { costs } });
// places: ids of the destinations that can be gone to; cars: { all: [ids], free: [ids] }
export function progress({ s = {}, e = {}, l = {}, seen = [], places = [], upgrades = {}, cars = { all: [], free: [] } } = {}) {
  const both = (all, have) => all.filter((x) => have.includes(x)), list = (n) => Array.from({ length: n }, (_, i) => i), there = places, found = COLLECTIBLES.map((c) => c.id), live = MISSIONS.filter((m) => m.status === 'live').flatMap((m) => DIFFICULTY.map((d) => `${m.id}:${d.id}`));
  const steps = Object.entries(upgrades).flatMap(([id, u]) => u.costs.map((_, i) => [id, i])), taken = steps.filter(([id, i]) => (e.upgrades?.[id] || 0) > i), boats = cars.free;
  // (worlds: where your fleet or an uplink has brought you, and where you have set foot)
  const been = [...own(s.been), s.presence, ...own(e.visits)], ids = (f) => BODIES.filter(f).map((b) => b.id), planets = ids((b) => b.kind === 'planet'), others = ids((b) => b.kind !== 'planet');
  const strands = [
    strand('planets', 'found', 'Planets visited', '#7ff0ff', both(planets, ['earth', ...been]), planets, ['earth'], 'Fly there aboard your fleet, from the system map'),
    strand('worlds', 'found', 'Moons and other worlds', '#b9c8ff', both(others, been), others, [], 'The Sun, the Moon, Ceres, Europa, Titan and Pluto'),
    strand('places', 'found', 'Destinations', '#7fd8ff', both(there, own(e.visits)), there, [], 'Launch from the navigation table on the bridge'),
    strand('things', 'found', 'The Collection', '#ffcf6a', both(found, own(e.found)), found, COLLECTIBLES.filter((c) => c.start).map((c) => c.id), 'Expeditions and missions bring things back'),
    strand('plants', 'found', 'Plants grown', '#8ff0a0', both(FLORA_IDS, own(e.grown)), FLORA_IDS, [], 'Plant seeds in the Garden beds and harvest them'),
    strand('mixes', 'found', 'Reactions', '#c99bff', own(e.mixes).slice(0, MIX_COUNT), list(MIX_COUNT), [], 'Mix reagents at the bench in the Research Lab'),
    strand('views', 'found', 'Shibuya\'s sights', '#ff9ccf', both(VISTAS.map((v) => v.id), [...seen]), VISTAS, [], 'Walk to Shibuya\'s landmarks'),
    strand('goals', 'done', 'Objectives', '#ffd9a0', list(Math.min(GOALS.length, s.goalIdx || 0)), GOALS, [], 'The card at the top left says what is next'),
    strand('techs', 'done', 'Technologies', '#6fa8ff', both(Object.keys(TECHS), own(s.techs)), Object.keys(TECHS), [], 'Research them under TECH'),
    strand('eden', 'done', 'Eden\'s upgrades', '#6ff0d8', taken, steps, [], 'Spend research data in the Research Lab'),
    strand('missions', 'done', 'Extraction missions', '#ff8f6a', both(live, Object.keys(l.runs?.best || {})), live, [], 'Win each mission at each difficulty'),
    strand('spoils', 'done', 'Mission treasures', '#ff7fa0', both(UNLOCKS.map((u) => u.id), own(l.own)), UNLOCKS, [], 'Caches and bosses in the missions hold them'),
    strand('garage', 'done', 'Garage', '#e8e4ff', both(cars.all, s.earth?.cars || boats), cars.all, both(cars.all, boats), 'Buy vehicles down in the city'),
  ].filter((q) => q.all > 0);
  const sum = (of) => { const L = strands.filter((q) => q.of === of); return L.reduce((a, q) => a + q.k, 0) / (L.length || 1); };
  return { strands, found: sum('found'), done: sum('done'), all: (sum('found') + sum('done')) / 2 };
}
// (never '100 %' before it is all there, never '0 %' once it has begun)
export const percent = (k) => (k >= 1 ? 100 : k <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(k * 100))));
