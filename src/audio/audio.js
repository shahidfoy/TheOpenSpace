// THE SOUND ENGINE. Everything is synthesised with Web Audio (no files to download): a mixer with buses, a car
// engine, tyre squeal, impacts, a city hum and short UI blips. Browsers only start audio after a user gesture, so
// the context is created lazily and resumed on the first tap or key press.
//
//   import { audio } from '../audio/audio.js';
//   audio.engine.set({ on, rpm 0..1, load 0..1 })   (per frame while driving)
//   audio.tyres.set(slip 0..1)                        (per frame)
//   audio.hit(strength 0..1)                          (one-shot)
//   audio.city.set(level 0..1, night 0..1)            (per frame at street level)
//   audio.siren.set(level 0..1)                       (per frame: the police chasing you)
//   audio.rotor.set(level 0..1)                       (per frame: the police helicopter overhead)
//   audio.scream()                                    (one-shot: a pedestrian's yelp)
//   audio.train.set(speed m/s, accel m/s², inside)   (per frame: riding a train)
//   audio.clack(s)  audio.chime(kind)                (one-shots: a rail joint; 'door' / 'close' / 'next')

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

// a wailing two-tone police siren: a square through a band-pass, the pitch swept by a slow LFO
class Siren {
  constructor(A) { this.A = A; this.out = null; }
  build() {
    const c = this.A.ctx;
    this.o = c.createOscillator(); this.o.type = 'square'; this.o.frequency.value = 900;
    this.lfo = c.createOscillator(); this.lfo.type = 'triangle'; this.lfo.frequency.value = 0.35;
    const depth = c.createGain(); depth.gain.value = 320;
    this.lfo.connect(depth).connect(this.o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 1.4;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.o.connect(f).connect(this.out).connect(this.A.bus.sfx);
    this.o.start(); this.lfo.start();
  }
  set(g) {
    if (!this.A.ready || (!g && !this.out)) return;
    if (!this.out) this.build();
    this.out.gain.setTargetAtTime(Math.min(0.09, g * 0.09), this.A.ctx.currentTime, 0.2);
  }
}

// a helicopter's blade thump: low noise chopped by a fast square LFO
class Rotor {
  constructor(A) { this.A = A; this.out = null; }
  build() {
    const c = this.A.ctx;
    const src = c.createBufferSource(); src.buffer = this.A.noiseBuf(); src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const chop = c.createGain(); chop.gain.value = 0.5;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 11;
    const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(chop.gain);
    this.out = c.createGain(); this.out.gain.value = 0;
    src.connect(f).connect(chop).connect(this.out).connect(this.A.bus.sfx);
    src.start(); lfo.start();
  }
  set(g) {
    if (!this.A.ready || (!g && !this.out)) return;
    if (!this.out) this.build();
    this.out.gain.setTargetAtTime(Math.min(0.5, g * 0.5), this.A.ctx.currentTime, 0.3);
  }
}

// a train from the inside: the rumble of the bogies, the hiss of air past the body and the inverter's whine
// rising through its steps as it pulls away (and falling as it brakes)
class TrainSound {
  constructor(A) { this.A = A; this.o = null; }
  build() {
    const c = this.A.ctx;
    this.rumble = new Noise(this.A, { type: 'lowpass', freq: 140, q: 0.9 });
    this.air = new Noise(this.A, { type: 'bandpass', freq: 700, q: 0.5 });
    this.o = c.createOscillator(); this.o.type = 'sawtooth'; this.o.frequency.value = 300;
    this.o2 = c.createOscillator(); this.o2.type = 'sine'; this.o2.frequency.value = 600;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 4;
    this.wg = c.createGain(); this.wg.gain.value = 0;
    this.o.connect(f); this.o2.connect(f); f.connect(this.wg).connect(this.A.bus.engine);
    this.o.start(); this.o2.start();
  }
  set(v = 0, acc = 0, inside = true) {
    if (!this.A.ready || (!v && !this.o)) return;
    if (!this.o) this.build();
    const t = this.A.ctx.currentTime, k = inside ? 1 : 0.5;
    this.rumble.level(Math.min(0.2, 0.02 + v * 0.009) * k * (v > 0.1 ? 1 : 0.4), 90 + v * 5, 0.3);
    this.air.level(Math.min(0.05, v * 0.0018) * k, 500 + v * 30, 0.4);
    // the whine: steps of pitch (the inverter changing modes) while pulling or braking hard, quiet while coasting
    const step = v < 6 ? 1 : v < 12 ? 1.6 : 2.2, f = (180 + v * 38) / step + v * 14;
    const pull = Math.min(1, Math.abs(acc) / 0.6) * (v > 0.3 && v < 30 ? 1 : 0);
    this.o.frequency.setTargetAtTime(f, t, 0.08); this.o2.frequency.setTargetAtTime(f * 2.01, t, 0.08);
    this.wg.gain.setTargetAtTime(0.03 * pull * k, t, 0.25);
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
    // THE AMBIENCE MIX on top: rain (a hiss and the patter on the ground), the murmur of a crowd around you, and
    // wind that rises with your speed and height
    const rain = new Noise(this, { type: 'highpass', freq: 2400, q: 0.5, bus: 'amb' });
    const patter = new Noise(this, { type: 'bandpass', freq: 900, q: 0.8, bus: 'amb' });
    const crowd = new Noise(this, { type: 'bandpass', freq: 520, q: 1.6, bus: 'amb' });
    const wind = new Noise(this, { type: 'lowpass', freq: 400, q: 0.9, bus: 'amb' });
    let ct = 0;
    this.ambience = {
      // rain 0..1, crowd 0..1 (people near you), wind 0..1
      set: (rn = 0, cw = 0, wd = 0, dt = 0.016) => {
        rain.level(rn * 0.05, null, 0.8); patter.level(rn * 0.04, null, 0.8);
        ct += dt;
        const chatter = 0.75 + 0.25 * Math.sin(ct * 2.3) * Math.sin(ct * 0.7 + 1); // voices rising and falling
        crowd.level(cw * 0.05 * chatter, 420 + 220 * Math.sin(ct * 1.7) ** 2, 0.15);
        wind.level(wd * 0.09, 250 + wd * 700, 0.4);
      },
    };
    // THE SEA: a low rumble and the hiss of foam, swelling and drawing back with each wave
    const roll = new Noise(this, { type: 'lowpass', freq: 380, q: 0.5, bus: 'amb' });
    const wash = new Noise(this, { type: 'bandpass', freq: 1500, q: 0.4, bus: 'amb' });
    this.sea = {
      // k 0..1 how near and how rough, beat 0..1 where in the wave (1 as it breaks)
      set: (k = 0, beat = 0) => { roll.level(k * (0.1 + 0.12 * beat), 260 + 260 * beat, 0.35); wash.level(k * (0.015 + 0.075 * beat * beat), 1100 + 900 * beat, 0.3); },
    };
    this.siren = new Siren(this);
    this.train = new TrainSound(this);
    this.rotor = new Rotor(this);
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

  // a pedestrian's short scream: a formant-ish sawtooth glide, a little random each time
  scream(s = 1) {
    if (!this.ready || (this._scrT && this.ctx.currentTime - this._scrT < 0.25)) return;
    const c = this.ctx, t = c.currentTime;
    this._scrT = t;
    const p = 520 + Math.random() * 380;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(p, t); o.frequency.linearRampToValueAtTime(p * 1.35, t + 0.12); o.frequency.exponentialRampToValueAtTime(p * 0.7, t + 0.5);
    const vib = c.createOscillator(); vib.frequency.value = 7; const vg = c.createGain(); vg.gain.value = 18; vib.connect(vg).connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07 * s, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(this.bus.sfx); o.start(t); vib.start(t); o.stop(t + 0.6); vib.stop(t + 0.6);
  }

  // the bogie wheels over a rail joint: a dull double knock
  clack(s = 1) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    for (const d of [0, 0.085]) {
      const n = c.createBufferSource(); n.buffer = this.noiseBuf();
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 1.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.16 * s, t + d + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.09);
      n.connect(f).connect(g).connect(this.bus.sfx); n.start(t + d, Math.random()); n.stop(t + d + 0.12);
    }
  }
  // the chimes in a train: the doors' two-tone ('door' opening, 'close' quicker, three times) and the soft rising
  // notes before an announcement ('next')
  chime(kind = 'door') {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime;
    const notes = kind === 'next' ? [[659, 0], [784, 0.16], [988, 0.32], [1319, 0.48]]
      : kind === 'close' ? [[880, 0], [698, 0.18], [880, 0.4], [698, 0.58], [880, 0.8], [698, 0.98]]
      : [[988, 0], [784, 0.35]];
    for (const [f, d] of notes) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 3;
      const g = c.createGain(), t = t0 + d, len = kind === 'next' ? 0.5 : kind === 'close' ? 0.3 : 0.9;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const g2 = c.createGain(); g2.gain.value = 0.15;
      o.connect(g); o2.connect(g2).connect(g); g.connect(this.bus.ui);
      o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
    }
  }

  // a level crossing's bell, a stroke at a time: two bright notes in turn
  bell(high, s = 1) {
    if (!this.ready || s <= 0) return;
    const c = this.ctx, t = c.currentTime;
    for (const [f, k] of [[high ? 760 : 700, 1], [high ? 1905 : 1760, 0.35]]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07 * k * s + 0.0002, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(g).connect(this.bus.sfx); o.start(t); o.stop(t + 0.36);
    }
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
