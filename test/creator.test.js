// The character creator's recipes: whatever comes in can be built, and what goes with what
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clean, clash, draw, fromCode, gearClash, keyOf, settle, toCode } from '../src/creator/recipe.js';
import { BOTTOMS, COATS, GEAR, HAIRS, PLACES, SHOES, TOPS, gearOf } from '../src/creator/catalog.js';
import { LOOKS } from '../src/creator/looks.js';
import { defOf, isMade } from '../src/creator/mine.js';
import { Crew } from '../src/net/session.js';
import { PROTOCOL } from '../src/data/missions.js';

const fits = (r) => { assert.equal(clash(r), ''); for (const p of PLACES) if (r.gear[p]) assert.equal(gearClash(r.gear[p], r), '', `${gearOf(r.gear[p]).name} with ${r.top}, ${r.bottom}, ${r.coat}`); assert.ok(!(r.gear.arms && r.gear.hands)); };

test('characters drawn at random can always be worn, and are the same each time', () => {
  for (let i = 1; i <= 3000; i++) { const r = draw(i); fits(r); assert.deepEqual(clean(r), r); }
  assert.deepEqual(draw(77), draw(77));
});
test('any choice after any other leaves something that can be worn', () => {
  let s = 5; const rnd = (n) => (s = (s * 16807) % 2147483647) % n;
  let r = draw(1);
  for (let i = 0; i < 6000; i++) {
    const k = ['top', 'bottom', 'coat', 'shoes', 'male', ...PLACES][rnd(5 + PLACES.length)], all = { top: Object.keys(TOPS), bottom: Object.keys(BOTTOMS), coat: [null, ...Object.keys(COATS)], shoes: SHOES, male: [true, false] }[k];
    if (all) { const v = all[rnd(all.length)]; r[k] = v; settle(r, k); if (k === 'coat' && v && COATS[v].who.includes(r.male ? 'M' : 'F')) assert.equal(r.coat, v, 'the newest choice stays'); if (k === 'shoes') assert.equal(r.shoes, v, 'the newest choice stays'); } else { const l = GEAR[k][1]; r.gear[k] = l[rnd(l.length)].n; settle(r, k); }
    fits(r); assert.deepEqual(clean(r), clean(clean(r)));
  }
});
test('a code gives the same character back', () => {
  for (let i = 1; i <= 500; i++) { const r = draw(i); r.name = 'Zoë 7'; assert.deepEqual(fromCode(toCode(r)), r); assert.ok(toCode(r).length < 900); }
});
test('nothing but a character comes out of what others send', () => {
  for (const bad of ['', 'x', 'OS1.', 'OS1.!!!!', 'OS1.' + btoa('[]'), 'OS1.' + btoa('null'), 'OS1.' + 'A'.repeat(5000), null, undefined, 7, {}]) assert.equal(fromCode(bad), null);
  const r = clean({ name: '<img src=x onerror=1>', top: '__proto__', bottom: 'constructor', hair: 'toString', hue: { mid: 'red;}' }, skin: 'url(x)', cup: 'Z', hips: 1e9, height: NaN, gear: { head: 'x', arms: 1, __proto__: { x: 1 } }, dye: { top: { col: '"><b>' }, x: 1 }, extra: 1 });
  fits(r); assert.ok(!/[<>]/.test(JSON.stringify(r))); assert.equal(r.hips, 5); assert.equal(r.height, 1); assert.deepEqual(r.gear, {}); assert.equal(r.extra, undefined);
});
test('the key follows the look, not the name, the height or the build', () => {
  const r = draw(4), k = keyOf(r); assert.equal(keyOf({ ...r, name: 'Mei', height: 1.05, build: .9 }), k); assert.notEqual(keyOf({ ...r, eyes: '#123456' }), k);
  const d = defOf({ ...r, height: 1.05 }, { id: 'my-abc123' }); assert.equal(d.height, 1.05); assert.equal(d.outfits[0].id, 'r' + k); assert.ok(isMade(d.id)); assert.ok(!isMade('emo'));
});
test('the ready-made looks can be worn just as they are, and each has its picture', () => {
  assert.equal(new Set(LOOKS.map((x) => x.id)).size, LOOKS.length);
  for (const { id, name, r } of LOOKS) { const q = clean(r); fits(q); assert.ok(name); for (const k of ['top', 'bottom', 'coat', 'shoes', 'hair', 'eyes']) assert.equal(q[k], r[k], `${id}: ${k}`); assert.deepEqual(q.gear, r.gear, id); assert.deepEqual(q.dye, r.dye, id); assert.ok(fs.existsSync(new URL(`../public/characters/creator/tiles/look-${id}.webp`, import.meta.url)), id); }
});
test('every choice has its picture', () => {
  const dir = new URL('../public/characters/creator/tiles/', import.meta.url), slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), need = [];
  for (const [s, w] of [['f', 'F'], ['m', 'M']]) { for (const [k, o] of [['top', TOPS], ['bottom', BOTTOMS], ['coat', COATS]]) for (const n in o) if (o[n].who.includes(w)) need.push(`${s}-${k}-${slug(n)}`); for (const n of SHOES) need.push(`${s}-shoes-${slug(n)}`); for (const n in HAIRS) need.push(`${s}-hair-${n}`); }
  for (const p of PLACES) for (const x of GEAR[p][1]) need.push(`gear-${x.n}`);
  assert.deepEqual(need.filter((n) => !fs.existsSync(new URL(n + '.webp', dir))), []);
});
test('a crew member brings their own character along, and nothing else', () => {
  const code = toCode({ ...draw(9), name: 'Mei' }), seat = (card) => { const c = new Crew(); c.role = 'host'; c.roster = [{ id: 'p1', host: true, ready: true }]; c.n = 1; c.pick = {}; c.welcome({ send() {}, close() {} }, { t: 'hello', v: PROTOCOL, key: 'k', name: 'A', ...card }); return c.roster[1]; };
  const r = seat({ char: 'my-abc123', made: code }); assert.equal(r.char, 'my-abc123'); assert.deepEqual(fromCode(r.made), { ...draw(9), name: '' });
  assert.equal(seat({ char: 'my-abc123', made: 'OS1.<script>' }).made, ''); assert.equal(seat({ char: 'emo', made: code }).made, '');
});
