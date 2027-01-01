import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// (npcVrm.js needs a browser: the key alone is read out of it)
const src = readFileSync(new URL('../src/render/chars/npcVrm.js', import.meta.url), 'utf8');
const faceKey = new Function(`return ${src.match(/export const faceKey = (.*);/)[1]}`)();
const eye = (o) => ({ from: 'ab12', w: 1024, h: 1024, box: [0, 0, 1, 0.5], col: '#ffffff', solid: true, ...o });

test('the same parts make the same picture', () => {
  assert.equal(faceKey([eye(), eye({ from: 'cd34' })], 512), faceKey([eye(), eye({ from: 'cd34' })], 512));
});
test('another eye, colour, stretch, size or order makes another', () => {
  const key = faceKey([eye(), eye({ from: 'cd34' })], 512);
  for (const other of [[eye({ from: 'ffff' }), eye({ from: 'cd34' })], [eye({ col: '#ff0000' }), eye({ from: 'cd34' })], [eye({ box: [0, 0, 1, 0.6] }), eye({ from: 'cd34' })], [eye({ solid: false }), eye({ from: 'cd34' })], [eye({ from: 'cd34' }), eye()]]) assert.notEqual(faceKey(other, 512), key);
  assert.notEqual(faceKey([eye(), eye({ from: 'cd34' })], 1024), key);
});
test('a part whose picture is not known is never shared', () => {
  assert.equal(faceKey([eye(), eye({ from: undefined })], 512), null);
});
