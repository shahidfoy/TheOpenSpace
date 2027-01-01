// THE FINISHED STRETCH, from Hachiko's square over the crossing and up both pavements to the 109: what stands where, set
// by hand on the survey (metres east and south of the middle of the crossing, as everything in the Shibuya zone).
// Built from the Shibuya kit (blender/build_shibuya_kit.py) by src/render/osm/heroStretch.js.
//
// The rules it was laid out by: things stand in two bands, along the kerb behind the rail and against the walls, and the
// way between them stays open, never less than 1.8 m; in clusters of three to five with quiet pavement between; nothing
// on a road, a crossing, or before a shop's door (against the walls only where one building ends and the next begins).

// A piece of what fell, hung in a scaffold by Hachiko and lit from below: a story nobody has agreed to yet, so it is
// built but not put up. Set to true to see it.
export const FALLEN_FRAGMENT = false;

// each kind's ground: [half its width, half its depth, height, how far its middle lies in front of its own point]; what
// people and you walk round. big: drawn far off too, and on a phone (the rest only near you). wall: hung on a wall, no
// ground of its own. thin: nothing on it to stand on (spokes, handlebars, a clothes rail). feet: it stands on these, [x, half
// its width], and you walk between them
export const KIND = {
  lamp: { box: [0.3, 0.3, 7.4, 0], big: true }, shelter: { box: [1.9, 0.68, 2.8, 0.02], big: true }, busstop: { box: [0.28, 0.28, 2.8, 0], big: true },
  phone_box: { box: [0.56, 0.56, 2.5, 0], big: true }, stall: { box: [1.25, 0.95, 2.7, 0.2], big: true }, vend_pair: { box: [1.05, 0.38, 1.85, 0], big: true },
  transformer: { box: [0.68, 0.36, 1.5, 0], big: true }, transformer_b: { box: [0.68, 0.36, 1.5, 0], big: true }, bike_rack: { box: [1.3, 0.92, 1, 0], big: true, thin: true },
  share_bikes: { box: [1.5, 0.92, 1.1, 0.05], big: true, thin: true }, scooter: { box: [0.36, 1.0, 1.2, -0.08], big: true, thin: true }, works: { box: [1.4, 0.95, 1.3, 0], big: true, thin: true },
  guide: { box: [0.58, 0.24, 2.5, 0], big: true }, fingers: { box: [0.2, 0.2, 3, 0], big: true }, letterbox: { box: [0.36, 0.34, 1.5, 0], big: true },
  bins: { box: [0.82, 0.3, 1.2, 0] }, planter: { box: [0.45, 0.45, 1.1, 0], big: true }, bench: { box: [0.98, 0.28, 0.5, 0] },
  bollard: { box: [0.17, 0.17, 0.95, 0] }, cone: { box: [0.2, 0.2, 0.8, 0] },
  stand_a: { box: [0.34, 0.24, 1.3, 0] }, stand_b: { box: [0.34, 0.24, 1.3, 0] }, stand_c: { box: [0.34, 0.24, 1.3, 0] }, stand_d: { box: [0.34, 0.24, 1.3, 0] },
  flag_a: { box: [0.2, 0.2, 2.4, 0] }, flag_b: { box: [0.2, 0.2, 2.4, 0] }, flag_c: { box: [0.2, 0.2, 2.4, 0] },
  aboard: { box: [0.32, 0.38, 1.1, 0] }, crates: { box: [0.76, 0.26, 0.9, 0] }, trolley: { box: [0.32, 0.36, 1.3, -0.02], thin: true }, umbrellas: { box: [0.33, 0.17, 1, 0], thin: true }, boxes: { box: [0.8, 0.3, 0.7, 0] },
  ac_stack: { wall: true }, meters: { wall: true }, pipes: { wall: true }, duct: { wall: true }, shutter_a: { wall: true, big: true }, shutter_b: { wall: true, big: true },
  postboard: { wall: true, big: true }, cloth_a: { wall: true, big: true }, cloth_b: { wall: true, big: true },
  garland_a: { wall: true, big: true }, garland_b: { wall: true, big: true }, garland_c: { wall: true, big: true },
  fragment: { box: [2.25, 2.25, 5.6, 0], big: true },
  // (the streets off the crossing: stretchStreets.js)
  gate: { feet: [[-3.7, 0.34], [3.7, 0.34]], h: 6.2, big: true }, gacha: { box: [0.95, 0.27, 1.65, 0], big: true }, tees: { box: [0.8, 0.32, 1.6, 0], big: true, thin: true },
  chochin: { box: [1.15, 0.3, 2.9, 0], big: true }, pillar: { box: [0.58, 0.58, 3.1, 0], big: true },
  blocks: { box: [1.32, 0.38, 0.66, 0], big: true }, glowpost: { box: [0.17, 0.17, 1, 0], big: true }, decks: { box: [0.68, 0.27, 1.2, 0], thin: true },
  panel: { box: [1.03, 0.32, 2.2, 0], big: true }, booth: { box: [0.56, 0.56, 2.6, 0], big: true }, stairtrim: { wall: true, big: true }, // (round what the survey has bare: SURVEY_BOXES)
  pots: { box: [0.75, 0.32, 0.95, 0], big: true }, cafe: { box: [0.88, 0.4, 0.95, 0], thin: true }, walllamp: { wall: true, big: true }, tiles: { wall: true, big: true },
};

// [kind, x, z, which way its front looks (degrees: 0 south, 90 east, 180 north, 270 west)]
export const PLACES = [
  // ---- the south pavement, going up: the corner by the crossing
  ['works', -37.0, 6.85, 190], ['cone', -34.9, 6.3, 0], ['cone', -35.2, 7.9, 20],
  ['stall', -39.7, 14.4, 131], ['stand_b', -37.2, 17.2, 131],
  ['guide', -24.6, 17.2, 70], ['cloth_a', -34.2, 4.71, 168.1],
  // the letter box, the city's cabinets, a tub of green
  ['lamp', -42.0, 4.35, 172], ['letterbox', -48.0, 3.75, 4], ['transformer', -49.7, 3.7, 4], ['transformer_b', -51.3, 3.6, 4], ['planter', -52.9, 3.5, 4],
  ['cloth_b', -47.91, 2.52, 176.1], ['cloth_a', -53.0, 2.12, 176], ['lamp', -60.4, 3.0, 180],
  // the bus stop, east of the subway's stair (x -71.8 to -68.4: nothing may stand in its mouth)
  ['shelter', -66.1, 4.4, 183], ['busstop', -67.3, 2.8, 183], ['bins', -61.9, 3.35, 0],
  ['umbrellas', -77.0, 9.95, 180], ['lamp', -80.0, 5.2, 188], ['cloth_b', -77.8, 4.0, 187], ['planter', -82.9, 5.9, 190],
  // bikes
  ['bike_rack', -85.3, 6.65, 191], ['scooter', -87.4, 6.9, 196], ['trolley', -92.7, 12.35, 192],
  ['lamp', -95.0, 8.35, 195], ['cloth_a', -97.6, 8.12, 195.7], ['bench', -99.0, 9.6, 195], ['crates', -103.4, 15.3, 196],
  ['bins', -104.6, 11.9, 197], ['lamp', -106.9, 12.2, 199], ['boxes', -113.0, 17.6, 197],

  // ---- the north pavement: the little building on the corner, a machine and a shutter where it was bare
  ['vend_pair', -40.08, -14.85, 261], ['shutter_b', -37.27, -13.69, 9.5], ['ac_stack', -38.4, -16.63, 189.5],
  ['fingers', -31.4, -14.2, 340], ['lamp', -46.4, -14.95, 9], ['cloth_b', -42.4, -13.84, 351.1], ['cloth_a', -48.8, -14.84, 351.1],
  ['bins', -49.8, -15.75, 5], ['transformer_b', -51.6, -15.95, 182], ['transformer', -53.2, -16.05, 182], ['planter', -54.7, -16.1, 0],
  ['crates', -56.8, -22.1, 354], ['boxes', -41.3, -23.78, 354],
  ['lamp', -66.6, -15.45, 0], ['phone_box', -69.6, -15.7, 180], ['bollard', -71.4, -15.2, 0], ['bollard', -72.9, -15.2, 0], ['bollard', -74.4, -15.1, 0],
  ['lamp', -76.3, -14.95, 352], ['share_bikes', -83.0, -14.45, 352], ['cloth_a', -83.15, -12.49, 9], ['guide', -88.9, -14.6, 200],
  ['cloth_b', -76.38, -13.6, 9.4],
  // the low brown building
  ['shutter_a', -87.4, -21.0, 30], ['duct', -94.54, -22.19, 260], ['umbrellas', -89.9, -19.75, 9], ['meters', -94.0, -20.8, 9], ['walllamp', -91.4, -20.35, 9], ['walllamp', -85.35, -22.2, 30],
  ['lamp', -96.6, -17.1, 24], ['aboard', -100.2, -22.1, 24], ['transformer', -106.5, -21.9, 204], ['lamp', -109.0, -23.3, 25],

  // ---- Hachiko's square: the low building's blank sides, somewhere to sit by the dog
  ['postboard', 29.0, 40.2, 188.5], ['vend_pair', 32.2, 39.25, 188.5], ['shutter_a', 35.61, 39.28, 188.1], ['meters', 39.0, 38.75, 188.5],
  ['ac_stack', 27.12, 42.0, 264.5], ['shutter_b', 27.45, 45.2, 275], ['phone_box', 27.05, 48.9, 264.5],
  ['crates', 34.6, 52.55, 8.5], ['postboard', 36.8, 51.86, 8.1], ['vend_pair', 39.9, 51.85, 8.5],
  ['planter', 28.4, 28.6, 20], ['bench', 30.2, 28.0, 20], ['planter', 32.0, 27.4, 20], ['bench', 30.5, 29.1, 200], ['planter', 32.4, 28.7, 20], ['bins', 34.6, 27.2, 20],
  ['bench', 15.6, 46.6, 285], ['bench', 15.6, 51.4, 255], ['guide', 16.6, 41.0, 330], ['planter', 15.0, 54.6, 0],
  ['lamp', 31.6, 14.9, 180], ['lamp', 10.0, 25.4, 250], ['lamp', 2.0, 51.6, 254], ['busstop', 44.4, 15.1, 180],
];
// where the fragment hangs
export const FRAGMENT_AT = ['fragment', 16.8, 31.2, 210];

// lines of flags and small lamps over the street, from lamp to lamp: [x, z] on one side, [x, z] on the other, how far it
// sags (m). High over the traffic, and low enough to leave the 109 its sky
export const LINES = [[-60.4, 3.0, -46.4, -14.95, 0.9], [-60.4, 3.0, -66.6, -15.45, 0.7], [-80.0, 5.2, -76.3, -14.95, 0.8], [-95.0, 8.35, -96.6, -17.1, 1.0]];
export const LINE_H = 6.75;

// The shops' own lit signs and flags along here (the converter's, out of the city's common kit) are changed for the
// kit's lettered ones, standing where they stood: [x0, z0, x1, z1]
export const SHOP_BOX = [-126, -40, 48, 62];

// what gives light after dark, on the ground and on whoever stands by it: colour, strength, reach (m), how high and how
// far in front of the piece it hangs; and its pool on the paving (m across, 0: none)
export const GIVES = {
  lamp: ['#ff9d42', 0, 0, 0, 0, 9.5], shutter_a: ['#ffb05e', 0.5, 6.5, 2.1, 1.3, 3.6], shutter_b: ['#ffb05e', 0.5, 6.5, 2.1, 1.3, 3.6], walllamp: ['#ffa24a', 0.45, 6.5, 2.3, 0.8, 4],
  postboard: ['#ffc98f', 0.32, 5, 2, 0.8, 2.6], stall: ['#ff8a42', 0.45, 7, 1.9, 1.1, 4.5], vend_pair: ['#cfe4ff', 0.3, 4.5, 1.3, 0.9, 0], phone_box: ['#fff0d2', 0.3, 4.5, 1.9, 0.9, 3],
  chochin: ['#ff7a32', 0.5, 7, 1.7, 0.6, 4.5], pillar: ['#ffb05e', 0.3, 5, 2.2, 0.8, 3.4], gate: ['#ff5c9f', 0.5, 10, 3.6, 0, 7], gacha: ['#ff7fb4', 0.32, 4.5, 1.2, 0.8, 2.6],
  panel: ['#8fe6ee', 0.4, 6, 1.4, 0, 6], booth: ['#ffe2b0', 0.4, 5.5, 1.8, 0, 4.4], stairtrim: ['#ffb866', 0.5, 7.5, 2.9, 4.6, 6],
  glowpost: ['#4fd4e4', 0.4, 5.5, 0.9, 0.2, 5], blocks: ['#4fd4e4', 0.3, 4.5, 0.6, 0.9, 4.2], decks: ['#4fd4e4', 0, 0, 0, 0.6, 3.4], shelter: ['#ffe0b0', 0.34, 5.5, 2.3, 0.1, 4],
};
