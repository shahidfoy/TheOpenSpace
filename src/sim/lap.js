// THE PROVING GROUND'S FIGURES: a lap's time by how far round you are, the sprint to 100 km/h, the best you have braked, the
// top speed. Plain numbers; render/worlds/proving.js feeds them, ui/trackHud.js shows them.
export class Lap {
  constructor(best = null) { this.best = best; this.reset(); }
  reset() { this.t = 0; this.on = false; this.half = false; this.last = null; this.prev = null; this.done = false; this.top = 0; this.zero = null; this.to100 = null; this.stop = null; this.brakeFrom = null; this.brakeAt = 0; }
  // u: how far round the circuit, 0..1 (null: off it); v: m/s; braking: hard on the pedal. True the moment a lap is finished
  step(dt, u, v, braking = false) {
    this.done = false; const a = Math.abs(v); this.top = Math.max(this.top, a);
    if (this.on) this.t += dt;
    if (u != null) {
      if (this.prev != null) {
        if (u > 0.4 && u < 0.6) this.half = true;
        if (this.prev > 0.9 && u < 0.1) { if (this.on && this.half) { this.last = this.t; this.done = true; this.record = this.best == null || this.t < this.best; if (this.record) this.best = this.t; } this.on = true; this.half = false; this.t = 0; }
        else if (this.prev < 0.1 && u > 0.9) { this.on = false; this.t = 0; } // (back over the line the wrong way: that one doesn't count)
      }
      this.prev = u;
    }
    // standing start to 100 km/h
    if (a < 0.4) this.zero = 0; else if (this.zero != null) { this.zero += dt; if (a >= 27.78) { this.to100 = this.zero; this.zero = null; } else if (this.zero > 40) this.zero = null; }
    // 100 to a standstill, in metres
    if (braking && a > 27 && this.brakeFrom == null) { this.brakeFrom = a; this.brakeAt = 0; }
    if (this.brakeFrom != null) { this.brakeAt += a * dt; if (!braking && a > 1) this.brakeFrom = null; else if (a < 0.6) { this.stop = this.brakeAt * (27.78 / this.brakeFrom) ** 2; this.brakeFrom = null; } }
    return this.done;
  }
}
export const lapTime = (t) => (t == null ? '–:––.––' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`);
