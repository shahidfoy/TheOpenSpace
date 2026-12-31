// THE RYFTS: what comes through a tear in time. Nothing about them is a person: dark splinters that hang together round
// a lit core. Their numbers are here, their minds in sim/mission/foes.js, their looks in render/mission/ryftModels.js.
//
//   hp, speed (m/s), radius (m), height (m), hover (m over the ground), daze: how much of the daze meter a point of damage fills
//   see: how far they notice you (m); poise: light blows do not stagger them; score: how much of the pressure budget one takes
//   attacks: { id, kind, range: [from, to], wind (s), dmg, tell, cd (s) ...}; kind is what the hazard looks like (hazards.js)
//     melee: a cone in front of the foe where it then is · circle / ring / line: on the ground, where they were laid
//     tell: 'yellow' can be blocked, parried or dodged; 'red' only dodged
//   drops: rolled when it falls, { item: [chance, from, to] }
export const RYFTS = {
  shadling: {
    name: 'Shadling', rank: 'common', hp: 70, speed: 4.8, radius: 0.55, height: 1.15, hover: 0, daze: 0.02, see: 26, score: 1, color: 0x9a5cff,
    attacks: [
      { id: 'pounce', kind: 'melee', range: [0, 2.6], wind: 0.6, dmg: 8, tell: 'yellow', cd: 1.7, reach: 2.7, arc: 1.1, lunge: 5 },
      { id: 'leap', kind: 'circle', range: [4, 8], wind: 0.85, dmg: 10, tell: 'yellow', cd: 4.2, r: 1.7, jump: true },
    ],
    drops: { fragment: [0.65, 1, 2], crystal: [0.08, 1, 1] },
  },
  stalker: {
    name: 'Stalker', rank: 'elite', hp: 270, speed: 5.9, radius: 0.6, height: 2.5, hover: 0.25, daze: 0.0062, see: 34, score: 4, color: 0x38e1ff,
    blink: { cd: 4.5, dodge: 0.3, behind: 2.6 },
    attacks: [
      { id: 'rake', kind: 'melee', range: [0, 3.2], wind: 0.5, dmg: 13, tell: 'yellow', cd: 1.6, reach: 3.3, arc: 1.2, lunge: 6 },
      { id: 'lance', kind: 'line', range: [5, 18], wind: 0.95, dmg: 16, tell: 'red', cd: 5, len: 20, w: 1.5 },
    ],
    drops: { fragment: [1, 2, 4], crystal: [0.6, 1, 2], filament: [0.55, 1, 2] },
  },
  ravager: {
    name: 'Ravager', rank: 'miniboss', hp: 1900, speed: 3.7, radius: 1.5, height: 3.7, hover: 0, daze: 0.00125, see: 60, score: 12, poise: true, color: 0xff7a2a,
    armour: 0.55, // (of the damage gets through its plates, until its daze is full and they swing open)
    attacks: [
      { id: 'hammer', kind: 'melee', range: [0, 5], wind: 0.85, dmg: 22, tell: 'yellow', cd: 2, reach: 5, arc: 1.15, lunge: 3 },
      { id: 'quake', kind: 'ring', range: [0, 14], wind: 1.15, dmg: 18, tell: 'red', cd: 7, r: 15, speed: 11 },
      { id: 'boulders', kind: 'circle', range: [6, 30], wind: 1.35, dmg: 20, tell: 'red', cd: 6.5, r: 2.9, scatter: 4 },
      { id: 'charge', kind: 'line', range: [7, 24], wind: 1.15, dmg: 26, tell: 'red', cd: 9, len: 19, w: 3.2, rush: 19 },
      { id: 'call', kind: 'summon', range: [0, 60], wind: 1.2, cd: 20, what: 'shadling', n: 3 },
    ],
    drops: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [1, 2, 4], plate: [1, 2, 3], heart: [0.3, 1, 1] },
  },
  riftborn: {
    name: 'The Riftborn', title: 'Hour Without Hands', rank: 'boss', hp: 5200, speed: 2.8, radius: 2, height: 6.5, hover: 1.1, daze: 0.00055, see: 90, score: 30, poise: true, color: 0xff3d8a,
    armour: 0.7,
    phases: [1, 0.66, 0.33], // (what is left of its health as each begins)
    attacks: [
      { id: 'sweep', kind: 'melee', range: [0, 7], wind: 0.95, dmg: 22, tell: 'yellow', cd: 2.4, reach: 7, arc: 1.4, lunge: 2 },
      { id: 'seconds', kind: 'circle', range: [0, 45], wind: 1.2, dmg: 17, tell: 'red', cd: 5, r: 2.6, scatter: 6 },
      { id: 'chime', kind: 'ring', range: [0, 45], wind: 1.25, dmg: 19, tell: 'red', cd: 8, r: 26, speed: 12 },
      { id: 'hands', kind: 'hands', range: [0, 45], wind: 1.5, dmg: 24, tell: 'red', cd: 10, len: 26, w: 2.4, from: 2 },
      { id: 'rewind', kind: 'summon', range: [0, 60], wind: 1.3, cd: 22, what: 'shadling', n: 4, from: 1 },
      { id: 'collapse', kind: 'circle', range: [0, 60], wind: 3, dmg: 48, tell: 'red', cd: 24, r: 15, self: true, from: 3 },
    ],
    drops: { fragment: [1, 18, 26], crystal: [1, 8, 12], filament: [1, 4, 6], plate: [1, 3, 5], heart: [1, 1, 2], hourglass: [1, 1, 1] },
  },
};
// an elite with a name: the guard of the frozen vault
export const ALPHA = { name: 'Stalker Alpha', hp: 3.4, dmg: 1.3, scale: 1.35 };
