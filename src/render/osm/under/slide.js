// ALONG A PASSAGE'S WALL. A step from `was` to (x, z) that ends where there is no floor: the nearest direction to it that
// has some, as far as the step goes that way. (Only straight along x or z was tried, and at a wall a few degrees off
// either you stood still.) at(x, z): is there floor? → { x, z, ux, uz: which way it goes }, or null: straight at a wall
const FAN = [6, 12, 20, 30, 40, 50, 60, 70, 80].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]);

export function slideAlong(was, x, z, at) {
  const dx = x - was.x, dz = z - was.z, l = Math.hypot(dx, dz);
  if (l < 1e-6) return null;
  for (const [c, s] of FAN) for (const f of [1, -1]) {
    const ux = (dx * c - dz * s * f) / l, uz = (dz * c + dx * s * f) / l, px = was.x + ux * l * c, pz = was.z + uz * l * c;
    if (at(px, pz)) return { x: px, z: pz, ux, uz };
  }
  return null;
}
