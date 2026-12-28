import test from 'node:test';
import assert from 'node:assert/strict';
import { stickDrive, steerHelp, cornerBrake, laneHelp, gripOf } from '../src/render/drive/driveHelp.js';

test('a thumb held sideways turns and keeps the car going; pulled back it brakes', () => {
  assert.deepEqual(stickDrive(0.05, 0.05), { steer: 0, throttle: 0 });
  const side = stickDrive(1, 0), up = stickDrive(0, 1), back = stickDrive(0, -1), corner = stickDrive(0.7, 0.7), rev = stickDrive(0.6, -0.8);
  assert.equal(side.steer, 1); assert.equal(side.throttle, 1); assert.equal(up.steer, 0); assert.equal(up.throttle, 1);
  assert.equal(back.throttle, -1); assert.ok(corner.throttle === 1 && corner.steer > 0.4 && corner.steer < 0.7); assert.ok(rev.throttle < 0 && rev.steer > 0);
  assert.ok(stickDrive(0.3, 0.9).steer < 0.12, 'a thumb a little off line hardly steers');
});

const cap = (v) => (1.045 * 9.81 * gripOf(false)) / Math.max(v, 1);
test('full lock never asks more than the tyres hold by more than a little', () => {
  for (const v of [5, 10, 17, 30, 50]) {
    let a = 0; for (let i = 0; i < 120; i++) a = steerHelp(1 / 60, { want: 1, now: a, lock: 0.6, v, cap: cap(v), wheelbase: 2.55 });
    assert.ok((v * Math.tan(a)) / 2.55 <= cap(v) * 1.05, `${v} m/s`);
  }
  let a = 0.2; for (let i = 0; i < 30; i++) a = steerHelp(1 / 60, { want: 0, now: a, lock: 0.6, v: 20, cap: cap(20), wheelbase: 2.55 });
  assert.ok(Math.abs(a) < 0.002, 'it straightens by itself');
});

test('it slows for a corner held too fast, not for a change of lane or at a corner\'s own speed', () => {
  assert.ok(cornerBrake({ want: 1, held: 0.8, v: 28, cap: cap(28) }) > 4);
  assert.equal(cornerBrake({ want: 1, held: 0.2, v: 28, cap: cap(28) }), 0); assert.equal(cornerBrake({ want: 1, held: 2, v: 10, cap: cap(10) }), 0);
});

test('hands off, it lines up with the road, whichever way along it; steering, or crossing it, it does not', () => {
  const north = { dx: 0, dz: -1, want: 0, v: 15 };
  assert.ok(laneHelp({ ...north, yaw: 0.2 }) < 0); assert.ok(laneHelp({ ...north, yaw: -0.2 }) > 0); assert.ok(Math.abs(laneHelp({ ...north, yaw: Math.PI })) < 1e-9);
  assert.ok(laneHelp({ ...north, yaw: Math.PI + 0.2 }) < 0); assert.equal(laneHelp({ ...north, yaw: 0.9 }), 0); assert.equal(laneHelp({ ...north, yaw: 0.2, want: 0.5 }), 0);
});
