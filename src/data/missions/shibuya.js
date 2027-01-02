import { GRID } from './shibuyaGrid.js';

// SHIBUYA, for the Temporal Breach. Metres east (x) and south (z) of the middle of the Scramble (35.6595 N, 139.7005 E),
// the zone's own metres: the real streets, nothing built twice. Every point is checked against the walk grid by
// test/mission.test.js.
export const MAP = {
  grid: GRID, stages: ['keys', 'hunt', 'anchors'], boss: 'riftborn',
  foes: { common: ['shadling', 'shadling', 'shadling', 'chochin', 'ticker'], elite: ['stalker', 'stalker', 'wisp'] },
  start: { x: -139, z: 17, yaw: 1.75 },          // Dogenzaka, looking down the hill to the 109 and the tear beyond it
  breach: { x: 0, z: -3, r: 24, y: 24 },         // over the middle of the crossing
  names: [                                        // what the parts of it are called, nearest first
    ['Dogenzaka', -139, 17], ['The 109', -112, 0], ['Center-gai', -88, -67], ['Scramble Crossing', 0, 0], ['Hachiko Square', 20, 14],
    ['Koen-dori', 21, -90], ['Station West Exit', 18, 66], ['Miyashita', 80, -45], ['Station East Exit', 100, 18],
  ],
  // the echoes: a key each, and what sits on them
  keys: [
    { id: 'k1', name: 'Center-gai echo', x: -88, z: -67, guard: ['shadling', 'shadling', 'shadling', 'stalker'] },
    { id: 'k2', name: 'Miyashita echo', x: 93, z: -76, guard: ['shadling', 'shadling', 'shadling', 'shadling', 'stalker'] },
    { id: 'k3', name: 'West Exit echo', x: 18, z: 74, guard: ['shadling', 'shadling', 'shadling', 'shadling', 'shadling', 'stalker'] },
  ],
  hunt: [{ type: 'ravager', x: 6, z: 5, name: 'Scramble' }],
  anchors: [{ id: 'a1', x: -31, z: -4 }, { id: 'a2', x: 20, z: 14 }, { id: 'a3', x: 15, z: -28 }],
  core: { id: 'core', x: 0, z: -3 },              // (what the choice is made at, and where the Riftborn comes out)
  beacon: { id: 'beacon', x: 21, z: 56, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -127, z: 2 }, { id: 'c2', kind: 'crate', x: -115, z: -64 }, { id: 'c3', kind: 'crate', x: -70, z: -61 },
    { id: 'c4', kind: 'crate', x: -25, z: -19 }, { id: 'c5', kind: 'crate', x: 21, z: -91 }, { id: 'c6', kind: 'crate', x: 104, z: -46 },
    { id: 'c7', kind: 'crate', x: -13, z: 50 }, { id: 'c8', kind: 'crate', x: 34, z: 83 }, { id: 'c9', kind: 'crate', x: 74, z: 8 },
    { id: 'v1', kind: 'vault', x: 112, z: 23, guard: ['alpha', 'shadling', 'shadling'] },
    { id: 'r1', kind: 'coffer', x: 21, z: -74, guard: ['stalker', 'shadling', 'shadling'] }, { id: 'h1', kind: 'hoard', x: 8, z: -3, after: 'boss' },
  ],
  // small packs on the way, so that no street is empty
  packs: [
    { x: -112, z: 4, of: ['shadling', 'shadling', 'shadling'] }, { x: -115.5, z: -28.5, of: ['chochin', 'chochin'] }, { x: -55, z: 2, of: ['shadling', 'shadling', 'shadling', 'shadling'] },
    { x: 24, z: -70, of: ['shadling', 'shadling', 'stalker'] }, { x: -10, z: 38, of: ['shadling', 'shadling', 'shadling'] }, { x: 80, z: -12, of: ['shadling', 'shadling', 'chochin'] }, { x: 101, z: -79, of: ['mimic'] },
  ],
  // where time does not run as it should
  //   still: whatever comes after you in there is slow · surge: they are quicker, and your energy comes back three times as fast
  zones: [
    { id: 'z1', kind: 'still', x: -100, z: 5, r: 9 }, { id: 'z2', kind: 'surge', x: -92, z: -71, r: 8 }, { id: 'z3', kind: 'still', x: 21, z: -50, r: 8 },
    { id: 'z4', kind: 'surge', x: 101, z: -79, r: 9 }, { id: 'z5', kind: 'still', x: 10, z: 52, r: 9 }, { id: 'z6', kind: 'surge', x: 18, z: 2, r: 9 }, { id: 'z7', kind: 'still', x: -22, z: 4, r: 9 },
  ],
};
