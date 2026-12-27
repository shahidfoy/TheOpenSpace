// THE SOUND ENGINE. The sounds are recordings of our own making (music/sfx.py renders them): shots.flac holds everything
// that happens once, loops.flac everything that goes on, sounds.json where each one lies. Browsers only start audio
// after a user gesture, so the context is created on the first tap or key press, and the files are fetched then.
//
//   import { audio } from '../audio/audio.js';
//   audio.play(name, { vol, rate, pan, gap })         (one-shot; 'slash' picks slash1, slash2 ... at random)
//   audio.engine.set({ on, rpm 0..1, load 0..1 })     (per frame while driving)
//   audio.tyres.set(slip 0..1)                        (per frame)
//   audio.hit(strength 0..1)                          (a car's knock or crash)
//   audio.city.set(level 0..1, night 0..1)            (per frame at street level)
//   audio.siren.set(level 0..1)                       (per frame: the police chasing you)
//   audio.rotor.set(level 0..1)                       (per frame: the police helicopter overhead)
//   audio.train.set(speed m/s, accel m/s², inside)    (per frame: riding a train)
//   audio.clack(s)  audio.chime(kind)  audio.scream() (a rail joint; 'door' / 'close' / 'next'; a pedestrian's yelp)
//   audio.setMuted(on)  audio.setLevel('music' | 'sounds', 0..1)
//
// The soundtrack is score.js, the car radio radio.js; both play into audio.bus.music.

const KEY = 'openspace_sound', LEVELS = 'openspace_levels';
const DIR = '/audio/';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

// a sound that goes on, started the first time it is wanted. level(g, rate, cut): its loudness, speed and low-pass
class Loop {
  constructor(A, name, bus = 'amb', cut = 0) { this.A = A; this.name = name; this.busName = bus; this.cut = cut; this.out = null; }
  build() {
    const { ctx, bus, loops } = this.A, at = this.A.where?.loops[this.name];
    if (!loops || !at) return false;
    const s = (this.src = ctx.createBufferSource()); s.buffer = loops; s.loop = true; s.loopStart = at[0]; s.loopEnd = at[0] + at[1];
    this.out = ctx.createGain(); this.out.gain.value = 0;
    let n = s;
    if (this.cut) { this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = this.cut; this.f.Q.value = 0.5; n = s.connect(this.f); }
    n.connect(this.out).connect(bus[this.busName]); s.start(0, at[0] + Math.random() * at[1]);
    return true;
  }
  level(g, { rate = 0, cut = 0, tc = 0.06 } = {}) {
    if (!this.A.ready || (g < 0.0005 && !this.out)) return;
    if (!this.out && !this.build()) return;
    const t = this.A.ctx.currentTime;
    this.out.gain.setTargetAtTime(g, t, tc);
    if (rate) this.src.playbackRate.setTargetAtTime(rate, t, tc);
    if (cut && this.f) this.f.frequency.setTargetAtTime(cut, t, tc);
  }
}

// an engine: recordings at a few speeds, the two nearest blended and each bent to the exact one
const MOTORS = { car: [['car0', 900], ['car1', 2200], ['car2', 4200], ['car3', 6400]], bike: [['bike0', 1200], ['bike1', 3800], ['bike2', 8200]] };
class Engine {
  constructor(A) { this.A = A; this.sets = {}; this.rpm = 0; }
  set({ on = false, rpm = 0, load = 0, kind = 'car' } = {}) {
    const k = kind === 'bicycle' ? null : kind === 'bike' ? 'bike' : 'car';
    if (!this.A.ready || (!on && !this.live)) return;
    this.live = on;
    for (const [name, list] of Object.entries(MOTORS)) {
      const mine = on && name === k;
      if (!mine && !this.sets[name]) continue;
      const S = (this.sets[name] ||= list.map(([n]) => new Loop(this.A, n, 'engine', 900)));
      const lo = list[0][1], top = list[list.length - 1][1] * 1.08, r = lo + (top - lo) * clamp(rpm, 0, 1);
      list.forEach(([, at], i) => {
        const a = list[i - 1]?.[1], b = list[i + 1]?.[1];
        const w = r < at ? (a ? clamp((r - a) / (at - a), 0, 1) : 1) : b ? clamp((b - r) / (b - at), 0, 1) : 1;
        S[i].level(mine ? Math.sin((w * Math.PI) / 2) * (0.34 + load * 0.5 + rpm * 0.16) : 0, { rate: clamp(r / at, 0.5, 2), cut: 700 + load * 5200 + rpm * 1800, tc: mine ? 0.06 : 0.2 });
      });
    }
  }
}

class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false; this.last = {};
    this.muted = (() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } })();
    this.levels = { music: 0.8, sounds: 1 };
    try { Object.assign(this.levels, JSON.parse(localStorage.getItem(LEVELS) || '{}')); } catch { /* as they are */ }
    this.engine = new Engine(this);
    const L = (n, bus, cut) => new Loop(this, n, bus, cut);
    const tyres = L('tyres', 'sfx');
    this.tyres = { set: (slip) => tyres.level(Math.min(0.5, slip * 0.6), { rate: 0.85 + slip * 0.3 }) };
    const city = L('city');
    // distant traffic; quieter at night
    this.city = { set: (lvl, night = 0) => city.level(lvl * (0.6 - night * 0.28), { tc: 0.5 }) };
    // THE AMBIENCE on top: rain, the murmur of a crowd around you, and wind that rises with your speed and height
    const rain = L('rain'), crowd = L('crowd'), wind = L('wind');
    this.ambience = {
      // rain 0..1, crowd 0..1 (people near you), wind 0..1
      set: (rn = 0, cw = 0, wd = 0) => { rain.level(rn * 0.6, { tc: 0.8 }); crowd.level(cw * 0.4, { tc: 0.4 }); wind.level(wd * 0.7, { rate: 0.8 + wd * 0.6, tc: 0.4 }); },
    };
    // THE SEA: a low roll and the hiss of foam, swelling and drawing back with each wave
    const sea = L('sea'), foam = L('foam');
    this.sea = {
      // k 0..1 how near and how rough, beat 0..1 where in the wave (1 as it breaks)
      set: (k = 0, beat = 0) => { sea.level(k * (0.35 + 0.45 * beat), { tc: 0.35 }); foam.level(k * (0.05 + 0.4 * beat * beat), { tc: 0.3 }); },
    };
    const siren = L('siren', 'sfx'), rotor = L('rotor', 'sfx'), rail = L('train', 'engine'), whine = L('whine', 'engine');
    this.siren = { set: (g) => siren.level(Math.min(0.32, g * 0.32), { tc: 0.2 }) };
    this.rotor = { set: (g) => rotor.level(Math.min(1, g), { tc: 0.3 }) };
    this.train = {
      set: (v = 0, acc = 0, inside = true) => {
        const k = inside ? 1 : 0.5, pull = Math.min(1, Math.abs(acc) / 0.6) * (v > 0.3 && v < 30 ? 1 : 0), step = v < 6 ? 1 : v < 12 ? 1.6 : 2.2; // (the inverter's whine, in steps)
        rail.level(v > 0.1 ? Math.min(1, 0.15 + v * 0.04) * k : 0, { rate: 0.75 + v * 0.02, tc: 0.3 });
        whine.level(0.16 * pull * k, { rate: clamp(((180 + v * 38) / step + v * 14) / 400, 0.3, 4), tc: 0.12 });
      },
    };
    const unlock = () => this.start();
    for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { passive: true });
    // a click for every button (not those held down to move and fight)
    addEventListener('click', (e) => {
      const b = e.target.closest?.('button, [data-open], [data-act]');
      if (!b || b.classList.contains('hold')) return;
      const back = b.dataset.close !== undefined || /back|close|skip/i.test(b.className);
      this.play(back ? 'uiBack' : b.dataset.open !== undefined ? 'uiOpen' : 'uiOk', { bus: 'ui', vary: 0, vol: 0.8, gap: 0.08 });
    }, true);
    // another tab is in front: silence
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(c.destination);
    // the sounds go through a limiter, so that a crash on top of an engine never clips; the music has its own way out
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.15; comp.connect(this.master);
    this.out = { sounds: c.createGain(), music: c.createGain() };
    this.out.sounds.gain.value = this.levels.sounds; this.out.music.gain.value = this.levels.music;
    this.out.sounds.connect(comp); this.out.music.connect(this.master);
    this.bus = {};
    for (const [k, g] of [['engine', 0.8], ['sfx', 1], ['amb', 0.36], ['ui', 0.8], ['music', 0.75]]) { const n = c.createGain(); n.gain.value = g; n.connect(k === 'music' ? this.out.music : this.out.sounds); this.bus[k] = n; }
    this.ready = true;
    this.load();
  }
  async load() {
    try {
      const bytes = (f) => fetch(DIR + f).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return f.endsWith('json') ? r.json() : r.arrayBuffer(); });
      const decode = (b) => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no));
      const where = await bytes('sounds.json'), names = {};
      for (const n of Object.keys(where.shots)) (names[n.replace(/\d+$/, '')] ||= []).push(n);
      this.names = names; this.where = where;
      await Promise.all([bytes('shots.flac').then(decode).then((b) => { this.shots = b; }), bytes('loops.flac').then(decode).then((b) => { this.loops = b; })]);
    } catch (e) { console.warn('sounds not loaded:', e); }
  }

  // play a sound once. gap: not again within so many seconds
  play(name, { vol = 1, rate = 1, pan = 0, bus = 'sfx', gap = 0.02, vary = 0.05 } = {}) {
    if (!this.ready || !this.shots || !(vol > 0.004) || this.ctx.state !== 'running') return;
    const list = this.names[name], c = this.ctx, t = c.currentTime;
    if (!list || t - (this.last[name] ?? -9) < gap) return;
    this.last[name] = t;
    let n = list[(Math.random() * list.length) | 0];
    if (list.length > 1 && n === this.last[name + '#']) n = list[(list.indexOf(n) + 1) % list.length]; // (never the same take twice running)
    this.last[name + '#'] = n;
    const s = c.createBufferSource(), g = c.createGain(), [at, len] = this.where.shots[n];
    s.buffer = this.shots; s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * vary); g.gain.value = vol;
    s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(this.bus[bus]); } else g.connect(this.bus[bus]);
    s.start(0, at, len);
  }

  setMuted(m) {
    this.muted = m; store(KEY, m ? 'off' : 'on');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }
  setLevel(which, v) {
    this.levels[which] = clamp(v, 0, 1); store(LEVELS, JSON.stringify(this.levels));
    this.out?.[which].gain.setTargetAtTime(this.levels[which], this.ctx.currentTime, 0.05);
  }

  // a knock or a crash, by how hard
  hit(s = 1) {
    if (s > 0.45) this.play('crash', { vol: 0.35 + s * 0.65, rate: 1.15 - s * 0.2, gap: 0.08 });
    else this.play('hit', { vol: 0.25 + s * 0.8, rate: 0.85, gap: 0.05 });
  }
  scream(s = 1) { this.play('yelp', { vol: 0.8 * s, gap: 0.25, vary: 0.12 }); }
  clack(s = 1) { this.play('clack', { vol: 0.7 * s, gap: 0.04 }); }
  chime(kind = 'door') { this.play(kind === 'close' ? 'doorClose' : kind, { bus: 'ui', vary: 0, gap: 0.3 }); }
  bell(high, s = 1) { this.play(high ? 'bellHi' : 'bellLo', { vol: 0.8 * s, vary: 0 }); }
  // a small note for buttons and pickups
  blip(up = true) { this.play(up ? 'uiOk' : 'uiBack', { bus: 'ui', vary: 0, gap: 0.06 }); }
}

export const audio = new AudioEngine();
