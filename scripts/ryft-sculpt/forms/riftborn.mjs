// An hour that was taken off its wall, and dressed: a tall thin king in a robe of strips, the dial behind him for a halo, and
// a hand of the clock in either of his own.
import { sweep, blade, slab, ball, box, ring, drum, plate, framed, cut, two, times, round, mix, grain, add } from '../kit.mjs';
const { sin, cos } = Math;
export default () => {
  grain(0.032);
  const bones = { root: ['', [0, 3.0, 0]], waist: ['root', [0, 3.0, 0]], chest: ['waist', [0, 3.75, 0.02]], neck: ['chest', [0, 4.75, 0.02]], head: ['neck', [0, 5.15, 0.12]], dial: ['chest', [0, 4.55, -0.85]], h1: ['dial', [0, 4.55, -0.72]], h2: ['dial', [0, 4.55, -0.66]], orbit: ['root', [0, 3.4, 0]] };
  for (const [s, x] of [['L', 1], ['R', -1]]) { bones[`arm${s}`] = ['chest', [x * 0.95, 4.5, 0]]; bones[`elbow${s}`] = [`arm${s}`, [x * 1.5, 3.35, -0.1]]; bones[`hand${s}`] = [`elbow${s}`, [x * 1.55, 2.5, 0.85]]; }
  const SK = 8; for (let i = 0; i < SK; i++) { const a = (i / SK) * Math.PI * 2; bones[`robe${i}`] = ['root', [sin(a) * 0.3, 2.85, cos(a) * 0.26]]; bones[`hem${i}`] = [`robe${i}`, [sin(a) * 0.72, 1.35, cos(a) * 0.62 - 0.1]]; }
  const body = [
    sweep([[0, 2.75, 0], [0, 3.2, 0], [0, 3.75, 0.03], [0, 4.3, 0.02], [0, 4.62, 0]], [0.34, 0.25, 0.46, 0.66, 0.4], [0.28, 0.21, 0.36, 0.42, 0.28], { b: ['root', 'waist', 'chest', 'chest', 'chest'], up: [0, 0, 1] }),
    sweep([[0, 4.5, 0], [0, 4.85, 0.03], [0, 5.15, 0.12]], [0.2, 0.13, 0.15], undefined, { b: ['chest', 'neck', 'head'], k: 0.14 }),
    two((s) => { const S = s > 0 ? 'L' : 'R'; return [
      sweep([[s * 0.3, 4.42, 0], [s * 0.95, 4.5, 0]], [0.26, 0.24], undefined, { b: 'chest', k: 0.2 }),
      sweep([[s * 0.92, 4.5, 0], [s * 1.28, 3.9, -0.08], [s * 1.5, 3.35, -0.1], [s * 1.56, 2.9, 0.38], [s * 1.55, 2.5, 0.85]], [0.24, 0.185, 0.14, 0.16, 0.1], undefined, { b: [`arm${S}`, `arm${S}`, `elbow${S}`, `elbow${S}`, `hand${S}`], k: 0.12 }),
      ball([s * 1.55, 2.46, 0.93], [0.13, 0.11, 0.17], { b: `hand${S}`, k: 0.06 }),
    ]; }),
    times(5, (i) => two((s) => sweep([[s * 0.1, 4.28 - i * 0.2, 0.42 - i * 0.03], [s * (0.5 - i * 0.05), 4.2 - i * 0.2, 0.28], [s * (0.56 - i * 0.07), 4.3 - i * 0.18, -0.05]], 0.05, 0.045, { b: 'chest', k: 0.05 }))),
  ].flat(9);
  const heart = [cut(ball([0, 3.98, 0.5], [0.3, 0.36, 0.3]), 'glow'), ball([0, 3.98, 0.27], 0.2, { m: 'eye', b: 'chest', hard: true }), two((s) => times(4, (i) => sweep([[s * 0.34, 4.28 - i * 0.18, 0.36], [s * 0.15, 4.22 - i * 0.18, 0.56], [s * 0.02, 4.14 - i * 0.18, 0.53]], [0.05, 0.038, 0.024], undefined, { m: 'bone', b: 'chest' })))];
  const plates = two((s) => { const S = s > 0 ? 'L' : 'R', o = { b: `arm${S}`, hard: true }; return [
    // (three plates to a shoulder, each over the next, the top one drawn out into a horn)
    times(3, (i) => [blade([[s * (0.62 + i * 0.1), 4.92 - i * 0.2, 0], [s * (1.12 + i * 0.1), 4.86 - i * 0.24, -0.02], [s * (1.62 - i * 0.02), 4.5 - i * 0.28, -0.05]], [0.34 - i * 0.03, 0.46 - i * 0.05, 0.05], [0.14, 0.13, 0.04], { ...o, m: 'shell', up: [s * 0.35, 1, 0] }), sweep([[s * (0.66 + i * 0.1), 4.88 - i * 0.2, 0.34 - i * 0.03], [s * (1.15 + i * 0.1), 4.8 - i * 0.24, 0.45 - i * 0.05], [s * (1.62 - i * 0.02), 4.47 - i * 0.28, -0.03], [s * (1.15 + i * 0.1), 4.8 - i * 0.24, -0.49 + i * 0.05], [s * (0.66 + i * 0.1), 4.88 - i * 0.2, -0.34 + i * 0.03]], 0.034, undefined, { ...o, m: 'metal', n: 18 })]),
    blade([[s * 0.95, 4.95, -0.08], [s * 1.35, 5.4, -0.2], [s * 1.5, 6.05, -0.3]], [0.17, 0.11, 0.02], [0.1, 0.08, 0.02], { ...o, m: 'metal', tip: 1 }),
    framed(body, 0.05, blade([[s * 1.52, 3.55, -0.2], [s * 1.62, 3.15, 0.1], [s * 1.6, 2.6, 0.75]], [0.1, 0.24, 0.06], 0.26, { up: [s, 0.3, -0.4] }), 0.035, { b: `elbow${S}`, hard: true }), blade([[s * 1.55, 3.35, -0.16], [s * 1.68, 3.62, -0.5], [s * 1.72, 4.0, -0.72]], [0.12, 0.08, 0.02], [0.08, 0.06, 0.02], { m: 'shell', b: `elbow${S}`, hard: true, tip: 1 }),
    framed(body, 0.055, blade([[s * 0.2, 4.56, 0.3], [s * 0.42, 4.2, 0.3], [s * 0.3, 3.55, 0.3]], [0.14, 0.2, 0.04], 0.3, { up: [0, 0, 1] }), 0.035, { b: 'chest', hard: true }),
    times(4, (i) => blade([[s * 1.55 + (i - 1.5) * 0.06, 2.44, 1.02], [s * 1.55 + (i - 1.5) * 0.085, 2.34, 1.12], [s * 1.55 + (i - 1.5) * 0.06, 2.24, 1.02]], [0.04, 0.035, 0.02], undefined, { b: `hand${S}`, hard: true, m: 'bone' })),
  ]; });
  const belt = [ring([0, 2.92, 0], 0.34, 0.07, 0.07, { rot: [Math.PI / 2, 0, 0], m: 'metal', b: 'root' }), drum([0, 2.92, 0.36], 0.16, 0.05, { m: 'metal', b: 'root', hard: true }), ball([0, 2.92, 0.42], [0.08, 0.08, 0.04], { m: 'glow', b: 'root', hard: true })];
  // the robe: strips that hang, each with a bone at its hip and one at its knee; the long ones cloth, and over them tongues of plate
  const robe = round(SK, (a, i) => { const X = sin(a), Z = cos(a), up = [X, 0.2, Z], b = ['root', `robe${i}`, `robe${i}`, `hem${i}`, `hem${i}`], long = -0.75 + (i % 2) * 0.5 + (i === 0 ? 0.5 : 0); return [
    blade([[X * 0.27, 2.95, Z * 0.23], [X * 0.5, 2.3, Z * 0.44], [X * 0.72, 1.35, Z * 0.62 - 0.1], [X * 0.86, 0.5, Z * 0.72 - 0.24], [X * 0.92, long, Z * 0.72 - 0.5]], [0.2, 0.29, 0.34, 0.26, 0.03], [0.07, 0.07, 0.06, 0.05, 0.02], { m: 'cloth', b, up, tip: 1, k: 0.02 }),
    i % 2 ? blade([[X * 0.36, 2.9, Z * 0.31], [X * 0.62, 2.3, Z * 0.55], [X * 0.82, 1.5, Z * 0.72 - 0.06]], [0.12, 0.16, 0.02], [0.05, 0.05, 0.02], { m: 'shell', b: `robe${i}`, up, hard: true }) : null,
  ]; });
  grain(0.014); const face = [sweep([[0, 5.62, 0.1], [0, 5.35, 0.18], [0, 5.02, 0.24], [0, 4.82, 0.26]], [0.2, 0.235, 0.16, 0.05], [0.2, 0.23, 0.17, 0.06], { up: [0, 0, 1] })];
  const H = { b: 'head', hard: true }, mask = [
    ball([0, 5.36, 0.02], [0.24, 0.3, 0.25], H), plate(face, 0.02, box([0, 5.2, 0.42], [0.3, 0.55, 0.28]), { ...H }), ...face.map((s) => ({ ...s, ...H })),
    two((s) => [cut(blade([[s * 0.035, 5.27, 0.44], [s * 0.1, 5.3, 0.41], [s * 0.2, 5.4, 0.3]], [0.02, 0.05, 0.012], 0.11, { up: [0, 0, 1], fine: 0.006 }), 'flesh'), blade([[s * 0.05, 5.275, 0.395], [s * 0.1, 5.3, 0.38], [s * 0.17, 5.37, 0.31]], [0.012, 0.026, 0.008], 0.04, { ...H, m: 'eye', up: [0, 0, 1], fine: 0.008 }),
      cut(sweep([[s * 0.1, 5.2, 0.42], [s * 0.11, 5.05, 0.4], [s * 0.05, 4.86, 0.36]], 0.014, 0.05, { up: [0, 0, 1], fine: 0.01 }), 'glow'),
      blade([[s * 0.2, 5.4, 0.1], [s * 0.3, 5.15, 0.14], [s * 0.2, 4.75, 0.2]], [0.1, 0.11, 0.02], [0.05, 0.05, 0.02], { ...H, m: 'metal', up: [s, 0, 0.3] })]),
    cut(sweep([[0.02, 5.7, 0.34], [-0.03, 5.5, 0.42], [0.03, 5.36, 0.44]], 0.01, 0.05, { up: [0, 0, 1], fine: 0.008 }), 'glow'), // (the crack)
    // the crown: hands of smaller clocks, stood on end
    ring([0, 5.56, 0.04], 0.265, 0.045, 0.05, { rot: [Math.PI / 2 - 0.12, 0, 0], m: 'metal', ...H }),
    times(7, (i) => { const a = (i - 3) * 0.44, l = 1.18 - Math.abs(i - 3) * 0.17, X = sin(a), Z = cos(a); return [blade([[X * 0.26, 5.54, Z * 0.26 + 0.03], [X * 0.34, 5.54 + l * 0.45, Z * 0.3 - 0.03], [X * 0.46, 5.54 + l, Z * 0.26 - 0.16]], [0.045, 0.065, 0.015], [0.03, 0.03, 0.012], { ...H, m: 'metal', tip: 1, up: [X, 0, Z] }), ball([X * 0.3, 5.66, Z * 0.3 + 0.01], 0.035, { ...H, m: 'glow' })]; }),
    times(5, (i) => blade([[(i - 2) * 0.08, 5.5, -0.16], [(i - 2) * 0.16, 5.1, -0.4], [(i - 2) * 0.3, 4.3 - (i % 2) * 0.25, -0.62]], [0.09, 0.08, 0.02], [0.04, 0.035, 0.015], { b: ['head', 'neck', 'chest'], m: 'cloth', up: [0, 0, 1] })), // (and a veil behind)
  ];
  // the dial. Two of its hours are gone, and it has come apart where they were
  grain(0.024); const D = { b: 'dial', hard: true }, c = [0, 4.55, -0.85], on = (a, r, z = 0) => [cos(a) * r, c[1] + sin(a) * r, c[2] + z];
  const dial = [
    ring(c, 2.3, 0.13, 0.1, { ...D, sq: true, m: 'metal', from: 0.27, to: 0.9 }), ring(c, 2.3, 0.06, 0.14, { ...D, sq: true, m: 'shell', from: 0.27, to: 0.9 }), ring(add(c, [0.16, 0.06, 0.05]), 2.3, 0.13, 0.1, { ...D, sq: true, m: 'metal', from: 0.95, to: 1.2 }), ring(add(c, [0.16, 0.06, 0.05]), 2.3, 0.06, 0.14, { ...D, sq: true, m: 'shell', from: 0.95, to: 1.2 }),
    ring(c, 1.66, 0.035, 0.035, { ...D, m: 'glow' }), ring(c, 1.45, 0.05, 0.06, { ...D, sq: true, m: 'metal' }), round(12, (a, i) => i % 3 ? null : sweep([on(a, 0.3), on(a, 2.2)], [0.06, 0.045], undefined, { ...D, m: 'metal' })),
    round(12, (a, i) => { if (i === 11 || i === 3) return null; const big = i % 3 === 0; return [slab([on(a, 1.78), on(a, 2.12)], big ? 0.1 : 0.05, 0.07, { ...D, m: big ? 'glow' : 'shell', up: [0, 0, 1] }), blade([on(a, 2.36), on(a, big ? 3.0 : 2.72)], [big ? 0.17 : 0.1, 0.02], [0.08, 0.02], { ...D, m: big ? 'metal' : 'shell', up: [0, 0, 1], tip: big ? 1 : 0 })]; }),
    blade([[0, c[1] - 0.5, -0.72], [0, c[1] + 0.3, -0.72], [0, c[1] + 1.95, -0.72]], [0.03, 0.1, 0.02], [0.03, 0.03, 0.02], { b: 'h1', hard: true, m: 'glow', up: [0, 0, 1] }), blade([[0, c[1] - 0.4, -0.66], [0, c[1] + 0.3, -0.66], [0, c[1] + 1.3, -0.66]], [0.04, 0.15, 0.02], [0.03, 0.03, 0.02], { b: 'h2', hard: true, m: 'glow', up: [0, 0, 1] }),
  ];
  // what he holds: the minute hand, long and fine, and the hour hand, broad. Each has the eye and the spade that such hands have
  const hand = (s, l, w) => { const S = s > 0 ? 'L' : 'R', o = { b: `hand${S}`, hard: true }, g = [s * 1.55, 2.42, 0.98], d = [s * 0.16, -0.46, 0.87], q = (k, e = 0) => add(add(g, d, k), [e, 0, 0]), up = [1, 0, 0]; return [
    sweep([q(-0.9), q(0.75)], 0.05, undefined, { ...o, m: 'metal' }), blade([q(-0.85), q(-1.35)], [0.11, 0.02], [0.07, 0.02], { ...o, m: 'metal' }), ring(q(0.95), 0.2 * w, 0.055, 0.05, { ...o, m: 'metal', rot: [0, Math.PI / 2, 0] }), ball(q(0.95), 0.1 * w, { ...o, m: 'glow' }),
    two((e) => blade([q(1.1), add(q(1.3), [0, e * 0.3 * w, e * 0.16 * w]), add(q(1.75), [0, e * 0.26 * w, e * 0.14 * w])], [0.03, 0.05, 0.02], [0.08, 0.1, 0.02], { ...o, m: 'metal', up: [0, 0.87, 0.46] })),
    blade([q(1.12), q(1.5), q(l * 0.62), q(l)], [0.05, 0.05, 0.045, 0.02], [0.1 * w, 0.15 * w, 0.2 * w, 0.02], { ...o, m: 'shell', up: [0, 0.87, 0.46] }), blade([q(1.3), q(l * 0.9)], [0.062, 0.03], [0.05, 0.03], { ...o, m: 'glow', up: [0, 0.87, 0.46] }),
  ]; };
  const orbit = round(9, (a, i) => { const r = 2.9 + (i % 3) * 0.3, y = 3.4 + sin(i * 2.1) * 0.9, l = 0.3 + (i % 3) * 0.14; return blade([[sin(a) * r, y - l, cos(a) * r], [sin(a) * r, y, cos(a) * r], [sin(a) * r, y + l * 1.4, cos(a) * r]], [0.02, 0.11, 0.02], [0.02, 0.07, 0.02], { b: 'orbit', hard: true, m: i % 2 ? 'metal' : 'shell', tip: 1 }); });
  return { bones, pieces: [{ cell: 0.042, tris: 11500, soft: 0.25, list: [body, heart, plates, belt, robe] }, { cell: 0.02, tris: 5200, list: mask }, { cell: 0.034, tris: 6000, list: dial }, { cell: 0.032, tris: 3200, list: [hand(-1, 4.6, 1), hand(1, 3.3, 1.45)] }, { cell: 0.035, tris: 500, list: orbit }] };
};
