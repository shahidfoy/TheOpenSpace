// THE PLACE A SOUND IS IN: a short scatter off the street round you, and the long boom of a road tunnel.
//   space.from(node, amount)   send a sound there too;  space.set(0..1)   how much of a tunnel you are in (per frame)

// a room's answer to a click: early knocks off the walls, then a tail that dulls as it dies
function room(c, sec, knocks, dull) {
  const r = c.sampleRate, n = Math.round(sec * r), b = c.createBuffer(2, n, r);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0;
    for (let i = 0; i < n; i++) { const k = i / n, a = dull * (1 - k) * (1 - k) + 0.03; y += a * (Math.random() * 2 - 1 - y); d[i] = i < r * 0.006 ? 0 : (y / Math.sqrt(a)) * Math.exp(-6.9 * k) * 0.35; }
    for (const [s, g] of knocks) { const i = Math.round((s + ch * 0.0023) * r); if (i < n) d[i] += g; }
  }
  return b;
}

import { lean } from '../render/lean.js';

export class Space {
  constructor(A) { this.A = A; this.sends = new Map(); this.k = 0; }
  build(c, to) {
    this.inlet = c.createGain();
    const wet = (buf, g) => { const v = c.createConvolver(), o = c.createGain(); v.buffer = buf; o.gain.value = g; v.connect(o).connect(to); return { v, o }; };
    this.street = wet(room(c, lean() ? 0.9 : 1.7, [[0.021, 0.5], [0.043, -0.45], [0.071, 0.55], [0.098, -0.4], [0.137, 0.35], [0.19, -0.22]], 0.42), 0.5);
    this.tunnel = wet(room(c, lean() ? 1.3 : 2.1, [[0.013, 0.8], [0.024, -0.7], [0.041, 0.6], [0.067, -0.45], [0.1, 0.35]], 0.35), 0);
    this.inlet.connect(this.street.v); this.on = false;
  }
  from(node, amount) { const g = this.A.ctx.createGain(); g.gain.value = amount; node.connect(g).connect(this.inlet); this.sends.set(node, g); }
  drop(node) { this.sends.get(node)?.disconnect(); this.sends.delete(node); }
  set(k = 0) {
    if (!this.inlet || k === this.k) return; this.k = k; const t = this.A.ctx.currentTime;
    if (k && !this.on) { this.on = true; this.inlet.connect(this.tunnel.v); }               // (a long tail costs: only once you have been in one)
    this.tunnel.o.gain.setTargetAtTime(k * 0.55, t, 0.25); this.street.o.gain.setTargetAtTime(0.5 * (1 - k * 0.6), t, 0.25);
  }
}
