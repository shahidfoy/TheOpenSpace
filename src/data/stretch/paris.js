// THE FINISHED STRETCH IN PARIS: the crossing in the Marais where the Paris walk lands, the little square on its corner
// and the walking street that leaves it. What stands where, set by hand on the map's own houses (metres east and south
// of lat, lon), built from the Paris kit (blender/build_paris_kit.py) by src/render/osm/cityStretch.js.
//
// Laid out by the rules at the head of data/heroStretch.js. The square is the café's and the
// florist's, whose shops are the map's: 2 m along the walls stay open behind the tables, and 2 m before every door. In the walking
// street everything keeps to the strip along the walls and the roadway is left to the people. The kerb by the zebra is
// clear. Paris is the quietest of the cities, so what was wanted was somewhere to sit and small warm lights: most of the
// light here hangs low, over the tables.

// Only eight small lights burn round you at once (nightLights.js), so they are few: the terrace's, the stall's, the
// kiosk's, the column's. The lamps by the walls throw theirs over the street and not on the sign beside them.
const WARM = 0xffb566;

// (as in data/heroStretch.js; lamp, light: cityStretch.js. seats: how often a chair of its two is taken, stretchTables.js)
const KIND = {
  lamp: { box: [0.3, 0.3, 4.6, 0], big: true, lamp: 3.6, out: 1.7 }, lamp_twin: { box: [0.3, 0.3, 4.6, 0], big: true, lamp: 3.8 },
  column: { box: [0.84, 0.84, 4.3, 0], big: true, light: { h: 2.6, color: WARM, k: 0.4, r: 7, out: 0.9 } },
  kiosk: { box: [1.32, 1.05, 3.3, -0.05], big: true, light: { h: 1.9, color: 0xffd9a0, k: 0.55, r: 8, out: 1.3 } },
  fountain: { box: [0.52, 0.52, 2.6, 0], big: true },
  cafe_a: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.75 },
  cafe_b: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.6 },
  cafe_c: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.75 },
  parasol: { box: [0.26, 0.26, 2.7, 0], big: true, light: { h: 1.9, color: WARM, k: 0.6, r: 9, out: 0 } },
  awning: { wall: true, big: true, light: { h: 2.1, color: WARM, k: 0.55, r: 8, out: 1.2 } },
  flowers: { box: [1.42, 0.62, 2.3, 0], big: true, light: { h: 1.8, color: 0xffe0b0, k: 0.5, r: 7, out: 1.0 } },
  books: { box: [0.95, 0.4, 1.4, 0], big: true }, planter: { box: [0.35, 0.35, 1.9, 0], big: true }, hedge: { box: [0.68, 0.24, 0.9, 0], big: true },
  bench: { box: [0.95, 0.32, 0.9, 0], big: true }, bikes: { box: [1.0, 0.92, 1.1, 0], big: true }, letters: { box: [0.3, 0.22, 1.5, 0], big: true },
  bollard: { box: [0.13, 0.13, 1.1, 0] }, chalk: { box: [0.35, 0.38, 1.1, 0] }, bin: { box: [0.26, 0.3, 1.2, 0] },
  sconce: { wall: true, light: { h: 0, color: WARM, k: 0.45, r: 7, out: 0.6 } },
  garland_a: { wall: true, big: true }, garland_b: { wall: true, big: true }, garland_c: { wall: true, big: true },
};

// [kind, x, z, which way its front looks (degrees: 0 south, 90 east, 180 north, 270 west), how far up the wall]
const PLACES = [
  // the café's wall: two awnings, tables with their backs to the glass, clear of its door and the florist's
  ['awning', -5.19, 10.88, 335], ['awning', -2.03, 12.38, 335], ['cafe_a', -4.61, 11.82, 335], ['cafe_c', -2.87, 12.65, 335],
  ['chalk', -7.22, 10.73, 320],
  // its terrace, out in the square, where you see it as you land: four tables, two parasols, the
  // twin lamp at their end
  ['cafe_a', -8.24, 18.89, 234], ['cafe_c', -9.65, 20.83, 234], ['cafe_c', -6.75, 19.97, 234], ['cafe_a', -8.16, 21.91, 234],
  ['parasol', -7.38, 19.27, 234], ['parasol', -9.02, 21.53, 234], ['lamp_twin', -6.58, 18.18, 234],
  // the florist's stall, between her door and the bar's
  ['flowers', -2.6, 16.9, 245],
  // by the walking street: the newspaper kiosk, two bicycles at its back
  ['kiosk', -9.2, 14.1, 245], ['bikes', -7.2, 15, 65],
  // the corner of the crossing: a post on this side of the zebra, the advertising column beyond it
  ['column', -6.61, 26.57, 242], ['bollard', -11.39, 24.31, 0],
  // up the walking street, close along its two walls and between its doors: small tables, orange trees, seats, second-hand
  // books, lamps, the drinking fountain, the letter box
  ['sconce', -16.87, 7.5, 65, 4.7], ['sconce', -13.85, 1.07, 65, 4.7], ['cafe_b', -15.12, 5.23, 65], ['lamp', -13.5, 2.67, 65],
  ['fountain', -12.95, 0.61, 65], ['planter', -12.42, -0.68, 65], ['bin', -12.13, -1.65, 65], ['cafe_b', -10.08, -5.5, 65],
  ['cafe_b', -9.21, -7.35, 65], ['lamp', -7.46, -10.18, 65], ['planter', -7.28, 8.43, 244], ['bench', -5.41, 4.67, 244], ['lamp', -4.85, 2.83, 244],
  ['letters', -3.19, 0.31, 244], ['books', -1.54, -3.45, 244], ['planter', -0.89, -4.8, 244], ['bench', -0.14, -6.22, 244],
  ['lamp', 2.24, -11.84, 244],
];

// cords of small bulbs and paper lanterns, from wall to wall under the first balconies
const LINES = [
  [-17.26, 8.31, -7.22, 9.57, 0.7, 5, 5],
  [-18.34, 10.62, -4.6, 20.44, 1.1, 5.2, 5],
  [-7.35, 9.84, -4.6, 20.44, 0.7, 5, 5],
  [-14.36, 2.16, -4.48, 3.9, 0.6, 5.2, 5.2],
  [-11.38, -4.18, -3.18, 1.2, 0.6, 5.2, 5.2],
  [-9.26, -8.7, 0.74, -6.9, 0.6, 5.2, 5.2],
  [-5.43, -16.85, 2.48, -10.5, 0.6, 5.2, 5.2],
];
const LINE_H = 5.2;

export default { id: 'paris', lat: 48.8573, lon: 2.3555, kit: 'paris_kit.glb', KIND, PLACES, LINES, LINE_H };
