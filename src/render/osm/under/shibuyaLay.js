// SHIBUYA'S OWN STATION LAID IN A TILE: the plan (shibuya.js) turned into the tile's metres and given to the builder of the stations
// (concourse.js). The square lies across two map tiles, and the platform and the long passage run over the edge between them, so
// each tile lays what is in it (and what is just past its edge, for the light) and both get the same heights: they are the survey's
import { TILE_EDGE as LAP } from './field.js';
import { OPEN } from './plan.js';
import { LINES5, between5, NUMBERS, inEast, TRACKS5, ENDS, LEVEL5, RAIL5, HIGH, FLOORS, landings, stairs, rises5, pit, barriers5, lifts5, trackOf5, spread, doorways5, VOID } from './shibuyaEast.js';
import { PRECINCT, PLATFORM, LEVEL_FROM, RAIL, FLOOR, RISE, within, walks, upper, lower, between, rises, barriers, deep, lifts, trackOf, LINES, beyond, doorways, ARCADE } from './shibuya.js';

const cut = (P, k, f) => { const a = P[k], b = P[k + 1], l = (u, v) => u + (v - u) * f; return { x: l(a.x, b.x), z: l(a.z, b.z), s: l(a.s, b.s) }; };

export class ShibuyaLay {
  // zone: the survey's square, standing and with its height known; local(x, z), scene(x, z): between the scene and the tile; S: the tile's side
  constructor({ zone, local, scene, S }) {
    const g = zone.group.position; this.S = S; this.off = zone.off;
    this.to = (x, z) => local(x + g.x, z + g.z); this.of = (x, z) => { const v = scene(x, z); return [v.x - g.x, v.z - g.z]; };
  }
  // is any of it in this tile?
  get here() { const [a, b, c, d] = [[0, 0], [this.S, 0], [this.S, this.S], [0, this.S]].map((p) => this.of(...p)), xs = [a, b, c, d].map((p) => p[0]), zs = [a, b, c, d].map((p) => p[1]); return Math.min(...xs) < PLATFORM[1] + 10 && Math.max(...xs) > PRECINCT[0] && Math.min(...zs) < PRECINCT[3] && Math.max(...zs) > PRECINCT[1]; }
  // the tile east of the edge: all of shibuyaEast.js is in it
  get east() { return this.of(0, 0)[0] > 100; }
  // the two middle tracks of the deep station, a train's width further apart (tracks as railways.js has them, before anything is built on them)
  room(TN) {
    for (const T of TN) { let s = 0, moved = false; const Q = T.P.map((p) => { const [x, z] = this.of(p.x, p.z), q = spread(x, z); if (q[0] === x && q[1] === z) return null; moved = true; return this.to(...q); }); if (!moved) continue;
      T.P.forEach((p, i) => { if (Q[i]) [p.x, p.z] = Q[i]; if (i) { const o = T.P[i - 1]; s += Math.hypot(p.x - o.x, p.z - o.z); } p.s = s; }); }
  }
  line(P) { return P.map((p) => this.to(...p)); }
  get lines() { return LINES; }
  // the two tracks among the tunnels TN, each put together from its pieces from west to east: { P, own: the pieces }, or null
  tracks(TN) {
    return [0, 1].map((k) => {
      const own = TN.filter((T) => trackOf(T.P.map((p) => this.of(p.x, p.z))) === k), X = (p) => this.of(p.x, p.z)[0]; if (!own.length) return null;
      const L = own.map((T) => (X(T.P[0]) < X(T.P[T.P.length - 1]) ? T.P : T.P.slice().reverse())).sort((a, b) => X(a[0]) - X(b[0])), P = [];
      for (const Q of L) for (const p of Q) { const l = P[P.length - 1]; if (l && X(p) < X(l) + 0.3) continue; P.push({ x: p.x, z: p.z, s: l ? l.s + Math.hypot(p.x - l.x, p.z - l.z) : 0 }); }
      return { P, own };
    });
  }
  // they run level by the platform: told as the heights of the tiles round about are (tieTracks.js), so that all else gives way to it
  level(TN, want) {
    for (const T of TN) { const k = trackOf5(T.P.map((p) => this.of(p.x, p.z))); if (k < 0) continue;
      // (its trains run one way only: 5 and 6 north, for Ikebukuro, 3 and 4 south, for Yokohama)
      T.way = (this.of(T.P[T.P.length - 1].x, T.P[T.P.length - 1].z)[1] > this.of(T.P[0].x, T.P[0].z)[1]) === k > 1 ? 1 : -1;
      const W = want.get(T) || T.P.map(() => null); T.P.forEach((p, i) => { const [, z] = this.of(p.x, p.z); if (z > LEVEL5[0] && z < LEVEL5[1]) W[i] = RAIL5 + this.off; }); want.set(T, W); }
    for (const T of TN) { if (trackOf(T.P.map((p) => this.of(p.x, p.z))) < 0) continue; const W = want.get(T) || T.P.map(() => null);
      T.P.forEach((p, i) => { const [x, z] = this.of(p.x, p.z); if (x > LEVEL_FROM[0] && x < LEVEL_FROM[1] && Math.abs(z) < 24) W[i] = RAIL + this.off; }); want.set(T, W); }
  }
  // the platform's stretch of track 2 (the north one) in this tile, and how far off track 1 is all along it
  platform(TN, normals) {
    const [A, B] = this.tracks(TN); if (!A || !B) return null;
    const X = (p) => this.of(p.x, p.z)[0], inn = (p) => X(p) > PLATFORM[0] && X(p) < PLATFORM[1] && p.x > -LAP && p.x < this.S + LAP, P = []; // (LAP: a hair over the edge, so that no gap is left there)
    for (let k = 0; k < A.P.length; k++) {
      const p = A.P[k], q = A.P[k + 1]; if (inn(p)) P.push({ x: p.x, z: p.z, s: p.s }); if (!q) continue;
      const F = [[X(p) - PLATFORM[0], X(q) - PLATFORM[0]], [X(p) - PLATFORM[1], X(q) - PLATFORM[1]], [p.x + LAP, q.x + LAP], [p.x - this.S - LAP, q.x - this.S - LAP]].filter(([a, b]) => a * b < 0).map(([a, b]) => a / (a - b)).sort((a, b) => a - b);
      for (const f of F) { const m = cut(A.P, k, f), [x] = this.of(m.x, m.z); if (x > PLATFORM[0] - 0.01 && x < PLATFORM[1] + 0.01 && m.x > -LAP - 0.01 && m.x < this.S + LAP + 0.01) P.push(m); }
    }
    if (P.length < 3) return null;
    const N = normals(P), gap = P.map((q, i) => { let b = null; for (let v = 0; v + 1 < B.P.length; v++) { const a = B.P[v], e = B.P[v + 1], dx = e.x - a.x, dz = e.z - a.z, f = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1))), ox = a.x + dx * f - q.x, oz = a.z + dz * f - q.z, d = Math.hypot(ox, oz); if (!b || d < b.d) b = { d, o: ox * N[i][0] + oz * N[i][1] }; } return b; });
    const side = Math.sign(gap[P.length >> 1].o) || 1, zx = P.map(X), up = Math.sign(zx[P.length - 1] - zx[0]), len = P[P.length - 1].s - P[0].s;
    // (where each stair's foot is along it: those in this tile, and the one at its very end)
    const R = []; for (const r of rises) { const k = zx.findIndex((x, i) => i + 1 < zx.length && (x - r.x) * (zx[i + 1] - r.x) <= 0), end = Math.abs(r.x - PLATFORM[0]) < 0.1 && [0, zx.length - 1].find((i) => Math.abs(zx[i] - r.x) < 0.3);
      if (end !== undefined && end !== false) R.push({ s: end ? len : 0, way: r.way * up, to: r.to && this.to(...r.to) }); else if (k >= 0) { const f = (r.x - zx[k]) / (zx[k + 1] - zx[k] || 1); R.push({ s: P[k].s + (P[k + 1].s - P[k].s) * f - P[0].s, way: r.way * up, to: r.to && this.to(...r.to) }); } }
    return { own: [...A.own, ...B.own], rails: [A.P, B.P], doors: [0, 1].map((k) => doorways(k).map((p) => this.to(...p))), sides: LINES.map((q) => q.colour), P, N, y: P.map(() => RAIL + this.off), side, lanes: [P.map(() => 0), gap.map((g) => g.d)], rises: R, open: [0, P.length - 1].filter((i) => P[i].x < 0.5 || P[i].x > this.S - 0.5), mid: Math.min(...zx) < 87 && Math.max(...zx) > 87 };
  }
  // is (x, z, y) in that hall, for the tile west of the edge, which has the same tracks some way on but nothing of the hall? (its tubes would stand on the platform)
  hallOver(x, z, y) { if (this.east || Math.abs(y - RAIL5 - this.off) > 3) return null; const [X, Z] = this.of(x, z); return Z > ENDS[0] && Z < ENDS[1] && between5(X, Z) ? (this.beside ||= { cuts: [] }) : null; }
  // the hall of the two islands under it all, along track 6 from north to south: the same as platform(), and where its stairs are
  islands(TN, normals) {
    if (!this.east) return null;
    const Z = (p) => this.of(p.x, p.z)[1], L = TRACKS5.map((_, k) => {
      const own = TN.filter((T) => trackOf5(T.P.map((p) => this.of(p.x, p.z))) === k), P = [];
      for (const Q of own.map((T) => (Z(T.P[0]) < Z(T.P[T.P.length - 1]) ? T.P : T.P.slice().reverse())).sort((a, b) => Z(a[0]) - Z(b[0]))) for (const p of Q) { const l = P[P.length - 1]; if (l && Z(p) < Z(l) + 0.3) continue; P.push({ x: p.x, z: p.z, s: l ? l.s + Math.hypot(p.x - l.x, p.z - l.z) : 0 }); }
      return { P, own };
    });
    if (L.some(({ P }) => P.length < 9 || Z(P[0]) > ENDS[0] - 5 || Z(P[P.length - 1]) < ENDS[1] - 5)) return null;
    const P = [], A = L[0].P; for (let k = 0; k < A.length; k++) { const p = A[k], q = A[k + 1], a = Z(p); if (a > ENDS[0] && a < ENDS[1]) P.push(p); if (q) for (const e of ENDS) if ((a - e) * (Z(q) - e) < 0) P.push(cut(A, k, (e - a) / (Z(q) - a))); }
    const N = normals(P), off = (B) => P.map((q, i) => { let b = null; for (let v = 0; v + 1 < B.length; v++) { const a = B[v], e = B[v + 1], dx = e.x - a.x, dz = e.z - a.z, f = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1))), ox = a.x + dx * f - q.x, oz = a.z + dz * f - q.z, d = Math.hypot(ox, oz); if (!b || d < b.d) b = { d, o: ox * N[i][0] + oz * N[i][1] }; } return b; });
    const lanes = L.slice(1).map((q) => off(q.P)), side = Math.sign(lanes[2][P.length >> 1].o) || 1, along = ([x, z]) => { let b = null; P.forEach((p, i) => { const q = P[i + 1]; if (!q) return; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, f = ((x - p.x) * dx + (z - p.z) * dz) / l, d = Math.max(0, -f, f - l) + Math.hypot(p.x - x, p.z - z) * 1e-3; if (!b || d < b.d) b = { d, s: p.s + Math.max(0, Math.min(l, f)) - P[0].s }; }); return b.s; };
    return { tracks: L.map((q) => q.own), rails: L.map((q) => q.P), doors: L.map((_, k) => doorways5(k).map((p) => this.to(...p))), voids: [this.line(VOID)], P, N, y: P.map(() => RAIL5 + this.off), side, lanes: [P.map(() => 0), ...lanes.map((G) => G.map((g) => g.d))], rises: rises5.map((r) => ({ s: along(this.to(...r.p)), way: r.way, on: r.on, exits: r.exits })) };
  }
  // where along the Hanzomon line's platform (its P) the stair down to the change of lines has its top step, and which way it lies from its foot
  downs(P, to) {
    if (!this.east) return []; const X = P.map((p) => this.of(p.x, p.z)[0]), k = X.findIndex((x, i) => i + 1 < X.length && (x - pit.x) * (X[i + 1] - pit.x) <= 0); if (k < 0) return [];
    const f = (pit.x - X[k]) / (X[k + 1] - X[k] || 1); return [{ s: P[k].s + (P[k + 1].s - P[k].s) * f - P[0].s, way: pit.way * Math.sign(X[X.length - 1] - X[0]), to, says: [{ arrow: 2, line: LINES5.west }, { arrow: 2, line: LINES5.east }] }];
  }
  // the storeys of the east side under U: { H, B4 }, or null
  deeper(U) { if (!this.east) return null; const out = {}; for (const k of ['H', 'B4']) { out[k] = U.storey(HIGH[k] + this.off); out[k].fine = out[k].deepLook = true; out[k].halls.push({ P: [this.to(200, 70), this.to(240, 140)], hw: 0, holes: [], name: '渋谷', en: 'Shibuya' }); } return out; }
  // the long passage's storey under U
  storey(U) { const L = U.storey(FLOOR.B2 + this.off); L.fine = this.east; L.tiledLook = true; return L; }
  // which of the map's passages and ways in the planner still has to do with, here
  walks(list) { const west = this.of(0, 0)[0] < 0; return [...list.filter((w) => { const i = (w.pts.length >> 2) * 2; const [x, z] = this.of(w.pts[i], w.pts[i + 1]); return !(within(x, z) || inEast(x, z) || (west && within(x - 20, z))); }), ...walks.concat(this.east ? landings : []).map((P) => ({ pts: this.line(P).flat(), level: -1, layer: -1, landing: landings.includes(P) })).filter((w) => w.pts.some((v, i) => i % 2 === 0 && v > 0 && v < this.S))]; }
  gates(list) { return list.filter((q) => { const [x, z] = this.of(q.x, q.z); return (!within(x, z) && !inEast(x, z)) || /^A/.test(q.no || '') || (this.east && NUMBERS.includes(q.no)); }); }
  // the real floors, and the stairs between them, once the planner's passages and ways up are known. line: whose trains run below
  // more: { H, B4 }, the deeper ones
  floors(U, L, line, guards, more = null, deep = null) {
    U.far = 420; if (!this.east) U.arcade = this.line(ARCADE); const inn = ([x, z], m = 0) => x > -m && z > -m && x < this.S + m && z < this.S + m;
    for (const [F, list] of [[U.field, upper], [L.field, lower]]) for (const { ring, line: P, hw } of list) if (ring) F.fill(this.line(ring)); else F.put(this.line(P), hw);
    L.beyond = beyond.map(({ at, exit }) => ({ at: this.to(...at), exit })).filter(({ at }) => inn(at)).map(({ at, exit }) => ({ x: at[0], z: at[1], exit }));
    if (more) {
      const at = { B1: U, B2: L, ...more };
      for (const [k, list] of Object.entries(FLOORS)) for (const { ring, line: P, hw } of list) if (ring) at[k].field.fill(this.line(ring)); else at[k].field.put(this.line(P), hw);
      for (const q of stairs) at[q.from].between(at[q.to], { m: this.to(...q.m), to: this.to(...q.at), line: q.to === 'B2' ? [...line, ...deep] : deep }, guards);
    }
    for (const b of between) { if (more && b.join) continue; const m = this.to(...b.m); if (inn(m)) U.between(L, { m, to: this.to(...b.to), line, join: b.join }, guards); }
  }
  // straight down from the street: stairs of the lower storey's own
  deep(L, surf) {
    for (const q of deep) { const m = this.to(...q.m), e = this.to(...q.to), l = Math.hypot(e[0] - m[0], e[1] - m[1]), u = [(e[0] - m[0]) / l, (e[1] - m[1]) / l]; if (m[0] < 5 || m[0] > this.S - 5) continue;
      const g = [surf(...m), surf(m[0] + u[0] * OPEN, m[1] + u[1] * OPEN)], y1 = L.field.y(...e), run = (g[0] - y1) / RISE; L.field.put([[m[0] + u[0] * (run - 0.5), m[1] + u[1] * (run - 0.5)], [m[0] + u[0] * (run + 3), m[1] + u[1] * (run + 3)], this.to(112, 18)], 2.2);
      L.wells.push({ no: q.no, m, u, run, hw: 1.6, c0: -0.4, y0: g[0], y1, g }); }
  }
  barriers() { return [...barriers, ...(this.east ? barriers5 : [])].filter((B) => B.P.some((p) => { const [x] = this.to(...p); return x > 0 && x < this.S; })).map((B) => ({ ...B, P: this.line(B.P) })); }
  lifts() { return [...lifts, ...(this.east ? lifts5 : [])].map((q) => { const p = this.to(...q.at), e = this.to(q.at[0] + q.t[0], q.at[1] + q.t[1]); return { no: q.no, x: p[0], z: p[1], t: [e[0] - p[0], e[1] - p[1]] }; }).filter((q) => q.x > 5 && q.x < this.S - 5); }
  // (at: whose; the long passage's, if not said)
  strips(at = 'B2') { return [...(at === 'B2' ? lower : []), ...(this.east ? FLOORS[at] : [])].filter((q) => q.line).map((q) => ({ P: this.line(q.line), hw: q.hw })); }
}
