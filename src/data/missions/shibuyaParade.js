import { MAP as HERE } from './shibuya.js';

// SHIBUYA again, for the Night Parade: the same streets (shibuya.js has them), walked the other way, with other company.
// It begins at the crossing with lanterns coming down every street that leads to it.
const kasa = 'kasa', lamp = 'chochin';
export const MAP = {
  ...HERE, stages: ['siege', 'keys', 'hunt'], boss: 'gasha',
  foes: { common: [lamp, lamp, kasa, kasa, 'shadling'], elite: ['tengu', 'tengu', 'weaver'] },
  start: { x: 80, z: -12, yaw: -1.57 },
  siege: { x: 6, z: 5, r: 12, name: 'Scramble', waves: [[lamp, lamp, lamp, kasa, kasa], [kasa, kasa, kasa, kasa, lamp, lamp, 'tengu'], [lamp, lamp, lamp, lamp, kasa, kasa, 'tengu', 'tengu']] },
  keys: [
    { id: 'k1', name: 'Center-gai lantern', x: -88, z: -67, guard: [lamp, lamp, lamp, kasa, 'tengu'] },
    { id: 'k2', name: 'Koen-dori lantern', x: 21, z: -91, guard: [kasa, kasa, kasa, kasa, 'tengu'] },
    { id: 'k3', name: 'West Exit lantern', x: 18, z: 74, guard: [lamp, lamp, kasa, kasa, 'weaver', 'tengu'] },
  ],
  hunt: [{ type: 'kitsune', x: -55, z: 2, name: 'The 109' }],
  anchors: [],
  beacon: { id: 'beacon', x: -127, z: 2, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -139, z: 17 }, { id: 'c2', kind: 'crate', x: -115, z: -64 }, { id: 'c4', kind: 'crate', x: -25, z: -19 }, { id: 'c6', kind: 'crate', x: 104, z: -46 }, { id: 'c7', kind: 'crate', x: -13, z: 50 }, { id: 'c8', kind: 'crate', x: 34, z: 83 }, { id: 'c9', kind: 'crate', x: 74, z: 8 },
    { id: 'v1', kind: 'vault', x: 112, z: 23, guard: ['alpha', lamp, lamp] }, { id: 'r1', kind: 'coffer', x: 93, z: -76, guard: ['tengu', kasa, kasa] }, { id: 'h1', kind: 'hoard', x: 8, z: -3, after: 'boss' },
  ],
  // (the last two are not what they look like)
  packs: [
    { x: 24, z: -70, of: [lamp, lamp, kasa] }, { x: -112, z: 4, of: [kasa, kasa, kasa] }, { x: -115.5, z: -28.5, of: [lamp, lamp, lamp] }, { x: -10, z: 38, of: [kasa, kasa, lamp] }, { x: 21, z: 56, of: [lamp, lamp, 'tengu'] },
    { x: -70, z: -61, of: ['mimic'] }, { x: 18, z: 14, of: ['mimic'] },
  ],
};
