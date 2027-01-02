// EXPLORING TOGETHER, as far as it goes without a browser: what is let in from others, how a friend moves between two messages,
// who hears whom, and invite links. (Two browsers together: docs/EXPLORING_TOGETHER.md)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, cleanActs, cleanBody, linkOf, linked, placeOf, Track } from '../src/sim/together.js';
import { Crew } from '../src/net/session.js';
import { SEATS, freeSeat, seatsOf } from '../src/sim/seats.js';

test('what others say is cleaned before it is used', () => {
  assert.equal(clean(null), null); assert.deepEqual(clean({ k: 'nonsense', n: '<img onerror=1>' }), { k: 'off', n: 'img onerror1' });
  const w = clean({ k: 'deck', x: 1e99, z: 'x', y: NaN, yaw: 2, a: ['../x', 1, 1, 9], n: 'Eden' }); assert.deepEqual([w.x, w.z, w.y, w.a[0], w.a[3]], [2000, 0, 0, 'idle', 2]);
  assert.equal(clean({ k: 'street', n: 'Shibuya', la: 'no', lo: 3 }).k, 'off'); const c = clean({ k: 'street', la: 35.6, lo: 139.7, car: 'sedan', paint: 0xff00ff, evil: 1 }); assert.equal(c.car, 'sedan'); assert.equal(c.evil, undefined); assert.equal(clean({ k: 'street', la: 1, lo: 1, car: '__proto__<' }).car, undefined);
});

test('a friend walks between two messages, turns the short way, and jumps only when they went elsewhere', () => {
  const T = new Track(), at = (x, yaw = 0) => clean({ k: 'deck', x, z: 0, y: 0, yaw, a: ['walk'] }); T.push(at(0, 3.1), 1); T.push(at(1, -3.1), 1.1);
  const m = T.at(1.05 + 0.16); assert.ok(Math.abs(m.x - 0.5) < 1e-6); assert.ok(Math.abs(Math.cos(m.yaw)) > 0.99); assert.equal(T.at(9).x, 1); T.push(at(500), 1.2); assert.equal(T.at(1.31).x, 500);
  T.push(clean({ k: 'off', n: 'x' }), 1.3); assert.equal(T.at(1.31).k, 'off');
});

test('in an arcade: seen by those in the same one, and never at a place of nonsense', () => {
  const at = (room, x = 1) => clean({ k: 'arcade', room, x, z: -3, la: 35.66, lo: 139.7, a: ['idle'], n: 'Taito' }), w = at('taito-shibuya');
  assert.deepEqual([w.k, w.room, w.x, w.z, w.la], ['arcade', 'taito-shibuya', 1, -3, 35.66]); assert.equal(placeOf(w), placeOf(at('taito-shibuya', 5))); assert.notEqual(placeOf(w), placeOf(at('gigo-shibuya'))); assert.equal(at('<x>').k, 'off'); assert.equal(clean({ k: 'arcade', room: 'taito-shibuya' }).k, 'off');
  const T = new Track(); T.push(at('gigo-shibuya', 0), 1); T.push(w, 1.1); assert.equal(T.at(1.2).room, 'taito-shibuya'); assert.equal(T.L.length, 1);
});

test('the host hands on to everybody but the one who spoke', () => {
  const c = new Crew(), heard = [], calls = []; c.role = 'host'; c.me = 'p1'; c.n = 1; c.pick = {}; c.roster = [{ id: 'p1', host: true, ready: true }]; c.on = { where: (id, w) => heard.push([id, w.n]), call: (id) => calls.push(id) };
  const peer = (id) => { const p = { id, sent: [], send(m) { this.sent.push(m); } }; c.peers.set(id, p); c.roster.push({ id }); return p; }, a = peer('p2'), b = peer('p3');
  c.up(a, { t: 'w', w: { k: 'off', n: 'Tokyo' } }); assert.deepEqual(heard, [['p2', 'Tokyo']]); assert.equal(a.sent.length, 0); assert.equal(b.sent[0].id, 'p2'); c.where({ k: 'off', n: 'Eden' }); assert.equal(heard.length, 1); assert.equal(a.sent[0].id, 'p1');
  c.up(b, { t: 'call' }); c.up(b, { t: 'call' }); assert.deepEqual(calls, ['p3']); assert.equal(a.sent.filter((m) => m.t === 'call').length, 1);
  // (a guest listens only to those in the crew)
  const g = new Crew(), got = []; g.me = 'p2'; g.roster = [{ id: 'p1' }, { id: 'p2' }]; g.on = { where: (id) => got.push(id) }; for (const id of ['p1', 'p2', 'p9']) g.down({ t: 'w', id, w: { k: 'off', n: 'x' } }); assert.deepEqual(got, ['p1']);
});

test('an invite as a link, there and back', () => {
  const code = `OSI1.${'aB-_'.repeat(20)}`, u = linkOf('https://x.y/game/?a=1#old', { invite: code }); assert.equal(u, `https://x.y/game/#crew=${code}`); assert.deepEqual(linked(new URL(u).hash), { invite: code });
  assert.deepEqual(linked('#room=ab2cd'), { room: 'AB2CD' }); for (const h of ['', '#room=ab', '#crew=OSR1.xxx', '#character=1']) assert.equal(linked(h), null);
});

test('a machine held up for a while loses nobody; one that is silent is let go in the end', () => {
  const c = new Crew(); c.role = 'host'; c.roster = []; const p = { open: true, lastAt: 1, shut: null, send() {}, close(w) { this.shut = w; this.open = false; } }; c.peers.set('p2', p);
  let t = 0; for (let i = 0; i < 5; i++) { c.pulse((t += 2000)); p.lastAt = t; } c.pulse((t += 60000)); assert.equal(p.shut, null); // (our own long wait: a city was loading)
  for (let i = 0; i < 15; i++) c.pulse((t += 2000)); assert.equal(p.shut, null); for (let i = 0; i < 12; i++) c.pulse((t += 2000)); assert.equal(p.shut, 'quiet');
  const q = { open: true, lastAt: 1, shut: null, send() {}, close(w) { this.shut = w; this.open = false; } }; c.peers.set('p3', q); c.playing = true; for (let i = 0; i < 10; i++) c.pulse((t += 2000)); assert.equal(q.shut, 'quiet');
});

test('how a body is: a clip led by hand keeps its nought, a gun its aim, and nonsense is left out', () => {
  assert.deepEqual(cleanBody(['slash1', 1.2, 0, 1]), ['slash1', 1.2, 0, 1]); assert.equal(cleanBody(['walk', 0, -1.1, 0])[2], -1.1); assert.equal(cleanBody(['walk'])[2], 1); assert.equal(cleanBody(['walk', 0, 99, 0])[2], 4);
  assert.deepEqual(cleanBody(['idle', 0, 1, 2, null, null, 0.5, 9, 0, 0]).slice(4), [null, null, 0.5, 1.6, 0, 0]); assert.deepEqual(cleanBody(['x', 0, 1, 0, 1, 2]).slice(4, 6), [1, 2]); assert.equal(cleanBody(null)[0], 'idle');
});

test('what a weapon does reaches everybody but the one who did it, and only what is known', () => {
  const ring = ['r', 0, 1, 0, 2.4, 0.5, 0xffffff], bad = [['r', 1], ['z', 1], ['a', 'evil'], ['r', 0, 1, 0, 'x', 1, 1], 'c', ['constructor']]; assert.deepEqual(cleanActs([ring, ['a', 'echo'], ...bad]), [ring, ['a', 'echo']]); assert.deepEqual(cleanActs([['a', 1, 0, 99, 'seal'], ['a', 1, 'x', 2, 'seal']]), [['a', 1, 0, 60, 'seal']]); assert.deepEqual(cleanActs('x'), []); assert.equal(cleanActs(Array(99).fill(ring)).length, 16);
  const c = new Crew(), seen = []; c.role = 'host'; c.me = 'p1'; c.roster = [{ id: 'p1' }]; c.on = { act: (id, L) => seen.push([id, L.length]) }; const peer = (id) => { const p = { id, sent: [], send(m) { this.sent.push(m); } }; c.peers.set(id, p); c.roster.push({ id }); return p; }, a = peer('p2'), b = peer('p3');
  c.up(a, { t: 'x', L: [ring] }); assert.deepEqual(seen, [['p2', 1]]); assert.equal(a.sent.length, 0); assert.deepEqual([b.sent[0].t, b.sent[0].id], ['x', 'p2']); c.act([ring]); assert.equal(seen.length, 1); assert.equal(a.sent[0].id, 'p1');
  const g = new Crew(), got = []; g.me = 'p2'; g.roster = [{ id: 'p1' }, { id: 'p2' }]; g.on = { act: (id) => got.push(id) }; for (const id of ['p1', 'p2', 'p9']) g.down({ t: 'x', id, L: [ring] }); assert.deepEqual(got, ['p1']);
});

test('the height over your own ground, sitting, and riding along come through', () => {
  const at = (u, more) => clean({ k: 'street', la: 35, lo: 139, y: 20, u, a: ['idle'], ...more }), T = new Track(); T.push(at(0), 1); T.push(at(2), 1.1); assert.ok(Math.abs(T.at(1.05 + 0.16).u - 1) < 1e-6); assert.equal(clean({ k: 'street', la: 1, lo: 1 }).u, undefined);
  assert.equal(at(0, { sit: 0.45 }).sit, 0.45); const r = at(0, { on: 'p2', seat: 1, sit: 0.4 }); assert.deepEqual([r.on, r.seat, r.sit], ['p2', 1, undefined]); assert.equal(at(0, { on: '<x>' }).on, undefined);
});

test('seats: beside the driver first, never two in one, and none on a skateboard', () => {
  assert.equal(freeSeat('sedan', []), 1); assert.equal(freeSeat('sedan', [1, 3]), 2); assert.equal(freeSeat('sedan', [1, 2, 3]), 0); assert.equal(freeSeat('motorbike', [1]), 0); assert.equal(freeSeat('skateboard', []), 0);
  for (const t of Object.keys(SEATS)) assert.ok(seatsOf(t) >= 1);
});
