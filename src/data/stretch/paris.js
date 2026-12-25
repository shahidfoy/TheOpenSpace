// THE FINISHED STRETCH IN PARIS: the crossing in the Marais where the Paris walk lands, the little square on its corner
// and the walking street that leaves it. What stands where, set by hand on the map's own houses (metres east and south
// of lat, lon), built from the Paris kit (blender/build_paris_kit.py) by src/render/osm/cityStretch.js.
//
// Laid out by the rules at the head of data/heroStretch.js. The square is the café's: from the walls to the walking
// street there are ten metres, so 2 m along the shops stay open behind the tables and 4 m before them. In the walking
// street everything keeps to the strip along the walls and the roadway is left to the people. The kerb by the zebra is
// clear. Paris is the quietest of the cities, so what was wanted was somewhere to sit and small warm lights: most of the
// light here hangs low, over the tables.

// a warm lamp of the size of a table, and what is wanted of a lantern
const WARM = 0xffb566;

// (as in data/heroStretch.js; lamp, light: cityStretch.js. seats: how often a chair of its two is taken, stretchTables.js)
const KIND = {
  lamp: { box: [0.3, 0.3, 4.6, 0], big: true, lamp: 3.9 }, lamp_twin: { box: [0.3, 0.3, 4.6, 0], big: true, lamp: 3.8 },
  column: { box: [0.84, 0.84, 4.3, 0], big: true, light: { h: 2.6, color: WARM, k: 0.4, r: 7, out: 0.9 } },
  kiosk: { box: [1.32, 1.05, 3.3, -0.05], big: true, light: { h: 1.9, color: 0xffd9a0, k: 0.55, r: 8, out: 1.3 } },
  fountain: { box: [0.52, 0.52, 2.6, 0], big: true },
  cafe_a: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.75, light: { h: 1.0, color: WARM, k: 0.3, r: 4, out: 0 } },
  cafe_b: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.6, light: { h: 1.0, color: WARM, k: 0.3, r: 4, out: 0 } },
  cafe_c: { box: [0.95, 0.36, 0.95, 0], big: true, seats: 0.75 },
  parasol: { box: [0.26, 0.26, 2.7, 0], big: true, light: { h: 1.9, color: WARM, k: 0.55, r: 7, out: 0 } },
  awning_a: { wall: true, big: true, light: { h: 2.1, color: WARM, k: 0.55, r: 8, out: 1.2 } },
  awning_b: { wall: true, big: true, light: { h: 2.1, color: WARM, k: 0.55, r: 8, out: 1.2 } },
  flowers: { box: [1.3, 0.62, 2.3, 0], big: true, light: { h: 1.8, color: 0xffe0b0, k: 0.5, r: 7, out: 1.0 } },
  books: { box: [0.95, 0.4, 1.4, 0], big: true }, planter: { box: [0.35, 0.35, 1.9, 0], big: true }, hedge: { box: [0.68, 0.24, 0.9, 0], big: true },
  bench: { box: [0.95, 0.32, 0.9, 0], big: true }, bikes: { box: [1.0, 0.92, 1.1, 0], big: true }, letters: { box: [0.3, 0.22, 1.5, 0], big: true },
  bollard: { box: [0.13, 0.13, 1.1, 0] }, chalk: { box: [0.35, 0.38, 1.1, 0] }, bin: { box: [0.26, 0.3, 1.2, 0] },
  sconce: { wall: true, light: { h: 0, color: WARM, k: 0.45, r: 7, out: 0.6 } },
  garland_a: { wall: true, big: true }, garland_b: { wall: true, big: true, light: { h: -0.3, color: WARM, k: 0.35, r: 8, out: 0 } }, garland_c: { wall: true, big: true },
};

// [kind, x, z, which way its front looks (degrees: 0 south, 90 east, 180 north, 270 west)]
const PLACES = [
  // the terrace of the Café de la Comète, on the little square: two awnings on the wall, a way along the shops behind
  // the tables, two rows of them, parasols, green at the ends
  ['awning_a', -0.74, 15.13, 245], ['awning_a', -2.19, 18.2, 245], ['cafe_a', -2.79, 13.66, 245], ['cafe_c', -3.75, 15.7, 245],
  ['cafe_a', -4.71, 17.73, 245], ['cafe_c', -4.8, 13.71, 245], ['cafe_a', -5.82, 15.88, 245], ['parasol', -4.09, 14.32, 245],
  ['parasol', -5.22, 16.72, 245], ['hedge', -6.19, 18.53, 335], ['planter', -5.07, 11.93, 245], ['planter', -7.54, 17.17, 245],
  ['chalk', -7.65, 18.12, 233],
  // the middle of the square: the kiosk with its back to the blank wall, the fountain and a seat by it, the twin lamp
  ['kiosk', -7.4, 12.86, 335], ['fountain', -10.3, 18, 0], ['bench', -8.2, 20.2, 220], ['lamp_twin', -7.4, 21.7, 324], ['bin', -6.9, 20.4, 220],
  // the corner of the crossing: the advertising column, the letter box, two bicycles
  ['column', -9.15, 23.76, 20], ['letters', -3.31, 23.84, 299], ['bikes', -6.38, 23.24, 299], ['bollard', -12.45, 23.56, 0],
  ['bollard', -11.23, 24.43, 0], ['bollard', -10.01, 25.3, 0],
  // the other corner: flowers, under the balconies
  ['flowers', -20.68, 14.69, 17], ['planter', -18.88, 11.36, 17], ['bollard', -16.67, 20.53, 0], ['bollard', -17.89, 19.66, 0],
  // up the walking street, close along its two walls: small tables, orange trees, a seat, second-hand books, lamps
  ['lamp', -13.71, 3.13, 65], ['cafe_b', -16.1, 7.31, 65], ['cafe_b', -15.08, 5.14, 65], ['chalk', -17.01, 9.09, 155], ['planter', -7.28, 8.43, 244],
  ['planter', -5.02, 3.75, 244], ['bench', -6.11, 6.12, 244], ['lamp', -4.11, 1.3, 244], ['books', -2.58, -1.29, 244],
  ['planter', -12.16, -1.23, 65], ['cafe_b', -10.65, -4.28, 65], ['cafe_b', -9.63, -6.45, 65], ['lamp', -7.93, -9.18, 65],
  ['planter', -0.41, -5.79, 244], ['bench', 0.77, -8.11, 244], ['lamp', 2.2, -11.75, 244],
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
