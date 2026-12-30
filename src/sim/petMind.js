// WHAT A SHIP'S CAT WANTS (the fox too): a nap, a wash, a sit in a good place, a walk to the next one. Pet one and it is
// pleased, and may come after you for a while. Plain numbers and no drawing: render/eden/pets.js moves the bodies.
//
// spots: [{ x, z, y, ry, acts: ['sleep' | 'sit' | 'wash' | 'watch' | 'look'], from: [x, z] }]  y: height, for a cushion or a
// bench, which it hops onto from the floor at `from`. clear(ax, az, bx, bz): can it walk straight from a to b?
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LONG = { sleep: [30, 70], sit: [8, 20], wash: [6, 12], watch: [14, 40], look: [6, 14], stretch: [2.4, 2.4], pet: [4.5, 4.5] };
export class PetMind {
  constructor(spots, { clear = () => true, speed = 0.75, rnd = Math.random, loyal = 0.5 } = {}) {
    Object.assign(this, { spots, clear, speed, rnd, loyal });
    const s = (this.at = spots[Math.floor(rnd() * spots.length)]);
    Object.assign(this, { x: s.x, z: s.z, y: s.y || 0, yaw: s.ry || 0, v: 0, act: null, left: 0, follow: 0, path: [], hop: null, joy: 0 });
    this.begin(s.acts[Math.floor(rnd() * s.acts.length)]); this.left *= rnd();
  }
  begin(act) { const [a, b] = LONG[act]; this.act = act; this.left = a + (b - a) * this.rnd(); this.v = 0; }
  pet() { this.joy = 1; this.was = this.act === 'pet' ? this.was : this.act; if (this.hop) return; if (this.act === 'walk') this.path.length = 0; this.begin('pet'); this.follow = this.rnd() < this.loyal ? 25 : 0; }
  // to the next good place, by one that is in plain sight
  leave() {
    const from = this.at?.y ? this.at.from : [this.x, this.z];
    const L = this.spots.filter((s) => s !== this.at && this.clear(from[0], from[1], ...(s.y ? s.from : [s.x, s.z])));
    if (!L.length) { this.begin(this.at.acts[Math.floor(this.rnd() * this.at.acts.length)]); return; }
    const to = L[Math.floor(this.rnd() * L.length)];
    this.path = [...(this.at?.y ? [{ x: from[0], z: from[1], y: 0 }] : []), ...(to.y ? [{ x: to.from[0], z: to.from[1], y: 0 }] : []), { x: to.x, z: to.z, y: to.y || 0 }];
    this.at = to; this.act = 'walk'; this.follow = 0;
  }
  // you: { x, z } where you are, if you're in its room
  step(dt, you = null) {
    this.joy = Math.max(0, this.joy - dt * 0.25);
    if (this.hop) { // up onto something, or down
      const H = this.hop; H.k = Math.min(1, H.k + dt / 0.42);
      this.x = H.x0 + (H.x1 - H.x0) * H.k; this.z = H.z0 + (H.z1 - H.z0) * H.k; this.y = H.y0 + (H.y1 - H.y0) * H.k + Math.sin(H.k * Math.PI) * 0.28;
      if (H.k >= 1) { this.y = H.y1; this.hop = null; }
      return;
    }
    if (this.follow > 0 && you && this.act !== 'pet') {
      this.follow -= dt;
      const d = Math.hypot(you.x - this.x, you.z - this.z);
      if (!this.y && d > 1.5 && this.clear(this.x, this.z, you.x, you.z)) { this.act = 'walk'; this.go(you.x, you.z, dt, d > 3.5 ? 2.6 : 1.5); this.path.length = 0; this.strayed = true; return; }
      if (this.act === 'walk' && !this.path.length) this.begin('sit');
      if (this.act === 'sit') this.yaw += wrap(Math.atan2(you.x - this.x, you.z - this.z) - this.yaw) * Math.min(1, dt * 3);
    }
    if (this.act !== 'walk') {
      this.v = 0; this.left -= dt;
      if (this.act !== 'pet' && this.at.ry != null && !this.strayed && this.follow <= 0) this.yaw += wrap(this.at.ry - this.yaw) * Math.min(1, dt * 3);
      if (this.left > 0) return;
      if (this.act === 'sleep') this.begin('stretch'); else if (this.act === 'pet') this.begin(this.y ? 'sleep' : 'sit'); else if (this.strayed || this.rnd() < 0.6) { if (this.strayed) { this.strayed = false; this.at = { x: this.x, z: this.z, y: 0, acts: ['sit'] }; } this.leave(); } else this.begin(this.at.acts[Math.floor(this.rnd() * this.at.acts.length)]);
      return;
    }
    const to = this.path[0];
    if (!to) { this.begin(this.at.acts[Math.floor(this.rnd() * this.at.acts.length)]); return; }
    const d = Math.hypot(to.x - this.x, to.z - this.z);
    if (Math.abs(to.y - this.y) > 0.05) { this.yaw = Math.atan2(to.x - this.x, to.z - this.z); this.hop = { x0: this.x, z0: this.z, y0: this.y, x1: to.x, z1: to.z, y1: to.y, k: 0 }; this.path.shift(); return; }
    if (d < 0.12) { this.path.shift(); return; }
    this.go(to.x, to.z, dt, 1);
  }
  go(x, z, dt, k) {
    const turn = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    this.v += (this.speed * k * Math.max(0.05, Math.cos(Math.min(1.5, Math.abs(turn)))) - this.v) * Math.min(1, dt * 5);
    const m = Math.min(this.v * dt, Math.hypot(x - this.x, z - this.z));
    this.x += Math.sin(this.yaw) * m; this.z += Math.cos(this.yaw) * m;
  }
}
// can something this wide go straight from a to b between these boxes? (only what stands in its way: from ankle to knee)
export function clearWay(boxes, ax, az, bx, bz, r = 0.16) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.15));
  for (const b of boxes) {
    if (b.max.y < 0.06 || b.min.y > 0.4 || Math.max(ax, bx) + r < b.min.x || Math.min(ax, bx) - r > b.max.x || Math.max(az, bz) + r < b.min.z || Math.min(az, bz) - r > b.max.z) continue;
    for (let i = 0; i <= n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) return false; }
  }
  return true;
}
