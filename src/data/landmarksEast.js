// Landmarks of Asia, Africa, the Middle East and Oceania (the fields are explained in landmarks.js).
// Models: blender/build_landmarks_east.py → public/models/landmarks_east.glb
// Points and headings: measured on the buildings' own footprints in OpenStreetMap.
import { GREAT_WALL } from './greatWall.js';
import { SHINAGAWA } from './shinagawa.js';

const kit = 'landmarks_east.glb';
// a pyramid's solid steps: the climb up it, ledge by ledge
const steps = (base, h, n, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const w = base * (1 - i / n); return [x, y, w, w, (h * (i + 1)) / n]; });

export const LANDMARKS_EAST = [
  SHINAGAWA,
  // Giza: the three great pyramids with their queens', the rows of tombs round them, and the Sphinx
  { id: 'khufu', name: 'Great Pyramid of Giza', lat: 29.979173, lon: 31.134215, clear: 130, bare: true, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(230, 138, 23), ...steps(47, 24, 6, 192.3, -34), ...steps(47, 21, 6, 192.3, -92.5), ...steps(47, 21, 6, 192.3, -144)] },
  { id: 'khafre', name: 'Pyramid of Khafre', lat: 29.975989, lon: 31.130735, clear: 120, bare: true, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit, solid: steps(215, 143, 23) },
  { id: 'menkaure', name: 'Pyramid of Menkaure', lat: 29.972509, lon: 31.128262, clear: 60, bare: true, also: [[4, -98, 70]], heading: 0, far: 20000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(105, 62, 12), ...steps(38, 27, 6, 50, -98.4), ...steps(33, 16, 4, 4.1, -98.4), ...steps(33, 16, 4, -43.7, -97.7)] },
  { id: 'giza_tombs', name: 'Giza tombs', lat: 29.976, lon: 31.133, clear: 0, also: [[-150, 330, 480], [290, -60, 300], [400, 260, 210], [-310, -460, 100], [324, -388, 40], [-442, -305, 30]], drape: true, bare: true, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.25, kit },
  { id: 'sphinx', name: 'Great Sphinx', lat: 29.975283, lon: 31.13758, clear: 45, bare: true, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.6, kit,
    solid: [[-8, 0, 56, 15, 11], [-24, 0, 16, 23, 6], [29.5, 5.4, 19, 4.8, 4], [29.5, -5.4, 19, 4.8, 4], [12.5, 0, 6.5, 9, 20]] },
  { id: 'taj', name: 'Taj Mahal', lat: 27.175013, lon: 78.04209, clear: 75, also: [[-138, -1, 32], [140, -1, 32]], heading: 0, far: 12000, flood: 0xfff0d8, lit: 0.6, kit,
    solid: [[0, 0, 95, 95, 6.9], [0, 0, 57, 38, 31], [0, 0, 38, 57, 31], [0, 0, 15, 0, 48], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 47.3, y * 47.5, 3, 0, 40]), [-138.1, -1.2, 22, 55.7, 13.5], [140.2, -1.2, 22, 55.7, 13.5]] },
  { id: 'opera', name: 'Sydney Opera House', lat: -33.85698, lon: 151.215235, clear: 110, heading: 0, far: 15000, flood: 0xfff4e4, lit: 0.6, kit,
    solid: [...Array.from({ length: 12 }, (_, i) => [-23.4, -74.5 + i * 0.93, 88, 23 - i * 1.85, (11 * (i + 1)) / 12, -6, -13.4]), [-12, -20, 88, 84, 11, -6, -13.4], [-26, 42, 52, 56, 11, -6, -3], [38, 30, 42, 46, 11, -6, -24]] },
  { id: 'harbour', name: 'Sydney Harbour Bridge', lat: -33.852282, lon: 151.210675, clear: 0, also: [[-130.8, -251.4, 40], [130.8, 251.4, 40]], heading: 27.5, far: 20000, flood: 0xffe2b8, lit: 0.7, kit,
    solid: [-283, 283].flatMap((y) => [-1, 1].flatMap((s) => [[s * 17.5, y, 1.4, 25.7, 82], [s * 23.8, y, 4.4, 25.7, 82], [s * 21.4, y, 9.2, 25.7, 82, 19]])) },
  // (its foot is an outline of straight walls; the origin is the middle of the V between its point and its sail)
  { id: 'burjalarab', name: 'Burj Al Arab', lat: 25.141416, lon: 55.185188, clear: 14, also: [[35.1, -26.8, 14]], heading: 128, far: 30000, flood: 0xeaf4ff, lit: 0.55, kit,
    solid: [[0, 34, 72, 24, 200], [0, 10, 52, 24, 200], [0, -14, 30, 24, 200], [0, -37, 12, 24, 200], [0, 55, 60, 18, 5]] },
  // (the hotel's three towers and the ship across them; its mall and podium are landmarksSingapore.js's)
  { id: 'mbs', name: 'Marina Bay Sands', lat: 1.2835, lon: 103.8607, clear: 0, also: [[-1, 10, 14], [-57.5, -92, 14], [32, 116, 14], [8.3, 61, 14]], heading: 0, far: 30000, flood: 0xfff0dc, lit: 0.45, kit,
    solid: [[-57.5, -92.2, 30, 58, 193, -6, 34.6], [-1.1, 9.9, 30, 61, 193, -6, 24.8], [33, 106.5, 28, 58, 193, -6, 15.7]] },
  { id: 'merlion', name: 'Merlion', lat: 1.286784, lon: 103.854505, clear: 6,
    // (its quay, from the promenade out to the water, and the jetty beside it: along the shore as it is drawn)
    paved: [[-7.5, -54], [0.3, -47], [5.5, -35], [9.3, -30], [10.8, -27], [12.2, -18], [10, -14.1], [6, -10.1], [4.8, -8], [3.3, 11], [5.4, 20], [5, 21.4], [12.6, 23.4], [13, 20.7], [19.9, 17], [27, 13.1], [30, 16.4], [32.7, 20.2],
      [31.6, 22.5], [29.5, 24.6], [24.3, 26.9], [23, 27.7], [20.8, 30.8], [18.2, 32.9], [16.2, 32.9], [11, 30.4], [-2, 25.2], [-12, 22.4], [-19, 18.7], [-10.1, 17.9], [-5.3, -20.4], [-4.7, -30.5], [-7.1, -40.7]],
    heading: 280, far: 4000, flood: 0xfff4e0, lit: 0.8, kit, solid: [[0, 0, 3.2, 0, 8]] },
  { id: 'skytree', name: 'Tokyo Skytree', lat: 35.710045, lon: 139.810715, clear: 14, heading: -6.7, far: 40000, flood: 0xbfe0ff, lit: 0.6, kit, solid: [[0, 0, 22, 0, 350]] },
  { id: 'taipei101', name: 'Taipei 101', lat: 25.033666, lon: 121.56481, clear: 30, heading: 1.2, far: 40000, flood: 0xd8fff0, lit: 0.45, kit, solid: [[0, 0, 54, 54, 112]] },
  { id: 'pearl', name: 'Oriental Pearl Tower', lat: 31.241893, lon: 121.495261, clear: 60, heading: -40, far: 30000, flood: 0xffc0dc, lit: 0.6, kit, solid: [[0, 0, 33, 0, 8], [0, 0, 13, 0, 120]] },
  { id: 'hagiasophia', name: 'Hagia Sophia', lat: 41.008527, lon: 28.980048, clear: 58, also: [[-23.4, 62, 8], [65.7, 4.5, 8], [-62.6, 1.3, 5], [-29.5, -68.6, 5], [-13.8, -85.4, 5], [-51.7, -70, 5], [-53.3, -30.7, 6], [-55.7, -57.1, 4], [-88.3, -22, 5], [-81.1, -54.3, 5], [-100.5, -38.3, 5]], heading: 32.9, far: 12000, flood: 0xffd2a0, lit: 0.6, kit,
    solid: [[0, 0, 77, 74, 17], [-48, 0, 19, 72, 9], [0, 0, 39.5, 45, 39], [-53.3, 39.4, 7.5, 7.5, 38], [-53.3, -32.9, 7.5, 7.5, 38], [52.7, 39.5, 7, 7, 37], [43.5, -33.1, 7.4, 7.4, 37], [-5.9, -85, 10.6, 0, 16], [11.9, -71.9, 11.8, 0, 16], [35.5, -76.2, 11.8, 0, 16], [-27.6, -54, 8.4, 0, 6], [-15.6, -77.7, 4.6, 0, 4.5], [-61.8, -67.2, 8, 0, 6.5], [-37.6, -90.8, 10, 10, 6], [-62.4, -87.9, 13, 9.8, 5.8]] },
  { id: 'bluemosque', name: 'Blue Mosque', lat: 41.0052525, lon: 28.9768845, clear: 52, also: [[-19.5, 17.2, 62], [52.5, 16.8, 5]], heading: 132.6, far: 12000, flood: 0xffe6c4, lit: 0.6, kit,
    solid: [[0, 1, 66, 58, 8], [0, 0, 53.5, 53.5, 21], [0, 0, 32, 32, 32], [-28, -56, 8, 54, 10], [28, -56, 8, 54, 10], [-19, -79, 28, 8, 10], [19, -79, 28, 8, 10], [-54.5, 32.5, 11, 21, 8.5], [-44, 25, 10, 10, 8.5]] },
  // (the hall stands on three round terraces the map leaves out; stairs climb them on the north and south)
  { id: 'heaven', name: 'Temple of Heaven', lat: 39.88225, lon: 116.406622, clear: 10, grounds: 48, heading: 0, far: 10000, flood: 0xffe0b0, lit: 0.6, kit,
    solid: [[0, 0, 44, 0, 2], [0, 0, 39, 0, 4], [0, 0, 33.5, 0, 6], [0, 0, 13.8, 0, 32],
      ...[44, 39, 33.5].flatMap((r, i) => [-1, 1].flatMap((s) => [1.67, 1.33, 1, 0.67, 0.33].map((h, j) => [0, s * (r + 0.5 + j * 0.55), 8, 0.7, i * 2 + h])))] },
  { id: 'forbidden', name: 'Forbidden City', lat: 39.915895, lon: 116.390814, clear: 54, also: [[-2, 60, 14], [-38, 58, 5], [30, 60, 5], [-4, 125, 44], [2, -75, 16], [49, -41, 8], [-51, -44, 8]], heading: -1.8, far: 12000, flood: 0xffe0b0, lit: 0.6, kit,
    solid: [[0, -2, 133, 82, 2.9], [0, -2, 122, 72, 5.8], [0, -2, 104, 66, 8.7], [0, -40, 88, 74, 2.9], [0, -40, 77, 60, 5.8], [0, -40, 66, 40, 8.7],
      [0, 60, 70, 62, 2.9], [0, 60, 58, 62, 5.8], [0, 60, 44, 66, 8.7], [0, 112, 133, 80, 2.9], [0, 112, 118, 70, 5.8], [0, 112, 108, 60, 8.7],
      [0, 0, 59, 31.5, 22], [0, 64.5, 20.6, 20.6, 18], [0, 123.4, 45, 20.5, 20],
      ...[[-58.5, -1], [141, 1]].flatMap(([y, d]) => Array.from({ length: 20 }, (_, i) => [0.6, y + d * (1.6 * i + 0.8), 26, 1.75, 8.7 - 0.435 * (i + 1)]))] },
  { id: 'torii', name: 'Itsukushima Torii', lat: 34.297296, lon: 132.318141, clear: 9, heading: -50, far: 8000, flood: 0xffc8a0, lit: 0.7, kit,
    solid: [-1, 1].flatMap((s) => [[s * 5.4, 0, 1.7, 0, 13], [s * 5.4, -4.3, 0.9, 0, 9], [s * 5.4, 4.3, 0.9, 0, 9]]) },
  { id: 'osaka', name: 'Osaka Castle', lat: 34.687373, lon: 135.525855, clear: 12, also: [[-8.1, -24.9, 5], [-1.2, -37.4, 5], [-23.5, -32, 5], [15.5, -47.7, 5]], heading: 5.2, far: 12000, flood: 0xfff0d4, lit: 0.65, kit,
    solid: [[0, 0, 36, 40, 14], [0, 0, 29.5, 33.5, 23], [0, 0, 16, 18, 45], [1.5, -28, 31.4, 20, 6], [-7, -42.1, 14.4, 10.2, 6],
      ...Array.from({ length: 14 }, (_, i) => [5.8, -37.6 - (9.6 * (14 - i)) / 28, 10.6, (9.6 * (14 - i)) / 14, ((i + 1) * 6) / 14])] }, // (its front stair)
  // (round, with an exit ramp of the Hanshin Expressway through its fifth to seventh floors)
  { id: 'ohashi', name: 'Ohashi Junction and Meguro Sky Garden, Tokyo', lat: 35.650988, lon: 139.687586, clear: 32, heading: 0, far: 3500, flood: 0xffe2b8, lit: 0.12, drawn: true },
  { id: 'gatetower', name: 'Gate Tower Building, Osaka', lat: 34.69805, lon: 135.48954, clear: 6, heading: 0, far: 3500, flood: 0xfff0dc, lit: 0.22, drawn: true },
  { id: 'nseoul', name: 'N Seoul Tower', lat: 37.551199, lon: 126.988221, clear: 3, heading: 0, far: 30000, flood: 0xbfdcff, lit: 0.6, kit, solid: [[0, 0, 12.8, 0, 7], [0, 0, 5, 0, 110]] },
  // (every arch can be walked through)
  { id: 'gateway', name: 'Gateway of India', lat: 18.921966, lon: 72.834565, clear: 27, heading: -38.5, far: 8000, flood: 0xffd8a0, lit: 0.65, kit,
    solid: [[-7.5, 0, 5.2, 21, 21], [7.5, 0, 5.2, 21, 21], [-15.8, 0, 11.2, 13.4, 17], [15.8, 0, 11.2, 13.4, 17], [0, 0, 9.8, 20, 22, 16.5]] },
  { id: 'indiagate', name: 'India Gate', lat: 28.612932, lon: 77.229493, clear: 15, heading: -88, far: 10000, flood: 0xffd8a0, lit: 0.65, kit,
    solid: [...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 9.2, y * 6.1, 9.3, 5.7, 32]), [0, 0, 28, 18, 38, 23.5]] },
  { id: 'rock', name: 'Dome of the Rock', lat: 31.778015, lon: 35.235296, clear: 72, heading: -8.5, far: 10000, flood: 0xffe2b0, lit: 0.6, kit, solid: [[0, 0, 24, 0, 13], [0, 0, 11.5, 0, 30]] },
  { id: 'arun', name: 'Wat Arun', lat: 13.743696, lon: 100.488902, clear: 34, heading: -18, far: 15000, flood: 0xffe2b0, lit: 0.65, kit,
    solid: [[0, 0, 55, 55, 4.5], [0, 0, 32, 32, 13], [0, 0, 25, 25, 21], [0, 0, 19, 19, 30], [0, 0, 13, 13, 60], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 20.4, y * 20.4, 7, 7, 22])] },
  { id: 'angkor', name: 'Angkor Wat', lat: 13.412452, lon: 103.866935, clear: 105, also: [[-114, 0, 8], [-157, 2, 12]], heading: 0, far: 15000, flood: 0xffe2b8, lit: 0.4, kit,
    solid: [[-13, 1, 217, 187, 4], [-157, 2, 37, 11, 2.6], [-157, 2, 17, 23, 2.6], [-131, 2, 22, 9, 2.4],
      ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [[-13 + x * 52.5, 1 + y * 88, 97, 0.7, 10], [-13 + x * 103, 1 + y * 45, 0.7, 82, 10], [-7.5 + x * 30.5, 2 + y * 48.5, 55, 4.2, 16.5], [-7.5 + x * 57.5, 2 + y * 26, 4.2, 46, 16.5], [-0.5 + x * 25.2, 0.7 + y * 25.2, 9, 9, 40], [-90 + x, 2 + y * 68, 14, 6, 10]]),
      [-7.5, 2, 122, 104, 10.5], [-0.5, 0.7, 66, 66, 14.7], [-0.5, 0.7, 62, 62, 18.8], [-0.5, 0.7, 58, 58, 23], [0, 0, 12, 12, 56]] },
  { id: 'hassan', name: 'Hassan II Mosque', lat: 33.608567, lon: -7.632742, clear: 30, also: [[-4.6, -63, 8], [-55.6, 6, 10], [58.2, -0.9, 10], [-9, -91.1, 5], [-5.8, -118.7, 5], [-60.8, -89.4, 5], [47.9, -85.7, 5], [141.9, -15, 5], [110.8, -40.8, 5], [120.4, -9, 10]], heading: 3.3, far: 25000, flood: 0xe6ffe8, lit: 0.55, kit,
    solid: [[0, 0, 200, 96, 23], [0, 0, 183, 82, 38], [-1, -63.2, 25, 25, 160, -6, 45],
      [-58.4, -67, 8.4, 25, 13.5], [53.7, -67, 9, 25, 13.5], [-30, -105, 63, 10, 13.5, -6, 28], [28.5, -104.5, 59, 10, 13.5, -6, -29.6], [-59, -90, 12, 20, 17], [54.5, -87, 12, 20, 17], [-1.5, -120, 20, 14, 17], [114.5, -3, 23, 86, 14.5], [126, -3, 40, 0, 14.5]] },
  // (the restored stretch, North 8th tower and all: 2.9 km)
  { id: 'greatwall', name: 'Great Wall at Badaling', lat: 40.356, lon: 116.017, clear: 0, also: GREAT_WALL.towers.map(([e, n]) => [e, n, 8]), bare: true, drape: true,
    path: GREAT_WALL.path, level: GREAT_WALL.towers.map(([e, n, l]) => [e, n, l / 2 + 1]), wall: { width: 5.8, height: 6 }, heading: 0, far: 9000, flood: 0xffe4bc, lit: 0.3, kit },
  { id: 'petra', name: 'The Treasury, Petra', lat: 30.322075, lon: 35.451526, clear: 5, also: [[34.3, -6.1, 6]], heading: -111, far: 5000, flood: 0xffc890, lit: 0.6, kit, solid: [[0, 25, 26, 40, 54], [-37, 24, 48, 44, 45], [25, 22, 24, 40, 45], [0, 2.3, 26, 6.2, 4],
    ...Array.from({ length: 28 }, (_, i) => [1, -1.5 - 0.8 * i, 30, 1.6, 4 - 0.43 * (i + 1), -16])] }, // (the flight before it)
];
