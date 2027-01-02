import { Trail } from './cloth.js';
import * as THREE from 'three';

// WHAT HANGS ON A GREAT ONE, ready made out of Sheets (cloth.js): long skirts that open and trail, sleeves to the floor, long hair in locks.
// Each is made once (before T.finish()) and then told, every picture, how things are. e: { t, d, T: the stage, go, back, … }
//   go: how she moved since the last picture (Trail); back: what the wind of going does, -min(0.5, s.v * 0.045)
const { sin, cos, PI, min, max, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _a = V(), _b = V(), _c = V(), _d = V(), _f = V(), _g = V(), _q = new THREE.Quaternion();

// ---- a robe: a column to the knees, opening over the floor, and drawn out far behind.
// r0: how far outside her waist; hip: how wide there; hem: how high over her feet it ends; side, ahead: how wide on the floor; train: how far behind;
// folds, deep, ph: its folds; a0, a1 (v → angle): where its two edges are, 0 ahead; whole: it has none, and goes round; lift: how far the edges are raised.
// One under another: give each some 0.007 more r0 and hip than what is under it, and the innermost shallow folds, or they come through each other
export function skirt(g, { whole = false, r0, hip, hem, side, ahead, train, folds, deep, ph, a0, a1, lift = 0 }, { t, T, go, back = 0, grow = 1, lean = 0 }) {
  const { J, rest: R } = T, hp = J.hips, sp = J.spine, top = R.waist.y - 0.045, foot = R.foot.y, wr = (T.waistRound ||= R.round(R.waist.y - 0.05));
  for (let j = 0; j < g.nv; j++) { const v = j / (g.nv - 1), e = sm(0.5, 1, v) * v * v, knee = mix(mix(wr.x + r0, hip, sm(0, 0.17, v)), hip * 0.84, sm(0.2, 0.55, v)), sw = v * v, A0 = a0(v), A1 = a1(v), cx = mix(mix(sp.x, hp.x, sm(0, 0.2, v)), 0.3 * hp.x - lean * 0.1, sm(0.2, 1, v)), cz = mix(wr.c, hp.z * 0.5, v);
        for (let i = 0; i < g.nu; i++) { const u = i / (g.nu - 1), a = mix(A0, A1, u), sn = sin(a), cs = cos(a), bk = max(0, -cs) ** 1.6, q = sin(a * folds + ph + 0.8 * sin(a * 2 + ph)), f = Math.sign(q) * abs(q) ** 0.75 * deep * (0.05 + 0.95 * v ** 1.7) * (whole ? 1 : sm(0, 0.42, min(a - A0, A1 - a))) + sin(t * 1.4 - v * 3.2 + a * 2 + ph) * 0.014 * v, rx = mix(knee, side * grow, e) + f, rz = mix(knee * 0.8, ahead * grow, e) + f, o = (j * g.nu + i) * 3, up = lift * (Math.exp(-(((a - A0) / 0.75) ** 2)) + 0.3 * Math.exp(-(((A1 - a) / 0.6) ** 2)));
          g.p[o] = cx + sn * rx * (1 - bk * e * 0.25) - bk * e * train * 0.42 - go.sx * sw * 1.3 + sw * sin(t * 0.8 + bk * 2) * 0.02; g.p[o + 1] = mix(top, foot - hem - bk * 0.14, v) + up * sw + (hp.y - R.hips.y) * (1 - sw * 0.5) + abs(back) * sw * bk * 0.2 + bk * e * 0.03 * sin(t * 1.2 - v * 4); g.p[o + 2] = cz + cs * rz - bk * e * train + back * sw * 0.55 - go.sz * sw; } } }
// a line of metal along both open edges of robes: const H = hems(S, [middle, outer], colour); H.update(T)
export function hems(S, of, color, kind = 3) { const L = of.flatMap((s) => [[s, 0], [s, 1]]).map(([of, end]) => ({ of, end, g: S.add(3, of.nv, { kind, color, flip: true, fine: () => 0.3 }) })); return { update(T) { const hp = T.J.hips; for (const { of, end, g } of L) for (let j = 0; j < g.nv; j++) { const i0 = (j * of.nu + (end ? of.nu - 1 : 0)) * 3, i1 = (j * of.nu + (end ? of.nu - 3 : 2)) * 3; _a.fromArray(of.p, i0); _b.fromArray(of.p, i1).sub(_a).normalize(); for (let i = 0; i < 3; i++) { const o = (j * 3 + (end ? 2 - i : i)) * 3, h = i * 0.0042 - 0.001, up = i === 1 ? 0.0036 : 0.0018; _c.set(_a.x - hp.x * 0.5, 0, _a.z).normalize(); g.p[o] = _a.x + _b.x * h + _c.x * up; g.p[o + 1] = _a.y + _b.y * h; g.p[o + 2] = _a.z + _b.z * h + _c.z * up; } } } }; }

// ---- sleeves: close at the shoulder, and from there longer and longer, to a point that trails far under each hand. long: [at the shoulder, at the hand]; wide: [there, there]
const NU = 10, NV = 10;
export function sleeves(S, { of = 'sleeve', long: LG = [0.085, 1.02], wide: WD = [0.07, 0.046] } = {}) {
  const L = ['L', 'R'].map((k) => ({ k, s: k === 'L' ? 1 : -1, T: Array.from({ length: NU }, () => new Trail(NV, 26, 5)), g: S.add(NU, NV * 2 - 1, { of, map: (u, v) => [u, 1 - abs(v * 2 - 1)] }) }));
  return { update({ t, d, T: { J: J_ }, go, back = 0 }) {
      for (const { k, s: q, T, g } of L) { const n = k === 'L' ? 'left' : 'right', a = J_[`${n}UpperArm`], e = J_[`${n}LowerArm`], h = J_[`${n}Hand`], ax = _d.copy(h).sub(a); ax.y = 0; const flat = ax.length(); ax.addScaledVector(_b.set(q, 0, 0), max(0, 0.16 - flat)).normalize(); const nx = -ax.z, nz = ax.x;
        for (let i = 0; i < NU; i++) { const u = i / (NU - 1), p = u < 0.5 ? _a.copy(a).lerp(e, u * 2) : _a.copy(e).lerp(h, u * 2 - 1); p.x -= q * 0.045 * (1 - u) ** 2; const long = mix(LG[0], LG[1], u ** 2.1), X = T[i]; p.y += mix(0.06, 0.034, sm(0, 0.5, u)); for (let j = 0; j < NV; j++) { const v = j / (NV - 1), o = j * 3, wv = sin(t * 1.5 + u * 2.2 - v * 3) * 0.03 * v * u, go_ = u * u * v * v; X.want[o] = p.x + nx * wv + q * 0.1 * go_ - ax.x * 0.07 * sin(v * PI) * u; X.want[o + 1] = p.y - long * v; X.want[o + 2] = p.z + nz * wv - 0.16 * go_ + back * v * 0.5 * u; } X.step(d, go);
          const wid = mix(WD[0], WD[1], sm(0, 0.45, u)); for (let j = 0; j < NV * 2 - 1; j++) { const w = abs(j - (NV - 1)) / (NV - 1), m = abs(j - (NV - 1)) * 3, thick = Math.sign(NV - 1 - j) * wid * (w < 0.12 ? Math.sqrt(max(0, 1 - (1 - w / 0.12) ** 2)) : (1 - w) ** 0.55 * (1 + 0.25 * sin(u * 9 + w * 5) * w)), o = (j * NU + i) * 3; g.p[o] = X.p[m] + nx * thick; g.p[o + 1] = X.p[m + 1]; g.p[o + 2] = X.p[m + 2] + nz * thick; } } }
  } };
}

// ---- hair: locks that leave the parting, lie along her head (the first STILL points of each), and fall.
// H.lock({ s: side 1 or -1, n: a number of its own, ph: which side of her head it comes down, 0 ahead; from: [round, down] where it starts; off: metres out from the
// skull; len; w: half its width; shade; ahead: falls before her shoulder (a number: so far before her chest, else 0.135; out: and how far outwards, in metres); close: it falls straight, and does not stream; over: (c, s) → a place: it lies on that, s metres down from where it leaves her head (c: its own); soft: twice as many points, rounded where it leaves her head, and thicker; hime: short and straight beside the cheek }); H.long() lays a whole head of it
const J = 19, STILL = 7;
export function hair(S, SK, { of = 'hair' } = {}) {
  const locks = [], onSkull = SK.on, SKULL = SK, lock = (o) => locks.push({ ...o, T: new Trail(J, 22, 3.4), g: S.add(7, o.soft ? J * 2 - 1 : J, { of, kind: 2, closed: true, map: (u, v) => [((o.n || 0) * 0.37 + 0.3 * abs(u * 2 - 1)) % 1, v], shade: () => o.shade ?? 1, fine: (u, v) => 0.1 + 0.29 * v * v }) });
  const long = ({ len = 1, hime = true } = {}) => {
  for (const s of [-1, 1]) { const N = 13; for (let i = 0; i < N; i++) { const q = i / (N - 1), ph = mix(1.02, PI - 0.1, q ** 0.92); lock({ s, n: i * 2 + (s > 0), ph: s * ph, from: q < 0.62 ? [s * mix(0.05, 0.16, q), mix(0.86, 0.1, q / 0.62)] : [s * (PI - 0.15), mix(0.06, 0.5, (q - 0.62) / 0.38)], off: 0.009 + 0.003 * (i % 2) + (i === 0 ? 0.003 : 0), len: len * (i < 1 ? 0.92 : mix(1.12, 1.5, sm(0.1, 0.8, q)) + 0.09 * sin(i * 2.7 + s)), w: i < 2 ? 0.017 : 0.0215, ahead: i < 1, shade: i % 2 ? 0.8 : 1 }); }
    if (hime) lock({ s, n: 31 + s, ph: s * 0.93, from: [s * 0.05, 0.9], off: 0.0155, len: s > 0 ? 0.245 : 0.27, w: 0.0135, hime: true }); }
  };
  return { lock, long, locks, update({ t, d, T: { J: J_, M: M_ }, go, back = 0 }) {
      for (const q of locks) { const { T, len, w, n, ph, from, s: sd } = q, cz = J_.upperChest.z, lay = (STILL - 1);
        for (let i = 0; i < J; i++) { if (i <= lay) { const k = i / lay, e = k * k * (3 - 2 * k), p = onSkull(mix(from[1], q.hime ? 1.56 : 1.72, k), mix(from[0], ph, sm(0, 0.85, k)), q.off * (0.55 + 0.45 * e)); _a.set(...p).applyMatrix4(M_.head); if (i === lay) _g.copy(_a); T.want.set([_a.x, _a.y, _a.z], i * 3); continue; }
          const u = (i - lay) / (J - 1 - lay), sway = sin(t * 1.05 + n * 0.9 - u * 3.1) * 0.05 * u * u + sin(t * 0.6 + n) * 0.03 * u, cs = cos(ph), sn = sin(ph);
          if (q.hime) { _b.set(sd * (0.0745 - 0.012 * u), SKULL.y - 0.005 - len * 0.62 * u, 0.056 + 0.006 * u).applyMatrix4(M_.head); T.want.set([mix(_g.x, _b.x, sm(0, 0.3, u)) + sway * 0.12, mix(_g.y, _b.y, u), mix(_g.z, _b.z, sm(0, 0.3, u))], i * 3); }
          else if (q.over) { const r = q.over(q.c, len * u), k = sm(0, 0.26, u); T.want.set([mix(_g.x, r.x, k) + sway * 0.25, mix(_g.y - len * u, r.y, k), mix(_g.z, r.z, k)], i * 3); }
          else if (q.ahead) T.want.set([_g.x + sd * (0.012 * sin(u * 3) + (q.out ?? 0.03) * u) + sway * 0.3, _g.y - len * u, mix(_g.z, max(_g.z - 0.01, cz + (q.ahead === true ? 0.135 : q.ahead)), sm(0.12, 0.42, u)) - 0.06 * sm(0.5, 1, u) + back * 0.3 * u], i * 3);
          else T.want.set([_g.x * (1 - 0.1 * sm(0, 0.2, u)) + sn * (0.05 * u + 0.2 * u * u) * (q.close ? 0 : 1) + sway, _g.y - len * u * (1 + back * 0.25 * u), mix(_g.z, min(_g.z, -0.085), sm(0, 0.22, u)) - (0.05 * sm(0, 0.25, u) + (0.1 * u + 0.26 * u * u) * (0.55 - 0.45 * cs)) * (q.close ? 0.1 : 1) + back * u * 0.9 + sin(t * 1.1 + n - u * 2.6) * 0.03 * u], i * 3); }
        T.step(d, go); for (let i = 0; i < STILL * 3; i++) T.p[i] = T.want[i]; if (q.hime) for (let i = STILL * 3; i < J * 3; i++) T.p[i] += (T.want[i] - T.p[i]) * 0.6;
        const JN = q.soft ? J * 2 - 1 : J, P_ = q.soft ? soften(q, T.p) : T.p, lay_ = q.soft ? lay * 2 : lay; _q.setFromRotationMatrix(M_.head); for (let i = 0; i < JN; i++) { const p = P_, i0 = max(0, i - 1) * 3, i1 = min(JN - 1, i + 1) * 3, k = i / (JN - 1), o3 = i * 3; _a.set(p[i1] - p[i0], p[i1 + 1] - p[i0 + 1], p[i1 + 2] - p[i0 + 2]).normalize(); // (_c: out from her head, and lower down, out from her back)
          if (i <= lay_) { _f.set(0, SKULL.y, SKULL.z).applyMatrix4(M_.head); _c.set(p[o3] - _f.x, p[o3 + 1] - _f.y, p[o3 + 2] - _f.z); } else _c.set(sin(ph), 0.1, cos(ph)); _c.addScaledVector(_a, -_c.dot(_a)).normalize(); _b.crossVectors(_a, _c);
          const wide = w * (i <= lay_ ? mix(0.62, 1, i / lay_) : 1) * (q.hime ? 1 - 0.3 * sm(0.5, 1, k) - 0.62 * sm(0.93, 1, k) : 1 - sm(0.42, 1, k) ** 1.3 * 0.97), th = min(wide * 0.5, i <= lay_ ? 0.0055 : q.soft ? 0.0125 : 0.009); for (let m = 0; m < 7; m++) { const r = (m / 6) * PI * 2, o = (i * 7 + m) * 3, x = cos(r) * wide, y = sin(r) * th; g_(q, o, p[o3] + _b.x * x + _c.x * y, p[o3 + 1] + _b.y * x + _c.y * y, p[o3 + 2] + _b.z * x + _c.z * y); } } }
  } };
}
// (soft: its corners rounded off, and a point put between every two)
function soften(q, p) {
  const a = (q.a ||= new Float32Array(J * 3)), b = (q.b ||= new Float32Array(J * 3)), o = (q.o ||= new Float32Array((J * 2 - 1) * 3)); a.set(p);
  for (let n = 0; n < 3; n++) { b.set(a); for (let i = 3; i < J - 1; i++) for (let c = 0; c < 3; c++) { const k = i * 3 + c; a[k] = b[k] * 0.5 + (b[k - 3] + b[k + 3]) * 0.25; } }
  for (let i = 0; i < J; i++) for (let c = 0; c < 3; c++) { const k = i * 3 + c; o[i * 6 + c] = a[k]; if (i < J - 1) { const x = a[max(0, i - 1) * 3 + c], y = a[min(J - 1, i + 2) * 3 + c]; o[i * 6 + 3 + c] = (a[k] + a[k + 3]) * 0.5625 - (x + y) * 0.0625; } } return o;
}
const g_ = (q, o, x, y, z) => { const p = q.g.p; p[o] = x; p[o + 1] = y; p[o + 2] = z; };
