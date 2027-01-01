// SHIBUYA'S STATION EAST OF THE SCRAMBLE, storey by storey, from the same plan (data/shibuyaUnder.js) and in the same metres as shibuya.js:
// the passages from Miyamasuzaka to the exits B1 to B4 (B2), the halls before the Hikarie gates and the ways to B6 and C1 to C3 (H), the
// floor where the two stations' passengers change (B4), and the two islands of the Toyoko and Fukutoshin lines under it (B5).
//
// Where it is not as the plan has it. The floors are a little further apart than drawn, so that the tracks over and under them clear one
// another. The stairs are laid along the platforms by us, near where the plan has them. The map's outline of the islands is 148 m
// long, too short for the ten cars that stop there: they go on north, between the same tracks, to 210 (with a door of its own for each of a train's). And the way up from
// an exit's own stair has a landing half way, as deep as the arcade.
import { ROOMS, GATES } from '../../../data/shibuyaUnder.js';
import { oval } from './deepLook.js';

const STREET = 15.05, line = (id) => ROOMS.find((R) => R.id === id).line, ring = (id) => ROOMS.find((R) => R.id === id).ring, by = (id) => { const G = GATES.find((q) => q.id === id); return { name: G.name, en: G.en }; };
export const DOWN = { H: 14.6, B4: 22.8, B5: 27.35 };  // m under the street at the scramble
export const RAIL5 = STREET - DOWN.B5 - 1.1;
export const HIGH = { H: STREET - DOWN.H, B4: STREET - DOWN.B4 };
export const EAST = [149, -262, 300, 232], NUMBERS = ['B1', 'B2', 'B3', 'B4', 'B6', 'C1', 'C2', 'C3'];
export const inEast = (x, z) => x > EAST[0] && x < EAST[2] && z > EAST[1] && z < EAST[3];

// ---- the four tracks, from west to east: 6 and 5 (Fukutoshin, for Ikebukuro), 4 and 3 (Toyoko, for Yokohama)
export const TRACKS5 = [
  [[156.4, -158.2], [151.5, -78.2], [153, -42.8], [154.9, -20.8], [159.9, 8.5], [162.7, 23.5], [165.8, 38.4], [168.6, 50.7], [171.9, 62.8], [188.4, 104], [194.5, 116], [197.9, 121.8], [204.1, 132.1], [210.9, 142], [214.9, 147.7], [223.2, 158.8], [232, 169.7]],
  [[156.4, -158.2], [158.8, -121.8], [160.3, -78.2], [163.7, -44.3], [170, -0.2], [174.9, 20.7], [180.2, 40.3], [183.8, 51.7], [190.6, 71.4], [201, 99.2], [208.3, 116.6], [218.4, 137.5], [226.4, 149.1], [230.5, 154.7]],
  [[162.2, -122.8], [162.2, -101.9], [166.6, -44.3], [172.4, -0.7], [180.6, 34.2], [187.4, 56], [203.4, 98.2], [206, 103.9], [211.6, 114.9], [218.6, 127.7], [222.3, 133.9], [226, 140.1], [233.9, 152.2], [241.6, 163.1]],
  [[164, -142.8], [166.6, -120.2], [169.8, -97.7], [177.7, -45.2], [185.5, -2.1], [200.5, 51.2], [214.6, 93.8], [231, 131.2], [233.8, 136.5], [239.7, 146.9], [243.3, 152.7], [247.1, 158.4]],
];
export const ENDS = [-61, 143.5], LEVEL5 = [-73, 154]; // (zone z: the hall's two ends, along track 6; and where the tracks run level)
const on = (P, x, z) => { let b = null; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), X = ax + ex * f, Z = az + ez * f, d = Math.hypot(X - x, Z - z); if (!b || d < b.d) b = { x: X, z: Z, d }; } return b; };
// is (x, z) between the hall's two walls
export const between5 = (x, z) => x > on(TRACKS5[0], x, z).x - 3.2 && x < on(TRACKS5[3], x, z).x + 3.2;
// which of the four a track is, from its points [x, z] in the zone, or -1
export function trackOf5(pts) {
  const P = pts.filter(([x, z]) => x > 140 && x < 250 && z > ENDS[0] - 8 && z < ENDS[1] + 8); if (P.length < 2 || Math.abs(P[P.length - 1][1] - P[0][1]) < 1.5 * Math.abs(P[P.length - 1][0] - P[0][0]) * 0.8) return -1;
  let k = -1, best = 1.2; TRACKS5.forEach((T, i) => { const d = P.reduce((s, p) => s + on(T, ...p).d, 0) / P.length; if (d < best) { best = d; k = i; } }); return k;
}
// The map has the two middle tracks (5 and 4) no more than 2.4 m apart, and their trains ran through one another: where a point
// of either lies, so that there is room between them. (The two crossovers between them go over from one to the other by degrees)
const APART = 3.8;
export function spread(x, z) {
  if (z < -122 || z > 134 || x < 150 || x > 226) return [x, z];
  const a = on(TRACKS5[1], x, z), b = on(TRACKS5[2], x, z); if (Math.min(a.d, b.d) > 2) return [x, z];
  const l = Math.hypot(b.x - a.x, b.z - a.z), more = Math.max(0, (APART - l) / 2) * Math.min(1, (z + 122) / 15); if (!more || l < 0.5) return [x, z];
  const u = [(b.x - a.x) / l, (b.z - a.z) / l], t = Math.max(-1, Math.min(1, (((x - (a.x + b.x) / 2) * u[0] + (z - (a.z + b.z) / 2) * u[1]) * 2) / l));
  return [x + u[0] * t * more, z + u[1] * t * more];
}
// where the trains' doors stand, along each track: ten cars of twenty metres, a door every five (an eight-car train stops at the last
// thirty-two but where it stands in the middle: still at doors of the ten). first: metres along TRACKS5 to the first of them; then, from the
// n-th on, how much further than five metres apart (a car stands straight across a joint of the map's track)
const DOORS5 = [[111.6, [32, 1.5]], [108.13, [32, 1.1]], [66.95, [32, 2]], [84.5, [32, 1.5]]];
export const doorways5 = (k) => Array.from({ length: 40 }, (_, i) => {
  const [first, ...more] = DOORS5[k], T = TRACKS5[k]; let s = first + i * 5 + more.reduce((a, [n, d]) => (i >= n ? d : a), 0);
  for (let j = 1; ; j++) { const [a, b] = [T[j - 1], T[j]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || j === T.length - 1) return [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l]; s -= l; }
});
// THE OPENING between the two floors where the lines change, over the east island. (The real one is the long oval south of it, where the
// stairs from the Hikarie gates stand in ours: this one is as far along as there is room for it)
export const VOID = oval([190.2, 45.8], [0.3615, 0.9324], [7.4, 1.75]);
export const LINES5 = { // (track 6, 5: the west island; 4, 3: the east one)
  west: { colour: '#9c5e31', ref: 'F', name: '副都心線', en: 'Fukutoshin Line', to: ['新宿三丁目', '池袋'], named: true },
  east: { colour: '#da0442', ref: 'TY', name: '東横線', en: 'Toyoko Line', to: ['横浜', '元町・中華街'], named: true },
};

// ---- the floors
export const FLOORS = {
  B2: [
    { line: [[189.6, -6], [189.6, -14], [183.5, -20.5], ...line('b2-to-b1').slice(1, -2), [174.7, -205]], hw: 2.4 }, { line: line('b2-to-20a'), hw: 2 }, { line: line('b2-to-b3'), hw: 2 },
    { line: [[175.8, 1], [178.7, 10.7], [187, 34.5], [190.4, 44]], hw: 3.5 }, { line: [[178.3, 14.5], [184.4, 32.1]], hw: 3.5 }, // (with room to pass the stair down in the middle of it: on the west side, the other passage lies close on the east)
    { line: [[185.4, -2.6], [185.4, 8], [190.4, 20.5]], hw: 2.2 }, { line: [[190.4, 20.5], [193.2, 27.6], [213.5, 77.8], [215.6, 85.6]], hw: 2.7 },
  ],
  H: [
    { line: [[193.7, 53.8], [201.2, 73.3], [206.2, 87.2], [211, 100.3]], hw: 4 }, { line: [[211, 100.3], [214.4, 110.5]], hw: 3 },
    { line: line('hikarie-front'), hw: 3.5 }, { line: [...line('b2-to-c').slice(0, 3), [250, 161.2]], hw: 3.5 },
    { line: [[225, 98], [219.5, 110], [211, 113.6], [205.5, 116.3]], hw: 2.5 },
  ],
  B4: [
    { line: line('b4-hall'), hw: 3.5 }, { line: [[187, 37.5], [193.4, 54.1]], hw: 5 }, // (wider round the opening in its floor)
    { line: [[161, -3.1], [171, 3]], hw: 3 }, { ring: ring('b4-oval') }, { line: line('b4-w'), hw: 2.5 }, { line: line('b4-e'), hw: 2 }, { line: line('b4-se'), hw: 2 },
    { line: [[198.4, 72], [202.6, 84], [206, 92]], hw: 2.6 }, // (by the head of a platform's stair)
    // (and room to turn at the head of each of the others)
    ...[[[165.2, 6.5], [164.8, 2]], [[168.6, 22.8], [168.1, 19.5]], [[198.8, 112.5], [196.8, 108.8]], [[181, 3.9], [180.4, 0.5]], [[186.5, 25.3], [185.8, 21.9]], [[218.4, 119.3], [216.6, 115]]].map((P) => ({ line: P, hw: 2.1 })),
    { line: [[165.6, 1], [171, 3]], hw: 2.4 }, { line: [[169.2, 19.5], [180, 19.5]], hw: 2.2 }, { line: [[173, 2.2], [180, 0.8]], hw: 2.2 }, { line: [[181, 21.8], [185.4, 22]], hw: 2.2 }, { line: [[218.4, 115.8], [214.6, 108]], hw: 2.2 },
  ],
};
// the landings as deep as the arcade, between an exit's stair and the one on down: the planner joins the exits to them
export const landings = [
  [[157.1, -38.6], [157.1, -35.6]], [[178.2, -38.3], [181.2, -38.3]], [[175.4, -235], [175.6, -225]], [[189.6, 15.5], [189.9, 21.5], [196.5, 21.5]],
  [[184.6, 124.6], [182.4, 121]], [[184.6, 124.6], [190.5, 131.5]], [[264, 177.6], [272, 178.4]], [[264, 177.6], [250, 190]],
];
// ---- the stairs between them. from: the upper floor, to: the lower; m: the first step at its foot, on the lower; at: where it heads
export const stairs = [
  { from: 'B1', to: 'B2', m: [157.4, -20.5], at: [157.1, -36] }, { from: 'B1', to: 'B2', m: [176.9, -21.5], at: [178.1, -37] }, { from: 'B1', to: 'B2', m: [174.7, -209], at: [175.6, -223] }, { from: 'B1', to: 'B2', m: [189.6, -2.2], at: [189.6, 13] },
  { from: 'B1', to: 'H', m: [203, 117.5], at: [186.5, 124.2] }, { from: 'B1', to: 'H', m: [252.5, 164], at: [264, 177.2] },
  { from: 'B2', to: 'H', m: [194, 54.5], at: [191.4, 47] }, { from: 'B2', to: 'H', m: [218.4, 95.5], at: [216.5, 89] },
  { from: 'B2', to: 'B4', m: [176.5, 6], at: [184.3, 27] }, { from: 'H', to: 'B4', m: [199.6, 69.8], at: [204.4, 82.2] }, { from: 'H', to: 'B4', m: [213.4, 107.4], at: [209.6, 96.7] },
];
// from the two islands up to B4: which island (0: 5 and 6, 1: 3 and 4), where its foot is, and which way it goes up (1: south)
const NORTH = ['B1', 'B2', 'B3', 'B4'], SOUTH = ['B6', 'C1', 'C2', 'C3']; // (the exits each is for)
export const rises5 = [
  { on: 0, p: [166.5, 14], way: -1, exits: NORTH }, { on: 0, p: [171.5, 30], way: -1, exits: NORTH }, { on: 0, p: [183.5, 73.6], way: 1, exits: SOUTH }, { on: 0, p: [203.1, 118.8], way: -1, exits: SOUTH },
  { on: 1, p: [182.4, 11.5], way: -1, exits: NORTH }, { on: 1, p: [187.6, 33], way: -1, exits: NORTH }, { on: 1, p: [203.6, 78], way: 1, exits: SOUTH }, { on: 1, p: [222.5, 126], way: -1, exits: SOUTH },
];
// and from the Hanzomon line's island down to it: the top step, and which way it lies from its foot (-1: west)
export const pit = { x: 150.5, way: -1 };

// ---- the ticket gates, and the fences beside them
export const barriers5 = [
  { at: 'B2', P: [[173.2, 6.1], [180.6, 3.8]], ...by('miyamasuzaka') },
  { at: 'H', P: [[209.5, 84.6], [210.2, 86.5]] }, { at: 'H', P: [[210.2, 86.5], [212.4, 92.6]], ...by('hikarie-1') }, { at: 'H', P: [[212.4, 92.6], [214.1, 97.4]] },
  { at: 'H', P: [[208.9, 107.1], [215.7, 104.7]], ...by('hikarie-2') },
];
export const lifts5 = [{ no: '20a', at: [183, -118.6], t: [1, 0] }];
