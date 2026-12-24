import * as THREE from 'three';
import { LAMP_POOLS, COMMON, vertexPatch, bind } from './common.js';

// ------------------------------------------------------------------ roads, sidewalks, paths, rail
const ROADS = /* glsl */ `
varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;
vec3 rEmit = vec3(0.0);
void roadDry(inout vec3 alb);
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
    float dens = min(1.0, (lv + pt) * (0.1 + 1.3 * smoothstep(0.3, 0.8, clump)));
    if (hh(cid) > dens) continue;
    bool petal = hh(cid + 4.4) * (lv + pt) < pt;
    vec2 d = f - (vec2(hh(cid + 1.3), hh(cid + 2.1)) - 0.5) * 0.45;
    float a = hh(cid + 3.7) * 6.283;
    d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    float sz = petal ? 0.1 : 0.17 + 0.12 * hh(cid + 5.5); // in cell units (0.28 m)
    float e = length(d / vec2(sz, sz * (petal ? 0.75 : 0.55)));
    float m = 1.0 - smoothstep(0.85, 1.0 + fwidth(e), e);
    float hc = hh(cid + 6.1);
    vec3 col = petal ? vec3(1.0, 0.8, 0.86) : hc < 0.35 ? vec3(0.92, 0.5, 0.12) : hc < 0.7 ? vec3(0.96, 0.78, 0.18) : vec3(0.62, 0.32, 0.12);
    col *= 1.0 - 0.25 * step(abs(d.y), 0.012) * (petal ? 0.0 : 1.0); // a leaf's midrib
    c = mix(c, col, m * (1.0 - farK));
  }
}
// WET ROADS: after rain (and with a light sheen on any city night) the asphalt darkens and puddles gather in
// the dips; the puddles mirror the sky by angle and smear every street light into a long streak towards you
void road(inout vec3 alb) {
  roadDry(alb);
  if (uWet < 0.01) return;
  float kd = floor(vKind + 0.5);
  float hard = kd > 1.5 ? 0.6 : 1.0;                           // pavements and setts drain better
  float pd = vn(vPw.xz * 0.16) * 0.65 + vn(vPw.xz * 0.6) * 0.35;
  float puddle = smoothstep(0.7 - 0.12 * uWet, 0.75 - 0.1 * uWet, pd) * uWet * hard;
  float damp = uWet * hard;
  alb *= mix(1.0, 0.5, damp) * mix(1.0, 0.4, puddle);
  vec3 V = normalize(cameraPosition - vPw);
  float fres = 0.04 + 0.6 * pow(1.0 - max(V.y, 0.0), 5.0);
  vec3 sky = mix(uSkyH, uSkyZ, 0.35);
  float k = max(puddle, damp * 0.4);
  rEmit = rEmit * (1.0 + 0.5 * k) + sky * fres * k * mix(0.22, 0.05, uNight);
  // by day the puddles are dark little mirrors: near you they show the dark ground, far down the street (at a
  // grazing angle) they catch the bright sky
  float fg = pow(1.0 - max(V.y, 0.0), 4.0);
  rEmit += sky * 0.7 * max(puddle, damp * 0.25) * (0.02 + 0.9 * fg) * (1.0 - uNight);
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
// the estimated pools are only for the distance, beyond the real lamps the view tracks
float farPools() { return smoothstep(55.0, 75.0, vDist); }
// the water's still level at a cell of its grid (earthWater.js surfData)
uniform sampler2D uQH; uniform float uQRef; uniform vec2 uQA, uQT; uniform mat2 uQJi;
float quayLv(ivec2 i) { vec4 t = texelFetch(uQH, i, 0); return uQRef + (floor(t.r * 255.0 + 0.5) * 65536.0 + floor(t.g * 255.0 + 0.5) * 256.0 + floor(t.b * 255.0 + 0.5) - 8388608.0) / 64.0; } // (as waterShaders.js dec)
void roadDry(inout vec3 alb) {
  // (whole numbers, the same at every corner, but interpolated they come out a hair off: 3.99999 for 4 flipped the
  // flags and the hashes below from pixel to pixel, a black speckle over the asphalt and holes in its paint)
  float cls = floor(vRd.x + 0.5), hw = vRd.y, lanes = floor(vRd.z + 0.5), fl = floor(vRd.w + 0.5);
  bool oneway = mod(fl, 2.0) > 0.5, am = mod(floor(fl / 2.0), 2.0) > 0.5, dense = mod(floor(fl / 4.0), 2.0) > 0.5, asia = fl > 7.5;
  float along = vRUv.y;
  float kd = floor(vKind + 0.5);
  float fwa = fwidth(along);
  // street-light pools at night, matching where the lamps / poles stand (every 32 m)
  float k = floor(along / 32.0);
  bool poles = (asia || am) && cls > 3.5 && cls < 6.5;
  bool lamps = (dense && cls < 5.5) || cls < 2.5 || poles;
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
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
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
    vec3 pave = vec3(0.62, 0.6, 0.56);
    vec2 t = vPw.xz / 0.6; // laid in world space: where sidewalks meet or overlap at a corner the paving runs on unbroken
    float joints = max(band(fract(t.x), 0.0, 0.06, fwidth(t.x)), band(fract(t.y), 0.0, 0.06, fwidth(t.y))) * (1.0 - smoothstep(0.1, 0.4, fwidth(t.y)));
    pave *= 0.94 + 0.08 * hh(floor(t)) - 0.12 * joints;
    pave = mix(pave, vec3(0.76, 0.75, 0.72), step(u, 0.3));     // kerb stones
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
        pave *= 1.0 - 0.32 * (1.0 - smoothstep(sg - fr, sg + fr, r)) * near(fr, 0.02);
      }
    }
    // a damp stain or two under the drips and bins
    pave *= 1.0 - 0.07 * smoothstep(0.62, 0.8, vn(vPw.xz * 0.45 + 3.1));
    fallen(pave, vPw.xz, 0.5 + 0.8 * smoothstep(1.5, 0.3, u), asia);
    pave *= 1.0 - 0.35 * band(u, 0.0, 0.08, fwu);          // the kerb's shadow line
    alb = pow(pave, vec3(2.2));
    if (lamps) {
      float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
      float dz = along - (k * 32.0 + 16.0);
      rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 45.0 - (u - 0.6) * (u - 0.6) / 8.0) * uNight * 0.7 * farPools();
    }
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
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
    alb = pow(mix(sett, stone, edge), vec3(2.2));
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
    return;
  }
  if (kd > 1.5) { // ---- footpath / track: pale concrete slabs
    alb = vec3(0.66, 0.64, 0.6) * (0.95 + 0.08 * vn(vPw.xz * 0.8));
    alb *= 1.0 - 0.1 * band(fract(along / 1.5), 0.0, 0.04, fwa / 1.5);
    fallen(alb, vPw.xz, 1.0, asia);
    alb = pow(alb, vec3(2.2));
    rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
    return;
  }
  if (kd > 0.5) { // ---- rail: ballast, sleepers, two steel rails
    alb = vec3(0.42, 0.39, 0.36) * (0.85 + 0.25 * vn(vPw.xz * 6.0));
    alb = mix(alb, vec3(0.3, 0.24, 0.2), band(fract(along / 0.65), 0.5, 0.35, fwa / 0.65) * step(abs(x), 1.25));
    alb = mix(alb, vec3(0.6, 0.6, 0.62), max(band(x, -0.72, 0.08, fwx), band(x, 0.72, 0.08, fwx)));
    alb = pow(alb, vec3(2.2));
    return;
  }
  // ---- asphalt: pale grey, patched, with tyre-polished lanes
  // under another road (one merging in, crossing at a shallow angle, the other half of a dual carriageway): how far
  // in from each edge; this road's own paint (lines, crossings, gutter, drains) fades out there
  float under = max(vMg.x > 0.01 ? 1.0 - smoothstep(vMg.x - 0.4, vMg.x, x + hw) : 0.0, vMg.y > 0.01 ? 1.0 - smoothstep(vMg.y - 0.4, vMg.y, hw - x) : 0.0);
  // there, and inside a junction box, it is plain asphalt (only what is laid in world space): where two ribbons
  // overlap they then look the same, whichever one the depth test picks far away
  float plain = max(under, 1.0 - smoothstep(4.0, 5.0, min(vJn.x, vJn.y)));
  vec3 asph = vec3(0.52, 0.53, 0.56) * (0.94 + 0.08 * vn(vPw.xz * 0.35) + 0.05 * vn(vPw.xz * 3.0));
  float lw = 2.0 * hw / max(lanes, 1.0);
  float fl2 = fract((x + hw) / lw);
  asph *= 1.0 - 0.05 * (band(fl2, 0.27, 0.12, fwx / lw) + band(fl2, 0.73, 0.12, fwx / lw)) * (1.0 - plain);
  if (dense && cls < 6.5) asph = mix(asph, vec3(0.5, 0.5, 0.5), step(hw - 0.35, abs(x)) * (1.0 - plain) * step(-0.5, x < 0.0 ? vMg.x : vMg.y)); // concrete gutter (none where a slip road joins)
  // oil stains down the middle of each lane, and a round manhole cover now and then
  float lc = (fract((x + hw) / lw) - 0.5) * lw;
  asph *= 1.0 - 0.1 * smoothstep(0.55, 0.75, vn(vec2(lc * 1.6, along * 0.35))) * (1.0 - smoothstep(0.4, 0.9, abs(lc))) * (1.0 - plain);
  float mk = floor(along / 23.0), mh = hh(vec2(mk, cls + 3.0));
  if (mh < 0.45) {
    vec2 mp = vec2(x - (floor(mh * 7.0) - 3.0) * 0.6, along - (mk * 23.0 + 6.0 + mh * 10.0));
    float r = length(mp), fr = fwidth(r);
    float cover = 1.0 - smoothstep(0.34 - fr, 0.34 + fr, r);
    vec3 iron = vec3(0.34, 0.33, 0.33) * (0.85 + 0.25 * step(0.5, fract((mp.x + mp.y) * 6.0)));
    iron *= 1.0 - 0.45 * band(r, 0.3, 0.035, fr);
    asph = mix(asph, iron, cover * (1.0 - plain));
  }
  // cracks, and the black tar that seals them: wandering lines over older stretches
  {
    vec2 cp = vPw.xz;
    float n = vn(cp * 0.55 + vec2(vn(cp * 1.9), vn(cp * 1.9 + 7.0)) * 0.9);
    float old = smoothstep(0.66, 0.8, vn(cp * 0.07 + 13.0)) * (asia ? 0.35 : 1.0); // Tokyo keeps its roads tidy
    float fn = fwidth(n);
    float crack = (1.0 - smoothstep(0.003, 0.003 + fn, abs(n - 0.5))) * near(fn, 0.006);
    float seal = (1.0 - smoothstep(0.006, 0.006 + fn, abs(n - 0.5))) * smoothstep(0.5, 0.65, vn(cp * 0.2 + 5.0)) * near(fn, 0.012);
    asph = mix(asph, vec3(0.3, 0.3, 0.32), max(seal * 0.5, crack * 0.4) * old * near(max(fwx, fwa), 0.05)); // close up only
  }
  // patch repairs: darker, newer rectangles cut into a lane, outlined by their seams
  {
    float pk = floor(along / 19.0), ph = hh(vec2(pk, cls + 21.0));
    if (ph < (asia ? 0.08 : 0.18)) {
      float pl = 0.9 + ph * 8.0, pw = 0.5 + hh(vec2(pk, 2.0)) * 0.9;
      vec2 pp = vec2(lc + (hh(vec2(pk, 4.0)) - 0.5) * 0.6, along - (pk * 19.0 + 4.0 + ph * 20.0));
      vec2 fwp = vec2(fwx, fwa);
      float pt = box2(pp, vec2(-pw, -pl), vec2(pw, pl), fwp);
      float seam = pt - box2(pp, vec2(-pw + 0.06, -pl + 0.06), vec2(pw - 0.06, pl - 0.06), fwp);
      asph = mix(asph, asph * 0.9, pt * (1.0 - plain));
      asph = mix(asph, vec3(0.32), seam * 0.45 * (1.0 - plain));
    }
  }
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
  vec3 white = vec3(0.86), yellow = vec3(0.86, 0.6, 0.08);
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
  // the paint wears through where the tyres run: crossings and arrows go patchy in the wheel paths
  float wp = band(fl2, 0.27, 0.2, fwx / lw) + band(fl2, 0.73, 0.2, fwx / lw);
  paint *= 1.0 - 0.55 * min(wp, 1.0) * smoothstep(0.3, 0.7, vn(vPw.xz * 2.3)) * near(fwx, 0.1);
  // worn paint
  paint *= 0.8 + 0.2 * vn(vPw.xz * 1.7);
  paint *= 1.0 - under;
  vec3 road = mix(asph, pc, paint);
  // leaves blow into the gutters
  fallen(road, vPw.xz, 0.25 + 1.0 * smoothstep(hw - 1.4, hw - 0.2, abs(x)) * (1.0 - plain), asia);
  alb = pow(road, vec3(2.2));
  if (lamps && cls < 6.5) {
    float side = poles ? 1.0 : (mod(k, 2.0) > 0.5 ? 1.0 : -1.0);
    float lx = -side * (hw + 0.55);
    float dz = along - (k * 32.0 + 16.0);
    rEmit = alb * vec3(1.0, 0.86, 0.68) * exp(-dz * dz / 50.0 - (x - lx) * (x - lx) / 18.0) * uNight * 0.8 * farPools();
  }
  rEmit += alb * vec3(1.0, 0.82, 0.6) * lampPools() * uNight * 0.9;
}`;

export function roadMaterial(U, ramp, under) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: under ? -1 : -2, polygonOffsetUnits: under ? -2 : -4 });
  m.name = under ? 'osm-walk' : 'osm-road';
  return bind(m, U, (sh) => {
    vertexPatch(sh, 'attribute vec4 aRd; attribute vec2 aJn; attribute float aKind; attribute vec2 aMg; varying vec4 vRd; varying vec2 vJn; varying vec2 vRUv; varying float vKind; varying vec2 vMg;', 'vRd = aRd; vJn = aJn; vRUv = uv; vKind = aKind; vMg = aMg;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON}\n${ROADS}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  road(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += rEmit;')
      // (alpha 2 to 3: ground that mirrors the street when wet, and how hard it is; see InkShader)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = vKind > 1.5 ? 2.6 : 3.0;');
  });
}
