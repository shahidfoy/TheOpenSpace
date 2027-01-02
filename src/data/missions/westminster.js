import { GRID } from './westminsterGrid.js';

// WESTMINSTER, for the hunt of the Chronarch. Metres east (x) and south (z) of 51.5005 N, 0.1262 W: Whitehall coming down from
// the north, Parliament Square, and the great clock over the corner where it stands. It has eaten that one too.
export const MAP = {
  grid: GRID, stages: ['keys', 'hunt', 'god'], god: 'chronarch',
  foes: { common: ['shadling', 'shadling', 'shade', 'ticker'], elite: ['stalker', 'reaper', 'bastion', 'wisp'] },
  start: { x: 0, z: -172, yaw: 0 },
  breach: { x: 52, z: -14, r: 24, y: 34 },
  names: [['Whitehall', 0, -150], ['Parliament Square', -50, 0], ['Big Ben', 90, -20], ['Westminster Bridge', 150, -46], ['Broad Sanctuary', -110, 62], ['Old Palace Yard', 14, 120]],
  keys: [
    { id: 'k1', name: 'Abbey echo', x: -96, z: 66, guard: ['shadling', 'shadling', 'shadling', 'ticker', 'ticker', 'wisp'] },
    { id: 'k2', name: 'Bridge echo', x: 148, z: -46, guard: ['shadling', 'shadling', 'shadling', 'bastion'] },
    { id: 'k3', name: 'Palace Yard echo', x: 14, z: 126, guard: ['shadling', 'shadling', 'shadling', 'shadling', 'stalker', 'wisp'] },
  ],
  hunt: [{ type: 'ravager', x: -52, z: -8, name: 'Parliament Square' }],
  anchors: [], gates: [],
  core: { id: 'core', x: 52, z: -14 }, beacon: { id: 'beacon', x: -56, z: 14, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: 4.5, z: -118.5 }, { id: 'c2', kind: 'crate', x: -130, z: -84 }, { id: 'c3', kind: 'crate', x: 50, z: -140 }, { id: 'c4', kind: 'crate', x: -130, z: 60 }, { id: 'c5', kind: 'crate', x: 10.5, z: 61.5 }, { id: 'c6', kind: 'crate', x: 158, z: -130 },
    { id: 'r1', kind: 'coffer', x: -60, z: -70, guard: ['bastion', 'shadling', 'shadling'] }, { id: 'r2', kind: 'coffer', x: 14, z: 180, guard: ['stalker', 'wisp', 'ticker', 'ticker'] }, { id: 'v1', kind: 'vault', x: -170, z: 76, guard: ['alpha', 'bastion', 'shadling', 'shadling'] },
    { id: 'h1', kind: 'reliquary', x: 52, z: -2, after: 'boss' },
  ],
  packs: [{ x: -4, z: -92, of: ['shadling', 'shadling', 'shadling', 'ticker'] }, { x: -40, z: 30, of: ['shadling', 'shadling', 'shadling', 'stalker'] }, { x: 100, z: -50, of: ['shade', 'shade', 'shade', 'shade'] }, { x: 14, z: 90, of: ['shadling', 'shadling', 'ticker', 'ticker'] }],
  zones: [{ id: 'z1', kind: 'still', x: 30, z: 6, r: 9 }, { id: 'z2', kind: 'surge', x: 74, z: -38, r: 9 }, { id: 'z3', kind: 'still', x: -76, z: -24, r: 9 }, { id: 'z4', kind: 'surge', x: -80, z: 40, r: 9 }],
};
