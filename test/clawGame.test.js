import test from 'node:test';
import assert from 'node:assert/strict';
import { Claw, IN, CHUTE, PLUSH, stock } from '../src/sim/clawGame.js';

const DT = 1 / 60;
// one go: the claw sent over a toy, off its middle by so much. What came of it
function go(m, off) {
  const free = m.toys.filter((t) => !t.out && m.toys.every((o) => o === t || o.out || o.y < t.y + 0.05 || Math.hypot(o.x - t.x, o.z - t.z) > 0.15) && Math.abs(t.x) < 0.4 && Math.abs(t.z) < 0.3), T = free[0]; m.start(); const ev = [];
  for (let i = 0; i < 60 * 40 && m.phase !== 'rest'; i++) { if (m.phase === 'aim' && i === 1) { m.x = T.x + off; m.z = T.z; m.drop(); } ev.push(...m.step(DT)); } return ev;
}
test('a claw let down on the middle of a toy always wins it', () => {
  for (let s = 1; s <= 12; s++) { const m = new Claw(s, stock(s)), ev = go(m, 0); assert.ok(ev.includes('win'), `machine ${s}: ${ev}`); assert.ok(m.won.out); assert.equal(m.phase, 'rest'); }
});
test('one well off the middle wins now and then at most', () => { let n = 0; for (let s = 1; s <= 20; s++) if (go(new Claw(s, stock(s)), 0.08).includes('win')) n++; assert.ok(n < 12, String(n)); });
test('the time runs out, and it comes down by itself', () => { const m = new Claw(3, stock(3)); m.start(); const ev = []; for (let i = 0; i < 60 * 45; i++) ev.push(...m.step(DT)); assert.ok(ev.includes('drop')); assert.equal(m.phase, 'rest'); });
test('whoever walks off while it holds a toy still wins it', () => {
  const m = new Claw(2, stock(2)), T = m.toys.filter((t) => Math.abs(t.x) < 0.3 && Math.abs(t.z) < 0.25).sort((a, b) => b.y - a.y)[0]; m.start(); m.x = T.x; m.z = T.z; m.drop(); const ev = []; for (let i = 0; i < 60 * 40 && !ev.includes('grab'); i++) ev.push(...m.step(DT));
  m.stop(); for (let i = 0; i < 60 * 40 && m.phase !== 'rest'; i++) ev.push(...m.step(DT)); assert.ok(ev.includes('win'), String(ev));
});
test('the toys stay in the box, out of the chute, and it is filled up again', () => {
  for (let s = 1; s <= 8; s++) { const m = new Claw(s, stock(s)); go(m, 0); m.refill(); for (let i = 0; i < 300; i++) m.step(DT); for (const t of m.toys) { assert.ok(!t.out); assert.ok(Math.abs(t.x) < IN.x && Math.abs(t.z) < IN.z && t.y > IN.floor && t.y < IN.top, `${s} ${t.i}`); assert.ok(t.x < CHUTE.x || t.z < CHUTE.z, `${s} ${t.i} in the chute`); } }
});
test('every toy can be won somewhere in a room', () => { const all = new Set(Array.from({ length: 10 }, (_, i) => stock(i, 16)).flat()); for (const p of PLUSH) assert.ok(all.has(p.id), p.id); });
