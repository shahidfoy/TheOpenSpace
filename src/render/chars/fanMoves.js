import * as THREE from 'three';
import { setArm } from './handIK.js';

// How the Medium strikes with the fan. A fan is not a sword: nothing is chopped or drawn back over the shoulder. It is carried round by
// the whole body, out at the end of a long arm, turned over by the wrist at the end of each sweep, and the other hand is always
// somewhere that balances it. So none of it is recorded with a sword in the hand: each dance here is a list of poses, worked out on
// whoever is wearing it (their own arms and legs) and played like any other clip.
//
//   k_fan        the chain: 1 Unfold (across, the wrist turned over) · 2 Curtain (back again, rising) · 3 Petal (once round, the arm out:
//                it mends) · 4 Flutter (down and up, with a bow) · 5 Send (wound up, and the fan let go of, flat)
//   k_fan_air    the same arms with nothing underfoot: across, back, and once round
//   k_fan_leap   at a run: a turn in the air over one leg          k_fan_rise   from a crouch, both arms up: a gust
//   k_fan_turn   the whirlwind: round and round                    k_fan_drop   the fan overhead, and down with it
//   k_fan_rush   the dash: low, the fan behind like a wing (the same times as the recorded rush: katana.js RUSH)
//
// A pose: hy hp hr  the hips turned (left), bowed, leaning (left), degrees     hu hf hl  the hips up, ahead, left
//         ty tp tr  the chest upon them, likewise                              look      where the eyes go (0 ahead)
//         L R       a foot: [ahead, left, lifted, turned, heel up (degrees)]   go        how far on the whole of it is
//                (the feet stay where they are on the ground meanwhile; own: they go along)
//         rise      how far up it carries the whole of it (a launcher)
//         r l       a hand, from its shoulder, the way the chest faces: [ahead, left, up], in arm's lengths
//         rd ld     which way its thumb is, likewise (the fan stands out of the thumb's side of the fist)
// Lengths are leg's lengths. What a pose does not say goes on from the one before it to the next that does.
const D = Math.PI / 180, FPS = 30;
// a foot going round the other one: where it is when the hips are turned so far
const round = (c, a, r, ahead = 0) => { const q = a * D; return [c[0] + Math.sin(q) * r + Math.cos(q) * ahead, c[1] - Math.cos(q) * r + Math.sin(q) * ahead]; };
const P3 = [0.52, 0.06]; // (what the Petal turns on)

const DANCES = {
  k_fan: {
    cuts: [[0.24, 0.44], [0.76, 0.96], [1.22, 1.6], [1.98, 2.14], [2.28, 2.44], [2.98, 3.16]],
    keys: [
      { t: 0, hy: -18, hp: 4, hr: 0, hu: -0.05, hf: -0.02, hl: 0, ty: -18, tp: 2, tr: 0, look: 0, go: 0, L: [0.2, 0.12, 0, 8, 0], R: [-0.16, -0.13, 0, -38, 0], r: [0.3, -0.7, -0.1], rd: [0.7, 0.25, 0.6], l: [0.5, 0.35, -0.3], ld: [0.3, -0.5, 0.7] },
      { t: 0.22, hy: -28, hu: -0.1, hf: -0.06, ty: -30, tr: -6, r: [0.02, -0.92, 0.06], rd: [0.9, -0.05, 0.3], l: [0.74, 0.15, 0.0], ld: [0.1, -0.5, 0.8], L: [0.26, 0.13, 0.09, 6, 0], go: 0.03 },
      { t: 0.34, hy: -2, hu: -0.13, hf: 0.1, ty: 4, tr: 0, r: [0.94, -0.1, 0.06], rd: [0.1, 0.95, 0.2], l: [0.3, 0.75, -0.1], ld: [0.7, 0, 0.6], L: [0.56, 0.13, 0, 4, 0], R: [-0.16, -0.13, 0, -38, 10], go: 0.22 },
      { t: 0.44, hy: 14, hu: -0.13, hf: 0.1, ty: 30, tp: 5, tr: 6, r: [0.6, 0.55, 0.12], rd: [-0.25, 0.5, 0.8], l: [-0.25, 0.85, 0.05], ld: [0.8, 0.2, 0.5], go: 0.3 },
      { t: 0.6, hy: 16, hu: -0.09, ty: 34, r: [0.5, 0.56, -0.12], rd: [0.4, 0.35, 0.8], l: [-0.2, 0.9, 0.16], R: [0.08, -0.16, 0.12, -30, 20], go: 0.36 },
      // the wrist has turned over: back the other way, palm to the sky
      { t: 0.74, hy: 12, hu: -0.12, hf: 0.06, ty: 30, tp: 8, r: [0.52, 0.55, -0.3], rd: [0.85, 0.1, 0.25], R: [0.42, -0.2, 0, -28, 0], go: 0.44 },
      { t: 0.86, hy: -14, hu: -0.1, hf: 0.14, ty: -2, tp: 2, tr: -5, r: [0.92, -0.2, 0.1], rd: [0.2, -0.85, 0.4], l: [0.3, 0.75, -0.15], ld: [0.8, 0.1, 0.5], L: [0.56, 0.13, 0, 4, 22], R: [0.8, -0.18, 0, -26, 0], go: 0.6 },
      { t: 0.96, hy: -30, hu: -0.05, hf: 0.16, ty: -26, tp: -4, tr: -8, r: [0.3, -0.82, 0.42], rd: [-0.2, -0.3, 0.9], l: [0.72, 0.3, -0.2], ld: [0.3, -0.3, 0.8], go: 0.66 },
      { t: 1.1, hy: -34, hu: -0.1, hf: 0.1, ty: -30, tp: 2, tr: -2, r: [0.1, -0.88, 0.2], rd: [0.65, -0.2, 0.65], l: [0.75, 0.1, 0.05], ld: [0.1, -0.5, 0.8], L: [0.72, 0.16, 0.08, 20, 10], go: 0.7 },
      // once round on the left foot, the other leg drawn up
      { t: 1.22, hy: -16, hu: -0.06, hf: 0.14, ty: -24, tp: 0, tr: 0, r: [0.14, -0.94, 0.08], rd: [0.9, -0.1, 0.35], l: [0.35, 0.8, 0.0], ld: [0.8, 0.2, 0.5], L: [P3[0] + 0.5, P3[1], 0, 30, 0], R: [0.8, -0.18, 0.02, -20, 34], go: 0.86 },
      { t: 1.35, hy: 104, hu: 0.03, hf: 0.14, hl: 0.03, ty: -14, r: [0.2, -0.95, 0.12], l: [-0.05, 0.92, 0.28], ld: [0.9, 0, 0.4], L: [P3[0] + 0.5, P3[1], 0.02, 110, 26], R: [...round([P3[0] + 0.5, P3[1]], 104, 0.18, 0.12), 0.36, 96, 50], go: 0.98 },
      { t: 1.48, hy: 232, hu: 0.03, hf: 0.1, ty: -10, r: [0.2, -0.95, 0.2], rd: [0.85, -0.1, 0.45], l: [-0.1, 0.9, 0.34], L: [P3[0] + 0.5, P3[1], 0.02, 236, 26], R: [...round([P3[0] + 0.5, P3[1]], 232, 0.18, 0.12), 0.36, 226, 50], go: 1.02 },
      { t: 1.6, hy: 338, hu: -0.05, hf: 0.06, hl: 0, ty: -4, tp: 4, r: [0.5, -0.75, 0.24], rd: [0.6, 0.35, 0.7], l: [0.1, 0.88, 0.1], ld: [0.8, 0, 0.5], L: [P3[0] + 0.5, P3[1], 0, 356, 0], R: [0.82, -0.2, 0.06, 325, 20], go: 1.04 },
      { t: 1.76, hy: 346, hu: -0.09, hf: 0.02, ty: -14, r: [0.46, -0.42, 0.5], rd: [0.05, 0.2, 0.95], l: [0.4, 0.6, -0.2], R: [0.74, -0.16, 0, 320, 0], go: 1.06 },
      // down with a bow, and up again with the back of the hand
      { t: 1.96, hy: 342, hu: -0.02, hf: 0.04, ty: -16, tp: -8, tr: -4, r: [0.42, -0.3, 0.8], rd: [-0.35, 0.2, 0.9], l: [0.55, 0.35, -0.35], ld: [0.4, -0.4, 0.7], L: [1.02, 0.1, 0.06, 360, 0], go: 1.1 },
      { t: 2.06, hy: 356, hu: -0.12, hf: 0.12, ty: 6, tp: 10, tr: 2, r: [0.92, 0.0, 0.1], rd: [0.1, 0.3, 0.95], L: [1.26, 0.12, 0, 362, 0], R: [0.74, -0.16, 0, 320, 14], go: 1.24 },
      { t: 2.14, hy: 366, hu: -0.17, hf: 0.14, ty: 20, tp: 20, tr: 6, r: [0.66, 0.34, -0.42], rd: [0.55, 0.45, 0.6], l: [-0.35, 0.72, 0.1], ld: [0.8, 0.3, 0.4], go: 1.28 },
      { t: 2.27, hy: 364, hu: -0.17, hf: 0.12, ty: 20, tp: 16, r: [0.6, 0.42, -0.5], rd: [0.85, -0.1, 0.35], l: [-0.3, 0.8, 0.2], go: 1.3 },
      { t: 2.36, hy: 352, hu: -0.08, hf: 0.1, ty: -4, tp: 2, tr: -4, r: [0.88, -0.2, 0.14], rd: [0.2, -0.75, 0.6], go: 1.33 },
      { t: 2.45, hy: 340, hu: -0.01, hf: 0.08, ty: -18, tp: -8, tr: -8, r: [0.36, -0.58, 0.72], rd: [-0.25, -0.45, 0.85], l: [0.5, 0.6, -0.3], ld: [0.5, 0, 0.8], go: 1.34 },
      // wound up low to the left, the weight behind it
      { t: 2.66, hy: 352, hu: -0.1, hf: -0.02, ty: 14, tp: 2, tr: 0, r: [0.62, 0.1, 0.3], rd: [0.0, 0.6, 0.8], l: [0.6, 0.45, 0.05], R: [0.8, -0.17, 0.04, 326, 0], go: 1.36 },
      { t: 2.92, hy: 388, hu: -0.19, hf: -0.08, ty: 32, tp: 10, tr: 4, r: [0.42, 0.62, -0.08], rd: [-0.2, 0.55, 0.7], l: [0.1, 0.9, 0.1], ld: [0.9, 0, 0.4], R: [0.92, -0.2, 0.1, 336, 0], look: 360, go: 1.42 },
      { t: 3.06, hy: 352, hu: -0.18, hf: 0.16, ty: 2, tp: 8, tr: 0, r: [0.97, -0.08, 0.08], rd: [0.15, 0.95, 0.1], l: [-0.1, 0.92, 0.1], R: [1.56, -0.2, 0, 342, 0], L: [1.26, 0.12, 0, 372, 30], go: 1.66 },
      { t: 3.18, hy: 330, hu: -0.2, hf: 0.2, ty: -18, tp: 4, tr: -6, r: [0.6, -0.72, 0.22], rd: [0.55, 0.35, 0.6], l: [-0.3, 0.86, 0.26], ld: [0.8, 0.2, 0.4], L: [1.26, 0.14, 0, 384, 42], go: 1.76 },
      { t: 3.5, hy: 326, hu: -0.19, hf: 0.18, ty: -22, tp: 2, r: [0.5, -0.8, 0.26], rd: [0.5, 0.3, 0.7], l: [-0.34, 0.86, 0.3], go: 1.8 },
      { t: 3.9, hy: 344, hu: -0.06, hf: 0.06, ty: -10, tp: 2, tr: 0, r: [0.45, -0.5, 0.0], rd: [0.3, 0.3, 0.9], l: [0.2, 0.7, -0.3], R: [1.56, -0.2, 0, 336, 0], L: [1.5, 0.12, 0, 368, 0], go: 1.84 },
    ],
  },
  k_fan_air: {
    cuts: [[0.2, 0.4], [0.68, 0.88], [1.16, 1.5]],
    keys: [
      { t: 0, hy: -20, hp: 4, hr: 0, hu: 0, hf: 0, hl: 0, ty: -20, tp: 2, tr: 0, look: 0, go: 0, L: [0.2, 0.1, 0.34, 0, 20], R: [-0.18, -0.1, 0.16, -10, 46], r: [0.16, -0.86, 0.1], rd: [0.85, 0, 0.5], l: [0.6, 0.4, 0], ld: [0.2, -0.4, 0.8] },
      { t: 0.18, hy: -28, ty: -32, r: [0.0, -0.94, 0.14], rd: [0.9, -0.05, 0.35] },
      { t: 0.3, hy: 0, ty: 6, tp: 8, r: [0.94, -0.1, 0.0], rd: [0.1, 0.95, 0.2], l: [0.1, 0.9, 0.1], ld: [0.9, 0, 0.4] },
      { t: 0.4, hy: 16, ty: 30, tp: 10, tr: 6, r: [0.6, 0.55, 0.0], rd: [-0.25, 0.5, 0.8], l: [-0.3, 0.86, 0.3], L: [0.26, 0.1, 0.4, 0, 20], R: [-0.3, -0.1, 0.2, -10, 56] },
      { t: 0.66, hy: 14, ty: 30, tp: 8, r: [0.52, 0.56, -0.24], rd: [0.85, 0.1, 0.3], l: [-0.1, 0.92, 0.2] },
      { t: 0.78, hy: -12, ty: -2, tp: 2, tr: -4, r: [0.92, -0.2, 0.1], rd: [0.2, -0.85, 0.4], l: [0.3, 0.8, 0], L: [0.12, 0.1, 0.3, 0, 30], R: [0.04, -0.1, 0.3, -10, 40] },
      { t: 0.88, hy: -30, ty: -26, tp: -4, tr: -8, r: [0.3, -0.82, 0.42], rd: [-0.2, -0.3, 0.9], l: [0.74, 0.3, -0.1] },
      { t: 1.14, hy: -34, ty: -26, tp: 0, tr: 0, r: [0.06, -0.94, 0.16], rd: [0.9, -0.1, 0.35], l: [0.5, 0.7, 0.1], ld: [0.8, 0.2, 0.5], L: [0.06, 0.06, 0.24, 0, 40], R: [0.0, -0.06, 0.4, 0, 50] },
      { t: 1.27, hy: 100, ty: -12, r: [0.2, -0.95, 0.2], l: [-0.05, 0.92, 0.3], L: [0.02, 0.08, 0.2, 100, 44], R: [...round([0, 0], 100, 0.08, 0.14), 0.42, 100, 50] },
      { t: 1.39, hy: 240, tp: 4, r: [0.3, -0.92, 0.3], rd: [0.8, -0.1, 0.5], L: [0.02, 0.0, 0.2, 240, 44], R: [...round([0, 0], 240, 0.08, 0.14), 0.42, 240, 50] },
      { t: 1.5, hy: 350, ty: 0, tp: 14, r: [0.84, -0.3, -0.16], rd: [0.3, 0.6, 0.7], l: [-0.3, 0.86, 0.34], ld: [0.8, 0.2, 0.4], L: [0.18, 0.1, 0.34, 360, 20], R: [-0.3, -0.1, 0.24, 350, 56] },
      { t: 1.95, hy: 348, tp: 6, r: [0.5, -0.66, -0.1], rd: [0.3, 0.3, 0.9], L: [0.14, 0.1, 0.2, 360, 20], R: [-0.16, -0.1, 0.12, 350, 40] },
    ],
  },
  k_fan_leap: {
    cuts: [[0.16, 0.5]], own: true,
    keys: [
      { t: 0, hy: -24, hp: 6, hr: 0, hu: -0.08, hf: 0, hl: 0, ty: -26, tp: 6, tr: 0, look: 0, go: 0, L: [0.3, 0.1, 0, 0, 0], R: [-0.3, -0.12, 0.06, -20, 40], r: [0.06, -0.92, 0.06], rd: [0.85, 0, 0.4], l: [0.7, 0.3, 0], ld: [0.2, -0.4, 0.8] },
      { t: 0.15, hy: -10, hu: 0.0, ty: -28, L: [0.3, 0.1, 0.02, 20, 30], R: [0.0, -0.16, 0.3, -6, 50], l: [0.3, 0.85, 0.1], ld: [0.8, 0.2, 0.5], go: 0.5 },
      { t: 0.27, hy: 110, hu: 0.14, ty: -12, tp: 2, r: [0.2, -0.95, 0.14], rd: [0.88, -0.1, 0.35], l: [-0.05, 0.93, 0.3], L: [0.1, 0.1, 0.2, 110, 50], R: [...round([0, 0], 110, 0.1, 0.24), 0.46, 110, 40], go: 0.95 },
      { t: 0.39, hy: 244, hu: 0.14, L: [0.02, 0.0, 0.2, 240, 50], R: [...round([0, 0], 244, 0.1, 0.24), 0.46, 240, 40], go: 1.35 },
      { t: 0.5, hy: 346, hu: -0.04, ty: -2, tp: 8, r: [0.7, -0.5, 0.1], rd: [0.4, 0.5, 0.7], l: [-0.25, 0.88, 0.2], L: [-0.26, 0.1, 0.1, 360, 50], R: [0.3, -0.12, 0.05, 344, 0], go: 1.65 },
      { t: 0.64, hy: 340, hu: -0.17, tp: 10, r: [0.5, -0.74, 0.16], rd: [0.5, 0.3, 0.7], L: [-0.36, 0.12, 0, 368, 44], R: [0.38, -0.12, 0, 342, 0], go: 1.78 },
      { t: 0.95, hy: 346, hu: -0.06, tp: 3, r: [0.45, -0.5, 0.0], rd: [0.3, 0.3, 0.9], l: [0.2, 0.7, -0.3], L: [-0.1, 0.12, 0, 366, 10], R: [0.16, -0.12, 0, 340, 0], go: 1.84 },
    ],
  },
  k_fan_rise: {
    cuts: [[0.26, 0.5]],
    keys: [
      { t: 0, rise: 0, hy: 0, hp: 4, hr: 0, hu: -0.06, hf: 0, hl: 0, ty: 0, tp: 6, tr: 0, look: 0, go: 0, L: [0.14, 0.13, 0, 8, 0], R: [-0.12, -0.13, 0, -14, 0], r: [0.5, -0.4, -0.3], rd: [0.5, 0.2, 0.8], l: [0.5, 0.4, -0.3], ld: [0.5, -0.2, 0.8] },
      { t: 0.24, rise: 0, hy: 12, hu: -0.3, hp: 14, ty: 22, tp: 16, r: [0.56, 0.3, -0.66], rd: [0.8, 0.3, 0.3], l: [-0.1, 0.72, -0.5], ld: [0.8, 0.2, 0.3] },
      { t: 0.38, rise: 0.8, hy: -4, hu: 0.0, hp: 0, ty: -4, tp: 0, r: [0.9, -0.1, 0.2], rd: [0.3, -0.5, 0.8], l: [0.5, 0.7, 0.2], ld: [0.3, -0.4, 0.8], L: [0.1, 0.12, 0, 4, 44], R: [-0.06, -0.12, 0.06, -12, 50] },
      { t: 0.5, rise: 1.7, hy: -14, hu: 0.1, ty: -18, tp: -12, tr: -6, r: [0.3, -0.3, 0.9], rd: [-0.5, -0.3, 0.75], l: [0.1, 0.72, 0.6], ld: [-0.3, -0.2, 0.9], L: [0.02, 0.1, 0.08, 4, 56], R: [0.1, -0.1, 0.34, -12, 50] },
      { t: 0.8, rise: 2.1, hy: -18, hu: 0.06, tp: -6, r: [0.2, -0.6, 0.7], rd: [-0.2, -0.2, 0.9], l: [0.1, 0.85, 0.4], L: [0.06, 0.1, 0.12, 0, 50], R: [0.0, -0.1, 0.3, -12, 50] },
    ],
  },
  k_fan_turn: {
    cuts: [[0.1, 0.55]], own: true,
    keys: [
      { t: 0, hy: -20, hp: 0, hr: 0, hu: -0.06, hf: 0, hl: 0, ty: -18, tp: 2, tr: 0, look: 0, go: 0, L: [0.0, 0.08, 0, -10, 6], R: [0.02, -0.16, 0, -30, 10], r: [0.16, -0.94, 0.08], rd: [0.9, -0.1, 0.35], l: [0.1, 0.92, 0.14], ld: [0.9, 0, 0.4] },
      { t: 0.18, hy: 70, hu: 0.0, L: [0.0, 0.06, 0.02, 80, 26], R: [...round([0, 0.06], 70, 0.2, 0.06), 0.2, 70, 50], r: [0.2, -0.95, 0.02], l: [0.0, 0.92, 0.3], tr: -6, go: 0.06 },
      { t: 0.32, hy: 190, tr: 5, L: [0.0, 0.06, 0.02, 200, 26], R: [...round([0, 0.06], 190, 0.2, 0.06), 0.2, 190, 50], r: [0.2, -0.95, 0.26], go: 0.12 },
      { t: 0.46, hy: 300, tr: 0, L: [0.0, 0.06, 0.02, 310, 20], R: [...round([0, 0.06], 300, 0.18, 0.04), 0.1, 300, 40], r: [0.18, -0.95, 0.16], go: 0.18 },
      { t: 0.56, hy: 340, hu: -0.06, ty: -18, L: [0.0, 0.08, 0, 350, 6], R: [0.02, -0.16, 0, 330, 10], r: [0.16, -0.94, 0.08], rd: [0.9, -0.1, 0.35], l: [0.1, 0.92, 0.14], go: 0.22 },
      { t: 0.7, hy: 340 }, ],
  },
  k_fan_drop: {
    cuts: [[0.32, 0.5]],
    keys: [
      { t: 0, hy: 0, hp: 0, hr: 0, hu: 0, hf: 0, hl: 0, ty: -10, tp: -4, tr: 0, look: 0, go: 0, L: [0.16, 0.1, 0.34, 0, 20], R: [-0.14, -0.1, 0.2, -10, 50], r: [0.3, -0.6, 0.5], rd: [0, 0.1, 1], l: [0.3, 0.6, 0.4], ld: [0, -0.2, 1] },
      { t: 0.3, hy: -8, ty: -12, tp: -14, r: [0.22, -0.16, 0.94], rd: [-0.55, 0.3, 0.75], l: [0.5, 0.5, 0.5], ld: [-0.1, -0.3, 0.9], L: [0.2, 0.1, 0.44, 0, 20], R: [-0.24, -0.1, 0.26, -10, 60] },
      { t: 0.42, hy: 4, hu: -0.1, ty: 4, tp: 12, r: [0.95, 0, 0.0], rd: [0.1, 0.25, 0.95], l: [0.2, 0.9, 0.1], ld: [0.8, 0.1, 0.5], L: [0.3, 0.12, 0.04, 4, 0], R: [-0.24, -0.13, 0.02, -24, 30] },
      { t: 0.5, hy: 10, hu: -0.34, hp: 12, ty: 14, tp: 20, r: [0.74, 0.2, -0.54], rd: [0.75, 0.35, 0.4], l: [-0.3, 0.84, 0.34], ld: [0.8, 0.3, 0.3], L: [0.36, 0.13, 0, 4, 0], R: [-0.34, -0.14, 0, -24, 46] },
      { t: 0.72, hu: -0.33, r: [0.72, 0.14, -0.52] },
      { t: 1.05, hy: -4, hu: -0.06, hp: 2, ty: -6, tp: 2, r: [0.5, -0.44, 0.0], rd: [0.3, 0.3, 0.9], l: [0.3, 0.64, -0.3], L: [0.16, 0.12, 0, 4, 0], R: [-0.14, -0.13, 0, -24, 0] },
    ],
  },
  k_fan_rush: {
    cuts: [[2.5, 4.1]],
    keys: [
      { t: 0, hy: -10, hp: 10, hr: 0, hu: -0.18, hf: 0, hl: 0, ty: -20, tp: 10, tr: 0, look: 0, go: 0, L: [0.3, 0.12, 0, 4, 0], R: [-0.28, -0.14, 0, -24, 30], r: [0.3, -0.7, -0.1], rd: [0.7, 0.2, 0.6], l: [0.6, 0.3, -0.1], ld: [0.2, -0.4, 0.8] },
      { t: 2.4, hy: -14, hp: 16, ty: -20, tp: 12, r: [-0.2, -0.9, 0.06], rd: [0.8, -0.3, 0.5], L: [0.34, 0.12, 0.06, 2, 10], R: [-0.44, -0.1, 0.1, -10, 62] },
      { t: 2.9, hy: -18, hu: -0.24, hp: 20, r: [-0.36, -0.86, 0.14], rd: [0.7, -0.4, 0.55], l: [0.9, 0.2, 0.04], ld: [0.0, -0.4, 0.9] },
      { t: 3.6, hy: -6, r: [0.2, -0.94, 0.1], rd: [0.9, -0.1, 0.35] },
      { t: 4.1, hy: 16, hu: -0.2, hp: 10, ty: 26, tp: 8, r: [0.7, 0.5, 0.04], rd: [-0.15, 0.6, 0.75], l: [-0.2, 0.88, 0.2], ld: [0.9, 0.1, 0.4], L: [0.34, 0.12, 0, 2, 0], R: [-0.34, -0.12, 0, -16, 40] },
      { t: 4.5, hy: 4, hu: -0.1, hp: 4, ty: 6, tp: 3, r: [0.66, -0.1, 0.1], rd: [0.1, 0.3, 0.95], R: [-0.2, -0.13, 0, -24, 6] },
      { t: 5, hy: -6, hu: -0.05, ty: -8, r: [0.45, -0.44, 0.0], rd: [0.2, 0.3, 0.9], l: [0.3, 0.64, -0.3], ld: [0.4, -0.2, 0.8], L: [0.16, 0.12, 0, 4, 0] },
    ],
  },
};

// one number of a dance over time: through every pose that gives it, without a stop at any
function curve(keys, get) {
  const T = [], V = []; for (const k of keys) { const v = get(k); if (v != null) { T.push(k.t); V.push(v); } }
  const n = T.length, M = V.map((v, i) => { if (!i || i === n - 1) return 0; const a = (v - V[i - 1]) / (T[i] - T[i - 1]), b = (V[i + 1] - v) / (T[i + 1] - T[i]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b) * 0.5 + Math.sign(a) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 2) * 0.5; });
  let i = 0;
  return (t) => { if (t <= T[0]) return V[0]; if (t >= T[n - 1]) return V[n - 1]; while (i > 0 && T[i] > t) i--; while (i < n - 2 && T[i + 1] < t) i++; const h = T[i + 1] - T[i], x = (t - T[i]) / h, y = x * x, z = y * x; return (2 * z - 3 * y + 1) * V[i] + (z - 2 * y + x) * h * M[i] + (3 * y - 2 * z) * V[i + 1] + (z - y) * h * M[i + 1]; };
}

const V3 = () => new THREE.Vector3(), Q4 = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const from3 = (x, y, out) => { const X = x.clone().normalize(), Y = y.clone().addScaledVector(X, -y.dot(X)).normalize(), m = new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y)); return out.setFromRotationMatrix(m); };

// The dances worked out on this body: { clips, meta, rm } as the recorded ones are (katana.js). ch: VrmChar. tip: the tip of the open fan, from where it is held
export function fanDances(ch, tip) {
  if (ch.fanDances) return ch.fanDances;
  const H = ch.vrm.humanoid, nb = (b) => H.getNormalizedBoneNode(b), scene = ch.vrm.scene, R = ch.hands.right, L = ch.hands.left, out = { clips: [], meta: { clips: {} }, rm: {} };
  const hips = nb('hips'), spine = ['spine', 'chest', 'upperChest'].map(nb).filter(Boolean), neck = ['neck', 'head'].map(nb).filter(Boolean), legs = ['left', 'right'].map((s) => ['UpperLeg', 'LowerLeg', 'Foot'].map((b) => nb(s + b))), arms = ['left', 'right'].map((s) => ['UpperArm', 'LowerArm', 'Hand'].map((b) => nb(s + b)));
  if (!legs.flat().every(Boolean) || !arms.flat().every(Boolean) || !R?.ok || !L?.ok || !spine.length) return null;
  // (at rest, and standing at nought, whatever it was doing: put back at the end)
  const all = [hips, ...spine, ...neck, ...legs.flat(), ...arms.flat()], shoulders = ['leftShoulder', 'rightShoulder'].map(nb).filter(Boolean), kept = [...all, ...shoulders].map((n) => [n, n.quaternion.clone(), n.position.clone()]), rt = ch.root, was = [rt.position.clone(), rt.quaternion.clone(), rt.parent];
  rt.removeFromParent(); rt.position.set(0, 0, 0); rt.quaternion.identity(); for (const [n] of kept) n.quaternion.identity(); const hp = H.normalizedRestPose?.hips?.position; if (hp) hips.position.fromArray(hp); rt.updateMatrixWorld(true);
  const at = (n) => V3().setFromMatrixPosition(n.matrixWorld), rest = Q4(); scene.matrixWorld.decompose(V3(), rest, V3());
  const S0 = at(legs[0][0]).sub(at(legs[1][0])).setY(0).normalize(), F0 = V3().crossVectors(S0, UP), face = legs[0][0].position.x < 0 ? -1 : 1, h0 = at(hips), hipOff = legs.map((l) => at(l[0]).sub(h0)), mid = at(legs[0][0]).add(at(legs[1][0])).multiplyScalar(0.5), A = legs.map((l) => at(l[0]).distanceTo(at(l[1]))), B = legs.map((l) => at(l[1]).distanceTo(at(l[2]))), ankle = at(legs[0][2]).y, leg = mid.y - ankle, arm = arms.map((a) => at(a[0]).distanceTo(at(a[1])) + at(a[1]).distanceTo(at(a[2]))), sole = leg * 0.26;
  const kneeRest = legs.map((l) => at(l[1]).sub(at(l[0])).normalize()), shinRest = legs.map((l) => at(l[2]).sub(at(l[1])).normalize()), qi = [L, R].map((h) => h.q.clone().invert()), pw = Q4();
  // (a bone turned so, in the world: W from how it stands at rest)
  const turn = (n, W) => { n.parent.updateWorldMatrix(true, false); n.parent.matrixWorld.decompose(V3(), pw, V3()); n.quaternion.copy(pw.invert().multiply(W).multiply(rest)); n.updateWorldMatrix(false, false); };
  const yaw = (a) => Q4().setFromAxisAngle(UP, a), ypr = (y, p, r) => yaw(y * D).multiply(Q4().setFromAxisAngle(S0, p * D)).multiply(Q4().setFromAxisAngle(F0, -r * D));
  for (const [name, dance] of Object.entries(DANCES)) {
    const K = dance.keys, dur = K[K.length - 1].t, n = Math.round(dur * FPS) + 1, C = {}, one = (k, get) => { C[k] = curve(K, get); };
    for (const k of ['hy', 'hp', 'hr', 'hu', 'hf', 'hl', 'ty', 'tp', 'tr', 'look', 'go', 'rise']) one(k, (q) => q[k]); for (const [k, m] of [['L', 5], ['R', 5], ['r', 3], ['l', 3], ['rd', 3], ['ld', 3]]) for (let i = 0; i < m; i++) one(k + i, (q) => q[k]?.[i]);
    const times = new Float32Array(n), Qs = new Map(all.map((b) => [b, new Float32Array(n * 4)])), Ps = new Float32Array(n * 3), fwd = new Float32Array(n), up = new Float32Array(n), tips = [], chests = [], keep = [{}, {}]; let gaze = 0;
    for (let i = 0; i < n; i++) {
      const t = Math.min(dur, i / FPS), g = (k) => C[k](t), vec = (k, out = V3()) => out.copy(F0).multiplyScalar(g(k + 0)).addScaledVector(S0, g(k + 1)).addScaledVector(UP, g(k + 2)); times[i] = i / FPS; fwd[i] = g('go') * leg; up[i] = (g('rise') || 0) * leg;
      const Wh = ypr(g('hy'), g('hp'), g('hr')), hq = yaw(g('hy') * D), p = h0.clone().addScaledVector(F0, g('hf') * leg).addScaledVector(S0, g('hl') * leg).addScaledVector(UP, g('hu') * leg);
      // the feet first: whatever stands on the ground has to be in reach of the hips
      const feet = [0, 1].map((s) => { const k = s ? 'R' : 'L', up = g(k + 2) * leg, heel = g(k + 4) * D; return { up, heel, yaw: g(k + 3) * D, at: V3().copy(F0).multiplyScalar(g(k + 0) * leg - (dance.own ? 0 : fwd[i])).addScaledVector(S0, g(k + 1) * leg).setY(ankle + up + Math.sin(heel) * sole) }; });
      for (let q = 0; q < 3; q++) for (const s of [0, 1]) { const j = hipOff[s].clone().applyQuaternion(Wh).add(p), far = Math.hypot(j.x - feet[s].at.x, j.z - feet[s].at.z), m = (A[s] + B[s]) * 0.992, low = feet[s].at.y + Math.sqrt(Math.max(0.02, m * m - far * far)); if (feet[s].up < 0.05 * leg && j.y > low) p.y -= j.y - low; }
      hips.position.copy(hips.parent.worldToLocal(p.clone())); turn(hips, Wh);
      const T = ypr(g('ty'), g('tp'), g('tr')), part = Q4().slerp(T, 1 / spine.length), W = Wh.clone(); for (const b of spine) { W.multiply(part); turn(b, W); }
      // the eyes stay on whoever it is for, as far as a neck turns; in a turn they come round after the rest, and quickly
      const cy = (g('hy') + g('ty')) * D, wantY = THREE.MathUtils.clamp(wrap(g('look') * D - cy), -1.15, 1.15); gaze += THREE.MathUtils.clamp(wantY - gaze, -0.42, 0.42); const up2 = W.clone().invert().multiply(yaw(cy)); neck.forEach((b, k) => { const q = W.clone().multiply(Q4().slerp(up2, 0.4 * (k + 1))).multiply(yaw(gaze * (k + 1) / neck.length)); turn(b, q); });
      // legs: the knee over the foot
      for (const s of [0, 1]) {
        const f = feet[s], [u, l, a] = legs[s], o = at(u), d = f.at.clone().sub(o), len = THREE.MathUtils.clamp(d.length(), Math.abs(A[s] - B[s]) + 0.02, (A[s] + B[s]) * 0.996); d.normalize();
        const pole = F0.clone().applyQuaternion(yaw(f.yaw)).addScaledVector(F0.clone().applyQuaternion(hq), 0.8); pole.addScaledVector(d, -pole.dot(d)).normalize(); const x = (A[s] ** 2 + len * len - B[s] ** 2) / (2 * len), y = Math.sqrt(Math.max(0, A[s] ** 2 - x * x)), kn = d.clone().multiplyScalar(x).addScaledVector(pole, y), sh = d.clone().multiplyScalar(len).sub(kn);
        const aim = (b, r0, dir) => { const q = from3(dir, pole, Q4()).multiply(from3(r0, F0, Q4()).invert()); turn(b, q); }; aim(u, kneeRest[s], kn); aim(l, shinRest[s], sh);
        turn(a, yaw(f.yaw).multiply(Q4().setFromAxisAngle(S0, f.heel * (f.up > 0.05 * leg ? 0.9 : 1))));
      }
      // arms, the way the chest faces
      const cq = yaw(cy), lean = Q4().slerp(W.clone().multiply(cq.clone().invert()), 0.6).multiply(cq);
      for (const s of [0, 1]) {
        const k = s ? 'r' : 'l', [u, l, h] = arms[s], sh = at(u), dir = vec(k), len = Math.min(0.97, dir.length()), to = dir.clone().setLength(len * arm[s]).applyQuaternion(lean), th = vec(k + 'd').normalize().applyQuaternion(lean), X = to.clone().normalize(), hw = from3(th, X, Q4()), Xp = X.clone().addScaledVector(th, -X.dot(th)).normalize();
        hw.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xp, th, V3().crossVectors(Xp, th))).multiply(qi[s]);
        setArm(u, l, h, sh.clone().add(to), hw, V3().copy(UP).multiplyScalar(-1).addScaledVector(S0, s ? -0.55 : 0.55).addScaledVector(F0, -0.25).applyQuaternion(lean), face, 1, keep[s]);
      }
      for (const b of all) b.quaternion.toArray(Qs.get(b), i * 4); hips.position.toArray(Ps, i * 3);
      const hand = arms[1][2]; tips.push(tip.clone().applyQuaternion(R.q).add(R.centre).applyMatrix4(hand.matrixWorld)); chests.push(at(arms[1][0]).add(at(arms[0][0])).multiplyScalar(0.5));
    }
    // (from one picture to the next by the short way round)
    for (const a of Qs.values()) for (let i = 1; i < n; i++) { let d = 0; for (let k = 0; k < 4; k++) d += a[i * 4 + k] * a[i * 4 + k - 4]; if (d < 0) for (let k = 0; k < 4; k++) a[i * 4 + k] *= -1; }
    const clip = new THREE.AnimationClip(name, (n - 1) / FPS, [...[...Qs].map(([b, a]) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, a)), new THREE.VectorKeyframeTrack(hips.name + '.position', times, Ps)]); out.clips.push(clip);
    // the arc each cut draws, from where the tip of the fan really went
    const swings = dance.cuts.map(([a, b]) => {
      const i0 = Math.round(a * FPS), i1 = Math.min(n - 1, Math.round(b * FPS)), c = V3(); for (let i = i0; i <= i1; i++) c.add(chests[i]); c.divideScalar(i1 - i0 + 1);
      const p = tips.slice(i0, i1 + 1).map((q) => q.clone().sub(c)), N = V3(); for (let i = 1; i < p.length; i++) N.add(V3().crossVectors(p[i - 1], p[i])); N.normalize(); let off = 0, r = 0, a1 = 0; for (const q of p) off += q.dot(N) / p.length; for (const q of p) { q.addScaledVector(N, -q.dot(N)); r = Math.max(r, q.length()); }
      const u = p[0].clone().normalize(), v = V3().crossVectors(N, u), ang = (q) => Math.atan2(q.dot(v), q.dot(u)); for (let i = 1; i < p.length; i++) a1 += wrap(ang(p[i]) - ang(p[i - 1])); c.addScaledVector(N, off);
      // (as a body that faces +Z has it, which is what the crescents are drawn from)
      const flat = (q) => [q.dot(S0), q.y, q.dot(F0)], head = p.map((q) => Math.atan2(q.dot(S0), q.dot(F0))); const full = Math.abs(a1) > 4.2;
      return { t0: a, t1: b, peak: 60, c: flat(c), u: flat(u), v: flat(v), a1, r, reach: Math.max(...p.map((q) => q.length())), h0: full ? -Math.PI : Math.min(...head), h1: full ? Math.PI : Math.max(...head) };
    });
    out.meta.clips[name] = { dur: (n - 1) / FPS, swings, two: new Float32Array(n + 2), travel: [fwd[n - 1], 0, 0, 0] }; out.rm[name] = { times, fwd, left: new Float32Array(n), up, yaw: new Float32Array(n) };
  }
  for (const [b, q, p] of kept) { b.quaternion.copy(q); b.position.copy(p); } rt.position.copy(was[0]); rt.quaternion.copy(was[1]); was[2]?.add(rt); rt.updateMatrixWorld(true);
  for (const c of out.clips) { ch.addClip(c.name, c); ch.actions[c.name].setLoop(THREE.LoopOnce, 1); ch.actions[c.name].clampWhenFinished = true; }
  return (ch.fanDances = out);
}
