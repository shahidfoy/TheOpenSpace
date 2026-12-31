// THE SWEPT ROOF OVER A WAY DOWN: what the survey has at Shibuya's exits B2, B3 and B4 as a bare shell (data/shibuyaExits.js),
// made whole. A blue roof that rises towards the way in on pairs of leaning posts, ribs and a line of light under it, a low blue
// wall with glass on it round the steps, and the plant box across their far end. All of it by s, how far along from the first
// step, and a, how far to the side. The name over the steps: concourse.js entrance().
import { OPEN } from './plan.js';

const FRONT = -1.35, TAIL = 1.7, HIGH = 3.45, FALL = 0.8, EAVE = 0.2, THICK = 0.13; // m: the roof ahead of the first step, and past the opening; its height there; how much lower at the back; over the walls; how thick
export const BOX = 1.4; // the plant box's length
export const LONG = OPEN + 0.28;
const WALL = 0.62, RAIL = 1.18;
export const roofAt = (s) => { const f = Math.max(0, Math.min(1, (s - FRONT) / (LONG + TAIL - FRONT))); return HIGH - FALL * f ** 1.7; };

// G: { stone, glass, steel, blue, light }; at(s, a): the tile's own [x, z]; u: the way down; y: the pavement; ang: about y; w: half its width
export function sweptRoof(G, { at, u, y, ang, w, base }) {
  const p = (s, a, h) => { const [x, z] = at(s, a); return [x, y + h, z]; }, across = [-u[1], u[0]], L = LONG;
  const box = (g, s, a, h, along, tall, wide) => { const [x, z] = at(s, a); g.box(x, y + h, z, wide, tall, along, ang); };
  // the roof, in short lengths round its curve
  const n = 16, W = w + EAVE, len = L + TAIL - FRONT, S = (k) => FRONT + (len * k) / n;
  for (let k = 0; k < n; k++) {
    const s = S(k), e = S(k + 1), a = roofAt(s), b = roofAt(e), l = Math.hypot(e - s, b - a), up = [(-(b - a) / l) * u[0], (e - s) / l, (-(b - a) / l) * u[1]], down = up.map((v) => -v), t = THICK;
    G.blue.quad(p(s, -W, a + t), p(s, W, a + t), p(e, W, b + t), p(e, -W, b + t), up);
    G.blue.quad(p(s, W, a), p(s, -W, a), p(e, -W, b), p(e, W, b), down);
    for (const c of [-1, 1]) { const q = [p(s, c * W, a), p(e, c * W, b), p(e, c * W, b + t), p(s, c * W, a + t)]; G.blue.quad(...(c > 0 ? q : q.reverse()), [across[0] * c, 0, across[1] * c]); }
    // (a line of light down its middle, on the underside)
    if (k > 0 && k < n - 1) for (const c of [-0.3, 0.3]) G.light.quad(p(s, c + 0.045, a - 0.012), p(s, c - 0.045, a - 0.012), p(e, c - 0.045, b - 0.012), p(e, c + 0.045, b - 0.012), down);
    // (seams in its top)
    if (k % 2) G.blue.quad(p(s - 0.03, -W, a + t + 0.03), p(s - 0.03, W, a + t + 0.03), p(s + 0.03, W, a + t + 0.03), p(s + 0.03, -W, a + t + 0.03), [0, 1, 0]);
  }
  for (const [s, c] of [[FRONT, -1], [L + TAIL, 1]]) { const h = roofAt(s), q = [p(s, -W, h), p(s, W, h), p(s, W, h + THICK), p(s, -W, h + THICK)]; G.blue.quad(...(c > 0 ? q.reverse() : q), [u[0] * c, 0, u[1] * c]); }
  // a beam from one leaning post's foot to its head
  const post = (s0, s1, a, h0, h1, r = 0.055) => {
    const A = p(s0, a, h0), B = p(s1, a, h1), side = (c) => [across[0] * r * c, 0, across[1] * r * c], fore = (c) => [u[0] * r * c, 0, u[1] * r * c], add = (q, ...v) => v.reduce((m, o) => [m[0] + o[0], m[1] + o[1], m[2] + o[2]], q);
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [side(i), fore(j)]), N = [[-u[0], 0, -u[1]], [across[0], 0, across[1]], [u[0], 0, u[1]], [-across[0], 0, -across[1]]];
    C.forEach((c, k) => { const d = C[(k + 1) % 4]; G.steel.quad(add(A, ...c), add(B, ...c), add(B, ...d), add(A, ...d), N[k]); G.steel.quad(add(A, ...d), add(B, ...d), add(B, ...c), add(A, ...c), N[k]); });
  };
  for (const s of [0.55, L / 2 + 0.05, L - 0.45]) { // (leaning apart, two and two, a rib from side to side over each head)
    for (const d of [-0.5, 0.5]) { for (const a of [-w, w]) post(s + d * 0.3, s + d * 1.5, a, WALL, roofAt(s + d * 1.5)); box(G.steel, s + d * 1.5, 0, roofAt(s + d * 1.5) - 0.09, 0.07, 0.09, 2 * w + 0.12); }
    for (const a of [-w, w]) box(G.steel, s, a, WALL, 0.5, 0.05, 0.14);
  }
  // the wall round the steps: blue, a pale foot, a line of light let into it, glass over it with a rail on top
  const low = base - y - 0.3, side = (s, a, along, wide) => { box(G.stone, s, a, low, along, 0.42 - low - 0.3, wide + 0.05); box(G.blue, s, a, 0.12, along, WALL - 0.12, wide); };
  for (const a of [-w, w]) {
    side(L / 2, a, L, 0.2); box(G.glass, L / 2, a, WALL, L, RAIL - WALL, 0.03); box(G.steel, L / 2, a, RAIL, L, 0.05, 0.08);
    box(G.light, L / 2, a, WALL - 0.13, L - 0.1, 0.035, 0.212);
  }
  side(L, 0, 0.2, 2 * w + 0.2); box(G.glass, L, 0, WALL, 0.03, RAIL - WALL, 2 * w); box(G.steel, L, 0, RAIL, 0.08, 0.05, 2 * w + 0.08);
  // the plant box behind them: a lid that oversails it, slats in its back
  box(G.stone, L + BOX / 2, 0, low, BOX, 0.12 - low, 2 * w + 0.28); box(G.blue, L + BOX / 2, 0, 0.12, BOX, 0.64, 2 * w + 0.2); box(G.steel, L + BOX / 2, 0, 0.76, BOX + 0.08, 0.05, 2 * w + 0.3);
  for (let i = 0; i < 5; i++) box(G.steel, L + BOX + 0.01, 0, 0.22 + i * 0.1, 0.03, 0.035, 2 * w - 0.4);
}
