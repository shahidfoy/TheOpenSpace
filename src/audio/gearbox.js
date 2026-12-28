// WHAT AN ENGINE DOES WHILE YOU DRIVE: revs and load from the road speed and your foot. It pulls away on a slipping clutch,
// changes up later the harder you press, changes down when you ask for more or slow down, lets go of the throttle for the
// moment of a change, and its flywheel takes time to spin up and down. No sound here (engine.js), so it can be tested.
//
//   const g = new Gearbox(voiceOf('sedan'));
//   g.update(dt, { v, vmax, throttle, boost, slip, air, health }) → g.rpm, g.load 0..1, g.gear, g.event ('up' | 'down' | 'lift' | null)

// idle, red: revs, as the recordings turn (car: a four that runs to 6200; bike: a four that runs to 7000); slower is a bigger engine
//   gears: the share of top speed each gear reaches at the red line; none: a propeller or a belt. loops: whose recordings
//   (sport: the engine of a Mini heard on the engine itself; vee: a V8)
//   vol; dark: the tone's ceiling (Hz) on full load; grit: how hard it is driven; mid: its bark on the throttle (dB); pops: bangs in the exhaust off the throttle
const FIVE = [0.2, 0.36, 0.55, 0.77, 1.06], SIX = [0.17, 0.3, 0.45, 0.61, 0.8, 1.06], SLOW = [0.16, 0.28, 0.44, 0.65, 1.08];
const V = {
  sedan: { loops: 'car', idle: 820, red: 5900, gears: FIVE, vol: 0.95, dark: 5600, grit: 0.25, mid: 0, pops: 0 },
  sports: { loops: 'sport', idle: 980, red: 7200, gears: SIX, vol: 1, dark: 10000, grit: 0.55, mid: 4, pops: 0.8, shift: 0.12 },
  supercar: { loops: 'sport', idle: 1100, red: 8300, gears: SIX, vol: 1.05, dark: 13000, grit: 0.8, mid: 5, pops: 1, shift: 0.09 },
  muscle: { loops: 'vee', idle: 720, red: 5700, gears: FIVE, vol: 1.12, dark: 6500, grit: 0.9, mid: 1.5, pops: 1 },
  police: { loops: 'vee', idle: 760, red: 5600, gears: SIX, vol: 0.95, dark: 5200, grit: 0.4, mid: 1.5, pops: 0 },
  kei: { loops: 'car', idle: 1050, red: 6900, gears: FIVE, vol: 0.75, dark: 4800, grit: 0.2, mid: 1, pops: 0 },
  big: { loops: 'car', idle: 700, red: 4900, gears: FIVE, vol: 0.95, dark: 4200, grit: 0.45, mid: 0, pops: 0 },
  heavy: { loops: 'car', idle: 480, red: 2500, gears: SLOW, vol: 1.15, dark: 3000, grit: 0.8, mid: 2, pops: 0, shift: 0.34 },
  motorbike: { loops: 'bike', idle: 1500, red: 9000, gears: SIX, vol: 1, dark: 9000, grit: 0.55, mid: 5, pops: 0.35, shift: 0.11 },
  moped: { loops: 'bike', idle: 1900, red: 6900, gears: null, vol: 0.6, dark: 3800, grit: 0.3, mid: 3, pops: 0 },
  jetski: { loops: 'bike', idle: 1400, red: 7200, gears: null, vol: 0.9, dark: 4500, grit: 0.5, mid: 4, pops: 0 },
  speedboat: { loops: 'vee', idle: 650, red: 4600, gears: null, vol: 1.1, dark: 3600, grit: 0.7, mid: 2, pops: 0 },
  fishingboat: { loops: 'car', idle: 420, red: 1500, gears: null, vol: 1, dark: 1800, grit: 0.7, mid: 2, pops: 0 },
};
const AS = { policebike: 'motorbike', van: 'big', suv: 'big', pickup: 'big', minivan: 'big', ambulance: 'big', londoncab: 'big', bus: 'heavy', truck: 'heavy', firetruck: 'heavy' };
export const voiceOf = (type) => V[type] || V[AS[type]] || V.sedan;

const ease = (dt, s) => 1 - Math.exp(-dt / s);
const SHIFT = 0.15;           // s a change takes, off the throttle (a voice's own: shift)

export class Gearbox {
  constructor(voice) { this.voice = voice; this.reset(); }
  reset() { this.gear = 0; this.rpm = this.voice.idle * 0.35; this.load = 0; this.shiftT = 0; this.held = 0; this.foot = 0; this.wake = 0; this.event = null; }

  road(gear, v, vmax) { return (this.voice.red * v) / (vmax * this.voice.gears[gear]); }

  update(dt, { v = 0, vmax = 50, throttle = 0, boost = false, slip = 0, air = false, health = 1 } = {}) {
    const E = this.voice, { idle, red } = E, foot = Math.min(1, Math.max(0, throttle)) * (boost ? 1 : 0.88), brake = Math.min(1, Math.max(0, -throttle)), top = Math.max(vmax, 1);
    v = Math.abs(v); this.event = null; this.wake += dt; this.held += dt;
    if (this.foot > 0.5 && foot < 0.15 && this.rpm > red * 0.55) this.event = 'lift';
    this.foot += (foot - this.foot) * ease(dt, 0.05);
    let want, tau;
    if (this.wake < 0.75) { want = this.wake < 0.4 ? idle * 1.75 : idle; tau = 0.1; }    // (it catches, flares and settles)
    else if (!E.gears) { want = idle + (red - idle) * Math.min(1, foot * 0.45 + Math.min(1, v / top) * 0.5 + (air ? 0.25 : 0)); tau = want > this.rpm ? 0.28 : 0.4; }
    else {
      // (off the throttle it holds its gear; on the brakes it comes down through them, to be ready)
      const up = red * (foot > 0.05 ? 0.4 + 0.55 * foot : 0.85), down = red * (0.2 + 0.42 * foot + 0.24 * brake), r = this.road(this.gear, v, top);
      if (this.shiftT > 0) this.shiftT -= dt;
      else if (!air && this.held > (brake > 0.3 ? (red < 3000 ? 0.9 : 0.4) : 0.45)) {
        if (r > up && this.gear < E.gears.length - 1) this.change(1, 'up');
        else if (this.gear > 0 && r < down && this.road(this.gear - 1, v, top) < (brake > 0.3 ? red * 0.8 : up * 0.92)) this.change(-1, 'down');
      }
      want = Math.max(idle, this.road(this.gear, v, top));
      // a blip on the way down: the engine is spun up to meet the lower gear
      if (this.shiftT > 0 && this.dir < 0) want = Math.min(red, want * (red < 3000 ? 1.04 : 1.12));
      // pulling away: the clutch slips, the engine holds up where it pulls
      if (this.gear === 0) want = Math.max(want, idle + (red * 0.42 - idle) * foot);
      // wheels that spin turn the engine faster than the road does; off the ground nothing holds it
      want *= 1 + foot * Math.min(1, slip) * 0.14;
      if (air) want = Math.max(want, this.rpm + (red - this.rpm) * foot * 0.6);
      tau = this.shiftT > 0 ? (this.dir < 0 ? 0.045 : 0.06) : this.gear === 0 && v < 3 ? 0.13 : 0.055;
    }
    if (health < 0.25) want *= 0.8 + 0.2 * Math.sin(this.wake * 23) * Math.sin(this.wake * 7.3);     // (a dying engine stumbles)
    want = Math.min(want, red * 1.02);
    this.rpm += (want - this.rpm) * ease(dt, tau);
    const load = this.shiftT > 0 ? (this.dir < 0 ? (E.red < 3000 ? 0.25 : 0.5) : E.shift ? 0 : 0.06) : this.wake < 0.4 ? 0.6 : foot;
    this.load += (load - this.load) * ease(dt, load > this.load ? 0.06 : this.shiftT > 0 ? 0.045 : 0.12);
    return this;
  }
  change(d, event) { this.gear += d; this.dir = d; this.shiftT = (this.voice.shift || SHIFT) * (0.85 + Math.random() * 0.4); this.held = 0; this.event = event; }
}
