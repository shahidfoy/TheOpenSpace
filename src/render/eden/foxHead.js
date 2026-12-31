import * as THREE from 'three';
import { lean } from '../lean.js';

// THE FOX'S HEAD, a piece of its own, carved far finer than its body: a broad face on a short tapering muzzle, a brow over each eye
// and a hollow before it, cheeks that sweep back, and round, thick-rimmed ears with the hair standing in them.
// (The clay it starts from is HEAD; fauna.js finds the skin; kitsune.js puts the fur on it.)

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const WHITE = new THREE.Color('#fbf4e9'), CREASE = new THREE.Color('#8d8296');
const both = (f) => [...f(-1), ...f(1)];
export const EYE = [0.0288, 0.3738, 0.0162];
// ['head', blend, centre, half-sizes] or ['head', blend, from, to, radius from, radius to]
export const HEAD = [
  ['head', 0.02, [0, 0.385, 0.208], [0.0525, 0.043, 0.048]], ['head', 0.022, [0, 0.3895, 0.232], [0.041, 0.0295, 0.0315]],
  ...both((s) => [
    ['head', 0.02, [s * 0.035, 0.3635, 0.211], [0.0325, 0.0242, 0.035]], ['head', 0.018, [s * 0.027, 0.3585, 0.2365], [0.0225, 0.0135, 0.0235]], // (the cheek, and the bone under the eye)
    ['head', 0.012, [s * 0.0125, 0.387, 0.254], [s * 0.047, 0.395, 0.227], 0.0048, 0.003], // (the brow, rising outward)
    ['head', 0.012, [s * 0.0078, 0.3498, 0.266], [0.0098, 0.0066, 0.0188]], ['head', 0.01, [s * 0.023, 0.3505, 0.229], [0.016, 0.0115, 0.022]], // (the lip; the muscle of the jaw)
  ]),
  ['head', 0.02, [0, 0.3685, 0.24], [0, 0.3562, 0.2835], 0.0176, 0.0074], ['head', 0.009, [0, 0.3485, 0.23], [0, 0.3452, 0.272], 0.0145, 0.0072],
];

// one lock of the coat: a blade that leaves the skin F at p, runs the way it is combed and comes to a point. put: what takes its corners
export function lock(F, grad, p, way, { len, w, lift, bow, nu, X, tint }, put, I, base) {
  const q = p.clone(), rows = [], c = new THREE.Color();
  for (let j = 0; j <= nu; j++) { const u = j / nu, n = grad(q), h = mix(-w * 0.34, lift, u ** 1.35); q.addScaledVector(n, h - F(q.x, q.y, q.z)); rows.push([q.clone(), n]); const t = way.clone().addScaledVector(n, -way.dot(n)).normalize(), side = n.clone().cross(t); t.addScaledVector(side, bow * (u - 0.4)).normalize(); q.addScaledVector(t, len / nu); }
  const nv = X.length;
  rows.forEach(([o, n], j) => {
    const u = j / nu, t = rows[Math.min(nu, j + 1)][0].clone().sub(rows[Math.max(0, j - 1)][0]).normalize(), sd = n.clone().cross(t).normalize(), up = t.clone().cross(sd), k = w * Math.sin(Math.min(1, u * 1.7 + 0.35) * Math.PI / 2) * Math.max(0.01, 1 - u ** 1.75) ** 0.92;
    for (const x of X) { const a = Math.abs(x), y = 0.44 * (1 - a ** 1.7) - 0.16 * a ** 4 + 0.075 * Math.cos(x * 6.3) * (1 - a), v = o.clone().addScaledVector(sd, x * k).addScaledVector(up, y * k), nn = up.clone().addScaledVector(sd, x * 0.95 + 0.4 * Math.sin(x * 6.3) * (1 - a)).normalize(); c.copy(CREASE).lerp(WHITE, sm(0, 0.42, u) * sm(1.12, 0.55, a)).multiplyScalar(tint); put(v, nn, c); }
  });
  // (across, then along: with up as the third that is always the same way round)
  for (let j = 0; j < nu; j++) for (let x = 0; x < nv - 1; x++) { const a = base + j * nv + x, b = a + 1, d = a + nv; I.push(a, d, b, b, d, d + 1); }
}
export const seeds = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const slope = (F, e = 0.0012) => (p) => V(F(p.x + e, p.y, p.z) - F(p.x - e, p.y, p.z), F(p.x, p.y + e, p.z) - F(p.x, p.y - e, p.z), F(p.x, p.y, p.z + e) - F(p.x, p.y, p.z - e)).normalize();
// a lock that hangs free: a flattened drop of a thing swept along a curve, broad side out, drawn to a point. Q: the curve's points; w: half its width
export function tress(Q, w, out, put, I, base, { thick = 0.4, nu = 20, nv = 14 } = {}) {
  const C = new THREE.CatmullRomCurve3(Q.map((q) => V(...q)), false, 'centripetal'), W = (t) => w * Math.sin(Math.min(1, t * 2.6 + 0.06) * Math.PI / 2) * Math.max(0, 1 - t ** 1.7) ** 0.86, c = new THREE.Color();
  for (let j = 0; j <= nu; j++) { const t = j / nu, p = C.getPoint(t), T = C.getTangent(t), O = out(p).clone(); O.addScaledVector(T, -O.dot(T)).normalize(); const S = O.clone().cross(T), r = Math.max(0.0003, W(t)), dr = (W(Math.min(1, t + 0.02)) - W(Math.max(0, t - 0.02))) / (0.04 * C.getLength());
    for (let i = 0; i <= nv; i++) { const a = (i / nv) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), cv = y > 0 ? Math.sin(x * 7.5 + t * 2.2) * y * sm(0.05, 0.3, t) : 0, v = p.clone().addScaledVector(S, x * r).addScaledVector(O, y * r * thick * (1 + 0.13 * cv)), n = S.clone().multiplyScalar(x * thick - (y > 0 ? 0.3 * Math.cos(x * 7.5 + t * 2.2) * y * sm(0.05, 0.3, t) : 0)).addScaledVector(O, y).normalize().addScaledVector(T, -dr * 0.8).normalize(); c.copy(CREASE).lerp(WHITE, mix(0.5, 1, sm(-0.75, 0.35, y) * mix(0.6, 1, sm(0, 0.3, t)) * (1 - 0.35 * Math.max(0, -cv)))); put(v, n, c); } }
  for (let j = 0; j < nu; j++) for (let i = 0; i < nv; i++) { const a = base + j * (nv + 1) + i, d = a + nv + 1; I.push(a, a + 1, d, a + 1, d + 1, d); }
}
const SIZE = () => (lean() ? { nu: 9, nv: 8 } : { nu: 22, nv: 16 });
// the mane: a few great locks from the throat, turning in long S's over one another down the chest; one flicks out at the side
const MANE = [
  [[-0.05, 0.342, 0.15], [-0.07, 0.3, 0.14], [-0.07, 0.25, 0.144], [-0.046, 0.2, 0.164], 0.027], [[0.05, 0.342, 0.152], [0.071, 0.3, 0.142], [0.072, 0.25, 0.146], [0.05, 0.196, 0.166], 0.027],
  [[-0.04, 0.34, 0.178], [-0.062, 0.292, 0.174], [-0.056, 0.236, 0.179], [-0.016, 0.172, 0.187], 0.031], [[0.044, 0.34, 0.178], [0.06, 0.294, 0.178], [0.046, 0.236, 0.188], [0.02, 0.168, 0.19], 0.031],
  [[-0.036, 0.342, 0.186], [-0.06, 0.306, 0.19], [-0.08, 0.279, 0.186], [-0.111, 0.281, 0.188], 0.02], [[-0.012, 0.338, 0.196], [-0.038, 0.29, 0.202], [-0.032, 0.224, 0.204], [0.014, 0.148, 0.19], 0.034],
  [[0.004, 0.348, 0.2], [0.004, 0.312, 0.206], [-0.016, 0.26, 0.21], [-0.02, 0.2, 0.198], 0.026],
  [[0.03, 0.342, 0.194], [0.026, 0.294, 0.212], [-0.01, 0.246, 0.214], [-0.012, 0.18, 0.2], 0.028], [[0.044, 0.33, 0.188], [0.054, 0.29, 0.196], [0.03, 0.246, 0.21], [0.034, 0.198, 0.202], 0.0145],
];
export function mane(F, P, N, K, I) { for (const q of MANE) tress(q.slice(0, 4), q[4], (p) => _o.set(p.x * 13, 0.15, 1), (v, n, c) => { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); K.push(c.r, c.g, c.b); }, I, P.length / 3, SIZE()); }
// THE CHEEKS: they run out into broad pointed tufts, one lying over the next, all of one piece with the face. Each: where it leaves
// the cheek, where it bends, its point; half its width; which way its broad side looks; how flat it is
const TUFTS = [
  [[0.04, 0.383, 0.209], [0.071, 0.381, 0.201], [0.099, 0.352, 0.196], 0.0145, [0.2, 0.4, 0.95], 0.5], [[0.043, 0.371, 0.216], [0.078, 0.367, 0.209], [0.087, 0.32, 0.205], 0.0155, [0.3, 0.1, 1], 0.5], [[0.032, 0.36, 0.226], [0.067, 0.355, 0.223], [0.05, 0.314, 0.221], 0.0145, [0.15, -0.1, 1], 0.5],
  [[0.042, 0.386, 0.19], [0.076, 0.372, 0.176], [0.084, 0.322, 0.168], 0.015, [1, 0.1, 0.1], 0.45], [[0.036, 0.375, 0.182], [0.067, 0.353, 0.163], [0.068, 0.302, 0.156], 0.015, [0.9, 0.1, -0.4], 0.45],
  [[0.018, 0.392, 0.176], [0.046, 0.368, 0.147], [0.047, 0.31, 0.138], 0.0165, [0.6, 0.1, -0.8], 0.45],
];
const LEAVES = TUFTS.map(([a, b, c, w, o, flat]) => { const at = (t, k) => a[k] * (1 - t) ** 2 + 2 * b[k] * t * (1 - t) + c[k] * t * t, A = V(...a), C = V(...c), M = V(at(0.5, 0), at(0.5, 1), at(0.5, 2)); return { a, w, flat, O: V(...o).normalize(), d: [0, 1, 2].map((k) => 2 * (b[k] - a[k])), e: [0, 1, 2].map((k) => a[k] - 2 * b[k] + c[k]), tip: C, way: C.clone().sub(V(...b)).normalize(), mid: M, far: Math.max(M.distanceTo(A), M.distanceTo(C)) + w }; });
function leaf(L, x, y, z) { // (x to the one side; the nearest place on the curve, then how far off it across and through)
  const q = Math.hypot(x - L.mid.x, y - L.mid.y, z - L.mid.z) - L.far; if (q > 0.016) return q;
  const X = x - L.a[0], Y = y - L.a[1], Z = z - L.a[2], [dx, dy, dz] = L.d, [ex, ey, ez] = L.e; let t = 0, bd = 9;
  for (let i = 0; i <= 8; i++) { const u = i / 8, v = (dx * u + ex * u * u - X) ** 2 + (dy * u + ey * u * u - Y) ** 2 + (dz * u + ez * u * u - Z) ** 2; if (v < bd) { bd = v; t = u; } }
  for (let i = 0; i < 3; i++) { const px = dx * t + ex * t * t - X, py = dy * t + ey * t * t - Y, pz = dz * t + ez * t * t - Z, tx = dx + 2 * ex * t, ty = dy + 2 * ey * t, tz = dz + 2 * ez * t, g = tx * tx + ty * ty + tz * tz + 2 * (px * ex + py * ey + pz * ez); t = Math.min(1, Math.max(0, t - (px * tx + py * ty + pz * tz) / Math.max(g, 1e-4))); }
  let px = X - dx * t - ex * t * t, py = Y - dy * t - ey * t * t, pz = Z - dz * t - ez * t * t, tx = dx + 2 * ex * t, ty = dy + 2 * ey * t, tz = dz + 2 * ez * t; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
  const o = L.O.x * tx + L.O.y * ty + L.O.z * tz; let nx = L.O.x - tx * o, ny = L.O.y - ty * o, nz = L.O.z - tz * o; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  const b = px * nx + py * ny + pz * nz, a = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - b * b)), f = L.flat, m = Math.hypot(a, b / f), g = m > 1e-6 ? Math.hypot(a, b / (f * f)) / m : 1 / f;
  return (m - L.w * Math.max(0, 1 - t ** 1.7) ** 0.9 - 0.0011) / g;
}
const soft = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const cheeks = (F) => (x, y, z) => { const d = F(x, y, z), ax = Math.abs(x); if (z > 0.245 || ax < 0.012 || d > 0.08) return d; let t = 9; for (const L of LEAVES) t = soft(t, leaf(L, ax, y, z), 0.0024); return soft(d, t, 0.01); };
const _o = new THREE.Vector3(), DEEP = new THREE.Color(0.1, 0.006, 0.014);
// the toes: four to a foot, each with its claw. at: the foot's bone and the middle of its toes
export function toes(P, N, K, I, each) {
  const nu = lean() ? 6 : 12, nv = lean() ? 6 : 10, c = new THREE.Color(), red = new THREE.Color(0.52, 0.01, 0.022);
  const drop = (o, r, f) => { const b = P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i / nu) * Math.PI * 2, e = (j / nv) * Math.PI, q = f(V(Math.sin(e) * Math.cos(a), Math.sin(e) * Math.sin(a), Math.cos(e)), c), n = V(q.x / r[0], q.y / r[1], q.z / r[2]).normalize(); P.push(o[0] + q.x * r[0], Math.max(0.0005, o[1] + q.y * r[1]), o[2] + q.z * r[2]); N.push(n.x, n.y, n.z); K.push(c.r, c.g, c.b); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i, d = q + nu + 1; I.push(q, d, q + 1, q + 1, d, d + 1); } };
  for (const [x, z, bone] of each) for (let t = 0; t < 4; t++) { const u = (t - 1.5) / 1.5, from = P.length / 3, ox = x + u * 0.0122, oz = z - u * u * 0.0045; drop([ox, 0.0098, oz], [0.0047, 0.0088, 0.0125], (q, k) => { k.copy(CREASE).lerp(WHITE, sm(-0.5, 0.4, q.y) * sm(1, 0.6, Math.abs(q.x))); return q; }); drop([ox, 0.0085, oz + 0.0122], [0.0021, 0.0034, 0.0078], (q, k) => { k.copy(red); q.y -= 0.7 * Math.max(0, q.z) ** 2; const s = 1 - 0.55 * Math.max(0, q.z); q.x *= s; return q; }); bone(from, P.length / 3); }
}
// how the face is combed: the way, and how long
function lie(x, y, z) {
  const ax = Math.abs(x), s = Math.sign(x) || 1, eye = Math.hypot(ax - EYE[0], (y - EYE[1]) * 1.15), out = sm(0.032, 0.056, ax) * sm(0.405, 0.38, y) * sm(0.262, 0.235, z), fall = mix(0.34, -1.25, sm(0.402, 0.338, y)), back = sm(0.2, 0.18, z), up = sm(0.36, 0.4, y) * sm(0.04, 0.02, ax);
  const lips = sm(0.345, 0.349, y + sm(0.01, 0.02, ax) * -0.004) * 1 + sm(0.262, 0.245, z), L = Math.min(1, lips) * mix(mix(0.0013, 0.0042, sm(0.285, 0.24, z)), 0.0062, Math.max(out, back * 0.6)) * mix(0.25, 1, sm(0.012, 0.019, z > 0.23 ? eye : 1));
  return [mix(s * mix(0.5, 1, sm(0.01, 0.03, ax)), 0, up * 0.7), mix(mix(fall, 0.7, up * sm(0.21, 0.24, z)), -0.8, back), -mix(0.55, 0.9, back), L];
}
// the ear, in its own place: 0 at its root, y up it, z out of its hollow
const EAR = (() => {
  const cap = (x, y, z, y0, y1, r0, r1, f, zz) => { const k = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return (Math.hypot(x, y - mix(y0, y1, k), (z - zz) * f) - mix(r0, r1, k) - 0.0028 * Math.sin(Math.PI * k ** 0.8)) / Math.sqrt(f); };
  return (x, y, z) => { const bend = 0.09 * y * y * 20, zz = z - bend, a = cap(x, y, zz, 0.008, 0.075, 0.0295, 0.0035, 1.8, 0), b = -cap(x, y, zz, 0.009, 0.07, 0.0238, 0.0014, 1.15, 0.0125), k = 0.005, h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
})();

let MADE = null;
// F: the shape of the whole animal; field, skin: fauna.js's tools
const hollow = (p) => { const k = Math.min(1, Math.max(0, (p.y - 0.009) / 0.061)), z = p.z - 1.8 * p.y * p.y; return sm(0.0022, 0.0002, (Math.hypot(p.x, p.y - mix(0.009, 0.07, k), (z - 0.0125) * 1.15) - mix(0.0238, 0.0014, k) - 0.0028 * Math.sin(Math.PI * k ** 0.8)) / 1.07) * sm(0.013, 0.007, z); }; // (is it in the cup of the ear)
// (the grid is too coarse for a fine point: the ends of the tufts are drawn out to one)
function point(G) { const { P } = G, p = V(), a = V(); for (let i = 0; i < P.length; i += 3) { const s = Math.sign(P[i]) || 1; p.set(Math.abs(P[i]), P[i + 1], P[i + 2]); for (const L of LEAVES) { a.copy(p).sub(L.tip); const l = a.dot(L.way), k = sm(-0.012, 0.0005, l); if (k <= 0 || a.addScaledVector(L.way, -l).length() > 0.006 || l > 0.004) continue; p.copy(L.tip).addScaledVector(L.way, l + 0.006 * k * k).addScaledVector(a, 1 - 0.85 * k); break; } P[i] = p.x * s; P[i + 1] = p.y; P[i + 2] = p.z; } return G; }
export function foxHead(F, headF, skin) {
  if (MADE) return MADE;
  const small = lean(), h = small ? 0.0034 : 0.002, lo = [-0.108, 0.292, 0.126], G = point(skin(headF, h, lo, [Math.ceil(0.216 / h), Math.ceil(0.15 / h), Math.ceil(0.19 / h)], 'fox-head')), c = new THREE.Color(), X = small ? [-1, 0, 1] : [-1, -0.5, 0, 0.5, 1];
  const shade = (S, p, n, d) => sm(-0.1, 0.85, S(p.x + n.x * d, p.y + n.y * d, p.z + n.z * d) / d); // (how open it lies: a crease is not)
  const head = (() => {
    const { P, N, I } = G, C = [], H = [];
    for (let i = 0; i < P.length; i += 3) {
      const p = V(P[i], P[i + 1], P[i + 2]), n = V(N[i], N[i + 1], N[i + 2]), a = Math.atan2(p.x, p.y - 0.345), r = Math.hypot(p.x, p.y - 0.345), g = Math.sin(a * 21 + 1.2 * Math.sin(r * 160 + a * 5)), cut = 0.5 * sm(0.032, 0.056, r) * sm(0.2, 0.235, p.z) * sm(0.012, 0.018, Math.hypot(Math.abs(p.x) - EYE[0], p.y - EYE[1])) * sm(0.1, -0.9, g), o = shade(headF, p, n, 0.013); // (strokes fan out from the nose over the brow)
      c.copy(CREASE).lerp(WHITE, mix(0.35, 1, o) * (1 - 0.4 * cut)); C.push(c.r, c.g, c.b); H.push(...lie(p.x, p.y, p.z));
    }
    return { P, N, C, I, H };
  })();
  const ear = skin(EAR, h, [-0.042, -0.026, -0.034], [Math.ceil(0.084 / h), Math.ceil(0.12 / h), Math.ceil(0.07 / h)], 'fox-ear'), ears = [-1, 1].map((s) => {
    const E = ear; const P = Array.from(E.P), N = Array.from(E.N), C = [], H = [], I = Array.from(E.I), R = seeds(s + 5), grad = slope(EAR), red = new THREE.Color(0.5, 0.012, 0.022);
    for (let i = 0; i < P.length; i += 3) { const p = V(P[i], P[i + 1], P[i + 2]), n = V(N[i], N[i + 1], N[i + 2]), o = shade(EAR, p, n, 0.014); const cup = hollow(p); c.copy(WHITE).lerp(CREASE, 0.75 * sm(0.015, 0.065, p.y)).lerp(red, Math.max(cup, sm(0.052, 0.074, p.y))).lerp(DEEP, sm(0.036, 0.068, p.y) * 0.96).multiplyScalar(1 - cup * 0.45 * sm(0.9, 0.3, o)).multiplyScalar(mix(0.72, 1, sm(-0.012, 0.02, p.y))); C.push(c.r, c.g, c.b); H.push(p.x * 6, 1, 0, (0.0018 + 0.0022 * sm(0.01, -0.02, p.y)) * (1 - 0.8 * cup)); }
    // (the hair in it: from the edge nearer the crown, lock over lock, up and across)
    // (two layers of feathers: the under one longer, reaching for the outer edge; the upper one short, in the gaps between)
    const nf = small ? 6 : 10; for (const [y, l, a, w, up2] of [0, 1].flatMap((q) => Array.from({ length: nf - q * 2 }, (_, i, k = (i + q * 0.5) / (nf - 1 - q)) => [mix(0.036, -0.013, k), (q ? 0.68 : 1) * mix(0.021, 0.036, Math.sin(k * 2.3)) * (0.82 + 0.36 * R()), mix(1.38, 0.12, k) + (R() - 0.5) * 0.2, (q ? 0.0036 : 0.0043) * (small ? 1.35 : 1), q * 0.0022]))) { const x0 = -s * mix(0.0205, 0.0075, sm(0, 0.056, y)), at = V(x0, y, 0.004 + up2 + y * y * 1.8), flat = (x, yy, z) => z - (0.004 + yy * yy * 1.8), up = () => V(0, 0, 1); lock(flat, up, at, V(s * Math.cos(a), Math.sin(a), 0), { len: l, w, lift: 0.0055 + up2, bow: s * 0.7, nu: 8, X, tint: 0.97 + R() * 0.04 }, (v, n, q) => { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(q.r, q.g, q.b); }, I, P.length / 3); }
    while (H.length < (P.length / 3) * 4) H.push(0, 0, 0, 0); return { P, N, C, I, H };
  });
  return (MADE = { head, ears });
}
