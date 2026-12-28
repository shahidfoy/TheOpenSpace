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

// THE SHEET OF SCREENS: 4 cells across. tick(dt) draws a few of them again: a screen moves at about ten pictures a second
export class Screens {
  constructor(games, slow = false) {
    this.games = games; this.rows = Math.ceil(games.length / 4); this.cv = canvas(W * 4, H * this.rows); this.g = this.cv.getContext('2d'); this.map = texture(this.cv); this.map.generateMipmaps = false; this.map.minFilter = THREE.LinearFilter;
    this.t = 0; this.wait = 0; this.step = slow ? 0.25 : 0.1; games.forEach((_, i) => this.cell(i));
  }
  uv(i) { const x = (i % 4) / 4, y = Math.floor(i / 4) / this.rows; return [x, 1 - y - 1 / this.rows, x + 0.25, 1 - y]; }
  cell(i) {
    const g = this.g, G = this.games[i], t = this.t + i * 1.37; g.save(); g.beginPath(); g.rect((i % 4) * W, Math.floor(i / 4) * H, W, H); g.clip(); g.translate((i % 4) * W, Math.floor(i / 4) * H);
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
