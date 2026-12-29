import * as THREE from 'three';
import { LAMP_POOLS, COMMON, vertexPatch, bind, clearWays } from './common.js';
import { DETAIL_GLSL, detailUniforms } from './detail.js';

// ------------------------------------------------------------------ what every piece of ground shares
// Asphalt, paint and paving, laid in world space and in display colour, so the road, the survey's own markings lying
// on it and two ribbons that overlap all draw the same ground at the same place.
const GROUND = /* glsl */ `
vec3 rEmit = vec3(0.0);
vec2 gBend = vec2(0.0);  // how the surface leans here, along world x and z: a little of it goes into the light
float gGloss = 0.0;      // tar, iron and wet skin catch the sun
// GROUND DECALS: what a street collects. Each is drawn only while its detail is bigger than a pixel, so far
// pavements stay calm instead of shimmering.
float near(float fw, float size) { return 1.0 - smoothstep(size * 0.25, size * 0.6, fw); }
// fallen leaves (autumn, blown into drifts) and cherry blossom petals (Tokyo in spring); k: how much lands here
void fallen(inout vec3 c, vec2 p, float k, bool petals) {
  float lv = uSeason.x * k, pt = petals ? uSeason.y * k : 0.0;
  if (lv + pt < 0.01) return;
  float fw0 = fwidth(p.x);
  float clump = vn(p * 0.4) * 0.7 + vn(p * 1.7) * 0.3;
  // far away: just the colour of the drifts
  float farK = 1.0 - near(fw0, 0.05);
  c = mix(c, vec3(0.74, 0.5, 0.2), farK * 0.45 * lv * smoothstep(0.35, 0.75, clump));
  c = mix(c, vec3(0.98, 0.82, 0.86), farK * 0.4 * pt * smoothstep(0.35, 0.75, clump));
  if (farK > 0.99) return;
  for (int j = 0; j < 2; j++) {
    vec2 q = p / 0.28 + float(j) * vec2(0.37, 0.61);
    vec2 cid = floor(q) + float(j) * 31.0, f = fract(q) - 0.5;
    float dens = min(1.0, (lv + pt) * (0.04 + 1.3 * smoothstep(0.42, 0.85, clump)));
    if (hh(cid) > dens) continue;
    bool petal = hh(cid + 4.4) * (lv + pt) < pt;
    vec2 d = f - (vec2(hh(cid + 1.3), hh(cid + 2.1)) - 0.5) * 0.45;
    float a = hh(cid + 3.7) * 6.283;
    d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    d /= petal ? 0.05 : 0.115 + 0.05 * hh(cid + 5.5); // half a leaf, in cells of 0.28 m: 6 to 9 cm from tip to tip
    float hc = hh(cid + 6.1), e, vein;
    if (petal) { e = length(d * vec2(1.0, 1.35)); vein = 0.0; }
    else if (petals && hc < 0.6) { // the ginkgo's fan, Tokyo's own street tree: notched in the middle, on a thin stalk
      vec2 g = d + vec2(0.0, 0.75); float r = length(g), t = atan(g.x, g.y);
      e = max(r / (1.5 + 0.07 * sin(t * 16.0) - 0.45 * smoothstep(0.16, 0.0, abs(t))), abs(t) / 0.82);
      e = min(e, max(abs(g.x + 0.12 * g.y) / 0.07, max(-g.y / 0.8, g.y * 2.0))); vein = 0.35 * step(0.5, fract(t * 7.0));
    } else { e = abs(d.y) / max(0.62 * (1.0 - d.x * d.x) * (0.86 + 0.14 * cos(d.x * 14.0)), 0.02); e = min(e, max(abs(d.y) / 0.05, abs(d.x) / 1.35)); vein = step(abs(d.y), 0.06); }
    float fe = fwidth(d.x) * 1.5 + 0.02;
    float m = 1.0 - smoothstep(1.0 - fe, 1.0 + fe, e);
    vec3 col = petal ? vec3(1.0, 0.8, 0.86) : petals && hc < 0.6 ? vec3(0.95, 0.77, 0.2) : hc < 0.75 ? vec3(0.85, 0.45, 0.14) : vec3(0.58, 0.33, 0.17);
    c *= 1.0 - 0.22 * (1.0 - smoothstep(1.0, 1.5, e)) * (1.0 - farK); // it lies on the ground: a thin shade round it
    c = mix(c, col * (1.0 - 0.22 * vein), m * (1.0 - farK));
  }
}
// WET ROADS: after rain (and with a light sheen on any city night) the asphalt darkens and puddles gather in
// the dips; the puddles mirror the sky by angle and smear every street light into a long streak towards you
void wetGround(inout vec3 alb, float hard) {
  if (uWet < 0.01) return;
  float pd = vn(vPw.xz * 0.16) * 0.65 + vn(vPw.xz * 0.6) * 0.35; // (InkShader reckons the same puddles: keep them in step)
  float puddle = smoothstep(0.7 - 0.12 * uWet, 0.75 - 0.1 * uWet, pd) * uWet * hard;
  float damp = uWet * hard;
  // (wet asphalt is darker, not black: at a third of its dry tone a rainy night's street was a hole in the picture)
  alb *= mix(1.0, 0.72, damp) * mix(1.0, 0.64, puddle);
  // a puddle has an edge: the skin of water stands up along it and catches the sky
  float lip = band(pd, 0.725 - 0.11 * uWet, 0.012, fwidth(pd)) * near(fwidth(pd), 0.03) * smoothstep(0.3, 0.7, uWet) * hard;
  gBend *= 1.0 - 0.7 * puddle;
  gGloss = max(gGloss, 0.3 * damp);
  vec3 V = normalize(cameraPosition - vPw);
  float fres = 0.04 + 0.6 * pow(1.0 - max(V.y, 0.0), 5.0);
  vec3 sky = mix(uSkyH, uSkyZ, 0.35);
  float k = max(puddle, damp * 0.4);
  rEmit = rEmit * (1.0 + 0.5 * k) + sky * fres * k * mix(0.22, 0.05, uNight);
  // by day the puddles are dark little mirrors: near you they show the dark ground, far down the street (at a
  // grazing angle) they catch the bright sky
  float fg = pow(1.0 - max(V.y, 0.0), 4.0);
  rEmit += sky * 0.7 * max(puddle, damp * 0.25) * (0.02 + 0.9 * fg) * (1.0 - uNight);
  rEmit += sky * lip * mix(0.3, 0.12, uNight);
  // (the lights' reflections come from the real lamp pools above: the old smeared neon streaks read as rain bugs)
}
uniform vec4 uLamps[${LAMP_POOLS}];
// warm light under the real lamps near you: a soft round pool with a brighter core, cut off by height (a lamp
// lights the pavement it stands on, not a deck or rooftop metres above or below it)
float lampPools() {
  float s = 0.0;
  for (int i = 0; i < ${LAMP_POOLS}; i++) {
    vec4 L = uLamps[i];
    vec2 d = vPw.xz - L.xz;
    float r2 = dot(d, d);
    s += L.w * (0.75 * exp(-r2 / 34.0) + 0.45 * exp(-r2 / 7.0)) * (1.0 - smoothstep(1.5, 4.0, abs(vPw.y - L.y)));
  }
  return min(s, 1.4);
}
// The light the Scramble's screens throw over the crossing (groundWash below): xyz where, w its reach in metres. It falls
// on the ground's own colour, so paint stands out in it and tar stays dark
uniform vec4 uWashP; uniform vec3 uWashC;
vec3 screenWash() {
  if (uWashP.w < 1.0) return vec3(0.0);
  float r = length(vPw.xz - uWashP.xz) / uWashP.w;
  return uWashC * (r < 0.35 ? 1.0 - 1.286 * r : 0.55 * max(1.0 - r, 0.0) / 0.65) * (1.0 - smoothstep(2.0, 5.0, abs(vPw.y - uWashP.y)));
}
// the estimated pools are only for the distance, beyond the real lamps the view tracks
float farPools() { return smoothstep(55.0, 75.0, vDist); }
// how the colour of a stretch of ground drifts: flat washes metres across, over smaller ones turned another way so
// neither is seen to repeat. x: the wash (about 1), y: a finer drift, 0..1
vec2 washes(vec2 p) {
  if (uDetOn.x < 0.5) return vec2(0.94 + 0.12 * vn(p * 0.35), 0.5);
  vec2 a = texture(uWear, vec3(p / 14.0, WEAR_BLOTCH)).rg;
  float b = texture(uWear, vec3(mat2(0.8, -0.6, 0.6, 0.8) * p / 4.7 + 0.31, WEAR_BLOTCH)).r;
  // (from the air the patches of a whole road are seen at once, and read as camouflage: they calm down with distance)
  float k = 1.0 - 0.72 * smoothstep(45.0, 170.0, vDist);
  return vec2(1.0 + ((a.x - 0.5) * 0.25 + (b - 0.5) * 0.13) * k, mix(0.5, a.y, k));
}
// road paint that has been driven on: how much is left at p when the share lost of it has gone, in hard-edged flakes
float paintLeft(vec2 p, float lost) {
  if (uDetOn.x < 0.5) return 1.0 - lost;
  float f = texture(uWear, vec3(p / 2.6, WEAR_CHIPS)).r * 0.5, w = max(fwidth(f) * 0.7, 0.004);
  return smoothstep(lost - w, lost + w, f);
}
const vec3 PAINT = vec3(0.86, 0.835, 0.785); // off-white: thermoplastic greys within weeks, and pure white glared
vec3 paintOn(vec3 ground, vec3 col, vec2 p, float cover, float lost) {
  if (cover < 0.004) return ground;
  float left = paintLeft(p, lost);
  float skin = paintLeft(p + 0.018, lost); // (the flake's own edge, a finger's width off: the coat has a thickness)
  vec2 w = washes(p * 1.7 + 9.0);
  vec3 c = col * (0.95 + 0.4 * (w.x - 1.0)) * (0.93 + 0.1 * w.y);
  gGloss *= 1.0 - cover * left;
  return mix(ground * (1.0 - 0.16 * cover * skin * (1.0 - left)), c, cover * left);
}
const mat2 CUT_TURN = mat2(0.88, -0.475, 0.475, 0.88);
// ASPHALT. place: Tokyo 0 (kept tidy, always being dug up), the Americas 1 (cracked and tarred), elsewhere 2.
// cp: where the utility cuts are laid (a road's own metres, so they run along it); cutK: how much they show
vec3 asphaltAt(vec2 p, float place, vec2 cp, float cutK) {
  vec2 w = washes(p);
  vec3 c = vec3(0.535, 0.53, 0.535) * w.x * (0.97 + 0.06 * w.y);
  c = mix(c, c * vec3(1.025, 1.0, 0.975), smoothstep(0.3, 0.95, w.y)); // (dusty where the drift is thick)
  float tar = 0.0;
  if (uDetOn.x > 0.5) {
    vec2 dx = dFdx(p), dy = dFdy(p);
    float fw = max(length(dx), length(dy));
    if (fw < 0.4) { // (far off the marks are finer than a pixel)
      { // what the ground did: cracks, and the tar poured over them
        vec2 id = floor(p / 7.0); float r = hh(id + 3.1), h2 = hh(id + 5.7);
        float a = place < 0.5 ? 0.03 : place < 1.5 ? 0.18 : 0.1, b = a + (place < 0.5 ? 0.1 : place < 1.5 ? 0.3 : 0.14);
        if (r < b) {
          vec2 m = markAt(p, dx, dy, r < a ? WEAR_CRACKS : WEAR_TAR, (id + 0.5 + (vec2(h2, hh(id + 8.3)) - 0.5) * 0.28) * 7.0, h2 * 40.0, vec2(5.0));
          c *= 1.0 + (m.x - 0.5) * 1.05; tar = max(tar, r < a ? 0.0 : m.y);
        }
      }
      { // what people did: rubber laid in a hurry, oil, and the surveyors' marks for the next hole
        vec2 id = floor(p / 9.0 + 0.37); float r = hh(id + 13.7), h2 = hh(id + 17.9);
        vec2 at = (id - 0.37 + 0.5 + (vec2(h2, hh(id + 11.1)) - 0.5) * 0.35) * 9.0;
        if (r < 0.14) c *= 1.0 + (markAt(p, dx, dy, WEAR_RUBBER, at, h2 * 40.0, vec2(6.5)).x - 0.5) * 1.5;
        else if (r < 0.44) { vec2 m = markAt(p, dx, dy, WEAR_OIL, at, h2 * 40.0, vec2(2.6 + 1.6 * h2)); c *= 1.0 + (m.x - 0.5) * 1.8; gGloss = max(gGloss, 0.25 * m.y); }
        else if (r < 0.52) { float m = markAt(p, dx, dy, WEAR_SPRAY, at, h2 * 40.0, vec2(2.4)).y; c = mix(c, h2 < 0.55 ? vec3(0.93, 0.4, 0.14) : h2 < 0.8 ? PAINT : vec3(0.25, 0.55, 0.62), m * 0.8); }
      }
    }
    if (cutK > 0.01) { // where the road was opened and put back
      vec2 dcx = dFdx(cp), dcy = dFdy(cp);
      { // WHOLE STRETCHES laid again: a bay metres across in a tone of its own, the older ones paler, sealed along its edge,
        // with the joint between the paver's two passes down the middle. This is what a wide road shows from afar
        vec2 B = vec2(12.0, 19.0), id = floor(cp / B + 0.43); float r = hh(id + 41.3), h2 = hh(id + 43.9);
        if (r < 0.62) {
          vec2 h = vec2(2.6 + 2.6 * h2, 4.0 + 4.6 * hh(id + 47.1)), q = cp - (id + 0.07 + (vec2(hh(id + 51.7), h2) - 0.5) * 0.12) * B, e2 = abs(q) - h;
          float e = max(e2.x, e2.y) + 0.03 * (vn(p * 2.3) - 0.5), fe = max(length(dcx), length(dcy)), in_ = 1.0 - smoothstep(-fe, fe, e);
          c *= 1.0 + (r < 0.4 ? -0.13 : 0.085) * in_ * cutK * (1.0 - 0.6 * smoothstep(60.0, 200.0, vDist));
          float thin = min(1.0, 0.05 / fe) * cutK, seam = band(e, 0.0, 0.055, fe) * thin * (0.55 + 0.45 * smoothstep(0.3, 0.5, vn(p * 1.1 + 4.0)));
          c *= 1.0 - 0.3 * seam - 0.14 * band(q.x + h.x * 0.1, 0.0, 0.03, fe) * in_ * thin; tar = max(tar, 0.8 * seam);
        }
      }
      if (max(length(dcx), length(dcy)) < 0.4) {
        vec2 id = floor(cp / vec2(8.0, 11.0)); float r = hh(id + 23.3), h2 = hh(id + 27.1);
        if (r < (place < 0.5 ? 0.36 : 0.28)) {
          vec2 at = (id + 0.5 + (vec2(h2, hh(id + 29.9)) - 0.5) * vec2(0.2, 0.3)) * vec2(8.0, 11.0);
          vec2 m = markAt(cp, dcx, dcy, h2 < 0.55 ? WEAR_TRENCH : WEAR_PATCH, at, (h2 < 0.55 ? 1.5708 : 0.0) + 3.1416 * step(0.5, fract(h2 * 9.0)), vec2(6.0));
          c *= 1.0 + (m.x - 0.5) * 1.35 * cutK; tar = max(tar, m.y * m.y * cutK);
        }
      }
    }
  }
  float k = surfNear(vDist, 20.0) * (1.0 - 0.75 * tar);
  if (k > 0.01) { vec4 d = surfAt(SURF_ASPHALT, p, 1.3, k); c *= 1.0 + (d.a - 0.55) * 0.22 * k; gBend += d.xy * 0.9; }
  gGloss = max(gGloss, 0.4 * tar);
  return c;
}
// a cast cover at q (metres from its middle), painted over c
vec3 coverOn(vec3 c, vec2 q, float a, float show) {
  if (show < 0.01 || max(abs(q.x), abs(q.y)) > 0.55) return c;
  vec2 m = markAt(q, dFdx(vPw.xz), dFdy(vPw.xz), WEAR_COVER, vec2(0.0), a, vec2(1.0));
  float iron = smoothstep(0.7, 0.9, m.y);
  vec3 k = mix(c * (1.0 + (m.x - 0.5) * 1.5), vec3(0.92, 0.88, 0.84) * m.x * 1.25, iron);
  gGloss = mix(gGloss, 0.35, iron); gBend *= 1.0 - iron;
  return mix(c, k, show);
}
// PAVING, laid the way each place lays it. dense: a city centre
vec3 pavingAt(vec2 p, float place, bool dense) {
  vec2 w = washes(p * 1.3 + 31.0);
  vec3 c;
  if (place > 0.5 && place < 1.5) { // the Americas: concrete flags poured in place, each with a trowelled border
    vec2 t = p / 1.52, id = floor(t), f = (0.5 - abs(fract(t) - 0.5)) * 1.52, fw = fwidth(p) + 0.001;
    float r = hh(id + 2.2), e = min(f.x, f.y), fe = max(fw.x, fw.y), far = near(fe, 0.4);
    c = vec3(0.63, 0.615, 0.585) * (1.0 + (0.16 * (r - 0.5) + 0.12 * step(0.9, r)) * far);
    c *= 1.0 + 0.06 * (1.0 - smoothstep(0.05 - fe, 0.05 + fe, e)) * near(fe, 0.08);
    c *= 1.0 - 0.26 * (1.0 - smoothstep(0.006, 0.012 + fe, e)) * near(fe, 0.12);
    float k = surfNear(vDist, 24.0);
    if (k > 0.01) { vec4 d = surfAt(SURF_CONCRETE, p + floor(r * 7.0) * 0.61, 2.4, k); c *= 1.0 + (d.a - 0.6) * 0.5 * k; gBend += d.xy * 1.2; }
  } else if (place > 1.5) { // Europe: sawn stone flags in courses, their joints broken, no two quite the same grey
    float row = floor(p.y / 0.62), len = 0.8 + 0.4 * hh(vec2(row, 4.4)), x = p.x / len + hh(vec2(row, 7.7)) * 5.0, r = hh(vec2(floor(x), row));
    vec2 f = vec2((0.5 - abs(fract(x) - 0.5)) * len, (0.5 - abs(fract(p.y / 0.62) - 0.5)) * 0.62), fw = fwidth(p) + 0.001;
    float e = min(f.x, f.y), fe = max(fw.x, fw.y), far = near(fe, 0.35);
    c = mix(vec3(0.62, 0.6, 0.565), mix(vec3(0.56, 0.56, 0.57), vec3(0.67, 0.625, 0.56), hh(vec2(r * 91.0, 2.0))), far) * (1.0 + 0.16 * (r - 0.5) * far);
    c *= 1.0 - 0.42 * (1.0 - smoothstep(0.005, 0.011 + fe, e)) * near(fe, 0.12);
    float k = surfNear(vDist, 24.0);
    if (k > 0.01) { vec4 d = surfAt(SURF_CONCRETE, p + r * 5.0, 2.4, k); c *= 1.0 + (d.a - 0.6) * 0.5 * k; gBend += d.xy; }
  } else { // Tokyo: 60 cm slabs, in blocks of 4 x 4 each turned its own way so the chips and cracks never line up
    vec2 id = floor(p / 0.6), fw = fwidth(p) / 0.6;
    float r = hh(id + 1.7), fe = max(fw.x, fw.y), far = near(fe, 0.6);
    c = vec3(0.61, 0.59, 0.56) * (1.0 + (0.1 * (r - 0.5) + 0.08 * step(0.95, r) - 0.07 * step(r, 0.05)) * far);
    vec2 jf = 0.5 - abs(fract(p / 0.6) - 0.5);
    c *= 1.0 - 0.2 * (1.0 - smoothstep(0.004, 0.011 + fe, min(jf.x, jf.y))) * near(fe, 0.25);
    float k = surfNear(vDist, 24.0);
    if (k > 0.01) {
      vec2 b = p / 2.4, bi = floor(b), f = fract(b) - 0.5; float a = floor(hh(bi + 3.3) * 4.0);
      mat2 R = a < 0.5 ? mat2(1.0, 0.0, 0.0, 1.0) : a < 1.5 ? mat2(0.0, 1.0, -1.0, 0.0) : a < 2.5 ? mat2(-1.0, 0.0, 0.0, -1.0) : mat2(0.0, -1.0, 1.0, 0.0);
      vec4 d = textureGrad(uDet, vec3(R * f + 0.5, SURF_PAVING), R * dFdx(b), R * dFdy(b));
      c *= mix(1.0, 0.78 + 0.27 * d.a, k) * (1.0 - 0.34 * (1.0 - d.b) * k * step(hh(bi + 8.8), 0.22)); gBend += (transpose(R) * (d.xy - 0.5)) * 1.2 * k;
    }
  }
  return c * (0.45 + 0.55 * w.x) * (0.95 + 0.07 * w.y);
}
`;

// ------------------------------------------------------------------ roads, sidewalks, paths, rail
const ROADS = /* glsl */ `
varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;
void roadDry(inout vec3 alb);
// A HIGHWAY'S SURFACE: one even course of asphalt, kept in repair. Nobody digs it up and no covers sit in it; what shows
// is the paler shoulder, the tyres' tracks down each lane and crisp paint. x: m across from its middle (- on the right
// of the way it runs), past hw where the wedge beside a slip road is paved (vMg 2 to 3: the bearing its hatching lies square to, highway.js hatch; -1: that slip road's lane is there; 1: another road's surface goes on from it)
vec3 highway(float x, float along, float hw, float lanes, bool oneway, bool am, bool asia, bool deck, bool box) {
  float fx = fwidth(x), fa = fwidth(along), ax = abs(x), side = x < 0.0 ? vMg.x : vMg.y;
  float LW = asia ? 3.3 : 3.6, HL = lanes < 1.5 ? min(hw - 0.8, 2.6) : min(lanes * LW * 0.5, hw - 0.5), lw = 2.0 * HL / lanes;
  vec3 c = vec3(0.475, 0.475, 0.485) * (0.97 + 0.06 * vn(vec2(x * 0.7, along * 0.013) + 3.0)); // (long streaks, the way the paver went)
  float inL = 1.0 - smoothstep(HL - 0.1, HL + 0.1, ax), f = (x + HL) / lw, fl2 = fract(f);
  c *= 1.0 - 0.07 * inL * (band(fl2, 0.25, 0.2, 0.09) + band(fl2, 0.75, 0.2, 0.09)); // where the tyres run
  c = mix(c * 1.07, c, inL); // the shoulder, that nothing polishes
  float kn = surfNear(vDist, 20.0);
  if (kn > 0.01) { vec4 d = surfAt(SURF_ASPHALT, vPw.xz, 1.3, kn); c *= 1.0 + (d.a - 0.55) * 0.18 * kn; gBend += d.xy * 0.7; }
  if (am && !box) c *= 1.0 - 0.3 * band(ax, HL + 0.55, 0.35, fx) * band(fract(along / 0.3), 0.5, 0.45, fa / 0.3) * near(fa, 0.3); // the rumble strip
  if (deck && max(abs(vMg.x), abs(vMg.y)) < 0.01) { float j = abs(fract(along / 36.0 + 0.5) - 0.5) * 36.0; c = mix(c, vec3(0.3, 0.3, 0.31), (1.0 - smoothstep(0.07, 0.09 + fa, j)) * near(fa, 0.6)); } // the joint between two spans, from wall to wall: none where only this road's half of the deck would have it
  if (box) return c;
  vec3 pc = PAINT, yellow = vec3(0.86, 0.62, 0.13); float paint = 0.0;
  bool lane = side < -0.5 && side > -1.5, gore = side > 1.95 && fwidth(side) < 0.002;
  float e = band(ax, HL, 0.17, fx);
  if (lane) e = band(ax, HL, 0.3, fx) * step(fract(along / (am ? 3.66 : 4.0)), am ? 0.34 : 0.5); // (short thick ones beside the lane that joins or leaves)
  if (am && oneway && lanes > 1.5 && x > 0.0 && !lane) pc = yellow;
  paint = e;
  if (gore) { float ga = floor((side - 2.0) * 12.0 + 0.5) * 0.2617994, g = smoothstep(HL + 0.35, HL + 0.35 + fx, ax) * band(fract(dot(vPw.xz, vec2(cos(ga), sin(ga))) / 2.05), 0.5, 0.3, fwidth(along + ax * 1.2) / 3.2); if (g > paint) { paint = g; pc = PAINT; } }
  float i = floor(f + 0.5);
  bool centre = !oneway && abs(i - lanes * 0.5) < 0.1;
  if (centre) { float y = max(band(x, -0.15, 0.13, fx), band(x, 0.15, 0.13, fx)); if (y > paint) { paint = y; pc = am ? yellow : PAINT; } }
  else if (i > 0.5 && i < lanes - 0.5) { float d = band(f, i, 0.15 / lw, fx / lw) * step(fract(along / (asia ? 15.0 : am ? 12.2 : 18.0)), asia ? 0.4 : am ? 0.25 : 0.33); if (d > paint) { paint = d; pc = PAINT; } }
  return paintOn(c, pc, vPw.xz, paint, 0.03);
}
void road(inout vec3 alb) {
  roadDry(alb);
  wetGround(alb, floor(vKind + 0.5) > 1.5 ? 0.6 : 1.0); // (pavements and setts drain better)
}
// the water's still level at a cell of its grid (earthWater.js surfData)
uniform sampler2D uQH; uniform float uQRef; uniform vec2 uQA, uQT; uniform mat2 uQJi;
float quayLv(ivec2 i) { vec4 t = texelFetch(uQH, i, 0); return uQRef + (floor(t.r * 255.0 + 0.5) * 65536.0 + floor(t.g * 255.0 + 0.5) * 256.0 + floor(t.b * 255.0 + 0.5) - 8388608.0) / 64.0; } // (as waterShaders.js dec)
void roadDry(inout vec3 alb) {
  // (whole numbers, the same at every corner, but interpolated they come out a hair off: 3.99999 for 4 flipped the
  // flags and the hashes below from pixel to pixel, a black speckle over the asphalt and holes in its paint)
  float cls = floor(vRd.x + 0.5), hw = vRd.y, lanes = floor(vRd.z + 0.5), fl = floor(vRd.w + 0.5);
  bool oneway = mod(fl, 2.0) > 0.5, am = mod(floor(fl / 2.0), 2.0) > 0.5, dense = mod(floor(fl / 4.0), 2.0) > 0.5, asia = mod(floor(fl / 8.0), 2.0) > 0.5;
  float along = vRUv.y;
  float kd = floor(vKind + 0.5);
  float fwa = fwidth(along);
  // street-light pools at night, matching where the lamps / poles stand (every 32 m)
  float k = floor(along / 32.0);
  bool poles = (asia || am) && cls > 3.5 && cls < 6.5;
  bool lamps = (dense && cls < 5.5) || cls < 2.5 || poles;
  float place = asia ? 0.0 : am ? 1.0 : 2.0;
  if (kd > 5.5) { // ---- a quay wall under a pavement: the stone courses and the weedy waterline of the banks (waterShaders.js BANK_FRAG)
    vec2 g = clamp((uQT + uQJi * (vPw.xz - uQA)) * 64.0, vec2(0.0), vec2(319.0)), gf = fract(g); // (the water's grid: HG cells a tile)
    ivec2 gi = ivec2(g);
    float h = vPw.y - mix(mix(quayLv(gi), quayLv(gi + ivec2(1, 0)), gf.x), mix(quayLv(gi + ivec2(0, 1)), quayLv(gi + ivec2(1, 1)), gf.x), gf.y);
    float top = vMg.y; // metres under the pavement's edge
    vec3 fn = cross(dFdx(vPw), dFdy(vPw));
    float al = abs(fn.x) > abs(fn.z) ? vPw.z : vPw.x;
    vec2 q = vec2(al / 1.5, h / 0.62); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 o = fract(q), w = fwidth(q) + 0.02;
    float joint = max(1.0 - smoothstep(0.015, 0.03 + w.x, min(o.x, 1.0 - o.x)), 1.0 - smoothstep(0.03, 0.06 + w.y, min(o.y, 1.0 - o.y))) * (1.0 - smoothstep(0.3, 0.9, max(w.x, w.y)));
    // (darker than there: a road's surface is lit as flat ground, and this stands upright)
    alb = vec3(0.265, 0.26, 0.245) * (0.9 + 0.2 * hh(floor(q))) * (1.0 - 0.35 * joint);
    float r = vn(vec2(al * 0.35, h * 1.1)) * 0.6 + vn(vec2(al * 1.3, h * 2.6)) * 0.4;
    alb = mix(alb, vec3(0.06, 0.09, 0.045), 0.85 * (1.0 - smoothstep(0.2, 0.8, h + 0.3 * r - 0.1)));
    // the coping: one row of long pale stones, and its shadow on the wall
    float ft = fwidth(top), cj = band(fract(al / 1.2), 0.0, 0.02, fwidth(al) / 1.2) * near(fwidth(al), 0.3);
    alb *= 1.0 - 0.45 * smoothstep(0.42, 0.26, top);
    alb = mix(vec3(0.4, 0.39, 0.36) * (1.0 - 0.3 * cj), alb, smoothstep(0.26 - ft, 0.26 + ft, top));
    rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
    return;
  }
  if (kd > 4.5) { // ---- a raised road's earth bank, out in the open: rough mown grass, worn paler near the top
    vec2 gq = vPw.xz + vec2(vPw.y * 0.8, -vPw.y * 0.6); // (the slope's own surface, not its plan: no streaks down it)
    float gn = vn(gq * 0.45) * 0.6 + vn(gq * 2.3) * 0.4;
    vec3 grass = mix(vec3(0.3, 0.37, 0.19), vec3(0.4, 0.45, 0.24), gn);
    grass = mix(grass, vec3(0.48, 0.45, 0.33), 0.35 * smoothstep(0.65, 0.9, vn(gq * 0.12 + 7.0))); // dry patches
    alb = pow(grass * (0.92 + 0.12 * vn(gq * 9.0)), vec3(2.2));
    return;
  }
  if (kd > 3.5) { // ---- a bridge's concrete: u 0 its sides and parapets, 0.5 the parapet's top, 1 the slab's underside, 2 columns
    float u = vRUv.x;
    vec3 con = vec3(0.6, 0.59, 0.56) * (0.9 + 0.12 * vn(vPw.xz * 0.35 + vPw.y * 0.5)) * (0.96 + 0.06 * vn(vPw.xz * 3.1));
    con *= 1.0 - 0.1 * band(fract(along / 24.0), 0.0, 0.01, fwa / 24.0) * near(fwa, 0.2); // joints between the deck's sections
    con *= u > 1.5 ? 0.82 : u > 0.75 ? 0.5 : u > 0.25 ? 1.05 : 0.88; // shade: under the deck it's dark
    con = mix(con, con * vec3(0.78, 0.8, 0.76), smoothstep(0.4, 0.9, vn(vPw.xz * 0.08 + vec2(vPw.y * 0.2)))); // weathering
    alb = pow(con, vec3(2.2));
    return;
  }
  if (kd > 2.5) { // ---- sidewalk: u = metres from the kerb
    float u = vRUv.x;
    // laid in world space: where sidewalks meet or overlap at a corner the paving runs on unbroken
    vec3 pave = pavingAt(vPw.xz, place, dense);
    pave = mix(pave, vec3(0.76, 0.75, 0.72), step(u, 0.3));     // kerb stones
    pave *= 1.0 - 0.14 * (1.0 - smoothstep(0.3, 1.1, u)) * smoothstep(0.35, 0.75, vn(vPw.xz * 0.9 + 5.0)); // (what the gutter throws up)
    float fwu = fwidth(u);
    // along a quay (vMg.y runs up to the pavement's width at that edge) it ends in the wall's coping stones
    if (vMg.y > 0.5) {
      float wd = cls < 3.5 ? 3.2 : 2.4, cop = smoothstep(wd - 0.45 - fwu, wd - 0.45 + fwu, u) * step(wd - 0.6, vMg.y);
      float cj = max(band(fract(along / 1.2), 0.0, 0.02, fwa / 1.2) * near(fwa, 0.3), 1.0 - smoothstep(0.0, 0.03 + fwu, abs(u - wd + 0.45)));
      pave = mix(pave, vec3(0.78, 0.77, 0.73) * (1.0 - 0.18 * cj), cop);
    }
    // Tokyo: the yellow tactile guide strip down the pavement, ribbed along the way you walk
    if (asia && dense) {
      float strip = box2(vec2(u, 0.0), vec2(1.05, -1.0), vec2(1.35, 1.0), vec2(fwu));
      float rib = band(fract((u - 1.05) / 0.075), 0.5, 0.45, fwu / 0.075) * near(fwu, 0.075);
      float tile = band(fract(along / 0.3), 0.0, 0.04, fwa / 0.3) * near(fwa, 0.3);
      pave = mix(pave, vec3(0.95, 0.74, 0.12) * (1.0 - 0.18 * rib - 0.2 * tile), strip);
    }
    // the dropped kerb where the pavement ramps down to a crossing: a band of tactile blisters across the pavement
    // (yellow in East Asia and the Americas, buff elsewhere) at the foot of the ramp, so you see where the kerb drops
    {
      float djn = min(vJn.x, vJn.y), fwj = fwidth(djn);
      float pad = box2(vec2(u, djn), vec2(0.35, 6.75), vec2(40.0, 7.55), vec2(fwu, fwj));
      if (pad > 0.0) {
        vec2 bq = fract(vPw.xz / 0.065) - 0.5;
        float dot2 = 1.0 - smoothstep(0.18, 0.3, length(bq));
        vec3 tc = asia || am ? vec3(0.95, 0.76, 0.16) : vec3(0.8, 0.7, 0.52);
        pave = mix(pave, tc * (1.0 - 0.16 * dot2 * near(fwidth(vPw.x), 0.065)), pad);
      }
    }
    // utility covers: small square plates, some iron with a grip pattern, some concrete-filled
    float ck = floor(along / 13.0), ch = hh(vec2(ck, cls + 7.7));
    if (ch < 0.55) {
      float sz = ch < 0.25 ? 0.3 : 0.2;
      vec2 cp = vec2(u - (0.7 + ch * 1.4), along - (ck * 13.0 + 3.0 + ch * 7.0));
      vec2 fwc = vec2(fwu, fwa);
      float cv = box2(cp, vec2(-sz), vec2(sz), fwc);
      float rim = cv - box2(cp, vec2(-sz + 0.035), vec2(sz - 0.035), fwc);
      float grip = step(0.5, fract((cp.x + cp.y) / 0.06)) * near(fwu, 0.06);
      vec3 plate = ch < 0.3 ? vec3(0.4, 0.39, 0.38) * (0.92 + 0.12 * grip) : pave * 0.92;
      pave = mix(pave, mix(plate, vec3(0.34), rim), cv);
    }
    // chewing gum, pressed flat: thickest in busy western cities (Tokyo's pavements stay clean)
    {
      vec2 gq = vPw.xz / 0.5, gc = floor(gq), gf = fract(gq) - 0.5;
      float gumK = asia ? 0.02 : dense ? 0.2 : 0.06;
      if (hh(gc + 11.3) < gumK * (0.5 + smoothstep(2.5, 0.5, u))) {
        float r = length(gf - (vec2(hh(gc + 1.7), hh(gc + 2.9)) - 0.5) * 0.6) * 0.5;
        float sg = 0.012 + 0.012 * hh(gc + 5.1), fr = fwidth(r);
        pave *= 1.0 - 0.3 * (1.0 - smoothstep(sg - fr, sg + fr, r)) * near(fr, 0.02);
      }
    }
    // a damp stain or two under the drips and bins
    pave *= 1.0 - 0.07 * smoothstep(0.62, 0.8, vn(vPw.xz * 0.45 + 3.1));
    fallen(pave, vPw.xz, 0.6 + 0.9 * smoothstep(1.2, 0.3, u), asia);
    pave *= 1.0 - 0.35 * band(u, 0.0, 0.08, fwu);          // the kerb's shadow line
    alb = pow(pave, vec3(2.2));
    if (lamps) {
      float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
      float dz = along - (k * 32.0 + 16.0);
      rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 45.0 - (u - 0.6) * (u - 0.6) / 8.0) * uNight * 0.7 * farPools();
    }
    rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
    return;
  }
  float x = (vRUv.x - 0.5) * 2.0 * hw; // metres from the centreline
  float fwx = fwidth(x);
  if (kd > 1.5 && hw > 2.0) { // ---- pedestrian street: warm setts in a stretcher bond between pale stone borders
    vec2 b = vec2(x / 0.22, along / 0.11);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 bw = fwidth(b), bf = fract(b);
    float fade = 1.0 - smoothstep(0.2, 0.6, max(bw.x, bw.y));
    float jt = max(1.0 - smoothstep(0.0, 0.08 + bw.x, min(bf.x, 1.0 - bf.x)), 1.0 - smoothstep(0.0, 0.1 + bw.y, min(bf.y, 1.0 - bf.y)));
    float rb = hh(floor(b));
    vec3 sett = mix(vec3(0.66, 0.58, 0.54), vec3(0.58, 0.56, 0.58), step(0.55, rb)) * (0.92 + 0.14 * hh(floor(b) + 3.7));
    sett = mix(sett, vec3(0.62, 0.6, 0.58), 1.0 - fade) * (1.0 - 0.22 * jt * fade);
    float edge = step(hw - 0.6, abs(x)) * step(x < 0.0 ? vMg.x : vMg.y, 0.5); // (none where that side runs into another such street)
    vec3 stone = vec3(0.76, 0.75, 0.72) * (1.0 - 0.15 * band(fract(along / 0.9), 0.0, 0.04, fwa / 0.9));
    float kn = surfNear(vDist, 20.0);
    if (kn > 0.01) { vec4 d = surfAt(SURF_CONCRETE, b * 0.13 + rb * 3.0, 1.0, kn); sett *= 1.0 + (d.a - 0.6) * 0.6 * kn; gBend += d.xy + (bf - 0.5) * 0.16 * kn * fade; } // (each a little domed)
    sett *= 0.4 + 0.6 * washes(vPw.xz).x;
    alb = pow(mix(sett, stone, edge), vec3(2.2));
    rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
    return;
  }
  if (kd > 1.5) { // ---- footpath / track: pale concrete slabs
    alb = vec3(0.66, 0.64, 0.6) * (0.95 + 0.08 * vn(vPw.xz * 0.8));
    alb *= 1.0 - 0.1 * band(fract(along / 1.5), 0.0, 0.04, fwa / 1.5);
    fallen(alb, vPw.xz, 1.0, asia);
    alb = pow(alb, vec3(2.2));
    rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
    return;
  }
  if (kd > 0.5) { // ---- rail: ballast, sleepers, two steel rails
    alb = vec3(0.42, 0.39, 0.36) * (0.85 + 0.25 * vn(vPw.xz * 6.0));
    alb = mix(alb, vec3(0.3, 0.24, 0.2), band(fract(along / 0.65), 0.5, 0.35, fwa / 0.65) * step(abs(x), 1.25));
    alb = mix(alb, vec3(0.6, 0.6, 0.62), max(band(x, -0.72, 0.08, fwx), band(x, 0.72, 0.08, fwx)));
    alb = pow(alb, vec3(2.2));
    return;
  }
  if (fl > 15.5) { // ---- a highway (highway.js; 32: up on a deck)
    alb = pow(highway(x, along, hw, lanes, oneway, am, asia, fl > 31.5, min(vJn.x, vJn.y) < 5.0), vec3(2.2));
    if (lamps) {
      // (its lamps stand high and light it from side to side: one pool runs on into the next, near you as well as far off)
      float dz = along - (k * 32.0 + 16.0);
      rEmit = alb * vec3(1.0, 0.86, 0.68) * (0.45 + 0.5 * exp(-dz * dz / 110.0)) * uNight * 0.8 * (0.75 + 0.25 * farPools());
    }
    rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
    return;
  }
  // ---- asphalt: pale grey, patched, with tyre-polished lanes
  // under another road (one merging in, crossing at a shallow angle, the other half of a dual carriageway): how far
  // in from each edge; this road's own paint (lines, crossings, gutter, drains) fades out there
  float under = max(vMg.x > 0.01 ? 1.0 - smoothstep(vMg.x - 0.4, vMg.x, x + hw) : 0.0, vMg.y > 0.01 ? 1.0 - smoothstep(vMg.y - 0.4, vMg.y, hw - x) : 0.0);
  // there, and inside a junction box, it is plain asphalt (only what is laid in world space): where two ribbons
  // overlap they then look the same, whichever one the depth test picks far away
  float plain = max(under, 1.0 - smoothstep(4.0, 5.0, min(vJn.x, vJn.y)));
  // (the survey's own surfaces, plateauWorker roadAttrs, have no lane to go by: there the cuts lie on one
  // bearing, or square to it; a ribbon's run along it)
  bool survey = hw > 29.5;
  vec2 cutP = survey ? CUT_TURN * vPw.xz : vec2(x + 4.0, along);
  vec3 asph = asphaltAt(vPw.xz, place, cutP, survey ? 1.0 : 1.0 - plain);
  float lw = 2.0 * hw / max(lanes, 1.0);
  float fl2 = fract((x + hw) / lw);
  // the lane's own wear: two dark tracks where the tyres run, broken by the drift of the surface, and between them the
  // pale dusty strip nothing drives on
  float ln = washes(vPw.xz + 50.0).y, tk = band(fl2, 0.27, 0.13, 0.05) + band(fl2, 0.73, 0.13, 0.05);
  asph *= 1.0 + (0.05 * band(fl2, 0.5, 0.2, 0.08) - 0.13 * tk * smoothstep(0.15, 0.6, ln)) * (1.0 - plain);
  if (dense && cls < 6.5) asph = mix(asph, vec3(0.5, 0.5, 0.5), step(hw - 0.35, abs(x)) * (1.0 - plain) * step(-0.5, x < 0.0 ? vMg.x : vMg.y)); // concrete gutter (none where a slip road joins)
  // oil stains down the middle of each lane, and a round manhole cover now and then
  float lc = (fract((x + hw) / lw) - 0.5) * lw;
  float stopK = 1.0 - smoothstep(3.0, 9.0, abs(min(vJn.x, vJn.y) - 12.0)); // (thickest where they stand at the line)
  asph *= 1.0 - (0.08 + 0.14 * stopK) * (1.0 - 0.8 * smoothstep(45.0, 170.0, vDist)) * smoothstep(0.55 - 0.15 * stopK, 0.6, vn(vec2(lc * 1.6, along * 0.35))) * (1.0 - smoothstep(0.4, 0.9, abs(lc))) * (1.0 - plain);
  float mk = floor(along / 23.0), mh = hh(vec2(mk, cls + 3.0));
  if (survey) { vec2 g = floor(vPw.xz / 13.0); float h1 = hh(g + 61.0); if (h1 < 0.4) asph = coverOn(asph, vPw.xz - (g + 0.5 + (vec2(hh(g + 62.0), hh(g + 63.0)) - 0.5) * 0.8) * 13.0, h1 * 50.0, uDetOn.x); }
  else if (mh < 0.45) asph = coverOn(asph, vec2(x - (floor(mh * 7.0) - 3.0) * 0.6, along - (mk * 23.0 + 6.0 + mh * 10.0)), mh * 40.0, (1.0 - plain) * uDetOn.x);
  // drain grates in the gutter, both sides, every 25 m or so
  if (cls < 6.5 && hw > 2.5) {
    float gk = floor(along / 25.0), gh = hh(vec2(gk, cls + 31.0));
    float gx = abs(x) - (hw - 0.32);
    vec2 gp = vec2(gx, along - (gk * 25.0 + 6.0 + gh * 12.0 + (x > 0.0 ? 7.0 : 0.0)));
    vec2 fwg = vec2(fwx, fwa);
    float gr = box2(gp, vec2(-0.2, -0.42), vec2(0.2, 0.42), fwg) * (1.0 - plain);
    if (gr > 0.0) {
      float slot = band(fract(gp.y / 0.07), 0.5, 0.45, fwa / 0.07) * near(fwa, 0.07) * box2(gp, vec2(-0.15, -0.37), vec2(0.15, 0.37), fwg);
      asph = mix(asph, mix(vec3(0.33, 0.32, 0.31), vec3(0.06), slot), gr);
    }
  }
  float dj = min(vJn.x, vJn.y);
  bool box = dj < 5.0;                                  // inside the junction: no lane paint
  vec3 white = PAINT, yellow = vec3(0.85, 0.6, 0.12);
  float paint = 0.0; vec3 pc = white;
  bool major = cls < 2.5, mid = cls > 2.5 && cls < 4.5;
  if (!box && cls < 7.5) {
    if (major) { // the edge lines, dashed where a slip road merges in or leaves
      float e = band(abs(x), hw - 0.45, 0.15, fwx);
      if ((x < 0.0 ? vMg.x : vMg.y) < -0.5) e *= step(fract(along / 6.0), 0.5);
      paint = max(paint, e);
    }
    if (!oneway && (major || mid || (asia && cls < 5.5))) {
      if (am && cls > 0.5) { float yl = max(band(x, -0.13, 0.11, fwx), band(x, 0.13, 0.11, fwx)); if (yl > paint) { paint = yl; pc = yellow; } }
      else { float dash = major ? 1.0 : step(fract(along / 9.0), 0.33); paint = max(paint, band(x, 0.0, 0.15, fwx) * dash); }
    }
    // lane lines between same-direction lanes
    float f = (x + hw) / lw, i = floor(f + 0.5);
    bool centre = !oneway && abs(i - lanes * 0.5) < 0.1;
    if (i > 0.5 && i < lanes - 0.5 && !centre) paint = max(paint, band(f, i, 0.13 / lw, fwx / lw) * step(fract(along / 12.0), 0.33));
  }
  // zebra crossings just outside city junctions
  if (dense && cls > 1.5 && cls < 5.5 && dj > 5.0 && dj < 8.5 && abs(x) < hw - 0.3) {
    paint = max(paint, step(0.5, fract(x / 1.1 + 0.25)) * (1.0 - smoothstep(0.3, 0.6, fwx)));
    pc = white;
  }
  if (dense && cls > 1.5 && cls < 5.5 && dj > 8.9 && dj < 9.35) paint = max(paint, step(0.0, oneway ? 1.0 : -x)); // stop line
  // straight-ahead arrows in the lanes coming up to the stop line
  if (dense && cls > 1.5 && cls < 5.5 && dj > 12.0 && dj < 17.5 && lanes > 0.5) {
    float lcx = (floor((x + hw) / lw) + 0.5) * lw - hw;
    if (oneway || lcx < 0.0) {
      float a = dj - 12.0; // 0 at the tip, pointing at the junction
      float head = smoothstep(-fwa, fwa, a) * (1.0 - smoothstep(1.5 - fwa, 1.5 + fwa, a)) * (1.0 - smoothstep(-fwx, fwx, abs(lc) - a / 1.5 * 0.45));
      float shaft = smoothstep(1.5 - fwa, 1.5 + fwa, a) * (1.0 - smoothstep(5.0 - fwa, 5.0 + fwa, a)) * band(lc, 0.0, 0.18, fwx);
      paint = max(paint, max(head, shaft));
      pc = white;
    }
  }
  // Tokyo's side streets give way to the wider one: 止まれ in the lane coming up to the line
  if (asia && uDetOn.x > 0.5 && cls > 4.5 && cls < 7.5 && dj > 9.8 && dj < 15.2 && hw > 1.6) {
    float half_ = oneway ? 0.0 : -hw * 0.5, sx = x - half_;
    paint = max(paint, markAt(vec2(sx, dj), vec2(fwx, 0.0), vec2(0.0, fwidth(dj)), WEAR_TOMARE, vec2(0.0, 12.4), 0.0, vec2(min(hw * 0.95, 2.3), 5.0)).y);
    pc = white;
  }
  // the paint goes where the tyres run, and by its age: a crossing keeps nine tenths of it, the wheel paths lose more
  float wp = band(fl2, 0.27, 0.2, 0.06) + band(fl2, 0.73, 0.2, 0.06);
  float lost = 0.05 + 0.08 * ln + 0.14 * min(wp, 1.0) * smoothstep(0.2, 0.7, ln);
  paint *= 1.0 - under;
  vec3 road = paintOn(asph, pc, vPw.xz, paint, lost);
  // leaves blow into the gutters
  fallen(road, vPw.xz, (survey ? 0.3 : 0.1) + 1.1 * smoothstep(hw - 1.1, hw - 0.2, abs(x)) * (1.0 - plain), asia);
  alb = pow(road, vec3(2.2));
  if (lamps && cls < 6.5) {
    float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
    float lx = -side * (hw + 0.55);
    float dz = along - (k * 32.0 + 16.0);
    // (a highway's lamps stand high and light it from side to side: one pool runs on into the next, no row of spots,
    // and near you as well as far off)
    float pool = exp(-dz * dz / 50.0 - (x - lx) * (x - lx) / 18.0);
    if (cls < 1.5) pool = 0.3 + 0.32 * exp(-dz * dz / 110.0);
    rEmit = alb * vec3(1.0, 0.86, 0.68) * pool * uNight * 0.8 * (cls < 1.5 ? 0.55 + 0.45 * farPools() : farPools());
  }
  rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
}`;

// the ground's lean goes into the light at a quarter of its strength (a toon surface stays a painted plane, its grain
// only felt), and what shines of it catches the sun
const GROUND_LIGHT = `#include <normal_fragment_maps>
  normal = normalize(normal + mat3(viewMatrix) * vec3(gBend.x, 0.0, gBend.y) * 0.5);
  gSpec = gGloss;`;

// The wash over the crossing is drawn as a glow laid on top (lightPools.js), and at full strength that is a grey veil: it
// adds as much to a crack as to the paint beside it. So the ground takes most of that light itself, and the glow keeps a
// trace for whatever else stands under it. Called right after the glow has set its own strength and colour.
const WASH = { uWashP: { value: new THREE.Vector4() }, uWashC: { value: new THREE.Color(0, 0, 0) } };
const _at = new THREE.Vector3();
export function groundWash(pools) {
  const m = pools?.wash, w = m && pools.group.children.find((c) => c.material === m);
  if (!w) return;
  w.getWorldPosition(_at);
  WASH.uWashP.value.set(_at.x, _at.y, _at.z, m.opacity > 0.001 ? w.scale.x / 2 : 0);
  WASH.uWashC.value.copy(m.color).multiplyScalar(m.opacity * 2.9); // (asphalt gives back about a quarter of what falls on it)
  m.opacity *= 0.15;
}

export function roadMaterial(U, ramp, under) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: under ? -1 : -2, polygonOffsetUnits: under ? -2 : -4 });
  m.name = under ? 'osm-walk' : 'osm-road';
  return bind(m, U, (sh) => {
    Object.assign(sh.uniforms, detailUniforms(), WASH);
    vertexPatch(sh, 'attribute vec4 aRd; attribute vec2 aJn; attribute float aKind; attribute vec2 aMg; varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;', 'vRd = aRd; vJn = aJn; vRUv = uv; vKind = aKind; vMg = aMg;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${DETAIL_GLSL}\n${GROUND}\n${ROADS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  road(diffuseColor.rgb);')
      .replace('#include <normal_fragment_maps>', GROUND_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;')
      // (alpha 2 to 3: ground that mirrors the street when wet, and how hard it is; see InkShader)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = vKind > 1.5 ? 2.6 : 3.0;');
  });
}

// WHAT THE SURVEY PAINTED ON SHIBUYA'S ROADS (plateauWorker MARK): stripes, arrows, tactile strips, gutters, iron. They
// are flat pieces a hair over the asphalt with a colour each; that colour says which. The paint flakes off to the
// road's own asphalt (drawn here by the same rule at the same place, so there is no edge to it), and it all gets wet.
const MARKS = /* glsl */ `
varying vec3 vMk;
void groundMark(inout vec3 alb) {
  vec3 c = pow(vMk, vec3(1.0 / 2.2)); vec2 p = vPw.xz;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  if (mx > 0.85 && (mn > 0.7 || c.b > 0.05)) { // white and yellow paint (a tactile strip's yellow has no blue in it at all)
    vec3 g = asphaltAt(p, 0.0, CUT_TURN * p, 1.0);
    float w = washes(p + 50.0).y;
    c = paintOn(g, mn > 0.7 ? PAINT : vec3(0.86, 0.63, 0.14), p, 1.0, 0.035 + 0.17 * smoothstep(0.35, 0.95, w));
  } else if (mx > 0.85) { // tactile: domes on 30 cm plates
    vec2 b = fract(p / 0.06) - 0.5, t = 0.5 - abs(fract(p / 0.3) - 0.5); float fw = max(fwidth(p.x), fwidth(p.y));
    c = vec3(0.9, 0.68, 0.14) * (0.45 + 0.55 * washes(p).x);
    c *= 1.0 + (0.12 * (1.0 - smoothstep(0.2, 0.3, length(b + 0.06))) - 0.16 * (1.0 - smoothstep(0.24, 0.36, length(b - 0.05)))) * near(fw, 0.06);
    c *= 1.0 - 0.25 * (1.0 - smoothstep(0.012, 0.03 + fw / 0.3, min(t.x, t.y))) * near(fw, 0.2);
  } else if (mx > 0.6) { // the gutter's concrete, dark with what runs along it
    vec2 w = washes(p * 1.4 + 3.0); float k = surfNear(vDist, 24.0);
    c *= (0.35 + 0.65 * w.x) * (1.0 - 0.2 * smoothstep(0.45, 0.85, w.y));
    if (k > 0.01) { vec4 d = surfAt(SURF_CONCRETE, p, 2.4, k); c *= 1.0 + (d.a - 0.6) * 0.6 * k; gBend += d.xy * 1.2; }
    fallen(c, p, 1.1, true);
  } else { // iron: a chequer cast into it
    float fw = max(fwidth(p.x), fwidth(p.y));
    c *= 1.0 + 0.3 * (step(0.5, fract((p.x + p.y) / 0.05)) - 0.5) * near(fw, 0.05); gGloss = 0.3;
  }
  alb = pow(max(c, 0.0), vec3(2.2));
  wetGround(alb, 1.0);
  rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash());
}`;
export function groundMarkMaterial(U, ramp, opts, name) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts, vertexColors: false }); // (its colour goes by vMk: it is a label, not a tint)
  m.name = name;
  return bind(m, U, (sh) => {
    Object.assign(sh.uniforms, detailUniforms(), WASH);
    vertexPatch(sh, 'attribute vec3 color; varying vec3 vMk;', 'vMk = color;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${DETAIL_GLSL}\n${GROUND}\n${MARKS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  groundMark(diffuseColor.rgb);')
      .replace('#include <normal_fragment_maps>', GROUND_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 3.0;');
  });
}

// THE KERB KIT'S STONE AND IRON (kerbKit.js, on the map's streets). aKb: metres along the stretch, metres across the
// piece, and what it is: 0 kerb stone, 1 gutter, 2 grate, 3 rail
const KERB = /* glsl */ `
varying vec3 vKb; varying vec3 vMk;
void kerb(inout vec3 alb) {
  float kd = floor(vKb.z + 0.5), u = vKb.x, v = vKb.y; vec2 p = vPw.xz;
  vec3 c = pow(vMk, vec3(1.0 / 2.2));
  float fu = fwidth(u);
  if (kd < 1.5) {
    float L = kd < 0.5 ? 0.6 : 2.0, id = floor(u / L), e = (0.5 - abs(fract(u / L) - 0.5)) * L;
    vec2 w = washes(p * 1.4 + 3.0); float k = surfNear(vDist, 24.0), r = hh(vec2(id, floor(p.x * 0.1)));
    c *= (0.4 + 0.6 * w.x) * (1.0 + 0.14 * (r - 0.5) * near(fu, 0.4));
    c *= 1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.01 + fu, e)) * near(fu, 0.15); // the joint between two
    if (kd < 0.5) c = mix(c, c * vec3(0.5, 0.49, 0.5), smoothstep(0.62, 0.72, vn(vec2(u * 1.1, v * 14.0)) * 0.75 + 0.25 * w.y) * step(v, 0.0) * 0.8); // where tyres have rubbed its face
    else { c *= 1.0 - 0.22 * smoothstep(0.4, 0.8, w.y); fallen(c, p, 1.2, false); }
    if (k > 0.01) { vec4 d = surfAt(SURF_CONCRETE, p + vPw.y, 2.4, k); c *= 1.0 + (d.a - 0.6) * 0.6 * k; gBend += d.xy; }
  } else if (kd < 2.5) { // the grate: an iron frame, bars across the gutter, the dark between
    float bar = 1.0 - band(fract(u / 0.05), 0.5, 0.55, fu / 0.05) * near(fu, 0.05) * step(abs(v), 0.14) * step(abs(u), 0.26);
    c = mix(vec3(0.05, 0.05, 0.06), vec3(0.36, 0.35, 0.34), bar); gGloss = 0.3 * bar;
  }
  alb = pow(max(c, 0.0), vec3(2.2));
  if (kd < 2.5) { wetGround(alb, 0.8); rEmit += alb * (vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9 + screenWash()); }
}`;
export function kerbMaterial(U, ramp, name = 'osm-kit') {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.name = name;
  return bind(m, U, (sh) => {
    Object.assign(sh.uniforms, detailUniforms(), WASH);
    vertexPatch(sh, 'attribute vec3 color; attribute vec3 aKb; varying vec3 vKb; varying vec3 vMk;', 'vMk = color; vKb = aKb;');
    clearWays(sh, 'aKb.z > 2.5'); // (its railing opens at a station's stair and crossing)
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${DETAIL_GLSL}\n${GROUND}\n${KERB}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  kerb(diffuseColor.rgb);')
      .replace('#include <normal_fragment_maps>', GROUND_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;');
  });
}
