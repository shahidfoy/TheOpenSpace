// CHRISTOPHER STREET, WEST VILLAGE: the fifty metres you land in, set by hand (src/render/osm/cityStretch.js says how a
// site is written; the pieces are blender/build_newyork_kit.py's).
//
// The street runs straight and a little off north, so it is laid out along itself: s metres down it (south), o metres
// across from its middle (west is minus), and turned from it (0 looks down the street, 90 east, 180 up it, 270 west). The
// kerbs lie at 3.4, the walls between 5.8 and 6.9: pavements of three metres at most, so what stands at the kerb is slim,
// and where something deep stands at a wall there is nothing at the kerb across from it: 1.8 m stay free.
// You land at s 15, o -4.6, looking up the street.
const at = (s, o) => [-7.39 + 0.2119 * s + 0.9774 * o, 4.15 + 0.9774 * s - 0.2119 * o];
const put = ([kind, s, o, turn, up]) => { const [x, z] = at(s, o); return [kind, x, z, turn + 12.2, up || 0]; };

const KIND = {
  lamp: { box: [0.3, 0.3, 5.6, 0], big: true, lamp: 5, out: 1.2 },
  globe: { box: [0.24, 0.24, 3.5, 0], big: true, light: { h: 3.1, color: '#ffbe74', k: 0.5, r: 8, out: 0 } },
  hydrant: { box: [0.24, 0.28, 0.9, 0] }, basket: { box: [0.36, 0.36, 1, 0] }, mailbox: { box: [0.35, 0.31, 1.3, 0], big: true }, meter: { box: [0.18, 0.16, 1.6, 0] },
  signs: { box: [0.1, 0.1, 3.3, 0], big: true }, stack: { box: [0.48, 0.48, 2.4, 0], big: true, steam: 2.3 },
  newsstand: { box: [1.52, 0.74, 2.6, 0.1], big: true, light: { h: 1.9, color: '#ffb35a', k: 0.75, r: 9, out: 1.2 } },
  cart: { box: [0.92, 0.48, 1.6, 0], big: true, light: { h: 1.9, color: '#ffb04e', k: 0.6, r: 8, out: 0.9 }, steam: 1.35 },
  board: { box: [0.32, 0.38, 1.1, 0] }, produce: { box: [1.2, 0.62, 1.1, 0.02], big: true },
  // (you walk under it: solid at its posts)
  shed_a: { posts: [[-1.45, -1.15, 0.13, 0.13, 2.7], [-1.45, 1.15, 0.13, 0.13, 2.7]], big: true, light: { h: 2.5, color: '#ffc07a', k: 0.45, r: 7, out: 0 } },
  shed_b: { posts: [[-1.45, -1.15, 0.13, 0.13, 2.7], [-1.45, 1.15, 0.13, 0.13, 2.7], [1.45, -1.15, 0.13, 0.13, 2.7], [1.45, 1.15, 0.13, 0.13, 2.7]], big: true, light: { h: 2.5, color: '#ffc07a', k: 0.45, r: 7, out: 0 } },
  bookshop: { box: [1.66, 0.23, 3.1, 0.23], wall: true, big: true, light: { h: 1.9, color: '#ffae55', k: 0.6, r: 9, out: 1.3 } },
  stoop: { box: [0.9, 0.75, 1.1, 0.75], wall: true, big: true, light: { h: 2.4, color: '#ffbf78', k: 0.42, r: 6.5, out: 1 } },
  stoop_b: { box: [0.9, 0.75, 1.1, 0.75], wall: true, big: true, light: { h: 2.4, color: '#ffbf78', k: 0.42, r: 6.5, out: 1 } },
  tub: { box: [0.35, 0.35, 1.5, 0], big: true }, pots: { box: [0.55, 0.26, 0.8, 0] },
  winbox: { wall: true, big: true }, bills: { wall: true, big: true }, standpipe: { wall: true }, hatch: {},
  garland_a: { wall: true, big: true }, garland_b: { wall: true, big: true }, garland_c: { wall: true, big: true },
};

const PLACES = [
  // ---- the west pavement, up the street from where you land: past the nail bar and the noodle shop
  ['mailbox', 11.0, -3.85, 270], ['basket', 10.1, -3.85, 90], ['lamp', 9.2, -3.8, 90], ['meter', 4.5, -3.65, 270], ['hydrant', 2.2, -3.8, 90],
  ['winbox', 3.42, -6.14, 86.7, 0.45],
  // the bare brick between the money changer's door and the corner: a bookshop's window
  ['bookshop', -2.0, -5.84, 86.7], ['globe', -4.4, -3.8, 90],
  // the corner of the passage, the two shops beyond it
  ['bills', -3.93, -8.78, 178], ['hatch', -11.2, -5.2, 90], ['lamp', -12.2, -3.8, 90], ['meter', -15.4, -3.65, 270], ['globe', -17.6, -3.8, 90],

  // ---- the east pavement, coming down: the restaurant, then the shed over the corner shop
  ['signs', -20.2, 4.0, 0], ['stack', -13.2, 3.95, 270], ['shed_a', -10.6, 4.95, 270], ['shed_b', -7.6, 4.95, 270],
  ['cart', -1.3, 4.1, 270], ['winbox', -0.8, 6.58, 270, 0.45],
  ['winbox', 2.15, 6.62, 272.8, 0.45], ['stoop', 4.1, 6.71, 272.8], ['newsstand', 6.72, 6.14, 272.8],
  ['stoop_b', 9.73, 6.91, 270], ['standpipe', 11.0, 6.91, 270], ['winbox', 12.6, 6.91, 270, 0.45],
  // the coffee shop (its tables, like the noodle shop's and the restaurant's, are the map's: 1.75 m out from the
  // awnings at s 17, 7 and -15.7; nothing at the kerb beside them)
  ['tub', 13.9, 6.45, 270], ['lamp', 19.6, 3.8, 270], ['meter', 21.4, 3.65, 90], ['basket', 22.4, 3.85, 270],
].map(put);

// bulbs over the street, from wall to wall and to the lamps, between the crowns of the trees
const LINES = [
  [9.2, -3.8, 7.4, 6.8, 0.5, 5.3, 5.2], [9.2, -3.8, 16.6, 6.85, 0.6, 5.3, 5.2], [4.9, -6.15, 6.8, 6.8, 0.6, 5.4, 5.2],
  [-3.7, -5.75, -4.9, 6.5, 0.6, 5.2, 5.4], [-3.75, -7.4, -6.5, -7.8, 0.2, 3.7, 3.7], [-3.9, -9.6, -6.6, -10, 0.2, 3.7, 3.7],
].map(([s0, o0, s1, o1, sag, h0, h1]) => [...at(s0, o0), ...at(s1, o1), sag, h0, h1]);

// the map's own: the sign that stood where you land, and the tub by the letter box
const CLEAR = [[15, -4.6, 2.4], [11.05, -4.04, 0.9]].map(([s, o, r]) => [...at(s, o), r]);

export default { id: 'newyork', lat: 40.7347, lon: -74.003, kit: 'newyork_kit.glb', KIND, PLACES, LINES, LINE_H: 5.3, CLEAR };
