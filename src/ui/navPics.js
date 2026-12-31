import { near } from './scenes.js';

// THE PICTURE FOR A PLACE on the navigation table: one taken in the game there, if there is one; a world as a globe; and for
// any other spot on Earth, the ground from above.
const BASE = import.meta.env?.BASE_URL || '/', PLANET = (id, big) => `${BASE}planets/${id}${big ? '' : '_s'}.jpg`, NAV = (id, big) => `${BASE}scenes/nav/${id}${big ? '' : '-s'}.webp`;
const OWN = { shibuya: 'shibuya', holo: 'track', moon: 'moon', mars: 'mars', 'world:titan': 'titan', alien: 'alien', deep: 'deep', 'sim:sg': 'track', 'sim:track': 'track', 'sim:waves': 'waves' };
const SCENE = { nyc: 'nyc-street', singapore: 'singapore' };
// p: a page or a list's item → { kind: 'pic' | 'globe' | 'ground', small, big, ... }
export function picOf(p) {
  if (OWN[p.id]) return { kind: 'pic', small: NAV(OWN[p.id]), big: NAV(OWN[p.id], true) };
  const s = SCENE[p.id] || (p.lat != null && !p.more ? near(p.lat, p.lon) : null); if (s) return { kind: 'pic', small: `${BASE}scenes/${s}-s.webp`, big: `${BASE}scenes/${s}.webp` };
  if (p.id === 'earth') return { kind: 'globe', small: PLANET('earth'), big: `${BASE}planets/earth_2k.jpg` };
  if (p.world && p.world !== 'earth') return { kind: 'globe', small: PLANET(p.world), big: PLANET(p.world, true), sun: p.world === 'sun' };
  return { kind: 'ground', lat: p.lat ?? 0, lon: p.lon ?? 0 };
}
// big: the card's, over its own small one while it comes
export function picHtml(p, big = false) {
  const c = picOf(p);
  if (c.kind === 'globe') return `<span class="evn-pic globe${c.sun ? ' sun' : ''}" aria-hidden="true"><i style="background-image:url(${big ? c.big : c.small})"></i></span>`;
  if (c.kind === 'ground') { const Z = big ? 7 : 9, a = big ? 1.9 : 1.4, Y = Z * a / 2, k = (v) => Math.min(100, Math.max(0, v * 100)).toFixed(2); return `<span class="evn-pic ground" aria-hidden="true" style="background-image:url(${PLANET(big ? 'earth_2k' : 'earth', big)});background-size:${Z * 100}% auto;background-position:${k(((c.lon + 180) / 360 * Z - 0.5) / (Z - 1))}% ${k(((90 - c.lat) / 180 * Y - 0.5) / (Y - 1))}%"><i></i></span>`; }
  return `<span class="evn-pic" aria-hidden="true"${big ? ` style="background-image:url(${c.small})"` : ''}><img src="${big ? c.big : c.small}" alt="" loading="lazy" decoding="async"></span>`;
}
