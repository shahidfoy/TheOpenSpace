import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { onlyShown, resting } from '../src/render/liveMatrices.js';
import { poolMeshes } from '../src/render/osm/meshCells.js';

const at = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).toArray();
function set() {
  const root = onlyShown(new THREE.Group()), zone = new THREE.Group(), still = resting(new THREE.Group()), a = new THREE.Group(), b = new THREE.Mesh();
  root.add(zone); zone.add(still); still.add(a); a.add(b); a.position.x = 1; b.position.x = 2;
  return { root, zone, still, a, b };
}

test('a group at rest is put in place, hidden parts too, and follows what it hangs on', () => {
  const { root, zone, still, b } = set();
  b.visible = false; root.updateMatrixWorld();
  assert.deepEqual(at(b), [3, 0, 0]);
  zone.position.z = 5; root.updateMatrixWorld(); assert.deepEqual(at(b), [3, 0, 5]);
  still.position.y = 7; root.updateMatrixWorld(); assert.deepEqual(at(b), [3, 7, 5]);
});
test('moved while hidden, it is in its place when shown again', () => {
  const { root, zone, still, b } = set();
  root.updateMatrixWorld(); still.visible = false; zone.position.z = 5; root.updateMatrixWorld();
  still.visible = true; root.updateMatrixWorld(); assert.deepEqual(at(b), [3, 0, 5]);
});
test('what is hung up in it later, at any depth, gets its place', () => {
  const { root, still, a } = set(); root.updateMatrixWorld();
  const c = new THREE.Group(), d = new THREE.Mesh(); c.add(d); c.position.x = 10; d.position.x = 4; a.add(c);
  root.updateMatrixWorld(); assert.deepEqual(at(d), [15, 0, 0]);
  const e = new THREE.Mesh(); e.position.x = 1; c.add(e); root.updateMatrixWorld(); assert.deepEqual(at(e), [12, 0, 0]);
  assert.equal(still._stir, false);
});
test('pooled meshes keep their own triangles over one set of points', () => {
  const mat = new THREE.MeshBasicMaterial(), L = [1, 2, 3].map((s) => new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat));
  for (const m of L) { m.geometry.clearGroups(); m.geometry.computeBoundingSphere(); }
  const tri = (m) => { const g = m.geometry, p = g.attributes.position, r = g.drawRange, out = []; for (let i = 0; i < Math.min(r.count, g.index.count); i++) { const v = g.index.getX(r.start + i); out.push(p.getX(v), p.getY(v), p.getZ(v)); } return out; };
  const before = L.map(tri); poolMeshes(L);
  assert.deepEqual(L.map(tri), before);
  assert.equal(L[0].geometry.attributes.position, L[2].geometry.attributes.position);
  assert.ok(L[0]._many && L[0]._many === L[2]._many);
});
