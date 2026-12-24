// THE LIE OF THE WATER, worked out off the main thread for the 5 x 5 street tiles round you (earthWater.js compose):
//   - how far each cell is from the shore, over all the tiles at once (each tile's own raster can't see a shore just
//     over its edge)
//   - which way the shore lies (the surf rolls that way)
//   - how open it is to the swell, and how far the wind has blown over water to get there: calm docks and lees,
//     rough open coasts
// in:  { seq, W, mask (RGBA: cover, shore, kind), known, side, cell (m), swell: [x, z], wind: [x, z], fmax }
//   - the line of the shore itself, for the banks and quay walls (earthWater.js Banks)
// out: { seq, mask (its G rewritten), field (F x F RGBA: direction to the shore x, z; root of the wind's fetch; swell),
//   shore (per piece of shoreline: x0, z0, x1, z1 in tiles from the corner, water on its left; the way to the water at each end x, z, x, z) }

import { FIELD as F, smooth } from './seaState.js';

const INF = 1e12;

// exact squared distance transform, one line (Felzenszwalb & Huttenlocher)
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
}
function blur(A, n, times) {
  const B = new Float32Array(A.length);
  for (let t = 0; t < times; t++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i; B[c] = (A[c - (i > 0)] + 2 * A[c] + A[c + (i < n - 1)]) / 4; }
    for (let j = 0; j < n; j++) { const u = j > 0 ? n : 0, d = j < n - 1 ? n : 0; for (let i = 0; i < n; i++) { const c = j * n + i; A[c] = (B[c - u] + 2 * B[c] + B[c + d]) / 4; } }
  }
}

// how far the open water runs upwind of every cell (m), for waves travelling toward (ux, uz): one sweep down the wind,
// each cell taking its upwind neighbours' stretch and adding its own
function fetchFrom(wet, edge, n, cell, ux, uz, out) {
  const major = Math.abs(ux) > Math.abs(uz), m = major ? ux : uz, o = (major ? uz : ux) / Math.abs(m), step = m > 0 ? 1 : -1;
  const len = cell * Math.hypot(1, o);
  for (let q = 0; q < n; q++) {
    const a = step > 0 ? q : n - 1 - q, pa = a - step;
    for (let b = 0; b < n; b++) {
      const c = major ? b * n + a : a * n + b, w = wet[c];
      if (w <= 0) { out[c] = 0; continue; }
      const pb = b - o, b0 = Math.floor(pb), t = pb - b0;
      let up;
      if (pa < 0 || pa >= n || b0 < 0 || b0 + 1 >= n) up = edge[c]; // off the map: the open sea, or more of a lake
      else {
        const i0 = major ? b0 * n + pa : pa * n + b0, i1 = major ? (b0 + 1) * n + pa : pa * n + b0 + 1;
        up = out[i0] * (1 - t) + out[i1] * t;
      }
      out[c] = w * (up + len);
    }
  }
  return out;
}

// the shoreline, where the cover crosses one half (as the water is cut on screen), cell by cell (marching squares)
function shoreline(mask, n, wm) {
  const out = [], C = (i, j) => mask[(j * n + i) * 4] - 127.5, K = (i, j) => mask[(j * n + i) * 4 + 3];
  const P = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = C(i, j), b = C(i + 1, j), d = C(i, j + 1), c = C(i + 1, j + 1);
    if ((a > 0) === (b > 0) && (b > 0) === (c > 0) && (c > 0) === (d > 0)) continue;
    if (!K(i, j) || !K(i + 1, j) || !K(i, j + 1) || !K(i + 1, j + 1)) continue; // (the edge of what has loaded is no shore)
    P.length = 0;
    if ((a > 0) !== (b > 0)) P.push(a / (a - b), 0);
    if ((b > 0) !== (c > 0)) P.push(1, b / (b - c));
    if ((d > 0) !== (c > 0)) P.push(d / (d - c), 1);
    if ((a > 0) !== (d > 0)) P.push(0, a / (a - d));
    let gx = b + c - a - d, gz = d + c - a - b; const g = Math.hypot(gx, gz) || 1; gx /= g; gz /= g;
    for (let q = 0; q + 3 < P.length; q += 4) {
      const f = (v, o) => (o + 0.5 + v) / wm;
      out.push(f(P[q], i), f(P[q + 1], j), f(P[q + 2], i), f(P[q + 3], j), gx, gz);
    }
  }
  // each end faces the mean way of the pieces that meet there, so that they join up however the bank leans
  const ends = new Map(), key = (x, z) => Math.round(x * wm * 512) * 4194304 + Math.round(z * wm * 512);
  const add = (x, z, nx, nz) => { const k = key(x, z), e = ends.get(k); if (e) { e[0] += nx; e[1] += nz; } else ends.set(k, [nx, nz]); };
  for (let q = 0; q < out.length; q += 6) { add(out[q], out[q + 1], out[q + 4], out[q + 5]); add(out[q + 2], out[q + 3], out[q + 4], out[q + 5]); }
  for (const e of ends.values()) { const l = Math.hypot(e[0], e[1]) || 1; e[0] /= l; e[1] /= l; }
  const S = new Float32Array((out.length / 6) * 8);
  for (let q = 0, o = 0; q < out.length; q += 6, o += 8) {
    const a = ends.get(key(out[q], out[q + 1])), b = ends.get(key(out[q + 2], out[q + 3]));
    S.set([out[q], out[q + 1], out[q + 2], out[q + 3], a[0], a[1], b[0], b[1]], o);
  }
  return S;
}

self.onmessage = (e) => {
  const { seq, W, mask, known, side, cell, swell, wind, fmax } = e.data;
  // ---- the distance to the shore, seam-free
  const n = W, D = new Float32Array(n * n), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const wm = W / side;
  for (let j = 0; j < n; j++) { const kj = Math.floor(j / wm) * side; for (let i = 0; i < n; i++) D[j * n + i] = mask[(j * n + i) * 4] < 128 && known[kj + Math.floor(i / wm)] ? 0 : INF; } // (tiles not here yet are no shore)
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) f[j] = D[j * n + i]; edt1(f, n, d, v, z); for (let j = 0; j < n; j++) D[j * n + i] = d[j]; }
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) f[i] = D[j * n + i]; edt1(f, n, d, v, z); for (let i = 0; i < n; i++) D[j * n + i] = Math.min(400, Math.max(0, Math.sqrt(d[i]) - 0.5) * cell); }
  // (the shoreline runs between cells: smoothed, so the surf follows a curve and not the raster's steps)
  blur(D, n, 2);
  for (let c = 0; c < n * n; c++) mask[c * 4 + 1] = Math.min(255, Math.round(D[c] * 2));

  // ---- on a coarser grid: the way to the shore, and the shelter
  const K = W / F, S = new Float32Array(F * F), wet = new Float32Array(F * F), edge = new Float32Array(F * F), out = new Uint8Array(F * F * 4);
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    let s = 0, cv = 0, kind = 0;
    for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) { const c = (j * K + b) * n + i * K + a; s += D[c]; cv += mask[c * 4]; kind = Math.max(kind, mask[c * 4 + 2]); }
    const c = j * F + i, here = known[Math.floor((j / F) * side) * side + Math.floor((i / F) * side)];
    S[c] = s / (K * K);
    wet[c] = here ? smooth(0.25, 0.75, cv / (K * K * 255)) : 1;
    edge[c] = !here || kind > 210 ? fmax * 1.25 : fmax * 0.5;
  }
  blur(S, F, 5);
  const cf = cell * K, acc = new Float32Array(F * F), tmp = new Float32Array(F * F);
  // the swell bends round headlands and spreads: the open water over a fan of directions
  const fan = [[-0.95, 0.14], [-0.45, 0.22], [0, 0.28], [0.45, 0.22], [0.95, 0.14]];
  for (const [a, w] of fan) {
    const c = Math.cos(a), s = Math.sin(a);
    fetchFrom(wet, edge, F, cf, swell[0] * c - swell[1] * s, swell[0] * s + swell[1] * c, tmp);
    for (let q = 0; q < F * F; q++) acc[q] += w * smooth(300, 4500, tmp[q]);
  }
  fetchFrom(wet, edge, F, cf, wind[0], wind[1], tmp);
  // (reaching a cell or two into the land, so the shoreline between two cells reads the water's own)
  blur(acc, F, 1);
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const c = j * F + i, l = i > 0 ? c - 1 : c, r = i < F - 1 ? c + 1 : c, u = j > 0 ? c - F : c, b = j < F - 1 ? c + F : c;
    let gx = -(S[r] - S[l]) / (2 * cf), gz = -(S[b] - S[u]) / (2 * cf); // downhill: toward the shore
    const g = Math.hypot(gx, gz), k = smooth(0.12, 0.45, g) / Math.max(1e-6, g);
    out[c * 4] = Math.round((gx * k * 0.5 + 0.5) * 255); out[c * 4 + 1] = Math.round((gz * k * 0.5 + 0.5) * 255);
    const near = (A) => (wet[c] > 0.5 ? A[c] : Math.max(A[c], A[l], A[r], A[u], A[b]));
    out[c * 4 + 2] = Math.round(Math.sqrt(Math.min(1, near(tmp) / fmax)) * 255);
    out[c * 4 + 3] = Math.round(Math.min(1, near(acc)) * 255);
  }
  const shore = shoreline(mask, n, wm);
  self.postMessage({ seq, mask, field: out, shore }, [mask.buffer, out.buffer, shore.buffer]);
};
