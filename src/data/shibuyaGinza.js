// THE GINZA LINE'S STATION AT SHIBUYA, floor by floor, in the surveyed square's metres (x east, z south of its anchor): one
// island up in the tube over Meiji-dori (render/osm/ginzaStation.js). The tracks, the gates and the passages: OpenStreetMap
// (ODbL). At its west end the platform runs straight on into the third floor's passage, whose gate is with the JR station's
// (shibuyaJr.js); a stair from its middle goes down to the gate on Meiji-dori, one at its east end to the second floor's,
// for Hikarie. Same form as shibuyaJr.js.
import { ginzaRail } from './shibuyaRail.js';

// THE TUBE: along its north side's line and across it. O: a point on that line; D: along it (east); N: across it (south)
export const O = [123, 62], D = [0.9477, -0.3192], N = [0.3192, 0.9477], TUBE = { from: -8, to: 97, wide: 21.4 };
export const at = (s, o) => [O[0] + D[0] * s + N[0] * o, O[1] + D[1] * s + N[1] * o];
export const along = (x, z) => [(x - O[0]) * D[0] + (z - O[1]) * D[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];
export const inTube = (x, z) => { const [s, o] = along(x, z); return s > TUBE.from && s < TUBE.to && o > 0 && o < TUBE.wide; };
const ring = (tube) => tube.map(([s, o]) => at(s, o));

export const ISLES = {
  // (stop: where along it the middle of a train comes to stand; own: its floor is drawn with the tube, ginzaStation.js)
  g: { from: 0, to: 86, stop: 43, own: true, thick: 1.7, rail: (q) => ginzaRail(q.x), roof: false, open: ['from'], tracks: ['1', '2'], line: [[10.5, 5.95, 18.2], [20, 5.9, 18.2], [30, 5.8, 18.2], [40, 5.7, 18], [50, 5.55, 17.7], [58, 5.55, 17.5], [66, 5.6, 17.3], [75, 5.6, 17.1], [84, 5.65, 15.9], [90, 5.7, 15], [97, 5.75, 13.9]].map(([s, n, o]) => [...at(s, (n + o) / 2), (o - n) / 2]) }, // (its two edges, across the tube)
};
// its two tracks, by the side of the island they pass (along the tube, across it), and where a train's doorways stand along it:
// six cars of three, the first and the last just past the platform's ends (the west car stands a metre off from the others: two
// pieces of track meet under it)
export const TRACK = { 1: [[0, 4.5], [50, 4.3], [110, 4.2]], [-1]: [[0, 19.8], [40, 19.6], [60, 19], [80, 17.4], [100, 15]] };
export const DOORWAYS = Array.from({ length: 18 }, (_, i) => 53.65 + (i - 8.5) * 5.333 - (i < 3 ? 0.95 : 0));
export const LEVEL = { g2: 24 };
export const CEIL = { ground: 19.8, g2: 26.55 };
const S = 'stair', X = 'esc';
export const FLIGHTS = [
  { id: 'g-meiji', isle: 'g', hall: 'gmeiji', at: [44.5, 21], lanes: [[-1.75, 0.55, X], [-0.45, 0.55, X], [1.45, 1.15, S]] },
  { id: 'g-hikarie', isle: 'g', hall: 'gtwo', at: [74.3, 85], lanes: [[-1.35, 0.95, S], [0.45, 0.55, X], [1.75, 0.55, X]] },
];
// (in the tube's own metres, along it and across it: ginzaStation.js at)
export const HALLS = [
  { id: 'gmeiji', level: 'ground', paid: true, roofed: true, ring: ring([[24, 6.2], [32, 6.2], [32, 17], [24, 17]]) },
  { id: 'gmeijiOut', level: 'ground', roofed: true, ring: ring([[17, 6.2], [24, 6.2], [24, 17], [17, 17]]) },
  { id: 'gtwo', level: 'g2', paid: true, ring: ring([[95.3, 5.5], [104, 5.5], [104, 16.5], [95.3, 16.5]]) },
  { id: 'hikarie', level: 'g2', ring: [[218.58, 47.22], [226.83, 44.44], [234, 44.6], [239, 60], [229, 68], [220.8, 68.95], [217.2, 62.05], [224, 58.5], [224, 52.8], [220.2, 51.6]] },
  { id: 'sky', level: 'g2', ring: [[217.2, 62.05], [220.8, 68.95], [184.8, 87.95], [181.2, 81.05]] },
];
export const GATES = [
  { id: 'gmeiji', level: 'ground', a: at(24, 6.2), b: at(24, 17), n: 7, jp: '明治通り方面改札', en: 'Meiji-dori Gate' },
  { id: 'gtwo', level: 'g2', a: [218.58, 47.22], b: [226.83, 44.44], n: 6, jp: 'ヒカリエ方面改札', en: 'Hikarie Gate' },
];
export const JOINS = [{ level: 'g2', a: [217.2, 62.05], b: [220.8, 68.95] }];
export const MOUTHS = [{ id: 'meijidori', a: at(17, 6.2), b: at(17, 17), jp: '銀座線', en: 'Ginza Line', line: true }];
export const DOWN = [
  { id: 'hikarie', hall: 'hikarie', a: [224, 55.6], b: [211.5, 55.6], hw: 1.6, inside: false, top: ['明治通り', 'Meiji-dori'], foot: ['銀座線 渋谷駅', 'Ginza Line'] },
  { id: 'sky', hall: 'sky', a: [185, 79.04], b: [178.7, 67.1], hw: 1.6, inside: false, top: ['スクランブルスクエア', 'Scramble Square'], foot: ['銀座線・ヒカリエ', 'Ginza Line / Hikarie'] },
];
