import * as JR from '../../../data/shibuyaJr.js';
import * as KEIO from '../../../data/shibuyaKeio.js';
import { JR_WAY, jrLevel, onJr } from '../../../data/shibuyaRail.js';
import { common, facing, inside, minus, triangles } from './shapes.js';

// A STATION AS IT STANDS: from its plan (data/shibuyaJr.js, and Keio's with it; the Ginza line's, shibuyaGinza.js) its floors,
// stairs, walls and openings, all in the surveyed square's metres. One reckoning for everybody who needs it: what is drawn and
// what is solid (rooms.js), where you and the station's people can walk (rails.js, stationNav.js), what of the surveyed
// buildings has to make way (clear.js).
export const PLAT = 1.1;             // a platform over the rails' heads
const BED = 0.42, THICK = 1.15;      // the tracks' deck: its top under the rails' heads, its depth
const HEAD = 2.35, SLAB = 0.5;       // headroom; how thick the third floor is
export const platY = (z) => jrLevel(z) + PLAT;
export const under = (z) => jrLevel(z) - BED - THICK; // the deck's underside

const mix = (a, b, f) => a + (b - a) * f;
// an island's own frame: at(s, o) → [x, z], s metres along it from the north, o across (+ east)
// (rail: how high its tracks' rails are; none: the JR line's own way. thick: the deck under them)
function islandOf({ line, from, to, rail, thick = THICK, ...more }) {
  const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const T = line.map((_, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const on = (s) => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const f = (s - S[i]) / (S[i + 1] - S[i]), a = line[i], b = line[i + 1], g = Math.max(0, Math.min(1, f)), tx = mix(T[i][0], T[i + 1][0], g), tz = mix(T[i][1], T[i + 1][1], g), l = Math.hypot(tx, tz); return { x: mix(a[0], b[0], f), z: mix(a[1], b[1], f), t: [tx / l, tz / l], half: mix(a[2], b[2], g) }; };
  const railAt = typeof rail === 'function' ? rail : rail != null ? () => rail : (q) => jrLevel(q.z), y = (s) => railAt(on(s)) + PLAT;
  return { ...more, from, to, on, half: (s) => on(s).half, y, under: (s) => y(s) - PLAT - BED - thick, at: (s, o = 0) => { const q = on(s); return [q.x + q.t[1] * o, q.z - q.t[0] * o]; }, t: (s) => on(s).t };
}
// cut [a, b] into steps of about d, with the marks among them
const steps = (a, b, d, marks = []) => { const M = [a, ...marks.filter((m) => m > a + 0.01 && m < b - 0.01).sort((p, q) => p - q), b], out = [a]; for (let i = 0; i + 1 < M.length; i++) { const n = Math.max(1, Math.ceil((M[i + 1] - M[i]) / d)); for (let k = 1; k <= n; k++) out.push(M[i] + ((M[i + 1] - M[i]) * k) / n); } return out; };

const joined = (parts) => { const all = (k) => parts.flatMap((p) => p[k] || []), one = (k) => Object.assign({}, ...parts.map((p) => p[k])); return { ISLES: one('ISLES'), LEVEL: one('LEVEL'), CEIL: one('CEIL'), ...Object.fromEntries(['FLIGHTS', 'LIFTS', 'WORKS', 'HALLS', 'GATES', 'JOINS', 'MOUTHS', 'DOWN', 'ROOMS'].map((k) => [k, all(k)])) }; };
export class JrPlan {
  // ground(x, z): how high the street is; parts: the stations in it (the JR one, with Keio's across the street, whose decks meet)
  constructor(ground, parts = [JR, KEIO]) {
    const { ISLES, LEVEL, CEIL, FLIGHTS, HALLS, DOWN } = this.data = joined(parts); this.jr = parts.includes(JR); this.LEVEL = LEVEL;
    this.ground = ground; this.isles = Object.fromEntries(Object.entries(ISLES).map(([k, v]) => [k, islandOf(v)]));
    this.halls = HALLS.map((h) => ({ ...h, flat: LEVEL[h.level] ?? null, top: h.top ?? CEIL[h.level], holes: [] }));
    this.walls = [];   // { a, b, y0, y1, kind: 'wall' | 'rail' | 'glass' | 'gate', … }: what nobody walks through
    this.flights = FLIGHTS.map((F) => this.flight(F));
    this.down = DOWN.map((D) => this.outside(D));
    this.lifts = this.liftsOf();
    this.platforms(); this.shafts(); this.rooms(); this.gates(); this.works();
  }
  hall(id) { return this.halls.find((h) => h.id === id); }
  floorY(h, x, z) { return h.flat ?? this.ground(x, z) + 0.05; }
  wall(a, b, y0, y1, kind = 'wall', more = {}) { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) this.walls.push({ a, b, y0, y1, kind, ...more }); }

  // a stair (or a row of stair and escalators side by side) between an island and a hall
  flight(F) {
    const I = this.isles[F.isle], h = this.hall(F.hall), [s0, s1] = F.at, dir = Math.sign(s1 - s0), foot = I.at(s1), lo = Math.min(...F.lanes.map((l) => l[0] - l[1])) - 0.12, hi = Math.max(...F.lanes.map((l) => l[0] + l[1])) + 0.12;
    const y0 = I.y(s0), y1 = this.floorY(h, ...foot), y = (s) => mix(y0, y1, Math.max(0, Math.min(1, (s - s0) / (s1 - s0)))), when = (v) => s0 + (s1 - s0) * Math.max(0, Math.min(1, (v - y0) / (y1 - y0)));
    const up = y1 > y0, quad = (a, b, p = lo, q = hi) => facing([I.at(a, p), I.at(b, p), I.at(b, q), I.at(a, q)]);
    // the opening it goes through: down through the platform and the deck; up through the hall's floor
    const open = up ? [when(y1 - SLAB - HEAD), s1] : [s0, when(I.under(s1) - HEAD)];
    // where there is no walking under it (up), on the platform
    const low = up ? [s0, when(y0 + HEAD)] : null;
    const cuts = steps(Math.min(...open), Math.max(...open), 3), well = cuts.slice(1).map((b, i) => quad(cuts[i], b));
    const past = s1 + dir * 3.2; // (the landing at its foot, on into the hall)
    return { ...F, I, h, s0, s1, dir, lo, hi, y0, y1, y, up, open, low, well, past, quad, foot, when };
  }
  outside(D) {
    const h = this.hall(D.hall), L = Math.hypot(D.b[0] - D.a[0], D.b[1] - D.a[1]), u = [(D.b[0] - D.a[0]) / L, (D.b[1] - D.a[1]) / L], y0 = h.flat, y1 = this.LEVEL[D.to] ?? this.ground(...D.b) + 0.05, at = (s, o) => [D.a[0] + u[0] * s - u[1] * o, D.a[1] + u[1] * s + u[0] * o];
    const y = (s) => mix(y0, y1, Math.max(0, Math.min(1, s / L)));
    for (const o of [-D.hw, D.hw]) for (const [p, q] of pairs(steps(D.inside ? -0.9 : 0, L, D.inside ? 4 : 2))) D.inside ? this.wall(at(p, o * 1.03), at(q, o * 1.03), Math.min(y1, y(q)) - 0.3, h.top, 'wall') : this.wall(at(p, o), at(q, o), y(q), y(p) + 1.1, 'rail', { ya: y(p), yb: y(q) });
    if (D.front) for (const o of [-D.hw, D.hw]) this.wall(at(L, o * 1.03), at(L + D.front - 0.3, o * 1.03), y1 - 0.3, y1 + 3.3);
    if (D.to) for (const q of this.halls) if (q.level === D.to) q.holes.push(facing([at(0, -D.hw), at(L, -D.hw), at(L, D.hw), at(0, D.hw)])); // (no floor of the hall below under the steps)
    if (D.inside) this.wall(at(L, -D.hw), at(L, D.hw), y1 + 3.3, h.top); // (its front, over the way out)
    return { ...D, h, L, u, at, y, y0, y1, quad: facing([at(-0.05, -D.hw), at(L + 0.4, -D.hw), at(L + 0.4, D.hw), at(-0.05, D.hw)]) };
  }
  liftsOf() {
    return this.data.LIFTS.map((q) => {
      const I = this.isles[q.isle], [x, z] = I.at(q.s, q.o), t = I.t(q.s), stops = [];
      for (const [k, d] of Object.entries(q.doors)) { const h = k === 'platform' ? null : this.hall(k), y = h ? this.floorY(h, x, z) : I.y(q.s), top = h ? h.top : y + 2.9; stops.push({ hall: k, y, top, d, stand: I.at(q.s + d * 2.1, q.o), t: [t[0] * d, t[1] * d] }); }
      stops.sort((a, b) => a.y - b.y);
      const ring = facing([[-1.15, -1.1], [1.15, -1.1], [1.15, 1.1], [-1.15, 1.1]].map(([a, b]) => [x + t[0] * a + t[1] * b, z + t[1] * a - t[0] * b]));
      for (const e of stops) ring.forEach((p, i) => this.wall(p, ring[(i + 1) % 4], e.y - 0.2, e.top, 'lift'));
      return { ...q, x, z, t, ring, stops };
    });
  }
  // the platforms, a length at a time, open where a stair goes down, and with nothing under the first steps of one that goes up
  // (or you walked on along the platform, into its steps); no wider than they are
  platforms() {
    this.plats = [];
    for (const [k, I] of Object.entries(this.isles)) {
      const mine = this.flights.filter((F) => F.isle === k), gap = (F) => F.low || F.open, S = steps(I.from, I.to, 4, mine.flatMap(gap));
      for (const [a, b] of pairs(S)) {
        const m = (a + b) / 2, W = mine.filter((F) => m > Math.min(...gap(F)) && m < Math.max(...gap(F))).sort((p, q) => p.lo - q.lo);
        let l = null; const put = (o0, o1) => this.plats.push({ isle: k, a, b, o0, o1 }); // (null: its own edge)
        for (const F of W) { put(l, F.lo); l = F.hi; } put(l, null);
      }
      // a rail across each end
      for (const s of [I.from, I.to]) { if (I.open?.includes(s === I.from ? 'from' : 'to')) continue; const h = I.half(s), y = I.y(s); this.wall(I.at(s, -h), I.at(s, h), y, y + 1.2, 'rail', { ya: y, yb: y }); }
    }
  }
  // what closes the stairs in
  shafts() {
    for (const F of this.flights) {
      const { I, h, lo, hi, y, s0, s1, dir, up } = F, side = (o, a, b, y0, y1, kind = 'wall') => { for (const [p, q] of pairs(steps(Math.min(a, b), Math.max(a, b), 3))) this.wall(I.at(p, o), I.at(q, o), typeof y0 === 'function' ? Math.min(y0(p), y0(q)) : y0, typeof y1 === 'function' ? Math.max(y1(p), y1(q)) : y1, kind, kind === 'rail' ? { ya: y0(p), yb: y0(q) } : {}); }, across = (s, y0, y1, kind = 'wall') => this.wall(I.at(s, lo), I.at(s, hi), y0, y1, kind, kind === 'rail' ? { ya: y0, yb: y0 } : {});
      const Y = (s) => I.y(s);
      if (!up) {
        const g = Math.min(this.ground(...F.foot), this.ground(...I.at(s0))) - 0.3, end = F.open[1];
        for (const o of [lo, hi]) { side(o, s0, s1, g, (s) => I.under(s)); side(o, s0, end, (s) => I.under(s), Y, 'cheek'); side(o, s0, end, Y, (s) => Y(s) + 1.1, 'rail'); this.landing(F, o, g, h.flat == null ? I.under(s1) : h.top); }
        { const c = steps(Math.min(s1, F.when(F.y1 + HEAD)), Math.max(s1, F.when(F.y1 + HEAD)), 3); h.holes.push(...pairs(c).map(([p, q]) => F.quad(p, q))); }
        across(s0, g, I.under(s0)); across(end, Y(end), Y(end) + 1.1, 'rail'); this.wall(I.at(end, lo), I.at(end, hi), I.under(end), Y(end), 'cheek');
      } else {
        const low = F.low[1], in_ = this.inHall(h, ...I.at(F.open[0] + dir, (lo + hi) / 2)), Yh = h.flat;
        for (const o of [lo, hi]) {
          side(o, s0 - dir * 0.05, low, Y, y);                                     // (closed in underneath, as far as you would knock your head)
          side(o, s0, F.open[0], y, (s) => y(s) + 1.1, 'rail');
          side(o, F.open[0], s1, y, (s) => Yh - SLAB, 'cheek');
          if (in_) { side(o, F.open[0], s1, () => Yh, () => Yh + 1.1, 'rail'); this.landing(F, o, Yh - SLAB, h.top, F.open[0]); } else { side(o, F.open[0], s1, Yh - SLAB, h.top); this.landing(F, o, Yh - SLAB, h.top); }
        }
        across(low, Y(low), Y(low) + HEAD);
        if (in_) { across(F.open[0], Yh, Yh + 1.1, 'rail'); h.holes.push(...F.well); } else across(F.open[0], Yh - SLAB, h.top);
      }
    }
  }
  // the sides of the few steps between a stair's foot and the hall, where the hall isn't there yet
  landing(F, o, y0, y1, from = F.s1) {
    const S = steps(Math.min(from, F.past), Math.max(from, F.past), 0.4);
    for (const [p, q] of pairs(S)) { if ([p, (p + q) / 2, q].some((s) => { const m = F.I.at(s, o); return !this.halls.some((h) => h.level === F.h.level && inside(m[0], m[1], h.ring)); })) this.wall(F.I.at(p, o), F.I.at(q, o), y0, y1, 'wall'); }
  }
  // is (x, z) by the way out of a stair, on its landing (or, of one that comes down, in its shaft)?
  onLanding(level, x, z, m = 0) { return this.flights.some((F) => F.h.level === level && inside(x, z, F.quad(F.up ? F.open[0] : F.s0, F.past, F.lo + 0.1 - m, F.hi - 0.1 + m))); }
  inHall(h, x, z) { return inside(x, z, h.ring) && !h.holes.some((K) => inside(x, z, K)); }
  // the halls' walls, but where a gate, a stair or a way out is, or one hall runs on into the next
  rooms() {
    const { GATES, MOUTHS, JOINS } = this.data, seen = []; this.lintels = []; // (over a stair's way in: between the hall's ceiling and the shaft's)
    const lines = [...GATES.map((g) => ({ a: g.a, b: g.b, level: g.level })), ...MOUTHS.map((g) => ({ ...g, level: g.level || 'ground' })), ...JOINS];
    // (the open end of a platform, where the hall before its buffers begins)
    for (const I of Object.values(this.isles)) for (const e of I.open || []) for (const h of this.halls) if (h.flat != null && Math.abs(h.flat - I.y(I[e])) < 0.4) lines.push({ a: I.at(I[e], -I.half(I[e])), b: I.at(I[e], I.half(I[e])), level: h.level, wide: 0.7 });
    for (const D of this.down) lines.push({ a: D.at(0, -D.hw), b: D.at(0, D.hw), level: D.h.level, wide: 0.9 });
    const foot = (level, x, z) => this.down.some((D) => (D.to || 'street') === level && inside(x, z, D.quad)); // (a stair comes in through this hall's wall)
    const by = (x, z, l, m = 0.12) => { const ex = l.b[0] - l.a[0], ez = l.b[1] - l.a[1], L2 = ex * ex + ez * ez, u = ((x - l.a[0]) * ex + (z - l.a[1]) * ez) / L2; return u > 0 && u < 1 && Math.hypot(x - l.a[0] - ex * u, z - l.a[1] - ez * u) < (l.wide || m); };
    for (const h of this.halls) for (let i = 0; i < h.ring.length; i++) {
      const a = h.ring[i], b = h.ring[(i + 1) % h.ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.2)), at = (k) => [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)];
      const open = (k) => { const [x, z] = at(k + 0.5); return lines.some((l) => l.level === h.level && by(x, z, l)) || this.onLanding(h.level, x, z) || foot(h.level, x, z) || (h.id === 'passage' && this.toGinza(x, z)) || seen.some((l) => l.level === h.level && by(x, z, l, 0.05)); };
      for (let k = 0; k < n; ) { if (open(k)) { if (h.flat == null && this.onLanding(h.level, ...at(k + 0.5))) this.lintels.push([at(k), at(k + 1), h.top]); k++; continue; } let e = k + 1; while (e < n && !open(e)) e++; const p = at(k ? k - 1.3 : -0.6), q = at(e < n ? e + 1.3 : n + 0.6), y0 = Math.min(this.floorY(h, ...p), this.floorY(h, ...q)) - (h.flat ? SLAB : 0.4); this.wall(p, q, y0, h.top, 'wall', { hall: h.id }); k = e; }
      seen.push({ a, b, level: h.level });
    }
  }
  toGinza(x, z) { const [a, b] = [[135, 64.8], [138.2, 74.3]], ex = b[0] - a[0], ez = b[1] - a[1], u = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez); return u > 0.03 && u < 0.97 && Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u) < 0.2; }
  // a row of ticket gates across the way, glass to either side of it
  gates() {
    this.gateRows = this.data.GATES.map((g) => {
      const h = this.halls.find((q) => q.level === g.level), L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), d = [(g.b[0] - g.a[0]) / L, (g.b[1] - g.a[1]) / L], c = [-d[1], d[0]], W = Math.min(1.12, (L - 0.3) / g.n), s0 = (L - g.n * W) / 2, at = (s, o = 0) => [g.a[0] + d[0] * s + c[0] * o, g.a[1] + d[1] * s + c[1] * o], y = (s) => this.floorY(h, ...at(s)), posts = [];
      for (let i = 0; i <= g.n; i++) { const s = s0 + i * W; posts.push({ p: at(s), y: y(s) }); this.wall(at(s, -0.85), at(s, 0.85), y(s) - 0.1, y(s) + 1.1, 'gate', { i }); }
      for (const [a, b] of [[0, s0 - 0.12], [s0 + g.n * W + 0.12, L]]) if (b - a > 0.15) this.wall(at(a), at(b), Math.min(y(a), y(b)), Math.max(y(a), y(b)) + 1.5, 'glass');
      return { ...g, L, d, c, at, h, y, W, posts };
    });
  }
  works() {
    this.hoardings = this.data.WORKS.map(([k, a, b, w, o]) => { const I = this.isles[k], y = I.y((a + b) / 2), ends = steps(a, b, 6); for (const u of [-w, w]) for (const [p, q] of pairs(ends)) this.wall(I.at(p, o + u), I.at(q, o + u), y - 0.1, y + 2.6, 'works'); for (const s of [a, b]) this.wall(I.at(s, o - w), I.at(s, o + w), y - 0.1, y + 2.6, 'works'); return { isle: k, a, b, w, o, y }; });
  }

  // ---- where one can walk: convex pieces of level (or evenly sloping) floor
  // each { P: [[x, z], [x, z]], N, y: [y0, y1], lo, hi, stair } : the strips railways.js keeps its floors in, + east of the line
  strips() {
    const out = [], strip = (I, a, b, l0, l1, h0, h1, ya, yb, more) => { const p = I.on(a), q = I.on(b), n = (e) => [e.t[1], -e.t[0]]; out.push({ P: [[p.x, p.z], [q.x, q.z]], N: [n(p), n(q)], y: [ya, yb], lo: Math.min(l0, l1), hi: Math.max(h0, h1), ...more }); };
    for (const p of this.plats) { const I = this.isles[p.isle], e = (s, sg) => sg * I.half(s); strip(I, p.a, p.b, p.o0 ?? e(p.a, -1), p.o0 ?? e(p.b, -1), p.o1 ?? e(p.a, 1), p.o1 ?? e(p.b, 1), I.y(p.a), I.y(p.b)); }
    for (const F of this.flights) for (const [a, b] of pairs(steps(Math.min(F.s0, F.s1), Math.max(F.s0, F.s1), 2.5))) strip(F.I, a, b, F.lo, F.lo, F.hi, F.hi, F.y(a), F.y(b), { stair: true });
    for (const F of this.flights) if (F.h.flat != null) for (const [a, b] of pairs(steps(Math.min(F.s1, F.past), Math.max(F.s1, F.past), 1.6))) strip(F.I, a, b, F.lo, F.lo, F.hi, F.hi, F.h.flat, F.h.flat);
    for (const D of this.down) { const n = [-D.u[1], D.u[0]], q = (s) => [D.a[0] + D.u[0] * s, D.a[1] + D.u[1] * s]; out.push({ P: [q(-0.8), q(0)], N: [n, n], y: [D.y0, D.y0], lo: -D.hw, hi: D.hw }); out.push({ P: [q(0), q(D.L)], N: [n, n], y: [D.y0, D.y1], lo: -D.hw, hi: D.hw, stair: true }); }
    return out;
  }
  // the halls' floors as outlines: { ring, holes, level, y(x, z) }
  floors() { return this.halls.map((h) => ({ id: h.id, ring: h.ring, holes: h.holes, flat: h.flat, y: (x, z) => this.floorY(h, x, z) })); }
  // a hall's floor in convex pieces, its openings and the lifts' shafts cut out; fine: no piece over so many metres (it lies on the ground)
  pieces(h, fine = 0) {
    let L = triangles(h.ring);
    for (const K of [...h.holes, ...this.lifts.filter((q) => q.stops.some((e) => e.hall === h.id)).map((q) => q.ring)]) L = L.flatMap((P) => minus(P, K));
    if (!fine) return L;
    const out = [];
    for (const P of L) { const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / fine); i * fine < Math.max(...xs); i++) for (let j = Math.floor(Math.min(...zs) / fine); j * fine < Math.max(...zs); j++) { const x = i * fine, z = j * fine, q = common(P, [[x, z], [x + fine, z], [x + fine, z + fine], [x, z + fine]]); if (q) out.push(q); } }
    return out;
  }
  // ---- what has to be clear of the surveyed buildings: { ring (convex, facing), y0, y1 }
  clear() {
    if (this.room) return this.room;
    const out = [], put = (P, y0, y1) => out.push({ ring: P, y0, y1 });
    for (const h of this.halls) for (const P of triangles(h.ring)) put(P, h.flat == null ? -50 : h.flat - SLAB, h.top + 0.15);
    for (const F of this.flights) {
      if (F.up) { put(F.quad(F.open[0], F.past, F.lo - 0.2, F.hi + 0.2), F.h.flat - SLAB, F.h.top + 0.15); put(F.quad(F.s0, F.open[0]), F.y0, F.h.flat); }
      else put(F.quad(F.s0, F.past, F.lo - 0.2, F.hi + 0.2), -50, F.y0);
    }
    // (front: how far its foot is behind the building's own front, where that is a shop's window: open to the street)
    for (const D of this.down) if (D.front) put(facing([D.at(D.L, -D.hw - 0.2), D.at(D.L + D.front, -D.hw - 0.2), D.at(D.L + D.front, D.hw + 0.2), D.at(D.L, D.hw + 0.2)]), -50, D.y1 + 3.3);
    for (const D of this.down) put(facing([D.at(-1, -D.hw - 0.2), D.at(D.L + 1, -D.hw - 0.2), D.at(D.L + 1, D.hw + 0.2), D.at(-1, D.hw + 0.2)]), this.LEVEL[D.to] == null ? -50 : D.y1 - SLAB, D.h.top + 0.15);
    for (const I of Object.values(this.isles)) for (const [a, b] of pairs(steps(I.from - 2, I.to + 2, 8))) { const w = Math.max(I.half(a), I.half(b)) + 3.4, y = I.y(a); const e = I.room ? I.half(a) + I.room : w; put(facing([I.at(a, -w), I.at(b, -w), I.at(b, e), I.at(a, e)]), I.top ? I.under(a) - 0.05 : y - PLAT - BED - 0.2, I.top ? I.top + 0.1 : y + 5.2); }
    for (const q of this.data.ROOMS) put(facing(q.ring), q.y0, q.y1);
    if (!this.jr) return (this.room = out);
    // (the survey's own station under the tracks, as far as the new one stands: its old walls would show through the new)
    for (let r = 0; r < 20; r++) { const e = (i) => { const [a, b, c, d] = JR_WAY[i], l = Math.hypot(c - a, d - b), u = [((c - a) / l) * 1.4, ((d - b) / l) * 1.4]; return [[a - u[0], b - u[1]], [c + u[0], d + u[1]]]; }, [p, q] = e(r), [s, t] = e(r + 1); put(facing([p, s, t, q]), -50, Math.max(jrLevel((p[1] + q[1]) / 2), jrLevel((s[1] + t[1]) / 2)) + 0.8); }
    return (this.room = out);
  }
  // is (x, z) on the station's own deck, or within m of it? (what the map and the survey have there is not wanted)
  static onDeck(x, z, m = 1.4) { const q = onJr(x, z, m) || (z < 24 ? onJr(x, z + 4, m) : null); return !!q && q.row < 31; }
  mouths() { return this.data.MOUTHS.map((m) => { const L = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), h = this.halls.find((q) => q.level === (m.level || 'ground') && !q.paid && q.ring.some((p) => p[0] === m.a[0] && p[1] === m.a[1])), c = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2]; let n = [-(m.b[1] - m.a[1]) / L, (m.b[0] - m.a[0]) / L]; if (inside(c[0] + n[0], c[1] + n[1], h.ring)) n = [-n[0], -n[1]]; return { ...m, L, c, out: n, y: this.floorY(h, ...c) }; }); }
}
export const pairs = (S) => S.slice(1).map((b, i) => [S[i], b]);
