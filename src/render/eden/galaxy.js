import * as THREE from 'three';
import { glowSprite } from './kit.js';

// The galaxy of the navigation table's map (navMap.js): a spiral of ~16k points turning (faster near the core), rings of
// light at its rim, and a marker for each region Eden knows of.

const N = 16000;
const rng = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += rng(); return (u - 2) / 2; };

const POINT_VS = `
  attribute float aSize; attribute float aR; attribute vec3 aCol;
  uniform float uTime, uScale, uDim; varying vec3 vCol; varying float vA;
  void main(){
    float a = -uTime * 0.12 / (aR + 0.35);
    float c = cos(a), s = sin(a);
    vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vCol = aCol; vA = uDim;
  }`;
const POINT_FS = `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 d = gl_PointCoord - 0.5; float r = dot(d, d);
    if (r > 0.25) discard;
    // normal blending with the brightness as alpha: a disc seen edge-on piles up to its colour, never to a blinding sum
    float m = max(max(vCol.r, vCol.g), max(vCol.b, 0.001));
    gl_FragColor = vec4(vCol / m * 0.95, (1.0 - r * 4.0) * min(1.0, m * 2.2) * vA);
  }`;

// where each region is on the disc (fractions of its radius; Sol is out in an arm)
const SPOT = { sol: [0.62, 0.0, 0.18], alien: [-0.35, 0.0, -0.55], deep: [-0.2, 0.35, 0.75] };
const COL = { sol: 0x58e4ff, alien: 0xc07bff, deep: 0x8a9bff };

export class GalaxyDisc {
  constructor(R = 3) {
    this.R = R;
    const g = (this.group = new THREE.Group());
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), rr = new Float32Array(N);
    const core = new THREE.Color(0xffe6b8), arm = new THREE.Color(0x6a8cff), pink = new THREE.Color(0xff7ad9), cyan = new THREE.Color(0x7fe6ff), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const inCore = i < N * 0.18;
      const r = inCore ? Math.abs(gauss()) * 0.22 : 0.12 + Math.pow(rng(), 0.75) * 0.88;
      const armI = (i % 4), a = armI * Math.PI / 2 + r * 6.2 + gauss() * (inCore ? 3 : 0.32 * (1.1 - r));
      const rad = r * R;
      pos[i * 3] = Math.cos(a) * rad; pos[i * 3 + 2] = Math.sin(a) * rad;
      pos[i * 3 + 1] = gauss() * R * (inCore ? 0.09 : 0.035) * (1.2 - r);
      rr[i] = r;
      const k = rng();
      c.copy(core).lerp(k < 0.5 ? arm : k < 0.8 ? cyan : pink, Math.min(1, r * 1.5));
      c.multiplyScalar(inCore ? 0.3 : (0.16 + rng() * 0.3) * (1.2 - r * 0.5));
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = inCore ? 1.6 + rng() * 1.4 : 1.2 + rng() * 2.4 + (rng() < 0.02 ? 5 : 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aR', new THREE.BufferAttribute(rr, 1));
    this.U = { uTime: { value: 0 }, uScale: { value: 40 }, uDim: { value: 0.8 } };
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: POINT_VS, fragmentShader: POINT_FS, transparent: true, depthWrite: false }));
    pts.frustumCulled = false;
    g.add(pts);
    this.glows = [glowSprite(0xffd8a0, R * 0.7, 0.45), glowSprite(0x7a8cff, R * 2.2, 0.1)]; for (const q of this.glows) { q.userData.o = q.material.opacity; g.add(q); }
    // rim rings
    this.rings = [];
    const ringMat = (hex, o) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    for (const [r, w, hex, o] of [[1.08, 0.012, 0x7fe6ff, 0.8], [1.15, 0.006, 0x7fe6ff, 0.5], [1.24, 0.02, 0xa070ff, 0.35]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(R * r, R * (r + w), 128, 1, 0, Math.PI * (1.2 + this.rings.length * 0.3)), ringMat(hex, o));
      m.rotation.x = -Math.PI / 2;
      m.userData.o = o; g.add(m); this.rings.push(m);
    }
    this.markers = {};
    for (const w of Object.keys(SPOT)) {
      const [x, y, z] = SPOT[w], m = new THREE.Group(); m.position.set(x * R, y * R, z * R);
      const dot = glowSprite(COL[w], 0.5, 1), ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.17, 40), ringMat(COL[w], 0.9)); ring.rotation.x = -Math.PI / 2; m.add(dot, ring); g.add(m);
      this.markers[w] = { group: m, ring, dot };
    }
    this.time = 0; this.select('sol');
  }
  select(id) { this.sel = this.markers[id] || this.markers.sol; }
  // dim: how bright, 0 .. 1; own: the map shows the galaxy itself now, and the regions can be picked
  update(dt, dim, own) {
    this.time += dt; this.U.uTime.value = this.time; this.U.uDim.value = dim; this.group.visible = dim > 0.01;
    this.rings.forEach((r, i) => { r.rotation.z += dt * (0.1 + i * 0.07) * (i % 2 ? -1 : 1); r.material.opacity = r.userData.o * dim; });
    for (const q of this.glows) q.material.opacity = q.userData.o * dim;
    for (const m of Object.values(this.markers)) { const on = m === this.sel, k = on ? 1.5 + Math.sin(this.time * 5) * 0.25 : 1; m.group.visible = own; m.ring.scale.setScalar(k); m.ring.material.opacity = on ? 1 : 0.5; }
  }
}
