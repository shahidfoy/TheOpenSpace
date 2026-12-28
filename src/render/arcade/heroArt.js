// THE PAINTED PARTS OF THE THREE SPECIAL CABINETS (heroes.js): their name boards and the mats they stand on. All of it our
// own drawing: the games' names in our lettering, none of their art.
import { texture } from './attract.js';

const TAU = Math.PI * 2, W = 1024, H = 320, FAT = '"Arial Black", "Segoe UI Black", "Segoe UI", sans-serif', OLD = 'Georgia, "Times New Roman", serif';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const grad = (g, y0, y1, ...c) => { const l = g.createLinearGradient(0, y0, 0, y1); c.forEach((q, i) => l.addColorStop(i / (c.length - 1), q)); return l; };
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
// letters in a row, each a little up, down or turned: at(i, n) -> [dy, turn]
function word(g, text, x, y, w, size, font, layers, at = () => [0, 0], gap = 0) {
  g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const L = [...text], wide = L.map((c) => g.measureText(c).width + gap), all = wide.reduce((a, b) => a + b, 0), k = Math.min(1, w / all);
  for (const [kind, style, lw = 0, dx = 0, dy = 0] of layers) { let q = x - all * k / 2; L.forEach((c, i) => { const m = q + wide[i] * k / 2, [u, r] = at(i, L.length); q += wide[i] * k; g.save(); g.translate(m + dx, y + u + dy); g.rotate(r); g.scale(k, 1); if (kind === 'line') { g.strokeStyle = style; g.lineWidth = lw; g.strokeText(c, 0, 0); } else { g.fillStyle = style; g.fillText(c, 0, 0); } g.restore(); }); }
}
const BOARD = {
  fishing(g) {
    for (let i = 0; i < 4; i++) { g.fillStyle = ['#a5642f', '#94562a', '#a9682f', '#8b5027'][i]; g.fillRect(0, i * 80, W, 80); g.fillStyle = 'rgba(50,20,8,0.55)'; g.fillRect(0, i * 80, W, 5); g.strokeStyle = 'rgba(60,26,10,0.28)'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= W; x += 32) g.lineTo(x, i * 80 + 22 + k * 20 + Math.sin(x * 0.013 + i * 2 + k) * 6); g.stroke(); } }
    const wave = (i, n) => [Math.sin(i / n * TAU + 0.6) * 9, Math.cos(i / n * TAU + 0.6) * 0.05]; word(g, 'NOTABLE', W / 2, 92, 620, 118, FAT, [['line', '#1c1020', 34], ['line', '#0f7fa8', 18], ['fill', grad(g, -50, 50, '#ffffff', '#fff3c9', '#ffd36b')]], wave, 6);
    word(g, 'FISHING TERRAINS', W / 2, 224, 900, 112, FAT, [['line', '#1c1020', 32], ['line', '#d9422e', 16], ['fill', grad(g, -50, 50, '#ffffff', '#fff3c9', '#ffd36b')]], wave, 2);
    for (const s of [-1, 1]) { const x = W / 2 + s * 420, y = 88; g.strokeStyle = '#1c1020'; g.lineWidth = 20; for (const p of [0, 1]) { g.strokeStyle = p ? '#e8edf5' : '#1c1020'; g.lineWidth = p ? 10 : 20; g.beginPath(); g.moveTo(x, y - 52); g.lineTo(x, y + 14); g.arc(x - s * 22, y + 14, 22, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI * 0.95 : 0.05, s < 0); g.stroke(); } dot(g, x, y - 54, 12, '#ffd36b'); }
  },
  chicken(g) {
    g.fillStyle = grad(g, 0, H, '#ff4a35', '#d41f22', '#a60f1c'); g.fillRect(0, 0, W, H); g.globalAlpha = 0.16; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; g.fillStyle = '#ffd23e'; g.beginPath(); g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, 640, a, a + TAU / 52); g.fill(); } g.globalAlpha = 1;
    for (const [w, c] of [[16, '#fff3d6'], [5, '#ffc21f']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 60); g.stroke(); }
    const bounce = (i, n) => [Math.abs(i / (n - 1) - 0.5) * 34 - 12, (i / (n - 1) - 0.5) * 0.24]; word(g, 'ChickenSandy', W / 2, 168, 880, 178, FAT, [['line', '#3a0710', 44, 0, 8], ['line', '#ffffff', 26], ['line', '#7a1414', 12], ['fill', grad(g, -80, 80, '#fff27a', '#ffd21f', '#ff9a1a')]], bounce);
  },
  alchemy(g) {
    g.fillStyle = grad(g, 0, H, '#5d1a66', '#3b0d47', '#240732'); g.fillRect(0, 0, W, H); for (let i = 0; i < 70; i++) dot(g, (i * 197) % W, (i * 83) % H, 1 + (i % 3), `rgba(255,220,150,${0.25 + (i % 5) * 0.12})`);
    for (const [w, c, o] of [[14, '#e9a93a', 20], [4, '#fff0b8', 38]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.roundRect(o, o, W - o * 2, H - o * 2, 30); g.stroke(); }
    const gold = grad(g, -70, 70, '#fffbe0', '#ffdc6e', '#e89a22'); word(g, 'LITTLE', W / 2, 88, 420, 78, OLD, [['line', '#1a0524', 18], ['fill', gold]], undefined, 18); word(g, 'ALCHEMY', W / 2 - 62, 206, 700, 148, OLD, [['line', '#1a0524', 30, 0, 5], ['line', '#a7418e', 14], ['fill', gold]], (i) => [i % 2 ? 4 : -4, 0], 8);
    dot(g, 878, 196, 78, '#1a0524'); dot(g, 878, 196, 68, '#ffb52e'); dot(g, 868, 184, 50, '#ffd66e'); word(g, '2', 878, 200, 100, 128, OLD, [['line', '#1a0524', 20], ['fill', '#ffffff']]);
    [[-1, '#ff7a2a'], [1, '#49c2ff']].forEach(([s, c]) => { g.lineWidth = 9; g.strokeStyle = c; for (const k of [0, 1]) { const x = W / 2 + s * (270 + k * 74), y = 88, u = k ? -1 : 1; g.beginPath(); g.moveTo(x, y - 26 * u); g.lineTo(x + 28, y + 22 * u); g.lineTo(x - 28, y + 22 * u); g.closePath(); g.stroke(); } });
  },
};
const MAT = {
  fishing(g) { const l = g.createRadialGradient(0, 0, 60, 0, 0, 250); l.addColorStop(0, '#0f6f96'); l.addColorStop(0.75, '#1ba6c9'); l.addColorStop(1, '#8fe9f2'); g.fillStyle = l; g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, r = 238 + Math.sin(a * 9) * 10; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.strokeStyle = 'rgba(255,255,255,0.75)'; for (let k = 0; k < 4; k++) { g.lineWidth = 7 - k; g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, r = 218 - k * 38 + Math.sin(a * 7 + k * 2) * 8; if ((i + k * 13) % 30 > 22) { g.stroke(); g.beginPath(); continue; } g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } },
  chicken(g) { dot(g, 0, 0, 250, '#ffffff'); dot(g, 0, 0, 238, '#d8232a'); g.save(); g.beginPath(); g.arc(0, 0, 214, 0, TAU); g.clip(); for (let x = -5; x < 5; x++) for (let y = -5; y < 5; y++) { g.fillStyle = (x + y) & 1 ? '#e8343a' : '#fff6e4'; g.fillRect(x * 48, y * 48, 48, 48); } g.restore(); g.strokeStyle = '#ffc21f'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 218, 0, TAU); g.stroke(); },
  alchemy(g) { dot(g, 0, 0, 250, '#2a0a3a'); g.strokeStyle = '#ffc04a'; const c = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }; c(240, 9); c(204, 4); c(120, 5); g.lineWidth = 5; for (const t of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = t + i / 3 * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * 204, Math.sin(a) * 204); } g.closePath(); g.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.save(); g.rotate(a); g.fillStyle = i % 6 ? '#e88bff' : '#ffe9a0'; g.fillRect(-4, 210, 8, i % 2 ? 14 : 22); g.restore(); } },
};
// { board, mat }: two sheets, and where each game's part of them is
export function heroArt(looks) {
  const c = canvas(W, H * looks.length), g = c.getContext('2d'); looks.forEach((k, i) => { g.save(); g.translate(0, i * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); BOARD[k](g); g.restore(); });
  const m = canvas(512 * looks.length, 512), q = m.getContext('2d'); looks.forEach((k, i) => { q.save(); q.translate(i * 512 + 256, 256); MAT[k](q); q.restore(); }); const n = looks.length;
  return { board: texture(c), mat: texture(m), boardUv: (i) => [0, 1 - (i + 1) / n, 1, 1 - i / n], matUv: (i) => [i / n, 0, (i + 1) / n, 1] };
}
