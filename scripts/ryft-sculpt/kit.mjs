// THE SCULPTOR of the Ryfts. A body is a list of solids that know how far away they are (distance fields), melted into
// each other or laid hard on top; armour is the body itself, grown a little, inside a region. From that: a mesh with sharp
// edges where there are edges (dual contouring), thinned, with its shading baked and a weight on every bone.
import { MeshoptSimplifier } from 'meshoptimizer';
export const TAU = Math.PI * 2, { sin, cos, hypot, abs, min, max, sqrt, PI } = Math;
export const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const times = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0)), round = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i)), two = (f) => [f(1), f(-1)];
export const MAT = { flesh: 0, shell: 1, metal: 2, glow: 3, cloth: 4, paint: 5, bone: 6, eye: 7 };
const at = (L, t) => { if (!Array.isArray(L)) return L; if (L.length === 1) return L[0]; const x = clamp(t) * (L.length - 1), i = min(L.length - 2, Math.floor(x)); return mix(L[i], L[i + 1], x - i); };
export const turn = (v, [x = 0, y = 0, z = 0]) => { let [a, b, c] = v; [b, c] = [b * cos(x) - c * sin(x), b * sin(x) + c * cos(x)]; [a, c] = [a * cos(y) + c * sin(y), -a * sin(y) + c * cos(y)]; [a, b] = [a * cos(z) - b * sin(z), a * sin(z) + b * cos(z)]; return [a, b, c]; };
const spline = (P, n) => { if (P.length < 3) return times(n + 1, (_, t) => add(P[0], sub(P[1], P[0]), t)); const q = (i) => P[clamp(i, 0, P.length - 1)]; return times(n + 1, (_, t) => { const x = t * (P.length - 1), i = min(P.length - 2, Math.floor(x)), u = x - i, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); }); };

// ---- the solids. o: { m: material, b: bone (or a list, along it), k: how softly it melts into what is there, tip: how hot its end burns, cut: take it away instead, hard: moves with its bone alone }
const solid = (f, c, r, o = {}) => ({ f, c, r, m: MAT[o.m || 'flesh'], b: o.b, k: o.k || 0, cut: !!o.cut, hard: !!o.hard, tip: o.tip || 0, par: o.par });
// a thing drawn along a path: w across, h through, both may change on the way. shape: round | blade (a lozenge) | slab
let fine = 1e-3; export const grain = (v) => { fine = v; }; // (nothing drawn is ever thinner than this: a point finer than the mesh comes out ragged)
export function sweep(P, w, h = w, o = {}) {
  const least = o.fine ?? fine;
  const n = o.n || (P.length > 2 ? (P.length - 1) * 5 : 1), Q = spline(P, n), sh = o.shape || 'round', S = []; let R = 0; const C = Q.reduce((a, q) => add(a, q, 1 / Q.length), [0, 0, 0]);
  let up = o.up ? unit(o.up) : null; const T = Q.map((_, i) => unit(sub(Q[min(n, i + 1)], Q[max(0, i - 1)]))); if (!up) { up = abs(T[0][1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; }
  const F = T.map((t) => { let u = unit(sub(up, t.map((v) => v * dot(up, t)))); if (!o.up) up = u; return [unit(cross(u, t)), u]; });
  for (let i = 0; i < n; i++) { const a = Q[i], d = sub(Q[i + 1], a); S.push([...a, ...d, dot(d, d) || 1e-9]); } for (const [i, q] of Q.entries()) R = max(R, hypot(...sub(q, C)) + max(at(w, i / n), at(h, i / n)) * (sh === 'slab' ? 1.45 : 1.05));
  const where = (x, y, z) => { let bi = 0, bt = 0, bd = 1e9; for (let i = 0; i < n; i++) { const s = S[i], px = x - s[0], py = y - s[1], pz = z - s[2]; let t = (px * s[3] + py * s[4] + pz * s[5]) / s[6]; t = t < 0 ? 0 : t > 1 ? 1 : t; const a = px - s[3] * t, b = py - s[4] * t, c = pz - s[5] * t, d = a * a + b * b + c * c; if (d < bd) { bd = d; bi = i; bt = t; } } return [bi, bt]; };
  const f = (x, y, z) => {
    const [i, t] = where(x, y, z), s = S[i], A = F[i], B = F[i + 1], g = (i + t) / n, W = max(least, at(w, g)), H = max(least, at(h, g));
    const px = x - s[0] - s[3] * t, py = y - s[1] - s[4] * t, pz = z - s[2] - s[5] * t, j = 1 - t;
    const a = px * (A[0][0] * j + B[0][0] * t) + py * (A[0][1] * j + B[0][1] * t) + pz * (A[0][2] * j + B[0][2] * t), u = px * (A[1][0] * j + B[1][0] * t) + py * (A[1][1] * j + B[1][1] * t) + pz * (A[1][2] * j + B[1][2] * t);
    const r2 = px * px + py * py + pz * pz, e = (i === 0 && t === 0) || (i === n - 1 && t === 1) ? sqrt(max(0, r2 - a * a - u * u)) : 0;
    if (sh === 'slab') { const X = abs(a) - W, Y = abs(u) - H, c = (o.r || 0.25) * min(W, H), x1 = max(0, X + c), y1 = max(0, Y + c), q = hypot(x1, y1) + min(0, max(X, Y) + c) - c; return e > 1e-6 ? (q > 0 ? hypot(q, e) : e) : q; }
    const r = sqrt(a * a + u * u + e * e), q = sh === 'blade' ? abs(a) / W + abs(u) / H + e / W : sqrt((a / W) ** 2 + (u / H) ** 2 + (e / W) ** 2);
    if (sh === 'blade') { const c = min(0.5, least / H), e2 = min(0.5, least / W), d = q < 1 ? (q - 1) * min(W, H) * 0.7 : r * (1 - 1 / q); return max(d, abs(a) - W * (1 - c), abs(u) - H * (1 - e2)); } // (an edge has some thickness, or it comes out as a saw)
    return q < 1e-5 ? -min(W, H) : q < 1 ? (q - 1) * min(W, H) * 0.9 : r * (1 - 1 / q);
  };
  return solid(f, C, R, { ...o, par: (x, y, z) => { const [i, t] = where(x, y, z); return (i + t) / n; } });
}
export const blade = (P, w, h, o = {}) => sweep(P, w, h, { ...o, shape: 'blade' });
export const slab = (P, w, h, o = {}) => sweep(P, w, h, { ...o, shape: 'slab' });
const local = (c, rot) => { const X = turn([1, 0, 0], rot), Y = turn([0, 1, 0], rot), Z = turn([0, 0, 1], rot); return (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; return [x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]]; }; };
export function ball(c, r, o = {}) { const [a, b, d] = Array.isArray(r) ? r : [r, r, r], L = local(c, o.rot || []), s = min(a, b, d); return solid((x, y, z) => { const [p, q, t] = L(x, y, z), k = hypot(p / a, q / b, t / d); return k < 1e-6 ? -s : k < 1 ? (k - 1) * s : hypot(p, q, t) * (1 - 1 / k); }, c, max(a, b, d), o); }
// (taper: how much narrower the top is, in x and in z)
export function box(c, [a, b, d], o = {}) { const L = local(c, o.rot || []), r = o.r ?? min(a, b, d) * 0.12, [tx, tz] = o.taper || [0, 0]; return solid((x, y, z) => { const [p, q, t] = L(x, y, z), v = clamp(q / b * 0.5 + 0.5), X = abs(p) - a * (1 - tx * v) + r, Y = abs(q) - b + r, Z = abs(t) - d * (1 - tz * v) + r; return (hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(0, max(X, Y, Z)) - r) * 0.94; }, c, hypot(a, b, d), o); }
// a ring (or a piece of one: from, to in turns) about its own z. sq: square in section
export function ring(c, R, w, h = w, o = {}) { const L = local(c, o.rot || []), A = (o.from ?? 0) * TAU, B = (o.to ?? 1) * TAU, whole = B - A > TAU - 1e-3; return solid((x, y, z) => { let [p, q, t] = L(x, y, z), e = 0; if (!whole) { let g = Math.atan2(q, p) - A; g -= Math.floor(g / TAU) * TAU; if (g > B - A) { const near = g - (B - A) < TAU - g ? B : A, n = [cos(near) * R, sin(near) * R]; const along = abs(-(p - n[0]) * sin(near) + (q - n[1]) * cos(near)); const out = (p - n[0]) * cos(near) + (q - n[1]) * sin(near); const u = o.sq ? hypot(max(0, abs(out) - w), max(0, abs(t) - h)) : max(0, hypot(out, t) - w); return hypot(u, along); } } const a = hypot(p, q) - R; if (o.sq) { const X = abs(a) - w, Y = abs(t) - h; return hypot(max(X, 0), max(Y, 0)) + min(0, max(X, Y)); } const k = hypot(a / w, t / h), s = min(w, h); return k < 1e-6 ? -s : k < 1 ? (k - 1) * s : hypot(a, t) * (1 - 1 / k); }, c, R + hypot(w, h), o); }
// a disc or drum about its own z: r, half its thickness (r1: another radius at its far end)
export function drum(c, r, h, o = {}) { const L = local(c, o.rot || []), r1 = o.r1 ?? r, e = o.r ?? 0; return solid((x, y, z) => { const [p, q, t] = L(x, y, z), R = mix(r, r1, clamp(t / h * 0.5 + 0.5)), X = (hypot(p, q) - R) * (r1 === r ? 1 : 0.9) + e, Y = abs(t) - h + e; return hypot(max(X, 0), max(Y, 0)) + min(0, max(X, Y)) - e; }, c, hypot(max(r, r1), h), o); }
export const gear = (c, r, h, n, d, o = {}) => { const L = local(c, o.rot || []), hole = o.hole || 0; return solid((x, y, z) => { const [p, q, t] = L(x, y, z), R = hypot(p, q), a = Math.atan2(q, p), k = abs(((a / TAU * n) % 1 + 1) % 1 - 0.5) * 2, out = r + d * clamp((0.62 - k) * 5); return max(max(R - out, hole - R) * 0.6, abs(t) - h); }, c, hypot(r + d, h), o); };
// armour: the body (a list of solids), grown by `by`, wherever the region reaches. It bends with what is under it
export const plate = (body, by, region, o = {}) => { region = [region].flat(9); const B = body.flat(9).filter((s) => !s.cut); const c = region.reduce((a, s) => add(a, s.c, 1 / region.length), [0, 0, 0]), r = max(...region.map((s) => hypot(...sub(s.c, c)) + s.r)); return solid((x, y, z) => { let q = 1e9; for (const s of region) q = min(q, s.f(x, y, z)); return q > 0.4 * r + by ? q : max(q, field(B, x, y, z) - by); }, c, r, { m: 'shell', ...o }); };
// a plate in a frame: metal round the edge of the region, the plate itself a little higher inside it
export const framed = (body, by, region, t, o = {}) => { region = [region].flat(9); return [plate(body, by * 0.9, region, { ...o, m: o.edge || 'metal' }), plate(body, by * 1.5, region.map((s) => ({ ...s, f: (x, y, z) => s.f(x, y, z) + t })), o)]; };
export const cut = (s, m = 'flesh', k = 0) => ({ ...s, cut: true, m: MAT[m], k });
// a solid (or a list of them) somewhere else: turned, made s times as big, put at `to`; o: what it is made of there
export const moved = (L, to, rot = [], s = 1, o = {}) => [L].flat(9).filter(Boolean).map((q) => { const X = turn([1, 0, 0], rot), Y = turn([0, 1, 0], rot), Z = turn([0, 0, 1], rot), back = (x, y, z) => { x = (x - to[0]) / s; y = (y - to[1]) / s; z = (z - to[2]) / s; return [x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]]; }; return { ...q, ...o, c: add(to, turn(q.c, rot), 1).map((v, i) => to[i] + (v - to[i]) * s), r: q.r * s, k: q.k * s, f: (x, y, z) => q.f(...back(x, y, z)) * s, par: q.par && ((x, y, z) => q.par(...back(x, y, z))) }; });
// all of a list inside another solid
export const inside = (s, r) => ({ ...s, f: (x, y, z) => max(s.f(x, y, z), r.f(x, y, z)) });
export const without = (s, r) => ({ ...s, f: (x, y, z) => max(s.f(x, y, z), -r.f(x, y, z)) });
const smin = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export function field(L, x, y, z) { let d = 1e9; for (let i = 0; i < L.length; i++) { const s = L[i], a = x - s.c[0], b = y - s.c[1], c = z - s.c[2], lo = sqrt(a * a + b * b + c * c) - s.r; if (s.cut) { if (lo > s.k) continue; d = -smin(-d, s.f(x, y, z), s.k); } else if (lo < d + s.k) d = smin(d, s.f(x, y, z), s.k); } return d; }
const owner = (L, x, y, z) => { let d = 1e9, o = null; for (const s of L) { const v = s.f(x, y, z); if (s.cut) { if (-v > d) { d = -v; o = s; } } else { if (v < d) o = s; d = smin(d, v, s.k); } } return o; };

// ---- out of the field, a mesh. cell: how fine; tris: how many are left of it
function contour(L, cell) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const s of L) if (!s.cut) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], s.c[k] - s.r - cell * 2); hi[k] = max(hi[k], s.c[k] + s.r + cell * 2); }
  const N = 8, n = lo.map((v, k) => Math.ceil((hi[k] - v) / cell / N)), half = N * cell * 0.5 * sqrt(3), V = new Float64Array((N + 1) ** 3), ids = new Map(), pos = [], quads = [], W = [n[0] * N + 1, n[1] * N + 1], key = (i, j, k) => i + W[0] * (j + W[1] * k), EPS = cell * 0.05;
  for (let bz = 0; bz < n[2]; bz++) for (let by = 0; by < n[1]; by++) for (let bx = 0; bx < n[0]; bx++) {
    const ox = lo[0] + bx * N * cell, oy = lo[1] + by * N * cell, oz = lo[2] + bz * N * cell, cx = ox + N * cell / 2, cy = oy + N * cell / 2, cz = oz + N * cell / 2;
    const near = L.filter((s) => hypot(cx - s.c[0], cy - s.c[1], cz - s.c[2]) < s.r + half + s.k); if (!near.some((s) => !s.cut) || abs(field(near, cx, cy, cz)) > half * 1.8) continue;
    const fv = near.map((s) => s.f(cx, cy, cz)), m = min(...near.map((s, i) => (s.cut ? 1e9 : fv[i]))), A = near.filter((s, i) => (s.cut ? fv[i] < half * 1.8 + s.k : fv[i] < m + half * 3.4 + s.k)), F = (x, y, z) => field(A, x, y, z);
    for (let k = 0, q = 0; k <= N; k++) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) V[q++] = F(ox + i * cell, oy + j * cell, oz + k * cell);
    const M = N + 1, v = (i, j, k) => V[i + M * (j + M * k)];
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const I = bx * N + i, J = by * N + j, K = bz * N + k, X = []; let s = 0; for (let c = 0; c < 8; c++) if (v(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)) < 0) s |= 1 << c; if (s === 0 || s === 255) continue;
      for (let a = 0; a < 3; a++) for (let c = 0; c < 8; c++) { if (c >> a & 1) continue; const e = c | 1 << a; if ((s >> c & 1) === (s >> e & 1)) continue; const p = [ox + (i + (c & 1)) * cell, oy + (j + (c >> 1 & 1)) * cell, oz + (k + (c >> 2)) * cell]; let A0 = v(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)), t0 = 0, t1 = 1, B0 = v(i + (e & 1), j + (e >> 1 & 1), k + (e >> 2)), t = 0.5; for (let q = 0; q < 4; q++) { t = clamp(t0 + (t1 - t0) * A0 / (A0 - B0), t0 + (t1 - t0) * 0.04, t1 - (t1 - t0) * 0.04); const h = [...p]; h[a] += t * cell; const w = F(...h); if ((w < 0) === (A0 < 0)) { t0 = t; A0 = w; } else { t1 = t; B0 = w; } } p[a] += t * cell; const g = unit([F(p[0] + EPS, p[1], p[2]) - F(p[0] - EPS, p[1], p[2]), F(p[0], p[1] + EPS, p[2]) - F(p[0], p[1] - EPS, p[2]), F(p[0], p[1], p[2] + EPS) - F(p[0], p[1], p[2] - EPS)]); X.push([p, g]); }
      const mid = [0, 1, 2].map((q) => X.reduce((a, x) => a + x[0][q], 0) / X.length), P = [...mid]; for (let it = 0; it < 12; it++) { const g = [0, 0, 0]; for (const [p, nn] of X) { const d = dot(nn, sub(P, p)); for (let q = 0; q < 3; q++) g[q] -= nn[q] * d; } for (let q = 0; q < 3; q++) P[q] += g[q] / X.length * 1.4; }
      const c0 = [ox + i * cell, oy + j * cell, oz + k * cell]; for (let q = 0; q < 3; q++) P[q] = clamp(P[q], c0[q] - cell * 0.1, c0[q] + cell * 1.1);
      ids.set(key(I, J, K), pos.length / 3); pos.push(...P); const a0 = s & 1;
      if (a0 !== (s >> 1 & 1)) quads.push(a0, I, J, K, 0); if (a0 !== (s >> 2 & 1)) quads.push(a0, I, J, K, 1); if (a0 !== (s >> 4 & 1)) quads.push(a0, I, J, K, 2);
    }
  }
  const idx = [];
  for (let q = 0; q < quads.length; q += 5) { const [s, i, j, k, a] = quads.slice(q, q + 5), g = a === 0 ? [[0, -1, -1], [0, 0, -1], [0, 0, 0], [0, -1, 0]] : a === 1 ? [[-1, 0, -1], [-1, 0, 0], [0, 0, 0], [0, 0, -1]] : [[-1, -1, 0], [0, -1, 0], [0, 0, 0], [-1, 0, 0]], v = g.map(([x, y, z]) => ids.get(key(i + x, j + y, k + z))); if (v.some((x) => x === undefined)) continue; if (!s) v.reverse(); const d = (x, y) => hypot(pos[x * 3] - pos[y * 3], pos[x * 3 + 1] - pos[y * 3 + 1], pos[x * 3 + 2] - pos[y * 3 + 2]); if (d(v[0], v[2]) < d(v[1], v[3])) idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else idx.push(v[0], v[1], v[3], v[1], v[2], v[3]); }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
const grad = (L, x, y, z, e) => unit([field(L, x + e, y, z) - field(L, x - e, y, z), field(L, x, y + e, z) - field(L, x, y - e, z), field(L, x, y, z + e) - field(L, x, y, z - e)]);

// a creature: bones { name: [parent, [x, y, z]] } and pieces [{ cell, tris, list, soft, mirror, copies }]. mirror: again on the other side (…L ↔ …R); copies: [{ to: (point) => point, name: (bone) => bone, flip }]
// (the numbers in the forms are for a first draft: all of it is cut finer than they say, and keeps more of its corners)
const FINER = 0.72, MORE = 1.4;
export async function sculpt({ bones, pieces, more = MORE }) { // (more: for one that has too many of them as it is)
  pieces = pieces.map((P) => ({ ...P, soft: P.soft ?? P.cell * 5, ao: P.ao ?? P.cell * 14, cell: P.cell * FINER, tris: Math.round(P.tris * more), err: P.err ?? 0.012 }));
  await MeshoptSimplifier.ready; const names = Object.keys(bones), V = { p: [], n: [], s: [], w: [], b: [], m: [] }, I = [];
  for (const P of pieces) {
    const L = P.list.flat(9).filter(Boolean), raw = contour(L, P.cell), [few] = MeshoptSimplifier.simplify(raw.idx, raw.pos, 3, P.tris * 3, P.err ?? 0.02, P.err ? [] : []), e = P.cell * 0.35, seen = new Map(), out = [], tri = [], soft = P.soft ?? P.cell * 5, reach = P.ao ?? P.cell * 14, solids = L.filter((s) => !s.cut), flexible = L.filter((s) => !s.cut && !s.hard);
    const point = (i) => [raw.pos[i * 3], raw.pos[i * 3 + 1], raw.pos[i * 3 + 2]], baked = new Map();
    const bake = (i) => { if (baked.has(i)) return baked.get(i); const p = point(i), s = grad(L, ...p, e * 2); let ao = 0, w = 0; for (let k = 1; k <= 5; k++) { const h = reach * (k / 5) ** 1.6, f = 1 / k; ao += f * clamp(field(L, ...add(p, s, h)) / h); w += f; } const r = P.cell * 1.6, edge = clamp((field(L, ...add(p, s, r)) + field(L, ...add(p, s, -r))) / r, -1, 1); const q = { p, s, ao: ao / w, edge }; baked.set(i, q); return q; };
    for (let t = 0; t < few.length; t += 3) {
      const q = [few[t], few[t + 1], few[t + 2]], pt = q.map(point), c = [0, 1, 2].map((k) => (pt[0][k] + pt[1][k] + pt[2][k]) / 3), fn = unit(cross(sub(pt[1], pt[0]), sub(pt[2], pt[0]))), g = grad(L, ...c, e), cs = add(c, g, -field(L, ...c)), own = owner(L, ...cs); if (!own) continue; const hold = own.cut ? owner(solids, ...cs) || own : own; // (a hole moves with what it is in)
      const face = [];
      for (let k = 0; k < 3; k++) {
        const B = bake(q[k]), x = B.p.map((v, j) => mix(v, c[j], 0.22)); let n = grad(L, ...x, e); if (dot(n, fn) < 0.35) n = fn;
        const id = `${q[k]}|${own.m}|${hold.hard ? hold.b : ''}`, had = seen.get(id) || []; if (!had.length) seen.set(id, had); let v = had.find((i) => dot(out[i].n, n) > 0.82);
        if (v === undefined) {
          const W = {}, give = (b, w) => { if (b) W[b] = (W[b] || 0) + w; }, share = (s, w) => { if (Array.isArray(s.b)) { const g = clamp(s.par(...B.p)) * (s.b.length - 1), a = min(s.b.length - 2, Math.floor(g)), f = g - a, u = f * f * (3 - 2 * f); give(s.b[a], w * (1 - u)); give(s.b[a + 1], w * u); } else give(s.b, w); };
          if (hold.hard) share(hold, 1); else { const d = flexible.filter((s) => s.b).map((s) => [s, s.f(...B.p)]), m = min(...d.map((x) => x[1])); for (const [s, v] of d) { const w = Math.exp(-max(0, v - m) / soft * 3); if (w > 0.03) share(s, w); } }
          const top = Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0) || 1;
          v = out.length; had.push(v); out.push({ p: B.p, n, s: B.s, w: top.map(([b, x]) => [b, x / sum]), m: own.m, ao: B.ao, edge: B.edge, tip: own.tip ? clamp(own.tip * (own.par ? own.par(...B.p) : 1)) : 0 });
        }
        face.push(v);
      }
      tri.push(...face);
    }
    const swap = (b) => b.replace(/(L|R)(\d*)$/, (_, s, d) => (s === 'L' ? 'R' : 'L') + d);
    const copies = P.copies || [{ to: (p) => p, name: (b) => b }, ...(P.mirror ? [{ to: ([x, y, z]) => [-x, y, z], name: swap, flip: true }] : [])];
    for (const C of copies) {
      const base = V.p.length / 3, z = C.to([0, 0, 0]), dir = (n) => unit(sub(C.to(n), z));
      for (const v of out) { V.p.push(...C.to(v.p)); V.n.push(...dir(v.n)); V.s.push(...dir(v.s)); const w = [...v.w]; while (w.length < 4) w.push([null, 0]); for (const [b, x] of w) { const n = b ? names.indexOf(C.name(b)) : 0; if (n < 0) throw new Error(`no bone ${C.name(b)}`); V.b.push(n); V.w.push(x); } V.m.push(v.m, v.ao, v.edge, v.tip); }
      for (let t = 0; t < tri.length; t += 3) I.push(base + tri[t], base + tri[t + (C.flip ? 2 : 1)], base + tri[t + (C.flip ? 1 : 2)]);
    }
  }
  return { names, bones, V, I };
}
// (as it is kept: a line of JSON, then the numbers)
export function pack({ bones, V, I }) {
  const n = V.p.length / 3; if (n > 65535) throw new Error(`${n} corners: too many`); const big = V.p.reduce((a, v) => max(a, abs(v)), 0), head = Buffer.from(JSON.stringify({ n, i: I.length, s: big, bones: Object.entries(bones).map(([k, [p, at]]) => [k, p ? Object.keys(bones).indexOf(p) : -1, ...at.map((v) => +v.toFixed(4))]) })), pad = (4 - (head.length + 4) % 4) % 4, h = Buffer.alloc(4 + head.length + pad, 32); h.writeUInt32LE(head.length + pad); head.copy(h, 4);
  const B = Buffer.alloc(n * 26 + I.length * 2); let o = 0; for (const v of V.p) { B.writeInt16LE(Math.round(v / big * 32767), o); o += 2; }
  for (const v of V.n) B.writeInt8(Math.round(clamp(v, -1, 1) * 127), o++); for (const v of V.s) B.writeInt8(Math.round(clamp(v, -1, 1) * 127), o++);
  for (const v of V.b) B.writeUInt8(v, o++); for (let i = 0; i < n; i++) { let rest = 255; for (let k = 3; k >= 0; k--) { const w = k ? Math.round(V.w[i * 4 + k] * 255) : rest; rest -= k ? w : 0; B.writeUInt8(w, o + k); } o += 4; }
  for (let i = 0; i < n; i++) { const [m, ao, e, t] = V.m.slice(i * 4, i * 4 + 4); B.writeUInt8(m, o++); B.writeUInt8(Math.round(ao * 255), o++); B.writeUInt8(Math.round(e * 127 + 128), o++); B.writeUInt8(Math.round(t * 255), o++); }
  for (const v of I) { B.writeUInt16LE(v, o); o += 2; } return Buffer.concat([h, B]);
}
