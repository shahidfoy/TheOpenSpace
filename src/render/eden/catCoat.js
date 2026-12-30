import * as THREE from 'three';
import { lean } from '../lean.js';
import { LIFE } from './life.js';

export const FINE = '#include <opaque_fragment>\n gl_FragColor.a = 1.5;'; // (told to the ink pass, post/ink.js, as leaves are: a full line round every hair broke up into dots)
// WHAT A CAT WEARS: its coat, its markings, its ears and the soles of its feet (fauna.js has the shape under it all).
// The coat is real strands in thin layers, each lying the way it is combed, light at the tip and dark at the root, with a sheen that
// runs across them. The markings are drawn strand by strand, so their edges are feathered as a real coat's are.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// THE LIP. A cat's mouth is the lower edge of its two whisker pads: down from the groove under the nose, out beneath each pad and up
// a little at the corner. The head is cut along it and the jaw closes against it; there is no line drawn. x: how far from the middle
export const lipY = (x) => { const a = Math.abs(x); return a < 0.0085 ? 0.3478 + 0.0036 * (1 - a / 0.0085) ** 1.6 : 0.3478 + 0.0075 * ((a - 0.0085) / 0.011) ** 1.7; };
export const MUZZLE = [[0, 0.3435, 0.2625], [0.0232, 0.0155, 0.0245]]; // (what of the head opens: an egg, middle and half-sizes; below the lip it is the jaw's)
const LIP = 'float lipY(float a){ return 0.3478 + 0.0036 * pow(max(1.0 - a / 0.0085, 1e-4), 1.6) + 0.0075 * pow(max((a - 0.0085) / 0.011, 1e-4), 1.7); }';

// the markings, at a place on the body as it stands: x how much of the first colour, y how much of the second. kind: 1 a tabby, 2 a calico
const MARKS = `
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float blob(vec3 p, vec3 c, vec3 r){ return smoothstep(1.08, 0.94, length((p - c) / r) + (n3(p * 60.0) - 0.5) * 0.35); }
  vec2 marks(vec3 p, float kind){ float ax = abs(p.x); bool head = p.y > 0.318 && p.z > 0.155, tail = p.z < -0.2 && p.y > 0.2; if (kind < 0.5) return vec2(0.0);
    if (kind < 1.5) { float m = 0.0;
      if (tail) { float u = (-0.18 - p.z) / 0.35; m = max(smoothstep(0.15, 0.4, sin(u * 40.0 + 0.6)), smoothstep(0.86, 0.9, u)); }
      else if (head) { float up = smoothstep(0.388, 0.397, p.y), s = sin(ax * 330.0 + 1.35 + (0.235 - p.z) * 10.0 * ax * 20.0); m = smoothstep(0.35, 0.6, s) * up; // (the M on its brow, running back between the ears)
        float c = p.y - (ax - 0.04) * 0.55 - 0.374; m = max(m, smoothstep(0.036, 0.042, ax) * max(smoothstep(0.0032, 0.0018, abs(c)), smoothstep(0.003, 0.0016, abs(c + 0.0135)))); } // (two strokes from the corner of the eye)
      else { float w = 2.0 * sin(p.y * 24.0 + p.z * 9.0) + (n3(p * 22.0) - 0.5) * 2.2, s = sin(p.z * 118.0 + ax * 14.0 + w), flank = smoothstep(0.182, 0.212, p.y + smoothstep(0.03, 0.055, ax) * 0.03) * smoothstep(0.125, 0.1, p.z); m = smoothstep(0.3, 0.55, s + (n3(p * 45.0) - 0.5) * 0.5) * flank;
        m = max(m, smoothstep(0.011, 0.007, ax) * smoothstep(0.265, 0.28, p.y) * smoothstep(0.12, 0.09, p.z)); // (down its back)
        m = max(m, smoothstep(0.4, 0.62, sin(p.y * 205.0 + p.z * 22.0)) * smoothstep(0.2, 0.17, p.y) * smoothstep(0.052, 0.062, p.y)); }
      return vec2(m, 0.0); }
    float a, b;
    if (head) { a = blob(p, vec3(0.043, 0.405, 0.225), vec3(0.036, 0.042, 0.062)); b = blob(p, vec3(-0.046, 0.402, 0.222), vec3(0.034, 0.047, 0.062)); }
    else if (tail) { float u = (-0.18 - p.z) / 0.35; a = smoothstep(0.02, 0.0, abs(u - 0.32) - 0.13 + (n3(p * 50.0) - 0.5) * 0.06); b = smoothstep(0.6, 0.63, u + (n3(p * 50.0) - 0.5) * 0.08); }
    else { a = max(blob(p, vec3(0.05, 0.27, 0.01), vec3(0.05, 0.06, 0.062)), max(blob(p, vec3(-0.045, 0.27, -0.12), vec3(0.052, 0.07, 0.05)), blob(p, vec3(0.05, 0.16, 0.12), vec3(0.03, 0.035, 0.03)))); b = max(blob(p, vec3(0.045, 0.265, -0.13), vec3(0.05, 0.07, 0.048)), max(blob(p, vec3(-0.05, 0.28, 0.02), vec3(0.045, 0.05, 0.05)), blob(p, vec3(-0.05, 0.15, -0.11), vec3(0.035, 0.03, 0.03)))); }
    return vec2(a, b); }`;
// C: { kind, mark, mark2, sheen, glow }: which markings and their colours, the colour of the light that runs over it, how light it is of itself
export function catMat({ uBlush, uGrin, part = 0, at = null, C = {}, side = THREE.FrontSide }) {
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side }); coat.name = 'fur'; const col = (h) => ({ value: new THREE.Color(h || '#000000') });
  coat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: LIFE.uT, uBlush: uBlush || { value: 0 }, uGrin: uGrin || { value: 0 }, uPart: { value: part }, uAt: { value: at || V() }, uHoleAt: { value: V(...MUZZLE[0]) }, uHole: { value: V(...MUZZLE[1]) }, uCheek: { value: V(0.0355, 0.3545, 0.256) }, uKind: { value: C.kind || 0 }, uM1: col(C.mark), uM2: col(C.mark2), uSheen: col(C.sheen || '#ffffff'), uGlow: { value: C.glow ?? 0.06 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShell; attribute vec4 aHair; uniform float uT; varying float vS; varying vec3 vB, vN2, vFl, vTan; varying float vHl;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { vS = aShell; vB = position; vN2 = normal; vHl = aHair.w; vFl = aHair.xyz; vec3 fl = aHair.xyz;
        #ifdef USE_SKINNING
          fl = (skinMatrix * vec4(fl, 0.0)).xyz;
        #endif
          vTan = (modelViewMatrix * vec4(fl, 0.0)).xyz; fl.x += 0.10 * sin(uT * 1.7 + vB.z * 30.0) * aShell; transformed += (normalize(objectNormal) * (1.0 - 0.5 * aShell) + fl * aShell) * aHair.w * aShell; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vS, vHl; varying vec3 vB, vN2, vFl, vTan; uniform float uBlush, uGrin, uPart, uKind, uGlow; uniform vec3 uAt, uCheek, uHoleAt, uHole, uM1, uM2, uSheen;\n float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }\n ${LIP}${MARKS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // (part 1, the head: what is under the lip is the jaw's. part 2, the jaw: it ends at the lip. Both are bare and dark at the very edge)
        vec3 mp = vB + uAt; float ma = abs(mp.x), me = length((mp - uHoleAt) / uHole), ml = mp.y - lipY(ma), seam = 1.0, soft = 1.0;
        if (uPart > 0.5 && mp.z > 0.225) { float s = uPart > 1.5 ? -ml : ml; if (me < 1.0 && s < 0.0004 && (uPart < 1.5 || vS > 0.0)) discard; if (vS > 0.0 && me < 1.03 && abs(ml) < 0.0009) discard;
          if (uPart < 1.5 && vS > 0.3 && me < 1.15 && ml < 0.003) discard; if (uPart < 1.5 && vS > 0.0 && me < 1.7 && mp.z < 0.25 && ma < 0.022) discard; // (nor does the throat's coat stand up into the mouth)
          float in1 = 1.0 - smoothstep(0.98, 1.04, me); seam = mix(1.0, smoothstep(0.0005, 0.0011, abs(ml)), in1); soft = mix(1.0, mix(0.66, 1.0, smoothstep(0.0, 0.0065, abs(ml))), in1);
          if (uPart < 1.5) { float g = smoothstep(0.0010, 0.0005, ma) * step(0.0, ml) * smoothstep(0.3605, 0.3595, mp.y) * step(0.262, mp.z); seam *= 1.0 - g; if (g > 0.4 && vS > 0.0) discard; soft *= mix(0.74, 1.0, max(smoothstep(0.0, 0.0045, ma), smoothstep(0.3595, 0.362, mp.y))); // (the groove under the nose)
            float fold = smoothstep(0.0014, 0.0006, abs(ml)) * step(0.985, me) * smoothstep(0.0175 + 0.0045 * uGrin, 0.0165 + 0.004 * uGrin, ma); seam *= 1.0 - fold * step(0.011, ma) * smoothstep(0.02, 0.2, uGrin); } } // (and smiling, the corner folds up into the cheek)
        // (a strand: a cell drawn out long, the way the hair lies there. On the head it all runs out from the nose)
        bool onHead = vB.y > 0.318 && vB.z > 0.155; vec3 n0 = normalize(vN2), p0 = onHead ? vB - vec3(0.0, 0.36, 0.285) : vB, f0 = vFl - n0 * dot(vFl, n0); f0 = normalize(f0 + 1e-5);
        float dist = length(vViewPosition), dens = 560.0 / exp2(clamp(floor(log2(max(dist, 0.01) / 0.85)), 0.0, 4.0)); vec3 q = (p0 - f0 * dot(p0, f0) * 0.8) * dens, c = floor(q), f = fract(q) - 0.5; float rn = h31(c), tall = 0.42 + 0.58 * h31(c + 17.0); { vec3 lk = fract(q / 5.0) - 0.5; tall *= mix(1.0, 1.12 - 1.1 * dot(lk, lk), 0.8); } // (longest at the heart of a lock, so that it comes to a point)
        f += (vec3(h31(c + 3.0), h31(c + 5.0), h31(c + 9.0)) - 0.5) * 0.45;
        if (vS > 0.0) { if (vS > tall || vHl < 0.0008) discard; if (length(f) > 0.68 * (1.0 - 0.72 * vS / tall)) discard; }
        vec3 lock = floor(q / vec3(5.0)); float clump = h31(lock + 41.0); // (and strands lie in locks, one a little lighter than the next)
        { vec2 mk = marks(vB + f0 * (rn - 0.5) * 0.011 * smoothstep(0.0, 0.004, vHl), uKind); diffuseColor.rgb = mix(mix(diffuseColor.rgb, uM1, mk.x), uM2, mk.y); }
        diffuseColor.rgb *= mix(1.0, mix(0.64, 1.14, smoothstep(0.0, 0.75, vS)), smoothstep(0.001, 0.007, vHl)) * (0.9 + 0.1 * rn + 0.12 * clump);
        diffuseColor.rgb = mix(vec3(0.035, 0.014, 0.016), diffuseColor.rgb * soft, seam);
        { vec3 b = vec3(abs(vB.x), vB.yz) - uCheek; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.16, 0.2), uBlush * 0.8 * step(0.2, vB.z) * (1.0 - smoothstep(0.004, 0.0165, length(b * vec3(1.0, 1.55, 0.5))))); }`)
      .replace('#include <emissivemap_fragment>', `{ vec3 vd = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0.25, 1.0, 0.35, 0.0)).xyz), hv = normalize(vd + up), tn = normalize(vTan + 1e-5); float rim = pow(1.0 - abs(dot(normalize(vNormal), vd)), 2.6), th = dot(tn, hv), sh = pow(max(0.0, 1.0 - th * th), 26.0) * smoothstep(-0.1, 0.5, dot(normalize(vNormal), up));
        totalEmissiveRadiance += diffuseColor.rgb * (uGlow + rim * 0.6 * (0.3 + 0.7 * vS)) + uSheen * sh * smoothstep(0.1, 0.8, vS) * 0.1 * (0.5 + rn) * smoothstep(0.001, 0.006, vHl); }`)
      .replace('#include <opaque_fragment>', FINE);
  };
  coat.customProgramCacheKey = () => 'eden-cat'; return coat;
}

// AN EAR: a cup of two skins, furred without and bare and rosy within, its rim soft, its foot spreading into the head, long pale
// hairs growing across the opening from the inner edge. s: which side
export function catEar({ h = 0.058, w = 0.035, back, inner, tuft = '#fff8ee', long = 0, s = 1 }) {
  const P = [], C = [], H = [], I = [], nu = 18, nv = 16, a = new THREE.Color(back), b = new THREE.Color(inner), deep = b.clone().multiplyScalar(0.42), c = new THREE.Color(), foot = 0.24;
  const at = (u, v, inn) => { const k = Math.max(0, v), wide = w * Math.max(0, 1 - k ** 1.75) ** 0.86 * (1 + 0.16 * Math.sin(k * 3)) * (v < 0 ? 1 - v * 0.55 : 1), cup = (1 - u * u) * w * 0.7 * (1 - k * 0.62), th = inn ? 0.0034 * (1 - Math.abs(u) ** 5) * (1 - k ** 6) : 0; return [s * (u * wide + 0.12 * h * k * k), v * h - u * u * h * 0.05 * (1 - k), -cup + th + k * k * h * 0.1]; };
  for (const inn of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = -foot + (1 + foot) * (j / nv), u = (i / nu) * 2 - 1, edge = Math.max(Math.abs(u) ** 3, sm(0.72, 1, v)); P.push(...at(u, v, inn));
    if (inn) { c.copy(b).lerp(deep, sm(0.5, -0.05, v) * (1 - edge)).lerp(a, sm(0.62, 1, edge) * 0.9); H.push(0, 0.5, 0.35, mix(0.0009, 0.0042 + long * 0.004, sm(0.5, 0.95, edge))); } else { c.copy(a); H.push(s * u * 0.2, 0.75, -0.35, mix(0.0042, 0.0062, 1 - Math.max(0, v)) + long * 0.006); } C.push(c.r, c.g, c.b); }
  const m = (nu + 1) * (nv + 1); for (const inn of [0, 1]) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = inn * m + j * (nu + 1) + i, d = q + nu + 1; if (!!inn === s > 0) I.push(q, q + 1, d, q + 1, d + 1, d); else I.push(q, d, q + 1, q + 1, d, d + 1); }
  // the hairs across it: slim blades lying in the cup, one over another, from low on the inner edge up and out, never past the rim
  c.set(tuft); const n = lean() ? 6 : 11; for (let k = 0; k < n; k++) { const q = k / (n - 1), R = (x) => { const y = Math.sin((k + 1) * x) * 43758.5; return y - Math.floor(y); }, u0 = -0.9 + 0.12 * R(12.9), v0 = mix(-0.02, 0.36, q), du = mix(1.15, 0.5, q) * (0.85 + 0.25 * R(37.7)), dv = mix(0.1, 0.34, q) * (0.9 + 0.2 * R(78.2)), o = P.length / 3, S = 6, wd = 0.0017 * (1 + long * 0.35), ctr = (t) => { const [x, y, z] = at(u0 + du * t, v0 + dv * Math.sin(t * 1.4), 1); return [x, y, z + 0.0014 + (k % 3) * 0.0009 + 0.004 * Math.sin(t * 3)]; };
    for (let j = 0; j <= S; j++) { const t = j / S, [x, y, z] = ctr(t), [x1, y1] = ctr(Math.min(1, t + 0.02)), [x2, y2] = ctr(Math.max(0, t - 0.02)), l = Math.hypot(x1 - x2, y1 - y2) || 1, nx = -(y1 - y2) / l, ny = (x1 - x2) / l, r = wd * (1 - t ** 2) * (0.6 + 0.4 * Math.min(1, t * 3)); for (const e of [-1, 0, 1]) { P.push(x + nx * r * e, y + ny * r * e, z + (e ? 0 : 0.0008) * (1 - t)); H.push(0, 1, 0, 0); const g = 0.8 + 0.2 * t; C.push(c.r * g, c.g * g, c.b * g); } }
    for (let j = 0; j < S; j++) for (const e of [0, 1]) { const q1 = o + j * 3 + e, d = q1 + 3; I.push(q1, q1 + 1, d, q1 + 1, d + 1, d); } }
  const g = new THREE.InstancedBufferGeometry(), nl = lean() ? 4 : 9; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aHair', new THREE.Float32BufferAttribute(H, 4)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: nl }, (_, i) => i / (nl - 1))), 1)); g.instanceCount = nl; return g;
}

// the soles: a broad pad and four toes, seen when it lies on its side or reaches up. Middle under the paw, floor at 0
export function beans() {
  const P = [], N = [], I = [], pod = (x, z, rx, rz, ry = 0.0042) => { const g = new THREE.SphereGeometry(1, 12, 8), o = P.length / 3, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)], l = Math.hypot(a / rx, b / ry, c / rz); P.push(x + a * rx, 0.0022 + b * ry, z + c * rz); N.push(a / rx / l, b / ry / l, c / rz / l); } for (const i of g.index.array) I.push(i + o); };
  pod(0, 0, 0.0078, 0.0062); pod(-0.0048, -0.003, 0.0046, 0.0046); pod(0.0048, -0.003, 0.0046, 0.0046); for (const [x, z] of [[-0.0118, 0.0105], [-0.0042, 0.0145], [0.0042, 0.0145], [0.0118, 0.0105]]) pod(x, z, 0.0031, 0.004);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
