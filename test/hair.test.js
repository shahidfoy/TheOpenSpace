// Hair: every style moves and grows on the real skull, and the wind that moves it stays a wind
import test from 'node:test';
import assert from 'node:assert/strict';
import { HAIRS } from '../src/creator/catalog.js';
import { CHAINS } from '../src/creator/bake.js';
import { Weave, EXTRA, natural } from '../src/creator/braids.js';
import { above, useHead } from '../src/creator/skull.js';
import { breezeAt } from '../src/render/chars/breeze.js';
import { DIR, WIND_DIR, setWindFrom, gustAt } from '../src/render/wind.js';

test('every hairstyle has something that swings', () => {
  for (const id in HAIRS) { const w = new Weave(); EXTRA[id]?.(w, () => .12); assert.ok((CHAINS[id] || []).length || w.strands.length, id + ' is stiff as a helmet'); }
});
test('the base covers the back of both skulls, down to the neck, and lies on the skin', () => {
  for (const male of [false, true]) { useHead(male); const w = new Weave().scalp(natural); let low = 9; for (const p of w.P) { const d = above(p.x, p.y, p.z); assert.ok(d > -.003 && d < .006, `${male} ${d}`); if (p.z < -.04 && Math.abs(p.x) < .03) low = Math.min(low, p.y); } assert.ok(low < .005, 'the nape is bare: ' + low); assert.deepEqual(w.base, [0, w.P.length]); }
});
test('the breeze never drops, never storms, changes, and blows where the weather says', () => {
  for (const wx of [null, {}, { wind: 0, windFrom: 0, gust: 0 }, { wind: 3, windFrom: 270, gust: 6 }, { wind: 40, windFrom: 90, gust: 60 }]) { let lo = 99, hi = 0; for (let t = 0; t < 600; t += .1) { const b = breezeAt({}, t, wx), v = Math.hypot(b.x, b.z); assert.ok(Number.isFinite(v)); lo = Math.min(lo, v); hi = Math.max(hi, v); } assert.ok(lo > .8 && hi < 8.5 && hi > lo * 1.2, `${lo} ${hi}`); }
  for (const [from, ex, ez] of [[270, 1, 0], [0, 0, 1], [90, -1, 0]]) { setWindFrom(from); for (let t = 0; t < 600; t++) { const b = breezeAt({}, t, { wind: 5, windFrom: from, gust: 7 }); assert.ok((b.x * ex + b.z * ez) / Math.hypot(b.x, b.z) > .9, 'it blows away from ' + from); } }
  const a = breezeAt({}, 5, null, .1), b = breezeAt({}, 5); assert.ok(Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) * .2);
});
test('hair, leaves and trees share one wind, and it holds still through small changes', () => {
  setWindFrom(270); const x = DIR[0]; setWindFrom(275); assert.equal(DIR[0], x); setWindFrom(NaN); setWindFrom(undefined); assert.equal(DIR[0], x);
  setWindFrom(180); assert.deepEqual([WIND_DIR.value.x, WIND_DIR.value.y], DIR); assert.ok(DIR[1] < -.99, 'a south wind blows north');
  // the harder the gust that leans the trees where you stand, the harder it pulls at your hair
  const at = { x: 40, z: -10 }; let hard = 0, soft = 0, n = 0, m = 0; for (let t = 0; t < 300; t += .2) { const b = breezeAt({}, t, { wind: 5, gust: 8 }, 1, at), v = Math.hypot(b.x, b.z), g = gustAt(at.x, at.z, t); if (g > .6) { hard += v; n++; } else if (g < .3) { soft += v; m++; } } assert.ok(hard / n > soft / m * 1.3);
});
