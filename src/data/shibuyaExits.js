// THE WAYS DOWN TO SHIBUYA STATION, as they really are. In the zone's own metres (data/plateau.js).
//
// EXITS: the numbers over them, which the map tiles leave out: [number, x, z]. (c) OpenStreetMap contributors, ODbL: the
// railway=subway_entrance nodes with a ref, read 31 December 2026.
export const EXITS = [
  ['A0', -180.4, 14.7], ['A1', -135.2, 30.7], ['A2', -128.6, -2.8], ['A3', -82.1, -24.2], ['A4', -51.4, 4.2], ['A5a', -31.9, 22], ['A5b', -34.7, 42.6],
  ['A6a', -32.2, -17.1], ['A6b', 0.6, -21.7], ['A6c', 4.4, -45.2], ['A7a', 25.5, -10.5], ['A7b', 40.6, -3.7], ['A8', 38.7, 52.6],
  ['B1', 177.6, -235.8], ['B2', 157, -47.4], ['B3', 177.5, -49.9], ['B4', 195.7, 20.2], ['B6', 182.3, 119.5], ['B7', 97.4, 32.9],
  ['C1', 285.5, 177.3], ['C2', 239.1, 200], ['C3', 203.9, 131.4], ['20a', 183.9, -118.6], ['21', 114.5, 14.7],
];
// ROOFS: the entrances the survey has as things on the pavement (PLATEAU's 地下出入口, furniture code 39: these three are all of
// them). It has them as shells with no stair, and one of ours stood beside each. Now ours stands in its place and the shell is
// not drawn (plateauWorker.js). open: the middle of the end you go in at (set in from the kerb by half a metre, where the survey
// has it standing on the kerb itself); down: the way its steps go; len: how long the shell is. The real ones are 2.3 m wide over
// all; ours 2.5, for two people to pass on the steps: ROOF_HW is half the width between its walls.
export const ROOF_HW = 1;
export const ROOFS = [
  { no: 'B2', open: [156.5, -54.1], down: [0.052, 0.999], len: 11 },
  { no: 'B3', open: [178.1, -56.1], down: [0.052, 0.999], len: 11 },
  { no: 'B4', open: [192.3, 8.9], down: [0.358, 0.934], len: 12.1 },
];
// PAVILIONS: the flat-roofed glass houses over the stairs before MAGNET, at the scramble (under/pavilion.js). Their outlines are
// OpenStreetMap's buildings 142438895 and 142438894; which end each is entered by, and how they look, from photographs (Wikimedia
// Commons, and the street as it was in December 2024 and November 2026). open: the middle of the roof's front edge; down: the way
// its steps go; len: the roof's length; hw: half the stair's width; vent: with the tall vent on its back.
export const PAVILIONS = [
  { no: 'A7a', open: [23.1, -12.8], down: [0.674, 0.738], len: 7.9, hw: 1.2, vent: true },
  { no: 'A7b', open: [45.9, -3.1], down: [-0.996, -0.087], len: 8.6, hw: 1.2 },
];
