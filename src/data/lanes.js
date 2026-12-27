// MAIN ROADS WHOSE LANES ARE KNOWN: the map's tiles don't say how many lanes a road has, so every motorway and trunk road
// is drawn with those of its kind. Where the real one is narrower and its slip roads lie close beside it, those were left
// without room: a lane a car's width from the wall, a ramp in the middle of the carriageway it leaves.
//   lanes   one carriageway's
//   at      [lat, lon] on each of its ways, away from others: what passes within 2.5 m of one is meant
//   main    these are mapped as slip roads, but are the road itself
//   lands   it comes down to the street at an end, as steep as a slip road
//   nudge   [lat, lon, m to the east, m over which it fades out either way]: its line is drawn too close to the next one there
//           for both to have their lanes
// (lane counts: OpenStreetMap contributors, ODbL)
export const LANES = [
  // The Shin-Midosuji (Route 423) in Umeda, Osaka: raised, two lanes each way south of the ramps at Tsurunocho
  { lanes: 2, cls: 'trunk', at: [[34.7087, 135.500523], [34.709056, 135.500512], [34.710236, 135.500337], [34.711433, 135.500146], [34.708173, 135.500601], [34.707406, 135.500606], [34.706244, 135.50074], [34.70568, 135.501111], [34.705071, 135.501546], [34.703933, 135.50174]] },
  { lanes: 2, cls: 'trunk', main: true, at: [[34.708152, 135.500515], [34.707399, 135.500507], [34.7067, 135.500511], [34.705597, 135.501063], [34.70485, 135.501524], [34.703808, 135.501661]] },
  // (its way in from the Sonezaki side)
  { lanes: 2, cls: 'trunk', main: true, lands: true, at: [[34.698801, 135.501965], [34.702525, 135.501826], [34.698082, 135.502684]], nudge: [[34.70235, 135.50187, -1.3, 110], [34.70136, 135.50192, -1.3, 110]] },
];
const D2R = Math.PI / 180, N = 2 ** 14;
const merc = (la, lo) => [((lo + 180) / 360) * N, (0.5 - Math.log(Math.tan(Math.PI / 4 + (la * D2R) / 2)) / (2 * Math.PI)) * N];
for (const L of LANES) L.P = L.at.map((q) => merc(...q));
// a line of road L, moved where that says so (never its ends: other roads meet it there)
function nudged(L, line, x, y, ext, k) {
  if (!L?.nudge) return line;
  const G = L.nudge.map(([la, lo, m, r]) => { const q = merc(la, lo); return [(q[0] - x) * ext, (q[1] - y) * ext, m / k, r / k]; });
  return line.map((q, i) => { let e = 0; if (i && i < line.length - 1) for (const [a, b, m, r] of G) { const u = Math.max(0, 1 - Math.hypot(q.x - a, q.y - b) / r); e += m * u * u * (3 - 2 * u); } return e ? { x: q.x + e, y: q.y } : q; });
}
// → { find(class, slip road?, its points in the tile's units, a tile's extent, metres a unit): what is known of it, or null; move }; null if there is nothing of the kind in tile x, y
export function lanesOfTile(x, y) {
  const A = LANES.map((L) => ({ L, P: L.P.map(([a, b]) => [a - x, b - y]).filter(([a, b]) => a > -0.1 && a < 1.1 && b > -0.1 && b < 1.1) })).filter((q) => q.P.length);
  if (!A.length) return null;
  const find = (cls, ramp, line, ext, k) => {
    for (const { L, P } of A) if (L.cls === cls && !!L.main === !!ramp) for (const [a, b] of P) for (let i = 1; i < line.length; i++) {
      const px = a * ext - line[i - 1].x, pz = b * ext - line[i - 1].y, ex = line[i].x - line[i - 1].x, ez = line[i].y - line[i - 1].y, u = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(px - ex * u, pz - ez * u) * k < 2.5) return L;
    }
    return null;
  };
  return { find, move: (L, line, ext, k) => nudged(L, line, x, y, ext, k) };
}
