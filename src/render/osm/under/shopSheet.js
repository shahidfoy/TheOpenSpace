import * as THREE from 'three';

// THE SHOPS OF SHIBUCHIKA (arcadeLook.js), all made up: their names, their colours, and the picture of what is in them
export const SHOPS = [
  { jp: '花とみどり', en: 'HANAMI FLOWERS', c: '#2f6b45', wall: '#dfe6d6', glow: [0.5, 0.62, 0.42], kind: 'flowers' }, { jp: 'こむぎ堂', en: 'BAKERY & COFFEE', c: '#8a4f1e', wall: '#e9d3b0', glow: [0.8, 0.6, 0.34], kind: 'bread' },
  { jp: 'あしおと', en: 'SHOES', c: '#26292e', wall: '#e4e2dd', glow: [0.66, 0.65, 0.6], kind: 'shoes' }, { jp: '凪', en: 'NAGI CLOTHING', c: '#31496b', wall: '#ebe8e1', glow: [0.68, 0.66, 0.6], kind: 'clothes' },
  { jp: '月見堂', en: 'SWEETS', c: '#7a2638', wall: '#f0dfdc', glow: [0.76, 0.52, 0.5], kind: 'sweets' }, { jp: '夜長書店', en: 'BOOKS', c: '#1f4a4a', wall: '#cdb58f', glow: [0.68, 0.54, 0.36], kind: 'books' },
  { jp: 'はこや', en: 'BAGS & LEATHER', c: '#5b3a22', wall: '#ddd0bd', glow: [0.68, 0.58, 0.44], kind: 'bags' }, { jp: 'みる眼鏡', en: 'EYEWEAR', c: '#1d5f8a', wall: '#e3ebef', glow: [0.56, 0.66, 0.72], kind: 'glasses' },
];

// ---- what is in the shops: eight cells, four across and two down; in each, from the top: the name, the back wall, the goods before it (cut out)
const NAME = 80, BACK = 256; // px
export function shopSheet(small) {
  const k = small ? 0.5 : 1, c = document.createElement('canvas'); c.width = 2048 * k; c.height = 1024 * k; const g = c.getContext('2d'); g.scale(k, k); const F = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif';
  const rnd = (i) => Math.abs(Math.sin(i * 78.233 + 12.9) * 43758.5453) % 1, pick = (A, i) => A[Math.floor(rnd(i) * A.length)], box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); }, egg = (x, y, a, b, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  SHOPS.forEach((S, i) => {
    const X = (i % 4) * 512, Y = Math.floor(i / 4) * 512, B = Y + NAME, G = B + BACK; g.save(); g.beginPath(); g.rect(X, Y, 512, 512); g.clip();
    // its name, in its own colour on white or white on its colour
    const dark = i % 2 === 0; box(X, Y, 512, NAME, dark ? S.c : '#f4f2ec'); g.fillStyle = dark ? '#fff' : S.c; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 42px ${F}`; g.fillText(S.jp, X + 256, Y + 32, 420); g.font = `600 17px ${F}`; g.fillText(S.en, X + 256, Y + 65, 420);
    // the back wall: the colour of it, lit from over it, and its shelves
    box(X, B, 512, BACK, S.wall); const q = g.createLinearGradient(0, B, 0, G); q.addColorStop(0, 'rgba(255,250,235,0.55)'); q.addColorStop(0.5, 'rgba(255,250,235,0)'); q.addColorStop(1, 'rgba(40,30,20,0.28)'); g.fillStyle = q; g.fillRect(X, B, 512, BACK);
    const rows = S.kind === 'books' ? 6 : S.kind === 'clothes' ? 1 : 4, high = 218 / rows, wood = { books: '#6b4a2c', bread: '#9a6a3a', bags: '#8a6444' }[S.kind] || '#c9c5bc';
    for (let r = 0; r < rows; r++) {
      const y = B + 24 + high * (r + 1); if (S.kind !== 'clothes') { box(X + 14, y, 484, 5, wood); box(X + 14, y + 5, 484, 5, 'rgba(0,0,0,0.18)'); }
      for (let x = 20, n = 0; x < 486; n++) {
        const s = i * 991 + r * 97 + n, a = X + x;
        if (S.kind === 'books') { const w = 5 + rnd(s) * 8, h = high * (0.62 + rnd(s + 9) * 0.26); box(a, y - h, w, h, pick(['#a33a32', '#2d5b7a', '#d9c9a0', '#3f6b4a', '#22262e', '#c98a2e', '#e9e4d8', '#6c4a7c'], s + 3)); x += w + 0.6; }
        else if (S.kind === 'shoes') { const f = pick(['#22252a', '#8a5a34', '#f4f2ee', '#b8342e', '#2f5d8a', '#c9b48c'], s); for (const o of [0, 17]) { g.fillStyle = f; g.beginPath(); g.moveTo(a + o, y - 3); g.lineTo(a + o, y - 20); g.quadraticCurveTo(a + o + 9, y - 21, a + o + 13, y - 12); g.quadraticCurveTo(a + o + 30, y - 10, a + o + 31, y - 3); g.fill(); box(a + o, y - 4, 31, 3, '#ece8df'); } x += 62; }
        else if (S.kind === 'bags') { const w = 34 + rnd(s) * 18, h = 24 + rnd(s + 5) * 12, f = pick(['#7a4a26', '#2a2a2e', '#b5793c', '#8a2f2a', '#4a5a3c', '#d1b48a'], s + 2); g.strokeStyle = f; g.lineWidth = 3; g.beginPath(); g.arc(a + w / 2, y - h, w * 0.26, Math.PI, 0); g.stroke(); box(a, y - h, w, h, f); box(a, y - h, w, h * 0.34, 'rgba(255,255,255,0.14)'); egg(a + w / 2, y - h * 0.6, 2.4, 2.4, '#e9c66a'); x += w + 14; }
        else if (S.kind === 'glasses') { g.strokeStyle = pick(['#1c1f24', '#8a5a2e', '#b08a3a', '#3a5f8a', '#a33'], s); g.lineWidth = 3; for (const o of [0, 20]) { g.beginPath(); g.ellipse(a + 9 + o, y - 16, 8, 6.5, 0, 0, 7); g.stroke(); } box(a + 16, y - 18, 5, 2.5, g.strokeStyle); x += 52; }
        else if (S.kind === 'bread') { const f = pick(['#c9853a', '#b56a26', '#e0aa5a', '#9a5420'], s), w = 15 + rnd(s + 1) * 8; egg(a + w, y - 9, w, 9, f); egg(a + w - 3, y - 12, w * 0.55, 3.4, 'rgba(255,235,190,0.5)'); x += w * 2 + 3; }
        else if (S.kind === 'sweets') { const f = pick(['#f2b8c0', '#fff4ea', '#a8cf9a', '#8a5a3a', '#f0d070'], s), w = 26 + rnd(s) * 10; box(a, y - 24, w, 24, f); box(a + w / 2 - 2, y - 24, 4, 24, S.c); box(a, y - 14, w, 4, S.c); x += w + 7; }
        else if (S.kind === 'flowers') { const w = 30; box(a + 4, y - 15, w - 8, 15, pick(['#b9683e', '#d8d4ca', '#7d8b91'], s)); for (let m = 0; m < 9; m++) egg(a + 15 + (rnd(s + m) - 0.5) * 30, y - 22 - rnd(s + m * 3) * 18, 6, 6, m < 4 ? pick(['#3d7a44', '#57944f'], s + m) : pick(['#e8637a', '#f6d25a', '#fff', '#a06ac0', '#f08a4a'], s + m)); x += w + 8; }
        else { const f = pick(['#31496b', '#c9b99a', '#f2efe8', '#7a3a34', '#4f5c4a', '#22252a', '#9fb2c0'], s), w = 22; box(a, B + 66, w, 104 + rnd(s + 2) * 34, f); g.fillStyle = f; g.beginPath(); g.moveTo(a, B + 68); g.lineTo(a + w / 2, B + 56); g.lineTo(a + w, B + 68); g.fill(); box(a, B + 66, 5, 130, 'rgba(0,0,0,0.13)'); x += w + 3; }
      }
    }
    if (S.kind === 'clothes') { box(X + 14, B + 52, 484, 4, '#5a5f64'); box(X + 14, B + 24, 484, 5, '#c9c5bc'); for (let n = 0; n < 11; n++) box(X + 24 + n * 43, B + 12, 32, 12, pick(['#31496b', '#c9b99a', '#7a3a34', '#9fb2c0'], n + 70)); }
    // what stands before it, cut out: a table in the middle with its goods, and at either side something tall
    g.clearRect(X, G, 512, 512 - NAME - BACK); const E = Y + 512, T = E - 62;
    const top = (x0, x1, h = 62) => { box(x0, E - h, x1 - x0, 7, '#efe9dc'); box(x0 + 6, E - h + 7, x1 - x0 - 12, h - 7, wood); box(x0 + 6, E - h + 7, x1 - x0 - 12, 10, 'rgba(0,0,0,0.25)'); };
    if (S.kind === 'clothes') for (const [x, f, f2] of [[70, '#31496b', '#2a2d33'], [150, '#d9c9a6', '#5a4a3a'], [430, '#8a3a34', '#22252a']]) { const a = X + x; box(a - 2, E - 22, 4, 22, '#777'); egg(a, E - 3, 20, 3, '#555'); egg(a, E - 150, 9, 12, '#eee6da'); box(a - 4, E - 140, 8, 10, '#eee6da'); g.fillStyle = f; g.beginPath(); g.moveTo(a - 22, E - 130); g.lineTo(a + 22, E - 130); g.lineTo(a + 27, E - 78); g.lineTo(a + 17, E - 78); g.lineTo(a + 18, E - 68); g.lineTo(a - 18, E - 68); g.lineTo(a - 17, E - 78); g.lineTo(a - 27, E - 78); g.fill(); g.fillStyle = f2; g.beginPath(); g.moveTo(a - 17, E - 69); g.lineTo(a + 17, E - 69); g.lineTo(a + 14, E - 16); g.lineTo(a - 14, E - 16); g.fill(); }
    else { top(X + 24, X + 158); top(X + 354, X + 488); for (const x0 of [34, 364]) for (let n = 0; n < 5; n++) { const a = X + x0 + n * 24, s = i * 31 + n + x0;
      if (S.kind === 'flowers') { box(a, T - 22, 18, 22, '#9aa5aa'); for (let m = 0; m < 12; m++) egg(a + 9 + (rnd(s + m) - 0.5) * 30, T - 30 - rnd(s + m * 5) * 40, 7, 7, m < 5 ? '#3d7a44' : pick(['#e8637a', '#f6d25a', '#ffffff', '#a06ac0'], s + m)); }
      else if (S.kind === 'books') { const h = 12 + rnd(s) * 26; for (let m = 0; m < h; m += 5) box(a, T - m - 5, 20, 4.4, pick(['#a33a32', '#2d5b7a', '#d9c9a0', '#3f6b4a'], s + m)); }
      else if (S.kind === 'glasses') { box(a + 9, T - 26, 2, 26, '#888'); box(a, T - 30, 20, 5, pick(['#1c1f24', '#8a5a2e', '#3a5f8a'], s)); }
      else if (S.kind === 'bags') { box(a, T - 30, 21, 30, pick(['#7a4a26', '#b5793c', '#2a2a2e'], s)); g.strokeStyle = '#3a2616'; g.lineWidth = 2.5; g.beginPath(); g.arc(a + 10, T - 30, 7, Math.PI, 0); g.stroke(); }
      else if (S.kind === 'shoes') { box(a, T - 12, 22, 12, '#e9e4da'); box(a, T - 22, 20, 10, pick(['#22252a', '#8a5a34', '#b8342e'], s)); }
      else { egg(a + 10, T - 8, 12, 8, S.kind === 'bread' ? pick(['#c9853a', '#e0aa5a'], s) : pick(['#f2b8c0', '#a8cf9a', '#fff4ea'], s)); egg(a + 10, T - 19, 9, 7, S.kind === 'bread' ? '#b56a26' : '#f0d070'); } } }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
