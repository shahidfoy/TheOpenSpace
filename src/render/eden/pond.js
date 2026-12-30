import * as THREE from 'three';
import { Ripples } from '../../sim/ripples.js';
import { School } from '../../sim/koi.js';
import { audio } from '../../audio/audio.js';
import { lean } from '../lean.js';
import { Batch, decorMats, line, turned } from './decor.js';
import { Adrift, boulder, cascade, deepBed, lotus, mist, padGeo, rockMat } from './pondDress.js';
import { glowSprite } from './kit.js';

// THE GARDEN'S WATER: pools whose surface moves (sim/ripples.js) wherever something touches it: your legs, a koi coming up,
// the waterfall, a petal. And THE KOI POND: water that looks far deeper than it is, with light down in it; a fall in two
// drops over mossed rock, lotuses, paper lanterns adrift, mist, a red bridge, a stone lantern, and the koi, which you can
// feed. Two of them give light.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = { value: 0 };

// the surface: what it stands over seen through it, tinted by how deep it is; the roof's light and the blossom above in it,
// both bent by the ripples. inside: the bank's shape for the shader ('' for a rectangle that fills its field)
function surface(R, { tint = 0x0f5560, clear = 0.42, bank = '1.0', fall = 0, lights = null, foot = [0, 0, 0] } = {}) {
  const NL = lights ? lights.length : 0;
  const data = new Uint8Array(R.nx * R.nz * 4); for (let i = 0; i < data.length; i += 4) data.set([128, 128, 128, 255], i);
  const tex = new THREE.DataTexture(data, R.nx, R.nz); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: T, uH: { value: tex }, uBox: { value: new THREE.Vector4(R.x0, R.z0, R.w, R.d) }, uTint: { value: new THREE.Color(tint) }, uClear: { value: clear }, uFall: { value: fall }, ...(NL ? { uL: { value: lights }, uFoot: { value: V(...foot) } } : {}), uPx: { value: new THREE.Vector2(1 / R.nx, 1 / R.nz) } },
    vertexShader: `uniform sampler2D uH; uniform vec4 uBox; varying vec3 vW; varying vec2 vU;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vU = (w.xz - uBox.xy) / uBox.zw; w.y += (texture2D(uH, vU).b - 0.502) * 0.16; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${NL ? `uniform vec4 uL[${NL}]; uniform vec3 uFoot;` : ''} uniform sampler2D uH; uniform float uT, uClear, uFall; uniform vec3 uTint; uniform vec4 uBox; varying vec3 vW; varying vec2 vU;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
      void main(){
        float bank = ${bank}; if (bank < 0.0) discard;
        vec4 s = texture2D(uH, vU); vec2 g = (s.rg - 0.502) * 1.5;
        vec2 q = vW.xz; g += (vec2(n2(q * 2.1 + uT * 0.35), n2(q * 2.1 + 17.0 - uT * 0.3)) - 0.5) * 0.16 + (vec2(n2(q * 6.0 - uT * 0.8), n2(q * 6.0 + 31.0 + uT * 0.7)) - 0.5) * (0.07 + uFall * 0.3);
        vec3 N = normalize(vec3(g.x, 1.0, g.y)), E = normalize(cameraPosition - vW), L = reflect(-E, N); L.y = abs(L.y);
        float F = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(N, E)), 4.2);
        vec2 up = q + L.xz / max(0.12, L.y) * 6.0;                                    // where that ray meets what is overhead
        float bloom = smoothstep(7.5, 4.0, length(up - vec2(-38.0, 0.0))) * (0.55 + 0.6 * n2(up * 1.4));
        vec3 sky = mix(vec3(0.05, 0.09, 0.11), vec3(0.20, 0.30, 0.34), smoothstep(0.1, 0.9, L.y)) + vec3(0.95, 0.42, 0.62) * bloom * 0.55;
        sky += vec3(1.0, 0.88, 0.66) * (pow(max(0.0, dot(L, normalize(vec3(0.5, 0.8, -0.35)))), 420.0) * 5.0 + pow(max(0.0, dot(L, normalize(vec3(0.5, 0.8, -0.35)))), 24.0) * 0.16);
        float crest = smoothstep(0.02, 0.2, s.b - 0.502) * 0.35, foam = uFall * smoothstep(0.45, 1.25, n2(q * 5.0 + vec2(uT * 1.6, uT * 0.4)) * 0.6 + n2(q * 13.0 - vec2(uT * 2.1, 0.0)) * 0.4 + smoothstep(2.4, 0.0, q.x - uBox.x) * 0.7);
        float edge = bank < 0.04 ? smoothstep(0.04, 0.0, bank) * 0.35 : 0.0;
        vec3 c = mix(uTint * 0.55, sky, clamp(F * 1.15, 0.0, 1.0)) + vec3(0.55, 0.8, 0.85) * crest + vec3(0.8, 0.95, 1.0) * (foam * 0.6 + edge * 0.3);
        ${NL ? `
        // white water where the fall lands, rings running out from it
        float ft = distance(q * vec2(0.62, 1.0), uFoot.xy * vec2(0.62, 1.0)), fz = smoothstep(uFoot.z, 0.0, ft + (n2(q * 5.0 - uT * 1.2) - 0.5) * 0.7); foam += fz * (0.45 + 0.9 * n2(q * 11.0 + vec2(0.0, uT * 2.2))) + smoothstep(0.93, 1.0, sin(ft * 9.0 - uT * 3.2)) * smoothstep(2.6, 0.5, ft) * 0.22; c += vec3(0.7, 0.95, 1.0) * fz * 0.4;
        // each lantern's and each lotus's light: a pool round it, and a broken streak towards you
        vec2 to = normalize(cameraPosition.xz - q); for (int i = 0; i < ${NL}; i++) { vec2 d = q - uL[i].xy + g * 0.9; float al = dot(d, to), ac = abs(dot(d, vec2(-to.y, to.x))), l = length(d); vec3 hue = uL[i].w < 0.5 ? vec3(1.0, 0.52, 0.17) : uL[i].w < 1.5 ? vec3(1.0, 0.42, 0.72) : vec3(0.35, 0.9, 1.0);
          float s2 = exp(-ac * 9.0) * smoothstep(-0.1, 0.25, al) * smoothstep(1.9, 0.2, al) * (0.45 + 0.8 * n2(vec2(ac * 6.0, al * 9.0 - uT))); c += hue * uL[i].z * (exp(-l * l * 3.2) * 0.42 + s2 * (uL[i].w < 0.5 ? 0.75 : 0.22)); }` : ''}
        gl_FragColor = vec4(c, clamp(uClear + F * 0.75 + crest + foam * 0.6 + edge * 0.4, 0.0, 0.97));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { m, sync() { R.write(data); tex.needsUpdate = true; } };
}
// a bed of pebbles with the light the ripples throw on it
function bedMat(tint = [0.32, 0.36, 0.34]) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: T, uTint: { value: new THREE.Color(...tint) } },
    vertexShader: 'varying vec2 vQ; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vQ = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uTint; varying vec2 vQ;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      vec3 cell(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), h = h2(i + o); vec2 r = o + 0.5 + 0.42 * sin(t + 6.283 * h) - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
      void main(){
        vec3 p = cell(vQ * 9.0, 1.0); float gap = smoothstep(0.02, 0.16, p.y - p.x);
        vec3 c = uTint * (0.35 + p.z * 0.75) * mix(0.3, 1.0, gap) * mix(vec3(1.0), vec3(1.1, 0.92, 0.78), step(0.7, p.z));
        vec3 a = cell(vQ * 1.5 + uT * 0.06, uT * 0.9); float light = pow(1.0 - smoothstep(0.0, 0.22, a.y - a.x), 3.0);
        c = c * 0.75 + vec3(0.7, 0.95, 0.85) * light * 0.13;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// drops thrown up, falling back
class Drops {
  constructor(S, n) {
    this.n = n; this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.i = 0; this.left = 0;
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.a = new THREE.BufferAttribute(this.life, 1); g.setAttribute('aL', this.a);
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float aL; varying float vL; void main(){ vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aL <= 0.0 ? 0.0 : (14.0 + 14.0 * aL) / -mv.z; }', fragmentShader: 'varying float vL; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0 || vL <= 0.0) discard; gl_FragColor = vec4(vec3(0.75, 0.92, 0.98), (1.0 - r * r) * min(1.0, vL * 3.0) * 0.85); }' }));
    m.frustumCulled = false; S.add(m);
  }
  burst(x, y, z, n, k, dx = 0, dz = 0) {
    for (let q = 0; q < n; q++) { const i = (this.i = (this.i + 1) % this.n), a = Math.random() * 6.283, s = (0.4 + Math.random() * 0.8) * k; this.p.set([x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1], i * 3); this.v.set([Math.cos(a) * s * 0.8 + dx, 1.1 + Math.random() * 1.9 * k, Math.sin(a) * s * 0.8 + dz], i * 3); this.life[i] = 1; }
    this.left = 1.4;
  }
  step(dt, hit) {
    if (this.left <= 0) return;
    this.left -= dt;
    for (let i = 0; i < this.n; i++) if (this.life[i] > 0) { const k = i * 3; this.v[k + 1] -= 9.8 * dt; for (let q = 0; q < 3; q++) this.p[k + q] += this.v[k + q] * dt; this.life[i] -= dt * 0.9; if (this.p[k + 1] < 0.3 && this.v[k + 1] < 0) { this.life[i] = 0; if (Math.random() < 0.35) hit(this.p[k], this.p[k + 2]); } }
    this.g.attributes.position.needsUpdate = true; this.a.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the pond's shape
// how far inside it a place is: 1 in the middle, 0 at the bank, less than 0 on land. An uneven oval, the same in the shader
const PC = [-27.2, 7.1], PR = [5.15, 3.65];
export function room(x, z) { const u = (x - PC[0]) / PR[0], v = (z - PC[1]) / PR[1], a = Math.atan2(v, u); return 1 - Math.hypot(u, v) / (1 + 0.07 * Math.sin(a * 3 + 0.6) + 0.045 * Math.cos(a * 5)); }
const ROOM_GLSL = `(1.0 - length((vW.xz - vec2(${PC[0].toFixed(3)}, ${PC[1].toFixed(3)})) / vec2(${PR[0].toFixed(3)}, ${PR[1].toFixed(3)})) / (1.0 + 0.07 * sin(atan((vW.z - ${PC[1].toFixed(3)}) / ${PR[1].toFixed(3)}, (vW.x - (${PC[0].toFixed(3)})) / ${PR[0].toFixed(3)}) * 3.0 + 0.6) + 0.045 * cos(atan((vW.z - ${PC[1].toFixed(3)}) / ${PR[1].toFixed(3)}, (vW.x - (${PC[0].toFixed(3)})) / ${PR[0].toFixed(3)}) * 5.0)))`;
const rim = (a, k = 1) => { const r = (1 + 0.07 * Math.sin(a * 3 + 0.6) + 0.045 * Math.cos(a * 5)) * k; return [PC[0] + Math.cos(a) * PR[0] * r, PC[1] + Math.sin(a) * PR[1] * r]; };
const LEVEL = 0.33;
// where the fall lands, the lotuses [x, z, size, 0 rose / 1 moon-blue], and how many lanterns are adrift
export const FALL = [-29.6, 9.75];
const BLOOMS = [[-30.9, 5.5, 0.27, 0], [-28.3, 4.75, 0.22, 1], [-31.3, 7.7, 0.2, 1], [-23.3, 6.2, 0.26, 0], [-24.0, 9.0, 0.22, 0]], LANTERNS = () => (lean() ? 3 : 5), _c = new THREE.Color();

// a koi, 60 cm of it, nose at +z: body and fins in one shape, its colours laid on in patches. kind: which patches
function koiGeo(kind) {
  const D = decorMats(), B = new Batch(), C = [['#f4efe4', '#ff5a24', '#ff5a24'], ['#f6f1e8', '#e8321e', '#1a1a20'], ['#ffb02e', '#ffcb5e', '#ff9a1e'], ['#22242c', '#f3eee2', '#ff6a2a'], ['#d8fbff', '#9fe8ff', '#ffffff']][kind];
  const patch = (x, y, z) => { const n = Math.sin(z * 17 + kind * 2.1) + Math.sin(x * 31 + z * 9 + kind) * 0.7 + (y > 0 ? 0.35 : -1.1); const m = Math.sin(z * 26 + x * 40 + kind * 4) + (y > 0.02 ? 0.1 : -1.2); return n > 0.55 ? C[1] : m > 0.72 ? C[2] : C[0]; };
  const body = turned([[0, -0.27], [0.012, -0.262], [0.022, -0.2], [0.045, -0.08], [0.064, 0.05], [0.062, 0.14], [0.046, 0.215], [0.024, 0.255], [0, 0.265]], 14); body.rotateX(Math.PI / 2);
  B.add(D.paint, body, 0, 0, 0, { sx: 0.8, sy: 1.08, color: patch });
  const fin = (pts) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.quadraticCurveTo(...p); const g = new THREE.ShapeGeometry(s, 4), b = g.clone(), k = b.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; b.computeVertexNormals(); return [g, b]; };
  const col = kind === 4 ? '#8fe6ff' : kind === 3 ? '#4a4a58' : kind === 2 ? '#ffd68a' : '#fff2e4';
  for (const g of fin([[0, 0], [0.09, 0.05, 0.2, 0.09], [0.13, 0.0, 0.17, -0.02], [0.11, -0.04, 0.17, -0.09], [0.07, -0.05, 0, 0]])) B.add(D.paint, g, 0, 0, -0.24, { ry: Math.PI / 2, color: col });          // tail
  for (const g of fin([[-0.09, 0], [-0.05, 0.085, 0.02, 0.07], [0.09, 0.04, 0.11, 0], [0, 0, -0.09, 0]])) B.add(D.paint, g, 0, 0.055, 0.0, { ry: Math.PI / 2, color: col });                                     // back
  for (const s of [-1, 1]) for (const g of fin([[0, 0], [0.06, 0.05, 0.13, 0.0], [0.09, -0.05, 0, -0.035], [0, -0.02, 0, 0]])) B.add(D.paint, g, s * 0.04, -0.02, 0.13, { rx: -Math.PI / 2, ry: 0, sx: s, color: col }); // sides
  for (const s of [-1, 1]) B.add(D.paint, new THREE.SphereGeometry(0.0085, 6, 5), s * 0.034, 0.018, 0.2, { color: '#0a0a0c' });
  return B.by.get(D.paint);
}
class KoiMesh {
  constructor(S, school, merge) {
    this.sets = []; const N = school.fish.length, kinds = Math.min(5, N);
    this.U = { uT: T };
    for (let k = 0; k < kinds; k++) {
      const of = school.fish.filter((_, i) => i % kinds === k), g = merge(koiGeo(k)), sw = new THREE.InstancedBufferAttribute(new Float32Array(of.length * 3), 3); g.setAttribute('aSwim', sw);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide });
      if (k === 4) { mat.emissive.set(0x4fd8ff); mat.emissiveIntensity = 1.5; this.spirits = of; this.glows = of.map(() => { const q = glowSprite(0x5fe0ff, 1.5, 0.34); S.add(q); return q; }); } // (the spirit koi)
      // (it swims in its own shader: the bend runs down the body and is widest at the tail)
      mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSwim;').replace('#include <begin_vertex>', 'vec3 transformed = position; { float w = clamp((0.2 - position.z) / 0.62, 0.0, 1.0); transformed.x += sin(aSwim.x + position.z * 7.0) * aSwim.y * w * w + aSwim.z * (0.2 - position.z) * (0.2 - position.z); }'); };
      const m = new THREE.InstancedMesh(g, mat, of.length); m.frustumCulled = false; S.add(m); this.sets.push({ m, of, sw });
    }
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.s = V(1, 1, 1); this.p = V(0, 0, 0);
  }
  update() {
    this.spirits?.forEach((f, i) => { this.glows[i].position.set(f.x, 0.34, f.z); this.glows[i].material.opacity = 0.3 + 0.08 * Math.sin(T.value * 1.7 + i * 2); });
    for (const { m, of, sw } of this.sets) {
      of.forEach((f, i) => { this.E.set(-f.y * 0.35, f.yaw, 0); this.M.compose(this.p.set(f.x, 0.13 + f.y * 0.13 + Math.sin(f.ph * 0.13) * 0.02, f.z), this.Q.setFromEuler(this.E), this.s.setScalar(f.size)); m.setMatrixAt(i, this.M); sw.setXYZ(i, f.ph, 0.035 + Math.min(0.07, f.v * 0.05), Math.max(-1.1, Math.min(1.1, (f.turn || 0) * 0.7))); });
      m.instanceMatrix.needsUpdate = true; sw.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------- the water of the whole Garden
export class GardenWater {
  constructor(A, S, merge) {
    this.A = A; this.S = S; this.merge = merge; this.pools = []; this.drops = new Drops(S, lean() ? 70 : 150); this.stride = 0; this.t = 0; this.was = null;
    // (what the character's legs meet: parkour.js wades by it)
    const hit = { y: LEVEL, base: LEVEL, bed: 0, depth: LEVEL, slopeX: 0, slopeZ: 0 };
    A.water = { y: LEVEL, contains: (x, z) => !!this.at(x, z), at: (x, z) => { const p = this.at(x, z); if (!p) return null; hit.y = hit.base = hit.depth = p.y; return hit; } };
  }
  at(x, z) { return this.pools.find((p) => p.has(x, z)) || null; }
  // a plain pool inside a stone rim
  pool(x0, z0, x1, z1, { fall = 0, y = 0.28, ...o } = {}) {
    const R = new Ripples(x0, z0, x1, z1, undefined, lean() ? 0.24 : 0.17), W = surface(R, { fall, ...o }), P = { R, W, y, fall, has: (x, z) => x > x0 && x < x1 && z > z0 && z < z1 };
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, R.nx >> 1, R.nz >> 1), m = new THREE.Mesh(g, W.m); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); this.S.add(m);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), (this.bed ||= bedMat())); b.rotation.x = -Math.PI / 2; b.position.set(m.position.x, 0.07, m.position.z); this.S.add(b);
    this.pools.push(P); return P;
  }
  koiPond(ctx) {
    const { A, S } = this, D = decorMats(), B = new Batch(), [cx, cz] = PC, x0 = cx - PR[0] * 1.13, x1 = cx + PR[0] * 1.13, z0 = cz - PR[1] * 1.13, z1 = cz + PR[1] * 1.13;
    this.lights = Array.from({ length: LANTERNS() + BLOOMS.length }, (_, i) => { const b = BLOOMS[i - LANTERNS()]; return new THREE.Vector4(b ? b[0] : 0, b ? b[1] : 0, 0.8, b ? 1 + b[3] : 0); });
    const R = new Ripples(x0, z0, x1, z1, (x, z) => room(x, z) > 0, lean() ? 0.22 : 0.15), W = surface(R, { tint: 0x0b4a50, clear: 0.12, bank: ROOM_GLSL, lights: this.lights, foot: [FALL[0], FALL[1], 0.95] });
    const P = (this.pond = { R, W, y: LEVEL, fall: 0, has: (x, z) => room(x, z) > 0.01 }); this.pools.push(P);
    const flat = (mat, y, nx = 1, nz = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz), mat); m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); S.add(m); return m; };
    const outline = new THREE.Shape(Array.from({ length: 64 }, (_, i) => { const [x, z] = rim((i / 64) * Math.PI * 2, 1.04); return new THREE.Vector2(x, z); })), bed = new THREE.ShapeGeometry(outline); bed.rotateX(Math.PI / 2); { const k = bed.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; bed.computeVertexNormals(); }
    const bm = new THREE.Mesh(bed, deepBed(ROOM_GLSL, T)); bm.position.y = 0.07; S.add(bm); flat(W.m, LEVEL, R.nx >> 1, R.nz >> 1);
    // the boulders round it: no two alike, mossy on top, each with a wall you step over
    let s = 5; const Q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const stones = Array.from({ length: 5 }, () => boulder(Q)), rock = rockMat(LEVEL, [FALL[0], FALL[1], 1.7]), TONE = ['#77787c', '#8a857d', '#6a6e74', '#928b80'];
    const lay = (x, y, z, sx, sy, sz, ry = Q() * 6.28, i = (Q() * 5) | 0) => B.add(rock, stones[i], x, y, z, { ry, rx: (Q() - 0.5) * 0.3, rz: (Q() - 0.5) * 0.3, sx, sy, sz, color: TONE[(Q() * 4) | 0] });
    const N = 34;
    for (let i = 0; i < N; i++) {
      const a = ((i + Q() * 0.5) / N) * Math.PI * 2, [x, z] = rim(a, 1.05 + Q() * 0.04), k = 0.26 + Q() * Q() * 0.42; if (Math.abs(x + 26) < 1.2 && (z < 4.2 || z > 10)) continue; // (the bridge's ends)
      lay(x, 0.06 + Q() * 0.05, z, k * 1.25, k * (0.65 + Q() * 0.35), k * 1.05); if (Q() < 0.55) { const [u, v] = rim(a + 0.09, 1.13 + Q() * 0.07); lay(u, 0.02, v, k * 0.45, k * 0.35, k * 0.45); }
      A.collider(x - 0.2, 0, z - 0.2, 0.4, 0.4, 0.4);
    }
    // ---- the fall: rock piled against the far bank, a basin half way up it, and water over two lips
    const [fx, fz] = FALL;
    for (const [x, y, z, sx, sy, sz, ry] of [
      [-1.55, 0.35, 0.75, 0.85, 0.95, 0.75, 0.4], [1.5, 0.3, 0.7, 0.8, 0.85, 0.7, 2.1], [-2.15, 0.15, 0.45, 0.6, 0.5, 0.55, 1], [2.2, 0.12, 0.5, 0.5, 0.45, 0.5, 4], [0, 0.5, 1.12, 1.35, 0.8, 0.82, 0.1], // the foot
      [-1.25, 1.15, 1.35, 0.72, 0.85, 0.65, 3.3], [1.2, 1.1, 1.4, 0.7, 0.75, 0.7, 5.2], [0.05, 1.45, 1.95, 1.05, 1.0, 0.65, 2.7], [-1.9, 0.6, 1.5, 0.7, 0.85, 0.7, 2], [1.85, 0.55, 1.5, 0.7, 0.8, 0.7, 0.9],         // the middle
      [-0.85, 2.15, 1.95, 0.55, 0.7, 0.5, 1.4], [0.88, 2.05, 1.95, 0.5, 0.58, 0.5, 4.4], [0.1, 2.55, 2.4, 0.75, 0.5, 0.4, 0.3],                                                                              // the top
    ]) lay(fx + x, y, fz + z, sx, sy, sz, ry);
    const basin = new THREE.MeshStandardMaterial({ color: 0x0d5a62, emissive: 0x0a6a78, emissiveIntensity: 0.5, roughness: 0.06, metalness: 0.1 }), sheet = new THREE.CircleGeometry(1, 24); sheet.rotateX(-Math.PI / 2);
    B.add(basin, sheet, fx, 1.262, fz + 1.08, { sx: 0.7, sz: 0.48 }).add(basin, sheet, fx, 2.42, fz + 2.0, { sx: 0.4, sz: 0.36 });
    cascade(S, T, fx, fz + 0.32, 1.5, LEVEL, 1.24, 0.42); cascade(S, T, fx, fz + 1.36, 0.85, 1.25, 2.4, 0.42);
    A.collider(fx - 2.1, 0, fz + 0.45, 4.2, 1.0, 1.75); A.collider(fx - 1.4, 1.0, fz + 1.2, 2.8, 1.7, 1.1);
    mist(S, T, Array.from({ length: lean() ? 6 : 14 }, () => [fx + (Q() - 0.5) * 1.5, LEVEL + 0.05, fz - 0.15 + (Q() - 0.5) * 0.5]), { size: 0.75, k: 0.13, rise: 0.75 });
    mist(S, T, Array.from({ length: lean() ? 9 : 24 }, (_, i) => { const [x, z] = rim(i * 2.4, 0.25 + Q() * 0.75); return [x, LEVEL + 0.12 + Q() * 0.15, z]; }), { size: 2.3, k: 0.075 });
    { const back = glowSprite(0x3fd8e8, 3.2, 0.2); back.position.set(fx, 1.1, fz + 0.1); S.add(back); }

    // ---- lotuses with light in them, among leaves; the leaves keep to the shallows
    const petals = (this.petals = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.3 })); petals.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }), pad = padGeo(), c0 = new THREE.Color(), tone = (rim_, mid) => (x, _, z) => { const q = Math.hypot(x, z), t = Math.atan2(z, x), vein = Math.abs(((t * 11) / 6.283) % 1) < 0.12 ? 0.35 : 0; return c0.set(mid).lerp(_c.set(rim_), Math.min(1, q ** 5 + vein * q)).getHex(); };
    const put = (x, z, r, i) => B.add(leaf, pad, x, LEVEL + 0.018 + (i % 7) * 0.0035, z, { ry: Q() * 6, s: r, color: [tone('#7a4a3a', '#2c6b3c'), tone('#86a84a', '#2f7a3e'), tone('#6a8a3c', '#235c3a')][i % 3] });
    let li = 0; for (const [x, z, r, kind] of BLOOMS) {
      for (let k = 0; k < 4; k++) { const a = k * 1.65 + x, q = 0.3 + Q() * 0.16; put(x + Math.cos(a) * q, z + Math.sin(a) * q, 0.16 + Q() * 0.13, li++); }
      lotus(B, petals, D, x, LEVEL + 0.05, z, r, kind ? '#4fc8ff' : '#ff4f9e', kind ? '#eafcff' : '#ffeaf2', x); const g = glowSprite(kind ? 0x6fe0ff : 0xff7ab8, r * 4.6, 0.26); g.position.set(x, LEVEL + 0.18, z); S.add(g); (this.blooms ||= []).push(g);
    }
    for (let i = 0; i < 22; i++) { let x, z, n = 0; do { x = cx + (Q() - 0.5) * 10; z = cz + (Q() - 0.5) * 7; } while ((room(x, z) < 0.07 || room(x, z) > 0.3 || Math.abs(x + 26) < 1.2 || Math.hypot(x - fx, z - fz) < 1.6) && ++n < 60); if (n < 60) put(x, z, 0.12 + Q() * 0.17, li++); }
    // ---- reeds of light: little caps that glow, in the damp between the rocks
    for (const [x, z] of [[fx - 2.35, fz + 0.1], [fx + 2.45, fz + 0.05], [-32.2, 8.9], [-32.5, 5.7], [-22.1, 8.7], [-23.0, 4.0], [-30.4, 3.55]]) for (let k = 0; k < 5; k++) { const h = 0.14 + Q() * 0.2, u = x + (Q() - 0.5) * 0.5, v = z + (Q() - 0.5) * 0.4, w = 0.04 + Q() * 0.05; B.add(D.pale, new THREE.CylinderGeometry(0.008, 0.013, h, 5), u, h / 2 + 0.03, v).add(D.cyan, turned([[w, 0], [w * 0.95, w * 0.35], [w * 0.55, w * 0.85], [0, w]], 9), u, h + 0.02, v); }
    this.adrift = new Adrift(S, LANTERNS(), LEVEL);
    for (const [x, y, z, col, i] of [[fx + 0.2, 1.5, fz - 1.4, 0x6fe8ff, 9], [-24.2, 1.3, 7.2, 0xffa860, 6]]) { const l = new THREE.PointLight(col, i, 9, 1.5); l.position.set(x, y, z); l.userData.room = 'garden'; S.add(l); }

    // the bridge: red lacquer, arched, black caps with a line of gold, over the garden's cross path
    const bx = -26, bz0 = 3.0, bz1 = 11.2, L = bz1 - bz0, up = (k) => 0.98 * Math.sin(Math.PI * Math.min(1, Math.max(0, k))) ** 0.85, red = '#b3261c', n = 26;
    const plank = new THREE.BoxGeometry(1.75, 0.055, (L / n) * 0.9);
    for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, y = up(k), sl = Math.atan2(up(k + 0.02) - up(k - 0.02), 0.04 * L); B.add(D.paint, plank, bx, y + 0.02, bz0 + k * L, { rx: -sl, color: i % 2 ? '#8a5a38' : '#7c4f31' }); A.collider(bx - 0.88, 0, bz0 + (i / n) * L, 1.76, y + 0.045, L / n); }
    for (const q of [-1, 1]) {
      const curve = (dy, t, c, m = D.paint) => B.add(m, line(Array.from({ length: 21 }, (_, i) => V(bx + q * 0.88, up(i / 20) + dy, bz0 + (i / 20) * L)), t, false, 8), 0, 0, 0, { color: c });
      curve(-0.05, 0.085, '#8e1d15'); curve(0.86, 0.05, red); curve(0.5, 0.03, red); curve(0.91, 0.014, 0, D.gold);
      for (let i = 0; i <= 6; i++) { const k = i / 6, y = up(k); B.add(D.paint, new THREE.CylinderGeometry(0.055, 0.06, 1.05, 8), bx + q * 0.88, y + 0.45, bz0 + k * L, { color: red }).add(D.dark, turned([[0.075, 0], [0.075, 0.05], [0.05, 0.09], [0.06, 0.14], [0, 0.23]], 10), bx + q * 0.88, y + 0.97, bz0 + k * L); }
      for (let i = 0; i < 12; i++) A.collider(bx + q * 0.88 - 0.06, up((i + 0.5) / 12), bz0 + (i / 12) * L, 0.12, 0.95, L / 12);
    }
    // a stone lantern on the bank, lit
    const lan = B.at(-32.9, 0, 9.9), st = '#8b8a86'; for (const prof of [[[0.3, 0], [0.26, 0.12], [0.12, 0.18], [0.1, 0.75], [0.26, 0.86], [0.27, 0.92], [0, 0.92]], [[0.17, 1.28], [0.42, 1.24], [0.4, 1.3], [0.14, 1.5], [0.05, 1.56], [0.08, 1.63], [0, 1.72]]]) { lan.add(D.paint, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 6), 0, 0, 0, { color: st }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; lan.add(D.paint, new THREE.BoxGeometry(0.05, 0.36, 0.05), Math.cos(a) * 0.17, 1.09, Math.sin(a) * 0.17, { color: st }); } lan.add(D.warm, new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), 0, 1.08, 0); A.collider(-33.2, 0, 9.6, 0.6, 1.7, 0.6);
    B.flush(S);
    for (const [x, z, h] of [[-32.6, 5.2, 1.2], [-21.6, 9.4, 1.3], [-22.2, 4.6, 0.9]]) ctx.trees.push([x, 0.02, z, h, 'grass'], [x + 0.6, 0.02, z + 0.4, h * 0.8, 'flowering']);

    ctx.trees.push([fx - 2.3, 0, fz + 1.75, 4.6, 'cherry_bloom'], [fx + 2.0, 0.02, fz + 1.9, 0.9, 'flowering'], [fx - 1.6, 1.5, fz + 1.7, 0.6, 'scrub'], [fx + 1.35, 1.6, fz + 1.65, 0.55, 'scrub'], [fx + 0.1, 2.75, fz + 2.35, 0.6, 'flowering']);

    // ---- the koi, and the food you throw them
    this.school = new School(lean() ? 9 : 14, { cx, cz, room }); this.koi = new KoiMesh(S, this.school, this.merge);
    this.pellets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 7, 5), new THREE.MeshStandardMaterial({ color: 0xb5793a, roughness: 0.8 }), 60); this.pellets.count = 0; this.pellets.frustumCulled = false; S.add(this.pellets); this.flying = [];
    const say = () => (this.school.food.length > 24 ? 'The koi have plenty for now' : 'Feed the koi');
    for (const [x, y, z, r] of [[-26, 0.9, 7.1, 1.7], [-29.6, 0, 3.0, 1.5], [-33, 0, 7.4, 1.5], [-32.6, 0, 9.6, 1.0], [-21.2, 0, 7.6, 1.5], [-22.9, 0, 3.0, 1.0]]) A.interact.push({ pos: V(x, y, z), r, text: say, act: 'koi' });
  }
  // a handful from `from`, towards the way you look
  feed(from, yaw) {
    if (!this.pond || this.school.food.length + this.flying.length > 28) return false;
    let dx = Math.sin(yaw), dz = Math.cos(yaw), far = 2.2;
    if (room(from.x + dx * far, from.z + dz * far) < 0.12) { const d = Math.hypot(PC[0] - from.x, PC[1] - from.z) || 1; dx = (PC[0] - from.x) / d; dz = (PC[1] - from.z) / d; far = Math.min(2.6, d); }
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.75; this.flying.push({ x0: from.x, y0: from.y + 1.15, z0: from.z, x1: from.x + dx * far + Math.cos(a) * r, z1: from.z + dz * far + Math.sin(a) * r, k: -i * 0.03 }); }
    audio.garden.throwFood(); return true;
  }
  // who: the character's controller, when they are in the Garden
  update(dt, who, seen) {
    T.value += dt; this.t += dt;
    if (!seen) return;
    // legs in the water: rings from every stride, drops with the quick ones, and the sound of it
    let wader = null;
    const p = who?.pos, P = p && this.at(p.x, p.z), wet = P && p.y < P.y - 0.02;
    if (wet) {
      const v = Math.hypot(who.vel.x, who.vel.z), k = Math.min(1, v / 6); wader = { x: p.x, z: p.z, v };
      const side = Math.sin(this.stride * 4.9) * 0.13, ox = Math.cos(who.yaw) * side, oz = -Math.sin(who.yaw) * side;
      if (v > 0.35) P.R.push(p.x + ox + Math.sin(who.yaw) * 0.14, p.z + oz + Math.cos(who.yaw) * 0.14, (0.05 + k * 0.1) * Math.min(1, dt * 60), 0.32);
      if (!this.was) { const h = Math.min(1, 0.35 + Math.max(0, -(this.fell || 0)) / 7); P.R.push(p.x, p.z, 0.35 + h * 0.4, 0.45); this.drops.burst(p.x, P.y, p.z, Math.round(8 + h * 26), 0.6 + h * 0.7); audio.garden.step(h); this.stride = 0; }
      const before = Math.floor(this.stride / 0.64); this.stride += v * dt;
      if (Math.floor(this.stride / 0.64) !== before) { P.R.push(p.x + ox, p.z + oz, 0.16 + k * 0.22, 0.3); this.drops.burst(p.x + ox, P.y, p.z + oz, Math.round(2 + k * 13), 0.35 + k * 0.6, who.vel.x * 0.3, who.vel.z * 0.3); audio.garden.step(0.15 + k * 0.7); }
    }
    this.was = wet; if (who) this.fell = who.vel.y;
    this.drops.step(dt, (x, z) => this.at(x, z)?.R.push(x, z, 0.05, 0.16));
    // the waterfall never lets its basin rest; a petal lands on the others now and then
    for (const q of this.pools) { if (q.fall) for (let i = 0; i < 2; i++) q.R.push(q.R.x0 + 0.3 + Math.random() * 0.9, q.R.z0 + 1 + Math.random() * (q.R.d - 2), 0.12 * Math.min(1, dt * 60), 0.3); else if (Math.random() < dt * 0.7) q.R.push(q.R.x0 + Math.random() * q.R.w, q.R.z0 + Math.random() * q.R.d, 0.035, 0.18); }
    if (this.school) {
      for (const e of this.school.step(dt, P === this.pond ? wader : null)) { this.pond.R.push(e.x, e.z, 0.2, 0.26); audio.garden.plop(0.5); if (Math.random() < 0.4) this.drops.burst(e.x, LEVEL, e.z, 3, 0.4); }
      for (const f of this.school.fish) if (f.v > 1.1 && Math.random() < dt * 9) this.pond.R.push(f.x, f.z, 0.05, 0.25);
      this.koi.update(); this.adrift.update(this.t, dt, rim, this.lights);
      const beat = 0.5 + 0.5 * Math.sin(this.t * 0.8); this.petals.emissiveIntensity = 0.24 + 0.16 * beat; this.blooms.forEach((g, i) => { g.material.opacity = 0.2 + 0.1 * Math.sin(this.t * 0.8 + i); });
      if (Math.random() < dt * 26) this.pond.R.push(FALL[0] + (Math.random() - 0.5) * 1.2, FALL[1] - 0.05 + (Math.random() - 0.5) * 0.3, 0.1, 0.24);
      const M = this.M ||= new THREE.Matrix4(); let n = 0;
      this.flying = this.flying.filter((f) => { f.k += dt * 1.9; const k = Math.max(0, f.k); if (k >= 1) { if (this.school.throwFood(f.x1, f.z1)) this.pond.R.push(f.x1, f.z1, 0.09, 0.17); return false; } if (n < 60) this.pellets.setMatrixAt(n++, M.makeTranslation(f.x0 + (f.x1 - f.x0) * k, f.y0 + (LEVEL - f.y0) * k + Math.sin(k * Math.PI) * 0.55, f.z0 + (f.z1 - f.z0) * k)); return true; });
      for (const f of this.school.food) if (n < 60) this.pellets.setMatrixAt(n++, M.makeTranslation(f.x, LEVEL + 0.015 + Math.sin(this.t * 2 + f.x * 5) * 0.008, f.z));
      this.pellets.count = n; this.pellets.instanceMatrix.needsUpdate = true;
    }
    for (const q of this.pools) if (q.R.step(dt)) q.W.sync();
  }
}

// the fall itself: sheets of water at three speeds, breaking into threads on the way down, and the mist at its foot
export function waterfall(S, x, z, w, h) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: T }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec3 p = position; float k = 1.0 - uv.y; p.z += (1.0 - pow(1.0 - min(1.0, k * 3.0), 2.0)) * 0.42 + k * 0.12; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vU;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
      void main(){ float k = 1.0 - vU.y, fall = sqrt(k + 0.02) * 5.2, wob = (n2(vec2(vU.x * 6.0, uT * 0.6)) - 0.5) * 0.05 * k; float x = vU.x + wob;
        float a = n2(vec2(x * 26.0, fall * 2.0 - uT * 3.4)), b = n2(vec2(x * 62.0 + 9.0, fall * 3.4 - uT * 5.0)), c = n2(vec2(x * 11.0 + 4.0, fall * 1.1 - uT * 2.3));
        float body = c * 0.5 + a * 0.4 + b * 0.35, torn = smoothstep(0.25 + k * 0.28, 0.85, body), e = smoothstep(0.0, 0.1 + n2(vec2(k * 9.0 - uT, 3.0)) * 0.07, vU.x) * smoothstep(1.0, 0.9 - n2(vec2(k * 9.0 - uT, 8.0)) * 0.07, vU.x);
        float foam = smoothstep(0.1, 0.0, vU.y) + smoothstep(0.62, 0.95, body);
        vec3 col = mix(vec3(0.05, 0.17, 0.21), vec3(0.36, 0.55, 0.62), torn) + foam * 0.16;
        gl_FragColor = vec4(col, (0.3 + torn * 0.5 + foam * 0.16) * e); }`,
  });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 12, 24), m); g.position.set(x, 0.25 + h / 2, z); g.rotation.y = Math.PI / 2; S.add(g);
  const n = lean() ? 60 : 130, p = new Float32Array(n * 3), a = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([x + 0.4 + Math.random() * 1.6, 0.25, z + (Math.random() - 0.5) * w], i * 3); a[i] = Math.random(); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('aP', new THREE.BufferAttribute(a, 1));
  const mist = new THREE.Points(G, new THREE.ShaderMaterial({ uniforms: { uT: T }, transparent: true, depthWrite: false, vertexShader: 'attribute float aP; uniform float uT; varying float vA; void main(){ float k = fract(aP + uT * (0.18 + aP * 0.16)); vec3 q = position; q.y += k * (0.6 + aP * 1.5); q.x += k * 1.1; vA = sin(k * 3.1416) * 0.07; vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(220.0, (260.0 + 500.0 * k) / -mv.z); }', fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(0.55, 0.68, 0.74), pow(1.0 - r, 1.6) * vA); }' })); mist.frustumCulled = false; S.add(mist);
}
