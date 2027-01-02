import { GRID } from './midtownGrid.js';

// TIMES SQUARE, for the Standstill. Metres east (x) and south (z) of 40.7580 N, 73.9855 W. Forty blocks caught in one red
// light, and the only thing moving is you: it starts with a run through the rifts, and a car makes that easy.
export const MAP = {
  grid: GRID, stages: ['gates', 'hunt', 'anchors'], boss: 'gridlock', pace: 13,
  foes: { common: ['shadling', 'shadling', 'courser', 'courser', 'ticker'], elite: ['stalker', 'bastion', 'moth'] },
  start: { x: -55.5, z: 136.5, yaw: 2.8 },
  breach: { x: 19.5, z: -73.5, r: 24, y: 27 },
  names: [['Times Square', 18, -65], ['Seventh Avenue', -50, 110], ['West 44th Street', 80, 45], ['Sixth Avenue', 212, 150], ['West 42nd Street', 90, 138], ['Duffy Square', 30, -130], ['West 46th Street', -80, -40]],
  gates: [{ id: 'g1', x: -22, z: 30 }, { id: 'g2', x: 73.5, z: 43.5 }, { id: 'g3', x: 150, z: 88 }, { id: 'g4', x: 212, z: 150 }, { id: 'g5', x: 96, z: 146 }, { id: 'g6', x: -6, z: 96 }, { id: 'g7', x: -2, z: -12 }],
  hunt: [{ type: 'ravager', x: 19.5, z: -73.5, name: 'Times Square' }],
  anchors: [{ id: 'a1', x: 0, z: -20 }, { id: 'a2', x: 34, z: -92 }, { id: 'a3', x: 26, z: -165 }],
  keys: [],
  core: { id: 'core', x: 18, z: -66 }, beacon: { id: 'beacon', x: -58, z: 104, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -90, z: 130 }, { id: 'c2', kind: 'crate', x: -121.5, z: 37.5 }, { id: 'c3', kind: 'crate', x: -70, z: -24 }, { id: 'c4', kind: 'crate', x: 110, z: 62 }, { id: 'c5', kind: 'crate', x: 120, z: -20 },
    { id: 'c6', kind: 'crate', x: 52.5, z: 121.5 }, { id: 'c7', kind: 'crate', x: 200, z: 200 }, { id: 'c8', kind: 'crate', x: -130, z: -150 }, { id: 'r1', kind: 'coffer', x: -160.5, z: -88.5, guard: ['bastion', 'shadling', 'shadling', 'courser'] },
    { id: 'r2', kind: 'coffer', x: 140, z: -95, guard: ['stalker', 'courser', 'courser'] }, { id: 'v1', kind: 'vault', x: 43.5, z: -214.5, guard: ['alpha', 'bastion', 'shadling', 'shadling'] }, { id: 'h1', kind: 'hoard', x: 26, z: -62, after: 'boss' },
  ],
  packs: [
    { x: -46.5, z: 88.5, of: ['shadling', 'shadling', 'shadling'] }, { x: 44, z: 26, of: ['shadling', 'shadling', 'courser'] }, { x: 180, z: 100, of: ['courser', 'courser'] }, { x: 136.5, z: 166.5, of: ['shadling', 'shadling', 'ticker', 'ticker'] },
    { x: 20, z: -36, of: ['shadling', 'shadling', 'shadling', 'stalker'] }, { x: 40, z: -140, of: ['shadling', 'shadling', 'bastion'] }, { x: -100, z: -50, of: ['shadling', 'shadling', 'moth'] }, { x: 124, z: 76, of: ['mimic'] },
  ],
  zones: [{ id: 'z1', kind: 'still', x: -40, z: 62, r: 9 }, { id: 'z2', kind: 'surge', x: 16, z: -46, r: 9 }, { id: 'z3', kind: 'still', x: 30, z: -108, r: 9 }, { id: 'z4', kind: 'surge', x: 124, z: 76, r: 8 }],
};
