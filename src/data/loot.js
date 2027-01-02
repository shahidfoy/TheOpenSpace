// WHAT A MISSION CAN GIVE. Two kinds, and the difference is the point of an extraction:
//   materials and relics are carried: they are yours only once you are out
//   unlocks (skins, auras, wraps) are kept the moment they are found, whatever happens after
// It pulls in nothing: the start menu, the rules (sim/mission) and the tests all read it.
export const TIERS = {
  common: { name: 'Common', color: '#9fb4c8', mark: '▪', n: 0 },
  uncommon: { name: 'Uncommon', color: '#5fe08a', mark: '◆', n: 1 },
  rare: { name: 'Rare', color: '#4aa8ff', mark: '✦', n: 2 },
  epic: { name: 'Epic', color: '#b46bff', mark: '✹', n: 3 },
  legendary: { name: 'Legendary', color: '#ffb840', mark: '✺', n: 4 },
  mythic: { name: 'Mythic', color: '#ff4f8b', mark: '❂', n: 5 },
};

// value: what one is worth on the results screen, in fragments
export const MATERIALS = {
  fragment: { name: 'Ryft Fragment', tier: 'common', value: 1, text: 'A splinter of something that is not quite here.' },
  crystal: { name: 'Temporal Crystal', tier: 'uncommon', value: 4, text: 'A second, set hard. It ticks if you hold it to your ear.' },
  filament: { name: 'Phase Filament', tier: 'rare', value: 9, text: 'Drawn out of a Stalker. It is always slightly somewhere else.' },
  plate: { name: 'Ravager Plate', tier: 'epic', value: 22, text: 'Armour that remembers every blow it is going to take.' },
  heart: { name: 'Fracture Heart', tier: 'legendary', value: 60, text: 'The core of a great Ryft, still beating backwards.' },
  hourglass: { name: 'Stolen Hour', tier: 'mythic', value: 150, text: 'One whole hour, taken back. Nobody remembers losing it.' },
  sigil: { name: 'God Sigil', tier: 'mythic', value: 400, text: 'The name of something that had none, still warm. Only the great ones carry one.' },
};

// artifacts for Eden's museum (data/collectibles.js has their looks). Carried like the materials
export const RELICS = {
  'stopped-watch': 'uncommon', 'scramble-echo': 'rare', 'folded-minute': 'epic', 'riftborn-hand': 'mythic',
};

// slot: weapon (a skin for both of the class's weapons), close-<class> and far-<class> (another weapon altogether: render/chars/arsenal.js),
//   aura (worn by the character), wrap (your cars), engine, plating, ram, mount (parts on every vehicle of yours: render/drive/parts.js),
//   holo (the mission table on Eden)
//   look.edge / trail / gun: hex; look.kind: which aura or shape; look.paint / glow: the car's
//   arm: what a weapon does against the class's own { dmg, speed, reach (m), mag, fireT (s), reloadT (s) }
//   part: what a part does { accel, top (× the car's own), hurt (× what it takes), ram (× what it does to them), shot, every (s) }
//   price: what the workbench asks for it, or null: only found
//   from: falls from that one alone (data/ryfts.js), and seldom
export const UNLOCKS = [
  { id: 'w-ash', slot: 'weapon', name: 'Ashen Hour', tier: 'uncommon', look: { edge: 0xc8d4e8, trail: 0xe8eefc, gun: 0xc8d4e8 }, price: { fragment: 30, crystal: 4 }, text: 'Pale steel. The colour of a street with nobody in it.' },
  { id: 'w-verdigris', slot: 'weapon', name: 'Verdigris', tier: 'rare', look: { edge: 0x2affb0, trail: 0x9affdc, gun: 0x2affb0 }, price: { fragment: 60, crystal: 10, filament: 3 }, text: 'Aged two hundred years in an afternoon.' },
  { id: 'w-violet', slot: 'weapon', name: 'Ryftbite', tier: 'epic', look: { edge: 0xa04bff, trail: 0xd3a6ff, gun: 0xa04bff }, price: { fragment: 110, crystal: 22, filament: 8, plate: 3 }, text: 'It has had a taste of them, and wants more.' },
  { id: 'w-solar', slot: 'weapon', name: 'Noon Forever', tier: 'legendary', look: { edge: 0xffa81a, trail: 0xffe08a, gun: 0xffa81a }, price: { fragment: 180, crystal: 40, plate: 8, heart: 2 }, text: 'Forged in a minute of midday that never ended.' },
  { id: 'w-hour', slot: 'weapon', name: 'Hour Without Hands', tier: 'mythic', look: { edge: 0xff2d78, trail: 0xffb0d0, gun: 0xff2d78, pulse: true }, price: null, from: 'riftborn', text: 'The Riftborn\'s own colour. It beats when you are near a tear.' },
  { id: 'a-motes', slot: 'aura', name: 'Loose Seconds', tier: 'uncommon', look: { kind: 'motes', color: 0x7fe6ff }, price: { fragment: 35, crystal: 5 }, text: 'A few that never found their way home drift round you.' },
  { id: 'a-shards', slot: 'aura', name: 'Splinter Orbit', tier: 'rare', look: { kind: 'shards', color: 0xa04bff }, price: { fragment: 70, crystal: 12, filament: 4 }, text: 'Shards of a Shadling, trained to circle.' },
  { id: 'a-halo', slot: 'aura', name: 'Clockwork Halo', tier: 'epic', look: { kind: 'halo', color: 0xffc04a }, price: { fragment: 120, crystal: 24, filament: 8, plate: 4 }, text: 'Twelve marks and one hand. It is never right.' },
  { id: 'a-crown', slot: 'aura', name: 'Crown of the Breach', tier: 'mythic', look: { kind: 'crown', color: 0xff3d8a }, price: null, from: 'riftborn', text: 'What the tear over the Scramble wore.' },
  { id: 'v-chrono', slot: 'wrap', name: 'Chronoline', tier: 'rare', look: { paint: 0x1b2a4a, glow: 0x38e1ff }, price: { fragment: 65, crystal: 10, filament: 3 }, text: 'Deep blue over cold light, on every car you own.' },
  { id: 'v-breach', slot: 'wrap', name: 'Breach Runner', tier: 'epic', look: { paint: 0x2a1040, glow: 0xb04bff }, price: { fragment: 115, crystal: 20, filament: 8, plate: 3 }, text: 'Violet so dark the street lamps lose it.' },
  { id: 'v-sunrise', slot: 'wrap', name: 'Last Train Home', tier: 'legendary', look: { paint: 0xe8782a, glow: 0xffd23f }, price: { fragment: 170, crystal: 36, plate: 7, heart: 2 }, text: 'The colour the sky was when time started again.' },
  // ---- skins that one of them wore
  { id: 'w-tide', slot: 'weapon', name: 'Deep Canal', tier: 'epic', look: { edge: 0x12e6d8, trail: 0xa0fff4, gun: 0x12e6d8 }, price: null, from: 'tidemaw', text: 'Neon, from underneath.' },
  { id: 'w-signal', slot: 'weapon', name: 'Red Light', tier: 'epic', look: { edge: 0xff3322, trail: 0xffb0a0, gun: 0xff3322, pulse: true }, price: null, from: 'gridlock', text: 'Everybody stops for it.' },
  { id: 'w-dial', slot: 'weapon', name: 'Gilt Dial', tier: 'legendary', look: { edge: 0xffc23a, trail: 0xfff0b8, gun: 0xffc23a, pulse: true }, price: null, from: 'chronarch', text: 'Gold leaf off a clock that no longer has a face.' },
  { id: 'w-zero', slot: 'weapon', name: 'First Light', tier: 'mythic', look: { edge: 0xfff2c8, trail: 0xffffff, gun: 0xffe9a0, pulse: true }, price: null, from: 'seraph', text: 'White, and it does not go out.' },
  { id: 'w-abyss', slot: 'weapon', name: 'Event Horizon', tier: 'mythic', look: { edge: 0x5a2bff, trail: 0x2effd8, gun: 0x5a2bff, pulse: true }, price: null, text: 'Nobody knows which of them it came out of.' },
  { id: 'a-coil', slot: 'aura', name: 'Coil Of Eight', tier: 'legendary', look: { kind: 'coil', color: 0xff2f4f }, price: null, from: 'orochi', text: 'It sleeps round whoever beat it.' },
  { id: 'a-wings', slot: 'aura', name: 'Unmade Wings', tier: 'mythic', look: { kind: 'wings', color: 0xffe9a0 }, price: null, from: 'seraph', text: 'Six of them, and none of them for flying.' },
  { id: 'a-hours', slot: 'aura', name: 'Eaten Hours', tier: 'legendary', look: { kind: 'halo', color: 0xff8a2a }, price: null, from: 'chronarch', text: 'They would like to go home now.' },
  { id: 'v-tide', slot: 'wrap', name: 'Undertow', tier: 'epic', look: { paint: 0x06363c, glow: 0x19f0dc }, price: null, from: 'tidemaw', text: 'Canal green, with the signs still in it.' },
  { id: 'v-stand', slot: 'wrap', name: 'Standstill', tier: 'legendary', look: { paint: 0x14060a, glow: 0xff2a1a }, price: null, from: 'gridlock', text: 'Black as tyres, lit like a stop light.' },
  { id: 'v-scale', slot: 'wrap', name: 'Serpent Scale', tier: 'legendary', look: { paint: 0x5a0716, glow: 0xff3d5c }, price: null, from: 'orochi', text: 'Lacquer red. It feels warm by night.' },
  { id: 'v-sun', slot: 'wrap', name: 'Sunplate', tier: 'mythic', look: { paint: 0xffd98a, glow: 0xffffff }, price: null, from: 'seraph', text: 'You will be seen coming. That is the idea.' },

  // ---- other weapons. Found, never made
  { id: 'b-long', slot: 'close-duelist', name: 'Long Minute', tier: 'rare', look: { kind: 'odachi' }, arm: { dmg: 1.16, speed: 0.92, reach: 0.45 }, price: null, text: 'A sword a third longer than it should be. You get used to it. They do not.' },
  { id: 'b-hook', slot: 'close-duelist', name: 'Splitsecond', tier: 'epic', look: { kind: 'hook' }, arm: { dmg: 1.06, speed: 1.18, reach: 0.1 }, price: null, text: 'Light, notched, and always a little early.' },
  // (off the three who came later: everybody left behind, the Empress, and the first of the black glass)
  { id: 'w-grave', slot: 'weapon', name: 'Grave Light', tier: 'legendary', look: { edge: 0x9cff5a, trail: 0xe0ffc8, gun: 0x9cff5a, pulse: true }, price: null, from: 'gasha', text: 'Green, and a little cold to hold.' },
  { id: 'a-lanterns', slot: 'aura', name: 'The Ringing', tier: 'mythic', look: { kind: 'halo', color: 0xa8ff6a }, price: null, from: 'gasha', text: 'Only you can hear it. That is not good news.' },
  { id: 'w-fold', slot: 'weapon', name: 'Paper Cut', tier: 'epic', look: { edge: 0xff9cc8, trail: 0xfff0f4, gun: 0xff9cc8 }, price: null, from: 'empress', text: 'You do not feel it until later.' },
  { id: 'v-crane', slot: 'wrap', name: 'Thousand Cranes', tier: 'legendary', look: { paint: 0xe8dcd8, glow: 0xff3a6a }, price: null, from: 'empress', text: 'White as the paper was before she began.' },
  { id: 'a-folds', slot: 'aura', name: 'Folded Into Wings', tier: 'mythic', look: { kind: 'wings', color: 0xffa0c8 }, price: null, from: 'empress', text: 'One crease from being a crane yourself.' },
  { id: 'w-glass', slot: 'weapon', name: 'Black Glass', tier: 'mythic', look: { edge: 0x8a4cff, trail: 0xd8c0ff, gun: 0x8a4cff, pulse: true }, price: null, from: 'firstborn', text: 'A splinter of the first hour there ever was.' },
  { id: 'v-glass', slot: 'wrap', name: 'Obsidian', tier: 'legendary', look: { paint: 0x07040c, glow: 0x9a5cff }, price: null, from: 'firstborn', text: 'It is darker than the road.' },
  { id: 'b-fang', slot: 'close-duelist', name: 'Serpent\'s Tooth', tier: 'legendary', look: { kind: 'fang' }, arm: { dmg: 1.26, speed: 1.05, reach: 0.25 }, price: null, from: 'orochi', text: 'It came out of the third head. The other seven want it back.' },
  { id: 'b-hour', slot: 'close-duelist', name: 'The Minute Hand', tier: 'mythic', look: { kind: 'minute' }, arm: { dmg: 1.38, speed: 1, reach: 0.55 }, price: null, from: 'chronarch', text: 'Taken off the clock itself. It points at whoever is next.' },
  { id: 'g-stutter', slot: 'far-duelist', name: 'Stutter', tier: 'rare', look: { kind: 'stutter' }, arm: { dmg: 0.58, fireT: 0.095, mag: 30, reloadT: 1.25 }, price: null, text: 'Thirty small arguments, one after another.' },
  { id: 'g-toll', slot: 'far-duelist', name: 'Toll', tier: 'epic', look: { kind: 'toll' }, arm: { dmg: 2.35, fireT: 0.42, mag: 6, reloadT: 1.3 }, price: null, text: 'A hand cannon. It rings.' },
  { id: 'g-halo', slot: 'far-duelist', name: 'Halo', tier: 'mythic', look: { kind: 'halo' }, arm: { dmg: 1.55, fireT: 0.17, mag: 16, reloadT: 0.9 }, price: null, from: 'seraph', text: 'It was part of a sun. It still thinks so.' },
  { id: 's-pend', slot: 'close-sniper', name: 'Pendulum', tier: 'rare', look: { kind: 'pendulum' }, arm: { dmg: 1.02, speed: 1.16, reach: 0 }, price: null, text: 'Weighted at the wrong end, which turns out to be the right one.' },
  { id: 's-tide', slot: 'close-sniper', name: 'Two Tides', tier: 'epic', look: { kind: 'tides' }, arm: { dmg: 1.2, speed: 1.04, reach: 0.2 }, price: null, from: 'tidemaw', text: 'One blade for going out, one for coming back.' },
  { id: 's-last', slot: 'close-sniper', name: 'The Last Stop', tier: 'legendary', look: { kind: 'last' }, arm: { dmg: 1.36, speed: 0.95, reach: 0.4 }, price: null, from: 'conductor', text: 'He used it to punch tickets.' },
  { id: 'r-needle', slot: 'far-sniper', name: 'Needle', tier: 'rare', look: { kind: 'needle' }, arm: { dmg: 0.8, fireT: 0.6, mag: 9, reloadT: 1.6 }, price: null, text: 'Thin, quick, and gone before you hear it.' },
  { id: 'r-signal', slot: 'far-sniper', name: 'Stop Signal', tier: 'legendary', look: { kind: 'signal' }, arm: { dmg: 1.5, fireT: 1.2, mag: 4, reloadT: 2.1 }, price: null, from: 'gridlock', text: 'Three lamps down the side. The last of them is red.' },
  { id: 'r-dawn', slot: 'far-sniper', name: 'Dawnbreak', tier: 'mythic', look: { kind: 'dawn' }, arm: { dmg: 1.5, fireT: 0.85, mag: 6, reloadT: 1.6 }, price: null, from: 'seraph', text: 'One ray, kept.' },
  { id: 'f-crane', slot: 'close-medium', name: 'White Crane', tier: 'rare', look: { kind: 'crane' }, arm: { dmg: 1.04, speed: 1.12, reach: 0.1 }, price: null, text: 'Eleven feathers. Mind the ends of them.' },
  { id: 'f-maple', slot: 'close-medium', name: 'Falling Maple', tier: 'epic', look: { kind: 'maple' }, arm: { dmg: 1.18, speed: 1.02, reach: 0.05 }, price: null, text: 'It is autumn wherever this one opens.' },
  { id: 'f-tails', slot: 'close-medium', name: 'Nine Tails', tier: 'legendary', look: { kind: 'tails' }, arm: { dmg: 1.3, speed: 1.02, reach: 0.35 }, price: null, from: 'orochi', text: 'Everyone counts the heads. Nobody counts these.' },
  { id: 'f-wings', slot: 'close-medium', name: 'Folded Wings', tier: 'mythic', look: { kind: 'wings' }, arm: { dmg: 1.38, speed: 1.08, reach: 0.3 }, price: null, from: 'seraph', text: 'They were not made for flying either.' },
  { id: 'c-ink', slot: 'far-medium', name: 'Wet Ink', tier: 'epic', look: { kind: 'ink' }, arm: { dmg: 1.12, fireT: 0.32, mag: 10, reloadT: 0.8 }, price: null, text: 'Three strokes of a brush, and not one of them is dry.' },
  { id: 'c-ticket', slot: 'far-medium', name: 'Return Tickets', tier: 'legendary', look: { kind: 'ticket' }, arm: { dmg: 1.42, fireT: 0.4, mag: 9, reloadT: 0.9 }, price: null, from: 'conductor', text: 'Already punched. They go back where they came from.' },

  // ---- what goes on your vehicles. Found, never made; on all of them at once
  { id: 'p-wind', slot: 'engine', name: 'Second Wind', tier: 'rare', look: { kind: 'wind', color: 0x38e1ff }, part: { accel: 1.14, top: 1.08 }, price: null, text: 'It breathes in twice.' },
  { id: 'p-hour', slot: 'engine', name: 'Borrowed Hour', tier: 'legendary', look: { kind: 'hour', color: 0xffb840 }, part: { accel: 1.28, top: 1.16 }, price: null, text: 'It gets there before it has left.' },
  { id: 'p-hide', slot: 'plating', name: 'Ravager Hide', tier: 'epic', look: { kind: 'hide', color: 0xff7a2a }, part: { hurt: 0.55 }, price: null, text: 'Plates that remember the blow before it lands.' },
  { id: 'p-plough', slot: 'ram', name: 'Cowcatcher', tier: 'rare', look: { kind: 'plough', color: 0xffc46a }, part: { ram: 1.6 }, price: null, text: 'Not for cows.' },
  { id: 'p-express', slot: 'ram', name: 'Express Plough', tier: 'legendary', look: { kind: 'express', color: 0xffa02a }, part: { ram: 2.4, hurt: 0.85 }, price: null, from: 'conductor', text: 'Off the front of something that did not stop.' },
  { id: 'p-choir', slot: 'mount', name: 'Choir Gun', tier: 'epic', look: { kind: 'choir', color: 0x6f8cff }, part: { shot: 17, every: 0.42 }, price: null, text: 'It sits on the roof and picks its own notes.' },
  { id: 'p-hydra', slot: 'mount', name: 'Three Heads', tier: 'mythic', look: { kind: 'hydra', color: 0xff2f4f }, part: { shot: 21, every: 0.24 }, price: null, from: 'orochi', text: 'You cut them off. They did not mind.' },

  { id: 'e-ember', slot: 'holo', name: 'Ember Globe', tier: 'uncommon', look: { color: '#ff8a3d' }, price: { fragment: 30, crystal: 5 }, text: 'The mission table on Eden, in firelight.' },
  { id: 'e-rift', slot: 'holo', name: 'Riftlight Globe', tier: 'epic', look: { color: '#c05bff' }, price: { fragment: 90, crystal: 18, filament: 6 }, text: 'The mission table on Eden, in the colour of the tear.' },
];
export const UNLOCK = Object.fromEntries(UNLOCKS.map((u) => [u.id, u]));
export const SLOTS = {
  'close-duelist': 'Duelist blades', 'far-duelist': 'Duelist sidearms', 'close-sniper': 'Sniper scythes', 'far-sniper': 'Sniper rifles', 'close-medium': 'Medium fans', 'far-medium': 'Medium stars',
  weapon: 'Weapon skins', aura: 'Auras', wrap: 'Vehicle wraps', engine: 'Vehicle engines', plating: 'Vehicle plating', ram: 'Vehicle rams', mount: 'Roof guns', holo: 'Eden',
};
// the numbers of one, in words: what a player reads on its card
export function statsOf(u) {
  const a = u.arm, p = u.part, out = [], pc = (v, name) => v && Math.abs(v - 1) > 0.005 && out.push(`${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}% ${name}`);
  if (a) { pc(a.dmg, 'damage'); pc(a.speed, 'speed'); if (a.reach) out.push(`+${a.reach} m reach`); if (a.fireT) out.push(`${(1 / a.fireT).toFixed(1)} shots a second`); if (a.mag) out.push(`${a.mag} to a cell`); }
  if (p) { pc(p.accel, 'pull'); pc(p.top, 'top speed'); pc(p.ram, 'ram damage'); pc(p.hurt, 'damage taken'); if (p.shot) out.push(`fires by itself, ${Math.round(p.shot / p.every)} damage a second`); }
  return out;
}

// a permanent step up, bought at the workbench: the temporal core every class draws on
export const CORE = { max: 5, per: 8, cost: (lv) => ({ fragment: 25 + lv * 25, crystal: 3 + lv * 4, ...(lv >= 2 ? { filament: lv } : {}), ...(lv >= 4 ? { heart: 1 } : {}) }) };

// what is in the boxes, and what a great one leaves behind. materials: { item: [chance, from, to] }; unlock: the chance of one,
// by tier; own: the chance of something that only falls from the one it came from; relic: the chance of one
//   look: which box it is (render/mission/chests.js)
export const CACHES = {
  crate: { name: 'Supply cache', tier: 'uncommon', hold: 1.1, materials: { fragment: [1, 3, 6], crystal: [0.55, 1, 2], filament: [0.12, 1, 1] }, unlock: { uncommon: 0.08, rare: 0.025 }, relic: 0.08, heal: 0.5 },
  coffer: { name: 'Ryft coffer', tier: 'epic', hold: 1.8, materials: { fragment: [1, 6, 10], crystal: [1, 2, 4], filament: [0.6, 1, 2], plate: [0.2, 1, 1] }, unlock: { rare: 0.14, epic: 0.05, legendary: 0.01 }, relic: 0.25, heal: 1 },
  vault: { name: 'Frozen vault', tier: 'legendary', hold: 2.2, materials: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [0.8, 1, 3], plate: [0.4, 1, 1] }, unlock: { rare: 0.26, epic: 0.12, legendary: 0.03 }, relic: 0.45, heal: 1 },
  // (what the great ones sat on: there once they are down)
  hoard: { name: 'Hoard', tier: 'legendary', hold: 1.6, materials: { fragment: [1, 10, 16], crystal: [1, 4, 8], filament: [1, 2, 4], plate: [0.7, 1, 2], heart: [0.35, 1, 1] }, unlock: { epic: 0.14, legendary: 0.05 }, own: 0.06, relic: 0.5, heal: 1 },
  reliquary: { name: 'God\'s reliquary', tier: 'mythic', hold: 2.4, materials: { fragment: [1, 30, 45], crystal: [1, 12, 18], filament: [1, 6, 10], plate: [1, 4, 7], heart: [1, 1, 3], hourglass: [0.6, 1, 1] }, unlock: { epic: 0.3, legendary: 0.12, mythic: 0.03 }, own: 0.16, relic: 1, heal: 1 },
  ravager: { name: 'Hunted', materials: {}, unlock: { rare: 0.2, epic: 0.07, legendary: 0.015 }, relic: 0.3 },
  boss: { name: 'Boss', materials: {}, unlock: { epic: 0.3, legendary: 0.09, mythic: 0.015 }, own: 0.16, relic: 1 },
  god: { name: 'God', materials: {}, unlock: { epic: 0.5, legendary: 0.2, mythic: 0.04 }, own: 0.3, relic: 1 },
};
