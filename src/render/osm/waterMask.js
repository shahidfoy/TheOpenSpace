// The street tile's water mask (made in osmWorker.js waterMask), read by the worker and the layer alike.
export const WM = 256; // (cells along a tile's side)
// is there water at (u, v) (0..1 over the tile): the mask read between its cells, 6 m or so each, as the water is drawn
export function wetAt(M, u, v) {
  if (!M || u < 0 || v < 0 || u > 1 || v > 1) return false;
  const c = (q) => Math.max(0, Math.min(WM - 1.001, q * WM - 0.5)), x = c(u), y = c(v), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = (j * WM + i) * 4;
  return (M[k] * (1 - a) + M[k + 4] * a) * (1 - b) + (M[k + WM * 4] * (1 - a) + M[k + WM * 4 + 4] * a) * b > 127;
}
