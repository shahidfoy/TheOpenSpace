import * as THREE from 'three';
import { COMMON, vertexPatch, TOON_LIGHT, bind } from './common.js';
import { ROOM_GLSL, SHOP_GLSL, shopUniforms } from './rooms.js';
import { DETAIL_GLSL, detailUniforms } from './detail.js';
import { FLOOR_GLSL, CURTAIN_GLSL } from './curtain.js';

const PICK_GLSL = /* glsl */ `
// a choice the shader and the 3D kit (facadeKit.js pick) must make alike, bay by bay: in whole numbers, which come out
// the same on every GPU and in JavaScript (hh doesn't: a quarter of the bays got the other's shutter or lattice)
float mod289(float x) { return x - 289.0 * floor((x + 0.5) / 289.0); }
float perm(float x) { x = mod289(x); return mod289((34.0 * x + 1.0) * x); }
float pick(float i, float sd, float k) {
  float s = floor(sd * 997.0 + 0.5);
  return perm(perm(perm(i) + s) + k) / 289.0;
}
`;
// ------------------------------------------------------------------ buildings (walls, roofs, rooftop boxes)
export const FACADE = /* glsl */ `
varying vec4 vFac; varying vec2 vFUv; varying vec2 vGnd;
vec3 fEmit = vec3(0.0);
// ---- GLASS YOU CAN SEE THROUGH
// Every window is a pane of real glass over a real room. The room is ray-traced here (interior mapping): the view
// ray enters at the pane and runs on into a box the size of the room behind it (floor, ceiling, side walls, back
// wall) and the furniture standing in it, so walking past you see into it with true depth and parallax. The glass
// mirrors the sky and the city across the street by Fresnel: look straight at it and you see in, at a glancing
// angle it turns to a mirror. All of it is linear light and goes out as emission (the toon sun doesn't shade what
// you see through or in a pane); the sun's glint stays on top (gSpec).

// what a pane mirrors (R: the reflected ray, N: the way the wall looks): the sky with its clouds, the other side of the
// street and a farther row over its roofs. The far side stands at a real distance, so its roofline and its windows slide
// along the glass as you walk, and it has the sun when this wall is in the shade. sd: per building, so neighbours differ
vec3 glassRefl(vec3 R, vec3 N, float sd) {
  float dayK = 1.0 - uNight;
  vec3 sky = mix(uSkyH, uSkyZ, mix(smoothstep(0.02, 0.6, R.y), smoothstep(-0.12, 0.3, R.y), dayK)) * (1.0 + 0.45 * dayK); // (deeper than the sky itself by day: glass takes the blue and leaves the glare)
  // (painted clouds: a firm edge, a lit top and a shaded belly, big enough to cross several panes)
  vec2 cq = R.xz / max(R.y + 0.15, 0.05) * 1.1 + vec2(uTime * 0.004, sd * 7.0);
  float cl = vn(cq) * 0.68 + vn(cq * 2.7 + 3.1) * 0.32, ck = smoothstep(0.03, 0.25, R.y);
  sky = mix(sky, uSkyH * mix(0.92, 1.25, smoothstep(0.64, 0.74, cl)) + 0.04 * dayK, smoothstep(0.6, 0.64, cl) * 0.8 * ck);
  vec2 n = normalize(N.xz + vec2(1e-5, 0.0)), al = vec2(-n.y, n.x);
  float o = max(dot(R.xz, n), 0.04), ey = vPw.y - uGround, ex = dot(vPw.xz, al), ra = dot(R.xz, al);
  // the farther row
  float t2 = 120.0 / o, y2 = ey + R.y * t2, x2 = (ex + ra * t2) / 31.0 + sd * 11.0;
  float h2 = 26.0 + 74.0 * hh(vec2(floor(x2), sd)), e2 = max(fwidth(y2), 0.05);
  vec3 c = mix(sky, mix(uSkyH * 0.74, uSkyZ, 0.22), 1.0 - smoothstep(h2 - e2, h2 + e2, y2));
  // across the street
  float t1 = (24.0 + 8.0 * sd) / o, y1 = ey + R.y * t1, x1 = (ex + ra * t1) / 16.0 + sd * 37.0;
  float bi = floor(x1), h1 = 8.0 + 26.0 * hh(vec2(bi, 3.7)) * hh(vec2(bi, sd * 9.1 + 1.0)), e1 = max(fwidth(y1), 0.05);
  float r = hh(vec2(bi, 5.1)), sunK = smoothstep(-0.2, 0.7, -dot(n, uSunH)) * dayK;
  vec3 pc = r < 0.3 ? vec3(0.86, 0.72, 0.58) : r < 0.55 ? vec3(0.62, 0.66, 0.7) : r < 0.8 ? vec3(0.84, 0.78, 0.68) : vec3(0.55, 0.34, 0.26);
  vec3 b1 = pc * (uSkyH * 0.42 + uSunTint * sunK * 0.75) + vec3(0.004);
  vec2 wq = vec2(x1 * 9.0, y1 / 3.0), wq2 = fwidth(wq);
  float wf = 1.0 - smoothstep(0.2, 0.6, max(wq2.x, wq2.y)), wl = box2(fract(wq), vec2(0.26, 0.34), vec2(0.74, 0.76), wq2 + 0.03);
  float lon = step(0.62, hh(floor(wq) + sd));
  b1 = mix(b1, b1 * 0.5 + uSkyZ * 0.12, mix(0.28, wl, wf) * dayK);
  b1 += mix(0.1, wl * lon, wf) * uNight * mix(vec3(1.0, 0.6, 0.28), vec3(0.6, 0.76, 1.0), step(0.75, hh(floor(wq) + 2.0))) * 0.24;
  b1 += (1.0 - smoothstep(3.0, 4.4, y1)) * uNight * mix(vec3(1.0, 0.5, 0.22), vec3(0.95, 0.35, 0.5), step(0.7, r)) * 0.32; // its shops
  c = mix(c, b1, 1.0 - smoothstep(h1 - e1, h1 + e1, y1));
  vec3 gnd = uSkyH * 0.3 + uAmb * 0.1 + vec3(0.004);
  return mix(c, gnd, 1.0 - smoothstep(-e1, e1, y1));
}
${ROOM_GLSL}
${PICK_GLSL}${SHOP_GLSL}${FLOOR_GLSL}${CURTAIN_GLSL}
// a house's blind bays: never two side by side, nor one over the other
bool blindBay(vec2 id, float sd) {
  float q = id.x + id.y + floor(sd * 997.0 + 0.5);
  return q - 2.0 * floor(q / 2.0 + 0.25) < 0.5 && pick(id.x + id.y * 64.0, sd, 31.0) < 0.45;
}
void facade(inout vec3 alb) {
  // snap the per-building values: interpolation leaves float noise that a hash would turn into speckle
  float st = floor(vFac.x + 0.5), seed = floor(vFac.y * 997.0 + 0.5) / 997.0, H = vFac.z, fl = floor(vFac.w + 0.5);
  vec2 uv = vFUv;
#if FACADE_PART == 0 || FACADE_PART == 1
  // ---- roofs and rooftop boxes
  if (st > 19.5) {
    if (st < 20.5) { // pitched: rows of tiles
      float row = vPw.y / 0.24;
      alb *= 0.9 + 0.12 * hh(vec2(floor(row), floor((vPw.x + vPw.z) / 0.3 + floor(row) * 0.5)));
      alb *= 1.0 - 0.25 * smoothstep(0.75, 0.95, fract(row)) * (1.0 - smoothstep(0.1, 0.5, fwidth(row)));
    } else if (st < 21.5) { // flat: gravel and stains
      alb *= 0.88 + 0.14 * vn(vPw.xz * 2.5) + 0.08 * vn(vPw.xz * 0.15);
      // sheets of membrane lapped every metre and a bit, screed bays between, patches where it was mended
      vec2 rq = vFUv / vec2(1.2, 6.0), rb = vFUv / 6.0;
      float rf = 1.0 - smoothstep(0.15, 0.5, fwidth(rq.x));
      alb *= 1.0 - 0.1 * band(fract(rq.x), 0.5, 0.05, fwidth(rq.x)) * rf;
      alb *= 0.93 + 0.12 * hh(floor(rb) + seed);
      alb *= 1.0 - 0.2 * max(band(fract(rb.x), 0.5, 0.012, fwidth(rb.x)), band(fract(rb.y), 0.5, 0.012, fwidth(rb.y))) * (1.0 - smoothstep(0.1, 0.4, fwidth(rb.x)));
    } else if (st < 22.5) { // AC units: grille stripes
      alb *= 0.9 + 0.1 * step(0.5, fract(vPw.y * 6.0));
    } else if (st > 24.5 && st < 25.5) { // aviation warning light on a tower's crown: red, blinking at night
      float on = step(0.55, fract(uTime * 0.75 + seed * 7.0));
      alb = vec3(0.5, 0.06, 0.05);
      fEmit = vec3(1.0, 0.06, 0.04) * (0.15 + 2.2 * on) * uNight + vec3(0.35, 0.03, 0.02) * (1.0 - uNight) * on;
    } else if (st > 25.5 && st < 26.5) { // a tower crown's louvred screen (it hides the plant on the roof)
      float lv = vPw.y / 0.35;
      alb *= 0.82 + 0.22 * smoothstep(0.35, 0.65, fract(lv)) * (1.0 - smoothstep(0.1, 0.5, fwidth(lv)));
      alb *= 1.0 - 0.3 * band(fract(vFUv.x), 0.5, 0.03, fwidth(vFUv.x)); // mullions every bay
    } else if (st > 26.5 && st < 27.5) { // the stair housing on a flat roof: a coping round its top, a steel door on one side
      vec2 hq = vFUv, hw = max(fwidth(hq), vec2(1e-4));
      alb *= 0.92 + 0.1 * vn(hq * 1.7);
      alb *= 1.0 - 0.35 * band(hq.y, 2.13, 0.06, hw.y);
      alb = mix(alb, min(alb * 1.2 + 0.03, vec3(1.0)), smoothstep(2.16 - hw.y, 2.16 + hw.y, hq.y));
      if (seed > 0.5) {
        alb = mix(alb, vec3(0.6), box2(hq, vec2(-0.53, 0.0), vec2(0.53, 2.02), hw));
        alb = mix(alb, vec3(0.16, 0.2, 0.23), box2(hq, vec2(-0.45, 0.06), vec2(0.45, 1.95), hw));
        alb = mix(alb, vec3(0.6), box2(hq, vec2(0.28, 0.95), vec2(0.36, 1.15), hw));
      }
    } else if (st > 23.5 && st < 24.5) { // zinc mansard: standing seams and a dormer window in every bay
      vec2 c = vec2(fract(vFUv.x), vFUv.y);
      vec2 w = max(fwidth(vec2(vFUv.x, vFUv.y)), vec2(1e-4));
      float sx = vFUv.x * 6.0;
      vec3 z = pow(alb, vec3(1.0 / 2.2));
      z *= 0.94 + 0.1 * band(fract(sx), 0.5, 0.1, fwidth(sx));
      z *= 0.9 + 0.12 * smoothstep(0.0, 1.0, c.y);
      float dorm = box2(c, vec2(0.28, 0.1), vec2(0.72, 0.82), w), gl = box2(c, vec2(0.36, 0.16), vec2(0.64, 0.66), w);
      float cap = box2(c, vec2(0.24, 0.74), vec2(0.76, 0.86), w);
      vec3 stone = vec3(0.9, 0.86, 0.76);
      z = mix(z, stone, max(dorm, cap));
      float id = floor(vFUv.x) + seed * 31.0;
      // the dormer's glass: real glass over an attic room (a chambre de bonne), as the facade windows below (see GLASS).
      // A dormer's window stands upright, so the room and the reflection take the face's level outward direction
      vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
      vec3 Nh = normalize(vec3(N.x, 0.0, N.z) + vec3(1e-5, 0.0, 0.0)), T0 = vec3(-Nh.z, 0.0, Nh.x);
      float sgn = dot(dFdx(vPw), T0) * dFdx(vFUv.x) + dot(dFdy(vPw), T0) * dFdy(vFUv.x) < 0.0 ? -1.0 : 1.0;
      float far = smoothstep(0.22, 0.6, max(w.x, w.y * 0.4));
      vec2 rid = vec2(id, 47.0);
      float on = step(hh(rid * 1.7 + 3.0), mix(0.06, 0.4, uNight)) * (0.45 + 0.55 * hh(rid * 5.3));
      vec3 lampL = pow(hh(rid + 0.31) < 0.6 ? vec3(1.0, 0.8, 0.58) : vec3(0.9, 0.92, 0.96), vec3(2.2));
      vec3 Np = normalize(Nh + T0 * (hh(rid * 1.31) - 0.5) * 0.02);
      vec3 refl = glassRefl(reflect(-V, Np), Nh, seed);
      float F = 0.08 + 0.92 * pow(1.0 - clamp(dot(Np, V), 0.0, 1.0), 5.0);
      vec3 trans = vec3(0.88, 0.93, 0.9);
      vec3 dayIn = (uAmb * 0.2 + uSunTint * 0.05) * (1.0 - uNight);
      vec3 glassRad = (dayIn * 0.16 + lampL * on * 0.3) * trans * (1.0 - F) + refl * F;
      float lod = smoothstep(0.03, 0.14, max(w.x, w.y * 0.4));
      if (gl * (1.0 - far) > 0.002) {
        vec3 rdl = vec3(sgn * dot(-V, T0), -V.y, max(dot(-V, -Nh), 0.03));
        if (abs(rdl.x) < 1e-4) rdl.x = 1e-4;
        if (abs(rdl.y) < 1e-4) rdl.y = 1e-4;
        vec3 RS = vec3(2.6, 2.5, 3.5);
        vec3 ro = vec3(c.x * RS.x, 0.9 + (c.y - 0.16) / 0.5 * 1.3, 0.0);
        vec3 rad = roomRad(ro, rdl, RS, 1.0, rid, on, lampL, false, lod);
        // a net curtain over the lower half, now and then
        rad = mix(rad, pow(vec3(0.86, 0.84, 0.8), vec3(2.2)) * (dayIn * 0.85 + lampL * on * 0.75), 0.6 * step(0.55, hh(rid + 2.0)) * step(c.y, 0.42));
        glassRad = rad * trans * (1.0 - F) + refl * F;
      }
      float bar = gl * max(band(c.x, 0.5, 0.025, w.x), band(c.y, 0.45, 0.02, w.y)); // the casement's centre bar and glazing bar
      float gw = gl * (1.0 - bar);
      z = mix(z * (1.0 - gl), vec3(0.92), bar);
      alb = pow(z, vec3(2.2));
      fEmit = glassRad * gw;
      gSpec = gw * (1.0 - 0.6 * far);
    }
    return;
  }
#endif
#if FACADE_PART != 1
  bool noWin = mod(fl, 2.0) > 0.5, shop = mod(floor(fl / 2.0), 2.0) > 0.5, fesc = mod(floor(fl / 4.0), 2.0) > 0.5;
  // lively: a block in a nightlife district's core (Shibuya round the Scramble): every shop lit, more rooms lit, and
  // the street's light and its signs washing up the lower floors at night
  bool lively = mod(floor(fl / 64.0), 2.0) > 0.5;
  bool tiled = mod(floor(fl / 8.0), 2.0) > 0.5, plinth = mod(floor(fl / 16.0), 2.0) > 0.5, trims = mod(floor(fl / 32.0), 2.0) > 0.5;
  // the building's trim colour: burnt orange, teal, signal red, mustard, charcoal, leaf green
  float tr = hh(vec2(seed * 91.7, 4.3)) * 6.0;
  vec3 trimC = tr < 1.0 ? vec3(0.88, 0.42, 0.2) : tr < 2.0 ? vec3(0.2, 0.5, 0.55) : tr < 3.0 ? vec3(0.74, 0.22, 0.18)
             : tr < 4.0 ? vec3(0.93, 0.7, 0.24) : tr < 5.0 ? vec3(0.28, 0.28, 0.31) : vec3(0.36, 0.55, 0.38);
  float v = uv.y;
  vec3 wall = pow(alb, vec3(1.0 / 2.2)); // vertex colours are linear; patterns are worked in display colour
  // per style: storey height, the window box in a bay x storey cell, frame colour
  float fh = 3.3; vec2 a = vec2(0.3, 0.25), b = vec2(0.7, 0.85); vec3 frame = vec3(0.92); float fw = 0.05;
  if (st < 0.5)      { fh = 3.8; a = vec2(0.03, 0.03); b = vec2(0.97, 0.86); frame = wall * 0.8; fw = 0.02; }
  else if (st < 1.5) { fh = 3.6; a = vec2(-0.1, 0.34); b = vec2(1.1, 0.86); frame = wall * 0.82; fw = 0.025; }
  else if (st < 2.5) { fh = 3.0; a = vec2(0.08, 0.06); b = vec2(0.92, 0.8); frame = vec3(0.75, 0.77, 0.8); }
  else if (st < 3.5) { fh = 3.2; a = vec2(0.22, 0.3); b = vec2(0.78, 0.84); }
  else if (st < 4.5) { fh = 2.9; a = vec2(0.27, 0.32); b = vec2(0.73, 0.8); }
  else if (st < 5.5) { fh = 5.5; a = vec2(0.08, 0.72); b = vec2(0.92, 0.9); frame = wall * 0.8; }
  else if (st < 6.5) { fh = 3.5; a = vec2(0.3, 0.2); b = vec2(0.7, 0.86); frame = vec3(0.97, 0.95, 0.9); }
  else if (st < 7.5) { fh = 3.2; a = vec2(0.28, 0.08); b = vec2(0.72, 0.9); frame = min(wall * 1.1 + 0.03, vec3(1.0)); fw = 0.07; }
  else               { fh = 7.5; a = vec2(0.37, 0.2); b = vec2(0.63, 0.84); frame = min(wall * 1.12 + 0.03, vec3(1.0)); fw = 0.045; }
  bool church = st > 7.5;
  bool haus = st > 6.5 && st < 7.5;
  // pale walls get aluminium sashes, not white ones (white on cream vanishes and leaves bare black holes)
  bool homey = st > 1.5 && st < 4.5;
  if (homey && dot(wall, vec3(0.33)) > 0.62) frame = vec3(0.56, 0.6, 0.66);
  if (trims && homey && hh(vec2(seed, 8.8)) < 0.45) { frame = mix(trimC, wall, 0.25); fw = 0.06; }
  float G = haus ? 4.8 : shop ? 4.3 : fh;          // ground floor height (Haussmann: shop + entresol)
  // on a slope: lg is the street's level here above the building's base, lgm the highest it gets along the building.
  // The ground floor (shopfront, door, shutters) stands on the street here (vg: height above it); the storeys above
  // are counted from the top of the slope, so they stay level, and downhill a band of wall fills the difference
  float lg = clamp(vGnd.x, 0.0, 12.0), lgm = clamp(vGnd.y, 0.0, 12.0), vg = v - lg, vL = v - lgm;
  float s = vL < G ? 0.0 : floor((vL - G) / fh) + 1.0;
  float y0 = s < 0.5 ? 0.0 : G + (s - 1.0) * fh, yh = s < 0.5 ? G : fh;
  vec2 c = vec2(fract(uv.x), s < 0.5 ? vg / G : (vL - y0) / yh);
  // downhill, between the ground floor and the level storeys: more storeys, counted down from the level ones (a
  // row cut by the ground floor stays blank wall)
  bool rowCut = false;
  if (vg >= G && vL < G) { float k = floor((vL - G) / fh); y0 = G + k * fh; yh = fh; c.y = (vL - y0) / fh; s = 100.0 - k; rowCut = y0 + lgm < lg + G - 0.05; }
  bool glassy = st < 1.5 && !noWin && vg >= G;
#if FACADE_PART == 2
  if (!glassy) discard;
#elif FACADE_PART == 3
  if (!shop || vg >= G) discard;
#elif FACADE_PART == 4
  if (glassy || shop && vg < G) discard;
#endif
#if FACADE_PART == 0 || FACADE_PART == 2
  // an office block's glass and cladding above the street: curtain.js
  if (glassy) {
    vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw), T0 = normalize(vec3(-N.z, 0.0, N.x) + vec3(1e-5, 0.0, 0.0));
    float sgn = dot(dFdx(vPw), T0) * dFdx(uv.x) + dot(dFdy(vPw), T0) * dFdy(uv.x) < 0.0 ? -1.0 : 1.0;
    vec3 rdl = vec3(sgn * dot(-V, T0), -V.y, max(dot(-V, -N), 0.03));
    if (abs(rdl.x) < 1e-4) rdl.x = 1e-4;
    if (abs(rdl.y) < 1e-4) rdl.y = 1e-4;
    alb = pow(max(curtain(vec2(uv.x, vL - G), fwidth(uv.x), fwidth(v), st, seed, H - lgm - G, vg, wall, V, N, sgn, rdl, shop ? vShop.xy : vec2(0.0), lively, mod(floor(fl / 128.0), 2.0) > 0.5, tiled), 0.0), vec3(2.2));
    return;
  }
#endif
#if FACADE_PART != 2
#if FACADE_PART == 0
  bool shopG = shop && s < 0.5;
#elif FACADE_PART == 3
  const bool shopG = true; s = 0.0;
#else
  const bool shopG = false;
#endif
  vec2 id = vec2(floor(uv.x), s);
  vec2 w = max(vec2(fwidth(uv.x), fwidth(v) / yh), vec2(1e-4)) * 0.9; // (yh jumps between storeys: outside the fwidth, or a dotted line runs along the join)
  float far = smoothstep(0.22, 0.6, shopG ? max(w.x * 0.45, w.y) : max(w.x, w.y)); // too small to draw: average them out (a shopfront is bigger: later)
  float r = hh(id + seed * 57.3);
  // the wall itself: soft grime, contact darkening at the foot, brick courses on masonry, ribs on sheds
  wall *= 0.95 + 0.08 * vn(vec2(uv.x * 3.0, v * 0.3) + seed * 9.0);
  wall *= mix(0.82, 1.0, smoothstep(0.0, 1.0, vg));
  if (church) { // coursed stone, and a moulding round the building at each stage
    vec2 bl = vec2(uv.x * 4.5 + 0.5 * mod(floor(v / 0.45), 2.0), v / 0.45), bw2 = fwidth(bl);
    float bf = 1.0 - smoothstep(0.15, 0.5, max(bw2.x, bw2.y));
    wall *= 1.0 + bf * 0.08 * (hh(floor(bl) + seed) - 0.5);
    wall *= 1.0 - 0.2 * bf * max(band(fract(bl.y), 0.0, 0.05, bw2.y), band(fract(bl.x), 0.0, 0.03, bw2.x));
    wall = mix(wall, min(wall * 1.12 + 0.03, vec3(1.0)), band(c.y, 0.96, 0.045, w.y));
    wall *= 1.0 - 0.25 * band(c.y, 0.93, 0.02, w.y);
  }
  if (st > 5.5 && st < 6.5) {
    vec2 bk = vec2(uv.x * 12.0 + mod(floor(v / 0.077), 2.0) * 0.5, v / 0.077);
    float m = max(smoothstep(0.9, 0.97, fract(bk.x)), smoothstep(0.82, 0.95, fract(bk.y)));
    float bf = 1.0 - smoothstep(0.08, 0.3, max(fwidth(bk.x), fwidth(bk.y))), bh = hh(floor(bk) + seed * 5.0);
    // (no two bricks fired alike: most a shade apart, one in nine burnt dark)
    wall *= 1.0 + bf * (0.2 * (bh - 0.5) - 0.24 * step(0.89, bh));
    wall *= mix(vec3(1.0), vec3(1.05, 0.97, 0.92), bf * step(0.5, fract(bh * 7.0)));
    wall = mix(wall, wall * 1.18 + 0.04, m * bf);
  }
  if (st > 4.5 && st < 5.5) wall *= 0.95 + 0.05 * sin(uv.x * 190.0);
  // small tile cladding (the East Asian mid-rise): ~0.3 x 0.15 m tiles, each a touch lighter or darker, pale grout
  if (tiled) {
    vec2 tq = vec2(uv.x * 9.0 + mod(floor(v / 0.15), 2.0) * 0.5, v / 0.15);
    vec2 tw2 = fwidth(tq);
    float tfade = 1.0 - smoothstep(0.12, 0.45, max(tw2.x, tw2.y));
    float grout = max(1.0 - smoothstep(0.0, 0.06 + tw2.x, min(fract(tq.x), 1.0 - fract(tq.x))), 1.0 - smoothstep(0.0, 0.08 + tw2.y, min(fract(tq.y), 1.0 - fract(tq.y))));
    wall *= 1.0 + tfade * (0.09 * (hh(floor(tq) + seed * 3.0) - 0.5));
    wall = mix(wall, min(wall * 1.15 + 0.05, vec3(1.0)), grout * tfade * 0.7);
  }
  // storey lines on offices and apartments (slab edges)
  if ((st > 0.5 && st < 2.5) && s > 0.5) wall *= 1.0 - 0.12 * band(c.y, 0.0, 0.07, w.y);
  // Haussmann: rusticated (grooved) stone at the base, a cornice over every storey, heavier at the first and second
  float topS = floor((H - lgm - G) / fh + 0.001);
  if (haus) {
    if (s < 0.5) { // (big dressed blocks, 0.55 m high and half a bay long, each course set half a block on)
      vec2 bl = vec2(uv.x * 2.0 + 0.25 + 0.5 * mod(floor(v / 0.55), 2.0), v / 0.55), bw2 = fwidth(bl);
      wall *= 0.97 + 0.05 * hh(floor(bl) + seed);
      wall *= 1.0 - 0.28 * max(band(fract(bl.y), 0.0, 0.07, bw2.y), 0.6 * band(fract(bl.x), 0.0, 0.022, bw2.x) * (1.0 - smoothstep(0.02, 0.1, bw2.x)));
    }
    else {
      float heavy = (s < 1.5 || s > 1.5 && s < 2.5) ? 1.0 : 0.0;
      wall = mix(wall, min(wall * 1.12 + 0.04, vec3(1.0)), band(c.y, 0.97, 0.06 + 0.06 * heavy, w.y));
      wall *= 1.0 - (0.22 + 0.15 * heavy) * band(c.y, 0.91, 0.05, w.y); // the cornice's shadow
      // smooth ashlar between: fine joints, each stone a breath lighter or darker
      vec2 ab = vec2(uv.x * 2.6 + 0.5 * mod(floor(v / 0.42), 2.0), v / 0.42), aw = fwidth(ab);
      float af = 1.0 - smoothstep(0.08, 0.35, max(aw.x, aw.y));
      wall *= 1.0 + af * (0.07 * (hh(floor(ab) + seed) - 0.5) - 0.12 * max(band(fract(ab.y), 0.0, 0.05, aw.y), band(fract(ab.x), 0.0, 0.03, aw.x)));
    }
  }
  // a dark stone or tile plinth on the ground floor (polished granite, brown tile), with its own joints
  if (plinth && s < 0.5 && vg > 0.0) {
    vec3 pc = mix(vec3(0.3, 0.27, 0.26), vec3(0.42, 0.33, 0.27), step(0.5, hh(vec2(seed, 2.2))));
    vec2 pq = vec2(uv.x * 3.0, v / 0.6);
    pc *= 1.0 - 0.25 * max(band(fract(pq.x), 0.0, 0.03, fwidth(pq.x)), band(fract(pq.y), 0.0, 0.04, fwidth(pq.y))) * (1.0 - far);
    wall = pc * (0.95 + 0.1 * hh(floor(pq) + seed));
  }
  // coloured trims: a band over the ground floor, one under the parapet, and painted window surrounds
  if (trims) {
    float bnd = max(band(vL, G + 0.18, 0.36, fwidth(v)), band(v, H - 0.45, 0.5, fwidth(v)));
    wall = mix(wall, mix(trimC, wall, 0.2), bnd);
  }
  // what the years do to render, stone and concrete: broad brush-like patches, rain running from the ends of the sills,
  // splashed dirt along the foot. Glazed tile and sheet metal wash clean
  bool metal = (st > 4.5 && st < 5.5) || (st < 1.5 && noWin), glazed = tiled || metal;
  if (!glazed) {
    float bl = vn(vec2(uv.x * 2.4, v * 0.8) + seed * 40.0);
    wall *= 0.975 + 0.04 * smoothstep(0.25, 0.75, bl);
    if (s > 0.5 && !noWin && a.x > 0.0) {
      float dn = (a.y - fw * 2.4 - c.y) * yh, ends = max(band(c.x, a.x - fw, 0.05, 0.02), band(c.x, b.x + fw, 0.05, 0.02));
      wall *= 1.0 - 0.16 * ends * step(0.0, dn) * exp(-max(dn, 0.0) * 1.6) * (1.0 - far);
    }
    wall = mix(wall, wall * vec3(0.8, 0.78, 0.74), (1.0 - smoothstep(0.1, 0.55, vg + 0.3 * vn(vec2(uv.x * 7.0, seed * 9.0)))) * 0.7 * (1.0 - far));
  }
  bool top = v > H - 0.05;
  // the front door: the wall and the bay the map worker chose, facing the street (its bay from 1 in the flags); a long
  // block of flats has more, every ninth bay
  // a part that starts some way up (osmWorker.js, not in Asia: 1000 + its height in quarter metres, in the door's place): no
  // door, and no row of windows that what it stands on, or a shopfront under it, would cut across
  float up = floor(fl / 256.0 + 0.001) - 1000.0; bool raised = up > -0.5;
  if (raised && (s < 0.5 ? lg + a.y * G : y0 + a.y * yh + lgm) < H - up * 0.25 - 0.45) rowCut = true;
  float dbay = raised ? -1.0 : floor(fl / 256.0) - 1.0, doff = abs(floor(uv.x) - dbay);
  bool house = st > 3.5 && st < 4.5;
  bool door = s < 0.5 && dbay > -0.5 && H - lg > 2.9 && (doff < 0.5 || (!house && mod(doff + 0.5, 9.0) < 1.0));
  bool fits = !noWin && !top && !rowCut && !door && (s < 0.5 ? lg + G : y0 + yh + lgm) <= H + 0.05 && vg > 0.0;
  bool blind = house && fits && blindBay(id, seed), can = fits && !blind;
  float win = can ? box2(c, a, b, w) : 0.0;
  float arch = 1.0, archF = 1.0; // (a church's windows come to a point)
  if (church) {
    float ax = abs(c.x - 0.5), wy = w.y + 0.004;
    arch = 1.0 - smoothstep(-wy, wy, c.y - b.y + 0.22 * pow(min(ax / 0.13, 1.0), 1.7));
    archF = 1.0 - smoothstep(-wy, wy, c.y - b.y - 0.025 + 0.22 * pow(min(ax / 0.175, 1.0), 1.7));
    win *= arch;
  }
  // ---- the view into the wall (for the glass, and for how deep a shopfront is set)
  vec3 V = normalize(cameraPosition - vPw), N = normalize(vNw);
  vec3 T0 = normalize(vec3(-N.z, 0.0, N.x) + vec3(1e-5, 0.0, 0.0)); // along the wall
  // (which way u counts along this wall: a map wall's bays can run either way round)
  float sgn = dot(dFdx(vPw), T0) * dFdx(uv.x) + dot(dFdy(vPw), T0) * dFdy(uv.x) < 0.0 ? -1.0 : 1.0;
  float bwm = st < 0.5 ? 1.5 : st < 1.5 ? 1.8 : st < 2.5 ? 3.0 : st < 3.5 ? 2.6 : st < 4.5 ? 3.0 : st < 5.5 ? 6.0 : st < 6.5 ? 2.8 : 2.6;
  vec3 rdl = vec3(sgn * dot(-V, T0), -V.y, max(dot(-V, -N), 0.03));
  if (abs(rdl.x) < 1e-4) rdl.x = 1e-4;
  if (abs(rdl.y) < 1e-4) rdl.y = 1e-4;
  // shopfront: wide glass and a fascia above it (the real shop's sign is mounted there). Which shop it is: rooms.js
  float fascia = 0.0, isShut = 0.0, mpp = max(fwidth(uv.x) * bwm, fwidth(v));
  Unit SU; vec2 sq = vec2(0.0), sf = max(vec2(fwidth(uv.x) * bwm, fwidth(v)), vec2(1e-3)); vec3 front = vec3(0.0); float frontM = 0.0;
  float GH = 0.72 * G; // (how high its glass goes)
  bool koshi = false; // an izakaya's timber lattice
  if (shopG) {
    // (SU.front: nothing 3D from facadeKit.js stands on this wall, so it is drawn here, frame and all)
    SU = shopUnit(seed, bwm);
    koshi = abs(SU.set - 1.0) < 0.5 && SU.art < 0.4;
    float room = step(1.5, vShop.y * bwm); // (a sliver of wall is just wall)
    // (from here on x runs from left to right as you stand before it, whichever way the bays count, or half the names
    // in town read backwards)
    if (sgn > 0.0) SU.x = SU.w - SU.x;
    vec3 rdS = vec3(-sgn * rdl.x, rdl.yz);
    sq = vec2(SU.x - SU.w * 0.5, vg);
    isShut = step(SU.shut, uShut) * room;
    fascia = box2(vec2(SU.x, c.y), vec2(-1.0, 0.76), vec2(SU.w + 1.0, 0.98), vec2(sf.x, w.y)) * room;
    if (!SU.front) win = box2(c, vec2(0.05, 0.03), vec2(0.95, 0.72), w) * room;
    else {
      // a front set 0.26 m back into the wall: walk past and its cheeks, its sill and the underside of the beam slide by
      vec3 o = ownerC(SU.own);
      vec3 paint = koshi ? vec3(0.27, 0.18, 0.12) : haus ? o * 0.9 : SU.art < 0.3 ? vec3(0.16, 0.15, 0.18) : SU.art < 0.6 ? vec3(0.72, 0.74, 0.76) : SU.art < 0.8 ? vec3(0.42, 0.28, 0.18) : o * 0.85;
      float hw = SU.w * 0.5 - 0.2;
      win = box2(sq, vec2(-hw, 0.0), vec2(hw, GH), sf) * room;
      vec2 q = sq + rdS.xy * (0.26 / rdS.z);
      if (abs(q.x) > hw) { front = paint * 0.62; frontM = 1.0; }
      else if (q.y > GH) { front = paint * 0.42; frontM = 1.0; }
      else if (q.y < 0.05) { front = vec3(0.5, 0.49, 0.47); frontM = 1.0; }
      else {
        // the joinery at the back of it: a dado, the panes' bars, a transom, a door with its handle
        float dw = min(1.0, hw * 0.8), dx = (SU.art * 5.0 - floor(SU.art * 5.0) < 0.5 ? -1.0 : 1.0) * max(0.0, hw - dw * 0.5 - (SU.w > 4.4 ? 0.9 : 0.1));
        float np = max(1.0, floor(hw * 2.0 / 1.5 + 0.5)), pu = (q.x + hw) / (2.0 * hw) * np;
        float door = box2(q, vec2(dx - dw * 0.5, 0.0), vec2(dx + dw * 0.5, 2.36), sf);
        float mpw = 2.0 * hw / np, bars = 1.0 - box2(vec2(fract(pu) * mpw, q.y), vec2(0.035), vec2(mpw - 0.035, GH - 0.06), sf);
        float dado = 1.0 - smoothstep(0.42 - sf.y, 0.42 + sf.y, q.y);
        float m = max(bars, max(dado, band(q.y, 2.4, 0.07, sf.y)));
        vec3 jc = paint * mix(1.0, 0.86, dado * box2(vec2(fract(pu) * mpw, q.y), vec2(0.14, 0.12), vec2(mpw - 0.14, 0.34), sf));
        float dl = box2(q, vec2(dx - dw * 0.5 + 0.09, 0.32), vec2(dx + dw * 0.5 - 0.09, 2.26), sf);
        m = mix(m, 1.0 - dl, door);
        jc = mix(jc, paint * 1.12 + 0.02, door);
        jc = mix(jc, paint * 0.45, door * (1.0 - box2(q, vec2(dx - dw * 0.5 + 0.02, 0.0), vec2(dx + dw * 0.5 - 0.02, 2.34), sf)));
        float hx = dx + (dx > 0.0 ? -1.0 : 1.0) * (dw * 0.5 - 0.15);
        float hnd = box2(q, vec2(hx - 0.018, 0.85), vec2(hx + 0.018, 1.45), sf);
        jc = mix(jc, vec3(0.88, 0.84, 0.72), hnd); m = max(m, hnd);
        // stuck on the glass: the shop's mark by the door, a card with the hours
        float px = dx + (dx > 0.0 ? -1.0 : 1.0) * (dw * 0.5 + 0.34); vec2 mk = (q - vec2(px, 1.52)) / 0.28 + 0.5;
        float dc = 1.0 - smoothstep(0.19 - mpp, 0.19 + mpp, length(q - vec2(px, 1.52)));
        if (dc > 0.0) {
          vec2 K = vec2(0.14, 0.8) / 0.28;
          jc = mix(jc, mix(o, pale(SU.own) ? vec3(0.1, 0.085, 0.13) : vec3(0.94, 0.91, 0.84), signAt(SU.code, SU.set, SU.var, vec2(0.0156, 0.09) + clamp(mk, 0.0, 1.0) * vec2(0.14, 0.8), dFdx(sq) * K, dFdy(sq) * K).y), dc);
          m = max(m, dc);
        }
        float card = box2(q, vec2(dx - 0.11, 1.62), vec2(dx + 0.11, 1.9), sf);
        jc = mix(jc, mix(vec3(0.95, 0.93, 0.87), vec3(0.15, 0.13, 0.18), 0.8 * band(fract(q.y * 18.0), 0.5, 0.4, sf.y * 18.0) * step(abs(q.x - dx), 0.08)), card); m = max(m, card);
        front = jc * mix(1.0, 0.62, smoothstep(GH - 0.7, GH - 0.1, q.y)); frontM = m; // (the beam's shade on the head of it)
      }
      frontM *= 1.0 - isShut;
    }
  }
  float frm = can && !shopG ? clamp(box2(c, a - fw, b + fw, w) * archF - win, 0.0, 1.0) : 0.0;
  // ---- the glass (see GLASS above): the room behind each pane, ray-traced, and what the pane mirrors
  float dayK = 1.0 - uNight;
  bool towerG = st < 0.5, office = !shopG && (st < 1.5 || (st > 4.5 && st < 5.5));
  float kind = shopG ? 2.0 : office ? 0.0 : 1.0;
  // the room: an office floor spans several bays (open plan), a shop two, a home's room one; its ceiling just over
  // the window head (a curtain wall's flush with it)
  float nbays = shopG ? 2.0 : st < 0.5 ? 4.0 : st < 1.5 ? 3.0 : 1.0;
  vec3 RS = vec3(nbays * bwm, shopG ? 0.72 * yh + 0.25 : towerG ? b.y * yh + 0.02 : min(yh - 0.08, b.y * yh + 0.3),
    shopG ? 6.5 : towerG ? 9.0 : st < 1.5 ? 7.0 : st > 4.5 && st < 5.5 ? 12.0 : haus ? 5.0 : 4.2);
  vec2 rid = vec2(floor(uv.x / nbays), s) + vec2(seed * 71.3, seed * 13.7);
  // its lights: shops lit all day, most offices by day too, homes mostly after dark (a lively district's more)
  float on = step(hh(rid * 1.7 + 3.0), mix(shopG ? 0.9 : office ? 0.7 : 0.08, shopG ? (lively ? 1.01 : 0.95) : lively ? 0.55 : st < 1.5 ? 0.3 : 0.22, uNight));
  on *= 0.45 + 0.55 * hh(rid * 5.3 + seed); // dim table lamps to bright ceiling lights
  // rooms at night: warm lamps, cool white LED, and now and then a coloured gaming / neon glow; offices strip-lit
  float lr = hh(rid + 0.31);
  vec3 lampC = lr < 0.5 ? vec3(1.0, 0.8, 0.58) : lr < 0.96 ? mix(vec3(0.82, 0.88, 0.96), vec3(1.0, 0.92, 0.8), hh(rid + 4.2)) : mix(accent(lr * 7.0), vec3(1.0), 0.45);
  if (office) lampC = mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.93, 0.82), step(0.65, lr));
  // (a shop's lamps are in its picture. After dark some have gone home with the shutter still up: a night light left on)
  if (shopG) {
    lampC = vec3(0.93, 0.86, 0.78);
    // (by its trade as well as its place, or both sides of a corner went dark together; those who live off the evening stay)
    bool eve = SU.set < 1.5 || abs(SU.set - 4.0) < 0.5 || abs(SU.set - 7.0) < 0.5;
    on = mix(1.0, step((eve ? 0.0 : lively ? 0.04 : 0.1) + 0.3 * smoothstep(0.35, 0.65, uShut), pick(SU.k + floor(vShop.y + 0.5) * 7.0 + SU.set * 23.0, seed, 41.0)) * 0.9 + 0.1, uNight);
  }
  vec3 lampL = pow(lampC, vec3(2.2));
  if (lively && !shopG) lampL = mix(lampL, vec3(0.8, 0.9, 1.0), 0.65 * step(0.3, hh(rid * 0.7 + seed)));
  // what the glass mirrors, each pane a hair off true (a tower's sheet breaks up a little at the joints), by Fresnel:
  // clear glass in homes, a light tint on offices, coated glass on the towers
  vec3 Np = normalize(N + T0 * (hh(id * 1.31 + seed) - 0.5) * (towerG ? 0.035 : 0.015) + vec3(0.0, (hh(id * 2.17 + seed) - 0.5) * 0.025, 0.0));
  vec3 refl = glassRefl(reflect(-V, Np), N, seed);
  // (F0: a double-glazed unit reflects from all four of its faces, ~10-15% even head-on; coated tower glass more)
  float F0 = towerG ? 0.2 : st < 1.5 ? 0.14 : shopG ? 0.09 : 0.1;
  float F = F0 + (1.0 - F0) * pow(1.0 - clamp(dot(Np, V), 0.0, 1.0), 5.0);
  vec3 trans = towerG ? vec3(0.46, 0.56, 0.6) : st < 1.5 ? vec3(0.62, 0.7, 0.71) : vec3(0.86, 0.92, 0.9);
  // (too small to trace: the room's average, daylight into it or its lights)
  vec3 dayIn = (uAmb * 0.2 + uSunTint * 0.05) * dayK;
  vec3 farIn = dayIn * (shopG ? 0.3 : 0.16) + lampL * on * (shopG ? 0.7 : 0.3);
  vec3 farGlass = farIn * trans * (1.0 - F) + refl * F;
  vec3 glassRad = farGlass;
  float lod = smoothstep(0.03, 0.14, max(w.x, w.y));
  float slatK = 1.0 - smoothstep(0.25, 0.6, w.y * yh / 0.055); // a blind's slats, while they're bigger than a pixel
  if (win * (1.0 - far) > 0.002) {
    vec3 ro = vec3(clamp(fract(uv.x / nbays) * RS.x, 0.01, RS.x - 0.01), clamp(c.y * yh, 0.01, RS.y - 0.01), 0.0);
    vec3 rad;
    if (shopG) {
      // (by day you look from the sun into a dimmer room; at night the room is what lights the street)
      float sx = min(1.0, 6.0 / SU.w);
      vec3 rS = vec3(-sgn * rdl.x * sx, rdl.yz);
      vec4 rm = shopRad(SU.set, sq * vec2(sx, 3.35 / (GH + 0.25)) + rS.xy * (SU.front ? 0.26 / rS.z : 0.0), rS, mpp, smoothstep(0.012, 0.06, mpp), SU.west);
      rad = rm.rgb * (on * mix(0.62, 0.88, uNight) + dayIn * 0.9) + rm.rgb * rm.w * on * mix(0.5, 0.4, uNight);
      // (a white tube or a game's screen may glow, not burn: past the point where the bloom begins it hardly climbs)
      float pk = max(rad.r, max(rad.g, rad.b));
      rad *= mix(1.0, (min(pk, 0.42) + 0.22 * max(pk - 0.42, 0.0)) / max(pk, 1e-3), uNight);
    } else rad = roomRad(ro, rdl, RS, kind, rid, on, lampL, lively, lod);
    // what hangs just behind a home's glass: curtains drawn to the sides (with their folds), a blind part-way down
    // (light and the room between the slats), net curtains behind French windows. Lit by the day and, from behind,
    // by the room's lamps
    if (kind > 0.5 && kind < 1.5) {
      vec2 pc = ro.xy + rdl.xy * (0.12 / rdl.z);
      vec2 q = (vec2(pc.x / bwm, pc.y / yh) - a) / max(b - a, vec2(1e-3));
      float rc = hh(id * 2.7 + seed * 5.1);
      vec3 cc = rc < 0.25 ? vec3(0.95, 0.9, 0.8) : rc < 0.45 ? vec3(0.96, 0.72, 0.74) : rc < 0.6 ? vec3(0.66, 0.86, 0.8) : rc < 0.75 ? vec3(0.7, 0.78, 0.94) : vec3(0.9, 0.88, 0.86);
      vec3 back = dayIn * 0.85 + lampL * on * 0.75 + vec3(0.01, 0.011, 0.016) * uNight;
      float cur = 0.0;
      if (haus) { cc = vec3(0.86, 0.84, 0.8); cur = 0.6 * step(0.55, r) * step(q.y, 0.7); }
      else if (rc < 0.55) {
        float op = 0.18 + 0.2 * hh(id + 9.1);
        cur = step(q.x, op) + step(1.0 - op * (0.6 + 0.8 * hh(id + 3.3)), q.x);
        cc *= 0.84 + 0.16 * sin(pc.x * 38.0 + rc * 20.0) * (1.0 - lod);
      } else if (rc < 0.8) cur = step(1.0 - (0.25 + 0.5 * hh(id + 4.7)), q.y) * mix(0.62, step(0.38, fract(pc.y / 0.055)), slatK);
      rad = mix(rad, pow(cc, vec3(2.2)) * back, clamp(cur, 0.0, 1.0));
    }
    glassRad = rad * trans * (1.0 - F) + refl * F;
    // the pane itself: a little dust and the odd smudge catch the light, so it reads as a surface
    glassRad += (refl * 0.5 + dayIn * 0.5) * 0.06 * (0.4 + vn(vPw.xy * 2.3 + vPw.zy * 1.7) + 0.6 * smoothstep(0.65, 0.9, vn(vPw.xz * 0.9 + vPw.y * 1.3)));
  }
  // the anime glint: two parallel diagonal highlight streaks across the pane (homes only, and faint: on a glass
  // tower a streak on every pane reads as rain running down the glass)
  glassRad *= shopG ? 1.0 : 1.0 - 0.42 * (1.0 - far) * (1.0 - smoothstep(0.06, 0.16, (b.y - c.y) * yh)); // (set back in the wall: the head's shade lies along its top)
  float dg = c.x * 0.9 + c.y * 0.55 + hh(id + seed) * 0.6;
  float glint = max(band(fract(dg), 0.42, 0.13, 0.02), 0.6 * band(fract(dg), 0.6, 0.05, 0.02));
  glassRad += (refl + 0.2) * glint * 0.12 * dayK * step(0.6, hh(id * 1.3 + seed)) * step(1.5, st);
  // lived-in windows (apartments, small blocks, houses, brick): a lighter sill under the pane; now and then an AC
  // unit hung beside the window
  if ((homey || (st > 5.5 && st < 6.5)) && can && s > 0.5) {
    float sill = box2(c, vec2(a.x - fw * 1.6, a.y - fw * 2.2), vec2(b.x + fw * 1.6, a.y - fw * 0.6), w);
    wall = mix(wall, min(wall * 1.12 + 0.05, vec3(1.0)), sill);
    wall *= 1.0 - 0.3 * box2(c, vec2(a.x - fw * 1.4, a.y - fw * 3.4), vec2(b.x + fw * 1.4, a.y - fw * 2.2), w); // its shadow
    if (uUk < 0.5 && hh(id * 4.1 + seed) > 0.78 && b.x < 0.8) { // an outdoor AC unit with its round fan grille
      vec2 ac = vec2((c.x - (b.x + 0.04)) / 0.17, (c.y - a.y) / 0.24);
      float body = box2(ac, vec2(0.0), vec2(1.0), w / vec2(0.17, 0.24));
      float fan = band(length((ac - vec2(0.42, 0.5)) * vec2(1.0, 0.7)), 0.0, 0.62, 0.06);
      vec3 acc = vec3(0.86, 0.87, 0.85) * (1.0 - 0.35 * fan * (0.6 + 0.4 * step(0.5, fract(length(ac - vec2(0.42, 0.5)) * 9.0))));
      wall = mix(wall, acc, body);
      wall *= 1.0 - 0.3 * box2(ac, vec2(0.0, -0.18), vec2(1.0, 0.0), vec2(0.04)); // its shadow
    }
  }
  // apartments: a balcony rail across the lower part of each window
  float railM = 0.0;
  if (st > 1.5 && st < 2.5 && can && !shopG) { float rail = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.34), w); railM = rail * 0.9; frm *= 1.0 - rail; }
  // Haussmann: wrought-iron balconies (a continuous one on the second and top storeys, a balconette at every other
  // window)
  float iron = 0.0;
  if (haus && can && s > 0.5) {
    bool cont = (s > 1.5 && s < 2.5) || abs(s - topS) < 0.5;
    vec2 ra = cont ? vec2(-0.1, 0.0) : vec2(a.x - 0.06, a.y), rb = cont ? vec2(1.1, 0.3) : vec2(b.x + 0.06, 0.32);
    float rail = box2(c, ra, rb, w);
    float bars = max(band(fract(uv.x * 9.0), 0.5, 0.22, fwidth(uv.x * 9.0)), max(band(c.y, rb.y - 0.015, 0.03, w.y), band(c.y, ra.y + 0.03, 0.025, w.y)));
    float scroll = band(length(vec2(fract(uv.x * 4.5) - 0.5, (c.y - 0.16) * 2.2)), 0.22, 0.05, 0.02); // ironwork curls
    iron = rail * clamp(max(bars, scroll), 0.0, 1.0);
    if (cont) wall = mix(wall, wall * 0.7, box2(c, vec2(-0.1, -0.04), vec2(1.1, 0.0), w)); // the balcony slab's shadow line
  }
  // New York walk-ups: black iron fire escapes over two bays, a landing at every storey and ladders between them
  if (fesc && s > 0.5 && y0 + yh <= H - lgm + 0.05) {
    float bx = mod(floor(uv.x) + floor(seed * 5.0), 5.0);
    if (bx > 0.5 && bx < 2.5) {
      float x2 = (bx - 1.0 + c.x) * 0.5;
      float land = box2(c, vec2(-0.1, 0.0), vec2(1.1, 0.05), w);
      float rails = box2(c, vec2(-0.1, 0.05), vec2(1.1, 0.33), w) * max(band(fract(uv.x * 10.0), 0.5, 0.18, fwidth(uv.x * 10.0)), band(c.y, 0.32, 0.025, w.y));
      float dir = mod(s, 2.0) > 0.5 ? x2 : 1.0 - x2;
      float lad = band(c.y, mix(0.05, 1.0, dir), 0.06, w.y) * step(0.12, x2) * step(x2, 0.88);
      iron = max(iron, clamp(land + rails * 0.85 + lad, 0.0, 1.0));
      wall *= 1.0 - 0.25 * box2(c, vec2(-0.1, -0.08), vec2(1.1, 0.0), w);
    }
  }
  vec3 detail = mix(wall, frame, frm);
  // the glass itself takes no paint: what you see in it is light (glassRad), added below; gw is how much of this
  // pixel is still open glass once bars, rails, shutters and ironwork are drawn over it
  float gw = win;
  detail *= 1.0 - win;
  if (blind) { // not left bare: a small frosted window (a bathroom's), a vent, or a panel set into the wall
    vec2 q = vec2((c.x - 0.5) * bwm, c.y * yh), qw = max(vec2(fwidth(uv.x) * bwm, fwidth(v)), vec2(1e-3));
    float kd = pick(id.x + s * 64.0, seed, 7.0);
    if (kd < 0.6) {
      detail = mix(detail, frame, box2(q, vec2(-0.36, 1.25), vec2(0.36, 2.15), qw));
      vec3 fg = mix(vec3(0.62, 0.7, 0.74), vec3(1.0, 0.86, 0.62), uNight * step(0.65, r)) * mix(1.0, 0.5, uNight * step(r, 0.65));
      detail = mix(detail, fg * (0.94 + 0.08 * step(0.0, q.x)), box2(q, vec2(-0.29, 1.32), vec2(0.29, 2.08), qw));
      detail = mix(detail, frame * 0.95, box2(q, vec2(-0.29, 1.68), vec2(0.29, 1.72), qw));
      detail = mix(detail, wall * 0.72, box2(q, vec2(-0.42, 1.13), vec2(0.42, 1.19), qw));
    } else if (kd < 0.8) {
      detail = mix(detail, vec3(0.7, 0.71, 0.72), box2(q, vec2(-0.2, 2.0), vec2(0.2, 2.36), qw));
      detail = mix(detail, vec3(0.36, 0.37, 0.39), box2(q, vec2(-0.16, 2.04), vec2(0.16, 2.32), qw) * band(fract(q.y / 0.07), 0.5, 0.5, qw.y / 0.07));
    } else {
      float rim = box2(c, a, b, w);
      detail = mix(detail, wall * 0.93, rim);
      detail = mix(detail, wall * 0.72, rim * (1.0 - box2(c, a + vec2(0.012, -0.1), b - vec2(0.012, 0.03), w)));
    }
  }
  if (door && vg > 0.0) { // in metres from the middle of the bay: a frame, the leaf (two in a carriage door) with its panels, a light over it
    vec2 dq = vec2((c.x - 0.5) * bwm, vg), dw = max(vec2(fwidth(uv.x) * bwm, fwidth(v)), vec2(1e-3));
    vec2 ds = haus ? vec2(1.0, 3.3) : st < 4.5 && st > 3.5 ? vec2(0.5, 2.2) : vec2(0.68, 2.6);
    float hd = hh(vec2(seed * 41.0, 6.6)), leafN = haus || st < 3.5 ? 2.0 : 1.0;
    vec3 dc = hd < 0.2 ? vec3(0.17, 0.3, 0.27) : hd < 0.4 ? vec3(0.19, 0.25, 0.4) : hd < 0.6 ? vec3(0.46, 0.17, 0.15) : hd < 0.8 ? vec3(0.42, 0.28, 0.18) : vec3(0.22, 0.22, 0.25);
    float leaf = box2(dq, vec2(-ds.x, 0.0), ds, dw), lite = box2(dq, vec2(-ds.x + 0.08, ds.y - 0.42), ds - 0.08, dw);
    vec2 pq = vec2(fract((dq.x + ds.x) / (2.0 * ds.x) * leafN), dq.y / (ds.y - 0.5) * 2.0), pw = vec2(dw.x / (2.0 * ds.x) * leafN, dw.y / (ds.y - 0.5) * 2.0);
    float pan = box2(vec2(pq.x, fract(pq.y)), vec2(0.17, 0.12), vec2(0.83, 0.9), pw) * step(pq.y, 2.0);
    float panIn = box2(vec2(pq.x, fract(pq.y)), vec2(0.23, 0.16), vec2(0.77, 0.86), pw) * step(pq.y, 2.0);
    dc *= 1.0 - 0.35 * (pan - panIn);
    if (leafN > 1.5) dc *= 1.0 - 0.6 * band(dq.x, 0.0, 0.03, dw.x);
    dc = mix(dc, mix(vec3(0.2, 0.25, 0.3), vec3(1.0, 0.8, 0.5), uNight * 0.8), lite);
    dc = mix(dc, vec3(0.8, 0.72, 0.5), box2(dq, vec2(ds.x * (leafN > 1.5 ? 0.12 : 0.66), 0.98), vec2(ds.x * (leafN > 1.5 ? 0.12 : 0.66) + 0.07, 1.14), dw));
    detail = mix(detail, frame, box2(dq, vec2(-ds.x - 0.12, 0.0), ds + 0.12, dw));
    detail = mix(detail, dc, leaf);
    detail = mix(detail, vec3(0.62, 0.61, 0.59), box2(dq, vec2(-ds.x - 0.25, 0.0), vec2(ds.x + 0.25, 0.1), dw)); // the step
  }
  // glazing bars: a sliding window's meeting stiles (Japan), a sash window's meeting rail (brick), a French window's
  // centre bar and glazing bars (Haussmann), an office ribbon's mullions at every bay
  if (win > 0.0 && !shopG) {
    float mx = (a.x + b.x) * 0.5, gb = 0.0;
    if (homey) gb = band(c.x, mx, 0.035, w.x);
    else if (st > 5.5 && st < 6.5) gb = band(c.y, (a.y + b.y) * 0.5, 0.04, w.y);
    else if (haus) gb = max(band(c.x, mx, 0.03, w.x), max(band(c.y, mix(a.y, b.y, 0.36), 0.02, w.y), band(c.y, mix(a.y, b.y, 0.68), 0.02, w.y)));
    else if (st > 0.5 && st < 1.5) gb = band(abs(c.x - 0.5), 0.5, 0.05, w.x);
    gb *= win * (1.0 - far);
    detail = mix(detail, frame * 0.92, gb);
    gw *= 1.0 - gb;
  }
  detail = mix(detail, wall * 1.04, railM * win);
  gw *= 1.0 - railM;
  // a shopfront: down behind a roller shutter (an empty unit, or a shop outside its hours: uShut), an izakaya's behind a
  // timber lattice (its koshi), the rest open glass in its frame; and over it the fascia with the shop's name
  if (shopG && vg > 0.0) {
    if (isShut > 0.5) {
      float hw = SU.w * 0.5 - (SU.front ? 0.2 : 0.08);
      float sh = box2(sq, vec2(-hw, 0.0), vec2(hw, GH + 0.04), sf);
      detail = mix(detail, shutterC(sq, vec2(hw * 2.0, GH), SU, sf, seed), sh);
      win = 0.0; gw = 0.0;
    } else {
      detail = mix(detail, front, frontM * win);
      gw *= 1.0 - frontM;
      if (koshi) {
        // (upright slats on three rails. Painted, so they blend away smoothly with distance: 3D ones broke up into a moire)
        float sl = max(band(fract(sq.x * 6.5), 0.5, 0.36, sf.x * 6.5), max(band(vg, 0.12, 0.2, sf.y), max(band(vg, 1.15, 0.07, sf.y), band(vg, 2.25, 0.07, sf.y))));
        sl *= win * (1.0 - far);
        detail = mix(detail, vec3(0.3, 0.2, 0.13), sl * 0.92);
        gw *= 1.0 - sl * 0.92;
      }
    }
  }
  float board = 0.0; // how much the fascia shines at night (its own lamps)
  if (fascia > 0.0) {
    vec3 o = ownerC(SU.own), o2 = ownerC(SU.own + 3.0), ink = vec3(0.1, 0.085, 0.13), pap = vec3(0.94, 0.91, 0.84);
    // (the 3D frames have a post at every bay, over the board too: there each bay is a board of its own, the name on the
    // first and the mark alone on the next, or the posts ate a letter out of every name)
    float bay = SU.front ? 0.0 : floor(min(SU.x, SU.w - 0.01) / bwm), post = SU.front ? 0.0 : 0.047 * bwm, bx = SU.x - bay * bwm - post, bW = (SU.front ? SU.w : bwm) - 2.0 * post;
    float FH = 0.22 * G, fy = vg - 0.76 * G, fx = bx + (fy - FH * 0.5) * SLANT; // (fx: along the slant all this street's print is cut on)
    float cw = min(bW - (SU.front ? 0.3 : 0.34), 5.0), ch = cw * 0.175, x0 = SU.front ? 0.12 : 0.1, wd = cw * 0.165 + x0 + (SU.front ? 0.06 : -0.02); // the name's cell, and the mark's end of the board
    vec2 cd = vec2(cw, ch) * (bay > 0.5 ? 1.7 : 1.0), q = (vec2(bx - x0, fy - (FH - cd.y) * 0.5)) / cd, dx = dFdx(vec2(-sgn * uv.x * bwm, v)) / cd, dy = dFdy(vec2(-sgn * uv.x * bwm, v)) / cd;
    float markEnd = 1.0 - smoothstep(wd - sf.x, wd + sf.x, fx);
    vec3 fc = mix(o, o2, markEnd);
    fc = mix(fc, pap, band(fx, wd + (SU.front ? 0.05 : 0.02), SU.front ? 0.07 : 0.035, sf.x));
    if (bay > 0.5) { fc = o2; q.x = (bx - bW * 0.5) / cd.x + 0.086; if (q.x > 0.165) q.x = -1.0; }
    // three strokes of the second colour running out at the far end
    float tx = bW - fx; fc = mix(fc, bay > 0.5 ? o : o2, step(wd + 0.6, fx) * step(tx, 0.75) * band(fract(tx / 0.24), 0.5, 0.42, sf.x / 0.24));
    if (SU.sign < 0.5) { // (where the map's own shop hangs its board, no second name behind it)
      vec2 sg = signAt(SU.code, SU.set, SU.var, q, dx, dy), off = signAt(SU.code, SU.set, SU.var, q + vec2(-0.02, 0.025) / cd, dx, dy);
      vec3 lt = pale(SU.own) ? ink : pap;
      fc = mix(fc, pale(SU.own) ? o2 : ink, off.x * 0.7); // (the second colour's plate a finger's width out of register)
      fc = mix(fc, lt, sg.x);
      fc = mix(fc, pale(SU.own + 3.0) ? ink : pap, sg.y);
      board = (lively ? 0.14 : 0.24) + (lively ? 0.22 : 0.4) * max(sg.x, sg.y); // (a quiet street has no glow of its own to read it by)
    } else board = 0.14;
    // a box with an edge: a lit lip along its top, shade under it, a joint where one shop ends and the next begins
    fc = mix(fc, min(fc * 1.25 + 0.05, vec3(1.0)), band(fy, FH - 0.03, 0.05, sf.y));
    fc *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.07, fy));
    fc *= 1.0 - 0.6 * (1.0 - box2(vec2(SU.x, 0.5), vec2(0.02, 0.0), vec2(SU.w - 0.02, 1.0), sf));
    detail = mix(detail, fc, fascia);
    board *= fascia * (1.0 - 0.85 * isShut) * mix(0.35, 1.0, step(0.5, on));
  }
  detail = mix(detail, vec3(0.08, 0.085, 0.1), iron);
  gw *= 1.0 - iron;
  // stained glass: leaded panes in deep colours, dark by day from outside, glowing softly after dark
  vec3 stained = vec3(0.0);
  if (church && win > 0.0) {
    vec2 lq = vec2(c.x * 4.5 / 0.24, c.y * yh / 0.34), lw = fwidth(vec2(uv.x * 4.5 / 0.24, v / 0.34));
    vec3 pane = mix(vec3(0.12, 0.16, 0.26), accent(hh(floor(lq) + id) * 4.0) * 0.42, 0.5 * (1.0 - smoothstep(0.3, 0.9, max(lw.x, lw.y))));
    float lead = max(band(fract(lq.x), 0.0, 0.1, lw.x), band(fract(lq.y), 0.0, 0.07, lw.y)) * (1.0 - smoothstep(0.2, 0.7, max(lw.x, lw.y)));
    pane = mix(pane, vec3(0.06, 0.06, 0.08), max(lead, band(c.x, 0.5, 0.012, w.x)));
    if (mod(floor(fl / 128.0), 2.0) > 0.5) pane = mix(vec3(0.16, 0.19, 0.23), vec3(0.06, 0.06, 0.08), lead); // (a town hall's tower, a mosque: plain leaded glass)
    detail = mix(detail, pane, win);
    gw *= 1.0 - win;
    stained = pow(pane * 1.6, vec3(2.2)) * vec3(1.0, 0.85, 0.65) * win * uNight * 0.8 * (1.0 - far);
  }
  // STREET DRESSING at eye level, the urban-anime layer: roller shutters, layered posters, graffiti and hazard
  // stripes on the walls that aren't shopfront glass. A lot of it, in loud accents over the muted city; houses keep their
  // fronts clean, and so do the buildings beside a monument (128).
  if (s < 0.5 && vg > 0.0 && vg < G && !shopG && !raised && st < 7.5 && !house && !top && !door && mod(floor(fl / 128.0), 2.0) < 0.5) {
    float r2 = hh(id + seed * 13.1 + 0.37), r3 = hh(id * 2.3 + seed * 7.7);
    // is this whole bay bare at eye level? (no window in it, or one set high up)
    bool bare = !can || a.y * G > 3.2, paint = true;
    float mv = fwidth(vg);
    // paint and paper go on the wall, clear of the window with its frame and sill
    vec2 wa0 = vec2(a.x - fw, a.y - fw * 3.0), wa1 = b + fw;
    float wm = bare ? 1.0 : 1.0 - box2(c, wa0, wa1, w);
    if (bare && r2 < 0.26 && !haus) { // a roller shutter, ribbed, often tagged
      float sh = box2(vec2(c.x, vg), vec2(0.06, 0.0), vec2(0.94, min(G * 0.72, 3.0)), vec2(w.x, mv));
      vec3 sc = mix(vec3(0.62, 0.64, 0.66), accent(r3) * 0.55 + 0.25, step(0.7, r3));
      sc *= 0.86 + 0.14 * band(fract(vg / 0.09), 0.5, 0.5, mv / 0.09);
      detail = mix(detail, sc, sh);
    }
    // the bare strip each side of a window, in bays: a poster is hung there only where a whole one fits
    float side = wa0.x - 0.05;
    if (r2 > 0.3 && r2 < 0.58 && paint && (bare || side * bwm > 0.3)) { // a cluster of posters, pasted over each other
      for (int k = 0; k < 3; k++) {
        float fk = float(k), rk = hh(id + vec2(fk * 3.1, seed));
        vec2 p0 = vec2(0.12 + fk * 0.26 + rk * 0.05, 1.05 + rk * 0.3), sz = vec2(0.22 + rk * 0.06, 0.75 + rk * 0.3);
        if (!bare) { // (beside a window: one on either side of it at most)
          if (k == 2 || rk < 0.35) continue;
          sz = vec2(side, side * bwm * 1.42);
          p0.x = k == 0 ? 0.025 : 0.975 - side;
        }
        vec2 q = vec2((c.x - p0.x) / sz.x, (vg - p0.y) / sz.y);
        float pst = box2(q, vec2(0.0), vec2(1.0), vec2(w.x / sz.x, mv / sz.y));
        vec3 pc = mix(vec3(0.95, 0.93, 0.88), accent(rk + fk * 0.37), step(0.55, q.y));
        pc = mix(pc, vec3(0.1, 0.08, 0.12), band(q.y, 0.66, 0.07, 0.01) * step(0.1, q.x) * step(q.x, 0.8));              // headline
        pc = mix(pc, vec3(0.25), step(q.y, 0.45) * step(0.15, q.y) * band(fract(q.y * 7.0), 0.5, 0.25, 0.05) * step(0.1, q.x) * step(q.x, 0.9 - 0.4 * hh(vec2(floor(q.y * 7.0), rk)))); // body text
        pc = mix(pc, accent(rk + 0.5), box2(q, vec2(0.55, 0.2), vec2(0.9, 0.45), vec2(0.01)) * step(0.5, rk));           // a graphic block
        detail = mix(detail, pc, pst * wm);
      }
    }
    // (between windows a tag fills the pier, from one window to the next, so it is picked by the pier, not the bay; one at
    // most in every seven bays, or the same writer's turned up twice on a wall)
    float tagU = bare ? floor(uv.x) : floor(uv.x + 0.5), tagAt = floor(pick(floor(tagU / 7.0), seed, 23.0) * 7.0);
    float rg = bare ? r2 : hh(vec2(floor(uv.x + 0.5), 1.0) + seed * 13.1 + 0.37);
    if (paint && abs(tagU - floor(tagU / 7.0) * 7.0 - tagAt) < 0.5 && (bare || side * bwm > 0.3 && uv.x > 0.5) && (rg > (haus ? 0.94 : 0.8) || (bare && !haus && rg < 0.1))) { // graffiti: chunky outlined lettering low on the wall
      vec2 gq = vec2(uv.x * 3.2 + seed * 11.0, vg * 1.4);
      float f = vn(gq) * 0.65 + vn(gq * 2.3 + 4.0) * 0.35;
      // (it closes up its outline short of a window, as a painter works round one, rather than being cut by the frame)
      if (!bare) {
        vec2 gd = max(wa0 - c, c - wa1) * vec2(bwm, G);
        f += 0.1 - 0.34 * (1.0 - smoothstep(0.02, 0.26, max(gd.x, gd.y)));
      }
      float zone = box2(vec2(c.x, vg), vec2(bare ? 0.04 : -1.0, 0.25), vec2(bare ? 0.96 : 2.0, 1.9), vec2(0.05, 0.12)) * wm;
      float fill = smoothstep(0.54, 0.56, f) * zone, edge = (smoothstep(0.49, 0.51, f) - smoothstep(0.54, 0.56, f)) * zone;
      float gk = bare ? r3 : rg * 5.0;
      vec3 g1 = accent(gk), g2 = accent(gk + 0.33);
      vec3 gc = mix(g1, g2, smoothstep(0.3, 1.7, vg + 0.3 * sin(uv.x * 9.0)));
      gc = mix(gc, vec3(1.0), 0.6 * band(f, 0.6, 0.015, 0.01)); // a highlight stroke
      detail = mix(detail, gc, fill);
      detail = mix(detail, vec3(0.06, 0.04, 0.08), edge);
    }
    if (st > 4.5 && st < 5.5 && r3 < 0.5) { // hazard stripes along a warehouse base
      float hz = box2(vec2(c.x, vg), vec2(-0.1, 0.0), vec2(1.1, 0.7), vec2(w.x, mv));
      detail = mix(detail, mix(vec3(0.08), vec3(1.0, 0.8, 0.1), step(0.5, fract((uv.x * 2.0 + vg) * 1.2))), hz);
    }
    if (r3 > 0.8 && (st < 5.5 || st > 6.5)) { // stickers (not on brick: a few loose ones beside a window were specks in the air)
      vec2 sq = vec2(c.x * 9.0, vg * 6.0);
      float st2 = step(0.86, hh(floor(sq) + seed)) * box2(fract(sq), vec2(0.15), vec2(0.85), vec2(0.05)) * box2(vec2(c.x, vg), vec2(0.0, 0.9), vec2(1.0, 2.0), vec2(0.01));
      detail = mix(detail, accent(hh(floor(sq) + 1.7)), st2 * wm * (paint ? 1.0 : 0.0));
    }
  }
  if (top) { detail = wall * 1.08 * (1.0 - 0.3 * band(v, H + 0.02, 0.06, fwidth(v))); gw = 0.0; }
  // far away: the average of the pattern (the wall, and the glass's average light)
  float wa = can && !church ? clamp((b.x - a.x) * (b.y - a.y), 0.0, 1.0) : 0.0;
  alb = mix(detail, wall * (1.0 - wa), far);
  alb = pow(max(alb, 0.0), vec3(2.2));
  fEmit = glassRad * gw * (1.0 - far) + farGlass * wa * far + stained + pow(detail, vec3(2.2)) * board * uNight * (1.0 - far);
  if (lively) {
    // the street's glow on the walls: strong at the shopfronts, fading over the first ~5 storeys; tinted by the
    // signs (cool white, magenta, cyan), different along each building
    vec3 tint = mix(vec3(0.95, 0.95, 1.0), accent(seed * 3.7), 0.35);
    fEmit += pow(shopG ? detail : wall, vec3(2.2)) * tint * uNight * (0.55 * exp(-max(vg, 0.0) / 9.0) + 0.08) * (fascia > 0.5 ? 0.6 : 1.0) * (1.0 - gw);
  }
  gSpec = max(gw * (1.0 - far), wa * far) * (1.0 - 0.6 * far) * (towerG ? 1.5 : 1.0); // glass catches the sun in a tight glint (see TOON_LIGHT)
  // each wall answers the light in its own way. Glazed tile and sheet metal take a little of the sky, more the flatter you
  // look along them, tile by tile or sheet by sheet; brick keeps its warmth after dark; stone and render stay matt, but
  // their grain shows where the sun rakes along them
  float bareW = (1.0 - gw) * (1.0 - fascia) * (1.0 - far) * (1.0 - iron);
  if (glazed && !shopG) {
    float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0), th = hh(floor(metal ? vec2(uv.x * 6.0, v / 2.4) : vec2(uv.x * 9.0 + mod(floor(v / 0.15), 2.0) * 0.5, v / 0.15)) + seed);
    float tf = metal ? 1.0 : 1.0 - smoothstep(0.1, 0.4, max(fwidth(uv.x) * 9.0, fwidth(v) / 0.15));
    fEmit += mix(uSkyH, uSkyZ, 0.5 * th) * bareW * (0.02 + 0.34 * fr) * mix(1.0, 0.45 + 1.1 * th, tf);
    gSpec = max(gSpec, bareW * mix(0.4, 0.15 + 0.6 * th, tf));
  } else if (uDetOn.y > 0.0 && vDist < 26.0 && bareW > 0.01) {
    vec4 sf4 = surfAt(SURF_CONCRETE, vec2(uv.x * bwm, v), 1.7, surfNear(vDist, 26.0));
    alb *= 1.0 + bareW * (dot(sf4.xy, vec2(sgn * dot(uSunH, T0.xz), 0.75)) * 0.9 + 0.35 * (sf4.w - 0.7));
  }
  if (st > 5.5 && st < 6.5) fEmit += alb * vec3(1.0, 0.56, 0.36) * uNight * 0.08 * bareW;
#endif
#endif
}`;

// where along its wall a shopfront is, and what is mapped there (rooms.js shopUnit). Two ways in: the city's own zones
// give it straight (aShop: the wall's start, its bays, the word, the signs: plateau.js), a map tile packs it into aFac to
// spare every wall four more numbers (osmWorker.js: w, over the flags, the bays and the word; y, over the seed, the signs)
const SHOP_VERT = `vFac = aFac; vFUv = uv; vGnd = aGnd; vShop = vec4(0.0);
  if (aFac.x < 19.5 && mod(floor(aFac.w / 2.0), 2.0) > 0.5) {
    vFac.w = mod(aFac.w, 256.0); vFac.y = fract(aFac.y);
    float sw = floor(aFac.w / 256.0);
    vShop = aShop.y > 0.0 ? vec4(uv.x - aShop.x, aShop.yzw) : vec4(uv.x, mod(sw, 256.0), floor(sw / 256.0), floor(aFac.y));
  }`;
// the roller shutter that comes down in front of the 3D frames (facadeKit.js): one sheet, painted as the far ones are
export const shutterMat = { mat: null };
function makeShutter(U, ramp) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp });
  m.name = 'osm-shutter';
  return bind(m, U, (sh) => {
    // aUnit: the shop, its owner's colour, its name, the script; aUnit2: its art, its place, the seed, how wide it is
    vertexPatch(sh, 'attribute vec4 aUnit; attribute vec4 aUnit2; varying vec4 vUnit; varying vec4 vUnit2; varying vec2 vFUv; varying vec4 vShop;', 'vShop = vec4(0.0); vUnit = aUnit; vUnit2 = aUnit2; vFUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\nvarying vec4 vUnit; varying vec4 vUnit2; varying vec2 vFUv;\n${PICK_GLSL}${SHOP_GLSL}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  Unit U; U.set = floor(vUnit.x + 0.5); U.own = floor(vUnit.y + 0.5); U.var = floor(vUnit.z + 0.5); U.code = floor(vUnit.w + 0.5); U.west = false; U.art = vUnit2.x; U.k = floor(vUnit2.y + 0.5);
  vec2 q = vFUv * vec2(vUnit2.w, 3.1);
  diffuseColor.rgb = pow(max(shutterC(q, vec2(vUnit2.w, 3.1), U, max(fwidth(q), vec2(1e-3)), floor(vUnit2.z * 997.0 + 0.5) / 997.0), 0.0), vec3(2.2));`);
  });
}

// ONE BUILDING, FOUR SHADERS. All of FACADE in one took Direct3D's compiler thirty seconds, during which there was no city:
// its time grows with the square of what it is given, and more. So on Windows each kind of surface has a shader of its own
// (FACADE_PART: 1 roofs and what stands on them, 2 an office's glass above the street, 3 shopfronts, 4 every other wall),
// four seconds for them all, made side by side. The same mesh is drawn with each (patient.js); a triangle that is
// none of a shader's business folds away in its vertex shader, and where one wall is two shaders' business (an office over
// a shop) each leaves the other's pixels alone. shares() says which stretch of a mesh is whose (meshCells.js sorts them)
const PARTS = 4;
let split = false;
export function splitWalls(on) { split = on; }
// a wall's kind by its first corner: 0 a shop's, 1 any other, 2 an office's, 3 an office's over a shop, 4 a roof
export function wallKind(fac, v) {
  const st = Math.floor(fac[v * 4] + 0.5), fl = Math.floor(fac[v * 4 + 3] + 0.5);
  if (st > 19.5) return 4;
  const office = st < 1.5 && !(fl & 1), shop = (fl & 2) > 0;
  return office ? (shop ? 3 : 2) : shop ? 0 : 1;
}
// (in that order in the index, so that each shader's are one stretch, or two)
const OF = [[[4, 5]], [[2, 4]], [[0, 1], [3, 4]], [[0, 3]]];
function shares(geo) {
  const n = geo.userData.kinds, r = geo.drawRange;
  if (!n || !geo.index) return null;
  const from = r.start, count = Math.min(geo.index.count - from, r.count);
  let S = geo.userData.shares;
  if (S?.from === from && S.count === count && S.index === geo.index) return S.of;
  const at = [from]; for (let i = 0; i < 5; i++) at.push(at[i] + n[i]);
  S = geo.userData.shares = { from, count, index: geo.index, of: at[5] - from !== count ? null : OF.map((L) => L.map(([a, b]) => ({ start: at[a], count: at[b] - at[a] })).filter((g) => g.count)) };
  return S.of;
}
const NOT_MINE = ['', 'k < 3.5', 'k < 1.5 || k > 3.5', 'k > 0.5 && k < 2.5 || k > 3.5', 'k > 2.5'];

export function buildingMaterial(U, ramp) {
  Object.assign(U, shopUniforms());
  shutterMat.mat = makeShutter(U, ramp);
  if (!split) return wall(U, ramp, 0);
  const parts = Array.from({ length: PARTS }, (_, i) => wall(U, ramp, i + 1)), m = parts[PARTS - 1];
  m.userData.parts = parts; m.userData.shares = shares;
  return m;
}
function wall(U, ramp, part) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  m.name = 'osm-building';
  bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aFac; attribute vec2 aGnd; attribute vec4 aShop; varying vec4 vShop; varying vec4 vFac; varying vec2 vFUv; varying vec2 vGnd;', SHOP_VERT);
    if (part) sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;
      float st = floor(aFac.x + 0.5), fl = mod(floor(aFac.w + 0.5), 4.0), shop = step(1.5, fl);
      float k = st > 19.5 ? 4.0 : st < 1.5 && mod(fl, 2.0) < 0.5 ? 2.0 + shop : 1.0 - shop;
      if (${NOT_MINE[part]}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    Object.assign(sh.uniforms, detailUniforms());
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${DETAIL_GLSL}\n#define FACADE_PART ${part}\n${FACADE}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  facade(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fEmit;');
  });
  m.customProgramCacheKey = () => `osm-building${part}`;
  return m;
}
