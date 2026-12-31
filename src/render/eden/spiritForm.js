import * as THREE from 'three';
import { lean } from '../lean.js';
import { glowTex } from './kit.js';
import { LIFE } from './life.js';
import { GROOVE, TAILS, TAIL_GLSL } from './tails.js';

// THE FOX'S OTHER FORM: its body gone, and the shape of it left standing full of night: a nebula turning in it, stars, a cold bright
// edge that licks backward like flame, and writing that travels out along its tails. Round it turn rings of the same writing and
// splinters of dark crystal. It passes from the one form to the other from the brow back: the fur burns away along a bright line, and
// what is behind the line is sky (TURN: both materials ask it, so nothing is ever in both). FORM.uG: 0 all body, 1 all sky.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const FORM = { uG: { value: 0 } };
export const NOISE = `float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float tuft(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// how far past the line a place is, below nought not yet. at: 0 at the brow .. 1 at the tips of the tails
export const TURN = `uniform float uG; float turned(float at, vec3 p){ return uG * 1.24 - 0.1 - at - (tuft(p) - 0.5) * 0.16; } float bodyAt(vec3 p){ return clamp((0.34 - p.z) * 0.95, 0.0, 1.0); }`;

// its writing: sixteen letters of no language, each a few strokes of a pen
let RUNES = null;
function runes() {
  if (RUNES) return RUNES; const N = 64, c = document.createElement('canvas'); c.width = N * 16; c.height = N; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, N); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 5.5;
  let s = 41; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), X = [16, 32, 48], Y = [12, 25, 38, 51];
  for (let k = 0; k < 16; k++) { const x0 = k * N, up = X[Math.floor(R() * 3)]; g.beginPath(); g.moveTo(x0 + up, Y[0]); g.lineTo(x0 + up, Y[3]); for (let i = 0; i < 2 + (k % 2); i++) { const a = Y[Math.floor(R() * 4)], b = Y[Math.floor(R() * 4)], x = X[Math.floor(R() * 3)]; g.moveTo(x0 + (up === 16 ? 48 : 16), a); g.quadraticCurveTo(x0 + x, (a + b) / 2 + (R() - 0.5) * 14, x0 + up, b); } g.stroke(); if (k % 3 === 0) { g.beginPath(); g.arc(x0 + (up === 48 ? 18 : 46), Y[Math.floor(R() * 4)], 4.5, 0, 7); g.fill(); } }
  RUNES = new THREE.CanvasTexture(c); RUNES.wrapS = THREE.RepeatWrapping; RUNES.colorSpace = THREE.NoColorSpace; RUNES.anisotropy = 4; return RUNES;
}
const uRunes = { get value() { return runes(); } };
// (light laid over what is behind it, and a little shade under it so that it shows before a bright wall as well)
const veil = (m) => { m.transparent = true; m.depthWrite = false; m.premultipliedAlpha = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// what fills it. p: a place in it, metres; f: the way its hair runs; e: how squarely it faces you; s: the layer
const SKY = () => `uniform float uT; float fbm(vec3 p){ return ${lean() ? 'tuft(p) * 0.66 + tuft(p * 2.6 + 7.0) * 0.34' : 'tuft(p) * 0.55 + tuft(p * 2.1 + 7.0) * 0.29 + tuft(p * 4.3 + 13.0) * 0.16'}; }
  vec3 stars(vec3 p, float n, float few){ vec3 c = floor(p * n), q = fract(p * n) - 0.5; float h = h31(c + 3.1); if (h < few) return vec3(0.0); vec3 o = (vec3(h31(c), h31(c + 9.0), h31(c + 21.0)) - 0.5) * 0.6; float d = length(q - o), tw = 0.55 + 0.45 * sin(uT * (1.5 + 4.0 * h31(c + 5.0)) + h * 90.0), k = h31(c + 31.0);
    return (k < 0.4 ? vec3(0.55, 0.95, 1.0) : k < 0.75 ? vec3(1.0, 0.5, 0.95) : vec3(1.0, 0.9, 0.8)) * (smoothstep(0.2, 0.0, d) * 2.6 + smoothstep(0.48, 0.0, d) * 0.45) * tw; }
  vec4 sky(vec3 p, vec3 f, float e, float s, float edge){ vec3 q = p * 11.0 + vec3(0.0, uT * 0.05, uT * 0.09); float a = s > 0.01 ? tuft(q) : fbm(q), b = s > 0.01 ? tuft(q * 1.5 + a * 2.4 + 5.0) : fbm(q * 1.5 + a * 2.4 + 5.0), rim = pow(1.0 - e, 2.7); f = normalize(f + 1e-4);
    vec3 r = p - f * dot(p, f) * 0.9; float lick = tuft(r * 330.0 + f * (dot(p, f) * 30.0 - uT * 1.1)), hair = pow(tuft(r * 640.0), 3.0);
    if (s > 0.01 && lick < 0.38 + 0.42 * s) discard; // (the flames on it)
    vec3 c = mix(vec3(0.012, 0.02, 0.15), vec3(0.17, 0.045, 0.62), smoothstep(0.36, 0.62, a)); c = mix(c, vec3(0.8, 0.07, 0.58), smoothstep(0.54, 0.7, b) * 0.9); c = mix(c, vec3(0.015, 0.36, 0.66), smoothstep(0.46, 0.3, b) * 0.85);
    c = c * (0.25 + 0.75 * a) + vec3(0.12, 0.6, 0.85) * hair * 0.06; if (s < 0.01) c += stars(p, 105.0, 0.7) * 0.9 + stars(p + 1.7, 46.0, 0.74) * 1.3; c += vec3(0.16, 0.72, 1.0) * rim * 1.0 + vec3(0.6, 0.95, 1.0) * edge * 1.5; float k = s > 0.01 ? 0.42 * (1.0 - s * 0.8) : 1.0;
    return vec4(c * k, (0.66 + 0.2 * rim) * k); }`;
export function skyMat({ tails = null, off = V(), at = -1, ring = V(9, 9, 9), depth = false } = {}) {
  const m = veil(new THREE.MeshNormalMaterial()); if (depth) { m.colorWrite = false; m.depthWrite = true; } // (depth: only its outside, drawn first, so that the one side of it does not show through the other) m.name = 'galaxy';
  const look = `float e = abs(dot(normalize(vNormal), normalize(vEye)));
        vec4 c = sky(vB, vFl, e, vS, edge); { float rg = abs(length((vB - uRing) * vec3(1.0, 1.0, 0.8)) - 0.0076); c.rgb += vec3(0.75, 0.95, 1.0) * (1.6 * smoothstep(0.0022, 0.0012, rg) + 0.35 * smoothstep(0.007, 0.0, rg)); } // (the ring on its brow)
        ${tails ? `if (vS < 0.01) { float kt = floor(vAt.z + 0.5); float gv = groove(vA, vAt.y); vec2 mk = vec2(gv * 1.2, 0.0); float run = fract(vAt.y * (0.8 + 0.12 * kt) - uT * (0.1 + 0.027 * kt) + kt * 0.37), lit = 0.28 + 1.5 * pow(run, 5.0) * smoothstep(1.0, 0.94, run); vec3 hue = mod(kt, 3.0) < 0.5 ? vec3(0.35, 0.95, 1.0) : mod(kt, 3.0) < 1.5 ? vec3(1.0, 0.45, 0.9) : vec3(0.72, 0.6, 1.0); c.rgb += hue * (mk.x + mk.y * 0.35) * lit * 0.8; float far = smoothstep(0.98, 0.72, vAt.y); vec2 q = vec2((vAt.y * 0.74 - uT * 0.012) / 0.022, vAt.x / 0.021 + 0.5); float n = floor(q.x), k = h31(vec3(n, floor(vAt.z + 0.5), 2.0)); if (q.y > 0.0 && q.y < 1.0 && vAt.y > 0.16) { float g = texture2D(uRunes, vec2((floor(k * 16.0) + 0.08 + 0.84 * fract(q.x)) / 16.0, q.y)).r * step(0.22, fract(k * 7.3)); c.rgb += vec3(1.0, 0.62, 0.98) * g * 1.7 * far; c.a = max(c.a, g * 0.6 * far); }
          c.rgb += vec3(0.25, 0.5, 1.0) * 0.5 * smoothstep(0.2, 0.02, vAt.y); } c *= smoothstep(1.0, 0.86, vAt.y) * 0.75 + 0.25;` : ''}
        gl_FragColor = c;${OUT} gl_FragColor.a = c.a; }`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: LIFE.uT, uG: FORM.uG, uOff: { value: off }, uAt: { value: at }, uRing: { value: ring } }, tails ? { ...tails, uRunes } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aShell; varying float vS; varying vec3 vB, vFl, vEye; uniform float uT; uniform vec3 uOff;\n${tails ? 'attribute vec2 aOn; varying vec3 vAt; varying float vA;' + TAIL_GLSL : 'attribute vec4 aHair;'}`).replace('#include <project_vertex>', '#include <project_vertex>\n vEye = -mvPosition.xyz;');
    s.vertexShader = tails
      ? s.vertexShader.replace('#include <beginnormal_vertex>', 'layTail(position); vA = aOn.x / 6.28319; vS = aShell; vAt = vec3(position.x, position.z, aTail); vB = vec3(position.x + aTail * 0.31, position.z * 0.74, position.y); vFl = vec3(0.0, 1.0, 0.0); vec3 objectNormal = normalize(tN * normal.x + tM * normal.y + tT * normal.z);').replace('#include <begin_vertex>', 'vec3 transformed = tC + tR + (objectNormal * (0.9 + 0.5 * sin(uT * 2.3 - position.z * 16.0 + aOn.x * 3.0)) + tT * 1.9 * aShell) * aOn.y * 1.7 * aShell;')
      : s.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { vS = aShell; vB = position + uOff; vFl = aHair.xyz; vec3 fl = aHair.xyz;
        #ifdef USE_SKINNING
          fl = (skinMatrix * vec4(fl, 0.0)).xyz;
        #endif
          transformed += (normalize(objectNormal) * (0.8 + 0.35 * sin(uT * 2.6 + vB.z * 40.0 + vB.y * 25.0)) + fl * 1.5 * aShell) * aHair.w * 1.9 * aShell; }`);
    s.fragmentShader = `#include <common>
      varying vec3 vNormal, vB, vFl, vEye; varying float vS; uniform float uAt; uniform vec3 uRing; ${tails ? 'varying vec3 vAt; varying float vA; uniform sampler2D uRunes;' + GROOVE : ''}
      ${NOISE}\n${TURN}
      ${depth ? '' : SKY()}
      void main(){ 
        float at = ${tails ? '0.5 + 0.44 * vAt.y' : 'uAt < 0.0 ? bodyAt(vB) : uAt'}, t = turned(at, vB * 60.0); if (t < 0.0) discard; float edge = smoothstep(0.07, 0.0, t) * step(uG, 0.995); ${depth ? 'gl_FragColor = vec4(0.0); }' : look}`;
  }; m.customProgramCacheKey = () => `eden-sky${tails ? '-tails' : ''}${depth ? '-depth' : ''}`; return m;
}
// the same skin with fewer layers of its own
export function skyGeo(from, tails = false, one = false) {
  const g = new THREE.InstancedBufferGeometry(), n = one || (tails && lean()) ? 1 : tails ? 2 : 1; for (const k in from.attributes) if (k !== 'aShell' && k !== 'aTail') g.setAttribute(k, from.attributes[k]); g.setIndex(from.index);
  const sh = [], wh = []; for (let i = 0; i < n; i++) for (let k = 0; k < (tails ? TAILS : 1); k++) { sh.push(i ? (i / (n - 1)) * (n === 2 ? 0.55 : 1) : 0); wh.push(k); } g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(sh), 1)); if (tails) g.setAttribute('aTail', new THREE.InstancedBufferAttribute(new Float32Array(wh), 1));
  g.instanceCount = sh.length; g.boundingSphere = from.boundingSphere; return g;
}

// ---------------------------------------------------------------- what turns round it
// rings of writing, crystal, and motes of light: of these it keeps a few, golden, in its body too
export function halo(root) {
  const small = lean(), G = new THREE.Group(), uT = LIFE.uT, uG = FORM.uG; root.add(G);
  const ringM = (n, w, hue, turn) => veil(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT, uG, uRunes, uN: { value: n }, uW: { value: w }, uOn: { value: 0 }, uC: { value: new THREE.Color(...hue) } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `#include <common>\nvarying vec2 vU; uniform sampler2D uRunes; uniform float uT, uG, uN, uW, uOn; uniform vec3 uC; float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      void main(){ float x = vU.x * uN, n = floor(x), k = h(n + uW * 17.0), y = (vU.y - 0.2) / 0.6; float g = y > 0.0 && y < 1.0 ? texture2D(uRunes, vec2((floor(k * 16.0) + 0.08 + 0.84 * fract(x)) / 16.0, y)).r * step(0.3, h(n * 3.1 + uW)) : 0.0, line = smoothstep(0.05, 0.0, abs(vU.y - 0.04)) + smoothstep(0.05, 0.0, abs(vU.y - 0.96)); float sweep = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(vU.x * 6.28319 * 2.0 + uT * ${turn}), 2.0), on = uOn * smoothstep(0.35, 0.7, uG);
        gl_FragColor = vec4(uC * (g * 2.3 + line * 0.7) * sweep * on, 0.0);${OUT} gl_FragColor.a = g * 0.25 * on; }` }));
  const rings = [[0.5, 0.036, 64, [1, 0.5, 0.95], '0.7', [0.42, 0, 0.2], 0.22], [0.62, 0.03, 88, [0.4, 0.85, 1], '-0.5', [-0.3, 0, -0.32], -0.15]].map(([r, h, n, hue, turn, tilt, v], i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96, 1, true), ringM(n, i + 1, hue, turn)), o = new THREE.Group(); o.position.set(0, 0.3, -0.12); o.rotation.set(...tilt); o.add(m); m.userData.v = v; m.renderOrder = 3; G.add(o); return m; });
  { const g = new THREE.RingGeometry(0.5, 0.56, 96, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, Math.atan2(p.getY(i), p.getX(i)) / 6.28319 + 0.5, (Math.hypot(p.getX(i), p.getY(i)) - 0.5) / 0.06); for (let i = 0; i <= 96; i++) for (const k of [0, 97]) u.setX(i + k, i / 96); const m = new THREE.Mesh(g, ringM(70, 3, [0.5, 0.6, 1], '0.4')); m.rotation.x = -Math.PI / 2; m.userData.flat = true; m.userData.v = 0.1; G.add(m); rings.push(m); }
  // crystal
  const n = small ? 9 : 18, sm = new THREE.ShaderMaterial({ uniforms: { uT, uG }, vertexShader: `attribute vec4 aS; uniform float uT, uG; varying vec3 vP; void main(){ float a = aS.x + uT * (0.09 + 0.05 * fract(aS.x * 3.7)), k = aS.w * smoothstep(0.5, 1.0, uG), t = uT * (0.3 + 0.4 * fract(aS.x * 7.1)) + aS.x * 9.0; vec3 p = position * vec3(0.6, 1.5, 0.45) * k; p.yz = mat2(cos(t), sin(t), -sin(t), cos(t)) * p.yz; p.xy = mat2(cos(t * 0.7), sin(t * 0.7), -sin(t * 0.7), cos(t * 0.7)) * p.xy;
      vec4 e = modelViewMatrix * vec4(p + vec3(cos(a) * aS.y, aS.z + 0.03 * sin(uT * 0.8 + aS.x * 5.0), sin(a) * aS.y - 0.12), 1.0); vP = e.xyz; gl_Position = projectionMatrix * e; }`,
    fragmentShader: `#include <common>\nvarying vec3 vP; void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), v = normalize(-vP); float f = pow(1.0 - abs(dot(n, v)), 2.0), g = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.3, 0.8, 0.5)))), 12.0); gl_FragColor = vec4(vec3(0.018, 0.02, 0.05) + vec3(0.2, 0.5, 0.75) * f * 0.7 + vec3(0.9, 0.6, 1.0) * g * 0.8, 1.0);${OUT} }` });
  const cg = new THREE.InstancedBufferGeometry(), oct = new THREE.OctahedronGeometry(0.02); cg.setAttribute('position', oct.attributes.position); cg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => { const r = (q) => { const x = Math.sin((i + 1) * q) * 43758.5; return x - Math.floor(x); }; return [i * 2.399, 0.46 + 0.32 * r(12.9), 0.08 + 0.72 * r(78.2), 0.5 + 0.9 * r(37.7)]; }).flat()), 4)); cg.instanceCount = n; const shards = new THREE.Mesh(cg, sm); shards.frustumCulled = false; G.add(shards);
  // motes
  const k = small ? 70 : 170, pg = new THREE.BufferGeometry(), S = new Float32Array(k * 3); for (let i = 0; i < S.length; i++) { const x = Math.sin(i * 91.7 + 3) * 43758.5; S[i] = x - Math.floor(x); } pg.setAttribute('position', new THREE.BufferAttribute(S, 3));
  const motes = new THREE.Points(pg, veil(new THREE.ShaderMaterial({ uniforms: { uT, uG, uH: { value: 700 } }, vertexShader: `uniform float uT, uG, uH; varying vec4 vC; void main(){ vec3 s = position; float life = fract(s.x + uT * (0.05 + 0.06 * s.y)), a = s.z * 6.28319 + uT * (0.15 + 0.25 * s.y) + life * 1.6, r = mix(0.2 + 0.2 * s.y, 0.26 + 0.5 * s.y, uG); vec4 e = modelViewMatrix * vec4(cos(a) * r, 0.03 + life * mix(0.62, 0.95, uG), sin(a) * r - 0.1, 1.0); gl_Position = projectionMatrix * e; float on = sin(3.14159 * life) * (0.5 + 0.5 * sin(uT * 3.0 + s.x * 80.0)) * step(s.y * 0.0 + fract(s.x * 13.7), mix(0.24, 1.0, uG));
      vC = vec4(mix(vec3(1.0, 0.62, 0.22), fract(s.z * 7.0) < 0.5 ? vec3(0.45, 0.9, 1.0) : vec3(1.0, 0.5, 0.95), uG) * on, on); gl_PointSize = clamp(uH * mix(0.011, 0.015, uG) * (0.5 + s.z) / -e.z, 1.0, 26.0); }`,
    fragmentShader: `#include <common>\nvarying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0, g = pow(max(0.0, 1.0 - d), 2.5) * 1.1 + smoothstep(0.3, 0.05, d) * 0.9; gl_FragColor = vec4(vC.rgb * g, 0.0);${OUT} gl_FragColor.a = 0.0; }` }))); motes.frustumCulled = false; motes.renderOrder = 4; G.add(motes);
  // the light where the tails spring from, and the flash when it turns
  const glow = (hue) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hue, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.renderOrder = 3; G.add(s); return s; }, core = glow(0x7fc4ff), aura = glow(0x5a34c8), flash = glow(0xbfeaff); aura.material.depthTest = flash.material.depthTest = false; // (or the floor cuts them off in a line
  let was = 0; return (t, dt, tail, H, warm, q = -1) => { const g = uG.value, v = Math.min(1, Math.abs(g - was) / Math.max(dt, 1e-3) * 2.2); was = g; const on = warm || g > 0.3; // (the rings: not there, and then for a moment, q 0 .. 1, they are: thrown out from its heart one after another, whirling and turning over, up past its ears and gone)
    rings.forEach((m, i) => { const x = Math.min(1, Math.max(0, (q - i * 0.09) / 0.82)), live = q >= 0 && x > 0 && x < 1, out = 1 - (1 - x) ** 3, spin = 9 - 5 * x; m.visible = warm || (live && on); m.material.uniforms.uOn.value = live ? Math.min(1, x * 7) * Math.min(1, (1 - x) * 3.2) : 0; if (!live) return;
      if (m.userData.flat) { m.rotation.z += dt * spin * 0.6; m.position.y = 0.012 - H; m.scale.setScalar(0.3 + 1.5 * out); return; }
      const o = m.parent, s = i ? -1 : 1; m.rotation.y += dt * spin * s; o.scale.setScalar(0.35 + 0.75 * out); o.position.y = 0.12 + 0.42 * x + 0.05 * Math.sin(x * 12 + i * 2); o.rotation.set(s * (1.25 - 2.3 * x) + 0.2 * Math.sin(x * 9), 0, s * 0.9 * Math.cos(x * 5.5 + i)); }); shards.visible = warm || g > 0.5;
    core.position.copy(tail); core.visible = aura.visible = g > 0.01; core.material.opacity = g * (0.34 + 0.08 * Math.sin(t * 2.1)); core.scale.setScalar(0.3); aura.position.set(0, 0.28, -0.08); aura.material.opacity = g * 0.12; aura.scale.setScalar(1.5); flash.visible = v > 0.01; flash.position.set(0, 0.26, 0.3 - g * 0.55); flash.material.opacity += (v * 0.5 - flash.material.opacity) * Math.min(1, dt * 9); flash.scale.setScalar(0.5 + 0.4 * v); };
}
