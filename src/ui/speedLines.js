// COMIC SPEED LINES: at a flat-out sprint or high road speed, ink-and-paper speed lines rush in from the screen's
// edges, the way a comic page draws speed (docs/SHIBUYA_PUNK_PLAN.md, A6). A canvas over the game, redrawn ~24 times
// a second only while it shows; the middle of the screen stays clear. set(k): 0 (off) .. 1 (full).
export class SpeedLines {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.className = 'speed-lines';
    this.c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:0;transition:opacity .25s';
    // over the game, under the labels and the HUD (#ui): straight after the game's canvas
    const game = document.getElementById('c');
    if (game) game.after(this.c); else { this.c.style.position = 'fixed'; document.body.appendChild(this.c); }
    this.g = this.c.getContext('2d');
    this.k = 0; this.acc = 0; this.seed = 1;
  }
  set(k, dt) {
    // (off by itself once nothing calls: you left the street, or the game paused)
    clearTimeout(this.idle);
    this.idle = setTimeout(() => { this.k = 0; this.c.style.opacity = '0'; }, 250);
    this.k += (k - this.k) * Math.min(1, dt * 6);
    const on = this.k > 0.04;
    this.c.style.opacity = on ? Math.min(1, this.k * 1.4).toFixed(2) : '0';
    if (!on) return;
    this.acc += dt;
    if (this.acc < 1 / 24) return;
    this.acc = 0;
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * dpr / 2), H = Math.round(innerHeight * dpr / 2); // (half resolution: lines, not detail)
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; }
    const g = this.g, cx = W / 2, cy = H * 0.46, R = Math.hypot(W, H) * 0.6, inner = Math.min(W, H) * (0.62 - 0.22 * this.k);
    g.clearRect(0, 0, W, H);
    let s = (this.seed = (this.seed * 1664525 + 1013904223) >>> 0);
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const n = Math.round(40 + 70 * this.k);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, w = (0.006 + rnd() * 0.016) * (0.6 + this.k), r0 = inner * (0.9 + rnd() * 0.5);
      // ink lines with every fourth one paper white
      g.fillStyle = i % 4 ? 'rgba(14,12,20,0.78)' : 'rgba(250,246,236,0.85)';
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
      g.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
      g.fill();
    }
  }
  dispose() { this.c.remove(); }
}
