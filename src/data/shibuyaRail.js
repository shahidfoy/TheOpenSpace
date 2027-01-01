// THE RAILWAYS THROUGH SHIBUYA, level: how high their rails run, in the surveyed square's metres (east and south of its
// anchor; heights above the geoid). The map says where the tracks lie but not how high, and laid on the ground they fell
// nine metres off the viaduct into the street and climbed out of it again. Shared by the game (osmLayer.railLevel) and
// the converter that opens the station's buildings over them (scripts/plateau/rail-shibuya.mjs): plain data.
//
import { onKeio, railY } from './shibuyaKeio.js';

// The JR lines, north to south: the west edge and the east edge of their way, 3.4 m out from the outermost of the four
// tracks, a row every 8 m or so. From the game's own tracks (OpenStreetMap, ODbL).
export const JR_WAY = [
  [58.0, 21.9, 86.9, 17.5], [58.7, 29.8, 88.0, 21.3], [59.4, 37.8, 90.1, 29.0], [60.1, 45.8, 92.3, 36.7], [61.0, 54.0, 95.2, 48.0], [62.3, 61.9, 97.0, 55.8],
  [63.7, 69.8, 98.8, 63.6], [65.1, 77.7, 99.7, 67.5], [66.9, 85.8, 102.1, 74.9], [69.1, 93.5, 104.6, 82.5], [71.3, 101.1, 107.1, 90.1], [73.5, 108.8, 109.7, 97.6],
  [75.8, 116.9, 111.3, 100.8], [78.7, 124.4, 114.7, 108.1], [81.6, 131.8, 118.0, 115.3], [84.5, 139.3, 121.4, 122.6], [87.4, 146.6, 124.8, 130.0], [90.3, 154.2, 128.1, 137.1],
  [93.2, 161.7, 131.5, 144.4], [96.5, 169.2, 134.7, 151.4], [100.1, 176.4, 137.8, 158.8], [103.6, 183.5, 141.1, 166.1], [107.1, 190.7, 144.4, 173.4], [110.7, 197.9, 147.5, 180.8],
  [114.3, 205.0, 150.7, 188.1], [118.0, 212.3, 153.9, 195.3], [121.6, 219.3, 157.1, 202.7], [125.2, 226.6, 160.3, 209.9], [129.4, 233.6, 163.4, 217.1], [133.6, 240.4, 166.8, 224.4],
  [137.8, 247.2, 170.2, 231.6], [142.0, 254.0, 173.6, 238.8], [146.2, 260.8, 177.0, 246.0], [150.4, 267.6, 180.5, 253.3], [154.6, 274.5, 182.2, 256.9], [160.4, 283.5, 187.2, 266.4],
  [164.6, 290.3, 191.2, 273.3], [168.9, 297.0, 195.3, 280.3], [173.5, 303.8, 199.2, 287.1], [178.0, 310.4, 203.5, 293.8], [182.4, 317.0, 207.9, 300.5], [186.9, 323.6, 212.4, 307.1],
  [191.6, 330.3, 216.9, 313.6], [196.2, 336.8, 221.3, 320.3], [200.8, 343.2, 225.8, 327.0], [205.5, 349.7, 230.3, 333.6], [210.1, 356.2, 234.7, 340.3], [214.7, 362.9, 239.2, 346.8],
  [219.4, 369.3, 243.7, 353.5], [224.0, 375.8, 248.3, 360.1], [228.6, 382.3, 252.9, 366.6], [233.3, 389.0, 257.4, 373.1], [237.9, 395.4, 262.1, 379.7], [242.5, 401.9, 266.7, 386.3],
  [247.2, 408.5, 271.2, 392.7], [251.8, 415.1, 275.9, 399.3], [256.4, 421.6, 280.5, 405.8], [261.0, 428.0, 285.0, 412.5], [265.7, 434.5, 289.6, 419.0], [270.3, 441.2, 294.2, 425.5],
  [274.9, 447.7, 298.8, 432.0], [279.6, 454.1, 303.4, 438.7], [284.2, 460.6, 308.0, 445.2], [288.8, 467.1, 312.6, 451.8], [293.5, 473.8, 317.1, 458.2], [298.1, 480.2, 321.8, 464.9],
  [302.7, 486.7, 326.4, 471.4], [307.4, 493.3, 330.8, 477.9], [312.0, 499.9, 335.5, 484.5], [316.6, 506.4, 340.1, 491.0], [321.2, 512.8, 344.7, 497.7], [325.9, 519.3, 349.3, 504.2],
  [330.5, 526.0, 353.9, 510.7], [335.1, 532.5, 358.5, 517.2], [339.8, 538.9, 363.1, 523.9], [344.4, 545.4, 367.7, 530.4], [349.1, 552.0, 372.2, 536.9], [353.8, 558.5, 376.8, 543.4],
  [358.5, 565.0, 381.5, 549.8], [363.1, 571.5, 386.4, 556.3], [368.3, 578.1, 390.8, 562.4], [373.5, 584.0, 395.6, 569.0], [378.8, 590.0, 400.4, 575.4], [384.1, 596.1, 405.0, 581.8],
  [389.3, 602.0, 409.9, 588.3], [394.6, 608.1, 414.8, 594.6], [399.9, 614.1, 417.3, 597.7], [405.2, 620.2, 422.1, 603.9], [410.4, 626.1, 429.6, 613.5], [415.7, 632.1, 434.5, 619.8],
  [420.9, 638.1, 437.0, 622.9], [426.3, 644.3, 441.8, 629.1],
];
// how high the rails are at a row, by the middle of its two edges' z: off the viaduct by Hachiko, over Route 246, and down
// to the ground of itself towards Ebisu, one per cent all the way
const JR_Y = [[20, 21.7], [40, 21.6], [230, 19.6], [462, 17.0], [500, 16.9]];
const JR_OUT = [462, 500]; // (past here the ground is as high: they lie on it)
// the Ginza line, over all of it on the third floor: x → [z, height]. West of the station its depot is a storey of Mark City;
// east of it the ground comes up to meet it, and it goes down into the hill of Miyamasuzaka, the last of it in a cutting
const GINZA = [[-345, 209, 28.5], [-257, 185, 28.5], [-201, 168, 28.5], [-142, 134, 28.5], [-86, 114, 28.5], [-60, 104, 28.5], [-40, 100, 28.5], [5, 92, 28.5], [48, 83, 28.5], [84, 73, 28.5], [133, 63, 28.6], [180, 47, 28.8], [212, 36, 28.8], [232, 30, 28.4], [255, 23, 27.45], [305, 8, 25.05], [345, -5.6, 23.1], [360, -10.9, 22.5], [376, -16.2, 22.25]];
const DEPOT = -345, HILL = 376; // (its two ends)

const lerp = (T, v, c) => { let i = 1; while (i < T.length - 1 && T[i][0] < v) i++; const a = T[i - 1], b = T[i], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); return a[c] + (b[c] - a[c]) * f; };
export const jrLevel = (z) => lerp(JR_Y, z, 1);
// where along the JR way (x, z) is: { row (and part), u (0 its west edge, 1 its east), z (its middle's) }, or null off it
export function onJr(x, z, over = 0) {
  for (let i = 0; i + 1 < JR_WAY.length; i++) {
    const [ax, az, bx, bz] = JR_WAY[i], [cx, cz, dx, dz] = JR_WAY[i + 1];
    if (z < Math.min(az, bz, cz, dz) - 2 - over || z > Math.max(az, bz, cz, dz) + 2 + over) continue;
    // (between the two rows: which side of each)
    const side = (px, pz, qx, qz) => (qx - px) * (z - pz) - (qz - pz) * (x - px), s0 = side(ax, az, bx, bz), s1 = side(cx, cz, dx, dz);
    if (s0 < 0 || s1 >= 0) continue;
    const f = s0 / (s0 - s1), wx = ax + (cx - ax) * f, wz = az + (cz - az) * f, ex = bx + (dx - bx) * f, ez = bz + (dz - bz) * f, lx = ex - wx, lz = ez - wz, l2 = lx * lx + lz * lz;
    const u = ((x - wx) * lx + (z - wz) * lz) / l2, m = over / Math.sqrt(l2);
    if (u < -m || u > 1 + m) return null;
    return { row: i + f, u, z: (wz + ez) / 2 };
  }
  return null;
}
// the height of the rails of a surface track at (x, z): { y, w (how much of it: 1, less where it eases on to the map's own) },
// or null where the map's own will do. sub: 'rail' (JR, Keio) or 'subway' (Ginza)
export function railAt(x, z, sub) {
  if (sub === 'rail' && onKeio(x, z, 1)) return { y: railY(x), w: 1 }; // (Keio's, through Mark City on its second floor)
  if (sub === 'rail') { const q = onJr(x, z, 2) || (z < 24 ? onJr(x, z + 4, 2) : null); // (and the first metres north of it, where the bridge over the street begins: a track that fell short of it dipped there)
    return q && { y: jrLevel(q.z), w: Math.max(0, Math.min(1, (JR_OUT[1] - q.z) / (JR_OUT[1] - JR_OUT[0]))) }; }
  if (sub === 'subway' && x > DEPOT - 1 && x < HILL + 2 && Math.abs(z - lerp(GINZA, x, 1)) < 26) return { y: lerp(GINZA, x, 2), w: 1 };
  return null;
}

// THE GINZA LINE'S CUTTING, from where the ground is as high as its rails to the tunnel's mouth: its middle line, how far to
// either side it is dug (the wall of the house on its south side stands close), and its floor under the rails' heads
export const CUTTING = { from: 317, to: HILL - 0.4, n: 4.5, s: 3.9, bed: 0.42 };
export const cutLine = (x) => lerp(GINZA, x, 1);
// is (x, z) in it, or within m of it?
export function inGinzaCut(x, z, m = 0) {
  if (x < CUTTING.from - m || x > CUTTING.to + m) return false;
  const o = (z - cutLine(x)) * 0.95; return o > -CUTTING.n - m && o < CUTTING.s + m;
}
// do all of these points ([lat, lon]) that lie between its two ends lie on it? (whose track it is: other lines' stations are nearer to some of it than its own)
export function isGinza(points) {
  let n = 0; for (const [la, lo] of points) { const x = (lo - 139.7005) * 111195 * Math.cos((35.6595 * Math.PI) / 180), z = (35.6595 - la) * 111195; if (x < DEPOT || x > HILL) continue; if (Math.abs(z - lerp(GINZA, x, 1)) > 16) return false; n++; }
  return n > 1;
}
export const ginzaRail = (x) => lerp(GINZA, x, 2);
