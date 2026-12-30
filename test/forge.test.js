// The character builder's worker can be stopped by the device at any moment: nobody is left waiting for it (creator/forge.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../src/creator/recipe.js';

const made = []; let plan = [], locks = new Map(); // plan: what each worker does with what it is asked, in turn
class Worker {
  constructor() { this.does = plan.shift() || 'answers'; made.push(this); }
  postMessage(m) {
    if (m.lock) { if (this.does === 'is gone') { setTimeout(() => this.onerror({ message: '404' }), 1); return; } this.lock = m.lock; setTimeout(() => this.onmessage({ data: { here: true } }), 0); setTimeout(() => this.onmessage({ data: { held: true } }), 1); return; }
    if (this.does === 'dies') setTimeout(() => locks.get(this.lock)?.(), 5); else if (this.does === 'errs') setTimeout(() => this.onmessage({ data: { id: m.id, error: 'no memory' } }), 1); else if (this.does === 'answers') setTimeout(() => this.onmessage({ data: { id: m.id, bytes: new ArrayBuffer(8) } }), 1);
  }
  terminate() { this.gone = true; }
}
Object.assign(globalThis, { Worker, matchMedia: () => ({ matches: true }), OffscreenCanvas: class { getContext() { return {}; } } });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { deviceMemory: 4, locks: { request: (n, f) => new Promise((ok) => { locks.set(n, () => ok(f())); }) } } });
const { forge, rest } = await import('../src/creator/forge.js');
const fresh = (...p) => { rest(); made.length = 0; plan = p; };

test('a builder stopped without a word is replaced, and the character is still made', async () => {
  fresh('dies', 'answers'); assert.equal((await forge(draw(1))).byteLength, 8); assert.equal(made.length, 2); assert.ok(made[0].gone);
});
test('one that goes wrong is tried once more, and then it is said', async () => {
  fresh('errs', 'answers'); assert.equal((await forge(draw(2))).byteLength, 8);
  fresh('errs', 'dies'); await assert.rejects(forge(draw(3)), /stopped by the device/); assert.equal((await forge(draw(3))).byteLength, 8, 'and it can be asked for again');
});
test('one that never answers is given up', async (t) => {
  fresh('sleeps', 'answers'); t.mock.timers.enable({ apis: ['setTimeout'] }); const p = forge(draw(4)); for (let i = 0; i < 60; i++) { for (let k = 0; k < 10; k++) await Promise.resolve(); t.mock.timers.tick(1000); } assert.equal((await p).byteLength, 8); assert.ok(made[0].gone);
});
test('on a phone a fresh builder takes over now and then', async () => {
  fresh(); for (let i = 0; i < 25; i++) await forge(draw(100 + i)); assert.equal(made.length, 3); assert.equal(made.filter((w) => !w.gone).length, 1); rest();
});
test('the game was updated since the page was opened, and no fresh builder can be had: the old one carries on', async () => {
  fresh('answers', ...Array(9).fill('is gone')); for (let i = 0; i < 35; i++) assert.equal((await forge(draw(200 + i))).byteLength, 8); assert.ok(made.length > 2); assert.ok(!made[0].gone); rest(); assert.ok(made.every((w) => w.gone));
});
test('with no builder at all it is said that its files are gone', async () => {
  fresh('is gone', 'is gone', 'is gone'); await assert.rejects(forge(draw(300)), (e) => e.gone === true);
});
