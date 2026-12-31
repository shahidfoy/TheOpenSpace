import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lean } from '../lean.js';
import { Batch, decorMats, turned } from './decor.js';
import { glowSprite } from './kit.js';

// WHAT THE KOI POND IS MADE OF: weathered rock with moss on it, the deep bed, falls of water small enough to stand in a
// garden, lotuses with light in them, paper lanterns adrift, and the mist that lies on the water. pond.js puts it together.

const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }`;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// ---- rock: a ball cut by planes, so it has faces and worn edges, then roughened
export function boulder(Q, detail = lean() ? 3 : 5) {
  const ico = new THREE.IcosahedronGeometry(1, detail); ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); const g = mergeVertices(ico), p = g.attributes.position, v = new THREE.Vector3(), a = Q() * 9;
  const cut = Array.from({ length: 11 }, () => { const y = Q() * 2 - 1, t = Q() * 6.283, r = Math.sqrt(1 - y * y); return [new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r), 0.62 + Q() * 0.26]; });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); for (const [n, d] of cut) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.93); }
    const k = 1 + 0.035 * Math.sin(v.x * 7 + a) * Math.sin(v.y * 6 - a) + 0.02 * Math.sin(v.z * 15 + v.y * 11 + a); p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals(); return g;
}
// its surface: grain and cracks worked out where it stands, moss wherever it faces up, dark and shining where it's wet
export function rockMat(level, wet = [0, 0, 0]) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLv = { value: level }; s.uniforms.uWet = { value: new THREE.Vector3(...wet) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vUp = mat3(modelMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt, vUp; uniform float uLv; uniform vec3 uWet; ${NOISE}
      float tri(vec3 p, vec3 w){ const mat2 R = mat2(0.8, -0.6, 0.6, 0.8); return n2(R * p.yz) * w.x + n2(R * p.xz) * w.y + n2(R * p.xy) * w.z; }
      float tri2(vec3 p, vec3 w){ const mat2 R = mat2(0.28, -0.96, 0.96, 0.28); return n2(R * p.yz) * w.x + n2(R * p.xz) * w.y + n2(R * p.xy) * w.z; }
      float grain(vec3 p, vec3 w){ return tri(p * 2.7, w) * 0.42 + tri2(p * 6.9, w) * 0.27 + tri(p * 17.0 + 3.0, w) * 0.18 + tri2(p * 41.0, w) * 0.13; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 rw = pow(abs(normalize(vUp)), vec3(4.0)); rw /= rw.x + rw.y + rw.z; float rg = grain(vAt, rw), crack = smoothstep(0.035, 0.0, abs(tri(vAt * 2.3 + 7.0, rw) - 0.5)) * 0.28;
      float ms = smoothstep(0.42, 0.72, normalize(vUp).y + (rg - 0.5) * 1.1), damp = max(smoothstep(uLv + 0.22, uLv, vAt.y + (rg - 0.5) * 0.16), smoothstep(uWet.z, uWet.z * 0.35, distance(vAt.xz, uWet.xy) + (rg - 0.5) * 0.7));
      ms *= 1.0 - damp * 0.7; diffuseColor.rgb *= (0.45 + rg * 1.1) * (1.0 - crack); vec3 green = mix(vec3(0.045, 0.10, 0.025), vec3(0.16, 0.27, 0.06), 0.6 * tri(vAt * 37.0, rw) + 0.4 * tri2(vAt * 90.0, rw)); diffuseColor.rgb = mix(diffuseColor.rgb, green, ms); diffuseColor.rgb *= 1.0 - damp * 0.45;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.26, damp * (1.0 - ms));')
      .replace('#include <normal_fragment_maps>', `{ vec3 e = vec3(0.012, 0.0, 0.0); float k = mix(0.55, 1.1, ms); vec3 gr = vec3(grain(vAt + e.xyy, rw) - rg, grain(vAt + e.yxy, rw) - rg, grain(vAt + e.yyx, rw) - rg) / 0.012; normal = normalize(normal - (viewMatrix * vec4(gr, 0.0)).xyz * 0.055 * k); }`);
  };
  m.customProgramCacheKey = () => 'pond-rock'; return m;
}

// ---- the bed, seen as if it lay far deeper than it does: river stones sinking into blue-green, light moving over them, and
// a glow from below. ROOM: the pond's shape as a line of shader; T: the garden's clock
export function deepBed(ROOM, T) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: T },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; varying vec3 vW; ${NOISE}
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      vec4 cell(vec2 p, float t){ vec2 i = floor(p), f = fract(p), at = vec2(0.0); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), h = h2(i + o); vec2 r = o + 0.5 + 0.4 * sin(t + 6.283 * h) - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; } return vec4(sqrt(a), sqrt(b), id, 0.0); }
      void main(){
        float bank = ${ROOM}, dep = 1.5 * smoothstep(0.02, 0.62, bank); vec3 E = normalize(vW - cameraPosition);
        vec2 q = vW.xz + E.xz / max(0.45, -E.y) * dep * 0.62; q += (vec2(n2(q * 3.0 + uT * 0.6), n2(q * 3.0 + 9.0 - uT * 0.5)) - 0.5) * 0.05 * dep;
        // stones of two sizes, round, sunk in sand
        vec3 sand = vec3(0.15, 0.135, 0.095) * (0.7 + 0.5 * n2(q * 40.0)); vec4 p = cell(q * 3.4, 1.0), s = cell(q * 8.0 + 3.0, 2.0);
        float rp = 1.0 - smoothstep(0.28, 0.43, p.x + (n2(q * 9.0) - 0.5) * 0.12), rs = 1.0 - smoothstep(0.26, 0.42, s.x);
        vec3 c = mix(sand, mix(vec3(0.30, 0.31, 0.30), vec3(0.42, 0.33, 0.25), step(0.6, s.z)) * (0.55 + s.z * 0.6) * (1.15 - s.x * 1.3), rs * step(0.25, s.z));
        c = mix(c * (0.55 + 0.45 * smoothstep(0.3, 0.6, p.x)), mix(vec3(0.24, 0.27, 0.28), vec3(0.16, 0.24, 0.18), step(0.5, p.z)) * (0.6 + p.z * 0.7) * (1.25 - p.x * 1.6), rp * step(0.35, p.z));
        c = mix(c, vec3(0.05, 0.13, 0.05), smoothstep(0.5, 0.8, n2(q * 1.1 + 4.0)) * 0.6);                                   // weed
        vec4 a = cell(q * 1.2 + vec2(uT * 0.05, 0.0), uT * 0.8), b = cell(q * 1.9 - vec2(0.0, uT * 0.06) + 5.0, uT * 1.1);
        float light = pow(1.0 - smoothstep(0.0, 0.3, a.y - a.x), 3.0) + pow(1.0 - smoothstep(0.0, 0.26, b.y - b.x), 3.0) * 0.6;
        c = c * 1.2 + vec3(0.5, 0.95, 0.85) * light * 0.17;
        c *= mix(0.5, 1.0, smoothstep(0.0, 0.16, bank));
        c *= exp(-dep * vec3(1.35, 0.32, 0.36));
        float veil = smoothstep(0.15, 0.95, n2(q * 0.6 + uT * 0.07) * 0.65 + n2(q * 1.5 - uT * 0.09) * 0.35);                 // something down there gives light
        c += mix(vec3(0.0, 0.16, 0.17), vec3(0.09, 0.10, 0.30), n2(q * 0.35 - uT * 0.03)) * veil * smoothstep(0.1, 1.5, dep) * 0.75;
        vec2 g = q * 5.0, gi = floor(g); float tw = h1(gi); c += vec3(0.45, 1.0, 0.9) * step(0.93, tw) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 - 0.25 * sin(uT * 0.4 + tw * 40.0))) * (0.5 + 0.5 * sin(uT * 1.3 + tw * 90.0)) * 0.55 * smoothstep(0.2, 1.0, dep);
        gl_FragColor = vec4(c, 1.0); ${TAIL} }`,
  });
}

// ---- a sheet of water leaving a lip at y1 and landing `out` metres further on at y0, facing −z; w wide
export function cascade(S, T, x, z, w, y0, y1, out, pale = 0) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: T, uS: { value: new THREE.Vector3(w, y1 - y0, out) }, uPale: { value: pale } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform vec3 uS; uniform float uT; varying vec2 vU; varying float vK; ${NOISE}
      void main(){ vU = uv; float k = 1.0 - uv.y; vK = k; vec3 p; float lip = min(1.0, k / 0.16), d = max(0.0, (k - 0.16) / 0.84);          // over the lip, then down in a curve
        p.x = (uv.x - 0.5) * uS.x * (1.0 - d * 0.1); p.z = -uS.z * (lip * 0.42 + d * 0.58) + 0.12; p.y = uS.y * (1.0 - d * d * 0.55 - d * 0.45) + 0.03 - lip * lip * 0.03; p.z += (n2(vec2(uv.x * 7.0, k * 4.0 - uT * 3.0)) - 0.5) * 0.09 * d; p.z += pow(abs(uv.x - 0.5) * 2.0, 2.0) * 0.1;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uT, uPale; uniform vec3 uS; varying vec2 vU; varying float vK; ${NOISE}
      void main(){ float k = vK, x = vU.x * uS.x, f = sqrt(k + 0.03) * uS.y * 1.6;
        float a = n2(vec2(x * 9.0, f * 1.3 - uT * 3.2)), b = n2(vec2(x * 24.0 + 9.0, f * 2.2 - uT * 4.6)), c = n2(vec2(x * 3.6 + 4.0, f * 0.8 - uT * 2.2));
        float body = c * 0.42 + a * 0.4 + b * 0.4, torn = smoothstep(0.3 + k * 0.16, 0.86, body), foam = smoothstep(0.86, 1.0, k + (a - 0.5) * 0.16) + smoothstep(0.68, 0.98, body);
        float e = smoothstep(0.0, 0.05 + 0.1 * k * n2(vec2(k * 6.0 - uT * 1.6, 3.0)), vU.x) * smoothstep(1.0, 0.95 - 0.1 * k * n2(vec2(k * 6.0 - uT * 1.6, 8.0)), vU.x);
        vec3 col = mix(vec3(0.02, 0.24, 0.28), vec3(0.42, 0.78, 0.82), torn) + vec3(0.6, 0.8, 0.8) * foam * 0.4 + vec3(0.0, 0.16, 0.2) * (1.0 - k); col = mix(col, mix(vec3(0.16, 0.30, 0.34), vec3(0.80, 0.88, 0.90), torn) + foam * 0.12, uPale);
        gl_FragColor = vec4(col, clamp(0.42 + torn * 0.45 + foam * 0.3, 0.0, 0.95) * e); ${TAIL} }`,
  });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 16, 26), m); g.position.set(x, y0, z); g.frustumCulled = false; g.renderOrder = 3; S.add(g); return g;
}

// ---- mist: broad soft shapes, over the water (drift) and rising where a fall lands (rise)
export function mist(S, T, spots, { size = 2.2, k = 0.05, rise = 0, color = [0.55, 0.78, 0.82] } = {}) {
  const n = spots.length, G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spots.flat()), 3)); G.setAttribute('aP', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => (i * 0.618) % 1), 1));
  const m = new THREE.Points(G, new THREE.ShaderMaterial({
    uniforms: { uT: T, uS: { value: size }, uK: { value: k }, uR: { value: rise }, uC: { value: new THREE.Color(...color) }, uH: { value: 700 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aP; uniform float uT, uS, uK, uR, uH; varying float vA, vP; void main(){ float q = fract(aP + uT * (uR > 0.0 ? 0.22 : 0.035)); vec3 p = position; vP = aP; p.y += q * uR; p.x += sin(uT * 0.13 + aP * 40.0) * 0.6 + (uR > 0.0 ? 0.0 : (q - 0.5) * 1.6); p.z += cos(uT * 0.11 + aP * 25.0) * 0.4; vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = sin(q * 3.1416) * uK * smoothstep(0.8, 2.6, -mv.z); gl_Position = projectionMatrix * mv; gl_PointSize = min(uH * 0.7, uH * uS * (0.7 + 0.6 * aP) / -mv.z); }`,
    fragmentShader: `uniform float uT; uniform vec3 uC; varying float vA, vP; ${NOISE} void main(){ vec2 d = (gl_PointCoord - 0.5) * 2.0; d.y *= 1.7; float r = length(d); if (r > 1.0) discard; gl_FragColor = vec4(uC, pow(1.0 - r, 1.5) * vA * (0.4 + 1.1 * n2(gl_PointCoord * 3.5 + vP * 30.0 + uT * 0.1))); }`,
  })); m.frustumCulled = false; m.renderOrder = 4; m.onBeforeRender = (r) => { m.material.uniforms.uH.value = r.getDrawingBufferSize(_s).y; }; S.add(m); return m;
}
const _s = new THREE.Vector2();

// ---- a lotus: three rounds of pointed, cupped petals, pale at the heart and coloured at the tips, with light inside
let petal = null;
function petalGeo() {
  if (petal) return petal; const g = new THREE.PlaneGeometry(1, 1, 6, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = Math.sin(Math.PI * Math.pow(v, 0.72)) * 0.3 * (1 - 0.1 * v) + 0.02; p.setXYZ(i, u * w, 0.1 * v + 0.3 * v * v + u * u * 0.1 * Math.sin(v * Math.PI), v); }
  g.computeVertexNormals(); petal = g; return g;
}
export function lotus(B, mat, D, x, y, z, r, tip, heart, turn = 0) {
  const a = new THREE.Color(tip), b = new THREE.Color(heart), c = new THREE.Color();
  for (const [n, tilt, s, o] of [[9, 0.02, 1, 0], [8, -0.55, 0.86, 0.35], [6, -0.98, 0.68, 0.1]]) for (let i = 0; i < n; i++) { const t = turn + o + (i / n) * 6.283; B.at(x, y, z, t).add(mat, petalGeo(), 0, 0.02 * r, 0.06 * r, { rx: tilt, s: r * s, color: (_, __, v) => c.copy(b).lerp(a, Math.min(1, v * v * 1.15)).getHex() }); }
  B.add(D.amber, turned([[0.0, 0], [0.12, 0.02], [0.17, 0.2], [0.13, 0.24], [0, 0.24]], 10), x, y + r * 0.08, z, { s: r });
}
// ---- a lily's leaf: its rim turned up a little, veined, a notch to the stem
export function padGeo() {
  const n = 26, rs = [0, 0.35, 0.7, 0.93, 1], P = [], I = []; for (const q of rs) for (let i = 0; i <= n; i++) { const t = 0.2 + (i / n) * (6.283 - 0.4), w = 1 + 0.03 * Math.sin(t * 5); P.push(Math.cos(t) * q * w, q > 0.95 ? 0.07 : q > 0.9 ? 0.02 : 0.012 * Math.cos(t * 11) * q, Math.sin(t) * q * w); }
  for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ---- paper lanterns adrift: a wooden float, four paper sides lit from inside, warmest at the bottom
export class Adrift {
  constructor(S, n, level) {
    this.level = level; const B = new Batch(), D = decorMats(), wood = '#3a2416', m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), c = new THREE.Color();
    B.add(m, new THREE.BoxGeometry(0.4, 0.05, 0.4), 0, 0.02, 0, { color: '#1c110a' }); void D;
    const paper = new THREE.CylinderGeometry(0.2, 0.165, 0.4, 4, 6, true); B.add(m, paper, 0, 0.25, 0, { ry: Math.PI / 4, color: (x, y) => c.setRGB(1.9, 0.98, 0.36).multiplyScalar(0.95 - (y + 0.2) * 1.35).getHex() });
    for (const s of [-1, 1]) for (const q of [-1, 1]) B.add(m, new THREE.BoxGeometry(0.016, 0.43, 0.016), s * 0.128, 0.25, q * 0.128, { color: wood }); for (const y of [0.05, 0.45]) for (const [a, w, d] of [[0, 0.29, 0.02], [1, 0.02, 0.29]]) for (const s of [-1, 1]) B.add(m, new THREE.BoxGeometry(w, 0.02, d), a ? s * 0.137 : 0, y, a ? 0 : s * 0.137, { color: wood });
    const G = new THREE.Group(); B.flush(G); const one = G.children[0]; this.all = Array.from({ length: n }, (_, i) => { const g = new THREE.Group(), k = new THREE.Mesh(one.geometry, m), glow = glowSprite(0xff9a3c, 1.5, 0.3); glow.position.y = 0.26; g.add(k, glow); S.add(g); return { g, glow, a: (i / n) * 6.283 + 0.5, k: 0.36 + ((i * 0.37) % 1) * 0.2, ph: i * 2.1 }; });
  }
  // where: (angle, share of the way out) → a place on the water; they go round slowly, and turn as they go
  update(t, dt, where, lights) {
    this.all.forEach((q, i) => { q.a += dt * 0.022; const [x, z] = where(q.a, q.k + 0.05 * Math.sin(t * 0.09 + q.ph)); q.g.position.set(x, this.level + 0.012 * Math.sin(t * 1.1 + q.ph), z); q.g.rotation.set(0.035 * Math.sin(t * 0.9 + q.ph), t * 0.05 + q.ph, 0.035 * Math.cos(t * 0.8 + q.ph)); const f = 0.88 + 0.08 * Math.sin(t * 7 + q.ph * 3) + 0.04 * Math.sin(t * 17 + q.ph); q.glow.material.opacity = 0.32 * f; lights[i]?.set(x, z, f, 0); });
  }
}
