import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Nav } from '../src/sim/roam.js';
import { FoxMind } from '../src/sim/foxMind.js';
import { PetMind } from '../src/sim/petMind.js';
import { School } from '../src/sim/koi.js';
import { roomAt, levelAt, waterway } from '../src/render/eden/waterway.js';
import { C, RW, WALKS, at, columns, wet } from '../src/render/eden/grounds.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const t0 = performance.now(), nav = new Nav(columns(), { area: [C[0] - RW - 1, C[1] - RW - 1, C[0] + RW + 1, C[1] + RW + 1], water: (x, z) => (roomAt(x, z) > 0 ? levelAt(x, z) : null), start: [-26, 0, 1] }), made = performance.now() - t0;
test('the map of the Garden joins every part that can be walked to', () => {
  console.log(`map: ${nav.n} places, ${nav.land.length} on dry land, ${made.toFixed(0)} ms`);
  for (const [n, r, a, y] of WALKS) { if (n === 'lagoon') continue; const [x, z] = at(r, a), i = nav.near(x, y, z, nav.dry, 1.5); assert.ok(i >= 0 && Math.abs(nav.y[i] - y) < 0.5, `${n} cannot be reached`); }
  const w = nav.route({ x: -26, y: 0, z: 1 }, { x: at(14, 52)[0], y: -4, z: at(14, 52)[1] }); assert.ok(w && w.length > 2); let was = { x: -26, y: 0, z: 1 }; for (const p of w) { assert.ok(!wet(p.x, p.z) || wet(p.x, p.z).d < 0.2 || p.y > -3.9); was = p; } assert.ok(was.y < -3);
});
const live = (seed, minutes, each) => {
  const rnd = seeded(seed), way = waterway(24, rnd), school = new School(way.n, { ...way, rnd }), cats = [[-28.6, 1.6], [-24.2, -3]].map(([x, z]) => new PetMind([{ x, z, y: 0, ry: 0, acts: ['sit', 'watch'] }, { x: -25, z: 4.6, y: 0, ry: 1, acts: ['wash', 'sit'] }], { rnd }));
  const fox = new FoxMind([{ x: -26.2, z: 1, y: 0, ry: 0, acts: ['sit', 'sleep'] }], { rnd, nav, speed: 0.95, loyal: 1, koi: () => school.fish.map((fish) => ({ fish, y: levelAt(fish.x, fish.z) })), cats: () => cats });
  for (let i = 0; i < 60 * 60 * minutes; i++) { school.step(1 / 60); for (const c of cats) c.step(1 / 60); const b = { x: fox.x, z: fox.z, form: fox.form }; fox.step(1 / 60, null); each(fox, b, cats, i / 60); fox.news.length = 0; } return fox;
};
test('Ember roams, plays with the koi and the cats, and changes form by itself', () => {
  let chased = 0; // (some quarters of an hour go by without one: 1 in 10)
  for (const seed of [3, 77]) {
    const did = new Set(), places = new Set(); let turns = 0, over = 0, wetBody = 0, last = -99, met = 0;
    live(seed, 14, (f, b, cats, t) => {
      assert.ok(Number.isFinite(f.x + f.y + f.z + f.yaw)); assert.ok(Math.hypot(f.x - b.x, f.z - b.z) < 0.5, `leapt at ${t}`);
      if (f.doing) did.add(f.doing.is); if (f.doing?.is === 'chase') chased++; did.add(f.act); places.add(`${Math.round(f.x / 5)},${Math.round(f.z / 5)}`); if (f.doing?.at === 'run') met++;
      if (f.form !== b.form) { turns++; assert.ok(t - last > 8, 'changed twice in a hurry'); last = t; }
      if (f.wet) { over++; if (!f.form) wetBody++; }
      for (const c of cats) assert.ok(Number.isFinite(c.x + c.z) && Math.abs(c.y) < 0.6 && !nav.isWet(c.x, c.y, c.z));
    });
    for (const a of ['bank', 'tag', 'walk', 'play', 'watch', 'sit']) assert.ok(did.has(a), `${seed}: never did ${a} (${[...did]})`);
    assert.ok(turns >= 6, `turned ${turns} times`); assert.ok(places.size > 12, `kept to ${places.size} places`); assert.ok(over > 600, `on the water ${over}`); assert.ok(wetBody < 20, `stood in the water in its body for ${wetBody} frames`); /* (a paw at the water's edge as it climbs the bank is no harm) */ assert.ok(met > 600, `chased for ${met}`);
    console.log(`fox ${seed}: ${turns} changes, ${places.size} places, ${(over / 60).toFixed(0)} s on the water, ${(met / 60).toFixed(0)} s of chase`);
  }
  assert.ok(chased > 60, 'never went after the koi');
});
test('petting it can change it, and never always', () => {
  let n = 0; for (let s = 1; s <= 40; s++) { const f = new FoxMind([{ x: -26.2, z: 1, y: 0, ry: 0, acts: ['sit'] }], { rnd: seeded(s * 991), nav, loyal: 1 }); f.pet(); for (let i = 0; i < 180; i++) f.step(1 / 60, { x: -26, y: 0, z: 2 }); if (f.form) n++; } assert.ok(n > 12 && n < 36, `${n} of 40`);
});
