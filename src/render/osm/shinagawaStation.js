import * as THREE from 'three';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';
import { randomLook, quietLook, carry } from './streetPeople.js';
import { momentOf } from '../chars/pedActs.js';
import { AT, BEND, DECK, EAST, HALF, HALL, HEAD, ISLES, MACHINES, SLOPE, STEPS, THICK, TOWER, WEST, along, at, floorY, sAt } from '../../data/shinagawa.js';

// SHINAGAWA STATION, drawn over the railway the map has (railways.js), after photographs of it (data/shinagawa.js):
//   the Takanawa front   a long white building, square windows in a row, a teal canopy its whole length, the name in letters on its roof;
//                        beside it the Keikyu line's, with arches of black steel and a big screen on top
//   the passage          a vault of grey steel ribs and white louvres over all the tracks, a screen hung on every column
//   the JR hall          beside it, behind the gates: chequered floor, white columns that open like umbrellas, stairs down to the platforms
//   the Konan front      under the East Building: a deck, two round towers, tan steps either side of the escalators' glass house
// y is metres above the sea; x east, z south of the station's point.
const C = { white: 0xeeece4, wall: 0xe4e1d6, teal: 0x1f6a70, tealDk: 0x2b5358, rib: 0x8b9a9e, louvre: 0xf1f2ee, dark: 0x24282c, glass: 0x8fb4bd, smoke: 0x35434a, tile: 0xe3e2dc, tile2: 0x85878a, yellow: 0xe9b820, conc: 0xb5b1a6, steel: 0x9aa3a8, roof: 0x7d868b, brown: 0x8b8377, tan: 0xc09a72, tan2: 0xd2b48e, silver: 0xb9bec2, green: 0x2f8f4e, lamp: 0xfff4de, cool: 0xe9f2ff, stone: 0xd8cdbd, pave: 0xa98f80, gate: 0xd4d8da };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const STAIR = 1.7, RISE = 0.165, TREAD = 0.3; // half a stair's width; its steps

// the map's tracks here as the game has laid them → the ones that pass a line across the yard (north), or null while they are not all in
function trackIndex(layer) {
  const o = layer.view.toScene(AT.lat, AT.lon), segs = []; let got = false;
  for (const t of layer.tiles.values()) {
    if (!t.rail || !t.mesh) continue;
    const m = t.mesh.position;
    for (const T of t.rail.tracks) { if (T.tunnel) continue; let a = null; for (let i = 0; i < T.P.length; i++) { const e = T.P[i].x + m.x - o.x, n = -(T.P[i].z + m.z - o.z), b = e > -120 && e < 190 && n > -190 && n < 290 ? [e, n, T.y[i] + 0.2] : null; if (a && b) segs.push([a, b]); a = b; } }
  }
  for (const [a, b] of segs) if ((a[1] - 20) * (b[1] - 20) <= 0 && Math.abs(a[0]) < 60) got = true;
  if (!got) return null;
  const cross = (n) => { const L = []; for (const [a, b] of segs) if ((a[1] - n) * (b[1] - n) <= 0 && a[1] !== b[1]) { const u = (n - a[1]) / (b[1] - a[1]); L.push([a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]); } return L; };
  const near = (e, n) => { let d = Infinity; for (const [a, b] of segs) { const x = b[0] - a[0], y = b[1] - a[1], u = Math.max(0, Math.min(1, ((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1))), q = Math.hypot(a[0] + x * u - e, a[1] + y * u - n); if (q < d) d = q; } return d; };
  // one track followed from where it passes n = 18, in steps, as far as it goes
  const follow = (e0, step, N0, N1) => { const out = new Map(); for (const dir of [1, -1]) { let e = e0, v = 0; for (let n = 18; dir > 0 ? n <= N1 : n >= N0; n += dir * step) { let best = null, bd = n === 18 ? 4 : 2.6; for (const q of cross(n)) { const d = Math.abs(q[0] - e - v); if (d < bd) { bd = d; best = q; } } if (!best) break; if (n !== 18) v = best[0] - e; e = best[0]; out.set(n, best); } } return out; };
  const floors = []; for (const t of layer.tiles.values()) if (t.rail && t.mesh) { const m = t.mesh.position; for (const f of t.rail.floors) if (f.plat) for (const [i, p] of f.P.entries()) { const N = f.N[i], c = (f.lo + f.hi) / 2; floors.push([p.x + N[0] * c + m.x - o.x, -(p.z + N[1] * c + m.z - o.z)]); } }
  const platform = (e, n) => floors.some(([x, y]) => Math.abs(x - e) < 2.6 && Math.abs(y - n) < 9);
  let sum = segs.length; for (const n of [-60, 20, 100]) for (const q of cross(n)) sum += q[0] * 0.01 + q[1];
  return { cross, near, follow, platform, sum: sum + floors.length };
}

class Builder {
  constructor(tracks) { this.T = tracks; this.B = new StructMesh(); this.blocks = []; this.faces = []; this.trees = []; }
  // a point s along the passage, o south of it, at height y
  p(s, o, y, u = 0, v = 0) { const [e, n] = at(s, o); return [e, y, -n, u, v]; }
  block(pts, lo, h, rail = false) { this.blocks.push({ ring: pts.flatMap(([e, n]) => [e, -n]), lo, h, rail }); }
  // a box in the passage's own frame
  box(s0, s1, o0, o1, y0, y1, kind, col, { solid = false, rail = false, ...opt } = {}) {
    const s = (s0 + s1) / 2, d = along(s), [e, n] = at(s, (o0 + o1) / 2);
    this.B.box(kind, col, [e, y0, -n], [d[0], -d[1]], (s1 - s0) / 2, (o1 - o0) / 2, y1 - y0, { bottom: true, ...opt });
    if (solid) this.block([at(s0, o0), at(s1, o0), at(s1, o1), at(s0, o1)], y0, y1, rail);
  }
  // and one by the compass: east and north, from and to
  cube(e0, e1, n0, n1, y0, y1, kind, col, { solid = false, ...opt } = {}) {
    this.B.box(kind, col, [(e0 + e1) / 2, y0, -(n0 + n1) / 2], [1, 0], (e1 - e0) / 2, (n1 - n0) / 2, y1 - y0, { bottom: true, ...opt });
    if (solid) this.block([[e0, n0], [e1, n0], [e1, n1], [e0, n1]], y0, y1);
  }
  // a wall along o, from s0 to s1, both faces; y(s) its foot, h high
  run(s0, s1, o, y, h0, h1, kind, col, { t = 0.12, solid = true, step = 6, sd = 0 } = {}) {
    for (let a = s0; a < s1 - 0.01; a += step) {
      const b = Math.min(s1, a + step), A = y(a), Z = y(b), d = along((a + b) / 2), south = [d[1], 0, d[0]];
      for (const g of [-1, 1]) this.B.poly(kind, col, [this.p(a, o + g * t / 2, A + h0, a, 0), this.p(b, o + g * t / 2, Z + h0, b, 0), this.p(b, o + g * t / 2, Z + h1, b, h1 - h0), this.p(a, o + g * t / 2, A + h1, a, h1 - h0)], south.map((v) => v * g), sd);
      this.B.poly(79, col, [this.p(a, o - t / 2, A + h1), this.p(b, o - t / 2, Z + h1), this.p(b, o + t / 2, Z + h1), this.p(a, o + t / 2, A + h1)], [0, 1, 0]);
      if (solid) this.block([at(a, o - 0.12), at(b, o - 0.12), at(b, o + 0.12), at(a, o + 0.12)], Math.min(A, Z) + h0 - 0.1, Math.max(A, Z) + h1);
    }
  }
  // a solid on any outline [[east, north], …]
  prism(P, y0, y1, kind, col, top = C.stone) { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.B.poly(kind, col, [[a[0], y0, -a[1], 0, 0], [b[0], y0, -b[1], L, 0], [b[0], y1, -b[1], L, y1 - y0], [a[0], y1, -a[1], 0, y1 - y0]], [b[1] - a[1], 0, b[0] - a[0]]); } this.B.poly(79, top, P.map(([e, n]) => [e, y1, -n]), [0, 1, 0]); this.B.poly(79, C.conc, P.map(([e, n]) => [e, y0, -n]), [0, -1, 0]); this.block(P, y0, y1); }
  sign(row, e, n, y, w, [x, z], { back = false } = {}) { this.faces.push({ row, e, n, y, w, x, z }); if (back) this.faces.push({ row, e, n, y, w, x: -x, z: -z }); }

  // ---- the floor over the tracks, its underside, what carries it
  floor() {
    const B = this.B, lay = (s0, s1, o0, o1, kind, col) => B.poly(kind, col, [this.p(s0, o0, floorY(s0 + 1e-3), s0, o0), this.p(s1, o0, floorY(s1 - 1e-3), s1, o0), this.p(s1, o1, floorY(s1 - 1e-3), s1, o1), this.p(s0, o1, floorY(s0 + 1e-3), s0, o1)], [0, 1, 0]);
    const W = 1.5, edges = [1]; while (edges.at(-1) < DECK.to) { let n = edges.at(-1) + W; for (const k of [STEPS[0], STEPS[1], HALL.from, HALL.to, EAST.to]) if (edges.at(-1) < k - 1e-6 && n > k - 0.4) { n = k; break; } edges.push(Math.min(n, DECK.to)); }
    for (let i = 0; i + 1 < edges.length; i++) {
      const a = edges[i], b = edges[i + 1]; if (b - a < 0.01 || (a >= STEPS[0] - 1e-6 && b <= STEPS[1] + 1e-6)) continue;
      const hall = a >= HALL.from - 1e-6 && b <= HALL.to + 1e-6, out = a >= EAST.to - 1e-6, o0 = out ? -DECK.half : -HALF, o1 = out ? DECK.half : hall ? HALL.o : HALF;
      for (let j = 0, o = o0; o < o1 - 0.01; o += W, j++) { const e = Math.min(o1, o + W), dark = (i + j) % 2 === 0 && hash(i >> 1, j >> 1) > 0.3; lay(a, b, o, e, out ? 103 : 99, out ? (dark ? C.pave : C.stone) : dark ? C.tile2 : C.tile); }
      // (the yellow guide down the middle)
      const y = (s) => floorY(s) + 0.012; if (a > STEPS[1] || b < STEPS[0]) B.poly(79, C.yellow, [this.p(a, -0.15, y(a + 1e-3)), this.p(b, -0.15, y(b - 1e-3)), this.p(b, 0.15, y(b - 1e-3)), this.p(a, 0.15, y(a + 1e-3))], [0, 1, 0]);
    }
    for (let k = 0; k < 4; k++) { const s = STEPS[0] + k * (STEPS[1] - STEPS[0]) / 4; this.box(s, STEPS[1], -HALF, HALF, WEST - 0.3, floorY(s + 0.01), 79, k % 2 ? C.tile : C.steel); }
    // solid, in strips: where it slopes each is a few centimetres under the last
    for (let s = 1; s < DECK.to - 0.01;) {
      const step = s >= STEPS[0] - 1e-6 && s < STEPS[1] - 1e-6 ? 0.375 : s > SLOPE[0] && s < SLOPE[1] ? 1.5 : 6; let e = s + step; for (const k of [STEPS[0], STEPS[1], HALL.from, SLOPE[0], SLOPE[1], HALL.to, EAST.to, DECK.to]) if (s < k - 1e-6 && e > k) e = k;
      const hall = s >= HALL.from - 1e-6 && e <= HALL.to + 1e-6, out = s >= EAST.to - 1e-6, y = floorY((s + e) / 2);
      this.block([at(s, out ? -DECK.half : -HALF), at(e, out ? -DECK.half : -HALF), at(e, out ? DECK.half : hall ? HALL.o : HALF), at(s, out ? DECK.half : hall ? HALL.o : HALF)], y - THICK, y); s = e;
    }
    // from below, and its edges
    for (let s = STEPS[1]; s < DECK.to - 0.01;) {
      let e = s + 6; for (const k of [HALL.from, BEND, HALL.to, EAST.to, DECK.to]) if (s < k - 1e-6 && e > k) e = k;
      const hall = s >= HALL.from - 1e-6 && e <= HALL.to + 1e-6, out = s >= EAST.to - 1e-6, o0 = out ? -DECK.half : -HALF, o1 = out ? DECK.half : hall ? HALL.o : HALF, y = (q) => floorY(q) - THICK, d = along((s + e) / 2);
      B.poly(74, C.conc, [this.p(s, o0, y(s), s, 0), this.p(e, o0, y(e), e, 0), this.p(e, o1, y(e), e, o1 - o0), this.p(s, o1, y(s), s, o1 - o0)], [0, -1, 0]);
      for (const [o, g] of [[o0, -1], [o1, 1]]) B.poly(90, C.steel, [this.p(s, o, y(s) - 0.5, s, 0), this.p(e, o, y(e) - 0.5, e, 0), this.p(e, o, y(e) + THICK, e, 1.1), this.p(s, o, y(s) + THICK, s, 1.1)], [d[1] * g, 0, d[0] * g]);
      s = e;
    }
    // columns, where no train passes
    for (let s = STEPS[1] + 1; s < DECK.to; s += 2) for (const o of [-7.2, 8, 20, 31]) {
      if (s > EAST.from - 2 && s < EAST.to + 1) continue; if (o > 9 && (s < HALL.from + 1 || s > HALL.to - 1) && s < EAST.to) continue;
      const [e, n] = at(s, o); if (this.T.near(e, n) < 2.5 || (this.piers ||= []).some((q) => q[2] === o && Math.hypot(q[0] - e, q[1] - n) < 9)) continue;
      this.piers.push([e, n, o]); const d = along(s), g = this.ground(e, n) - 0.6, y = floorY(s) - THICK; B.box(76, C.conc, [e, g, -n], [d[0], -d[1]], 0.45, 0.45, y - g); this.block([[e - 0.45, n - 0.45], [e + 0.45, n - 0.45], [e + 0.45, n + 0.45], [e - 0.45, n + 0.45]], g, y);
    }
  }

  // ---- the vault over the passage
  vault() {
    const B = this.B, M = 16, R = 5.2, from = HALL.from - 2, to = HALL.to + 4, oo = HALF + 0.25;
    // (higher on its north side, as it is: the glass is low on both)
    const arc = (k, lift = 0) => { const a = Math.PI * (1 - k / M); return [Math.cos(a) * (oo + lift), HEAD + Math.pow(Math.sin(a), 0.72) * (R + lift)]; }, P = (s, k, lift) => { const [o, h] = arc(k, lift); return this.p(s, o, floorY(s) + h, s, k); };
    for (let s = from; s < to - 0.1; s += 4) {
      const e = Math.min(to, s + 4);
      for (let k = 0; k < M; k++) {
        const [o0, h0] = arc(k), [o1, h1] = arc(k + 1), nx = -(h1 - h0), ny = o1 - o0, d = along(s), up = [d[1] * nx, ny, d[0] * nx], pane = k === 1 || k === 2 || k === M - 2 || k === M - 3;
        B.poly(pane ? 81 : 79, pane ? C.glass : C.roof, [P(s, k, 0.3), P(e, k, 0.3), P(e, k + 1, 0.3), P(s, k + 1, 0.3)], up);
        // (inside, the louvres: three to a panel, each with a dark line under it)
        if (pane) B.poly(107, C.glass, [P(s, k, 0), P(e, k, 0), P(e, k + 1, 0), P(s, k + 1, 0)], up.map((v) => -v));
        else for (let q = 0; q < 3; q++) { const a = k + q / 3, b = k + (q + 0.8) / 3, c = k + (q + 1) / 3; B.poly(79, C.louvre, [P(s, a, 0), P(e, a, 0), P(e, b, -0.06), P(s, b, -0.06)], up.map((v) => -v)); B.poly(79, C.tealDk, [P(s, b, 0), P(e, b, 0), P(e, c, 0), P(s, c, 0)], up.map((v) => -v)); }
        // a rib: deep and narrow
        const w = 0.17; for (const [x, g] of [[s + 0.2 - w, -1], [s + 0.2 + w, 1]]) B.poly(79, C.rib, [P(x, k, 0), P(x, k + 1, 0), P(x, k + 1, -0.55), P(x, k, -0.55)], [d[0] * g, 0, -d[1] * g]);
        B.poly(79, C.rib, [P(s + 0.2 - w, k, -0.55), P(s + 0.2 + w, k, -0.55), P(s + 0.2 + w, k + 1, -0.55), P(s + 0.2 - w, k + 1, -0.55)], up.map((v) => -v));
      }
      for (const k of [5, 11]) { const [o, h] = arc(k, -0.7), y = floorY(s + 2) + h; this.box(s + 1, s + 3.2, o - 0.12, o + 0.12, y - 0.1, y, 96, C.cool); }
    }
    // the ends: a wall over the way in, round the arch
    for (const [s, g] of [[from, -1], [to, 1]]) { const d = along(s), F = floorY(s); for (let k = 0; k < M; k++) { const a = P(s, k, 0.3), b = P(s, k + 1, 0.3), lo = F + (s === from ? 3.6 : 5.2); for (const q of [g, -g]) B.poly(k % 2 ? 81 : 106, k % 2 ? C.glass : C.rib, [[a[0], lo, a[2], k, 0], [b[0], lo, b[2], k + 1, 0], [b[0], Math.max(lo, b[1]), b[2], k + 1, 3], [a[0], Math.max(lo, a[1]), a[2], k, 3]], [d[0] * q, 0, -d[1] * q]); } }
    // the north wall: panels, a band of glass, panels
    const y = floorY; this.run(HALL.from - 2, HALL.to, -HALF - 0.1, y, 0, 1.1, 98, C.white); this.run(HALL.from - 2, HALL.to, -HALF - 0.1, y, 1.1, 4.4, 81, C.glass); this.run(HALL.from - 2, HALL.to, -HALF - 0.1, y, 4.4, HEAD + 0.3, 106, C.rib);
    // the columns, teal to the chest and steel over it, each with its screens
    for (let s = HALL.from + 4, i = 0; s < HALL.to - 1; s += 8, i++) for (const o of [-HALF + 0.9, HALF]) {
      const [e, n] = at(s, o), F = floorY(s), d = along(s); B.tube(79, C.teal, [e, F, -n], [e, F + 2.1, -n], 0.36, 12); B.tube(79, C.silver, [e, F + 2.1, -n], [e, F + HEAD + 0.1, -n], 0.32, 12);
      this.block([[e - 0.3, n - 0.3], [e + 0.3, n - 0.3], [e + 0.3, n + 0.3], [e - 0.3, n + 0.3]], F, F + HEAD);
      const c = o + (o < 0 ? 1.05 : -1.05); this.box(s - 0.09, s + 0.09, c - 0.6, c + 0.6, F + 2.55, F + 4.65, 79, C.dark); this.box(s - 0.05, s + 0.05, Math.min(o, c), Math.max(o, c), F + 4.3, F + 4.4, 79, C.steel);
      for (const g of [-1, 1]) { const q = (a, v) => this.p(s + g * 0.1, c + a * g * 0.54, F + v); B.poly(105, 0xffffff, [[...q(-1, 2.62).slice(0, 3), 0, 0], [...q(1, 2.62).slice(0, 3), 1, 0], [...q(1, 4.58).slice(0, 3), 1, 1], [...q(-1, 4.58).slice(0, 3), 0, 1]], [d[0] * g, 0, -d[1] * g], ((i * 37 + (g > 0 ? 11 : 0)) % 101) / 101); }
    }
  }

  // ---- the railway's hall: gates, umbrella columns, the ways down
  hall() {
    const B = this.B, { from, to, o: O } = HALL, top = HEAD + 1.3, y = floorY;
    for (let s = from; s < to - 0.1; s += 6) {
      const e = Math.min(to, s + 6), d = along(s);
      B.poly(79, C.brown, [this.p(s, HALF, y(s) + top), this.p(e, HALF, y(e) + top), this.p(e, O, y(e) + top), this.p(s, O, y(s) + top)], [0, -1, 0]); B.poly(79, C.roof, [this.p(s, HALF, y(s) + top + 0.5), this.p(e, HALF, y(e) + top + 0.5), this.p(e, O + 0.3, y(e) + top + 0.5), this.p(s, O + 0.3, y(s) + top + 0.5)], [0, 1, 0]);
      this.box(s - 0.12, s + 0.12, HALF, O, y(s) + top - 0.45, y(s) + top, 79, C.steel);
      for (const o of [12, 19, 27]) this.box(s + 2, s + 4, o - 0.15, o + 0.15, y(s + 3) + top - 0.16, y(s + 3) + top - 0.06, 96, C.lamp);
      for (const [o, g, h] of [[HALF, 1, HEAD], [O + 0.3, 1, top]]) B.poly(106, C.rib, [this.p(s, o, y(s) + h, s, 0), this.p(e, o, y(e) + h, e, 0), this.p(e, o, y(e) + top + 0.5, e, 1), this.p(s, o, y(s) + top + 0.5, s, 1)], [d[1] * g, 0, d[0] * g]);
    }
    for (let s = from + 9, i = 0; s < to - 5; s += 13, i++) for (const o of [15, 25]) {
      const [e, n] = at(s, o), F = y(s); B.tube(79, C.white, [e, F, -n], [e, F + top, -n], 0.42, 14); B.tube(79, C.teal, [e, F, -n], [e, F + 1.2, -n], 0.46, 14); this.block([[e - 0.36, n - 0.36], [e + 0.36, n - 0.36], [e + 0.36, n + 0.36], [e - 0.36, n + 0.36]], F, F + top);
      const N = 16, r = (k, q, h) => { const a = (k / N) * Math.PI * 2; return [e + Math.cos(a) * q, F + h, -n + Math.sin(a) * q]; };
      for (const [r0, h0, r1, h1, col] of [[0.45, 4.3, 0.75, 4.5, C.silver], [0.5, 4.7, 1.6, 5.15, C.louvre], [1.3, 5.3, 2.6, 5.75, C.white]]) for (let k = 0; k < N; k++) { const a = ((k + 0.5) / N) * Math.PI * 2, q = [r(k, r0, h0), r(k + 1, r0, h0), r(k + 1, r1, h1), r(k, r1, h1)]; B.poly(79, col, q, [Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3]); B.poly(79, col, q.map(([X, Y, Z]) => [X, Y + 0.1, Z]), [0, 1, 0]); }
    }
    // the gates: two rows, and glass between them
    const ROWS = [[94, 118, 3], [206, 224, 4]]; this.rows = ROWS;
    for (const [a, b, row] of ROWS) {
      for (let s = a; s <= b + 0.01; s += 1.15) { const F = y(s); this.box(s - 0.12, s + 0.12, HALF - 0.3, HALF + 1.5, F, F + 1.0, 98, C.gate, { solid: true }); this.box(s - 0.1, s + 0.1, HALF - 0.1, HALF + 0.25, F + 1.0, F + 1.03, 96, C.green); this.box(s - 0.12, s + 0.12, HALF + 0.5, HALF + 1.3, F + 1.0, F + 1.06, 79, C.dark); }
      const m = (a + b) / 2, d = along(m), F = y(m), [e, n] = at(m, HALF - 0.5); this.box(a - 1, b + 1, HALF - 0.45, HALF - 0.1, F + 2.95, F + 4.1, 79, C.dark); this.sign(row, e, n, F + 3.52, b - a > 20 ? 9 : 8, [-d[1], -d[0]]); const [e2, n2] = at(m, HALF + 0.05); this.sign(row, e2, n2, F + 3.52, 8, [d[1], d[0]]);
      for (const g of [-1, 1]) { const s = m + g * ((b - a) / 2 - 2.6); const [p, q] = at(s, HALF - 0.5); (this.live ||= []).push({ e: p, n: q, y: y(s) + 3.52, x: -d[1], z: -d[0] }); }
    }
    let s = from; for (const [a, b] of [...ROWS, [to, to]]) { this.run(s, a - 0.15, HALF + 0.6, y, 0, 1.15, 81, C.glass); s = b + 0.15; }
    this.run(from, from + 0.01, HALF, y, 0, 1, 79, C.white, { solid: false });
    for (const e of [from, to]) { const F = y(e), q = e === from ? 0.15 : -0.15; this.box(Math.min(e, e + q), Math.max(e, e + q), HALF, O, F, F + top, 98, C.white, { solid: true }); }
    // the clock, where everybody meets
    { const [e, n] = at(120.5, 4.5), F = y(120.5), d = along(120); B.tube(79, C.dark, [e, F, -n], [e, F + 3.1, -n], 0.09, 8); this.box(119.75, 121.25, 4.38, 4.62, F + 2.9, F + 4.4, 79, C.dark); this.block([[e - 0.12, n - 0.12], [e + 0.12, n - 0.12], [e + 0.12, n + 0.12], [e - 0.12, n + 0.12]], F, F + 3); for (const g of [-1, 1]) (this.clocks ||= []).push({ e: e + d[1] * 0.14 * g, n: n - d[0] * 0.14 * g, y: F + 3.65, x: d[1] * g, z: d[0] * g }); }
  }

  // ---- the platforms between the tracks, and the stairs to them
  isles() {
    const B = this.B, O = HALL.o, open = []; this.stairs = [];
    for (const I of ISLES) {
      const W = this.T.follow(I.w, 6, ...I.n), E = this.T.follow(I.e, 6, ...I.n), N = [...W.keys()].filter((n) => E.has(n)).sort((a, b) => a - b).filter((n) => { const w = E.get(n)[0] - W.get(n)[0]; return w > 7.4 && w < 23; }); if (N.length < 8) continue;
      // (one piece, round n = 18)
      let a = N.indexOf(18), b = a; if (a < 0) continue; while (a > 0 && N[a] - N[a - 1] === 6) a--; while (b + 1 < N.length && N[b + 1] - N[b] === 6) b++; const L = N.slice(a, b + 1), e = (n) => [W.get(n)[0] + 1.72, E.get(n)[0] - 1.72], h = (n) => [W.get(n)[1] + 0.9, E.get(n)[1] + 0.9];
      const own = [0, 1].map((k) => !this.T.platform(e(18)[k] + (k ? -1.6 : 1.6), 18)), P = (n, k, o = 0, d = 0) => [e(n)[k] + o, h(n)[k] + d, -n, n, k * 8];
      for (let i = 0; i + 1 < L.length; i++) {
        const p = L[i], q = L[i + 1]; B.poly(79, 0xb9b7b0, [P(p, 0, 0, -0.03), P(q, 0, 0, -0.03), P(q, 1, 0, -0.03), P(p, 1, 0, -0.03)], [0, 1, 0]);
        for (const k of [0, 1]) { const g = k ? 1 : -1; B.poly(76, C.conc, [P(p, k, 0, -1.1), P(q, k, 0, -1.1), P(q, k, 0, -0.03), P(p, k, 0, -0.03)], [g, 0, 0]); if (own[k]) { B.poly(79, C.yellow, [P(p, k, -g * 0.85, 0), P(q, k, -g * 0.85, 0), P(q, k, -g * 1.15, 0), P(p, k, -g * 1.15, 0)], [0, 1, 0]); B.poly(79, C.white, [P(p, k, 0, 0), P(q, k, 0, 0), P(q, k, -g * 0.12, 0), P(p, k, -g * 0.12, 0)], [0, 1, 0]); } }
      }
      // (solid lengthwise in strips: it is higher on the side of the hill)
      for (let i = 0; i + 1 < L.length; i += 2) { const p = L[i], q = L[Math.min(L.length - 1, i + 2)], K = Math.max(1, Math.ceil(Math.abs(h(p)[0] - h(p)[1]) / 0.3)); for (let j = 0; j < K; j++) { const x = (n, u) => [e(n)[0] + (e(n)[1] - e(n)[0]) * u, n], m = (j + 0.5) / K, y = (h(p)[0] + h(q)[0]) / 2 * (1 - m) + (h(p)[1] + h(q)[1]) / 2 * m - 0.03; this.block([x(p, j / K), x(p, (j + 1) / K), x(q, (j + 1) / K), x(q, j / K)], y - 1, y); } }
      const mid = (n) => { const i = Math.max(0, Math.min(L.length - 2, Math.floor((n - L[0]) / 6))), u = Math.max(0, Math.min(1, (n - L[i]) / 6)), c = (k) => (e(L[k])[0] + e(L[k])[1]) / 2, v = (k) => (h(L[k])[0] + h(L[k])[1]) / 2; return [c(i) + (c(i + 1) - c(i)) * u, v(i) + (v(i + 1) - v(i)) * u]; };
      // its roof, where the railway has put none: two wings on a row of posts
      if (own[0] && own[1]) for (let i = 0; i + 1 < L.length; i++) {
        const p = L[i], q = L[i + 1], [x0, y0] = mid(p), [x1, y1] = mid(q), w = Math.min(4.4, (e(p)[1] - e(p)[0]) / 2 - 0.2), s = sAt(x0); if (q > at(s, O)[1] - 16 && p < at(s, -HALF)[1] + 1) continue; // (not under the hall, nor through its stair)
        for (const g of [-1, 1]) for (const [dy, up] of [[3.25, -1], [3.4, 1]]) B.poly(79, up > 0 ? C.roof : C.white, [[x0, y0 + dy, -p], [x1, y1 + dy, -q], [x1 + g * w, y1 + dy + 0.4, -q], [x0 + g * w, y0 + dy + 0.4, -p]], [0, up, 0]);
        if (i % 2 === 0) { B.box(79, C.tealDk, [x0, y0, -p], [1, 0], 0.14, 0.14, 3.3); this.block([[x0 - 0.14, p - 0.14], [x0 + 0.14, p - 0.14], [x0 + 0.14, p + 0.14], [x0 - 0.14, p + 0.14]], y0, y0 + 3.3); B.box(96, C.cool, [(x0 + x1) / 2, (y0 + y1) / 2 + 3.15, -(p + q) / 2], [0, 1], 1.2, 0.08, 0.07, { bottom: true }); }
      }
      // the stair: straight on south out of the hall, down the middle of it
      let s = sAt(mid(20)[0], O); for (let k = 0; k < 6; k++) s = sAt(mid(at(s, O)[1])[0], O); const [e0, n0] = at(s, O + 0.3), F = floorY(s), nz = n0 - 16; let drop = F - mid(n0 - 10)[1], run = 0; for (let k = 0; k < 5; k++) { run = Math.ceil(drop / RISE) * TREAD; drop = F - mid(n0 - run)[1]; }
      const c1 = mid(nz)[0] - mid(n0)[0], l = Math.hypot(c1, nz - n0), u = [c1 / l, (nz - n0) / l]; if (n0 - run < L[0] + 3) continue;
      this.flight([e0, n0], u, STAIR, F, mid(n0 - run)[1]); open.push(s); this.stairs.push({ e: e0, n: n0, u, run, top: F, foot: mid(n0 - run)[1], s });
      // where it starts: its platforms over the way down
      const d = along(s), [x, y] = at(s, O - 0.35), r = 8 + ISLES.indexOf(I); this.box(s - 2.1, s + 2.1, O - 0.3, O + 0.1, F + 2.75, F + 3.65, 79, C.dark); this.sign(r, x, y, F + 3.2, 4.1, [-d[1], -d[0]]);
    }
    // the hall's south wall: open at each of them, shops between
    open.sort((a, b) => a - b); let s = HALL.from; const y = floorY;
    for (const q of [...open, HALL.to + STAIR + 0.2]) {
      const a = s, b = Math.min(HALL.to, q - STAIR - 0.2); if (b > a + 0.2) {
        this.run(a, b, O + 0.15, y, 0, HEAD + 1.3, 98, C.white, { t: 0.3 }); for (let c = a + 0.3; c < b - 1; c += 3) { const e = Math.min(b - 0.3, c + 2.7), g = along(c); for (const [h0, h1, k, m] of [[1.2, 5.2, 81, C.glass], [-THICK, 0.5, 79, C.teal]]) B.poly(k, m, [this.p(c, O + 0.33, y(c) + h0, c, h0), this.p(e, O + 0.33, y(e) + h0, e, h0), this.p(e, O + 0.33, y(e) + h1, e, h1), this.p(c, O + 0.33, y(c) + h1, c, h1)], [g[1], 0, g[0]]); } const wide = b - a; if (wide > 5) for (let k = 0, n = Math.floor((wide - 1) / 5); k < n; k++) { const c = a + (wide / n) * (k + 0.5), F = y(c), d = along(c), col = [C.green, 0xc8402f, C.teal, 0xd8912a, 0x3b4f8c][(k + Math.round(a)) % 5];
          this.box(c - 2.1, c + 2.1, O - 0.45, O, F, F + 0.9, 79, C.brown); this.box(c - 2.1, c + 2.1, O - 0.3, O, F + 0.9, F + 2.5, 96, C.lamp); this.box(c - 2.2, c + 2.2, O - 0.7, O, F + 2.5, F + 3.2, 79, col); this.block([at(c - 2.1, O - 0.5), at(c + 2.1, O - 0.5), at(c + 2.1, O), at(c - 2.1, O)], F, F + 2.5);
          for (let j = 0; j < 9; j++) for (let r = 0; r < 3; r++) { const z = c - 1.75 + j * 0.43; this.box(z - 0.13, z + 0.13, O - 0.42, O - 0.31, F + 1.0 + r * 0.48, F + 1.0 + r * 0.48 + 0.18 + 0.14 * hash(j + k * 9, r + a), 79, [0xd24b3c, 0xe8b53a, 0x4f9d58, 0x3c6fb0, 0xefe6d4, 0x8a4b2f][Math.floor(hash(j * 3 + k, r + a) * 6)]); }
          B.poly(105, 0xffffff, [[...this.p(c - 1.9, O - 0.02, F + 3.7).slice(0, 3), 0, 0], [...this.p(c + 1.9, O - 0.02, F + 3.7).slice(0, 3), 1, 0], [...this.p(c + 1.9, O - 0.02, F + 5.7).slice(0, 3), 1, 1], [...this.p(c - 1.9, O - 0.02, F + 5.7).slice(0, 3), 0, 1]], [-d[1], 0, -d[0]], ((k * 29 + Math.round(a) * 7) % 101) / 101); }
      }
      if (q < HALL.to) this.run(q - STAIR - 0.2, q + STAIR + 0.2, O + 0.15, y, 2.75, HEAD + 1.3, 98, C.white, { t: 0.3 }); s = q + STAIR + 0.2;
    }
  }
  // steps from a (east, north) at y0 on along u, down to y1, hw to either side; walls and a roof over them unless bare
  flight(a, u, hw, y0, y1, { bare = false, col = C.steel, side = C.white, rails = true } = {}) {
    const B = this.B, n = Math.max(1, Math.round((y0 - y1) / RISE)), r = (y0 - y1) / n, v = [u[1], -u[0]], p = (d, o) => [a[0] + u[0] * d + v[0] * o, a[1] + u[1] * d + v[1] * o], P = (d, o, y) => { const [e, q] = p(d, o); return [e, y, -q, d, y]; }, L = n * TREAD;
    B.poly(79, col, [P(-0.6, -hw, y0), P(0, -hw, y0), P(0, hw, y0), P(-0.6, hw, y0)], [0, 1, 0]); this.block([p(-0.7, -hw), p(0, -hw), p(0, hw), p(-0.7, hw)], y0 - THICK, y0);
    for (let i = 0; i < n; i++) { const d = i * TREAD, y = y0 - (i + 1) * r; B.poly(79, side === C.tan2 ? C.tan : 0x8f9294, [P(d, -hw, y), P(d, hw, y), P(d, hw, y + r), P(d, -hw, y + r)], [u[0], 0, -u[1]]); B.poly(79, col, [P(d, -hw, y), P(d + TREAD, -hw, y), P(d + TREAD, hw, y), P(d, hw, y)], [0, 1, 0]); B.poly(79, C.yellow, [P(d + 0.22, -hw, y + 0.004), P(d + TREAD, -hw, y + 0.004), P(d + TREAD, hw, y + 0.004), P(d + 0.22, hw, y + 0.004)], [0, 1, 0]); }
    for (let i = 0; i < n; i += 2) { const k = Math.min(2, n - i), d = i * TREAD, y = y0 - (i + 1) * r; this.block([p(d, -hw), p(d + k * TREAD, -hw), p(d + k * TREAD, hw), p(d, hw)], y - 0.7, y); }
    B.poly(79, C.conc, [P(0, -hw, y0 - 0.5), P(L, -hw, y1 - 0.5), P(L, hw, y1 - 0.5), P(0, hw, y0 - 0.5)], [0, -1, 0]);
    const H = bare ? 1.05 : 2.75; for (const g of [-1, 1]) for (const [o, s] of [[g * hw, -g], [g * (hw + 0.14), g]]) { const out = [v[0] * s, 0, -v[1] * s]; B.poly(79, side, [P(0, o, y0 - 0.6), P(L, o, y1 - 0.6), P(L, o, y1 + 1.0), P(0, o, y0 + 1.0)], out); if (!bare) B.poly(81, C.glass, [P(0, o, y0 + 1), P(L, o, y1 + 1), P(L, o, y1 + H), P(0, o, y0 + H)], out); }
    if (rails) for (const g of [-1, 1]) { B.tube(79, C.silver, P(0, g * (hw - 0.12), y0 + 0.9).slice(0, 3), P(L, g * (hw - 0.12), y1 + 0.9).slice(0, 3), 0.035, 6); for (let d = 0; d < L - 0.01; d += 2.4) { const e = Math.min(L, d + 2.4), y = y0 - (y0 - y1) * (d / L), q = y0 - (y0 - y1) * (e / L); this.block([p(d, g * hw), p(e, g * hw), p(e, g * (hw + 0.14)), p(d, g * (hw + 0.14))], q - 0.6, y + H); } }
    if (!bare) { for (const [dy, up, c] of [[H, -1, C.white], [H + 0.15, 1, C.roof]]) B.poly(79, c, [P(-0.1, -hw - 0.25, y0 + dy), P(L + 0.6, -hw - 0.25, y1 + dy), P(L + 0.6, hw + 0.25, y1 + dy), P(-0.1, hw + 0.25, y0 + dy)], [0, up, 0]); for (let d = 2; d < L; d += 4) B.box(96, C.cool, [...P(d, 0, y0 - (y0 - y1) * (d / L) + H - 0.14).slice(0, 3)], [v[0], -v[1]], 0.9, 0.08, 0.07, { bottom: true }); }
    return p(L, 0);
  }

  // ---- the Takanawa side
  west() {
    const B = this.B, N = -46, S = 13, D = 30, G = 13.2, F = WEST, top = F + 9.4, gap = 7.6, FX = -97.4, NC = 30.1;
    // (its front runs along the street, which the way through does not: for that part s is metres in from the front, o south of the door.
    // The kerb is 4 m before it: the canopy ends there)
    const fat = (s, o) => [FX + s, NC - o], fp = (s, o, y, u = 0, v = 0) => [FX + s, y, o - NC, u, v], fbox = (s0, s1, o0, o1, y0, y1, k, c, opt) => this.cube(FX + s0, FX + s1, NC - o1, NC - o0, y0, y1, k, c, opt), side = (o) => at(sAt(FX + 0.4, o), o);
    // inside: the way through it, lit, and the shops on either side
    const back = -72.5, nT = NC - N, nB = NC - S, A = side(-gap), Z = at(D, -gap), a = side(gap), z = at(D, gap);
    this.prism([[FX + 0.4, nT], A, Z, [back, nT]], G, top, 98, C.white, C.roof); this.prism([a, [FX + 0.4, nB], [back, nB], z], G, top, 98, C.white, C.roof); this.prism([A, a, z, Z], F + 4.1, top, 98, C.white, C.roof);
    for (const g of [-1, 1]) for (let s = 7; s < D - 3; s += 5) { const o = g * gap, q = (a, h) => this.p(s + a, o - g * 0.06, F + h); B.poly(105, 0xffffff, [[...q(g > 0 ? 0 : 3.6, 0.7).slice(0, 3), 0, 0], [...q(g > 0 ? 3.6 : 0, 0.7).slice(0, 3), 1, 0], [...q(g > 0 ? 3.6 : 0, 2.9).slice(0, 3), 1, 1], [...q(g > 0 ? 0 : 3.6, 2.9).slice(0, 3), 0, 1]], [-along(s)[1] * g, 0, -along(s)[0] * g], ((s * 13 + (g > 0 ? 50 : 0)) % 101) / 101); }
    for (let s = 6; s < D; s += 4) for (const o of [-4, 0, 4]) this.box(s, s + 2, o - 0.12, o + 0.12, F + 4.0, F + 4.1, 96, C.lamp);
    // from there on under the Keikyu line's viaduct: walls, and no roof but its own
    for (const g of [-1, 1]) this.run(D, HALL.from - 2, g * (HALF - 0.1), floorY, 0, 1.3, 98, C.white);
    // the front: pillars, dark glass between them, over it the canopy and a row of square windows
    const front = [-1, 0, 0];
    for (let o = N; o < S - 0.1; o += 4.9) { const e = Math.min(S, o + 4.9), way = o + 0.5 < gap && e - 0.5 > -gap; fbox(-0.1, 0.45, o - 0.35, o + 0.35, G, F + 4.1, 79, C.white, { solid: !way || Math.abs(o) > gap }); if (!way) { const lit = hash(Math.round(o), 3) > 0.4, q = (a, h) => fp(0.36, a, h); B.poly(lit ? 96 : 81, lit ? 0xffe2b0 : C.smoke, [q(o + 0.35, F), q(e - 0.35, F), q(e - 0.35, F + 3), q(o + 0.35, F + 3)], front); B.poly(79, [C.green, 0xb33a2e, C.tealDk][Math.abs(Math.round(o)) % 3], [fp(0.3, o + 0.35, F + 3), fp(0.3, e - 0.35, F + 3), fp(0.3, e - 0.35, F + 3.9), fp(0.3, o + 0.35, F + 3.9)], front); for (let k = 1; k < 4; k++) { const a = o + 0.35 + (k * (e - o - 0.7)) / 4; fbox(0.3, 0.38, a - 0.04, a + 0.04, F, F + 3, 79, C.dark); } } }
    for (let o = N + 1.2, i = 0; o < S - 2.6; o += 3.3, i++) { const w = i % 3 === 1 ? 2.3 : 1.7; for (const [x, c, k, m] of [[0.34, 0xc9c5b8, 79, 0.12], [0.3, C.smoke, 81, 0]]) B.poly(k, c, [fp(x, o - m, F + 6.3 - m), fp(x, o + w + m, F + 6.3 - m), fp(x, o + w + m, F + 8.0 + m), fp(x, o - m, F + 8.0 + m)], front); fbox(0.26, 0.32, o + w / 2 - 0.03, o + w / 2 + 0.03, F + 6.3, F + 8, 79, C.dark); }
    fbox(-3.8, 0.4, N - 0.5, S + 0.5, F + 4.15, F + 4.45, 79, C.white); fbox(-4.0, -3.8, N - 0.5, S + 0.5, F + 4.0, F + 4.85, 79, C.teal); fbox(-4.0, 0.4, N - 0.7, N - 0.5, F + 4.0, F + 4.85, 79, C.teal); fbox(-3.9, 0.4, N - 0.5, S + 0.5, F + 4.45, F + 4.8, 79, C.teal);
    for (let o = N + 2; o < S; o += 4.9) fbox(-2.9, -0.9, o, o + 0.2, F + 4.06, F + 4.15, 96, C.lamp);
    const d = [1, 0]; fbox(0.1, 0.5, N - 0.2, S + 0.2, top, top + 0.4, 79, C.wall);
    { const [e, n] = fat(-3.95, 0); this.sign(1, e - d[0] * 0.1, n - d[1] * 0.1, F + 3.55, 7.2, [-d[0], d[1]]); fbox(-3.95, -3.85, -3.7, 3.7, F + 3.1, F + 4.0, 79, C.dark); }
    // the letters on the roof, on their frame
    { const [e, n] = fat(1.4, -12), y = top + 1.9; this.faces.push({ row: 0, e, n, y, w: 15, x: -d[0], z: d[1], clear: true }, { row: 0, e, n, y, w: 15, x: d[0], z: -d[1], clear: true }); for (let o = -19; o <= -5; o += 2) fbox(1.55, 1.65, o - 0.05, o + 0.05, top, top + 2.6, 79, C.steel); for (const h of [0.7, 2.4]) fbox(1.55, 1.63, -19.4, -4.6, top + h, top + h + 0.08, 79, C.steel); }
    // (units on the roof)
    for (const [s, o, w] of [[9, -38, 3], [14, -30, 2], [20, -20, 3.4], [12, 4, 2.4], [22, -40, 2]]) fbox(s, s + w, o, o + w * 1.4, top + 0.3, top + 2, 75, C.wall);

    // THE KEIKYU LINE'S: arches of black steel over the street, and the big screen
    const E0 = -96.4, E1 = -81, n1 = 13, n0 = -46, K = 6, w = (n1 - n0) / K, Y = F + 9, out = [-1, 0, 0];
    this.cube(E0 + 0.5, E1, n0, n1, G, Y, 106, C.dark, { solid: true, top: 79, topCol: C.roof }); this.cube(E0 - 2.7, E0 + 0.5, n0, n1, F + 3.7, F + 4.0, 79, C.dark);
    for (let k = 0; k < K; k++) {
      const a = n0 + k * w, b = a + w, m = (a + b) / 2, r = w / 2 - 0.5, y = F + 4.4, q = (n, h, x = 0.44) => [E0 + x, h, -n, n, h], M = 12, pt = (i, R) => [m + Math.cos((i / M) * Math.PI) * R, y + Math.sin((i / M) * Math.PI) * R];
      B.poly(hash(k, 5) > 0.5 ? 96 : 81, hash(k, 5) > 0.5 ? 0xffe7bd : C.smoke, [q(a + 0.5, F), q(b - 0.5, F), q(b - 0.5, F + 3.1), q(a + 0.5, F + 3.1)], out); B.poly(79, 0x1f4f9c, [q(a + 0.3, F + 3.1, 0.4), q(b - 0.3, F + 3.1, 0.4), q(b - 0.3, F + 3.7, 0.4), q(a + 0.3, F + 3.7, 0.4)], out);
      for (let i = 0; i < M; i++) { const [p0, h0] = pt(i, r), [p1, h1] = pt(i + 1, r); B.poly(81, 0x6f8c92, [q(m, y), q(p0, h0), q(p1, h1)], out); B.tube(79, 0x15181b, [E0 + 0.3, h0, -p0], [E0 + 0.3, h1, -p1], 0.14, 6); const [c0, g0] = pt(i, r * 0.55), [c1, g1] = pt(i + 1, r * 0.55); B.tube(79, 0x15181b, [E0 + 0.34, g0, -c0], [E0 + 0.34, g1, -c1], 0.06, 5); if (i % 2 === 0) B.tube(79, 0x15181b, [E0 + 0.34, y, -m], [E0 + 0.34, h0, -p0], 0.06, 5); }
      this.cube(E0 + 0.1, E0 + 0.6, a - 0.22, a + 0.22, G, Y, 79, 0x15181b);
    }
    { const y = Y + 1.2, n = -12, W = 11, H = 9.5; this.cube(E0 + 0.6, E0 + 1.6, n - W - 0.4, n + W + 0.4, y - 0.4, y + H + 0.4, 79, C.dark); for (const a of [-8, 0, 8]) this.cube(E0 + 1.6, E0 + 4.6, n + a - 0.15, n + a + 0.15, Y, y + H * 0.7, 79, C.steel); B.poly(105, 0xffffff, [[E0 + 0.55, y, -(n + W), 0, 0], [E0 + 0.55, y, -(n - W), 1, 0], [E0 + 0.55, y + H, -(n - W), 1, 1], [E0 + 0.55, y + H, -(n + W), 0, 1]], out, 0.37); }
    this.sign(5, E0 - 2.76, 6, F + 3.3, 6.5, [-1, 0]); this.cube(E0 - 2.72, E0 - 2.6, 2.6, 9.4, F + 2.85, F + 3.75, 79, C.dark);
  }

  // ---- the Konan side
  east() {
    const B = this.B, { from, to } = EAST, F = floorY(from), G = 1.2, up = this.ground(...TOWER.at) + TOWER.up + 0.6;
    // the podium under the tower, to either side of the passage and over it: its plan is the building's own
    const prism = (...a) => this.prism(...a);
    const nw = at(from, -HALF), ne = at(to, -HALF), sw = at(from, HALF), se = at(to, HALF), north = [nw, ne, [203.2, 98], [175.8, 100.2]], south = [[168, 10], [195.2, 8], se, sw], mid = [sw, se, ne, nw];
    for (const P of [north, south]) { prism(P, G, F + 5.2, 98, C.stone); prism(P, F + 5.2, up, 98, C.stone); } prism(mid, F + 5.2, up, 98, C.stone);
    // bands of glass round it, and its name over the way in
    for (const P of [north, south]) for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = [t[1], -t[0]]; for (const [y0, y1, lit] of [[F + 1, F + 4.3, 1], [F + 6.6, F + 8.6, 0], [3.4, 7.6, 1]]) for (let d = 1.2; d < L - 3.4; d += 3.4) { const q = (s, y, x = 0.06) => [a[0] + t[0] * s + o[0] * x, y, -(a[1] + t[1] * s + o[1] * x), s, y]; B.poly(lit && hash(d, y0 + i) > 0.55 ? 96 : 81, lit && hash(d, y0 + i) > 0.55 ? 0xffe9c8 : C.smoke, [q(d, y0), q(d + 3, y0), q(d + 3, y1), q(d, y1)], [o[0], 0, -o[1]]); } }
    for (let s = from + 2; s < to; s += 4) for (const o of [-5, 0, 5]) this.box(s, s + 2, o - 0.14, o + 0.14, F + 5.1, F + 5.2, 96, C.lamp);
    for (let s = HALL.to + 4; s < from; s += 3) for (const o of [-5, 5]) this.box(s, s + 1.6, o - 0.14, o + 0.14, F + 5.1, F + 5.2, 96, C.lamp);
    // (between the vault and the podium: a low roof, walls of glass)
    this.box(HALL.to + 3.6, from + 0.2, -HALF - 0.3, HALF + 0.3, F + 5.2, F + 5.7, 79, C.roof); for (const g of [-1, 1]) { this.run(HALL.to, from, g * (HALF + 0.05), floorY, 0, 1, 98, C.white); this.run(HALL.to, from, g * (HALF + 0.05), floorY, 1, 5.3, 81, C.glass); }
    const d = along(to); { const [e, n] = at(to + 0.15, 0); this.box(to, to + 0.12, -6.4, 6.4, F + 4.3, F + 5.5, 79, C.dark); this.sign(2, e, n, F + 4.9, 9.6, [d[0], -d[1]]); this.sign(6, ...at(to + 0.14, 0), F + 8, 15, [d[0], -d[1]]); this.sign(7, ...at(from - 0.1, 0), F + 4.75, 7, [-d[0], d[1]]); this.box(from - 0.05, from + 0.05, -3.8, 3.8, F + 4.3, F + 5.2, 79, C.dark); }
    // THE DECK, its railing, the two round towers, the steps
    const H = DECK.half, X = DECK.to, g0 = this.ground(...at(X + 20, 0)), half = (F + g0) / 2 + 0.2, rail = (pts) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], A = at(...a), Z = at(...b), L = Math.hypot(Z[0] - A[0], Z[1] - A[1]), t = [(Z[0] - A[0]) / L, (Z[1] - A[1]) / L], o = [t[1] * 0.06, -t[0] * 0.06]; B.box(81, C.glass, [(A[0] + Z[0]) / 2, F + 0.1, -(A[1] + Z[1]) / 2], [t[0], -t[1]], L / 2, 0.03, 0.9); B.box(79, C.white, [(A[0] + Z[0]) / 2, F + 1.0, -(A[1] + Z[1]) / 2], [t[0], -t[1]], L / 2, 0.05, 0.09); for (let s = 0; s <= L; s += 2) B.box(79, C.white, [A[0] + t[0] * s, F, -(A[1] + t[1] * s)], [1, 0], 0.04, 0.04, 1); this.block([[A[0] - o[0], A[1] - o[1]], [Z[0] - o[0], Z[1] - o[1]], [Z[0] + o[0], Z[1] + o[1]], [A[0] + o[0], A[1] + o[1]]], F - 0.3, F + 1.1); } };
    rail([[to + 0.1, -H + 0.1], [X - 0.1, -H + 0.1], [X - 0.1, -17]]); rail([[X - 0.1, 17], [X - 0.1, H - 0.1], [to + 0.1, H - 0.1]]);
    for (const g of [-1, 1]) { const [e, n] = at(X - 2.5, g * 14.2), r = 3.6; B.tube(103, C.tan2, [e, g0 - 1, -n], [e, F + 4.2, -n], r, 28); B.tube(90, C.silver, [e, F + 4.2, -n], [e, F + 7.6, -n], r + 0.12, 28); B.poly(79, C.silver, Array.from({ length: 28 }, (_, i) => [e + Math.cos((i / 28) * Math.PI * 2) * (r + 0.12), F + 7.6, -n + Math.sin((i / 28) * Math.PI * 2) * (r + 0.12)]), [0, 1, 0]); this.block(Array.from({ length: 12 }, (_, i) => [e + Math.cos((i / 12) * Math.PI * 2) * r, n + Math.sin((i / 12) * Math.PI * 2) * r]), g0 - 1, F + 7.6); }
    const u = along(X), st = { bare: true, col: C.tan2, side: C.tan2 }; this.ways = [];
    for (const g of [-1, 1]) { const a = at(X, g * 7.6), foot = this.flight(a, u, 2.9, F, half, st), rest = [foot[0] + u[0] * 2.4, foot[1] + u[1] * 2.4], v = [u[1], -u[0]], sq = [[foot, -3.04], [rest, -3.04], [rest, 3.04], [foot, 3.04]].map(([p, o]) => [p[0] + v[0] * o, p[1] + v[1] * o]); B.poly(103, C.tan2, sq.map(([e, n]) => [e, half, -n, e, n]), [0, 1, 0]); this.block(sq, half - 0.6, half); for (const k of [-1, 1]) B.box(79, C.tan2, [(foot[0] + rest[0]) / 2 + v[0] * k * 2.97, g0 - 1, -((foot[1] + rest[1]) / 2 + v[1] * k * 2.97)], [u[0], -u[1]], 1.2, 0.07, half + 2.05 - g0); const end = this.flight(rest, u, 2.9, half, this.ground(...[rest[0] + u[0] * 8, rest[1] + u[1] * 8]) + 0.05, st); this.ways.push({ top: a, foot: end }); }
    // the escalators between them, in their glass house: you walk them, as the other steps
    for (const o of [-1.7, 1.7]) this.flight(at(X, o), u, 0.75, F, g0 + 0.05, { bare: true, col: 0x3c4146, side: C.silver });
    const run = (F - g0) / RISE * TREAD, P = (s, o, y) => this.p(X + s, o, y, s, y); for (const g of [-1, 1]) for (const k of [g, -g]) B.poly(81, C.glass, [P(0, g * 3.4, F - 0.4), P(run, g * 3.4, g0), P(run, g * 3.4, g0 + 4), P(0, g * 3.4, F + 4)], [u[1] * k, 0, u[0] * k]);
    for (const [y, q, c] of [[4, -1, C.glass], [4.12, 1, C.silver]]) B.poly(q > 0 ? 90 : 81, c, [P(-2, -3.6, F + y), P(run + 1.2, -3.6, g0 + y), P(run + 1.2, 3.6, g0 + y), P(-2, 3.6, F + y)], [0, q, 0]);
    for (let s = 0; s <= run + 0.1; s += run / 6) for (const g of [-1, 1]) { const b = F + (g0 - F) * (s / run); this.box(X + s - 0.08, X + s + 0.08, g * 3.5 - 0.08, g * 3.5 + 0.08, b - 0.5, b + 4.1, 79, C.silver); }
    this.box(X + run + 0.6, X + run + 1.2, -4.2, 4.2, g0 + 3.0, g0 + 4.5, 98, C.silver); for (const g of [-1, 1]) this.box(X + run + 0.5, X + run + 1.3, g * 3.9 - 0.3, g * 3.9 + 0.3, g0 - 0.5, g0 + 3, 98, C.silver, { solid: true }); this.sign(2, ...at(X + run + 1.24, 0), g0 + 3.75, 6.4, [u[0], -u[1]]);
    // the square below: bus shelters, and trees in round stone beds with a seat's edge
    for (const [s, o] of [[X + 24, -27], [X + 24, -40], [X + 24, 27]]) { const [e, n] = at(s, o), g = this.ground(e, n); this.box(s - 1.1, s + 1.1, o - 4.5, o + 4.5, g + 2.7, g + 2.85, 81, C.glass); this.box(s - 1.15, s - 1.05, o - 4.4, o + 4.4, g + 0.5, g + 2.3, 81, C.glass); for (const k of [-4.2, 0, 4.2]) this.box(s - 1.15, s - 1.05, o + k - 0.05, o + k + 0.05, g - 0.3, g + 2.8, 79, C.silver, { solid: true }); this.box(s - 0.8, s - 0.4, o - 3, o + 3, g + 0.42, g + 0.5, 79, C.tan, { solid: true }); this.box(s - 1.1, s + 1.1, o + 4.44, o + 4.52, g + 0.5, g + 2.3, 105, 0xffffff); }
    for (const [s, o] of [[X + 9, -21], [X + 17, -21], [X + 9, 21], [X + 17, 21], [X + 34, -12], [X + 34, 12]]) { const [e, n] = at(s, o), g = this.ground(e, n); if (this.T.near(e, n) < 8) continue; B.tube(103, C.stone, [e, g - 0.4, -n], [e, g + 0.45, -n], 1.3, 20); B.poly(79, 0x5a4a3a, Array.from({ length: 20 }, (_, i) => [e + Math.cos((i / 20) * Math.PI * 2) * 1.3, g + 0.45, -n + Math.sin((i / 20) * Math.PI * 2) * 1.3]), [0, 1, 0]); this.block(Array.from({ length: 8 }, (_, i) => [e + Math.cos((i / 8) * Math.PI * 2) * 1.2, n + Math.sin((i / 8) * Math.PI * 2) * 1.2]), g - 0.4, g + 0.45); this.trees.push([e, -n, g + 0.42]); }
    // the canopy over the doors
    this.box(to, to + 7, -11, 11, F + 5.9, F + 6.15, 81, C.glass); for (const o of [-10, -3.4, 3.4, 10]) { this.box(to, to + 7, o - 0.1, o + 0.1, F + 5.7, F + 5.95, 79, C.silver); const [e, n] = at(to + 6.4, o); B.tube(79, C.silver, [e, F, -n], [e, F + 5.8, -n], 0.18, 10); this.block([[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], F, F + 5.8); }
  }

  // ---- the machines along the wall: their bodies and fronts (what they sell: data/vending.js)
  machines() {
    for (const [s, side, kind] of MACHINES) {
      const o = side < 0 ? -HALF + 0.45 : HALL.o - 0.5, F = floorY(s), d = along(s), snack = kind === 'snacks', g = side < 0 ? 1 : -1, f = o + g * 0.38; this.box(s - 0.5, s + 0.5, o - 0.36, o + 0.36, F, F + 1.86, 79, snack ? 0xd9412f : hash(s, 1) > 0.5 ? 0xf2f3f0 : 0x1f5fb0, { solid: true }); const q = (a, h, z = 0) => this.p(s + a, f + g * z, F + h), out = [d[1] * g, 0, d[0] * g];
      this.B.poly(96, 0xe4eef5, [q(-0.43, 0.8), q(0.43, 0.8), q(0.43, 1.75), q(-0.43, 1.75)], out); this.B.poly(79, C.dark, [q(-0.32, 0.18), q(0.32, 0.18), q(0.32, 0.4), q(-0.32, 0.4)], out);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const a = -0.37 + c * 0.13, h = 0.86 + r * 0.3; this.B.poly(79, [0xc62f3a, 0x2f7fd0, 0x3f9a4c, 0xe0a52a, 0x5b3a24, 0xe8e6df][(r * 5 + c * 7 + Math.floor(s)) % 6], [q(a, h, 0.01), q(a + (snack ? 0.11 : 0.075), h, 0.01), q(a + (snack ? 0.11 : 0.075), h + (snack ? 0.15 : 0.2), 0.01), q(a, h + (snack ? 0.15 : 0.2), 0.01)], out); }
    }
  }
}

// ---- the signs: one picture for all of them, a row each
const ROWS = 18, RW = 1024, RH = 112, JP = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', EN = '"Segoe UI", "Helvetica Neue", sans-serif';
function signSheet() {
  const c = document.createElement('canvas'); c.width = RW; c.height = ROWS * RH; const g = c.getContext('2d'); g.textBaseline = 'middle';
  const row = (r, bg, f) => { g.save(); g.translate(0, r * RH); g.beginPath(); g.rect(0, 0, RW, RH); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, RW, RH); } f(); g.restore(); };
  const text = (t, x, y, size, col, w = 900, font = JP, align = 'left') => { g.font = `700 ${size}px ${font}`; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, y, w); };
  const arrow = (x, dir, col) => { g.save(); g.translate(x, RH / 2); g.rotate(dir); g.fillStyle = col; g.beginPath(); g.moveTo(0, -32); g.lineTo(28, 0); g.lineTo(10, 0); g.lineTo(10, 32); g.lineTo(-10, 32); g.lineTo(-10, 0); g.lineTo(-28, 0); g.fill(); g.restore(); };
  row(0, null, () => { text('品  川  駅', RW / 2, RH / 2 + 2, 104, '#6f7c84', 1000, JP, 'center'); });
  const way = (r, jp, en, a) => row(r, '#f5f4ee', () => { arrow(58, a, '#1b1d20'); text(jp, 120, 58, 66, '#1b1d20', 430); text(en, 580, 60, 40, '#1b1d20', 420, EN); });
  row(1, '#f5f4ee', () => { text('品川駅  高輪口', 30, 58, 62, '#1b1d20', 520); text('Shinagawa Sta.  Takanawa Gate', 570, 60, 32, '#1b1d20', 440, EN); });
  row(2, '#f5f4ee', () => { text('品川駅  港南口', 30, 58, 62, '#1b1d20', 520); text('Shinagawa Sta.  Konan Gate', 570, 60, 32, '#1b1d20', 440, EN); });
  row(3, '#17733a', () => { text('中央改札', 30, 58, 66, '#ffffff', 420); text('Central Gate  ·  JR Lines', 500, 60, 42, '#ffffff', 500, EN); });
  row(4, '#1b4aa5', () => { text('新幹線のりば', 30, 58, 62, '#ffffff', 460); text('Shinkansen Tracks 21–24', 530, 60, 42, '#ffffff', 480, EN); });
  row(5, '#1f4fa8', () => { text('京急線', 30, 58, 68, '#ffffff', 340); text('Keikyu Line', 420, 60, 52, '#ffffff', 560, EN); });
  row(6, null, () => { text('SHINAGAWA  EAST', RW / 2, RH / 2, 74, '#5b5348', 1000, EN, 'center'); });
  way(7, '港南口・新幹線', 'Konan Gate / Shinkansen', 0);
  ISLES.forEach((I, i) => row(8 + i, '#1c1f23', () => { I.no.split(' ').forEach((n, k) => { g.fillStyle = '#f5f4ee'; g.fillRect(16 + k * 92, 14, 82, 84); text(n, 57 + k * 92, 60, 62, '#1c1f23', 74, EN, 'center'); }); g.fillStyle = I.col; g.fillRect(214, 14, 22, 84); text(I.jp, 254, 40, 44, '#ffffff', 560); text(I.en, 254, 84, 30, '#d9dcdf', 560, EN); arrow(960, Math.PI, '#ffffff'); }));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const plates = (L, rect, h) => {
  const pos = [], uv = [], idx = []; for (const q of L) { const l = Math.hypot(q.x, q.z), r = [q.z / l, -q.x / l], [u0, v0, u1, v1] = rect(q), W = q.w / 2, H = h(q) / 2, k = pos.length / 3, e = q.e + (q.x / l) * 0.03, z = -q.n + (q.z / l) * 0.03; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(e + r[0] * a * W, q.y + b * H, z + r[1] * a * W); uv.push(a < 0 ? u0 : u1, b < 0 ? v0 : v1); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); return G;
};
// the boards over the gates and the clock: drawn again each minute
class Live {
  constructor() { this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 256; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.m = -1; }
  update(hour) {
    const m = Math.floor(hour * 60); if (m === this.m) return; this.m = m; const g = this.c.getContext('2d'), hm = (q) => `${Math.floor(q / 60) % 24}:${String(Math.floor(q) % 60).padStart(2, '0')}`; g.textBaseline = 'middle'; g.fillStyle = '#0c0f12'; g.fillRect(0, 0, 768, 256); g.textAlign = 'left';
    [['山手線', 'Tokyo / Ueno', '#80c241', 1, 3], ['京浜東北線', 'Yokohama', '#00b2e5', 5, 4], ['東海道線', 'Atami', '#f68b1e', 12, 9], ['横須賀線', 'Zushi', '#3d8fe0', 15, 11]].forEach(([jp, to, col, no, every], i) => { const y = 32 + i * 64; g.fillStyle = col; g.fillRect(12, y - 22, 12, 44); g.fillStyle = '#ffffff'; g.font = `700 38px ${JP}`; g.fillText(jp, 40, y, 210); g.fillStyle = '#ffb347'; g.font = `700 36px ${EN}`; g.fillText(hm(m + 1 + ((every * 7 - m) % every + every) % every), 275, y, 120); g.fillStyle = '#7fe08a'; g.fillText(to, 410, y, 240); g.fillStyle = '#ffffff'; g.fillText(String(no), 690, y, 60); });
    g.save(); g.translate(896, 128); g.fillStyle = '#f4f3ee'; g.fillRect(-128, -128, 256, 256); g.fillStyle = '#1b1d20'; for (let k = 0; k < 60; k++) { g.save(); g.rotate((k / 60) * Math.PI * 2); g.fillRect(k % 5 ? -1.5 : -4, -116, k % 5 ? 3 : 8, k % 5 ? 10 : 24); g.restore(); } for (const [a, l, w] of [[(m / 720) * Math.PI * 2, 62, 13], [(m / 60) * Math.PI * 2, 96, 8]]) { g.save(); g.rotate(a); g.fillRect(-w / 2, -l, w, l + 14); g.restore(); } g.restore(); this.tex.needsUpdate = true;
  }
}

// → { meshes, blocks, sum, … } for landmarks.js, or null while the railway isn't there yet, or is as it was (was: the last sum)
export function shinagawaStation(layer, mat, was) {
  const T = trackIndex(layer); if (!T || (was != null && Math.abs(T.sum - was) < 0.05)) return null;
  const K = new Builder(T), k = 111195; K.ground = (e, n) => layer.view.groundHeight(AT.lat + n / k, AT.lon + e / (k * Math.cos((AT.lat * Math.PI) / 180))) ?? 3;
  K.floor(); K.vault(); K.hall(); K.isles(); K.west(); K.east(); K.machines();
  const sheet = signSheet(), live = new Live(), meshes = [K.B.mesh(mat, 'shinagawa-station')], add = (G, tex, clear) => { const m = new THREE.Mesh(G, nightSign(new THREE.MeshBasicMaterial({ map: tex, transparent: !!clear, alphaTest: clear ? 0.3 : 0 }))); m.name = 'shinagawa-signs'; meshes.push(m); }, rect = (q) => [0, 1 - (q.row + 1) / ROWS, 1, 1 - q.row / ROWS], h = (q) => (q.w * RH) / RW;
  add(plates(K.faces.filter((q) => q.row !== 0 && q.row !== 6), rect, h), sheet); add(plates(K.faces.filter((q) => q.row === 0 || q.row === 6), rect, h), sheet, true);
  for (const q of K.live) q.w = 3.3; for (const q of K.clocks) { q.w = 1.3; q.clock = true; } add(plates([...K.live, ...K.clocks], (q) => (q.clock ? [0.75, 0, 1, 1] : [0, 0, 0.75, 1]), (q) => (q.clock ? 1.3 : 1.1)), live.tex);
  for (const m of meshes) m.frustumCulled = false;
  const plants = { TREES: K.trees.map(([x, z, y], i) => [x, y, z, 6.5 + 2 * hash(i, 4), 1, i % 3]), BEDS: [], PATCH: K.trees.flatMap(([x, z, y]) => [0, 2.1, 4.2].map((a) => [x + Math.cos(a) * 0.75, y, z + Math.sin(a) * 0.75])), SEATS: [] };
  return { meshes, plants, blocks: K.blocks, sum: T.sum, live, stairs: K.stairs, ways: K.ways, dispose() { sheet.dispose(); live.tex.dispose(); } };
}

// ---- those on their way through: along the passage either way, and through the gates to the platforms
export class Passers {
  constructor(life) { this.life = life; this.list = []; this.t = 0; }
  update(dt, it) {
    const L = this.life, view = L.view, P = view.walk?.active ? view.walk.pos : null, out = (this.out ||= []); out.length = 0; if (!P || !it?.g?.visible || !L.wardrobe) { this.list.length = 0; return out; }
    const O = it.g.position, e = P.x - O.x, n = -(P.z - O.z), here = e > -125 && e < 260 && n > -40 && n < 130 && P.y > 6; if (!here) { this.list.length = 0; return out; }
    dt = Math.min(dt, 0.1); this.t += dt; const s0 = sAt(Math.max(-101, Math.min(216, e))), want = Math.round((L.few ? 8 : 26) * Math.min(1.2, L.peopleK ?? 1)), cam = view.camera.position;
    if ((this.new = (this.new || 0) - dt) < 0 && this.list.length < want) {
      this.new = this.list.length < want * 0.7 ? 0 : 0.5; const full = this.list.length < want * 0.7, s = s0 + (full ? Math.random() * 110 - 55 : (Math.random() < 0.5 ? -1 : 1) * 56);
      if (s > 2 && s < DECK.to - 2) { const look = quietLook(randomLook(L.wardrobe)), dir = Math.random() < 0.5 ? 1 : -1, p = { look, scale: 0.95 + Math.random() * 0.1, pos: new THREE.Vector3(), phase: Math.random() * 6, yaw: 0, s, o: dir * (1 + Math.random() * 5), dir, speed: 1.1 + Math.random() * 0.5, carry: carry(look), held: 0 }; this.list.push(p); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.s += p.dir * p.speed * dt; if (Math.abs(p.s - s0) > 62 || p.s < 1 || p.s > DECK.to - 1) { this.list.splice(i, 1); continue; }
      const [x, y] = at(p.s, p.o), d = along(p.s); p.pos.set(O.x + x, O.y + floorY(p.s), O.z - y); p.yaw = Math.atan2(d[0] * p.dir, d[1] * p.dir); p.gait = p.speed / 1.35; p.pace = p.speed; p.phase += dt * p.speed * 4.3; momentOf(p, this.t, P); if (p.pos.distanceTo(cam) > 1.2) out.push(p);
    }
    return out;
  }
}
