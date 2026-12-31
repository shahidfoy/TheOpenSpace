// WHAT IS KNOWN OF THE REAL ENTRANCES, told to the planner of the passages (plan.js): the numbers over them, and the places of
// those that were surveyed. All in the zone's own metres; pure sums, so it can be tried on its own (test/entrances.test.js).
import { EXITS, ROOFS, ROOF_HW, PAVILIONS } from '../../../data/shibuyaExits.js';
import { inFront, CLEAR } from '../../../data/shops.js';
import { OPEN } from './plan.js';

export const FRONT = 0.6; // m: a pavilion's roof ahead of its first step
const HALF = ROOF_HW + 0.35; // half an entrance's width, its glass and its roof with it
// the number over the entrance mapped at (x, z), or null
export function numberAt(x, z, r = 4) { let b = null, d = r; for (const [no, X, Z] of EXITS) { const e = Math.hypot(X - x, Z - z); if (e < d) { d = e; b = no; } } return b; }
// does an entrance with its first step at m, going down along u, stand before a shop?
export function beforeShop(m, u) {
  for (let s = -0.8; s <= OPEN + 0.4; s += 0.6) for (const a of [-HALF, 0, HALF]) if (inFront(m[0] + u[0] * s - u[1] * a, m[1] + u[1] * s + u[0] * a, 0.5, CLEAR)) return true;
  return false;
}
// which of a chunk's buildings are nothing but the shell of one of those entrances: their numbers (pieces: { bi, x0, x1, z0, z1 })
export function shells(pieces) {
  return [...new Set((pieces || []).filter((p) => p.x1 - p.x0 < 14 && p.z1 - p.z0 < 14 && ROOFS.some(({ open, down, len }) => {
    const dx = (p.x0 + p.x1) / 2 - open[0], dz = (p.z0 + p.z1) / 2 - open[1]; return Math.abs(dx * down[0] + dz * down[1] - len / 2) < 2 && Math.abs(dz * down[0] - dx * down[1]) < 2;
  })).map((p) => p.bi))];
}
// the surveyed entrances: { no, m: the first step, u: the way down, hw: half its width, slide: how much further along it may start, roof: what stands over it }, each as near its open end as leaves the shops' fronts free
export const surveyed = ROOFS.map(({ no, open, down, len }) => {
  const at = (s) => [open[0] + down[0] * s, open[1] + down[1] * s]; let s = 0.3; while (s < len - OPEN + 0.8 && beforeShop(at(s), down)) s += 0.2;
  return { no, m: at(s), u: down, hw: ROOF_HW, slide: Math.max(0, len - OPEN + 0.8 - s), roof: { kind: 'swept' } };
}).concat(PAVILIONS.map(({ no, open, down, len, hw, vent }) => ({ no, m: [open[0] + down[0] * FRONT, open[1] + down[1] * FRONT], u: down, hw, slide: 0, roof: { kind: 'pavilion', len, vent: !!vent } })));
