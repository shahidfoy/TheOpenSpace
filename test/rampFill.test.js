// A ramp the finer ground, or a surveyed tunnel, laid lower than the map has it: its sides go down to the ground
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillRamps } from '../src/render/osm/rampFill.js';

const run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
// two points of deck (its top and the edge under it), at height h over a flat ground
const tile = (h, more = {}) => ({ rd: { drop: Float32Array.from([0, 0.9]), rise: Float32Array.from([h, h]), kind: Uint8Array.from([0, 4]), lines: [{ v0: 0, cls: 'motorway', riseY: Float32Array.from([h, h]), ...more }] }, pos: Float32Array.from([0, h + 0.12, 0, 0, h + 0.12 - 0.9, 0]) });

test('a low deck stands on solid sides, and is marked', () => {
  const { rd, pos } = tile(2.4), out = run(fillRamps(rd, pos, () => 0));
  assert.ok(pos[4] < 0, 'its edge reaches the ground');
  assert.equal(out[0], 1);
});
test('a viaduct stays open underneath', () => {
  const { rd, pos } = tile(5.5), was = pos[4];
  assert.equal(run(fillRamps(rd, pos, () => 0)), null);
  assert.equal(pos[4], was);
});
test("a street's bridge over a cutting, and a railway's, are left alone", () => {
  for (const more of [{ over: true }, { cls: 'rail' }]) { const { rd, pos } = tile(2.4, more), was = pos[4]; assert.equal(run(fillRamps(rd, pos, () => 0)), null); assert.equal(pos[4], was); }
});
