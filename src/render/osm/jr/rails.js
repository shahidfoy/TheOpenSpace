import { JrPlan } from './plan.js';
import { inside } from './shapes.js';
import * as GINZA from '../../../data/shibuyaGinza.js';

// SHIBUYA'S STATIONS AS THE RAILWAY HAS THEM (railways.js): their island platforms drawn, the JR ones with their canopies, and everything in it
// that one walks on or is stopped by, in the tile's own metres. The halls, the stairs and the walls are drawn with the square
// (shibuyaStation.js); the plan is the same one (plan.js).
// zone: the square as the tile sees it (osmLayer.zoneFrame); gnd(x, z): the tile's ground
const BENCH = 0.42;
// of: 'west', the JR station with Keio's, or 'ginza'
export function jrStation(of, zone, gnd, { tile, plat, edge, canopy, frame, lampG, seat }, { floors, benches }) {
  const ax = zone.x(0), kx = zone.x(1) - ax, az = zone.s(0), kz = zone.s(1) - az, X = (x) => (x - ax) / kx, Z = (z) => (z - az) / kz, H = zone.off, J = new JrPlan((x, z) => gnd(X(x), Z(z)) - H, of === 'ginza' ? [GINZA] : undefined);
  // ---- floors
  const line = (f) => f.P.map(([x, z], i) => ({ x: X(x), z: Z(z), s: i * Math.hypot(f.P[1][0] - f.P[0][0], f.P[1][1] - f.P[0][1]) }));
  for (const f of J.strips()) floors.push({ P: line(f), N: f.N, y: f.y.map((v) => v + H), lo: f.lo, hi: f.hi, plat: true, part: true, under: false, ...(f.stair ? { steps: true } : {}) });
  for (const D of J.down) floors.push({ P: [D.a, D.b].map(([x, z], i) => ({ x: X(x), z: Z(z), s: i * D.L })), N: [[-D.u[1], D.u[0]], [-D.u[1], D.u[0]]], y: [D.y0 + H, D.y1 + H], hw: D.hw - 0.1, stair: true });
  for (const h of J.floors()) { // (an outline: a line down its middle for the grid, wide enough for all of it)
    const xs = h.ring.map((p) => X(p[0])), zs = h.ring.map((p) => Z(p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), m = (z0 + z1) / 2, w = (z1 - z0) / 2 + 0.1, y = (h.flat ?? J.ground(...h.ring[0])) + H;
    floors.push({ P: [{ x: x0, z: m, s: 0 }, { x: x1, z: m, s: x1 - x0 }], N: [[0, 1], [0, 1]], y: [y, y], lo: -w, hi: w, plat: true, ring: h.ring.flat(), at: (lx, lz) => { const x = ax + lx * kx, z = az + lz * kz; return lx < x0 || lx > x1 || lz < z0 || lz > z1 || !inside(x, z, h.ring) || h.holes.some((K) => inside(x, z, K)) ? null : h.y(x, z) + H; } });
  }
  // (what stops the station's people: a wall's foot and top as stationNav.js asks after them, a step of grace over it)
  const walls = J.walls.map((w) => [X(w.a[0]), Z(w.a[1]), (w.ya ?? w.y0) + H, X(w.b[0]), Z(w.b[1]), (w.yb ?? w.y0) + H, (w.ya == null ? w.y1 : Math.max(w.ya, w.yb) + 1.1) + H - 1.25]);

  // ---- the platforms
  const at = (I, s, o, dy = 0) => { const [x, z] = I.at(s, o); return [X(x), I.y(s) + dy + H, Z(z)]; };
  for (const p of J.plats) {
    if (J.isles[p.isle].own) continue; // (drawn with its hall: keio.js, ginzaStation.js)
    const I = J.isles[p.isle], o = (s, sg, v) => v ?? sg * I.half(s), a0 = o(p.a, -1, p.o0), b0 = o(p.b, -1, p.o0), a1 = o(p.a, 1, p.o1), b1 = o(p.b, 1, p.o1);
    tile.quad(at(I, p.a, a0), at(I, p.b, b0), at(I, p.b, b1), at(I, p.a, a1), [0, 1, 0], [a0, p.a, b0, p.b, b1, p.b, a1, p.a]);
  }
  for (const [k, I] of Object.entries(J.isles)) {
    const mine = J.flights.filter((F) => F.isle === k), lifts = J.lifts.filter((q) => q.isle === k), works = J.hoardings.filter((q) => q.isle === k);
    const busy = (s, m) => mine.some((F) => { const [a, b] = F.up ? [F.s0, F.s1] : F.open; return s > Math.min(a, b) - m && s < Math.max(a, b) + m; }) || works.some((q) => s > q.a - m && s < q.b + m) || lifts.some((q) => Math.abs(q.s - s) < 1.6 + m);
    // (an up-stair goes through the roof, and so does a lift that goes on up)
    const roofed = (s) => !mine.some((F) => F.up && s > Math.min(F.s0, F.s1) + 1 && s < Math.max(F.s0, F.s1) + 1.2 && s > Math.min(F.s0 + F.dir * 4, F.s1)) && !lifts.some((q) => q.stops.at(-1).hall !== 'platform' && Math.abs(q.s - s) < 1.7);
    for (let s = I.from; s < I.to - 0.01; s += 4) {
      const e = Math.min(I.to, s + 4);
      for (const g of I.quiet ? [-1] : [-1, 1]) { // (quiet: a wall along its other side)
        const p = g * I.half(s), q = g * I.half(e), t = I.t(s), n = [t[1] * g, 0, -t[0] * g];
        plat.quad(...(g > 0 ? [at(I, e, q, -1.1), at(I, s, p, -1.1), at(I, s, p), at(I, e, q)] : [at(I, s, p, -1.1), at(I, e, q, -1.1), at(I, e, q), at(I, s, p)]), n);
        const band = (G, u, v, h) => { const c = [at(I, s, p - g * u, h), at(I, e, q - g * u, h), at(I, e, q - g * v, h), at(I, s, p - g * v, h)]; G.quad(...(g < 0 ? c : [c[3], c[2], c[1], c[0]]), [0, 1, 0], [0, 0, 4 / 0.3, 0, 4 / 0.3, 1, 0, 1]); };
        band(edge, 0.78, 1.08, 0.012);
      }
    }
    // the canopy: a flat roof with a beam and lamps under each side of it; a column in the middle where there is room for
    // one, else one to either side
    const TOP = 3.7;
    for (let s = I.from + 1; s < I.to - 1.01; s += 2) {
      if (I.roof === false) break; // (it is indoors)
      if (!roofed(s) || !roofed(s + 1) || !roofed(s + 1.99)) continue;
      const e = s + 2, w0 = I.half(s) + 0.35, w1 = I.half(e) + 0.35;
      canopy.quad(at(I, s, -w0, TOP + 0.16), at(I, e, -w1, TOP + 0.16), at(I, e, w1, TOP + 0.16), at(I, s, w0, TOP + 0.16), [0, 1, 0]);
      frame.quad(at(I, s, w0, TOP), at(I, e, w1, TOP), at(I, e, -w1, TOP), at(I, s, -w0, TOP), [0, -1, 0]); // (dark steel over your head)
      const t = I.t(s + 1);
      for (const g of [-1, 1]) { const c = at(I, s + 1, g * (I.half(s + 1) + 0.33), TOP - 0.06), l = at(I, s + 1, g * I.half(s + 1) * 0.5, TOP - 0.1); frame.box(c[0], c[1], c[2], 2.02, 0.24, 0.07, Math.atan2(-t[1], t[0])); lampG.box(l[0], l[1], l[2], 1.5, 0.06, 0.12, Math.atan2(-t[1], t[0])); }
    }
    for (let s = I.from + 4; s < I.to - 3; s += 8) {
      const t = I.t(s), rot = Math.atan2(-t[1], t[0]); if (I.roof === false) { if (I.top && !I.own && I.half(s) > 2.6 && !busy(s, 0.8)) { const c = at(I, s, 0), h = I.top - I.y(s); canopy.box(c[0], c[1], c[2], 0.62, h, 0.62, rot); } continue; } // (a hall's own columns)
      if (!roofed(s)) continue; const O = busy(s, 0.6) ? [-1, 1].map((g) => g * (I.half(s) - 1.35)) : [0];
      for (const o of O) { const c = at(I, s, o); if (O.length > 1 && J.flights.some((F) => F.isle === k && o > F.lo - 0.3 && o < F.hi + 0.3 && s > Math.min(F.s0, F.s1) - 0.5 && s < Math.max(F.s0, F.s1) + 0.5)) continue; frame.box(c[0], c[1], c[2], 0.26, TOP, 0.22, rot); }
      const b = at(I, s, 0, TOP - 0.22); frame.box(b[0], b[1], b[2], 0.18, 0.22, I.half(s) * 2, rot);
    }
    for (let s = I.from + 8; s < I.to - 6; s += 8) { // a bench between two columns, back to back
      if (busy(s, 2) || I.quiet) continue; const t = I.t(s), rot = Math.atan2(-t[1], t[0]);
      for (const g of [-1, 1]) { const c = at(I, s, g * 0.3); seat.box(c[0], c[1] + BENCH, c[2], 1.9, 0.06, 0.42, rot); benches.push([c[0], c[1], c[2], Math.atan2(t[1] * g, -t[0] * g), 0.48, 0.7]); const b = at(I, s, g * 0.09, 0.5); seat.box(b[0], b[1], b[2], 1.9, 0.36, 0.05, rot); for (const d of [-0.75, 0.75]) { const q = at(I, s + d, g * 0.3); frame.box(q[0], q[1], q[2], 0.06, BENCH, 0.36, rot); } }
    }
  }
  const clearAt = (I, k, s) => !J.flights.some((F) => F.isle === k && s > Math.min(F.s0, F.s1) - 1.5 && s < Math.max(F.s0, F.s1) + 1.5) && !J.lifts.some((q) => q.isle === k && Math.abs(q.s - s) < 2.5);
  return {
    of, walls, plan: J,
    // the lifts, each landing with the next one it goes on to
    lifts: J.lifts.flatMap((q) => q.stops.map((e, i) => { const n = q.stops[(i + 1) % q.stops.length]; return { id: q.id, x: X(e.stand[0]), z: Z(e.stand[1]), y: e.y + H, to: { x: X(n.stand[0]), z: Z(n.stand[1]), y: n.y + H, out: n.t } }; })),
    doors: J.mouths().map((m) => { const x = X(m.c[0] - m.out[0] * 0.7), z = Z(m.c[1] - m.out[1] * 0.7); return { x, z, y: m.level ? m.y + H + 0.05 : gnd(x, z) + 0.05, out: m.out, under: false }; }),
    // where the name boards hang along the side of an island a track runs by, near the point (x, z)
    boards(x, z) {
      let best = null; const u = ax + x * kx, v = az + z * kz;
      for (const [k, I] of Object.entries(J.isles)) for (let s = I.from; s < I.to; s += 3) for (const g of [-1, 1]) { const [p, q] = I.at(s, g * (I.half(s) + 1.55)), d = Math.hypot(p - u, q - v); if (!best || d < best.d) best = { d, k, I, g, s }; }
      const { k, I, g } = best, out = []; for (const f of [0.08, 0.24, 0.4, 0.56, 0.72, 0.88]) { let s = I.from + (I.to - I.from) * f; for (let n = 0; n < 8 && !clearAt(I, k, s); n++) s += 2; if (!clearAt(I, k, s)) continue; const t = I.t(s); out.push({ at: at(I, s, g * (I.half(s) * 0.5), 3.0), turn: Math.atan2(t[1], -t[0]) }); }
      const m = I.stop ?? best.s; // (trains come to stand with their middle here: trains.js findStops)
      return { stand: at(I, m, g * (I.half(m) - 1)), list: out };
    },
  };
}
