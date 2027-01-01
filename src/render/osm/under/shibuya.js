// SHIBUYA'S OWN STATION, storey by storey, where the other stations' passages are planned by rule (plan.js). From the plan in
// data/shibuyaUnder.js: what is laid under the scramble so far. That is the arcade under Dogenzaka and the scramble (B1, whose floor and
// ways up are still the planner's to join, along the real passages), the long passage under it (B2) with its ticket gates, and the
// whole island of the Hanzomon and Den-en-toshi lines (B3). East of Miyamasuzaka the passages are the planner's still.
//
// All in the zone's own metres (x east, z south); railways.js turns it into a tile's. Pure sums: test/shibuyaUnder.test.js.
import { ROOMS, GATES, LEVELS } from '../../../data/shibuyaUnder.js';

export const STREET = 15.05;                  // the scramble's height in the survey (m over the sea)
export const RISE = 0.56;                     // a stair's slope (concourse.js)
const room = (id) => ROOMS.find((R) => R.id === id), gate = (id) => GATES.find((G) => G.id === id);

// the part of the map whose own passages this takes the place of
export const PRECINCT = [-200, -62, 149, 64];
export const within = (x, z, m = 0) => x > PRECINCT[0] - m && x < PRECINCT[2] + m && z > PRECINCT[1] - m && z < PRECINCT[3] + m;

// ---- B1: the passages the planner joins the ways up to, and the real floors laid over them
const B1 = ['dogenzaka', 'to-109', 'foot-a1', 'to-a5', 'foot-a6', 'to-a6c', 'shibuchika-n', 'shibuchika-e', 'shibuchika-w', 'shibuchika-s'].map(room);
export const walks = B1.map((R) => R.line || [[-77.6, -2.4], [-60, -4], [-42, -3.6], [-23.5, -1]]);
export const upper = B1.map(({ line, hw, ring }) => (ring ? { ring } : { line, hw })).concat({ line: [[33.8, 9], [32.6, 29]], hw: 4.4 }); // (and room to walk by on either side of the stair in the arcade's east arm)

// the arcade itself, Shibuchika, a loop of four passages with shops along them: its outline (convex), for its own look (arcadeLook.js)
export const ARCADE = [[-24, -7.8], [42.5, -1.7], [40, 46], [-33.4, 38]];

// ---- B2: the hall before the Dogenzaka gate, the way past the gates on the south side, and the long passage to Miyamasuzaka. North of
// the way past lies what is behind the gates
export const lower = [
  { ring: room('b2-west').ring },
  { line: [[-60, -4.4], [-41.9, -4.8], [-19.8, -1.7], [-4, 0.4]], hw: 2.6 },
  { line: [[-60, 0.6], [-41.7, 1.6], [-25.1, 4], [4.9, 7.6], [33.8, 9.6], [46, 9.4], [69, 9], [80, 6]], hw: 2.8 },
  { line: [[-19.8, -1.7], [-17, 5]], hw: 3.2 }, { line: [[-5.4, 0.4], [-5.4, 6.4]], hw: 3 }, // (one hall, from side to side, between the two gates)
  { line: [[3.4, 1.1], [43.1, 4.1], [69, 4.6]], hw: 3.5 },
  { line: [[69, 6], [92, 3.4], [139.5, -1.6]], hw: 4 },
  { line: room('miyamasuzaka').line, hw: 5.5 },
  { line: room('b2-to-b2').line.slice(0, 2), hw: 2 },
  { line: [[188, -6.4], [190.1, -4]], hw: 3.5 },
  { line: [...room('b2-to-b7').line, [109.8, 21.2]], hw: 2.8 },
];

// ---- the stairs. m: the first step at its foot; to: where it heads; both on the lower floor's plan
// from the long passage up to the arcade. (The plan has a fifth, beside the Hachiko gate: laid where the plans put it, it would come down behind the gates)
export const between = [
  { m: [-66, 0], to: [-76, 0] }, { m: [-38, 3], to: [-24.5, 3.4] }, { m: [-9, 0.6], to: [4, -1.6] }, { m: [34, 10.4], to: [33.4, 20] },
  // (and where the planner's passages begin: up to the foot of the stair from exit B4)
  { m: [189.6, -2.2], to: [192.3, 7], join: true },
];
// from the platform up to it: where along it (zone x) its foot is, which way it goes up, and where its top bends to (z), if not straight on
export const rises = [{ x: -22.4, way: -1, to: [-41.1, -4.2] }, { x: 22.6, way: -1 }, { x: 49.2, way: 1 }, { x: 160, way: 1 }, { x: 194, way: -1 }];

// ---- the ticket gates, and the fences from them to the walls: behind them is behind the gates
const by = (id) => ({ name: gate(id).name, en: gate(id).en });
export const barriers = [
  { P: [[-34.2, -7.8], [-34.2, -3.9]] }, { P: [[-34.6, -1.1], [-44, -1.3]] }, { P: [[-44, -1.3], [-44, -7.9]], ...by('dogenzaka') },
  { P: [[2.6, -3.4], [2.6, 4.7], [27.6, 6.5]] }, { P: [[27.6, 6.5], [40, 6.9]], ...by('hachiko') }, { P: [[40, 6.9], [67, 6.9], [67, 0.2]] },
  { P: [[160.4, -9.6], [160.4, -1.6]], ...by('miyamasuzaka') }, { P: [[160.4, -1.6], [176, -1.6]] }, { P: [[176, -1.6], [183.4, -2.4]], ...by('miyamasuzaka-e') }, { P: [[183.4, -2.4], [187.6, -3.4], [186, -12.8]] },
];

// ---- the island. Its two tracks, from the map: 2 (north, for Suitengumae) and 1 (south, for Futako-Tamagawa)
export const TRACKS = [
  [[-53.6, -6.5], [-22.1, -6.5], [-7.7, -5.7], [21.2, -4.2], [50.1, -2.6], [77.6, -2.3], [91.3, -2.1], [120.6, -4.6], [150.5, -7.4], [181, -11.3], [211.7, -15.9]],
  [[-48.1, 7.2], [-22.1, 7.6], [9.5, 9.3], [41.2, 11], [56.6, 11.3], [86.7, 10.6], [101.2, 9.7], [129.2, 6.3], [158.8, 1.4], [189.7, -5], [212.9, -9.9]],
];
export const PLATFORM = [-22.4, 196.5], LEVEL_FROM = [-34, 206]; // (zone x: from end to end; and where its tracks run level)
export const RAIL = STREET - LEVELS.B3 - 1.1;
export const FLOOR = { B2: STREET - LEVELS.B2 };
const off = (P, x, z) => { let b = Infinity; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); b = Math.min(b, Math.hypot(ax + ex * f - x, az + ez * f - z)); } return b; };
// which of the two a track is, from its points [x, z] in the zone (0, 1), or -1. (One that crosses them comes near for a few metres only;
// and the map has each in several pieces, some of them no more than two points)
export function trackOf(pts) {
  const on = pts.filter(([x]) => x > PLATFORM[0] - 8 && x < PLATFORM[1] + 8); if (on.length < 2) return -1;
  const a = on[0], b = on[on.length - 1]; if (Math.abs(b[0] - a[0]) < 2 * Math.abs(b[1] - a[1])) return -1;
  return TRACKS.findIndex((P) => on.filter(([x, z]) => off(P, x, z) < 1.6).length > on.length * 0.8);
}

// where the trains' doors stand along each of them, ten cars of four, five metres apart: metres along TRACKS to the first; then, from the n-th on, how
// much further (a car stands straight across a joint of the map's track)
const DOORS = [[40.8, [28, 0.25], [32, 1.85]], [35.27, [32, 1.97]]];
export const doorways = (k) => Array.from({ length: 40 }, (_, i) => {
  const [first, ...more] = DOORS[k], T = TRACKS[k]; let s = first + i * 5 + more.reduce((a, [n, d]) => (i >= n ? d : a), 0);
  for (let j = 1; ; j++) { const [a, b] = [T[j - 1], T[j]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || j === T.length - 1) return [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l]; s -= l; }
});

// whose trains stop there, as the signs have it: track 2, then track 1
export const LINES = [{ colour: '#8f76d6', ref: 'Z', name: '半蔵門線', en: 'Hanzomon Line', to: ['押上'], named: true }, { colour: '#1aa260', ref: 'DT', name: '田園都市線', en: 'Den-en-toshi Line', to: ['中央林間'], named: true }];

// ---- straight from the street down to B2
// (B7 is mapped at [97.4, 32.9]: the survey has a kiosk right before it there, so it opens five metres on, on the free pavement)
export const deep = [{ no: 'B7', m: [102.7, 28.6], to: [118.4, 17.6] }];
// what the signs say of the ways out past the edge between the map's two tiles, which cannot see one another's: from the west tile, from the east
export const beyond = [{ at: [147.4, -2.2], exit: ['B1', 'B2', 'B3', 'B4'] }, { at: [150.6, -2.5], exit: ['A1', 'A5a', 'A8', 'B7'] }];
export const lifts = [{ no: '21', at: [110.4, 20.2], t: [0.55, -0.83] }];
