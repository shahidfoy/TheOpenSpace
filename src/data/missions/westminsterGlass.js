import { MAP as HERE } from './westminster.js';

// WESTMINSTER again, for the First Hour: the same streets (westminster.js has them), up from the south. Black glass, all of
// it: the first things that ever came through, and the one they came with.
const dog = 'shade';
export const MAP = {
  ...HERE, stages: ['keys', 'anchors', 'hunt'], god: undefined, boss: 'firstborn',
  foes: { common: [dog, dog, dog, dog, 'ticker'], elite: ['reaper', 'reaper', 'wisp'] },
  start: { x: 14, z: 180, yaw: 3.14 },
  breach: { x: -52, z: -8, r: 24, y: 28 },
  keys: [
    { id: 'k1', name: 'Abbey splinter', x: -96, z: 66, guard: [dog, dog, dog, dog, 'reaper'] },
    { id: 'k2', name: 'Bridge splinter', x: 148, z: -46, guard: [dog, dog, dog, 'reaper', 'reaper'] },
    { id: 'k3', name: 'Whitehall splinter', x: 4.5, z: -118.5, guard: [dog, dog, dog, dog, dog, 'reaper'] },
  ],
  anchors: [{ id: 'a1', x: -76, z: -24 }, { id: 'a2', x: -40, z: 30 }, { id: 'a3', x: 4, z: -4 }],
  hunt: [{ type: 'colossus', x: 52, z: -14, name: 'Big Ben' }],
  core: { id: 'core', x: -52, z: -8 }, beacon: { id: 'beacon', x: 13.5, z: 118.5, r: 7 },
  caches: [
    { id: 'c2', kind: 'crate', x: -130, z: -84 }, { id: 'c3', kind: 'crate', x: 50, z: -140 }, { id: 'c4', kind: 'crate', x: -130, z: 60 }, { id: 'c5', kind: 'crate', x: 10.5, z: 61.5 }, { id: 'c6', kind: 'crate', x: 158, z: -130 }, { id: 'c7', kind: 'crate', x: 0, z: -172 },
    { id: 'r1', kind: 'coffer', x: -60, z: -70, guard: ['reaper', dog, dog, dog] }, { id: 'v1', kind: 'vault', x: -170, z: 76, guard: ['alpha', 'reaper', dog, dog] }, { id: 'h1', kind: 'hoard', x: -56, z: 14, after: 'boss' },
  ],
  packs: [{ x: 14, z: 90, of: [dog, dog, dog] }, { x: -4, z: -92, of: [dog, dog, dog, 'ticker'] }, { x: 100, z: -50, of: [dog, dog, dog, dog] }, { x: 74, z: -38, of: [dog, dog, 'reaper'] }, { x: -80, z: 40, of: [dog, dog, dog] }, { x: -110, z: 62, of: ['mimic'] }],
};
