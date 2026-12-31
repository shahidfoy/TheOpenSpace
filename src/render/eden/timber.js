import * as THREE from 'three';
import { lean } from '../lean.js';
import { decorMats } from './decor.js';
import { pearl } from './sanctuary.js';

// WHAT IS MADE OF WOOD in the Garden: footbridges of loose-laid boards with the water showing between them, and slatted benches.
// No two boards are alike: each has its own length, tone and grain, and lies a hair off true. The grain is drawn in the
// material, along whatever way a board runs (uv: metres along it, metres across).

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
let M = null;
export function timber() {
  if (M) return M;
  const m = (M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })); m.name = 'timber';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPl = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPl; float gr; float w1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float w2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w1(i), w1(i + vec2(1,0)), f.x), mix(w1(i + vec2(0,1)), w1(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vPl; vec2 kc = vec2(floor(q.x / 0.9), floor(q.y / 5.0)), kp = vec2((kc.x + 0.2 + 0.6 * w1(kc + 3.0)) * 0.9, floor(q.y) + 0.08 + 0.12 * w1(kc + 7.0)); vec2 kd = (q - kp) * vec2(0.55, 1.0); float kn = length(kd) * step(0.55, w1(kc + 11.0)) + step(w1(kc + 11.0), 0.55); // (a knot here and there, the grain bending round it)
        float y = q.y + 0.010 * sin(q.x * 2.1 + w1(kc) * 6.0) + 0.012 * exp(-kn * kn * 900.0) * sign(kd.y), fade = 1.0 - smoothstep(0.004, 0.02, fwidth(q.y));
        float ring = 0.5 + 0.5 * sin(y * 210.0 + 3.0 * w2(vec2(q.x * 0.8, y * 22.0))), fib = w2(vec2(q.x * 5.0, y * 330.0)); gr = mix(0.55, ring * 0.6 + fib * 0.4, fade); float knot = smoothstep(0.024, 0.012, kn);
        diffuseColor.rgb *= mix(vec3(0.70, 0.62, 0.55), vec3(1.14, 1.12, 1.08), gr) * (0.86 + 0.28 * w2(q * vec2(0.9, 6.0))); diffuseColor.rgb *= mix(1.0, 0.38, knot); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (0.82 + 0.3 * gr);');
  };
  m.customProgramCacheKey = () => 'eden-timber'; return m;
}
const TONE = ['#b98a5c', '#c4966a', '#a87a50', '#b48f69', '#9f7750', '#c99f74', '#ad8560'];

// a length of wood along P [{ p, side }, ...] (side: level, square to the way it runs) with the section sec [[across, up], ...], anticlockwise seen from its end
function strip(P, sec, { off = [0, 0] } = {}) {
  const p = [], nr = [], uv = [], ix = [], n = P.length; let run = [0]; for (let i = 1; i < n; i++) run.push(run[i - 1] + P[i].p.distanceTo(P[i - 1].p)); let per = 0;
  for (let k = 0; k < sec.length; k++) { const a = sec[k], b = sec[(k + 1) % sec.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, o = p.length / 3;
    P.forEach((q, i) => { for (const [s, w] of [[a, 0], [b, L]]) { p.push(q.p.x + q.side.x * s[0], q.p.y + s[1] + (q.tilt || 0) * s[0], q.p.z + q.side.z * s[0]); nr.push(q.side.x * nx, ny, q.side.z * nx); uv.push(run[i] + off[0], per + w + off[1]); } if (i) { const c = o + i * 2; ix.push(c - 2, c - 1, c, c - 1, c + 1, c); } }); per += L; }
  for (const e of [0, n - 1]) { const q = P[e], r = P[e ? n - 2 : 1], d = q.p.clone().sub(r.p).normalize(), o = p.length / 3; for (const s of sec) { p.push(q.p.x + q.side.x * s[0], q.p.y + s[1] + (q.tilt || 0) * s[0], q.p.z + q.side.z * s[0]); nr.push(d.x, d.y, d.z); uv.push(off[0] + 0.02 * s[1], off[1] + s[0]); } for (let k = 1; k < sec.length - 1; k++) if (e) ix.push(o, o + k, o + k + 1); else ix.push(o, o + k + 1, o + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  // (whichever way round it was laid, its faces look outward)
  { const a = V(), b = V(), c = V(), I = g.index.array, A = g.attributes.position, N = g.attributes.normal; a.fromBufferAttribute(A, I[0]); b.fromBufferAttribute(A, I[1]); c.fromBufferAttribute(A, I[2]); if (b.sub(a).cross(c.sub(a)).dot(V().fromBufferAttribute(N, I[0])) < 0) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; }
  return g;
}
const board = (w, t, c = 0.012) => [[-w / 2 + c, -t], [w / 2 - c, -t], [w / 2, -t + c], [w / 2, -c], [w / 2 - c, 0], [-w / 2 + c, 0], [-w / 2, -c], [-w / 2, -t + c]];
const dice = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

// a footbridge. way(t) → { x, y, z, ang } its middle line from end to end (ang: the way it runs, radians), len: how long, half: half its width
// kerb: [[t0, t1, side], ...] where a round pole runs along its edge; posts: [[t, side], ...] lanterns on short posts. → the posts' places
export function footbridge(B, { way, len, half, seed = 1, kerb = [], posts = [] }) {
  const T = timber(), DM = decorMats(), PM = pearl(), R = dice(seed * 7919 + 13), small = lean(), at = (t, u = 0, h = 0) => { const q = way(t); return V(q.x - Math.sin(q.ang) * u, q.y + h, q.z + Math.cos(q.ang) * u); }, fwd = (t) => { const q = way(t); return V(Math.cos(q.ang), 0, Math.sin(q.ang)); }, out = (t) => { const f = fwd(t); return V(-f.z, 0, f.x); };
  const pitch = 0.262, n = Math.round(len / pitch), w = len / n, t0 = 0.06;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, f = fwd(t), s = out(t), a = half + 0.015 + R() * 0.075, b = half + 0.015 + R() * 0.075, sk = (R() - 0.5) * 0.03, lift = (R() - 0.5) * 0.01, dy = (way(Math.min(1, t + 0.01)).y - way(Math.max(0, t - 0.01)).y) / (0.02 * len), side = f.clone().addScaledVector(s, -sk).normalize(), wide = w - 0.042 - R() * 0.014;
    const p = (u) => ({ p: at(t, u, lift + (R() - 0.5) * 0.004).addScaledVector(f, sk * u), side, tilt: dy }), c = new THREE.Color(TONE[(R() * TONE.length) | 0]).multiplyScalar(0.86 + R() * 0.24);
    B.add(T, strip([p(-a), p(0), p(b)], board(wide, t0), { off: [i * 3.7 + seed * 11, i * 5] }), 0, 0, 0, { color: c.getHex() });
    if (!small) for (const u of [-1, 1]) for (const q of [-1, 1]) { const h = at(t, u * half * 0.66, lift + 0.001 + dy * q * wide * 0.24).addScaledVector(f, q * wide * 0.24 + sk * u * half * 0.66); B.add(DM.gun, NAIL, h.x, h.y, h.z); }
  }
  // (what they lie on: two beams, and a cross-tree at each end)
  const m = small ? 8 : 16; for (const u of [-0.66, 0.66]) B.add(T, strip(Array.from({ length: m + 1 }, (_, i) => ({ p: at(i / m, u * half, -t0), side: out(i / m) })), board(0.13, 0.15, 0.015), { off: [u * 9, 40] }), 0, 0, 0, { color: '#6f4f36' });
  for (const t of [0.012, 0.988]) { const f = fwd(t); B.add(T, strip([{ p: at(t, -half - 0.12, -t0), side: f }, { p: at(t, half + 0.12, -t0), side: f }], board(0.16, 0.16, 0.02), { off: [t * 30, 45] }), 0, 0, 0, { color: '#63452f' }); }
  // (a pole along the edge on small blocks, bound at its ends)
  for (const [a, b, s] of kerb) { const k = Math.max(4, Math.ceil((b - a) * len / 0.5)), u = s * (half - 0.05), P = Array.from({ length: k + 1 }, (_, i) => at(a + ((b - a) * i) / k, u, 0.085)); B.add(T, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), k * 2, 0.036, small ? 6 : 9).scale(1, 1, 1), 0, 0, 0, { color: '#8d6543' }); for (let i = 0; i <= k; i += 2) { const q = P[i]; B.add(T, BLOCK, q.x, q.y - 0.055, q.z, { ry: -way(a + ((b - a) * i) / k).ang, color: '#74532f' }); } for (const q of [P[0], P[k]]) B.add(T, KNOB, q.x, q.y, q.z, { color: '#8d6543' }); }
  return posts.map(([t, s]) => {
    const q = at(t, s * (half + 0.17)), y = q.y - 0.12; B.add(T, POST, q.x, y + 0.31, q.z, { color: '#7d5a3c', ry: s + t * 5 }).add(PM.gold, RING, q.x, y + 0.5, q.z).add(PM.warm, LAMP, q.x, y + 0.68, q.z).add(PM.gold, CAP, q.x, y + 0.75, q.z); return [q.x, q.y, q.z];
  });
}
const NAIL = new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 6), BLOCK = new THREE.BoxGeometry(0.1, 0.05, 0.05), KNOB = new THREE.SphereGeometry(0.044, 8, 6), POST = new THREE.CylinderGeometry(0.055, 0.07, 0.62, 10), RING = new THREE.TorusGeometry(0.06, 0.012, 5, 14).rotateX(Math.PI / 2), LAMP = new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10), CAP = new THREE.ConeGeometry(0.095, 0.07, 10);

// a bench that curves about a middle `r` metres in front of it: slats with gaps, a gold band, two pale feet. (x, y, z) its middle, ry: the way it
// faces, w: how long. Solid; and a place to sit (seats.js)
export function bench(A, B, ctx, { x, y = 0, z, ry, r = 2.75, w = 2.1, text }) {
  const T = timber(), PM = pearl(), R = dice(Math.round(Math.abs(x * 31 + z * 57)) + 5), H = 0.47, c = V(x + Math.sin(ry) * r, y, z + Math.cos(ry) * r), n = lean() ? 6 : 12, a0 = Math.atan2(z - c.z, x - c.x), pt = (a, q, h) => V(c.x + Math.cos(a) * q, y + h, c.z + Math.sin(a) * q), half = w / 2 / r;
  for (let i = 0; i < 5; i++) { const q = r + (i - 2) * 0.108, h = half + (R() - 0.5) * 0.012; B.add(T, strip(Array.from({ length: n + 1 }, (_, k) => { const a = a0 - h + (2 * h * k) / n; return { p: pt(a, q, H + (Math.abs(i - 2) === 2 ? -0.006 : 0)), side: V(Math.cos(a), 0, Math.sin(a)) }; }), board(0.092, 0.05), { off: [i * 2.3 + x, i * 5] }), 0, 0, 0, { color: new THREE.Color(TONE[(R() * 7) | 0]).multiplyScalar(0.9 + R() * 0.2).getHex() }); }
  for (const s of [-0.62, 0.62]) { const a = a0 + s * half, q = pt(a, r, 0); B.add(PM.shell, FOOTG, q.x, y, q.z, { ry: -a }).add(PM.gold, BAND, q.x, y + 0.395, q.z, { ry: -a }); }
  for (const s of [-0.68, 0, 0.68]) { const q = pt(a0 + s * half, r, 0), e = 0.29; A.collider(q.x - e, y, q.z - e, e * 2, H, e * 2); }
  (ctx.seats ||= []).push({ x, y, z, ry, h: H, half: w / 2 - 0.35, arc: r, both: true, text });
}
const FOOTG = new THREE.CylinderGeometry(0.27, 0.17, 0.39, 20).scale(1, 1, 0.42).translate(0, 0.195, 0), BAND = new THREE.CylinderGeometry(0.285, 0.285, 0.025, 20).scale(1, 1, 0.44);
export { D as RADS };
