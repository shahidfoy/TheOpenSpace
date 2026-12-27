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
  hourglass: { name: 'Hour of the Riftborn', tier: 'mythic', value: 150, text: 'One whole hour, taken back. Nobody in Shibuya remembers losing it.' },
};

// artifacts for Eden's museum (data/collectibles.js has their looks). Carried like the materials
export const RELICS = {
  'stopped-watch': 'uncommon', 'scramble-echo': 'rare', 'folded-minute': 'epic', 'riftborn-hand': 'mythic',
};

// slot: weapon (both of the class's weapons), aura (worn by the character), wrap (your cars), holo (the mission table on Eden)
//   look.edge / trail / gun: hex; look.kind: which aura; look.paint / glow: the car's
//   price: what the workbench asks for it, or null: only found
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
  { id: 'e-ember', slot: 'holo', name: 'Ember Globe', tier: 'uncommon', look: { color: '#ff8a3d' }, price: { fragment: 30, crystal: 5 }, text: 'The mission table on Eden, in firelight.' },
  { id: 'e-rift', slot: 'holo', name: 'Riftlight Globe', tier: 'epic', look: { color: '#c05bff' }, price: { fragment: 90, crystal: 18, filament: 6 }, text: 'The mission table on Eden, in the colour of the tear.' },
];
export const UNLOCK = Object.fromEntries(UNLOCKS.map((u) => [u.id, u]));
export const SLOTS = { weapon: 'Weapon skin', aura: 'Character', wrap: 'Vehicle wrap', holo: 'Eden' };

// a permanent step up, bought at the workbench: the temporal core both classes draw on
export const CORE = { max: 5, per: 8, cost: (lv) => ({ fragment: 25 + lv * 25, crystal: 3 + lv * 4, ...(lv >= 2 ? { filament: lv } : {}), ...(lv >= 4 ? { heart: 1 } : {}) }) };

// what is in the boxes. materials: { item: [chance, from, to] }; unlock: the chance of one, by tier; relic: the chance of one
export const CACHES = {
  crate: { name: 'Supply cache', hold: 1.1, materials: { fragment: [1, 3, 6], crystal: [0.55, 1, 2], filament: [0.12, 1, 1] }, unlock: { uncommon: 0.1, rare: 0.04 }, relic: 0.08, heal: 0.5 },
  vault: { name: 'Frozen vault', hold: 2.2, materials: { fragment: [1, 8, 12], crystal: [1, 3, 5], filament: [0.8, 1, 3], plate: [0.4, 1, 1] }, unlock: { rare: 0.35, epic: 0.18, legendary: 0.05 }, relic: 0.45, heal: 1 },
  boss: { name: 'Riftborn', materials: {}, unlock: { epic: 0.6, legendary: 0.3, mythic: 0.35 }, relic: 1 },
  ravager: { name: 'Ravager', materials: {}, unlock: { rare: 0.35, epic: 0.12, legendary: 0.03 }, relic: 0.3 },
};
