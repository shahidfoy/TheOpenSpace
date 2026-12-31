import * as THREE from 'three';
import { lean } from '../lean.js';
import { Wood } from './treeOfLife.js';
import { Brush, INK } from './wilds.js';

// THE GARDEN'S TREES, grown rather than put together. A trunk that leans and turns stands on roots of its own, with burls on it and
// the stubs of limbs it has lost; it gives off crooked limbs, those give off branches, and those twigs, every one thinner than what
// it left. The leaves sit at the ends of the twigs in small sprays, so the wood and the sky show between them.
// A kind is two geometries, its wood and its leaves (wilds.js sets them out, one instanced mesh of each)

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const BLUSH = [['#e79ab8', '#fff6f8', 1], ['#de7ba6', '#ffe0ea', 1], ['#cf5790', '#ffbdd4', 1]];

// h: height; girth: the trunk's radius; crown: how far out it reaches; split: where the limbs begin (of h); n: how many;
// rise: how steeply they leave; pad: 0 a round crown .. 1 its leaves in level tiers; bark: 0 furrowed, 1 a cherry's, 2 pale and smooth
function grow(seed, { h, girth, crown, split = 0.42, n = 7, rise = 0.75, pad = 0, bark = 0, ink, cell = 'round', card = 0.62, tip = 0.4, petals = false, some = null }) {
  const b = new Brush(seed), R = b.R, W = new Wood(), small = lean(), rv = () => V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2), a0 = R() * TAU, core = V(0, h * 0.66, 0), ends = [];
  // ---- the trunk
  const top = h * 0.74, ph = R() * 9, spine = (t) => V(Math.cos(a0) * tip * Math.sin(t * 2.3) + 0.09 * Math.sin(t * 9 + ph), t * top, Math.sin(a0) * tip * Math.sin(t * 2.3) + 0.09 * Math.cos(t * 7 + ph)), TR = (t) => girth * (1.02 - t * 0.74);
  const knots = Array.from({ length: 4 }, () => [R() * TAU, 0.14 + R() * 0.6, 0.22 + R() * 0.2]), wide = (a, t) => { const foot = Math.max(0, 1 - t / 0.17), q = a + t * 1.6; let w = 0.96 + 0.07 * Math.sin(q * 3 + ph) + 0.05 * Math.sin(q * 5 - t * 6) + foot * foot * (0.5 + 0.55 * Math.max(0, Math.sin(a * 4 + ph))); for (const [ka, kt, s] of knots) { const d = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)); w += s * Math.exp(-((d * d) / 0.18 + ((t - kt) ** 2) / 0.0012)); } return w; };
  const m = 9, line = Array.from({ length: m + 1 }, (_, i) => ({ p: spine(i / m).add(V(0, i ? 0 : -0.12, 0)), r: TR(i / m) })); W.limb(line, { sides: small ? 9 : 16, per: small ? 2 : 4, vein: bark, wide, tip: false });
  // (its roots, seen for a little way before they go under)
  for (let k = 0, q = small ? 4 : 6; k < q; k++) { const a = (k / q) * TAU + R() * 0.7, l = girth * (3.2 + R() * 2.4), r = girth * (0.42 + R() * 0.18), s = (R() - 0.5) * 0.7, at = (u, y) => V(Math.cos(a + s * u) * (girth * 0.5 + l * u), y, Math.sin(a + s * u) * (girth * 0.5 + l * u)); W.limb([{ p: at(0, girth * 1.5), r }, { p: at(0.25, girth * 0.55), r: r * 0.95 }, { p: at(0.55, girth * 0.12), r: r * 0.7 }, { p: at(0.8, -0.02), r: r * 0.5 }, { p: at(1, -0.13), r: r * 0.25 }], { sides: small ? 5 : 8, per: small ? 1 : 3, vein: bark, tip: false }); }
  // (limbs it has lost)
  for (let k = 0; k < (small ? 1 : 3); k++) { const t = 0.2 + R() * 0.3, a = R() * TAU, d = V(Math.cos(a), 0.5, Math.sin(a)).normalize(), c = spine(t), r = girth * (0.2 + R() * 0.16); W.limb([[0.5, 1.5], [1.1, 1.05], [1.5 + R(), 0.9], [1.7 + R(), 0.75]].map(([q, w]) => ({ p: c.clone().addScaledVector(d, q * girth), r: r * w })), { sides: 7, per: 2, vein: bark, tip: false }); }
  // ---- the limbs, and all they carry
  const twig = (p, d, l, r) => { const k = rv().multiplyScalar(0.3), e = p.clone().addScaledVector(d, l), mid = p.clone().lerp(e, 0.5).addScaledVector(k, l * 0.5); W.limb([{ p, r }, { p: mid, r: r * 0.7 }, { p: e, r: r * 0.3 }], { sides: 3, per: 1, vein: bark, tip: false }); ends.push([e, d, mid]); };
  const bough = (from, dir, len, r, lv) => {
    const N = lv ? 3 : 5, d = dir.clone(), side = rv().cross(d).normalize(), pts = [{ p: from.clone(), r: r * 1.25 }]; let p = from.clone();
    for (let i = 1; i <= N; i++) {
      const t = i / N; d.addScaledVector(side, (i % 2 ? 1 : -1) * (lv ? 0.3 : 0.26)).addScaledVector(rv(), 0.16); d.y += pad ? (lv ? -d.y * 0.6 : -d.y * 0.22) : lv ? 0.06 : 0.04; d.normalize(); p = p.clone().addScaledVector(d, (len / N) * (0.85 + R() * 0.3)); const rr = r * (1 - t * 0.72); pts.push({ p, r: rr });
      const off = (k) => { const s = side.clone().applyAxisAngle(d, k * 2.4 + R()).multiplyScalar(i % 2 ? 1 : -1); if (pad) s.y *= 0.25; return s.addScaledVector(d, 0.75).add(V(0, pad ? 0.05 : 0.16, 0)).normalize(); };
      if (!lv && i >= 2) for (let k = 0; k < (small ? 1 : i === N ? 2 : i % 2 ? 1 : 2); k++) bough(p, off(k), len * (0.34 + R() * 0.2) * (1.15 - t * 0.35), rr * 0.62, 1);
      if (lv) for (let k = 0; k < (small ? 1 : 2); k++) if (k === 0 || R() < 0.62) twig(p, off(k + i), 0.24 + R() * 0.26, rr * 0.6);
    }
    twig(p, d.clone(), 0.3 + R() * 0.2, r * 0.26); W.limb(pts, { sides: small ? (lv ? 3 : 6) : lv ? 4 : 8, per: small ? 1 : lv ? 1 : 3, vein: bark, wide: lv ? null : (a, t) => 1 + 0.09 * Math.sin(a * 2 + t * 13 + ph) + 0.08 * Math.sin(t * 21 + ph), tip: false });
  };
  for (let k = 0; k < n; k++) { const t = split / 0.74 + (1 - split / 0.74) * (k / (n - 1)) ** 0.9, a = a0 + k * 2.4 + R() * 0.5, last = k === n - 1, up = last ? 2.2 : rise * (0.75 + 0.7 * (k / n)), d = V(Math.cos(a), up, Math.sin(a)).normalize(), l = last ? h * 0.24 : crown * (1.05 - 0.42 * (k / n)) * (0.88 + R() * 0.24); bough(spine(t), d, l, TR(t) * (last ? 0.85 : 0.52), 0); }
  // ---- the leaves
  const hi = Math.max(...ends.map((e) => e[0].y)), lo = Math.min(...ends.map((e) => e[0].y)); const per = small ? 3 : 5, big = small ? 1.5 : 1;
  ends.forEach(([e, d, mid], i) => {
    const out = e.clone().sub(core).normalize(), lit = clamp(0.35 + 0.65 * ((e.y - lo) / (hi - lo)) * 0.75 + 0.25 * Math.min(1, Math.hypot(e.x, e.z) / crown), 0, 1), mood = 0.5 + 0.5 * Math.sin(e.x * 1.7 + e.y * 2.3 + seed) * Math.cos(e.z * 1.9 - e.y);
    for (let q = 0; q < per; q++) {
      const t = q / (per - 1 || 1), p = mid.clone().lerp(e, 0.2 + t * 0.95).addScaledVector(rv(), 0.13 + 0.05 * big), N = p.clone().sub(core).normalize().add(V(0, 0.4, 0)).addScaledVector(rv(), 0.3).normalize(), f = (pad ? V(rv().x * 0.45, 1, rv().z * 0.45) : rv().addScaledVector(out, 0.8).add(V(0, 0.2, 0))).normalize(), T = (0.64 + 0.36 * lit) * (0.86 + R() * 0.14);
      if (petals) { const c = R() < 0.08 ? 'young' : t > 0.85 && R() < 0.5 ? 'sprig2' : R() < 0.5 ? 'sprig0' : 'sprig1', deep = mood + (R() - 0.5) * 0.6; b.ink(...BLUSH[deep < 0.35 ? 0 : deep < 0.75 ? 1 : 2]).card(p, f, (c === 'young' ? 0.3 : 0.46 + R() * 0.2) * big, c, R() * TAU, N, T, 0.2); }
      else { const lime = some && mood > 0.72 && R() < 0.6; b.ink(...(lime ? some : ink)).card(p, f, card * (0.72 + R() * 0.45) * big, cell, R() * TAU, N, T, 0.22); }
    }
  });
  // (shoots straight from the old wood)
  for (let k = 0; k < (small ? 1 : 4); k++) { const t = 0.25 + R() * 0.45, a = R() * TAU, o = V(Math.cos(a), 0.35, Math.sin(a)).normalize(), p = spine(t).addScaledVector(o, TR(t) * 1.02), e = p.clone().addScaledVector(o, 0.2 + R() * 0.14); W.limb([{ p, r: 0.012 }, { p: e, r: 0.004 }], { sides: 3, per: 1, vein: bark, tip: false }); if (petals) b.ink(...BLUSH[0]).card(e, o, 0.32, 'sprig2', R() * TAU, o, 0.85, 0.12); else b.ink(...ink).card(e, o, card * 0.55, cell, R() * TAU, o, 0.8, 0.12); }
  return { wood: W.geometry(), leaves: b.geometry(), petals };
}

// a willow: a short stout trunk, limbs that go up and over, and from all along them the long hanging withies, thin, each its own length
function willow() {
  const b = new Brush(31), R = b.R, W = new Wood(), small = lean(), h = 6.4, at = (t) => V(0.34 * Math.sin(t * 2.9), t * h * 0.62, 0.12 * Math.sin(t * 4)), ph = 2;
  W.limb([0, 0.1, 0.24, 0.42, 0.6, 0.8, 1].map((t) => ({ p: at(t).add(V(0, t ? 0 : -0.12, 0)), r: 0.34 * (1 - t * 0.5) })), { sides: small ? 9 : 20, per: small ? 2 : 5, vein: 0, tip: false, wide: (a, t) => 0.95 + 0.1 * Math.sin(a * 3 + t * 5) + 0.07 * Math.sin(a * 7 - t * 4) + Math.max(0, 1 - t / 0.2) ** 2 * (0.4 + 0.5 * Math.max(0, Math.sin(a * 5 + ph))) + 0.35 * Math.exp(-((Math.atan2(Math.sin(a - 2), Math.cos(a - 2)) ** 2) / 0.2 + (t - 0.45) ** 2 / 0.004)) });
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + R() * 0.4, l = 1.0 + R() * 0.7, q = (u, y) => V(Math.cos(a + u * 0.3) * (0.15 + l * u), y, Math.sin(a + u * 0.3) * (0.15 + l * u)); W.limb([{ p: q(0, 0.5), r: 0.15 }, { p: q(0.25, 0.2), r: 0.14 }, { p: q(0.6, 0.03), r: 0.09 }, { p: q(1, -0.12), r: 0.03 }], { sides: small ? 5 : 8, per: 3, vein: 0, tip: false }); }
  const from = [], n = 8;
  for (let k = 0; k < n; k++) { const a = k * 2.4 + R() * 0.4, o = V(Math.cos(a), 0, Math.sin(a)), s = at(0.7 + 0.3 * (k / n)), L = 1.5 + R() * 1.0, H = h * (0.84 + R() * 0.14), P = [0, 0.2, 0.42, 0.65, 0.85, 1].map((t) => s.clone().addScaledVector(o, L * t).setY(s.y + (H - s.y) * Math.sin(Math.min(1, t * 1.25) * 1.57) - Math.max(0, t - 0.6) ** 2 * 3.2).add(V((R() - 0.5) * 0.22, (R() - 0.5) * 0.14, (R() - 0.5) * 0.22))); P[0].copy(s); W.limb(P.map((p, i) => ({ p, r: 0.13 * (1 - i * 0.165) })), { sides: small ? 5 : 9, per: small ? 1 : 3, vein: 0, tip: false }); for (let i = 1; i < P.length; i++) { from.push(P[i]); if (!small || i % 2) { const e = P[i].clone().add(V((R() - 0.5) * 1.5, 0.15 + R() * 0.25, (R() - 0.5) * 1.5)), m = P[i].clone().lerp(e, 0.5).add(V(0, 0.12, 0)); W.limb([{ p: P[i], r: 0.04 }, { p: m, r: 0.028 }, { p: e, r: 0.01 }], { sides: 4, per: 2, vein: 0, tip: false }); from.push(m, e); } } }
  for (let i = 0; i < (small ? 74 : 210); i++) { const p = from[(R() * from.length) | 0].clone().add(V((R() - 0.5) * 0.35, 0, (R() - 0.5) * 0.35)), a = Math.atan2(p.z, p.x) + (R() - 0.5) * 0.8, d = V(Math.cos(a), 0, Math.sin(a)), L = Math.min(p.y - 0.25, 0.8 + R() * R() * 4.6 + R() * 0.9), pts = [], q = R() * TAU; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(p.clone().addScaledVector(d, 0.34 * Math.sin(t * 1.5)).add(V(0, 0.12 * Math.sin(t * 3) - L * t * t * 0.3 - L * 0.7 * t, 0))); } b.ink(...(i % 4 ? INK.leaf : INK.lime)).ribbon(pts, (t) => (small ? 0.19 : 0.125) * (0.75 + 0.5 * Math.sin(Math.min(1, t * 1.2) * 3)), V(Math.cos(q), 0, Math.sin(q)), 'frond', (t) => 0.66 + 0.34 * t, (t) => t * t * 1.3); }
  for (const p of from) if (!small || R() < 0.5) b.ink(...INK.leaf).card(p.clone().add(V(0, 0.12, 0)), V(R() - 0.5, 1, R() - 0.5).normalize(), 0.7 + R() * 0.4, 'long', R() * TAU, V(p.x * 0.2, 1, p.z * 0.2).normalize(), 0.9, 0.2);
  return { wood: W.geometry(), leaves: b.geometry() };
}

export const TREES = {
  cloud: () => grow(3, { h: 6, girth: 0.24, crown: 2.9, n: 9, ink: INK.leaf, some: INK.lime, card: 0.7 }), lime: () => grow(9, { h: 5, girth: 0.19, crown: 2.2, n: 8, rise: 0.95, ink: INK.lime, some: INK.leaf, card: 0.58, tip: 0.25 }),
  teal: () => grow(21, { h: 7, girth: 0.22, crown: 2.7, n: 9, split: 0.4, rise: 0.35, pad: 1, bark: 2, ink: INK.teal, cell: 'long', card: 0.66, tip: 0.8 }), amber: () => grow(14, { h: 4.6, girth: 0.17, crown: 2.4, n: 8, split: 0.32, rise: 0.5, pad: 1, ink: INK.amber, cell: 'long', card: 0.56, tip: 0.6 }),
  rose: () => grow(5, { h: 5, girth: 0.21, crown: 2.6, n: 8, split: 0.34, rise: 0.8, bark: 1, petals: true, ink: INK.rose, tip: 0.55 }), bloomtree: () => grow(8, { h: 5.4, girth: 0.21, crown: 2.6, n: 8, split: 0.36, rise: 0.7, bark: 1, petals: true, ink: INK.rose, tip: -0.5 }),
  willow,
  // (a tree fern's: a mat of old roots, set all over with the stumps of the fronds it has dropped; its fronds are drawn in wilds.js)
  treefern: () => {
    const W = new Wood(), b = new Brush(41), R = b.R, small = lean(), at = (t) => V(0.25 * t * t + 0.03 * Math.sin(t * 6), t * 3.12, 0.1 * t);
    W.limb([-0.03, 0.05, 0.16, 0.35, 0.6, 0.85, 0.97, 1].map((t) => ({ p: at(t), r: 0.13 + Math.max(0, 0.16 - t) * 0.75 - t * 0.025 })), { sides: small ? 8 : 14, per: small ? 2 : 5, vein: 0, wide: (a, t) => 1 + 0.07 * Math.sin(a * 5 + t * 40) + 0.06 * Math.sin(a * 8 - t * 60), tip: false });
    for (let i = 0; i < (small ? 14 : 52); i++) { const t = 0.12 + 0.86 * (i / (small ? 14 : 52)), a = i * 2.39996, o = V(Math.cos(a), 0.75 + t * 0.7, Math.sin(a)).normalize(), p = at(t).addScaledVector(V(Math.cos(a), 0, Math.sin(a)), 0.1), l = 0.06 + t * 0.1 + R() * 0.05; W.limb([{ p, r: 0.032 }, { p: p.clone().addScaledVector(o, l * 0.6), r: 0.024 }, { p: p.clone().addScaledVector(o, l), r: 0.015 }], { sides: 4, per: 1, vein: 0, tip: false }); }
    return { wood: W.geometry() };
  },
};

let M = null;
// their bark: furrowed like an oak's, ringed with pores like a cherry's, or pale and smooth; moss low down where the weather comes from
export function treeBark() {
  if (M) return M; const m = (M = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 })); m.name = 'garden-bark';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aVein; varying vec2 vB, vVe; varying vec3 vWn, vAt; varying float vUp;').replace('#include <project_vertex>', `#include <project_vertex>
      mat4 mW = modelMatrix;
      #ifdef USE_INSTANCING
        mW = modelMatrix * instanceMatrix;
      #endif
      vB = uv; vVe = aVein; vWn = mat3(mW) * objectNormal; vAt = (mW * vec4(transformed, 1.0)).xyz; vUp = vAt.y - mW[3].y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vB, vVe; varying vec3 vWn, vAt; varying float vUp; float fu;
      float t1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float t2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(t1(i), t1(i + vec2(1,0)), f.x), mix(t1(i + vec2(0,1)), t1(i + vec2(1,1)), f.x), f.y); }
      float rough0(vec2 q){ q.x += (t2(q * vec2(1.0, 1.1)) - 0.5) * 1.1; float a = abs(t2(q * vec2(5.0, 1.7)) - 0.5) * 2.0, b = abs(t2(q * vec2(11.0, 5.0) + 7.0) - 0.5) * 2.0; return smoothstep(0.0, 0.4, a) * 0.6 + smoothstep(0.0, 0.5, b) * 0.28 + t2(q * vec2(34.0, 22.0)) * 0.12; }
      float ringed(vec2 q){ float r = q.y * 13.0 + (t2(q * vec2(1.5, 2.0)) - 0.5) * 1.2, k = floor(r), on = smoothstep(0.42, 0.6, t2(vec2(q.x * 2.2 + k * 7.3, k))); float l = smoothstep(0.22, 0.06, abs(fract(r) - 0.5)) * on; return 0.52 + 0.22 * t2(q * vec2(3.0, 0.7) + 4.0) + l * 0.2 - 0.3 * smoothstep(0.7, 0.9, t2(q * vec2(2.0, 1.2))) + 0.1 * (t2(q * vec2(9.0, 60.0)) - 0.5); }
      float smooth2(vec2 q){ return 0.62 + 0.3 * t2(q * vec2(2.0, 1.4)) - 0.55 * smoothstep(0.62, 0.72, t2(q * vec2(3.2, 6.0) + 3.0)) + 0.08 * t2(q * vec2(30.0, 30.0)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vec2(vB.x * 0.55, vB.y); float near = 1.0 / (1.0 + pow(length(fwidth(q)) * 14.0, 2.0)); vec3 wn = normalize(vWn), lo, hi;
      if (vVe.x > 1.5) { fu = smooth2(q); lo = vec3(0.12, 0.10, 0.11); hi = vec3(0.50, 0.46, 0.42); } else if (vVe.x > 0.5) { fu = ringed(q); lo = vec3(0.075, 0.030, 0.030); hi = vec3(0.36, 0.20, 0.17); } else { fu = rough0(q); lo = vec3(0.045, 0.028, 0.018); hi = vec3(0.34, 0.225, 0.14); }
      fu = mix(0.6, fu, near); float thin = smoothstep(0.075, 0.015, abs(vVe.y));
      diffuseColor.rgb = mix(lo, hi, clamp(fu, 0.0, 1.0)) * (0.82 + 0.36 * t2(vAt.xz * 3.0 + vAt.y * 2.0)); diffuseColor.rgb = mix(diffuseColor.rgb, lo * 1.9, thin * 0.6);
      float mo = smoothstep(0.55, 0.95, wn.y * 0.62 + dot(wn.xz, vec2(-0.32, 0.2)) + t2(vAt.xz * 4.0 + vAt.y * 2.6) * 0.62 + smoothstep(1.5, 0.0, vUp) * 0.34) * smoothstep(4.2, 0.6, vUp) * (1.0 - thin);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.065, 0.014), vec3(0.15, 0.245, 0.05), t2(vAt.xz * 26.0 + vAt.y * 21.0) * 0.6 + fu * 0.4), mo * 0.88); diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.1, 0.28, vUp));`)
      .replace('#include <normal_fragment_maps>', `{ vec3 dx = dFdx(vAt), dy = dFdy(vAt), Nw = normalize(vWn); vec3 r1 = cross(dy, Nw), r2 = cross(Nw, dx); float det = dot(dx, r1), hh = fu * 0.05 * min(1.0, abs(vVe.y) * 5.0) * near; vec3 gr = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); normal = normalize((viewMatrix * vec4(abs(det) * Nw - gr, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'garden-bark'; return m;
}
