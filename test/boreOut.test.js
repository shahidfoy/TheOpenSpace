// what stands in a tunnel is taken out of a building's walls, and nothing else (boreOut.js)
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boreOut } from '../src/render/osm/boreOut.js';
import { hall } from '../src/render/osm/hallCut.js';

const area = (g) => { const P = g.attributes.position.array, I = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0; for (let t = 0; t < I.length; t += 3) { a.fromArray(P, I[t] * 3); b.fromArray(P, I[t + 1] * 3); c.fromArray(P, I[t + 2] * 3); s += b.sub(a).cross(c.sub(a)).length() / 2; } return s; };
const wall = (z, x0 = -20, x1 = 20) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, 0, z, x1, 0, z, x1, 30, z, x0, 30, z]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2, 0, 2, 3]), 1)); return g; };
// a tunnel along z at height 10, 5.3 m wide and 6.1 m high
const P = [{ x: 0, z: -40 }, { x: 0, z: 0 }, { x: 0, z: 40 }], H = hall(P, P.map(() => [-1, 0]), [10, 10, 10], -2.65, 2.65);
const g = wall(5); assert.equal(boreOut(g, [H]), 2); assert.ok(Math.abs(area(g) - (1200 - 5.3 * 6.1)) < 0.01, `${area(g)}`);
for (const a of Object.values(g.attributes)) assert.equal(a.count, g.attributes.position.count);
assert.equal(g.attributes.normal.array.constructor, Int8Array); assert.equal(g.attributes.normal.normalized, true);
// one beside it, and one past its end, are left as they are
for (const w of [wall(5, 3, 20), wall(60)]) { const was = w.index; assert.equal(boreOut(w, [H]), 0); assert.equal(w.index, was); }
console.log('boreOut: ok');
