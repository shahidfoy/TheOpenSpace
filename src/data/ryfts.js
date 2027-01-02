// THE RYFTS: what comes through a tear in time. Each is made of what the city it came through has lost: clocks, masks, cars,
// rope, railway iron, with a light inside it. Their numbers are here, their minds in sim/mission/foes.js, their looks in render/mission/ryftModels.js.
//
//   hp, speed (m/s), radius (m), height (m), hover (m over the ground), daze: how much of the daze meter a point of damage fills
//   see: how far they notice you (m); poise: light blows do not stagger them; score: how much of the pressure budget one takes
//   attacks: { id, kind, range: [from, to], wind (s), dmg, tell, cd (s) ...}; kind is what the hazard looks like (hazards.js)
//     melee: a cone in front of the foe where it then is · circle / ring / line: on the ground, where they were laid
//     tell: 'yellow' can be blocked, parried or dodged; 'red' only dodged
//     donut: a ring you are safe in the middle of · cross: lines out of it on every side · lanes: lines side by side, with gaps
//     to stand in · beam: a line that turns (turn: rad/s, for dur s) · burst: it goes up itself · mend: it puts the others right
//   front: nothing light gets through it from before (a shield) · god: one of the great ones: its wards have to be broken
//   at every change before it can be hurt again (wards: how many)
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
  // ---- the small ones
  ticker: {
    name: 'Ticker', rank: 'common', hp: 42, speed: 6.4, radius: 0.5, height: 1.2, hover: 0.1, daze: 0.03, see: 34, score: 1, color: 0xffb52a,
    attacks: [{ id: 'burst', kind: 'burst', range: [0, 3], wind: 0.95, dmg: 24, tell: 'red', cd: 9, r: 3.6 }],
    drops: { fragment: [0.7, 1, 3], crystal: [0.1, 1, 1] },
  },
  courser: {
    name: 'Courser', rank: 'common', hp: 110, speed: 11.5, radius: 0.7, height: 1.5, hover: 0, daze: 0.015, see: 70, score: 1, color: 0x2affc6,
    attacks: [
      { id: 'snap', kind: 'melee', range: [0, 3], wind: 0.5, dmg: 9, tell: 'yellow', cd: 1.8, reach: 3, arc: 1, lunge: 8 },
      { id: 'run', kind: 'line', range: [6, 18], wind: 0.8, dmg: 14, tell: 'red', cd: 5, len: 17, w: 1.9, rush: 24 },
    ],
    drops: { fragment: [0.8, 1, 3], crystal: [0.15, 1, 1] },
  },
  kasa: {
    name: 'Kasa', rank: 'common', hp: 78, speed: 5, radius: 0.55, height: 2.1, hover: 0, daze: 0.02, see: 32, score: 1, color: 0xff6f9a,
    attacks: [
      { id: 'twirl', kind: 'melee', range: [0, 2.6], wind: 0.65, dmg: 9, tell: 'yellow', cd: 2, reach: 2.9, arc: 3.14 },
      { id: 'hop', kind: 'circle', range: [3.5, 9], wind: 0.9, dmg: 11, tell: 'yellow', cd: 4, r: 1.9, jump: true },
      { id: 'drip', kind: 'circle', range: [7, 20], wind: 1.1, dmg: 8, tell: 'red', cd: 5.5, r: 1.5, scatter: 1 },
    ],
    drops: { fragment: [0.75, 1, 3], crystal: [0.1, 1, 1], filament: [0.06, 1, 1] },
  },
  // (yokai: what people here have always said is out at night. The lantern, the tengu of the mountain, the fox, and the one made of bones)
  chochin: {
    name: 'Chochin', rank: 'common', hp: 64, speed: 4.6, radius: 0.5, height: 1.9, hover: 0.7, daze: 0.022, see: 38, score: 1, color: 0xff8a3c, keep: 6,
    attacks: [
      { id: 'lick', kind: 'melee', range: [0, 2.6], wind: 0.6, dmg: 9, tell: 'yellow', cd: 2, reach: 2.9, arc: 0.9, lunge: 4 },
      { id: 'breath', kind: 'line', range: [3, 11], wind: 0.95, dmg: 11, tell: 'red', cd: 4.5, len: 10, w: 1.9 },
    ],
    drops: { fragment: [0.75, 1, 3], crystal: [0.12, 1, 1], filament: [0.08, 1, 1] },
  },
  tengu: {
    name: 'Tengu', rank: 'elite', hp: 320, speed: 6.4, radius: 0.65, height: 2.7, hover: 0, daze: 0.0058, see: 52, score: 4, color: 0xff4a3a,
    blink: { cd: 6, dodge: 0.24, behind: 3.4 },
    attacks: [
      { id: 'staff', kind: 'melee', range: [0, 3.6], wind: 0.55, dmg: 14, tell: 'yellow', cd: 1.6, reach: 3.8, arc: 1.3, lunge: 7 },
      { id: 'gale', kind: 'lanes', range: [5, 22], wind: 1.05, dmg: 15, tell: 'red', cd: 6, n: 3, gap: 4, len: 20, w: 1.8 },
      { id: 'stoop', kind: 'circle', range: [5, 16], wind: 0.95, dmg: 18, tell: 'red', cd: 5.5, r: 2.8, jump: true },
    ],
    drops: { fragment: [1, 2, 5], crystal: [0.75, 1, 2], filament: [0.55, 1, 2], plate: [0.12, 1, 1] },
  },
  // ---- the ones with a trick
  // (sham: it sits still, and looks like something you want, until you are near or somebody hits it. What it ate is yours)
  mimic: {
    name: 'Keepsake', rank: 'elite', hp: 330, speed: 6, radius: 0.9, height: 1.7, hover: 0, daze: 0.006, see: 5.5, score: 4, color: 0xffb040, sham: true,
    attacks: [
      { id: 'chomp', kind: 'melee', range: [0, 3.6], wind: 0.6, dmg: 19, tell: 'yellow', cd: 1.7, reach: 3.7, arc: 1, lunge: 8 },
      { id: 'lick', kind: 'line', range: [4, 14], wind: 0.9, dmg: 15, tell: 'red', cd: 4.5, len: 14, w: 1.3 },
      { id: 'flop', kind: 'circle', range: [4, 9], wind: 0.95, dmg: 20, tell: 'red', cd: 6, r: 2.7, jump: true },
    ],
    drops: { fragment: [1, 8, 14], crystal: [1, 2, 4], filament: [0.5, 1, 2], plate: [0.3, 1, 1], heart: [0.08, 1, 1] },
  },
  moth: {
    name: 'Lumen Moth', rank: 'elite', hp: 205, speed: 5.2, radius: 0.7, height: 2, hover: 1.7, daze: 0.008, see: 50, score: 3, color: 0xd6ff4a, keep: 11,
    attacks: [
      { id: 'dust', kind: 'circle', range: [3, 30], wind: 1.1, dmg: 10, tell: 'red', cd: 3.6, r: 2.5, scatter: 3 },
      { id: 'flash', kind: 'donut', range: [0, 9], wind: 1.2, dmg: 17, tell: 'red', cd: 8, r0: 2.6, r: 9 },
      { id: 'swoop', kind: 'line', range: [6, 20], wind: 0.95, dmg: 15, tell: 'red', cd: 6, len: 18, w: 2, rush: 20 },
    ],
    drops: { fragment: [1, 2, 4], crystal: [0.7, 1, 2], filament: [0.6, 1, 2] },
  },
  wisp: {
    name: 'Choir Wisp', rank: 'elite', hp: 210, speed: 4.4, radius: 0.55, height: 1.9, hover: 1.5, daze: 0.008, see: 48, score: 3, color: 0x6f8cff, keep: 15,
    attacks: [
      { id: 'note', kind: 'circle', range: [4, 34], wind: 1.05, dmg: 12, tell: 'red', cd: 2.8, r: 2.1, scatter: 2 },
      { id: 'ray', kind: 'line', range: [6, 32], wind: 1.2, dmg: 17, tell: 'red', cd: 6, len: 34, w: 1.2 },
    ],
    drops: { fragment: [1, 2, 4], crystal: [0.7, 1, 2], filament: [0.45, 1, 2] },
  },
  bastion: {
    name: 'Bastion', rank: 'elite', hp: 520, speed: 3.1, radius: 0.95, height: 2.7, hover: 0, daze: 0.0042, see: 34, score: 5, color: 0xffd76a, front: 1.05, poise: true,
    attacks: [
      { id: 'bash', kind: 'melee', range: [0, 3.8], wind: 0.75, dmg: 17, tell: 'yellow', cd: 2.2, reach: 4, arc: 1, lunge: 6 },
      { id: 'press', kind: 'line', range: [5, 15], wind: 1, dmg: 20, tell: 'red', cd: 7, len: 14, w: 2.6, rush: 14 },
    ],
    drops: { fragment: [1, 3, 5], crystal: [0.8, 1, 3], plate: [0.25, 1, 1] },
  },
  weaver: {
    name: 'Weaver', rank: 'elite', hp: 240, speed: 4.9, radius: 0.6, height: 2.2, hover: 0.6, daze: 0.007, see: 44, score: 4, color: 0x5dff9a, keep: 13,
    attacks: [
      { id: 'mend', kind: 'mend', range: [0, 60], wind: 1.5, cd: 7, r: 18, heal: 0.3 },
      { id: 'thread', kind: 'circle', range: [3, 22], wind: 1.1, dmg: 11, tell: 'red', cd: 4, r: 2.4, scatter: 1 },
    ],
    drops: { fragment: [1, 2, 4], crystal: [0.7, 1, 2], filament: [0.7, 1, 2] },
  },
  // (not alive: what a god hides behind)
  ward: { name: 'Ward', rank: 'ward', hp: 340, speed: 0, radius: 0.8, height: 3, hover: 0.3, daze: 0, see: 0, score: 0, poise: true, color: 0xffe9a0, attacks: [], drops: { fragment: [1, 2, 3], crystal: [0.5, 1, 1] } },
  // ---- hunted
  harrier: {
    name: 'Harrier', rank: 'miniboss', hp: 1650, speed: 6.2, radius: 1.3, height: 3.6, hover: 1.2, daze: 0.0014, see: 70, score: 12, poise: true, color: 0x46b8ff, armour: 0.7,
    blink: { cd: 7, dodge: 0.12, behind: 4 },
    attacks: [
      { id: 'talons', kind: 'melee', range: [0, 5], wind: 0.65, dmg: 19, tell: 'yellow', cd: 1.9, reach: 5, arc: 1.3, lunge: 8 },
      { id: 'dive', kind: 'line', range: [6, 30], wind: 0.95, dmg: 24, tell: 'red', cd: 5, len: 26, w: 2.8, rush: 27 },
      { id: 'feathers', kind: 'cross', range: [0, 24], wind: 1.15, dmg: 17, tell: 'red', cd: 7.5, n: 6, len: 20, w: 1.5 },
      { id: 'screech', kind: 'donut', range: [0, 12], wind: 1.25, dmg: 20, tell: 'red', cd: 10, r0: 3.4, r: 12 },
    ],
    drops: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [1, 3, 5], plate: [0.8, 1, 2], heart: [0.3, 1, 1] },
  },
  // (an armour that goes on alone: it cuts where you are about to be, and is seldom where you hit)
  ronin: {
    name: 'The Nameless', rank: 'miniboss', hp: 1750, speed: 5.4, radius: 1, height: 4.2, hover: 0, daze: 0.0014, see: 64, score: 12, poise: true, color: 0xff3350, armour: 0.72,
    blink: { cd: 6, dodge: 0.24, behind: 3 },
    attacks: [
      { id: 'twin', kind: 'melee', range: [0, 4.6], wind: 0.55, dmg: 18, tell: 'yellow', cd: 1.5, reach: 4.8, arc: 1.3, lunge: 8 },
      { id: 'draw', kind: 'line', range: [6, 24], wind: 0.85, dmg: 27, tell: 'red', cd: 5, len: 22, w: 2.2, rush: 38 },
      { id: 'moon', kind: 'cross', range: [0, 20], wind: 1, dmg: 19, tell: 'red', cd: 7, n: 4, len: 18, w: 1.7, twice: 0.55 },
      { id: 'circle', kind: 'circle', range: [0, 6], wind: 0.9, dmg: 21, tell: 'red', cd: 8, r: 5.4, self: true },
    ],
    drops: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [1, 2, 4], plate: [1, 2, 3], heart: [0.35, 1, 1] },
  },
  // (a fire at the end of every tail: count them, they all land)
  kitsune: {
    name: 'Nine Tails', rank: 'miniboss', hp: 1800, speed: 6.6, radius: 1.3, height: 4.4, hover: 0, daze: 0.0014, see: 70, score: 12, poise: true, color: 0x58b8ff, armour: 0.74,
    blink: { cd: 6.5, dodge: 0.2, behind: 4 },
    attacks: [
      { id: 'bite', kind: 'melee', range: [0, 4.8], wind: 0.6, dmg: 19, tell: 'yellow', cd: 1.7, reach: 5, arc: 1.1, lunge: 9 },
      { id: 'foxfire', kind: 'circle', range: [4, 34], wind: 1.15, dmg: 15, tell: 'red', cd: 5, r: 2, scatter: 8 },
      { id: 'run', kind: 'line', range: [7, 26], wind: 0.9, dmg: 24, tell: 'red', cd: 6, len: 24, w: 2.4, rush: 30 },
      { id: 'tails', kind: 'cross', range: [0, 22], wind: 1.2, dmg: 18, tell: 'red', cd: 8, n: 9, len: 20, w: 1.3 },
      { id: 'lanterns', kind: 'summon', range: [0, 60], wind: 1.2, cd: 22, what: 'chochin', n: 3 },
    ],
    drops: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [1, 3, 5], plate: [0.6, 1, 2], heart: [0.4, 1, 1] },
  },
  // ---- the black glass: the first that ever came through (glass: made of splinters, render/mission/ryftGlass.js). Quicker than what came after, and easier to break
  shade: {
    name: 'Glass Hound', rank: 'common', glass: true, hp: 58, speed: 5.6, radius: 0.55, height: 1.15, hover: 0, daze: 0.024, see: 30, score: 1, color: 0x9a5cff,
    attacks: [
      { id: 'pounce', kind: 'melee', range: [0, 2.6], wind: 0.52, dmg: 8, tell: 'yellow', cd: 1.5, reach: 2.7, arc: 1.1, lunge: 6 },
      { id: 'leap', kind: 'circle', range: [4, 9], wind: 0.8, dmg: 11, tell: 'yellow', cd: 3.8, r: 1.8, jump: true },
    ],
    drops: { fragment: [0.7, 1, 3], crystal: [0.1, 1, 1] },
  },
  reaper: {
    name: 'Glass Reaper', rank: 'elite', glass: true, hp: 235, speed: 6.3, radius: 0.6, height: 2.5, hover: 0.25, daze: 0.007, see: 36, score: 4, color: 0x38e1ff,
    blink: { cd: 3.8, dodge: 0.34, behind: 2.6 },
    attacks: [
      { id: 'rake', kind: 'melee', range: [0, 3.2], wind: 0.48, dmg: 14, tell: 'yellow', cd: 1.5, reach: 3.4, arc: 1.3, lunge: 7 },
      { id: 'lance', kind: 'line', range: [5, 20], wind: 0.9, dmg: 17, tell: 'red', cd: 4.5, len: 22, w: 1.5 },
    ],
    drops: { fragment: [1, 2, 5], crystal: [0.65, 1, 2], filament: [0.55, 1, 2] },
  },
  colossus: {
    name: 'Glass Colossus', rank: 'miniboss', glass: true, hp: 1700, speed: 4.1, radius: 1.5, height: 3.7, hover: 0, daze: 0.0014, see: 60, score: 12, poise: true, color: 0xff7a2a, armour: 0.55,
    attacks: [
      { id: 'hammer', kind: 'melee', range: [0, 5], wind: 0.8, dmg: 22, tell: 'yellow', cd: 1.9, reach: 5, arc: 1.15, lunge: 4 },
      { id: 'quake', kind: 'ring', range: [0, 14], wind: 1.1, dmg: 18, tell: 'red', cd: 6.5, r: 15, speed: 12 },
      { id: 'splinters', kind: 'cross', range: [0, 22], wind: 1.2, dmg: 18, tell: 'red', cd: 8, n: 7, len: 18, w: 1.6 },
      { id: 'charge', kind: 'line', range: [7, 24], wind: 1.1, dmg: 26, tell: 'red', cd: 9, len: 20, w: 3.2, rush: 21 },
      { id: 'call', kind: 'summon', range: [0, 60], wind: 1.2, cd: 20, what: 'shade', n: 3 },
    ],
    drops: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [1, 2, 4], plate: [1, 2, 3], heart: [0.3, 1, 1] },
  },
  // ---- the bosses of the districts
  firstborn: {
    name: 'The First Hour', title: 'Before There Were Clocks', rank: 'boss', glass: true, hp: 5400, speed: 3, radius: 2, height: 6.5, hover: 1.1, daze: 0.00055, see: 90, score: 30, poise: true, color: 0xff3d8a, armour: 0.7, phases: [1, 0.66, 0.33],
    say: [['IT COMES APART', 'Its hands reach further now'], ['IT BREAKS', 'Splinters from every side, and then again']],
    attacks: [
      { id: 'sweep', kind: 'melee', range: [0, 7], wind: 0.9, dmg: 23, tell: 'yellow', cd: 2.2, reach: 7.5, arc: 1.5, lunge: 2 },
      { id: 'seconds', kind: 'circle', range: [0, 45], wind: 1.1, dmg: 17, tell: 'red', cd: 4.6, r: 2.6, scatter: 7 },
      { id: 'chime', kind: 'ring', range: [0, 45], wind: 1.2, dmg: 19, tell: 'red', cd: 8, r: 26, speed: 13, rings: 1 },
      { id: 'hands', kind: 'hands', range: [0, 45], wind: 1.4, dmg: 24, tell: 'red', cd: 9, len: 28, w: 2.4 },
      { id: 'break', kind: 'cross', range: [0, 45], wind: 1.35, dmg: 23, tell: 'red', cd: 10, n: 8, len: 30, w: 2, twice: 0.8, from: 1 },
      { id: 'rewind', kind: 'summon', range: [0, 60], wind: 1.3, cd: 22, what: 'shade', n: 4, from: 1 },
      { id: 'collapse', kind: 'circle', range: [0, 60], wind: 2.8, dmg: 48, tell: 'red', cd: 24, r: 15, self: true, from: 2 },
    ],
    drops: { fragment: [1, 20, 28], crystal: [1, 8, 12], filament: [1, 5, 8], plate: [1, 3, 5], heart: [1, 1, 2], hourglass: [1, 1, 1] },
  },
  gasha: {
    name: 'The Gashadokuro', title: 'Everybody Left Behind', rank: 'boss', hp: 6400, speed: 2.4, radius: 3.4, height: 11, hover: 0, daze: 0.00048, see: 110, score: 30, poise: true, color: 0xa8ff6a, armour: 0.72, phases: [1, 0.66, 0.33],
    say: [['THE FIRE BEHIND ITS RIBS', 'Both hands now. Keep off the cracks they leave'], ['THE RINGING IN YOUR EARS', 'The grave opens under it. Run when it lifts its head']],
    attacks: [
      { id: 'swat', kind: 'melee', range: [0, 9.5], wind: 0.95, dmg: 24, tell: 'yellow', cd: 2.4, reach: 9.5, arc: 1.3, lunge: 3 },
      { id: 'palm', kind: 'circle', range: [0, 40], wind: 1.25, dmg: 21, tell: 'red', cd: 4.6, r: 3.8, scatter: 2 },
      { id: 'quake', kind: 'ring', range: [0, 45], wind: 1.3, dmg: 19, tell: 'red', cd: 8.5, r: 28, speed: 11, rings: 1 },
      { id: 'fingers', kind: 'lanes', range: [0, 45], wind: 1.45, dmg: 23, tell: 'red', cd: 9, n: 5, gap: 5.6, len: 34, w: 2.6, from: 1 },
      { id: 'breath', kind: 'beam', range: [0, 45], wind: 1.7, dmg: 26, tell: 'red', cd: 16, n: 1, len: 34, w: 3.4, turn: 0.75, dur: 4, from: 1 },
      { id: 'procession', kind: 'summon', range: [0, 60], wind: 1.4, cd: 22, what: 'chochin', n: 4, from: 1 },
      { id: 'grave', kind: 'circle', range: [0, 60], wind: 3, dmg: 50, tell: 'red', cd: 25, r: 16, self: true, from: 2 },
    ],
    drops: { fragment: [1, 22, 30], crystal: [1, 9, 13], filament: [1, 5, 8], plate: [1, 4, 6], heart: [1, 1, 3], hourglass: [0.8, 1, 1] },
  },
  empress: {
    name: 'The Paper Empress', title: 'Folded A Thousand Times', rank: 'boss', hp: 5900, speed: 3.6, radius: 2.1, height: 7.4, hover: 0.6, daze: 0.00052, see: 100, score: 30, poise: true, color: 0xff8cc0, armour: 0.7, phases: [1, 0.66, 0.33],
    say: [['SHE OPENS HER WINGS', 'The creases in the ground are where she will cut'], ['ALL THOUSAND OF THEM', 'The cranes fly twice. Step into the gap they leave']],
    attacks: [
      { id: 'fans', kind: 'melee', range: [0, 8], wind: 0.8, dmg: 23, tell: 'yellow', cd: 2, reach: 8, arc: 1.5, lunge: 5 },
      { id: 'sheets', kind: 'circle', range: [0, 45], wind: 1.15, dmg: 17, tell: 'red', cd: 5, r: 2.7, scatter: 6 },
      { id: 'cranes', kind: 'cross', range: [0, 45], wind: 1.3, dmg: 22, tell: 'red', cd: 7.5, n: 8, len: 34, w: 2, twice: 0.8 },
      { id: 'creases', kind: 'lanes', range: [0, 45], wind: 1.4, dmg: 24, tell: 'red', cd: 9, n: 5, gap: 6.2, len: 38, w: 3, from: 1 },
      { id: 'fold', kind: 'donut', range: [0, 30], wind: 1.6, dmg: 26, tell: 'red', cd: 13, r0: 4.8, r: 19, from: 1 },
      { id: 'cut', kind: 'beam', range: [0, 45], wind: 1.6, dmg: 26, tell: 'red', cd: 16, n: 2, len: 32, w: 2.2, turn: 0.8, dur: 4.2, from: 2 },
      { id: 'parade', kind: 'summon', range: [0, 60], wind: 1.3, cd: 22, what: 'kasa', n: 4, from: 1 },
    ],
    drops: { fragment: [1, 20, 28], crystal: [1, 8, 12], filament: [1, 6, 9], plate: [1, 2, 4], heart: [1, 1, 2], hourglass: [0.7, 1, 1] },
  },
  tidemaw: {
    name: 'Tidemaw', title: 'What The Canal Brought Back', rank: 'boss', hp: 5600, speed: 3.4, radius: 2.1, height: 7, hover: 0, daze: 0.0005, see: 90, score: 30, poise: true, color: 0x19e0d0, armour: 0.7, phases: [1, 0.66, 0.33],
    say: [['IT TURNS THE TIDE', 'Jump the waves, or go through them'], ['THE WATER RISES', 'Three waves now, one behind the other']],
    attacks: [
      { id: 'bite', kind: 'melee', range: [0, 7.5], wind: 0.85, dmg: 24, tell: 'yellow', cd: 2.2, reach: 7.5, arc: 1, lunge: 5 },
      { id: 'spout', kind: 'circle', range: [0, 45], wind: 1.15, dmg: 17, tell: 'red', cd: 5, r: 2.8, scatter: 5 },
      { id: 'undertow', kind: 'ring', range: [0, 45], wind: 1.2, dmg: 18, tell: 'red', cd: 8, r: 26, speed: 11, rings: 1 },
      { id: 'surge', kind: 'line', range: [7, 34], wind: 1.2, dmg: 27, tell: 'red', cd: 8, len: 28, w: 4, rush: 22 },
      { id: 'whirl', kind: 'donut', range: [0, 30], wind: 1.6, dmg: 26, tell: 'red', cd: 13, r0: 5, r: 20, from: 1 },
      { id: 'spawn', kind: 'summon', range: [0, 60], wind: 1.3, cd: 22, what: 'ticker', n: 4, from: 1 },
    ],
    drops: { fragment: [1, 18, 26], crystal: [1, 8, 12], filament: [1, 5, 8], plate: [1, 2, 4], heart: [1, 1, 2], hourglass: [0.6, 1, 1] },
  },
  gridlock: {
    name: 'Gridlock', title: 'Forty Blocks Of Red', rank: 'boss', hp: 6600, speed: 2.5, radius: 2.4, height: 6.4, hover: 0, daze: 0.00048, see: 90, score: 30, poise: true, color: 0xff3b2a, armour: 0.6, phases: [1, 0.6, 0.3],
    say: [['IT RUNS THE LIGHT', 'Stand in the gaps between its lanes'], ['GREEN FOR NOBODY', 'The lanes come twice']],
    attacks: [
      { id: 'slam', kind: 'melee', range: [0, 7], wind: 0.95, dmg: 27, tell: 'yellow', cd: 2.4, reach: 7, arc: 1.2, lunge: 2 },
      { id: 'lanes', kind: 'lanes', range: [0, 45], wind: 1.45, dmg: 25, tell: 'red', cd: 7, n: 4, gap: 7.4, len: 40, w: 3.9 },
      { id: 'ram', kind: 'line', range: [8, 34], wind: 1.3, dmg: 32, tell: 'red', cd: 9, len: 30, w: 4.6, rush: 25 },
      { id: 'pileup', kind: 'circle', range: [4, 45], wind: 1.35, dmg: 20, tell: 'red', cd: 6, r: 3.2, scatter: 5 },
      { id: 'horn', kind: 'ring', range: [0, 30], wind: 1.2, dmg: 18, tell: 'red', cd: 11, r: 24, speed: 14, from: 1 },
      { id: 'jam', kind: 'summon', range: [0, 60], wind: 1.3, cd: 24, what: 'courser', n: 3, from: 1 },
    ],
    drops: { fragment: [1, 20, 28], crystal: [1, 8, 12], filament: [1, 3, 6], plate: [1, 5, 8], heart: [1, 1, 2], hourglass: [0.6, 1, 1] },
  },
  conductor: {
    name: 'The Conductor', title: 'Of The Last Express', rank: 'boss', hp: 6000, speed: 4.2, radius: 1.9, height: 6.8, hover: 0.5, daze: 0.00052, see: 110, score: 30, poise: true, color: 0xffa02a, armour: 0.7, phases: [1, 0.66, 0.33],
    say: [['ALL STOPS CANCELLED', 'The rails are where it is going, not where it is'], ['LAST CALL', 'Rails from every side']],
    attacks: [
      { id: 'ticket', kind: 'melee', range: [0, 7], wind: 0.8, dmg: 23, tell: 'yellow', cd: 2, reach: 7, arc: 1.2, lunge: 5 },
      { id: 'express', kind: 'line', range: [6, 46], wind: 1.05, dmg: 31, tell: 'red', cd: 5.5, len: 42, w: 4.2, rush: 36 },
      { id: 'points', kind: 'cross', range: [0, 40], wind: 1.35, dmg: 24, tell: 'red', cd: 8, n: 4, len: 34, w: 3, twice: 0.9 },
      { id: 'sleepers', kind: 'lanes', range: [0, 45], wind: 1.35, dmg: 22, tell: 'red', cd: 10, n: 5, gap: 6.4, len: 36, w: 3, from: 1 },
      { id: 'whistle', kind: 'donut', range: [0, 26], wind: 1.4, dmg: 24, tell: 'red', cd: 12, r0: 4.6, r: 18, from: 1 },
      { id: 'board', kind: 'summon', range: [0, 70], wind: 1.2, cd: 20, what: 'courser', n: 4 },
    ],
    drops: { fragment: [1, 20, 28], crystal: [1, 8, 12], filament: [1, 5, 8], plate: [1, 3, 5], heart: [1, 1, 2], hourglass: [0.6, 1, 1] },
  },
  // ---- the gods
  chronarch: {
    name: 'Chronarch', title: 'Who Ate The Hours', rank: 'boss', god: true, wards: 4, hp: 10500, speed: 2.9, radius: 3, height: 13, hover: 1.4, daze: 0.00034, see: 160, score: 30, poise: true, color: 0xffc23a, armour: 0.6, phases: [1, 0.75, 0.5, 0.25],
    say: [['QUARTER PAST', 'Break its wards: nothing touches it until then'], ['HALF PAST', 'Its hands go round. Run with them, or jump'], ['THE LAST STROKE', 'Everything it ate comes back at once']],
    attacks: [
      { id: 'scythe', kind: 'melee', range: [0, 10], wind: 0.95, dmg: 26, tell: 'yellow', cd: 2.3, reach: 10, arc: 1.35, lunge: 3 },
      { id: 'twelve', kind: 'cross', range: [0, 60], wind: 1.5, dmg: 24, tell: 'red', cd: 8, n: 12, len: 42, w: 1.9, twice: 1 },
      { id: 'minutes', kind: 'circle', range: [0, 60], wind: 1.15, dmg: 19, tell: 'red', cd: 5, r: 3, scatter: 7 },
      { id: 'toll', kind: 'ring', range: [0, 60], wind: 1.3, dmg: 21, tell: 'red', cd: 9, r: 38, speed: 13, rings: 2 },
      { id: 'sweep', kind: 'beam', range: [0, 60], wind: 1.7, dmg: 28, tell: 'red', cd: 17, n: 2, len: 40, w: 2.6, turn: 0.75, dur: 5, from: 2 },
      { id: 'midnight', kind: 'donut', range: [0, 60], wind: 2.3, dmg: 46, tell: 'red', cd: 21, r0: 7, r: 36, from: 1 },
      { id: 'servants', kind: 'summon', range: [0, 90], wind: 1.4, cd: 24, what: 'stalker', n: 1, from: 1 },
    ],
    drops: { fragment: [1, 40, 60], crystal: [1, 16, 24], filament: [1, 8, 14], plate: [1, 6, 10], heart: [1, 2, 4], hourglass: [1, 2, 3], sigil: [1, 1, 1] },
  },
  orochi: {
    name: 'Orochi', title: 'The Folded Serpent', rank: 'boss', god: true, wards: 3, hp: 11500, speed: 3.6, radius: 3.2, height: 11, hover: 0, daze: 0.00032, see: 160, score: 30, poise: true, color: 0xff2f4f, armour: 0.6, phases: [1, 0.75, 0.5, 0.25],
    say: [['ANOTHER HEAD WAKES', 'Break the wards that feed it'], ['IT BREATHES IN', 'Keep moving, the fire turns'], ['ALL EIGHT', 'Stay close, or stay far. Never between']],
    attacks: [
      { id: 'fangs', kind: 'melee', range: [0, 9], wind: 0.8, dmg: 25, tell: 'yellow', cd: 1.9, reach: 9.5, arc: 1.15, lunge: 6 },
      { id: 'coil', kind: 'donut', range: [0, 40], wind: 1.55, dmg: 30, tell: 'red', cd: 9, r0: 5.5, r: 19 },
      { id: 'strike', kind: 'line', range: [7, 40], wind: 1.05, dmg: 30, tell: 'red', cd: 6.5, len: 34, w: 4.4, rush: 30 },
      { id: 'venom', kind: 'circle', range: [0, 60], wind: 1.1, dmg: 19, tell: 'red', cd: 5, r: 3.1, scatter: 7 },
      { id: 'heads', kind: 'cross', range: [0, 60], wind: 1.35, dmg: 25, tell: 'red', cd: 9, n: 8, len: 34, w: 2.6, from: 1 },
      { id: 'breath', kind: 'beam', range: [0, 60], wind: 1.6, dmg: 29, tell: 'red', cd: 16, n: 1, len: 38, w: 4, turn: 1.15, dur: 4.6, from: 2 },
      { id: 'brood', kind: 'summon', range: [0, 90], wind: 1.3, cd: 22, what: 'ticker', n: 5, from: 1 },
    ],
    drops: { fragment: [1, 40, 60], crystal: [1, 16, 24], filament: [1, 8, 14], plate: [1, 8, 12], heart: [1, 2, 4], hourglass: [1, 2, 3], sigil: [1, 1, 1] },
  },
  seraph: {
    name: 'Seraph Zero', title: 'The Unmade Sun', rank: 'boss', god: true, wards: 5, hp: 12500, speed: 3.3, radius: 2.8, height: 14, hover: 3, daze: 0.0003, see: 200, score: 30, poise: true, color: 0xfff0b0, armour: 0.58, phases: [1, 0.75, 0.5, 0.25],
    say: [['FIRST LIGHT', 'Five wards this time'], ['HIGH NOON', 'The rays turn. Get in between them'], ['THE SUN COMES DOWN', 'When the ground burns, stand right under it']],
    attacks: [
      { id: 'wing', kind: 'melee', range: [0, 11], wind: 0.9, dmg: 27, tell: 'yellow', cd: 2.2, reach: 11, arc: 1.5, lunge: 5 },
      { id: 'rays', kind: 'cross', range: [0, 70], wind: 1.4, dmg: 25, tell: 'red', cd: 7, n: 8, len: 50, w: 2.2, twice: 0.85 },
      { id: 'embers', kind: 'circle', range: [0, 70], wind: 1.1, dmg: 20, tell: 'red', cd: 4.5, r: 3.2, scatter: 8 },
      { id: 'flare', kind: 'ring', range: [0, 70], wind: 1.25, dmg: 21, tell: 'red', cd: 9, r: 44, speed: 15, rings: 2 },
      { id: 'halo', kind: 'beam', range: [0, 70], wind: 1.8, dmg: 30, tell: 'red', cd: 15, n: 3, len: 46, w: 2.4, turn: 0.62, dur: 6, from: 1 },
      { id: 'supernova', kind: 'donut', range: [0, 70], wind: 2.8, dmg: 60, tell: 'red', cd: 24, r0: 7.5, r: 46, from: 2 },
      { id: 'choir', kind: 'summon', range: [0, 99], wind: 1.4, cd: 25, what: 'wisp', n: 2, from: 1 },
    ],
    drops: { fragment: [1, 50, 70], crystal: [1, 18, 28], filament: [1, 10, 16], plate: [1, 8, 12], heart: [1, 3, 5], hourglass: [1, 2, 4], sigil: [1, 1, 2] },
  },
};
// an elite with a name: the guard of the frozen vault
export const ALPHA = { name: 'Stalker Alpha', hp: 3.4, dmg: 1.3, scale: 1.35 };
