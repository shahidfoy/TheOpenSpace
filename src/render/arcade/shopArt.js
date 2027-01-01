// WHAT THE FOUR SHOPS ARE PAINTED WITH: their boards and signs, the rooms seen through their fronts, and the walls and floors
// inside. After photographs of the real ones (data/arcades.js), in our own drawing: the names in plain lettering, no logos.
import * as THREE from 'three';
import { fit, texture } from './attract.js';

const JP = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif', EN = '"Arial Black", "Segoe UI", sans-serif', ROUND = '"Arial Rounded MT Bold", "Hiragino Maru Gothic ProN", "Arial Black", sans-serif';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.closePath(); g.fill(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const fade = (g, x, y, w, h, a, b, across = false) => { const l = g.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(x, y, w, h); };
const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const STRIPES = ['#e8262c', '#ffd21f', '#1fa45a', '#1d8fe8', '#0f3f9c'];
const stripes = (g, x, y, w, h, n = 5, slant = 0.9) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const s = w / n; for (let i = -2; i < n + 2; i++) poly(g, STRIPES[(i + 10) % 5], x + i * s, y + h, x + (i + 0.62) * s, y + h, x + (i + 0.62) * s + h * slant, y, x + i * s + h * slant, y); g.restore(); };
// our own little pixel fellow, a cat with an aerial
const CAT = ['1.........1', '11...1...11', '11111111111', '1..11111..1', '1.111.111.1', '11111111111', '.11.111.11.', '..1.....1..'];
const cat = (g, c, x, y, s) => { g.fillStyle = c; CAT.forEach((r, j) => [...r].forEach((q, i) => { if (q === '1') g.fillRect(x + i * s, y + j * s, s + 0.6, s + 0.6); })); };
// a crane machine from the front: what most of a game centre in Shibuya is
function crane(g, x, y, w, h, [body, skirt, glow, head], r) {
  const T = ['#ff8fb4', '#ffe27a', '#8fd8ff', '#c7a6ff', '#a5ecA0', '#ffffff', '#ff9f63', '#6fa8ff'], gy = y + h * 0.13, gh = h * 0.5;
  rect(g, body, x, y, w, h); fade(g, x, y + h * 0.5, w, h * 0.5, 'rgba(60,50,100,0)', 'rgba(60,50,100,0.35)'); rect(g, head, x, y, w, h * 0.12); rect(g, 'rgba(255,255,255,0.75)', x + w * 0.1, y + h * 0.035, w * 0.8, h * 0.05);
  fade(g, x + w * 0.06, gy, w * 0.88, gh, '#ffffff', glow);
  for (let s = 0; s < 3; s++) { const by = gy + gh * (0.36 + s * 0.31); rect(g, 'rgba(60,70,120,0.25)', x + w * 0.06, by, w * 0.88, 2); const kind = T[Math.floor(r() * 8)], n = 4 + Math.floor(r() * 2), d = (w * 0.82) / n;
    for (let i = 0; i < n; i++) { const c = r() < 0.7 ? kind : T[Math.floor(r() * 8)], px = x + w * 0.09 + (i + 0.5) * d, R = Math.min(d * 0.46, gh * 0.12); disc(g, 'rgba(40,40,90,0.18)', px + 2, by - R * 0.7, R); disc(g, c, px, by - R, R); disc(g, c, px - R * 0.65, by - R * 1.85, R * 0.36); disc(g, c, px + R * 0.65, by - R * 1.85, R * 0.36); rect(g, '#2a2440', px - R * 0.42, by - R * 1.15, R * 0.2, R * 0.24); rect(g, '#2a2440', px + R * 0.25, by - R * 1.15, R * 0.2, R * 0.24); } }
  rect(g, '#8d93a8', x + w * 0.48, gy, w * 0.04, gh * 0.13); rect(g, '#dfe3ee', x + w * 0.4, gy + gh * 0.12, w * 0.2, gh * 0.05);
  poly(g, 'rgba(255,255,255,0.3)', x + w * 0.62, gy, x + w * 0.76, gy, x + w * 0.5, gy + gh, x + w * 0.36, gy + gh);
  rect(g, body, x + w * 0.485, gy, w * 0.02, 0); fade(g, x, y + h * 0.63, w, h * 0.07, '#ffffff', '#cfd2de'); disc(g, '#ff3b3b', x + w * 0.26, y + h * 0.655, w * 0.035); disc(g, '#ffd23e', x + w * 0.4, y + h * 0.655, w * 0.03);
  fade(g, x + w * 0.08, y + h * 0.74, w * 0.84, h * 0.17, skirt, skirt); rect(g, 'rgba(25,20,45,0.8)', x + w * 0.56, y + h * 0.75, w * 0.3, h * 0.13); rect(g, 'rgba(20,18,40,0.55)', x, y + h * 0.96, w, h * 0.04);
  rect(g, 'rgba(30,25,60,0.35)', x, y, Math.max(1, w * 0.015), h); rect(g, 'rgba(30,25,60,0.35)', x + w - Math.max(1, w * 0.015), y, Math.max(1, w * 0.015), h);
}

// ───────────────────────────── the boards outside ─────────────────────────────
export const BOARDS = {
  gigoBand() { // the white lit band: stripes at one end, blue letters
    const [c, g] = canvas(2048, 480); fade(g, 0, 0, 2048, 480, '#f1f3f4', '#e2e8ee'); stripes(g, 0, 0, 760, 480, 6, 1.5); poly(g, '#eceff1', 560, 0, 900, 0, 900, 480, 40, 480); poly(g, '#1fa45a', 420, 480, 520, 480, 860, 150, 760, 150); poly(g, '#ffd21f', 250, 480, 380, 480, 700, 170, 570, 170); poly(g, '#e8262c', 60, 480, 210, 480, 520, 180, 370, 180);
    stripes(g, 1880, 0, 168, 480, 2, 0.8); fit(g, 'GiGO', 1330, 262, 900, 400, { font: ROUND, fill: '#1467e0' }); g.fillStyle = 'rgba(20,40,90,0.05)'; for (let y = 0; y < 480; y += 8) g.fillRect(0, y, 2048, 2); return texture(c);
  },
  gigoPillar() { // a lit panel by the door: a line, and an arrow in at it
    const [c, g] = canvas(360, 1024); rect(g, '#f3f4f4', 0, 0, 360, 1024); poly(g, '#1fa45a', 200, 0, 360, 0, 360, 190); poly(g, '#ffd21f', 0, 0, 130, 0, 0, 130); [...'ゲームで'].forEach((t, i) => fit(g, t, 255, 200 + i * 122, 130, 118, { font: JP, fill: '#15161c' })); [...'あそぼう!'].forEach((t, i) => fit(g, t, 112, 150 + i * 112, 120, 106, { font: JP, fill: '#15161c' }));
    poly(g, '#e8262c', 30, 868, 160, 730, 160, 806, 330, 720, 330, 850, 160, 916, 160, 990); fit(g, 'GiGO', 262, 962, 140, 62, { font: ROUND, fill: '#1467e0' }); return texture(c);
  },
  gigoFloors() { // the small boards by the stairs
    const [c, g] = canvas(256, 512); rect(g, '#15161b', 0, 0, 256, 512); ['3F  PRINT', '2F  MUSIC', '1F  CRANE'].forEach((t, i) => { rect(g, '#f4f5f6', 18, 60 + i * 140, 220, 112); stripes(g, 18, 60 + i * 140, 54, 112, 2); fit(g, t, 156, 98 + i * 140, 150, 34, { fill: '#15161c' }); fit(g, 'GiGO', 156, 144 + i * 140, 120, 30, { font: ROUND, fill: '#1467e0' }); }); return texture(c);
  },
  gigoStack() { // the boards up the corner of the building, one over another: what is on its floors
    const [c, g] = canvas(1024, 2560), L = [['カラオケ', 'KARAOKE  4F – 6F', '#ffd21f', '#e8262c'], ['プリントシール', 'PHOTO  3F', '#ff5fa2', '#ffffff'], ['たい焼き', 'SNACKS  2F', '#7a3b1e', '#ffe9b8'], ['クレーンゲーム', 'CRANES  1F – 3F', '#1d8fe8', '#ffffff']]; rect(g, '#20232a', 0, 0, 1024, 2560);
    rect(g, '#f4f5f6', 20, 20, 984, 560); stripes(g, 20, 20, 984, 130, 9, 0.9); fit(g, 'GiGO', 512, 360, 860, 330, { font: ROUND, fill: '#1467e0' }); L.forEach(([a, b, k, t], i) => { const y = 600 + i * 490; fade(g, 20, y, 984, 470, k, k); poly(g, 'rgba(255,255,255,0.13)', 20, y + 470, 420, y, 640, y, 240, y + 470); fit(g, a, 512, y + 180, 900, 210, { font: JP, fill: t }); fit(g, b, 512, y + 375, 820, 100, { fill: t }); }); return texture(c);
  },
  adoresGlass() { // the green glass wall over it: the sky in most of it, somebody at work behind the rest
    const [c, g] = canvas(2048, 1856), r = dice(41), nx = 16, ny = 7, a = 2048 / nx, b = 1856 / ny; fade(g, 0, 0, 2048, 1856, '#8fc9c2', '#2f6a66');
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * a, y = j * b, lit = r() < 0.34; rect(g, `rgba(${lit ? '255,255,255' : '10,40,45'},${r() * 0.12})`, x, y, a, b);
      if (lit) { fade(g, x, y, a, b * 0.8, '#f3f7de', '#9fc4a8'); for (let k = 0; k < 2; k++) rect(g, '#ffffff', x + a * (0.14 + k * 0.42), y + 16, a * 0.3, 9); rect(g, 'rgba(40,70,70,0.55)', x + r() * a * 0.5, y + b * 0.5, a * (0.2 + r() * 0.3), b * 0.3); if (r() < 0.4) rect(g, 'rgba(235,240,230,0.85)', x, y, a, b * (0.2 + r() * 0.3)); } fade(g, x, y + b * 0.8, a, b * 0.2, '#2c5f5a', '#1f4744'); }
    for (let i = 0; i < 9; i++) { const x = r() * 2300 - 200, q = 50 + r() * 170; poly(g, 'rgba(225,255,250,0.10)', x, 0, x + q, 0, x + q - 520, 1856, x - 520, 1856); } return texture(c);
  },
  taitoHead() { const [c, g] = canvas(1536, 288); fade(g, 0, 0, 1536, 288, '#e4212b', '#c50f1a'); cat(g, '#f6f1ea', 70, 66, 19); fit(g, 'TAITO STATION', 920, 152, 1160, 150, { fill: '#f6f1ea' }); return texture(c); },
  taitoWall() { // the red wall: our cat, a big word, and what is on which floor
    const [c, g] = canvas(896, 1280); fade(g, 0, 0, 896, 1280, '#e4212b', '#c50f1a'); cat(g, '#f6f1ea', 240, 120, 38); fit(g, 'GAME', 448, 580, 760, 270, { fill: '#f6f1ea' }); fit(g, 'TAITO STATION', 448, 752, 690, 90, { fill: '#f6f1ea' });
    ['1F', 'B1F'].forEach((t, i) => fit(g, t, i ? 560 : 150, 880, 120, 46, { fill: '#f6f1ea' })); ['CRANE', 'MUSIC', 'VIDEO', 'RACING'].forEach((t, i) => { const x = i ? 262 + (i - 1) * 200 : 60; rect(g, '#f6f1ea', x, 920, 180, 210); const m = x + 90, k = '#d81420';
      if (i === 0) { rect(g, k, m - 44, 945, 88, 12); rect(g, k, m - 5, 957, 10, 40); poly(g, k, m - 34, 997, m + 34, 997, m + 34, 1040, m + 20, 1040, m + 20, 1012, m - 20, 1012, m - 20, 1040, m - 34, 1040); disc(g, k, m, 1062, 16); } if (i === 1) { disc(g, k, m, 1010, 48); disc(g, '#f6f1ea', m, 1010, 34); rect(g, k, m - 60, 955, 14, 70); rect(g, k, m + 46, 955, 14, 70); }
      if (i === 2) { rect(g, k, m - 48, 950, 96, 70); rect(g, '#f6f1ea', m - 36, 961, 72, 46); rect(g, k, m - 58, 1030, 116, 16); rect(g, k, m - 40, 1046, 80, 36); } if (i === 3) { disc(g, k, m, 1010, 50); disc(g, '#f6f1ea', m, 1010, 36); rect(g, k, m - 44, 1004, 88, 12); rect(g, k, m - 6, 1010, 12, 44); } fit(g, t, m, 1106, 160, 32, { fill: k }); }); return texture(c);
  },
  taitoBoard() { // the yellow one over the way in
    const [c, g] = canvas(1536, 440); rect(g, '#15120c', 0, 0, 1536, 440); rect(g, '#ffd215', 16, 16, 1504, 408); fit(g, '渋谷でゲーム!', 768, 180, 980, 190, { font: JP, fill: '#15120c' }); rect(g, '#15120c', 230, 318, 1076, 72); fit(g, '▼ タイトーステーション 渋谷店 ▼', 768, 355, 1000, 48, { font: JP, fill: '#ffd215' });
    for (const x of [140, 1396]) { rect(g, '#15120c', x - 66, 60, 132, 200); rect(g, '#ffd215', x - 52, 92, 104, 86); rect(g, '#15120c', x - 4, 92, 8, 26); rect(g, '#15120c', x - 22, 116, 44, 9); disc(g, '#15120c', x - 20, 160, 15); disc(g, '#15120c', x + 18, 160, 15); rect(g, '#ffd215', x - 40, 196, 30, 12); rect(g, '#ffd215', x + 8, 204, 34, 40); } return texture(c);
  },
  taitoStrip() { const [c, g] = canvas(2048, 176); rect(g, '#ecebe8', 0, 0, 2048, 176); rect(g, '#d81420', 330, 0, 1390, 176); fit(g, 'B1F', 165, 92, 240, 100, { fill: '#d81420' }); fit(g, '1F', 1884, 92, 240, 100, { fill: '#d81420' }); cat(g, '#f6f1ea', 450, 36, 13); fit(g, 'TAITO STATION', 1130, 92, 1000, 106, { fill: '#f6f1ea' }); return texture(c); },
  taitoStand() { const [c, g] = canvas(256, 448); rect(g, '#1a1a1f', 0, 0, 256, 448); fade(g, 14, 14, 228, 360, '#e4212b', '#ff9a1f'); cat(g, '#fff', 62, 60, 12); fit(g, 'クレーンゲーム', 128, 220, 210, 46, { font: JP }); fit(g, '1 PLAY  ¥100', 128, 290, 200, 36, { fill: '#ffe35a' }); return texture(c); },
  estFloors() { // the building's lit list of floors, on its stone pillar
    const [c, g] = canvas(320, 1024), L = [['1F / 7F', 'ゲーム', 0], ['8F', 'ダーツ', '#e0247c'], ['8F', '卓球', '#19a08c'], ['6F', 'ビリヤード', '#2c5fd0'], ['B1', 'ボウリング', '#7a3bd0']]; rect(g, '#8f9296', 0, 0, 320, 1024);
    L.forEach(([a, b, k], i) => { const y = 12 + i * 202; rect(g, '#f7f8f6', 12, y, 296, 190); fit(g, a, 82, y + 28, 110, 30, { fill: '#55585e' }); fit(g, b, 220, y + 28, 150, 30, { font: JP, fill: '#55585e' }); if (!k) { fit(g, 'GiGO', 104, y + 118, 150, 66, { font: ROUND, fill: '#1467e0' }); stripes(g, 200, y + 62, 100, 116, 3); } else { rect(g, '#24262c', 20, y + 58, 280, 122); disc(g, k, 222, y + 118, 46); disc(g, '#ffffffaa', 222, y + 118, 24); disc(g, k, 222, y + 118, 12); } }); return texture(c);
  },
  estSign() { const [c, g] = canvas(512, 320); rect(g, '#f2b414', 0, 0, 512, 320); rect(g, '#1b1a18', 74, 44, 364, 232); fit(g, 'EST', 256, 168, 300, 190, { font: 'Georgia, serif', fill: '#f2b414' }); return texture(c); },
  gigoLintel() { const [c, g] = canvas(1536, 192); rect(g, '#f2f3f3', 0, 0, 1536, 192); stripes(g, 0, 0, 300, 192, 4, 1); fit(g, 'GiGO', 560, 104, 420, 150, { font: ROUND, fill: '#1467e0' }); fit(g, '渋谷宮益坂', 1010, 100, 420, 86, { font: JP, fill: '#23262e' }); fit(g, '1F・7F', 1370, 100, 230, 82, { font: JP, fill: '#e33126' }); return texture(c); },
  adoresScreen() { // the big screen: ours says who it is
    const [c, g] = canvas(1536, 912); fade(g, 0, 0, 1536, 912, '#f4f5f7', '#dfe3ea'); g.strokeStyle = '#8b8e96'; g.lineWidth = 62; g.beginPath(); g.arc(768, 330, 128, 0, 7); g.stroke(); rect(g, '#8b8e96', 836, 440, 90, 60); fit(g, 'アドアーズ', 768, 690, 1160, 220, { font: JP, fill: '#d8202c' }); g.fillStyle = 'rgba(30,40,80,0.045)'; for (let y = 0; y < 912; y += 6) g.fillRect(0, y, 1536, 2); return texture(c);
  },
  adoresMap() { // grey, with the crossing on it
    const [c, g] = canvas(768, 912); rect(g, '#b9bcc2', 0, 0, 768, 912); g.save(); g.translate(400, 520); g.rotate(-0.6); rect(g, '#8e9299', -90, -900, 180, 1800); rect(g, '#8e9299', -900, -90, 1800, 180); for (const [x, y, t] of [[0, -190, 0], [0, 190, 0], [-190, 0, 1], [190, 0, 1]]) for (let i = -3; i <= 3; i++) rect(g, '#f2f3f5', x + (t ? -34 : i * 25 - 8), y + (t ? i * 25 - 8 : -34), t ? 68 : 16, t ? 16 : 68); g.restore();
    g.save(); g.translate(250, 250); g.rotate(-0.12); fit(g, '渋谷', 0, 0, 380, 210, { font: JP, fill: '#2a2c33' }); g.restore(); fit(g, 'SHIBUYA', 520, 830, 380, 74, { fill: '#2a2c33' }); poly(g, '#d8202c', 0, 0, 768, 0, 768, 70, 0, 96); return texture(c);
  },
  adoresHead() { const [c, g] = canvas(2048, 150); rect(g, '#d8dade', 0, 0, 2048, 150); g.save(); g.transform(1, 0, -0.18, 1, 14, 0); fit(g, 'アドアーズ', 520, 80, 860, 122, { font: JP, fill: '#d8202c' }); fit(g, 'アドアーズ', 1660, 80, 560, 84, { font: JP, fill: '#d8202c' }); g.restore(); return texture(c); },
  adoresPillar() { // the white pillar of signs by the way in
    const [c, g] = canvas(384, 1024), k = '#17181c'; rect(g, '#f6f6f5', 0, 0, 384, 1024); rect(g, k, 180, 60, 24, 110); rect(g, k, 120, 160, 144, 40); poly(g, k, 120, 200, 78, 290, 110, 370, 142, 360, 118, 292, 154, 200); poly(g, k, 264, 200, 306, 290, 274, 370, 242, 360, 266, 292, 230, 200);
    fit(g, 'CLAW', 192, 450, 300, 100, { fill: k }); fit(g, 'CRANE', 192, 536, 310, 100, { fill: k }); fit(g, '1F・2F', 192, 630, 260, 70, { font: JP, fill: k }); rect(g, k, 0, 690, 384, 220); fit(g, 'PHOTO STICKER', 192, 760, 330, 60, {}); fit(g, '3F', 192, 846, 200, 84, {}); fit(g, 'アドアーズ', 192, 966, 300, 62, { font: JP, fill: '#d8202c' }); return texture(c);
  },
  capsules() { // a stack of capsule machines
    const [c, g] = canvas(512, 512), r = dice(77), T = ['#ff6f91', '#ffd23e', '#4cc3ff', '#7fe08a', '#c79bff', '#ff9f43']; rect(g, '#dfe1e6', 0, 0, 512, 512); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = i * 128 + 6, y = j * 170 + 5, k = T[Math.floor(r() * 6)]; rect(g, '#fbfbfd', x, y, 116, 160); fade(g, x + 8, y + 8, 100, 62, k, '#ffffff'); for (let q = 0; q < 6; q++) disc(g, T[Math.floor(r() * 6)], x + 20 + q * 15, y + 56 - (q % 2) * 12, 9); rect(g, '#c4c8d2', x + 8, y + 78, 100, 70); disc(g, '#f7f7fa', x + 58, y + 106, 20); rect(g, k, x + 42, y + 102, 32, 8); rect(g, '#33343c', x + 74, y + 126, 30, 18); } return texture(c);
  },
};

// ───────────────────────────── the room behind the front (portal.js) ─────────────────────────────
// one sheet: a side wall, the end, what stands in the middle, the floor, the ceiling, and a glass wall some way in
export const SHEET = { w: 2048, h: 1024, side: [0, 0, 1024, 384], back: [1024, 0, 512, 384], mid: [1536, 0, 512, 384], floor: [0, 384, 512, 512], ceil: [512, 384, 512, 512], near: [1024, 384, 1024, 512] };
export function portalSheet(A, W, H, D) {
  const [c, g] = canvas(SHEET.w, SHEET.h), r = dice(11 + A.id.length * 37), at = (k, f) => { const [x, y, w, h] = SHEET[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const est = A.id === 'gigo-miyamasuzaka', taito = A.id === 'taito-shibuya', adores = A.id === 'adores-shibuya', MIX = (i) => { const [a, b] = A.cranes[i % A.cranes.length]; return [a, b, A.crane[2], b]; }; // (the machines that really stand inside)
  at('side', (w, h) => {
    fade(g, 0, 0, w, h, A.wall, A.low); const m = w / D, u = h / H; if (taito) for (let i = 0; i < 14; i++) cat(g, 'rgba(255,255,255,0.35)', 20 + i * 76, 24 + (i % 2) * 22, 4); else if (!adores && !est) stripes(g, 300, 0, 420, h, 6, 1); rect(g, 'rgba(255,255,255,0.85)', 0, h - 2.2 * u - 7, w, 5);
    const n = Math.floor(D / 1.22); for (let i = 0; i < n; i++) crane(g, (i * D / n + 0.04) * m, h - 2.08 * u, (D / n - 0.08) * m, 2.08 * u, MIX(i), r);
  });
  at('back', (w, h) => {
    fade(g, 0, 0, w, h, A.wall, A.low); const u = h / H; if (taito) { rect(g, '#d81420', w * 0.3, 0, w * 0.4, h * 0.6); cat(g, '#fff', w * 0.5 - 38, 18, 7); fit(g, 'GAME', w / 2, 104, 170, 56, {}); } else if (adores) { rect(g, '#26262b', 0, 0, w, h * 0.3); fit(g, 'アドアーズ', w / 2, h * 0.16, 260, 52, { font: JP, fill: '#f4f4f4' }); } else { stripes(g, 0, 0, w, h * 0.34, 9, 0.9); fit(g, 'GiGO', w / 2, h * 0.17, 200, 78, { font: ROUND, fill: '#fff', line: '#1467e0', lw: 16 }); }
    for (let i = 0; i < 6; i++) crane(g, (i / 6) * w + 3, h - 2 * u, w / 6 - 6, 2 * u, MIX(i + 1), r);
  });
  at('mid', (w, h) => { const u = h / H, m = w / W; g.clearRect(0, 0, w, h); for (const x of [-0.62, 0.62]) crane(g, w / 2 + x * m - 0.58 * m, h - 2.02 * u, 1.16 * m, 2.02 * u, MIX(x < 0 ? 0 : 1), r); if (est) return; rect(g, A.a, w / 2 - 1.1 * m, h - 2.62 * u, 2.2 * m, 0.4 * u); fit(g, 'クレーンゲーム', w / 2, h - 2.42 * u, 2 * m, 0.27 * u, { font: JP }); for (const s of [-1, 1]) rect(g, '#888c99', w / 2 + s * m, 0, 2, h - 2.62 * u); });
  at('floor', (w, h) => { if (est) marble(g, w, h, 4); else FLOORS[A.floor](g, w, h, r); fade(g, 0, 0, w * 0.18, h, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)', true); fade(g, w * 0.82, 0, w * 0.18, h, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', true); });
  at('ceil', (w, h) => {
    rect(g, est ? '#2a2826' : A.ceil, 0, 0, w, h); g.fillStyle = '#fffef6';
    if (A.lamps === 'lines') { for (let i = 0; i < 5; i++) rect(g, 'rgba(0,0,30,0.3)', 0, 40 + i * 104, w, 16); for (let i = 0; i < 7; i++) { g.save(); g.translate(90 + (i % 3) * 165, 40 + i * 72); g.rotate(i & 1 ? 0.5 : -0.35); rect(g, '#fffef6', -70, -5, 140, 10); g.restore(); } } if (A.lamps === 'long') for (const x of [80, 176, 336, 432]) for (let y = 14; y < h; y += 128) rect(g, '#fffef6', x - 5, y, 10, 96);
    if (A.lamps === 'spots' || est) for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) { disc(g, 'rgba(120,90,50,0.35)', 40 + i * 72, 28 + j * 57, 14); disc(g, '#fffbe6', 40 + i * 72, 28 + j * 57, 9); }
  });
  at('near', (w, h) => { // (only where there is a glass wall further in: EST's lobby)
    g.clearRect(0, 0, w, h); if (!est) return; const u = h / H, m = w / W; rect(g, '#e8dfcd', 0, 0, w, h - 2.75 * u); for (const x of [0, 0.27, 0.73, 1]) rect(g, '#2b2622', x * w - 6, h - 2.75 * u, 12, 2.75 * u); rect(g, '#2b2622', 0, h - 2.78 * u, w, 9); poly(g, 'rgba(255,255,255,0.14)', w * 0.32, h, w * 0.44, h, w * 0.6, h - 2.75 * u, w * 0.48, h - 2.75 * u);
    fit(g, 'GiGO', w * 0.5, h - 1.72 * u, 1.9 * m, 0.72 * u, { font: ROUND, fill: '#1257cc' }); fit(g, '1F・7F', w * 0.5, h - 1.2 * u, 1.2 * m, 0.26 * u, { font: JP, fill: '#1257cc' }); for (const [x, k] of [[0.37, '#1b2b4c'], [0.62, '#efe9c8']]) { rect(g, k, x * w - 0.32 * m, h - 1.0 * u, 0.64 * m, 1.0 * u); for (let i = 0; i < 6; i++) rect(g, ['#7fb4ff', '#ff9fb8', '#ffd76a'][i % 3], x * w - 0.25 * m + (i % 3) * 0.17 * m, h - (0.85 - Math.floor(i / 3) * 0.36) * u, 0.14 * m, 0.26 * u); }
  });
  return texture(c);
}
function marble(g, w, h, n) { rect(g, '#e6dcc4', 0, 0, w, h); const r = dice(5); g.fillStyle = 'rgba(150,130,95,0.14)'; for (let i = 0; i < 260; i++) g.fillRect(r() * w, r() * h, 3 + r() * 12, 2 + r() * 4); g.strokeStyle = '#3a3129'; g.lineWidth = w / 46; const s = w / n; for (let i = -n; i < n * 2; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s + h, h); g.moveTo(i * s, h); g.lineTo(i * s + h, 0); g.stroke(); } }

// ───────────────────────────── inside ─────────────────────────────
// a tile of floor, w x h; what it is: data/arcades.js floor
export const FLOORS = {
  planks(g, w, h, r) { const n = 8; for (let i = 0; i < n; i++) for (let j = -1; j < 3; j++) { // (pale oak, with its grain)
    const v = Math.floor(r() * 24), x = i * w / n, y = (j + (i % 3) / 3) * h / 2; rect(g, `rgb(${196 + v},${174 + v},${146 + v})`, x, y, w / n - 1.5, h / 2 - 1.5);
    for (let k = 0; k < 7; k++) rect(g, `rgba(112,82,52,${0.05 + r() * 0.1})`, x + r() * (w / n - 5), y + r() * 60, 1 + r() * 2, h / 2 - 1.5 - 60 - r() * 60); } },
  checks(g, w, h) { const K = ['#f7efe9', '#f0586a', '#f7efe9', '#ffb05a']; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rect(g, K[(i + j) % 2 ? ((i >> 1) + (j >> 1)) % 2 ? 1 : 3 : 0], i * w / 4, j * h / 4, w / 4 - 1, h / 4 - 1); },
  parquet(g, w, h, r) { const n = 8, K = ['#b7987a', '#a88a6d', '#c2a588', '#9d8067', '#b09175']; for (let i = 0; i < n; i++) for (let j = -1; j < 5; j++) rect(g, K[Math.floor(r() * 5)], i * w / n, (j + (i % 2) / 2) * h / 4, w / n - 1, h / 4 - 1); },
  pink(g, w, h, r) { const n = 4; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = Math.floor(r() * 9); rect(g, `rgb(${240 + v},${148 + v},${162 + v})`, i * w / n, j * h / n, w / n - 0.8, h / n - 0.8); } g.fillStyle = 'rgba(255,255,255,0.10)'; for (let i = 0; i < 900; i++) g.fillRect(r() * w, r() * h, 2, 2); },
  slate(g, w, h, r) { const n = 5; for (let j = 0; j < n * 2; j++) for (let i = -1; i < n; i++) { const v = 118 + Math.floor(r() * 34); rect(g, `rgb(${v},${v - 1},${v - 4})`, (i + (j % 2) / 2) * w / n, j * h / n / 2, w / n - 2, h / n / 2 - 2); } },
};
export function floorTile(A) { const [c, g] = canvas(512, 512); rect(g, '#55555c', 0, 0, 512, 512); FLOORS[A.floor](g, 512, 512, dice(91)); const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// a wall of the room, 8.2 m of it
export function wallArt(A) {
  const [c, g] = canvas(1536, 640), w = 1536, h = 640; fade(g, 0, 0, w, h, A.wall, A.wall);
  if (A.id === 'gigo-shibuya') { stripes(g, 0, 0, 620, h, 6, 0.9); poly(g, A.wall, 420, 0, 1100, 0, 1100, h, -160, h); fit(g, 'GiGO SHIBUYA', 1060, 200, 860, 150, { font: ROUND, fill: '#fff' }); fit(g, 'あそぼう!', 1060, 330, 500, 76, { font: JP, fill: '#ffd21f' }); }
  else if (A.id === 'taito-shibuya') { for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) cat(g, 'rgba(255,255,255,0.32)', 30 + i * 130 + (j % 2) * 64, 30 + j * 100, 6); rect(g, '#d81420', 460, 0, 616, 430); cat(g, '#f6f1ea', 768 - 88, 40, 16); fit(g, 'GAME', 768, 270, 480, 170, { fill: '#f6f1ea' }); fit(g, 'TAITO STATION', 768, 376, 440, 56, { fill: '#f6f1ea' }); }
  else if (A.id === 'gigo-miyamasuzaka') { rect(g, '#1467e0', 0, 96, w, 190); stripes(g, 0, 96, 420, 190, 6, 1); stripes(g, 1240, 96, 296, 190, 4, 1); fit(g, 'GiGO 渋谷宮益坂', 830, 194, 700, 120, { font: ROUND, fill: '#fff' }); }
  else { rect(g, '#26262b', 0, 0, w, 210); g.fillStyle = 'rgba(90,84,74,0.25)'; for (let i = 0; i < 6; i++) g.fillRect(i * 256, 210, 3, h); g.save(); g.transform(1, 0, -0.18, 1, 20, 0); fit(g, 'アドアーズ', 470, 110, 760, 140, { font: JP, fill: '#f0353f' }); g.restore(); fit(g, 'CLAW CRANE  &  GAMES', 1150, 110, 620, 60, { fill: '#f4f4f4' }); }
  rect(g, A.low, 0, 476, w, 164); fade(g, 0, 0, w, 150, 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0)'); fade(g, 0, 150, w, 200, 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0)'); fade(g, 0, 420, w, 220, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.5)'); // (lit from the lamps, dark behind the machines)
  const t = texture(c); t.wrapS = THREE.RepeatWrapping; return t;
}
// THE PRINTS IN THE ROOM, one sheet: what is on the furniture (machines.js), the mat at the door, and six framed ones on the walls
const CELL = { booth: [0, 0, 256, 512], booth2: [256, 0, 512, 512], change: [768, 0, 256, 192], drinks: [768, 192, 256, 112], snack: [768, 304, 256, 104], mat: [768, 408, 256, 156], menu: [0, 568, 1024, 224], snacks: [2, 514, 250, 50], cards: [258, 514, 250, 52] };
for (let i = 0; i < 6; i++) CELL[`print${i}`] = [(i % 3) * 341, 796 + Math.floor(i / 3) * 246, 340, 245];
export function decorArt(A) {
  const K = 2, [c, g] = canvas(1024 * K, 1288 * K), name = A.jp, at = (k, f) => { const [x, y, w, h] = CELL[k]; g.save(); g.scale(K, K); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const toy = (x, y, s, k, ear = 1) => { disc(g, 'rgba(0,0,0,0.12)', x + s * 0.08, y + s * 0.1, s); for (const q of [-1, 1]) { disc(g, k, x + q * s * 0.68, y - s * 0.78, s * (ear ? 0.36 : 0.2)); disc(g, 'rgba(255,255,255,0.45)', x + q * s * 0.68, y - s * 0.78, s * 0.17); disc(g, '#241c33', x + q * s * 0.36, y - s * 0.08, s * 0.12); disc(g, 'rgba(255,90,120,0.45)', x + q * s * 0.6, y + s * 0.22, s * 0.16); } disc(g, k, x, y, s * 0.98); for (const q of [-1, 1]) { disc(g, '#241c33', x + q * s * 0.36, y - s * 0.08, s * 0.12); disc(g, '#fff', x + q * s * 0.36 + s * 0.04, y - s * 0.13, s * 0.045); disc(g, 'rgba(255,90,120,0.45)', x + q * s * 0.62, y + s * 0.2, s * 0.15); } disc(g, 'rgba(255,255,255,0.75)', x, y + s * 0.28, s * 0.26); disc(g, '#241c33', x, y + s * 0.18, s * 0.08); };
  const star = (x, y, r, k) => { g.fillStyle = k; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  const face = (x, y, s, hair, up) => { disc(g, hair, x, y - s * 0.12, s * 1.12); rect(g, hair, x - s * 1.12, y - s * 0.12, s * 2.24, s * (up ? 0.7 : 1.7)); disc(g, '#ffe3d2', x, y + s * 0.1, s * 0.86); poly(g, hair, x - s, y - s * 0.75, x + s, y - s * 0.75, x + s * 0.85, y - s * 0.1, x + s * 0.2, y - s * 0.36, x - s * 0.35, y - s * 0.1, x - s * 0.9, y - s * 0.02); for (const q of [-1, 1]) { g.fillStyle = '#3a2440'; g.beginPath(); g.ellipse(x + q * s * 0.36, y + s * 0.2, s * 0.13, s * 0.2, 0, 0, 7); g.fill(); disc(g, '#fff', x + q * s * 0.36 + s * 0.05, y + s * 0.12, s * 0.055); disc(g, 'rgba(255,110,140,0.4)', x + q * s * 0.56, y + s * 0.44, s * 0.14); } g.strokeStyle = '#c0445a'; g.lineWidth = s * 0.07; g.beginPath(); g.arc(x, y + s * 0.42, s * 0.17, 0.3, 2.84); g.stroke(); };
  at('booth', (w, h) => { fade(g, 0, 0, w, h, '#ffd6ea', '#ff9cc8'); for (let i = 0; i < 26; i++) disc(g, 'rgba(255,255,255,0.4)', (i * 73) % w, (i * 131) % h, 4 + (i % 4) * 5); fit(g, 'プリ', w / 2, 70, 200, 90, { font: JP, fill: '#fff', line: '#ff4f9a', lw: 14 }); face(92, 230, 58, '#5a3a2e'); face(172, 300, 58, '#2c2436', true); rect(g, 'rgba(255,255,255,0.85)', 20, 420, w - 40, 60); fit(g, 'PHOTO STICKER', w / 2, 451, 190, 26, { fill: '#e8408a' }); star(40, 150, 18, '#fff'); star(222, 170, 14, '#ffe66a'); });
  at('booth2', (w, h) => { fade(g, 0, 0, w, h, '#fff0f7', '#ffb3d6'); for (let i = 0; i < 40; i++) disc(g, 'rgba(255,255,255,0.5)', (i * 97) % w, (i * 151) % h, 5 + (i % 5) * 7); face(140, 250, 88, '#e8b35a'); face(372, 262, 88, '#5b3a6e'); fit(g, 'とっておきの一枚', w / 2, 72, 440, 62, { font: JP, fill: '#fff', line: '#ff4f9a', lw: 12 }); rect(g, '#ff5fa2', 0, 440, w, 72); fit(g, 'TAKE · DRAW · STICK', w / 2, 478, 440, 34, {}); });
  at('change', (w, h) => { rect(g, A.a, 0, 0, w, h); rect(g, '#fff', 8, 66, w - 16, h - 74); fit(g, '両替機', w / 2, 36, 200, 44, { font: JP, fill: '#fff' }); fit(g, 'CHANGE', w / 2, 92, 200, 30, { fill: A.a }); for (let i = 0; i < 3; i++) { disc(g, '#b9bec9', 60 + i * 68, 146, 26); disc(g, '#e9ecf2', 60 + i * 68, 146, 21); fit(g, '100', 60 + i * 68, 148, 34, 16, { fill: '#6b7180' }); } });
  at('drinks', (w, h) => { fade(g, 0, 0, w, h, '#2aa2f0', '#0c5cc4'); for (let i = 0; i < 14; i++) disc(g, 'rgba(255,255,255,0.22)', (i * 61) % w, (i * 37) % h, 4 + (i % 4) * 4); fit(g, 'つめた〜い', w / 2, 42, 210, 44, { font: JP }); fit(g, 'COLD DRINKS', w / 2, 86, 190, 22, { fill: '#d8f0ff' }); });
  at('snack', (w, h) => { rect(g, '#f7f5f0', 0, 0, w, h); if (A.id === 'gigo-shibuya') fit(g, 'GiGO', 62, h / 2, 92, 42, { font: ROUND, fill: '#1467e0' }); fit(g, 'たい焼き', 180, h / 2, 128, 38, { font: JP, fill: '#c8202c' }); });
  at('snacks', (w, h) => { rect(g, '#ffd23e', 0, 0, w, h); rect(g, '#d8392c', 0, h - 7, w, 7); fit(g, 'おかし', 62, h / 2 - 2, 100, 34, { font: JP, fill: '#d8392c' }); fit(g, 'SNACKS', 178, h / 2 - 1, 120, 28, { fill: '#5a1a10' }); });
  at('cards', (w, h) => { fade(g, 0, 0, w, h, '#ffe66a', '#ffb42e'); fit(g, 'トレーニングカード', w / 2, 18, 236, 26, { font: JP, fill: '#2b1f5c' }); fit(g, 'TRAINING CARDS', w / 2, 40, 200, 15, { fill: '#c0246e' }); });
  at('mat', (w, h) => { rect(g, '#5c0c10', 0, 0, w, h); rect(g, '#a02a20', 6, 6, w - 12, h - 12); g.fillStyle = '#bdb7ae'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.4, h * 0.34, 0, 0, 7); g.fill(); const short = name.split(' ')[0]; fit(g, short, w / 2, h / 2 + 3, w * 0.66, 52, { font: /^G/.test(short) ? ROUND : JP, fill: A.a }); g.fillStyle = 'rgba(0,0,0,0.07)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); });
  at('menu', (w, h) => { rect(g, '#14141a', 0, 0, w, h); ['あずき', 'カスタード', 'チョコ', 'ポップコーン'].forEach((t, i) => { const x = 14 + i * 253; fade(g, x, 14, 240, h - 28, ['#ffe9c4', '#fff3b8', '#f1d8c8', '#ffdede'][i], '#ffffff'); if (i < 3) { g.save(); g.translate(x + 112, 92); g.rotate(-0.12); g.fillStyle = '#a8602a'; g.beginPath(); g.ellipse(0, 0, 72, 38, 0, 0, 7); g.fill(); poly(g, '#a8602a', 58, 0, 98, -34, 92, 0, 98, 34); g.fillStyle = '#d08a45'; g.beginPath(); g.ellipse(-3, -3, 64, 31, 0, 0, 7); g.fill(); g.strokeStyle = '#a8602a'; g.lineWidth = 3; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(-20 + k * 22, 0, 16, -1.1, 1.1); g.stroke(); } disc(g, '#3a1c0c', -44, -8, 5); g.restore(); } else { poly(g, '#e2232c', x + 78, 72, x + 166, 72, x + 152, 146, x + 92, 146); for (let k = 0; k < 3; k++) poly(g, '#fff', x + 92 + k * 26, 72, x + 104 + k * 26, 72, x + 106 + k * 20, 146, x + 98 + k * 20, 146); for (let k = 0; k < 12; k++) disc(g, k % 2 ? '#ffe9a0' : '#fff6d6', x + 82 + (k * 29) % 82, 60 - (k % 3) * 9, 13); } fit(g, t, x + 120, 176, 220, 34, { font: JP, fill: '#2a1a14' }); }); });
  const prints = [
    (w, h) => { fade(g, 0, 0, w, h, '#ffe27a', '#ff9f5a'); toy(90, 140, 48, '#c98a4a'); toy(180, 156, 42, '#f7f7fb'); toy(262, 142, 48, '#6fb8ff'); fit(g, '新景品 ぞくぞく!', w / 2, 40, 310, 46, { font: JP, line: '#d1401f', lw: 10 }); fit(g, 'NEW PRIZES', w / 2, 224, 200, 24, { fill: '#8a2a12' }); },
    (w, h) => { rect(g, '#1c1440', 0, 0, w, h); for (let i = 0; i < 9; i++) { g.save(); g.translate(w / 2, 150); g.rotate(i * 0.7); poly(g, i % 2 ? '#ff4fa3' : '#38c6ff', 0, 0, 300, -26, 300, 26); g.restore(); } disc(g, '#1c1440', w / 2, 150, 74); star(w / 2, 150, 52, '#ffe66a'); fit(g, 'HIGH SCORE', w / 2, 40, 300, 44, { line: '#1c1440', lw: 12 }); fit(g, '挑戦者もとむ', w / 2, 226, 220, 28, { font: JP, line: '#1c1440', lw: 8 }); },
    (w, h) => { fade(g, 0, 0, w, h, '#dff6ff', '#8fd8ff'); rect(g, '#5a6a88', 166, 0, 8, 70); poly(g, '#8b98b4', 140, 70, 200, 70, 190, 92, 150, 92); for (const q of [-1, 1]) { g.strokeStyle = '#8b98b4'; g.lineWidth = 9; g.beginPath(); g.moveTo(170 + q * 16, 90); g.quadraticCurveTo(170 + q * 62, 118, 170 + q * 34, 160); g.stroke(); } toy(170, 166, 40, '#ff9ec4'); fit(g, 'まんなかをねらえ', w / 2, 224, 310, 30, { font: JP, fill: '#1c4f86' }); },
    (w, h) => { rect(g, A.a, 0, 0, w, h); poly(g, A.b, 0, h, w, h * 0.35, w, h); fit(g, name, w / 2, 86, 300, 60, { font: JP }); fit(g, 'OPEN 10:00 – 23:30', w / 2, 150, 260, 26, {}); fit(g, 'WELCOME', w / 2, 212, 250, 34, { fill: '#14131b' }); },
    (w, h) => { rect(g, '#fff', 0, 0, w, h); for (let i = 0; i < 6; i++) toy(48 + (i % 3) * 122, 72 + Math.floor(i / 3) * 84, 30, ['#ffb3c8', '#ffe08a', '#a8e6b0', '#b9c8ff', '#e2c4ff', '#ffc79a'][i], i % 2); rect(g, '#ff5a8a', 0, 200, w, 45); fit(g, 'ぜんぶで12しゅるい', w / 2, 224, 300, 28, { font: JP }); },
    (w, h) => { fade(g, 0, 0, w, h, '#ff6a3a', '#c8202c'); for (let i = 0; i < 7; i++) star((i * 57) % w, (i * 83) % 180 + 20, 10 + (i % 3) * 7, 'rgba(255,255,255,0.35)'); fit(g, '1 PLAY', w / 2, 66, 220, 54, { line: '#5a0a10', lw: 10 }); fit(g, 'FREE', w / 2, 146, 300, 100, { fill: '#ffe66a', line: '#5a0a10', lw: 14 }); fit(g, '本日 無料', w / 2, 220, 200, 30, { font: JP }); },
  ]; prints.forEach((f, i) => at(`print${i}`, f));
  return { map: texture(c), uv: (k) => { const [x, y, w, h] = CELL[k]; return [x / 1024, 1 - (y + h) / 1288, (x + w) / 1024, 1 - y / 1288]; } };
}
