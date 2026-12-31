import * as THREE from 'three';
import { Parts, box, pieces, skin, tube, turned } from './vehicleParts.js';

// THE BICYCLE: a road bike whose parts are its own, so they work: both wheels roll, the cranks go round with the pedals level
// under your feet, the bars, fork and front wheel steer together about the head tube, and the saddle's post is set to the
// length of whoever gets on (ride.js). Front at -z, on y = 0; metres.

export const R = 0.335, REAR = [0, R, 0.49], FRONT = [0, R, -0.46], BB = [0, 0.272, 0.085], CRANK = 0.165, PEDAL_X = 0.135;
const TILT = 0.3, UP = [0, Math.cos(TILT), Math.sin(TILT)]; // (seat and head tubes both lean back 17 degrees)
const HEAD = [0, 0.7, -0.305], on = (o, d) => [0, o[1] + UP[1] * d, o[2] + UP[2] * d];
export const POST = { min: 0.5, max: 0.8, rest: 0.62 }; // the saddle's height over the cranks, along the seat tube
const BLACK = 0x17181b, GREY = 0x3a3d42, SILVER = 0xc9cdd2, TAN = 0x9a6238, GUM = 0xb98a55, STEEL = 0x8b9097;

let made = null;
function build() {
  const P = new Parts(), headTop = on(HEAD, 0.135), seatTop = on(BB, 0.44);
  // ---- the frame, in the paint
  P.add('frame', 'paint', tube([on(HEAD, 0.028), [0, 0.5, -0.11], BB], 0.0215, { sides: 14, steps: 10 }))
    .add('frame', 'paint', tube([on(HEAD, 0.112), on(BB, 0.415)], [0.018, 0.0145], { sides: 14 }))
    .add('frame', 'paint', tube([BB, seatTop], 0.0165, { sides: 14 })).add('frame', 'paint', tube([on(HEAD, -0.004), headTop], 0.0235, { sides: 16 }));
  P.both((s) => {
    P.add('frame', 'paint', tube([[s * 0.022, BB[1], BB[2] + 0.015], [s * 0.052, 0.287, 0.22], [s * 0.064, R - 0.005, REAR[2] - 0.012]], [0.0125, 0.0085], { sides: 10 }))
      .add('frame', 'paint', tube([[s * 0.012, seatTop[1] - 0.035, seatTop[2] - 0.004], [s * 0.05, 0.56, 0.32], [s * 0.064, R + 0.008, REAR[2] - 0.006]], [0.0095, 0.0075], { sides: 10 }))
      .add('frame', 'trim', box(0.008, 0.045, 0.04), GREY, { at: [s * 0.064, R, REAR[2]] });
  });
  P.add('frame', 'chrome', turned([[0, -0.042], [0.027, -0.042], [0.027, 0.042], [0, 0.042]], 18), STEEL, { at: BB, turn: [0, 0, Math.PI / 2] })
    .add('frame', 'chrome', tube([on(HEAD, -0.01), on(HEAD, 0)], 0.0265, { sides: 18 }), SILVER).add('frame', 'chrome', tube([headTop, on(HEAD, 0.145)], 0.0255, { sides: 18 }), SILVER)
    .add('frame', 'chrome', tube([on(BB, 0.432), on(BB, 0.446)], 0.021, { sides: 16 }), SILVER)
    // a bottle in its cage on the down tube, a rear brake, a lamp under the saddle's clamp
    .add('frame', 'trim', tube([[0, 0.395, -0.02], [0, 0.535, -0.138]], 0.034, { sides: 18 }), 0xe9e4d6, { at: [0, 0.038, 0.042] }).add('frame', 'trim', tube([[0, 0.535, -0.138], [0, 0.563, -0.162]], [0.02, 0.014], { sides: 14 }), BLACK, { at: [0, 0.038, 0.042] })
    .add('frame', 'chrome', tube([[-0.036, 0.44, -0.058], [0, 0.475, -0.018], [0.036, 0.44, -0.058]], 0.003, { sides: 6 }), SILVER, { at: [0, 0.038, 0.042] });
  P.both((s) => P.add('frame', 'chrome', tube([[0, 0.722, 0.235], [s * 0.036, 0.715, 0.262], [s * 0.034, 0.662, 0.276]], 0.0055, { sides: 8 }), STEEL).add('frame', 'rubber', box(0.012, 0.012, 0.045), BLACK, { at: [s * 0.022, 0.664, 0.276], turn: [0.6, 0, 0] }));
  // the chain (its two runs) and the changer
  for (const [a, b] of [[0.052, 0.03], [-0.052, -0.045]]) P.add('frame', 'trim', tube([[0.046, BB[1] + a, BB[2]], [0.044, (a > 0 ? R : R - 0.075) + (a > 0 ? b : 0), REAR[2] - (a > 0 ? 0 : 0.0)]], 0.0042, { sides: 6 }), 0x55585e);
  P.add('frame', 'trim', tube([[0.052, R - 0.03, REAR[2] + 0.012], [0.05, R - 0.085, REAR[2]], [0.046, R - 0.14, REAR[2] - 0.02]], 0.008, { sides: 8 }), GREY);
  for (const y of [-0.08, -0.14]) P.add('frame', 'trim', turned([[0, -0.004], [0.018, -0.004], [0.018, 0.004], [0, 0.004]], 14), BLACK, { at: [0.045, R + y, REAR[2] - (y < -0.1 ? 0.02 : 0)], turn: [0, 0, Math.PI / 2] });

  // ---- the saddle on its post (its own zero: the top of the saddle where you sit)
  const S = [], N = 26; // (a road saddle: a slim nose that opens into two round cheeks)
  const wide = (k) => 0.021 + 0.052 * THREE.MathUtils.smoothstep(k, 0.35, 0.85) * (1 - 0.35 * THREE.MathUtils.smoothstep(k, 0.92, 1)), up = (k) => 0.006 * Math.cos(k * 7) - 0.012 * (1 - k) + 0.006 * k;
  for (let i = 0; i <= N; i++) { const k = i / N, z = -0.165 + k * 0.265, w = wide(k) * Math.sqrt(Math.min(1, (k + 0.012) / 0.08)) * Math.sqrt(Math.min(1, (1.012 - k) / 0.08)), row = []; for (let j = 0; j <= 14; j++) { const a = (j / 14) * Math.PI, x = -Math.cos(a) * w, y = up(k) - 0.036 * (1 - Math.pow(Math.sin(a), 0.55)) - 0.004 * Math.max(0, 1 - Math.abs(x) / 0.012); row.push([x, y, z]); } S.push(row); }
  P.add('saddle', 'trim', skin(S, { turn: true, ends: true }), TAN).add('saddle', 'trim', skin(S.map((r) => r.map(([x, y, z]) => [x * 0.97, Math.min(y, -0.03) - 0.002, z])), { ends: true }), BLACK);
  P.both((s) => P.add('saddle', 'chrome', tube([[s * 0.008, -0.03, -0.14], [s * 0.02, -0.052, -0.05], [s * 0.022, -0.052, 0.03], [s * 0.034, -0.034, 0.085]], 0.0035, { sides: 7 }), SILVER));
  P.add('saddle', 'chrome', box(0.05, 0.022, 0.045), STEEL, { at: [0, -0.056, 0.0] }).add('saddle', 'chrome', tube([[0, -0.055, 0.0], [0, -0.055 - UP[1] * 0.42, -UP[2] * 0.42]], 0.0132, { sides: 14 }), 0x2a2c30)
    .add('saddle', 'brake', turned([[0, 0.012], [0.017, 0.008], [0.02, -0.004], [0, -0.008]], 14), 0xb01018, { at: [0, -0.115, 0.012], turn: [Math.PI / 2, 0, 0] });

  // ---- what steers: its zero is on the steering axis at the head tube's foot, and the axis is its own y (turned by TILT below)
  // (points are given on the bike and taken into the turned frame; near: the fork's and the bars' shift from where they were first drawn)
  const back = new THREE.Matrix4().compose(new THREE.Vector3(...HEAD), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT), new THREE.Vector3(1, 1, 1)).invert(), st = (surface, geo, colour, place = {}, near = [0, 0, 0.04]) => { const Q = new Parts(); Q.add('x', surface, geo, colour, place); Q.nodes.x[surface][0].translate(...near); P.add(near === zero || near === bars ? 'bars' : 'steer', surface, Q.nodes.x[surface][0].applyMatrix4(back), colour); };
  const zero = [0, 0, 0], bars = [0, 0.015, 0.07];
  st('paint', tube([[-0.052, 0.672, -0.36], [-0.03, 0.697, -0.352], [0, 0.703, -0.347], [0.03, 0.697, -0.352], [0.052, 0.672, -0.36]], 0.0165, { sides: 12 }));
  for (const s of [1, -1]) { st('paint', tube([[s * 0.05, 0.68, -0.357], [s * 0.054, 0.56, -0.396], [s * 0.054, 0.44, -0.443], [s * 0.052, R, FRONT[2]]], [0.0155, 0.0085], { sides: 12 })); st('trim', box(0.007, 0.03, 0.026), GREY, { at: [s * 0.052, R, FRONT[2]] }); }
  // spacers, stem, and the bars: out along the tops, forward round the bend, down and back to the drops
  const clamp = [0, 0.9, -0.305], top = on(HEAD, 0.175);
  st('trim', tube([on(HEAD, 0.02), on(HEAD, 0.15)], 0.0125, { sides: 14 }), SILVER, {}, zero); st('trim', tube([on(HEAD, 0.143), top], 0.0195, { sides: 16 }), BLACK, {}, zero); st('trim', tube([on(HEAD, 0.163), clamp], 0.0165, { sides: 12 }), GREY, {}, zero); st('chrome', tube([top, on(HEAD, 0.181)], 0.018, { sides: 14 }), SILVER, {}, zero);
  for (const s of [1, -1]) {
    const x = s * 0.2, bar = [[0, 0.885, -0.375], [s * 0.1, 0.885, -0.375], [s * 0.172, 0.886, -0.383], [x, 0.884, -0.42], [s * 0.202, 0.874, -0.462], [s * 0.204, 0.838, -0.489], [s * 0.207, 0.79, -0.482], [s * 0.21, 0.759, -0.445], [s * 0.213, 0.752, -0.385]];
    st('chrome', tube(bar.slice(0, 2), 0.0135, { sides: 14 }), SILVER, {}, bars); st('rubber', tube(bar.slice(1), 0.0163, { sides: 12, steps: 40 }), TAN, {}, bars); st('trim', tube([[s * 0.213, 0.752, -0.386], [s * 0.2133, 0.7517, -0.379]], 0.0172, { sides: 14 }), BLACK, {}, bars);
    // the hood you hold, its horn and the lever in front of it
    st('rubber', tube([[x, 0.887, -0.43], [s * 0.201, 0.896, -0.47], [s * 0.2, 0.912, -0.506], [s * 0.198, 0.938, -0.523]], [0.019, 0.0165], { sides: 12, steps: 14 }), BLACK, {}, bars); st('rubber', new THREE.SphereGeometry(0.0168, 12, 8), BLACK, { at: [s * 0.198, 0.938, -0.523] }, bars);
    st('chrome', tube([[s * 0.201, 0.906, -0.521], [s * 0.204, 0.86, -0.543], [s * 0.21, 0.8, -0.535], [s * 0.214, 0.77, -0.52]], [0.0075, 0.005], { sides: 8, steps: 16 }), STEEL, {}, bars);
    st('chrome', tube([[0, 0.715, -0.372], [s * 0.036, 0.702, -0.395], [s * 0.034, 0.645, -0.402]], 0.0055, { sides: 8 }), STEEL); st('rubber', box(0.012, 0.012, 0.045), BLACK, { at: [s * 0.022, 0.647, -0.402], turn: [-0.5, 0, 0] });
  }
  st('chrome', turned([[0, 0.018], [0.019, 0.014], [0.021, -0.012], [0, -0.016]], 16), SILVER, { at: [0.05, 0.9, -0.395], turn: [-Math.PI / 2, 0, 0] }, bars);
  st('head', turned([[0, 0.004], [0.017, 0]], 16), 0xfff4d8, { at: [0.05, 0.9, -0.4145], turn: [-Math.PI / 2, 0, 0] }, bars);

  // ---- a wheel: tyre with a gum wall, deep rim, spokes crossed to the hub's two flanges (about its own axle, x)
  for (const w of ['front', 'rear']) {
    const ring = (r, t, m, col) => P.add(w, m, new THREE.TorusGeometry(r, t, 10, 56), col, { turn: [0, Math.PI / 2, 0] });
    ring(R - 0.0135, 0.0135, 'rubber', GUM);
    P.add(w, 'rubber', turned([[R - 0.008, -0.0105], [R - 0.0005, -0.006], [R + 0.0005, 0], [R - 0.0005, 0.006], [R - 0.008, 0.0105]], 56), BLACK, { turn: [0, 0, Math.PI / 2] })
      .add(w, 'chrome', turned([[R - 0.044, 0], [R - 0.038, -0.0085], [R - 0.0235, -0.0115], [R - 0.021, 0], [R - 0.0235, 0.0115], [R - 0.038, 0.0085], [R - 0.044, 0]], 56), SILVER, { turn: [0, 0, Math.PI / 2] })
      .add(w, 'chrome', turned([[0, -0.05], [0.008, -0.05], [0.01, -0.036], [0.026, -0.034], [0.026, -0.031], [0.012, -0.026], [0.012, 0.026], [0.026, 0.031], [0.026, 0.034], [0.01, 0.036], [0.008, 0.05], [0, 0.05]], 18), STEEL, { turn: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 0.95 : -0.95); P.add(w, 'chrome', tube([[s * 0.032, Math.cos(b) * 0.0245, Math.sin(b) * 0.0245], [0, Math.cos(a) * (R - 0.042), Math.sin(a) * (R - 0.042)]], 0.0014, { sides: 4, caps: false }), SILVER); }
    P.add(w, 'trim', box(0.004, 0.032, 0.004), BLACK, { at: [0, -(R - 0.066), 0] });
  }
  for (let i = 0; i < 6; i++) P.add('rear', 'trim', turned([[0.012, -0.0012], [0.05 - i * 0.005, -0.0012], [0.05 - i * 0.005, 0.0012], [0.012, 0.0012]], 26), STEEL, { at: [0.036 + i * 0.0036, 0, 0], turn: [0, 0, Math.PI / 2] });

  // ---- the cranks: chainring and spider on the right, an arm each side (right arm down at 0), and a pedal
  const ring = 0.056 * 1.55; P.add('crank', 'trim', new THREE.TorusGeometry(ring - 0.004, 0.0052, 6, 44), STEEL, { at: [0.046, 0, 0], turn: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; P.add('crank', 'trim', box(0.003, 0.006, 0.0045), STEEL, { at: [0.046, Math.cos(a) * (ring + 0.002), Math.sin(a) * (ring + 0.002)], turn: [a, 0, 0] }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI; P.add('crank', 'chrome', tube([[0.05, 0, 0], [0.047, Math.cos(a) * (ring - 0.005), Math.sin(a) * (ring - 0.005)]], [0.0095, 0.006], { sides: 8, flat: 0.6 }), SILVER); }
  P.both((s) => P.add('crank', 'chrome', tube([[s * 0.056, 0, 0], [s * 0.075, -s * CRANK * 0.5, 0], [s * 0.08, -s * CRANK, 0]], [0.0135, 0.0095], { sides: 10, flat: 0.72 }), SILVER).add('crank', 'chrome', turned([[0, -0.008], [0.017, -0.008], [0.015, 0.008], [0, 0.008]], 16), STEEL, { at: [s * 0.06, 0, 0], turn: [0, 0, Math.PI / 2] }));
  for (const n of ['pedalR', 'pedalL']) { // (its zero: the middle of the pedal)
    P.add(n, 'chrome', tube([[-0.055, 0, 0], [0.055, 0, 0]], 0.006, { sides: 8 }), STEEL).add(n, 'trim', box(0.082, 0.014, 0.02), BLACK);
    for (const z of [-0.038, 0.038]) P.add(n, 'trim', box(0.088, 0.017, 0.012), GREY, { at: [0, 0, z] }); for (const x of [-0.042, 0.042]) P.add(n, 'trim', box(0.01, 0.015, 0.08), GREY, { at: [x, 0, 0] });
  }
  return P.merged();
}

// mats(surface, colour): the materials (vehicleModels.js)
export function bicycle(spec, mats) {
  made ||= build();
  const root = new THREE.Group(), lights = {}, paint = mats('paint', spec.color), N = pieces(made, (s) => (s === 'paint' ? paint : s === 'head' || s === 'brake' ? (lights[s] = mats(s)) : mats(s)));
  root.add(N.frame, N.saddle, N.rear, N.crank);
  const steer = new THREE.Group(), turn = new THREE.Group(); steer.position.set(...HEAD); steer.rotation.x = TILT; steer.add(turn); turn.add(N.steer, N.bars); root.add(steer);
  // (the wheel hangs in the fork, its axle square to it)
  const hub = new THREE.Group(); hub.position.set(...FRONT).sub(steer.position).applyQuaternion(steer.quaternion.clone().invert()); hub.add(N.front); turn.add(hub);
  N.rear.position.set(...REAR); N.crank.position.set(...BB);
  for (const [n, s] of [[N.pedalR, 1], [N.pedalL, -1]]) { n.position.set(s * PEDAL_X, -s * CRANK, 0); N.crank.add(n); }
  const rig = { body: new THREE.Group(), wheels: [], rotors: [], lights, paint, anchors: { head: [new THREE.Vector3(0.05, 0.915, -0.35)], brake: [new THREE.Vector3(0, 0.79, 0.31)] }, spin: 0, turn, bars: N.bars, pedals: { right: N.pedalR, left: N.pedalL }, angle: 0.6, rate: 0,
    post(h) { const d = THREE.MathUtils.clamp(h, POST.min, POST.max); N.saddle.position.set(0, BB[1] + UP[1] * d, BB[2] + UP[2] * d); rig.seat = N.saddle; return d; },
    // the stem drawn up out of the head tube, for long legs over short arms
    stem(h) { N.bars.position.y = THREE.MathUtils.clamp(h, 0, 0.1); },
    // the pedals are turned while you push (a rider's cadence, whatever the speed: that is what the gears are for), and stand still as you coast
    animate(car, dt) {
      const show = car.show, v = show ? 2.6 : car.speed, push = show ? 1 : car.inThrottle || 0;
      N.rear.rotation.x -= (v / R) * dt; N.front.rotation.x -= (v / R) * dt; turn.rotation.y = show ? 0 : -(car.steer || 0) * 0.9;
      const want = push > 0.05 && (v > 0.15 || push > 0.5) ? (show ? 0.8 : 0.55 + 1.05 * (1 - Math.exp(-Math.max(0, v) / 4))) * Math.min(1, 0.5 + push) : v < -0.2 ? -0.45 : 0;
      rig.rate += (want - rig.rate) * Math.min(1, dt * 6); rig.angle += rig.rate * Math.PI * 2 * dt;
      N.crank.rotation.x = -rig.angle; for (const p of [N.pedalR, N.pedalL]) p.rotation.x = rig.angle;
    } };
  rig.post(POST.rest); rig.animate({ speed: 0 }, 0); root.updateMatrixWorld(true); turn.userData.zero = turn.matrixWorld.clone().invert(); // (from the bike's own space into the bars')
  root.userData.size = new THREE.Vector3(0.46, 1.0, REAR[2] - FRONT[2] + R * 2); root.userData.rig = rig;
  return root;
}
