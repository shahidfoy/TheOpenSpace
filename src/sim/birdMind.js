// WHAT THE GARDEN'S BIRDS DO. They sit on a bough or a rail and look about in quick turns, sing, preen and puff themselves up; come down
// to the grass to hop and peck; and go up all together when somebody walks in among them. In the air a small bird beats its wings in
// bursts and shoots along with them shut between, so its way rises and dips; before it lands it stands up on its tail and brakes.
// No drawing here (render/eden/birds.js). spots: [{ x, y, z, on: 'bough' | 'rail' | 'ground' }]; middle: the great trunk, to fly round

const TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export class Flock {
  constructor(spots, n, { rnd = Math.random, middle = [0, 0], floor = null, kinds = 4 } = {}) {
    Object.assign(this, { spots: spots.map((s) => ({ ...s, by: null })), rnd, middle, floor, news: [] });
    this.birds = Array.from({ length: n }, (_, i) => { const b = { i, kind: i % kinds, x: 0, y: 0, z: 0, yaw: rnd() * TAU, pitch: 0, roll: 0, flap: 0, spread: 0, fan: 0, legs: 1, hy: 0, hp: 0, beak: 0, tail: 0, puff: 0, act: 'sit', t: 0, wait: 2 + rnd() * 9, look: 0, ly: 0, lp: 0, beat: rnd() * 9, calm: 0 }; const s = this.pick(b, null); if (s) this.settle(b, s); return b; });
  }
  settle(b, s) { b.at = s; s.by = b; b.x = s.x; b.y = s.y; b.z = s.z; b.act = 'sit'; b.t = 0; b.wait = s.on === 'ground' ? 6 + this.rnd() * 12 : 4 + this.rnd() * 14; b.fly = null; b.hop = null; b.next = 0.5; }
  // the next place: not too near, not too far, with company where there is some, and away from what frightened it
  pick(b, away) {
    let best = null, top = -1e9; for (let k = 0; k < 14; k++) {
      const s = this.spots[Math.floor(this.rnd() * this.spots.length)]; if (!s || s.by) continue; const d = b.at ? Math.hypot(s.x - b.x, s.z - b.z) : 8; if (b.at && (d < 2.5 || d > 24)) continue; if (b.at && this.middle) { const [mx, mz] = this.middle, ux = (s.x - b.x) / d, uz = (s.z - b.z) / d, l = clamp((mx - b.x) * ux + (mz - b.z) * uz, 0, d); if (Math.hypot(b.x + ux * l - mx, b.z + uz * l - mz) < 7.5) continue; } /* (the trunk is in the way) */ if (away && Math.hypot(s.x - away.x, s.z - away.z) < 7) continue;
      const v = this.rnd() * 2 - Math.abs(d - 8) * 0.06 + (away && s.on === 'ground' ? -2 : 0) + (this.birds || []).reduce((a, q) => a + (q !== b && q.at && q.kind === b.kind && Math.hypot(q.at.x - s.x, q.at.z - s.z) < 3 ? 0.7 : 0), 0); if (v > top) { top = v; best = s; } }
    return best;
  }
  go(b, away = null) {
    const s = this.pick(b, away); if (!s) return false; if (b.at) b.at.by = null; b.at = s; s.by = b;
    const A = [b.x, b.y, b.z], E = [s.x, s.y, s.z], d = Math.hypot(E[0] - A[0], E[2] - A[2]) || 1, up = 0.5 + d * 0.09, P = (k, h) => [A[0] + (E[0] - A[0]) * k, A[1] + (E[1] - A[1]) * k + h, A[2] + (E[2] - A[2]) * k], B1 = P(0.3, up + Math.max(0, E[1] - A[1]) * 0.3), B2 = P(0.74, up + Math.max(0, A[1] - E[1]) * 0.2);
    const [mx, mz] = this.middle, bend = (q) => { const x = q[0] - mx, z = q[2] - mz, r = Math.hypot(x, z) || 1, to = clamp(r, 12.5, Math.abs(E[1] - A[1]) > 2 ? 18.5 : 99); q[0] = mx + (x / r) * to; q[2] = mz + (z / r) * to; }; if (this.middle) { bend(B1); bend(B2); }
    let len = 0, l = A; for (let k = 1; k <= 12; k++) { const q = bez(A, B1, B2, E, k / 12); len += Math.hypot(q[0] - l[0], q[1] - l[1], q[2] - l[2]); l = q; }
    b.fly = { P: [A, B1, B2, E], len, k: 0 }; b.act = 'fly'; b.t = 0; b.v = away ? 3.4 : 2; b.quick = away ? 1.35 : 1; b.last = b.yaw; b.hop = null; return true;
  }
  // folk: [{ x, y, z, r }], who frightens them and how near they may come
  step(dt, folk = []) {
    dt = clamp(dt, 0, 0.05); this.news.length = 0;
    for (const b of this.birds) {
      b.t += dt; const ease = (q, to, w) => { b[q] += (to - b[q]) * (1 - Math.exp(-dt * w)); };
      if (b.act === 'fly') this.wing(b, dt, ease); else {
        const who = folk.find((f) => Math.hypot(f.x - b.x, (f.y - b.y) * 0.8, f.z - b.z) < f.r); // (one goes up, and those by it go too)
        if (who) { for (const q of this.birds) if (q.act !== 'fly' && Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < (q === b ? 1 : 2.2)) this.go(q, who); this.news.push(b); if (b.act === 'fly') continue; }
        if (b.t > b.wait) { if (this.go(b)) continue; b.wait += 3; }
        this.rest(b, dt, ease);
      }
    }
  }
  rest(b, dt, ease) {
    const R = this.rnd; b.pitch += (0 - b.pitch) * Math.min(1, dt * 12); b.roll *= Math.exp(-dt * 12); ease('spread', 0, 16); ease('legs', 1, 20); b.flap *= Math.exp(-dt * 14); ease('fan', b.do === 'sing' ? 0.35 : 0, 8);
    if ((b.next -= dt) < 0 && !b.hop) { // (the next small thing)
      const q = R(); b.age = 0; if (b.at.on === 'ground' && q < 0.42) { b.do = 'peck'; b.next = 0.5 + R() * 0.7; } else if (b.at.on === 'ground' && q < 0.85) { b.do = 'hop'; b.next = 0.25 + R() * 0.5; b.hop = { k: 0, n: 1 + Math.floor(R() * 4), yaw: b.yaw + (R() - 0.5) * 1.8 }; }
      else if (q < 0.55) { b.do = 'look'; b.next = 0.35 + R() * 1.3; b.ly = (R() - 0.5) * 2.4; b.lp = (R() - 0.4) * 0.6; } else if (q < 0.68) { b.do = 'sing'; b.next = 1.2 + R() * 1.4; b.ly = (R() - 0.5) * 0.8; } else if (q < 0.8) { b.do = 'preen'; b.next = 1.5 + R() * 1.6; b.side = R() < 0.5 ? -1 : 1; } else if (q < 0.9) { b.do = 'fluff'; b.next = 1.1; } else { b.do = 'turn'; b.next = 0.6; b.hop = { k: 0, n: 1, yaw: b.yaw + (b.at.on === 'ground' ? (R() - 0.5) * 3 : Math.PI), still: true }; }
    }
    b.age = (b.age || 0) + dt; const t = b.age; let hy = b.ly, hp = b.lp, beak = 0, tail = 0, puff = 0.12;
    if (b.do === 'peck') { const k = Math.max(0, Math.sin(t * 13)); hp = -1.0 * k; b.pitch = -0.55 * k; hy = 0; beak = k > 0.8 ? 0.6 : 0; tail = 0.25 * k; } else if (b.do === 'sing') { hp = 0.5; beak = 0.35 + 0.65 * Math.abs(Math.sin(t * 17)); puff = 0.35 + 0.15 * Math.sin(t * 17); tail = -0.15; }
    else if (b.do === 'preen') { hy = b.side * 2.2; hp = -0.35 + 0.18 * Math.sin(t * 15); beak = 0.3; b.spread = Math.max(b.spread, 0.12); } else if (b.do === 'fluff') { const k = Math.sin(Math.min(1, t / 1.1) * Math.PI); puff = 0.12 + 0.9 * k; b.roll = 0.13 * k * Math.sin(t * 42); hy = 0.3 * k * Math.sin(t * 42); } else if (b.do === 'look') tail = 0.35 * Math.exp(-t * 5) * Math.sin(t * 20);
    // (a bird does not turn its head, it puts it somewhere else)
    ease('hy', hy, 26); ease('hp', hp, 30); b.beak += (beak - b.beak) * Math.min(1, dt * 40); ease('tail', tail, 18); ease('puff', puff, 7);
    const H = b.hop; if (H) { H.k += dt / 0.17; const turn = wrap(H.yaw - b.yaw); b.yaw += turn * Math.min(1, dt * 16); b.lift = Math.sin(Math.min(1, H.k) * Math.PI) * 0.055;
      if (!H.still) { const s = (0.17 / 0.17) * dt * (H.k < 1 ? 1 : 0), x = b.x + Math.sin(b.yaw) * s, z = b.z + Math.cos(b.yaw) * s, y = this.floor ? this.floor(x, z, b.y) : b.y; if (y == null || Math.abs(y - b.y) > 0.12 || Math.hypot(x - b.at.x, z - b.at.z) > 0.9) H.yaw = b.yaw + 2; else { b.x = x; b.z = z; b.y = y; } }
      if (H.k > 1.35) { if (--H.n > 0) H.k = 0; else { b.hop = null; b.lift = 0; } } } else b.lift = 0;
  }
  wing(b, dt, ease) {
    const F = b.fly, left = F.len * (1 - F.k); b.lift = 0; const want = clamp(left * 2.6 + 1.1, 1.1, 5.4 * b.quick); b.v += (want - b.v) * Math.min(1, dt * (want > b.v ? 3.5 : 7)); F.k = Math.min(1, F.k + (b.v * dt) / F.len);
    // (even steps along the curve, near enough)
    const p = bez(...F.P, F.k), q = bez(...F.P, Math.min(1, F.k + 0.02)), burst = (b.t * 2.1 + b.i * 0.37) % 1, off = sm(0, 0.35, b.t), land = sm(1.3, 0.25, left), shut = burst > 0.62 && off > 0.99 && land < 0.02 ? 1 : 0, dip = Math.sin(burst * TAU) * 0.12 * off * sm(0.3, 2.5, left);
    b.x = p[0]; b.y = p[1] + dip; b.z = p[2]; const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], flat = Math.hypot(dx, dz); if (flat > 1e-4) { const to = wrap(Math.atan2(dx, dz) - b.yaw); b.yaw += to * Math.min(1, dt * 11); ease('roll', clamp(-to * 1.6, -0.9, 0.9) * (1 - land), 8); }
    ease('pitch', clamp(Math.atan2(dy, flat || 1), -0.7, 0.8) * (1 - land) - 0.62 * off * (1 - land) + 0.55 * land, 10); b.beat += dt * (shut ? 0 : 13 + 5 * (1 - off) + 6 * land) * TAU; ease('spread', shut ? 0.05 : 1, shut ? 26 : 34); b.flap = shut ? b.flap * Math.exp(-dt * 20) : Math.sin(b.beat) * (0.85 + 0.2 * land) + 0.18;
    ease('fan', Math.max(land, 0.7 * (1 - off)), 14); ease('legs', Math.max(land, 1 - off * 1.6), 16); ease('hy', 0, 14); ease('hp', -b.pitch * 0.85, 14); ease('beak', 0, 20); ease('tail', 0.3 * land, 12); ease('puff', 0, 10);
    if (F.k >= 1) this.settle(b, b.at);
  }
}
export const bez = (A, B, C, D, t) => { const u = 1 - t; return [0, 1, 2].map((i) => u * u * u * A[i] + 3 * u * u * t * B[i] + 3 * u * t * t * C[i] + t * t * t * D[i]); };
