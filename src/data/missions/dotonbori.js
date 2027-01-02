import { GRID } from './dotonboriGrid.js';

// DOTONBORI, for the Undertow. Metres east (x) and south (z) of 34.6687 N, 135.5010 E: Midosuji on the left with its bridge
// over the canal, Dotonbori street running off to the right, Shinsaibashi-suji on the far bank. No cars: most of it is
// arcades, and the boulevard is where you fight.
export const MAP = {
  grid: GRID, stages: ['keys', 'siege', 'hunt'], boss: 'tidemaw',
  foes: { common: ['shadling', 'shadling', 'kasa', 'chochin', 'ticker'], elite: ['stalker', 'wisp'] },
  start: { x: -62, z: 128, yaw: 3.14 },
  breach: { x: -60, z: -38, r: 22, y: 25 },       // over the canal bridge
  names: [['Midosuji', -62, 100], ['Dotonbori', 80, -3], ['Hozenji Yokocho', 114, 75], ['Shinsaibashi-suji', 28, -105], ['Canal Bridge', -60, -40], ['North Bank', 90, -76]],
  keys: [
    { id: 'k1', name: 'Hozenji echo', x: 115.5, z: 88.5, guard: ['shadling', 'shadling', 'ticker', 'ticker', 'stalker'] },
    { id: 'k2', name: 'Dotonbori echo', x: 78, z: -3, guard: ['chochin', 'chochin', 'kasa', 'kasa', 'wisp'] },
    { id: 'k3', name: 'Shinsaibashi echo', x: 28, z: -108, guard: ['shadling', 'shadling', 'ticker', 'ticker', 'ticker', 'stalker', 'wisp'] },
  ],
  siege: { x: -60, z: -66, r: 11, name: 'Canal bridge', waves: [['shadling', 'shadling', 'shadling', 'ticker', 'ticker'], ['shadling', 'shadling', 'shadling', 'ticker', 'ticker', 'ticker', 'wisp'], ['shadling', 'shadling', 'shadling', 'shadling', 'stalker', 'wisp', 'ticker', 'ticker']] },
  hunt: [{ type: 'harrier', x: -62, z: 20, name: 'Midosuji' }],
  anchors: [], gates: [],
  core: { id: 'core', x: -61.5, z: -1.5 }, beacon: { id: 'beacon', x: -62, z: 74, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -78, z: 66 }, { id: 'c2', kind: 'crate', x: -14, z: 58 }, { id: 'c3', kind: 'crate', x: 28, z: 30 }, { id: 'c4', kind: 'crate', x: 52, z: 92 },
    { id: 'c5', kind: 'crate', x: 150, z: -4 }, { id: 'c6', kind: 'crate', x: 58.5, z: -82.5 }, { id: 'c7', kind: 'crate', x: -118.5, z: -79.5 },
    { id: 'r1', kind: 'coffer', x: 150, z: -110, guard: ['stalker', 'ticker', 'ticker', 'ticker'] }, { id: 'v1', kind: 'vault', x: -150, z: 20, guard: ['alpha', 'shadling', 'shadling'] }, { id: 'h1', kind: 'hoard', x: -54, z: -6, after: 'boss' },
  ],
  packs: [
    { x: -60, z: 96, of: ['shadling', 'shadling', 'shadling'] }, { x: 28, z: 58, of: ['kasa', 'kasa', 'ticker'] }, { x: 20, z: -3, of: ['shadling', 'shadling', 'shadling', 'shadling'] },
    { x: 114, z: 30, of: ['shadling', 'shadling', 'ticker'] }, { x: -10.5, z: -82.5, of: ['shadling', 'shadling', 'stalker'] }, { x: 70, z: 92, of: ['chochin', 'chochin', 'chochin'] }, { x: 28, z: -84, of: ['mimic'] },
  ],
  zones: [{ id: 'z1', kind: 'still', x: -62, z: 48, r: 9 }, { id: 'z2', kind: 'surge', x: 46, z: -3, r: 8 }, { id: 'z3', kind: 'still', x: 28, z: -84, r: 8 }, { id: 'z4', kind: 'surge', x: -60, z: -84, r: 9 }, { id: 'z5', kind: 'surge', x: -56, z: 12, r: 9 }],
};
