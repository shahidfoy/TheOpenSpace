import { fitTextures, gpuOnly, lean } from '../lean.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propMaterial, glossyMaterial } from '../osm/osmShaders.js';
import { drawPano, beginPano, carPaintMaterial, carTexMaterial, carGlassMaterial, carFarMaterial, carLampMaterial, carDriverMaterial, setDriverSheet, FAR_GLASS } from '../osm/shading/gloss.js';
import { boatModel, setBoatLook } from '../water/boats.js';
import { bicycle } from './bicycle.js';
import { skateboard } from './skateboard.js';
import { jetski } from '../water/jetski.js';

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
  sedan: { name: 'Sedan', len: 4.5, face: Math.PI / 2, color: 0x9aa3ad, kit: 'hatchback', reals: ['prius', 'cedric', 'ae86', 'camry', 'civic', 'model3', 'mini'] },
  sports: { name: 'Sports coupe', len: 4.4, face: Math.PI / 2, color: 0xd31f2c, kit: 'coupe', reals: ['r34', 'rx7', 'mx5', 's14', 'fc', 'wrx'] },
  taxi: { name: 'Taxi', len: 5.4, face: Math.PI / 2, color: 0xf2c230, kit: 'taxi', real: 'crownvic', realColor: 0xf2c230, roof: 'nyc' },
  police: { name: 'Police cruiser', len: 5.4, face: Math.PI / 2, color: 0x1a1b20, kit: 'police', real: 'crownvic', realColor: 0x16171b, roof: 'bar' },
  moped: { name: 'Moped', len: 1.7, face: Math.PI, color: 0x74d1b7, kit: 'moped', real: 'vino' },
  van: { name: 'Van', len: 4.7, face: Math.PI / 2, color: 0xeeeeea, kit: 'van', real: 'hiace' },
  bus: { name: 'City bus', len: 10.5, face: Math.PI / 2, color: 0x2a9d8f, kit: 'bus', real: 'erga' },
  truck: { name: 'Box truck', len: 6.0, face: Math.PI / 2, color: 0xe56b1f, kit: 'truck', real: 'elf' },
  kei: { name: 'Kei car', len: 3.4, face: Math.PI / 2, color: 0xf2e6d0, kit: 'kei', real: 'cast' },
  tokyotaxi: { name: 'Tokyo taxi', len: 4.6, face: Math.PI / 2, color: 0x1a1f38, kit: 'tokyotaxi', real: 'crown', realColor: 0x1b2340, roof: 'andon' },
  londoncab: { name: 'Black cab', len: 4.6, face: Math.PI / 2, color: 0x141416, kit: 'londoncab', real: 'tx4', realColor: 0x141416 },
  muscle: { name: 'Muscle car', len: 5.0, face: Math.PI / 2, color: 0xf26b10, kit: 'muscle', real: 'challenger' },
  supercar: { name: 'Supercar', len: 4.4, face: Math.PI / 2, color: 0x8ee620, kit: 'supercar', reals: ['p930', 'nsx'] },
  ambulance: { name: 'Ambulance', len: 5.8, face: Math.PI / 2, color: 0xf4f4f0, kit: 'ambulance', real: 'ambo' },
  suv: { name: 'SUV', len: 4.75, face: Math.PI / 2, color: 0x3a3d42, kit: 'hatchback', reals: ['rav4', 'crv', 'lc200', 'gclass'] },
  pickup: { name: 'Pickup', len: 5.9, face: Math.PI / 2, color: 0xd8dade, kit: 'van', real: 'f150' },
  minivan: { name: 'Minivan', len: 4.94, face: Math.PI / 2, color: 0x16171b, kit: 'van', real: 'vellfire', paints: [0x16171b, 0x16171b, 0x24262b, 0x3a3d42, 0x2a2430] }, // (dark paints: see build-cars.mjs)
  firetruck: { name: 'Fire engine', len: 8.4, face: Math.PI / 2, color: 0xd11212, kit: 'firetruck' },
  // Japan's ambulance: a high-roof van (white, red line, red beacons)
  jpambulance: { name: 'Ambulance', len: 5.65, face: Math.PI / 2, color: 0xf4f4f0, kit: 'ambulance', real: 'jambo', realColor: 0xf2f2ee },
  policebike: { name: 'Police bike', len: 2.5, face: Math.PI, color: 0xf0f0ec, kit: 'policebike', real: 'harley' },
  heli: { name: 'Police helicopter', len: 8.6, face: Math.PI / 2, color: 0x1f2a44, kit: 'heli' },
  motorbike: { name: 'Sport bike', len: 2.1, face: Math.PI, color: 0x2f6cf2, kit: 'sportbike', real: 'h2' },
  bicycle: { name: 'Bicycle', len: 1.66, color: 0x1f5a5e, make: bicycle }, // modelled here, with parts that move (bicycle.js)
  skateboard: { name: 'Skateboard', len: 0.82, color: 0x14b8a6, make: skateboard },
  plane: { name: 'Light aircraft', len: 7.3, face: Math.PI / 2, color: 0xf0f0f0 },
  glider: { name: 'Hang glider', len: 3.2, color: 0xff8a2a, build: hangGlider }, // modelled here: Tripo's attempt was a tangle
  skis: { name: 'Skis', len: 1.75, face: Math.PI / 2, color: 0x2a6fd6 },
  snowboard: { name: 'Snowboard', len: 1.55, face: Math.PI / 2, color: 0x2a2a2a },
  // boats: modelled here (boats.js), waterline at y = 0
  jetski: { name: 'Jet ski', len: 3.1, color: 0x18b6d8, make: jetski },
  speedboat: { name: 'Speedboat', len: 6.4, color: 0xe8343f, build: (sp) => boatModel('speedboat', sp) },
  fishingboat: { name: 'Fishing boat', len: 9.2, color: 0x2a5d9e, build: (sp) => boatModel('fishingboat', sp) },
};

const cache = new Map();
let loader = null;
function gltfLoader() {
  if (loader) return loader;
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  return (loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder));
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

// TRUE A WHEEL. A model's wheel piece can carry parts that don't turn on a real car: a brake caliper, a bike's fork
// or mudguard, a truck's hub carrier. Spun with the wheel they swing round it, and the wheel looks buckled. Each
// piece is split into its connected parts; a part that isn't round about the axle and either reaches out past the
// tyre or sits off the hub (a caliper: not reaching in to the middle) is held still (w.still: steered, not spun).
// Spokes, lug nuts and valves are round enough, or small, or reach the hub, and keep spinning. Then the wheel is
// squared on its axle and its hub re-centred on what's left (the pivot moves with it), so it rolls true.
function trueWheel(w) {
  const all = [...Object.entries(w.kinds).flatMap(([k, l]) => l.map((g) => ({ kind: k, g }))), ...Object.entries(w.tex).flatMap(([k, t]) => t.list.map((g) => ({ kind: k, g, mat: t.mat })))];
  if (!all.length) return;
  rightSideOut(all.map((P) => P.g));
  const pieces = all.flatMap((P) => splitParts(P.g).map((c) => ({ ...P, ...c })));
  const tyre = pieces.reduce((a, b) => (b.round && b.rmax > (a?.rmax || 0) ? b : a), null);
  if (!tyre) return;
  const R = tyre.rmax;
  const keep = [], still = [];
  for (const c of pieces) (!c.round && (c.rmax > R * 1.06 || (c.rmin > R * 0.32 && c.size > R * 0.3)) ? still : keep).push(c);
  if (!keep.length) return;
  w.geos = []; w.kinds = {}; w.tex = {};
  for (const c of keep) {
    if (c.mat) (w.tex[c.kind] ||= { mat: c.mat, list: [] }).list.push(c.geo);
    else { w.geos.push(c.geo); (w.kinds[c.kind] ||= []).push(c.geo); }
  }
  const spin = keep.map((c) => c.geo);
  squareOnAxle(spin, w.box);
  // the hub: the middle of the round parts' rim
  const b = new THREE.Box3();
  for (const g of spin) { g.computeBoundingBox(); b.union(g.boundingBox); }
  const cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2;
  if (Math.hypot(cy, cz) > 0.004) {
    for (const g of [...spin, ...still.map((c) => c.geo)]) g.translate(0, -cy, -cz);
    w.pos.y += cy; w.pos.z += cz;
  }
  w.box.makeEmpty();
  for (const g of spin) { g.computeBoundingBox(); w.box.union(g.boundingBox); }
  w.still = still.length ? still.map((c) => ({ kind: c.kind, geo: c.geo, mat: c.mat || null })) : null;
}

// A WHEEL INSIDE OUT. A model's left wheels are often its right ones mirrored, and the New York taxi's were mirrored
// without turning their triangles over: from outside you looked through the tyre and rim at their far side, in shreds.
// The tyre is a closed ring, so the volume its triangles close in comes out negative then: every part of that wheel is
// turned over (and its normals, where they point in too). Rims and discs are open shells, the tyre answers for them.
function rightSideOut(geos) {
  let R = 0, share = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    let vol = 0, all = 0, r = 0;
    for (let i = 0; i + 8 < p.length; i += 9) {
      const t = p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
      vol += t; all += Math.abs(t); r = Math.max(r, Math.hypot(p[i + 1], p[i + 2]));
    }
    if (r > R) { R = r; share = vol / (all || 1); }
  }
  if (share > -0.9) return;
  for (const g of geos) {
    const p = g.attributes.position.array, n = g.attributes.normal?.array;
    let agree = 0;
    if (n) for (let i = 0; i + 8 < p.length; i += 9) {
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
      agree += n[i] * (uy * vz - uz * vy) + n[i + 1] * (uz * vx - ux * vz) + n[i + 2] * (ux * vy - uy * vx);
    }
    for (const a of Object.values(g.attributes)) for (let i = 0, k = a.itemSize, d = a.array; i + 2 < a.count; i += 3) for (let c = 0; c < k; c++) { const t = d[(i + 1) * k + c]; d[(i + 1) * k + c] = d[(i + 2) * k + c]; d[(i + 2) * k + c] = t; }
    if (agree > 0) for (let i = 0; i < n.length; i++) n[i] = -n[i];
  }
}

// a non-indexed geometry's connected parts (triangles sharing a corner, to the millimetre), each with how it sits
// about the x axle: round (its points all the way round), its reach (rmin, rmax) and size
function splitParts(g) {
  const p = g.attributes.position, nT = Math.floor(p.count / 3);
  const ids = new Map(), vid = new Int32Array(p.count), par = [];
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < p.count; i++) {
    const k = Math.round(p.getX(i) * 1000) + ',' + Math.round(p.getY(i) * 1000) + ',' + Math.round(p.getZ(i) * 1000);
    let id = ids.get(k);
    if (id === undefined) { id = par.length; par.push(id); ids.set(k, id); }
    vid[i] = id;
  }
  for (let t = 0; t < nT; t++) { const a = find(vid[t * 3]); for (let j = 1; j < 3; j++) { const b = find(vid[t * 3 + j]); if (a !== b) par[b] = a; } }
  const comps = new Map();
  for (let t = 0; t < nT; t++) { const r = find(vid[t * 3]); let c = comps.get(r); if (!c) comps.set(r, (c = [])); c.push(t); }
  if (comps.size === 1) return [{ geo: g, ...shape(g, 0, p.count) }];
  const out = [];
  for (const tris of comps.values()) {
    const h = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, arr = new a.array.constructor(tris.length * 3 * n);
      let o = 0;
      for (const t of tris) for (let v = t * 3; v < t * 3 + 3; v++) for (let q = 0; q < n; q++) arr[o++] = a.array[v * n + q];
      h.setAttribute(k, new THREE.BufferAttribute(arr, n, a.normalized));
    }
    out.push({ geo: h, ...shape(h, 0, tris.length * 3) });
  }
  return out;
}
function shape(g, i0, i1) {
  const p = g.attributes.position;
  let rmin = Infinity, rmax = 0, sec = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = i0; i < i1; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z);
    rmin = Math.min(rmin, r); rmax = Math.max(rmax, r);
    if (r > 0.02) sec |= 1 << (Math.floor(((Math.atan2(z, y) + Math.PI) / (2 * Math.PI)) * 16) & 15);
    lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y); lo[2] = Math.min(lo[2], z);
    hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], y); hi[2] = Math.max(hi[2], z);
  }
  let n = 0;
  for (let k = 0; k < 16; k++) if (sec & (1 << k)) n++;
  return { round: n >= 14, rmin, rmax, size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) };
}

// SQUARE A WHEEL ON ITS AXLE. Some models have a wheel turned on its hub (the taxi's rear pair is toed out about 18
// degrees in its file). The rig spins every wheel about the car's own axle (x), so a turned wheel sways from side to
// side as it rolls, like a buckled wheel. A wheel is thinnest along its own axle: that direction is found (the
// smallest spread of its tyre's outer band, by power iteration on trace(C) - C) and the wheel is turned onto x.
// box: the wheel's box (its textured parts' share), redone after the turn.
const _q = new THREE.Quaternion(), _ax = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0);
function squareOnAxle(geos, box) {
  // the tyre's outer band (the points farthest from the hub): a ring, thinnest along the axle. (All the points
  // would do for a bare tyre, but a rim face's thousands of points near the hub pull the answer off the axle.)
  let far = 0;
  for (const g of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); }
  const C = [0, 0, 0, 0, 0, 0], m = [0, 0, 0]; // xx yy zz xy xz yz, about the band's middle
  let n = 0;
  for (const pass of [0, 1]) for (const g of geos) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.hypot(x, y, z) < far * 0.8) continue;
      if (!pass) { m[0] += x; m[1] += y; m[2] += z; n++; continue; }
      x -= m[0]; y -= m[1]; z -= m[2];
      C[0] += x * x; C[1] += y * y; C[2] += z * z; C[3] += x * y; C[4] += x * z; C[5] += y * z;
    }
    if (!pass) { if (n < 24) return; m[0] /= n; m[1] /= n; m[2] /= n; }
  }
  const tr = C[0] + C[1] + C[2];
  let v = [1, 0.05, 0.05];
  for (let k = 0; k < 80; k++) { // (trace(C)·I − C: its largest eigenvector is C's smallest)
    const w = [tr * v[0] - (C[0] * v[0] + C[3] * v[1] + C[4] * v[2]), tr * v[1] - (C[3] * v[0] + C[1] * v[1] + C[5] * v[2]), tr * v[2] - (C[4] * v[0] + C[5] * v[1] + C[2] * v[2])];
    const l = Math.hypot(w[0], w[1], w[2]) || 1;
    v = [w[0] / l, w[1] / l, w[2] / l];
  }
  _ax.set(v[0], v[1], v[2]);
  if (_ax.x < 0) _ax.negate();
  if (_ax.x > Math.cos(THREE.MathUtils.degToRad(0.5))) return; // (square already)
  if (_ax.x < Math.cos(THREE.MathUtils.degToRad(30))) return; // (no wheel is set that far off: a misreading, left be)
  _q.setFromUnitVectors(_ax, _X);
  box.makeEmpty();
  for (const g of geos) { g.applyQuaternion(_q); g.computeBoundingBox(); }
  for (const t of geos) box.union(t.boundingBox);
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
const LIGHT_EMIT = { head: [1, 0.93, 0.8], brake: [1, 0.04, 0.03], rev: [1, 1, 1], indL: [1, 0.45, 0.02], indR: [1, 0.45, 0.02], beaconR: [1, 0.05, 0.08], beaconB: [0.08, 0.25, 1], sign: [0.66, 0.5, 0.18] };
// (solid: a car doesn't dissolve in dots when you stand beside it, only things the camera may pass through do)
const toon = (opts, name) => (look ? propMaterial(look.U, look.ramp, { vertexColors: true, solid: true, ...opts }, name) : Object.assign(new THREE.MeshToonMaterial({ vertexColors: true, ...opts }), { name }));
let baseMat = null;
const sharedBase = () => baseMat || (baseMat = toon({}, 'veh-base'));

let kitP = null;
function loadKit() {
  if (!kitP) kitP = gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/vehicles.glb`).then((g) => convertKit(g.scene));
  return kitP;
}

// an attribute's values as plain floats (normalised integers scaled back the way glTF defines them); straight over
// the array, as this runs on the main thread for every part of a car the first time it appears
function toFloat(a) {
  const n = a.count * a.itemSize, f = new Float32Array(n);
  if (a.isInterleavedBufferAttribute) { for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); return f; }
  const src = a.array;
  if (!a.normalized) { for (let i = 0; i < n; i++) f[i] = src[i]; return f; }
  const k = src instanceof Int8Array ? 127 : src instanceof Uint8Array ? 255 : src instanceof Int16Array ? 32767 : src instanceof Uint16Array ? 65535 : 1;
  const signed = src instanceof Int8Array || src instanceof Int16Array;
  for (let i = 0; i < n; i++) f[i] = signed ? Math.max(src[i] / k, -1) : src[i] / k;
  return f;
}

// each asset → merged geometries: base (own colours), paint (white, tinted per car), one per light, one per wheel;
// turned to face -z (the file's front is +z)
// files built front to -z by mistake (their front door and windscreen were at -z): turned the other way here, so a
// rebuild without the original download isn't needed. The Erga city bus drove along backwards.
const BUILT_BACKWARDS = new Set(['erga']);
// a real car whose windows came under another name: which of its parts are glass
const GLASS_PARTS = { crownvic: ['S_trim_0'], ae86: ['base_6'], rx7: ['S_trim_4'] };
// … and which part is the bodywork, where the build script took it for chrome, black trim or a plain part: half the sports
// cars had no lacquer at all, and could not be repainted
const PAINT_PART = { r34: 'base_0', nsx: 'S_chrome_0', rx7: 'S_chrome_3', p930: 'S_trim_3', mx5: 'base_0', wrx: 'base_8', fc: 'S_chrome_1', s14: 'S_chrome_0', challenger: 'S_trim_8', model3: 'base_0' };
// the triangles of a part that sit up among the windows (a see-through textured part: windows, but also lamp covers)
const splitHigh = (g, y) => split(g, (cx, cy) => cy > y);
// a part in two: the triangles whose middle passes the test, and the rest (null: none)
function split(g, test) {
  const p = g.attributes.position, pick = (hi) => {
    const t = [];
    for (let i = 0; i < p.count; i += 3) { let x = 0, y = 0, z = 0; for (let k = i; k < i + 3; k++) { x += p.getX(k) / 3; y += p.getY(k) / 3; z += p.getZ(k) / 3; } if (test(x, y, z) === hi) t.push(i, i + 1, i + 2); }
    if (!t.length) return null;
    const o = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) { const n = a.itemSize, d = new Float32Array(t.length * n); t.forEach((v, i) => { for (let c = 0; c < n; c++) d[i * n + c] = a.array[v * n + c]; }); o.setAttribute(k, new THREE.BufferAttribute(d, n)); }
    return o;
  };
  return [pick(true), pick(false)];
}
// the cabin behind a car's windows (osm/shading/gloss.js looks into it): the box its glass stands round, where the
// windows begin, and where whoever drives sits
function cabinOf(T, turned) {
  const g = T.surf.glass, H = T.box.max.y;
  // (the bus is one picture: its windows are found by their colour, and its cabin is measured here)
  if (!g) return T.size.z > 9 && T.tex.length ? { a: new THREE.Vector3(-1.2, 0.75, T.box.min.z + 0.12), b: new THREE.Vector3(1.2, H - 0.35, T.box.max.z - 0.15), belt: 1.02, scale: 1, seat: new THREE.Vector3(0.68, 1.0, T.box.min.z + 1), lit: 1, panes: true } : null;
  const p = g.attributes.position, xs = [], ys = [], zs = [];
  for (let i = 0; i < p.count; i++) if (p.getY(i) > H * (H > 1.75 ? 0.5 : 0.6)) { xs.push(Math.abs(p.getX(i))); ys.push(p.getY(i)); zs.push(p.getZ(i)); }
  if (xs.length < 12) return null;
  const at = (l, q) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)];
  const x = at(xs, 0.96), belt = at(ys, 0.06), top = Math.min(H - 0.03, at(ys, 0.99) + 0.03), z0 = at(zs, 0.01), z1 = Math.max(at(zs, 0.99), z0 + 1), tall = H > 1.75;
  const hip = tall ? belt - 0.3 : Math.max(belt - 0.45, top - 0.98);
  // (the file's seat is on the wrong side once the car is turned round; a big vehicle's driver sits right up at the front)
  const side = Math.sign(T.seat?.x || 1) * (turned ? -1 : 1);
  return { a: new THREE.Vector3(-x, belt - 0.45, z0), b: new THREE.Vector3(x, top, z1), belt, scale: Math.min(1, (top - 0.02 - hip) / 0.94),
    seat: new THREE.Vector3(side * Math.min(H > 2.4 ? 0.72 : 0.37, x * 0.52), hip, z0 + (tall ? 0.85 : Math.min(1.3, (z1 - z0) * 0.5))) };
}
// WHICH PARTS ARE LAMPS. The build script guessed by place and colour, and took white grilles and badges for headlamps (a
// whole number plate's width blazed at night), while the real lamps sat behind covers that are opaque here. The middle
// of the nose becomes chrome; the clear covers at the front corners are the headlamps; a red speck in the middle of the
// tail is no brake light (addMissingLamps sees to it).
function sortLamps(parts, roof) {
  const tint = (g, v) => { g.attributes.color.array.fill(v); return g; };
  const add = (k, g, v) => { if (g) (parts[k] ||= []).push(tint(g, v)); };
  const both = (list, test) => { const a = [], b = []; for (const g of list) { const [x, y] = split(g, test); if (x) a.push(x); if (y) b.push(y); } return [a, b]; };
  if (parts.head) {
    const [mid, side] = both(parts.head, (x) => Math.abs(x) < 0.34);
    for (const g of mid) add('S_chrome', g, 0.22);
    if (side.length) parts.head = side; else delete parts.head;
  }
  if (parts.brake && !both(parts.brake, (x) => Math.abs(x) > 0.34)[0].length) { for (const g of parts.brake) add('base', g, 0.1); delete parts.brake; }
  if (parts.S_glass) {
    // (black trim that takes in the windows: what sits lower stays trim)
    const [win, black] = both(parts.S_glass.filter((g) => g.userData.trim), (x, y) => y > roof * 0.6);
    if (black.length) (parts.S_trim ||= []).push(...black);
    parts.S_glass = [...parts.S_glass.filter((g) => !g.userData.trim), ...win];
    let z0 = 1e9, z1 = -1e9;
    for (const g of parts.S_glass) { g.computeBoundingBox(); z0 = Math.min(z0, g.boundingBox.min.z); z1 = Math.max(z1, g.boundingBox.max.z); }
    const low = (y) => y < roof * 0.6 && y > roof * 0.25, noBrake = !parts.brake;
    const [front, rest] = both(parts.S_glass, (x, y, z) => low(y) && z < -1.45 && z < z0 + 0.7 && Math.abs(x) > 0.3);
    const [rear, glass] = noBrake ? both(rest, (x, y, z) => low(y) && z > 1.45 && z > z1 - 0.4 && Math.abs(x) > 0.3) : [[], rest];
    for (const g of front) add('head', g, 0.55);
    for (const g of rear) { add('brake', g, 0.2); const c = g.attributes.color.array; for (let i = 0; i < c.length; i += 3) c[i + 1] = c[i + 2] = 0.01; }
    if (glass.length) parts.S_glass = glass; else delete parts.S_glass;
  }
}
function convertKit(scene) {
  scene.updateMatrixWorld(true);
  const out = {}, half = new THREE.Matrix4().makeRotationY(Math.PI), none = new THREE.Matrix4(), m = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let turn = half;
  let glassy = null, body = null;
  const prep = (o, M) => {
    const mat0 = Array.isArray(o.material) ? o.material[0] : o.material, named = mat0?.name || '', mn = glassy?.includes(named) ? 'S_glass' : body ? (named === body ? 'T_paint' : named.startsWith('T_') ? 'base_paint' : named) : named;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    // compressed files (meshopt) store positions, normals and UVs as small normalised integers: back to floats before
    // anything moves them (a transform written into an Int16 attribute clamps it to ±1)
    for (const [k, a] of Object.entries(g.attributes)) {
      if (a.array instanceof Float32Array && !a.normalized && !a.isInterleavedBufferAttribute) continue;
      g.setAttribute(k, new THREE.BufferAttribute(toFloat(a), a.itemSize));
    }
    // X_*: a textured part of a real car (scripts/build-cars.mjs): its UVs and its own material kept
    if (mn.startsWith('X_') && g.attributes.uv) {
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(M);
      return { kind: mn, g, mat: mat0 };
    }
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(M);
    // S_<surface>_*: a glossy surface the game shades on its own (glass, chrome, rubber, trim); its colour kept
    const kind = mn.startsWith('T_') ? 'paint' : mn.startsWith('G_') ? mn.slice(2) : mn.startsWith('S_') ? 'S_' + mn.split('_')[1] : 'base';
    const col = kind === 'base' || kind.startsWith('S_') ? o.material.color : kind === 'paint' ? new THREE.Color(1, 1, 1) : new THREE.Color(...(LIGHT_EMIT[kind] || [1, 1, 1])).multiplyScalar(0.6);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (glassy?.includes(named)) g.userData.trim = true;
    return { kind, g };
  };
  for (const root of scene.children) {
    if (!root.name.startsWith('asset_')) continue;
    turn = BUILT_BACKWARDS.has(root.name.slice(6)) ? none : half;
    glassy = GLASS_PARTS[root.name.slice(6)] || null; body = PAINT_PART[root.name.slice(6)] || null;
    inv.copy(root.matrixWorld).invert();
    const parts = {}, wheels = new Map(), texParts = {};
    let paintCol = null;
    let seat = null;
    root.traverse((o) => {
      if (/^(wheel|rotor)_/.test(o.name) && !o.isMesh) {
        const pos = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(turn);
        wheels.set(o, { name: o.name.slice(6), pos, geos: [], kinds: {}, tex: {}, box: new THREE.Box3(), inv: o.matrixWorld.clone().invert() });
      }
      if (o.name.startsWith('seat_driver')) seat = new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, o.matrixWorld)).applyMatrix4(turn);
    });
    root.traverse((o) => {
      if (!o.isMesh) return;
      let w = null;
      for (let p = o.parent; p && p !== root; p = p.parent) if (wheels.has(p)) { w = wheels.get(p); break; }
      if (w) {
        const P = prep(o, m.multiplyMatrices(turn, w.inv).multiply(o.matrixWorld));
        if (P.mat) { (w.tex[P.kind] ||= { mat: P.mat, list: [] }).list.push(P.g); w.box.union(new THREE.Box3().setFromBufferAttribute(P.g.attributes.position)); return; }
        w.geos.push(P.g); (w.kinds[P.kind] ||= []).push(P.g); return;
      }
      const { kind, g, mat } = prep(o, m.multiplyMatrices(turn, inv).multiply(o.matrixWorld));
      if (mat) (texParts[kind] ||= { mat, list: [] }).list.push(g);
      else (parts[kind] ||= []).push(g);
      if (kind === 'paint' && !paintCol) paintCol = (Array.isArray(o.material) ? o.material[0] : o.material).color.clone(); // (a real car's own colour)
    });
    const T = { lights: {}, anchors: {}, wheels: [], rotors: [], seat, surf: {}, tex: [], paintCol };
    const box = new THREE.Box3();
    const roof = Math.max(...[...Object.values(texParts).flatMap((t) => t.list), ...Object.values(parts).flat()].map((g) => { g.computeBoundingBox(); return g.boundingBox.max.y; }));
    for (const { mat, list } of Object.values(texParts)) {
      let g = mergeGeometries(list);
      if (mat.transparent) { // (windows drawn as a see-through picture: glass like any other)
        const [hi, lo] = splitHigh(g, roof * 0.62);
        if (hi) {
          hi.deleteAttribute('uv'); hi.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hi.attributes.position.count * 3).fill(0.06), 3));
          (parts.S_glass ||= []).push(hi);
          if (!lo) { hi.computeBoundingBox(); continue; }
          g = lo;
        }
      }
      g.computeBoundingBox(); box.union(g.boundingBox);
      T.tex.push({ geo: g, mat });
    }
    if (wheels.size >= 3) sortLamps(parts, roof);
    for (const [k, list] of Object.entries(parts)) {
      const g = mergeGeometries(list);
      g.computeBoundingBox(); box.union(g.boundingBox);
      if (k === 'base' || k === 'paint') T[k] = g;
      else if (k.startsWith('S_')) T.surf[k.slice(2)] = g;
      else {
        T.lights[k] = g;
        // where the glows go: the middle of each side's lens, its outer face (a lamp material can also cover parts
        // deep inside the body: only the vertices within a few cm of that side's furthest point count)
        const p = g.attributes.position, sides = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] }, out = k === 'head' ? -1 : 1, far = { l: -1e9, r: -1e9 };
        for (let i = 0; i < p.count; i++) { const s = p.getX(i) < 0 ? 'l' : 'r'; far[s] = Math.max(far[s], p.getZ(i) * out); }
        for (let i = 0; i < p.count; i++) { const s = p.getX(i) < 0 ? 'l' : 'r'; if (p.getZ(i) * out < far[s] - 0.15 && !/^(indL|indR|beacon|sign)/.test(k)) continue; const S = sides[s]; S[0] += p.getX(i); S[1] += p.getY(i); S[2] += p.getZ(i); S[3]++; }
        T.anchors[k] = Object.values(sides).filter((S) => S[3]).map((S) => new THREE.Vector3(S[0] / S[3], S[1] / S[3], S[2] / S[3]));
      }
    }
    for (const w of wheels.values()) {
      if (!/^(main|tail)/.test(w.name)) trueWheel(w);
      const g = w.geos.length ? mergeGeometries(w.geos) : new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
      g.computeBoundingBox();
      if (w.geos.length) w.box.union(g.boundingBox);
      g.boundingBox = w.box.clone();
      const R = (w.box.max.y - w.box.min.y) / 2;
      if (w.name.startsWith('main') || w.name.startsWith('tail')) { T.rotors.push({ name: w.name, pos: w.pos, geo: g, axis: w.name.startsWith('main') ? 'y' : 'x' }); continue; }
      box.union(g.boundingBox.clone().translate(w.pos));
      // a wheel with glossy surfaces keeps them apart (tyre, rim, disc), merged per kind
      const parts2 = Object.keys(w.kinds).some((k) => k.startsWith('S_')) || Object.keys(w.tex).length
        ? [...Object.entries(w.kinds).map(([k, l]) => ({ kind: k, geo: mergeGeometries(l) })), ...Object.values(w.tex).map(({ mat, list }) => ({ kind: 'X', geo: mergeGeometries(list), mat }))] : null;
      T.wheels.push({ name: w.name, pos: w.pos, geo: g, parts: parts2, R, front: w.pos.z < 0, still: w.still || null });
    }
    T.size = box.getSize(new THREE.Vector3());
    T.box = box.clone();
    T.cab = T.wheels.length >= 3 ? cabinOf(T, turn === half) : null;
    T.open = root.name === 'asset_mx5';
    if (T.wheels.length >= 3) addMissingLamps(T);
    if (T.anchors.brake && root.name === 'asset_r34') T.anchors.brake.forEach((p, i) => p.set(i ? 0.64 : -0.64, 0.8, p.z)); // (its four round lamps are in its picture) // (cars, vans, buses and trucks: bikes have their own)
    out[root.name.slice(6)] = T;
  }
  return out;
}

// a model whose file has no headlights or no tail lights (the bus, the box truck, some real cars, whose lamps are
// painted into a texture): a pair of lamps on its front or rear face, so every car lights up at night and shows its
// brakes. They sit on the body itself: at lamp height, a little in from the body's own side there (not the mirrors'
// or the box's), and on its skin at that spot (not out at the bumper's furthest point), so they read as the car's
// own lamps rather than floating behind it.
function addMissingLamps(T) {
  const b = T.box, H = b.max.y - b.min.y, W = b.max.x - b.min.x, Lz = b.max.z - b.min.z, big = H > 2.4;
  let y = b.min.y + (big ? 0.6 : Math.min(0.72, H * 0.45));
  // the body's skin: every non-wheel vertex (sampled), paint, plain, glossy and textured parts alike
  const pts = [];
  const take = (g) => { const p = g?.attributes?.position; if (!p) return; const step = Math.max(1, Math.floor(p.count / 6000)); for (let i = 0; i < p.count; i += step) pts.push(p.getX(i), p.getY(i), p.getZ(i)); };
  take(T.base); take(T.paint); Object.values(T.surf || {}).forEach(take); (T.tex || []).forEach((t) => take(t.geo));
  const fit = (end) => { // end: +1 the rear (+z), -1 the front
    const band = big ? 0.15 : 0.09, zCut = end > 0 ? b.max.z - Lz * 0.22 : b.min.z + Lz * 0.22;
    let xMax = 0;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1] - y) < band && (end > 0 ? pts[i + 2] > zCut : pts[i + 2] < zCut)) xMax = Math.max(xMax, Math.abs(pts[i]));
    if (!xMax) xMax = W / 2;
    const x = Math.max(0.2, xMax - (big ? 0.3 : 0.27));
    let z = end > 0 ? -1e9 : 1e9;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(Math.abs(pts[i]) - x) < 0.12 && Math.abs(pts[i + 1] - y) < band) z = end > 0 ? Math.max(z, pts[i + 2]) : Math.min(z, pts[i + 2]);
    if (Math.abs(z) > 1e8) z = end > 0 ? b.max.z : b.min.z;
    return { x, z };
  };
  const lamp = (key, end, w, h) => {
    if (T.lights[key]) return;
    const { x, z } = fit(end);
    const geos = [-x, x].map((px) => new THREE.BoxGeometry(w, h, big ? 0.04 : 0.1).toNonIndexed().rotateY(big ? 0 : -Math.sign(px) * end * -0.16).translate(px, y, z - end * (big ? 0.012 : 0.05)));
    const g = mergeGeometries(geos);
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    T.lights[key] = g;
    (T.synth ||= new Set()).add(key); // (dark until lit: by day the model's own painted lamps show)
    T.anchors[key] = [-x, x].map((px) => new THREE.Vector3(px, y, z + end * 0.01));
  };
  lamp('head', -1, big ? 0.36 : 0.26, big ? 0.2 : 0.1);
  if (!big) y = b.min.y + Math.min(0.85, H * 0.56); // (tail lamps sit higher than headlamps, over the bumper)
  lamp('brake', 1, big ? 0.2 : 0.17, big ? 0.3 : 0.07);
}

// ---------------------------------------------------------------- the detailed bodies
// High-detail generated bodies (scripts/tripo-generate.mjs --hq → scripts/build-vehicles.mjs --hq → public/hq/) for
// the kit vehicles listed here. Each is fitted to its kit vehicle's box (so the kit's wheels, lights and seat line up),
// its own baked wheels are cut out (the kit's spin and steer), and it's shaded with the street's toon look.
// face: yaw that turns the file's front to -z (checked on each model's preview).
// (none at the moment: the generated Tokyo taxi body was taken out, the kit's hand-built body is used)
export const HQ_BODIES = {};
const hqCache = new Map();
const fitted = async (g) => { await fitTextures(g.scene, 384); return g; }; // (a phone: smaller pictures)
function hqBody(kit, T) {
  const H = HQ_BODIES[kit];
  if (!H) return Promise.resolve(null);
  if (!hqCache.has(kit)) {
    hqCache.set(kit, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}hq/${kit}.glb`).then(fitted).then((g) => fitBody(g.scene, H, T))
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
// The environment they reflect: a small panorama of the sky and street round you, drawn by the graphics chip from the live
// sky and the real lights near you (osm/shading/gloss.js), and turned into a PMREM map for chrome and trim (updateCarEnv).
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
    const m = look ? k === 'far' ? carFarMaterial(look.U) : glossyMaterial(look.U, { vertexColors: true, ...(SURF[k] || SURF.trim) }, 'veh-' + k) : new THREE.MeshStandardMaterial({ vertexColors: true });
    m.envMap = carEnv;
    surfMats.set(k, m);
  }
  return surfMats.get(k);
}
// a real car's textured part (badges, lamps, grilles, wheels, liveries): physically based like the glossy surfaces,
// reflecting the same environment, its own maps and colour kept (one material per source material, shared by every car)
const texMats = new WeakMap(), bodyMats = new WeakMap();
function texMat(src, body = false) {
  if (body && look) { // (the bodywork: lacquered whatever its file says of its roughness)
    if (!bodyMats.has(src)) { const m = carTexMaterial(look.U, { map: src.map, color: src.color, roughness: Math.max(0.2, src.roughness ?? 0.5), metalness: Math.min(0.3, src.metalness ?? 0), normalMap: src.normalMap, emissive: src.emissive, emissiveMap: src.emissiveMap, transparent: src.transparent || src.opacity < 0.98, opacity: src.opacity, alphaTest: src.alphaTest, side: src.side }, null, true); m.envMap = carEnv; bodyMats.set(src, m); paints.add(m); }
    return bodyMats.get(src);
  }
  if (!texMats.has(src)) {
    const glassy = src.transparent || src.opacity < 0.98;
    const m = look ? carTexMaterial(look.U, { map: src.map, color: src.color, roughness: Math.max(0.12, src.roughness ?? 0.5), metalness: src.metalness ?? 0,
      roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, normalMap: src.normalMap, emissive: src.emissive, emissiveMap: src.emissiveMap,
      transparent: glassy, opacity: src.opacity, alphaTest: src.alphaTest, side: src.side }) : src;
    m.envMap = carEnv;
    texMats.set(src, m);
    surfMats.set('tex' + surfMats.size, m); // (so the environment updates reach it)
  }
  return texMats.get(src);
}
function carPaint(color) {
  const m = look ? carPaintMaterial(look.U, color) : new THREE.MeshStandardMaterial({ color });
  m.envMap = carEnv;
  paints.add(m);
  return m;
}
// drawn again when the sky has changed, when you have gone 25 m, or when other lights are near you; at most every 2.5 s
let envAt = -1e9, envSig = '', pmrem = null, envRt = null, making = null;
const envPos = new THREE.Vector3(1e9, 0, 0);
export function updateCarEnv(renderer, U, now) {
  if (!U || now - envAt < 2.5) return;
  const zen = U.uSkyZ.value, hor = U.uSkyH.value, night = U.uNight.value, cam = U.uCam.value;
  const sig = [zen.r, zen.g, zen.b, hor.r, hor.g, hor.b, night].map((v) => v.toFixed(2)).join() + (night > 0.3 ? U.uNeonN?.value : '');
  if (sig === envSig && carEnv && envPos.distanceToSquared(cam) < 625) return;
  if (!pmrem) { // (the shaders for it are made in the background: waiting for them stopped the first picture of Earth for 0.8 s)
    const had = new Set(renderer.info.programs);
    pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    beginPano(renderer, U, lean());
    making = renderer.info.programs.filter((p) => !had.has(p));
  }
  if (making) { if (!making.every((p) => p.isReady())) return; making = null; }
  envAt = now; envSig = sig; envPos.copy(cam);
  envRt = pmrem.fromEquirectangular(drawPano(renderer, U, lean()), envRt); // (into the same target each time: no material has to be told)
  if (carEnv === envRt.texture) return;
  carEnv = envRt.texture;
  for (const m of surfMats.values()) m.envMap = carEnv;
  for (const m of paints) m.envMap = carEnv;
}

// WHO IS DRIVING. The people of public/cars/drivers.webp, in its order (two to a row): the ones you can play, then the
// crowd's. rig.setDriver(id) puts one at the wheel (one who isn't there: Kuro), rig.setDriver(null) empties the seat.
// Traffic is driven by the grown-ups among them (from tbb on), never by someone you might be playing with.
const DRIVERS = ['emo', 'rachael', 'remi', 'toma', 'sena', 'ao', 'clara', 'm9', 'akane', 'himari', 'nemesia', 'tsunoko', 'jiangshi', 'tbb', 'actor5', 'actor3', 'yesterday', 'blue', 'shamu', 'distil', 'kalgang', 'haku'], PASSERBY = 13;
let sheet = null, sitGeo = null;
function driverSheet() {
  sheet ||= new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}cars/drivers.webp`, (t) => setDriverSheet(t), undefined, () => {});
  sheet.flipY = false; sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = false; sheet.minFilter = THREE.LinearFilter;
}

function kitInstance(T, spec, hq = null) {
  const root = new THREE.Group();
  const body = new THREE.Group(), inner = new THREE.Group();
  body.position.y = 0.55; inner.position.y = -0.55; // the body pitches and rolls about a point near the axles
  body.add(inner); root.add(body);
  const add = (geo, mat, parent, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
  const rig = { body, wheels: [], rotors: [], lights: {}, paint: null, anchors: T.anchors, seat: T.seat, spin: 0, synth: T.synth || null };
  if (hq) { add(hq.geo, hq.mat, inner); rig.paint = toon({ color: spec.color }, 'veh-paint'); } // (paint colour: kept for callers, the body has its own)
  else {
    if (T.base) add(T.base, sharedBase(), inner);
    const glossy = Object.keys(T.surf || {}).length > 0; // a detailed car: physically based paint and surfaces
    if (T.paint) { rig.paint = glossy ? carPaint(spec.color) : toon({ color: spec.color }, 'veh-paint'); add(T.paint, rig.paint, inner); }
    for (const [k, g] of Object.entries(T.surf || {})) {
      if (k !== 'glass' || !look || !T.cab) { add(g, surfMat(k), inner, k !== 'glass'); continue; }
      driverSheet();
      const m = carGlassMaterial(look.U, T.cab), who = (f) => (f == null ? -1 : Math.max(0, DRIVERS.indexOf(f)));
      m.cab.uDrv.value = PASSERBY + Math.floor(Math.random() * (DRIVERS.length - PASSERBY));
      rig.setDriver = (f) => { m.cab.uDrv.value = who(f); };
      if (T.open) { // (no roof to look in under: whoever drives also sits there in the open)
        const at = T.cab.seat, s = T.cab.scale, d = new THREE.Mesh(sitGeo ||= new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), carDriverMaterial(look.U, m.cab));
        d.position.copy(at); d.scale.setScalar(s); d.name = 'driver'; inner.add(d); rig.sitter = d;
      }
      add(g, m, inner, false);
    }
    for (const P of T.tex || []) {
      if (!T.cab?.panes || !look) { add(P.geo, texMat(P.mat, T.wheels.length >= 3), inner); continue; }
      driverSheet();
      T.bus ||= carTexMaterial(look.U, { map: P.mat.map, color: P.mat.color, roughness: 0.4, metalness: 0, side: P.mat.side }, T.cab); // (one for every bus)
      T.bus.cab.uDrv.value = 14; paints.add(T.bus); T.bus.envMap = carEnv;
      add(P.geo, T.bus, inner);
    }
  }
  for (const [k, g] of Object.entries(T.lights)) {
    const mat = toon({ side: THREE.DoubleSide, emissive: new THREE.Color(...(LIGHT_EMIT[k] || [1, 1, 1])), emissiveIntensity: 0, ...(T.synth?.has(k) ? { color: k === 'brake' ? 0x4a0808 : 0x1c1c1e } : {}) }, 'veh-light');
    rig.lights[k] = /^(head|brake)$/.test(k) && look ? carLampMaterial(mat, T.anchors[k], T.size.y > 2.4) : mat;
    add(g, mat, inner, false);
  }
  T.wheels.forEach((w, i) => {
    const n = new THREE.Group();
    n.position.copy(w.pos);
    n.rotation.order = 'YXZ';
    if (hq?.wheels[i]) add(hq.wheels[i], hq.mat, n);
    else if (w.parts) for (const P of w.parts) add(P.geo, P.mat ? texMat(P.mat) : P.kind.startsWith('S_') ? surfMat(P.kind.slice(2)) : P.kind === 'paint' ? rig.paint || sharedBase() : sharedBase(), n);
    else add(w.geo, sharedBase(), n);
    root.add(n);
    // the parts that don't turn with the wheel (calipers, forks, guards): steered with it, not spun (see trueWheel)
    let hold = null;
    if (w.still && !hq?.wheels[i]) {
      hold = new THREE.Group();
      hold.position.copy(w.pos);
      for (const P of w.still) add(P.geo, P.mat ? texMat(P.mat) : P.kind.startsWith('S_') ? surfMat(P.kind.slice(2)) : P.kind === 'paint' ? rig.paint || sharedBase() : sharedBase(), hold);
      root.add(hold);
    }
    rig.wheels.push({ node: n, hold, front: w.front, R: w.R });
  });
  for (const r of T.rotors) {
    const n = new THREE.Group();
    n.position.copy(r.pos);
    add(r.geo, sharedBase(), n, false);
    root.add(n);
    rig.rotors.push({ node: n, axis: r.axis });
  }
  if (spec.roof && !hq) roofKit(T, spec.roof, inner, rig, add);
  root.userData.size = T.size.clone();
  root.userData.rig = rig;
  if (!hq && T.tex?.length) farLod(T, root, rig, inner);
  return root;
}

// ---------------------------------------------------------------- the far car
// A real car is ~40 meshes (one per material: badges, lamps, grilles, each wheel's tyre and rim …), so a street of
// them is a thousand draw calls. Past a few tens of metres none of that reads: it becomes one mesh in vertex colours
// (each textured part in its texture's average colour), wheels baked in, with only its paint (the car's own colour)
// and its lamps (which light up at night) still apart. rig.lod(far) switches.
const avgCols = new WeakMap();
function avgColor(mat) {
  if (avgCols.has(mat)) return avgCols.get(mat);
  const c = mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1), img = mat.map?.image;
  if (img) try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 4;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 4, 4);
    const d = x.getImageData(0, 0, 4, 4).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < 64; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    c.multiply(new THREE.Color().setRGB(r / 4080, g / 4080, b / 4080, THREE.SRGBColorSpace));
  } catch { /* (an unreadable image: the material's own colour) */ }
  avgCols.set(mat, c);
  return c;
}
// a car's shape, or one part of it, for the distance: a tenth of it or so, nowhere more than 3 cm out, its colours in place.
// (Cutting it by whole seams only had stopped at 49,000 triangles for some cars, in a street where they are 30 pixels long)
// Cut in a worker (farCar.js): until it is there the full shape stands in, and `got` hears of the new one
const plain = new WeakMap(), asked = new Map();
let cutter = null, askId = 0;
function plainCar(geo, got) {
  const has = plain.get(geo);
  if (has?.geo) return has.geo;
  if (geo.attributes.position.count < 900) return geo;
  if (has) { has.got.push(got); return geo; }
  const job = { geo: null, got: [got] }, id = ++askId, attributes = {};
  plain.set(geo, job);
  for (const [k, a] of Object.entries(geo.attributes)) {
    if (!a.array && !a.data?.array) { job.geo = geo; return geo; } // (let go of already: as it is)
    const b = a.isInterleavedBufferAttribute ? a.clone() : a;
    attributes[k] = { array: b.array, size: b.itemSize, normalized: b.normalized }; // (sent as a copy)
  }
  if (!cutter) {
    cutter = new Worker(new URL('./farCar.js', import.meta.url), { type: 'module' });
    cutter.onmessage = ({ data: { id: k, out } }) => {
      const [J, g] = asked.get(k); asked.delete(k);
      J.geo = g;
      if (out) {
        J.geo = new THREE.BufferGeometry();
        for (const [n, a] of Object.entries(out.attributes)) J.geo.setAttribute(n, new THREE.BufferAttribute(a.array, a.size, a.normalized));
        J.geo.setIndex(new THREE.BufferAttribute(out.index, 1));
        J.geo.computeBoundingSphere();
      }
      for (const f of J.got) f(J.geo);
      J.got.length = 0;
    };
  }
  asked.set(id, [job, geo]);
  cutter.postMessage({ id, attributes, index: geo.index?.array || null });
  return geo;
}
const SHADE_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shades = new WeakMap();
function shadeOn(r, s, c, sc, geo) { geo.drawRange.count = Infinity; }
function shadeOff(r, s, c, sc, geo) { geo.drawRange.count = -1; }
// (the same shape, with a draw range of its own that is empty but in the shadow pass)
function shadeOf(geo) {
  let g = shades.get(geo);
  if (!g) {
    shades.set(geo, (g = new THREE.BufferGeometry()));
    g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index);
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    g.boundingSphere = geo.boundingSphere; g.drawRange.count = -1;
  }
  return g;
}
function farLod(T, root, rig, inner) {
  const lamps = new Set(Object.values(rig.lights)), detail = [];
  root.updateMatrixWorld(true);
  if (!T.far) {
    const geos = [], m = new THREE.Matrix4(), toInner = inner.matrixWorld.clone().invert();
    root.traverse((o) => {
      if (!o.isMesh || o.material === rig.paint || o === rig.sitter) return;
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = src.attributes.position.count;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.attributes.position.clone());
      g.setAttribute('normal', src.attributes.normal ? src.attributes.normal.clone() : new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const col = new Float32Array(n * 3), mc = o.material.vertexColors ? (o.material.color || new THREE.Color(1, 1, 1)) : avgColor(o.material), vc = o.material.vertexColors && src.attributes.color;
      const pane = o.material.name === 'veh-glass2';
      // (its lamps as they are by day, unlit: they are drawn themselves only while they shine)
      const glow = lamps.has(o.material) && o.material.emissive ? o.material.emissive.clone().multiplyScalar(o.material === rig.lights.head && !T.synth?.has('head') ? 0.3 : 0) : null;
      for (let i = 0; i < n; i++) {
        if (pane) { col.set(FAR_GLASS, i * 3); continue; }
        col[i * 3] = mc.r * (vc ? vc.getX(i) : 1); col[i * 3 + 1] = mc.g * (vc ? vc.getY(i) : 1); col[i * 3 + 2] = mc.b * (vc ? vc.getZ(i) : 1);
        if (glow) { col[i * 3] = Math.min(1, col[i * 3] + glow.r); col[i * 3 + 1] = Math.min(1, col[i * 3 + 1] + glow.g); col[i * 3 + 2] = Math.min(1, col[i * 3 + 2] + glow.b); }
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.applyMatrix4(m.multiplyMatrices(toInner, o.matrixWorld)); // (into the body's frame: it pitches and rolls with it)
      geos.push(g);
    });
    T.far = geos.length ? mergeGeometries(geos) : null;
    if (T.far) T.far.computeBoundingSphere();
  }
  const stay = []; // (what stays its own mesh far off: the paint and the lamps, in their plain shapes)
  root.traverse((o) => { if (!o.isMesh) return; if (!lamps.has(o.material) && o.material !== rig.paint) detail.push(o); else if (o !== rig.sitter) stay.push([o, o.geometry]); });
  if (!T.far) return;
  // (and the wheels' own nodes, once all they carry is hidden: a dozen a car the renderer still walked through)
  const nodes = rig.wheels.flatMap((w) => [w.node, w.hold]).concat(rig.rotors.map((r) => r.node)).filter((n) => n && n.children.length && n.children.every((o) => detail.includes(o)));
  const far = new THREE.Mesh(T.far, surfMat('far'));
  let shade = null;
  const full = T.far;
  far.geometry = plainCar(full, (g) => {
    far.geometry = g; if (shade) shade.geometry = shadeOf(g);
    // (the full one has done its work: three megabytes a car, and as much on the card)
    if (g !== full && T.far === full) { T.far = g; plain.set(g, { geo: g }); queueMicrotask(() => full.dispose()); }
  });
  far.castShadow = true; far.receiveShadow = true; far.visible = false;
  inner.add(far);
  // Near by, its shadow is cast by that same plain shape and the paint: two draws, not one for every badge, lamp and
  // rim (they were half of all the shadow draws in a street). Only the shadow pass draws it (npcVrm.js shadowProxy)
  shade = new THREE.Mesh(shadeOf(far.geometry), SHADE_MAT);
  shade.name = 'car-shade'; shade.castShadow = true; shade.onBeforeShadow = shadeOn; shade.onAfterShadow = shadeOff;
  for (const o of detail) o.castShadow = false;
  inner.add(shade);
  rig.isFar = false;
  const bulbs = stay.map((s) => s[0]).filter((o) => lamps.has(o.material));
  for (const o of bulbs) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = o.material.polygonOffsetUnits = -2; } // (over the far shape's own)
  // (after the lamps are set: far off only those that shine are drawn)
  rig.shine = () => { for (const o of bulbs) o.visible = !rig.isFar || o.material.emissiveIntensity > 0.31; };
  // (on a phone the full shapes' numbers go once the chip has them, all that is asked of them being known by now: 5 MB a kind of car)
  if (lean()) {
    roofSpot(T);
    for (const s of stay) plainCar(s[1], () => {});
    for (const o of [...detail, ...stay.map((s) => s[0])]) if (o.geometry !== full) gpuOnly(o.geometry);
  }
  rig.lod = (on) => {
    if (on === rig.isFar) return;
    rig.isFar = on; far.visible = on; shade.visible = !on;
    for (const s of stay) s[0].geometry = on ? plainCar(s[1], (g) => { if (rig.isFar) s[0].geometry = g; }) : s[1];
    for (const o of detail) o.visible = !on;
    for (const n of nodes) n.visible = !on;
  };
}

// where the roof is: the middle of the body's highest skin (a real car has no anchor for it)
function roofSpot(T) {
  if (T.roofAt) return T.roofAt;
  let top = -Infinity; const v = new THREE.Vector3(), pts = [];
  for (const g of [T.paint, ...Object.values(T.surf || {}), ...(T.tex || []).map((P) => P.geo), T.base].filter(Boolean)) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > top - 0.06) { if (v.y > top) top = v.y; pts.push(v.y, v.z, v.x); } }
  }
  let z = 0, n = 0, w = 0;
  for (let i = 0; i < pts.length; i += 3) if (pts[i] > top - 0.04) { z += pts[i + 1]; w = Math.max(w, Math.abs(pts[i + 2])); n++; }
  return (T.roofAt = { y: top, z: n ? z / n : 0, w: Math.max(0.35, w) });
}
// a police light bar (red and blue lenses on a black base: the beacons police.js and street life flash), a New York
// cab's lit roof sign, or a Tokyo taxi's andon lamp
const roofGeo = new Map();
function roofKit(T, kind, parent, rig, add) {
  const R = roofSpot(T), box = (w, h, d, x, y, z) => { const k = `${w},${h},${d}`; if (!roofGeo.has(k)) roofGeo.set(k, new THREE.BoxGeometry(w, h, d)); const g = roofGeo.get(k).clone(); g.translate(x, y, z); return g; };
  const lamp = (k) => (rig.lights[k] ||= toon({ emissive: new THREE.Color(...(LIGHT_EMIT[k] || [1, 1, 1])), emissiveIntensity: 0 }, 'veh-light'));
  const y = R.y - 0.01, z = R.z;
  if (kind === 'bar') {
    const W = Math.min(1.25, R.w * 2 + 0.3);
    add(box(W, 0.06, 0.3, 0, y + 0.03, z), surfMat('trim'), parent);
    add(box(W * 0.47, 0.09, 0.26, -W * 0.255, y + 0.1, z), lamp('beaconR'), parent, false);
    add(box(W * 0.47, 0.09, 0.26, W * 0.255, y + 0.1, z), lamp('beaconB'), parent, false);
    add(box(0.12, 0.1, 0.27, 0, y + 0.1, z), surfMat('chrome'), parent);
  } else if (kind === 'nyc') {
    add(box(0.9, 0.05, 0.22, 0, y + 0.025, z), surfMat('trim'), parent);
    add(box(0.82, 0.24, 0.12, 0, y + 0.17, z), lamp('sign'), parent, false);
  } else if (kind === 'andon') { // the shell-shaped roof lamp of a Tokyo cab
    const g = new THREE.CylinderGeometry(0.16, 0.2, 0.17, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.scale(1, 1.15, 0.9); g.translate(0, y + 0.0, z);
    add(g, lamp('sign'), parent, false);
    add(box(0.46, 0.03, 0.16, 0, y + 0.015, z), surfMat('trim'), parent);
  }
}

// THE REAL CARS (scripts/build-cars.mjs → public/cars/<key>.glb): the same kit layout, one file each, loaded when
// first needed; a spec's `real` (or one of `reals`, picked per car) names it. If it fails, the hand-built kit stands in.
const realCache = new Map();
function loadReal(key) {
  if (!realCache.has(key)) realCache.set(key, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}cars/${key}.glb`).then(fitted).then((g) => convertKit(g.scene)[key]));
  return realCache.get(key);
}

// → a fresh Object3D for `name`; resolves with the real model when it has loaded, else the stand-in
// (variant: which of a spec's `reals` to use; random if not given. m.userData.real says which it was, so that a car that is
// built again, as when you get in one from the traffic, is the same car again)
// … and the one of a kind that is yours, always the same
export const ownModel = (type) => VEHICLE_SPECS[type]?.reals?.[0] || VEHICLE_SPECS[type]?.real || null;
export const REAL_CARS = ['r34', 'p930', 'prius', 'challenger', 'crownvic', 'crown', 'cast', 'hiace', 'erga', 'elf', 'vino', 'h2', 'harley', 'ae86', 'rx7', 'mx5', 'nsx', 'cedric', 'rav4', 'crv', 'gclass', 'f150', 'tx4', 'camry', 'civic', 'model3', 'mini', 'lc200', 's14', 'fc', 'ambo', 'vellfire', 'wrx', 'jambo'];
// (made: what the street does with each before it is handed out: its shaders, off to the side. The first bus stood the
// whole picture still for a quarter of a second)
let made = null;
export function whenMade(f) { made = f; }
export function vehicleModel(name, variant = null) {
  const m = model(name, variant);
  return made ? m.then((o) => made(o).then(() => o)) : m;
}
function model(name, variant) {
  const spec = VEHICLE_SPECS[name] || VEHICLE_SPECS.sedan;
  const reals = spec.reals || (spec.real ? [spec.real] : null);
  if (reals) {
    const key = variant && reals.includes(variant) ? variant : reals[Math.floor(Math.random() * reals.length)];
    return loadReal(key).then((T) => { if (!T) throw new Error('empty'); const m = kitInstance(T, { ...spec, color: spec.paints ? spec.paints[variant ? 0 : Math.floor(Math.random() * spec.paints.length)] : spec.realColor ?? T.paintCol ?? spec.color }); m.userData.real = key; return m; })
      .catch((e) => { console.warn(`real car ${key}: ${e?.message || e}, using the kit`); return kitModel(name, spec); });
  }
  return kitModel(name, spec);
}
// the surfaces of what is modelled here (vehicleParts.js): a paint of its own colour, shared trim, or a lamp
const madeMats = (s, color) => (s === 'paint' ? Object.assign(carPaint(color), look ? {} : { roughness: 0.35, metalness: 0.2 }) : LIGHT_EMIT[s] ? toon({ emissive: new THREE.Color(...LIGHT_EMIT[s]), emissiveIntensity: 0 }, 'veh-light') : surfMat(s));
function kitModel(name, spec) {
  if (spec.make) return Promise.resolve(spec.make(spec, madeMats));
  if (spec.kit) {
    return loadKit().then((K) => (K[spec.kit] ? hqBody(spec.kit, K[spec.kit]).then((hq) => kitInstance(K[spec.kit], spec, hq)) : Promise.reject(new Error('not in kit'))))
      .catch((e) => { console.warn(`vehicle kit: ${name} unavailable (${e?.message || e}), using the older model`); return tripoModel(name, spec); });
  }
  return tripoModel(name, spec);
}

// A vehicle as one plain shape for the many that stand in the street (streetKit.js): what a car is from afar, its paint in
// white (aBase 0, tinted one by one) and all else in its colours (aBase 1); its front at +z, as the kit's pieces have it
export async function plainShape(name) {
  const root = await vehicleModel(name), rig = root.userData.rig, geos = [], turn = new THREE.Matrix4().makeRotationY(Math.PI), M = new THREE.Matrix4(), far = [], jobs = [];
  root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh) far.push(o); });
  const one = far.find((o) => o.material.name === 'veh-far'), take = one ? far.filter((o) => o === one || o.material === rig.paint) : far;
  for (const o of take) jobs.push((one ? new Promise((ok) => { const g = plainCar(o.geometry, ok), J = plain.get(o.geometry); if (!J || J.geo) ok(g); }) : Promise.resolve(o.geometry)).then((src) => {
    const P = src.attributes, n = P.position.count, g = new THREE.BufferGeometry(), painted = o.material === rig.paint, m = o.material.color || new THREE.Color(1, 1, 1), I = src.index;
    const at = (a, f = (v) => v) => { const A = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) A[i * 3 + k] = f(a ? a.getComponent(i, k) : 1, k); return new THREE.BufferAttribute(A, 3); };
    g.setAttribute('position', at(P.position)); g.setAttribute('normal', at(P.normal)); g.setAttribute('color', painted ? at(null) : at(P.color, (v, k) => v * [m.r, m.g, m.b][k]));
    g.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(n).fill(painted ? 0 : 1), 1));
    g.setIndex(I ? Array.from(I.array) : Array.from({ length: n }, (_, i) => i));
    geos.push(g.applyMatrix4(M.multiplyMatrices(turn, o.matrixWorld)));
  }));
  await Promise.all(jobs); return mergeGeometries(geos);
}

function tripoModel(name, spec) {
  if (!cache.has(name) && spec.build) cache.set(name, Promise.resolve(spec.build(spec)));
  if (!cache.has(name)) {
    cache.set(name, gltfLoader().loadAsync(`${import.meta.env.BASE_URL}vehicles/${name}.glb`).then(fitted)
      .then((g) => normalise(g.scene, spec))
      .catch((e) => { console.warn(`vehicle ${name} missing, using stand-in`, e?.message || e); return proxy(spec); }));
  }
  return cache.get(name).then((m) => m.clone(true));
}
