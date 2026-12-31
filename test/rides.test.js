import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { limb } from '../src/render/drive/ride.js';
import { pushFoot } from '../src/render/drive/skate.js';
import { deckAt } from '../src/render/drive/skateboard.js';
import { skin } from '../src/render/drive/vehicleParts.js';
import { bikesOf, SETS } from '../src/render/osm/streetRides.js';
import { BIKES, VEH_NAME, kindOf } from '../src/data/vehicles.js';

test('a limb ends where it is asked to, or says by how much it falls short', () => {
  const root = new THREE.Group(), up = new THREE.Object3D(), lo = new THREE.Object3D(), end = new THREE.Object3D();
  root.add(up); up.position.set(0, 1, 0); up.add(lo); lo.position.set(0, -0.4, 0); lo.add(end); end.position.set(0, -0.4, 0); root.updateMatrixWorld(true);
  const rest = new THREE.Quaternion(), reach = (x, y, z) => { const t = new THREE.Vector3(x, y, z); const s = limb(up, lo, end, t, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1), rest.clone(), rest, 1); root.updateMatrixWorld(true); return [s, new THREE.Vector3().setFromMatrixPosition(end.matrixWorld).distanceTo(t)]; };
  for (const t of [[0.2, 0.5, 0.1], [0, 0.3, -0.2], [-0.3, 0.6, 0.3]]) { const [s, d] = reach(...t); assert.equal(s, 0); assert.ok(d < 1e-3, `${d}`); }
  const [s, d] = reach(0, 0, 0); assert.ok(Math.abs(s - 0.2) < 0.01 && Math.abs(d - 0.2) < 0.01);
});

test('a push on the skateboard: off the board, along the street, back on, and never jumping', () => {
  const p = new THREE.Vector3(), was = pushFoot(0, new THREE.Vector3()).clone(), start = was.clone(); let ground = 0;
  assert.ok(Math.abs(start.y - deckAt(0, start.z)) < 1e-6);
  for (let i = 1; i <= 200; i++) { pushFoot(i / 200, p); assert.ok(p.distanceTo(was) < 0.05, `at ${i / 200}: ${p.distanceTo(was)}`); assert.ok(p.y >= -1e-9); if (p.y < 1e-6) { ground++; assert.ok(p.x > 0.2, 'beside the board, not through it'); } was.copy(p); }
  assert.ok(ground > 50); assert.ok(p.distanceTo(start) < 1e-6);
});

test('a skin turns itself to face the way it is asked to', () => {
  const rows = [[[0, 0, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 1]]];
  for (const R of [rows, rows.map((r) => [...r].reverse())]) for (const s of [1, -1]) assert.equal(Math.sign(skin(R, { face: [0, s, 0] }).attributes.normal.getY(0)), s);
});

test('the bikes of a rack are the street’s own, each on its place', () => {
  const L = bikesOf({ t: 'bike_rack', x: 10, z: 20, a: Math.PI / 2 }, 0.1); assert.equal(L.length, SETS.bike_rack.at.length * 6);
  SETS.bike_rack.at.forEach((a, k) => { const [type, x, z, , lift, seed] = L.slice(k * 6); assert.ok(type === 6 || type === 37); assert.ok(Math.abs(x - 10) < 1e-9 && Math.abs(z - (20 - a)) < 1e-9); assert.equal(lift, 0.1); assert.ok(seed >= 0 && seed < 1); });
  assert.deepEqual(bikesOf({ t: 'lamp', x: 0, z: 0, a: 0 }, 0), []);
});

test('the skateboard is a bike of yours by name and kind', () => {
  assert.ok(BIKES.includes('skateboard') && VEH_NAME.skateboard); assert.equal(kindOf('skateboard'), 'bike');
});

test('whatever can be found in the street has a name to ask by', () => {
  for (const t of ['bicycle', 'moped', 'tokyotaxi', 'bus', 'kei', 'van', 'minivan', 'truck', 'jpambulance', 'police']) assert.ok(VEH_NAME[t], t);
});
