// THE JR STATION AT SHIBUYA, floor by floor, in the surveyed square's metres (x east, z south of its anchor). Where things
// are comes from the station as it stands during its rebuilding: the lines of the platforms from the tracks
// (OpenStreetMap, ODbL), and which gate each stair and lift goes to, and where, from the railway's own floor guide of
// November 2026 (its facts, not its drawing). The rooms the works have closed are closed here too.
//   1F  the Hachiko gate and the South gate, each a hall of its own, and a public way past both of them
//   2F  the two island platforms: 1 and 2 (the Yamanote line), 3 and 4 (Saikyo, Shonan-Shinjuku)
//   3F  the Central gate, with the public passage across the tracks to the Ginza line; the New South gate, far down the line
// Shared by the station's builder (render/osm/jr/) and its tests: plain data.

// the middle of each island from north to south, and how far from it the platform's edge is: [x, z, half], about 8 m apart
export const ISLES = {
  a: { from: 5, to: 246, tracks: ['1', '2'], line: [[66.35, 23.93, 3.21], [67.39, 31.86, 3.54], [68.43, 39.79, 3.86], [69.53, 47.71, 4.25], [70.99, 55.57, 4.71], [72.64, 63.4, 4.99], [74.27, 71.23, 5.27], [75.91, 79.06, 5.56], [78.11, 86.74, 5.57], [80.42, 94.4, 5.69], [82.73, 102.06, 5.81], [85.03, 109.72, 5.92], [87.67, 117.27, 5.9], [90.51, 124.75, 5.84], [93.41, 132.2, 5.84], [96.51, 139.57, 6.07], [99.61, 146.95, 6.29], [102.72, 154.32, 6.52], [105.84, 161.68, 6.72], [109.27, 168.91, 6.6], [112.69, 176.15, 6.47], [116.11, 183.38, 6.35], [119.53, 190.61, 6.23], [123.01, 197.81, 6.1], [126.56, 204.98, 6.02], [130.1, 212.15, 5.93], [133.65, 219.32, 5.84], [137.38, 226.4, 5.55], [141.21, 233.42, 5.14], [145.05, 240.44, 4.73], [148.89, 247.46, 4.32], [152.72, 254.48, 3.9], [156.55, 261.5, 3.49]] },
  b: { from: 7, to: 313, tracks: ['3', '4'], line: [[80.23, 20.17, 2.27], [81.8, 28.01, 2.87], [83.35, 35.86, 3.47], [84.98, 43.69, 3.99], [86.74, 51.49, 4.11], [88.46, 59.3, 4.19], [90.18, 67.12, 4.27], [92.26, 74.83, 4.36], [94.74, 82.43, 4.37], [97.22, 90.04, 4.38], [99.7, 97.64, 4.39], [102.52, 105.12, 4.76], [105.44, 112.57, 5.25], [108.36, 120.02, 5.73], [111.41, 127.41, 6.08], [114.62, 134.74, 6.25], [117.83, 142.07, 6.43], [121.04, 149.39, 6.6], [124.3, 156.7, 6.68], [127.61, 163.98, 6.57], [130.92, 171.27, 6.46], [134.23, 178.55, 6.36], [137.53, 185.84, 6.25], [140.84, 193.12, 6.14], [144.15, 200.4, 6.04], [147.5, 207.67, 5.89], [150.87, 214.92, 5.71], [154.24, 222.18, 5.54], [157.68, 229.4, 5.43], [161.16, 236.61, 5.37], [164.64, 243.81, 5.31], [168.12, 251.01, 5.26], [171.59, 258.22, 5.2], [175.13, 265.39, 5.14], [179.09, 272.34, 5.03], [183.08, 279.28, 5.08], [187.09, 286.2, 5.09], [191.1, 293.12, 5.1], [195.27, 299.95, 5.3], [199.5, 306.73, 5.58], [203.85, 313.45, 5.72]] },
};

// how high the floors are (1F lies on the ground)
export const LEVEL = { central: 29.8, south: 28.5 };
export const CEIL = { ground: 19.1, central: 33.2, south: 31.9 };

// THE STAIRS AND ESCALATORS between the platforms and the halls. at: metres along the island (from its line's first point)
// where they leave the platform, and where they reach the hall; lanes: [offset from the island's middle (+ east), half
// width, 'stair' or 'esc']
const S = 'stair', X = 'esc';
export const FLIGHTS = [
  { id: 'a-hachiko-n', isle: 'a', hall: 'hachiko', at: [35.5, 49.5], lanes: [[-0.9, 1.9, S]] },
  { id: 'a-hachiko-s', isle: 'a', hall: 'hachiko', at: [82, 67.5], lanes: [[-2.4, 1.6, S], [0.05, 0.55, X], [1.45, 0.55, X]] },
  { id: 'a-south', isle: 'a', hall: 'southgate', at: [128, 142.5], lanes: [[-0.9, 2.6, S]] },
  { id: 'a-central', isle: 'a', hall: 'central', at: [149, 134], lanes: [[-2.4, 1.3, S], [-0.2, 0.55, X], [1.2, 0.55, X]] },
  { id: 'a-newsouth-esc', isle: 'a', hall: 'newsouth', at: [219.5, 233], lanes: [[-1.1, 0.55, X], [0.3, 0.55, X]] },
  { id: 'a-newsouth', isle: 'a', hall: 'newsouth', at: [231, 244.5], lanes: [[-1.9, 0.95, S]] },
  { id: 'b-hachiko-n', isle: 'b', hall: 'hachiko', at: [31.5, 45.5], lanes: [[-0.9, 0.55, X], [0.5, 0.55, X]] },
  { id: 'b-hachiko-s', isle: 'b', hall: 'hachiko', at: [80, 66], lanes: [[1.05, 1.1, S], [-0.9, 0.55, X], [-2.3, 0.55, X]] },
  { id: 'b-central-n', isle: 'b', hall: 'central', at: [98.5, 111.8], lanes: [[1.2, 1.1, S], [-0.75, 0.55, X], [-2.15, 0.55, X]] },
  { id: 'b-south', isle: 'b', hall: 'southgate', at: [126, 140.5], lanes: [[1.2, 1.4, S], [-1.05, 0.55, X], [-2.45, 0.55, X]] },
  { id: 'b-central-s', isle: 'b', hall: 'central', at: [146.5, 131.5], lanes: [[1.1, 1.1, S], [-0.85, 0.55, X], [-2.25, 0.55, X]] },
  { id: 'b-newsouth-esc', isle: 'b', hall: 'newsouth', at: [216.5, 230], lanes: [[-0.5, 0.55, X], [0.9, 0.55, X]] },
  { id: 'b-newsouth', isle: 'b', hall: 'newsouth', at: [258.5, 245], lanes: [[0.8, 0.95, S]] },
];

// THE LIFTS, by the letters on the station's own signs: metres along the island and off its middle, the halls it serves, and on
// which side its doors are at each floor (+1 south, -1 north)
export const LIFTS = [
  { id: 'A', isle: 'b', s: 120.8, o: -0.6, doors: { southgate: 1, platform: 1, central: 1 } },
  { id: 'B', isle: 'a', s: 59.6, o: -1.2, doors: { hachiko: 1, platform: 1 } },
  { id: 'C', isle: 'b', s: 57.6, o: -0.6, doors: { hachiko: -1, platform: -1 } },
  { id: 'D', isle: 'b', s: 237.6, o: 0, doors: { platform: 1, newsouth: -1 } },
  { id: 'E', isle: 'a', s: 241.6, o: 1.7, doors: { platform: -1, newsouth: -1 } },
  { id: 'F', isle: 'a', s: 120.6, o: -1.6, doors: { southgate: 1, platform: -1, central: 1 } },
];

// what the rebuilding has fenced off on the platforms: [island, from, to, half width, offset]
export const WORKS = [['a', 18.5, 28, 1.6, 0], ['a', 47, 54.5, 1.5, 0], ['a', 92, 112.5, 2.6, 0], ['a', 156, 162, 1.7, 0], ['a', 165.5, 174, 2.4, 0], ['a', 186, 208, 1.1, 0], ['b', 162, 168.5, 1.8, 0], ['b', 188.5, 191, 1, 0]];

// THE HALLS: their outlines. level: 'ground', 'central' or 'south'; paid: past the gates
export const HALLS = [
  { id: 'hachiko', level: 'ground', paid: true, ring: [[70, 73.8], [73.1, 73], [74, 75], [79, 70], [77.8, 64.1], [79.5, 62.1], [76.3, 48.1], [81.2, 46.7], [83.2, 55.9], [91.5, 53.6], [94.2, 66], [95.3, 75.3], [97.6, 84.4], [90.2, 86.4], [80, 89.4], [72.7, 91.4], [72.9, 87]] },
  { id: 'hachikoWay', level: 'ground', ring: [[76.3, 48.1], [75.8, 46.4], [47, 50.6], [45.8, 41.7], [74.3, 38], [73, 27.8], [89.7, 26], [92.7, 36.8], [90.2, 42.9], [88.7, 48.6], [90.5, 49.8], [91.5, 53.6], [83.2, 55.9], [81.2, 46.7]] },
  { id: 'southgate', level: 'ground', paid: true, ring: [[103.4, 168.9], [100.7, 162.7], [106.1, 160.4], [109.1, 160.7], [101.8, 144], [96.9, 146.1], [93.7, 138.9], [102.3, 135.2], [104.7, 139.6], [106.2, 140.8], [122.5, 133.8], [125.6, 140.9], [119.7, 143.5], [124.1, 153.5], [127.7, 155.3], [128.8, 157.9], [122.8, 160.5]] },
  { id: 'southWay', level: 'ground', ring: [[106.2, 140.8], [104.7, 139.6], [102.3, 135.2], [100.4, 131.4], [95.2, 128.7], [91.3, 128.9], [87.1, 119.1], [83.4, 119.8], [47.4, 135.4], [44.6, 129], [69.9, 117.8], [90.5, 108.8], [93.6, 116], [95, 122.1], [99.5, 120.2], [101.4, 124.5], [109.5, 121], [105.4, 111.5], [99.9, 94.6], [106.3, 87.2], [112.8, 104.6], [116, 112.4], [119.3, 111.6], [122.2, 119.1], [117.9, 121.2], [118.3, 124.3], [122.5, 133.8]] },
  { id: 'central', level: 'central', paid: true, ring: [[96.2, 154.9], [92.3, 145.9], [90.6, 141.8], [95.2, 139.8], [97.1, 145.1], [108.2, 140.2], [104.1, 130.8], [113.1, 126.9], [104.2, 106.6], [107.6, 105.1], [109, 107.6], [112.5, 108.4], [116.4, 117.3], [118.4, 125.5], [122.7, 137.2], [120.3, 138.2], [120.6, 144.2]] },
  { id: 'passage', level: 'central', ring: [[107.6, 105.1], [104.2, 106.6], [102.2, 100], [98.2, 85.6], [76.3, 91], [76.3, 116.4], [70.9, 116.4], [70.9, 111.4], [71, 92.4], [67.4, 92.4], [66, 82.2], [103, 73.3], [117.5, 70.7], [135, 64.8], [138.2, 74.3], [120.7, 80.2], [110.5, 83.7], [109.6, 86], [113.4, 98], [121.6, 118.6], [118.2, 121.4], [116.4, 117.3], [112.5, 108.4], [109, 107.6]] },
  { id: 'newsouth', level: 'south', paid: true, ring: [[158.4, 258.3], [153.9, 258.6], [149, 256.6], [142.2, 242.6], [148.6, 239.6], [150.2, 240.6], [163, 234.1], [165.6, 233], [169.8, 242.9], [167.6, 248.6], [164, 253.7], [164.6, 255.9]] },
  { id: 'southBridge', level: 'south', ring: [[158.4, 258.3], [164.6, 255.9], [167.5, 254.6], [179.5, 249.9], [185, 260.6], [182.2, 262.2], [153.6, 272.6], [150.6, 265.4], [153.9, 258.6]] },
];

// THE TICKET GATES, each a line across the way: how many to a row
export const GATES = [
  { id: 'hachiko', level: 'ground', a: [83.2, 55.9], b: [91.5, 53.6], n: 7, jp: 'ハチ公改札', en: 'Hachiko Gate' },
  { id: 'hachikoExit', level: 'ground', a: [76.3, 48.1], b: [81.2, 46.7], n: 4, jp: '出口専用', en: 'Exit only' },
  { id: 'southgate', level: 'ground', a: [106.2, 140.8], b: [112.1, 138.27], n: 5, jp: '南改札', en: 'South Gate' },
  { id: 'southgateEast', level: 'ground', a: [115.3, 136.89], b: [122.5, 133.8], n: 6, jp: '南改札', en: 'South Gate' },
  { id: 'central', level: 'central', a: [112.5, 108.4], b: [116.4, 117.3], n: 7, jp: '中央改札', en: 'Central Gate' },
  { id: 'centralNorth', level: 'central', a: [104.2, 106.6], b: [107.6, 105.1], n: 3, jp: '中央改札', en: 'Central Gate' },
  { id: 'ginza', level: 'central', a: [129, 66.82], b: [132.2, 76.31], n: 7, jp: 'スクランブルスクエア方面改札', en: 'Ginza Line', line: '#f39700' },
  { id: 'newsouth', level: 'south', a: [158.4, 258.3], b: [164.6, 255.9], n: 5, jp: '新南改札', en: 'New South Gate' },
];

// THE WAYS OUT at street level, each an edge of a hall left open: out: which way it looks
export const MOUTHS = [
  { id: 'hachikoguchi', a: [47, 50.6], b: [45.8, 41.7], jp: 'ハチ公口', en: 'Hachiko Exit' },
  { id: 'miyamasuzakaguchi', a: [89.7, 26], b: [92.7, 36.8], jp: '宮益坂口', en: 'Miyamasuzaka Exit' },
  { id: 'nishiguchi', a: [47.4, 135.4], b: [44.6, 129], jp: '西口', en: 'West Exit' },
  { id: 'higashiguchi', a: [106.3, 87.2], b: [112.8, 104.6], jp: '東口', en: 'East Exit' },
];

// the stairs down from one hall: from (top) to (foot), half their width; to: the floor it comes down on (none: the street)
export const DOWN = [
  { id: 'west', hall: 'passage', to: 'f2', a: [70.9, 113.9], b: [58.4, 115.22], hw: 2.4, inside: true, top: ['西口・京王', 'West Exit / Keio'], foot: ['JR線・銀座線', 'JR / Ginza Line'] },
  { id: 'newsouth-east', hall: 'southBridge', a: [183.6, 261.4], b: [200.4, 281], hw: 1.5, inside: false, top: ['東口', 'East Side'], foot: ['新南改札', 'New South Gate'] },
];
// where the third floor's passage runs on into the Ginza line's station
export const GINZA = { a: [135, 64.8], b: [138.2, 74.3] };
