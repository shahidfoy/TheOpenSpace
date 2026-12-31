// HOW THE NINE TAILS MOVE: as one thing, like weed in a slow current. A long swell goes round the fan from one side to the other and
// out along each tail; over it, each in turn, a tip that curls and opens, a sway from the root, a slow turning. How much there is of
// each drifts, and is never the same in two tails at once, so they are always together and never in step.
// Asked: at time t, at u along the way out (0 root .. 1 tip), how far to turn aside, how far to lean back (radians), how much longer.
// No drawing in here: render/eden/tails.js lays the lines.
const S = Math.sin, C = Math.cos, up = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export function flow(k, t, u) {
  const p = k * 0.62, some = (rate, each) => { const x = 0.5 + 0.5 * S(t * rate + k * each); return x * x * (3 - 2 * x); };
  const curl = some(0.19, 2.4), turn = some(0.13, 1.7), sway = some(0.16, 3.9);
  const swell = 0.36 * S(t * 1.25 - u * 3.6 - p) * (0.18 + u), roll = -1.05 * curl * (0.5 + 0.5 * S(t * 0.66 - p)) * up(0.42, 1, u), r = 0.38 * turn * up(0.05, 0.75, u), a = u * 5.2 - t * 0.95 - k * 1.1;
  return [swell + roll + 0.24 * sway * S(t * 0.8 - u * 1.3 - k * 0.9) + r * S(a), r * C(a) + 0.17 * S(t * 0.74 - u * 2 - p * 1.4) * (0.3 + u), 0.05 * S(t * 0.43 - p) - 0.03 * curl];
}

// NOW AND THEN THE WHOLE FAN DOES SOMETHING TOGETHER: a gesture, a few seconds long, that starts at one tail and is handed on to the
// next, laid over the slow current. Each is asked at q through it (0 .. 1), for the tail at a (-1 .. 1 across the fan), at u along it:
// how far aside, how far back, how much longer, and how much wider (or narrower) the fan stands open.
const T = Math.PI * 2, bump = (a, b, x) => (x <= a || x >= b ? 0 : S(((x - a) / (b - a)) * Math.PI) ** 2), held = (q) => up(0, 0.2, q) * up(1, 0.78, q);
export const GESTURES = {
  // a crest runs round the fan and back again, each tail bowing as it goes by
  wave: { long: 4.2, at: (q, a, u) => { const x = 0.5 + a * 0.5, b = bump(0, 0.42, q * 1.32 - x * 0.36 - u * 0.12) - bump(0, 0.42, q * 1.32 - 0.4 - (1 - x) * 0.36 - u * 0.12); return [0.85 * b * (0.25 + u), -0.3 * Math.abs(b) * u, 0.05 * Math.abs(b), 0]; } },
  // folded like a bud, and thrown open
  bloom: { long: 3.6, at: (q, a, u) => { const shut = up(0, 0.3, q) * up(0.5, 0.38, q), open = up(0.4, 0.52, q) * up(1, 0.6, q); return [-a * 0.5 * shut * u + a * 0.75 * open * u * u, 0.2 * shut - 0.22 * open * u, 0.07 * open - 0.05 * shut, -0.72 * shut + 0.24 * open]; } },
  // the tips draw circles in the air, one after another
  spiral: { long: 5, at: (q, a, u) => { const w = T * 2.5 * q - u * 2.6 - a * 1.7, e = held(q) * (0.1 + u * u); return [0.8 * e * S(w), 0.6 * e * C(w), 0, 0.05 * held(q)]; } },
  // all of them over to one side, and the other, the tips coming after
  sweep: { long: 3.8, at: (q, a, u) => { const e = held(q); return [0.62 * e * S(T * 1.5 * q - u * 1.9 - a * 0.35) * (0.35 + u), 0.16 * e * C(T * 3 * q - u * 2) * u, 0, -0.12 * e]; } },
  // a serpent goes out along every one
  serpent: { long: 4.6, at: (q, a, u) => { const e = held(q); return [0.66 * e * S(T * 2.4 * q - u * 6.4 - a * 1.2) * (0.25 + 0.75 * u), 0.2 * e * S(T * 1.2 * q - u * 4 - a) * u, 0.03 * e, 0]; } },
  // drawn up tall, the tips turned in over its head
  crown: { long: 4.4, at: (q, a, u) => { const e = up(0, 0.35, q) * up(1, 0.7, q), z = 0.12 * e * S(T * 2 * q - u * 3 - a * 2); return [-a * 1.15 * e * up(0.45, 1, u) + z * u, -0.24 * e * (1 - u) - 0.1 * e, 0.08 * e, -0.2 * e]; } },
};
const NAMES = Object.keys(GESTURES), MOVING = ['wave', 'sweep', 'serpent'], STILL = new Set(['sleep']);
// Which, and when; and when the rings come: they are not there, but for a moment in its other form: as it turns, for a hand on its
// head, and with a bloom or a spiral if it has been a while. ring: how far through that is, or -1.
export const RING = 3.2;
export class Show {
  constructor(rnd = Math.random) { this.rnd = rnd; this.is = null; this.q = 0; this.rest = 1.5; this.last = ''; this.ring = -1; this.quiet = 0; this.form = null; this.act = ''; }
  start(is) { this.is = this.last = is; this.q = 0; }
  flare() { if (this.ring < 0) { this.ring = 0; this.quiet = 0; } }
  // god: how far it is into its other form, 0 .. 1; form: which it is going to
  step(dt, act, god = 0, form = 0) {
    const sky = god > 0.55; if (this.form === null) { this.form = form; this.sky = sky; }
    if (form !== this.form) { this.form = form; if (act !== 'sleep') this.start('bloom'); if (!form) this.flare(); }
    if (sky && !this.sky) this.flare(); this.sky = sky;
    if (act === 'pet' && this.act !== 'pet') { this.start('spiral'); if (sky) this.flare(); } this.act = act;
    if (this.ring >= 0) { if ((this.ring += dt / RING) >= 1) this.ring = -1; } else this.quiet += dt;
    if (this.is) { this.q += (dt / GESTURES[this.is].long) * (STILL.has(act) ? 2.5 : 1); if (this.q >= 1) { this.is = null; this.rest = (sky ? 0.8 : 1.4) + this.rnd() * (sky ? 2.2 : 3.4); } }
    else if (!STILL.has(act) && (this.rest -= dt) <= 0) { const L = (act === 'walk' ? MOVING : NAMES).filter((n) => n !== this.last); this.start(L[Math.min(L.length - 1, Math.floor(this.rnd() * L.length))]); if (sky && this.quiet > 16 && (this.is === 'bloom' || this.is === 'spiral')) this.flare(); }
  }
  at(a, u) { return this.is ? GESTURES[this.is].at(this.q, a, u) : NONE; }
}
const NONE = [0, 0, 0, 0];
