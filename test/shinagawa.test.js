import test from 'node:test';
import assert from 'node:assert/strict';
import { BEND, DECK, END, HALF, HALL, HIGH, ISLES, LOW, MACHINES, SHINAGAWA, STEPS, WEST, YARD, at, floorY, inOutline, sAt, soffit } from '../src/data/shinagawa.js';

test('the passage runs on without a break, round its bend too', () => {
  for (const o of [-HALF, 0, HALF, HALL.o]) for (let s = 0; s < END; s += 0.5) { const [a, b] = at(s, o), [c, d] = at(s + 0.5, o), l = Math.hypot(c - a, d - b); assert.ok(l > 0.1 && l < 1.2, `${s} ${o} ${l}`); }
  for (const s of [10, BEND - 3, BEND + 3, 300]) assert.ok(Math.abs(sAt(at(s)[0]) - s) < 0.01);
});
test('its floor: level with the street, up four steps, then a slope you can walk', () => {
  assert.equal(floorY(0), WEST); assert.equal(floorY(STEPS[1]), HIGH); assert.equal(floorY(DECK.to), LOW);
  const seen = new Set(); for (let s = STEPS[0]; s < STEPS[1]; s += 0.01) seen.add(floorY(s).toFixed(3)); assert.equal(seen.size, 4);
  for (let s = STEPS[1]; s < END - 1; s++) { const d = floorY(s) - floorY(s + 1); assert.ok(d >= 0 && d < 0.035); }
});
test('the overhead wires keep under it, and only there', () => {
  assert.equal(soffit(0, 120), Infinity); assert.equal(soffit(0, -40), Infinity); const [e, n] = at(120, 10); assert.ok(soffit(e, n) < floorY(120)); assert.ok(soffit(e, n) > 12);
});
test('what is cleared is the yard, not the towers east of it nor the street west of it', () => {
  assert.ok(inOutline(YARD, 0, 0)); assert.ok(!inOutline(YARD, ...SHINAGAWA.raise.at)); assert.ok(!inOutline(YARD, -135, 0)); assert.ok(!inOutline(YARD, 179, -73));
});
test('the platforms do not overlap, and the machines stand along the walls of the hall', () => {
  ISLES.forEach((I, i) => { assert.ok(I.e > I.w + 9); if (i) assert.ok(I.w >= ISLES[i - 1].e); }); for (const [s] of MACHINES) assert.ok(s > HALL.from && s < HALL.to);
});
test('no column stands before a machine', () => {
  for (const [s] of MACHINES) for (let c = HALL.from + 4; c < HALL.to; c += 8) assert.ok(Math.abs(c - s) > 1, `${s}`);
});
