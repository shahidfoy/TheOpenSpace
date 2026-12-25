import * as THREE from 'three';
import { onJr, jrLevel } from '../data/shibuyaRail.js';

// THE LIVING AIR: the small things that move in a street when nobody does anything. Down in the streets only, near you:
//   steam     out of manhole covers in the road and over the curtains of the noodle bars, in round painted puffs
//   drifters  fallen leaves, blossom and handbills that lie about until a gust takes them: the same gusts, at the same
//             6 m/s, that lean the trees over (veg/foliage.js leafWind), and the wake of a car or of your own running
//   splashes  where rain meets the ground: a ring, wider in the puddles, and the few drops it throws up
//   rain      the drops passing through a light: a lamp's cone, a sign's glow, headlights. Dark rain stays dark
//   motes     dust in low sun, and shafts of it between two buildings
// None of it is a veil. Every piece is a few metres across at most, fades before it touches the lens, and only the
// handbills and leaves cover what is behind them: the rest adds light, so a night never gets darker or greyer for it.
// One instanced draw for each kind, and a kind with nothing to show isn't drawn. Phones get the steam and the splashes.

const COUNT = { //      steam, drift, splash, rain, motes, shafts
  ultra: { steam: 9, drift: 44, splash: 200, rain: 640, mote: 150, shaft: 12 },
  high: { steam: 6, drift: 28, splash: 120, rain: 380, mote: 90, shaft: 7 },
  mobile: { steam: 2, drift: 0, splash: 40, rain: 0, mote: 0, shaft: 0 },
};
const MOST = COUNT.ultra;
const DIR = [0.86, 0.51]; // (the way the wind goes: the trees')
const { clamp, smoothstep, lerp } = THREE.MathUtils;

// how hard it blows at (x, z), 0.1 .. 1: the trees' own gusts (leafWind's g), so the leaf on the ground lifts as the
// crown over it leans
export function gustAt(x, z, t) {
  const d = x * DIR[0] + z * DIR[1], c = -x * DIR[1] + z * DIR[0];
  const g = 0.5 + 0.5 * Math.sin((d - 6 * t) * 0.2513 + 0.9 * Math.sin(c * 0.09 + t * 0.21));
  return 0.22 + 0.78 * g * g * (0.62 + 0.38 * Math.sin(t * 0.37 + c * 0.03));
}
// the road shader's own hash (common.js hh), in its own precision: it says where that shader draws its manhole covers
const f = Math.fround, fr = (v) => f(v - Math.floor(v));
export function hh(x, y) {
  let a = fr(f(f(x) * f(443.897))), b = fr(f(f(y) * f(441.423)));
  const d = f(f(a * f(b + f(19.19))) + f(b * f(a + f(19.19))));
  a = f(a + d); b = f(b + d);
  return fr(f(f(a + b) * a));
}
const ROAD = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, minor: 5, service: 6 }; // (osmWorker's classes)

// ---------------------------------------------------------------- shaders
// what the lights near you give a speck of something at p: the street's own list (shading/neon.js) and the four real lamps,
// each a cone under its head
const LIGHTS = /* glsl */ `
uniform int uNeonN; uniform vec4 uNeonP[12]; uniform vec3 uNeonC[12]; uniform vec4 uLampP[4]; uniform vec3 uAmb; uniform float uNight, uTime;
vec3 lightsAt(vec3 p) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    if (i >= uNeonN) break;
    vec3 d = uNeonP[i].xyz - p; float a = max(1.0 - dot(d, d) * uNeonP[i].w, 0.0);
    s += uNeonC[i] * a * a;
  }
  for (int i = 0; i < 4; i++) {
    vec3 d = uLampP[i].xyz - p; float r = length(d.xz);
    s += vec3(1.9, 1.25, 0.72) * uLampP[i].w * step(0.0, d.y) * (1.0 - smoothstep(d.y * 0.5, d.y * 0.85 + 0.25, r)) / (1.0 + 0.12 * d.y * d.y);
  }
  return s;
}
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
`;
// whether the sun reaches a point: one look at the street's own shadow maps (streetShadows.js: two side by side)
const SUN_V = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
void sunAt(vec3 w) {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(w, 1.0);
  #endif
}`;
const SUN_F = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
float litBy(vec3 off) {
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 c = vDirectionalShadowCoord[0].xyz + off; float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
    if (e > 0.49 || c.z > 1.0) return 1.0;
    if (e < 0.075) { vec2 q = (c.xy - 0.5) * 6.0 + 0.5; return texture(directionalShadowMap[0], vec3(0.5 + q.x * 0.5, q.y, c.z - 0.0002)); }
    return texture(directionalShadowMap[0], vec3(c.x * 0.5, c.y, c.z - 0.0004));
  #else
    return 1.0;
  #endif
}`;
const OUT = '\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n';

// (the light goes onto the picture without its alpha, which says what the surface behind is: post/ink.js)
const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

const STEAM_V = /* glsl */ `
${LIGHTS}
attribute vec4 aAt; attribute vec4 aHow; // where; how strong, seed, kind (0 a manhole, 1 a kitchen), the way out of its wall
uniform vec3 uSunC; uniform float uGust;
varying vec2 vQ; varying vec4 vHow; varying vec3 vLit; varying vec3 vShade;
void main() {
  float k = aHow.z; vec2 size = mix(vec2(2.3, 3.3), vec2(2.1, 2.2), k);
  vec3 to = cameraPosition - aAt.xyz; float dist = length(to);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x) + 1e-5);
  vec2 q = vec2(position.x * size.x, (position.y + 0.5) * size.y);
  float up = q.y / size.y;
  vec3 p = aAt.xyz + side * q.x + vec3(0.0, q.y, 0.0);
  // (it leans over with the wind as it rises, and out from the wall it comes from)
  p.xz += vec2(0.86, 0.51) * up * up * (0.35 + 1.3 * uGust) * mix(1.0, 0.35, k) + vec2(sin(aHow.w), cos(aHow.w)) * k * (0.1 + 0.5 * up);
  vQ = q; vHow = aHow;
  vHow.x *= smoothstep(1.6, 3.4, dist) * (1.0 - smoothstep(34.0, 46.0, dist));
  vec3 near = lightsAt(aAt.xyz + vec3(0.0, 1.0, 0.0)); near = near / (1.0 + 0.8 * max(near.r, max(near.g, near.b)));
  // two tones, as a cloud is painted: the side the light is on and the side it isn't
  vec3 sky = mix(uAmb, vec3(dot(uAmb, vec3(0.3, 0.5, 0.2))), 0.45); // (paler than the blue it stands in, or at night it is a ghost)
  vLit = sky * 1.2 + uSunC * 0.14 + near * 0.95 + vec3(0.05) * uNight;
  vShade = mix(uAmb, sky, 0.4) * vec3(0.80, 0.86, 0.98) + uSunC * 0.05 + near * 0.45 + vec3(0.02, 0.022, 0.035) * uNight;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const STEAM_F = /* glsl */ `
uniform float uTime; varying vec2 vQ; varying vec4 vHow; varying vec3 vLit; varying vec3 vShade;
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() {
  if (vHow.x < 0.01) discard;
  float k = vHow.z, H = mix(2.9, 1.95, k), cover = 0.0; vec3 col = vec3(0.0);
  // a chain of puffs, each let go at the bottom, swelling as it climbs and coming apart from below as it cools
  float w = vn(vQ * 3.2 + vec2(vHow.y * 7.0, -uTime * 0.9)) - 0.5, w2 = vn(vQ * 8.0 + vec2(vHow.y * 3.0, -uTime * 1.3)) - 0.5;
  for (int i = 0; i < PUFFS; i++) {
    float t = uTime * mix(0.17, 0.24, k) + (float(i) + 0.35 * h1(float(i) + vHow.y)) / float(PUFFS), life = fract(t), id = floor(t) * 7.0 + float(i) + vHow.y * 31.0;
    float s = h1(id) - 0.5, r = mix(mix(0.25, 0.12, k), 0.60, pow(life, 0.8)) * (0.75 + 0.5 * h1(id + 3.0)) * mix(1.0, 0.85, k);
    vec2 c = vec2(s * (mix(0.42, 0.7, k) + 0.6 * life) + 0.12 * sin(uTime * 0.8 + float(i) * 2.0) * life, 0.02 + life * (H - 0.6));
    vec2 d = (vQ - c) / r; float l = length(d) + w * (0.8 + 0.9 * life) + w2 * (0.35 + 0.4 * life);
    float a = 1.0 - smoothstep(0.45, 1.0, l);
    if (a <= 0.0) continue;
    float gone = smoothstep(0.35, 1.0, life); // (eaten away from the lower side, until a thin bright rim is left)
    a *= smoothstep(gone * 1.25 - 0.35, gone * 1.25 + 0.05, length(d - vec2(0.25 * s, -0.55)) + w * 0.5);
    a *= smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.55, 1.0, life)) * mix(0.42, 0.55, k);
    float lit = smoothstep(-0.25, 0.25, dot(d, vec2(-0.45, 0.89)) + w * 0.8);
    col = mix(col, mix(vShade, vLit, lit), a / max(a + cover * (1.0 - a), 1e-3)); cover = a + cover * (1.0 - a);
  }
  cover *= vHow.x * smoothstep(0.0, 0.12, vQ.y);
  gl_FragColor = vec4(col, 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover * 0.72); // (it takes away less than it gives)
}`;

// what lies on the street: where it is, but in depth 0.3 m nearer. The street as drawn can stand a little over the height
// you walk at (its triangles are longer than the ground's), and on Paris's roads leaves lay unseen under it
const ON_GROUND = /* glsl */ `
vec4 onGround(vec3 p) {
  vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0), b = projectionMatrix * viewMatrix * vec4(p + normalize(cameraPosition - p) * 0.3, 1.0);
  if (b.w > 0.1) a.z = b.z / b.w * a.w;
  return a;
}`;
const DRIFT_V = /* glsl */ `
${LIGHTS}
${SUN_V}
attribute vec4 aAt; attribute vec4 aHow; // where, size; turned (x, y, z), what (0 leaf, 1 ginkgo, 2 petal, 3 handbill) + shade
varying vec2 vP; varying vec4 vWhat; varying vec3 vFill; varying float vSun;
uniform vec3 uSunD;
mat3 rx(float a) { float s = sin(a), c = cos(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }
mat3 ry(float a) { float s = sin(a), c = cos(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
mat3 rz(float a) { float s = sin(a), c = cos(a); return mat3(c, s, 0, -s, c, 0, 0, 0, 1); }
${ON_GROUND}
void main() {
  float what = floor(aHow.w), bill = step(2.5, what);
  vP = position.xz * 2.0; vWhat = vec4(what, fract(aHow.w), aAt.w, aHow.x);
  vec3 q = vec3(position.x * mix(1.0, 0.71, bill), 0.0, position.z), n;
  // (a sheet of paper is never flat, nor a dry leaf: it curls along itself, more while it flies)
  float curl = (0.35 + 0.5 * min(1.0, abs(sin(aHow.x)) * 2.0)) * mix(0.9, 1.0, bill), g = position.z * 2.0;
  q.y = curl * 0.22 * g * g + 0.05 * bill * position.x * g; n = normalize(vec3(0.0, 1.0, -curl * 0.88 * g));
  mat3 R = ry(aHow.y) * rx(aHow.x) * rz(aHow.z);
  vec3 p = aAt.xyz + R * q * aAt.w; n = R * n;
  if (dot(n, cameraPosition - p) < 0.0) n = -n;
  vSun = smoothstep(-0.05, 0.2, dot(n, uSunD));
  vec3 near = lightsAt(p);
  vFill = uAmb * (0.85 + 0.25 * n.y) + near / (1.0 + 0.7 * max(near.r, max(near.g, near.b)));
  sunAt(p + n * 0.05);
  p = mix(aAt.xyz, p, smoothstep(0.7, 2.2, distance(aAt.xyz, cameraPosition))); // (one right at the lens was a hand across the picture)
  gl_Position = onGround(p);
}`;
const DRIFT_F = /* glsl */ `
${SUN_F}
uniform vec3 uSunC;
varying vec2 vP; varying vec4 vWhat; varying vec3 vFill; varying float vSun;
float bar(vec2 p, vec2 a, vec2 b) { vec2 w = fwidth(p) * 0.7 + 1e-4, s = smoothstep(a - w, a + w, p) - smoothstep(b - w, b + w, p); return clamp(s.x, 0.0, 1.0) * clamp(s.y, 0.0, 1.0); }
void main() {
  vec2 p = vP; float h = vWhat.y; vec3 c;
  if (vWhat.x > 2.5) { // a handbill: one loud block cut along a leaning line, a rule or two of small print
    vec3 paper = vec3(0.93, 0.89, 0.78), ink = vec3(0.06, 0.05, 0.075), loud = h < 0.3 ? vec3(0.95, 0.24, 0.05) : h < 0.55 ? vec3(0.92, 0.10, 0.36) : h < 0.8 ? vec3(0.06, 0.55, 0.72) : vec3(0.95, 0.68, 0.06);
    float cut = p.y * 0.21 + p.x, w = fwidth(cut) + 1e-3;
    c = paper;
    c = mix(c, loud, bar(p, vec2(-0.86, -0.88), vec2(0.86, 0.22)) * smoothstep(-0.3 - w, -0.3 + w, cut));
    c = mix(c, ink, bar(p, vec2(-0.86, -0.88), vec2(0.86, 0.22)) * (1.0 - smoothstep(-0.36 - w, -0.36 + w, cut)));
    c = mix(c, ink, max(bar(p, vec2(-0.86, 0.36), vec2(0.4, 0.48)), max(bar(p, vec2(-0.86, 0.58), vec2(0.8, 0.63)), bar(p, vec2(-0.86, 0.72), vec2(0.55, 0.77)))) * 0.85);
    if (!gl_FrontFacing) c = mix(paper * 0.92, c, 0.06);
  } else {
    float e, v = 0.0;
    if (vWhat.x < 0.5) { // a leaf with a stalk, its edge a little toothed
      e = abs(p.x) / max(0.60 * (1.0 - p.y * p.y) * (0.88 + 0.12 * cos(p.y * 16.0)) * (1.0 + 0.25 * p.y), 0.02); e = min(e, max(abs(p.x) / 0.05, abs(p.y) / 0.99));
      v = max(1.0 - smoothstep(0.03, 0.06, abs(p.x)), 0.5 * (1.0 - smoothstep(0.02, 0.06, abs(fract((p.y - abs(p.x) * 0.8) * 3.0) - 0.5) / 3.0)));
      c = h < 0.4 ? vec3(0.68, 0.24, 0.05) : h < 0.75 ? vec3(0.66, 0.38, 0.07) : vec3(0.36, 0.13, 0.05);
    } else if (vWhat.x < 1.5) { // the ginkgo's fan
      vec2 g = p + vec2(0.0, 0.9); float r = length(g), t = atan(g.x, g.y);
      e = max(r / (1.75 + 0.06 * sin(t * 16.0) - 0.5 * smoothstep(0.16, 0.0, abs(t))), abs(t) / 0.72); e = min(e, max(abs(g.x + 0.1 * g.y) / 0.06, max(-g.y / 0.1, g.y * 1.6)));
      v = 0.4 * step(0.5, fract(t * 7.0)); c = mix(vec3(0.86, 0.55, 0.03), vec3(0.72, 0.60, 0.08), h);
    } else { e = length(vec2(p.x * 1.4, p.y)) + 0.25 * smoothstep(0.2, 0.0, abs(p.x)) * smoothstep(0.5, 1.0, p.y); c = mix(vec3(0.98, 0.66, 0.74), vec3(1.0, 0.82, 0.87), h); }
    if (e > 1.0) discard;
    c *= (1.0 - 0.25 * v) * mix(0.72, 1.0, step(e, 0.86)) * (gl_FrontFacing ? 1.0 : 0.82);
  }
  gl_FragColor = vec4(c * (vFill + uSunC * 0.27 * vSun * litBy(vec3(0.0))), 1.0);${OUT}
  gl_FragColor.a = 1.5; // (told to the ink pass as leaves are: a full line round something this small was a black scrap)
}`;

const SPLASH_V = /* glsl */ `
${LIGHTS}
attribute vec4 aAt; attribute float aPart; // where, seed; 0: the ring on the ground, 1: what it throws up
uniform float uWet; uniform vec3 uSkyH;
varying vec2 vP; varying vec4 vK; varying vec3 vC;
float h2(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
${ON_GROUND}
void main() {
  float t = uTime * (1.5 + aAt.w) + aAt.w * 17.0, life = fract(t), id = floor(t) + aAt.w * 131.0;
  vec3 at = aAt.xyz; at.xz += (vec2(h1(id), h1(id + 7.0)) - 0.5) * 0.9;
  // (the same puddles as the road shader and the mirror draw)
  float pd = vn(at.xz * 0.16) * 0.65 + vn(at.xz * 0.6) * 0.35, pud = smoothstep(0.69 - 0.12 * uWet, 0.75 - 0.1 * uWet, pd);
  float d = distance(cameraPosition, at), size; vec3 p = at;
  if (aPart < 0.5) { size = mix(0.055, 0.17, pud) * (0.7 + 0.6 * h1(id + 3.0)); p += vec3(position.x, 0.0, position.y) * 2.0 * size; p.y += 0.012; }
  else {
    size = mix(0.05, 0.085, h1(id + 5.0)); vec3 to = cameraPosition - at, side = normalize(vec3(to.z, 0.0, -to.x) + 1e-5);
    p += side * position.x * 2.0 * size + vec3(0.0, (position.y + 0.5) * 2.0 * size, 0.0);
  }
  vP = position.xy * 2.0; vK = vec4(life, aPart, h1(id + 11.0), mix(0.55, 1.0, pud) * smoothstep(0.8, 1.8, d) * (1.0 - smoothstep(12.0, 17.0, d)));
  vec3 near = lightsAt(at + vec3(0.0, 0.4, 0.0));
  vC = uSkyH * 0.32 * (1.0 - uNight) + uAmb * 0.7 + near / (1.0 + 0.6 * max(near.r, max(near.g, near.b))) * 0.8;
  gl_Position = onGround(p);
}`;
const SPLASH_F = /* glsl */ `
varying vec2 vP; varying vec4 vK; varying vec3 vC;
void main() {
  float a, life = vK.x;
  if (vK.y < 0.5) {
    float r = length(vP), at = 0.16 + 0.78 * sqrt(life), w = 0.07 + fwidth(r);
    a = (1.0 - smoothstep(0.0, w, abs(r - at))) + 0.6 * (1.0 - smoothstep(0.0, w, abs(r - at * 0.52))) * step(0.25, life);
    a *= (1.0 - life) * (1.0 - life) * 0.9;
  } else { // four drops on their arcs, up and out and down again
    float t = life * 2.2; a = 0.0;
    for (int i = 0; i < 4; i++) {
      float s = fract(vK.z * (3.1 + float(i) * 2.7) + float(i) * 0.27), vx = (float(i) - 1.5) * 0.42 + (s - 0.5) * 0.5, vy = 2.0 + 1.4 * s;
      vec2 c = vec2(vx * t, -1.0 + (vy * t - 1.75 * t * t) * 1.05); a = max(a, 1.0 - smoothstep(0.05, 0.12, length((vP - c) * vec2(1.0, 0.75))));
    }
    a *= step(life, 0.46) * 0.8;
  }
  a *= vK.w; if (a < 0.01) discard;
  gl_FragColor = vec4(vC, 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
}`;

const RAIN_V = /* glsl */ `
${LIGHTS}
attribute vec4 aAt; uniform vec3 uFall, uBox; uniform float uOpen;
varying vec2 vP; varying vec3 vC;
void main() {
  // each drop falls for ever through a box of air that goes with you
  vec3 S = vec3(20.0, 9.0, 20.0), p = aAt.xyz * S + uFall * uTime * (0.9 + 0.2 * aAt.w);
  p = uBox + mod(p - uBox, S) - S * 0.5;
  vec3 to = p - cameraPosition; float d = length(to);
  vec3 dir = normalize(uFall), side = normalize(cross(dir, to));
  float wide = max(0.0035, d * 0.0008), len = 0.42 + 0.3 * aAt.w;
  vec3 near = lightsAt(p); float most = max(near.r, max(near.g, near.b));
  vC = (near / (1.0 + 0.5 * most) * 0.62 * smoothstep(0.03, 0.3, most) + uAmb * 0.09) * uOpen * smoothstep(1.2, 2.8, d) * (1.0 - smoothstep(8.0, 11.0, length(to.xz)));
  if (max(vC.r, max(vC.g, vC.b)) < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  p += side * position.x * 2.0 * wide - dir * (position.y + 0.5) * len;
  vP = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const RAIN_F = /* glsl */ `
varying vec2 vP; varying vec3 vC;
void main() {
  gl_FragColor = vec4(vC, 1.0);${OUT}
  float a = (1.0 - 4.0 * vP.x * vP.x) * smoothstep(0.5, 0.0, vP.y) * smoothstep(-0.5, -0.38, vP.y);
  gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
}`;

const MOTE_V = /* glsl */ `
${SUN_V}
attribute vec4 aAt; uniform vec3 uBox, uSunC, uSunD; uniform float uTime, uMote, uFoot;
varying vec2 vP; varying vec3 vC;
void main() {
  vec3 S = vec3(15.0, 3.2, 15.0), p = aAt.xyz * S; float t = uTime * 0.35 + aAt.w * 40.0;
  p += vec3(0.86, 0.0, 0.51) * uTime * (0.12 + 0.18 * aAt.w) + vec3(sin(t), sin(t * 0.7 + 1.0) * 0.8, cos(t * 0.9)) * 0.35;
  p = uBox + mod(p - uBox, S) - S * 0.5; p.y -= uBox.y - uFoot;
  vec3 to = p - cameraPosition; float d = length(to);
  float glint = 0.55 + 0.45 * sin(uTime * (1.0 + 2.0 * aAt.w) + aAt.w * 90.0);
  vC = uSunC * vec3(1.0, 0.9, 0.72) * uMote * glint * (0.14 + 0.9 * pow(max(dot(to / d, uSunD), 0.0), 3.0)) * smoothstep(1.0, 2.2, d) * (1.0 - smoothstep(5.0, 7.4, length(to.xz)));
  vP = position.xy * 2.0; sunAt(p);
  vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * 2.0 * max(0.008 + 0.009 * aAt.w * aAt.w, d * 0.0022);
  gl_Position = projectionMatrix * v;
}`;
const MOTE_F = /* glsl */ `
${SUN_F}
varying vec2 vP; varying vec3 vC;
void main() {
  float r = length(vP); if (r > 1.0) discard;
  gl_FragColor = vec4(vC, 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * (1.0 - r) * (1.0 - r) * 0.5 * litBy(vec3(0.0)), 0.0);
}`;
// a shaft: a long card laid along the sun's own rays, seen only where the sun really comes through and there is shade
// beside it, so an open square has none and the gap between two buildings has
const SHAFT_V = /* glsl */ `
${SUN_V}
attribute vec4 aAt; uniform vec3 uSunC, uSunD; uniform float uTime, uMote;
varying vec2 vP; varying vec3 vC; varying vec3 vSide;
void main() {
  float s = fract(aAt.w * 7.13), len = min(17.0, 8.0 / max(uSunD.y, 0.08)), wide = mix(0.7, 1.9, s);
  vec3 mid = aAt.xyz + uSunD * len * 0.45, side = normalize(cross(uSunD, mid - cameraPosition) + 1e-5);
  vec3 p = aAt.xyz + uSunD * (position.y + 0.5) * len + side * position.x * 2.0 * wide;
  float d = distance(cameraPosition, p); vec3 dir = (p - cameraPosition) / d;
  vP = vec2(position.x * 2.0, position.y + 0.5);
  vC = uSunC * uMote * 0.062 * (0.3 + 1.1 * pow(max(dot(dir, uSunD), 0.0), 2.0)) * (0.75 + 0.25 * sin(uTime * 0.3 + aAt.w * 40.0)) * smoothstep(2.0, 5.0, d) * (1.0 - smoothstep(24.0, 32.0, d));
  sunAt(p); vSide = vec3(0.0);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vSide = (directionalShadowMatrix[0] * vec4(side * 2.6, 0.0)).xyz;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SHAFT_F = /* glsl */ `
${SUN_F}
varying vec2 vP; varying vec3 vC; varying vec3 vSide;
void main() {
  float a = 1.0 - vP.x * vP.x; a *= a * smoothstep(0.0, 0.12, vP.y) * (1.0 - smoothstep(0.55, 1.0, vP.y));
  if (a * vC.r < 0.002) discard;
  // (read at six places across it, so that it has soft sides: at one, the gaps in a tree drew it as hard scratches)
  float me = (litBy(vSide * 0.05) + litBy(vSide * -0.05) + litBy(vSide * 0.14) + litBy(vSide * -0.14) + litBy(vSide * 0.25) + litBy(vSide * -0.25)) / 6.0; me *= me;
  a *= me * (1.0 - 0.94 * min(litBy(vSide), litBy(-vSide)));
  gl_FragColor = vec4(vC, 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
}`;

// ----------------------------------------------------------------
const quad = () => new THREE.PlaneGeometry(1, 1);
const rand4 = (n) => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > z) !== (P[j + 1] > z) && x < (P[j] - P[i]) * (z - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c; return c; };

export class AmbientFx {
  constructor(view) {
    this.view = view;
    const O = view.osm.U;
    this.U = {
      uNeonN: O.uNeonN, uNeonP: O.uNeonP, uNeonC: O.uNeonC, uAmb: O.uAmb, uNight: O.uNight, uTime: O.uTime, uWet: O.uWet, uSkyH: O.uSkyH,
      uLampP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -1e5, 0, 0)) },
      uSunC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uGust: { value: 0.3 },
      uFall: { value: new THREE.Vector3(0, -9, 0) }, uBox: { value: new THREE.Vector3() }, uOpen: { value: 1 }, uMote: { value: 0 }, uFoot: { value: 0 },
    };
    this.group = new THREE.Group(); this.group.name = 'ambient-fx'; view.scene.add(this.group);
    this.K = {};
    this.org = view.origin; this.wait = 0; this.colT = 0; this.cols = []; this.open = 1; this.n = {};
    this.boxes = new WeakMap(); this.steamAt = []; this.bits = []; this.turn = 0;
  }
  // one kind, made the first time it is wanted (a phone never builds what it never shows)
  kind(name) {
    if (this.K[name]) return this.K[name];
    const n = MOST[name], phone = this.phone, two = (g) => { const h = g.clone(); return [g, h]; };
    let g, m, attrs;
    const mat = (v, fs, o = {}) => {
      const lit = fs.includes('directionalShadowMap');
      const { defines, ...rest } = o;
      return new THREE.ShaderMaterial({ name: `ambient-${name}`, vertexShader: v, fragmentShader: fs, uniforms: { ...(lit ? THREE.UniformsUtils.clone(THREE.UniformsLib.lights) : {}), ...this.U }, lights: lit, defines: defines || {}, ...rest });
    };
    if (name === 'steam') { g = quad(); m = mat(STEAM_V, STEAM_F, { ...GLOW, side: THREE.DoubleSide, defines: { PUFFS: phone ? 6 : 10 } }); attrs = { aAt: 4, aHow: 4 }; }
    if (name === 'drift') { g = new THREE.PlaneGeometry(1, 1, 1, 4).rotateX(-Math.PI / 2); m = mat(DRIFT_V, DRIFT_F, { side: THREE.DoubleSide }); attrs = { aAt: 4, aHow: 4 }; }
    if (name === 'splash') {
      const [a, b] = two(quad()); g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3));
      g.setAttribute('aPart', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1));
      g.setIndex([...a.index.array, ...Array.from(b.index.array, (i) => i + 4)]);
      m = mat(SPLASH_V, SPLASH_F, { ...GLOW, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); attrs = { aAt: 4 };
    }
    if (name === 'rain') { g = quad(); m = mat(RAIN_V, RAIN_F, { ...GLOW, side: THREE.DoubleSide }); attrs = { aAt: rand4(n) }; }
    if (name === 'mote') { g = quad(); m = mat(MOTE_V, MOTE_F, GLOW); attrs = { aAt: rand4(n) }; }
    if (name === 'shaft') { g = new THREE.PlaneGeometry(1, 1, 1, 6); m = mat(SHAFT_V, SHAFT_F, { ...GLOW, side: THREE.DoubleSide }); attrs = { aAt: 4 }; }
    const G = new THREE.InstancedBufferGeometry(); G.index = g.index; for (const k of Object.keys(g.attributes)) G.setAttribute(k, g.attributes[k]);
    const A = {};
    for (const [k, v] of Object.entries(attrs)) { A[k] = new THREE.InstancedBufferAttribute(typeof v === 'number' ? new Float32Array(n * v) : v, 4); if (typeof v === 'number') A[k].setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, A[k]); }
    G.instanceCount = 0;
    const M = new THREE.Mesh(G, m); M.name = `ambient-${name}`; M.frustumCulled = false; M.renderOrder = name === 'drift' ? 0 : 14; M.visible = false;
    this.group.add(M);
    return (this.K[name] = { M, G, A });
  }
  show(name, n) { const k = this.K[name]; if (!n && !k) return null; const q = k || this.kind(name); q.G.instanceCount = n; q.M.visible = n > 0; return n ? q : null; }

  // ---------------- what stands where
  // is (x, z) at height y inside a wall?
  walled(x, z, y) {
    for (const b of this.cols) if (b.kind === 'solid' && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && y > b.min.y && y < b.max.y && inPoly(b.poly, x, z)) return true;
    return false;
  }
  // is there something over (x, y, z) that keeps the rain off: a deck, a bridge, a building's overhang?
  roofed(x, y, z) {
    for (const b of this.cols) if (b.kind === 'solid' && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > y + 2.5 && inPoly(b.poly, x, z)) return true;
    const V = this.view, P = V.osm.plateau;
    if (!P?.inside(x, z)) return false;
    const g = V.water.geo.unproject(x, z), L = P.levelsAt(g.lat, g.lon);
    if (L && L.some((h) => h > y + 2.4)) return true;
    // (the expressway's deck, and Shibuya's railway on its columns with the concourse and the way in to it below)
    for (const Z of P.zones) {
      if (Z.state !== 'ready' || Z.off == null || !(Z.express || Z.station)) continue;
      const lx = x - Z.group.position.x, lz = z - Z.group.position.z, ly = y - Z.off;
      if (Z.express && (Z.express.deckAt(lx, lz) ?? -1e9) > ly + 2.4) return true;
      if (Z.station && jrLevel(lz) > ly + 2.4 && (onJr(lx, lz) || (lx > 46.4 && lx < 67 && lz > 46.8 && lz < 59.8))) return true;
    }
    return false;
  }

  // the manhole covers the road shader draws near you, and the food shops' curtains, that let off steam. A step at a time
  // (yield): all the streets of all the map's tiles at once held a frame up by 4 ms
  * search(F, ahead) {
    const V = this.view, out = [], R = 44, P = V.osm.plateau, am = V.info.lon < -30;
    const put = (x, z, y, kind, face, seed) => { const d = Math.hypot(x - ahead.x, z - ahead.z); if (d < R) out.push({ x, y, z, kind, face, seed, d: d + (kind ? 0 : 4), key: `${kind}${Math.round(x * 2)},${Math.round(z * 2)}` }); };
    if (P?.insideSurvey(F.x, F.z)) {
      const c = 13, i0 = Math.floor((F.x - R) / c), i1 = Math.floor((F.x + R) / c), j0 = Math.floor((F.z - R) / c), j1 = Math.floor((F.z + R) / c);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const h = hh(i + 61, j + 61);
        if (h >= 0.4 || h * 25 % 1 > 0.55) continue; // (half of them: a street where every cover steams is a set)
        const x = (i + 0.5 + (hh(i + 62, j + 62) - 0.5) * 0.8) * c, z = (j + 0.5 + (hh(i + 63, j + 63) - 0.5) * 0.8) * c;
        if (P.roadAt(x, z)) put(x, z, null, 0, 0, h * 2.5);
      }
    }
    for (const Z of P?.zones || []) {
      if (Z.state !== 'ready' || !Z.group?.visible || !Z.meta?.shops) continue;
      yield;
      const g = Z.group.position, S = this.curtains(Z.meta.shops);
      for (let i = 0; i + 5 < S.length; i += 6) { const x = S[i + 1] + g.x, z = S[i + 2] + g.z; if (Math.abs(x - F.x) < R && Math.abs(z - F.z) < R) put(x + Math.sin(S[i + 3]) * 0.12, z + Math.cos(S[i + 3]) * 0.12, S[i + 4] + g.y + 2.15, 1, S[i + 3], S[i + 5]); }
    }
    for (const t of V.osm.tiles?.values() || []) {
      const M = t.mesh, D = t.data?.rd, B = t.box;
      if (!M || !D || !B || F.x < B[0] - R || F.x > B[1] + R || F.z < B[2] - R || F.z > B[3] + R) continue;
      yield;
      const cs = Math.cos(M.rotation.y), sn = Math.sin(M.rotation.y), W = (x, z) => [x * cs + z * sn + M.position.x, -x * sn + z * cs + M.position.z];
      const lx = (F.x - M.position.x) * cs - (F.z - M.position.z) * sn, lz = (F.x - M.position.x) * sn + (F.z - M.position.z) * cs;
      for (const L of D.lines || []) {
        const cls = ROAD[L.cls];
        if (cls == null || L.dead || L.bridge || L.rise || L.hw > 29) continue;
        const p = L.pts;
        let b = this.boxes.get(L);
        if (!b) { b = [Infinity, -Infinity, Infinity, -Infinity]; for (let k = 0; k + 1 < p.length; k += 2) { b[0] = Math.min(b[0], p[k]); b[1] = Math.max(b[1], p[k]); b[2] = Math.min(b[2], p[k + 1]); b[3] = Math.max(b[3], p[k + 1]); } this.boxes.set(L, b); }
        if (lx < b[0] - R || lx > b[1] + R || lz < b[2] - R || lz > b[3] + R) continue;
        for (let k = 0, run = 0; k + 3 < p.length; k += 2) {
          const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], len = Math.hypot(ex, ez);
          if (len > 0.01 && Math.min(Math.hypot(p[k] - lx, p[k + 1] - lz), Math.hypot(p[k + 2] - lx, p[k + 3] - lz)) < R + len) for (let mk = Math.floor(run / 23); mk <= Math.floor((run + len) / 23); mk++) {
            const h = hh(mk, cls + 3), a = mk * 23 + 6 + h * 10;
            if (h >= 0.45 || a < run || a >= run + len || (!am && h * 25 % 1 > 0.5)) continue;
            let clear = true;
            for (let q = 0; q + 2 < (L.jx?.length || 0); q += 3) if (a > L.jx[q] - L.jx[q + 1] - 1 && a < L.jx[q] + L.jx[q + 2] + 1) clear = false; // (none is drawn inside a junction)
            if (!clear) continue;
            const x = (Math.floor(h * 7) - 3) * 0.6, u = (a - run) / len, nx = -ez / len, nz = ex / len;
            const [wx, wz] = W(p[k] + ex * u - nx * x, p[k + 1] + ez * u - nz * x);
            if (!P?.insideSurvey(wx, wz)) put(wx, wz, null, 0, 0, h * 2.2);
          }
          run += len;
        }
      }
      yield;
      const it = t.props && D.items ? this.curtains(D.items) : [];
      for (let i = 0; i + 5 < it.length; i += 6) {
        const [x, z] = W(it[i + 1], it[i + 2]);
        if (Math.abs(x - F.x) < R && Math.abs(z - F.z) < R) put(x, z, null, 1, it[i + 3] + M.rotation.y, it[i + 5]);
      }
    }
    for (const s of V.osm.cities?.steam() || []) put(s.x, s.z, s.y, s.kind, s.face, s.seed); // (a food cart's pan: cityStretch.js)
    return out.sort((a, b) => a.d - b.d);
  }
  sources(F, ahead) { const g = this.search(F, ahead); let q; do q = g.next(); while (!q.done); return q.value; }
  // the shop curtains in a street's list of pieces (osmWorker.js IT.noren), those of the places that cook
  curtains(items) {
    let c = this.boxes.get(items);
    if (!c) { c = []; for (let i = 0; i + 5 < items.length; i += 6) if (items[i] === 21 && items[i + 5] < 0.6) c.push(...items.slice(i, i + 6)); this.boxes.set(items, c); }
    return c;
  }
  steam(dt, F, ahead, n, k) {
    const L = this.steamAt;
    if ((this.wait -= dt) <= 0) (this.looking ||= this.search(F.clone(), ahead));
    const found = this.looking?.next();
    if (found?.done) {
      this.looking = null; this.wait = 0.8;
      const pick = [];
      for (const s of found.value) { if (pick.length >= n) break; if (!pick.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < (s.kind && q.kind ? 5 : 9))) pick.push(s); }
      for (const s of L) s.want = pick.some((q) => q.key === s.key) ? 1 : 0;
      for (const s of pick) if (L.length < MOST.steam && !L.some((q) => q.key === s.key)) {
        s.y ??= this.view.standAtXZ(s.x, s.z, this.view.groundAtXZ(s.x, s.z) + 0.3) + (s.kind ? 2.15 : 0);
        s.on = 0; s.want = 1; L.push(s);
      }
    }
    for (let i = L.length - 1; i >= 0; i--) { const s = L[i]; s.on += Math.sign(s.want - s.on) * Math.min(Math.abs(s.want - s.on), dt * 0.7); if (!s.want && s.on <= 0) L.splice(i, 1); }
    const q = this.show('steam', k > 0.01 ? L.length : 0);
    if (!q) return;
    // (from the back forward: they lie over one another)
    const c = this.view.camera.position; L.sort((a, b) => (b.x - c.x) ** 2 + (b.z - c.z) ** 2 - (a.x - c.x) ** 2 - (a.z - c.z) ** 2);
    L.forEach((s, i) => { q.A.aAt.setXYZW(i, s.x, s.y, s.z, 1); q.A.aHow.setXYZW(i, s.on * k * (s.kind ? 0.85 : 1), s.seed, s.kind, s.face); });
    q.A.aAt.needsUpdate = q.A.aHow.needsUpdate = true;
  }

  // ---------------- leaves and handbills
  drop(b, F, first) {
    // somewhere ahead of you, on the ground, or let go by a tree
    const a = (Math.random() - 0.5) * 2.2 + Math.atan2(_f.x, _f.z), r = 2.5 + Math.sqrt(Math.random()) * 11, S = this.view.osm.U.uSeason.value;
    b.x = F.x + Math.sin(a) * r; b.z = F.z + Math.cos(a) * r;
    b.gy = this.view.standAtXZ(b.x, b.z, F.y + 0.4);
    if (this.walled(b.x, b.z, b.gy + 0.3) || Math.abs(b.gy - F.y) > 4) { b.wait = 0.2; b.s = 0; return; }
    const paper = !this.raining && this.view.cityK > 0.35 && Math.random() < 0.3, petal = Math.random() * (S.x + S.y) < S.y;
    b.what = paper ? 3 : petal ? 2 : this.asia && Math.random() < 0.55 ? 1 : 0;
    b.size = paper ? 0.24 + Math.random() * 0.06 : petal ? 0.035 + Math.random() * 0.015 : 0.12 + Math.random() * 0.05;
    b.tone = Math.random() * 0.98;
    const fall = !paper && !first && !this.raining && Math.random() < 0.55;
    b.y = b.gy + (fall ? 2.5 + Math.random() * 4 : 0.02); b.rest = !fall;
    b.vx = b.vy = b.vz = 0; b.rx = b.rz = 0; b.ry = Math.random() * 6.28; b.wx = (Math.random() - 0.5) * 7; b.wy = (Math.random() - 0.5) * 3; b.wz = (Math.random() - 0.5) * 5;
    b.s = 0; b.age = 0; b.max = 14 + Math.random() * 22; b.wait = 0; b.heavy = 0.42 + Math.random() * 0.3;
  }
  drift(dt, F, n) {
    const B = this.bits, V = this.view, t = V.osm.U.uTime.value, h = Math.min(dt, 0.05);
    while (B.length < n) { const b = {}; B.push(b); this.drop(b, F, true); }
    if (B.length > n) B.length = n;
    const q = this.show('drift', n);
    if (!q) return;
    const P = V.walk.active ? V.walk.ctrl : null, pv = P?.vel, run = pv ? Math.hypot(pv.x, pv.z) : 0;
    this.near = this.near || [];
    if (this.turn % 15 === 0) this.near = [...(V.life?.cars || []).filter((c) => c.live && c.speed > 3), ...(V.drive.active && V.drive.car ? [V.drive.car] : [])].filter((c) => (c.pos.x - F.x) ** 2 + (c.pos.z - F.z) ** 2 < 900);
    this.up = B.reduce((a, b) => a + (b.rest ? 0 : 1), 0);
    for (let i = 0; i < n; i++) {
      const b = B[i];
      if (b.wait > 0) { if ((b.wait -= dt) <= 0) this.drop(b, F); q.A.aAt.setXYZW(i, 0, -1e5, 0, 0); continue; }
      b.age += dt;
      const far = Math.hypot(b.x - F.x, b.z - F.z), out = b.age > b.max || far > 19;
      b.s += ((out ? 0 : 1) - b.s) * Math.min(1, dt * 3);
      if (out && b.s < 0.05) { this.drop(b, F); q.A.aAt.setXYZW(i, 0, -1e5, 0, 0); continue; }
      // the ground and the walls, a few of them each frame
      if ((this.turn + i) % 7 === 0 && !b.rest) {
        const y = V.standAtXZ(b.x, b.z, b.y + 0.35);
        b.gy = y;
        if (this.walled(b.x + b.vx * 0.2, b.z + b.vz * 0.2, b.y + 0.05)) { b.vx *= -0.35; b.vz *= -0.35; b.vy = Math.max(b.vy, 0.4); b.held = 0.7; }
      }
      const g = gustAt(b.x, b.z, t), up = b.y - b.gy;
      // the wake of a car, and of you at a run
      let kx = 0, kz = 0, ky = 0;
      for (const c of this.near) {
        const v = c.speed ?? Math.hypot(c.vel?.x || 0, c.vel?.z || 0), dx = b.x - c.pos.x, dz = b.z - c.pos.z, d2 = dx * dx + dz * dz;
        if (d2 < 14 && v > 3) { const k = (1 - d2 / 14) * Math.min(v, 14), s = Math.sin(c.yaw || 0), w = -Math.cos(c.yaw || 0); kx += s * k * 0.5 + dx * k * 0.12; kz += w * k * 0.5 + dz * k * 0.12; ky += k * 0.28; }
      }
      if (run > 2.5) { const dx = b.x - P.pos.x, dz = b.z - P.pos.z, d2 = dx * dx + dz * dz; if (d2 < 0.9 && up < 1.2) { const k = (1 - d2 / 0.9) * run; kx += pv.x * 0.35 + dx * k * 0.8; kz += pv.z * 0.35 + dz * k * 0.8; ky += k * 0.45; } }
      if (b.rest) {
        const lift = this.raining ? 9 : 0.42 + b.heavy * 0.4;
        if (ky > 0.3 || (g > lift && Math.random() < dt * 2.2) || (!this.raining && this.up < n * 0.45 && Math.random() < dt * 0.4)) // (and now and then one goes for no reason: some are always on the move)
          { b.rest = false; b.vy = 0.7 + Math.random() * 1.5 + Math.min(ky, 2.5); b.vx = kx * 0.6; b.vz = kz * 0.6; b.wx = (Math.random() - 0.5) * 9; b.wz = (Math.random() - 0.5) * 6; }
      } else {
        const low = smoothstep(up, 0, 0.8), W = (0.5 + 4.6 * g * g) * (0.35 + 0.65 * low) * (b.held > 0 ? 0.15 : 1), eddy = t * 1.7 + i * 2.4;
        b.held = Math.max(0, (b.held || 0) - dt);
        b.vx += ((DIR[0] * W + Math.sin(eddy) * 0.55 + kx) - b.vx) * h * 2.4; b.vz += ((DIR[1] * W + Math.cos(eddy * 0.83) * 0.55 + kz) - b.vz) * h * 2.4;
        b.vy += ((-(0.55 + b.heavy) + Math.sin(eddy * 1.3) * 0.5 + 2.1 * Math.max(0, g - 0.55) * (up < 2.2 ? 1 : 0) + ky) - b.vy) * h * 3;
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        const sp = 0.35 + Math.min(1, Math.hypot(b.vx, b.vy, b.vz) * 0.4);
        b.rx += b.wx * sp * h; b.ry += b.wy * sp * h; b.rz += b.wz * sp * h;
        if (b.y < b.gy + 0.02) { // it skips along while the wind has it, then lies still
          b.y = b.gy + 0.02;
          if (Math.hypot(b.vx, b.vz) > 1.5 && Math.random() < 0.6) b.vy = 0.3 + Math.random() * 0.6; else { b.rest = true; b.vx = b.vy = b.vz = 0; }
        }
      }
      if (b.rest) { // (it settles flat, whichever side is up)
        const e = Math.min(1, dt * 7), flat = (a) => { const w = Math.round(a / Math.PI) * Math.PI; return a + (w - a) * e; };
        b.rx = flat(b.rx); b.rz = flat(b.rz);
      }
      q.A.aAt.setXYZW(i, b.x, b.y, b.z, b.size * b.s); q.A.aHow.setXYZW(i, b.rx, b.ry, b.rz, b.what + b.tone);
    }
    q.A.aAt.needsUpdate = q.A.aHow.needsUpdate = true;
  }

  // ---------------- where drops land: spots on open ground round you, a few looked up each frame
  splash(F, n) {
    const fresh = !this.K.splash || !this.K.splash.G.instanceCount, q = this.show('splash', n);
    if (!q) return;
    const A = q.A.aAt, a = A.array, R = 14;
    let done = 0;
    for (let k = 0; k < n && done < (fresh ? 60 : 7); k++) {
      const i = (this.spot = ((this.spot || 0) + 1) % n), o = i * 4;
      if (a[o + 3] > 0 && !fresh && (a[o] - F.x) ** 2 + (a[o + 2] - F.z) ** 2 < R * R * 1.2 && Math.random() < 0.985) continue;
      done++;
      const th = Math.random() * 6.28, r = 0.8 + Math.pow(Math.random(), 0.75) * R, c = _v.copy(F).addScaledVector(_f, 6), x = c.x + Math.sin(th) * r, z = c.z + Math.cos(th) * r;
      const y = this.view.standAtXZ(x, z, F.y + 0.4);
      if (this.roofed(x, y, z) || this.walled(x, z, y + 0.3)) { a[o + 1] = -1e5; a[o + 3] = 0; } else { a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = 0.02 + Math.random() * 0.98; }
    }
    if (done) A.needsUpdate = true;
  }
  shafts(F, n) {
    const q = this.show('shaft', n);
    if (!q || (this.shaftT = (this.shaftT || 0) - 1) > 0) return;
    this.shaftT = 45;
    // (on a fixed grid of the world's, so a shaft stands where it stands while you walk round it)
    const L = [], c = 5.5, X = F.x + _f.x * 13, Z = F.z + _f.z * 13;
    for (let i = Math.floor((X - 17) / c); i <= (X + 17) / c; i++) for (let j = Math.floor((Z - 17) / c); j <= (Z + 17) / c; j++) { const s = hh(i + 5, j + 9), x = (i + s) * c, z = (j + hh(i + 3, j + 2)) * c; L.push([x, z, s, Math.hypot(x - X, z - Z)]); }
    L.sort((a, b) => a[3] - b[3]).slice(0, n).forEach(([x, z, s], i) => q.A.aAt.setXYZW(i, x, this.view.groundAtXZ(x, z) - 0.2, z, s));
    q.A.aAt.needsUpdate = true;
  }

  // called every frame at the end of earthView.updateWorld. air: { on: down in the streets, day, night, gold, flat, rain 0..1, inHall }
  update(dt, F, air) {
    const V = this.view, q = V.app?.quality, C = COUNT[q === 'low' ? 'mobile' : q] || COUNT.high;
    const on = air.on && !this.off && V.pos.y - (V.lastGh || 0) < 60 || air.on && !this.off && (V.walk.active || V.drive.active);
    this.group.visible = !!on;
    if (!on) return;
    this.phone = C === COUNT.mobile; this.turn++;
    if (this.org !== V.origin) { this.org = V.origin; this.looking = null; this.steamAt.length = 0; this.bits.length = 0; this.wait = 0; this.colT = 0; this.shaftT = 0; if (this.K.splash) this.K.splash.A.aAt.array.fill(0); } // (the world's origin moved under them)
    if ((this.colT -= dt) <= 0) { this.colT = 0.6; if (V.walk.active && V.walk.cols?.length) this.cols = V.walk.cols; else V.osm.collidersNear(F.x, F.z, 24, (this.cols = [])); this.over = air.inHall > 0.5 || this.roofed(F.x, F.y + 0.5, F.z); this.asia = V.info.lon > 95 && V.info.lon < 150; }
    const U = this.U, cam = V.camera;
    cam.getWorldDirection(_f); _f.y = 0; _f.normalize();
    this.open += ((this.over ? 0 : 1) - this.open) * Math.min(1, dt * 3);
    U.uSunD.value.copy(V.sunDir); U.uSunC.value.copy(V.sun.color).multiplyScalar(V.sun.intensity);
    U.uGust.value += (gustAt(F.x, F.z, U.uTime.value) - U.uGust.value) * Math.min(1, dt * 2);
    (V.lamps || []).forEach((l, i) => U.uLampP.value[i].set(l.position.x, l.position.y, l.position.z, l.visible ? l.intensity / 9 : 0));
    U.uOpen.value = this.open;
    U.uBox.value.copy(cam.position).addScaledVector(_f, 6); U.uBox.value.y = Math.max(F.y + 3.6, cam.position.y + 0.5);
    U.uFoot.value = F.y + 1.7; // (dust hangs low, against the street: against the sky it was a handful of stars)
    const w = V.wx, from = (w?.windFrom ?? 250) * Math.PI / 180, sp = Math.min(6, (w?.wind ?? 3) * 0.6);
    if (this.turn % 30 === 1) { _v.set(-Math.sin(from) * sp, -9, Math.cos(from) * sp); if (_v.distanceTo(U.uFall.value) > 0.8) U.uFall.value.copy(_v); } // (set now and then: it is multiplied by the clock, and every change would throw the drops about)
    this.raining = air.rain > 0.05;
    const down = air.inHall < 0.5;
    this.steam(dt, F, _v.copy(F).addScaledVector(_f, 12).clone(), down ? C.steam : 0, lerp(0.75, 1, Math.max(air.night, air.rain, air.flat)));
    this.drift(dt, F, down ? Math.round(C.drift * (this.raining ? 0.4 : 1)) : 0);
    this.splash(F, down && this.raining ? Math.round(C.splash * clamp(0.35 + air.rain, 0, 1)) : 0);
    this.show('rain', this.raining && this.open > 0.03 ? Math.round(C.rain * clamp(0.4 + air.rain, 0, 1)) : 0);
    // dust shows when the sun is low and the air is dry; at noon only a hint of it
    const mote = air.day * (1 - air.flat) * (1 - air.rain) * smoothstep(V.sunDir.y, 0.01, 0.06) * (0.35 + 0.65 * Math.max(air.gold, 1 - smoothstep(V.sunDir.y, 0.3, 0.6)));
    U.uMote.value = mote;
    this.show('mote', mote > 0.05 && down ? C.mote : 0);
    this.shafts(F, mote > 0.3 && down && V.sun.castShadow ? C.shaft : 0);
  }
}
