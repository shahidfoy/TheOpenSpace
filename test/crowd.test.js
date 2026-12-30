// The people in the street: everyday ones, dressed for the weather, and every pose of theirs a sound one
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { CROWD, castOf, pickModel, suits, drawnHeight } from '../src/render/chars/crowdModels.js';
import { ACTS, actOf, beat, momentOf, seated } from '../src/render/chars/pedActs.js';
import { PedRig } from '../src/render/chars/pedRig.js';

test('only everyday people walk the streets, and their files are there', () => {
  for (const k of ['nemesia:pajamas', 'rachael:goth', 'jiangshi:maid', 'remi:rider', 'ao:gal', 'crowd:haku', 'remi:dress', 'himari:everyday']) assert.ok(!CROWD.some((e) => e.key === k), k);
  assert.equal(new Set(CROWD.map((e) => e.key)).size, CROWD.length);
  for (const e of CROWD) { assert.ok(fs.existsSync('public/characters/' + e.file), e.file); assert.ok(drawnHeight(e) >= 1.52 && drawnHeight(e) <= 1.84); }
  assert.ok(CROWD.filter((e) => e.key.startsWith('made:')).every((e) => fs.statSync('public/characters/' + e.file).size < 1.7e6), 'small enough to fetch');
});
test('every style has several models for women and for men, on a cold day and on a warm one; each model is worn', () => {
  for (const temp of [0, 14, 28]) for (const arch of ['casual', 'street', 'smart', 'office', 'y2k']) for (const fem of [true, false]) assert.ok(CROWD.filter((e) => e.fem === fem && suits(e, temp) && e.arch[arch]).length >= 2, `${arch} ${fem} ${temp}`);
  const seen = new Set(); for (const temp of [0, 28]) for (const arch of ['casual', 'street', 'smart', 'office', 'y2k', 'school']) for (let i = 0; i < 1500; i++) { const e = pickModel({ arch, sig: `${arch}${i * 7919}${temp}` }, CROWD, temp); assert.ok(suits(e, temp)); seen.add(e.key); }
  assert.deepEqual(CROWD.map((e) => e.key).filter((k) => !seen.has(k)), []);
});

// a plain rig, arms out, 1.6 m tall
function rig(v1) {
  const by = {}, f = v1 ? 1 : -1, root = new THREE.Group(), add = (n, p, x, y, z) => { const o = (by[n] = new THREE.Object3D()); o.position.set(x * f, y, z * f); (by[p] || root).add(o); };
  add('hips', null, 0, 0.9, 0); add('chest', 'hips', 0, 0.3, 0); add('neck', 'chest', 0, 0.17, 0); add('head', 'neck', 0, 0.07, 0);
  for (const [s, o] of [['left', 1], ['right', -1]]) {
    add(s + 'UpperLeg', 'hips', o * 0.08, -0.05, 0); add(s + 'UpperArm', 'chest', o * 0.12, 0.12, 0); add(s + 'LowerArm', s + 'UpperArm', o * 0.24, 0, 0); add(s + 'Hand', s + 'LowerArm', o * 0.23, 0, 0);
    for (const n of ['Index', 'Middle', 'Ring', 'Little']) { add(s + n + 'Proximal', s + 'Hand', o * 0.075, 0, 0.02); add(s + n + 'Intermediate', s + n + 'Proximal', o * 0.03, 0, 0); add(s + n + 'Distal', s + n + 'Intermediate', o * 0.02, 0, 0); }
    add(s + 'ThumbMetacarpal', s + 'Hand', o * 0.02, 0, 0.02); add(s + 'ThumbProximal', s + 'ThumbMetacarpal', o * 0.03, 0, 0.02); add(s + 'ThumbDistal', s + 'ThumbProximal', o * 0.02, 0, 0.01);
  }
  return new PedRig((n) => by[n], root, v1);
}
test('a phone is in the hand and its screen faces the eyes; whatever is held is within the fingers\' reach', () => {
  for (const v1 of [false, true]) for (const [k, act] of Object.entries(ACTS)) for (let i = 0; i < 24; i++) {
    const R = rig(v1), M = new THREE.Matrix4(); R.measure(); const eye = R.eye.clone();
    act.pose(R, beat(act, (i / 24) * act.loop, 0, M)); R.rig.updateMatrixWorld(true);
    for (const s of ['left', 'right']) for (const b of [R.side[s].up, R.side[s].lo, R.side[s].ha, R.head]) assert.ok(Math.abs(b.quaternion.length() - 1) < 1e-3, `${k}: a sound turn`);
    if (!act.hold) continue;
    const at = new THREE.Vector3().setFromMatrixPosition(M), n = new THREE.Vector3().setFromMatrixColumn(M, 2);
    assert.ok(R.fist('right', new THREE.Vector3()).distanceTo(at) < 0.075, `${k} at ${i}: in the hand`);
    if (['text', 'text2', 'film', 'sitText'].includes(k)) assert.ok(n.dot(eye.clone().sub(at).normalize()) > 0.99, `${k}: the screen to the eyes`);
    if (k === 'text2' || k === 'film') assert.ok(R.fist('left', new THREE.Vector3()).distanceTo(at) < 0.09, `${k}: both hands`);
  }
});
test('looking at the phone is looking down at it, most of the time', () => {
  let down = 0; for (let i = 0; i < 50; i++) { const R = rig(true); R.measure(); ACTS.text.pose(R, beat(ACTS.text, (i / 50) * 11, 0, new THREE.Matrix4())); R.rig.updateMatrixWorld(true); if (new THREE.Vector3(0, 0, 1).transformDirection(R.head.matrixWorld).y < -0.3) down++; }
  assert.ok(down > 35, String(down));
});
test('people go from one thing to another, and nothing that needs both hands with a bag in one', () => {
  const seen = new Set();
  for (let n = 0; n < 300; n++) { const p = { look: { arch: 'casual' }, bag: n % 2 ? {} : null, idle: n % 3 === 0, gait: n % 3 ? 1 : 0, phase: n, yaw: 0, pos: { x: 0, y: 0, z: 0 } };
    for (let t = 0; t < 300; t += 0.5) { momentOf(p, t); const a = actOf(p); assert.ok(a == null || ACTS[a]); assert.ok(!(p.bag && ACTS[a]?.left), a); if (p.gait) assert.ok(!['cross', 'hip', 'text2'].includes(a)); seen.add(a); } }
  for (const a of ['text', 'text2', 'call', 'pocket', 'cross', 'hip', 'cup', 'watch', null]) assert.ok(seen.has(a), String(a));
  assert.equal(actOf({ film: 1, act: 'text' }), 'film'); assert.equal(actOf({ weapon: 'bat', act: 'text' }), null); assert.equal(actOf({ sit: 1, act: 'text' }), 'lap');
});
test('of two who talk, one talks at a time', () => {
  const a = { phase: 1, chat: true, idle: true, gait: 0, pos: { x: 0, y: 0, z: 0 } }, b = { ...a, phase: 4 }; a.buddy = b; b.buddy = a; let both = 0, one = 0;
  for (let t = 0; t < 200; t += 0.7) { momentOf(a, t); momentOf(b, t); const n = [a, b].filter((p) => p.act === 'talk').length; if (n === 2) both++; if (n === 1) one++; }
  assert.equal(both, 0); assert.ok(one > 200);
  const c = {}, d = {}; for (let t = 0; t < 90; t += 0.7) { seated(c, t, 0, 3); seated(d, t, 1, 3); assert.ok(!(c.act === 'sitTalk' && d.act === 'sitTalk')); assert.ok(ACTS[c.act].sit); }
});
test('a visit has most of the cast, never all of it, and always enough for every style and weather', () => {
  const met = new Set(); let least = 99;
  for (let i = 0; i < 40; i++) { const c = castOf(); least = Math.min(least, c.length); assert.ok(c.length < CROWD.length); c.forEach((e) => met.add(e.key));
    for (const t of [0, 14, 28]) for (const fem of [true, false]) assert.ok(c.some((e) => e.elder && e.fem === fem && suits(e, t))); }
  assert.ok(least >= 30, String(least)); assert.equal(met.size, CROWD.length);
});
