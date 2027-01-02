import * as THREE from 'three';
import { arc } from './shards.js';
import { box, post, hull, part, join, cut, kept, INK, DARK, CREAM, BRASS } from './relic.js';

// THE TREASURE BOXES: painted wood and metal under a round lid, with a stone for a lock and light in the gap of the lid.
// Each kind is its own make, so that you know from down the street what you are running to:
//   crate       a supply chest of the street's own: teal, cream bands
//   coffer      the Ryfts' own: black glass, violet light, splinters growing out of its corners
//   vault       blue steel and brass with a dial for a lock, frozen shut until its guards are down
//   hoard       what a boss sat on: red lacquer, horns, a great red stone
//   reliquary   what a god kept: a white and gold shrine with wings and a ring behind it
// Two pieces each: the box (with what is in it) and the lid, whose hinge is its origin.
const two = (f) => [1, -1].map(f), turn = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
export const LOOK = {
  crate: { col: 0x5fe08a, size: 1.12, beam: [0.5, 8], body: 0x1f6a66, lid: 0x28857c, band: CREAM, foot: 0xe0763a, stones: [0x5fe0a0, 0x7fd0ff, 0xffd27a] },
  coffer: { col: 0xb05cff, size: 1.28, beam: [0.6, 12], body: 0x1d1530, lid: 0x2a1e46, band: 0x54427e, foot: 0x120d1e, stones: [0xb05cff, 0xff6ad0, 0x6a8cff] },
  vault: { col: 0xffb840, size: 1.55, beam: [0.75, 15], body: 0x24355e, lid: 0x2e4478, band: BRASS, foot: 0x1a2340, stones: [0xffc23a, 0x6ad8ff, 0xff8a3d] },
  hoard: { col: 0xff5a3a, size: 1.75, beam: [0.95, 20], body: 0x6e1220, lid: 0x8a1a2a, band: 0xc9923a, foot: 0x3a0a12, stones: [0xff3a4a, 0xffc23a, 0xb05cff, 0x3ad0ff] },
  reliquary: { col: 0xffe9a0, size: 2.1, beam: [1.3, 34], body: 0xe8dcc4, lid: 0xf3ead6, band: 0xd9a63a, foot: 0xa87a2c, stones: [0xfff0c0, 0xff6ab0, 0x7fe0ff, 0xb06bff] },
};
const W = 0.66, D = 0.42, H = 0.52; // (half a width, half a depth, and the height of the box under the lid)

// a barrel: the round lid, x from a to b, r out from its axis (on the line of the hinge, halfway to the front)
const vault = (a, b, r, y = 0) => hull([a, b].flatMap((x) => Array.from({ length: 9 }, (_, i) => { const q = (i / 8) * Math.PI; return [x, y + Math.sin(q) * r * 0.86, D - Math.cos(q) * r]; })));

function base(kind) {
  const L = LOOK[kind], P = [], slab = (x, w, t, c, y0 = 0.06, y1 = H) => part(box(w, y1 - y0, D * 2 + t, 0.03).translate(x, (y0 + y1) / 2, 0), c);
  // the box: staves with a groove between them, a sill, a rim, bands over the corners, and feet
  P.push(part(box(W * 2, H - 0.06, D * 2, 0.04).translate(0, 0.06 + (H - 0.06) / 2, 0), L.body), two((s) => [0.16, 0.3].map((y) => part(box(W * 2 - 0.12, 0.022, 0.02, 0.006).translate(0, y + 0.04, s * (D + 0.004)), INK, { ink: 0 }))));
  P.push(part(box(W * 2 + 0.06, 0.07, D * 2 + 0.06, 0.02).translate(0, 0.09, 0), L.band), part(box(W * 2 + 0.05, 0.06, D * 2 + 0.05, 0.02).translate(0, H - 0.03, 0), L.band), two((s) => slab(s * (W - 0.07), 0.15, 0.07, L.band)), slab(0, 0.2, 0.05, L.band));
  P.push(two((x) => two((z) => part(hull([[x * (W - 0.14), 0.07, z * (D - 0.1)], [x * (W + 0.05), 0.07, z * (D - 0.1)], [x * (W - 0.14), 0.07, z * (D + 0.05)], [x * (W + 0.05), 0.07, z * (D + 0.05)], [x * (W - 0.06), -0.02, z * (D - 0.02)], [x * (W + 0.09), -0.02, z * (D + 0.09)]]), L.foot))));
  // studs along the bands, and a ring to carry it by at each end
  P.push(two((z) => two((x) => [0.17, 0.3, 0.43].map((y) => part(new THREE.OctahedronGeometry(0.026).translate(x * (W - 0.07), y, z * (D + 0.045)), 0xfff2d0, { ink: 0 })))));
  P.push(two((s) => part(arc(0.11, 0, 6.283, 0.022, 0.022, 10).rotateY(1.5708).rotateZ(s * 0.22).translate(s * (W + 0.07), 0.27, 0), L.band, { ink: 0.012 })));
  // what is in it: light, and a heap of stones to the brim
  P.push(part(box(W * 2 - 0.14, 0.02, D * 2 - 0.12, 0.005).translate(0, H + 0.006, 0), 0, { glow: 0.35 }));
  for (let i = 0; i < 17; i++) { const a = i * 2.4, r = Math.sqrt(i / 17), x = Math.sin(a) * r * (W - 0.18), z = Math.cos(a) * r * (D - 0.14), s = 0.065 + ((i * 7) % 5) * 0.012; P.push(part(cut(s, s * 1.5, 6).rotateX((i % 3) * 0.7 - 0.6).rotateZ((i % 4) * 0.5 - 0.7).translate(x, H + 0.06 + 0.13 * (1 - r), z), L.stones[i % L.stones.length], { gem: 1 })); }
  if (kind === 'coffer') P.push(turn(6, (a, i) => part(hull([[0, 0, 0.1], [0.085, 0, -0.06], [-0.085, 0, -0.06], [Math.sin(a) * 0.16, 0.34 + (i % 3) * 0.2, Math.cos(a) * 0.16]]).translate(Math.sin(a) * 0.82, 0, Math.cos(a) * 0.58), 0, { gem: 1 })));
  if (kind === 'vault') P.push(two((s) => part(box(0.05, 0.34, 0.5, 0.015).translate(s * (W + 0.03), 0.3, 0), 0x6fa0e8, { ink: 0.01 })));
  if (kind === 'hoard') P.push(two((s) => [0, 1].map((k) => part(hull([[s * (W - 0.02), 0.44 - k * 0.2, 0.1], [s * (W - 0.02), 0.3 - k * 0.16, 0.1], [s * (W - 0.02), 0.36 - k * 0.16, -0.06], [s * (W + 0.32 - k * 0.1), 0.62 - k * 0.24, 0.16]]), 0xe9d9b0))), part(box(W * 2 + 0.3, 0.09, D * 2 + 0.3, 0.03).translate(0, 0.015, 0), 0x2a0a10), turn(10, (a, i) => part(cut(0.075, 0.1, 6).translate(Math.sin(a) * 0.92, 0.07, Math.cos(a) * 0.68), L.stones[i % 4], { gem: 1 })));
  if (kind === 'reliquary') P.push(
    [0, 1].map((k) => part(box(W * 2 + 0.5 - k * 0.22, 0.08, D * 2 + 0.5 - k * 0.22, 0.03).translate(0, -0.09 + k * 0.07, 0), k ? 0xe8dcc4 : 0xd9a63a)),
    two((s) => two((z) => [part(post(0.05, 0.04, 0.66, 6).translate(s * (W + 0.05), -0.02, z * (D + 0.05)), 0xd9a63a), part(cut(0.07, 0.12, 6).translate(s * (W + 0.05), 0.71, z * (D + 0.05)), 0, { gem: 1 })])),
    // (wings: three feathers a side, each longer than the one under it)
    two((s) => [0, 1, 2].map((k) => part(hull([[s * (W + 0.06), 0.3 + k * 0.1, -0.26], [s * (W + 0.06), 0.18 + k * 0.1, -0.24], [s * (W + 0.08), 0.24 + k * 0.1, -0.16], [s * (W + 0.5 + k * 0.16), 0.62 + k * 0.34, -0.4], [s * (W + 0.42 + k * 0.14), 0.38 + k * 0.26, -0.36]]), k === 1 ? 0xd9a63a : 0xf3ead6))));
  return join(P);
}
function lid(kind) {
  const L = LOOK[kind], r = D + 0.005, P = [part(vault(-W, W, r), L.lid)];
  P.push(two((s) => part(vault(s * (W - 0.07) - 0.08, s * (W - 0.07) + 0.08, r + 0.04), L.band)), part(vault(-0.1, 0.1, r + 0.03), L.band), part(box(W * 2 + 0.06, 0.07, D * 2 + 0.07, 0.02).translate(0, 0.02, D), L.band));
  P.push(two((s) => [0.5, 1.05, 1.6, 2.2, 2.7].map((q) => part(new THREE.OctahedronGeometry(0.024).translate(s * (W - 0.07), Math.sin(q) * (r + 0.045) * 0.86, D - Math.cos(q) * (r + 0.045)), 0xfff2d0, { ink: 0 }))));
  // (the light in the gap, and the lock: a plate with a stone in it)
  P.push(part(box(W * 2 - 0.06, 0.02, D * 2 + 0.078, 0.004).translate(0, -0.018, D), 0, { glow: 0.3 }));
  const big = { crate: 0.085, coffer: 0.1, vault: 0.1, hoard: 0.15, reliquary: 0.15 }[kind];
  P.push(part(hull([[-0.13, 0.17, 0], [0.13, 0.17, 0], [-0.15, 0, 0], [0.15, 0, 0], [0, -0.2, 0], [-0.1, 0.13, 0.06], [0.1, 0.13, 0.06], [-0.11, 0, 0.06], [0.11, 0, 0.06], [0, -0.14, 0.06]]).translate(0, 0.02, D * 2 + 0.03), kind === 'crate' ? DARK : L.band), part(cut(big, big * 1.2, 8).rotateX(1.5708).translate(0, 0.03, D * 2 + 0.085), 0, { gem: 1 }));
  if (kind === 'coffer') P.push([-2, -1, 0, 1, 2].map((i) => part(hull([[i * 0.2 - 0.07, 0.3, D - 0.06], [i * 0.2 + 0.07, 0.3, D - 0.06], [i * 0.2, 0.3, D + 0.1], [i * 0.26, 0.68 - Math.abs(i) * 0.09, D - 0.14]]), 0, { gem: 1 })));
  if (kind === 'vault') P.push(part(arc(0.2, 0, 6.283, 0.035, 0.04, 16).rotateX(-1.5708).translate(0, 0.42, D), BRASS, { ink: 0.01 }), part(box(0.03, 0.03, 0.17, 0.008).translate(0, 0.43, D - 0.05), 0, { glow: 2.2 }), part(box(0.11, 0.03, 0.03, 0.008).translate(0.05, 0.43, D), 0, { glow: 2.2 }));
  if (kind === 'hoard') P.push(two((s) => part(hull([[s * 0.3, 0.3, D + 0.12], [s * 0.44, 0.27, D + 0.1], [s * 0.37, 0.3, D - 0.05], [s * 0.52, 0.56, D + 0.06], [s * 0.44, 0.84, D + 0.24]]), 0xe9d9b0)), [-1, 0, 1].map((i) => part(cut(0.07, 0.1, 6).translate(i * 0.3, 0.41 - Math.abs(i) * 0.02, D), LOOK.hoard.stones[i + 1], { gem: 1 })));
  if (kind === 'reliquary') P.push(part(arc(0.56, 0, 6.283, 0.035, 0.04, 28).translate(0, 0.5, -0.02), 0xd9a63a, { ink: 0.01 }), turn(12, (a, i) => part(hull([[-0.03, 0.6, 0], [0.03, 0.6, 0], [0, 0.6, 0.03], [0, 0.6, -0.03], [0, i % 3 ? 0.72 : 0.9, 0]]).rotateZ(a).translate(0, 0.5, -0.02), 0, { glow: 1.1 })), part(cut(0.13, 0.26, 8).translate(0, 0.52, D), 0, { gem: 1 }));
  return join(P);
}
export const chestShape = (kind) => ({ base: kept(`chest-${kind}`, () => base(kind)), lid: kept(`chest-lid-${kind}`, () => lid(kind)), y: H + 0.02, z: -D });

// ---------------- WHAT LIES ABOUT: jewels, each with a cut of its own, so that what it is can be told from its outline
//   (what: its colour. The card in the corner of the screen and the board use the same)
export const GEM = { fragment: 0xa873ff, crystal: 0x2dffa0, filament: 0x2f9dff, plate: 0xe04bff, heart: 0xffa51f, hourglass: 0xff3578, sigil: 0xfff0b8, heal: 0x6dffb0, relic: 0x7fe6ff };
const gem = (g, c = 0) => part(g, c, { gem: 1 });
const heart = (s, d) => { const P = []; for (let i = 0; i < 18; i++) { const t = (i / 18) * 6.2832, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); P.push([x / 17, y / 17]); } return [1, -1].map((h) => hull(P.filter(([x]) => x * h >= -0.01).flatMap(([x, y]) => [[x * s, y * s, 0], [x * s * 0.62, y * s * 0.62 + s * 0.03, d], [x * s * 0.62, y * s * 0.62 + s * 0.03, -d]]))); };
export const JEWEL = {
  // a splinter cut long, with a smaller one by it
  fragment: () => join([gem(cut(0.13, 0.5, 6, 0.7)), gem(cut(0.07, 0.28, 5, 0.8).rotateZ(0.5).translate(0.17, -0.05, 0.03))]),
  // an emerald cut, standing, with two at its foot
  crystal: () => join([gem(hull([1, -1].flatMap((y) => [[0.13, 0.17 * y, 0.09], [-0.13, 0.17 * y, 0.09], [0.13, 0.17 * y, -0.09], [-0.13, 0.17 * y, -0.09], [0.09, 0.17 * y, 0.13], [-0.09, 0.17 * y, 0.13], [0.09, 0.17 * y, -0.13], [-0.09, 0.17 * y, -0.13], [0.06, 0.27 * y, 0.05], [-0.06, 0.27 * y, 0.05], [0.06, 0.27 * y, -0.05], [-0.06, 0.27 * y, -0.05]]))), two((s) => gem(cut(0.065, 0.17, 6).rotateZ(-s * 0.5).translate(s * 0.19, -0.2, 0.05)))]),
  // a drop with threads of light wound round it
  filament: () => join([gem(cut(0.14, 0.42, 9).rotateX(3.1416)), [0, 1, 2].map((i) => part(arc(0.22, 0.3, 5.4, 0.011, 0.011, 14).rotateX(1.5708 + (i - 1) * 0.5).rotateY(i * 2.1), 0, { glow: 1.9 }))]),
  // a shield, set in dark metal
  plate: () => join([gem(hull([[-0.17, 0.17, 0], [0.17, 0.17, 0], [-0.2, 0, 0], [0.2, 0, 0], [0, -0.3, 0], [0, 0.22, 0], [-0.1, 0.09, 0.09], [0.1, 0.09, 0.09], [0, -0.13, 0.09], [-0.1, 0.09, -0.09], [0.1, 0.09, -0.09], [0, -0.13, -0.09]])), two((s) => part(hull([[s * 0.19, 0.2, 0.03], [s * 0.25, 0.25, 0], [s * 0.19, 0.2, -0.03], [s * 0.22, 0, 0.03], [s * 0.28, 0, 0], [s * 0.22, 0, -0.03], [s * 0.03, -0.34, 0]]), 0x3b2a55, { ink: 0.012 }))]),
  heart: () => join([heart(0.24, 0.1).map((g) => gem(g)), part(arc(0.33, 0.5, 5.8, 0.018, 0.02, 18).rotateX(1.25), BRASS, { ink: 0.008 })]),
  hourglass: () => join([gem(cut(0.16, 0.34, 8).translate(0, 0.22, 0)), gem(cut(0.16, 0.34, 8).rotateX(3.1416).translate(0, -0.22, 0)), two((s) => part(post(0.17, 0.17, 0.035, 8).translate(0, s * 0.37 - 0.0175, 0), BRASS, { ink: 0.01 })), turn(4, (a) => part(box(0.022, 0.72, 0.022, 0.005).translate(0, 0, 0.165).rotateY(a + 0.39), BRASS, { ink: 0.006 }))]),
  // a star of eight points in a ring: nothing else has one
  sigil: () => join([turn(8, (a, i) => gem(hull([[0, 0, 0.1], [0, 0, -0.1], [0.07, 0.1, 0], [-0.07, 0.1, 0], [0, i % 2 ? 0.26 : 0.42, 0]]).rotateZ(a), i % 2 ? 0xff7ac0 : 0xfff0b8)), part(arc(0.35, 0, 6.283, 0.022, 0.028, 24), 0xd9a63a, { ink: 0.008 }), part(arc(0.47, 0, 6.283, 0.012, 0.012, 30).rotateX(1.2), 0, { glow: 1.6 })]),
};
