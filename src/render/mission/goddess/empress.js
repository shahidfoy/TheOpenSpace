import { carving } from './face.js';
import { poser } from './pose.js';
import { FACE } from './empressFace.js';
import { POSES, SHAPE } from './empressPose.js';
import { paint } from './empressCloth.js';
import { dress } from './empressWear.js';

// THE PAPER EMPRESS, a goddess: black and blood and gold. The robes, the hair down to her hem, the silk that floats, the crown and the black sun
// behind her head, a crow's wings of paper, two fans, and the cranes round her.
const ROBE = `// the robe over her chest, painted on by where it is: the left side folded over the right, ivory and blood and gold along the edges
  vec3 robe(vec3 p){
    vec3 black = vec3(0.016, 0.009, 0.014), ivory = vec3(0.78, 0.7, 0.62), blood = vec3(0.3, 0.008, 0.02), gold = vec3(0.66, 0.4, 0.12); float y = p.y;
    float a = (uAt.x - y) / max(0.01, uAt.x - uAt.y), e1 = mix(0.046, -0.05, a), e2 = mix(-0.046, 0.05, a), d1 = p.x - e1, d2 = e2 - p.x; // (d1: how far out on her left piece, which lies on top)
    if (p.z < 0.0) return black; float d = d1 > 0.0 ? d1 : d2; if (d1 <= 0.0 && d2 <= 0.0) return mix(ivory, blood, smoothstep(0.0, 0.05, uAt.x - y)) * 0.9;
    return d < 0.006 ? ivory : d < 0.016 ? blood : d < 0.0175 ? gold : d < 0.034 ? blood * 0.5 : d < 0.0352 ? gold : mix(blood * 0.5, black, smoothstep(0.03, 0.06, d)); }`;
const SKIN = 'vec3 paintSkin(vec3 q, vec3 tx){ vec3 base = vec3(0.88, 0.83, 0.85) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.05), 0.8); if (q.y > 0.03) base = vec3(0.012, 0.007, 0.012); return base; }';
export default {
  vrm: 'empress', big: 3.72, glow: 0xff2a38, twice: true, carve: carving(), stature: {}, glsl: { face: FACE, iris: [0.0385, 0.0584, 0.0152], skin: SKIN, robe: ROBE },
  tone: {
    lining: ['vec3(0.2, 0.005, 0.02)', 'vec3(0.05, 0.006, 0.07)'], skin: ['vec3(0.56, 0.43, 0.56)', 'vec3(1.0, 0.975, 0.97)', 'vec3(0.06, 0.0, 0.012)'], hair: ['vec3(0.2, 0.15, 0.24)', 'vec3(0.4, 0.06, 0.08)'],
    metal: ['vec3(0.24, 0.13, 0.13)', 'vec3(0.94, 0.84, 0.62)'], light: 'vec3(1.0, 0.75, 0.6)', cloth: ['vec3(0.4, 0.3, 0.5)', 'vec3(0.14, 0.085, 0.1)'], rim: ['vec3(0.13, 0.01, 0.02)', 'vec3(0.26, 0.03, 0.05)', 'vec3(0.4, 0.035, 0.045)'], lit: ['vec3(0.9, 0.5, 0.4)', 'vec3(1.0, 0.16, 0.05)'],
  },
  paint, dress, pose: poser({ poses: POSES, shape: SHAPE }), lights: [[4.2, '', 0, 1.75, -0.35, 0.3]],
};
