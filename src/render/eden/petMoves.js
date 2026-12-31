import * as THREE from 'three';

// HOW THE SHIP'S CATS AND ITS FOX MOVE. A skeleton with a back that bends in three places, legs with a knee, a hock and a paw,
// and a tail of ten joints. A paw set down stays where it is while the body goes over it, then lifts and swings to where the
// next step falls: so nothing slides, they step round to turn, and shuffle their feet right when they stop. Every pose is where
// the back lies and where the paws rest; the legs work out the rest. Heads turn before bodies, tails follow after.
// They walk as cats and foxes do: hind left, front left, hind right, front right, each hind paw falling where the front one of its side
// has just been; a little faster they trot, a hind paw and the front one across from it together. The fox sets its paws nearly in one line.
// Running flat out they gallop: the hind paws drive, the animal flies stretched out, lands on the front pair, and folds up in the air to drive again.
// No drawing here: fauna.js puts the body on it, pets.js the life.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the joints, where each is when the animal stands (nose to +z)
const AT = { hips: [0, 0.235, -0.13], torso: [0, 0.235, -0.13], waist: [0, 0.25, -0.045], chest: [0, 0.247, 0.045], neck: [0, 0.295, 0.16], head: [0, 0.37, 0.22] };
const LEG = { f: [0.039, 0.222, 0.122], F: [0.041, 0.132, 0.116], P: [0.042, 0.036, 0.123], b: [0.045, 0.226, -0.13], B: [0.05, 0.146, -0.108], C: [0.05, 0.07, -0.152], E: [0.05, 0.022, -0.146] };
export function bones(fox) {
  const root = new THREE.Group(), J = {}, at = {}, part = (parent, n, p) => { const g = new THREE.Group(), o = at[parent] || [0, 0, 0]; g.position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]); (J[parent] || root).add(g); J[n] = g; at[n] = p; return g; };
  part('', 'hips', AT.hips); part('hips', 'torso', AT.torso); part('torso', 'waist', AT.waist); part('waist', 'chest', AT.chest); part('chest', 'neck', AT.neck); part('neck', 'head', AT.head);
  for (const s of [-1, 1]) { const q = (n) => [LEG[n][0] * s, LEG[n][1], LEG[n][2]]; part('chest', 'f' + s, q('f')); part('f' + s, 'F' + s, q('F')); part('F' + s, 'P' + s, q('P')); part('hips', 'b' + s, q('b')); part('b' + s, 'B' + s, q('B')); part('B' + s, 'C' + s, q('C')); part('C' + s, 'E' + s, q('E')); J['f' + s].rotation.order = J['b' + s].rotation.order = 'ZYX'; }
  const TL = fox ? 0.042 : 0.035; for (let i = 0; i < 10; i++) part(i ? 't' + (i - 1) : 'torso', 't' + i, [0, 0.27, -0.185 - i * TL]);
  J.ears = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 0.034, 0.04, -0.008); g.rotation.z = -s * 0.24; J.head.add(g); return g; });
  return { root, J, TL };
}

// THE POSES. y, z: the hips; hp, wp, cp: how the hips, waist and chest tip (degrees, nose up), wy, cy: how they bend round;
// n, ny: the neck; h, hy, hr: the head as it is held (up, round, tilted); te, tc: the tail's rise at its root and on toward its
// tip, ty: its curl; fl, fr, bl, br: the paws [x, y, z, tip, hock], or none where they stand on their own feet
const S0 = { y: 0.232, z: 0, hp: 0, hr: 0, wp: 0, cp: 0, wy: 0, cy: 0, n: 0, ny: 0, h: 0, hy: 0, hr2: 0, te: 40, tc: 40, ty: 0, eye: 1, ear: 0, yawn: 0, w: 0 };
const F0 = { fl: [-0.042, 0, 0.123, 0, 0], fr: [0.042, 0, 0.123, 0, 0], bl: [-0.05, 0, -0.146, 0, 0], br: [0.05, 0, -0.146, 0, 0] }, both = (f, b) => ({ fl: [-f[0], ...f.slice(1)], fr: f, bl: [-b[0], ...b.slice(1)], br: b });
const SIT = { ...S0, y: 0.074, hp: 54, wp: -13, cp: -17, n: 4, h: 0, te: -30, tc: 0, ty: 0.31, w: 1, ...both([0.03, 0, 0.082, 0, 0], [0.066, 0, -0.052, 0, 76]) };
const POSE = {
  walk: { ...S0, y: 0.221, te: 48, tc: 62 }, look: { ...S0, n: 6, te: 55, tc: 60 }, sit: SIT,
  watch: { ...S0, y: 0.074, hp: 5, wp: 2, cp: 5, n: 8, te: -20, tc: 0, ty: 0.2, w: 1, ...both([0.04, 0, 0.185, 0, 0], [0.072, 0, -0.07, 0, 82]) },
  sleep: { ...S0, y: 0.062, hp: 0, wp: -4, cp: -5, wy: 46, cy: 50, n: -58, ny: 34, h: -4, hy: 158, hr2: 14, te: -25, tc: 0, ty: -0.33, eye: 0, w: 1, fl: [0.205, 0, 0.032, 0, 0], fr: [0.195, 0, -0.038, 0, 0], bl: [0.045, 0.004, -0.085, 0, 70], br: [0.085, 0.004, -0.075, 0, 72] },
  bow: { ...S0, y: 0.242, z: -0.035, hp: -25, wp: -9, cp: 13, n: 22, h: 14, te: 62, tc: 30, eye: 0, ear: 0.5, w: 1, ...both([0.044, 0, 0.262, 0, 0], [0.052, 0, -0.15, 0, -6]) },
  reach: { ...S0, y: 0.205, z: 0.05, hp: 9, wp: 6, cp: 6, n: 14, h: 22, te: 12, tc: 10, eye: 0.1, w: 1, ...both([0.042, 0, 0.14, 0, 0], [0.05, 0, -0.21, 0, -46]) },
  crouch: { ...S0, y: 0.158, z: -0.01, hp: -9, wp: -3, cp: 6, n: -4, h: 6, te: -8, tc: 14, eye: 1, ear: -0.15, w: 1, ...both([0.046, 0, 0.16, 0, 0], [0.056, 0, -0.125, 0, 34]) },
  loaf: { ...S0, y: 0.068, hp: 3, wp: 1, cp: 3, n: 4, h: -4, te: -22, tc: 0, ty: 0.34, eye: 0.62, w: 1, ...both([0.03, 0, 0.088, 0, 0], [0.054, 0, -0.092, 0, 84]) }, // (all four paws tucked in: a loaf)
  roll: { ...S0, y: 0.092, hp: 0, hr: 122, wp: 4, cp: 6, cy: 26, n: -20, ny: 30, h: 4, hr2: 42, te: -4, tc: 10, ty: 0.12, w: 1, fl: [0.16, 0.2, 0.17, -40, 0], fr: [0.17, 0.09, 0.12, -30, 0], bl: [0.15, 0.17, -0.16, -30, 0], br: [0.17, 0.06, -0.12, -30, 0] }, // (on its back, or near it)
  rub: { ...S0, y: 0.228, hp: 4, n: 2, h: -6, te: 84, tc: 34, ear: 0.25, w: 0 },
  leap: { ...S0, y: 0.25, z: 0, hp: 26, wp: 4, cp: 0, n: -4, h: 0, te: 10, tc: -30, w: 1, fl: [-0.036, 0.13, 0.235, 35, 0], fr: [0.036, 0.1, 0.225, 45, 0], bl: [-0.05, 0.02, -0.25, 70, -62], br: [0.05, 0, -0.235, 70, -62] },
  dive: { ...S0, y: 0.27, z: 0, hp: -24, wp: -10, cp: 0, n: 18, h: -8, te: 50, tc: 30, w: 1, ...both([0.04, 0.02, 0.2, 5, 0], [0.052, 0.12, -0.08, 30, 10]) },
};
const NUM = Object.keys(S0), PAWS = ['fl', 'fr', 'bl', 'br'], SIDE = { fl: -1, fr: 1, bl: -1, br: 1 };
const blend = (a, b, k) => { const o = {}; for (const q of NUM) o[q] = mix(a[q], b[q], k); for (const q of PAWS) o[q] = (a[q] || F0[q]).map((x, i) => mix(x, (b[q] || F0[q])[i], k)); return o; };

const _q = Q(), _a = Q(), _v = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), abs = (o, up) => ({ p: o.position.clone().applyQuaternion(up.q).add(up.p), q: up.q.clone().multiply(o.quaternion) }), ORIGIN = { p: V(), q: Q() };
const turnTo = (o, up, x, y, z) => { o.quaternion.copy(_a.copy(up.q).invert()).multiply(_q.setFromEuler(_e.set(x, y, z))); };
// two bones and where they must reach (in the space the first hangs in; what is too far to the side is let go, never the height): fold +1 bends the joint forward, -1 back
function reach(a, b, end, t, fold) {
  const r = clamp(Math.atan2(t.x, Math.max(0.05, -t.y)), -0.6, 0.6), y = t.y / Math.cos(r), z = t.z, u = b.position, w = end.position, l1 = Math.hypot(u.y, u.z), l2 = Math.hypot(w.y, w.z), d = clamp(Math.hypot(y, z), Math.abs(l1 - l2) + 0.006, l1 + l2 - 0.0008), to = Math.atan2(-z, -y), A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), t1 = to - fold * A;
  const ky = -Math.cos(t1) * l1, kz = -Math.sin(t1) * l1, t2 = Math.atan2(-(-Math.sin(to) * d - kz), -(-Math.cos(to) * d - ky)), r1 = t1 - Math.atan2(-u.z, -u.y); a.rotation.set(r1, 0, r); b.rotation.set(wrap(t2 - Math.atan2(-w.z, -w.y) - r1), 0, 0);
}

export class Gait {
  constructor({ root, J, TL }, { fox = false, scale = 1, seed = Math.random() } = {}) {
    Object.assign(this, { root, J, TL, fox, scale, t: seed * 50 }); this.now = null; this.vel = {}; this.act = null; this.at = 0; this.ph = seed; this.foot = {}; this.glance = { y: 0, p: 0, till: 0 }; this.gy = this.gp = 0; this.gv = 0; this.pv = 0; this.tail = Array.from({ length: 10 }, () => [0, 0]); this.side = seed > 0.5 ? 1 : -1; this.bounce = 0; this.bv = 0; this.w = 0; this.gaze = [0, 0];
  }
  // what the pose is just now. M: the mind (sim/petMind.js)
  want(M, t, at) {
    const P = POSE;
    if (M.hop) { const k = M.hop.k, up = M.hop.y1 > M.hop.y0; if (k < 0) return blend(P.look, { ...P.crouch, y: 0.13, hp: up ? 12 : -14, h: up ? 26 : -24, fl: null, fr: null, bl: null, br: null }, sm(-0.75, -0.3, k)); return k < 0.5 ? blend(P.crouch, { ...P.leap, hp: up ? 34 : 6 }, sm(-0.05, 0.22, k)) : blend(P.leap, P.dive, sm(0.45, 0.82, k)); }
    switch (M.act) {
      case 'stretch': return at < 1.7 ? { ...P.bow, yawn: sm(0.35, 0.8, at) * sm(1.65, 1.3, at) } : at < 2.9 ? P.reach : P.look;
      case 'wash': { // licks a paw, then wipes it over the ear, and again
        const c = at % 5.2, ear = sm(3.0, 3.4, c) * sm(5.2, 4.8, c), l = Math.sin(t * 8.5), r = Math.sin(t * 5.2), paw = [mix(0.022, 0.062, ear), mix(0.165 + l * 0.008, 0.27 + r * 0.028, ear), mix(0.168, 0.135 + r * 0.02, ear), mix(-35, 20, ear), 0];
        return { ...SIT, hp: 52, cp: -19, n: mix(-12, -6, ear), h: mix(-26 + l * 5, -20 - r * 7, ear), hr2: mix(4, 20 + r * 5, ear), hy: mix(6, 14, ear), eye: 0.05, fr: paw };
      }
      case 'loaf': return { ...P.loaf, eye: 0.62 - 0.5 * sm(0.2, 0.9, Math.sin(t * 0.35)), h: P.loaf.h - 7 * sm(0.2, 0.9, Math.sin(t * 0.35)) }; // (its eyes keep closing)
      case 'yawn': { const y = sm(0.3, 0.95, at) * sm(2.2, 1.6, at); return { ...SIT, n: 4 + 8 * y, h: 24 * y, hr2: 9 * y, ear: 0.7 * y, eye: 1 - 0.96 * y, yawn: y }; }
      case 'knead': { const k = Math.sin(t * 3.6), a = sm(-0.2, 0.9, k), b = sm(-0.2, 0.9, -k); return { ...SIT, y: 0.092, hp: 30, wp: -6, cp: -9, n: -6, h: -8 + 3 * k, hr2: 5 * k, hy: 4 * k, cy: 4 * k, eye: 0.3, ear: 0.2, te: 6, tc: 46, ty: 0.12, fl: [-0.034, 0.034 * a, 0.135 + 0.022 * a, -24 * a, 0], fr: [0.034, 0.034 * b, 0.135 + 0.022 * b, -24 * b, 0] }; }
      case 'rub': { const k = Math.sin(at * 3.4); return { ...P.rub, hr2: 26 * k, hy: 16 * k, cy: 9 * k, wy: -5 * k, h: -8 - 6 * Math.abs(k), eye: 0.15 }; } // (cheek and brow, one side and the other)
      case 'weave': { const s = M.dir || 1, k = Math.sin(at * 2.6); return { ...P.rub, hr: -7 * s, wy: 3 * s, cy: 5 * s, hy: s * (16 + 12 * k), hr2: -s * (16 + 12 * k), h: -4 - 7 * k * k, eye: 0.2 }; } // (side and cheek against your leg)
      case 'roll': { // down on its side and over; it bats at the air, wriggles, and has a look at you upside down
        const d = sm(0, 0.8, at), w = Math.sin(t * 2.1), p = Math.sin(t * 5.2), q = blend({ ...P.watch, y: 0.085 }, P.roll, d); q.hr += w * 9 * d; q.wy = w * 5 * d; q.cy -= w * 6 * d; q.hr2 += 10 * Math.sin(t * 1.3) * d; q.hy = 14 * Math.sin(t * 0.9) * d; q.fl = [q.fl[0], q.fl[1] + 0.022 * p * d, q.fl[2] + 0.018 * p * d, q.fl[3], 0]; q.fr = [q.fr[0], q.fr[1] - 0.02 * p * d, q.fr[2] - 0.014 * p * d, q.fr[3], 0]; q.ear = 0.35 * d; return q; }
      case 'pet': { const k = Math.sin(t * 3.1), a = Math.max(0, k), b = Math.max(0, -k); return { ...SIT, cp: -13, n: 10, h: 12 + 5 * Math.sin(t * 2.2), hr2: 13 * Math.sin(t * 1.55), hy: 10 * Math.sin(t * 1.1), eye: 0.04, ear: 0.55, te: 28, tc: 70, ty: 0.05, fl: [-0.03, 0.022 * a, 0.082 + 0.012 * a, -20 * a, 0], fr: [0.03, 0.022 * b, 0.082 + 0.012 * b, -20 * b, 0] }; }
      case 'play': { // low in front, the hind end waggling; then the pounce, both paws; then a pat or two at it
        const c = at % 4.2, wag = sm(0.5, 0.9, c) * sm(1.9, 1.75, c) * Math.sin(t * 21), low = { ...P.crouch, wy: wag * 5, hr: wag * 6, z: P.crouch.z - 0.012 * sm(1.5, 1.85, c), y: 0.158 - 0.02 * sm(1.5, 1.85, c) }, k = (c - 1.88) / 0.62, pat = Math.sin((c - 2.7) * 9);
        if (c < 1.88) return low; if (k < 1) { const q = k < 0.5 ? blend(low, { ...P.leap, hp: 30 }, sm(0, 0.3, k)) : blend(P.leap, { ...P.dive, y: 0.24 }, sm(0.45, 0.85, k)); q.lift = Math.sin(Math.PI * k) * (this.fox ? 0.3 : 0.15); return q; }
        return { ...SIT, h: -14, n: -6, cp: -21, hy: 6 * pat, fr: [0.03 - 0.02 * pat, 0.055 + 0.035 * pat, 0.17 + 0.012 * pat, 10, 0], ...(this.fox && { ...P.crouch, h: -16 }) };
      }
      default: return P[M.act] || SIT;
    }
  }
  // M: { x, y, z, yaw, v, act, hop, joy }; look: a place to look at, or null. Puts the skeleton where it should be
  step(dt, M, look) {
    dt = clamp(dt, 0, 0.05); if (!dt) dt = 1e-4; const t = (this.t += dt), { J, scale: S, fox } = this; if (this.act !== M.act) { this.act = M.act; this.at = 0; } this.at += dt; const T = this.want(M, t, this.at), N = (this.now ||= (this.w = T.w, blend(T, T, 0))), fast = M.hop || M.act === 'play';
    if (!fox && M.act === 'walk' && M.follow > 0) { T.te = 80; T.tc = 74; } // (its tail straight up and hooked over at the tip: it is pleased with you)
    if (fox) { if (!M.hop && (M.act === 'walk' || M.act === 'look')) { T.te = M.act === 'walk' ? -8 : -26; T.tc = 38; if (M.act === 'walk') { T.y = 0.21; T.n = -12; T.h = 6; } } }
    // everything goes to its place as weight does: quick off, soft in, a hair past it
    const om = fast ? 17 : M.act === 'sleep' ? 5 : 8.5, step = (q, to, w = om, z = 0.86) => { const v = (this.vel[q] || 0) + ((to - N[q]) * w * w - 2 * z * w * (this.vel[q] || 0)) * dt; this.vel[q] = v; N[q] += v * dt; };
    for (const q of NUM) if (q === 'eye' || q === 'yawn' || q === 'ear') N[q] += (T[q] - N[q]) * (1 - Math.exp(-dt * 11)); else if (q !== 'w') step(q, T[q]);
    for (const q of PAWS) { const to = T[q] || F0[q], k = 1 - Math.exp(-dt * (fast ? 24 : M.act === 'wash' || M.act === 'pet' ? 16 : 10)); for (let i = 0; i < 5; i++) N[q][i] += (to[i] - N[q][i]) * k; }
    this.w = clamp(this.w + Math.sign(T.w - this.w) * Math.min(Math.abs(T.w - this.w), dt * (fast ? 7 : 2.6)), 0, 1); const w = sm(0, 1, this.w), lift = T.lift || 0;
    // a landing is taken in the legs
    if (this.air && !(M.hop && M.hop.k >= 0) && !(lift > 0.02)) this.bv -= 0.75; this.air = !!(M.hop && M.hop.k >= 0) || lift > 0.02; this.bv += (-this.bounce * 190 - this.bv * 15) * dt; this.bounce += this.bv * dt;

    // ---- the steps
    const last = this.yaw ?? M.yaw, spin = wrap(M.yaw - last); this.yaw = M.yaw; const vl = M.v / S, go = sm(0.02, 0.22, vl), run = fox ? sm(0.7, 0.92, vl) : sm(0.75, 1.35, vl), gal = (this.gal = sm(fox ? 1.2 : 1.05, fox ? 1.6 : 1.4, vl) * (1 - w)), Lc = mix(mix(fox ? 0.374 : 0.35, 0.54, run), 0.8, gal), duty = mix(mix(0.62, 0.46, run), 0.26, gal), sy = Math.sin(M.yaw), cy = Math.cos(M.yaw); this.ph = (this.ph + (vl / Lc) * dt) % 1; this.turn = (this.turn || 0) + (spin / dt - (this.turn || 0)) * (1 - Math.exp(-dt * 7));
    const off = { bl: 0, fl: mix(0.72, 0.5, run), br: mix(0.5, 0.9, gal), fr: mix(mix(0.22, 0, run), 0.4, gal) }, home = (q) => F0[q], world = (x, z) => [M.x + (x * cy + z * sy) * S, M.z + (-x * sy + z * cy) * S], local = (X, Z) => { const a = (X - M.x) / S, b = (Z - M.z) / S; return [a * cy - b * sy, a * sy + b * cy]; }, paw = {};
    const busy = PAWS.filter((q) => this.foot[q]?.s >= 0).length;
    for (const q of PAWS) {
      const h = home(q), f = (this.foot[q] ||= { at: world(h[0], h[2]), s: -1, from: null }), reachF = vl > 0.05 ? (Lc * duty) / 2 : 0;
      if (this.w > 0.96 || M.hop) { f.at = world(h[0], h[2]); f.s = -1; }
      let [x, z] = f.s < 0 ? local(...f.at) : f.from; const p = (this.ph + off[q]) % 1, far = Math.hypot(x - h[0], z - h[2]);
      if (f.s < 0) { if ((vl > 0.05 && p > duty) || far > mix(0.15, 0.21, gal) || (vl <= 0.05 && far > 0.022 && busy < 2 && !this.foot[{ fl: 'fr', fr: 'fl', bl: 'br', br: 'bl' }[q]]?.go)) { f.s = 0; f.from = [x, z]; f.go = true; } }
      let y = 0, tip = 0; if (f.s >= 0) {
        f.s = Math.max(f.s + dt / mix(0.24, 0.17, run) * (vl > 0.05 ? 0.55 * (1 - 0.7 * gal) : 1), vl > 0.05 && p > duty ? (p - duty) / (1 - duty) : 0); const k = Math.min(1, f.s), e = sm(0.12 * gal, 1 - 0.12 * gal, k), tx = h[0] * mix(1, fox ? 0.34 + 0.36 * gal : 0.62, go), tz = h[2] + reachF; x = mix(f.from[0], tx, e) + Math.sign(h[0]) * (fox ? 0.016 : 0.006) * Math.sin(Math.PI * e) * go; /* (round the leg it stands on) */ z = mix(f.from[1], tz, e) + gal * 0.055 * (k < 0.4 ? -Math.sin((k / 0.4) * Math.PI) : k > 0.5 ? Math.sin((k - 0.5) * 2 * Math.PI) : 0); /* (galloping, a leg is thrown out behind, and then ahead) */ y = Math.sin(Math.PI * Math.min(1, k * 1.06)) * mix(mix(0.026, 0.05, run), q[0] === 'f' ? 0.085 : 0.07, gal) * (far > 0.02 || go ? 1 : 0.6); tip = 55 * Math.sin(Math.PI * k) * (1 - k * 1.25); y = Math.max(0, y); if (k >= 1) { f.at = world(tx, tz); f.s = -1; f.go = false; } }
      const back = clamp((h[2] - z) / 0.1, -1, 1.3); // (left behind, it goes up on its toes)
      const heel = f.s < 0 ? Math.max(0, back) ** 2 * go * 22 : 0; paw[q] = [x, y + heel * 0.0005, z, tip + heel, q[0] === 'b' ? -back * 24 * go - tip * 0.5 : 0];
    }

    // ---- the body
    const c1 = Math.sin(this.ph * 2 * Math.PI), c2 = Math.cos(this.ph * 4 * Math.PI), g = go * (1 - w) * (1 - gal * 0.85), breath = Math.sin(t * (M.act === 'sleep' ? 1.5 : 2.6)) * (M.act === 'sleep' ? 0.022 : 0.01), bend = clamp(this.turn * 0.16, -0.5, 0.5) * (1 - w), flex = Math.sin(this.ph * 4 * Math.PI + 0.6) * run * 5 * (1 - w) * (1 - gal);
    // (galloping: open, the back long, as it flies from the hind paws; folded as it flies from the front ones; the whole of it rocking between)
    const long = Math.cos((this.ph - 0.43) * 2 * Math.PI) * gal, rock = Math.sin((this.ph + 0.04) * 2 * Math.PI) * gal, fly = Math.cos((this.ph - 0.43) * 4 * Math.PI) * gal, lean = clamp(this.turn * 0.075, -0.3, 0.3) * gal;
    J.hips.position.set(-c1 * 0.006 * g, N.y + c2 * mix(0.0035, 0.009, run) * g + fly * 0.02 - gal * 0.004 + this.bounce + lift, AT.hips[2] + N.z); J.hips.rotation.set(-(N.hp + flex * 0.6 - long * 13 + rock * 7) * D, -c1 * 0.07 * g, (N.hr + c1 * 4 * g) * D - lean);
    J.waist.rotation.set(-(N.wp - flex + long * 15 - gal * 2) * D, N.wy * D + bend * 0.5 + c1 * 0.05 * g, 0); J.chest.rotation.set(-(N.cp + flex * 0.4 + long * 7) * D, N.cy * D + bend * 0.5 + c1 * 0.07 * g, -c1 * 5 * g * D); J.waist.scale.setScalar(1 + breath); J.chest.scale.setScalar(1 / (1 + breath) * (1 + breath * 0.5));
    // (the shoulder blades slide along the ribs with the legs, and rise over the one that carries)
    for (const s of [-1, 1]) { const a = paw[s < 0 ? 'fl' : 'fr'], k = clamp((a[2] - F0.fl[2]) / 0.12, -1, 1) * go * (1 - w), on = this.foot[s < 0 ? 'fl' : 'fr'].s < 0 ? 1 - k * k : 0; J['f' + s].position.set(LEG.f[0] * s, LEG.f[1] - AT.chest[1] + 0.005 * on * go * (1 - w), LEG.f[2] - AT.chest[2] + k * 0.02); }
    const hips = abs(J.hips, ORIGIN), waist = abs(J.waist, { p: J.torso.position.clone().add(hips.p), q: hips.q }), chest = abs(J.chest, waist);

    // ---- the head: at you, at what it plays with, or about the room in quick glances; it holds steady while the body rolls
    const still = M.act === 'sleep' || M.act === 'wash' || M.act === 'pet' || M.act === 'stretch' || M.act === 'weave' || M.hop; let ly = 0, lp = 0;
    if (look && !still) { const [x, z] = local(look.x, look.z), d = Math.hypot(x, z), a = Math.atan2(x, z); ly = Math.abs(a) < 2.3 ? clamp(a, -1.15, 1.15) : 0; lp = clamp(Math.atan2((look.y - M.y) / S - 0.36, Math.max(0.15, d)), -0.6, 0.62) * (Math.abs(a) < 2.3 ? 1 : 0); }
    else if (!still) { const G = this.glance; if (t > G.till) { G.till = t + 1.2 + Math.random() * 3.4; const k = M.act === 'walk' ? 0.35 : 1; G.y = (Math.random() - 0.5) * 1.7 * k; G.p = (Math.random() - 0.35) * 0.45 * k; } ly = G.y; lp = G.p; }
    if (M.act === 'walk' && !look) ly += clamp(this.turn * 0.3, -0.6, 0.6);
    ly *= 1 - 0.75 * (this.gal || 0); lp *= 1 - 0.6 * (this.gal || 0); const spring = (x, v, to, o) => { v += ((to - x) * o * o - 1.7 * o * v) * dt; return [x + v * dt, v]; }; [this.gy, this.gv] = spring(this.gy, this.gv, ly, 10); [this.gp, this.pv] = spring(this.gp, this.pv, lp, 10); this.gaze = [clamp((ly - this.gy) * 0.28 + this.gy * 0.06, -0.16, 0.16), clamp((lp - this.gp) * 0.3 + lp * 0.1, -0.1, 0.12)];
    if (!fox) { const I = (this.tilt ||= { to: 0, x: 0, v: 0, till: 3 }); if (t > I.till || I.till > t + 9) { I.till = t + 1.6 + Math.random() * 4; I.to = look && w > 0.9 && !still && Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 10) : 0; } if (still || w < 0.5) I.to = 0; [I.x, I.v] = spring(I.x, I.v, I.to, 9); } const tilt = fox ? 0 : this.tilt.x; // (what are you? its head goes over to one side)
    J.neck.rotation.set(-((N.n - gal * 11 - long * 5) * D + this.gp * 0.35), N.ny * D + this.gy * 0.45, 0); const neck = abs(J.neck, chest); turnTo(J.head, neck, -(N.h * D + this.gp) + c2 * 0.02 * g, N.hy * D + this.gy + bend * 0.6 * (1 - 0.6 * gal), (N.hr2 + tilt) * D - this.gy * 0.1 + c1 * 0.02 * g);
    J.ears.forEach((e, i) => { const s = i ? 1 : -1, fl = (this.flick ||= [0, 0]); if (Math.random() < dt * 0.22) fl[i] = 1; fl[i] = Math.max(0, fl[i] - dt * 3.2); e.rotation.set(-0.35 * Math.max(0, N.ear) - run * 0.35 - gal * 0.55, s * -this.gy * 0.12, -s * (0.24 + N.ear * 0.75) + s * Math.sin(fl[i] * 19) * 0.24 * fl[i]); });

    // ---- the legs reach for their paws
    for (const q of PAWS) {
      const s = SIDE[q], front = q[0] === 'f', p = N[q], a = paw[q], x = mix(a[0], p[0], w), z = mix(a[2], p[2], w), y = mix(a[1], p[1] + lift, w) + 0.03 * 4 * w * (1 - w) * (front ? 1 : 0.6), tip = mix(a[3], p[3], w) * D, hock = mix(a[4], p[4], w) * D, up = front ? chest : hips, inv = up.q.clone().invert();
      const [A, B, C] = front ? [J['f' + s], J['F' + s], J['P' + s]] : [J['b' + s], J['B' + s], J['C' + s]], to = _v.set(x, y + (front ? LEG.P[1] : LEG.E[1]) + Math.sin(Math.max(0, tip)) * 0.026, z);
      if (!front) { const hy = LEG.C[1] - LEG.E[1], hz = LEG.C[2] - LEG.E[2]; to.y += hy * Math.cos(hock) + hz * Math.sin(hock); to.z += -hy * Math.sin(hock) + hz * Math.cos(hock); }
      to.sub(up.p).applyQuaternion(inv).sub(A.position); reach(A, B, C, to, front ? -1 : 1);
      let low = abs(B, abs(A, up)); if (low.p.y < 0.004 && w > 0.5) { const was = low.p.y; reach(A, B, C, to, front ? 1 : -1); low = abs(B, abs(A, up)); if (low.p.y < was) { reach(A, B, C, to, front ? -1 : 1); low = abs(B, abs(A, up)); } } // (no elbow goes into the floor: it folds the other way, under the body)
      const toe = front ? 0 : s * 0.12; turnTo(C, low, front ? tip : -hock, N.hy * D * 0.35 * w * (M.act === 'sleep' ? 1 : 0) + toe, 0); if (!front) turnTo(J['E' + s], abs(C, low), tip, toe, 0);
    }

    // ---- the tail: each joint follows the one before a little late, lies on the floor when it comes to it, and never quite rests
    const lazy = M.act === 'sleep', keen = M.act === 'play' ? 3.2 : M.act === 'watch' ? 1.5 : 1, side = lazy ? 1 : this.side, thick = fox ? 0.03 : 0.012; let up = hips, y = hips.p.y + _v.copy(J.t0.position).applyQuaternion(hips.q).y;
    // (a cat's says what it is thinking: now and then a slow swish, a tap of the tip, a shiver of joy)
    const W = (this.whim ||= { is: 0, at: 0, len: 1, till: 2 }); if (!fox) { W.at += dt; if (W.at > W.till) { W.is = 1 + Math.floor(Math.random() * 3); W.at = 0; W.len = 1.6 + Math.random() * 2; W.till = W.len + 0.8 + Math.random() * 4; } } const env = !fox && W.at < W.len ? Math.sin((W.at / W.len) * Math.PI) * (lazy ? 0.3 : 1) : 0, joy = !fox && (M.act === 'rub' || M.act === 'weave' || M.act === 'pet') ? 1 : 0;
    for (let i = 0; i < 10; i++) {
      const st = this.tail[i], u = i / 9, sway = Math.sin(t * (lazy ? 0.5 : 1.5 + keen * 0.6) - i * 0.62) * (lazy ? 0.03 : 0.09 + 0.05 * keen + go * 0.08) * (0.25 + u), tipFlick = (M.act === 'watch' || M.act === 'play') && Math.sin(t * 0.9) > 0.3 ? Math.sin(t * 7 - i) * 0.4 * u * u : 0, e = (N.te + N.tc * u) * D + Math.sin(t * 1.1 - i * 0.5) * 0.05 * (0.3 + u), yw = side * N.ty * (i + 0.6) + sway + tipFlick - clamp(this.turn * 0.22, -0.7, 0.7) * u * (1 - w), k = 1 - Math.exp(-dt * (15 - i * 1.05));
      st[1] -= spin * (0.12 + 0.5 * u) * (1 - w); if (!this.warm) { st[0] = e; st[1] = yw; st[2] = st[3] = 0; }
      if (fox) { st[0] += (e - st[0]) * k; st[1] += (yw - st[1]) * k; } else { // (each joint a spring, looser toward the tip: it swings past where it is going, and back)
        const o = 17 - 9 * u, z2 = 2 * mix(0.62, 0.4, u) * o, e2 = mix(e, 0.12 + 0.35 * u, this.gal) + env * (W.is === 1 ? 0.5 * u * Math.sin(W.at * 6 - i * 0.55) : W.is === 2 ? 0.85 * u ** 3 * Math.abs(Math.sin(W.at * 5)) : 0) + joy * 0.05 * Math.sin(t * 34 - i) * u, yw2 = yw * (1 - 0.6 * this.gal) + env * (W.is === 1 ? 0.55 : W.is === 3 ? 0.8 : 0) * u * Math.sin(W.at * 4 - i * 0.6);
        st[2] = (st[2] || 0) + ((e2 - st[0]) * o * o - z2 * (st[2] || 0) - this.bv * 9 * u) * dt; st[3] = (st[3] || 0) + ((yw2 - st[1]) * o * o - z2 * (st[3] || 0)) * dt; st[0] = clamp(st[0] + st[2] * dt, -2.6, 2.9); st[1] = clamp(st[1] + st[3] * dt, -3.4, 3.4); }
      let el = st[0] + (fox ? 0 : this.gal * 0.34 * u * Math.sin(this.ph * 2 * Math.PI - i * 0.5)); const rest = thick * (fox ? 0.5 + Math.sin(Math.min(1, u * 1.1) * 3) * 0.8 : 1); if (y + Math.sin(el) * this.TL < rest) el = Math.asin(clamp((rest - y) / this.TL, -0.9, 0.9)); y += Math.sin(el) * this.TL;
      turnTo(J['t' + i], up, el, st[1], 0); up = { p: up.p, q: up.q.clone().multiply(J['t' + i].quaternion) };
    } this.warm = true;
    return { eye: N.eye, yawn: N.yawn };
  }
}
