import { NOISE } from './shaders.js';

// Street level: a deep, saturated blue (the anime-street look) and a raymarched cumulus layer 1.3–2.9 km
// up: fair-weather clouds with flat bases and rounded, sunlit tops, self-shadowed toward the Sun, their
// undersides in blue shade, fading into the haze toward the horizon. Coverage follows the live weather.
export const SKY_FRAG = /* glsl */ `
uniform vec3 uSun; uniform float uAlt; uniform float uDay;
uniform float uLow; uniform float uFlat; uniform float uCov; uniform float uTime; uniform float uAgl; uniform float uSteps; uniform vec2 uCloudP; uniform vec3 uSunCol; uniform float uTwi; uniform float uCity;
varying vec3 vP;
${NOISE}
const float CB = 1300.0, CT = 2900.0;
float cdens(vec3 p){
  float h = (p.y - CB) / (CT - CB);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = vec3(p.x + uTime * 6.0, p.y * 1.3, p.z + uTime * 2.0);
  float b = noise(q / 3400.0) * 0.56 + noise(q / 1250.0 + 3.1) * 0.29 + noise(q / 420.0 + 7.3) * 0.15;
  // flat bases, tops that round off and narrow
  float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.25, 1.0, h));
  return clamp((b - (0.8 - 0.42 * uCov) - (1.0 - prof) * 0.22) * 5.0, 0.0, 1.0);
}
float hg(float c, float g){ return (1.0 - g * g) / (4.0 * 3.14159 * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
// the clouds' own light, and how much of the sky shows through them (in alpha)
vec4 cloudLayer(vec3 d, vec3 L, vec3 amb){
  if (d.y < 0.012 || uAgl > CB) return vec4(0.0, 0.0, 0.0, 1.0);
  float t0 = (CB - uAgl) / d.y, t1 = min((CT - uAgl) / d.y, t0 + 9000.0);
  if (t0 > 60000.0) return vec4(0.0, 0.0, 0.0, 1.0);
  float dt = (t1 - t0) / uSteps;
  float jit = 0.5 + 0.6 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5); // interleaved gradient: even, not speckled
  float cosT = dot(d, L);
  float ph = mix(hg(cosT, 0.55), hg(cosT, -0.25), 0.35) * 4.0 * 3.14159 * 0.55 + 0.25;
  float T = 1.0; vec3 acc = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    if (float(i) >= uSteps || T < 0.03) break;
    float t = t0 + (float(i) + jit) * dt;
    vec3 p = vec3(uCloudP.x, uAgl, uCloudP.y) + d * t;
    float den = cdens(p);
    if (den <= 0.0) continue;
    float od = cdens(p + L * 140.0) + cdens(p + L * 380.0) + cdens(p + L * 800.0);
    float h = (p.y - CB) / (CT - CB);
    float beer = exp(-od * 1.5) * (1.0 - exp(-den * 3.0) * 0.5); // powder: dark-ish edges facing you
    vec3 lc = uSunCol * beer * ph * 1.35 + amb * (0.45 + 0.75 * h);
    float a = 1.0 - exp(-den * 0.018 * dt);
    acc += T * a * lc;
    T *= 1.0 - a;
  }
  return mix(vec4(acc, T), vec4(0.0, 0.0, 0.0, 1.0), smoothstep(9000.0, 45000.0, t0)); // far clouds melt into the haze
}
void main(){
  vec3 d = normalize(vP), L = normalize(uSun);
  float thin = smoothstep(15000.0, 75000.0, uAlt); // above ~75 km the sky is black
  float el = d.y;
  // (street level: a pale, bright cyan, measured off the reference street frames: ~(203, 237, 243) high up, near
  // white-cyan at the horizon; a deep saturated blue read as a photo filter, not an anime sky)
  vec3 zenith = mix(mix(vec3(0.09, 0.26, 0.72), vec3(0.3, 0.6, 0.84), uLow), vec3(0.0), thin);
  vec3 horizon = mix(mix(vec3(0.62, 0.76, 0.95), vec3(0.66, 0.84, 0.93), uLow), vec3(0.18, 0.35, 0.75), thin);
  float h = pow(1.0 - clamp(el + 0.05, 0.0, 1.0), mix(3.0, 4.5, uLow));
  vec3 col = mix(zenith, horizon, h);
  float sunEl = L.y;
  float dusk = smoothstep(0.25, 0.0, abs(sunEl)) * (1.0 - thin);
  float toward = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(L.x, 0.0, L.z))), 0.0), 3.0);
  col = mix(col, vec3(1.0, 0.45, 0.18), dusk * h * (0.35 + 0.65 * toward) * 0.85);
  // golden hour: a broad peach wash up the sky, warmest toward the sun (street level)
  col = mix(col, vec3(1.0, 0.66, 0.46), uLow * dusk * pow(1.0 - clamp(el, 0.0, 1.0), 1.2) * (0.42 + 0.4 * toward) * step(0.0, sunEl));
  float mie = pow(max(dot(d, L), 0.0), 60.0);
  col += vec3(1.0, 0.85, 0.6) * mie * 0.8 * (1.0 - thin * 0.7);
  // overcast (street level): the blue goes to a pale, even grey before the cloud deck is drawn over it
  col = mix(col, mix(vec3(0.5, 0.53, 0.58), vec3(0.72, 0.74, 0.77), h), uFlat * 0.85);
  vec4 cl = vec4(0.0, 0.0, 0.0, 1.0);
  if (uLow > 0.01) cl = cloudLayer(d, L, mix(horizon, zenith, 0.35) * 1.1);
  col = mix(col, col * cl.a + cl.rgb, uLow);
  col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.96, 0.98, 1.02), uFlat * 0.6);
  col *= uDay;
  float a = uDay * (1.0 - thin * 0.92);
  // night down in the streets: deep navy overhead and, over a city, a violet glow of its own lights low down
  // (the stars still show, except through cloud)
  // (cut to clean painted shapes after dark: no soft fringe to show the ray steps)
  float nt = uLow * (1.0 - uDay), cover = smoothstep(0.2, 0.7, 1.0 - cl.a);
  vec3 ng = mix(vec3(0.012, 0.02, 0.06), mix(vec3(0.03, 0.04, 0.09), vec3(0.15, 0.1, 0.25), uCity), h);
  // the blue hour: a rose band where the sun went down, through violet, to a clear blue overhead
  vec3 bh = mix(vec3(0.06, 0.13, 0.36), vec3(0.3, 0.2, 0.46), 1.0 - smoothstep(0.12, 0.5, el));
  bh = mix(bh, mix(vec3(0.5, 0.24, 0.44), vec3(0.95, 0.4, 0.38), toward), (1.0 - smoothstep(0.0, 0.24, el)) * (0.55 + 0.45 * toward));
  ng = mix(ng, bh, uTwi * (1.0 - 0.7 * uFlat));
  // clouds are dark shapes against the last light, and faintly lit from below once a city's lights take over
  vec3 cn = mix(mix(vec3(0.016, 0.02, 0.045), mix(vec3(0.045, 0.04, 0.1), vec3(0.13, 0.08, 0.19), h), uCity), vec3(0.1, 0.09, 0.22) + vec3(0.16, 0.05, 0.08) * toward * h, uTwi);
  cn *= mix(1.5, 0.75, smoothstep(0.35, 0.85, cl.g / max(1.0 - cl.a, 0.05))); // bases catch the city's light, tops stay dark
  // under a full deck there is no clear sky to see: a low, dull lid with no stars
  cover = max(cover, uFlat * 0.75);
  col += nt * mix(ng, cn, cover * 0.85);
  a = max(a, nt * mix(0.8, 1.0, max(max(cover, uTwi), max(h * h, uFlat))));
  gl_FragColor = vec4(col, a);
}`;
