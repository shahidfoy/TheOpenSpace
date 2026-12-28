// THE CLAW GAME: what goes on in a crane machine, without any of its looks (those: render/arcade/cranes.js). Toys are balls
// that lie in a heap; the claw goes where you send it, comes down, closes on the toy under it and takes it to the chute.
// Nothing is rigged: a claw that comes down on the middle of a toy always holds it, one a little off may lose it on the way up.
//   const m = new Claw(seed, kinds); m.step(dt, x, y) -> ['drop', 'grab', 'miss', 'slip', 'let', 'win', 'lost']; m.drop()
// In the machine's own metres: x to your right, y up, z towards you.
export const IN = { x: 0.57, z: 0.45, floor: 0.81, top: 1.6 }; // the inside, from its middle; the top: the claw's resting height
export const CHUTE = { x: 0.2, z: 0.1, rim: 1.0 }; // right in front: from here to the corner, and how high its wall is
export const HOME = { x: 0.385, z: 0.275 };
export const TOY = 0.092; // m: how big a toy is, from its middle
const HOLD = 0.036, REACH = 0.088; // m off the middle: surely held; and the furthest that is caught at all
const TIME = 25, G = 5.5, HZ = 1 / 90;
export const HANG = 0.135; // m below the claw's hub: the middle of the toy in it

// THE TOYS: what there is to win. gold: only a few of them about
export const PLUSH = [
  { id: 'bear', name: 'Honey Bear' }, { id: 'bunny', name: 'Mochi Bunny' }, { id: 'cat', name: 'Midnight Cat' }, { id: 'chick', name: 'Sunny Chick' },
  { id: 'panda', name: 'Sleepy Panda' }, { id: 'frog', name: 'Rainy Frog' }, { id: 'penguin', name: 'Snow Penguin' }, { id: 'octopus', name: 'Takoyaki Octopus' },
  { id: 'shiba', name: 'Lucky Shiba' }, { id: 'axolotl', name: 'Bubble Axolotl' }, { id: 'pig', name: 'Peach Piglet' }, { id: 'gold', name: 'Golden Cat', gold: true },
];
// what is in machine n of an arcade: four kinds, others in the next one, and a golden one in every third
export const stock = (n, count = 26) => Array.from({ length: count }, (_, i) => (i === 7 && n % 3 === 0 ? 'gold' : PLUSH[(n * 3 + (i % 4)) % 11].id));

export class Claw {
  constructor(seed, kinds) {
    this.seed = (seed * 7919 + 17) % 2147483646 + 1; this.x = HOME.x; this.z = HOME.z; this.y = IN.top; this.open = 1; this.vx = this.vz = 0; this.phase = 'rest'; this.t = 0; this.held = null; this.acc = 0;
    this.toys = kinds.map((kind, i) => ({ i, kind, x: (this.rnd() - 0.5) * 0.9, y: 0.95 + (i / kinds.length) * 0.75, z: (this.rnd() - 0.5) * 0.66, vx: 0, vy: 0, vz: 0, yaw: (this.rnd() - 0.5) * 1.6, rx: 0, rz: 0, out: false }));
    for (let n = 0; n < 240; n++) this.settle(HZ * 1.5, true); for (const t of this.toys) t.vx = t.vy = t.vz = 0;
  }
  rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }
  start() { this.phase = 'aim'; this.t = TIME; }
  stop() { if (this.phase === 'aim') this.phase = 'home'; } // (you walk off: what it holds already is still yours)
  drop() { if (this.phase !== 'aim') return false; this.phase = 'down'; return true; }
  // the toy straight under the claw, the highest one in reach: { toy, off } or null
  under(r = REACH) { let best = null; for (const t of this.toys) { if (t.out) continue; const off = Math.hypot(t.x - this.x, t.z - this.z); if (off < r && (!best || t.y > best.toy.y + 0.02 || (Math.abs(t.y - best.toy.y) <= 0.02 && off < best.off))) best = { toy: t, off }; } return best; }

  step(dt, mx = 0, mz = 0) {
    const ev = []; this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= HZ) { this.acc -= HZ; this.tick(HZ, mx, mz, ev); this.settle(HZ, false, ev); } return ev;
  }
  to(x, z, v, h) { const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), s = Math.min(d, v * h); if (d > 1e-5) { this.x += dx / d * s; this.z += dz / d * s; } return d - s < 1e-4; }
  tick(h, mx, mz, ev) {
    const X = IN.x - 0.075, Z = IN.z - 0.07;
    if (this.phase === 'aim') {
      const k = 1 - Math.exp(-h * 9); this.vx += (mx * 0.42 - this.vx) * k; this.vz += (mz * 0.42 - this.vz) * k; // (it swings to a stop, a little late)
      this.x = Math.max(-X, Math.min(X, this.x + this.vx * h)); this.z = Math.max(-Z, Math.min(Z, this.z + this.vz * h)); if ((this.t -= h) <= 0) { this.phase = 'down'; ev.push('drop'); }
    } else if (this.phase === 'down') {
      this.vx = this.vz = 0; this.y -= 0.62 * h; const u = this.under(REACH + 0.02), stop = u ? u.toy.y + HANG - 0.012 : IN.floor + 0.17; if (this.y <= stop) { this.y = stop; this.phase = 'grip'; this.t = 0.45; this.got = this.under(); }
    } else if (this.phase === 'grip') {
      this.open = Math.max(0, this.open - h / 0.35); if ((this.t -= h) > 0) return; const u = this.got; this.phase = 'up';
      if (!u || u.toy.y + HANG + 0.05 < this.y) { ev.push('miss'); return; }
      this.held = u.toy; this.hx = u.toy.x - this.x; this.hz = u.toy.z - this.z; this.hy = u.toy.y - this.y; this.slip = u.off <= HOLD || this.rnd() > (u.off - HOLD) / (REACH - HOLD) * 0.9 + 0.1 ? null : 1.18 + this.rnd() * 0.28; ev.push('grab');
    } else if (this.phase === 'up') {
      this.y += 0.5 * h; if (this.held && this.slip && this.y > this.slip) { this.held.vy = 0; this.held = null; this.open = 0.25; ev.push('slip'); } if (this.y >= IN.top) { this.y = IN.top; this.phase = 'home'; }
    } else if (this.phase === 'home') {
      if (this.to(HOME.x, HOME.z, 0.5, h)) { this.phase = 'let'; this.t = 0.9; if (this.held) ev.push('let'); this.dropped = this.held; this.held = null; }
    } else if (this.phase === 'let') {
      this.open = Math.min(1, this.open + h / 0.25); if ((this.t -= h) > 0) return; if (this.dropped && !this.dropped.out) { if (this.t > -1.5) return; } this.phase = 'rest'; this.dropped = null;
    } else this.open = Math.min(1, this.open + h);
    if (this.held) { const t = this.held; this.hx *= 0.985; this.hz *= 0.985; this.hy += (-HANG - this.hy) * 0.05; t.x = this.x + this.hx; t.z = this.z + this.hz; t.y = this.y + this.hy; t.vx = t.vy = t.vz = 0; t.rx *= 0.95; t.rz *= 0.95; }
  }
  // the heap: balls that fall, and push each other apart
  settle(h, filling, ev) {
    const T = this.toys, R = TOY, X = IN.x - R, Z = IN.z - R;
    for (const t of T) { if (t.out || t === this.held) continue; t.vy -= G * h; t.ox = t.x; t.oy = t.y; t.oz = t.z; t.x += t.vx * h; t.y += t.vy * h; t.z += t.vz * h; }
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
        const a = T[i], b = T[j]; if (a.out || b.out) continue; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= 4 * R * R) continue;
        const d = Math.sqrt(d2) || 1e-4, p = (2 * R - d) / d * 0.5, ka = a === this.held ? 0 : b === this.held ? 2 : 1, kb = 2 - ka; a.x -= dx * p * ka; a.y -= dy * p * ka; a.z -= dz * p * ka; b.x += dx * p * kb; b.y += dy * p * kb; b.z += dz * p * kb;
      }
      for (const t of T) {
        if (t.out || t === this.held) continue; const inside = !filling && t.x > CHUTE.x + 0.02 && t.z > CHUTE.z + 0.02;
        t.x = Math.max(-X, Math.min(X, t.x)); t.z = Math.max(-Z, Math.min(Z, t.z));
        if (inside) { t.x = Math.max(CHUTE.x + R, t.x); t.z = Math.max(CHUTE.z + R, t.z); continue; }
        t.y = Math.max(IN.floor + R, t.y); // the floor, and the wall round the chute
        if ((filling || t.y < CHUTE.rim + R * 0.8) && t.x > CHUTE.x - R && t.z > CHUTE.z - R) { const px = t.x - (CHUTE.x - R), pz = t.z - (CHUTE.z - R); if (px < pz) t.x -= px; else t.z -= pz; }
      }
    }
    for (const t of T) {
      if (t.out || t === this.held) continue; const f = Math.exp(-h * 5); t.vx = (t.x - t.ox) / h * f; t.vy = Math.max(-3, Math.min(0.6, (t.y - t.oy) / h)); t.vz = (t.z - t.oz) / h * f; if (Math.hypot(t.vx, t.vy, t.vz) < 0.03) { t.x = t.ox; t.y = t.oy; t.z = t.oz; t.vx = t.vy = t.vz = 0; }
      t.rx = Math.max(-0.7, Math.min(0.7, t.rx + t.vz * h * 4)); t.rz = Math.max(-0.7, Math.min(0.7, t.rz - t.vx * h * 4));
      if (t.y < 0.5) { t.out = true; this.won = t; ev?.push('win'); }
    }
  }
  // the machine is filled up again: the toy that was won has another of its kind come down
  refill() { for (const t of this.toys) if (t.out) { t.out = false; t.x = -0.25 + (this.rnd() - 0.5) * 0.4; t.z = -0.15 + (this.rnd() - 0.5) * 0.3; t.y = 1.5; t.vx = t.vy = t.vz = 0; t.rx = t.rz = 0; } }
}
