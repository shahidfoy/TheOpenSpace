// CLEANING ELEVATION DATA (earthView.js tileGround says why). Both work in place on an M x M grid, a window cut short
// only at the grid's edge, and cost the same however wide the window: a new pixel in, an old one out. (Looking at the
// whole window for each pixel took 100 ms a tile, and crossing into new ground does several one after the other: a
// freeze of half a second.)

// the lowest (sign 1) or highest (sign -1) within r along each row (dx) or column of src, into dst
function extreme(src, dst, M, r, sign, rows) {
  const W = 2 * r + 1, n = M + 2 * r, v = new Float32Array(n).fill(Infinity), fwd = new Float32Array(n), back = new Float32Array(n);
  const step = rows ? 1 : M, line = rows ? M : 1;
  for (let l = 0; l < M; l++) {
    const o = l * line;
    for (let i = 0; i < M; i++) v[i + r] = sign * src[o + i * step];
    // van Herk: the lowest so far from the start of each block of W, and to its end; any window is the two of them
    for (let i = 0; i < n; i++) fwd[i] = i % W === 0 ? v[i] : Math.min(fwd[i - 1], v[i]);
    for (let i = n - 1; i >= 0; i--) back[i] = i === n - 1 || i % W === W - 1 ? v[i] : Math.min(back[i + 1], v[i]);
    for (let i = 0; i < M; i++) dst[o + i * step] = sign * Math.min(back[i], fwd[i + W - 1]);
  }
}
// a grey-scale opening: the lowest within r, then the highest of those
export function dropTowers(H, M, r) {
  if (!(r >= 1)) return;
  const tmp = new Float32Array(M * M);
  extreme(H, tmp, M, r, 1, true); extreme(tmp, H, M, r, 1, false); // erode
  extreme(H, tmp, M, r, -1, true); extreme(tmp, H, M, r, -1, false); // dilate
}

function box(src, dst, M, r, rows) {
  const step = rows ? 1 : M, line = rows ? M : 1;
  for (let l = 0; l < M; l++) {
    const o = l * line;
    let s = 0, n = 0;
    for (let i = 0; i < Math.min(r, M); i++) { s += src[o + i * step]; n++; }
    for (let i = 0; i < M; i++) {
      if (i + r < M) { s += src[o + (i + r) * step]; n++; }
      if (i - r - 1 >= 0) { s -= src[o + (i - r - 1) * step]; n--; }
      dst[o + i * step] = s / n;
    }
  }
}
// two passes of a box blur
export function smoothSteps(H, M, r) {
  if (!(r >= 1)) return;
  const tmp = new Float32Array(M * M);
  for (let p = 0; p < 2; p++) { box(H, tmp, M, r, true); box(tmp, H, M, r, false); }
}
