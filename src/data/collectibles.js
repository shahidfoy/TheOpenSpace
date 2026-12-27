// THE COLLECTION: everything that can be found and shown in Eden's museum. Add an entry here and the museum makes
// room for it: its display cases are laid out from this list (render/eden/museum.js), so nothing about the room
// changes by hand. An item is found on an expedition to its `origin` (a destination id, or 'garden' / 'lab' /
// 'eden' for things made aboard), then analysed in the lab to read its full record.
//
// cat:    mineral, crystal, fossil, artifact, tech, specimen
// rarity: common, uncommon, rare, epic, legendary, mythic (sets how often expeditions turn it up, and its case's light)
// look:   the procedural model in the case (render/eden/props.js): crystal, geode, rock, fossil, skull, relic,
//         device, orb, tile, flower, jar
// big:    shown on a plinth of its own in the middle of the hall instead of in a case

export const RARITY = {
  common: { name: 'Common', color: '#9fb4c8', weight: 10 },
  uncommon: { name: 'Uncommon', color: '#5fe08a', weight: 5 },
  rare: { name: 'Rare', color: '#4aa8ff', weight: 2.2 },
  epic: { name: 'Epic', color: '#b46bff', weight: 0.9 },
  legendary: { name: 'Legendary', color: '#ffb840', weight: 0.3 },
  mythic: { name: 'Mythic', color: '#ff4f8b', weight: 0.1 },
};
export const CATEGORY = { mineral: 'Mineral', crystal: 'Crystal', fossil: 'Fossil', artifact: 'Artifact', tech: 'Ancient technology', specimen: 'Biological specimen' };

export const COLLECTIBLES = [
  // ---- aboard Eden (the founding collection, and what the garden and lab make)
  { id: 'heartstone', name: 'Eden Heartstone', cat: 'crystal', rarity: 'epic', origin: 'eden', look: 'crystal', color: '#7fe6ff', start: true,
    desc: 'The crystal grown in Eden\'s core when the ship was commissioned. Every system aboard is tuned to its resonance.' },
  { id: 'firstseed', name: 'The First Seed', cat: 'specimen', rarity: 'rare', origin: 'eden', look: 'jar', color: '#8cff9a', start: true,
    desc: 'The seed the Garden\'s great tree grew from, kept in a stasis jar. It is still alive.' },
  { id: 'nav-core', name: 'Pathfinder Nav Core', cat: 'tech', rarity: 'uncommon', origin: 'eden', look: 'device', color: '#58e4ff', start: true,
    desc: 'The navigation core of Eden\'s first probe. Its star charts are the base of the bridge\'s galaxy map.' },
  { id: 'pressed-lumen', name: 'Pressed Lumen Lily', cat: 'specimen', rarity: 'common', origin: 'garden', look: 'flower', color: '#5ff3ff',
    desc: 'The first Lumen Lily harvested in Eden\'s Garden, pressed in glass. It still glows faintly.' },
  { id: 'pressed-sakura', name: 'Pressed Sakura', cat: 'specimen', rarity: 'uncommon', origin: 'garden', look: 'flower', color: '#ff9ccf',
    desc: 'A blossom from the first Shibuya Sakura to flower in space.' },
  { id: 'void-sample', name: 'Void Bloom Seedpod', cat: 'specimen', rarity: 'epic', origin: 'garden', look: 'orb', color: '#8a7bff',
    desc: 'The seedpod of a Void Bloom. It absorbs the light around it.' },

  // ---- Shibuya
  { id: 'scramble-tile', name: 'Scramble Crossing Tile', cat: 'artifact', rarity: 'common', origin: 'shibuya', look: 'tile', color: '#e8e8e0',
    desc: 'A worn piece of road paint from the world\'s busiest crossing, where up to three thousand people cross at once.' },
  { id: 'neon-kanji', name: 'Neon Kanji Tube', cat: 'artifact', rarity: 'uncommon', origin: 'shibuya', look: 'relic', color: '#ff4fa3',
    desc: 'A hand-bent neon tube from a Center Gai sign. The character means "light".' },
  { id: 'hachiko-coin', name: 'Faithful Dog Medallion', cat: 'artifact', rarity: 'rare', origin: 'shibuya', look: 'orb', color: '#c9a46a',
    desc: 'A souvenir medallion of the loyal dog who waited at Shibuya station for nine years.' },
  { id: 'jr-token', name: 'Yamanote Line Pass', cat: 'artifact', rarity: 'common', origin: 'shibuya', look: 'device', color: '#9acd32',
    desc: 'A spent ticket for the green loop line round central Tokyo.' },

  // ---- out of the breach (extraction missions: data/loot.js RELICS)
  { id: 'stopped-watch', name: '18:21, Stopped', cat: 'artifact', rarity: 'uncommon', origin: 'rift', look: 'orb', color: '#b9c6d8',
    desc: 'A wristwatch off the Scramble. The second hand trembles, as if it were trying.' },
  { id: 'scramble-echo', name: 'Echo of a Crossing', cat: 'crystal', rarity: 'rare', origin: 'rift', look: 'crystal', color: '#38e1ff',
    desc: 'Three thousand footsteps, set in one crystal. Held up to the light, somebody inside is still halfway over.' },
  { id: 'folded-minute', name: 'Folded Minute', cat: 'specimen', rarity: 'epic', origin: 'rift', look: 'jar', color: '#b46bff',
    desc: 'A whole minute, folded very small. The Lab has agreed not to unfold it.' },
  { id: 'riftborn-hand', name: 'Hand of the Riftborn', cat: 'tech', rarity: 'mythic', origin: 'rift', look: 'relic', color: '#ff4f8b',
    desc: 'The hour hand of something that was never a clock. It points at whoever is about to leave.' },

  // ---- New York
  { id: 'subway-token', name: 'NYC Subway Token', cat: 'artifact', rarity: 'uncommon', origin: 'nyc', look: 'orb', color: '#d4b25a',
    desc: 'A brass token with a cut-out Y, retired in 2003.' },
  { id: 'schist', name: 'Manhattan Schist', cat: 'mineral', rarity: 'common', origin: 'nyc', look: 'rock', color: '#6d6a72',
    desc: 'The hard bedrock that holds up Midtown\'s skyscrapers, flecked with mica and garnet.' },
  { id: 'fire-escape', name: 'Fire Escape Rosette', cat: 'artifact', rarity: 'rare', origin: 'nyc', look: 'relic', color: '#3a3f47',
    desc: 'Cast-iron ornament from a West Village walk-up\'s fire escape.' },

  // ---- Singapore
  { id: 'merlion-scale', name: 'Merlion Scale', cat: 'artifact', rarity: 'rare', origin: 'singapore', look: 'tile', color: '#f2efe4',
    desc: 'A porcelain scale from a model of the Merlion. Half lion, half fish.' },
  { id: 'rain-amber', name: 'Rain Tree Amber', cat: 'fossil', rarity: 'uncommon', origin: 'singapore', look: 'geode', color: '#ffb347',
    desc: 'Resin from a rain tree, with a tiny insect caught inside.' },

  // ---- Earth, anywhere
  { id: 'obsidian', name: 'Obsidian Shard', cat: 'mineral', rarity: 'common', origin: 'earth', look: 'crystal', color: '#262230',
    desc: 'Volcanic glass, sharp enough to cut. Iceland, Hawaiʻi and the Andes are full of it.' },
  { id: 'ammonite', name: 'Ammonite', cat: 'fossil', rarity: 'uncommon', origin: 'earth', look: 'fossil', color: '#c8a27a',
    desc: 'A sea creature\'s spiral shell, 150 million years old, from the limestone of the Alps.' },
  { id: 'meteorite', name: 'Iron Meteorite', cat: 'mineral', rarity: 'rare', origin: 'earth', look: 'rock', color: '#5a5550',
    desc: 'A fragment of an asteroid\'s core that fell on Earth. Etched, it shows a lattice no Earth metal makes.' },
  { id: 'raptor-skull', name: 'Raptor Skull', cat: 'fossil', rarity: 'epic', origin: 'earth', look: 'skull', color: '#d8c6a4',
    desc: 'The skull of a small feathered predator from the late Cretaceous.' },

  // ---- holo-sim / Moon / Mars
  { id: 'holo-shard', name: 'Hardlight Shard', cat: 'tech', rarity: 'uncommon', origin: 'holo', look: 'crystal', color: '#3fd8ff',
    desc: 'A fragment of solid light that didn\'t switch off when the sim did.' },
  { id: 'anorthosite', name: 'Lunar Anorthosite', cat: 'mineral', rarity: 'uncommon', origin: 'moon', look: 'rock', color: '#d6d6d0',
    desc: 'The pale rock of the lunar highlands, 4.4 billion years old.' },
  { id: 'apollo-bolt', name: 'Lander Bolt', cat: 'tech', rarity: 'legendary', origin: 'moon', look: 'device', color: '#d9d2b8',
    desc: 'A bolt from a 20th-century lunar lander\'s descent stage. Humanity\'s first steps off Earth.' },
  { id: 'hematite', name: 'Martian Blueberries', cat: 'mineral', rarity: 'rare', origin: 'mars', look: 'geode', color: '#4a4f5a',
    desc: 'Hematite spheres that form in water: proof Mars was once wet.' },

  // ---- the unknown (alien worlds and deep space are in development: these wait for them)
  { id: 'xeno-lattice', name: 'Xeno Lattice', cat: 'tech', rarity: 'epic', origin: 'alien', look: 'relic', color: '#b46bff',
    desc: 'Not yet found. Eden\'s scanners keep catching its signature from beyond the solar system.' },
  { id: 'leviathan', name: 'Leviathan Fossil', cat: 'fossil', rarity: 'legendary', origin: 'deep', look: 'fossil', color: '#cdbb98', big: true,
    desc: 'Not yet found. The skeleton of something that swam between stars.' },
];
export const COLLECTIBLE = Object.fromEntries(COLLECTIBLES.map((c) => [c.id, c]));
