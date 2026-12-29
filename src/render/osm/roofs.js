import { lin } from './palettes.js';

// WHAT ROOFS ARE MADE OF, by where they stand. One list of five colours used to cover the whole world, and red and navy
// roofs stood in Tokyo, Marrakech and Paris alike. Here every part of the world has its own mix of materials, each with
// the colours it weathers to; the shader (shading/roof.js) draws each one's tiles, slates, seams or sheets.
// The colours are display colour and look dull written down: the street's light and grading take them a good way back up.

// on a slope (style 20) and on the flat (style 21); the numbers are the shader's
export const PITCH = { wave: 0, shingle: 1, slate: 2, plain: 3, barrel: 4, seam: 5, corrugated: 6 };
export const FLAT = { gravel: 0, membrane: 1, white: 2, bitumen: 3, coated: 4, pavers: 5, concrete: 6, zinc: 7 };

const C = {
  kawara: [[0.52, 0.525, 0.52], [0.44, 0.445, 0.44], [0.37, 0.37, 0.37], [0.58, 0.58, 0.57], [0.45, 0.4, 0.36]], // smoked silver to charcoal, the odd brown glaze
  asphalt: [[0.49, 0.485, 0.475], [0.4, 0.4, 0.395], [0.53, 0.48, 0.43], [0.45, 0.4, 0.36], [0.57, 0.555, 0.53]],
  slate: [[0.45, 0.455, 0.455], [0.5, 0.495, 0.485], [0.4, 0.4, 0.4], [0.53, 0.51, 0.495]],
  clay: [[0.5, 0.42, 0.37], [0.45, 0.38, 0.34], [0.53, 0.45, 0.39], [0.41, 0.355, 0.325]], // old tile: brown before it is red
  terracotta: [[0.6, 0.465, 0.38], [0.56, 0.43, 0.355], [0.63, 0.51, 0.42], [0.52, 0.41, 0.345]],
  pantile: [[0.53, 0.43, 0.37], [0.47, 0.39, 0.345], [0.37, 0.355, 0.345], [0.55, 0.455, 0.39]],
  metal: [[0.57, 0.57, 0.565], [0.44, 0.44, 0.435], [0.42, 0.38, 0.35], [0.43, 0.465, 0.435], [0.52, 0.515, 0.5]],
  iron: [[0.56, 0.555, 0.54], [0.5, 0.45, 0.41], [0.46, 0.39, 0.345], [0.52, 0.51, 0.49]],
  painted: [[0.52, 0.515, 0.5], [0.38, 0.385, 0.38], [0.6, 0.58, 0.54], [0.42, 0.44, 0.41], [0.46, 0.38, 0.35]],
  grey: [[0.6, 0.6, 0.59], [0.53, 0.53, 0.52], [0.65, 0.645, 0.625]],
  gravel: [[0.6, 0.585, 0.56], [0.55, 0.54, 0.52], [0.65, 0.63, 0.59]],
  black: [[0.33, 0.33, 0.325], [0.38, 0.375, 0.365], [0.29, 0.29, 0.29]],
  white: [[0.74, 0.735, 0.715], [0.69, 0.685, 0.665]],
  coat: [[0.5, 0.555, 0.505], [0.59, 0.59, 0.575], [0.47, 0.52, 0.485], [0.55, 0.55, 0.54]], // waterproof paint, green or grey
  concrete: [[0.61, 0.6, 0.58], [0.55, 0.54, 0.525], [0.67, 0.655, 0.63]],
  sand: [[0.62, 0.565, 0.49], [0.57, 0.515, 0.45], [0.66, 0.62, 0.55]],
  paver: [[0.61, 0.54, 0.47], [0.62, 0.595, 0.55], [0.58, 0.51, 0.455]],
};
for (const k in C) C[k] = C[k].map(lin);
export const ZINC = lin([0.52, 0.515, 0.5]), LEAD = lin([0.45, 0.445, 0.43]), COPPER = lin([0.42, 0.485, 0.45]);

// a place's mix: [material, colours, share]; homes: the share of small houses that have a slope over them at all
const P = PITCH, F = FLAT;
const MIX = {
  japan: { homes: 1, pitched: [[P.wave, C.kawara, 45], [P.shingle, C.asphalt, 35], [P.seam, C.metal, 20]], flat: [[F.coated, C.coat, 45], [F.concrete, C.concrete, 25], [F.membrane, C.grey, 30]] },
  eastAsia: { homes: 0.7, pitched: [[P.wave, C.kawara, 60], [P.corrugated, C.painted, 25], [P.barrel, C.clay, 15]], flat: [[F.concrete, C.concrete, 50], [F.coated, C.coat, 35], [F.membrane, C.grey, 15]] },
  tropics: { homes: 0.75, pitched: [[P.corrugated, C.iron, 55], [P.barrel, C.terracotta, 30], [P.corrugated, C.painted, 15]], flat: [[F.concrete, C.concrete, 65], [F.coated, C.coat, 15], [F.white, C.white, 20]] },
  southAsia: { homes: 0.2, pitched: [[P.corrugated, C.iron, 60], [P.barrel, C.terracotta, 40]], flat: [[F.concrete, C.concrete, 65], [F.pavers, C.paver, 20], [F.white, C.white, 15]] },
  desert: { homes: 0.08, pitched: [[P.barrel, C.terracotta, 60], [P.corrugated, C.iron, 40]], flat: [[F.concrete, C.sand, 60], [F.pavers, C.paver, 20], [F.white, C.white, 20]] },
  uk: { homes: 1, pitched: [[P.slate, C.slate, 55], [P.plain, C.clay, 30], [P.wave, C.pantile, 15]], flat: [[F.bitumen, C.black, 35], [F.gravel, C.gravel, 30], [F.membrane, C.grey, 35]] },
  france: { homes: 1, pitched: [[P.slate, C.slate, 50], [P.plain, C.clay, 35], [P.seam, C.metal, 15]], flat: [[F.gravel, C.gravel, 55], [F.zinc, [ZINC], 25], [F.membrane, C.grey, 20]] },
  mediterranean: { homes: 0.9, pitched: [[P.barrel, C.terracotta, 100]], flat: [[F.pavers, C.paver, 50], [F.gravel, C.gravel, 25], [F.membrane, C.grey, 25]] },
  europe: { homes: 1, pitched: [[P.wave, C.pantile, 45], [P.plain, C.clay, 30], [P.slate, C.slate, 25]], flat: [[F.gravel, C.gravel, 45], [F.bitumen, C.black, 30], [F.membrane, C.grey, 25]] },
  north: { homes: 1, pitched: [[P.seam, C.metal, 50], [P.wave, C.pantile, 25], [P.shingle, C.asphalt, 25]], flat: [[F.bitumen, C.black, 50], [F.gravel, C.gravel, 30], [F.membrane, C.grey, 20]] },
  america: { homes: 1, pitched: [[P.shingle, C.asphalt, 82], [P.seam, C.metal, 12], [P.slate, C.slate, 6]], flat: [[F.gravel, C.gravel, 35], [F.white, C.white, 25], [F.bitumen, C.black, 25], [F.membrane, C.grey, 15]] },
  sunbelt: { homes: 0.9, pitched: [[P.barrel, C.terracotta, 50], [P.shingle, C.asphalt, 50]], flat: [[F.white, C.white, 50], [F.gravel, C.gravel, 50]] },
  latin: { homes: 0.6, pitched: [[P.barrel, C.terracotta, 60], [P.corrugated, C.iron, 40]], flat: [[F.concrete, C.concrete, 65], [F.pavers, C.paver, 20], [F.white, C.white, 15]] },
  africa: { homes: 0.95, pitched: [[P.corrugated, C.iron, 65], [P.corrugated, C.painted, 25], [P.barrel, C.terracotta, 10]], flat: [[F.concrete, C.concrete, 75], [F.membrane, C.grey, 25]] },
  oceania: { homes: 1, pitched: [[P.corrugated, C.painted, 55], [P.wave, C.pantile, 45]], flat: [[F.white, C.white, 30], [F.membrane, C.grey, 40], [F.gravel, C.gravel, 30]] },
};
// which mix a place has
export function roofPlace(lat, lon) {
  if (lon > 128.5 && lon < 146.5 && lat > 24 && lat < 46) return 'japan';
  if (lon < -30) return lat > 49 ? 'north' : lat > 24.4 && !(lat < 32.5 && lon > -117.2 && lon < -97.5) ? ((lon < -108 && lat < 38.2) || lat < 28.7 ? 'sunbelt' : 'america') : 'latin';
  if (lat < -10 && lon > 110) return 'oceania';
  if (lon > 95 && lat > 21) return lat > 49 ? 'north' : 'eastAsia';
  if (lon > 90) return 'tropics';
  if (lon > 60 && lat < 35) return 'southAsia';
  if (lat > 12 && lat < (lon < 11.6 ? 37.6 : lon < 26 ? 34.5 : 36) && lon < 62) return !(lon < 11.6) || lat < 36 || lon > -2 ? 'desert' : 'mediterranean';
  if (lat <= 12) return 'africa';
  if (lon > -11 && lon < 1.9 && lat > 49.9 && lat < 59) return 'uk';
  if (lat > 55.5 || (lon > 30 && lat > 48)) return 'north';
  if (lat < 44.6 || (lon > 6.6 && lon < 13.9 && lat < 45.9)) return 'mediterranean';
  if (lon < 7.6 && lat < 51.1) return 'france';
  return 'europe';
}
export const roofMix = (lat, lon) => MIX[roofPlace(lat, lon)];

// numbers off a building's hash, each their own
const roll = (hash, k) => { let h = Math.imul((hash | 0) ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// one of a mix's materials: { kind, colour, seed }
export function pickRoof(list, hash) {
  let n = 0; for (const m of list) n += m[2];
  let r = roll(hash, 1) * n, i = 0;
  while (i < list.length - 1 && (r -= list[i][2]) >= 0) i++;
  const [kind, cols] = list[i];
  return { kind, colour: cols[Math.floor(roll(hash, 2) * cols.length)], seed: roll(hash, 3) };
}
export const hasSlope = (mix, hash) => roll(hash, 4) < mix.homes;
export const isHip = (hash) => roll(hash, 5) < 0.5;
// a church's or a tower's: slate, lead or green copper in the north, the place's own tiles where those are clay
export function spireRoof(mix, hash) {
  const own = mix.pitched[0], r = roll(hash, 6), seed = roll(hash, 3);
  if (own[0] === PITCH.barrel) return { kind: own[0], colour: own[1][hash % own[1].length], seed };
  return r < 0.6 ? { kind: PITCH.slate, colour: C.slate[hash % C.slate.length], seed } : { kind: PITCH.seam, colour: r < 0.82 ? LEAD : COPPER, seed };
}

// where a point p of a slope is on it, in metres: along the eave from o, and up the slope from the height y0. n: its normal
// (the shader takes the same two directions from the normal: along = up x n)
export function slopeUV(p, n, o, y0) {
  const l = Math.hypot(n[0], n[2]) || 1;
  return [((p[0] - o[0]) * n[2] - (p[2] - o[1]) * n[0]) / l, (p[1] - y0) / l];
}
// the material and how long the slope is from eave to ridge (0: no ridge to draw), in one number
export const packSlope = (kind, len) => kind + 16 * Math.min(4000, Math.round(len * 20));
