import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Boosts, CARDS, GOODS, HOLO, KINDS, RARITY, SCHOOLS, SHINE, SLOTS, STATS, TOP, cardText, complete, deckOf, deckSum, draw, equip, isHolo, machineAt, odds, unequip } from '../src/data/vending.js';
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
test('the cards: each can be had, no pull is wasted, and the machine says when it is done', () => {
  for (let go = 0; go < 20; go++) { const s = {}; let n = 0, r; while ((r = draw(s))) { n++; assert.ok(r.level <= TOP && n < 100); if (r.from) assert.notEqual(r.from, cardText(r.card, r.level, r.holo)); } assert.ok(n <= CARDS.length * (TOP + 1)); assert.ok(complete(s)); }
  assert.equal(draw({ cards: { sprint: 'x' } }, () => 0.9999).level, 1);
});
test('a duplicate makes a card stronger, and so does its foil', () => {
  const at = (cards, holo) => new Boosts(() => ({ cards, holo, deck: ['cuts', null, null] })).of('power'), one = at({ cuts: 1 });
  assert.ok(Math.abs(at({ cuts: 2 }) - 2 * one) < 1e-9 && Math.abs(at({ cuts: 3 }) - 3 * one) < 1e-9); assert.ok(Math.abs(at({ cuts: 2 }, { cuts: 1 }) - 2 * one * (1 + HOLO)) < 1e-9);
  assert.equal(cardText(CARDS[4], 1), '+5% damage'); assert.equal(cardText(CARDS[4], 2), '+10% damage'); assert.equal(cardText(CARDS[1], 1, true), '+2.5% running speed');
});
test('one pull in ten shines, and one at the top comes back only to shine', () => {
  let n = 0; for (let i = 0; i < 20000; i++) n += draw({}).holo; assert.ok(Math.abs(n / 20000 - SHINE) < 0.015, String(n));
  const s = { cards: Object.fromEntries(CARDS.map((c) => [c.id, TOP])) }, r = draw(s, () => 0.5); assert.ok(r.shone && r.level === TOP && isHolo(s, r.card.id));
});
test('four levels of rarity: as likely as they say, stronger the rarer, and a level that is done leaves its share to the rest', () => {
  assert.ok(Math.abs(RARITY.reduce((a, r) => a + r.odds, 0) - 1) < 1e-9); const N = 40000, n = [0, 0, 0, 0]; for (let i = 0; i < N; i++) n[draw({}).card.tier]++; RARITY.forEach((r, i) => assert.ok(Math.abs(n[i] / N - r.odds) < 0.012, `${r.name} ${n[i] / N}`));
  for (let i = 0; i < 4; i++) assert.ok(CARDS.some((c) => c.tier === i)); for (const k of STATS) { const [a, b] = CARDS.filter((c) => c[k]).sort((x, y) => x.tier - y.tier); assert.ok(a.tier < b.tier && b[k] > a[k], k); assert.ok(Math.abs(b[k] / a[k] - RARITY[b.tier].times / RARITY[a.tier].times) < 1e-9); }
  const own = (L) => ({ cards: Object.fromEntries(L.map((c) => [c.id, TOP])), holo: Object.fromEntries(L.map((c) => [c.id, 1])) }), s = own(CARDS.filter((c) => c.tier !== 3)); assert.deepEqual(odds(s), [0, 0, 0, 1]); for (const r of [0, 0.5, 0.99999]) assert.equal(draw(structuredClone(s), () => r).card.tier, 3);
  const q = own(CARDS.filter((c) => c.tier === 3)); for (const r of [0, 0.99999999]) assert.ok(draw(structuredClone(q), () => r).card.tier < 3); assert.deepEqual(odds(own(CARDS)), [0, 0, 0, 0]); assert.equal(draw(own(CARDS)), null);
});
test('three slots: a new card takes a free one, a full deck waits for you, and only what is in them works', () => {
  const s = { cards: {} }, got = []; for (let i = 0; i < 8; i++) { const r = draw(s, () => 0.1 + i * 0.11); if (r.isNew) { got.push(r.card.id); assert.equal(r.slot, got.length <= SLOTS ? got.length - 1 : -1); } }
  assert.deepEqual(deckOf(s), got.slice(0, 3)); s.cards = { sprint: 1, horse: 2, cuts: 3, straw: 1 }; s.deck = ['sprint', 'horse', 'cuts'];
  const B = new Boosts(() => s); assert.equal(B.of('power').toFixed(2), '0.15'); assert.equal(equip(s, 'straw'), false); assert.equal(equip(s, 'moon', 0), false); assert.ok(equip(s, 'straw', 0)); assert.deepEqual(s.deck, ['straw', 'horse', 'cuts']); assert.equal(B.of('run'), 0); assert.equal(B.of('power').toFixed(2), '0.21');
  assert.ok(equip(s, 'straw', 2)); assert.deepEqual(s.deck, ['cuts', 'horse', 'straw']); assert.ok(unequip(s, 'horse')); assert.deepEqual(s.deck, ['cuts', null, 'straw']); assert.equal(B.of('armor'), 0); assert.ok(equip(s, 'horse')); assert.equal(s.deck[1], 'horse'); assert.deepEqual(deckSum(s).map(([k]) => k), ['armor', 'power']);
});
test('an old save, and a broken one, get good slots', () => {
  assert.deepEqual(deckOf(undefined), [null, null, null]); assert.equal(new Boosts(() => undefined).of('run'), 0); const none = {}; deckOf(none); assert.equal(none.deck, undefined);
  assert.deepEqual(deckOf({ cards: { sprint: 1, cuts: 3, straw: 3, moon: 2 } }), ['straw', 'moon', 'sprint']); // (the best, of different schools)
  assert.deepEqual(deckOf({ cards: { sprint: 1 } }), ['sprint', null, null]); assert.deepEqual(deckOf({ cards: { sprint: 1 }, deck: [] }), [null, null, null]); assert.deepEqual(deckOf({ cards: { sprint: 1 }, deck: ['sprint', 'sprint', 'nobody', 'horse'] }), ['sprint', null, null]);
});
test('every card has its picture, small and large, its loop and its foil, who is on it and what they say, and every school its pack', () => {
  for (const c of CARDS) { assert.ok(c.who && c.say, c.id); assert.ok(SCHOOLS[STATS.find((k) => c[k])], c.id); for (const e of ['.webp', '-s.webp', '-h.webp', '.mp4', '-s.mp4']) assert.ok(fs.existsSync(`public/cards/mythics/${c.id}${e}`), c.id + e); }
  assert.deepEqual(Object.keys(SCHOOLS).sort(), [...STATS].sort()); for (let i = 0; i < 6; i++) assert.ok(fs.existsSync(`public/vend/pack-${i}.webp`));
});
test('you are at a machine only in front of it', () => {
  const L = [{ x: 0, y: 0, z: 0, ry: 0, kind: 'drinks' }]; assert.ok(machineAt(L, { x: 0.2, y: 0, z: 0.9 })); assert.equal(machineAt(L, { x: 0, y: 0, z: -0.9 }), null); assert.equal(machineAt(L, { x: 0, y: 4, z: 0.9 }), null); assert.equal(machineAt(L, { x: 1.4, y: 0, z: 0.8 }), null);
});
test('every arcade has drinks, snacks and Mythics cards, with room to stand before each', () => {
  for (const A of ARCADES) {
    const P = plan(A); for (const k of Object.keys(KINDS)) assert.ok(P.vends.some((v) => v.kind === k), `${A.id} ${k}`);
    for (const v of P.vends) { const x = v.x + Math.sin(v.ry) * 1.05, z = v.z + Math.cos(v.ry) * 1.05; for (const o of [...P.cabs, ...P.cranes, ...P.decor]) assert.ok(Math.hypot(o.x - x, o.z - z) > 0.55, `${A.id} ${v.kind}`); assert.equal(machineAt(P.vends, { x, y: 0, z }), v); }
  }
});

test('Eden\'s machines stand in their wings, clear of its doorways, and sell what there is', async () => {
  const { SPOTS } = await import('../src/render/eden/machines.js'), { ROOM } = await import('../src/render/eden/layout.js');
  for (const [w, kind, x, z] of SPOTS) { const r = ROOM[w]; assert.ok(KINDS[kind], kind); assert.ok(x - 0.52 > r.x0 && x + 0.52 < r.x1 && z - 0.38 > r.z0 && z + 0.38 < r.z1, `${w} ${kind}`); assert.ok(Math.abs(x) - 0.52 > 3, 'not in the doorway'); }
});
test('a machine is made of corners shared between its triangles, and every one of them is on the sheet', async () => {
  const { machineShape } = await import('../src/render/vend/machine.js');
  for (const k of ['drinks', 'drinksB', 'snacks', 'cards']) for (const n of [12, 0]) { const g = machineShape(k, n), P = g.attributes.position; assert.ok(g.index.count > P.count, `${k} ${n}`); for (const i of g.index.array) assert.ok(i < P.count); assert.ok(g.attributes.uv.normalized && g.attributes.normal.normalized); }
});
