// SHIBUYA STATION UNDER THE STREET, as it really is: five storeys, in the zone's own metres (data/plateau.js: x east, z south).
// Places and outlines: (c) OpenStreetMap contributors, ODbL, read 31 December 2026 (by: 'osm'). What joins what, the gates, and the
// parts OpenStreetMap has not got: read off the floor plans the operators put up for passengers (Tokyu, 21 August 2026), and laid
// between the surveyed parts by us, so their places are good to some metres only (by: 'plan').
//
// LEVELS: how far each floor lies under the street at the scramble (m). The storeys are the real ones; the depths are fitted to
// the tracks as the game has them. H: the halls before the Hikarie gates, which the operators call B3 too, though they lie over the
// transfer hall and not beside the platform. The street itself falls some three metres from exit B4 to B6 and C2.
export const LEVELS = { G: 0, B1: 5.4, B2: 10.8, H: 14.6, B3: 18, B4: 19.8, B5: 25.6 };

// ROOMS: floors to walk on. line + hw: a passage and half its width; ring: an outline. paid: past the ticket gates
export const ROOMS = [
  // B1, under Dogenzaka and the scramble
  { id: 'dogenzaka', at: 'B1', by: 'osm', name: '渋谷ちかみち', ring: [[-78, -7.3], [-60.6, -9.3], [-41.8, -9], [-24, -6.6], [-22.5, 5.4], [-42.3, 2], [-61.4, 1.2], [-76.9, 2.7]] },
  { id: 'to-109', at: 'B1', by: 'osm', line: [[-77.6, -1.8], [-91.1, 4.1], [-138.9, 20.8], [-174.4, 33.1], [-179.3, 18.1]], hw: 3 },
  { id: 'foot-a1', at: 'B1', by: 'osm', line: [[-138.9, 20.8], [-137, 25.7]], hw: 2 },
  { id: 'to-a5', at: 'B1', by: 'osm', line: [[-23.5, 4], [-25.3, 8.2], [-34.4, 6.8], [-37.4, 33], [-33.8, 33.3]], hw: 2.5 },
  { id: 'foot-a6', at: 'B1', by: 'osm', line: [[-3.6, -13.8], [-1.7, -7.3], [0, -2.4]], hw: 2.5 },
  { id: 'to-a6c', at: 'B1', by: 'plan', line: [[-3.6, -13.8], [-0.4, -24], [1.4, -33]], hw: 2 },
  { id: 'shibuchika-n', at: 'B1', by: 'plan', name: 'しぶちか', line: [[-26, -4], [0, -2], [24.9, 0.9], [38.8, 1.7]], hw: 3.5 },
  { id: 'shibuchika-e', at: 'B1', by: 'osm', name: 'しぶちか', line: [[33.8, 1.5], [33.8, 9.1], [32.7, 28.6], [34.6, 43]], hw: 3 },
  { id: 'shibuchika-w', at: 'B1', by: 'plan', name: 'しぶちか', line: [[-1.5, -2], [-14, 31]], hw: 3 },
  { id: 'shibuchika-s', at: 'B1', by: 'plan', name: 'しぶちか', line: [[-37.4, 33], [-14, 31], [32.7, 28.6]], hw: 3 },
  // B2, the long passage from Dogenzaka to Miyamasuzaka and the halls behind the gates
  { id: 'b2-west', at: 'B2', by: 'osm', ring: [[-72, -7.5], [-57, -8], [-57, 3.4], [-72, 3.4]] },
  { id: 'b2-north', at: 'B2', by: 'osm', line: [[-60, -4.4], [-41.9, -4.8], [-19.8, -1.7], [4.6, 1.3], [43.1, 4.2]], hw: 2 },
  { id: 'b2-south', at: 'B2', by: 'osm', line: [[-60, 0.6], [-41.7, 1.2], [-25.1, 4.2], [4.9, 8], [33.8, 9.6], [46, 9]], hw: 2 },
  { id: 'b2-long', at: 'B2', by: 'osm', line: [[43.1, 6], [49.7, 5.6], [92, 3.4], [139.5, -1.6]], hw: 4 },
  { id: 'miyamasuzaka', at: 'B2', by: 'osm', line: [[139.5, -1.6], [157.8, -3], [173.7, -4.4], [188, -6.4]], hw: 5.5 },
  { id: 'b2-to-b2', at: 'B2', by: 'osm', line: [[157.8, -6], [157.4, -24], [157, -36.8]], hw: 2 },
  { id: 'b2-to-b1', at: 'B2', by: 'osm', line: [[182, -8], [176.5, -26.3], [174.3, -50], [173.1, -118.2], [170.3, -165.7], [174.7, -166], [174.6, -213.5], [177.6, -222.4]], hw: 2.5 },
  { id: 'b2-to-20a', at: 'B2', by: 'osm', line: [[173.1, -118.2], [183.9, -118.6]], hw: 2 },
  { id: 'b2-to-b3', at: 'B2', by: 'plan', line: [[175.4, -38], [178, -39]], hw: 2 },
  { id: 'b2-to-b4', at: 'B2', by: 'osm', line: [[190.1, -6], [190.5, 7.4]], hw: 2.5 },
  { id: 'b2-hikarie-w', at: 'B2', by: 'osm', line: [[175.4, -1.2], [178.7, 10.7], [187, 34.5]], hw: 4, paid: true },
  { id: 'hikarie-hall', at: 'H', by: 'osm', line: [[193.7, 53.8], [201.2, 73.3], [206.2, 87.2], [212.8, 105.8]], hw: 4 },
  { id: 'b2-hikarie-e', at: 'B2', by: 'osm', line: [[186, -3], [190.2, 19.7], [192.9, 27.6], [213.5, 77.8]], hw: 3 },
  { id: 'hikarie-front', at: 'H', by: 'osm', line: [[206.2, 87.2], [221.7, 97.8], [228.7, 95.3]], hw: 3.5 },
  { id: 'b2-to-c', at: 'H', by: 'osm', line: [[228.7, 95.3], [229, 111.4], [246.6, 157.2], [266.1, 179.4]], hw: 3.5 },
  { id: 'b2-c1', at: 'H', by: 'osm', line: [[266.1, 179.4], [276, 178.3]], hw: 3 },
  { id: 'b2-c2', at: 'H', by: 'osm', line: [[266.1, 179.4], [241.4, 195.7]], hw: 3 },
  { id: 'b2-to-b6', at: 'H', by: 'osm', line: [[221.7, 97.8], [211.1, 101.2], [184.2, 124.3]], hw: 2.5 },
  { id: 'b2-to-b7', at: 'B2', by: 'plan', line: [[128, -0.5], [120, 6], [112, 18]], hw: 2.5 },
  // B3, the island of the Den-en-toshi and Hanzomon lines
  { id: 'platform-1-2', at: 'B3', by: 'osm', paid: true, platform: ['1', '2'], ring: [[-22.4, -4.7], [22.3, -1.9], [49.6, -0.2], [91.8, -0.1], [143.8, -4.4], [161.1, -7.1], [196.1, -12.4], [196.9, -8.4], [162.1, -1.1], [143.6, 2.7], [93.3, 8.1], [49, 8.9], [22.4, 7.4], [-22.1, 5]] },
  // B4, between the two stations
  { id: 'b4-hall', at: 'B4', by: 'osm', paid: true, line: [[167.9, -12.3], [171, 3], [175.3, 5], [182.1, 26.4], [195.4, 60.7]], hw: 3.5 },
  { id: 'b4-link', at: 'B4', by: 'osm', paid: true, line: [[155.1, -3.5], [158.6, -2.2], [171, 3]], hw: 3 },
  { id: 'b4-oval', at: 'B4', by: 'osm', paid: true, ring: [[193.6, 63.3], [195.4, 60.7], [199.6, 60.8], [203.4, 70.7], [210.1, 88.4], [216.4, 104.7], [213.8, 108.7], [210.6, 107.2], [204.3, 91], [197.2, 72.5]] },
  { id: 'b4-w', at: 'B4', by: 'osm', paid: true, line: [[195.4, 60.7], [187.7, 80], [193.2, 96], [199.2, 109.8]], hw: 2.5 },
  { id: 'b4-e', at: 'B4', by: 'osm', paid: true, line: [[193.2, 96], [210.9, 88], [204.6, 71.7]], hw: 2 },
  { id: 'b4-se', at: 'B4', by: 'osm', paid: true, line: [[210.9, 88], [216.6, 102.4]], hw: 2 },
  // B5, the two islands of the Toyoko and Fukutoshin lines
  { id: 'platform-5-6', at: 'B5', by: 'osm', paid: true, platform: ['5', '6'], ring: [[214.5, 139.6], [212, 141], [198.9, 120.9], [189.8, 103.2], [179.2, 75.5], [174.3, 62.8], [166.8, 38], [159.2, 2.2], [168.3, -0.1], [176.3, 35.2], [182.6, 57.7], [187.7, 71.6], [199, 99.6], [207.4, 116.7], [216.9, 138.3]] },
  { id: 'platform-3-4', at: 'B5', by: 'osm', paid: true, platform: ['3', '4'], ring: [[226.2, 133.4], [223.8, 134.6], [213.3, 113.8], [205.3, 97.1], [194.1, 69.2], [189.4, 56], [182.9, 33.3], [176.4, -1.1], [183.4, -2], [192.4, 30.5], [203.4, 66.4], [212.7, 94.2], [220, 110.6], [228.6, 132.1]] },
];

// WAYS: the stairs between them, from the higher floor (at a) to the lower (at b). esc: with an escalator beside the steps; lift
export const WAYS = [
  // from the street
  { no: 'A0', from: 'G', to: 'B1', a: [-180.4, 14.7], b: [-178.5, 24], by: 'osm' }, { no: 'A1', from: 'G', to: 'B1', a: [-134.2, 33.5], b: [-137.6, 24], by: 'osm' }, { no: 'A2', from: 'G', to: 'B1', a: [-128.6, -2.8], b: [-116, 13], by: 'plan' },
  { no: 'A3', from: 'G', to: 'B1', a: [-82.1, -24.2], b: [-77, -6], by: 'osm' }, { no: 'A4', from: 'G', to: 'B1', a: [-51.4, 4.2], b: [-34.6, 7.5], by: 'osm' }, { no: 'A5a', from: 'G', to: 'B1', a: [-31.9, 22], b: [-33.8, 33], by: 'osm' }, { no: 'A5b', from: 'G', to: 'B1', a: [-34.7, 42.6], b: [-33.8, 33], by: 'osm' },
  { no: 'A6a', from: 'G', to: 'B1', a: [-32.2, -17.1], b: [-26.6, -6.9], by: 'osm' }, { no: 'A6b', from: 'G', to: 'B1', a: [0.6, -21.7], b: [-2.9, -12.5], by: 'osm' }, { no: 'A6c', from: 'G', to: 'B1', a: [4.4, -45.2], b: [2, -33.5], by: 'plan' },
  { no: 'A7a', from: 'G', to: 'B1', a: [23.5, -12.4], b: [30.6, 0], by: 'osm' }, { no: 'A7b', from: 'G', to: 'B1', a: [45.3, -3.2], b: [35, 0.5], by: 'osm' }, { no: 'A8', from: 'G', to: 'B1', a: [38.7, 52.6], b: [34.6, 42.5], by: 'osm' },
  { no: 'B1', from: 'G', to: 'B2', a: [177.6, -235.8], b: [175.2, -217], by: 'osm' }, { no: '20a', from: 'G', to: 'B2', a: [183.9, -118.6], b: [183, -118.6], lift: true, by: 'osm' }, { no: 'B2', from: 'G', to: 'B2', a: [156.5, -53.8], b: [157, -37.5], by: 'osm' }, { no: 'B3', from: 'G', to: 'B2', a: [178.1, -55.8], b: [178, -39.5], by: 'osm' },
  { no: 'B4', from: 'G', to: 'B2', a: [195.7, 20.2], b: [190.3, 2], by: 'osm' }, { no: 'B6', from: 'G', to: 'H', a: [182.3, 119.5], b: [198.5, 112], by: 'plan' }, { no: 'B7', from: 'G', to: 'B2', a: [97.4, 32.9], b: [111, 18.8], by: 'plan' }, { no: '21', from: 'G', to: 'B2', a: [114.5, 14.7], b: [114, 15], lift: true, by: 'plan' },
  { no: 'C1', from: 'G', to: 'H', a: [285.5, 177.3], b: [267, 179.3], by: 'osm' }, { no: 'C2', from: 'G', to: 'H', a: [257.9, 212.9], b: [241.6, 195.8], esc: true, by: 'osm' }, { no: 'C3', from: 'G', to: 'H', a: [203.9, 131.4], b: [187, 122.2], by: 'plan' },
  // from the arcade down to the long passage
  { from: 'B1', to: 'B2', a: [-76, 0], b: [-66, 0], esc: true, by: 'plan' }, { from: 'B1', to: 'B2', a: [-24.5, -3], b: [-38, -4.6], esc: true, by: 'plan' }, { from: 'B1', to: 'B2', a: [4, -1.8], b: [-9, 0.2], by: 'plan' }, { from: 'B1', to: 'B2', a: [25, 1], b: [38, 4], esc: true, by: 'plan' }, { from: 'B1', to: 'B2', a: [33.4, 20], b: [34, 9.8], esc: true, by: 'plan' },
  // down to the platforms
  { from: 'B2', to: 'B3', a: [-41.1, -4.2], b: [-21.5, 0.2], esc: true, by: 'osm', gate: 'dogenzaka' }, { from: 'B2', to: 'B3', a: [7, 2], b: [22.6, 2.7], esc: true, by: 'osm', gate: 'hachiko' }, { from: 'B2', to: 'B3', a: [66, 4.8], b: [49.2, 5], esc: true, by: 'osm', gate: 'hachiko' }, { from: 'B2', to: 'B3', a: [174, -5], b: [160, -4.2], by: 'osm', gate: 'miyamasuzaka' }, { from: 'B2', to: 'B3', a: [182, -7], b: [194, -10.2], esc: true, by: 'plan', gate: 'miyamasuzaka-e' },
  { from: 'B3', to: 'B4', a: [150.5, -2.9], b: [155.3, -3.4], esc: true, by: 'osm' }, { from: 'B2', to: 'H', a: [186.5, 33.5], b: [194, 54.5], esc: true, by: 'osm' }, { from: 'B2', to: 'H', a: [213, 76.6], b: [218.5, 95.5], by: 'osm' }, { from: 'B2', to: 'B4', a: [184.3, 27], b: [177.6, 12], esc: true, by: 'plan' }, { from: 'H', to: 'B4', a: [204.4, 82.2], b: [199.6, 69.8], esc: true, by: 'osm', gate: 'hikarie-1' }, { from: 'H', to: 'B4', a: [209.6, 96.7], b: [213.4, 107.4], esc: true, by: 'osm', gate: 'hikarie-2' },
  { from: 'B4', to: 'B5', a: [168.5, -9], b: [164, 4], esc: true, by: 'plan' }, { from: 'B4', to: 'B5', a: [174, 3.5], b: [182.4, 11.5], by: 'plan' }, { from: 'B4', to: 'B5', a: [182.1, 26.4], b: [173, 30], esc: true, by: 'plan' }, { from: 'B4', to: 'B5', a: [181, 24], b: [186.8, 33], esc: true, by: 'plan' },
  { from: 'B4', to: 'B5', a: [187.7, 83.4], b: [183.5, 73.6], esc: true, by: 'osm' }, { from: 'B4', to: 'B5', a: [206.6, 76.8], b: [200, 69.6], esc: true, by: 'osm' }, { from: 'B4', to: 'B5', a: [199.2, 109.8], b: [203.1, 118.8], esc: true, by: 'osm' }, { from: 'B4', to: 'B5', a: [216.6, 102.4], b: [217.2, 111.9], esc: true, by: 'osm' },
];

// GATES: the ticket gates, by the names over them; line: from end to end
export const GATES = [
  { id: 'dogenzaka', name: '道玄坂改札', en: 'Dogenzaka Gate', at: 'B2', by: 'plan', p: [-46, -4.4] }, { id: 'hachiko', name: 'ハチ公改札', en: 'Hachiko Gate', at: 'B2', by: 'osm', p: [[27.6, 3], [40, 4]] },
  { id: 'miyamasuzaka', name: '宮益坂中央改札', en: 'Miyamasuzaka Central Gate', at: 'B2', by: 'osm', p: [157.9, 1] }, { id: 'miyamasuzaka-e', name: '宮益坂東改札', en: 'Miyamasuzaka East Gate', at: 'B2', by: 'osm', p: [181.1, -1.9] },
  { id: 'hikarie-1', name: '渋谷ヒカリエ1改札', en: 'Shibuya Hikarie 1 Gate', at: 'H', by: 'osm', p: [206.2, 87.2] }, { id: 'hikarie-2', name: '渋谷ヒカリエ2改札', en: 'Shibuya Hikarie 2 Gate', at: 'H', by: 'osm', p: [211.8, 103.1] },
];

const seg = (P, x, z) => { let b = Infinity; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, f = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); b = Math.min(b, Math.hypot(ax + ex * f - x, az + ez * f - z)); } return b; };
// how far (x, z) is from room R's floor's edge (< 0: on it)
export function outside(R, x, z) {
  if (R.line) return seg(R.line, x, z) - R.hw;
  let odd = false; for (let i = 0, j = R.ring.length - 1; i < R.ring.length; j = i++) { const [ax, az] = R.ring[i], [bx, bz] = R.ring[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd; }
  const d = seg([...R.ring, R.ring[0]], x, z); return odd ? -d : d;
}
