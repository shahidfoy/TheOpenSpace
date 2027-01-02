// THE EXTRACTION MISSIONS. The board (ui/mission), the terminal on Eden and the rules (sim/mission) all read this list:
// a new mission is a new entry and, once it can be played, a map. It pulls in nothing heavy; the map of a mission comes
// down with it (load).
//
// drive: may you have your own vehicle down there (why: what the board says if not) · boss, foes: who is there (data/ryfts.js) ·
// god: a hunt for one of the great ones · unlocks: what to look for there · at: the line under its name as it begins
// status: 'live', or 'planned': the board shows it and what it will be, and launches nothing
export const DIFFICULTY = [
  { id: 'recon', name: 'Recon', text: 'Fewer of them, softer blows.', hp: 0.75, dmg: 0.65, press: 0.7, loot: 0.85 },
  { id: 'standard', name: 'Standard', text: 'As the breach is.', hp: 1, dmg: 1, press: 1, loot: 1 },
  { id: 'fracture', name: 'Fracture', text: 'Harder, faster, and better paid.', hp: 1.45, dmg: 1.45, press: 1.35, loot: 1.5 },
];

export const MISSIONS = [
  {
    id: 'shibuya-breach', name: 'Shibuya: Temporal Breach', short: 'TEMPORAL BREACH', place: 'Shibuya, Tokyo', status: 'live', threat: 3, players: [1, 4], best: '1 to 4', minutes: '10 to 15',
    lat: 35.6595, lon: 139.7005, hour: 18.35,
    text: 'At 18:21 the clocks over the Scramble stopped, and so did everyone under them. Something is coming through the gap. Find the three echoes that hold it open, take the crossing back, and get out with what you can carry.',
    steps: ['Find three echo keys in the streets round the crossing', 'Bring down the Ravager on the Scramble', 'Set three anchors and hold them', 'Leave, or wake what is behind the tear', 'Call the skiff and hold out until it lands'],
    at: 'Shibuya · 18:21', drive: true, boss: 'riftborn', foes: ['shadling', 'ticker', 'chochin', 'stalker', 'wisp', 'mimic', 'ravager'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['w-hour', 'a-crown', 'b-long', 'p-wind', 'v-breach', 'a-halo'],
    load: () => import('./missions/shibuya.js').then((m) => m.MAP),
  },
  {
    id: 'dotonbori-undertow', name: 'Dotonbori: Undertow', short: 'UNDERTOW', place: 'Dotonbori, Osaka', status: 'live', threat: 3, players: [1, 4], best: '1 to 4', minutes: '12 to 18',
    lat: 34.6687, lon: 135.501, hour: 20.6,
    text: 'The canal runs the wrong way, and something is swimming up it. The signs are still on, and nobody is looking at them. Hold the bridge until it has to come up for air.',
    steps: ['Find three echo keys on both banks', 'Hold the canal bridge against three waves', 'Bring down the Harrier over Midosuji', 'Leave, or call up what is in the water', 'Call the skiff and hold out until it lands'],
    at: 'Dotonbori · 20:36', drive: false, why: 'Arcades and crowds: no room for a car', boss: 'tidemaw', foes: ['shadling', 'ticker', 'kasa', 'chochin', 'stalker', 'wisp', 'mimic', 'harrier'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['s-tide', 'v-tide', 'w-tide', 'g-stutter', 's-pend', 'b-hook'],
    load: () => import('./missions/dotonbori.js').then((m) => m.MAP),
  },
  {
    id: 'midtown-standstill', name: 'Midtown: Standstill', short: 'STANDSTILL', place: 'Times Square, New York', status: 'live', threat: 4, players: [1, 4], best: '1 to 4', minutes: '14 to 20',
    lat: 40.758, lon: -73.9855, hour: 19.2,
    text: 'Forty blocks caught in one red light. The rifts open for seconds at a time, a street apart, and the only engine still running is yours.',
    steps: ['Get through seven rifts before they close', 'Bring down the Ravager on Times Square', 'Set three anchors and hold them', 'Leave, or wake what made the jam', 'Call the skiff and hold out until it lands'],
    at: 'Times Square · 19:12', drive: true, boss: 'gridlock', foes: ['shadling', 'courser', 'ticker', 'stalker', 'bastion', 'moth', 'mimic', 'ravager'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['r-signal', 'v-stand', 'w-signal', 'p-plough', 'p-hide', 'g-toll'],
    load: () => import('./missions/midtown.js').then((m) => m.MAP),
  },
  {
    id: 'marunouchi-express', name: 'Tokyo Station: Last Express', short: 'LAST EXPRESS', place: 'Marunouchi, Tokyo', status: 'live', threat: 4, players: [1, 4], best: '2 to 4', minutes: '15 to 22',
    lat: 35.6813, lon: 139.764, hour: 21.4,
    text: 'The last train left an hour before it arrived, and it has been going round the block ever since. Chase it through the rifts, hold the square before the station, and stop it there for good.',
    steps: ['Chase it through ten rifts, by car if you can', 'Hold the station square against three waves', 'Bring down the Nameless', 'Leave, or wait for the Conductor', 'Call the skiff and hold out until it lands'],
    at: 'Tokyo Station · 21:24', drive: true, boss: 'conductor', foes: ['courser', 'shadling', 'ticker', 'weaver', 'bastion', 'stalker', 'mimic', 'ronin'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['p-express', 's-last', 'p-hour', 'p-choir', 'r-needle', 'v-sunrise'],
    load: () => import('./missions/marunouchi.js').then((m) => m.MAP),
  },
  // ---- the same streets on another night: other company, another way round
  {
    id: 'shibuya-parade', name: 'Shibuya: Night Parade', short: 'NIGHT PARADE', place: 'Shibuya, Tokyo', status: 'live', threat: 4, players: [1, 4], best: '2 to 4', minutes: '14 to 20',
    lat: 35.6595, lon: 139.7005, hour: 23.6,
    text: 'The old stories say to stay indoors on a night like this. Lanterns are coming down every street to the crossing, and nobody is carrying them. If your ears begin to ring, look up.',
    steps: ['Hold the Scramble while the parade comes through', 'Put out three lanterns in the streets round it', 'Bring down Nine Tails before the 109', 'Leave, or wake everybody who was left behind', 'Call the skiff and hold out until it lands'],
    at: 'Shibuya · 23:36', drive: true, boss: 'gasha', foes: ['chochin', 'kasa', 'tengu', 'weaver', 'mimic', 'kitsune'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['w-grave', 'a-lanterns', 'f-tails', 'v-breach', 'b-long', 's-pend'],
    load: () => import('./missions/shibuyaParade.js').then((m) => m.MAP),
  },
  {
    id: 'asakusa-folds', name: 'Asakusa: A Thousand Folds', short: 'A THOUSAND FOLDS', place: 'Asakusa, Tokyo', status: 'live', threat: 4, players: [1, 4], best: '1 to 4', minutes: '14 to 20',
    lat: 35.714, lon: 139.7967, hour: 18.1,
    text: 'Somebody wished for something and folded a thousand cranes for it. The wish did not come. What came instead has been folding ever since, and it has started on the temple.',
    steps: ['Undo three folds round the temple', 'Bring down the Nameless at the east gate', 'Set three anchors and hold them', 'Leave, or ask the Empress to stop', 'Call the skiff and hold out until it lands'],
    at: 'Asakusa · 18:06', drive: false, why: 'Nobody drives through a temple', boss: 'empress', foes: ['kasa', 'chochin', 'ticker', 'moth', 'weaver', 'mimic', 'ronin'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['w-fold', 'v-crane', 'a-folds', 'f-wings', 'p-choir', 'a-halo'],
    load: () => import('./missions/asakusaFolds.js').then((m) => m.MAP),
  },
  {
    id: 'westminster-glass', name: 'Westminster: The First Hour', short: 'THE FIRST HOUR', place: 'Westminster, London', status: 'live', threat: 5, players: [1, 4], best: '2 to 4', minutes: '15 to 22',
    lat: 51.5005, lon: -0.1262, hour: 4.8,
    text: 'Before the masks and the machines there was only black glass. It came through first, it was quicker than anything since, and we thought we had broken all of it.',
    steps: ['Take three splinters back from the glass', 'Set three anchors on Parliament Square', 'Bring down the Glass Colossus under Big Ben', 'Leave, or wake the first of them', 'Call the skiff and hold out until it lands'],
    at: 'Westminster · 04:48', drive: false, why: 'Engines stop where it has been', boss: 'firstborn', foes: ['shade', 'ticker', 'reaper', 'wisp', 'mimic', 'colossus'],
    rewards: ['fragment', 'crystal', 'filament', 'plate', 'heart', 'hourglass'], unlocks: ['w-glass', 'v-glass', 'w-ash', 'g-stutter', 'p-hour', 'b-hook'],
    load: () => import('./missions/westminsterGlass.js').then((m) => m.MAP),
  },
  // ---- the gods. Nothing is locked: but they are for those who have been down there before, or who bring friends
  {
    id: 'westminster-chronarch', name: 'Westminster: The Last Stroke', short: 'THE LAST STROKE', place: 'Westminster, London', status: 'live', god: true, threat: 5, players: [1, 4], best: '2 to 4', minutes: '18 to 25',
    lat: 51.5005, lon: -0.1262, hour: 23.2,
    text: 'The great clock struck thirteen, and then it was eaten. What ate it is standing under the tower, and it is still hungry.',
    steps: ['Take back the three hours it dropped', 'Bring down the Ravager on Parliament Square', 'Break the wards of the Chronarch, and then the Chronarch', 'Open its reliquary', 'Call the skiff and hold out until it lands'],
    at: 'Westminster · 23:12', drive: false, why: 'Engines stop where it has been', boss: 'chronarch', foes: ['shadling', 'ticker', 'shade', 'stalker', 'reaper', 'wisp', 'bastion', 'ravager'],
    rewards: ['crystal', 'filament', 'plate', 'heart', 'hourglass', 'sigil'], unlocks: ['b-hour', 'a-hours', 'w-dial', 'w-abyss', 'p-hour', 'w-solar'],
    load: () => import('./missions/westminster.js').then((m) => m.MAP),
  },
  {
    id: 'asakusa-orochi', name: 'Asakusa: Eight Heads', short: 'EIGHT HEADS', place: 'Asakusa, Tokyo', status: 'live', god: true, threat: 5, players: [1, 4], best: '2 to 4', minutes: '18 to 25',
    lat: 35.714, lon: 139.7967, hour: 22.3,
    text: 'They buried it under the temple, folded small. Somebody has been unfolding it. Four waves, two hunters, and then the ground behind the hall opens.',
    steps: ['Hold the temple grounds against four waves', 'Bring down the Ravager and the Harrier', 'Break the wards of Orochi, and then Orochi', 'Open its reliquary', 'Call the skiff and hold out until it lands'],
    at: 'Asakusa · 22:18', drive: false, why: 'Nobody drives through a temple', boss: 'orochi', foes: ['shadling', 'ticker', 'kasa', 'tengu', 'stalker', 'weaver', 'wisp', 'bastion', 'ravager', 'harrier'],
    rewards: ['crystal', 'filament', 'plate', 'heart', 'hourglass', 'sigil'], unlocks: ['b-fang', 'p-hydra', 'a-coil', 'v-scale', 'w-abyss', 'p-choir'],
    load: () => import('./missions/asakusa.js').then((m) => m.MAP),
  },
  {
    id: 'paris-seraph', name: 'Paris: The Unmade Sun', short: 'THE UNMADE SUN', place: 'Champ de Mars, Paris', status: 'live', god: true, threat: 6, players: [1, 4], best: '3 to 4', minutes: '20 to 30',
    lat: 48.857, lon: 2.2962, hour: 21.9,
    text: 'It was to have been a star. It hangs over the lawns now and will not rise. Nothing harder than this has come through yet.',
    steps: ['Get through eight rifts round the lawns', 'Set three anchors under it', 'Break the wards of Seraph Zero, and then Seraph Zero', 'Open its reliquary', 'Call the skiff and hold out until it lands'],
    at: 'Champ de Mars · 21:54', drive: true, boss: 'seraph', foes: ['shadling', 'courser', 'ticker', 'wisp', 'moth', 'weaver', 'bastion'],
    rewards: ['crystal', 'filament', 'plate', 'heart', 'hourglass', 'sigil'], unlocks: ['r-dawn', 'g-halo', 'a-wings', 'v-sun', 'w-zero', 'w-abyss'],
    load: () => import('./missions/champ.js').then((m) => m.MAP),
  },
];
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const DIFF = Object.fromEntries(DIFFICULTY.map((d) => [d.id, d]));
export const PROTOCOL = 5; // (both ends of a co-op game must speak the same: raise it whenever a message changes)
