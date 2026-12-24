// Landmarks of Europe and the Americas (the fields are explained in landmarks.js).
// Models: blender/build_landmarks_west.py → public/models/landmarks_west.glb
// Points and headings: measured on the buildings' own footprints in OpenStreetMap (the map tile's, or its database for
// the Statue of Liberty, Christ the Redeemer and the stones of Stonehenge, which the tiles leave out).
const kit = 'landmarks_west.glb';
// an oval wall as a ring of round posts, each as high as `h` says at its angle
const ovalWall = (rx, ry, r, n, h) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [rx * Math.cos(a), ry * Math.sin(a), r, 0, h(a)]; });
// the columns round a w x d temple, nx along its ends and ny along its sides
const colonnade = (w, d, nx, ny, r, h) => {
  const out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (!i || !j || i === nx - 1 || j === ny - 1) out.push([-w / 2 + (w * i) / (nx - 1), -d / 2 + (d * j) / (ny - 1), r, 0, h]);
  return out;
};

// Brooklyn Bridge: its road's height over the river, and what stands on it: the towers' piers, the anchorages and the
// wooden walkway over the traffic (it parts in two round each tower's middle pier)
const brooklynRoad = (y) => (Math.abs(y) < 243.5 ? 41 - 5 * (y / 243.5) ** 2 : 36 - (Math.abs(y) - 243.5) * 0.032);
const brooklynWalk = (y) => brooklynRoad(y) + 4.6 * Math.min(1, Math.max(0, (526 - Math.abs(y)) / 90)) + 0.12;
// a strip from y0 to y1 in pieces short enough to step from one to the next: piece(middle, length, height there)
const strip = (y0, y1, len, piece) => { const n = Math.ceil((y1 - y0) / len), l = (y1 - y0) / n; return Array.from({ length: n }, (_, i) => { const y = y0 + (i + 0.5) * l; return piece(y, l + 0.1, brooklynWalk(y)); }); };
const WALK0 = 227.14, WALK1 = 263; // (either side of each tower, where the walkway parts and where it joins again)
const brooklynSolid = [-1, 1].flatMap((s) => [
  [0, s * 243.5, 43, 16.6, 34], [0, s * 243.5, 6.2, 15, 77], [-17, s * 243.5, 8.9, 14, 77], [17, s * 243.5, 8.9, 14, 77], [0, s * 243.5, 43, 8.4, 84, 73],
  [0, s > 0 ? 570 : -558.5, 32, s > 0 ? 88 : 65, 23.4],
  ...strip(WALK1, 526, 3, (y, l, z) => [0, s * y, 5.2, l, z, z - 0.3]),
  ...[-4.85, 4.85].flatMap((x) => strip(WALK0, WALK1, 3, (y, l, z) => [x, s * y, 3.3, l, z, z - 0.3])),
  ...[[WALK0, 236.1], [250.9, WALK1]].flatMap(([a, b]) => strip(a, b, 3, (y, l, z) => [0, s * y, 6.6, l, z, z - 0.3])),
]).concat(strip(-WALK0, WALK0, 3, (y, l, z) => [0, y, 5.2, l, z, z - 0.3]));
const brooklynRails = [-1, 1].flatMap((e) => {
  const rail = (x, s = 1) => (y, l, z) => [e * x, s * y, 0.08, l, z + 1.2, z - 0.4];
  return [...strip(-WALK0, WALK0, 6, rail(2.65)), ...[-1, 1].flatMap((s) => [
    ...strip(WALK1, 526, 6, rail(2.65, s)), ...strip(WALK0, WALK1, 6, rail(6.45, s)),
    ...[WALK0, WALK1].map((y) => [e * 4.6, s * y, 3.9, 0.08, brooklynWalk(y) + 1.2, brooklynWalk(y) - 0.4]),
  ])];
});

// Manhattan Bridge: the height of its upper roads over the river. The subway's tracks run a deck lower, and the middle
// road under those
const manhattanRoad = (y) => (Math.abs(y) < 223.2 ? 43.5 - 3.2 * (y / 223.2) ** 2 : 40.3 - (Math.abs(y) - 223.2) * 0.035);

// its paths, hung outside the cables on either side, and the long stairs down the anchorages' flanks to the street
const manhattanPaths = [-1, 1].flatMap((e) => [
  ...Array.from({ length: 148 }, (_, i) => { const y = -445 + (i + 0.5) * 890 / 148, z = manhattanRoad(y); return [e * 25.15, y, 3.5, 6.1, z, z - 0.5]; }),
  ...[-1, 1].flatMap((s) => [[e * 26.9, s * 443, 1.4, 4, manhattanRoad(445), manhattanRoad(445) - 0.5],
    ...Array.from({ length: 64 }, (_, i) => { const z = manhattanRoad(445) - 0.3 - 0.4 * i; return [e * 26.45, s * (445 + (i + 0.5) * 0.9), 2.2, 0.92, z, z - 0.7]; })]),
]);

// the rails along those paths, round the heads of the stairs and down them
const manhattanRails = [-1, 1].flatMap((e) => [
  ...Array.from({ length: 74 }, (_, i) => { const y = -445 + (i + 0.5) * 890 / 74, z = manhattanRoad(y); return [e * 23.45, y, 0.08, 12.1, z + 1.2, z - 0.4]; }),
  ...Array.from({ length: 74 }, (_, i) => { const y = -441 + (i + 0.5) * 882 / 74, z = manhattanRoad(y); return [e * 26.85, y, 0.08, 12, z + 1.2, z - 0.4]; }),
  ...[-1, 1].flatMap((s) => { const z = manhattanRoad(445); return [
    [e * 27.2, s * 441, 0.78, 0.08, z + 1.3, z - 0.4], [e * 27.55, s * 443, 0.08, 4.1, z + 1.3, z - 0.4], [e * 24.4, s * 444.9, 1.98, 0.08, z + 1.3, z - 0.4],
    ...Array.from({ length: 16 }, (_, i) => [25.35, 27.55].map((x) => [e * x, s * (446.8 + i * 3.6), 0.08, 3.66, z + 0.8 - 1.6 * i, z - 2 - 1.6 * i])).flat(),
  ]; }),
]);

// Golden Gate Bridge: Fort Point's walls round its courtyard, and the housings its cables are anchored in
const goldenGateEnds = [
  [7, -1047, 11, 50, 16.4], [38.8, -1048, 60, 12, 16.4, -6, -29.1], [29.7, -1013.9, 44, 11, 16.4, -6, -28.3], [61.5, -1026, 11, 38, 16.4], [53, -1007.5, 16, 13, 16.4],
  [-2, -1020, 6.5, 0, 16.4], [71, -1008, 6.5, 0, 16.4],
  [0, 1041.5, 28, 99, 53], [0, 1032, 38.8, 36, 51.6], [0, 1067, 45.6, 34, 47.5], [0, -1122, 28, 41, 50], [1, -1154, 28, 23, 48], [5, -1184, 27, 38, 45], [-10.2, -1182.5, 24, 41, 36],
];

export const LANDMARKS_WEST = [
  // faces out to the harbour mouth
  { id: 'liberty', name: 'Statue of Liberty', lat: 40.689252, lon: -74.044533, clear: 20, heading: 147, far: 20000, flood: 0xe8fff0, lit: 0.75, kit,
    solid: [[0, 0, 66, 66, 9.6], [0, 0, 36, 36, 14, 9], [0, 0, 20, 20, 46.5, 14], [0, 0, 5, 0, 76, 46.5]] },
  // long axis on heading 110
  { id: 'colosseum', name: 'Colosseum', lat: 41.890207, lon: 12.492322, clear: 85, also: [[-127, 12, 12], [-118, -14, 30]], open: 100, plain: 190, heading: 20, far: 14000, flood: 0xffdca8, lit: 0.55, kit,
    solid: ovalWall(87.5, 71, 6.4, 44, (a) => (a > 0.2 && a < 3.1 ? 48 : 23)) },
  // +y looks down the Champs-Elysees
  { id: 'arc', name: 'Arc de Triomphe', lat: 48.873778, lon: 2.295040, clear: 25, open: 62, heading: 115.3, far: 12000, flood: 0xfff0d0, lit: 0.6, kit,
    solid: [[-14.9, -7.7, 15.2, 7, 49.5], [14.9, -7.7, 15.2, 7, 49.5], [-14.9, 7.7, 15.2, 7, 49.5], [14.9, 7.7, 15.2, 7, 49.5]] },
  { id: 'towerbridge', name: 'Tower Bridge', lat: 51.505517, lon: -0.075365, clear: 30, also: [[-16, -38, 22], [16, 38, 22], [-31.9, -75.5, 14], [31.9, 75.5, 14], [-44.4, -105, 14], [44.4, 105, 14], [-53.7, -127.1, 15], [53.7, 127.1, 15], [41.5, 146.7, 3], [70.7, 97.9, 3]], heading: 22.9, far: 14000, flood: 0xf4f0e4, lit: 0.6, kit,
    solid: [-138, -41.2, 41.2, 138].flatMap((y) => [-1, 1].map((s) => [s * (Math.abs(y) > 100 ? 7.4 : 6.6), y, Math.abs(y) > 100 ? 4 : 3.9, Math.abs(y) > 100 ? 7 : 12, Math.abs(y) > 100 ? 21 : 48])),
    deck: { half: 140, h: () => 8.2 } },
  // leans due south
  { id: 'pisa', name: 'Leaning Tower of Pisa', lat: 43.723006, lon: 10.396634, clear: 9, open: 45, plain: 120, heading: 180, far: 8000, flood: 0xfff2d8, lit: 0.6, kit,
    solid: [[0, 0, 8, 0, 11], [0, 1.8, 7.8, 0, 48, 11]] },
  // +y looks out of the Nativity front (north-east)
  { id: 'sagrada', name: 'Sagrada Familia', lat: 41.403589, lon: 2.174349, clear: 46, also: [[66, -4, 17], [51.2, -20.6, 3], [-3.4, -46.8, 5], [-51.1, 12.3, 5]], heading: 45, far: 20000, flood: 0xffe2b4, lit: 0.6, kit,
    solid: [[-42.8, -28.4, 18, 21, 30], [33.3, -36.2, 26, 7.4, 15], [12, 0, 66, 44, 28], [0, 0, 46, 70, 26], [12, 0, 64, 18, 46, 28], [-22, 0, 21, 0, 26]] },
  { id: 'cristo', name: 'Christ the Redeemer', lat: -22.951917, lon: -43.210459, clear: 12, open: 16, heading: 80, far: 30000, flood: 0xf4f8ff, lit: 0.95, kit,
    solid: [[0, 0, 12.3, 0, 0.5], [0, 0, 4.8, 0, 8.2, 0.5], [0, 0, 2.7, 0, 34, 8.2]] },
  // the wheel stands along the river, its legs on the bank
  { id: 'londoneye', name: 'London Eye', lat: 51.503327, lon: -0.119674, clear: 20, also: [[-7.6, -60.5, 18], [-5, -39.7, 18], [-2.5, -19.8, 18], [2.5, 19.8, 18], [5, 39.7, 18], [7.6, 60.5, 18], [22, 8, 9], [35, 11, 9], [20, -10, 9], [31, -14, 9]], heading: 7.2, far: 16000, flood: 0xd8e6ff, lit: 0.7, kit,
    solid: [[0, 0, 13, 62, 4.85]] },
  // the Quadriga looks east
  { id: 'brandenburg', name: 'Brandenburg Gate', lat: 52.516275, lon: 13.377701, clear: 35, open: 34, heading: 84, far: 8000, flood: 0xffe8c0, lit: 0.55, kit,
    solid: [[-14.7, 0, 1.7, 11.8, 20], [-9.2, 0, 1.7, 11.8, 20], [-3.3, 0, 1.7, 11.8, 20], [3.3, 0, 1.7, 11.8, 20], [9.2, 0, 1.7, 11.8, 20], [14.7, 0, 1.7, 11.8, 20], [-24.9, 0.3, 12.2, 7.4, 10.6], [24.9, 0.3, 12.2, 7.4, 10.6], [-25.8, 14.7, 8, 13.8, 10.6], [25.8, 14.7, 8, 13.8, 10.6]] },
  { id: 'louvre', name: 'Louvre Pyramid', lat: 48.861012, lon: 2.335853, clear: 20, also: [[-14.7, -43.1, 7], [17.6, 42.1, 7], [44.3, -16.7, 7]], open: 70, heading: 290.6, far: 5000, flood: 0xffe0b0, lit: 0.7, kit,
    solid: [[0, 0, 35, 35, 3], [0, 0, 28, 28, 7.5, 3], [0, 0, 20, 20, 12, 7.5], [0, 0, 11, 11, 17, 12], [-45.5, -1.4, 7.6, 7.6, 2.4], [45.6, -1.7, 7.6, 7.6, 2.4], [0, -47.3, 7.6, 7.6, 2.4]] },
  // +y is the west front
  { id: 'notredame', name: 'Notre-Dame', lat: 48.853014, lon: 2.349892, clear: 28, also: [[-41.8, 19.1, 27], [-20.9, 9.6, 27], [20.9, -9.6, 27], [41.8, -19.1, 27]], plain: 90, heading: 294.6, far: 14000, flood: 0xffe8c4, lit: 0.5, kit,
    solid: [[0, 52.5, 41, 14, 43], [-13.6, 52.5, 14, 14, 67, 43], [13.6, 52.5, 14, 14, 67, 43], [0, 5.5, 41, 79, 10.5], [0, 5.5, 29, 79, 21, 10.5], [0, 3, 15, 86, 36, 21], [0, -5.1, 48, 14, 34], [0, -34, 20.5, 0, 10.5], [0, -34, 14.5, 0, 21, 10.5]] },
  { id: 'basil', name: "St Basil's Cathedral", lat: 55.752520, lon: 37.623090, clear: 34, open: 45, heading: 0, far: 10000, flood: 0xffe8d0, lit: 0.6, kit,
    solid: [[-2, -4, 37, 33, 12.8], [-1.5, -4, 8, 0, 42, 12.8], [-15.8, -10.9, 5.4, 0, 30], [-7.5, 9.2, 5.4, 0, 28], [12.3, 2.8, 5.4, 0, 28], [5, -17.1, 5.4, 0, 26], [24.4, -6.6, 6, 0, 12], [-22, 7, 6.5, 0, 9.4], [-4, -28, 5, 0, 9.4]] },
  // +y is the east front
  { id: 'parthenon', name: 'Parthenon', lat: 37.971503, lon: 23.726617, clear: 75, open: 95, plain: 170, heading: 77, far: 14000, flood: 0xffe0ae, lit: 0.75, kit,
    solid: [[0, 0, 33.7, 72.3, 0.55], [0, 0, 32.3, 70.9, 1.1], [0, 0, 30.9, 69.5, 1.65], [-10.4, -2, 1.3, 46, 7], [10.4, -2, 1.3, 46, 5], ...colonnade(28.9, 67.5, 8, 17, 0.95, 12), [-65, 3.5, 12, 22, 9.6], [-76.2, -5, 9, 11, 9]] },
  { id: 'needle', name: 'Space Needle', lat: 47.620506, lon: -122.349305, clear: 14, heading: 0, far: 18000, flood: 0xf0f4ff, lit: 0.6, kit,
    solid: [[0, 0, 9.6, 0, 6.8], [0, 0, 3, 0, 150, 6.8]] },
  { id: 'washmon', name: 'Washington Monument', lat: 38.889476, lon: -77.035242, clear: 10, open: 110, heading: 0, far: 20000, flood: 0xfff6e4, lit: 0.8, kit,
    solid: [[0, 0, 16.4, 16.4, 50], [0, 0, 13, 13, 150, 50]] },
  // +y looks west down the Mall
  { id: 'capitol', name: 'United States Capitol', lat: 38.889804, lon: -77.009072, clear: 49, also: [[0, 60, 22], [0, -60, 22], [0, 92, 24], [0, -92, 24], [54, 90, 9], [54, -88, 9]], heading: 270, far: 18000, flood: 0xfff4e0, lit: 0.7, kit,
    solid: [[0, -1, 107, 38, 22.4], [0, -14, 48, 28, 22.4], [-91, -1, 44, 72, 25.3], [91, -1, 44, 72, 25.3], [-60, -4, 18, 18, 20.4], [60, -4, 18, 18, 20.4], [0, 0, 20.4, 0, 31, 22], [0, 0, 15, 0, 58, 31], [0, 49, 196, 18, 5.5]] },
  { id: 'stonehenge', name: 'Stonehenge', lat: 51.178880, lon: -1.826200, clear: 1, open: 140, heading: 0, far: 4000, flood: 0xffe6c0, lit: 0.35, kit },
  // +y looks east over the square
  { id: 'stpeters', name: "St Peter's Basilica", lat: 41.902157, lon: 12.454891, clear: 57, also: [[-70, 0, 42], [-124.7, 0, 70]], plain: 170, heading: 90, far: 25000, flood: 0xffe8c0, lit: 0.6, kit,
    solid: [[0, 0.5, 114.6, 19, 44.5], [0, -54, 60, 96, 30], [0, -100, 30, 180, 46, 30], [0, -125, 112, 32, 46], [0, -125, 74, 82, 46], [-56, -125, 21, 0, 46], [56, -125, 21, 0, 46], [0, -187, 21, 0, 46], [0, -125, 28, 0, 59, 46], [0, -125, 23, 0, 95, 59]] },
  { id: 'atomium', name: 'Atomium', lat: 50.894931, lon: 4.341520, clear: 45, heading: 0, far: 12000, flood: 0xe4eeff, lit: 0.6, kit,
    solid: [[0, 0, 13.4, 0, 4.3]] },
  // +y is the north stair
  { id: 'chichen', name: 'El Castillo, Chichen Itza', lat: 20.682990, lon: -88.568642, clear: 45, open: 60, plain: 170, heading: 24, far: 8000, flood: 0xffe4b8, lit: 0.6, kit,
    solid: [[0, 0, 55.3, 55.3, 2.67], [0, 0, 51.3, 51.3, 5.33, 2.67], [0, 0, 47.4, 47.4, 8, 5.33], [0, 0, 43.4, 43.4, 10.67, 8], [0, 0, 39.4, 39.4, 13.33, 10.67], [0, 0, 35.5, 35.5, 16, 13.33], [0, 0, 31.5, 31.5, 18.67, 16], [0, 0, 27.5, 27.5, 21.33, 18.67], [0, 0, 23.6, 23.6, 24, 21.33], [0, 0, 13.6, 16.4, 30.2, 24]] },
  { id: 'gatewayarch', name: 'Gateway Arch', lat: 38.624617, lon: -90.184976, clear: 30, also: [[-27.1, -85.8, 26], [-14.4, -45.8, 26], [14.4, 45.8, 26], [27.1, 85.8, 26]], heading: 17.5, far: 25000, flood: 0xeef4ff, lit: 0.6, kit,
    solid: [[0, -88.5, 13, 11, 30], [0, 88.5, 13, 11, 30]] },
  { id: 'goldengate', name: 'Golden Gate Bridge', lat: 37.819758, lon: -122.478562, clear: 1, also: [[-59, 639.4, 40], [59, -639.4, 40], [107.2, -978.4, 3], [76.6, -981.1, 3], [111.4, -1025.8, 3], [117.1, -1091.3, 3], [86.5, -1094.5, 3], [-76.6, 984.7, 3], [-105.8, 982.3, 3], [-78.9, 1085, 3], [-121.6, 1081.7, 3], [-96.1, 1035.6, 12], [104.5, -1148.3, 12], [128.3, -1025.5, 14]], heading: 354.7, foot: -2.8, far: 40000, flood: 0xffb48c, lit: 0.6, kit,
    // (its southern piers stand either side of Fort Point, and an arch between them carries the road over the fort)
    solid: [[-15, -984, 5, 10.4, 60], [15, -984, 5, 10.4, 60], [-15, -1097.6, 5, 10.4, 52], [15, -1097.6, 5, 10.4, 52], [-15, 988, 5, 10.4, 60], [15, 988, 5, 10.4, 60], ...goldenGateEnds],
    deck: { half: 985, span: [-1200, 1093], climb: 0.065, cls: 'motorway', h: (y) => (Math.abs(y) < 642 ? 72.7 - 6 * (y / 642) ** 2 : 66.7 - (Math.abs(y) - 642) * 0.012) } },
  // x runs along 34th Street
  { id: 'empire', name: 'Empire State Building', lat: 40.748431, lon: -73.985665, clear: 14, heading: 29.1, far: 30000, flood: 0xfff2dc, lit: 0.3, kit,
    solid: [[0, 1.6, 129.4, 59.6, 24.5], [0, -1.2, 94.3, 50.5, 75.5, 24], [0, -1.2, 71.4, 50.5, 90.5, 75], [0, -1.2, 67.9, 41.5, 115.5, 90], [0, -1.2, 55.8, 41.5, 255.5, 115], [0, -1.2, 51.8, 37.7, 290.5, 255], [0, -1.2, 43.5, 27, 320.5, 290], [0, -1.2, 6, 0, 378, 320]] },
  { id: 'chrysler', name: 'Chrysler Building', lat: 40.751602, lon: -73.975333, clear: 33, heading: 29.1, far: 30000, flood: 0xf0f4ff, lit: 0.35, kit,
    solid: [[0, -1, 64, 62, 50.4], [0, 0, 52.4, 50.8, 70.4, 50], [0, 0, 46.6, 45.6, 80.4, 70], [0, 0, 28.7, 35.3, 185.4, 80], [0, 0, 24, 24, 227, 185], [0, 0, 12, 12, 266, 227]] },
  { id: 'cntower', name: 'CN Tower', lat: 43.642590, lon: -79.387087, clear: 22, heading: 0, far: 40000, flood: 0xffd8d8, lit: 0.5, kit,
    solid: [[0, 0, 17, 0, 20], [0, 0, 11, 0, 330, 20], [0, 0, 22.5, 0, 356, 335]] },
  // the origin is under the dome, +y the way to the west front; the baptistery is part of it
  { id: 'pisacathedral', name: 'Pisa Cathedral', lat: 43.723325, lon: 10.395950, clear: 23, also: [[-141, -6.3, 20], [-32, -4.5, 7], [-67, -3, 6], [27, -3, 5], [-2.6, 25, 5], [-3.6, -34.3, 5]], open: 165, plain: 200, heading: 270, far: 14000, flood: 0xfff2d8, lit: 0.55, kit,
    solid: [[0, 38.5, 36, 53, 14], [0, -18.8, 36, 12, 14], [-0.4, -0.3, 64.6, 25, 14], [0, 20.5, 14, 89, 28, 14], [0, -25, 8.6, 0, 22], [-32.2, -0.3, 5.4, 0, 15], [31.6, -0.3, 5.4, 0, 15], [0, 0, 8.5, 0, 46, 28], [-6.2, 141, 17.6, 0, 31]] },
  // the origin is the middle of the dome, +y the way to the west front; the bell tower and the baptistery are part of it
  { id: 'florence', name: 'Florence Cathedral', lat: 43.773120, lon: 11.256957, clear: 42, also: [[-59, 3, 20], [-101, -29.5, 10], [-157, 3, 24]], heading: 271.3, far: 20000, flood: 0xffeed8, lit: 0.55, kit,
    solid: [[0, 63.7, 44.6, 87.5, 24], [0, 63.7, 21.5, 87.5, 42, 24], [0, 0, 28, 0, 56], [0, 0, 22, 0, 75, 56], [0, 0, 13, 0, 91.5, 75], [31.2, 0, 18.5, 0, 24], [-31.2, 0, 18.5, 0, 24], [0, -31.2, 18.5, 0, 24], [31.2, 0, 11, 0, 42, 24], [-31.2, 0, 11, 0, 42, 24], [0, -31.2, 11, 0, 42, 24], [-21.8, -21.8, 7.2, 0, 34], [-21.8, 21.8, 7.2, 0, 34], [21.8, -21.8, 7.2, 0, 34], [21.8, 21.8, 7.2, 0, 34], [-32.3, 100.4, 15, 15, 84.7], [-0.4, 152.8, 17.6, 0, 22], [-0.4, 171.8, 13, 5, 12]] },
  { id: 'wembley', name: 'Wembley Stadium', lat: 51.556000, lon: -0.279600, clear: 110, open: 165, heading: 0, far: 25000, flood: 0xe8f0ff, lit: 0.45, kit,
    solid: [...ovalWall(134, 130, 11, 40, () => 47).map(([x, y, ...q]) => [x, y + 8, ...q]), [-158, 47, 12, 12, 5], [158, 47, 12, 12, 5]] },
  // x to the south-west, +y to Brooklyn
  { id: 'brooklyn', name: 'Brooklyn Bridge', lat: 40.705685, lon: -73.996345, clear: 1, also: [[-168, 176.2, 16], [168, -176.2, 16], [391, -412.5, 20], [-389.3, 406, 20], [447.7, -471.5, 12], [497.4, -521.8, 12]], heading: 136.4, foot: -2.8, far: 30000, flood: 0xffe2bc, lit: 0.5, kit,
    solid: brooklynSolid,
    rails: brooklynRails,
    deck: { half: 600, wide: 13, h: brooklynRoad, walk: (y) => 4.5 * Math.min(1, Math.max(0, (526 - Math.abs(y)) / 90)) - 0.2 } },
  // +y to Brooklyn; the towers and the anchorages on their own footprints
  { id: 'manhattan', name: 'Manhattan Bridge', lat: 40.706964, lon: -73.990463, clear: 1, also: [[-86.7, 205.7, 8], [86.7, -205.7, 8], [184.3, -437.3, 8], [-184.1, 436.8, 8], [200.2, -419.6, 5], [162, -436, 5], [-161.8, 435.7, 5], [-199.2, 418.8, 5]], heading: 157.15, foot: -2.8, far: 30000, flood: 0xbcd8ff, lit: 0.5, kit,
    // (Cherry Street runs through the western anchorage, under a vault)
    solid: [[0, 474.5, 49, 59, 18], [0, -451.75, 49, 13.5, 18], [0, -486.25, 49, 35.5, 18], [0, -463.5, 49, 10, 18, 15.8],
      ...[-1, 1].flatMap((s) => [[0, s * 223.2, 50, 19, 9], ...[-1, 1].flatMap((e) => [[e * 20.6, s * 223.2, 4.2, 8.6, 102], [e * 21.4, s * 474.5, 6.4, 59, 33, 17.5]])]), ...manhattanPaths],
    rails: manhattanRails,
    deck: { half: 445, wide: 14, span: [-505, 505], h: manhattanRoad, under: (sub, layer) => (sub ? 4.9 : layer < 3 ? 9.6 : 0) } },
];
