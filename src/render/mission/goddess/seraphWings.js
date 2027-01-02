import * as THREE from 'three';
import { at, grid, tube } from './parts.js';

// THE SIX WINGS OF SERAPH ZERO (seraph.js): every long feather of them is on a bone of its own, with the shorter ones that lie over its root, before it and
// behind, so that they spread, fold and ripple as a wing does, and have layers from either side. The upper two stand up, the middle two are spread, the
// lower two lie crossed before her skirt like a closed door, and can be thrown open. In some of the feathers there are eyes.
const { sin, cos, PI, min, max, abs, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, RAD = PI / 180;
// a value between four, at 0, 1/3, 2/3 and 1
const knot = (L, t) => { const q = min(2.9999, max(0, t * 3)), i = Math.floor(q); return mix(L[i], L[i + 1], q - i); };

// one feather: root at the origin, along y, its face to z (face 1) or away from it (-1). s: which wing, as its two halves are not as wide; bend: its tip curved to
// the trailing side, curl: and towards its face. In the middle a ridge, so that each half takes the light in its own way
export function feather(K, bone, { L, w, of = 'flight', rows = 8, face = 1, s = 1, x0 = 0, y0 = 0, z0 = 0, bend = 0.06, curl = 0.04, color = 0xffffff, fine = 0.18 }) {
  K.add(grid(3, rows, (u, v) => { v = v < 1 ? 1 - (1 - v) ** (rows > 7 ? 1.4 : 1.9) : 1; const q = (0.5 - u) * 2 * face, side = q * s, half = w * (side > 0 ? 1.12 : 0.8) * mix(0.3, 1, sm(0, 0.3, v)) * (v > 0.66 ? max(0.02, (1 - ((v - 0.66) / 0.34) ** 2) ** 0.62) : 1); return [x0 + q * half + s * bend * L * v * v, y0 + v * L, z0 + face * (0.1 * w * (1 - abs(q)) - 0.16 * w * abs(q)) + curl * L * v * v * face]; }), bone, { of, color, fine });
}
// n: how many long feathers; root: where it grows from, from the middle of her chest (D: her waist); arm: the lengths of its three bones; ang: how they stand at rest, in degrees
// over level; long: of its longest feather; back: how far behind her its plane is turned
const WINGS = {
  U: { n: 20, root: [0.045, 0.012, -0.15], arm: [0.3, 0.37, 0.25], ang: [50, 84, 58], long: 0.8, back: -19, curve: 0.1 },
  M: { n: 20, root: [0.06, -0.07, -0.108], arm: [0.31, 0.38, 0.25], ang: [10, 30, 0], long: 0.74, back: -7, curve: 0.1 },
  D: { n: 15, root: [0.07, -0.02, -0.1], long: 0.56,
    shut: { p: [[0.125, -0.03, -0.085], [0.262, 0.03, -0.035], [0.262, -0.1, 0.185], [0.1, -0.34, 0.285]], d: [[0.3, -0.95, -0.12], [0.2, -0.97, 0.02], [0.02, -0.99, 0.1], [-0.4, -0.91, 0.05]], n: [[0.4, 0, -0.9], [0.98, 0.1, 0.0], [0.72, 0.1, 0.68], [0.12, 0.12, 0.98]] },
    wide: { p: [[0.125, -0.03, -0.1], [0.27, 0.0, -0.21], [0.52, -0.13, -0.25], [0.7, -0.33, -0.2]], d: [[0.15, -0.98, -0.1], [0.2, -0.97, -0.04], [0.5, -0.86, 0], [0.86, -0.5, 0.1]], n: [[0.2, 0, -0.98], [0.3, 0, -0.95], [0.2, 0.05, -0.97], [0.1, 0.1, -0.98]] } },
};
// a smooth line through four points: how much of each there is at t. Worked out once, as each feather keeps its place
const part = (t) => { const q = min(2.9999, t * 3), i = Math.floor(q), f = q - i, a = f * f, b = a * f, h = [-0.5 * b + a - 0.5 * f, 1.5 * b - 2.5 * a + 1, -1.5 * b + 2 * a + 0.5 * f, 0.5 * b - 0.5 * a], w = [0, 0, 0, 0]; h.forEach((x, j) => { const k = i - 1 + j; if (k < 0) { w[0] += 2 * x; w[1] -= x; } else if (k > 3) { w[3] += 2 * x; w[2] -= x; } else w[k] += x; }); return w; }, along = (L, w, o) => o.set(0, 0, 0).addScaledVector(L[0], w[0]).addScaledVector(L[1], w[1]).addScaledVector(L[2], w[2]).addScaledVector(L[3], w[3]);
const knotV = (L, t, o) => { const q = min(2.9999, max(0, t * 3)), i = Math.floor(q); return o.copy(L[i]).lerp(L[i + 1], q - i); };
const STEPS = 17, STEP = Array.from({ length: STEPS }, (_, j) => part(j / (STEPS - 1)));
const where = (i, n) => { const q = i / (n - 1); return q < 0.5 ? mix(0.09, 0.64, q * 2) : mix(0.64, 1, (q - 0.5) * 2); }, longAt = (t) => (t < 0.64 ? mix(0.42, 0.62, t / 0.64) : t < 0.9 ? mix(0.62, 1, sm(0.64, 0.9, t)) : mix(1, 0.86, (t - 0.9) / 0.1));
const EYES = [['UL', 8], ['UL', 14], ['UR', 6], ['UR', 12], ['ML', 7], ['ML', 13], ['MR', 9], ['MR', 15], ['DL', 7], ['DR', 9]];
export function wings(K, S) {
  const W = []; for (const [k, X] of Object.entries(WINGS)) for (const [c, s] of [['L', 1], ['R', -1]]) {
    const id = k + c, F = []; for (let i = 0; i < X.n; i++) { const b = `${id}${i}`, t = where(i, X.n), L = X.long * longAt(t), h = (i * 37 % 11) / 11, g = new THREE.Color().setRGB(...(k === 'D' ? [0.56, 0.6, 0.76] : [1, 0.965, 0.9]).map((x) => x * (0.86 + 0.14 * h))).getHex(THREE.LinearSRGBColorSpace), w = (t > 0.64 ? 0.041 : 0.038) * (k === 'D' ? 0.9 : 1); K.bone(b); F.push({ b: K.b[b], t, h, w: part(t) });
      feather(K, b, { L, w, s, bend: t > 0.64 ? 0.05 : 0.1, curl: 0.03, color: g });
      for (const face of [1, -1]) for (const [l, ww, z, rows, of] of [[0.5, 1, 0.006, 6, 'covert'], [0.3, 0.94, 0.0115, 4, 'covert'], [0.17, 0.86, 0.016, 4, 'covert']]) if (face > 0 || l > 0.2) feather(K, b, { L: L * l * (0.94 + 0.12 * h), w: w * ww, of, rows, face, s, z0: z * face, y0: -0.008, x0: (i % 2 ? 0.006 : -0.004), bend: 0.08, curl: 0.05, color: k === 'D' ? 0xc2c8de : l < 0.2 ? 0xe9ebf4 : 0xffffff }); }
    W.push({ id, k, s, X, F, P: Array.from({ length: 4 }, () => V()), A: [0, 0, 0, 0], D: Array.from({ length: 4 }, () => V()), N: Array.from({ length: 4 }, () => V()), C: Array.from({ length: 4 }, () => V()), edge: S.add(7, STEPS, { of: 'down', closed: true, flip: s < 0, map: (u, v) => [u, v], fine: () => 0.15 }), q: new THREE.Quaternion(), o: V() });
  }
  // an eye: a slit between two lids of gold, lying over the short feathers. It opens as she does
  const eyes = EYES.map(([w, i], n) => { const b = `eye${n}`, a = 0.058 * (w[0] === 'D' ? 0.8 : 1), h = a * 0.5, M = at(0, 0, 0, 0, 0, PI / 2 + 0.25); K.bone(b, `${w}${i}`, 0, 0.13, 0.027); const rim = (x) => h * max(0, 1 - (x / a) ** 2) ** 0.8; K.add(grid(13, 5, (u, v) => { const x = (u - 0.5) * 2 * a; return [x, (0.5 - v) * 2 * rim(x), 0.006 * (1 - (x / a) ** 2)]; }), b, { of: 'eye', kind: 5, fine: 0.39, m: M.clone(), map: (p) => [min(0.99, max(0.01, 0.5 + p.y / (h * 2.5))), min(0.99, max(0.01, 0.5 - p.x / (h * 2.5)))] });
    for (const q of [1, -1]) K.add(tube([-1, -0.6, 0, 0.6, 1].map((x) => [x * a * 1.12, q * (rim(x * a) + 0.001) + (abs(x) === 1 ? 0 : q * 0.001), 0.005]), (t) => 0.0032 * sin(PI * min(0.98, max(0.04, t))) + 0.0003, 12, 5), b, { color: 0xe0bc70, kind: 3, fine: 0.25, m: M.clone() }); return { b: K.b[b], n, k: 0.3, front: true }; });
  const _d = V(), _n = V(), _x = V(), _p = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _r = new THREE.Quaternion(), _a = V(), _t = V();
  // P: the pose's numbers; chest, waist: where those are; t: seconds; back: how hard she is blown back
  return { update({ t, d, T: { M }, P, back, hot, strike, ph, shield }) {
    for (const w of W) { const { X, s, k } = w, low = k === 'D', beat = low ? 0 : (s < 0 ? 1 : -1) * P.beat, S_ = low ? 1 : k === 'U' ? P.topS : P.midS, up = low ? 0 : k === 'U' ? P.top : P.mid, fw = low ? 0 : (k === 'U' ? P.topF : P.midF) / 50 + beat * 0.55 + shield * 0.25, beatS = sin(t * 1.05 + (k === 'U' ? 0 : k === 'M' ? 0.9 : 1.8)), curve = low ? 0 : X.curve + fw * 0.8, turn = low ? 0 : (X.back + fw * 8 - back * 46) * RAD, ct = cos(turn), st = sin(turn);
      (low ? M.waist : M.chest).decompose(w.o, w.q, _a); _a.set(0, 1, 0).applyQuaternion(w.q);
      if (low) { const o = min(1.15, max(0, P.low + back * 0.5)); for (let i = 0; i < 4; i++) { const a = X.shut.p[i], b = X.wide.p[i]; w.P[i].set(s * mix(a[0], b[0], o), mix(a[1], b[1], o) + 0.006 * beatS * i, mix(a[2], b[2], o) + (s > 0 ? 0.022 : 0) * sm(0.4, 1, i / 3) * (1 - o) + 0.1 * sin(PI * min(1, o)) * (i > 1 ? 1 : 0)); const e = X.shut.d[i], f = X.wide.d[i], g = X.shut.n[i], h = X.wide.n[i]; w.D[i].set(s * mix(e[0], f[0], o), mix(e[1], f[1], o), mix(e[2], f[2], o)).applyQuaternion(w.q); w.N[i].set(s * (mix(g[0], h[0], o) + 0.9 * sin(PI * min(1, o))), mix(g[1], h[1], o), mix(g[2], h[2], o)).applyQuaternion(w.q); } }
      else { let x = X.root[0], y = X.root[1]; w.P[0].set(s * x, y, X.root[2]); for (let i = 0; i < 3; i++) { const a = (X.ang[i] + up * [0.7, 1, 1.1][i] + beatS * [1.2, 2, 3.4][i] + hot * 2 * sin(t * 9 + i) * 0.4) * RAD; x += cos(a) * X.arm[i]; y += sin(a) * X.arm[i]; const h = x - X.root[0]; w.P[i + 1].set(s * (X.root[0] + h * ct), y, X.root[2] + h * st + curve * h * h); if (i === 2) { const H = a / RAD; w.A[3] = H - 3; w.A[2] = H - 56 * S_; w.A[1] = H - 94 * S_ + (k === 'U' ? 4 : 0); w.A[0] = H - 112 * S_; } } }
      w.P.forEach((p, i) => w.C[i].copy(p).applyQuaternion(w.q).add(w.o));
      for (let i = 0; i < w.F.length; i++) { const f = w.F[i], r = sin(t * 1.7 - f.t * 4.2 + (s > 0 ? 0 : 0.5)) * 0.022 + (strike * 0.05 + hot * 0.015) * sin(t * 15 + i * 1.9);
        if (low) { _d.copy(knotV(w.D, f.t, _p)); _d.x += r * s; _n.copy(knotV(w.N, f.t, _p)); }
        else { const a = knot(w.A, f.t) * RAD + r, h = abs(along(w.P, f.w, _p).x) - X.root[0], sl = st + 2 * curve * max(0, h); _d.set(s * cos(a) * ct, sin(a), cos(a) * sl); _n.set(-s * sl, 0, ct); _d.applyQuaternion(w.q); _n.applyQuaternion(w.q); }
        _d.normalize(); _n.addScaledVector(_d, -_n.dot(_d)).normalize(); _x.crossVectors(_d, _n); f.b.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _d, _n)).multiply(_r.setFromEuler(_e.set(0, s * (low ? -0.1 : 0.13), 0))); along(w.C, f.w, f.b.position).addScaledVector(_n, (i % 2) * 0.0012); }
      // (the arm of the wing, under its short down)
      const g = w.edge; for (let j = 0; j < g.nv; j++) { const v = j / (g.nv - 1), p = along(w.C, STEP[j], _p); along(w.C, STEP[min(STEPS - 1, j + 1)], _t).sub(along(w.C, STEP[max(0, j - 1)], _a)).normalize(); const f = w.F[min(w.F.length - 1, Math.round(v * (w.F.length - 1)))]; _n.set(0, 0, 1).applyQuaternion(f.b.quaternion); _x.crossVectors(_t, _n).normalize(); _n.crossVectors(_x, _t).normalize(); const r0 = mix(0.03, 0.0035, v ** 0.9) + 0.006 * exp(-(((v - 0.64) / 0.1) ** 2)); for (let i = 0; i < g.nu; i++) { const a = i / (g.nu - 1) * PI * 2, o = (j * g.nu + i) * 3; for (let c = 0; c < 3; c++) g.p[o + c] = p.getComponent(c) + _x.getComponent(c) * cos(a) * r0 * 1.15 + _n.getComponent(c) * sin(a) * r0 * 0.8; } } }
    for (const e of eyes) { const want = min(1, 0.34 + 0.14 * ph + 0.6 * max(hot, strike)) * (sin(t * 0.9 + e.n * 2.4) > 0.985 ? 0.1 : 1); e.k += (want - e.k) * (1 - exp(-d * 9)); e.b.scale.set(max(0.06, e.k), 1, 1); }
  } };
}
