// THE PAVILIONS OVER THE STAIRS ROUND SHIBUYA'S SCRAMBLE (exits A7a and A7b, data/shibuyaExits.js), after photographs of them: a
// flat roof with a deep edge of pale metal and a low ridge on it, glass from a white tiled wall up to it between slim bars, a round
// column at each corner of the way in, a slate board across the front (the station, しぶちか, the lines), and at the back a block
// clad in steel, which at A7a carries a tall louvred vent, with telephone aerials on the front of its roof. By s, along from the
// first step, and a, to the side, like sweptRoof.js. The stair goes on down under the block.
import * as THREE from 'three';
import { OPEN } from './plan.js';
import { FRONT } from './realExits.js';
import { signTexture as lettering } from '../../lean.js';

const UNDER = 2.55, EDGE = 0.58, EAVE = 0.16;   // the roof's underside over the pavement; how deep its edge is; over the glass
const TILED = 0.62, BLOCK = 1.35;               // the tiled wall's height; the steel block's length, at the back
export const TALL = UNDER;                      // (how high its sides are solid)
export const backOf = (len) => Math.max(OPEN + 0.28, len - FRONT - EAVE); // where its back wall stands

// G: { stone, glass, steel, pale, bronze, light }; at(s, a): the tile's own [x, z]; u: the way down; y: the pavement; ang: about y;
// w: half its width between the glass; base: the lowest pavement round it; len: the roof's length; vent: with the vent and the aerials
export function pavilion(G, { at, u, y, ang, w, base, len, vent }) {
  const p = (s, a, h) => { const [x, z] = at(s, a); return [x, y + h, z]; }, across = [-u[1], u[0]], back = backOf(len), W = w + EAVE, end = back + EAVE, top = UNDER + EDGE, low = base - y - 0.3;
  const box = (g, s, a, h, along, tall, wide) => { const [x, z] = at(s, a); g.box(x, y + h, z, wide, tall, along, ang); }, mid = (end - FRONT) / 2, long = end + FRONT;
  // the roof: its underside, its edge in panels with a dark joint between, a trim along the top, a low ridge
  G.pale.quad(p(-FRONT, W, UNDER), p(-FRONT, -W, UNDER), p(end, -W, UNDER), p(end, W, UNDER), [0, -1, 0]);
  box(G.pale, mid, 0, UNDER, long, EDGE, 2 * W); box(G.steel, mid, 0, top, long + 0.06, 0.05, 2 * W + 0.06); box(G.steel, mid, 0, UNDER - 0.03, long - 0.12, 0.03, 2 * W - 0.12);
  for (let s = -FRONT + 1.5; s < end - 0.5; s += 1.5) for (const a of [-W, W]) box(G.steel, s, a, UNDER + 0.03, 0.02, EDGE - 0.06, 0.012);
  const r = W - 0.12, hi = top + 0.36, r0 = -FRONT + 0.12, r1 = end - 0.12, t = top + 0.05, slope = Math.hypot(r, hi - t);
  for (const c of [-1, 1]) { const q = [p(r0, c * r, t), p(r1, c * r, t), p(r1 - 0.9, 0, hi), p(r0 + 0.9, 0, hi)]; G.steel.quad(...(c > 0 ? q.reverse() : q), [(across[0] * c * (hi - t)) / slope, r / slope, (across[1] * c * (hi - t)) / slope]); }
  for (const c of [-1, 1]) { const e = c < 0 ? r0 : r1, i = e - c * 0.9, q = [p(e, -r, t), p(e, r, t), p(i, 0, hi), p(i, 0, hi)]; G.steel.quad(...(c < 0 ? q.reverse() : q), [u[0] * c * 0.37, 0.93, u[1] * c * 0.37]); }
  // light under it
  for (const s of [0.4, 2.3, 4.2]) for (const a of [-w * 0.5, w * 0.5]) box(G.light, s, a, UNDER - 0.05, 1.1, 0.025, 0.09);
  // the sides: a plinth, white tiles with their joints, a sill, the glass and its bars
  const side = back - BLOCK, bars = Math.round(side / 1.15);
  for (const a of [-w, w]) {
    box(G.stone, side / 2, a, low, side, 0.12 - low, 0.24); box(G.pale, side / 2, a, 0.12, side, TILED - 0.12, 0.18); box(G.steel, side / 2, a, TILED, side, 0.05, 0.22);
    for (let h = 0.245; h < TILED - 0.02; h += 0.125) box(G.steel, side / 2, a, h, side, 0.008, 0.184);
    for (let s = 0.25; s < side; s += 0.25) box(G.steel, s, a, 0.12, 0.008, TILED - 0.12, 0.184);
    box(G.glass, side / 2, a, TILED + 0.05, side, UNDER - TILED - 0.05, 0.03);
    for (let k = 0; k <= bars; k++) box(G.steel, Math.min(side - 0.03, Math.max(0.03, (side * k) / bars)), a, TILED + 0.05, 0.05, UNDER - TILED - 0.05, 0.07);
    // the columns: round, on a steel foot
    const [cx, cz] = at(-FRONT + 0.34, a * 0.93), R = 0.13;
    for (const [g, q, h0, h1] of [[G.bronze, R, 0.12, UNDER], [G.steel, R + 0.03, low, 0.12]]) for (let k = 0; k < 12; k++) {
      const A = (k / 12) * Math.PI * 2, B = ((k + 1) / 12) * Math.PI * 2, M = (A + B) / 2, v = (o, h) => [cx + Math.cos(o) * q, y + h, cz + Math.sin(o) * q];
      g.quad(v(B, h0), v(A, h0), v(A, h1), v(B, h1), [Math.cos(M), 0, Math.sin(M)]);
    }
  }
  // the block at the back, in steel panels, its foot clear of the heads of those on the stair
  const b0 = back - BLOCK, bm = back - BLOCK / 2; box(G.steel, bm, 0, -0.05, BLOCK, UNDER + 0.05, 2 * w + 0.12);
  for (const a of [-w - 0.062, w + 0.062]) box(G.pale, bm, a, 0.1, BLOCK - 0.1, UNDER - 0.2, 0.012); box(G.pale, back + 0.004, 0, 0.1, 0.012, UNDER - 0.2, 2 * w); box(G.pale, b0 - 0.006, 0, 0.05, 0.012, UNDER - 0.1, 2 * w - 0.08);
  for (const a of [-w - 0.01, w + 0.01]) box(G.stone, bm, a, low, BLOCK, 0.1 - low, 0.22); box(G.stone, back, 0, low, 0.2, 0.1 - low, 2 * w + 0.2);
  if (!vent) return;
  // the vent on it: panels, louvres round its head, a lid
  const vw = 1.35, vl = 1.0, vh = 2.35, vs = bm, y0 = top; box(G.pale, vs, 0, y0, vl, vh, vw); box(G.steel, vs, 0, y0 + vh, vl + 0.08, 0.06, vw + 0.08);
  for (const h of [0.78, 1.56]) box(G.steel, vs, 0, y0 + h, vl + 0.012, 0.015, vw + 0.012);
  for (let k = 0; k < 7; k++) box(G.steel, vs, 0, y0 + 1.66 + k * 0.09, vl + 0.05, 0.045, vw + 0.05);
  // and the telephone aerials over the front
  box(G.steel, 0.25, 0, top + 0.02, 0.08, 0.5, 2 * w - 0.5);
  for (const [a, s, hh, ww] of [[-0.95, 0.12, 0.86, 0.5], [-0.3, 0.3, 0.7, 0.42], [0.3, 0.1, 0.92, 0.34], [0.85, 0.26, 0.72, 0.4]]) { box(G.steel, s + 0.14, a, top, 0.07, 1.15, 0.07); box(G.pale, s, a, top + 0.36, 0.2, hh, ww); }
}

// the slate board across its front: the station's name and the exit's number, the arcade below, the lines
let boards = new Map();
export const BOARD = [3.02, 0.5]; // m
export function boardTexture(no) {
  let t = boards.get(no); if (t) return t;
  const c = document.createElement('canvas'); c.width = 1536; c.height = 256; const g = c.getContext('2d'), F = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif', M = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
  const say = (s, x, y, size, col = '#fff', w = 700, f = F, max) => { g.font = `${w} ${size}px ${f}`; g.fillStyle = col; g.fillText(s, x, y, max); }, pill = (x, y, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  g.textBaseline = 'middle'; g.fillStyle = '#c9cbca'; g.fillRect(0, 0, 1536, 256); g.fillStyle = '#434b55'; for (const x of [6, 1030]) g.fillRect(x, 8, 500, 240); g.fillStyle = '#2f3338'; g.fillRect(518, 8, 500, 240);
  say('東急電鉄　東京メトロ', 28, 50, 30, '#e8ebee', 600); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(408, 24, 82, 50); g.textAlign = 'center'; say(no, 449, 51, 32); g.textAlign = 'left';
  // (a train from the front)
  pill(28, 112, 92, 104, 14, '#fff'); pill(44, 126, 60, 36, 6, '#434b55'); for (const x of [54, 94]) { g.fillStyle = '#434b55'; g.beginPath(); g.arc(x, 182, 7, 0, 7); g.fill(); } pill(40, 222, 68, 6, 3, '#fff');
  say('渋谷駅', 134, 164, 82, '#fff', 700, F, 214); say('Shibuya Sta.', 358, 176, 36, '#fff', 600, F, 138);
  // しぶちか
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); for (let k = 0; k <= 8; k++) { const a = ((k + 0.5) / 8) * Math.PI * 2; g[k ? 'lineTo' : 'moveTo'](604 + Math.cos(a) * 58, 128 + Math.sin(a) * 74); } g.stroke(); g.textAlign = 'center'; say('地', 604, 132, 70, '#fff', 700, M);
  say('しぶちか', 838, 106, 86, '#fff', 800, M, 320); say('SHIBUCHIKA', 838, 198, 40, '#fff', 700, M, 300); g.textAlign = 'left';
  // the lines, with their colours
  for (const [k, l, col, jp, en, round] of [[0, 'TY', '#da0442', '東横線', 'Toyoko Line'], [1, 'DT', '#20a288', '田園都市線', 'Den-en-toshi Line'], [2, 'F', '#9c5e31', '副都心線', 'Fukutoshin Line', 1], [3, 'Z', '#8f76d6', '半蔵門線', 'Hanzomon Line', 1]]) {
    const x = 1050 + (k >> 1) * 246, y = 68 + (k & 1) * 118; pill(x, y - 34, 68, 68, round ? 34 : 12, '#fff'); pill(x + 5, y - 29, 58, 58, round ? 29 : 9, col); g.textAlign = 'center'; say(l, x + 34, y + 2, 34); g.textAlign = 'left'; say(jp, x + 80, y - 14, 36, '#fff', 700, F, 156); say(en, x + 80, y + 24, 21, '#fff', 600, F, 156);
  }
  t = lettering(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; boards.set(no, t); return t;
}
