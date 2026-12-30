import * as THREE from 'three';
import { glowSprite } from './kit.js';
import { label } from '../worlds/area.js';

// The bridge's navigation hologram: a spiral galaxy of ~16k points turning (faster near the core), rings of light
// at its rim, a marker for each place Eden can go, and over it the selected world as a holographic globe (with a
// pin on the selected place). Picking a destination on the table (ui/edenNav.js) calls select().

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

// a world as a hologram: its texture's brightness in the hologram's colour, a bright rim, scan lines
const GLOBE_FS = `
  uniform sampler2D map; uniform vec3 uCol; uniform float uTime, uHas;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
  void main(){
    float l = uHas > 0.5 ? dot(texture2D(map, vUv).rgb, vec3(0.3, 0.55, 0.15)) : 0.35 + 0.25 * sin(vUv.x * 40.0) * sin(vUv.y * 30.0);
    float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    float scan = 0.85 + 0.15 * sin(vY * 140.0 - uTime * 6.0);
    vec3 c = uCol * (0.03 + smoothstep(0.08, 0.55, l) * 0.9) * scan + uCol * fr * 0.8;
    gl_FragColor = vec4(c, 1.0);
  }`;
const GLOBE_VS = `
  varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
  void main(){ vUv = uv; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vY = position.y; gl_Position = projectionMatrix * mv; }`;

// where each world sits on the galaxy disc (fractions of its radius; Sol is out in an arm)
const SPOT = { earth: [0.62, 0.0, 0.18], moon: [0.62, 0.0, 0.18], mars: [0.62, 0.0, 0.18], eden: [0.62, 0.0, 0.18], alien: [-0.35, 0.0, -0.55], deep: [-0.2, 0.55, 0.75] };
const WORLD_COL = { earth: 0x58e4ff, moon: 0xd9e4ff, mars: 0xff8a5a, eden: 0x7dff9a, alien: 0xc07bff, deep: 0x8a9bff };
const TEX = { earth: 'earth_s', moon: 'moon_s', mars: 'mars_s' };

export class GalaxyHolo {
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
    g.add(glowSprite(0xffd8a0, R * 0.7, 0.45));
    g.add(glowSprite(0x7a8cff, R * 2.2, 0.1));
    // rim rings
    this.rings = [];
    const ringMat = (hex, o) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    for (const [r, w, hex, o] of [[1.08, 0.012, 0x7fe6ff, 0.8], [1.15, 0.006, 0x7fe6ff, 0.5], [1.24, 0.02, 0xa070ff, 0.35]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(R * r, R * (r + w), 128, 1, 0, Math.PI * (1.2 + this.rings.length * 0.3)), ringMat(hex, o));
      m.rotation.x = -Math.PI / 2;
      g.add(m); this.rings.push(m);
    }
    // destination markers
    this.markers = {};
    for (const w of Object.keys(SPOT)) {
      if (w === 'moon' || w === 'mars' || w === 'eden') continue;
      const [x, y, z] = SPOT[w], m = new THREE.Group();
      m.position.set(x * R, y * R, z * R);
      const dot = glowSprite(WORLD_COL[w], 0.5, 1); m.add(dot);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.17, 40), ringMat(WORLD_COL[w], 0.9)); ring.rotation.x = -Math.PI / 2; m.add(ring);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), ringMat(WORLD_COL[w], 0.6)); pin.position.y = 0.3; m.add(pin);
      const lab = label(w === 'earth' ? 'SOL' : w === 'alien' ? 'UNCHARTED' : 'DEEP SPACE', w === 'earth' ? 'Earth · Moon · Mars' : 'signals', '#' + new THREE.Color(WORLD_COL[w]).getHexString());
      lab.scale.set(1.6, 0.4, 1); lab.position.y = 0.8; m.add(lab);
      g.add(m);
      this.markers[w] = { group: m, ring, dot };
    }
    // the selected world, a globe hovering over the disc
    this.globeU = { map: { value: null }, uCol: { value: new THREE.Color(0x58e4ff) }, uTime: { value: 0 }, uHas: { value: 0 } };
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(0.75, 48, 32), new THREE.ShaderMaterial({ uniforms: this.globeU, vertexShader: GLOBE_VS, fragmentShader: GLOBE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.globe.position.y = 2.1;
    this.pin = new THREE.Group();
    const pinMat = ringMat(0xffffff, 0.95);
    this.pin.add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 8), pinMat)).rotation.x = Math.PI;
    this.pin.children[0].position.y = 0.09;
    this.pin.add(glowSprite(0xffffff, 0.25));
    this.globe.add(this.pin);
    g.add(this.globe);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 4), ringMat(0x7fe6ff, 0.5));
    g.add(this.beam);
    this.tex = {};
    this.time = 0;
    this.sel = null;
    this.select('earth', 35.66, 139.7);
  }
  // every place the table knows, as a point of light on the globe (shown while it is Earth)
  setDots(list) {
    if (this.dots) return;
    const p = new Float32Array(list.length * 3);
    list.forEach((d, i) => { const phi = (90 - d.lat) * Math.PI / 180, th = (d.lon + 180) * Math.PI / 180; p.set([-Math.cos(th) * Math.sin(phi) * 0.756, Math.cos(phi) * 0.756, Math.sin(th) * Math.sin(phi) * 0.756], i * 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying float vF; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = smoothstep(-0.05, 0.35, dot(normalize(normalMatrix * position), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; gl_PointSize = 26.0 / -mv.z; }', fragmentShader: 'varying float vF; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * (1.0 - r) * vF * 1.3, 1.0); }' }));
    this.dots.visible = this.sel === 'earth'; this.globe.add(this.dots);
  }
  // world: earth | moon | mars | eden | alien | deep; lat/lon puts the pin on it (Earth)
  select(world, lat = null, lon = null) {
    this.sel = world; if (this.dots) this.dots.visible = world === 'earth';
    const col = WORLD_COL[world] || 0x58e4ff;
    this.globeU.uCol.value.set(col);
    const t = TEX[world];
    if (t) {
      this.tex[t] ||= new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}planets/${t}.jpg`, (x) => { x.colorSpace = THREE.SRGBColorSpace; });
      this.globeU.map.value = this.tex[t]; this.globeU.uHas.value = 1;
    } else this.globeU.uHas.value = 0;
    this.globe.scale.setScalar(world === 'moon' ? 0.6 : world === 'mars' ? 0.7 : world === 'eden' ? 0.45 : 1);
    this.pin.visible = lat != null;
    if (lat != null) {
      // three's sphere UVs: u = 0 at -x going round; place the pin on the matching texel
      const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180;
      this.pin.position.set(-Math.cos(th) * Math.sin(phi) * 0.76, Math.cos(phi) * 0.76, Math.sin(th) * Math.sin(phi) * 0.76);
      this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.pin.position.clone().normalize());
      this.spinTo = -th + Math.PI / 2;
    } else this.spinTo = null;
    const mk = this.markers[world] || this.markers[SPOT[world] === SPOT.earth ? 'earth' : world];
    this.selMarker = mk;
    for (const m of Object.values(this.markers)) m.ring.material.opacity = m === mk ? 1 : 0.45;
  }
  update(dt, active) {
    this.time += dt;
    this.U.uTime.value = this.time;
    this.globeU.uTime.value = this.time;
    this.U.uDim.value += ((active ? 1 : 0.75) - this.U.uDim.value) * Math.min(1, dt * 3);
    this.rings.forEach((r, i) => { r.rotation.z += dt * (0.1 + i * 0.07) * (i % 2 ? -1 : 1); });
    // the globe turns, and swings to face its pin to you when a place is picked
    if (this.spinTo != null) {
      const d = Math.atan2(Math.sin(this.spinTo - this.globe.rotation.y), Math.cos(this.spinTo - this.globe.rotation.y));
      this.globe.rotation.y += d * Math.min(1, dt * 2) + dt * 0.02;
    } else this.globe.rotation.y += dt * 0.25;
    this.globe.position.y = 2.1 + Math.sin(this.time * 0.8) * 0.05;
    for (const m of Object.values(this.markers)) {
      const on = m === this.selMarker, k = on ? 1 + Math.sin(this.time * 5) * 0.2 : 1;
      m.ring.scale.setScalar(k * (on ? 1.5 : 1));
    }
    // a beam from the selected marker up to the globe
    if (this.selMarker) {
      const a = this.selMarker.group.position, b = this.globe.position;
      this.beam.position.copy(a).add(b).multiplyScalar(0.5);
      this.beam.scale.y = a.distanceTo(b);
      this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }
}
