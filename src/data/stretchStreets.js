// THE STREETS OFF THE CROSSING, dressed as the finished stretch is (heroStretch.js) and thinner the further they are from
// it: each [kind, x, z, which way its front looks (degrees: 0 south, 90 east, 180 north, 270 west)], in the Shibuya
// zone's metres. They were set out along the survey's own kerbs and walls and checked against it: nothing on a road, in
// a doorway, a tree or a railing, or in what a shop has put out, and at least 1.9 m of pavement free beside each.

// CENTER-GAI, from the arch over its mouth to the far end: pink and yellow, young and loud. Capsule machines, rails of
// old clothes, song signs, flags from wall to wall
export const CENTER_GAI = [
  ['gate', -25.1, -28.3, 25.5],
  // the left side, going out
  ['guide', -27.49, -34.63, 316.6], ['tees', -33.88, -33.03, 135.3], ['stand_d', -36.99, -36.25, 126], ['pillar', -35.44, -43.11, 314.5], ['tees', -44.54, -51.77, 316.4],
  ['bins', -50.27, -48.93, 134.6], ['cone', -51.18, -50.01, 133.8], ['postboard', -55.73, -51.05, 135.3], ['crates', -57.41, -53.17, 135.3], ['tees', -75.51, -62.32, 164.5],
  ['aboard', -76.99, -62.57, 164.5], ['gacha', -84.81, -61.92, 174], ['shutter_b', -89.52, -62.65, 164.8], ['stand_c', -90.02, -63.08, 166.3], ['crates', -97.43, -64.77, 166.3],
  ['planter', -98.67, -67.24, 164.8], ['postboard', -99.52, -64.99, 164.8], ['tees', -118.54, -73.3, 161.2], ['stand_d', -128.29, -77.4, 161.2], ['ac_stack', -129.17, -74.52, 161.2],
  ['umbrellas', -144.82, -82.23, 155.4], ['meters', -151, -84.65, 155.4],
  // the right side
  ['stand_c', -24.91, -36.85, 314.9], ['gacha', -42.6, -54.17, 316.4], ['meters', -43.1, -55.16, 314.6], ['trolley', -46.36, -57.65, 315.4], ['boxes', -51.55, -62.89, 315.3],
  ['pillar', -71.65, -68.61, 352.1], ['meters', -81.92, -73.37, 338.8], ['tees', -83.33, -71.49, 337], ['gacha', -85.77, -78.31, 335.1], ['bins', -87.26, -72.08, 335.1],
  ['shutter_a', -88.81, -80, 336.4], ['postboard', -125.36, -85.31, 337.4], ['ac_stack', -144.12, -92.67, 339.1],
];

// DOGENZAKA, up the hill from the 109: the avenue's lamps go on, with stands of paper lanterns between them, columns of
// bills for tonight, cabinets, late noodles
export const DOGENZAKA = [
  // the left side, going out
  ['lamp', -128.59, 19.08, 199.6], ['vend_pair', -128.91, 23.02, 197.7], ['postboard', -138.3, 26.63, 197.7], ['chochin', -140.57, 22.79, 197.7], ['stand_b', -141.26, 27.25, 199.6],
  ['crates', -145.06, 28.54, 197.7], ['lamp', -151.99, 26.63, 199.6], ['shutter_a', -156.38, 32.7, 199.6], ['planter', -166.75, 31.8, 202.9], ['phone_box', -165.94, 36.13, 204.5],
  ['meters', -168.14, 37.76, 204.1], ['umbrellas', -169.64, 38.17, 204.2], ['lamp', -177.36, 35.15, 200.5], ['transformer', -183.39, 37.75, 198.6], ['vend_pair', -190.02, 43.6, 200.5],
  ['chochin', -191.16, 39.81, 200.5], ['ac_stack', -194.6, 45.8, 194.8], ['boxes', -195.19, 45.59, 198.6], ['lamp', -199.76, 42.6, 198.6], ['shutter_b', -213.2, 51.89, 201.2],
  ['crates', -218.98, 53.62, 206.3], ['lamp', -226.02, 51.52, 202.5], ['pillar', -228.03, 53.18, 204.4], ['duct', -226.8, 57.1, 204.4], ['vend_pair', -237.97, 61.74, 206.3],
  ['lamp', -255.24, 66.22, 213], ['meters', -253.71, 71.33, 211.1], ['boxes', -257.38, 73.15, 211.1], ['transformer', -261.17, 70.01, 211.1],
  // the right side
  ['crates', -140.28, 3.85, 17.7], ['lamp', -140.91, 8.48, 19.6], ['planter', -144.94, 9.08, 19.6], ['bench', -149.16, 10.7, 19.6], ['shutter_b', -151.77, 7.47, 17.7],
  ['planter', -151.09, 11.24, 17.7], ['vend_pair', -155.41, 9.25, 17.7], ['stand_b', -160.22, 10.7, 17.7], ['postboard', -165.07, 12.02, 19.6], ['lamp', -167.7, 17, 19.6],
  ['scooter', -169.73, 17.14, 19.6], ['pillar', -176.22, 19.75, 18.6], ['chochin', -181.85, 21.94, 18.6], ['crates', -183.37, 18.62, 18.6], ['stall', -185.49, 20.29, 18.6],
  ['ac_stack', -187.28, 19.55, 18.6], ['lamp', -192.79, 25.64, 18.6], ['meters', -202.97, 24.88, 18.6], ['phone_box', -204.72, 26.06, 18.6], ['vend_pair', -209.02, 27.42, 20.5],
  ['chochin', -219.88, 35.34, 18.2], ['lamp', -221.88, 35.98, 17.9], ['shutter_a', -224.14, 31.79, 17.4], ['transformer_b', -224.7, 36.1, 17.4], ['boxes', -229.6, 33.91, 16.9],
  ['crates', -236.37, 36.06, 16.9], ['postboard', -239.42, 36.64, 16.9], ['lamp', -240.74, 42.24, 18.8], ['lamp', -261.85, 53.14, 36.8], ['chochin', -267.25, 56.81, 34.8],
  ['vend_pair', -275.16, 56.54, 33], ['shutter_b', -276.7, 57.01, 33], ['planter', -277.5, 64.82, 34.8],
];

// MIYASHITA, along Meiji-dori below the park: blocks to sit on with grass growing between, low cyan lamps, boards and
// bikes for hire
export const MIYASHITA = [
  // round what the survey has as bare boxes (its cases by the kerb, cable cabinets, a telephone box), and on its two
  // stair heads
  ['panel', 154.755, -113.05, 272.9], ['panel', 173.53, -126.33, 92.9], ['panel', 178.155, -37.09, 92.9], ['transformer', 150.72, -191.09, 272.5], ['transformer_b', 153.61, -133.4, 272.5],
  ['transformer_b', 169.58, -210.08, 92.5], ['transformer', 173.25, -132.67, 92.5], ['transformer_b', 176.99, -60.69, 92.5], ['booth', 169.29, -221.2, 92.5], ['stairtrim', 177.95, -50.06, 182.6],
  ['stairtrim', 157.28, -48.01, 182.6],
  // the left side, going out
  ['walllamp', 149.17, -103.54, 93.2], ['blocks', 154.27, -106.83, 93.2], ['glowpost', 154.47, -108.85, 93.2], ['vend_pair', 149.38, -108.57, 93.2],
  ['glowpost', 154.01, -115.35, 93.2], ['gacha', 148.85, -115.56, 93.2], ['postboard', 148.28, -119.54, 93.2], ['share_bikes', 153.15, -121.82, 91.3], ['walllamp', 148.03, -125.98, 93.2],
  ['stand_c', 148.18, -128.81, 92], ['blocks', 153.23, -129.17, 92], ['walllamp', 147.63, -135.06, 93], ['glowpost', 152.98, -138.04, 93], ['planter', 152.71, -139.02, 93],
  ['tees', 147.82, -138.6, 93], ['shutter_b', 147.29, -142.58, 93], ['planter', 152.67, -143.05, 93], ['glowpost', 152.92, -144.58, 93], ['vend_pair', 147.46, -148.64, 93],
  ['walllamp', 146.99, -149.61, 93], ['decks', 152.41, -154.1, 93], ['glowpost', 152.48, -155.62, 93], ['blocks', 151.58, -156.55, 93], ['crates', 146.92, -156.66, 93],
  ['blocks', 151.72, -159.59, 93], ['glowpost', 151.61, -164.61, 91.1], ['gacha', 146.54, -164.68, 93], ['glowpost', 151.49, -167.12, 93],
  ['blocks', 151.07, -169.6, 93], ['walllamp', 145.93, -170.17, 93], ['glowpost', 151.08, -173.13, 93], ['vend_pair', 146.07, -177.74, 93], ['share_bikes', 149.35, -181.54, 93],
  ['glowpost', 151, -182.19, 93], ['walllamp', 145.28, -184.72, 93], ['bench', 150.36, -187.17, 93], ['stall', 146.33, -186.83, 93],
  ['decks', 150.4, -189.19, 93], ['aboard', 145.09, -196.94, 93.1], ['walllamp', 144.64, -196.91, 93.1], ['glowpost', 149.92, -198.36, 92.7],
  ['glowpost', 148.44, -222.08, 83], ['walllamp', 132.82, -224.91, 83], ['blocks', 142.8, -227.35, 83], ['vend_pair', 133.84, -228.96, 83], ['glowpost', 142.93, -231.36, 83],
  ['blocks', 147.79, -243.64, 81.8], ['walllamp', 135.13, -243.16, 81.8], ['decks', 147.9, -246.21, 82.7], ['glowpost', 147.92, -249.8, 83.9],
  // the right side
  ['walllamp', 182.68, -52.74, 271.3], ['stand_c', 182.25, -56.73, 273.2], ['glowpost', 176.04, -60.9, 271.3], ['walllamp', 182.41, -61.25, 271.3], ['glowpost', 175, -72.38, 273.2],
  ['bike_rack', 176.42, -81.98, 273.2], ['walllamp', 181.34, -82.26, 273.2], ['glowpost', 174.53, -84.39, 273.2], ['crates', 180.85, -85.24, 273.2], ['blocks', 175.56, -89.46, 271.3],
  ['walllamp', 180.97, -90.76, 273.2], ['glowpost', 176.1, -94, 273.2], ['shutter_a', 180.75, -94.76, 273.2], ['blocks', 174.42, -106.45, 273.2],
  ['decks', 173.59, -110.42, 273.2], ['glowpost', 174.29, -110.45, 273.2], ['meters', 178.89, -131.51, 272.5], ['walllamp', 178.53, -139.22, 273],
  ['stand_a', 178.22, -139.19, 273], ['blocks', 172.26, -140.19, 273], ['glowpost', 172.07, -142.19, 273], ['glowpost', 172.66, -144.76, 273], ['tees', 177.6, -150.22, 273],
  ['walllamp', 177.99, -150.25, 273], ['share_bikes', 172.34, -150.78, 273], ['ac_stack', 177.66, -162.31, 269.2], ['blocks', 173.02, -162.92, 269.2], ['glowpost', 172.08, -174.93, 269.2],
  ['gacha', 176.93, -177.36, 269.2], ['walllamp', 177.32, -181.42, 269.2], ['glowpost', 170.75, -186.9, 271.1], ['walllamp', 176.61, -187.41, 271.1], ['glowpost', 170.28, -195.93, 273],
  ['tees', 175.85, -196.41, 273], ['shutter_b', 176.09, -199.27, 272.9], ['bench', 170.06, -201.19, 273.3], ['planter', 169.79, -204.48, 272.5], ['boxes', 175.42, -206.73, 272.5],
  ['blocks', 170.53, -211.02, 272.5], ['glowpost', 169.27, -214.47, 272.5], ['walllamp', 175.26, -216.74, 272.5], ['vend_pair', 174.77, -216.72, 272.5], ['blocks', 169.49, -223.5, 272.5],
  ['walllamp', 174.55, -230.73, 272.5],
];

// SPAIN-ZAKA, the narrow lane that climbs to the top: painted tiles, pots in flower, lanterns on the walls, tables where
// there is room for one
export const SPAIN_ZAKA = [
  // the left side, going out
  ['tiles', -160.68, -156.56, 76], ['pots', -160.19, -156.98, 74.2], ['walllamp', -158.89, -163.5, 74.2], ['tees', -157.91, -171.8, 73.8], ['walllamp', -156.45, -178.57, 75.7],
  ['cafe', -155.6, -179.79, 73], ['pots', -151.85, -185.06, 84.8], ['walllamp', -153.46, -194.88, 75.8], ['stand_a', -151.55, -201.73, 77.6], ['walllamp', -151.44, -203.66, 77.4],
  ['pots', -150.19, -211.97, 84.1], ['walllamp', -150.25, -214.47, 84.1], ['cafe', -149.37, -217.5, 95.5], ['tiles', -150.05, -217.98, 101.1], ['pots', -152.68, -227, 86.2],
  ['walllamp', -153.27, -228.5, 97.6], ['pots', -153.08, -230, 93.8],
  // the right side
  ['walllamp', -155.99, -158.69, 254.2], ['cafe', -155.71, -161.77, 256], ['pots', -154.07, -167.12, 254.6], ['walllamp', -151.18, -170.4, 249.8], ['pots', -146.06, -177.62, 248.8],
  ['walllamp', -148.27, -185.12, 251.7], ['pots', -146.48, -195.59, 254], ['walllamp', -145.41, -198, 254], ['crates', -145.52, -199.03, 254], ['tiles', -143.42, -211.67, 255],
  ['pots', -143.09, -214.18, 253.3], ['pots', -141.99, -217.72, 253.1], ['walllamp', -142.7, -221.12, 271.4], ['walllamp', -148.23, -228.5, 262.4],
];

// lines of flags and small lamps from wall to wall: as LINES in heroStretch.js, and how high they hang
export const LANE_LINES = [
  [-158.6, -164.5, -153.9, -166.6, 0.35, 4.6], [-156.9, -176.7, -150.3, -172.7, 0.35, 4.6], [-152.3, -186.6, -145.7, -188.9, 0.35, 4.6], [-152.7, -197.8, -146.3, -195.1, 0.35, 4.6], [-149.5, -208.5, -143.4, -211.7, 0.35, 4.8], [-151.0, -220.5, -141.4, -218.7, 0.35, 4.8],
  [-35.6, -31.3, -28.8, -41.0, 0.7, 6.2], [-41.4, -36.9, -29.5, -41.7, 0.7, 6.4], [-43.1, -38.6, -38.8, -50.8, 0.7, 6.2], [-51.7, -47.1, -42.4, -54.4, 0.7, 6.3], [-54.2, -49.6, -51.4, -63.2, 0.7, 6.2],
  [-73.6, -59.1, -74.1, -71.7, 0.6, 6.2], [-82.4, -61.2, -76.1, -71.9, 0.6, 6.2], [-89.5, -62.7, -83.8, -74.1, 0.6, 6.4], [-121.1, -71.7, -120.7, -83.4, 0.6, 6.2], [-141.1, -80.6, -140.3, -91.1, 0.6, 6.2],
];

export const STREET_PLACES = [...CENTER_GAI, ...DOGENZAKA, ...MIYASHITA, ...SPAIN_ZAKA];
// where the shops' own signs and flags are changed for the kit's too: [x0, z0, x1, z1]
export const STREET_SHOPS = [[-190, -112, -14, -26], [-306, 0, -126, 100], [138, -300, 186, -30], [-172, -248, -138, -150]];
