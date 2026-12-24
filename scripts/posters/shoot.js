// THE 109'S POSTERS, one for each day of the week (src/render/osm/tower109.js): the game's own characters, posed and lit
// for a picture, each then worked up as an art print in a manner of its own. Open
// http://localhost:5173/scripts/posters/shoot.html with the dev server running: they are shot one after another and each
// offered as a download, <n>.webp, for public/plateau/shibuya/posters/. The models' licences are in public/characters/CREDITS.txt.
import * as THREE from 'three';
import { loadModel } from '/src/render/chars/vrmChar.js';
import { photoPose } from '/src/render/chars/photoPoses.js';

const W = 1024, H = 1880;
const JP = '"Yu Gothic UI", "Yu Gothic", "Meiryo", sans-serif';

// one renderer for all; a character on nothing, w x h, framed from `from` to `to` of their height
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace;
async function person({ file, pose, face, yaw = 0, from = 0.3, to = 1.06, side = 0, key = [1.2, 1.6, 2.2], keyCol = 0xffffff, rim = 0xffffff, amb = 0.75, low = 0, fov = 18 }) {
  const got = await loadModel(file), vrm = got.vrm || got;
  const S = new THREE.Scene(); S.add(vrm.scene);
  const L = new THREE.DirectionalLight(keyCol, 2.6); L.position.set(...key); S.add(L);
  const B = new THREE.DirectionalLight(rim, 1.6); B.position.set(-key[0] * 1.5, 1.2, -2); S.add(B, new THREE.AmbientLight(0xffffff, amb));
  const fn = photoPose({ vrm }, pose, face);
  vrm.scene.rotation.y += yaw;
  for (let i = 0; i < 160; i++) { fn(1 / 60); vrm.update(1 / 60); } // (the hair and cloth come to rest)
  vrm.scene.updateMatrixWorld(true);
  const head = vrm.humanoid.getRawBoneNode('head').getWorldPosition(new THREE.Vector3()), tall = head.y * 1.13;
  const y0 = tall * from, y1 = tall * to, d = (y1 - y0) / 2 / Math.tan((fov * Math.PI) / 360), cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 60), cx = head.x * 0.6 + side;
  cam.position.set(cx, (y0 + y1) / 2 - low, d); cam.lookAt(cx, (y0 + y1) / 2, 0);
  R.setSize(W, H, false); R.setClearColor(0, 0); R.render(S, cam);
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(R.domElement, 0, 0);
  vrm.scene.traverse((o) => { o.geometry?.dispose(); });
  return c;
}

// ---- print
const text = (g, s, x, y, { font, size, fill = '#fff', align = 'left', max, skew = 0, stretch = 1, track = 0, rot = 0, line, stroke } = {}) => {
  g.save(); g.translate(x, y); g.rotate(rot); g.transform(1, 0, skew, 1, 0, 0); g.scale(1, stretch); g.font = `${size}px ${font}`.replace(/^/, font.startsWith('"Yu') ? '700 ' : ''); g.textAlign = align; g.textBaseline = 'alphabetic'; g.letterSpacing = `${track}px`;
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = stroke; g.strokeText(s, 0, 0, max); } if (fill) { g.fillStyle = fill; g.fillText(s, 0, 0, max); } g.restore();
};
const grad = (g, x0, y0, x1, y1, stops) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };
const grain = (g, a = 0.05) => { const n = document.createElement('canvas'); n.width = n.height = 256; const q = n.getContext('2d'), d = q.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, W, H); g.restore(); };
const dots = (g, x, y, w, h, step, r, col) => { g.fillStyle = col; for (let j = 0; j * step < h; j++) for (let i = 0; i * step < w; i++) { const k = r(i * step / w, j * step / h); if (k > 0.4) { g.beginPath(); g.arc(x + i * step + (j % 2) * step / 2, y + j * step, k, 0, 7); g.fill(); } } };

// ---- the pictures' own means: a shot as numbers, and what is made of them
const canvas = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// { a (its cover 0..1), l (its light 0..1) } per pixel, at a whole fraction of the sheet
function plates(c, div = 1) {
  const w = Math.round(W / div), h = Math.round(H / div), o = canvas(w, h), g = o.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, a = new Float32Array(w * h), l = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { a[i] = d[i * 4 + 3] / 255; const r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255; l[i] = 0.3 * r + 0.55 * gg + 0.15 * b; }
  return { w, h, a, l, d };
}
// painted pixel by pixel: f(x, y, i) → [r, g, b, a] (0..255, 0..1) or null
function paint(w, h, f) { const c = canvas(w, h), g = c.getContext('2d'), q = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = f(x, y, i); if (v) { q.data[i * 4] = v[0]; q.data[i * 4 + 1] = v[1]; q.data[i * 4 + 2] = v[2]; q.data[i * 4 + 3] = v[3] * 255; } } g.putImageData(q, 0, 0); return c; }
const hex = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16));
// one ink through a screen of dots: how dark at (u, v), its angle and pitch
function screen(P, dark, col, ang, pitch) {
  const c = canvas(), g = c.getContext('2d'), co = Math.cos(ang), si = Math.sin(ang), k = P.w / W, n = Math.ceil(Math.hypot(W, H) / pitch); g.fillStyle = col;
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = W / 2 + (i * co - j * si) * pitch, y = H / 2 + (i * si + j * co) * pitch; if (x < -9 || y < -9 || x > W + 9 || y > H + 9) continue; const q = Math.min(P.h - 1, Math.max(0, Math.round(y * k))) * P.w + Math.min(P.w - 1, Math.max(0, Math.round(x * k))), v = dark(q, x / W, y / H); if (v > 0.03) { g.beginPath(); g.arc(x, y, Math.sqrt(Math.min(1, v)) * pitch * 0.74, 0, 7); g.fill(); } }
  return c;
}
// how far each point is from the figure (pixels of P), a two-pass chamfer
function away(P) { const { w, h, a } = P, D = new Float32Array(w * h).map((_, i) => (a[i] > 0.5 ? 0 : 1e6)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) D[i] = Math.min(D[i], D[i - 1] + 1); if (y) { D[i] = Math.min(D[i], D[i - w] + 1); if (x) D[i] = Math.min(D[i], D[i - w - 1] + 1.414); if (x < w - 1) D[i] = Math.min(D[i], D[i - w + 1] + 1.414); } } for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) D[i] = Math.min(D[i], D[i + 1] + 1); if (y < h - 1) { D[i] = Math.min(D[i], D[i + w] + 1); if (x) D[i] = Math.min(D[i], D[i + w - 1] + 1.414); if (x < w - 1) D[i] = Math.min(D[i], D[i + w + 1] + 1.414); } } return D; }
// a dry brush stroke through points
const brush = (g, pts, width, col, hairs = 70) => { g.strokeStyle = col; g.lineCap = 'round'; for (let k = 0; k < hairs; k++) { const o = (k / hairs - 0.5) * width, dry = 0.35 + rnd() * 0.65, w = 1.5 + rnd() * width / hairs * 2.6; g.lineWidth = w; g.globalAlpha = 0.55 + rnd() * 0.45; g.beginPath(); pts.forEach(([x, y, nx, ny], i) => { if (i / pts.length > dry) return; const X = x + nx * o + (rnd() - 0.5) * 2, Y = y + ny * o + (rnd() - 0.5) * 2; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); } g.globalAlpha = 1; };
const splat = (g, x, y, r, col, n = 60) => { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = r * (0.3 + rnd() ** 2 * 3), q = (r / (3 + d / 12)) * rnd() + 1; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, q, 0, 7); g.fill(); } };
const paper = (g, col) => { g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalAlpha = 0.05; for (let i = 0; i < 900; i++) { g.strokeStyle = rnd() > 0.5 ? '#6b5a3e' : '#ffffff'; g.lineWidth = 1; const x = rnd() * W, y = rnd() * H, a = rnd() * 6.283; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14 * Math.cos(a), y + 14 * Math.sin(a), x + 24 * Math.cos(a + 0.6), y + 24 * Math.sin(a + 0.6)); g.stroke(); } g.globalAlpha = 1; };
const seal = (g, x, y, s, a, b) => { g.fillStyle = '#c8281e'; g.fillRect(x, y, s, s); text(g, a, x + s / 2, y + s * 0.47, { font: JP, size: s * 0.42, align: 'center', fill: '#f6eedf' }); text(g, b, x + s / 2, y + s * 0.9, { font: JP, size: s * 0.42, align: 'center', fill: '#f6eedf' }); };

const POSTERS = [
  // Sunday, ink: a red sun, the figure in black brush and wash on raw paper
  async (g) => {
    const p = await person({ file: 'emo.vrm', pose: 'cool', face: { relaxed: 0.3 }, yaw: -0.3, from: 0.5, to: 1.12, key: [-2, 1.2, 1.4], amb: 0.45, low: 0.04 }), P = plates(p);
    paper(g, '#efe6d3');
    const ring = []; for (let i = 0; i <= 140; i++) { const a = -2.2 + (i / 140) * 5.9; ring.push([W / 2 + Math.cos(a) * 372, 640 + Math.sin(a) * 372, Math.cos(a), Math.sin(a)]); }
    g.fillStyle = '#d5301f'; g.beginPath(); g.arc(W / 2, 640, 330, 0, 7); g.fill(); brush(g, ring, 86, '#1a1614', 110);
    const wash = paint(W, H, (x, y, i) => { const a = P.a[i]; if (a < 0.4) return null; const n = (Math.sin(x * 0.031 + y * 0.012) + Math.sin(y * 0.043 - x * 0.017)) * 0.05, l = P.l[i] + n; return l < 0.2 ? [22, 18, 17, 1] : l < 0.42 ? [70, 62, 58, 1] : l < 0.62 ? [176, 164, 148, 1] : [241, 233, 217, 1]; });
    g.drawImage(wash, 0, 0);
    splat(g, 250, 1500, 90, '#1a1614', 110); splat(g, 840, 1250, 60, '#1a1614', 70); splat(g, 760, 380, 34, '#d5301f', 40);
    for (const [y, l, w] of [[1690, 900, 120], [1800, 700, 80]]) brush(g, Array.from({ length: 60 }, (_, i) => [40 + (i / 60) * l, y + Math.sin(i / 11) * 16 - i * 0.7, 0, 1]), w, '#1a1614', 90);
    seal(g, W - 170, H - 230, 112, '渋', '谷');
  },
  // Monday, risograph: three inks, each its own screen, none quite in register
  async (g) => {
    const p = await person({ file: 'm9.vrm', pose: 'hero', face: null, yaw: 0.4, from: 0.755, to: 1.085, side: 0.02, key: [-1.8, 1.2, 1.6], amb: 0.5 }), P = plates(p, 2);
    paper(g, '#f3efe4'); g.globalCompositeOperation = 'multiply';
    g.drawImage(screen(P, (q, u, v) => (P.a[q] < 0.4 ? Math.max(0, 0.75 - Math.abs(v - 0.35) * 1.6) : 0.15 + (1 - P.l[q]) * 0.5), '#ffd400', 0.26, 15), 0, 0);
    g.drawImage(screen(P, (q, u, v) => (P.a[q] < 0.4 ? (Math.hypot(u - 0.62, (v - 0.3) * 1.84) < 0.36 ? 0.9 : 0) : (1 - P.l[q]) ** 1.3 * 0.95), '#ff3d7f', 1.31, 13), 17, -12);
    g.drawImage(screen(P, (q) => (P.a[q] < 0.4 ? 0 : Math.max(0, 1 - P.l[q] * 1.35) ** 1.1), '#0a3cff', 0.79, 11), -13, 9);
    g.fillStyle = '#0a3cff'; for (let i = 0; i < 9; i++) g.fillRect(60, 1560 + i * 26, 380 - i * 38, 11); g.globalCompositeOperation = 'source-over';
    for (const [i, c] of ['#ffd400', '#ff3d7f', '#0a3cff'].entries()) { g.fillStyle = c; g.beginPath(); g.arc(W - 70 - i * 46, H - 64, 17, 0, 7); g.fill(); }
  },
  // Tuesday, slit-scan: the rider smeared sideways by her own speed
  async (g) => {
    const p = await person({ file: 'outfits/remi_rider.vrm', pose: 'hero', face: { angry: 0.25 }, yaw: 0.6, from: 0.805, to: 1.1, side: -0.04, key: [1.4, 1.2, 2], rim: 0xff4060, amb: 0.75 });
    g.fillStyle = '#0a090d'; g.fillRect(0, 0, W, H);
    const P = plates(p), q = g.createImageData(W, H), D = q.data;
    for (let y = 0; y < H; y++) { // each row trails off to the left from where the figure ends, broken into bands
      const band = Math.floor(y / 23), k = Math.sin(band * 12.9898) * 43758.5453, r = k - Math.floor(k); let e = -1; for (let x = 0; x < W; x++) if (P.a[y * W + x] > 0.6) { e = x; break; }
      if (e < 0) continue; const len = 260 + r * 760, s = (y * W + Math.min(W - 1, e + 3 + Math.floor(r * 26))) * 4;
      for (let x = 0; x < e; x++) { const t = 1 - (e - x) / len; if (t <= 0) continue; const i = (y * W + x) * 4, m = t * t, hot = 1 - t; D[i] = Math.min(255, P.d[s] * m + 235 * hot * m * 1.7 + 30 * m); D[i + 1] = P.d[s + 1] * m * (1 - hot * 0.8); D[i + 2] = P.d[s + 2] * m * (1 - hot * 0.5) + 30 * hot * m; D[i + 3] = 255 * Math.min(1, t * 1.6); }
    }
    const c = canvas(); c.getContext('2d').putImageData(q, 0, 0); g.drawImage(c, 0, 0);
    g.globalAlpha = 0.35; g.drawImage(p, -70, 0); g.globalAlpha = 1; g.drawImage(p, 0, 0);
    g.fillStyle = '#ff1f3d'; for (let i = 0; i < 26; i++) { const y = rnd() * H, w = 60 + rnd() * 420; g.fillRect(rnd() * W * 0.6 - 60, y, w, 2 + rnd() * 5); }
    text(g, '速', W - 60, H - 90, { font: JP, size: 230, align: 'right', fill: '#ff1f3d' });
  },
  // Wednesday, collage: one face, sheet-high, cut into strips and put back wrong, each on its own paper
  async (g) => {
    const p = await person({ file: 'ao.vrm', pose: 'hero', face: { relaxed: 0.2 }, yaw: -0.05, from: 0.78, to: 1.03, amb: 0.95, fov: 14 }), cols = ['#ff5d3a', '#ffd23a', '#1fb6a6', '#2b3bd6', '#ff8ec4', '#f4efe2'], n = 7;
    paper(g, '#f4efe2');
    for (let k = 0; k < n; k++) {
      const y0 = (H / n) * k, h = H / n, dx = [-70, 60, -26, 96, -110, 40, -50][k], s = [1, 1.12, 1, 1.24, 0.94, 1.1, 1][k];
      g.save(); g.beginPath(); g.moveTo(0, y0 + (rnd() - 0.5) * 16); for (let x = 0; x <= W; x += 32) g.lineTo(x, y0 + (rnd() - 0.5) * 9); for (let x = W; x >= 0; x -= 32) g.lineTo(x, y0 + h - 7 + (rnd() - 0.5) * 9); g.closePath(); g.save(); g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 14; g.shadowOffsetY = 6; g.fillStyle = cols[(k * 2 + 1) % 6]; g.fill(); g.restore(); g.clip();
      if (k % 3 === 1) dots(g, 0, y0, W, h, 24, () => 6, 'rgba(255,255,255,0.7)'); if (k % 3 === 2) { g.fillStyle = 'rgba(20,16,28,0.16)'; for (let x = -h; x < W; x += 40) { g.beginPath(); g.moveTo(x, y0 + h); g.lineTo(x + h, y0); g.lineTo(x + h + 16, y0); g.lineTo(x + 16, y0 + h); g.fill(); } }
      g.translate(W / 2 + dx, y0 + h / 2); g.scale(s * (k === 3 ? -1 : 1), s); g.drawImage(k % 2 ? tone(p, '#141027', cols[(k + 3) % 6]) : p, -W / 2, -(y0 + h / 2)); g.restore();
    }
  },
  // Thursday, wave: flat colour, scales of waves behind and before, a gold sky
  async (g) => {
    const p = await person({ file: 'clara.vrm', pose: 'cool', face: null, yaw: 0.3, from: 0.46, to: 1.14, key: [-1.5, 1.3, 1.8], amb: 0.5 }), P = plates(p);
    g.fillStyle = grad(g, 0, 0, 0, H * 0.7, [[0, '#e9b949'], [1, '#f6e3b4']]); g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,0.28)'; for (let y = 0; y < 900; y += 8) for (let x = 0; x < W; x += 8) if (rnd() > 0.86) g.fillRect(x, y, 8, 8);
    g.fillStyle = '#c73a2b'; g.beginPath(); g.arc(700, 430, 250, 0, 7); g.fill();
    const waves = (y0, r, pal, sway) => { for (let row = 0; y0 + row * r * 0.5 < H + r; row++) for (let i = -1; i * 2 * r < W + 2 * r; i++) { const x = i * 2 * r + (row % 2) * r, y = y0 + row * r * 0.5 + Math.sin(x / 260 + sway) * 46; for (let k = 0; k < 5; k++) { g.fillStyle = pal[k % pal.length]; g.beginPath(); g.arc(x, y, r * (1 - k * 0.2), Math.PI, 0); g.fill(); } } };
    waves(1010, 92, ['#f4efe2', '#12355b'], 0);
    g.drawImage(paint(W, H, (x, y, i) => { if (P.a[i] < 0.4) return null; const l = P.l[i]; return l < 0.16 ? [15, 22, 38, 1] : l < 0.34 ? [24, 58, 96, 1] : l < 0.56 ? [58, 122, 150, 1] : l < 0.8 ? [232, 205, 168, 1] : [248, 238, 220, 1]; }), 0, 0);
    waves(1490, 124, ['#f4efe2', '#0d2a4a', '#f4efe2', '#2f7f9a'], 2);
    for (let i = 0; i < 90; i++) { g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(rnd() * W, 1300 + rnd() * 160, 2 + rnd() * 9, 0, 7); g.fill(); }
    seal(g, 60, 70, 104, '波', '間');
  },
  // Friday, gold lines: a dark figure, and its outline going out from it like rings in water
  async (g) => {
    const p = await person({ file: 'outfits/rachael_vampire.vrm', pose: 'hero', face: { relaxed: 0.5 }, yaw: -0.4, from: 0.83, to: 1.13, side: 0, key: [2.4, 0.8, 0.2], keyCol: 0xffd9a0, rim: 0xc08aff, amb: 0.16 }), P = plates(p, 2), D = away(P);
    g.fillStyle = grad(g, 0, 0, W, H, [[0, '#0b0a1e'], [0.5, '#2a1140'], [1, '#07060f']]); g.fillRect(0, 0, W, H);
    g.drawImage(paint(P.w, P.h, (x, y, i) => { const d = D[i]; if (d <= 0.5) return null; const w = d + Math.sin(x * 0.018 + d * 0.03) * 5 + Math.sin(y * 0.013) * 7, f = 11 + d * 0.028, t = Math.abs(((w / f) % 1) - 0.5) * 2, on = Math.max(0, (t - 0.72) / 0.28), k = Math.max(0.12, 1 - d / 520); return on > 0 ? [236, 190 - d * 0.06, 104, on * k] : null; }), 0, 0, W, H);
    g.drawImage(p, 0, 0);
    g.fillStyle = '#f0c46c'; for (let i = 0; i < 120; i++) { const x = rnd() * W, y = rnd() * H * 0.8, r = rnd() * 2.6; if (P.a[Math.floor(y / 2) * P.w + Math.floor(x / 2)] < 0.1) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
  },
  // Saturday, mosaic: a portrait in thousands of dots of colour, big and loose at the edges, fine at the face
  async (g) => {
    const p = await person({ file: 'akane.vrm', pose: 'hero', face: { happy: 0.4 }, yaw: -0.3, from: 0.8, to: 1.17, amb: 0.6 }), P = plates(p), pal = ['#ff5a36', '#ffb52e', '#ff7fb6', '#1f49ff', '#14c2b8', '#f7f1e3'].map(hex);
    g.fillStyle = '#17122b'; g.fillRect(0, 0, W, H); const fx = W * 0.5, fy = H * 0.56;
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < [2600, 9000, 46000][pass]; i++) {
      const x = rnd() * W, y = rnd() * H, q = Math.floor(y) * W + Math.floor(x), d = Math.hypot(x - fx, y - fy) / 900, inn = P.a[q] > 0.5, r = Math.max(3.4, [30, 14, 6][pass] * (0.45 + d) * (0.6 + rnd() * 0.6));
      if (inn) { if (pass === 0 && d < 0.5) continue; const j = 26; g.fillStyle = `rgb(${P.d[q * 4] + (rnd() - 0.5) * j},${P.d[q * 4 + 1] + (rnd() - 0.5) * j},${P.d[q * 4 + 2] + (rnd() - 0.5) * j})`; }
      else { if (rnd() > 0.72 - pass * 0.16) continue; const c = pal[Math.floor((Math.sin(x * 0.004 + 1) + Math.cos(y * 0.0031) + 2 + rnd() * 1.1) * 1.4) % 6], k = 0.55 + rnd() * 0.45; g.fillStyle = `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`; }
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  },
];
// a shot in two inks: its darks in one, its lights in the other
function tone(c, dark, light) { const P = plates(c), a = hex(dark), b = hex(light); return paint(W, H, (x, y, i) => { if (P.a[i] < 0.3) return null; const l = Math.min(1, P.l[i] * 1.25), t = l < 0.25 ? 0 : l < 0.5 ? 0.35 : l < 0.75 ? 0.7 : 1; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1]; }); }

window.shoot = async (i) => {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  seed = 77 + i * 991; await POSTERS[i](g); grain(g, 0.08);
  document.body.replaceChildren(c);
  const o = document.createElement('canvas'); o.width = 768; o.height = 1410; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, 768, 1410);
  return o.toDataURL('image/webp', i === 1 ? 0.7 : 0.86).split(',')[1];
};
if (!navigator.webdriver && !location.search.includes('quiet')) for (let i = 0; i < POSTERS.length; i++) { const a = document.createElement('a'); a.href = 'data:image/webp;base64,' + await window.shoot(i); a.download = `${i}.webp`; a.click(); }
