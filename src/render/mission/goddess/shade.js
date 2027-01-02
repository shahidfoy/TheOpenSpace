import * as THREE from 'three';
import { GLSL } from './face.js';

// HOW A GREAT ONE IS DRAWN (goddess.js): painted light, as the sculpted ones have it, whatever the street's own is.
// what a thing is made of: 0 cloth, 1 skin, 2 hair, 3 metal, 4 light, 5 drawn flat (the eyes, the lines of the face), 6 paper, 7 pearl, 8 her face, 9 her irises
// What is a design's own: glsl, pieces of shader, and tone, its colours. Both may leave things out.
// glsl.face   must have: vec3 paintFace(vec3 q, vec3 tx, float crack, float frown, inout float lit)   q: metres from the head bone, x to its left, y up, z ahead; tx: VRoid's picture, of which only the shading (tx.g) is of use; lit: how far it shines by itself
//             and: vec3 paintIris(vec2 p, float wild, inout float lit)      p: from the middle of the iris, 1 at its edge, which is where glsl.iris has it: [x, y, radius] (face.js measure())
// glsl.skin   vec3 paintSkin(vec3 q, vec3 tx): the hands, the neck, and the back of the head
// glsl.robe   vec3 robe(vec3 p): what is painted on the top it wears, over the chest: p in metres, x to its left, z ahead; uAt.x is the height of the neck, uAt.y of the waist
// in all of them: uT seconds, uHeat 0 to 1.6 (it winds up), uPh the phase it is in (0 to 3, moving slowly from one to the next), seg() and line() (face.js), n3() noise
export const TONE = {
  lining: ['vec3(0.08, 0.07, 0.1)', 'vec3(0.04, 0.035, 0.06)'], skin: ['vec3(0.56, 0.43, 0.56)', 'vec3(1.0, 0.975, 0.97)', 'vec3(0.06, 0.0, 0.012)'], // (skin: in shade, in light, and where they meet)
  hair: ['vec3(0.2, 0.18, 0.24)', 'vec3(0.3, 0.27, 0.34)'], metal: ['vec3(0.24, 0.15, 0.13)', 'vec3(0.94, 0.84, 0.62)'], light: 'vec3(1.0, 0.9, 0.8)', cloth: ['vec3(0.4, 0.3, 0.5)', 'vec3(0.1, 0.1, 0.12)'], // (hair: its shine, and at the tips; metal: shade, glint; cloth: shade, sheen)
  rim: ['vec3(0.1, 0.08, 0.1)', 'vec3(0.2, 0.18, 0.22)', 'vec3(0.3, 0.27, 0.32)'], lit: ['vec3(0.9, 0.8, 0.6)', 'vec3(1.0, 0.8, 0.5)'], // (rim: the light along its edges, on skin, hair and all else; lit: what shines in the eyes, and what is painted on and shines)
  ice: 'vec3(0.3, 0.72, 0.98)', mark: 'vec3(0.95, 0.16, 0.55)', hurt: 'vec3(0.95, 0.84, 0.82)', ink: 'vec3(0.03, 0.006, 0.022)',
};
const PLAIN = { iris: [0.0385, 0.0584, 0.0152], skin: 'vec3 paintSkin(vec3 q, vec3 tx){ return vec3(0.88, 0.83, 0.85) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.05), 0.8); }', robe: 'vec3 robe(vec3 p){ return vec3(0.02, 0.018, 0.024); }',
  face: 'vec3 paintFace(vec3 q, vec3 tx, float crack, float frown, inout float lit){ return tx; } vec3 paintIris(vec2 p, float wild, inout float lit){ float r = length(p); return mix(vec3(0.9, 0.6, 0.2), vec3(0.03), step(r, 0.35) + step(0.85, r)); }' };
const n = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
export const C = (x) => new THREE.Color(x);
const VERT = (ink, own) => `#include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  uniform float uInk, uWide; uniform vec3 uHead; varying vec3 vN, vV, vP, vW, vC, vH; varying vec2 vUvs; flat varying float vK; ${own ? 'attribute vec3 color; attribute float aK;' : 'uniform float uKind;'}
  void main(){
    vec3 transformed = position, objectNormal = normal; vUvs = uv; ${own ? 'vC = color; vK = aK;' : 'vC = vec3(1.0); vK = uKind;'} vP = position;
    #include <morphtarget_vertex>
    transformed += objectNormal * uWide;
    #ifdef USE_SKINNING
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
    #endif
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vW = normalize(mat3(modelMatrix) * objectNormal);
    vH = mv.xyz - (viewMatrix * vec4(uHead, 1.0)).xyz;
    ${ink ? 'mv.xyz += vN * uInk * clamp(-mv.z * 0.0011, 0.003, 0.03) * (1.0 - 2.45 * fract(vK + 0.01));' : ''}
    vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const NOISE = 'float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); } float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); } float goes(vec3 p, float k){ return n3(p * 38.0) * 0.7 + h(floor(p * 160.0)) * 0.3 - k * 1.02; }';
const FRAG = (G, c) => `uniform vec3 uCol, uTint; uniform sampler2D uMap; uniform float uT, uFlash, uIce, uMark, uGone, uHeat, uCut, uSee, uRobe; uniform vec4 uAt; uniform vec3 uBone; uniform float uCrack, uFrown, uWild, uPh; varying vec3 vN, vV, vP, vW, vC, vH; varying vec2 vUvs; flat varying float vK; ${NOISE} ${GLSL} ${G.face}
  ${G.robe}
  ${G.skin}
  void main(){
    if (uGone > 0.001 && goes(vP, uGone) < 0.0) discard; int k = int(vK + 0.5); float lit = 0.0; if (k == 10) { if (!gl_FrontFacing) discard; k = 5; }
    vec4 tx = texture2D(uMap, vUvs); if (tx.a < uCut) discard; float alpha = uSee > 0.5 ? tx.a : 1.0;
    vec3 base = tx.rgb * vC * uTint, q = vec3(uBone.x - vP.x, vP.y - uBone.y, uBone.z - vP.z); if (uRobe > 0.5) base = robe(vec3(-vP.x, vP.y, -vP.z)) * mix(0.8, 1.0, tx.g);
    vec3 n = normalize(vN), v = normalize(vV), w = normalize(vW); bool back = !gl_FrontFacing; if (back) { n = -n; w = -w; if (k == 0 && uRobe < 0.5) base = mix(${c.lining[0]}, ${c.lining[1]}, 0.5 + 0.5 * sin(vP.y * 3.0)); }
    if (k == 8) base = paintFace(q, tx.rgb, uCrack, uFrown, lit); if (k == 1) base = paintSkin(q, tx.rgb);
    if (k == 9) base = paintIris(vec2(abs(q.x) - ${n(G.iris[0])}, q.y - ${n(G.iris[1])}) / ${n(G.iris[2])} * vec2(sign(q.x), 1.0), uWild, lit);
    vec3 K = normalize(vec3(-0.45, 0.62, 0.64)), hn = normalize(vH); float hot = clamp(uHeat, 0.0, 1.6), f = 1.0 - max(0.0, dot(n, v));
    if (uRobe > 0.5) n = normalize(vec3(n.x, n.y * 0.25, n.z + 0.2)); if (k == 8) n = normalize(mix(n, hn, 0.62)); if (k == 2) n = normalize(mix(n, hn, 0.5 * smoothstep(1.0, 0.45, length(vH))));
    float l = dot(n, K) * 0.72 + w.y * 0.22, aa = fwidth(l) * 0.7 + 0.008, t1 = smoothstep(-0.06 - aa, -0.06 + aa, l), t2 = smoothstep(0.34 - aa, 0.34 + aa, l); vec3 c;
    if (k == 1 || k == 8) { float s = smoothstep(0.02, k == 8 ? 0.2 : 0.14, l); c = base * mix(${c.skin[0]}, ${c.skin[1]}, s); c += ${c.skin[2]} * s * (1.0 - s) * 2.0; c *= 0.9; }
    else if (k == 5 || k == 9) c = base * 0.95;
    else if (k == 2) { float g = tx.g * 3.0; c = base * mix(0.5, 1.0, t1); float r = dot(n, normalize(v + vec3(-0.35, 0.95, 0.25))), s = smoothstep(0.86, 0.97, r + (g - 0.3) * 0.05); c += mix(${c.hair[0]}, ${c.hair[1]}, vUvs.y < 0.3 ? 1.0 : 0.0) * s * (0.5 + g) * (0.35 + 0.65 * t1); }
    else if (k == 3) { float b = n.y * 0.75 + n.x * 0.35 + 0.1 * sin(vP.y * 60.0); c = base * mix(${c.metal[0]}, vec3(0.66), smoothstep(-0.28, -0.2, b)); c = mix(c, base * 1.15 + 0.03, smoothstep(0.22, 0.27, b)); c = mix(c, ${c.metal[1]} * max(0.25, base.r), smoothstep(0.55, 0.62, b) * (1.0 - smoothstep(0.78, 0.84, b))); }
    else if (k == 4) c = mix(base, mix(base, ${c.light}, 0.35) * 1.3, smoothstep(0.35, 0.9, 1.0 - f)) * (0.9 + 0.12 * sin(uT * 3.0 + vP.y * 12.0)) * (0.95 + 0.9 * hot);
    else if (k == 7) { c = base * mix(vec3(0.5, 0.4, 0.5), vec3(1.0), t1) * 0.85; c += vec3(0.7) * smoothstep(0.94, 0.96, dot(n, normalize(v + K))); }
    else { c = base * mix(${c.cloth[0]}, vec3(0.74), t1); c = mix(c, base, t2); // (lacquer and silk: a cold sheen along the folds)
      float s = pow(max(0.0, dot(n, normalize(v + K))), k == 6 ? 26.0 : 12.0); c += ${c.cloth[1]} * s * (k == 6 ? 1.0 : 0.5); }
    // her edges, always lit: she stands against the night
    if (k != 4 && k != 5 && k != 9) { float e = smoothstep(0.5, 0.95, f), h = smoothstep(0.66, 0.74, f) * (0.4 + 0.6 * smoothstep(-0.3, 0.5, n.y)); c += (k == 1 || k == 8 ? ${c.rim[0]} : k == 2 ? ${c.rim[1]} : ${c.rim[2]}) * (k == 0 ? e * 0.3 + h * 0.42 : e * 0.35 + h * 0.8) * (1.0 + hot * 0.5); }
    if (k == 0 || k == 6) c += uCol * hot * 0.025 * (0.5 + 0.5 * sin(uT * 3.0 - vP.y * 9.0)); c += lit * (k == 9 ? base * ${c.lit[0]} : ${c.lit[1]});
    c = mix(c, ${c.ice} * (0.3 + 0.5 * t1 + 0.5 * t2 + 1.1 * step(0.68, f)) * mix(0.12 + 1.5 * dot(c, vec3(0.3, 0.5, 0.2)), 1.0, smoothstep(0.12, 0.3, uIce)), uIce * mix(2.2, 0.85, smoothstep(0.12, 0.3, uIce))); // (slowed, not frozen: her darks stay dark. A breath of pale blue over a black coat made mist of it)
    c += ${c.mark} * uMark * (0.1 + 0.75 * smoothstep(0.35, 0.95, f)) * (0.8 + 0.2 * sin(uT * 9.0)); c = mix(c, c * 0.45 + ${c.hurt}, min(1.0, uFlash * 1.4)); // (marked: lit from her edges, and her line of ink turns to light; hit: all pale, and still herself)
    if (uGone > 0.001) c += uCol * 2.6 * (1.0 - smoothstep(0.0, 0.07, goes(vP, uGone)));
    gl_FragColor = vec4(c, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const LINE = (c) => `uniform vec3 uCol; uniform vec4 uAt; uniform sampler2D uMap; uniform float uT, uGone, uIce, uMark, uCut, uRobe; varying vec3 vP; varying vec2 vUvs; flat varying float vK; ${NOISE} void main(){ if (vK > 9.5) discard; if (uGone > 0.001 && goes(vP, uGone) < 0.0) discard; if (uCut > 0.0 && texture2D(uMap, vUvs).a < uCut || uRobe > 0.5 && vP.y > uAt.x - 0.05) discard; gl_FragColor = vec4(mix(${c.ink}, vec3(0.05, 0.2, 0.35), uIce) + vec3(1.5, 0.3, 0.85) * uMark * (0.8 + 0.2 * sin(uT * 9.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// lookOf(design) → look(uniforms, …) → { m, ink }. own: colours and materials come with every corner (what is made here); else one of the VRoid's, whose picture it takes
export function lookOf({ glsl, tone = {} }) { const f = FRAG({ ...PLAIN, ...glsl }, { ...TONE, ...tone }), l = LINE({ ...TONE, ...tone }); return function look(U, { own = false, kind = 0, map, cut = 0, see = 0, tint = 0xffffff, wide = 0, robe = 0, both = true, lift = 0 } = {}) {
  const u = { ...U, uMap: { value: map }, uKind: { value: kind }, uCut: { value: cut }, uSee: { value: see }, uTint: { value: C(tint) }, uWide: { value: wide }, uRobe: { value: robe }, uInk: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT(false, own), fragmentShader: f, side: both ? THREE.DoubleSide : THREE.FrontSide, transparent: see > 0, depthWrite: see === 0 }); m.name = 'goddess'; if (lift) { m.polygonOffset = true; m.polygonOffsetFactor = -lift; m.polygonOffsetUnits = -lift; }
  const ink = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT(true, own), fragmentShader: l, side: THREE.BackSide }); ink.name = 'goddess-ink'; return { m, ink };
}; }
