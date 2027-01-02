import { poser } from './pose.js';
import { CARVE, FACE, SKIN } from './seraphFace.js';
import { POSES, SHAPE } from './seraphPose.js';
import { paint } from './seraphCloth.js';
import { dress } from './seraphWear.js';

// SERAPH ZERO, "The Unmade Sun": the first angel, and never finished. A tall white flame with six wings; where nobody made her there is only light.
// She is not kind: she has no brows, no look, her head hangs to one side as if it had been put on so, and her feathers are burnt at the ends.
// She is ivory, with cold blue in the shade and warm gold at the edges, and the lightest thing in the street; only the burnt tips are dark. Brighter than she
// is only what shines: the breaks in her, her eyes, the rays and the sun. Her lower wings are a step darker than she, so that she stands out before them.
const ROBE = `// what she has on under it all: linen in narrow pleats down her, drawn in to the waist, with threads of gold
  vec3 robe(vec3 p){ float x = abs(p.x), y = p.y, d = uAt.x - y, a = atan(p.x, p.z + 0.05) * 24.0; vec3 c = mix(vec3(0.85, 0.765, 0.63), vec3(0.47, 0.45, 0.52), smoothstep(0.1, 0.5, abs(fract(a) - 0.5) * 2.0)); if (x > 0.15) c = mix(vec3(0.84, 0.76, 0.64), vec3(0.47, 0.45, 0.52), smoothstep(0.35, 0.5, abs(fract(x * 34.0 + 0.1 * sin(p.z * 60.0)) - 0.5)));
    vec3 gold = vec3(0.8, 0.55, 0.22); if (p.z > 0.0 && x < 0.16) { c = mix(c, gold, line(abs(x - 0.018 - max(0.0, 0.2 - d) * 0.42), 0.0017)); c = mix(c, gold, line(abs(x - 0.027 - max(0.0, 0.2 - d) * 0.46), 0.0007)); } c = mix(c, gold, line(abs(x - 0.33), 0.0025) + line(abs(x - 0.343), 0.001)); return c; }`;
const poseOf = poser({ poses: POSES, shape: SHAPE, wrap: 1 });
export default {
  vrm: 'seraph', big: 4.7, glow: 0xffc060, carve: CARVE, stature: { head: 0.84, neck: [0.02, 0.018], shoulder: 0.93, up: 0.13, finger: 1.24 }, glsl: { face: FACE, iris: [0.0382, 0.0588, 0.015], skin: SKIN, robe: ROBE }, wide: 0.004, eyes: { white: 0xfff0d0, line: 0x1a0c08, lash: 0x120806 },
  tone: {
    lining: ['(tx.rgb * vC * vec3(0.5, 0.52, 0.64))', '(tx.rgb * vC * vec3(0.56, 0.57, 0.66))'], skin: ['vec3(0.56, 0.6, 0.78)', 'vec3(1.0, 0.975, 0.94)', 'vec3(0.05, 0.02, 0.0)'], hair: ['vec3(0.06, 0.055, 0.045)', 'vec3(0.09, 0.065, 0.03)'],
    metal: ['vec3(0.5, 0.4, 0.34)', 'vec3(1.3, 1.16, 0.86)'], light: 'vec3(1.0, 0.6, 0.2)', cloth: ['vec3(0.46, 0.5, 0.68)', 'vec3(0.07, 0.065, 0.055)'], rim: ['vec3(0.1, 0.075, 0.04)', 'vec3(0.14, 0.1, 0.05)', 'vec3(0.2, 0.14, 0.07)'], lit: ['vec3(1.0, 0.85, 0.6)', 'vec3(1.0, 0.56, 0.2)'], ink: 'vec3(0.035, 0.018, 0.02)',
    ice: 'vec3(0.05, 0.42, 1.0)', hurt: 'vec3(1.0, 0.3, 0.1)', // (she is white already: cold must be bluer on her than on the others, and a hit is the colour of fire)
  },
  // (behind the blindfold her eyes are shut; once it has burnt away they never are)
  paint, dress, pose(vrm, P, s, mem, rest) { poseOf(vrm, P, s, mem, rest); mem.bare = (mem.bare || 0) + ((s.ph >= 2 ? 1 : 0) - (mem.bare || 0)) * Math.min(1, s.d * 1.2); vrm.expressionManager?.setValue('blink', mem.bare < 0.3 ? 1 : 0); },
  lights: [[3.4, '', 0.05, 1.62, -0.6, 0.2], [0.55, '', 0, 1.36, 0.16, 0.3]], lightColor: 0xffb050, motes: { n: 110, r: 7, h: 15, size: 0.09, v: 0.1 },
};
