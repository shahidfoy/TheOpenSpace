// What a street tile (osmLayer.js) keeps in memory once it is drawn, and when it gets its railway.

// how near (m) a tile's edge is when its railway is built, going v m/s, agl m up, riding a train or not
export const railReach = (v, agl, riding) => Math.max(agl > 600 ? 3200 : 1400, (riding ? 2600 : 1400) + 30 * Math.min(120, v));

// the roofs of a tile's buildings alone, with the points only they use
export function roofsOf(P, b) {
  const I = b.idx.subarray(b.wallCount), at = new Int32Array(P.length / 3).fill(-1), idx = new Uint32Array(I.length);
  let n = 0;
  for (let i = 0; i < I.length; i++) { const v = I[i]; if (at[v] < 0) at[v] = n++; idx[i] = at[v]; }
  const pos = new Float32Array(n * 3), bid = b.count < 65536 ? new Uint16Array(n) : new Uint32Array(n);
  for (let v = 0; v < at.length; v++) { const w = at[v]; if (w < 0) continue; pos[w * 3] = P[v * 3]; pos[w * 3 + 1] = P[v * 3 + 1]; pos[w * 3 + 2] = P[v * 3 + 2]; bid[w] = b.bid[v]; }
  return { pos, idx, bid };
}
