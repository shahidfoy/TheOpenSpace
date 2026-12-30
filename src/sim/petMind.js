// WHAT A SHIP'S CAT WANTS (the fox too): a nap, a wash, a sit in a good place, a walk to the next one. Pet one and it is
// pleased, and may come after you for a while. A cat treads its bed before it sleeps, folds itself into a loaf, tears off across
// the room for no reason, goes over to another cat to say hello, and rolls on its back for whoever it likes. Stand still for long and one
// comes to rub round your legs, till you move. Plain numbers and no drawing: render/eden/pets.js moves the bodies.
//
// spots: [{ x, z, y, ry, acts: ['sleep' | 'sit' | 'wash' | 'watch' | 'look'], from: [x, z] }]  y: height, for a cushion or a
// bench, which it hops onto from the floor at `from`. clear(ax, az, bx, bz): can it walk straight from a to b?
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LONG = { sleep: [30, 70], sit: [8, 20], wash: [6, 12], watch: [14, 40], look: [6, 14], stretch: [3.3, 3.3], play: [8.2, 12.4], pet: [4.5, 4.5], loaf: [12, 30], knead: [5, 9], roll: [5.5, 8.5], rub: [2.8, 3.7], weave: [9, 15], yawn: [2.7, 2.7] };
const GLAD = new Set(['pet', 'roll', 'rub', 'weave']); // (what it will not be called away from)
export const PATIENCE = 30; // (seconds you have stood there before a cat takes pity on you)
export class PetMind {
  constructor(spots, { clear = () => true, speed = 0.75, rnd = Math.random, loyal = 0.5, friends = null } = {}) {
    Object.assign(this, { spots, clear, speed, rnd, loyal, friends });
    const s = (this.at = spots[Math.floor(rnd() * spots.length)]);
    Object.assign(this, { x: s.x, z: s.z, y: s.y || 0, yaw: s.ry || 0, v: 0, act: null, left: 0, follow: 0, path: [], hop: null, joy: 0 });
    this.begin(s.acts[Math.floor(rnd() * s.acts.length)]); this.left *= rnd();
  }
  get cat() { return this.constructor === PetMind; }
  // a thing to do here, of those the place is good for
  settle() { const L = this.at.acts, a = L[Math.floor(this.rnd() * L.length)]; if (this.cat) { const r = this.rnd(); if (a === 'sleep' && r < 0.7) return this.begin('knead'); if (a === 'sit') return this.begin(r < 0.4 ? 'loaf' : r < 0.66 ? 'yawn' : 'sit'); } this.begin(a); }
  // over to another cat, to touch noses
  visit() {
    const L = (this.friends?.() || []).filter((c) => c !== this && !c.led && !c.y && !c.hop && ['sit', 'look', 'watch', 'loaf'].includes(c.act) && Math.hypot(c.x - this.x, c.z - this.z) < 14); if (!L.length || this.y) return false;
    const c = L[Math.floor(this.rnd() * L.length)], d = Math.hypot(this.x - c.x, this.z - c.z) || 1, x = c.x + ((this.x - c.x) / d) * 0.92, z = c.z + ((this.z - c.z) / d) * 0.92; if (d < 1.2 || !this.clear(this.x, this.z, x, z)) return false;
    this.at = { x, z, y: 0, acts: ['sit'] }; this.path = [{ x, z, y: 0 }]; this.act = 'walk'; this.follow = 0; this.meet = c; this.dash = false; return true;
  }
  begin(act) { const [a, b] = LONG[act]; this.act = act; this.left = a + (b - a) * this.rnd(); this.v = 0; }
  pet() { this.led = false; this.joy = 1; this.was = this.act === 'pet' ? this.was : this.act; if (this.hop) return; if (this.act === 'walk') this.path.length = 0; this.begin('pet'); this.follow = this.rnd() < this.loyal ? 25 : 0; }
  // to the next good place, by one that is in plain sight
  leave() {
    const from = this.at?.y ? this.at.from : [this.x, this.z];
    const L = this.spots.filter((s) => s !== this.at && this.clear(from[0], from[1], ...(s.y ? s.from : [s.x, s.z])));
    if (!L.length) { this.begin(this.at.acts[Math.floor(this.rnd() * this.at.acts.length)]); return; }
    const to = L[Math.floor(this.rnd() * L.length)];
    this.path = [...(this.at?.y ? [{ x: from[0], z: from[1], y: 0 }] : []), ...(to.y ? [{ x: to.from[0], z: to.from[1], y: 0 }] : []), { x: to.x, z: to.z, y: to.y || 0 }];
    this.at = to; this.act = 'walk'; this.follow = 0; this.meet = null; this.dash = this.cat && this.rnd() < 0.3; // (and sometimes it simply must run)
  }
  // over to you, who have not moved for so long (by way of one of its places, if something stands between); one cat at a time
  come(you) {
    this.fond = 3; if (Math.abs(you.y || 0) > 0.3 || Math.hypot(you.x - this.x, you.z - this.z) > 15 || (this.friends?.() || []).some((c) => c.legs || c.act === 'weave')) return false;
    const from = this.y ? this.at.from : [this.x, this.z]; if (!from) return false; const d = Math.hypot(from[0] - you.x, from[1] - you.z) || 1, near = [you.x + ((from[0] - you.x) / d) * 0.36, you.z + ((from[1] - you.z) / d) * 0.36];
    const via = this.clear(...from, ...near) ? null : this.spots.find((s) => !s.y && this.clear(...from, s.x, s.z) && this.clear(s.x, s.z, ...near)); if (via === undefined) return false;
    this.path = [...(this.y ? [{ x: from[0], z: from[1], y: 0 }] : []), ...(via ? [{ x: via.x, z: via.z, y: 0 }] : []), { x: near[0], z: near[1], y: 0 }]; this.act = 'walk'; this.follow = 0; this.meet = null; this.dash = false; this.legs = true;
    this.round = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) => this.clear(you.x, you.z, you.x + x * 0.4, you.z + z * 0.4)); return true;
  }
  // round and round your legs, its side against them
  weave(dt, you) {
    const x = this.x - you.x, z = this.z - you.z, a = Math.atan2(x, z), r = Math.hypot(x, z) || 0.01, side = this.dir, to = 0.25 + 0.09 * Math.abs(Math.sin(a - (you.yaw || 0))), want = this.speed * (0.5 + 0.12 * Math.sin(this.left * 1.7));
    this.left -= dt; this.v += (want - this.v) * Math.min(1, dt * 3.5); const da = (side * this.v * dt) / Math.max(0.2, r), n = r + (to - r) * Math.min(1, dt * 2.2), turn = wrap(a + da + side * Math.PI / 2 - this.yaw);
    this.x = you.x + Math.sin(a + da) * n; this.z = you.z + Math.cos(a + da) * n; this.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, turn));
    if (this.left <= 0) this.lean(you);
  }
  // its cheek against you, and that is that for a while
  lean(you) { this.yaw = this.yaw + wrap(Math.atan2(you.x - this.x, you.z - this.z) - this.yaw) * 0.6; this.begin('rub'); this.fond = 30 + this.rnd() * 45; this.legs = false; this.stay(); }
  stay() { this.path.length = 0; this.strayed = true; this.at = { x: this.x, z: this.z, y: 0, acts: ['sit'] }; }
  // you: { x, y, z, yaw, idle } where you are, if you're in its room, and for how many seconds you have not moved
  step(dt, you = null) {
    this.joy = Math.max(0, this.joy - dt * 0.25);
    if (this.led) return; // (the fox has it playing: foxMind.js)
    if (this.hop) { // up onto something, or down
      const H = this.hop; H.k = Math.min(1, H.k + dt / 0.5); const k = Math.max(0, H.k); // (below 0 it gathers itself)
      this.x = H.x0 + (H.x1 - H.x0) * k; this.z = H.z0 + (H.z1 - H.z0) * k; this.y = H.y0 + (H.y1 - H.y0) * k + Math.sin(k * Math.PI) * 0.28;
      if (H.k >= 1) { this.y = H.y1; this.hop = null; }
      return;
    }
    this.fond = Math.max(0, (this.fond || 0) - dt); const idle = you?.idle || 0;
    if (this.act === 'weave' || this.legs) {
      if (idle < 0.5) { this.legs = false; if (this.act !== 'pet') { if (this.y) this.path.length = Math.min(1, this.path.length); else { this.stay(); this.begin('sit'); } } }
      else if (this.act === 'weave') return this.weave(dt, you);
      else if (this.act !== 'walk') this.legs = false;
      else if (!this.y && Math.hypot(you.x - this.x, you.z - this.z) < (this.round ? 0.62 : 0.42)) { if (!this.round) return this.lean(you); this.dir = Math.sin(this.yaw - Math.atan2(this.x - you.x, this.z - you.z)) < 0 ? -1 : 1; const v = this.v; this.begin('weave'); this.v = v; this.legs = false; this.joy = 0.7; return; }
    } else if (this.cat && idle > PATIENCE && !this.fond && !GLAD.has(this.act) && !['sleep', 'knead', 'stretch', 'yawn'].includes(this.act) && !this.meet && this.come(you)) return;
    if (this.follow > 0 && you && !GLAD.has(this.act)) {
      this.follow -= dt;
      const d = Math.hypot(you.x - this.x, you.z - this.z);
      if (!this.y && d > 1.5 && this.clear(this.x, this.z, you.x, you.z)) { this.act = 'walk'; this.go(you.x, you.z, dt, d > 3.5 ? 2.6 : 1.5); this.path.length = 0; this.strayed = true; return; }
      if (this.act === 'walk' && !this.path.length) { this.begin(this.cat ? 'rub' : 'sit'); return; }
      if (this.act === 'sit') this.yaw += wrap(Math.atan2(you.x - this.x, you.z - this.z) - this.yaw) * Math.min(1, dt * 3);
    }
    if (this.act !== 'walk') {
      this.v = 0; this.left -= dt;
      if (this.act !== 'pet' && this.at.ry != null && !this.strayed && this.follow <= 0) this.yaw += wrap(this.at.ry - this.yaw) * Math.min(1, dt * 3);
      if (this.left > 0) return;
      if (this.act === 'sleep') this.begin('stretch'); else if (this.act === 'knead') this.begin('sleep'); else if (this.act === 'pet') this.begin(this.y ? 'sleep' : this.cat && this.rnd() < 0.6 ? 'roll' : 'sit'); else if (this.act === 'roll' || this.act === 'rub') this.begin('sit'); else if (this.cat && !this.y && this.follow <= 0 && this.rnd() < 0.22 && this.visit()) return; else if (!this.y && this.act !== 'play' && this.rnd() < 0.3) this.begin('play'); else if (this.strayed || this.rnd() < 0.6) { if (this.strayed) { this.strayed = false; this.at = { x: this.x, z: this.z, y: 0, acts: ['sit'] }; } this.leave(); } else this.settle();
      return;
    }
    const to = this.path[0];
    if (!to) {
      const c = this.meet; this.meet = null; if (c && !c.led && !c.hop && c.act !== 'walk' && Math.hypot(c.x - this.x, c.z - this.z) < 1.3) { this.yaw = Math.atan2(c.x - this.x, c.z - this.z); this.begin('rub'); c.begin('rub'); c.yaw += wrap(this.yaw + Math.PI - c.yaw); c.strayed = this.strayed = true; return; }
      this.settle(); return;
    }
    const d = Math.hypot(to.x - this.x, to.z - this.z);
    if (Math.abs(to.y - this.y) > 0.05) { this.yaw = Math.atan2(to.x - this.x, to.z - this.z); this.hop = { x0: this.x, z0: this.z, y0: this.y, x1: to.x, z1: to.z, y1: to.y, k: -0.8 }; this.v = 0; this.path.shift(); return; }
    if (d < 0.12) { this.path.shift(); return; }
    this.go(to.x, to.z, dt, this.dash && d > 0.7 ? 2.7 : 1);
  }
  go(x, z, dt, k) {
    const turn = wrap(Math.atan2(x - this.x, z - this.z) - this.yaw);
    this.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    this.v += (this.speed * k * Math.max(0.05, Math.cos(Math.min(1.5, Math.abs(turn)))) - this.v) * Math.min(1, dt * 3.5);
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
