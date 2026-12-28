import test from 'node:test';
import assert from 'node:assert/strict';
import { Gearbox, voiceOf } from '../src/audio/gearbox.js';

const run = (g, sec, how) => { const out = []; for (let i = 0; i < sec * 60; i++) { g.update(1 / 60, typeof how === 'function' ? how(i / 60) : how); out.push({ rpm: g.rpm, load: g.load, gear: g.gear, event: g.event }); } return out; };
const TYPES = [['sedan', 52], ['sports', 86], ['supercar', 100], ['muscle', 80], ['bus', 26], ['kei', 38], ['motorbike', 72], ['van', 40]];

test('an engine catches, flares and settles at idle', () => {
  const g = new Gearbox(voiceOf('sedan')), r = run(g, 4, { v: 0, vmax: 52 });
  assert.ok(Math.max(...r.map((x) => x.rpm)) > g.voice.idle * 1.3);
  assert.ok(Math.abs(g.rpm - g.voice.idle) < 20);
});

test('flat out it goes up through every gear once, never past the red line', () => {
  for (const [type, vmax] of TYPES) {
    const g = new Gearbox(voiceOf(type)); run(g, 1, { v: 0, vmax });
    const r = run(g, 24, (t) => ({ v: Math.min(vmax * 0.98, vmax * (1 - Math.exp(-t / 6)) * 1.02), vmax, throttle: 1, boost: true }));
    assert.equal(r.filter((x) => x.event === 'up').length, g.voice.gears.length - 1, `${type}: changes up`);
    assert.equal(r.filter((x) => x.event === 'down').length, 0, `${type}: no hunting`);
    assert.ok(Math.max(...r.map((x) => x.rpm)) <= g.voice.red * 1.03, type);
  }
});

test('a steady speed with a steady foot does not hunt between gears', () => {
  for (const [type, vmax] of TYPES) for (const k of [0.1, 0.25, 0.4, 0.6, 0.8]) for (const throttle of [0, 0.3, 0.7, 1]) {
    const g = new Gearbox(voiceOf(type)); run(g, 8, { v: vmax * k, vmax, throttle });
    assert.equal(run(g, 10, { v: vmax * k, vmax, throttle }).filter((x) => x.event === 'up' || x.event === 'down').length, 0, `${type} at ${k}, foot ${throttle}`);
  }
});

test('stopping brings it back to first and idle; lifting off is told; a change lets go of the throttle', () => {
  const g = new Gearbox(voiceOf('sports')); run(g, 1, { v: 0, vmax: 86 });
  const up = run(g, 20, (t) => ({ v: Math.min(60, t * 4), vmax: 86, throttle: 1 }));
  assert.ok(Math.min(...up.slice(120).map((x) => x.load)) < 0.3);
  g.rpm = g.voice.red * 0.8; assert.equal(run(g, 0.1, { v: 60, vmax: 86, throttle: 0 }).filter((x) => x.event === 'lift').length, 1);
  run(g, 12, (t) => ({ v: Math.max(0, 60 - t * 8), vmax: 86, throttle: -1 }));
  assert.equal(g.gear, 0); assert.ok(Math.abs(g.rpm - g.voice.idle) < 30);
});

test('boats and mopeds have no gears', () => {
  for (const t of ['speedboat', 'jetski', 'moped', 'fishingboat']) { const g = new Gearbox(voiceOf(t)), r = run(g, 6, { v: 10, vmax: 20, throttle: 1 }); assert.ok(r.every((x) => x.gear === 0 && x.rpm <= g.voice.red * 1.03)); assert.ok(g.rpm > g.voice.idle * 1.5); }
});
