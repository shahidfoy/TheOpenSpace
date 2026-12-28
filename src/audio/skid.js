// WHEN TYRES SCREECH: in a drift, and in a sharp turn taken as hard as the tyres can hold. Not for braking, pulling away, a change
// of lane or an ordinary corner. (The driving model's own `slip` counts all of those: it is for the smoke and the marks.)
//   const s = new Skid(); s.update(dt, { v, side, ask, cap }) → 0..1
const ramp = (x, a, b) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export class Skid {
  constructor() { this.turned = 0; }
  // v: m/s; side: m/s sideways; ask: the turn asked for, cap: the most the tyres give (both rad/s); hand: on the handbrake
  update(dt, { v = 0, side = 0, ask = 0, cap = 1, hand = false } = {}) {
    v = Math.abs(v); const fast = ramp(v, 9.5, 15), rate = Math.min(Math.abs(ask), cap), hard = Math.abs(ask) > cap * 0.88 && v > 5;
    // how far round this one turn has gone at the limit; turning the other way, or easing off, begins again
    if (hard && Math.sign(ask) === Math.sign(this.turned || ask)) this.turned += Math.sign(ask) * rate * dt;
    else this.turned *= hard ? 0 : Math.exp(-dt * 6);
    const drift = Math.max(ramp(Math.abs(side), 2.5, 8), hand ? ramp(v * rate, 5, 13) * fast : 0), sharp = ramp(Math.abs(this.turned), 0.7, 1.4) * fast * 0.6;       // (from 40 degrees on, all there by 80)
    return Math.max(drift, sharp);
  }
}
