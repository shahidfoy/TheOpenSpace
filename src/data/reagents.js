// THE CHEMISTRY BENCH in Eden's lab: six reagents, and what comes of any two of them poured together. The first time you
// make a mixture it is written up, which earns a little research data (sim/eden.js mix).
export const REAGENTS = {
  lumen: { name: 'Lumen extract', color: '#4ff0ff' }, sakura: { name: 'Sakura resin', color: '#ff8fc4' }, rust: { name: 'Martian oxide', color: '#ff6a3c' },
  helium: { name: 'Lunar brine', color: '#e8e2b0' }, void: { name: 'Void tincture', color: '#8a5cff' }, moss: { name: 'Moss culture', color: '#6be070' },
};
const M = (name, color, text) => ({ name, color, text });
const MIXES = {
  'lumen+sakura': M('Dawnwater', '#ffb3e6', 'Glows pink for an hour, then goes out all at once.'),
  'lumen+rust': M('Forge Light', '#ffb04a', 'Bright enough to read by. Warm enough to regret holding.'),
  'helium+lumen': M('Moonmilk', '#dffcff', 'It pours upward if you are not looking at it.'),
  'lumen+void': M('Starfield Suspension', '#6a7dff', 'The specks in it never settle. The lab has counted: always 88.'),
  'lumen+moss': M('Firefly Broth', '#c6ff5a', 'The Garden\'s fireflies come to the window for this one.'),
  'rust+sakura': M('Temple Lacquer', '#d8344a', 'Dries like glass, and smells of cedar.'),
  'helium+sakura': M('Petal Frost', '#ffe0f0', 'Grows a flower of ice on whatever it touches.'),
  'sakura+void': M('Midnight Blossom', '#b03cd0', 'Smells different to everybody who tries it.'),
  'moss+sakura': M('Spring Tonic', '#a8e88a', 'One drop, and the seedlings lean towards you.'),
  'helium+rust': M('Copper Rain', '#e09a62', 'It drums on the flask from the inside.'),
  'rust+void': M('Ember Ink', '#ff3c6e', 'Writing in it can only be read in the dark.'),
  'moss+rust': M('Terraform Slurry', '#a08a3c', 'Ugly, and exactly what Mars needs.'),
  'helium+void': M('Quiet Water', '#9fb0ff', 'Swallows any sound made near it.'),
  'helium+moss': M('Tidepool', '#5fe0c0', 'Rises and falls twice a day, though there is no sea out here.'),
  'moss+void': M('Nightshade Sap', '#4a8f7a', 'Something in it is growing. Slowly, and politely.'),
};
export const mixKey = (a, b) => [a, b].sort().join('+');
export const mixture = (a, b) => (a === b ? null : MIXES[mixKey(a, b)] || null);
export const MIX_COUNT = Object.keys(MIXES).length, MIX_RD = 4;
