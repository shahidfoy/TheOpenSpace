import { randomLook } from './streetPeople.js';

// THE GUESTS AT THE TABLES OF A CITY'S STRETCH (cityStretch.js). streetLife.js seats people at the map's real cafés and
// brings a table for them; a hand-set street has tables and chairs of its own (a kind with seats: how many of its two
// chairs, on average, are taken), so here only the people are given: the same record as a café's, marked `own`.
export function stretchTables(osm, wardrobe, out) {
  out.length = 0;
  const q = osm.view.app?.quality, few = q === 'mobile' || q === 'low';
  for (const s of osm.cities?.live.values() || []) {
    if (!s.all || !s.cells.length) continue; // (nobody sits down before the chairs are there)
    // (who sits where is settled once: the street is stood on the ground again when a finer tile comes in)
    s.guests ||= s.pieces.map((p) => (s.kinds[p.t]?.seats ? [0, 1].map(() => (Math.random() < s.kinds[p.t].seats ? { look: randomLook(wardrobe), phase: Math.random() * 6.3 } : null)) : null));
    let n = 0;
    s.pieces.forEach((p, i) => {
      if (!s.guests[i] || (few && n++ % 2)) return; // (a phone: every other table)
      out.push({ own: true, x: s.sx(p.x, p.z), y: s.all[i].y, z: s.sz(p.x, p.z), yaw: -(p.a + s.group.rotation.y), diners: s.guests[i] });
    });
  }
  return out;
}
