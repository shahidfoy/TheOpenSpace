// THE CITY YOU HEAR: every car near you has an engine of its own, played from where it is. It comes up, passes, drops in pitch and
// goes; at a red light a row of them idles. No loop of "city" plays, so a full street is loud, a back street is quiet and a
// place without traffic is silent.
//   city.set({ cars, cam, inside, on, most })   per frame. most: how many at once; cars: [{ live, pos, yaw, speed, acc, vmax, type }]; inside: 0..1, how much is between you and the street
import { Gearbox, voiceOf } from './gearbox.js';
import { mixAt } from './mix.js';

export const FAR = 95, SOUND = 343;
// how loud a car is d metres away
export const near = (d) => d >= FAR ? 0 : (1 - (d / FAR) ** 2) / (1 + (d / 6) ** 1.35);
// the ones to play: the loudest, but one that plays already is not dropped for one that is hardly louder
export function pick(list, playing, n) {
  return list.map((c) => ({ ...c, w: c.g * (playing.has(c.car) ? 1.35 : 1) })).filter((c) => c.g > 0.012).sort((a, b) => b.w - a.w).slice(0, n);
}

class Passing {
  constructor(A, car) {
    const c = this.A = A, x = c.ctx, V = this.voice = voiceOf(car.type), B = A.bank.engines[V.loops], t0 = x.currentTime + 0.01;
    this.car = car; this.box = new Gearbox(V); this.box.wake = 9; this.box.rpm = V.idle; this.g = 0; this.d = null; this.v = 0;
    this.out = x.createGain(); this.out.gain.value = 0; this.f = x.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 900; this.f.Q.value = 0.3;
    this.pan = x.createStereoPanner ? x.createStereoPanner() : x.createGain(); this.f.connect(this.out).connect(this.pan).connect(A.bus.city); A.space.from(this.out, 0.5);
    const loop = (buf, to, from = 0) => { const s = x.createBufferSource(), g = x.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g).connect(to); s.start(t0, from); return { s, g }; };
    const mid = (L, k) => L[Math.min(L.length - 1, k)];
    this.L = [B.idle[0], mid(B.on, 1), mid(B.on, 3), mid(B.on, 5)].map((l) => ({ rpm: l.rpm, ...loop(l.buf, this.f) })); this.rpms = this.L.map((l) => l.rpm);
    // the tyres on the road: low, and only a little of them (any more and a busy street sounds like rain)
    this.r = x.createBiquadFilter(); this.r.type = 'lowpass'; this.r.frequency.value = 400; this.r.Q.value = 0.5; this.r.connect(this.f); this.roll = loop(A.noiseBuf(), this.r, Math.random() * 2);
  }
  // g: how loud from here; pan -1..1; ahead 0..1 (what is behind you is duller); closing: m/s towards you
  set(dt, { g, d, pan, ahead, closing }, muffle) {
    const { car } = this, t = this.A.ctx.currentTime, V = this.voice, v = Math.abs(car.speed || 0), top = Math.max(16, (car.vmax || 14) * 1.9);
    this.box.update(dt, { v, vmax: top, throttle: Math.max(-1, Math.min(0.75, (car.acc || 0) / 2.4 + (v > 2 ? 0.16 : 0))) });
    const rpm = this.box.rpm * (0.985 + 0.03 * ((car.uid * 0.37) % 1)), m = mixAt(this.rpms, rpm), bend = SOUND / (SOUND - Math.max(-45, Math.min(45, closing))), pull = 0.5 + 0.5 * this.box.load;
    this.L.forEach((l, i) => { l.s.playbackRate.setTargetAtTime((rpm / l.rpm) * bend, t, 0.05); l.g.gain.setTargetAtTime(m[i] * pull, t, 0.05); });
    this.roll.g.gain.setTargetAtTime(Math.min(1, v / 16) ** 1.4 * (car.heavy ? 0.42 : 0.26), t, 0.08); this.r.frequency.setTargetAtTime((240 + v * 22) * bend, t, 0.08);
    this.out.gain.setTargetAtTime(g * V.vol * (car.heavy ? 1.3 : 1) * 0.62 * (1 - 0.62 * muffle), t, 0.07);
    this.f.frequency.setTargetAtTime(Math.max(200, (500 + 7500 / (1 + (d / 14) ** 1.3)) * (0.65 + 0.35 * ahead) * (1 - 0.86 * muffle)), t, 0.09);
    if (this.pan.pan) this.pan.pan.setTargetAtTime(pan, t, 0.06);
  }
  stop() {
    const t = this.A.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.12);
    for (const l of [...this.L, this.roll]) l.s.stop(t + 0.7);
    this.roll.s.onended = () => { this.A.space.drop(this.out); this.pan.disconnect(); };
  }
}

export class City {
  constructor(A) { this.A = A; this.on = new Map(); this.last = null; }
  hush() { for (const p of this.on.values()) p.stop(); this.on.clear(); this.last = null; }
  set({ cars = null, cam = null, inside = 0, on = true, most = 8 } = {}) {
    if (!this.A.bank) return;
    if (!on || !cars || !cam) { if (this.on.size) this.hush(); return; }
    const t = this.A.ctx.currentTime, dt = Math.min(0.1, Math.max(0, t - (this.last ?? t))); this.last = t;
    const e = cam.matrixWorld.elements, X = e[12], Y = e[13], Z = e[14], list = [];
    for (const car of cars) {
      if (!car.live) continue;
      // (a street over your head or under your feet is far away: a floor is between)
      const x = car.pos.x - X, z = car.pos.z - Z, y = Math.max(0, Math.abs(car.pos.y - Y) - 6) * 4, d = Math.hypot(x, z, y); if (d > FAR) continue;
      const flat = Math.hypot(x, z) || 1, side = (x * e[0] + z * e[2]) / flat, front = -(x * e[8] + z * e[10]) / flat;
      list.push({ car, d, g: near(d), pan: Math.sign(side) * Math.abs(side) ** 0.7 * Math.min(0.95, flat / 5), ahead: 0.5 + 0.5 * front });
    }
    const want = pick(list, this.on, most), keep = new Set(want.map((w) => w.car));
    for (const [car, p] of this.on) if (!keep.has(car) || p.type !== car.type) { p.stop(); this.on.delete(car); }
    for (const w of want) {
      let p = this.on.get(w.car); if (!p) { p = new Passing(this.A, w.car); p.type = w.car.type; this.on.set(w.car, p); }
      // how fast it closes in (a jump is the world being moved under us, not a car)
      const rate = p.d != null && dt > 0.001 ? (p.d - w.d) / dt : 0; if (Math.abs(rate) < 60) p.v += (rate - p.v) * Math.min(1, dt * 8); p.d = w.d;
      p.set(dt, { ...w, closing: p.v }, inside);
    }
  }
}
