// SHIBUYA PUNK, DRAWN: the shared kit for the street's hand-made layer (docs/SHIBUYA_PUNK_PLAN.md). Ink black,
// paper white and four spot colours at full strength; heavy outlines with a white keyline like a die-cut sticker;
// halftone dots and speed lines instead of gradients; katakana sound effects; torn paper and tape. Everything is
// drawn here on canvases at load (no downloaded images, no real brands, bands or artworks).
//
//   PAL                       the palette (sRGB hex)
//   rng(seed)                 a small seeded random
//   halftone(g, x, y, w, h, o)    dots growing along a direction (o: { col, cell, angle, from, to })
//   burst(g, cx, cy, r0, r1, n, o)  a jagged comic burst (o: { fill, ink, seed, line })
//   speedLines(g, cx, cy, r0, r1, n, o)  radial speed lines (o: { col, seed, width })
//   tornPath(g, x, y, w, h, seed, rough)  a torn-paper rectangle path (filled or clipped by the caller)
//   inkText(g, text, x, y, o)  chunky slanted lettering with a black outline and a white keyline
//   punkAtlas(quality)        the paste-up atlas: posters (1 x 2 cells) and stickers (1 x 1), with their UVs

export const PAL = { ink: '#121016', paper: '#f4efe2', pink: '#ff2e88', yellow: '#f7f21a', cyan: '#19d3ff', orange: '#ff5a1f', violet: '#8a3cff', red: '#e8182c' };
export const SPOT = [PAL.pink, PAL.yellow, PAL.cyan, PAL.orange];
export const JP_FONT = "'Hiragino Sans', 'Yu Gothic', 'Meiryo', 'Noto Sans JP', 'Noto Sans CJK JP', sans-serif";
export const DISPLAY = "'Arial Black', 'Helvetica Neue', Impact, system-ui, sans-serif";
// sound effects (the game's own lettering, read as a comic's): impact, rumble, dash, crash, slash, shock
export const SFX = ['ドン', 'バン', 'ゴゴゴ', 'ザッ', 'ガッ', 'ドドド', 'ズバッ', 'バキッ', 'ゴッ', 'シュッ'];

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const pick = (R, a) => a[Math.floor(R() * a.length) % a.length];

// dots on a grid turned by `angle`, each sized by where it sits along the direction (from → to: 0..1 of its radius)
export function halftone(g, x, y, w, h, { col = PAL.ink, cell = 10, angle = 0.4, from = 0.05, to = 0.5, dir = 0 } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = col;
  const cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2, ca = Math.cos(angle), sa = Math.sin(angle), dx = Math.cos(dir), dy = Math.sin(dir);
  for (let i = -R; i <= R; i += cell) for (let j = -R; j <= R; j += cell) {
    const px = cx + i * ca - j * sa, py = cy + i * sa + j * ca;
    if (px < x - cell || px > x + w + cell || py < y - cell || py > y + h + cell) continue;
    const t = Math.min(1, Math.max(0, 0.5 + (((px - cx) * dx + (py - cy) * dy) / (R * 2)) * 1.4));
    const r = (from + (to - from) * t) * cell;
    if (r < 0.4) continue;
    g.beginPath(); g.arc(px, py, r, 0, 6.283); g.fill();
  }
  g.restore();
}

// a comic burst: n spikes between radius r0 (the notches) and r1 (the points), a little irregular
export function burstPath(g, cx, cy, r0, r1, n, seed = 1, squash = 1) {
  const R = rng(seed);
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + (R() - 0.5) * 0.12, r = (i % 2 ? r0 : r1) * (0.86 + R() * 0.28);
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * squash;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}
export function burst(g, cx, cy, r0, r1, n, { fill = PAL.yellow, ink = PAL.ink, seed = 1, line = 6, squash = 1, keyline = 0 } = {}) {
  g.save(); g.lineJoin = 'miter';
  burstPath(g, cx, cy, r0, r1, n, seed, squash);
  if (keyline) { g.strokeStyle = PAL.paper; g.lineWidth = line + keyline * 2; g.stroke(); }
  g.fillStyle = fill; g.fill();
  if (line) { g.strokeStyle = ink; g.lineWidth = line; g.stroke(); }
  g.restore();
}

// radial speed lines: wedges that thin to a point toward the middle
export function speedLines(g, cx, cy, r0, r1, n, { col = PAL.ink, seed = 3, width = 0.035 } = {}) {
  const R = rng(seed);
  g.save(); g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, w = width * (0.4 + R()), ri = r0 * (0.8 + R() * 0.5);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
    g.lineTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1);
    g.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1);
    g.fill();
  }
  g.restore();
}
// parallel speed lines across a box (a dash, a wipe)
export function dashLines(g, x, y, w, h, n, { col = PAL.ink, seed = 5, slant = -0.18 } = {}) {
  const R = rng(seed);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const py = y + R() * h, len = w * (0.3 + R() * 0.7), px = x + R() * (w - len * 0.5), th = 1 + R() * 4;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + len, py + len * slant - th / 2); g.lineTo(px + len, py + len * slant + th / 2); g.closePath(); g.fill();
  }
  g.restore();
}

// a torn-paper rectangle: every edge ragged (rough: how deep the tears go, px)
export function tornPath(g, x, y, w, h, seed = 1, rough = 6) {
  const R = rng(seed), pts = [], step = 9;
  const edge = (x0, y0, x1, y1, nx, ny) => {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step));
    for (let i = 0; i < n; i++) { const t = i / n, d = (R() - 0.3) * rough; pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]); }
  };
  edge(x, y, x + w, y, 0, 1); edge(x + w, y, x + w, y + h, -1, 0); edge(x + w, y + h, x, y + h, 0, -1); edge(x, y + h, x, y, 1, 0);
  g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
}
// a strip of tape across a corner
export function tape(g, x, y, ang, len = 60, col = 'rgba(240,232,200,0.85)') {
  g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = col;
  g.beginPath(); g.moveTo(-len / 2, -9); g.lineTo(len / 2, -11); g.lineTo(len / 2 + 2, 10); g.lineTo(-len / 2 - 1, 9); g.closePath(); g.fill();
  g.restore();
}

// chunky lettering: a white keyline outside a heavy ink outline, then the fill; slanted (skew) and turned (rot)
export function inkText(g, text, x, y, { size = 64, fill = PAL.yellow, ink = PAL.ink, keyline = true, font = DISPLAY, weight = 900, skew = -0.2, rot = 0, align = 'center', maxW = 0, line = 0 } = {}) {
  const jp = /[^\x00-\x7f]/.test(text);
  g.save();
  g.translate(x, y); g.rotate(rot); g.transform(1, 0, skew, 1, 0, 0);
  g.font = `${jp ? '' : 'italic '}${weight} ${size}px ${jp ? JP_FONT : font}`;
  g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (maxW) { const m = g.measureText(text).width; if (m > maxW) { const s = maxW / m; g.scale(s, 1); } }
  const lw = line || Math.max(4, size * 0.16);
  if (keyline) { g.strokeStyle = PAL.paper; g.lineWidth = lw * 2.1; g.strokeText(text, 0, 0); }
  g.strokeStyle = ink; g.lineWidth = lw; g.strokeText(text, 0, 0);
  g.fillStyle = fill; g.fillText(text, 0, 0);
  g.restore();
}
// vertical katakana (one glyph under the next)
export function inkTextV(g, text, x, y, o = {}) {
  const ch = [...text], s = o.size || 64;
  ch.forEach((c, i) => inkText(g, c === 'ー' ? '｜' : c, x, y + (i - (ch.length - 1) / 2) * s * 1.02, { ...o, skew: 0 }));
}
// a paint drip down from a line (a throw-up's or a tag's)
export function drips(g, x0, x1, y, col, seed = 9, n = 5) {
  const R = rng(seed);
  g.save(); g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const x = x0 + R() * (x1 - x0), w = 3 + R() * 5, len = 14 + R() * 60;
    g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w / 2, y + len); g.arc(x, y + len, w / 2, 0, Math.PI); g.closePath(); g.fill();
  }
  g.restore();
}

// ---------------------------------------------------------------- the paste-up atlas
// invented bands, crews and events only
const BANDS = ['NEON KAIJU', 'CHROME RATS', 'SUBWAY SAINTS', 'ACID MIKO', 'STATIC DOLLS', 'VOID TANUKI', 'RUST ANGELS', 'BIT CRUSH'];
const BANDS_JP = ['爆音', '反逆', '夜行', '電脳', '暴走', '狂犬', '残響', '零'];
const TAGS = ['KRSH', 'RIOT', 'GLOW', 'ZOOM', 'NOVA', 'HYPE', 'DUST', 'VEXX'];
const STICK_WORDS = ['PUNK', 'NO SLEEP', 'SHIBUYA', 'LOUD', 'EDEN', 'B2F', 'RAVE', '24H'];

// posters: 256 x 512, drawn into a clip of their torn shape
function poster(g, x, y, k, seed) {
  const R = rng(seed), W = 256, H = 512, bg = pick(R, [PAL.paper, PAL.paper, PAL.yellow, PAL.pink, PAL.cyan, PAL.ink]), fg = bg === PAL.ink ? PAL.paper : PAL.ink;
  const acc = pick(R, SPOT.filter((c) => c !== bg));
  g.save();
  tornPath(g, x + 6, y + 6, W - 12, H - 12, seed, 7);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowOffsetY = 3; g.fillStyle = bg; g.fill(); g.restore();
  g.clip();
  const t = k % 6;
  if (t === 0) { // a gig bill: a burst, the band's name across it, the date
    speedLines(g, x + W / 2, y + 190, 40, 260, 40, { col: acc, seed });
    burst(g, x + W / 2, y + 190, 70, 118, 14, { fill: acc, seed, line: 7 });
    inkText(g, BANDS[seed % BANDS.length], x + W / 2, y + 190, { size: 46, fill: PAL.paper, maxW: 220, rot: -0.12 });
    inkText(g, BANDS_JP[seed % BANDS_JP.length], x + W / 2, y + 340, { size: 70, fill: fg === PAL.ink ? PAL.ink : PAL.paper, keyline: false, line: 2, ink: fg });
    g.fillStyle = fg; g.font = `900 30px ${DISPLAY}`; g.textAlign = 'center';
    g.fillText(`${10 + (seed % 3)}.${String(1 + (seed % 28)).padStart(2, '0')} SAT`, x + W / 2, y + 420);
    g.font = `700 20px ${JP_FONT}`; g.fillText('B2F LIVE HOUSE · OPEN 18:00', x + W / 2, y + 456, W - 30);
  } else if (t === 1) { // a manga panel: halftone sky, speed lines, a big sound effect
    halftone(g, x, y, W, H, { col: acc, cell: 11, angle: 0.5, from: 0.05, to: 0.45, dir: -1.2 });
    speedLines(g, x + W * 0.6, y + H * 0.35, 30, 420, 60, { col: PAL.ink, seed, width: 0.02 });
    g.strokeStyle = PAL.ink; g.lineWidth = 8;
    g.beginPath(); g.moveTo(x + 12, y + 300); g.lineTo(x + W - 12, y + 250); g.stroke();
    inkTextV(g, SFX[seed % SFX.length], x + W * 0.5, y + 150, { size: 84, fill: PAL.paper });
    inkText(g, BANDS_JP[(seed + 3) % BANDS_JP.length], x + W / 2, y + 400, { size: 58, fill: PAL.yellow });
  } else if (t === 2) { // a wanted sheet
    g.fillStyle = PAL.paper; g.fillRect(x, y, W, H);
    inkText(g, 'WANTED', x + W / 2, y + 62, { size: 52, fill: PAL.red, keyline: false, line: 4, skew: 0 });
    inkText(g, '指名手配', x + W / 2, y + 116, { size: 34, fill: PAL.ink, keyline: false, line: 1, skew: 0 });
    halftone(g, x + 34, y + 148, W - 68, 210, { col: PAL.ink, cell: 7, from: 0.08, to: 0.4, dir: 1.57 });
    g.fillStyle = PAL.ink; g.beginPath(); g.arc(x + W / 2, y + 230, 46, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(x + W / 2, y + 360, 90, 70, 0, Math.PI, 0); g.fill();
    g.fillStyle = acc; g.fillRect(x + W / 2 - 40, y + 218, 80, 14); // (the mask band)
    g.strokeStyle = PAL.ink; g.lineWidth = 5; g.strokeRect(x + 34, y + 148, W - 68, 210);
    g.fillStyle = PAL.ink; g.font = `900 34px ${DISPLAY}`; g.textAlign = 'center';
    g.fillText(`¥${(1 + (seed % 9)) * 1000},000`, x + W / 2, y + 404);
    g.font = `700 18px ${JP_FONT}`; g.fillText(`"${TAGS[seed % TAGS.length]}" 渋谷で目撃`, x + W / 2, y + 444);
  } else if (t === 3) { // a rave flyer: hazard stripes and a slanted title
    g.fillStyle = PAL.ink; g.fillRect(x, y, W, H);
    g.save(); g.translate(x + W / 2, y + H / 2); g.rotate(-0.5);
    for (let i = -12; i < 12; i++) { g.fillStyle = i % 2 ? acc : PAL.ink; g.fillRect(i * 34, -400, 34, 800); }
    g.restore();
    g.fillStyle = PAL.ink; g.fillRect(x, y + 170, W, 170);
    inkText(g, 'ALL', x + W / 2, y + 210, { size: 56, fill: acc });
    inkText(g, 'NIGHT', x + W / 2, y + 280, { size: 66, fill: PAL.paper });
    inkText(g, '渋谷', x + W / 2, y + 430, { size: 72, fill: PAL.paper });
  } else if (t === 4) { // a big eye in halftone
    g.fillStyle = bg; g.fillRect(x, y, W, H);
    halftone(g, x, y, W, H, { col: acc, cell: 9, from: 0.45, to: 0.05, dir: 1.57 });
    g.fillStyle = PAL.paper; g.strokeStyle = PAL.ink; g.lineWidth = 9;
    g.beginPath(); g.moveTo(x + 24, y + 230); g.quadraticCurveTo(x + W / 2, y + 120, x + W - 24, y + 230); g.quadraticCurveTo(x + W / 2, y + 330, x + 24, y + 230); g.fill(); g.stroke();
    g.fillStyle = acc; g.beginPath(); g.arc(x + W / 2, y + 230, 52, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = PAL.ink; g.beginPath(); g.arc(x + W / 2, y + 230, 24, 0, 6.283); g.fill();
    g.fillStyle = PAL.paper; g.beginPath(); g.arc(x + W / 2 + 16, y + 214, 10, 0, 6.283); g.fill();
    inkText(g, 'WE SEE YOU', x + W / 2, y + 410, { size: 38, fill: PAL.paper, maxW: 220 });
  } else { // a calligraphy sheet with drips
    g.fillStyle = bg; g.fillRect(x, y, W, H);
    const word = BANDS_JP[(seed + 5) % BANDS_JP.length];
    g.fillStyle = fg === PAL.paper ? PAL.paper : PAL.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 120px ${JP_FONT}`;
    [...word].forEach((c, i) => g.fillText(c, x + W / 2 + (R() - 0.5) * 20, y + 150 + i * 140));
    drips(g, x + 50, x + W - 50, y + 150 + ([...word].length - 1) * 140 + 62, g.fillStyle, seed, 5);
    g.fillStyle = acc; g.beginPath(); g.arc(x + W - 50, y + H - 60, 30, 0, 6.283); g.fill(); // (a seal)
  }
  g.restore();
  if (R() < 0.7) tape(g, x + 30, y + 22, -0.6); if (R() < 0.6) tape(g, x + W - 30, y + 24, 0.6);
}

// stickers: 256 x 256, die-cut with a white keyline
function sticker(g, x, y, k, seed) {
  const R = rng(seed), cx = x + 128, cy = y + 128, acc = pick(R, SPOT), acc2 = pick(R, SPOT.filter((c) => c !== acc));
  const t = k % 8;
  g.save();
  if (t === 0) { // a burst with a sound effect
    burst(g, cx, cy, 70, 112, 12, { fill: acc, seed, line: 8, keyline: 7 });
    inkText(g, pick(R, SFX), cx, cy, { size: 64, fill: PAL.paper, maxW: 160 });
  } else if (t === 1) { // a round face with crossed-out eyes
    g.fillStyle = PAL.paper; g.beginPath(); g.arc(cx, cy, 108, 0, 6.283); g.fill();
    g.fillStyle = acc; g.strokeStyle = PAL.ink; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, 96, 0, 6.283); g.fill(); g.stroke();
    g.lineCap = 'round'; g.lineWidth = 11;
    for (const ex of [-34, 34]) { g.beginPath(); g.moveTo(cx + ex - 14, cy - 34); g.lineTo(cx + ex + 14, cy - 6); g.moveTo(cx + ex + 14, cy - 34); g.lineTo(cx + ex - 14, cy - 6); g.stroke(); }
    g.beginPath(); g.moveTo(cx - 44, cy + 34); g.quadraticCurveTo(cx, cy + 64 - R() * 40, cx + 44, cy + 34); g.stroke();
  } else if (t === 2) { // a throw-up: bubble letters, two colours, drips
    const word = pick(R, TAGS);
    inkText(g, word, cx, cy, { size: 92, fill: acc, maxW: 220, skew: -0.3, rot: -0.1, line: 14 });
    drips(g, cx - 90, cx + 90, cy + 36, acc, seed, 4);
    halftone(g, cx - 110, cy - 30, 220, 30, { col: acc2, cell: 6, from: 0.2, to: 0.2 });
  } else if (t === 3) { // a word sticker on a slanted box
    g.translate(cx, cy); g.rotate((R() - 0.5) * 0.5);
    g.fillStyle = PAL.paper; g.fillRect(-118, -54, 236, 108);
    g.fillStyle = acc; g.strokeStyle = PAL.ink; g.lineWidth = 7; g.fillRect(-108, -44, 216, 88); g.strokeRect(-108, -44, 216, 88);
    inkText(g, pick(R, STICK_WORDS), 0, 0, { size: 54, fill: PAL.ink === acc ? PAL.paper : PAL.paper, maxW: 190, keyline: false, line: 8 });
  } else if (t === 4) { // a lightning bolt
    g.translate(cx, cy); g.rotate(0.2);
    const bolt = () => { g.beginPath(); g.moveTo(-20, -110); g.lineTo(50, -110); g.lineTo(14, -20); g.lineTo(60, -20); g.lineTo(-40, 112); g.lineTo(-10, 6); g.lineTo(-58, 6); g.closePath(); };
    bolt(); g.strokeStyle = PAL.paper; g.lineWidth = 22; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = acc; g.fill(); g.strokeStyle = PAL.ink; g.lineWidth = 9; g.stroke();
  } else if (t === 5) { // a hazard roundel: 危険 on stripes
    g.fillStyle = PAL.paper; g.beginPath(); g.arc(cx, cy, 110, 0, 6.283); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, 98, 0, 6.283); g.clip();
    g.translate(cx, cy); g.rotate(0.78);
    for (let i = -8; i < 8; i++) { g.fillStyle = i % 2 ? PAL.yellow : PAL.ink; g.fillRect(i * 26, -140, 26, 280); }
    g.restore();
    g.fillStyle = PAL.ink; g.fillRect(cx - 80, cy - 34, 160, 68);
    inkText(g, '危険', cx, cy, { size: 52, fill: PAL.yellow, keyline: false, line: 2, skew: 0 });
  } else if (t === 6) { // a cat face (the crew's mascot)
    g.fillStyle = PAL.paper; g.strokeStyle = PAL.ink; g.lineWidth = 9;
    const head = () => { g.beginPath(); g.moveTo(cx - 90, cy - 20); g.lineTo(cx - 80, cy - 100); g.lineTo(cx - 30, cy - 60); g.lineTo(cx + 30, cy - 60); g.lineTo(cx + 80, cy - 100); g.lineTo(cx + 90, cy - 20); g.quadraticCurveTo(cx + 95, cy + 90, cx, cy + 92); g.quadraticCurveTo(cx - 95, cy + 90, cx - 90, cy - 20); g.closePath(); };
    head(); g.save(); g.lineWidth = 24; g.strokeStyle = PAL.paper; g.stroke(); g.restore();
    g.fillStyle = acc; g.fill(); g.stroke();
    g.fillStyle = PAL.ink; for (const ex of [-36, 36]) { g.beginPath(); g.ellipse(cx + ex, cy + 6, 13, 20, 0, 0, 6.283); g.fill(); }
    g.fillStyle = PAL.paper; for (const ex of [-32, 40]) { g.beginPath(); g.arc(cx + ex, cy - 2, 5, 0, 6.283); g.fill(); }
    g.beginPath(); g.moveTo(cx - 10, cy + 40); g.lineTo(cx + 10, cy + 40); g.lineTo(cx, cy + 50); g.closePath(); g.fillStyle = PAL.ink; g.fill();
  } else { // a tag: a hand scribble on a name-label sticker
    g.translate(cx, cy); g.rotate((R() - 0.5) * 0.4);
    g.fillStyle = acc; g.fillRect(-120, -74, 240, 148);
    g.fillStyle = PAL.paper; g.fillRect(-108, -26, 216, 88);
    g.fillStyle = PAL.paper; g.font = `900 26px ${DISPLAY}`; g.textAlign = 'center'; g.fillText('MY NAME IS', 0, -46);
    g.strokeStyle = PAL.ink; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); let px = -90; g.moveTo(px, 30);
    for (let i = 0; i < 9; i++) { px += 18 + R() * 6; g.quadraticCurveTo(px - 14, -20 - R() * 10, px, 14 + R() * 26); }
    g.stroke();
  }
  g.restore();
}

let atlasCache = null;
// the atlas: 8 x 8 cells of 256 (2048 square; 1024 on phones). Rows 0-3: 16 posters (1 x 2 cells); rows 4-7: 32 stickers
export function punkAtlas(quality = 'medium') {
  const scale = quality === 'mobile' || quality === 'low' ? 0.5 : 1;
  if (atlasCache && atlasCache.scale === scale) return atlasCache;
  const c = document.createElement('canvas'); c.width = c.height = 2048 * scale;
  const g = c.getContext('2d'); g.scale(scale, scale);
  const pieces = [];
  for (let i = 0; i < 16; i++) {
    const col = i % 8, row = Math.floor(i / 8) * 2;
    poster(g, col * 256, row * 256, i, 101 + i * 37);
    pieces.push({ kind: 'poster', u0: col / 8, u1: (col + 1) / 8, v0: 1 - (row + 2) / 8, v1: 1 - row / 8, aspect: 0.5 });
  }
  for (let i = 0; i < 32; i++) {
    const col = i % 8, row = 4 + Math.floor(i / 8);
    sticker(g, col * 256, row * 256, i, 501 + i * 53);
    pieces.push({ kind: 'sticker', u0: col / 8, u1: (col + 1) / 8, v0: 1 - (row + 1) / 8, v1: 1 - row / 8, aspect: 1 });
  }
  atlasCache = { canvas: c, pieces, scale };
  return atlasCache;
}
