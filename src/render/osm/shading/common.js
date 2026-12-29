import * as THREE from 'three';
import { NEON_GLSL, NEON_U } from './neon.js';

// THE STREET LOOK. Earth's streets follow an anime city-street reference: cel (toon) shading with crisp
// soft-edged shadows, pale grey asphalt with clean white markings and zebra crossings, pale pastel
// buildings with simple window grids, and a cool blue haze into the distance. Everything here is drawn
// procedurally in the shaders (no textures to download) from per-vertex attributes the OSM worker writes,
// so a facade's windows line up with its real storeys and bays and a road gets the markings its class has.

// THE TOON RAMP (sampled at N.L * 0.5 + 0.5): the side turned from the sun takes only a sliver of it, so form shadow
// and cast shadow read as the same lavender shade (the fill, uAmb), and the terminator is a narrow soft step, not a
// gradient: the soft-edged cel look of an anime frame. The lit side rises a little more toward the sun.
export function toonRamp() {
  const n = 64, d = new Uint8Array(n * 4);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const v = 0.1 + 0.76 * ss(0.49, 0.57, x) + 0.14 * ss(0.57, 0.8, x);
    d.fill(Math.round(v * 255), i * 4, i * 4 + 3); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const LAMP_POOLS = 16;
export const WAYS = 12;
// shared uniforms, updated by the layer every frame
// shops keep hours: the share of shopfront bays with their shutter down, by the local hour. Open from 10 to 21 (only
// the empty units closed), most shut from 23 to 9, between them closing and opening. SHUT.v: the one the layer set
// last (the facade kit's 3D shutters follow it as they're built)
export const SHUT = { v: 0.16 };
export function shutShare(hour) {
  const h = ((hour % 24) + 24) % 24, k = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const open = h < 12 ? k(9, 10.5, h) : 1 - k(21, 23, h);
  return 0.05 + (0.7 - 0.05) * (1 - open);
}
// THE AIR AND THE FILL: what the view (earthView.js) sets for the hour and the place, read by AIR_GLSL below. Their
// defaults change nothing: one flat fill (uAmb) and a plain haze.
export function airUniforms() {
  const c = (v) => ({ value: new THREE.Color(v, v, v) });
  return {
    uFillK: { value: 0 }, // 0: uAmb from every side alike .. 1: the six sides below
    uFillUp: c(0), uFillSun: c(0), uFillOff: c(0), uFillDown: c(0), uFillLow: c(0), // from above, walls toward the sun and away from it, from below, and what the street itself throws back up
    uGround: { value: 0 }, // the street's height where you stand
    uSunH: { value: new THREE.Vector2(1, 0) }, // the way to the sun, on the ground
    uHz: { value: new THREE.Vector3(0, 0, 1) }, // clear to this many metres, 1 / the height it thins over, the most it hides
    uHzSun: c(1), uHzOff: c(1), // its colour toward the sun and away from it (times uFog)
    uHzLow: c(0), // the street's own lights in it, low down
  };
}
export function streetUniforms() {
  return {
    ...NEON_U, // the lights near you after dark
    uCam: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uTime: { value: 0 }, // seconds (the aviation lights blink)
    uWet: { value: 0 },  // 0 dry .. 1 soaked: dark asphalt, puddles, the lights smeared across them
    uSkyZ: { value: new THREE.Color(0.25, 0.45, 0.85) },
    uSkyH: { value: new THREE.Color(0.65, 0.78, 0.92) },
    uFog: { value: new THREE.Color(0.62, 0.74, 0.9) },
    uFogK: { value: 0 },
    uAmb: { value: new THREE.Color(0.3, 0.33, 0.4) }, // the soft blue fill that keeps shadows readable
    ...airUniforms(),
    // the stairs down to the stations nearest you: the first step (world x, z) and which way they run; the street's height
    // there. Nothing of the street's furniture is drawn in them (clearWays)
    uWays: { value: Array.from({ length: WAYS }, () => new THREE.Vector4()) }, uWayY: { value: new Array(WAYS).fill(-1e5) },
    uSeason: { value: new THREE.Vector2(0.1, 0) }, // fallen leaves 0..1, cherry blossom petals 0..1 (from the real date)
    uShut: { value: SHUT.v }, // the share of shop bays behind a roller shutter (shutShare: by the hour)
    uUk: { value: 0 }, // 1 in Britain (no air-conditioners on its fronts)
    uRim: { value: 0.8 }, // rim light on people and props (the view sets it: strong at golden hour, faint under cloud)
    uSunTint: { value: new THREE.Color(0.84, 0.76, 0.64) }, // what the toon materials do to the sun's colour (the view sets it)
    // the street lamps nearest you (world x, ground y, z, strength 0..1): their light pools are drawn where the
    // lamps really stand; further out the road falls back to its every-32 m estimate (the view fills these)
    uLamps: { value: Array.from({ length: LAMP_POOLS }, () => new THREE.Vector4(0, -1e5, 0, 0)) },
  };
}

// small shader helpers shared by the street materials and the sim worlds: hashes and value noise, antialiased
// boxes and lines
export const GLSL_UTIL = /* glsl */ `
float hh(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
// 1 inside the box [a, b] (antialiased by w)
float box2(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, p) - smoothstep(b - w, b + w, p); return clamp(s.x, 0.0, 1.0) * clamp(s.y, 0.0, 1.0); }
// 1 on a line of width wd centred at c (antialiased)
float band(float x, float c, float wd, float fw) { return 1.0 - smoothstep(wd * 0.5 - fw, wd * 0.5 + fw, abs(x - c)); }
`;
export const ACCENT_GLSL = /* glsl */ `
// street-culture accents (display colour): hot pink, cyan, acid yellow, orange, violet, mint
vec3 accent(float r) {
  r = fract(r) * 6.0;
  return r < 1.0 ? vec3(1.0, 0.24, 0.55) : r < 2.0 ? vec3(0.1, 0.82, 0.92) : r < 3.0 ? vec3(1.0, 0.84, 0.12)
       : r < 4.0 ? vec3(1.0, 0.45, 0.12) : r < 5.0 ? vec3(0.56, 0.36, 1.0) : vec3(0.3, 0.95, 0.62);
}
`;

// SHADE WITH A FORM TO IT. The fill comes from six sides: open sky on what faces up, a warmer, paler light on the walls
// that look at the sunny side of the street, a cool one on those that look away, little from underneath, and the street's
// own light thrown back up over the lowest storeys. A wall also sees more sky the higher it goes, so a facade in the shade
// runs from a cool, light top to a deeper, warmer foot instead of being one flat tone.
// THE HAZE keeps what is near you crisp, separates the blocks behind one another, and never quite takes the last
// skyline. It thins with height, so towers stand out of it, and it takes the light: warmer toward the sun.
// (declared by vertexPatch, for every material that is drawn in the street, and by the terrain and the sky)
export const AIR_GLSL = /* glsl */ `
uniform vec3 uFillUp, uFillSun, uFillOff, uFillDown, uFillLow, uHz, uHzSun, uHzOff, uHzLow; uniform float uFillK, uGround; uniform vec2 uSunH;
vec3 fillLight(vec3 amb, vec3 p, vec3 n) {
  float h = p.y - uGround, up = max(n.y, 0.0), dn = max(-n.y, 0.0), sd = max(1.0 - up * up - dn * dn, 0.0);
  vec3 wall = mix(uFillOff, uFillSun, smoothstep(-0.8, 0.8, dot(n.xz, uSunH)));
  wall *= 0.86 + 0.26 * smoothstep(0.0, 45.0, h);
  vec3 f = uFillUp * up * up + wall * sd + uFillDown * dn * dn;
  f += uFillLow * (1.0 - smoothstep(0.0, 8.0, h)) * (sd * 0.7 + dn);
  return mix(amb, f, uFillK);
}
vec3 hazeCol(vec3 fog, vec3 dir) {
  float s = dot(dir.xz, uSunH) / max(length(dir.xz), 0.05) * 0.5 + 0.5;
  return fog * mix(uHzOff, uHzSun, s * s);
}
vec3 haze(vec3 c, vec3 fog, float k, vec3 p, float dist) {
  float t = max(p.y - cameraPosition.y, 0.0) * uHz.y;
  float a = 1.0 - exp(-max(dist - uHz.x, 0.0) * k * (t > 0.01 ? (1.0 - exp(-t)) / t : 1.0));
  vec3 h = hazeCol(fog, p - cameraPosition) + uHzLow * exp(-max(p.y - uGround, 0.0) / 24.0);
  return mix(c, h, clamp(a, 0.0, uHz.z));
}
`;
export const COMMON = /* glsl */ `
uniform vec3 uAmb; uniform vec3 uSunTint; uniform float uNight; uniform float uUk; uniform float uTime; uniform float uWet; uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uFog; uniform float uFogK; uniform vec2 uSeason; uniform float uShut;
varying vec3 vPw; varying vec3 vNw; varying float vDist;
${GLSL_UTIL}
${NEON_GLSL}
`;

// vertex: bend with the planet like the terrain (relative to the camera) and pass world data along
export function vertexPatch(sh, extraDecl = '', extraMain = '', normal = true) {
  sh.fragmentShader = AIR_GLSL + sh.fragmentShader; // (HAZE's functions)
  sh.vertexShader = sh.vertexShader
    .replace('void main() {', `uniform vec3 uCam;\nvarying vec3 vPw; varying vec3 vNw; varying float vDist;\n${extraDecl}\nvoid main() {\n${extraMain}`)
    .replace('#include <project_vertex>', `
      vec4 lpC = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lpC = instanceMatrix * lpC;
      #endif
      #ifdef USE_BATCHING
        lpC = batchingMatrix * lpC;
      #endif
      vec4 wpC = modelMatrix * lpC;
      vPw = wpC.xyz;
      vNw = ${normal ? "normalize(mat3(modelMatrix) * objectNormal)" : "vec3(0.0, 1.0, 0.0)"};
      vec2 dC = wpC.xz - uCam.xz;
      vDist = length(wpC.xyz - uCam);
      wpC.y -= dot(dC, dC) / (2.0 * 6371000.0);
      vec4 mvPosition = viewMatrix * wpC;
      gl_Position = projectionMatrix * mvPosition;`);
}
// (after vertexPatch) a triangle with a corner inside a stair's opening is left out
// (when: of which corners it holds, as a condition in GLSL)
export function clearWays(sh, when = 'true') {
  sh.vertexShader = sh.vertexShader.replace('void main() {', `uniform vec4 uWays[${WAYS}]; uniform float uWayY[${WAYS}]; varying float vWay;\nvoid main() {`)
    .replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition; vWay = 0.0;
      for (int i = 0; i < ${WAYS}; i++) {
        vec2 q = vPw.xz - uWays[i].xy; float s = dot(q, uWays[i].zw), a = q.y * uWays[i].z - q.x * uWays[i].w;
        if (s > -1.6 && s < 6.6 && abs(a) < 1.8 && abs(vPw.y - uWayY[i] - 1.2) < 2.2 && (${when})) vWay = 1.0;
      }`);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vWay;\nvoid main() {\n  if (vWay > 0.0) discard;');
}
// fragment: haze into the distance (the same aerial perspective the terrain uses)
export const HAZE = `
  gl_FragColor.rgb = haze(gl_FragColor.rgb, uFog, uFogK, vPw, vDist);
  #include <dithering_fragment>`;

// MATERIAL RESPONSE, shared by every street material. The toon direct light gets two extras:
//  - a rim: grazing edges that face the light (or sit against it) catch a thin bright line, like the edge light on
//    characters in the references; strongest at golden hour (uRim), per material RIM_K (people and props, not walls)
//  - a tight highlight (Blinn) where a material sets gSpec: glass panes and car paint glint, concrete stays matte.
// Both ride on directLight.color, so they respect cast shadows.
export const TOON_LIGHT = /* glsl */ `
varying vec3 vViewPosition;
struct ToonMaterial { vec3 diffuseColor; };
uniform float uRim;
float gSpec = SPEC_K; float gShin = SHIN_K;
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  #if RIM_ON
    float fr = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
    float rim = smoothstep( 0.55, 0.85, fr ) * smoothstep( -0.25, 0.2, nl ) * ( 0.45 + 0.55 * saturate( -dot( geometryViewDir, directLight.direction ) + 0.3 ) );
    reflectedLight.directDiffuse += directLight.color * ( material.diffuseColor * 0.6 + 0.12 ) * rim * uRim * float( RIM_K ) * 0.35;
  #endif
  if ( gSpec > 0.0 ) {
    vec3 hv = normalize( directLight.direction + geometryViewDir );
    float sp = pow( saturate( dot( geometryNormal, hv ) ), gShin );
    sp = smoothstep( 0.35, 0.6, sp ) * 0.7 + sp * 0.3; // a crisp, painted highlight
    reflectedLight.directDiffuse += directLight.color * sp * gSpec * step( 0.0, nl ) * 0.3;
  }
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
// per material: [rim, highlight strength, shininess] (by material name; anything else: no rim, matte)
export const RESPONSE = {
  'osm-prop': [1, 0, 30], 'street-person': [1.2, 0, 30], 'street-person-ds': [1.2, 0, 30], 'osm-lamp': [0.6, 0.6, 60],
  'osm-foliage': [1.1, 0, 30], 'osm-ivy': [1.1, 0, 30], 'veh-paint': [0.8, 1.4, 90], 'veh-base': [0.6, 0.5, 50], 'osm-vend': [0.6, 0.8, 70], 'osm-building': [0, 0, 120], 'plt-struct': [0.35, 0, 60],
};

export function bind(mat, U, defs) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    defs(sh);
    const [rim, spec, shin] = RESPONSE[mat.name] || [0, 0, 30];
    // a wall darkens where it meets the pavement: what seats a building on its street, on phones too, where there is no
    // contact shade pass (vFUv.y and vGnd.x are the building's own: the height up the wall, and the street's there)
    const foot = mat.name === 'osm-building' ? ' * (1.0 - 0.3 * uFillK * (1.0 - smoothstep(0.0, 0.8, vFUv.y - vGnd.x)) * step(abs(vNw.y), 0.5))' : '';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_toon_pars_fragment>', `#define RIM_ON ${rim > 0 ? 1 : 0}\n#define RIM_K ${rim.toFixed(2)}\n#define SPEC_K ${spec.toFixed(2)}\n#define SHIN_K ${shin.toFixed(1)}\n${TOON_LIGHT}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= uSunTint; // a warm anime sun, softer than the photographic terrain light\n  reflectedLight.indirectDiffuse = diffuseColor.rgb * (fillLight(uAmb, vPw, vNw)${foot} + neonLight(vPw, inverseTransformDirection(normal, viewMatrix))); // our own fill (the view sets it per light), not the blue hemisphere`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', HAZE);
  };
  mat.customProgramCacheKey = () => mat.name;
  mat.shadowSide = THREE.BackSide; // fewer shadow-acne speckles on sunlit faces
  return mat;
}
