import * as THREE from 'three';
import { buildPlant } from '../veg/foliage.js';
import { foliageAtlas } from '../veg/atlas.js';

// THE WORLD'S VEGETATION: which plant grows where, and the plants themselves.
//
// Species (built at start-up from bark tubes and leaf cards: src/render/veg) are picked per plant from
// where it stands: the climate of its latitude and longitude (tropics, deserts, the Mediterranean, temperate and
// boreal forest, Japan and East Asia), its height above the sea against the local tree line (firs and pines up the
// mountains, nothing above the line), and what placed it (a street tree, a park, a wood, the wild ground read from
// the satellite photo: osmWorker.js and streetProps.js). Each species is drawn at two levels of detail: the full
// plant near you, a dozen big cards further out.

// h: the plant's usual height in metres (each one varies ±25 %); kind: tree, shrub or grass
export const SPECIES = {
  oak: { h: 11, kind: 'tree' }, zelkova: { h: 10, kind: 'tree' }, ginkgo: { h: 12, kind: 'tree' },
  plane: { h: 14, kind: 'tree' }, birch: { h: 12, kind: 'tree' }, maple_jp: { h: 6, kind: 'tree' }, cherry_bloom: { h: 7, kind: 'tree' },
  cherry_leaf: { h: 7, kind: 'tree' }, pine_jp: { h: 8, kind: 'tree' }, fir: { h: 16, kind: 'tree' },
  cypress: { h: 12, kind: 'tree' }, olive: { h: 6, kind: 'tree' }, palm: { h: 12, kind: 'tree' },
  tropical: { h: 11, kind: 'tree' }, acacia: { h: 8, kind: 'tree' }, bamboo: { h: 9, kind: 'tree' },
  cactus: { h: 6, kind: 'shrub' }, scrub: { h: 1.3, kind: 'shrub' }, shrub: { h: 1.2, kind: 'shrub' },
  grass: { h: 0.7, kind: 'grass' }, flowering: { h: 1.1, kind: 'shrub' },
  // a metre or so of clipped hedge for a kerbside bed (shibuyaGreen.js)
  hedge_run: { pot: true, kind: 'shrub' }, hedge_bloom: { pot: true, kind: 'shrub' },
  // what grows in the street kit's boxes and pots: drawn at the size it was built, on the kit piece (streetProps.js)
  pot_box: { pot: true, kind: 'shrub' }, pot_long: { pot: true, kind: 'shrub' }, pot_door: { pot: true, kind: 'shrub' }, pot_tall: { pot: true, kind: 'shrub' }, pot_styro: { pot: true, kind: 'shrub' },
};

let kit = null, pending = null;
export function vegKit() { return kit; }
// (kept a promise: the plants were downloaded models before; now they're built here, at the first ask)
export function loadVeg() {
  if (pending) return pending;
  try {
    const map = foliageAtlas(), out = {};
    for (const [n, sp] of Object.entries(SPECIES)) { const { geo, far } = buildPlant(n); if (sp.pot) far.scale(far.userData.height / geo.userData.height, far.userData.height / geo.userData.height, far.userData.height / geo.userData.height); out[n] = { geo, far, map, h: sp.h ?? geo.userData.height, pot: sp.pot, kind: sp.kind, foliage: true }; }
    kit = out;
  } catch (e) { console.warn('vegetation failed to build', e); }
  pending = Promise.resolve(kit);
  return pending;
}

// ---------------------------------------------------------------- where what grows
// the tree line (m above the sea) at a latitude, from real ones: ~3800 m in the tropics, ~2600 m at Fuji's 35°,
// ~2000 m in the Alps, ~1000 m in southern Norway, the sea beyond 70°
const LINE = [[0, 3900], [25, 3800], [35, 2600], [46, 2000], [60, 1000], [70, 100], [90, 0]];
export function treeLine(lat) {
  const a = Math.abs(lat);
  for (let i = 1; i < LINE.length; i++) if (a <= LINE[i][0]) {
    const [a0, h0] = LINE[i - 1], [a1, h1] = LINE[i];
    return h0 + (h1 - h0) * (a - a0) / (a1 - a0);
  }
  return 0;
}
// the climate at (lat, lon): one of tropical, savanna, desert, med, temperate, boreal, tundra; and east Asia
export function climate(lat, lon) {
  const a = Math.abs(lat);
  const asia = lon > 95 && lon < 150 && lat > 18 && lat < 50;
  const japan = lon > 128 && lon < 146.5 && lat > 30 && lat < 46;
  let c;
  // (with the treeless islands of the cold seas: Iceland, the Faroes, southern Greenland, the Falklands, South Georgia)
  if (a > 66 || (lat > 61 && lon > -56 && lon < -6) || (lat < -50 && lon > -62)) c = 'tundra';
  else if (a > 52) c = 'boreal';
  // deserts: the Sahara and Arabia, the US south-west and northern Mexico, inner Australia, the Atacama
  else if ((lat > 15 && lat < 32 && lon > -17 && lon < 60) || (lat > 23 && lat < 37 && lon > -118 && lon < -103) ||
    (lat > -32 && lat < -20 && lon > 118 && lon < 146) || (lat > -27 && lat < -18 && lon > -71 && lon < -68)) c = 'desert';
  // the Mediterranean, California's coast, central Chile, the Cape, south-west Australia
  else if ((lat > 30 && lat < 45 && lon > -10 && lon < 40) || (lat > 32 && lat < 41 && lon > -124 && lon < -117) ||
    (lat > -38 && lat < -30 && lon > -73 && lon < -70) || (lat > -35 && lat < -31 && lon > 17 && lon < 21) ||
    (lat > -36 && lat < -30 && lon > 114 && lon < 119)) c = 'med';
  // the African savanna
  else if (lat > -22 && lat < 15 && lon > -17 && lon < 45 && !(lat > -5 && lat < 5 && lon < 30)) c = 'savanna';
  else if (a < 27) c = 'tropical'; // (with the subtropical coasts: Miami, Hong Kong, Taipei)
  else c = 'temperate';
  return { c, asia, japan, lat, lon };
}

// pick a species for a plant at (ctx: climate(), elev m, wet 0..1 how green the ground is) placed as habitat
// ('street', 'park', 'conifer', 'shrub', 'wood', 'wild', 'grass'), r a random number 0..1; null: nothing grows here.
// season: the blossom fortnight 0..1 (osmLayer.js season) for Japan's cherries
export function speciesFor(ctx, elev, habitat, r, season = 0) {
  const K = kit;
  if (!K) return null;
  const has = (n) => !!K[n];
  const one = (list) => { // weighted [[name, w], ...], only the generated ones
    const L = list.filter(([n, w]) => w > 0 && has(n));
    let s = L.reduce((a, [, w]) => a + w, 0) * r;
    for (const [n, w] of L) if ((s -= w) <= 0) return n;
    return L.length ? L[L.length - 1][0] : null;
  };
  const line = treeLine(ctx.lat), up = elev / Math.max(1, line); // 1 at the tree line
  if (habitat === 'grass') return up > 1.25 ? null : has('grass') ? 'grass' : null;
  // (shrub: the clipped hedge in its planter box, for streets only; everywhere else the loose scrub)
  if (habitat === 'planter') return one([['shrub', 3], ['flowering', 1.2]]);
  if (habitat === 'shrub') {
    if (ctx.c === 'desert' && up < 0.6) return one([['scrub', 3], ['cactus', ctx.lon < -100 && ctx.lon > -118 ? 1.5 : 0]]);
    return one([['scrub', 1], ['flowering', ctx.c === 'tundra' || ctx.c === 'boreal' ? 0.1 : 0.5]]);
  }
  // trees: none above the line; near it, only the hardy mountain conifers, stunted
  if (up > 1.0) return null;
  // (the woods on the map of the treeless north are knee-high scrub for the most part)
  if (ctx.c === 'tundra' && habitat !== 'street' && (r * 7) % 1 > 0.2) return null;
  const cherry = season > 0.05 ? 'cherry_bloom' : 'cherry_leaf';
  const mountain = up > 0.4 || (habitat === 'conifer' && up > 0.25);
  if (ctx.japan) {
    if (mountain && habitat !== 'street') return one([['fir', 4], ['pine_jp', 2], ['birch', up > 0.7 ? 1 : 0]]);
    if (habitat === 'street') return one([['zelkova', 3], ['ginkgo', 3], [cherry, 2.5], ['maple_jp', 0.6]]);
    if (habitat === 'park') return one([[cherry, 4], ['pine_jp', 2], ['maple_jp', 2], ['zelkova', 1.5], ['ginkgo', 1]]);
    if (habitat === 'conifer') return one([['pine_jp', 3], ['fir', 2]]);
    // woods and the wild: mixed broadleaf and pine in the lowlands, bamboo groves in the south
    return one([['zelkova', 2], ['oak', 2], ['pine_jp', 2.5], ['fir', 1 + up * 3], ['maple_jp', 0.4], ['bamboo', ctx.lat < 38 && up < 0.2 ? 1.2 : 0], [cherry, 0.5]]);
  }
  // (never a fir on a street: its skirt of low branches hangs over the whole pavement and the road)
  if (habitat === 'street' && (mountain || ctx.c === 'boreal' || ctx.c === 'tundra')) return one([['birch', 3], ['oak', ctx.c === 'tundra' ? 0 : 2], ['zelkova', ctx.c === 'tundra' ? 0 : 1]]);
  if (mountain) return one([['fir', 5], ['birch', ctx.c === 'boreal' || ctx.c === 'temperate' ? 1 : 0], ['pine_jp', ctx.asia ? 1 : 0]]);
  switch (ctx.c) {
    case 'tundra': return one([['birch', 5], ['fir', 1]]);
    case 'boreal': return one([['fir', 4], ['birch', 3]]);
    case 'desert': return habitat === 'street' || habitat === 'park' ? one([['palm', 4], ['olive', 1]]) : one([['acacia', 1], ['palm', 0.4]]);
    case 'med': return habitat === 'street' ? one([['plane', 2.5], ['oak', 1], ['palm', 1.5], ['olive', 1], ['cypress', 0.6]]) : one([['olive', 3], ['cypress', 2], ['oak', 1.5], ['pine_jp', 0.8], ['palm', habitat === 'park' ? 1 : 0]]);
    case 'savanna': return one([['acacia', 5], ['tropical', 1], ['palm', habitat === 'street' ? 2 : 0.3]]);
    case 'tropical': return one([['palm', habitat === 'street' ? 4 : 2], ['tropical', 4], ['bamboo', ctx.asia ? 1 : 0]]);
    default: // temperate
      if (habitat === 'conifer') return one([['fir', 3], ['pine_jp', ctx.asia ? 1 : 0]]);
      if (ctx.asia) return one([['zelkova', 2], ['ginkgo', habitat === 'street' ? 3 : 1], ['oak', 1], ['maple_jp', 1], ['bamboo', habitat === 'wild' && ctx.lat < 33 ? 1 : 0]]);
      // (the plane is the street tree of Paris, London and New York; New York mixes in ginkgos and honey locusts)
      if (habitat === 'street') return one([['plane', 6], ['oak', 1], ['zelkova', 1], ['ginkgo', ctx.lon < -30 ? 2 : 0.3], ['birch', 0.4]]);
      return one([['oak', 4], ['plane', habitat === 'park' ? 2 : 0], ['zelkova', 2], ['birch', Math.abs(ctx.lat) > 45 ? 2 : 0.6], ['ginkgo', habitat === 'street' ? 0.6 : 0], ['fir', habitat === 'wild' && Math.abs(ctx.lat) > 42 ? 1.5 : 0]]);
  }
}

// how thickly the wild ground grows, from the satellite photo's colour there (rgb 0..1) and the city mask:
// { trees: per 100 m², shrubs, grass } (deep green: forest; pale green: meadow with a few trees; brown: dry scrub;
// grey or white: rock and snow, nothing)
export function wildDensity(rgb, urban, elev, ctx, steep) {
  const [r, g, b] = rgb;
  const lum = 0.3 * r + 0.59 * g + 0.11 * b, green = g - Math.max(r, b);
  if (urban > 0.3 || lum > 0.55 || steep > 0.85) return null;
  const up = elev / Math.max(1, treeLine(ctx.lat));
  let trees = 0, shrubs = 0, grass = 0;
  if (green > 0.015) {
    // dark green is forest (canopy), lighter green open grassland
    const forest = THREE.MathUtils.clamp((0.3 - lum) / 0.15, 0, 1);
    trees = forest * 0.9 + 0.06;
    shrubs = 0.15 + forest * 0.2;
    grass = (1 - forest) * 2.5;
  } else if (r > b + 0.02) { // brown: dry ground
    // (open desert is bare: a tuft here and there)
    const bare = ctx.c === 'desert';
    trees = bare ? 0 : ctx.c === 'savanna' ? 0.06 : 0.015;
    shrubs = bare ? 0.015 : 0.3; grass = bare ? 0.02 : 0.8;
  } else return null; // grey: rock, concrete, water's edge
  if (up > 0.85) { trees *= Math.max(0, (1.0 - up) / 0.15); grass *= 0.6; }
  if (up > 1.0) { shrubs *= 0.4; }
  trees *= 1 - steep * 0.6;
  if (ctx.c === 'tundra') trees *= 0.06; // (dwarf birch in the hollows, no forest)
  return { trees, shrubs, grass };
}
