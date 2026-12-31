import * as THREE from 'three';
import { ownModel } from '../drive/vehicleModels.js';
import { Area, label } from './area.js';
import { Car } from '../drive/earthDrive.js';
import { seat } from '../eden/garage.js';
import { Batch, decorMats, line, turned } from '../eden/decor.js';
import { Lap } from '../../sim/lap.js';
import { TrackHud } from '../../ui/trackHud.js';
import { locker } from '../../sim/locker.js';
import { kindOf } from '../../data/vehicles.js';
import { audio } from '../../audio/audio.js';
import { lean } from '../lean.js';

// THE PROVING GROUND: a circuit Eden's holo-sim draws for trying out what you own. It is the very same car as in the streets
// (drive/earthDrive.js Car, with its grip, its brakes and its garage paint), on ground worked out here: a 1.5 km lap with its
// line and gates, a skid pad, a slalom, two ramps to jump, and a lagoon with a course of buoys for whatever floats.
// Nothing you do to a car in here follows it out.

const P = [[-150, 0], [0, 0], [150, 0], [214, -24], [234, -84], [190, -130], [122, -124], [82, -166], [100, -216], [58, -256], [-12, -240], [-42, -180], [-96, -150], [-132, -200], [-202, -194], [-236, -130], [-226, -50], [-192, -10]];
const HW = 7.5, PAD = [-120, 86, 27], LAGOON = [0, 300, 118], RAMPS = [[96, 62, 13, 2.3, 7], [96, 84, 9, 1.3, 7]], CONES = Array.from({ length: 9 }, (_, i) => [-50 + i * 13, 62]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how high the ground is: ramps up from the west and dropped off at their lip, the lagoon's bed, hills far out
export function groundAt(x, z) {
  for (const [rx, rz, L, h, w] of RAMPS) if (Math.abs(z - rz) < w / 2 && x > rx && x < rx + L) { const k = (x - rx) / L; return h * k * k * (3 - 2 * k) * 0.6 + h * k * 0.4; }
  const d = LAGOON[2] - Math.hypot(x - LAGOON[0], z - LAGOON[1]); if (d > 0) return -Math.min(4.2, d * 0.32);
  const far = Math.max(Math.abs(x) - 270, -z - 290, 0); return far ? smooth(0, 160, far) * (16 + 12 * Math.sin(x * 0.021) * Math.cos(z * 0.017)) : 0;
}
export function waterAt(x, z, o = {}, t = 0) {
  const shore = LAGOON[2] - Math.hypot(x - LAGOON[0], z - LAGOON[1]) - 1; if (shore <= 0) return null;
  const y = -0.3 + 0.07 * Math.sin(x * 0.3 + t * 1.3) + 0.06 * Math.sin(z * 0.38 - t * 1.1) + 0.03 * Math.sin((x + z) * 0.9 + t * 2.4), bed = groundAt(x, z);
  o.y = y; o.base = -0.3; o.bed = bed; o.depth = y - bed; o.shore = shore; o.slopeX = o.slopeZ = 0; return o;
}

export class Proving {
  constructor(view) {
    this.view = view; this.T = 0; this.car = null; this.cones = []; this.cols = [];
    const A = (this.area = new Area('track')), S = A.scene, D = decorMats(view.app.env), B = new Batch();
    A.title = 'PROVING GROUND'; A.far = 2200; A.spawn.pos.set(-60, 0, 12); A.killY = -30;
    this.curve = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'); this.len = this.curve.getLength();
    const n = (this.n = 420), C = (this.line = this.curve.getSpacedPoints(n).slice(0, n)), T = C.map((p, i) => { const a = C[(i + n - 1) % n], b = C[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); return [(b.x - a.x) / l, (b.z - a.z) / l]; });
    // (the line you start and finish on is where the curve begins: on the long straight, heading east)
    const strip = (off0, off1, y, uv = 1) => { const pos = [], u = [], idx = []; for (let i = 0; i <= n; i++) { const p = C[i % n], [tx, tz] = T[i % n]; for (const o of [off0, off1]) { pos.push(p.x - tz * o, y, p.z + tx * o); u.push(o === off0 ? 0 : uv, (i / n) * this.len / 6); } if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); } return g; };

    // ---- the sky: dusk over a drawn world; far towers of light
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 18), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){ float h = max(0.0, vP.y); vec3 c = mix(vec3(0.95, 0.42, 0.34), vec3(0.30, 0.16, 0.42), smoothstep(0.0, 0.16, h)); c = mix(c, vec3(0.03, 0.05, 0.14), smoothstep(0.08, 0.55, h));
          float s = max(0.0, dot(vP, normalize(vec3(0.86, 0.075, -0.5)))); c += vec3(1.0, 0.62, 0.34) * (pow(s, 900.0) * 3.0 + pow(s, 14.0) * 0.35);
          float st = h1(floor(vP * 260.0)); c += vec3(0.8, 0.9, 1.0) * step(0.9975, st) * smoothstep(0.18, 0.5, h); gl_FragColor = vec4(c, 1.0); }` })); S.add(sky);
    S.fog = new THREE.Fog(0x7a3f52, 190, 1050);
    const tower = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x3a6fae, wireframe: true, transparent: true, opacity: 0.28 }), 70), M = new THREE.Matrix4(); let r = 9; const R = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < 70; i++) { const a = R() * 6.283, d = 520 + R() * 330, h = 40 + R() * 190, w = 18 + R() * 34; tower.setMatrixAt(i, M.makeScale(w, h, w).setPosition(Math.cos(a) * d, h / 2, -60 + Math.sin(a) * d)); } S.add(tower);

    // ---- the ground: a dark field with a grid drawn in light, its hills far out
    const g = new THREE.PlaneGeometry(1500, 1500, lean() ? 90 : 150, lean() ? 90 : 150); g.rotateX(-Math.PI / 2); const gp = g.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), d = Math.hypot(x - LAGOON[0], z - LAGOON[1]); gp.setY(i, d < LAGOON[2] + 14 ? -6 : (Math.abs(x) < 270 && z > -290 ? 0 : groundAt(x, z)) - 0.02); } g.computeVertexNormals();
    const field = new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.92, metalness: 0.1 });
    field.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n vec2 q = vG / 10.0, w = fwidth(q); vec2 l = smoothstep(w * 1.4, vec2(0.0), abs(fract(q - 0.5) - 0.5)); vec2 q2 = vG / 50.0, w2 = fwidth(q2); vec2 l2 = smoothstep(w2 * 1.6, vec2(0.0), abs(fract(q2 - 0.5) - 0.5)); totalEmissiveRadiance += vec3(0.05, 0.22, 0.32) * max(l.x, l.y) * (1.0 - smoothstep(0.3, 0.9, max(w.x, w.y))) + vec3(0.12, 0.42, 0.6) * max(l2.x, l2.y);'); };
    const fm = new THREE.Mesh(g, field); fm.receiveShadow = true; S.add(fm);
    const shoreR = new THREE.RingGeometry(LAGOON[2] - 16, LAGOON[2] + 30, 96, 6), sp = shoreR.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i) + LAGOON[0], z = sp.getY(i) + LAGOON[1]; sp.setXYZ(i, x, groundAt(x, z), z); } { const k = shoreR.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; } shoreR.computeVertexNormals(); const sm = new THREE.Mesh(shoreR, new THREE.MeshStandardMaterial({ color: 0x2a3440, roughness: 0.95 })); sm.receiveShadow = true; S.add(sm);

    // ---- the tarmac
    const ac = document.createElement('canvas'); ac.width = ac.height = 512; const tg = ac.getContext('2d'); tg.fillStyle = '#2b2d32'; tg.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 26 + R() * 50 | 0; tg.fillStyle = `rgba(${v},${v},${v + 3},0.55)`; tg.fillRect(R() * 512, R() * 512, 1 + R() * 2.4, 1 + R() * 2.4); } for (const [x, w] of [[120, 74], [318, 74]]) { const q = tg.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(8,8,10,0)'); q.addColorStop(0.5, 'rgba(8,8,10,0.4)'); q.addColorStop(1, 'rgba(8,8,10,0)'); tg.fillStyle = q; tg.fillRect(x, 0, w, 512); }
    const at = new THREE.CanvasTexture(ac); at.colorSpace = THREE.SRGBColorSpace; at.wrapS = at.wrapT = THREE.RepeatWrapping; at.anisotropy = 12;
    const tar = new THREE.MeshStandardMaterial({ map: at, roughness: 0.78, metalness: 0.05 }), white = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.7 });
    const flat = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; S.add(m); return m; };
    flat(strip(-HW, HW, 0.012), tar); for (const s of [-1, 1]) flat(strip(s * (HW - 0.45), s * (HW - 0.3), 0.02), white);
    const kerb = new THREE.ShaderMaterial({ fog: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec2 vU; void main(){ float k = step(0.5, fract(vU.y * 1.5)); gl_FragColor = vec4(mix(vec3(0.62, 0.05, 0.06), vec3(0.62, 0.6, 0.58), k), 1.0); }' }); for (const s of [-1, 1]) flat(strip(s * HW, s * (HW + 0.9), 0.022), kerb);
    for (const s of [-1, 1]) flat(strip(s * (HW + 0.95), s * (HW + 1.07), 0.05), D.cyan);
    // the paddock, the skid pad, the slalom's lane, the ramps' run-up
    const box = (x0, z0, x1, z1, mat, y) => { const q = new THREE.PlaneGeometry(x1 - x0, z1 - z0); q.rotateX(-Math.PI / 2); const uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / 15, uv.getY(i) * (z1 - z0) / 15); const m = flat(q, mat, y); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); return m; };
    box(-170, 7, 210, 126, tar, 0.006);
    for (const q of [PAD[2], PAD[2] * 0.62, PAD[2] * 0.3]) B.add(D.amber, new THREE.RingGeometry(q - 0.16, q, 96), PAD[0], 0.03, PAD[1], { rx: -Math.PI / 2 });
    for (const [x, z, L, h, w] of RAMPS) { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 1; i <= 14; i++) { const k = i / 14; s.lineTo(L * k, h * k * k * (3 - 2 * k) * 0.6 + h * k * 0.4); } s.lineTo(L, 0); s.lineTo(0, 0); const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); B.add(D.gun, e, x, 0.01, z - w / 2); for (const q of [-1, 1]) B.add(D.amber, line(Array.from({ length: 12 }, (_, i) => new THREE.Vector3(x + (L * i) / 11, groundAt(x + (L * i) / 11 - (i === 11 ? 0.01 : 0) + (i ? 0 : 0.01), z) + 0.05, z + (q * w) / 2)), 0.05)); }
    // arrows on the run-ups, braking boards on the straight
    const arrow = new THREE.Shape([[0, 1.4], [2.6, 0], [0, -1.4], [0, -0.5], [-2.4, -0.5], [-2.4, 0.5], [0, 0.5]].map(([a, b]) => new THREE.Vector2(a, b))), ag2 = new THREE.ShapeGeometry(arrow); for (const [, z] of RAMPS) for (let i = 0; i < 4; i++) B.add(D.amber, ag2, 40 + i * 13, 0.03, z, { rx: -Math.PI / 2 });
    [['150', -26], ['100', 24], ['50', 74]].forEach(([t, x]) => { const l = label(t, '', '#ffd38a', true); l.position.set(x + 60, 2.1, -11.4); l.scale.set(3.4, 0.85, 1); S.add(l); B.add(D.gun, new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), x + 60, 0.9, -11.4); });
    // the start: a chequered line under a gantry; gates round the lap to steer by
    const chk = document.createElement('canvas'); chk.width = 64; chk.height = 8; const kg = chk.getContext('2d'); for (let i = 0; i < 64; i += 4) for (let j = 0; j < 8; j += 4) { kg.fillStyle = ((i + j) / 4) % 2 ? '#f2f2ee' : '#101014'; kg.fillRect(i, j, 4, 4); } const ct = new THREE.CanvasTexture(chk); ct.magFilter = THREE.NearestFilter; ct.colorSpace = THREE.SRGBColorSpace; const s0 = C[0], cl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 1.9), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.7 })); cl.rotation.set(-Math.PI / 2, 0, Math.PI / 2); cl.position.set(s0.x, 0.026, s0.z); S.add(cl);
    const arch = (i, mat, h = 6.4) => { const p = C[i % n], [tx, tz] = T[i % n], w = HW + 2.2, b = B.at(p.x, 0, p.z, Math.atan2(tx, tz)); b.add(D.gun, line([new THREE.Vector3(-w, 0, 0), new THREE.Vector3(-w - 0.5, h * 0.55, 0), new THREE.Vector3(-w * 0.62, h, 0), new THREE.Vector3(0, h * 1.06, 0), new THREE.Vector3(w * 0.62, h, 0), new THREE.Vector3(w + 0.5, h * 0.55, 0), new THREE.Vector3(w, 0, 0)], 0.24, false, 8)).add(mat, line([new THREE.Vector3(-w + 0.24, 0, 0), new THREE.Vector3(-w - 0.22, h * 0.55, 0), new THREE.Vector3(-w * 0.6, h - 0.28, 0), new THREE.Vector3(0, h * 1.06 - 0.26, 0), new THREE.Vector3(w * 0.6, h - 0.28, 0), new THREE.Vector3(w + 0.22, h * 0.55, 0), new THREE.Vector3(w - 0.24, 0, 0)], 0.055)); };
    arch(0, D.amber, 7.4); for (let i = 1; i < 9; i++) arch(Math.round((i * n) / 9), i % 2 ? D.cyan : D.violet);
    // lamp posts along it
    const post = turned([[0.2, 0], [0.09, 0.4], [0.06, 6.2], [0.12, 6.4], [0, 6.5]], 8); for (let i = 6; i < n; i += lean() ? 24 : 12) { const p = C[i], [tx, tz] = T[i], o = HW + 4, x = p.x + tz * o, z = p.z - tx * o; B.add(D.gun, post, x, 0, z).add(D.warm, new THREE.SphereGeometry(0.2, 8, 6), x, 6.45, z); }
    for (const [t, s, x, y, z, k] of [['SKID PAD', 'hold the handbrake and turn', PAD[0], 6, PAD[1] + 30, 12], ['SLALOM', 'in and out, no cones down', 4, 5, 54, 10], ['JUMPS', 'flat out from the left', 96, 7.5, 73, 11], ['LAGOON', 'boats · follow the buoys', 0, 9, 172, 16]]) { const l = label(t, s, '#7fe6ff'); l.position.set(x, y, z); l.scale.set(k, k / 4, 1); S.add(l); }
    // the lagoon: water, and a ring of buoys
    const wm = new THREE.ShaderMaterial({ transparent: true, fog: false, uniforms: { uT: { value: 0 } }, vertexShader: 'uniform float uT; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); w.y += 0.07 * sin(w.x * 0.3 + uT * 1.3) + 0.06 * sin(w.z * 0.38 - uT * 1.1) + 0.03 * sin((w.x + w.z) * 0.9 + uT * 2.4); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT; varying vec3 vW; float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 q = vW.xz; float fade = 1.0 / (1.0 + distance(cameraPosition, vW) * 0.02); vec2 g = vec2(0.0); float am = 0.2, fr = 0.55; for (int i = 0; i < 4; i++) { float a = float(i) * 2.1; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 p = m * q * fr + uT * (0.35 + 0.2 * float(i)); g += (vec2(n2(p), n2(p + 31.7)) - 0.5) * am; fr *= 2.3; am *= 0.72; } vec3 N = normalize(vec3(g.x * fade, 1.0, g.y * fade)), E = normalize(cameraPosition - vW), L = reflect(-E, N); float h = max(0.0, L.y), F = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(N, E)), 4.0);
          vec3 s = mix(vec3(0.95, 0.42, 0.34), vec3(0.30, 0.16, 0.42), smoothstep(0.0, 0.16, h)); s = mix(s, vec3(0.03, 0.05, 0.14), smoothstep(0.08, 0.55, h)); s += vec3(1.0, 0.6, 0.35) * pow(max(0.0, dot(L, normalize(vec3(0.86, 0.075, -0.5)))), 200.0) * 2.5;
          gl_FragColor = vec4(mix(vec3(0.02, 0.09, 0.13) + s * 0.06, s, F * 0.8), 0.985);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }); this.water = wm.uniforms.uT; const wt = new THREE.Mesh(new THREE.RingGeometry(0.01, LAGOON[2] - 0.6, 72, 40), wm); wt.rotation.x = -Math.PI / 2; wt.position.set(LAGOON[0], -0.3, LAGOON[1]); S.add(wt);
    const buoy = new THREE.InstancedMesh(turned([[0.0, -0.5], [0.55, -0.4], [0.62, 0.1], [0.3, 0.5], [0.12, 1.5], [0, 1.6]], 14), new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff5a10, emissiveIntensity: 0.5, roughness: 0.5 }), 24); this.buoys = buoy; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, w = 1 + 0.22 * Math.sin(a * 3); for (const [k, q] of [[0, 62], [12, 80]]) buoy.setMatrixAt(i + k, M.makeTranslation(LAGOON[0] + Math.cos(a) * q * w, -0.2, LAGOON[1] + Math.sin(a) * q * w)); } S.add(buoy);
    B.flush(S);
    // cones: a car sends them flying, and they come back
    const cg = turned([[0.24, 0], [0.24, 0.04], [0.14, 0.05], [0.035, 0.66], [0, 0.67]], 12), cm = new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.6, emissive: 0x552000 }); for (const [x, z] of [...CONES, [PAD[0], PAD[1]]]) { const m = new THREE.Mesh(cg, cm); m.position.set(x, 0.01, z); m.castShadow = true; S.add(m); this.cones.push({ m, x, z, v: null, back: 0 }); }

    S.add(new THREE.HemisphereLight(0xb7a4d8, 0x2a2730, 1.15)); const sun = new THREE.DirectionalLight(0xffb98a, 2.3); sun.castShadow = true; sun.shadow.mapSize.setScalar(lean() ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; S.add(sun, sun.target); this.sun = sun;
    S.environment = view.app.env; S.environmentIntensity = 0.45;
    this.hud = new TrackHud(view.hud, { reset: () => this.place(), next: () => this.view.ui.show('garage', kindOf(this.type || 'sedan')), out: () => view.act('deck') });
    this.best = (() => { try { return JSON.parse(localStorage.getItem('openspace_laps') || '{}'); } catch { return {}; } })();
  }
  // out with one of yours: painted as you have it, you on it or in it
  take(type) {
    this.leave(true); this.type = type;
    const car = (this.car = new Car(type, ownModel(type))); car.applyCustom(locker.wrap(this.view.app.state.earth.custom?.[type] || {})); this.area.scene.add(car.group);
    this.lap = new Lap(this.best[type] ?? null); this.place();
    let n = 0; const get = () => { if (this.car !== car) return; if (this.view.char && (car.loaded || ++n > 100)) this.off = seat(car, this.view.char, this.area.scene); else setTimeout(get, 80); }; get();
    this.hud.show(type); document.body.classList.add('track');
  }
  place() {
    const c = this.car; if (!c) return;
    if (c.spec.boat) c.place(LAGOON[0] - 72, LAGOON[1], 0, () => -0.3); else c.place(this.line[0].x - 16, 0, Math.PI / 2, groundAt);
    c.health = 1; c.flood = null; c.pitch = c.roll = 0; c.air = false; this.lap.reset(); this.yaw = c.yaw; this.look = 0; this.snap = true;
  }
  leave(keep = false) {
    const c = this.car; if (!c) return;
    this.off?.(); this.off = null; this.car = null; this.area.scene.remove(c.group); audio.engine.set({ on: false }); audio.tyres.set(0);
    if (!keep) { this.hud.hide(); document.body.classList.remove('track'); }
  }
  // how far round the lap a place is: 0..1, or null when it's nowhere near the road
  along(x, z) { let b = -1, bd = 26 * 26; const L = this.line; for (let i = 0; i < L.length; i++) { const d = (L[i].x - x) ** 2 + (L[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } return b < 0 ? null : b / L.length; }
  update(dtReal, I, cam) {
    const c = this.car, dt = Math.min(0.05, dtReal); this.T += dt; this.water.value = this.T; if (!c) return;
    if (this.view.uiOpen) { I.move.x = I.move.y = 0; I.jump = I.boost = false; }
    const env = { ground: groundAt, cols: this.cols, road: null, water: { at: (x, z, o) => waterAt(x, z, o, this.T) } };
    c.update(dt, { throttle: I.move.y, steer: I.move.x, jump: !!I.jump, handbrake: !!I.jump, boost: !!I.boost, help: true }, env); this.view.char?.update(dt);
    c.impact = 0; if (c.health < 0.35) c.health = 0.35; // (nothing is ever wrecked in here)
    // a car in the lagoon, or anything gone over the hills: back to the line
    if ((c.flood != null && c.flood > 1.4) || Math.abs(c.pos.x) > 560 || c.pos.z < -560 || c.pos.z > 620) { this.view.app.hud?.toast(c.flood != null ? 'That one doesn\'t float · back to the line' : 'Back to the line', ''); this.place(); }
    if (!c.spec.boat && this.lap.step(dt, this.along(c.pos.x, c.pos.z), c.speed, I.move.y < -0.5 && c.speed > 1)) { if (this.lap.record) { this.best[this.type] = +this.lap.best.toFixed(3); try { localStorage.setItem('openspace_laps', JSON.stringify(this.best)); } catch { /* private window */ } } this.hud.flash(this.lap); }
    else if (c.spec.boat) this.lap.step(dt, null, c.speed);
    for (const k of this.cones) {
      if (k.v) { k.v.y -= 9.8 * dt; k.m.position.addScaledVector(k.v, dt); k.m.rotation.x += k.v.z * dt * 2; k.m.rotation.z -= k.v.x * dt * 2; if (k.m.position.y < 0.1) { k.m.position.y = 0.1; k.v.y *= -0.3; k.v.x *= 0.7; k.v.z *= 0.7; } k.back -= dt; if (k.back < 0) { k.v = null; k.m.position.set(k.x, 0.01, k.z); k.m.rotation.set(0, 0, 0); } }
      else if (Math.hypot(c.pos.x - k.x, c.pos.z - k.z) < 3.2 && Math.abs(c.speed) > 1.5) { const dx = k.x - c.pos.x, dz = k.z - c.pos.z, f = Math.abs(dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw)), s = Math.abs(dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw)); if (f < c.len * 0.52 && s < c.wid * 0.5 + 0.2) { k.v = new THREE.Vector3(c.vel.x * 0.9 + (Math.random() - 0.5) * 3, 2 + Math.abs(c.speed) * 0.12, c.vel.z * 0.9 + (Math.random() - 0.5) * 3); k.back = 5; audio.shot('bump', { vol: 0.4, rate: 1.4 }); } }
    }
    const slip = c.air || c.spec.boat ? 0 : c.slip || 0;
    audio.engine.set({ on: !c.spec.pedal, type: c.type, v: c.speed, vmax: c.spec.vmax, throttle: c.speed < -0.5 ? -I.move.y : I.move.y, boost: !!I.boost, slip, air: !!c.air, health: 1 });
    audio.tyres.set(c.air || c.spec.boat || !slip ? 0 : c.skid || 0, c.speed, { body: c.spec.bike ? 1.14 : 1, brake: Math.max(0, c.speed > 1 && !c.spec.boat && !c.air ? -I.move.y : 0) });
    this.sun.position.set(c.pos.x + 58, 34, c.pos.z - 36); this.sun.target.position.copy(c.pos);
    // the camera: behind and a little above, swinging round after you; drag to look about
    this.look = (this.look + I.lookX * 0.006) * Math.exp(-1.5 * dt); this.yaw += Math.atan2(Math.sin(c.yaw - this.yaw), Math.cos(c.yaw - this.yaw)) * (1 - Math.exp(-dt * 5));
    const y = this.yaw + this.look, v = Math.abs(c.speed), small = c.spec.bike ? 0.72 : 1, long = Math.max(0, c.len - 5), d = (6.3 + long) * small + v * 0.02, up = (1.95 + long * 0.4) * (small + 0.12) + v * 0.006;
    _v.set(c.pos.x - Math.sin(y) * d, c.pos.y + up, c.pos.z + Math.cos(y) * d); _v.y = Math.max(_v.y, groundAt(_v.x, _v.z) + 0.8, 0.5);
    if (this.snap) { cam.position.copy(_v); this.snap = false; } else cam.position.addScaledVector(c.vel, dt * 0.6).lerp(_v, 1 - Math.exp(-dt * 10));
    cam.lookAt(_w.set(c.pos.x + Math.sin(y) * 4, c.pos.y + 1.1, c.pos.z - Math.cos(y) * 4));
    const f = 60 + Math.min(14, v * 0.2); if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    this.hud.update(c, this.lap, dt);
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
