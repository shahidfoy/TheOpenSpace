// THE TRAINING SIM'S PLACES (render/shipView.js builds them): where each is on its floor, and where you arrive when you pick it.
//   rect: [x0, x1, z0, z1] (m) · pos, yaw: how you stand on arriving (yaw 0 looks along +z)
export const SIM_PLACES = [
  { id: 'range', name: 'Practice range', sub: 'targets · where you came in', rect: [19, 42, -21, 5], pos: [30, 0, -13], yaw: 0 },
  { id: 'long', name: 'Long range', sub: 'a 120 m lane for the rifle', rect: [-76, 52, -68, -53], pos: [49.6, 0, -60], yaw: -Math.PI / 2 },
  { id: 'pit', name: 'Sparring pit', sub: 'bots that fight back, in waves', rect: [19, 41, -47, -21], pos: [30, 0, -21.5], yaw: Math.PI },
  { id: 'alley', name: 'Ambush alley', sub: 'a lane of bots to dash down', rect: [50, 60, -47, -5], pos: [55, 0, -7], yaw: Math.PI },
  { id: 'parkour', name: 'Parkour course', sub: 'climb · wall run · ledges', rect: [-26, 23, -12, 63], pos: [0, 0, 1], yaw: 0 },
  { id: 'gauntlet', name: 'Wall run gauntlet', sub: 'wall to wall, over the drop', rect: [38, 54, -2, 51], pos: [46, 0, 0], yaw: 0 },
  { id: 'roofs', name: 'Rooftop run', sub: 'a ladder, then roof to roof', rect: [-62, 24, 62, 86], pos: [-53.5, 0, 64], yaw: 0 },
  { id: 'dash', name: 'Dash course', sub: 'gaps only a dash will clear', rect: [-75, -28, -38, -25], pos: [-32, 0, -31], yaw: -Math.PI / 2 },
  { id: 'mech', name: 'Mech bay', sub: 'board your mech here', rect: [35, 42, -21, -12], pos: [38, 0, -13], yaw: Math.PI },
  { id: 'atrium', name: 'Portal atrium', sub: 'gates to other areas', rect: [-70, -40, -24, 24], pos: [-54, 0.4, 0], yaw: -Math.PI / 2 },
];

// the place a point is in: the smallest that holds it (the mech bay is in a corner of the range); null, between them
export function placeAt(x, z) {
  let best = null, size = Infinity;
  for (const p of SIM_PLACES) {
    const [x0, x1, z0, z1] = p.rect, s = (x1 - x0) * (z1 - z0);
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && s < size) { best = p; size = s; }
  }
  return best;
}
