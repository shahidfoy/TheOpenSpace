import { madeUpName } from './shading/rooms.js';

// In and round a stretch finished by hand (cityStretch.js) the shops go by names made up for this game: the map's are real
// ones, and there they would be its biggest lettering. Everywhere else the map's names stay.
const SITES = Object.values(import.meta.glob('../../data/stretch/*.js', { eager: true })).map((m) => m.default).filter(Boolean);
const ROUND = 45, N = 2 ** 14, D2R = Math.PI / 180; // m; tiles round the world
const colOf = (lon) => ((lon + 180) / 360) * N;
const rowOf = (lat) => ((1 - Math.log(Math.tan(lat * D2R) + 1 / Math.cos(lat * D2R)) / Math.PI) / 2) * N;

// a tile's signs, once, before they are drawn (osmLayer.js)
export function ownNames(t) {
  const b = t.data.b;
  if (b.ownNamed) return;
  b.ownNamed = true;
  for (const def of SITES) {
    const ox = (colOf(def.lon) - t.x) * t.S, oz = (rowOf(def.lat) - t.y) * t.S;
    if (ox < -300 || oz < -300 || ox > t.S + 300 || oz > t.S + 300) continue;
    for (const s of b.signs) {
      if (!s.mapped || !def.PLACES.some(([, x, z]) => Math.hypot(s.x - ox - x, s.z - oz - z) < ROUND)) continue;
      let n = 7; // (the same shop, the same name, whenever the tile is built)
      for (const c of s.name) n = (n * 31 + c.codePointAt(0)) % 99991;
      s.name = madeUpName(s.cls, !!t.data.region?.fr, n);
    }
  }
}
