import * as THREE from 'three';
import { Parts, along, box, pieces, skin, tube, turned } from '../drive/vehicleParts.js';

// THE JET SKI: a three-seat runabout. A deep-V hull under a rubbing strake, one sculpted top that rises from the bow over the
// bonnet to the bars and falls away to a footwell each side, a stepped saddle, a swim deck and the jet at the stern. The bars
// turn (rig.turn). Bow at -z, the waterline at y = 0; metres. Everything along its length is a line through a few heights
// and widths (z: value), so its shape is changed by changing those.

const WHITE = 0xf1f2f0, DARK = 0x191b1f, PAD = 0x2b2e34, GREY = 0x565b63, STEEL = 0xb9bec5, HOT = 0xff5a2a;
const beam = along([[-1.6, 0.015], [-1.52, 0.1], [-1.35, 0.225], [-1.05, 0.37], [-0.65, 0.49], [-0.2, 0.555], [0.5, 0.575], [1.2, 0.555], [1.5, 0.52]]);   // half the width at the strake
const edge = along([[-1.6, 0.52], [-1.2, 0.475], [-0.6, 0.41], [0.1, 0.36], [0.9, 0.325], [1.5, 0.31]]);                                                    // … and its height
const keel = along([[-1.6, 0.48], [-1.5, 0.3], [-1.32, 0.09], [-1.05, -0.09], [-0.65, -0.21], [-0.1, -0.27], [1.5, -0.27]]);
const chine = along([[-1.6, 0.5], [-1.45, 0.34], [-1.15, 0.16], [-0.75, 0.02], [-0.2, -0.07], [1.5, -0.1]]);
const ridge = along([[-1.6, 0.53], [-1.45, 0.565], [-1.1, 0.665], [-0.75, 0.775], [-0.5, 0.835], [-0.36, 0.815], [-0.2, 0.68], [-0.05, 0.62], [0.95, 0.62], [1.08, 0.55], [1.17, 0.4], [1.5, 0.375]]); // the top's middle
const crown = along([[-1.6, 0.004], [-1.45, 0.05], [-1.1, 0.14], [-0.75, 0.205], [-0.45, 0.2], [-0.2, 0.15], [0.2, 0.135], [0.8, 0.15], [1.05, 0.2], [1.2, 0.36], [1.5, 0.37]]);                      // half its width up there
const foot = along([[-1.6, 0.008], [-1.45, 0.085], [-1.1, 0.24], [-0.75, 0.36], [-0.5, 0.365], [-0.3, 0.27], [-0.1, 0.235], [0.8, 0.24], [1.05, 0.29], [1.2, 0.41], [1.5, 0.41]]);                     // … and where it meets the floor
const floor = along([[-1.6, 0.525], [-1.1, 0.5], [-0.82, 0.455], [-0.6, 0.3], [-0.42, 0.185], [-0.2, 0.165], [0.9, 0.165], [1.05, 0.21], [1.17, 0.335], [1.5, 0.335]]);

const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
let made = null;
function build() {
  const P = new Parts(), Z = range(-1.6, 1.5, 84);
  // ---- the hull: bottom to the chine with two lifting strakes, then its side up to the strake
  const under = Z.map((z) => { const B = beam(z) * 0.84, k = keel(z), c = chine(z), row = []; for (let j = -12; j <= 12; j++) { const u = Math.abs(j) / 12, s = Math.sign(j), rib = (Math.abs(u - 0.4) < 0.05 || Math.abs(u - 0.7) < 0.05 ? 0.014 : 0) * THREE.MathUtils.smoothstep(z, -1.3, -0.8); row.push([s * u * B, k + (c - k) * Math.pow(u, 1.12) - rib, z]); } return row; });
  P.add('hull', 'trim', skin(under, { face: [0, -1, 0] }), 0x2a2e35);
  P.both((s) => {
    const side = (a, b, f = (u) => 0) => Z.map((z) => { const B = beam(z), row = []; for (let j = 0; j <= 6; j++) { const u = a + ((b - a) * j) / 6; row.push([s * (B * (0.84 + 0.16 * Math.pow(u, 0.75)) + f(u, z)), chine(z) + (edge(z) - 0.022 - chine(z)) * u, z]); } return row; });
    P.add('hull', 'trim', skin(side(0, 0.42), { face: [s, 0, 0] }), DARK).add('hull', 'trim', skin(side(0.42, 1), { face: [s, 0, 0] }), WHITE);
    // a flash of the paint along the side, running up to the bow
    const lo = along([[-1.6, 0.86], [-0.9, 0.7], [0.2, 0.5], [1.3, 0.44]]), hi = along([[-1.6, 0.98], [-0.9, 0.95], [-0.2, 0.84], [0.5, 0.66], [1.3, 0.47]]);
    P.add('hull', 'paint', skin(Z.filter((z) => z > -1.5 && z < 1.28).map((z) => { const B = beam(z), row = []; for (let j = 0; j <= 5; j++) { const u = lo(z) + ((hi(z) - lo(z)) * j) / 5; row.push([s * (B * (0.84 + 0.16 * Math.pow(u, 0.75)) + 0.003), chine(z) + (edge(z) - 0.022 - chine(z)) * u, z]); } return row; }), { face: [s, 0, 0] }));
    // the rubbing strake: rubber, a bright line on it
    P.add('hull', 'rubber', skin(Z.map((z) => { const B = beam(z), y = edge(z), row = []; for (let j = 0; j <= 8; j++) { const a = (-0.5 + j / 8) * Math.PI; row.push([s * (B - 0.012 + 0.03 * Math.cos(a)), y + 0.028 * Math.sin(a), z]); } return row; }), { face: [s, 0, 0] }), DARK)
      .add('hull', 'trim', skin(Z.map((z) => [[s * (beam(z) + 0.0195), edge(z) - 0.005, z], [s * (beam(z) + 0.0195), edge(z) + 0.005, z]]), { face: [s, 0, 0] }), HOT);
    // ---- the top, from its edge inward: gunwale, down to the floor, up the flank, over to the ridge
    const lip = (z) => 0.05 + 0.055 * THREE.MathUtils.smoothstep(z, -1.4, -0.7), rise = (z) => 0.055 * THREE.MathUtils.smoothstep(z, -0.95, -0.3) * (1 - THREE.MathUtils.smoothstep(z, 1.0, 1.2)) + 0.012;
    const wall = (z) => Math.max(foot(z) + 0.012, beam(z) - lip(z));
    P.add('hull', 'paint', skin(Z.map((z) => { const B = beam(z), I = Math.min(wall(z) + 0.01, B), y = edge(z) + 0.022, t = y + rise(z), row = []; for (let j = 0; j <= 7; j++) { const u = j / 7; row.push([s * (B - 0.004 + (I - B) * u), y + (t - y) * Math.sin(Math.min(1, u * 1.35) * Math.PI / 2), z]); } return row; }), { face: [0, 1, 0] }));
    P.add('hull', 'trim', skin(Z.map((z) => { const I = Math.min(wall(z) + 0.01, beam(z)), t = edge(z) + 0.022 + rise(z), f = Math.min(floor(z), t), row = []; for (let j = 0; j <= 4; j++) { const u = j / 4; row.push([s * (I - 0.03 * u * THREE.MathUtils.smoothstep(z, -0.8, -0.4)), t + (f - t) * u, z]); } return row; }), { face: [-s, 0.3, 0] }), GREY);
    P.add('hull', 'rubber', skin(Z.map((z) => { const a = Math.min(wall(z) + 0.01, beam(z)) - 0.03 * THREE.MathUtils.smoothstep(z, -0.8, -0.4), b = Math.min(a, foot(z)), f = Math.min(floor(z), edge(z) + 0.022 + rise(z)); return range(0, 1, 3).map((u) => [s * (a + (b - a) * u), f, z]); }), { face: [0, 1, 0] }), PAD);
    const flank = (z, u) => { const b = foot(z), c = crown(z), f = Math.min(floor(z), edge(z) + 0.022 + rise(z)), t = ridge(z) - 0.035 * Math.min(1, c * 6), k = u * u * (3 - 2 * u); return [s * (b + (c - b) * k), f + (t - f) * Math.pow(u, 0.92), z]; };
    P.add('hull', 'paint', skin(Z.map((z) => range(0, 1, 10).map((u) => flank(z, u))), { face: [s, 0.5, 0] }));
    P.add('hull', 'paint', skin(Z.map((z) => range(0, 1, 6).map((u) => { const c = crown(z), d = 0.035 * Math.min(1, c * 6); return [s * c * (1 - u), ridge(z) - d + d * Math.sin((u * Math.PI) / 2), z]; })), { face: [0, 1, 0] }));
    // the flank's white panel with a dark vent, and grip pads (raised ribs) on the floor
    P.add('hull', 'trim', skin(range(-1.22, -0.34, 26).map((z) => { const k = (z + 1.22) / 0.88, a = 0.26 + 0.24 * k, b = a + 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.02)) ** 0.7; return range(a, b, 5).map((u) => { const p = flank(z, u); return [p[0] + s * 0.004, p[1] + 0.003, z]; }); }), { face: [s, 0.5, 0] }), WHITE);
    for (let i = 0; i < 3; i++) P.add('hull', 'rubber', skin(range(-0.98 + i * 0.13, -0.8 + i * 0.13, 5).map((z, j) => { const a = 0.42 + j * 0.018 + i * 0.03; return range(a, a + 0.055, 2).map((u) => { const p = flank(z, u); return [p[0] + s * 0.007, p[1] + 0.005, z]; }); }), { face: [s, 0.5, 0] }), DARK);
    for (let i = 0; i < 12; i++) { const z = -0.42 + i * 0.115, a = foot(z) + 0.025, b = wall(z) - 0.035; P.add('hull', 'rubber', box(b - a, 0.008, 0.055), 0x3a3e46, { at: [s * (a + b) / 2, floor(z) + 0.003, z] }); }
    P.add('hull', 'rubber', box(0.31, 0.008, 0.25), 0x3a3e46, { at: [s * 0.19, 0.381, 1.345] }); for (let i = 0; i < 4; i++) P.add('hull', 'rubber', box(0.31, 0.007, 0.02), DARK, { at: [s * 0.19, 0.387, 1.255 + i * 0.06] });
    // headlamps swept back into the bonnet
    P.add('hull', 'trim', skin(range(-1.4, -1.12, 8).map((z) => { const k = (z + 1.4) / 0.28; return range(0.55, 0.55 + 0.34 * Math.sin(Math.PI * (0.12 + 0.8 * k)), 3).map((u) => { const p = flank(z, u); return [p[0] + s * 0.004, p[1] + 0.004, z]; }); }), { face: [s, 0.5, 0] }), DARK);
    P.add('hull', 'head', skin(range(-1.375, -1.16, 8).map((z) => { const k = (z + 1.375) / 0.215; return range(0.62, 0.62 + 0.17 * Math.sin(Math.PI * (0.12 + 0.8 * k)), 3).map((u) => { const p = flank(z, u); return [p[0] + s * 0.007, p[1] + 0.007, z]; }); }), { face: [s, 0.5, 0] }), 0xf4f8ff);
    // mirrors on short stalks, a tail lamp, a cleat
    P.add('hull', 'trim', tube([[s * 0.17, 0.80, -0.66], [s * 0.25, 0.87, -0.67], [s * 0.3, 0.905, -0.66]], [0.018, 0.011], { sides: 10 }), DARK).add('hull', 'paint', new THREE.SphereGeometry(1, 18, 12), 0xffffff, { at: [s * 0.35, 0.93, -0.665], size: [0.085, 0.048, 0.045], turn: [0, s * 0.25, 0] })
      .add('hull', 'chrome', turned([[0, 0], [1, 0]], 20), 0xdfe6ee, { at: [s * 0.352, 0.931, -0.634], size: [0.068, 1, 0.034], turn: [Math.PI / 2, 0, 0] })
      .add('hull', 'brake', box(0.1, 0.03, 0.01), 0x9c1018, { at: [s * 0.36, 0.275, 1.504] }).add('hull', 'chrome', tube([[s * 0.44, 0.355, 1.36], [s * 0.44, 0.385, 1.38], [s * 0.44, 0.385, 1.44], [s * 0.44, 0.355, 1.46]], 0.007, { sides: 8 }), STEEL);
  });
  // the transom, the jet's housing and nozzle, a boarding step and a ski eye
  const e = 1.5, T = [...under[84].map((p) => p), ...range(0, 1, 5).map((u) => [beam(e) * (0.84 + 0.16 * u), chine(e) + (edge(e) - chine(e)) * u, e]), [0.4, 0.34, e], [0, 0.375, e], [-0.4, 0.34, e], ...range(1, 0, 5).map((u) => [-beam(e) * (0.84 + 0.16 * u), chine(e) + (edge(e) - chine(e)) * u, e])], tr = [];
  for (let i = 0; i < T.length; i++) { const a = T[i], b = T[(i + 1) % T.length]; tr.push([0, 0.05, e], a, b); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tr.flat(), 3)); tg.computeVertexNormals(); P.add('hull', 'trim', tg, GREY);
  P.add('hull', 'trim', turned([[0.12, 0], [0.125, 0.03], [0.1, 0.05], [0.085, 0.15], [0.075, 0.15], [0.08, 0.04]], 28), DARK, { at: [0, -0.06, 1.5], turn: [Math.PI / 2, 0, 0] })
    .add('hull', 'chrome', turned([[0.066, 0], [0.072, 0.02], [0.06, 0.13], [0.054, 0.13], [0.058, 0.02]], 26), STEEL, { at: [0, -0.06, 1.6], turn: [Math.PI / 2, 0, 0] })
    .add('hull', 'trim', tube([[-0.22, 0.02, 1.5], [-0.22, -0.16, 1.62], [0, -0.17, 1.66], [0.22, -0.16, 1.62], [0.22, 0.02, 1.5]], 0.014, { sides: 8 }), DARK).add('hull', 'chrome', new THREE.TorusGeometry(0.028, 0.007, 8, 18), STEEL, { at: [0, 0.27, 1.515], turn: [0.4, 0, 0] })
    .add('hull', 'chrome', new THREE.TorusGeometry(0.024, 0.007, 8, 18), STEEL, { at: [0, 0.4, -1.55], turn: [0, Math.PI / 2, 0] });
  // ---- the saddle: a low rider's seat with a waist, a step up, and a passenger's behind it
  const top = along([[-0.24, 0.70], [-0.14, 0.775], [0.05, 0.8], [0.4, 0.795], [0.5, 0.815], [0.56, 0.86], [0.66, 0.878], [0.95, 0.872], [1.05, 0.81]]), wid = along([[-0.24, 0.075], [-0.1, 0.105], [0.15, 0.13], [0.4, 0.17], [0.6, 0.165], [0.95, 0.165], [1.05, 0.13]]);
  const seat = (z, from, to, n, out = 0) => range(from, to, n).map((u) => { const a = u * Math.PI, w = wid(z) + 0.045 * (1 - Math.sin(a)) + out, c = Math.cos(a); return [-Math.sign(c) * Math.pow(Math.abs(c), 0.62) * w, 0.6 + (top(z) - 0.6 + out) * Math.pow(Math.sin(a), 0.42), z]; });
  const SZ = range(-0.24, 1.05, 46); P.add('hull', 'rubber', skin(SZ.map((z) => seat(z, 0, 1, 24)), { ends: true, face: [0, 1, 0] }), DARK);
  for (const [a, b] of [[-0.05, 0.47], [0.6, 0.98]]) P.add('hull', 'rubber', skin(range(a, b, 16).map((z) => seat(z, 0.3, 0.7, 10, 0.004)), { face: [0, 1, 0] }), PAD); // (its cushions)
  for (const z of [0.05, 0.17, 0.29, 0.68, 0.79, 0.9]) P.add('hull', 'rubber', skin([z - 0.004, z + 0.004].map((q) => seat(q, 0.3, 0.7, 10, 0.0065)), { face: [0, 1, 0] }), DARK);
  P.both((s) => { const k = s > 0 ? [0.8, 0.93] : [0.07, 0.2]; P.add('hull', 'trim', skin(range(-0.14, 0.98, 30).map((z) => seat(z, k[0], k[1], 4, 0.004)), { face: [s, 0, 0] }), HOT, {}); });
  P.add('hull', 'chrome', tube([[-0.13, 0.7, 1.04], [-0.12, 0.76, 1.14], [0, 0.775, 1.17], [0.12, 0.76, 1.14], [0.13, 0.7, 1.04]], 0.013, { sides: 10 }), STEEL);
  // ---- the console: a low screen, the dials glowing under it
  P.add('hull', 'trim', skin(range(-0.74, -0.5, 8).map((z) => { const k = (z + 0.74) / 0.24, w = 0.19 - 0.02 * k; return range(-1, 1, 12).map((u) => [u * w, ridge(z) + 0.012 + 0.115 * k * (1 - 0.45 * u * u), z]); }), { face: [0, 0.5, 1] }), 0x101318).add('hull', 'trim', skin(range(-0.74, -0.5, 8).map((z) => { const k = (z + 0.74) / 0.24, w = 0.19 - 0.02 * k; return range(-1, 1, 12).map((u) => [u * w, ridge(z) + 0.006 + 0.115 * k * (1 - 0.45 * u * u), z]); }), { face: [0, -0.5, -1] }), DARK);
  P.add('hull', 'trim', box(0.17, 0.085, 0.03), DARK, { at: [0, 0.868, -0.5], turn: [-0.75, 0, 0] }).add('hull', 'sign', box(0.14, 0.058, 0.004), 0x1d6f86, { at: [0, 0.8795, -0.4875], turn: [-0.75, 0, 0] });
  // ---- the bars: a padded post, a wide bar swept back, grips, levers, switches (their own zero: the foot of the post)
  P.add('bars', 'trim', tube([[0, -0.02, -0.02], [0, 0.09, 0.035], [0, 0.155, 0.06]], [0.05, 0.036], { sides: 16 }), DARK).add('bars', 'rubber', new THREE.CapsuleGeometry(0.038, 0.13, 6, 16), DARK, { at: [0, 0.178, 0.066], turn: [0, 0, Math.PI / 2] }).add('bars', 'paint', new THREE.CapsuleGeometry(0.0385, 0.03, 6, 16), 0xffffff, { at: [0, 0.18, 0.067], turn: [0, 0, Math.PI / 2] });
  P.both((s) => {
    P.add('bars', 'chrome', tube([[s * 0.06, 0.172, 0.064], [s * 0.15, 0.185, 0.066], [s * 0.24, 0.2, 0.085]], 0.0125, { sides: 12 }), 0x33363c)
      .add('bars', 'rubber', tube([[s * 0.24, 0.2, 0.085], [s * 0.37, 0.192, 0.122]], 0.0175, { sides: 14 }), 0x24262b).add('bars', 'trim', turned([[0, -0.008], [0.024, -0.008], [0.024, 0.004], [0.018, 0.01], [0, 0.01]], 16), HOT, { at: [s * 0.373, 0.192, 0.123], turn: [0, -s * 0.28, -s * Math.PI / 2] })
      .add('bars', 'trim', box(0.045, 0.05, 0.05), DARK, { at: [s * 0.218, 0.2, 0.078] }).add('bars', 'trim', tube([[s * 0.225, 0.196, 0.055], [s * 0.27, 0.192, 0.03], [s * 0.34, 0.186, 0.05]], [0.008, 0.0055], { sides: 8 }), STEEL);
    for (let i = 0; i < 5; i++) P.add('bars', 'rubber', turned([[0.0188, -0.004], [0.0188, 0.004]], 14), 0x3a3d43, { at: [s * (0.262 + i * 0.022), 0.1985 - i * 0.0014, 0.0913 + i * 0.0063], turn: [0, -s * 0.28, Math.PI / 2] });
  });
  P.add('bars', 'trim', new THREE.SphereGeometry(0.009, 10, 8), HOT, { at: [-0.205, 0.228, 0.085] });
  return P.merged();
}

export function jetski(spec, mats) {
  made ||= build();
  const root = new THREE.Group(), lights = {}, paint = mats('paint', spec.color), N = pieces(made, (s) => (s === 'paint' ? paint : ['head', 'brake', 'sign'].includes(s) ? (lights[s] ||= mats(s)) : mats(s)));
  root.add(N.hull); const post = new THREE.Group(), turn = new THREE.Group(); post.position.set(0, 0.8, -0.4); post.rotation.x = 0.32; post.add(turn); turn.add(N.bars); root.add(post);
  const rig = { body: new THREE.Group(), wheels: [], rotors: [], lights, paint, anchors: {}, spin: 0, turn, animate(car, dt) { turn.rotation.y += (-(car.inSteer || 0) * 0.42 - turn.rotation.y) * Math.min(1, dt * 8); if (lights.sign) lights.sign.emissiveIntensity = 1.4; } };
  root.updateMatrixWorld(true); turn.userData.zero = turn.matrixWorld.clone().invert();
  // (where the middle of the right grip is, and which way it runs: ride.js)
  const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(turn.matrixWorld), a = at(0.25, 0.1992, 0.088), b = at(0.36, 0.1926, 0.119); rig.grip = { grip: a.clone().add(b).multiplyScalar(0.5).toArray(), bar: b.sub(a).toArray() };
  root.userData.size = new THREE.Vector3(1.17, 1.05, 3.1); root.userData.rig = rig;
  return root;
}
