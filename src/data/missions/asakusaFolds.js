import { MAP as HERE } from './asakusa.js';

// ASAKUSA again, for the Paper Empress: the same grounds (asakusa.js has them), in from the west garden. She has the open
// ground east of the hall, and one who has forgotten his name keeps the lane for her.
const kasa = 'kasa', lamp = 'chochin';
export const MAP = {
  ...HERE, stages: ['keys', 'hunt', 'anchors'], god: undefined, boss: 'empress',
  foes: { common: [kasa, kasa, kasa, lamp, 'ticker'], elite: ['moth', 'moth', 'weaver'] },
  start: { x: -84, z: 30, yaw: 1.57 },
  breach: { x: 46, z: -76, r: 22, y: 27 },
  siege: null,
  keys: [
    { id: 'k1', name: 'Nakamise fold', x: -13.5, z: 67.5, guard: [kasa, kasa, kasa, lamp, 'moth'] },
    { id: 'k2', name: 'Garden fold', x: -76, z: -66, guard: [lamp, lamp, kasa, kasa, 'weaver'] },
    { id: 'k3', name: 'Hall fold', x: 12, z: -130, guard: [kasa, kasa, kasa, kasa, 'moth', 'moth'] },
  ],
  hunt: [{ type: 'ronin', x: 43.5, z: 19.5, name: 'East gate' }],
  anchors: [{ id: 'a1', x: 30, z: -56 }, { id: 'a2', x: 62, z: -90 }, { id: 'a3', x: 48, z: -24 }],
  core: { id: 'core', x: 46, z: -76 }, beacon: { id: 'beacon', x: -14, z: 112, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: -36, z: -44 }, { id: 'c2', kind: 'crate', x: 30, z: 36 }, { id: 'c3', kind: 'crate', x: -110, z: -12 }, { id: 'c4', kind: 'crate', x: 58.5, z: 115.5 }, { id: 'c5', kind: 'crate', x: -60, z: -90 }, { id: 'c6', kind: 'crate', x: 42, z: -130 },
    { id: 'r1', kind: 'coffer', x: -90, z: -120, guard: ['moth', kasa, kasa] }, { id: 'r2', kind: 'coffer', x: 120, z: 30, guard: ['weaver', lamp, lamp] }, { id: 'v1', kind: 'vault', x: -60, z: -160, guard: ['alpha', 'moth', kasa, kasa] }, { id: 'h1', kind: 'hoard', x: 48, z: -62, after: 'boss' },
  ],
  packs: [{ x: -12, z: 40, of: [kasa, kasa, kasa, lamp] }, { x: -112, z: -10, of: ['ticker', 'ticker', kasa] }, { x: 30, z: -124, of: [lamp, lamp, 'moth'] }, { x: -14, z: -150, of: ['mimic'] }, { x: 28.5, z: 61.5, of: ['mimic'] }],
};
