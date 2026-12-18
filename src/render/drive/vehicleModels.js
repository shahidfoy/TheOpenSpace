import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Vehicles and gear: generated with Tripo3D (scripts/tripo-generate.mjs), shrunk into public/vehicles/ by
// scripts/build-vehicles.mjs, and loaded only when first needed. Each is normalised here: centred, sitting on
// y = 0, scaled to its real length and turned to face -z (the game's "forward" at yaw 0). Until a model
// arrives (or if it's missing) a simple procedural stand-in is used.

// len: real length (m) along the facing axis; face: yaw (rad) that turns the file's front to -z
export const VEHICLE_SPECS = {
  sedan: { name: 'Hatchback', len: 4.1, face: Math.PI / 2, color: 0x9aa3ad },
  sports: { name: 'Sports car', len: 4.4, face: Math.PI / 2, color: 0xc0262b },
  taxi: { name: 'Taxi', len: 4.6, face: Math.PI / 2, color: 0xf2c230 },
  van: { name: 'Van', len: 5.2, face: Math.PI / 2, color: 0xe8e8e8 },
  motorbike: { name: 'Motorbike', len: 2.1, face: Math.PI, color: 0x30343a },
  bicycle: { name: 'Bicycle', len: 1.75, face: Math.PI, color: 0x202020 },
  plane: { name: 'Light aircraft', len: 7.3, face: Math.PI / 2, color: 0xf0f0f0 },
  glider: { name: 'Hang glider', len: 3.2, color: 0xff8a2a, build: hangGlider }, // modelled here: Tripo's attempt was a tangle
  skis: { name: 'Skis', len: 1.75, face: Math.PI / 2, color: 0x2a6fd6 },
  snowboard: { name: 'Snowboard', len: 1.55, face: Math.PI / 2, color: 0x2a2a2a },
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

// → a fresh Object3D for `name`; resolves with the real model when it has loaded, else the stand-in
export function vehicleModel(name) {
  const spec = VEHICLE_SPECS[name] || VEHICLE_SPECS.sedan;
  if (!cache.has(name) && spec.build) cache.set(name, Promise.resolve(spec.build(spec)));
  if (!cache.has(name)) {
    cache.set(name, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}vehicles/${name}.glb`)
      .then((g) => normalise(g.scene, spec))
      .catch((e) => { console.warn(`vehicle ${name} missing, using stand-in`, e?.message || e); return proxy(spec); }));
  }
  return cache.get(name).then((m) => m.clone(true));
}
