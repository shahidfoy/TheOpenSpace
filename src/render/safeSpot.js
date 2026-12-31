// NOBODY IS LEFT STUCK. A drop from Eden's navigation table comes down on any point of the Earth, and the city under it streams in
// piece by piece: a spot in the open could be the inside of a department store a moment later, when the next tile or the surveyed
// square came in, and the ground could rise over your head. So a drop waits until everything round it stands, a spot is only taken
// where you can walk away from it (roomAt), and whoever is found inside a wall or under the ground is set down in the street (buried).

// is (x, z) inside the outline P (x0, z0, x1, z1, …)
export function insideRing(P, x, z) {
  let on = false;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < ((P[j] - P[i]) * (z - P[i + 1])) / (P[j + 1] - P[i + 1]) + P[i]) on = !on;
  return on;
}
export function wallDist(P, x, z) {
  let d = Infinity;
  for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
    const ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], u = Math.max(0, Math.min(1, ((x - P[j]) * ex + (z - P[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
    d = Math.min(d, Math.hypot(P[j] + ex * u - x, P[j + 1] + ez * u - z));
  }
  return d;
}
// does the building b stand in the way of someone whose feet are at y? (a roof over a road, or a deck overhead, does not)
const bars = (b, x, z, y) => !(b.min.y > y + 1.7 || b.max.y < y + 0.5) && !(b.open && (b.open(x, z, y) ?? -Infinity) >= y + 1.7);

// Can you walk far m away from (x, z)? A courtyard, a light well, a gap between two walls: open to the sky, and no way out of it.
// near(x, z, r): the buildings there; ground(x, z)
export function roomAt(near, ground, x, z, far = 34, step = 1.2) {
  const B = near(x, z, far + 2).slice(), y = ground(x, z), n = Math.ceil(far / step), seen = new Set([0]), Q = [[0, 0]];
  const shut = (px, pz) => B.some((b) => px > b.min.x - 0.35 && px < b.max.x + 0.35 && pz > b.min.z - 0.35 && pz < b.max.z + 0.35 && bars(b, px, pz, y) && (insideRing(b.poly, px, pz) || wallDist(b.poly, px, pz) < 0.35));
  while (Q.length) {
    const [i, j] = Q.pop(); if (Math.hypot(i, j) >= n) return true;
    // (outward first: in an open street it is away in a few dozen steps)
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).sort((p, q) => Math.hypot(...p) - Math.hypot(...q))) {
      const k = (a + 512) * 1024 + b + 512; if (seen.has(k)) continue; seen.add(k);
      if (!shut(x + a * step, z + b * step)) Q.push([a, b]);
    }
  }
  return false;
}

// Is someone with their feet at P where nobody can be: in the middle of a building, or under the ground with nothing to stand on?
// v: the view over the Earth
export function buried(v, P) {
  const O = v.osm, g = v.groundAtXZ(P.x, P.z); if (g == null) return null;
  const rail = O.rail, down = rail?.inStation(P.x, P.y, P.z) || rail?.under(P.x, P.z, (U, x, z) => U.inWell(x, z)) || O.plateau?.below(P.x, P.z, P.y + 0.3);
  if (down) return null;
  if (P.y < g - 1.8 && !v.afloat(P.x, P.z, P.y)) {
    // (any floor of the city's at your feet will do: a platform, a cutting, a road down into its tunnel, a street under a bank. Over a
    // tile with a station somewhere in it standAtXZ says you stand where you are: in Oia the finer ground came in 10 m over you, and there you stayed)
    const y = P.y + 0.3, on = [rail?.floorAt(P.x, P.z, y, true), O.cuts?.stand(P.x, P.z, y), O.roadTunnels?.stand(P.x, P.z, y), O.railCuts?.floorAt(P.x, P.z), O.plateau?.levelAt?.(P.x, P.z, y), O.streetAt?.(P.x, P.z, y, g)];
    if (!on.some((f) => f != null && Math.abs(f - P.y) < 1.2)) return 'ground';
  }
  // (the walls that are in your way as you walk, no others: one mapped over a station's platforms is its roof)
  for (const b of v.walk.cols) if (!b.thin && b.kind !== 'rail' && P.x > b.min.x && P.x < b.max.x && P.z > b.min.z && P.z < b.max.z && bars(b, P.x, P.z, P.y) && insideRing(b.poly, P.x, P.z) && wallDist(b.poly, P.x, P.z) > 0.6 && P.y < (O.roofAt?.(b, P.x, P.z) ?? b.max.y) - 0.5) return 'wall';
  return null;
}

// (a low flight starts 900 m short of the place and 260 m to its left, flying past it: right over a tower's point on the map you
// began in the middle of the tower, 350 m up in one of 630)
const RUN = 900, ASIDE = 260;
export function before(p, heading = 60) {
  const h = (heading * Math.PI) / 180, e = -Math.sin(h) * RUN - Math.cos(h) * ASIDE, n = -Math.cos(h) * RUN + Math.sin(h) * ASIDE;
  return { lat: p.lat + n / 111195, lon: p.lon + e / (111195 * Math.max(0.05, Math.cos((p.lat * Math.PI) / 180))), heading };
}
