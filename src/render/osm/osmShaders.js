// The street materials, by what they draw (shading/): common.js the light, haze and helpers they share, rooms.js the
// rooms behind the glass, facade.js buildings, ground.js roads, struct.js stations and viaducts, props.js all the rest.
export { toonRamp, LAMP_POOLS, SHUT, shutShare, streetUniforms, GLSL_UTIL } from './shading/common.js';
export { ROOM_GLSL } from './shading/rooms.js';
export { buildingMaterial, splitWalls } from './shading/facade.js';
export { roadMaterial, groundMarkMaterial, kerbMaterial, groundWash } from './shading/ground.js';
export { structMaterial } from './shading/struct.js';
export { propMaterial, foliageMaterial, ivyMaterial, glossyMaterial, glowMaterial, glassMaterial, poolMaterial, wireMaterial, lineMaterial } from './shading/props.js';
