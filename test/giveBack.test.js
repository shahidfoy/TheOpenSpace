import test from 'node:test';
import assert from 'node:assert/strict';
import { giveBack } from '../src/render/uploads.js';

const can = !!ArrayBuffer.prototype.transfer;

test('numbers done with are handed back at once', { skip: !can }, () => {
  const a = new Float32Array(1000);
  assert.equal(giveBack(a), 4000);
  assert.equal(a.length, 0);
  assert.equal(giveBack(a), 0); // (and only once)
});
test('what is no array is left alone', () => {
  for (const v of [null, undefined, [], [1, 2], {}]) assert.equal(giveBack(v), 0);
});
