import * as THREE from 'three';
import { lean } from '../lean.js';
import { CREASE, EYE, WHITE } from './foxHead.js';
import { FORM, NOISE, TURN } from './spiritForm.js';
import { LIFE } from './life.js';
import { TAILS, TAIL_GLSL, breadth, groove, GROOVE } from './tails.js';

// THE FOX'S COAT: short silky fur, lying close, so what you see is the shape under it (foxHead.js, fauna.js). White as snow, dusk
// in its folds, with a long mane over the chest. Drawn into it with a brush, in crimson: a ring on the brow between two flames, strokes over
// the eyes and on the cheeks; the body is left plain white (their wish). The nine tails are white, all alike, dipped in crimson. Strands are drawn as the cats' are, in thin layers one over another.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RED = [0.56, 0.012, 0.024];
export const plain = (n) => { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([WHITE.r, WHITE.g, WHITE.b], i * 3); return c; };
export const SHUT = { value: new THREE.Vector2() }; // (how far each eye is shut, left and right: the black round it closes down to a line with it)
export const COATS = () => 1; // (how many layers: it is carved smooth, and has no fur)

const base = (o) => new THREE.MeshStandardMaterial({ roughness: 0.66, metalness: 0, envMapIntensity: 0.7, ...o });
const GLOW = '{ float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0); totalEmissiveRadiance += diffuseColor.rgb * (0.045 + 0.16 * rim); }';
// the lids
export function carved() {
  const m = base({ vertexColors: true, side: THREE.DoubleSide }); m.name = 'carved';
  m.onBeforeCompile = (s) => {
    s.uniforms.uG = FORM.uG;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uG;').replace('#include <color_fragment>', '#include <color_fragment>\n if (uG > 0.3 && !gl_FrontFacing) discard;')
      .replace('#include <emissivemap_fragment>', GLOW + ' { float k = smoothstep(0.02, 0.3, uG); totalEmissiveRadiance = mix(totalEmissiveRadiance, diffuseColor.r > 0.3 ? vec3(0.09, 0.12, 0.5) : vec3(0.3, 1.0, 1.3), k); diffuseColor.rgb *= 1.0 - 0.8 * k; }');
  }; m.customProgramCacheKey = () => 'eden-carved'; return m;
}

// ---------------------------------------------------------------- the fur
// (one strand to a cell, thinner toward its point, each its own height; tufts of them stand higher than their neighbours)
const STRANDS = `${NOISE}
    // (what is left of the colour there; below nought, nothing is there)
  float silk(vec3 p, vec3 f){ f = normalize(f + 1e-5); return tuft((p - f * dot(p, f) * 0.9) * 620.0); } // (long threads of light and dark, the way it is combed)
  float strand(vec2 q, float side, float s, float hl, float tf){ vec3 c = vec3(floor(q), side); vec2 f = fract(q) - 0.5; float rn = h31(c), tall = (0.5 + 0.5 * h31(c + 17.0)) * mix(0.45, 1.0, tf); f += (vec2(h31(c + 3.0), h31(c + 5.0)) - 0.5) * 0.4;
    if (s > 0.0 && (hl < 0.0006 || s > tall || length(f) > 0.66 * (1.0 - 0.7 * s / tall))) return -1.0;
    return mix(1.0, mix(0.74, 1.1, smoothstep(0.0, 0.7, s)) * mix(0.86, 1.06, tf), smoothstep(0.0008, 0.004, hl)) * (0.93 + 0.14 * rn); }`;
// the pattern, at a place on the body as it stands. part: 0 the body, 1 the head, 2 what brings its own colours
const PATTERN = `const vec3 SNOW = vec3(0.92, 0.93, 1.0), DUSK = vec3(0.66, 0.6, 0.7), RED = vec3(0.56, 0.012, 0.024), DARK = vec3(0.03, 0.014, 0.018);
  // (a stroke from a to b that bows out by h and comes to a point at both ends)
  float brush(vec2 p, vec2 a, vec2 b, float h, float w){ vec2 d = b - a; float l = length(d), t = dot(p - a, d) / (l * l); if (t < 0.0 || t > 1.0) return 0.0; float y = dot(p - a, vec2(-d.y, d.x)) / l - h * 4.0 * t * (1.0 - t), k = w * pow(max(0.0, sin(3.14159 * pow(t, 0.7))), 0.8), aa = fwidth(y) * 0.7 + 0.0002; return 1.0 - smoothstep(k - aa, k + aa, abs(y)); }
  uniform vec2 uShut;
  vec3 coatAt(vec3 p, vec3 n, float part, float tf){ float ax = abs(p.x), j = (tf - 0.5); vec3 c = SNOW; vec2 q = p.zy; float m = 0.0;
    if (part < 0.5) { c = mix(c, DUSK, 0.4 * smoothstep(-0.2, -0.9, n.y) + 0.16 * (tf - 0.3));
    } else if (part < 1.5) { c = mix(c, DUSK, 0.18 * smoothstep(0.35, 0.33, p.y) + 0.12 * (tf - 0.3)); q = vec2(ax, p.y); float f = step(0.215, p.z), side = step(0.185, p.z);
      // (over and under the ring on the brow, a slim flame; a stroke over each eye; three on the cheek)
      m = f * max(1.0 - smoothstep(-0.0005, 0.0005, ax + 0.0006 - 0.0036 * pow(max(0.0, sin(3.14159 * clamp((p.y - 0.4155) / 0.015, 0.0, 1.0))), 1.2)), max(1.0 - smoothstep(-0.0005, 0.0005, ax + 0.0006 - 0.0038 * pow(max(0.0, sin(3.14159 * clamp((p.y - 0.379) / 0.0155, 0.0, 1.0))), 1.2)), max(brush(q, vec2(0.0125, 0.403), vec2(0.004, 0.3875), 0.0022, 0.0014), brush(q, vec2(0.0185, 0.3895), vec2(0.0355, 0.4015), 0.0042, 0.0019))));
      m = max(m, side * max(brush(q, vec2(0.0355, 0.3565), vec2(0.0535, 0.3625), 0.0012, 0.0019), max(brush(q, vec2(0.036, 0.3515), vec2(0.0505, 0.3535), 0.0008, 0.0016), brush(q, vec2(0.0345, 0.347), vec2(0.0445, 0.3458), 0.0004, 0.0012))));
      vec2 al = mat2(0.95, -0.31, 0.31, 0.95) * (q - vec2(${EYE[0] + 0.002}, ${EYE[1] + 0.001})); al /= ${EYE[2]}; float t = clamp((al.x + 1.1) / 2.9, 0.0, 1.0), hi = 2.6 * sqrt(t) * (1.0 - t) * 0.76, y = al.y - 0.62 * t * t * t; hi *= y < 0.0 ? 0.74 : 1.0; hi *= mix(1.0, 0.42 * smoothstep(0.4, 0.8, t), p.x < 0.0 ? uShut.x : uShut.y); // (an almond of black behind the eye, drawn out to a point: lid, line and wing are one shape)
      float liner = (1.0 - smoothstep(-0.02, 0.02, abs(y) - hi)) * step(0.001, t) * step(t, 0.999);
      c = mix(c, DARK, liner * step(0.218, p.z));
      // (the mouth, shut: a line pressed into the clay, dark under the nose and lost in the cheek)
      { float w = ax / 0.024, y = p.y - (0.3478 + 0.0034 * w * w - 0.0009 * (1.0 - smoothstep(0.0, 0.16, w))), on = step(0.235, p.z) * step(p.y, 0.357); c *= 1.0 - on * (0.62 * (1.0 - 0.75 * w) * smoothstep(1.0, 0.75, w) * smoothstep(0.0011, 0.0002, abs(y)) + 0.13 * smoothstep(1.0, 0.4, w) * smoothstep(0.004, 0.0, -y) * step(y, 0.0)); }
    } return mix(c, RED, m); }`;
const FINE = '#include <opaque_fragment>\n gl_FragColor.a = 1.5;'; // (told to the ink pass, post/ink.js, as leaves are: a full line round every lock broke up into dots)
const SHINE = '{ float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)))), 2.8); totalEmissiveRadiance += vec3(0.35, 0.85, 1.0) * 1.4 * smoothstep(-0.05, 0.0, turn) * step(0.004, uG); totalEmissiveRadiance += diffuseColor.rgb * (0.07 + 0.2 * rim * (0.4 + 0.6 * vS)); }';
export function furMat({ uBlush = { value: 0 }, cheek = [9, 9, 9], ring = V(9, 9, 9), off = V(), part = 2, at = -1 } = {}) {
  const m = base({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 }); m.name = 'fur';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: LIFE.uT, uBlush, uCheek: { value: V(...cheek) }, uRing: { value: ring }, uOff: { value: off }, uPart: { value: part }, uG: FORM.uG, uShut: SHUT, uAt: { value: at } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFl; attribute float aShell; attribute vec4 aHair; uniform float uT; uniform vec3 uOff; varying float vS, vHl; varying vec3 vB, vN2;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { vS = aShell; vB = position + uOff; vN2 = normal; vHl = aHair.w; vFl = aHair.xyz; vec3 fl = aHair.xyz;
        #ifdef USE_SKINNING
          fl = (skinMatrix * vec4(fl, 0.0)).xyz;
        #endif
          fl.x += 0.08 * sin(uT * 1.7 + vB.z * 30.0) * aShell; transformed += (normalize(objectNormal) * (1.0 - 0.4 * aShell) + fl * aShell) * aHair.w * aShell; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS, vHl; varying vec3 vB, vN2, vFl; uniform float uBlush, uPart, uAt, uT; uniform vec3 uCheek, uRing;\n' + STRANDS + PATTERN + TURN)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float turn = turned(uAt < 0.0 ? bodyAt(vB) : uAt, vB * 60.0); if (turn > 0.0) discard;
        if (uPart < 1.5) diffuseColor.rgb *= coatAt(vB, normalize(vN2), uPart, 0.5);
        float rg = abs(length((vB - uRing) * vec3(1.0, 1.0, 0.8)) - 0.0076), aa = fwidth(rg); diffuseColor.rgb = mix(vec3(${RED}), diffuseColor.rgb, smoothstep(0.0017 - aa, 0.0017 + aa, rg));
        { vec2 e = vec2(abs(vB.x) - ${EYE[0]}, vB.y - ${EYE[1]}); e.y -= e.x * 0.22; float l = length(e * vec2(0.72, 1.12)) / ${EYE[2]}; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.6, 0.68), step(0.225, vB.z) * 0.7 * smoothstep(1.0, 0.86, l)); } // (a shade in the socket)
        { vec3 b = vec3(abs(vB.x), vB.yz) - uCheek; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.24, 0.22), uBlush * 0.5 * step(0.2, vB.z) * (1.0 - smoothstep(0.004, 0.0165, length(b * vec3(1.0, 1.55, 0.5))))); }`)
      .replace('#include <emissivemap_fragment>', SHINE + '{ totalEmissiveRadiance += vec3(0.8, 0.012, 0.02) * (1.0 - smoothstep(0.0008, 0.0021, abs(length((vB - uRing) * vec3(1.0, 1.0, 0.8)) - 0.0076))) * (0.3 + 0.2 * sin(uT * 1.5)); }'); // (the ring on its brow burns low)
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', FINE);
  }; m.customProgramCacheKey = () => 'eden-silk'; return m;
}
// a skin with its layers. hair: the way it is combed, and how long, for each point; more: whatever else the points carry
export function furGeo({ P, N, C, I }, hair, off = [0, 0, 0]) {
  const g = new THREE.InstancedBufferGeometry(), n = COATS(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(P, (q, i) => q - off[i % 3]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aHair', new THREE.Float32BufferAttribute(hair, 4)); g.setIndex(I);
  g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => i / Math.max(1, n - 1))), 1)); g.instanceCount = n; return g;
}
// (further off, fewer layers do)
const _p = V(); export function thin(m, each = 1) { const n = COATS(), g = m.geometry; m.onBeforeRender = (r, sc, cam) => { const d = _p.setFromMatrixPosition(m.matrixWorld).distanceTo(cam.position); g.instanceCount = each * Math.min(n, d < 3.2 ? n : d < 7 ? Math.ceil(n * 0.55) : 3); }; return m; }
// how the body wears it
export function dressed(S) {
  const n = S.P.length / 3, C = plain(n), H = new Float32Array(n * 4), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    if (i >= S.nb) { H.set([0.2, -1, 0.1, 0.0021], i * 4); C.set(S.K.slice((i - S.nb) * 3, (i - S.nb) * 3 + 3), i * 3); continue; } // (the mane is carved: only a down on it)
    const [x, y, z] = [S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]], ny = S.N[i * 3 + 1], s = Math.sign(x) || 1, mane = Math.max(sm(0.07, 0.12, z) * sm(0.17, 0.23, y), sm(0.27, 0.31, y)), front = sm(0.1, 0.155, z), leg = sm(0.205, 0.115, y);
    const L = mix(mix(0.005, 0.0052, mane), mix(0.0016, 0.0034, sm(0.03, 0.15, y)), leg), w = leg > 0.5 ? [0, -1, -0.25] : [s * 0.25 * mane, mix(-0.45, -1, Math.max(mane * 0.7, front)), mix(-1, 0.1, front * mane)];
    H.set([...w, L], i * 4); const d = 0.012, o = sm(-0.05, 0.8, S.F(x + S.N[i * 3] * d, y + ny * d, z + S.N[i * 3 + 2] * d) / d); c.copy(CREASE).lerp(WHITE, mix(0.42, 1, o)).toArray(C, i * 3); // (dusk in the folds of it)
  }
  return { col: C, hair: H };
}

// ---------------------------------------------------------------- the tails
// one of them laid out straight, a skin of rings: x across it, y through it, in metres; z how far along (0 .. 1)
const LEN = 0.74, THICK = 0.76;
export function brushGeo() {
  const nu = lean() ? 26 : 56, nv = lean() ? 25 : 60, P = [], N = [], A = [], I = [], g = new THREE.InstancedBufferGeometry(), T = Math.PI * 2, n = COATS();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, a = (j / nv - (0.9 * u + 0.16 * Math.sin(u * 7)) / 5) * T, at = (q, h, k = 0.165) => { const w = Math.max(0.0008, breadth(h) * 0.98) * (1 - k * groove(q / T, h)); return V(Math.cos(q) * w, Math.sin(q) * w * THICK, h * LEN); }, p = at(a, u), v = at(a + 0.02, u, 0.12).sub(at(a - 0.02, u, 0.12)).cross(at(a, Math.min(1, u + 0.006), 0.12).sub(at(a, Math.max(0, u - 0.006), 0.12))).normalize(); P.push(p.x, p.y, u); N.push(v.x, v.y, v.z); A.push(a, 0.0045 + 0.0085 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.8)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * (nv + 1) + j, d = q + nv + 1; I.push(q, d, q + 1, q + 1, d, d + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aOn', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
  const sh = [], wh = []; for (let l = 0; l < n; l++) for (let k = 0; k < TAILS; k++) { sh.push(l / Math.max(1, n - 1)); wh.push(k); } g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(sh), 1)); g.setAttribute('aTail', new THREE.InstancedBufferAttribute(new Float32Array(wh), 1)); g.instanceCount = sh.length;
  g.boundingSphere = new THREE.Sphere(V(0, 0.3, -0.25), 1.1); return g;
}
// aOn: how far round it, and how long the hair is there. The colours meet in points, as tufts of the one lie over the other
export function brushMat(tails) {
  const m = base({ side: THREE.DoubleSide, roughness: 0.5, envMapIntensity: 0.8 }); m.name = 'tails';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tails, { uG: FORM.uG });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOn; attribute float aShell; varying vec2 vOn; varying float vS; varying vec3 vAt;' + TAIL_GLSL)
      .replace('#include <beginnormal_vertex>', 'layTail(position); vOn = aOn; vS = aShell; vAt = vec3(position.x, position.z, aTail); vec3 objectNormal = normalize(tN * normal.x + tM * normal.y + tT * normal.z);').replace('#include <begin_vertex>', 'vec3 transformed = tC + tR + (objectNormal * (1.0 - 0.45 * aShell) + tT * 1.1 * aShell) * aOn.y * aShell;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn; varying float vS; varying vec3 vAt; \n' + STRANDS + TURN + GROOVE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float turn = turned(0.5 + 0.44 * vAt.y, vec3(vAt.x + vAt.z * 0.31, vAt.y * 0.74, 0.0) * 60.0); if (turn > 0.0) discard;
        { float a = vOn.x / 6.28319, u = vAt.y, g = groove(a, u), f1 = abs(fract(a * 6.0 + 0.5 * u) - 0.5) * 2.0, f2 = abs(fract(a * 17.0 + 0.8 * u) - 0.5) * 2.0, z = u + 0.13 * f1 * f1 + 0.035 * f2 - 0.05, aa = fwidth(z) * 0.7 + 0.001;
          // (white, dusk down in the grooves and at the root; the tip dipped in crimson, which runs back between the locks in long points)
          vec3 c = mix(vec3(0.9, 0.885, 0.9), vec3(0.5, 0.44, 0.58), 0.75 * g + 0.45 * smoothstep(0.3, 0.02, u)); c = mix(c, vec3(0.56, 0.012, 0.024) * (1.0 - 0.45 * g) * (0.82 + 0.3 * smoothstep(0.7, 1.0, u)), smoothstep(0.725 - aa, 0.725 + aa, z)); diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', SHINE);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', FINE);
  }; m.customProgramCacheKey = () => 'eden-brush'; return m;
}
