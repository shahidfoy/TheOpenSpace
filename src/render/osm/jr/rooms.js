import * as THREE from 'three';
import { StructMesh } from '../structMesh.js';
import { nightSign } from '../signLight.js';
import { pairs } from './plan.js';
import { inside, minus, triangles } from './shapes.js';
import * as KEIO from '../../../data/shibuyaKeio.js';

// A STATION'S ROOMS DRAWN, from its plan (plan.js): the halls' floors and ceilings, their walls, the stairs, escalators and
// lifts, the gates and the signs, and all of it solid. The platforms' own floors are the railway's (rails.js). In the
// square's frame (metres east, up, south).
export const C = { ballast: 0x8c857a, conc: 0xb9b4a8, panel: 0xe6e2d6, green: 0x2f9e5b, dark: 0x2e3338, floor: 0xa3a29c, gate: 0xd9dcde, lamp: 0xfff1d2, yellow: 0xf5b916, step: 0xc9c4b8, esc: 0x6c7176, steel: 0xaab0b3, belt: 0x1c1f22, glass: 0x9fc6cc, white: 0xe2e0d8, beige: 0xd6cbb8, tile: 0xd8c4a6 };
export const mix = (a, b, f) => a + (b - a) * f;
// how a hall is finished, by whose it is: its floor and ceiling (kinds: shading/struct.js), and what hangs on its walls
const LOOKS = {
  jr: { floor: [99, 0xc9c7c0], ceil: [102, 0xecebe6] },
  keio: { floor: [103, C.tile], ceil: [101, C.white], screens: true },
  ginza: { floor: [99, 0xd6d5d0], ceil: [102, 0xf2f1ec], mosaic: true },
};
const YELLOW = '#f6c21c', NAVY = '#14264f';
const LINES = { jr: '#2f9e5b', ginza: '#f39700', keio: '#083476' };

export class StationRooms {
  // ground(x, z): the square's height; plan: a JrPlan
  constructor(ground, plan, name, line = 'jr') {
    this.group = new THREE.Group(); this.group.name = name; this.line = line;
    this.solids = []; this.lights = []; this.decks = [];
    this.ground = ground; this.plan = plan;
  }
  build(mats) {
    const R = new StructMesh();
    this.rooms(R); this.walls(R); this.flights(R); this.gates(R); this.lifts(R); const S = this.signs(R);
    return [R.mesh(mats.struct, this.group.name + '-rooms'), S];
  }
  whose(h) { return !this.plan.jr ? 'ginza' : KEIO.HALLS.some((q) => q.id === h.id) ? 'keio' : 'jr'; }
  look(h) { return LOOKS[this.whose(h)]; }
  // whose gates a row is: 'jr', 'keio' or 'ginza'
  gateOf(g) { return !this.plan.jr || g.line ? 'ginza' : this.whose(g.h); }
  solid(ring, y0, y1) { this.solids.push({ ring, y0: y0 + 0.5, y1 }); } // (plateau.js lets every solid down half a metre into the ground: these are where they are, or one met the wall over a stair)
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

  // a lit advertising screen in a dark frame: o the middle of its foot, n the way it looks, w by h, d out from o; seed picks the picture
  screen(B, o, n, w, h, seed, d = 0) {
    const l = Math.hypot(...n), m = [n[0] / l, n[1] / l], t = [-m[1], m[0]], sd = (((seed * 37) % 101) + 101) % 101 / 101, q = (a, v, e) => [o[0] + t[0] * a + m[0] * (d + e), o[1] + v, o[2] + t[1] * a + m[1] * (d + e)];
    B.box(79, C.dark, [o[0] + m[0] * (d - 0.02), o[1] - 0.05, o[2] + m[1] * (d - 0.02)], t, w / 2 + 0.05, 0.03, h + 0.1, { bottom: true });
    B.poly(105, 0xffffff, [[...q(-w / 2, 0, 0.02), 0, 0], [...q(w / 2, 0, 0.02), 1, 0], [...q(w / 2, h, 0.02), 1, 1], [...q(-w / 2, h, 0.02), 0, 1]], [m[0], 0, m[1]], sd);
  }
  off(x, z, a, b) { const ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u); }

  // the halls' floors and ceilings (and the roof over those that stand free of any building)
  rooms(B) {
    const J = this.plan, flat = (P, y, k, col, up, d = 0) => B.poly(k, col, P.map(([x, z]) => [x, typeof y === 'function' ? y(x, z) : y, z, x, z]), [0, up, 0], d);
    const lay = (h, L, ceil) => {
      const K = this.look(h);
      for (const P of L) flat(P, (x, z) => J.floorY(h, x, z), ...K.floor, 1);
      if (h.flat != null) for (const P of L) flat(P, h.flat - 0.5, 74, C.conc, -1);
      for (const P of ceil) { flat(P, h.top, ...K.ceil, -1); if (h.flat != null || h.roofed) flat(P, h.top + 0.15, 79, C.conc, 1); }
    };
    for (const h of J.halls) {
      lay(h, J.pieces(h, h.flat == null ? 3 : 0), J.down.filter((D) => D.to === h.level).reduce((L, D) => L.flatMap((P) => minus(P, D.quad)), triangles(h.ring))); // (open over a stair that comes down into it)
      // the lamps, in rows; the light they leave on the floor
      const xs = h.ring.map((p) => p[0]), zs = h.ring.map((p) => p[1]); let n = 0;
      for (let x = Math.min(...xs) + 1.5; x < Math.max(...xs); x += 3.4) for (let z = Math.min(...zs) + 1.5; z < Math.max(...zs); z += 3.4) {
        if (![[0, 0], [1.4, 0], [-1.4, 0], [0, 0.7], [0, -0.7]].every(([a, b]) => inside(x + a, z + b, h.ring))) continue;
        B.box(96, C.lamp, [x, h.top - 0.07, z], [1, 0], 1.15, 0.12, 0.06, { bottom: true }); if (++n % 6 === 1) this.lights.push([x, J.floorY(h, x, z), z]);
      }
    }
    this.guides(B);
    for (const F of J.flights) { // (the landings, where they stick out of the hall, and the ceiling over a stair's upper end)
      let L = [F.quad(F.s1, F.past)], T = F.up ? F.well.concat(L) : L;
      for (const h of J.halls) if (h.level === F.h.level) for (const K of triangles(h.ring).map((q) => (q))) { L = L.flatMap((P) => minus(P, K)); T = T.flatMap((P) => minus(P, K)); }
      lay(F.h, L, T);
    }
    for (const D of J.down) if (D.front) flat([D.at(D.L, -D.hw), D.at(D.L + D.front - 0.3, -D.hw), D.at(D.L + D.front - 0.3, D.hw), D.at(D.L, D.hw)], D.y1 + 3.28, ...this.look(D.h).ceil, -1); // (the way in under the house's front)
    for (const D of J.down) if (D.inside) flat([D.at(0, -D.hw), D.at(D.L, -D.hw), D.at(D.L, D.hw), D.at(0, D.hw)], D.h.top, ...this.look(D.h).ceil, -1);
  }
  // the yellow blocks that lead the blind: from the middle of each gate row and way in, straight on until something is in the way
  guides(B) {
    const J = this.plan, near = (x, z, level) => J.walls.some((w) => w.kind !== 'gate' && Math.abs(w.y0 - level) < 3.5 && this.off(x, z, w.a, w.b) < 0.75) || J.lifts.some((q) => Math.hypot(x - q.x, z - q.z) < 2);
    const run = (c, d, y) => { for (const g of [1, -1]) for (let s = 1.1; s < 45; s += 0.6) {
      const p = [c[0] + d[0] * g * s, c[1] + d[1] * g * s], h = J.halls.find((q) => Math.abs((q.flat ?? y) - y) < 2 && J.inHall(q, ...p)); if (!h || near(p[0], p[1], y)) break;
      const q = (a, b) => { const x = p[0] + d[0] * a + d[1] * b, z = p[1] + d[1] * a - d[0] * b; return [x, J.floorY(h, x, z) + 0.012, z]; };
      B.poly(79, C.yellow, [q(-0.29, -0.15), q(0.29, -0.15), q(0.29, 0.15), q(-0.29, 0.15)], [0, 1, 0]);
    } };
    for (const g of J.gateRows) { const s = (Math.floor(g.n / 2) + 0.5) * g.W + (g.L - g.n * g.W) / 2; run(g.at(s), g.c, g.y(s)); }
    for (const m of J.mouths()) run(m.c, m.out, m.y);
  }
  // everything that stands upright (JrPlan.walls), by what it is
  walls(B) {
    for (const [i, w] of this.plan.walls.entries()) {
      const { a, b, y0, y1, kind } = w, L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (kind === 'gate') continue; // (drawn with their row)
      if (kind === 'rail') { // a glass balustrade under a steel rail
        for (const s of [1, -1]) B.poly(81, C.glass, [[a[0], w.ya + 0.05, a[1], 0, 0], [b[0], w.yb + 0.05, b[1], L, 0], [b[0], w.yb + 1.0, b[1], L, 1], [a[0], w.ya + 1.0, a[1], 0, 1]], [n[0] * s, 0, n[1] * s]);
        B.tube(79, C.steel, [a[0], w.ya + 1.05, a[1]], [b[0], w.yb + 1.05, b[1]], 0.035, 6); B.tube(79, C.steel, [a[0], w.ya, a[1]], [a[0], w.ya + 1.05, a[1]], 0.03, 6);
        this.thin(a, b, 0.05, Math.min(w.ya, w.yb), Math.max(w.ya, w.yb) + 1.1); continue;
      }
      if (kind === 'glass') { this.wall(B, 81, C.glass, a, b, y1, { t: 0.08, y0 }); continue; }
      if (kind === 'lift') { this.wall(B, 79, C.steel, a, b, y1, { t: 0.06, y0 }); continue; }
      if (kind === 'works') { this.wall(B, 98, C.white, a, b, y1, { t: 0.08, y0, sd: i }); for (const s of [1, -1]) B.poly(79, C.green, [[a, 1.5], [b, 1.5], [b, 1.7], [a, 1.7]].map(([p, h]) => [p[0] + n[0] * 0.05 * s, y0 + h, p[1] + n[1] * 0.05 * s]), [n[0] * s, 0, n[1] * s]); continue; }
      // (a printed strip now and then along a hall's longer walls, on the hall's side)
      const h = w.hall && this.plan.hall(w.hall), ad = h && L > 5 && i % 2, side = h && inside(m[0] + n[0] * 0.4, m[1] + n[1] * 0.4, h.ring) ? 1 : -1;
      if (ad && this.look(h).screens) { // (a row of lit posters)
        this.wall(B, 98, C.beige, a, b, y1, { t: 0.2, y0, sd: i }); const k = Math.min(3, Math.floor((L - 1.2) / 1.9)), y = (h.flat ?? y0 + 0.3) + 0.55;
        for (let j = 0; j < k; j++) { const s = L / 2 + (j - (k - 1) / 2) * 1.9; this.screen(B, [a[0] + d[0] * s, y, a[1] + d[1] * s], [n[0] * side, n[1] * side], 1.25, 1.85, i * 5 + j, 0.12); } continue;
      }
      if (!ad) { this.wall(B, 98, h && this.look(h).screens ? C.beige : C.white, a, b, y1, { t: 0.2, y0, sd: i }); if (h && !h.paid && L > 3 && this.look(h).mosaic) this.arrow(B, h, m, d, [n[0] * side, n[1] * side], y0); continue; }
      const c = [[0, 1.4], [L - 1.4, L]].map(([p, q]) => [p, q]), at = (s) => [a[0] + d[0] * s, a[1] + d[1] * s];
      for (const [p, q] of c) this.wall(B, 98, C.white, at(p), at(q), y1, { t: 0.2, y0, sd: i });
      this.wall(B, this.look(h).mosaic ? 109 : 100, 0xf4f3ee, at(1.4), at(L - 1.4), y1, { t: 0.2, y0, sd: i, out: { side, kind: 98, col: C.white } });
    }
    for (const [a, b, y] of this.plan.lintels) this.wall(B, 98, C.white, a, b, y + 1.3, { t: 0.1, y0: y, solid: false });
  }
  // an orange slab on a wall, its white arrow the way to the gates
  arrow(B, h, m, d, n, y0) {
    const G = this.plan.gateRows.filter((g) => g.level === h.level).map((g) => g.at(g.L / 2)).sort((p, q) => Math.hypot(p[0] - m[0], p[1] - m[1]) - Math.hypot(q[0] - m[0], q[1] - m[1]))[0]; if (!G) return;
    const t = [-n[1], n[0]], y = (h.flat ?? y0 + 0.3) + 0.35, q = (a, v) => [m[0] + t[0] * a + n[0] * 0.115, y + v, m[1] + t[1] * a + n[1] * 0.115], to = (G[0] - m[0]) * t[0] + (G[1] - m[1]) * t[1]; if (Math.abs(to) < 2) return;
    B.poly(108, 0xee7d1a, [[...q(-0.8, 0), 0, 0], [...q(0.8, 0), 1, 0], [...q(0.8, 2.2), 1, 1], [...q(-0.8, 2.2), 0, 1]], [n[0], 0, n[1]], to > 0 ? 0.75 : 0.25);
  }
  high(m) { const h = this.plan.halls.find((q) => q.level === (m.level || 'ground') && !q.paid && q.ring.some((p) => Math.hypot(p[0] - m.a[0], p[1] - m.a[1]) < 0.01)); return h ? h.top - m.y : 5; }
  thin(a, b, t, y0, y1) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(-(b[1] - a[1]) / L) * t, ((b[0] - a[0]) / L) * t]; this.solid([a[0] + n[0], a[1] + n[1], b[0] + n[0], b[1] + n[1], b[0] - n[0], b[1] - n[1], a[0] - n[0], a[1] - n[1]], y0, y1); }

  // the stairs' steps, the escalators' between their black belts
  flights(B) {
    const run = (at, y, S, w0, w1, esc) => { // at(s, o); S: from the top [s0, s1]
      const H = Math.abs(y(S[0]) - y(S[1])), n = Math.max(2, Math.round(H / (esc ? 0.21 : 0.165))), col = esc ? C.esc : C.step, q = (s, o, h) => { const [x, z] = at(s, o); return [x, h, z]; };
      const T = [at(S[0], 0), at(S[1], 0)], l = Math.hypot(T[1][0] - T[0][0], T[1][1] - T[0][1]), f = [(T[1][0] - T[0][0]) / l, 0, (T[1][1] - T[0][1]) / l];
      for (let k = 0; k < n; k++) {
        const s0 = mix(S[0], S[1], k / n), s1 = mix(S[0], S[1], (k + 1) / n), h0 = y(s0), h1 = y(s1);
        B.poly(79, col, [q(s0, w0, h1), q(s1, w0, h1), q(s1, w1, h1), q(s0, w1, h1)], [0, 1, 0]); B.poly(79, esc ? C.belt : col, [q(s0, w0, h1), q(s0, w1, h1), q(s0, w1, h0), q(s0, w0, h0)], f);
        const e = mix(s1, s0, esc ? 0.12 : 0.16); B.poly(79, C.yellow, [q(e, w0, h1 + 0.006), q(s1, w0, h1 + 0.006), q(s1, w1, h1 + 0.006), q(e, w1, h1 + 0.006)], [0, 1, 0]); // (the edge of each step)
      }
      B.poly(74, C.conc, [q(S[0], w0, y(S[0]) - 0.35), q(S[1], w0, y(S[1]) - 0.35), q(S[1], w1, y(S[1]) - 0.35), q(S[0], w1, y(S[0]) - 0.35)], [0, -1, 0]);
    };
    for (const F of this.plan.flights) {
      const top = F.up ? [F.s1, F.s0] : [F.s0, F.s1], at = (s, o) => F.I.at(s, o);
      const mids = (o, r, h, col) => { for (const [a, b] of pairs([0, 0.2, 0.4, 0.6, 0.8, 1])) { const p = mix(...top, a), q = mix(...top, b), A = at(p, o), Z = at(q, o); B.tube(79, col, [A[0], F.y(p) + h, A[1]], [Z[0], F.y(q) + h, Z[1]], r, 6); } };
      for (const [o, w, kind] of F.lanes) {
        run(at, F.y, top, o - w, o + w, kind === 'esc');
        if (kind === 'stair') { if (w > 1.5) { mids(o, 0.03, 0.85, C.steel); for (const f of [0.02, 0.35, 0.68, 0.98]) { const s = mix(...top, f), [x, z] = at(s, o); B.tube(79, C.steel, [x, F.y(s) - 0.1, z], [x, F.y(s) + 0.85, z], 0.025, 6); } } continue; }
        for (const u of [-1, 1]) for (const [a, b] of pairs([0, 0.25, 0.5, 0.75, 1])) { // its sides and its moving rail
          const p = mix(...top, a), q = mix(...top, b), e = o + u * (w + 0.06), A = at(p, e), Z = at(q, e), t = F.I.t(p);
          for (const s of [1, -1]) B.poly(79, C.steel, [[A[0], F.y(p) - 0.2, A[1]], [Z[0], F.y(q) - 0.2, Z[1]], [Z[0], F.y(q) + 0.35, Z[1]], [A[0], F.y(p) + 0.35, A[1]]], [t[1] * s, 0, -t[0] * s]), B.poly(81, C.glass, [[A[0], F.y(p) + 0.35, A[1], 0, 0], [Z[0], F.y(q) + 0.35, Z[1], 3, 0], [Z[0], F.y(q) + 0.9, Z[1], 3, 1], [A[0], F.y(p) + 0.9, A[1], 0, 1]], [t[1] * s, 0, -t[0] * s]);
          B.tube(79, C.belt, [A[0], F.y(p) + 0.94, A[1]], [Z[0], F.y(q) + 0.94, Z[1]], 0.05, 6);
        }
      }
      // (what is left between two lanes: a steel strip)
      const E = F.lanes.map((l) => [l[0] - l[1], l[0] + l[1]]).sort((p, q) => p[0] - q[0]), gaps = [[F.lo, E[0][0]], ...pairs(E).map(([p, q]) => [p[1], q[0]]), [E.at(-1)[1], F.hi]];
      for (const [a, b] of gaps) if (b - a > 0.01) { const q = (s, o) => { const [x, z] = at(s, o); return [x, F.y(s) + 0.04, z]; }; B.poly(79, C.steel, [q(top[0], a), q(top[1], a), q(top[1], b), q(top[0], b)], [0, 1, 0]); }
    }
    for (const D of this.plan.down) { run(D.at, D.y, [0, D.L], -D.hw, D.hw, false); if (!D.inside) for (const s of [2, 9, 16]) { const [x, z] = D.at(s, 0), g = this.ground(x, z) - 0.3; B.box(93, C.conc, [x, g, z], D.u, 0.35, 0.35, D.y(s) - 0.5 - g); this.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([p, q]) => [x + 0.35 * p, z + 0.35 * q]), g, D.y(s) - 0.5); } }
  }
  gates(B) {
    for (const g of this.plan.gateRows) for (const [i, { p, y }] of g.posts.entries()) {
      const c = g.c, d = g.d, jr = this.gateOf(g) === 'jr';
      B.box(79, jr ? 0x3b4147 : C.gate, [p[0], y, p[1]], c, 0.85, 0.12, 1.02, { top: 79, topCol: C.dark, sd: i });
      if (jr) { for (const s of [1, -1]) B.poly(79, 0x36b04a, [[-0.72, 0.2], [0.72, 0.2], [0.72, 0.84], [-0.72, 0.84]].map(([a, v]) => [p[0] + c[0] * a + d[0] * 0.125 * s, y + v, p[1] + c[1] * a + d[1] * 0.125 * s]), [d[0] * s, 0, d[1] * s]); for (const s of [1, -1]) B.box(79, 0x36b04a, [p[0] + c[0] * 0.85 * s, y + 0.12, p[1] + c[1] * 0.85 * s], c, 0.02, 0.1, 0.8); }
      for (const e of [-0.7, 0.7]) B.box(96, i % 4 === 3 ? 0xff7a5a : 0x7fe3a0, [p[0] + c[0] * e, y + 1.02, p[1] + c[1] * e], c, 0.1, 0.07, 0.03);
      this.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([a, b]) => [p[0] + c[0] * a * 0.85 + d[0] * b * 0.12, p[1] + c[1] * a * 0.85 + d[1] * b * 0.12]), y - 0.3, y + 1.15);
    }
  }
  // the lifts: steel shafts, their doors with a lit sill over them on the side they open to
  lifts(B) {
    for (const q of this.plan.lifts) for (const e of q.stops) {
      const [tx, tz] = e.t, x = q.x + tx * 1.2, z = q.z + tz * 1.2, y = e.y;
      B.box(79, C.white, [x, y + 0.02, z], [tx, tz], 0.03, 0.75, 2.15); B.box(79, C.dark, [x + tx * 0.02, y + 0.02, z + tz * 0.02], [tx, tz], 0.03, 0.02, 2.15); B.box(96, C.lamp, [x, y + 2.25, z], [tx, tz], 0.04, 0.75, 0.2);
      if (e.hall === 'platform') { const P = q.ring.map(([a, b]) => [a, e.top, b]); B.poly(79, C.conc, P, [0, 1, 0]); }
    }
  }

  // what hangs over a row of gates: the station's name on the side one comes in by, the way out on the other
  gateSign(g, row, L_) {
    const who = this.gateOf(g); if (who === 'ginza' && this.plan.jr) return [row(g.jp, g.en, NAVY, 'metro')];
    const m = g.at(g.L / 2), paid = (f) => this.plan.halls.some((h) => h.paid && h.level === g.level && inside(m[0] - g.d[1] * f, m[1] + g.d[0] * f, h.ring));
    const name = who === 'ginza' ? row(g.jp, g.en, NAVY, 'metro') : who === 'keio' ? row(g.jp, g.en, NAVY, 'name') : row('渋谷駅 ' + g.jp, g.en, undefined, 'name'), out = row(g.jp, g.en, undefined, 'out');
    return paid(1) ? [out, name] : [name, out];
  }

  // THE SIGNS over the gates, the ways out and the stairs, both sides: the names on them are the station's own
  signs(B) {
    const jp = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', en = '"Segoe UI", "Helvetica Neue", sans-serif', J = this.plan, G = '#2f9e5b', rows = [], at = new Map();
    // (style: none, white with the line's colour along the foot; 'metro', the same with the Ginza line's ring; 'led', lit letters on black; 'name', white letters on that colour; 'out', the yellow of a way out)
    const row = (big, small, col = G, style = '') => { const k = big + small + style; if (!at.has(k)) { at.set(k, rows.length); rows.push([big, small, col, style]); } return at.get(k); };
    const pos = [], uv = [], idx = [], list = [];
    // centred at c, reading along d; from both sides
    const board = (c, d, w, v, v2 = v) => list.push([c, d, w, v, v2]); // (v2: what its other side says)
    const L_ = (q) => LINES[q || this.line] || q, ISLE = { a: ['1・2 山手線', 'Yamanote Line', '#8fc31f'], b: ['3・4 埼京線・湘南新宿', 'Saikyo / Shonan-Shinjuku', '#00ac9a'], k: ['1・2 井の頭線', 'Inokashira Line', LINES.keio], g: ['銀座線', 'Ginza Line', NAVY] };
    for (const g of J.gateRows) { const m = g.at(g.L / 2), y = g.y(g.L / 2), up = Math.min(3.05, g.h.top - y - 0.35); board([m[0], y + up, m[1]], g.d, Math.min(4.4, g.L * 0.8), ...this.gateSign(g, row, L_)); }
    for (const m of J.mouths()) { const d = [m.out[1], -m.out[0]], own = m.line === true; board([m.c[0] + m.out[0] * 0.3, m.y + (own ? Math.min(3.6, this.high(m) - 0.45) : 4.6), m.c[1] + m.out[1] * 0.3], d, 5.2, row(own ? m.jp : '渋谷駅 ' + m.jp, m.en, m.id.startsWith('keio') || !J.jr ? NAVY : L_(), J.jr ? 'name' : 'metro'), J.jr ? row(m.jp, m.en, G, 'out') : undefined); }
    for (const F of J.flights) {
      const t = F.I.t(F.s1), across = [t[1], -t[0]], mid = (F.lo + F.hi) / 2, g = F.to ? { jp: F.to[0], en: F.to[1] } : J.gateRows.find((q) => q.id === F.hall), p = F.I.at(F.s1 + F.dir * 0.9, mid), q = F.I.at(F.s0 - F.dir * 0.4, mid), w = Math.min(3.2, F.hi - F.lo);
      board([p[0], F.y1 + 2.75, p[1]], across, w, row(...ISLE[F.isle], F.isle === 'g' ? 'metro' : '')); board([q[0], F.y0 + 2.75, q[1]], across, w, row(g.jp, g.en, undefined, 'out'));
    }
    for (const D of J.down) { // (over the top of a stair the way it goes down to, over its foot the way it comes from)
      const a = D.at(-0.55, 0), b = D.at(D.L + (D.front ? D.front - 0.1 : 0.25), 0), w = Math.min(3.4, D.hw * 1.9), low = Math.min(2.75, D.h.top - D.y0 - 0.35);
      board([a[0], D.y0 + low, a[1]], [-D.u[1], D.u[0]], w, row(...D.top, D.line && LINES[D.line])); board([b[0], D.y1 + (D.to ? 2.75 : D.front ? 2.95 : 3.3), b[1]], [-D.u[1], D.u[0]], w, row(...D.foot, D.line && LINES[D.line]));
    }
    for (const s of J.isles.g && !J.jr ? [10, 27, 55, 68] : []) { const I = J.isles.g, t = I.t(s), [x, z] = I.at(s, 0); board([x, I.y(s) + 3, z], [t[1], -t[0]], 4.4, row('浅草 方面', 'for Asakusa', '#ffb02e', 'led')); } // (the next trains, over the platform)
    if (J.jr) { const y = J.LEVEL.central + 2.85; board([117.5, y, 75.8], [0.32, 0.95], 4.2, row('銀座線', 'Ginza Line', NAVY, 'metro')); board([99, y, 79.6], [0.23, 0.97], 4.2, row('西口・井の頭線', 'West Exit / Inokashira')); board([-24, J.LEVEL.f2 + 2.75, 81.5], [0.1, 0.99], 4.2, row('京王井の頭線', 'Keio Inokashira Line', LINES.keio)); board([0, J.LEVEL.f2 + 2.4, 123], [0.3, 0.95], 3.6, row('JR線・銀座線', 'JR / Ginza Line')); }
    const cv = document.createElement('canvas'), h = 128; cv.width = 1024; cv.height = h * rows.length; const g = cv.getContext('2d');
    rows.forEach(([big, small, col, style], k) => { const y = k * h; const inked = style === 'name' || style === 'metro', x0 = style === 'metro' ? 128 : 26; g.fillStyle = inked ? col : style === 'led' ? '#0b0c0f' : style === 'out' ? YELLOW : '#f7f7f4'; g.fillRect(0, y, 1024, h); if (!style) { g.fillStyle = col; g.fillRect(0, y + h - 20, 1024, 20); } g.textBaseline = 'middle'; if (style === 'metro') { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(68, y + 64, 46, 0, 7); g.fill(); g.lineWidth = 13; g.strokeStyle = LINES.ginza; g.beginPath(); g.arc(68, y + 64, 38, 0, 7); g.stroke(); g.fillStyle = '#1d2026'; g.textAlign = 'center'; g.font = `bold 46px ${en}`; g.fillText('G', 68, y + 66); } g.fillStyle = inked ? '#ffffff' : style === 'led' ? col : '#1d2026'; g.textAlign = 'left'; g.font = `bold 68px ${jp}`; g.fillText(big, x0, y + (style ? 66 : 54), 626 - x0); g.textAlign = 'right'; g.font = `600 40px ${en}`; g.fillText(small, 1000, y + (style ? 68 : 56), 350); });
    for (const [c, d, w, , ] of list) { // (each in a dark case, on two rods where there is a ceiling to hang from)
      const H = w / 8, h = J.halls.find((q) => q.top > c[1] && q.top - c[1] < 3 && inside(c[0], c[2], q.ring));
      B.box(79, C.dark, [c[0], c[1] - H / 2 - 0.05, c[2]], d, w / 2 + 0.05, 0.03, H + 0.1, { bottom: true });
      const up = h ? h.top : this.overhead?.(c[0], c[2]); if (up > c[1]) for (const f of [-0.36, 0.36]) B.tube(79, C.dark, [c[0] + d[0] * w * f, c[1] + H / 2, c[2] + d[1] * w * f], [c[0] + d[0] * w * f, up, c[2] + d[1] * w * f], 0.03, 6);
    }
    for (const [c, d, w, v1, v2] of list) { const H = w / 8; for (const f of [1, -1]) { const v = f > 0 ? v1 : v2; const s = pos.length / 3, n = [-d[1], d[0]]; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (a - 0.5) * w * f; pos.push(c[0] + d[0] * k + n[0] * 0.04 * f, c[1] + (b - 0.5) * H, c[2] + d[1] * k + n[1] * 0.04 * f); uv.push(a, 1 - (v + 1 - b) / rows.length); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const S = new THREE.BufferGeometry();
    S.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); S.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); S.setIndex(idx);
    const M = new THREE.Mesh(S, nightSign(new THREE.MeshBasicMaterial({ map: tex, color: 0xf0f0f0 })));
    M.frustumCulled = false; M.name = this.group.name + '-signs';
    return M;
  }
}
