import { StructMesh } from './structMesh.js';
import { JR_WAY, jrLevel } from '../../data/shibuyaRail.js';
import { JrPlan } from './jr/plan.js';
import { C, mix, StationRooms } from './jr/rooms.js';
import { inside, minus } from './jr/shapes.js';
import { keioShell } from './jr/keio.js';
import { PlatformDoors } from './jr/doors.js';

// SHIBUYA'S JR STATION. The survey has the station's buildings but not the railway through them, and with the tracks up at
// their real height (shibuyaRail.js) there has to be something to carry them: a deck on columns from the viaduct by
// Hachiko to Route 246, over it in one span, then an embankment between walls until the ground comes up to meet it. Under
// the deck and over it, the station itself: its gates' halls on the first and third floors, the stairs, escalators and
// lifts between them and the platforms, the ways out (jr/plan.js has where everything is; data/shibuyaJr.js says where
// that comes from). The platforms' own floors are the railway's (railways.js). In the square's frame (metres east, up, south).
const DECK = { a: 0, b: 62 }, SPAN = [20.4, 30.4]; // the deck, by the rows of JR_WAY; where the street passes under it
const THICK = 1.15, UNDER = 0.42;              // the deck's depth; its top under the rails' heads

// (row, part of the way across from the west edge) → [x, z]
export function onWay(r, u) {
  const i = Math.max(0, Math.min(JR_WAY.length - 2, Math.floor(r))), f = r - i, A = JR_WAY[i], B = JR_WAY[i + 1];
  return [mix(mix(A[0], B[0], f), mix(A[2], B[2], f), u), mix(mix(A[1], B[1], f), mix(A[3], B[3], f), u)];
}
const railY = (r) => jrLevel((onWay(r, 0)[1] + onWay(r, 1)[1]) / 2);

export class ShibuyaStation extends StationRooms {
  // ground(x, z): the square's height; mats: { struct }
  constructor(ground, mats) {
    super(ground, new JrPlan(ground), 'shibuya-station');
    const B = new StructMesh(), K = new StructMesh();
    this.deck(B); this.columns(B); this.front(B); this.edges(B); keioShell(K, this); this.doors = new PlatformDoors(K, this, mats.struct);
    this.group.add(B.mesh(mats.struct, 'shibuya-station'), K.mesh(mats.struct, 'keio-station'), ...this.doors.meshes, ...this.build(mats));
  }
  update(trains, at) { this.doors.update(trains, at); }
  // the JR platforms' edges: an orange strip along each
  edges(B) {
    for (const k of ['a', 'b']) { const I = this.plan.isles[k]; for (let s = I.from; s < I.to - 0.01; s += 4) { const e = Math.min(I.to, s + 4); for (const g of [-1, 1]) B.poly(79, 0xe4512b, [[s, 0], [e, 0], [e, 0.3], [s, 0.3]].map(([a, d]) => { const [x, z] = I.at(a, g * (I.half(a) - d)); return [x, I.y(a) + 0.014, z]; }), [0, 1, 0]); } }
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
  // the station's outside under the deck, shut but for its ways in (the works are behind it)
  front(B) {
    const J = this.plan, room = (x, z) => J.halls.some((h) => h.flat == null && inside(x, z, h.ring)) || J.flights.some((F) => !F.up && inside(x, z, F.quad(F.s0, F.past))), roof = (r) => railY(r) - UNDER - THICK, run = (at, r0, r1, step, y) => {
      for (let r = r0; r < r1 - 0.01; ) { const shut = (q) => !room(...at(q + step / 2)); if (!shut(r)) { r += step; continue; } let e = r + step; while (e < r1 - 0.01 && e - r < step * 8 && shut(e)) e += step; const p = at(r), q = at(Math.min(e, r1)); this.wall(B, 98, C.white, p, q, [y(r), y(Math.min(e, r1))], { t: 0.2, sd: r * 3, out: Math.floor(r) % 4 === 1 ? { side: 1, kind: 100, col: 0xf4f3ee } : null }); r = e; }
    };
    for (const u of [0.004, 0.996]) run((r) => onWay(r, u), DECK.a, 20.2, 0.1, roof);
    for (const r of [DECK.a, 20.2]) run((u) => onWay(r, u), 0, 1, 0.02, () => roof(r));
  }
}
