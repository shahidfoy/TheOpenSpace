import test from 'node:test';
import assert from 'node:assert/strict';
import { MissionSim, RULES } from '../src/sim/mission/sim.js';
import { makeFoe } from '../src/sim/mission/foes.js';
import { raiseWards } from '../src/sim/mission/stages.js';
import { rollUnlocks } from '../src/sim/mission/rolls.js';
import { decide, freshMind } from '../src/sim/mission/botMind.js';
import { inBlow } from '../src/sim/mission/shapes.js';
import { rng } from '../src/sim/mission/rng.js';
import { Replica } from '../src/sim/mission/replica.js';
import { heightOf } from '../src/sim/together.js';
import { MAP } from '../src/data/missions/shibuya.js';
import { MISSIONS, MISSION } from '../src/data/missions.js';
import { RYFTS } from '../src/data/ryfts.js';
import { UNLOCK, UNLOCKS, MATERIALS, TIERS, RELICS } from '../src/data/loot.js';

const make = (n = 1, o = {}) => { const S = new MissionSim({ map: MAP, mission: MISSION['shibuya-breach'], seed: 7, ...o }); for (let i = 0; i < n; i++) S.addPlayer(`p${i}`, { name: `P${i}` }); return S; };
const run = (S, secs, each = null) => { const all = []; for (let t = 0; t < secs && !S.over; t += 0.05) { each?.(t); S.step(0.05); all.push(...S.drain()); } return all; };
const put = (S, id, o) => { const p = S.players.get(id); p.x = o.x; p.z = o.z; p.h = 0; p.seen = S.t; };
const slay = (S, id = 'p0', want = () => true) => { for (const f of [...S.foes.values()]) if (f.st !== 'dead' && want(f)) { put(S, id, f); for (let i = 0; i < 400 && f.st !== 'dead'; i++) { S.players.get(id).budget = 2400; S.claim(id, { t: 'hit', f: f.id, d: 200, m: 'h' }); } } };
const hold = (S, id, thing, secs = 4) => { const all = []; for (let t = 0; t < secs; t += 0.05) { S.claim(id, { t: 'use', id: thing, on: true }); S.step(0.05); all.push(...S.drain()); } return all; };

// plays it to the choice, honestly but for walking
function toChoice(S, ids = ['p0']) {
  const M = S.map, me = ids[0];
  for (const stage of S.stages) {
    assert.equal(S.phase, stage, S.mission.id);
    if (stage === 'keys') for (const k of M.keys) { put(S, me, k); run(S, 1); slay(S, me); put(S, me, k); hold(S, me, k.id, 2); assert.ok(S.keys.find((q) => q.id === k.id).got, k.id); }
    if (stage === 'hunt') { put(S, me, M.hunt[0]); run(S, 2.5); slay(S, me); }
    if (stage === 'anchors') for (const a of M.anchors) { put(S, me, a); hold(S, me, a.id, 1.3); for (let t = 0; t < 90 && S.anchors.find((q) => q.id === a.id).k < 1; t += 0.5) { run(S, 0.5); if (S.phase === 'anchors') slay(S, me); put(S, me, a); } }
    if (stage === 'gates') for (const g of M.gates) { put(S, me, g); run(S, 0.1); }
    if (stage === 'siege') for (let t = 0; t < 240 && S.phase === 'siege'; t += 0.5) { put(S, me, M.siege); run(S, 0.5); if (S.phase === 'siege') slay(S, me); }
    // (a god is hit, hides behind its wards, and is hit again when they are gone)
    if (stage === 'god') { put(S, me, M.core); run(S, 6); for (let i = 0; i < 60 && S.phase === 'god'; i++) { slay(S, me, (f) => f.T.rank === 'ward'); run(S, 0.1); const f = S.foes.get(S.bossId); put(S, me, f); for (let n = 0; n < 200 && f.st !== 'dead' && !f.shield; n++) { S.players.get(me).budget = 2400; S.claim(me, { t: 'hit', f: f.id, d: 200, m: 'h' }); } } }
  }
  assert.equal(S.phase, 'choice');
}

test('every place of every map can be stood on, and reached from the start', async () => {
  for (const m of MISSIONS) {
    const M = await m.load(), S = new MissionSim({ map: M, mission: m, seed: 3 }), G = S.grid, F = G.field(M.start.x, M.start.z);
    for (const o of [M.start, M.core, M.beacon, M.siege, ...(M.hunt || []), ...(M.gates || []), ...M.keys, ...M.anchors, ...M.caches, ...M.packs].filter(Boolean)) assert.ok(G.open(o.x, o.z) && F[G.idx(o.x, o.z)] >= 0, `${m.id}: ${o.id || 'place'} at ${o.x}, ${o.z} (nearest: ${JSON.stringify(G.snap(o.x, o.z))})`);
    for (const t of [...M.packs.flatMap((p) => p.of), ...M.keys.flatMap((k) => k.guard), ...M.caches.flatMap((c) => c.guard || []), ...(M.siege?.waves.flat() || []), ...M.foes.common, ...M.foes.elite]) assert.ok(t === 'alpha' || RYFTS[t], `${m.id}: ${t}`);
    assert.equal(M.boss || M.god, m.boss); assert.equal(!!M.god, !!m.god); for (const f of [...m.foes, m.boss]) assert.ok(RYFTS[f], f);
  }
});

test('every mission can be played from its start to the skiff, its boss or god and all', async () => {
  for (const m of MISSIONS) for (const mates of [0, 3]) {
    const M = await m.load(), S = new MissionSim({ map: M, mission: m, seed: 11 }); S.addPlayer('p0', { name: 'P0' }); for (let i = 0; i < mates; i++) S.addPlayer(`b${i}`, { bot: true });
    toChoice(S);
    if (!m.god) { put(S, 'p0', M.core); hold(S, 'p0', 'core', 3); assert.equal(S.phase, 'boss', m.id); run(S, 3); slay(S); }
    assert.ok(S.bossDone && S.phase === 'choice', m.id);
    run(S, 1); for (const d of [...S.drops.values()]) { put(S, 'p0', d); run(S, 0.1); } // (over what fell)
    const h = S.caches.find((c) => c.after); assert.ok(h && !h.hid && h.up, m.id); put(S, 'p0', h); hold(S, 'p0', h.id, 3); assert.ok(h.open, `${m.id} ${JSON.stringify(h)} ${JSON.stringify(S.players.get('p0').using)} ${S.players.get('p0').down} ${S.phase}`);
    put(S, 'p0', M.beacon); hold(S, 'p0', 'beacon', 2); assert.equal(S.phase, 'extract', m.id);
    const E = run(S, RULES.callT + RULES.leaveT + 3, () => put(S, 'p0', M.beacon)), r = E.find((e) => e.e === 'result').r;
    assert.ok(r.out && S.phase === 'won', m.id); if (m.god) assert.ok(r.kept.sigil >= 1 && r.god);
  }
});

test('a god behind its wards cannot be hurt, and can once they are broken', () => {
  const S = make(); put(S, 'p0', MAP.packs[0]); const g = S.grid.snap(0, 30), f = makeFoe(S, 'chronarch', g.x, g.z, { awake: true }); f.st = 'chase'; raiseWards(S, f); assert.ok(f.shield);
  put(S, 'p0', f); const was = f.hp; S.claim('p0', { t: 'hit', f: f.id, d: 400, m: 'h' }); assert.ok(was - f.hp < 20, `${was - f.hp}`);
  const R = new Replica({ map: MAP, mission: MISSION['shibuya-breach'] }); R.take(JSON.parse(JSON.stringify(S.pack()))); assert.ok(R.foes.get(f.id).shield);
  for (const w of [...S.foes.values()].filter((q) => q.T.rank === 'ward')) { put(S, 'p0', w); for (let i = 0; i < 9 && w.st !== 'dead'; i++) S.claim('p0', { t: 'hit', f: w.id, d: 200, m: 'h' }); }
  assert.ok(!f.shield); put(S, 'p0', f); S.players.get('p0').budget = 2400; const now = f.hp; S.claim('p0', { t: 'hit', f: f.id, d: 400, m: 'h' }); assert.ok(now - f.hp > 200);
});

test('a Bastion is hurt from behind, hardly from before; a Ticker takes its own with it; a Weaver puts them right', () => {
  const S = make(), at = S.grid.snap(0, 0), foe = (t, dx = 0) => { const f = makeFoe(S, t, at.x + dx, at.z, { awake: true }); f.st = 'chase'; f.cd = 99; return f; };
  const b = foe('bastion'); b.yaw = 0; const p = S.players.get('p0'), hit = (z) => { p.x = b.x; p.z = b.z + z; const h = b.hp; S.claim('p0', { t: 'hit', f: b.id, d: 100, m: '' }); return h - b.hp; };
  assert.ok(hit(2) < 20 && hit(-2) >= 100); S.foes.clear();
  const t = foe('ticker'), v = foe('shadling', 1.5); t.atk = t.T.attacks[0]; t.st = 'act'; t.t = 0; p.x = at.x + 60; for (let i = 0; i < 12; i++) S.step(0.05); assert.equal(t.st, 'dead'); assert.equal(v.st, 'dead'); S.foes.clear();
  const w = foe('weaver'), a = foe('stalker', 3); a.hp = 50; w.atk = w.T.attacks[0]; w.st = 'wind'; w.t = 99; S.step(0.05); assert.ok(a.hp > 100);
});

test('what belongs to one of the great ones falls from it alone, and seldom', () => {
  const R = rng(5), N = 4000, seen = {}; for (let i = 0; i < N; i++) for (const id of rollUnlocks('boss', R, 1, 'tidemaw')) seen[id] = (seen[id] || 0) + 1;
  for (const id in seen) assert.ok(!UNLOCK[id].from || UNLOCK[id].from === 'tidemaw', id);
  const own = UNLOCKS.filter((u) => u.from === 'tidemaw').reduce((n, u) => n + (seen[u.id] || 0), 0) / N; assert.ok(own > 0.12 && own < 0.2, `${own}`);
  for (const u of UNLOCKS) if (u.from) assert.ok(RYFTS[u.from], u.from); for (const u of UNLOCKS) if (u.arm || u.part) assert.equal(u.price, null);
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

test('a medium: mends the others, slows what stands on the seal, and a paper double draws them off', () => {
  const S = make(3), q = () => S.drain(); S.players.get('p0').cls = 'medium'; for (const o of [...S.keys, ...S.packs, ...S.caches]) o.up = true; S.foes.clear(); S.spawnT = 1e9;
  const at = { x: 80, z: -12 }; put(S, 'p0', at); put(S, 'p1', { x: 84, z: -12 }); put(S, 'p2', { x: 20, z: -12 }); q();
  S.claim('p0', { t: 'art', k: 'mend' }); assert.deepEqual(q().filter((e) => e.e === 'heal').map((e) => e.p), ['p1']);
  // (what a cut gives is little, and runs out; from any other class nothing)
  S.players.get('p1').hp = 20; let n = 0; for (let i = 0; i < 99; i++) { S.claim('p0', { t: 'give', n: 6 }); n += q().filter((e) => e.e === 'heal').reduce((a, e) => a + e.n, 0); } assert.ok(n > 0 && n <= 40, `${n}`);
  S.claim('p1', { t: 'give', n: 6 }); assert.equal(q().filter((e) => e.e === 'heal').length, 0);
  const f = makeFoe(S, 'shadling', at.x + 6, at.z); S.foes.set(f.id, f); f.hp = f.max = 1e5; f.st = 'idle'; f.awake = true;
  const was = S.timeAt(f.x, f.z); S.claim('p0', { t: 'art', k: 'seal', x: f.x, z: f.z }); assert.ok(S.timeAt(f.x, f.z) < was * 0.5); assert.equal(S.timeAt(f.x + 12, f.z), was);
  S.claim('p0', { t: 'hit', f: f.id, d: 9, m: 's' }); assert.ok(f.slowT > 0);
  S.claim('p0', { t: 'art', k: 'decoy', x: at.x, z: at.z }); put(S, 'p0', { x: at.x - 3, z: at.z }); run(S, 0.3, () => { for (const p of ['p0', 'p1', 'p2']) S.players.get(p).seen = S.t; }); assert.equal(f.target, 'd:p0');
  run(S, 7); assert.equal(S.decoys.size + S.seals.length, 0); assert.ok(f.target !== 'd:p0');
});
test('the paper shrine: whoever is down in it gets up, once in a while and only for a medium', () => {
  const S = make(2); put(S, 'p0', { x: 80, z: -12 }); put(S, 'p1', { x: 83, z: -12 }); const b = S.players.get('p1'); S.claim('p1', { t: 'down' }); assert.ok(b.down);
  S.claim('p0', { t: 'art', k: 'shrine' }); assert.ok(b.down); S.players.get('p0').cls = 'medium'; S.claim('p0', { t: 'art', k: 'shrine' }); assert.ok(!b.down);
  S.claim('p1', { t: 'down' }); S.claim('p0', { t: 'art', k: 'shrine' }); assert.ok(b.down);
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

test('a Keepsake sits still until you are near it, or until somebody hits it', () => {
  const S = make(); for (const o of [...S.keys, ...S.packs, ...S.caches]) o.up = true; S.foes.clear(); S.spawnT = 1e9; const at = { x: 0, z: 12 };
  const near = (d) => { S.foes.clear(); const f = makeFoe(S, 'mimic', at.x + d, at.z); S.foes.set(f.id, f); for (let i = 0; i < 60; i++) { put(S, 'p0', at); S.step(0.05); } return f; };
  const f = near(10); assert.ok(!f.awake && f.st === 'idle' && Math.hypot(f.x - at.x - 10, f.z - at.z) < 0.1, f.st);
  S.players.get('p0').budget = 2400; put(S, 'p0', { x: f.x - 2, z: f.z }); S.claim('p0', { t: 'hit', f: f.id, d: 20, m: '' }); S.step(0.05); assert.ok(f.awake);
  assert.ok(near(3.5).awake);
});

// ---------------- AI teammates. A body for the mind, as plain as can be: a point that runs, hits what it is near and is hit where a blow lands
const CAN = { gun: false, ult: false, rage: false, raging: false, dash: true, arts: [], busy: false };
function bodies(S) {
  const R = rng(5), M = new Map(), haz = [], seen = { hits: 0, hurt: 0, missed: 0 };
  return { seen, M, step(dt, E) {
    for (const e of E) if (e.e === 'haz') haz.push({ ...e, t: 0, done: false }); else if (e.e === 'nohaz') for (const h of haz) if (h.f === e.f) h.done = true;
    for (const h of haz) { if (h.done) continue; h.t += dt; if (h.t < h.T) continue; h.done = true; if (h.k === 'ring' || h.k === 'beam') continue; for (const [id, B] of M) { const p = S.players.get(id); if (!S.up(p) || !inBlow(h, p.x, p.z)) continue; if (B.dodge > 0 || B.guard) { seen.missed++; continue; } seen.hurt++; B.hp -= h.dmg * 0.6; if (B.hp <= 0) { B.hp = 0; S.claim(id, { t: 'down' }); } } }
    for (const p of S.players.values()) {
      if (!p.bot || p.gone) continue; let B = M.get(p.id); if (!B) M.set(p.id, (B = { mind: freshMind(M.size, R), hp: 100, cd: 0, dodge: 0 })); if (p.down) { B.hp = 0; continue; } if (B.hp <= 0) B.hp = p.hp;
      const I = decide(S, p, B.mind, haz, CAN, dt); B.I = I; B.dodge = Math.max(0, B.dodge - dt); if (I.dodge) B.dodge = 0.3; B.guard = I.guard;
      let x = p.x, z = p.z; if (I.warp) { x = I.warp.x; z = I.warp.z; p.moved = 3; } else { const v = (B.dodge ? 16 : I.run ? 10 : 6) * dt; x += I.x * v; z += I.z * v; if (!S.grid.open(x, z)) { x = p.x; z = p.z; } }
      S.claim(p.id, { t: 'me', x, z, h: 0, yaw: 0, hp: B.hp }); S.claim(p.id, { t: 'use', id: I.use, on: !!I.use });
      if (I.attack && (B.cd -= dt) <= 0) { B.cd = 0.4; seen.hits++; S.claim(p.id, { t: 'hit', f: I.foe, d: 9, m: 'h' }); }
    } } };
}
const withAI = (S, n = 2, cls = ['sniper', 'medium', 'duelist']) => { for (let i = 0; i < n; i++) S.addPlayer(`b${i + 1}`, { name: `B${i + 1}`, cls: cls[i], char: 'rachael', bot: true }); return bodies(S); };
const live = (S, B, secs, each = null) => { const all = []; for (let t = 0; t < secs && !S.over; t += 0.05) { each?.(t); S.step(0.05); const E = S.drain(); all.push(...E); B.step(0.05, E); } return all; };

test('AI teammates walk with you, and come round another way when you are far off', () => {
  const S = make(1), B = withAI(S, 3); live(S, B, 3); const k = S.map.keys[0]; put(S, 'p0', k); S.foes.clear(); live(S, B, 25, () => { S.foes.clear(); });
  for (const p of S.players.values()) if (p.bot) assert.ok(Math.hypot(p.x - k.x, p.z - k.z) < 9, `${p.id} is ${Math.hypot(p.x - k.x, p.z - k.z).toFixed(1)} m off`);
});
test('AI teammates fight on their own, and get out of the way of most blows', () => {
  const S = make(1), B = withAI(S, 2); put(S, 'p0', S.map.keys[0]); live(S, B, 2); for (let i = 0; i < 6; i++) S.pressure(S.common(), 8, 16); const E = live(S, B, 40), kills = E.filter((e) => e.e === 'kill').length;
  assert.ok(kills >= 4, `${kills} kills`); assert.ok(B.seen.hits > 20); assert.equal(S.players.get('p0').stats.kills, 0);
});
test('AI teammates help you up, and each other; one left there gets up by itself', () => {
  const S = make(1), B = withAI(S, 2); live(S, B, 2, () => S.foes.clear()); S.claim('p0', { t: 'down' }); const E = live(S, B, 12, () => S.foes.clear());
  assert.ok(E.some((e) => e.e === 'up' && e.p === 'p0' && e.how === 'revive')); S.claim('b1', { t: 'down' }); live(S, B, 12, () => S.foes.clear()); assert.ok(S.up(S.players.get('b1')));
  const T = make(1); T.addPlayer('b1', { bot: true }); T.claim('b1', { t: 'down' }); run(T, RULES.botUpT + 1, () => T.foes.clear()); assert.ok(T.up(T.players.get('b1')));
});
test('alone with a squad: all of you down is not the end while there are lifts, and the lift brings the squad', () => {
  const S = make(1); withAI(S, 2); for (const id of ['p0', 'b1', 'b2']) S.claim(id, { t: 'down' }); run(S, 5); assert.ok(!S.over); S.claim('p0', { t: 'recall' }); assert.ok([...S.players.values()].every((p) => S.up(p))); assert.equal(S.recalls, RULES.recalls - 1);
  S.recalls = 0; for (const id of ['p0', 'b1', 'b2']) S.claim(id, { t: 'down' }); const E = run(S, 50); assert.ok(E.some((e) => e.e === 'result' && e.r.how === 'lost'));
});
test('you change places with a teammate: bodies stay, what you found stays yours', () => {
  const S = make(1); withAI(S, 1); const p = S.players.get('p0'), b = S.players.get('b1'); put(S, 'p0', { x: 0, z: 0 }); put(S, 'b1', { x: 9, z: 3 }); p.hp = 20; b.hp = 90; p.haul.crystal = 4; p.stats.kills = 7; p.cls = 'duelist';
  const f = makeFoe(S, 'skitter' in RYFTS ? 'skitter' : Object.keys(RYFTS).find((k) => RYFTS[k].rank === 'common'), 4, 0, { awake: true }); f.target = 'p0'; f.threat = { p0: 5 };
  assert.ok(S.swap('p0', 'b1')); assert.deepEqual([p.x, p.z, p.hp, p.cls, b.x, b.hp, b.cls], [9, 3, 90, 'sniper', 0, 20, 'duelist']); assert.equal(p.haul.crystal, 4); assert.equal(p.stats.kills, 7); assert.equal(f.target, 'b1'); assert.equal(f.threat.b1, 5); assert.ok(!p.bot && b.bot);
  S.claim('b1', { t: 'down' }); assert.ok(!S.swap('p0', 'zz'));
});
test('everybody who comes along, friend or AI, brings more Ryfts and harder ones; alone it is as it always was', () => {
  const with_ = (players, bots) => { const S = make(players); for (let i = 0; i < bots; i++) S.addPlayer(`b${i}`, { bot: true }); return S; }, hp = (S, t) => makeFoe(S, t, 0, 30).max;
  let was = with_(1, 0); assert.equal(was.count(), 1); assert.equal(hp(was, 'riftborn'), RYFTS.riftborn.hp); assert.equal(was.cap(), 8);
  for (let n = 1; n < 4; n++) { const S = with_(1, n); assert.ok(S.cap() > was.cap() && S.count() >= was.count() && S.count() > 1, `${n}`); for (const t of ['riftborn', 'ravager', 'stalker']) assert.ok(hp(S, t) > hp(was, t), `${n} ${t}`); was = S; }
  was = with_(1, 0); assert.equal(hp(was, 'shadling'), RYFTS.shadling.hp);
  for (let n = 2; n < 5; n++) { const S = with_(n, 0); assert.equal(S.count(), n); assert.ok(S.cap() > was.cap() && S.cap() > with_(1, n - 1).cap(), `${n}`); for (const t of ['riftborn', 'ravager', 'stalker', 'shadling']) assert.ok(hp(S, t) > hp(was, t), `${n} ${t}`); was = S; }
});
test('a boss strikes oftener the more of you there are, a small one does not', () => {
  const cd = (players, type) => { const S = make(players), f = makeFoe(S, type, 0, 30, { awake: true }), a = f.T.attacks[0]; for (const o of [...S.keys, ...S.packs, ...S.caches]) o.up = true; S.spawnT = 1e9; f.st = 'act'; f.atk = a; f.t = 9; S.R = Object.assign(() => 0.5, { pick: (L) => L[0] }); S.step(0.05); return f.cd; };
  assert.ok(cd(4, 'riftborn') < cd(2, 'riftborn') && cd(2, 'riftborn') < cd(1, 'riftborn')); assert.equal(cd(4, 'shadling'), cd(1, 'shadling'));
});
test('a Ryft goes for you sooner than for an AI teammate who is a little nearer, and for the teammate when you are far off', () => {
  const aim = (you, mate) => { const S = make(1); S.addPlayer('b1', { bot: true }); for (const o of [...S.keys, ...S.packs, ...S.caches]) o.up = true; S.spawnT = 1e9; const at = S.grid.snap(0, 12), f = makeFoe(S, 'shadling', at.x, at.z, { awake: true }); S.claim('b1', { t: 'me', in: 0 }); const b = S.players.get('b1'), p = S.players.get('p0'); p.x = at.x + you; p.z = b.z = at.z; b.x = at.x - mate; S.step(0.05); return f.target; };
  assert.equal(aim(9, 5), 'p0'); assert.equal(aim(25, 5), 'b1');
});
test('AI teammates beside you hardly hurry an anchor; one alone in the ring still holds it', () => {
  const k = (you, bots) => { const S = make(1); for (let i = 0; i < bots; i++) S.addPlayer(`b${i}`, { bot: true }); S.phase = 'anchors'; const a = S.anchors[0]; a.on = true; for (const p of S.players.values()) { const near = p.bot || you; p.x = a.x + (near ? 0 : 40); p.z = a.z; } S.stepAnchors(1); return a.k; };
  assert.ok(k(true, 3) > 0 && k(true, 3) <= k(true, 0) * 1.1); assert.ok(k(false, 1) > 0); assert.equal(k(false, 0), 0);
});
test('AI teammates find nothing and keep nobody waiting at the skiff', () => {
  const S = make(1); withAI(S, 2); S.addPlayer('b3', { bot: true });
  toChoice(S, ['p0']); put(S, 'p0', S.map.beacon); hold(S, 'p0', 'beacon', 3); const E = run(S, RULES.callT + 30, () => { S.foes.clear(); put(S, 'p0', S.map.beacon); }), r = E.filter((e) => e.e === 'result');
  assert.equal(r.length, 1); assert.equal(r[0].r.how, 'won'); assert.equal(r[0].r.team, 1); assert.equal(r[0].r.ai, 3);
});

test('an AI teammate does not let go of somebody for a small blow, but does for a great one', () => {
  for (const [dmg, stays] of [[14, true], [60, false]]) {
    const S = make(1); withAI(S, 1); const p = S.players.get('b1'), me = S.players.get('p0'), m = freshMind(0, () => 0.3); for (const q of S.players.values()) if (q.bot && q !== p) q.gone = true;
    p.x = me.x + 0.8; p.z = me.z; p.hp = 100; me.down = true; me.hp = 0; me.bleed = 30; m.help = me; m.t = 9; p.using = 'rev:p0';
    const h = { id: 1, k: 'circle', x: p.x, z: p.z, r: 3, tell: 'red', dmg, t: 0.5, T: 0.9 };
    const I = decide(S, p, m, [h], { arts: [], dash: true }, 1 / 60); assert.equal(I.use === 'rev:p0', stays, String(dmg));
  }
});
