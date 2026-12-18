// THE SOUND ENGINE. Everything is synthesised with Web Audio (no files to download): a mixer with buses, a car
// engine, tyre squeal, impacts, a city hum and short UI blips. Browsers only start audio after a user gesture, so
// the context is created lazily and resumed on the first tap or key press.
//
//   import { audio } from '../audio/audio.js';
//   audio.engine.set({ on, rpm 0..1, load 0..1 })   (per frame while driving)
//   audio.tyres.set(slip 0..1)                        (per frame)
//   audio.hit(strength 0..1)                          (one-shot)
//   audio.city.set(level 0..1, night 0..1)            (per frame at street level)

const KEY = 'openspace_sound';

class Engine {
  constructor(A) {
    this.A = A;
    this.out = null;
  }
  build() {
    const { ctx, bus } = this.A;
    // two detuned saws an octave apart, a square sub, through a low-pass that opens with load: a cartoon V6
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 4;
    this.oscs = [['sawtooth', 1, 0.5], ['sawtooth', 2.005, 0.25], ['square', 0.5, 0.35]].map(([type, mul, g]) => {
      const o = ctx.createOscillator(); o.type = type;
      const gn = ctx.createGain(); gn.gain.value = g;
      o.connect(gn).connect(this.lp); o.start();
      return { o, mul };
    });
    // a fast amplitude wobble: the firing pulses
    this.trem = ctx.createGain(); this.trem.gain.value = 0.7;
    this.lfo = ctx.createOscillator(); this.lfo.type = 'square';
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.3;
    this.lfo.connect(lfoG).connect(this.trem.gain); this.lfo.start();
    this.lp.connect(this.trem).connect(this.out).connect(bus.engine);
  }
  set({ on = false, rpm = 0, load = 0, kind = 'car' } = {}) {
    if (!this.A.ready || (!on && !this.out)) return;
    if (!this.out) this.build();
    const t = this.A.ctx.currentTime;
    const base = kind === 'bike' ? 38 : kind === 'bicycle' ? 0 : 30; // idle firing frequency (Hz)
    const span = kind === 'bike' ? 150 : 110;
    const f = base + rpm * span;
    for (const { o, mul } of this.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.05);
    this.lfo.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.lp.frequency.setTargetAtTime(220 + load * 1400 + rpm * 900, t, 0.06);
    this.out.gain.setTargetAtTime(on && base ? 0.12 + load * 0.16 : 0, t, on ? 0.08 : 0.25);
  }
}

class Noise {
  constructor(A, { type = 'bandpass', freq = 1200, q = 2, bus = 'sfx' } = {}) {
    this.A = A; this.opts = { type, freq, q, bus }; this.out = null;
  }
  build() {
    const { ctx } = this.A;
    const src = ctx.createBufferSource(); src.buffer = this.A.noiseBuf(); src.loop = true;
    this.f = ctx.createBiquadFilter(); this.f.type = this.opts.type; this.f.frequency.value = this.opts.freq; this.f.Q.value = this.opts.q;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    src.connect(this.f).connect(this.out).connect(this.A.bus[this.opts.bus]);
    src.start();
  }
  level(g, freq, tc = 0.06) {
    if (!this.A.ready || (!g && !this.out)) return;
    if (!this.out) this.build();
    const t = this.A.ctx.currentTime;
    this.out.gain.setTargetAtTime(g, t, tc);
    if (freq) this.f.frequency.setTargetAtTime(freq, t, tc);
  }
}

class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false;
    this.muted = (() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } })();
    this.engine = new Engine(this);
    const tyres = new Noise(this, { type: 'bandpass', freq: 1800, q: 6 });
    this.tyres = { set: (slip) => tyres.level(Math.min(0.22, slip * 0.26), 1500 + slip * 900) };
    const hum = new Noise(this, { type: 'lowpass', freq: 260, q: 0.7, bus: 'amb' });
    const hiss = new Noise(this, { type: 'bandpass', freq: 3000, q: 0.6, bus: 'amb' });
    this.city = {
      // distant traffic rumble and a soft air hiss; quieter at night
      set: (lvl, night = 0) => { hum.level(lvl * (0.16 - night * 0.07), null, 0.5); hiss.level(lvl * 0.012, null, 0.5); },
    };
    const unlock = () => this.start();
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { passive: true });
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    // a gentle limiter so crashes on top of the engine never clip
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp).connect(c.destination);
    this.bus = {};
    for (const [k, g] of [['engine', 0.8], ['sfx', 1], ['amb', 0.7], ['ui', 0.5]]) { const n = c.createGain(); n.gain.value = g; n.connect(this.master); this.bus[k] = n; }
    this.ready = true;
  }

  noiseBuf() {
    if (this._noise) return this._noise;
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (this._noise = b);
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(KEY, m ? 'off' : 'on'); } catch {}
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  // a crash: a thump plus a crunch of filtered noise
  hit(s = 1) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g = c.createGain(); g.gain.setValueAtTime(0.5 * s, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(this.bus.sfx); o.start(t); o.stop(t + 0.4);
    const n = c.createBufferSource(); n.buffer = this.noiseBuf();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.4 * s, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3 + 0.3 * s);
    n.connect(f).connect(ng).connect(this.bus.sfx); n.start(t, Math.random()); n.stop(t + 0.7);
  }

  // a short two-note blip for buttons and pickups
  blip(up = true) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(up ? 660 : 520, t); o.frequency.setValueAtTime(up ? 990 : 390, t + 0.05);
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(this.bus.ui); o.start(t); o.stop(t + 0.14);
  }
}

export const audio = new AudioEngine();
