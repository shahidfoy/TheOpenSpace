import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flow, GESTURES, Show } from '../src/sim/tailMind.js';

const N = 9, run = (k) => { const L = []; for (const u of [0.6, 1]) for (const c of [0, 1]) { const q = []; for (let t = 0; t < 240; t += 0.1) q.push(flow(k, t, u)[c]); const m = q.reduce((a, b) => a + b) / q.length; L.push(...q.map((x) => x - m)); } return L; };
const alike = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; } return ab / Math.sqrt(aa * bb); };

test('no two of the nine tails are in step', () => {
  const R = Array.from({ length: N }, (_, k) => run(k));
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const s = alike(R[i], R[j]); assert.ok(s < 0.85, `${i} and ${j}: ${s.toFixed(2)}`); }
});
test('they all keep moving, and never with a jerk', () => {
  for (let k = 0; k < N; k++) { let lo = 9, hi = -9, was = null, v = null;
    for (let t = 0; t < 120; t += 1 / 60) { const q = flow(k, t, 1); assert.ok(q.every(Number.isFinite)); assert.ok(Math.abs(q[0]) < 2.1 && Math.abs(q[1]) < 0.8 && Math.abs(q[2]) < 0.1); if (was != null) { const w = (q[0] - was) * 60; assert.ok(Math.abs(w) < 2.6, `tail ${k} is hurried: ${w}`); if (v != null) assert.ok(Math.abs(w - v) * 60 < 5, `tail ${k} jerks`); v = w; } was = q[0]; lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]); }
    assert.ok(hi - lo > 1, `tail ${k} hardly moves`); }
});
test('a gesture comes out of nothing and goes back to it, smoothly, and moves every tail', () => {
  for (const [n, G] of Object.entries(GESTURES)) for (let k = 0; k < N; k++) { const a = (k / (N - 1)) * 2 - 1; let most = 0;
    for (const u of [0.3, 0.7, 1]) { for (const q of [0, 1]) assert.ok(G.at(q, a, u).every((x) => Math.abs(x) < 0.02), `${n} ${q} ${a}: ${G.at(q, a, u)}`);
      let was = G.at(0, a, u); for (let t = 1 / 60; t < G.long; t += 1 / 60) { const v = G.at(t / G.long, a, u); v.forEach((x, i) => assert.ok(Number.isFinite(x) && Math.abs(x - was[i]) < 0.12, `${n} jumps`)); most = Math.max(most, Math.abs(v[0]), Math.abs(v[1])); was = v; } }
    assert.ok(most > 0.1, `${n}: tail ${k} is left out`); }
});
test('the fan is busy, does a bit of everything, and is still when it sleeps', () => {
  let r = 1; const S = new Show(() => (r = (r * 16807) % 2147483647) / 2147483647), seen = new Set(); let on = 0; for (let i = 0; i < 18000; i++) { S.step(1 / 60, 'sit'); if (S.is) { on++; seen.add(S.is); } }
  assert.equal(seen.size, Object.keys(GESTURES).length); assert.ok(on / 18000 > 0.4 && on / 18000 < 0.8, `${on / 18000}`);
  for (let i = 0; i < 600; i++) S.step(1 / 60, 'sleep'); assert.equal(S.is, null);
});
test('the rings are seldom there: never in its body, and in its other form for a moment at a time', () => {
  let r = 7; const S = new Show(() => (r = (r * 16807) % 2147483647) / 2147483647), run = (n, ...o) => { let c = 0; for (let i = 0; i < n * 60; i++) { S.step(1 / 60, ...o); if (S.ring >= 0) c++; } return c / 60; };
  assert.equal(run(120, 'sit', 0, 0), 0);
  assert.ok(run(4, 'sit', 1, 1) > 3, 'as it turns'); const s = run(600, 'sit', 1, 1); assert.ok(s > 20 && s < 130, `${s} s of 600`);
  while (S.ring >= 0) S.step(1 / 60, 'sit', 1, 1); assert.ok(run(3, 'pet', 1, 1) > 2.9, 'for a hand on its head');
});
