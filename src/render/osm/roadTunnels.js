import * as THREE from 'three';
import { Bin } from './overRoad.js';
import { DEEP, ROOM, BESIDE, descent, lower } from './tunnelPlan.js';
import { gpuOnly } from '../lean.js';
import { liftFeet } from './hallCut.js';
import { Passages, place } from './passages.js';

// THE ROAD TUNNELS, built where tunnelPlan.js found them: the open cut between its walls, the headwall where the roof
// begins, the tube with its lamps, and the road right through. Also what they are to whoever is down there: where feet and
// tyres rest, how much room is over them, the walls. (The ground over a cut is left out by railCuts.js.)
const LIFT = 0.12, CEIL = ROOM, GRADE = 0.06, CELL = 16;
const C = { wall: [0.36, 0.35, 0.33], pale: [0.47, 0.455, 0.42], cap: [0.3, 0.3, 0.29], tile: [0.5, 0.49, 0.45], band: [0.62, 0.3, 0.04], dim: [0.2, 0.195, 0.185], dark: [0.09, 0.088, 0.085], kerb: [0.3, 0.3, 0.3], light: [1, 0.86, 0.62], amber: [0.62, 0.36, 0.05], black: [0.02, 0.02, 0.022] };

// The heights of a tile's tunnel roads, m, in its own frame. ground(x, z); start(x, z): how high the street is that comes to
// a cut there (null: as the ground has it). At the tile's edge it lies as deep as a tunnel does under the ground there, which
// the tile next door reads the same
// → each way gets y, and dep (how far that is under the ground)
const dirAt = (w, i) => { const a = Math.max(0, i - 1), b = Math.min(w.run.length - 1, i + 1), x = w.pts[b * 2] - w.pts[a * 2], z = w.pts[b * 2 + 1] - w.pts[a * 2 + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
const beside = (w, i, o, j) => { const [ax, az] = dirAt(w, i), [bx, bz] = dirAt(o, j); return Math.abs(ax * bx + az * bz) > 0.8 && Math.abs((w.pts[i * 2 + 1] - o.pts[j * 2 + 1]) * bx - (w.pts[i * 2] - o.pts[j * 2]) * bz) > BESIDE; };
// Through a hill it doesn't climb with the hill: at the tile's edge, how much lower for that, from the ground along that edge
// (the tile next door sees the same)
const inHill = (ground, x, z, S, g) => { let low = g; const side = Math.min(x, S - x) < Math.min(z, S - z); for (let d = -900; d <= 900; d += 45) { const p = Math.max(0, Math.min(S, (side ? z : x) + d)); low = Math.min(low, (side ? ground(x < S / 2 ? 0 : S, p) : ground(p, z < S / 2 ? 0 : S)) + Math.abs(p - (side ? z : x)) * 0.015); } return Math.max(0, g - low - 12); };
export function settle(given, ground, start = () => null, S = 0) {
  const N = [], node = new Map(), E = [], ways = given.map((w) => ({ ...w })); // (its own: the tile may be built again on finer ground while this stands)
  const add = (cap) => N.push({ cap, y: cap, fix: false, by: [] }) - 1;
  for (const w of ways) {
    const n = w.run.length, P = w.pts; w.g = Float32Array.from({ length: n }, (_, i) => ground(P[i * 2], P[i * 2 + 1])); w.v = [];
    // the way down at either end: straight from the street to the roof, whatever the ground does between. Into a hillside
    // it hardly has to go down at all
    const D = w.ends.map((e, k) => {
      if (!e.R) return null;
      const at = (s) => { const r = k ? w.total - s : s; let i = 1; while (i < n - 1 && w.run[i] < r) i++; const u = Math.max(0, Math.min(1, (r - w.run[i - 1]) / (w.run[i] - w.run[i - 1] || 1))); return w.g[i - 1] + (w.g[i] - w.g[i - 1]) * u; };
      const g0 = at(0), g1 = at(e.R); let hill = Infinity; for (let s = e.R + 8; s <= e.R + 24; s += 4) hill = Math.min(hill, s < w.total ? at(s) : g1);
      const f = Math.max(0, Math.min(1, 1 - (hill - g1) / DEEP)), q = k ? n - 1 : 0, y0 = start(P[q * 2], P[q * 2 + 1]) ?? g0 + LIFT;
      return { R: e.R, y: (s) => y0 + (g1 + LIFT - y0) * Math.min(1, s / e.R) - descent(s, e.R) * f };
    });
    w.down = D;
    for (let i = 0; i < n; i++) {
      const s0 = w.run[i], s1 = w.total - s0, d = D[0] && s0 <= D[0].R ? D[0].y(s0) : D[1] && s1 <= D[1].R ? D[1].y(s1) : null;
      const end = i === 0 ? w.ends[0] : i === n - 1 ? w.ends[1] : null, id = end && !end.R ? end.id : null;
      let v = id != null ? node.get(id) : undefined; const cap = w.g[i] - DEEP - 0.3 - lower(w.layer) - (end?.edge && S ? inHill(ground, P[i * 2], P[i * 2 + 1], S, w.g[i]) : 0);
      if (v === undefined) { v = add(cap); if (id != null) node.set(id, v); } else N[v].cap = N[v].y = Math.min(N[v].cap, cap);
      if (d != null) { N[v].cap = N[v].y = d; N[v].fix = true; }
      if (end?.edge) N[v].fix = true;
      w.v.push(v);
      if (i) { const l = Math.max(0.1, w.run[i] - w.run[i - 1]); E.push([w.v[i - 1], v, l]); N[w.v[i - 1]].by.push(v, l); N[v].by.push(w.v[i - 1], l); }
    }
  }
  // two that part or come together keep to one height for as long as they lie side by side: a slip road that climbed at once
  // stood across the lanes it had just left
  ways.forEach((w, a) => { for (const b of w.joins || []) {
    const o = ways[b]; if (b <= a || !o) continue;
    for (let i = 0; i < w.run.length; i++) {
      const x = w.pts[i * 2], z = w.pts[i * 2 + 1]; let j = -1, bd = Infinity;
      for (let q = 0; q < o.run.length; q++) { const d = Math.hypot(o.pts[q * 2] - x, o.pts[q * 2 + 1] - z); if (d < bd) { bd = d; j = q; } }
      if (j < 0 || w.v[i] === o.v[j] || bd > 12) continue;
      const p = Math.max(0, j - 1), n = Math.min(o.run.length - 1, j + 1), ex = o.pts[n * 2] - o.pts[p * 2], ez = o.pts[n * 2 + 1] - o.pts[p * 2 + 1], l = Math.hypot(ex, ez) || 1, off = ((z - o.pts[j * 2 + 1]) * ex - (x - o.pts[j * 2]) * ez) / l, along = Math.abs(((x - o.pts[j * 2]) * ex + (z - o.pts[j * 2 + 1]) * ez) / l);
      if (along > 3.5 || Math.abs(off) > (off > 0 ? o.hi[j] : o.lo[j]) + w.hw + 0.3) continue;
      // (one that has only just left the street, on its own way down, doesn't have the other up there with it: by Berlin's main
      // station that came up through a crossing)
      if ([[w, i], [o, j]].some(([q, e]) => N[q.v[e]].fix && q.g[e] + LIFT - N[q.v[e]].y < DEEP - 1.2) && !(N[w.v[i]].fix && N[o.v[j]].fix)) continue;
      E.push([w.v[i], o.v[j], 0.5]); N[w.v[i]].by.push(o.v[j], 0.5); N[o.v[j]].by.push(w.v[i], 0.5);
    }
  } });
  let hold = GRADE * 1.25;
  const relax = () => {
    for (const q of N) { q.held = false; if (!q.fix) q.y = q.cap; }
    // under the ground all along, and never steeper than GRADE where it can be helped
    for (let it = 0, on = true; on && it < 400; it++) { on = false; for (const [a, b, l] of it & 1 ? E : E.slice().reverse()) { const A = N[a], B = N[b], d = GRADE * l; if (!B.fix && B.y > A.y + d + 1e-3) { B.y = A.y + d; on = true; } if (!A.fix && A.y > B.y + d + 1e-3) { A.y = B.y + d; on = true; } } }
    // (nor down from a mouth: over a valley it stays up)
    for (let it = 0, on = true; on && it < 400; it++) { on = false; for (const [a, b, l] of it & 1 ? E : E.slice().reverse()) { const A = N[a], B = N[b], d = hold * l; if (!B.fix && B.y < A.y - d - 1e-3 && (A.fix || A.held)) { B.y = A.y - d; B.held = on = true; } if (!A.fix && A.y < B.y - d - 1e-3 && (B.fix || B.held)) { A.y = B.y - d; A.held = on = true; } } }
    for (let it = 0; it < 60; it++) for (const q of N) if (!q.fix && q.by.length) { let t = 0, m = 0; for (let i = 0; i < q.by.length; i += 2) { const k = 1 / q.by[i + 1]; t += N[q.by[i]].y * k; m += k; } q.y = q.held ? t / m : Math.min(Math.max(q.cap, q.y), t / m); }
  };
  relax();
  // (down a hill steeper than that its roof came up through the street, as under Hong Kong's Pedder Street: there it goes down as steeply as it must)
  for (const more of [0.14, 0.25]) if (N.some((q) => !q.fix && q.y > q.cap + 0.6)) { hold = more; relax(); }
  // one that passes under another: lower still. Where the way down is too short for that, the two are let run at one height
  // instead, as one wide tunnel or an underground crossing (w.level): half a storey apart, the wall of each stood in the other
  const over = []; // [the lower, its point, the upper, its point]
  ways.forEach((w, a) => ways.forEach((o, b) => {
    if (o.layer <= w.layer || o === w) return;
    for (let i = 0; i < w.run.length; i++) for (let j = 0; j < o.run.length; j++) {
      if (Math.hypot(w.pts[i * 2] - o.pts[j * 2], w.pts[i * 2 + 1] - o.pts[j * 2 + 1]) > w.hw + o.hw + 1 || beside(w, i, o, j)) continue;
      if (w.joins?.includes(b) && [0, w.total].some((s) => Math.abs(w.run[i] - s) < 70)) continue;
      over.push([a, i, b, j]);
    }
  }));
  for (const q of N) q.cap0 = q.cap;
  const level = new Set();
  for (let turn = 0; over.length && turn < 4; turn++) {
    for (const q of N) q.cap = q.cap0;
    if (turn) relax();
    for (let deep = 0, on = true; on && deep < 3; deep++) {
      on = false;
      for (const [a, i, b, j] of over) { if (level.has(`${a},${b}`)) continue; const h = N[ways[b].v[j]].y - CEIL - 0.9, q = N[ways[a].v[i]]; if (!q.fix && q.cap > h + 0.01) { q.cap = h; on = true; } }
      if (on) relax();
    }
    const more = new Set(over.filter(([a, i, b, j]) => !level.has(`${a},${b}`) && N[ways[a].v[i]].y > N[ways[b].v[j]].y - CEIL - 0.4).map(([a, , b]) => `${a},${b}`));
    if (!more.size) break;
    // (not close to the tile's edge: there each has the height the tile next door gives it, and it needs the way to get to it)
    const free = (w, i) => !(w.ends[0].edge && w.run[i] < 70) && !(w.ends[1].edge && w.total - w.run[i] < 70);
    for (const [a, i, b, j] of over) if (more.has(`${a},${b}`) && free(ways[a], i) && free(ways[b], j)) { const v = ways[a].v[i], u = ways[b].v[j]; E.push([v, u, 0.5]); N[v].by.push(u, 0.5); N[u].by.push(v, 0.5); }
    for (const k of more) { level.add(k); const [a, b] = k.split(',').map(Number); (ways[a].level ||= []).push(b); (ways[b].level ||= []).push(a); }
    if (turn === 3) relax();
  }
  for (const w of ways) { w.y = Float32Array.from(w.v, (v) => N[v].y); w.dep = Float32Array.from(w.y, (y, i) => w.g[i] + LIFT - y); delete w.v; }
  return ways;
}

export class RoadTunnels {
  constructor(layer) { this.layer = layer; this.inside = false; this.t = 0; }

  // how a tile's tunnels lie, before its streets are drawn: null, or T (see build), with the openings their cuts need in
  // the streets' surfaces (a neighbour's pavement, a corner's disc: deckOpening.js)
  lay(t, rd, pos, S) {
    const D = rd.tunnels; if (!D) return null;
    const ground = (x, z) => this.layer.ground(t.x, t.y, Math.max(0, Math.min(1, x / S)), Math.max(0, Math.min(1, z / S)));
    const street = (x, z) => { // (the drawn end of the street there)
      let best = null, bd = 1.5;
      for (const L of rd.lines) { if (L.sub || L.cls === 'path') continue; const n = L.pts.length / 2; for (const i of [0, n - 1]) { const d = Math.hypot(L.pts[i * 2] - x, L.pts[i * 2 + 1] - z); if (d < bd) { bd = d; const v = L.vr ? L.vr[i] : i ? null : L.v0; best = v == null ? ground(x, z) + LIFT + (L.riseY?.[i] || 0) : (pos[v * 3 + 1] + pos[v * 3 + 4]) / 2; } } }
      return best;
    };
    const ways = settle(D.ways, ground, street, S), openings = [];
    for (const w of ways) for (const k of [0, 1]) {
      const R = w.ends[k].R, n = w.run.length; if (!R) continue;
      const at = (s) => { const r = k ? w.total - s : s; let i = 1; while (i < n - 1 && w.run[i] < r) i++; const u = Math.max(0, Math.min(1, (r - w.run[i - 1]) / (w.run[i] - w.run[i - 1] || 1))), m = (A, c = 1, e = 0) => A[(i - 1) * c + e] * (1 - u) + A[i * c + e] * u; return { x: m(w.pts, 2), z: m(w.pts, 2, 1), hi: m(w.hi) + 0.3, lo: m(w.lo) + 0.3 }; };
      const P = []; for (let s = 0; s < R - 0.5; s += 5) P.push(at(s)); P.push(at(R));
      const nr = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = k ? -1 : 1; return [(-(b.z - a.z) / l) * f, ((b.x - a.x) / l) * f]; });
      for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], [a, b] = [nr[i], nr[i + 1]], g = [ground(p.x, p.z), ground(q.x, q.z)]; openings.push({ q: [[p.x + a[0] * p.hi, p.z + a[1] * p.hi], [q.x + b[0] * q.hi, q.z + b[1] * q.hi], [q.x - b[0] * q.lo, q.z - b[1] * q.lo], [p.x - a[0] * p.lo, p.z - a[1] * p.lo]], lo: Math.min(...g) - 2, hi: Math.max(...g) + 1.2 }); }
    }
    const T = { openings, street, ground, S, ways, grid: new Map(), guards: [], edges: [], cuts: [], inner: [], lining: [], roads: [] };
    ways.forEach((w, wi) => { for (let i = 0; i + 1 < w.run.length; i++) { const P = w.pts, m = Math.max(w.hi[i], w.lo[i], w.hi[i + 1], w.lo[i + 1]) + 8; for (let a = Math.floor((Math.min(P[i * 2], P[i * 2 + 2]) - m) / CELL); a <= (Math.max(P[i * 2], P[i * 2 + 2]) + m) / CELL; a++) for (let b = Math.floor((Math.min(P[i * 2 + 1], P[i * 2 + 3]) - m) / CELL); b <= (Math.max(P[i * 2 + 1], P[i * 2 + 3]) + m) / CELL; b++) { const k = a * 65536 + b, l = T.grid.get(k); if (l) l.push(wi, i); else T.grid.set(k, [wi, i]); } } });
    return T;
  }

  // their meshes into g → T, what the rest of the city asks of them (t.tun)
  *build(t, T, rd, S, g, base) {
    if (!T) return null;
    const { ways, ground, street } = T, D = rd.tunnels;
    // (P: what passages.js lines them with, the same as a street's way through a building; all: every stretch of side wall there is)
    const set = () => ({ B: new Bin(), R: ribbon(), P: ways.map(() => ({ regions, walls: [], ceil: [], mouths: [], all })) }), regions = ways.map(() => ({ kind: 'road', clear: CEIL })), all = [], out = set(), deep = set();
    for (let wi = 0; wi < ways.length; wi++) {
      const w = ways[wi], P = w.pts, n = w.run.length; if (n < 2) continue;
      const nx = [], nz = [];
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1; nx.push(-dz / l); nz.push(dx / l); }
      const R0 = w.ends[0].R || 0, R1 = w.ends[1].R || 0;
      const isOpen = (s) => (R0 && s < R0) || (R1 && w.total - s < R1), near = (s) => (R0 && s < R0 + 60) || (R1 && w.total - s < R1 + 60);
      // sections: its points, and where its roof begins
      const X = Array.from({ length: n }, (_, i) => ({ s: w.run[i], x: P[i * 2], z: P[i * 2 + 1], nx: nx[i], nz: nz[i], hi: w.hi[i], lo: w.lo[i], y: w.y[i] }));
      for (const r of [R0 || null, R1 ? w.total - R1 : null]) if (r != null) { const j = X.findIndex((q) => q.s >= r - 0.05); if (j > 0 && X[j].s > r + 0.05) { const a = X[j - 1], b = X[j], u = (r - a.s) / (b.s - a.s), q = {}; for (const k in a) q[k] = a[k] + (b[k] - a[k]) * u; X.splice(j, 0, q); } }
      const low = w.link ? 0.025 : 0, at = (q, o, h) => [q.x + q.nx * o, h, q.z + q.nz * o];
      const merged = (q, r, sd) => { // does the road of another go on past this side? (no wall there)
        const o = sd > 0 ? (q.hi + r.hi) / 2 + 0.35 : -(q.lo + r.lo) / 2 - 0.35, x = (q.x + r.x) / 2 + q.nx * o, z = (q.z + r.z) / 2 + q.nz * o;
        return this.list(T, x, z, 0).some((c) => c.w !== w && (w.joins?.includes(ways.indexOf(c.w)) || w.level?.includes(ways.indexOf(c.w))) && Math.abs(c.y - (q.y + r.y) / 2) < 2.6);
      };
      let was = null;
      for (let i = 0; i + 1 < X.length; i++) {
        if ((i & 7) === 7) yield;
        const q = X[i], r = X[i + 1], mid = (q.s + r.s) / 2, L = near(mid) ? out : deep, op = isOpen(mid), B = L.B;
        L.R.strip(q, r, w, low, was === L); was = L;
        if (op && (q.y + r.y) / 2 < (ground(q.x, q.z) + ground(r.x, r.z)) / 2 + 0.02) T.cuts.push([q.x, q.z, r.x, r.z, q.y - LIFT, r.y - LIFT, Math.max(q.hi, r.hi) + 0.35, Math.max(q.lo, r.lo) + 0.35]);
        if (!op) T.cuts.push([q.x, q.z, r.x, r.z, q.y, r.y, Math.max(q.hi, r.hi) + 1, Math.max(q.lo, r.lo) + 1, true]);
        for (const sd of [1, -1]) {
          const e = (v) => (sd > 0 ? v.hi : -v.lo);
          if (merged(q, r, sd)) continue;
          if (op) {
            const gq = ground(...xz(at(q, e(q) + sd * 0.5, 0))), gr = ground(...xz(at(r, e(r) + sd * 0.5, 0))), up = (v, g0) => Math.max(v.y, g0) + 0.1 + Math.min(0.9, Math.max(0, g0 - v.y) * 1.6), tq = up(q, gq), tr = up(r, gr), W = 0.75 * sd;
            if (Math.max(gq - q.y, gr - r.y) < -0.02) continue;
            B.leaf(at(q, e(q), q.y - 0.4), at(r, e(r), r.y - 0.4), at(r, e(r), tr), at(q, e(q), tq), C.pale);
            B.leaf(at(q, e(q), tq), at(r, e(r), tr), at(r, e(r) + W, tr), at(q, e(q) + W, tq), C.cap);
            B.leaf(at(q, e(q) + W, gq - 0.5), at(r, e(r) + W, gr - 0.5), at(r, e(r) + W, tr), at(q, e(q) + W, tq), C.wall);
            if (gq - q.y > 0.25) T.guards.push([...at(q, e(q), 0), ...at(r, e(r), 0), sd * q.nx, sd * q.nz, Math.min(q.y, r.y) - 0.5, Math.max(tq, tr)]);
          } else {
            { const [a, b] = sd > 0 ? [r, q] : [q, r], f = (v) => (sd > 0 ? -v.s : v.s), W = [wi, ...xz(at(a, e(a), 0)), ...xz(at(b, e(b), 0)), a.y - 0.4, b.y - 0.4, a.y + CEIL - low, b.y + CEIL - low, a.y, b.y, f(a), 0, 0]; L.P[wi].walls.push(W); all.push(W); }
            B.leaf(at(q, e(q), q.y + 0.18), at(r, e(r), r.y + 0.18), at(r, e(r) - sd * 0.35, r.y + 0.18), at(q, e(q) - sd * 0.35, q.y + 0.18), C.kerb);
            B.leaf(at(q, e(q) - sd * 0.35, q.y - 0.1), at(r, e(r) - sd * 0.35, r.y - 0.1), at(r, e(r) - sd * 0.35, r.y + 0.18), at(q, e(q) - sd * 0.35, q.y + 0.18), C.kerb);
            T.guards.push([...at(q, e(q), 0), ...at(r, e(r), 0), sd * q.nx, sd * q.nz, Math.min(q.y, r.y) - 0.5, Math.max(q.y, r.y) + CEIL]);
          }
        }
        if (!op) { const c = (v, o) => at(v, o, v.y + CEIL - low), a = c(q, -q.lo), b = c(r, -r.lo), d = c(r, r.hi), f = c(q, q.hi); L.P[wi].ceil.push([wi, ...a, ...b, ...d, 0, 0], [wi, ...a, ...d, ...f, 0, 0]); }
      }
      // (at the tile's edge: the other half can be a hand narrower or wider)
      for (const k of [0, 1]) if (w.ends[k].edge && !isOpen(k ? w.total : 0)) { const q = X[k ? X.length - 1 : 0]; for (const sd of [1, -1]) { const e = sd > 0 ? q.hi : -q.lo; deep.B.leaf(at(q, e, q.y - 0.4), at(q, e + sd * 0.4, q.y - 0.4), at(q, e + sd * 0.4, q.y + CEIL), at(q, e, q.y + CEIL), C.tile); } }
      for (const k of [0, 1]) if (w.ends[k].edge) { const q = X[k ? X.length - 1 : 0]; for (const o of [q.hi, -q.lo]) { const p = xz(at(q, o, 0)); all.push([wi, ...p, ...p]); } } // (it goes on next door)
      // (and a wall there for as long as nothing goes on from it next door: update)
      for (const k of [0, 1]) if (w.ends[k].edge) {
        const q = X[k ? X.length - 1 : 0], B = new Bin(), f = k ? 1 : -1, l = at(q, -q.lo, 0), h = at(q, q.hi, 0);
        for (const [a, b, c] of [[-0.4, 0.95, C.tile], [0.95, 1.2, C.band], [1.2, CEIL, C.tile]]) B.leaf(at(q, -q.lo, q.y + a), at(q, q.hi, q.y + a), at(q, q.hi, q.y + b), at(q, -q.lo, q.y + b), c);
        const m = new THREE.Mesh(B.geometry(), this.layer.landmarks.plain), G = [...l, ...h, q.nz * f, -q.nx * f, q.y - 0.5, q.y + CEIL]; m.name = 'road-tunnel'; m.receiveShadow = true; gpuOnly(m.geometry); g.add(m);
        T.guards.push(G); T.edges.push({ x: q.x, z: q.z, y: q.y, m, G, hi: G[9], open: false });
      }
      // the headwalls, and a wall across an end that is shut
      for (const k of [0, 1]) {
        const e = w.ends[k], j = e.R ? X.findIndex((q) => Math.abs(q.s - (k ? w.total - e.R : e.R)) < 0.06) : -1;
        if (e.R && j >= 0) {
          const q = X[j], f = k ? 1 : -1, tx = q.nz * f, tz = -q.nx * f, y = q.y + CEIL, W = [-q.lo - 0.75, q.hi + 0.75], gT = Math.max(ground(...xz(at(q, W[0], 0))), ground(...xz(at(q, W[1], 0))), ground(q.x, q.z)) + 1.05, top = Math.max(gT, y + 0.9);
          const box = (o0, o1, a0, a1, lo, hi, col) => { const c = [[o0, a0], [o1, a0], [o1, a1], [o0, a1]].map(([o, a]) => [q.x + q.nx * o + tx * a, q.z + q.nz * o + tz * a]); let A = 0; c.forEach((v, i) => { const m = c[(i + 1) % 4]; A += v[0] * m[1] - m[0] * v[1]; }); if (A > 0) c.reverse(); out.B.prism(c, lo, hi, col); };
          box(W[0], W[1], -0.8, 0.12, y, top, C.pale); box(W[0] - 0.1, W[1] + 0.1, -0.95, 0.27, top, top + 0.22, C.cap);
          { const a = at(q, -q.lo, 0), b = at(q, q.hi, 0), o = [q.nz * f, -q.nx * f]; out.P[wi].mouths.push([wi, a[0] + o[0] * 0.12, a[2] + o[1] * 0.12, b[0] + o[0] * 0.12, b[2] + o[1] * 0.12, y, y, ...o]); }
        } else if (e.shut) {
          const q = X[k ? X.length - 1 : 0]; deep.B.leaf(at(q, -q.lo, q.y - 0.3), at(q, q.hi, q.y - 0.3), at(q, q.hi, q.y + CEIL), at(q, -q.lo, q.y + CEIL), C.dark);
          T.guards.push([...at(q, -q.lo, 0), ...at(q, q.hi, 0), q.nz * (k ? 1 : -1), -q.nx * (k ? 1 : -1), q.y - 0.5, q.y + CEIL]);
        }
      }
      // for the traffic: the cut and the tunnel as roads of their own (they meet end to end)
      let from = 0;
      const road = (a, b, kind) => { if (b - a < 1) return; const E = new Float32Array((b - a + 1) * 2), H = new Float32Array(b - a + 1), Q = new Float32Array((b - a + 1) * 2); for (let i = a; i <= b; i++) { Q[(i - a) * 2] = P[i * 2]; Q[(i - a) * 2 + 1] = P[i * 2 + 1]; E[(i - a) * 2] = w.hi[i]; E[(i - a) * 2 + 1] = -w.lo[i]; H[i - a] = -w.dep[i]; }
        const m = (a === 0 && w.ends[0].shut ? 1 : 0) | (b === n - 1 && w.ends[1].shut ? 2 : 0);
        T.roads.push({ cls: w.cls, link: w.link, hw: w.hw, oneway: w.oneway, pts: Q, riseY: H, edge: E, wall: new Uint8Array((b - a + 1) * 2).fill(1), mouth: m, tunnel: kind }); };
      for (let i = 1; i < n; i++) if (i === n - 1 || isOpen((w.run[i] + w.run[i + 1]) / 2) !== isOpen((w.run[i - 1] + w.run[i]) / 2)) { road(from, i, isOpen((w.run[i - 1] + w.run[i]) / 2) ? 'cut' : 'tube'); from = i; }
      yield;
    }
    // a road that ends at a tunnel there is no room for: a barrier across it
    for (const [x, z, dx, dz, hw] of D.shut) {
      const y = street(x, z); if (y == null || x < 0 || z < 0 || x > S || z > S) continue;
      const n = Math.max(2, Math.round((2 * hw) / 2.1)), l = (2 * hw) / n;
      for (let i = 0; i < n; i++) {
        const o0 = -hw + i * l + 0.06, o1 = o0 + l - 0.12, q = (a, o) => [x + dx * a - dz * o, z + dz * a + dx * o], b = (a0, a1, lo, hi, c) => out.B.prism([q(a0, o1), q(a1, o1), q(a1, o0), q(a0, o0)], y + lo, y + hi, c);
        b(-1.7, -1.1, 0, 0.3, C.pale); b(-1.55, -1.25, 0.3, 0.85, C.pale); b(-1.58, -1.22, 0.55, 0.72, i & 1 ? C.amber : C.black);
      }
      T.guards.push([x - dx * 1.7 + dz * hw, 0, z - dz * 1.7 - dx * hw, x - dx * 1.7 - dz * hw, 0, z - dz * 1.7 + dx * hw, dx, dz, y - 0.5, y + 1]);
    }
    yield;
    const L = this.layer;
    // (a building's walls go on some way into the ground: not down into the tunnel under it)
    const near = t.data.b && base ? this.shallow(T) : null;
    if (near?.some) yield* liftFeet(g, t.data.b, base, (x, z) => { let c = null; if (near.at(x, z)) for (const q of this.list(T, x, z, 0.8)) if (!q.open) c = Math.max(c ?? -Infinity, q.y + CEIL + 0.1); return c; }, L.wallMat, near.near);
    for (const [set, inner] of [[out, false], [deep, true]]) {
      for (const [bin, mat] of [[set.B, L.landmarks.plain]]) if (bin.p.length) { const m = new THREE.Mesh(bin.geometry(), mat); m.castShadow = bin === set.B; m.receiveShadow = true; m.name = 'road-tunnel'; gpuOnly(m.geometry); g.add(m); if (inner) T.inner.push(m); }
      // (each road's by itself: drawn only from near it, see update)
      for (const P of set.P) if (P.walls.length || P.mouths.length) { yield; const G = new Passages(P, L.plateau.mats, L.view.app?.quality, place(t.data.region), true); yield* G.steps(P, L.plateau.mats); for (const m of [...G.group.children]) { gpuOnly(m.geometry); m.visible = false; g.add(m); T.lining.push([m, inner]); } }
      const geo = set.R.geometry(); if (geo) { const m = new THREE.Mesh(geo, L.roadMat); m.receiveShadow = true; m.renderOrder = 1; m.name = 'road-tunnel-road'; gpuOnly(geo); g.add(m); if (inner) T.inner.push(m); }
    }
    for (const m of T.inner) m.visible = false;
    T.ground = T.street = T.openings = null;
    return T;
  }

  // where a tube lies near enough under the ground for a building's walls to reach down into it: the 4 m squares of it, and
  // the 16 m ones. (A tile has some hundred thousand walls: asked of every metre of them, list() took 100 ms a tile)
  shallow(T) {
    const fine = new Set(), wide = new Set();
    for (const w of T.ways) for (let i = 0; i + 1 < w.run.length; i++) {
      if (Math.min(w.dep[i], w.dep[i + 1]) - CEIL > 7) continue;
      const P = w.pts, ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, l = Math.hypot(ex, ez) || 1, n = Math.ceil(l / 2), hi = Math.max(w.hi[i], w.hi[i + 1]) + 3, lo = -Math.max(w.lo[i], w.lo[i + 1]) - 3;
      for (let k = 0; k <= n; k++) for (let o = lo; o < hi + 2; o += 2) { const x = ax + (ex * k) / n - (ez / l) * o, z = az + (ez * k) / n + (ex / l) * o; fine.add(Math.floor(x / 4) * 65536 + Math.floor(z / 4)); wide.add(Math.floor(x / 16) * 65536 + Math.floor(z / 16)); }
    }
    const at = (x, z) => fine.has(Math.floor(x / 4) * 65536 + Math.floor(z / 4));
    const near = (x0, x1, z0, z1) => { for (let a = Math.floor(x0 / 16); a <= Math.floor(x1 / 16); a++) for (let b = Math.floor(z0 / 16); b <= Math.floor(z1 / 16); b++) if (wide.has(a * 65536 + b)) return true; return false; };
    return { some: fine.size > 0, at, near };
  }
  // every tunnel road over the tile's (x, z): { w, i, y, dep, open }, those m past its walls too
  list(T, x, z, m = 0.3) {
    const c = T.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)), out = []; if (!c) return out;
    for (let k = 0; k < c.length; k += 2) {
      const w = T.ways[c[k]], i = c[k + 1], P = w.pts, ax = P[i * 2], az = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ez = P[i * 2 + 3] - az, l2 = ex * ex + ez * ez || 1, u0 = ((x - ax) * ex + (z - az) * ez) / l2, pad = 0.6 / Math.sqrt(l2);
      if (u0 < -pad || u0 > 1 + pad) continue;
      const u = Math.max(0, Math.min(1, u0)), o = ((z - az) * ex - (x - ax) * ez) / Math.sqrt(l2), hi = w.hi[i] + (w.hi[i + 1] - w.hi[i]) * u, lo = w.lo[i] + (w.lo[i + 1] - w.lo[i]) * u;
      if (o > hi + m || o < -lo - m) continue;
      const s = w.run[i] + (w.run[i + 1] - w.run[i]) * u;
      if ((i === 0 && u0 < -0.02 / Math.sqrt(l2) && w.ends[0].R) || (i === w.run.length - 2 && u0 > 1 + 0.02 / Math.sqrt(l2) && w.ends[1].R)) continue; // (the street's own, before the cut)
      out.push({ w, i, off: Math.max(0, o - hi, -lo - o), y: w.y[i] + (w.y[i + 1] - w.y[i]) * u, dep: w.dep[i] + (w.dep[i + 1] - w.dep[i]) * u, open: !!((w.ends[0].R && s < w.ends[0].R) || (w.ends[1].R && w.total - s < w.ends[1].R)) });
    }
    return out;
  }
  // the one that whoever is at height y (scene) at (x, z) is on: heights in the scene, or null
  on(x, z, y, m = 0.3) {
    let best = null;
    for (const t of this.layer.tiles.values()) {
      const T = t.tun, B = t.box; if (!T || !t.mesh || !B || x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue;
      const p = t.mesh.position, th = t.mesh.rotation.y, c = Math.cos(th), s = Math.sin(th), dx = x - p.x, dz = z - p.z;
      for (const q of this.list(T, dx * c - dz * s, dx * s + dz * c, m)) {
        const h = q.y + p.y; if (y != null && (h > y + 1.6 || (!q.open && y > h + CEIL - 0.6))) continue;
        if (y == null && !q.open) continue;
        if (!best || q.off < best.off - 0.01 || (q.off < best.off + 0.01 && h > best.y)) best = { y: h, dep: q.dep, open: q.open, off: q.off };
      }
    }
    return best;
  }
  // where feet and tyres rest in a cut or a tunnel (hint: the height they are at now), or null
  stand(x, z, hint) {
    const q = this.on(x, z, hint); if (!q) return null;
    if (q.open && hint != null && hint > q.y + 2.5) { const s = this.layer.streetAt(x, z, hint, hint); if (s != null && s > q.y + 2.5 && s > hint - 1.2) return s; } // (a bridge over the cut)
    return q.y;
  }
  // down there, under the street: { y, roof }, or null
  below(x, z, y, m = 0.3) {
    const q = this.on(x, z, y, m); if (!q || q.dep < 0.8 || y > q.y + Math.max(1.2, q.dep - 0.6)) return null;
    return { y: q.y, roof: q.open ? null : q.y + CEIL };
  }
  // the walls near (x, z), for someone on foot (as railways.js railsNear)
  walls(x, z, r, out) {
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !t.tun?.guards.length || !t.box || x < t.box[0] - r || x > t.box[1] + r || z < t.box[2] - r || z > t.box[3] + r) continue;
      const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y), lx = (x - p.x) * c - (z - p.z) * s, lz = (x - p.x) * s + (z - p.z) * c, w = (u, v) => [u * c + v * s + p.x, -u * s + v * c + p.z];
      for (const [ax, , az, bx, , bz, ox, oz, lo, hi] of t.tun.guards) {
        if (Math.abs(ax - lx) > r || Math.abs(az - lz) > r) continue;
        const poly = new Float32Array([...w(ax, az), ...w(bx, bz), ...w(bx + ox * 0.5, bz + oz * 0.5), ...w(ax + ox * 0.5, az + oz * 0.5)]);
        out.push({ kind: 'rail', roof: () => null, poly, min: new THREE.Vector3(Math.min(poly[0], poly[2], poly[4], poly[6]), lo + p.y, Math.min(poly[1], poly[3], poly[5], poly[7])), max: new THREE.Vector3(Math.max(poly[0], poly[2], poly[4], poly[6]), hi + p.y, Math.max(poly[1], poly[3], poly[5], poly[7])) });
      }
    }
    return out;
  }
  // the pieces of ground a tile's cuts take away: railCuts.js
  pieces(t) { return t.tun?.cuts || []; }
  // two tiles' halves of a tunnel: open to each other where both are there
  meet() {
    const all = [];
    for (const t of this.layer.tiles.values()) if (t.tun?.edges.length && t.mesh) { const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y); for (const e of t.tun.edges) all.push([t, e, e.x * c + e.z * s + p.x, -e.x * s + e.z * c + p.z, e.y + p.y]); }
    for (const [t, e, x, z, y] of all) {
      const open = all.some(([u, , a, b, h]) => u !== t && Math.abs(a - x) < 4 && Math.abs(b - z) < 4 && Math.abs(h - y) < 1.5);
      if (open !== e.open) { e.open = open; e.m.visible = !open; e.G[9] = open ? -1e9 : e.hi; }
    }
  }
  // now and then: is the player down there, and which tubes can be seen from here
  update(cam, you) {
    const now = performance.now(); if (now - this.t < 200) return; this.t = now;
    this.inside = !!(you && this.below(you.x, you.z, you.y, 1));
    this.meet();
    for (const t of this.layer.tiles.values()) {
      if (!t.mesh || !(t.tun?.inner.length || t.tun?.lining.length)) continue;
      const p = t.mesh.position, c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y), x = (cam.x - p.x) * c - (cam.z - p.z) * s, z = (cam.x - p.x) * s + (cam.z - p.z) * c;
      const far = this.inside ? 700 : 150, see = t.tun.ways.some((w) => { for (let i = 0; i < w.run.length; i += 4) if (Math.abs(w.pts[i * 2] - x) < far && Math.abs(w.pts[i * 2 + 1] - z) < far) return true; return false; });
      for (const m of t.tun.inner) m.visible = see;
      for (const [m, inner] of t.tun.lining) { const { center: o, radius: r } = m.geometry.boundingSphere; m.visible = Math.hypot(o.x - x, o.z - z) - r < (this.inside ? 700 : inner ? 150 : m.name === 'passage-fittings' ? 160 : 450); }
    }
  }
}
const xz = (p) => [p[0], p[2]];

// the road itself, with what its material wants to know (shading/ground.js)
function ribbon() {
  const pos = [], uv = [], rd = [], idx = [];
  const put = (q, w, low) => { const h = (q.hi + q.lo) / 2; pos.push(q.x + q.nx * q.hi, q.y - low, q.z + q.nz * q.hi, q.x - q.nx * q.lo, q.y - low, q.z - q.nz * q.lo); uv.push(0, q.s, 1, q.s); rd.push(w.cid, h, w.lanes, w.flags, w.cid, h, w.lanes, w.flags); };
  let last = null;
  return {
    strip(q, r, w, low, on) { if (!on || last !== q) put(q, w, low); put(r, w, low); last = r; const v = pos.length / 3 - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); },
    geometry() {
      if (!idx.length) return null;
      const n = pos.length / 3, g = new THREE.BufferGeometry(), nrm = new Int8Array(n * 4); for (let i = 0; i < n; i++) nrm[i * 4 + 1] = 127;
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aRd', new THREE.Float32BufferAttribute(rd, 4));
      g.setAttribute('aJn', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1e4), 2)); g.setAttribute('aMg', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n), 1));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setIndex(idx);
      return g;
    },
  };
}
