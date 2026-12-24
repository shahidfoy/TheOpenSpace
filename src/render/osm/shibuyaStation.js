import * as THREE from 'three';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';
import { JR_WAY, jrLevel } from '../../data/shibuyaRail.js';

// SHIBUYA STATION, under its tracks. The survey has the station's buildings but not the railway through them, and with
// the tracks up at their real height (shibuyaRail.js) there has to be something to carry them: a deck on columns from
// the viaduct by Hachiko to Route 246, over it in one span, then an embankment between walls until the ground comes
// up to meet it. Under the deck, at street level, the concourse: a front towards the crossing with the station's name
// over it, a line of ticket gates, another way in on the east side. The stairs up to the platforms come down in it
// (railways.js). In the square's frame (metres east, up, south). Its layout is made up; the lettering is the place's name.
const HACHIKO = { x0: 47.6, x1: 66, z0: 48, z1: 58.6, h: 4.1 }; // the way in from Hachiko's plaza
export const HALL = { a: 5, b: 18 };          // the concourse, by the rows of JR_WAY
const DECK = { a: 3, b: 62 }, SPAN = [20.4, 30.4]; // the deck; where the street passes under it
const EAST = [9.4, 11.6];                      // the way in from the east
// where the stairs come through the deck, under the two islands: rows, and metres in from the west edge
const WELL = { a: 10.4, b: 13.3, m: [[6.5, 15.7], [25, 33.2]] };
const inWell = (r, m) => r > WELL.a - 0.1 && r < WELL.b + 0.1 && WELL.m.some(([a, b]) => m > a - 0.5 && m < b + 0.5);
const THICK = 1.15, UNDER = 0.42;              // the deck's depth; its top under the rails' heads
const C = { ballast: 0x8c857a, conc: 0xb9b4a8, panel: 0xe6e2d6, green: 0x2f9e5b, dark: 0x2e3338, floor: 0xd8d2c4, gate: 0xd9dcde, lamp: 0xfff1d2, yellow: 0xf5b916 };

const mix = (a, b, f) => a + (b - a) * f;
// (row, part of the way across from the west edge) → [x, z]
export function onWay(r, u) {
  const i = Math.max(0, Math.min(JR_WAY.length - 2, Math.floor(r))), f = r - i, A = JR_WAY[i], B = JR_WAY[i + 1];
  return [mix(mix(A[0], B[0], f), mix(A[2], B[2], f), u), mix(mix(A[1], B[1], f), mix(A[3], B[3], f), u)];
}
// (the same, m metres in from the west edge, or from the east one)
const inWest = (r, m) => { const a = onWay(r, 0), b = onWay(r, 1); return onWay(r, m / Math.hypot(b[0] - a[0], b[1] - a[1])); }, inEast = (r, m) => { const a = onWay(r, 0), b = onWay(r, 1); return onWay(r, 1 - m / Math.hypot(b[0] - a[0], b[1] - a[1])); };
const EDGE = 2; // (the concourse's walls: clear of the torn edges of the buildings opened over the tracks)
const railY = (r) => jrLevel((onWay(r, 0)[1] + onWay(r, 1)[1]) / 2);

export class ShibuyaStation {
  // ground(x, z): the square's height; mats: { struct }
  constructor(ground, mats) {
    this.group = new THREE.Group(); this.group.name = 'shibuya-station';
    this.solids = []; this.lights = []; this.decks = [];
    this.ground = ground;
    const B = new StructMesh();
    this.deck(B);
    this.columns(B);
    this.concourse(B);
    this.hachiko(B);
    this.group.add(B.mesh(mats.struct, 'shibuya-station'), this.signs());
  }
  solid(ring, y0, y1) { this.solids.push({ ring, y0, y1 }); }
  // a wall from p to q (plan points), t thick, from the ground (or y0) up to y1; seen from both sides
  wall(B, kind, col, p, q, y1, { t = 0.3, y0 = null, sd = 0, solid = true, out = null } = {}) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-d[1], d[0]], top = Array.isArray(y1) ? y1 : [y1, y1];
    const g = [y0 ?? this.ground(...p) - 0.4, y0 ?? this.ground(...q) - 0.4];
    for (const s of [1, -1]) {
      const o = (s * t) / 2, k = out && s !== out.side ? out.kind : kind, c = out && s !== out.side ? out.col : col;
      B.poly(k, c, [[p[0] + n[0] * o, g[0], p[1] + n[1] * o, 0, 0], [q[0] + n[0] * o, g[1], q[1] + n[1] * o, L, 0], [q[0] + n[0] * o, top[1], q[1] + n[1] * o, L, top[1] - g[1]], [p[0] + n[0] * o, top[0], p[1] + n[1] * o, 0, top[0] - g[0]]], [n[0] * s, 0, n[1] * s], sd);
    }
    B.poly(79, C.conc, [[p[0] + (n[0] * t) / 2, top[0], p[1] + (n[1] * t) / 2], [q[0] + (n[0] * t) / 2, top[1], q[1] + (n[1] * t) / 2], [q[0] - (n[0] * t) / 2, top[1], q[1] - (n[1] * t) / 2], [p[0] - (n[0] * t) / 2, top[0], p[1] - (n[1] * t) / 2]], [0, 1, 0]);
    if (solid) this.solid([p[0] + (n[0] * t) / 2, p[1] + (n[1] * t) / 2, q[0] + (n[0] * t) / 2, q[1] + (n[1] * t) / 2, q[0] - (n[0] * t) / 2, q[1] - (n[1] * t) / 2, p[0] - (n[0] * t) / 2, p[1] - (n[1] * t) / 2], Math.min(...g), Math.max(...top));
  }

  deck(B) {
    for (let r = DECK.a; r < DECK.b; r++) {
      const low = r >= Math.floor(SPAN[1]), wide = (a) => { const p = onWay(a, 0), s = onWay(a, 1); return Math.hypot(s[0] - p[0], s[1] - p[1]); };
      const slab = (r0, r1, m0, m1) => { // (from m0 metres in to m1; null: the east edge)
        const q = [[r0, m0], [r1, m0], [r1, m1], [r0, m1]].map(([a, m]) => { const [x, z] = m == null ? onWay(a, 1) : inWest(a, m); return [x, railY(a) - UNDER, z]; });
        B.poly(79, C.ballast, q, [0, 1, 0]);
        this.decks.push([...q[0], ...q[1], ...q[2]], [...q[0], ...q[2], ...q[3]]);
        if (!low) B.poly(r < HALL.b ? 73 : 74, r < HALL.b ? C.panel : C.conc, q.map(([x, y, z], i) => [x, y - THICK, z, (i === 1 || i === 2 ? r1 - r0 : 0) * 8, i > 1 ? m1 ?? wide(r0) : m0]), [0, -1, 0]);
      };
      const cuts = [r, ...[WELL.a, WELL.b].filter((v) => v > r && v < r + 1), r + 1];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const [r0, r1] = [cuts[k], cuts[k + 1]], mid = (r0 + r1) / 2;
        if (mid < WELL.a || mid > WELL.b) { slab(r0, r1, 0, null); continue; }
        slab(r0, r1, 0, WELL.m[0][0]); slab(r0, r1, WELL.m[0][1], WELL.m[1][0]); slab(r0, r1, WELL.m[1][1], null);
        for (const m of WELL.m.flat()) this.wall(B, 75, C.panel, inWest(r0, m), inWest(r1, m), [railY(r0) - UNDER, railY(r1) - UNDER], { t: 0.1, y0: railY(r1) - UNDER - THICK, sd: r, solid: false }); // (its cut edge)
      }
      for (const u of [0, 1]) { // its edge: a parapet, and under it a fascia, or a wall down to the ground
        const p = onWay(r, u), s = onWay(r + 1, u), top = [railY(r) + 0.75, railY(r + 1) + 0.75], y0 = low ? null : Math.min(railY(r), railY(r + 1)) - UNDER - THICK;
        this.wall(B, r < SPAN[0] ? 75 : 76, r < SPAN[0] ? C.panel : C.conc, p, s, top, { t: 0.28, y0, sd: r + u * 100 });
        if (r < SPAN[0]) { // a green band along the station's part of it
          const o = onWay(r, 0.5), sg = Math.sign((p[0] - o[0]) * (s[1] - p[1]) - (p[1] - o[1]) * (s[0] - p[0])) || 1, L = Math.hypot(s[0] - p[0], s[1] - p[1]), n = [(sg * (s[1] - p[1])) / L, (-sg * (s[0] - p[0])) / L];
          B.poly(79, C.green, [[p, 0, -0.75], [s, 1, -0.75], [s, 1, -0.3], [p, 0, -0.3]].map(([a, k, dy]) => [a[0] + n[0] * 0.2, railY(r + k) + dy, a[1] + n[1] * 0.2]), [n[0], 0, n[1]]);
        }
      }
    }
    for (const [a, b] of WELL.m) for (const r of [WELL.a, WELL.b]) this.wall(B, 75, C.panel, inWest(r, a), inWest(r, b), railY(r) - UNDER, { t: 0.1, y0: railY(r) - UNDER - THICK, sd: r, solid: false });
    // where the embankment starts: a wall across, facing the street
    const e = Math.floor(SPAN[1]);
    this.wall(B, 76, C.conc, onWay(e, 0), onWay(e, 1), railY(e) - UNDER - 0.1, { t: 0.5, sd: 7 });
  }

  // under the outer tracks, and between the middle two; none in the street
  columns(B) {
    for (let r = DECK.a + 0.5; r < DECK.b; r += 1.3) {
      if (r > SPAN[0] || Math.abs(r - this.gates) < 0.6) continue;
      const a = onWay(r, 0), b = onWay(r, 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], y = railY(r) - UNDER - THICK;
      for (const u of [3.4 / L, 0.55, 1 - 3.4 / L]) {
        const [x, z] = onWay(r, u), g = this.ground(x, z) - 0.3, in_ = r > HALL.a && r < HALL.b;
        B.box(in_ ? 75 : 93, in_ ? C.panel : C.conc, [x, g, z], t, 0.45, 0.45, y - g);
        if (in_) B.box(79, C.green, [x, g + 0.3, z], t, 0.47, 0.47, 0.35);
        const c = 0.45, n = [-t[1], t[0]];
        this.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([p, q]) => [x + (t[0] * p + n[0] * q) * c, z + (t[1] * p + n[1] * q) * c]), g, y);
      }
    }
  }
  get gates() { return HALL.a + 1.3; }

  concourse(B) {
    const G = this.ground, N = 6;
    // its floor, a tile's thickness over the ground
    for (let r = HALL.a; r < HALL.b; r++) for (let k = 0; k < N; k++) {
      const q = [[r, k / N], [r + 1, k / N], [r + 1, (k + 1) / N], [r, (k + 1) / N]].map(([a, u]) => { const [x, z] = onWay(a, u); return [x, G(x, z) + 0.05, z, x, z]; });
      B.poly(71, C.floor, q, [0, 1, 0]);
    }
    // yellow guide blocks from the front to the far end
    for (let r = HALL.a; r < HALL.b - 1; r++) { const q = [[r, 0.3], [r + 1, 0.3], [r + 1, 0.31], [r, 0.31]].map(([a, u]) => { const [x, z] = onWay(a, u); return [x, G(x, z) + 0.065, z]; }); B.poly(79, C.yellow, q, [0, 1, 0]); }
    // its walls: the west side and the far end whole, the east open where the way in is
    const roof = (r) => railY(r) - UNDER - THICK;
    for (let r = HALL.a; r < HALL.b; r++) {
      const ad = r % 3 === 1; // (a printed strip now and then)
      this.wall(B, 75, C.panel, inWest(r, EDGE), inWest(r + 1, EDGE), [roof(r), roof(r + 1)], { sd: r, out: ad ? { side: 1, kind: 100, col: 0xf4f3ee } : null });
      for (const [a, b] of r + 1 <= EAST[0] || r >= EAST[1] ? [[r, r + 1]] : [[r, Math.min(r + 1, EAST[0])], [Math.max(r, EAST[1]), r + 1]]) if (b - a > 0.05) this.wall(B, 75, C.panel, inEast(a, EDGE), inEast(b, EDGE), [roof(a), roof(b)], { sd: r + 40 });
    }
    for (const r of EAST) this.wall(B, 75, C.panel, inEast(r, EDGE), inEast(r, -0.6), roof(r), { sd: 60 + r }); // (and its two cheeks, out past the deck's edge)
    this.wall(B, 75, C.panel, onWay(HALL.b, 0), onWay(HALL.b, 1), roof(HALL.b), { sd: 90 });
    // the lamps, in rows along it
    for (let r = HALL.a + 0.5; r < HALL.b; r += 1) for (const u of [0.18, 0.42, 0.68, 0.84]) {
      const [x, z] = onWay(r, u), a = onWay(r, 0), b = onWay(r, 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      if (inWell(r, u * L)) continue;
      B.box(96, C.lamp, [x, roof(r) - 0.07, z], [-t[1], t[0]], 1.3, 0.12, 0.06, { bottom: true });
      if (Math.round(r - 0.5) % 3 === 0 && (u === 0.18 || u === 0.68)) this.lights.push([x, G(x, z) + 0.05, z]);
    }
    // the ticket gates: a line of them in the middle, glass to either side; the same in the east way in
    this.gateLine(B, inWest(this.gates, EDGE), inEast(this.gates, EDGE), 11);
    this.gateLine(B, inEast(EAST[0], EDGE + 1.6), inEast(EAST[1], EDGE + 1.6), 7);
  }
  // THE HACHIKO EXIT: from the plaza where the dog waits, a wide way through the station's front to the ticket gates
  // (the building is opened for it by the converter: scripts/plateau/passages-shibuya.mjs)
  hachiko(B) {
    const G = this.ground, { x0, x1, z0, z1, h } = HACHIKO, y = (x, z) => G(x, z) + 0.05, top = G(50, 53) + h;
    for (let x = x0 - 1.5; x < x1 - 0.1; x += 3) for (let z = z0; z < z1 - 0.1; z += 2.65) { const e = Math.min(x1, x + 3), f = Math.min(z1, z + 2.65); B.poly(71, C.floor, [[x, y(x, z), z, x, z], [e, y(e, z), z, e, z], [e, y(e, f), f, e, f], [x, y(x, f), f, x, f]], [0, 1, 0]); }
    B.poly(73, C.panel, [[x0, top, z0, 0, 0], [x1, top, z0, x1 - x0, 0], [x1, top, z1, x1 - x0, z1 - z0], [x0, top, z1, 0, z1 - z0]], [0, -1, 0]);
    this.wall(B, 75, C.panel, [x0, z0], [x1 - 2, z0], top, { sd: 200 }); this.wall(B, 75, C.panel, [x0, z1], [x1 - 2, z1], top, { sd: 210, out: { side: 1, kind: 100, col: 0xf4f3ee } });
    for (const x of [x0 + 0.7, x1 - 4.5]) for (const z of [z0 + 3.4, z1 - 3.4]) { const g = G(x, z) - 0.3; B.box(75, C.panel, [x, g, z], [1, 0], 0.38, 0.38, top - g); B.box(79, C.green, [x, g + 0.3, z], [1, 0], 0.4, 0.4, 0.35); this.solid([x - 0.38, z - 0.38, x + 0.38, z - 0.38, x + 0.38, z + 0.38, x - 0.38, z + 0.38], g, top); }
    for (let x = x0 + 2.5; x < x1 - 1; x += 4) for (let z = z0 + 2; z < z1; z += 3) B.box(96, C.lamp, [x, top - 0.07, z], [0, 1], 1.1, 0.12, 0.06, { bottom: true });
    this.lights.push([x0 + 4, G(x0 + 4, 53) + 0.05, z0 + 4], [x0 + 4, G(x0 + 4, 53) + 0.05, z1 - 4], [x1 - 5, G(x1 - 5, 53) + 0.05, 53]);
    // its front: a dark canopy with a strip of light under its lip, a green band along it
    B.box(79, C.dark, [x0 - 0.9, top - 0.02, (z0 + z1) / 2], [0, 1], (z1 - z0) / 2 + 0.8, 1.3, 1.5, { bottom: true });
    B.box(96, C.lamp, [x0 - 1.7, top - 0.1, (z0 + z1) / 2], [0, 1], (z1 - z0) / 2 - 0.3, 0.09, 0.07, { bottom: true });
    B.box(79, C.green, [x0 - 2.23, top + 0.02, (z0 + z1) / 2], [0, 1], (z1 - z0) / 2 + 0.8, 0.03, 0.22);
    // guide blocks in from the plaza to the gates
    for (let x = x0 - 4; x < x1; x += 2) B.poly(79, C.yellow, [[x, y(x, 53) + 0.015, 52.85], [x + 2, y(x + 2, 53) + 0.015, 52.85], [x + 2, y(x + 2, 53) + 0.015, 53.15], [x, y(x, 53) + 0.015, 53.15]], [0, 1, 0]);
  }
  gateLine(B, p, q, n) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], c = [-d[1], d[0]], G = this.ground, W = 1.05, s0 = (L - n * W) / 2;
    const at = (s) => [p[0] + d[0] * s, p[1] + d[1] * s];
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(s0 + i * W), g = G(x, z);
      B.box(75, C.gate, [x, g, z], c, 0.85, 0.12, 1.02, { top: 79, topCol: C.dark, sd: i });
      for (const e of [-0.7, 0.7]) B.box(96, i % 4 === 3 ? 0xff7a5a : 0x7fe3a0, [x + c[0] * e, g + 1.02, z + c[1] * e], c, 0.1, 0.07, 0.03);
      this.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([a, b]) => [x + c[0] * a * 0.85 + d[0] * b * 0.12, z + c[1] * a * 0.85 + d[1] * b * 0.12]), g - 0.3, g + 1.15);
    }
    for (const [a, b] of [[0, s0 - 0.12], [s0 + n * W + 0.12, L]]) {
      if (b - a < 0.3) continue;
      this.wall(B, 81, 0x9fc6cc, at(a), at(b), Math.max(G(...at(a)), G(...at(b))) + 1.5, { t: 0.08 });
    }
  }

  // the station's name, over its front, over the east way in and on a post by the crossing
  signs() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
    const g = cv.getContext('2d'), jp = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', en = '"Segoe UI", "Helvetica Neue", sans-serif';
    const row = (y, big, small, arrow) => {
      g.fillStyle = '#f7f7f4'; g.fillRect(0, y, 1024, 256); g.fillStyle = '#2f9e5b'; g.fillRect(0, y + 204, 1024, 52);
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#1d2026';
      g.font = `bold 132px ${jp}`; g.fillText(big, 48, y + 108, 560); g.font = `600 62px ${en}`; g.fillText(small, 610, y + 112, arrow ? 260 : 390);
      if (arrow) { g.lineWidth = 20; g.strokeStyle = '#1d2026'; g.beginPath(); g.moveTo(880, y + 108); g.lineTo(980, y + 108); g.moveTo(938, y + 66); g.lineTo(980, y + 108); g.lineTo(938, y + 150); g.stroke(); }
    };
    row(0, '渋谷駅', 'Shibuya Sta.', false); row(256, '渋谷駅', 'Station', true); row(512, 'ハチ公改札', 'Hachiko Gate', false);
    row(768, '銀座線', 'Ginza Line', true); g.fillStyle = '#f39700'; g.fillRect(0, 768 + 204, 1024, 52);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const pos = [], uv = [], idx = [];
    // centred at c, reading along d, seen from its front (d turned a quarter to the right) and, for the arrow, not from behind
    const board = (c, d, w, h, v, back) => { for (const f of back ? [1, -1] : [1]) { const s = pos.length / 3, n = [-d[1], d[0]]; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (a - 0.5) * w * f; pos.push(c[0] + d[0] * k + n[0] * 0.09 * f, c[1] + (b - 0.5) * h, c[2] + d[1] * k + n[1] * 0.09 * f); uv.push(a, 1 - (v + 1 - b) / 4); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } };
    const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const mid = (r, u, dy) => { const [x, z] = onWay(r, u); return [x, railY(r) + dy, z]; };
    // (over the front, read from the north: from the east edge to the west one)
    const D = unit(onWay(HALL.a, 1), onWay(HALL.a, 0));
    for (const u of [0.27, 0.73]) board(mid(HALL.a, u, -UNDER - THICK - 0.72), D, 5.2, 1.3, 0, true);
    const E = unit(onWay(EAST[1], 1), onWay(EAST[0], 1)), m = (EAST[0] + EAST[1]) / 2;
    { const c = mid(m, 1, -UNDER - THICK - 0.8), n = [-E[1], E[0]]; board([c[0] + n[0] * 0.25, c[1], c[2] + n[1] * 0.25], E, 5.2, 1.3, 0, true); }
    board([56.2, 18.4, 11], [0, 1], 4.6, 1.15, 1, false);
    { const y = this.ground(50, 53) + HACHIKO.h + 0.85; board([HACHIKO.x0 - 2.35, y, 53], [0, 1], 6, 1.4, 2, false); board([57, y - 1.55, 53], [0, 1], 4, 1, 0, true); }
    board([92, this.ground(92, 50) + 3.6, 50], [0, 1], 4.2, 1.05, 3, false); // (from Hachiko's side on across to the Ginza line)
    // (the way over to the Ginza line: inside, over the way out east, and outside it, on towards its stairs)
    { const c = mid(m, 1, -UNDER - THICK - 0.75), n = [-E[1], E[0]], [ix, iz] = inEast(m, EDGE + 2.4); board([ix, c[1], iz], [-E[0], -E[1]], 4.6, 1.15, 3, false); }
    // (on the viaduct's side by the crossing: the way round to the front)
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const M = new THREE.Mesh(G, nightSign(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, color: 0xf0f0f0 })));
    M.frustumCulled = false; M.name = 'shibuya-station-signs';
    return M;
  }
}
