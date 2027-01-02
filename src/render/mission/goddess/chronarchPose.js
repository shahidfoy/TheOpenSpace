import { A, G, base } from './pose.js';

// HOW CHRONARCH HOLDS HIMSELF (chronarch.js; what each number is, pose.js). The scythe is in his right fist, always. two: his left is on it as well, span
// further along; roll: how the scythe is turned round its own shaft, so that the blade is away from him; grip: how far up the shaft he has it (+: nearer the blade).
// (L as it is in N: where his elbow points while that hand is on the scythe.) His watches hang from his left hand, and from its wrist while that hand is on the scythe; watch: how large.
// His mantle is half of what is seen of him from far away. veil: how far open it is; fling: thrown to one side (+: his left); blow: blown out and up from the
// ground; wrap: wound close round him; fan: spread behind him, flat, like a window. It comes after him and goes too far (chronarchWear.js).
const N = base({ L: A([0.5, -0.78, 0.4], [-0.3, 0.1, 0.95], [-0.3, 0.2, 0.93], [0, -1, 0], 0.9), two: 0, span: -0.24, roll: -1.5, grip: 0, veil: 0, fling: 0, blow: 0, wrap: 0, fan: 0, spin: 0, dx: 0, dz: 0, kneel: 0, watch: 1, hip: 0.3, legs: 0.05, shut: 0.4 });
const REST = G([0.56, -0.8, 0.22], [0.34, -0.12, 0.93], [0.1, 0.99, 0.02], undefined, 1), FAR = G([0.84, -0.46, 0.3], [0.62, 0.02, 0.78], [0.16, 0.98, 0.04], undefined, 1), WATCH = A([0.34, -0.9, 0.26], [0.24, 0.02, 0.97], [0.1, -0.04, 0.99], [-0.25, -0.96, 0], 0.86);
export const POSES = {
  // a king at his own funeral: the scythe planted, the watches held out to be looked at, and he does not look
  idle: N({ R: REST, L: WATCH, back: [-0.06, 0.14, -0.06], neck: [0.1, -0.24, 0.1], angry: 0.3, hip: 0.8 }),
  // (the scythe: wound right round, the blade low behind him; then a cut as wide as the street, and all he has on goes with it)
  reapW: N({ R: G([0.5, -0.8, 0.34], [0.4, -0.3, 0.86], [0.76, -0.2, 0.6], [-0.56, -0.12, 0.82], 1), two: 1, grip: -0.9, span: -0.2, spin: -0.4, back: [0.2, -0.5, 0.1], neck: [-0.04, 0.72, -0.1], dx: -0.14, angry: 0.5, shut: 0.44, rise: -0.14, legs: 0.3, hip: -0.9, wrap: 0.75, fling: -0.25 }),
  reapA: N({ R: G([0.2, -0.42, 0.88], [-0.5, -0.02, 0.86], [0.14, 0.16, 0.97], [-0.96, -0.1, 0.16], 1), two: 1, grip: -0.92, span: -0.19, spin: 0.5, back: [0.42, 0.52, -0.26], neck: [-0.34, -0.3, 0.1], dx: 0.3, dz: 0.1, angry: 0.8, shut: 0.1, wild: 1, rise: -0.24, legs: 0.5, hip: 0.9, lean: 0.4, fling: -1.05, veil: 0.7 }),
  // (twelve: straight up over the crown, in both hands; and down before him)
  strokeW: N({ R: G([0.42, 0.66, 0.62], [-0.34, 0.92, 0.18], [0.06, 0.97, -0.2], [-0.6, 0.2, 0.78], 1), two: 1, grip: -0.86, span: -0.15, back: [-0.24, 0.14, 0.02], neck: [0.3, -0.1, 0.06], angry: 0.4, shut: 0.46, rise: 0.22, hip: 0.2, wrap: 0.5 }),
  strokeA: N({ R: G([0.3, -0.24, 0.92], [-0.25, -0.3, 0.92], [0.1, 0.26, 0.96], [-0.6, -0.77, 0.2], 1), two: 1, grip: -0.93, span: -0.19, back: [0.7, -0.16, 0.06], neck: [-0.5, 0.1, 0.04], dz: 0.16, angry: 0.8, shut: 0.06, wild: 1, rise: -0.3, legs: 0.6, hip: -0.5, blow: 1, veil: 1 }),
  // (the minutes: a watch held up to his eye; and let fall on its chain)
  dropW: N({ R: FAR, L: A([0.56, -0.1, 0.82], [-0.16, 0.95, 0.26], [-0.3, 0.72, 0.62], [-0.7, -0.5, -0.5], 0.84), back: [-0.06, 0.34, -0.3], neck: [0.06, 0.1, -0.24], spin: 0.3, dx: -0.1, rise: 0.06, hip: -1, shut: 0.3, watch: 1.5, fling: 0.3, veil: 0.3 }),
  dropA: N({ R: FAR, L: A([0.86, -0.4, 0.32], [0.8, -0.5, 0.34], [0.76, -0.4, 0.5], [-0.1, -0.9, -0.42], 0.2), back: [0.34, 0.1, -0.5], neck: [-0.16, -0.16, 0.24], dx: 0.16, angry: 0.6, shut: 0.06, wild: 1, hip: 0.9, rise: -0.12, legs: 0.3, watch: 1.9, fling: -0.75, veil: 0.8 }),
  // (the toll: the scythe lifted as high as his arm goes; and its foot driven into the street)
  tollW: N({ R: G([0.5, 0.8, 0.34], [0.12, 0.96, 0.26], [0.02, 0.97, -0.2], [0.26, 0.2, 0.94], 1), grip: -0.1, L: A([0.7, -0.66, -0.26], [0.72, -0.66, 0.2], [0.74, -0.5, 0.44], [0, -0.66, -0.75], 0.3), back: [-0.16, -0.2, -0.3], neck: [0.16, 0.16, 0.24], rise: 0.28, hip: 1, shut: 0.44, wrap: 0.3, blow: -0.1 }),
  tollA: N({ R: G([0.46, -0.5, 0.74], [0.1, -0.16, 0.98], [0.08, 0.9, -0.42], [-0.04, 0.4, 0.9], 1), two: 1, grip: 0.06, span: -0.14, back: [0.44, 0.24, 0.08], neck: [-0.44, -0.2, 0.06], angry: 0.8, shut: 0.04, wild: 1, rise: -0.26, legs: 0.5, hip: -0.5, blow: 1.35, veil: 1 }),
  // (the sweep: the scythe level, as a hand of his dial; he lies over it, and goes round with it from the one side to the other)
  turnW: N({ R: G([0.62, -0.16, 0.76], [0.2, 0.14, 0.97], [0.8, 0.1, 0.58], [-0.58, 0.1, 0.8], 1), two: 1, grip: -0.9, span: -0.2, spin: -0.36, back: [-0.2, -0.46, 0.06], neck: [0.14, 0.66, 0], shut: 0.44, rise: 0.26, hip: 0.6, wrap: 0.5, fling: 0.35 }),
  turnA: N({ R: G([0.3, -0.36, 0.88], [-0.3, -0.02, 0.95], [0.3, 0.55, 0.78], [-0.86, -0.16, 0.46], 1), two: 1, grip: -0.93, span: -0.19, spin: -0.5, back: [0.56, -0.42, 0.1], neck: [-0.44, 0.6, 0], dx: -0.16, angry: 0.7, shut: 0.06, wild: 1, rise: -0.1, legs: 0.3, hip: -0.8, fling: 0.8, veil: 0.8 }),
  turnB: N({ R: G([0.14, -0.36, 0.92], [-0.56, -0.02, 0.83], [-0.1, 0.56, 0.82], [-0.97, -0.2, 0.04], 1), two: 1, grip: -0.93, span: -0.19, spin: 0.6, back: [0.56, 0.5, -0.1], neck: [-0.44, -0.66, 0], dx: 0.2, angry: 0.7, shut: 0.06, wild: 1, rise: -0.1, legs: 0.3, hip: 0.8, fling: -0.8, veil: 0.8 }),
  // (midnight: wound up in his mantle like something asleep, his eyes shut; then his arms wide, his head back, and the scythe level with his shoulders)
  nightW: N({ R: G([0.5, -0.6, 0.62], [-0.48, 0.3, 0.82], [0.14, 0.98, 0.1], [-0.2, -0.04, 0.97], 1), two: 1, span: 0.13, back: [0.24, 0.1, 0.02], neck: [0.34, 0, 0.1], spin: 0.1, shut: 1, rise: 0.04, hip: 0, wrap: 1 }),
  nightA: N({ R: G([0.96, 0.1, 0.04], [0.66, 0.34, 0.66], [0.97, 0.2, -0.12], [0.1, 0.16, 0.98], 1), grip: -0.74, L: A([0.95, 0.22, 0.2], [0.9, 0.42, 0.1], [0.84, 0.54, 0.06], [0, -0.1, 0.99], 0.12), back: [-0.44, -0.06, 0.04], neck: [-0.2, 0.04, -0.06], angry: 0.5, shut: 0, wild: 1, rise: 0.36, hip: 0.3, blow: 0.9, veil: 1 }),
  // (he calls what he has eaten: the window of his mantle spread, and two fingers, slowly)
  callW: N({ R: FAR, L: A([0.6, -0.6, 0.52], [0.5, 0.06, 0.86], [0.5, 0, 0.86], [-0.1, 0.99, 0.06], 0.16), back: [-0.16, 0.26, 0.14], neck: [0.1, -0.34, 0.22], spin: 0.16, rise: 0.12, hip: -1, shut: 0.5, fan: 0.45 }),
  callA: N({ R: FAR, L: A([0.66, -0.4, 0.62], [0.26, 0.72, 0.64], [0.1, 0.9, 0.42], [-0.2, 0.42, -0.88], 0.5), back: [-0.24, 0.16, -0.14], neck: [0.16, -0.16, -0.2], joy: 0.3, shut: 0.36, wild: 0.8, rise: 0.2, hip: 1, fan: 1 }),
  // stunned: down on one knee, holding himself up on the scythe
  daz: N({ R: G([0.62, -0.1, 0.78], [-0.34, 0.4, 0.85], [0.1, 0.9, -0.42], [0.06, 0.42, 0.9], 1), two: 1, span: -0.2, grip: -0.2, back: [0.48, 0.12, -0.16], neck: [0.1, 0.16, -0.3], spin: 0.12, kneel: 1, angry: 0.5, sad: 0.3, shut: 0.5, rise: -0.56, hip: 0.5, lean: 0.5, veil: 0.5 }),
  reel: N({ R: G([0.86, -0.1, 0.5], [0.6, 0.3, 0.74], [0.3, 0.92, 0.2], [0.4, -0.1, 0.9], 1), L: A([0.86, 0.2, 0.46], [0.6, 0.7, 0.4], [0.5, 0.8, 0.3], [0, -0.5, 0.86], 0.2), back: [-0.5, 0.4, 0.16], neck: [0.1, 0.3, 0.2], dz: -0.06, angry: 0.7, shut: 0.1, wild: 0.5, hip: -0.9, fling: 0.7, blow: 0.3, veil: 0.6 }),
};
export const SHAPE = { melee: 'reap', cross: 'stroke', circle: 'drop', ring: 'toll', beam: 'turn', donut: 'night', summon: 'call' };
