// EDEN'S ROOMS, the plain numbers behind them: finding a place by typing, the pond, the koi, the bench, the garage, a lap
import assert from 'node:assert/strict';
import { build, coords, find, fold, slip } from '../src/ui/navSearch.js';
import { NAV_PLACES } from '../src/data/navPlaces.js';
import { Ripples } from '../src/sim/ripples.js';
import { School } from '../src/sim/koi.js';
import { clearWay } from '../src/sim/petMind.js';
import { MIX_COUNT, REAGENTS, mixture } from '../src/data/reagents.js';
import { park } from '../src/data/vehicles.js';
import { Lap, lapTime } from '../src/sim/lap.js';

const seeded = (r = 7) => () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
{ // typing: accents, the start of a word, one slip, the name before the country, coordinates
  assert.equal(fold('São Paulo'), 'sao paulo'); assert.ok(slip('singapore', 'sinagpore')); assert.ok(!slip('rome', 'oslo'));
  const I = build([...NAV_PLACES, { name: 'Singapore', region: 'Marina Bay', lat: 1.2868, lon: 103.8545, rank: 5 }]), top = (q) => find(I, q)[0]?.item.name;
  assert.equal(top('singap'), 'Singapore'); assert.equal(top('sinagpore'), 'Singapore'); assert.equal(top('Tokyo'), 'Tokyo'); assert.equal(find(I, '').length, 0); assert.equal(find(I, 'qqqqzz').length, 0);
  assert.ok(find(I, 'japan').length > 5); assert.deepEqual(find(I, 'sing')[0].mark, [0, 4]);
  assert.deepEqual(coords('48.86, 2.35'), { lat: 48.86, lon: 2.35 }); assert.deepEqual(coords('33.9S 151.2E'), { lat: -33.9, lon: 151.2 }); assert.equal(coords('95, 10'), null); assert.equal(coords('tokyo'), null);
}
for (const p of NAV_PLACES) assert.ok(p.name && p.region && Math.abs(p.lat) < 86 && Math.abs(p.lon) <= 180, p.name);
{ // a push makes rings that travel, never blow up, and are gone in the end
  const R = new Ripples(-3, -3, 3, 3, (x, z) => Math.hypot(x, z) < 2.8), at = (x) => R.h[Math.floor(R.nz / 2) * R.nx + Math.floor(((x + 3) / 6) * R.nx)];
  assert.equal(R.step(0.016), false); R.push(0, 0, 0.5, 0.3); let far = 0; for (let i = 0; i < 90; i++) { R.step(1 / 60); far = Math.max(far, Math.abs(at(1.5))); } assert.ok(far > 1e-3, `${far}`);
  for (let i = 0; i < 60 * 8; i++) { if (i % 9 === 0 && i < 240) R.push(1, 1, 2, 0.4); R.step(1 / 60); } for (const h of R.h) assert.ok(Math.abs(h) <= 1); for (let i = 0; i < 60 * 8; i++) R.step(1 / 60); assert.ok(R.h.every((h) => h === 0));
}
{ // left in peace they dance in two rings, and leap; in the air or not they stay over the pond, and food ends the dance
  const room = (x, z) => 1 - Math.hypot(x / 5.15, z / 3.65), S = new School(12, { cx: 0, cz: 0, room, rnd: seeded() }); let danced = 0, leapt = 0, high = 0, out = 0, down = 0;
  for (let i = 0; i < 60 * 90; i++) { S.step(1 / 60); leapt += S.splash.length; for (const f of S.fish) { high = Math.max(high, f.h); if (f.h < 0) down++; if (room(f.x, f.z) <= 0) out++; } if (S.dancing === 1 && !danced && S.rest < -12) { danced = 1; const near = S.fish.filter((f, k) => !f.leap && Math.abs(Math.hypot(f.x, f.z) - (k % 2 ? 1.95 : 1.05)) < 0.6).length; assert.ok(near >= 8, `in their rings: ${near}`); } }
  assert.ok(danced && leapt > 1 && high > 0.5 && high < 1.2 && !out && !down, JSON.stringify({ danced, leapt, high, out, down }));
  S.rest = -5; S.throwFood(0.5, 0.5); S.step(1 / 60); assert.equal(S.dancing, 0);
}
{ // the koi keep to the water, come to food and eat it, and flee a wader
  const room = (x, z) => 1 - Math.hypot(x / 6, z / 4.5), S = new School(9, { cx: 0, cz: 0, room, rnd: seeded() }), inside = () => S.fish.every((f) => room(f.x, f.z) > 0);
  for (let i = 0; i < 1800; i++) { S.step(1 / 30); assert.ok(inside()); }
  S.step(-0.4); S.step(1 / 30);
  S.throwFood(1, 0.5); S.throwFood(1.4, 0.2); let n = 0; for (let i = 0; i < 900; i++) n += S.step(1 / 30).length; assert.equal(n, 2); assert.equal(S.throwFood(20, 0), 0, 'not on the bank');
  const f = S.fish[0], w = { x: f.x + 0.4, z: f.z, v: 1 }, d = Math.hypot(w.x - f.x, w.z - f.z); for (let i = 0; i < 45; i++) S.step(1 / 30, w); assert.ok(Math.hypot(w.x - f.x, w.z - f.z) > d); assert.ok(inside());
}
{ // a cat's way over the floor goes round what stands on it
  const B = [{ x0: 1, x1: 2, z0: -1, z1: 1, min: { x: 1, y: 0, z: -1 }, max: { x: 2, y: 1, z: 1 } }]; assert.ok(!clearWay(B, 0, 0, 3, 0)); assert.ok(clearWay(B, 0, 3, 3, 3));
}
{ // every pair of reagents makes something, the same either way round
  const K = Object.keys(REAGENTS); let n = 0; for (const a of K) for (const b of K) if (a < b) { n++; assert.ok(mixture(a, b)?.text, `${a} ${b}`); assert.equal(mixture(a, b), mixture(b, a)); } assert.equal(n, MIX_COUNT); assert.equal(mixture('moss', 'moss'), null);
}
{ // the garage: bikes on the stands, what you've picked first, nothing twice, nothing you don't own
  const bays = ['bike', 'car', 'car'], P = park(['sedan', 'bicycle', 'sports', 'suv'], { car: 'suv', bike: 'plane' }, bays); assert.deepEqual(P, ['bicycle', 'suv', 'sedan']); assert.deepEqual(park([], {}, bays), [null, null, null]);
}
{ // a lap counts once you've been all the way round, and not for driving back and forth over the line
  const L = new Lap(), go = (from, to, secs) => { let done = false; for (let i = 0; i <= secs * 10; i++) done = L.step(0.1, (((from + ((to - from) * i) / (secs * 10)) % 1) + 1) % 1, 20) || done; return done; };
  assert.equal(go(0.95, 1.05, 2), false); assert.equal(go(0.05, -0.05, 2), false); assert.equal(go(-0.05, 0.05, 2), false); assert.equal(go(0.05, 1.02, 60), true); assert.ok(Math.abs(L.last - 62) < 2.5, `${L.last}`); assert.equal(L.best, L.last); assert.equal(lapTime(62.5), '1:02.50');
  const S = new Lap(); let v = 0; for (let i = 0; i < 100; i++) { S.step(0.1, null, v); v = Math.min(30, v + 0.5); } assert.ok(Math.abs(S.to100 - 5.6) < 0.2, `${S.to100}`); for (; v > 0; v -= 1) S.step(0.1, null, v, true); S.step(0.1, null, 0, true); assert.ok(S.stop > 30 && S.stop < 55, `${S.stop}`);
}
console.log('edenRooms: ok');
