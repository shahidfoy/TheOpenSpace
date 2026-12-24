// What the game builds itself round Shibuya station, and so what the converter leaves out or opens for it (metres in the
// square's frame, heights above the geoid).
// ways through buildings on foot: four corners each, [x, y, z]
export const PASSAGES = [
  // the Hachiko exit: from the plaza through the station's building to the ticket gates (src/render/osm/shibuyaStation.js)
  [[45, 14.95, 45.8], [70, 14.95, 45.8], [70, 14.95, 60.8], [45, 14.95, 60.8]],
  // and out on the other side, through the viaduct's wall, towards the Ginza line
  [[88, 14.95, 45.6], [104, 14.95, 45.6], [104, 14.95, 55.6], [88, 14.95, 55.6]],
];
// buildings the game has its own model of: { id, is(P, tri) }
const box = (P, tri) => { const b = [Infinity, -Infinity, Infinity, -Infinity]; for (const v of tri) { b[0] = Math.min(b[0], P[v * 3]); b[1] = Math.max(b[1], P[v * 3]); b[2] = Math.min(b[2], P[v * 3 + 2]); b[3] = Math.max(b[3], P[v * 3 + 2]); } return b; };
const near = (P, tri, want, by = 3) => box(P, tri).every((v, i) => Math.abs(v - want[i]) < by);
export const REBUILT = [
  // the Ginza line's station over Meiji-dori, surveyed as one block from the street up (src/render/osm/ginzaStation.js)
  { id: 'ginza-station', is: (P, tri) => near(P, tri, [107, 222, 31, 92]) },
];
