// THE ARCADES OF SHIBUYA: real game centres, each at its real address, and the games in their cabinets.
//
// The addresses are the ones listed by Tokyu's area guide (10 March 2026) and NAVITIME (read 27 December 2026). x, z: the
// middle of the shop's front on the surveyed building at that address, in the zone's own metres (east and south of its
// middle, data/plateau.js); yaw: the way the front faces (0 south, PI / 2 east); w: how wide the front is (m).
// door: where along the front the way in is (m from its middle).
//
// HOW EACH ONE LOOKS is after photographs of the shop itself, looked at on 27 December 2026 (front: render/arcade/front.js):
//   gigo-shibuya       a rounded white lit band over a corner shop, stripes on it, blue letters; navy room, white line lamps
//   taito-shibuya      a red wall beside a red rounded header, a yellow board above; orange and red room, checked floor
//   gigo-miyamasuzaka  the stone entrance of the EST building, its lit list of floors, a marble lobby and a glass wall
//   adores-shibuya     a black ground floor with a big screen over it, a white pillar of signs; black ceiling, slate floor
// The signs are drawn by us, with the shops' names in plain lettering: none of their logos, characters or posters.
//   a, b: its two colours; ceil, wall, low: the room's; floor, lamps: which kind (render/arcade/shopArt.js, room.js)
//   crane: a crane machine's body, its skirt, the light in it, its head
export const ARCADES = [
  { id: 'gigo-shibuya', name: 'GiGO Shibuya', jp: 'GiGO 渋谷', address: '29-4 Udagawacho', lat: 35.660676, lon: 139.698384,
    x: -196.5, z: -116, yaw: -0.46, w: 8, door: -0.9, a: '#1467e0', b: '#ffd21f',
    ceil: '#1b2a6e', wall: '#2444b8', low: '#16235e', floor: 'planks', lamps: 'lines', crane: ['#f6f8ff', '#dfe8ff', '#cfe4ff', '#1467e0'] },
  { id: 'taito-shibuya', name: 'Taito Station Shibuya', jp: 'タイトーステーション 渋谷店', address: 'Shibuya Toei Plaza, 1-24-12 Shibuya', lat: 35.659929, lon: 139.701979,
    x: 151.3, z: -57.9, yaw: 1.63, w: 8, door: -1.5, a: '#d81420', b: '#ff9a1f',
    ceil: '#f3e9e2', wall: '#f59322', low: '#d81420', floor: 'checks', lamps: 'spots', crane: ['#e01c28', '#b80f1a', '#fff3d0', '#ffcf2e'] },
  { id: 'gigo-miyamasuzaka', name: 'GiGO Shibuya Miyamasuzaka', jp: 'GiGO 渋谷宮益坂', address: 'EST, 1-14-14 Shibuya', lat: 35.660162, lon: 139.702822,
    x: 182.7, z: -56.5, yaw: -1.54, w: 8, door: 0, a: '#1467e0', b: '#e33126',
    ceil: '#d9d2c4', wall: '#f1ede4', low: '#5a4a40', floor: 'parquet', lamps: 'panels', crane: ['#fbfaf6', '#c63fae', '#eaf3ff', '#f4b6dc'] },
  { id: 'adores-shibuya', name: 'Adores Shibuya', jp: 'アドアーズ 渋谷店', address: 'KN Shibuya 1, 13-11 Udagawacho', lat: 35.661281, lon: 139.698253,
    x: -209.8, z: -193, yaw: -1.03, w: 11, door: 2.4, a: '#d8202c', b: '#f3f3f3',
    ceil: '#1a1a1e', wall: '#cfc8ba', low: '#26262b', floor: 'slate', lamps: 'long', crane: ['#fafafc', '#b06cf0', '#eadcff', '#ff6fb5'] },
];

// THE CABINETS. Every game is played on Tamamo's own player, tamamogram.com/play/<slug>. Those here open inside that page
// (its launchMode is IFRAME; one that is EXTERNAL opens a new tab, no good in a cabinet: tried 27 December 2026).
//   look: which attract screen it shows (render/arcade/attract.js); a, b: its cabinet's two colours
export const PLAY = 'https://tamamogram.com/play';
// the three that stand in the middle of every arcade
export const MAIN = [
  { slug: 'notable-fishing-terrains', name: 'Notable Fishing Terrains', short: 'NOTABLE FISHING', line: 'A cozy sea-survival fishing game', look: 'fishing', a: '#0f7fa8', b: '#ffd27a' },
  { slug: 'chickensandy', name: 'ChickenSandy', short: 'CHICKENSANDY', line: 'You are the chef. You are also a chicken', look: 'chicken', a: '#d7372a', b: '#ffd23e' },
  { slug: 'little-alchemy-2', name: 'Little Alchemy 2', short: 'LITTLE ALCHEMY 2', line: 'Mix items and create the world from scratch', look: 'alchemy', a: '#5a1a4c', b: '#ffa724' },
];
// long-running ones, along the walls
export const REGULARS = [
  { slug: 'smash-karts', name: 'Smash Karts', short: 'SMASH KARTS', line: 'Drive fast. Fire rockets', look: 'karts', a: '#0a56b4', b: '#ff7a1f' },
  { slug: 'shell-shockers', name: 'Shell Shockers', short: 'SHELL SHOCKERS', line: 'A shooter where every player is an egg', look: 'eggs', a: '#1492b8', b: '#ffe04a' },
  { slug: 'skribbl-io', name: 'skribbl.io', short: 'SKRIBBL.IO', line: 'Draw it, and guess what the others drew', look: 'draw', a: '#2456c9', b: '#5be04a' },
  { slug: 'bloxd-io', name: 'Bloxd.io', short: 'BLOXD.IO', line: 'Build, fight and explore in block worlds', look: 'blocks', a: '#2f8f3c', b: '#8fd4ff' },
  { slug: 'venge-io', name: 'Venge.io', short: 'VENGE.IO', line: 'A colourful hero shooter', look: 'slash', a: '#8f2bd6', b: '#2fe0d2' },
  { slug: 'narrow-one', name: 'Narrow One', short: 'NARROW ONE', line: 'Capture the flag with a bow in your hands', look: 'bow', a: '#4c7a2c', b: '#f3dfa2' },
];
// and the rest: a game picked by Tamamo each time. (Three pictures of one and the same thing, so a row of them isn't all alike)
export const RANDOM = ['#ff7b2e', '#23c4a8', '#e23f9c'].map((a, i) => ({ slug: null, name: 'Random Play', short: 'RANDOM PLAY', line: 'A different game every time', look: 'random', a, b: ['#ffe45c', '#e9ff7a', '#7ae8ff'][i], turn: i }));
export const GAMES = [...MAIN, ...REGULARS, ...RANDOM];

export const playUrl = (game) => (game.slug ? `${PLAY}/${game.slug}` : PLAY);

// WHERE EVERYTHING STANDS in a room, in its own metres: x across, the door in the wall at z = 0, the room behind it along -z.
// yaw: the way a cabinet faces (0: the door). Each arcade has the regulars in another order, and every other one is turned round.
export const ROOM = { w: 12, d: 16.5, h: 3.5 };
export const REACH = 1.05; // m: how far in front of a cabinet you stand to play it (times its size)
const FACE = { fishing: [1.5, 0.075], chicken: [1.5, 0.437], alchemy: [1.45, 0.078] }; // (as src/render/arcade/heroes.js builds them)
export const CRANE = { name: 'Crane game', line: 'Win a plushie, free to play', a: '#ff5a8a', b: '#ffd0e4' };
export function plan(arcade) {
  const n = Math.max(0, ARCADES.indexOf(arcade)), flip = n % 2 ? -1 : 1, { w, d } = ROOM, cabs = [];
  MAIN.forEach((game, i) => cabs.push({ game, x: (i - 1) * 2.4, z: -7, yaw: 0, size: 1.2, main: true, a: 0.64, b: 0.56, face: FACE[game.look] })); // (a, b: half its width and depth, if not a plain cabinet's; face: how high its screen is, and how far forward)
  let r = n; const random = () => RANDOM[r++ % RANDOM.length];
  const wall = [...REGULARS.slice(n), ...REGULARS.slice(0, n)];
  for (let i = 0; i < 12; i++) {
    const side = i < 6 ? -flip : flip, k = i % 6; // (two regulars, then a random one)
    cabs.push({ game: i % 2 === 0 ? wall[i / 2] : random(), x: side * (w / 2 - 0.5), z: -5 - k * 1.45, yaw: -side * Math.PI / 2, size: 1 });
  }
  for (let i = 0; i < 4; i++) cabs.push({ game: random(), x: (i - 1.5) * 1.45, z: -d + 0.5, yaw: 0, size: 1 });
  const cranes = [-1, 1].flatMap((s) => [-1.5, -3.1].map((z) => ({ x: s * (w / 2 - 0.75), z, yaw: -s * Math.PI / 2 })));
  for (const s of [-1, 1]) for (const z of [-10, -11.3, -12.6]) cranes.push({ x: s * 0.57, z, yaw: s * Math.PI / 2 }); // (an island of them, back to back)
  cranes.forEach((c, i) => Object.assign(c, { i, game: CRANE, claw: true, size: 1 }));
  return { cabs, cranes };
}
// where you stand at a cabinet: { x, z }, looking at it
export const stand = (c) => ({ x: c.x + Math.sin(c.yaw) * REACH * c.size, z: c.z + Math.cos(c.yaw) * REACH * c.size });
// the cabinet you are at, or null
export function cabinetAt(cabs, x, z) {
  let best = null, bd = 0.85;
  for (const c of cabs) { const s = stand(c), d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = c; } }
  return best;
}
