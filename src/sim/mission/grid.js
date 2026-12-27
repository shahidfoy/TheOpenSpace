// THE WALK GRID: where feet can go (src/data/missions/*Grid.js), and the way from anywhere to somebody.
export class Grid {
  constructor({ n, cell, bits }) {
    this.n = n; this.cell = cell;
    const raw = atob(bits);
    this.ok = new Uint8Array(n * n);
    for (let k = 0; k < n * n; k++) this.ok[k] = (raw.charCodeAt(k >> 3) >> (k & 7)) & 1;
    this.queue = new Int32Array(n * n);
  }
  idx(x, z) {
    const n = this.n, i = Math.floor(x / this.cell + n / 2), j = Math.floor(z / this.cell + n / 2);
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i;
  }
  at(k) { const n = this.n; return { x: ((k % n) - n / 2 + 0.5) * this.cell, z: (Math.floor(k / n) - n / 2 + 0.5) * this.cell }; }
  open(x, z) { const k = this.idx(x, z); return k >= 0 && this.ok[k] === 1; }
  // the open spot nearest (x, z): itself, or the middle of the nearest open cell
  snap(x, z, far = 40) {
    if (this.open(x, z)) return { x, z };
    let best = null, bd = far * far;
    const c = this.cell, m = Math.ceil(far / c);
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
      const k = this.idx(x + i * c, z + j * c);
      if (k < 0 || !this.ok[k]) continue;
      const p = this.at(k), d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  // nothing in the way between two points?
  clear(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), s = Math.ceil(d / (this.cell * 0.5));
    for (let i = 1; i < s; i++) if (!this.open(x0 + ((x1 - x0) * i) / s, z0 + ((z1 - z0) * i) / s)) return false;
    return true;
  }
  // how many cells from everywhere to (x, z): Int16Array, -1 where there is no way
  field(x, z, out = null) {
    const n = this.n, F = out || new Int16Array(n * n), Q = this.queue, ok = this.ok;
    F.fill(-1);
    const p = this.snap(x, z);
    if (!p) return F;
    let a = 0, b = 0; const k0 = this.idx(p.x, p.z);
    F[k0] = 0; Q[b++] = k0;
    while (a < b) {
      const k = Q[a++], i = k % n, v = F[k] + 1;
      if (i > 0 && ok[k - 1] && F[k - 1] < 0) { F[k - 1] = v; Q[b++] = k - 1; }
      if (i < n - 1 && ok[k + 1] && F[k + 1] < 0) { F[k + 1] = v; Q[b++] = k + 1; }
      if (k >= n && ok[k - n] && F[k - n] < 0) { F[k - n] = v; Q[b++] = k - n; }
      if (k < n * (n - 1) && ok[k + n] && F[k + n] < 0) { F[k + n] = v; Q[b++] = k + n; }
    }
    return F;
  }
  // which way down a field from (x, z): a unit vector into out, or null at the end of it
  down(F, x, z, out) {
    const n = this.n, k = this.idx(x, z);
    if (k < 0) return null;
    const here = F[k] < 0 ? 1e6 : F[k], i = k % n;
    let best = here, bk = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      if (i + di < 0 || i + di >= n) continue;
      const q = k + dj * n + di;
      if (q < 0 || q >= n * n || F[q] < 0) continue;
      if (di && dj && (F[k + di] < 0 || F[k + dj * n] < 0)) continue; // (not across a corner)
      const v = F[q] + (di && dj ? 0.4 : 0);
      if (v < best) { best = v; bk = q; }
    }
    if (bk < 0) return null;
    const p = this.at(bk), dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1;
    out.x = dx / l; out.z = dz / l;
    return out;
  }
}
