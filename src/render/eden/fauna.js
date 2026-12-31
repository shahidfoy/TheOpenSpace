import * as THREE from 'three';
import { baked } from './skins.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lean } from '../lean.js';
import { beans, catEar, catMat, FINE, lipY, MUZZLE } from './catCoat.js';
import { cheeks, EYE, foxHead, HEAD, mane, toes } from './foxHead.js';
import { FORM, skyGeo, skyMat } from './spiritForm.js';
import { brushGeo, brushMat, carved, COATS, dressed, furGeo, furMat, plain, SHUT, thin } from './kitsune.js';
import { POINTS, TAILS } from './tails.js';
import { seeded } from './treeOfLife.js';

// THE BODIES OF THE SHIP'S CATS AND ITS FOX. Each is one piece: a shape modelled as clay is (round masses laid over the bones and
// smoothed into each other: MASSES), its skin found over that and bound to the skeleton, so it bends at a shoulder without a
// seam. Over the skin stands a cat's coat, real strands in a dozen thin layers, short on the face and the paws, long on the chest
// and the tail, combed the way it grows. Then what makes it look back at you: wet eyes with a slit pupil and a dark rim, cupped
// ears, a nose, a mouth, whiskers. The fur is an animal's, the face an anime one: it beams with its eyes shut, its pupils go huge
// at what it wants, its brows come down, it blushes. The skeleton is petMoves.js; the shape is made once for all the cats.
// The fox's is its own: short, over a head carved finer than the rest (kitsune.js, foxHead.js).

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the clay. [bone, blend, from, to, radius from, radius to] or [bone, blend, centre, half-sizes]
const both = (f) => [...f(-1), ...f(1)];
function masses(fox, fluff) {
  const L = fox ? 1.0 : 1, T = fox ? 0.042 : 0.035, M = [
    ['chest', 0.03, [0, 0.238, 0.105], [0, 0.245, 0.045], fox ? 0.063 : 0.066, 0.062], ['waist', 0.03, [0, 0.245, 0.045], [0, 0.25, -0.045], 0.061, 0.0585], ['torso', 0.03, [0, 0.25, -0.045], [0, 0.25, -0.12], fox ? 0.056 : 0.059, 0.058], ['hips', 0.03, [0, 0.247, -0.15], [0.055, 0.056, 0.052]],
    ['chest', 0.03, [0, 0.215, 0.14], [0.046, 0.05, 0.04]], ['neck', 0.028, [0, 0.265, 0.125], [0, 0.352, 0.205], fox ? 0.05 : 0.059, fox ? 0.037 : 0.045],
    ...both((s) => [
      ['f' + s, 0.022, [s * 0.036, 0.232, 0.125], [s * 0.041, 0.135, 0.116], 0.036, 0.0205], ['F' + s, 0.012, [s * 0.041, 0.13, 0.116], [s * 0.042, 0.036, 0.122], 0.0195, 0.0142], ['P' + s, 0.01, [s * 0.042, fox ? 0.0165 : 0.0185, 0.124], [s * 0.043, fox ? 0.0155 : 0.0175, 0.145], fox ? 0.0165 : 0.0188, fox ? 0.0148 : 0.0192], ...(fox ? [] : [-1, 0, 1]).map((k) => ['P' + s, 0.005, [s * 0.043 + k * 0.0102, 0.012, 0.1595 - Math.abs(k) * 0.0045], [0.0076, 0.0095, 0.0098]]),
      ['b' + s, 0.024, [s * 0.041, 0.226, -0.135], [s * 0.05, 0.152, -0.108], 0.047, fox ? 0.043 : 0.029], ['B' + s, 0.014, [s * 0.05, 0.14, -0.112], [s * 0.05, 0.07, -0.152], 0.0255, 0.0148], ['C' + s, 0.01, [s * 0.05, 0.07, -0.152], [s * 0.05, 0.022, -0.146], 0.0142, 0.0138], ['E' + s, 0.01, [s * 0.05, 0.0155, -0.146], [s * 0.05, 0.015, -0.108], 0.0148, fox ? 0.0148 : 0.018], ...(fox ? [] : [-1, 0, 1]).map((k) => ['E' + s, 0.005, [s * 0.05 + k * 0.01, 0.012, -0.0925 - Math.abs(k) * 0.0045], [0.0074, 0.0092, 0.0096]]),
    ]),
    ...Array.from({ length: fox ? 0 : 10 }, (_, i) => { const u = i / 9, r = (q) => (fox ? 0.014 + 0.018 * Math.sin(Math.min(1, q * 1.05) * Math.PI * 0.84) : fluff ? 0.0165 + 0.017 * Math.sin(Math.min(1, q) * Math.PI * 0.86) : 0.0158 - q * 0.0026); return ['t' + i, i ? 0.006 : 0.022, [0, 0.27, -0.18 - i * T], [0, 0.27, -0.18 - (i + 1) * T], r(u), r(u + 0.111)]; }),
    ...(fox ? HEAD
      : [['head', 0.02, [0, 0.377, 0.22], [0.0585, 0.05, 0.053]], ...both((s) => [['head', 0.016, [s * 0.031, 0.3565, 0.234], [0.0275, 0.0235, 0.027]], ['head', 0.009, [s * 0.0122, 0.3552, 0.2705], [0.0152, 0.0112, 0.0135]]]), ['head', 0.007, [0, 0.3428, 0.2625], [0.0138, 0.0092, 0.0128]], ['head', 0.014, [0, 0.383, 0.252], [0, 0.3635, 0.2755], 0.0165, 0.0085]]),
    ...(fox ? [['chest', 0.03, [0, 0.262, 0.146], [0.058, 0.068, 0.054]], ['chest', 0.02, [0, 0.25, 0.165], [-0.012, 0.178, 0.178], 0.036, 0.007], ['neck', 0.03, [0, 0.318, 0.175], [0.05, 0.045, 0.045]], ...both((s) => [['b' + s, 0.024, [s * 0.052, 0.186, -0.118], [0.036, 0.06, 0.056]]])] : []),
    ...(fluff ? [['chest', 0.03, [0, 0.268, 0.142], [0.064, 0.056, 0.05]], ['chest', 0.03, [0, 0.215, 0.15], [0.05, 0.05, 0.04]], ['hips', 0.03, [0, 0.237, -0.15], [0.064, 0.062, 0.058]], ...both((s) => [['head', 0.014, [s * 0.043, 0.3515, 0.222], [0.025, 0.022, 0.024]], ['b' + s, 0.024, [s * 0.05, 0.2, -0.135], [0.036, 0.045, 0.042]]])] : []),
  ];
  const slim = (bone) => (!fox || bone === 'head' ? 1 : /^b/.test(bone) ? 0.94 : /^[fFBC]/.test(bone) ? 0.82 : bone === 'neck' ? 0.94 : bone === 'chest' ? 0.9 : 0.99); // (a fox is finer made than a cat)
  return M.map(([bone, k, a, b, r0, r1]) => { const q = slim(bone); return r0 === undefined ? { bone, k, a, b: b.map((v) => v * q), e: true } : { bone, k, a, b, r0: r0 * q, r1: r1 * q, e: false }; });
}
const SPINE = new Set(['hips', 'torso', 'waist', 'chest', 'neck']); // (what bends long and soft)
// how far a point is from one of them
const one = (m, x, y, z) => {
  if (m.e) { const px = x - m.a[0], py = y - m.a[1], pz = z - m.a[2], [rx, ry, rz] = m.b, k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz)); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; }
  const ax = m.b[0] - m.a[0], ay = m.b[1] - m.a[1], az = m.b[2] - m.a[2], px = x - m.a[0], py = y - m.a[1], pz = z - m.a[2], t = Math.min(1, Math.max(0, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az))); return Math.hypot(px - ax * t, py - ay * t, pz - az * t) - (m.r0 + (m.r1 - m.r0) * t);
};
const field = (M) => (x, y, z) => { let d = 9; for (const m of M) { const q = one(m, x, y, z), h = Math.max(m.k - Math.abs(d - q), 0) / m.k; d = Math.min(d, q) - h * h * m.k * 0.25; } return d; };

// a skin over any shape: a grid cut where the shape passes through, each point then drawn onto it exactly. lo: its corner; n: how many cells
// name: what it is of, to look for it among those found beforehand (skins.js); told: hears of each one found here
let told = null; export const listen = (f) => { told = f; };
function skin(F, h, lo, n, name) {
  const had = name && !told && baked(name, h, n); if (had) return had; const S = find(F, h, lo, n); told?.(name, h, n, S, F); return S;
}
function find(F, h, lo, n) {
  const [nx, ny, nz] = n, G = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, B = 4, far = h * B * 0.87 + 0.02;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const c = F(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), skip = Math.abs(c) > far; for (let c2 = k; c2 < Math.min(nz, k + B); c2++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) G[at(a, b, c2)] = skip ? c : F(lo[0] + a * h, lo[1] + b * h, lo[2] + c2 * h); }
  const P = [], I = [], id = new Int32Array(nx * ny * nz).fill(-1), E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], q = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0; for (let c = 0; c < 8; c++) { q[c] = G[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (q[c] < 0) s |= 1 << c; } if (!s || s === 255) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if ((q[a] < 0) !== (q[b] < 0)) { const t = q[a] / (q[a] - q[b]); x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); m++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h);
    // (a face for every edge of the grid it crosses)
    if (i && j && k) { const in0 = G[at(i, j, k)] < 0, quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (in0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); }, g = (a, b, c) => id[at(i - a, j - b, k - c)];
      if (in0 !== G[at(i + 1, j, k)] < 0) quad(g(0, 1, 1), g(0, 0, 1), g(0, 0, 0), g(0, 1, 0)); if (in0 !== G[at(i, j + 1, k)] < 0) quad(g(1, 0, 1), g(1, 0, 0), g(0, 0, 0), g(0, 0, 1)); if (in0 !== G[at(i, j, k + 1)] < 0) quad(g(1, 1, 0), g(0, 1, 0), g(0, 0, 0), g(1, 0, 0)); }
  }
  const N = new Float32Array(P.length), e = 0.0012, grad = (x, y, z) => { const a = F(x + e, y, z) - F(x - e, y, z), b = F(x, y + e, z) - F(x, y - e, z), c = F(x, y, z + e) - F(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  for (let v = 0; v < P.length; v += 3) {
    for (let r = 0; r < 2; r++) { const d = F(P[v], P[v + 1], P[v + 2]), g = grad(P[v], P[v + 1], P[v + 2]); for (let c = 0; c < 3; c++) P[v + c] -= g[c] * d * 0.9; }
    N.set(grad(P[v], P[v + 1], P[v + 2]), v);
  }
  // (which way round the faces go, asked of the first good one)
  { let up = 0; for (let i = 0; i < Math.min(I.length, 3000); i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((q) => V(P[q * 3], P[q * 3 + 1], P[q * 3 + 2])), f = b.sub(a).cross(c.sub(a)); up += Math.sign(f.x * N[I[i] * 3] + f.y * N[I[i] * 3 + 1] + f.z * N[I[i] * 3 + 2]); } if (up < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; }
  return { P, N, I };
}
// the skin of the whole animal, and what of it hangs on which bone
const SHAPE = {};
function shape(fox, fluff) {
  const key = fox ? 'fox' : fluff ? 'fluffy' : 'cat'; if (SHAPE[key]) return SHAPE[key];
  const all = masses(fox, fluff), eye = fox ? EYE : [0.0272, 0.3752, 0.0197], F0 = field(all), M = fox ? all.filter((m) => m.bone !== 'head') : all; // (the fox's head is a piece of its own, foxHead.js)
  // (the sockets: a shallow hollow each side of the nose for the eyes to sit in, under a brow)
  let ez = 0.42; for (let i = 0; i < 80; i++) { const d = F0(eye[0], eye[1], ez); if (d < 0.0003) break; ez -= d * 0.8; } const ro = eye[2] * 0.95, oz = ez + ro - (fox ? 0.0054 : 0.0042), ox = eye[0] + 0.004;
  const F = (x, y, z) => { const d = F0(x, y, z); return socket(d, x, y, z); }, socket = (d, x, y, z) => { if (z < 0.2 || y < 0.33) return d; const dx = Math.abs(x) - ox, dy = y - eye[1], q = ro - (fox ? Math.hypot((dx * 0.95 + dy * 0.31) / 1.34, (dy * 0.95 - dx * 0.31) * 1.12, z - oz) : Math.hypot(dx, dy * 1.05, z - oz)) /* (the fox's is an almond, set aslant) */, k = 0.007, w = Math.max(k - Math.abs(d - q), 0) / k; return Math.max(d, q) + w * w * k * 0.25; }, h = lean() ? (fox ? 0.0072 : 0.0092) : fox ? 0.0046 : 0.0058, lo = [-0.125, -0.012, fox ? -0.65 : -0.57], n = [Math.ceil(0.25 / h), Math.ceil(0.47 / h), Math.ceil(((fox ? 0.35 : 0.31) - lo[2]) / h)], { P, N, I } = skin(fox ? field(M) : F, h, lo, n, key), HF = fox && cheeks(field(all.filter((m) => m.bone === 'head')));
  const names = [...new Set(M.map((m) => m.bone))], SI = [], SW = [];
  for (let v = 0; v < P.length; v += 3) {
    const D = {}; for (const m of M) D[m.bone] = Math.min(D[m.bone] ?? 9, one(m, P[v], P[v + 1], P[v + 2])); if (!fox) { const e = Math.hypot(...MUZZLE[0].map((c, i) => (P[v + i] - c) / MUZZLE[1][i])), far = 0.06 * sm(1.7, 1.15, e); for (const b in D) if (b !== 'head') D[b] += far; } /* (all the muzzle is the head's: the jaw closes against it) */ const L = Object.entries(D).sort((a, b) => a[1] - b[1]).slice(0, 4), w = L.map(([b, d]) => Math.exp(-(d - L[0][1]) / (SPINE.has(b) && SPINE.has(L[0][0]) ? 0.021 : 0.0115))), t = w.reduce((a, b) => a + b, 0); L.forEach(([b], i) => { SI.push(names.indexOf(b)); SW.push(w[i] / t); });
  }
  // (and over the fox's chest its mane, which goes with the neck above and the chest below)
  const nb = P.length / 3, K = [], nN = Array.from(N); if (fox) { mane(field(M), P, nN, K, I); for (let v = nb * 3; v < P.length; v += 3) { const w = sm(0.225, 0.325, P[v + 1]); SI.push(names.indexOf('neck'), names.indexOf('chest'), 0, 0); SW.push(w, 1 - w, 0, 0); }
    toes(P, nN, K, I, [-1, 1].flatMap((s) => [['P' + s, 0.043, 0.152], ['E' + s, 0.05, -0.1]].map(([b, x, z]) => [s * x, z, (i, e) => { for (; i < e; i++) { SI.push(names.indexOf(b), 0, 0, 0); SW.push(1, 0, 0, 0); } }]))); }
  return (SHAPE[key] = { P, N: fox ? new Float32Array(nN) : N, I, SI, SW, K, nb, names, F, eye, headF: HF && ((x, y, z) => socket(HF(x, y, z), x, y, z)) });
}

// ---------------------------------------------------------------- the mouth
// The head and the jaw are one shape, a closed muzzle, parted along the lip (lipY, MUZZLE: catCoat.js): shut, they are whole again
// and the mouth is only the fold between them. The jaw turns on its hinge and is hollowed for the tongue.
const MOUTH = { hinge: [0, 0.3505, 0.234], tray: [[0, 0.3478, 0.2575], [0.0165, 0.0078, 0.0185]] };
const JAW = {};
function jawShape(fluff) {
  const key = fluff ? 'fluffy' : 'cat'; if (JAW[key]) return JAW[key];
  const S = shape(false, fluff), egg = { a: MUZZLE[0], b: MUZZLE[1].map((v) => v * 1.05), e: true }, bowl = { a: MOUTH.tray[0], b: MOUTH.tray[1], e: true }, tray = (x, y, z) => one(bowl, x, y, z);
  const F = (x, y, z) => Math.max(S.F(x, y, z), one(egg, x, y, z), y - Math.min(0.351, lipY(x)), -Math.max(tray(x, y, z), S.F(x, y, z) + 0.0017)), h = lean() ? 0.0024 : 0.0015, lo = [-0.027, 0.324, 0.232], G = skin(F, h, lo, [Math.ceil(0.054 / h), Math.ceil(0.036 / h), Math.ceil(0.062 / h)], `jaw-${key}`);
  // (which of it is bare: the hollow, all gum, 1; and what is only seen when it opens, the lip's edge and the back, 2)
  const bare = new Float32Array(G.P.length / 3); for (let i = 0; i < bare.length; i++) { const [x, y, z] = [G.P[i * 3], G.P[i * 3 + 1], G.P[i * 3 + 2]]; bare[i] = S.F(x, y, z) > -0.0014 ? 0 : tray(x, y, z) < 0.0006 ? 1 : 2; }
  return (JAW[key] = { ...G, bare, eye: S.eye });
}

// ---------------------------------------------------------------- the coat
const LAYERS = (long) => (lean() ? 5 : 14) + (long ? (lean() ? 2 : 8) : 0);
const coatMat = (uBlush, uGrin, C) => catMat({ uBlush, uGrin, C, part: 1 }); // (catCoat.js)

// how the hair lies and how long it is, and what colour, at a point of the skin
function dress(S, C, fox) {
  const n = S.P.length / 3, col = new Float32Array(n * 3), hair = new Float32Array(n * 4), c = new THREE.Color(), k = new THREE.Color(), [ex, ey] = S.eye;
  for (let i = 0; i < n; i++) {
    const x = S.P[i * 3], y = S.P[i * 3 + 1], z = S.P[i * 3 + 2], ny = S.N[i * 3 + 1], ax = Math.abs(x), head = y > 0.318 && z > 0.155, tail = z < -0.2 && y > 0.2, leg = y < 0.175 && !tail, low = y < 0.1 && !tail;
    c.set(C.fur(x, y - 0.235, z)); const under = sm(-0.25, -0.75, ny) * (head || tail ? 0 : 1) * sm(0.16, 0.2, y), bib = sm(0.10, 0.15, z) * sm(0.33, 0.27, y) * sm(0.17, 0.2, y) * sm(0.05, 0.028, ax);
    c.lerp(k.set(C.chest), Math.max(under, bib) * 0.95);
    if (tail) { const u = (-0.18 - z) / (fox ? 0.42 : 0.35); if (C.point && !fox) c.set(C.point); if (C.tip) c.lerp(k.set(C.tip), sm(0.7, 0.8, u + Math.sin(x * 160 + y * 90) * 0.02)); }
    if (low && (C.point || C.socks)) c.lerp(k.set(C.point || C.socks), C.point ? sm(0.135, 0.085, y) : sm(0.05, 0.035, y)); else if (low && !C.point) c.lerp(k.set(C.chest), sm(0.045, 0.03, y) * (C.chest === '#3a3643' ? 0 : 1));
    if (head) {
      const front = sm(0.232, 0.262, z);
      if (fox) { c.lerp(k.set('#fff4e6'), Math.max(sm(0.36, 0.348, y - (z - 0.25) * -0.06) * sm(0.2, 0.225, z), sm(0.024, 0.036, ax) * sm(0.368, 0.356, y) * sm(0.215, 0.235, z))); }
      else if (C.point) c.lerp(k.set(C.point), sm(0.05, 0.029, Math.hypot(x * 0.92, (y - 0.366) * (y > 0.366 ? 1.05 : 0.8), (z - 0.272) * 0.55)) * 0.97); else c.lerp(k.set(C.chest), Math.max(front * sm(0.367, 0.357, y), sm(0.335, 0.325, y)));
      const e = Math.hypot((ax - ex) * 0.92, y - ey) / S.eye[2]; if (z > 0.235) { if (fox) c.lerp(k.set('#7a2018'), sm(1.22, 0.98, e) * 0.55); }
    }
    col.set([c.r, c.g, c.b], i * 3);
    let L = 0.0135, f; // (combed back along the body and down; on the head away from the nose; on the legs down; on the tail out)
    if (tail) { const u = Math.min(1, (-0.18 - z) / (fox ? 0.42 : 0.35)); L = fox ? 0.014 + 0.036 * Math.sin(Math.min(1, u * 1.02) * Math.PI * 0.85) : 0.0125 + 0.004 * u; f = [0, 0, -1.2]; }
    else if (head) { const e = Math.hypot(ax - ex, y - ey) / S.eye[2], d = V(x, y - 0.36, z - (fox ? 0.33 : 0.285)).normalize(); L = mix(0.0022, fox ? 0.013 : 0.0098, sm(fox ? 0.3 : 0.27, fox ? 0.235 : 0.215, z)) * sm(0.86, 1.5, e + (z < 0.225 ? 9 : 0)); if (fox) { if (ax > 0.036 && y < 0.37) L += 0.013; } else L += 0.006 * sm(0.03, 0.048, ax) * sm(0.378, 0.358, y); f = [d.x * 0.9, d.y * 0.7 - 0.25, d.z * 1.1]; }
    else if (leg) { L = mix(0.0026, 0.0085, sm(0.05, 0.16, y)); f = [0, -1.1, -0.25]; }
    else { L = 0.0098 + (z > 0.09 ? 0.008 * sm(0.3, 0.23, y) : 0) + under * 0.004 + (y > 0.3 ? 0.004 : 0); f = [0, -0.45, -0.95]; }
    if (fox && !tail && !leg) { const m = Math.max(sm(0.335, 0.3, y) * sm(0.19, 0.24, y) * sm(0.07, 0.12, z), sm(0.352, 0.335, y) * sm(0.245, 0.215, z) * sm(0.1, 0.15, z)); L += 0.03 * m; f = [f[0] + Math.sign(x) * 0.3 * m, mix(f[1], -0.95, m), mix(f[2], 0.05, m)]; } // (a mane)
    if (C.fluff) { const ruff = sm(0.27, 0.32, y) * sm(0.235, 0.2, z) * (z > 0.08 ? 1 : 0), chest = sm(0.1, 0.15, z) * sm(0.34, 0.28, y) * sm(0.12, 0.2, y), cheek = head ? sm(0.03, 0.046, ax) * sm(0.385, 0.365, y) : 0; // (a long-haired cat: a ruff, a deep shirt front, full cheeks, breeches and a plume)
      if (tail) { const u = Math.min(1, (-0.18 - z) / 0.35); L = 0.018 + 0.036 * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.88); f = [0, -0.25, -0.75]; } else if (head) { L *= 1 + 0.5 * sm(0.26, 0.22, z) * sm(0.4, 0.375, y) - 0.25 * sm(0.385, 0.405, y); L += cheek * 0.015 * sm(0.262, 0.235, z); } else if (leg) L = mix(L * 1.35, 0.024, sm(0.07, 0.16, y)); else L = L * 1.7 + 0.03 * Math.max(ruff, chest); if (C.fluff && !tail && !head && !leg) f = [Math.sign(x) * 0.35 * Math.max(ruff, chest), -0.75, mix(-0.8, 0.25, Math.max(ruff, chest))]; }
    if (C.fluff && !head && y > 0.24 && z > 0.12) L = Math.min(L, mix(0.004, L, sm(2.6, 5.6, Math.hypot(...MUZZLE[0].map((q, j) => (S.P[i * 3 + j] - q) / MUZZLE[1][j])))));
    if (head && !fox) { const e = Math.hypot(...MUZZLE[0].map((q, j) => (S.P[i * 3 + j] - q) / MUZZLE[1][j])); L = mix(Math.min(L, 0.0024), L, sm(1.0, 1.55, e)); } // (short about the mouth, so that nothing hangs in it)
    hair.set([...f, L], i * 4);
  }
  return { col, hair };
}

// ---------------------------------------------------------------- eyes, ears, nose, mouth, whiskers
function eyeMat(hue, fox, U) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), h = new THREE.Color(hue).convertLinearToSRGB(), css = (k, a = 1, w = 0) => `rgba(${[h.r, h.g, h.b].map((q) => Math.round(255 * Math.min(1, q * k + w))).join()},${a})`, R = seeded(7), I = 196; g.fillStyle = '#120c0a'; g.fillRect(0, 0, 512, 512);
  // the iris: pale round the pupil, its own colour, then dark at the rim; fine threads running out through it, no two the same
  const G = g.createRadialGradient(256, 262, 30, 256, 256, I); G.addColorStop(0, css(1.0, 1, 0.12)); G.addColorStop(0.35, css(1.02, 1, 0.03)); G.addColorStop(0.7, css(0.78)); G.addColorStop(0.9, css(0.45)); G.addColorStop(1, css(0.12)); g.fillStyle = G; g.beginPath(); g.arc(256, 256, I, 0, 7); g.fill(); g.lineCap = 'round';
  for (let i = 0; i < 420; i++) { const a = R() * 6.283, r0 = 40 + R() * 70, r1 = r0 + 25 + R() * 75, b = a + (R() - 0.5) * 0.07; g.strokeStyle = R() < 0.5 ? css(1.25, 0.16, 0.12) : css(0.35, 0.16); g.lineWidth = 0.8 + R() * 1.6; g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(b) * Math.min(I - 6, r1), 256 + Math.sin(b) * Math.min(I - 6, r1)); g.stroke(); }
  // the pupil, drawn to a point above and below
  const pw = fox ? 26 : 70, ph = fox ? 128 : 134, slit = (k) => { g.beginPath(); g.moveTo(256, 256 - ph * k); g.bezierCurveTo(256 + pw * k * 1.25, 256 - ph * 0.42, 256 + pw * k * 1.25, 256 + ph * 0.42, 256, 256 + ph * k); g.bezierCurveTo(256 - pw * k * 1.25, 256 + ph * 0.42, 256 - pw * k * 1.25, 256 - ph * 0.42, 256, 256 - ph * k); g.fill(); }; g.fillStyle = 'rgba(8,5,4,0.35)'; slit(1.07); g.fillStyle = '#040304'; slit(1);
  // (the shade of the upper lid, and what the room puts in it)
  const L = g.createLinearGradient(0, 80, 0, 300); L.addColorStop(0, 'rgba(6,4,6,0.75)'); L.addColorStop(1, 'rgba(6,4,6,0)'); g.fillStyle = L; g.fillRect(0, 0, 512, 512); g.filter = 'blur(3px)'; g.filter = 'blur(9px)'; g.fillStyle = css(1.3, 0.4, 0.2); g.beginPath(); g.ellipse(290, 350, 62, 22, -0.25, 0, 7); g.fill(); g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: fox ? 0.3 : 0.3, roughness: fox ? 0.4 : 0.85, metalness: 0, envMapIntensity: fox ? 0.25 : 0.3 });
  // (uWide: the pupil opens, round and deep, and the light in the eye with it; uStar: more lights still)
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { uSlit: { value: fox ? 0.3 : 0.46 } }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWide, uStar, uSlit, uGal, uLit; float glint(vec2 p, vec2 r){ return 1.0 - smoothstep(0.72, 1.12, length(p / r)); }')
    .replace('#include <map_fragment>', `if (uGal > 0.3 && vMapUv.x < 0.02) discard; vec2 eU = vMapUv - 0.5; float gl = max(glint(eU - vec2(-0.086, 0.129), vec2(0.041, 0.049) * (1.0 + 0.75 * uWide)), max(glint(eU - vec2(0.1, -0.095), vec2(0.03) * uWide + 0.0001), glint(eU - vec2(-0.03, -0.17), vec2(0.021) * uStar + 0.0001))); eU.x *= mix(1.0, uSlit, uWide * smoothstep(0.37, 0.12, length(eU))); eU += 0.5; diffuseColor *= texture2D(map, eU); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), gl);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, eU).rgb * (1.0 + 0.8 * uStar); totalEmissiveRadiance += vec3(gl * 0.55) + diffuseColor.rgb * uLit; totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.55, 1.5, 1.9), uGal * 0.9);'); }; m.customProgramCacheKey = () => 'eden-eye'; return m;
}
// the lids have the same short fur as the face round them, in layers, thinning out to bare skin at the rim
function lidMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 aLid; attribute float aShell; varying vec4 vLid;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
      float grow = smoothstep(0.06, 0.3, aLid.z) * 0.0052; vLid = vec4(aLid.xy, aShell, grow); transformed += (normalize(position) + vec3(0.0, -0.45 * aShell, 0.0)) * grow * aShell;`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec4 vLid;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 g = vLid.xy / vec2(0.0009, 0.0011), id = floor(g); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(h * 57.31); vec2 q = fract(g) - 0.5 - (vec2(h, h2) - 0.5) * 0.4;
      if (vLid.z > 0.0) { float tall = 0.5 + 0.5 * h; if (vLid.w < 0.0004 || vLid.z > tall || length(q) > 0.62 * (1.0 - 0.7 * vLid.z / tall)) discard; }
      diffuseColor.rgb *= mix(1.0, (0.82 + 0.4 * vLid.z) * (0.9 + 0.2 * h2), smoothstep(0.0002, 0.002, vLid.w));`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  }; m.customProgramCacheKey = () => 'eden-lid'; return m;
}
// THE LIDS: two pieces of skin lying on the ball and running back under the fur, leaving an almond open between them, its outer
// corner a little higher than the inner, with a thin dark rim. set(open, joy, brow) draws them together: shut, they meet along a line
// that dips, or in joy one that arches; brow brings the inner corners down (> 0: intent) or up (< 0: pleading)
// (the fox's lie flat and run in under the skin; drawn with a brush: a thick dark line over the eye, out past its corner, a thin one under)
const LINED = [[0, 1.0], [0.05, 1.05], [0.13, 1.06], [0.2, 1.065], [0.32, 1.065], [0.45, 1.06], [0.6, 1.045], [0.8, 1.02], [1, 1.0]], along = (fox, k, u, t) => (!fox || t > 0.5 ? t : k ? t * 0.5 : t * (0.75 + 0.35 * Math.max(-1, Math.min(1.4, u))));
const INKED = new THREE.Color('#1a100e').toArray();
const LIDS = [[0, 0.99], [0.04, 1.06], [0.11, 1.075], [0.17, 1.065], [0.62, 1.04], [1, 1.0]], COLS = 28;
function lids(r, s, fox, tint) {
  const LID = fox ? LINED : LIDS;
  const W = fox ? 0.98 : 0.86, up = fox ? 0.66 : 0.74, dn = fox ? 0.46 : 0.52, tilt = fox ? 0.47 : 0.15, n = LID.length, P = new Float32Array(2 * n * (COLS + 1) * 3), Cc = new Float32Array(P.length), I = [], g = new THREE.InstancedBufferGeometry(), ly = lean() ? 4 : 9, F = []; let was = 9, wj = 9, wb = 9; for (let k = 0; k < 2; k++) for (const [t] of LID) for (let i = 0; i <= COLS; i++) F.push(((i / COLS) * 4 - 2) * W * r, (t + k * 3) * 1.2 * r, t);
  g.setAttribute('aLid', new THREE.Float32BufferAttribute(F, 3)); g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: ly }, (_, i) => i / (ly - 1))), 1)); g.instanceCount = ly;
  for (let k = 0; k < 2; k++) for (let j = 0; j < n - 1; j++) for (let i = 0; i < COLS; i++) { const q = (k * n + j) * (COLS + 1) + i, d = q + COLS + 1; if ((k === 0) === (s > 0)) I.push(q, q + 1, d, q + 1, d + 1, d); else I.push(q, d, q + 1, q + 1, d, d + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.setIndex(I);
  const set = (o, joy = 0, brow = 0) => { o = Math.min(1.25, Math.max(0, o)); if (Math.abs(o - was) + Math.abs(joy - wj) + Math.abs(brow - wb) < 0.012) return; was = o; wj = joy; wb = brow; let c = 0;
    for (let k = 0; k < 2; k++) for (const [t, w] of LID) for (let i = 0; i <= COLS; i++) { const u = (i / COLS) * 4 - 2, l = u * W, in_ = Math.max(0, 1 - u * u), base = tilt * Math.max(-1, Math.min(1, u)), shut = base * (1 - joy) + mix(-0.3 * in_, 0.46 * in_ ** 0.8 - 0.3, joy), e = k ? mix(shut, base - dn * in_ ** (fox ? 1.05 : 0.8), o) : mix(shut, base + up * in_ ** (fox ? 0.92 : 0.58) * (fox ? 1 + 0.16 * u : 1), o) - brow * o * (0.3 - 0.34 * u) * in_ ** 0.4, a = mix(e, k ? -1.5 : 1.5, along(fox, k, u, t)), R = r * w; P[c++] = s * R * Math.sin(l) * Math.cos(a); P[c++] = R * Math.sin(a); P[c++] = R * Math.cos(l) * Math.cos(a); }
    // (the fox's are painted as they move: black right up to the brow when open, and shut, white with one dark line where they meet)
    if (fox) { let i3 = 0; const wide = sm(0.1, 0.7, o); for (let k = 0; k < 2; k++) LID.forEach(([t], j) => { for (let i = 0; i <= COLS; i++, i3 += 3) { const v = (i / COLS) * 4 - 2, u = Math.abs(v), b = k ? (j < 2 ? 0.97 : j === 2 ? 0.5 : 0) * sm(1.12, 1.0, u) : 0.98 * sm(0.09, 0, t - mix(0.12, 0.5 + 0.3 * sm(-0.9, 0.6, v), wide)) * (v > 0 ? sm(1.62, 1.5, u) : sm(1.12, 1.0, u)); Cc[i3] = mix(0.95, INKED[0], b); Cc[i3 + 1] = mix(0.91, INKED[1], b); Cc[i3 + 2] = mix(0.9, INKED[2], b); } }); g.attributes.color.needsUpdate = true; }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); };
  set(1); if (!fox) { let c = 0; const q = new THREE.Color(), d = new THREE.Color('#1a100e'); for (let k = 0; k < 2; k++) LID.forEach(([t], j) => { for (let i = 0; i <= COLS; i++, c += 3) { const v = (i / COLS) * 4 - 2, u = Math.abs(v); tint(q, P[c], P[c + 1], P[c + 2], k); q.lerp(d, (j < 2 ? 0.97 : j === 2 ? (k ? 0.1 : 0.95) : 0) * (v > 0 && !k ? sm(1.3, 1.08, u) : sm(1.15, 0.95, u))); Cc.set([q.r, q.g, q.b], c); } }); }
  return { g, set };
}
function eyeGeo(r) { const g = new THREE.SphereGeometry(r, 24, 18), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getZ(i) > -r * 0.2 ? 0.5 + (p.getX(i) / r) * 0.47 : 0, p.getZ(i) > -r * 0.2 ? 0.5 + (p.getY(i) / r) * 0.47 : 0); return g; }
const worked = (g) => { g.parameters = undefined; g.type = 'BufferGeometry'; return g; }; // (else kit.js smoothen takes it for the plain ball it was cut from)
let wetM = null, wallM = null, toothM = null, lidM = null, beanG = null, hairM = null;
const beanM = {};
const strand = (pts, r) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, r, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 5) / 8, c = new THREE.CatmullRomCurve3(pts).getPoint(t), k = 1 - t * 0.8; p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); } return g; };

// (how far forward its brow stands at a height)
const crown = (S, y) => { let z = 0.42; for (let i = 0; i < 80; i++) { const d = S.F(0, y, z); if (d < 0.0003) break; z -= d * 0.8; } return z; };
// J: its joints by name (torso, hips, neck, head, f-1.. front thighs, F shins, b B the back ones, t0..t9), C its colours
export function clothe(root, J, C, fox) {
  const U = { uWide: { value: 0 }, uStar: { value: 0 }, uGal: { value: 0 }, uLit: { value: fox ? 0.3 : 0 } }, uBlush = { value: 0 }, uGrin = { value: 0 }, S = shape(fox, C.fluff), Sk = S, { col, hair } = fox ? dressed(S) : dress(S, C, fox), g = new THREE.InstancedBufferGeometry(), n = fox ? COATS() : LAYERS(C.fluff);
  g.setAttribute('position', new THREE.Float32BufferAttribute(Sk.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Sk.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Sk.SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Sk.SW, 4)); g.setIndex(Sk.I); { g.setAttribute('aHair', new THREE.BufferAttribute(hair, 4)); g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => i / Math.max(1, n - 1))), 1)); g.instanceCount = n; }
  root.updateMatrixWorld(true); const skin1 = fox ? furMat({ part: 0 }) : coatMat(uBlush, uGrin, C), m = new THREE.SkinnedMesh(g, skin1); m.name = 'pet'; root.add(m); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(S.names.map((q) => J[q]))); m.boundingSphere = new THREE.Sphere(V(0, 0.25, -0.05), 0.75); m.receiveShadow = true;
  // (the fox's two forms: each piece of it, in fur and in sky; spiritForm.js)
  const solid = [], sky = [], both2 = (q, o, tails) => { if (!fox) return; for (const depth of [true, false]) { const g2 = skyGeo(q.geometry, !!tails, depth), mt = skyMat({ ...o, tails, depth }), w = q.isSkinnedMesh ? new THREE.SkinnedMesh(g2, mt) : new THREE.Mesh(g2, mt); w.name = 'sky'; w.frustumCulled = q.frustumCulled; if (q.isSkinnedMesh) w.boundingSphere = q.boundingSphere; w.visible = false; w.renderOrder = depth ? 1 : 2; w.position.copy(q.position); w.quaternion.copy(q.quaternion); q.parent.add(w); if (q.isSkinnedMesh) { w.updateMatrixWorld(true); w.bind(q.skeleton, q.bindMatrix); } sky.push(w); } solid.push(q); }; both2(m);
  // the nine
  const tails = fox && { uP: { value: Array.from({ length: TAILS * POINTS }, () => V(0, 0.2, -0.2)) }, uRef: { value: V(0, 0, 1) } }; if (tails) { const tm = thin(new THREE.Mesh(brushGeo(), brushMat(tails)), TAILS); tm.name = 'tails'; tm.receiveShadow = true; root.add(tm); both2(tm, {}, tails); }
  // (it stands nearer or further: fewer layers do)
  const _p = V(); if (fox) thin(m); else m.onBeforeRender = (r, sc, cam) => { const d = _p.setFromMatrixPosition(m.matrixWorld).distanceTo(cam.position); g.instanceCount = d < 3 ? n : d < 7 ? Math.ceil(n * 0.55) : 3; mouth.jawG.instanceCount = Math.min(mouth.jn, g.instanceCount); };
  const H = J.head, hp = V().setFromMatrixPosition(H.matrixWorld).applyMatrix4(root.matrixWorld.clone().invert()), [ex, ey, er] = S.eye, on = (x, y, z = 0.42) => { for (let i = 0; i < 60; i++) { const d = S.F(x, y, z); if (d < 0.0003) break; z -= d * 0.8; } return z; };
  if (fox) { const HD = foxHead(S.F, S.headF, skin), hm = furMat({ part: 1, uBlush, cheek: [0.039, 0.3535, 0.24], ring: V(0, 0.405, crown(S, 0.405)), off: hp.clone() }), q = thin(new THREE.Mesh(furGeo(HD.head, HD.head.H, hp.toArray()), hm)); q.name = 'fox-head'; q.receiveShadow = true; H.add(q); both2(q, { off: hp.clone(), ring: V(0, 0.405, crown(S, 0.405)) }); HD.ears.forEach((E, i) => { const s = i ? 1 : -1, e = thin(new THREE.Mesh(furGeo(E, E.H), furMat({ at: 0.13 }))); e.position.set(s * 0.011, -0.008, 0.004); e.rotation.set(-0.02, s * 0.4, -s * 0.16); J.ears[i].add(e); both2(e, { at: 0.13 }); }); }
  const lm = fox ? carved() : (lidM ||= lidMat()), em = eyeMat(C.eye, fox, U), eg = eyeGeo(er), face = []; for (let i = 0; i < S.P.length; i += 3) if (S.P[i + 1] > 0.34 && S.P[i + 2] > 0.2) face.push(i);
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(), b = new THREE.Mesh(eg, em), yaw = s * (fox ? 0.52 : 0.4), at = V(s * ex, ey, on(s * ex, ey) - er * (fox ? 0.62 : 0.58)); at.x -= s * er * 0.12; b.rotation.y = -s * (fox ? 0.26 : 0.24); e.position.copy(at).sub(hp); e.rotation.set(-0.06, yaw, 0);
    // (each bit of lid is the colour of the coat it lies nearest)
    const q = V(), tint = (c, x, y, z, low) => { q.set(x, y, z).multiplyScalar(1.75).applyEuler(e.rotation).add(at); let bd = 1e9, bi = 0; for (const i of face) { const d = (S.P[i] - q.x) ** 2 + (S.P[i + 1] - q.y) ** 2 + (S.P[i + 2] - q.z) ** 2; if (d < bd) { bd = d; bi = i; } } if (fox) c.setRGB(0.42, 0.085, 0.035); else { c.setRGB(col[bi], col[bi + 1], col[bi + 2]); if (low) c.lerp(_c.set(C.point || C.fur()), 0.8).multiplyScalar(1.4); } }, _c = new THREE.Color();
    const L = lids(er, s, fox, tint), m = new THREE.Mesh(L.g, lm); if (fox) { L.g.instanceCount = 1; lm.transparent = em.transparent = true; m.renderOrder = b.renderOrder = 6; } /* (drawn after the head, so that in its galaxy form they are not seen through the back of it) */ m.frustumCulled = false; e.add(b, m); if (fox) b.scale.setScalar(0.975); e.set = (o, joy, brow, x, y) => { L.set(o, joy, brow); b.visible = !fox || o > 0.05; const w = 1 + 0.1 * Math.max(0, o - 1); e.scale.set(w * (fox ? 1.46 : 1), w * 1.06, 0.84 + 0.16 * Math.min(1, Math.max(0, o)) - 0.14 * joy); b.rotation.set(-y * 1.5, -s * (fox ? 0.26 : 0.24) + x * 1.5, 0); }; // (shut, it lies nearly flat with the face)
    H.add(e); return e; });
  hairM ||= new THREE.MeshStandardMaterial({ color: 0xfaf6f0, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.12 }); hairM.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', FINE); }; hairM.customProgramCacheKey = () => 'eden-whisker';
  const back = C.point || C.fur(0.03, 0.14, 0.2), B0 = C.build || {}; if (!fox) { const earM = catMat({ C: { sheen: C.sheen, glow: C.glow }, side: THREE.DoubleSide }); [-1, 1].forEach((s, i) => { const e = new THREE.Mesh(catEar({ s, h: 0.056 * (B0.ear || 1), w: 0.033 * (B0.earW || B0.ear || 1), back: C.ears?.[i] || back, inner: C.ear || '#f0a39c', tuft: C.tuft, long: C.fluff ? 1 : 0 }), earM); e.frustumCulled = false; e.position.y = -0.008; e.rotation.set(-0.1, s * 0.3, 0); J.ears[i].add(e); });
    if (!lean()) { beanG ||= beans(); beanM[C.bean || '#f59ba0'] ||= new THREE.MeshStandardMaterial({ color: C.bean || '#f59ba0', roughness: 0.5, emissive: C.bean || '#f59ba0', emissiveIntensity: 0.12 }); for (const s of [-1, 1]) for (const [q, y, z] of [['P', -0.036, 0.018], ['E', -0.022, 0.034]]) { const p = new THREE.Mesh(beanG, beanM[C.bean || '#f59ba0']); p.position.set(0, y, z); J[q + s].add(p); } } }
  // nose, mouth, whiskers
  const ny = fox ? 0.3585 : 0.3632, nz = on(0, ny), ng = worked(new THREE.SphereGeometry(1, 36, 26)); { const p = ng.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0 ? 1 - 0.55 * y * y - 0.2 * -y : 1; p.setX(i, p.getX(i) * k); { const x = Math.abs(p.getX(i)), z = p.getZ(i), hole = Math.exp(-(((x - 0.47) / 0.2) ** 2) - ((y + 0.12 - (x - 0.47) * 0.5) / 0.2) ** 2), cleft = Math.exp(-((x / 0.09) ** 2)) * sm(0.15, -0.3, y); if (z > 0) p.setZ(i, z * (1 - 0.6 * hole - 0.16 * cleft)); if (y > 0) p.setY(i, y * 0.84); } } /* (the fox's: flat on top, two nostrils and the cleft under them) */ ng.computeVertexNormals(); }
  const nose = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ color: fox ? 0x2c1c1b : C.nose || (C.dark || C.point ? 0x1b1211 : 0xe58a88), roughness: fox ? 0.42 : 0.28 })); nose.scale.set(fox ? 0.0064 : 0.0074, fox ? 0.005 : 0.0054, fox ? 0.0052 : 0.0046); nose.position.set(-hp.x, ny - hp.y, nz - hp.z - 0.0008); H.add(nose);
  const at = (x, y, o = 0.0006) => V(x - hp.x, y - hp.y, on(x, y) + o - hp.z);
  // (a cat's opens; the fox's is a line carved in its face, foxHead.js, and stays shut)
  const mouth = fox ? null : (() => {
    // the jaw, in the same coat; on it the tongue, over it two small teeth; behind it all the roof of the mouth and the throat
    const A = jawShape(C.fluff), [hx, hy, hz] = MOUTH.hinge, jd = dress(A, C, false), jn = lean() ? 4 : 9, gum = new THREE.Color('#a8454f'), cq = new THREE.Color(), jaw = new THREE.Group(), jawG = new THREE.InstancedBufferGeometry(); jaw.position.set(hx - hp.x, hy - hp.y, hz - hp.z); H.add(jaw);
    A.bare.forEach((b, i) => { cq.fromArray(jd.col, i * 3); (b === 1 ? cq.copy(gum) : b ? cq.set('#743a42') : cq).toArray(jd.col, i * 3); jd.hair[i * 4 + 3] = b === 1 ? 0 : b ? 0 : Math.min(jd.hair[i * 4 + 3], 0.0042); });
    jawG.setAttribute('position', new THREE.Float32BufferAttribute(A.P.map((q, i) => q - MOUTH.hinge[i % 3]), 3)); jawG.setAttribute('normal', new THREE.BufferAttribute(A.N, 3)); jawG.setAttribute('color', new THREE.BufferAttribute(jd.col, 3)); jawG.setAttribute('aHair', new THREE.BufferAttribute(jd.hair, 4)); jawG.setIndex(A.I); jawG.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: jn }, (_, i) => i / (jn - 1))), 1)); jawG.instanceCount = jn;
    const chin = new THREE.Mesh(jawG, catMat({ part: 2, at: V(...MOUTH.hinge), C: { sheen: C.sheen, glow: C.glow } })); chin.frustumCulled = false; jaw.add(chin);
    const painted = (g, f) => { const p = g.attributes.position, q = []; for (let i = 0; i < p.count; i++) { f(cq, p.getX(i), p.getY(i), p.getZ(i)); q.push(cq.r, cq.g, cq.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(q, 3)); return worked(g); };
    wetM ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, emissive: 0xff5a5a, emissiveIntensity: 0.05 }); wallM ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.3, side: THREE.BackSide }); toothM ||= new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.08 });
    const [tc, tr] = MOUTH.tray, tg = new THREE.SphereGeometry(1, 20, 14); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wide = 0.8 - 0.14 * z * z + 0.06 * z; p.setXYZ(i, x * wide * tr[0], (y * 0.32 + (y > 0 ? -0.2 * Math.exp(-x * x * 26) * (1 - z * z * 0.6) : 0) - 0.1 + 0.16 * z * z) * tr[1], z * 0.86 * tr[2]); } tg.computeVertexNormals(); }
    const tongue = new THREE.Mesh(painted(tg, (c, x, y, z) => c.set('#e8788a').lerp(gum, sm(0.2, -0.8, z / tr[2]) * 0.7).multiplyScalar(0.72 + 0.28 * sm(0, 0.18, Math.abs(x) / tr[0]))), wetM); tongue.position.set(0, tc[1] - tr[1] * 0.42 - hy, tc[2] - hz); jaw.add(tongue);
    const throat = new THREE.SphereGeometry(1, 24, 18); { const p = throat.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0 && p.getZ(i) > -0.35) p.setZ(i, mix(p.getZ(i), -0.35, sm(0, -0.3, p.getY(i)))); for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) * 0.8); throat.computeVertexNormals(); } // (open below: there it is the jaw's)
    const [ho, hr] = MUZZLE, wallC = wallM.clone(), wall = new THREE.Mesh(painted(throat, (c, x, y, z) => c.set('#8c3340').lerp(new THREE.Color('#1c070b'), sm(0.75, -0.35, z))), wallC); wall.position.set(0, ho[1] - hp.y, ho[2] - hp.z); wall.scale.set(hr[0] * 0.93, hr[1] * 0.95, hr[2] * 0.95); H.add(wall);
    const tooth = (x, y, l) => { const c = new THREE.ConeGeometry(l * 0.27, l, 8); c.translate(0, -l / 2, 0); const t = new THREE.Mesh(worked(c), toothM); t.position.set(x, y - hp.y, on(x, y) - 0.0042 - hp.z); t.rotation.z = Math.sign(x) * -0.06; H.add(t); return t; }, teeth = [-1, 1].map((s) => tooth(s * 0.0082, 0.3494, 0.0062));
    for (const s of [-1, 1]) { const c = new THREE.ConeGeometry(0.0012, 0.0042, 8), t = new THREE.Mesh(worked(c), toothM); t.position.set(s * 0.0066, 0.3492 - hy, on(0.0066, 0.3465) - 0.0048 - hz); jaw.add(t); teeth.push(t); } // (and two below, that fit inside them)
    return { jaw, jawG, jn, tongue, wall, wallC, inside: [tongue, ...teeth], deep: hr[1] * 0.95, long: hr[2] * 0.95 };
  })();
  if (fox) { nose.material.transparent = true; nose.renderOrder = 6; }
  const W = []; if (!fox) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x = s * (0.013 + (k % 3) * 0.0035), y = ny - 0.0055 - (k >> 1) * 0.003, a = at(x, y), L = 0.045 + 0.018 * Math.sin(k * 2.1 + 1), up = 0.35 - (k >> 1) * 0.28; W.push(strand([a, a.clone().add(V(s * L * 0.55, L * up * 0.5 + 0.003, -L * 0.12)), a.clone().add(V(s * L, L * up * 0.6 - 0.004, -L * 0.42))], 0.00075)); } for (const w of W) H.add(new THREE.Mesh(w, hairM));
  // (bound now: a head a little larger than life, set closer to the shoulders)
  H.scale.setScalar(fox ? 1.12 : 1.38 * (B0.head || 1)); H.position.y -= fox ? 0.02 : 0.026; J.neck.position.y -= 0.014; J.neck.position.z -= fox ? 0.012 : 0.01;
  // THE FACE. open: the eyes, 0 shut .. 1 .. 1.25 wide; joy: shut in a smile, the mouth with them; wide: the pupils; brow: see lids; blush; wink; x, y: where it looks; maw: the mouth, open
  // (all body, or all sky, or on the way: what is of neither, nose and lips and lids, takes the light of the one it is in)
  const NIGHT = new THREE.Color(0x123a5c), own = fox ? [[nose.material, 0.22]].map(([q, w]) => [q, q.color.clone(), q.emissive.clone(), new THREE.Color(0.1 * w, 0.6 * w, 0.9 * w)]) : [], turn = (g) => { FORM.uG.value = g; U.uGal.value = sm(0.02, 0.3, g); for (const q of solid) q.visible = g < 0.999; for (const q of sky) q.visible = g > 0.001; for (const [q, c, e, n] of own) { const k = U.uGal.value; q.color.copy(c).lerp(NIGHT, k); q.emissive.copy(e).lerp(n, k); } };
  if (fox) turn.of = { solid: solid.map((q) => q.material), sky: sky.map((q) => q.material), all: [...solid, ...sky] };
  return { mesh: m, eyes, tails, turn, nose: at(0.004, ny - 0.001, 0.006), face: ({ open = 1, joy = 0, wide = 0, brow = 0, blush = 0, wink = 0, x = 0, y = 0, maw: o = 0 }) => {
    eyes.forEach((e, i) => { const j = Math.max(joy, i ? wink : 0); e.set(open * (1 - j) * (fox ? 0.84 + 0.16 * Math.min(1, wide) : 1), j, brow, x, y); if (fox) SHUT.value.setComponent(i, 1 - sm(0.1, 0.7, open * (1 - j))); }); U.uWide.value = wide; U.uStar.value = Math.max(0, wide * 1.6 - 0.6); uBlush.value = blush;
    const g = Math.max(joy, wink * 0.7, blush * 0.6); if (!mouth) return; const { jaw, tongue, wall, wallC, inside } = mouth; uGrin.value = g; wallC.color.setScalar(mix(0.06, 1, sm(0.02, 0.3, o)));
    jaw.rotation.x = o * 0.5; tongue.rotation.x = -o * 0.16; wall.scale.y = mouth.deep * mix(0.5, 1.5, o); wall.scale.z = mouth.long * mix(0.5, 1, sm(0, 0.4, o)); /* (folded away when it is shut) */ for (const q of inside) q.visible = o > 0.02; } };
}

// every shape there is, for scripts/bake-skins.mjs
export function shapes() { const S = shape(true, false); foxHead(S.F, S.headF, skin); for (const f of [false, true]) jawShape(f); }
