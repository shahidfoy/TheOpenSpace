import { PLAT } from './plan.js';
import { RAIL, shell, TOP, TRACKS } from '../../../data/shibuyaKeio.js';
import { C, mix } from './rooms.js';
import { minus, facing } from './shapes.js';

// KEIO'S TRACKS THROUGH MARK CITY, drawn: the deck they lie on, the walls and the ceiling of the hall round them and of the
// way on into the hill, the buffers at their end. (Its platforms: rails.js; its concourse and gates: rooms.js.)
const DECK = RAIL - 0.42, UNDER = RAIL - 1.12; // (west of the platforms all of it climbs with the rails: q.y)
// the glass over track 2: it springs from the dark wall at GLASS and bends in to the ceiling, LEAN over the track
const GLASS = RAIL + 3, LEAN = 1.5;
export function keioShell(B, st) {
  const S = shell(), J = st.plan, holes = J.flights.filter((F) => F.isle === 'k');
  const flat = (P, y, kind, col, up, up_ = () => 0) => B.poly(kind, col, P.map(([x, z]) => [x, y + up_(x, z), z, z * 0.375 - x * 0.927, x * 0.375 + z * 0.927]), [0, up, 0]); // (laid along the platform)
  const less = (P, up) => holes.filter((F) => F.up === up).flatMap((F) => F.well).reduce((L, K) => L.flatMap((q) => minus(q, K)), [facing(P)]);
  for (let k = 0; k + 1 < S.length; k++) {
    const a = S[k], b = S[k + 1], P = [a.n, b.n, b.s, a.s], hall = a.hall && b.hall; if (Math.hypot(a.n[0] - b.n[0], a.n[1] - b.n[1]) < 0.01) continue;
    const da = a.y - RAIL, db = b.y - RAIL, up = (x, z) => ((x === b.n[0] && z === b.n[1]) || (x === b.s[0] && z === b.s[1]) ? db : da), lo = Math.min(da, db), hi = Math.max(da, db);
    for (const q of hall ? less(P, false) : [P]) { flat(q, DECK, 79, C.ballast, 1, up); flat(q, UNDER, 74, C.conc, -1, up); for (let i = 1; i + 1 < q.length; i++) st.decks.push([q[0], q[i], q[i + 1]].flatMap(([x, z]) => [x, DECK + up(x, z), z])); }
    for (const q of hall ? less(P, true) : [P]) { flat(q, TOP, hall ? 101 : 74, hall ? C.white : C.conc, -1, up); flat(q, TOP + 0.15, 79, C.conc, 1, up); }
    if (hall) vault(B, st, a, b, k); else st.wall(B, 76, C.conc, a.n, b.n, TOP + hi, { t: 0.2, y0: UNDER + lo, sd: k });
    // (lit posters along the side of the platform one gets off at)
    if (hall && k % 2) st.screen(B, [(a.s[0] + b.s[0]) / 2, RAIL + PLAT + 0.75, (a.s[1] + b.s[1]) / 2], [a.n[0] - a.s[0], a.n[1] - a.s[1]], 2.6, 1.7, k, 0.12);
    st.wall(B, hall ? 98 : 76, hall ? C.beige : C.conc, a.s, b.s, TOP + hi, { t: 0.2, y0: UNDER + lo, sd: k + 40 });
    if (hall) for (const f of [0.14, 0.42, 0.66, 0.92]) { const p = [0, 1].map((i) => mix((a.n[i] + b.n[i]) / 2, (a.s[i] + b.s[i]) / 2, f)), l = Math.hypot(b.s[0] - a.s[0], b.s[1] - a.s[1]), t = [(b.s[0] - a.s[0]) / l, (b.s[1] - a.s[1]) / l]; if (holes.some((F) => F.up && Math.hypot(p[0] - F.foot[0], p[1] - F.foot[1]) < 9) || Math.hypot(p[0] - a.n[0], p[1] - a.n[1]) < LEAN + 1.6) continue; B.box(96, C.lamp, [p[0], TOP - 0.07, p[1]], t, 1.5, 0.12, 0.06, { bottom: true }); if (k % 3 === 1 && f > 0.4 && f < 0.7) st.lights.push([p[0], RAIL + 1.1, p[1]]); }
  }
  platforms(B, st);
  // the end of it: the hall before the buffers is lower, and stands on a wall
  const e = S[0], L = S.at(-1);
  st.wall(B, 76, C.conc, e.n, e.s, RAIL + 1.08, { t: 0.2, y0: UNDER, solid: false }); st.wall(B, 98, C.white, e.n, e.s, TOP, { t: 0.2, y0: J.hall('kconc').top, solid: false });
  st.wall(B, 98, C.white, e.n, J.hall('kconc').ring[0], TOP, { t: 0.2, y0: UNDER });
  st.wall(B, 75, C.conc, L.s, L.n, TOP + L.y - RAIL, { t: 0.2, y0: L.y + 4.2, solid: false }); // (over the tunnel's mouth)
  st.solid([...L.n, ...L.s, L.s[0] - 0.4, L.s[1], L.n[0] - 0.4, L.n[1]], L.y + 5, TOP + L.y - RAIL);
  for (const T of TRACKS) { // the buffers: a red beam on two posts, a lamp on it
    const [p, q] = T, l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [-t[1], t[0]], c = [p[0] + t[0] * 0.2, p[1] + t[1] * 0.2];
    for (const o of [-0.7, 0.7]) B.box(79, C.dark, [c[0] + n[0] * o, DECK, c[1] + n[1] * o], t, 0.5, 0.1, 1.25, { bottom: true });
    B.box(79, 0xc8322b, [c[0] + t[0] * 0.5, DECK + 0.85, c[1] + t[1] * 0.5], t, 0.14, 1.2, 0.42, { bottom: true }); B.box(96, 0xff5a3a, [c[0] + t[0] * 0.6, DECK + 1.3, c[1] + t[1] * 0.6], t, 0.08, 0.14, 0.16);
  }
}
// the side by track 2: dark steel panels with lit screens on them, and the glass above in white ribs
function vault(B, st, a, b, k) {
  st.wall(B, 106, 0x555b62, a.n, b.n, GLASS, { t: 0.2, y0: UNDER, sd: k });
  const into = (q) => { const l = Math.hypot(q.s[0] - q.n[0], q.s[1] - q.n[1]); return [(q.s[0] - q.n[0]) / l, (q.s[1] - q.n[1]) / l]; }, [u, w] = [into(a), into(b)], N = 6, L = Math.hypot(b.n[0] - a.n[0], b.n[1] - a.n[1]);
  const on = (q, t, i, m = 0) => { const g = (i / N) * Math.PI * 0.5, d = LEAN * (1 - Math.cos(g)) + m; return [q.n[0] + t[0] * d, GLASS + (TOP - GLASS) * Math.sin(g), q.n[1] + t[1] * d]; };
  for (let i = 0; i < N; i++) {
    B.poly(107, 0xb9d6e2, [[...on(a, u, i), 0, i * 0.55], [...on(b, w, i), L, i * 0.55], [...on(b, w, i + 1), L, (i + 1) * 0.55], [...on(a, u, i + 1), 0, (i + 1) * 0.55]], [u[0], -0.4, u[1]]);
    B.tube(79, C.white, on(a, u, i, 0.05), on(a, u, i + 1, 0.05), 0.085, 6);
    for (const f of [0.33, 0.67]) { const at = (j) => on(a, u, j, 0.03).map((v, c) => mix(v, on(b, w, j, 0.03)[c], f)); B.tube(79, C.steel, at(i), at(i + 1), 0.035, 4); }
    if (i % 2 === 0) B.tube(79, C.white, on(a, u, i, 0.04), on(b, w, i, 0.04), 0.06, 6);
  }
  if (k === 27) B.poly(74, C.conc, [[b.n[0], GLASS, b.n[1]], ...Array.from({ length: N }, (_, i) => on(b, w, i + 1)), [b.n[0], TOP, b.n[1]]], [b.n[0] - a.n[0], 0, b.n[1] - a.n[1]]); // (its end, seen from the tunnel)
  if (k % 3 === 1) st.screen(B, [(a.n[0] + b.n[0]) / 2, RAIL + PLAT + 0.45, (a.n[1] + b.n[1]) / 2], u, 2.8, 1.35, k + 50, 0.12);
}
// the platforms' tiled floors, and the round columns the hall stands on: in two rows where the island is wide, the first of them
// boxed in with a screen on each side
function platforms(B, st) {
  const J = st.plan;
  for (const p of J.plats) { const I = J.isles[p.isle]; if (!I.own) continue; const e = (s, g, v) => { const o = v ?? g * I.half(s), [x, z] = I.at(s, o); return [x, I.y(s), z, s, o]; }; B.poly(103, C.tile, [e(p.a, -1, p.o0), e(p.b, -1, p.o0), e(p.b, 1, p.o1), e(p.a, 1, p.o1)], [0, 1, 0]); }
  const I = J.isles.k, mine = J.flights.filter((F) => F.isle === 'k');
  for (let s = I.from + 4; s < I.to - 3; s += 8) {
    const two = I.half(s) > 6, y = I.y(s), t = I.t(s), r = 0.42;
    for (const o of two ? [-0.4, 0.4].map((g) => g * I.half(s)) : I.half(s) > 2.6 ? [0] : []) {
      if (mine.some((F) => s > Math.min(F.s0, F.s1) - 1 && s < Math.max(F.s0, F.s1) + 1 && o > F.lo - r && o < F.hi + r)) continue;
      const [x, z] = I.at(s, o), box = s < 14, w = box ? 0.6 : r;
      B.tube(104, C.white, [x, y, z], [x, TOP, z], r, 18);
      if (box) { B.box(79, 0xf1efe8, [x, y, z], t, w, w, 2.7, { bottom: true }); for (const n of [[t[0], t[1]], [-t[0], -t[1]], [-t[1], t[0]], [t[1], -t[0]]]) st.screen(B, [x, y + 0.55, z], n, 0.86, 1.75, Math.round(x * 7 + n[0] * 3), w + 0.02); }
      st.solid([[1, 1], [1, -1], [-1, -1], [-1, 1]].flatMap(([p, q]) => [x + (t[0] * p - t[1] * q) * w, z + (t[1] * p + t[0] * q) * w]), y - 0.2, TOP);
    }
  }
}
