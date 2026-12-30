// THE GARDEN'S BIRDS: each has a place of its own, they fly, sing, hop and peck, go up when somebody comes among them, and never jump from one spot to another
import assert from 'node:assert/strict';
import { Flock } from '../src/sim/birdMind.js';
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647), spots = Array.from({ length: 80 }, (_, i) => ({ x: Math.cos(i) * (12 + (i % 9)), y: i % 3 ? -4 : 2, z: Math.sin(i) * (12 + (i % 9)), on: i % 3 ? 'ground' : 'bough' }));
const F = new Flock(spots, 14, { rnd: seeded() }), did = new Set(); let top = 0, near = 99, trips = 0;
for (let i = 0; i < 60 * 240; i++) {
  const was = F.birds.map((b) => [b.x, b.y, b.z, b.act]); F.step(1 / 60);
  F.birds.forEach((b, j) => { did.add(b.act === 'fly' ? 'fly' : b.do); if (b.act === 'fly' && was[j][3] !== 'fly') trips++; top = Math.max(top, Math.hypot(b.x - was[j][0], b.y - was[j][1], b.z - was[j][2]) * 60); if (b.act === 'fly') near = Math.min(near, Math.hypot(b.x, b.z)); for (const k in b) if (typeof b[k] === 'number') assert.ok(Number.isFinite(b[k]), k); });
  const at = F.birds.map((b) => b.at); assert.equal(new Set(at).size, at.length, 'two in one place'); for (const s of F.spots) if (s.by) assert.equal(s.by.at, s);
}
for (const k of ['fly', 'peck', 'hop', 'look', 'sing', 'preen', 'fluff', 'turn']) assert.ok(did.has(k), `never did: ${k}`);
assert.ok(top < 13, `top speed ${top}`); assert.ok(trips > 60, `${trips} trips`); assert.ok(near > 6, `through the trunk: ${near}`);
{ const b = F.birds.find((q) => q.act !== 'fly'), who = { x: b.x + 0.5, y: b.y, z: b.z, r: 1.5 }; F.step(1 / 60, [who]); assert.equal(b.act, 'fly'); assert.ok(F.news.includes(b)); assert.ok(Math.hypot(b.at.x - who.x, b.at.z - who.z) > 6, 'it flies away from you'); }
console.log('birds: ok');
