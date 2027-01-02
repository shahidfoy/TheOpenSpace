// An alarm clock that has grown legs: two bells for horns, a worried face under glass, and a charge inside it that wants out.
import { sweep, blade, slab, ball, ring, drum, gear, cut, two, times, round, grain } from '../kit.mjs';
const { sin, cos, PI } = Math;
export default () => {
  grain(0.008); const bones = { root: ['', [0, 0.66, 0]], bells: ['root', [0, 1.06, 0]], key: ['root', [0, 0.68, -0.3]], h1: ['root', [0, 0.68, 0.3]], h2: ['root', [0, 0.68, 0.3]], sting: ['root', [0, 0.45, -0.25]] };
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, x = sin(a), z = cos(a); bones[`leg${i}`] = ['root', [x * 0.24, 0.48, z * 0.2]]; bones[`shin${i}`] = [`leg${i}`, [x * 0.56, 0.62, z * 0.5]]; }
  const o = { b: 'root', hard: true }, c = [0, 0.68, 0], body = [
    drum(c, 0.37, 0.2, { ...o, m: 'paint', r: 0.07 }), ring([0, 0.68, 0.2], 0.335, 0.045, 0.05, { ...o, m: 'metal' }), ring([0, 0.68, -0.2], 0.33, 0.035, 0.04, { ...o, m: 'metal' }), cut(drum([0, 0.68, 0.27], 0.295, 0.06), 'flesh'), drum([0, 0.68, 0.18], 0.28, 0.02, { ...o, m: 'shell' }),
    two((s) => [ball([s * 0.1, 0.76, 0.19], [0.055, 0.075, 0.03], { ...o, m: 'eye', rot: [0, 0, s * 0.35] }), slab([[s * 0.03, 0.845, 0.22], [s * 0.17, 0.885, 0.2]], 0.014, 0.014, { ...o, m: 'flesh' })]), times(7, (i) => slab([[(i - 3) * 0.046, 0.575 + (i % 2) * 0.03, 0.205], [(i - 2) * 0.046, 0.575 + ((i + 1) % 2) * 0.03, 0.205]], 0.011, 0.011, { ...o, m: 'glow' })), // (a grin)
    round(12, (a, i) => slab([[sin(a) * 0.25, 0.68 + cos(a) * 0.25, 0.205], [sin(a) * (i % 3 ? 0.235 : 0.215), 0.68 + cos(a) * (i % 3 ? 0.235 : 0.215), 0.205]], i % 3 ? 0.008 : 0.014, 0.01, { ...o, m: 'flesh' })),
    round(6, (a) => cut(sweep([[sin(a) * 0.37, 0.68 + cos(a) * 0.37, -0.1], [sin(a) * 0.37, 0.68 + cos(a) * 0.37, 0.1]], 0.02), 'glow')), two((s) => [sweep([[s * 0.14, 0.98, 0], [s * 0.2, 1.09, 0]], 0.03, undefined, { ...o, m: 'metal' })]),
    gear([0, 0.68, -0.24], 0.17, 0.03, 12, 0.035, { ...o, m: 'metal' }), sweep([[0, 1.02, 0], [0, 1.16, 0]], 0.02, undefined, { ...o, m: 'metal' }),
  ];
  const bells = [two((s) => [drum([s * 0.24, 1.15, 0], 0.155, 0.06, { b: 'bells', hard: true, m: 'metal', r1: 0.05, rot: [-PI / 2, 0, -s * 0.5], r: 0.01 }), ball([s * 0.285, 1.235, 0], 0.03, { b: 'bells', hard: true, m: 'glow' })]), slab([[0, 1.14, 0], [0, 1.25, 0]], 0.045, 0.03, { b: 'bells', hard: true, m: 'shell' }), ring([0, 1.3, 0], 0.13, 0.018, 0.018, { b: 'bells', hard: true, m: 'metal', from: 0.02, to: 0.48 })];
  const key = [sweep([[0, 0.68, -0.2], [0, 0.68, -0.42]], 0.028, undefined, { b: 'key', hard: true, m: 'metal' }), two((s) => ring([s * 0.085, 0.68, -0.46], 0.07, 0.022, 0.018, { b: 'key', hard: true, m: 'metal' }))];
  const hands = [blade([[0, 0.66, 0.225], [0, 0.88, 0.225]], [0.022, 0.008], 0.01, { b: 'h1', hard: true, m: 'glow', up: [0, 0, 1] }), blade([[0, 0.66, 0.232], [0, 0.82, 0.232]], [0.032, 0.008], 0.01, { b: 'h2', hard: true, m: 'glow', up: [0, 0, 1] })];
  const legs = times(4, (i) => { const a = PI / 4 + i * PI / 2, x = sin(a), z = cos(a), p = (r, y) => [x * r * 1.02, y, z * r * 0.92]; return [ball(p(0.25, 0.48), 0.075, { b: `leg${i}`, hard: true, m: 'metal' }), sweep([p(0.25, 0.48), p(0.42, 0.66), p(0.56, 0.62)], [0.045, 0.05, 0.035], undefined, { b: `leg${i}`, hard: true }), blade([p(0.3, 0.58), p(0.45, 0.74), p(0.62, 0.66)], [0.03, 0.055, 0.015], [0.02, 0.025, 0.015], { b: `leg${i}`, hard: true, m: 'shell', up: [x, 1, z] }), ball(p(0.56, 0.62), 0.045, { b: `shin${i}`, hard: true, m: 'metal' }), blade([p(0.56, 0.62), p(0.66, 0.34), p(0.62, 0)], [0.045, 0.05, 0.01], [0.035, 0.035, 0.01], { b: `shin${i}`, hard: true, m: 'paint', tip: 1, up: [x, 0, z] })]; });
  return { bones, pieces: [{ cell: 0.0115, tris: 6200, list: [body, bells, key, hands, legs] }] };
};
