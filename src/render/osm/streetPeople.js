import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propMaterial } from './osmShaders.js';

// ANIME PEDESTRIANS, drawn as instanced parts: one InstancedMesh per part shape (left and right limbs share
// one), each with a dark inverted-hull twin for the cel outline. Proportions and outfits follow the anime
// street references: slightly large heads with eyes and swept bangs; hoodies, open jackets, pleated skirts with
// knee socks, suits; chunky sneakers; backpacks and shoulder bags. Thighs and shins are separate so knees bend
// when walking, running and sitting.
//
// Every geometry's origin is its joint; a person faces -z. Joint heights (m, before per-person scale):
const HIP = 0.86, THIGH = 0.4, SHIN = 0.4, SHOULDER = 1.37, UPPER = 0.27, FORE = 0.25, HEAD = 1.565;

function hairStyles() {
  const cap = (theta = 0.56, r = 0.128) => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * theta).scale(1.03, 1.06, 1.06).translate(0, 0.012, 0.01);
  // swept anime bangs: little cones hanging over the forehead
  const bangs = () => {
    const g = [];
    for (let i = 0; i < 6; i++) {
      const x = -0.085 + i * 0.034;
      g.push(new THREE.ConeGeometry(0.028, 0.1, 5).rotateX(Math.PI + 0.35).rotateZ(x * 1.6).translate(x, 0.045, -0.112));
    }
    return g;
  };
  const spikes = () => {
    const g = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 1.2 - Math.PI * 0.1;
      g.push(new THREE.ConeGeometry(0.035, 0.11, 5).rotateX(-1.1).rotateY(a + Math.PI).translate(Math.sin(a) * 0.08, 0.08 + 0.03 * Math.cos(i), Math.cos(a) * 0.08 + 0.02));
    }
    return g;
  };
  return {
    short: mergeGeometries([cap(), ...bangs(), ...spikes()]),
    bob: mergeGeometries([cap(0.74, 0.134), ...bangs()]),
    long: mergeGeometries([cap(0.62), ...bangs(), new THREE.CapsuleGeometry(0.1, 0.26, 3, 10).scale(1.25, 1, 0.45).translate(0, -0.17, 0.075),
      new THREE.CapsuleGeometry(0.028, 0.2, 2, 6).translate(-0.11, -0.1, -0.03), new THREE.CapsuleGeometry(0.028, 0.2, 2, 6).translate(0.11, -0.1, -0.03)]),
    pony: mergeGeometries([cap(0.6), ...bangs(), new THREE.CapsuleGeometry(0.045, 0.24, 3, 8).rotateX(-0.5).translate(0, -0.07, 0.17)]),
  };
}

// a hand-held weapon of length 2·half, gripped at one end, pointing on from the fist and tipped forward
const WEAPON_TIP = new THREE.Vector3(0, -0.5, -0.866);
function weapon(geo, half) {
  geo.translate(0, -half, 0).rotateX(Math.PI / 3).translate(0, -FORE - 0.02, 0);
  geo.userData.len = half * 2;
  return geo;
}

function partGeometries() {
  const g = {
    head: new THREE.SphereGeometry(0.12, 16, 12).scale(0.94, 1.06, 1),
    eyes: mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.02, 8, 6).scale(0.8, 1.35, 0.35).translate(s * 0.043, -0.008, -0.11))),
    neck: new THREE.CylinderGeometry(0.038, 0.04, 0.09, 8).translate(0, 0.04, 0),
    torso: new THREE.CylinderGeometry(0.155, 0.125, 0.52, 12).scale(1, 1, 0.64).translate(0, 0.26, 0),
    jacket: mergeGeometries([new THREE.CylinderGeometry(0.178, 0.165, 0.58, 12).scale(1, 1, 0.7).translate(0, 0.23, 0),
      new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, 0.52, 0)]),
    hood: new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.05, 0.55, 0.7).rotateX(-1.4).translate(0, 0.5, 0.1),
    hips: new THREE.CylinderGeometry(0.135, 0.15, 0.16, 12).scale(1, 1, 0.68).translate(0, 0.02, 0),
    skirt: new THREE.CylinderGeometry(0.15, 0.27, 0.3, 14, 1, true).translate(0, -0.15, 0),
    thigh: new THREE.CapsuleGeometry(0.068, THIGH - 0.08, 3, 8).translate(0, -THIGH / 2, 0),
    shin: new THREE.CapsuleGeometry(0.052, SHIN - 0.07, 3, 8).translate(0, -SHIN / 2, 0),
    shoe: new THREE.CapsuleGeometry(0.055, 0.15, 3, 8).rotateX(Math.PI / 2).scale(1.05, 0.85, 1).translate(0, -SHIN - 0.025, -0.045),
    upper: new THREE.CapsuleGeometry(0.046, UPPER - 0.06, 3, 6).translate(0, -UPPER / 2, 0),
    fore: new THREE.CapsuleGeometry(0.04, FORE - 0.06, 3, 6).translate(0, -FORE / 2, 0),
    hand: new THREE.SphereGeometry(0.042, 8, 6).scale(0.8, 1.1, 0.9).translate(0, -FORE - 0.02, 0),
    phone: new THREE.BoxGeometry(0.075, 0.15, 0.012).translate(0, -FORE - 0.05, -0.03), // held up, filming you
    // street crews: what's in the right hand (in the forearm's frame; a bat points on from the fist, a little
    // forward, so raising the arm brings it up over the shoulder), and a bandana over the lower face
    bat: weapon(new THREE.CylinderGeometry(0.03, 0.017, 0.78, 8), 0.39),
    pipe: weapon(new THREE.CylinderGeometry(0.026, 0.026, 0.95, 6), 0.47),
    knife: weapon(mergeGeometries([new THREE.BoxGeometry(0.03, 0.2, 0.006).translate(0, 0.02, 0), new THREE.BoxGeometry(0.03, 0.1, 0.03).translate(0, -0.13, 0)]), 0.1),
    pistol: mergeGeometries([new THREE.BoxGeometry(0.035, 0.18, 0.05).translate(0, -FORE - 0.11, -0.01), new THREE.BoxGeometry(0.03, 0.05, 0.1).translate(0, -FORE - 0.04, 0.03)]),
    mask: new THREE.SphereGeometry(0.129, 14, 6, Math.PI * 1.1, Math.PI * 0.8, Math.PI * 0.5, Math.PI * 0.3).scale(0.95, 1.06, 1.02), // the face is -z
    backpack: new THREE.CapsuleGeometry(0.11, 0.16, 3, 8).scale(1, 1, 0.55).translate(0, 0.28, 0.16),
    shoulderBag: new THREE.BoxGeometry(0.07, 0.24, 0.26).translate(0, -0.18, 0),
    table: mergeGeometries([new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16).translate(0, 0.73, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6).translate(0, 0.36, 0), new THREE.CylinderGeometry(0.22, 0.24, 0.02, 12).translate(0, 0.01, 0)]),
    chair: mergeGeometries([new THREE.BoxGeometry(0.42, 0.04, 0.4).translate(0, 0.45, 0), new THREE.BoxGeometry(0.42, 0.42, 0.03).translate(0, 0.68, 0.19),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.CylinderGeometry(0.015, 0.015, 0.45, 5).translate(x * 0.18, 0.225, z * 0.17))]),
    ...hairStyles(),
  };
  return g;
}

const PHONE = new THREE.Color(0x15161c);
// palettes (display colours; THREE.Color converts to linear)
const P = {
  skinAsia: [0xf6dcc8, 0xf3d2bb, 0xeecaae], skin: [0xf6dcc8, 0xeccab0, 0xd8a982, 0xb07a52, 0x7c5236],
  hairAsia: [0x1a1820, 0x1f1a1c, 0x2a2026, 0x2c2a3a, 0x8f939c, 0x3a2a22], hair: [0x1a1820, 0x3a2a22, 0x6a4a30, 0xb88a52, 0xd9c08a, 0x8f939c, 0x2c2a3a],
  jacket: [0x1f2433, 0x2a2d36, 0xf1efe9, 0x3d4a5c, 0xe07a2a, 0x8a1e2a, 0x5a6b54, 0xc9b28a, 0x161618, 0xff4f8b, 0x2fd3e0, 0xf5d21f, 0x7b5cff, 0x161618],
  shirt: [0xf4f4f2, 0xe9e3d6, 0x1d1d20, 0x9cc4e4, 0xf0b8c4, 0xf2d06b, 0x8a8f96],
  trousers: [0x1c2030, 0x18181b, 0x3c5a85, 0x55595f, 0xb8a98a, 0x2f3540],
  skirt: [0x4a4d57, 0x2a2f45, 0x1d1d22, 0x7a2a32, 0xb9b2a6],
  socks: [0x18181b, 0x18181b, 0xf2f2f2, 0x2a2a3a],
  shoes: [0xf2f2f2, 0xdadde2, 0x1a1a1a, 0xc8383a, 0x5a3b26, 0xff4f8b, 0xf5d21f, 0x2fd3e0],
  bag: [0x1d1d22, 0x2a3a4a, 0x7a4a2a, 0xd0c4ae, 0xe07a2a, 0x2fd3e0, 0xff4f8b],
  dyed: [0xff7ec4, 0xe8eaf2, 0x4fb3ff, 0xb48cff, 0xff6a4a], // street-culture hair colours
  eyes: 0x2a1f2c,
};
const pick = (a) => a[(Math.random() * a.length) | 0];
const C = (h) => new THREE.Color(h);

// a random look: outfit, hair, colours, bag
export function randomLook(asia) {
  const r = Math.random();
  const outfit = r < 0.36 ? 'casual' : r < 0.72 ? 'skirt' : 'suit';
  const hair = outfit === 'skirt' ? pick(['bob', 'long', 'pony', 'long']) : pick(['short', 'short', 'bob']);
  const jacketOn = outfit === 'suit' || Math.random() < 0.8;
  const L = {
    outfit, hair, jacketOn, hood: outfit !== 'suit' && jacketOn && Math.random() < 0.45,
    bag: Math.random() < 0.55 ? (outfit === 'suit' ? 'shoulderBag' : pick(['backpack', 'shoulderBag'])) : null,
    skin: C(pick(asia ? P.skinAsia : P.skin)), hairC: C(pick(Math.random() < 0.14 ? P.dyed : asia ? P.hairAsia : P.hair)),
    jacket: C(outfit === 'suit' ? pick([0x1c2030, 0x24262c, 0x3a3d44]) : pick(P.jacket)),
    shirt: C(outfit === 'suit' ? 0xf4f4f2 : pick(P.shirt)),
    legs: C(outfit === 'suit' ? 0x1c2030 : pick(P.trousers)), skirt: C(pick(P.skirt)), socks: C(pick(P.socks)),
    shoes: C(outfit === 'suit' ? pick([0x1a1a1a, 0x3a2418]) : pick(P.shoes)), bagC: C(pick(P.bag)),
  };
  if (outfit === 'suit') L.legs.copy(L.jacket);
  return L;
}

const _B = new THREE.Matrix4(), _M = new THREE.Matrix4(), _J = new THREE.Matrix4(), _K = new THREE.Matrix4(), _R = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const WEAPON = new THREE.Color(0x2a2a30);
const EYE = new THREE.Color(P.eyes), WOOD = new THREE.Color(0xe8e4dc), CHAIR = new THREE.Color(0x3a3d44);

// a dark back-face shell a little bigger than the part: the anime outline (thicker further away, so it reads)
function outlineMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0x1b1a22, side: THREE.BackSide });
  m.name = 'street-person-outline';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
      vec4 vpO = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vec3 transformed = position + normal * clamp(0.006 + 0.0011 * length(vpO.xyz), 0.0, 0.05);`);
  };
  return m;
}

export class PeopleRenderer {
  constructor(U, ramp, group, max) {
    this.max = max;
    const G = partGeometries(), out = outlineMaterial();
    this.geo = G;
    const twoSided = new Set(['skirt', 'hood', 'mask']);
    const per = { thigh: 2, shin: 2, shoe: 2, upper: 2, fore: 2, hand: 2, chair: 2 };
    this.m = {};
    for (const [k, geo] of Object.entries(G)) {
      const n = max * (per[k] || 1);
      const mat = propMaterial(U, ramp, twoSided.has(k) ? { side: THREE.DoubleSide } : {}, twoSided.has(k) ? 'street-person-ds' : 'street-person');
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      mesh.castShadow = k !== 'eyes';
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      let line = null;
      if (k !== 'eyes' && k !== 'skirt') {
        line = new THREE.InstancedMesh(geo, out, n);
        line.instanceMatrix = mesh.instanceMatrix; // same transforms
        line.frustumCulled = false;
        line.count = 0;
        group.add(line);
      }
      this.m[k] = { mesh, line, n: 0 };
    }
  }

  begin() { for (const v of Object.values(this.m)) v.n = 0; }
  end() {
    for (const v of Object.values(this.m)) {
      v.mesh.count = v.n;
      if (v.line) v.line.count = v.n;
      v.mesh.instanceMatrix.needsUpdate = true;
      if (v.mesh.instanceColor) v.mesh.instanceColor.needsUpdate = true;
    }
  }
  put(k, M, col) {
    const v = this.m[k];
    if (v.n >= v.mesh.instanceMatrix.count) return;
    v.mesh.setMatrixAt(v.n, M);
    v.mesh.setColorAt(v.n, col);
    v.n++;
  }
  // local joint transform: J = parent · T(x, y, z) · R(rx, ry, rz)
  joint(out, parent, x, y, z, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz);
    _R.makeRotationFromEuler(_e).setPosition(x, y, z);
    return out.multiplyMatrices(parent, _R);
  }

  // one person. s: { pos, yaw, scale, look, gait: 0 idle..1 walk..2 run, phase, spin (lying), sit (0..1), lean, armsUp,
  //   film (a phone held up at you), cower (crouched, arms over the head) }
  draw(s) {
    const L = s.look, sc = s.scale, ph = s.phase, g = s.gait;
    const walk = Math.min(1, g), run = Math.max(0, g - 1);
    const sw = Math.sin(ph) * (0.42 * walk + 0.4 * run);
    const bob = g > 0.05 ? Math.abs(Math.cos(ph)) * (0.03 + 0.05 * run) : Math.sin(ph * 0.3) * 0.004;
    const sit = s.sit || (s.cower > 0 ? 1 : 0); // cowering: a crouch
    _e.set(-(s.spin || 0), -s.yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    _B.compose(_p.set(s.pos.x, s.pos.y + bob - sit * (HIP - 0.47) + (s.spin ? 0.13 : 0), s.pos.z), _q, _s.set(sc, sc, sc));
    // legs (knees bend on the back-swing; seated: thighs forward, shins down)
    for (const side of [-1, 1]) {
      const a = side * sw;
      const knee = sit ? -Math.PI / 2 : -Math.max(0, -Math.sin(ph + (side > 0 ? Math.PI : 0) + 0.6)) * (0.55 + 0.7 * run) - 0.04;
      const thighA = sit ? Math.PI / 2 - 0.05 : a;
      this.joint(_J, _B, side * 0.085, HIP, 0, thighA, 0, side * -0.03);
      this.put('thigh', _J, L.outfit === 'skirt' ? L.skin : L.legs);
      this.joint(_K, _J, 0, -THIGH, 0, knee);
      this.put('shin', _K, L.outfit === 'skirt' ? L.socks : L.legs);
      this.put('shoe', _K, L.shoes);
    }
    // body
    const lean = (s.lean || 0) + run * 0.22 + (sit ? -0.08 : 0) + (s.cower > 0 ? 0.45 : 0);
    this.joint(_J, _B, 0, HIP, 0, 0);
    this.put('hips', _J, L.outfit === 'skirt' ? L.skirt : L.legs);
    if (L.outfit === 'skirt') { this.joint(_K, _B, 0, HIP + 0.1, 0, sit ? 0.9 : 0); this.put('skirt', _K, L.skirt); }
    this.joint(_J, _B, 0, HIP, 0, -lean); // torso frame
    this.put('torso', _J, L.shirt);
    if (L.jacketOn) this.put('jacket', _J, L.jacket);
    if (L.hood) this.put('hood', _J, L.jacket);
    if (L.bag === 'backpack') this.put('backpack', _J, L.bagC);
    // arms swing opposite the legs; elbows bent a little (more when running)
    const T = _M.copy(_J);
    for (const side of [-1, 1]) {
      const film = s.film > 0 && side > 0, cower = s.cower > 0;
      const own = side > 0 ? s.armR : s.armL; // a fighter's arm, posed by its move
      const a = own != null ? own : cower ? 2.55 : film ? 1.3 : sit ? 0.7 : -side * sw * 0.85 + (s.armsUp || 0);
      this.joint(_K, T, side * 0.19, SHOULDER - HIP, 0, a, 0, side * (0.1 + (L.jacketOn ? 0.04 : 0)));
      const sleeve = L.jacketOn ? L.jacket : L.shirt;
      this.put('upper', _K, sleeve);
      const elbow = own != null ? (side > 0 ? s.elbowR : s.elbowL) ?? 0.3 : cower ? 1.9 : film ? 1.25 : sit ? 0.6 : 0.25 + run * 0.9;
      this.joint(_R.identity(), _K, 0, -UPPER, 0, elbow);
      const fore = _R.clone();
      this.put('fore', fore, sleeve);
      this.put('hand', fore, L.skin);
      if (film) this.put('phone', fore, PHONE);
      if (side > 0 && s.weapon) {
        this.put(s.weapon, fore, s.weaponC || WEAPON);
        // where the weapon's business end is, in the world (the tell's glint sits there)
        const len = this.geo[s.weapon].userData.len;
        if (s.tip) s.tip.copy(len ? _p.copy(WEAPON_TIP).multiplyScalar(len).add(_s.set(0, -FORE - 0.02, 0)) : _p.set(0, -FORE - 0.2, 0)).applyMatrix4(fore);
      }
      if (L.bag === 'shoulderBag' && side > 0) { this.joint(_R, T, 0.2, SHOULDER - HIP - 0.08, 0.02, 0, 0, 0.05); this.put('shoulderBag', _R, L.bagC); }
    }
    // head: neck, face, eyes, hair
    this.joint(_K, T, 0, HEAD - HIP - 0.13, 0);
    this.put('neck', _K, L.skin);
    this.joint(_K, T, 0, HEAD - HIP, -run * 0.03, run * 0.15 - (s.look2 || 0), s.turn || 0, 0);
    this.put('head', _K, L.skin);
    this.put('eyes', _K, EYE);
    this.put(L.hair, _K, L.hairC);
    if (s.mask) this.put('mask', _K, s.mask);
  }

  // a café table with two chairs (x, y, z: table foot; yaw: the line through both chairs)
  table(x, y, z, yaw) {
    _e.set(0, -yaw, 0); _q.setFromEuler(_e);
    _B.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    this.put('table', _B, WOOD);
    for (const side of [-1, 1]) {
      this.joint(_M, _B, side * 0.62, 0, 0, 0, side * Math.PI / 2, 0);
      this.put('chair', _M, CHAIR);
    }
  }
}
