import test from 'node:test';
import assert from 'node:assert/strict';
import { joinPlatforms } from '../src/render/osm/under/crossing.js';

// straight tracks along z, 200 m long, at x; a platform beside each from z = 60 to 140, its floor 1.1 m over the rails
const PLAT = 1.1, S = 400;
const normals = (P) => P.map(() => [1, 0]);
const track = (x, y = 8) => { const P = Array.from({ length: 41 }, (_, i) => ({ x, z: 100 + i * 5, s: i * 5 })); return { P, y: P.map(() => y) }; };
const platform = (x, shut, y = 8) => { const T = track(x, y), P = T.P.slice(12, 29); return { T, P, N: normals(P), y: P.map(() => y + PLAT), lo: 1.55, hi: 3.1, shut }; };
const ends = (C) => [C.pieces[0].P[0], C.pieces[3].P[0]];

test('a platform with no stair is joined to one that has', () => {
  const A = platform(100, true), B = platform(112, false), { crossings, left } = joinPlatforms([A, B], normals, PLAT, S);
  assert.equal(left.length, 0); assert.equal(crossings.length, 1);
  const [C] = crossings, [a, b] = ends(C);
  assert.ok(Math.abs(a.x - 102.3) < 0.1 && Math.abs(b.x - 114.3) < 0.1, 'from the middle of one platform to the middle of the other');
  // every piece begins where another ends: no gap to fall through
  const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 1, [, w1, over, , w2] = C.pieces;
  assert.ok(near(w1.P.at(-1), over.P[0]) && near(w2.P.at(-1), over.P.at(-1)));
  for (const i of [0, 3]) { assert.ok(C.pieces[i].y[0] - 9.1 < 0.01); assert.equal(C.pieces[i].y.at(-1), C.pieces[i + 1].y[0]); }
});

test('the crossing keeps clear of a platform that lies between', () => {
  const A = platform(100, true), M = platform(112, true), B = platform(124, false), { crossings, left } = joinPlatforms([A, M, B], normals, PLAT, S);
  assert.equal(left.length, 0); assert.equal(crossings.length, 2);
  for (const C of crossings) for (const p of C.pieces[2].P) assert.ok(p.z < 160 || p.z > 240, 'past the platforms\' ends');
});

test('none where no platform has a stair, or the other is on another level', () => {
  assert.equal(joinPlatforms([platform(100, true), platform(112, true)], normals, PLAT, S).left.length, 2);
  assert.equal(joinPlatforms([platform(100, true), platform(112, false, 14)], normals, PLAT, S).crossings.length, 0);
});
