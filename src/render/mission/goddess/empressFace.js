// THE FACE OF THE PAPER EMPRESS (empress.js): what is painted on her, worked out by where on the face it is. p: metres from her head bone
// q: where on the face; tx: the VRoid's own picture, of which only the shading is kept
export const FACE = `
  vec3 paintFace(vec3 q, vec3 tx, float crack, float frown, inout float lit){
    vec2 p = q.xy; float x = abs(p.x), y = p.y, s = sign(p.x), front = smoothstep(0.02, 0.05, q.z);
    vec3 c = vec3(0.9, 0.85, 0.86) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.06), 0.75);
    // her scalp, black as the hair on it
    float hair = smoothstep(-0.002, 0.002, y - (q.z > 0.0 ? 0.158 - x * x * 7.5 : 0.1) + 0.0015 * sin(x * 900.0)); hair = max(hair, smoothstep(0.03, 0.02, q.z) * smoothstep(0.02, 0.03, y)); c = mix(c, vec3(0.012, 0.007, 0.012), hair); if (front < 0.01) return c;
    // shadow on the lids, and the line swept out from the corner of each eye, crimson
    vec2 e = vec2(x - 0.0395, y - 0.0585); e.y -= e.x * 0.26; float shade = exp(-dot(e * vec2(25.0, 42.0), e * vec2(25.0, 42.0))) * smoothstep(-0.008, 0.006, e.y); c = mix(c, vec3(0.34, 0.015, 0.04), min(0.92, shade * 1.25));
    float u = clamp((x - 0.058) / 0.031, 0.0, 1.0), wy = 0.0655 + u * 0.0135 + u * u * 0.007, w = 0.0036 * (1.0 - u) * smoothstep(0.0, 0.1, u + 0.06); float wing = line(abs(y - wy), w) * step(0.055, x) * step(x, 0.089); c = mix(c, vec3(0.5, 0.006, 0.03), wing);
    float u2 = clamp((x - 0.034) / 0.03, 0.0, 1.0); wing = line(abs(y - (0.0448 + u2 * u2 * 0.0085)), 0.0011 * u2) * step(0.034, x) * step(x, 0.064); c = mix(c, vec3(0.5, 0.006, 0.03), wing);
    // brows: thin, and drawn down to the middle
    float b = clamp((x - 0.0135) / 0.056, 0.0, 1.0), by = 0.0805 + 0.0165 * sin(b * 1.9) + b * 0.004 - frown * 0.006 * (1.0 - b), bw = 0.00175 * smoothstep(0.0, 0.16, b) * (1.0 - b * b); c = mix(c, vec3(0.03, 0.01, 0.016), line(abs(y - by), bw) * step(0.0135, x) * step(x, 0.07));
    // the ridge of her nose, and under it
    c *= 1.0 - 0.3 * exp(-pow((p.x + 0.0058 - (y - 0.03) * 0.05) / 0.0022, 2.0)) * smoothstep(0.008, 0.02, y) * smoothstep(0.066, 0.04, y) * vec3(0.7, 1.0, 0.85); c *= 1.0 - 0.5 * exp(-pow((x - 0.0042) / 0.0022, 2.0) - pow((y - 0.0105) / 0.0016, 2.0)) * vec3(0.6, 1.0, 0.9); c *= 1.0 - 0.16 * exp(-pow(x / 0.009, 2.0) - pow((y + 0.0155) / 0.0025, 2.0)); c *= 1.0 - 0.2 * smoothstep(0.045, 0.075, x) * smoothstep(0.045, 0.01, y) * vec3(0.55, 1.0, 0.8);
    // the mark on her forehead: a slit, and a drop either side
    float m = abs(y - 0.112) / 0.015; float mark = line(x - 0.0024 * max(0.0, 1.0 - m * m), 0.0) * step(m, 1.0); m = abs(y - 0.1085) / 0.006; mark = max(mark, line(abs(x - 0.0062 - (y - 0.1085) * 0.25) - 0.0011 * max(0.0, 1.0 - m * m), 0.0) * step(m, 1.0)); c = mix(c, vec3(0.55, 0.005, 0.03), mark); lit += mark * (0.25 + crack);
    // her lips
    float mx = (p.x - 0.0008) / 0.0165, mid = -0.0048 + (p.x > 0.0 ? 0.0034 * smoothstep(0.004, 0.018, p.x) : 0.0), a = clamp(1.0 - mx * mx, 0.0, 1.0), up = 0.0042 * pow(a, 0.8) * (1.0 - 0.3 * exp(-p.x * p.x * 90000.0)), dn = 0.0058 * pow(a, 0.62), d = y - mid; float lip = (d > 0.0 ? line(d - up, 0.0) : line(-d - dn, 0.0)) * step(abs(mx), 1.0);
    vec3 red = mix(vec3(0.34, 0.006, 0.022), vec3(0.2, 0.002, 0.014), smoothstep(-0.001, 0.002, d)); red += vec3(0.4, 0.16, 0.18) * exp(-pow((d + 0.0034) / 0.0009, 2.0)) * exp(-pow((p.x + 0.003) / 0.005, 2.0)); c = mix(c, red, lip * 0.97); c = mix(c, vec3(0.05, 0.0, 0.008), line(abs(d), 0.00042) * step(abs(mx), 1.02));
    // gold in the cracks of her cheek, as a broken cup is mended
    if (p.x > 0.0) { p.x *= 1.48; float k = 1e3, h = 1e3; k = min(k, seg(p, vec2(0.082, 0.05), vec2(0.066, 0.036))); k = min(k, seg(p, vec2(0.066, 0.036), vec2(0.058, 0.033))); k = min(k, seg(p, vec2(0.058, 0.033), vec2(0.049, 0.019))); k = min(k, seg(p, vec2(0.066, 0.036), vec2(0.062, 0.02))); k = min(k, seg(p, vec2(0.062, 0.02), vec2(0.053, 0.004))); k = min(k, seg(p, vec2(0.058, 0.033), vec2(0.047, 0.035))); k = min(k, seg(p, vec2(0.0745, 0.0435), vec2(0.078, 0.032)));
      h = min(h, seg(p, vec2(0.049, 0.019), vec2(0.036, 0.015))); h = min(h, seg(p, vec2(0.036, 0.015), vec2(0.027, 0.022))); h = min(h, seg(p, vec2(0.036, 0.015), vec2(0.03, 0.004))); h = min(h, seg(p, vec2(0.053, 0.004), vec2(0.04, -0.012))); h = min(h, seg(p, vec2(0.04, -0.012), vec2(0.024, -0.018))); h = min(h, seg(p, vec2(0.053, 0.004), vec2(0.056, -0.008))); h = min(h, seg(p, vec2(0.08, 0.078), vec2(0.064, 0.094))); h = min(h, seg(p, vec2(0.064, 0.094), vec2(0.05, 0.103))); h = min(h, seg(p, vec2(0.05, 0.103), vec2(0.033, 0.126))); h = min(h, seg(p, vec2(0.05, 0.103), vec2(0.038, 0.098))); h = min(h, seg(p, vec2(0.064, 0.094), vec2(0.06, 0.112)));
      float wob = 0.0004 * sin(p.x * 1400.0 + p.y * 900.0), g = max(line(k + wob, 0.00105), line(h + wob, 0.00066 * crack) * step(0.02, crack)); c = mix(c, mix(vec3(0.62, 0.38, 0.1), vec3(1.0, 0.3, 0.06), crack), g); lit += g * crack * 1.6 + crack * 0.22 * exp(-min(k, h + (1.0 - crack)) * 320.0) * step(0.02, crack); }
    return c; }
  // an iris: r from its middle, 1 at its edge. Gold at the heart, blood at the rim, and a slit for a pupil
  vec3 paintIris(vec2 p, float wild, inout float lit){ float r = length(p), a = atan(p.y, p.x), f = 0.5 + 0.5 * sin(a * 34.0 + sin(a * 11.0) * 2.0); vec3 c = mix(vec3(1.0, 0.44, 0.06), vec3(0.6, 0.012, 0.02), smoothstep(0.12, 0.6, r + f * 0.16)); c = mix(c, vec3(0.1, 0.0, 0.012), smoothstep(0.72, 0.96, r)); c *= mix(1.0, 0.42, smoothstep(0.1, 0.75, p.y)); c += vec3(0.5, 0.12, 0.02) * smoothstep(-0.1, -0.7, p.y) * (1.0 - smoothstep(0.7, 0.9, r));
    float w = mix(0.15, 0.085, wild) * sqrt(max(0.0, 1.0 - p.y * p.y / 0.5)); float pu = 1.0 - smoothstep(w - 0.03, w + 0.03, abs(p.x)); c = mix(c, vec3(0.02, 0.0, 0.004), pu * step(abs(p.y), 0.72)); lit += (1.0 - pu) * (1.0 - smoothstep(0.5, 1.0, r)) * (0.08 + wild * 1.0); c += vec3(1.0, 0.9, 0.84) * (1.0 - smoothstep(0.09, 0.13, length(p - vec2(-0.3, 0.34)))); return c; }`;

