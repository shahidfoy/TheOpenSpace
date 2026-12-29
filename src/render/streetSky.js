import { NOISE } from './shaders.js';
import { AIR_GLSL } from './osm/shading/common.js';

// ONE COLOUR KEY PER PLACE. A city is known by its air before its buildings: what the shade leans to, what hangs over
// the rooftops at night, which colours are let shout. Read by the view (earthView.js: fill, haze, sky) and the grade
// (post.js). The day's numbers multiply the street's own light, the night's are the colours themselves.
//  shade, sun, haze: the day's. fillN, hazeN, glowN: the night's fill, its haze, and the street's lights in it low down
//  sh / hi: what the grade adds to shadows and highlights by day, shN / hiN after dark (display colour)
//  a1, a2: the two hues it lets sing; quiet: how far it holds the others back
const KEYS = {
  // blue with a little violet in it, orange and hot pink (the violet is for the clouds and the lit air: with it in the
  // fill as well the whole street went purple)
  shibuya: { shade: [1, 1, 1.02], sun: [1, 1, 1], haze: [0.97, 0.99, 1.05], fillN: [0.165, 0.2, 0.385], hazeN: [0.115, 0.155, 0.43], glowN: [0.17, 0.085, 0.13],
    sh: [-0.012, 0.004, 0.03], hi: [0.02, 0.008, -0.012], shN: [-0.006, 0.0, 0.04], hiN: [0.03, -0.004, 0.012], a1: [1, 0.42, 0.1], a2: [1, 0.15, 0.6], quiet: 0.06 },
  // slate and dove grey, amber; after dark deep blue, and all the warmth in its windows and lamps
  paris: { shade: [1.12, 0.99, 1.06], sun: [1, 0.96, 0.88], haze: [1.08, 1.02, 1.02], fillN: [0.15, 0.135, 0.225], hazeN: [0.135, 0.115, 0.31], glowN: [0.42, 0.21, 0.06],
    sh: [0.002, 0.0, 0.022], hi: [0.035, 0.018, -0.03], shN: [-0.004, 0.0, 0.028], hiN: [0.045, 0.018, -0.035], a1: [1, 0.62, 0.15], a2: [0.45, 0.6, 1], quiet: 0.2 },
  // steel and verdigris, brick and signal red; after dark a deep violet between the towers, warm windows against it
  newyork: { shade: [0.95, 1.0, 1.02], sun: [1, 0.98, 0.93], haze: [0.9, 1.0, 0.97], fillN: [0.14, 0.135, 0.255], hazeN: [0.165, 0.1, 0.4], glowN: [0.3, 0.11, 0.16],
    sh: [-0.028, 0.012, 0.016], hi: [0.026, 0.02, -0.022], shN: [0.002, -0.006, 0.026], hiN: [0.04, 0.008, -0.012], a1: [1, 0.2, 0.12], a2: [1, 0.75, 0.15], quiet: 0.16 },
  // pewter and rain, post-box red
  london: { shade: [0.96, 0.99, 1.02], sun: [1, 0.97, 0.9], haze: [0.98, 1.0, 1.0], fillN: [0.165, 0.17, 0.255], hazeN: [0.155, 0.155, 0.3], glowN: [0.22, 0.135, 0.08],
    sh: [-0.008, 0.004, 0.018], hi: [0.028, 0.014, -0.022], shN: [-0.004, -0.002, 0.026], hiN: [0.04, 0.01, -0.02], a1: [1, 0.15, 0.15], a2: [0.3, 0.55, 1], quiet: 0.18 },
  // anywhere else
  open: { shade: [1, 1, 1], sun: [1, 1, 1], haze: [1, 1, 1], fillN: [0.17, 0.21, 0.365], hazeN: [0.13, 0.165, 0.38], glowN: [0.22, 0.11, 0.06],
    sh: [-0.012, 0.008, 0.03], hi: [0.02, 0.01, -0.015], shN: [0, -0.002, 0.034], hiN: [0.03, 0.006, -0.01], a1: [1, 0.45, 0.12], a2: [0.2, 0.75, 1], quiet: 0.06 },
  // down in a station: cool, bright and even, no street in it
  station: { shade: [1, 1, 1], sun: [1, 1, 1], haze: [1, 1, 1], fillN: [0.15, 0.17, 0.21], hazeN: [0.18, 0.21, 0.27], glowN: [0, 0, 0],
    sh: [-0.01, 0.006, 0.014], hi: [0, 0.004, 0.004], shN: [-0.01, 0.006, 0.014], hiN: [0, 0.004, 0.004], a1: [1, 0.45, 0.12], a2: [0.2, 0.75, 1], quiet: 0.04 },
};
// where each holds: [lat, lon, how many degrees round it, key]; the rest of a region leans half way to its great city
const CITIES = [[35.67, 139.72, 0.35, 'shibuya'], [48.857, 2.345, 0.3, 'paris'], [40.74, -73.97, 0.35, 'newyork'], [51.51, -0.12, 0.35, 'london']];
export function placeKey(lat, lon) {
  for (const [a, o, r, k] of CITIES) if (Math.hypot(lat - a, (lon - o) * Math.cos(a * 0.01745)) < r) return [k, 1];
  if (lat > 20 && lat < 46 && lon > 100 && lon < 146) return ['shibuya', 0.5];
  if (lat > 49.5 && lat < 59 && lon > -11 && lon < 2) return ['london', 0.6];
  if (lat > 35 && lat < 62 && lon > -10 && lon < 32) return ['paris', 0.5];
  if (lat > 24 && lat < 50 && lon > -126 && lon < -66) return ['newyork', 0.5];
  return ['open', 1];
}
// eases `cur` (made on the first call) toward the key of where you are, over a couple of seconds
export function easeKey(cur, [name, w], dt) {
  const A = KEYS.open, B = KEYS[name], k = cur ? 1 - Math.exp(-dt * 1.8) : 1;
  cur ||= {};
  for (const f in A) {
    if (f === 'quiet') { const v = A[f] + (B[f] - A[f]) * w; cur[f] = (cur[f] ?? v) + (v - (cur[f] ?? v)) * k; continue; }
    const c = (cur[f] ||= [0, 0, 0]);
    for (let i = 0; i < 3; i++) { const v = A[f][i] + (B[f][i] - A[f][i]) * w; c[i] += (v - c[i]) * k; }
  }
  return cur;
}

// Street level: a clear blue that deepens overhead, and fair-weather cumulus as a background painter puts it in: a few
// heaps of round puffs on flat bases, small and low far away, big and high near you, in three tones (sunlit, turning,
// shade) cut cleanly against each other. They stand round the horizon and drift slowly; each puff is lit as a ball by the
// real sun, so they turn from white to backlit shapes as you look round. (A marched layer of cloud 1.3 km up, which is
// what was here, only ever showed its smeared underside from a street.) Under a cloudy sky they give way to that marched
// deck. The lowest sky takes the haze's own colour, so far roofs melt into it.
export const SKY_FRAG = /* glsl */ `
uniform vec3 uSun; uniform float uAlt; uniform float uDay;
uniform float uLow; uniform float uFlat; uniform float uCov; uniform float uTime; uniform float uAgl; uniform float uUnder; uniform float uSteps; uniform vec2 uCloudP; uniform vec3 uSunCol; uniform float uTwi; uniform float uCity;
uniform vec3 uHazeC; uniform vec3 uGlowN; // the street's haze, and what the city throws up at its night sky
varying vec3 vP;
${AIR_GLSL}
${NOISE}
const float CB = 1300.0, CT = 2900.0;
vec2 cloudK = vec2(0.0); // what the clouds in this direction come to: how sunlit, how high up their heap
float cdens(vec3 p){
  float h = (p.y - CB) / (CT - CB);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = vec3(p.x + uTime * 6.0, p.y * 1.3, p.z + uTime * 2.0);
  float b = noise(q / 3400.0) * 0.56 + noise(q / 1250.0 + 3.1) * 0.29 + noise(q / 420.0 + 7.3) * 0.15;
  // flat bases, tops that round off and narrow
  float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.25, 1.0, h));
  return clamp((b - (0.8 - 0.42 * uCov) - (1.0 - prof) * 0.22) * 5.0, 0.0, 1.0);
}
// a cloudy sky's deck, marched through (how much of the sky it covers; cloudK: its light and height)
float marched(vec3 d, vec3 L){
  if (d.y < 0.012 || uAgl > CB) return 0.0;
  float t0 = (CB - uAgl) / d.y, t1 = min((CT - uAgl) / d.y, t0 + 9000.0);
  if (t0 > 60000.0) return 0.0;
  float dt = (t1 - t0) / uSteps;
  float jit = 0.5 + 0.6 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5); // interleaved gradient: even, not speckled
  float T = 1.0, lit = 0.0, hgt = 0.0;
  for (int i = 0; i < 28; i++) {
    if (float(i) >= uSteps || T < 0.03) break;
    float t = t0 + (float(i) + jit) * dt;
    vec3 p = vec3(uCloudP.x, uAgl, uCloudP.y) + d * t;
    float den = cdens(p);
    if (den <= 0.0) continue;
    float od = cdens(p + L * 140.0) + cdens(p + L * 380.0) + cdens(p + L * 800.0);
    float h = (p.y - CB) / (CT - CB), a = 1.0 - exp(-den * 0.018 * dt);
    lit += T * a * (exp(-od * 0.9) * 0.8 + 0.35 * h);
    hgt += T * a * h;
    T *= 1.0 - a;
  }
  float cv = 1.0 - T;
  cloudK = vec2(lit, hgt) / max(cv, 1e-3);
  cloudK.x = cloudK.x * 1.25 - 0.2; // (onto the heaps' scale)
  return smoothstep(0.22, 0.6, cv) * (1.0 - smoothstep(9000.0, 34000.0, t0)); // far clouds melt into the haze
}
float h1(float a, float b){ return hash(vec3(a + 0.5, b + 0.25, 3.7)); }
// small round lobes, the cauliflower of a cumulus: 1 at each one's middle
float billow(vec2 p){
  vec2 i = floor(p); float b = 9.0;
  for (int a = -1; a < 2; a++) for (int c = -1; c < 2; c++) {
    vec2 g = i + vec2(a, c), q = g + 0.1 + 0.8 * vec2(h1(g.x, g.y), h1(g.y + 7.0, g.x)) - p;
    b = min(b, dot(q, q));
  }
  return 1.0 - sqrt(b);
}
// the painted heaps: how much of the sky they cover here (cloudK: their light and height)
float heaps(vec3 d, vec3 L){
  float cv = 0.0, az = atan(d.x, -d.z), el = asin(clamp(d.y, -1.0, 1.0)), ce = cos(el), px = fwidth(el); // (px: taken here, not in the loop, where neighbours can part ways)
  vec3 lv = vec3(dot(vec3(cos(az), 0.0, sin(az)), L), dot(vec3(-d.y * sin(az), ce, d.y * cos(az)), L), -dot(d, L)); // the sun, as this patch of sky sees it
  for (int j = 0; j < 3; j++) {
    // how many round the horizon, the share of those places filled, their size, their base's height and its spread
    vec4 A = j == 0 ? vec4(11.0, 0.8, 0.175, 0.03) : j == 1 ? vec4(7.0, 0.7, 0.275, 0.09) : vec4(4.0, 0.6, 0.44, 0.3);
    float bv = j == 0 ? 0.05 : j == 1 ? 0.1 : 0.2, fj = float(j);
    float w = 6.2831853 / A.x, a = az + uTime * (0.0002 + 0.00015 * fj) + fj * 1.3 + 20.0 * w, id = floor(a / w), m = mod(id, A.x) + fj * 31.0;
    if (h1(m, 1.0) > A.y * (0.6 + 0.9 * uCov)) continue;
    float sz = A.z * mix(0.7, 1.15, h1(m, 2.0));
    vec2 p = vec2((a - (id + 0.5 + (h1(m, 4.0) - 0.5) * 0.1) * w) * mix(1.0, ce, 0.7), el - A.w - bv * h1(m, 3.0)) / sz;
    if (abs(p.x) > 1.5 || p.y < -0.25 || p.y > 1.4) continue;
    float n1 = noise(vec3(p * 4.2 + vec2(m, 0.0), m * 1.7 + uTime * 0.004)) - 0.5, n3 = noise(vec3(p * 25.0 + vec2(m, 0.0), m * 3.1)) - 0.5;
    p += vec2(n1, noise(vec3(p.x * 5.0 + 9.0, p.y * 5.0 + m, m)) - 0.5) * 0.07 + n3 * 0.012;
    float lobe = billow(p * 7.0 + vec2(m, m * 0.3)), bl = (lobe - 0.5) * 0.1;
    float sw = 1e-6, sk = 0.0, top = -9.0, pk = (h1(m, 5.0) - 0.5) * 0.36;
    for (int i = 0; i < 9; i++) { // nine puffs along the base, piled highest near the middle
      float fi = float(i), u = fi * 0.25 - 1.0, r0 = h1(m, 10.0 + fi), r1 = h1(m, 30.0 + fi), e0 = (u - pk) / 1.25, env = sqrt(max(0.0, 1.0 - e0 * e0));
      float r = (0.17 + 0.23 * r0) * (0.45 + 0.65 * env), cy = r * 0.35 + env * env * (0.06 + 0.62 * r0 * ((i & 1) == 1 ? 1.0 : 0.55));
      vec2 q = (p - vec2(u * 0.95 + (r1 - 0.5) * 0.16, cy)) / r;
      float q2 = dot(q, q);
      top = max(top, (1.0 - sqrt(q2)) * r + bl);
      if (q2 < 1.0) { float z = sqrt(1.0 - q2), k = exp((z * r - cy * 0.45 + r1 * 0.1) * 16.0) * (1.0 - q2); sw += k; sk += k * dot(vec3(q, z), lv); }
    }
    float fw = px / sz + 0.004; // (a clean edge, a pixel or two soft)
    float c = smoothstep(0.0, 0.012 + fw, top) * smoothstep(-0.01, 0.02 + fw, p.y + n1 * 0.05) * smoothstep(0.0, 0.1, el);
    cloudK = mix(cloudK, vec2(sk / sw * 0.6 + 0.55 * (p.y - 0.16) + 0.14 + 0.28 * (lobe - 0.45), p.y), c);
    cv = 1.0 - (1.0 - cv) * (1.0 - c);
  }
  return cv;
}
// the clouds' colour, and how much of the sky shows through them (in alpha)
vec4 cloudLayer(vec3 d, vec3 L, vec3 amb, vec3 sun){
  float deck = smoothstep(0.5, 0.7, uCov), cv = 0.0;
  if (deck < 0.99) cv = heaps(d, L) * (1.0 - deck);
  if (deck > 0.01) { vec2 k = cloudK; float c = marched(d, L) * deck; cloudK = mix(k, cloudK, c / max(c + cv, 1e-3)); cv = max(cv, c); }
  vec3 hi = amb * 0.32 + uSunCol * sun * 0.82, md = mix(amb, hi, 0.5);
  vec3 c = mix(mix(amb, md, smoothstep(0.12, 0.18, cloudK.x)), hi, smoothstep(0.42, 0.48, cloudK.x));
  return vec4(c * cv, 1.0 - cv);
}
void main(){
  vec3 d = normalize(vP), L = normalize(uSun);
  float thin = smoothstep(15000.0, 75000.0, uAlt); // above ~75 km the sky is black
  float el = d.y;
  // (street level: blue overhead, not the pale cyan it once was all over: with no depth in it the sky read as paper
  // behind the roofs. Pale only toward the horizon)
  vec3 zenith = mix(mix(vec3(0.09, 0.26, 0.72), vec3(0.13, 0.36, 0.74), uLow), vec3(0.0), thin);
  vec3 horizon = mix(mix(vec3(0.62, 0.76, 0.95), vec3(0.6, 0.81, 0.92), uLow), vec3(0.18, 0.35, 0.75), thin);
  float h = pow(1.0 - clamp(el + 0.05, 0.0, 1.0), mix(3.0, 3.6, uLow));
  vec3 col = mix(zenith, horizon, h);
  float sunEl = L.y;
  float dusk = smoothstep(0.25, 0.0, abs(sunEl)) * (1.0 - thin);
  float toward = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(L.x, 0.0, L.z))), 0.0), 3.0);
  col = mix(col, vec3(1.0, 0.45, 0.18), dusk * h * (0.35 + 0.65 * toward) * 0.85);
  // golden hour: a broad peach wash up the sky, warmest toward the sun, rose away from it (street level)
  float gold = uLow * (1.0 - smoothstep(0.1, 0.3, sunEl)) * smoothstep(-0.08, 0.02, sunEl) * (1.0 - uFlat);
  col = mix(col, mix(vec3(0.86, 0.56, 0.58), vec3(1.0, 0.63, 0.34), toward), gold * pow(1.0 - clamp(el, 0.0, 1.0), 1.6) * (0.62 + 0.28 * toward));
  // the glow round the sun: in the streets a small one, or a white hole hangs over the roofs at noon
  float sd = max(dot(d, L), 0.0);
  col += vec3(1.0, 0.85, 0.6) * mix(pow(sd, 60.0) * 0.8, pow(sd, 420.0) * 0.6 + pow(sd, 24.0) * 0.1, uLow) * (1.0 - thin * 0.7);
  // overcast (street level): the blue goes to a pale, even grey before the cloud deck is drawn over it
  col = mix(col, mix(vec3(0.5, 0.53, 0.58), vec3(0.72, 0.74, 0.77), h), uFlat * 0.85);
  // the lowest sky is the street's haze (hazeCol: warmer toward the sun), so the last roofs stand in the same air
  col = mix(col, hazeCol(uHazeC / max(uDay, 0.15), d), uLow * 0.8 * (1.0 - smoothstep(0.0, 0.16, el)));
  vec4 cl = vec4(0.0, 0.0, 0.0, 1.0);
  if (uLow > 0.01) cl = cloudLayer(d, L, mix(vec3(0.42, 0.56, 0.76), vec3(0.52, 0.38, 0.56), gold), mix(vec3(1.0), vec3(1.0, 0.8, 0.56), gold));
  col = mix(col, col * cl.a + cl.rgb, uLow);
  col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.96, 0.98, 1.02), uFlat * 0.6);
  col *= uDay;
  float a = uDay * (1.0 - thin * 0.92);
  // night down in the streets: deep navy overhead and, over a city, a violet glow of its own lights low down
  // (the stars still show, except through cloud)
  // (cut to clean painted shapes after dark: no soft fringe to show the ray steps)
  float nt = uLow * (1.0 - uDay), cover = 1.0 - cl.a;
  vec3 ng = mix(vec3(0.012, 0.02, 0.06), mix(vec3(0.03, 0.04, 0.09), uGlowN, uCity), h);
  ng = mix(ng, uHazeC, 0.6 * uCity * (1.0 - smoothstep(0.0, 0.14, el)));
  // the blue hour: a rose band where the sun went down, through violet, to a clear blue overhead
  vec3 bh = mix(vec3(0.06, 0.13, 0.36), vec3(0.3, 0.2, 0.46), 1.0 - smoothstep(0.12, 0.5, el));
  bh = mix(bh, mix(vec3(0.5, 0.24, 0.44), vec3(0.95, 0.4, 0.38), toward), (1.0 - smoothstep(0.0, 0.24, el)) * (0.55 + 0.45 * toward));
  ng = mix(ng, bh, uTwi * (1.0 - 0.7 * uFlat));
  // clouds are dark shapes against the last light, and faintly lit from below once a city's lights take over
  // (over a city their flat bases take its colour, in one clean step, and the tops stay dark)
  float base = 1.0 - smoothstep(0.16, 0.24, cloudK.y + 0.12 * cloudK.x);
  vec3 cn = mix(vec3(0.02, 0.024, 0.05), mix(uGlowN * 0.5, uGlowN * 0.95 + vec3(0.02, 0.008, 0.0), base) * (0.7 + 0.5 * h), uCity);
  cn = mix(cn, mix(vec3(0.1, 0.09, 0.22), vec3(0.42, 0.18, 0.26) * (0.5 + 0.7 * toward), smoothstep(0.32, 0.42, cloudK.x) * (0.4 + 0.6 * h)), uTwi);
  // under a full deck there is no clear sky to see: a low, dull lid with no stars
  cover = max(cover, uFlat * 0.75);
  col += nt * mix(ng, cn, cover * 0.85);
  a = max(a, nt * mix(0.8, 1.0, max(max(cover, uTwi), max(h * h, uFlat))));
  // (down in a tunnel there is rock below eye level, no sky: it shone through every gap beside the track)
  float rock = uUnder * smoothstep(0.02, -0.02, normalize(vP).y); col = mix(col, vec3(0.022, 0.022, 0.028), rock); a = mix(a, 1.0, rock);
  gl_FragColor = vec4(col, a);
}`;
