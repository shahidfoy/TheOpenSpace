// HOW HARD THE POLICE CHASE, by wanted level. Pure sums (no three.js), so they can be tested.
//   cars   how many are after you at once
//   gap    how far behind you the first of them stays while you drive (m); each further one SPREAD m behind that
//   top    the fastest any of them goes (m/s): a car well driven leaves the low levels behind
//   see    how far off they see you (m), and lose: how long out of their sight until they give up (s)
//   bust   how long you have to stand beside one to be arrested (s)
//   lunge  every so many seconds one of them comes in for a nudge, then drops back (0: never)
//   hurt   how much of a knock from them your car takes
export const HEAT = [
  null,
  { cars: 1, gap: 26, top: 19, see: 50, lose: 5, bust: 5, lunge: 0, hurt: 0.3 },
  { cars: 1, gap: 20, top: 25, see: 55, lose: 7, bust: 4.5, lunge: 0, hurt: 0.4 },
  { cars: 2, gap: 15, top: 32, see: 65, lose: 9, bust: 4, lunge: 0, hurt: 0.55 },
  { cars: 3, gap: 12, top: 42, see: 75, lose: 12, bust: 3.5, lunge: 14, hurt: 0.75 },
  { cars: 4, gap: 10, top: 52, see: 75, lose: 15, bust: 3, lunge: 9, hurt: 1 },
];
export const SPREAD = 9;
export const LET_OFF = 35; // one star: after so long behind you, and nothing more done, they let you go (s)
export const CALL = [0, 30, 50, 70, 90, 90]; // by stars: nobody has found you after so long, and the call is dropped (s)
export const ESCALATE = 90; // two stars: a chase this long brings a third (s), and never more by time alone
const LUNGE_FOR = 2.2; // s

// the most stars a crime can bring you to: reported by people in the street, and seen by the police themselves
const CAP = { red: [0, 1], ped: [2, 3], jack: [2, 3], cop: [5, 5] };
export function starsAfter(stars, kind, cop) { return Math.max(stars, Math.min((CAP[kind] || [1, 1])[cop ? 1 : 0], stars + 1)); }

// the i-th car's gap at a wanted level, t s into the chase
export function gapOf(stars, i, t) {
  const h = HEAT[stars];
  if (h.lunge && t > h.lunge && t % h.lunge < LUNGE_FOR && Math.floor(t / h.lunge) % h.cars === i) return 3;
  return h.gap + i * SPREAD;
}
// how fast a car d m from you wants to go. v: your speed; stopped: you have pulled up (or are on foot): it comes over
// (coming: none of them has seen you yet, and they hurry to the call)
export function paceOf({ stars, d, v, gap, stopped, foot, coming }) {
  if (stopped) return Math.max(0, Math.min(14, (d - (foot ? 4.2 : 6.3)) * 0.7));
  return Math.max(0, Math.min(coming && d > HEAT[stars].see * 0.8 ? Math.max(HEAT[stars].top, Math.min(45, v + (stars > 1 ? 13 : 7))) : HEAT[stars].top, v + (d - gap) * 0.45));
}

// THE WAY YOU CAME: a car close behind drives where you drove, round the corner and not across it
export class Trail {
  constructor() { this.p = []; }
  add(x, y, z) {
    const q = this.p[this.p.length - 1], d = q ? Math.hypot(q.x - x, q.z - z) : 9;
    if (d > 40) this.p.length = 0; // (put down somewhere else)
    if (d < 4) return;
    this.p.push({ x, y, z });
    if (this.p.length > 50) this.p.shift();
  }
  // from (x, y, z): the point `look` m further along it, or null if it is nowhere near
  ahead(x, y, z, look) {
    let at = -1, best = 12;
    this.p.forEach((q, i) => { const d = Math.hypot(q.x - x, q.z - z); if (d <= best && Math.abs(q.y - y) < 4) { best = d; at = i; } });
    if (at < 0) return null;
    while (at < this.p.length - 1 && look > 0) { look -= Math.hypot(this.p[at + 1].x - this.p[at].x, this.p[at + 1].z - this.p[at].z); at++; }
    return look > 0 ? null : this.p[at];
  }
  shift(dx, dz) { for (const q of this.p) { q.x -= dx; q.z -= dz; } }
  clear() { this.p.length = 0; }
}
