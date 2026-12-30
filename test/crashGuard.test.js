import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashGuard } from '../src/render/crashGuard.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('a visit that ends properly changes nothing', () => {
  const s = store(), g = new CrashGuard(s);
  g.playing(true); g.wipe();
  const h = new CrashGuard(s);
  assert.equal(h.fell, false); assert.equal(h.level, 0);
});
test('each crash is a step lighter, two at the most, and is told of once', () => {
  const s = store();
  new CrashGuard(s).playing(true);
  const a = new CrashGuard(s); assert.equal(a.fell, true); assert.equal(a.level, 1);
  const b = new CrashGuard(s); assert.equal(b.fell, false); assert.equal(b.level, 1);
  b.playing(true); const c = new CrashGuard(s); assert.equal(c.level, 2);
  c.playing(true); assert.equal(new CrashGuard(s).level, 2);
});
test('a long good stretch, over several visits, takes a step back', () => {
  const s = store(); let t = 0; const now = () => t;
  new CrashGuard(s, now).playing(true);
  for (let i = 0; i < 3; i++) { const g = new CrashGuard(s, now); assert.equal(g.level, 1); g.playing(true); t += 15 * 60000; g.wipe(); }
  assert.equal(new CrashGuard(s, now).level, 0);
});
test('a browser that keeps nothing still plays', () => {
  const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } }, g = new CrashGuard(bad);
  g.playing(true); g.wipe(); assert.equal(g.level, 0);
});
