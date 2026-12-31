import * as THREE from 'three';
import { Parts, box, pieces, skin, tube, turned } from './vehicleParts.js';

// THE SKATEBOARD: seven plies of maple under grip tape, kicked up at both ends and hollowed along the middle, its underside in
// the board's paint; two trucks that steer as it leans, four wheels that roll. Nose at -z, the ground at y = 0; metres.
const L = 0.41, W = 0.103, TOP = 0.108, PLY = 0.0115, WHEEL = 0.0275, AXLE = 0.215;
const wood = 0xd9a566, tape = 0x202226, ink = 0x15161a, steel = 0xb8bdc4, cream = 0xf3ecdb, hot = 0xff5a2a;
const wide = (z) => { const k = Math.max(0, (Math.abs(z) - (L - W * 1.25)) / (W * 1.25)); return W * (1 - 0.045 * (z / L) ** 2) * Math.pow(Math.max(0, 1 - Math.pow(k, 2.3)), 1 / 2.3); };
const kick = (z) => { const k = Math.max(0, (Math.abs(z) - 0.275) / (L - 0.275)); return (z < 0 ? 0.05 : 0.044) * k * k * (1.6 - 0.6 * k); };
export const deckAt = (x, z) => TOP + kick(z) + 0.009 * (x / W) ** 2;

let made = null;
function build() {
  const P = new Parts(), Z = Array.from({ length: 65 }, (_, i) => -L * Math.cos((i / 64) * Math.PI)), U = Array.from({ length: 13 }, (_, i) => -1 + i / 6);
  const face = (dy, k = 1) => Z.map((z) => U.map((u) => { const x = u * wide(z) * k; return [x, deckAt(x, z) + dy, z * (k < 1 ? 0.994 : 1)]; }));
  P.add('deck', 'rubber', skin(face(0, 0.985), { face: [0, 1, 0] }), tape).add('deck', 'trim', skin(face(-0.0012), { face: [0, 1, 0] }), wood);
  P.add('deck', 'paint', skin(face(-PLY), { face: [0, -1, 0] }));
  // its edge: the plies, one of them dyed
  P.both((s) => { for (const [a, b, c] of [[0, 0.36, wood], [0.36, 0.52, hot], [0.52, 0.76, wood], [0.76, 1, 0xb98448]]) P.add('deck', 'trim', skin(Z.map((z) => { const x = s * wide(z); return [a, b].map((t) => [x, deckAt(x, z) - 0.0012 - (PLY - 0.0012) * t, z]); }), { face: [s, 0, 0] }), c); });
  // the underside's picture: a burst of bars and a disc
  const under = (x, z, d = 0.0008) => [x, deckAt(x, z) - PLY - d, z];
  for (const [c, x0, x1, z0, z1, lean] of [[cream, -0.07, -0.03, -0.14, 0.14, 0.05], [ink, -0.02, 0.005, -0.13, 0.13, 0.05], [hot, 0.015, 0.06, -0.14, 0.14, 0.05]]) P.add('deck', 'trim', skin(Array.from({ length: 9 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / 8, o = (i / 8 - 0.5) * lean; return [x0 + o, (x0 + x1) / 2 + o, x1 + o].map((x) => under(x, z)); }), { face: [0, -1, 0] }), c);
  for (const s of [-1, 1]) P.add('deck', 'trim', new THREE.CircleGeometry(0.036, 28).rotateX(Math.PI / 2), s < 0 ? cream : ink, { at: [0, deckAt(0, s * 0.33) - PLY - 0.004, s * 0.33], turn: [-s * 0.32, 0, 0] });
  for (const s of [-1, 1]) for (const x of [-0.0205, 0.0205]) for (const z of [-0.027, 0.027]) P.add('deck', 'chrome', new THREE.CylinderGeometry(0.0042, 0.0042, 0.0016, 10), s < 0 && x < 0 && z < 0 ? hot : steel, { at: [x, TOP + 0.0006, s * AXLE + z] });
  // a lamp under the nose and one under the tail
  for (const s of [-1, 1]) {
    const z = s * 0.335, y = deckAt(0, z) - PLY - 0.011;
    P.add('deck', 'rubber', box(0.05, 0.018, 0.022), ink, { at: [0, y, z] }).add('deck', s < 0 ? 'head' : 'brake', box(0.042, 0.011, 0.004), s < 0 ? 0xfff4d8 : 0xb01018, { at: [0, y, z + s * 0.012] });
  }
  // a truck, and a wheel, round their own middles
  const under0 = TOP - PLY - WHEEL;
  P.add('truck', 'rubber', box(0.056, 0.005, 0.084), ink, { at: [0, under0 - 0.003, 0] }).add('truck', 'chrome', box(0.054, 0.007, 0.08), steel, { at: [0, under0 - 0.009, 0] })
    .add('truck', 'chrome', tube([[0, under0 - 0.012, 0.022], [0, 0.03, 0.012], [0, 0.004, 0]], [0.013, 0.01], { sides: 12 }), steel).add('truck', 'trim', turned([[0, -0.007], [0.0125, -0.007], [0.0145, 0], [0.0125, 0.007], [0, 0.007]], 18), hot, { at: [0, 0.034, -0.012], turn: [-0.5, 0, 0] })
    .add('truck', 'chrome', tube([[-0.07, 0, 0], [0, 0.006, 0], [0.07, 0, 0]], 0.0105, { sides: 12 }), steel).add('truck', 'chrome', tube([[-0.104, 0, 0], [0.104, 0, 0]], 0.004, { sides: 8 }), 0x8d939b);
  P.both((s) => P.add('truck', 'chrome', new THREE.CylinderGeometry(0.0072, 0.0072, 0.006, 6), 0x8d939b, { at: [s * 0.103, 0, 0], turn: [0, 0, Math.PI / 2] }));
  P.add('wheel', 'rubber', turned([[0.011, -0.0165], [0.022, -0.0165], [WHEEL, -0.0115], [WHEEL, 0.0115], [0.022, 0.0165], [0.011, 0.0165]], 28), cream, { turn: [0, 0, Math.PI / 2] }).add('wheel', 'trim', turned([[0.0045, -0.0145], [0.0115, -0.0145], [0.0115, 0.0145], [0.0045, 0.0145]], 18), hot, { turn: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; P.both((s) => P.add('wheel', 'trim', box(0.0012, 0.006, 0.003), ink, { at: [s * 0.0166, Math.cos(a) * 0.0175, Math.sin(a) * 0.0175], turn: [a, 0, 0] })); }
  return P.merged();
}

export function skateboard(spec, mats) {
  made ||= build();
  const root = new THREE.Group(), paint = mats('paint', spec.color), lights = {}, surf = (s) => (s === 'paint' ? paint : s === 'head' || s === 'brake' ? (lights[s] ||= mats(s)) : mats(s)), of = (n) => pieces({ [n]: made[n] }, surf)[n];
  // (the deck leans about the line between its axles; the trucks turn under it, and all four wheels stay on the ground)
  const deck = of('deck'), tilt = new THREE.Group(), wheels = [], trucks = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(0, WHEEL, s * AXLE); g.add(of('truck')); for (const k of [-1, 1]) { const w = of('wheel'); w.position.x = k * 0.0825; g.add(w); wheels.push(w); } root.add(g); return g; });
  tilt.position.y = WHEEL; deck.position.y = -WHEEL; tilt.add(deck); root.add(tilt);
  const rig = { body: new THREE.Group(), wheels: [], rotors: [], lights, paint, anchors: { head: [new THREE.Vector3(0, 0.105, -0.35)], brake: [new THREE.Vector3(0, 0.105, 0.35)] }, spin: 0, deck, wheelie: 0,
    animate(car, dt) {
      const v = car.show || car.grind ? 0 : car.speed, lean = THREE.MathUtils.clamp(car.steer || 0, -0.5, 0.5);
      for (const w of wheels) w.rotation.x -= (v / WHEEL) * dt;
      root.rotation.x = car.trick?.nose || 0; root.rotation.z = -(car.roll || 0); // (it is whoever stands on it that leans over, not the wheels)
      tilt.rotation.z += (-lean * 0.42 - tilt.rotation.z) * Math.min(1, dt * 9); trucks.forEach((t, i) => { t.rotation.y = (i ? 1 : -1) * lean * 0.35; });
    } };
  root.userData.size = new THREE.Vector3(0.22, 0.16, L * 2); root.userData.rig = rig;
  return root;
}
