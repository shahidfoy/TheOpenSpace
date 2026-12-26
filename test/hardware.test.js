// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { chipName, choose, recognise, Tuner } from '../src/render/hardware.js';

const pc = (renderer, more = {}) => ({ renderer, maxTexture: 16384, cores: 12, memory: 8, width: 1920, height: 1080, dpr: 1, phone: false, ...more });
const angle = (v, n) => `ANGLE (${v}, ${n} (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)`;

test('the chip by its own name', () => {
  assert.equal(chipName(angle('NVIDIA', 'NVIDIA GeForce RTX 4090')), 'GeForce RTX 4090');
  assert.equal(chipName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)'), 'Apple M2 Pro');
  assert.equal(chipName('Adreno (TM) 740'), 'Adreno 740');
  assert.equal(chipName(''), 'unknown graphics');
});
test('a tier for every kind of computer', () => {
  const T = [
    [pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090')), 'ultra'], [pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090'), { width: 3840, height: 2160 }), 'ultra'],
    [pc(angle('NVIDIA', 'NVIDIA GeForce RTX 3060')), 'ultra'], [pc(angle('NVIDIA', 'NVIDIA GeForce GTX 1060 6GB')), 'high'], [pc(angle('AMD', 'AMD Radeon RX 6600')), 'ultra'],
    [pc(angle('Intel', 'Intel(R) Iris(R) Xe Graphics')), 'mobile'], [pc(angle('Intel', 'Intel(R) UHD Graphics 630')), 'low'], [pc(angle('AMD', 'AMD Radeon(TM) Graphics')), 'mobile'],
    [pc('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)'), 'ultra'], [pc('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', { width: 1440, height: 900, dpr: 2 }), 'mobile'],
    [pc('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), 'low'],
    [pc('Adreno (TM) 740', { phone: true, cores: 8, width: 390, height: 844, dpr: 3 }), 'mobile'], [pc('Adreno (TM) 506', { phone: true, cores: 8, memory: 3 }), 'low'], [pc('Mali-T830', { phone: true, cores: 8 }), 'low'],
    [pc('Apple GPU', { phone: true, cores: 4, memory: undefined }), 'mobile'],
  ];
  for (const [f, tier] of T) assert.equal(choose(f).tier, tier, f.renderer);
});
test('an unknown chip goes by its timing, a known one by its name', () => {
  assert.equal(recognise(pc('Something New 9000')).power, null);
  assert.equal(choose(pc('Something New 9000')).tier, 'mobile');
  assert.equal(choose(pc('Something New 9000'), 30).tier, 'ultra');
  assert.equal(choose(pc('Something New 9000'), 0.05).tier, 'low');
  assert.equal(choose(pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090')), 9).tier, 'ultra');
  assert.equal(choose(pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090')), 0.004).tier, 'ultra'); // (timed while it was busy)
});
test('few cores, a low battery', () => {
  assert.equal(choose(pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090'), { cores: 4 })).tier, 'high');
  const b = choose(pc(angle('NVIDIA', 'NVIDIA GeForce RTX 4090'), { battery: 0.1 }));
  assert.equal(b.tier, 'high'); assert.equal(b.set.maxPR, 1);
});

const run = (T, from, to, frame) => { let n = 0; for (let now = from; now < to; now += 2000) if (T.next({ goal: 60, atMost: true, now, ...frame })) n++; return n; };
test('slow: down one step at a time, the big things only under a loading picture', () => {
  const T = new Tuner(), c = { tier: 'ultra', set: {} };
  assert.equal(run(T, 1000, 9000, { fps: 40 }), 0); // (a moment's slowness changes nothing)
  run(T, 9000, 13000, { fps: 40 }); assert.equal(T.live, 1);
  run(T, 13000, 300000, { fps: 25 }); assert.equal(T.live, 3); assert.equal(T.held, 0); assert.equal(T.apply(c).tier, 'ultra');
  assert.equal(T.load(), true); assert.equal(T.held, 1); assert.equal(T.load(), false);
});
test('a middling frame rate stays as it is, and so does a hidden page', () => {
  const T = new Tuner(); T.live = 1;
  assert.equal(run(T, 1000, 3e6, { fps: 50 }), 0);
  assert.equal(run(T, 3e6, 4e6, { fps: 1 }), 0);
});
test('up only after a long quick stretch, and later each time it was too soon', () => {
  const T = new Tuner(); T.live = 1;
  run(T, 1000, 170000, { fps: 60 }); assert.equal(T.live, 1);
  run(T, 170000, 190000, { fps: 60 }); assert.equal(T.live, 0);
  run(T, 200000, 215000, { fps: 40 }); assert.equal(T.live, 1);
  assert.equal(T.patience, 360000);
  run(T, 215000, 500000, { fps: 60 }); assert.equal(T.live, 1);
});
test('a strong chip never goes under HIGH by itself, and what was learnt is kept', () => {
  const T = new Tuner({ live: 3, held: 2, down: 3, patience: 180000 });
  assert.equal(T.apply({ tier: 'ultra', set: {} }).tier, 'high');
  assert.equal(T.apply({ tier: 'high', set: {} }).tier, 'low');
  assert.deepEqual(new Tuner(T.saved).saved, T.saved);
});
