// THE TOYS IN THE CRANE MACHINES: twelve soft ones, all ours, each about 0.18 m, its middle at 0, looking at you (+z).
// (names and which machine has which: sim/clawGame.js)
import { Model, ball, cyl, ring, box } from './toon.js';

const INK = '#241a2e', BLUSH = '#ff8fa6';
const LOOK = {
  bear: { body: '#d08a45', belly: '#f6d9a6', ears: 'round', snout: '#f6d9a6', bow: '#e23b4e' },
  bunny: { body: '#ffd7e4', belly: '#ffffff', ears: 'long', inner: '#ff9dbb', snout: '#ffffff', bow: '#7ac8ff' },
  cat: { body: '#3a3552', belly: '#57507a', ears: 'point', inner: '#ff9dbb', eyes: '#ffe04a', snout: '#57507a', bow: '#ffd23e' },
  chick: { body: '#ffd838', belly: '#fff1a0', beak: '#ff8a1f', wings: '#ffbf1f', tuft: '#ffbf1f' },
  panda: { body: '#fbfaf6', belly: '#ffffff', ears: 'round', inner: '#2b2735', earc: '#2b2735', patch: '#2b2735', limbs: '#2b2735', snout: '#fff', bow: '#4cc35a' },
  frog: { body: '#62c84e', belly: '#e8f7b8', bulge: true, mouth: true, limbs: '#4aae3a' },
  penguin: { body: '#2f5fc4', belly: '#ffffff', face: '#ffffff', beak: '#ffa51f', wings: '#264fa8', limbs: '#ffa51f' },
  octopus: { body: '#ff6b57', belly: '#ff6b57', legs: true, spout: '#ff8d75', band: '#ffffff' },
  shiba: { body: '#eb9a4a', belly: '#fff3df', ears: 'point', inner: '#fff3df', snout: '#fff3df', cheeks: '#fff3df', bow: '#1fa35a' },
  axolotl: { body: '#ffb0c8', belly: '#ffe0ea', gills: '#f0508a', mouth: true },
  pig: { body: '#ffa7a0', belly: '#ffd2cc', ears: 'point', inner: '#ff7f86', nose: '#ff7f86', bow: '#8d5bff' },
  gold: { body: '#ffc21f', belly: '#fff0a8', ears: 'point', inner: '#e2332a', snout: '#fff0a8', bow: '#e2332a', paw: true, shine: 1.2 },
};
// rich: rounder ones (a good graphics card); if not, about a third of the faces
export function plush(id, rich = true) {
  const L = LOOK[id], M = new Model(), n = rich ? 14 : 8, m = rich ? 9 : 6, k = rich ? 7 : 5, o = { shine: L.shine || 0.18 }, limb = L.limbs || L.body;
  if (L.legs) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; M.add(ball(0.034, m), i % 2 ? '#ff8d75' : L.body, [Math.sin(a) * 0.062, -0.07, Math.cos(a) * 0.062], o); }
  else { M.add(ball(0.062, n), L.body, [0, -0.042, 0], { ...o, s: [1, 0.92, 0.9] }).add(ball(0.045, m), L.belly, [0, -0.045, 0.022], { ...o, s: [1, 1, 0.85] }); M.pair(ball(0.028, m), limb, [0.042, -0.08, 0.034], { ...o, s: [0.9, 0.8, 1.2] }); if (L.wings) M.pair(ball(0.032, m), L.wings, [0.063, -0.035, 0.004], { ...o, r: [0, 0, 0.5], s: [0.45, 1.1, 0.8] }); else M.pair(ball(0.022, m), limb, [0.06, -0.028, 0.022], { ...o, s: [0.9, 1.5, 0.9], r: [0.3, 0, L.paw ? 2.4 : 0.6] }); }
  M.add(ball(0.078, n), L.body, [0, 0.03, 0.006], { ...o, s: [1.06, 0.92, 0.95] }); // the head
  if (L.face) M.pair(ball(0.05, m), L.face, [0.024, 0.022, 0.036], o); if (L.cheeks) M.pair(ball(0.034, m), L.cheeks, [0.042, 0.008, 0.042], o); if (L.band) { M.add(ring(0.07, 0.009, rich ? 20 : 10, 5), L.band, [0, 0.062, 0.004], { r: [Math.PI / 2, 0, 0] }).add(ball(0.013, k), L.band, [0.07, 0.07, 0.02]); }
  const e = L.bulge ? [0.042, 0.088, 0.036] : [0.032, 0.036, 0.074]; if (L.bulge) M.pair(ball(0.032, m), L.body, [0.042, 0.082, 0.014], o); if (L.patch) M.pair(ball(0.025, m), L.patch, [0.033, 0.034, 0.057], { s: [0.95, 1.15, 0.7], r: [0, 0, -0.4] });
  if (L.bulge) M.pair(ball(0.021, m), '#ffffff', [0.042, 0.088, 0.027]); if (L.eyes) M.pair(ball(0.0155, k), L.eyes, [e[0], e[1], e[2] - 0.004]);
  M.pair(ball(0.0105, k), INK, e, { s: [0.95, 1.2, 0.8], shine: 1.5 }).pair(ball(0.0035, 5), '#ffffff', [e[0] - 0.003, e[1] + 0.005, e[2] + 0.0085], { glow: 1 }); M.pair(ball(0.011, k), BLUSH, [0.052, 0.014, 0.062], { s: [1.1, 0.6, 0.5], shine: 0 });
  if (L.snout) M.add(ball(0.025, m), L.snout, [0, 0.01, 0.07], { ...o, s: [1.15, 0.8, 0.7] }).add(ball(0.0085, k), INK, [0, 0.019, 0.088], { s: [1.3, 0.85, 0.8], shine: 1 }); if (L.nose) { M.add(ball(0.022, m), L.nose, [0, 0.014, 0.078], { s: [1.2, 0.85, 0.6] }).pair(ball(0.0045, 5), INK, [0.008, 0.014, 0.0905]); }
  if (L.beak) M.add(ball(0.017, k), L.beak, [0, 0.017, 0.084], { s: [1.25, 0.65, 1.1] }); if (L.mouth) M.add(ring(0.018, 0.0032, 10, 4, Math.PI), INK, [0, 0.02, 0.0765], { r: [0.15, 0, Math.PI] }); if (L.spout) M.add(cyl(0.012, 0.016, 0.022, 8), L.spout, [0, 0.012, 0.082], { r: [Math.PI / 2, 0, 0] });
  const ec = L.earc || L.body; if (L.ears === 'round') M.pair(ball(0.028, m), ec, [0.058, 0.09, 0], { ...o, s: [1, 1, 0.6] }).pair(ball(0.017, k), L.inner || L.belly, [0.058, 0.09, 0.011], { s: [1, 1, 0.6] });
  if (L.ears === 'long') M.pair(ball(0.026, m), ec, [0.034, 0.135, -0.004], { ...o, s: [0.8, 2.1, 0.55], r: [0, 0, -0.16] }).pair(ball(0.016, k), L.inner, [0.034, 0.135, 0.007], { s: [0.8, 2.3, 0.5], r: [0, 0, -0.16] });
  if (L.ears === 'point') M.pair(cyl(0, 0.032, 0.056, rich ? 10 : 6), ec, [0.05, 0.103, 0], { ...o, s: [1, 1, 0.6], r: [0, 0, -0.35] }).pair(cyl(0, 0.019, 0.035, rich ? 8 : 5), L.inner, [0.049, 0.099, 0.013], { s: [1, 1, 0.5], r: [0, 0, -0.35] });
  if (L.gills) for (const [y, a] of [[0.07, 0.5], [0.042, 0], [0.014, -0.45]]) M.pair(ball(0.012, k), L.gills, [0.093, y, -0.004], { s: [2.6, 0.75, 0.75], r: [0, 0, a] }); if (L.tuft) M.add(ball(0.013, k), L.tuft, [0, 0.108, 0], { s: [0.6, 1.5, 0.6] }).pair(ball(0.01, k), L.tuft, [0.012, 0.104, 0], { s: [0.6, 1.5, 0.6], r: [0, 0, -0.6] });
  if (L.bow) M.pair(cyl(0.003, 0.019, 0.03, 6), L.bow, [0.018, -0.028, 0.062], { s: [1, 1, 0.55], r: [0, 0, Math.PI / 2] }).add(ball(0.0095, k), L.bow, [0, -0.028, 0.065]); if (L.paw) M.add(ball(0.014, k), '#fff6d8', [0, -0.064, 0.063], { s: [1, 1, 0.4] }).add(box(0.03, 0.036, 0.008, 0.006), '#ffffff', [0, -0.066, 0.058]);
  return M;
}
