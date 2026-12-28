// THE SOUND ENGINE: a mixer with buses, and every sound the game makes. The engines, tyres, crashes, blows, blades, guns, voices,
// sirens and trains are recordings of the real thing (bank.js; made by music/sfx.py), never the same take twice running; chimes,
// bells, blips and air are made here with Web Audio; the music is files (score.js, radio.js). Browsers only start audio after a
// user gesture, so the context is created lazily and resumed on the first tap or key press.
//
//   import { audio } from '../audio/audio.js';
//   audio.engine.set({ on, type, v, vmax, throttle, boost, slip, air, health })   (per frame while driving: engine.js)
//   audio.tyres.set(skid 0..1, m/s, { body, brake })          (per frame: skid.js)
//   audio.hit(strength 0..1)                          (one-shot: a car into something)
//   audio.city.set({ cars, cam, inside, on })         (per frame: the traffic round you, each car from where it is: city.js)
//   audio.wind.set(k 0..1)                            (per frame: how fast the vehicle you are in goes)
//   audio.siren.set(level 0..1)                       (per frame: the police chasing you)
//   audio.rotor.set(level 0..1)                       (per frame: the police helicopter overhead)
//   audio.space.set(k 0..1)                           (per frame: in a road tunnel, where everything booms)
//   audio.scream()                                    (one-shot: a pedestrian's yelp)
//   audio.train.set(speed m/s, accel m/s², inside)   (per frame: riding a train)
//   audio.play(name, { vol, rate, gap })             (one-shot: a swing, a shot, a block ... see ACTS)
//   audio.shot(name, { vol, rate, at, low, bus })     (one-shot: a recording by its name in bank.json)
//   audio.setMuted(on)  audio.setLevel('music' | 'sounds', 0..1)
//   audio.clack(s)  audio.chime(kind)                (one-shots: a rail joint; 'door' / 'close' / 'next')
import { loadBank, fetchStrips } from './bank.js';
import { Engine } from './engine.js';
import { Space } from './space.js';
import { City } from './city.js';

const KEY = 'openspace_sound', LEVELS = 'openspace_levels';

// what people and mechs do, by name; what is not here makes no sound
//   rec: [[recording, loudness, rate, s later, ceiling Hz], ...]: recordings on top of each other
//   air: [from Hz, to Hz, seconds, loudness]: a rush of air, for what no blade does; blip: up or down
const ACTS = {
  slash: { rec: [['slash', 0.68]] }, slashBig: { rec: [['slashBig', 0.68]] }, scythe: { rec: [['slashBig', 0.55, 0.82], ['slash', 0.14, 0.8, 0.03]] },
  dash: { rec: [['land', 0.4, 1.35], ['slash', 0.2, 0.72, 0.02]], air: [500, 2400, 0.24, 0.16] }, ult: { rec: [['slashBig', 0.5, 0.6], ['heavy', 0.4, 0.8, 0.06]], air: [240, 1500, 0.45, 0.1] },
  awaken: { rec: [['heavy', 0.6, 0.7], ['rifle', 0.22, 0.45, 0.02, 900]], air: [200, 900, 0.55, 0.1] },
  pistol: { rec: [['pistol', 0.5]] }, fan: { rec: [['fan', 0.68]] }, rifle: { rec: [['rifle', 1.7], ['fan', 0.8, 0.78]] },
  hit: { rec: [['punch', 0.75]] }, hitBig: { rec: [['heavy', 0.88], ['punch', 0.4, 0.9]] }, weak: { rec: [['punch', 0.8, 0.72], ['clash', 0.26, 0.82], ['fall', 0.6, 1.3], ['land', 0.7, 0.75]] },
  ko: { rec: [['ko', 1]] }, hurt: { rec: [['punch', 0.7, 0.85], ['heavy', 0.4, 1.2, 0, 700]] },
  ultEnd: { rec: [['heavy', 0.9, 0.7], ['rifle', 0.5, 0.55, 0, 2200]] }, orbit: { rec: [['rifle', 0.8, 0.5, 0.42, 2600], ['heavy', 0.9, 0.6, 0.42]] },
  block: { rec: [['clash', 0.34, 0.8, 0, 4200], ['punch', 0.42, 0.85]] }, parry: { rec: [['parry', 0.5, 0.95, 0, 7500]] },
  reload: { rec: [['reload', 0.34]] }, land: { rec: [['land', 0.5]] }, scope: { rec: [['click', 0.16]] }, kerb: { rec: [['bump', 0.45, 0.72, 0, 900]] }, runover: { rec: [['fall', 0.8], ['bump', 0.5, 0.8]] },
  perfect: { blip: true }, daze: { blip: true }, call: { blip: true }, marked: { blip: true }, crew: { blip: false },
};

// what a street of tall buildings answers loudest
const ECHO = { pistol: 2.6, fan: 2.6, rifle: 2.8, crash: 1.8, wreck: 2, heavy: 1.6, parry: 1.6, siren: 1.2, slash: 0.15, cry: 0.5, slashBig: 0.2 };
const WIDE = new Set(['rifle', 'fan', 'pistol', 'crash', 'wreck', 'heavy', 'parry', 'glass']);

class Noise {
  constructor(A, { type = 'bandpass', freq = 1200, q = 2, bus = 'sfx', side = 0 } = {}) {
    this.A = A; this.opts = { type, freq, q, bus, side }; this.out = null;
  }
  build() {
    const { ctx } = this.A;
    const src = ctx.createBufferSource(); src.buffer = this.A.noiseBuf(); src.loop = true;
    this.f = ctx.createBiquadFilter(); this.f.type = this.opts.type; this.f.frequency.value = this.opts.freq; this.f.Q.value = this.opts.q;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.A.toSide(src.connect(this.f).connect(this.out), this.opts.side).connect(this.A.bus[this.opts.bus]);
    src.start(0, Math.random() * 2);
  }
  level(g, freq, tc = 0.06) {
    if (!this.A.ready || (!g && !this.out)) return;
    if (!this.out) this.build();
    const t = this.A.ctx.currentTime;
    this.out.gain.setTargetAtTime(g, t, tc);
    if (freq) this.f.frequency.setTargetAtTime(freq, t, tc);
  }
}

// a loop of a recording that goes on while it is wanted: level(loudness, rate, s to get there)
class Bed {
  constructor(A, name, { bus = 'sfx', low = 0, room = 0, wide = 0, turn = false } = {}) { this.A = A; this.name = name; this.o = { bus, low, room, wide, turn }; this.out = null; }
  build() {
    const { ctx: c, bank } = this.A, r = bank.loops[this.name], from = Math.random() * r.len;
    this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = this.o.low || 18000;
    this.out = c.createGain(); this.out.gain.value = 0; this.f.connect(this.out).connect(this.A.bus[this.o.bus]);
    if (this.o.turn && c.createStereoPanner) { this.p = c.createStereoPanner(); this.out.disconnect(); this.out.connect(this.p).connect(this.A.bus[this.o.bus]); }
    if (this.o.room) this.A.space.from(this.out, this.o.room);
    // (wide: two places in the recording at once, one to each side, so it is round you and not a point)
    this.src = (this.o.wide ? [-this.o.wide, this.o.wide] : [0]).map((side, i) => {
      const s = c.createBufferSource(); s.buffer = r.buf; s.loop = true; this.A.toSide(s, side, this.o.wide ? 0.75 : 1).connect(this.f); s.start(c.currentTime, (from + i * r.len * 0.47) % r.len); return s;
    });
  }
  level(g, rate = 1, tc = 0.05, low = 0) {
    if (!this.A.bank || (!g && !this.out)) return;
    if (!this.out) this.build();
    const t = this.A.ctx.currentTime;
    this.out.gain.setTargetAtTime(g, t, tc); for (const s of this.src) s.playbackRate.setTargetAtTime(rate, t, tc);
    if (low) this.f.frequency.setTargetAtTime(low, t, tc);
  }
}

// tyres: they chirp as they let go, then howl for as long as they slide, higher the faster
class Tyres {
  constructor(A) {
    this.A = A; this.howl = new Bed(A, 'skid', { room: 0.5, wide: 0.55 }); this.bark = new Bed(A, 'slide', { room: 0.3, wide: 0.35 });
    this.rub = [-0.5, 0.5].map((side) => new Noise(A, { type: 'lowpass', freq: 900, q: 0.8, side })); this.was = 0; this.k = 0; this.jit = 0; this.t = 0;
  }
  // body: the vehicle's size in sound (1 a car; a bus's tyres howl lower, a motorbike's higher). brake: hard on the pedal
  set(slip = 0, v = 12, { body = 1, brake = 0 } = {}) {
    if (!this.A.bank) return;
    const t = this.A.ctx.currentTime, dt = Math.min(0.1, Math.max(0, t - this.t)); this.t = t;
    const f = Math.min(1, Math.abs(v) / 30), to = Math.min(1, Math.max(0, (slip - 0.05) / 0.85));
    if (to > 0.25 && this.was < 0.06 && Math.abs(v) > 2) this.A.shot('chirp', { vol: 0.07 + 0.08 * to, rate: body, gap: 0.6, pan: 0.3 });
    this.was += (to - this.was) * 0.2;
    // the rubber heats and grabs: the howl swells in, wavers as it slides and droops as it bites again
    this.k += (to - this.k) * (1 - Math.exp(-dt / (to > this.k ? 0.13 : 0.2))); this.jit += ((Math.random() - 0.5) * 2 - this.jit) * Math.min(1, dt * 11);
    const k = this.k, on = k > 0.004, loud = 0.8 + 0.5 * this.jit;
    this.howl.level(on ? k ** 1.15 * 0.26 * (0.5 + 0.5 * f) * loud : 0, body * (0.66 + 0.2 * f + 0.36 * k + 0.09 * this.jit), 0.05);
    this.bark.level(on ? k * 0.2 * (0.55 + 0.45 * (1 - f)) * (1.6 - loud) : 0, body * (0.76 + 0.2 * f + 0.14 * k - 0.06 * this.jit), 0.06, 1800 + 5000 * k);
    const press = Math.abs(v) > 1.5 ? brake * (0.35 + 0.65 * f) : 0;
    for (const r of this.rub) r.level(on || press ? (k * 0.1 + press * 0.04) * (0.4 + 0.6 * f) * (0.85 + 0.3 * this.jit) : 0, body * (420 + 900 * f + 500 * k), 0.07);
  }
}

// the police behind you: a real wail, clearer the nearer
class Siren {
  constructor(A) { this.A = A; this.bed = new Bed(A, 'siren', { room: 1.4, turn: true }); }
  set(g) {
    if (this.bed.p) { const t = this.A.ctx.currentTime; this.bed.p.pan.setTargetAtTime(Math.sin(t * 0.55) * 0.45, t, 0.3); }   // (it weaves about behind you)
    this.bed.level(Math.min(1, g) ** 1.5 * 0.27, 1, 0.2, 700 + g * 5000);
  }
}

// a helicopter overhead: each blade slaps the air its own way, the turbine hisses over it, and it never holds still
class Rotor {
  constructor(A) { this.A = A; this.out = null; }
  build() {
    const c = this.A.ctx, r = c.sampleRate, beats = 43, n = Math.round(r * 4.03), b = c.createBuffer(1, n, r), d = b.getChannelData(0), any = (a, z) => a + Math.random() * (z - a);
    // four seconds, every slap another; what a slap leaves over runs on into the next, and the last into the first
    for (let q = 0; q < beats; q++) {
      const at = Math.round(((q + any(-0.05, 0.05)) / beats) * n), loud = any(0.55, 1.05) * (q % 2 ? 0.8 : 1.2), deep = any(52, 66), dry = any(26, 44), crack = any(30, 75), edge = any(0.08, 0.3); let y = 0, z = 0;
      for (let i = 0; i < r * 0.2; i++) {
        const s = i / r, w = Math.random() * 2 - 1; y += edge * (w - y); z += 0.05 * (w - z);
        d[(at + i + n) % n] += loud * Math.min(1, s / 0.004) * (Math.sin(2 * Math.PI * (deep * s + 0.5 * (1 - Math.exp(-s * 60)))) * Math.exp(-s * dry) * 0.7 + y * Math.exp(-s * crack) * 1.5 + z * Math.exp(-s * 16) * 1.3);
      }
    }
    this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 500;
    this.out = c.createGain(); this.out.gain.value = 0; this.f.connect(this.out).connect(this.A.bus.sfx); this.A.space.from(this.out, 0.8);
    this.src = [-0.5, 0.5].map((side, i) => { const s = c.createBufferSource(), late = c.createDelay(0.1); s.buffer = b; s.loop = true; late.delayTime.value = i * 0.011; this.A.toSide(s.connect(late), side, 0.7).connect(this.f); s.start(); return s; });
    const hiss = c.createBufferSource(); hiss.buffer = this.A.noiseBuf(); hiss.loop = true; hiss.start();
    this.sing = [[1150, 22, 0.55], [2310, 26, 0.1], [4300, 5, 0.05]].map(([f, q, g], i) => { const p = c.createBiquadFilter(), v = c.createGain(); p.type = 'bandpass'; p.frequency.value = f; p.Q.value = q; v.gain.value = g; this.A.toSide(hiss.connect(p).connect(v), i - 1).connect(this.f); return { p, f }; });
  }
  set(g) {
    if (!this.A.ready || (!g && !this.out)) return;
    if (!this.out) this.build();
    // (it banks and drifts: the beat is never quite the same, and it rises as it comes towards you)
    const t = this.A.ctx.currentTime, was = this.g ?? g; this.g = was + (g - was) * 0.1;
    const r = 1 + Math.sin(t * 0.9) * 0.022 + Math.sin(t * 2.3) * 0.014 + Math.max(-0.06, Math.min(0.06, (g - this.g) * 0.4)), swing = 1 + Math.sin(t * 0.7 + 1) * 0.22;
    for (const s of this.src) s.playbackRate.setTargetAtTime(r, t, 0.2);
    for (const w of this.sing) w.p.frequency.setTargetAtTime(w.f * r * (1 + (r - 1) * 2), t, 0.2);
    this.out.gain.setTargetAtTime(Math.min(0.42, g * 0.42) * swing, t, 0.3); this.f.frequency.setTargetAtTime((350 + g * g * 3000) * swing, t, 0.3);
  }
}

// a train: a recording of the ride (its bogies, its body, the air going by), and the inverter's whine rising through its steps
// as it pulls away (and falling as it brakes)
class TrainSound {
  constructor(A) { this.A = A; this.o = null; }
  build() {
    const c = this.A.ctx;
    this.ride = new Bed(this.A, 'train', { bus: 'engine', wide: 0.8 });
    // (three motors on the car, none quite with the others, heard through its floor)
    this.wg = c.createGain(); this.wg.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.8; this.floor = f; f.connect(this.wg).connect(this.A.bus.engine);
    this.o = [[1, 'sawtooth', 0.4, -0.5], [1.006, 'sawtooth', 0.4, 0.5], [2.013, 'triangle', 0.35, 0.2], [2.98, 'triangle', 0.18, -0.3], [0.497, 'triangle', 0.4, 0]].map(([m, type, g, side]) => { const o = c.createOscillator(); o.type = type; this.A.toSide(o, side, g).connect(f); o.start(); return { o, m }; });
  }
  set(v = 0, acc = 0, inside = true) {
    if (!this.A.bank || (!v && !this.o)) return;
    if (!this.o) this.build();
    const t = this.A.ctx.currentTime, k = inside ? 1 : 0.5;
    this.ride.level(Math.min(0.4, 0.03 + v * 0.016) * k * (v > 0.1 ? 1 : 0.3), 0.8 + Math.min(1, v / 30) * 0.35, 0.3, 1100 + v * 260);
    // the whine: steps of pitch (the inverter changing modes) while pulling or braking hard, quiet while coasting
    const step = v < 6 ? 1 : v < 12 ? 1.6 : 2.2, f = (180 + v * 38) / step + v * 14;
    const pull = Math.min(1, Math.abs(acc) / 0.6) * (v > 0.3 && v < 30 ? 1 : 0);
    this.shake = (this.shake || 0) * 0.9 + (Math.random() - 0.5) * 0.004;
    this.o.forEach(({ o, m }, i) => o.frequency.setTargetAtTime(f * m * (1 + this.shake * (i + 1)), t, 0.1)); this.floor.frequency.setTargetAtTime(500 + f * 0.7, t, 0.1);
    this.wg.gain.setTargetAtTime(0.03 * pull * k, t, 0.25);
  }
}

class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false; this.last = {};
    this.levels = { music: 0.8, sounds: 1 };
    try { Object.assign(this.levels, JSON.parse(localStorage.getItem(LEVELS) || '{}')); } catch { /* as they are */ }
    this.muted = (() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } })();
    this.bank = null; this.took = {};
    this.space = new Space(this);
    this.engine = new Engine(this);
    this.tyres = new Tyres(this);
    // (NO BACKGROUND NOISE OUTDOORS: a hum and a hiss for the city, rain, and the sea all came out as rain that never stopped. What you hear of a city is its cars: city.js)
    // the air past a vehicle, rising with its speed: k 0..1
    const wind = [-0.8, 0.8].map((side) => new Noise(this, { type: 'lowpass', freq: 400, q: 0.7, bus: 'amb', side }));
    this.wind = { set: (k = 0) => wind.forEach((w, i) => w.level(k * k * 0.07, 220 + k * 800 + Math.sin(performance.now() / (i ? 700 : 910)) * 80 * k, 0.4)) };
    this.city = new City(this);
    this.siren = new Siren(this);
    this.train = new TrainSound(this);
    this.rotor = new Rotor(this);
    // (the recordings are asked for early, so the first car you sit in has its engine)
    setTimeout(() => { for (const p of Object.values(fetchStrips())) p.catch(() => {}); }, 2500);
    const unlock = () => this.start();
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { passive: true });
    // another tab is in front: silence
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  // given: a context to play into instead of the speakers (tests record with it)
  start(given = null) {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !given) return;
    this.ctx = given || new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    // a gentle hand on the whole, slow enough to let a blow through, then a limiter so nothing clips
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.18;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    comp.connect(lim); lim.connect(this.master); this.master.connect(c.destination);
    // (the sounds go through it; the music has its own way out)
    this.out = { sounds: c.createGain(), music: c.createGain() };
    this.out.sounds.gain.value = this.levels.sounds; this.out.music.gain.value = this.levels.music;
    this.out.sounds.connect(comp); this.out.music.connect(this.master);
    this.bus = {};
    for (const [k, g] of [['engine', 0.8], ['sfx', 0.84], ['amb', 0.7], ['city', 0.8], ['ui', 0.5], ['music', 0.75]]) { const n = c.createGain(); n.gain.value = g; n.connect(k === 'music' ? this.out.music : this.out.sounds); this.bus[k] = n; }
    this.space.build(c, this.out.sounds);
    this.ready = true;
    this.loading = loadBank(c).then((b) => { this.bank = b; }, (e) => { console.warn('sounds not loaded:', e); this.loading = null; });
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

  setLevel(which, v) {
    this.levels[which] = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(LEVELS, JSON.stringify(this.levels)); } catch { /* private mode */ }
    this.out?.[which].gain.setTargetAtTime(this.levels[which], this.ctx.currentTime, 0.05);
  }

  // one of ACTS. gap: not again within so many seconds
  play(name, { vol = 1, rate = 1, gap = 0.05 } = {}) {
    const a = ACTS[name];
    if (!a || !this.ready || this.ctx.state !== 'running') return;
    const c = this.ctx, now = c.currentTime;
    if (now - (this.last[name] ?? -9) < gap) return;
    this.last[name] = now;
    if (name === 'rifle' || name === 'ultEnd') this.duck();
    if (a.rec) for (const [rec, g, k = 1, wait = 0, low = 0] of a.rec) this.shot(rec, { vol: g * vol, rate: k * rate, at: now + wait, low });
    if (a.air) {
      const [from, to, len, g] = a.air, n = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(), t = now; n.buffer = this.noiseBuf();
      f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(from * rate, t); f.frequency.exponentialRampToValueAtTime(to * rate, t + len);
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g * vol + 0.0002, t + len * 0.35); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
      n.connect(f).connect(v).connect(this.bus.sfx); n.start(t, Math.random()); n.stop(t + len + 0.02);
    }
    if (a.blip != null) this.blip(a.blip);
  }

  // one take of a recording, never the last one again, a little higher or lower each time. low: a ceiling (Hz), for something dull
  shot(name, { vol = 1, rate = 1, at = 0, low = 0, gap = 0, bus = 'sfx', room = ECHO[name] || 1, pan = 0 } = {}) {
    const L = this.bank?.shots[name]; if (!L || vol <= 0.002) return;
    const c = this.ctx, now = c.currentTime, t = Math.max(at, now);
    if (gap) { if (now - (this.last['=' + name] ?? -9) < gap) return; this.last['=' + name] = now; }
    let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === this.took[name]) i = (i + 1) % L.length; this.took[name] = i;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = L[i].buf; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); g.gain.value = vol * (0.9 + Math.random() * 0.2);
    if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; s.connect(f).connect(g); } else s.connect(g);
    // the big ones are wide: a little later on one side than on the other
    if (WIDE.has(name)) { const d = c.createDelay(0.05), way = Math.random() < 0.5 ? -1 : 1; d.delayTime.value = 0.009 + Math.random() * 0.006; this.toSide(g, 0.45 * way).connect(this.bus[bus]); this.toSide(g.connect(d), -0.9 * way, 0.6).connect(this.bus[bus]); }
    else this.toSide(g, (pan || 0.12) * (Math.random() * 2 - 1)).connect(this.bus[bus]);
    this.space.from(g, room); s.onended = () => { this.space.drop(g); g.disconnect(); };
    s.start(t);
  }

  // a sound put to one side (-1..1)
  toSide(node, side, vol = 1) {
    const c = this.ctx, g = vol === 1 ? node : node.connect(c.createGain()); if (g !== node) g.gain.value = vol;
    if (!side || !c.createStereoPanner) return g;
    const p = c.createStereoPanner(); p.pan.value = side; return g.connect(p);
  }

  // a car into something, 0..1: a knock, a crash, a wreck with its glass
  hit(s = 1) {
    if (!this.bank || s <= 0.02) return;
    const now = this.ctx.currentTime, was = this.lastHit; if (was && now - was.t < 0.14 && s < was.s + 0.2) return; this.lastHit = { t: now, s };
    if (s < 0.3) this.shot('bump', { vol: 0.25 + s * 1.3 });
    else if (s < 0.72) { this.shot('crash', { vol: 0.33 + s * 0.55 }); this.shot('bump', { vol: 0.4, rate: 0.8, pan: 0.5 }); }
    else {
      this.shot('wreck', { vol: 0.8 + s * 0.25 }); this.shot('crash', { vol: 0.45, rate: 0.85, pan: 0.6 }); this.shot('glass', { vol: 0.2, rate: 0.9, at: now + 0.09 + Math.random() * 0.1, pan: 0.9 });
      this.duck();
    }
  }

  // the engine, the street and the radio make room for something big
  duck() {
    const t = this.ctx.currentTime, dip = (p, v) => { p.setTargetAtTime(v * 0.35, t, 0.02); p.setTargetAtTime(v, t + 0.55, 0.45); };
    dip(this.out.music.gain, this.levels.music); dip(this.bus.engine.gain, 0.8); dip(this.bus.city.gain, 0.8);
  }

  // a pedestrian's yelp, somebody else each time
  scream(s = 1) {
    if (!this.bank || (this._scrT && this.ctx.currentTime - this._scrT < 0.25)) return;
    this._scrT = this.ctx.currentTime;
    this.shot('cry', { vol: 0.3 * s, rate: 0.95 + Math.random() * 0.14, pan: 0.5 });
  }

  // the bogie wheels over a rail joint: a dull double knock
  clack(s = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (const d of [0, 0.085]) this.shot('land', { vol: 0.42 * s * (d ? 0.8 : 1), rate: 1.3, at: t + d, low: 1100, room: 0.2 });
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
