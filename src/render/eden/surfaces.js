import * as THREE from 'three';
import { lean } from '../lean.js';
import { ROOM } from './layout.js';

// WHAT EDEN'S FLOORS ARE MADE OF. Each is drawn three times over at once: its colour, how high it stands (grooves, bevels,
// worn edges) and how rough it is (polish, scuffs, dust in the joints). The heights become a normal map, so lamps catch the
// edges and the grooves go dark. And ROOMED: a floor that mirrors the room it is in where that room really is: the room's
// own reflection (probes.js) is looked up from the spot on its walls the ray would meet.

const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const pad = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); return [c, g]; };
const TAU = Math.PI * 2, grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;

// draw(col, high, rough, n, R): the three pictures' pens, on squares of n that repeat. strength: how deep the relief reads
function made(sd, draw, { n = 1024, strength = 2.2, grain = 0.05, rough = '#808080' } = {}) {
  if (lean()) n /= 2;
  const [C, c] = pad(n), [H, h] = pad(n), [Q, q] = pad(n), R = rng(sd), k = n / 1024;
  h.fillStyle = '#808080'; h.fillRect(0, 0, n, n); q.fillStyle = rough; q.fillRect(0, 0, n, n);
  for (const g of [c, h, q]) g.scale(k, k);
  draw(c, h, q, 1024, R);
  const ci = c.getImageData(0, 0, n, n), hd = h.getImageData(0, 0, n, n).data, qi = q.getImageData(0, 0, n, n), A = new Uint8ClampedArray(n * n * 4), at = (x, y) => hd[(((y + n) % n) * n + ((x + n) % n)) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, m = (R() - 0.5) * 2, dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * strength + m * 0.012, dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength + m * 0.012, l = 1 / Math.hypot(dx, dy, 1);
    A[i] = 128 + dx * l * 127; A[i + 1] = 128 - dy * l * 127; A[i + 2] = 128 + l * 127; A[i + 3] = 255;
    const f = 1 + m * grain; ci.data[i] *= f; ci.data[i + 1] *= f; ci.data[i + 2] *= f;
    const u = Math.max(0, Math.min(255, qi.data[i] + m * 7)); qi.data[i] = qi.data[i + 1] = qi.data[i + 2] = u;
  }
  c.putImageData(ci, 0, 0); q.putImageData(qi, 0, 0); h.putImageData(new ImageData(A, n, n), 0, 0);
  const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lean() ? 4 : 12; return t; };
  return { map: tex(C, true), normalMap: tex(H, false), roughnessMap: tex(Q, false) };
}
// blots that run off one edge and on at the other
const blots = (g, n, R, count, r0, r1, col) => { for (let i = 0; i < count; i++) { const x = R() * n, y = R() * n, r = r0 + R() * (r1 - r0), f = col(R()); for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (x + ox + r < 0 || x + ox - r > n || y + oy + r < 0 || y + oy - r > n) continue; const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, f); gr.addColorStop(1, f.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } } };
const scuffs = (g, n, R, count, a) => { for (let i = 0; i < count; i++) { const x = R() * n, y = R() * n, t = R() * TAU, l = 14 + R() * 90, b = (R() - 0.5) * 0.7; g.strokeStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${a * (0.3 + R())})`; g.lineWidth = 0.6 + R() * 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * l * 0.5, y + Math.sin(t) * l * 0.5, x + Math.cos(t + b) * l, y + Math.sin(t + b) * l); g.stroke(); } };
// a plate with cut corners
const plate = (g, x, y, w, h, c) => { g.beginPath(); g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c); g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath(); };

// one plate, in all three pictures: a bevel all round, its own tone, polished in the middle and dull at the rim
function slab(c, h, q, x, y, w, d, cut, tone, shine, R) {
  for (let i = 0; i < 5; i++) { const o = 2 + i * 1.6; h.fillStyle = grey([70, 112, 146, 164, 172][i]); plate(h, x + o, y + o, w - o * 2, d - o * 2, cut); h.fill(); }
  c.fillStyle = tone; plate(c, x + 3, y + 3, w - 6, d - 6, cut); c.fill();
  const a = R() * TAU, gr = c.createLinearGradient(x + w / 2 - Math.cos(a) * w / 2, y + d / 2 - Math.sin(a) * d / 2, x + w / 2 + Math.cos(a) * w / 2, y + d / 2 + Math.sin(a) * d / 2); gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); c.fillStyle = gr; plate(c, x + 3, y + 3, w - 6, d - 6, cut); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1.5; plate(c, x + 7, y + 7, w - 14, d - 14, cut); c.stroke();
  q.fillStyle = shine; plate(q, x + 8, y + 8, w - 16, d - 16, cut); q.fill();
}
const bolt = (c, h, x, y) => { h.fillStyle = '#606060'; h.beginPath(); h.arc(x, y, 6, 0, TAU); h.fill(); h.fillStyle = '#c0c0c0'; h.beginPath(); h.arc(x, y, 4, 0, TAU); h.fill(); c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); c.fillStyle = 'rgba(190,200,215,0.35)'; c.beginPath(); c.arc(x, y, 3.6, 0, TAU); c.fill(); };
const slot = (c, h, q, x, y, w, d) => { h.fillStyle = '#3c3c3c'; h.fillRect(x, y, w, d); c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(x, y, w, d); q.fillStyle = '#d0d0d0'; q.fillRect(x, y, w, d); };

export const SURF = {
  // the bridge and the corridors: long armour plates, interlocked, with service hatches and tread
  armour: () => made(5, (c, h, q, n, R) => {
    c.fillStyle = '#08090c'; c.fillRect(0, 0, n, n); h.fillStyle = '#404040'; h.fillRect(0, 0, n, n); q.fillStyle = '#c0c0c0'; q.fillRect(0, 0, n, n);
    const T = ['#1a1f27', '#1d222b', '#181c23', '#20262f'], P = [[0, 0, 640, 256], [640, 0, 384, 256], [0, 256, 256, 512], [256, 256, 512, 256], [768, 256, 256, 512], [256, 512, 512, 256], [0, 768, 384, 256], [384, 768, 640, 256]];
    P.forEach(([x, y, w, d], i) => { slab(c, h, q, x, y, w, d, 26, T[i % 4], ['#565656', '#4c4c4c', '#606060', '#505050'][i % 4], R); for (const [bx, by] of [[34, 34], [w - 34, 34], [34, d - 34], [w - 34, d - 34]]) bolt(c, h, x + bx, y + by); });
    for (let i = 0; i < 9; i++) slot(c, h, q, 700 + i * 28, 96, 12, 64); for (let i = 0; i < 6; i++) slot(c, h, q, 72, 400 + i * 38, 112, 14);
    h.strokeStyle = '#8c8c8c'; h.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 4; for (const [x, y, w, d] of [[320, 304, 384, 160], [448, 816, 512, 160]]) { plate(h, x, y, w, d, 40); h.stroke(); plate(c, x, y, w, d, 40); c.stroke(); }
    blots(q, n, R, 34, 60, 190, (k) => (k < 0.6 ? 'rgba(200,200,200,0.16)' : 'rgba(20,20,20,0.18)')); scuffs(q, n, R, 260, 0.16); scuffs(c, n, R, 120, 0.035); blots(c, n, R, 20, 80, 220, () => 'rgba(0,0,0,0.16)');
  }, { strength: 2.6 }),
  // the lab: great pale composite panels, two-metre, a double seam and nothing else to catch dirt
  clean: () => made(9, (c, h, q, n, R) => {
    c.fillStyle = '#23272e'; c.fillRect(0, 0, n, n); h.fillStyle = '#383838'; h.fillRect(0, 0, n, n); q.fillStyle = '#a0a0a0'; q.fillRect(0, 0, n, n);
    for (const [x, y, w, d, t] of [[0, 0, 512, 1024, '#5a606b'], [512, 0, 512, 512, '#5f6570'], [512, 512, 512, 512, '#575d68']]) { slab(c, h, q, x, y, w, d, 58, t, '#4a4a4a', R); h.strokeStyle = '#7a7a7a'; h.lineWidth = 4; plate(h, x + 26, y + 26, w - 52, d - 52, 50); h.stroke(); c.strokeStyle = 'rgba(20,24,30,0.45)'; c.lineWidth = 2.5; plate(c, x + 26, y + 26, w - 52, d - 52, 50); c.stroke(); }
    blots(q, n, R, 26, 80, 240, (k) => (k < 0.5 ? 'rgba(170,170,170,0.14)' : 'rgba(20,20,20,0.12)')); scuffs(q, n, R, 160, 0.1); blots(c, n, R, 16, 100, 260, (k) => (k < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.07)'));
  }, { strength: 2.2, grain: 0.025 }),
  // the Collection: black marble in two-metre slabs, veins of gold and bone running through each its own way
  marble: () => made(77, (c, h, q, n, R) => {
    c.fillStyle = '#0a0807'; c.fillRect(0, 0, n, n); h.fillStyle = '#a0a0a0'; h.fillRect(0, 0, n, n); q.fillStyle = '#343434'; q.fillRect(0, 0, n, n);
    for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512]]) {
      c.save(); c.beginPath(); c.rect(x + 2, y + 2, 508, 508); c.clip(); q.save(); q.beginPath(); q.rect(x + 2, y + 2, 508, 508); q.clip();
      c.fillStyle = ['#15110f', '#130f0e', '#17120f', '#120f0f'][(R() * 4) | 0]; c.fillRect(x, y, 512, 512);
      for (let i = 0; i < 46; i++) { const u = x + R() * 512, v = y + R() * 512, r = 30 + R() * 130, gr = c.createRadialGradient(u, v, 0, u, v, r); gr.addColorStop(0, R() < 0.55 ? 'rgba(70,56,46,0.17)' : 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(u - r, v - r, r * 2, r * 2); }
      const vein = (u, v, a, w, col, len, deep) => { for (let s = 0; s < len; s++) { const a0 = a; a += (R() - 0.5) * 0.34 + (R() < 0.05 ? (R() - 0.5) * 1.2 : 0); const u1 = u + Math.cos(a) * 12, v1 = v + Math.sin(a) * 12; c.strokeStyle = col; c.lineWidth = Math.max(0.35, w * (0.5 + R() * 0.8) * (1 - s / len)); c.beginPath(); c.moveTo(u, v); c.lineTo(u1, v1); c.stroke(); if (deep) { q.strokeStyle = '#5c5c5c'; q.lineWidth = c.lineWidth * 1.6; q.beginPath(); q.moveTo(u, v); q.lineTo(u1, v1); q.stroke(); } u = u1; v = v1; if (deep < 2 && R() < 0.045) vein(u, v, a0 + (R() < 0.5 ? 0.45 : -0.45), w * 0.55, col, (len - s) * 0.5, deep + 1); } };
      const dir = R() * TAU; for (let i = 0; i < 4; i++) vein(x + R() * 512, y + R() * 512, dir + R() * 0.6, 2.6, `rgba(214,164,88,${0.5 + R() * 0.3})`, 50, 1); for (let i = 0; i < 9; i++) vein(x + R() * 512, y + R() * 512, dir + R(), 1.1, `rgba(200,184,164,${0.1 + R() * 0.16})`, 44, 2);
      c.restore(); q.restore();
    }
    h.strokeStyle = '#707070'; c.strokeStyle = '#040303'; h.lineWidth = 4; c.lineWidth = 3; for (const p of [0, 512]) for (const g of [h, c]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, n); g.moveTo(0, p); g.lineTo(n, p); g.stroke(); }
    blots(q, n, R, 22, 80, 220, (k) => (k < 0.5 ? 'rgba(120,120,120,0.13)' : 'rgba(0,0,0,0.1)')); scuffs(q, n, R, 130, 0.09);
  }, { strength: 1.5, grain: 0.03 }),
  // the Garden's paths: flags of every size, worn round at the edges, moss in the joints
  flags: () => made(41, (c, h, q, n, R) => {
    c.fillStyle = '#2c3220'; c.fillRect(0, 0, n, n); h.fillStyle = '#2c2c2c'; h.fillRect(0, 0, n, n); q.fillStyle = '#f0f0f0'; q.fillRect(0, 0, n, n); blots(c, n, R, 120, 10, 40, (k) => (k < 0.6 ? 'rgba(70,96,40,0.5)' : 'rgba(20,16,10,0.5)'));
    const S = [[0, 0, 420, 300], [420, 0, 300, 300], [720, 0, 304, 440], [0, 300, 260, 400], [260, 300, 460, 260], [260, 560, 300, 464], [560, 560, 464, 220], [720, 440, 304, 120], [0, 700, 260, 324], [560, 780, 464, 244]];
    for (const [x, y, w, d] of S) {
      const P = [], m = 18, step = 26, wob = () => (R() - 0.5) * 8; const X0 = x + 7, X1 = x + w - 7, Y0 = y + 7, Y1 = y + d - 7;
      for (let u = X0 + m; u < X1 - m; u += step) P.push([u, Y0 + wob()]); for (let v = Y0 + m; v < Y1 - m; v += step) P.push([X1 + wob(), v]); for (let u = X1 - m; u > X0 + m; u -= step) P.push([u, Y1 + wob()]); for (let v = Y1 - m; v > Y0 + m; v -= step) P.push([X0 + wob(), v]);
      const cx = x + w / 2, cy = y + d / 2, shape = (g, k) => { g.beginPath(); P.forEach(([u, v], i) => { const nx = P[(i + 1) % P.length], a = cx + (u - cx) * k, b = cy + (v - cy) * k, e = cx + (nx[0] - cx) * k, f = cy + (nx[1] - cy) * k; if (!i) g.moveTo((a + e) / 2, (b + f) / 2); else g.quadraticCurveTo(a, b, (a + e) / 2, (b + f) / 2); }); g.closePath(); };
      for (let i = 0; i < 7; i++) { const v = 74 + i * 17; h.fillStyle = grey(v); shape(h, 1 - i * 0.011); h.fill(); }
      const t = 0.82 + R() * 0.3; c.fillStyle = `rgb(${118 * t | 0},${113 * t | 0},${103 * t | 0})`; shape(c, 1); c.fill(); q.fillStyle = grey(165 + R() * 30); shape(q, 0.99); q.fill();
      for (const g of [c, h]) { g.save(); shape(g, 0.99); g.clip(); } for (let i = 0; i < 60; i++) { const u = x + R() * w, v = y + R() * d, r = 6 + R() * 44, dark = R() < 0.5; for (const [g, a] of [[c, 0.12], [h, 0.13]]) { const gr = g.createRadialGradient(u, v, 0, u, v, r); gr.addColorStop(0, `rgba(${dark ? '0,0,0' : '255,250,235'},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(u - r, v - r, r * 2, r * 2); } }
      if (R() < 0.5) { let u = x + R() * w, v = y; h.strokeStyle = '#4c4c4c'; c.strokeStyle = 'rgba(20,18,14,0.6)'; h.lineWidth = 3; c.lineWidth = 2; for (const g of [h, c]) { g.beginPath(); g.moveTo(u, v); } while (v < y + d) { u += (R() - 0.5) * 34; v += 16; h.lineTo(u, v); c.lineTo(u, v); } h.stroke(); c.stroke(); }
      for (const g of [c, h]) g.restore();
    }
    for (let i = 0; i < 1500; i++) { const u = R() * n, v = R() * n; h.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},0.16)`; h.fillRect(u, v, 2, 2); }
  }, { strength: 3.4, grain: 0.1 }),
  // mown grass seen from standing height: blades, thousands, lying every way, light tips over dark roots
  lawn: () => made(31, (c, h, q, n, R) => {
    c.fillStyle = '#16260f'; c.fillRect(0, 0, n, n); h.fillStyle = '#202020'; h.fillRect(0, 0, n, n); q.fillStyle = '#e6e6e6'; q.fillRect(0, 0, n, n); blots(c, n, R, 60, 50, 190, (k) => (k < 0.5 ? 'rgba(46,74,24,0.5)' : 'rgba(10,20,8,0.45)'));
    const N = lean() ? 9000 : 19000;
    for (let i = 0; i < N; i++) { const k = i / N, x = R() * n, y = R() * n, a = R() * TAU, l = 9 + R() * 19, w = 1.3 + R() * 1.7, b = (R() - 0.5) * 9, ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, hue = 86 + R() * 26, lum = 11 + k * 17 + R() * 7, v = 60 + k * 160 | 0;
      for (const [ox, oy] of [[0, 0], [ex > n || x > n - 28 ? -n : ex < 0 || x < 28 ? n : 0, ey > n || y > n - 28 ? -n : ey < 0 || y < 28 ? n : 0]]) { for (const [g, s] of [[c, `hsl(${hue},${46 + R() * 16}%,${lum}%)`], [h, grey(v)]]) { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo((x + ex) / 2 + ox - Math.sin(a) * b, (y + ey) / 2 + oy + Math.cos(a) * b, ex + ox, ey + oy); g.stroke(); } if (!ox && !oy && x > 28 && x < n - 28 && y > 28 && y < n - 28) break; } }
  }, { strength: 2.4, grain: 0.08 }),
  // the Quarters: wide oiled boards, their grain, a groove between
  boards: () => made(11, (c, h, q, n, R) => {
    c.fillStyle = '#1c0f08'; c.fillRect(0, 0, n, n); h.fillStyle = '#404040'; h.fillRect(0, 0, n, n); q.fillStyle = '#b0b0b0'; q.fillRect(0, 0, n, n);
    for (let r = 0; r < 6; r++) { const y = (r * n) / 6, d = n / 6; let x = -R() * 500; while (x < n) { const w = 420 + R() * 460, k = 0.72 + R() * 0.42; for (const ox of [0, n]) {
      const X = x - (x + w > n && ox ? n : 0); if (ox && X === x) break;
      h.fillStyle = '#6a6a6a'; h.fillRect(X + 1, y + 1, w - 2, d - 2); h.fillStyle = '#9a9a9a'; h.fillRect(X + 4, y + 4, w - 8, d - 8); c.fillStyle = `rgb(${104 * k | 0},${64 * k | 0},${38 * k | 0})`; c.fillRect(X + 2, y + 2, w - 4, d - 4); q.fillStyle = '#626262'; q.fillRect(X + 4, y + 4, w - 8, d - 8); }
      c.save(); h.save(); for (const g of [c, h]) { g.beginPath(); g.rect(x + 3, y + 3, w - 6, d - 6); g.clip(); }
      const kn = R() < 0.4 ? [x + w * (0.25 + R() * 0.5), y + d * (0.3 + R() * 0.4)] : null, f = R() * 6;
      for (let i = 0; i < 42; i++) { const yy = y + (i / 42) * d, a = 0.1 + R() * 0.28; for (const [g, s] of [[c, `rgba(${R() < 0.75 ? '30,14,6' : '190,130,80'},${a})`], [h, `rgba(0,0,0,${a * 0.5})`]]) { g.strokeStyle = s; g.lineWidth = 0.8 + R() * 1.8; g.beginPath(); for (let u = x; u <= x + w; u += 18) { let v = yy + Math.sin(u * 0.008 + f) * 7 + Math.sin(u * 0.021 + i * 0.3) * 2; if (kn) { const du = (u - kn[0]) / 60, dv = v - kn[1]; v += (dv > 0 ? 1 : -1) * 17 * Math.exp(-du * du) * Math.exp(-Math.abs(dv) / 30); } if (u === x) g.moveTo(u, v); else g.lineTo(u, v); } g.stroke(); } }
      if (kn) { c.fillStyle = 'rgba(26,12,5,0.75)'; c.beginPath(); c.ellipse(kn[0], kn[1], 13, 8, 0, 0, TAU); c.fill(); }
      c.restore(); h.restore(); x += w; } }
    scuffs(q, n, R, 160, 0.14); blots(q, n, R, 20, 80, 220, () => 'rgba(170,170,170,0.12)');
  }, { strength: 1.8, grain: 0.05 }),
};

// (each made once, whoever asks)
for (const k in SURF) { const f = SURF[k]; let had = null; SURF[k] = () => (had ||= f()); }

// ---------------------------------------------------------------- floors that mirror their room
export const HERE = { uB0: { value: new THREE.Vector3(-1e3, -1e3, -1e3) }, uB1: { value: new THREE.Vector3(1e3, 1e3, 1e3) }, uBP: { value: new THREE.Vector3() } };
export function stand(id, at) { const r = ROOM[id]; HERE.uB0.value.set(r.x0, 0, r.z0); HERE.uB1.value.set(r.x1, r.h, r.z1); HERE.uBP.value.copy(at); }
export function roomed(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, HERE);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const read = 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', chunk = THREE.ShaderChunk.envmap_physical_pars_fragment;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 uB0, uB1, uBP;').replace('#include <envmap_physical_pars_fragment>', chunk.replace(read, `
      if (all(greaterThan(vAt, uB0 - 0.2)) && all(lessThan(vAt, uB1 + 0.2))) { vec3 a = (uB1 - vAt) / reflectVec, b = (uB0 - vAt) / reflectVec, m = max(a, b); reflectVec = normalize(vAt + reflectVec * min(min(m.x, m.y), m.z) - uBP); }
      ${read}`));
  };
  m.customProgramCacheKey = () => 'roomed';
  return m;
}
