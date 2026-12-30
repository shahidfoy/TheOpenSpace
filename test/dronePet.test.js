import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DroneMind } from '../src/render/chars/dronePet.js';

const HOME = [-0.223, 1.42, 0.01], HEAD = [0, 1.48, 0.01], from = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
function fly(seed, secs, opt = {}, fps = 60, m = new DroneMind(HOME, HEAD, seed)) {
  const seen = new Set(); let near = 9, far = 0, jump = 0, low = 9;
  for (let i = 0; i < secs * fps; i++) { const was = [...m.p]; m.step(1 / fps, opt); if (m.act) seen.add(m.act); near = Math.min(near, from(m.p, HEAD)); far = Math.max(far, Math.hypot(m.p[0], m.p[2])); low = Math.min(low, m.p[1]); jump = Math.max(jump, from(was, m.p) * fps); }
  return { m, seen, near, far, jump, low };
}

test('left alone it plays: every trick turns up, and it never flies into the head, far away or in leaps', () => {
  const all = new Set();
  for (const seed of [0.1, 0.5, 0.9]) { const r = fly(seed, 240); for (const a of r.seen) all.add(a); assert.ok(r.near > 0.2, `near ${r.near}`); assert.ok(r.far < 0.75, `far ${r.far}`); assert.ok(r.low > 1.1, `low ${r.low}`); assert.ok(r.jump < 4.5, `speed ${r.jump}`); }
  for (const a of ['round', 'peek', 'over', 'flip', 'nuzzle', 'look', 'dance', 'nap']) assert.ok(all.has(a), a);
});

test('on a run it keeps by the shoulder, and in front of the face it is never', () => {
  for (const seed of [0.2, 0.7]) { const m = fly(seed, 20).m, r = fly(seed, 2, { speed: 6, calm: true }, 60, m); for (let i = 0; i < 600; i++) { m.step(1 / 60, { speed: 6, calm: true }); assert.ok(m.p[2] < 0.12, `z ${m.p[2]}`); assert.ok(Math.abs(m.p[0]) > 0.12); } assert.ok(r); }
});

test('busy, it does no tricks, and it is steady at any frame rate', () => {
  assert.equal(fly(0.4, 60, { calm: true }).seen.size, 0);
  for (const fps of [20, 144]) { const r = fly(0.3, 60, {}, fps); assert.ok(r.near > 0.2 && r.far < 0.75 && Number.isFinite(r.m.roll + r.m.face[0])); }
});

test('its motor works harder on a run and rests in a nap, and its glances stay small', () => {
  const still = fly(0.3, 3, { calm: true }).m, runs = fly(0.3, 3, { speed: 6, calm: true }).m; assert.ok(runs.fast > .9 && still.fast < .3, `${still.fast} ${runs.fast}`);
  const m = new DroneMind(HOME, HEAD, .6); m.begin('nap'); let low = 1, wide = 0; for (let i = 0; i < 3600; i++) { m.step(1 / 60); low = Math.min(low, m.fast); wide = Math.max(wide, Math.abs(m.glance[0]), Math.abs(m.glance[1])); assert.ok(m.spin >= 0 && m.spin < 6.3); } assert.ok(low < 0 && 1 + .75 * low - .17 > .4, `${low}`); assert.ok(wide > 0 && wide < .002, `${wide}`);
});
