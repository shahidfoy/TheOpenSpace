// OHASHI JUNCTION'S SHELL in plan (render/osm/ohashi.js draws it, osmWorker.js ends the ramps at it): its outer and its
// inner outline, x east, z south, round MID; N points a turn. The ramps that come in are tunnels in it, and the map has
// each tunnel begin well inside: drawn as mapped, their mouths stood in the hollow of the building under its roof.
const OUT = [102, 30, 114, 46, 128, 71, 133, 86, 134, 100, 133, 113, 130, 122, 126, 131, 119, 139, 111, 146, 101, 153, 88, 158, 75, 159, 60, 157, 48, 153, 38, 149, 26, 140, -2, 115, -15, 101, -22, 87, -27, 74, -27, 58, -25, 43, -19, 28, -9, 14, 8, 3, 22, 0, 44, -1, 74, 9];
const INN = [18, 28, 7, 35, -1, 46, -4, 58, -2, 71, 1, 86, 7, 98, 15, 108, 27, 119, 38, 126, 62, 134, 74, 135, 86, 133, 95, 128, 102, 121, 106, 114, 109, 105, 109, 97, 107, 85, 103, 71, 96, 58, 85, 45, 75, 34, 61, 28, 47, 24, 34, 24];
const MID = [53, 79];
export const OHASHI_N = 108, OHASHI_AT = [35.650988, 139.687586];

// how far out an outline is from the middle, at angle a
function reach(P, a) {
  const c = Math.cos(a), s = Math.sin(a); let best = 0;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ax = P[j] - MID[0], az = P[j + 1] - MID[1], ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], d = c * ez - s * ex;
    if (Math.abs(d) < 1e-9) continue;
    const u = (ax * ez - az * ex) / d, t = (ax * s - az * c) / d;
    if (u > 0 && t >= -1e-6 && t <= 1 + 1e-6) best = Math.max(best, u);
  }
  return best;
}
const smooth = (P) => { const N = OHASHI_N; let r = Array.from({ length: N }, (_, i) => reach(P, (i / N) * Math.PI * 2)); for (let k = 0; k < 2; k++) r = r.map((v, i) => (r[(i + N - 1) % N] + 2 * v + r[(i + 1) % N]) / 4); return r; };
export const shellOut = () => smooth(OUT), shellIn = () => smooth(INN);

// THE RAMPS END AT ITS OUTER FACE. feats, tunnels: a tile's roads and its tunnels [props, spec, lines] in map units of k
// metres; X, Z: the shell's middle in the tile. Each highway ramp that runs into a tunnel inside the shell is cut off
// where its side first comes to the wall, less the length of a mouth, and the rest is handed to the tunnels.
// → for each new end the way on from it, until all of it is behind the wall: [x, z] ... in metres
export function endAtShell(feats, tunnels, k, X, Z, width, ends) {
  const ro = shellOut(), key = (q) => Math.round(q.x) + ',' + Math.round(q.y), T = new Set(), runs = [];
  // metres from the wall, past it: + inside
  const deep = (x, z) => { const a = ((Math.atan2(z - Z, x - X) / (Math.PI * 2)) * OHASHI_N + OHASHI_N) % OHASHI_N, i = Math.floor(a), u = a - i; return ro[i] * (1 - u) + ro[(i + 1) % OHASHI_N] * u - Math.hypot(x - X, z - Z); };
  for (const [, , geom] of tunnels) for (const l of geom) for (const q of [l[0], l[l.length - 1]]) T.add(key(q));
  const lines = feats.flatMap((F) => (F[0].class === 'motorway' ? F[2].map((l) => ({ F, l })) : [])), gone = new Set(), done = [];
  for (const A of lines) for (const e of [0, 1]) {
    const q0 = A.l[e ? A.l.length - 1 : 0];
    if (gone.has(A.l) || !T.has(key(q0)) || deep(q0.x * k, q0.y * k) < 4) continue;
    // from there back outward, over the pieces it is mapped in
    const way = [], own = [], back = new Map(); let L = A.l, at = q0;
    for (let n = 0; n < 4; n++) {
      const P = key(L[0]) === key(at) ? L : L.slice().reverse(); back.set(L, P !== L); P.forEach((q, i) => { if (i || !n) { way.push(q); own.push(L); } });
      at = P[P.length - 1];
      const on = lines.filter((B) => B.l !== L && (key(B.l[0]) === key(at) || key(B.l[B.l.length - 1]) === key(at)));
      if (on.length !== 1 || deep(at.x * k, at.y * k) < -40) break;
      L = on[0].l;
    }
    const w = width(A.F) + 1.45, S = []; // points every half metre: x, z, piece, along
    for (let i = 0; i + 1 < way.length; i++) { const a = way[i], b = way[i + 1], m = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) * k) / 0.5)); for (let j = 0; j < m; j++) { const u = j / m; S.push([(a.x + (b.x - a.x) * u) * k, (a.y + (b.y - a.y) * u) * k, i]); } }
    const side = (i, c) => { const a = S[Math.max(0, i - 4)], b = S[Math.min(S.length - 1, i + 4)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return deep(S[i][0] - ((b[1] - a[1]) / l) * c, S[i][1] + ((b[0] - a[0]) / l) * c); };
    let c = 0, far = 0; for (let i = 0; i < S.length && i < far + 8; i++) if (Math.max(side(i, w), side(i, -w)) > 0) far = i;
    c = Math.min(S.length - 20, far + 7);
    if (c < 8) continue;
    let b = c; while (b > 0 && Math.min(side(b, w), side(b, -w)) < 1.2) b--;
    done.push({ way, own, back, S, c, b, A, w });
  }
  // (two that come in side by side: neither's covered way may stand in the other's mouth)
  for (const D of done) for (let n = 0; n < 60 && D.c < D.S.length - 40; n++, D.c++) {
    if (!done.some((O) => { if (O === D) return false; for (let i = D.c - 6; i < D.c + 18; i += 3) for (let j = 0; j <= O.c; j += 3) if (Math.hypot(D.S[i][0] - O.S[j][0], D.S[i][1] - O.S[j][1]) < D.w + O.w + 0.4) return true; return false; })) break;
  }
  for (const { way, own, back, S, c, b, A } of done) {
    const [x, z, i] = S[c], end = { x: x / k, y: z / k }, last = own[i + 1], cutOff = own.slice(0, i + 1);
    for (const L of new Set(own)) if (L !== last && cutOff.includes(L)) gone.add(L);
    // (the piece it is cut in: kept from there on out)
    const keep = [end, ...way.filter((_, j) => j > i && own[j] === last)]; if (back.get(last)) keep.reverse();
    last.splice(0, last.length, ...keep);
    tunnels.push([{ ...A.F[0], brunnel: 'tunnel', layer: 1 }, A.F[1], [[end, ...way.slice(0, i + 1).reverse()]]]);
    runs.push([]); for (let j = c; j >= Math.max(0, b - 4); j -= 4) runs[runs.length - 1].push([S[j][0], S[j][1]]);
    ends?.(end);
  }
  for (const F of feats) if (F[2].some((l) => gone.has(l))) F[2] = F[2].filter((l) => !gone.has(l));
  return runs;
}
