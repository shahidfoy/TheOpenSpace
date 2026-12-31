import * as THREE from 'three';
import { resting } from '../liveMatrices.js';
import { StructMesh } from './structMesh.js';
import { evenOut } from './evenDeck.js';

// THE EXPRESSWAY, BUILT: Shuto Route 3 through Shibuya, over Route 246 past the station. The survey has its road
// surface and a plain solid; scripts/plateau/expressway.mjs cuts that line into cross-sections every 4 m, and here
// they are dressed as the thing itself: concrete barriers and a louvred sound wall, a steel edge beam, box girders
// with their cross frames, hammerhead piers down 246's central reserve, lane lines, lamps, gantries with signs, pipes
// and lights underneath. Three kinds of stretch, by the ground beside it: on girders (viaduct), on the hill between
// retaining walls (bank), below the street between trench walls (cut), and right under it in a tunnel (tube).
// The line runs on past the surveyed square at both ends, as far as the survey has its road: there it draws its own
// road surface, the terrain and the map's roads are cut away over the open cut (osmLayer.js, plateau.js), and the
// map's own expressway is eased up or down to meet it (meet).
// One mesh per 160 m so the shadow pass and the culling take only what is near.
const CUT = 40; // sections per mesh
const COL = {
  barrier: 0xc9c7bf, edge: 0x2f6d78, steel: 0x7fa3a6, steelD: 0x5d8389, slab: 0x9a9b98, wall: 0xb9b6ae, pier: 0xb4b2ab,
  louvre: 0xe4e2da, clear: 0x9fc6cc, post: 0x59626a, dark: 0x33363c, white: 0xf4f3ee, yellow: 0xf5b916, pipe: 0xd8d5cb,
  orange: 0xf07a35, galv: 0xaab2b6, phone: 0x1c8a55, lampW: 0xffe9c4, lampP: 0xff4f9a, lampC: 0x4fd8ff, kerb: 0xcfccc2,
};
const H_BAR = 1.05, T_BAR = 0.26, DEEP = 2.35, H_MED = 0.82;
// where its sound walls stand: [from, to (sections), side]
const SOUND = [[24, 58, 1], [66, 98, -1], [152, 188, -1], [232, 262, 1]];
const PHONES = [[88, -1], [176, 1], [274, -1], [338, 1]]; // (the emergency telephones: [section, side])

// THE SURVEY'S CROSS-SECTIONS, MADE A ROAD. They were read off its surface every 4 m, each on its own: the edges jogged by
// decimetres, the middle jumped 4 m sideways where the slip road's lane comes in, and for 200 m the median was missing. Its
// line, its widths and its heights are eased along it here, once, for all that go by them (the deck, its paint, its
// barriers, wheels, the terrain cut away for it). A section is [x, y, z, the way it runs x, z, left edge, right edge, median's
// two edges, ground, the street over it, ground left, ground right, how much of its half width is hatched verge, the side
// open to the other line (-1, 1; 0 none), the gap to the main line's edge (a slip road's)]
const gauss = (v, sig) => { // (past either end it goes on as it came, so the ends stay where they are)
  const n = v.length, R = Math.ceil(sig * 3), at = (i) => (i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]);
  return v.map((_, i) => { let s = 0, w = 0; for (let k = -R; k <= R; k++) { const g = Math.exp((-k * k) / (2 * sig * sig)); s += g * at(i + k); w += g; } return s / w; });
};
const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// its heights, one even line: as surveyed it fell at 1 in 8 into the cutting and went up and down between. It keeps 5 m over
// the streets it passes, lies on the ones it touches down on, goes under the street over its tunnel, and rises nowhere by
// more than half a metre (there are bridges over it)
export function evenLine(S) {
  const y = S.map((q) => q[1]), n = y.length, fix = new Uint8Array(n), edges = [];
  fix[0] = fix[n - 1] = 1;
  for (let i = 1; i < n; i++) edges.push([i - 1, i, Math.max(1, Math.hypot(S[i][0] - S[i - 1][0], S[i][2] - S[i - 1][2])), 46]);
  const low = S.map((q) => (q[9] > -900 ? (q[1] - q[9] > 5 ? q[9] + 5 : Math.min(q[1], q[9] + 0.3)) : -1e6)), high = S.map((q) => Math.min(q[1] + 0.5, q[10] > -900 ? Math.max(q[1], q[10] - 5.6) : 1e6));
  const run = evenOut({ y, fix, low, high, mass: y.map(() => 4), edges });
  let r; do r = run.next(); while (!r.done);
  return gauss(Array.from(r.value), 2.5);
}
const NOSE = 1.3; // m: the two roads' own barriers end where the gap between them has closed to this
export function tidy(xw) {
  if (!xw?.lines || xw.tidy) return xw;
  xw.tidy = true;
  const [main, ...slips] = xw.lines, way = (X, Z) => X.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(X.length - 1, i + 1), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  const S = main.s, n = S.length, mix = (a, b, t) => a + (b - a) * t;
  let X = S.map((q) => q[0]), Z = S.map((q) => q[2]), H = S.map((q) => (q[6] - q[5]) / 2), V = new Array(n).fill(0);
  { // where the slip road's lane lies on it (its middle shifts over): the main line's own lanes, by its median
    const A = 106, B = 150, T = way(gauss(X, 5), gauss(Z, 5)), m = S.map((q) => (q[7] + q[8]) / 2);
    if (n > B) for (let i = A + 1; i < B; i++) { const t = (i - A) / (B - A), o = m[i] - mix(m[A], m[B], t); X[i] -= T[i][1] * o; Z[i] += T[i][0] * o; H[i] = mix(H[A], H[B], t); }
  }
  { // where it is wider than its lanes: the rest is verge, hatched
    const A = 306, B = 364;
    if (n > B) for (let i = A; i <= B; i++) { const h = mix(H[A], H[B], ease((i - A) / (B - A))); if (H[i] > h + 0.3) { V[i] = H[i] - h; H[i] = h; } }
  }
  X = gauss(X, 3.5); Z = gauss(Z, 3.5); H = gauss(H, 5); V = gauss(V, 3).map((v) => (v < 0.15 ? 0 : v));
  const Y = evenLine(S), T = way(X, Z);
  S.forEach((q, i) => { q[16] = q[1]; q[0] = X[i]; q[1] = Y[i]; q[2] = Z[i]; q[3] = T[i][0]; q[4] = T[i][1]; q[5] = -H[i] - V[i]; q[6] = H[i] + V[i]; q[7] = -0.3; q[8] = 0.3; q[13] = V[i]; q[14] = 0; q[15] = 0; });
  // A SLIP ROAD comes up beside it, its lane runs on along the main line's own for 60 m and narrows away over 40 more
  for (const L of slips) {
    const K = L.s, near = (x, z) => { let k = 0, bd = 1e9; S.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[2] - z) ** 2; if (d < bd) { bd = d; k = i; } }); const q = S[k]; return [k, (x - q[0]) * -q[4] + (z - q[2]) * q[3]]; };
    const last = K[K.length - 1], [k0, o0] = near(last[0], last[2]), sd = (L.side = Math.sign(o0)), RUN = L.run || 17, IN = Math.min(9, RUN), N = RUN + 11;
    K.forEach((q) => { const h = Math.max(2.3, (q[6] - q[5]) / 2); q[5] = -h; q[6] = h; });
    if (S[k0 + N] && Math.abs(o0) < 22 && last[3] * S[k0][3] + last[4] * S[k0][4] > 0.9) {
      const h0 = last[6];
      for (let j = 1; j <= N; j++) {
        const q = S[k0 + j], h = j <= RUN ? mix(h0, 1.95, ease(j / IN)) : Math.max(0.06, 1.95 * (1 - ease((j - RUN) / (N - RUN)))), to = q[6] - q[13] + h, o = sd * (to + (Math.abs(o0) - (S[k0][6] - S[k0][13]) - h0) * (1 - ease(j / IN)));
        K.push([q[0] - q[4] * o, mix(last[1], q[1], ease(j / 6)), q[2] + q[3] * o, q[3], q[4], -h, h, 0, 0, -999, -999, q[11], q[12]]);
      }
    }
    const fit = (k, sig) => { const v = gauss(K.map((q) => q[k]), sig), a = K.length - N + IN; K.forEach((q, i) => { q[k] = mix(v[i], q[k], ease((i - a + 4) / 4)); }); }; // (not where it lies against the main line's edge)
    fit(0, 2); fit(2, 2); fit(1, 2);
    const t = way(K.map((q) => q[0]), K.map((q) => q[2]));
    let open = false;
    K.forEach((q, i) => {
      q[3] = t[i][0]; q[4] = t[i][1];
      const [k, o] = near(q[0], q[2]), gap = Math.abs(o) - q[6] - (S[k][6] - S[k][13]);
      if (gap < NOSE && k >= k0 - 20) open = true;
      q[13] = 0; q[14] = open ? -sd : 0; q[15] = gap;
      if (open && i < K.length - 1) { S[k][14] = sd; S[k][15] = Math.max(S[k][15], gap); }
    });
    const J = S.map((q, i) => (q[14] === sd ? i : -1)).filter((i) => i >= 0); for (let i = J[0]; i < J[J.length - 1]; i++) { if (!S[i][14]) S[i][15] = S[i - 1][15]; S[i][14] = sd; }
  }
  return xw;
}

export class Expressway {
  // data: expressway.json; ground(x, z): the zone's ground there; mats: { struct, mark }
  constructor(data, ground, mats, quality = 'high', half = 700) {
    this.half = half; // (the surveyed square's half side, m)
    this.group = resting(new THREE.Group());
    this.group.name = 'plateau-expressway';
    // (the ground beside the line where the survey has none just there: as at the nearest place it does)
    for (const L of data.lines) for (const k of [9, 11, 12]) {
      const v = L.s.map((q) => q[k]);
      L.s.forEach((q, i) => { if (q[k] > -900 || Math.abs(q[0]) < half - 70 || (k === 9 && q[0] > 0)) return; for (let d = 1; d < 40; d++) { const a = v[i - d], b = v[i + d]; if (a > -900 || b > -900) { q[k] = a > -900 ? a : b; break; } } });
    }
    tidy(data);
    this.lines = data.lines.map((L) => ({ ...L, raw: L.s.map((q) => q[16]), s: L.s.map((q, i) => this.section(q, i * L.step, ground)) }));
    this.lines.forEach((L, l) => L.s.forEach((q, i) => { q.slip = l > 0; q.y0 = this.lines[l].raw[i] ?? q.y; const a = L.s[i - 1], b = L.s[i + 1]; q.up1 = b ? (b.y - q.y) / Math.hypot(b.x - q.x, b.z - q.z) : 0; q.up0 = a ? (q.y - a.y) / Math.hypot(q.x - a.x, q.z - a.z) : q.up1; if (!b) q.up1 = q.up0; }));
    for (const { s } of this.lines) s.forEach((q, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; q.slope = (b.y - a.y) / Math.max(1, b.s - a.s); });
    // the expansion joints: over the piers, and on where there are none every 40 m or so
    { const P = (this.lines[0].piers || []).map((q) => q[0]), J = (this.joints = new Set(P)); let a = 9; for (const b of [...P, this.lines[0].s.length]) { const m = Math.round((b - a) / 10); for (let k = 1; k < m; k++) J.add(Math.round(a + ((b - a) * k) / m)); a = b; } }
    this.solids = [];
    this.lights = []; // (where its lamps shine: on the deck, and on the street from the strips under it)
    this.lod = [];
    this.lamps = []; // (its lamp heads over the road)
    const lo = quality === 'mobile' || quality === 'low';
    for (const L of this.lines) {
      for (let a = 0; a < L.s.length - 1; a += CUT) {
        const b = Math.min(L.s.length - 1, a + CUT), B = new StructMesh(), F = new StructMesh(), K = new StructMesh();
        this.run(L, a, b, B, F, K);
        const mid = L.s[(a + b) >> 1], g = new THREE.Group();
        g.add(B.mesh(mats.struct, 'expressway'));
        const fine = F.mesh(mats.struct, 'expressway-detail', false);
        g.add(fine);
        const mk = K.mesh(mats.paint, 'expressway-paint', false);
        mk.renderOrder = 3;
        g.add(mk);
        this.group.add(g);
        this.lod.push({ x: mid.x, z: mid.z, fine, main: g.children[0], far: lo ? 180 : 420 });
      }
    }
    this.gantries(mats);
    this.surface(mats);
    this.glow();
  }
  // no barrier at section q's edge on side sd: the other line is there
  open(line, q, sd) { return q.open === sd; }
  // (h: half its lanes and shoulders; e: the hatched verge past them; w: both; c: the median's middle)
  section([x, y, z, tx, tz, l, r, m0, m1, g, over, gl, gr, e = 0, open = 0, gap = 0], s, ground) {
    const nx = -tz, nz = tx, w = (r - l) / 2, h = w - e, c = 0, side = (sd, v) => { const q = v > -900 ? v : ground(x + nx * sd * (w + 3), z + nz * sd * (w + 3)); return q == null ? y - 8 : q; };
    const L = side(-1, gl), R = side(1, gr), under = g > -900 ? g : Math.min(L, R);
    // (in a tunnel: its ceiling, under the street over it by a slab)
    if (over > -900) return { x, y, z, tx, tz, nx, nz, h, e, w, c, open, gap, m0, m1, g: y, L, R, s, up: 0, over, roof: Math.min(5.2, over - y - 1), kind: 'tube' };
    return { x, y, z, tx, tz, nx, nz, h, e, w, c, open, gap, m0, m1, g: under, L, R, s, up: y - under, kind: y - Math.max(L, R) < -0.5 || (y - Math.min(L, R) < 0.3 && g < -900) ? 'cut' : y - under < 4.6 ? 'bank' : 'air' };
  }
  run(line, a, b, B, F, K) {
    const S = line.s, narrow = S[0].h < 4;
    const at = (q, o, dy) => [q.x + q.nx * o, q.y + dy, q.z + q.nz * o];
    // a strip along the line: across it from (o0, dy0) to (o1, dy1) at either end; it faces (fo across, fy up)
    const strip = (M, kind, col, p, q, e0, e1, fo, fy, sd = 0, vv = null) => {
      const [o0, d0, o1, d1] = e0, [r0, c0, r1, c1] = e1, len = Math.hypot(o1 - o0, d1 - d0), v = vv || [0, len, 0, len];
      M.poly(kind, col, [[...at(p, o0, d0), p.s, v[0]], [...at(q, r0, c0), q.s, v[2]], [...at(q, r1, c1), q.s, v[3]], [...at(p, o1, d1), p.s, v[1]]], [p.nx * fo, fy, p.nz * fo], sd);
    };
    for (let i = a; i < b; i++) {
      const p = S[i], q = S[i + 1], air = p.kind === 'air' && q.kind === 'air', low = (k) => k === 'cut' || k === 'tube', tube = p.kind === 'tube' && q.kind === 'tube', cut = !tube && low(p.kind) && low(q.kind);
      const pw = p.w, qw = q.w, u1 = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      for (const sd of [-1, 1]) {
        const hp = pw * sd, hq = qw * sd;
        if (this.open(line, p, sd)) continue;
        const O = (o, d0, o1, d1) => [[hp + sd * o, d0, hp + sd * o1, d1], [hq + sd * o, d0, hq + sd * o1, d1]];
        const gp = (sd < 0 ? p.L : p.R) - p.y, gq = (sd < 0 ? q.L : q.R) - q.y;
        if (tube) { // the tunnel: enamelled walls over a kerb, a coloured band, a run of light along the top corner
          const cp = p.roof, cq = q.roof;
          strip(B, 91, COL.barrier, p, q, ...O(-0.5, 0, -0.42, 0.9), -sd, 0.2); strip(B, 91, COL.barrier, p, q, ...O(-0.42, 0.9, 0, 0.9), 0, 1);
          strip(B, 75, COL.louvre, p, q, [hp, 0.9, hp, cp], [hq, 0.9, hq, cq], -sd, 0, 6);
          strip(B, 79, COL.orange, p, q, ...O(-0.02, 1.5, -0.02, 1.72), -sd, 0); strip(B, 79, COL.edge, p, q, ...O(-0.02, 1.72, -0.02, 1.82), -sd, 0);
          strip(F, 96, COL.lampW, p, q, [hp - sd * 0.25, cp - 0.04, hp - sd * 0.55, cp - 0.04], [hq - sd * 0.25, cq - 0.04, hq - sd * 0.55, cq - 0.04], 0, -1);
          if (i % 5 === 2 && sd > 0) F.box(96, 0x3ddc84, at(p, hp - 0.06, 2.2), [p.tx, p.tz], 0.45, 0.05, 0.3); // (the way out, lit green)
          continue;
        }
        if (cut) { // the trench: a wall up to the street and a parapet over it
          const tp = Math.max(0.2, gp) + 1.0, tq = Math.max(0.2, gq) + 1.0;
          strip(B, 76, COL.wall, p, q, [hp, 0, hp, tp], [hq, 0, hq, tq], -sd, 0, 2, [0, tp, 0, tq]);
          strip(B, 79, COL.edge, p, q, [hp, tp, hp + sd * 0.35, tp], [hq, tq, hq + sd * 0.35, tq], 0, 1);
          strip(B, 75, COL.barrier, p, q, [hp + sd * 0.35, tp, hp + sd * 0.35, gp - 0.4], [hq + sd * 0.35, tq, hq + sd * 0.35, gq - 0.4], sd, 0, 3);
          strip(F, 96, COL.lampW, p, q, [hp - sd * 0.02, 2.6, hp - sd * 0.02, 2.72], [hq - sd * 0.02, 2.6, hq - sd * 0.02, 2.72], -sd, 0);
          continue;
        }
        if (narrow && !i) { // (none at the slip road's foot: it opens on to the street, a cushion drum before each parapet's end)
          const m = at(q, hq + sd * 0.03, 0), f = [m[0] - q.tx * 0.6, m[1] - q.up0 * 0.6, m[2] - q.tz * 0.6];
          B.box(91, COL.barrier, [m[0], m[1] - 0.3, m[2]], [q.tx, q.tz], 0.12, 0.25, H_BAR + 0.3); this.drum(B, f, 0.42);
          continue;
        }
        // the parapet: a kicked-out foot, its face, a chamfer, its top
        strip(B, 91, COL.barrier, p, q, ...O(-0.2, 0, -0.05, 0.3), -sd, 0.5, 0, [0, 0.3, 0, 0.3]);
        strip(B, 91, COL.barrier, p, q, ...O(-0.05, 0.3, 0, H_BAR - 0.06), -sd, 0, 0, [0.3, H_BAR - 0.06, 0.3, H_BAR - 0.06]);
        strip(B, 91, COL.barrier, p, q, ...O(0, H_BAR - 0.06, 0.06, H_BAR), -sd, 1, 0, [2, 2.08, 2, 2.08]);
        strip(B, 91, COL.barrier, p, q, ...O(0.06, H_BAR, T_BAR, H_BAR), 0, 1, 0, [2, 2.2, 2, 2.2]);
        if (air) {
          strip(B, 91, COL.barrier, p, q, ...O(T_BAR, H_BAR, T_BAR, -0.2), sd, 0);
          strip(B, 79, COL.orange, p, q, ...O(T_BAR + 0.012, 0.42, T_BAR + 0.012, 0.56), sd, 0);
          strip(B, 90, COL.edge, p, q, ...O(T_BAR + 0.06, -0.2, T_BAR + 0.06, -0.85), sd, 0, 1);
          strip(B, 90, COL.edge, p, q, ...O(T_BAR + 0.06, -0.2, T_BAR, -0.2), 0, 1);
          strip(B, 90, COL.edge, p, q, ...O(T_BAR + 0.06, -0.85, -1.3, -1.02), 0, -1, 1);
          // a drain pipe and a bundle of cables slung under the edge
          strip(F, 79, COL.pipe, p, q, ...O(-0.5, -1.0, -0.5, -1.24), sd, 0);
          strip(F, 79, COL.pipe, p, q, ...O(-0.5, -1.24, -0.76, -1.24), 0, -1);
          strip(F, 79, COL.dark, p, q, ...O(-0.86, -1.02, -0.86, -1.12), sd, 0); strip(F, 79, COL.dark, p, q, ...O(-0.86, -1.12, -1.1, -1.12), 0, -1);
        } else { // the bank: the wall down to the ground, a coping line under the barrier
          const dp = Math.min(-0.4, gp - 0.5), dq = Math.min(-0.4, gq - 0.5);
          strip(B, 76, COL.wall, p, q, [hp + sd * T_BAR, H_BAR, hp + sd * T_BAR, dp], [hq + sd * T_BAR, H_BAR, hq + sd * T_BAR, dq], sd, 0, 1, [H_BAR - dp - 0.5, 0, H_BAR - dq - 0.5, 0]);
          strip(B, 79, COL.edge, p, q, ...O(T_BAR + 0.05, 0.05, T_BAR + 0.05, -0.2), sd, 0); strip(B, 79, COL.edge, p, q, ...O(T_BAR + 0.05, 0.05, T_BAR, 0.05), 0, 1);
        }
        // the sound wall, over the stretches with homes beside them, its two ends stepped down
        const run = !narrow && air ? SOUND.find(([f, t, e]) => e === sd && i >= f && i < t) : null;
        if (run) {
          const o = T_BAR / 2, up = (k) => 0.35 + 0.65 * Math.min(1, Math.min(k - run[0], run[1] - k) / 2), a1 = up(i), b1 = up(i + 1), T1 = H_BAR + 1.7, T2 = H_BAR + 2.65;
          const band = (o0, d0, o1, d1) => [[hp + sd * o0, H_BAR + (d0 - H_BAR) * a1, hp + sd * o1, H_BAR + (d1 - H_BAR) * a1], [hq + sd * o0, H_BAR + (d0 - H_BAR) * b1, hq + sd * o1, H_BAR + (d1 - H_BAR) * b1]];
          for (const e of [-1, 1]) strip(B, 92, COL.louvre, p, q, ...band(o + e * 0.05, H_BAR, o + e * 0.05, T1), sd * e, 0, 0.5, [0, 1.7 * a1, 0, 1.7 * b1]);
          for (const e of [-1, 1]) strip(B, 94, COL.clear, p, q, ...band(o + e * 0.02, T1, o + e * 0.02 - 0.3, T2), sd * e, 0);
          strip(B, 79, COL.steel, p, q, ...band(o - 0.36, T2, o - 0.24, T2 + 0.03), 0, 1);
          B.box(79, COL.steelD, at(p, hp + sd * o, H_BAR), [p.tx, p.tz], 0.06, 0.1, 1.75 * a1);
          if (i + 1 === run[1]) B.box(79, COL.steelD, at(q, hq + sd * o, H_BAR), [q.tx, q.tz], 0.06, 0.1, 1.75 * b1);
        } else { // the galvanised rail along its top: posts every 2 m, two pipes
          for (const u of [0, 0.5]) { const m = [0, 1, 2].map((k) => at(p, hp + sd * 0.15, H_BAR)[k] * (1 - u) + at(q, hq + sd * 0.15, H_BAR)[k] * u); F.box(79, COL.galv, m, [p.tx, p.tz], 0.035, 0.03, 0.44); }
          for (const [d, r] of [[0.2, 0.028], [0.44, 0.04]]) { const h = H_BAR + d; strip(F, 79, COL.galv, p, q, ...O(0.15 - r, h - r, 0.15 - r, h + r), -sd, 0); strip(F, 79, COL.galv, p, q, ...O(0.15 - r, h + r, 0.15 + r, h + r), 0, 1); strip(F, 79, COL.galv, p, q, ...O(0.15 + r, h - r, 0.15 + r, h + r), sd, 0); }
        }
      }
      if (tube) { // its ceiling, and a pair of lamps every other section
        strip(B, 74, COL.slab, p, q, [-pw, p.roof, pw, p.roof], [-qw, q.roof, qw, q.roof], 0, -1, 0);
        if (i % 2 === 0) for (const k of [-0.45, 0.45]) F.box(96, COL.lampW, at(p, k * p.h, p.roof - 0.12), [p.tx, p.tz], 0.9, 0.16, 0.1, { bottom: true });
      }
      if ((p.kind === 'tube') !== (q.kind === 'tube')) this.portal(p.kind === 'tube' ? p : q, p.kind === 'tube' ? 1 : -1, B, F, at);
      // the middle: a low wall the whole way, a reflector on a slim post every 8 m
      if (!narrow) {
        for (const sd of [-1, 1]) {
          strip(B, 91, COL.barrier, p, q, [sd * 0.3, 0, sd * 0.17, 0.26], [sd * 0.3, 0, sd * 0.17, 0.26], sd, 0.5, 0, [0, 0.26, 0, 0.26]);
          strip(B, 91, COL.barrier, p, q, [sd * 0.17, 0.26, sd * 0.11, H_MED], [sd * 0.17, 0.26, sd * 0.11, H_MED], sd, 0.1, 0, [0.26, H_MED, 0.26, H_MED]);
        }
        strip(B, 91, COL.barrier, p, q, [-0.11, H_MED, 0.11, H_MED], [-0.11, H_MED, 0.11, H_MED], 0, 1, 0, [2, 2.2, 2, 2.2]);
        if (i % 2 === 0) { const o = at(p, 0, H_MED); F.box(79, COL.galv, o, [p.tx, p.tz], 0.02, 0.02, 0.3); F.box(79, COL.orange, [o[0], o[1] + 0.26, o[2]], [p.tx, p.tz], 0.025, 0.055, 0.16); }
      }
      // THE DECK ITSELF, edge to edge
      this.deck(at(p, -pw, 0), at(p, pw, 0), at(q, qw, 0), at(q, -qw, 0), pw, qw, p.s, q.s);
      // the paint (seg: from u0 to u1 of the way between the two sections, at o0 to o1 across, w wide)
      const seg = (o0, o1, w, u0 = 0, u1 = 1) => { const P0 = at(p, 0, 0.03), Q0 = at(q, 0, 0.03), m = (u, e) => { const o = o0 + (o1 - o0) * u + e, nx = p.nx + (q.nx - p.nx) * u, nz = p.nz + (q.nz - p.nz) * u; return [P0[0] + (Q0[0] - P0[0]) * u + nx * o, P0[1] + (Q0[1] - P0[1]) * u, P0[2] + (Q0[2] - P0[2]) * u + nz * o]; }; K.poly(79, COL.white, [m(u0, -w / 2), m(u1, -w / 2), m(u1, w / 2), m(u0, w / 2)], [0, 1, 0]); };
      if (!narrow) {
        for (const sd of [-1, 1]) {
          const e0 = sd * (p.h - 0.5), e1 = sd * (q.h - 0.5), way = -sd; // (left-hand traffic: way 1 goes on along the line)
          if (this.open(line, p, sd) && p.gap < 0.05) for (const u of [0, 0.5]) seg(e0, e1, 0.32, u, u + 0.25); // (the slip road's lane beside it: short, thick dashes)
          else seg(e0, e1, 0.2);
          seg(sd * 0.72, sd * 0.72, 0.15);
          if (i % 5 < 2) seg((e0 + sd * 0.72) / 2, (e1 + sd * 0.72) / 2, 0.15);
          // the verge past the lanes, where the road is wider than they are: a ladder of white bars
          const V0 = Math.max(p.e - 0.1, 0), V1 = Math.max(q.e - 0.1, 0);
          if (V0 > 0.35 && V1 > 0.35) for (const u of [0.05, 0.55]) {
            const m = (u, k) => { const h0 = p.h - 0.4 + (V0 + 0.1) * k, h1 = q.h - 0.4 + (V1 + 0.1) * k, a0 = at(p, sd * h0, 0.03), b0 = at(q, sd * h1, 0.03); return [0, 1, 2].map((c) => a0[c] + (b0[c] - a0[c]) * u); }, back = -way * Math.min(0.45, 0.16 * (V0 + 0.3)), w = 0.115;
            K.poly(79, COL.white, [m(u, 0), m(u + w, 0), m(u + w + back, 1), m(u + back, 1)], [0, 1, 0]);
          }
        }
        // an expansion joint: two steel edges and the teeth between them
        if (this.joints.has(i) && !cut && !tube) K.poly(97, COL.steelD, [[...at(p, -pw + 0.2, 0.034), 0, 0], [...at(p, pw - 0.2, 0.034), pw * 2, 0], [...add(at(p, pw - 0.2, 0.034), p, 0.24), pw * 2, 0.24], [...add(at(p, -pw + 0.2, 0.034), p, 0.24), 0, 0.24]], [0, 1, 0]);
      } else {
        for (const sd of [-1, 1]) if (i > 0 && q.h > 0.8 && !(this.open(line, p, sd) && p.gap < 0.12)) seg(sd * (p.h - 0.35), sd * (q.h - 0.35), 0.15);
        this.gore(p, q, K, B);
      }
      // WHERE THE VIADUCT COMES DOWN ON TO ITS BANK: an abutment, wall to wall. It was open: the street climbs there towards
      // the deck, and a car that went on in under it came up through it, on to the expressway
      if ((p.kind === 'bank' && q.kind === 'air') || (p.kind === 'air' && q.kind === 'bank')) {
        const e = p.kind === 'bank' ? p : q, d = e === p ? 1 : -1, dn = Math.min(e.L, e.R, e.g) - e.y - 0.5;
        const c = (o, dy, a = 0) => { const m = at(e, o, dy); return [m[0] + e.tx * a, m[1], m[2] + e.tz * a]; }, W = e.w + T_BAR, H = -0.3 - dn;
        B.poly(76, COL.wall, [[...c(-W, dn), 0, 0], [...c(W, dn), W * 2, 0], [...c(W, -0.3), W * 2, H], [...c(-W, -0.3), 0, H]], [e.tx * d, 0, e.tz * d], 1);
        const [A, D, C, Q] = [c(-W, 0), c(W, 0), c(W, 0, -0.5 * d), c(-W, 0, -0.5 * d)];
        this.solids.push({ rail: true, ring: [A[0], A[2], D[0], D[2], C[0], C[2], Q[0], Q[2]], y0: e.y + dn, y1: e.y - 0.4 });
      }
      if (air) this.underside(line, i, p, q, B, F, strip, at, narrow);
      // lamps, alternating sides: a tapering post outside the barrier, its arm over the lanes
      // the lamps: every 32 m on either side, turn about (the slip road's on its outer side, over its lane and the one
      // it runs on beside)
      if (i % 4 === 0 && i > 2 && i < S.length - 2 && p.w > 0.3 && p.kind !== 'cut' && p.kind !== 'tube') for (const sd of narrow ? [line.side || 1] : [i % 8 ? 1 : -1]) {
        if (narrow ? i % 8 !== 4 : [-1, 0, 1].some((k) => this.open(line, S[i + k] || p, sd))) continue;
        const o = sd * (pw + T_BAR + 0.16), top = at(p, o, 7.6), out = pw - 1.9, tip = at(p, sd * out, 9.0), n = T_BAR + 0.16 + 1.9;
        B.box(91, COL.barrier, at(p, o, -0.45), [p.tx, p.tz], 0.3, 0.2, H_BAR + 0.45); // (its footing, on the parapet's back)
        B.tube(79, COL.galv, at(p, o, H_BAR), at(p, o, H_BAR + 0.9), 0.13, 8); B.tube(79, COL.galv, at(p, o, H_BAR + 0.9), top, 0.085, 8);
        let e = top; for (const u of [0.25, 0.5, 0.75, 1]) { const c = at(p, sd * (pw + T_BAR + 0.16 - n * (1 - Math.cos((u * Math.PI) / 2))), 7.6 + 1.4 * Math.sin((u * Math.PI) / 2)); B.tube(79, COL.galv, e, c, 0.06, 6); e = c; }
        const T = [-p.nx * sd, -p.nz * sd];
        B.box(79, COL.dark, [tip[0], tip[1] - 0.02, tip[2]], T, 0.55, 0.16, 0.12);
        B.box(96, COL.lampW, [tip[0], tip[1] - 0.09, tip[2]], T, 0.48, 0.13, 0.07, { bottom: true }); // (its glass: a shallow bowl, seen lit from along the road)
        this.lamps.push(tip);
      }
      // something to bump into: the barriers, and the median, 2 sections at a time
      if (i % 2 === 0) {
        const e = S[Math.min(S.length - 1, i + 2)], m = S[i + 1], y0 = Math.min(p.y, e.y) - 0.3, y1 = Math.max(p.y, e.y);
        for (const sd of [-1, 1]) {
          if (this.open(line, p, sd) || this.open(line, m, sd)) { if (this.open(line, p, sd) || narrow) continue; } // (none across the mouth where the slip road joins)
          const f = narrow && !i ? S[1] : p, g = this.open(line, m, sd) ? m : e, A = at(f, f.w * sd, 0), Bq = at(f, (f.w + 0.3) * sd, 0), C = at(g, (g.w + 0.3) * sd, 0), D = at(g, g.w * sd, 0), top = tube ? p.roof : cut ? 3 : H_BAR;
          if (f === e) continue;
          // (rail: its road side first, then outward: EarthCar.collide)
          // (on the bank the wall stands on the street)
          const foot = p.kind === 'bank' || m.kind === 'bank' ? Math.min(y0, sd < 0 ? p.L : p.R, sd < 0 ? e.L : e.R) - 0.2 : y0;
          this.solids.push({ rail: true, ring: [A[0], A[2], D[0], D[2], C[0], C[2], Bq[0], Bq[2]], y0: foot, y1: y1 + top });
        }
        if (!narrow) { const [A, D, C, Bq] = [at(p, -0.17, 0), at(e, -0.17, 0), at(e, 0.17, 0), at(p, 0.17, 0)]; this.solids.push({ rail: true, ring: [A[0], A[2], D[0], D[2], C[0], C[2], Bq[0], Bq[2]], y0, y1: y1 + H_MED }); }
      }
    }
    for (const P of line.piers || []) if (P[0] >= a && P[0] < b) this.pier(S[P[0]], P, B, F, at);
  }

  // where the slip road comes up beside the expressway, the wedge between the two: paved from a little before their barriers
  // end, hatched, its edges lined, and at its nose a crash cushion (p, q: two sections of the slip road)
  gore(p, q, K, B) {
    if (p.gap > NOSE + 0.9 || q.gap > NOSE + 0.9 || (p.gap < 0.02 && q.gap < 0.02)) return;
    const M = this.lines[0].s, E = (e) => { let m = M[0], bd = 1e9; for (const c of M) { const d = (c.x - e.x) ** 2 + (c.z - e.z) ** 2; if (d < bd) { bd = d; m = c; } } const sd = Math.sign((e.x - m.x) * m.nx + (e.z - m.z) * m.nz), a = [e.x - e.nx * e.h * sd, e.y, e.z - e.nz * e.h * sd], al = (a[0] - m.x) * m.tx + (a[2] - m.z) * m.tz, g = Math.max(0, e.gap); return { a, b: [m.x + m.tx * al + m.nx * m.h * sd, m.y + al * (al > 0 ? m.up1 : m.up0), m.z + m.tz * al + m.nz * m.h * sd], g, m, sd }; };
    const A = E(p), Q = E(q), mix = (u, v, y) => [0, 1, 2].map((k) => (A.a[k] * (1 - v) + A.b[k] * v) * (1 - u) + (Q.a[k] * (1 - v) + Q.b[k] * v) * u + (k === 1 ? y : 0));
    this.pave([mix(0, -0.02, 0), mix(1, -0.02, 0), mix(1, 1.02, 0), mix(0, 1.02, 0)]);
    B.poly(74, COL.slab, [mix(0, -0.1, -0.3), mix(1, -0.1, -0.3), mix(1, 1.1, -0.3), mix(0, 1.1, -0.3)], [0, -1, 0]);
    if (p.open && A.g > 0.25) for (const u of [0, 0.5]) K.poly(79, COL.white, [mix(u, -0.25, 0.034), mix(u + 0.12, -0.25, 0.034), mix(u + 0.3, 1.25, 0.034), mix(u + 0.18, 1.25, 0.034)], [0, 1, 0]);
    if (!p.open && q.open) { // the nose: the two parapets' ends joined, a row of cushion drums before it
      const o = mix(1, 0.5, 0), t = [q.tx, q.tz], f = t.map((v) => v);
      B.box(91, COL.barrier, [o[0] - f[0] * 0.3, o[1], o[2] - f[1] * 0.3], t, 0.32, Q.g / 2 + T_BAR + 0.12, H_BAR);
      for (let k = 0; k < 3; k++) this.drum(B, [o[0] + f[0] * (0.75 + k * 1.02), o[1], o[2] + f[1] * (0.75 + k * 1.02)], 0.52 - k * 0.06);
      this.solids.push({ ring: [[-0.6, -1], [3.2, -0.6], [3.2, 0.6], [-0.6, 1]].flatMap(([u, v]) => [o[0] + t[0] * u - t[1] * v * 0.7, o[2] + t[1] * u + t[0] * v * 0.7]), y0: o[1] - 0.3, y1: o[1] + H_BAR });
    }
  }

  // a cushion drum: yellow, black, yellow, with its lid
  drum(B, [x, y, z], r) {
    for (let c = 0; c < 3; c++) B.tube(79, c === 1 ? COL.dark : COL.yellow, [x, y + c * 0.32, z], [x, y + (c + 1) * 0.32, z], r, 12);
    B.poly(79, COL.yellow, Array.from({ length: 12 }, (_, c) => [x + Math.cos((c / 6) * Math.PI) * r, y + 0.96, z + Math.sin((c / 6) * Math.PI) * r]), [0, 1, 0]);
  }
  // a piece of road of its own (surface() draws it, plateau.js lays wheels on it)
  pave(q) { (this.paved ||= []).push(q); }
  // a piece of the deck between two sections, w0 and w1 half as wide, s0 and s1 along
  deck(a, b, c, d, w0, w1, s0, s1) { (this.decks ||= []).push([a, b, c, d, w0, w1, s0, s1]); }

  underside(line, i, p, q, B, F, strip, at, narrow) {
    const ip = Math.min(1.3, p.w * 0.4), iq = Math.min(1.3, q.w * 0.4);
    const G = narrow && q.w < 1.2 ? [] : narrow ? [[0, 1.5]] : [[-0.68, 1.5], [-0.24, 0.9], [0.24, 0.9], [0.68, 1.5]]; // girders: [share of the half width, breadth]
    strip(B, 74, COL.slab, p, q, [-p.w + ip, -1.02, p.w - ip, -1.02], [-q.w + iq, -1.02, q.w - iq, -1.02], 0, -1, 0);
    for (const [k, w] of G) {
      const o = k * p.w, r = k * q.w, d = w > 1 ? DEEP : DEEP - 0.5;
      for (const sd of [-1, 1]) strip(B, 90, k === 0 || Math.abs(k) > 0.5 ? COL.steel : COL.steelD, p, q, [o + sd * w * 0.5, -1.0, o + sd * w * 0.42, -d], [r + sd * w * 0.5, -1.0, r + sd * w * 0.42, -d], sd, 0, k);
      strip(B, 90, COL.steelD, p, q, [o - w * 0.42, -d, o + w * 0.42, -d], [r - w * 0.42, -d, r + w * 0.42, -d], 0, -1, k);
    }
    // a cross frame every 8 m, and under every other one a strip light (warm, or the street's pink and cyan)
    if (i % 2 === 0) F.box(90, COL.steelD, at(p, 0, -1.75), [p.tx, p.tz], 0.13, p.w * (narrow ? 0.5 : 0.68), 0.5, { bottom: true });
    if (!narrow && i % 4 === 0) {
      const col = [COL.lampW, COL.lampP, COL.lampW, COL.lampC][(i / 4) % 4];
      if (i % 8 === 0) this.lights.push([p.x + p.nx * 6 * (i % 16 ? 1 : -1), p.g, p.z + p.nz * 6 * (i % 16 ? 1 : -1)]);
      for (const k of [-0.46, 0.46]) F.box(96, col, at(p, k * p.w, -1.9), [p.tx, p.tz], 0.08, 0.9, 0.09, { bottom: true });
    }
  }

  // a hammerhead pier: a chamfered shaft on a kerbed island, a cross-head tapering out under the girders
  pier(p, [k, gy, ...legs], B, F, at) {
    const y0 = gy - 0.2 - p.y, sd = (k * 0.137) % 1, yH = -DEEP - 1.75; // (heights over the deck, as everything here)
    const oct = (o, a, c, dy) => [[a, c - 0.45], [a, -c + 0.45], [a - 0.45, -c], [-a + 0.45, -c], [-a, -c + 0.45], [-a, c - 0.45], [-a + 0.45, c], [a - 0.45, c]].map(([u, w]) => { const m = at(p, o + w, dy); return [m[0] + p.tx * u, m[1], m[2] + p.tz * u]; });
    for (const o of legs) {
      const lo = oct(o, 1.05, 1.35, y0), hi = oct(o, 1.05, 1.35, yH + 0.3);
      let run = 0;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8, w = Math.hypot(lo[j][0] - lo[i][0], lo[j][2] - lo[i][2]), H = yH + 0.3 - y0, c = at(p, o, 0);
        B.poly(93, COL.pier, [[...lo[i], run, -0.2], [...lo[j], run + w, -0.2], [...hi[j], run + w, H - 0.2], [...hi[i], run, H - 0.2]], [(lo[i][0] + lo[j][0]) / 2 - c[0], 0, (lo[i][2] + lo[j][2]) / 2 - c[2]], sd);
        run += w;
      }
      const f = at(p, o, y0);
      // the island: a kerb, and at each end a cushion of striped drums with an arrow lamp
      B.box(91, COL.kerb, f, [p.tx, p.tz], 4.4, 1.75, 0.42, { top: 71, topCol: 0xc9b9a6 });
      for (const e of [-1, 1]) for (const c of [-0.8, 0, 0.8]) { const m = at(p, o + c, y0 + 0.42), x = m[0] + p.tx * e * (3.5 - Math.abs(c) * 0.5), z = m[2] + p.tz * e * (3.5 - Math.abs(c) * 0.5); for (let r = 0; r < 3; r++) F.tube(79, r === 1 ? COL.dark : COL.yellow, [x, m[1] + r * 0.3, z], [x, m[1] + (r + 1) * 0.3, z], 0.33, 8); F.poly(79, COL.yellow, Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * 0.785) * 0.33, m[1] + 0.9, z + Math.sin(i * 0.785) * 0.33]), [0, 1, 0]); }
      // a drain pipe down the shaft, a lit number plate
      const dp = at(p, o + 1.44, 0), dx = p.tx * 0.4, dz = p.tz * 0.4;
      F.tube(79, COL.pipe, [dp[0] + dx, p.y + y0, dp[2] + dz], [dp[0] + dx, p.y - 1.2, dp[2] + dz], 0.09, 6);
      for (const e of [-1, 1]) { const m = at(p, o, y0 + 4.2); F.box(79, COL.edge, [m[0] + p.tx * e * 1.09, m[1], m[2] + p.tz * e * 1.09], [p.tx, p.tz], 0.04, 0.55, 0.75); F.box(96, e > 0 ? COL.lampC : COL.lampP, [m[0] + p.tx * e * 1.12, m[1] + 0.82, m[2] + p.tz * e * 1.12], [p.tx, p.tz], 0.05, 0.6, 0.07); }
      const r = 1.4; const q = [at(p, o - r, 0), at(p, o + r, 0)];
      this.solids.push({ ring: [q[0][0] - p.tx * r, q[0][2] - p.tz * r, q[1][0] - p.tx * r, q[1][2] - p.tz * r, q[1][0] + p.tx * r, q[1][2] + p.tz * r, q[0][0] + p.tx * r, q[0][2] + p.tz * r], y0: gy - 1, y1: p.y - DEEP });
    }
    // the cross-head
    const h = p.w - 1.2, hs = Math.max(1.6, ...legs.map(Math.abs)) + (legs.length > 1 ? 1.6 : 0.6), T = 1.15, yt = -DEEP, yb = yH, ye = -DEEP - 0.75;
    const ring = [[-h, yt], [h, yt], [h, ye], [hs, yb], [-hs, yb], [-h, ye]];
    for (const e of [-1, 1]) B.poly(76, COL.pier, ring.map(([o, d]) => { const m = at(p, o, d); return [m[0] + p.tx * e * T, m[1], m[2] + p.tz * e * T, o + 40, d + 30]; }), [p.tx * e, 0, p.tz * e], 9);
    for (let i = 0; i < 6; i++) {
      const [o0, d0] = ring[i], [o1, d1] = ring[(i + 1) % 6], m0 = at(p, o0, d0), m1 = at(p, o1, d1), L = Math.hypot(o1 - o0, d1 - d0);
      B.poly(74, COL.pier, [[m0[0] - p.tx * T, m0[1], m0[2] - p.tz * T, 0, 0], [m1[0] - p.tx * T, m1[1], m1[2] - p.tz * T, L, 0], [m1[0] + p.tx * T, m1[1], m1[2] + p.tz * T, L, 2], [m0[0] + p.tx * T, m0[1], m0[2] + p.tz * T, 0, 2]], [p.nx * (o0 + o1), i === 0 ? 1e3 : -Math.abs(o1 - o0) * 3 - 0.01, p.nz * (o0 + o1)]);
    }
  }

  // a tunnel mouth: a coloured face over the opening, up past the street, and a row of lights along its lip.
  // way: which way it faces along the line (-1: back toward the line's start)
  portal(p, way, B, F, at) {
    const top = Math.max(p.L, p.R, p.over) - p.y + 1.1, w = p.w + 0.6, hh = p.roof, face = [p.tx * way, 0, p.tz * way];
    const rect = (M, kind, col, o0, o1, d0, d1, out = 0, sd = 0) => M.poly(kind, col, [[o0, d0], [o1, d0], [o1, d1], [o0, d1]].map(([o, d]) => { const m = at(p, o, d); return [m[0] + p.tx * way * out, m[1], m[2] + p.tz * way * out, o + 30, d]; }), face, sd);
    rect(B, 75, COL.louvre, -w, w, hh, top, 0.1, 6);
    rect(B, 79, COL.orange, -w, w, hh, hh + 0.35, 0.14);
    for (let o = -p.w + 1; o < p.w; o += 2) rect(F, 96, COL.lampW, o - 0.6, o + 0.6, hh + 0.5, hh + 0.66, 0.14);
    // the lip's underside, back to the ceiling, and a parapet for the street above
    const q = [-w, w].map((o) => at(p, o, hh)), out = 0.14 * way;
    B.poly(79, COL.orange, [q[0], q[1], [q[1][0] + p.tx * out, q[1][1], q[1][2] + p.tz * out], [q[0][0] + p.tx * out, q[0][1], q[0][2] + p.tz * out]], [0, -1, 0]);
    B.box(91, COL.barrier, at(p, 0, top - 1.1), [p.nx, p.nz], w, 0.16, 1.1);
  }

  // past the surveyed square its road surfaces stop: the line's own, drawn by the world's road shader like the rest,
  // and paving beside the open cut, where the terrain is cut away in a rectangle round it (this.hole: x0, z0, x1, z1)
  surface(mats) {
    const pos = [], uv = [], rd = [], jn = [], kind = [], mg = [], col = [], idx = [];
    let half = 8;
    const put = (m, k, U = 0.5, V = null) => { const w = k >= 3; pos.push(...m); uv.push(w ? 8 : U, V ?? (m[0] + m[2]) * 0.7071); rd.push(...(w ? [3, 30, 1, 13] : [0, half, 4, 13])); jn.push(0, 0); kind.push(k); mg.push(0, 0); col.push(1, 1, 1); };
    const quad = (a, b, c, d, k) => { const s = pos.length / 3; for (const m of [a, b, c, d]) put(m, k); const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; if (up) idx.push(s, s + 1, s + 2, s, s + 2, s + 3); else idx.push(s, s + 2, s + 1, s, s + 3, s + 2); };
    const S = this.lines[0].s, at = (q, o, y) => [q.x + q.nx * o, y, q.z + q.nz * o], out = (q) => Math.abs(q.x) > this.half - 3 || Math.abs(q.z) > this.half - 3;
    let H = null;
    this.past = S.filter((q) => q.x > this.half - 3 && q.kind !== 'air'); // (its sections under or level with the street out there)
    this.beyond = []; // (the boxes the line covers past the square's edges: where the map's roads give way to it)
    for (const e of [S.filter((q) => q.x > this.half - 3), S.filter((q) => q.x < 3 - this.half)]) if (e.length) this.beyond.push([Math.min(...e.map((q) => q.x)) - 4, Math.min(...e.map((q) => q.z)) - 22, Math.max(...e.map((q) => q.x)) + 4, Math.max(...e.map((q) => q.z)) + 22]);
    for (let i = 0; i + 1 < S.length; i++) {
      const p = S[i], q = S[i + 1];
      if (!out(p) && !out(q)) continue;
      if (p.kind === 'tube' && q.kind === 'tube' || p.x < 0) continue; // (the ground is cut away from the tunnel's mouth to where the road is up level with it)
      // (only what lies past the square's edge: the last cut section before the tunnel is in the square, and with it in the
      // rectangle took in all the street over the tunnel, 80 m of it; you fell through on to the lanes)
      if (Math.max(p.x, q.x) > this.half) { H ||= [1e9, 1e9, -1e9, -1e9]; for (const e of [p, q]) for (const o of [-e.w - 0.3, e.w + 0.3]) { const m = at(e, o, 0); H[0] = Math.min(H[0], m[0]); H[1] = Math.min(H[1], m[2]); H[2] = Math.max(H[2], m[0]); H[3] = Math.max(H[3], m[2]); } }
      const [pl, pr] = this.beside(p), [ql, qr] = this.beside(q);
      quad(at(p, -p.w - 7, pl - 0.05), at(p, -p.w - 0.3, pl - 0.05), at(q, -q.w - 0.3, ql - 0.05), at(q, -q.w - 7, ql - 0.05), 3);
      quad(at(p, p.w + 0.3, pr - 0.05), at(p, p.w + 7, pr - 0.05), at(q, q.w + 7, qr - 0.05), at(q, q.w + 0.3, qr - 0.05), 3);
    }
    for (const [a, b, c, d, w0, w1, s0, s1] of this.decks) { const s = pos.length / 3; half = w0; put(a, 0, 1, s0); put(b, 0, 0, s0); half = w1; put(c, 0, 0, s1); put(d, 0, 1, s1); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
    half = 8; for (const e of this.paved || []) quad(...e, 0);
    if (H) H[0] = Math.max(H[0], this.half);
    this.hole = H;
    if (!idx.length) return;
    const g = new THREE.BufferGeometry(), nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    for (const [k, a, n] of [['position', pos, 3], ['uv', uv, 2], ['aRd', rd, 4], ['aJn', jn, 2], ['aKind', kind, 1], ['aMg', mg, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mats.road);
    m.name = 'expressway-surface'; m.receiveShadow = true; m.renderOrder = 2; m.frustumCulled = false;
    this.group.add(m);
  }

  // sign gantries over the deck: green guide signs and a matrix board, on a truss
  gantries(mats) {
    const S = this.lines[0].s, tex = signTexture();
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: true });
    mat.name = 'expressway-signs';
    this.signMat = mat;
    const pos = [], uv = [], idx = [], B = new StructMesh();
    const at = (q, o, dy) => [q.x + q.nx * o, q.y + dy, q.z + q.nz * o];
    // [section, which way it faces (1: read by traffic going on along the line, left lanes), sign cells]
    for (const [i, way, cells] of [[60, 1, [0, 4]], [102, 1, [1]], [176, -1, [5, 2]], [210, 1, [2, 4]], [240, -1, [3, 5]], [262, 1, [6]], [300, -1, [0, 4]], [328, 1, [7]]]) {
      const p = S[i]; if (!p) continue;
      const lane = -way * p.h / 2; // (left-hand traffic: going on along the line, the left half)
      for (const o of [-p.w - 0.36, p.w + 0.36]) B.tube(79, COL.edge, at(p, o, -0.2), at(p, o, 7.4), 0.16, 8);
      for (const [d, e] of [[6.2, -0.4], [6.2, 0.4], [7.2, -0.4], [7.2, 0.4]]) { const m = at(p, -p.w - 0.36, d), n = at(p, p.w + 0.36, d); B.tube(79, COL.edge, [m[0] + p.tx * e, m[1], m[2] + p.tz * e], [n[0] + p.tx * e, n[1], n[2] + p.tz * e], 0.07, 6); }
      for (let o = -p.w; o < p.w; o += 1.1) for (const e of [-0.4, 0.4]) { const m = at(p, o, 6.2), n = at(p, o + 1.1, 7.2); B.tube(79, COL.edge, [m[0] + p.tx * e, m[1], m[2] + p.tz * e], [n[0] + p.tx * e, n[1], n[2] + p.tz * e], 0.03, 4); }
      const n = cells.length, W = n > 1 ? 3.4 : 4.6, H = W / 2;
      cells.forEach((c, k) => {
        const o = lane + (k - (n - 1) / 2) * (W + 0.25), f = -way * 0.62, s = pos.length / 3;
        // (right to left as its reader sees it: they look along way · t)
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const m = at(p, o + (u - 0.5) * W * way, 5.9 + v * H);
          pos.push(m[0] + p.tx * f, m[1], m[2] + p.tz * f);
          uv.push(((c % 2) + 0.004 + u * 0.992) / 2, 1 - (Math.floor(c / 2) + 0.996 - v * 0.992) / 6);
        }
        idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
        const m = at(p, o, 5.85); B.box(79, COL.dark, [m[0] + p.tx * f * 0.88, m[1], m[2] + p.tz * f * 0.88], [p.tx, p.tz], 0.05, W / 2 + 0.05, H + 0.1);
      });
    }
    // THE SMALL SIGNS, on posts standing on the parapet: [section, side, cell, half width, half height, height]. A side's
    // traffic comes along the line on the - side, back along it on the + side
    const plate = (i, sd, [u0, v0, u1, v1], hw, hh, y) => {
      const p = S[i]; if (!p) return;
      const way = -sd, o = sd * (p.w + 0.15), s = pos.length / 3, f = -way * 0.06, b = at(p, o, H_BAR);
      B.tube(79, COL.galv, b, at(p, o, y + hh * 0.6), 0.035, 6);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const m = at(p, o + (u - 0.5) * 2 * hw * way, y + (v - 0.5) * 2 * hh); pos.push(m[0] + p.tx * f, m[1], m[2] + p.tz * f); uv.push((u0 + (u1 - u0) * u) / 1024, 1 - (v1 + (v0 - v1) * v) / 1536); }
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
      const m = at(p, o, y - hh); B.box(79, COL.galv, [m[0] + p.tx * f * 0.5, m[1], m[2] + p.tz * f * 0.5], [p.tx, p.tz], 0.012, hw, hh * 2);
    };
    const icon = (k) => [k * 256 + 2, 1026, k * 256 + 254, 1278], free = (i, sd) => S[i] && ![-2, 0, 2].some((k) => S[i + k]?.open === sd) && !SOUND.some(([a, b, e]) => e === sd && i > a - 2 && i < b + 2) && S[i].kind === 'air';
    for (const sd of [-1, 1]) {
      for (let i = 12, k = 0; i < S.length; i += 25, k++) if (free(i, sd)) { const c = Math.min(15, k); plate(i, sd, [(c % 8) * 128 + 2, 1282 + (c >> 3) * 128, (c % 8) * 128 + 126, 1406 + (c >> 3) * 128], 0.3, 0.3, 2.05); } // (every 100 m)
      for (const i of [44, 140, 224, 296]) if (free(i, sd)) plate(i, sd, icon(0), 0.55, 0.55, 2.7);
      for (const i of [70, 206, 300]) if (free(i + sd * 3, sd)) plate(i + sd * 3, sd, icon(2), 0.45, 0.45, 2.6);
    }
    for (const i of [104, 112]) plate(i, -1, icon(1), 0.6, 0.6, 2.7); // (traffic coming in ahead)
    for (const [i, sd] of PHONES) {
      const p = S[i], b = at(p, sd * (p.w + 0.13), H_BAR);
      B.box(79, COL.phone, b, [p.tx, p.tz], 0.28, 0.16, 0.62); B.box(79, COL.white, [b[0] - p.nx * sd * 0.165, b[1] + 0.14, b[2] - p.nz * sd * 0.165], [p.tx, p.tz], 0.18, 0.01, 0.34);
      plate(i + 1, sd, icon(3), 0.45, 0.45, 2.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = 'expressway-signs';
    mat.side = THREE.DoubleSide;
    this.group.add(m, B.mesh(mats.struct, 'expressway-gantries'));
  }

  // is this piece of the survey's plain solid the expressway's own (drawn here instead)? P: its three corners. Its
  // deck, sides and soffit, and the walls down from them to the street (its stand-ins for piers and abutments); not a
  // footbridge passing under it, whose top is well below the deck
  covers(P) {
    // (the cutting's old walls, which stood out from its own and hung into the lane beside the tunnel; not a bridge over it)
    for (let k = 0; k < 9; k += 3) { const q = this.at(P[k], P[k + 2], 0.5, false); if (q && q.kind === 'cut' && Math.min(P[1], P[4], P[7]) < q.y0 + 4.6 && Math.min(P[1], P[4], P[7]) > q.y0 - 12) return true; }
    let top = -Infinity;
    for (let k = 0; k < 9; k += 3) {
      let y = null;
      for (const L of (this.first ||= [...this.lines].sort((a, b) => (b.id === 'entry') - (a.id === 'entry')))) { // (that entrance's own solid by its own line, not by the deck far over it)
        // (the nearest section by a coarse walk: sections are 4 m apart)
        let b = null, bd = 1e9;
        for (let i = 0; i < L.s.length; i += 6) { const q = L.s[i], d = (q.x - P[k]) ** 2 + (q.z - P[k + 2]) ** 2; if (d < bd) { bd = d; b = i; } }
        if (bd > 40 * 40) continue;
        for (let i = Math.max(0, b - 6); i <= Math.min(L.s.length - 1, b + 6); i++) {
          const q = L.s[i], dx = P[k] - q.x, dz = P[k + 2] - q.z, al = dx * q.tx + dz * q.tz, o = dx * q.nx + dz * q.nz, h = P[k + 1] - q.y0;
          // (east of Miyamasuzaka the survey lids the whole cut with one wide slab, down to its footings)
          // (and where the slip road comes up beside it, from Dogenzaka-ue on, it lies up to 8 m off the road's own surface
          // and 3 m under it: its edge stood out from under the deck in thin sheets, its walls in the slip road's lane)
          // (over the entrance at Dogenzaka-ue stands the frame of its toll gate, half of it: a hook in the air)
          const east = q.x > 405, slip = q.x > -461 && q.x < -225;
          if (Math.abs(al) < 3 && Math.abs(o) < q.w + (east ? 9 : slip ? 13 : 5) && h > -20 && h < (L.id === 'entry' ? 14 : east || slip ? 6 : 3.2)) { y = h; break; }
        }
        if (y != null) break;
      }
      if (y == null) return false;
      top = Math.max(top, y);
    }
    return top > (P[0] > -461 && P[0] < -332 && P[2] > 360 ? -9 : -4.5); // (the slip road's own solid, on its way down)
  }
  // is this triangle of the survey's road surface (T: its corners) the expressway's own? On its deck, or beside it at its
  // height well over the street
  lays(T, field) {
    const m = [0, 1, 2].map((k) => (T[0][k] + T[1][k] + T[2][k]) / 3), q = this.at(m[0], m[2], 7);
    if (this.over(T)) return true;
    if (!q) return false;
    const h = m[1] - q.y0, on = Math.abs((m[0] - q.x) * q.nx + (m[2] - q.z) * q.nz) < q.w + 0.4;
    if (Math.abs(h) > (on ? 1.2 : 1.6)) return false;
    return on || m[1] > (field(m[0], m[2]) ?? -1e9) + 1.5;
  }
  // a long sliver of the street's that runs up over the slip road's deck from beside it, a few cm above it
  over(T) {
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8 - i; j++) {
      const a = i / 8, b = j / 8, c = 1 - a - b, x = T[0][0] * a + T[1][0] * b + T[2][0] * c, y = T[0][1] * a + T[1][1] * b + T[2][1] * c, z = T[0][2] * a + T[1][2] * b + T[2][2] * c, q = this.at(x, z, -0.1, true);
      if (q && q.up > 1 && Math.abs(y - q.y0) < 0.5) return true;
    }
    return false;
  }
  // the road surface at local (x, z), or null off it (over: how far past its edge still counts, m)
  deckAt(x, z, over = 0) {
    if (!this.index) {
      this.index = new Map();
      for (const L of this.lines) L.s.forEach((q) => { const i0 = Math.floor(q.x / 16), j0 = Math.floor(q.z / 16); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const k = i * 4096 + j, l = this.index.get(k); if (l) l.push(q); else this.index.set(k, [q]); } });
    }
    let best = null, bd = 1e9;
    for (const q of this.index.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []) {
      const dx = x - q.x, dz = z - q.z, al = dx * q.tx + dz * q.tz, a = Math.abs(al), o = Math.abs(dx * q.nx + dz * q.nz);
      if (a < 2.6 && o < q.w + over && a + o * 0.01 < bd) { bd = a + o * 0.01; best = q.y + al * (al > 0 ? q.up1 : q.up0); }
    }
    return best;
  }
  // the section of a line at local (x, z), within `over` m of its edges, or null (slip: only a slip road's, or only the
  // main line's)
  at(x, z, over = 0, slip = null) {
    this.index || this.deckAt(x, z);
    let best = null, bd = 1e9;
    const near = this.index.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
    if (near) for (const q of near) {
      if (slip != null && q.slip !== slip) continue;
      const dx = x - q.x, dz = z - q.z, a = Math.abs(dx * q.tx + dz * q.tz), o = Math.abs(dx * q.nx + dz * q.nz);
      if (a < 2.6 && o < q.w + over && a + o * 0.01 < bd) { bd = a + o * 0.01; best = q; }
    }
    return best;
  }
  // a point just inside an open cutting's wall, put back outside it (null: it is not)
  rim(x, z) {
    const q = this.at(x, z, 0.4, false);
    if (!q || q.kind !== 'cut') return null;
    const o = (x - q.x) * q.nx + (z - q.z) * q.nz, d = q.w + 0.42 - Math.abs(o);
    return d > 0 && d < 3 ? [x + q.nx * Math.sign(o) * d, z + q.nz * Math.sign(o) * d] : null;
  }
  // the ground each side of a section past the square's edge: the street's, coming down to just under the road where the
  // cut runs out and the two are level
  beside(q) {
    if (q.kind === 'tube') return [q.L, q.R];
    return [q.L, q.R].map((v) => { const d = v - q.y, k = Math.min(1, Math.max(0, (d - 0.5) / 1.2)); return q.y - 0.3 + (d + 0.3) * k * k * (3 - 2 * k); });
  }
  // past the square's edge, the street over the tunnel and beside the cut: { y, k: how much of the ground there is it
  // (1 near the line, 0 from ~40 m off) }, or null
  street(x, z) {
    const b = this.beyond?.find((r) => x > r[0] - 30 && x < r[2] + 30 && z > r[1] - 30 && z < r[3] + 30);
    if (!b || !this.hole) return null;
    let q = null, bd = 1e9;
    for (const e of this.past) { const d = (e.x - x) ** 2 + (e.z - z) ** 2; if (d < bd) { bd = d; q = e; } }
    if (!q) return null;
    const dx = x - q.x, dz = z - q.z, o = dx * q.nx + dz * q.nz, a = Math.abs(dx * q.tx + dz * q.tz), out = Math.max(0, Math.abs(o) - q.w - 6), far = Math.max(out / 34, Math.max(0, a - 3) / 34);
    if (far >= 1) return null;
    const u = Math.max(0, Math.min(1, (o + q.w) / (2 * q.w))), t = 1 - far, [L, R] = this.beside(q);
    return { y: L + (R - L) * u, k: t * t * (3 - 2 * t) };
  }
  // is local (x, z) in the cut, open to the sky, where the road runs below the street between its walls?
  inCut(x, z, over = 0) { return this.at(x, z, over)?.kind === 'cut'; }
  // is local (x, z) on the line past the square's edge, open to the sky? (the map's own roads and things stop there)
  openPast(x, z, over = 0) { if (Math.abs(x) < this.half - 14 || x < 0) return false; const q = this.at(x, z, over); return !!q && q.kind !== 'tube'; }
  // down in the cut or the tunnel at height y: { y: the road there, roof: the ceiling over it, or null }; null when
  // (x, z) isn't on it, or y is up on the street over the tunnel
  below(x, z, y) {
    const q = this.at(x, z);
    if (!q || (q.kind !== 'cut' && q.kind !== 'tube')) return null;
    if (q.kind === 'tube' && y > q.y + q.roof - 0.4) return null;
    return { y: this.deckAt(x, z), roof: q.kind === 'tube' ? q.y + q.roof : null };
  }
  // the map's own expressway carries on from the line's two ends: a height y of it at local (x, z), brought there from the
  // end's own height and the way the road slopes there, over as long as it takes to be gentle (over the line itself: its
  // height). lift: how far a road is laid over its height there. This one isn't: past the end it comes in over 40 m, or it
  // stands as a lip across the lanes, with daylight under it
  meet(x, z, y, lift = 0) {
    const on = this.deckAt(x, z, 4);
    if (on != null) return on - lift;
    const S = this.lines[0].s;
    for (const [E, d] of [[S[0], -1], [S[S.length - 1], 1]]) {
      const dx = x - E.x, dz = z - E.z, a = (dx * E.tx + dz * E.tz) * d, o = Math.abs(dx * E.nx + dz * E.nz);
      if (a < -14 || a > 600 || o > 30 + Math.max(0, a) * 0.5) continue;
      const f = Math.max(0, a), from = E.y + E.slope * d * 45 * (1 - Math.exp(-f / 45)), by = y - from;
      return from + by * ease(f / Math.max(220, Math.min(560, Math.abs(by) * 80))) - lift * (1 - ease(f / 40));
    }
    return y;
  }
  // does the map's own road at local (x, z) lie where meet put it: on the line, or on the first 50 m past an end?
  held(x, z) { if (this.deckAt(x, z, 4) != null) return true; const m = this.endAt(x, z); return !!m && m.a < 50 && m.a > -14; }
  // THE LAMPS' LIGHT, AT NIGHT: a warm pool under each, on the deck and up the walls beside it. The square's own pools
  // (lightPools.js) are flat discs 13 m wide: on a road that climbs they cut into it, and a wall stayed black beside them.
  // This is one sheet that lies on the deck, the median and the walls, as bright at each corner as the lamps make it there
  // (by the distance and the angle), so it costs one draw and no light
  glow() {
    const pos = [], col = [], idx = [], H = 8.9, near = new Map();
    for (const l of this.lamps) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = (Math.floor(l[0] / 16) + a) * 4096 + Math.floor(l[2] / 16) + b; (near.get(k) || near.set(k, []).get(k)).push(l); }
    // (n: the way the surface faces; what a lamp gives falls off past 25 m to nothing, so no edge shows)
    const lit = ([x, y, z], n) => { let t = 0; for (const l of near.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []) { const d = [l[0] - x, l[1] - y, l[2] - z], r = Math.hypot(...d), c = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r; if (c > 0) t += c * (H / r) ** 2 * (d[1] / r) * Math.max(0, 1 - (r / 27) ** 4); } return t; };
    const put = (m, n, k) => { const t = Math.min(1, lit(m, n) ** 1.4 * k); pos.push(m[0], m[1], m[2]); col.push(1, 1, 1, t); return t; };
    // a strip between two sections: E its corners across, [offset from q's edge fraction o(q), height], N its facing
    const sheet = (p, q, E, k) => {
      const m = E.length;
      for (const u of [0, 0.5]) {
        const s = pos.length / 3; let t = 0;
        for (const v of [u, u + 0.5]) for (const [f, h, n] of E) { const a = f(p), b = f(q), o = a + (b - a) * v, nx = p.nx + (q.nx - p.nx) * v, nz = p.nz + (q.nz - p.nz) * v; t += put([p.x + (q.x - p.x) * v + nx * o, p.y + (q.y - p.y) * v + h, p.z + (q.z - p.z) * v + nz * o], n ? [nx * n, 0, nz * n] : [0, 1, 0], k); }
        if (t < 0.01) { pos.length = s * 3; col.length = s * 4; continue; }
        for (let i = 0; i < m - 1; i += 1) { if (E[i][3]) continue; const a = s + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, d, a, d, c); }
      }
    };
    for (const L of this.lines) {
      const narrow = L.s[0].h < 4;
      for (let i = 0; i + 1 < L.s.length; i++) {
        const p = L.s[i], q = L.s[i + 1];
        if (p.kind === 'cut' || p.kind === 'tube' || p.w < 0.15) continue;
        const D = []; for (let k = 0; k <= 10; k++) D.push([(e) => e.w * (k / 5 - 1), 0.045, 0]);
        if (narrow && Math.min(p.gap, q.gap) < NOSE + 0.9 && p.gap > 0.02) { const u = L.side || 1, E = [[(e) => -u * (e.w + Math.max(0, e.gap)), 0.045, 0], [(e) => -u * e.w, 0.045, 0]]; sheet(p, q, u > 0 ? E : E.reverse(), 1); } // (the gore)
        sheet(p, q, D, 1);
        for (const sd of [-1, 1]) {
          if (!this.open(L, p, sd) && !(narrow && !i)) {
            const run = !narrow && SOUND.find(([f, t, e]) => e === sd && i >= f + 2 && i < t - 2);
            sheet(p, q, [[(e) => sd * (e.w - 0.02), 0.32, -sd], [(e) => sd * (e.w - 0.02), H_BAR, -sd, run ? 0 : 1], ...(run ? [[(e) => sd * (e.w + 0.05), H_BAR + 0.8, -sd], [(e) => sd * (e.w + 0.05), H_BAR + 1.65, -sd]] : [])], 2.4);
          }
          if (!narrow) sheet(p, q, [[() => sd * 0.2, 0.26, sd], [() => sd * 0.14, H_MED, sd]], 2.4);
        }
      }
    }
    // (the picture's alpha says what is ground (post/ink.js): left as it is)
    this.glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.74, 0.47), vertexColors: true, transparent: true, opacity: 0, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const g = new THREE.BufferGeometry(), m = (this.glowMesh = new THREE.Mesh(g, this.glowMat));
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    m.name = 'expressway-glow'; m.frustumCulled = false; m.renderOrder = 4; m.visible = false;
    this.group.add(m);
  }

  // the line's two ends, as the map's own expressway meets them: { e: which, a: how far on past the end, o: how far across }
  // of local (x, z) near one, or null
  endAt(x, z) {
    const S = this.lines[0].s;
    for (let e = 0; e < 2; e++) {
      const E = e ? S[S.length - 1] : S[0], d = e ? 1 : -1, dx = x - E.x, dz = z - E.z;
      const a = (dx * E.tx + dz * E.tz) * d, o = dx * E.nx + dz * E.nz;
      if (a > -60 && a < 120 && Math.abs(o) < E.h + 14) return { e, a, o, E, d };
    }
    return null;
  }
  // the map's line of it runs up to 7 m off the survey's, and is another width: where the one ended and the other began
  // they stood side by side. Its place across the road eased onto the survey's over the last 90 m (width: what the map's
  // covers at each end, [from, to], found by osmLayer.js). Local (x, z) → [x, z]
  ease(x, z) {
    const m = this.ends?.length ? this.endAt(x, z) : null, W = m && this.ends[m.e];
    if (!W) return null;
    const k = Math.min(1, Math.max(0, m.a / 90)), w = 1 - k * k * (3 - 2 * k), u = (m.o - W[0]) / (W[1] - W[0]);
    if (u < -0.6 || u > 1.6 || w <= 0) return null;
    const v = Math.max(0, Math.min(1, u)), to = -m.E.h + 2 * m.E.h * v + (m.o - (W[0] + (W[1] - W[0]) * v)), by = (to - m.o) * w;
    return [x + m.E.nx * by, z + m.E.nz * by];
  }
  // a place to put a car on the road surface near local (x, z) at height y: the middle of the lanes going its way
  // (yaw: 0 north, clockwise; on the left, as Japan drives), or null when that isn't on the expressway
  laneAt(x, z, y, yaw) {
    const d = this.deckAt(x, z, 1);
    if (d == null || Math.abs(d - y) > 2.5) return null;
    let best = null, bd = 1e9;
    for (const L of this.lines) for (const q of L.s) { const r = (q.x - x) ** 2 + (q.z - z) ** 2; if (r < bd && Math.abs(q.y - y) < 3) { bd = r; best = q; } }
    if (!best) return null;
    const dir = Math.sin(yaw) * best.tx - Math.cos(yaw) * best.tz < 0 ? -1 : 1, o = best.h < 4 ? 0 : -dir * best.h * 0.5;
    return { x: best.x + best.nx * o, y: best.y, z: best.z + best.nz * o, yaw: Math.atan2(best.tx * dir, -best.tz * dir) };
  }
  update(x, z, hour, wet = 0) {
    for (const l of this.lod) { const d = Math.hypot(l.x - x, l.z - z); l.fine.visible = d < l.far; const c = d < 260; if (l.main.castShadow !== c) l.main.castShadow = c; }
    const night = hour < 6 || hour > 18, on = hour < 5.5 || hour > 18.5 ? 1 : hour < 6.5 ? 6.5 - hour : hour > 17.5 ? hour - 17.5 : 0;
    this.glowMesh.visible = on > 0; this.glowMat.opacity = 0.3 * on * (1 - 0.4 * wet);
    this.signMat.color.setScalar(night ? 0.8 : 0.95);
  }
}
function add(m, p, d) { return [m[0] + p.tx * d, m[1], m[2] + p.tz * d]; }

// the signs' faces, 2 x 4 cells of 512 x 256: Japan's expressway green with white lettering, and amber matrix boards
function signTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1536;
  const g = c.getContext('2d'), F = "'Hiragino Sans','Yu Gothic','Meiryo','Noto Sans JP',sans-serif";
  const text = (t, x, y, s, w = 800, col = '#fff', al = 'left') => { g.font = `${w} ${s}px ${F}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y, 460); };
  const shield = (t, x, y) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, 78, 78, 16); g.fill(); text(t, x + 39, y + 42, t.length > 1 ? 40 : 56, 900, '#0b6b3a', 'center'); };
  const arrow = (x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -46); g.lineTo(34, -4); g.lineTo(13, -4); g.lineTo(13, 44); g.lineTo(-13, 44); g.lineTo(-13, -4); g.lineTo(-34, -4); g.fill(); g.restore(); };
  const green = [
    ['渋谷', 'Shibuya', '出口 500m', '3', -0.7], ['池尻・三軒茶屋', 'Ikejiri / Sangen-jaya', '', '3', 0], ['都心環状線', 'Inner Circular Route', '', 'C1', 0],
    ['東名・用賀', 'Tomei / Yoga', '', '3', 0], null, null, ['六本木・霞が関', 'Roppongi / Kasumigaseki', '', '3', 0], ['トンネル', 'Tunnel', 'ライト点灯', '3', 0],
  ];
  green.forEach((G, k) => {
    g.save(); g.translate((k % 2) * 512, (k >> 1) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip();
    if (G) {
      g.fillStyle = '#0e7a45'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.roundRect(9, 9, 494, 238, 18); g.stroke();
      shield(G[3], 30, 34); arrow(452, 74, G[4]);
      text(G[0], G[0].length > 5 ? 126 : 126, 76, G[0].length > 5 ? 42 : 66, 900); text(G[1], 32, 150, 38, 700); if (G[2]) { g.fillStyle = '#ffd21a'; g.fillRect(28, 180, 300, 54); text(G[2], 178, 208, 40, 900, '#15161a', 'center'); }
    } else {
      g.fillStyle = '#101216'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#3a3f47'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 246);
      const L = k === 4 ? ['渋谷線 順調', '谷町JCT 6分'] : ['速度落とせ', '合流注意'];
      text(L[0], 256, 84, 68, 900, '#ffb02a', 'center'); text(L[1], 256, 174, 62, 900, k === 4 ? '#6cf08a' : '#ff5a4a', 'center');
      g.fillStyle = 'rgba(16,18,22,0.5)'; for (let i = 0; i < 512; i += 6) g.fillRect(i, 0, 2, 256); for (let i = 0; i < 256; i += 6) g.fillRect(0, i, 512, 2);
    }
    g.restore();
  });
  // the small ones: the route's shield, a lane coming in, the limit, the telephone; then the kilometre plates
  const R = (k, f) => { g.save(); g.translate(k * 256, 1024); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); f(); g.restore(); };
  R(0, () => { g.fillStyle = '#0e7a45'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.roundRect(12, 12, 232, 232, 34); g.stroke(); text('渋谷線', 128, 66, 58, 900, '#fff', 'center'); text('3', 128, 168, 140, 900, '#fff', 'center'); });
  R(1, () => { g.fillStyle = '#ffc91f'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#17181c'; g.lineWidth = 10; g.beginPath(); g.roundRect(12, 12, 232, 232, 26); g.stroke(); g.lineWidth = 26; g.lineCap = 'butt'; g.beginPath(); g.moveTo(148, 216); g.lineTo(148, 84); g.stroke(); g.lineWidth = 20; g.beginPath(); g.moveTo(74, 216); g.quadraticCurveTo(78, 150, 142, 120); g.stroke(); g.fillStyle = '#17181c'; g.beginPath(); g.moveTo(148, 36); g.lineTo(184, 92); g.lineTo(112, 92); g.fill(); });
  R(2, () => { g.fillStyle = '#e9ebec'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#d8262c'; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 88, 0, 7); g.fill(); text('60', 128, 134, 118, 900, '#1b4fa0', 'center'); });
  R(3, () => { g.fillStyle = '#0e7a45'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.roundRect(12, 12, 232, 232, 34); g.stroke(); text('SOS', 128, 92, 92, 900, '#fff', 'center'); text('非常電話', 128, 184, 48, 900, '#fff', 'center'); });
  for (let k = 0; k < 16; k++) { const x = (k % 8) * 128, y = 1280 + (k >> 3) * 128; g.fillStyle = '#0e7a45'; g.fillRect(x, y, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, 114, 114); text((4.9 - k * 0.1).toFixed(1), x + 64, y + 68, 62, 900, '#fff', 'center'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
