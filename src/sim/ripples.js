// STILL WATER THAT ISN'T: the surface of a pond as a grid of heights, each cell pulled towards the ones round it (the wave
// equation). Something that touches it calls push(); the rings run out, bounce off the banks and die away. Plain numbers:
// render/eden/pond.js draws it.
export class Ripples {
  // the rectangle [x0, z0] to [x1, z1] in cells of about `cell` metres; inside(x, z): is there water there?
  constructor(x0, z0, x1, z1, inside = () => true, cell = 0.16) {
    Object.assign(this, { x0, z0, w: x1 - x0, d: z1 - z0 });
    const nx = (this.nx = Math.max(8, Math.round(this.w / cell))), nz = (this.nz = Math.max(8, Math.round(this.d / cell))), n = nx * nz;
    this.h = new Float32Array(n); this.v = new Float32Array(n); this.wet = new Uint8Array(n);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.wet[j * nx + i] = inside(x0 + ((i + 0.5) / nx) * this.w, z0 + ((j + 0.5) / nz) * this.d) ? 1 : 0;
    this.acc = 0; this.awake = 0;
  }
  // press the water down (k < 0: draw it up) over a radius r round x, z
  push(x, z, k, r = 0.25) {
    const { nx, nz } = this, cx = ((x - this.x0) / this.w) * nx - 0.5, cz = ((z - this.z0) / this.d) * nz - 0.5, rx = (r / this.w) * nx, rz = (r / this.d) * nz;
    for (let j = Math.max(0, Math.floor(cz - rz)); j <= Math.min(nz - 1, Math.ceil(cz + rz)); j++) for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(nx - 1, Math.ceil(cx + rx)); i++) {
      const q = Math.hypot((i - cx) / rx, (j - cz) / rz), at = j * nx + i;
      if (q < 1 && this.wet[at]) this.v[at] -= k * (0.5 + 0.5 * Math.cos(q * Math.PI));
    }
    this.awake = 6;
  }
  step(dt) {
    if (this.awake <= 0) return false;
    this.awake -= dt; this.acc = Math.min(0.05, this.acc + dt);
    while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.tick(); }
    if (this.awake <= 0) { this.h.fill(0); this.v.fill(0); }
    return true;
  }
  tick() {
    const { nx, nz, h, v, wet } = this;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (!wet[k]) continue;
      const c = h[k], a = i && wet[k - 1] ? h[k - 1] : c, b = i < nx - 1 && wet[k + 1] ? h[k + 1] : c, d = j && wet[k - nx] ? h[k - nx] : c, e = j < nz - 1 && wet[k + nx] ? h[k + nx] : c;
      v[k] = (v[k] + (a + b + d + e - 4 * c) * 0.24) * 0.986;
    }
    for (let k = 0; k < h.length; k++) h[k] = Math.max(-1, Math.min(1, (h[k] + v[k]) * 0.999));
  }
  // slopes and height as bytes, for a picture the graphics chip can smooth between (every phone can with bytes, not with floats)
  write(out) {
    const { nx, nz, h } = this, B = (q) => Math.max(0, Math.min(255, Math.round(128 + q * 380)));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, o = k * 4;
      out[o] = B(h[k] - h[i < nx - 1 ? k + 1 : k]); out[o + 1] = B(h[k] - h[j < nz - 1 ? k + nx : k]); out[o + 2] = Math.max(0, Math.min(255, Math.round(128 + h[k] * 200))); out[o + 3] = 255;
    }
  }
}
