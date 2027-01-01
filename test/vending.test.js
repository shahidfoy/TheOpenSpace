import test from 'node:test';
import assert from 'node:assert/strict';
import { Boosts, CARDS, GOODS, KINDS, STATS, TOP, draw, machineAt } from '../src/data/vending.js';
import { BladeKit } from '../src/render/chars/bladeKit.js';
import { ARCADES, plan } from '../src/data/arcades.js';

test('the drinks asked for are all there, and everything sold does something', () => {
  for (const id of ['apple', 'water', 'soda', 'beer', 'coffee', 'tea']) assert.ok(KINDS.drinks.goods.includes(id), id);
  for (const K of Object.values(KINDS)) for (const id of K.goods) { const G = GOODS[id]; assert.ok(G.price > 0 && G.line, id); assert.ok(G.heal || G.dashes || G.ult || (G.T && STATS.some((k) => G[k])), id); }
});
test('a drink acts for its time, and a second one of the same only starts it again', () => {
  const B = new Boosts(); let hp = 0; B.take('apple', { heal: (n) => { hp += n; } }); assert.equal(hp, 45); assert.equal(B.on.length, 0);
  B.take('soda'); B.update(40); B.take('soda'); assert.equal(B.on.length, 1); assert.equal(B.of('run'), 0.18); B.update(59); assert.equal(B.of('run'), 0.18); B.update(2); assert.equal(B.of('run'), 0);
  assert.equal(B.take('nothing'), false);
});
test('the boosts reach the blade: harder, sooner, and a fuller ultimate', () => {
  const k = new BladeKit({ gun: {} }), B = new Boosts(); k.boost = B; B.take('choco'); B.take('crisps'); B.take('water'); assert.equal(k.dmg, 1.25);
  k.ult = 0; k.dealt(42); const a = k.ult; k.boost = null; k.ult = 0; k.dealt(42); assert.ok(Math.abs(a / k.ult - 1.6) < 1e-9);
  k.boost = B; k.useDash(); const t = k.dashCd; k.update(0.1); assert.ok(Math.abs(t - k.dashCd - 0.16) < 1e-9);
});
test('the cards: each can be had, none goes past the top, and the machine says when it is done', () => {
  const own = {}; let n = 0, r; while ((r = draw(own))) { n++; assert.ok(r.level <= TOP); assert.ok(n < 100); }
  assert.equal(n, CARDS.length * TOP); assert.ok(CARDS.every((c) => own[c.id] === TOP));
  const B = new Boosts(() => own); assert.ok(B.of('armor') > 0.1 && B.of('armor') < 0.2); assert.equal(new Boosts(() => undefined).of('run'), 0); // (an old save has none)
  assert.ok(draw({ sprint: 'x' }, () => 0.9999).level === 1);
});
test('you are at a machine only in front of it', () => {
  const L = [{ x: 0, y: 0, z: 0, ry: 0, kind: 'drinks' }]; assert.ok(machineAt(L, { x: 0.2, y: 0, z: 0.9 })); assert.equal(machineAt(L, { x: 0, y: 0, z: -0.9 }), null); assert.equal(machineAt(L, { x: 0, y: 4, z: 0.9 }), null); assert.equal(machineAt(L, { x: 1.4, y: 0, z: 0.8 }), null);
});
test('every arcade has drinks, snacks and training cards, with room to stand before each', () => {
  for (const A of ARCADES) {
    const P = plan(A); for (const k of Object.keys(KINDS)) assert.ok(P.vends.some((v) => v.kind === k), `${A.id} ${k}`);
    for (const v of P.vends) { const x = v.x + Math.sin(v.ry) * 1.05, z = v.z + Math.cos(v.ry) * 1.05; for (const o of [...P.cabs, ...P.cranes, ...P.decor]) assert.ok(Math.hypot(o.x - x, o.z - z) > 0.55, `${A.id} ${v.kind}`); assert.equal(machineAt(P.vends, { x, y: 0, z }), v); }
  }
});
