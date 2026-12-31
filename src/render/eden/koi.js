import * as THREE from 'three';
import { lean } from '../lean.js';
import { glowSprite } from './kit.js';

// THE KOI, as a story would have them: painted in clean colour with an ink edge, trailing fins like silk, a shimmer of light
// running down their scales. A koi does not turn like a boat: its body follows the way its head has been, so it pours round a
// bend; a ribbon of light lies where it has swum, and stars come off its tail. Where they go is sim/koi.js: they idle, dance in
// two rings, and leap. And the two SPIRIT KOI, moon and blossom, who are not kept by the water: always opposite each other,
// they rise out of the pond, swim through the air, and go in again.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), hue = (c) => new THREE.Color(c);

// one koi, nose at +z. aKoi: what a point is (0 body, 1 fin, 2 eye), how far along it lies, how far round (or out along a fin)
function koiGeo() {
  const P = [], N = [], K = [], I = [], small = lean(), nz = small ? 20 : 40, na = small ? 14 : 24;
  const at = (t) => { const z = 0.262 - t * 0.5, w = 0.062 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t / 0.32)) ** 2.4)) * (1 - 0.82 * Math.max(0, (t - 0.32) / 0.68) ** 1.15), h = w * (1.06 + 0.16 * Math.sin(t * 3.1)) + 0.004 * t; return [z, t < 0.002 ? 0.001 : w, t < 0.002 ? 0.001 : h]; };
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) { const t = (i / nz) ** 1.25, [z, w, h] = at(t), a = (j / na) * Math.PI * 2, d = at(Math.min(1, t + 0.02)), e = at(Math.max(0, t - 0.02)), n = V(Math.sin(a) / w, Math.cos(a) / h, 0).normalize(); n.z = -(d[1] - e[1]) / (d[0] - e[0] || 1e-3); n.normalize(); P.push(Math.sin(a) * w, Math.cos(a) * h * (Math.cos(a) < 0 ? 0.92 : 1), z); N.push(n.x, n.y, n.z); K.push(0, t, a / (Math.PI * 2)); }
  for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const q = i * (na + 1) + j, d = q + na + 1; I.push(q, q + 1, d, q + 1, d + 1, d); }
  // a fin: root line root(u), out along dir(u), len(u) long, bowed
  const fin = (root, dir, len, bow, nu = small ? 8 : 14, nv = small ? 7 : 12) => { const o = P.length / 3, g = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; g.push(root(u).addScaledVector(dir(u), len(u) * v).add(bow(u, v))); } for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = (a, b) => g[clamp(b, 0, nv) * (nu + 1) + clamp(a, 0, nu)], n = q(i + 1, j).clone().sub(q(i - 1, j)).cross(q(i, j + 1).clone().sub(q(i, j - 1))).normalize(), p = q(i, j); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); K.push(1, i / nu, j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = o + j * (nu + 1) + i, d = q + nu + 1; I.push(q, q + 1, d, q + 1, d + 1, d); } };
  for (const s of [-1, 1]) {
    // the tail: a long veil to each side, so that it opens like a flower seen from above; breast and belly fins like sleeves
    fin((u) => V(s * u * 0.006, 0.012 - u * 0.022, -0.226), (u) => V(s * (0.06 + u * 0.78), 0.1 - u * 0.12, -1).normalize(), (u) => 0.4 * (0.62 + 0.38 * Math.cos((u - 0.42) * 2.4)) * (1 + 0.06 * Math.sin(u * 19)), (u, v) => V(s * 0.03 * Math.sin(v * 3) * u, 0.012 * Math.sin(v * 5 + u * 3) * v, 0));
    fin((u) => V(s * 0.05, -0.02 - u * 0.012, 0.136 - u * 0.036), (u) => V(s * (1 - u * 0.5), -0.06, -0.35 - u * 0.95).normalize(), (u) => 0.19 * (0.66 + 0.34 * Math.sin(u * 3.1)) * (1 + 0.05 * Math.sin(u * 17)), (u, v) => V(0, 0.022 * Math.sin(v * 2.4) - v * v * 0.02, -0.05 * v * v));
    fin((u) => V(s * 0.03, -0.045, 0.0 - u * 0.026), (u) => V(s * 0.7, -0.3, -0.9 - u * 0.5).normalize(), () => 0.105, (u, v) => V(0, -0.006 * v * v, -0.02 * v * v), 6, small ? 4 : 7);
    fin((u) => V(s * 0.014, -0.022 - u * 0.0014, 0.246), () => V(s * 0.8, -0.35, 0.1).normalize(), () => 0.03, (u, v) => V(0, -0.006 * v, -0.035 * v * v), 1, 5);
    const g = new THREE.SphereGeometry(0.0125, 12, 9), p = g.attributes.position, o = P.length / 3; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) * 0.7 + s * 0.043, p.getY(i) + 0.016, p.getZ(i) * 1.1 + 0.2); N.push(p.getX(i) / 0.0125, p.getY(i) / 0.0125, p.getZ(i) / 0.0125); K.push(2, 0, 0); } for (const q of g.index.array) I.push(q + o);
  }
  fin((u) => V(0, 0.066 - u * 0.02 + 0.006 * Math.sin(u * 3.1), 0.07 - u * 0.17), (u) => V(0, 1, -1.0 - u * 0.9).normalize(), (u) => 0.105 * (1 - u * 0.45) * Math.min(1, u * 7 + 0.35), (u, v) => V(0.012 * Math.sin(v * 2.6) * v, 0, 0), 14);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aKoi', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); return g;
}
// ground, patches, touches, the light it gives; as breeders name them: kohaku, sanke, yamabuki, showa; then moon and blossom
const BREED = [['#fff6f0', '#f4482c', '#f4482c', '#ff8fae'], ['#fff8f2', '#ea3524', '#26243a', '#7fe6ff'], ['#ffc04a', '#ffe08a', '#f58f1e', '#ffdc6a'], ['#2a2840', '#f4512c', '#fff2e6', '#b48cff'], ['#dff6ff', '#8fd4ff', '#5a8cff', '#7feaff'], ['#fff0f6', '#ff9cc6', '#ff5f9e', '#ff9fd0']];

const VERT = `attribute vec3 aKoi, aSwim, aA, aB, aC, aL; attribute vec4 aBend; attribute vec2 aWho; varying vec3 vK, vP, vN, vW, vA, vB, vC, vL; varying vec2 vWho; varying float vGlow;
  void main() { vK = aKoi; vP = position; vA = aA; vB = aB; vC = aC; vL = aL; vWho = aWho; vGlow = aSwim.z; vec3 p = position, n = normal; float ph = aSwim.x, amp = aSwim.y;
    if (aKoi.x == 1.0) { float v = aKoi.z, side = sign(p.x + 1e-5) * step(0.004, abs(p.x)); // silk: each fin waves from its root outward, late at its hem
      p.y += (sin(ph * 0.55 - v * 3.6 + aKoi.y * 2.6 + side) * 0.034 + sin(ph * 0.9 - v * 6.0 + aKoi.y * 5.0) * 0.009) * v * step(0.004, abs(p.x)); p.x += sin(ph * 0.8 - v * 3.2 + aKoi.y * 2.2) * 0.022 * v; }
    float s = max(0.0, -p.z), w = clamp((0.2 - p.z) / 0.62, 0.0, 1.35); // the stroke runs down the body; and all of it lies along the way it came
    p.x += sin(ph + p.z * 7.0) * amp * w * w; vec2 b = (aBend.xy + aBend.zw * s) * s * s; float sl = 1.0 / sqrt(1.0 + dot(b, b) * 2.0 / max(s * s, 0.02)); p.xy += b; p.z = p.z < 0.0 ? p.z * mix(1.0, sl, 0.7) : p.z;
    vec4 q = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = q.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * q; }`;
const FRAG = `varying vec3 vK, vP, vN, vW, vA, vB, vC, vL; varying vec2 vWho; varying float vGlow; uniform float uT;
  float kh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float kn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kh(i), kh(i + vec2(1,0)), f.x), mix(kh(i + vec2(0,1)), kh(i + vec2(1,1)), f.x), f.y); }
  void main() { vec3 v = normalize(cameraPosition - vW), n = normalize(vN), c; if (vK.x > 0.5 && vK.x < 1.5 && dot(n, v) < 0.0) n = -n; float al = 1.0, kind = vWho.x, id = vWho.y * 17.0, lit = smoothstep(0.40, 0.44, dot(n, normalize(vec3(0.38, 0.80, 0.46))) * 0.5 + 0.5), spirit = step(3.5, kind);
    float run = fract(vK.y * 0.9 - uT * 0.32 + vWho.y * 0.37), wave = smoothstep(0.0, 0.12, run) * smoothstep(0.42, 0.12, run);
    if (vK.x < 0.5) {
      vec2 q = vP.xz; float back = smoothstep(-0.018, 0.012, vP.y), a = kn(q * vec2(13.0, 9.0) + id) + 0.16 * kn(q * 40.0 + id) - 0.08, b = kn(q * vec2(19.0, 15.0) + id + 31.0) + 0.12 * kn(q * 50.0 + id), w = fwidth(a) + 0.008;
      c = mix(vA, vB, smoothstep(0.53 - w, 0.53 + w, a) * back); c = mix(c, vC, smoothstep(0.75 - w, 0.75 + w, b) * back * step(0.5, kind)); if (kind == 0.0) c = mix(c, vB, smoothstep(0.026 + 0.001, 0.026 - 0.001, length((q - vec2(0.0, 0.205)) * vec2(1.0, 0.8))) * back);
      vec2 sc = vec2(vK.z * 22.0, vK.y * 26.0); sc.x += 0.5 * mod(floor(sc.y), 2.0); vec2 sf = fract(sc) - vec2(0.5, 0.0); float r = length(vec2(sf.x, sf.y * 0.62)), ed = smoothstep(0.40, 0.50, r) * smoothstep(0.24, 0.30, vK.y) * back;
      c *= 1.0 - 0.13 * ed; c = mix(c * vec3(0.62, 0.55, 0.80), c, lit); float gill = smoothstep(0.006, 0.003, abs(vK.y - 0.2 - 0.9 * abs(vP.y - 0.005))) * step(abs(vP.y), 0.045); c *= 1.0 - gill * 0.35;
      c += vL * (ed * 0.75 + 0.12) * wave * (0.45 + vGlow + spirit * 0.5); // (the shimmer, scale by scale)
      float g = pow(max(0.0, dot(n, normalize(v + vec3(0.38, 0.80, 0.46)))), 60.0); c += smoothstep(0.35, 0.45, g) * 0.4; // (wet)
      c = mix(c, mix(vec3(0.10, 0.05, 0.13), vL * 0.9, spirit), smoothstep(0.36, 0.26, abs(dot(n, v))));
    } else if (vK.x < 1.5) { // fins: the body's colour at the root, thinning to light at the hem, with fine rays and a bright edge
      float u = vK.y, o = vK.z, ray = smoothstep(0.30, 0.0, abs(fract(u * 9.0) - 0.5)), root = 1.0 - smoothstep(0.05, 0.5, o + 0.1 * kn(vec2(u * 9.0, id))); vec3 b = kind == 3.0 ? mix(vA, vC, 0.35) : kind == 2.0 ? vA : mix(vA, vB, 0.55);
      c = mix(mix(vA, vL, 0.35 + 0.35 * o), b, root * 0.85) * mix(0.85, 1.05, lit); c = mix(c, vec3(1.0), ray * 0.22); float hem = smoothstep(0.90, 0.95, o); c += vL * (hem * 0.55 + wave * 0.25 + vGlow * 0.25);
      al = mix(0.95, 0.34, smoothstep(0.0, 0.85, o)) + ray * 0.12 + hem * 0.3 + spirit * 0.06;
    } else { vec3 w = normalize(vN); c = mix(vec3(0.03, 0.015, 0.05), vL * 0.5, smoothstep(-0.15, -0.7, w.y)); c = mix(c, vec3(1.3), smoothstep(0.86, 0.90, dot(w, normalize(v + vec3(0.0, 0.55, 0.0))))); }
    c = mix(c, vL, spirit * 0.10) * (1.0 + spirit * 0.12); float m = max(c.r, max(c.g, c.b)), top = 0.86 + spirit * 0.3 + vGlow * 0.15; c *= top / max(top, m); gl_FragColor = vec4(c, min(1.0, al));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// a set of koi in one draw: each { x, y, z, yaw, pitch, roll, ph, v, size, kind, glow, path }
class Shoal {
  constructor(S, geo, fish, uT, order) {
    const n = fish.length, g = geo.clone(), A = (k, w, f) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); if (f) fish.forEach((q, i) => a.array.set(f(q, i), i * w)); g.setAttribute(k, a); return a; }, rgb = (q, i) => hue(BREED[q.kind][i]).toArray();
    this.fish = fish; this.swim = A('aSwim', 3); this.bend = A('aBend', 4); A('aA', 3, (q) => rgb(q, 0)); A('aB', 3, (q) => rgb(q, 1)); A('aC', 3, (q) => rgb(q, 2)); A('aL', 3, (q) => rgb(q, 3)); A('aWho', 2, (q, i) => [q.kind, i + 1]);
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uT }, transparent: true, side: THREE.DoubleSide }), n); this.m.frustumCulled = false; this.m.renderOrder = order; S.add(this.m);
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.J = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = V(); this.s = V(); this.d = V();
  }
  update() {
    this.fish.forEach((f, i) => {
      this.Q.setFromEuler(this.E.set(-f.pitch, f.yaw, f.roll)); this.m.setMatrixAt(i, this.M.compose(this.p.set(f.x, f.y, f.z), this.Q, this.s.setScalar(f.size))); this.J.copy(this.Q).invert();
      // (where its own path lies behind it, near and far, seen from its head: the body is laid along that)
      const L = [0.24, 0.6].map((s) => { const q = behind(f, s * f.size, this.d); q.set(q.x - f.x, q.y - f.y, q.z - f.z).applyQuaternion(this.J).divideScalar(f.size); return [clamp(q.x, -0.7 * s, 0.7 * s) / (s * s), clamp(q.y, -0.7 * s, 0.7 * s) / (s * s)]; }), k = [0, 1].map((c) => { const b = (L[1][c] - L[0][c]) / 0.36; return [L[0][c] - b * 0.24, b]; });
      const now = [k[0][0], k[1][0], k[0][1], k[1][1]], b = (f.bend ||= now.slice()); for (let c = 0; c < 4; c++) b[c] += (now[c] - b[c]) * 0.18; this.bend.setXYZW(i, ...b); this.swim.setXYZ(i, f.ph, 0.03 + Math.min(0.05, f.v * 0.03), f.glow);
    }); this.m.instanceMatrix.needsUpdate = this.bend.needsUpdate = this.swim.needsUpdate = true;
  }
}
// the way it came: points laid down as it goes, newest first
function lay(f, step, most) { const P = (f.path ||= []), a = P[0]; if (!a || Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) > step) { const o = P.length >= most ? P.pop() : {}; o.x = f.x; o.y = f.y; o.z = f.z; P.unshift(o); } }
function behind(f, d, out) { let x = f.x, y = f.y, z = f.z; for (const q of f.path) { const l = Math.hypot(q.x - x, q.y - y, q.z - z); if (l >= d) { const k = d / l; return out.set(x + (q.x - x) * k, y + (q.y - y) * k, z + (q.z - z) * k); } d -= l; x = q.x; y = q.y; z = q.z; } return out.set(x - Math.sin(f.yaw) * d, y, z - Math.cos(f.yaw) * d); }

// ribbons of light where they have been
class Wakes {
  constructor(S, fish, n, uT) {
    this.fish = fish; this.n = n; const N = fish.length * n * 2, g = new THREE.BufferGeometry(), side = [], col = [], I = []; fish.forEach((f, k) => { const c = hue(BREED[f.kind][3]); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { side.push(s, i / (n - 1), f.wide); col.push(c.r, c.g, c.b); } for (let i = 0; i < n - 1; i++) { const a = (k * n + i) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    this.P = new THREE.BufferAttribute(new Float32Array(N * 4), 4); this.D = new THREE.BufferAttribute(new Float32Array(N * 3), 3); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aP', this.P); g.setAttribute('aD', this.D); g.setAttribute('aS', new THREE.Float32BufferAttribute(side, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aP; attribute vec3 aD, aS, aCol; uniform float uT; varying vec3 vC; varying vec3 vS; void main(){ vC = aCol * aP.w; vS = aS; vec4 w = modelMatrix * vec4(aP.xyz, 1.0); vec3 s = cross(aD, cameraPosition - w.xyz); s = s / max(length(s), 1e-4); float u = aS.y; w.xyz += s * aS.x * aS.z * (0.35 + 0.65 * sin(3.1416 * min(1.0, u * 1.2 + 0.1))) * (1.0 - u * 0.55); w.y += sin(uT * 1.6 + u * 9.0) * 0.05 * u * aS.z * 4.0; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uT; varying vec3 vC; varying vec3 vS; void main(){ float x = vS.x, u = vS.y, e = 1.0 - x * x; float th = 0.0; for (int i = 0; i < 3; i++) { float f = float(i); th += smoothstep(0.16, 0.0, abs(x - 0.72 * sin(u * (5.0 + f * 2.0) - uT * (1.1 + f * 0.4) + f * 2.1))); } float a = (e * e * 0.30 + th * 0.42 * e) * smoothstep(0.0, 0.10, u) * pow(1.0 - u, 1.4); gl_FragColor = vec4(vC * a, 1.0); }' })); this.m.frustumCulled = false; this.m.renderOrder = 3; S.add(this.m);
  }
  update() {
    const P = this.P.array, D = this.D.array, n = this.n; let o = 0, d = 0;
    this.fish.forEach((f) => { let px = f.x, py = f.y, pz = f.z; for (let i = 0; i < n; i++) { const q = i ? f.path[Math.min(f.path.length, i) - 1] || f : f, a = f.light; if (i) { if (q.x !== px || q.z !== pz || q.y !== py) { this.dx = px - q.x; this.dy = py - q.y; this.dz = pz - q.z; } } else { this.dx = Math.sin(f.yaw); this.dy = 0; this.dz = Math.cos(f.yaw); } for (let s = 0; s < 2; s++) { P[o++] = q.x; P[o++] = q.y; P[o++] = q.z; P[o++] = a; D[d++] = this.dx; D[d++] = this.dy; D[d++] = this.dz; } px = q.x; py = q.y; pz = q.z; } }); this.P.needsUpdate = this.D.needsUpdate = true;
  }
}
// stars off their tails
class Stars {
  constructor(S, n) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.l = new Float32Array(n * 2); this.c = new Float32Array(n * 3); const g = new THREE.BufferGeometry(), A = (k, a, w) => { const q = new THREE.BufferAttribute(a, w); g.setAttribute(k, q); return q; }; this.at = [A('position', this.p, 3), A('aL', this.l, 2), A('aC', this.c, 3)];
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uH: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 aL; attribute vec3 aC; uniform float uH; varying vec3 vC; varying float vK; void main(){ vC = aC; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vK = sin(3.1416 * clamp(aL.x, 0.0, 1.0)) * (0.65 + 0.35 * sin(aL.x * 26.0 + aL.y * 90.0)); gl_PointSize = aL.x <= 0.0 ? 0.0 : min(uH * 0.08, uH * aL.y / -mv.z) * (0.5 + 0.5 * vK); }', fragmentShader: 'varying vec3 vC; varying float vK; void main(){ vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float r = length(q), s = 0.045 / (q.x * q.y * 6.0 + 0.045) * smoothstep(1.0, 0.1, r) + smoothstep(0.26, 0.0, r); gl_FragColor = vec4(mix(vC, vec3(1.0), smoothstep(0.4, 1.2, s)) * s * vK, 1.0); }' }));
    m.frustumCulled = false; m.renderOrder = 4; m.onBeforeRender = (r) => { m.material.uniforms.uH.value = r.getDrawingBufferSize(_d).y; }; S.add(m);
  }
  add(x, y, z, kind, size, rise = 0.05, k = 0.1) { const i = (this.i = (this.i + 1) % this.n), c = hue(BREED[kind][3]); this.p.set([x + (Math.random() - 0.5) * k, y + (Math.random() - 0.5) * k, z + (Math.random() - 0.5) * k], i * 3); this.v.set([(Math.random() - 0.5) * k, rise * (0.5 + Math.random()), (Math.random() - 0.5) * k], i * 3); this.l.set([1, size * (0.5 + Math.random() * 0.8)], i * 2); this.c.set([c.r, c.g, c.b], i * 3); }
  step(dt) { for (let i = 0; i < this.n; i++) if (this.l[i * 2] > 0) { this.l[i * 2] -= dt * 0.55; for (let q = 0; q < 3; q++) this.p[i * 3 + q] += this.v[i * 3 + q] * dt; } for (const a of this.at) a.needsUpdate = true; }
}
const _d = new THREE.Vector2(), _t = V();

// the spirit koi's way: a tall ring that stands on the pond. a: where on it (0 and π in the water)
function way(a, t, [cx, cz], out) { const h = Math.abs(Math.sin(a)); return out.set(cx + Math.cos(a) * (3.5 + 0.35 * Math.sin(t * 0.11)), 0.16 + 3.35 * h ** 1.25 + 0.14 * Math.sin(a * 5 + t * 0.4) * h, cz + Math.sin(a) * 1.7 + 0.35 * Math.sin(a * 2)); }

export class Koi {
  // hit(x, z, k): something breaks the surface there
  // level: how high the water stands, a number or (x, z) → one. spirits: the two who fly
  constructor(S, school, { centre, level, hit, T, spirits = true }) {
    Object.assign(this, { S, school, centre, hit, T }); const high = typeof level === 'function' ? level : () => level; this.level = spirits ? level : 0; this.high = high; const small = lean(), geo = koiGeo(); school.fish.forEach((f, i) => { f.kind = i % 4; }); this.draw = school.fish.map((f) => ({ f, kind: f.kind, size: f.size * 1.12, wide: 0.12, x: f.x, y: high(f.x, f.z) - 0.2, lv: high(f.x, f.z), z: f.z, yaw: f.yaw, pitch: 0, roll: 0, ph: f.ph, v: 0, glow: 0, light: 0.3 }));
    this.spirits = (spirits ? [0, 1] : []).map((i) => ({ kind: 4 + i, a: i * Math.PI + 0.6, size: 1.95, wide: 0.24, x: 0, y: 0.2, z: 0, yaw: 0, pitch: 0, roll: 0, ph: i * 2, v: 1.2, glow: 0.35, light: 1.15, wet: false }));
    for (const s of this.spirits) { way(s.a, 0, centre, _t); s.x = _t.x; s.y = _t.y; s.z = _t.z; for (let i = 60; i > 0; i--) { way(s.a - i * 0.045, 0, centre, _t); const [x, y, z] = [s.x, s.y, s.z]; Object.assign(s, { x: _t.x, y: _t.y, z: _t.z }); lay(s, 0.1, 40); Object.assign(s, { x, y, z }); } }
    for (const f of this.draw) lay(f, 0.05, 26);
    this.shoal = new Shoal(S, geo, this.draw, T, -1); this.pair = spirits ? new Shoal(S, geo, this.spirits, T, 2) : null; this.wakes = new Wakes(S, this.draw, small ? 14 : 24, T); this.trails = spirits ? new Wakes(S, this.spirits, small ? 26 : 40, T) : null; this.stars = new Stars(S, small ? 110 : 260);
    this.glows = this.spirits.map((s) => [glowSprite(hue(BREED[s.kind][3]).getHex(), 1.9, 0.3), glowSprite(hue(BREED[s.kind][3]).getHex(), 2.4, 0.3)]); for (const L of this.glows) for (const q of L) S.add(q);
  }
  update(dt) {
    dt = Math.min(0.05, Math.max(0, dt)); const t = this.T.value, D = this.school.dancing || 0, ease = 1 - Math.exp(-dt * 5);
    for (const d of this.draw) {
      const f = d.f, y0 = d.y; d.x = f.x; d.z = f.z; d.yaw = f.yaw; d.v = f.v; d.ph = f.ph; d.lv += (this.high(f.x, f.z) - d.lv) * (1 - Math.exp(-dt * 9)); d.y = d.lv - 0.2 + f.y * 0.12 + Math.sin(f.ph * 0.23) * 0.025 + (f.h || 0); const p = Math.atan2((d.y - y0) / Math.max(dt, 1e-3), Math.max(0.35, f.v)); d.pitch += (clamp(p, -1, 1) - d.pitch) * (f.h ? 0.35 : ease); d.roll += (clamp(-(f.turn || 0) * 0.35, -0.5, 0.5) - d.roll) * ease;
      const want = f.h ? 1 : D * 0.8 + (f.up ? 0.35 : 0); d.glow += (want - d.glow) * dt * 2; d.light = 0.2 + d.glow * 0.9 + Math.min(0.25, f.v * 0.2); lay(d, 0.055, 26);
      if (Math.random() < dt * (0.25 + d.glow * 7)) { behind(d, 0.42 * d.size, _t); this.stars.add(_t.x, Math.max(d.lv + 0.02, _t.y), _t.z, d.kind, 0.055, 0.12); }
    }
    this.spirits.forEach((s, i) => {
      // (the two keep opposite each other; slow over the top, quick going in)
      const o = this.spirits[1 - i], apart = Math.atan2(Math.sin(o.a - s.a - Math.PI), Math.cos(o.a - s.a - Math.PI)), e = 0.02; way(s.a + e, t, this.centre, _t); const x = _t.x, y = _t.y, z = _t.z; way(s.a, t, this.centre, _t); const dx = x - _t.x, dy = y - _t.y, dz = z - _t.z, l = Math.hypot(dx, dy, dz), want = clamp(1.45 - (_t.y - 1.5) * 0.28 - dy / l * 0.35, 0.8, 1.9); s.v += (want - s.v) * dt * 2; s.a += ((s.v * dt) / l) * e * (1 + clamp(apart, -0.4, 0.4) * 0.5); way(s.a, t, this.centre, _t);
      s.x = _t.x; s.y = _t.y; s.z = _t.z; const yaw = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)); s.yaw = yaw; s.pitch = Math.asin(clamp(dy / l, -1, 1)); s.roll += (clamp(-turn / Math.max(dt, 0.004) * 0.3, -0.7, 0.7) - s.roll) * dt * 2.5; s.ph += dt * (3.4 + s.v * 1.6); lay(s, 0.1, 40);
      const wet = s.y < this.level; if (wet !== s.wet) { s.wet = wet; this.hit(s.x, s.z, wet ? 1 : 0.8); for (let k = 0; k < (lean() ? 12 : 26); k++) this.stars.add(s.x, this.level + 0.05, s.z, s.kind, 0.09, 0.7, 0.7); }
      if (Math.random() < dt * 26) { behind(s, (0.35 + Math.random() * 0.8) * s.size, _t); this.stars.add(_t.x, _t.y, _t.z, s.kind, 0.085, -0.1, 0.3); }
      const [a, b] = this.glows[i], up = clamp((s.y - this.level) / 2.4, 0, 1); a.position.set(s.x, s.y, s.z); a.material.opacity = 0.16 + 0.03 * Math.sin(t * 2 + i * 3); b.position.set(s.x, this.level + 0.04, s.z); b.material.opacity = 0.24 * (1 - up);
    });
    this.shoal.update(); this.pair?.update(); this.wakes.update(); this.trails?.update(); this.stars.step(dt);
  }
}
