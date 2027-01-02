// EARTH DROP: what the ship's drop console offers. Destinations drop you over a real place; activities drop
// you into something to do there. `alt` is height above the ground (m); `heading` degrees from north.
// `mode` names the controller the activity needs; activities whose mode isn't built yet are listed as
// coming soon so the menu shows where the game is heading.

export const READY_MODES = new Set(['fly', 'orbit', 'walk', 'drive', 'race', 'bike', 'glide', 'plane']);

export const ACTIVITIES = [
  { id: 'entry', name: 'Orbital entry', sub: 'from 100 km · hypersonic glide, re-entry debris', mode: 'orbit', icon: '☄', lat: 1.2903, lon: 103.8519, alt: 100000, heading: 60 },
  { id: 'nyc-fly', name: 'Fly Manhattan', sub: 'low over Midtown at 400 m · real buildings', mode: 'fly', icon: '✈', lat: 40.7, lon: -74.02, alt: 400, heading: 25 },
  { id: 'alps-fly', name: 'Alpine flight', sub: 'down the Matterhorn valleys', mode: 'fly', icon: '✈', lat: 46.02, lon: 7.75, alt: 900, heading: 230 },
  { id: 'alps-plane', name: 'Light aircraft · Alps', sub: 'throttle, stall, real peaks', mode: 'plane', icon: '🛩', lat: 46.0, lon: 7.7, alt: 700, heading: 200 },
  { id: 'tokyo-moto', name: 'Motorbike · Tokyo', sub: 'lean through Shinjuku', mode: 'bike', car: 'motorbike', icon: '🏍', lat: 35.6938, lon: 139.7034, heading: 90 },
  { id: 'canyon-fly', name: 'Grand Canyon run', sub: 'below the rim', mode: 'fly', icon: '✈', lat: 36.08, lon: -112.2, alt: 300, heading: 90 },
  { id: 'tokyo-walk', name: 'Walk Shibuya', sub: 'on foot through Tokyo', mode: 'walk', icon: '🚶', lat: 35.6595, lon: 139.7005, heading: 0 },
  { id: 'paris-walk', name: 'Walk Paris', sub: 'Le Marais, a café terrace under lanterns', mode: 'walk', icon: '🥐', lat: 48.8573, lon: 2.3555, heading: 90 },
  { id: 'london-walk', name: 'Walk London', sub: 'Covent Garden, market barrows and lantern light', mode: 'walk', icon: '☂', lat: 51.5122, lon: -0.1235, heading: 0 },
  { id: 'sg-walk', name: 'Walk Singapore', sub: 'Merlion Park, the promenade round Marina Bay', mode: 'walk', icon: '🦁', lat: 1.2868, lon: 103.8545, heading: 120 },
  { id: 'sg-flyer', name: 'Ride the Singapore Flyer', sub: 'once round in a glass capsule, 165 m over Marina Bay', mode: 'walk', icon: '🎡', lat: 1.289896, lon: 103.863247, heading: 205 },
  { id: 'sg-gardens', name: 'Gardens by the Bay', sub: 'the Supertrees, the Skyway and two glass domes', mode: 'walk', icon: '🌳', lat: 1.28155, lon: 103.8642, heading: 320 },
  { id: 'sg-drive', name: 'Drive Singapore', sub: 'round Marina Bay and the city streets', mode: 'drive', car: 'sports', icon: '🚗', lat: 1.2903, lon: 103.8519, heading: 160 },
  { id: 'nyc-walk', name: 'Walk New York', sub: 'West Village walk-ups and fire escapes', mode: 'walk', icon: '🗽', lat: 40.734522, lon: -74.003103, heading: 348 },
  { id: 'nyc-drive', name: 'Drive New York', sub: 'a yellow cab on real Manhattan streets', mode: 'drive', car: 'taxi', icon: '🚗', lat: 40.758, lon: -73.9855, heading: 30 },
  { id: 'monaco-race', name: 'Street race · Monaco', sub: 'gates along the real streets', mode: 'race', car: 'sports', icon: '🏁', lat: 43.7347, lon: 7.4206, heading: 50 },
  { id: 'sf-bike', name: 'Bike the Golden Gate', sub: 'across the bridge to the headlands', mode: 'bike', car: 'bicycle', icon: '🚲', lat: 37.8077, lon: -122.4752, heading: 0 },
  { id: 'zermatt-ski', name: 'Ski Zermatt', sub: 'real pistes under the Matterhorn', mode: 'ski', icon: '⛷', lat: 45.9384, lon: 7.7278, heading: 0 },
  { id: 'whistler-board', name: 'Snowboard Whistler', sub: 'Peak to Creek', mode: 'snowboard', icon: '🏂', lat: 50.0592, lon: -122.9486, heading: 300 },
  { id: 'rio-glide', name: 'Hang-glide Rio', sub: 'off Pedra Bonita to the beach', mode: 'glide', alt: 60, icon: '🪂', lat: -22.9877, lon: -43.2795, heading: 160 },
];

export const activityReady = (a) => READY_MODES.has(a.mode);
