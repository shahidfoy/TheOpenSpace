import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lateBy } from '../src/audio/click.js';
import { BREATHS } from '../src/audio/garden.js';
import { mixAt } from '../src/audio/mix.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../src/audio/${f}.json`, import.meta.url))), MORE = read('more'), BANK = read('bank');
const MAP = { engines: BANK.engines, loops: { ...BANK.loops, ...MORE.loops }, shots: { ...BANK.shots, ...MORE.shots } };
const src = (f) => fs.readFileSync(new URL(`../src/audio/${f}`, import.meta.url), 'utf8');

test('the click tells how late a decoder is', () => {
  for (const rate of [44100, 48000]) for (const late of [0, 0.0251, 0.05]) {
    const d = new Float32Array(rate); for (let i = 0; i < 4; i++) d[Math.round((0.05 + late) * rate) + i] = i % 2 ? -0.7 : 0.7;
    d[100] = 0.1; assert.ok(Math.abs(lateBy(d, rate) - late) < 2 / rate);
  }
  assert.equal(lateBy(new Float32Array(100), 48000), 0);
});

test('every sound the game asks for is in the strips', () => {
  const code = src('audio.js') + src('engine.js');
  for (const k of ['doors', 'notice', 'crossJp', 'crossBell']) assert.ok(code.includes(`'${k}'`) && MAP.shots[k], k);
  for (const m of code.matchAll(/this\.(?:A\.)?shot\('(\w+)'/g)) assert.ok(MAP.shots[m[1]], `shot ${m[1]}`);
  for (const m of code.matchAll(/new Bed\([^,]+, '(\w+)'/g)) assert.ok(MAP.loops[m[1]], `loop ${m[1]}`);
  for (const m of code.match(/const ACTS = \{[\s\S]*?\n\};/)[0].matchAll(/\['(\w+)', [\d.]/g)) assert.ok(MAP.shots[m[1]], `act ${m[1]}`);
  for (const m of src('gearbox.js').matchAll(/loops: '(\w+)'/g)) assert.ok(MAP.engines[m[1]], `engine ${m[1]}`);
});

test('sounds in a strip do not overlap, and engines run from slow to fast', () => {
  for (const L of [Object.values(MAP.engines).flatMap((e) => [...e.idle, ...e.on, ...e.off]), ...[BANK, MORE].map((b) => [...Object.values(b.loops), ...Object.values(b.shots).flat()])]) {
    const S = [...L].sort((a, b) => a.at - b.at); for (let i = 1; i < S.length; i++) assert.ok(S[i].at >= S[i - 1].at + S[i - 1].len);
  }
  for (const e of Object.values(MAP.engines)) for (const L of [[...e.idle, ...e.on], [...e.idle, ...e.off]]) for (let i = 1; i < L.length; i++) assert.ok(L[i].rpm > L[i - 1].rpm);
  // (loops kept in step need a whole number of engine cycles each)
  for (const e of Object.values(MAP.engines)) for (const l of [...e.idle, ...e.on, ...e.off]) { const c = (l.rpm * l.len) / 120; assert.ok(Math.abs(c - Math.round(c)) < 1e-3); }
});

test('at any speed one or two neighbouring loops play, never silence', () => {
  const R = [900, 1800, 2600, 4000, 6000];
  for (let r = 200; r < 9000; r += 37) {
    const g = mixAt(R, r), on = g.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0), p = g.reduce((n, v) => n + v * v, 0);
    assert.ok(on.length >= 1 && on.length <= 2 && on.at(-1) - on[0] <= 1); assert.ok(p > 0.7 && p < 1.01);
  }
});

test('the cats have their recording, and it is long enough for its breaths', () => {
  const size = fs.statSync(new URL('../public/audio/sfx/purr.mp3', import.meta.url)).size; // (80 kbit/s)
  assert.ok(size * 8 / 80000 >= BREATHS.at(-1), 'too short'); for (let i = 1; i < BREATHS.length; i++) assert.ok(BREATHS[i] - BREATHS[i - 1] > 1);
});
