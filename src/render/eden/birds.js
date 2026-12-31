import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Flock } from '../../sim/birdMind.js';
import { lean } from '../lean.js';
import { plantGeo } from './wilds.js';
import { Y, at, C, ground, pathness, polar, RAILS, slopeAt, wet } from './grounds.js';

// THE GARDEN'S SMALL BIRDS, round as a dumpling with a bright black eye: the snow tit, all white with a long tail; the mejiro, green, a white
// ring about its eye, who lives among cherry blossom; the blue flycatcher; and the robin with its orange face. One shape in one draw for
// all of them, coloured by kind; its wings, tail, head, beak and legs are moved in the shader. What they do: sim/birdMind.js.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// colours: 0 back, 1 belly, 2 cap, 3 cheek, 4 wing, 5 its edge, 6 beak, 7 leg, 8 tail, 9 ring round the eye, 10 breast
const KINDS = [
  ['#d9d6e2', '#ffffff', '#ffffff', '#ffffff', '#4a4458', '#f4f0f6', '#2a2630', '#3a3038', '#3a3546', '#ffffff', '#ffffff'],
  ['#86a83c', '#f2ecd2', '#93b83e', '#a8c64c', '#6b8c34', '#cfe07a', '#3a3a40', '#5a5a62', '#6b8c34', '#ffffff', '#e6dc6a'],
  ['#2f63d8', '#ffffff', '#3f86f0', '#2a55bd', '#2347a8', '#7fb6ff', '#20222e', '#33303c', '#2450bd', '#3f86f0', '#5b9bf2'],
  ['#8a6236', '#fff3e2', '#e8702a', '#ff8a3c', '#6f4c2c', '#c79a62', '#3a2a24', '#8a5a44', '#a8562a', '#ff8a3c', '#ff8a3c'],
];
const PART = { body: 0, head: 1, wingL: 2, wingR: 3, tail: 4, legs: 5, shutL: 6, shutR: 7, beakU: 8, beakD: 9, eye: 10 };
// one piece: geo, which part it is, and its colour at a point → [colour, other colour, how much of the other]
function piece(geo, part, ink) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); const p = g.attributes.position, n = p.count, a = new Float32Array(n * 4), q = V(); for (let i = 0; i < n; i++) { q.fromBufferAttribute(p, i); const c = typeof ink === 'function' ? ink(q) : [ink, ink, 0]; a.set([part, c[0], c[1], c[2]], i * 4); } g.setAttribute('aB', new THREE.BufferAttribute(a, 4)); return g;
}
function shape() {
  const small = lean(), W = small ? 14 : 26, H = small ? 10 : 18, L = [], ball = (r, x, y, z, s = [1, 1, 1], w = W, h = H) => new THREE.SphereGeometry(r, w, h).scale(...s).translate(x, y, z);
  // the body: an egg, its breast full and its back running out to the tail
  { const g = new THREE.SphereGeometry(1, W, H), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const back = Math.max(0, -z), w = 1 - 0.62 * back ** 1.8; x *= 0.3 * w; y = y * 0.31 * w + 0.07 * back; z = z * (z < 0 ? 0.47 : 0.33); const c = 0.9, s = 0.42; p.setXYZ(i, x, 0.47 + y * c + z * s, z * c - y * s * 0.7); } g.computeVertexNormals(); L.push(piece(g, PART.body, (q) => { const under = sm(0.56, 0.4, q.y + Math.max(0, -q.z) * 0.1 - q.z * 0.45); return q.z > 0.05 && q.y > 0.4 ? [0, 10, Math.max(under, sm(0.06, 0.2, q.z))] : [0, 1, under]; })); L.push(piece(ball(0.2, 0, 0.37, 0.1, [1.15, 0.95, 1.1], small ? 10 : 16, small ? 7 : 10), PART.body, 1)); }
  // the head, big as a child draws it
  L.push(piece(ball(0.262, 0, 0.83, 0.17, [1.02, 0.95, 1]), PART.head, (q) => { const cheek = sm(0.87, 0.8, q.y) * sm(0.1, 0.22, q.z); return q.z < 0.08 ? [2, 0, sm(0.1, 0.0, q.z)] : [2, 3, cheek]; }));
  for (const s of [-1, 1]) { const e = V(s * 0.176, 0.846, 0.335), o = e.clone().sub(V(0, 0.83, 0.17)).normalize(), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), o);
    L.push(piece(new THREE.SphereGeometry(0.074, 14, 8).scale(1, 1, 0.34).applyQuaternion(turn).translate(e.x * 0.985, e.y, e.z * 0.985), PART.head, 9)); L.push(piece(new THREE.SphereGeometry(0.047, 14, 10).scale(1, 1.08, 0.55).applyQuaternion(turn).translate(e.x + o.x * 0.006, e.y, e.z + o.z * 0.006), PART.eye, 0));
    L.push(piece(new THREE.SphereGeometry(0.0145, 8, 6).translate(e.x + o.x * 0.03 - s * 0.006, e.y + 0.02, e.z + o.z * 0.03 + 0.004), PART.eye, 1)); L.push(piece(new THREE.SphereGeometry(0.007, 6, 4).translate(e.x + o.x * 0.031 + s * 0.01, e.y - 0.018, e.z + o.z * 0.028), PART.eye, 1)); }
  for (const s of [-1, 1]) { const o = V(s * 0.66, -0.16, 0.73).normalize(); L.push(piece(new THREE.SphereGeometry(0.044, 12, 6).scale(1.15, 0.8, 0.16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), o)).translate(o.x * 0.262, 0.83 + o.y * 0.25, 0.17 + o.z * 0.259), PART.eye, 2)); } // (a blush)
  for (const [part, y, k] of [[PART.beakU, 0.806, 1], [PART.beakD, 0.792, -1]]) { const g = new THREE.ConeGeometry(0.044, 0.155, small ? 6 : 10, 3).rotateX(Math.PI / 2).scale(0.92, 0.5, 1).translate(0, 0, 0.0775); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) * k < 0) p.setY(i, 0); else if (k > 0) p.setY(i, p.getY(i) - 0.012 * (p.getZ(i) / 0.155) ** 2); L.push(piece(g.translate(0, y, 0.408), part, 6)); }
  // a feather: a long leaf, a little hollow. (w: half its width)
  const feather = (l, w, n = small ? 3 : 5) => { const P = [], I = []; for (let i = 0; i <= n; i++) { const t = i / n, b = w * Math.min(1, t * 5 + 0.45) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2)); for (const s of [-1, 0, 1]) P.push(s * b, s ? 0 : w * 0.16, -l * t); if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  for (const s of [-1, 1]) {
    // the open wing: nine long flight feathers spread like fingers, seven behind the arm, and two rows of small ones over their roots
    const root = V(s * 0.2, 0.62, 0.1), part = s < 0 ? PART.wingL : PART.wingR, put = (g, x, z, a, y) => piece(g.rotateY(s * a).translate(root.x + s * x, root.y + y, root.z + z), part, (q) => { const u = Math.hypot(q.x - root.x, q.z - root.z); return [4, 5, 0.75 * sm(0.55, 0.98, u)]; });
    const P = 9, S = 7; for (let i = 0; i < P; i++) { const t = i / (P - 1); L.push(put(feather(0.5 + 0.1 * Math.sin(t * 2.6) , 0.052), 0.36 + 0.13 * t, 0.075 - 0.02 * t, -0.18 - 1.15 * t ** 0.9, 0.002 * i)); } for (let i = 0; i < S; i++) { const t = i / S; L.push(put(feather(0.38 + 0.05 * t, 0.055), 0.02 + 0.35 * t, 0.06 + 0.02 * t, 0.1 - 0.26 * t, 0.002 * i)); }
    for (const [n, l, y, w] of [[7, 0.22, 0.014, 0.05], [6, 0.13, 0.024, 0.046]]) for (let i = 0; i < n; i++) { const t = i / (n - 1); L.push(piece(feather(l, w, 3).rotateY(s * (0.1 - 0.75 * t * t)).translate(root.x + s * (0.01 + 0.46 * t), root.y + y, root.z + 0.085 - 0.01 * t), part, [0, 4][l > 0.2 ? 1 : 0])); }
    L.push(piece(new THREE.CapsuleGeometry(0.026, 0.42, 3, 8).rotateZ(Math.PI / 2).translate(root.x + s * 0.24, root.y + 0.004, root.z + 0.085), part, 0));
    // and shut: laid along the side in three tiers, the long ones crossing over the tail
    const shut = s < 0 ? PART.shutL : PART.shutR, lay = (l, w, x, y, z, up, ink) => { const g = feather(l, w, 5); g.rotateZ(-s * 1.12).rotateX(up).rotateY(s * 0.36).translate(s * x, y, z); return piece(g, shut, ink); };
    for (let i = 0; i < 6; i++) L.push(lay(0.62 - i * 0.055, 0.045, 0.262 + i * 0.006, 0.47 + i * 0.03, 0.05, -0.34 + i * 0.015, (q) => [4, 5, 0.6 * sm(-0.1, -0.5, q.z)])); for (let i = 0; i < 5; i++) L.push(lay(0.3 - i * 0.012, 0.06, 0.29 + 0.004 * i, 0.45 + i * 0.045, 0.1, -0.36, (q) => [4, 5, 0.85 * sm(-0.1, -0.17, q.z)])); for (let i = 0; i < 4; i++) L.push(lay(0.19, 0.06, 0.298, 0.48 + i * 0.045, 0.15, -0.36, 0));
  }
  for (let i = 0; i < 7; i++) { const k = i - 3; L.push(piece(feather(0.5 - Math.abs(k) * 0.03, 0.036).translate(k * 0.014, 0.40 + 0.006 * (3 - Math.abs(k)), -0.33), PART.tail, (q) => [8, 5, Math.abs(k) === 3 ? 0.7 : 0])); }
  for (const s of [-1, 1]) { L.push(piece(new THREE.CylinderGeometry(0.013, 0.012, 0.25, 6).translate(s * 0.085, 0.13, 0.03), PART.legs, 7)); for (const a of [-0.45, 0, 0.45, Math.PI]) L.push(piece(new THREE.CapsuleGeometry(0.0105, a > 2 ? 0.06 : 0.09, 2, 5).rotateX(Math.PI / 2).translate(0, 0.011, a > 2 ? 0.035 : 0.05).rotateY(a).translate(s * 0.085, 0, 0.03), PART.legs, 7)); }
  return mergeGeometries(L.map((g) => g.index ? g.toNonIndexed() : g));
}
const MOVE = `
  attribute vec4 aB; attribute vec4 iA, iB, iC; uniform vec3 uK[${KINDS.length * 11}]; varying vec3 vInk; varying float vEye; varying vec3 vAt;
  mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); } mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); } mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
  // iA: beat, how open the wings, the tail's spread, legs; iB: head round, head up, beak, kind; iC: tail up, puffed up
  void bird(inout vec3 p, inout vec3 n){ int k = int(aB.x + 0.5); float air = 1.0 - iA.w; // (in the air it lies along its way: the head sinks forward, wings and tail stay level)
    if (k == 1 || k > 7) p += vec3(0.0, -0.11, 0.03) * air;
    if (k == 0) { vec3 c = vec3(0.0, 0.47, 0.0); p = c + (p - c) * (1.0 + iC.y * 0.13); }
    else if (k == 1 || k > 7) { if (k == 8 || k == 9) { vec3 c = vec3(0.0, 0.8, 0.40); mat3 m = rx(k == 8 ? -0.16 * iB.z : 0.42 * iB.z); p = c + m * (p - c); n = m * n; } vec3 c = vec3(0.0, 0.7, 0.1); mat3 m = ry(iB.x) * rx(-iB.y); p = c + m * (p - c); n = m * n; }
    else if (k == 2 || k == 3) { float s = k == 2 ? -1.0 : 1.0, o = smoothstep(0.1, 0.75, iA.y); vec3 c = vec3(s * 0.2, 0.62, 0.1); vec3 q = p - c; float u = abs(q.x); q.x *= mix(0.25, 1.0, o); q.z *= mix(0.5, 1.0, o); mat3 m = rx(-0.5 * air) * rz(s * (iA.x * 1.0 + iA.x * 0.55 * smoothstep(0.25, 0.75, u))) * ry(s * 0.9 * (1.0 - o)); q = m * q; n = m * n; p = iA.y < 0.1 ? c : c + q; }
    else if (k == 4) { vec3 c = vec3(0.0, 0.42, -0.3), q = p - c; q.x += q.z * -sign(q.x) * smoothstep(0.006, 0.03, abs(q.x)) * abs(q.x) * iA.z * 11.0; mat3 m = rx(-0.3 + iC.x - 0.42 * air); p = c + m * q; n = m * n; }
    else if (k == 5) { p.y = mix(0.3, p.y, iA.w); p.z = mix(-0.16 + p.z * 0.3, p.z, iA.w); p.x *= mix(0.6, 1.0, iA.w); }
    else if (k == 6 || k == 7) { if (iA.y > 0.35) p = vec3(0.0, 0.5, 0.0); else p.x *= 1.0 + iC.y * 0.08; } }
  void ink(){ int b = int(iB.w + 0.5) * 11; vEye = aB.x > 9.5 ? 1.0 : 0.0; vInk = vEye > 0.5 ? (aB.y > 1.5 ? vec3(1.0, 0.34, 0.36) : aB.y > 0.5 ? vec3(1.0) : vec3(0.006, 0.005, 0.012)) : mix(uK[b + int(aB.y + 0.5)], uK[b + int(aB.z + 0.5)], aB.w); vAt = position; }`;
const patch = (U, paint) => (sh) => {
  Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${MOVE}`);
  if (!paint) { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, nn = vec3(0.0, 1.0, 0.0); bird(transformed, nn); ink();'); return; }
  sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, pp = position; bird(pp, objectNormal); ink();').replace('#include <begin_vertex>', 'vec3 transformed = pp;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk, vAt; varying float vEye;')
    // (down, in soft rows; the eye wet)
    .replace('#include <color_fragment>', '#include <color_fragment>\n float row = fract(vAt.y * 17.0 + 0.32 * abs(sin(vAt.x * 26.0 + vAt.z * 20.0))); diffuseColor.rgb = vInk * (vEye > 0.5 ? 1.0 : 0.93 + 0.1 * row);')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vEye > 0.5 ? 0.12 : 0.82;')
    .replace('#include <opaque_fragment>', 'if (vEye < 0.5) { float rim = pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 3.0); outgoingLight += vInk * (0.16 + 0.55 * rim); } else outgoingLight += vInk * 0.8;\n#include <opaque_fragment>');
};

// (the barest places on a tree's limbs: where fewest leaves are)
function boughs(k, wood, small, R) {
  const P = wood.attributes.position, Q = wood.attributes.normal, F = plantGeo(k).attributes.position, L = [], v = V(), step = small ? 9 : 4;
  for (let i = 0; i < 4000 && L.length < (small ? 40 : 110); i++) { const j = Math.floor(R() * P.count); if (Q.getY(j) < 0.86) continue; v.fromBufferAttribute(P, j); if (v.y < 1.2 || v.y > 4.6 || Math.hypot(v.x, v.z) < 0.45) continue; let n = 0; for (let f = 0; f < F.count; f += step) { const x = F.getX(f) - v.x, y = F.getY(f) - v.y - 0.1, z = F.getZ(f) - v.z; if (x * x + y * y + z * z < 0.16) n++; } L.push({ v: v.clone(), n: n * step + v.y * 4 }); }
  const out = []; for (const q of L.sort((a, b) => a.n - b.n)) { if (out.every((o) => o.distanceTo(q.v) > 0.5)) out.push(q.v); if (out.length >= 5) break; } return out;
}
// where they can sit: on boughs (found on the trees' own wood), on the rails, and on open ground. solid: no wall there
function perches(S, small) {
  const L = [], far = (p, k) => L.every((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > k), v = V(), M = new THREE.Matrix4(); let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  S.traverse((m) => { if (!m.isInstancedMesh || !/^garden-(cloud|lime|teal|amber|rose|bloomtree)-wood$/.test(m.name)) return; const best = boughs(m.name.split('-')[1], m.geometry, small, R);
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); for (const q of best) { v.copy(q).applyMatrix4(M); if (far(v, 0.45)) L.push({ x: v.x, y: v.y - 0.004, z: v.z, on: 'bough' }); } } });
  for (const { pts } of RAILS) for (let i = 2; i < pts.length - 1; i += 5) { const [x, y, z] = pts[i], [u, , w] = pts[i + 1], p = { x: (x + u) / 2, y: (y + pts[i + 1][1]) / 2 + 1.036, z: (z + w) / 2, on: 'rail' }; if (Math.abs(y - pts[i + 1][1]) < 0.02) L.push(p); }
  for (let k = 0, got = 0; k < 900 && got < (small ? 24 : 46); k++) { const [x, z] = at(11.5 + R() * 11, R() * 360), [r] = polar(x, z); if (wet(x, z).d > -0.7 || ground(x, z) > -3.4 || r > 23) continue; if (pathness(x, z) < 0.55) continue; /* (on the path, where the grass does not hide it) */ const y = slopeAt(x, z, Y.floor); if (y == null || y > Y.floor + 0.3 || !far({ x, y, z }, 0.9)) continue; L.push({ x, y, z, on: 'ground' }); got++; }
  return L;
}

export const SIZE = 0.2;
export function buildBirds(S) {
  const small = lean(), n = small ? 9 : 20, flock = new Flock(perches(S, small), n, { middle: C, floor: (x, z, y) => (wet(x, z).d > -0.4 ? null : slopeAt(x, z, y)), kinds: KINDS.length }), c = new THREE.Color(), U = { uK: { value: KINDS.flatMap((k) => k.map((h) => { c.set(h); return V(c.r, c.g, c.b); })) } };
  const g = shape(), mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), A = ['iA', 'iB', 'iC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); mat.onBeforeCompile = patch(U, true); mat.customProgramCacheKey = () => 'eden-bird';
  const m = new THREE.InstancedMesh(g, mat, n), deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); deep.onBeforeCompile = patch(U, false); deep.customProgramCacheKey = () => 'eden-bird-deep'; m.customDepthMaterial = deep; m.name = 'garden-birds'; m.castShadow = false; /* (specks, and as dear as the birds) */ m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.add(m);
  const X = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = V(), k = V(), up = V(), step = (dt, folk) => {
    flock.step(dt, folk); flock.birds.forEach((b, i) => { const s = SIZE * (1 + ((i * 37) % 10) * 0.012); e.set(-b.pitch, b.yaw, b.roll); q.setFromEuler(e); up.set(0, 0.45 * s, 0); p.set(b.x, b.y + (b.lift || 0) + up.y, b.z).sub(up.applyQuaternion(q)); if (b.act !== 'fly') p.set(b.x, b.y + (b.lift || 0), b.z); m.setMatrixAt(i, X.compose(p, q, k.setScalar(s))); A[0].setXYZW(i, b.flap, b.spread, b.fan, b.legs); A[1].setXYZW(i, b.hy, b.hp, b.beak, b.kind); A[2].setXYZW(i, b.tail, b.puff, 0, 0); });
    m.instanceMatrix.needsUpdate = true; for (const a of A) a.needsUpdate = true; return flock.news; };
  step(0.01, []); return { step, flock, mesh: m };
}
