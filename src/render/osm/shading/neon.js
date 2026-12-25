import * as THREE from 'three';

// NEARBY LIGHTS ON THE STREET: the signs, shopfronts, lamps, screens and headlights nearest you (osm/nightLights.js fills
// the list), added to every street material's light. neonLight(p, n): the light falling at p on a surface facing n.
// A fixed, short list in the shader rather than Three's own lights: those would cost every material a new program
// each time one came or went, and they can't be told to leave the walls alone on a phone.
export const NEON_MAX = 12;
// (one set for every material: the same objects are handed to all of them, so one write a frame lights the street)
export const NEON_U = {
  uNeonN: { value: 0 },  // how many burn now (0 by day: the loop is never entered)
  uNeonG: { value: 0 },  // 1: on level ground only (phones)
  uNeonP: { value: Array.from({ length: NEON_MAX }, () => new THREE.Vector4(0, -1e5, 0, 1)) }, // where, and 1 / reach²
  uNeonC: { value: Array.from({ length: NEON_MAX }, () => new THREE.Vector3()) },              // colour x strength
};
export const NEON_GLSL = /* glsl */ `
uniform int uNeonN; uniform float uNeonG; uniform vec4 uNeonP[${NEON_MAX}]; uniform vec3 uNeonC[${NEON_MAX}];
vec3 neonLight(vec3 p, vec3 n) {
  if (uNeonN == 0 || vDist > 90.0 || (uNeonG > 0.5 && n.y < 0.7)) return vec3(0.0);
  vec3 s = vec3(0.0);
  for (int i = 0; i < ${NEON_MAX}; i++) {
    if (i >= uNeonN) break;
    vec3 d = uNeonP[i].xyz - p;
    float d2 = dot(d, d), a = 1.0 - d2 * uNeonP[i].w;
    if (a <= 0.0) continue;
    // (a sign is a panel, not a point: it reaches a little round a corner. Then a soft step, as the toon ramp has, so
    // the light lies on people and kerbs in a shape and not as a gradient)
    float nl = dot(n, d) * inversesqrt(d2 + 0.04);
    // (nor does it scorch the wall it hangs on: a panel spreads its light, a point would burn)
    s += uNeonC[i] * (a * a * min(1.0, 0.45 + 0.08 * d2) * (0.25 * smoothstep(-0.5, 0.4, nl) + 0.75 * smoothstep(0.02, 0.5, nl)));
  }
  s *= 1.0 - smoothstep(65.0, 90.0, vDist);
  return s / (1.0 + 0.7 * max(s.r, max(s.g, s.b))); // (where several lights meet they fill in, they don't bleach the paving)
}
// a lit panel's own colour after dark: its white held back until the lettering on it reads (a standing shop sign or a
// drinks machine up close was a white blaze); lamps are warmer than this and keep their glow, and so does the distance
vec3 signGlow(vec3 c) {
  float w = smoothstep(0.5, 0.64, min(c.r, min(c.g, c.b)));
  return c * (1.0 - 0.7 * w * uNight * (1.0 - smoothstep(60.0, 140.0, vDist)));
}
`;
