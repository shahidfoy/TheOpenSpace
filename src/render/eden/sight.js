import { HALLS, HALL_H, ROOM, roomAt } from './layout.js';

// WHAT CAN BE SEEN FROM HERE. Eden's rooms are joined by corridors only, so another room is in the picture just when the
// corridor's near mouth is, and its far mouth within that. From where the camera stands and which way it looks:
//   seen(m, x, y, z) → the set of rooms to draw, or null: don't know (it stands in a wall, or outside)
// m: the camera's projection × view matrix (16 numbers, as three.js keeps them)
const M = 0.7; // (the frames round the doorways, and something for safety)
// the rectangle on the screen a mouth lies in; null: behind you; all of it: you stand in it
const ALL = [-1, -1, 1, 1];
function mouth(m, h, end, box) {
  const along = h.dir, L = []; let back = 0;
  for (const s of [0, 1]) for (const y of [-M, HALL_H + M]) {
    const x = along === 'x' ? (end ? h.x1 : h.x0) : s ? h.x1 + M : h.x0 - M, z = along === 'x' ? (s ? h.z1 + M : h.z0 - M) : end ? h.z1 : h.z0;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w < 0.05) { back++; continue; }
    L.push((m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w);
  }
  if (back === 4) return null; if (back) return box;
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i < L.length; i += 2) { x0 = Math.min(x0, L[i]); x1 = Math.max(x1, L[i]); y0 = Math.min(y0, L[i + 1]); y1 = Math.max(y1, L[i + 1]); }
  const r = [Math.max(box[0], x0), Math.max(box[1], y0), Math.min(box[2], x1), Math.min(box[3], y1)]; return r[0] < r[2] && r[1] < r[3] ? r : null;
}
// (which way each runs, and which room is at which end)
const mid = (r, k) => (r[k + '0'] + r[k + '1']) / 2;
const WAYS = HALLS.map((h) => { const a = ROOM[h.a], b = ROOM[h.b], dir = h.dir || (h.b === 'garden' || h.b === 'museum' ? 'x' : 'z'), k = dir; return { ...h, dir, ends: mid(a, k) < mid(b, k) ? [h.a, h.b] : [h.b, h.a] }; });
const inside = (h, x, z) => x >= h.x0 - 0.3 && x <= h.x1 + 0.3 && z >= h.z0 - 0.3 && z <= h.z1 + 0.3;
export function seen(m, x, y, z) {
  const out = new Set(), here = WAYS.filter((h) => inside(h, x, z)), r = roomAt(x, z); if (!r && !here.length) return null;
  const go = (id, box, from) => { out.add(id); for (const h of WAYS) { if (h === from || !h.ends.includes(id)) continue; const near = h.ends[0] === id ? 0 : 1, a = mouth(m, h, near, box), b = a && mouth(m, h, 1 - near, a); if (b) go(h.ends[1 - near], b, h); } };
  if (r && !r.hall) go(r.id, ALL, null);
  // (in a corridor, or in its doorway: both ways out of it)
  for (const h of here) for (const e of [0, 1]) { const b = mouth(m, h, e, ALL); if (b) go(h.ends[e], b, h); }
  if (!out.size) for (const h of here) for (const e of h.ends) out.add(e);
  return out;
}
// how far a place is from a room (m; 0: in it)
export const awayFrom = (id, x, z) => { const r = ROOM[id]; return r.round ? Math.max(0, Math.hypot(x - r.round.x, z - r.round.z) - r.round.r) : Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)); };
