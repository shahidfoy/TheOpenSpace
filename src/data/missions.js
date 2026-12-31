// THE EXTRACTION MISSIONS. The board (ui/mission), the terminal on Eden and the rules (sim/mission) all read this list:
// a new mission is a new entry and, once it can be played, a map. It pulls in nothing heavy; the map of a mission comes
// down with it (load).
//
// status: 'live', or 'planned': the board shows it and what it will be, and launches nothing
export const DIFFICULTY = [
  { id: 'recon', name: 'Recon', text: 'Fewer of them, softer blows.', hp: 0.75, dmg: 0.65, press: 0.7, loot: 0.85 },
  { id: 'standard', name: 'Standard', text: 'As the breach is.', hp: 1, dmg: 1, press: 1, loot: 1 },
  { id: 'fracture', name: 'Fracture', text: 'Harder, faster, and better paid.', hp: 1.45, dmg: 1.45, press: 1.35, loot: 1.5 },
];

export const MISSIONS = [
  {
    id: 'shibuya-breach', name: 'Shibuya: Temporal Breach', short: 'TEMPORAL BREACH', place: 'Shibuya, Tokyo', status: 'live', threat: 3, players: [1, 4], best: '1 to 4', minutes: '10 to 15',
    lat: 35.6595, lon: 139.7005, hour: 18.35, pic: 'shibuya-breach',
    text: 'At 18:21 the clocks over the Scramble stopped, and so did everyone under them. Something is coming through the gap. Find the three echoes that hold it open, take the crossing back, and get out with what you can carry.',
    steps: ['Find three echo keys in the streets round the crossing', 'Bring down the Ravager on the Scramble', 'Set three anchors and hold them', 'Leave, or wake what is behind the tear', 'Call the skiff and hold out until it lands'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['w-violet', 'a-halo', 'v-breach', 'w-hour', 'a-crown'],
    load: () => import('./missions/shibuya.js').then((m) => m.MAP),
  },
  { id: 'dotonbori-undertow', name: 'Dotonbori: Undertow', short: 'UNDERTOW', place: 'Osaka', status: 'planned', threat: 3, players: [1, 4], best: '2 to 4', minutes: '15', lat: 34.6687, lon: 135.501, pic: 'osaka', text: 'The canal runs the wrong way, and something is swimming up it.', steps: [], rewards: [], unlocks: [] },
  { id: 'midtown-standstill', name: 'Midtown: Standstill', short: 'STANDSTILL', place: 'New York', status: 'planned', threat: 4, players: [1, 4], best: '3 to 4', minutes: '20', lat: 40.7515, lon: -73.978, pic: 'nyc-midtown', text: 'Forty blocks caught in one red light.', steps: [], rewards: [], unlocks: [] },
];
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const DIFF = Object.fromEntries(DIFFICULTY.map((d) => [d.id, d]));
export const PROTOCOL = 3; // (both ends of a co-op game must speak the same: raise it whenever a message changes)
