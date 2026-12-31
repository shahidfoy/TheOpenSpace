// SHIBUYA'S UNDERGROUND (src/data/shibuyaUnder.js): every exit there is leads to every platform, by floors that join
import test from 'node:test'; import assert from 'node:assert/strict';
import { ROOMS, WAYS, GATES, LEVELS, outside } from '../src/data/shibuyaUnder.js';
import { EXITS } from '../src/data/shibuyaExits.js';

const on = (at, [x, z], by = 0.6) => ROOMS.filter((R) => R.at === at && outside(R, x, z) < by);
const spots = (R) => { const P = R.line || [...R.ring, R.ring[0]], out = []; for (let i = 0; i + 1 < P.length; i++) for (let f = 0; f <= 1; f += 0.05) out.push([P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]); return out; };
const meet = (A, B) => A.at === B.at && (spots(A).some(([x, z]) => outside(B, x, z) < -0.8) || spots(B).some(([x, z]) => outside(A, x, z) < -0.8));

test('each stair starts and ends on a floor', () => {
  for (const W of WAYS) { const n = W.no || `${W.from}>${W.to} ${W.a}`; assert.ok(LEVELS[W.to] > LEVELS[W.from], n); if (W.from !== 'G') assert.ok(on(W.from, W.a).length, `${n}: top`); assert.ok(on(W.to, W.b).length, `${n}: foot`); }
});
test('from any exit you can walk to every room and platform', () => {
  const go = new Map(ROOMS.map((R) => [R.id, new Set()])), tie = (a, b) => { go.get(a.id).add(b.id); go.get(b.id).add(a.id); };
  for (const A of ROOMS) for (const B of ROOMS) if (A !== B && meet(A, B)) tie(A, B);
  for (const W of WAYS) if (W.from !== 'G') for (const A of on(W.from, W.a)) for (const B of on(W.to, W.b)) tie(A, B);
  const seen = new Set([ROOMS[0].id]), todo = [ROOMS[0].id]; while (todo.length) for (const n of go.get(todo.pop())) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  assert.deepEqual(ROOMS.filter((R) => !seen.has(R.id)).map((R) => R.id), []);
});
test('every numbered exit has its way down, where it is on the map', () => {
  for (const [no, x, z] of EXITS) { const W = WAYS.find((q) => q.no === no); assert.ok(W, no); assert.ok(Math.hypot(W.a[0] - x, W.a[1] - z) < (no === 'C2' ? 25 : 9), `${no} is ${Math.hypot(W.a[0] - x, W.a[1] - z).toFixed(1)} m off`); }
});
test('the gates stand on a floor, and the platforms are as long as the real ones', () => {
  for (const G of GATES) for (const p of Array.isArray(G.p[0]) ? G.p : [G.p]) assert.ok(on(G.at, p, 1).length, G.name);
  const long = (id) => { const P = ROOMS.find((R) => R.id === id).ring; return Math.max(...P.flatMap((a) => P.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])))); };
  assert.ok(long('platform-1-2') > 210); assert.ok(long('platform-3-4') > 135 && long('platform-5-6') > 135);
});
