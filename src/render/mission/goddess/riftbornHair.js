import * as THREE from 'three';
import { Trail } from './cloth.js';
import { grid } from './parts.js';

// THE HAIR OF THE RIFTBORN (riftborn.js): silver, drawn back hard from her brow and up through a ring, and out of it a tail as long as she is, that whips
// behind her like a comet's. What lies on her head is stiff (locks with an edge and a point, as a pen draws them); the tail is Sheets, and lags.
const { sin, cos, PI, min, max, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _a = V(), _b = V(), _c = V(), _o = V();
// one lock along points already found, arched, w wide and h thick; mid: what it stands out from
export function lay(K, P, mid, w, h, n, shade, v0, v1) {
  const J = P.length - 1, B = P.map((p, i) => { const a = P[min(J, i + 1)].clone().sub(P[max(0, i - 1)]).normalize(), c = p.clone().sub(mid(p)); c.addScaledVector(a, -c.dot(a)).normalize(); return [V().crossVectors(a, c), c]; });
  K.add(grid(9, J + 1, (u, v) => { const i = Math.round(v * J), r = u * PI * 2, [b, c] = B[i], x = cos(r) * w(v), y = (sin(r) + 0.25 * Math.abs(cos(r * 3))) * min(h(v), w(v) * 0.6), p = P[i]; return [p.x + b.x * x + c.x * y, p.y + b.y * x + c.y * y, p.z + b.z * x + c.z * y]; }), 'head', { color: new THREE.Color(shade, shade, shade * 1.02).getHex(THREE.LinearSRGBColorSpace), kind: 2, of: 'hair', fine: 0.22, map: (p, u, v) => [(n * 0.37 + 0.3 * Math.abs(u * 2 - 1)) % 1, mix(v0, v1, 1 - v)] });
}
export function headHair(K, SK) {
  const heart = () => _o.set(0, SK.y, SK.z), tie = V(...SK.on(0.62, PI, 0)).sub(heart()).divide(V(SK.a, SK.b, SK.c)).normalize(), LINE = [[0.02, 0.93], [0.5, 0.965], [0.9, 1.06], [1.2, 1.25], [1.42, 1.56], [1.75, 1.86], [2.2, 2.3], [2.7, 2.5], [PI, 2.56]], edge = (q) => { const k = min(7.999, q * 8), i = Math.floor(k); return [mix(LINE[i][0], LINE[i + 1][0], k - i), mix(LINE[i][1], LINE[i + 1][1], k - i)]; };
  const sweep = (s, q, off, w, h, n, shade) => { const [ph, th] = edge(q), d = V(sin(th) * sin(ph * s), cos(th), sin(th) * cos(ph)), ang = d.angleTo(tie), P = []; for (let i = 0; i <= 9; i++) { const t = i / 9, a = d.clone().multiplyScalar(sin((1 - t) * ang) / sin(ang)).addScaledVector(tie, sin(t * ang) / sin(ang)), o = off * (0.35 + 0.65 * sin(min(1, t * 1.5) * PI / 2)) + 0.011 * t ** 5; P.push(V(a.x * (SK.a + o), SK.y + a.y * (SK.b + o), SK.z + a.z * (SK.c + o))); } lay(K, P, () => _o.set(0, SK.y, SK.z), (v) => w * (0.3 + 0.7 * sin(min(1, v * 2.2) * PI / 2)) * mix(1, 0.42, sm(0.45, 1, v)), () => h, n, shade, 0.02, 0.4); };
  for (const s of [-1, 1]) { for (let i = 0; i < 12; i++) sweep(s, (i + 0.3) / 12, 0.004, 0.0165, 0.006, i * 2 + s, i % 2 ? 0.8 : 0.92); for (let i = 0; i < 9; i++) sweep(s, (i + 0.1) / 9.5, 0.0105 + 0.002 * (i % 2), 0.0092, 0.0055, i * 3 + s + 1, i % 2 ? 1 : 0.9); }
  // what falls before her brow: all of it to her right, in long hooked points, and to the left of the mask one lock and its shadow
  const on = (a, b, c) => SK.on(a, b, c), L = [
    [[on(0.5, 0.12, 0.012), on(0.84, -0.28, 0.02), [-0.053, 0.108, 0.079], [-0.0715, 0.066, 0.064], [-0.0735, 0.016, 0.057], [-0.056, -0.036, 0.064]], 0.0165, 1],
    [[on(0.55, 0.06, 0.016), on(0.9, -0.14, 0.022), [-0.034, 0.101, 0.09], [-0.0545, 0.073, 0.082], [-0.0655, 0.043, 0.073]], 0.0125, 0.93],
    [[on(0.5, 0.2, 0.014), on(0.86, 0.04, 0.02), [-0.006, 0.112, 0.101], [-0.0175, 0.08, 0.099], [-0.0165, 0.05, 0.0955]], 0.0062, 1],
    [[on(0.75, -0.75, 0.012), [-0.084, 0.078, 0.04], [-0.09, 0.005, 0.03], [-0.084, -0.07, 0.04], [-0.061, -0.14, 0.062]], 0.0155, 0.84],
    [[on(0.95, -1.15, 0.01), [-0.09, 0.062, 0.006], [-0.093, 0.01, -0.006], [-0.082, -0.042, 0.004], [-0.07, -0.085, 0.022]], 0.026, 0.9], [[on(0.95, 1.15, 0.01), [0.09, 0.062, 0.006], [0.093, 0.01, -0.006], [0.082, -0.045, 0.004], [0.072, -0.095, 0.02]], 0.026, 0.9],
    [[on(0.5, 0.0, 0.012), on(0.84, 0.42, 0.02), [0.062, 0.108, 0.073], [0.0815, 0.058, 0.052], [0.084, -0.005, 0.045], [0.066, -0.064, 0.056]], 0.0145, 1],
    [[on(0.75, 0.8, 0.012), [0.087, 0.072, 0.036], [0.092, -0.01, 0.026], [0.086, -0.09, 0.036], [0.068, -0.165, 0.056]], 0.012, 0.82]];
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.0155, z = -0.062 + abs(i - 3) * 0.005; L.push([[[x * 1.3, 0.035, z - 0.02], [x * 1.25, -0.005, z - 0.012], [x * 1.1, -0.04, z + 0.006], [x * 0.95, -0.066 - 0.006 * (i % 3), z + 0.016]], 0.0125, i % 2 ? 0.74 : 0.86]); } // (and the short ones at her nape, into her collar)
  L.forEach(([p, w, shade], n) => { const c = new THREE.CatmullRomCurve3(p.map((q) => V(...q)), false, 'centripetal'); lay(K, c.getSpacedPoints(n > 7 ? 5 : 18), (q) => _o.set(0, q.y * 0.6 + 0.02, -0.02), (t) => w * (0.45 + 0.55 * sm(0, 0.3, t)) * (t < 0.5 ? 1 : (1 - ((t - 0.5) / 0.5) ** 1.5) + 0.01), () => 0.0062, n * 5 + 2, shade, 0.05, 0.72); });
}
const J = 24, N = 16;
export function tail(S, SK) {
  const L = Array.from({ length: N }, (_, n) => { const q = n / (N - 1), core = n < 5; return { n, a: n * 2.4, r: core ? 0.3 : 0.55 + 0.5 * ((n * 7) % 5) / 4, len: core ? 1.06 - n * 0.05 : mix(0.98, 0.55, (n * 5 % 12) / 11), w: core ? 0.035 : 0.026 - 0.006 * q, T: new Trail(J, 20, 2.6), g: S.add(7, J, { of: 'hair', kind: 2, closed: true, map: (u, v) => [(n * 0.37 + 0.3 * Math.abs(u * 2 - 1)) % 1, 0.1 + 0.9 * v], shade: () => [1, 0.82, 0.92][n % 3], fine: (u, v) => 0.12 + 0.27 * v * v }) }; });
  return { update({ t, d, T: { M }, go, back = 0, whip = 0, daz = 0 }) {
    _o.set(...SK.on(0.62, PI, 0.014)).applyMatrix4(M.head); _b.set(...SK.on(0.62, PI, 0.1)).applyMatrix4(M.head).sub(_o).normalize();
    for (const q of L) { const { T, n } = q, ca = cos(q.a), sa = sin(q.a); for (let i = 0; i < J; i++) { const u = (i / (J - 1)) ** 1.5, l = u * q.len, rs = q.r * (0.016 + 0.105 * l ** 0.9 * (1 - 0.45 * l)), wv = sin(t * 1.25 - l * 4.6 + n * 0.12), out = 0.135 * (1 - Math.exp(-l * 13));
        T.want.set([_o.x + _b.x * out + 0.06 * l + (0.78 + whip * 0.2) * l ** 1.45 + wv * 0.075 * l + ca * rs, _o.y + _b.y * out + - (1.16 - whip * 0.5 - daz * -0.1) * l ** 1.45 + 0.2 * l ** 4 + cos(t * 1.05 - l * 4 + n * 0.2) * 0.04 * l + sa * rs * 0.55, _o.z + _b.z * out - 0.06 * l - 0.42 * l ** 1.4 + back * l * 1.5 + sin(t * 0.9 - l * 3) * 0.05 * l + sa * rs * 0.8], i * 3); }
      T.step(d, go); for (let i = 0; i < 6; i++) T.p[i] = T.want[i]; const p = T.p; for (let i = 0; i < J; i++) { const i0 = max(0, i - 1) * 3, i1 = min(J - 1, i + 1) * 3, o = i * 3, u = i / (J - 1); _a.set(p[i1] - p[i0], p[i1 + 1] - p[i0 + 1], p[i1 + 2] - p[i0 + 2]).normalize(); _c.set(ca * 0.9 + 0.15, 0.45 + sa * 0.3, sa * 0.7 + (sa < 0 ? -0.25 : 0.35)); _c.addScaledVector(_a, -_c.dot(_a)).normalize(); _b2.crossVectors(_a, _c);
        const w = q.w * mix(0.34, 1, sm(0, 0.3, u)) * (1 - sm(0.45, 1, u) ** 1.25 * 0.985), th = min(w * 0.5, 0.0115); for (let m = 0; m < 7; m++) { const r = (m / 6) * PI * 2, k = (i * 7 + m) * 3, x = cos(r) * w, y = sin(r) * th; q.g.p[k] = p[o] + _b2.x * x + _c.x * y; q.g.p[k + 1] = p[o + 1] + _b2.y * x + _c.y * y; q.g.p[k + 2] = p[o + 2] + _b2.z * x + _c.z * y; } } }
  } };
}
const _b2 = V();
