import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { registerHooks } from 'node:module';
import { BladeKit, KIT, FOOT } from '../src/render/chars/bladeKit.js';
import { CLASSES } from '../src/render/chars/classes.js';
import { clean } from '../src/sim/together.js';

// (the controller makes sounds; there are none here)
registerHooks({ load: (u, c, next) => u.endsWith('/audio/audio.js') ? { format: 'module', shortCircuit: true, source: 'export const audio = { play() {} };' } : next(u, c) });
const { Parkour, SWIFT } = await import('../src/render/chars/parkour.js');
const { StreetParkour } = await import('../src/render/osm/streetParkour.js');
const { WALL, wallAngles, standOnWall, runnable } = await import('../src/render/chars/wallRun.js');

// THE AWAKENED WALL RUN, the swift pace, and dashes (chars/wallRun.js, parkour.js, bladeKit.js), without a picture

const body = () => ({ height: 1.65, actions: {}, root: new THREE.Group(), currentName: '', play(n) { this.currentName = n; }, scrub() {}, done: () => true, update() {}, vrm: { humanoid: { getNormalizedBoneNode: () => null } } });
const DT = 1 / 60, NONE = { move: { x: 0, y: 0 } }, on = (x, y, more = {}) => ({ move: { x, y }, ...more });
// a street with a house 30 m wide and `tall` high, its face at z = 5, you in front of it looking at it (camYaw 180: forward is +z)
const block = (x0, x1, z0, z1, y1, y0 = 0, more = {}) => ({ kind: 'solid', poly: new Float32Array([x0, z0, x1, z0, x1, z1, x0, z1]), min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), ...more });
function street(boxes, at = [0, 0, 0]) {
  const P = new StreetParkour(body(), () => 0, (b) => b.max.y); P.pace(SWIFT); P.spawn(new THREE.Vector3(...at), 0);
  const go = (I, s, each) => { for (let t = 0; t < s; t += DT) { P.update(DT, I, { boxes, camYaw: Math.PI, killY: -50, spawn: { pos: new THREE.Vector3(), yaw: 0 } }); if (each?.(P) === false) break; } return P; };
  go(NONE, 0.2); return { P, go };
}

test('at the swift pace you run and sprint faster than on Eden', () => {
  const { P, go } = street([]); go(on(0, 1), 1); assert.ok(Math.abs(P.vel.z - SWIFT.run) < 0.2, `${P.vel.z}`);
  go(on(0, 1, { boost: 1 }), 1); assert.ok(Math.abs(P.vel.z - SWIFT.sprint) < 0.2, `${P.vel.z}`);
  P.awake = true; go(on(0, 1, { boost: 1 }), 1); assert.ok(P.vel.z > SWIFT.sprint * 1.1);
  const Q = new Parkour(body()); assert.ok(Q.sprint < SWIFT.sprint && Q.run < SWIFT.run);
});
test('out of a dash you sprint on for as long as the stick is held', () => {
  const { P, go } = street([]); go(on(0, 1), 0.5); P.flow = true; go(on(0, 1), 1); assert.ok(P.vel.z > SWIFT.sprint - 0.3);
  go(NONE, 0.4); assert.equal(P.flow, false); go(on(0, 1), 1); assert.ok(P.vel.z < SWIFT.run + 0.2);
});
test('up on the roof after a wall run, friends are told of no wall any more', async () => {
  const { bodyLine } = await import('../src/render/chars/bodyNet.js'); let ran = 0;
  const { P, go } = street([block(-15, 15, 5, 25, 12)]); P.awake = true;
  go(on(0, 1, { boost: 1 }), 6, (Q) => { const a = bodyLine(Q, Q.ch, null); if (Q.state === 'wallrun') { ran++; assert.ok(Number.isFinite(a[4])); } else assert.equal(a[4], null, Q.state); return !(ran && Q.grounded); });
  assert.ok(ran > 5); assert.ok(P.pos.y > 11.5 && P.grounded); assert.equal(P.wr, null);
});
test('not awakened, a tall wall is climbed, slowly', () => {
  const { P, go } = street([block(-15, 15, 5, 25, 40)]); go(on(0, 1, { boost: 1 }), 2); assert.equal(P.state, 'climb'); assert.ok(P.pos.y < 6);
});
test('awakened you run straight up it and over the top on to the roof', () => {
  const { P, go } = street([block(-15, 15, 5, 25, 40)]); P.awake = true; let top = 0, seen = false;
  go(on(0, 1, { boost: 1 }), 6, (q) => { seen ||= q.state === 'wallrun'; top = Math.max(top, q.vel.y); return !(q.grounded && q.pos.y > 39); });
  assert.ok(seen); assert.ok(top > WALL.up - 1, `${top}`); assert.ok(P.grounded && Math.abs(P.pos.y - 40) < 0.1, `${P.pos.y} ${P.state}`); assert.ok(P.pos.z > 5);
});
test('along it you run sideways, hardly rising, and off its end with your speed', () => {
  const { P, go } = street([block(-15, 15, 5, 25, 40)], [-10, 0, 3]); P.awake = true;
  go(on(0, 1, { boost: 1 }), 0.6); assert.equal(P.state, 'wallrun'); const y = P.pos.y, x = P.pos.x;
  go(on(-1, 0), 0.8); assert.equal(P.state, 'wallrun'); assert.ok(P.pos.x - x > 6, `${P.pos.x - x}`); assert.ok(P.pos.y - y < 3.5, `${P.pos.y - y}`);
  go(on(-1, 0), 4, (q) => q.state === 'wallrun'); assert.equal(P.state, 'air'); assert.ok(P.pos.x > 15 && P.vel.x > 6, `${P.pos.x} ${P.vel.x}`);
});
test('a jump kicks you off it, to the wall across the street', () => {
  const { P, go } = street([block(-15, 15, 5, 25, 40), block(-15, 15, -20, -2, 40)]); P.awake = true; go(on(0, 1, { boost: 1 }), 1.2);
  const z = P.pos.z; assert.equal(P.state, 'wallrun'); go(on(0, 0, { jump: 1 }), DT); assert.equal(P.state, 'air'); assert.ok(P.vel.z < -6 && P.vel.y > 7); assert.equal(P.airJumps, 1);
  go(on(0, -1), 1.5, (q) => q.state !== 'wallrun'); assert.equal(P.state, 'wallrun'); assert.ok(P.pos.z < z - 5);
});
test('it goes on across a joint between two houses and up a taller block set on a lower one', () => {
  const { P, go } = street([block(-15, 0, 5, 25, 40), block(0, 15, 5.3, 25, 40)], [-8, 0, 3]); P.awake = true; go(on(0, 1, { boost: 1 }), 0.5); go(on(-1, 0), 1.2);
  assert.equal(P.state, 'wallrun'); assert.ok(P.pos.x > 2 && P.pos.z > 4.8, `${P.pos.x} ${P.pos.z}`);
  const B = street([block(-15, 15, 5, 25, 12), block(-15, 15, 5.2, 25, 40, 12)]); B.P.awake = true; B.go(on(0, 1, { boost: 1 }), 2.6); assert.equal(B.P.state, 'wallrun'); assert.ok(B.P.pos.y > 14, `${B.P.pos.y}`);
});
test('something that hangs over the wall does not hold you there: off you come', () => {
  const lid = block(-15, 15, 2, 6, 10.5, 9), { P, go } = street([block(-15, 15, 5, 25, 40), lid]); P.awake = true; let hung = 0;
  go(on(0, 1, { boost: 1 }), 3, (q) => { if (q.state === 'wallrun' && q.pos.y > 7) hung += DT; return !(hung > 0 && q.state !== 'wallrun'); });
  assert.ok(hung > 0 && hung < 0.6, `${hung}`); assert.equal(P.state, 'air'); assert.ok(P.vel.z < -3, `${P.vel.z}`);
});
test('let go of the stick, or run out of it, and you come off', () => {
  const { P, go } = street([block(-15, 15, 5, 25, 40)]); P.awake = true; go(on(0, 1, { boost: 1 }), 1.2); go(NONE, 0.9); assert.notEqual(P.state, 'wallrun');
  const B = street([block(-15, 15, 5, 25, 40)]); B.P.awake = true; B.go(on(0, 1, { boost: 1 }), 1.2); B.P.awake = false; B.go(on(0, 1), DT * 2); assert.notEqual(B.P.state, 'wallrun');
});
test('nothing that is no wall is run up', () => {
  for (const more of [{ fence: true }, { thin: true }, { car: {} }, { rail: true }, { kind: 'post' }, { smooth: true }]) assert.equal(runnable(block(0, 1, 0, 1, 9, 0, more)), false, Object.keys(more)[0]);
  const { P, go } = street([block(-15, 15, 5, 25, 1.2)]); P.awake = true; go(on(0, 1), 1.5); assert.ok(P.pos.y > 1.1); // (a low one you vault)
});
test('in the training sim too: walls of boxes', () => {
  const floor = block(-50, 50, -50, 50, 0, -1), P = new Parkour(body()); P.pace(SWIFT); P.spawn(new THREE.Vector3(0, 0, 0), 0); P.awake = true;
  const boxes = [floor, block(-5, 5, 5, 9, 14)]; for (let t = 0; t < 4 && !(P.grounded && P.pos.y > 13); t += DT) P.update(DT, on(0, 1, { boost: 1 }), { boxes, camYaw: Math.PI, killY: -50, spawn: { pos: new THREE.Vector3(), yaw: 0 } });
  assert.ok(Math.abs(P.pos.y - 14) < 0.1, `${P.pos.y} ${P.state}`);
});
test('there is room behind somebody in the open, and none in a wall or beyond one', () => {
  const { P } = street([block(-15, 15, 5, 25, 40), block(4, 4.4, -5, 5, 3)]); assert.equal(P.roomAt(0, 3), true); assert.equal(P.roomAt(0, 5.1), false); assert.equal(P.roomAt(7, 0), false);
});
test('on the wall the feet are to it and the head is away from it', () => {
  const W = { n: new THREE.Vector3(0, 0, -1), dir: new THREE.Vector3(0, 1, 0) }, [na, ga] = wallAngles(W), root = new THREE.Group(); standOnWall(root, na, ga, 1, 0.3, 1.6);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(root.quaternion), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
  assert.ok(up.z < -0.99, `${up.toArray()}`); assert.ok(fwd.y > 0.99, `${fwd.toArray()}`); assert.ok(root.position.z > 0.2);
});
test('three dashes, soon back, sooner for a cut that lands; the mech keeps its two slow ones', () => {
  for (const c of CLASSES) {
    const K = new BladeKit(c); assert.equal(K.dashes, 3); for (let i = 0; i < 3; i++) K.useDash(); assert.equal(K.canDash(), false);
    for (let t = 0; t < FOOT.dashCd + 0.05; t += DT) K.update(DT); assert.equal(K.dashes, 1); const cd = K.dashCd; K.swordHit(); assert.ok(K.dashCd < cd);
  }
  const M = new BladeKit(); assert.equal(M.dashes, KIT.dashN); M.useDash(); assert.equal(M.dashCd, KIT.dashCd); M.swordHit(); assert.equal(M.dashCd, KIT.dashCd);
});
test('how a friend stands on a wall comes over the net as two numbers, or not at all', () => {
  const w = (a) => clean({ k: 'street', n: 'x', la: 35.6, lo: 139.7, y: 5, yaw: 0, a })?.a;
  assert.deepEqual(w(['sprint', 0.5, 1, 1, 0.5, 1.57]).slice(0, 6), ['sprint', 0.5, 1, 1, 0.5, 1.57]); assert.equal(w(['run', 0, 1, 0]).length, 4); assert.equal(w(['run', 0, 1, 0, 'x', {}]).length, 4);
});
