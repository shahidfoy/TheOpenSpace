import { A, G, base } from './pose.js';

// HOW THE PAPER EMPRESS HOLDS HERSELF (empress.js; what each number is, pose.js). fanL, fanR: how far that fan is open; hasL, hasR: 0, that hand
// holds nothing and its fan is in her sash (an open hand, A, always so); wingL, wingR: how far each wing is.
// Nothing here is the same on both sides: she never stands square to you.
const N = base({ fanL: 1, fanR: 1, hasL: 1, hasR: 1, wingL: 0.75, wingR: 0.3 });
export const POSES = {
  // weight on one hip, one fan raised beside her face as if it bored her, the other let hang
  idle: N({ R: G([0.56, -0.8, 0.16], [0.46, 0.84, 0.28], [0.86, -0.5, 0.05]), L: G([0.42, -0.9, -0.08], [0.34, -0.88, 0.33], [0.9, 0.4, 0.14]), back: [-0.05, -0.16, 0.05], neck: [0.1, 0.22, -0.2], hip: 0.7, fanL: 0.9, fanR: 0.95 }),
  // (the fans, close: one drawn slowly back across her; then across, in one cut)
  fansW: N({ L: G([0.62, -0.76, 0.2], [-0.6, -0.3, 0.74], [0.1, 0.92, 0.38]), R: G([0.8, -0.5, -0.34], [0.86, -0.42, -0.3], [0.38, 0.9, -0.16]), back: [-0.02, -0.5, 0.1], neck: [0.1, 0.55, -0.18], angry: 0.3, hip: 0.9, wingL: 0.35, wingR: 0.95, rise: 0.05 }),
  fansA: N({ L: G([0.94, 0.1, 0.3], [0.97, 0.2, 0.12], [-0.2, 0.96, 0.1]), R: G([0.5, -0.76, 0.4], [-0.35, -0.5, 0.8], [-0.66, 0.74, 0.16]), back: [0.14, 0.62, -0.12], neck: [-0.02, -0.5, 0.14], angry: 0.5, shut: 0.02, wild: 1, hip: -0.6, lean: 0.5, wingL: 1, wingR: 0.5 }),
  // (sheets of paper out of the sky: one hand lifted, the other held out flat as if to be kissed; then let fall)
  sheetsW: N({ R: G([0.5, 0.82, 0.2], [0.1, 0.98, 0.12], [0.96, -0.1, 0.1]), L: A([0.66, -0.58, 0.46], [0.62, 0.05, 0.78], [0.66, 0.2, 0.72], [0, 1, -0.1], 0.3), back: [-0.16, 0.1, 0.12], neck: [-0.06, -0.16, -0.16], rise: 0.14, hip: 1, wingL: 0.6, wingR: 1, hasL: 0 }),
  sheetsA: N({ R: G([0.62, -0.52, 0.56], [0.36, -0.68, 0.64], [0.86, 0.5, 0.05]), L: A([0.84, -0.2, -0.5], [0.8, 0.1, -0.6], [0.8, 0.35, -0.48], [0, 0.4, 0.9], 0.3), back: [0.2, -0.24, -0.06], neck: [0.06, 0.2, 0.08], angry: 0.4, shut: 0.02, wild: 1, hip: -0.5, rise: -0.05, wingL: 0.95, wingR: 0.6, hasL: 0 }),
  // (the cranes: one brought to her lips and whispered to; then sent)
  cranesW: N({ R: A([0.5, -0.84, 0.3], [-0.2, 0.52, 0.83], [-0.1, 0.5, 0.86], [-0.5, 0.75, -0.44], 0.25), L: G([0.5, -0.86, -0.1], [0.34, -0.76, 0.55], [0.86, 0.5, 0.16]), back: [0.06, 0.2, 0.06], neck: [0.16, -0.24, 0.14], shut: 0.72, rise: -0.03, hasR: 0, fanL: 0.04, wingL: 0.12, wingR: 0.12 }),
  cranesA: N({ R: A([0.9, 0.36, 0.26], [0.86, 0.4, 0.32], [0.86, 0.46, 0.2], [0, -0.4, 0.9], 0.15), L: G([0.86, -0.3, -0.4], [0.92, -0.12, -0.36], [0.16, 0.98, 0.08]), back: [-0.16, -0.3, -0.12], neck: [-0.02, 0.3, 0.14], rise: 0.14, angry: 0.3, shut: 0.02, wild: 1, hip: -0.9, wingL: 1, wingR: 1, hasR: 0 }),
  // (the creases: a shut fan raised like a sword, and down)
  creasesW: N({ R: G([0.5, 0.84, 0.2], [0.1, 0.96, -0.2], [0.3, 0.72, -0.62], [-0.2, 0.72, 0.66]), L: G([0.6, -0.78, 0.1], [-0.3, -0.5, 0.8], [0.72, 0.56, 0.4]), back: [-0.12, 0.3, -0.12], neck: [0.1, -0.24, -0.1], rise: 0.12, hip: -0.8, fanR: 0.03, angry: 0.3, wingL: 0.3, wingR: 1 }),
  creasesA: N({ R: G([0.34, -0.5, 0.8], [0.02, -0.7, 0.71], [0.05, 0.3, 0.95], [0, -0.92, 0.38]), L: G([0.8, -0.1, -0.6], [0.78, 0.34, -0.5], [-0.24, 0.92, 0.26]), back: [0.3, -0.34, 0.08], neck: [-0.14, 0.24, -0.06], fanR: 0.03, shut: 0, wild: 1, angry: 0.6, rise: -0.1, hip: 0.8, lean: -0.5, wingL: 1, wingR: 0.35 }),
  // (the great fold: her hands one over the other, and slowly closed; then thrown apart, one up, one down)
  foldW: N({ R: A([0.5, -0.78, 0.36], [-0.72, 0.28, 0.64], [-0.9, 0.2, 0.36], [0, -1, 0.1], 0.3), L: A([0.5, -0.84, 0.24], [-0.72, -0.1, 0.68], [-0.9, -0.1, 0.4], [0, 1, 0.1], 0.3), back: [0.04, 0.12, 0.08], neck: [0.14, -0.14, -0.2], shut: 0.6, rise: 0.16, hip: 0.8, hasL: 0, hasR: 0, fanR: 0.04, wingL: 0.05, wingR: 0.05 }),
  foldA: N({ R: G([0.72, 0.62, 0.3], [0.5, 0.84, 0.2], [0.84, -0.48, -0.06]), L: A([0.82, -0.5, 0.26], [0.86, -0.44, 0.26], [0.9, -0.3, 0.3], [0, 0.3, 0.95], 0.15), back: [-0.16, -0.12, 0.1], neck: [0.06, 0.14, -0.12], rise: 0.1, angry: 0.3, shut: 0.02, wild: 1, hip: 1, wingL: 1, wingR: 1, hasL: 0 }),
  // (the long cut: a fan drawn back, level; then out before her at the end of one long arm)
  cutW: N({ R: G([0.86, 0.1, -0.5], [0.62, 0.68, -0.38], [0.74, -0.66, 0]), L: A([0.54, -0.5, 0.68], [-0.1, 0.2, 0.97], [-0.15, 0.5, 0.85], [-0.5, -0.5, 0.6], 0.3), back: [-0.1, -0.5, -0.06], neck: [0.1, 0.5, -0.12], rise: 0.12, hip: 0.9, hasL: 0, angry: 0.3, wingL: 0.5, wingR: 1 }),
  cutA: N({ R: G([0.66, -0.56, 0.5], [0.3, -0.1, 0.95], [0.95, 0.06, -0.3]), L: G([0.7, -0.6, -0.38], [0.5, -0.68, -0.52], [0.78, 0.62, 0]), back: [0.1, 0.44, -0.08], neck: [0.02, -0.4, 0.1], angry: 0.7, shut: 0, wild: 1, rise: 0.04, hip: -0.7, lean: 0.4, fanL: 0.04, wingL: 0.9, wingR: 0.4 }),
  // (she calls her court: one finger, and then an open hand)
  paradeW: N({ L: A([0.56, -0.7, 0.42], [0.3, 0.3, 0.9], [0.3, 0.6, 0.74], [-0.2, 0.7, -0.66], 0.35), R: G([0.52, -0.84, 0.1], [0.56, -0.4, 0.72], [0.66, 0.74, -0.1]), back: [-0.06, 0.2, 0.1], neck: [0.08, -0.26, 0.18], joy: 0.3, rise: 0.08, hip: -0.8, hasL: 0, wingL: 0.9, wingR: 0.2 }),
  paradeA: N({ L: A([0.88, 0.3, 0.32], [0.86, 0.46, 0.2], [0.84, 0.52, 0.14], [0, 0.5, 0.86], 0.12), R: G([0.56, -0.8, 0.2], [0.44, 0.85, 0.28], [0.87, -0.48, 0.05]), back: [-0.1, -0.16, -0.1], neck: [0.04, 0.2, -0.16], joy: 0.5, shut: 0.12, wild: 0.8, hip: 0.9, hasL: 0, wingL: 1, wingR: 0.9 }),
  // stunned: sunk to one side, a hand to her cracked cheek, and looking at you in hatred
  daz: N({ L: A([0.42, -0.66, 0.62], [-0.3, 0.86, 0.42], [-0.42, 0.88, 0.2], [-0.8, -0.1, -0.55], 0.25), R: G([0.5, -0.84, 0.2], [0.36, -0.92, 0.14], [0.92, 0.36, 0.1]), back: [0.2, 0.16, 0.26], neck: [0.05, -0.1, 0.12], angry: 0.6, sad: 0.25, shut: 0.34, rise: -0.26, legs: 0.5, hip: -1, lean: 0.6, hasL: 0, fanR: 0.4, wingL: 0.1, wingR: 0.25 }),
  reel: N({ L: G([0.84, -0.3, -0.45], [0.8, 0.4, -0.44], [-0.1, 0.84, 0.54]), R: G([0.8, -0.5, 0.3], [0.7, -0.2, 0.68], [0.5, 0.82, -0.26]), back: [-0.26, 0.3, 0.14], neck: [-0.06, 0.34, 0.2], angry: 0.6, shut: 0.1, wild: 0.6, hip: -0.8, rise: 0.02, fanL: 0.5, fanR: 0.5, wingL: 0.9, wingR: 0.6 }),
};
export const SHAPE = { melee: 'fans', circle: 'sheets', cross: 'cranes', lanes: 'creases', donut: 'fold', beam: 'cut', summon: 'parade' };
