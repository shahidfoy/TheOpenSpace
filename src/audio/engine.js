// THE ENGINE YOU DRIVE, played from recordings of a real car and a real motorbike (music/sfx.py): loops of the engine turning
// at one speed each, pulling (on) and trailing (off), all started together and kept in step, so the fade from one to the next
// is one engine changing speed. gearbox.js says how fast it turns and how hard it pulls.
//   engine.set({ on, type, v, vmax, throttle, boost, slip, air, health })   per frame
import { Gearbox, voiceOf } from './gearbox.js';
import { mixAt } from './mix.js';

const STEP = 0.028;                       // s: how quickly the sound follows (a frame or two)

const curve = (() => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 1.6 + 0.12) - Math.tanh(0.12); } return c; })();

export class Engine {
  constructor(A) { this.A = A; this.n = null; this.t = 0; this.breath = 0; this.stray = 0; this.pulled = 0; }

  build(voice) {
    const { ctx: c, bank, bus } = this.A, B = bank.engines[voice.loops], t0 = c.currentTime + 0.01, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const out = c.createGain(); out.gain.value = 0; out.connect(bus.engine); this.A.space.from(out, 1);
    // the body: weight at the bottom, a ceiling that lifts when you press, a little overdrive so it strains
    const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 170; low.gain.value = 3.5; low.connect(out);
    const lid = c.createBiquadFilter(); lid.type = 'lowpass'; lid.frequency.value = 1500; lid.Q.value = 0.4; lid.connect(low);
    const mids = c.createBiquadFilter(); mids.type = 'peaking'; mids.frequency.value = 420; mids.Q.value = 0.7; mids.gain.value = 0; mids.connect(lid);
    const shape = c.createWaveShaper(); shape.curve = curve; shape.oversample = '2x'; shape.connect(mids);
    const drive = gain(1, shape);
    const lane = (L) => ({ rpms: L.map((l) => l.rpm), L: L.map((l) => { const s = c.createBufferSource(), g = gain(0, drive); s.buffer = l.buf; s.loop = true; s.connect(g); s.start(t0); return { s, g, rpm: l.rpm }; }) });
    this.n = { out, lid, mids, drive, on: lane([...B.idle, ...B.on]), off: lane([...B.idle, ...B.off]), voice };
  }
  drop() {
    const N = this.n; if (!N) return; this.n = null;
    const t = this.A.ctx.currentTime; N.out.gain.cancelScheduledValues(t); N.out.gain.setTargetAtTime(0, t, 0.12);
    for (const l of [...N.on.L, ...N.off.L]) { l.s.playbackRate.setTargetAtTime(0.25, t, 0.35); l.s.stop(t + 0.9); }   // (it runs down)
    N.on.L[0].s.onended = () => { this.A.space.drop(N.out); N.out.disconnect(); };
  }

  set({ on = false, type = 'sedan', ...how } = {}) {
    if (!this.A.bank) return;
    if (!on) { this.drop(); this.last = null; return; }
    const c = this.A.ctx, t = c.currentTime, voice = voiceOf(type);
    if (!this.n || this.n.voice !== voice) { this.drop(); this.build(voice); this.box = new Gearbox(voice); this.last = null; }
    const dt = Math.min(0.1, Math.max(0, t - (this.last ?? t))); this.last = t; this.t += dt;
    const g = this.box.update(dt, how), N = this.n, k = g.rpm / voice.red;
    // no engine turns quite evenly, least of all at idle
    const rpm = g.rpm * (1 + (Math.sin(this.t * 5.1) + Math.sin(this.t * 8.7 + 1)) * 0.004 * (1.6 - k) + (this.stray += ((Math.random() - 0.5) * 0.05 - this.stray) * dt * 6) * (1.4 - k) + Math.sin(this.t * 2.3) * Math.sin(this.t * 0.61) * 0.014 * Math.max(0, 1 - k * 4));
    const pull = Math.sin(g.load * Math.PI / 2), trail = Math.cos(g.load * Math.PI / 2);
    for (const [lane, share] of [[N.on, pull], [N.off, trail]]) {
      const m = mixAt(lane.rpms, rpm);
      lane.L.forEach((l, i) => { l.s.playbackRate.setTargetAtTime(rpm / l.rpm, t, STEP); l.g.gain.setTargetAtTime(m[i] * share, t, STEP); });
    }
    N.drive.gain.setTargetAtTime(0.75 + voice.grit * (0.5 + g.load * 2.2), t, 0.05);
    N.lid.frequency.setTargetAtTime(Math.min(16000, 1700 + voice.dark * (0.22 + 0.5 * g.load + 0.55 * k ** 1.4 * (0.4 + 0.6 * g.load) * (0.7 + 0.5 * Math.min(1, Math.abs(how.v || 0) / Math.max(1, how.vmax || 50))))), t, g.load < this.pulled ? 0.13 : 0.05);    // (it shuts slower than it opens)
    this.pulled = g.load;
    N.mids.gain.setTargetAtTime(-2 + (voice.mid + 1) * g.load * (0.4 + 0.6 * k) + 5 * g.load * Math.max(0, k - 0.45), t, 0.08);
    // (the overdrive makes it louder too: that is given back)
    const give = 1 / (0.75 + voice.grit * (0.4 + g.load * 1.1));
    // the faster you go, the harder it works against the air: the same revs in a higher gear are louder and brighter
    const effort = Math.min(1, Math.abs(how.v || 0) / Math.max(1, how.vmax || 50));
    // the back of a change: it shoves as the gear bites
    if (this.box.shiftT <= 0 && this.changing) { if (this.box.dir > 0) this.shove = 1; this.A.shot('land', { vol: 0.2 + 0.2 * g.load, rate: 0.85, low: 1500, room: 0.2, bus: 'engine' }); } this.changing = this.box.shiftT > 0; this.shove = (this.shove || 0) * Math.exp(-dt / 0.22);
    // now and then at idle a cylinder misses
    const miss = k < 0.2 && Math.random() < dt * voice.grit * 1.6 ? 0.55 : 1;
    // nothing holds quite still: on the throttle the pull breathes; off it the exhaust burbles, less as it runs down
    this.breath += ((Math.random() - 0.5) * 2 - this.breath) * Math.min(1, dt * 3);
    const live = 1 + this.breath * 0.07 + (Math.random() - 0.5) * 0.5 * Math.max(0, 1 - k * 3.5) + (Math.random() - 0.5) * (1 - g.load) * Math.min(0.75, Math.max(0, k - 0.16) * 1.9);
    N.out.gain.setTargetAtTime(voice.vol * give * miss * live * (0.108 + 0.03 * k + g.load * (0.012 + 0.165 * k ** 1.5)) * (0.86 + 0.34 * effort) * (1 + 0.3 * this.shove * g.load), t, this.box.wake < 0.3 ? 0.08 : 0.04);
    // off the throttle at high revs, petrol goes off in the exhaust, for as long as it runs down
    if (voice.pops) {
      if (g.event === 'lift') this.burble = Math.random() < 0.3 ? 0 : 0.3 + Math.random() * 1.1;
      else if (g.event === 'up' && how.throttle > 0.7) this.pop(t + 0.03, 1);
      if ((this.burble = (this.burble || 0) - dt) > 0 && g.load < 0.3 && Math.random() < dt * 13 * voice.pops) this.pop(t, 0.45 + Math.random() * 0.55);
    }
  }
  pop(at, s) { this.A.shot('pop', { vol: 0.24 * s * this.n.voice.vol, rate: 0.8 + Math.random() * 0.5, at, bus: 'engine', pan: 0.25 }); }
}
