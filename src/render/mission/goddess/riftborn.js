import { poser } from './pose.js';
import { CARVE, FACE } from './riftbornFace.js';
import { POSES, SHAPE } from './riftbornPose.js';
import { paint } from './riftbornCloth.js';
import { dress } from './riftbornWear.js';

// THE RIFTBORN, "Hour Without Hands": a saint of the sword who fell out of time. Night, cold silver and porcelain, and where she is broken, the
// light of the rift. Half her face is the face of a clock; its hands are her two swords, and its ring hangs in pieces behind her.
const ROBE = `// what is under her plates: cloth as dark as the night between lamps, quilted in thin slanting lines
  vec3 robe(vec3 p){ vec3 c = vec3(0.016, 0.01, 0.03); float y = p.y * 46.0, x = abs(p.x) * 46.0; float l = min(abs(fract(y + x * 0.55) - 0.5), abs(fract(y * 0.5 - x * 0.28) - 0.5) * 2.0 + 0.3); return mix(vec3(0.05, 0.032, 0.085), c, smoothstep(0.03, 0.12, l)); }`;
// (her hands: one her own; the other, on the side of the mask, of porcelain too, jointed and cracked. Her neck is in dark cloth)
const SKIN = `vec3 paintSkin(vec3 q, vec3 tx){ vec3 base = vec3(0.88, 0.84, 0.89) * mix(1.0, clamp(tx.g / 0.72, 0.0, 1.05), 0.8); if (abs(q.x) < 0.1 && q.z < 0.005 && q.y > -0.05) return vec3(0.2, 0.19, 0.26); if (abs(q.x) < 0.47) base = abs(q.x) > 0.1 ? vec3(0.016, 0.01, 0.03) : q.y > 0.03 ? vec3(0.2, 0.185, 0.27) : mix(vec3(0.02, 0.012, 0.035), base, smoothstep(-0.0405, -0.039, q.y + q.z * 0.25)); return base; }`;
// (the light in her hem goes out under ice, and when she is hit: what is left of its colour there is taken away)
const GLOW = '(k == 0 ? (c - vec3(dot(c, vec3(0.3, 0.5, 0.2)))) * smoothstep(0.12, 0.5, c.r - c.g) : vec3(0.0))', ICE = `(vec3(0.3, 0.72, 0.98) - ${GLOW} * max(0.0, 1.0 - uIce * 0.85) / max(0.1, uIce * 0.85) / (0.3 + 0.5 * t1 + 0.5 * t2 + 1.1 * step(0.68, f)))`, HURT = `(vec3(0.95, 0.84, 0.82) - ${GLOW} * (0.45 + max(0.0, 1.0 - uFlash * 1.4) / max(0.15, uFlash * 1.4)))`;
export default {
  vrm: 'riftborn', big: 3.5, glow: 0xff3d8a, carve: CARVE, stature: { shoulder: 0.95, up: 0.13 }, glsl: { face: FACE, iris: [0.0382, 0.0588, 0.015], skin: SKIN, robe: ROBE }, wide: 0.006, eyes: { white: 0x3a2038, line: 0x1a0820, lash: 0x0c0412 },
  tone: {
    lining: ['(tx.rgb * vC * 0.8 + vec3(0.022, 0.003, 0.016))', '(tx.rgb * vC * 0.8 + vec3(0.04, 0.004, 0.026))'], skin: ['vec3(0.52, 0.46, 0.68)', 'vec3(0.98, 0.97, 1.0)', 'vec3(0.03, 0.0, 0.03)'], hair: ['vec3(0.14, 0.13, 0.2)', 'vec3(0.3, 0.08, 0.16)'],
    metal: ['vec3(0.17, 0.14, 0.27)', 'vec3(0.93, 0.91, 1.0)'], ice: ICE, hurt: HURT, light: 'vec3(1.0, 0.13, 0.36)', cloth: ['vec3(0.34, 0.28, 0.52)', 'vec3(0.12, 0.1, 0.17)'], rim: ['vec3(0.12, 0.12, 0.16)', 'vec3(0.2, 0.21, 0.27)', 'vec3(0.5, 0.53, 0.65)'], lit: ['vec3(1.0, 0.45, 0.7)', 'vec3(1.0, 0.12, 0.42)'],
  },
  paint, dress, pose: poser({ poses: POSES, shape: SHAPE, wrap: 1 }), lights: [[2.6, '', 0.1, 1.5, -0.45, 0.3], [1.6, '', 0, 0.1, -0.3, 0.3]], lightColor: 0xff2d78, motes: { n: 70, r: 4, h: 8, size: 0.06, v: 0.12 },
};
