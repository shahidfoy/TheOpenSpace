import { carving } from './face.js';

// THE FACE OF SERAPH ZERO (seraph.js): porcelain, and blank. q: metres from her head bone, x to her left. She has no brows and hardly a mouth; part
// of her jaw and brow was never made, and there is light in its place. What is under the blindfold is seen only when that has burnt (uPh, from 1 to 2).
export const CARVE = carving({ flat: 0.16, slant: 0.1, wing: 1.2, narrow: 0.09, low: 0.1, chin: 0.05, long: 0.19, iris: 0.9, thin: 0.26, nose: 0.003, smirk: -0.0014 });
// how the light looks where she is not: white at the heart of it, orange where it meets her, and slowly moving. d: how deep inside, in metres
const LIGHT = `vec3 sunlit(float d, vec2 p){ float m = 0.5 + 0.5 * sin(p.y * 210.0 + uT * 1.6 + 2.0 * sin(p.x * 160.0)); return mix(vec3(0.85, 0.14, 0.01), vec3(1.0, 0.56, 0.17), smoothstep(0.0, 0.016, d + 0.002 * m)); }`;
export const SKIN = `vec3 paintSkin(vec3 q, vec3 tx){ vec3 base = vec3(0.87, 0.8, 0.755) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.05), 0.7); if (abs(q.x) < 0.3) { if (q.y > 0.03) return vec3(0.52, 0.5, 0.52); // (her scalp, in the shade of her hair)
    vec2 p = vec2(q.x, q.y); float k = min(seg(p, vec2(0.018, -0.03), vec2(0.006, -0.05)), min(seg(p, vec2(0.006, -0.05), vec2(0.014, -0.068)), seg(p, vec2(0.014, -0.068), vec2(0.002, -0.095)))); if (q.z > 0.0) base = mix(base, vec3(1.3, 0.6, 0.18), line(k, 0.0011)); return base; }
  float k = 1.0; { vec2 p = vec2(abs(q.x), q.z); k = abs(p.y - 0.012 * sin(p.x * 130.0) - 0.006 * sin(p.x * 410.0) - 0.012); k = max(k, 0.02 - abs(p.x - 0.55)); } return mix(base, vec3(1.25, 0.56, 0.16), line(k, 0.0008 + 0.0006 * uPh * 0.3)); }`;
export const FACE = `${LIGHT}
  // the blindfold: silk, wound twice, a thread of light along its edges; it burns from many places at once
  vec3 silk(vec3 tx, inout float lit){ float n = n3(vP * 46.0) * 0.62 + n3(vP * 130.0) * 0.38, b = (uPh - 1.02) * 1.35; if (n < b) discard; float e = smoothstep(0.16, 0.0, n - b) * smoothstep(1.0, 1.08, uPh); vec3 c = mix(tx, vec3(0.03, 0.012, 0.01), e); float g = smoothstep(0.05, 0.0, n - b) * smoothstep(1.0, 1.08, uPh); c = mix(c, vec3(1.0, 0.42, 0.08), g); lit += g * 0.9 + smoothstep(0.3, 0.6, tx.r - tx.b) * (0.3 + 0.4 * uHeat); return c; }
  vec3 paintFace(vec3 q, vec3 tx, float crack, float frown, inout float lit){
    if (q.y < -1.0) return silk(tx, lit); // (what she wears is not where her face is)
    vec2 p = q.xy; float x = abs(p.x), y = p.y, front = smoothstep(0.02, 0.05, q.z);
    vec3 c = vec3(0.89, 0.815, 0.765) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.06), 0.6);
    // (where her hair begins: strand by strand, not in a line, and of its own colour)
    float root = 0.0045 * sin(p.x * 900.0 + 2.0 * sin(p.x * 310.0)) + 0.003 * sin(p.x * 2100.0), hair = smoothstep(-0.0035, 0.0035, y + root - (q.z > 0.0 ? 0.157 - x * x * 7.5 : 0.1)); hair = max(hair, smoothstep(0.03, 0.02, q.z) * smoothstep(0.02, 0.03, y)); c = mix(c, vec3(0.64, 0.61, 0.6) * (0.86 + 0.14 * sin(p.x * 1500.0)), hair); if (front < 0.01) return c;
    float bare = smoothstep(1.15, 1.9, uPh);
    // round her eyes, once they are seen: burnt hollows
    vec2 e = vec2(x - 0.0385, y - 0.0585); e.y -= e.x * 0.12; float well = exp(-dot(e * vec2(33.0, 47.0), e * vec2(33.0, 47.0))); c = mix(c, vec3(0.05, 0.022, 0.028), min(0.95, well * 1.5) * mix(0.35, 1.0, bare));
    // the ridge of her nose; the hollow under her cheekbone, deep
    c *= 1.0 - 0.5 * exp(-pow((p.x + 0.0058 - (y - 0.03) * 0.06) / 0.0021, 2.0)) * smoothstep(0.008, 0.02, y) * smoothstep(0.07, 0.04, y); c *= 1.0 - 0.72 * exp(-pow((x - 0.004) / 0.0021, 2.0) - pow((y - 0.0100) / 0.0015, 2.0)); c *= 1.0 - 0.28 * exp(-pow(x / 0.009, 2.0) - pow((y + 0.0165) / 0.0025, 2.0));
    c *= 1.0 - 0.3 * smoothstep(0.034, 0.066, x - y * 0.16) * smoothstep(0.042, 0.006, y) * vec3(1.0, 0.95, 0.72);
    // her mouth: shut, the colour of a rose that has burnt; its corners are drawn up, a very little, and it is not for joy
    float mx = p.x / 0.0156, mid = -0.0074 + 0.0017 * mx * mx * (p.x < 0.0 ? 1.25 : 0.85), a = clamp(1.0 - mx * mx, 0.0, 1.0), up = 0.0043 * pow(a, 0.85) * (1.0 - 0.34 * exp(-p.x * p.x * 90000.0)), dn = 0.0058 * pow(a, 0.66), d = y - mid; float lip = (d > 0.0 ? line(d - up, 0.0) : line(-d - dn, 0.0)) * step(abs(mx), 1.0);
    vec3 ash = mix(vec3(0.42, 0.16, 0.16), vec3(0.22, 0.06, 0.08), smoothstep(-0.001, 0.002, d)); ash += vec3(0.4, 0.3, 0.26) * exp(-pow((d + 0.003) / 0.0008, 2.0)) * exp(-pow((p.x + 0.003) / 0.0045, 2.0)); c = mix(c, ash, lip * 0.95); c = mix(c, vec3(0.03, 0.01, 0.014), line(abs(d), 0.00048 * (1.25 - 0.9 * mx * mx * 0.8)) * step(abs(mx), 1.14));
    // where she was not finished: the corner of her jaw on her left, and a splinter of her brow on the right. Each time she is hurt, more of it is gone
    float rag = 0.0022 * sin(p.y * 620.0 + 1.5 * sin(p.x * 900.0)) + 0.0016 * sin(p.x * 780.0 - p.y * 300.0), grow = uPh * 0.0045;
    float jaw = (p.x * 0.86 - (y - 0.006) * 0.62 - 0.0355 + grow + rag), brow = min(0.03, -p.x * 0.55 + (y - 0.118) * 0.84 - 0.0175 + grow * 0.8 + rag), g = max(jaw, brow), in_ = step(0.0, g) * (1.0 - hair); c = mix(c, vec3(0.1, 0.05, 0.05), (1.0 - in_) * smoothstep(-0.0022, -0.0004, g) * (1.0 - hair)); c = mix(c, sunlit(g, p), in_); lit += in_ * (0.12 + 0.2 * uHeat);
    // while she still has the blindfold on, what is behind it leaks out from under it: a thread of white fire, and small tongues down her cheeks
    { float s = p.x / 0.088, edge = 0.0315 - 0.0008 * s * s, dd = edge - y, n = 0.5 + 0.5 * sin(p.x * 420.0 + 2.0 * sin(p.x * 170.0 - uT * 1.1) + uT * 1.7), on = (1.0 - smoothstep(1.05, 1.5, uPh)) * step(x, 0.07) * (1.0 - in_), long_ = 0.0022 + 0.0062 * n * n * n * smoothstep(0.006, 0.02, x); float fire = smoothstep(long_, long_ * 0.35, dd) * step(-0.004, dd); c = mix(c, mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.93, 0.76), smoothstep(long_ * 0.9, long_ * 0.3, dd)), fire * on); lit += on * (fire * 0.4 + 0.13 * exp(-max(0.0, dd) * 130.0)) * (1.0 + 0.6 * uHeat); }
    // and the breaks that run out from there
    { float k = 1e3, h = 1e3; k = min(k, seg(p, vec2(0.038, 0.013), vec2(0.0295, 0.0175))); k = min(k, seg(p, vec2(0.0295, 0.0175), vec2(0.0225, 0.0145))); k = min(k, seg(p, vec2(0.0225, 0.0145), vec2(0.0165, 0.0215))); k = min(k, seg(p, vec2(0.0165, 0.0215), vec2(0.018, 0.034))); k = min(k, seg(p, vec2(0.0225, 0.0145), vec2(0.0205, 0.0045))); k = min(k, seg(p, vec2(-0.034, 0.113), vec2(-0.0235, 0.1095))); k = min(k, seg(p, vec2(-0.0235, 0.1095), vec2(-0.0175, 0.1))); k = min(k, seg(p, vec2(-0.0175, 0.1), vec2(-0.0195, 0.0895))); k = min(k, seg(p, vec2(-0.0195, 0.0895), vec2(-0.013, 0.077))); k = min(k, seg(p, vec2(-0.0175, 0.1), vec2(-0.006, 0.1035))); k = min(k, seg(p, vec2(-0.006, 0.1035), vec2(0.0005, 0.0975)));
      h = min(h, seg(p, vec2(0.0005, 0.0975), vec2(0.011, 0.105))); h = min(h, seg(p, vec2(0.011, 0.105), vec2(0.02, 0.118))); h = min(h, seg(p, vec2(-0.013, 0.093), vec2(-0.0155, 0.077))); h = min(h, seg(p, vec2(0.026, -0.004), vec2(0.014, -0.019))); h = min(h, seg(p, vec2(0.014, -0.019), vec2(0.004, -0.021))); h = min(h, seg(p, vec2(0.004, -0.021), vec2(-0.008, -0.031))); h = min(h, seg(p, vec2(0.011, 0.105), vec2(0.0065, 0.09)));
      float two = smoothstep(0.4, 1.4, uPh), w = line(k + 0.0003 * sin(p.x * 1500.0 + p.y * 900.0), 0.0008), w2 = line(h + 0.0003 * sin(p.x * 1300.0), 0.0008 * two) * step(0.02, two), m = max(w, w2) * (1.0 - hair); c = mix(c, vec3(1.0, 0.3, 0.03), m); lit += m * 0.35 + 0.07 * exp(-k * 320.0) + 0.08 * two * exp(-h * 320.0); }
    // what she weeps, from her third hour on: ink
    float run = smoothstep(1.7, 2.6, uPh); for (int i = 0; i < 3; i++) { float n = float(i), x0 = 0.0305 + n * 0.0078, end = mix(0.045, n < 0.5 ? -0.03 : n < 1.5 ? 0.004 : 0.02, run), w = (0.0019 - n * 0.0004) * (0.65 + 0.35 * sin(y * 300.0 + n * 2.0 + p.x * 9.0)) * smoothstep(end, end + 0.012, y); w += 0.0013 * exp(-pow((y - end - 0.002) / 0.003, 2.0)); c = mix(c, vec3(0.014, 0.007, 0.012), line(abs(x - x0 - 0.0016 * sin(y * 130.0 + n * 2.0 + sign(p.x))), w * run) * step(y, 0.056) * step(end - 0.002, y) * step(0.02, run) * (1.0 - in_ * 0.4)); }
    return c; }
  // her eyes: no pupil, no colour. White-hot
  vec3 paintIris(vec2 p, float wild, inout float lit){ float r = length(p); lit += 0.5 + 0.5 * uHeat; return mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.72, 0.36), smoothstep(0.55, 1.0, r)); }`;
