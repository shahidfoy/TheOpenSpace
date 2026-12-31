import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

// WHAT THE MISSION'S THINGS ARE MADE OF: painted metal in flat tones with an ink line round every piece, like the street
// they stand in, and one colour of light. All pieces of a thing that move together are one mesh and one draw, its ink
// and its lights in it; everything made here shares four small shaders.
//
//   part(geo, colour, { glow, ink })   a piece: painted, or lit in the thing's own colour (glow: how brightly)
//   join([...parts])                   the pieces as one geometry, for paint(colour)
//   box(w, h, d, bevel) · post(r0, r1, h, sides)
//   glass(colour) · light(colour, r, h) · decal(colour, size)
//   kept(name, make)                   a shape made once and kept for good: the next mission has them at once
const KEPT = new Map();
export const kept = (k, make) => { let g = KEPT.get(k); if (!g) KEPT.set(k, (g = make())); return g; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const INK = 0x0b0911, DARK = 0x2b2d3d, SLATE = 0x474c63, CREAM = 0xe6ddc8, BRASS = 0xb98a45;

// a box whose every edge is cut
export function box(w, h, d, c = 0.05) {
  const P = [], x = w / 2, y = h / 2, z = d / 2; c = Math.min(c, x * 0.9, y * 0.9, z * 0.9);
  for (const i of [1, -1]) for (const j of [1, -1]) for (const k of [1, -1]) P.push(V(i * (x - c), j * (y - c), k * z), V(i * (x - c), j * y, k * (z - c)), V(i * x, j * (y - c), k * (z - c)));
  return new ConvexGeometry(P);
}
export const post = (r0, r1, h, n = 6) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0);
export const hull = (pts) => new ConvexGeometry(pts.map((p) => V(...p)));

const _c = new THREE.Color();
export function part(geo, colour, { glow = 0, ink = 0.022 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, out = glow ? 0 : ink, N = n * (out ? 2 : 1), pos = new Float32Array(N * 3), col = new Float32Array(N * 4);
  pos.set(p.array); _c.set(colour ?? 0xffffff);
  for (let i = 0; i < n; i++) col.set([_c.r, _c.g, _c.b, glow ? 1 + glow : 0], i * 4);
  if (out) {
    // the ink: the same piece again, inside out and a little larger, so that only its rim is seen
    const f = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos.slice(0, n * 3), 3)); f.computeVertexNormals();
    const nn = f.attributes.normal, at = new Map(), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
    for (let i = 0; i < n; i++) { const k = key(i); if (!at.has(k)) at.set(k, V(0, 0, 0)); at.get(k).add(V(nn.getX(i), nn.getY(i), nn.getZ(i))); }
    for (const v of at.values()) v.normalize();
    for (let t = 0; t < n; t += 3) for (let j = 0; j < 3; j++) { const i = t + j, o = n + t + (2 - j), v = at.get(key(i)); pos.set([p.getX(i) + v.x * out, p.getY(i) + v.y * out, p.getZ(i) + v.z * out], o * 3); col.set([0, 0, 0, -1], o * 4); }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('aC', new THREE.BufferAttribute(col, 4));
}
export function join(list) { const g = mergeGeometries(list.flat(9)); g.computeVertexNormals(); return g; }

const toned = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const shader = (name, uniforms, vertexShader, fragmentShader, more = {}) => Object.assign(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...more }), { name });
export const paint = (c) => shader('relic', { uC: { value: new THREE.Color(c) }, uK: { value: 1 } },
  'attribute vec4 aC; varying vec4 vC; varying vec3 vN, vW; void main(){ vC = aC; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  `uniform vec3 uC; uniform float uK; varying vec4 vC; varying vec3 vN, vW;
    void main(){
      vec3 c, n = normalize(vN); float l = dot(n, vec3(0.42, 0.8, 0.43)), f = 1.0 - abs(dot(n, normalize(cameraPosition - vW)));
      if (vC.a < -0.5) c = vec3(0.012, 0.009, 0.02);
      else if (vC.a > 0.5) c = uC * (vC.a - 1.0) * (0.12 + 0.88 * uK) * (l > 0.5 ? 1.05 : l > 0.0 ? 0.8 : 0.58);
      else { c = 0.86 * vC.rgb * (l > 0.55 ? 0.95 : l > 0.05 ? 0.62 : 0.34) * mix(vec3(0.82, 0.8, 1.1), vec3(1.0), step(0.55, l)) + uC * uK * (0.03 + 0.16 * step(0.72, f)); }
      gl_FragColor = vec4(c, 1.0); ${toned}
    }`);
// a shard you see into: its edges drawn, its rim lit (geometry: merge() of ryftModels.js)
export const glass = (c, k = 1) => shader('relic-glass', { uC: { value: new THREE.Color(c) }, uK: { value: k } },
  'attribute vec4 aB; varying vec4 vB; varying vec3 vN, vV; void main(){ vB = aB; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  `uniform vec3 uC; uniform float uK; varying vec4 vB; varying vec3 vN, vV;
    void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(dot(n, normalize(vV))), e = min(vB.x, min(vB.y, vB.z)), w = max(fwidth(e), 1e-5), l = (1.0 - smoothstep(0.6, 1.9, e / w)) * (1.0 - smoothstep(0.05, 0.2, w)), s = step(0.45, n.y * 0.6 + n.x * 0.5);
      gl_FragColor = vec4(uC * (0.35 + 0.35 * s + 0.6 * step(0.7, f) + l) * uK + vec3(0.5) * l * uK, 0.2 + 0.16 * s + 0.3 * step(0.7, f) + 0.6 * l); ${toned}
    }`, { transparent: true, depthWrite: false });
// a shaft of light over it: bright along its middle, gone at its sides and toward the top, with sparks going up
const shaft = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
export function light(c, r, h) {
  const m = new THREE.Mesh(shaft, shader('relic-light', { uC: { value: new THREE.Color(c) }, uK: { value: 1 }, uT: { value: 0 }, uH: { value: h } },
    'varying vec2 vU; varying vec3 vN, vW; void main(){ vU = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    `uniform vec3 uC; uniform float uK, uT, uH; varying vec2 vU; varying vec3 vN, vW; float h1(float x){ return fract(sin(x * 91.7) * 4375.5); }
      void main(){ vec3 v = cameraPosition - vW; float d = abs(dot(normalize(vN.xz), normalize(v.xz))), up = 1.0 - vU.y, col = floor(vU.x * 20.0), s = fract(vU.y * uH * 0.22 - uT * (0.25 + 0.3 * h1(col)) + h1(col + 3.0));
        // (to be found by from down the street; beside it, it makes way for the thing itself)
        float far = 0.22 + 0.78 * smoothstep(5.0, 16.0, length(v)), foot = smoothstep(0.0, 1.0, vU.y * uH * 0.5);
        float a = d * d * d * (0.24 * up * up + 0.08 * up) * foot + step(0.94, s) * step(0.55, h1(col + 9.0)) * up * d * 0.45 * foot;
        gl_FragColor = vec4(uC * a * uK * far * 1.5, 1.0); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide }));
  m.scale.set(r, h, r); m.renderOrder = 3; return m;
}
// a sign on the ground, r metres to its edge. kind 0: a zone, ticked like a dial, with how far it has got (uP) round the
// middle · 1: a landing place, arrows running in to it
const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
export function decal(c, r, kind = 0) {
  const m = new THREE.Mesh(flat, shader('relic-decal', { uC: { value: new THREE.Color(c) }, uK: { value: 1 }, uT: { value: 0 }, uP: { value: 0 }, uR: { value: r }, uZ: { value: 1 }, uKind: { value: kind } },
    'varying vec2 vP; uniform float uR; void main(){ vP = position.xz * uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform vec3 uC; uniform float uK, uT, uP, uR, uZ, uKind; varying vec2 vP;
      float band(float d, float w, float s){ return 1.0 - smoothstep(w, w + s, abs(d)); }
      void main(){ float r = length(vP); if (r > uR) discard; float s = fwidth(r) * 1.2 + 0.01, a = atan(vP.x, -vP.y) / 6.28318 + 0.5, o = 0.0;
        float e = uR - 0.16; o += band(r - e, 0.07, s) * 0.95 + smoothstep(uR * 0.72, uR, r) * 0.1;
        float k = abs(fract(a * 60.0) - 0.5);
        o += step(k * r * 0.1047, 0.045) * step(e - 0.35, r) * step(r, e) * 0.55;
        float h = abs(fract(a * 12.0 + 0.5) - 0.5) * r * 0.5236; o += step(h, 0.07) * step(e - 0.75, r) * step(r, e) * 0.8;
        if (uKind < 0.5) { o *= uZ; o += band(r - 1.68, 0.17, s) * (step(a, uP) + 0.16) + band(r - 1.4, 0.02, s) * 0.5; }
        else { vec2 q = abs(vP); float m = max(q.x, q.y), n = min(q.x, q.y), w = m - n * 0.8, x = fract(w * 0.45 + uT * 0.55); o += step(0.78, x) * step(n, 0.85) * step(1.9, m) * step(r, e - 1.0) * 0.8 * smoothstep(1.4, 3.0, r); o += band(r - 1.45, 0.06, s) + band(max(q.x * 0.86 + q.y * 0.5, q.y) - 0.62, 0.05, s) * 0.9; }
        gl_FragColor = vec4(uC * 1.5 * uK, clamp(o, 0.0, 1.0) * 0.9); ${toned} }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.scale.set(r, 1, r); m.renderOrder = 2; return m;
}
// a patch where time runs wrong, r metres across from its middle: dashes of light that rise fast out of the pavement round
// it (surge) or hang and sink (still), knee high and gone at the shoulder. Not a wall: it is there to be walked into
const fence = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0);
export function field(c, r, v) {
  const G = new THREE.Group(), n = Math.round((r * 6.28) / 0.62), blend = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
  const rim = new THREE.Mesh(fence, shader('relic-field', { uC: { value: new THREE.Color(...c) }, uK: { value: 1 }, uT: { value: 0 }, uV: { value: v }, uN: { value: n } },
    'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform vec3 uC; uniform float uK, uT, uV, uN; varying vec2 vU; float h(float x){ return fract(sin(x * 91.7) * 4375.5); }
      void main(){ float i = floor(vU.x * uN), s = h(i), x = abs(fract(vU.x * uN) - 0.5), y = vU.y, q = fract(y * 0.8 - uT * uV * (0.6 + 0.8 * s) + s);
        float d = step(x, 0.055 + 0.05 * s) * step(0.62, q) * step(0.3, s) * (1.0 - y) * (1.0 - y); gl_FragColor = vec4(uC * d * 1.5 * uK, 1.0); }`, blend));
  rim.scale.set(r, 2, r); rim.renderOrder = 3;
  const floor = new THREE.Mesh(flat, shader('relic-field-floor', { uC: rim.material.uniforms.uC, uK: rim.material.uniforms.uK, uT: rim.material.uniforms.uT, uV: rim.material.uniforms.uV, uR: { value: r } },
    'varying vec2 vP; uniform float uR; void main(){ vP = position.xz * uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform vec3 uC; uniform float uK, uT, uV, uR; varying vec2 vP;
      void main(){ float r = length(vP); if (r > uR) discard; float w = fwidth(r) + 0.01, a = atan(vP.x, vP.y) / 6.28318 + 0.5, t = uV > 0.5 ? fract(r * 0.3 - uT * 0.8) : fract(r * 0.3 + uT * 0.05);
        float edge = 1.0 - smoothstep(0.05, 0.05 + w, abs(r - uR + 0.12)), dash = step(0.42, fract(a * 36.0)), ring = step(0.965, t) * step(0.3, fract(a * 24.0 + floor(r * 0.3 - (uV > 0.5 ? uT * 0.8 : -uT * 0.05)) * 0.37)) * r / uR;
        gl_FragColor = vec4(uC * uK * (edge * (0.35 + 0.65 * dash) + ring * 0.4 + 0.05 * smoothstep(0.5, 1.0, r / uR)), 1.0); }`, { ...blend, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  floor.scale.set(r, 1, r); floor.position.y = 0.08; floor.renderOrder = 2;
  G.add(floor, rim); G.uniforms = rim.material.uniforms; return G;
}
