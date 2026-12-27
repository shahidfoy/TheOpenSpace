import test from 'node:test';
import assert from 'node:assert/strict';
import { Trains } from '../src/render/osm/trains.js';

// a train of 8 cars (160 m) running in to the last station of a line: 180 m of track, the platform's middle at 132 m
const start = (more) => {
  const T = { P: Array.from({ length: 19 }, (_, i) => ({ x: 0, z: i * 10, s: i * 10 })) }, t = { mesh: {} }, stop = { s: 132, st: { en: 'Last' }, t };
  const N = Object.assign(new Trains({}), { findNext: () => null, lineEnds: () => true, reverse: (R) => { R.turned = true; } }, more);
  const R = { T, t, s: 20, dir: 1, v: 15, vmax: 19, total: 160, legs: [{ t, T, dir: 1, sIn: 0 }], stops: [stop], dwell: 0, nextT: 0, hold: 0, haz: Infinity, blockT: 1 };
  return { N, R, stop };
};
test('a long train stops at the end of the track, calls there and turns back', () => {
  const { N, R, stop } = start(); let far = 0, called = false;
  for (let i = 0; i < 4000 && !R.turned; i++) { N.run(R, 0.05); far = Math.max(far, R.s); called ||= R.atStop === stop; }
  assert.ok(far <= 179.5, `it went to ${far}`); assert.ok(far > 177); assert.ok(called, 'its doors open'); assert.ok(R.turned);
});
test('where the map only is not loaded yet it waits there, and does not call', () => {
  const { N, R } = start({ lineEnds: () => false });
  for (let i = 0; i < 2000; i++) { N.run(R, 0.05); assert.ok(!R.atStop && R.s <= 179.5); }
});
