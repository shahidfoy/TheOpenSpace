import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { shelf } from '../src/render/water/seaState.js';
import { railLines } from '../src/render/osm/grindRails.js';
import { catchRail, nextRail, tricks } from '../src/render/drive/skateTricks.js';
import { layPool, poolCloth } from '../src/render/drive/driveFx.js';
import { ranAtCar } from '../src/render/chars/tumble.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

test('you float from the very edge of a canal or a pool, and wade out from a beach', () => {
  const floats = 1.95 * 0.72 + 0.1; // (what the tallest of you needs)
  for (const d of [0, 0.5, 3, 20]) for (const k of ['inland', 'pool']) assert.ok(shelf(k, d) > floats, `${k} at ${d} m: ${shelf(k, d)}`);
  assert.ok(shelf('sea', 0) < 0.6 && shelf('sea', 7) > floats);
  for (const k of ['inland', 'pool', 'sea']) for (let d = 0; d < 30; d++) assert.ok(shelf(k, d + 1) > shelf(k, d));
});

// a guard rail as it is drawn: two pipes and a post
function rail() {
  const P = [], I = [];
  const top = (x0, x1, y, w) => { const b = P.length / 3; for (const [x, z] of [[x0, -w], [x1, -w], [x1, w], [x0, w]]) P.push(x, y, z); I.push(b, b + 2, b + 1, b, b + 3, b + 2); };
  top(0, 6, 0.47, 0.025); top(0, 6, 0.85, 0.025); top(2, 2.07, 0.85, 0.035); return [P, I];
}
test('of a drawn rail the top pipe alone is a line to grind', () => {
  const [P, I] = rail(), L = railLines(P, I, () => true);
  assert.equal(L.length, 6); assert.ok(Math.abs(L[1] - 0.85) < 1e-6 && Math.abs(L[4] - 0.85) < 1e-6); assert.ok(Math.abs(Math.abs(L[0] - L[3]) - 6) < 1e-6);
  assert.equal(railLines(P, I, () => false), null);
});

const board = (x, y, z, vx, vz) => ({ pos: V(x, y, z), vel: V(vx, 0, vz), yaw: Math.atan2(vx, -vz), pitch: 0, roll: 0, steer: 0, air: false });
// (the rest of the physics, in small: gravity, and the street at 0)
const step = (c, I, rails, dt = 1 / 60) => { if (tricks(c, dt, I, { rails })) return; if (c.air) c.vel.y -= 9.81 * dt; c.pos.addScaledVector(c.vel, dt); if (c.pos.y <= 0) { c.pos.y = 0; c.vel.y = 0; c.air = false; } };

test('Space pops the board over a rail, once a press', () => {
  const c = board(0, 0, 0, 5, 0); let top = 0, pops = 0, was = false;
  for (let i = 0; i < 180; i++) { step(c, { jump: true, steer: 0 }, null); top = Math.max(top, c.pos.y); if (c.air && !was) pops++; was = c.air; }
  assert.equal(pops, 0, 'held from before it does nothing'); step(c, { jump: false, steer: 0 }, null);
  for (let i = 0; i < 180; i++) { step(c, { jump: true, steer: 0 }, null); top = Math.max(top, c.pos.y); if (c.air && !was) pops++; was = c.air; }
  assert.equal(pops, 1); assert.ok(top > 1.1 && top < 1.6, `${top}`); assert.equal(c.air, false);
});

test('an ollie at a rail ends on it; it is ground to its end, round a bend, and left there', () => {
  const rails = [{ a: V(3, 0.85, 0), b: V(9, 0.85, 0) }, { a: V(12, 0.85, 1), b: V(9, 0.85, 0) }], c = board(-0.6, 0, 0.45, 6, -0.3); step(c, { jump: false, steer: 0 }, rails);
  let on = 0, last = null, end = null;
  for (let i = 0; i < 240; i++) { step(c, { jump: i < 6, steer: 0 }, rails); if (c.grind) { on = Math.max(on, c.grind.len); last = c.pos.clone(); assert.ok(c.pos.y > 0.6); } else if (last && !end) end = last.clone(); }
  assert.ok(on > 7, `ground ${on} m`); assert.ok(end.distanceTo(rails[1].a) < 0.4, 'left at the far end'); assert.equal(c.grind, null); assert.equal(c.pos.y, 0);
});

test('a grind speeds you up for a moment, then slowly down, and never past its limit', () => {
  const rails = [{ a: V(0, 0.85, 0), b: V(60, 0.85, 0) }], ride = (v) => { const c = board(0.5, 0.95, 0, v, 0), L = []; c.air = true; c.trick = { held: false, pop: 9, wait: 0 }; for (let i = 0; i < 180; i++) { step(c, { jump: false, steer: 0 }, rails); if (c.grind) L.push(c.grind.v); } return L; };
  const L = ride(6), top = Math.max(...L), at = L.indexOf(top) / 60; assert.ok(top > 10 && top < 11.5, `${top}`); assert.ok(at > 0.5 && at < 0.9); assert.ok(L.at(-1) < top - 1.5 && L.at(-1) > 6, 'still faster than you came'); assert.ok(L.slice(45).every((v, i, a) => !i || v < a[i - 1]));
  assert.ok(Math.max(...ride(17)) < 18.2);
});

test('a rail is not caught across it, from the street, or standing still; the next one must go on the same way', () => {
  const L = [{ a: V(0, 0.85, 0), b: V(6, 0.85, 0) }];
  assert.ok(catchRail(L, V(3, 0.95, 0.3), V(5, -1, 0))); assert.equal(catchRail(L, V(3, 0.95, 0.3), V(0, -1, -5)), null);
  assert.equal(catchRail(L, V(3, 0, 0.3), V(5, 0, 0)), null); assert.equal(catchRail(L, V(3, 0.95, 0), V(0.2, 0, 0)), null); assert.equal(catchRail(L, V(3, 0.95, 0.9), V(5, -1, 0)), null);
  const N = [...L, { a: V(6.1, 0.85, 0), b: V(6.1, 0.85, 5) }, { a: V(9, 0.85, 0.2), b: V(6.1, 0.85, 0) }]; assert.deepEqual(nextRail(N, L[0], L[0].b, 1, 0), { s: N[2], way: -1 });
});

test('the light a vehicle throws lies on the ground, however it leans and wherever the ground goes', () => {
  // (a slope to the side, a kerb, a crest; and a wall, which it does not climb)
  const grounds = [() => 3, (x, z) => 3 + x * 0.06 - z * 0.04, (x) => (x > 1 ? 3.15 : 3), (x, z) => 3 - 0.004 * z * z], wall = (x) => (x > 1.5 ? 9 : 3);
  for (const lean of [0, 0.42, -0.75]) for (const yaw of [0, 0.8, -2.5]) for (const ground of [...grounds, wall]) {
    const car = { pos: V(0, ground(0, 0) + 0.5, 0), yaw, group: new THREE.Group() }, pool = new THREE.Mesh(poolCloth(5, 18)); car.group.add(pool);
    car.group.position.copy(car.pos); car.group.quaternion.setFromEuler(new THREE.Euler(0.05, -yaw, lean, 'YXZ')); layPool(pool, car, 8, ground); car.group.updateMatrixWorld(true);
    const P = pool.geometry.attributes.position, mid = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) { const q = V(0, 0, 0).fromBufferAttribute(P, i).applyMatrix4(pool.matrixWorld); mid.add(q); assert.ok(Math.abs(q.y - (ground === wall ? 3 : ground(q.x, q.z)) - 0.07) < 1e-4, `${q.y} over ${ground(q.x, q.z)}`); }
    mid.divideScalar(P.count); assert.ok(Math.hypot(mid.x - Math.sin(yaw) * 8, mid.z + Math.cos(yaw) * 8) < 1e-3, 'ahead of you');
  }
});

test('a car met hard enough throws you off the board; one you brush, clear or barely touch does not', () => {
  const car = { type: 'sedan', pos: V(0, 0, 0), yaw: 0, len: 4.4, wid: 1.8, speed: 0 }, at = (x, y, z, vx, vz, c = car) => ranAtCar(V(x, y, z), V(vx, 0, vz), [c]); // (its nose at z -2.15, its sides at x 0.9)
  assert.ok(at(0, 0, 2.4, 0, -8), 'its tail'); assert.ok(at(1.2, 0, 0, -6, 0), 'its side'); assert.ok(at(1.1, 0, 1, 0, 0, { ...car, vel: V(6, 0, 0) }), 'it runs into you');
  assert.equal(at(1.2, 0, 0, 0, -12), null, 'along it'); assert.equal(at(0, 0, 2.4, 0, -2.5), null, 'slowly'); assert.equal(at(0, 0, 2.4, 0, 8), null, 'away from it'); assert.equal(at(0, 1.2, 0, 0, -8), null, 'over it'); assert.equal(at(0, 0, 4, 0, -8), null, 'not there yet'); assert.equal(at(0, 6, 2.4, 0, -8), null, 'on the bridge');
});
