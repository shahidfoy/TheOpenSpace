import { classOf, bornClass } from '../render/chars/classes.js';

// THE PICTURES OF THE START MENU AND THE LOADING SCREENS: every one was taken in the game, of its own streets and
// characters (public/scenes, webp). This says which there are, where each belongs and which one to show. It pulls in
// next to nothing, so the very first screen can use it before the game itself has come down.
const DIR = `${import.meta.env.BASE_URL}scenes/`;

// a picture taller than it is wide for a screen that is (each comes in both shapes)
export const upright = () => innerWidth / innerHeight < 0.8;
export const sceneUrl = (id, tall = upright()) => `${DIR}${id}${tall ? '-p' : ''}.webp`;
export const thumbUrl = (id) => `${DIR}${id}-s.webp`;

// ---- the start menu: a roof by Yoyogi Park, looking over to Shibuya, at three times of the day
export const BANDS = { day: 13, gold: 16.4, night: 20 }; // (and the hour each was taken at)
export function bandNow() {
  const q = new URLSearchParams(location.search).get('sky');
  if (BANDS[q]) return q;
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  return h >= 7 && h < 15.5 ? 'day' : h >= 5 && h < 18.5 ? 'gold' : 'night';
}
export const titleUrl = (band, tall = upright()) => sceneUrl(`title-${band}`, tall);
// the shape of the two pictures, and where the character (a cut-out of its own) stands in each: left, top, width, height
// as shares of the picture. The live view's camera is set up the same way (titleLive.js)
export const FRAME = { wide: { ratio: 16 / 9, me: [0.57, 0.34, 0.2, 0.64] }, tall: { ratio: 9 / 19.5, me: [0.3, 0.37, 0.55, 0.46] } };
// everyone who can stand there, in each of their outfits (the first is the one they come in). A swimsuit and the like
// have none: it is their usual clothes then, as it is in the live view
const ME = { emo: ['hoodie'], rachael: ['goth', 'vampire', 'dream', 'xmas'], remi: ['hoodie', 'rider', 'ninja', 'coat', 'dress', 'yukata'], toma: ['wolf'], sena: ['fox'], ao: ['stylish', 'gal'], clara: ['street'], m9: ['tech'], akane: ['hoodie'], himari: ['everyday'], nemesia: ['pajamas'], tsunoko: ['coat'], jiangshi: ['maid'], tbb: ['uniform'], actor5: ['coat'], actor3: ['butler'] };
const BARE = ['swim', 'cat'];
// the picture of who you play, as you left them. like: it is them to a hair. Dyed, in borrowed clothes or with something
// on their head they have no picture: the nearest there is would turn into somebody else as the live view takes over
export function me(band, tall = upright()) {
  let id = 'emo', look = {}, own = false; // (own: somebody made in the creator, of whom there is no such picture)
  try {
    const c = localStorage.getItem('openspace_char2'); if (ME[c]) id = c; own = !!c?.startsWith('my-');
    look = JSON.parse(localStorage.getItem('openspace_look') || '{}')?.[id] || {};
  } catch { /* the usual one, then */ }
  const fit = look.outfit, has = ME[id].includes(fit);
  // (each was taken with the weapons they come with)
  const like = !own && classOf(id).id === bornClass(id) && (!fit || has || BARE.includes(fit)) && !look.cloth && !look.hair && !look.skin && !look.hairFrom && !(look.height && look.height !== 1) && !(look.build && look.build !== 1) && !Object.values(look.acc || {}).some(Boolean);
  return { like, url: `${DIR}me/${id}-${has ? fit : ME[id][0]}-${band}${tall ? '-p' : ''}.webp` };
}

// ---- the loading screens: [picture, the place in it, lat, lon, where the title of the place goes: on the wide picture
// l(eft) or r(ight), on the upright one t(op) or b(ottom)]
const SCENES = [
  ['tokyo-tower', 'Tokyo Tower, from Azabudai', 35.6586, 139.7454, 'lt'], ['tokyo-azabu', 'Azabu, Tokyo', 35.6597, 139.742, 'rb'], ['asakusa', 'The Sumida and the Skytree, Tokyo', 35.7103, 139.799, 'lt'], ['shinjuku', 'Shinjuku, after dark', 35.6945, 139.7022, 'lt'],
  ['osaka', 'Dotonbori, Osaka', 34.6687, 135.501, 'lt'], ['miyajima', 'The torii of Miyajima', 34.2973, 132.319, 'lt'],
  ['nyc-dumbo', 'Lower Manhattan, from Brooklyn', 40.703, -73.9903, 'lt'], ['nyc-street', 'West Village, New York', 40.7345, -74.0031, 'lt'], ['nyc-midtown', 'Midtown Manhattan', 40.7515, -73.978, 'lt'],
  ['paris-eiffel', 'The Eiffel Tower, from Gros-Caillou', 48.857, 2.301, 'lb'], ['paris-seine', 'A corner by the Pont Neuf, Paris', 48.8573, 2.3414, 'rt'],
  ['london-westminster', 'Westminster, London', 51.5009, -0.1205, 'lt'], ['london-covent', 'Covent Garden, London', 51.5122, -0.1235, 'lt'],
  ['singapore', 'Marina Bay and the space elevator, Singapore', 1.2868, 103.8545, 'lt'], ['golden-gate', 'The Golden Gate Bridge', 37.815, -122.4783, 'rt'], ['sydney', 'Sydney Harbour', -33.858, 151.2095, 'rt'],
];
// the two for a drop at lat, lon: the very place first, then its city's (another one each time), the nearest or any elsewhere
export function scenesFor(lat, lon) {
  const k = Math.PI / 180, far = (a, b) => Math.acos(Math.min(1, Math.sin(lat * k) * Math.sin(a * k) + Math.cos(lat * k) * Math.cos(a * k) * Math.cos((b - lon) * k))) * 6371;
  const all = SCENES.map(([id, place, a, b, side = 'lb'], n) => ({ id, place, side, n, d: far(a, b), r: Math.random() }));
  const near = all.filter((s) => s.d < 60).sort((a, b) => (a.d < 1 ? 0 : 1) - (b.d < 1 ? 0 : 1) || a.r - b.r), rest = all.filter((s) => s.d >= 60).sort((a, b) => (a.d < 600 ? 0 : 1) - (b.d < 600 ? 0 : 1) || a.r - b.r);
  let last = null; try { last = sessionStorage.getItem('openspace_scene'); } catch { /* the same one twice, then */ }
  if (near.length > 1 && near[0].id === last && near[0].d >= 1) near.push(near.shift());
  const two = [...near, ...rest].slice(0, 2);
  try { sessionStorage.setItem('openspace_scene', two[0].id); } catch { /* as above */ }
  return two;
}
