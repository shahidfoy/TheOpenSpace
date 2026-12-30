// THE KOI: where each fish is and what it wants. They idle about the pond, keep off each other and the banks, scatter when
// somebody steps into the water, and come from all over it when there is food. Plain numbers; render/eden/pond.js draws them.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class School {
  // room(x, z): how far inside the water a place is, as a share: 1 in the middle, 0 at the bank, less outside
  constructor(n, { cx, cz, room, rnd = Math.random }) {
    Object.assign(this, { cx, cz, room, rnd }); this.food = []; this.eaten = []; this.t = 0;
    this.fish = Array.from({ length: n }, () => { let x, z; do { x = cx + (rnd() - 0.5) * 10; z = cz + (rnd() - 0.5) * 8; } while (room(x, z) < 0.3); return { x, z, yaw: rnd() * 6.28, v: 0.3, size: 0.75 + rnd() * 0.5, ph: rnd() * 6, y: 0, goal: null, till: 0, fear: 0, full: 0 }; });
  }
  throwFood(x, z) { if (this.room(x, z) > 0.06) this.food.push({ x, z, t: 0 }); return this.food.length; }
  // wader: { x, z, v } somebody in the water, or null. What was eaten this step is in .eaten
  step(dt, wader = null) {
    dt = Math.max(0, dt); this.t += dt; this.eaten.length = 0; // (a slow phone's first frames can run the clock backwards)
    for (const f of this.food) f.t += dt;
    this.food = this.food.filter((f) => f.t < 45);
    for (const f of this.fish) {
      f.full = Math.max(0, f.full - dt); f.fear = Math.max(0, f.fear - dt * 0.7);
      if (wader && Math.hypot(wader.x - f.x, wader.z - f.z) < 1.5 + wader.v * 0.35) { f.fear = 1; f.from = { x: wader.x, z: wader.z }; }
      let to, want = 0.32;
      let near = null, best = 1e9;
      if (!f.fear && f.full <= 0) for (const p of this.food) if (p.t > 0.35) { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < best) { best = d; near = p; } }
      if (f.fear > 0.15) { to = Math.atan2(f.x - f.from.x, f.z - f.from.z); want = 2.6 * f.fear; }
      else if (near) {
        to = Math.atan2(near.x - f.x, near.z - f.z); want = Math.min(1.7, 0.5 + best * 0.8);
        if (best < 0.26) { this.food.splice(this.food.indexOf(near), 1); this.eaten.push({ x: near.x, z: near.z }); f.full = 1.2 + this.rnd() * 2; }
      } else {
        if (!f.goal || this.t > f.till || Math.hypot(f.goal.x - f.x, f.goal.z - f.z) < 0.5) { for (let i = 0; i < 12; i++) { f.goal = { x: this.cx + (this.rnd() - 0.5) * 12, z: this.cz + (this.rnd() - 0.5) * 9 }; if (this.room(f.goal.x, f.goal.z) > 0.28) break; } f.till = this.t + 4 + this.rnd() * 8; f.pace = 0.18 + this.rnd() * 0.32; }
        to = Math.atan2(f.goal.x - f.x, f.goal.z - f.z); want = f.pace;
      }
      let sx = Math.sin(to), sz = Math.cos(to);
      for (const g of this.fish) if (g !== f) { const dx = f.x - g.x, dz = f.z - g.z, d = Math.hypot(dx, dz); if (d < 0.5 && d > 1e-4) { sx += (dx / d) * (0.5 - d) * 2.4; sz += (dz / d) * (0.5 - d) * 2.4; } }
      const in_ = this.room(f.x, f.z);
      if (in_ < 0.24) { const e = 0.15, gx = this.room(f.x + e, f.z) - this.room(f.x - e, f.z), gz = this.room(f.x, f.z + e) - this.room(f.x, f.z - e), g = Math.hypot(gx, gz) || 1, k = (0.24 - in_) * 9; sx += (gx / g) * k; sz += (gz / g) * k; }
      const turn = wrap(Math.atan2(sx, sz) - f.yaw), most = (1.6 + f.v * 2.4) * dt;
      f.turn = turn; f.yaw += Math.max(-most, Math.min(most, turn));
      f.v += (want * (1 - Math.min(0.6, Math.abs(turn) * 0.25)) - f.v) * Math.min(1, dt * (want > f.v ? 3.5 : 1.4));
      const nx = f.x + Math.sin(f.yaw) * f.v * dt, nz = f.z + Math.cos(f.yaw) * f.v * dt, there = this.room(nx, nz);
      if (there > 0.06 || there > in_) { f.x = nx; f.z = nz; } else f.v *= 0.8;
      f.ph += dt * (2.2 + f.v * 9); f.up = near && best < 1.4 ? 1 : 0; f.y += (f.up - f.y) * Math.min(1, dt * 2.5);
    }
    return this.eaten;
  }
}
