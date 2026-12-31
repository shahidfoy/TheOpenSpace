// SHIBUYA'S OWN STATION LAID IN A TILE: the plan (shibuya.js) turned into the tile's metres and given to the builder of the stations
// (concourse.js). The square lies across two map tiles, and the platform and the long passage run over the edge between them, so
// each tile lays what is in it (and what is just past its edge, for the light) and both get the same heights: they are the survey's
import { TILE_EDGE as LAP } from './field.js';
import { OPEN } from './plan.js';
import { PRECINCT, PLATFORM, LEVEL_FROM, RAIL, FLOOR, RISE, within, walks, upper, lower, between, rises, barriers, deep, lifts, trackOf, LINES, beyond } from './shibuya.js';

const cut = (P, k, f) => { const a = P[k], b = P[k + 1], l = (u, v) => u + (v - u) * f; return { x: l(a.x, b.x), z: l(a.z, b.z), s: l(a.s, b.s) }; };

export class ShibuyaLay {
  // zone: the survey's square, standing and with its height known; local(x, z), scene(x, z): between the scene and the tile; S: the tile's side
  constructor({ zone, local, scene, S }) {
    const g = zone.group.position; this.S = S; this.off = zone.off;
    this.to = (x, z) => local(x + g.x, z + g.z); this.of = (x, z) => { const v = scene(x, z); return [v.x - g.x, v.z - g.z]; };
  }
  // is any of it in this tile?
  get here() { const [a, b, c, d] = [[0, 0], [this.S, 0], [this.S, this.S], [0, this.S]].map((p) => this.of(...p)), xs = [a, b, c, d].map((p) => p[0]), zs = [a, b, c, d].map((p) => p[1]); return Math.min(...xs) < PLATFORM[1] + 10 && Math.max(...xs) > PRECINCT[0] && Math.min(...zs) < PRECINCT[3] && Math.max(...zs) > PRECINCT[1]; }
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
    return { own: [...A.own, ...B.own], P, N, y: P.map(() => RAIL + this.off), side, lanes: [P.map(() => 0), gap.map((g) => g.d)], rises: R, open: [0, P.length - 1].filter((i) => P[i].x < 0.5 || P[i].x > this.S - 0.5), mid: Math.min(...zx) < 87 && Math.max(...zx) > 87 };
  }
  // the long passage's storey under U
  storey(U) { return U.storey(FLOOR.B2 + this.off); }
  // which of the map's passages and ways in the planner still has to do with, here
  walks(list) { const west = this.of(0, 0)[0] < 0; return [...list.filter((w) => { const i = (w.pts.length >> 2) * 2; const [x, z] = this.of(w.pts[i], w.pts[i + 1]); return !(within(x, z) || (west && within(x - 20, z))); }), ...walks.map((P) => ({ pts: this.line(P).flat(), level: -1, layer: -1 })).filter((w) => w.pts.some((v, i) => i % 2 === 0 && v > 0 && v < this.S))]; }
  gates(list) { return list.filter((q) => { const [x, z] = this.of(q.x, q.z); return !within(x, z) || /^A/.test(q.no || ''); }); }
  // the real floors, and the stairs between them, once the planner's passages and ways up are known. line: whose trains run below
  floors(U, L, line, guards) {
    U.far = 420; const inn = ([x, z], m = 0) => x > -m && z > -m && x < this.S + m && z < this.S + m;
    for (const [F, list] of [[U.field, upper], [L.field, lower]]) for (const { ring, line: P, hw } of list) if (ring) F.fill(this.line(ring)); else F.put(this.line(P), hw);
    L.beyond = beyond.map(({ at, exit }) => ({ at: this.to(...at), exit })).filter(({ at }) => inn(at)).map(({ at, exit }) => ({ x: at[0], z: at[1], exit }));
    for (const b of between) { const m = this.to(...b.m); if (inn(m)) U.between(L, { m, to: this.to(...b.to), line, join: b.join }, guards); }
  }
  // straight down from the street: stairs of the lower storey's own
  deep(L, surf) {
    for (const q of deep) { const m = this.to(...q.m), e = this.to(...q.to), l = Math.hypot(e[0] - m[0], e[1] - m[1]), u = [(e[0] - m[0]) / l, (e[1] - m[1]) / l]; if (m[0] < 5 || m[0] > this.S - 5) continue;
      const g = [surf(...m), surf(m[0] + u[0] * OPEN, m[1] + u[1] * OPEN)], y1 = L.field.y(...e), run = (g[0] - y1) / RISE; L.field.put([[m[0] + u[0] * (run - 0.5), m[1] + u[1] * (run - 0.5)], [m[0] + u[0] * (run + 3), m[1] + u[1] * (run + 3)], this.to(112, 18)], 2.2);
      L.wells.push({ no: q.no, m, u, run, hw: 1.6, c0: -0.4, y0: g[0], y1, g }); }
  }
  barriers() { return barriers.filter((B) => B.P.some((p) => { const [x] = this.to(...p); return x > 0 && x < this.S; })).map((B) => ({ ...B, P: this.line(B.P) })); }
  lifts() { return lifts.map((q) => { const p = this.to(...q.at), e = this.to(q.at[0] + q.t[0], q.at[1] + q.t[1]); return { no: q.no, x: p[0], z: p[1], t: [e[0] - p[0], e[1] - p[1]] }; }).filter((q) => q.x > 5 && q.x < this.S - 5); }
  strips() { return lower.filter((q) => q.line).map((q) => ({ P: this.line(q.line), hw: q.hw })); }
}
