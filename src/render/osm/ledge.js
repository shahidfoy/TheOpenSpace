// OVER THE EDGE OF A ROOF: where you come to stand when you pull yourself up over a wall. A roof is not always level with
// the top of its wall: a flat one lies a parapet's height below it, a pitched or a mansard one climbs away from it, and
// a narrow piece may end before you have a foot on it. Anything decided from the wall's top alone set you down inside
// the slope or beside the roof, and you were pushed off and grabbed the same edge again, for ever.
// Colliders: { poly, min, max, open?, thin?, fence? } (streetParkour.js); lengths in metres.

export function insidePoly(poly, x, z) {
  let c = false;
  for (let i = 0, n = poly.length, j = n - 2; i < n; j = i, i += 2) {
    const xi = poly[i], zi = poly[i + 1], xj = poly[j], zj = poly[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const _n = { x: 0, z: 0, d: 0, cx: 0, cz: 0 };
// nearest point on the outline to (x, z) → { cx, cz, d } (one object, used again by the next call)
export function nearestEdge(poly, x, z) {
  let best = Infinity;
  for (let i = 0, n = poly.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = poly[j], az = poly[j + 1], bx = poly[i], bz = poly[i + 1];
    const ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez;
    let t = L > 0 ? ((x - ax) * ex + (z - az) * ez) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t, pz = az + ez * t, d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; _n.cx = px; _n.cz = pz; }
  }
  _n.d = Math.sqrt(best);
  return _n;
}

export const DROP = 1.7, RISE = 2.4; // how far below the wall's top, or above it, the roof behind may lie
const DEPTHS = [0.45, 0.3, 0.8, 1.2, 1.7, 2.3]; // how far in from the edge to look for a footing, the best first

// the footing past the edge you hold: { x, y, z, lip } or null. at: your feet, against the wall; n: out of the wall
// toward you; lip: the wall's top; roof(box, x, z): the roof drawn there, or null
export function findLedge({ boxes, roof, at, n, lip, R, H }) {
  next: for (const d of DEPTHS) {
    const x = at.x - n.x * (R + d), z = at.z - n.z * (R + d);
    let y = null;
    for (const b of boxes) {
      if (b.thin || b.fence || x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || !insidePoly(b.poly, x, z)) continue;
      const top = roof(b, x, z) ?? b.max.y;
      if (top < lip - DROP) continue; // (far below: not what you would stand on)
      if (b.min.y > lip + H) continue; // (over your head)
      const o = b.open?.(x, z, lip);
      if (o != null && lip + H <= o) continue;
      if (y == null || top > y) y = top;
    }
    if (y == null || y > lip + RISE) continue;
    // room for you there: no other wall you would be pushed back out of
    for (const b of boxes) {
      if (b.car || y + H <= b.min.y || y >= b.max.y - 0.45 || x < b.min.x - R || x > b.max.x + R || z < b.min.z - R || z > b.max.z + R) continue;
      if (insidePoly(b.poly, x, z)) continue; // (counted above: you stand on it)
      if (nearestEdge(b.poly, x, z).d < R * 0.5) continue next;
    }
    return { x, y, z, lip: Math.max(lip, y) };
  }
  return null;
}
