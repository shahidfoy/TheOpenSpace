// HOW THE SHIP'S ANIMALS MOVE: paws that are down stay down, nothing goes through the floor or comes apart, and every habit has its turn
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Gait, bones } from '../src/render/eden/petMoves.js';
import { PetMind } from '../src/sim/petMind.js';

const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647), P = new THREE.Vector3(), W = (o) => o.getWorldPosition(P).clone();
const put = (B, M, S) => { B.root.position.set(M.x, M.y, M.z); B.root.rotation.y = M.yaw; B.root.scale.setScalar(S); B.root.updateMatrixWorld(true); };
for (const fox of [false, true]) {
  const S = fox ? 1.75 : 1.3;
  { // walking straight and round: a paw on the floor holds its place
    const B = bones(fox), G = new Gait(B, { fox, scale: S, seed: 0.3 }), M = { x: 0, y: 0, z: 0, yaw: 0, v: 0, act: 'walk', hop: null }; let slid = 0, n = 0, was = null, steps = 0;
    for (let i = 0; i < 60 * 8; i++) { M.v += (0.75 - M.v) * 0.06; if (i > 240) M.yaw += 0.012; M.x += (Math.sin(M.yaw) * M.v) / 60; M.z += (Math.cos(M.yaw) * M.v) / 60; G.step(1 / 60, M, null); put(B, M, S); const now = ['P-1', 'P1', 'E-1', 'E1'].map((k) => W(B.J[k])), down = ['fl', 'fr', 'bl', 'br'].map((q) => G.foot[q].s < 0); if (was && i > 60) now.forEach((p, k) => { if (down[k] && was.down[k]) { slid += Math.hypot(p.x - was.now[k].x, p.z - was.now[k].z); n++; } else if (down[k] !== was.down[k]) steps++; }); was = { now, down }; }
    assert.ok((slid / n) * 60 < 0.09, `a paw that is down slides ${((slid / n) * 60).toFixed(3)} m/s (${fox ? 'fox' : 'cat'})`); assert.ok(steps > 60, `steps: ${steps}`);
  }
  { // walking, the paws come down hind, front of that side, hind, front, and a hind one close by the print of its front one; trotting, by opposite pairs
    for (const v of [0.95, 1.85]) { if (!fox && v > 1) continue; const B = bones(fox), G = new Gait(B, { fox, scale: S, seed: 0.3 }), M = { x: 0, y: 0, z: 0, yaw: 0, v, act: 'walk', hop: null }, L = [], on = {}; for (let i = 0; i < 600; i++) { M.z += v / 60; G.step(1 / 60, M, null); for (const q of ['bl', 'fl', 'br', 'fr']) { const d = G.foot[q].s < 0; if (d && on[q] === false && i > 200) L.push([q, i, G.foot[q].at[1]]); on[q] = d; } }
      if (v < 1) { const o = L.map((q) => q[0]).join(' '); assert.ok('bl fl br fr '.repeat(40).includes(o), `out of order: ${o}`); const off = L.filter((q) => q[0] === 'bl').slice(1).map((b) => Math.min(...L.filter((q) => q[0] === 'fl').map((f) => Math.abs(f[2] - b[2])))); assert.ok(Math.max(...off) < 0.1, `hind paws fall ${Math.max(...off).toFixed(2)} m from the front ones' prints`); }
      else for (const b of L.filter((q) => q[0] === 'bl').slice(1, -1)) assert.ok(L.some((f) => f[0] === 'fr' && Math.abs(f[1] - b[1]) < 4)); }
  }
  { // every pose, and every change of pose: whole numbers, no joint under the floor, the paws within a finger of it
    const B = bones(fox), G = new Gait(B, { fox, scale: S, seed: 0.6 }), M = { x: 0, y: 0, z: 0, yaw: 0, v: 0, act: 'sit', hop: null }; 
    for (const act of ['sit', 'wash', 'look', 'watch', 'sleep', 'stretch', 'play', 'sit', 'pet', 'sleep', 'walk', ...(fox ? [] : ['loaf', 'yawn', 'knead', 'sleep', 'roll', 'sit', 'rub', 'weave', 'roll', 'walk'])]) { M.act = act; for (let i = 0; i < 60 * 5; i++) { G.step(1 / 60, M, null); put(B, M, S); B.root.traverse((o) => { const p = W(o); assert.ok(Number.isFinite(p.x + p.y + p.z), act); assert.ok(p.y > -0.012, `${act}: ${Object.keys(B.J).find((k) => B.J[k] === o)} at ${p.y.toFixed(3)}`); }); if (i === 290 && !['play', 'wash', 'pet', 'knead', 'roll'].includes(act)) for (const [k, y] of [['P-1', 0.036], ['P1', 0.036], ['E-1', 0.022], ['E1', 0.022]]) assert.ok(Math.abs(W(B.J[k]).y / S - y) < 0.022, `${act} ${k}: ${(W(B.J[k]).y / S).toFixed(3)}`); } }
  }
}
for (const fox of [true, false]) { // at full speed they gallop: all four paws are off the floor twice in a stride, it lands on each, and nothing goes through the floor
  const top = fox ? 3.2 : 2.2, B = bones(fox), S = fox ? 1.75 : 1.3, G = new Gait(B, { fox, scale: S, seed: 0.3 }), M = { x: 0, y: 0, z: 0, yaw: 0, v: 0, act: 'walk', hop: null }; let up = 0, flights = 0, n = 0, strides = 0, was = 4, ph = 0, slid = 0, m = 0, old = null; const put1 = new Set();
  for (let i = 0; i < 60 * 8; i++) { M.v += (top - M.v) * 0.06; M.yaw += i > 240 ? 0.01 : 0; M.x += (Math.sin(M.yaw) * M.v) / 60; M.z += (Math.cos(M.yaw) * M.v) / 60; G.step(1 / 60, M, null); put(B, M, S); B.root.traverse((o) => { const p = W(o); assert.ok(Number.isFinite(p.x + p.y + p.z)); assert.ok(p.y > -0.02, `galloping: ${p.y.toFixed(3)}`); });
    const D = ['fl', 'fr', 'bl', 'br'].map((q) => G.foot[q].s < 0), at = ['P-1', 'P1', 'E-1', 'E1'].map((k) => W(B.J[k])), down = D.filter(Boolean).length; if (i > 120) { n++; if (!down) { up++; if (was) flights++; } if (G.ph < ph) strides++; D.forEach((d, k) => { if (d) put1.add(k); if (d && old?.D[k]) { slid += Math.hypot(at[k].x - old.at[k].x, at[k].z - old.at[k].z); m++; } }); } was = down; ph = G.ph; old = { D, at }; }
  assert.ok(G.gal > 0.95); assert.equal(put1.size, 4); assert.ok(up / n > 0.12 && up / n < 0.5, `in the air ${(up / n).toFixed(2)}`); assert.ok(flights / strides > 1.6, `${flights} flights in ${strides} strides`); assert.ok((slid / m) * 60 < 0.6, `paws slide ${((slid / m) * 60).toFixed(2)} m/s`);
}
{ // the mind: it sleeps, sits, plays, goes about and hops up, gathering itself first
  const spots = [{ x: 0, z: 0, y: 0, ry: 0, acts: ['sit', 'watch'] }, { x: 3, z: 1, y: 0.5, ry: 1, acts: ['sleep'], from: [2.4, 1] }, { x: -2, z: 2, y: 0, ry: 2, acts: ['wash', 'look'] }], M = new PetMind(spots, { rnd: seeded() }), seen = new Set(); let gathered = 0;
  for (let i = 0; i < 60 * 1500; i++) { M.step(1 / 60); seen.add(M.act); if (M.hop?.k < 0) gathered++; assert.ok(M.y >= 0 && Number.isFinite(M.x + M.z)); }
  for (const a of ['sit', 'sleep', 'stretch', 'play', 'walk', 'loaf', 'knead', 'yawn']) assert.ok(seen.has(a), `never did: ${a}`); assert.ok(gathered > 10);
}
{ // two cats: one goes over, they touch noses, and both are left sitting; and one that is petted may roll on its back
  const rnd = seeded(11), all = [], mk = (x) => new PetMind([{ x, z: 0, y: 0, ry: 0, acts: ['sit', 'look'] }, { x: x + 0.6, z: 3, y: 0, ry: 1, acts: ['sit'] }], { rnd, friends: () => all }); all.push(mk(0), mk(3)); let met = 0, rolled = 0, ran = 0;
  for (let i = 0; i < 60 * 1500; i++) { for (const c of all) { c.step(1 / 60); ran = Math.max(ran, c.v); } const [a, b] = all; if (a.act === 'rub' && b.act === 'rub') { met++; const d = Math.hypot(a.x - b.x, a.z - b.z); assert.ok(d > 0.6 && d < 1.3, `they stand ${d.toFixed(2)} m apart`); } if (i % 5400 === 0 && !a.hop) a.pet(); if (a.act === 'roll') rolled++; }
  assert.ok(met > 60 && rolled > 60, `met ${met}, rolled ${rolled}`); assert.ok(ran > 1.7, `top speed ${ran}`);
}
console.log('petMoves: ok');
