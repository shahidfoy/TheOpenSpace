import * as THREE from 'three';
import { patchFoliage } from '../../veg/foliage.js';
import { COMMON, vertexPatch, HAZE, bind } from './common.js';

// ------------------------------------------------------------------ props and signs: plain toon, bent and hazed
// anything the camera is about to pass through (a utility pole between the chase camera and your car, a tree
// branch) dissolves in a screen-door dither instead of filling the screen
const NEAR_FADE = `{
    float camD = length(vViewPosition);
    if (camD < 2.6) {
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (smoothstep(1.4, 2.6, camD) < n) discard;
    }
  }`;
// solid: no near dissolve (kerbs: they lie on the ground, and dissolving they left a dark slot along the pavement)
export function propMaterial(U, ramp, { solid = false, ...opts } = {}, name = 'osm-prop') {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
  m.name = name;
  return bind(m, U, (sh) => {
    // a kit piece drawn in one go (streetKit 'all'): its painted parts (aBase 1) keep their colour, the rest take
    // the instance's tint (a geometry without aBase reads 0: tinted all over, as before)
    vertexPatch(sh, 'attribute float aBase;');
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
  vColor.xyz = mix(vColor.xyz, color.xyz, aBase);
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${solid ? '' : NEAR_FADE}`);
    // (the replica's own paving mirrors when wet, its lawns don't; see InkShader)
    if (name === 'plt-ground') sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (diffuseColor.g < max(diffuseColor.r, diffuseColor.b) + 0.02) gl_FragColor.a = 2.6;');
  });
}
// THE PLANTS (src/render/veg): the prop toon with the leaf atlas cut out by its alpha, both faces of the cards drawn
// with the crown's own normals (so a crown shades as one rounded mass), swaying in the wind (aWind), and a little
// light let through the leaves on the side turned from the sun
export function foliageMaterial(U, ramp, map) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  m.name = 'osm-foliage';
  return bind(m, U, (sh) => {
    patchFoliage(sh);
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * 0.25;');
  });
}
// THE STREET'S IVY (facadeKit.js): the same leaves, kept to the wall. A gardener cuts ivy back round a window, so each
// card over a window is moved to the pier beside it and those at its edge drawn small enough to clear it; a vine from
// the roof hangs past the top windows only down the piers. The wall is reckoned as the facade shader does (facade()):
// aWall: bays along the wall at the patch's middle, bays per metre across it (signed), style (+16: a shop), the
// slope's rise; aWall2: the patch's height above the building's base, the wall's height, the street's level there, bays.
const IVY_CLEAR = /* glsl */ `
attribute vec4 aCard; attribute vec4 aWall; attribute vec4 aWall2;
void ivyClear(inout vec3 p) {
  float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz), half_ = aCard.z * max(sx, sy);
  float shop = step(15.5, aWall.z), st = aWall.z - 16.0 * shop, bw = sx / abs(aWall.y), rs = aWall.w, H = aWall2.y, lg = aWall2.z;
  float u = aWall.x + aCard.x * aWall.y, y = aWall2.x + aCard.y * sy;
  // the window with its frame, in a bay by a storey: how far in from the sides it starts, its bottom and top
  float fh, ax, ay, by;
  if (st < 1.5) { fh = 3.6; ax = 0.0; ay = 0.3; by = 0.9; }
  else if (st < 2.5) { fh = 3.0; ax = 0.03; ay = 0.0; by = 0.85; }
  else if (st < 3.5) { fh = 3.2; ax = 0.16; ay = 0.2; by = 0.9; }
  else if (st < 4.5) { fh = 2.9; ax = 0.21; ay = 0.22; by = 0.86; }
  else if (st < 6.5) { fh = 3.5; ax = 0.24; ay = 0.1; by = 0.92; }
  else { fh = 3.2; ax = 0.2; ay = 0.0; by = 0.98; }
  float G = st > 6.5 ? 4.8 : shop > 0.5 ? 4.3 : fh;
  // the head of the top row of windows: above it the wall is bare
  float nS = floor((H - rs - G + 0.05) / fh), head = nS < 0.5 ? lg + G * by : rs + G + (nS - 1.0 + by) * fh;
  // (nor out past the wall's own ends, round the corner of the building)
  float n = mod(aWall2.w, 512.0), dbay = floor(aWall2.w / 512.0) - 1.0, em = min(half_ * 0.7 / bw, n * 0.5), uc = clamp(u, em, n - em), slip = (uc - u) / aWall.y;
  u = uc;
  if (y - (aCard.w > 0.5 ? half_ * 0.8 : half_ * 0.5) > head) { p.x += slip; return; }
  float vg = y - lg, vL = y - rs, yh = fh, cy;
  if (vg < 3.4 && dbay > -0.5 && abs(floor(u) - dbay) < 0.5) { ax = min(ax, 0.5 - 1.1 / bw); ay = 0.0; } // (a door: down to its foot)
  if (vg < G) { yh = G; cy = max(vg, 0.0) / G; } else cy = fract((vL - G) / fh);
  float cx = fract(u), off = cx - floor(cx + 0.5), pier = ax * bw; // (off: from the middle of the nearest pier, in bays)
  float dy = cy > by ? min((cy - by) * yh, (1.0 - cy + ay) * fh) : cy < ay ? (ay - cy) * yh : 0.0;
  bool foot = shop > 0.5 && vg < G + 0.3;
  if (aWall2.x > H - 0.1 || foot) { // (a hanging vine keeps its line: each strand is there or it isn't)
    if (foot || aCard.w < 0.5 || abs(off) * bw > max(pier - 0.2, 0.15)) p = vec3(aCard.xy, 0.0);
    p.x += slip;
    return;
  }
  float d = max(dy, pier - abs(off) * bw), move = 0.0, tall = 1.0;
  if (dy < half_ * 0.6 && pier > 0.15) { // beside or over a window: gathered in onto the pier
    float o2 = off * 2.0 * max(pier - 0.3, 0.05) / bw;
    float at = floor(u + 0.5), corner = at < 0.5 ? 1.0 : at > n - 0.5 ? -1.0 : 0.0;
    if (corner != 0.0) o2 = corner * 0.5 * pier / bw; // (half a pier, at the wall's end)
    move = (o2 - off) / aWall.y;
    tall = 1.6; // (grown into one another up it, not a string of tufts)
    d = max(dy, corner != 0.0 ? pier * 0.5 : pier - abs(o2) * bw);
  }
  float k = clamp((d + 0.1) / half_, 0.0, 1.0);
  k = k < 0.25 ? 0.0 : k;
  p.xy = aCard.xy + (p.xy - aCard.xy) * vec2(k, k * tall); p.z *= mix(0.6, 1.0, k);
  p.x += move + slip;
}
`;
export function ivyMaterial(U, ramp, map) {
  const m = foliageMaterial(U, ramp, map), base = m.onBeforeCompile;
  m.name = 'osm-ivy';
  m.onBeforeCompile = (sh) => {
    base(sh);
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${IVY_CLEAR}\nvoid main() {`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  ivyClear(transformed);');
  };
  return m;
}
// GLOSSY SURFACES (cars: clearcoat paint, dark glass, chrome, rubber, satin trim): physically based, reflecting the car
// environment the view keeps (see vehicleModels.updateCarEnv), with the street's bend and haze so they sit in the
// same picture as the toon city. Fill light: the street's own (uAmb), like everything else here.
export function glossyMaterial(U, opts = {}, name = 'veh-gloss') {
  const m = new THREE.MeshPhysicalMaterial(opts);
  m.name = name;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uFog; uniform float uFogK; uniform vec3 uAmb; varying vec3 vPw; varying vec3 vNw; varying float vDist;\nvoid main() {')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * 0.6;')
      .replace('#include <dithering_fragment>', HAZE);
  };
  m.customProgramCacheKey = () => name + (opts.vertexColors ? 'vc' : '');
  return m;
}

// lit parts of the street kit (lamp lenses, vending displays, signal lights): emissive in their own vertex colour
export function glowMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.4 });
  m.name = 'osm-glow';
  return bind(m, U, (sh) => {
    vertexPatch(sh);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * signGlow(vColor.rgb);');
  });
}
// THIN THINGS SEEN FROM FAR OFF (a bridge's hangers and cables): under a pixel wide they break up into dots, so each is
// drawn at least a pixel or so wide, its round sides pushed out along their normals. uPx: how much of the screen's
// height a pixel is (set as it is drawn)
export function wireMaterial(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });
  m.name = 'osm-landmark-wire';
  m.px = { value: 1 / 720 };
  return bind(m, U, (sh) => {
    sh.uniforms.uPx = m.px;
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += objectNormal * clamp(1.1 * uPx * length((modelMatrix * vec4(transformed, 1.0)).xyz - uCam) / projectionMatrix[1][1] - 0.1, 0.0, 2.5);`);
    vertexPatch(sh, 'uniform float uPx;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {\n${NEAR_FADE}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
  });
}
export function lineMaterial(U, color) {
  const m = new THREE.LineBasicMaterial({ color });
  m.name = 'osm-wire';
  return bind(m, U, (sh) => {
    vertexPatch(sh, '', '', false);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${COMMON}\nvoid main() {`);
  });
}
