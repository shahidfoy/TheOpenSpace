import test from 'node:test'; import assert from 'node:assert/strict'; import { register } from 'node:module';
// (its style sheet is the bundler's to read)
register('data:text/javascript,' + encodeURIComponent("export async function load(u, c, n) { return u.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : n(u, c); }"));
const { busy } = await import('../src/ui/busy.js');

test('the ring turns for as long as anything is still coming', async () => {
  assert.equal(busy.active, false);
  const a = busy.start('one'), b = busy.start('two'); a(); a(); // (said twice, it counts once)
  assert.equal(busy.active, true); b(); assert.equal(busy.active, false);
  let ok; const p = busy.during(new Promise((r) => { ok = r; }), 'three'); assert.equal(busy.active, true); ok(7); assert.equal(await p, 7); await null; assert.equal(busy.active, false);
});
test('and stops when it fails', async () => { await assert.rejects(busy.during(Promise.reject(new Error('gone')), 'four')); await null; assert.equal(busy.active, false); });
