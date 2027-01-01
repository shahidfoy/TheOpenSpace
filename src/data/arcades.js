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
//   crane: a crane machine's body, its skirt, the light in it, its head; cranes: the machines inside, body and colour, in turn
//   ceilGlow: how light its ceiling is; frame: the metal of its glass front; polish: how much of a mirror its floor is
//   sign: which board hangs inside; corner: what stands in the far right corner (render/arcade/machines.js DECOR)
export const ARCADES = [
  { id: 'gigo-shibuya', name: 'GiGO Shibuya', jp: 'GiGO 渋谷', address: '29-4 Udagawacho', lat: 35.660676, lon: 139.698384,
    x: -196.5, z: -116, yaw: -0.46, w: 8, door: -0.9, a: '#1467e0', b: '#ffd21f',
    ceil: '#1b2a6e', wall: '#2444b8', low: '#16235e', floor: 'planks', lamps: 'lines', ceilGlow: 0.35, frame: '#22252e', polish: 0.2, sign: 'gigoBand', corner: 'counter', cranes: [['#f6f8ff', '#1467e0'], ['#f6f8ff', '#ff5fa8']], crane: ['#f6f8ff', '#dfe8ff', '#cfe4ff', '#1467e0'] },
  { id: 'taito-shibuya', name: 'Taito Station Shibuya', jp: 'タイトーステーション 渋谷店', address: 'Shibuya Toei Plaza, 1-24-12 Shibuya', lat: 35.659929, lon: 139.701979,
    x: 151.3, z: -57.9, yaw: 1.63, w: 8, door: -1.5, a: '#d81420', b: '#ff9a1f',
    ceil: '#f3e9e2', wall: '#f59322', low: '#d81420', floor: 'pink', lamps: 'spots', ceilGlow: 0.5, frame: '#b3121d', polish: 0.24, sign: 'taitoHead', corner: 'drinks', cranes: [['#e01c28', '#ffc42e'], ['#fdf7f3', '#ff5a9a'], ['#fdf7f3', '#e01c28']], crane: ['#e01c28', '#b80f1a', '#fff3d0', '#ffcf2e'] },
  { id: 'gigo-miyamasuzaka', name: 'GiGO Shibuya Miyamasuzaka', jp: 'GiGO 渋谷宮益坂', address: 'EST, 1-14-14 Shibuya', lat: 35.660162, lon: 139.702822,
    x: 182.7, z: -56.5, yaw: -1.54, w: 8, door: 0, a: '#1467e0', b: '#e33126',
    ceil: '#d9d2c4', wall: '#f1ede4', low: '#5a4a40', floor: 'parquet', lamps: 'panels', ceilGlow: 0.5, frame: '#2b2622', polish: 0.16, sign: 'gigoLintel', corner: 'drinks', cranes: [['#fbfaf6', '#c63fae'], ['#fbfaf6', '#6f7bf0']], crane: ['#fbfaf6', '#c63fae', '#eaf3ff', '#f4b6dc'] },
  { id: 'adores-shibuya', name: 'Adores Shibuya', jp: 'アドアーズ 渋谷店', address: 'KN Shibuya 1, 13-11 Udagawacho', lat: 35.661281, lon: 139.698253,
    x: -209.8, z: -193, yaw: -1.03, w: 11, door: 2.4, a: '#d8202c', b: '#f3f3f3',
    ceil: '#1a1a1e', wall: '#cfc8ba', low: '#26262b', floor: 'slate', lamps: 'long', ceilGlow: 0.1, frame: '#17181c', polish: 0.2, sign: 'adoresHead', corner: 'drinks', cranes: [['#fafafc', '#a566ee'], ['#fafafc', '#ff6fb5']], crane: ['#fafafc', '#b06cf0', '#eadcff', '#ff6fb5'] },
];

// THE CABINETS. All of them are games listed on Tamamo (tamamogram.com/play/<slug>), but what is put on the screen is the game
// itself, from its own address (url), not Tamamo's page round it: that has a header, a footer and a list of every other game, so
// you could walk out of the cabinet into the site, and a phone cut its footer off. Each url was checked to allow being framed
// (no X-Frame-Options, no frame-ancestors) on 28 December 2026. Tamamo is asked for the address each time, and plays and play
// time are reported to it (ui/plays.js); url is for when it doesn't answer.
//   look: which attract screen it shows (render/arcade/attract.js); a, b: its cabinet's two colours
// the three featured ones: one of each in every arcade, each in a cabinet of its own
export const MAIN = [
  { slug: 'notable-fishing-terrains', url: 'https://notable-fishing-terrains-52wb6.ondigitalocean.app', name: 'Notable Fishing Terrains', short: 'NOTABLE FISHING', line: 'A cozy sea-survival fishing game', look: 'fishing', a: '#0f7fa8', b: '#ffd27a' },
  { slug: 'chickensandy', url: 'https://chickensandy-vh6re.ondigitalocean.app', name: 'ChickenSandy', short: 'CHICKENSANDY', line: 'You are the chef. You are also a chicken', look: 'chicken', a: '#d7372a', b: '#ffd23e' },
  { slug: 'little-alchemy-2', url: 'https://littlealchemy2.com', name: 'Little Alchemy 2', short: 'LITTLE ALCHEMY 2', line: 'Mix items and create the world from scratch', look: 'alchemy', a: '#5a1a4c', b: '#ffa724' },
];
// long-running ones, along the walls
export const REGULARS = [
  { slug: 'smash-karts', url: 'https://smashkarts.io', name: 'Smash Karts', short: 'SMASH KARTS', line: 'Drive fast. Fire rockets', look: 'karts', a: '#0a56b4', b: '#ff7a1f' },
  { slug: 'shell-shockers', url: 'https://shellshock.io', name: 'Shell Shockers', short: 'SHELL SHOCKERS', line: 'A shooter where every player is an egg', look: 'eggs', a: '#1492b8', b: '#ffe04a' },
  { slug: 'skribbl-io', url: 'https://skribbl.io', name: 'skribbl.io', short: 'SKRIBBL.IO', line: 'Draw it, and guess what the others drew', look: 'draw', a: '#2456c9', b: '#5be04a' },
  { slug: 'bloxd-io', url: 'https://bloxd.io', name: 'Bloxd.io', short: 'BLOXD.IO', line: 'Build, fight and explore in block worlds', look: 'blocks', a: '#2f8f3c', b: '#8fd4ff' },
  { slug: 'venge-io', url: 'https://venge.io', name: 'Venge.io', short: 'VENGE.IO', line: 'A colourful hero shooter', look: 'slash', a: '#8f2bd6', b: '#2fe0d2' },
  { slug: 'narrow-one', url: 'https://narrow.one', name: 'Narrow One', short: 'NARROW ONE', line: 'Capture the flag with a bow in your hands', look: 'bow', a: '#4c7a2c', b: '#f3dfa2' },
];
// WHAT RANDOM PLAY PICKS FROM: small games that start at once, with next to no links in them to wander off by. touch: plays well
// with fingers. The Open Space is on Tamamo as well, and must never be here: a copy of this game inside this game runs a phone,
// or a browser, out of memory (barred() below, and test/arcade.test.js, see to it).
export const PICKS = [
  ['Wrong-Way Sushi', 'https://gyakusou-sushi.pages.dev', 1], ['Squish Squad', 'https://squishsquad.vercel.app', 1], ['Log Rapids', 'https://logdrift.oshagame.com', 1], ['Waddle Box on Tiny Planet', 'https://tomclive.github.io/waddle-box/', 1],
  ['Neon Invasion', 'https://neon-invasion.vercel.app', 1], ['Line Chaser', 'https://linechaser.app', 1], ['Jump Ball', 'https://taras-jump.vercel.app', 1], ['Slop New York', 'https://mrdoob.github.io/slop-newyork/', 1],
  ['Roadster Stunt Arena', 'https://ragingbot.app/roadster', 1], ['Street Courier', 'https://street-courier.vercel.app', 1], ['Blueline', 'https://playblueline.pages.dev', 1], ['Sand Drive', 'https://sand-drive.imaginestudio.fun', 1],
  ['Level Crawl', 'https://levelcrawl.com'], ['Cozy Matcha Grocer', 'https://cozymatch.vercel.app'], ['Drift Lane', 'https://drift-lane-froessell.netlify.app'], ['Tailgrab', 'https://tailgrab.io'],
  ['Mochi Smash', 'https://feralui.dev/mochi-smash/'], ['Firefly Jar', 'https://starknightt.github.io/firefly-jar/'], ['Cartoon Car Adventure', 'https://cartooncaradventure.vercel.app'],
].map(([name, url, touch]) => ({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), url, touch: !!touch })); // (slug: its name on Tamamo)
// is it this very game (or a page of Tamamo's, which leads to it)? here: the address we are at
export const barred = (url, here = '') => /open-?space|tamamogram\.com/i.test(url) || (!!here && new URL(url).host === here);
// the next one: not one of the last few (seen: their names, the newest last; it is added to)
const seen = [];
export function pick(touch = false, rnd = Math.random, last = seen) {
  const all = PICKS.filter((p) => !touch || p.touch), left = all.filter((p) => !last.includes(p.name)), G = left[Math.floor(rnd() * left.length)] || all[0];
  last.push(G.name); while (last.length > Math.floor(all.length / 2)) last.shift(); return G;
}
// and the rest of the cabinets: another of those each time. (Three pictures of one and the same thing, so a row of them isn't all alike)
export const RANDOM = ['#ff7b2e', '#23c4a8', '#e23f9c'].map((a, i) => ({ slug: null, name: 'Random Play', short: 'RANDOM PLAY', line: 'A different game every time', look: 'random', a, b: ['#ffe45c', '#e9ff7a', '#7ae8ff'][i], turn: i }));
export const GAMES = [...MAIN, ...REGULARS, ...RANDOM];

// WHERE EVERYTHING STANDS in a room, in its own metres: x across, the door in the wall at z = 0, the room behind it along -z.
// yaw: the way a cabinet faces (0: the door). Each arcade has the regulars in another order, and every other one is turned round.
export const ROOM = { w: 12, d: 16.5, h: 3.5 };
export const REACH = 1.05; // m: how far in front of a cabinet you stand to play it (times its size)
const FACE = { fishing: [1.5, 0.075], chicken: [1.5, 0.437], alchemy: [1.45, 0.078] }; // (as src/render/arcade/heroes.js builds them)
export const CRANE = { name: 'Crane game', line: 'Win a plushie, free to play', a: '#ff5a8a', b: '#ffd0e4' };
// WHERE THE THREE FEATURED ONES ARE in each shop: scattered, and in none as in another. wall: against a side (-1, 1), in the
// place of its cabinets k and k + 1, counted from the door; back: against the far wall, in the place of two there; or
// [x, z] out on the floor. island: the crane machines in the middle, how far in they begin
const SPOTS = [
  { fishing: { wall: -1, k: 1 }, chicken: [2.6, -6.4], alchemy: { back: 0 }, island: -10 },
  { chicken: { wall: 1, k: 3 }, fishing: [-2.6, -10.2], alchemy: [2.1, -12.2], island: -5.5 },
  { alchemy: { wall: -1, k: 0 }, chicken: { back: 2 }, fishing: [0.3, -11.6], island: -5.5 },
  { fishing: { wall: 1, k: 4 }, alchemy: [-2.7, -5.6], chicken: [2.4, -8.0], island: -10 },
];
export const VENDS = { drinks: 'drinks', snacks: 'snacks', cards: 'cards', counter: 'snacks' }; // (which of them sell you something: data/vending.js)
export function plan(arcade) {
  const n = Math.max(0, ARCADES.indexOf(arcade)), S = SPOTS[n % SPOTS.length], { w, d } = ROOM, cabs = [], gone = new Set(), side = (s, k) => ({ x: s * (w / 2 - 0.5), z: -5 - k * 1.45, yaw: -s * Math.PI / 2 }), end = (k) => ({ x: (k - 1.5) * 1.45, z: -d + 0.5, yaw: 0 });
  for (const game of MAIN) { // (a, b: half its width and depth, if not a plain cabinet's; face: how high its screen is, and how far forward)
    const p = S[game.look], at = Array.isArray(p) ? { x: p[0], z: p[1], yaw: 0 } : p.wall ? { x: p.wall * (w / 2 - 0.66), z: side(p.wall, p.k + 0.5).z, yaw: -p.wall * Math.PI / 2 } : { x: end(p.back + 0.5).x, z: -d + 0.66, yaw: 0 };
    if (!Array.isArray(p)) for (const q of [0, 1]) gone.add(p.wall ? `${p.wall}:${p.k + q}` : `end:${p.back + q}`);
    cabs.push({ game, ...at, size: 1.2, main: true, a: 0.64, b: 0.56, face: FACE[game.look] });
  }
  // the others, along the walls: the regulars shuffled in among the random ones, another way in every shop
  let r = 4241 + n * 977; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, free = [];
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) if (!gone.has(`${s}:${k}`)) free.push(side(s, k)); for (let k = 0; k < 4; k++) if (!gone.has(`end:${k}`)) free.push(end(k));
  const games = free.map((_, i) => (i < REGULARS.length ? REGULARS[i] : RANDOM[i % RANDOM.length])); for (let i = games.length - 1; i > 0; i--) { const q = Math.floor(rnd() * (i + 1)); [games[i], games[q]] = [games[q], games[i]]; }
  free.forEach((at, i) => cabs.push({ game: games[i], ...at, size: 1 }));
  const cranes = [-1, 1].flatMap((s) => [-1.5, -3.1].map((z) => ({ x: s * (w / 2 - 0.75), z, yaw: -s * Math.PI / 2 })));
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) cranes.push({ x: s * 0.57, z: S.island - k * 1.3, yaw: s * Math.PI / 2 }); // (an island of them, back to back)
  cranes.forEach((c, i) => Object.assign(c, { i, game: CRANE, claw: true, size: 1 }));
  // what else stands about: capsule machines on either side of the door, a change machine, a photo booth, and the shop's own corner
  const decor = [-1, 1].map((s) => ({ kind: 'capsules', x: s * 3.4, z: -0.36, yaw: Math.PI, a: 0.76, b: 0.27, h: 1.8 }));
  decor.push({ kind: 'change', x: 5.68, z: -13.35, yaw: -Math.PI / 2, a: 0.38, b: 0.31, h: 1.76 }, { kind: 'booth', x: -4.9, z: -15.35, yaw: 0, a: 1.03, b: 1.08, h: 2.57 });
  decor.push({ kind: 'cards', x: -5.6, z: -13.45, yaw: Math.PI / 2, a: 0.5, b: 0.4, h: 1.95 });
  if (arcade?.corner === 'counter') decor.push({ kind: 'counter', x: 4.55, z: -15.82, yaw: 0, a: 1.4, b: 0.67, h: 3.2 }, { kind: 'drinks', x: 5.62, z: -14.35, yaw: -Math.PI / 2, a: 0.51, b: 0.38, h: 1.85 });
  else { decor.push({ kind: 'drinks', x: 4.1, z: -16.1, yaw: 0, a: 0.51, b: 0.38, h: 1.85 }, { kind: 'snacks', x: 5.2, z: -16.1, yaw: 0, a: 0.51, b: 0.38, h: 1.85 }); if (arcade?.id === 'taito-shibuya') decor.push({ kind: 'stools', x: 5.74, z: -14.8, yaw: -Math.PI / 2, a: 0.9, b: 0.23, h: 0.45 }); }
  return { cabs, cranes, decor, vends: decor.filter((o) => VENDS[o.kind]).map((o) => ({ x: o.x, y: 0, z: o.z, ry: o.yaw, kind: VENDS[o.kind] })) };
}
// where you stand at a cabinet: { x, z }, looking at it
export const stand = (c) => ({ x: c.x + Math.sin(c.yaw) * REACH * c.size, z: c.z + Math.cos(c.yaw) * REACH * c.size });
// the cabinet you are at, or null
export function cabinetAt(cabs, x, z) {
  let best = null, bd = 0.85;
  for (const c of cabs) { const s = stand(c), d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = c; } }
  return best;
}
