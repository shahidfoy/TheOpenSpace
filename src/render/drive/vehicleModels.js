import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propMaterial, glossyMaterial } from '../osm/osmShaders.js';
import { boatModel, setBoatLook } from '../water/boats.js';

// THE HERO VEHICLES (kit: ...) are modelled in Blender (blender/build_vehicles.py → public/models/vehicles.glb) to
// the vehicle rig: a body that rides on a suspension pivot, paint tinted per car, lights the game switches
// (head, brake, reverse, indicators, beacons, taxi sign) and four (or two) wheels on their axles that spin and
// steer. They're cel-shaded with the street's own materials, so cars and city read as one picture.
//
// Everything else (vans, the bicycle, aircraft, gear) and the fallback if the kit fails to load:
// Vehicles and gear: generated with Tripo3D (scripts/tripo-generate.mjs), shrunk into public/vehicles/ by
// scripts/build-vehicles.mjs, and loaded only when first needed. Each is normalised here: centred, sitting on
// y = 0, scaled to its real length and turned to face -z (the game's "forward" at yaw 0). Until a model
// arrives (or if it's missing) a simple procedural stand-in is used.

// len: real length (m) along the facing axis; face: yaw (rad) that turns the file's front to -z
export const VEHICLE_SPECS = {
  sedan: { name: 'Hatchback', len: 4.1, face: Math.PI / 2, color: 0x9aa3ad, kit: 'hatchback' },
  sports: { name: 'Sports coupe', len: 4.4, face: Math.PI / 2, color: 0xd31f2c, kit: 'coupe' },
  taxi: { name: 'Taxi', len: 4.6, face: Math.PI / 2, color: 0xf2c230, kit: 'taxi' },
  police: { name: 'Police cruiser', len: 4.6, face: Math.PI / 2, color: 0x1a1b20, kit: 'police' },
  moped: { name: 'Moped', len: 1.8, face: Math.PI, color: 0x74d1b7, kit: 'moped' },
  van: { name: 'Van', len: 5.0, face: Math.PI / 2, color: 0xeeeeea, kit: 'van' },
  bus: { name: 'City bus', len: 11, face: Math.PI / 2, color: 0x2a9d8f, kit: 'bus' },
  truck: { name: 'Box truck', len: 7.2, face: Math.PI / 2, color: 0xe56b1f, kit: 'truck' },
  kei: { name: 'Kei car', len: 3.4, face: Math.PI / 2, color: 0xf2e6d0, kit: 'kei' },
  tokyotaxi: { name: 'Tokyo taxi', len: 4.4, face: Math.PI / 2, color: 0x1a1f38, kit: 'tokyotaxi' },
  londoncab: { name: 'Black cab', len: 4.6, face: Math.PI / 2, color: 0x141416, kit: 'londoncab' },
  muscle: { name: 'Muscle car', len: 4.9, face: Math.PI / 2, color: 0xf26b10, kit: 'muscle' },
  supercar: { name: 'Supercar', len: 4.5, face: Math.PI / 2, color: 0x8ee620, kit: 'supercar' },
  ambulance: { name: 'Ambulance', len: 5.8, face: Math.PI / 2, color: 0xf4f4f0, kit: 'ambulance' },
  firetruck: { name: 'Fire engine', len: 8.4, face: Math.PI / 2, color: 0xd11212, kit: 'firetruck' },
  policebike: { name: 'Police bike', len: 2.1, face: Math.PI, color: 0xf0f0ec, kit: 'policebike' },
  heli: { name: 'Police helicopter', len: 8.6, face: Math.PI / 2, color: 0x1f2a44, kit: 'heli' },
  motorbike: { name: 'Sport bike', len: 2.1, face: Math.PI, color: 0x2f6cf2, kit: 'sportbike' },
  bicycle: { name: 'Bicycle', len: 1.75, face: 0, color: 0x202020 },
  plane: { name: 'Light aircraft', len: 7.3, face: Math.PI / 2, color: 0xf0f0f0 },
  glider: { name: 'Hang glider', len: 3.2, color: 0xff8a2a, build: hangGlider }, // modelled here: Tripo's attempt was a tangle
  skis: { name: 'Skis', len: 1.75, face: Math.PI / 2, color: 0x2a6fd6 },
  snowboard: { name: 'Snowboard', len: 1.55, face: Math.PI / 2, color: 0x2a2a2a },
  // boats: modelled here (boats.js), waterline at y = 0
  jetski: { name: 'Jet ski', len: 3.1, color: 0x18b6d8, build: (sp) => boatModel('jetski', sp) },
  speedboat: { name: 'Speedboat', len: 6.4, color: 0xe8343f, build: (sp) => boatModel('speedboat', sp) },
  fishingboat: { name: 'Fishing boat', len: 9.2, color: 0x2a5d9e, build: (sp) => boatModel('fishingboat', sp) },
};

const cache = new Map();
let loader = null;
function gltfLoader() {
  if (loader) return loader;
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  return (loader = new GLTFLoader().setDRACOLoader(draco));
}

function normalise(obj, spec) {
  const inner = new THREE.Group();
  inner.add(obj);
  obj.rotation.y = spec.face;
  obj.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(obj);
  let size = box.getSize(new THREE.Vector3());
  // the long axis must end up along z (front/back); Tripo doesn't always export the same way round
  if (size.x > size.z * 1.05 && !spec.axis) {
    obj.rotation.y += Math.PI / 2;
    obj.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(obj);
    size = box.getSize(new THREE.Vector3());
  }
  const s = spec.len / Math.max(1e-3, size.z); // after facing, length lies along z
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  inner.userData.size = box.getSize(new THREE.Vector3());
  return inner;
}

// a hang glider: a swept delta sail over a keel, a king post on top and the A-frame control bar below.
// Nose at -z; the pilot hangs from the keel (EarthAir places them).
function hangGlider(spec) {
  const g = new THREE.Group();
  const span = 10, chord = 3.2, sweep = 2.6;
  const sail = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.7, side: THREE.DoubleSide });
  const tube = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.4, metalness: 0.8 });
  // the sail: nose, two wingtips swept back, a shallow notch at the trailing edge; a little billow (dihedral)
  const v = new Float32Array([0, 0, -chord / 2, -span / 2, -0.25, -chord / 2 + sweep, 0, 0.12, chord / 2 - 0.6, span / 2, -0.25, -chord / 2 + sweep]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(v, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const sm = new THREE.Mesh(geo, sail); sm.position.y = 1.6; g.add(sm);
  const rod = (a, b, r = 0.025) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), tube);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  rod(V(0, 1.55, -chord / 2), V(0, 1.55, chord / 2)); // keel
  rod(V(0, 1.55, -0.1), V(0, 2.4, -0.1)); // king post
  rod(V(0, 1.55, -0.1), V(-0.75, 0.05, -0.35)); rod(V(0, 1.55, -0.1), V(0.75, 0.05, -0.35)); // A-frame
  rod(V(-0.75, 0.05, -0.35), V(0.75, 0.05, -0.35), 0.03); // control bar
  g.userData.size = new THREE.Vector3(span, 2.4, chord);
  return g;
}

// a stand-in car: body, cabin, wheels
function proxy(spec) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.35, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2632, roughness: 0.1, metalness: 0.8 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
  const L = spec.len, W = Math.min(1.9, L * 0.44);
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 0.65, L), paint); body.position.y = 0.6; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.55, L * 0.5), glass); cab.position.set(0, 1.18, L * 0.05); g.add(cab);
  const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16).rotateZ(Math.PI / 2);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = new THREE.Mesh(wg, tyre); w.position.set(x * W * 0.5, 0.34, z * L * 0.32); g.add(w); }
  g.userData.size = new THREE.Vector3(W, 1.5, L);
  g.userData.proxy = true;
  return g;
}

// ---------------------------------------------------------------- the Blender kit
let look = null; // the street's shared uniforms and toon ramp (set by the OSM layer), so cars shade like the city
export function setVehicleLook(U, ramp) { look = { U, ramp }; setBoatLook(U, ramp); }

// light colours (linear, glowing) and the materials shared by every kit vehicle
export const LIGHT_KEYS = ['head', 'brake', 'rev', 'indL', 'indR', 'beaconR', 'beaconB', 'sign'];
const LIGHT_EMIT = { head: [1, 0.93, 0.8], brake: [1, 0.04, 0.03], rev: [1, 1, 1], indL: [1, 0.45, 0.02], indR: [1, 0.45, 0.02], beaconR: [1, 0.05, 0.08], beaconB: [0.08, 0.25, 1], sign: [1, 0.8, 0.3] };
const toon = (opts, name) => (look ? propMaterial(look.U, look.ramp, { vertexColors: true, ...opts }, name) : Object.assign(new THREE.MeshToonMaterial({ vertexColors: true, ...opts }), { name }));
let baseMat = null;
const sharedBase = () => baseMat || (baseMat = toon({}, 'veh-base'));

let kitP = null;
function loadKit() {
  if (!kitP) kitP = gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/vehicles.glb`).then((g) => convertKit(g.scene));
  return kitP;
}

// each asset → merged geometries: base (own colours), paint (white, tinted per car), one per light, one per wheel;
// turned to face -z (the file's front is +z)
function convertKit(scene) {
  scene.updateMatrixWorld(true);
  const out = {}, turn = new THREE.Matrix4().makeRotationY(Math.PI), m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const prep = (o, M) => {
    const mn = (Array.isArray(o.material) ? o.material[0] : o.material)?.name || '';
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(M);
    // S_<surface>_*: a glossy surface the game shades on its own (glass, chrome, rubber, trim); its colour kept
    const kind = mn.startsWith('T_') ? 'paint' : mn.startsWith('G_') ? mn.slice(2) : mn.startsWith('S_') ? 'S_' + mn.split('_')[1] : 'base';
    const col = kind === 'base' || kind.startsWith('S_') ? o.material.color : kind === 'paint' ? new THREE.Color(1, 1, 1) : new THREE.Color(...(LIGHT_EMIT[kind] || [1, 1, 1])).multiplyScalar(0.6);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return { kind, g };
  };
  for (const root of scene.children) {
    if (!root.name.startsWith('asset_')) continue;
    inv.copy(root.matrixWorld).invert();
    const parts = {}, wheels = new Map();
    let seat = null;
    root.traverse((o) => {
      if (/^(wheel|rotor)_/.test(o.name) && !o.isMesh) {
        const pos = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(turn);
        wheels.set(o, { name: o.name.slice(6), pos, geos: [], kinds: {}, inv: o.matrixWorld.clone().invert() });
      }
      if (o.name.startsWith('seat_driver')) seat = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(turn);
    });
    root.traverse((o) => {
      if (!o.isMesh) return;
      let w = null;
      for (let p = o.parent; p && p !== root; p = p.parent) if (wheels.has(p)) { w = wheels.get(p); break; }
      if (w) { const P = prep(o, m.multiplyMatrices(turn, w.inv).multiply(o.matrixWorld)); w.geos.push(P.g); (w.kinds[P.kind] ||= []).push(P.g); return; }
      const { kind, g } = prep(o, m.multiplyMatrices(turn, inv).multiply(o.matrixWorld));
      (parts[kind] ||= []).push(g);
    });
    const T = { lights: {}, anchors: {}, wheels: [], rotors: [], seat, surf: {} };
    const box = new THREE.Box3();
    for (const [k, list] of Object.entries(parts)) {
      const g = mergeGeometries(list);
      g.computeBoundingBox(); box.union(g.boundingBox);
      if (k === 'base' || k === 'paint') T[k] = g;
      else if (k.startsWith('S_')) T.surf[k.slice(2)] = g;
      else {
        T.lights[k] = g;
        // where the glow halos go: the middle of each side's cluster (or one in the middle on a bike)
        const p = g.attributes.position, sides = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] };
        for (let i = 0; i < p.count; i++) { const S = sides[p.getX(i) < 0 ? 'l' : 'r']; S[0] += p.getX(i); S[1] += p.getY(i); S[2] += p.getZ(i); S[3]++; }
        T.anchors[k] = Object.values(sides).filter((S) => S[3]).map((S) => new THREE.Vector3(S[0] / S[3], S[1] / S[3], S[2] / S[3]));
      }
    }
    for (const w of wheels.values()) {
      const g = mergeGeometries(w.geos);
      g.computeBoundingBox();
      const R = (g.boundingBox.max.y - g.boundingBox.min.y) / 2;
      if (w.name.startsWith('main') || w.name.startsWith('tail')) { T.rotors.push({ name: w.name, pos: w.pos, geo: g, axis: w.name.startsWith('main') ? 'y' : 'x' }); continue; }
      box.union(g.boundingBox.clone().translate(w.pos));
      // a wheel with glossy surfaces keeps them apart (tyre, rim, disc), merged per kind
      const parts2 = Object.keys(w.kinds).some((k) => k.startsWith('S_')) ? Object.entries(w.kinds).map(([k, l]) => ({ kind: k, geo: mergeGeometries(l) })) : null;
      T.wheels.push({ name: w.name, pos: w.pos, geo: g, parts: parts2, R, front: w.pos.z < 0 });
    }
    T.size = box.getSize(new THREE.Vector3());
    T.box = box.clone();
    out[root.name.slice(6)] = T;
  }
  return out;
}

// a fresh rigged vehicle: its own paint and light materials (switched per car), shared geometry
// ---------------------------------------------------------------- the detailed bodies
// High-detail generated bodies (scripts/tripo-generate.mjs --hq → scripts/build-vehicles.mjs --hq → public/hq/) for
// the kit vehicles listed here. Each is fitted to its kit vehicle's box (so the kit's wheels, lights and seat line up),
// its own baked wheels are cut out (the kit's spin and steer), and it's shaded with the street's toon look.
// face: yaw that turns the file's front to -z (checked on each model's preview).
// (none at the moment: the generated Tokyo taxi body was taken out, the kit's hand-built body is used)
export const HQ_BODIES = {};
const hqCache = new Map();
function hqBody(kit, T) {
  const H = HQ_BODIES[kit];
  if (!H) return Promise.resolve(null);
  if (!hqCache.has(kit)) {
    hqCache.set(kit, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}hq/${kit}.glb`).then((g) => fitBody(g.scene, H, T))
      .catch((e) => { console.warn(`vehicle body ${kit}: ${e?.message || e}, using the kit body`); return null; }));
  }
  return hqCache.get(kit);
}
function fitBody(scene, H, T) {
  scene.rotation.y = H.face || 0;
  scene.updateMatrixWorld(true);
  const geos = [];
  let map = null;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    g.applyMatrix4(o.matrixWorld);
    geos.push(g);
    map ||= (Array.isArray(o.material) ? o.material[0] : o.material)?.map || null;
  });
  let g = geos.length > 1 ? mergeGeometries(geos) : geos[0];
  g.computeBoundingBox();
  // fit to the kit's box per axis (the generated proportions are close; this keeps the wheel arches on the wheels)
  const b = g.boundingBox, sz = b.getSize(new THREE.Vector3()), want = T.box.getSize(new THREE.Vector3());
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(want.x / sz.x, want.y / sz.y, want.z / sz.z);
  g.translate((T.box.min.x + T.box.max.x) / 2, T.box.min.y, (T.box.min.z + T.box.max.z) / 2);
  // lift the baked wheels out into their own pieces (centred on the kit's axles), so the rig spins and steers them
  const p = g.attributes.position, keep = [], wheelTris = T.wheels.map(() => []);
  for (let t = 0; t < p.count; t += 3) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { cx += p.getX(t + k) / 3; cy += p.getY(t + k) / 3; cz += p.getZ(t + k) / 3; }
    const wi = T.wheels.findIndex((w) => Math.hypot(cy - w.pos.y, cz - w.pos.z) < w.R * 1.04 && Math.abs(cx) > Math.abs(w.pos.x) - Math.max(0.14, w.R * 0.6) && Math.sign(cx || 1) === Math.sign(w.pos.x || cx || 1));
    (wi < 0 ? keep : wheelTris[wi]).push(t);
  }
  const pick = (tris, shift) => {
    const out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, src = a.array, dst = new Float32Array(tris.length * 3 * n);
      tris.forEach((t, i) => dst.set(src.subarray(t * n, (t + 3) * n), i * 3 * n));
      out.setAttribute(name, new THREE.BufferAttribute(dst, n));
    }
    if (shift) out.translate(-shift.x, -shift.y, -shift.z);
    out.computeVertexNormals();
    return out;
  };
  const out = pick(keep);
  const wheels = T.wheels.map((w, i) => (wheelTris[i].length > 20 ? pick(wheelTris[i], w.pos) : null));
  const mat = look ? propMaterial(look.U, look.ramp, { map }, 'veh-hq') : Object.assign(new THREE.MeshToonMaterial({ map }), { name: 'veh-hq' });
  return { geo: out, mat, wheels };
}

// ---------------------------------------------------------------- glossy car surfaces
// The environment they reflect: a small sky / street panorama redrawn from the live sky colours (and, at night, the
// city's lights along the horizon), turned into a PMREM map every few seconds by the view (updateCarEnv).
const SURF = {
  glass: { roughness: 0.04, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 },
  chrome: { roughness: 0.14, metalness: 1.0, envMapIntensity: 1.3 },
  rubber: { roughness: 0.88, metalness: 0.0, envMapIntensity: 0.4 },
  trim: { roughness: 0.42, metalness: 0.0, clearcoat: 0.3, clearcoatRoughness: 0.4, envMapIntensity: 0.8 },
};
const surfMats = new Map(), paints = new Set();
let carEnv = null;
function surfMat(k) {
  if (!surfMats.has(k)) {
    const m = look ? glossyMaterial(look.U, { vertexColors: true, ...(SURF[k] || SURF.trim) }, 'veh-' + k) : new THREE.MeshStandardMaterial({ vertexColors: true });
    m.envMap = carEnv;
    surfMats.set(k, m);
  }
  return surfMats.get(k);
}
function carPaint(color) {
  const m = look ? glossyMaterial(look.U, { color, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 }, 'veh-gloss-paint')
    : new THREE.MeshStandardMaterial({ color });
  m.envMap = carEnv;
  paints.add(m);
  return m;
}
let envAt = -1e9, envSig = '', pmrem = null, envCanvas = null;
export function updateCarEnv(renderer, U, now) {
  if (!U || now - envAt < 2.5) return;
  const zen = U.uSkyZ.value, hor = U.uSkyH.value, night = U.uNight.value;
  const sig = [zen.r, zen.g, zen.b, hor.r, hor.g, hor.b, night].map((v) => v.toFixed(2)).join();
  if (sig === envSig && carEnv) return;
  envAt = now; envSig = sig;
  envCanvas ||= document.createElement('canvas');
  const c = envCanvas; c.width = 256; c.height = 128;
  const x = c.getContext('2d'), css = (col, k = 1) => `rgb(${Math.min(255, col.r * k * 255) | 0},${Math.min(255, col.g * k * 255) | 0},${Math.min(255, col.b * k * 255) | 0})`;
  const sky = x.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, css(zen, 1.2)); sky.addColorStop(1, css(hor, 1.25));
  x.fillStyle = sky; x.fillRect(0, 0, 256, 64);
  // the street below the horizon: dark asphalt, buildings standing on the horizon
  const gnd = x.createLinearGradient(0, 64, 0, 128);
  gnd.addColorStop(0, css(hor, 0.45)); gnd.addColorStop(1, 'rgb(18,18,22)');
  x.fillStyle = gnd; x.fillRect(0, 64, 256, 64);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const w = 3 + rnd() * 8, h = 6 + rnd() * 26, bx = rnd() * 256;
    x.fillStyle = css(hor, 0.35 + rnd() * 0.15); x.fillRect(bx, 64 - h, w, h);
    if (night > 0.3) for (let k = 0; k < h / 3; k++) if (rnd() < 0.45) {
      const hue = rnd(); x.fillStyle = hue < 0.6 ? 'rgb(255,190,120)' : hue < 0.8 ? 'rgb(120,220,255)' : 'rgb(255,90,180)';
      x.globalAlpha = night; x.fillRect(bx + rnd() * w, 64 - h + k * 3, 1.2, 1.2); x.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  pmrem ||= new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  const old = carEnv;
  carEnv = rt.texture;
  for (const m of surfMats.values()) m.envMap = carEnv;
  for (const m of paints) m.envMap = carEnv;
  old?.dispose();
}

function kitInstance(T, spec, hq = null) {
  const root = new THREE.Group();
  const body = new THREE.Group(), inner = new THREE.Group();
  body.position.y = 0.55; inner.position.y = -0.55; // the body pitches and rolls about a point near the axles
  body.add(inner); root.add(body);
  const add = (geo, mat, parent, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
  const rig = { body, wheels: [], rotors: [], lights: {}, paint: null, anchors: T.anchors, seat: T.seat, spin: 0 };
  if (hq) { add(hq.geo, hq.mat, inner); rig.paint = toon({ color: spec.color }, 'veh-paint'); } // (paint colour: kept for callers, the body has its own)
  else {
    if (T.base) add(T.base, sharedBase(), inner);
    const glossy = Object.keys(T.surf || {}).length > 0; // a detailed car: physically based paint and surfaces
    if (T.paint) { rig.paint = glossy ? carPaint(spec.color) : toon({ color: spec.color }, 'veh-paint'); add(T.paint, rig.paint, inner); }
    for (const [k, g] of Object.entries(T.surf || {})) add(g, surfMat(k), inner, k !== 'glass');
  }
  for (const [k, g] of Object.entries(T.lights)) {
    const mat = toon({ emissive: new THREE.Color(...(LIGHT_EMIT[k] || [1, 1, 1])), emissiveIntensity: 0 }, 'veh-light');
    rig.lights[k] = mat;
    add(g, mat, inner, false);
  }
  T.wheels.forEach((w, i) => {
    const n = new THREE.Group();
    n.position.copy(w.pos);
    n.rotation.order = 'YXZ';
    if (hq?.wheels[i]) add(hq.wheels[i], hq.mat, n);
    else if (w.parts) for (const P of w.parts) add(P.geo, P.kind.startsWith('S_') ? surfMat(P.kind.slice(2)) : sharedBase(), n);
    else add(w.geo, sharedBase(), n);
    root.add(n);
    rig.wheels.push({ node: n, front: w.front, R: w.R });
  });
  for (const r of T.rotors) {
    const n = new THREE.Group();
    n.position.copy(r.pos);
    add(r.geo, sharedBase(), n, false);
    root.add(n);
    rig.rotors.push({ node: n, axis: r.axis });
  }
  root.userData.size = T.size.clone();
  root.userData.rig = rig;
  return root;
}

// → a fresh Object3D for `name`; resolves with the real model when it has loaded, else the stand-in
export function vehicleModel(name) {
  const spec = VEHICLE_SPECS[name] || VEHICLE_SPECS.sedan;
  if (spec.kit) {
    return loadKit().then((K) => (K[spec.kit] ? hqBody(spec.kit, K[spec.kit]).then((hq) => kitInstance(K[spec.kit], spec, hq)) : Promise.reject(new Error('not in kit'))))
      .catch((e) => { console.warn(`vehicle kit: ${name} unavailable (${e?.message || e}), using the older model`); return tripoModel(name, spec); });
  }
  return tripoModel(name, spec);
}

function tripoModel(name, spec) {
  if (!cache.has(name) && spec.build) cache.set(name, Promise.resolve(spec.build(spec)));
  if (!cache.has(name)) {
    cache.set(name, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}vehicles/${name}.glb`)
      .then((g) => normalise(g.scene, spec))
      .catch((e) => { console.warn(`vehicle ${name} missing, using stand-in`, e?.message || e); return proxy(spec); }));
  }
  return cache.get(name).then((m) => m.clone(true));
}
