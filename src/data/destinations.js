import { ACTIVITIES, activityReady } from './activities.js';
import { PLACES } from '../render/earthView.js';

// WHERE EDEN CAN SEND YOU: the destinations on the bridge's navigation table. Each one is a place, with how you
// get there: its launch `options`, each one a real way into the game:
//   act   an Earth drop activity (activities.js): walk, drive, fly... at a real place
//   place an Earth drop flying in over a real place (earthView PLACES)
//   spot  an Earth drop at any place at all, made up by the table's search (navIndex.js): it carries its own `drop`
//   sim   a simulated area aboard Eden (the holo-sim, or the city it has simulated)
//   base  the outpost you built on another world (state.bases): a neural uplink to it
// `modes` lists the game modes (gameModes.js) each option suits. A destination with no options, or with
// status 'planned', is on the table to show where Eden is heading and can't be launched.
// To add a destination: add an entry here (and its picture in ui/navPics.js).

const act = (id, modes, label) => ({ kind: 'act', id, modes, label });
const place = (id, modes, label) => ({ kind: 'place', id, modes, label });

export const DESTINATIONS = [
  {
    id: 'shibuya', world: 'earth', name: 'Shibuya', region: 'Tokyo, Japan', kicker: 'EARTH · PRIMARY',
    headline: 'Drop to Earth', tagline: 'Walk the streets of Shibuya',
    desc: 'The Scramble and the streets around it, rebuilt from the Japanese government\'s PLATEAU city survey: real buildings, signs and screens, trains, traffic and crowds, live weather and the real time of day.',
    tags: ['Open World', 'No Combat', 'Explore'], status: 'live', lat: 35.6595, lon: 139.7005, art: 'shibuya',
    options: [
      act('tokyo-walk', ['open', 'story', 'creative'], 'On foot · Shibuya Scramble'),
      act('tokyo-moto', ['open'], 'Motorbike · Shinjuku'),
      place('tokyo', ['open', 'creative'], 'Fly in over Tokyo'),
    ],
  },
  {
    id: 'nyc', world: 'earth', name: 'New York', region: 'Manhattan, USA', kicker: 'EARTH',
    headline: 'Drop to Earth', tagline: 'Manhattan from the street up',
    desc: 'Real OpenStreetMap buildings across Manhattan: West Village walk-ups and fire escapes, yellow cabs in Midtown, the skyline from 400 m.',
    tags: ['Open World', 'Drive', 'Fly'], status: 'live', lat: 40.7347, lon: -74.003, art: 'nyc',
    options: [
      act('nyc-walk', ['open', 'story', 'creative'], 'On foot · West Village'),
      act('nyc-drive', ['open', 'story'], 'Yellow cab · Midtown'),
      act('nyc-fly', ['open', 'creative'], 'Fly Manhattan at 400 m'),
    ],
  },
  {
    id: 'singapore', world: 'earth', name: 'Singapore', region: 'Marina Bay', kicker: 'EARTH',
    headline: 'Drop to Earth', tagline: 'Singapore, round Marina Bay',
    desc: 'The real city: step out at Merlion Park and walk the bay, drive the streets behind it, or come down on it from the air or from orbit. Real buildings, live weather and the real time of day. (Eden\'s own simulation of the bay is in the Holo-Sim.)',
    tags: ['Open World', 'Drive', 'Fly'], status: 'live', lat: 1.2868, lon: 103.8545, art: 'singapore',
    options: [
      act('sg-walk', ['open', 'story', 'creative'], 'On foot · Merlion Park'),
      act('sg-flyer', ['open', 'creative'], 'Ride the Singapore Flyer'),
      act('sg-gardens', ['open', 'creative'], 'On foot · Gardens by the Bay'),
      act('sg-drive', ['open', 'creative'], 'By car · Marina Bay'),
      place('singapore', ['open', 'creative'], 'Fly in over the city'),
      act('entry', ['open', 'creative'], 'Orbital entry from 100 km'),
    ],
  },
  {
    id: 'earth', world: 'earth', name: 'Earth · Anywhere', region: 'Every other drop', kicker: 'EARTH',
    headline: 'Anywhere on Earth', tagline: 'Paris, London, the Alps, Rio and more',
    desc: 'Every other Earth drop: walks through Paris and London, flights down the Alps and the Grand Canyon, a street race in Monaco, the Golden Gate by bike and a hang-glide off Rio.',
    tags: ['Open World', 'Fly', 'Drive'], status: 'live', lat: 20, lon: 10, art: 'earth', more: true,
    options: [
      ...ACTIVITIES.filter((a) => activityReady(a) && !['tokyo-walk', 'tokyo-moto', 'nyc-walk', 'nyc-drive', 'nyc-fly', 'sg-walk', 'sg-flyer', 'sg-gardens', 'sg-drive', 'entry'].includes(a.id))
        .map((a) => act(a.id, a.mode === 'walk' ? ['open', 'story', 'creative'] : ['open', 'creative'])),
      ...PLACES.filter((p) => !['tokyo', 'singapore'].includes(p.id)).map((p) => place(p.id, ['open', 'creative'], `Fly in · ${p.name}`)),
    ],
  },
  {
    id: 'holo', world: 'eden', name: 'Holo-Sim', region: 'Aboard Eden', kicker: 'EDEN · TRAINING',
    headline: 'Holo-Sim', tagline: 'Train, spar and run the course',
    desc: 'Eden\'s holographic deck: a parkour course, the practice range, sparring bots, the mech yard with holo enemy waves, and a half-scale Marina Bay to climb about in and swim.',
    tags: ['Combat', 'Parkour', 'Mech'], status: 'live', art: 'holo',
    options: [
      { kind: 'sim', id: 'sim', modes: ['open', 'creative'], label: 'Practice range & parkour' },
      { kind: 'sim', id: 'sg', modes: ['open', 'creative'], label: 'Simulated Marina Bay · climb and swim' },
      { kind: 'sim', id: 'track', modes: ['open', 'creative'], label: 'Proving ground · test drive your vehicles' },
      { kind: 'sim', id: 'waves', modes: ['survival', 'open'], label: 'Mech yard · survive the waves' },
    ],
  },
  {
    id: 'moon', world: 'moon', name: 'Lunar Research Base', region: 'The Moon', kicker: 'MOON',
    headline: 'Lunar Base', tagline: 'Regolith, craters and the arena',
    desc: 'Your outpost on the Moon, at its real place in its real orbit. Land your mech, mine, and fight the arena\'s waves in one-sixth gravity.',
    tags: ['Mech', 'Survival', 'Mining'], status: 'base', body: 'moon', art: 'moon',
    needs: 'Build an outpost first: send a Seed Ship to the Moon from Fleet.',
    options: [{ kind: 'base', id: 'moon', modes: ['open', 'survival'], label: 'Neural uplink to the base' }],
  },
  {
    id: 'mars', world: 'mars', name: 'Mars Exploration Zone', region: 'Mars', kicker: 'MARS',
    headline: 'Mars', tagline: 'The red planet, for real',
    desc: 'Your outpost on Mars, wherever Mars really is right now. Real travel times: light takes minutes to get there.',
    tags: ['Explore', 'Mining', 'Mech'], status: 'base', body: 'mars', art: 'mars',
    needs: 'Build an outpost first: send a Seed Ship to Mars from Fleet.',
    options: [{ kind: 'base', id: 'mars', modes: ['open', 'survival'], label: 'Neural uplink to the base' }],
  },
  {
    id: 'alien', world: 'alien', name: 'Alien Worlds', region: 'Procedural', kicker: 'UNCHARTED',
    headline: 'Alien Worlds', tagline: 'Planets no one has mapped',
    desc: 'Procedurally generated worlds beyond the solar system, each with its own flora to bring back to the Garden. In development: not playable yet.',
    tags: ['Explore', 'Flora', 'Discover'], status: 'planned', art: 'alien', options: [],
  },
  {
    id: 'deep', world: 'deep', name: 'Deep Space', region: 'Unknown regions', kicker: 'UNCHARTED',
    headline: 'Deep Space', tagline: 'Signals from the dark',
    desc: 'Derelicts, anomalies and whatever is sending the signal Eden\'s scanners keep catching. In development: not playable yet.',
    tags: ['Explore', 'Mystery'], status: 'planned', art: 'deep', options: [],
  },
];
export const DEST = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d]));

// a launch option's name for the list (an activity's or place's own name when the option doesn't give one)
export function optionLabel(o) {
  if (o.label) return o.label;
  if (o.kind === 'act') { const a = ACTIVITIES.find((x) => x.id === o.id); return a ? `${a.name} · ${a.sub}` : o.id; }
  if (o.kind === 'place') return PLACES.find((x) => x.id === o.id)?.name || o.id;
  return o.id;
}

// can this destination be launched right now? → { ok, why }
export function destReady(d, state) {
  if (d.status === 'planned' || !d.options.length) return { ok: false, why: 'In development · not playable yet' };
  if (d.status === 'base' && !state.bases?.[d.body]) return { ok: false, why: d.needs };
  if (d.world === 'earth' && d.options.some((o) => o.kind === 'act' || o.kind === 'place' || o.kind === 'spot') && !d.options.some((o) => o.kind === 'sim')
    && (state.presence !== 'earth' || state.aboard)) return { ok: false, why: 'Earth drops work while Eden holds over Earth' };
  return { ok: true };
}
