// COVENT GARDEN, where you land in London: some sixty metres of the piazza's north-west side, from the corner by King
// Street past the end of James Street, set by hand on the map (src/render/osm/cityStretch.js puts it up; the pieces come
// from blender/build_london_kit.py). What each entry means is told at the head of cityStretch.js.
//
// No car comes here: people walk down the middle, three and a half metres either side of the line. So everything stands
// in two bands, along the brick side with near two metres left before the shop doors, and along the market side clear of
// its arcade; James Street's mouth stays open. There is no bus stop for the same reason. At night the lanterns, barrows
// and kiosk are islands of warm light, and the bulbs over the lane tie them together.
const GLOW = 0xffb45e;

const SHOP = { wall: true, big: true, light: { h: 0.9, color: GLOW, k: 0.4, r: 5, out: 0.8 } }; // (its board, under three small lamps)
const KIND = {
  lamp: { box: [0.28, 0.28, 4.9, 0], big: true, lamp: 4.4 },
  lamp_b: { box: [0.28, 0.28, 4.9, 0], big: true, light: { h: 4.2, color: GLOW, k: 0.5, r: 7, out: 0.3 } }, // (at the landing: the full lamp turned the cobbles orange)
  phone_box: { box: [0.5, 0.5, 2.7, 0], big: true, light: { h: 2.1, color: 0xffd9a0, k: 0.3, r: 4, out: 0.7 } },
  pillar_box: { box: [0.29, 0.29, 1.55, 0], big: true },
  bollard: { box: [0.15, 0.15, 1.03, 0] },
  barrow_flowers: { box: [1.25, 0.98, 2.5, -0.05], big: true, light: { h: 1.9, color: GLOW, k: 0.5, r: 6, out: 0.7 } },
  barrow_fruit: { box: [1.25, 0.95, 2.5, -0.02], big: true, light: { h: 1.9, color: GLOW, k: 0.5, r: 6, out: 0.7 } },
  kiosk: { box: [1.16, 0.98, 3.4, 0.1], big: true, light: { h: 1.9, color: GLOW, k: 0.6, r: 7, out: 1.2 } },
  pub_post: { box: [0.24, 0.24, 4.4, 0], big: true, light: { h: 3.4, color: GLOW, k: 0.35, r: 5, out: 0.5 } },
  pub_bench: { box: [0.86, 0.82, 0.8, 0], big: true, light: { h: 1.1, color: GLOW, k: 0.2, r: 3, out: 0 } },
  cask: { box: [0.38, 0.38, 0.97, 0] },
  cafe: { box: [0.88, 0.36, 0.9, 0] },
  busker: { box: [0.95, 0.6, 1.4, 0.12] },
  guide: { box: [0.3, 0.2, 3.3, 0], big: true },
  bench: { box: [0.88, 0.34, 0.95, 0] },
  bins: { box: [0.6, 0.3, 1.12, 0] },
  railing: { box: [1.04, 0.07, 1.2, 0], big: true },
  planter: { box: [0.42, 0.42, 1.8, 0], big: true },
  trough: { box: [0.9, 0.3, 0.8, 0], big: true },
  crates: { box: [0.74, 0.28, 0.7, 0] },
  aboard_a: { box: [0.32, 0.34, 1.08, 0] }, aboard_b: { box: [0.32, 0.34, 1.08, 0] },
  wall_lantern: { wall: true, big: true, light: { h: 0.2, color: GLOW, k: 0.35, r: 5, out: 0.6 } },
  wall_basket: { wall: true, big: true },
  shop_a: SHOP, shop_b: SHOP, shop_c: SHOP, shop_d: SHOP,
  wall_hook: { wall: true, big: true },
  garland_a: { wall: true, big: true }, garland_b: { wall: true, big: true }, garland_c: { wall: true, big: true },
};

// [kind, metres east, metres south, which way its front looks (0 south, 90 east), how high it is hung]
const PLACES = [
  // ---- the brick side, going north-east: the pub at the corner, its board, its benches and casks
  ['lamp', -12.38, 16.18, 35], ['pub_post', -4.16, 10.65, 305], ['pub_bench', -6.96, 11.88, 39],
  ['pub_bench', -9.48, 13.53, 30], ['cask', -11.1, 15.04, 0], ['cask', -5.78, 10.44, 40],
  ['aboard_a', -3.24, 9.88, 105], ['trough', -14.92, 17.6, 35],
  // ---- bollards along the kerb, and the flower barrow with its stock behind it
  ['bollard', -1.71, 8.92, 0], ['bollard', -0.4, 8.0, 0], ['bollard', 0.91, 7.08, 0], ['bollard', 2.22, 6.16, 0],
  ['lamp_b', 6.08, 3.32, 35], ['aboard_b', 7.48, 2.34, 115], ['barrow_flowers', 9.37, 0.52, 35],
  ['crates', 11.08, -1.05, 43], ['planter', 12.78, -1.75, 35], ['bench', 14.05, -3.26, 35],
  ['planter', 17.69, -5.2, 35],
  // ---- the market side: a player's pitch, the fruit barrow, the red boxes
  ['trough', 0.29, 20.47, 215], ['busker', 2.28, 17.73, 223], ['planter', 4.28, 15.71, 215],
  ['barrow_fruit', 6.4, 13.85, 215], ['crates', 8.54, 12.72, 209], ['trough', 10.99, 11.0, 215],
  ['phone_box', 13.14, 9.36, 215], ['phone_box', 14.29, 8.56, 215], ['pillar_box', 15.48, 7.47, 215],
  ['bins', 16.93, 6.58, 215], ['guide', 18.39, 5.18, 215], ['railing', 16.88, 8.94, 215],
  ['railing', 18.59, 7.73, 215], ['railing', 20.31, 6.52, 215],
  // ---- the tea kiosk and its tables
  ['lamp', 20.67, 3.21, 215], ['kiosk', 23.87, 2.19, 215], ['cafe', 26.13, 0.72, 227], ['cafe', 27.84, -0.85, 195],
  ['planter', 29.31, -1.88, 215], ['trough', 31.23, -2.99, 215], ['lamp', 32.94, -5.41, 215],
  ['bench', 35.37, -6.14, 215],
  // ---- James Street's mouth: bollards either side, nothing in it
  ['bollard', 17.96, -7.6, 0], ['bollard', 17.05, -8.91, 0], ['bollard', 29.2, -15.25, 0],
  ['bollard', 28.28, -16.56, 0],
  // ---- on the brick wall, over the shopfronts
  ['wall_basket', -10.51, 11.0, 35, 4.75], ['wall_lantern', -7.57, 8.93, 35, 4.5],
  ['wall_basket', -4.62, 6.86, 35, 4.75], ['wall_lantern', -0.78, 4.16, 35, 4.5],
  ['wall_basket', 1.1, 2.84, 35, 4.75], ['wall_basket', 7.15, -1.42, 35, 4.75],
  ['wall_lantern', 8.55, -2.39, 35, 4.5], ['wall_basket', 12.88, -5.44, 35, 4.75],
  // ---- the market's shop names, in the band between its brick and its open front, and the hooks the strings are tied to
  ['shop_a', 6.06, 17.81, 215, 2.88], ['shop_b', 10.36, 14.71, 215, 2.88], ['shop_c', 14.67, 11.62, 215, 2.88],
  ['shop_d', 18.97, 8.52, 215, 2.88], ['shop_a', 23.27, 5.43, 215, 2.88], ['shop_b', 27.57, 2.33, 215, 2.88],
  ['shop_c', 32.99, -2.74, 215, 2.88], ['shop_d', 39.63, -6.34, 215, 2.88], ['shop_a', 43.93, -9.43, 215, 2.88],
  ['shop_b', 48.23, -12.53, 215, 2.88], ['shop_c', 52.53, -15.62, 215, 2.88], ['shop_d', 56.84, -18.72, 215, 2.88],
  ['shop_a', 61.14, -21.81, 215, 2.88], ['wall_hook', 8.39, 16.16, 215, 5.0], ['wall_hook', 17.15, 9.85, 215, 5.0],
  ['wall_hook', 24.62, 4.48, 215, 5.0], ['wall_hook', 46.05, -10.93, 215, 5.0],
];

// the strings of bulbs, from the brick wall to the edge of the market's roof and back, and one over the pub's benches
const LINES = [
  [-2.95, 5.76, 8.26, 15.98, 0.7, 6.2, 5.0],
  [3.84, 0.99, 8.26, 15.98, 0.7, 6.2, 5.0],
  [3.84, 0.99, 17.03, 9.67, 0.7, 6.2, 5.0],
  [10.71, -3.84, 17.03, 9.67, 0.7, 6.2, 5.0],
  [10.71, -3.84, 24.5, 4.3, 0.7, 6.2, 5.0],
  [31.57, -18.5, 45.93, -11.11, 0.7, 6.6, 5.0],
  [43.34, -26.78, 45.93, -11.11, 0.7, 6.6, 5.0],
  [-12.38, 16.18, -4.16, 10.65, 0.45, 3.95, 3.95],
];

export default { id: 'london', lat: 51.5122, lon: -0.1235, kit: 'london_kit.glb', KIND, PLACES, LINES, LINE_H: 5 };
