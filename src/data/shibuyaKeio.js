// KEIO'S STATION IN MARK CITY, AND THE WAYS FROM IT, in the surveyed square's metres (x east, z south of its anchor). The
// Inokashira line ends on the second floor of Shibuya Mark City: an island between its two tracks and a narrow platform for
// those getting off, on the far side of track 1. Where things are comes from OpenStreetMap (ODbL): the tracks, the
// platforms, the three gates and which floor each is on, the passages; how high the floors are, from the survey's own
// blocks (the bridge over the street, the deck to the station's west side). Same form as shibuyaJr.js, whose plan it joins.
//   1F  the West gate, out to the street that runs through under the building
//   2F  the platforms and the Central gate; the bridge over the bus street, the deck on to the JR station's west side
//   3F  a landing over the platform, and one by the bridge
//   4F  the Avenue gate, and the avenue all through the building, out to the top of Dogenzaka
export const RAIL = 21.4;            // the rails' heads: level through the station
// (and west of it up to the tunnel's mouth, one and a half in a hundred)
export const railY = (x) => RAIL + 1.75 * Math.max(0, Math.min(1, (-222 - x) / 123));
// how the tracks lie: x → z, the middle of the two, and how far from it a train may be
const WAY = [[-345, 187.3], [-300, 172.2], [-246, 153.5], [-212, 143.4], [-180, 132.6], [-148, 119.1], [-124, 107.6], [-108, 99.7]];
export const KEIO = { from: -345, to: -107 };
// its two tracks, from the buffers westwards into the hill
export const TRACKS = [
  [[-118.1, 92.9], [-141.3, 107.1], [-173.3, 124.3], [-209.6, 138.5], [-246.5, 152], [-273.8, 161.1], [-310.3, 173.1], [-346.8, 185.1]],
  [[-109.8, 112.2], [-145.8, 126.1], [-181.7, 138.9], [-216.9, 148.6], [-245, 155.8], [-250.9, 157.8], [-286.7, 170.1], [-322.4, 182.4], [-347, 190.6]],
];
export function onKeio(x, z, m = 0) { // is (x, z) by the line where it runs through the building, or within m of it?
  if (x < KEIO.from - m || x > KEIO.to + m) return false;
  let i = 1; while (i < WAY.length - 1 && WAY[i][0] < x) i++;
  const a = WAY[i - 1], b = WAY[i], f = (x - a[0]) / (b[0] - a[0]); return Math.abs(z - a[1] - (b[1] - a[1]) * f) < (x > -246 ? 14 : 7) + m;
}

// k: the island, tracks 1 and 2; c: getting off only, track 1. From the buffers westwards: [x, z, half]
export const ISLES = {
  k: { from: 0, to: 118, rail: RAIL, thick: 0.7, top: 27.4, roof: false, own: true, open: ['from'], tracks: ['1', '2'], line: [[-113.96, 102.62, 8.9], [-116, 103.62, 8.69], [-124, 107.57, 7.88], [-132, 111.52, 7.08], [-140, 115.38, 6.36], [-148, 119.06, 5.81], [-156, 122.62, 5.16], [-164, 126.17, 4.5], [-172, 129.65, 3.91], [-180, 132.64, 3.78], [-188, 135.43, 3.46], [-196, 138.09, 3.03], [-204, 140.75, 2.59], [-212, 143.37, 2.19], [-220, 145.9, 1.83]] },
  c: { from: 0, to: 115, rail: RAIL, thick: 0.7, top: 27.4, roof: false, own: true, open: ['from'], quiet: true, room: 1.72, tracks: ['1'], line: [[-108.7, 115.05, 1.5], [-128, 122.46, 1.5], [-146.9, 129.71, 1.5], [-166, 136.5, 1.5], [-182.6, 142.36, 1.5], [-200, 147.15, 1.5], [-218.6, 152.26, 1.5]] },
};
// THE WAY THEY RUN IN: a room of its own from the buffers to the tunnel, as pairs of points on its two sides (north, south)
const run = (P) => { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return (f, o) => { const s = f * S.at(-1); let i = 1; while (i < P.length - 1 && S[i] < s) i++; const a = P[i - 1], b = P[i], l = S[i] - S[i - 1], u = (s - S[i - 1]) / l; return [a[0] + (b[0] - a[0]) * u + ((b[1] - a[1]) / l) * o, a[1] + (b[1] - a[1]) * u - ((b[0] - a[0]) / l) * o]; }; };
const HALL = -219; // (west of here only the tracks)
export function shell() {
  const split = (P) => { const i = P.findIndex((p) => p[0] < HALL), a = P[i - 1], b = P[i], f = (HALL - a[0]) / (b[0] - a[0]), m = [HALL, a[1] + (b[1] - a[1]) * f]; return [[...P.slice(0, i), m], [m, ...P.slice(i)]]; };
  const [n0, n1] = split(TRACKS[0]).map(run), s0 = run(ISLES.c.line.map((p) => p.slice(0, 2))), s1 = run(split(TRACKS[1])[1]), out = [];
  for (let k = 0; k <= 28; k++) out.push({ n: n0(k / 28, -1.9), s: s0(k / 28, 1.62), hall: true, y: RAIL });
  for (let k = 0; k <= 30; k++) { const n = n1(k / 30, -1.9), s = s1(k / 30, 1.9); out.push({ n, s, hall: false, y: railY((n[0] + s[0]) / 2) }); }
  return out;
}
export const TOP = 27.4;
export const ROOMS = (() => { const S = shell(), out = []; for (let k = 28; k + 2 < S.length; k += 3) { const a = S[k], b = S[Math.min(S.length - 1, k + 3)]; out.push({ ring: [a.n, b.n, b.s, a.s], y0: a.y - 1.25, y1: TOP + b.y - RAIL + 0.1 }); } return out; })();
// is ground this high at (x, z), or within m of it, in the way of the tracks? (under the houses at the foot of the hill)
export const inWay = (x, z, y, m = 0) => x < HALL + m && x > KEIO.from - m && y > railY(x) - 1.5 && y < TOP + railY(x) - RAIL + 0.3 && ROOMS.some(({ ring: R }) => { let p = 0, n = 0; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / l; if (d > -m) p++; if (d < m) n++; } return p === 4 || n === 4; });
export const LEVEL = { f2: 22.5, k1: 15.7, f3: 28, f4: 33.45 };
export const CEIL = { f2: 26, k1: 20.05, f3: 32.4, f4: 37 };

const S = 'stair', X = 'esc';
export const FLIGHTS = [
  { id: 'k-west', isle: 'k', hall: 'kwest', at: [87.9, 76.4], lanes: [[-0.75, 0.55, X], [0.75, 0.75, S]] },
  { id: 'k-avenue', isle: 'k', hall: 'av3', at: [19.6, 29.6], lanes: [[-1.7, 0.55, X], [-0.4, 0.55, X], [1.3, 0.95, S]], to: ['アベニュー口', 'Avenue Gate'] },
];
export const HALLS = [
  // between the buffers and the gate
  { id: 'kconc', level: 'f2', paid: true, ring: [[-118.4, 92.31], [-109.5, 88.2], [-97, 82.6], [-80, 75], [-68.2, 69.2], [-64.6, 79.2], [-78, 85.5], [-96, 98], [-103.5, 107], [-108.14, 116.45]] },
  { id: 'mc2', level: 'f2', ring: [[-68.2, 69.2], [-60.24, 67.7], [-59.76, 70.9], [-44, 73.2], [-43.2, 81.2], [-64.6, 79.2]] },
  { id: 'mcBridge', level: 'f2', ring: [[-44, 73.2], [-16, 70.4], [-1, 68.8], [4, 73.8], [3.4, 80], [2.6, 84.2], [-1.6, 89.6], [-9, 90.75], [-20.6, 92.5], [-43.2, 81.2]] },
  { id: 'nishi', level: 'f2', top: 25.5, ring: [[-1.6, 89.6], [-0.2, 101.5], [2.6, 104], [2.8, 117], [14, 120], [15.5, 122.4], [30, 122.4], [46.5, 116.8], [47.7, 122.3], [42, 125.6], [30, 128.6], [12, 128.6], [-1.5, 126], [-4.4, 121], [-6, 115], [-7, 102], [-9, 90.75]] },
  { id: 'w2', level: 'f2', ring: [[46.5, 116.8], [47, 112], [58.03, 111.1], [58.75, 117.95], [50.77, 117.95], [49.45, 122.5], [47.7, 122.3]] },
  // under the platform, to the street through the building
  { id: 'kwest', level: 'k1', paid: true, ring: [[-186, 139.5], [-189, 131], [-181, 128.3], [-178, 136.7]] },
  { id: 'kwestOut', level: 'k1', ring: [[-181, 128.3], [-168.55, 128.3], [-165.4, 135.49], [-178, 136.7]] },
  { id: 'av3', level: 'f3', paid: true, ring: [[-141.2, 113.7], [-151.65, 118.68], [-147.85, 126.78], [-137.4, 121.8]] },
  { id: 'mc3', level: 'f3', ring: [[-73.3, 88.7], [-70.5, 86.5], [-47, 86.5], [-45.5, 91], [-56, 99], [-70.3, 96.1]] },
  { id: 'avenueIn', level: 'f4', paid: true, ring: [[-138.88, 115.06], [-131.6, 111.65], [-128.4, 118.43], [-135.69, 121.84]] },
  { id: 'avenue', level: 'f4', ring: [[-83.7, 92.3], [-104, 100.4], [-124, 108.3], [-131.6, 111.65], [-128.4, 118.43], [-135.69, 121.84], [-146.5, 127.6], [-160, 133.6], [-200, 148.5], [-240, 162.5], [-270, 173.5], [-286, 183], [-287, 211.5], [-282.2, 211.5], [-279.5, 190.5], [-267, 182.5], [-238, 171.5], [-198, 157.5], [-158, 142.6], [-145, 136.6], [-122, 121.5], [-102, 109.8], [-80.3, 100.7]] },
];
export const GATES = [
  { id: 'kcentral', level: 'f2', a: [-68.2, 69.2], b: [-64.6, 79.2], n: 9, jp: '京王 中央口', en: 'Keio Central Gate' },
  { id: 'kwest', level: 'k1', a: [-181, 128.3], b: [-178, 136.7], n: 5, jp: '京王 西口', en: 'Keio West Gate' },
  { id: 'avenue', level: 'f4', a: [-131.6, 111.65], b: [-128.4, 118.43], n: 5, jp: 'アベニュー口', en: 'Keio Avenue Gate' },
];
// the edges where one hall runs on into the next
export const JOINS = [
  { level: 'f2', a: [-44, 73.2], b: [-43.2, 81.2] }, { level: 'f2', a: [-1.6, 89.6], b: [-9, 90.75] }, { level: 'f2', a: [46.5, 116.8], b: [47.7, 122.3] },
];
export const MOUTHS = [
  { id: 'keiowest', level: 'k1', a: [-168.55, 128.3], b: [-165.4, 135.49], jp: '京王 西口', en: 'Keio West Exit', line: true, bore: true },
  { id: 'dogenzakaue', level: 'f4', a: [-287, 211.5], b: [-282.2, 211.5], jp: '道玄坂上', en: 'Dogenzaka-ue', line: true },
];
export const DOWN = [
  { id: 'mc-street', hall: 'mc2', a: [-60, 69.3], b: [-46.9, 67.3], hw: 1.5, inside: true, front: 3.4, top: ['京王井の頭線', 'Keio Inokashira Line'], foot: ['京王井の頭線', 'Keio Inokashira Line'], line: 'keio' },
  { id: 'mc-3-2', hall: 'mc3', to: 'f2', a: [-57, 86.5], b: [-57, 76.3], hw: 1.7, inside: true, top: ['京王 中央口', 'Keio Central Gate'], foot: ['アベニュー 4F', 'Avenue 4F'] },
  { id: 'av-4-3', hall: 'avenue', to: 'f3', a: [-82, 96.5], b: [-71.8, 92.4], hw: 2.2, inside: true, top: ['JR線・京王 中央口', 'JR / Keio Central'], foot: ['アベニュー 4F', 'Avenue 4F'] },
  { id: 'av-gate', hall: 'avenueIn', to: 'f3', a: [-136.96, 119.13], b: [-146.19, 123.47], hw: 1.4, inside: true, top: ['1・2 井の頭線', 'Inokashira Line'], foot: ['アベニュー口', 'Avenue Gate'] },
  { id: 'west-2-1', hall: 'w2', to: 'ground', a: [50.0, 120.6], b: [63.5, 124.5], hw: 1.4, inside: true, top: ['JR線 南改札', 'JR South Gate'], foot: ['京王・マークシティ', 'Keio / Mark City'] },
];
