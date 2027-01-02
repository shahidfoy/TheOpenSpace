// Co-op's network, as far as it goes without a browser: the room codes' server, the invite texts, and who gets a place
// in the crew. (Two real browsers playing a mission together is tried by hand: docs/EXTRACTION_MISSIONS.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { signalServer } from '../scripts/signal-server.mjs';
import { encode, decode } from '../src/net/peer.js';
import { Crew, MAX } from '../src/net/session.js';
import { PROTOCOL } from '../src/data/missions.js';

test('a room: made, joined, answered, and shut', async (t) => {
  const srv = http.createServer(signalServer()); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); t.after(() => srv.close());
  const ask = async (path, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body || {}) }); return { code: r.status, ...(await r.json()) }; };
  assert.equal((await ask('/ping')).ok, true);
  const { room, key } = await ask('/room'); assert.match(room, /^[A-Z2-9]{5}$/);
  const { ticket } = await ask('/join', { room: room.toLowerCase(), offer: 'an offer' }); // (typed in small letters: the same room)
  assert.equal((await ask('/answer', { room, ticket })).answer, undefined);
  assert.equal((await ask('/offers', { room, key: 'not it' })).code, 403);
  assert.deepEqual((await ask('/offers', { room, key })).list, [{ ticket, offer: 'an offer' }]);
  await ask('/reply', { room, key, ticket, answer: 'an answer' });
  assert.equal((await ask('/answer', { room, ticket })).answer, 'an answer');
  assert.equal((await ask('/offers', { room, key })).list.length, 0);
  assert.equal((await ask('/join', { room: 'QQQQQ', offer: 'x' })).code, 404);
  assert.equal((await ask('/room', '{nonsense')).code, 400);
  await ask('/shut', { room, key }); assert.equal((await ask('/join', { room, offer: 'x' })).code, 404);
});

test('an invite survives being pasted, and a reply is not taken for one', async () => {
  const d = { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n'.repeat(20) }, code = await encode('I', d);
  assert.equal((await decode('I', ` ${code.slice(0, 40)}\n${code.slice(40)} `)).sdp, d.sdp);
  await assert.rejects(decode('R', code)); await assert.rejects(decode('I', code.slice(0, 30))); await assert.rejects(decode('I', 'hello'));
});

test('the crew: four at the most, the same version, and your own place back', () => {
  const c = new Crew(); c.role = 'host'; c.roster = [{ id: 'p1', host: true, ready: true }]; c.n = 1; c.pick = {};
  const peer = () => ({ sent: [], send(m) { this.sent.push(m); }, close(w) { c.drop(this, w); } });
  const hello = (p, key, v = PROTOCOL) => c.welcome(p, { t: 'hello', v, key, name: 'x'.repeat(200), cls: 'sniper', char: 'emo' });
  const old = peer(); hello(old, 'k0', PROTOCOL + 1); assert.equal(old.sent[0].t, 'no');
  const P = Array.from({ length: MAX }, peer); P.forEach((p, i) => hello(p, `k${i + 1}`));
  assert.equal(c.roster.length, MAX); assert.equal(P[MAX - 1].sent[0].t, 'no'); assert.ok(c.roster[1].name.length < 40);
  c.up(P[0], { t: 'card', name: 'a', wear: ['a-crown', 'a-crown', 'constructor'] }); assert.deepEqual(c.roster[1].wear, ['', 'a-crown', '', '']); // (a skin is a skin)
  c.up(P[0], { t: 'card', name: 'a', cls: 'duelist', wear: ['', '', 'b-fang', 'r-dawn'] }); assert.deepEqual(c.roster[1].wear, ['', '', 'b-fang', '']); // (and a weapon only in the hands it is for)
  const id = P[0].id; P[0].close('lost'); assert.equal(c.roster.length, MAX - 1);
  const back = peer(); hello(back, 'k1'); assert.equal(back.id, id);
  c.up(back, { t: 'ready', on: true }); assert.equal(c.roster.find((r) => r.id === id).ready, true);
});

test('the crew: an AI teammate fills a place, is ready, and makes room for a friend', () => {
  const c = new Crew(); c.role = 'host'; c.me = 'p1'; c.roster = [{ id: 'p1', name: 'Host', host: true, ready: true }]; c.n = 1; c.pick = {}; const left = []; c.on.left = (id) => left.push(id);
  const peer = () => ({ sent: [], send(m) { this.sent.push(m); }, close(w) { c.drop(this, w); } }), hello = (p, key) => c.welcome(p, { t: 'hello', v: PROTOCOL, key, name: 'F', cls: 'sniper', char: 'emo' });
  for (let i = 0; i < 5; i++) c.fill({ name: 'Rachael', char: 'rachael', cls: 'medium' }); assert.equal(c.roster.length, MAX); assert.equal(c.people, 1); assert.equal(new Set(c.roster.map((r) => r.name)).size, MAX);
  c.choose({ difficulty: 'hard' }); assert.ok(c.roster.filter((r) => r.bot).every((r) => r.ready)); c.recast('b2', { name: 'Remi', char: 'remi', cls: 'duelist' }); assert.equal(c.roster.find((r) => r.id === 'b2').cls, 'duelist');
  const f = peer(); hello(f, 'k1'); assert.equal(c.roster.length, MAX); assert.equal(c.people, 2); assert.deepEqual(left, ['b3']); assert.ok(f.sent.some((m) => m.t === 'roster' && m.list.some((r) => r.bot)));
  c.empty('b1'); c.empty('p2'); assert.equal(c.roster.length, 3); assert.equal(c.people, 2);
  const g = new Crew(); g.role = 'guest'; g.down({ t: 'roster', list: c.roster, pick: {}, playing: false }); assert.deepEqual(g.roster.map((r) => !!r.bot), c.roster.map((r) => !!r.bot));
});
