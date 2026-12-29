import assert from 'node:assert/strict';
import { apart, evenOut, evenGround } from '../src/render/osm/evenTrack.js';
const run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
const line = (x0, x1, h) => { const P = [], n = Math.round((x1 - x0) / 8); for (let i = 0; i <= n; i++) P.push({ x: x0 + ((x1 - x0) * i) / n, z: 0, s: ((x1 - x0) * i) / n }); return { P, y: P.map((p) => h(p.x)) }; };
const bumpy = (x) => 10 + 0.01 * x + 0.4 * Math.sin(x / 9), bend = (T) => Math.max(...T.y.slice(1, -1).map((y, i) => Math.abs(T.y[i] - 2 * y + T.y[i + 2])));
{ // bumps are gone, it never lies under the ground nor higher than it may
  const T = line(0, 800, bumpy), was = T.y.slice(), b0 = bend(T); run(evenOut([T], () => [0, 0.9]));
  assert.ok(bend(T) < b0 / 3, `${bend(T)} ${b0}`); T.y.forEach((y, i) => assert.ok(y > was[i] - 1e-6 && y < was[i] + 0.901));
}
{ // two pieces go on into one another at one height, and what is fixed stays
  const A = line(0, 400, bumpy), B = line(400, 800, (x) => bumpy(x) + 0.3), y5 = A.y[5]; run(evenOut([A, B], () => [0.6, 0.6], (T, i) => T === A && i === 5));
  assert.ok(Math.abs(A.y.at(-1) - B.y[0]) < 1e-9); assert.equal(A.y[5], y5);
}
{ // a step of 6 m in 16 m becomes one long slope
  const T = line(0, 800, (x) => (x < 392 ? -12 : x > 408 ? -18 : -12 - (x - 392) * 0.375)); run(evenOut([T], () => [0.5, 0.5], () => false, () => [9, 9]));
  for (let i = 1; i < T.y.length; i++) assert.ok(Math.abs(T.y[i] - T.y[i - 1]) / 8 < 0.05, `${i} ${T.y[i] - T.y[i - 1]}`);
}
{ // the ground without its bumps: a slope stays one, the bumps don't
  const g = run(evenGround((x, z) => 5 + x * 0.02 + Math.sin(x / 6) * Math.cos(z / 7), 1000)); for (let x = 100; x < 900; x += 37) assert.ok(Math.abs(g(x, 500) - 5 - x * 0.02) < 0.35, `${g(x, 500) - 5 - x * 0.02}`);
}
{ // a lower line that crosses another at its height goes down under it, on a slope, and a switch on one level stays
  const A = { ...line(0, 1600, () => -12), layer: -1 }, B = { P: Array.from({ length: 201 }, (_, i) => ({ x: 800, z: (i - 100) * 8, s: i * 8 })), y: Array(201).fill(-13), layer: -3 }, m = run(apart([A, B], 5.9, 5.4));
  assert.ok((m.get(A) || []).every((q) => !q || q[1] > 1e8)); // (the upper one is not sent down)
  run(evenOut([A, B], () => [0.6, 0.6], () => false, () => [14, 5], (T, i) => m.get(T)?.[i]));
  assert.ok(A.y[100] - B.y[100] > 5.45, `${A.y[100] - B.y[100]}`); // (a tube is 5.4 high; the rest of the 5.9 its bends may take)
  for (const T of [A, B]) for (let i = 1; i < 200; i++) assert.ok(Math.abs(T.y[i + 1] - 2 * T.y[i] + T.y[i - 1]) / 8 < 0.05, `bend at ${i}`); // (no peaks where the slopes meet)
  for (let i = 1; i < 201; i++) assert.ok(Math.abs(B.y[i] - B.y[i - 1]) / 8 < 0.06);
  const C = { ...line(0, 800, () => -12), layer: -1 }, D = { P: Array.from({ length: 60 }, (_, i) => ({ x: 400 + i * 7.8, z: i * 1.6, s: i * 8 })), y: Array(60).fill(-12), layer: -2 }; assert.equal(run(apart([C, D], 5.9, 5.4)).size, 0);
}
{ // two tracks side by side, two metres apart in height, come to lie level; of another level, they stay
  const mk = () => [{ ...line(0, 800, () => -12), layer: -2 }, { P: line(0, 800, () => 0).P.map((p) => ({ ...p, z: 4 })), y: Array(101).fill(-14), layer: -2 }];
  const [A, B] = mk(), go = (A, B, f) => run(evenOut([A, B], () => [0.6, 0.6], () => false, () => [14, 5], () => null, f)); go(A, B, () => true); assert.ok(Math.abs(A.y[50] - B.y[50]) < 0.2, `${A.y[50] - B.y[50]}`);
  const [C, D] = mk(); go(C, D, () => false); assert.ok(C.y[50] - D.y[50] > 1.9);
}
{ // a branch mapped a level down comes off its line at one height, level with it till they are a tube apart, and slopes from there
  const A = { ...line(0, 1600, () => -18), layer: -2 }, P = Array.from({ length: 101 }, (_, i) => { const s = i * 8; return { x: 400 + s, z: Math.min(40, (s * s) / 1600), s }; }), B = { P, y: P.map(() => -21.8), layer: -3 }, L = [A, B];
  const m = run(apart(L, 5.9, 5.4)); run(evenOut(L, () => [0.6, 0.6], () => false, () => [14, 9], (T, i) => m.get(T)?.[i], (T, U) => T.layer === U.layer));
  P.forEach((p, i) => { if (p.z < 5.4) assert.ok(Math.abs(B.y[i] - A.y[50 + i]) < 0.35, `${i} ${B.y[i] - A.y[50 + i]}`); });
  for (const T of L) for (let i = 1; i < T.y.length; i++) assert.ok(Math.abs(T.y[i] - T.y[i - 1]) / 8 < 0.06);
}
console.log('evenTrack: ok');
