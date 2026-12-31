// EDEN'S SPEED, the plain parts of it: the animals' skins found beforehand, what is seen through the doorways, big things in pieces
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as THREE from 'three';
import { seen } from '../src/render/eden/sight.js';
import { chop, quickRays } from '../src/render/eden/chop.js';
import { keyOf, unpack } from '../src/render/eden/skins.js';
import { setLean } from '../src/render/lean.js';

registerHooks({ load: (u, c, next) => u.endsWith('/audio/audio.js') ? { format: 'module', shortCircuit: true, source: 'export const audio = {};' } : next(u, c) });
const { listen, shapes } = await import('../src/render/eden/fauna.js');

test('the skins found beforehand are those of today (else: node scripts/bake-skins.mjs)', () => {
  const file = (k) => unpack(new Uint8Array(zlib.inflateRawSync(fs.readFileSync(new URL(`../public/eden/skins-${k}.bin`, import.meta.url)))));
  setLean('mobile'); const small = file('small'), F0 = {}; let n = 0;
  listen((name, h, cells, S, F) => { n++; F0[name] = F; const B = small.get(keyOf(name, h, cells)); assert.ok(B, name); assert.equal(B.P.length, S.P.length, name); assert.deepEqual(B.I, S.I, name); for (let i = 0; i < S.P.length; i += 7) { assert.ok(Math.abs(B.P[i] - S.P[i]) < 2e-5, name); assert.ok(Math.abs(B.N[i] - S.N[i]) < 0.03, `${name} normal`); } });
  shapes(); assert.equal(n, small.size); setLean('high');
  // (the fine ones take long to find: that their points lie on the same shapes will do)
  const high = file('high'); assert.equal(high.size, small.size); for (const [k, { P }] of high) { const F = F0[k.split('|')[0]]; let off = 0; for (let i = 0; i < 600; i++) off += Math.abs(F(...P.slice(Math.floor(i * P.length / 1800) * 3, Math.floor(i * P.length / 1800) * 3 + 3))) > 0.0012; assert.ok(off < 12, `${k}: ${off}`); }
});

test('only the rooms whose doorways are in the picture are drawn', () => {
  const look = (x, y, z, tx, ty, tz) => { const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 300); c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.updateMatrixWorld(); const s = seen(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements, x, y, z); return s && [...s].sort().join(); };
  assert.equal(look(5, 2, 5, 11, 2, 11), 'atrium'); assert.equal(look(6, 2, 0, -10, 2, 0), 'atrium,garden'); assert.equal(look(0, 2, 8, 0, 2, -20), 'atrium,bridge');
  assert.equal(look(0, 2, -24, 0, 2, -44), 'bridge'); assert.equal(look(0, 2, -40, 0, 2, 0), 'atrium,bridge,hangar'); assert.equal(look(-26, 2, 0, -51, 3, -8), 'garden'); assert.equal(look(0, 2, -15, 0, 2, -30), 'bridge'); assert.equal(look(400, 2, 0, 0, 0, 0), null);
  for (let i = 0; i < 400; i++) { const x = Math.sin(i) * 11, z = Math.cos(i * 1.7) * 11; assert.ok(look(x, 2, z, x + Math.sin(i * 3), 2, z + Math.cos(i * 3)).includes('atrium')); }
});

test('a mesh in pieces is the same mesh', () => {
  const g = new THREE.PlaneGeometry(60, 60, 60, 60).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()), n = g.index.count; assert.ok(chop(m, 12)); assert.ok(m.children.length > 10); assert.equal([m, ...m.children].reduce((s, q) => s + q.geometry.index.count, 0), n);
  const i = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial(), 50); for (let k = 0; k < 50; k++) i.setMatrixAt(k, new THREE.Matrix4().setPosition(k * 2, 0, 0)); assert.ok(chop(i, 12)); assert.equal(i.count + i.children.reduce((s, q) => s + q.count, 0), 50); assert.ok(i.boundingSphere.radius < 9);
});

test('a ray at a solid in pieces hits just what it hit before', () => {
  const g = new THREE.TorusKnotGeometry(6, 1.6, 160, 16), a = new THREE.Mesh(g, new THREE.MeshBasicMaterial()), b = new THREE.Mesh(g, a.material), r = new THREE.Raycaster(); for (const m of [a, b]) { m.position.set(3, 1, -2); m.rotation.set(0.4, 1, 0); m.updateMatrixWorld(); } quickRays(b); let hits = 0;
  for (let i = 0; i < 300; i++) { r.ray.origin.set(Math.sin(i) * 14, Math.cos(i * 2.3) * 9, Math.cos(i * 1.3) * 14); r.ray.direction.set(3 + Math.sin(i * 5) * 5, 1, -2 + Math.cos(i * 7) * 5).sub(r.ray.origin).normalize(); r.far = 10 + i % 20; const A = r.intersectObject(a, false), B = r.intersectObject(b, false); hits += A.length; assert.deepEqual(B.map((h) => h.distance.toFixed(6)), A.map((h) => h.distance.toFixed(6))); if (B[0]) assert.equal(B[0].object, b); }
  assert.ok(hits > 100);
});
