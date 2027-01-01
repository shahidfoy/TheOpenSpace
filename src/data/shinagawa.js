// SHINAGAWA STATION, Tokyo: where its parts are, in metres east and north of its point. The lines of the free passage
// ("Rainbow Road"), the platforms and the East Building are OpenStreetMap's (ODbL, read 31 December 2026); how it looks
// is after photographs on Wikimedia Commons of 2017 to 2023 (render/osm/shinagawaStation.js). Plain data and sums, shared with
// the tile worker (osmWorker.js) and the tests.
export const AT = { lat: 35.6285, lon: 139.7388 };
// the railway's own ground: what the map has standing in here is platform roofs and the outline of a building site, and
// each of them came out as a block of shops. The station is drawn instead
export const YARD = [[-106, -175], [-112, -60], [-108, 30], [-98, 70], [-96, 420], [70, 420], [132, 262], [128, 95], [134, -20], [96, -175]];
export function inOutline(P, e, n) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > n) !== (P[j][1] > n) && e < ((P[j][0] - P[i][0]) * (n - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
}

// THE WAY THROUGH, from the Takanawa side (s = 0) to the Konan side. o: metres to the south of it
const LINE = [[-101, 29.5], [67, 58], [240, 51]], TURN = 9;
const LEN = [0, 1].map((i) => Math.hypot(LINE[i + 1][0] - LINE[i][0], LINE[i + 1][1] - LINE[i][1]));
const DIR = [0, 1].map((i) => [(LINE[i + 1][0] - LINE[i][0]) / LEN[i], (LINE[i + 1][1] - LINE[i][1]) / LEN[i]]);
export const BEND = LEN[0], END = LEN[0] + LEN[1];
export function at(s, o = 0) { // → [east, north]
  const k = s < BEND ? 0 : 1, d = DIR[k], t = Math.max(0, Math.min(1, (s - BEND + TURN) / (2 * TURN))), b = s - (k ? BEND : 0);
  const x = DIR[0][0] + (DIR[1][0] - DIR[0][0]) * t, y = DIR[0][1] + (DIR[1][1] - DIR[0][1]) * t, l = Math.hypot(x, y);
  return [LINE[k][0] + d[0] * b + (y / l) * o, LINE[k][1] + d[1] * b - (x / l) * o];
}
export const along = (s) => DIR[s < BEND ? 0 : 1];
// how far along it is a point this far east, o metres south of it
export function sAt(e, o = 0) { let a = 0, b = END; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (at(m, o)[0] < e) a = m; else b = m; } return (a + b) / 2; }

// ITS FLOOR (metres above the sea). The ground falls 12 m from Takanawa to Konan, and the tracks with it: level with the
// street on the west, four steps past the Keikyu line's viaduct, then down 3 in 100, too little to notice
export const WEST = 15.45, HIGH = 16.05, LOW = 11.3, STEPS = [55, 56.5], SLOPE = [84, 240];
export function floorY(s) {
  if (s < STEPS[0]) return WEST;
  if (s < STEPS[1]) return WEST + (HIGH - WEST) * (Math.floor((s - STEPS[0]) / 0.375) + 1) / 4;
  const t = Math.max(0, Math.min(1, (s - SLOPE[0]) / (SLOPE[1] - SLOPE[0])));
  return HIGH + (LOW - HIGH) * t;
}
export const THICK = 0.6;
export const HALF = 8;                       // the passage: o from -8 to 8
export const HALL = { from: 62, to: 262, o: 32 }; // the railway's hall south of it, inside the gates
export const HEAD = 6.2;                     // from the floor to where the vault springs
export const EAST = { from: sAt(169), to: sAt(203) }; // the East Building's podium, over the passage
export const DECK = { to: sAt(217), half: 24 };
// the East Building itself is the map's: it starts up here, over the podium
export const TOWER = { at: [184, 55], up: 21.5 };

// THE ISLANDS: the two tracks beside each, by where they pass (east, at 18 m north), and how far they go (north, from and to)
export const ISLES = [
  { no: '1 2', w: -40, e: -27, n: [-120, 78], jp: '山手線', en: 'Yamanote Line', col: '#80c241' },
  { no: '3 4', w: -27, e: -11, n: [-110, 104], jp: '山手線・京浜東北線', en: 'Yamanote / Keihin-Tohoku Line', col: '#00b2e5' },
  { no: '5 6', w: -7, e: 5, n: [-78, 150], jp: '京浜東北線・東海道線', en: 'Keihin-Tohoku / Tokaido Line', col: '#00b2e5' },
  { no: '7 8', w: 9, e: 20, n: [-78, 150], jp: '東海道線・上野東京ライン', en: 'Tokaido / Ueno-Tokyo Line', col: '#f68b1e' },
  { no: '9 10', w: 24, e: 43, n: [-78, 145], jp: '常磐線', en: 'Joban Line', col: '#00b261' },
  { no: '11 12', w: 48, e: 62, n: [-86, 200], jp: '東海道線', en: 'Tokaido Line', col: '#f68b1e' },
  { no: '13 14', w: 67, e: 80, n: [-54, 200], jp: '横須賀線・総武快速線', en: 'Yokosuka / Sobu Line', col: '#007ac0' },
  { no: '21 22', w: 102, e: 112, n: [-56, 250], jp: '東海道新幹線', en: 'Tokaido Shinkansen', col: '#1b4aa5' },
  { no: '23 24', w: 116, e: 128, n: [-58, 260], jp: '東海道新幹線', en: 'Tokaido Shinkansen', col: '#1b4aa5' },
];
// the drinks and snack machines: [metres along, which wall (-1 north, 1 the hall's south), kind]
export const MACHINES = [[69, -1, 'drinks'], [70.3, -1, 'drinks'], [71.6, -1, 'snacks'], [149.4, -1, 'drinks'], [150.7, -1, 'drinks'], [229, -1, 'drinks'], [230.3, -1, 'snacks']];

// is (east, north) under the concourse? → the height of its underside there, or Infinity (the overhead wires keep below it: railways.js)
export function soffit(e, n) {
  if (e < -50 || e > 170 || n > 75 || n < -5) return Infinity;
  const s = sAt(e), [x, y] = at(s), d = along(s), o = (e - x) * d[1] - (n - y) * d[0], q = s + (e - x) * d[0] + (n - y) * d[1];
  return o > -HALF - 1 && o < HALL.o + 1 && q > 55 ? floorY(q) - THICK : Infinity;
}
export const SHINAGAWA = { id: 'shinagawa', name: 'Shinagawa Station', ...AT, clear: 0, within: YARD, raise: TOWER, foot: 0, heading: 0, far: 2500, flood: 0xffffff, lit: 0, drawn: true };
