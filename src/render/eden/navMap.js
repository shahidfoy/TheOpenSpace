import * as THREE from 'three';
import { GalaxyDisc } from './galaxy.js';
import { glowSprite } from './kit.js';
import { MOONS, RINGS, SITES, SIZE } from '../../data/worldSites.js';
import { BODY, helioAU } from '../../sim/orbits.js';
import { arc, clamp, offGlobe, onGlobe, subSun } from '../../ui/navGeo.js';

// THE MAP OVER THE NAVIGATION TABLE, in three steps: the GALAXY with the regions Eden knows of, the SOLAR SYSTEM with every
// world where it is today, and one WORLD as a globe with the places to land on it. It turns under your hand, comes nearer,
// and says what is under the pointer. A line of light runs from where you are to where you are going.
//
//   map.select(world, lat, lon)      where you are going (it goes to the step that shows it, unless { stay: true })
//   map.go(level, body)              'galaxy' | 'sol' | 'world'
//   map.drag(dx, dy) · map.zoom(f)   by hand (px; > 1 nearer)
//   map.pick(x, y, camera, w, h)     what is there: { item } a place · { lat, lon } · { world } · { region } · null
//   map.names(camera, w, h)          the names to write on it, best first
//   map.setDots(list) · map.setHome({ world, lat, lon, trip })
//   map.view                         where the camera likes to be: { rad, y, look }
// The names and all else that is written are the page's (ui/edenUi.js).

const GR = 1.55, UP = 2.15, SOL_Y = 1.15; // the globe's radius and how high it floats; the solar system's plane
const Vx = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const PIC = `${import.meta.env.BASE_URL}planets/`;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _ray = new THREE.Raycaster(), _s = new THREE.Sphere(), _q = new THREE.Quaternion();

const VS = 'varying vec2 vUv; varying vec3 vP, vN, vV; void main(){ vUv = uv; vP = position; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
// a world: its own picture, lit by the Sun, the lights of its cities on the night side, a fine net of degrees, a bright rim
const WORLD_FS = `
  uniform sampler2D map, dark; uniform vec3 uSun, uRim; uniform float uK, uDark, uNet, uFlat, uHas, uSea; varying vec2 vUv; varying vec3 vP, vN, vV;
  float net(vec2 g){ vec2 w = fwidth(g) * 1.1, d = abs(fract(g - 0.5) - 0.5); vec2 l = 1.0 - smoothstep(vec2(0.0), max(w, vec2(1e-5)), d); return max(l.x, l.y); }
  void main(){
    vec3 n = normalize(vP), day = uHas > 0.5 ? texture2D(map, vUv).rgb : vec3(0.05, 0.12, 0.18);
    float w = smoothstep(0.0, 0.012, day.b - max(day.r, day.g * 1.05)) * (1.0 - smoothstep(0.1, 0.3, day.g)); day = mix(day * (1.0 + 0.7 * uSea), vec3(0.014, 0.085, 0.2) + day * 0.8, w * uSea); // (the photographs' seas are all but black)
    float l = mix(smoothstep(-0.14, 0.3, dot(n, uSun)), 1.0, uFlat), f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
    vec3 c = day * (0.3 + 0.95 * l) + texture2D(dark, vUv).rgb * vec3(1.5, 1.2, 0.8) * (1.0 - l) * uDark + vec3(0.02, 0.05, 0.09) * (1.0 - l);
    c += uRim * net(vUv * vec2(24.0, 12.0)) * 0.13 * uNet * step(0.02, min(vUv.y, 1.0 - vUv.y)) + uRim * f * 0.9;
    gl_FragColor = vec4(c, uK);
    #include <colorspace_fragment>
  }`;
const AIR_FS = 'uniform vec3 uRim; uniform float uK; varying vec3 vN, vV; void main(){ float f = pow(max(0.0, dot(normalize(vN), normalize(vV)) * -1.0), 3.0); gl_FragColor = vec4(uRim * f * 2.2 * uK, 1.0); }';
// the way there: dashes of light that run along it
const WAY_FS = 'uniform vec3 uCol; uniform float uT, uK; varying vec2 vUv; void main(){ float d = fract(vUv.x * 14.0 - uT * 1.4), on = smoothstep(0.0, 0.12, d) * (1.0 - smoothstep(0.5, 0.62, d)), head = exp(-pow((fract(uT * 0.35) - vUv.x) * 9.0, 2.0)); gl_FragColor = vec4(uCol * (0.16 + on * 0.62 + head * 0.5) * uK, 1.0); }';
const DOT_VS = `attribute float aSize; attribute vec3 aCol; attribute float aI; uniform float uK, uPx, uHot; varying vec3 vC; varying float vF, vHot;
  void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vHot = 1.0 - step(0.5, abs(aI - uHot)); vF = smoothstep(0.02, 0.28, dot(normalize(normalMatrix * position), normalize(-mv.xyz))) * uK; vC = aCol; gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPx * (1.0 + vHot * 0.9) / -mv.z; }`;
const DOT_FS = 'varying vec3 vC; varying float vF, vHot; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0 || vF < 0.02) discard; float a = (1.0 - smoothstep(0.55, 1.0, r)) * 0.32 + 1.0 - smoothstep(0.36, 0.5, r); gl_FragColor = vec4(mix(vC, vec3(1.0), vHot * 0.7) * a * vF * 0.85, 1.0); }';

const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
const RIM = { earth: 0x58c8ff, mars: 0xff9a6a, moon: 0xb9cbe6, venus: 0xffd890, titan: 0xffc070, neptune: 0x6a90ff, uranus: 0x9af0f0, pluto: 0xd8c4b0 };
const KIND_COL = { city: [1, 0.74, 0.34], sight: [0.4, 0.9, 1], wild: [0.45, 1, 0.55], drive: [1, 1, 1], storm: [1, 0.4, 0.6] };
export const LEVELS = ['galaxy', 'sol', 'world'];
const REGION = { alien: 'alien', deep: 'deep' };

export class NavMap {
  constructor(R = 2.9, { small = false } = {}) {
    this.R = R; this.small = small; this.group = new THREE.Group(); this.disc = new GalaxyDisc(R); this.group.add(this.disc.group);
    this.level = 'world'; this.body = 'earth'; this.k = { galaxy: 0, sol: 0, world: 1 }; this.z = { galaxy: 1, sol: 1, world: 1 }; this.zs = 1; this.on = 0; this.time = 0; this.face = 0; this.tex = {}; this.hot = -1; this.hotWorld = null;
    this.home = { world: 'earth', lat: 0, lon: 0, trip: null }; this.to = { world: 'earth', lat: 35.66, lon: 139.7 };
    this.turn = { galaxy: { y: 0, p: 0 }, sol: { y: 0.4, p: 0 } }; this.yaw = 0; this.pitch = 0.3; this.idle = 9;
    // what is behind the map is dimmed while you use it, or the bridge's own lights drown it
    this.shade = new THREE.Sprite(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * c; }', fragmentShader: 'uniform float uK; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.004, 0.01, 0.024, (1.0 - smoothstep(0.3, 1.0, r)) * uK); }' }));
    this.shade.scale.set(17, 17, 1); this.shade.position.y = UP; this.shade.renderOrder = -5; this.group.add(this.shade);
    this.buildSol(); this.buildWorld(); this.select('earth', 35.66, 139.7);
  }
  pic(name, u) { const t = (this.tex[name] ||= (() => { const x = { t: null, u: [] }; new THREE.TextureLoader().load(`${PIC}${name}.jpg`, (q) => { q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; x.t = q; for (const f of x.u) f(q); }); return x; })()); if (t.t) u(t.t); else t.u.push(u); }
  worldMat(rim, o = {}) { return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: WORLD_FS, transparent: true, toneMapped: false, uniforms: { map: { value: null }, dark: { value: null }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uRim: { value: new THREE.Color(rim) }, uK: { value: 1 }, uDark: { value: 0 }, uNet: { value: 0 }, uFlat: { value: 0 }, uHas: { value: 0 }, uSea: { value: 0 } }, ...o }); }

  // ---------------- the solar system
  buildSol() {
    const s = (this.sol = new THREE.Group()); s.position.y = SOL_Y; this.group.add(s); this.worlds = {}; this.lines = [];
    const ball = new THREE.SphereGeometry(1, 28, 18);
    const ring = (r, o, par = s) => { const L = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * 6.2832) * r, 0, Math.sin(i / 128 * 6.2832) * r))), new THREE.LineBasicMaterial({ color: 0x6fd8ff, opacity: o, ...add })); L.userData.o = o; par.add(L); this.lines.push(L); return L; };
    for (const id of ['sun', ...Object.keys(RINGS), ...Object.keys(MOONS)]) {
      const m = new THREE.Mesh(ball, this.worldMat(RIM[id] || 0x9fc8e8)); m.material.uniforms.uFlat.value = id === 'sun' ? 1 : 0; m.scale.setScalar(SIZE[id]); m.name = `map-${id}`; s.add(m);
      const W = (this.worlds[id] = { id, m, at: m.position, r: SIZE[id] });
      if (RINGS[id]) W.ring = ring(RINGS[id], 0.32);
      if (MOONS[id]) { W.ring = ring(MOONS[id][1], 0.2); }
      if (id === 'saturn') { const q = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.2, 48), new THREE.MeshBasicMaterial({ color: 0xd8c08a, opacity: 0.5, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); q.rotation.x = -Math.PI / 2 + 0.45; m.add(q); W.belt = q.material; }
    }
    this.sunGlow = glowSprite(0xffc070, 1.5, 0.9); s.add(this.sunGlow);
    this.here = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.118, 40), new THREE.MeshBasicMaterial({ color: 0x6dffb0, side: THREE.DoubleSide, ...add })); this.here.rotation.x = -Math.PI / 2; s.add(this.here);
    this.aim = new THREE.Mesh(new THREE.RingGeometry(1, 1.12, 40, 1, 0, 5.2), new THREE.MeshBasicMaterial({ color: 0xffc46a, side: THREE.DoubleSide, ...add })); s.add(this.aim);
    this.ship = glowSprite(0xffffff, 0.16, 1); this.ship.visible = false; s.add(this.ship);
    // (ships under way: a line and a light each. All there from the start: what is hung in the ship later is not drawn)
    this.legs = Array.from({ length: 10 }, () => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(33 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xbfe4ff, ...add })), d = glowSprite(0xffffff, 0.13, 1); l.frustumCulled = false; l.visible = d.visible = false; s.add(l, d); return { l, d, T: null }; });
    this.wayMat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: WAY_FS, uniforms: { uCol: { value: new THREE.Color(0xffc46a) }, uT: { value: 0 }, uK: { value: 1 } }, ...add });
    this.way = new THREE.Mesh(new THREE.BufferGeometry(), this.wayMat); this.way.frustumCulled = false; s.add(this.way);
  }
  // every world to where it is at time t; and the way from where you are to where you are going
  setTime(t) {
    this.t = t; const an = (p) => Math.atan2(-p[1], p[0]);
    for (const id in RINGS) { const p = helioAU(BODY[id], t), a = an(p); this.worlds[id].at.set(Math.cos(a) * RINGS[id], 0, Math.sin(a) * RINGS[id]); }
    for (const id in MOONS) { const [of, r] = MOONS[id], p = helioAU(BODY[of], t), q = helioAU(BODY[id], t), a = an([q[0] - p[0], q[1] - p[1]]), W = this.worlds[id]; W.at.copy(this.worlds[of].at); W.at.x += Math.cos(a) * r; W.at.z += Math.sin(a) * r; W.ring.position.copy(this.worlds[of].at); }
    for (const id in this.worlds) if (id !== 'sun') this.worlds[id].m.material.uniforms.uSun.value.copy(this.worlds[id].at).negate().normalize();
    this.route();
  }
  // T: [{ id, name, from, to, k (0 .. 1), on }]
  setTrips(L) { this.trips = L; this.legs.forEach((g, i) => { g.T = L[i] && this.worlds[L[i].from] && this.worlds[L[i].to] ? L[i] : null; g.l.visible = g.d.visible = !!g.T; if (!g.T) return; const a = this.worlds[g.T.from].at, b = this.worlds[g.T.to].at, P = arc(a.toArray(), b.toArray(), Math.min(0.55, a.distanceTo(b) * 0.3), 32, true), q = g.l.geometry.attributes.position; P.forEach((p, j) => q.setXYZ(j, ...p)); q.needsUpdate = true; g.d.position.fromArray(P[Math.round(clamp(g.T.k, 0, 1) * 32)]); g.l.material.color.set(g.T.on ? 0xffc46a : 0xbfe4ff); }); }
  tube(mesh, pts, r) { mesh.geometry.dispose(); mesh.geometry = pts ? new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(Vx)), 64, r, 6) : new THREE.BufferGeometry(); mesh.visible = !!pts; }
  route() {
    if (!this.t || !this.gway) return;
    const T = this.from ? null : this.home.trip, a = this.worlds[T ? T.from : this.from || this.home.world], b = this.worlds[T ? T.to : this.to.world], pts = a && b && a !== b ? arc(a.at.toArray(), b.at.toArray(), Math.min(0.55, a.at.distanceTo(b.at) * 0.3), 48, true) : null;
    this.tube(this.way, pts, 0.011); this.ship.visible = !!(T && pts); if (T && pts) this.ship.position.fromArray(pts[Math.round(clamp(T.k, 0, 1) * 48)]);
    // (and down to the ground: from Eden, where it is over the Earth now)
    const h = this.home, on = this.body === 'earth' && h.world === 'earth', to = this.to.world === this.body && this.to.lat != null;
    this.eden.visible = on; if (on) this.eden.position.fromArray(onGlobe(h.lat, h.lon, GR * 1.2));
    this.tube(this.gway, on && to ? arc(onGlobe(h.lat, h.lon, GR * 1.2), onGlobe(this.to.lat, this.to.lon, GR * 1.004), GR * 0.16) : null, 0.008);
  }

  // ---------------- one world
  buildWorld() {
    const p = (this.pivot = new THREE.Group()), t = (this.tilt = new THREE.Group()), g = (this.globe = new THREE.Group()); p.position.y = UP; p.add(t); t.add(g); this.group.add(p);
    this.ballM = this.worldMat(0x58c8ff); this.ballM.uniforms.uNet.value = 1; this.ball = new THREE.Mesh(new THREE.SphereGeometry(GR, this.small ? 48 : 80, this.small ? 32 : 56), this.ballM); g.add(this.ball);
    this.airM = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: AIR_FS, side: THREE.BackSide, uniforms: { uRim: { value: new THREE.Color(0x58c8ff) }, uK: { value: 1 } }, ...add }); this.air = new THREE.Mesh(new THREE.SphereGeometry(GR * 1.13, 40, 28), this.airM); g.add(this.air);
    this.pin = new THREE.Group(); const pm = new THREE.MeshBasicMaterial({ color: 0xffc46a, side: THREE.DoubleSide, ...add }); this.pinM = pm;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.15, 10), pm); cone.rotation.x = Math.PI; cone.position.y = 0.1; this.pin.add(cone);
    this.waves = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), pm.clone()); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; this.pin.add(m); return m; }); g.add(this.pin);
    this.eden = new THREE.Group(); this.eden.add(glowSprite(0x6dffb0, 0.24, 1)); const er = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 6, 24), new THREE.MeshBasicMaterial({ color: 0xbfffdc, toneMapped: false, transparent: true })); this.eden.add(er); g.add(this.eden);
    // (there from the start, empty: what is hung in the ship later is not drawn)
    this.dotM = new THREE.ShaderMaterial({ vertexShader: DOT_VS, fragmentShader: DOT_FS, uniforms: { uK: { value: 1 }, uPx: { value: 600 }, uHot: { value: -1 } }, ...add }); this.dots = new THREE.Points(new THREE.BufferGeometry(), this.dotM); this.dots.frustumCulled = false; this.dots.renderOrder = 2; g.add(this.dots);
    this.gway = new THREE.Mesh(new THREE.BufferGeometry(), this.wayMat.clone()); this.gway.frustumCulled = false; g.add(this.gway);
  }
  // every place the table knows, as a point of light on the Earth
  setDots(list) {
    if (this.items) return; this.items = list; const n = list.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), I = new Float32Array(n);
    list.forEach((d, i) => { P.set(onGlobe(d.lat, d.lon, GR * 1.004), i * 3); C.set(KIND_COL[d.kind] || KIND_COL.city, i * 3); S[i] = d.big ? 0.095 : 0.062; I[i] = i; });
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['aCol', C, 3], ['aSize', S, 1], ['aI', I, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, s));
    this.dots.geometry.dispose(); this.dots.geometry = g;
  }
  showBody(id) {
    this.body = id; const u = this.ballM.uniforms; u.uHas.value = 0; u.uDark.value = 0; u.uSea.value = id === 'earth' ? 1 : 0; u.uFlat.value = id === 'sun' ? 1 : 0; for (const q of [u.uRim, this.airM.uniforms.uRim]) q.value.set(RIM[id] || 0x9fc8e8);
    const use = (n) => this.pic(n, (t) => { if (this.body === id) { u.map.value = t; u.uHas.value = 1; } }); use(`${id}_s`); if (this.on > 0.01 || this.wantBig) this.sharpen();
    if (id === 'earth') this.pic('earth_night', (t) => { if (this.body === 'earth') { u.dark.value = t; u.uDark.value = 1; } });
  }
  // (the small pictures do for the walk past the table; the good ones come when it is used)
  sharpen(more = false) { const id = this.body, n = id === 'earth' ? (this.small ? 'earth' : more ? 'earth_4k' : 'earth_2k') : id; if (this.sharp === n) return; this.sharp = n; this.pic(n, (t) => { if (this.body === id && this.sharp === n) { this.ballM.uniforms.map.value = t; this.ballM.uniforms.uHas.value = 1; } }); }

  // ---------------- where to, and which step
  setHome(h) { const c = JSON.stringify(h); if (c === this.homeKey) return; this.homeKey = c; this.home = h; this.route(); }
  select(world, lat = null, lon = null, { stay = false, from = null } = {}) {
    this.from = from;
    const site = SITES[world]; if (lat == null && site && world !== 'earth') [, lat, lon] = site;
    this.to = { world, lat, lon }; const reg = REGION[world] || null; this.disc.select(reg || 'sol');
    if (!stay) this.go(reg ? 'galaxy' : world === 'eden' || world === 'earth' ? 'world' : 'sol', reg ? null : world === 'eden' ? 'earth' : world);
    else if (this.level === 'world' && this.body !== world && this.worlds[world]) this.go('world', world);
    this.aimAt(); this.route();
  }
  go(level, body = null) { if (level === 'world') { const b = body || (this.worlds[this.to.world] ? this.to.world : 'earth'); if (b !== this.body || !this.shownOnce) { this.shownOnce = true; this.sharp = null; this.showBody(b); } } if (level !== this.level) this.z[level] = 1; this.level = level; this.hot = -1; this.hotWorld = null; this.aimAt(); this.route(); }
  aimAt() { const on = this.level === 'world' && this.to.world === this.body && this.to.lat != null; this.pin.visible = on; if (!on) { this.goal = null; return; } this.pin.position.fromArray(onGlobe(this.to.lat, this.to.lon, GR)); this.pin.quaternion.setFromUnitVectors(_v.set(0, 1, 0), _w.copy(this.pin.position).normalize()); const th = (this.to.lon + 180) * Math.PI / 180; this.goal = { y: -th + Math.PI / 2, p: clamp(this.to.lat * Math.PI / 180 * 0.85, -1.1, 1.1) }; }
  drag(dx, dy) { this.idle = 0; this.goal = null; const q = 0.0062 / (this.level === 'world' ? Math.pow(this.z.world, 1.25) : 1); if (this.level === 'world') { this.yaw += dx * q; this.pitch = clamp(this.pitch + dy * q, -1.35, 1.35); this.spinV = dx * q; } else { const T = this.turn[this.level]; T.y += dx * q; T.p = clamp(T.p + dy * q * 0.6, -0.35, 0.75); } }
  // nearer (> 1) or farther; past the end of a step, the next one. says true when that happened
  zoom(f) {
    this.idle = 0; const L = this.level, i = LEVELS.indexOf(L), z = this.z[L] * f, max = L === 'world' ? 2.7 : 1.9;
    if (z < 0.82 && i > 0) { this.go(LEVELS[i - 1]); return true; } if (z > max && i < 2) { this.go(LEVELS[i + 1], L === 'sol' ? this.hotWorld || (this.worlds[this.to.world] ? this.to.world : 'earth') : null); return true; }
    this.z[L] = clamp(z, 0.82, max); if (L === 'world' && this.z.world > 1.5 && !this.small) this.sharpen(true); return false;
  }
  get view() {
    const z = this.zs, L = this.level; return L === 'world' ? { rad: 0.6 + 5.2 / z, y: UP + 0.55 / z, look: UP } : L === 'sol' ? { rad: 6.6 / z, y: 1.2 + 4.4 / z, look: SOL_Y + 0.1 } : { rad: 8.2 / z, y: 1.1 + 5 / z, look: 0.5 };
  }

  // ---------------- under the pointer (px), and the names
  scr(v, cam, w, h) { _v.copy(v).project(cam); return _v.z > 1 ? null : { x: (_v.x + 1) / 2 * w, y: (1 - _v.y) / 2 * h }; }
  front(v, cam) { this.ball.getWorldPosition(_w); const n = v.clone().sub(_w).normalize(); return n.dot(cam.position.clone().sub(v).normalize()); }
  pick(x, y, cam, w, h, touch = false) {
    const reach = touch ? 26 : 15, near = (L, r) => { let b = null, bd = 1e9; for (const [k, v, own = 0] of L) { const s = this.scr(v, cam, w, h); if (!s) continue; const d = Math.hypot(s.x - x, s.y - y) - own; if (d < r && d < bd) { bd = d; b = k; } } return b; };
    if (this.level === 'galaxy') { const k = near(Object.entries(this.disc.markers).map(([id, m]) => [id, m.group.getWorldPosition(new THREE.Vector3())]), reach * 2.2); return k ? { region: k } : null; }
    if (this.level === 'sol') { const k = near(Object.values(this.worlds).map((W) => { const p = W.m.getWorldPosition(new THREE.Vector3()), s = this.scr(p, cam, w, h), e = this.scr(p.clone().add(new THREE.Vector3(0, W.r, 0)), cam, w, h); return [W.id, p, s && e ? Math.hypot(e.x - s.x, e.y - s.y) : 0]; }), reach); return k ? { world: k } : null; }
    if (this.items && this.body === 'earth') { const v = new THREE.Vector3(), P = this.dots.geometry.attributes.position; let b = -1, bd = reach; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(this.globe.matrixWorld); if (this.front(v, cam) < 0.06) continue; const s = this.scr(v, cam, w, h), d = Math.hypot(s.x - x, s.y - y) - (this.items[i].big ? 3 : 0); if (d < bd) { bd = d; b = i; } } if (b >= 0) return { item: this.items[b], i: b }; }
    _ray.setFromCamera({ x: x / w * 2 - 1, y: 1 - y / h * 2 }, cam); this.ball.getWorldPosition(_s.center); _s.radius = GR * this.ball.getWorldScale(_w).x; const hit = _ray.ray.intersectSphere(_s, new THREE.Vector3()); if (!hit) return null; const q = this.globe.worldToLocal(hit); return { ...offGlobe(q.x, q.y, q.z), world: this.body, ground: true };
  }
  hover(q) { this.hot = q?.i ?? -1; this.hotWorld = q && !q.ground && q.world ? q.world : null; }
  names(cam, w, h, extra = []) {
    const L = [], put = (key, text, v, o = {}) => { const s = this.scr(v, cam, w, h); if (s) L.push({ key, text, x: s.x, y: s.y, ...o }); }, at = (m) => m.getWorldPosition(new THREE.Vector3());
    if (this.k[this.level] < 0.6) return L;
    if (this.level === 'galaxy') { for (const [id, m] of Object.entries(this.disc.markers)) put(id, { sol: 'Solar system', alien: 'Uncharted worlds', deep: 'Deep space' }[id], at(m.group), { on: id === (REGION[this.to.world] || 'sol'), sub: { sol: 'You are here', alien: 'Planned', deep: 'Planned' }[id], region: id }); return L; }
    if (this.level === 'sol') { for (const g of this.legs) if (g.T) put(`trip:${g.T.id}`, g.T.name, at(g.d), { on: g.T.on, ship: g.T.id, off: -22 }); for (const id of [this.to.world, this.home.world, ...Object.keys(RINGS), 'sun', ...Object.keys(MOONS)]) { const W = this.worlds[id]; if (!W || L.some((q) => q.key === id)) continue; put(id, BODY[id].name, at(W.m), { on: id === this.to.world, you: id === this.home.world, base: !!this.home.bases?.includes(id), world: id, off: 8 + W.r * 90 }); } return L; }
    const spot = (lat, lon) => this.globe.localToWorld(Vx(onGlobe(lat, lon, GR * 1.004)));
    if (this.to.world === this.body && this.to.lat != null) { const v = spot(this.to.lat, this.to.lon); if (this.front(v, cam) > 0.05) put('to', '', v, { on: true }); }
    if (this.eden.visible) { const v = at(this.eden); this.ball.getWorldPosition(_w); const d = cam.position.clone().sub(v), c = _w.clone().sub(cam.position), b = v.clone().sub(cam.position), far = b.length() > c.length() && b.clone().normalize().dot(c.clone().normalize()) > Math.cos(Math.asin(Math.min(1, GR / c.length()))); if (!far && d) put('eden', 'Eden', v, { you: true }); }
    if (this.body === 'earth') for (const it of extra) { const v = spot(it.lat, it.lon); if (this.front(v, cam) > 0.16) put(it.id, it.name, v, { item: it }); }
    return L;
  }

  // ---------------- per frame. active: somebody is at the table; cam: who looks at it
  update(dt, active, cam = null) {
    this.time += dt; this.idle += dt; const e = (r) => 1 - Math.exp(-dt * r);
    this.on += ((active ? 1 : 0) - this.on) * e(4); if (active && this.level === 'world' && !this.sharp) this.sharpen();
    this.zs += (this.z[this.level] - this.zs) * e(7);
    for (const L of LEVELS) this.k[L] += ((L === this.level ? 1 : 0) - this.k[L]) * e(5.5);
    if (cam) { this.group.getWorldPosition(_v); this.group.getWorldQuaternion(_q); this.face = Math.atan2(cam.position.x - _v.x, cam.position.z - _v.z); }
    const kw = this.k.world, ks = this.k.sol, kg = this.k.galaxy, lift = 0.62 + 0.38 * this.on;
    this.shade.material.uniforms.uK.value = 0.86 * this.on; this.shade.visible = this.on > 0.01;
    this.disc.update(dt, kg + (1 - kg) * (1 - this.on) * 0.6, kg * this.on > 0.5); this.disc.group.rotation.set(this.turn.galaxy.p * kg, this.turn.galaxy.y * kg, 0);
    // the solar system opens out of the Sun's place on the disc
    this.sol.visible = ks > 0.02; if (this.sol.visible) {
      this.sol.scale.setScalar((0.25 + 0.75 * ks) * lift); this.sol.rotation.set(this.turn.sol.p, this.turn.sol.y + (this.idle > 4 ? 0 : 0), 0);
      for (const id in this.worlds) { const W = this.worlds[id], u = W.m.material.uniforms; u.uK.value = ks; if (!W.asked) { W.asked = true; this.pic(`${id}_s`, (t) => { u.map.value = t; u.uHas.value = 1; }); } const big = id === this.hotWorld ? 1.45 : id === this.to.world ? 1.25 : 1; W.m.scale.setScalar(W.m.scale.x + (W.r * big - W.m.scale.x) * e(10)); W.m.rotation.y += dt * 0.15; if (W.belt) W.belt.opacity = 0.55 * ks; }
      for (const g of this.legs) if (g.T) { g.l.material.opacity = 0.5 * ks; g.d.material.opacity = ks * (0.75 + 0.25 * Math.sin(this.time * 5)); }
      for (const L of this.lines) L.material.opacity = L.userData.o * ks; this.sunGlow.material.opacity = 0.9 * ks;
      const H = this.worlds[this.home.world], T = this.worlds[this.to.world]; this.here.visible = !!H; if (H) { this.here.position.copy(H.at); this.here.scale.setScalar(0.9 + H.r * 6 + Math.sin(this.time * 3) * 0.06); this.here.material.opacity = ks; }
      this.aim.visible = !!T && T !== H; if (T) { this.aim.position.copy(T.at); this.aim.scale.setScalar(T.r * 1.25 + 0.055 + Math.sin(this.time * 4) * 0.005); this.aim.rotation.set(-Math.PI / 2, 0, this.time * 1.2); this.aim.material.opacity = ks; }
      this.wayMat.uniforms.uT.value = this.time; this.wayMat.uniforms.uK.value = ks;
    }
    this.pivot.visible = kw > 0.02; if (this.pivot.visible) {
      this.pivot.scale.setScalar((0.2 + 0.8 * kw) * (0.5 + 0.5 * this.on)); this.pivot.position.y = UP + Math.sin(this.time * 0.8) * 0.03 * (1 - this.on); this.pivot.rotation.y = this.face;
      if (this.goal) { const d = Math.atan2(Math.sin(this.goal.y - this.yaw), Math.cos(this.goal.y - this.yaw)); this.yaw += d * e(3.2); this.pitch += (this.goal.p - this.pitch) * e(3.2); if (!active) this.goal.y -= 0; }
      else if (this.idle < 1.2) { this.yaw += (this.spinV || 0) * (this.idle > dt * 1.5 ? 1 : 0); this.spinV = (this.spinV || 0) * Math.exp(-dt * 5); } else if (this.idle > 14 || !active) this.yaw += dt * 0.05;
      this.globe.rotation.y = this.yaw; this.tilt.rotation.x = this.pitch - 0.09;
      const u = this.ballM.uniforms; u.uK.value = kw; this.airM.uniforms.uK.value = kw; this.gway.material.uniforms.uT.value = this.time; this.gway.material.uniforms.uK.value = kw;
      if (this.body === 'earth') { const s = subSun(this.t || Date.now()); u.uSun.value.fromArray(onGlobe(s.lat, s.lon)); } else u.uSun.value.set(-0.45, 0.4, 0.8).normalize().applyQuaternion(_q.setFromEuler(new THREE.Euler(-this.pitch, 0, 0))).applyAxisAngle(_w.set(0, 1, 0), -this.yaw);
      if (this.items) { this.dots.visible = this.body === 'earth'; this.dotM.uniforms.uK.value = kw; this.dotM.uniforms.uHot.value = this.hot; this.dotM.uniforms.uPx.value = (globalThis.innerHeight || 800) * (globalThis.devicePixelRatio > 1.5 ? 1.7 : 1) * (0.62 + 0.38 / Math.max(1, this.zs)); }
      const s = 1 / Math.pow(Math.max(1, this.zs), 0.8); this.pin.scale.setScalar(s); this.waves.forEach((m, i) => { const k = (this.time * 0.6 + i * 0.5) % 1; m.scale.setScalar(0.03 + k * 0.17); m.material.opacity = (1 - k) * kw; }); this.pinM.opacity = kw; this.eden.scale.setScalar(s); this.eden.rotation.y += dt;
    }
  }
}
