import { RAIL, shell, TOP, TRACKS } from '../../../data/shibuyaKeio.js';
import { C, mix } from './rooms.js';
import { minus, facing } from './shapes.js';

// KEIO'S TRACKS THROUGH MARK CITY, drawn: the deck they lie on, the walls and the ceiling of the hall round them and of the
// way on into the hill, the buffers at their end. (Its platforms: rails.js; its concourse and gates: rooms.js.)
const DECK = RAIL - 0.42, UNDER = RAIL - 1.12; // (west of the platforms all of it climbs with the rails: q.y)
export function keioShell(B, st) {
  const S = shell(), J = st.plan, holes = J.flights.filter((F) => F.isle === 'k');
  const flat = (P, y, kind, col, up, up_ = () => 0) => B.poly(kind, col, P.map(([x, z]) => [x, y + up_(x, z), z, x, z]), [0, up, 0]);
  const less = (P, up) => holes.filter((F) => F.up === up).flatMap((F) => F.well).reduce((L, K) => L.flatMap((q) => minus(q, K)), [facing(P)]);
  for (let k = 0; k + 1 < S.length; k++) {
    const a = S[k], b = S[k + 1], P = [a.n, b.n, b.s, a.s], hall = a.hall && b.hall; if (Math.hypot(a.n[0] - b.n[0], a.n[1] - b.n[1]) < 0.01) continue;
    const da = a.y - RAIL, db = b.y - RAIL, up = (x, z) => ((x === b.n[0] && z === b.n[1]) || (x === b.s[0] && z === b.s[1]) ? db : da), lo = Math.min(da, db), hi = Math.max(da, db);
    for (const q of hall ? less(P, false) : [P]) { flat(q, DECK, 79, C.ballast, 1, up); flat(q, UNDER, 74, C.conc, -1, up); for (let i = 1; i + 1 < q.length; i++) st.decks.push([q[0], q[i], q[i + 1]].flatMap(([x, z]) => [x, DECK + up(x, z), z])); }
    for (const q of hall ? less(P, true) : [P]) { flat(q, TOP, hall ? 73 : 74, hall ? C.panel : C.conc, -1, up); flat(q, TOP + 0.15, 79, C.conc, 1, up); }
    // (posters now and then along the side of the platform one gets off at)
    st.wall(B, hall ? 98 : 75, hall ? C.white : C.conc, a.n, b.n, TOP + hi, { t: 0.2, y0: UNDER + lo, sd: k });
    st.wall(B, hall ? (k % 4 === 2 ? 100 : 98) : 75, hall ? (k % 4 === 2 ? 0xf4f3ee : C.white) : C.conc, a.s, b.s, TOP + hi, { t: 0.2, y0: UNDER + lo, sd: k + 40 });
    if (hall) for (const f of [0.14, 0.42, 0.66, 0.92]) { const p = [0, 1].map((i) => mix((a.n[i] + b.n[i]) / 2, (a.s[i] + b.s[i]) / 2, f)), l = Math.hypot(b.s[0] - a.s[0], b.s[1] - a.s[1]), t = [(b.s[0] - a.s[0]) / l, (b.s[1] - a.s[1]) / l]; if (holes.some((F) => F.up && Math.hypot(p[0] - F.foot[0], p[1] - F.foot[1]) < 9)) continue; B.box(96, C.lamp, [p[0], TOP - 0.07, p[1]], t, 1.5, 0.12, 0.06, { bottom: true }); if (k % 3 === 1 && f > 0.4 && f < 0.7) st.lights.push([p[0], RAIL + 1.1, p[1]]); }
  }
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
