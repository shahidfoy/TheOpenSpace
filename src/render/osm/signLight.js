import * as THREE from 'three';
import { vertexPatch, HAZE } from './shading/common.js';

// LIT SIGNS AT NIGHT. A sign's picture is drawn as it is, unlit, so by day it reads clean. After dark the camera opens up
// (earthView look.exposure) and anything near white blooms: the station names were white fog. So a sign gives off less at
// night, its white well under where the bloom starts and its colours kept a little stronger than its white. What does
// glow is a thin line: the tube round a sign's edge and round its letters. The lettering itself stays flat, to be read.
export const NIGHT = { value: 0 }; // 0 day … 1 night, set each frame (osmLayer.js)
// the haze the rest of the street has, for the signs, which are not street materials (they had none: a board a kilometre
// off was as crisp as the one over your head). The street's own values, pointed at once a frame.
const HAZE_U = { uCam: { value: new THREE.Vector3() }, uFog: { value: new THREE.Color() }, uFogK: { value: 0 }, uTime: { value: 0 } };
export function signFrame(U, night) {
  NIGHT.value = night;
  for (const k in HAZE_U) HAZE_U[k].value = U[k].value;
  return night;
}
// the light each kind of sign gives off after dark, before the exposure (1.4 at night; the bloom starts at 0.72)
export const LEVEL = { white: 0.42, colour: 0.72, tube: 1.65 };

function signPatch(sh, vDecl = '', vMain = '') {
  Object.assign(sh.uniforms, HAZE_U, { uSignNight: NIGHT });
  vertexPatch(sh, vDecl, vMain, false);
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', 'uniform float uSignNight; uniform float uTime; uniform vec3 uFog; uniform float uFogK; varying vec3 vPw; varying float vDist;\nvoid main() {')
    .replace('#include <dithering_fragment>', HAZE);
}

// a printed picture that is lit. tube: how bright its pure white burns (a white outline drawn round a name); 0: held
// back like the rest. Cream white (#f4efe2) is the lettering's and stays flat either way.
export function nightSign(mat, keep = 0.42, tube = 0) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r);
    signPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `{ vec3 sc = diffuseColor.rgb; float white = min(sc.r, min(sc.g, sc.b)), k = mix(${(keep * 1.5).toFixed(3)}, ${keep.toFixed(3)}, smoothstep(0.2, 0.8, white));
      ${tube ? `k = mix(k, ${tube.toFixed(3)}, smoothstep(0.9, 0.98, white));` : ''}
      diffuseColor.rgb = sc * mix(1.0, k, uSignNight); }\n#include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => `${key}|night-sign${keep}|${tube}`;
  return mat;
}

// THE STREET'S PRINTED SIGNS (signs.js). Their atlas is drawn in inks, not colours: red where the ground colour goes,
// green the second colour, blue the paper, black the ink and white the tube round the letters. The colours come with
// each sign, so one drawing of "ramen" is pink on Center-gai and orange on Dogenzaka, and the tube can burn while the
// letters inside it stay flat.
//   aGround, aSecond: its two colours; aFace: where on the face (0..1, or -1 on the box's sides), its width and height (m);
//   aLit: how lit (0 a printed board under lamps, 0.5, 1), and its flicker's phase (-1: steady)
export function signMaterial(map) {
  const m = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  m.name = 'street-sign';
  m.onBeforeCompile = (sh) => {
    signPatch(sh, `attribute vec3 aGround; attribute vec3 aSecond; attribute vec4 aFace; attribute vec2 aLit;
      varying vec3 vGround; varying vec3 vSecond; varying vec4 vFace; varying vec2 vLit;`, 'vGround = aGround; vSecond = aSecond; vFace = aFace; vLit = aLit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying vec3 vGround; varying vec3 vSecond; varying vec4 vFace; varying vec2 vLit;\nvoid main() {')
      .replace('#include <map_fragment>', `{
        vec3 t = texture2D(map, vMapUv).rgb;
        float n = uSignNight, tube = min(t.r, min(t.g, t.b)), lit = vLit.x;
        vec3 w = t - tube, ink = vec3(0.0065, 0.0055, 0.0085), paper = vec3(0.9, 0.86, 0.76);
        float bk = max(0.0, 1.0 - dot(w, vec3(1.0)) - tube);
        // round the edge an ink frame with the tube laid down its middle, in metres so a big board's isn't a rope
        vec2 e = min(vFace.xy, 1.0 - vFace.xy) * vFace.zw;
        float sm = min(vFace.z, vFace.w), fr = clamp(sm * 0.07, 0.07, 0.32), rad = fr * 1.6;
        vec2 c = max(rad - e, 0.0);
        float d = min(c.x, c.y) > 0.0 ? rad - length(c) : min(e.x, e.y); // (its corners rounded)
        float aa = fwidth(d) + 1e-4, frame = 1.0 - smoothstep(fr - aa, fr + aa, d), face = step(0.0, vFace.x);
        float hw = clamp(fr * 0.17, 0.018, 0.045), ring = face * clamp((hw + aa * 0.5 - abs(d - fr * 0.5)) / aa, 0.0, 1.0) * min(1.0, 2.0 * hw / aa);
        vec3 flat_ = vGround * w.r + vSecond * w.g;
        vec3 hue = mix(vSecond, vec3(1.0), 0.22);
        // a tired tube drops out for a blink and comes back, twice in quick succession, every few seconds
        float beat = 4.0 + 5.0 * fract(vLit.y * 7.3), ft = fract(uTime / beat + vLit.y) * beat;
        float on = vLit.y < 0.0 || lit < 0.1 || (ft > 0.08 && (ft < 0.17 || ft > 0.23)) ? 1.0 : 0.12;
        // under lamps (a board nobody lights from inside): brightest along its top, pooled under each lamp
        float lamp = 0.62 + 0.6 * exp(-(1.0 - vFace.y) * 2.2) * (0.75 + 0.25 * cos(vFace.x * floor(vFace.z / 2.6 + 1.0) * 6.2832));
        float board = lit > 0.1 ? 1.0 : 0.66 * lamp;
        vec3 day = (flat_ + paper * (w.b + tube) + ink * bk) * 0.78;
        vec3 print = flat_ * mix(1.0, 0.6, smoothstep(0.35, 0.8, min(flat_.r, min(flat_.g, flat_.b)))); // (a cream ground is a white: held back)
        vec3 dark = print * ${LEVEL.colour.toFixed(2)} * board * mix(1.0, 0.85, step(lit, 0.75)) + paper * w.b * ${LEVEL.white.toFixed(2)} * max(board, 0.8) + ink * bk
          + (lit > 0.1 ? hue * ${LEVEL.tube.toFixed(2)} * 0.62 * lit * on : paper * 0.34 * lamp) * tube;
        vec3 sc = mix(day, dark, n);
        vec3 fcol = mix(ink + paper * 0.62 * ring, ink + (lit > 0.1 ? hue * lit * on * (ring * ${LEVEL.tube.toFixed(2)} + 0.16 * exp(-abs(d - fr * 0.5) / (fr * 0.35))) : paper * 0.2 * ring * lamp), n);
        sc = mix(sc, fcol, frame);
        // (and its light spills in over the print next to it)
        sc += face * (1.0 - frame) * step(0.1, lit) * n * on * lit * hue * 0.16 * exp(-(d - fr) / (fr * 1.4));
        diffuseColor.rgb = mix(ink * 2.0, sc, face); }`);
  };
  m.customProgramCacheKey = () => m.name;
  return m;
}
