// THE PEOPLE ON YOUR PHONE AND THE STORY IN EACH CITY. All original characters. Contacts hand out the
// everyday jobs; each city has story missions told in comic panels before and after. A mission's steps name
// what kind of place each stop should be (matched against the real shops' OSM classes) and how far from the
// last stop; the actual places are picked from the real city when the mission starts.

export const CONTACTS = {
  rosa: { name: 'Rosa · Cab Dispatch', face: '🚕', tone: '#ffd23f', brief: (j) => `Fare waiting, kid. Pick 'em up, get 'em to ${j.steps.at(-1).place.name}. Fast and smooth, they tip.` },
  pip: { name: 'Pip · Parcel Pals', face: '📦', tone: '#3fd2c7', brief: (j) => `Parcel at ${j.steps[0].place.name} for ${j.steps.at(-1).place.name}. It's fragile! Every bump comes off your pay.` },
  kiko: { name: 'Kiko · Zip Couriers', face: '🛵', tone: '#ff4fa3', brief: () => `Three drops, one clock. Two wheels only. Don't stop for selfies.` },
  fixer: { name: 'The Fixer', face: '🎭', tone: '#e8343f', brief: (j) => `A crew comes out of ${j.steps[0].place.name}. The police will be on you the second they're in. Lose them before the drop.` },
};

// cities with story missions: centre and radius (km)
const CITIES = { nyc: [40.75, -73.98, 30], tokyo: [35.68, 139.72, 35], london: [51.51, -0.12, 30], paris: [48.857, 2.35, 25] };
export function cityAt(lat, lon) {
  for (const [id, [a, b, r]] of Object.entries(CITIES)) {
    const dy = (lat - a) * 111, dx = (lon - b) * 111 * Math.cos((a * Math.PI) / 180);
    if (Math.hypot(dx, dy) < r) return id;
  }
  return null;
}

const P = (who, face, tone, line, sfx) => ({ who, face, tone, line, sfx });

export const STORY = [
  {
    id: 'nyc-1', city: 'nyc', kind: 'taxi', contact: 'rosa', title: 'Night Shift', pay: 650,
    job: { time: 260 },
    steps: [{ type: 'pickup', n: 1, heat: 2, min: 150, max: 600 }, { type: 'drop', clean: true, min: 900, max: 2000 }],
    intro: [
      P('Rosa', '🚕', '#ffd23f', 'Slow night. One fare on the board, a guy in a silver jacket. Says he pays triple.'),
      P('Rosa', '🚕', '#ffd23f', 'Triple means trouble. You want it or not?'),
      P('You', '😏', '#9ad1ff', 'Triple. Obviously.', 'VROOM'),
    ],
    outro: [
      P('Silver Jacket', '🕶', '#c0c8d8', 'You drive like the city owes you money. Here. Keep the change.', 'KA-CHING'),
      P('Rosa', '🚕', '#ffd23f', 'Half of Midtown saw that chase on their phones. You are famous, kid. Try being less famous.'),
    ],
  },
  {
    id: 'tokyo-1', city: 'tokyo', kind: 'courier', contact: 'kiko', title: 'Last Train Parcels', pay: 520,
    job: { time: 200, bike: true },
    steps: [{ type: 'deliver', min: 200, max: 700 }, { type: 'deliver', min: 250, max: 700 }, { type: 'deliver', min: 250, max: 700 }],
    intro: [
      P('Kiko', '🛵', '#ff4fa3', 'The last train leaves in a few minutes and three shops still haven\'t had their stock!'),
      P('Kiko', '🛵', '#ff4fa3', 'You, moped, now. Left side of the road, remember!', 'BRRRT'),
    ],
    outro: [
      P('Kiko', '🛵', '#ff4fa3', 'All three before the train! The konbini owner gave me onigiri. I ate yours. Sorry.', 'NOM'),
    ],
  },
  {
    id: 'london-1', city: 'london', kind: 'getaway', contact: 'fixer', title: 'The Fog Job', pay: 1400,
    job: {},
    steps: [{ type: 'pickup', n: 2, heat: 3, cls: /bank|jewel|money|shop/, min: 150, max: 800 }, { type: 'drop', clean: true, min: 1300, max: 2400 }],
    intro: [
      P('The Fixer', '🎭', '#e8343f', 'Two of mine are coming out of a building in Covent Garden in a hurry. Don\'t ask which.'),
      P('The Fixer', '🎭', '#e8343f', 'Three stars of police the moment the doors shut. Lose them, then the drop.', 'WEE-OO'),
    ],
    outro: [
      P('Crew', '🧢', '#7fe0a0', 'Mate. MATE. That was mental.'),
      P('The Fixer', '🎭', '#e8343f', 'Clean. Your cut is in the account. I\'ll call you.', '£££'),
    ],
  },
  {
    id: 'paris-1', city: 'paris', kind: 'delivery', contact: 'pip', title: 'Pâtisserie Run', pay: 480,
    job: { fragile: true, time: 240 },
    steps: [{ type: 'collect', cls: /bakery|cafe|restaurant|shop/, min: 100, max: 700 }, { type: 'deliver', cls: /cafe|restaurant|bar/, min: 600, max: 1500 }],
    intro: [
      P('Pip', '📦', '#3fd2c7', 'A wedding cake. Four tiers. Across Paris. On cobbles.'),
      P('Pip', '📦', '#3fd2c7', 'Every bump costs us. Every crash costs us everything. Bonne chance!', 'GULP'),
    ],
    outro: [
      P('Chef', '👩‍🍳', '#ffb070', 'Parfait! Not one crumb out of place. Who taught you to drive like this?'),
      P('Pip', '📦', '#3fd2c7', 'Nobody. That\'s the scary part.'),
    ],
  },
];
