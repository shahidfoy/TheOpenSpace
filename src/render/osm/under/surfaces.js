import * as THREE from 'three';
import { lean, packedNormals } from '../../lean.js';
import { shopSheet } from './shopSheet.js';

// WHAT A STATION IS MADE OF: glazed tile, polished stone, metal panels and lines of light, with reflections that are true.
// Down there nothing moves but you and the trains, and the rooms are simple, so each wet-looking tile traces its own ray:
// through the concourse by the field of distances to its walls (field.js), in a platform's hall by its two walls, till it
// meets a wall, the floor or the ceiling, whose light lines it then shows. The street's sun does not come down here: the
// surfaces carry their own light. One material a tile (its field), one program for them all.
export const K = { floor: 0, wall: 1, ceil: 2, steel: 3, light: 4, step: 5, guide: 6, rough: 7, poster: 8, paint: 9, panel: 10, column: 11, plank: 12, slat: 13, white: 14, shop: 15 }; // (panel and column: looks 1 and 2 only; from plank on: the arcade's, look 3, arcadeLook.js)
export const N = 192;     // the window of field the shader sees, in cells
const SHARED = { uFix: { value: 1 }, uAds: { value: null }, uPan: { value: null }, uShop: { value: null } };

const HEAD = /* glsl */`
uniform sampler2D uField; uniform vec4 uWin; uniform float uFix; uniform vec3 uMe; uniform sampler2D uAds; uniform sampler2D uPan; uniform sampler2D uShop;
varying vec3 vL; varying vec3 vNl; varying vec4 vSt; varying vec4 vBx; varying vec2 vDr; varying vec3 vCam;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec4 fld(vec2 p) { vec2 q = (p - uWin.xy) * uWin.z; if (uWin.w < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec4(0.0, 0.0, 0.0, -2.4); return texture2D(uField, q); }
// lines of light in the ceiling, a metre in from the walls and every 3 m from there
// (LOOK 1, Shibuya's deep station: further apart, in dark concrete, over walls of grey metal: deepLook.js. LOOK 2, the platform of its
// Hanzomon and Den-en-toshi lines: cream tile, beige tiled columns, a ceiling of metal slats; the passages over it as everywhere)
#if LOOK == 1
#define EVERY 4.2
vec3 bare() { return dot(vDr, vDr) > 0.5 ? vec3(0.07, 0.073, 0.08) : vec3(0.15, 0.153, 0.16); }
#elif LOOK == 2
#define EVERY 3.0
vec3 bare() { return dot(vDr, vDr) > 0.5 ? vec3(0.27, 0.262, 0.245) : vec3(0.32, 0.325, 0.325); }
#elif LOOK == 3
#define EVERY 3.0
float arc = 0.0; // (1: in the arcade)
vec3 bare() { return mix(vec3(0.32, 0.325, 0.325), vec3(0.14, 0.142, 0.145), arc); }
#else
#define EVERY 3.0
vec3 bare() { return vec3(0.32, 0.325, 0.325); }
#endif
float lamp(float d) { float m = -d - 1.0; if (m < 0.0) return 0.0; float r = abs(mod(m, EVERY) - 0.1), w = fwidth(d) + 0.004; return 1.0 - smoothstep(0.1 - w * 0.5, 0.1 + w, r); }
float near(float d) { float m = max(0.0, -d - 1.0), r = mod(m, EVERY); r = min(r, EVERY - r); return exp(-r * r * 1.1); }
const vec3 LAMP = vec3(1.25, 1.2, 1.1);
vec3 ceilAt(float d) { float m = -d - 1.0, r = m < 0.0 ? -m : abs(mod(m, EVERY) - 0.1); return mix(bare() * (0.75 + 0.35 * near(d)), LAMP, 1.0 - smoothstep(0.08, 0.13, r)); }
vec3 floorAt(float d) {
#if LOOK == 3
  if (arc > 0.5) return vec3(0.085, 0.084, 0.083) * (0.62 + 0.42 * near(d));
#endif
  return vec3(0.25, 0.245, 0.235) * (0.62 + 0.42 * near(d)) * mix(0.6, 1.0, smoothstep(0.0, -0.7, d)); }
vec3 wallAt(float h, vec3 glow, vec3 band) {
#if LOOK == 1
  vec3 c = (dot(vDr, vDr) > 0.5 ? vec3(0.4, 0.4, 0.39) : vec3(0.3, 0.305, 0.315)) * mix(0.62, 1.0, smoothstep(0.0, 2.4, h));
  if (dot(vDr, vDr) > 0.5) c = mix(c, band * 0.8, step(2.28, h) * step(h, 2.46));
#else
  vec3 c = (LOOK == 2 && dot(vDr, vDr) > 0.5 ? vec3(0.55, 0.51, 0.415) : vec3(0.49, 0.485, 0.455)) * mix(0.62, 1.0, smoothstep(0.0, 2.4, h));
  c = mix(c, band * 0.8, step(2.28, h) * step(h, 2.46));
#endif
  c = mix(c, vec3(0.05), step(h, 0.14));
  return mix(c, glow, step(0.04, max(glow.r, max(glow.g, glow.b))) * step(0.75, h) * step(h, 2.3));
}
// what a ray from ro (tile metres; h over the floor) along rd comes to
vec3 traced(vec3 ro, float h, vec3 rd, vec3 band) {
  float top = vBx.w, tp = rd.y > 0.0 ? (top - h) / max(rd.y, 1e-4) : h / max(-rd.y, 1e-4), k = max(length(rd.xz), 1e-4), t = 0.0, d; vec3 c;
  if (dot(vDr, vDr) > 0.5) {                      // a platform's hall: two walls
    vec2 n = vec2(-vDr.y, vDr.x); float ro1 = vBx.x, v = dot(rd.xz, n), tw = v > 0.0 ? (vBx.z - ro1) / max(v, 1e-4) : (vBx.y - ro1) / min(v, -1e-4);
    t = min(tw, tp); float o = ro1 + v * t; d = -min(o - vBx.y, vBx.z - o);
    c = tw < tp ? wallAt(h + rd.y * tw, vec3(0.0), band) : rd.y > 0.0 ? ceilAt(d) : floorAt(d);
  } else {
    bool hit = false; vec4 f; t = 0.06;
    for (int i = 0; i < STEPS; i++) { f = fld(ro.xz + rd.xz * t); if (f.a > -0.04 && t > 0.3) { hit = true; break; } t += max(-f.a, 0.12) / k; if (t > tp) break; }
    if (hit) c = wallAt(h + rd.y * t, f.rgb, band); else { t = min(t, tp); d = fld(ro.xz + rd.xz * tp).a; c = rd.y > 0.0 ? ceilAt(min(d, -0.01)) : floorAt(d); }
  }
  c = mix(c, vec3(0.4, 0.4, 0.38), smoothstep(14.0, 60.0, t));
  // (and you, roughly)
  vec2 m = uMe.xz - ro.xz; float s = dot(m, rd.xz) / (k * k); if (s > 0.0 && s < t) { float y = ro.y + rd.y * s - uMe.y, w = length(m - rd.xz * s); if (y > 0.0 && y < 1.7) c = mix(c, vec3(0.035, 0.03, 0.045), 1.0 - smoothstep(0.15, 0.3, w + max(0.0, y - 1.35) * 0.4)); }
  return c;
}
// a pattern of tiles: which one (xy), how much joint (z)
vec3 tiled(vec2 p, vec2 size, float joint) { vec2 q = p / size, i = floor(q), f = abs(fract(q) - 0.5) * size, w = fwidth(p) + 1e-4, e = size * 0.5 - f; vec2 g = clamp((joint - e) / w + 0.5, 0.0, 1.0) * clamp(1.0 - w * 3.0 / size, 0.0, 1.0); return vec3(i, max(g.x, g.y)); }
`;
const BODY = /* glsl */`
  { int kind = int(vSt.x + 0.5); vec2 uv = vSt.yz; float h = vSt.w, f0 = 0.0, tilt = 0.0; vec3 nl = normalize(vNl), alb = vColor.rgb, V = normalize(vL - vCam), col, band = vColor.rgb;
    float away = distance(vL, vCam), hall = step(0.5, dot(vDr, vDr)), d = hall > 0.5 ? -min(vBx.x - vBx.y, vBx.z - vBx.x) : fld(vL.xz).a, lit = 0.62 + 0.42 * near(d), wallLit = mix(0.62, 1.0, smoothstep(0.0, 2.4, h)); vec2 id = vec2(0.0);
    if (kind == 0) { vec3 t = tiled(uv, vec2(0.6), 0.004); id = t.xy; float s = h21(floor(uv * 90.0)), far = clamp(1.0 - away / 9.0, 0.0, 1.0);
      alb = vec3(0.27, 0.265, 0.255) * (0.94 + 0.1 * h21(id)) * (1.0 + (s - 0.5) * 0.28 * far); alb = mix(alb, vec3(0.12), t.z * 0.8); f0 = 0.09 * (1.0 - t.z); tilt = 0.006; lit *= mix(0.6, 1.0, smoothstep(0.0, -0.7, d)); }
#if LOOK == 1
    else if (kind == 1) { bool metal = hall < 0.5; vec3 t = tiled(uv + vec2(0.0, metal ? 0.9 : 0.0), metal ? vec2(0.9, 4.2) : vec2(1.2, 0.8), 0.006); id = t.xy; float near1 = clamp(1.0 - away / 6.0, 0.0, 1.0);
      alb = metal ? vec3(0.3, 0.305, 0.315) * (0.93 + 0.1 * h21(id)) * (1.0 + (h21(vec2(floor(uv.x * 220.0), 5.0)) - 0.5) * 0.09 * near1) : vec3(0.4, 0.4, 0.39) * (0.95 + 0.08 * h21(id)); alb = mix(alb, vec3(0.07), t.z * 0.85);
      if (!metal) alb = mix(alb, band, step(2.28, h) * step(h, 2.46)); if (h < 0.14) { alb = vec3(0.05); f0 = 0.03; } else f0 = (metal ? 0.13 : 0.06) * (1.0 - t.z); tilt = metal ? 0.008 : 0.012; lit = wallLit * (0.9 + 0.25 * exp(-max(0.0, vBx.w - h) * 2.5)); }
    else if (kind == 2) { vec3 t = tiled(uv, vec2(1.8, 0.9), 0.008); id = t.xy; float near2 = clamp(1.0 - away / 9.0, 0.0, 1.0); vec2 q = abs(fract(uv / vec2(0.9, 0.45)) - 0.5) * vec2(0.9, 0.45); // (cast: the marks of its boards, and the holes of their ties)
      alb = bare() * (0.88 + 0.2 * h21(id)) * (1.0 + (h21(floor(uv * 26.0)) - 0.5) * 0.16 * near2); alb = mix(alb, alb * 0.45, max(t.z, (1.0 - smoothstep(0.022, 0.03, length(q))) * near2)); f0 = 0.015; tilt = 0.02; lit = 0.7 + 0.75 * near(d); float l = lamp(d); alb = mix(alb, LAMP, l); lit = mix(lit, 1.0, l); f0 *= 1.0 - l; }
    else if (kind == 10) { alb = texture2D(uPan, uv).rgb; lit = 0.92; f0 = 0.04; }
    else if (kind == 11) { float turn = clamp(-dot(V, nl), 0.0, 1.0); vec3 t = tiled(vec2(0.3, uv.y), vec2(9.0, 1.4), 0.006); alb = mix(vec3(0.56, 0.555, 0.535), vec3(0.2), t.z); alb = mix(alb, band, step(2.28, h) * step(h, 2.4)); alb = mix(alb, vec3(0.2, 0.205, 0.21), step(h, 0.16));
      lit = mix(0.72, 1.0, smoothstep(0.0, 2.4, h)) * (0.58 + 0.46 * turn) * (1.0 - 0.3 * smoothstep(2.9, 4.1, h)); f0 = 0.05; }
#endif
#if LOOK == 2
    else if (kind == 1 && hall > 0.5) { vec3 t = tiled(uv, vec2(0.2), 0.003); id = t.xy; alb = vec3(0.56, 0.52, 0.425) * (0.91 + 0.13 * h21(id)); alb = mix(alb, vec3(0.33, 0.3, 0.24), t.z); alb = mix(alb, band, step(2.28, h) * step(h, 2.46));
      if (h < 0.14) { alb = vec3(0.05); f0 = 0.03; } else f0 = 0.07 * (1.0 - t.z); tilt = 0.014; lit = wallLit * (0.9 + 0.2 * exp(-max(0.0, vBx.w - h) * 2.5)); }
    else if (kind == 2 && hall > 0.5) { float w = fwidth(uv.y) + 1e-4, r = abs(fract(uv.y / 0.15) - 0.5) * 0.15, gap = mix(clamp((r - 0.054) / w + 0.5, 0.0, 1.0), 0.28, smoothstep(0.05, 0.13, w)), k = floor(uv.y / 0.15); vec3 t = tiled(vec2(uv.x + k * 1.37, 0.3), vec2(3.6, 9.0), 0.006); // (slats along the platform, the dark over them between)
      alb = mix(vec3(0.37, 0.36, 0.335) * (0.95 + 0.08 * h21(vec2(k, t.x))), vec3(0.045), max(gap, t.z * 0.6)); f0 = 0.09 * (1.0 - gap); tilt = 0.008; lit = 0.72 + 0.4 * near(d); float l = lamp(d); alb = mix(alb, LAMP, l); lit = mix(lit, 1.0, l); f0 *= 1.0 - l; }
    else if (kind == 11) { float turn = clamp(-dot(V, nl), 0.0, 1.0); vec3 t = tiled(uv, vec2(0.132, 0.066), 0.0028); id = t.xy; alb = vec3(0.5, 0.405, 0.285) * (0.86 + 0.22 * h21(id)); alb = mix(alb, vec3(0.33, 0.28, 0.21), t.z); alb = mix(alb, vec3(0.2, 0.205, 0.21), step(h, 0.16));
      lit = mix(0.74, 1.05, smoothstep(0.0, 2.4, h)) * (0.6 + 0.46 * turn) * (1.0 - 0.25 * smoothstep(2.9, 4.1, h)); f0 = 0.05 * (1.0 - t.z); tilt = 0.02; }
#endif
#if LOOK == 3
    else if (kind == 12) { arc = 1.0; float k = floor(uv.y / 0.2); vec3 t = tiled(vec2(uv.x + h21(vec2(k, 3.0)) * 1.2, uv.y), vec2(1.2, 0.2), 0.003); id = t.xy; float close = clamp(1.0 - away / 7.0, 0.0, 1.0), grain = h21(vec2(floor(uv.x * 5.0 + id.x * 7.0), floor(uv.y * 130.0))) - 0.5;
      alb = vec3(0.092, 0.09, 0.088) * (0.78 + 0.42 * h21(id)) * (1.0 + grain * 0.3 * close); alb = mix(alb, vec3(0.03), t.z * 0.8); f0 = 0.045 * (1.0 - t.z); tilt = 0.012; lit *= mix(0.7, 1.0, smoothstep(0.0, -0.7, d)); }
    else if (kind == 13) { arc = 1.0; float w = fwidth(uv.x) + 1e-4, r = abs(fract(uv.x / 0.16) - 0.5) * 0.16, gap = mix(clamp((r - 0.032) / w + 0.5, 0.0, 1.0), 0.6, smoothstep(0.05, 0.14, w)); vec3 t = tiled(vec2(0.3, uv.y), vec2(9.0, 2.4), 0.012); // (thin slats, open between: the dark over them)
      alb = mix(vec3(0.36, 0.36, 0.352), vec3(0.075, 0.077, 0.082), max(gap, t.z * 0.7)); f0 = 0.05 * (1.0 - gap); lit = 0.66 + 0.5 * near(d); float l = lamp(d); alb = mix(alb, LAMP, l); lit = mix(lit, 1.0, l); f0 *= 1.0 - l; }
    else if (kind == 14) { arc = 1.0; vec3 t = tiled(uv, vec2(1.2, 3.4), 0.004); alb = mix(vec3(0.6, 0.595, 0.575), vec3(0.3), t.z); if (h < 0.1) alb = vec3(0.06); f0 = 0.05 * (1.0 - t.z); tilt = 0.006; lit = wallLit * (0.88 + 0.2 * exp(-max(0.0, vBx.w - h) * 2.0)); }
    else if (kind == 15) { arc = 1.0; float no = floor(vBx.x + 0.5), wide = vBx.y; vec2 cell = vec2(mod(no, 4.0), floor(no / 4.0)), gx = dFdx(uv), gy = dFdy(uv); // (a cell of the sheet, from its top left: px across, px down)
      #define SHEET(p, a, b) textureGrad(uShop, vec2((cell.x * 512.0 + clamp((p).x, 2.0, 510.0)) / 2048.0, 1.0 - (cell.y * 512.0 + (p).y) / 1024.0), (a) * vec2(1.0, 2.0) / 2048.0, (b) * vec2(1.0, 2.0) / 2048.0)
      float px = 512.0 / wide; vec2 ga = gx * 110.0, gb = gy * 110.0;
      if (h > 2.52) { alb = SHEET(vec2(256.0 + (uv.x - wide * 0.5) * 117.6, (1.0 - (h - 2.52) / 0.68) * 80.0), ga, gb).rgb; lit = 0.96; f0 = 0.04; }
      else { // (the room behind the glass: what the line of sight comes to in it, three metres deep)
        vec3 D = vec3(dot(V, vec3(nl.z, 0.0, -nl.x)), V.y, max(0.02, -dot(V, nl))), p = vec3(uv.x, h, 0.0); float tx = D.x > 0.0 ? (wide - p.x) / max(D.x, 1e-4) : p.x / max(-D.x, 1e-4), ty = D.y > 0.0 ? (2.6 - p.y) / max(D.y, 1e-4) : p.y / max(-D.y, 1e-4), tz = 3.0 / D.z, t = min(tx, min(ty, tz)); vec3 q = p + D * t; float deep = q.z / 3.0;
        if (t == tz) alb = SHEET(vec2(q.x * px, 80.0 + clamp(1.0 - q.y / 2.6, 0.01, 0.99) * 256.0), ga * 0.9, gb * 0.9).rgb * 0.94;
        else if (t == ty) { if (D.y > 0.0) { vec2 a = abs(fract(vec2(q.x / (wide / 3.0), q.z / 1.0)) - 0.5); alb = mix(vec3(0.62, 0.61, 0.58), vec3(1.3, 1.24, 1.1), 1.0 - smoothstep(0.1, 0.14, length(a * vec2(wide / 3.0, 1.0)))); } else alb = vec3(0.34, 0.25, 0.17) * (0.8 + 0.25 * h21(vec2(floor(q.x / 0.14), floor(q.z / 0.9 + h21(vec2(floor(q.x / 0.14), 2.0)))))) * (0.75 + 0.3 * deep); }
        else alb = SHEET(vec2((q.z / 3.0 * 0.6 + 0.2) * 512.0, 80.0 + clamp(1.0 - q.y / 2.6, 0.01, 0.99) * 256.0), ga * 1.1, gb * 1.1).rgb * (0.62 + 0.22 * deep);
        float tg = 0.9 / D.z; vec3 g = p + D * tg; if (tg < t && g.y > 0.0 && g.y < 1.78) { vec4 s = SHEET(vec2(g.x * px, 336.0 + clamp(1.0 - g.y / 1.78, 0.005, 0.995) * 176.0), ga * 0.7, gb * 0.7); alb = mix(alb, s.rgb / max(s.a, 0.01), smoothstep(0.35, 0.65, s.a)); }
        lit = 0.98; f0 = 0.055; tilt = 0.0; } }
#endif
    else if (kind == 1) { vec3 t = tiled(uv, vec2(0.3, 0.15), 0.0025); id = t.xy; alb = vec3(0.5, 0.495, 0.465) * (0.9 + 0.14 * h21(id)); alb = mix(alb, vec3(0.27, 0.265, 0.25), t.z);
      float b = step(2.28, h) * step(h, 2.46); alb = mix(alb, band, b); if (h < 0.14) { alb = vec3(0.05); f0 = 0.03; } else f0 = 0.075 * (1.0 - t.z); tilt = 0.014; lit = wallLit * (0.9 + 0.2 * exp(-max(0.0, vBx.w - h) * 2.5)); }
    else if (kind == 2) { vec3 t = tiled(uv, vec2(1.2, 0.6), 0.005); id = t.xy; alb = vec3(0.33, 0.335, 0.335) * (0.97 + 0.05 * h21(id)); alb = mix(alb, vec3(0.16), t.z * 0.7); f0 = 0.05; tilt = 0.01; lit = 0.75 + 0.35 * near(d); float l = lamp(d); alb = mix(alb, LAMP, l); lit = mix(lit, 1.0, l); f0 *= 1.0 - l; }
    else if (kind == 3) { alb = vec3(0.33, 0.34, 0.35) * vColor.rgb; f0 = 0.45; tilt = 0.0; lit = wallLit; id = vec2(0.0); alb *= 0.96 + 0.08 * h21(vec2(floor(uv.x * 160.0), 3.0)) * clamp(1.0 - away / 5.0, 0.0, 1.0); }
    else if (kind == 4) { alb = vColor.rgb; lit = 1.45; }
    else if (kind == 5) { float e = uv.y; alb = vColor.rgb * (0.95 + 0.1 * h21(floor(uv * 60.0))); alb = mix(alb, vec3(0.6, 0.45, 0.05), step(0.86, e) * step(e, 0.96)); f0 = 0.04; lit = nl.y > 0.5 ? 0.92 : 0.58; }
    else if (kind == 6) { vec2 q = fract(uv / 0.06) - 0.5; float r = 1.0 - smoothstep(0.2, 0.34, length(q)); alb = vec3(0.68, 0.46, 0.03) * (0.86 + 0.2 * r * clamp(1.0 - away / 8.0, 0.0, 1.0)); vec3 t = tiled(uv, vec2(0.3), 0.004); alb *= 1.0 - 0.5 * t.z; f0 = 0.04; }
    else if (kind == 7) { alb = vColor.rgb * (0.85 + 0.25 * h21(floor(uv * 14.0))); lit = 0.7; }
    else if (kind == 8) { alb = texture2D(uAds, uv).rgb; lit = 1.02; f0 = 0.05; }
    else { f0 = 0.05; lit = wallLit; }
    // (under your feet)
    if (nl.y > 0.7) { float m = length(vL.xz - uMe.xz) + abs(vL.y - uMe.y) * 2.0; lit *= 1.0 - 0.45 * exp(-m * m * 9.0); }
    col = alb * lit;
    if (f0 > 0.0 && dot(V, nl) < 0.0) {
      nl = normalize(nl + (vec3(h21(id + 1.3), h21(id + 7.7), h21(id + 3.1)) - 0.5) * tilt);
      float F = f0 + (1.0 - f0) * 0.75 * pow(1.0 - clamp(-dot(V, nl), 0.0, 1.0), 5.0); vec3 r = reflect(V, nl);
      F *= 1.0 - smoothstep(35.0, 70.0, away);
      if (F > 0.012) { vec3 q = traced(vL + nl * 0.02, h, r, kind == 1 ? band : kind > 11 ? vec3(0.6) : vec3(0.2, 0.3, 0.5)); col = mix(col, kind == 3 ? q * (0.75 * vColor.rgb) : q, F); }
    }
    diffuseColor.rgb = col * uFix; }
`;
// (look: 1 for Shibuya's deep station, 2 for its Hanzomon and Den-en-toshi platform, 3 for the storey its arcade is in, else 0)
export function surfaceMaterial(mobile, look = 0) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  const blank = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); blank.needsUpdate = true;
  m.userData.u = { uField: { value: blank }, uWin: { value: new THREE.Vector4(0, 0, 1, 0) }, uMe: { value: new THREE.Vector3(0, -1e4, 0) }, ...SHARED };
  posterSheet(); if (look === 1) SHARED.uPan.value ||= panels(); if (look === 3) SHARED.uShop.value ||= shopSheet(mobile);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = `attribute vec4 aSt; attribute vec4 aBox; attribute vec2 aDir;\nvarying vec3 vL; varying vec3 vNl; varying vec4 vSt; varying vec4 vBx; varying vec2 vDr; varying vec3 vCam;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vL = position; vNl = normal; vSt = aSt; vBx = aBox; vDr = aDir; vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
    sh.fragmentShader = `#define STEPS ${mobile ? 7 : 16}\n#define LOOK ${look}\n${HEAD}\n${sh.fragmentShader}`.replace('#include <color_fragment>', BODY);
  };
  m.customProgramCacheKey = () => `station-surface${mobile ? 'm' : ''}${look || ''}`;
  return m;
}
// once a frame: the picture's exposure taken out again (the street's opens up at night; it is never night down here)
export const surfaceFix = SHARED.uFix;
export function surfaceFrame(exposure) { SHARED.uFix.value = 1.05 / Math.max(0.4, exposure || 1.05); }

// ------------------------------------------------------------------------------------------------ the pieces' points
const lin = new Map();
export const paint = (h) => { let c = lin.get(h); if (!c) { const q = new THREE.Color(h); lin.set(h, (c = [q.r, q.g, q.b])); } return c; };
const WHITE = [1, 1, 1];
// ON A PHONE in 48 bytes a point in place of 76: a station was the most of all a city had on its graphics chip. (Where it is and
// what it is made of stay as they are; which way it faces, its paint and its hall's width need no more than this)
function packed(name, F, m) {
  const n = F.length / m;
  if (name === 'normal') return packedNormals(F);
  if (name === 'color') { const A = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) A[i * 4 + e] = Math.min(255, Math.round(F[i * 3 + e] * 255)); return new THREE.BufferAttribute(A, 4, true); }
  if (name === 'aDir') return new THREE.BufferAttribute(Int16Array.from(F, (v) => Math.round(v * 32767)), 2, true);
  if (name === 'aBox') return new THREE.Float16BufferAttribute(Uint16Array.from(F, (v) => THREE.DataUtils.toHalfFloat(v)), 4);
  return new THREE.BufferAttribute(F, m);
}
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.b = []; this.d = []; this.i = []; this.box = [0, 0, 0, 3.2]; this.dir = [0, 0]; }
  // where the next pieces stand: in a hall (from o0 to o1 across, its direction) or in the concourse
  room(box, dir = [0, 0]) { this.box = box; this.dir = dir; return this; }
  // a convex polygon facing out: pts [[x, y, z, u, v, h, o, o0, o1]] (the last three where they are not the room's)
  poly(kind, pts, out, col = WHITE) {
    if (this.way && pts.length === 4 && Math.abs(out[1]) < 0.5 && this.open(kind, pts, out, col)) return;
    const [a, b] = pts; let nx = 0, ny = 0, nz = 0, l = 0;
    for (let k = 2; k < pts.length && l < 1e-7; k++) { const q = pts[k], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; l = Math.hypot(nx, ny, nz); }
    if (l < 1e-7) return;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? -1 : 1, s = this.p.length / 3; nx *= flip / l; ny *= flip / l; nz *= flip / l;
    const [o, o0, o1, top] = this.box;
    for (const q of pts) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(...col); this.s.push(kind, q[3] || 0, q[4] || 0, q[5] || 0); this.b.push(q[6] ?? o, q[7] ?? o0, q[8] ?? o1, top); this.d.push(...this.dir); }
    for (let k = 1; k + 1 < pts.length; k++) if (flip > 0) this.i.push(s, s + k, s + k + 1); else this.i.push(s, s + k + 1, s + k);
  }
  // A WALL ACROSS A TRACK (another line's, that comes through a station): the same less a train's way through it, in
  // pieces of half a metre; false if there is none. way: { near(x0, x1, y0, y1, z0, z1), at(x, y, z) } (railways.js)
  open(kind, [a, b, c, d], out, col) {
    const W = this.way, r = (k) => [Math.min(a[k], b[k], c[k], d[k]), Math.max(a[k], b[k], c[k], d[k])]; if (!W.near(...r(0), ...r(1), ...r(2))) return false;
    const l = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), nu = Math.max(1, Math.ceil(Math.max(l(a, b), l(d, c)) / 0.5)), nv = Math.max(1, Math.ceil(Math.max(l(a, d), l(b, c)) / 0.5));
    const at = (u, v) => a.map((_, k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v), gone = []; let any = false;
    const n = Math.hypot(out[0], out[2]), along = n && nu * nv > 30 ? [-out[2] / n, out[0] / n] : null; // (a long wall beside a track stays: opened, thirty metres of a station's were gone)
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const g = W.at(...at((i + 0.5) / nu, (j + 0.5) / nv).slice(0, 3), undefined, undefined, along); gone.push(g); any ||= g; }
    if (!any) return false;
    this.way = null;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (gone[j * nu + i]) continue; let k = i; while (k + 1 < nu && !gone[j * nu + k + 1]) k++; this.poly(kind, [at(i / nu, j / nv), at((k + 1) / nu, j / nv), at((k + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)], out, col); i = k; }
    this.way = W; return true;
  }
  // a box standing on (x, y, z), sx along the direction t = [tx, tz], sz across, sy high; h0: its foot over the floor
  block(kind, x, y, z, t, sx, sy, sz, col = WHITE, { h0 = 0, topKind = kind, under = false } = {}) {
    const [tx, tz] = t, nx = -tz, nz = tx, a = sx / 2, b = sz / 2, at = (u, v, h, p, q) => [x + tx * u + nx * v, y + h, z + tz * u + nz * v, p, q, h0 + h];
    for (const f of [1, -1]) {
      this.poly(kind, [at(-a, b * f, 0, 0, 0), at(a, b * f, 0, sx, 0), at(a, b * f, sy, sx, sy), at(-a, b * f, sy, 0, sy)], [nx * f, 0, nz * f], col);
      this.poly(kind, [at(a * f, -b, 0, 0, 0), at(a * f, b, 0, sz, 0), at(a * f, b, sy, sz, sy), at(a * f, -b, sy, 0, sy)], [tx * f, 0, tz * f], col);
    }
    this.poly(topKind, [at(-a, -b, sy, 0, 0), at(a, -b, sy, sx, 0), at(a, b, sy, sx, sz), at(-a, b, sy, 0, sz)], [0, 1, 0], col);
    if (under) this.poly(topKind, [at(-a, -b, 0, 0, 0), at(a, -b, 0, sx, 0), at(a, b, 0, sx, sz), at(-a, b, 0, 0, sz)], [0, -1, 0], col);
  }
  // a round column standing on (x, y, z)
  round(kind, x, y, z, r, h, col = WHITE, n = 20) {
    const [o, o0, o1, top] = this.box, s = this.p.length / 3;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a); for (const v of [0, h]) { this.p.push(x + c * r, y + v, z + e * r); this.n.push(c, 0, e); this.c.push(...col); this.s.push(kind, a * r, v, v); this.b.push(o, o0, o1, top); this.d.push(...this.dir); } }
    for (let i = 0; i < n; i++) { const k = s + i * 2; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  // a bar from a to b, w thick
  bar(kind, a, b, w, col = WHITE, h = 1) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-3, tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L, nx = -tz * w * 0.5, nz = tx * w * 0.5, k = w * 0.5;
    const c = (q, s, v, u) => [q[0] + nx * s, q[1] + k * v, q[2] + nz * s, u, v, h];
    for (const f of [1, -1]) { this.poly(kind, [c(a, f, -1, 0), c(b, f, -1, L), c(b, f, 1, L), c(a, f, 1, 0)], [nx * f, 0, nz * f], col); this.poly(kind, [c(a, -1, f, 0), c(b, -1, f, L), c(b, 1, f, L), c(a, 1, f, 0)], [0, f, 0], col); }
  }
  // the pieces in squares of cell metres: [{ geometry, x, z, r }]
  * squares(cell = 90) {
    const P = this.p, I = this.i, lists = [['position', P, 3], ['normal', this.n, 3], ['color', this.c, 3], ['aSt', this.s, 4], ['aBox', this.b, 4], ['aDir', this.d, 2]], bins = new Map();
    this.p = []; this.n = []; this.c = []; this.s = []; this.b = []; this.d = []; this.i = []; // (let go of here: whoever still holds this builder held 300 MB of numbers under Shibuya)
    for (let t = 0; t < I.length; t += 3) { const v = I[t] * 3, k = Math.floor(P[v] / cell) * 4096 + Math.floor(P[v + 2] / cell); let L = bins.get(k); if (!L) bins.set(k, (L = [])); L.push(I[t], I[t + 1], I[t + 2]); }
    const out = [];
    for (const L of bins.values()) {
      yield;
      const map = new Map(), idx = new Uint32Array(L.length), g = new THREE.BufferGeometry(); L.forEach((v, i) => { let w = map.get(v); if (w === undefined) map.set(v, (w = map.size)); idx[i] = w; });
      for (const [name, A, m] of lists) { const F = new Float32Array(map.size * m); for (const [v, w] of map) for (let e = 0; e < m; e++) F[w * m + e] = A[v * m + e]; g.setAttribute(name, lean() ? packed(name, F, m) : new THREE.BufferAttribute(F, m)); }
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); const c = g.boundingSphere;
      out.push({ geometry: g, x: c.center.x, z: c.center.z, r: c.radius });
    }
    return out;
  }
}

// THE POSTERS on the walls: eight of them, all made up. Atlas: four across, two down
export const ADS = 8;
export const adUV = (i) => { const x = (i % 4) / 4, y = Math.floor(i / 4) / 2; return [x + 0.004, 1 - y - 0.492, x + 0.246, 1 - y - 0.008]; };
export const AD_GLOW = [[0.75, 0.2, 0.28], [0.12, 0.42, 0.62], [0.8, 0.62, 0.2], [0.3, 0.58, 0.32], [0.38, 0.22, 0.6], [0.72, 0.68, 0.6], [0.08, 0.14, 0.34], [0.8, 0.36, 0.14]];
// THE PANELS OF COLOURED LIGHT in the deep station's walls, each a line's: its letter, its name. Four, side by side
export const PANELS = [{ ref: 'F', name: '副都心線', en: 'Fukutoshin Line', c: '#94521f', hot: '#ffb25e' }, { ref: 'TY', name: '東横線', en: 'Toyoko Line', c: '#a80f2c', hot: '#ff7a66' }, { ref: 'Z', name: '半蔵門線', en: 'Hanzomon Line', c: '#6a4bc0', hot: '#c3a4ff' }, { ref: 'DT', name: '田園都市線', en: 'Den-en-toshi Line', c: '#0b8a7c', hot: '#6fe8cf' }];
export const PANEL_GLOW = [[0.75, 0.4, 0.14], [0.78, 0.13, 0.16], [0.42, 0.28, 0.75], [0.08, 0.55, 0.48]];
export const panelUV = (i) => [i / 4 + 0.002, 0.004, (i + 1) / 4 - 0.002, 0.996];
function panels() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 448; const g = c.getContext('2d'), F = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Segoe UI", sans-serif';
  PANELS.forEach((q, i) => {
    const x = i * 512; g.fillStyle = q.c; g.fillRect(x, 0, 512, 448);
    for (const [u, v, r, a] of [[256, 470, 420, 0.85], [90, 40, 240, 0.3], [440, 120, 200, 0.25]]) { const w = g.createRadialGradient(x + u, v, 0, x + u, v, r); w.addColorStop(0, q.hot); w.addColorStop(1, q.hot + '00'); g.globalAlpha = a; g.save(); g.beginPath(); g.rect(x, 0, 512, 448); g.clip(); g.fillStyle = w; g.fillRect(x, 0, 512, 448); g.restore(); }
    g.globalAlpha = 0.22; g.fillStyle = '#000'; for (const u of [170, 341]) g.fillRect(x + u, 0, 3, 448); g.globalAlpha = 1; // (three sheets of glass to a panel)
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 82, 224, 54, 0, 7); g.fill(); g.fillStyle = q.c; g.beginPath(); g.arc(x + 82, 224, 46, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 82, 224, 35, 0, 7); g.fill();
    g.fillStyle = '#14161a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${q.ref.length > 1 ? 36 : 48}px ${F}`; g.fillText(q.ref, x + 82, 227); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `700 66px ${F}`; g.fillText(q.name, x + 156, 204, 336); g.font = `600 32px ${F}`; g.fillText(q.en, x + 158, 262, 332);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const posterSheet = () => (SHARED.uAds.value ||= posters());
function posters() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1024; const g = c.getContext('2d'), jp = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', en = '"Segoe UI", "Helvetica Neue", sans-serif';
  const A = [['#ff5a6e', '#ffd0a8', '海辺の町へ', 'TIDEMARK', 'NEW ALBUM'], ['#0d6f9e', '#9fe0ef', '夏の水', 'MIZUIRO', 'SPARKLING WATER'], ['#f3b62c', '#fff0b8', '焼きたて', 'KOMUGI', 'BAKERY & COFFEE'], ['#2f9158', '#cdeec0', '週末は山へ', 'TAKAO LINE', '55 MIN FROM TOKYO'],
    ['#5a2c9a', '#f39ad8', '夜を走れ', 'GARAGE 77', 'LIVE EVERY FRIDAY'], ['#e9e2d2', '#c9b79a', '静かな部屋', 'NOKI', 'FURNITURE'], ['#0b1638', '#3f6fd0', '星を拾う', 'ORBITAL', 'IN CINEMAS'], ['#e8622a', '#ffd28a', '熱い一杯', 'MENYA HI', 'RAMEN SINCE 1968']];
  A.forEach(([a, b, t1, t2, t3], i) => {
    const x = (i % 4) * 384, y = Math.floor(i / 4) * 512, dark = i === 5; g.save(); g.beginPath(); g.rect(x, y, 384, 512); g.clip();
    const q = g.createLinearGradient(x, y, x + 120, y + 512); q.addColorStop(0, b); q.addColorStop(1, a); g.fillStyle = q; g.fillRect(x, y, 384, 512);
    g.globalAlpha = 0.9;
    if (i === 0 || i === 1) for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(255,255,255,${0.1 + k * 0.05})`; g.beginPath(); g.moveTo(x, y + 512); for (let u = 0; u <= 384; u += 12) g.lineTo(x + u, y + 250 + k * 34 + Math.sin(u / 46 + k * 1.7 + i) * 16); g.lineTo(x + 384, y + 512); g.fill(); }
    if (i === 2) { for (const [u, v, r] of [[130, 300, 92], [250, 330, 78], [190, 235, 66]]) { const w = g.createRadialGradient(x + u - 20, y + v - 26, 6, x + u, y + v, r); w.addColorStop(0, '#ffe2a0'); w.addColorStop(1, '#a85a18'); g.fillStyle = w; g.beginPath(); g.ellipse(x + u, y + v, r, r * 0.72, 0.2, 0, 7); g.fill(); } }
    if (i === 3) for (let k = 0; k < 4; k++) { g.fillStyle = ['#8cc7a0', '#5aa878', '#2f7d52', '#1b5236'][k]; g.beginPath(); g.moveTo(x, y + 512); for (let u = 0; u <= 384; u += 8) g.lineTo(x + u, y + 210 + k * 58 - Math.abs(Math.sin(u / 95 + k * 1.3)) * 88); g.lineTo(x + 384, y + 512); g.fill(); }
    if (i === 4) for (let k = 0; k < 26; k++) { g.strokeStyle = k % 3 ? 'rgba(255,190,240,0.55)' : 'rgba(120,240,255,0.75)'; g.lineWidth = 3 + (k % 4) * 2; g.beginPath(); g.moveTo(x + 192, y + 300); g.lineTo(x + 192 + Math.cos(k * 0.7) * 420, y + 300 + Math.sin(k * 0.7) * 420); g.stroke(); }
    if (i === 5) { g.fillStyle = '#8a6a48'; g.fillRect(x + 90, y + 290, 200, 22); for (const u of [104, 262]) g.fillRect(x + u, y + 312, 14, 110); g.fillStyle = '#3f5a4c'; g.beginPath(); g.ellipse(x + 190, y + 226, 34, 62, 0, 0, 7); g.fill(); }
    if (i === 6) { for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(255,255,255,${0.3 + (k % 5) * 0.14})`; g.fillRect(x + ((k * 137) % 384), y + ((k * 89) % 380), 2 + (k % 3), 2 + (k % 3)); } g.fillStyle = '#ffd9a0'; g.beginPath(); g.arc(x + 250, y + 230, 62, 0, 7); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.ellipse(x + 250, y + 230, 120, 26, -0.35, 0, 7); g.stroke(); }
    if (i === 7) { g.fillStyle = '#7a1f12'; g.beginPath(); g.ellipse(x + 192, y + 300, 132, 40, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + 62, y + 304); g.quadraticCurveTo(x + 192, y + 480, x + 322, y + 304); g.fill(); g.fillStyle = '#ffcf6a'; g.beginPath(); g.ellipse(x + 192, y + 298, 112, 28, 0, 0, 7); g.fill(); g.fillStyle = '#fff5dc'; g.beginPath(); g.arc(x + 226, y + 292, 22, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = dark ? '#3a322a' : '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `bold 52px ${jp}`; g.fillText(t1, x + 26, y + 84, 330); g.font = `800 44px ${en}`; g.fillText(t2, x + 26, y + 462, 330); g.font = `600 20px ${en}`; g.fillText(t3, x + 28, y + 490, 330); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
