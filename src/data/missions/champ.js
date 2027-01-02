import { GRID } from './champGrid.js';

// THE CHAMP DE MARS, for the hunt of Seraph Zero. Metres east (x) and south (z) of 48.8570 N, 2.2962 E: the long lawns, and the
// tower over the north-west end of them. Open ground on every side, so a car goes anywhere, and there is nothing to hide behind.
export const MAP = {
  grid: GRID, stages: ['gates', 'anchors', 'god'], god: 'seraph', pace: 15,
  foes: { common: ['shadling', 'shadling', 'courser', 'courser', 'ticker'], elite: ['wisp', 'moth', 'bastion', 'weaver'] },
  start: { x: 132, z: 132, yaw: -2.36 },
  breach: { x: 0, z: 0, r: 26, y: 40 },
  names: [['Champ de Mars', 0, 0], ['Eiffel Tower', -125, -150], ['École Militaire', 150, 150], ['Avenue de la Bourdonnais', 60, -120], ['Avenue de Suffren', -110, 90]],
  gates: [{ id: 'g1', x: 72, z: 84 }, { id: 'g2', x: 150, z: 6 }, { id: 'g3', x: 66, z: -84 }, { id: 'g4', x: -18, z: -140 }, { id: 'g5', x: -124, z: -150 }, { id: 'g6', x: -112, z: -28 }, { id: 'g7', x: -36, z: 66 }, { id: 'g8', x: 36, z: 12 }],
  anchors: [{ id: 'a1', x: -44, z: -38 }, { id: 'a2', x: 44, z: -32 }, { id: 'a3', x: 2, z: 48 }],
  keys: [], hunt: [],
  core: { id: 'core', x: 0, z: 0 }, beacon: { id: 'beacon', x: 84, z: 84, r: 7 },
  caches: [
    { id: 'c1', kind: 'crate', x: 110, z: 60 }, { id: 'c2', kind: 'crate', x: 180, z: -40 }, { id: 'c3', kind: 'crate', x: 20, z: -110 }, { id: 'c4', kind: 'crate', x: -80, z: -190 }, { id: 'c5', kind: 'crate', x: -170, z: -130 }, { id: 'c6', kind: 'crate', x: -66, z: 30 }, { id: 'c7', kind: 'crate', x: 20, z: 130 },
    { id: 'r1', kind: 'coffer', x: -128, z: -176, guard: ['bastion', 'wisp', 'courser', 'courser'] }, { id: 'r2', kind: 'coffer', x: 190, z: 90, guard: ['weaver', 'bastion', 'shadling', 'shadling'] }, { id: 'v1', kind: 'vault', x: 60, z: 180, guard: ['alpha', 'bastion', 'weaver'] },
    { id: 'h1', kind: 'reliquary', x: 0, z: 13, after: 'boss' },
  ],
  packs: [{ x: 100, z: 96, of: ['shadling', 'shadling', 'shadling', 'courser'] }, { x: 110, z: -36, of: ['courser', 'courser', 'courser'] }, { x: 20, z: -124, of: ['moth', 'moth', 'wisp'] }, { x: -84, z: -130, of: ['courser', 'courser', 'bastion'] }, { x: -80, z: 10, of: ['shadling', 'shadling', 'shadling', 'weaver'] }],
  zones: [{ id: 'z1', kind: 'surge', x: 30, z: 26, r: 10 }, { id: 'z2', kind: 'still', x: -30, z: 20, r: 10 }, { id: 'z3', kind: 'surge', x: -20, z: -30, r: 10 }, { id: 'z4', kind: 'still', x: 90, z: 40, r: 9 }],
};
