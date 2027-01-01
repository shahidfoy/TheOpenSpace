import * as THREE from 'three';
import { nightSign } from './signLight.js';
import { PAL, JP_FONT, DISPLAY, halftone, speedLines, burst } from '../art/punkArt.js';

// THE FRONTS OF THE SCRAMBLE'S FOUR CORNERS, over the survey's walls (data/scrambleCorners.js says what those are made
// of): the fashion block's black slit windows and its round white corner with the poster, the round corner of shop signs
// under the billboard wall, the slim tower of signs by Center-gai, and the names over the glass block's shops. Sizes and
// places from photos; every name and picture is the game's own. Two draws: the solid parts, and one sheet of pictures.

// A WALL SEEN FROM THE STREET, left to right, its corners rounded to r: s metres along it, out from it, up
export class Wall {
  constructor(pts, r = 0) {
    const P = [pts[0]]; this.arcs = [];
    const len = () => P.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, v, b] = [pts[i - 1], pts[i], pts[i + 1]], u = unit(v, a), w = unit(v, b), half = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1]))) / 2;
      const t = r / Math.tan(half), m = unit([0, 0], [u[0] + w[0], u[1] + w[1]]), c = [v[0] + (m[0] * r) / Math.sin(half), v[1] + (m[1] * r) / Math.sin(half)];
      if (!r) { P.push(v); continue; }
      const p = [v[0] + u[0] * t, v[1] + u[1] * t], q = [v[0] + w[0] * t, v[1] + w[1] * t], a0 = Math.atan2(p[1] - c[1], p[0] - c[0]), turn = Math.atan2(Math.sin(Math.atan2(q[1] - c[1], q[0] - c[0]) - a0), Math.cos(Math.atan2(q[1] - c[1], q[0] - c[0]) - a0)), n = Math.ceil(Math.abs(turn) / 0.13);
      P.push(p); const s0 = len();
      for (let k = 1; k <= n; k++) P.push([c[0] + Math.cos(a0 + (turn * k) / n) * r, c[1] + Math.sin(a0 + (turn * k) / n) * r]);
      this.arcs.push([s0, len()]);
    }
    P.push(pts[pts.length - 1]);
    this.seg = []; let s = 0;
    for (let i = 1; i < P.length; i++) { const d = unit(P[i - 1], P[i]), l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l > 1e-6) { this.seg.push({ a: P[i - 1], d, l, s, n: [-d[1], d[0]] }); s += l; } }
    this.len = s;
    // (each end's own way out: shared with its neighbour where the two nearly agree, the corner cut square where not)
    const out = (g, h) => { if (!h) return { n: g.n, m: g.n }; const dot = g.n[0] * h.n[0] + g.n[1] * h.n[1], m = unit([0, 0], [g.n[0] + h.n[0], g.n[1] + h.n[1]]), k = 1 / Math.sqrt((1 + dot) / 2); return { n: dot > 0.95 ? m : g.n, m: [m[0] * k, m[1] * k] }; };
    this.seg.forEach((g, i) => { g.e0 = out(g, this.seg[i - 1]); g.e1 = out(g, this.seg[i + 1]); });
  }
  // the stretch s0..s1 in flat pieces, each end: where, which way it looks, how far along
  pieces(s0, s1, off) {
    const o = [];
    for (const g of this.seg) {
      const a = Math.max(s0, g.s), b = Math.min(s1, g.s + g.l);
      if (b - a < 1e-4) continue;
      o.push([a, b].map((s) => { const t = s - g.s, e = t < 1e-4 ? g.e0 : g.l - t < 1e-4 ? g.e1 : { n: g.n, m: g.n }; return { x: g.a[0] + g.d[0] * t + e.m[0] * off, z: g.a[1] + g.d[1] * t + e.m[1] * off, n: e.n, s }; }));
    }
    return o;
  }
}
const unit = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

class Sheet {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.I = []; }
  quad(p, n, { c, u } = {}) { // (four corners, anticlockwise as seen)
    const b = this.P.length / 3;
    p.forEach((q, i) => { this.P.push(...q); this.N.push(...(Array.isArray(n[0]) ? n[i] : n)); if (c) this.C.push(c.r, c.g, c.b); if (u) this.U.push(...u[i]); });
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  // a picture (or a bare face) on a wall; uv: [u0, v0, u1, v1]
  face(W, s0, s1, y0, y1, off, o) {
    for (const [a, b] of W.pieces(s0, s1, off)) {
      const k = (s) => o.uv[0] + ((s - s0) / (s1 - s0)) * (o.uv[2] - o.uv[0]);
      this.quad([[a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z], [a.x, y1, a.z]], [[a.n[0], 0, a.n[1]], [b.n[0], 0, b.n[1]], [b.n[0], 0, b.n[1]], [a.n[0], 0, a.n[1]]],
        { c: o.c, u: o.uv && [[k(a.s), o.uv[1]], [k(b.s), o.uv[1]], [k(b.s), o.uv[3]], [k(a.s), o.uv[3]]] });
    }
  }
  // a solid standing out of a wall from `off` to `out`: its front, top, underside and ends
  rib(W, s0, s1, y0, y1, off, out, hex) {
    const c = ink(hex), I = W.pieces(s0, s1, off), O = W.pieces(s0, s1, out);
    O.forEach(([a, b], i) => {
      const [p, q] = I[i];
      this.quad([[a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z], [a.x, y1, a.z]], [[a.n[0], 0, a.n[1]], [b.n[0], 0, b.n[1]], [b.n[0], 0, b.n[1]], [a.n[0], 0, a.n[1]]], { c });
      this.quad([[a.x, y1, a.z], [b.x, y1, b.z], [q.x, y1, q.z], [p.x, y1, p.z]], [0, 1, 0], { c });
      this.quad([[p.x, y0, p.z], [q.x, y0, q.z], [b.x, y0, b.z], [a.x, y0, a.z]], [0, -1, 0], { c });
    });
    if (!O.length) return;
    const a = O[0][0], p = I[0][0], b = O.at(-1)[1], q = I.at(-1)[1], d = W.seg[0].d, e = W.seg.at(-1).d;
    this.quad([[p.x, y0, p.z], [a.x, y0, a.z], [a.x, y1, a.z], [p.x, y1, p.z]], [-d[0], 0, -d[1]], { c });
    this.quad([[b.x, y0, b.z], [q.x, y0, q.z], [q.x, y1, q.z], [b.x, y1, b.z]], [e[0], 0, e[1]], { c });
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    if (this.C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    if (this.U.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setIndex(this.I); g.computeBoundingSphere(); g.boundingSphere.radius += 5;
    return g;
  }
}
const inks = new Map(), ink = (hex) => { let c = inks.get(hex); if (!c) inks.set(hex, (c = new THREE.Color(hex))); return c; };

// ---------------------------------------------------------------- where everything is (m, the square's frame)
export const WALLS = {
  white: new Wall([[35.3, -65.1], [24.85, -16.95], [31, -17.25]], 4),
  whiteScreen: new Wall([[22.7, -20.8], [28.6, -14.8]]),
  stair: new Wall([[33.4, -11.3], [42.6, -9.4]]),
  signs: new Wall([[-44.85, 54.2], [-36.3, 10.85], [-62.2, 9.85]], 11),
  slimWhite: new Wall([[-61.7, -22.15], [-47.6, -23.6]]),
  slimRed: new Wall([[-47.55, -23.6], [-44.2, -23.9]]),
  slim: new Wall([[-41.5, -24.2], [-35.8, -24.8], [-34.6, -31], [-40, -35.7]], 2.6),
  glass: new Wall([[-15.5, -28], [1.6, -30.25], [4.3, -43.1]]),
};
const screen = (id, W, s0, s1, y0, y1, off) => {
  const S = new Sheet(); S.face(W, s0, s1, y0, y1, off, { uv: [0, 0, 1, 1] });
  return { id, n: [W.seg[0].n[0], 0, W.seg[0].n[1]], w: s1 - s0, h: y1 - y0, pos: S.P, uv: S.U, idx: S.I };
};
// the crossing's screens: the survey's own, one of them let go (it lay across three fronts), and those that hang on the
// fronts built here
export function cornerScreens(list) {
  const L = WALLS, keep = list.filter((S) => S.id !== 'magnet_mid' && !S.id.startsWith('corner_'));
  return [...keep, screen('corner_slim', L.slim, 1.4, L.slim.len - 3.4, 32.2, 38.8, 0.62), screen('corner_white', L.whiteScreen, 0.35, L.whiteScreen.len - 0.35, 20.9, 25.1, 0.05), screen('corner_stair', L.stair, 0.9, L.stair.len - 0.9, 29.5, 41.5, 0.66)];
}

// what of them stands out far enough to bump into, climbing or falling past: rings (x, z, x, z…) from y0 to y1, all of it
// well over the heads in the street
export function cornerSolids() {
  const L = WALLS, flat = (ps) => ps.flatMap(([p, q], i, A) => (i < A.length - 1 ? [p.x, p.z] : [p.x, p.z, q.x, q.z]));
  const slab = (W, s0, s1, back, front, y0, y1) => { const b = flat(W.pieces(s0, s1, back)), r = flat(W.pieces(s0, s1, front)); for (let i = b.length - 2; i >= 0; i -= 2) r.push(b[i], b[i + 1]); return { ring: r, y0, y1 }; };
  const [a, b] = L.signs.arcs[0], [c, d] = L.white.arcs[0];
  return [slab(L.signs, a - 1, b + 1, -4.5, 0.8, 19.8, 44.9), slab(L.white, c - 0.4, d + 0.3, -1.5, 0.5, 19.6, 49.7), slab(L.whiteScreen, 0, L.whiteScreen.len, -1.6, 0, 20.4, 25.6), slab(L.stair, 0, L.stair.len, -1.4, 0.6, 22.5, 47), slab(L.slim, 0, L.slim.len, -1.8, 0.7, 19.8, 43.4), slab(L.slimWhite, 0, L.slimWhite.len, -0.2, 1.1, 38.3, 46.2)];
}

// ---------------------------------------------------------------- the pictures, all on one sheet
const PX = 52; // (to the metre)
const fit = (g, text, x, y, size, maxW, fill, { jp = true, edge, w = 900, slant = 0 } = {}) => {
  g.save(); g.translate(x, y); g.transform(1, 0, slant, 1, 0, 0); g.font = `${w} ${size}px ${jp ? JP_FONT : DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const m = g.measureText(text).width; if (m > maxW) g.scale(maxW / m, 1);
  if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.16; g.strokeText(text, 0, 0); }
  g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
};
const down = (g, text, x, y0, y1, size, fill, edge) => { const ch = [...text], step = (y1 - y0) / ch.length; ch.forEach((c, i) => fit(g, c === 'ー' ? '｜' : c, x, y0 + step * (i + 0.5), Math.min(size, step * 0.94), size * 1.2, fill, { edge })); };
// a shop's sign along a storey: its name again and again round the corner, its floor and what it is between
const fascia = (bg, fg, name, small, tag) => (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); const n = Math.max(1, Math.round(w / (h * 7))), c = w / n;
  for (let i = 0; i < n; i++) { const x = i * c; fit(g, name, x + c * 0.4, h * 0.53, h * 0.72, c * 0.56, fg); g.fillStyle = fg; g.fillRect(x + c * 0.73, h * 0.2, c * 0.22, h * 0.6); fit(g, tag, x + c * 0.84, h * 0.37, h * 0.26, c * 0.2, bg); fit(g, small, x + c * 0.84, h * 0.64, h * 0.22, c * 0.2, bg); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h * 0.94, w, h * 0.06);
};
// a storey behind glass, lit inside: lamps, tables and people at the window, in flat shapes
const room = (warm, seed) => (g, w, h) => {
  const r = (i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5; return v - Math.floor(v); };
  g.fillStyle = warm ? '#8f6a45' : '#62767f'; g.fillRect(0, 0, w, h); g.fillStyle = warm ? '#6b4a30' : '#475a64'; g.fillRect(0, h * 0.62, w, h * 0.38);
  const n = Math.round(w / (h * 0.62));
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * (w / n), k = r(i);
    g.fillStyle = warm ? '#ffe2a6' : '#e8f6ff'; g.fillRect(x - h * 0.09, h * 0.1, h * 0.18, h * 0.06);
    if (k < 0.5) { g.fillStyle = ['#2b2430', '#3a4a66', '#7a2f35', '#d9d2c4'][Math.floor(k * 8)]; g.beginPath(); g.arc(x, h * 0.52, h * 0.085, 0, 7); g.fill(); g.fillRect(x - h * 0.13, h * 0.6, h * 0.26, h * 0.4); }
  }
  g.fillStyle = 'rgba(190,225,240,0.22)'; for (let i = 0; i < n; i += 3) { const x = i * (w / n); g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.5, 0); g.lineTo(x + h * 0.9, 0); g.lineTo(x + h * 0.4, h); g.fill(); }
  g.fillStyle = '#20242a'; for (let i = 0; i <= n; i++) g.fillRect(i * (w / n) - h * 0.02, 0, h * 0.04, h); g.fillRect(0, 0, w, h * 0.05); g.fillRect(0, h * 0.94, w, h * 0.06);
};
// a slit window: black glass, a pane lit here and there
const slit = (seed) => (g, w, h) => { g.fillStyle = '#1b2026'; g.fillRect(0, 0, w, h); g.fillStyle = '#35414c'; g.fillRect(0, 0, w, h * 0.3); const n = Math.round(w / (h * 1.5)); for (let i = 0; i < n; i++) { const v = Math.sin(i * 91.7 + seed * 37.3) * 9973, k = v - Math.floor(v); if (k > 0.84) { g.fillStyle = '#d9c391'; g.fillRect((i * w) / n, h * 0.1, w / n, h * 0.85); } } g.fillStyle = '#0c0f12'; for (let i = 0; i <= n; i++) g.fillRect((i * w) / n - 1, 0, 2.5, h); };
// one of the game's posters, filling the top of a banner, its words under it
const poster = (day, bg, fg, word, small) => (g, w, h, art) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); const a = art[day], ph = Math.min(h, w * 1.836);
  if (a) g.drawImage(a, 0, 0, a.width, a.height * (ph / (w * 1.836)), 0, 0, w, ph); else halftone(g, 0, 0, w, ph, { col: fg, cell: 14 });
  if (h - ph > w * 0.4) { down(g, word, w * 0.5, ph + w * 0.12, h - w * 0.3, w * 0.62, fg); fit(g, small, w / 2, h - w * 0.15, w * 0.13, w * 0.86, fg); }
};
const DAYS = [0, 2, 4, 6];

export function scrambleCorners(mats, quality) {
  const G = new THREE.Group(); G.name = 'scramble-corners';
  const S = new Sheet(), jobs = [], L = WALLS;
  const cells = new Map(); // (a picture drawn once, hung as often as wanted: by its key)
  const pic = (key, W, s0, s1, y0, y1, off, draw) => { let c = cells.get(key); if (!c) cells.set(key, (c = { w: Math.ceil((s1 - s0) * PX), h: Math.ceil((y1 - y0) * PX), draw })); jobs.push([c, W, s0, s1, y0, y1, off]); };
  const board = (key, W, s0, s1, y0, y1, deep, draw, edge = 0x2a2d31, rim = 0.12) => { S.rib(W, s0, s1, y0, y1, 0, deep, edge); pic(key, W, s0 + rim, s1 - rim, y0 + rim, y1 - rim, deep + 0.03, draw); };

  // NORTH-EAST, THE WHITE BLOCK: slit windows along Jingu-dori, a banner, the round corner with its poster
  {
    const W = L.white, [a0, a1] = W.arcs[0], white = 0xe9e9e5;
    for (let k = 0; k < 7; k++) { const y = 21.8 + k * 3.9; for (let s = 1.5; s < 29; s += 9.1) pic('slit0', W, s, s + 9.1, y, y + 1.15, 0.06, slit(3)); S.rib(W, 1.5, 28.8, y + 1.15, y + 1.32, 0, 0.16, 0xc9cbc9); if (k % 2) pic('slit1', W, a0 - 6.6, a0 - 0.9, y, y + 1.15, 0.06, slit(8)); }
    board('ban-white', W, 30.4, 35.2, 24, 46.5, 0.4, poster(DAYS[1], '#dff3fb', '#1c62a8', '夏祭り', 'B1–8F'), 0xd5d8d8);
    S.rib(W, a0 - 0.4, a1 + 0.3, 19.6, 49.7, -1.5, 0.3, white);
    for (let y = 22; y < 49; y += 2.7) S.rib(W, a0 - 0.4, a1 + 0.3, y, y + 0.05, 0.3, 0.315, 0xb9bcba);
    board('round-white', W, a0 + 0.3, a1 - 0.3, 29.5, 46.8, 0.5, (g, w, h, art) => { poster(DAYS[2], '#fbfbf8', '#e0262b', '', '')(g, w, h - w * 0.3, art); g.fillStyle = '#fbfbf8'; g.fillRect(0, h * 0.8, w, h * 0.2); fit(g, '← 入口', w / 2, h * 0.87, w * 0.2, w * 0.8, '#e0262b'); fit(g, 'PARADE', w / 2, h * 0.955, w * 0.13, w * 0.8, '#17181c', { jp: false }); }, 0x16181b, 0.18);
    pic('parade', W, a0 - 6.4, a0 - 0.8, 27.4, 28.9, 0.12, (g, w, h) => { g.fillStyle = '#e9e9e5'; g.fillRect(0, 0, w, h); fit(g, 'PARADE', w / 2, h * 0.55, h * 0.86, w * 0.94, '#d9232a', { jp: false }); });
    S.rib(W, 0.2, a1 + 0.3, 49.5, 50, 0, 0.34, 0x4a4f55);
    // (its low screen over the crossing, in a blue frame on a deep box)
    const Q = L.whiteScreen; S.rib(Q, 0, Q.len, 20.4, 25.6, -1.6, 0, 0x1b7fc4);
    // the stair tower's grey slab and the screen let into it
    const T = L.stair; S.rib(T, 0, T.len, 22.5, 47, -1.4, 0.6, 0x7e848a); S.rib(T, 0.65, T.len - 0.65, 29.2, 41.8, 0.6, 0.64, 0x121417);
    board('stair', T, 0.9, T.len - 0.9, 43, 45.6, 0.66, (g, w, h) => { g.fillStyle = '#17181c'; g.fillRect(0, 0, w, h); fit(g, 'PARADE', w / 2, h * 0.54, h * 0.72, w * 0.8, '#f4efe2', { jp: false, slant: -0.15 }); }, 0x17181c, 0.02);
  }

  // SOUTH-WEST: the pale frame round its red windows, and the round corner of signs, a shop to a storey
  {
    const W = L.signs, [a0, a1] = W.arcs[0], c0 = a0 - 1, c1 = a1 + 1, pale = 0xd8d4cd;
    for (let s = 0; s < c0 - 0.4; s += 3.72) S.rib(W, s, Math.min(s + 0.55, c0), 19.8, 44.9, 0, 0.42, pale);
    for (let k = 0; k <= 7; k++) { const y = 19.8 + k * 3.5; S.rib(W, 0, c0, y, y + 0.5, 0, 0.34, pale); if (k < 7) S.rib(W, 0, c0, y + 0.5, y + 1.25, 0, 0.14, 0x8e2b2f); }
    const SHOPS = [['#ffd21f', '#1c1a1e', 'ゲーム広場', '年中無休', '2F'], ['#f4f1e8', '#d3222a', 'ごはん食堂', '24時間', '3F'], ['#ff7a1c', '#fff6e0', '居酒屋 星の里', '全席禁煙', '4F'], ['#d8202a', '#fff6e0', 'ピザ太陽軒', '食べ放題', '5F'], ['#c9161f', '#fff6e0', 'カラオケ銀河', '朝まで', '6F'], ['#f4f1e8', '#1c4f9c', '月見クリニック', '予約不要', '7F'], ['#1c4f9c', '#f4f1e8', '英会話オービット', '無料体験', '8F']];
    S.rib(W, c0, c1, 19.8, 44.9, -4.5, 0.3, 0x3a3e44); // (back to the survey's wall, cut off square behind the round: no gap to look up into)
    SHOPS.forEach((q, i) => { const y = 19.9 + i * 3.55; for (let k = 0; k < 3; k++) { const s = c0 + ((c1 - c0) * k) / 3; pic(`room${i % 3}`, W, s, s + (c1 - c0) / 3, y + 0.1, y + 2.1, 0.34, room(i % 3 !== 1, i)); } S.rib(W, c0, c1, y + 2.1, y + 3.5, 0.3, 0.8, 0x2a2d31); pic(`shop${i}`, W, c0 + 0.05, c1 - 0.05, y + 2.16, y + 3.44, 0.83, fascia(...q)); });
    board('blue', W, c0 - 4.3, c0 - 0.7, 24, 43.6, 0.9, (g, w, h) => { g.fillStyle = '#1593c9'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f8fa'; g.beginPath(); g.arc(w / 2, w * 0.52, w * 0.36, 0, 7); g.fill(); g.fillStyle = '#1593c9'; g.beginPath(); g.arc(w / 2, w * 0.52, w * 0.2, 0, 7); g.fill(); down(g, 'コンタクト', w / 2, w * 1.02, h - w * 0.9, w * 0.74, '#ffffff'); fit(g, '6F', w / 2, h - w * 0.45, w * 0.5, w * 0.8, '#ffe14a'); });
    board('pink', W, 12, 21, 39.6, 43.4, 0.7, (g, w, h) => { g.fillStyle = '#ef3f8b'; g.fillRect(0, 0, w, h); fit(g, 'つばめ歯科', w / 2, h * 0.38, h * 0.44, w * 0.88, '#fff4f8'); fit(g, '土日も診療 7F', w / 2, h * 0.76, h * 0.24, w * 0.8, '#fff4f8'); });
    board('long', W, c1 + 0.8, c1 + 5.2, 23, 43.8, 0.9, poster(DAYS[3], '#f6f5f0', '#1a1b20', '星間学園', '秋の新番組'), 0xe6e6e2);
    S.rib(W, c1 + 5.9, W.len - 0.3, 20.2, 31.4, 0, 0.5, 0xf0b81c); pic('room2', W, c1 + 6.5, W.len - 0.9, 21.2, 25.2, 0.54, room(true, 2)); pic('room0', W, c1 + 6.5, W.len - 0.9, 26.4, 30.4, 0.54, room(true, 0));
  }

  // WEST: the slim round tower of signs, the red front as narrow as a door, and the white one with its balconies
  {
    const W = L.slim, e = W.len;
    S.rib(W, 0, e, 19.8, 43.4, -1.8, 0.3, 0x33373e);
    S.rib(W, 0, e, 20, 23.3, 0.3, 0.7, 0xf2f3f1); pic('books', W, 0.3, e - 0.3, 20.15, 23.15, 0.73, (g, w, h) => { g.fillStyle = '#f2f3f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c4f9c'; g.fillRect(0, 0, w, h * 0.14); g.fillRect(0, h * 0.86, w, h * 0.14); for (const x of [0.25, 0.75]) fit(g, '青空堂書店', w * x, h * 0.5, h * 0.6, w * 0.44, '#1c4f9c'); });
    pic('drama', W, 0.6, e - 0.6, 23.7, 31.7, 0.34, (g, w, h, art) => { g.fillStyle = '#0d3b45'; g.fillRect(0, 0, w, h); speedLines(g, w * 0.5, h * 0.5, h * 0.2, w, 60, { col: '#15606d', seed: 4 }); const a = art[DAYS[0]], pw = h * 0.545; if (a) g.drawImage(a, w * 0.5 - pw / 2, 0, pw, h); fit(g, '月光', w * 0.2, h * 0.42, h * 0.42, w * 0.28, '#f4efe2', { edge: PAL.ink }); fit(g, '毎週金曜', w * 0.2, h * 0.76, h * 0.13, w * 0.26, '#f7f21a'); fit(g, '剣士', w * 0.82, h * 0.42, h * 0.42, w * 0.28, '#f4efe2', { edge: PAL.ink }); fit(g, 'よる九時', w * 0.82, h * 0.76, h * 0.13, w * 0.26, '#f7f21a'); });
    S.rib(W, 1.1, e - 3.1, 31.95, 39.05, 0.3, 0.6, 0x14161a);
    S.rib(W, 0, e, 39.4, 43, 0.3, 0.7, 0x8a0f4c); pic('orbit', W, 0.1, e - 0.1, 39.55, 42.85, 0.73, (g, w, h) => { g.fillStyle = '#c01667'; g.fillRect(0, 0, w, h); for (const x of [0.28, 0.76]) fit(g, 'ORBIT', w * x, h * 0.53, h * 0.56, w * 0.36, '#fff4f8', { jp: false, slant: -0.15 }); });
    const R = L.slimRed; S.rib(R, 0, R.len, 19.8, 43.2, 0, 0.6, 0xb5161d); pic('red', R, 0.15, R.len - 0.15, 20.2, 42.8, 0.64, (g, w, h) => { g.fillStyle = '#d31c24'; g.fillRect(0, 0, w, h); g.fillStyle = '#a81219'; for (let y = 0; y < h; y += 26) g.fillRect(0, y, w, 5); down(g, 'カラオケ', w / 2, h * 0.05, h * 0.66, w * 0.86, '#fff4e6'); g.fillStyle = '#fff4e6'; g.fillRect(w * 0.12, h * 0.72, w * 0.76, h * 0.2); down(g, '銀河', w / 2, h * 0.725, h * 0.915, w * 0.6, '#d31c24'); });
    const B = L.slimWhite; for (let k = 0; k < 5; k++) { const y = 19.9 + k * 3.7; S.rib(B, 0, B.len, y, y + 0.55, 0, 1.1, 0xf0f0ec); S.rib(B, 0.1, B.len - 0.1, y + 0.55, y + 1.35, 1.0, 1.05, 0x9cc4b8); }
    board('moon', B, 0.3, B.len - 0.3, 38.3, 46.2, 1.0, (g, w, h) => { g.fillStyle = '#17365c'; g.fillRect(0, 0, w, h); halftone(g, 0, h * 0.5, w, h * 0.5, { col: '#e8577b', cell: 16, from: 0.1, to: 0.5, dir: 1.57 }); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * 0.78, h * 0.4, h * 0.27, 0, 7); g.fill(); g.fillStyle = '#f2cf78'; for (const [x, y, r] of [[0.75, 0.34, 0.06], [0.81, 0.47, 0.045], [0.8, 0.29, 0.03]]) { g.beginPath(); g.arc(w * x, h * y, h * r, 0, 7); g.fill(); } fit(g, '月面ツアー', w * 0.36, h * 0.38, h * 0.3, w * 0.6, '#ffffff', { edge: PAL.ink }); fit(g, '予約受付中 STARLINE', w * 0.36, h * 0.72, h * 0.15, w * 0.6, '#f7f21a', { edge: PAL.ink }); });
  }

  // NORTH-WEST: the names over the glass block's shops, white letters on its silver band
  {
    const W = L.glass;
    S.rib(W, 0.2, W.len, 20, 21.7, 0, 0.35, 0xc3c9ce);
    const name = (t, jp) => (g, w, h) => { g.fillStyle = '#23282e'; g.fillRect(0, 0, w, h); fit(g, t, w / 2, h * 0.54, h * 0.62, w * 0.9, '#ffffff', { jp, w: 800 }); };
    pic('coffee', W, 1, 9.5, 20.2, 21.5, 0.39, name('STARGAZER COFFEE', false)); pic('tsuki', W, 10.3, 16.8, 20.2, 21.5, 0.39, name('月屋 BOOKS', true)); pic('coffee', W, 18.2, 26.7, 20.2, 21.5, 0.39, name('', false));
  }

  // the sheet: tallest first, in rows
  const size = 2048, list = [...cells.values()].sort((a, b) => b.h - a.h);
  let k = 1;
  for (; ; k *= 0.94) { let x = 0, y = 0, row = 0, ok = true; for (const c of list) { c.pw = Math.min(size - 4, Math.ceil(c.w * k)); c.ph = Math.ceil(c.h * k); if (x + c.pw + 4 > size) { x = 0; y += row + 4; row = 0; } c.x = x + 2; c.y = y + 2; x += c.pw + 4; row = Math.max(row, c.ph); if (c.y + c.ph > size) ok = false; } if (ok) break; }
  const scale = quality === 'mobile' || quality === 'low' ? 0.5 : 1, cv = document.createElement('canvas'); cv.width = cv.height = size * scale;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const art = {}, paint = () => { const g = cv.getContext('2d'); g.setTransform(scale, 0, 0, scale, 0, 0); for (const c of list) { g.save(); g.beginPath(); g.rect(c.x - 2, c.y - 2, c.pw + 4, c.ph + 4); g.clip(); g.translate(c.x, c.y); g.scale(c.pw / c.w, c.ph / c.h); c.draw(g, c.w, c.h, art); g.restore(); } tex.needsUpdate = true; };
  paint();
  const images = DAYS.map((d) => new Promise((done) => { const i = new Image(); i.onload = () => { art[d] = i; done(); }; i.onerror = done; i.src = `${import.meta.env.BASE_URL}plateau/shibuya/posters/${d}.webp`; }));
  Promise.all(images).then(() => { paint(); for (const d of DAYS) delete art[d]; });
  const P = new Sheet();
  for (const [c, W, s0, s1, y0, y1, off] of jobs) P.face(W, s0, s1, y0, y1, off, { uv: [c.x / size, 1 - (c.y + c.ph) / size, (c.x + c.pw) / size, 1 - c.y / size] });
  const solid = new THREE.Mesh(S.geo(), mats.prop), signs = new THREE.Mesh(P.geo(), nightSign(new THREE.MeshBasicMaterial({ map: tex, color: 0xdcdedf }), 0.5));
  solid.name = 'corner-fronts'; signs.name = 'corner-signs'; solid.castShadow = solid.receiveShadow = true;
  G.add(solid, signs);
  return G;
}
