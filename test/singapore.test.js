// Marina Bay: what you walk on joins up, and every landmark there has its model
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MARINA_BAY } from '../src/data/marinaBay.js';
import { LANDMARKS_SINGAPORE, inside } from '../src/data/landmarksSingapore.js';
import { LANDMARKS } from '../src/data/landmarks.js';
import { ACTIVITIES } from '../src/data/activities.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('the Skyway runs from one tree ring to the other, without a gap', () => {
  const { line, rings, width } = MARINA_BAY.grove.skyway;
  for (const [end, ring] of [[line[0], rings[0]], [line.at(-1), rings[1]]]) assert.ok(Math.abs(dist(end, ring) - ring[2]) < width / 2, `${end} to the ring at ${ring}`);
  for (let i = 1; i < line.length; i++) assert.ok(dist(line[i], line[i - 1]) < 15);
});

test('the museum has ten petals, 36 degrees apart, the tallest 62 m', () => {
  const P = MARINA_BAY.artscience.petals, A = P.map(([a]) => (a + 360) % 360).sort((a, b) => a - b);
  assert.equal(P.length, 10);
  A.forEach((a, i) => assert.equal((A[(i + 1) % 10] - a + 360) % 360, 36));
  assert.equal(Math.max(...P.map(([, h]) => h)), 62);
});

test('you get off the Flyer outside its terminal', () => {
  const { gate, terminal } = MARINA_BAY.flyer;
  assert.ok(!inside(terminal, gate[0], gate[1]));
});

test('every landmark of the bay is in the list and in the model file', () => {
  const glb = fs.readFileSync(new URL('../public/models/landmarks_singapore.glb', import.meta.url)), head = glb.subarray(20, 20 + glb.readUInt32LE(12)).toString();
  for (const L of LANDMARKS_SINGAPORE) { assert.ok(LANDMARKS.includes(L), L.id); assert.ok(head.includes(`"${L.id}`) || head.includes(`asset_${L.id}`), `no model: ${L.id}`); }
  for (const id of ['flyer_wheel', 'flyer_cables', 'flyer_cab']) assert.ok(head.includes(id), id);
});

test('the Flyer and the gardens can be picked as places to go', () => {
  for (const id of ['sg-flyer', 'sg-gardens']) assert.ok(ACTIVITIES.some((a) => a.id === id), id);
});
