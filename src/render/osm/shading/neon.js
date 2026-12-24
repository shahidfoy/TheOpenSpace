// NEARBY LIGHTS ON THE STREET: the signs, shopfronts, lamps and headlights nearest you (osm/nightLights.js fills the
// list), added to every street material's light. neonLight(p, n): the light falling at p on a surface facing n.
export const NEON_MAX = 0; // (none yet)
export const NEON_GLSL = /* glsl */ `
vec3 neonLight(vec3 p, vec3 n) { return vec3(0.0); }
`;
