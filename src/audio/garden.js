// THE GARDEN'S SOUNDS: birds in the great tree and the bamboo, the waterfall, and water when you walk in it; the cats too.
// The purr is a real cat (music/purr.mjs); the rest is made here with Web Audio. The waterfall is heard from where it is: a low rush close by, next to nothing
// from the far end (a hiss that is everywhere is only noise), and gone two rooms away.
//
//   audio.garden.set({ near 0..1, fall 0..1, pan -1..1 } or null)   (per frame aboard Eden)
//   audio.garden.step(k) .plop(k) .throwFood() .purr(k) .mrrp(fox) .pour() .fill(from, to, secs) .glass(i)

// where the purring cat breathes in (s), and where the recording ends. A purr goes from one breath to another, so it is never cut short
export const BREATHS = [0, 1.49, 2.75, 3.95, 5.5];
const rnd = (a, b) => a + Math.random() * (b - a);
// each bird: how it sings. notes: [from kHz, to kHz, seconds, pause after]; trill: wobble [Hz, kHz]
const BIRDS = [
  { every: [5, 13], pan: -0.55, vol: 0.05, phrase: () => { const n = 3 + (Math.random() * 3 | 0), f = rnd(3.2, 3.8); return Array.from({ length: n }, (_, i) => [f + i * 0.12, f - 0.5 + i * 0.16, 0.09, 0.07]); } },                       // a tit: tea-cher, tea-cher
  { every: [8, 20], pan: 0.6, vol: 0.055, phrase: () => { const f = rnd(1.5, 1.7); return [[f, f * 1.01, 0.75, 0.02], [f * 1.35, f * 2.1, 0.12, 0.01], [f * 2.1, f * 1.55, 0.16, 0.05]]; } },                                              // the bush warbler: hooo-hokekyo
  { every: [6, 16], pan: 0.2, vol: 0.032, phrase: () => { const f = rnd(4.2, 5); return [[f, f * 1.05, 0.5 + Math.random() * 0.5, 0.1]]; }, trill: [26, 0.7] },                                                                               // a wren's trill
  { every: [4, 11], pan: -0.15, vol: 0.036, phrase: () => Array.from({ length: 2 + (Math.random() * 5 | 0) }, () => { const f = rnd(2.6, 4.6); return [f, f * rnd(0.75, 1.35), rnd(0.05, 0.14), rnd(0.03, 0.12)]; }) },                        // a robin, making it up
  { every: [12, 28], pan: 0.8, vol: 0.05, phrase: () => { const f = rnd(0.52, 0.6); return [[f, f * 1.12, 0.26, 0.09], [f * 1.1, f, 0.5, 0.16], [f, f * 0.96, 0.3, 0]]; } },                                                                // a dove, low
];
export class Garden {
  constructor(A) { this.A = A; this.on = false; this.wait = BIRDS.map(() => rnd(0.5, 5)); this.last = 0; }
  build() {
    const A = this.A, c = A.ctx; this.on = true;
    this.birds = c.createGain(); this.birds.gain.value = 0; this.birds.connect(A.bus.amb);
    // the hall they sing in: two late, dull repeats
    for (const [t, g, side] of [[0.11, 0.24, -0.6], [0.19, 0.16, 0.6]]) { const d = c.createDelay(0.3), f = c.createBiquadFilter(), v = c.createGain(); d.delayTime.value = t; f.type = 'lowpass'; f.frequency.value = 2600; v.gain.value = g; A.toSide(this.birds.connect(d).connect(f).connect(v), side).connect(A.bus.amb); }
    this.fall = c.createGain(); this.fall.gain.value = 0; this.pan = c.createStereoPanner?.() || c.createGain(); this.fall.connect(this.pan).connect(A.bus.amb);
    // (longer than the engine's own two seconds, and brown rather than white: so it neither hisses nor comes round)
    const n = c.sampleRate * 5, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < n; i++) { q = (q + (Math.random() * 2 - 1) * 0.06) / 1.018; d[i] = q * 3; }
    const fade = c.sampleRate >> 2; for (let i = 0; i < fade; i++) d[i] = d[i] * (i / fade) + d[n - fade + i] * (1 - i / fade);
    this.noise = b;
    this.layers = [['lowpass', 520, 0.6, 1.0, 1], ['bandpass', 900, 0.7, 0.75, 1.31], ['bandpass', 2100, 0.8, 0.5, 1.9]].map(([type, freq, Q, vol, rate]) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = (n - fade) / c.sampleRate; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; f.Q.value = Q; g.gain.value = vol; s.connect(f).connect(g).connect(this.fall); s.start(0, Math.random() * 4); return { f, g, freq, vol }; });
  }
  set(h) {
    const A = this.A;
    if (!A.ready || A.ctx.state !== 'running' || (!h && !this.on)) return;
    if (!this.on) { if (h.near <= 0) return; this.build(); }
    const t = A.ctx.currentTime, dt = Math.min(0.2, t - this.last), near = h?.near || 0; this.last = t;
    this.birds.gain.setTargetAtTime(near * near, t, 0.4); this.fall.gain.setTargetAtTime((h?.fall || 0) * 0.55, t, 0.25);
    if (this.pan.pan) this.pan.pan.setTargetAtTime((h?.pan || 0) * 0.7, t, 0.15);
    this.layers.forEach((L, i) => { L.g.gain.setTargetAtTime(L.vol * (0.82 + 0.18 * Math.sin(t * (0.7 + i * 0.53)) * Math.sin(t * 2.3 + i)), t, 0.2); });
    if (near < 0.08) return;
    BIRDS.forEach((B, i) => { this.wait[i] -= dt; if (this.wait[i] <= 0) { this.wait[i] = rnd(...B.every); this.sing(B); } });
    // (drops falling into the basin, now and then one you can pick out)
    if (h.fall > 0.25 && Math.random() < dt * 5 * h.fall) this.drop(rnd(500, 1300), 0.012 * h.fall, this.birds);
  }
  sing(B) {
    const c = this.A.ctx, k = rnd(0.94, 1.06); let t = c.currentTime + 0.02;
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain(); o.type = o2.type = 'sine'; g.gain.value = 0; g2.gain.value = 0.13; o.connect(g); o2.connect(g2).connect(g);
    this.A.toSide(g, Math.max(-1, Math.min(1, B.pan + rnd(-0.15, 0.15)))).connect(this.birds); const t0 = t;
    let lfo = null; if (B.trill) { lfo = c.createOscillator(); const m = c.createGain(); lfo.frequency.value = B.trill[0]; m.gain.value = B.trill[1] * 1000; lfo.connect(m); m.connect(o.frequency); lfo.start(t0); }
    for (const [a, b, len, gap] of B.phrase()) {
      for (const [q, m] of [[o, 1], [o2, 2.01]]) { q.frequency.setValueAtTime(a * 1000 * k * m, t); q.frequency.exponentialRampToValueAtTime(b * 1000 * k * m, t + len); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(B.vol * rnd(0.75, 1), t + Math.min(0.02, len * 0.3)); g.gain.setValueAtTime(B.vol * 0.8, t + len * 0.65); g.gain.linearRampToValueAtTime(0, t + len);
      t += len + gap;
    }
    o.start(t0); o2.start(t0); o.stop(t + 0.05); o2.stop(t + 0.05); lfo?.stop(t + 0.05); o.onended = () => g.disconnect();
  }
  get can() { return this.A.ready && this.A.ctx.state === 'running'; }
  // one round drop: a tone that slides up as its bubble closes
  drop(f, vol, into = this.A.bus.sfx, at = 0) {
    const c = this.A.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(into); o.start(t); o.stop(t + 0.13); o.onended = () => g.disconnect();
  }
  wash(from, to, len, vol, Q = 0.9, at = 0) {
    const c = this.A.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.A.noiseBuf(); f.type = 'bandpass'; f.Q.value = Q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.16); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    this.A.toSide(s.connect(f).connect(g), rnd(-0.2, 0.2)).connect(this.A.bus.sfx); s.start(t, Math.random()); s.stop(t + len + 0.02); s.onended = () => g.disconnect();
  }
  // a foot into the water (k: how hard), and out of it again
  step(k = 0.5) { if (!this.can) return; const r = rnd(0.85, 1.2); this.wash(900 * r, 380 * r, 0.2 + k * 0.16, 0.12 + k * 0.24); this.wash(1500 * r, 2900 * r, 0.16 + k * 0.1, 0.03 + k * 0.07, 1.4, 0.07); for (let i = 0; i < 2 + k * 5; i++) this.drop(rnd(420, 1500), rnd(0.012, 0.035) * (0.6 + k), undefined, rnd(0.05, 0.34)); }
  plop(k = 0.5) { if (!this.can) return; this.drop(rnd(330, 620), 0.06 * k + 0.03); this.wash(800, 420, 0.09, 0.05 * k); }
  throwFood() { if (!this.can) return; for (let i = 0; i < 9; i++) this.drop(rnd(700, 1700), rnd(0.01, 0.025), undefined, 0.35 + i * 0.045 + rnd(0, 0.05)); }
  pour() { if (!this.can) return; for (let i = 0; i < 16; i++) this.drop(380 + i * 38 + rnd(-40, 40), rnd(0.02, 0.05), undefined, i * 0.055 + rnd(0, 0.03)); this.wash(2400, 5200, 0.9, 0.03, 0.6, 0.85); }
  // a flask filling up from so full to so full (0..1): the fuller, the higher it gurgles
  fill(from, to, secs) { if (!this.can) return; const n = Math.max(3, Math.round(secs * 20)); for (let i = 0; i < n; i++) { const k = i / n; this.drop((340 + (from + (to - from) * k) * 520) * rnd(0.92, 1.08), rnd(0.014, 0.034), undefined, 0.08 + k * secs + rnd(0, 0.02)); } this.wash(700 + from * 900, 900 + to * 1300, secs + 0.15, 0.022, 0.8, 0.05); }
  // a full one is stopped: a glass touched, soft, each colour its own note of one scale
  glass(i = 0) {
    if (!this.can) return; const c = this.A.ctx, f = 523.25 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + (i > 4 ? 1 : 0));
    for (const [m, vol, len, at] of [[1, 0.07, 1.3, 0], [2.76, 0.014, 0.5, 0], [1.5, 0.04, 1.4, 0.14]]) { const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(this.A.bus.sfx); o.start(t); o.stop(t + len + 0.02); o.onended = () => g.disconnect(); }
  }
  // a cat that likes what you're doing: three or four breaths. k: how deep its voice is (under 1: a big cat)
  async purr(k = 1) {
    if (!this.can) return;
    const A = this.A, c = A.ctx, asked = c.currentTime; let B = null;
    try { B = await (this.cat ||= fetch('/audio/sfx/purr.mp3').then((r) => { if (!r.ok) throw new Error(`purr: ${r.status}`); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b))); } catch (e) { this.cat = null; console.warn('the cat stays silent:', e); return; }
    const t = c.currentTime; if (!this.can || t - asked > 2 || (this.purrs?.end || 0) - t > 1.2) return; // (too late by now; or it is purring already)
    const [i, j] = [[0, 4], [0, 3], [1, 4]][Math.floor(Math.random() * 3)], rate = k * rnd(0.97, 1.03), len = (BREATHS[j] - BREATHS[i]) / rate, s = c.createBufferSource(), g = c.createGain();
    if (this.purrs?.end > t) this.purrs.g.gain.setTargetAtTime(0, t, 0.08);
    s.buffer = B; s.playbackRate.value = rate; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.12); g.gain.setValueAtTime(0.7, t + len - 0.35); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(g).connect(A.bus.sfx); s.start(t, BREATHS[i]); s.stop(t + len + 0.02); s.onended = () => g.disconnect(); this.purrs = { g, end: t + len };
  }
  // hello: a cat's short rolled trill, or a fox's two small yips
  mrrp(fox = false) {
    if (!this.can) return;
    const c = this.A.ctx, one = (at, a, b, len, roll) => {
      const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len * 0.7); o.frequency.exponentialRampToValueAtTime(b * 0.86, t + len);
      f.type = 'bandpass'; f.frequency.value = fox ? 1500 : 1050; f.Q.value = 2.2; f2.type = 'lowpass'; f2.frequency.value = 3200; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.03); g.gain.setValueAtTime(0.11, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len);
      if (roll) { const l = c.createOscillator(), m = c.createGain(); l.frequency.value = roll; m.gain.value = 0.06; l.connect(m).connect(g.gain); l.start(t); l.stop(t + len * 0.55); }
      o.connect(f).connect(f2).connect(g).connect(this.A.bus.sfx); o.start(t); o.stop(t + len + 0.02); o.onended = () => g.disconnect();
    };
    const k = rnd(0.92, 1.1); if (fox) { one(0, 620 * k, 980 * k, 0.11, 0); one(0.17, 680 * k, 1080 * k, 0.13, 0); } else one(0, 400 * k, 660 * k, 0.32, 24);
  }
}
