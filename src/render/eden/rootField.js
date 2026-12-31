// WHERE THE ROOTS ARE UNDERFOOT, taken from the wood as it is drawn: how high the top of it stands over every place, on a grid of
// fifteen centimetres. Low ones you walk over, tall ones you walk into, and with a jump you stand on them. Plain numbers, no three.js.

const STEP = 0.15, GAP = -999, fields = [];
export const clearRoots = () => { fields.length = 0; };
// P: the wood's points, I: its triangles (from .. to, in the index); dx, dz: where its zero lies; base(x, z): the floor there.
// What hangs more than `over` above the floor is overhead, and not in the way
export function addRoots(P, I, { dx = 0, dz = 0, from = 0, to = I.length, base = () => 0, over = 1.95, box = null } = {}) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const T = [];
  for (let i = from; i < to; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, lo = Math.min(P[a + 1], P[b + 1], P[c + 1]), mx = P[a] + dx, mz = P[a + 2] + dz; if (box && (mx < box[0] || mz < box[1] || mx > box[2] || mz > box[3])) continue; if (lo > 3.2 || lo > base(mx, mz) + over) continue; T.push(a, b, c); for (const q of [a, b, c]) { x0 = Math.min(x0, P[q] + dx); x1 = Math.max(x1, P[q] + dx); z0 = Math.min(z0, P[q + 2] + dz); z1 = Math.max(z1, P[q + 2] + dz); } }
  if (!T.length) return null; x0 -= STEP * 2; z0 -= STEP * 2; const nx = Math.ceil((x1 - x0) / STEP) + 3, nz = Math.ceil((z1 - z0) / STEP) + 3, h = new Float32Array(nx * nz).fill(GAP);
  const put = (i, j, y) => { const k = j * nx + i; if (y > h[k]) h[k] = y; };
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]], ax = (P[a] + dx - x0) / STEP, az = (P[a + 2] + dz - z0) / STEP, bx = (P[b] + dx - x0) / STEP, bz = (P[b + 2] + dz - z0) / STEP, cx = (P[c] + dx - x0) / STEP, cz = (P[c + 2] + dz - z0) / STEP, det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue;
    for (let j = Math.ceil(Math.min(az, bz, cz)); j <= Math.max(az, bz, cz); j++) for (let i = Math.ceil(Math.min(ax, bx, cx)); i <= Math.max(ax, bx, cx); i++) { const u = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / det, v = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / det, w = 1 - u - v; if (u < -0.001 || v < -0.001 || w < -0.001) continue; put(i, j, u * P[a + 1] + v * P[b + 1] + w * P[c + 1]); }
  }
  // (a thing lower than the floor it runs through is no obstacle)
  let n = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (h[k] === GAP) continue; const g = base(x0 + i * STEP, z0 + j * STEP); if (h[k] <= g + 0.02) h[k] = GAP; else n++; }
  const f = { x0, z0, nx, nz, h, base }; fields.push(f); return n;
}
// the top of the roots there, or null where there are none
export function rootTop(x, z) {
  let best = null;
  for (const f of fields) {
    const u = (x - f.x0) / STEP, v = (z - f.z0) / STEP, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= f.nx - 1 || j >= f.nz - 1) continue;
    const k = j * f.nx + i, a = f.h[k], b = f.h[k + 1], c = f.h[k + f.nx], d = f.h[k + f.nx + 1]; if (a === GAP && b === GAP && c === GAP && d === GAP) continue;
    const g = f.base(x, z), s = u - i, t = v - j, q = (w) => (w === GAP ? g : w), y = (q(a) * (1 - s) + q(b) * s) * (1 - t) + (q(c) * (1 - s) + q(d) * s) * t; if (y > g + 0.01 && (best == null || y > best)) best = y;
  }
  return best;
}
const RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), GIRTH = 0.2; export const UP = 0.62; // (as high as a leg can be swung over a root)
// does wood stand in the way of somebody whose feet are at (x, y, z)? → how far it is over their step, and the way out of it
export function rootWall(x, y, z, out = {}) {
  let n = 0, nx = 0, nz = 0, top = 0; const c = rootTop(x, z); if (c != null && c > y + UP) { n++; top = c - y; }
  for (const [dx, dz] of RING) { const h = rootTop(x + dx * GIRTH, z + dz * GIRTH); if (h != null && h > y + UP) { n++; nx -= dx; nz -= dz; top = Math.max(top, h - y); } }
  if (!n) return null; const l = Math.hypot(nx, nz); out.x = l > 0.01 ? nx / l : 0; out.z = l > 0.01 ? nz / l : 0; out.n = n; out.top = top; return out;
}
const _a = {}, _b = {};
// p: where the feet would be, from: where they were; slides p along the wood. → was there any
export function keepOff(p, v, from) {
  const w = rootWall(p.x, p.y, p.z, _a); if (!w) return false; const was = rootWall(from.x, from.y, from.z, _b);
  if (was) { if (w.n < was.n) return true; p.x = from.x + was.x * 0.035; p.z = from.z + was.z * 0.035; v.x *= 0.6; v.z *= 0.6; return true; } // (in it already, from above or by a landing: eased out)
  const nx = w.x, nz = w.z, mx = p.x - from.x, mz = p.z - from.z, d = Math.min(0, mx * nx + mz * nz), sx = from.x + mx - nx * d, sz = from.z + mz - nz * d;
  if (!rootWall(sx, p.y, sz, _b)) { p.x = sx; p.z = sz; } else if (!rootWall(p.x, p.y, from.z, _b)) p.z = from.z; else if (!rootWall(from.x, p.y, p.z, _b)) p.x = from.x; else { p.x = from.x; p.z = from.z; }
  const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; } return true;
}
