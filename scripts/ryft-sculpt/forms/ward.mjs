// A lantern on a chain of its own light: one splinter of an hour in a cage of brass.
import { sweep, blade, ball, ring, drum, gear, two, times, round, grain } from '../kit.mjs';
const { sin, cos, PI } = Math;
export default () => {
  grain(0.014); const bones = { root: ['', [0, 1.55, 0]], stone: ['root', [0, 1.55, 0]], ring: ['root', [0, 1.55, 0]], ring2: ['root', [0, 1.55, 0]] }, o = { b: 'root', hard: true };
  return { bones, pieces: [{ cell: 0.02, tris: 6500, list: [
    blade([[0, 0.78, 0], [0, 1.4, 0], [0, 2.36, 0]], [0.02, 0.33, 0.02], undefined, { b: 'stone', hard: true, m: 'glow' }), round(3, (a) => blade([[sin(a) * 0.2, 0.95, cos(a) * 0.2], [sin(a) * 0.3, 1.3, cos(a) * 0.3], [sin(a) * 0.24, 1.8, cos(a) * 0.24]], [0.02, 0.11, 0.02], undefined, { b: 'stone', hard: true, m: 'glow' })),
    round(4, (a) => { const x = sin(a + 0.4), z = cos(a + 0.4); return [sweep([[x * 0.16, 2.62, z * 0.16], [x * 0.52, 2.2, z * 0.52], [x * 0.58, 1.55, z * 0.58], [x * 0.48, 0.9, z * 0.48], [x * 0.12, 0.5, z * 0.12]], [0.05, 0.06, 0.05, 0.06, 0.05], undefined, { ...o, m: 'metal' }), blade([[x * 0.56, 2.3, z * 0.56], [x * 0.68, 1.75, z * 0.68], [x * 0.6, 1.1, z * 0.6]], [0.03, 0.17, 0.02], [0.03, 0.045, 0.02], { ...o, m: 'shell', up: [x, 0, z] }), blade([[x * 0.5, 2.24, z * 0.5], [x * 0.78, 2.52, z * 0.78], [x * 0.82, 2.86, z * 0.82]], [0.08, 0.07, 0.016], [0.045, 0.04, 0.016], { ...o, m: 'metal', tip: 1 })]; }),
    drum([0, 2.66, 0], 0.26, 0.09, { ...o, m: 'metal', rot: [-PI / 2, 0, 0], r1: 0.12 }), blade([[0, 2.7, 0], [0, 2.95, 0], [0, 3.35, 0]], [0.11, 0.1, 0.018], undefined, { ...o, m: 'shell', tip: 1 }), drum([0, 0.48, 0], 0.2, 0.07, { ...o, m: 'metal', rot: [PI / 2, 0, 0], r1: 0.1 }), blade([[0, 0.44, 0], [0, 0.24, 0], [0, -0.3, 0]], [0.1, 0.1, 0.018], undefined, { ...o, m: 'shell', tip: 1 }),
    ring([0, 1.55, 0], 0.98, 0.035, 0.05, { b: 'ring', hard: true, m: 'metal', sq: true, rot: [PI / 2 + 0.25, 0, 0] }), round(12, (a, i) => { const c = cos(0.25), s = sin(0.25), at = (r) => [cos(a) * r, 1.55 - sin(a) * r * s, sin(a) * r * c]; return i % 3 ? ball(at(0.98), 0.045, { b: 'ring', hard: true, m: 'glow' }) : blade([at(1.0), at(1.32)], [0.08, 0.016], 0.03, { b: 'ring', hard: true, m: 'shell', tip: 1 }); }),
    ring([0, 1.55, 0], 0.8, 0.022, 0.03, { b: 'ring2', hard: true, m: 'metal', sq: true, rot: [0, 0.5, 0], from: 0.05, to: 0.85 }),
  ] }] };
};
