import test from 'node:test';
import assert from 'node:assert/strict';
import { Skid } from '../src/audio/skid.js';

// the loudest it gets over so many seconds
const most = (sec, how) => { const s = new Skid(); let m = 0; for (let i = 0; i < sec * 60; i++) m = Math.max(m, s.update(1 / 60, how(i / 60))); return m; };
const cap = (v) => 10 / Math.max(v, 1);

test('ordinary driving makes no screech', () => {
  assert.equal(most(5, () => ({ v: 30, cap: cap(30) })), 0, 'straight on, or braking');
  assert.equal(most(4, () => ({ v: 14, ask: 0.6, cap: cap(14) })), 0, 'a corner within the grip');
  assert.equal(most(4, () => ({ v: 5, ask: 1.5, cap: cap(5) })), 0, 'a slow corner on full lock');
  assert.equal(most(4, (t) => ({ v: 16, ask: t < 0.5 ? 2 : t < 1 ? -2 : 0, cap: cap(16) })), 0, 'a change of lane');
  assert.equal(most(4, () => ({ v: 20, cap: cap(20), hand: true })), 0, 'the handbrake in a straight line');
  assert.equal(most(4, () => ({ v: 16, side: 1.5, cap: cap(16) })), 0, 'a little sideways');
});

test('a sharp turn at the limit screeches, a drift more', () => {
  const turn = most(3, () => ({ v: 16, ask: 2, cap: cap(16) })), drift = most(1, () => ({ v: 20, ask: 2, cap: cap(20) * 1.7, hand: true }));
  assert.ok(turn > 0.4, `${turn}`); assert.ok(drift > turn);
});
