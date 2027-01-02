import { carving } from './face.js';

// THE FACE OF THE RIFTBORN (riftborn.js): what is painted on it, worked out by where on the face it is. q: metres from her head bone, x to her left.
// Her right half is her own, pale and merciless; over her left lies a mask of white porcelain, cut from the face of a clock (riftbornArmour.js), so
// what is under it here is only the dark behind its eye hole. Where the mask is broken, the light of the rift leaks out over her skin.
export const CARVE = carving({ flat: 0.36, slant: 0.27, narrow: 0.085, low: 0.1, chin: 0.045, long: 0.17, iris: 0.86, thin: 0.22, smirk: -0.0012 });
// the edge of the mask in the same places, from her hairline down beside the nose to its point on her jaw, and up again by the temple. The point and the two upper ends are sharp
export const MASK = { inner: [[0.0015, 0.166], [0.0005, 0.14], [0.0035, 0.11], [0.0026, 0.084], [0.0078, 0.06], [0.0098, 0.04], [0.0165, 0.0225], [0.0265, 0.006], [0.0335, -0.012], [0.0375, -0.0335]], outer: [[0.0375, -0.0335], [0.0475, -0.012], [0.0575, 0.012], [0.0655, 0.038], [0.0695, 0.066], [0.0695, 0.096], [0.063, 0.125], [0.052, 0.15]], top: [[0.052, 0.15], [0.036, 0.158], [0.018, 0.164], [0.0015, 0.166]], eye: [0.0385, 0.0592, 0.0215, 0.0098, 0.3] }; // (eye: the middle of the hole, half its length and height, and how far it slants)
export const FACE = `
  vec3 paintFace(vec3 q, vec3 tx, float crack, float frown, inout float lit){
    vec2 p = q.xy; float x = abs(p.x), y = p.y, front = smoothstep(0.02, 0.05, q.z);
    vec3 c = vec3(0.84, 0.775, 0.855) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.06), 0.72);
    // her scalp, the colour of the shade between her locks
    float hair = smoothstep(-0.002, 0.002, y - (q.z > 0.0 ? 0.158 - x * x * 7.5 : 0.1)); hair = max(hair, smoothstep(0.03, 0.02, q.z) * smoothstep(0.02, 0.03, y)); c = mix(c, vec3(0.2, 0.185, 0.27), hair); if (front < 0.01) return c;
    // under the mask: nothing but dark, and a little of the rift's own light from below
    float under = smoothstep(0.0105, 0.0125, p.x - 0.004) * smoothstep(0.022, 0.026, y + p.x * 0.3) * (1.0 - hair); vec3 dark = vec3(0.012, 0.003, 0.018) + vec3(0.3, 0.008, 0.11) * smoothstep(0.02, 0.0, abs(y - 0.046)) * (0.5 + 0.5 * uHeat);
    // the lids: a shadow of cold violet, and the long line out from the corner, black, with a thread of light under it
    vec2 e = vec2(x - 0.039, y - 0.059); e.y -= e.x * 0.29; float shade = exp(-dot(e * vec2(27.0, 46.0), e * vec2(27.0, 46.0))) * smoothstep(-0.010, 0.005, e.y); c = mix(c, vec3(0.13, 0.03, 0.17), min(0.9, shade * 1.25)); c = mix(c, vec3(0.5, 0.16, 0.36), 0.42 * exp(-dot(vec2(x - 0.04, y - 0.043) * vec2(36.0, 95.0), vec2(x - 0.04, y - 0.043) * vec2(36.0, 95.0))));
    float u = clamp((x - 0.054) / 0.04, 0.0, 1.0), wy = 0.0655 + u * 0.0155 + u * u * 0.009, w = 0.0034 * (1.0 - u) * smoothstep(0.0, 0.1, u + 0.06); c = mix(c, vec3(0.03, 0.006, 0.04), line(abs(y - wy), w) * step(0.052, x) * step(x, 0.094));
    float u2 = clamp((x - 0.03) / 0.046, 0.0, 1.0); float thread = line(abs(y - (0.0432 + u2 * u2 * 0.018)), 0.0009 * sin(u2 * 3.1)) * step(0.03, x) * step(x, 0.076); c = mix(c, vec3(0.72, 0.02, 0.24), thread);
    // her brow: one long thin stroke, drawn down to the middle
    float b = clamp((x - 0.0125) / 0.062, 0.0, 1.0), by = 0.0775 + 0.02 * sin(b * 1.75) + b * 0.0065 - (0.003 + frown * 0.005) * (1.0 - b), bw = 0.0025 * smoothstep(0.0, 0.2, b) * (1.0 - b * b); c = mix(c, vec3(0.1, 0.07, 0.16), line(abs(y - by), bw) * step(0.0125, x) * step(x, 0.075));
    // the ridge of her nose, and under it; the hollow of her cheek
    c *= 1.0 - 0.34 * exp(-pow((p.x + 0.0062 - (y - 0.03) * 0.06) / 0.0022, 2.0)) * smoothstep(0.008, 0.02, y) * smoothstep(0.07, 0.04, y) * vec3(0.75, 1.0, 0.7); c *= 1.0 - 0.55 * exp(-pow((x - 0.004) / 0.0022, 2.0) - pow((y - 0.0100) / 0.0016, 2.0)) * vec3(0.7, 1.0, 0.75); c *= 1.0 - 0.18 * exp(-pow(x / 0.009, 2.0) - pow((y + 0.0165) / 0.0025, 2.0));
    c *= 1.0 - 0.27 * smoothstep(0.036, 0.07, x - y * 0.12) * smoothstep(0.042, 0.008, y) * vec3(0.72, 1.0, 0.62);
    // her lips: small, closed, the colour of old wine gone black, and one cold light on them
    float mx = p.x / 0.0158, mid = -0.0067 - 0.0008 * mx * mx, a = clamp(1.0 - mx * mx, 0.0, 1.0), up = 0.0046 * pow(a, 0.85) * (1.0 - 0.34 * exp(-p.x * p.x * 90000.0)), dn = 0.0062 * pow(a, 0.66), d = y - mid; float lip = (d > 0.0 ? line(d - up, 0.0) : line(-d - dn, 0.0)) * step(abs(mx), 1.0);
    vec3 wine = mix(vec3(0.24, 0.012, 0.09), vec3(0.11, 0.004, 0.05), smoothstep(-0.001, 0.002, d)); wine += vec3(0.5, 0.22, 0.38) * exp(-pow((d + 0.0033) / 0.0009, 2.0)) * exp(-pow((p.x + 0.003) / 0.0048, 2.0)); c = mix(c, wine, lip * 0.97); c = mix(c, vec3(0.03, 0.0, 0.016), line(abs(d), 0.00042) * step(abs(mx), 1.04));
    // what has spread out of the mask over her own skin: first a hair's breadth, and in her last hour all down her cheek and through her brow
    { float k = 1e3, h = 1e3; k = min(k, seg(p, vec2(0.003, 0.112), vec2(-0.008, 0.119))); k = min(k, seg(p, vec2(-0.008, 0.119), vec2(-0.014, 0.131))); k = min(k, seg(p, vec2(-0.008, 0.119), vec2(-0.02, 0.114)));
      h = min(h, seg(p, vec2(-0.02, 0.114), vec2(-0.031, 0.12))); h = min(h, seg(p, vec2(-0.031, 0.12), vec2(-0.047, 0.112))); h = min(h, seg(p, vec2(-0.047, 0.112), vec2(-0.055, 0.096))); h = min(h, seg(p, vec2(0.008, 0.058), vec2(-0.004, 0.053))); h = min(h, seg(p, vec2(-0.004, 0.053), vec2(-0.016, 0.043))); h = min(h, seg(p, vec2(-0.016, 0.043), vec2(-0.03, 0.037))); h = min(h, seg(p, vec2(-0.03, 0.037), vec2(-0.041, 0.022))); h = min(h, seg(p, vec2(-0.041, 0.022), vec2(-0.039, 0.006))); h = min(h, seg(p, vec2(-0.039, 0.006), vec2(-0.03, -0.01))); h = min(h, seg(p, vec2(-0.041, 0.022), vec2(-0.056, 0.014))); h = min(h, seg(p, vec2(-0.016, 0.043), vec2(-0.02, 0.027)));
      float one = smoothstep(0.15, 0.95, uPh), two = smoothstep(1.1, 1.9, uPh), wob = 0.0004 * sin(p.x * 1400.0 + p.y * 900.0), g = max(line(k + wob, 0.0008 * one) * step(0.02, one), line(h + wob, 0.00085 * two) * step(0.02, two)); c = mix(c, vec3(0.95, 0.012, 0.22), g); lit += g * 0.45 + 0.1 * two * exp(-h * 300.0) + 0.1 * one * exp(-k * 320.0); }
    c = mix(c, dark, under); return c; }
  // an iris: the face of a clock that has lost its hands. Twelve strokes round it, a ring, and in the middle the hole where the hands were
  vec3 paintIris(vec2 p, float wild, inout float lit){ float r = length(p), a = atan(p.y, p.x), aa = fwidth(r) + 0.01; vec3 c = mix(vec3(1.0, 0.24, 0.55), vec3(0.5, 0.004, 0.2), smoothstep(0.2, 0.85, r)); c *= mix(1.0, 0.5, smoothstep(0.2, 0.8, p.y)); c = mix(c, vec3(0.07, 0.0, 0.05), smoothstep(0.84, 0.93, r));
    float n = a * 6.0 / 3.14159, t = abs(fract(n + 0.5) - 0.5) * 3.14159 / 6.0 * r, big = step(0.99, cos(a * 4.0)) , tick = (1.0 - smoothstep(0.035, 0.035 + aa, t)) * smoothstep(0.5, 0.5 + aa, r) * (1.0 - smoothstep(0.76, 0.76 + aa, r)); float ring = 1.0 - smoothstep(0.022, 0.022 + aa, abs(r - 0.42)), hole = 1.0 - smoothstep(mix(0.24, 0.13, wild), mix(0.24, 0.13, wild) + aa, r);
    c = mix(c, vec3(1.0, 0.86, 0.95), max(tick, ring * 0.9)); c = mix(c, vec3(0.03, 0.0, 0.03), hole); lit += (1.0 - hole) * (1.0 - smoothstep(0.7, 1.0, r)) * (0.1 + max(tick, ring) * 0.35 + wild * 0.8 + uHeat * 0.2); return c; }`;
