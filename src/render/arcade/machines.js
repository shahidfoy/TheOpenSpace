// THE ARCADE'S MACHINES AND FURNITURE, each modelled once in its own metres (its front to +z, its foot at 0) and put in the room
// as often as it is wanted (room.js). What is made of what: shine.js.
import * as THREE from 'three';
import { ball, box, cyl, ring, tube, cut, outline, plate, frame } from './toon.js';
import { Parts } from './shine.js';
import { CHUTE } from '../../sim/clawGame.js';

const INK = '#17151f', DARK = '#262431', CHROME = { rough: 0.16, metal: 1 }, STEEL = { rough: 0.34, metal: 0.9 }, GLOSS = { rough: 0.16 }, MATT = { rough: 0.72 }, LAMP = { glow: 1.6 };
const tilt = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

// ───────────── an upright cabinet: its side is one outline, [z, y]
export const SIDE = [[-0.4, 0.04], [0.24, 0.04], [0.24, 0.74], [0.42, 0.84], [0.42, 0.92], [0.13, 1.01], [-0.05, 1.5], [0.2, 1.56], [0.24, 1.84], [-0.4, 1.9]];
export const HW = 0.36; const T = 0.034;
// a slab along the outline from a to b, [z, y] each
function slab(P, a, b, color, o = {}, w = HW * 2, t = 0.02, out = 0) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = tilt(a, b), n = [Math.sin(k), -Math.cos(k)]; P.add(box(w, t, l, 0.006), color, [0, (a[1] + b[1]) / 2 + n[1] * (out - t / 2), (a[0] + b[0]) / 2 + n[0] * (out - t / 2)], { r: [-k, 0, 0], ...o }); }
export function upright(rich) {
  const P = new Parts(), S = SIDE, turn = [0, -Math.PI / 2, 0];
  for (const s of [-1, 1]) {
    P.add(cut(outline(S), T, 0.005, 4), '#fff', [s * HW + (s > 0 ? T : 0), 0, 0], { r: turn, tint: 1, ...GLOSS });
    // the bright edge that runs round it, let in like a rubber strip
    for (let i = 0; i < S.length; i++) { const a = S[i], b = S[(i + 1) % S.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (i === 0) continue; P.add(cyl(0.0125, 0.0125, l, rich ? 10 : 6), '#fff', [s * (HW + T / 2), (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], { r: [Math.PI / 2 - tilt(a, b), 0, 0], tint: 2, glow: 0.35, ...GLOSS }).add(ball(0.0125, rich ? 10 : 6), '#fff', [s * (HW + T / 2), b[1], b[0]], { tint: 2, glow: 0.35 }); }
    // two bands across its side
    for (const [y, h] of [[0.4, 0.07], [0.51, 0.025]]) P.add(box(0.004, h, 0.66, 0.002), '#fff', [s * (HW + T + 0.0055), y + 0.08, -0.08], { r: [-0.5, 0, 0], s: [1, 1, 0.9], tint: 2, rough: 0.3 });
  }
  slab(P, S[0], S[1], INK, MATT); slab(P, S[1], S[2], '#fff', { tint: 1, ...GLOSS }); slab(P, S[2], S[3], INK, { rough: 0.4 }); slab(P, S[3], S[4], '#fff', { tint: 2, glow: 0.25 }); slab(P, S[4], S[5], '#2b2838', { rough: 0.42, metal: 0.3 });
  slab(P, S[5], S[6], '#0b0a10', { rough: 0.22 }); slab(P, S[6], S[7], INK, MATT); slab(P, S[8], S[9], INK, { rough: 0.5 }); slab(P, S[9], S[0], INK, MATT);
  // round the screen: a black bezel with rounded corners; the lit board's frame, and the speakers under it
  { const a = S[5], b = S[6], k = tilt(a, b), at = (u, o) => [0, a[1] + (b[1] - a[1]) * u - Math.cos(k) * o, a[0] + (b[0] - a[0]) * u + Math.sin(k) * o]; P.add(cut(frame(0.632, 0.452, 0.012, 0.032), 0.014, 0.004, 6), '#0d0c12', at(0.505, 0.004), { r: [k - Math.PI / 2 > 0 ? -(k - Math.PI / 2) : Math.PI / 2 - k, 0, 0], ...GLOSS }); }
  P.add(box(0.72, 0.2, 0.1, 0.01), DARK, [0, 1.705, 0.13], MATT); for (const y of [1.568, 1.832]) P.add(box(0.72, 0.022, 0.03, 0.006), '#e9ebf2', [0, y, y < 1.7 ? 0.2 : 0.235], CHROME);
  for (const s of [-1, 1]) for (let i = 0; i < (rich ? 5 : 3); i++) P.add(cyl(0.007, 0.007, 0.01, 8), '#000', [s * 0.22 + (i - 2) * 0.026, 1.523, 0.07], { rough: 0.9 });
  // the panel: a stick, six buttons in their collars, two small ones that glow
  const a = tilt(S[4], S[5]), lean = Math.PI - a, py = (z) => 0.92 + (0.42 - z) * 0.3103, up = [lean, 0, 0];
  P.add(cyl(0.05, 0.054, 0.012, 24), '#0e0d14', [-0.2, py(0.27) + 0.006, 0.27], { r: up, ...GLOSS }).add(cyl(0.011, 0.011, 0.09, 12), '#d9dde8', [-0.2, py(0.27) + 0.05, 0.272], { r: [lean * 0.4, 0, 0], ...CHROME }).add(ball(0.03, rich ? 20 : 10), '#ff2f3f', [-0.2, py(0.27) + 0.108, 0.276], { ...GLOSS, glow: 0.15 });
  for (let i = 0; i < 6; i++) { const x = -0.035 + (i % 3) * 0.092, z = 0.325 - Math.floor(i / 3) * 0.092 - (i % 3) * 0.01, c = ['#ffd83a', '#29c4ff', '#ff4fc3'][i % 3]; P.add(ring(0.031, 0.006, 20, 8), '#f4f4fa', [x, py(z) + 0.006, z], { r: [lean + Math.PI / 2, 0, 0], ...GLOSS }).add(cyl(0.025, 0.027, 0.02, 20), c, [x, py(z) + 0.011, z], { r: up, glow: 0.6, ...GLOSS }); }
  for (const x of [0.255, 0.305]) P.add(cyl(0.013, 0.013, 0.014, 12), '#ffffff', [x, py(0.18) + 0.004, 0.18], { r: up, glow: 1 });
  // the coin door
  P.add(box(0.32, 0.4, 0.016, 0.012), '#3a3846', [0, 0.38, 0.246], STEEL).add(box(0.27, 0.35, 0.012, 0.01), '#1e1c28', [0, 0.38, 0.253], { rough: 0.45, metal: 0.5 });
  for (const s of [-1, 1]) P.add(box(0.062, 0.085, 0.016, 0.006), '#101016', [s * 0.062, 0.47, 0.262], GLOSS).add(box(0.04, 0.055, 0.008, 0.004), '#ff6a2a', [s * 0.062, 0.475, 0.271], { glow: 1.1 }).add(box(0.005, 0.034, 0.004, 0.002), '#100', [s * 0.062, 0.475, 0.277], MATT).add(box(0.07, 0.06, 0.02, 0.008), '#0b0b10', [s * 0.062, 0.29, 0.258], GLOSS);
  P.add(cyl(0.012, 0.012, 0.014, 12), '#e4e7f0', [0, 0.375, 0.262], { r: [Math.PI / 2, 0, 0], ...CHROME }).add(box(0.7, 0.09, 0.012, 0.004), '#aeb2c0', [0, 0.1, 0.244], STEEL);
  for (const x of [-0.3, 0.3]) for (const z of [-0.34, 0.19]) P.add(cyl(0.022, 0.028, 0.045, 10), '#888c99', [x, 0.022, z], STEEL);
  return P;
}

// ───────────── a crane machine: a lit glass box on a rounded base (its toys and its claw: cranes.js)
export const CRANE_W = 0.62, CRANE_D = 0.52;
export function crane(rich) {
  const P = new Parts(), w = CRANE_W, d = CRANE_D;
  P.add(box(w * 2, 0.7, d * 2, 0.05), '#fff', [0, 0.45, 0], { tint: 1, ...GLOSS }).add(box(w * 2 - 0.08, 0.12, d * 2 - 0.08, 0.01), '#1b1a22', [0, 0.06, 0], MATT);
  for (const x of [-1, 1]) for (const z of [-1, 1]) P.add(cyl(0.03, 0.036, 0.05, 12), '#90949f', [x * (w - 0.1), 0.025, z * (d - 0.09)], STEEL);
  // the front: a coloured lit panel, the door your toy comes out of, a coin box
  P.add(cut(plate(w * 2 - 0.14, 0.5, 0.05), 0.012, 0.004, 6), '#fff', [0, 0.4, d], { tint: 2, glow: 0.42, ...GLOSS });
  P.add(cut(frame(0.36, 0.28, 0.03, 0.026), 0.022, 0.005, 6), '#f3f5fa', [0.29, 0.37, d + 0.012], CHROME).add(box(0.37, 0.29, 0.01, 0.004), '#08080c', [0.29, 0.37, d + 0.014], { rough: 0.5 }).add(box(0.2, 0.02, 0.012, 0.005), '#ffd54a', [0.29, 0.475, d + 0.03], { glow: 0.9 });
  P.add(box(0.26, 0.34, 0.03, 0.014), '#e9ecf3', [-0.33, 0.4, d + 0.012], { rough: 0.24, metal: 0.4 }).add(box(0.2, 0.1, 0.012, 0.006), '#12121a', [-0.33, 0.5, d + 0.03], GLOSS).add(box(0.16, 0.06, 0.006, 0.003), '#49ff9a', [-0.33, 0.5, d + 0.037], { glow: 1 }).add(box(0.055, 0.075, 0.016, 0.006), '#ff7a2e', [-0.39, 0.375, d + 0.032], { glow: 0.9 }).add(box(0.006, 0.04, 0.004, 0.002), '#200', [-0.39, 0.375, d + 0.042], MATT).add(cyl(0.016, 0.016, 0.012, 14), '#dfe3ec', [-0.28, 0.375, d + 0.032], { r: [Math.PI / 2, 0, 0], ...CHROME }).add(box(0.13, 0.05, 0.016, 0.006), '#0b0b10', [-0.33, 0.29, d + 0.032], GLOSS);
  // the shelf you play at: a stick, and a big lit button in a chrome ring
  P.add(box(w * 2 - 0.04, 0.09, 0.21, 0.035), '#fff', [0, 0.79, d + 0.075], { tint: 1, ...GLOSS }).add(box(w * 2 - 0.12, 0.008, 0.15, 0.004), '#23212e', [0, 0.837, d + 0.08], { rough: 0.4 }).add(box(w * 2 - 0.1, 0.012, 0.012, 0.004), '#fff', [0, 0.775, d + 0.182], { tint: 2, glow: 1 });
  P.add(cyl(0.052, 0.058, 0.014, 24), '#0e0d14', [-0.28, 0.846, d + 0.085], GLOSS).add(cyl(0.011, 0.011, 0.1, 12), '#d9dde8', [-0.28, 0.89, d + 0.085], CHROME).add(ball(0.034, rich ? 22 : 12), '#ff2f3f', [-0.28, 0.955, d + 0.085], { ...GLOSS, glow: 0.15 });
  for (const [x, c, r] of [[0.02, '#ffd83a', 0.045], [0.18, '#29b4ff', 0.034], [0.3, '#ff4fa3', 0.034]]) P.add(ring(r + 0.007, 0.008, 26, 8), '#f1f3f8', [x, 0.846, d + 0.085], { r: [Math.PI / 2, 0, 0], ...CHROME }).add(cyl(r - 0.003, r, 0.022, 24), c, [x, 0.854, d + 0.085], { ...GLOSS, glow: 0.8 });
  // the posts, chrome with a line of light in each; the head, and the lamp under it
  for (const x of [-1, 1]) for (const z of [-1, 1]) P.add(box(0.046, 1.08, 0.046, 0.012), '#dfe3ec', [x * (w - 0.026), 1.33, z * (d - 0.026)], CHROME).add(box(0.012, 1.0, 0.012, 0.004), '#fff', [x * (w - 0.053), 1.33, z * (d - 0.053)], { tint: 3, glow: 1.7 });
  P.add(box(w * 2 + 0.03, 0.31, d * 2 + 0.03, 0.045), '#fff', [0, 2.0, 0], { tint: 2, ...GLOSS }).add(cut(frame(w * 2 - 0.13, 0.17, 0.03, 0.018), 0.014, 0.004, 6), '#f4f6fb', [0, 2.0, d + 0.012], CHROME).add(box(w * 2 - 0.1, 0.02, d * 2 - 0.1, 0.006), '#fffdf2', [0, 1.846, 0], LAMP);
  for (const s of [-1, 1]) P.add(cut(plate(d * 2 - 0.16, 0.15, 0.03), 0.006, 0.002, 6), '#fff', [s * (w + 0.013), 2.0, 0], { r: [0, s * Math.PI / 2, 0], tint: 4, glow: 0.85 });
  // inside: a pale lit back with rays on it, a white bed with a rim, rails for the claw
  P.add(box(w * 2 - 0.09, 1.03, 0.02, 0.004), '#fff', [0, 1.33, -d + 0.05], { tint: 4, glow: 0.92 }).add(box(w * 2 - 0.09, 0.02, d * 2 - 0.09, 0.004), '#fff', [0, 0.797, 0], { tint: 4, glow: 0.7 });
  { const cy = 1.32, zb = -d + 0.0615, X = w - 0.05, edge = (t) => { const u = Math.cos(t), v = Math.sin(t), k = Math.min(X / Math.abs(u || 1e-6), (v > 0 ? 1.83 - cy : cy - 0.815) / Math.abs(v || 1e-6)); return [u * k, cy + v * k]; }, g = []; for (let i = 0; i < 14; i++) { const a = edge(i / 14 * Math.PI * 2 + 0.1), b = edge((i + 0.5) / 14 * Math.PI * 2 + 0.1); g.push(0, cy, 0, ...a, 0, ...b, 0); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); G.computeVertexNormals(); P.add(G, '#fff', [0, 0, zb], { tint: 3, glow: 0.95 }); }
  for (const s of [-1, 1]) P.add(box(0.02, 0.026, d * 2 - 0.1, 0.004), '#c9ced9', [s * (w - 0.075), 1.79, 0], CHROME);
  { const { x, z, rim } = CHUTE, X = w - 0.05, Z = d - 0.045, y = 0.81, o = { tint: 2, glow: 0.5, ...GLOSS }; P.add(box(X - x, 0.004, Z - z, 0.001), '#0a0a0f', [(x + X) / 2, y, (z + Z) / 2], MATT).add(cyl(0.009, 0.009, rim - y, 10), '#fff', [x, (y + rim) / 2, z], o).add(box(0.02, 0.016, Z - z, 0.006), '#fff', [x, rim, (z + Z) / 2], o).add(box(X - x, 0.016, 0.02, 0.006), '#fff', [(x + X) / 2, rim, z], o); }
  return P;
}
// its panes, corner by corner: [four corners], and the little ones round the way out and over the door
export function cranePanes() {
  const w = CRANE_W, d = CRANE_D, a = 0.835, b = 1.845, e = 0.008, { x, z, rim } = CHUTE, X = w - 0.05, Z = d - 0.045, y = 0.81;
  return { big: [[[-w + 0.05, a, d - e], [w - 0.05, a, d - e], [w - 0.05, b, d - e], [-w + 0.05, b, d - e]], [[w - e, a, d - 0.05], [w - e, a, -d + 0.05], [w - e, b, -d + 0.05], [w - e, b, d - 0.05]], [[-w + e, a, -d + 0.05], [-w + e, a, d - 0.05], [-w + e, b, d - 0.05], [-w + e, b, -d + 0.05]]],
    small: [[[x, y, z], [x, y, Z], [x, rim, Z], [x, rim, z]], [[x, y, z], [X, y, z], [X, rim, z], [x, rim, z]], [[0.11, 0.235, d + 0.026], [0.47, 0.235, d + 0.026], [0.47, 0.47, d + 0.022], [0.11, 0.47, d + 0.022]]] };
}

// ───────────── what else stands about: each { P, art: [[corners], which picture (shopArt.js decorArt)], panes } , a and b half its width and depth
export const DECOR = {
  // three rows of capsule machines
  capsules(rich) {
    const P = new Parts(), panes = [], T = ['#ff6f91', '#ffd23e', '#4cc3ff', '#7fe08a', '#c79bff', '#ff9f43']; let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; P.add(box(1.5, 0.08, 0.5, 0.02), '#2a2833', [0, 0.04, 0], MATT);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.37, y = 0.09 + j * 0.56, c = T[(i * 2 + j * 5) % 6]; P.add(box(0.35, 0.54, 0.44, 0.03), '#f7f8fb', [x, y + 0.27, 0], GLOSS).add(box(0.29, 0.24, 0.02, 0.01), '#dfeaf4', [x, y + 0.385, 0.215], { glow: 0.55 });
      for (let k = 0; k < (rich ? 11 : 6); k++) P.add(ball(0.032, rich ? 12 : 8), T[Math.floor(rnd() * 6)], [x - 0.105 + (k % 4) * 0.07 + (k > 7 ? 0.035 : 0), y + 0.3 + Math.floor(k / 4) * 0.058, 0.232], GLOSS);
      P.add(box(0.29, 0.17, 0.014, 0.01), c, [x, y + 0.15, 0.222], GLOSS).add(cyl(0.05, 0.055, 0.03, 22), '#f4f5f8', [x - 0.04, y + 0.16, 0.24], { r: [Math.PI / 2, 0, 0], ...CHROME }).add(box(0.085, 0.02, 0.03, 0.006), '#e8eaf0', [x - 0.04, y + 0.16, 0.262], CHROME).add(cyl(0.034, 0.034, 0.02, 16), '#0d0d13', [x + 0.085, y + 0.125, 0.226], { r: [Math.PI / 2, 0, 0] });
      panes.push([[x - 0.145, y + 0.265, 0.27], [x + 0.145, y + 0.265, 0.27], [x + 0.145, y + 0.505, 0.262], [x - 0.145, y + 0.505, 0.262]]); }
    return { P, panes };
  },
  // a change machine
  change() {
    const P = new Parts(); P.add(box(0.76, 1.72, 0.6, 0.04), '#eef0f5', [0, 0.9, 0], GLOSS).add(box(0.7, 0.08, 0.54, 0.01), INK, [0, 0.04, 0], MATT).add(box(0.62, 0.3, 0.02, 0.01), '#14131b', [0, 1.02, 0.3], GLOSS).add(box(0.2, 0.03, 0.02, 0.006), '#37e08a', [-0.17, 1.06, 0.312], { glow: 1.4 }).add(box(0.05, 0.07, 0.02, 0.006), '#ffb42e', [0.18, 1.04, 0.312], { glow: 1 }).add(box(0.4, 0.13, 0.05, 0.02), '#c4c8d2', [0, 0.72, 0.31], CHROME).add(box(0.33, 0.08, 0.02, 0.01), '#0a0a0f', [0, 0.73, 0.33], MATT);
    return { P, art: [[[-0.33, 1.22, 0.306], [0.33, 1.22, 0.306], [0.33, 1.7, 0.306], [-0.33, 1.7, 0.306]], 'change'] };
  },
  // a drinks machine: a lit window of bottles over its buttons
  drinks(rich) {
    const P = new Parts(), C = ['#e8342f', '#f6c445', '#3fa04e', '#2a78d6', '#f4f4f4', '#7a4a2a', '#f08a2c']; P.add(box(1.02, 1.8, 0.6, 0.03), '#f4f5f8', [0, 0.95, -0.06], GLOSS).add(box(1.02, 0.72, 0.14, 0.02), '#f4f5f8', [0, 0.41, 0.29], GLOSS).add(box(1.02, 0.07, 0.14, 0.02), '#f4f5f8', [0, 1.815, 0.29], GLOSS).pair(box(0.05, 1.06, 0.14, 0.015), '#f4f5f8', [0.485, 1.27, 0.29], GLOSS).add(box(0.96, 0.08, 0.66, 0.01), INK, [0, 0.04, 0], MATT).add(box(0.88, 0.94, 0.02, 0.006), '#ffffff', [0, 1.28, 0.262], { glow: 0.95 }).add(cut(frame(0.86, 0.94, 0.03, 0.03), 0.11, 0.006, 6), '#cfd4de', [0, 1.28, 0.262], CHROME);
    for (let j = 0; j < 3; j++) { const y = 0.86 + j * 0.31; P.add(box(0.86, 0.014, 0.08, 0.003), '#c9ced8', [0, y - 0.005, 0.31], STEEL); for (let i = 0; i < 8; i++) { const x = -0.37 + i * 0.106, c = C[(i * 3 + j * 2) % 7], tall = j !== 1; P.add(cyl(tall ? 0.03 : 0.033, 0.033, tall ? 0.15 : 0.11, rich ? 16 : 8), c, [x, y + (tall ? 0.08 : 0.06), 0.31], GLOSS).add(cyl(0.013, tall ? 0.028 : 0.03, 0.045, rich ? 14 : 8), tall ? '#f7f7fa' : '#b9bec9', [x, y + (tall ? 0.177 : 0.12), 0.31], GLOSS).add(box(0.055, 0.016, 0.012, 0.004), j === 2 ? '#ff6a4a' : '#4aa8ff', [x, y - 0.025, 0.355], { glow: 1.1 }); } }
    P.add(box(0.66, 0.2, 0.03, 0.02), '#23222c', [0, 0.24, 0.362], GLOSS).add(box(0.14, 0.2, 0.02, 0.01), '#1d1c26', [0.36, 0.64, 0.365], GLOSS).add(box(0.09, 0.03, 0.01, 0.004), '#5dff9b', [0.36, 0.69, 0.377], { glow: 1.2 });
    return { P, panes: [[[-0.43, 0.81, 0.372], [0.43, 0.81, 0.372], [0.43, 1.75, 0.372], [-0.43, 1.75, 0.372]]], art: [[[-0.46, 0.47, 0.362], [0.24, 0.47, 0.362], [0.24, 0.77, 0.362], [-0.46, 0.77, 0.362]], 'drinks'] };
  },
  // a snack machine: bags and bars on spirals behind glass, a keypad beside them
  snacks(rich) {
    const P = new Parts(), C = ['#f08a2c', '#e8342f', '#f6c445', '#3fa04e', '#6a3b2a', '#c79bff', '#2a78d6'], R = '#d8392c'; P.add(box(1.02, 1.8, 0.6, 0.03), R, [0, 0.95, -0.06], GLOSS).add(box(1.02, 0.44, 0.14, 0.02), R, [0, 0.27, 0.29], GLOSS).add(box(1.02, 0.1, 0.14, 0.02), R, [0, 1.8, 0.29], GLOSS).add(box(0.05, 1.3, 0.14, 0.015), R, [-0.485, 1.12, 0.29], GLOSS).add(box(0.23, 1.3, 0.14, 0.015), R, [0.395, 1.12, 0.29], GLOSS).add(box(0.96, 0.08, 0.66, 0.01), INK, [0, 0.04, 0], MATT).add(box(0.72, 1.26, 0.02, 0.006), '#fff6e4', [-0.09, 1.12, 0.245], { glow: 0.7 });
    for (let j = 0; j < 4; j++) { const y = 0.56 + j * 0.3; P.add(box(0.72, 0.014, 0.1, 0.003), '#c9ced8', [-0.09, y - 0.005, 0.3], STEEL); for (let i = 0; i < 5; i++) { const x = -0.37 + i * 0.14, c = C[(i * 3 + j * 2) % 7], bag = j > 1; P.add(box(bag ? 0.115 : 0.09, bag ? 0.19 : 0.15, 0.05, rich ? 0.022 : 0.01), c, [x, y + (bag ? 0.1 : 0.08), 0.3], GLOSS).add(box(bag ? 0.08 : 0.06, 0.05, 0.052, 0.01), '#fff8ea', [x, y + 0.1, 0.302], GLOSS).add(cyl(0.05, 0.05, 0.008, 12), '#aab0bb', [x, y + 0.055, 0.335], { r: [Math.PI / 2, 0, 0], ...CHROME }); } }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) P.add(box(0.04, 0.035, 0.014, 0.005), '#f4f5f8', [0.345 + i * 0.05, 1.12 + j * 0.05, 0.366], GLOSS); P.add(box(0.15, 0.06, 0.014, 0.005), '#5dff9b', [0.395, 1.38, 0.366], { glow: 1.1 }).add(box(0.03, 0.07, 0.014, 0.004), '#15151b', [0.395, 1.02, 0.366], MATT).add(box(0.66, 0.18, 0.03, 0.02), '#23222c', [-0.09, 0.26, 0.362], GLOSS);
    return { P, panes: [[[-0.45, 0.5, 0.372], [0.27, 0.5, 0.372], [0.27, 1.74, 0.372], [-0.45, 1.74, 0.372]]], art: [[[-0.5, 1.86, 0.25], [0.5, 1.86, 0.25], [0.5, 2.06, 0.25], [-0.5, 2.06, 0.25]], 'snacks'] };
  },
  // a card machine: two lit windows of packs, a big dial under each, its name over them
  cards(rich) {
    const P = new Parts(), C = ['#38c6ff', '#ff4fa3', '#ffe45c', '#7fe08a', '#a066ff', '#ff7b2e'], B = '#2b1f5c'; P.add(box(1.0, 1.7, 0.66, 0.04), B, [0, 0.93, -0.06], GLOSS).add(box(0.94, 0.08, 0.7, 0.01), INK, [0, 0.04, 0], MATT).add(box(1.0, 0.34, 0.1, 0.03), '#f8d64a', [0, 1.78, 0.26], GLOSS).add(box(0.9, 0.62, 0.02, 0.01), '#f3efff', [0, 1.26, 0.275], { glow: 0.85 }).add(box(0.04, 0.66, 0.06, 0.01), '#f8d64a', [0, 1.26, 0.3], CHROME);
    for (const s of [-1, 1]) { for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const x = s * 0.235 + (i - 1) * 0.135, y = 1.0 + j * 0.3, c = C[(i + j * 2 + (s > 0 ? 3 : 0)) % 6]; P.add(box(0.115, 0.17, 0.012, 0.006), c, [x, y + 0.1, 0.31], GLOSS).add(box(0.075, 0.075, 0.013, 0.005), '#fff8e2', [x, y + 0.11, 0.312], GLOSS).add(box(0.115, 0.02, 0.014, 0.003), '#ffffff', [x, y + 0.18, 0.312], CHROME); }
      P.add(cyl(0.12, 0.13, 0.05, rich ? 28 : 16), '#f4f5f8', [s * 0.235, 0.72, 0.3], { r: [Math.PI / 2, 0, 0], ...CHROME }).add(box(0.2, 0.045, 0.05, 0.012), '#ff4fa3', [s * 0.235, 0.72, 0.335], GLOSS).add(box(0.24, 0.14, 0.03, 0.015), '#14121f', [s * 0.235, 0.36, 0.28], GLOSS); }
    return { P, panes: [[[-0.45, 0.95, 0.335], [0.45, 0.95, 0.335], [0.45, 1.57, 0.335], [-0.45, 1.57, 0.335]]], art: [[[-0.47, 1.64, 0.316], [0.47, 1.64, 0.316], [0.47, 1.92, 0.316], [-0.47, 1.92, 0.316]], 'cards'] };
  },
  // a photo sticker booth, with a curtain
  booth(rich) {
    const P = new Parts(); P.add(box(2.0, 2.3, 0.08, 0.03), '#fdf4f8', [0, 1.17, -1.02], GLOSS).add(box(0.08, 2.3, 2.1, 0.03), '#fdf4f8', [-0.98, 1.17, 0], GLOSS).add(box(0.08, 2.3, 2.1, 0.03), '#fdf4f8', [0.98, 1.17, 0], GLOSS).add(box(2.04, 0.3, 2.14, 0.06), '#ff8fc0', [0, 2.42, 0], GLOSS).add(box(0.96, 2.2, 0.08, 0.03), '#fdf4f8', [-0.5, 1.15, 1.02], GLOSS).add(box(1.9, 0.04, 2.0, 0.01), '#f6dfe9', [0, 0.03, 0], MATT).add(box(1.86, 0.03, 0.03, 0.01), '#fff4fa', [0, 2.262, 1.075], LAMP);
    for (let i = 0; i < 14; i++) P.add(cyl(0.036, 0.042, 1.72, rich ? 10 : 6), i % 2 ? '#ff6fae' : '#ff86bc', [0.06 + i * 0.064, 1.38, 1.0 + (i % 2) * 0.02], { rough: 0.85 }); P.add(cyl(0.014, 0.014, 0.96, 10), '#e6e9f0', [0.49, 2.24, 1.01], { r: [0, 0, Math.PI / 2], ...CHROME });
    return { P, art: [[[-0.95, 0.35, 1.066], [-0.06, 0.35, 1.066], [-0.06, 2.14, 1.066], [-0.95, 2.14, 1.066]], 'booth'], side: [[[1.026, 0.35, 0.95], [1.026, 0.35, -0.95], [1.026, 2.14, -0.95], [1.026, 2.14, 0.95]], 'booth2'] };
  },
  // a snack counter in red and white checks, with its menu lit over it
  counter() {
    const P = new Parts(), O = -0.2, set = (q) => q.map(([x, y, z]) => [x, y, z + O]); P.at.makeTranslation(0, 0, O); // (about its own middle)
    P.add(box(2.7, 1.0, 0.62, 0.02), '#15151b', [0, 0.5, 0.5], GLOSS).add(box(2.78, 0.05, 0.72, 0.015), '#f0efec', [0, 1.02, 0.5], { rough: 0.14 }).add(box(2.7, 3.2, 0.06, 0.01), '#1c3fae', [0, 1.6, -0.42], MATT).add(box(2.7, 0.62, 0.12, 0.015), '#101014', [0, 2.45, 0.32], GLOSS);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 18; i++) P.add(box(0.146, 0.146, 0.02, 0.003), (i + j) % 2 ? '#e2232c' : '#fbf6ee', [(i - 8.5) * 0.15, 2.84 + j * 0.15, 0.36], GLOSS);
    P.add(box(0.7, 0.42, 0.42, 0.03), '#c9ced8', [-0.85, 1.26, 0.42], STEEL).add(box(0.5, 0.22, 0.02, 0.01), '#ffb45a', [-0.85, 1.28, 0.636], { glow: 1 }).add(box(0.6, 0.5, 0.4, 0.02), '#e9ecf2', [0.9, 1.3, 0.42], { rough: 0.2, metal: 0.5 }).add(box(0.24, 0.18, 0.03, 0.01), '#1b1a24', [0.12, 1.17, 0.62], { r: [-0.4, 0, 0], ...GLOSS }); for (let i = 0; i < 6; i++) P.add(ball(0.05, 12), i % 2 ? '#c9813a' : '#b56d2c', [0.72 + (i % 3) * 0.17, 1.14 + (i > 2 ? 0.17 : 0), 0.66], { rough: 0.6, s: [1.5, 0.7, 1] });
    for (const x of [-0.9, 0, 0.9]) P.add(cyl(0.09, 0.13, 0.1, 18), '#e2232c', [x, 2.02, 0.5], GLOSS).add(cyl(0.085, 0.085, 0.01, 18), '#fff3d6', [x, 1.965, 0.5], LAMP);
    return { P, panes: [set([[0.6, 1.05, 0.7], [1.2, 1.05, 0.7], [1.2, 1.56, 0.7], [0.6, 1.56, 0.7]])], art: [set([[-1.32, 2.16, 0.384], [1.32, 2.16, 0.384], [1.32, 2.74, 0.384], [-1.32, 2.74, 0.384]]), 'menu'], side: [set([[-1.3, 0.3, 0.816], [-0.2, 0.3, 0.816], [-0.2, 0.75, 0.816], [-1.3, 0.75, 0.816]]), 'snack'] };
  },
  // four cubes to sit on
  stools() { const P = new Parts(); for (let i = 0; i < 4; i++) P.add(box(0.43, 0.43, 0.43, 0.035), i === 2 ? '#f2bf2a' : '#4a352b', [(i - 1.5) * 0.45, 0.225, 0], { rough: 0.55 }); return { P }; },
};
