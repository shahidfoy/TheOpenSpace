// EDEN'S DECK PLAN: one deck, metres, +x starboard, −z forward (the bridge is at the bow). You come aboard in the Garden; the atrium joins it to the other wings;
// (the Garden alone is round, a world of its own: its plan is in grounds.js.) A short corridor leads off each side to a wing, and two wings lead on to a further room. The plan is shared by
// the builders (render/eden/*.js), the zone titles and the map in the HUD.

export const ROOMS = [
  { id: 'atrium', name: 'GRAND ATRIUM', short: 'Atrium', x0: -12, z0: -12, x1: 12, z1: 12, h: 10, color: '#7fe6ff' },
  { id: 'bridge', name: 'COMMAND BRIDGE', short: 'Bridge', x0: -16, z0: -46, x1: 16, z1: -18, h: 11, color: '#58e4ff' },
  { id: 'garden', name: 'THE GARDEN', short: 'Garden', x0: -83, z0: -40, x1: -19, z1: 24, h: 34, round: { x: -51, z: -8, r: 32 }, y0: -5, color: '#7dff9a' },
  { id: 'museum', name: 'THE COLLECTION', short: 'Collection', x0: 18, z0: -14, x1: 50, z1: 14, h: 9, color: '#ffc46a' },
  { id: 'lab', name: 'RESEARCH LAB', short: 'Lab', x0: 20, z0: 18, x1: 48, z1: 40, h: 8, color: '#b98bff' },
  { id: 'hangar', name: 'HANGAR · ENGINEERING', short: 'Hangar', x0: -16, z0: 18, x1: 16, z1: 62, h: 14, color: '#ffb040' },
  { id: 'quarters', name: "EDEN'S QUARTERS", short: 'Quarters', x0: -50, z0: 24, x1: -22, z1: 46, h: 6, color: '#ff9edb' },
];
export const ROOM = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

// corridors (min corner, max corner) and the rooms they join
export const HALLS = [
  { x0: -3, z0: -18, x1: 3, z1: -12, a: 'atrium', b: 'bridge' },
  { x0: -21, z0: -3, x1: -12, z1: 3, a: 'atrium', b: 'garden' },
  { x0: 12, z0: -3, x1: 18, z1: 3, a: 'atrium', b: 'museum' },
  { x0: -3, z0: 12, x1: 3, z1: 18, a: 'atrium', b: 'hangar' },
  { x0: 31, z0: 14, x1: 37, z1: 18, a: 'museum', b: 'lab' },
  { x0: -39, z0: 18.4, x1: -33, z1: 24, a: 'garden', b: 'quarters' },
];
export const HALL_H = 5;

// each room's exposure: the white rooms (the atrium's ceramic under its oculus, the Garden, the
// quarters) are brought down so they don't wash out, the dark ones (bridge, Collection, hangar) keep theirs or gain
export const EXPOSURE = { atrium: 0.8, garden: 0.9, museum: 1.05, quarters: 0.88, bridge: 1.05, hangar: 1.1, lab: 0.9 };

export function roomAt(x, z) {
  for (const r of ROOMS) if (r.round ? Math.hypot(x - r.round.x, z - r.round.z) <= r.round.r + 0.2 : x >= r.x0 - 0.3 && x <= r.x1 + 0.3 && z >= r.z0 - 0.3 && z <= r.z1 + 0.3) return r;
  for (const h of HALLS) if (x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1) return { ...ROOM[h.b], hall: true };
  return null;
}

// the wings no line of sight reaches from each one, through the doors and corridors between them
const UNSEEN = { bridge: ['lab', 'quarters'], garden: ['lab'], museum: ['quarters'], hangar: ['lab', 'quarters'], lab: ['bridge', 'garden', 'hangar', 'quarters'], quarters: ['bridge', 'museum', 'lab', 'hangar'] };
export const unseenFrom = (id) => UNSEEN[id] || [];
