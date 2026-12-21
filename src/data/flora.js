// THE GARDEN'S PLANTS: what grows in Eden's hydroponic beds. Seeds come from expeditions (each destination has the
// plants it can yield, see EXPEDITION_SEEDS) and from harvests. A plant grows in real time, also while you're away;
// Eden's hydroponics upgrade shortens it. `look` picks the procedural model (render/eden/props.js).

export const FLORA = {
  lumen: { name: 'Lumen Lily', origin: 'Eden', grow: 3, yield: [1, 2], rd: 4, look: 'bulb', color: '#5ff3ff', desc: 'Eden\'s own: bulbs that store light by day and give it back at night.' },
  sakura: { name: 'Shibuya Sakura', origin: 'Shibuya, Earth', grow: 8, yield: [1, 2], rd: 9, look: 'blossom', color: '#ff9ccf', desc: 'A dwarf cherry grown from a seed picked up under the street trees of Shibuya.' },
  liberty: { name: 'Liberty Fern', origin: 'New York, Earth', grow: 6, yield: [1, 2], rd: 7, look: 'fern', color: '#59d98a', desc: 'A fern that came back from Manhattan in a boot tread. Tough, and fast.' },
  orchid: { name: 'Marina Orchid', origin: 'Singapore, Earth', grow: 10, yield: [1, 2], rd: 12, look: 'orchid', color: '#c57bff', desc: 'Singapore\'s national flower, bred by the holo-sim\'s botanists for Eden.' },
  ember: { name: 'Ember Crystal Flower', origin: 'Holo-Sim', grow: 14, yield: [1, 1], rd: 18, look: 'crystal', color: '#ff8a3d', desc: 'A lab hybrid whose petals grow a crystal lattice. Warm to the touch.' },
  voidbloom: { name: 'Void Bloom', origin: 'Eden Laboratory', grow: 20, yield: [1, 1], rd: 30, look: 'crystal', color: '#8a7bff', desc: 'Engineered in the lab from a sample nobody can place. It grows toward darkness.' },
};
export const FLORA_IDS = Object.keys(FLORA);

// which seeds an expedition can turn up, by destination
export const EXPEDITION_SEEDS = {
  shibuya: ['sakura', 'lumen'], nyc: ['liberty', 'lumen'], singapore: ['orchid', 'lumen'], earth: ['liberty', 'sakura', 'orchid'],
  holo: ['ember'], moon: ['lumen', 'ember'], mars: ['ember'],
};
