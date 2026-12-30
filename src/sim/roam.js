// GETTING ABOUT THE GARDEN: where something small can stand (each quarter-odd metre, on whichever level: floor, stairs, bridges,
// terrace), what is water, and the way from one place to another. Made once from the same boxes you walk on. No drawing here.
export class Nav {
  // wood(x, z): the top of a root that lies there, or null: a low one is stepped over, a tall one is gone round
  // boxes: [x0, y0, z0, x1, y1, z1]; area: [x0, z0, x1, z1]; water(x, z): how high it stands there, or null; start: a place that counts as inside
  constructor(boxes, { area, water = () => null, wood = null, start, cell = 0.4, r = 0.2, tall = 0.9, up = 0.32 }) {
    const [X0, Z0, X1, Z1] = area, nx = Math.ceil((X1 - X0) / cell), nz = Math.ceil((Z1 - Z0) / cell), over = Array.from({ length: nx * nz }, () => []);
    Object.assign(this, { X0, Z0, nx, nz, cell, up, wood });
    const lump = (px, pz) => { let t = wood(px, pz); for (const [u, v] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const q = wood(px + u, pz + v); if (q != null && (t == null || q > t)) t = q; } return t; };
    for (const b of boxes) {
      const i0 = Math.max(0, Math.floor((b[0] - r - X0) / cell)), i1 = Math.min(nx - 1, Math.floor((b[3] + r - X0) / cell)), j0 = Math.max(0, Math.floor((b[2] - r - Z0) / cell)), j1 = Math.min(nz - 1, Math.floor((b[5] + r - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell, dx = Math.max(b[0] - x, 0, x - b[3]), dz = Math.max(b[2] - z, 0, z - b[5]); if (dx * dx + dz * dz < r * r) over[j * nx + i].push(b, dx + dz === 0); }
    }
    const x = [], y = [], z = [], wet = [], cells = (this.cells = over.map(() => []));
    over.forEach((L, c) => {
      const px = X0 + ((c % nx) + 0.5) * cell, pz = Z0 + (Math.floor(c / nx) + 0.5) * cell, tops = new Set(); for (let q = 0; q < L.length; q += 2) if (L[q + 1]) tops.add(L[q][4]);
      const lake = tops.size ? water(px, pz) : null, log = tops.size && wood ? lump(px, pz) : null;
      for (const f of tops) { const w = lake != null && f < lake + 0.02 && f > lake - 1.5, h = w ? lake : f; let ok = log == null || log < h + up || log > h + 3.2; for (let q = 0; ok && q < L.length; q += 2) if (L[q][1] < h + tall && L[q][4] > h + up) ok = false; if (ok && !cells[c].some((n) => Math.abs(y[n] - h) < 0.05)) { cells[c].push(x.length); x.push(px); y.push(h); z.push(pz); wet.push(w); } }
    });
    Object.assign(this, { x, y, z, wet, n: x.length });
    const s = this.near(...start); this.dry = this.flood(s, false); this.all = this.flood(s, true); this.land = []; for (let i = 0; i < this.n; i++) if (this.dry[i]) this.land.push(i);
  }
  next(n, wetToo, f) {
    const { cell, nx, nz } = this, i = Math.floor((this.x[n] - this.X0) / cell), j = Math.floor((this.z[n] - this.Z0) / cell);
    const one = (u, v) => { if (i + u < 0 || j + v < 0 || i + u >= nx || j + v >= nz) return -1; for (const m of this.cells[(j + v) * nx + i + u]) if ((wetToo || !this.wet[m]) && Math.abs(this.y[m] - this.y[n]) <= (this.wet[m] || this.wet[n] ? 0.5 : this.up)) return m; return -1; };
    const a = one(1, 0), b = one(-1, 0), c = one(0, 1), d = one(0, -1); if (a >= 0) f(a, 1); if (b >= 0) f(b, 1); if (c >= 0) f(c, 1); if (d >= 0) f(d, 1);
    for (const [p, q, u, v] of [[a, c, 1, 1], [a, d, 1, -1], [b, c, -1, 1], [b, d, -1, -1]]) if (p >= 0 && q >= 0) { const m = one(u, v); if (m >= 0) f(m, 1.414); } // (no cutting of corners)
  }
  flood(s, wetToo) { const on = new Uint8Array(this.n), Q = [s]; if (s < 0) return on; on[s] = 1; while (Q.length) this.next(Q.pop(), wetToo, (m) => { if (!on[m]) { on[m] = 1; Q.push(m); } }); return on; }
  // the standing place nearest to a point, that `ok` allows; -1: none within `far`
  near(px, py, pz, ok = null, far = 3) {
    const { cell, nx, nz } = this, i = Math.floor((px - this.X0) / cell), j = Math.floor((pz - this.Z0) / cell), R = Math.ceil(far / cell); let best = -1, bd = far;
    for (let k = 0; k <= R; k++) { if (best >= 0 && (k - 1) * cell > bd) break; for (let v = -k; v <= k; v++) for (let u = -k; u <= k; u += Math.abs(v) === k ? 1 : Math.max(1, 2 * k)) { if (i + u < 0 || j + v < 0 || i + u >= nx || j + v >= nz) continue; for (const m of this.cells[(j + v) * nx + i + u]) if (!ok || ok[m]) { const d = Math.hypot(this.x[m] - px, this.z[m] - pz) + Math.abs(this.y[m] - py) * 1.5; if (d < bd) { bd = d; best = m; } } } }
    return best;
  }
  // how high the ground is there, for something now at height y (null: nowhere to stand)
  height(px, y, pz, wetToo) { const i = Math.floor((px - this.X0) / this.cell), j = Math.floor((pz - this.Z0) / this.cell); let h = null; for (const m of this.cells[j * this.nx + i] || []) if ((wetToo || !this.wet[m]) && Math.abs(this.y[m] - y) < 0.66 && (h == null || Math.abs(this.y[m] - y) < Math.abs(h - y))) h = this.y[m]; if (h != null && this.wood) { const t = this.wood(px, pz); if (t != null && t > h && t < h + this.up) h = t; } return h; }
  isWet(px, y, pz) { const i = Math.floor((px - this.X0) / this.cell), j = Math.floor((pz - this.Z0) / this.cell); let n = -1; for (const m of this.cells[j * this.nx + i] || []) if (Math.abs(this.y[m] - y) < 0.7 && (n < 0 || Math.abs(this.y[m] - y) < Math.abs(this.y[n] - y))) n = m; return n >= 0 && this.wet[n]; }
  // can it go straight there?
  line(ax, ay, az, bx, by, bz, wetToo) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (this.cell * 0.45))); let y = ay; for (let i = 1; i <= n; i++) { const h = this.height(ax + ((bx - ax) * i) / n, y, az + ((bz - az) * i) / n, wetToo); if (h == null || Math.abs(h - y) > 0.5) return false; y = h; } return Math.abs(y - by) < 0.5; }
  // the way from one place to another: [{ x, y, z }], or null
  route(from, to, wetToo = false) {
    const ok = wetToo ? this.all : this.dry, a = this.near(from.x, from.y, from.z, ok, 2.5), b = this.near(to.x, to.y, to.z, ok, 2.5); if (a < 0 || b < 0) return null;
    const G = new Float32Array(this.n).fill(1e9), came = new Int32Array(this.n).fill(-1), H = [], F = [], h = (n) => Math.hypot(this.x[n] - this.x[b], this.z[n] - this.z[b]) / this.cell;
    const push = (n, f) => { let i = H.length; H.push(n); F.push(f); while (i) { const p = (i - 1) >> 1; if (F[p] <= f) break; H[i] = H[p]; F[i] = F[p]; i = p; } H[i] = n; F[i] = f; };
    const pop = () => { const n = H[0], e = H.pop(), f = F.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && F[c + 1] < F[c]) c++; if (F[c] >= f) break; H[i] = H[c]; F[i] = F[c]; i = c; } H[i] = e; F[i] = f; } return n; };
    G[a] = 0; push(a, h(a)); const done = new Uint8Array(this.n);
    while (H.length) { const n = pop(); if (n === b) break; if (done[n]) continue; done[n] = 1; this.next(n, wetToo, (m, d) => { const g = G[n] + d + Math.abs(this.y[m] - this.y[n]); if (g < G[m]) { G[m] = g; came[m] = n; push(m, g + h(m)); } }); }
    if (a !== b && came[b] < 0) return null;
    const P = []; for (let n = b; n >= 0; n = came[n]) P.unshift({ x: this.x[n], y: this.y[n], z: this.z[n] });
    // (straight on wherever it can)
    const out = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 30); while (j > i + 1 && !this.line(P[i].x, P[i].y, P[i].z, P[j].x, P[j].y, P[j].z, wetToo)) j--; out.push(P[j]); i = j; }
    return out.length ? out : [P[0]];
  }
}
