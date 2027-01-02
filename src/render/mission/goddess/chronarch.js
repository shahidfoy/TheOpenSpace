import { carving } from './face.js';
import { poser } from './pose.js';
import { FACE } from './chronarchFace.js';
import { POSES, SHAPE } from './chronarchPose.js';
import { paint } from './chronarchCloth.js';
import { dress } from './chronarchWear.js';

// CHRONARCH, a god and a king: midnight, ivory and old gold. A mantle to the floor with a sky of leaded glass inside it, a collar like a church
// window, a crown of spires, the moon for a dial behind him, a scythe whose blade is the hour hand, and other people's watches.
const ROBE = `// his coat over the chest, painted on by where it is: midnight, an ivory front with gold down both sides of it, and a row of small gold studs
  vec3 robe(vec3 p){
    vec3 night = vec3(0.012, 0.016, 0.062), ivory = vec3(0.72, 0.66, 0.54), gold = vec3(0.62, 0.38, 0.12); float a = clamp((uAt.x - p.y) / max(0.01, uAt.x - uAt.y), 0.0, 1.2), x = abs(p.x), e = mix(0.05, 0.03, a);
    if (p.z < 0.0) return night; vec3 c = x < e ? ivory * (0.86 + 0.14 * step(0.5, fract(x * 160.0))) : night; c = mix(c, gold, line(abs(x - e - 0.003), 0.003)); c = mix(c, gold, line(abs(x - e - 0.011), 0.0008)); float s = fract(p.y * 42.0) - 0.5; c = mix(c, gold, line(length(vec2(x, s / 42.0)) - 0.0042, 0.0));
    if (x > e + 0.014) { vec2 g = vec2(fract((x + p.y) * 26.0), fract((x - p.y) * 26.0)) - 0.5; c = mix(c, gold * 0.55, line(min(abs(g.x), abs(g.y)) / 26.0, 0.0004)); } return c; }`;
// (gloves, long and dark; his neck)
const SKIN = 'vec3 paintSkin(vec3 q, vec3 tx){ float t = mix(1.0, clamp(tx.g / 0.72, 0.0, 1.05), 0.8); if (abs(q.x) > 0.3) return vec3(0.035, 0.042, 0.115) * (0.5 + 0.5 * t); vec3 b = vec3(0.88, 0.825, 0.785) * t; float x = abs(q.x); b *= 1.0 - 0.3 * exp(-pow((x - 0.012 - (q.y + 0.13) * 0.28) / 0.004, 2.0)) * smoothstep(-0.05, -0.07, q.y) * step(0.0, q.z); b *= 1.0 - 0.26 * exp(-pow(x / 0.009, 2.0) - pow((q.y + 0.094) / 0.006, 2.0)) * step(0.0, q.z); if (q.y > 0.03) b = vec3(0.02, 0.014, 0.01); return b; }';
// (what is on the other side of cloth: of the mantle, which is the picture's first quarter, its glass, which is the second)
const GLASS = '(vUvs.x < 0.5 && vUvs.y > 0.5 ? texture2D(uMap, vec2(vUvs.x + 0.5, 0.5 + 0.5 * vUvs.y)).rgb * vec3(0.95, 0.78, 0.52) + vec3(0.0, 0.006, 0.03) : vUvs.x < 0.75 ? vec3(0.006, 0.01, 0.045) : vec3(0.014, 0.04, 0.17))';
// (a man's face: the jaw and the chin broad, the nose long, with a bridge to it, and the mouth close under it)
const to = carving({ iris: 0.86, flat: 0.42, slant: 0.13, wing: 1.5, narrow: 0.03, low: -0.1, chin: -0.17, long: 0.235, drop: 0.007, brow: 0.05, nose: 0.007, thin: 0.04, smirk: 0 }), bump = (x, a, b) => Math.exp(-(((x - a) / b) ** 2));
const carve = (p, iris) => { const q = to(p, iris); if (iris || q[2] <= 0) return q; const [x, y] = q; q[1] += 0.007 * bump(y, -0.0275, 0.012) - 0.0032 * bump(y, 0.011, 0.011) * bump(x, 0, 0.013); q[2] += 0.0042 * bump(y, 0.042, 0.02) * bump(x, 0, 0.008) + 0.004 * bump(y, -0.05, 0.014) * bump(x, 0, 0.022); return q; };
export default {
  vrm: 'chronarch', big: 5.6, glow: 0xffb53a, carve,
  stature: { head: 0.84, neck: [0.018, 0.016], trunk: 1.1, drop: 0.01, shoulder: 1.08, upper: 1.1, fore: 1.12, finger: 1.16, up: 0.24 },
  part: (n) => (/FaceMouth/.test(n) ? null : undefined), glsl: { face: FACE, iris: [0.0409, 0.0582, 0.0166], skin: SKIN, robe: ROBE }, eyes: { white: 0xb8b0a8, line: 0x1c120e, lash: 0x140c0a },
  tone: {
    lining: [GLASS, GLASS], skin: ['vec3(0.6, 0.5, 0.56)', 'vec3(1.0, 0.97, 0.93)', 'vec3(0.05, 0.02, 0.0)'], hair: ['vec3(0.16, 0.13, 0.09)', 'vec3(0.16, 0.13, 0.08)'], metal: ['vec3(0.2, 0.15, 0.17)', 'vec3(0.95, 0.86, 0.64)'],
    light: 'vec3(1.0, 0.6, 0.22)', cloth: ['vec3(0.34, 0.33, 0.56)', 'vec3(0.08, 0.1, 0.17)'], rim: ['vec3(0.1, 0.1, 0.18)', 'vec3(0.16, 0.15, 0.16)', 'vec3(0.36, 0.47, 0.8)'], lit: ['vec3(1.0, 0.72, 0.3)', 'vec3(1.0, 0.6, 0.15)'], mark: 'vec3(0.95, 0.16, 0.55)', ink: 'vec3(0.008, 0.008, 0.03)',
  },
  paint, dress, pose: poser({ poses: POSES, shape: SHAPE, wrap: 1, gaze: 1 }), lights: [[3.4, '', 0, 2.4, -0.7, 0.22]], lightColor: 0xffb040,
};
