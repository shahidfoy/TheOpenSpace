// HIGHWAYS IN A CUT: where a real highway runs in a trench under the streets, which the terrain data (a point every 60 m)
// doesn't know. Without this the map's roads came out the other way round: the highway up on columns through the houses.
//   lat, lon, turn   the place's own frame: s runs along the cut, c across it to the left of the way s goes, in metres;
//                    s points to 90 + turn degrees on the compass
//   floor            the carriageway's height over the sea along it [s, y]
//   lo, hi           the faces of its two walls [s, c]
//   cover            the stretches with a roof at street level (the avenues' bridges, the houses' platforms, tunnels)
//   bore             the covered stretch that lies under the ground itself, streets and houses on it
//   cross            the stretches of the roof that are streets (the rest are platforms: nothing of the map grows there)
//   main             from and to where the motorway's own lanes keep to the floor, and where they let go of it again
//   ways             the slip roads, and the lanes past the cut's ends: { p: [s, c, y] ..., fade: [from, to] in s }
//   bars             the barriers between carriageways, columns on them under the roofs: { p: [s, c] ..., from, to }
//   towers           what stands on the platforms (render/osm/roadCut.js)
export const CUTS = [
  // The Trans-Manhattan Expressway (I-95), New York, and the four Bridge Apartments of 1964 on their platforms over it,
  // between 178th and 179th Streets; from its tunnel under the bus station to Amsterdam Avenue and the river
  {
    id: 'transmanhattan', lat: 40.8474, lon: -73.9345, turn: 30, far: 5200,
    floor: [[-555, 55.9], [-500, 52.4], [-450, 50], [-300, 49.8], [-165, 49.4], [-93, 49], [-46, 48.6], [12, 47.2], [45, 45.2], [87, 42.6], [130, 40.2], [180, 38.4], [226, 37.6], [290, 37.2], [330, 37.4], [400, 38.2], [430, 38.4]],
    lo: [[-555, -103], [-533, -96], [-500, -85.5], [-450, -72], [-290, -30.5], [-247, -21.5], [-204, -18.5], [-123, -17.5], [99, -17.5], [118, -19.8], [145, -21.4], [287, -19], [340, -14]],
    hi: [[-555, -43], [-530, -40], [-502, -34], [-478, -27.5], [-450, -21], [-303, 21.5], [-253, 31.5], [-225, 33.5], [-124, 36], [45, 39.5], [62, 39.5], [98, 42], [130, 44.2], [176, 45.9], [242, 47.2], [340, 52]],
    cover: [[-450, -123], [-93, 12], [45, 98], [217.5, 236.5]],
    bore: [-450, -176],
    cross: [[-176, -156], [-56, -36], [77, 98], [217.5, 236.5]],
    main: [-452, 400, 440],
    ways: [
      // west, up to the bridge: the two inner carriageways to its upper deck, the outer two to the lower
      { p: [[-450, -52, 50], [-499, -65, 52.6], [-543, -76, 55.1], [-602, -92, 58.8], [-617, -96, 59.7], [-647, -104, 61.5], [-662, -109, 62.2], [-709, -122, 61.4]], fade: [-662, -705] },
      { p: [[-450, -39.5, 50], [-501, -53, 52.6], [-548, -67, 55.4], [-619, -87, 59.8], [-664, -99, 62.2], [-693, -107, 62], [-710, -112, 61.8]], fade: [-664, -705] },
      { p: [[-450, -27, 50], [-478, -34, 51.2], [-502, -41, 52.4], [-559, -57, 55.4], [-615, -73, 57], [-658, -85, 57.2], [-673, -90, 57], [-716, -102, 53.8]], fade: [-650, -700] },
      { p: [[-440, -63, 50], [-485, -73, 51.7], [-507, -79, 52.7], [-538, -86, 54.4], [-593, -101, 56.8], [-636, -112, 57.4], [-681, -124, 54.6]], fade: [-630, -678] },
      { link: true, p: [[-502, -41, 52.4], [-527, -44, 54], [-549, -47, 55.8], [-574, -52, 57.8], [-582, -51, 58.4], [-592, -49, 59]], fade: [-574, -592] },
      { link: true, p: [[-488, -74, 51.8], [-503, -82, 52.9], [-532, -91, 55], [-560, -101, 57], [-588, -113, 57.6]], fade: [-562, -588] },
      // east: the slip roads climb out of the cut, over the lanes, to the ramps round the bridge's end
      { link: true, p: [[184, -4, 38.4], [218, -3, 37.9], [236, -3, 38.9], [251, -2, 40.1], [274, -2.5, 41.9], [290, -3, 42.9], [304, -2, 43.4], [327, -4, 43.6], [348, -8, 43.3], [357, -13, 42.9]], fade: [340, 357] },
      { link: true, p: [[274, -2.5, 41.9], [283, -6, 42.5], [291, -11, 43], [298, -18, 43.5], [312, -34, 44.3], [325, -50, 44.8], [333, -61, 45.1], [336, -79, 45.2]], fade: [325, 336] },
      { link: true, p: [[312, -34, 44.3], [320, -39, 44.8], [329, -42, 45.4], [341, -43, 46.1], [353, -41, 46.7], [365, -36, 47]], fade: [345, 365] },
      { link: true, p: [[194, 30, 38.1], [226, 30, 38], [236, 30, 38.7], [251, 30, 39.9], [275, 30.5, 41.8], [287, 31, 42.7], [308, 32, 43.8], [319, 32.5, 44.1], [327, 31, 44.2], [335, 29, 44.1], [346, 26, 43.9], [358, 21, 43.5], [369, 14, 43.1], [378, 7, 42.8]] },
      { link: true, p: [[287, 31, 42.7], [297, 38, 43.1], [306, 43.5, 43.4], [312, 49.5, 43.9], [318, 56, 44.3], [320, 66, 43.7], [321, 74, 43.2], [320, 84, 42.7], [317, 92, 42.9], [308, 104, 43.5], [301, 114, 43.9]] },
      { link: true, p: [[318, 56, 44.3], [323, 64, 43.8], [326, 74, 43.2], [326, 86, 42.8], [324, 96, 43.1], [320, 104, 43.5], [315, 112, 43.9]] },
      { link: true, p: [[226, 15, 44.45], [253, 15, 44.6], [265, 13.5, 44.7], [285, 13, 44.8], [303, 11, 44.7], [317, 9.5, 44.6], [328, 7, 44.4], [339, 4, 44], [350, 0.5, 43.5], [359, -3, 43]], fade: [342, 359] },
      { link: true, p: [[253, 15, 44.6], [264, 18, 44.7], [286, 18, 44.8], [306, 18, 44.7], [318, 18.5, 44.6], [330, 17.5, 44.4], [338, 16, 44.1], [349, 12, 43.7], [359, 8, 43.4], [370, 2, 43]] },
    ],
    bars: [
      { p: [[-450, -58], [-290, -17], [-247, -7.5], [-206, -5], [-122, -4], [-92, -3], [16, -1]] },
      { p: [[-452, -46], [-295, -5], [-247, 5], [-215, 7], [-122, 8.5], [-92, 9], [11, 11.5], [45, 12.5], [98, 13.5], [250, 15.6], [290, 17.6]] },
      { p: [[-452, -33], [-300, 7.5], [-250, 17.5], [-222, 19.5], [-124, 21.5], [-92, 22], [8, 25]] },
      { p: [[199, 26.2], [285, 27.2]], bare: true },
      { p: [[199, 34.3], [262, 34.9]], bare: true },
    ],
    towers: [
      { s: [45, 74.5], c: [-19.2, 41], h: 97.8, at: [59.5, 10] },
      { s: [-31.5, 12], c: [-19.6, 40], h: 97.2, at: [-9.5, 10] },
      { s: [-92.6, -61.5], c: [-20, 39.5], h: 96.3, at: [-77, 9.5] },
      { s: [-153, -122.6], c: [-21, 38.5], h: 95.8, at: [-138, 8.5] },
    ],
    signs: [{ s: 176, c: [14.4, 45], way: -1, text: [['95', 'G W Bridge', 'UPPER LEVEL'], ['95', 'G W Bridge', 'LOWER LEVEL']] }, { s: 26, c: [12, 38.6], way: -1, text: [['95', 'New Jersey', 'UPPER LEVEL'], ['178 St', 'LAST EXIT', 'IN N.Y.']] }],
  },
];

const D2R = Math.PI / 180, K = 111195;
export const table = (T, s, v = 1) => { if (s <= T[0][0]) return T[0][v]; for (let i = 1; i < T.length; i++) if (s <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[v] + ((b[v] - a[v]) * (s - a[0])) / (b[0] - a[0]); } return T[T.length - 1][v]; };
for (const C of CUTS) {
  C.cos = Math.cos(C.turn * D2R); C.sin = Math.sin(C.turn * D2R); C.kx = K * Math.cos(C.lat * D2R);
  C.s0 = C.lo[0][0]; C.s1 = C.lo[C.lo.length - 1][0];
}
// (lat, lon) → [s, c] in a cut's frame, and back
export const toCut = (C, lat, lon) => { const e = (lon - C.lon) * C.kx, n = (lat - C.lat) * K; return [e * C.cos - n * C.sin, e * C.sin + n * C.cos]; };
export const fromCut = (C, s, c) => { const e = s * C.cos + c * C.sin, n = -s * C.sin + c * C.cos; return [C.lat + n / K, C.lon + e / C.kx]; };
// the cut a map tile (z 14) reaches, and its frame from the tile's own metres, or null
export function cutOfTile(x, y, S) {
  const N = 2 ** 14, la = (v) => Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / N))) / D2R, lo = (v) => (v / N) * 360 - 180;
  for (const C of CUTS) {
    const [s, c] = toCut(C, la(y + 0.5), lo(x + 0.5)), R = S * 0.75;
    if (s < C.s0 - 200 - R || s > C.s1 + 120 + R || Math.abs(c) > R + 160) continue;
    const o = toCut(C, la(y), lo(x)), a = toCut(C, la(y), lo(x + 1)), b = toCut(C, la(y + 1), lo(x));
    const sx = (a[0] - o[0]) / S, sz = (b[0] - o[0]) / S, cx = (a[1] - o[1]) / S, cz = (b[1] - o[1]) / S;
    return { C, at: (X, Z) => [o[0] + X * sx + Z * sz, o[1] + X * cx + Z * cz] };
  }
  return null;
}
export const inCut = (C, s, c, out = 0) => s > C.s0 && s < C.s1 && c > table(C.lo, s) - out && c < table(C.hi, s) + out;
export const covered = (C, s) => C.cover.some(([a, b]) => s >= a && s <= b);
export const inBore = (C, s) => !!C.bore && s >= C.bore[0] && s <= C.bore[1];
export const onCross = (C, s) => C.cross.some(([a, b]) => s >= a && s <= b);
// the height the plan gives a highway's lane at (s, c): [y, how much of it counts 0..1], or null where it has none
export function planned(C, s, c, link) {
  let best = null, bd = 4.5;
  for (const W of C.ways) {
    if (!!W.link !== !!link) continue;
    for (let i = 1; i < W.p.length; i++) {
      const a = W.p[i - 1], b = W.p[i], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((s - a[0]) * ex + (c - a[1]) * ez) / (ex * ex + ez * ez))), d = Math.hypot(a[0] + ex * u - s, a[1] + ez * u - c);
      if (d >= bd) continue;
      const k = W.fade ? Math.max(0, Math.min(1, (W.fade[1] - s) / (W.fade[1] - W.fade[0]))) : 1;
      bd = d; best = [a[2] + (b[2] - a[2]) * u, k * k * (3 - 2 * k)];
    }
  }
  if (best) return best;
  const [m0, m1, m2] = C.main;
  if (s < m0 || s > (link ? 200 : m2)) return null;
  if (s < C.s1 ? !inCut(C, s, c, 3) : c < -14 || c > 62) return null;
  const k = s < m1 ? 1 : (m2 - s) / (m2 - m1);
  return [table(C.floor, s), k * k * (3 - 2 * k)];
}
