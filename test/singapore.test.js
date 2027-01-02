// Marina Bay: what you walk on joins up, and every landmark there has its model
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MARINA_BAY } from '../src/data/marinaBay.js';
import { LANDMARKS_SINGAPORE, arcade, inside, resample } from '../src/data/landmarksSingapore.js';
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

test('the mall: a floor all along each arcade, a way in at both ends, and a roof of arcs over all three halls', () => {
  const at = (blocks, x, y, z) => blocks.filter(({ ring, lo, h }) => z > lo && z < h && inside(Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2], -ring[i * 2 + 1]]), x, y));
  const { arcades, halls } = MARINA_BAY.shoppes;
  for (const A of arcades) {
    const { blocks, rails } = arcade(A), W = resample(A.water, 60), I = resample(A.land, 60);
    for (let i = 1; i < 60; i++) {
      const x = W[i][0] + (I[i][0] - W[i][0]) * 0.56, y = W[i][1] + (I[i][1] - W[i][1]) * 0.56, F = A.floor[0] + ((A.floor[1] - A.floor[0]) * i) / 60;
      assert.ok(at(blocks, x, y, F - 0.3).length, `${A.name}: no floor at ${i}`);
      assert.equal(at(blocks, x, y, F + 1.2).length, 0, `${A.name}: blocked at ${i}`);
    }
    for (const e of [0, 60]) { const m = [(W[e][0] + I[e][0]) / 2, (W[e][1] + I[e][1]) / 2]; for (const [x, y, w, , h, lo] of rails) assert.ok(lo > 4 || h < 0 || dist([x, y], m) > w / 2 + 2.5, `${A.name}: no door at ${e}`); }
  }
  assert.deepEqual(halls.map((h) => h.steps.length), [17, 14, 13]);
  for (const { steps } of halls) for (let i = 1; i < steps.length; i++) assert.ok(Math.abs(steps[i].h - steps[i - 1].h) <= 2 && dist(steps[i].a[0], steps[i - 1].a[0]) < 20);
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
