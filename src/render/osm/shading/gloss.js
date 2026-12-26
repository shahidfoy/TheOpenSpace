import * as THREE from 'three';
import { vertexPatch, HAZE, COMMON } from './common.js';
import { NEON_MAX } from './neon.js';

// CAR SURFACES: paint, glass, textured bodies and lamps, drawn the way an anime background painter draws a car. Not a
// photograph of the street in soft plastic (it read as molten wax) but a few decided shapes: a crisp horizon line that
// runs along the body, one hard strip of light on the shoulder, reflections pulled toward the paint's own hue, and a
// night floor so a black taxi keeps its panel lines. All of them mirror one small panorama (drawPano), kept in PANO.

// ---------------------------------------------------------------- the panorama
// What stands round you, as a picture of every direction: the live sky, a skyline with floor bands and lit windows, the
// street, and after dark the real signs and lamps nearest you by their true bearing (uNeonP, osm/nightLights.js). It is
// drawn by the graphics chip itself, in half floats, so nothing is uploaded and a lamp can be two or three times white.
export const PANO = { uPano: { value: null }, uPanoW: { value: 512 } };
const PANO_FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec3 uSkyZ, uSkyH, uCam, uAmb; uniform float uNight; uniform vec2 uSunH;
uniform int uNeonN; uniform vec4 uNeonP[${NEON_MAX}]; uniform vec3 uNeonC[${NEON_MAX}];
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
// one row of buildings: n to the circle, their roofs between lo and hi (radians above the horizon)
void row(inout vec3 c, float az, float el, float n, float lo, float hi, float sd, float far) {
  float x = az / 6.2831853 * n + sd, id = floor(x), f = fract(x), r = h1(mod(id, n) + sd * 7.0), top = mix(lo, hi, r * r);
  if (r < 0.14) top = lo * 0.35; // (a side street: the sky comes down)
  if (el > top || el < 0.0) return;
  float a = (id + 0.5) / n * 6.2831853, sunny = dot(vec2(cos(a), sin(a)), uSunH) * -0.5 + 0.5; // (a wall across from the sun is the lit one)
  vec3 wall = mix(vec3(0.24, 0.29, 0.38), mix(vec3(0.95, 0.88, 0.76), vec3(0.72, 0.78, 0.84), h1(r * 31.0)), 0.25 + 0.75 * sunny) * mix(0.9, 0.6, far);
  wall = mix(wall, uSkyH, 0.35 * far);
  float fl = el / mix(0.05, 0.03, far), band = step(0.45, fract(fl)), bay = floor(f * 6.0);
  vec3 day = mix(wall, wall * vec3(0.4, 0.48, 0.6), band * 0.5);
  float lit = step(0.62, h1(id * 3.1 + bay * 17.0 + floor(fl) * 5.3)) * band * step(0.2, fract(f * 6.0));
  float hue = h1(id + bay * 3.0 + floor(fl));
  vec3 win = hue < 0.6 ? vec3(1.0, 0.68, 0.36) : hue < 0.85 ? vec3(0.62, 0.84, 1.0) : vec3(1.0, 0.4, 0.68);
  vec3 dark = uSkyH * 0.5 + uAmb * 0.12;
  c = mix(day, dark * (1.0 - 0.35 * band) + win * lit * 0.85, uNight);
}
void main() {
  float az = (vUv.x - 0.5) * 6.2831853, el = (vUv.y - 0.5) * 3.14159265;
  vec3 c = mix(uSkyH * 1.12, uSkyZ * 1.15, pow(clamp(el / 1.2, 0.0, 1.0), 0.6));
  // a few clean clouds by day, and the sky brighter round the sun
  float cl = sin(az * 3.0 + 1.0) * 0.5 + sin(az * 7.0 + 4.0) * 0.3 + sin(az * 13.0) * 0.12;
  c = mix(c, vec3(1.35), (1.0 - uNight) * smoothstep(0.5, 0.56, cl - abs(el - 0.72) * 2.6 + 0.35));
  c *= 1.0 + 0.5 * (1.0 - uNight) * max(dot(vec2(cos(az), sin(az)), uSunH), 0.0) * exp(-abs(el - 0.5) * 2.0);
  row(c, az + 3.14159265, el, 34.0, 0.18, 0.62, 3.0, 1.0);
  row(c, az + 3.14159265, el, 17.0, 0.12, 0.85, 11.0, 0.0);
  if (el < 0.0) { // the street: pale at the horizon, darker underfoot (what gives the body its hard line)
    vec3 far = mix(vec3(0.6, 0.62, 0.66), uSkyH * 0.45 + uAmb * 0.12, uNight), near = mix(vec3(0.13, 0.14, 0.17), uAmb * 0.09, uNight);
    c = mix(far, near, smoothstep(0.0, 0.42, -el));
    c = mix(c, near * 0.6, smoothstep(0.012, 0.02, -el) * (1.0 - smoothstep(0.05, 0.09, -el)) * 0.8);
  }
  // after dark a line of lit shopfronts at the foot of the buildings, where there are shops about
  float sx = az * 14.0, sh = h1(floor(sx) + 5.0);
  vec3 shop = sh < 0.55 ? vec3(1.0, 0.62, 0.3) : sh < 0.75 ? vec3(1.0, 0.36, 0.62) : vec3(0.55, 0.85, 1.0);
  c = mix(c, shop * 1.3, uNight * min(float(uNeonN) / 6.0, 1.0) * step(0.25, sh) * step(0.0, el) * step(el, 0.055) * step(0.12, fract(sx)));
  for (int i = 0; i < ${NEON_MAX}; i++) { // the real lights, each a panel standing where it stands
    if (i >= uNeonN) break;
    vec3 d = uNeonP[i].xyz - uCam; float r = max(length(d.xz), 2.5);
    float da = abs(mod(az - atan(d.z, d.x) + 3.14159265, 6.2831853) - 3.14159265), de = abs(el - atan(d.y, r));
    vec2 half_ = min(vec2(1.1, 0.8) / r, vec2(0.2, 0.16));
    float in_ = smoothstep(half_.x, half_.x * 0.8, da) * smoothstep(half_.y, half_.y * 0.8, de);
    vec3 col = uNeonC[i] / max(max(uNeonC[i].r, max(uNeonC[i].g, uNeonC[i].b)), 0.05);
    c = mix(c, col * 2.4, in_ * uNight);
  }
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`;
let rig = null;
function panoRig(U, small) {
  if (!rig) {
    const w = small ? 256 : 512;
    const rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    const uniforms = {};
    for (const k of ['uSkyZ', 'uSkyH', 'uCam', 'uAmb', 'uNight', 'uSunH', 'uNeonN', 'uNeonP', 'uNeonC']) uniforms[k] = U[k];
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PANO_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene();
    quad.frustumCulled = false; scene.add(quad);
    rig = { rt, scene, cam: new THREE.Camera() };
    PANO.uPano.value = rt.texture; PANO.uPanoW.value = w;
  }
  return rig;
}
// its shader, begun; drawPano waits for it if it is called before that is made
export function beginPano(renderer, U, small) {
  const { rt, scene, cam } = panoRig(U, small), old = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.compile(scene, cam);
  renderer.setRenderTarget(old);
}
export function drawPano(renderer, U, small) {
  panoRig(U, small);
  const old = renderer.getRenderTarget(), auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(rig.rt);
  renderer.render(rig.scene, rig.cam);
  renderer.setRenderTarget(old);
  renderer.autoClear = auto;
  return rig.rt.texture;
}

// ---------------------------------------------------------------- shared by the shaders below
const V_DECL = 'varying vec3 vLp; varying vec3 vLn;', V_MAIN = 'vLp = position; vLn = normal;';
const GLSL = /* glsl */ `
uniform sampler2D uPano; uniform float uPanoW;
varying vec3 vLp; varying vec3 vLn;
vec3 pano(vec3 d, float soft) {
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  // (how much of the picture a pixel covers, from the direction itself: the coordinate jumps at the seam)
  return textureLod(uPano, uv, clamp(log2(max(length(fwidth(d)) * uPanoW * 0.16, 1.0)) + soft, 0.0, 6.0)).rgb;
}
// RAIN ON A CAR: beads standing on what faces up, runs wandering down what doesn't. Which way the surface tips there
// (xy) and how much of it is water (z); they are only a few pixels wide, so past some metres they are left out.
vec3 rainOn(vec3 p, vec3 n) {
  float k = smoothstep(0.5, 0.8, uWet) * (1.0 - smoothstep(6.0, 13.0, vDist));
  if (k <= 0.0) return vec3(0.0);
  vec3 o = vec3(0.0);
  if (abs(n.y) > 0.45) {
    for (int i = 0; i < 2; i++) {
      vec2 q = p.xz * (i == 0 ? 24.0 : 47.0) + float(i) * 7.3, id = floor(q), f = fract(q) - 0.5;
      float r = hh(id + 3.1); vec2 d = f - (vec2(hh(id), hh(id + 9.7)) - 0.5) * 0.5;
      float s = mix(0.08, 0.36, r * r) * step(0.5, r), l = length(d);
      if (l < s) o = vec3(d / max(s, 0.01) * 0.75, 1.0);
    }
  } else {
    float ax = abs(n.x) > abs(n.z) ? p.z : p.x, q = ax * 17.0, id = floor(q), r = hh(vec2(id, 4.0));
    float w = 0.5 + 0.22 * sin(p.y * 21.0 + r * 40.0), d = fract(q) - w, y = fract(p.y * 1.3 + uTime * mix(0.12, 0.5, r) + r * 9.0);
    float run = smoothstep(0.13, 0.04, abs(d)) * step(0.5, r) * smoothstep(0.0, 0.05, y) * (1.0 - smoothstep(0.08, 0.6, y));
    o = vec3(sign(d) * run * 0.55, 0.0, run);
  }
  return o * k;
}
`;
// the direct light falls in the city's own soft step instead of a slow gradient, so form reads as a shape
const TOON_PHYS = THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',
  'vec3 irradiance = (0.72 * smoothstep(0.02, 0.16, dotNL) + 0.28 * dotNL) * directLight.color;');

function patch(m, U, extra, body) {
  m.shadowSide = THREE.BackSide; // (cast from the far skin: cast from the near one, a bonnet speckled itself with black dots)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, PANO, extra?.uniforms || {});
    vertexPatch(sh, `${V_DECL}\n${extra?.vDecl || ''}`, `${V_MAIN}\n${extra?.vMain || ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${GLSL}\n${extra?.decl || ''}\nvoid main() {`)
      .replace('#include <lights_physical_pars_fragment>', TOON_PHYS)
      .replace('#include <dithering_fragment>', HAZE);
    body(sh);
  };
  m.customProgramCacheKey = () => m.name;
  return m;
}
const FILL = `#include <lights_fragment_end>
  vec3 wN = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.directDiffuse *= uSunTint;
  reflectedLight.indirectDiffuse = diffuseColor.rgb * (fillLight(uAmb, vPw, wN) + neonLight(vPw, wN));`;

// what the lacquer adds over the colour. shine: how much of a mirror it is (a textured body's tyres and trim are not)
const COAT = (shine) => /* glsl */ `{
  float shine = ${shine};
  vec3 V = normalize(cameraPosition - vPw), N = wN, wet = rainOn(vLp, vLn);
  N = normalize(N + vec3(wet.x, 0.0, wet.y));
  float nv = saturate(dot(V, N)), g = 1.0 - nv, F = 0.09 + 0.72 * smoothstep(0.2, 0.95, g) * g;
  vec3 R = reflect(-V, N), hue = (diffuseColor.rgb + 0.015) / (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 0.015);
  vec3 r = pano(R, 1.1); // (a little soft: crisp floor bands bent over a bonnet were wood grain)
  float l = dot(r, vec3(0.3, 0.55, 0.15));
  r = mix(r, l * hue * 1.25, mix(0.34, 0.6, uNight) * (1.0 - smoothstep(1.3, 2.0, l))); // (muddy greys take the paint's hue; a lamp stays a lamp)
  outgoingLight = outgoingLight * (1.0 - F * shine) + r * F * 1.15 * shine;
  // the strip: a hard line of sky where the shoulder rolls from side to top, thin and unbroken along the car
  float sw = max(fwidth(wN.y), 0.004), up = wN.y;
  float strip = smoothstep(0.46 - sw, 0.46 + sw, up) * (1.0 - smoothstep(0.62 - sw, 0.62 + sw, up));
  strip *= 1.0 - smoothstep(0.1, 0.35, fwidth(wN.y)); // (not on small knobbly parts)
  vec3 sky = mix(mix(uSkyH, vec3(1.0), 0.35), uSkyH * 0.7 + uAmb * 0.5 + 0.05, uNight);
  outgoingLight += sky * strip * shine * (0.1 + 0.32 * g) * mix(1.0, 0.75, uNight);
  // after dark the edges keep a thin violet light: a black car is a shape, not a hole
  outgoingLight += (uAmb * 0.35 + uSkyH * 0.15) * uNight * shine * smoothstep(0.45, 0.95, g) * 0.5;
  outgoingLight += (sky * 0.5 + r * 0.4) * wet.z * smoothstep(0.3, 0.8, wet.y - wet.x * 0.5 + 0.3) * 0.5;
  // (a white car in the one shaft of low sun, everything round it in the shade, shone like a lamp: paint stays paint)
  float hot = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
  if (hot > 0.72) outgoingLight *= (0.72 + (hot - 0.72) * 0.22) / hot;
}
#include <opaque_fragment>`;

// no paint is black (at zero nothing the street throws at it shows), and none so white that the sun burns its shape out
const FLOOR = '#include <color_fragment>\n  diffuseColor.rgb = clamp(diffuseColor.rgb, vec3(0.022, 0.023, 0.03), vec3(0.66));';
export function carPaintMaterial(U, color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.05, envMapIntensity: 0.2 });
  m.name = 'veh-gloss-paint';
  return patch(m, U, null, (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', FLOOR)
      .replace('#include <lights_fragment_end>', FILL).replace('#include <opaque_fragment>', COAT('1.0'));
  });
}
// a body whose paint is in its picture (liveries, badges, whole cars): the same lacquer where the picture is smooth
// cab: a bus drawn as one picture, whose windows are the blue-green in it above the waist: glass, with its cabin
export function carTexMaterial(U, opts, cab = null, body = false) {
  const m = new THREE.MeshStandardMaterial({ ...opts, envMapIntensity: 0.5 });
  m.name = cab ? 'veh-bus' : body ? 'veh-texbody' : 'veh-tex2';
  patch(m, U, cab ? inCab(m, cab) : null, (sh) => {
    if (cab) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float pane = step(0.95, vLp.y) * smoothstep(1.12, 1.3, diffuseColor.b / max(diffuseColor.r, 0.01)) * smoothstep(0.18, 0.28, diffuseColor.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), pane);`)
      .replace('#include <opaque_fragment>', 'if (pane > 0.01) outgoingLight = mix(outgoingLight, paneLook(wN), pane);\n#include <opaque_fragment>');
    if (body || cab) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', FLOOR);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', FILL)
      .replace('#include <opaque_fragment>', COAT(`max(1.0 - smoothstep(0.3, 0.8, roughnessFactor), ${body ? '0.75' : '0.0'}) * 0.9`));
  });
  const flags = ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap'].map((k) => (opts[k] ? 1 : 0)).join('');
  m.customProgramCacheKey = () => m.name + flags;
  return m;
}
// the car seen from afar in one mesh (vehicleModels.farLod): its windows are marked by a blue no paint has
export const FAR_GLASS = [0.03, 0.04, 4];
export function carFarMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.4 });
  m.name = 'veh-far';
  return patch(m, U, null, (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  float pane = step(2.0, vColor.b); if (pane > 0.5) diffuseColor.rgb = vec3(0.02, 0.024, 0.03);')
      .replace('#include <lights_fragment_end>', FILL)
      .replace('#include <opaque_fragment>', 'if (pane > 0.5) { vec3 V = normalize(cameraPosition - vPw); outgoingLight += pano(reflect(-V, wN), 1.0) * (0.1 + 0.6 * pow(1.0 - saturate(dot(V, wN)), 2.0)); }\n#include <opaque_fragment>');
  });
}

// ---------------------------------------------------------------- glass, and the cabin behind it
// THE CABIN IS IN THE GLASS. Few of the models have an inside, and a clear pane would show their hollow shells (and
// the sort order and the wet ground's alpha would have to be minded for every one). So the pane stays solid and works
// out what you would see through it: the ray goes on into a box the size of the cabin and meets the seats, the
// dashboard, the person at the wheel, the far door, or the far window and the street beyond. It moves as you walk
// round it, as a real cabin does.
// The people are pictures of the game's own characters, sat with their hands on a wheel and photographed from five
// sides (public/cars/drivers.webp, scripts/posters/drivers.js), never drawn here.
export const DRV = { cols: 10, rows: 10 }; // people two to a row, five views each
const drivers = { value: null };
export function setDriverSheet(tex) { drivers.value = tex; }
const CABIN = /* glsl */ `
uniform vec3 uCabA, uCabB, uSeat; uniform float uTint, uCabLit, uBelt, uDrv, uDrvS; uniform sampler2D uDrivers;
varying vec3 vLc;
float slab(vec3 p, vec3 inv, vec3 a, vec3 b, out vec3 n) {
  vec3 t0 = (a - p) * inv, t1 = (b - p) * inv, lo = min(t0, t1), hi = max(t0, t1);
  float t = max(lo.x, max(lo.y, lo.z)), e = min(hi.x, min(hi.y, hi.z));
  n = step(vec3(t), lo) * -sign(inv);
  return t < e && t > 0.0 ? t : 1e5;
}
vec3 cabin(vec3 p, vec3 d, vec3 world) {
  vec3 inv = 1.0 / (sign(d) * max(abs(d), 1e-4) + step(abs(d), vec3(0.0)) * 1e-4), n, bn = vec3(0.0, 1.0, 0.0);
  vec3 light = uAmb * 0.8 + uSkyH * 0.12 + vec3(1.0, 0.9, 0.72) * uCabLit * uNight * 2.2; // (a bus has its lights on)
  float best = 1e5; vec3 c = vec3(0.0);
  vec3 tint = vec3(0.115, 0.11, 0.125);
  // the front seats with their headrests, the bench behind, the dashboard
  float sd = uSeat.x, top = uSeat.y + 0.6 * uDrvS;
  for (int i = 0; i < 2; i++) {
    float x = i == 0 ? sd : -sd, t = slab(p, inv, vec3(x - 0.23, uCabA.y, uSeat.z + 0.17), vec3(x + 0.23, top, uSeat.z + 0.3), n);
    if (t < best) { best = t; bn = n; c = tint; }
    t = slab(p, inv, vec3(x - 0.12, top + 0.035, uSeat.z + 0.18), vec3(x + 0.12, top + 0.2, uSeat.z + 0.27), n);
    if (t < best) { best = t; bn = n; c = tint * 1.15; }
  }
  if (uCabB.z - uSeat.z > 1.0) { float t = slab(p, inv, vec3(uCabA.x * 0.86, uCabA.y, uSeat.z + 1.02), vec3(uCabB.x * 0.86, top - 0.06, uSeat.z + 1.16), n); if (t < best) { best = t; bn = n; c = tint; } }
  { float t = slab(p, inv, vec3(uCabA.x, uCabA.y, uCabA.z - 0.3), vec3(uCabB.x, uBelt - 0.03, uSeat.z - 0.62), n); if (t < best) { best = t; bn = n; c = vec3(0.05, 0.05, 0.06); } }
  c *= 0.55 + 0.6 * max(bn.y, 0.0) + 0.45 * abs(bn.x);
  // out of the box: the far window with the street in it, or the door, the roof lining, a pillar
  vec3 far = mix(uCabA, uCabB, step(vec3(0.0), d)), tv = (far - p) * inv; float te = min(tv.x, min(tv.y, tv.z));
  if (te < best) {
    vec3 q = p + d * te; best = te;
    bool side = tv.x <= tv.y && tv.x <= tv.z, roof = tv.y <= tv.x && tv.y <= tv.z;
    float lean = (q.y - uBelt) / max(uCabB.y - uBelt, 0.1);
    bool post = side ? abs(q.z - uSeat.z - 0.24) < 0.05 || q.z < uCabA.z + 0.12 + lean * 0.5 || q.z > uCabB.z - 0.1 - lean * 0.35 : abs(q.x) > uCabB.x - 0.1 - lean * 0.08;
    if (roof || q.y > uCabB.y - 0.07) c = vec3(0.2, 0.19, 0.19) * 0.6; else if (q.y < uBelt || post) c = vec3(0.045, 0.045, 0.055);
    else { c = vec3(0.0); light = vec3(1.0); c = pano(world, 1.0) * mix(0.62, 0.8, uNight); c = mix(c, vec3(1.0, 0.9, 0.74) * 0.42, 0.7 * uCabLit * uNight); }
  }
  c *= light;
  if (uDrv > -0.5) { // the one at the wheel, always turned to you (his picture taken from about where you stand)
    vec2 f = normalize(vLc.xz - uSeat.xz); vec3 nn = vec3(f.x, 0.0, f.y);
    float t = dot(uSeat - p, nn) / dot(d, nn);
    if (t > 0.0 && t < best) {
      vec3 q = p + d * t; vec2 uv = vec2(dot(q - uSeat, vec3(f.y, 0.0, -f.x)), q.y - uSeat.y) / uDrvS;
      // which of the five views: 0 from ahead .. 4 from behind, the other side its mirror image
      float a = atan(f.x, -f.y), v = floor(min(abs(a) / 0.785398 + 0.5, 4.0));
      uv.x = uv.x * (a < 0.0 ? -1.0 : 1.0) + 0.5;
      if (uv.x > 0.01 && uv.x < 0.99 && uv.y > 0.01 && uv.y < 0.99) {
        vec2 cell = vec2(mod(uDrv, 2.0) * 5.0 + v, floor(uDrv / 2.0));
        vec4 s = textureLod(uDrivers, (cell + vec2(uv.x, 1.0 - uv.y)) / vec2(${DRV.cols}.0, ${DRV.rows}.0), 0.0);
        c = mix(c, min(s.rgb, vec3(0.62)) * (uAmb * 0.7 + uSkyH * 0.25 + 0.04 + uCabLit * uNight * 0.5), s.a);
      }
    }
  }
  return c;
}
`;
// a pane from outside: the cabin through its tint, the street in its surface, rain, the painted streaks
const PANE = /* glsl */ `vec3 paneLook(vec3 wN) {
  vec3 V = normalize(cameraPosition - vPw), wet = rainOn(vLp, vLn), N = normalize(wN + vec3(wet.x, 0.0, wet.y));
  if (dot(N, V) < 0.0) N = -N;
  float g = 1.0 - saturate(dot(V, N)), F = 0.07 + 0.75 * g * g * g;
  vec3 ld = normalize(vLp - vLc + vec3(wet.x, 0.0, wet.y) * 0.25), R = reflect(-V, N);
  vec3 c = vec3(0.02, 0.024, 0.03);
  // (a lamp's cover or a low pane is only dark glass: the cabin starts at the windows)
  if (vLp.y > uBelt - 0.14 && vLp.z > uCabA.z - 0.25 && vLp.z < uCabB.z + 0.25 && vDist < 70.0) c = cabin(vLp + ld * 0.02, ld, -V) * mix(vec3(0.3, 0.33, 0.36), vec3(0.7, 0.78, 0.8), uTint);
  c = c * (1.0 - F) + min(pano(R, 2.4), vec3(mix(0.85, 0.42, uNight))) * F; // (soft: every floor of every building in a windscreen was a zebra)
  // two painted streaks across each pane, the house way of saying glass (docs/EARTH_ART_DIRECTION.md)
  float s = (vLp.y * 0.8 + (abs(vLn.x) > abs(vLn.z) ? vLp.z : vLp.x) - (uSeat.z)) * 0.9, w = max(fwidth(s), 0.002);
  float k = fract(s + 0.1); k = smoothstep(0.3 - w, 0.3 + w, k) * (1.0 - smoothstep(0.42 - w, 0.42 + w, k)) + smoothstep(0.46 - w, 0.46 + w, k) * (1.0 - smoothstep(0.49 - w, 0.49 + w, k));
  c += mix(uSkyH, uSkyH * 0.5 + uAmb * 0.3, uNight) * k * 0.09 * step(uCabA.y, vLp.y) * (1.0 - smoothstep(0.1, 0.4, w));
  c += (uSkyH * 0.25 + uAmb * 0.15) * wet.z * 0.5;
  return c;
}`;
const cabU = (cab) => ({ uCabA: { value: cab.a }, uCabB: { value: cab.b }, uSeat: { value: cab.seat }, uBelt: { value: cab.belt }, uDrv: { value: -1 }, uDrvS: { value: cab.scale }, uTint: { value: 1 }, uCabLit: { value: cab.lit || 0 }, uDrivers: drivers });
const inCab = (m, cab) => ({ uniforms: (m.cab = cabU(cab)), vDecl: 'varying vec3 vLc;', vMain: 'vLc = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;', decl: `${CABIN}\n${PANE}` });
// the same person outside the glass, in an open car: a card that turns to you about its own upright
export function carDriverMaterial(U, cab) {
  const m = new THREE.ShaderMaterial({ name: 'veh-driver', uniforms: { ...U, uDrivers: drivers, uDrv: cab.uDrv }, alphaTest: 0.5, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vPw; varying vec3 vNw; varying float vDist; flat varying float vView; uniform vec3 uCam;
void main() {
  vec3 l = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; vec2 f = normalize(l.xz);
  float a = atan(f.x, -f.y); vView = floor(min(abs(a) / 0.785398 + 0.5, 4.0));
  vUv = vec2((a < 0.0 ? -1.0 : 1.0) * position.x + 0.5, position.y);
  vec4 w = modelMatrix * vec4(f.y * position.x, position.y, -f.x * position.x, 1.0);
  vPw = w.xyz; vNw = vec3(0.0, 1.0, 0.0); vDist = length(w.xyz - uCam);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `${COMMON}
uniform sampler2D uDrivers; uniform float uDrv; varying vec2 vUv; flat varying float vView;
void main() {
  if (uDrv < -0.5) discard;
  vec2 cell = vec2(mod(uDrv, 2.0) * 5.0 + vView, floor(uDrv / 2.0));
  vec4 s = textureLod(uDrivers, (cell + vec2(vUv.x, 1.0 - vUv.y)) / vec2(${DRV.cols}.0, ${DRV.rows}.0), 0.0);
  if (s.a < 0.5) discard;
  gl_FragColor = vec4(s.rgb * (uAmb * 1.5 + uSkyH * 0.35 * (1.0 - uNight) + neonLight(vPw, vec3(0.0, 1.0, 0.0))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  return m;
}
export function carGlassMaterial(U, cab) {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.12, metalness: 0, envMapIntensity: 0 });
  m.name = 'veh-glass2';
  return patch(m, U, inCab(m, cab), (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', FILL).replace('#include <opaque_fragment>', /* glsl */ `{
  vec3 c = paneLook(wN);
  outgoingLight = outgoingLight * 0.7 + c;
}
#include <opaque_fragment>`);
  });
}

// ---------------------------------------------------------------- lamps
// A lens with something in it: fine ribs, a dark reflector, and the bulb, a small hot core where the lamp's middle is.
// Lit all over at one strength it was a sticker. at: the middles of the two lenses (the model's own frame).
export function carLampMaterial(base, at, big) {
  const was = base.onBeforeCompile, a = at?.[0], b = at?.[1] || a;
  if (!a) return base;
  const un = { uBulbA: { value: a }, uBulbB: { value: b }, uBulbR: { value: big ? 0.085 : 0.055 } };
  base.onBeforeCompile = (sh, r) => {
    was.call(base, sh, r);
    Object.assign(sh.uniforms, un);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vLp;\nvoid main() {\n  vLp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec3 vLp; uniform vec3 uBulbA, uBulbB; uniform float uBulbR;\nvoid main() {')
      .replace('vec3 totalEmissiveRadiance = emissive;', `vec3 bd = vLp.x < (uBulbA.x + uBulbB.x) * 0.5 ? (uBulbA.x < uBulbB.x ? uBulbA : uBulbB) : (uBulbA.x < uBulbB.x ? uBulbB : uBulbA);
  float br = length((vLp - bd).xy) / uBulbR, core = exp(-br * br), rib = 0.86 + 0.14 * step(0.35, fract(vLp.x * 46.0 + vLp.y * 9.0));
  vec3 totalEmissiveRadiance = emissive * (0.2 * rib + 1.1 * core);
  diffuseColor.rgb *= (0.7 + 0.3 * rib) * (1.0 - 0.45 * smoothstep(0.9, 1.3, br) * (1.0 - smoothstep(1.3, 1.9, br)));`);
  };
  base.name = 'veh-lamp';
  base.customProgramCacheKey = () => 'veh-lamp';
  return base;
}
