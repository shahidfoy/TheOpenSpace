import { GRID } from './marunouchiGrid.js';

// TOKYO STATION, for the Last Express. Metres east (x) and south (z) of 35.6813 N, 139.7640 E: the brick station down the
// right-hand side, its square before it, the avenue to the palace on the left. It is a chase, and a car is what it is for.
export const MAP = {
  grid: GRID, stages: ['gates', 'siege', 'hunt'], boss: 'conductor', pace: 15,
  foes: { common: ['courser', 'courser', 'shadling', 'shadling', 'ticker'], elite: ['stalker', 'weaver', 'bastion'] },
  start: { x: -112, z: -84, yaw: 1.6 },
  breach: { x: 104, z: -40, r: 24, y: 28 },
  names: [['Gyoko-dori', -60, -80], ['Station Square', 100, -40], ['Marunouchi North Exit', 110, -120], ['Otemachi', 20, -215], ['Naka-dori', -56, 100], ['Hibiya-dori', -200, 60], ['Marunouchi South Exit', 96, 90]],
  gates: [
    { id: 'g1', x: -36, z: -76 }, { id: 'g2', x: 64.5, z: -61.5 }, { id: 'g3', x: 98, z: -142 }, { id: 'g4', x: 46.5, z: -214.5 }, { id: 'g5', x: -36, z: -196 }, { id: 'g6', x: -46.5, z: -94.5 }, { id: 'g7', x: -66, z: 20 }, { id: 'g8', x: -14, z: 96 }, { id: 'g9', x: 61.5, z: 109.5 }, { id: 'g10', x: 96, z: -8 },
  ],
  siege: { x: 98, z: -48, r: 12, name: 'Station square', waves: [['courser', 'courser', 'courser', 'shadling', 'shadling'], ['shadling', 'shadling', 'shadling', 'ticker', 'ticker', 'ticker', 'weaver'], ['courser', 'courser', 'courser', 'courser', 'bastion', 'stalker']] },
  hunt: [{ type: 'ronin', x: 92, z: -72, name: 'Station square' }],
  keys: [], anchors: [],
  core: { id: 'core', x: 98, z: -44 }, beacon: { id: 'beacon', x: -84, z: -84, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -150, z: -84 }, { id: 'c2', kind: 'crate', x: -20, z: -52 }, { id: 'c3', kind: 'crate', x: 120, z: -170 }, { id: 'c4', kind: 'crate', x: -60, z: -230 }, { id: 'c5', kind: 'crate', x: -128, z: 66 },
    { id: 'c6', kind: 'crate', x: 4, z: 150 }, { id: 'c7', kind: 'crate', x: 100, z: 104 }, { id: 'r1', kind: 'coffer', x: -46.5, z: 211.5, guard: ['bastion', 'weaver', 'shadling', 'shadling'] }, { id: 'r2', kind: 'coffer', x: 76, z: 20, guard: ['stalker', 'courser', 'courser'] },
    { id: 'v1', kind: 'vault', x: -140, z: -140, guard: ['alpha', 'courser', 'courser'] }, { id: 'h1', kind: 'hoard', x: 106, z: -38, after: 'boss' },
  ],
  packs: [
    { x: 16, z: -70, of: ['courser', 'courser', 'shadling'] }, { x: 91.5, z: -106.5, of: ['shadling', 'shadling', 'stalker'] }, { x: -1.5, z: -217.5, of: ['courser', 'courser', 'courser'] }, { x: -60, z: -30, of: ['shadling', 'shadling', 'shadling', 'ticker'] },
    { x: -52, z: 88, of: ['shadling', 'shadling', 'shadling', 'weaver'] }, { x: 30, z: 98, of: ['courser', 'courser'] }, { x: -66, z: 44, of: ['mimic'] },
  ],
  zones: [{ id: 'z1', kind: 'still', x: 78, z: -28, r: 9 }, { id: 'z2', kind: 'surge', x: 112, z: -72, r: 9 }, { id: 'z3', kind: 'surge', x: -70, z: 50, r: 8 }],
};
