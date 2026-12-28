import test from 'node:test';
import assert from 'node:assert/strict';
import { near, pick, FAR } from '../src/audio/city.js';

test('a car is louder the nearer it is, and silent past the end of hearing', () => {
  let was = Infinity; for (let d = 0; d <= FAR; d += 3) { assert.ok(near(d) < was, `${d} m`); was = near(d); }
  assert.equal(near(FAR), 0); assert.equal(near(FAR * 3), 0);
});

test('the loudest cars are the ones played, and one is not swapped for another hardly louder', () => {
  const a = { car: 'a', g: 0.3 }, b = { car: 'b', g: 0.33 }, c = { car: 'c', g: 0.6 }, d = { car: 'd', g: 0.001 }, names = (L) => L.map((x) => x.car).sort().join('');
  assert.equal(names(pick([a, b, c, d], new Set(), 2)), 'bc');
  assert.equal(names(pick([a, b, c, d], new Set(['a']), 2)), 'ac');
  assert.equal(names(pick([a, b, c, d], new Set(), 9)), 'abc');       // (what can't be heard costs nothing)
  assert.equal(pick([], new Set(), 8).length, 0);
});
