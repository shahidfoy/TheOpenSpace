import { GRID } from './asakusaGrid.js';

// ASAKUSA, for the hunt of Orochi. Metres east (x) and south (z) of 35.7140 N, 139.7967 E: the lane of shops comes up from the
// south, the great hall stands in the middle, and behind it is open ground. On foot: nobody drives through a temple.
export const MAP = {
  grid: GRID, stages: ['siege', 'hunt', 'god'], god: 'orochi',
  foes: { common: ['shadling', 'kasa', 'ticker', 'ticker'], elite: ['stalker', 'tengu', 'weaver', 'wisp'] },
  start: { x: -14, z: 112, yaw: 3.14 },
  breach: { x: 12, z: -142, r: 24, y: 28 },
  names: [['Nakamise', -14, 90], ['Senso-ji', 0, -50], ['Temple Grounds', 50, -60], ['Behind The Hall', 12, -140], ['Hanayashiki Lane', -70, -70], ['Denboin-dori', -60, 128]],
  siege: { x: 46, z: -76, r: 12, name: 'Temple grounds', waves: [['shadling', 'shadling', 'shadling', 'shadling', 'ticker', 'ticker'], ['shadling', 'shadling', 'shadling', 'ticker', 'ticker', 'ticker', 'weaver'], ['ticker', 'ticker', 'ticker', 'ticker', 'stalker', 'stalker', 'weaver'], ['shadling', 'shadling', 'shadling', 'bastion', 'bastion', 'weaver', 'wisp']] },
  hunt: [{ type: 'ravager', x: 48, z: -24, name: 'East gate' }, { type: 'harrier', x: -76, z: -66, name: 'West garden' }],
  keys: [], anchors: [], gates: [],
  core: { id: 'core', x: 12, z: -142 }, beacon: { id: 'beacon', x: -86, z: 28, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -13.5, z: 67.5 }, { id: 'c2', kind: 'crate', x: 30, z: 36 }, { id: 'c3', kind: 'crate', x: -110, z: -12 }, { id: 'c4', kind: 'crate', x: 58.5, z: 115.5 }, { id: 'c5', kind: 'crate', x: 62, z: -90 }, { id: 'c6', kind: 'crate', x: -36, z: -44 },
    { id: 'r1', kind: 'coffer', x: -90, z: -120, guard: ['stalker', 'weaver', 'shadling', 'shadling'] }, { id: 'r2', kind: 'coffer', x: 120, z: 30, guard: ['bastion', 'ticker', 'ticker'] }, { id: 'v1', kind: 'vault', x: -60, z: -160, guard: ['alpha', 'weaver', 'shadling', 'shadling'] },
    { id: 'h1', kind: 'reliquary', x: 12, z: -130, after: 'boss' },
  ],
  packs: [{ x: -12, z: 40, of: ['shadling', 'shadling', 'shadling', 'ticker'] }, { x: 43.5, z: 19.5, of: ['shadling', 'shadling', 'shadling', 'stalker'] }, { x: -90, z: 18, of: ['kasa', 'kasa', 'kasa', 'tengu'] }, { x: -60, z: -90, of: ['shadling', 'shadling', 'wisp'] }, { x: 42, z: -130, of: ['shadling', 'shadling', 'shadling', 'weaver'] }],
  zones: [{ id: 'z1', kind: 'still', x: 36, z: -58, r: 9 }, { id: 'z2', kind: 'surge', x: 30, z: -124, r: 9 }, { id: 'z3', kind: 'still', x: -14, z: -150, r: 9 }, { id: 'z4', kind: 'surge', x: -66, z: -58, r: 9 }],
};
