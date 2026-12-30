import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { letGo, noted } from '../src/render/uploads.js';
import { roofsOf, railReach } from '../src/render/osm/tileKeep.js';

const shape = () => { const a = new THREE.BufferAttribute(new Float32Array(9), 3); a.onUpload(noted); return a; };

test('a shape the card has is let go at once', () => {
  const a = shape();
  a.onUploadCallback();
  letGo(a);
  assert.equal(a.array, null);
});

test('a shape not sent yet is let go as it goes', () => {
  const a = shape();
  letGo(a);
  assert.ok(a.array);
  a.onUploadCallback();
  assert.equal(a.array, null);
});

test('a shape changed since it was sent is kept until the change has gone', () => {
  const a = shape();
  a.onUploadCallback();
  a.needsUpdate = true;
  letGo(a);
  assert.ok(a.array, 'still there for the card to be sent');
  a.onUploadCallback();
  assert.equal(a.array, null);
});

test('the roofs of a tile are the same triangles with only their own points', () => {
  // five points; a wall on 0 1 2, two roofs on 1 3 4 and 4 3 2
  const P = new Float32Array([0, 0, 0, 1, 5, 1, 2, 6, 2, 3, 7, 3, 4, 8, 4]);
  const b = { count: 5, wallCount: 3, idx: new Uint32Array([0, 1, 2, 1, 3, 4, 4, 3, 2]), bid: new Uint32Array([9, 8, 7, 6, 5]) };
  const R = roofsOf(P, b);
  assert.equal(R.pos.length / 3, 4);
  [1, 3, 4, 4, 3, 2].forEach((v, i) => {
    const w = R.idx[i];
    assert.deepEqual([...R.pos.subarray(w * 3, w * 3 + 3)], [...P.subarray(v * 3, v * 3 + 3)]);
    assert.equal(R.bid[w], b.bid[v]);
  });
});

test('railways are built from further off the faster you go, on a train and in the air', () => {
  assert.equal(railReach(0, 0, false), 1400);
  assert.ok(railReach(30, 0, false) > railReach(5, 0, false));
  assert.ok(railReach(10, 0, true) > railReach(10, 0, false));
  assert.ok(railReach(0, 2000, false) >= 3200);
});
