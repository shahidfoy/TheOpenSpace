// AN OPENING IN A VIADUCT'S DECK, where the stair from the end of a narrow island goes down between its two tracks
// (stationStairs.js): the slab runs from track to track, and the stair was buried in it. The stair is planned once the
// tile stands (railways.js), so the opening is kept with the tile and the tile built once more with it: cut out of the
// deck as it is drawn, and of the surface feet rest on, which is the same triangles (osmLayer.js).
const SLAB = 1.6, HEAD = 2.3, SIDE = 0.14; // m: the deck and what hangs under it; headroom on the stair; beside it

// the opening for a flight { P, y, hw } whose top is PLAT over the rails: { q: its corners, lo, hi: the heights it cuts }
export function openingOf(F, PLAT) {
  const deck = F.y[0] - PLAT - 0.2, a = F.P[0], b = F.P.at(-1), L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, w = F.hw + SIDE;
  const k = F.y.findIndex((y) => y + HEAD < deck - SLAB), e = Math.min(L, k < 0 ? L : F.P[k].s), at = (s, o) => [a.x + ux * s - uz * o, a.z + uz * s + ux * o];
  return { q: [at(0, -w), at(e, -w), at(e, w), at(0, w)], lo: deck - SLAB - 0.4, hi: deck + 0.7 };
}
// is it the opening the tile was built with?
export const sameOpenings = (A, B) => (A?.length || 0) === (B?.length || 0) && (A || []).every((o, i) => Math.abs(o.lo - B[i].lo) < 0.3 && o.q.every((c, k) => Math.hypot(c[0] - B[i].q[k][0], c[1] - B[i].q[k][1]) < 0.3));

// attrs: { name: { array, itemSize } }, position among them; index. The triangles that reach into an opening are cut
// along its sides and what is inside left out. from: triangles from there on are of the second group
// → null (nothing to cut), or { attrs: { name: array }, index, from }
export function cutDeck(attrs, index, openings, from = 0) {
  const P = attrs.position.array, names = Object.keys(attrs), n0 = P.length / 3, add = Object.fromEntries(names.map((k) => [k, []])), out = [[], []];
  const B = openings.map(({ q, lo, hi }) => {
    const mx = (q[0][0] + q[2][0]) / 2, mz = (q[0][1] + q[2][1]) / 2;
    const side = q.map((a, i) => { const b = q[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if ((mx - a[0]) * nx + (mz - a[1]) * nz < 0) { nx = -nx; nz = -nz; } return [nx, nz, -(a[0] * nx + a[1] * nz)]; });
    return { side, lo, hi, x0: Math.min(...q.map((c) => c[0])), x1: Math.max(...q.map((c) => c[0])), z0: Math.min(...q.map((c) => c[1])), z1: Math.max(...q.map((c) => c[1])) };
  });
  const gone = []; // (in order)
  // (which 32 m squares have an opening at all: a tile has some hundred thousand triangles, and a tunnel's way down is in many pieces)
  const C = 32, cells = new Map();
  for (const o of B) for (let i = Math.floor(o.x0 / C); i <= Math.floor(o.x1 / C); i++) for (let j = Math.floor(o.z0 / C); j <= Math.floor(o.z1 / C); j++) { const c = i * 65536 + j, l = cells.get(c); if (l) l.push(o); else cells.set(c, [o]); }
  const round = (x0, x1, z0, z1) => { let l = null; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const c = cells.get(i * 65536 + j); if (c) l = l ? l.concat(c.filter((o) => !l.includes(o))) : c; } return l; };
  let A0 = Infinity, A1 = -Infinity, A2 = Infinity, A3 = -Infinity; for (const o of B) { A0 = Math.min(A0, o.x0); A1 = Math.max(A1, o.x1); A2 = Math.min(A2, o.z0); A3 = Math.max(A3, o.z1); } // (all of them)
  // (a corner: where it is, and how much of each of the triangle's three)
  const split = (poly, [nx, nz, d]) => {
    const v = poly.map((c) => c.x * nx + c.z * nz + d), a = [], b = [];
    if (v.every((h) => h > -1e-3)) return [poly, null];
    if (v.every((h) => h < 1e-3)) return [null, poly];
    poly.forEach((c, i) => { const j = (i + 1) % poly.length, e = poly[j]; if (v[i] >= 0) a.push(c); if (v[i] <= 0) b.push(c); if (v[i] * v[j] < 0) { const k = v[i] / (v[i] - v[j]), m = { x: c.x + (e.x - c.x) * k, z: c.z + (e.z - c.z) * k, w: c.w.map((q, u) => q + (e.w[u] - q) * k) }; a.push(m); b.push(m); } });
    return [a.length > 2 ? a : null, b.length > 2 ? b : null];
  };
  const put = (T, poly, g) => {
    const s = n0 + add.position.length / 3;
    for (const c of poly) for (const k of names) { const { array: A, itemSize: m } = attrs[k]; for (let e = 0; e < m; e++) add[k].push(k === 'aKind' ? A[T[0] * m + e] : T.reduce((h, v, u) => h + A[v * m + e] * c.w[u], 0)); }
    for (let i = 1; i + 1 < poly.length; i++) out[g].push(s, s + i, s + i + 1);
  };
  for (let t = 0; t < index.length; t += 3) {
    const p = index[t] * 3, q = index[t + 1] * 3, r = index[t + 2] * 3, x0 = Math.min(P[p], P[q], P[r]), x1 = Math.max(P[p], P[q], P[r]); if (x1 < A0 || x0 > A1) continue;
    const z0 = Math.min(P[p + 2], P[q + 2], P[r + 2]), z1 = Math.max(P[p + 2], P[q + 2], P[r + 2]); if (z1 < A2 || z0 > A3) continue;
    const some = round(x0, x1, z0, z1); if (!some) continue;
    let any = false; for (const o of some) if (x1 > o.x0 && x0 < o.x1 && z1 > o.z0 && z0 < o.z1) { any = true; break; }
    if (!any) continue;
    const T = [index[t], index[t + 1], index[t + 2]], X = T.map((v) => P[v * 3]), Y = T.map((v) => P[v * 3 + 1]), Z = T.map((v) => P[v * 3 + 2]);
    const near = some.filter((o) => Math.max(...X) > o.x0 && Math.min(...X) < o.x1 && Math.max(...Z) > o.z0 && Math.min(...Z) < o.z1 && Math.min(...Y) > o.lo && Math.max(...Y) < o.hi);
    if (!near.length) continue;
    let left = [T.map((v, i) => ({ x: X[i], z: Z[i], w: [0, 1, 2].map((k) => +(k === i)) }))], cut = false;
    for (const o of near) {
      const next = [];
      for (const poly of left) {
        let q = poly; const keep = [];
        for (const p of o.side) { const [a, b] = split(q, p); if (b) keep.push(b); q = a; if (!q) break; }
        if (q) { cut = true; next.push(...keep); } else next.push(poly);
      }
      left = next;
    }
    if (cut) { gone.push(t); for (const poly of left) put(T, poly, t < from ? 0 : 1); }
  }
  if (!gone.length) return null;
  const I = new Uint32Array(index.length - gone.length * 3 + out[0].length + out[1].length); let at = 0, mid = 0, g = 0;
  const run = (a, b) => { if (b > a) { I.set(index.subarray(a, b), at); at += b - a; } };
  const copy = (a, b) => { for (; g < gone.length && gone[g] < b; g++) { run(a, gone[g]); a = gone[g] + 3; } run(a, b); }; // (stretch by stretch)
  copy(0, from); I.set(out[0], at); mid = at += out[0].length; copy(from, index.length); I.set(out[1], at);
  return { index: I, from: mid, attrs: Object.fromEntries(names.map((k) => { const A = attrs[k].array, W = new A.constructor(A.length + add[k].length); W.set(A); W.set(add[k], A.length); return [k, W]; })) };
}
