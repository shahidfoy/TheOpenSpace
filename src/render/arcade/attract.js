// WHAT THE CABINETS SHOW: the attract screens (small loops drawn on a canvas, our own drawings, none of the games' art), the
// lit name boards over them. Each game's screen is a cell of one sheet, so a room is one texture.
import * as THREE from 'three';

const JP = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif', EN = '"Arial Black", "Segoe UI", sans-serif';
const TAU = Math.PI * 2, W = 256, H = 192;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (g, x, y, a, b, c, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, TAU); g.fill(); };
const shape = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.closePath(); g.fill(); };
const sky = (g, a, b) => { const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, W, H); };
// text no wider than w
export function fit(g, text, x, y, w, size, { font = EN, weight = 900, fill = '#fff', line = null, lw = 0 } = {}) {
  g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const k = Math.min(1, w / g.measureText(text).width); g.font = `${weight} ${size * k}px ${font}`;
  if (line) { g.lineJoin = 'round'; g.lineWidth = lw * k; g.strokeStyle = line; g.strokeText(text, x, y); }
  g.fillStyle = fill; g.fillText(text, x, y);
}

const LOOKS = {
  fishing(g, t) {
    sky(g, '#ff9d6b', '#ffe0a0'); disc(g, 190, 84, 26, '#fff2c4');
    g.fillStyle = '#0f6f96'; g.fillRect(0, 96, W, 96);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(255,255,255,${0.12 + i * 0.03})`; for (let x = -40; x < W; x += 64) g.fillRect(x + ((t * (8 + i * 5) + i * 23) % 64), 104 + i * 17, 26, 2); }
    const y = 92 + Math.sin(t * 1.6) * 3;
    shape(g, '#7a3b22', 44, y, 128, y, 114, y + 18, 58, y + 18); shape(g, '#f4efe2', 84, y - 48, 84, y - 6, 116, y - 6);
    g.strokeStyle = '#22303a'; g.lineWidth = 2; const pull = (t % 4) > 2.6, fx = 172, fy = pull ? 128 - ((t % 4) - 2.6) * 40 : 146 + Math.sin(t * 3) * 4;
    g.beginPath(); g.moveTo(118, y - 2); g.lineTo(150, y - 34); g.lineTo(fx, fy - 8); g.stroke();
    oval(g, fx, fy, 15, 8, '#ffb02e', pull ? -1.2 : 0); shape(g, '#ff7a2e', fx - 13, fy, fx - 24, fy - 8, fx - 24, fy + 8); disc(g, fx + 8, fy - 2, 2, '#111');
  },
  chicken(g, t) {
    sky(g, '#62c6ee', '#ffe9a8'); oval(g, 60, 196, 130, 54, '#e8a94a'); oval(g, 210, 200, 120, 48, '#d98f35');
    const y = 118 - Math.abs(Math.sin(t * 5)) * 16, f = Math.sin(t * 20) * 0.4;
    oval(g, 100, y, 32, 27, '#fffdf4'); disc(g, 124, y - 26, 16, '#fffdf4'); shape(g, '#ff9c1a', 138, y - 28, 152, y - 23, 138, y - 18); disc(g, 128, y - 29, 2.6, '#111');
    for (const a of [0, 8, 16]) disc(g, 114 + a, y - 42, 5, '#e2332a'); oval(g, 94, y, 16, 10, '#e8ded0', f);
    g.fillStyle = '#fff'; g.fillRect(110, y - 62, 27, 15); disc(g, 113, y - 63, 9, '#fff'); disc(g, 124, y - 67, 10, '#fff'); disc(g, 135, y - 63, 9, '#fff');
    const by = 120 + Math.sin(t * 2.4) * 5; oval(g, 200, by - 12, 28, 15, '#e09a3c'); g.fillStyle = '#5bb545'; g.fillRect(172, by - 9, 56, 6); g.fillStyle = '#c8702a'; g.fillRect(174, by - 3, 52, 9); oval(g, 200, by + 11, 27, 8, '#e09a3c');
  },
  alchemy(g, t) {
    sky(g, '#3a0730', '#6d1f57'); const k = t % 3, m = Math.min(1, k / 1.3), P = [['#ff7a2a', '#ffd04a', '#8d5bff'], ['#38b6ff', '#8a5a33', '#4cc35a'], ['#e9e9f2', '#38b6ff', '#8fd4ff']][Math.floor(t / 3) % 3];
    if (k < 1.3) { disc(g, 66 + m * 60, 104, 24, P[0]); disc(g, 190 - m * 60, 104, 24, P[1]); fit(g, '+', 128, 104, 40, 30, { fill: '#ffffffaa' }); }
    else { const s = Math.min(1, (k - 1.3) * 4); g.globalAlpha = Math.max(0, 1 - (k - 1.3)); for (let i = 0; i < 10; i++) disc(g, 128 + Math.cos(i * 0.628) * (k - 1.3) * 90, 104 + Math.sin(i * 0.628) * (k - 1.3) * 70, 4, '#ffd97a'); g.globalAlpha = 1; disc(g, 128, 104, 36 * s, P[2]); disc(g, 118, 92, 9 * s, '#ffffff88'); }
  },
  karts(g, t) {
    sky(g, '#3b9cf0', '#c9efff'); g.fillStyle = '#46a83c'; g.fillRect(0, 92, W, 100); shape(g, '#5a5e6c', 116, 92, 140, 92, 236, 192, 20, 192);
    for (let i = 0; i < 6; i++) { const k = ((i + t * 3) % 6) / 6, y = 92 + k * k * 100, w = 2 + k * 8; g.fillStyle = '#fff'; g.fillRect(128 - w / 2, y, w, 4 + k * 14); }
    const x = 128 + Math.sin(t * 1.7) * 38; g.fillStyle = '#15151c'; g.fillRect(x - 34, 146, 14, 22); g.fillRect(x + 20, 146, 14, 22); shape(g, '#ff5a1f', x - 24, 132, x + 24, 132, x + 28, 162, x - 28, 162); disc(g, x, 126, 12, '#ffd23e'); g.fillStyle = '#222'; g.fillRect(x - 9, 123, 18, 6);
    const r = (t * 1.3) % 1; disc(g, x + 6 * r, 122 - r * 34, 7 * (1 - r * 0.7), '#ff3b2f'); disc(g, x + 6 * r, 128 - r * 32, 5 * (1 - r * 0.6), '#ffe04a');
  },
  eggs(g, t) {
    sky(g, '#25a3cc', '#a6ecff'); const y = 112 + Math.sin(t * 3) * 3, r = Math.sin(t * 2) * 0.09; g.save(); g.translate(112, y); g.rotate(r);
    oval(g, 0, 0, 34, 44, '#fff4dc'); shape(g, '#4c7a3a', -34, -18, 34, -18, 25, -44, -25, -44); disc(g, 7, -4, 4, '#222'); disc(g, 23, -4, 4, '#222'); g.fillStyle = '#33363f'; g.fillRect(12, 10, 52, 10); g.fillRect(26, 18, 8, 14); g.restore();
    if ((t * 3) % 1 < 0.35) shape(g, '#ffe04a', 178, y + 14, 204, y + 2, 196, y + 14, 208, y + 26);
    g.strokeStyle = '#ff3b3b'; g.lineWidth = 3; const cx = 222 + Math.sin(t) * 8; g.beginPath(); g.arc(cx, 90, 13, 0, TAU); g.moveTo(cx - 19, 90); g.lineTo(cx + 19, 90); g.moveTo(cx, 71); g.lineTo(cx, 109); g.stroke();
  },
  draw(g, t) {
    g.fillStyle = '#2f63d6'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillRect(34, 48, 188, 104); const n = Math.floor(((t % 5) / 4) * 60), at = (i) => { const a = (i / 60) * TAU; return [128 + Math.sin(a) ** 3 * 42, 98 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 2.6]; };
    g.strokeStyle = ['#e23636', '#23a455', '#8b3be0'][Math.floor(t / 5) % 3]; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= Math.min(60, n); i++) { const [x, y] = at(i); g[i ? 'lineTo' : 'moveTo'](x, y); } g.stroke();
    const [x, y] = at(Math.min(60, n)); g.save(); g.translate(x, y); g.rotate(0.7); shape(g, '#ffc83a', -6, -12, 6, -12, 6, -50, -6, -50); shape(g, '#f1d3a4', 0, 0, 6, -12, -6, -12); g.restore();
  },
  blocks(g, t) {
    sky(g, '#6cbcff', '#d8f2ff'); const S = 22, o = (t * 14) % (S * 12);
    for (let i = -1; i < 25; i++) { const x = i * S - o, h = 2 + Math.round(1.6 + Math.sin(((i + 120) % 12) / 12 * TAU) * 1.4 + (((i + 120) % 12) % 5 === 2 ? 1 : 0)); if (x < -S || x > W) continue; for (let j = 0; j < h; j++) { g.fillStyle = j === h - 1 ? '#54b043' : (i + j) & 1 ? '#8b5a34' : '#7d4f2c'; g.fillRect(x, H - (j + 1) * S, S - 1, S - 1); } }
    const y = 74 + Math.abs(Math.sin(t * 4)) * -14; g.fillStyle = '#e2a679'; g.fillRect(114, y - 18, 20, 18); g.fillStyle = '#1fa3a3'; g.fillRect(114, y, 20, 22); g.fillStyle = '#3b3f9c'; g.fillRect(115, y + 22, 8, 14); g.fillRect(125, y + 22, 8, 14); g.fillStyle = '#222'; g.fillRect(125, y - 12, 4, 4);
  },
  slash(g, t) {
    sky(g, '#7f2ad0', '#e86bd8'); g.globalAlpha = 0.25; for (let i = 0; i < 6; i++) shape(g, '#fff', i * 60 - ((t * 60) % 60), 0, i * 60 + 18 - ((t * 60) % 60), 0, i * 60 - 70 - ((t * 60) % 60), H, i * 60 - 88 - ((t * 60) % 60), H); g.globalAlpha = 1;
    shape(g, '#20123a', 96, 150, 108, 82, 128, 70, 148, 82, 160, 150); disc(g, 128, 62, 17, '#20123a'); g.fillStyle = '#2fe0d2'; g.fillRect(114, 58, 28, 6);
    const k = (t * 1.4) % 1; g.strokeStyle = '#fff'; g.lineWidth = 9 * (1 - k); g.beginPath(); g.arc(128, 104, 70, -2.4 + k * 2.6, -1.4 + k * 3.4); g.stroke();
  },
  bow(g, t) {
    sky(g, '#8ec9f2', '#eaf6ff'); g.fillStyle = '#6aa544'; g.fillRect(0, 132, W, 60); g.fillStyle = '#9b9aa2'; g.fillRect(24, 62, 44, 74); for (let i = 0; i < 3; i++) g.fillRect(20 + i * 19, 50, 13, 14);
    shape(g, '#e23636', 46, 24, 46, 42, 76 + Math.sin(t * 6) * 4, 33); g.fillStyle = '#5b4632'; g.fillRect(44, 22, 3, 30);
    for (const [r, c] of [[34, '#f4efe2'], [25, '#e23636'], [16, '#f4efe2'], [8, '#e23636']]) disc(g, 194, 104, r, c);
    const k = Math.min(1, (t % 1.8) * 1.6), x = 60 + k * 128, y = 128 - Math.sin(k * 2.2) * 30 + k * 2; g.save(); g.translate(x, y); g.rotate(-0.4 + k * 0.4); g.fillStyle = '#4b3420'; g.fillRect(-34, -1.5, 34, 3); shape(g, '#333', 0, -5, 11, 0, 0, 5); shape(g, '#fff', -34, 0, -42, -6, -30, 0, -42, 6); g.restore();
  },
  random(g, t, G) {
    sky(g, '#17122b', G.a); const N = ['★', '♠', '♥', '♪', '◆', '▲', '●'], s = (t + (G.turn || 0) * 0.9) % 4;
    for (let i = 0; i < 3; i++) { const x = 58 + i * 70, stop = 1.2 + i * 0.6, v = s < stop ? Math.floor(t * 14 + i * 3) % 7 : 7; g.fillStyle = '#f7f3e6'; g.fillRect(x - 29, 62, 58, 76); fit(g, v === 7 ? '?' : N[v], x, 102, 50, 50, { fill: v === 7 ? '#e2332a' : ['#e2332a', '#1b6cf0', '#1fa35a'][v % 3] }); }
    for (let i = 0; i < 12; i++) disc(g, 18 + i * 20, 50, 4, (Math.floor(t * 6) + i) % 3 ? '#5b4c22' : '#ffe45c');
  },
};

// THE THREE BIG SCREENS (heroes.js): the same three games' cabinets, with room for more to look at. No name on them: it is on the board
const lin = (g, x0, y0, x1, y1, ...c) => { const l = g.createLinearGradient(x0, y0, x1, y1); c.forEach((q, i) => l.addColorStop(i / (c.length - 1), q)); return l; };
const fishy = (g, x, y, s, c, d, t, way = 1) => { g.save(); g.translate(x, y); g.scale(way * s, s); shape(g, d, -11, 0, -22, -9 + Math.sin(t * 9) * 3, -19, 0, -22, 9 + Math.sin(t * 9) * 3); shape(g, d, -6, -6, 2, -14, 8, -6); oval(g, 0, 0, 15, 8.5, c); oval(g, 2, 3.4, 11, 4.4, '#ffffff77'); disc(g, 8.5, -2, 2.8, '#fff'); disc(g, 9.2, -2, 1.6, '#1a1026'); g.restore(); };
const tag = (g, text, x, y, size, a, w = 200) => { g.font = `900 ${size}px ${EN}`; const l = Math.min(w, g.measureText(text).width) + size * 1.1; g.fillStyle = '#1a1026'; g.beginPath(); g.roundRect(x - l / 2 - 2, y - size * 0.82 - 2, l + 4, size * 1.64 + 4, size); g.fill(); g.fillStyle = a; g.beginPath(); g.roundRect(x - l / 2, y - size * 0.82, l, size * 1.64, size); g.fill(); fit(g, text, x, y + size * 0.06, w, size, { fill: '#fff', line: '#1a1026', lw: size * 0.28 }); };
// what the alchemist has: a little picture each
const ITEM = {
  fire(g) { g.fillStyle = lin(g, 0, -20, 0, 18, '#ffb52e', '#ff4a1f'); g.beginPath(); g.moveTo(0, -23); g.bezierCurveTo(16, -8, 18, 4, 11, 13); g.bezierCurveTo(6, 20, -6, 20, -11, 13); g.bezierCurveTo(-18, 4, -9, -4, -6, -10); g.bezierCurveTo(-3, -6, -1, -10, 0, -23); g.fill(); g.fillStyle = '#ffe96b'; g.beginPath(); g.moveTo(1, -7); g.bezierCurveTo(9, 3, 8, 14, 0, 15); g.bezierCurveTo(-8, 14, -7, 5, 1, -7); g.fill(); },
  water(g) { g.fillStyle = lin(g, 0, -20, 0, 18, '#7fdcff', '#1f7fe8'); g.beginPath(); g.moveTo(0, -23); g.bezierCurveTo(9, -8, 16, -1, 15, 6); g.arc(0, 5, 15, 0, Math.PI); g.bezierCurveTo(-16, -1, -9, -8, 0, -23); g.fill(); oval(g, -6, 6, 3, 6, '#ffffffbb', 0.4); },
  earth(g) { disc(g, 0, 0, 18, '#8a5a33'); g.save(); g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.clip(); g.fillStyle = '#62d04e'; g.beginPath(); g.moveTo(-20, -2); for (let i = 0; i <= 8; i++) g.lineTo(-20 + i * 5, i % 2 ? 4 : -1); g.lineTo(20, -20); g.lineTo(-20, -20); g.fill(); g.restore(); disc(g, -6, 9, 2.4, '#6d4526'); disc(g, 6, 8, 3, '#a8743f'); },
  air(g) { g.strokeStyle = '#d9f2ff'; g.lineWidth = 5; g.lineCap = 'round'; for (const [y, l, r] of [[-7, 8, 6], [2, 14, 7], [11, 3, 4]]) { g.beginPath(); g.moveTo(-19, y); g.lineTo(l - r, y); g.arc(l - r, y - r, r, Math.PI / 2, -Math.PI * 0.8, true); g.stroke(); } },
  steam(g) { for (const [x, y, r] of [[-9, 4, 9], [2, -2, 12], [12, 5, 8], [0, 8, 9]]) disc(g, x, y, r, '#eef4ff'); oval(g, -1, -6, 5, 3, '#ffffff'); }, mud(g) { oval(g, 0, 8, 20, 9, '#6d4526'); oval(g, 0, 3, 14, 8, '#8a5a33'); disc(g, -4, 0, 3, '#b98350'); disc(g, 7, 4, 2, '#b98350'); },
  lava(g) { shape(g, '#5b4356', -20, 17, -7, -11, 7, -11, 20, 17); shape(g, '#ff5a1f', -7, -11, 7, -11, 5, 0, 9, 12, 1, 5, -4, 11, -3, -1); disc(g, -3, -17, 3.4, '#ffb52e'); disc(g, 5, -20, 2.6, '#ff5a1f'); }, plant(g) { g.fillStyle = '#2f8f3c'; g.fillRect(-2, -4, 4, 22); oval(g, -9, -4, 11, 5.5, '#62d04e', 0.6); oval(g, 9, -9, 11, 5.5, '#7be04a', -0.6); },
  cloud(g) { oval(g, 0, 6, 20, 8, '#fff'); disc(g, -7, 0, 9, '#fff'); disc(g, 6, -3, 11, '#fff'); }, dust(g) { for (let i = 0; i < 11; i++) disc(g, Math.sin(i * 2.4) * (4 + i * 1.4), Math.cos(i * 2.4) * (4 + i * 1.2), 3.4 - i * 0.14, i % 2 ? '#e2c08a' : '#c79a5e'); },
};
const MIX = [['fire', 'water', 'steam'], ['earth', 'water', 'mud'], ['earth', 'fire', 'lava'], ['steam', 'air', 'cloud'], ['earth', 'air', 'dust'], ['earth', 'cloud', 'plant']];
const BIG = {
  fishing(g, t) {
    sky(g, '#ff7a5c', '#ffe6a3'); g.fillStyle = '#fff6cf33'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI + t * 0.05; shape(g, '#fff3c933', 178, 88, 178 + Math.cos(a) * 240, 88 - Math.abs(Math.sin(a)) * 240, 178 + Math.cos(a + 0.12) * 240, 88 - Math.abs(Math.sin(a + 0.12)) * 240); } disc(g, 178, 82, 27, '#fff7d8');
    for (const [x, y, s] of [[40, 34, 1], [120, 52, 0.7], [225, 26, 0.9]]) { const q = ((x + t * 5 * s) % 320) - 30; for (const [a, b, r] of [[0, 0, 9], [10, -4, 11], [21, 0, 8]]) disc(g, q + a * s, y + b * s, r * s, '#fff1e2'); }
    shape(g, '#a4526b', 0, 96, 22, 66, 42, 78, 58, 60, 88, 96); shape(g, '#7e3f63', 196, 96, 222, 72, 256, 82, 256, 96); g.strokeStyle = '#7e3f63'; g.lineWidth = 3; g.beginPath(); g.moveTo(226, 76); g.quadraticCurveTo(229, 62, 236, 54); g.stroke(); for (let i = 0; i < 5; i++) oval(g, 236 + Math.cos(i * 1.2 + 2.6) * 7, 54 + Math.sin(i * 1.2 + 2.6) * 4, 9, 2.6, '#4c7a4a', i * 1.2 + 2.6);
    g.fillStyle = lin(g, 0, 94, 0, 192, '#25a9c4', '#0d6a94', '#073a5e'); g.fillRect(0, 94, W, 98); for (let i = 0; i < 6; i++) { g.fillStyle = '#fff3c999'; const l = 40 - i * 4 + Math.sin(t * 2 + i) * 8; g.fillRect(178 - l / 2, 98 + i * 5, l, 1.8); }
    for (let i = 0; i < 4; i++) { g.globalAlpha = 0.1; shape(g, '#bff6ff', 30 + i * 62 + Math.sin(t * 0.5 + i) * 10, 96, 52 + i * 62 + Math.sin(t * 0.5 + i) * 10, 96, 30 + i * 62, 192, -14 + i * 62, 192); g.globalAlpha = 1; } g.fillStyle = '#d9b06a'; g.beginPath(); g.moveTo(0, 192); for (let x = 0; x <= W; x += 16) g.lineTo(x, 180 + Math.sin(x * 0.05) * 4); g.lineTo(W, 192); g.fill();
    for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? '#ff6f91' : '#46c96a'; g.lineWidth = 4; g.lineCap = 'round'; const x = 14 + i * 39; g.beginPath(); g.moveTo(x, 184); g.quadraticCurveTo(x + Math.sin(t * 1.5 + i) * 6, 174, x + Math.sin(t * 1.5 + i) * 8, 163 - (i % 3) * 5); g.stroke(); }
    [['#ffe04a', '#ff9a1f', 0.75, 138, 22, 1], ['#ff6ab8', '#c43a8a', 0.6, 158, 30, -1], ['#8affc9', '#2fae8a', 0.68, 123, 17, -1], ['#ffffff', '#ff5a3a', 0.8, 169, 14, 1]].forEach(([c, d, s, y, v, w], i) => { const x = ((i * 90 + t * v) % 320) - 32; fishy(g, w > 0 ? x : W - x, y + Math.sin(t * 1.6 + i) * 3, s, c, d, t + i, w); });
    const y = 95 + Math.sin(t * 1.6) * 2.5, k = t % 5, up = k > 3 ? Math.min(1, (k - 3) / 0.9) : 0, fx = 168 - up * 26, fy = k > 3 ? 132 - Math.sin(Math.min(1, up) * 1.9) * 92 + Math.max(0, k - 3.9) * 8 : 134 + Math.sin(t * 3) * 3; g.save(); g.translate(82, y); g.rotate(Math.sin(t * 1.6 + 1) * 0.03 - up * 0.05); shape(g, '#1a1026', -47, -9, 49, -9, 33, 15, -31, 15); shape(g, '#d9422e', -43, -6, 45, -6, 31, 12, -29, 12); g.fillStyle = '#fff3d6'; g.fillRect(-44, -8, 90, 4.5); shape(g, '#fffaf0', -24, -58, -24, -13, -2, -13); g.fillStyle = '#5d3118'; g.fillRect(-26, -62, 3, 54);
    g.fillStyle = '#ffcf2e'; g.beginPath(); g.roundRect(8, -29, 17, 22, 5); g.fill(); disc(g, 17, -36, 8.5, '#ffd9b3'); shape(g, '#ffcf2e', 5, -38, 29, -38, 23, -48, 11, -48); g.strokeStyle = '#5d3118'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(22, -20); g.quadraticCurveTo(44, -36 - up * 14, 58, -44 - up * 8); g.stroke(); g.restore(); g.strokeStyle = '#ffffffdd'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(140, y - 46 - up * 8); g.lineTo(fx + (up ? 8 : 0), fy - 8); g.stroke();
    if (up) { g.save(); g.translate(fx, fy); g.rotate(-1.1 + up * 0.9); fishy(g, 0, 0, 1.7, '#ffb52e', '#ff6a1f', t * 3); g.restore(); for (let i = 0; i < 9; i++) { const q = Math.min(1, up * 1.2), a = -Math.PI * (0.12 + i * 0.095); if (q < 1) disc(g, 166 + Math.cos(a) * q * 40, 98 + Math.sin(a) * q * 34 + q * q * 26, 3.6 * (1.1 - q), '#eaffff'); } if (k > 3.7) tag(g, 'WHAT A CATCH!', 128, 24, 17, '#ff5a2a'); } else { disc(g, fx, fy, 3.2, '#ff4334'); if (t % 1.2 < 0.8) tag(g, 'PRESS START', 128, 24, 15, '#0f7fa8'); }
  },
  chicken(g, t) {
    g.fillStyle = '#ffd98a'; g.fillRect(0, 0, W, H); for (let x = 0; x < 9; x++) for (let y = 0; y < 5; y++) { g.fillStyle = (x + y) & 1 ? '#ffcf72' : '#ffe3a6'; g.fillRect(x * 30 - 6, y * 24, 28.5, 22.5); } g.fillStyle = '#c8202c'; g.fillRect(0, 0, W, 13); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#fff6e4' : '#e8343a'; g.beginPath(); g.arc(i * 32, 13, 16, 0, Math.PI); g.fill(); }
    for (let i = 0; i < 3; i++) { const x = 26 + i * 30, d = Math.sin(t * 2 + i) * 0.05; g.save(); g.translate(x, 34); g.rotate(d); g.fillStyle = '#fffdf4'; g.fillRect(-11, 0, 22, 30); g.fillStyle = '#e8343a'; g.fillRect(-11, 0, 22, 5); g.fillStyle = '#b9a98c'; for (let k = 0; k < 3; k++) g.fillRect(-7, 10 + k * 6, k === 2 ? 8 : 14, 2.4); g.restore(); }
    g.fillStyle = '#8a3a1e'; g.fillRect(0, 148, W, 44); g.fillStyle = '#c8602c'; g.fillRect(0, 142, W, 9); g.fillStyle = '#4b4f63'; g.fillRect(150, 128, 98, 16); g.fillStyle = '#2b2d3d'; g.fillRect(146, 122, 106, 8); for (let i = 0; i < 6; i++) { const h = 8 + Math.sin(t * 13 + i * 2) * 4; shape(g, i % 2 ? '#ffb52e' : '#ff5a1f', 158 + i * 15, 143, 164 + i * 15, 143 - h, 170 + i * 15, 143); }
    const b = Math.abs(Math.sin(t * 4)) * 7, k = (t * 0.7) % 1, fly = Math.sin(k * Math.PI); // the chef
    g.save(); g.translate(92, 112 - b); oval(g, 0, 8, 39, 36, '#1a1026'); oval(g, 0, 8, 36.5, 33.5, '#fffaf0'); g.save(); g.beginPath(); g.ellipse(0, 8, 36.5, 33.5, 0, 0, TAU); g.clip(); g.fillStyle = '#e2282e'; g.fillRect(-40, 14, 80, 40); g.fillStyle = '#ffc21f'; g.fillRect(-40, 13, 80, 3.4); g.restore(); disc(g, 9, -27, 26, '#1a1026'); disc(g, 9, -27, 23.6, '#fffaf0'); for (const x of [2, 20]) { oval(g, x, -30, 4.4, t % 3 < 0.12 ? 0.8 : 6, '#1a1026'); disc(g, x + 1.4, -32.4, 1.7, '#fff'); } shape(g, '#ff9a1f', 6, -23, 28, -21, 8, -13); shape(g, '#e87a0f', 8, -18, 22, -18, 10, -11 + Math.sin(t * 9) * 1.5); disc(g, -7, -20, 4, '#ff9db0');
    g.fillStyle = '#fff'; g.strokeStyle = '#1a1026'; g.lineWidth = 2.4; g.beginPath(); g.arc(-7, -62, 11, 0, TAU); g.arc(10, -68, 13, 0, TAU); g.arc(26, -61, 11, 0, TAU); g.stroke(); g.fill(); g.fillRect(-9, -62, 37, 17); g.fillStyle = '#e2282e'; g.fillRect(-10, -50, 39, 6); g.restore();
    g.save(); g.translate(122, 112 - b); g.rotate(-0.5 + fly * 0.5); oval(g, 2, 0, 15, 9, '#fffaf0'); g.fillStyle = '#5d3118'; g.fillRect(10, -2, 28, 4); g.fillStyle = '#dfe6f2'; g.fillRect(36, -4, 25, 7); g.restore(); { g.save(); g.translate(196, 116 - fly * 74); g.rotate(k * TAU); oval(g, 0, 0, 25, 9, '#1a1026'); oval(g, 0, 0, 22.5, 7, '#9a5226'); g.strokeStyle = '#5d2c10'; g.lineWidth = 2; for (const x of [-10, 0, 10]) { g.beginPath(); g.moveTo(x - 3, -4); g.lineTo(x + 3, 4); g.stroke(); } g.restore(); }
    oval(g, 34, 166, 30, 5, '#00000033'); oval(g, 34, 160, 27, 10, '#e8a04a'); oval(g, 34, 154, 29, 5, '#5ecb3c'); oval(g, 34, 150, 26, 6, '#9a5226'); shape(g, '#ffd23e', 10, 147, 58, 147, 46, 155, 34, 148, 22, 155); oval(g, 34, 140, 27, 13, '#f0b050'); for (const [x, y] of [[24, 136], [34, 132], [44, 137]]) oval(g, x, y, 2.6, 1.5, '#fff3d6', 0.5);
    const pts = (Math.floor(t / 1.43) * 50 + 1250) % 9950; tag(g, `SCORE ${String(pts).padStart(5, '0')}`, 194, 34, 12, '#8a3a1e', 110); if (t % 1.2 < 0.8) tag(g, 'PRESS START', 158, 172, 15, '#e2282e');
  },
  alchemy(g, t) {
    const l = g.createRadialGradient(128, 82, 8, 128, 82, 170); l.addColorStop(0, '#8a2f8f'); l.addColorStop(0.6, '#451058'); l.addColorStop(1, '#1f0630'); g.fillStyle = l; g.fillRect(0, 0, W, H); for (let i = 0; i < 46; i++) disc(g, (i * 71 + t * (2 + i % 3)) % W, (i * 47) % 150, 0.7 + (i % 3) * 0.5, `rgba(255,230,170,${0.35 + 0.35 * Math.sin(t * 2 + i)})`);
    g.save(); g.translate(128, 78); g.strokeStyle = '#ffcf6a55'; g.lineWidth = 1.6; for (const r of [66, 58]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } g.rotate(t * 0.2); for (const q of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 3; i++) g.lineTo(Math.cos(q + i / 3 * TAU) * 58, Math.sin(q + i / 3 * TAU) * 58); g.closePath(); g.stroke(); } g.restore();
    const n = Math.floor(t / 3.2), k = t % 3.2, [a, b, c] = MIX[n % MIX.length], put = (id, x, y, s, r = 0) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); ITEM[id](g); g.restore(); }, m = Math.min(1, k / 1.3), e = m * m * (3 - 2 * m);
    if (k < 1.3) { const r = 74 * (1 - e), w = e * 5; put(a, 128 - Math.cos(w) * r, 78 - Math.sin(w) * r * 0.6, 1.35); put(b, 128 + Math.cos(w) * r, 78 + Math.sin(w) * r * 0.6, 1.35); }
    else { const q = k - 1.3, s = Math.min(1, q * 5), o = 1 + 0.35 * Math.sin(Math.min(1, q * 2.2) * Math.PI) * (1 - Math.min(1, q)); g.globalAlpha = Math.max(0, 0.9 - q * 1.6); disc(g, 128, 78, 30 + q * 90, '#fff3c9'); g.globalAlpha = 1; for (let i = 0; i < 16; i++) { const z = i / 16 * TAU + q * 0.4, r = 28 + Math.min(1, q * 1.6) * 46; shape(g, i % 2 ? '#ffd66e' : '#ff8ae0', 128 + Math.cos(z) * r, 78 + Math.sin(z) * r, 128 + Math.cos(z + 0.09) * (r - 11), 78 + Math.sin(z + 0.09) * (r - 11), 128 + Math.cos(z) * (r - 22 * Math.max(0, 1 - q)), 78 + Math.sin(z) * (r - 22 * Math.max(0, 1 - q)), 128 + Math.cos(z - 0.09) * (r - 11), 78 + Math.sin(z - 0.09) * (r - 11)); } put(c, 128, 78, 2.1 * s * o); }
    g.fillStyle = '#16041fdd'; g.fillRect(0, 150, W, 42); g.fillStyle = '#ffbf3a'; g.fillRect(0, 149, W, 2); Object.keys(ITEM).slice(0, 8).forEach((id, i) => { const x = 18 + i * 31.5; g.fillStyle = id === a || id === b || (k > 1.3 && id === c) ? '#8a2f8f' : '#35104a'; g.beginPath(); g.roundRect(x - 13.5, 157, 27, 27, 6); g.fill(); put(id, x, 171, 0.52); }); if (k < 1.3) tag(g, `${a.toUpperCase()} + ${b.toUpperCase()}`, 128, 18, 14, '#5a1c6e'); else tag(g, `NEW! ${c.toUpperCase()}`, 128, 18, 16, '#e8812a'); if (t % 1.2 < 0.8) fit(g, 'PRESS START', 128, 137, 120, 13, { fill: '#fff', line: '#1a0524', lw: 5 });
  },
};

// THE SHEET OF SCREENS: 4 cells across. tick(dt) draws a few of them again: a screen moves at about ten pictures a second
export class Screens {
  constructor(games, slow = false, k = 1) { // (k: how much finer than the small ones)
    this.k = k;
    this.games = games; this.rows = Math.ceil(games.length / 4); this.cv = canvas(W * 4 * k, H * this.rows * k); this.g = this.cv.getContext('2d'); this.map = texture(this.cv); this.map.generateMipmaps = false; this.map.minFilter = THREE.LinearFilter;
    this.t = 0; this.wait = 0; this.step = slow ? 0.25 : 0.1; games.forEach((_, i) => this.cell(i));
  }
  uv(i) { const x = (i % 4) / 4, y = Math.floor(i / 4) / this.rows; return [x, 1 - y - 1 / this.rows, x + 0.25, 1 - y]; }
  cell(i) {
    const g = this.g, G = this.games[i], t = this.t + i * 1.37; g.save(); g.scale(this.k, this.k); g.beginPath(); g.rect((i % 4) * W, Math.floor(i / 4) * H, W, H); g.clip(); g.translate((i % 4) * W, Math.floor(i / 4) * H);
    if (this.k > 1 && BIG[G.look]) { BIG[G.look](g, t); g.restore(); return; }
    LOOKS[G.look](g, t, G);
    fit(g, G.short, W / 2, 27, W - 26, 30, { fill: '#fff', line: '#1a1026', lw: 8 });
    if (t % 1.2 < 0.75) fit(g, 'PRESS START', W / 2, 172, W - 60, 17, { fill: '#fff', line: '#1a1026', lw: 5 });
    g.fillStyle = 'rgba(0,0,0,0.1)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5); // (the lines of a tube)
    g.restore();
  }
  tick(dt) { this.t += dt; if ((this.wait -= dt) > 0) return; this.wait = this.step; this.games.forEach((_, i) => this.cell(i)); this.map.needsUpdate = true; }
}
// the lit boards over the screens: 2 across
export function marquees(games) {
  const w = 512, h = 128, rows = Math.ceil(games.length / 2), c = canvas(w * 2, h * rows), g = c.getContext('2d');
  games.forEach((G, i) => {
    g.save(); g.translate((i % 2) * w, Math.floor(i / 2) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, G.a); l.addColorStop(1, G.b); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.22; for (let x = -h; x < w; x += 46) shape(g, '#fff', x, h, x + 18, h, x + 18 + h, 0, x + h, 0); g.globalAlpha = 1;
    g.font = `italic 900 60px ${EN}`; fit(g, G.short, w / 2, h / 2 + 3, w - 50, 66, { fill: '#fff', line: '#1a1026', lw: 16 }); g.restore();
  });
  const t = texture(c); return { map: t, uv: (i) => { const x = (i % 2) / 2, y = Math.floor(i / 2) / rows; return [x, 1 - y - 1 / rows, x + 0.5, 1 - y]; } };
}

// the street outside, through the doors
export function doorArt(A, night) {
  const c = canvas(512, 384), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 384); l.addColorStop(0, night ? '#101a3c' : '#5cb4f0'); l.addColorStop(0.7, night ? '#3b2d63' : '#d9f0fb'); g.fillStyle = l; g.fillRect(0, 0, 512, 384);
  for (let i = 0; i < 7; i++) { const x = i * 80 - 20, hh = 120 + ((i * 53) % 90); g.fillStyle = night ? '#1c1b38' : '#aebfcd'; g.fillRect(x, 300 - hh, 74, hh); for (let y = 0; y < hh - 20; y += 22) for (let k = 0; k < 3; k++) { g.fillStyle = night ? ((i * 7 + y + k * 5) % 4 ? '#ffd27a' : '#2b2a4e') : '#7f9db4'; g.fillRect(x + 10 + k * 21, 312 - hh + y, 12, 11); } }
  g.fillStyle = night ? '#2a2740' : '#c5c3c2'; g.fillRect(0, 300, 512, 84); void A; return texture(c);
}
export function exitSign() { const c = canvas(512, 128), g = c.getContext('2d'); g.fillStyle = '#0d8f4c'; g.fillRect(0, 0, 512, 128); fit(g, '出口  EXIT', 256, 66, 440, 84, { font: JP, fill: '#f4efe2' }); return texture(c); }
