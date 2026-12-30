import { C, DECKS, RIVERS, RIVER_STEP, Y, at, lagoon, polar, riverAt, turn, waterLevel, wet } from './grounds.js';

// WHERE THE KOI OF THE LAGOON AND THE FOUR RIVERS GO (sim/koi.js swims them; no three.js here, so that a test can). They travel
// in companies of three or four round the Tree's rock; at a river's mouth a company may turn up it, go as far as the wall and
// come back, and where the river steps down they leap up the fall, as koi do that mean to be dragons.
const INNER = 10.55, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BRIDGES = Object.values(DECKS).filter((d) => d.r0 > 8 || d === DECKS.crownBridge);
// how far in from bank and rock, 0 .. 1
export const roomAt = (x, z) => { const w = wet(x, z); return clamp(Math.min(w.d, w.r - INNER + 0.25), -1, 1); };
export const levelAt = (x, z) => { const w = wet(x, z); return waterLevel(w.r, w.river); };
const open = (x, z) => { const [r, a] = polar(x, z); return !BRIDGES.some((d) => { const y = d.top(x, z, r, a); return y != null && y < -0.5; }); };
export function waterway(n, rnd = Math.random) {
  const size = 4, many = Math.ceil(n / size), bands = Array.from({ length: many }, (_, i) => ({ a: (i / many) * 360 + rnd() * 20, dir: i % 2 ? 1 : -1, pace: 0.5 + rnd() * 0.28, river: -1, out: 1, last: -1 }));
  // where the head of a company makes for next
  const lead = (f, b) => {
    const [r, a] = polar(f.x, f.z);
    if (b.river < 0) {
      const i = RIVERS.findIndex((q, k) => k !== b.last && Math.abs(turn(a, riverAt(q, 14))) < 7); if (i >= 0) { b.last = i; if (rnd() < 0.55) { b.river = i; b.out = 1; } } }
    if (b.river >= 0) {
      const q = RIVERS[b.river]; if (b.out > 0 && r > 23.2) b.out = -1; if (b.out < 0 && r < 13.0) { b.river = -1; if (rnd() < 0.5) b.dir *= -1; } else { const to = clamp(r + b.out * 1.3, 12.4, 23.9); return at(to, riverAt(q, to)); } }
    const to = a + b.dir * 9; return at((INNER + lagoon(to)) / 2 + Math.sin(to * 0.09 + b.pace * 40) * 0.5, to);
  };
  return {
    n, cx: C[0], cz: C[1], rnd, room: roomAt, open, calm: true,
    start: (i) => { const b = bands[Math.floor(i / size)], a = b.a - (i % size) * 2.6 * b.dir; const [x, z] = at((INNER + lagoon(a)) / 2, a); return { x, z, yaw: Math.atan2(-Math.sin(a * Math.PI / 180) * b.dir, Math.cos(a * Math.PI / 180) * b.dir) }; },
    guide: (f, i, fish) => {
      const b = bands[Math.floor(i / size)], k = i % size, [r] = polar(f.x, f.z), h = fish[i - k]; let to, want = b.pace;
      if (k) { // (the others keep behind the first, a little to either side)
        const side = [0, -0.45, 0.45, 0][k], back = [0, 0.75, 0.95, 1.6][k]; to = [h.x - Math.sin(h.yaw) * back + Math.cos(h.yaw) * side, h.z - Math.cos(h.yaw) * back - Math.sin(h.yaw) * side]; const d = Math.hypot(to[0] - f.x, to[1] - f.z); if (d > 3.5) { to = lead(f, (f.band ||= { ...b })); want = 1.25; } else { f.band = null; want = clamp(0.25 + d * 1.1, 0.2, 1.5); if (d < 0.5) to = [f.x + Math.sin(h.yaw), f.z + Math.cos(h.yaw)]; }
      } else to = lead(f, b);
      // up the fall
      const [x, z] = [C[0] - f.x, C[1] - f.z], up = Math.cos(wrap(Math.atan2(x, z) - f.yaw)), leap = r > RIVER_STEP + 0.35 && r < RIVER_STEP + 0.7 && up > 0.8; return { x: to[0], z: to[1], want, leap };
    },
  };
}
export const LOCAL = (y) => y - Y.floor; // (heights as the koi are drawn: from the garden's floor)
