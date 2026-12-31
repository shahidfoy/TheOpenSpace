import { addRoots } from './rootField.js';
import * as THREE from 'three';
import { lean } from '../lean.js';
import { arch, roundRectPts } from './curves.js';
import { mats, put } from './kit.js';
import { HALLS, HALL_H, ROOM } from './layout.js';
import { pearl } from './sanctuary.js';
import { seeded, Wood } from './treeOfLife.js';
import { Wilds } from './wilds.js';

// THE GARDEN GETS INTO EVERYTHING. The Tree's roots are in the ship's bones, and here and there they come up through the deck: along
// the corridors and in every wing, a few together, one alone, then a long stretch of bare wall. No two are of a size; each leans its own
// way up the wall, half sunk in it, forks, and gives out where it likes; a few go up over the curve and spread across the ceiling. And where there is room at the foot of a wall there
// is a bed of earth with something growing in it, lit from below. Built last, when each wing's own things stand: a bed only takes floor
// that nothing else is using, and stays clear of anything you use.

const V = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k;

// a wing's wall as a line you can walk along: s metres round it → the place and the way in; the skin leans in towards the ceiling
function wallLine(r, { rc, R, wallTop }) {
  const P = roundRectPts(r.x0, r.z0, r.x1, r.z1, rc, 240).map((p) => [p.x, p.y]), L = [0], cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2; if (Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) > 0.01) P.push(P[0]);
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = L.at(-1);
  const at = (s) => { s = ((s % len) + len) % len; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), a = P[i - 1], b = P[i], tx = (b[0] - a[0]) / (L[i] - L[i - 1] || 1), tz = (b[1] - a[1]) / (L[i] - L[i - 1] || 1), x = mix(a[0], b[0], k), z = mix(a[1], b[1], k), sg = (cx - x) * -tz + (cz - z) * tx > 0 ? 1 : -1; return { x, z, nx: -tz * sg, nz: tx * sg }; };
  // (y: metres up the wall, then round the curve above it, then in across the ceiling)
  const on = (s, y, d) => { const q = at(s), v = Math.max(0, y - wallTop) / R, f = Math.min(Math.PI / 2, v), o = R - (R - d) * Math.cos(f) + Math.max(0, v - Math.PI / 2) * R; return V(q.x + q.nx * o, Math.min(y, wallTop) + (R - d) * Math.sin(f), q.z + q.nz * o); };
  return { len, at, on, over: wallTop + (R * Math.PI) / 2 };
}

// ROOTS DON'T CURVE, THEY TURN: nearly straight, then a knuckle and off another way. (their own dice, Q, so that where things stand
// doesn't hang on how they bend)
const Q = { r: null };
// a wander that goes straight from one turning to the next: metres along → metres aside
function zig(len, amp, lo, hi) { const q = Q.r, at = [[0, 0]]; for (let x = lo + q() * (hi - lo), g = q() < 0.5 ? 1 : -1; x < len + hi; x += lo + q() * (hi - lo), g = q() < 0.75 ? -g : g) at.push([x, g * amp * (0.35 + q() * 0.65)]); return (x) => { let i = 1; while (i < at.length - 1 && at[i][0] < x) i++; const a = at[i - 1], b = at[i], k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return mix(a[1], b[1], k); }; }
// a line on a wall made so: the same ends, and how far along (0..1) each knuckle is
function kink(S, amp) {
  const q = Q.r, n = S.length - 1, len = S.step * n, K = [0], put = [S[0]]; for (let x = 0.35 + q() * 0.5, g = q() < 0.5 ? 1 : -1; x < len - 0.3; x += 0.5 + q() * 1.05, g = q() < 0.7 ? -g : g) { const f = (x / len) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, a = S[i], b = S[i + 1], c = S[Math.max(0, i - 2)], d = S[Math.min(n, i + 3)], tx = d[0] - c[0], ty = d[1] - c[1], l = Math.hypot(tx, ty) || 1, o = g * amp * (0.3 + q() * 0.7) * Math.min(1, x / 0.8, (len - x) / 0.6); K.push(x / len); put.push([mix(a[0], b[0], k) - (ty / l) * o, mix(a[1], b[1], k) + (tx / l) * o]); }
  K.push(1); put.push(S[n]); const out = []; for (let i = 0; i <= n; i++) { const t = i / n; let j = 1; while (j < K.length - 1 && K[j] < t) j++; const k = (t - K[j - 1]) / (K[j] - K[j - 1]); out.push([mix(put[j - 1][0], put[j][0], k), mix(put[j - 1][1], put[j][1], k)]); }
  return Object.assign(out.map((p, i) => (i && i < n ? [0, 1].map((c) => out[i - 1][c] * 0.14 + p[c] * 0.72 + out[i + 1][c] * 0.14) : p)), { step: S.step, knots: K.slice(1, -1) });
}

// A SPRIG here and there out of the living wood: a crooked little branch standing off the wall, with leaves on it, or blossom, or both
class Sprigs {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  poly(pts, cols, nrm, tris) { const k = this.p.length / 3; pts.forEach((p, i) => { this.p.push(p.x, p.y, p.z); this.n.push(nrm.x, nrm.y, nrm.z); this.c.push(cols[i].r, cols[i].g, cols[i].b); }); for (const t of tris) this.i.push(k + t); }
  leaf(o, dir, face, l, col) { const side = V(0, 0, 0).crossVectors(dir, face).normalize(), up = V(0, 0, 0).crossVectors(side, dir), at = (t, w, h) => o.clone().addScaledVector(dir, t * l).addScaledVector(side, w * l).addScaledVector(up, h * l), dk = col.clone().multiplyScalar(0.62), lt = col.clone().lerp(new THREE.Color(0xe9ffb0), 0.25); this.poly([at(0, 0, 0), at(0.36, 0.23, 0.08), at(0.36, -0.23, 0.08), at(0.4, 0, 0), at(0.72, 0.15, 0.02), at(0.72, -0.15, 0.02), at(1, 0, -0.1)], [dk, col, col, dk, lt, lt, lt], up, [0, 1, 3, 0, 3, 2, 1, 4, 3, 3, 4, 6, 3, 6, 5, 3, 5, 2]); }
  bloom(o, face, r, col, heart, spin) { const a = Math.abs(face.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0), u = V(0, 0, 0).crossVectors(a, face).normalize(), v = V(0, 0, 0).crossVectors(face, u), at = (g, q, h) => o.clone().addScaledVector(u, Math.cos(g) * q * r).addScaledVector(v, Math.sin(g) * q * r).addScaledVector(face, h * r), pale = col.clone().lerp(new THREE.Color(0xffffff), 0.45); for (let k = 0; k < 5; k++) { const g = spin + (k * Math.PI * 2) / 5; this.poly([at(g, 0.05, 0), at(g - 0.42, 0.62, 0.22), at(g + 0.42, 0.62, 0.22), at(g - 0.24, 1, 0.34), at(g, 0.86, 0.3), at(g + 0.24, 1, 0.34)], [heart, col, col, pale, pale, pale], face, [0, 1, 4, 0, 4, 2, 1, 3, 4, 4, 5, 2]); } const gold = new THREE.Color(0xffd97a); this.poly([0, 1, 2, 3, 4].map((k) => at(spin + k * 1.2566, 0.16, 0.16)), Array(5).fill(gold), face, [0, 1, 2, 0, 2, 3, 0, 3, 4]); }
  mesh() { const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.i); return new THREE.Mesh(g, (spray ||= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, name: 'eden-sprigs' }))); }
}
let spray = null; const GREEN = [0x6fae4e, 0x4f9a55, 0x8cbf55], PETAL = [[0xffa9cb, 0xd84f86], [0xfff0f4, 0xf08aac], [0xc9b0ff, 0x7f5bd0], [0xffc9a0, 0xe0703a]];
function sprig(W, o, out, along, r) {
  const q = Q.r, small = lean(), X = (W.sprigs ||= new Sprigs()), j = (k) => (q() - 0.5) * k, kind = Math.floor(q() * 3), green = new THREE.Color(GREEN[Math.floor(q() * 3)]), [pc, hc] = PETAL[q() < 0.6 ? 0 : Math.floor(q() * 4)].map((c) => new THREE.Color(c));
  const dress = (p, d, tip) => { const n = tip ? 3 : 2; if (kind !== 1) for (let i = 0; i < n; i++) { const e = d.clone().multiplyScalar(tip ? 0.8 : 0.35).add(V(j(1.7), j(1.2) + 0.15, j(1.7))).normalize(), up = V(j(0.5), 1, j(0.5)); X.leaf(p, e, up, 0.1 + q() * 0.08, green.clone().multiplyScalar(0.85 + q() * 0.3)); } if (kind && (tip || q() < (kind === 1 ? 0.75 : 0.35))) for (let i = 0; i < (tip && kind === 1 ? 2 : 1); i++) { const f = d.clone().multiplyScalar(0.5).addScaledVector(out, 0.7).add(V(j(0.9), j(0.9), j(0.9))).normalize(); X.bloom(p.clone().addScaledVector(f, 0.02).add(V(j(0.05), j(0.05), j(0.05))), f, 0.055 + q() * 0.03, pc, hc, q() * 6); } };
  const grow = (o, d, len, r, lv) => { const n = lv ? 2 : 3, P = [{ p: o.clone().addScaledVector(d, -r * 2), r: r * 1.5 }]; let p = o.clone(); for (let i = 1; i <= n; i++) { d = d.clone().add(V(j(0.95), j(0.8) + 0.12, j(0.95))).normalize(); p = p.clone().addScaledVector(d, (len / n) * (0.8 + q() * 0.4)); P.push({ p, r: r * (1 - i / n) * 0.8 + 0.004 }); dress(p, d, i === n); if (!lv && i < n && q() < 0.75) grow(p, d.clone().addScaledVector(along, q() < 0.5 ? 1 : -1).add(V(0, j(0.8), 0)).normalize(), len * (0.35 + q() * 0.25), r * 0.6, 1); } W.limb(P, { sides: small ? 4 : 5, per: small ? 1 : 2, vein: 0 }); };
  grow(o, out.clone().addScaledVector(along, j(1.6)).add(V(0, 0.25 + q() * 0.6, 0)).normalize(), 0.4 + q() * 0.45, Math.min(0.026, r * 0.3), 0);
}

// A ROOT ON A WALL, as a fig's are: one heavy strand comes up out of the deck on spread feet and sweeps away up and along the wall;
// lesser ones ride over it and wind with it, and one by one peel off, never at an angle, and thin away to threads. on(s, y, d) is the
// wall; k: 0..1 how stout this one is; shut(s, y): not there
// thin away to threads. tall: this one goes to the top and spreads there
function climb(W, R, on, s0, r, k, top, shut, tall = false, taken = []) {
  R = seeded(1 + Math.floor(R() * 1e6)); // (its own dice: changing one root leaves the others where they are)
  const small = lean(), big = Math.max(0.1, r * k), N = small ? 18 : 44; let S = null;
  // its line: the best of a few long easy curves that keep clear of everything
  for (let c = 0; c < 26; c++) {
    const go = R() < 0.5 ? 1 : -1, lie = tall ? R() * 0.6 : 0.25 + R() * 1.35, h = top * (tall ? 0.95 + R() * 0.2 : 0.45 + R() * 0.55), len = tall ? top * (1.05 + R() * 0.35) : (6 + R() * 8) * (0.45 + 0.6 * k) * (top / 5) ** 0.7, p1 = R() * 9, p2 = R() * 9, P = [[s0, -0.15]]; let s = s0, y = -0.15;
    for (let i = 1; i <= N; i++) { const t = i / N, a = go * (lie * Math.min(1, t * 1.7) ** 1.3 + (1.6 - lie) * Math.min(1.25, Math.max(0, y) / h) ** 3) + 0.5 * Math.sin(t * len * 0.75 + p1) * Math.min(1, t * 4) + 0.24 * Math.sin(t * len * 1.9 + p2) * Math.min(1, t * 4); s += (Math.sin(a) * len) / N; y += (Math.cos(a) * len) / N; if (y > top || shut(s, y) || shut(s, y + 0.3) || shut(s + go * 0.4, y)) break; P.push([s, y]); }
    // (and that keep out of each other's way: taken, where those before it run)
    const crowd = P.filter(([x, h], i) => i > 3 && taken.some(([a, b]) => Math.abs(a - x) < 1.5 && Math.hypot(a - x, b - h) < 1.5)).length, good = P.length - crowd * 1.6; if (!S || good > S.good) S = Object.assign(P, { step: len / N, good, crowd }); if (P.length > N && !crowd) break;
  }
  if (S.length < N * 0.3 || S.crowd > S.length * 0.3) return false; for (const amp of [0.34, 0.2, 0.1]) { const Z = kink(S, amp); if (amp === 0.1 || !Z.some(([x, y]) => shut(x, y) || y > top + 0.2)) { S = Z; break; } }
  const ph = R() * 9; bundle(W, R, on, S, big, (t) => big * ((1 - t) ** 0.6 * (1 + 0.1 * Math.sin(t * 8 + ph) + 0.07 * Math.sin(t * 19 + ph)) + 0.35 * Math.max(0, 1 - t * 5) ** 2) + 0.01, (s, y) => y > top + 0.2 || shut(s, y), false, true); feet(W, R, on, s0, big, 0.5 + k, shut); taken.push(...S); return true;
}
// a line of points on a wall, evenly spaced, made wood: the heavy strand, girth(t) thick, and those that ride on it. shut: a tip goes nowhere
// this is true of; whole: both its ends are rooted, and what rides on it stays with it to the end
function bundle(W, R, on, S, big, girth, shut, whole = false, few = false) {
  const small = lean(), n = S.length - 1, N = n, at = (t) => { const f = Math.min(0.9999, Math.max(0, t)) * n, i = Math.floor(f), q = f - i, a = S[i], b = S[i + 1], c = S[Math.max(0, i - 1)], d = S[Math.min(n, i + 2)], tx = d[0] - c[0], ty = d[1] - c[1], l = Math.hypot(tx, ty) || 1; return [mix(a[0], b[0], q), mix(a[1], b[1], q), -ty / l, tx / l]; };
  const ph = R() * 9, len = S.step * n, fat = (t) => 1 + 0.2 * (S.knots || []).reduce((q, k) => q + Math.exp(-((((t - k) * len) / 0.13) ** 2)), 0);
  { const p = []; for (let i = 0; i <= n; i++) { const t = i / n, [s, y] = at(t), w = girth(t) * fat(t); p.push({ p: on(s, y, w * 0.2), r: w }); } W.limb(p, { sides: small ? 7 : big > 0.12 ? 14 : 9, per: small ? 1 : 2, vein: big > 0.12 ? 0.8 : 0.3, wide: (q, t) => 1 + 0.12 * Math.sin(q * 3 + t * 7 + ph) + 0.06 * Math.sin(q * 5 - t * 15) }); }
  // (a sprig or two, where it is stout and off the floor)
  if (big > 0.09 && !W.dry) for (let x = 0.8 + Q.r() * 2.4; x < len; x += 1.6 + Q.r() * 3.6) { const t = x / len, [s, y, nx, ny] = at(t); if (y < 0.6 || shut(s, y)) continue; const g = girth(t), a = on(s, y, 0), b = on(s, y, 0.3), out = b.sub(a).normalize(), e = on(s + ny * 0.2, y - nx * 0.2, 0).sub(a).normalize(); sprig(W, on(s, y, g * 1.05), out, e, g); }
  // those that go with it: [how thick against it, how many]
  const L = S.step * n; for (const [lo, hi, many] of few ? (big > 0.18 ? [[0.45, 0.7, 1]] : []) : [[0.42, 0.7, 1 + Math.floor(R() * 2)], [0.2, 0.38, 1 + Math.floor(R() * 3)], [0.06, 0.15, 1 + Math.floor(R() * (small ? 2 : 4))]]) for (let m = 0; m < many; m++) {
    const w0 = Math.max(0.012, big * (lo + R() * (hi - lo))), side = R() < 0.5 ? 1 : -1, from = m || hi < 0.3 ? R() * 0.62 : 0, off = Math.max(from, 0.06 + R() * 0.6), reach = Math.min(whole ? 0.97 : 1.12, from + 0.35 + R() * 0.75), p1 = R() * 9, turns = 3 + R() * 5, zz = zig(len * 1.2, hi < 0.2 ? 0.11 : 0.2, 0.4, 1.1), gap = 0.6 + R() * 0.9, out = side * (0.3 + R() * 1.2) * (0.5 + L * 0.13) * (few ? 0 : W.dry ? 0.5 : 1), M = Math.max(8, Math.round(N * (reach - from))), p = [];
    for (let i = 0; i <= M; i++) {
      const u = i / M, t = from + (reach - from) * u, [sx, sy, nx, ny] = at(t), g = girth(Math.min(1, t)), over = Math.max(0, t - 1) * L, far = Math.max(0, t - off), o = side * g * gap * Math.cos(t * turns + p1) + out * far ** 1.5 + side * g * 1.6 * Math.max(0, 1 - t * 6) ** 2 + zz(t * len) * Math.min(1, far * 5), s = sx + nx * o + ny * over, y = Math.max(sy + ny * o - nx * over, t < 0.06 ? -0.2 : 0.02);
      if (i > 1 && shut(s, y)) break; const w = w0, lift = Math.abs(o) < g ? Math.sqrt(g * g - o * o) : 0; p.push({ p: on(s, y, w * 0.25 + lift * 0.85 * Math.min(1, u * 5 + (from ? 0 : 1))), r: w });
    }
    const c = p.length - 1; if (c < 4) continue; p.forEach((q, i) => { const u = i / c; q.r *= (1 - u) ** 0.65 * (1 + 0.12 * Math.sin(u * 12 + p1)) * (from ? Math.min(1, 0.35 + u * 5) : 1 + 0.3 * Math.max(0, 1 - u * 6)); q.r += 0.005; });
    W.limb(p, { sides: small ? 5 : w0 > 0.09 ? 10 : w0 > 0.03 ? 7 : 5, per: small || w0 < 0.03 ? 1 : 2, vein: w0 > 0.06 ? 0.45 : 0.1, wide: w0 > 0.03 ? (q, t) => 1 + 0.1 * Math.sin(q * 3 + t * 9 + p1) : null });
  }
  if (few) boughs(W, R, on, L, big, girth, shut, at);
}
// what a root on a wall divides into: one or two good solid arms and no threads, straight between their few turnings
function boughs(W, R, on, L, big, girth, shut, at) {
  const small = lean(), many = L > 3 && R() < 0.6 ? 2 : 1; let side = R() < 0.5 ? 1 : -1;
  for (let m = 0; m < many; m++, side = -side) {
    const t0 = 0.28 + m * 0.24 + R() * 0.16, [s0, y0, nx, ny] = at(t0), r = girth(t0) * (0.62 + R() * 0.16), want = L * (0.26 + R() * 0.2), step = small ? 0.3 : 0.12; if (y0 < 0.5) continue;
    let a = Math.atan2(-nx, ny) + side * (0.55 + R() * 0.35), s = s0, y = y0, next = 0.5 + R() * 0.5, turn = -side; const P = [[s, y]];
    for (let x = 0; x < want; x += step) { if (x > next) { a += turn * (0.3 + R() * 0.35); turn = -turn; next = x + 0.45 + R() * 0.6; } s += Math.cos(a) * step; y += Math.sin(a) * step; if (y < 0.3 || shut(s, y)) break; P.push([s, y]); }
    const c = P.length - 1; if (c * step < 0.6) continue;
    W.limb(P.map(([s, y], i) => { const u = i / c, w = r * (1 - u) ** 0.6 * (1 + 0.1 * Math.sin(u * 9 + m)) + 0.01; return { p: on(s, y, w * 0.3), r: w }; }), { sides: small ? 6 : 10, per: small ? 1 : 2, vein: 0.3, wide: (q, t) => 1 + 0.1 * Math.sin(q * 3 + t * 7) });
    if (r > 0.05) { const i = Math.round(c * 0.65), [a0, b0] = P[i], [a1, b1] = P[Math.min(c, i + 1)], o = on(a0, b0, 0), w = r * 0.55; if (i < c) sprig(W, on(a0, b0, w), on(a0, b0, 0.3).sub(o).normalize(), on(a1, b1, 0).sub(o).normalize(), w); }
  }
}
// its feet: down off its sides and away along the foot of the wall, thick and thin, sinking into the deck as they go
function feet(W, R, on, s0, big, k, shut) {
  const small = lean(); W.dry = true; for (let i = 0, m = 2 + Math.floor(R() * 4); i < m; i++) {
    const go = i % 2 ? 1 : -1, l = (0.5 + R() * 2.2) * k, w = big * (0.2 + R() ** 1.5 * 0.55) + 0.012, up = big * (1.2 + R() * 2.4), wob = R() * 9, away = R() * 0.4, zz = zig(l, 0.12, 0.25, 0.7), p = [];
    for (let q = 0; q <= 9; q++) { const t = q / 9, s = s0 + go * (big * 0.35 + t * l); if (shut(s, 0.1)) break; p.push({ p: on(s, up * (1 - t) ** 3.2 + w * 0.25 * (1 - t) - 0.03 * t, 0.02 + away * Math.sin(Math.min(1, t * 1.3) * 1.57) + (zz(t * l) + 0.05) * Math.min(1, t * 3)), r: w * (1 - t) ** 0.6 + 0.006 }); }
    if (p.length > 5) W.limb(p, { sides: small ? 5 : 8, per: small ? 1 : 2, vein: 0.2, wide: (q, t) => 1 + 0.12 * Math.sin(q * 2 + t * 8 + wob) });
  }
  W.dry = false;
}
// where they come up along len metres of wall: here two or three together, a stout one and lesser ones, there one alone, and bare wall between
function scatter(R, len, clumps, free) {
  const out = [], at = []; for (let tries = 0; at.length < clumps && tries < 300; tries++) { const s = R() * len; if (!free(s) || at.some((q) => Math.abs(q - s) < 2 + R() * 4)) continue; at.push(s); const n = R() < 0.55 ? 1 : 2 + Math.floor(R() * 2), big = at.length % 3 === 1 ? 0.8 + R() * 0.2 : 0.18 + R() * 0.55; for (let k = 0; k < n; k++) { const q = s + (k ? (R() < 0.5 ? -1 : 1) * (0.7 + R() * 1.6) : 0); if (free(q) && !out.some(([o]) => Math.abs(o - q) < 0.6)) out.push([q, k ? big * (0.25 + R() * 0.4) : big]); } }
  return out;
}

// how each wing takes it. r: the stoutest root there; top: how high those get that don't go all the way up and out over the ceiling; clumps: how many places they come up; beds: the share of the free floor along the walls; grow: what is in them
const WAYS = {
  atrium: { r: 0.36, top: 6.0, clumps: 9, beds: 1, deep: 1.0, grow: ['fern', 'great', 'mophead', 'fern', 'bush', 'star', 'spire', 'great', 'bell'], hues: ['blue', 'rose', 'white', 'violet'] },
  bridge: { r: 0.36, top: 7.0, clumps: 9, beds: 0.9, deep: 0.95, grow: ['fern', 'great', 'bell', 'fern', 'mophead', 'spire'], hues: ['blue', 'sky', 'white'] },
  museum: { r: 0.33, top: 5.6, clumps: 9, beds: 0.5, deep: 0.8, grow: ['fern', 'bell', 'fern', 'star'], hues: ['gold', 'white', 'coral'] },
  lab: { r: 0.31, top: 5.2, clumps: 9, beds: 0.8, deep: 0.85, grow: ['fern', 'reeds', 'great', 'spire', 'bell', 'mophead'], hues: ['violet', 'sky', 'white'] },
  hangar: { r: 0.44, top: 7.6, clumps: 12, beds: 0.75, deep: 1.1, grow: ['fern', 'bush', 'great', 'fern', 'grass', 'mophead'], hues: ['gold', 'white', 'coral'] },
  quarters: { r: 0.27, top: 4.1, clumps: 8, beds: 0.9, deep: 0.9, grow: ['mophead', 'fern', 'star', 'great', 'bell', 'mophead', 'fern'], hues: ['rose', 'white', 'violet', 'coral'] },
};

// how high the doorways at a corridor's two ends are, where they are lower than it, and how far in the first one's lining reaches
const DOOR_H = { lab: [4.5, 4.5], quarters: [4.5, 4, 3.6] };
// what grows in the corridor to each room: [kind, side, girth, which end it starts from]
const GROWTH = {
  bridge: [['long', 1, 0.3], ['climb', 0, 0.3, 1], ['arch', 1, 0.17, -1], ['long', 0, 0.13]],
  garden: [['long', 0, 0.34], ['arch', 0, 0.3, 1], ['climb', 1, 0.32, -1], ['long', 1, 0.19], ['climb', 1, 0.16, 1]],
  museum: [['arch', 1, 0.3, 1], ['long', 0, 0.26], ['climb', 1, 0.2, -1]],
  hangar: [['climb', 1, 0.33, 1], ['climb', 0, 0.25, -1], ['long', 0, 0.31], ['long', 1, 0.15]],
  lab: [['arch', 0, 0.27, 1], ['long', 1, 0.24]],
  quarters: [['long', 1, 0.3], ['climb', 0, 0.28, -1], ['arch', 0, 0.15, 1]],
};
// what hangs on the walls and must be seen: [side, how far along, height of its middle, half its width, half its height]
const KEEP = {
  bridge: [['s', -8, 4.7, 2.9, 4.2], ['s', 8, 4.7, 2.9, 4.2], ['s', -4.55, 4.4, 1.1, 3.4], ['s', 4.55, 4.4, 1.1, 3.4], ['e', -24.35, 4.4, 3.8, 2.2], ['w', -24.35, 4.4, 3.8, 2.2]],
  museum: [['w', -6.9, 4.3, 3.1, 2.8], ['w', 7, 4.3, 1.8, 3.2]],
  lab: [['n', 26.5, 2.75, 2.4, 1.6], ['n', 41.5, 2.75, 2.4, 1.6], ['w', 29, 1.75, 3.7, 1.95], ['s', 34, 3, 4.2, 3.3]],
  hangar: [['s', 0, 6, 13, 6.5]],
};

// walls left bare from floor to ceiling: [x0, z0, x1, z1] (the lab's corner beside the research terminal)
const BARE = { lab: [[19, 32.5, 27, 41]] };

export function buildGrove(A, wings) {
  const K = mats(), P = pearl(), small = lean();
  const doors = Object.fromEntries(Object.keys(WAYS).map((id) => [id, HALLS.filter((h) => h.a === id || h.b === id).map((h) => [(h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, h])]));
  Q.r = seeded(771); const dressed = (W, G, id) => { if (W.sprigs) { const m = W.sprigs.mesh(); m.name = `sprigs-${id}`; m.receiveShadow = true; G.add(m); } };
  const stood = {}; // (where each room's roots come up, for the corridors' to join)
  let seed = 11;
  for (const [id, w] of Object.entries(WAYS)) {
    const r = ROOM[id], G = wings[id], sh = A.shells?.[id]; if (!sh) continue;
    const L = wallLine(r, sh), R = seeded((seed += 97)), W = new Wood(), leaves = new Wilds(G, `grove-${id}`);
    const nearDoor = (q, m) => doors[id].some(([x, z, h]) => { const alongX = Math.abs(q.nz) > 0.7; return Math.hypot(q.x - x, q.z - z) < 9 && (alongX ? Math.abs(q.x - x) < m && h.z0 < q.z + 1 && h.z1 > q.z - 1 : Math.abs(q.z - z) < m && h.x0 < q.x + 1 && h.x1 > q.x - 1); });
    // ---- the beds: the runs of wall whose floor is free
    const deep = w.deep, step = 0.5, N = Math.floor(L.len / step), busy = [], boxes = A.boxes.filter((b) => b.max.y > 0.12 && b.min.y < 1.2 && b.max.x > r.x0 && b.min.x < r.x1 && b.max.z > r.z0 && b.min.z < r.z1);
    for (let i = 0; i < N; i++) {
      const q = L.at(i * step); let no = nearDoor(q, 4.4);
      for (let o = 0.75; !no && o <= deep + 0.9; o += 0.3) { const x = q.x + q.nx * o, z = q.z + q.nz * o; no = boxes.some((b) => x > b.min.x - 0.1 && x < b.max.x + 0.1 && z > b.min.z - 0.1 && z < b.max.z + 0.1 && !(b.max.y > r.h - 0.5 && o < 1.4)); }
      if (!no) no = A.interact.some((t) => Math.hypot(t.pos.x - q.x, t.pos.z - q.z) < Math.min(2.4, t.r + 0.5)); busy.push(no);
    }
    const bare = (s) => ![-1, 0, 1].some((o) => busy[(((Math.round(s / step) + o) % N) + N) % N]), keep = (KEEP[id] || []).map(([side, u, y, w2, h2]) => (q, h) => Math.abs(h - y) < h2 && (/[ns]/.test(side) ? Math.abs(q.x - u) < w2 && Math.abs(q.nz) > 0.7 && (side === 'n') === (q.nz > 0) : Math.abs(q.z - u) < w2 && Math.abs(q.nx) > 0.7 && (side === 'w') === (q.nx > 0))), shut = (s, y) => { const q = L.at(s); return (BARE[id] || []).some(([a, b, c, d]) => q.x > a && q.x < c && q.z > b && q.z < d) || (y < 6 && nearDoor(q, 3.9)) || keep.some((f) => f(q, y)); };
    // (only the stout ones: a small one alone on a bare wall looks like a stray stick)
    const taken = []; for (const [s, k] of scatter(R, L.len, w.clumps, bare)) { if (k < 0.5) continue; const tall = k > 0.4 && R() < 0.55; if (climb(W, R, L.on, s, w.r, k, tall ? L.over + 0.6 + R() * 2.6 : w.top * (0.6 + 0.4 * k), shut, tall, taken)) (stood[id] ||= []).push({ p: L.on(s, 0.05, 0.12), r: w.r * k }); }
    const runs = []; { const first = busy.indexOf(true); let a = -1; for (let k = 0; k <= N; k++) { const i = (Math.max(0, first) + k) % N; if (!busy[i] && k < N) { if (a < 0) a = Math.max(0, first) + k; } else if (a >= 0) { const b = Math.max(0, first) + k - 1; if ((b - a) * step >= 2.5) runs.push([a * step + 0.3, b * step - 0.3]); a = -1; } } }
    for (let [a, b] of runs) {
      if (R() > w.beds) continue; const most = id === 'atrium' ? 9 : 7; if (b - a > most) { const m = a + R() * (b - a - most); a = m; b = m + most; }
      // its kerb, swept along the wall and drawn in to a point at each end like a leaf
      const n = Math.max(8, Math.round((b - a) / (small ? 0.5 : 0.22))), wide = (t) => 0.35 + (deep - 0.35) * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.55, inn = [], ring = [];
      for (let i = 0; i <= n; i++) { const t = i / n, q = L.at(mix(a, b, t)), o = wide(t) + 0.06 * Math.sin(t * 17); inn.push([q, o]); }
      const surf = (rows, mat, name) => { const p = [], ix = []; for (const row of rows) for (const [x, y, z] of row) p.push(x, y, z); const m = rows[0].length; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < m - 1; i++) { const k = j * m + i; ix.push(k, k + 1, k + m, k + 1, k + m + 1, k + m); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.length / 3 * 2 ? Array.from({ length: (p.length / 3) * 2 }, (_, i) => p[Math.floor(i / 2) * 3 + (i % 2 ? 2 : 0)] / 2) : [], 2)); g.setIndex(ix); g.computeVertexNormals(); const e = new THREE.Mesh(g, mat); e.receiveShadow = true; e.name = name; G.add(e); return e; };
      const out = (dy, dd) => inn.map(([q, o]) => [q.x + q.nx * (o + dd), dy, q.z + q.nz * (o + dd)]);
      const order = (() => { const [q, o] = inn[0], u = inn[1][0], tx = u.x - q.x, tz = u.z - q.z; void o; return q.nx * -tz + q.nz * tx > 0; })(), rows = [out(0.0, -0.1), out(0.09, -0.1), out(0.11, 0.03), out(0.3, 0.12), out(0.42, 0.09), out(0.46, 0.03), out(0.46, -0.06), out(0.4, -0.09)];
      surf(order ? rows : rows.reverse(), KERB(P), 'bed'); const glow = [out(0.03, -0.085), out(0.075, -0.085)]; surf(order ? glow : glow.reverse(), P.warm, 'bed-light');
      const earth = [out(0.4, -0.08), inn.map(([q, o]) => [q.x + q.nx * o * 0.5, 0.47 + 0.05 * Math.sin(q.x * 3 + q.z * 4), q.z + q.nz * o * 0.5]), inn.map(([q]) => [q.x + q.nx * 0.02, 0.5, q.z + q.nz * 0.02])]; surf(order ? earth : earth.reverse(), K.moss, 'bed-earth');
      for (let s = a + 0.25; s < b; s += 0.6) { const t = (s - a) / (b - a), q = L.at(s), o = wide(t); A.collider(q.x + q.nx * o * 0.5 - o * 0.5, 0, q.z + q.nz * o * 0.5 - o * 0.5, o, 0.46, o); }
      // what grows in it: tall behind, low in front
      let k = Math.floor(R() * 9); for (let s = a + 0.45; s < b - 0.3; s += (small ? 0.8 : 0.46) * (0.8 + R() * 0.5), k++) { const t = (s - a) / (b - a), q = L.at(s), o = wide(t), kind = w.grow[k % w.grow.length], front = /star|bell|spire|grass/.test(kind), f = front ? 0.72 : 0.34 + R() * 0.12; leaves.add(kind, q.x + q.nx * o * f, 0.42, q.z + q.nz * o * f, (front ? 0.8 : /bush|mophead/.test(kind) ? 0.62 : 0.62) * (0.8 + R() * 0.4), w.hues[(k * 3) % w.hues.length], R() * 6.28); if (!small && R() < 0.8) leaves.add('grass', q.x + q.nx * o * 0.85, 0.42, q.z + q.nz * o * 0.85, 0.32 + R() * 0.2, 'white', R() * 6.28); }
    }
    if (W.count) { const m = W.mesh(); m.name = `roots-${id}`; addRoots(W.p, W.i); m.castShadow = false; G.add(m); dressed(W, G, id); } leaves.flush();
  }
  islands(A, wings, P, K);
  // ---- the corridors: they came this way
  const W = new Wood(), R = seeded(5);
  for (const h of HALLS) {
    const alongX = Math.abs(ROOM[h.a].x0 + ROOM[h.a].x1 - ROOM[h.b].x0 - ROOM[h.b].x1) > Math.abs(ROOM[h.a].z0 + ROOM[h.a].z1 - ROOM[h.b].z0 - ROOM[h.b].z1), w = alongX ? h.z1 - h.z0 : h.x1 - h.x0, sec = arch(w, HALL_H, 24), c = alongX ? (h.z0 + h.z1) / 2 : (h.x0 + h.x1) / 2, a = alongX ? h.x0 : h.z0, len = alongX ? h.x1 - h.x0 : h.z1 - h.z0, D = [0];
    for (let i = 1; i < sec.length; i++) D.push(D[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1]));
    const on = (s, u, d) => { u = Math.min(D.at(-1) - 0.3, Math.max(0.3, u)); let i = 1; while (i < D.length - 1 && D[i] < u) i++; const k = (u - D[i - 1]) / (D[i] - D[i - 1]), x = mix(sec[i - 1][0], sec[i][0], k), y = mix(sec[i - 1][1], sec[i][1], k), l = Math.hypot(x, y - 2.2) || 1, x2 = x - (x / l) * d, y2 = y - ((y - 2.2) / l) * d, m = a + Math.min(len + 0.7, Math.max(-0.7, s)); return alongX ? V(m, y2, c + x2) : V(c + x2, y2, m); };
    // One growth in each corridor, and all of it joined. u runs up one wall, over the crown and down the other. Some roots go the length of a
    // wall at shoulder height, coming up out of the deck at one end and going down into it at the other; some arch right over; some climb to
    // the crown and thin out there. Lesser ones leave one of them and grow into another; and along the deck they go out through the doorways,
    // to the roots that stand in the rooms.
    const full = D.at(-1), low = DOOR_H[h.b] || [HALL_H, HALL_H], near = h.a === 'garden' || h.b === 'garden' ? 1.12 : 1, shut = (s, u) => s < 0.35 || s > len - 0.35 || u < -0.2 || u > full + 0.2;
    const lay = (s, u, d) => { const p = on(s, u, d), e = Math.min(u, full - u), k0 = Math.min(1, Math.max(0, 1.6 - (s - (low[2] || 0)) / 0.8)), k1 = Math.min(1, Math.max(0, 1.6 - (len - s) / 0.8)); if (e < 0.3) p.y -= 0.3 - e; p.y *= Math.min(mix(1, low[0] / HALL_H, k0), mix(1, low[1] / HALL_H, k1)); return p; };
    const lines = [], foot = [], line = (P, r, girth, whole) => { const c = new THREE.CatmullRomCurve3(P.map(([s, u]) => V(s, u, 0)), false, 'centripetal'); let S = c.getSpacedPoints(small ? 24 : 52).map((p) => [Math.min(len - 0.4, Math.max(0.4, p.x)), p.y]); S.step = c.getLength() / (S.length - 1); S = kink(S, 0.36); const ph = R() * 9; bundle(W, R, lay, S, r, (t) => r * girth(t) * (1 + 0.1 * Math.sin(t * 9 + ph) + 0.07 * Math.sin(t * 21 + ph)) + 0.01, shut, whole); lines.push({ S, r, girth }); };
    const stands = (s, side, r) => { foot.push({ s, side, r }); feet(W, R, (q, y, d) => lay(q, side ? full - y : y, d), s, r, 0.9, (q) => shut(q, 1)); };
    const both = (t) => 0.6 + 0.4 * Math.abs(t * 2 - 1) ** 1.5 + 0.3 * Math.max(0, Math.abs(t * 2 - 1) - 0.8) * 5 * 0.6, out = (t) => (1 - t) ** 0.6 + 0.35 * Math.max(0, 1 - t * 5) ** 2;
    const j = (k) => (R() - 0.5) * k, U = (side, u) => (side ? full - u : u);
    for (const [kind, side, r, way] of GROWTH[h.b]) {
      const w = r * near;
      if (kind === 'long') { const up = 1.75 + j(0.7), a = 0.7 + R() * 0.3, b = len - 0.7 - R() * 0.3, P = [[a, -0.15], [a + 0.05, up * 0.45], [a + 0.35, up * 0.85]], m = Math.max(2, Math.round((b - a) / 1.3)); for (let q = 1; q < m; q++) P.push([mix(a, b, q / m), up + j(0.9)]); P.push([b - 0.35, up * 0.8 + j(0.3)], [b - 0.05, up * 0.4], [b, -0.15]); line(P.map(([s, u]) => [s, U(side, u)]), w, both, true); stands(a, side, w); stands(b, side, w * 0.9); }
      else { const a = way > 0 ? 0.75 + R() * 0.4 : len - 0.75 - R() * 0.4, b = way > 0 ? len - 0.9 - R() * (len * 0.3) : 0.9 + R() * (len * 0.3), top = kind === 'arch' ? full + 0.15 : full * (0.5 + R() * 0.12), P = [[a, -0.15]], m = kind === 'arch' ? 8 : 6; for (let q = 1; q < m; q++) { const t = q / m; P.push([mix(a, b, t ** 1.25) + j(0.45) * Math.min(1, t * 3), top * t + j(0.4)]); } P.push([b, top]); line(P.map(([s, u]) => [s, U(side, u)]), w, kind === 'arch' ? both : out, kind === 'arch'); stands(a, side, w); if (kind === 'arch') stands(b, 1 - side, w); }
    }
    // (from one to another: away along the first, and in along the second)
    for (let q = 0, m = Math.round(len * (small ? 0.8 : 1.6)); q < m; q++) {
      const A0 = lines[q % lines.length], B0 = lines[(q + 1 + Math.floor(R() * (lines.length - 1))) % lines.length], n = A0.S.length - 1; if (A0 === B0) continue;
      const i0 = Math.floor(n * (0.15 + R() * 0.55)), a = A0.S[i0], a2 = A0.S[i0 + 3]; let best = null, bd = 1e9; const want = 1.2 + R() * 2.2; for (let i = 5; i < n - 4; i++) { const b = B0.S[i], d = Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - want); if (d < bd) { bd = d; best = i; } } if (bd > 2.2) continue;
      const b = B0.S[best], b2 = B0.S[best + 3], sg = (a2[0] - a[0]) * (b[0] - a[0]) + (a2[1] - a[1]) * (b[1] - a[1]) < 0 ? -1 : 1, sh = (b2[0] - b[0]) * (b[0] - a[0]) + (b2[1] - b[1]) * (b[1] - a[1]) < 0 ? -1 : 1, T = 1.6, r = Math.min(A0.r, B0.r) * (R() < 0.35 ? 0.35 + R() * 0.2 : 0.08 + R() * 0.18), p = [], M = small ? 9 : 16, ph = R() * 9, zz = [zig(bd + want, 0.22, 0.3, 0.8), zig(bd + want, 0.22, 0.3, 0.8)];
      for (let i = 0; i <= M; i++) { const t = i / M, h0 = 2 * t ** 3 - 3 * t ** 2 + 1, h1 = t ** 3 - 2 * t ** 2 + t, h2 = 1 - h0, h3 = t ** 3 - t ** 2, c = (x) => h0 * a[x] + h1 * (a2[x] - a[x]) * sg * T * 2 + h2 * b[x] + h3 * (b2[x] - b[x]) * sh * T * 2 + zz[x](t * (bd + want)) * Math.min(1, t * 4, (1 - t) * 4), s = c(0), u = c(1); const e = Math.max(0, 1 - Math.min(t, 1 - t) * 5), g = t < 0.5 ? A0.r * A0.girth(i0 / n) : B0.r * B0.girth(best / n); p.push({ p: lay(Math.min(len - 0.4, Math.max(0.4, s)), u, r * 0.3 + g * 0.75 * e), r: r * (1 + 0.5 * e) }); }
      W.limb(p, { sides: small ? 5 : r > 0.06 ? 9 : 6, per: small ? 1 : 2, vein: 0.3, wide: r > 0.04 ? (q, t) => 1 + 0.1 * Math.sin(q * 3 + t * 9 + ph) : null });
    }
    // (and out at the doors, along the deck, to what stands in the rooms)
    const floor = (s, x, y) => (alongX ? V(a + s, y, c + x) : V(c + x, y, a + s)), rel = (p) => (alongX ? [p.x - a, p.z - c] : [p.z - a, p.x - c]), centre = (id) => rel(V((ROOM[id].x0 + ROOM[id].x1) / 2, 0, (ROOM[id].z0 + ROOM[id].z1) / 2))[0];
    for (const id of [h.a, h.b]) for (const side of [0, 1]) {
      const end = centre(id) < 0 ? 0 : 1, E = (q) => (end ? len + q : -q), sx = side ? 1 : -1, f = foot.filter((q) => q.side === side).sort((p, q) => Math.abs(p.s - E(0)) - Math.abs(q.s - E(0)))[0]; if (!f || Math.abs(f.s - E(0)) > 2.2) continue;
      const to = (stood[id] || []).map((q) => ({ ...q, c: rel(q.p) })).filter((q) => q.c[1] * sx > w / 2 && Math.abs(q.c[0] - E(0)) < 2).sort((p, q) => p.c[1] * sx - q.c[1] * sx)[0];
      // the same wood as on the walls: it flows down out of the foot of one trunk, lies across the deck, turning at its knuckles and here and
      // there lifting off it, and climbs into the foot of the next. A lesser one goes with it part of the way and thins out on its own
      for (const k of [0, 1]) {
        const join = to && !k, r = Math.min(0.2, f.r * (k ? 0.3 : 0.64)), o = k ? 0.3 : 0, P = [[f.s, w / 2 - 0.12], [mix(f.s, E(0), 0.55), w / 2 - 0.34 - o * 0.4], [E(0.4), w / 2 - 0.34 - o * 0.7], [E(1.05 + o * 0.6), w / 2 - 0.02 - o * 0.5], [E(1.3 + o), w / 2 + 0.75]], reach = to ? to.c[1] * sx - w / 2 : 99, far = k ? 1.6 + R() * 2.4 : to ? reach : 2.4 + R() * 2;
        for (let q = 1.7; q < far - 0.7; q += 1.0) P.push([E(mix(1.2, join ? 0.45 : 0.8, Math.min(1, q / 2.5)) + o + j(0.25)), w / 2 + q]); P.push(join ? [to.c[0], to.c[1] * sx] : [E(0.7 + o * 2), w / 2 + far]);
        const curve = new THREE.CatmullRomCurve3(P.map(([s, x]) => floor(s, x * sx, 0)), false, 'centripetal'), T = curve.getLength(), stuck = (q) => A.boxes.some((b) => b.max.y > 0.1 && b.min.y < 0.2 && q.x > b.min.x - 0.08 && q.x < b.max.x + 0.08 && q.z > b.min.z - 0.08 && q.z < b.max.z + 0.08); let L = T; for (let x = 1.4; x < T - (join ? 0.9 : 0); x += 0.2) if (stuck(curve.getPointAt(x / T))) { L = x; break; } if (L < 1.6) continue;
        const whole = join && L === T, n = Math.round(L / (small ? 0.4 : 0.17)), hump = zig(L, r * 1.1, 0.5, 1.2), S = Object.assign(Array.from({ length: n + 1 }, (_, i) => [(i / n) * L, 10]), { step: L / n }), ph = R() * 9;
        const over = (x, y, d) => { const u = Math.min(0.9999, Math.max(0.0001, x / T)), p = curve.getPointAt(u), g = curve.getTangentAt(u), e = Math.min(x, whole ? L - x : 9), up = 0.62 * Math.max(0, 1 - Math.max(0, e) / 0.75) ** 2.2; return V(p.x - g.z * (y - 10), d + up + Math.max(0, hump(x)) * Math.min(1, Math.max(0, e - 0.5)) - (whole ? 0 : 0.06 * Math.max(0, x / L - 0.75) * 4), p.z + g.x * (y - 10)); };
        W.dry = true; bundle(W, R, over, kink(S, k ? 0.16 : 0.2), r, whole ? (t) => (mix(1, Math.min(1.25, (to.r * 0.7) / r), t) * (0.78 + 0.22 * Math.abs(t * 2 - 1))) * r * (1 + 0.1 * Math.sin(t * 17 + ph)) * Math.min(1, 0.12 + Math.min(t, 1 - t) * L * 1.9) : (t) => r * ((1 - t) ** 0.55 * (1 + 0.1 * Math.sin(t * 13 + ph)) * Math.min(1, 0.12 + t * L * 1.9)) + 0.008, () => false, whole); W.dry = false;
      }
    }
  }
  if (W.count) { const m = W.mesh(); m.name = 'roots-halls'; addRoots(W.p, W.i); m.castShadow = false; wings.halls.add(m); dressed(W, wings.halls, 'halls'); }
}
let kerb = null; const KERB = (P) => (kerb ||= Object.assign(P.shell.clone(), { side: THREE.DoubleSide, color: new THREE.Color(0xa79fb0) }));

// two things standing out on the floor. In your quarters a cherry tree raised from a cutting of the great one, in a round bed with a
// seat about it, between where you sleep and where you sit; in the lab the botanical station: a young tree fern under glass being
// read by a slow ring of light, and seedlings under cloches round it
function islands(A, wings, P, K) {
  const ring = (rows) => new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), lean() ? 36 : 72), kerb = KERB(P);
  const bed = (G, x, z, r, h) => { put(G, ring([[r - 0.08, 0], [r - 0.08, 0.1], [r + 0.04, 0.13], [r + 0.14, h - 0.12], [r + 0.1, h], [r - 0.04, h + 0.03], [r - 0.12, h - 0.06]]), kerb, x, 0, z); put(G, ring([[r - 0.06, 0.03], [r - 0.06, 0.085]]), P.warm, x, 0, z, { shadow: false }); put(G, ring([[0.001, h + 0.05], [r * 0.6, h + 0.02], [r - 0.1, h - 0.05]]).scale(1, 1, 1), Object.assign(K.moss.clone(), { side: THREE.DoubleSide }), x, 0, z, { shadow: false }); A.round(x, 0, z, r + 0.1, h); };
  { const G = wings.quarters, [x, z] = [-38.6, 38.2], W = new Wilds(G, 'cutting'), R = seeded(8); bed(G, x, z, 1.45, 0.46); W.add('rose', x, 0.44, z, 0.82, 'white', 1); for (let i = 0; i < 13; i++) { const a = i * 0.483, o = 0.75 + (i % 3) * 0.2; W.add(['fern', 'star', 'mophead', 'grass', 'bell'][i % 5], x + Math.cos(a) * o, 0.43, z + Math.sin(a) * o, 0.42 + R() * 0.16, ['white', 'rose', 'violet'][i % 3], a); } W.flush(); A.collider(x - 0.2, 0, z - 0.2, 0.4, 3, 0.4);
    A.interact.push({ pos: V(x, 0, z - 1.9), r: 1.3, text: 'The cutting · a cherry of your own', act: 'note', arg: 'Raised from a branch of the Tree of Life the wind took down. It has never been seen without a flower.' }); }
  { const G = wings.lab, W = new Wilds(G, 'station'), [x, z] = LAB; bed(G, x, z, 0.95, 0.72); W.add('treefern', x, 0.7, z, 0.42, 'white', 2); for (let i = 0; i < 6; i++) W.add('fern', x + Math.cos(i * 1.05) * 0.55, 0.7, z + Math.sin(i * 1.05) * 0.55, 0.26, 'white', i);
    put(G, ring([[0.86, 0.74], [0.86, 1.9], [0.8, 2.12], [0.6, 2.36], [0.3, 2.5], [0.001, 2.54]]), K.glass, x, 0, z, { shadow: false }); const halo = put(G, new THREE.TorusGeometry(0.92, 0.012, 6, 72), K.cyan, x, 1.4, z, { rx: Math.PI / 2, shadow: false }); halo.userData.moves = true; halo.onBeforeRender = () => { halo.position.y = 1.55 + 0.7 * Math.sin(performance.now() * 0.0006); };
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6, px = x + Math.cos(a) * 1.32, pz = z + Math.sin(a) * 1.32; put(G, ring([[0.001, 0], [0.16, 0], [0.12, 0.05], [0.05, 0.2], [0.05, 0.7], [0.2, 0.8], [0.21, 0.84], [0.001, 0.84]]), kerb, px, 0, pz); put(G, ring([[0.17, 0.84], [0.17, 1.12], [0.1, 1.24], [0.001, 1.27]]), K.glass, px, 0, pz, { shadow: false }); W.add(['bell', 'star', 'fern', 'spire'][i], px, 0.83, pz, [0.6, 0.55, 0.24, 0.42][i], ['sky', 'gold', 'white', 'violet'][i], a); A.collider(px - 0.18, 0, pz - 0.18, 0.36, 1.2, 0.36); }
    W.flush(); A.interact.push({ pos: V(x - 1.7, 0, z), r: 1.3, text: 'Botanical station · read the leaf', act: 'note', arg: 'Every leaf aboard carries the same faint light in its veins as the Tree. The station can measure it. It cannot say where it comes from.' }); }
}
const LAB = [39.6, 23.6];
