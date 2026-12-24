import { NW, N_SWELL, N_WIND, BED0, BED } from './seaState.js';

// THE LOOK OF THE WATER, shared by the drawn water round you (earthWater.js) and the sea beyond it, which the terrain
// draws (earthView.js), so the one runs into the other.
//
// The light on it: the sky mirrored by the Fresnel law, the sun's glitter from how rough the water is (every wave too
// small or too far to draw still scatters the sun: its slope's variance goes into the glitter's spread), the water's own
// colour (from the shallows' sand to the deep), light through the thin crests, and foam.
const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

// needs uSun, uFog..: declared by whoever includes it (WATER_U)
export const WATER_U = /* glsl */ `
uniform sampler2D uDetA, uDetB, uFoamT; uniform vec4 uDetO; uniform vec2 uDetT; uniform vec4 uFoamO;
uniform vec3 uWSun; uniform vec3 uSunCol; uniform float uWDay; uniform vec3 uSkyZ, uSkyH, uAmb;
uniform vec3 uDeepC, uShoalC, uSandC; uniform float uClear, uCap, uVarW, uRainK, uWT; uniform vec2 uGust;
`;
export const WATER_LIT = /* glsl */ `
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// the small waves at scene point p: slope (xy), the variance of what is too small to see (z), how pinched the crests (w)
vec4 wDetail(vec2 p, float k) {
  vec4 a = texture2D(uDetA, p / uDetT.x + uDetO.xy), b = texture2D(uDetB, p / uDetT.y + uDetO.zw);
  // cat's paws: the wind comes in gusts that roughen the water in patches
  float g = 0.55 + 0.9 * wNoise(p / 140.0 + uGust) * (0.6 + 0.8 * wNoise(p / 37.0 + uGust * 2.0));
  float ka = k * mix(1.0, g, 0.6), kb = k * g;
  return vec4(a.xy * ka + b.xy * kb, max(0.0, a.w - dot(a.xy, a.xy)) * ka * ka + max(0.0, b.w - dot(b.xy, b.xy)) * kb * kb, max(a.z, 0.0) + max(b.z, 0.0));
}
// rings where the raindrops land
vec2 wRain(vec2 p) {
  vec2 s = vec2(0.0);
  for (int l = 0; l < 2; l++) {
    vec2 q = p * (l == 0 ? 2.1 : 3.3) + float(l) * 17.3, c = floor(q), o = fract(q) - 0.5;
    float h = wHash(c + float(l)), t = fract(uWT * 1.3 + h * 7.0), on = step(wHash(c + floor(uWT * 1.3 + h * 7.0) * 1.7), uRainK);
    vec2 v = o - (vec2(wHash(c + 3.1), wHash(c + 5.7)) - 0.5) * 0.4; float r = length(v) + 1e-4;
    s += v / r * sin((r - t * 0.45) * 46.0) * (1.0 - smoothstep(0.0, 0.09, abs(r - t * 0.45))) * (1.0 - t) * on;
  }
  return s;
}
vec3 wSky(float y) { return mix(uSkyH, uSkyZ, smoothstep(0.0, 0.45, y)) * (0.25 + 0.65 * uWDay) + vec3(0.008, 0.012, 0.024); }
// V to the eye, slope and its unseen variance, the water's body (lit), foam 0..1
vec3 waterLit(vec3 V, vec2 sl, float var, vec3 body, float foam, vec4 mirror) {
  vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
  float s2 = var + 0.0009, s = sqrt(s2);
  // (a rough sea seen at a glancing angle shows its near faces: it never mirrors as hard as a flat one)
  float nv = max(dot(N, V), 0.02);
  float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * s)) / (1.0 + 22.7 * pow(s, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + s * 0.6; R = normalize(R);
  vec3 sky = mix(wSky(R.y), mirror.rgb, mirror.a);
  vec3 col = mix(body, sky, fr * 0.92);
  // the sun's glitter: the share of wave faces tilted just so (a Gaussian of the slopes)
  vec3 H = normalize(uWSun + V);
  if (H.y > 0.02) {
    vec2 d = -H.xz / H.y - sl;
    float D = exp(-dot(d, d) / (2.0 * s2)) / (6.2832 * s2), hv = max(dot(H, V), 0.0);
    float sp = D * (0.02 + 0.98 * pow(1.0 - hv, 5.0)) / (4.0 * pow(H.y, 4.0) * max(nv, 0.12));
    col += uSunCol * min(sp * 0.9, 6.0) * smoothstep(-0.01, 0.05, uWSun.y);
  }
  vec3 foamC = vec3(0.8, 0.85, 0.88) * (uAmb * 1.05 + uSunCol * (0.25 + 0.55 * max(dot(N, uWSun), 0.0)) * smoothstep(-0.02, 0.1, uWSun.y));
  return mix(col, foamC, foam);
}
vec3 wLight() { return uAmb * 1.15 + uSunCol * max(uWSun.y, 0.0) * 0.6; }
// the water's own colour over a bed depth m down: sand through clear water, then the shallows' colour, then the deep
vec3 waterBody(float depth, float bed) {
  vec3 c = mix(uShoalC, uDeepC, 1.0 - exp(-depth / uClear));
  return mix(c, uSandC, bed * exp(-depth * 6.0 / uClear));
}
`;

const WAVES = /* glsl */ `
uniform vec4 uWk[${NW}]; uniform vec3 uWq[${NW}]; // (kx, kz, height, phase), (sideways, k, 0)
uniform vec4 uSurf, uBend[4]; uniform float uGain, uSpc, uCrest;
// how much each family of waves runs here: seaState.js Waves.shares → swell, wind sea, inland; the surf's height
vec4 wShares(float d, vec4 fld, float sea, float inl) {
  float H = uSurf.x * fld.a * sea * uGain, W = clamp(8.0 + 34.0 * H, 9.0, 84.0);
  float open = (0.2 + 0.8 * smoothstep(0.4 * W, 2.2 * W, d)) * smoothstep(1.0, 10.0, d) * uGain;
  return vec4(sea * fld.a * open, sea * fld.b * open, inl * fld.b * smoothstep(1.0, 8.0, d) * uGain, H);
}
// the surf at p, d metres off the shore: its height; foam and x (where in the wave: 0 its foot, r its crest)
float surfAt(vec2 p, float d, float H, out float foam) {
  foam = 0.0;
  if (H < 0.04 || d > 125.0) return 0.0;
  float W = clamp(8.0 + 34.0 * H, 9.0, 84.0);
  float bend = 0.5 * sin(dot(uBend[0].xy, p) + uBend[0].z) + 0.3 * sin(dot(uBend[1].xy, p) + uBend[1].z) + 0.2 * sin(dot(uBend[2].xy, p) + uBend[2].z);
  float set = 0.66 + 0.34 * sin(dot(uBend[3].xy, p) + uBend[3].z) * sin(dot(uBend[1].xy, p) + uBend[1].z);
  W *= 0.7 + 0.45 * set;
  float x = fract((uSurf.z * sqrt(${BED0} + ${BED} * d) + uSurf.y + 1.3 * bend) / 6.28318530718);
  float br = 1.0 - smoothstep(0.75 * W, 1.25 * W, d), r = mix(0.42, 0.14, br);
  float P = x < r ? smoothstep(0.0, r, x) : pow(1.0 - (x - r) / (1.0 - r), 1.6);
  float env = (1.0 - smoothstep(1.05 * W, 1.5 * W, d)) * sqrt(smoothstep(0.0, 0.75 * W, d));
  float b = max(0.0, x - r);
  foam = br * (x > r * 0.45 ? 0.62 * exp(-b * 11.0) + 0.5 * exp(-b * 1.9) : 0.0) * smoothstep(0.1, 0.35, H * set);
  return H * set * env * (P - 0.25);
}
`;

export const waterVert = ({ SIDE, HG, HN, R }) => /* glsl */ `
uniform vec3 uCam; uniform vec2 uCenter;
uniform vec2 uA; uniform vec2 uT0; uniform mat2 uJi; // (uT0: the anchor's place on the raster, in tiles)
uniform sampler2D uMask, uField, uSurfH; uniform float uRef;
${WAVES}
varying vec3 vW; varying vec2 vUv; varying vec2 vP; varying float vH;
float dec(vec4 t) { return (floor(t.r * 255.0 + 0.5) * 65536.0 + floor(t.g * 255.0 + 0.5) * 256.0 + floor(t.b * 255.0 + 0.5) - 8388608.0) / 64.0 + uRef; }
float surfaceBase(vec2 c) {
  vec2 g = clamp(c * ${f(HG)}, vec2(0.0), vec2(${f(HN - 1)} - 0.001));
  ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
  float a = dec(texelFetch(uSurfH, i, 0)), b = dec(texelFetch(uSurfH, i + ivec2(1, 0), 0));
  float d = dec(texelFetch(uSurfH, i + ivec2(0, 1), 0)), e = dec(texelFetch(uSurfH, i + ivec2(1, 1), 0));
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
void main() {
  vec2 p = position.xz + uCenter;
  vec2 c = uT0 + uJi * (p - uA);
  vUv = c / ${f(SIDE)}; vP = p;
  vec4 m = textureLod(uMask, vUv, 0.0), fld = textureLod(uField, vUv, 0.0);
  float sea = smoothstep(0.8, 0.95, m.b), inl = smoothstep(0.45, 0.6, m.b) * (1.0 - sea), d = m.g * 127.5;
  vec4 sh = wShares(d, fld, sea, inl);
  // (waves shorter than the mesh can draw at this distance are left to the light)
  float spc = max(0.6, length(p - uCam.xz) * uSpc);
  vec3 D = vec3(0.0);
  for (int i = 0; i < ${NW}; i++) {
    float g = (i < ${N_SWELL} ? sh.x : i < ${N_SWELL + N_WIND} ? sh.y : sh.z) * (1.0 - smoothstep(0.16, 0.4, spc * uWq[i].y / 6.2832));
    float th = dot(uWk[i].xy, p) + uWk[i].w;
    D.y += uWk[i].z * g * cos(th);
    D.xz -= uWk[i].xy / uWq[i].y * uWq[i].x * g * sin(th);
  }
  float foam; vH = D.y;
  D.y += surfAt(p, d, sh.w, foam) * smoothstep(0.1, 0.4, length(fld.rg * 2.0 - 1.0));
  vec3 w = vec3(p.x + D.x, surfaceBase(c) + D.y, p.y + D.z);
  vec2 dc = w.xz - uCam.xz;
  w.y -= dot(dc, dc) / (2.0 * ${f(R)}); // the planet's curvature, as the terrain does
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

export const waterFrag = () => /* glsl */ `
uniform vec3 uCam; uniform sampler2D uMask, uField; uniform vec3 uFog; uniform float uFogK, uNight;
uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorK, uMirrorY;
${WATER_U}
${WAVES}
${WATER_LIT}
varying vec3 vW; varying vec2 vUv; varying vec2 vP; varying float vH;
void main() {
  vec4 m = texture2D(uMask, vUv), fld = texture2D(uField, vUv);
  if (m.r < 0.12) discard;
  float d = m.g * 127.5, sea = smoothstep(0.8, 0.95, m.b), inl = smoothstep(0.45, 0.6, m.b) * (1.0 - sea), pool = 1.0 - smoothstep(0.25, 0.45, m.b);
  vec3 E = uCam - vW; float dist = length(E); vec3 V = E / dist;
  vec4 sh = wShares(d, fld, sea, inl);
  vec2 toShore = fld.rg * 2.0 - 1.0; float tl = length(toShore), sk = smoothstep(0.1, 0.4, tl);
  // the swash: the last of each wave runs up the beach and drains back
  float foam = 0.0, f0;
  float run = surfAt(vP, 3.0, sh.w, f0); run = clamp(sh.w * 1.3, 0.0, 1.0) * sk * (0.35 + 0.65 * f0);
  float edge = 0.5 - 0.3 * run + 0.05 * (wNoise(vP * 0.35) - 0.5) * sea;
  if (m.r < edge) discard; // dry land
  // the big waves' slope, worked out here per pixel (the mesh only carries the shape); too fine for the pixel: variance
  float foot = max(length(dFdx(vP)), length(dFdy(vP)));
  vec2 S = vec2(0.0); float J = 1.0, var = 0.0;
  for (int i = 0; i < ${NW}; i++) {
    float g = i < ${N_SWELL} ? sh.x : i < ${N_SWELL + N_WIND} ? sh.y : sh.z, k = uWq[i].y;
    float lod = 1.0 - smoothstep(0.12, 0.5, foot * k / 6.2832), ak = uWk[i].z * g * k;
    var += 0.5 * ak * ak * (1.0 - lod); g *= lod;
    float th = dot(uWk[i].xy, vP) + uWk[i].w;
    S -= uWk[i].z * g * uWk[i].xy * sin(th);
    J -= uWq[i].x * g * k * cos(th);
  }
  float pinch = (1.0 - J) / max(0.02, uCrest);
  S /= max(J, 0.35);
  float brk = 0.0, e = max(0.4, foot), f1;
  if (sh.w > 0.04 && d < 125.0) {
    float h0 = surfAt(vP, d, sh.w, brk), h1 = surfAt(vP, d + e, sh.w, f1);
    S -= toShore / max(tl, 0.01) * clamp((h1 - h0) / e, -1.2, 1.2) * sk;
    brk *= sk;
  }
  // the small waves (little in a pool or a dock out of the wind)
  float ruffle = mix(0.35 + 0.65 * max(fld.b, fld.a * sea), 0.3, pool);
  vec4 det = wDetail(vP, ruffle);
  S += det.xy; var += det.z;
  if (uRainK > 0.01 && dist < 60.0) S += wRain(vP) * 0.35 * (1.0 - smoothstep(20.0, 60.0, dist));

  // the water's colour: by depth (as deep as the physics has it), light through the crests' thin tops
  float depth = 0.12 + d * 0.11;
  vec3 light = wLight();
  float caust = 0.75 + 0.7 * smoothstep(0.05, 0.4, texture2D(uDetB, vP / uDetT.y * 0.8 + uDetO.zw + S * 0.12).z);
  vec3 body = waterBody(depth, sea * 0.9 * mix(1.0, caust, exp(-depth)));
  body = mix(body, vec3(0.22, 0.66, 0.82) * caust, pool);
  float thin = clamp(vH * 0.5 / max(0.25, uSurf.x) + 0.3 * length(S), 0.0, 1.0);
  float through = pow(clamp(dot(V, -normalize(vec3(uWSun.x, 0.0, uWSun.z) + 1e-4)) * 0.5 + 0.5, 0.0, 1.0), 3.0) * smoothstep(0.0, 0.25, uWSun.y);
  vec3 lit = body * light + uShoalC * uSunCol * thin * (0.1 + 0.5 * through) * sea;

  // foam: a lacy net that closes to solid white where the water breaks
  vec2 fp = vP + uFoamO.zw;
  float net = texture2D(uFoamT, vP / 9.0 + uFoamO.xy + S * 0.05).r * 0.62 + texture2D(uFoamT, vP / 2.7 + uFoamO.zw - S * 0.03).r * 0.38;
// whitecaps on the steep crests: torn into streaks down the wind, not one patch the size of the wave
  vec2 wd = normalize(uWk[${N_SWELL}].xy + 1e-6), wq = vec2(dot(vP, wd), dot(vP, vec2(-wd.y, wd.x)));
  float torn = wNoise(wq / vec2(11.0, 3.6)) * 0.6 + wNoise(wq / vec2(3.1, 1.3) + 5.0) * 0.4;
  float caps = 0.8 * smoothstep(uCap - 0.4, uCap + 0.7, pinch + 2.4 * (torn - 0.55)) * smoothstep(uCap - 0.9, uCap + 0.2, pinch) * sh.y;
  float lace = 0.5 * sk * smoothstep(0.15, 0.5, sh.w) * (1.0 - smoothstep(0.0, 1.0, d / clamp(5.0 + 20.0 * sh.w, 7.0, 55.0))); // what the last wave left
  float lip = (1.0 - smoothstep(0.0, 0.1, m.r - edge)) * (1.0 - pool) * (0.35 + 0.5 * smoothstep(0.1, 0.4, sh.w));  // along the water's edge
  brk *= 0.3 + 1.15 * wNoise(vP / 19.0 + 7.0) * (0.45 + 1.1 * wNoise(vP / 5.3)); // (patchy: never one white slab)
  float cover = clamp(max(max(brk, caps * 0.9), max(lace, lip)), 0.0, 1.0);
  float soft = 0.1 + 0.25 * smoothstep(30.0, 400.0, dist);
  foam = smoothstep(1.0 - cover, 1.0 - cover + soft, net) * smoothstep(0.02, 0.12, cover);
  foam = mix(foam, cover * 0.6, smoothstep(250.0, 1500.0, dist));
  vec4 mirror = vec4(0.0);
  if (uMirrorK > 0.0) {
    vec4 q = uMirrorM * vec4(vP.x, uMirrorY, vP.y, 1.0);
    vec2 uv = q.xy / q.w + S * vec2(0.05, 0.12) / (1.0 + dist * 0.004);
    mirror = texture2D(uMirror, clamp(uv, 0.002, 0.998));
    mirror.a = min(mirror.a, 1.0); // (roads write 2 and more there, for the ink pass's wet streets)
    mirror.a *= uMirrorK * (1.0 - smoothstep(0.02, 0.12, var)) * (1.0 - smoothstep(4.0, 12.0, abs(vW.y - vH - uMirrorY + dist * dist / 12742000.0)));
  }
  vec3 col = waterLit(V, S, var, lit, foam * 0.94, mirror);
  float fg = 1.0 - exp(-dist * uFogK);
  gl_FragColor = vec4(mix(col, uFog, clamp(fg, 0.0, 1.0)), 1.0);
}`;

// ---- the banks and quay walls (earthWater.js Banks): stone blocks in town, earth and rock elsewhere, wet and weedy by
// the waterline
export const bankVert = (R) => /* glsl */ `
attribute vec4 aBank; // height above the still water, 1 in town, the way it faces (x, z)
uniform vec2 uA, uT0; uniform mat2 uJ; uniform vec3 uCam;
varying vec3 vW, vN; varying vec2 vB;
void main() {
  vec2 p = uA + uJ * (position.xz - uT0), dc = p - uCam.xz;
  vW = vec3(p.x, position.y - dot(dc, dc) / (2.0 * ${f(R)}), p.y);
  vB = aBank.xy; vN = vec3(aBank.z, 0.0, aBank.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
export const BANK_FRAG = /* glsl */ `
uniform vec3 uCam, uFog, uWSun, uAmb; uniform vec3 uSunCol; uniform float uFogK, uWaterCut;
varying vec3 vW, vN; varying vec2 vB;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float dist = length(uCam - vW);
  if (dist > uWaterCut) discard;
  vec3 fn = cross(dFdx(vW), dFdy(vW)); // (the face's own way: the corners' is a mean of two faces')
  float vAlong = abs(fn.x) > abs(fn.z) ? vW.z : vW.x;
  vec2 q = vec2(vAlong / 1.5, vB.x / 0.62); q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 o = fract(q), w = fwidth(q) + 0.02;
  float joint = max(1.0 - smoothstep(0.015, 0.03 + w.x, min(o.x, 1.0 - o.x)), 1.0 - smoothstep(0.03, 0.06 + w.y, min(o.y, 1.0 - o.y))) * (1.0 - smoothstep(0.3, 0.9, max(w.x, w.y)));
  vec3 stone = vec3(0.5, 0.49, 0.46) * (0.9 + 0.2 * h2(floor(q))) * (1.0 - 0.35 * joint);
  float r = n2(vec2(vAlong * 0.35, vB.x * 1.1)) * 0.6 + n2(vec2(vAlong * 1.3, vB.x * 2.6)) * 0.4;
  vec3 rock = mix(vec3(0.3, 0.27, 0.23), vec3(0.52, 0.46, 0.38), smoothstep(0.3, 0.7, r));
  vec3 a = mix(rock, stone, vB.y);
  a = mix(a, vec3(0.13, 0.17, 0.1), 0.75 * (1.0 - smoothstep(0.25, 0.75, vB.x + 0.25 * r)));
  vec3 col = a * (uAmb + uSunCol * max(dot(normalize(vN), uWSun), 0.0) * 0.75);
  gl_FragColor = vec4(mix(col, uFog, clamp(1.0 - exp(-dist * uFogK), 0.0, 1.0)), 1.0);
}`;

// ---- the small waves' maps (waterDetail.js): slopes, pinch, slopes squared
export const DETAIL_FRAG = (n) => /* glsl */ `
uniform vec4 uN[${n}]; uniform float uTile; varying vec2 vUv;
void main() {
  vec2 q = vUv; // the bit of water that has leant over to here (the crests are sharp, the troughs round)
  for (int it = 0; it < 2; it++) {
    vec2 o = vec2(0.0);
    for (int i = 0; i < ${n}; i++) { vec2 v = uN[i].xy; float l = length(v); o += v / l * (uN[i].w / (l * 6.2832)) * sin(6.2832 * dot(v, q) + uN[i].z); }
    q = vUv + o;
  }
  vec2 s = vec2(0.0); float J = 1.0;
  for (int i = 0; i < ${n}; i++) {
    vec2 v = uN[i].xy; float th = 6.2832 * dot(v, q) + uN[i].z;
    s -= normalize(v) * uN[i].w * sin(th); J -= uN[i].w * cos(th);
  }
  s /= max(J, 0.4);
  gl_FragColor = vec4(s, 1.0 - J, dot(s, s));
}`;
