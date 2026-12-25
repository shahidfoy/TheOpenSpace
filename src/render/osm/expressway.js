import * as THREE from 'three';
import { StructMesh } from './structMesh.js';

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
  orange: 0xf07a35, lampW: 0xffe9c4, lampP: 0xff4f9a, lampC: 0x4fd8ff, kerb: 0xcfccc2,
};
const H_BAR = 0.95, T_BAR = 0.24, DEEP = 2.35;

export class Expressway {
  // data: expressway.json; ground(x, z): the zone's ground there; mats: { struct, mark }
  constructor(data, ground, mats, quality = 'high', half = 700) {
    this.half = half; // (the surveyed square's half side, m)
    this.group = new THREE.Group();
    this.group.name = 'plateau-expressway';
    // (the ground beside the line where the survey has none just there: as at the nearest place it does)
    for (const L of data.lines) for (const k of [9, 11, 12]) {
      const v = L.s.map((q) => q[k]);
      L.s.forEach((q, i) => { if (q[k] > -900 || Math.abs(q[0]) < half - 70 || (k === 9 && q[0] > 0)) return; for (let d = 1; d < 40; d++) { const a = v[i - d], b = v[i + d]; if (a > -900 || b > -900) { q[k] = a > -900 ? a : b; break; } } });
    }
    const tails = this.merge(data.lines);
    this.lines = data.lines.map((L) => ({ ...L, s: L.s.map((q, i) => this.section(q, i * L.step, ground)) }));
    this.lines.forEach((L, l) => L.s.forEach((q, i) => { q.slip = l > 0; q.tail = tails.get(l) && i >= tails.get(l)[0] ? tails.get(l)[1] : 0; }));
    for (const { s } of this.lines) s.forEach((q, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; q.slope = (b.y - a.y) / Math.max(1, b.s - a.s); });
    // (the middle of the carriageways, eased where the median starts and stops)
    for (const { s } of this.lines) { let c = s.map((q) => (q.m0 + q.m1) / 2); for (let k = 0; k < 12; k++) c = c.map((v, i) => ((c[i - 1] ?? v) + 2 * v + (c[i + 1] ?? v)) / 4); s.forEach((q, i) => { q.c = c[i]; }); }
    this.solids = [];
    this.lights = []; // (where its lamps shine: on the deck, and on the street from the strips under it)
    this.lod = [];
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
  }
  // a slip road comes in beside the road it joins as a lane of its own, which runs on along it and narrows away over 50 m
  // (the survey's stopped dead ten metres before that road widens, its barriers ending in the air either side of a hole).
  // Adds those sections to each slip road; line → [the first of them, the side the other road is on]
  merge([main, ...slips]) {
    const out = new Map(), n = 12;
    slips.forEach(({ s }, l) => {
      const e = s[s.length - 1], M = main.s; let k = 0;
      M.forEach((q, i) => { if (Math.hypot(q[0] - e[0], q[2] - e[2]) < Math.hypot(M[k][0] - e[0], M[k][2] - e[2])) k = i; });
      const m = M[k], o = (e[0] - m[0]) * -m[4] + (e[2] - m[2]) * m[3], sd = Math.sign(o), end = M[k + n];
      if (!end || Math.abs(o) > 20 || Math.abs(e[1] - m[1]) > 1 || e[3] * m[3] + e[4] * m[4] < 0.9) return;
      const rim = (q) => (sd > 0 ? q[6] : -q[5]), far = Math.abs(o) + (e[6] - e[5]) / 2;
      out.set(l + 1, [s.length, -sd]);
      for (let i = 1; i <= n; i++) {
        const q = M[k + i], u = i / n, w = Math.max(0.12, far + (rim(end) - far) * u * u * (3 - 2 * u) - rim(q)), c = sd * (rim(q) + w / 2);
        s.push([q[0] - q[4] * c, q[1], q[2] + q[3] * c, q[3], q[4], -w / 2, w / 2, 0, 0, -999, -999, q[11], q[12]]);
      }
    });
    return out;
  }
  // no barrier at section q's edge on side sd: the other line is there
  open(line, q, sd) { return q.tail ? sd === q.tail : this.joined(line, q.x + q.nx * q.h * sd, q.y, q.z + q.nz * q.h * sd); }
  section([x, y, z, tx, tz, l, r, m0, m1, g, over, gl, gr], s, ground) {
    const nx = -tz, nz = tx, h = (r - l) / 2, side = (sd, v) => { const q = v > -900 ? v : ground(x + nx * sd * (h + 3), z + nz * sd * (h + 3)); return q == null ? y - 8 : q; };
    const L = side(-1, gl), R = side(1, gr), under = g > -900 ? g : Math.min(L, R);
    // (in a tunnel: its ceiling, under the street over it by a slab)
    if (over > -900) return { x, y, z, tx, tz, nx, nz, h, m0, m1, g: y, L, R, s, up: 0, over, roof: Math.min(5.2, over - y - 1), kind: 'tube' };
    return { x, y, z, tx, tz, nx, nz, h, m0, m1, g: under, L, R, s, up: y - under, kind: y - Math.max(L, R) < -0.5 || (y - Math.min(L, R) < 0.3 && g < -900) ? 'cut' : y - under < 4.6 ? 'bank' : 'air' };
  }
  // is this point of a line's edge inside the other line (where the slip road joins)?
  joined(line, x, y, z) {
    for (const L of this.lines) if (L !== line) for (const q of L.s) if (Math.hypot(q.x - x, q.z - z) < q.h + 1.2 && Math.abs(q.y - y) < 2.2) return true;
    return false;
  }

  run(line, a, b, B, F, K) {
    const S = line.s, narrow = S[0].h < 4;
    const at = (q, o, dy) => [q.x + q.nx * o, q.y + dy, q.z + q.nz * o];
    // a strip along the line: across it from (o0, dy0) to (o1, dy1) at either end; it faces (fo across, fy up)
    const strip = (M, kind, col, p, q, e0, e1, fo, fy, sd = 0, vv = null) => {
      const [o0, d0, o1, d1] = e0, [r0, c0, r1, c1] = e1, len = Math.hypot(o1 - o0, d1 - d0), v = vv || [0, len, 0, len];
      M.poly(kind, col, [[...at(p, o0, d0), p.s, v[0]], [...at(q, r0, c0), q.s, v[2]], [...at(q, r1, c1), q.s, v[3]], [...at(p, o1, d1), p.s, v[1]]], [p.nx * fo, fy, p.nz * fo], sd);
    };
    const same = (e) => [e, e];
    for (let i = a; i < b; i++) {
      const p = S[i], q = S[i + 1], air = p.kind === 'air' && q.kind === 'air', low = (k) => k === 'cut' || k === 'tube', tube = p.kind === 'tube' && q.kind === 'tube', cut = !tube && low(p.kind) && low(q.kind);
      const zone = Math.floor(i / 20);
      for (const sd of [-1, 1]) {
        const hp = p.h * sd, hq = q.h * sd;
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
        if (narrow && i < 2) { if (!i) for (let k = 0; k < 3; k++) F.tube(79, k === 1 ? COL.dark : COL.yellow, [at(q, hq + sd * 0.12, 0)[0], p.y + k * 0.3, at(q, hq + sd * 0.12, 0)[2]], [at(q, hq + sd * 0.12, 0)[0], p.y + (k + 1) * 0.3, at(q, hq + sd * 0.12, 0)[2]], 0.3, 8); continue; } // (none at the slip road's foot: it opens on to the street, a cushion drum before each barrier)
        // the barrier: a sloped foot, its face, its top, its outside down over the edge beam
        strip(B, 91, COL.barrier, p, q, ...O(-0.18, 0, 0, 0.35), -sd, 0.5);
        strip(B, 91, COL.barrier, p, q, ...O(0, 0.35, 0.02, H_BAR), -sd, 0, 0, [0.35, H_BAR, 0.35, H_BAR]);
        strip(B, 91, COL.barrier, p, q, ...O(0.02, H_BAR, T_BAR, H_BAR), 0, 1);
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
        // the sound wall: long stretches of it on one side, then the other, open between (the view of the city)
        const wall = !narrow && air && ((zone + (sd > 0 ? 2 : 0)) % 4 < 2) && i % 20 < 19;
        if (wall) {
          const o = T_BAR / 2, h1 = 2.6, h2 = 3.6;
          strip(B, 92, COL.louvre, p, q, ...O(o - 0.05, H_BAR, o - 0.05, h1), -sd, 0, zone);
          strip(B, 92, COL.louvre, p, q, ...O(o + 0.05, H_BAR, o + 0.05, h1), sd, 0, zone);
          strip(B, 94, COL.clear, p, q, ...O(o - 0.02, h1, o - 0.32, h2), -sd, 0); strip(B, 94, COL.clear, p, q, ...O(o + 0.02, h1, o - 0.28, h2), sd, 0);
          B.box(79, COL.post, at(p, hp + sd * o, H_BAR), [p.tx, p.tz], 0.07, 0.11, h1 - H_BAR + 0.05);
        } else if (i % 2 === 0) { // a hand rail on short posts
          F.box(79, COL.post, at(p, hp + sd * 0.12, H_BAR), [p.tx, p.tz], 0.04, 0.04, 0.32);
        }
        if (!wall) { strip(F, 79, COL.white, p, q, ...O(0.07, H_BAR + 0.34, 0.17, H_BAR + 0.34), 0, 1); strip(F, 79, COL.white, p, q, ...O(0.17, H_BAR + 0.34, 0.17, H_BAR + 0.27), sd, 0); strip(F, 79, COL.white, p, q, ...O(0.07, H_BAR + 0.34, 0.07, H_BAR + 0.27), -sd, 0); }
      }
      if (tube) { // its ceiling, and a pair of lamps every other section
        strip(B, 74, COL.slab, p, q, [-p.h, p.roof, p.h, p.roof], [-q.h, q.roof, q.h, q.roof], 0, -1, 0);
        if (i % 2 === 0) for (const k of [-0.45, 0.45]) F.box(96, COL.lampW, at(p, k * p.h, p.roof - 0.12), [p.tx, p.tz], 0.9, 0.16, 0.1, { bottom: true });
      }
      if ((p.kind === 'tube') !== (q.kind === 'tube')) this.portal(p.kind === 'tube' ? p : q, p.kind === 'tube' ? 1 : -1, B, F, at);
      // the middle: a low barrier on the median
      if (p.m1 - p.m0 > 0.2 && q.m1 - q.m0 > 0.2) {
        const c0 = p.c, c1 = q.c;
        for (const sd of [-1, 1]) strip(B, 91, COL.barrier, p, q, [c0 + sd * 0.28, 0, c0 + sd * 0.12, 0.8], [c1 + sd * 0.28, 0, c1 + sd * 0.12, 0.8], sd, 0.2);
        strip(B, 91, COL.barrier, p, q, [c0 - 0.12, 0.8, c0 + 0.12, 0.8], [c1 - 0.12, 0.8, c1 + 0.12, 0.8], 0, 1);
        if (i % 2 === 0) F.box(79, i % 4 ? COL.orange : COL.edge, at(p, c0, 0.8), [p.tx, p.tz], 0.05, 0.09, 0.42);
      }
      // (where a slip road joins, the survey's surface stops short of the edge in places: paved under it)
      if (!narrow) for (const sd of [-1, 1]) if ([-6, -3, 0, 3].some((k) => S[i + k] && this.open(line, S[i + k], sd))) this.pave([at(p, sd * (p.h - 3), -0.05), at(p, sd * (p.h + 0.15), -0.05), at(q, sd * (q.h + 0.15), -0.05), at(q, sd * (q.h - 3), -0.05)]);
      // the paint: edge lines, a dashed lane line down each carriageway, expansion joints
      if (!narrow) {
        const line2 = (o0, o1, w) => strip(K, 79, COL.white, p, q, [o0 - w, 0.035, o0 + w, 0.035], [o1 - w, 0.035, o1 + w, 0.035], 0, 1);
        for (const sd of [-1, 1]) {
          if (i % 3 === 0 || !this.open(line, p, sd)) line2(sd * (p.h - 0.7), sd * (q.h - 0.7), 0.08); // (broken where the slip road's lane runs beside it)
          const cp = p.c, cq = q.c;
          line2(cp + sd * 0.75, cq + sd * 0.75, 0.08);
          if (i % 5 < 2) line2((sd * (p.h - 0.7) + cp + sd * 0.75) / 2, (sd * (q.h - 0.7) + cq + sd * 0.75) / 2, 0.07);
        }
        if (air && i % 8 === 0) K.poly(79, COL.dark, [at(p, -p.h, 0.03), at(p, p.h, 0.03), [...add(at(p, p.h, 0.03), p, 0.3)], [...add(at(p, -p.h, 0.03), p, 0.3)]], [0, 1, 0]);
      }
      if (narrow) {
        for (const sd of [-1, 1]) if (i > 1 && !this.open(line, p, sd) && q.h > 0.6) strip(K, 79, COL.white, p, q, [sd * (p.h - 0.35) - 0.07, 0.065, sd * (p.h - 0.35) + 0.07, 0.065], [sd * (q.h - 0.35) - 0.07, 0.065, sd * (q.h - 0.35) + 0.07, 0.065], 0, 1);
        this.pave([at(p, -p.h, 0.03), at(p, p.h, 0.03), at(q, q.h, 0.03), at(q, -q.h, 0.03)]);
        if (!p.tail) this.gore(line, p, q, K, at);
      }
      if (air) this.underside(line, i, p, q, B, F, strip, at, narrow);
      // lamps, alternating sides: a tapering post outside the barrier, its arm over the lanes
      if (!narrow && i % 8 === 4 && p.kind !== 'cut' && p.kind !== 'tube') {
        const sd = (i / 4) % 4 === 1 ? 1 : -1, o = sd * (p.h + T_BAR + 0.12), base = at(p, o, -0.1), top = at(p, o, 8.4), tip = at(p, sd * (p.h - 2.3), 9.1);
        if (!this.joined(line, base[0], base[1], base[2])) {
          B.tube(79, COL.edge, base, top, 0.09, 6); B.tube(79, COL.edge, top, tip, 0.06, 5);
          const T = [-p.nx * sd, -p.nz * sd];
          this.lights.push([tip[0], p.y, tip[2]]);
          B.box(79, COL.dark, [tip[0], tip[1] - 0.02, tip[2]], T, 0.55, 0.16, 0.12);
          F.poly(96, COL.lampW, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => [tip[0] + T[0] * u * 0.5 - T[1] * w * 0.13, tip[1] - 0.03, tip[2] + T[1] * u * 0.5 + T[0] * w * 0.13]), [0, -1, 0]);
        }
      }
      // something to bump into: the barriers, 4 sections at a time
      if (i % 4 === 0) {
        const e = S[Math.min(S.length - 1, i + 4)];
        for (const sd of [-1, 1]) {
          // (none across the mouth where the slip road joins: any of the stretch's sections on the other line)
          if ([0, 1, 2, 3, 4].some((k) => { const s = S[Math.min(S.length - 1, i + k)]; return this.open(line, s, sd); })) continue;
          const f = narrow && !i ? S[2] : p, A = at(f, f.h * sd, 0), Bq = at(f, (f.h + 0.3) * sd, 0), C = at(e, (e.h + 0.3) * sd, 0), D = at(e, e.h * sd, 0), top = tube ? p.roof : cut ? 3 : H_BAR;
          // (rail: its road side first, then outward: EarthCar.collide)
          this.solids.push({ rail: true, ring: [A[0], A[2], D[0], D[2], C[0], C[2], Bq[0], Bq[2]], y0: Math.min(p.y, e.y) - 0.3, y1: Math.max(p.y, e.y) + top });
        }
      }
    }
    for (const P of line.piers || []) if (P[0] >= a && P[0] < b) this.pier(S[P[0]], P, B, F, at);
    void same;
  }

  // where the slip road comes up beside the expressway, the wedge between the two: paved, and hatched in white (it was a
  // slit you looked down through on to the street)
  gore(line, p, q, K, at) {
    const M = this.lines.find((L) => L !== line)?.s;
    if (!M) return;
    const edge = (e) => { // the slip road's edge toward the other road, and that road's edge beside it
      let m = null, bd = 1e9; for (const c of M) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d < bd) { bd = d; m = c; } }
      const sd = (m.x - e.x) * e.nx + (m.z - e.z) * e.nz > 0 ? 1 : -1, a = at(e, sd * e.h, 0), al = (a[0] - m.x) * m.tx + (a[2] - m.z) * m.tz, o = (a[0] - m.x) * m.nx + (a[2] - m.z) * m.nz, b = at(m, Math.sign(o) * m.h, al * (m.slope || 0));
      return { a, b: [b[0] + m.tx * al, b[1], b[2] + m.tz * al], gap: Math.abs(o) - m.h, dy: Math.abs(a[1] - m.y) };
    };
    const A = edge(p), Q = edge(q);
    if (A.gap > 1.6 || Q.gap > 1.6 || (A.gap < 0.02 && Q.gap < 0.02) || A.dy > 1.6 || Q.dy > 1.6) return;
    const mix = (u, v, y) => [0, 1, 2].map((k) => (A.a[k] * (1 - v) + A.b[k] * v) * (1 - u) + (Q.a[k] * (1 - v) + Q.b[k] * v) * u + (k === 1 ? y : 0));
    this.pave([mix(0, -0.05, 0.01), mix(1, -0.05, 0.01), mix(1, 1.05, 0.01), mix(0, 1.05, 0.01)]);
    if (A.gap > 0.35) for (const u of [0, 0.5]) K.poly(79, COL.white, [mix(u, 0.05, 0.05), mix(u + 0.12, 0.05, 0.05), mix(u + 0.32, 0.95, 0.05), mix(u + 0.2, 0.95, 0.05)], [0, 1, 0]);
  }

  // a piece of road of its own (surface() draws it, plateau.js lays wheels on it)
  pave(q) { (this.paved ||= []).push(q); }

  underside(line, i, p, q, B, F, strip, at, narrow) {
    const ip = Math.min(1.3, p.h * 0.4), iq = Math.min(1.3, q.h * 0.4);
    const G = narrow && q.h < 1.2 ? [] : narrow ? [[0, 1.5]] : [[-0.68, 1.5], [-0.24, 0.9], [0.24, 0.9], [0.68, 1.5]]; // girders: [share of the half width, breadth]
    strip(B, 74, COL.slab, p, q, [-p.h + ip, -1.02, p.h - ip, -1.02], [-q.h + iq, -1.02, q.h - iq, -1.02], 0, -1, 0);
    for (const [k, w] of G) {
      const o = k * p.h, r = k * q.h, d = w > 1 ? DEEP : DEEP - 0.5;
      for (const sd of [-1, 1]) strip(B, 90, k === 0 || Math.abs(k) > 0.5 ? COL.steel : COL.steelD, p, q, [o + sd * w * 0.5, -1.0, o + sd * w * 0.42, -d], [r + sd * w * 0.5, -1.0, r + sd * w * 0.42, -d], sd, 0, k);
      strip(B, 90, COL.steelD, p, q, [o - w * 0.42, -d, o + w * 0.42, -d], [r - w * 0.42, -d, r + w * 0.42, -d], 0, -1, k);
    }
    // a cross frame every 8 m, and under every other one a strip light (warm, or the street's pink and cyan)
    if (i % 2 === 0) F.box(90, COL.steelD, at(p, 0, -1.75), [p.tx, p.tz], 0.13, p.h * (narrow ? 0.5 : 0.68), 0.5, { bottom: true });
    if (!narrow && i % 4 === 0) {
      const col = [COL.lampW, COL.lampP, COL.lampW, COL.lampC][(i / 4) % 4];
      if (i % 8 === 0) this.lights.push([p.x + p.nx * 6 * (i % 16 ? 1 : -1), p.g, p.z + p.nz * 6 * (i % 16 ? 1 : -1)]);
      for (const k of [-0.46, 0.46]) F.box(96, col, at(p, k * p.h, -1.9), [p.tx, p.tz], 0.08, 0.9, 0.09, { bottom: true });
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
    const h = p.h - 1.2, hs = Math.max(1.6, ...legs.map(Math.abs)) + (legs.length > 1 ? 1.6 : 0.6), T = 1.15, yt = -DEEP, yb = yH, ye = -DEEP - 0.75;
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
    const top = Math.max(p.L, p.R, p.over) - p.y + 1.1, w = p.h + 0.6, hh = p.roof, face = [p.tx * way, 0, p.tz * way];
    const rect = (M, kind, col, o0, o1, d0, d1, out = 0, sd = 0) => M.poly(kind, col, [[o0, d0], [o1, d0], [o1, d1], [o0, d1]].map(([o, d]) => { const m = at(p, o, d); return [m[0] + p.tx * way * out, m[1], m[2] + p.tz * way * out, o + 30, d]; }), face, sd);
    rect(B, 75, COL.louvre, -w, w, hh, top, 0.1, 6);
    rect(B, 79, COL.orange, -w, w, hh, hh + 0.35, 0.14);
    for (let o = -p.h + 1; o < p.h; o += 2) rect(F, 96, COL.lampW, o - 0.6, o + 0.6, hh + 0.5, hh + 0.66, 0.14);
    // the lip's underside, back to the ceiling, and a parapet for the street above
    const q = [-w, w].map((o) => at(p, o, hh)), out = 0.14 * way;
    B.poly(79, COL.orange, [q[0], q[1], [q[1][0] + p.tx * out, q[1][1], q[1][2] + p.tz * out], [q[0][0] + p.tx * out, q[0][1], q[0][2] + p.tz * out]], [0, -1, 0]);
    B.box(91, COL.barrier, at(p, 0, top - 1.1), [p.nx, p.nz], w, 0.16, 1.1);
  }

  // past the surveyed square its road surfaces stop: the line's own, drawn by the world's road shader like the rest,
  // and paving beside the open cut, where the terrain is cut away in a rectangle round it (this.hole: x0, z0, x1, z1)
  surface(mats) {
    const pos = [], uv = [], rd = [], jn = [], kind = [], mg = [], col = [], idx = [];
    const put = (m, k) => { const w = k >= 3; pos.push(...m); uv.push(w ? 8 : 0.5, (m[0] + m[2]) * 0.7071); rd.push(3, 30, 1, 13); jn.push(0, 0); kind.push(k); mg.push(0, 0); col.push(1, 1, 1); };
    const quad = (a, b, c, d, k) => { const s = pos.length / 3; for (const m of [a, b, c, d]) put(m, k); const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; if (up) idx.push(s, s + 1, s + 2, s, s + 2, s + 3); else idx.push(s, s + 2, s + 1, s, s + 3, s + 2); };
    const S = this.lines[0].s, at = (q, o, y) => [q.x + q.nx * o, y, q.z + q.nz * o], out = (q) => Math.abs(q.x) > this.half - 3 || Math.abs(q.z) > this.half - 3;
    let H = null;
    this.past = S.filter((q) => q.x > this.half - 3 && q.kind !== 'air'); // (its sections under or level with the street out there)
    this.beyond = []; // (the boxes the line covers past the square's edges: where the map's roads give way to it)
    for (const e of [S.filter((q) => q.x > this.half - 3), S.filter((q) => q.x < 3 - this.half)]) if (e.length) this.beyond.push([Math.min(...e.map((q) => q.x)) - 4, Math.min(...e.map((q) => q.z)) - 22, Math.max(...e.map((q) => q.x)) + 4, Math.max(...e.map((q) => q.z)) + 22]);
    for (let i = 0; i + 1 < S.length; i++) {
      const p = S[i], q = S[i + 1];
      if (!out(p) && !out(q)) continue;
      quad(at(p, -p.h, p.y), at(p, p.h, p.y), at(q, q.h, q.y), at(q, -q.h, q.y), 0);
      if (p.kind === 'tube' && q.kind === 'tube' || p.x < 0) continue; // (the ground is cut away from the tunnel's mouth to where the road is up level with it)
      H ||= [1e9, 1e9, -1e9, -1e9];
      for (const e of [p, q]) for (const o of [-e.h - 0.3, e.h + 0.3]) { const m = at(e, o, 0); H[0] = Math.min(H[0], m[0]); H[1] = Math.min(H[1], m[2]); H[2] = Math.max(H[2], m[0]); H[3] = Math.max(H[3], m[2]); }
      const [pl, pr] = this.beside(p), [ql, qr] = this.beside(q);
      quad(at(p, -p.h - 7, pl - 0.05), at(p, -p.h - 0.3, pl - 0.05), at(q, -q.h - 0.3, ql - 0.05), at(q, -q.h - 7, ql - 0.05), 3);
      quad(at(p, p.h + 0.3, pr - 0.05), at(p, p.h + 7, pr - 0.05), at(q, q.h + 7, qr - 0.05), at(q, q.h + 0.3, qr - 0.05), 3);
    }
    for (const e of this.paved || []) quad(...e, 0);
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
      for (const o of [-p.h - 0.36, p.h + 0.36]) B.tube(79, COL.edge, at(p, o, -0.2), at(p, o, 7.4), 0.16, 8);
      for (const [d, e] of [[6.2, -0.4], [6.2, 0.4], [7.2, -0.4], [7.2, 0.4]]) { const m = at(p, -p.h - 0.36, d), n = at(p, p.h + 0.36, d); B.tube(79, COL.edge, [m[0] + p.tx * e, m[1], m[2] + p.tz * e], [n[0] + p.tx * e, n[1], n[2] + p.tz * e], 0.07, 6); }
      for (let o = -p.h; o < p.h; o += 1.1) for (const e of [-0.4, 0.4]) { const m = at(p, o, 6.2), n = at(p, o + 1.1, 7.2); B.tube(79, COL.edge, [m[0] + p.tx * e, m[1], m[2] + p.tz * e], [n[0] + p.tx * e, n[1], n[2] + p.tz * e], 0.03, 4); }
      const n = cells.length, W = n > 1 ? 3.4 : 4.6, H = W / 2;
      cells.forEach((c, k) => {
        const o = lane + (k - (n - 1) / 2) * (W + 0.25), f = -way * 0.62, s = pos.length / 3;
        // (right to left as its reader sees it: they look along way · t)
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const m = at(p, o + (u - 0.5) * W * way, 5.9 + v * H);
          pos.push(m[0] + p.tx * f, m[1], m[2] + p.tz * f);
          uv.push(((c % 2) + 0.004 + u * 0.992) / 2, 1 - (Math.floor(c / 2) + 0.996 - v * 0.992) / 4);
        }
        idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
        const m = at(p, o, 5.85); B.box(79, COL.dark, [m[0] + p.tx * f * 0.88, m[1], m[2] + p.tz * f * 0.88], [p.tx, p.tz], 0.05, W / 2 + 0.05, H + 0.1);
      });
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
    let top = -Infinity;
    for (let k = 0; k < 9; k += 3) {
      let y = null;
      for (const L of this.lines) {
        // (the nearest section by a coarse walk: sections are 4 m apart)
        let b = null, bd = 1e9;
        for (let i = 0; i < L.s.length; i += 6) { const q = L.s[i], d = (q.x - P[k]) ** 2 + (q.z - P[k + 2]) ** 2; if (d < bd) { bd = d; b = i; } }
        if (bd > 40 * 40) continue;
        for (let i = Math.max(0, b - 6); i <= Math.min(L.s.length - 1, b + 6); i++) {
          const q = L.s[i], dx = P[k] - q.x, dz = P[k + 2] - q.z, al = dx * q.tx + dz * q.tz, o = dx * q.nx + dz * q.nz, h = P[k + 1] - q.y;
          // (east of Miyamasuzaka the survey lids the whole cut with one wide slab, down to its footings)
          // (and where the slip road comes up beside it, from Dogenzaka-ue on, it lies up to 8 m off the road's own surface
          // and 3 m under it: its edge stood out from under the deck in thin sheets, its walls in the slip road's lane)
          const east = q.x > 405, slip = q.x > -461 && q.x < -332;
          if (Math.abs(al) < 3 && Math.abs(o) < q.h + (east ? 9 : slip ? 13 : 5) && h > -20 && h < (east || slip ? 6 : 3.2)) { y = h; break; }
        }
        if (y != null) break;
      }
      if (y == null) return false;
      top = Math.max(top, y);
    }
    return top > (P[0] > -461 && P[0] < -332 && P[2] > 360 ? -9 : -4.5); // (the slip road's own solid, on its way down)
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
      if (a < 2.6 && o < q.h + over && a + o * 0.01 < bd) { bd = a + o * 0.01; best = q.y + al * q.slope; }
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
      if (a < 2.6 && o < q.h + over && a + o * 0.01 < bd) { bd = a + o * 0.01; best = q; }
    }
    return best;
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
    const dx = x - q.x, dz = z - q.z, o = dx * q.nx + dz * q.nz, a = Math.abs(dx * q.tx + dz * q.tz), out = Math.max(0, Math.abs(o) - q.h - 6), far = Math.max(out / 34, Math.max(0, a - 3) / 34);
    if (far >= 1) return null;
    const u = Math.max(0, Math.min(1, (o + q.h) / (2 * q.h))), t = 1 - far, [L, R] = this.beside(q);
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
  // the map's own expressway carries on from the line's two ends: a height y of it at local (x, z), brought to within
  // a gentle climb of the end's own height (over the line itself: its height)
  meet(x, z, y) {
    const on = this.deckAt(x, z, 4);
    if (on != null) return on;
    const S = this.lines[0].s;
    for (const [E, d] of [[S[0], -1], [S[S.length - 1], 1]]) {
      const dx = x - E.x, dz = z - E.z, a = (dx * E.tx + dz * E.tz) * d, o = Math.abs(dx * E.nx + dz * E.nz);
      if (a < -14 || a > 600 || o > 30 + Math.max(0, a) * 0.5) continue;
      const lim = Math.max(0, a) * 0.045;
      return Math.max(E.y - lim, Math.min(E.y + lim, y));
    }
    return y;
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
  update(x, z, hour) {
    for (const l of this.lod) { const d = Math.hypot(l.x - x, l.z - z); l.fine.visible = d < l.far; const c = d < 260; if (l.main.castShadow !== c) l.main.castShadow = c; }
    const night = hour < 6 || hour > 18;
    this.signMat.color.setScalar(night ? 0.8 : 0.95);
  }
}
function add(m, p, d) { return [m[0] + p.tx * d, m[1], m[2] + p.tz * d]; }

// the signs' faces, 2 x 4 cells of 512 x 256: Japan's expressway green with white lettering, and amber matrix boards
function signTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
