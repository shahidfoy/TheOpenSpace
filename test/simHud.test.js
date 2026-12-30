import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_PLACES, placeAt } from '../src/data/simPlaces.js';
import { Practice } from '../src/ui/simHud.js';

test('you arrive inside the place you picked', () => {
  for (const p of SIM_PLACES) assert.equal(placeAt(p.pos[0], p.pos[2])?.id, p.id, p.name);
  assert.equal(placeAt(150, 150), null);
});

test('a round of practice adds up, and a rest starts a new one', () => {
  const P = new Practice(); assert.equal(P.read(0).on, false);
  P.hit(10, 1); assert.equal(P.read(1).dps, 10); P.hit(10, 2); P.hit(20, 3);
  assert.deepEqual(P.read(3), { on: true, total: 40, hits: 3, dps: 20, best: 20 });
  assert.equal(P.read(10).on, false);
  P.hit(5, 10); assert.deepEqual(P.read(10), { on: true, total: 5, hits: 1, dps: 5, best: 20 });
  P.struck(); P.hit(7, 10.5); assert.equal(P.read(10.5).total, 7);
});
