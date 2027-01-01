import * as THREE from 'three';
import { ACCENT_GLSL, COMMON, vertexPatch, bind } from './common.js';

// ------------------------------------------------------------------ built structures: expressway, decks, walls
// The bridges, the expressway and everything concrete or steel about them (plateau.js, expressway.js, westExit.js).
// Each vertex says what its surface is and where it is on it: aSt = (kind, metres along, metres up from its foot,
// seed); its colour is the paint. Kinds:
//   71 a pedestrian deck's tiles    72 plain asphalt        73 a deck's soffit, light strips let into it
//   74 a road slab's underside      75 enamelled panels     76 cast concrete wall (formwork, stains, throw-ups)
//   79 plain paint                  81 glass                90 painted steel plate (stiffeners, bolted splices)
//   91 barrier concrete             92 sound wall louvres   93 a pier (hazard bands, paste-ups, rings)
//   94 clear sound wall panel       96 a lamp               97 an expansion joint
//   100 a site hoarding printed as a comic strip
// and Shibuya's stations as the photographs have them: 101 a ceiling of white slats, 102 one of white panels, 103 a floor of
//   small beige tiles, 104 Keio's round columns (blue-grey to the chest), 105 a lit advertising screen, 106 dark steel panels,
//   107 a glass roof from below, the sky through it by day and by night, 108 an orange slab with a white
//   arrow (u, v: 0 to 1 over it; seed: under a half to the left, over it to the right), 109 a mosaic in reds and blues
const STRUCT = /* glsl */ `
varying vec4 vSt;
vec3 sEmit = vec3(0.0);
float sline(float x, float wd) { float fw = fwidth(x); return band(fract(x), 0.0, wd, fw) + band(fract(x), 1.0, wd, fw); }
float sfade(float x, float per) { return 1.0 - smoothstep(per * 0.2, per * 0.5, fwidth(x)); }
vec3 hazard(float u, float v) { return mix(vec3(0.1, 0.09, 0.12), vec3(1.0, 0.8, 0.08), smoothstep(-0.04, 0.04, abs(fract((u + v) * 0.9) - 0.5) - 0.25)); }
// a throw-up: fat outlined letters with a drop of the second colour and a highlight
vec3 throwUp(vec3 c, vec2 q, float zone, float r) {
  float f = vn(q * 1.1) * 0.65 + vn(q * 2.6 + 4.0) * 0.35;
  float aa = fwidth(f) + 0.004;
  float fill = smoothstep(0.55 - aa, 0.55 + aa, f) * zone, ink = smoothstep(0.49 - aa, 0.49 + aa, f) * zone;
  vec3 g = mix(accent(r), accent(r + 0.34), smoothstep(0.3, 0.75, fract(q.y * 0.4 + r)));
  vec2 hp = fract(q * 5.0) - 0.5; // halftone in the fill
  g = mix(g, g * 0.72, (1.0 - smoothstep(0.24, 0.3, length(hp))) * sfade(q.x * 5.0, 1.0));
  g = mix(g, vec3(1.0), 0.75 * band(f, 0.63, 0.018, aa));
  return mix(mix(c, vec3(0.08, 0.06, 0.11), ink), g, fill);
}
void structure(inout vec3 alb) {
  float kd = floor(vSt.x + 0.5), u = vSt.y, v = vSt.z, sd = floor(vSt.w * 256.0 + 0.5) / 256.0; // (snapped: the hashes would turn interpolation noise into speckle)
  vec3 c = pow(alb, vec3(1.0 / 2.2));
  float grime = vn(vPw.xz * 0.35 + vPw.y * 0.4), fine = vn(vPw.xz * 2.7 + vPw.y * 2.1);
  float streak = smoothstep(0.55, 0.9, vn(vec2(u * 1.7, v * 0.12 + 3.0))); // run-off, down the face
  if (kd > 100.5) {
    if (kd < 101.5) { // (slats 15 cm wide, a shadow between them)
      float t = v / 0.15, near = sfade(t, 1.0);
      c *= 0.97 + 0.04 * hh(vec2(floor(u / 3.6), floor(t))) * near;
      c *= 1.0 - mix(0.07, 0.5 * sline(t, 0.13), near) - 0.16 * sline(u / 3.6, 0.008) * sfade(u, 3.6);
      sEmit = pow(c, vec3(2.2)) * mix(0.34, 0.5, uNight);
    } else if (kd < 102.5) {
      vec2 t = vec2(u, v) / 1.2;
      c *= 0.98 + 0.03 * hh(floor(t));
      c *= 1.0 - 0.2 * max(sline(t.x, 0.015), sline(t.y, 0.015)) * sfade(t.x + t.y, 1.0);
      sEmit = pow(c, vec3(2.2)) * mix(0.34, 0.5, uNight);
    } else if (kd < 103.5) {
      vec2 t = vec2(u, v) / 0.4, id = floor(t);
      c *= 0.95 + 0.07 * hh(id) * sfade(t.x + t.y, 1.0) + 0.03 * grime;
      c *= 1.0 - 0.2 * max(sline(t.x, 0.03), sline(t.y, 0.03)) * sfade(t.x + t.y, 1.0);
      sEmit = pow(c, vec3(2.2)) * 0.1;
    } else if (kd < 104.5) {
      float aa = fwidth(v) + 1e-4;
      c = mix(vec3(0.36, 0.44, 0.5), c, smoothstep(1.3 - aa, 1.3 + aa, v));
      c = mix(c, vec3(0.86, 0.4, 0.24), max(band(v, 1.52, 0.035, aa), band(v, 1.66, 0.035, aa)));
      c *= 1.0 - 0.14 * sline(v / 1.3, 0.008) * sfade(v, 1.3);
      c = mix(c, vec3(0.2, 0.22, 0.24), step(v, 0.12));
      sEmit = pow(c, vec3(2.2)) * 0.12;
    } else if (kd < 105.5) { // (u, v: 0 to 1 over the picture; its own two colours, a disc, a few lines of print)
      vec3 a = accent(sd), b = accent(sd + 0.37), ink = vec3(0.09, 0.08, 0.13);
      vec2 q = vec2(u - 0.5, (v - 0.5) * 1.6); float aa = fwidth(u) + 0.003, r = length(q - vec2(0.12 * (hh(vec2(sd, 1.0)) - 0.5), 0.16));
      c = mix(a, b, smoothstep(0.25, 0.3, fract((q.x + q.y) * 1.4 + sd * 5.0)) * 0.9);
      c = mix(c, vec3(0.98, 0.96, 0.9), 1.0 - smoothstep(0.3, 0.3 + aa, r));
      c = mix(c, mix(ink, a, step(0.5, hh(vec2(sd, 5.0)))), 1.0 - smoothstep(0.19, 0.19 + aa, abs(r - 0.02)));
      c = mix(c, ink, step(v, 0.26)); c = mix(c, vec3(0.97), box2(vec2(u, v), vec2(0.1, 0.15), vec2(0.5 + 0.4 * hh(vec2(sd, 8.0)), 0.21), vec2(aa)));
      c = mix(c, b, box2(vec2(u, v), vec2(0.1, 0.06), vec2(0.45, 0.1), vec2(aa)));
      sEmit = pow(c, vec3(2.2)) * mix(0.55, 1.1, uNight);
    } else if (kd > 108.5) { // (tiles 9 cm wide: a wide river of blue through reds and creams, bright chips here and there)
      vec2 t = vec2(u, v) / 0.09, id = floor(t), q = (id + 0.5) * 0.09; float near = sfade(t.x + t.y, 1.0), h = hh(id + sd * 31.0);
      float w = q.y + 0.55 * sin(q.x * 1.1 + sd * 9.0) + 0.5 * vn(q * 0.9 + sd * 7.0), f = fract(w * 0.62);
      vec3 red = vec3(0.76, 0.31, 0.26), blue = vec3(0.23, 0.36, 0.6), sea = vec3(0.48, 0.67, 0.78), cream = vec3(0.92, 0.88, 0.79);
      f = fract(f + 0.16 * (h - 0.5) * near); c = f < 0.26 ? blue : f < 0.42 ? sea : f < 0.62 ? cream : f < 0.9 ? red : vec3(0.93, 0.55, 0.2);
      c = mix(c, mix(cream, c.brg, step(0.5, fract(h * 7.0))), step(0.9, h) * 0.7 * near);
      c *= 1.0 + (0.24 * h - 0.14) * near;
      c *= 1.0 - 0.35 * max(sline(t.x, 0.06), sline(t.y, 0.06)) * near;
      sEmit = pow(c, vec3(2.2)) * 0.1; gSpec = 0.3;
    } else if (kd > 107.5) {
      vec2 q = vec2((u - 0.5) * 1.6, (v - 0.62) * 2.2); q.x *= sd < 0.5 ? -1.0 : 1.0; float aa = fwidth(q.x) + fwidth(q.y) + 1e-4;
      float shaft = smoothstep(aa, -aa, max(abs(q.x + 0.05) - 0.36, abs(q.y) - 0.06)), k = abs(q.x + abs(q.y) - 0.38), head = smoothstep(aa, -aa, max(k - 0.085, abs(q.y) - 0.34));
      c = mix(c, vec3(0.98), max(shaft, head)); c *= 1.0 - 0.1 * step(v, 0.02);
      sEmit = pow(c, vec3(2.2)) * mix(0.12, 0.3, uNight);
    } else if (kd > 106.5) {
      float dg = fract((u * 0.7 + v * 0.6) * 0.35);
      vec3 sky = mix(uSkyH, uSkyZ, 0.35) * mix(0.62, 0.5, uNight);
      c *= mix(0.42, 0.1, uNight);
      sEmit = sky + uSkyH * (band(dg, 0.4, 0.1, 0.01) + band(dg, 0.55, 0.035, 0.01)) * mix(0.16, 0.05, uNight);
      gSpec = 1.0;
    } else {
      vec2 t = vec2(u / 2.4, v / 1.5);
      c *= 0.94 + 0.08 * hh(floor(t) + sd);
      c *= 1.0 - 0.45 * max(sline(t.x, 0.012), sline(t.y, 0.018)) * sfade(t.x + t.y, 1.0);
      c = mix(c, c * 1.5 + 0.06, band(fract(t.y), 0.05, 0.02, fwidth(t.y)) * 0.5);
      gSpec = 0.3;
    }
  } else if (kd < 71.5) { // tiles: big pale slabs, a coloured course every few metres, a dark joint
    vec2 t = vec2(u, v) / 0.6, id = floor(t);
    c *= 0.94 + 0.1 * hh(id) + 0.05 * grime;
    float course = step(mod(id.y, 10.0), 0.5);
    c = mix(c, mix(vec3(0.86, 0.47, 0.32), vec3(0.24, 0.55, 0.6), step(0.5, hh(vec2(floor(id.y / 20.0), 3.0)))), course * 0.75);
    c *= 1.0 - 0.22 * max(sline(t.x, 0.05), sline(t.y, 0.05)) * sfade(t.x + t.y, 1.0);
  } else if (kd < 72.5) c *= 0.93 + 0.08 * grime + 0.05 * fine;
  else if (kd < 73.5) { // soffit panels and light strips
    vec2 t = vec2(u / 1.2, v / 2.4);
    c *= 0.95 + 0.06 * hh(floor(t));
    c *= 1.0 - 0.25 * max(sline(t.x, 0.03), sline(t.y, 0.015)) * sfade(t.x + t.y, 1.0);
    vec2 l = vec2(fract(u / 3.6) * 3.6 - 1.8, fract(v / 4.8) * 4.8 - 2.4);
    float lamp = box2(l, vec2(-0.09, -1.0), vec2(0.09, 1.0), vec2(fwidth(u), fwidth(v)));
    c = mix(c, vec3(0.97, 0.96, 0.9), lamp);
    sEmit = vec3(1.0, 0.93, 0.8) * lamp * mix(0.35, 1.25, uNight) + pow(c, vec3(2.2)) * vec3(1.0, 0.85, 0.65) * 0.22 * uNight;
  } else if (kd < 74.5) { // the slab over the girders: pour lines, damp blooms
    c *= 0.9 + 0.14 * grime;
    c *= 1.0 - 0.18 * sline(u / 4.0, 0.012) * sfade(u, 4.0);
    c = mix(c, c * vec3(0.8, 0.84, 0.86), smoothstep(0.55, 0.85, vn(vec2(u, v) * 0.22)));
  } else if (kd < 75.5) { // enamelled panels: some coloured, a dark reveal between, a bright top edge
    vec2 t = vec2(u / 1.8, v / 1.2), id = floor(t);
    float r = hh(id + sd);
    vec3 tint = mix(vec3(0.23, 0.56, 0.62), vec3(0.93, 0.52, 0.27), step(0.5, hh(vec2(floor(id.x / 9.0), sd))));
    c = mix(c, tint, step(0.86, r) * 0.85);
    c *= 0.96 + 0.05 * r;
    c *= 1.0 - 0.4 * max(sline(t.x, 0.02), sline(t.y, 0.025)) * sfade(t.x + t.y, 1.0);
    c = mix(c, c * 0.84, streak * 0.5);
  } else if (kd < 76.5) { // cast concrete: formwork boards, tie holes, rain streaks, and what the night left on it
    vec2 t = vec2(u / 1.8, v / 0.9), id = floor(t);
    c *= 0.93 + 0.07 * hh(id + sd) + 0.05 * fine;
    c *= 1.0 - 0.28 * max(sline(t.x, 0.012), sline(t.y, 0.025)) * sfade(t.x + t.y, 1.0);
    vec2 h = (abs(fract(t) - 0.5) - vec2(0.3, 0.0)) * vec2(1.8, 0.9);
    c *= 1.0 - 0.4 * (1.0 - smoothstep(0.035, 0.05, length(h))) * sfade(t.x, 0.3);
    c = mix(c, c * vec3(0.72, 0.74, 0.74), streak * 0.6);
    float bay = floor(u / 9.0), rb = hh(vec2(bay, 7.0 + sd));
    float edge = abs(fract(u / 9.0) - 0.5);
    if (rb < 0.62) c = throwUp(c, vec2(u, v) * 0.8 + rb * 40.0, box2(vec2(edge, v), vec2(-1.0, 0.25), vec2(0.4, 2.7), vec2(0.03, 0.12)), rb * 3.0);
    c = mix(c, hazard(u, v), step(v, 0.22) * step(-0.5, v));
  } else if (kd < 79.5) c *= 0.97 + 0.04 * fine;
  else if (kd < 81.5) { // glass: the sky in it, a painted streak
    vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
    float F = 0.12 + 0.88 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    vec3 R = reflect(-V, N);
    c *= 0.75;
    sEmit = mix(uSkyH, uSkyZ, smoothstep(0.0, 0.5, R.y)) * F * 0.7 + vec3(1.0, 0.9, 0.72) * 0.3 * uNight;
    float dg = fract((u * 0.7 + v * 0.6) * 0.35);
    sEmit += uSkyH * 0.16 * (band(dg, 0.4, 0.1, 0.01) + band(dg, 0.55, 0.035, 0.01)) * (1.0 - uNight);
    gSpec = 1.0;
  } else if (kd < 90.5) { // painted steel: stiffeners every 1.5 m, a bolted splice every 12, rust at the seams
    float st = sline(u / 1.5, 0.05) * sfade(u, 1.5);
    c *= 1.0 - 0.2 * st;
    c = mix(c, min(c * 1.18, vec3(1.0)), sline(u / 1.5 + 0.06, 0.035) * sfade(u, 1.5));
    float sp = abs(fract(u / 12.0) - 0.5) * 12.0;
    float plate = 1.0 - smoothstep(0.55, 0.55 + fwidth(sp), sp);
    c = mix(c, c * 0.88, plate);
    vec2 b = fract(vec2(u, v) / 0.22) - 0.5;
    c = mix(c, c * 0.6, plate * (1.0 - smoothstep(0.2, 0.28, length(b))) * sfade(u, 0.22));
    c = mix(c, mix(c, vec3(0.55, 0.3, 0.2), 0.55), smoothstep(0.74, 0.9, vn(vec2(u * 0.9, v * 0.5 + sd))) * 0.8);
  } else if (kd < 91.5) { // barrier concrete
    c *= 0.94 + 0.08 * fine;
    c *= 1.0 - 0.32 * sline(u / 4.0, 0.006) * sfade(u, 2.0); // (cast in 4 m lengths)
    c = mix(c, c * 0.84, streak * 0.4);
    c = mix(c, c * vec3(0.84, 0.83, 0.81), 1.0 - smoothstep(0.1, 0.16, v + 0.06 * vn(vec2(u * 0.8, 3.0)))); // (road dust along its foot)
    vec2 fuv = vec2(fwidth(u), fwidth(v)) + 1e-3;
    c = mix(c, vec3(0.13, 0.12, 0.14), box2(vec2(fract(u / 8.0) * 8.0 - 4.0, v), vec2(-0.28, 0.0), vec2(0.28, 0.1), fuv)); // a drain slot
    float rf = box2(vec2(fract(u / 8.0 + 0.5) * 8.0 - 4.0, v), vec2(-0.055, 0.72), vec2(0.055, 0.8), fuv); // reflectors
    c = mix(c, vec3(1.0, 0.62, 0.1), rf);
    sEmit = vec3(1.0, 0.5, 0.08) * rf * uNight * 1.1; // (catching the headlights)
  } else if (kd < 92.5) { // the sound wall: pale louvred panels in bays
    c = mix(c, vec3(0.2, 0.5, 0.56), band(v, 1.42, 0.17, fwidth(v))); // (one teal band the whole way, a thin orange under it)
    c = mix(c, vec3(0.94, 0.52, 0.24), band(v, 1.19, 0.035, fwidth(v)));
    c *= 0.86 + 0.18 * smoothstep(0.2, 0.7, fract(v / 0.11)) * sfade(v, 0.11) + 0.09 * (1.0 - sfade(v, 0.11));
    c *= 1.0 - 0.45 * max(sline(u / 4.0, 0.02) * sfade(u, 4.0), sline(v / 0.55, 0.04) * sfade(v, 0.55));
    c = mix(c, c * 0.8, streak * 0.35);
  } else if (kd < 93.5) { // a pier: hazard bands at the foot, posters and tags above them, pour rings up the shaft
    c *= 0.93 + 0.1 * grime + 0.04 * fine;
    c *= 1.0 - 0.2 * sline(v / 1.5, 0.02) * sfade(v, 1.5);
    c = mix(c, c * vec3(0.74, 0.76, 0.78), streak * 0.55);
    c = throwUp(c, vec2(u * 1.3, v) + sd * 17.0, box2(vec2(0.0, v), vec2(-1.0, 1.55), vec2(1.0, 3.3), vec2(0.1, 0.12)) * step(0.3, hh(vec2(sd, 2.0))), sd * 5.0);
    c = mix(c, hazard(u, v), step(v, 1.3) * step(0.0, v));
    c = mix(c, vec3(0.95), band(v, 1.36, 0.1, fwidth(v)));
  } else if (kd < 94.5) { // clear panels: pale blue-green, the sky through them
    float fr = max(sline(u / 2.0, 0.035) * sfade(u, 2.0), sline(v / 1.0, 0.05));
    float dg = fract((u + v) * 0.35);
    sEmit = mix(uSkyH, uSkyZ, 0.25) * (0.3 + 0.2 * band(dg, 0.5, 0.16, 0.02)) * (1.0 - fr);
    c = mix(c * 0.62, vec3(0.42, 0.47, 0.5), fr);
  } else if (kd < 96.5) { sEmit = alb * mix(0.55, 1.5, uNight); } // (bright, with a small halo: at 4.0 a hall of them was white fog)
  else if (kd > 97.5 && kd < 98.5) { // a JR hall's walls: plain white enamel, a grey skirting
    vec2 t = vec2(u / 1.2, v / 1.45);
    c *= 0.975 + 0.03 * hh(floor(t) + sd);
    c *= 1.0 - 0.3 * max(sline(t.x, 0.02), sline(t.y, 0.016)) * sfade(t.x + t.y, 1.0);
    c = mix(c, vec3(0.42, 0.43, 0.44), step(v, 0.16) * step(-0.5, v));
  } else if (kd > 98.5 && kd < 99.5) { // and its floor: grey stone, two tones, laid in 60 cm squares
    vec2 t = vec2(u, v) / 0.6;
    c *= 0.94 + 0.09 * hh(floor(t)) + 0.04 * grime;
    c *= 1.0 - 0.16 * max(sline(t.x, 0.03), sline(t.y, 0.03)) * sfade(t.x + t.y, 1.0);
  } else if (kd < 97.5) { // an expansion joint: a steel edge either side, and between them the fingers of the two halves
    float f = abs(fract(u / 0.12) - 0.5) * 2.0, w = 0.12 + 0.05 * (smoothstep(0.35, 0.65, f) * 2.0 - 1.0) * sfade(u, 0.12);
    float gap = band(v, w, 0.016, fwidth(v) + 0.002), far = clamp(fwidth(v) / 0.2, 0.0, 1.0);
    c = vec3(0.3, 0.31, 0.33) * (0.92 + 0.12 * fine);
    c = mix(c, vec3(0.5, 0.51, 0.52), max(band(v, 0.015, 0.014, fwidth(v)), band(v, 0.225, 0.014, fwidth(v))) * 0.7);
    c = mix(c, vec3(0.07, 0.07, 0.08), gap * (1.0 - 0.6 * far));
    gSpec = 0.35;
  } else { // a hoarding: white steel sheets printed right across with a comic strip (panels, dots, bursts, speed lines)
    float pw = 5.4, pi = floor(u / pw), r = hh(vec2(pi, 3.0 + sd)), r2 = hh(vec2(pi, 9.0 + sd));
    vec2 q = vec2(fract(u / pw) * pw - pw * 0.5, v - 1.5);
    q.x += q.y * (r2 - 0.5) * 0.5;
    vec3 a1 = accent(r), a2 = accent(r + 0.5);
    float ang = atan(q.y + 0.4, q.x - (r2 - 0.5) * 2.0), rad = length(q - vec2((r2 - 0.5) * 2.0, -0.4));
    vec3 art;
    if (r < 0.36) { // a burst over dots
      vec2 hp = fract((q * mat2(0.8, 0.6, -0.6, 0.8)) / 0.16) - 0.5;
      art = mix(a1, a2, 1.0 - smoothstep(0.0, 0.05, length(hp) - 0.12 - 0.12 * (q.y + 1.5) / 3.0));
      float sp = 0.85 + 0.35 * abs(fract(ang * 2.228) - 0.5) * 2.0;
      art = mix(art, vec3(0.08, 0.06, 0.1), 1.0 - smoothstep(sp + 0.1, sp + 0.13, rad));
      art = mix(art, vec3(1.0, 0.97, 0.88), 1.0 - smoothstep(sp, sp + 0.03, rad));
      art = mix(art, a1, (1.0 - smoothstep(0.03, 0.05, abs(q.y + 0.4 + (q.x) * 0.25) - 0.12)) * step(rad, 0.62));
    } else if (r < 0.7) { // speed lines
      float n = vn(vec2(ang * 11.0, 2.0 + sd));
      art = mix(vec3(1.0, 0.97, 0.88), a1, smoothstep(0.48, 0.52, n) * smoothstep(0.5, 1.6, rad));
      art = mix(art, vec3(0.08, 0.06, 0.1), smoothstep(0.66, 0.69, n) * smoothstep(0.7, 1.3, rad));
      art = mix(art, a2, 1.0 - smoothstep(0.42, 0.45, rad)); art = mix(art, vec3(0.08, 0.06, 0.1), band(rad, 0.47, 0.07, 0.01));
    } else art = throwUp(a1 * 0.35 + 0.62, q * 1.1 + r * 30.0, 1.0, r2);
    float gut = max(step(pw * 0.5 - 0.09, abs(fract(u / pw) * pw - pw * 0.5)), max(step(v, 0.3), step(2.75, v)));
    c = mix(art, vec3(0.95, 0.95, 0.93), gut);
    c = mix(c, hazard(u, v), step(v, 0.22));
    c *= 1.0 - 0.14 * sline(u / 0.9, 0.03) * sfade(u, 0.9); // the sheets' joints
    c *= 0.97 + 0.03 * fine;
  }
  // enamel and painted steel take a little of the sky, sheet by sheet, and a tight glint of the sun; their edges are worn
  // light. Cast concrete stays matt, darker where the damp climbs from its foot
  if ((kd > 74.5 && kd < 75.5) || (kd > 89.5 && kd < 90.5) || (kd > 91.5 && kd < 92.5)) {
    vec3 V = normalize(cameraPosition - vPw);
    float fr = pow(1.0 - clamp(abs(dot(normalize(vNw), V)), 0.0, 1.0), 3.0), th = hh(floor(vec2(u / 1.8, v / 1.2)) + sd);
    sEmit += mix(uSkyH, uSkyZ, 0.3 + 0.5 * th) * (0.02 + 0.26 * fr) * (0.6 + 0.8 * th);
    gSpec = 0.3 + 0.4 * th;
    c = mix(c, min(c * 1.16 + 0.03, vec3(1.0)), 0.6 * max(sline(u / 1.8 + 0.03, 0.02), sline(v / 1.2 + 0.03, 0.02)) * sfade(u / 1.8 + v / 1.2, 1.0));
  } else if ((kd > 75.5 && kd < 76.5) || (kd > 92.5 && kd < 93.5))
    c *= mix(vec3(0.8, 0.79, 0.76), vec3(1.0), smoothstep(0.0, 0.7, v + 0.5 * vn(vec2(u * 1.3, sd * 9.0)) - 0.1));
  alb = pow(max(c, 0.0), vec3(2.2));
  sEmit += alb * vec3(1.0, 0.82, 0.6) * uNight * 0.06; // the city's own glow on it after dark
}`;
export function structMaterial(U, ramp, opts = {}) { // (opts: a polygon offset, for paint lying on a road)
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...opts });
  m.name = 'plt-struct';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aSt; varying vec4 vSt;', 'vSt = aSt;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${ACCENT_GLSL}\n${STRUCT}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  structure(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += sEmit;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (vSt.x > 70.5 && vSt.x < 72.5) gl_FragColor.a = 2.6; // (deck tiles and asphalt mirror when wet, like the roads)');
  });
}
