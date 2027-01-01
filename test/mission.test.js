import test from 'node:test';
import assert from 'node:assert/strict';
import { MissionSim, RULES } from '../src/sim/mission/sim.js';
import { Replica } from '../src/sim/mission/replica.js';
import { heightOf } from '../src/sim/together.js';
import { MAP } from '../src/data/missions/shibuya.js';
import { MISSIONS, MISSION } from '../src/data/missions.js';
import { UNLOCK, UNLOCKS, MATERIALS, TIERS, RELICS } from '../src/data/loot.js';

const make = (n = 1, o = {}) => { const S = new MissionSim({ map: MAP, mission: MISSION['shibuya-breach'], seed: 7, ...o }); for (let i = 0; i < n; i++) S.addPlayer(`p${i}`, { name: `P${i}` }); return S; };
const run = (S, secs, each = null) => { const all = []; for (let t = 0; t < secs && !S.over; t += 0.05) { each?.(t); S.step(0.05); all.push(...S.drain()); } return all; };
const put = (S, id, o) => { const p = S.players.get(id); p.x = o.x; p.z = o.z; p.h = 0; p.seen = S.t; };
const slay = (S, id = 'p0', want = () => true) => { for (const f of [...S.foes.values()]) if (f.st !== 'dead' && want(f)) { put(S, id, f); for (let i = 0; i < 400 && f.st !== 'dead'; i++) { S.players.get(id).budget = 2400; S.claim(id, { t: 'hit', f: f.id, d: 200, m: 'h' }); } } };
const hold = (S, id, thing, secs = 4) => { const all = []; for (let t = 0; t < secs; t += 0.05) { S.claim(id, { t: 'use', id: thing, on: true }); S.step(0.05); all.push(...S.drain()); } return all; };

// plays it to the choice, honestly but for walking
function toChoice(S, ids = ['p0']) {
  for (const k of MAP.keys) { put(S, ids[0], k); run(S, 1); slay(S, ids[0]); hold(S, ids[0], k.id, 2); assert.ok(S.keys.find((q) => q.id === k.id).got, k.id); }
  assert.equal(S.phase, 'ravager');
  put(S, ids[0], MAP.ravager); run(S, 2.5); slay(S, ids[0]);
  assert.equal(S.phase, 'anchors');
  for (const a of MAP.anchors) { put(S, ids[0], a); hold(S, ids[0], a.id, 1.3); for (let t = 0; t < 90 && S.anchors.find((q) => q.id === a.id).k < 1; t += 0.5) { run(S, 0.5); slay(S, ids[0]); put(S, ids[0], a); } }
  assert.equal(S.phase, 'choice');
}

test('every place of the Shibuya map can be stood on, and reached from the start', () => {
  const S = make(), G = S.grid, F = G.field(MAP.start.x, MAP.start.z);
  for (const o of [MAP.start, MAP.ravager, MAP.core, MAP.beacon, ...MAP.keys, ...MAP.anchors, ...MAP.caches, ...MAP.packs]) assert.ok(G.open(o.x, o.z) && F[G.idx(o.x, o.z)] >= 0, `${o.id || 'place'} at ${o.x}, ${o.z} (nearest: ${JSON.stringify(G.snap(o.x, o.z))})`);
});

test('the data holds together', () => {
  for (const m of MISSIONS) { for (const u of m.unlocks) assert.ok(UNLOCK[u], u); for (const r of m.rewards) assert.ok(MATERIALS[r], r); }
  for (const u of UNLOCKS) { assert.ok(TIERS[u.tier]); for (const k in u.price || {}) assert.ok(MATERIALS[k]); }
  for (const t of Object.values(RELICS)) assert.ok(TIERS[t]);
  assert.equal(new Set(UNLOCKS.map((u) => u.id)).size, UNLOCKS.length);
});

test('alone, all the way: keys, Ravager, anchors, Riftborn, extraction', () => {
  const S = make();
  toChoice(S);
  put(S, 'p0', MAP.core); hold(S, 'p0', 'core', 3);
  assert.equal(S.phase, 'boss');
  run(S, 3); slay(S); run(S, 1); // (a moment to walk over what fell)
  assert.equal(S.phase, 'choice'); assert.ok(S.bossDone);
  put(S, 'p0', MAP.beacon); hold(S, 'p0', 'beacon', 2);
  assert.equal(S.phase, 'extract');
  const E = run(S, RULES.callT + RULES.leaveT + 3, () => put(S, 'p0', MAP.beacon));
  assert.equal(S.phase, 'won');
  const r = E.find((e) => e.e === 'result').r;
  assert.ok(r.out && r.kept.fragment > 20 && r.kept.hourglass === 1 && r.bonus.heart === 1);
  assert.deepEqual(r.lost, {});
});

test('a crew with nobody left standing has lost, lifts or not; one still up keeps it going', () => {
  const S = make(2); S.claim('p0', { t: 'down' }); run(S, 5); assert.ok(!S.over);
  S.claim('p1', { t: 'down' }); S.claim('p0', { t: 'recall' }); assert.equal(S.recalls, RULES.recalls); assert.ok(S.players.get('p0').down);
  const E = run(S, RULES.wipeT + 0.2); assert.equal(S.phase, 'lost'); assert.deepEqual(E.filter((e) => e.e === 'result').map((e) => e.to), ['p0', 'p1']);
  // the lift still comes while a friend stands, and for whoever is alone
  const T = make(2); T.claim('p0', { t: 'down' }); T.claim('p0', { t: 'recall' }); assert.ok(!T.players.get('p0').down);
  const U = make(2); U.removePlayer('p1'); U.claim('p0', { t: 'down' }); run(U, RULES.wipeT + 1); assert.ok(!U.over); U.claim('p0', { t: 'recall' }); assert.ok(!U.players.get('p0').down);
});

test('all down and nothing left to pull anyone back: the haul is lost, the unlocks are kept', () => {
  const S = make(); S.give('fragment', 30); S.players.get('p0').unlocks.push('w-ash');
  const E = [];
  for (let i = 0; i < 4 && !S.over; i++) { S.claim('p0', { t: 'down' }); E.push(...run(S, RULES.bleedT + 1)); }
  assert.equal(S.phase, 'lost');
  const r = E.find((e) => e.e === 'result').r;
  assert.ok(!r.out); assert.deepEqual(r.kept, {}); assert.equal(r.lost.fragment, 30); assert.deepEqual(r.unlocks, ['w-ash']);
});

test('a guest cannot finish a mission, hit from afar, or do more than a class can', () => {
  const S = make(2);
  S.claim('p1', { t: 'phase', p: 'won' }); S.claim('p1', { t: 'use', id: 'beacon', on: true }); run(S, 3);
  assert.equal(S.phase, 'keys');
  put(S, 'p0', MAP.packs[0]); run(S, 1.5);
  const f = [...S.foes.values()][0]; put(S, 'p1', MAP.beacon);
  S.claim('p1', { t: 'hit', f: f.id, d: 100, m: 'h' }); assert.equal(f.hp, f.max);
  put(S, 'p1', f); f.hp = f.max = 1e6; S.players.get('p1').budget = 2400;
  for (let i = 0; i < 100; i++) S.claim('p1', { t: 'hit', f: f.id, d: 1e9, m: 'h' });
  assert.ok(f.max - f.hp <= 2400 * 1.5 + 1, `${f.max - f.hp}`);
  const p = S.players.get('p1'), was = p.x; S.claim('p1', { t: 'me', x: was + 300, z: p.z }); S.claim('p1', { t: 'me', x: was + 300, z: p.z }); p.moved = 0; p.x = was; S.claim('p1', { t: 'me', x: was + 300, z: p.z });
  assert.ok(p.x - was < 60);
  S.claim('p1', { t: 'me', x: NaN, z: undefined, hp: 'x' }); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.hp));
});

test('together: a fallen friend is helped up, loot is everybody\'s, the skiff waits for both', () => {
  const S = make(2);
  toChoice(S, ['p0', 'p1']);
  const near = { x: MAP.beacon.x, z: MAP.beacon.z };
  put(S, 'p0', near); put(S, 'p1', near); S.claim('p1', { t: 'down' }); assert.ok(S.players.get('p1').down);
  const E = hold(S, 'p0', 'rev:p1', 3); assert.ok(!S.players.get('p1').down); assert.ok(E.some((e) => e.e === 'up' && e.how === 'revive'));
  assert.deepEqual(S.players.get('p0').haul, S.players.get('p1').haul);
  hold(S, 'p0', 'beacon', 2); assert.equal(S.phase, 'extract');
  run(S, RULES.callT + 8, () => { put(S, 'p0', near); put(S, 'p1', MAP.core); }); assert.equal(S.phase, 'land'); // (one is missing: it waits)
  run(S, RULES.leaveT + 1, () => { put(S, 'p0', near); put(S, 'p1', near); }); assert.equal(S.phase, 'won');
  assert.ok(S.results.p0.out && S.results.p1.out);
});

test('a player who drops out does not hold up the others, and finds their haul on coming back', () => {
  const S = make(2); S.give('fragment', 9); S.removePlayer('p1'); S.give('fragment', 5);
  assert.equal(S.count(), 1); assert.equal(S.players.get('p1').haul.fragment, 9);
  S.addPlayer('p1', { name: 'again' }); assert.equal(S.count(), 2); assert.equal(S.players.get('p1').haul.fragment, 9);
});

test('Ryfts go for whoever is there, not only for the host', () => {
  const S = make(2); put(S, 'p0', MAP.beacon); put(S, 'p1', MAP.packs[0]);
  const E = run(S, 12, () => { put(S, 'p0', MAP.beacon); put(S, 'p1', MAP.packs[0]); });
  const pack = [...S.foes.values()].filter((f) => f.group === 'p0');
  assert.ok(pack.length && pack.every((f) => f.target === 'p1'));
  assert.ok(E.some((e) => e.e === 'haz'));
});

test('they find their way round the buildings', () => {
  const S = make(); put(S, 'p0', { x: -88, z: -67 }); run(S, 0.1); S.foes.clear(); for (const o of [...S.keys, ...S.packs, ...S.caches]) o.up = true; S.spawnT = 1e9;
  const f = S.pressure('shadling', 60, 75); assert.ok(f);
  run(S, 45, () => put(S, 'p0', { x: -88, z: -67 }));
  assert.ok(Math.hypot(f.x + 88, f.z + 67) < 12, `${f.x}, ${f.z}`);
});

test('time: a freeze stops one, a slow one is slow, a mark makes it hurt more', () => {
  const S = make(); put(S, 'p0', { x: 80, z: -12 }); run(S, 2);
  const [a, b] = [...S.foes.values()];
  S.claim('p0', { t: 'art', k: 'counter', f: a.id }); const x = a.x; run(S, 1); assert.ok(a.frozen > 0); assert.equal(a.x, x);
  S.players.get('p0').cls = 'sniper'; S.claim('p0', { t: 'art', k: 'mark', f: b.id }); assert.ok(b.mark > 0);
  b.hp = b.max = 1e5; S.claim('p0', { t: 'hit', f: b.id, d: 100, m: 'h' }); assert.ok(b.max - b.hp > 140);
});

test('what a guest is sent says the same as the host has', () => {
  const S = make(2), R = new Replica({ map: MAP, mission: MISSION['shibuya-breach'] });
  put(S, 'p0', MAP.packs[0]);
  let size = 0;
  for (let i = 0; i < 200; i++) { S.step(0.05); if (i % 2) { const s = JSON.stringify(S.pack()); size = Math.max(size, s.length); R.take(JSON.parse(s)); } R.step(0.05); }
  assert.equal(R.foes.size, S.foes.size); assert.equal(R.phase, S.phase);
  for (const f of S.foes.values()) { const g = R.foes.get(f.id); assert.equal(g.type, f.type); assert.ok(Math.hypot(g.x - f.x, g.z - f.z) < 3, `${g.x - f.x}`); }
  assert.ok(size < 6000, `${size} bytes`);
});

test('a guest has the others on the street, not at the height nought', () => {
  const S = make(2), R = new Replica({ map: MAP, mission: MISSION['shibuya-breach'] }); for (let i = 0; i < 6; i++) { S.step(0.05); R.take(JSON.parse(JSON.stringify(S.pack()))); R.step(0.05); }
  assert.ok(R.players.size); for (const p of R.players.values()) assert.ok(Math.abs(heightOf(p, false, () => 22) - 22) < 1); assert.equal(heightOf({ y: 5, h: 1 }, true, () => 22), 5);
});
