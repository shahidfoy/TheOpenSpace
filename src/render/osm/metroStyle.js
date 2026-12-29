// HOW A CITY BUILT ITS METRO, for the tunnels (railways.js) and the stations (under/concourse.js):
//  · London: tubes bored deep in the clay, round, lined with rings (3.56 m across a running tunnel, here as wide as the
//    trains of every line need); a station is a wider round tunnel, tiled
//  · Paris: a wide elliptical vault over both tracks, white bevelled tiles in the stations, a platform on either side
//  · New York: a shallow box dug from the street, a frame of steel every 5 feet (1.5 m), rows of columns between the
//    tracks and along the platforms, white tile with a band of the line's colour
//  · everywhere else the concrete box, as Tokyo's cut-and-cover lines
const IN = [['ring', 51.25, -0.6, 51.72, 0.35], ['vault', 48.6, 1.9, 49.15, 2.9], ['steel', 40.45, -74.3, 41, -73.65], ['vault', 40.2, -4.05, 40.65, -3.45], ['steel', 41.6, -88, 42.1, -87.5], ['steel', 39.8, -75.3, 40.1, -75], ['steel', 42.2, -71.3, 42.5, -70.9], ['vault', 41.25, 1.9, 41.55, 2.3]];
export function metroStyle(region) { const { lat, lon } = region || {}; for (const [s, a, b, c, d] of IN) if (lat > a && lon > b && lat < c && lon < d) return s; return 'box'; }

// the lining's cross-section on one side of a track, from the wall in to the crown: [[out from the track, height], …].
// w: how far out the wall is, over: how far past the track the crown is (a box shared with the next track: the middle between
// them, else 0), top: the crown's height
export function lining(style, w, over, top, n = 6) {
  const spring = style === 'ring' ? 2.3 : 2.5, P = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); P.push([-over + (w + over) * Math.cos(a), spring + (top - spring) * Math.sin(a)]); }
  return P;
}
// and a round bore's foot, from the wall down to the floor
export function invert(w, floor = -0.4, n = 4) { const P = [], r = w, h0 = 2.3, e = Math.asin(Math.min(1, (h0 - floor) / r)); for (let i = 0; i <= n; i++) { const a = (e * i) / n; P.push([r * Math.cos(a), h0 - r * Math.sin(a)]); } return P; }
// the words over a way in, and what leads out
export const SIGNS_OF = { ring: ['UNDERGROUND', 'WAY OUT', '#1c2f86', '#dc241f', '#ffffff'], vault: ['MÉTRO', 'SORTIE', '#123b6d', '#f2f2ee', '#123b6d'], steel: ['SUBWAY', 'EXIT', '#111214', '#c8202f', '#ffffff'] };
