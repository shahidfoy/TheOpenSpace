// THE AZURE DRAGON, sculpted by hand with clay.js (and its kin, the serpents)
import * as THREE from 'three';
import { V, aim, ball, bands, both, horn, join, less, limb, lock, mesh, plates, put, scales, sculpt, tube } from './clay.js';
import { flat, lit } from './toon.js';
let seed = 11; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); }, sow = (n) => { seed = n * 7919 + 13; };
const ballAt2 = (x, y, z, c) => { const b = mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.026, 0.02, 0.03), flat(c)); b.position.set(x, y, z); return b; };
const group = () => new THREE.Group(), INK = '#150d1c';

// ---- A DRAGON'S HEAD, looking along +z, about 1 long. c: { skin, dark, belly, mane, tip, horn, eye, mouth }; serpent: no horns, no mane, a crest
export function dragonHead(c, { open = 0.5, serpent = false, n = 110, sd = 1 } = {}) {
  sow(sd); const g = group(), skin = flat(c.skin), dark = flat(c.dark), bone = flat('#fff3d6'), mane = bands([[0, c.mane], [0.55, c.tip]]), hornM = bands([[0, c.horn], [0.7, '#fff6dc']]);
  const upper = join(0.07, ball([0, 0.1, -0.16], [0.27, 0.25, 0.33]), limb([0, 0.07, 0.05], [0, 0.02, 0.56], 0.19, 0.135), ball([0, 0.07, 0.66], [0.155, 0.105, 0.115]), both(ball([0.085, 0.125, 0.69], [0.062, 0.055, 0.075])), both(limb([0.12, 0.25, 0.24], [0.25, 0.33, -0.2], 0.075, 0.085)), both(ball([0.2, -0.02, -0.08], [0.13, 0.15, 0.2])), both(limb([0.1, -0.035, 0.66], [0.19, -0.05, 0.08], 0.05, 0.06)));
  const cut = less(0.02, upper, both(ball([0.1, 0.13, 0.765], [0.026, 0.02, 0.04])), ball([0, -0.33, 0.45], [0.5, 0.245, 0.9]));
  g.add(sculpt(cut, [-0.45, -0.3, -0.56], [0.45, 0.5, 0.86], n, skin));
  const jaw = group(); jaw.position.set(0, -0.06, -0.1); jaw.rotation.x = 0.12 + open * 0.75; g.add(jaw);
  jaw.add(sculpt(less(0.02, join(0.06, both(limb([0.15, -0.05, 0], [0.085, -0.06, 0.6], 0.085, 0.055)), limb([0, -0.08, 0], [0, -0.08, 0.64], 0.12, 0.075)), ball([0, 0.13, 0.4], [0.4, 0.14, 0.6])), [-0.3, -0.25, -0.2], [0.3, 0.1, 0.8], 70, flat(c.belly)));
  const mouth = mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.15, 0.17, 0.3), flat(c.mouth || '#8c1230')); mouth.position.set(0, -0.12, 0.05); mouth.rotation.x = open * 0.35; g.add(mouth);
  jaw.add(tube([V(0, 0, 0.1), V(0, 0.05, 0.35), V(0, 0.03, 0.56), V(0.02, 0.1, 0.72)], (t) => [0.065 * (1 - t ** 3) + 0.004, 0.022], flat('#ff5f7e')));
  const fang = (p, x, y, z, l, r, up) => p.add(horn([V(x, y, z), V(x * 1.03, y + up * l * 0.55, z + 0.012), V(x * 0.97, y + up * l, z - 0.015)], r, bone));
  for (const s of [-1, 1]) { fang(g, s * 0.1, -0.035, 0.66, 0.2, 0.034, -1); for (let i = 0; i < 5; i++) fang(g, s * (0.125 + i * 0.012), -0.05, 0.54 - i * 0.095, 0.075 + (i === 3) * 0.05, 0.023, -1); fang(jaw, s * 0.07, -0.02, 0.6, 0.15, 0.028, 1); for (let i = 0; i < 4; i++) fang(jaw, s * (0.085 + i * 0.016), -0.015, 0.48 - i * 0.1, 0.07, 0.02, 1);
    // (the eye, under its brow)
    const e = group(); aim(e, V(s * 0.205, 0.17, 0.13), V(s * 0.85, 0.12, 0.62)); e.rotateZ(s * 0.3); const w = mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.1, 0.066, 0.05), lit(c.eye)), p = mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.018, 0.056, 0.02), lit(INK)); p.position.z = 0.043; put(e, w, p); g.add(e);
    g.add(tube([V(s * 0.095, 0.195, 0.36), V(s * 0.225, 0.245, 0.2), V(s * 0.3, 0.33, -0.02), V(s * 0.37, 0.43, -0.2)], (t) => [0.062 * Math.sin(Math.min(1, t * 3 + 0.08) * 1.57) * (1 - t) ** 0.6 + 0.003, 0.042 * Math.sin(Math.min(1, t * 3 + 0.1) * 1.57) * (1 - t) ** 0.5 + 0.004], dark));
    // (a pale lip, folds on the snout, and spikes along the cheek)
    g.add(tube([V(s * 0.0, -0.03, 0.785), V(s * 0.09, -0.04, 0.765), V(s * 0.15, -0.05, 0.66), V(s * 0.165, -0.06, 0.4), V(s * 0.235, -0.07, 0.1), V(s * 0.29, -0.03, -0.14)], (t) => 0.02 + 0.006 * t, flat(c.belly), { n: 40, m: 12 })); g.add(ballAt2(s * 0.09, 0.14, 0.755, c.dark)); for (let i = 0; i < 3; i++) g.add(horn([V(s * 0.27, 0.0 - i * 0.05, -0.1 - i * 0.05), V(s * 0.37, 0.02 - i * 0.07, -0.18 - i * 0.05), V(s * 0.43, 0.06 - i * 0.09, -0.33 - i * 0.04)], 0.036, flat(c.belly)));
    if (!serpent) { g.add(horn([V(s * 0.13, 0.3, -0.2), V(s * 0.2, 0.52, -0.42), V(s * 0.3, 0.66, -0.78), V(s * 0.3, 0.9, -1.1)], 0.068, hornM), horn([V(s * 0.245, 0.58, -0.56), V(s * 0.36, 0.76, -0.56), V(s * 0.4, 0.92, -0.66)], 0.04, hornM), horn([V(s * 0.29, 0.69, -0.84), V(s * 0.4, 0.8, -0.92), V(s * 0.46, 0.92, -1.04)], 0.032, hornM));
      g.add(tube([V(s * 0.13, 0.05, 0.7), V(s * 0.34, 0.12, 0.86), V(s * 0.52, 0.02, 0.62), V(s * 0.66, 0.16, 0.25), V(s * 0.9, 0.06, 0.0), V(s * 1.02, 0.2, -0.3)], (t) => 0.024 * (1 - t) ** 0.7 + 0.004, flat(c.tip)));
      g.add(lock([V(s * 0.26, 0.16, -0.24), V(s * 0.5, 0.26, -0.36), V(s * 0.72, 0.3, -0.62)], 0.11, bands([[0, c.skin], [0.5, c.belly]]), { up: V(0, 0.4, 1), th: 0.2 })); }
    else for (let i = 0; i < 4; i++) g.add(lock([V(s * (0.2 + i * 0.01), 0.24 - i * 0.12, -0.3), V(s * (0.42 + i * 0.02), 0.34 - i * 0.17, -0.5), V(s * (0.56 - i * 0.03), 0.46 - i * 0.24, -0.86)], 0.085, mane, { up: V(s, 0.3, 0.5), th: 0.3 })); }
  // (the mane: two rings of locks, swept back)
  const M = serpent ? 5 : 30; for (let i = 0; i < M; i++) { const q = i % 2, a = serpent ? (i / (M - 1) - 0.5) * 1.2 : (i / (M - 1) - 0.5) * 5.0, r = q ? 0.27 : 0.23, L = (serpent ? 0.45 : 0.62 + 0.26 * q) * rnd(0.85, 1.2), x = Math.sin(a), y = Math.cos(a), b = V(x * r, 0.06 + y * r, -0.26 - 0.07 * q), w = rnd(-0.12, 0.12); g.add(lock([b, V(x * (r + 0.16 * L + 0.06), 0.06 + y * (r + 0.2 * L) + w * 0.3, -0.3 - L * 0.4), V(x * (r + 0.26 * L) + w, 0.1 + y * (r + 0.24 * L), -0.3 - L * 0.85), V(x * (r + 0.17 * L) + w * 1.6, 0.2 + y * (r + 0.3 * L), -0.3 - L * 1.25)], 0.085, mane, { up: V(x, y, 0.2), th: 0.4 })); }
  if (!serpent) for (let i = 0; i < 5; i++) jaw.add(lock([V((i - 2) * 0.045, -0.13, 0.5 - Math.abs(i - 2) * 0.05), V((i - 2) * 0.07, -0.28, 0.46), V((i - 2) * 0.1 + 0.02, -0.46 + Math.abs(i - 2) * 0.06, 0.34)], 0.042, mane, { up: V(0, 0, 1) }));
  return g;
}
// A LEG: out of the body at the shoulder, down to the elbow, and on to the wrist; then the foot, in one piece: three toes forward and one
// back, arched, each with a hooked claw. joints: [elbow, wrist] (or knee and ankle); toes: which way they point; top: the back of the foot
function leg(c, f, R, { s, root = 0.3, joints: [k, w], toes, top, tuft, size = 1, thigh = 1 }, mane) {
  const g = group(), a = f.p.clone().addScaledVector(f.S, s * R * root), sk = scales(c.skin, c.dark), bone = flat('#fff3d6'), q = R * size; sk.map.repeat.set(5, 8);
  const swell = (t, at, w) => Math.exp(-(((t - at) / w) ** 2)), up = k.clone().sub(a).normalize(), lo = w.clone().sub(k).normalize();
  g.add(tube([a, a.clone().lerp(k, 0.55).addScaledVector(lo, -q * 0.12), k.clone().addScaledVector(up, -q * 0.12), k.clone().addScaledVector(lo, q * 0.22), k.clone().lerp(w, 0.6), w.clone().addScaledVector(lo, q * 0.1)], (t) => q * (0.34 + 0.34 * thigh * swell(t, 0.12, 0.28) + 0.10 * swell(t, 0.52, 0.10) + 0.12 * swell(t, 0.68, 0.14) - 0.03 * swell(t, 0.9, 0.08)), sk, { n: 90, m: 28 }));
  // the foot, built looking along +z with its back up (+y), 1 = R
  const foot = group(), F = [ball([0, 0, -0.02], [0.36, 0.27, 0.36]), limb([0, 0.0, -0.62], [0, 0.02, 0.0], 0.30, 0.31)], T = [[-0.62, 1], [0, 1.12], [0.62, 1], [2.45, 0.78]];
  for (const [y, L] of T) { const d = (u, h) => [Math.sin(y) * u * L, h, Math.cos(y) * u * L]; F.push(limb(d(0.12, 0.02), d(0.56, 0.20), 0.20, 0.175), limb(d(0.56, 0.20), d(0.92, 0.0), 0.175, 0.135)); foot.add(horn([d(0.84, 0.03), d(1.08, 0.03), d(1.32, -0.10), d(1.44, -0.34)].map((v) => V(...v)), 0.135, bone)); }
  foot.add(sculpt(join(0.11, ...F), [-1.15, -0.45, -1.0], [1.15, 0.5, 1.35], 84, flat(c.skin))); aim(foot, w.clone().addScaledVector(lo, q * 0.22), toes, top, q); g.add(foot);
  for (let i = 0; i < 5; i++) { const v = (i - 2) / 2, o = tuft.clone().normalize(), x = V().crossVectors(o, V(0, 0, 1)).normalize(), b = k.clone().addScaledVector(o, q * 0.28).addScaledVector(x, v * q * 0.22), L = q * (2.1 - 0.75 * Math.abs(v)) * (i % 2 ? 0.82 : 1); g.add(lock([b, b.clone().addScaledVector(o, L * 0.5).addScaledVector(x, v * L * 0.22), b.clone().addScaledVector(o, L).addScaledVector(x, v * L * 0.16 + L * 0.34)], q * 0.2, mane, { up: V(0, 0, 1), k: 0.25, th: 0.5 })); }
  return g;
}
// its body along P (from the tail's end to the neck), r thick at its most. legs: where on it (t), which side (s), and the rest as in leg()
export function dragon(c, P, { r = 0.24, rep = [14, 60], head = {}, hs = 1, look = null, up = V(0, 1, 0), legs = [], spines = 46, serpent = false, tail = true, neck = false } = {}) {
  const g = group(), th = (t) => neck ? r * (1.15 - 0.3 * t) : r * (0.06 + 0.94 * Math.min(1, Math.sin(Math.min(1, t * 1.25 + 0.02) * Math.PI / 2) ** 0.9)) * (1 - 0.26 * Math.max(0, (t - 0.72) / 0.28)), body = tube(P, (t) => [th(t), th(t) * 1.06], scales(c.skin, c.dark), { n: 420, m: 36, up, rep }), F = body.userData.F; g.add(body);
  g.add(tube(P, (t) => [th(t) * 0.68, th(t) * 0.72], plates(c.belly, c.belly2), { n: 420, m: 26, up, rep: [1, rep[1] * 0.9], off: [0, -0.52] }));
  const mane = bands([[0, c.mane], [0.5, c.tip]]);
  for (let i = 0; i < spines; i++) { const t = 0.05 + 0.92 * (i / spines), f = body.userData.at(t), h = th(t) * (i % 2 ? 1.0 : 0.75), b = f.p.clone().addScaledVector(f.U, th(t) * 0.9); g.add(lock([b.clone().addScaledVector(f.T, h * 0.3), b.clone().addScaledVector(f.U, h * 0.75).addScaledVector(f.T, -h * 0.25), b.clone().addScaledVector(f.U, h * 1.05).addScaledVector(f.T, -h * 1.15)], h * 0.42, mane, { up: f.T.clone(), th: 0.5, k: 0.2, root: 0.8 })); }
  if (tail) { const f = F[0]; for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.1, L = r * (3.2 - Math.abs(a) * 1.0), d = f.T.clone().multiplyScalar(-Math.cos(a)).addScaledVector(f.U, Math.sin(a)); g.add(lock([f.p.clone().addScaledVector(f.T, r * 0.2), f.p.clone().addScaledVector(d, L * 0.5).addScaledVector(f.U, 0.1 * L), f.p.clone().addScaledVector(d, L).addScaledVector(f.U, 0.3 * L * Math.sign(a || 1) * 0.4)], r * 0.4, mane, { up: f.S })); } }
  for (const l of legs) g.add(leg(c, body.userData.at(l.t), th(l.t), l, mane));
  const e = F[F.length - 1], hd = dragonHead(c, { serpent, ...head }); aim(hd, e.p.clone().addScaledVector(e.T, r * 0.35), look ? look.clone().sub(e.p) : e.T, head.up || e.U, hs); g.add(hd); g.userData.head = hd; return g;
}
