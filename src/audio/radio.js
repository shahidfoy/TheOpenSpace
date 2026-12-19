// THE RADIO. Four stations of original music, generated live with Web Audio (nothing to download, nothing licensed):
// every track is made from a seed (key, tempo, chord progression, groove, melody), so each station plays an endless
// rotation of different songs. Stations keep running when you're not listening, like a real dial: tune in and you
// land in the middle of whatever's on. Between songs the DJ comes in: the station's jingle, then a line read by the
// browser's speech voice, about the song, the station, or the time and weather where you are.
//
//   import { radio } from '../audio/radio.js';
//   radio.update(dt, { on, context })   per frame: on = in a vehicle; context() → { city, temp, sky, hour } for the DJ
//   radio.next() / radio.prev() / radio.tune(i) / radio.off()
//   radio.now → { station, track } (for the HUD)
import { audio } from './audio.js';

const KEY = 'openspace_radio';
const SPB = 16; // steps per bar (16ths)

// ---------------------------------------------------------------- small music theory
const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], MINOR = [0, 2, 3, 5, 7, 8, 10];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// the notes of the chord on scale degree d (0-based): stacked thirds, n notes, as MIDI from root
function chord(root, scale, d, n = 4) {
  const out = [];
  for (let i = 0; i < n; i++) { const k = d + i * 2; out.push(root + scale[k % 7] + 12 * Math.floor(k / 7)); }
  return out;
}

// ---------------------------------------------------------------- titles and artists (invented)
const W1 = ['Midnight', 'Neon', 'Afterglow', 'Velvet', 'Static', 'Paper', 'Chrome', 'Summer', 'Lost', 'Sodium', 'Glass', 'Last', 'Electric', 'Quiet', 'Faded', 'Ultramarine', 'Rooftop', 'Slow', 'Hyper', 'Lucky'];
const W2 = ['Expressway', 'Station', 'Signal', 'Lights', 'Rain', 'Arcade', 'Telephone', 'Loop', 'Weekend', 'Skyline', 'Ferry', 'Bloom', 'Motel', 'Satellite', 'Crossing', 'Vending Machine', 'Overpass', 'Postcard', 'Heartbeat', 'Drift'];
const A1 = ['Mika', 'Kenji', 'Sora', 'Luna', 'Dex', 'Rio', 'Nova', 'Yuki', 'Juno', 'Kai', 'Ama', 'Vic'];
const A2 = ['& the Night Shift', 'Sato', 'Collective', 'Tanaka', '84', 'Holloway', 'Machine', 'Kiss', 'Laurent', 'Club', 'Okada', 'Ultra'];
const titleOf = (r) => `${W1[(r() * W1.length) | 0]} ${W2[(r() * W2.length) | 0]}`;
const artistOf = (r) => `${A1[(r() * A1.length) | 0]} ${A2[(r() * A2.length) | 0]}`;

// ---------------------------------------------------------------- the stations
export const STATIONS = [
  {
    id: 'neon', name: 'NEON FM', freq: '88.1', tag: 'city pop all night', tone: '#ff4f8b',
    bpm: [100, 116], swing: 0, scale: MAJOR, prog: [[3, 2, 5, 0], [0, 5, 3, 4], [5, 3, 0, 4], [1, 4, 0, 5], [3, 4, 2, 5]],
    lines: ['Neon F M, eighty eight point one. City pop, all night long.', 'You are cruising with Neon F M.', 'Windows down. This one is for the night drivers.'],
  },
  {
    id: 'kissaten', name: 'KISSATEN', freq: '76.4', tag: 'lo-fi beats to drive slow to', tone: '#e0a060',
    bpm: [72, 86], swing: 0.55, scale: DORIAN, prog: [[1, 4, 0, 0], [5, 1, 4, 0], [0, 3, 1, 4], [3, 2, 1, 4]],
    lines: ['Kissaten radio. Seventy six point four. Coffee is on.', 'Lo-fi beats to drive slow to.', 'Take it easy out there.'],
  },
  {
    id: 'shuto', name: 'SHUTO 128', freq: '98.7', tag: 'acid and techno off the expressway', tone: '#2fd3e0',
    bpm: [124, 132], swing: 0, scale: MINOR, prog: [[0, 0, 5, 6], [0, 3, 0, 4], [0, 0, 0, 5]],
    lines: ['Shuto one two eight. No brakes.', 'Techno for the expressway. Ninety eight point seven.', 'Keep the needle in the red.'],
  },
  {
    id: 'hyper', name: 'HYPERLANE', freq: '104.5', tag: 'drum and bass at full boost', tone: '#f5d21f',
    bpm: [170, 176], swing: 0, scale: MINOR, prog: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 6, 0, 0]],
    lines: ['Hyperlane, one oh four point five. Full boost.', 'Drum and bass, at the speed of light.', 'Hyperlane. Do not look at the speedometer.'],
  },
];

// one track of a station, all of it from the seed: what plays, bar by bar
function makeTrack(st, seed) {
  const r = rng(seed * 7919 + st.id.length * 104729);
  const bpm = Math.round(st.bpm[0] + r() * (st.bpm[1] - st.bpm[0]));
  const root = 45 + ((r() * 12) | 0); // A2..G#3
  const prog = st.prog[(r() * st.prog.length) | 0];
  const bars = 48 + 8 * ((r() * 5) | 0); // ~2–3 minutes
  // a 2-bar melody motif over the chord tones and the scale, varied on the repeats
  const motif = [];
  for (let i = 0; i < 2 * SPB; i++) {
    const on = r() < (st.id === 'neon' ? 0.42 : st.id === 'kissaten' ? 0.24 : 0.3) && (i % 2 === 0 || r() < 0.35);
    motif.push(on ? { deg: [0, 2, 4, 6, 7, 9, 4, 2][(r() * 8) | 0], len: 1 + ((r() * 3) | 0) } : null);
  }
  // the acid line / bass groove: 16 steps of on, accent, slide, octave
  const groove = Array.from({ length: SPB }, (_, i) => ({ on: i % 4 === 0 || r() < 0.45, acc: r() < 0.3, oct: r() < 0.25 ? 12 : 0, deg: r() < 0.7 ? 0 : [2, 4, 6][(r() * 3) | 0] }));
  // the song's shape: intro, verse, chorus, break, chorus, outro (in bars)
  const sec = (b) => (b < 8 ? 'intro' : b > bars - 8 ? 'outro' : (b % 32) < 16 ? 'verse' : (b % 32) < 28 ? 'chorus' : 'break');
  return { seed, bpm, root, prog, bars, motif, groove, sec, title: titleOf(r), artist: artistOf(r), dur: (bars * 4 * 60) / bpm };
}

// ---------------------------------------------------------------- the radio
class Radio {
  constructor() {
    this.idx = -1; // -1: off
    this.want = (() => { try { const v = localStorage.getItem(KEY); return v == null ? 0 : +v; } catch { return 0; } })();
    this.on = false;
    this.t0 = performance.now() / 1000 - 1234; // the stations have been on the air a while
    this.cache = new Map();
    this.now = null;
    this.timer = null;
    this.onChange = null; // (now) → the HUD shows the station banner
  }

  // which track of station i is on at time t (s since t0), and how far into it
  at(i, t) {
    const st = STATIONS[i];
    let k = 0, left = t;
    for (;;) {
      const key = `${i}:${k}`;
      let tr = this.cache.get(key);
      if (!tr) { tr = makeTrack(st, k + 1); this.cache.set(key, tr); }
      const gap = 6; // the DJ's break between songs
      if (left < tr.dur + gap) return { tr, k, pos: left, dj: left >= tr.dur };
      left -= tr.dur + gap; k++;
      if (this.cache.size > 400) this.cache.clear();
    }
  }

  next() { this.tune(this.idx < 0 ? 0 : (this.idx + 1) % (STATIONS.length + 1) === STATIONS.length ? -1 : this.idx + 1); }
  prev() { this.tune(this.idx < 0 ? STATIONS.length - 1 : this.idx - 1); }
  off() { this.tune(-1); }
  tune(i) {
    this.want = i;
    try { localStorage.setItem(KEY, String(i)); } catch {}
    if (this.on) this.switchTo(i);
  }

  update(dt, { on = false, context = null } = {}) {
    this.context = context || this.context;
    if (on !== this.on) {
      this.on = on;
      this.switchTo(on ? this.want : -1, !on);
    }
  }

  switchTo(i, quiet = false) {
    const A = audio;
    if (!A.ready) A.start();
    if (!A.ready) return;
    this.stopVoice();
    if (this.out) { const o = this.out, cr = this.crackle; o.gain.setTargetAtTime(0, A.ctx.currentTime, 0.08); setTimeout(() => { o.disconnect(); cr?.stop(); }, 600); this.out = null; this.crackle = null; }
    clearInterval(this.timer); this.timer = null;
    this.idx = i;
    if (i < 0) { this.now = null; if (!quiet) this.onChange?.(null); return; }
    if (!quiet) this.static(0.35);
    this.build(i);
    const st = STATIONS[i];
    const { tr, k, pos, dj } = this.at(i, performance.now() / 1000 - this.t0);
    this.now = { station: st, track: tr };
    this.onChange?.(this.now);
    // start on the next bar line of the song in progress
    const spb = 60 / tr.bpm / 4, barT = spb * SPB;
    const bar = dj ? tr.bars : Math.floor(pos / barT) + 1;
    this.step = bar * SPB;
    this.cur = { tr, i, k };
    this.nextT = A.ctx.currentTime + 0.25;
    this.djDone = dj; // tuned in during the break: wait for the next song
    this.timer = setInterval(() => this.schedule(), 25);
  }

  // the station's own channel: its gain, a little room reverb and an echo for the leads
  build(i) {
    const A = audio, c = A.ctx;
    if (!A.bus.music) { const g = c.createGain(); g.gain.value = 0.42; g.connect(A.master); A.bus.music = g; }
    this.out = c.createGain(); this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(1, c.currentTime + 0.3, 0.15);
    this.out.connect(A.bus.music);
    this.dry = c.createGain(); this.dry.connect(this.out);
    if (!this.ir) { // a short decaying-noise room
      const n = c.sampleRate * 1.6, b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / n) ** 2.6; }
      this.ir = b;
    }
    this.rev = c.createConvolver(); this.rev.buffer = this.ir;
    const rg = c.createGain(); rg.gain.value = 0.32; this.rev.connect(rg).connect(this.out);
    this.dly = c.createDelay(1); const fb = c.createGain(); fb.gain.value = 0.32;
    const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    this.dly.connect(dl).connect(fb).connect(this.dly); dl.connect(this.out);
    // lo-fi: everything through a warm, slightly wobbling lowpass, with vinyl crackle underneath
    if (STATIONS[i].id === 'kissaten') {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.4;
      this.dry.disconnect(); this.dry.connect(lp).connect(this.out);
      const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let k = 0; k < n; k++) d[k] = (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : 0) + (Math.random() * 2 - 1) * 0.012;
      const src = c.createBufferSource(); src.buffer = b; src.loop = true;
      const cg = c.createGain(); cg.gain.value = 0.5; src.connect(cg).connect(this.out); src.start();
      this.crackle = src;
    }
  }

  schedule() {
    const A = audio, c = A.ctx;
    if (!this.cur || !this.out) return;
    let { tr } = this.cur;
    const spb = 60 / tr.bpm / 4;
    while (this.nextT < c.currentTime + 0.15) {
      const bar = Math.floor(this.step / SPB), s = this.step % SPB;
      if (bar >= tr.bars) {
        // the song's over: the DJ, then the next one
        if (!this.djDone) { this.djDone = true; this.dj(this.nextT); this.nextT += 6; }
        const key = `${this.cur.i}:${++this.cur.k}`;
        tr = this.cache.get(key) || makeTrack(STATIONS[this.cur.i], this.cur.k + 1);
        this.cache.set(key, tr);
        this.cur.tr = tr; this.step = 0; this.djDone = false;
        this.now = { station: STATIONS[this.cur.i], track: tr };
        this.onChange?.(this.now);
        continue;
      }
      const sw = s % 2 === 1 ? STATIONS[this.cur.i].swing * spb * 0.5 : 0;
      this.play(STATIONS[this.cur.i], tr, bar, s, this.nextT + sw, spb);
      this.nextT += spb;
      this.step++;
    }
  }

  // ------------------------------------------------------------ the instruments
  env(g, t, a, peak, d, sus = 0) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || peak * 0.0005), t + a + d);
  }
  kick(t, v = 1) {
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this.env(g, t, 0.003, 0.9 * v, 0.34);
    o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.4);
  }
  noise(t, v, type, f, q, d, wet = 0) {
    const c = audio.ctx, n = c.createBufferSource(); n.buffer = audio.noiseBuf();
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); this.env(g, t, 0.002, v, d);
    n.connect(fl).connect(g).connect(this.dry); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rev); }
    n.start(t, Math.random() * 1.5); n.stop(t + d + 0.05);
  }
  snare(t, v = 1, wet = 0.4) {
    this.noise(t, 0.38 * v, 'bandpass', 1900, 0.8, 0.18, wet);
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 190;
    this.env(g, t, 0.002, 0.25 * v, 0.09); o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.12);
  }
  hat(t, v = 1, open = false) { this.noise(t, 0.12 * v, 'highpass', 7500, 0.7, open ? 0.22 : 0.035); }
  clap(t, v = 1) { for (let k = 0; k < 3; k++) this.noise(t + k * 0.011, 0.22 * v, 'bandpass', 1400, 1.2, k === 2 ? 0.16 : 0.02, 0.35); }
  // a synth voice: osc type, freq, length, level, filter cutoff (+ envelope amount), into dry / reverb / echo
  tone(t, f, len, v, { type = 'sawtooth', cut = 2000, envAmt = 0, q = 1, a = 0.005, detune = 0, wet = 0, echo = 0, slide = 0 } = {}) {
    const c = audio.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(slide || f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    o.detune.value = detune;
    fl.type = 'lowpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(cut + envAmt, t); fl.frequency.exponentialRampToValueAtTime(Math.max(80, cut), t + Math.min(len, 0.25) + 0.02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, len - 0.03)); g.gain.linearRampToValueAtTime(0, t + len + 0.06);
    o.connect(fl).connect(g).connect(this.dry);
    if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rev); }
    if (echo) { const w = c.createGain(); w.gain.value = echo; g.connect(w).connect(this.dly); }
    o.start(t); o.stop(t + len + 0.1);
  }
  // an electric piano: a sine with a decaying FM bell on top
  epiano(t, f, len, v) {
    const c = audio.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * 1.0;
    mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.6); g.gain.linearRampToValueAtTime(0, t + len + 0.2);
    car.connect(g).connect(this.dry); const w = c.createGain(); w.gain.value = 0.35; g.connect(w).connect(this.rev);
    car.start(t); mod.start(t); car.stop(t + len + 0.3); mod.stop(t + len + 0.3);
  }

  // one 16th step of the song
  play(st, tr, bar, s, t, spb) {
    const sec = tr.sec(bar), full = sec === 'chorus', brk = sec === 'break' || sec === 'intro' || sec === 'outro';
    const deg = tr.prog[bar % tr.prog.length], sc = st.scale;
    const ch = chord(tr.root, sc, deg, 4), bass = tr.root - 12 + sc[deg % 7] + (deg >= 7 ? 12 : 0);
    const barLen = spb * SPB;
    const mel = tr.motif[(bar % 2) * SPB + s];
    const melF = (m) => hz(tr.root + 12 + sc[m.deg % 7] + 12 * Math.floor(m.deg / 7) + (full ? 12 : 0));
    if (st.id === 'neon') {
      if (!brk || sec === 'outro') { if (s % 8 === 0 || (s === 10 && bar % 2)) this.kick(t, 0.85); if (s === 4 || s === 12) this.snare(t, 0.8, 0.6); }
      if (sec !== 'intro') this.hat(t, s % 4 === 2 ? 1 : 0.5);
      if (s === 0) for (const m of ch) this.tone(t, hz(m + 12), barLen * 0.95, 0.035, { cut: 1400, detune: (Math.random() - 0.5) * 14, a: 0.08, wet: 0.5 });
      // slap bass: root and octave, syncopated
      if (sec !== 'intro' && [0, 3, 6, 8, 10, 14].includes(s)) this.tone(t, hz(bass + (s === 6 || s === 14 ? 12 : 0)), spb * 1.6, 0.2, { cut: 500, envAmt: 1600, q: 3, type: 'square' });
      if (mel && !brk) this.tone(t, melF(mel), spb * mel.len * 1.6, 0.07, { type: 'square', cut: 2400, a: 0.01, echo: 0.35, wet: 0.2 });
      if (full && s % 2 === 0) this.tone(t, hz(ch[(s / 2) % 4] + 24), spb * 0.8, 0.025, { type: 'triangle', cut: 4000, echo: 0.2 }); // the arpeggio
    } else if (st.id === 'kissaten') {
      if (sec !== 'intro') { if (s === 0 || s === 10 || (s === 7 && bar % 2)) this.kick(t, 0.75); if (s === 4 || s === 12) this.snare(t, 0.55, 0.25); }
      if (s % 2 === 0) this.hat(t, s % 4 === 0 ? 0.35 : 0.55);
      if (s === 0) for (const m of chord(tr.root, sc, deg, 5)) this.epiano(t + Math.random() * 0.025, hz(m + 12), barLen * 0.9, 0.05);
      if (s === 0 || s === 8 || (s === 11 && bar % 2)) this.tone(t, hz(bass), spb * 3, 0.24, { type: 'sine', cut: 600 });
      if (mel && full) this.epiano(t, melF(mel) * 2, spb * mel.len * 2, 0.04);
    } else if (st.id === 'shuto') {
      if (sec !== 'intro' || bar > 3) if (s % 4 === 0) this.kick(t, 1);
      if (s % 4 === 2) this.hat(t, 0.9, true);
      if (!brk && (s === 4 || s === 12)) this.clap(t, 0.9);
      if (s % 2 === 1 && sec !== 'intro') this.hat(t, 0.35);
      // the 303: a resonant saw whose filter opens and closes over the song
      const G = tr.groove[s];
      if (G.on && sec !== 'intro') {
        const sweep = 300 + 1800 * (0.5 + 0.5 * Math.sin((bar * SPB + s) / (SPB * 8) * Math.PI));
        this.tone(t, hz(bass + 12 + sc[G.deg % 7] + G.oct), spb * 0.9, G.acc ? 0.2 : 0.14, { cut: sweep, envAmt: G.acc ? 2400 : 900, q: 14, slide: G.acc && s % 3 === 0 ? hz(bass + 12 + G.oct - 12) : 0 });
      }
      if (full && s === 6) for (const m of ch.slice(0, 3)) this.tone(t, hz(m + 12), spb * 1.2, 0.05, { cut: 1800, echo: 0.45, wet: 0.3 });
    } else { // hyper: drum and bass
      if (sec !== 'intro') {
        if (s === 0 || s === 10) this.kick(t, 1);
        if (s === 4 || s === 12) this.snare(t, 1, 0.3);
        if (s === 7 || s === 15) this.snare(t, 0.25, 0);
      }
      this.hat(t, s % 2 ? 0.45 : 0.8);
      // the reese: two detuned saws, long notes on the roots
      if (s === 0 && !brk) for (const dt of [-14, 14]) this.tone(t, hz(bass), barLen * 0.98, 0.13, { cut: 380, envAmt: 300, q: 2, detune: dt });
      if (s === 0 && bar % 2 === 0) for (const m of ch) this.tone(t, hz(m + 12), barLen * 2, 0.022, { cut: 1600, a: 0.6, wet: 0.7, detune: (Math.random() - 0.5) * 10 });
      if (mel && full) this.tone(t, melF(mel) * 2, spb * mel.len, 0.05, { type: 'triangle', cut: 5000, echo: 0.4 });
    }
  }

  // ------------------------------------------------------------ the DJ
  dj(t) {
    const st = STATIONS[this.cur.i], last = this.cur.tr;
    // the jingle: three rising notes and a shimmer
    const root = 72;
    [0, 4, 7, 12].forEach((iv, k) => this.tone(t + k * 0.12, hz(root + iv), 0.3, 0.07, { type: 'triangle', cut: 5000, wet: 0.6, echo: 0.3 }));
    this.noise(t, 0.08, 'highpass', 6000, 0.5, 0.9, 0.6);
    const ctx = this.context?.() || {};
    const r = Math.random();
    const say = r < 0.35 ? `That was ${last.artist}, with ${last.title}.`
      : r < 0.7 && ctx.city ? `${ctx.hour != null ? `It's ${ctx.hour} ` : ''}${ctx.temp != null ? `and ${Math.round(ctx.temp)} degrees` : ''}${ctx.sky ? `, ${ctx.sky.toLowerCase()}` : ''} in ${ctx.city}.`
      : st.lines[(Math.random() * st.lines.length) | 0];
    const delay = Math.max(0, (t - audio.ctx.currentTime) * 1000 + 700);
    this.voiceT = setTimeout(() => this.speak(`${say} ${Math.random() < 0.5 ? `${st.name.replace('FM', 'F M')}.` : ''}`), delay);
  }
  speak(text) {
    const S = window.speechSynthesis;
    if (!S || audio.muted || !this.on || this.idx < 0) return;
    const u = new SpeechSynthesisUtterance(text);
    const vs = S.getVoices().filter((v) => /^en/i.test(v.lang));
    if (vs.length) u.voice = vs[(STATIONS[this.idx].id.length * 3) % vs.length];
    u.rate = this.idx === 1 ? 0.92 : 1.06; u.pitch = this.idx === 1 ? 0.9 : 1.05; u.volume = 0.8;
    // duck the music under the voice
    const g = this.out?.gain, c = audio.ctx;
    if (g) { g.setTargetAtTime(0.35, c.currentTime, 0.1); u.onend = () => this.out && this.out.gain.setTargetAtTime(1, c.currentTime, 0.3); }
    S.speak(u);
  }
  stopVoice() { clearTimeout(this.voiceT); try { window.speechSynthesis?.cancel(); } catch {} }

  // between stations: a burst of tuning static
  static(len) {
    const c = audio.ctx, n = c.createBufferSource(); n.buffer = audio.noiseBuf();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6;
    const g = c.createGain(); g.gain.setValueAtTime(0.09, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + len);
    n.connect(f).connect(g).connect(audio.bus.sfx); n.start(); n.stop(c.currentTime + len + 0.05);
  }
}

export const radio = new Radio();
