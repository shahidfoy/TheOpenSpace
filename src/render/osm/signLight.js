// LIT SIGNS AT NIGHT. A sign's picture is drawn as it is, unlit, so by day it reads clean. After dark the camera opens up
// (earthView look.exposure) and anything near white blooms: the station names were white fog. So a sign gives off less at
// night, its white well under where the bloom starts and its colours kept a little stronger than its white.
export const NIGHT = { value: 0 }; // 0 day … 1 night, set each frame (osmLayer.js)
export function nightSign(mat, keep = 0.42) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r);
    sh.uniforms.uSignNight = NIGHT;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uSignNight;\nvoid main() {')
      .replace('#include <alphatest_fragment>', `{ vec3 sc = diffuseColor.rgb; float white = min(sc.r, min(sc.g, sc.b)); diffuseColor.rgb = sc * mix(1.0, mix(${(keep * 1.5).toFixed(3)}, ${keep.toFixed(3)}, smoothstep(0.2, 0.8, white)), uSignNight); }\n#include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => `${key}|night-sign${keep}`;
  return mat;
}
