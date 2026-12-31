import * as THREE from 'three';
import { StructMesh } from './structMesh.js';
import { nightSign } from './signLight.js';
import { JR_WAY, jrLevel } from '../../data/shibuyaRail.js';
import { LEVEL } from '../../data/shibuyaJr.js';
import { JrPlan, pairs } from './jr/plan.js';
import { inside, minus, triangles } from './jr/shapes.js';

// SHIBUYA'S JR STATION. The survey has the station's buildings but not the railway through them, and with the tracks up at
// their real height (shibuyaRail.js) there has to be something to carry them: a deck on columns from the viaduct by
// Hachiko to Route 246, over it in one span, then an embankment between walls until the ground comes up to meet it. Under
// the deck and over it, the station itself: its gates' halls on the first and third floors, the stairs, escalators and
// lifts between them and the platforms, the ways out (jr/plan.js has where everything is; data/shibuyaJr.js says where
// that comes from). The platforms' own floors are the railway's (railways.js). In the square's frame (metres east, up, south).
const DECK = { a: 0, b: 62 }, SPAN = [20.4, 30.4]; // the deck, by the rows of JR_WAY; where the street passes under it
const THICK = 1.15, UNDER = 0.42;              // the deck's depth; its top under the rails' heads
const C = { ballast: 0x8c857a, conc: 0xb9b4a8, panel: 0xe6e2d6, green: 0x2f9e5b, dark: 0x2e3338, floor: 0xa3a29c, gate: 0xd9dcde, lamp: 0xfff1d2, yellow: 0xf5b916, step: 0xc9c4b8, esc: 0x6c7176, steel: 0xaab0b3, belt: 0x1c1f22, glass: 0x9fc6cc, white: 0xe2e0d8 };

const mix = (a, b, f) => a + (b - a) * f;
// (row, part of the way across from the west edge) → [x, z]
export function onWay(r, u) {
  const i = Math.max(0, Math.min(JR_WAY.length - 2, Math.floor(r))), f = r - i, A = JR_WAY[i], B = JR_WAY[i + 1];
  return [mix(mix(A[0], B[0], f), mix(A[2], B[2], f), u), mix(mix(A[1], B[1], f), mix(A[3], B[3], f), u)];
}
const LEVEL3 = LEVEL.central;
const railY = (r) => jrLevel((onWay(r, 0)[1] + onWay(r, 1)[1]) / 2);

export class ShibuyaStation {
  // ground(x, z): the square's height; mats: { struct }
  constructor(ground, mats) {
    this.group = new THREE.Group(); this.group.name = 'shibuya-station';
    this.solids = []; this.lights = []; this.decks = [];
    this.ground = ground;
    this.plan = new JrPlan(ground);
    const B = new StructMesh(), R = new StructMesh();
    this.deck(B); this.columns(B); this.front(B);
    this.rooms(R); this.walls(R); this.flights(R); this.gates(R); this.lifts(R);
    this.group.add(B.mesh(mats.struct, 'shibuya-station'), R.mesh(mats.struct, 'shibuya-station-rooms'), this.signs());
  }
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

  deck(B) {
    const wells = [...this.plan.flights.filter((F) => !F.up).flatMap((F) => F.well), ...this.plan.lifts.filter((q) => q.stops[0].y < 17).map((q) => q.ring)];
    for (let r = DECK.a; r < DECK.b; r++) {
      const low = r >= Math.floor(SPAN[1]), w = (a) => { const p = onWay(a, 0), s = onWay(a, 1); return Math.hypot(s[0] - p[0], s[1] - p[1]); };
      let L = [[[r, 0], [r + 1, 0], [r + 1, 1], [r, 1]].map(([a, u]) => { const [x, z] = onWay(a, u); return [x, railY(a) - UNDER, z, (a - r) * 8, u * w(a)]; })];
      for (const K of wells) L = L.flatMap((P) => minus(P, K, 0, 2)); // (open where a stair or a lift comes through)
      for (const q of L) {
        B.poly(79, C.ballast, q, [0, 1, 0]);
        for (let k = 1; k + 1 < q.length; k++) this.decks.push([...q[0].slice(0, 3), ...q[k].slice(0, 3), ...q[k + 1].slice(0, 3)]);
        if (!low) B.poly(r < SPAN[0] ? 73 : 74, r < SPAN[0] ? C.panel : C.conc, q.map(([x, y, z, u, v]) => [x, y - THICK, z, u, v]), [0, -1, 0]);
      }
      for (const u of [0, 1]) { // its edge: a parapet, and under it a fascia, or a wall down to the ground
        const p = onWay(r, u), s = onWay(r + 1, u), top = [railY(r) + 0.75, railY(r + 1) + 0.75], y0 = low ? null : Math.min(railY(r), railY(r + 1)) - UNDER - THICK;
        this.wall(B, r < SPAN[0] ? 98 : 76, r < SPAN[0] ? C.white : C.conc, p, s, top, { t: 0.28, y0, sd: r + u * 100 });
        if (r < SPAN[0]) { // a green band along the station's part of it
          const o = onWay(r, 0.5), sg = Math.sign((p[0] - o[0]) * (s[1] - p[1]) - (p[1] - o[1]) * (s[0] - p[0])) || 1, L_ = Math.hypot(s[0] - p[0], s[1] - p[1]), n = [(sg * (s[1] - p[1])) / L_, (-sg * (s[0] - p[0])) / L_];
          B.poly(79, C.green, [[p, 0, -0.75], [s, 1, -0.75], [s, 1, -0.3], [p, 0, -0.3]].map(([a, k, dy]) => [a[0] + n[0] * 0.2, railY(r + k) + dy, a[1] + n[1] * 0.2]), [n[0], 0, n[1]]);
        }
      }
    }
    // where the embankment starts: a wall across, facing the street
    const e = Math.floor(SPAN[1]);
    this.wall(B, 76, C.conc, onWay(e, 0), onWay(e, 1), railY(e) - UNDER - 0.1, { t: 0.5, sd: 7 });
  }

  // under the outer tracks, and between the middle two; none in the street
  columns(B) {
    const J = this.plan, out = J.halls.filter((h) => h.flat == null);
    // (clear of the stairs, the gates and the ways in: nobody walks into one)
    const near = (x, z) => J.flights.some((F) => !F.up && inside(x, z, F.quad(F.s0 - F.dir, F.past + F.dir * 2, F.lo - 0.8, F.hi + 0.8))) || J.lifts.some((q) => Math.hypot(x - q.x, z - q.z) < 3.6) || J.gateRows.some((g) => g.level === 'ground' && this.off(x, z, g.a, g.b) < 3.4) || J.mouths().some((m) => this.off(x, z, m.a, m.b) < 1.4);
    for (let r = DECK.a + 0.5; r < DECK.b; r += 1.3) {
      if (r > SPAN[0]) continue;
      const a = onWay(r, 0), b = onWay(r, 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], y = railY(r) - UNDER - THICK;
      for (const u of [3.4 / L, 0.55, 1 - 3.4 / L]) {
        const [x, z] = onWay(r, u); if (near(x, z)) continue;
        const g = this.ground(x, z) - 0.3, in_ = out.some((h) => inside(x, z, h.ring));
        B.box(in_ ? 98 : 93, in_ ? C.white : C.conc, [x, g, z], t, 0.45, 0.45, y - g);
        if (in_) B.box(79, C.green, [x, g + 0.3, z], t, 0.47, 0.47, 0.35);
        const c = 0.45, n = [-t[1], t[0]];
        this.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([p, q]) => [x + (t[0] * p + n[0] * q) * c, z + (t[1] * p + n[1] * q) * c]), g, y);
      }
    }
  }
  off(x, z, a, b) { const ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u); }
  // the station's outside under the deck, shut but for its ways in (the works are behind it)
  front(B) {
    const J = this.plan, room = (x, z) => J.halls.some((h) => h.flat == null && inside(x, z, h.ring)) || J.flights.some((F) => !F.up && inside(x, z, F.quad(F.s0, F.past))), roof = (r) => railY(r) - UNDER - THICK, run = (at, r0, r1, step, y) => {
      for (let r = r0; r < r1 - 0.01; ) { const shut = (q) => !room(...at(q + step / 2)); if (!shut(r)) { r += step; continue; } let e = r + step; while (e < r1 - 0.01 && e - r < step * 8 && shut(e)) e += step; const p = at(r), q = at(Math.min(e, r1)); this.wall(B, 98, C.white, p, q, [y(r), y(Math.min(e, r1))], { t: 0.2, sd: r * 3, out: Math.floor(r) % 4 === 1 ? { side: 1, kind: 100, col: 0xf4f3ee } : null }); r = e; }
    };
    for (const u of [0.004, 0.996]) run((r) => onWay(r, u), DECK.a, 20.2, 0.1, roof);
    for (const r of [DECK.a, 20.2]) run((u) => onWay(r, u), 0, 1, 0.02, () => roof(r));
  }

  // the halls' floors and ceilings (and the roof over those that stand free of any building)
  rooms(B) {
    const J = this.plan, flat = (P, y, k, col, up, d = 0) => B.poly(k, col, P.map(([x, z]) => [x, typeof y === 'function' ? y(x, z) : y, z, x, z]), [0, up, 0], d);
    const lay = (h, L, ceil) => {
      for (const P of L) flat(P, (x, z) => J.floorY(h, x, z), 99, C.floor, 1);
      if (h.flat != null) for (const P of L) flat(P, h.flat - 0.5, 74, C.conc, -1);
      for (const P of ceil) { flat(P, h.top, 73, C.panel, -1); if (h.flat != null) flat(P, h.top + 0.15, 79, C.conc, 1); }
    };
    for (const h of J.halls) {
      lay(h, J.pieces(h, h.flat == null ? 3 : 0), triangles(h.ring));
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
    for (const D of J.down) if (D.inside) flat([D.at(0, -D.hw), D.at(D.L, -D.hw), D.at(D.L, D.hw), D.at(0, D.hw)], D.h.top, 73, C.panel, -1);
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
    for (const m of J.mouths()) run(m.c, m.out, this.ground(...m.c));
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
      if (!ad) { this.wall(B, 98, C.white, a, b, y1, { t: 0.2, y0, sd: i }); continue; }
      const c = [[0, 1.4], [L - 1.4, L]].map(([p, q]) => [p, q]), at = (s) => [a[0] + d[0] * s, a[1] + d[1] * s];
      for (const [p, q] of c) this.wall(B, 98, C.white, at(p), at(q), y1, { t: 0.2, y0, sd: i });
      this.wall(B, 100, 0xf4f3ee, at(1.4), at(L - 1.4), y1, { t: 0.2, y0, sd: i, out: { side, kind: 98, col: C.white } });
    }
    for (const [a, b, y] of this.plan.lintels) this.wall(B, 98, C.white, a, b, y + 1.3, { t: 0.1, y0: y, solid: false });
  }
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
      const c = g.c, d = g.d;
      B.box(79, C.gate, [p[0], y, p[1]], c, 0.85, 0.12, 1.02, { top: 79, topCol: C.dark, sd: i });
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

  // THE SIGNS over the gates, the ways out and the stairs, both sides: the names on them are the station's own
  signs() {
    const jp = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', en = '"Segoe UI", "Helvetica Neue", sans-serif', J = this.plan, G = '#2f9e5b', rows = [], at = new Map();
    const row = (big, small, col = G) => { const k = big + small; if (!at.has(k)) { at.set(k, rows.length); rows.push([big, small, col]); } return at.get(k); };
    const pos = [], uv = [], idx = [], list = [];
    // centred at c, reading along d; from both sides
    const board = (c, d, w, v) => list.push([c, d, w, v]);
    const YAMA = row('1・2 山手線', 'Yamanote Line', '#8fc31f'), SAI = row('3・4 埼京線・湘南新宿', 'Saikyo / Shonan-Shinjuku', '#00ac9a');
    for (const g of J.gateRows) { const m = g.at(g.L / 2), y = g.y(g.L / 2); board([m[0], y + 3.05, m[1]], g.d, Math.min(4.4, g.L * 0.8), row(g.jp, g.en)); }
    for (const m of J.mouths()) { const y = this.ground(...m.c), d = [m.out[1], -m.out[0]]; board([m.c[0] + m.out[0] * 0.3, y + 4.6, m.c[1] + m.out[1] * 0.3], d, 5.2, row('渋谷駅 ' + m.jp, m.en)); }
    for (const F of J.flights) {
      const t = F.I.t(F.s1), across = [t[1], -t[0]], mid = (F.lo + F.hi) / 2, g = J.gateRows.find((q) => q.id === F.hall), p = F.I.at(F.s1 + F.dir * 0.9, mid), q = F.I.at(F.s0 - F.dir * 0.4, mid), w = Math.min(3.2, F.hi - F.lo);
      board([p[0], F.y1 + 2.75, p[1]], across, w, F.isle === 'a' ? YAMA : SAI); board([q[0], F.y0 + 2.75, q[1]], across, w, row(g.jp, g.en));
    }
    { const u = J.down[0], m = u.at(-0.6, 0); board([m[0], u.y0 + 2.75, m[1]], [-u.u[1], u.u[0]], 3.4, row('西口', 'West Exit')); const o = u.at(u.L + 0.3, 0); board([o[0], u.y1 + 3.9, o[1]], [-u.u[1], u.u[0]], 3.8, row('渋谷駅', 'Shibuya Station')); }
    { const u = J.down[1], m = u.at(-0.5, 0), o = u.at(u.L, 0); board([m[0], u.y0 + 2.9, m[1]], [-u.u[1], u.u[0]], 2.6, row('東口', 'East Side')); board([o[0], u.y1 + 2.9, o[1]], [-u.u[1], u.u[0]], 2.8, row('新南改札', 'New South Gate')); }
    board([121, LEVEL3 + 2.85, 75.4], [0.32, 0.95], 4.2, row('銀座線', 'Ginza Line', '#f39700')); board([99, LEVEL3 + 2.85, 79.6], [0.23, 0.97], 4.2, row('西口', 'West Exit'));
    const cv = document.createElement('canvas'), h = 128; cv.width = 1024; cv.height = h * rows.length; const g = cv.getContext('2d');
    rows.forEach(([big, small, col], k) => { const y = k * h; g.fillStyle = '#f7f7f4'; g.fillRect(0, y, 1024, h); g.fillStyle = col; g.fillRect(0, y + h - 20, 1024, 20); g.textBaseline = 'middle'; g.fillStyle = '#1d2026'; g.textAlign = 'left'; g.font = `bold 68px ${jp}`; g.fillText(big, 26, y + 54, 600); g.textAlign = 'right'; g.font = `600 40px ${en}`; g.fillText(small, 1000, y + 56, 350); });
    for (const [c, d, w, v] of list) { const H = w / 8; for (const f of [1, -1]) { const s = pos.length / 3, n = [-d[1], d[0]]; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const k = (a - 0.5) * w * f; pos.push(c[0] + d[0] * k + n[0] * 0.04 * f, c[1] + (b - 0.5) * H, c[2] + d[1] * k + n[1] * 0.04 * f); uv.push(a, 1 - (v + 1 - b) / rows.length); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const S = new THREE.BufferGeometry();
    S.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); S.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); S.setIndex(idx);
    const M = new THREE.Mesh(S, nightSign(new THREE.MeshBasicMaterial({ map: tex, color: 0xf0f0f0 })));
    M.frustumCulled = false; M.name = 'shibuya-station-signs';
    return M;
  }
}
