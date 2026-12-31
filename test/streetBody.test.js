// YOUR BODY IN THE STREET: which way a train's cars go and whom they run into, people who do not walk through each other, the
// seats of a city, and what friends are told of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { trainBoxes, trainCars, trainHit, wayOf } from '../src/render/osm/trainBodies.js';
import { apart, bumpPeople } from '../src/render/osm/bumps.js';
import { placeOn } from '../src/render/eden/seats.js';
import { clean } from '../src/sim/together.js';
import { registerHooks } from 'node:module';

registerHooks({ load: (u, c, next) => u.endsWith('/osm/osmLayer.js') ? { format: 'module', shortCircuit: true, source: 'export const latOfRow = (y) => y, lonOfCol = (x) => x;' } : next(u, c) }); // (the whole city is not needed for a chair)
const { nearestSeat, seatsOf } = await import('../src/render/osm/streetSeats.js');

// a train of three cars along +z, its first car ahead; turned: each car the other way round
const train = (rev, turned = 0) => ({ v: 10, dwell: 0, rev, look: { len: 20, w: 3, h: 3.7 }, g: { children: [0, 1, 2].map((i) => ({ position: new THREE.Vector3(0, 0, -20 * i), rotation: { y: turned } })) } });
const view = (R) => ({ osm: { rail: { trains: { list: [R] } } } });

test('a train goes the way its first car leads, whichever way its cars are turned', () => {
  for (const [rev, turned, z] of [[false, 0, 1], [true, 0, -1], [false, Math.PI, 1], [true, Math.PI, -1]]) {
    const R = train(rev, turned), L = trainCars(view(R), 0, -20, 40); assert.equal(L.length, 3); assert.equal(Math.abs(wayOf(R.g.children, 1, rev)), 1);
    for (const c of L) assert.ok(Math.abs(c.vel.z - 10 * z) < 1e-6 && Math.abs(c.vel.x) < 1e-6, `${rev} ${turned}`);
  }
});

test('it runs down who is in front of it, not who stands beside it, and nobody while it stops', () => {
  const R = train(false), at = (x, z, y = 0) => trainHit(trainCars(view(R), x, z, 6), { x, y, z });
  assert.ok(at(0, 10.2)); assert.ok(at(1.4, 10.2)); assert.equal(at(2.2, 0), null); assert.equal(at(0, 12.5), null); assert.equal(at(0, 0, 3.7), null, 'on its roof'); assert.equal(at(0, 10.2, -6), null, 'under the viaduct');
  R.dwell = 5; assert.equal(at(0, 10.2), null); const b = trainBoxes(trainCars(view(R), 0, 0, 4), []); assert.ok(b.length && b[0].min.x < -1.4 && b[0].max.x > 1.4 && b[0].roof() === 3.7);
});

test('nobody walks through anybody', () => {
  assert.equal(apart(0, 0, 1, 0), null); const a = apart(0, 0, 0.3, 0); assert.ok(a.x === 1 && Math.abs(a.by - 0.22) < 1e-9); assert.ok(Number.isFinite(apart(1, 1, 1, 1).by));
  const run = (wall, v, shut = false) => {
    const p = { pos: new THREE.Vector3(0.3, 0, 0), push: new THREE.Vector3() }, P = { state: 'ground', pos: new THREE.Vector3(), vel: new THREE.Vector3(v, 0, 0) };
    const hard = bumpPeople({ peds: [p], view: {}, wallIn: () => wall }, P, () => !shut); return { p, P, hard, d: P.pos.distanceTo(p.pos) };
  };
  const free = run(null, 6); assert.ok(Math.abs(free.d - 0.52) < 1e-6 && free.p.pos.x > 0.3 && free.P.pos.x < 0 && free.P.vel.x < 1 && !free.hard);
  const wall = run({}, 6); assert.ok(wall.p.pos.x === 0.3 && Math.abs(wall.d - 0.52) < 1e-6); assert.equal(run(null, 6, true).P.pos.x, 0);
  const fast = run(null, 9); assert.ok(fast.hard && fast.p.scared > 0 && fast.p.fleeX === 1);
});

test('chairs at a table face each other, and a taken one is not offered', () => {
  const T = { chairs: [0.64, 0.48] };
  for (const a of [0, 0.7, -2.4]) { const L = seatsOf(T, 5, 1, 9, a, []); assert.equal(L.length, 2); for (const s of L) { const d = Math.hypot(5 - s.x, 9 - s.z); assert.ok(Math.abs(d - 0.64) < 1e-9); assert.ok(Math.sin(s.ry) * (5 - s.x) + Math.cos(s.ry) * (9 - s.z) > 0.63, 'towards the table'); } }
  const one = seatsOf(T, 0, 0, 0, 0, [], (k) => k === 1); assert.equal(one.length, 1); assert.ok(one[0].x < 0); assert.equal(seatsOf({ stools: 0.6, h: 0.74 }, 0, 0, 0, 0, []).length, 3);
});

test('the nearest seat in reach on your own floor, and a round one all the way about', () => {
  const L = [{ x: 0, y: 0, z: 0, ry: 0, h: 0.45, half: 0.6 }, { x: 0, y: 5, z: 0.5, ry: 0, h: 0.45 }]; assert.equal(nearestSeat(L, { x: 0.5, y: 0, z: 0.8 }), L[0]); assert.equal(nearestSeat(L, { x: 0, y: 0, z: 1.6 }), null); assert.equal(nearestSeat(L, { x: 0, y: 5, z: 1 }), L[1]);
  const R = { x: 0, y: 0, z: 0, round: 1.1 }; for (const a of [0, 2, 4]) { const q = placeOn(R, { x: Math.sin(a) * 2, z: Math.cos(a) * 2 }); assert.ok(Math.abs(Math.hypot(q.x, q.z) - 1.1) < 1e-9 && Math.sin(q.ry) * q.x + Math.cos(q.ry) * q.z > 1); }
});

test('friends are told that you sit, or lie in the road', () => {
  const w = { k: 'street', la: 35, lo: 139, a: ['idle'] }; assert.equal(clean({ ...w, sit: 0.48 }).sit, 0.48); assert.equal(clean({ ...w, sit: 99 }).sit, 1.2); assert.equal(clean({ ...w, sit: 'x' }).sit, 0.45); assert.equal(clean({ ...w, down: 1 }).down, true); assert.equal('sit' in clean(w), false);
});
