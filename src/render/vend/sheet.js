import * as THREE from 'three';
import { GOODS } from '../../data/vending.js';
import { lean } from '../lean.js';

// WHAT IS PRINTED ON THE VENDING MACHINES, all on one sheet: the labels of what they sell, their lit signs, price tags with
// their buttons, the panel you pay at. Our own brands and drawing. And a second sheet, as big: how much light each gives.
export const SIZE = [2048, 1536];
const JP = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif', EN = '"Arial Black", "Segoe UI", sans-serif';
export const SWATCH = { white: '#f5f3ea', steel: '#c3cad6', dark: '#14151c', ink: '#0b0b11', lamp: '#ffffff', green: '#8fd11f', aqua: '#9fe9ff', mint: '#22e0bd', red: '#ff3524', blue: '#1677ff', cream: '#fff3cf', brown: '#4a2616', gold: '#ffb31a', rice: '#fffdf4', nori: '#15201b', bread: '#f7c64a', crust: '#c07a1c', orange: '#ff6a13', silver: '#dfe5ee', led: '#5dffa6', navy: '#2a1a78', yellow: '#ffdc1e', wine: '#6a0f24', lining: '#e6f6ff', neonA: '#25e6ff', neonB: '#ff2f8e', neonC: '#d8ff1f' };
const IDS = Object.keys(GOODS), SW = Object.keys(SWATCH);
// x, y, w, h on the sheet, and its light
export const CELLS = { head: [800, 240, 640, 80, 0.95], headB: [800, 324, 640, 80, 0.95], headSnack: [800, 408, 640, 80, 0.95], headCard: [1444, 240, 600, 80, 0.95], back: [1444, 330, 240, 130, 1],
  panel: [0, 500, 440, 400, 0.4], panelB: [444, 500, 440, 400, 0.4], panelSnack: [888, 500, 440, 400, 0.4], panelCard: [1332, 500, 440, 400, 0.45], pay: [1780, 500, 200, 300, 0.12], keys: [1690, 330, 200, 160, 0.3],
  flap: [0, 904, 440, 116, 0], vent: [450, 904, 200, 116, 0], shelf0: [660, 904, 640, 50, 0.9], shelf2: [660, 960, 640, 50, 0.9], shelf1: [1680, 904, 364, 50, 0.9], dial: [1690, 0, 220, 220, 0.25] };
// (the side's stickers, the slanted signs on top, the lit backs, and loose stickers)
Object.assign(CELLS, { side: [0, 1030, 230, 500, 0.12], sideB: [236, 1030, 230, 500, 0.12], top: [480, 1030, 760, 150, 1], topB: [480, 1186, 760, 150, 1], topSnack: [480, 1342, 760, 150, 1], topCard: [1250, 1342, 760, 150, 1], backA: [1250, 1030, 390, 250, 1], backSnack: [1650, 1030, 390, 250, 1], st0: [1250, 1288, 110, 50, 0.2], st1: [1366, 1288, 110, 50, 0.2], st2: [1482, 1288, 110, 50, 0.2], st3: [1598, 1288, 110, 50, 0.2], backCard: [1716, 1288, 320, 50, 1] });
IDS.forEach((id, i) => { CELLS[id] = [i * 164, 0, 160, 224, 0.58]; });
for (let i = 0; i < 6; i++) CELLS[`pack${i}`] = [i * 132, 240, 128, 176, 0.5];
for (let i = 0; i < 4; i++) CELLS[`rack${i}`] = [1310, 904 + i * 29, 360, 28, 0.9];
SW.forEach((k, i) => { CELLS[k] = [i * 27, 440, 25, 25, k === 'lamp' || k === 'led' || k.startsWith('neon') ? 1 : ['green', 'aqua', 'mint', 'red', 'blue', 'cream', 'brown', 'gold', 'rice', 'nori', 'bread', 'crust', 'orange', 'silver', 'wine'].includes(k) ? 0.52 : k === 'lining' ? 0.6 : 0]; });
// a cell's corners as the graphics card counts them: u0, v0 (its foot), u1, v1
export const uvOf = (k) => { const [x, y, w, h] = CELLS[k], e = SW.includes(k) ? 8 : 1; return [(x + e) / SIZE[0], 1 - (y + h - e) / SIZE[1], (x + w - e) / SIZE[0], 1 - (y + e) / SIZE[1]]; };

const rect = (g, c, x, y, w, h, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.closePath(); g.fill(); };
const fade = (g, a, b, x, y, w, h) => { const l = g.createLinearGradient(x, y, x, y + h); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(x, y, w, h); };
// (the look: ink round everything, lettering that leans, a hard shadow beside it, dots and slashes)
const INK = '#0b0b11', ACID = '#ffdc1e', CYAN = '#25e6ff', PINK = '#ff2f8e', LIME = '#d8ff1f', HOT = '#ff3d1a';
const punch = (g, t, x, y, size, c, { w = 400, font = JP, lean = 0.2, turn = 0, edge = INK, drop = 0.09, thick = 0.2 } = {}) => { g.save(); g.translate(x, y); g.rotate(turn); g.transform(1, 0, -lean, 1, 0, 0); g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'miter'; g.miterLimit = 2; g.fillStyle = g.strokeStyle = edge; g.lineWidth = size * thick; if (drop) { g.strokeText(t, size * drop, size * drop, w); } g.strokeText(t, 0, 0, w); g.fillStyle = c; g.fillText(t, 0, 0, w); g.restore(); };
const dots = (g, c, x, y, w, h, s = 9, up = true) => { g.fillStyle = c; for (let j = 0; j * s < h; j++) for (let i = 0; i * s < w + s; i++) { const k = (up ? j * s : h - j * s) / h; g.beginPath(); g.arc(x + i * s + (j % 2) * s * 0.5, y + j * s, s * 0.55 * k, 0, 7); g.fill(); } };
const slash = (g, c, x, y, w, h, l = 0.35) => poly(g, c, x + h * l, y, x + w + h * l, y, x + w, y + h, x, y + h);
const hazard = (g, x, y, w, h, a = ACID, b = INK) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); rect(g, b, x, y, w, h); for (let i = -1; i * h * 1.6 < w + h; i++) slash(g, a, x + i * h * 1.6, y, h * 0.8, h, 0.8); g.restore(); };
const star = (g, c, x, y, r, n = 12, k = 0.72, edge = INK) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI, q = i % 2 ? r * k : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.lineWidth = r * 0.12; g.strokeStyle = edge; g.stroke(); g.fillStyle = c; g.fill(); };
const bolt = (g, c, x, y, r) => { const P = [0.15, -1, -0.55, 0.12, -0.05, 0.12, -0.2, 1, 0.55, -0.2, 0.05, -0.2].map((v, i) => (i % 2 ? y : x) + v * r); g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 12; i += 2) g[i ? 'lineTo' : 'moveTo'](P[i], P[i + 1]); g.closePath(); g.strokeStyle = INK; g.lineWidth = r * 0.3; g.stroke(); g.fillStyle = c; g.fill(); };
// (our own pixel fellow, the cat with an aerial: the arcades' too, shopArt.js)
const CAT = ['1.........1', '11...1...11', '11111111111', '1..11111..1', '1.111.111.1', '11111111111', '.11.111.11.', '..1.....1..'];
const cat = (g, c, x, y, s) => { for (const [k, d] of [[INK, 1], [c, 0]]) { g.fillStyle = k; CAT.forEach((r, j) => [...r].forEach((q, i) => { if (q === '1') g.fillRect(x + i * s - d * s * 0.6, y + j * s - d * s * 0.6, s + 0.6 + d * s * 1.2, s + 0.6 + d * s * 1.2); })); } };
const wave = (g, c, w, y, a, h, n = 2, ph = 0) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y + h); for (let i = 0; i <= 40; i++) g.lineTo((i / 40) * w, y + Math.sin((i / 40) * Math.PI * n + ph) * a); g.lineTo(w, y + h); g.fill(); };
const text = (g, t, x, y, size, c, { w = 400, font = JP, edge, turn = 0 } = {}) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.2; g.strokeText(t, 0, 0, w); } g.fillStyle = c; g.fillText(t, 0, 0, w); g.restore(); };
const down = (g, t, x, y, size, c, o) => [...t].forEach((k, i) => text(g, k, x, y + i * size * 1.06, size, c, o));
const apple = (g, x, y, r) => { disc(g, '#c81f22', x - r * 0.38, y, r * 0.72); disc(g, '#c81f22', x + r * 0.38, y, r * 0.72); disc(g, '#e8403a', x - r * 0.44, y - r * 0.12, r * 0.52); g.strokeStyle = '#5a3418'; g.lineWidth = r * 0.14; g.beginPath(); g.moveTo(x, y - r * 0.5); g.quadraticCurveTo(x, y - r, x + r * 0.25, y - r * 1.15); g.stroke(); g.fillStyle = '#58a83a'; g.beginPath(); g.ellipse(x + r * 0.5, y - r * 0.98, r * 0.4, r * 0.18, -0.5, 0, 7); g.fill(); disc(g, 'rgba(255,255,255,0.75)', x - r * 0.62, y - r * 0.3, r * 0.14); };
const leaf = (g, c, x, y, r, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.7, 0, 0, r); g.quadraticCurveTo(-r * 0.7, 0, 0, -r); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(0, r * 0.9); g.stroke(); g.restore(); };

// the labels, each round the front half of its bottle or can: w 160, h 224
const band = (g, w, h, c) => { rect(g, INK, 0, 0, w, 9); rect(g, c, 0, 9, w, 6); rect(g, INK, 0, h - 9, w, 9); rect(g, c, 0, h - 15, w, 6); };
const inked = (g, f) => { g.save(); g.shadowColor = INK; g.shadowBlur = 0; for (const [x, y] of [[4, 0], [-4, 0], [0, 4], [0, -4], [5, 5]]) { g.shadowOffsetX = x; g.shadowOffsetY = y; f(); } g.restore(); f(); };
const LABEL = {
  apple(g, w, h) { rect(g, '#ffd21a', 0, 0, w, h); dots(g, '#ff8a00', 0, 110, w, 114, 10); slash(g, HOT, -40, 150, 260, 50, 0); inked(g, () => apple(g, w / 2, 96, 35)); punch(g, 'りんご', w / 2, 36, 32, '#fff', { w: 112, edge: INK }); punch(g, '100%', w / 2, 176, 34, '#fff', { font: EN, w: 112 }); band(g, w, h, HOT); },
  water(g, w, h) { fade(g, '#eafcff', '#4cc9ff', 0, 0, w, h); dots(g, '#1677ff', 0, 120, w, 104, 10); poly(g, INK, -6, 158, 48, 74, 79, 120, 110, 60, 168, 158); poly(g, '#1677ff', 6, 152, 49, 86, 79, 132, 110, 72, 156, 152); poly(g, '#fff', 49, 86, 64, 110, 50, 104, 36, 108); poly(g, '#fff', 110, 72, 127, 100, 110, 94, 95, 98); punch(g, '天然水', w / 2, 40, 36, '#fff', { w: 108, edge: '#0a3fb0' }); punch(g, 'ALPS', w / 2, 182, 32, '#fff', { font: EN, w: 104 }); band(g, w, h, CYAN); },
  soda(g, w, h) { rect(g, '#00c9a7', 0, 0, w, h); dots(g, '#007f86', 0, 90, w, 134, 11); star(g, ACID, w / 2, 112, 74, 14, 0.74); punch(g, 'SODA', w / 2, 114, 42, HOT, { font: EN, turn: -0.22, w: 116, edge: INK }); punch(g, 'シュワッ', w / 2, 34, 24, '#fff', { turn: -0.06, w: 104 }); bolt(g, PINK, 112, 186, 24); band(g, w, h, PINK); },
  beer(g, w, h) { rect(g, '#fff3cf', 0, 0, w, h); dots(g, '#ffb31a', 0, 90, w, 134, 11); rect(g, INK, 20, 30, 120, 132, 4); rect(g, '#14235e', 26, 36, 108, 120, 2); punch(g, '生', w / 2, 97, 88, ACID, { lean: 0, edge: INK, w: 110 }); slash(g, HOT, -20, 158, 220, 38, 0); punch(g, 'DRAFT', w / 2, 177, 26, '#fff', { font: EN, w: 104 }); band(g, w, h, '#ffb31a'); },
  coffee(g, w, h) { rect(g, '#17100e', 0, 0, w, h); dots(g, '#4a2616', 0, 60, w, 164, 11); slash(g, ACID, 10, 62, 130, 40, 0.3); punch(g, 'BLACK', w / 2, 36, 32, '#fff', { font: EN, w: 112 }); text(g, 'NO SUGAR', w / 2 + 4, 83, 20, INK, { font: EN, w: 104 }); punch(g, '珈琲', w / 2, 152, 58, '#ffb31a', { w: 112, edge: '#000' }); band(g, w, h, '#ffb31a'); },
  tea(g, w, h) { rect(g, '#0f8a3c', 0, 0, w, h); dots(g, '#06401f', 0, 80, w, 144, 11); rect(g, INK, 40, 20, 86, 166); rect(g, '#f4ffd0', 46, 26, 74, 154); down(g, '緑茶', 83, 66, 66, '#0a6a2b'); inked(g, () => { leaf(g, LIME, 30, 150, 26, -0.5); leaf(g, LIME, 134, 48, 24, 0.6); }); text(g, 'GREEN', w / 2, 198, 18, '#f4ffd0', { font: EN, w: 100 }); band(g, w, h, LIME); },
  onigiri(g, w, h) { rect(g, '#fffdf4', 0, 0, w, h); poly(g, HOT, 0, 0, w, 0, w, 70, 0, 104); punch(g, '紅鮭', w / 2, 46, 52, '#fff'); punch(g, 'おにぎり', w / 2, 128, 32, ACID, { w: 146 }); inked(g, () => { g.fillStyle = '#ff7a45'; g.beginPath(); g.ellipse(w / 2, 184, 48, 22, -0.2, 0, 7); g.fill(); }); },
  melonpan(g, w, h) { rect(g, '#7fd11f', 0, 0, w, h); dots(g, '#2f8a1a', 0, 80, w, 144, 12); punch(g, 'メロン', w / 2, 66, 46, '#fff', { w: 146 }); punch(g, 'パン!', w / 2, 126, 54, ACID, { w: 140 }); slash(g, INK, -20, 168, 220, 34, 0); text(g, 'FRESH', w / 2, 186, 24, LIME, { font: EN, w: 140 }); },
  choco(g, w, h) { rect(g, '#6a0f24', 0, 0, w, h); dots(g, '#2c0410', 0, 60, w, 164, 11); slash(g, PINK, -30, 40, 240, 52, 0.2); punch(g, 'CHOCO', w / 2, 66, 36, '#fff', { font: EN, w: 142 }); rect(g, INK, 32, 104, 98, 72, 4); for (let i = 0; i < 6; i++) { const x = 38 + (i % 3) * 29, y = 109 + Math.floor(i / 3) * 32; rect(g, '#5a2a14', x, y, 27, 30, 2); rect(g, '#a05a2a', x + 4, y + 4, 19, 19, 2); } punch(g, '濃厚', w / 2, 198, 30, ACID); },
  crisps(g, w, h) { rect(g, '#ffb400', 0, 0, w, h); for (let i = 0; i < 14; i++) poly(g, '#ff7a00', 80, 130, 80 + Math.cos(i * 0.449) * 220, 130 + Math.sin(i * 0.449) * 220, 80 + Math.cos(i * 0.449 + 0.2) * 220, 130 + Math.sin(i * 0.449 + 0.2) * 220); dots(g, '#ff3d1a', 0, 130, w, 94, 11); punch(g, 'ポテチ', w / 2, 52, 52, '#fff', { turn: -0.08, w: 142, edge: INK }); inked(g, () => { for (const [x, y, a] of [[54, 138, 0.4], [106, 126, -0.5], [82, 164, 0.1]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#ffe96a'; g.beginPath(); g.ellipse(0, 0, 32, 19, 0, 0, 7); g.fill(); g.restore(); } }); punch(g, 'うすしお', w / 2, 204, 24, LIME); },
};
const bubbles = (g, w, h, n, c) => { for (let i = 0; i < n; i++) disc(g, c, (i * 97) % w, (i * 61) % h, 6 + ((i * 7) % 5) * 5); };
function bottle(g, x, y, s, id) { // (big, for the posters: the label with a neck over it)
  rect(g, id === 'tea' ? '#a9c94a' : '#bfe7f7', x - 30 * s, y - 120 * s, 60 * s, 240 * s, 18 * s); rect(g, id === 'tea' ? '#f4eed8' : '#2b86d8', x - 14 * s, y - 146 * s, 28 * s, 24 * s, 5 * s);
  g.save(); g.beginPath(); g.rect(x - 32 * s, y - 50 * s, 64 * s, 100 * s); g.clip(); g.translate(x - 32 * s, y - 50 * s); g.scale((64 * s) / 160, (100 * s) / 224); LABEL[id](g, 160, 224); g.restore(); rect(g, 'rgba(255,255,255,0.45)', x - 24 * s, y - 104 * s, 8 * s, 208 * s, 4 * s);
}
const ART = {
  head(g, w, h) { rect(g, INK, 0, 0, w, h); slash(g, '#1677ff', -20, 0, 340, h, 0.5); dots(g, CYAN, 0, 20, 300, 60, 9); slash(g, HOT, 322, 0, 360, h, 0.5); punch(g, 'つめた〜い', 156, h / 2 + 2, 46, '#fff', { w: 270 }); punch(g, 'あったか〜い', 482, h / 2 + 2, 42, '#fff', { w: 280 }); },
  headB(g, w, h) { rect(g, ACID, 0, 0, w, h); hazard(g, 430, 0, 210, h); punch(g, 'のみもの', 216, h / 2 + 2, 58, '#fff', { w: 380 }); },
  headSnack(g, w, h) { rect(g, HOT, 0, 0, w, h); dots(g, '#ffb400', 0, 0, w, h, 11); punch(g, 'はらぺこ?', 210, h / 2 + 2, 56, '#fff', { w: 380 }); slash(g, INK, 420, 0, 240, h, 0.5); text(g, '24H', 536, h / 2 + 3, 54, LIME, { font: EN, w: 180 }); },
  headCard(g, w, h) { rect(g, '#2a1a78', 0, 0, w, h); dots(g, PINK, 0, 0, w, h, 11); punch(g, 'ミシックカード', w / 2, h / 2 + 2, 52, ACID, { w: 540 }); },
  back(g, w, h) { fade(g, '#ffffff', '#c8f2ff', 0, 0, w, h); },
  backA(g, w, h) { fade(g, '#ffffff', '#9fe9ff', 0, 0, w, h); dots(g, '#62d4ff', 0, h * 0.3, w, h * 0.7, 12); },
  backSnack(g, w, h) { fade(g, '#fff6c0', '#ffc93a', 0, 0, w, h); dots(g, '#ff9a1a', 0, h * 0.3, w, h * 0.7, 12); },
  backCard(g, w, h) { fade(g, '#8a5cff', '#ff4fa3', 0, 0, w, h); for (let i = 0; i < 9; i++) slash(g, 'rgba(255,255,255,0.16)', i * 42, 0, 18, h, 1); },
  // the slanted signs on top
  top(g, w, h) { rect(g, '#00c8e8', 0, 0, w, h); dots(g, '#1677ff', 0, 30, w, 120, 14); punch(g, 'ヒエヒエ', 330, h / 2 + 4, 118, '#fff', { w: 560 }); bolt(g, ACID, 690, h / 2, 62); },
  topB(g, w, h) { rect(g, HOT, 0, 0, w, h); dots(g, '#ffb400', 0, 30, w, 120, 14); punch(g, 'DRINK!', 330, h / 2 + 6, 112, '#fff', { font: EN, w: 560 }); cat(g, ACID, 614, 34, 10); },
  topSnack(g, w, h) { rect(g, LIME, 0, 0, w, h); dots(g, '#4fc21a', 0, 30, w, 120, 14); punch(g, 'モグモグ', 330, h / 2 + 4, 118, HOT, { w: 560, edge: INK }); star(g, PINK, 680, h / 2, 62); text(g, 'NEW', 680, h / 2 + 2, 34, '#fff', { font: EN, turn: -0.2 }); },
  topCard(g, w, h) { rect(g, PINK, 0, 0, w, h); dots(g, '#8a2cff', 0, 30, w, 120, 14); punch(g, 'LEVEL UP', 330, h / 2 + 6, 104, ACID, { font: EN, w: 580 }); bolt(g, '#fff', 696, h / 2, 60); },
  panel(g, w, h) { rect(g, '#1677ff', 0, 0, w, h); for (let i = 0; i < 7; i++) slash(g, i % 2 ? '#00c8e8' : '#0a4fd8', -160 + i * 110, 0, 62, h, 0.5); dots(g, INK, 0, 220, w, 180, 15); star(g, ACID, 322, 196, 140, 16, 0.78); inked(g, () => bottle(g, 322, 210, 1.15, 'water')); punch(g, '冷', 116, 128, 196, '#fff', { w: 210, thick: 0.14, drop: 0.06 }); punch(g, 'キンキン', 128, 282, 56, LIME, { turn: -0.08, w: 230 }); slash(g, INK, -30, 336, 300, 40, 0.5); text(g, 'ICE COLD', 120, 357, 30, '#fff', { font: EN, w: 210 }); },
  panelB(g, w, h) { rect(g, LIME, 0, 0, w, h); for (let i = 0; i < 7; i++) slash(g, i % 2 ? '#8fe01f' : '#c2f21f', -160 + i * 110, 0, 62, h, 0.5); disc(g, INK, 322, 190, 148); disc(g, HOT, 322, 190, 138); dots(g, INK, 0, 240, w, 160, 15); inked(g, () => bottle(g, 322, 210, 1.15, 'tea')); punch(g, '茶', 116, 128, 196, '#fff', { w: 210, thick: 0.14, drop: 0.06 }); punch(g, '一服どう?', 130, 282, 46, ACID, { turn: -0.08, w: 236 }); hazard(g, 0, 352, w, 48); },
  panelSnack(g, w, h) { rect(g, HOT, 0, 0, w, h); for (let i = 0; i < 18; i++) poly(g, '#ffb400', 220, 200, 220 + Math.cos(i * 0.349) * 400, 200 + Math.sin(i * 0.349) * 400, 220 + Math.cos(i * 0.349 + 0.17) * 400, 200 + Math.sin(i * 0.349 + 0.17) * 400); punch(g, 'パリッ!', 210, 300, 96, LIME, { turn: -0.12, w: 380 }); },
  panelCard(g, w, h) { rect(g, '#2a1a78', 0, 0, w, h); for (let i = 0; i < 18; i++) poly(g, '#4a2cc8', 220, 190, 220 + Math.cos(i * 0.349) * 400, 190 + Math.sin(i * 0.349) * 400, 220 + Math.cos(i * 0.349 + 0.17) * 400, 190 + Math.sin(i * 0.349 + 0.17) * 400); [-0.28, 0.28, 0].forEach((a, i) => { g.save(); g.translate(w / 2 + a * 343, 176 + Math.abs(a) * 64); g.rotate(a); g.translate(-70, -96); rect(g, INK, -6, -6, 152, 205); g.scale(1.09, 1.09); pack(g, [3, 1, 2][i], 128, 176); g.restore(); }); punch(g, '全12種!', 104, 52, 56, ACID, { turn: -0.1, w: 200 }); slash(g, INK, -30, 312, 540, 64, 0.5); punch(g, '集めて強くなれ', w / 2, 345, 46, '#fff', { w: 400 }); },
  // what has been stuck on its sides
  side(g, w, h) { rect(g, INK, 0, 0, w, h); dots(g, '#2a2c3a', 0, 0, w, h, 16); punch(g, '冷', w / 2, 120, 190, CYAN, { edge: '#000', thick: 0.1, w: 210 }); hazard(g, 0, 236, w, 34); g.save(); g.translate(72, 340); g.rotate(-0.2); rect(g, '#fff', -62, -44, 124, 88, 8); rect(g, PINK, -56, -38, 112, 76, 4); cat(g, '#fff', -44, -32, 8); g.restore(); star(g, LIME, 164, 404, 52); punch(g, '24h', 164, 406, 34, '#fff', { font: EN, w: 90, turn: -0.15 }); g.save(); g.translate(80, 452); g.rotate(0.1); rect(g, ACID, -66, -22, 132, 44, 4); text(g, 'NO SLEEP', 0, 2, 24, INK, { font: EN, w: 118 }); g.restore(); },
  sideB(g, w, h) { rect(g, HOT, 0, 0, w, h); dots(g, INK, 0, 200, w, 300, 16); g.save(); g.translate(w / 2 + 6, 250); g.rotate(-Math.PI / 2); punch(g, 'POWER', 0, 0, 128, '#fff', { font: EN, w: 470, thick: 0.14 }); g.restore(); bolt(g, ACID, 48, 70, 54); g.save(); g.translate(170, 440); g.rotate(-0.16); rect(g, '#fff', -50, -38, 100, 76, 8); rect(g, CYAN, -45, -33, 90, 66, 4); cat(g, INK, -38, -28, 7); g.restore(); },
  st0(g, w, h) { rect(g, '#fff', 0, 0, w, h); rect(g, PINK, 4, 4, w - 8, h - 8); punch(g, 'うまい!', w / 2, h / 2, 30, '#fff', { w: 92 }); },
  st1(g, w, h) { rect(g, '#fff', 0, 0, w, h); rect(g, INK, 4, 4, w - 8, h - 8); cat(g, LIME, 33, 8, 4); },
  st2(g, w, h) { hazard(g, 0, 0, w, h); rect(g, ACID, 8, 11, w - 16, h - 22); text(g, '充電OK', w / 2, h / 2 + 1, 24, INK, { w: 88 }); },
  st3(g, w, h) { rect(g, '#fff', 0, 0, w, h); rect(g, CYAN, 4, 4, w - 8, h - 8); punch(g, 'GO!', w / 2, h / 2 + 1, 32, '#fff', { font: EN, w: 90 }); },
  pay(g, w, h) { rect(g, '#23252f', 0, 0, w, h); hazard(g, 0, 288, w, 12); rect(g, '#14161d', 20, 16, 160, 44, 6); text(g, '￥  140', 100, 39, 30, '#58ffa0', { font: 'monospace' }); rect(g, HOT, 20, 76, 160, 92, 10); g.strokeStyle = '#fff'; g.lineWidth = 7; for (const r of [14, 28, 42]) { g.beginPath(); g.arc(70, 122, r, -0.8, 0.8); g.stroke(); } text(g, 'IC', 48, 122, 34, '#fff', { font: EN }); text(g, 'タッチ', 142, 148, 18, '#fff'); rect(g, '#000', 20, 184, 96, 20, 4); rect(g, '#58ffa0', 24, 208, 88, 5, 2); text(g, '千円札', 68, 228, 17, '#fff'); rect(g, '#8a93a0', 136, 184, 44, 44, 22); rect(g, '#14161d', 154, 190, 8, 32, 3); disc(g, '#d8342c', 158, 256, 16); text(g, '返却', 158, 280, 15, '#fff'); rect(g, '#14161d', 20, 246, 96, 38, 8); rect(g, '#3a404d', 28, 252, 80, 10, 4); },
  keys(g, w, h) { rect(g, '#20242e', 0, 0, w, h); rect(g, '#0c0e13', 14, 10, 172, 34, 5); text(g, 'B 4', 100, 28, 24, '#58ffa0', { font: 'monospace' }); ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C'].forEach((k, i) => { const x = 14 + (i % 4) * 44, y = 54 + Math.floor(i / 4) * 34; rect(g, i % 4 === 3 ? '#ffd23e' : '#eef1f5', x, y, 38, 28, 5); text(g, k, x + 19, y + 15, 19, '#1b1e27', { font: EN }); }); },
  flap(g, w, h) { rect(g, '#1b1d26', 0, 0, w, h); slash(g, ACID, 250, 0, 300, h, 0.4); rect(g, 'rgba(255,255,255,0.16)', 0, 0, w, 7); text(g, 'とりだし口', 130, 60, 36, '#fff', { w: 220 }); text(g, 'PUSH', 356, 60, 46, INK, { font: EN, w: 150 }); },
  vent(g, w, h) { rect(g, '#c6ccd6', 0, 0, w, h); for (let y = 8; y < h; y += 14) { rect(g, '#4a505c', 10, y, w - 20, 6, 3); } },
  dial(g, w, h) { rect(g, '#f5f7fa', 0, 0, w, h); disc(g, '#ff4fa3', 110, 110, 100); disc(g, '#ffd1e6', 110, 110, 86); for (let i = 0; i < 3; i++) { g.save(); g.translate(110, 110); g.rotate(i * 2.094); g.strokeStyle = '#ff4fa3'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 66, 0.2, 1.5); g.stroke(); poly(g, '#ff4fa3', -8, 50, -8, 84, 14, 66); g.restore(); } },
};
const tags = (ids, red) => (g, w, h) => { rect(g, INK, 0, 0, w, h); const d = w / ids.length; ids.forEach((id, i) => { const x = i * d; rect(g, red ? HOT : '#1677ff', x + 3, 3, d - 6, 19, 2); text(g, red ? 'あったか〜い' : 'つめた〜い', x + d / 2, 13, 13, '#fff', { w: d - 12 }); text(g, `${GOODS[id].price}cr`, x + d * 0.33, 36, 20, ACID, { font: EN, w: d * 0.5 }); rect(g, red ? '#ff5a46' : '#2fb0ff', x + d * 0.62, 27, d * 0.3, 18, 9); rect(g, 'rgba(255,255,255,0.8)', x + d * 0.67, 30, d * 0.2, 4, 2); }); };
// what stands on each shelf of the drinks machine, from the top; and on the snack machine's
export const SHELVES = [['water', 'water', 'tea', 'tea', 'soda', 'soda', 'water'], ['apple', 'apple', 'soda', 'tea', 'beer', 'beer', 'beer'], ['coffee', 'coffee', 'coffee', 'tea', 'tea', 'apple', 'apple']];
export const RACKS = [['crisps', 'crisps', 'crisps', 'crisps'], ['melonpan', 'melonpan', 'melonpan', 'melonpan'], ['choco', 'choco', 'choco', 'choco', 'choco'], ['onigiri', 'onigiri', 'onigiri', 'onigiri']];
SHELVES.forEach((row, j) => { ART[`shelf${j}`] = (g, w, h) => { g.scale(w / 640, h / 50); tags(row, j === 2)(g, 640, 50); }; });
RACKS.forEach((row, j) => { ART[`rack${j}`] = (g, w, h) => { rect(g, INK, 0, 0, w, h); const d = w / row.length; row.forEach((id, i) => { text(g, `${'ABCD'[j]}${i + 1}`, i * d + d * 0.24, h / 2 + 1, 19, LIME, { font: EN }); text(g, `${GOODS[id].price}cr`, i * d + d * 0.66, h / 2 + 1, 15, '#fff', { font: EN, w: d * 0.52 }); }); }; });
const PACKS = [[HOT, '#ffb400', '力'], ['#00b86a', LIME, '走'], ['#1677ff', CYAN, '守'], ['#7a1cff', PINK, '影'], ['#ff8a00', ACID, '気'], [PINK, '#ffb0e0', '癒']];
function pack(g, i, w, h) { if (STRIP) { const q = STRIP.width / 6; g.drawImage(STRIP, (i % 6) * q, 0, q, STRIP.height, 0, 0, w, h); return; } const [a, b, t] = PACKS[i % 6]; g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); rect(g, a, 0, 0, w, h); for (let k = 0; k < 9; k++) poly(g, b, w / 2, h * 0.5, w / 2 + Math.cos(k * 0.7) * 170, h * 0.5 + Math.sin(k * 0.7) * 170, w / 2 + Math.cos(k * 0.7 + 0.32) * 170, h * 0.5 + Math.sin(k * 0.7 + 0.32) * 170); dots(g, INK, 0, h * 0.62, w, h * 0.38, 10); for (const y of [0, h - 14]) { rect(g, '#eef1f5', 0, y, w, 14); for (let x = 4; x < w; x += 8) rect(g, '#8d97a6', x, y + 2, 3, 10); } punch(g, t, w / 2, h * 0.47, 92, '#fff', { thick: 0.16, w: 120 }); slash(g, INK, -10, h * 0.76, w + 20, 24, 0); text(g, 'MYTHICS', w / 2, h * 0.76 + 13, 19, b, { font: EN, w: w - 20 }); g.lineWidth = 6; g.strokeStyle = INK; g.strokeRect(0, 0, w, h); g.restore(); }
for (let i = 0; i < 6; i++) ART[`pack${i}`] = (g, w, h) => pack(g, i, w, h);

// (the packs' real pictures, shot by scripts/card-lab, come over the drawn ones when they are here)
let STRIP = null;
let SHEET = null;
// → { map, glow }, made once
export function vendSheet(k = lean() ? 0.5 : 1) {
  if (SHEET) return SHEET;
  const make = () => { const c = document.createElement('canvas'); c.width = SIZE[0] * k; c.height = SIZE[1] * k; const g = c.getContext('2d'); g.scale(k, k); return [c, g]; }, [c, g] = make(), [l, e] = make();
  rect(g, '#f5f7fa', 0, 0, ...SIZE); rect(e, '#000', 0, 0, ...SIZE);
  for (const [n, [x, y, w, h, lit]] of Object.entries(CELLS)) {
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (SWATCH[n]) rect(g, SWATCH[n], 0, 0, w, h); else (LABEL[n] || ART[n])(g, w, h); g.restore();
    if (lit) { e.globalAlpha = lit; e.drawImage(c, x * k, y * k, w * k, h * k, x, y, w, h); e.globalAlpha = 1; }
  }
  for (const [x, y, w, h] of [[1800, 516, 160, 44], [1804, 708, 88, 5]]) e.drawImage(c, x * k, y * k, w * k, h * k, x, y, w, h); // (the figures you pay by, and the slot's lamp)
  const tex = (q) => { const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.name = 'vend-sheet'; return t; };
  return (SHEET = { map: tex(c), glow: tex(l), c, l, k });
}
// their pictures, all six in a strip, once a card machine is made (a street has none)
let asked = false;
export async function packsIn() {
  if (asked || typeof Image === 'undefined') return; asked = true;
  try {
    const p = new Image(); p.src = `${import.meta.env.BASE_URL}vend/foils.webp`; await p.decode(); STRIP = p; const { c, l, k, map, glow } = vendSheet(), g = c.getContext('2d'), e = l.getContext('2d');
  const one = (n) => { const [x, y, w, h, lit] = CELLS[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); ART[n](g, w, h); g.restore(); e.fillStyle = '#000'; e.fillRect(x, y, w, h); e.globalAlpha = lit; e.drawImage(c, x * k, y * k, w * k, h * k, x, y, w, h); e.globalAlpha = 1; };
    for (let i = 0; i < 6; i++) one(`pack${i}`); one('panelCard'); map.needsUpdate = glow.needsUpdate = true;
  } catch { asked = false; } // (without them: as drawn)
}
