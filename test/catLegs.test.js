// A CAT COMES TO YOUR LEGS when you have stood still for long: not before, only one of them, close against you but never through
// you, facing the way it goes; and it stops the moment you move.
import assert from 'node:assert/strict';
import { PATIENCE, PetMind } from '../src/sim/petMind.js';

const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, dt = 1 / 60;
let came = 0, moved = 0;
for (let seed = 1; seed <= 24; seed++) {
  const rnd = seeded(seed * 977), cats = [], spots = (x) => [{ x, z: 3, y: 0, ry: 0, acts: ['sit', 'watch'] }, { x: x + 2, z: -2, y: seed % 3 ? 0 : 0.5, from: [x + 2, -1], ry: 1, acts: ['wash', 'look'] }];
  for (const x of [-3, 2]) cats.push(new PetMind(spots(x), { rnd, friends: () => cats }));
  const you = { x: 0, y: 0, z: 0, yaw: rnd() * 6, idle: 0 }; let first = 0, wove = 0;
  for (let t = 0; t < 150; t += dt) {
    you.idle += dt; for (const c of cats) {
      const b = { x: c.x, z: c.z, act: c.act }; c.step(dt, you); const go = Math.hypot(c.x - b.x, c.z - b.z);
      if (!c.hop) assert.ok(go < 0.06, `jumped ${go.toFixed(2)} m, ${b.act} to ${c.act}`);
      if (c.act === 'weave') {
        first ||= t; const d = Math.hypot(c.x, c.z); wove += dt; assert.ok(d > 0.22 && d < 0.66, `weaves ${d.toFixed(2)} m off`);
        if (go > 0.002 && c.left < 8) { const w = Math.atan2(c.x - b.x, c.z - b.z) - c.yaw; assert.ok(Math.cos(w) > 0.8, 'goes sideways'); }
      }
    }
    assert.ok(cats.filter((c) => c.act === 'weave' || c.legs).length < 2, 'two at once');
  }
  assert.ok(!first || first > PATIENCE, 'too soon'); if (wove > 5) came++;
  // (you walk off in the middle of it)
  for (let t = 0; t < 200 && !cats.some((c) => c.act === 'weave'); t += dt) { you.idle += dt; for (const c of cats) c.step(dt, you); }
  const c = cats.find((q) => q.act === 'weave'); if (c) { moved++; you.idle = 0; you.x += 0.05; c.step(dt, you); assert.equal(c.act, 'sit'); }
}
assert.ok(came >= 22, `came only ${came} times of 24`); assert.ok(moved >= 20, `only ${moved} to walk away from`);
{ // up on a balcony over them, or with walls between: they stay where they are
  for (const [y, clear] of [[-4, () => true], [0, () => false]]) { const c = new PetMind([{ x: 2, z: 0, y: 0, ry: 0, acts: ['sit'] }], { rnd: seeded(5), clear }), you = { x: 0, y, z: 0, yaw: 0, idle: 99 }; for (let t = 0; t < 60; t += dt) { c.step(dt, you); assert.ok(!c.legs && c.act !== 'weave'); } }
}
console.log('catLegs: ok');
