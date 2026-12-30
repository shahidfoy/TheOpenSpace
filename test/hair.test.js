// Hair: every style moves and grows on the real skull, and the wind that moves it stays a wind
import test from 'node:test';
import assert from 'node:assert/strict';
import { HAIRS } from '../src/creator/catalog.js';
import { CHAINS } from '../src/creator/bake.js';
import { Weave, EXTRA, natural } from '../src/creator/braids.js';
import { above, useHead } from '../src/creator/skull.js';
import { breezeAt } from '../src/render/chars/breeze.js';

test('every hairstyle has something that swings', () => {
  for (const id in HAIRS) { const w = new Weave(); EXTRA[id]?.(w, () => .12); assert.ok((CHAINS[id] || []).length || w.strands.length, id + ' is stiff as a helmet'); }
});
test('the base covers the back of both skulls, down to the neck, and lies on the skin', () => {
  for (const male of [false, true]) { useHead(male); const w = new Weave().scalp(natural); let low = 9; for (const p of w.P) { const d = above(p.x, p.y, p.z); assert.ok(d > -.003 && d < .006, `${male} ${d}`); if (p.z < -.04 && Math.abs(p.x) < .03) low = Math.min(low, p.y); } assert.ok(low < .005, 'the nape is bare: ' + low); assert.deepEqual(w.base, [0, w.P.length]); }
});
test('the breeze never drops, never storms, changes, and blows where the weather says', () => {
  for (const wx of [null, {}, { wind: 0, windFrom: 0, gust: 0 }, { wind: 3, windFrom: 270, gust: 6 }, { wind: 40, windFrom: 90, gust: 60 }]) { let lo = 99, hi = 0; for (let t = 0; t < 600; t += .1) { const b = breezeAt({}, t, wx), v = Math.hypot(b.x, b.z); assert.ok(Number.isFinite(v)); lo = Math.min(lo, v); hi = Math.max(hi, v); } assert.ok(lo > .8 && hi < 8.5 && hi > lo * 1.2, `${lo} ${hi}`); }
  let x = 0; for (let t = 0; t < 600; t++) x += breezeAt({}, t, { wind: 5, windFrom: 270, gust: 7 }).x; assert.ok(x > 0, 'a west wind blows east');
  const a = breezeAt({}, 5, null, .1), b = breezeAt({}, 5); assert.ok(Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) * .2);
});
