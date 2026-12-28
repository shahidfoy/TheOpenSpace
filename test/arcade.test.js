import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { span, clipTo } from '../src/render/arcade/outside.js';
import { SANDBOX } from '../src/ui/arcadePlay.js';
import { ARCADES, GAMES, MAIN, REGULARS, PICKS, barred, pick, ROOM, REACH, plan, stand, cabinetAt } from '../src/data/arcades.js';

const R = 0.3; // how wide you are (parkour.js)
const box = (o, a, b) => { const t = Math.abs(Math.sin(o.yaw)) > 0.5; return { x0: o.x - (t ? b : a), x1: o.x + (t ? b : a), z0: o.z - (t ? a : b), z1: o.z + (t ? a : b) }; };
const things = (P) => [...P.cabs.map((c) => box(c, c.a || 0.4 * c.size, c.b || 0.4 * c.size)), ...P.cranes.map((c) => box(c, 0.64, 0.56)), ...P.decor.map((c) => box(c, c.a, c.b))];

test('the three named games stand in every arcade, each in its own cabinet', () => {
  assert.deepEqual(MAIN.map((g) => g.slug), ['notable-fishing-terrains', 'chickensandy', 'little-alchemy-2']);
  for (const A of ARCADES) {
    const { cabs } = plan(A);
    for (const g of MAIN) assert.equal(cabs.filter((c) => c.game === g && c.main).length, 1, `${A.id} ${g.slug}`);
    for (const g of REGULARS) assert.equal(cabs.filter((c) => c.game === g).length, 1, `${A.id} ${g.slug}`);
    assert.ok(cabs.filter((c) => !c.game.slug).length >= 6);
  }
});
test('no cabinet plays this game inside itself, or opens a page of Tamamo\'s', () => {
  for (const g of [...GAMES.filter((x) => x.slug), ...PICKS]) { assert.match(g.url, /^https:\/\//, g.name); assert.ok(!barred(g.url, 'localhost:5173'), g.name); }
  for (const u of ['https://theopenspace-app-gqqte.ondigitalocean.app', 'https://tamamogram.com/play', 'https://tamamogram.com/play/the-open-space']) assert.ok(barred(u), u);
  assert.ok(barred('http://localhost:5173/', 'localhost:5173'));
});
test('random play brings another game each time, and on a phone one made for fingers', () => {
  for (const touch of [false, true]) { const last = []; let was = null; for (let i = 0; i < 200; i++) { const g = pick(touch, Math.random, last); assert.notEqual(g.name, was); assert.ok(!touch || g.touch); was = g.name; } }
});
test('what runs in a cabinet can neither open a window nor take this one away', () => { assert.doesNotMatch(SANDBOX, /popups|top-navigation|downloads/); });
test('nothing in a room stands in anything else, or through a wall', () => {
  for (const A of ARCADES) {
    const T = things(plan(A));
    T.forEach((a, i) => {
      assert.ok(a.x0 >= -ROOM.w / 2 && a.x1 <= ROOM.w / 2 && a.z0 >= -ROOM.d && a.z1 <= 0, `${A.id} ${i} in the room`);
      for (const b of T.slice(i + 1)) assert.ok(a.x1 <= b.x0 + 0.01 || b.x1 <= a.x0 + 0.01 || a.z1 <= b.z0 + 0.01 || b.z1 <= a.z0 + 0.01, `${A.id} ${i} overlaps`);
    });
  }
});
test('every cabinet can be walked up to from the door, and is the one you are at there', () => {
  const S = 0.1;
  for (const A of ARCADES) {
    const P = plan(A), T = things(P), nx = Math.round(ROOM.w / S), nz = Math.round(ROOM.d / S), seen = new Uint8Array(nx * nz);
    const ok = (x, z) => Math.abs(x) < ROOM.w / 2 - R && z < -R && z > -ROOM.d + R && T.every((b) => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), z - Math.max(b.z0, Math.min(b.z1, z))) > R);
    const at = (x, z) => [Math.floor((x + ROOM.w / 2) / S), Math.floor(-z / S)], q = [at(0, -1.3)]; seen[q[0][1] * nx + q[0][0]] = 1;
    while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || seen[v * nx + u] || !ok((u + 0.5) * S - ROOM.w / 2, -(v + 0.5) * S)) continue; seen[v * nx + u] = 1; q.push([u, v]); } }
    const spots = [...P.cabs, ...P.cranes]; for (const c of spots) { const s = stand(c), [i, j] = at(s.x, s.z); assert.ok(seen[j * nx + i], `${A.id}: ${c.game.name} at ${c.x},${c.z}`); assert.equal(cabinetAt(spots, s.x, s.z), c); }
  }
  assert.ok(REACH > 0.7);
});
test('the arcades are in Shibuya, apart from each other, and their fronts where the map says they are', () => {
  const kx = 111320 * Math.cos(35.6595 * Math.PI / 180), kz = 110950;
  ARCADES.forEach((A, i) => {
    assert.ok(Math.hypot((A.lon - 139.7005) * kx - A.x, -(A.lat - 35.6595) * kz - A.z) < 40, A.id);
    for (const B of ARCADES.slice(i + 1)) assert.ok(Math.hypot(A.x - B.x, A.z - B.z) > 30);
  });
});
test('the street is drawn through the doors only when they are in view, and nothing this side of them', () => {
  const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000), at = (z) => { cam.position.set(0, 1.6, -6); cam.lookAt(0, 1.6, z); cam.updateMatrixWorld(); return span(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); };
  assert.equal(at(-12), null); const s = at(0); assert.ok(s && s[0] < 0 && s[2] > 0 && s[2] < 1);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0).applyMatrix4(cam.matrixWorldInverse); clipTo(cam.projectionMatrix, plane);
  const z = (p) => { const v = new THREE.Vector4(...p, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); return v.z / v.w; };
  assert.ok(z([0.5, 1, -0.1]) < -1); for (const p of [[0.5, 1, 0.1], [2, 0, 40], [-900, 500, 2400]]) assert.ok(z(p) > -1 && z(p) <= 1, p.join());
});
test('the featured games are somewhere else in every arcade, and never side by side', () => {
  const at = ARCADES.map((A) => plan(A).cabs.filter((c) => c.main).sort((a, b) => a.game.slug.localeCompare(b.game.slug)));
  at.forEach((m, i) => { for (const n of at.slice(i + 1)) m.forEach((c, k) => assert.ok(Math.hypot(c.x - n[k].x, c.z - n[k].z) > 0.7, c.game.name)); m.forEach((c, k) => { for (const o of m.slice(k + 1)) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > 3, `${i}: ${c.game.name} and ${o.game.name}`); }); });
});
