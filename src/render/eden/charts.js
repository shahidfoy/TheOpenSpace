import * as THREE from 'three';
import { extrude, line, screenMat } from './decor.js';
import { roundRectShape } from './curves.js';

// THE LAB'S WALL CHARTS: the periodic table, and the light a few of its elements give off when they burn, each lit from
// behind in a rounded frame.
const SYM = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
// where element n stands: [column, row] from 0; the two long rows are drawn below the rest
export function cell(n) {
  if (n === 1) return [0, 0]; if (n === 2) return [17, 0];
  if (n <= 18) { const k = (n - 3) % 8, row = n <= 10 ? 1 : 2; return [k < 2 ? k : k + 10, row]; }
  if (n <= 54) return [(n - 19) % 18, n <= 36 ? 3 : 4];
  const k = n <= 86 ? n - 55 : n - 87, row = n <= 86 ? 5 : 6;
  return k < 2 ? [k, row] : k < 17 ? [k, row + 2.35] : [k - 14, row];
}
const METALLOID = [5, 14, 32, 33, 51, 52], NONMETAL = [1, 6, 7, 8, 15, 16, 34], AFTER = [13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116];
const tint = (n) => { const [c, r] = cell(n); return NONMETAL.includes(n) ? '#6be070' : METALLOID.includes(n) ? '#5fe0c0' : AFTER.includes(n) ? '#7fa8ff' : r > 7 ? (r < 8 ? '#ff8fc4' : '#c98aff') : c === 0 ? '#ff7a6a' : c === 1 ? '#ffb04a' : c === 17 ? '#b08cff' : c === 16 ? '#c6ff5a' : '#4fc8ff'; };

const paper = (title) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1296; c.height = 760;
  const b = g.createLinearGradient(0, 0, 0, 760); b.addColorStop(0, '#0b1626'); b.addColorStop(1, '#070d18'); g.fillStyle = b; g.fillRect(0, 0, 1296, 760);
  g.fillStyle = '#d9e9f5'; g.font = '700 32px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillText(title, 648, 54); return [c, g];
};
function table() {
  const [c, g] = paper('PERIODIC TABLE OF THE ELEMENTS'), S = 67;
  SYM.forEach((s, i) => {
    const [cx, cy] = cell(i + 1), x = 45 + cx * S, y = 82 + cy * S, t = tint(i + 1);
    g.globalAlpha = 0.24; g.fillStyle = t; g.fillRect(x + 2, y + 2, S - 4, S - 4); g.globalAlpha = 0.9; g.strokeStyle = t; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, S - 6, S - 6);
    g.globalAlpha = 1; g.fillStyle = '#f2fbff'; g.font = '700 29px "Chakra Petch", sans-serif'; g.fillText(s, x + S / 2, y + 48); g.fillStyle = t; g.font = '600 14px "Chakra Petch", sans-serif'; g.textAlign = 'left'; g.fillText(i + 1, x + 8, y + 19); g.textAlign = 'center';
  });
  return c;
}
// each one's own lines of light, in nanometres
const LINES = [['HYDROGEN', [410, 434, 486, 656]], ['HELIUM', [447, 471, 492, 502, 588, 668]], ['SODIUM', [569, 589, 616]], ['NEON', [540, 585, 594, 603, 614, 622, 633, 640, 651, 660, 672, 693]], ['MERCURY', [405, 436, 546, 577, 579]]];
const hue = (nm) => (nm < 440 ? 265 : nm < 490 ? 240 - (nm - 440) * 0.8 : nm < 580 ? 175 - (nm - 490) * 1.28 : nm < 645 ? 60 - (nm - 580) * 0.9 : 0);
function spectra() {
  const [c, g] = paper('EMISSION SPECTRA'), X = (nm) => 270 + ((nm - 390) / 320) * 960;
  g.textAlign = 'left'; LINES.forEach(([name, L], i) => {
    const y = 96 + i * 108; g.fillStyle = '#d9e9f5'; g.font = '600 26px "Chakra Petch", sans-serif'; g.fillText(name, 50, y + 50); g.fillStyle = '#020409'; g.fillRect(270, y, 960, 82);
    for (const nm of L) for (const [w, a] of [[22, 0.16], [10, 0.4], [4, 1]]) { g.fillStyle = `hsla(${hue(nm)},100%,${w === 4 ? 68 : 55}%,${a})`; g.fillRect(X(nm) - w / 2, y, w, 82); }
  });
  for (let nm = 400; nm <= 700; nm += 2) { g.fillStyle = `hsl(${hue(nm)},95%,55%)`; g.fillRect(X(nm), 648, 7, 26); } g.fillStyle = '#a9cfe0'; g.textAlign = 'center'; g.font = '600 20px "Chakra Petch", sans-serif'; for (let nm = 400; nm <= 700; nm += 50) g.fillText(`${nm} nm`, X(nm), 706);
  return c;
}
// B: a wall's own batch (decor.js onWall), 0 in the middle of the chart
export function wallChart(B, D, kind, w = 3.5) {
  const h = (w * 760) / 1296, map = new THREE.CanvasTexture(kind === 'table' ? table() : spectra()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const box = (m) => roundRectShape(-w / 2 - m, -h / 2 - m, w / 2 + m, h / 2 + m, 0.05 + m);
  B.add(D.gun, extrude(box(0.2), 0.12, 0.04), 0, 0, 0.12).add(D.ivory, extrude(box(0.12), 0.1, 0.03), 0, 0, 0.2);
  const o = box(0.05).getPoints(8).map((p) => new THREE.Vector3(p.x, p.y, 0.345)); if (o[0].distanceTo(o.at(-1)) < 1e-4) o.pop(); B.add(D.gold, line(o, 0.016, true));
  const mat = screenMat(map, 1); mat.transparent = false; mat.depthWrite = true; mat.color.setScalar(0.8);
  B.add(mat, new THREE.PlaneGeometry(w, h), 0, 0, 0.35);
}
