// GAME MODES: how you play a destination, picked on the bridge's navigation table. A mode decides which of a
// destination's launch options it offers (each option lists the modes it suits, see destinations.js) and what
// happens when you arrive (`arrive`, run by the ship once the drop has loaded).
//
// status: 'live' (complete), 'partial' (playable on what the game has now; the rest is listed in `planned`) or
// 'planned' (not playable yet: the table shows it and what it will be, and launches nothing).

export const GAME_MODES = [
  {
    id: 'open', name: 'Open World', icon: '◎', status: 'live',
    blurb: 'Free-roam any destination. Walk, drive, fly, no objectives.',
    has: ['Every playable destination', 'On foot, car, bike, plane and glider drops', 'Expedition rewards: seeds and discoveries'],
    planned: [],
  },
  {
    id: 'story', name: 'Story Missions', icon: '✦', status: 'partial',
    blurb: 'City stories told in comic panels, with jobs from the contacts on your phone.',
    has: ['Story missions in Tokyo, New York, London and Paris', 'Your phone opens on the city\'s story when you land'],
    planned: ['Eden-wide campaign across the Moon, Mars and alien worlds'],
  },
  {
    id: 'survival', name: 'Survival', icon: '⚠', status: 'partial',
    blurb: 'Hostile ground: waves of enemies, and nothing to do but outlast them.',
    has: ['Holo-sim sparring waves in your mech', 'Lunar arena waves (needs a Moon outpost)'],
    planned: ['Oxygen, heat and supply management', 'Hostile alien biomes'],
  },
  {
    id: 'creative', name: 'Creative', icon: '✧', status: 'partial',
    blurb: 'No goals, no clock: fly anywhere and take photos.',
    has: ['Free flight over any real place on Earth', 'Photo mode (O) on every drop', 'The holo-sim parkour course'],
    planned: ['Building and placing structures', 'Sharing creations'],
  },
  {
    id: 'multiplayer', name: 'Multiplayer', icon: '⚇', status: 'partial',
    blurb: 'Extraction missions with one to three friends, from the mission table on the bridge or the start menu.',
    has: ['Extraction missions for two to four, hosted by one of you'],
    planned: ['Shared expeditions to any destination', 'Visit a friend\'s Eden', 'Free roaming together'],
  },
];
export const MODE = Object.fromEntries(GAME_MODES.map((m) => [m.id, m]));
export const modePlayable = (m) => (MODE[m] || MODE.open).status !== 'planned';
