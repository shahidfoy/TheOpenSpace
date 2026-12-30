import test from 'node:test';
import assert from 'node:assert/strict';
import { summary } from '../scripts/perf-lab/summary.mjs';

const run = (n, gap, from = 0, busy = 8) => Array.from({ length: n }, (_, i) => ({ now: from + i * gap, busy, build: 1 }));

test('a steady sixty is told as sixty, with nothing late', () => {
  const s = summary(run(601, 1000 / 60));
  assert.equal(s.fps, 60);
  assert.equal(s.late, 0);
  assert.equal(s.stops, 0);
});

test('a missed frame is late, and a long stand a stop', () => {
  const a = run(60, 16.7), b = run(60, 16.7, a.at(-1).now + 33.4), c = run(60, 16.7, b.at(-1).now + 400), s = summary([...a, ...b, ...c]);
  assert.equal(s.late, 2);
  assert.equal(s.stops, 1);
});

test('each stretch counts by itself', () => {
  const s = summary([...run(300, 1000 / 30), ...run(600, 1000 / 60, 10000)]);
  assert.equal(s.each.length, 2);
  assert.match(s.each[0], /^30\//);
  assert.match(s.each[1], /^60\//);
});
