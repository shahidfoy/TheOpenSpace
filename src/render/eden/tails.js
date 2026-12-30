import * as THREE from 'three';
import { lean } from '../lean.js';
import { flow, Show } from '../../sim/tailMind.js';
import { glowTex } from './kit.js';

// WHAT MAKES THE FOX A KITSUNE: nine tails, and the blue fire that goes with it. The tails are one shape drawn nine times
// over (kitsune.js), each laid along a line of eight points; here are the lines. Sitting, they stand
// open behind it like a wheel of fire, moving together as in a current, with a gesture now and then (sim/tailMind.js); walking they stream back, asleep they lie round it.

const D = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
export const TAILS = 9, POINTS = 10;
// how broad one is along its way out: slim at the root, a full drop at the middle, then quickly in to a long thin point
export const breadth = (u) => { u = clamp(u, 0, 1); const a = Math.sin(Math.min(1, u / 0.52) * Math.PI / 2) ** 1.25, b = u < 0.52 ? 1 : Math.cos(((u - 0.52) / 0.48) ** 0.92 * Math.PI / 2) ** 1.28; return 0.011 * (1 - u) + 0.082 * a * Math.max(0, b); };
// the grooves carved along it, turning slowly round it as they go: 0 on the swell of a lock .. 1 down between two
export const GROOVE = `float groove(float a, float u){ float p = a * 5.0 + 0.9 * u + 0.16 * sin(u * 7.0), n = mod(floor(p + 0.5), 5.0), s = abs(fract(p) - 0.5) * 2.0; return smoothstep(0.5, 1.0, s) * (0.55 + 0.45 * sin(n * 2.3 + 1.0)) * smoothstep(0.1, 0.34, u) * smoothstep(1.0, 0.8, u); }`;
export const groove = (a, u) => { const st = (x, y, t) => { t = clamp((t - x) / (y - x), 0, 1); return t * t * (3 - 2 * t); }, p = a * 5 + 0.9 * u + 0.16 * Math.sin(u * 7), n = ((Math.floor(p + 0.5) % 5) + 5) % 5, s = Math.abs(p - Math.floor(p) - 0.5) * 2; return st(0.5, 1, s) * (0.55 + 0.45 * Math.sin(n * 2.3 + 1)) * st(0.1, 0.34, u) * (1 - st(0.8, 1, u)); };
const girth = (u) => breadth(u) * 0.62;
// open: how wide the fan; back: how far it leans, 0 upright, 90 out behind; wrap: how they curl round to the front; long; wheel: all sweeping the one way (1), or each to its own side
const HOLD = {
  sit: { open: 1.12, back: 16, wrap: 0, long: 1, s: 1, wheel: 1, own: 1 }, walk: { open: 0.5, back: 62, wrap: 0, long: 1, s: 0.7, wheel: 0.35, own: 0.55 }, look: { open: 0.8, back: 34, wrap: 0, long: 1, s: 0.9, wheel: 0.8, own: 0.9 }, watch: { open: 1.05, back: 34, wrap: 0.1, long: 1, s: 0.9, wheel: 1, own: 1 },
  run: { open: 0.7, back: 76, wrap: 0, long: 1.08, s: 0.42, wheel: 0.3, own: 0.6 },
  sleep: { open: 1.1, back: 84, wrap: 1.9, long: 0.95, s: 0.1, wheel: 0, own: 0.22 }, stretch: { open: 0.85, back: 12, wrap: 0, long: 1.04, s: 1, wheel: 0.7, own: 0.7 }, play: { open: 0.7, back: 40, wrap: 0, long: 1, s: 1, wheel: 0.5, own: 1 }, air: { open: 0.36, back: 88, wrap: 0, long: 1.05, s: 0.35, wheel: 0.2, own: 0.2 },
};
export class Fan {
  constructor(J) { this.J = J; this.now = { ...HOLD.sit }; this.t = Math.random() * 40; this.P = Array.from({ length: TAILS * POINTS }, () => V()); this.lag = Array.from({ length: TAILS * POINTS }, () => [null, 0, 0, 0]); this.show = new Show(); this.ref = V(0, 0, 1); this.turn = 0; }
  // god: 1 in its other form, the tails longer, wider and slower, as if under water
  // gait: how it is going (petMoves.js): gal, how much of a gallop; ph, where in the stride
  step(dt, M, god = 0, gait = null) {
    const gal = gait?.gal || 0, beat = (gait?.ph || 0) * Math.PI * 2;
    dt = Math.min(dt, 0.1); this.show.step(dt, M.act, god, M.form || 0); const parts = Math.max(1, Math.ceil(dt * 90)), sub = dt / parts;
    const t = (this.t += dt), N = this.now, J = this.J, T = M.hop && M.hop.k >= 0 ? HOLD.air : gal > 0.4 ? HOLD.run : HOLD[M.act] || HOLD.sit; for (const q in N) N[q] += (T[q] - N[q]) * (1 - Math.exp(-dt * (M.hop ? 9 : 3.2)));
    const d = Math.atan2(Math.sin(M.yaw - (this.yaw ?? M.yaw)), Math.cos(M.yaw - (this.yaw ?? M.yaw))); this.yaw = M.yaw; this.turn += (clamp(d / Math.max(dt, 1e-3), -3, 3) - this.turn) * (1 - Math.exp(-dt * 6));
    const v = M.v || 0; this.push = (this.push || 0) + (clamp((v - (this.v0 ?? v)) / Math.max(dt, 1e-3), -4, 4) - (this.push || 0)) * (1 - Math.exp(-dt * 7)); this.v0 = v; // (setting off, they are left behind; stopping, they come on past it)
    const go = (this.go = (this.go || 0) + (clamp(v, 0, 1) - (this.go || 0)) * (1 - Math.exp(-dt * 4)));
    const root = _r.copy(J.t0.position).applyQuaternion(J.torso.quaternion).add(J.torso.position).applyQuaternion(J.hips.quaternion).add(J.hips.position), lazy = M.act === 'sleep' ? 0.35 : 1, wag = M.act === 'pet' ? 1 : M.act === 'play' ? 0.8 : 0; root.z += 0.012;
    for (let k = 0; k < TAILS; k++) {
      const a = (k / (TAILS - 1)) * 2 - 1, side = mix(k === 4 ? 0.55 : Math.sign(a), 1, N.wheel), own = Math.sin(k * 2.4 + 1), L = (0.72 + 0.04 * own - 0.05 * Math.abs(a)) * N.long * (1 + 0.24 * god) / (POINTS - 1), p = _p.copy(root); p.x += a * 0.018; p.y += (1 - Math.abs(a)) * 0.012; p.z -= (k % 2) * 0.026; /* (every other one behind, so that they lie over and not through one another) */ this.P[k * POINTS].copy(p); let da = 0, dl = 0;
      for (let i = 1; i < POINTS; i++) {
        const u = (i - 0.5) / (POINTS - 1), S = this.lag[k * POINTS + i], G = this.show.at(a, u).map((x) => x * (1 - 0.6 * gal)), H = flow(k, t * (1 - 0.22 * god), u), mine = N.own * (1 + 0.35 * god);
        // (out, then up, then the tip over; each breathing in its own time, a wave going out along it)
        const bend = side * N.s * (0.52 * Math.cos(u * 6.1) + 2.4 * Math.max(0, u - 0.5) ** 1.4 * 2.1), wave = Math.sin(t * (1.15 + own * 0.12) * lazy - u * 2.7 + k * 0.8) * (0.03 + 0.08 * u) * (1 + 0.6 * god) * lazy + go * (1 - gal * 0.7) * 0.2 * Math.sin(t * 5.4 - u * 3.4 + k * 0.5) * (0.2 + u) + wag * Math.sin(t * 7 - u * 2.2 + k * 0.35) * 0.13 * (0.3 + u);
        const an = a * 84 * D * N.open * (1 + 0.22 * god) * (1 + G[3]) + bend * (1 - 0.35 * Math.min(1, Math.abs(G[0]))) + G[0] + wave + side * N.wrap * u * 1.35 + this.turn * 0.38 * (0.3 + u) + side * H[0] * mine, ln = (N.back + (k % 2 ? 13 : -3) + own * 3) * D + Math.sin(t * 0.8 * lazy - u * 2 + k * 1.7) * 0.03 * lazy + H[1] * mine + G[1] + clamp(v, 0, 2) * 0.16 * u + this.push * 0.12 * (0.3 + u);
        if (S[0] == null) { S[0] = an; S[1] = ln; } 
        // (each length of it hangs on a spring from the one before, slacker the farther out: it comes late, and swings on past)
        const w = (15 - u * 7.5) * (1 - 0.3 * god), c = 2 * (0.62 - 0.2 * u) * w, ta = an + da * 0.45, tl = ln + dl * 0.45; for (let z = 0; z < parts; z++) { S[2] += (w * w * (ta - S[0]) - c * S[2]) * sub; S[3] += (w * w * (tl - S[1]) - c * S[3]) * sub; S[0] += S[2] * sub; S[1] += S[3] * sub; } da = S[0] - an; dl = S[1] - ln;
        // (galloping, each stride goes out along them like a wave down a banner: quicker than the springs would let through)
        const l = L * (1 + H[2] * mine + G[2]), A = S[0] + gal * 0.3 * Math.sin(beat - u * 4.4 - k * 0.7) * (0.15 + 0.85 * u), B = S[1] + gal * 0.52 * Math.sin(beat - u * 4.2 - Math.abs(a) * 0.8 + 0.9) * (0.15 + 0.85 * u); p.x += Math.sin(A) * l; p.y += Math.cos(A) * Math.cos(B) * l; p.z -= Math.cos(A) * Math.sin(B) * l; p.y = Math.max(p.y, girth(i / (POINTS - 1)) * 0.8 + 0.008 + (k % 2) * 0.012 * lazy); // (they lie on the floor, not in it)
        this.P[k * POINTS + i].copy(p);
      }
    }
    this.ref.set(0, Math.sin(N.back * D), Math.cos(N.back * D)); return this.P;
  }
}
const _p = V(), _r = V();
// where a point of it is: on a smooth line through the eight, with the ring standing square to it (shader)
export const TAIL_GLSL = `attribute float aTail; uniform vec3 uP[${TAILS * POINTS}]; uniform vec3 uRef; vec3 tC, tT, tR, tN, tM;
  vec3 knot(int k, int i){ return uP[k * ${POINTS} + clamp(i, 0, ${POINTS - 1})]; }
  void layTail(vec3 q){ float s = q.z * ${(POINTS - 1).toFixed(1)}; int i = int(min(floor(s), ${(POINTS - 2).toFixed(1)})), k = int(aTail + 0.5); float f = s - float(i); vec3 a = knot(k, i - 1), b = knot(k, i), c = knot(k, i + 1), d = knot(k, i + 2);
    tC = 0.5 * (2.0 * b + (c - a) * f + (2.0 * a - 5.0 * b + 4.0 * c - d) * f * f + (3.0 * b - a - 3.0 * c + d) * f * f * f); tT = normalize((c - a) + 2.0 * (2.0 * a - 5.0 * b + 4.0 * c - d) * f + 3.0 * (3.0 * b - a - 3.0 * c + d) * f * f + 1e-5);
    vec3 n = normalize(cross(tT, uRef) + 1e-5), m = cross(n, tT); tR = n * q.x + m * q.y; tN = n; tM = m; }`;

// ---------------------------------------------------------------- foxfire
// a flame that burns blue on nothing: one that keeps by its feet, two small ones that wander round it
let FIRE = null;
export function foxfire(root) {
  const uT = { value: 0 }; FIRE ||= new THREE.PlaneGeometry(1, 1.5).translate(0, 0.62, 0);
  const mat = (seed) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { uT, uS: { value: seed } },
    vertexShader: `varying vec2 vU; void main(){ vU = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vU; uniform float uT, uS; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float tongue(vec2 p, float w, float tall, float sd){ float y = p.y / tall; if (y < 0.0 || y > 1.0) return 0.0; float sway = (n(vec2(y * 2.2 - uT * 1.7, sd)) - 0.5) * 0.5 * y + 0.05 * sin(uT * 3.0 + y * 5.0 + sd) * y; float r = w * pow(max(0.0, sin(pow(y, 0.52) * 3.14159)), 0.85) * (1.0 - y * 0.35) + 0.03 * (n(vec2(p.x * 9.0, p.y * 7.0 - uT * 3.2) + sd) - 0.5) * y * 3.0; return smoothstep(0.0, 0.055, r - abs(p.x - sway)); }
      void main(){ vec2 p = vec2(vU.x - 0.5, vU.y * 1.5 - 0.13); float o = max(tongue(p, 0.27, 1.28, uS), max(tongue(p + vec2(0.13, 0.0), 0.12, 0.62, uS + 3.0), tongue(p - vec2(0.14, 0.02), 0.11, 0.72, uS + 7.0))), m = tongue(p, 0.18, 0.78, uS + 1.0), c = tongue(p, 0.1, 0.44, uS + 2.0);
        float halo = exp(-dot(p - vec2(0.0, 0.28), p - vec2(0.0, 0.28)) * 9.0) * smoothstep(0.5, 0.3, abs(p.x)) * smoothstep(-0.13, 0.05, p.y); vec3 k = vec3(0.01, 0.13, 0.95) * o * (0.75 + 0.5 * p.y) + vec3(0.03, 0.5, 0.85) * m + vec3(0.5, 0.75, 0.55) * c + vec3(0.02, 0.12, 0.42) * halo; gl_FragColor = vec4(k * 1.25, 1.0);
        float cover = max(o * 0.72, c);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a = cover;
      }` });
  const L = [0, 1, 2].map((i) => { const m = new THREE.Mesh(FIRE, mat(i * 11.3)); m.frustumCulled = false; m.renderOrder = 4; root.add(m); return m; });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0x1f8fd8, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.009; root.add(pool);
  const at = V(-0.16, 0.012, 0.13);
  return (t, dt, M) => { uT.value = t; const go = M.act === 'walk' || M.hop, k = 1 - Math.exp(-dt * 2.6), to = M.v > 2.2 ? [-0.12, 0.03, -0.62] : go ? [-0.2, 0.2, -0.02] : M.act === 'sleep' ? [-0.2, 0.02, 0.2] : [-0.15, 0.014, 0.15]; at.x += (to[0] - at.x) * k; at.y += (to[1] - at.y) * k; at.z += (to[2] - at.z) * k;
    const f = 1 + 0.07 * Math.sin(t * 9) + 0.05 * Math.sin(t * 15.7), s = M.act === 'sleep' ? 0.095 : 0.165; L[0].position.copy(at); L[0].scale.set(s, s * f, s); pool.position.x = at.x; pool.position.z = at.z; pool.material.opacity = 0.62 * f * mix(1, 0.4, clamp(at.y * 5, 0, 1)); pool.scale.setScalar(s / 0.14);
    for (const i of [1, 2]) { const a = t * 0.5 + i * 3.14; L[i].position.set(Math.cos(a) * 0.44, 0.36 + 0.07 * Math.sin(t * 1.1 + i * 2), -0.05 + Math.sin(a) * 0.4); L[i].scale.set(0.042, 0.045 * f, 0.042); } };
}

