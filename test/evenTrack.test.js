import assert from 'node:assert/strict';
import { evenOut, evenGround } from '../src/render/osm/evenTrack.js';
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
console.log('evenTrack: ok');
