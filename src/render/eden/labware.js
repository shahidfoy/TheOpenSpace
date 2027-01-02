import * as THREE from 'three';
import { armour, decorMats, extrude, hoop, line, seg, turned } from './decor.js';

// LABWARE: test tubes in their racks, flasks, beakers, a still with its coil, a centrifuge, microscopes. Everything goes
// into the room's Batch (decor.js), standing on y = 0 of the corner it's given; glass is one mesh for the whole lab and so
// are the liquids, whatever their colours. Made a little larger than life: you see them from three metres off.
//
// bubbles: [x, y0, y1, z, r] in the batch's own space, collected for Bubbles below.

export const TINTS = ['#4ff0ff', '#ff8fc4', '#ff7a4a', '#8a5cff', '#6be070', '#ffd45a', '#5a8cff', '#ff4f6e'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const made = {}, once = (k, f) => (made[k] ||= f());

export function testTube(B, x, y, z, color, fill = 0.6, k = 1) {
  const D = decorMats(), r = 0.026 * k, h = 0.27 * k;
  B.add(D.clear, once('tube', () => turned([[0, 0], [0.5, 0.06], [0.86, 0.2], [1, 0.42], [1, 9.4], [1.22, 9.5], [1.2, 9.7]], 12)), x, y, z, { sx: r, sz: r, sy: h / 9.7 });
  B.add(D.liquid, once('fill', () => turned([[0, 0], [0.5, 0.06], [0.86, 0.2], [1, 0.42], [1, 9.4], [0, 9.4]], 10)), x, y + 0.004, z, { sx: r * 0.84, sz: r * 0.84, sy: (h / 9.7) * fill, color });
}
// a large tube with coloured layers in it, from the bottom up, and a rack of them (the sorting bench)
export function layered(B, x, z, ry, tubes, y = 0) {
  const D = decorMats(), R = B.at(x, y, z, ry), w = tubes.length * 0.15 + 0.06, r = 0.05;
  R.add(D.ivory, new THREE.BoxGeometry(w, 0.03, 0.17), 0, 0.015, 0).add(D.ivory, new THREE.BoxGeometry(w, 0.014, 0.15), 0, 0.2, 0); for (const s of [-1, 1]) R.add(D.gold, new THREE.BoxGeometry(0.016, 0.21, 0.15), s * (w / 2), 0.105, 0);
  tubes.forEach((cs, i) => {
    const u = (i - (tubes.length - 1) / 2) * 0.15;
    R.add(D.clear, once('big', () => turned([[0, 0], [0.5, 0.06], [0.86, 0.3], [1, 0.8], [1, 8.4], [1.18, 8.5], [1.16, 8.7]], 18)), u, 0.03, 0, { s: r });
    cs.forEach((color, j) => R.add(D.liquid, once('layer', () => new THREE.CylinderGeometry(0.86, 0.86, 1.72, 16)), u, 0.03 + r * (1.2 + j * 1.74), 0, { s: r, color }));
  });
}
// a rack of n × rows tubes
export function tubeRack(B, x, z, ry, n = 7, rows = 2, sd = 1, y = 0) {
  const D = decorMats(), R = B.at(x, y, z, ry), w = n * 0.085 + 0.05, d = rows * 0.09 + 0.03;
  for (const h of [0.02, 0.17]) R.add(D.ivory, new THREE.BoxGeometry(w, 0.016, d), 0, h, 0);
  for (const s of [-1, 1]) R.add(D.gold, extrude(new THREE.Shape([[-d / 2, 0], [d / 2, 0], [d / 2, 0.18], [d * 0.2, 0.24], [-d * 0.2, 0.24], [-d / 2, 0.18]].map(([a, b]) => new THREE.Vector2(a, b))), 0.02, 0.004), s * (w / 2), 0, 0, { ry: Math.PI / 2 });
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const q = (i * 7 + j * 3 + sd * 5) % 11; if (q !== 4) testTube(R, -w / 2 + 0.07 + i * 0.085, 0.03, (j - (rows - 1) / 2) * 0.09, TINTS[(i + j * 2 + sd) % TINTS.length], 0.35 + ((q * 13) % 10) * 0.05); }
}
const SHAPES = {
  // outline [r, y], how high the liquid may stand, neck radius
  conical: [[[0, 0], [0.12, 0.004], [0.125, 0.03], [0.045, 0.2], [0.038, 0.27], [0.05, 0.285]], 0.15],
  round: [[[0, 0.01], [0.06, 0.022], [0.105, 0.065], [0.115, 0.115], [0.095, 0.17], [0.04, 0.215], [0.034, 0.32], [0.045, 0.333]], 0.15],
  beaker: [[[0, 0], [0.085, 0.004], [0.09, 0.02], [0.09, 0.21], [0.1, 0.225]], 0.17],
  cylinder: [[[0, 0], [0.036, 0.004], [0.037, 0.4], [0.046, 0.41]], 0.33],
  bottle: [[[0, 0], [0.066, 0.004], [0.07, 0.02], [0.07, 0.17], [0.03, 0.22], [0.03, 0.27]], 0.16],
};
// what's under a height in an outline, closed over at the top
function under(P, h) {
  const out = [];
  for (let i = 0; i < P.length; i++) { const [r, y] = P[i]; if (y <= h) { out.push([r * 0.93, y + 0.004]); continue; } const [r0, y0] = P[i - 1], k = (h - y0) / (y - y0); out.push([(r0 + (r - r0) * k) * 0.93, h], [0, h]); return out; }
  return [...out, [0, h]];
}
export function vessel(B, kind, x, y, z, color, { k = 1, fill = 0.8, bubbles = null } = {}) {
  const D = decorMats(), [P, top] = SHAPES[kind], f = Math.round(fill * 5) / 5;
  B.add(D.clear, once(kind, () => turned(P, 18)), x, y, z, { s: k });
  if (color && f) B.add(D.liquid, once(kind + f, () => turned(under(P, top * f), 16)), x, y, z, { s: k, color });
  if (kind === 'bottle') B.add(D.gold, once('cap', () => turned([[0.036, 0.255], [0.036, 0.3], [0, 0.305]], 12)), x, y, z, { s: k });
  if (kind === 'cylinder') B.add(D.ivory, once('foot', () => turned([[0.075, 0], [0.07, 0.014], [0, 0.016]], 14)), x, y, z, { s: k });
  bubbles?.push([B, x, y + 0.02 * k, y + top * f * k, z, 0.05 * k]);
}
// a stand: a heavy foot, a rod, a clamp's ring at height h
export function stand(B, x, z, h, ry = 0, y = 0) {
  const D = decorMats(), S = B.at(x, y, z, ry);
  S.add(D.gun, new THREE.BoxGeometry(0.24, 0.025, 0.16), 0, 0.0125, 0).add(D.gold, new THREE.CylinderGeometry(0.009, 0.009, 0.75, 6), 0, 0.38, -0.05).add(D.gun, new THREE.BoxGeometry(0.03, 0.03, 0.03), 0, h, -0.05).add(D.gold, hoop(0.075, 0.007, 24), 0, h, 0.065).add(D.gun, new THREE.CylinderGeometry(0.006, 0.006, 0.05, 5), 0, h, -0.02, { rx: Math.PI / 2 });
  return S;
}
export function burner(B, x, y, z) {
  const D = decorMats();
  B.add(D.gun, turned([[0.06, 0], [0.055, 0.015], [0.016, 0.03], [0.014, 0.11], [0.018, 0.115]], 14), x, y, z).add(D.cyan, new THREE.ConeGeometry(0.014, 0.08, 8), x, y + 0.155, z);
}
// THE STILL: a boiling flask over a flame, its vapour through a glass coil in a jacket, dripping into a receiver
export function still(B, x, z, ry, bubbles, y = 0) {
  const D = decorMats(), S = B.at(x, y, z, ry);
  stand(S, -0.42, 0, 0.27); burner(S, -0.42, 0, 0.065); vessel(S, 'round', -0.42, 0.2, 0.065, '#ff7a4a', { k: 1.1, fill: 1, bubbles });
  stand(S, 0.12, 0, 0.62); stand(S, 0.5, -0.02, 0.2);
  S.add(D.clear, line([V(-0.42, 0.56, 0.065), V(-0.42, 0.72, 0.065), V(-0.3, 0.77, 0.065), V(-0.1, 0.74, 0.065), V(0.0, 0.72, 0.065)], 0.017, false, 10));
  S.add(D.clear, new THREE.CylinderGeometry(0.075, 0.075, 0.42, seg(20), 1, true), 0.18, 0.62, 0.065, { rz: 1.12 });
  const coil = []; for (let i = 0; i <= 90; i++) { const a = i * 0.5, u = i / 90; coil.push(V(Math.cos(a) * 0.045, (u - 0.5) * 0.44, Math.sin(a) * 0.045)); }
  S.add(D.liquid, once('coil', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), seg(170), 0.0085, 5)), 0.18, 0.62, 0.065, { rz: 1.12, color: '#ff9fd0' });
  S.add(D.clear, line([V(0.36, 0.53, 0.065), V(0.45, 0.49, 0.065), V(0.5, 0.42, 0.065), V(0.5, 0.3, 0.065)], 0.014, false, 8));
  vessel(S, 'conical', 0.5, 0, 0.065, '#ff8fc4', { k: 1.05, fill: 0.6 });
}
export function microscope(B, x, z, ry, y = 0, k = 1.35) {
  const D = decorMats(), M = B.at(x, y, z, ry, k), arm = new THREE.Shape();
  arm.moveTo(-0.13, 0.03); arm.quadraticCurveTo(-0.17, 0.26, -0.02, 0.36); arm.lineTo(0.03, 0.31); arm.quadraticCurveTo(-0.09, 0.24, -0.06, 0.03); arm.lineTo(-0.13, 0.03);
  M.add(D.ivory, once('scopeArm', () => extrude(arm, 0.06, 0.012)), 0, 0, 0, { ry: -Math.PI / 2 }).add(D.gun, once('scopeFoot', () => extrude(new THREE.Shape([[-0.09, -0.14], [0.09, -0.14], [0.07, 0.12], [0.03, 0.16], [-0.03, 0.16], [-0.07, 0.12]].map(([a, b]) => new THREE.Vector2(a, b))), 0.035, 0.01)), 0, 0.02, 0, { rx: Math.PI / 2 });
  M.add(D.dark, new THREE.BoxGeometry(0.14, 0.012, 0.13), 0, 0.14, 0.045).add(D.warm, new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), 0, 0.055, 0.05);
  M.add(D.gun, new THREE.CylinderGeometry(0.03, 0.036, 0.05, 14), 0, 0.27, 0.05); for (const a of [-0.5, 0.5]) M.add(D.gold, new THREE.CylinderGeometry(0.011, 0.007, 0.07, 8), Math.sin(a) * 0.022, 0.22, 0.05, { rz: a });
  M.add(D.ivory, new THREE.CylinderGeometry(0.03, 0.03, 0.17, 14), 0, 0.36, 0.0, { rx: -0.6 }); for (const s of [-1, 1]) M.add(D.dark, new THREE.CylinderGeometry(0.014, 0.016, 0.09, 10), s * 0.026, 0.45, -0.065, { rx: -0.6 });
  for (const s of [-1, 1]) M.add(D.gold, new THREE.CylinderGeometry(0.022, 0.022, 0.018, 14), s * 0.045, 0.12, -0.08, { rz: Math.PI / 2 });
}
// a centrifuge: its body goes into the batch, its rotor is handed back to be turned
export function centrifuge(B, S, at, k = 1) {
  const D = decorMats(), [x, y, z] = at;
  B.add(D.ivory, armour([[0.3, 0], [0.34, 0.05], [0.31, 0.24], [0.24, 0.31]], 5, { gap: 0.05 }), x, y, z, { s: k }).add(D.dark, turned([[0.28, 0], [0.29, 0.22], [0.23, 0.3], [0.21, 0.24], [0, 0.22]], 24), x, y, z, { s: k }).add(D.gold, hoop(0.235, 0.012, 40), x, y + 0.312 * k, z, { s: k }).add(D.clear, turned([[0.23, 0.31], [0.17, 0.39], [0.07, 0.43], [0, 0.435]], 24), x, y, z, { s: k });
  const g = new THREE.Group(); g.position.set(x, y + 0.27 * k, z); g.scale.setScalar(k);
  const R = new B.constructor();
  R.add(D.gun, turned([[0.05, -0.03], [0.05, 0.05], [0, 0.06]], 12));
  for (let i = 0; i < 6; i++) { const q = R.at(0, 0, 0, (i * Math.PI) / 3); q.add(D.gun, new THREE.CylinderGeometry(0.026, 0.026, 0.09, 8), 0, 0.02, 0.13, { rx: -0.6 }).add(D.liquid, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), 0, 0.065, 0.102, { rx: -0.6, color: TINTS[i] }); }
  R.flush(g); S.add(g);
  return g;
}
export function petri(B, x, y, z, color, sd = 1) {
  const D = decorMats();
  B.add(D.clear, once('petri', () => turned([[0, 0.002], [0.085, 0.002], [0.088, 0.028]], 20)), x, y, z).add(D.paint, new THREE.CylinderGeometry(0.08, 0.08, 0.008, 18), x, y + 0.007, z, { color: '#e8dcb8' });
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + sd, r = 0.018 + ((i * sd * 7) % 5) * 0.011; B.add(D.liquid, once('spot', () => new THREE.SphereGeometry(0.014, 8, 5)), x + Math.cos(a) * r, y + 0.013, z + Math.sin(a) * r, { sy: 0.45, s: 0.6 + ((i + sd) % 3) * 0.35, color }); }
}

// BUBBLES rising in whatever is boiling: one cloud of points for the lab, moved by the graphics chip
export function bubbleCloud(list, each = 12) {
  const n = list.length * each, p = new Float32Array(n * 3), a = new Float32Array(n * 3), v = new THREE.Vector3(), w = new THREE.Vector3();
  let i = 0, s = 11; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const [B, x, y0, y1, z, r] of list) for (let k = 0; k < each; k++, i++) {
    const t = R() * 6.28, q = Math.sqrt(R()) * r; v.set(x + Math.cos(t) * q, y0, z + Math.sin(t) * q).applyMatrix4(B.base); w.set(x, y1, z).applyMatrix4(B.base);
    v.toArray(p, i * 3); a.set([w.y - v.y, R(), 0.6 + R()], i * 3);
  }
  const g = new THREE.BufferGeometry(), U = { uT: { value: 0 } };
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aB', new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 aB; uniform float uT; varying float vA; void main(){ float k = fract(aB.y + uT * 0.35 * aB.z / max(0.15, aB.x) * 0.3); vec3 q = position; q.y += k * aB.x; q.x += sin(uT * 4.0 + aB.y * 40.0) * 0.006; vA = smoothstep(0.0, 0.1, k) * smoothstep(1.0, 0.9, k); vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (5.0 + aB.z * 6.0) * (0.4 + k * 0.6) * 3.0 / -mv.z; }',
    fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(0.92, 0.98, 1.0), (0.25 + smoothstep(0.55, 0.95, r) * 0.6) * vA); }',
  }));
  m.frustumCulled = false;
  return { m, U };
}
