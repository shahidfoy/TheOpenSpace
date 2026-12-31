import assert from 'node:assert/strict';
import { progress, percent } from '../src/sim/progress.js';
import { BODIES } from '../src/data/bodies.js';
import { hydrate, newGame, startVoyage, tick } from '../src/sim/state.js';
import { COLLECTIBLES } from '../src/data/collectibles.js';
import { GOALS, TECHS } from '../src/data/economy.js';
import { FLORA_IDS } from '../src/data/flora.js';
import { UNLOCKS } from '../src/data/loot.js';
import { DIFFICULTY, MISSIONS } from '../src/data/missions.js';
import { MIX_COUNT } from '../src/data/reagents.js';
import { VISTAS } from '../src/data/vistas.js';

const all = (L) => Object.fromEntries(L.map((k) => [k, 1])), up = { a: { costs: [1, 2] }, b: { costs: [3] } }, cars = { all: ['x', 'y', 'z'], free: ['x'] }, places = ['p', 'q'];
// a new game: nothing, though the first things are given; an empty save: no error
{ const p = progress({ e: { found: all(COLLECTIBLES.filter((c) => c.start).map((c) => c.id)) }, upgrades: up, cars, places, s: { goalIdx: 0, earth: { cars: ['x'] } } }); assert.equal(p.found, 0); assert.equal(p.done, 0); assert.equal(p.strands.length, 13); assert.equal(progress().all, 0); }
// everything: exactly one, and ids nobody knows any more count for nothing
{ const best = Object.fromEntries(MISSIONS.filter((m) => m.status === 'live').flatMap((m) => DIFFICULTY.map((d) => [`${m.id}:${d.id}`, 9])));
  const full = { e: { visits: all([...places, 'gone']), found: all([...COLLECTIBLES.map((c) => c.id), 'gone']), grown: all(FLORA_IDS), mixes: all(Array.from({ length: MIX_COUNT }, (_, i) => 'm' + i)), upgrades: { a: 2, b: 1 } }, seen: new Set(VISTAS.map((v) => v.id)), s: { been: all(BODIES.map((b) => b.id)), goalIdx: GOALS.length + 3, techs: all(Object.keys(TECHS)), earth: { cars: ['x', 'y', 'z', 'q'] } }, l: { runs: { best }, own: all(UNLOCKS.map((u) => u.id)) }, upgrades: up, cars, places };
  const p = progress(full); for (const q of p.strands) assert.ok(q.k === 1 && q.n === q.all, `${q.id} ${q.n}/${q.all}`); assert.equal(p.all, 1);
  delete full.e.grown[FLORA_IDS[0]]; const w = progress(full); assert.ok(w.all < 1 && percent(w.all) <= 99); }
// planets: Earth is there from the start; each one you fly to counts, a station in an older save counts too, one you only sent a ship to does not, a moon is no planet
{ const P = (s, e) => progress({ s, e }).strands.find((q) => q.id === 'planets'), O = (s, e) => progress({ s, e }).strands.find((q) => q.id === 'worlds'); assert.deepEqual([P({}).n, P({}).all, P({}).k], [1, 8, 0]);
  assert.equal(P({ been: { venus: 1 }, bases: { earth: {}, mars: {} }, presence: 'earth' }).n, 2); assert.equal(P({ been: { titan: 1 } }).n, 1); assert.equal(O({ been: { titan: 1 } }, { moon: 0, visits: { moon: 2 } }).n, 2); 
  const s = newGame(); s.ships.push({ id: 'z1', type: 'seed', status: 'docked', at: 'earth' }); startVoyage(s, 'mars', ['z1']); assert.ok(s.voyage, 'under way'); assert.equal(P(s).n, 1); tick(s, 1, s.voyage.arrive + 1); assert.equal(s.presence, 'mars'); assert.equal(P(s).n, 2); s.presence = 'earth'; const kept = hydrate(JSON.parse(JSON.stringify(s))); assert.equal(P(kept).n, 2);
  const old = JSON.parse(JSON.stringify(s)); delete old.been; assert.equal(P(hydrate(old)).n, 2); }
assert.deepEqual([0, 0.001, 0.5, 0.999, 1].map(percent), [0, 1, 50, 99, 100]);
console.log('progress: ok');
