import { before } from '../render/safeSpot.js';
import { DESTINATIONS, DEST, optionLabel } from './destinations.js';
import { ACTIVITIES, activityReady } from './activities.js';
import { NAV_PLACES } from './navPlaces.js';
import { LANDMARKS } from './landmarks.js';
import { stormPlaces } from '../render/earthView.js';
import { build, coords, find } from '../ui/navSearch.js';
import { BODIES } from './bodies.js';
import { BODY } from '../sim/orbits.js';
import { SITES } from './worldSites.js';

// WHAT THE NAVIGATION TABLE LISTS: the destinations, every ready made drop (a walk, a ride, a flight), every landmark the
// game has built, some three hundred cities, sights and wild places by name, live storms, and any spot at all by its
// coordinates. A place without a page of its own gets one made up here (`spot`), with every way of arriving that suits it.

const drop = (p, mode, x = {}) => ({ name: p.name, sub: p.region, lat: p.lat, lon: p.lon, mode, ...x });
const way = (p, label, modes, mode, x) => ({ kind: 'spot', id: `${p.id}/${label}`, label, modes, drop: drop(p, mode, x) });
const ALL = ['open', 'creative'], FOOT = ['open', 'story', 'creative'];
const HDG = 60;
export function waysTo(p) {
  const street = p.kind !== 'wild' && p.kind !== 'storm', built = !!p.built;
  return [
    ...(street ? [way(p, 'On foot', FOOT, 'walk', { heading: 0 })] : []),
    ...(street && !built ? [way(p, 'By car', ALL, 'drive', { car: 'sports', pick: 'car' }), way(p, 'By motorbike', ALL, 'bike', { car: 'motorbike', pick: 'bike' }), way(p, 'By bicycle', ALL, 'bike', { car: 'bicycle' })] : []),
    way(p, street ? 'Fly low · 400 m' : 'Fly in · 1,500 m', ALL, 'fly', street ? { alt: 400, ...before(p) } : { alt: 1500, heading: HDG }),
    way(p, 'Light aircraft', ALL, 'plane', street ? { alt: 600, ...before(p) } : { alt: 1200, heading: HDG }),
    ...(p.kind === 'storm' ? [] : [way(p, 'Hang-glider', ALL, 'glide', street ? { alt: 350, ...before(p) } : { alt: 700, heading: HDG })]),
    way(p, 'Orbital entry from 100 km', ALL, 'orbit', { alt: 100000, heading: HDG }),
  ];
}
const TEXT = {
  city: (p) => `The real ${p.name}, streamed in as you land: its own streets and buildings, the ground it stands on, the weather there now and the time of day.`,
  sight: (p) => `${p.name}, where it really stands, with the streets and buildings round it, live weather and the real time of day.`,
  wild: (p) => `${p.name} from real elevation data and satellite pictures. There are no streets out here, so you come in by air.`,
  storm: (p) => `${p.name} is turning over the sea right now. Fly into the eye of it.`,
  spot: () => 'The exact spot you typed. If there are streets there you can walk and drive them; if not, come in by air.',
};
// a page for the table's card, in the shape of a destination
export function spot(p) {
  if (p.world) return worldPage(BODY[p.world], p.id);
  return { id: p.id, world: 'earth', spot: true, name: p.name, region: p.region, kicker: `EARTH · ${{ city: 'CITY', sight: 'LANDMARK', wild: 'WILDERNESS', storm: 'LIVE STORM', spot: 'COORDINATES' }[p.kind]}`, headline: p.name, tagline: p.region, desc: TEXT[p.kind](p),
    tags: p.kind === 'wild' ? ['Fly', 'Explore', 'Nature'] : p.kind === 'storm' ? ['Fly', 'Extreme weather'] : ['Open World', 'Drive', 'Fly'], status: 'live', lat: p.lat, lon: p.lon, art: 'earth', options: waysTo(p) };
}

// every other world of the solar system: your outpost there, if you have one
function worldPage(b, id) {
  return { id, world: b.id, body: b.id, far: true, name: b.name, region: b.base, kicker: { star: 'STAR', planet: 'PLANET', moon: `MOON OF ${BODY[b.parent]?.name.toUpperCase()}`, dwarf: 'DWARF PLANET' }[b.kind] || 'WORLD', tagline: SITES[b.id] ? `${b.base} · ${SITES[b.id][0]}` : b.base, desc: b.desc, tags: ['Mining', 'Outpost'], status: 'base',
    needs: `Build an outpost first: send a Seed Ship to ${b.id === 'sun' ? 'the Sun' : b.name} from Fleet.`, options: [{ kind: 'base', id: b.id, modes: ['open', 'survival'], label: `Neural uplink to ${b.base}` }] };
}

const KIND = (d) => (d.status === 'planned' || d.world === 'alien' || d.world === 'deep' ? 'space' : d.world === 'earth' ? 'city' : 'space');
let base = null;
function items() {
  if (base) return base;
  const L = DESTINATIONS.map((d) => ({ id: d.id, dest: d.id, kind: KIND(d), icon: { earth: '◉', eden: '⌬', moon: '☾', mars: '●' }[d.world] || '✧', name: d.name, region: d.region, lat: d.lat, lon: d.lon, also: `${d.tagline} ${d.tags.join(' ')}`, rank: 26 }));
  // (every ready made drop, straight to its line on the destination that has it)
  for (const a of ACTIVITIES.filter(activityReady)) { const d = DESTINATIONS.find((x) => x.options.some((o) => o.kind === 'act' && o.id === a.id)); if (d) L.push({ id: `act:${a.id}`, dest: d.id, opt: a.id, kind: 'drive', icon: a.icon, name: a.name, region: a.sub, lat: a.lat, lon: a.lon, also: a.mode, rank: 8 }); }
  for (const o of DEST.holo.options) L.push({ id: `sim:${o.id}`, dest: 'holo', opt: o.id, kind: 'space', icon: '⌬', name: optionLabel(o).split(' · ')[0], region: `Holo-sim · ${optionLabel(o).split(' · ')[1] || 'aboard Eden'}`, also: `simulation training ${o.id === 'track' ? 'car bike race circuit' : ''} ${o.id === 'sg' ? 'singapore marina bay' : ''}`, rank: -6 });
  for (const b of BODIES) if (b.id !== 'earth' && !DESTINATIONS.some((d) => d.body === b.id)) L.push({ id: `world:${b.id}`, world: b.id, kind: 'space', icon: '●', name: b.name, region: b.base, also: `${b.kind} outpost world solar system`, rank: 7 });
  for (const p of NAV_PLACES) L.push({ ...p, icon: { city: '▦', sight: '◈', wild: '▲' }[p.kind], rank: p.kind === 'city' ? 6 : 4 });
  for (const m of LANDMARKS) if (!m.skin && m.name) L.push({ id: `mark:${m.id}`, kind: 'sight', icon: '◈', name: m.name, region: 'Landmark', lat: m.lat, lon: m.lon, also: m.id, rank: 5 });
  return (base = L);
}
let index = null;
export const FILTERS = [['all', 'All'], ['city', 'Cities'], ['sight', 'Landmarks'], ['wild', 'Nature'], ['drive', 'Drives & flights'], ['space', 'Space & sims']];
const storms = () => stormPlaces().map((s) => ({ id: `at:${s.id}`, kind: 'storm', icon: '◍', name: s.name, region: 'Live storm', lat: s.lat, lon: s.lon, also: 'hurricane typhoon cyclone weather', rank: 10 }));
export const here = (c) => ({ id: `at:spot:${c.lat.toFixed(4)}:${c.lon.toFixed(4)}`, kind: 'spot', icon: '⌖', name: `${Math.abs(c.lat).toFixed(3)}°${c.lat < 0 ? 'S' : 'N'} ${Math.abs(c.lon).toFixed(3)}°${c.lon < 0 ? 'W' : 'E'}`, region: 'Exact coordinates', lat: c.lat, lon: c.lon });
// q: what was typed ('' lists the kind asked for) → [{ item, mark }]
export function lookUp(q, kind = 'all') {
  const c = coords(q); if (c) return [{ item: here(c), mark: null }];
  const want = (i) => kind === 'all' || i.kind === kind || (kind === 'wild' && i.kind === 'storm');
  if (!q.trim()) return kind === 'all' ? [] : [...items(), ...storms()].filter(want).map((item) => ({ item, mark: null }));
  index ||= build(items());
  return find([...index, ...build(storms())], q, { most: 200 }).filter((r) => want(r.item)).slice(0, 40);
}
// an item by its id, for the ones kept from last time
export function itemOf(id) {
  if (id?.startsWith('at:spot:')) { const [la, lo] = id.split(':').slice(2).map(Number); return here({ lat: la, lon: lo }); }
  return items().find((i) => i.id === id) || storms().find((i) => i.id === id) || null;
}
export const anywhere = (rnd = Math.random) => { const L = items().filter((i) => i.kind === 'city' || i.kind === 'wild' || i.kind === 'sight'); return L[Math.floor(rnd() * L.length)]; };
export const dots = () => items().filter((i) => i.lat != null && !i.opt && ['city', 'sight', 'wild'].includes(i.kind));
