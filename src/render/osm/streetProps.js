import * as THREE from 'three';
import { gpuOnly, lean } from '../lean.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propMaterial, lineMaterial, glowMaterial, foliageMaterial, ivyMaterial } from './osmShaders.js';
import { streetHq, streetKit, loadStreetKit } from './streetKit.js';
import { vegKit, loadVeg, climate, speciesFor, wildDensity } from './vegetation.js';
import { foliageAtlas } from '../veg/atlas.js';
import { PAINTS, machineShape, sheetOpts } from '../vend/machine.js';

// STREET FURNITURE AND SHOP SIGNS for one OSM tile: rounded anime trees, street lamps, utility poles with
// overhead wires (Asia and the Americas), and a sign over every real shop with its real name from OSM.
// Props are instanced (one draw call per kind per tile); signs share one canvas atlas per tile.

const colorGeo = (g, c) => {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  const l = c.map((v) => Math.pow(v, 2.2)); // display colour → linear
  for (let i = 0; i < n; i++) a.set(l, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
// round, soft toon foliage: normals point out from the crown's centre so the shading reads as one blob
function crown(r, at, centre, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  g.translate(at[0], at[1], at[2]);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i) - centre[0], p.getY(i) - centre[1], p.getZ(i) - centre[2]).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function protos() {
  const trunkC = [0.42, 0.3, 0.22];
  // broadleaf: trunk + four blobs; the crown is a separate mesh so it can be tinted per tree
  const trunk = colorGeo(new THREE.CylinderGeometry(0.11, 0.19, 3.0, 6).translate(0, 1.5, 0), trunkC);
  const ctr = [0, 4.1, 0];
  const leaves = mergeGeometries([
    crown(1.7, [0, 4.2, 0], ctr, 2), crown(1.25, [1.1, 3.6, 0.3], ctr, 2), crown(1.2, [-0.9, 3.7, -0.6], ctr, 2), crown(1.1, [0.2, 5.1, -0.2], ctr, 2), crown(0.9, [-0.4, 4.6, 0.9], ctr, 1),
  ].map((g) => colorGeo(g.index ? g.toNonIndexed() : g, [1, 1, 1]))); // (icosahedra are non-indexed already)
  const conifer = mergeGeometries([
    colorGeo(new THREE.ConeGeometry(1.7, 3.2, 8).translate(0, 3.0, 0).toNonIndexed(), [1, 1, 1]),
    colorGeo(new THREE.ConeGeometry(1.3, 2.8, 8).translate(0, 4.6, 0).toNonIndexed(), [1, 1, 1]),
    colorGeo(new THREE.ConeGeometry(0.85, 2.2, 8).translate(0, 6.0, 0).toNonIndexed(), [1, 1, 1]),
  ]);
  // street lamp: pole, arm reaching over the road (+z), head
  const metal = [0.32, 0.34, 0.37];
  const lamp = mergeGeometries([
    colorGeo(new THREE.CylinderGeometry(0.07, 0.1, 7.2, 6).translate(0, 3.6, 0).toNonIndexed(), metal),
    colorGeo(new THREE.BoxGeometry(0.08, 0.08, 1.7).translate(0, 7.1, 0.8).toNonIndexed(), metal),
    colorGeo(new THREE.BoxGeometry(0.3, 0.14, 0.6).translate(0, 7.0, 1.55).toNonIndexed(), metal),
  ]);
  const lampHead = new THREE.BoxGeometry(0.26, 0.04, 0.52).translate(0, 6.92, 1.55);
  // utility pole: concrete column, two cross-arms, a transformer can, a small lamp arm
  const conc = [0.6, 0.6, 0.58], dark = [0.26, 0.27, 0.29];
  const pole = mergeGeometries([
    colorGeo(new THREE.CylinderGeometry(0.13, 0.18, 10.5, 8).translate(0, 5.25, 0).toNonIndexed(), conc),
    colorGeo(new THREE.BoxGeometry(1.8, 0.1, 0.1).translate(0, 9.6, 0).toNonIndexed(), dark),
    colorGeo(new THREE.BoxGeometry(1.4, 0.08, 0.08).translate(0, 8.9, 0).toNonIndexed(), dark),
    colorGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 8).translate(0.32, 8.2, 0).toNonIndexed(), [0.5, 0.52, 0.55]),
    colorGeo(new THREE.BoxGeometry(0.06, 0.06, 1.0).translate(0, 6.0, 0.5).toNonIndexed(), dark),
    colorGeo(new THREE.BoxGeometry(0.2, 0.1, 0.34).translate(0, 5.95, 1.0).toNonIndexed(), dark),
  ]);
  // shrub: a low clump of three blobs (park planting, planters along the kerb)
  const bctr = [0, 0.5, 0];
  const shrub = mergeGeometries([
    crown(0.75, [0, 0.6, 0], bctr, 1), crown(0.55, [0.55, 0.42, 0.2], bctr, 1), crown(0.5, [-0.5, 0.4, -0.25], bctr, 1),
  ].map((g) => colorGeo(g.index ? g.toNonIndexed() : g, [1, 1, 1]))); // (icosahedra are non-indexed already)
  // drink vending machine (front +z): a body tinted per machine, then a lit display of bottles and a coin panel
  const vendBody = mergeGeometries([
    colorGeo(new THREE.BoxGeometry(1.0, 1.82, 0.72).translate(0, 0.91, 0).toNonIndexed(), [0.95, 0.95, 0.95]),
    colorGeo(new THREE.BoxGeometry(1.04, 0.08, 0.76).translate(0, 1.86, 0).toNonIndexed(), [0.85, 0.85, 0.85]),
  ]);
  const ACC = [[1, 0.3, 0.45], [0.15, 0.7, 0.95], [1, 0.82, 0.2], [0.98, 0.5, 0.15], [0.45, 0.85, 0.4], [0.9, 0.9, 0.92], [0.6, 0.4, 0.95]];
  const vf = [colorGeo(new THREE.BoxGeometry(0.86, 0.95, 0.02).translate(0, 1.27, 0.365).toNonIndexed(), [0.86, 0.93, 0.98])];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    vf.push(colorGeo(new THREE.BoxGeometry(0.1, 0.2, 0.03).translate(-0.33 + c * 0.132, 0.94 + r * 0.31, 0.38).toNonIndexed(), ACC[(r * 5 + c * 3) % ACC.length]));
    vf.push(colorGeo(new THREE.BoxGeometry(0.08, 0.03, 0.03).translate(-0.33 + c * 0.132, 0.8 + r * 0.31, 0.38).toNonIndexed(), [0.2, 0.2, 0.22])); // its button
  }
  vf.push(colorGeo(new THREE.BoxGeometry(0.7, 0.18, 0.04).translate(-0.05, 0.3, 0.37).toNonIndexed(), [0.15, 0.15, 0.17])); // the pickup slot
  vf.push(colorGeo(new THREE.BoxGeometry(0.16, 0.3, 0.03).translate(0.33, 0.6, 0.37).toNonIndexed(), [0.3, 0.32, 0.36]));  // coins and card reader
  const vendFront = mergeGeometries(vf);
  // bicycle (along +z): two tyres, a diamond frame, saddle and bars; the frame is tinted per bike
  const tyre = (z) => colorGeo(new THREE.TorusGeometry(0.33, 0.035, 5, 14).rotateY(Math.PI / 2).translate(0, 0.35, z).toNonIndexed(), [0.16, 0.16, 0.18]);
  const tube = (a, b, r = 0.025) => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return colorGeo(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).toNonIndexed(), [0.95, 0.95, 0.95]);
  };
  const bike = mergeGeometries([
    tyre(-0.52), tyre(0.52),
    tube([0, 0.35, -0.52], [0, 0.42, 0]), tube([0, 0.42, 0], [0, 0.8, -0.1]), tube([0, 0.35, -0.52], [0, 0.8, -0.1]),
    tube([0, 0.42, 0], [0, 0.85, 0.38]), tube([0, 0.8, -0.1], [0, 0.85, 0.38]), tube([0, 0.35, 0.52], [0, 0.95, 0.4]),
    colorGeo(new THREE.BoxGeometry(0.1, 0.05, 0.24).translate(0, 0.86, -0.14).toNonIndexed(), [0.15, 0.15, 0.16]),
    colorGeo(new THREE.BoxGeometry(0.5, 0.03, 0.03).translate(0, 0.98, 0.4).toNonIndexed(), [0.2, 0.2, 0.22]),
    colorGeo(new THREE.BoxGeometry(0.3, 0.18, 0.24).translate(0, 0.8, 0.58).toNonIndexed(), [0.3, 0.3, 0.32]), // a front basket (mamachari)
  ]);
  return { trunk, leaves, conifer, lamp, lampHead, pole, shrub, vendBody, vendFront, bike };
}
// item types (the worker's items list) → the street kit's asset; tiles built before the kit has loaded use the simple
// procedural props below (types 0-6 only)
const CELL = 400; // m: the cells props are grouped in (see buildKit)
export const PROP_FAR = 520; // m: cells farther than this from the camera aren't drawn
const ITEM = ['tree', 'conifer', 'lamp', 'pole', 'shrub', 'vending', 'bicycle', 'scooter', 'cone', 'barrier', 'aboard', 'planter',
  'hydrant', 'trash', 'signal_R', 'signal_L', 'watertower', 'tank', 'bollard',
  // the shopfront layer and the street furniture against walls and kerbs (osmWorker.js shopfronts)
  'awning', 'awning_stripe', 'noren', 'stools', 'menu_case', 'sign_stand', 'lantern', 'plants', 'crates',
  'util_box', 'bins', 'bike_rack', 'signpost', 'planter_long', 'ac_ground', 'valance',
  'roof_ac', // (rooftop AC plant, osmWorker.js)
  // the dressing pass: second variants (so neighbours differ) and more street furniture (osmWorker.js shopfronts)
  'vending_b', 'bicycle_b', 'post_box', 'guardrail', 'bench', 'nobori', 'nobori_b', 'garbage_net', 'plant_tall',
  'styro_garden', 'delineator', 'fire_buckets', 'ashtray',
  // the park and wood plants (osmWorker.js greenery): their species come from vegetation.js; without it the kit's
  // tree, conifer and shrub
  'tree_park', 'tree_wood', 'conifer_wood', 'shrub_park'];
const PLAIN = { 49: 0, 50: 0, 51: 1, 52: 4 };
const HABITAT = { 0: 'street', 1: 'conifer', 4: 'planter', 49: 'park', 50: 'wood', 51: 'conifer', 52: 'shrub' };
const POTS = { 11: 'pot_box', 26: 'pot_door', 32: 'pot_long', 44: 'pot_tall', 45: 'pot_styro' }; // the kit's planters and pots → the leaves in them (vegetation.js)
const VEG_CELL = 200; // m: the vegetation's own cells (finer than CELL: the near models are drawn only close by)
const ROOFTOP = (type) => type === 16 || type === 17 || type === 35; // water towers, tanks and AC plant stand on a roof
const SCOOT = [[0.95, 0.93, 0.88], [0.55, 0.78, 0.82], [0.95, 0.55, 0.6], [0.98, 0.8, 0.35], [0.25, 0.27, 0.3], [0.7, 0.85, 0.55]];
const BAGS = [[0.16, 0.16, 0.18], [0.2, 0.2, 0.22], [0.85, 0.85, 0.82], [0.25, 0.4, 0.7]];
const SELLS = { vending: 'drinks', vending_b: 'drinksB' };
const VEND = [[0.92, 0.18, 0.2], [0.95, 0.95, 0.95], [0.12, 0.42, 0.86], [0.98, 0.64, 0.1], [0.1, 0.62, 0.45]];
// awnings (deep red, forest green, navy, mustard, burnt orange, teal, chocolate, charcoal), noren (indigo, red, cream,
// black, brown), stool seats, standing-sign frames and electrical cabinets
const AWN = [[0.74, 0.16, 0.14], [0.16, 0.4, 0.28], [0.14, 0.2, 0.38], [0.9, 0.68, 0.2], [0.9, 0.42, 0.16], [0.12, 0.5, 0.52], [0.38, 0.24, 0.18], [0.2, 0.21, 0.24]];
const NOREN = [[0.12, 0.17, 0.36], [0.76, 0.14, 0.14], [0.93, 0.9, 0.8], [0.12, 0.12, 0.13], [0.42, 0.26, 0.18]];
const VALANCE = [[0.86, 0.22, 0.14], [0.95, 0.48, 0.14], [0.12, 0.17, 0.36], [0.76, 0.14, 0.2], [0.93, 0.9, 0.8]];
const STOOL = [[0.86, 0.16, 0.14], [0.86, 0.16, 0.14], [0.95, 0.55, 0.15], [0.15, 0.55, 0.55]];
const FRAME = [[0.86, 0.16, 0.14], [0.15, 0.3, 0.6], [0.98, 0.75, 0.15], [0.12, 0.12, 0.14], [0.2, 0.55, 0.35]];
const CABINET = [[0.62, 0.68, 0.62], [0.82, 0.8, 0.72], [0.7, 0.72, 0.74], [0.5, 0.58, 0.55]];
// banner flags (red, indigo, yellow, white, green, orange), rubbish nets (blue, green, yellow)
const NOBORI = [[0.86, 0.16, 0.14], [0.14, 0.2, 0.42], [0.98, 0.78, 0.15], [0.95, 0.94, 0.9], [0.16, 0.52, 0.3], [0.95, 0.48, 0.12]];
const NET = [[0.2, 0.42, 0.78], [0.22, 0.55, 0.32], [0.9, 0.72, 0.15]];
const BIKE = [[0.9, 0.25, 0.3], [0.2, 0.5, 0.9], [0.95, 0.95, 0.92], [0.15, 0.15, 0.17], [0.95, 0.75, 0.2], [0.4, 0.8, 0.7]];

const SIGN_COLORS = {
  cafe: ['#2f6d5a', '#fff6e0'], restaurant: ['#b8322a', '#fff3d6'], fast_food: ['#e2582b', '#ffffff'], bar: ['#2a2f5c', '#ffd36b'],
  pub: ['#2c4a2e', '#f2d27a'], bakery: ['#f2d6a2', '#6a3b1c'], grocery: ['#3f8f3a', '#ffffff'], convenience: ['#ffffff', '#1d5fb8'],
  pharmacy: ['#1f9a6a', '#ffffff'], bank: ['#173c6b', '#ffffff'], clothing_store: ['#111111', '#ffffff'], hairdresser: ['#e7a1b5', '#3a1c2a'],
  lodging: ['#4a3a6b', '#f6e6b0'], ice_cream: ['#f7c6d9', '#a0305a'], beer: ['#d9a13a', '#2a1a08'], alcohol_shop: ['#6b1f2f', '#f6e3c0'],
  art_gallery: ['#f4f1ea', '#222222'], post: ['#d7262d', '#ffffff'], cinema: ['#141414', '#ffcf3a'], karaoke: ['#7b2cbf', '#fff27a'],
};
const PALETTE = [['#e2582b', '#ffffff'], ['#1d5fb8', '#ffffff'], ['#f4c542', '#2a1a08'], ['#2a9d8f', '#ffffff'], ['#f4f1ea', '#c0392b'], ['#264653', '#f4f1ea'], ['#d62839', '#ffffff']];
const PICTO = { alcohol_shop: '🍷', lodging: '🛏', grocery: '🛒', cafe: '☕', restaurant: '🍜', fast_food: '🍔', bar: '🍺', pub: '🍺', beer: '🍺', bakery: '🥐', ice_cream: '🍦', pharmacy: '✚', chemist: '✚', convenience: '24', supermarket: '🛒', clothes: '👕', shoes: '👟', hairdresser: '✂', beauty: '✂', books: '📚', bank: '¥', atm: '¥', florist: '🌸', mobile_phone: '📱', electronics: '📱', karaoke: '🎤', cinema: '🎬', hotel: '🛏', sushi: '🍣', jewelry: '💎', optician: '👓', gift: '🎁', toys: '🧸', music: '🎵' };
// signs glow by their own texture at night, so a white board blooms out and swallows its lettering: near-white
// backgrounds are painted as a warm grey (still the lightest thing on the street, but readable)
function tame(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum < 0.78) return hex;
  const k = 0.68 / lum, c = (v) => Math.round(Math.min(1, v * k) * 255);
  return `rgb(${c(r)},${c(g)},${c(b) * 0.96 | 0})`;
}
const PUB_PAINT = ['#1f3b2c', '#4a1a1f', '#17181c', '#1b2440'];
const AWNINGS = [['#c0392b', '#f4f1ea'], ['#2a6f4f', '#f4f1ea'], ['#1d3557', '#f1faee'], ['#e9a23b', '#fff8e7']];

const WIRE_SEG = 6; // a cable's straight pieces, one end to the other
export class StreetProps {
  constructor(U, ramp) {
    this.U = U;
    this.P = protos();
    this.mat = propMaterial(U, ramp, { vertexColors: true });
    // (the wires' own: one mesh, not many copies of a piece, is another shader, and nobody asked for it before the first
    // wires hung, seconds into the walk. `first`, never seen, has it made with all the others: patient.js)
    this.tubeMat = propMaterial(U, ramp, { vertexColors: true });
    const speck = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) speck.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3));
    this.first = new THREE.Mesh(speck, this.tubeMat); this.first.name = 'wire-first'; this.first.visible = false;
    this.headMat = propMaterial(U, ramp, { color: 0x9a968c, emissive: 0xffe2b0, emissiveIntensity: 0 }, 'osm-lamp');
    this.vendMat = propMaterial(U, ramp, { vertexColors: true, emissive: 0xd8ecff, emissiveIntensity: 0 }, 'osm-vend'); // the display lights up at night
    this.glowMat = glowMaterial(U, ramp);
    this.wireMat = lineMaterial(U, 0x2a2c30);
    loadStreetKit();
    loadVeg();
    this.signMat = null;
    this.ramp = ramp;
  }

  // the plants' and green walls' one material (src/render/veg)
  foliage() { return (this.foliageMat ||= foliageMaterial(this.U, this.ramp, foliageAtlas())); }
  ivy() { return (this.ivyMat ||= ivyMaterial(this.U, this.ramp, foliageAtlas())); }

  setNight(n) {
    // lamp heads glow (bloom picks them up); signs light up
    this.headMat.emissiveIntensity = 1.6 * n; // a lit lens, not a flare: bloom adds the halo
    this.vendMat.emissiveIntensity = 0.12 + 0.55 * n;
    this.glowMat.emissiveIntensity = 0.18 + 1.05 * n;
    this.night = n; if (this.vendPaint) this.vendPaint.emissiveIntensity = 0.16 + 0.8 * n;
  }

  // the vending machines' own (../vend/machine.js): bottles, labels and prices off one sheet, lit from inside. (solid: seen whole from close to, where you buy)
  get machineMat() { return (this.vendPaint ||= propMaterial(this.U, this.ramp, sheetOpts({ solid: true, emissiveIntensity: 0.16 + 0.8 * (this.night || 0) }), 'osm-vend')); }

  // items: [type, x, z, rotY, scale, seed] in tile metres; groundY(x, z) → height
  // env (optional): the tile's wild ground for the vegetation: { S, urban (osmWorker urbanMask), color(x, z) → rgb
  // of the satellite photo there or null, density (by quality) }
  // In steps (a generator: osmLayer.runProps)
  *build(rd, b, base, groundY, region, env = null) {
    if (rd?.items) { // the vegetation's own kinds back to the kit's plain ones (see PLAIN), unless vegetation.js has them
      const it = rd.items;
      if (!vegKit() || !streetKit()) for (let i = 0; i < it.length; i += 6) if (PLAIN[it[i]] != null) it[i] = PLAIN[it[i]];
    }
    if (streetKit()) return yield* this.buildKit(rd, b, base, groundY, region, env);
    const g = new THREE.Group();
    const items = rd?.items || [];
    const n = items.length / 6;
    const counts = new Array(ITEM.length).fill(0);
    for (let i = 0; i < n; i++) counts[items[i * 6]]++;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const mk = (geo, cnt, color) => { const m = new THREE.InstancedMesh(geo, this.mat, cnt); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; if (color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cnt * 3), 3); g.add(m); return m; };
    const trunks = counts[0] + counts[1] ? mk(this.P.trunk, counts[0] + counts[1]) : null;
    const leaves = counts[0] ? mk(this.P.leaves, counts[0], true) : null;
    const cones = counts[1] ? mk(this.P.conifer, counts[1], true) : null;
    const lamps = counts[2] ? mk(this.P.lamp, counts[2]) : null;
    const heads = counts[2] ? new THREE.InstancedMesh(this.P.lampHead, this.headMat, counts[2]) : null;
    if (heads) { heads.count = 0; heads.frustumCulled = false; g.add(heads); }
    const poles = counts[3] ? mk(this.P.pole, counts[3]) : null;
    const shrubs = counts[4] ? mk(this.P.shrub, counts[4], true) : null;
    const vends = counts[5] ? mk(this.P.vendBody, counts[5], true) : null;
    const vfront = counts[5] ? mk(this.P.vendFront, counts[5]) : null;
    if (vfront) vfront.material = this.vendMat;
    const bikes = counts[6] ? mk(this.P.bike, counts[6], true) : null;
    const leafC = new THREE.Color();
    const add = (m, ci) => { m.setMatrixAt(m.count, M); if (ci) m.setColorAt(m.count, leafC); m.count++; };
    for (let i = 0; i < n; i++) {
      const [type, x, z, rot, sc, seed] = items.slice(i * 6, i * 6 + 6);
      const y = groundY(x, z);
      Q.setFromAxisAngle(up, rot);
      Sv.setScalar(type < 2 || type === 4 ? sc : 1);
      M.compose(Pv.set(x, type >= 5 ? y + sc - 0.02 : y - 0.1, z), Q, Sv); // shopfront clutter: sc is the surface lift (pavement, path)
      if (type === 0) {
        add(trunks);
        // fresh greens, kept a little muted so the city's accents lead; some yellower, some deeper
        leafC.setHSL(0.22 + seed * 0.08, 0.34 + seed * 0.16, 0.24 + seed * 0.1);
        add(leaves, true);
      } else if (type === 1) {
        add(trunks);
        leafC.setHSL(0.36 + seed * 0.05, 0.45, 0.22 + seed * 0.06);
        add(cones, true);
      } else if (type === 2) { add(lamps); heads.setMatrixAt(heads.count++, M); }
      else if (type === 4) { leafC.setHSL(0.26 + seed * 0.08, 0.36 + seed * 0.16, 0.2 + seed * 0.08); add(shrubs, true); }
      else if (type === 5) { leafC.setRGB(...VEND[Math.floor(seed * VEND.length)].map((v) => v ** 2.2)); add(vends, true); add(vfront); }
      else if (type === 6) { leafC.setRGB(...BIKE[Math.floor(seed * BIKE.length)].map((v) => v ** 2.2)); add(bikes, true); }
      else if (type === 3) add(poles); // (the kit's other pieces have no simple stand-in)
    }
    for (const m of g.children) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    yield* this.wires(g, rd, groundY);
    return g;
  }

  // the same street furniture from the Blender kit: per type, an instanced mesh for each of base, tint and glow
  *buildKit(rd, b, base, groundY, region, env) {
    const K = streetKit();
    const g = new THREE.Group();
    let items = rd?.items || [];
    // the plants: each tree, conifer and shrub becomes a species for where it stands (vegetation.js), drawn apart
    // (buildVeg) with the wild plants of the open ground; nothing grows above the tree line
    const veg = [];
    if (vegKit()) {
      const ctx = climate(region.lat ?? 0, region.lon ?? 0), bloom = this.U ? this.U.uSeason.value.y : 0, keep = [];
      for (let i = 0; i < items.length; i += 6) {
        if (i % 3072 === 3066) yield;
        const hab = HABITAT[items[i]];
        if (hab) {
          const x = items[i + 1], z = items[i + 2], sp = speciesFor(ctx, groundY(x, z), hab, items[i + 5], bloom);
          if (sp) veg.push(sp, x, z, items[i + 3], Math.min(1.5, Math.max(0.6, items[i + 4])) * (hab === 'street' ? -1 : 1), items[i + 5]); // (below 0: it stands on the pavement)
          continue;
        }
        for (let q = 0; q < 6; q++) keep.push(items[i + q]);
        if (POTS[items[i]]) veg.push(POTS[items[i]], items[i + 1], items[i + 2], items[i + 3], items[i + 4], items[i + 5]); // (its scale is the pavement's lift)
      }
      items = keep;
      if (env) yield* this.wild(env, rd, groundY, ctx, bloom, veg);
    }
    const n = items.length / 6;
    // the tile is cut into cells (CELL m square), each its own group of instanced meshes, so the layer can hide
    // the cells far from you and the renderer can frustum-cull the ones behind you: a whole tile of trees and
    // furniture is millions of triangles, but only the few hundred metres around you are worth drawing
    const cellOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    const counts = new Map(); // cell → per-type counts
    for (let i = 0; i < n; i++) {
      const key = cellOf(items[i * 6 + 1], items[i * 6 + 2]);
      let c = counts.get(key);
      if (!c) counts.set(key, (c = new Array(ITEM.length).fill(0)));
      c[items[i * 6]]++;
    }
    const cells = new Map(); // cell → per-type { base, tint, glow }
    const groups = new Map(); // cell → its group
    const groupOf = (key) => {
      let cg = groups.get(key);
      if (!cg) {
        cg = new THREE.Group();
        const [ix, iz] = key.split(',').map(Number);
        cg.userData.cell = { x: (ix + 0.5) * CELL, z: (iz + 0.5) * CELL };
        g.add(cg);
        groups.set(key, cg);
      }
      return cg;
    };
    for (const V of Object.values(SELLS)) for (const n of [10, 0]) { machineShape(V, n); yield; } // (each made once, a moment apart)
    for (const [key, cnt] of counts) {
      yield;
      const cg = groupOf(key);
      cells.set(key, ITEM.map((name, t) => {
        const V = SELLS[name], A = V ? { all: machineShape(V, 10) } : K[name];
        if (!cnt[t] || !A) return null;
        const r = {};
        // the detailed models (near you; the kit piece takes over farther out: see OsmLayer's prop cells)
        const H = streetHq()[name];
        if (H?.length) r.hq = H.map((v, vi) => {
          const m = new THREE.InstancedMesh(v.geo, this.hqMat(v), cnt[t]);
          m.name = `${name}:hq${vi}`; m.count = 0; m.userData.lod = 'near';
          m.castShadow = t <= 4 || t === 19 || t === 20; m.receiveShadow = true;
          cg.add(m);
          return m;
        });
        for (const [k, mat] of A.all ? [['all', V ? this.machineMat : this.mat], ['glow', this.glowMat]] : [['base', this.mat], ['tint', this.mat], ['glow', this.glowMat]]) {
          if (!A[k]) continue;
          const m = new THREE.InstancedMesh(A[k], mat, cnt[t]);
          m.name = `${name}:${k}`;
          // only the tall pieces cast shadows (trees, lamps, poles, signals, roof tanks): small furniture's would be
          // a few pixels, for a second full pass over it
          m.count = 0; m.castShadow = k !== 'glow' && (t <= 4 || (t >= 14 && t <= 17) || t === 19 || t === 20); m.receiveShadow = true;
          if (k !== 'glow') m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cnt[t] * 3).fill(1), 3); // (white if untinted: see facadeKit)
          if (r.hq && k !== 'glow') m.userData.lod = 'far';
          if (V) m.userData.plain = { geo: machineShape(V, 0), from: lean() ? 13 : 24 }; // (kitTiers.js)
          cg.add(m);
          r[k] = m;
        }
        return r;
      }));
    }
    const signals = [];
    g.userData.signals = signals;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const C = new THREE.Color(), Sh = new THREE.Matrix4(), RAIL = ITEM.indexOf('guardrail');
    const pick = (list, seed) => C.setRGB(...list[Math.floor(seed * list.length) % list.length].map((v) => v ** 2.2));
    for (let i = 0; i < n; i++) {
      if ((i & 255) === 255) yield;
      const [type, x, z, rot, sc, seed] = items.slice(i * 6, i * 6 + 6);
      const r = cells.get(cellOf(x, z))[type];
      if (!r) continue;
      let y;
      if (ROOFTOP(type)) y = (base?.[seed] ?? groundY(x, z)) + sc - 0.05; // rooftop: sc is the height, seed the building
      else if (type >= 5) y = groundY(x, z) + sc - 0.02;                // sc is the surface lift (pavement, road)
      else y = groundY(x, z) - (type === 2 || type === 3 ? 0.1 : 0.05);
      Q.setFromAxisAngle(up, rot);
      Sv.setScalar(type < 2 || type === 4 ? sc : 1);
      M.compose(Pv.set(x, y, z), Q, Sv);
      // a guard-fence panel (2 m along its local x) follows the street's grade: sheared, its posts kept upright, from
      // the ground under one end to the other's (not a level panel stepping down the hill)
      if (type === RAIL) {
        const ax = Math.cos(rot), az = -Math.sin(rot), k = (groundY(x + ax, z + az) - groundY(x - ax, z - az)) / 2;
        if (Math.abs(k) > 0.002 && Math.abs(k) < 0.3) M.multiply(Sh.set(1, 0, 0, 0, k, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
      }
      // traffic signals: remember where each one's lamps are (tile space), for the junction controller
      if (type === 14 || type === 15) {
        const mk = K[ITEM[type]]?.marks || {};
        const P2 = (k) => (mk[k] ? mk[k].clone().applyMatrix4(M) : null);
        signals.push({ x, y, z, rot, lamps: [P2('lamp_0'), P2('lamp_1'), P2('lamp_2')], stop: P2('walk_stop'), go: P2('walk_go') });
      }
      if (r.tint || r.all) {
        const s2 = ROOFTOP(type) ? 0.5 : seed;
        if (type === 0) {
          // the season, from the shared uniform: crowns turn red, orange and gold through autumn (Tokyo's ginkgos
          // go yellow), and in Tokyo's blossom fortnight some trees are cherries in flower
          const [lv, pt] = this.U ? this.U.uSeason.value.toArray() : [0, 0];
          const s3 = (seed * 7.31) % 1;
          if (region.asia && s3 < pt * 0.45) C.setHSL(0.94 + s2 * 0.03, 0.55, 0.74 + s2 * 0.06);
          else if (s3 < (lv - 0.1) * 0.9) {
            const hue = region.asia ? 0.12 + s2 * 0.02 : 0.015 + s2 * 0.11;
            C.setHSL(hue, 0.6 + s2 * 0.15, 0.32 + s2 * 0.1);
          } else C.setHSL(0.22 + s2 * 0.08, 0.34 + s2 * 0.16, 0.24 + s2 * 0.1);
        }
        else if (type === 1) C.setHSL(0.36 + s2 * 0.05, 0.45, 0.22 + s2 * 0.06);
        else if (type === 4 || type === 11 || type === 26 || type === 32 || type === 44 || type === 45) C.setHSL(0.26 + s2 * 0.08, 0.36 + s2 * 0.16, 0.2 + s2 * 0.08);
        else if (type === 19 || type === 20) pick(AWN, s2);
        else if (type === 21) pick(NOREN, s2);
        else if (type === 34) pick(VALANCE, s2);
        else if (type === 22) pick(STOOL, s2);
        else if (type === 24) pick(FRAME, s2);
        else if (type === 28) pick(CABINET, s2);
        else if (type === 5 || type === 36) C.set(PAINTS[Math.floor(s2 * 5) % 5]);
        else if (type === 6 || type === 37) pick(BIKE, s2);
        else if (type === 41 || type === 42) pick(NOBORI, s2);
        else if (type === 43) pick(NET, s2);
        else if (type === 7) pick(SCOOT, s2);
        else if (type === 12) pick(region.nyc ? [[0.86, 0.2, 0.16], [0.86, 0.2, 0.16], [0.95, 0.76, 0.15]] : [[0.95, 0.76, 0.15], [0.86, 0.2, 0.16]], s2);
        else if (type === 13) pick(BAGS, s2);
        else if (type === 18) pick(region.asia ? [[0.95, 0.76, 0.15]] : region.americas ? [[0.95, 0.76, 0.15], [0.5, 0.52, 0.55]] : [[0.16, 0.17, 0.19], [0.5, 0.52, 0.55]], s2);
        else C.setRGB(1, 1, 1);
      }
      if (r.hq) { // (the cherry, the third tree, only in East Asia)
        const nv = type === 0 && !region.asia ? Math.min(2, r.hq.length) : r.hq.length;
        const m = r.hq[Math.floor(((seed * 9.73) % 1) * nv)]; m.setMatrixAt(m.count++, M);
      }
      for (const k of ['base', 'tint', 'all', 'glow']) {
        const m = r[k];
        if (!m) continue;
        m.setMatrixAt(m.count, M);
        if (k === 'tint' || k === 'all') m.setColorAt(m.count, C);
        m.count++;
      }
    }
    if (veg.length) yield* this.buildVeg(g, veg, groundY);
    for (const cg of g.children) for (const m of cg.children) {
      if (m.userData.veg) continue;
      yield;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere(); // (frustum culling per cell)
    }
    yield* this.wires(g, rd, groundY, (x, z) => groupOf(cellOf(x, z)));
    return g;
  }

  // a detailed prop's textured toon material (one per model, shared by every tile)
  // the wild plants of the tile's open ground, from the satellite photo (vegetation.js wildDensity): forest where it
  // is deep green, meadow where it is light green, dry scrub on brown ground; not in towns, on roads or water
  *wild(env, rd, groundY, ctx, bloom, out) {
    const S = env.S, step = 16, UMx = 64, dens = env.density ?? 1;
    let seed = Math.floor((ctx.lat * 1e4 + ctx.lon * 7e3) % 2147483647) || 7;
    const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    // roads and tracks: 8 m cells near them stay clear
    const G = 8, gn = Math.ceil(S / G), road = new Uint8Array(gn * gn);
    for (const L of rd?.lines || []) {
      const P = L.pts, w = (L.hw || 3) + (L.sw || 0) + 2;
      for (let q = 0; q + 3 < P.length; q += 2) {
        const len = Math.hypot(P[q + 2] - P[q], P[q + 3] - P[q + 1]), m = Math.max(1, Math.ceil(len / 4));
        for (let t = 0; t <= m; t++) {
          const x = P[q] + (P[q + 2] - P[q]) * t / m, z = P[q + 1] + (P[q + 3] - P[q + 1]) * t / m, rr = Math.ceil(w / G);
          const ci = Math.floor(x / G), cj = Math.floor(z / G);
          for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
            const a = ci + di, bb = cj + dj;
            if (a >= 0 && bb >= 0 && a < gn && bb < gn) road[bb * gn + a] = 1;
          }
        }
      }
    }
    const clear = (x, z) => { const a = Math.floor(x / G), bb = Math.floor(z / G); return a >= 0 && bb >= 0 && a < gn && bb < gn && !road[bb * gn + a]; };
    const count = (v) => { const f = v * dens; let k = Math.floor(f); if (R() < f - k) k++; return k; };
    // (nothing grows in the water, nor on the sand the waves reach: osmWorker.js waterMask)
    const WM = 256, wet = (x, z) => env.water && env.water[(Math.min(WM - 1, Math.floor(z / S * WM)) * WM + Math.min(WM - 1, Math.floor(x / S * WM))) * 4] > 0;
    const area = (step * step) / 100;
    yield;
    for (let z0 = 0; z0 < S; z0 += step) for (let x0 = 0; x0 < S; x0 += step) {
      if (x0 === 0) yield;
      const cx = x0 + step / 2, cz = z0 + step / 2;
      const u = env.urban ? env.urban[Math.min(UMx - 1, Math.floor(cz / S * UMx)) * UMx + Math.min(UMx - 1, Math.floor(cx / S * UMx))] / 255 : 0;
      if (u > 0.3) continue;
      const rgb = env.color(cx, cz);
      if (!rgb) continue;
      const y = groundY(cx, cz), sx = groundY(cx + 4, cz) - y, sz = groundY(cx, cz + 4) - y;
      const steep = 1 - 1 / Math.sqrt(1 + (sx * sx + sz * sz) / 16);
      const d = wildDensity(rgb, u, y, ctx, steep);
      if (!d) continue;
      for (const [hab, v] of [['wild', d.trees], ['shrub', d.shrubs], ['grass', d.grass]]) {
        for (let k = count(v * area); k > 0; k--) {
          const x = x0 + R() * step, z = z0 + R() * step;
          if (!clear(x, z) || wet(x, z)) continue;
          if (hab !== 'grass' && env.open?.some((o) => (x - o[0]) ** 2 + (z - o[1]) ** 2 < o[2] ** 2)) continue; // (a landmark's open ground)
          const sp = speciesFor(ctx, y, hab, R(), bloom);
          if (sp) out.push(sp, x, z, R() * 6.28, 0.75 + R() * 0.5, R());
        }
      }
    }
  }

  // the plants (vegetation.js species), in VEG_CELL cells: per species the full model near you and the cut-down one
  // further out (OsmLayer switches them at userData.lodD), each plant a touch lighter or darker than the next
  *buildVeg(g, veg, groundY) {
    const V = vegKit(), n = veg.length / 6;
    const key = (x, z) => `${Math.floor(x / VEG_CELL)},${Math.floor(z / VEG_CELL)}`;
    const counts = new Map();
    for (let i = 0; i < n; i++) {
      const k = key(veg[i * 6 + 1], veg[i * 6 + 2]) + '|' + veg[i * 6];
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const cells = new Map(), meshes = new Map();
    this.vegMats ||= new Map();
    const q = this.quality?.() || 'ultra';
    const lodD = q === 'ultra' ? 120 : q === 'high' ? 80 : q === 'medium' || q === 'mobile' ? 40 : 6; // (m from the cell's edge; the cut-down crowns look torn next to you, even on low)
    for (const [k, cnt] of counts) {
      const [ck, sp] = k.split('|'), P = V[sp];
      let cg = cells.get(ck);
      if (!cg) {
        const [ix, iz] = ck.split(',').map(Number);
        cg = new THREE.Group(); cg.userData.cell = { x: (ix + 0.5) * VEG_CELL, z: (iz + 0.5) * VEG_CELL, half: VEG_CELL / 2 };
        g.add(cg); cells.set(ck, cg);
      }
      if (!this.vegMats.has(sp)) this.vegMats.set(sp, P.foliage ? this.foliage() : propMaterial(this.U, this.ramp, { map: P.map }, 'osm-veg'));
      const mat = this.vegMats.get(sp), pair = [];
      for (const [lod, geo] of [['near', P.geo], ['far', P.far]]) {
        const m = new THREE.InstancedMesh(geo, mat, cnt);
        m.name = `veg:${sp}:${lod}`; m.count = 0;
        m.userData.lod = lod; m.userData.lodD = P.kind === 'tree' ? lodD : Math.min(lodD, 25); m.userData.veg = true;
        m.userData.small = P.kind !== 'tree'; // (shrubs and grass only near you, like the small street furniture)
        m.castShadow = lod === 'near' && P.kind === 'tree'; m.receiveShadow = true;
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cnt * 3), 3);
        cg.add(m); pair.push(m);
      }
      meshes.set(k, pair);
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    for (let i = 0; i < n; i++) {
      if ((i & 255) === 255) yield;
      const sp = veg[i * 6], x = veg[i * 6 + 1], z = veg[i * 6 + 2], rot = veg[i * 6 + 3], sc = Math.abs(veg[i * 6 + 4]), paved = veg[i * 6 + 4] < 0 ? 0.14 : 0, seed = veg[i * 6 + 5];
      const P = V[sp], h = P.pot ? P.h : P.h * sc;
      Q.setFromAxisAngle(up, rot);
      Sv.set(h * (0.9 + 0.2 * ((seed * 3.7) % 1)), h, h * (0.9 + 0.2 * ((seed * 5.3) % 1)));
      if (P.pot) Sv.setScalar(h);
      M.compose(Pv.set(x, groundY(x, z) + (P.pot ? sc - 0.02 : paved - 0.08 * Math.min(1, h)), z), Q, Sv);
      const v = 0.86 + 0.24 * ((seed * 11.3) % 1);
      C.setRGB(v * (0.97 + 0.06 * ((seed * 7.1) % 1)), v, v * (0.95 + 0.06 * ((seed * 2.9) % 1)));
      for (const m of meshes.get(key(x, z) + '|' + sp)) { m.setMatrixAt(m.count, M); m.setColorAt(m.count, C); m.count++; }
    }
    for (const pair of meshes.values()) for (const m of pair) {
      yield;
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }

  hqMat(v) {
    this.hqMats ||= new Map();
    if (!this.hqMats.has(v)) this.hqMats.set(v, propMaterial(this.U, this.ramp, { map: v.map }, 'osm-hq'));
    return this.hqMats.get(v);
  }

  // cellOf(x, z): the group of the cell a tube piece goes in (drawn only near you, like small furniture); none: the tile
  *wires(g, rd, groundY, cellOf = null) {
    // overhead wires: three conductors on the upper arm, one telecom cable below, sagging between poles. Each is drawn
    // twice: a one-pixel line, which carries it in the distance, and a thin three-sided tube (power lines ~2.5 cm,
    // the telecom bundles up to 7 cm thick) that gives it real weight close up
    const W = rd?.wires || [];
    const S = rd?.spans || [];
    if (!W.length && !S.length) return;
    const v = [], SEG = WIRE_SEG;
    const cells = new Map(); // cell group → its cables, 8 numbers each: x0, y0, z0, x1, y1, z1, sag, radius
    const run = (x0, y0, z0, x1, y1, z1, sag, r) => {
      const cg = cellOf ? cellOf((x0 + x1) / 2, (z0 + z1) / 2) : g, l = cells.get(cg);
      if (l) l.push(x0, y0, z0, x1, y1, z1, sag, r); else cells.set(cg, [x0, y0, z0, x1, y1, z1, sag, r]);
      let px = x0, py = y0, pz = z0;
      for (let s = 1; s <= SEG; s++) {
        const t = s / SEG, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z = z0 + (z1 - z0) * t;
        v.push(px, py, pz, x, y, z);
        px = x; py = y; pz = z;
      }
    };
    for (let i = 0; i < W.length; i += 4) {
      if (i % 128 === 124) yield;
      const x0 = W[i], z0 = W[i + 1], x1 = W[i + 2], z1 = W[i + 3];
      const y0 = groundY(x0, z0), y1 = groundY(x1, z1);
      const L = Math.hypot(x1 - x0, z1 - z0) || 1, px = -(z1 - z0) / L, pz = (x1 - x0) / L;
      for (const [off, h, sag, r] of [[-0.8, 9.62, 0.5, 0.012], [0, 9.62, 0.5, 0.012], [0.8, 9.62, 0.5, 0.012], [0.5, 8.92, 0.6, 0.02], [-0.3, 7.5, 0.9, 0.035], [0.25, 7.1, 1.0, 0.03], [0.0, 6.4, 0.8, 0.05], [-0.15, 6.15, 0.85, 0.028]]) {
        run(x0 + px * off, y0 + h, z0 + pz * off, x1 + px * off, y1 + h, z1 + pz * off, sag, r);
      }
    }
    // single cables: drops to buildings and spans across the street, sagging with their length
    for (let i = 0; i < S.length; i += 6) {
      if (i % 384 === 378) yield;
      const x0 = S[i], z0 = S[i + 2], x1 = S[i + 3], z1 = S[i + 5];
      const y0 = groundY(x0, z0) + S[i + 1], y1 = groundY(x1, z1) + S[i + 4];
      run(x0, y0, z0, x1, y1, z1, 0.25 + 0.035 * Math.hypot(x1 - x0, z1 - z0), 0.018 + 0.012 * ((i / 6) % 3));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const lines = new THREE.LineSegments(geo, this.wireMat);
    lines.frustumCulled = false;
    g.add(lines);
    // the tubes: made when a cell comes near (osmLayer), let go behind you. (A tile's whole two kilometres of them were 11 MB,
    // for the few hundred metres they are seen in)
    for (const [cg, l] of cells) { cg.userData.wires = Float32Array.from(l); if (cg === g) this.wireTubes(cg); }
  }
  wireTubes(cg) {
    const R = cg.userData.wires, tp = [], tn = [], ti = [], SEG = WIRE_SEG;
    const tubeSeg = (ax, ay, az, bx, by, bz, r) => {
      let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      // p1: horizontal, across the wire; p2: up-ish, across both
      let p1x = -dz, p1z = dx; const l1 = Math.hypot(p1x, p1z) || 1; p1x /= l1; p1z /= l1;
      const p2x = dy * p1z, p2y = dz * p1x - dx * p1z, p2z = -dy * p1x;
      const s0 = tp.length / 3;
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k * 2 * Math.PI) / 3, c = Math.cos(a), sn = Math.sin(a);
        const ox = c * p1x + sn * p2x, oy = sn * p2y, oz = c * p1z + sn * p2z;
        tp.push(ax + ox * r, ay + oy * r, az + oz * r, bx + ox * r, by + oy * r, bz + oz * r);
        tn.push(ox, oy, oz, ox, oy, oz);
      }
      for (let k = 0; k < 3; k++) {
        const i0 = s0 + k * 2, i1 = s0 + ((k + 1) % 3) * 2;
        ti.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
      }
    };
    for (let q = 0; q < R.length; q += 8) {
      const x0 = R[q], y0 = R[q + 1], z0 = R[q + 2], x1 = R[q + 3], y1 = R[q + 4], z1 = R[q + 5], sag = R[q + 6], r = R[q + 7];
      let ax = x0, ay = y0, az = z0;
      for (let s = 2; s <= SEG; s += 2) { // (every other point of the line: three-sided, in three pieces per span)
        const t = s / SEG, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z = z0 + (z1 - z0) * t;
        tubeSeg(ax, ay, az, x, y, z, r);
        ax = x; ay = y; az = z;
      }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    tg.setAttribute('normal', new THREE.Float32BufferAttribute(tn, 3));
    tg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(tp.length).fill(0.012), 3));
    tg.setIndex(ti);
    gpuOnly(tg);
    const m = cg.userData.tubes = new THREE.Mesh(tg, this.tubeMat);
    m.userData.small = true; // (drawn only near you, like the other small pieces)
    m.name = 'wire-tubes';
    cg.add(m);
  }

  // entries: [{ s (a sign from the worker), y0 (ground under its building), M (tile → scene matrix), asia }],
  // nearest first; as many as fit in the atlas get drawn
  // (painted in steps, see osmLayer.updateSigns; what comes out goes up with hangSigns)
  *signs(entries) {
    const PX = 32; // pixels per metre
    const cv = document.createElement('canvas');
    cv.width = 2048; cv.height = 2048;
    const ctx = cv.getContext('2d');
    let cx = 0, cy = 0, rowH = 0;
    const pos = [], uv = [], nrm = [], idx = [];
    const fontAsia = '"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif', fontWest = '"Helvetica Neue",Arial,sans-serif';
    const tv = new THREE.Vector3();
    const place = (w, h) => { // pack a w x h pixel rect in the atlas → [x, y] or null
      if (cx + w > cv.width) { cx = 0; cy += rowH + 2; rowH = 0; }
      if (cy + h > cv.height) return null;
      const r = [cx, cy]; cx += w + 2; rowH = Math.max(rowH, h); return r;
    };
    let M = null;
    const quad = (p0, p1, p2, p3, n, r, w, h, both) => { // corners: bottom-left, bottom-right, top-right, top-left (tile space)
      const s = pos.length / 3;
      for (const p of [p0, p1, p2, p3]) { tv.set(p[0], p[1], p[2]).applyMatrix4(M); pos.push(tv.x, tv.y, tv.z); }
      tv.set(n[0], n[1], n[2]).transformDirection(M);
      for (let i = 0; i < 4; i++) nrm.push(tv.x, tv.y, tv.z);
      const u0 = r[0] / cv.width, u1 = (r[0] + w) / cv.width, v0 = 1 - (r[1] + h) / cv.height, v1 = 1 - r[1] / cv.height;
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
      if (both) idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
    };
    // a sign sticking out from the wall, d0 to d1 from it, read from up and down the street: a face each way, a little
    // apart (back to back in one plane, one of them always showed through the other, its lettering reversed)
    const blade = (A, d0, d1, yb, yt, tx, tz, r, w, h, round) => {
      const T = round ? 0.02 : 0.05, B = (d, y, o) => { const p = A(d, y); return [p[0] + tx * o, y, p[2] + tz * o]; };
      quad(B(d0, yb, -T), B(d1, yb, -T), B(d1, yt, -T), B(d0, yt, -T), [-tx, 0, -tz], r, w, h);
      quad(B(d1, yb, T), B(d0, yb, T), B(d0, yt, T), B(d1, yt, T), [tx, 0, tz], r, w, h);
      if (round) return;
      const e0 = [r[0] + 1, r[1] + 1];
      quad(B(d1, yb, -T), B(d1, yb, T), B(d1, yt, T), B(d1, yt, -T), [-tz, 0, tx], e0, 1, 1);
      quad(B(d0, yb, T), B(d1, yb, T), B(d1, yb, -T), B(d0, yb, -T), [0, -1, 0], e0, 1, 1);
      quad(B(d0, yt, -T), B(d1, yt, -T), B(d1, yt, T), B(d0, yt, T), [0, 1, 0], e0, 1, 1);
    };
    // what holds a sign that hangs clear of the balconies: two dark arms from the wall
    const dark = place(4, 4);
    ctx.fillStyle = '#24232b'; ctx.fillRect(dark[0], dark[1], 4, 4);
    const arms = (A, d, y0, y1, tx, tz) => { for (const y of [y0, y1]) blade(A, 0, d, y, y + 0.09, tx, tz, dark, 4, 4); };
    let k = 0;
    let n = 0;
    for (const e of entries) {
      if ((++n & 7) === 0) yield;
      const { y0 } = e;
      let { s } = e;
      // far signs at half the texel density, so the whole street's worth fits in one atlas
      const px = e.d > 120 ? PX / 2 : PX, pb = e.d > 120 ? 11 : 22, lowRes = e.d > 120;
      M = e.M;
      const font = e.asia ? fontAsia : fontWest;
      if (s.tower) { // a tenant board: one coloured block per floor, sticking out from the corner on a bracket
        const tx = s.nz, tz = -s.nx, bw = 1.1, fh = 3.2, d0 = 0.25 + (s.out || 0), // (out: clear of the balconies)
          d1 = d0 + bw;
        const pbw = Math.round(bw * px), pfh = Math.round(fh * px);
        const A = (d, y) => [s.x + s.nx * d, y, s.z + s.nz * d];
        let full = false;
        s.tower.forEach((name, i) => {
          const r = full ? null : place(pbw, pfh);
          if (!r) { full = true; return; }
          const [cb0, cf] = PALETTE[(k++ * 5 + name.length) % PALETTE.length], cb = tame(cb0);
          ctx.fillStyle = cb; ctx.fillRect(r[0], r[1], pbw, pfh);
          ctx.fillStyle = '#16141c'; ctx.fillRect(r[0], r[1] + pfh - Math.max(1, pfh * 0.04), pbw, Math.max(1, pfh * 0.04));
          ctx.fillStyle = cf; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const ch = [...name].slice(0, 5), st = pfh / (ch.length + 0.5);
          ctx.font = `bold ${Math.min(pbw * 0.72, st * 0.86)}px ${font}`;
          ch.forEach((c, j) => ctx.fillText(c, r[0] + pbw / 2, r[1] + st * (j + 0.75)));
          const yb = y0 + 4.4 + fh * i, yt = yb + fh;
          blade(A, d0, d1, yb, yt, tx, tz, r, pbw, pfh);
        });
        if (full) break;
        if (s.out) arms(A, d0, y0 + 5, y0 + 4 + fh * s.tower.length, tx, tz);
        continue;
      }
      const [bg0, fg] = SIGN_COLORS[s.cls] || PALETTE[(k++ * 7 + s.name.length) % PALETTE.length], bg = tame(bg0);
      const tx = s.nz, tz = -s.nx; // along the wall, left to right as you face the sign
      // the horizontal sign over the shopfront
      // New York boards run the width of the storefront and stand taller, readable from the avenue
      // (on a 3D shopfront it fits between the fascia's ledge and its cap)
      let w = e.nyc ? Math.max(s.w, Math.min((s.wallL || s.w) - 0.6, 6.5, s.w + 2.5)) : s.w;
      const h = s.front ? 0.9 : e.nyc ? 1.3 : 0.85;
      // where the wall ends, left and right of the sign: a board is moved along to keep on it, and nothing that sticks out
      // from the wall is hung past its corner, in the air
      let end0 = s.at > 0 ? -s.at : s.at < 0 ? -s.wallL - s.at : -Infinity, end1 = s.at > 0 ? s.wallL - s.at : s.at < 0 ? -s.at : Infinity;
      // (the stretch between the fire escapes: all of it but a shopfront's board, which is under them)
      let f0 = end0, f1 = end1;
      if (s.free && s.at) [f0, f1] = s.at > 0 ? [s.free[0] - s.at, s.free[1] - s.at] : [-s.at - s.free[1], -s.at - s.free[0]];
      if (!s.front) {
        [end0, end1] = [f0, f1];
        if (end1 - end0 < 1.8) continue;
        w = Math.min(w, end1 - end0 - 0.2);
      }
      const onWall = (hw) => (end1 - end0 < hw * 2 ? (end0 + end1) / 2 : Math.max(end0 + hw, Math.min(0, end1 - hw)));
      const mv = onWall(w / 2 + 0.1);
      if (mv) { s = { ...s, x: s.x + tx * mv, z: s.z + tz * mv }; f0 -= mv; f1 -= mv; }
      [end0, end1] = [f0, f1];
      const pw = Math.round(w * px), ph = Math.round(h * px);
      const r = place(pw, ph);
      if (!r) break;
      ctx.fillStyle = bg; ctx.fillRect(r[0], r[1], pw, ph);
      ctx.strokeStyle = fg; ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.strokeRect(r[0] + 3, r[1] + 3, pw - 6, ph - 6); ctx.globalAlpha = 1;
      ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let fs = ph * 0.62; ctx.font = `bold ${fs}px ${font}`;
      const tw = ctx.measureText(s.name).width; if (tw > pw - 12) { fs *= (pw - 12) / tw; ctx.font = `bold ${fs}px ${font}`; }
      ctx.fillText(s.name, r[0] + pw / 2, r[1] + ph / 2 + 1);
      // (on the front of the 3D shopfront's fascia where there is one: set back in it, its pilasters and cap cut the
      // board into strips)
      // (elsewhere it stands clear of a downpipe)
      const o = s.front ? 0.56 : 0.3, yb = y0 + (s.front ? 3.28 : 3.35), yt = yb + h;
      const X = (a, y, d = o) => [s.x + tx * a + s.nx * d, y, s.z + tz * a + s.nz * d];
      quad(X(-w / 2, yb), X(w / 2, yb), X(w / 2, yt), X(-w / 2, yt), [s.nx, 0, s.nz], r, pw, ph);
      // a box, not a sheet: its ends, top and underside back to the wall, in the board's own colour
      const e0 = [r[0] + 1, r[1] + 1];
      for (const [a, n] of [[-w / 2, -1], [w / 2, 1]]) {
        const p = [X(a, yb, 0), X(a, yb), X(a, yt), X(a, yt, 0)];
        if (n > 0) quad(p[1], p[0], p[3], p[2], [tx, 0, tz], e0, 1, 1); else quad(p[0], p[1], p[2], p[3], [-tx, 0, -tz], e0, 1, 1);
      }
      quad(X(-w / 2, yt), X(w / 2, yt), X(w / 2, yt, 0), X(-w / 2, yt, 0), [0, 1, 0], e0, 1, 1);
      quad(X(-w / 2, yb, 0), X(w / 2, yb, 0), X(w / 2, yb), X(-w / 2, yb), [0, -1, 0], e0, 1, 1);
      // a neon sign behind the shop window (New York, some London and Paris shops): glowing tubes, no backing
      if (s.neon) {
        const [txt, col] = s.neon, nw = Math.min(w * 0.45, 0.28 * txt.length + 0.5), nh = 0.55;
        const pnw = Math.round(nw * px), pnh = Math.round(nh * px), rn = place(pnw, pnh);
        if (rn) {
          ctx.save();
          ctx.beginPath(); ctx.rect(rn[0], rn[1], pnw, pnh); ctx.clip();
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, pnh * 0.07); ctx.shadowColor = col; ctx.shadowBlur = pnh * 0.2;
          ctx.strokeRect(rn[0] + pnh * 0.08, rn[1] + pnh * 0.08, pnw - pnh * 0.16, pnh - pnh * 0.16);
          ctx.fillStyle = '#fff4f8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          let nf = pnh * 0.5; ctx.font = `bold ${nf}px ${fontWest}`;
          const ntw = ctx.measureText(txt).width; if (ntw > pnw * 0.85) { nf *= (pnw * 0.85) / ntw; ctx.font = `bold ${nf}px ${fontWest}`; }
          ctx.fillText(txt, rn[0] + pnw / 2, rn[1] + pnh / 2 + 1);
          ctx.restore();
          const na = -w / 2 + nw / 2 + 0.3, ny = y0 + 1.5;
          quad(X(na - nw / 2, ny, 0.06), X(na + nw / 2, ny, 0.06), X(na + nw / 2, ny + nh, 0.06), X(na - nw / 2, ny + nh, 0.06), [s.nx, 0, s.nz], rn, pnw, pnh);
        }
      }
      // a British pub: a painted timber front with gold lining and warm windows, flower baskets either side of the sign
      const pub = e.uk && s.cls === 'pub';
      if (pub) {
        const fw = Math.min(w + 1.2, s.wallL - 0.4), fh = 3.2, pfw = Math.round(fw * px), pfh = Math.round(fh * px);
        const rf = place(pfw, pfh);
        if (rf) {
          const paint = PUB_PAINT[(s.name.charCodeAt(4) || 0) % PUB_PAINT.length], q = pfh / fh;
          ctx.fillStyle = paint; ctx.fillRect(rf[0], rf[1], pfw, pfh);
          const bays = Math.max(2, Math.round(fw / 1.6)), bw = pfw / bays;
          for (let i = 0; i < bays; i++) {
            const x0 = rf[0] + i * bw;
            ctx.fillStyle = '#c9a24a'; ctx.fillRect(x0, rf[1], Math.max(1, q * 0.12), pfh); // gilt pilaster line
            if (i === Math.floor(bays / 2)) { ctx.fillStyle = '#1a1410'; ctx.fillRect(x0 + bw * 0.22, rf[1] + q * 0.5, bw * 0.56, pfh - q * 0.5); continue; } // door
            ctx.fillStyle = '#f0a64a'; ctx.fillRect(x0 + bw * 0.15, rf[1] + q * 0.55, bw * 0.7, q * 1.6); // lit window
            ctx.fillStyle = paint;
            ctx.fillRect(x0 + bw * 0.5 - q * 0.04, rf[1] + q * 0.55, q * 0.08, q * 1.6);
            for (let j = 1; j < 3; j++) ctx.fillRect(x0 + bw * 0.15, rf[1] + q * (0.55 + 0.53 * j), bw * 0.7, q * 0.05);
            ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(1, q * 0.05); ctx.strokeRect(x0 + bw * 0.15, rf[1] + q * 2.35, bw * 0.7, q * 0.6); // panel
          }
          const F = (a, y) => X(a, y, 0.08);
          quad(F(-fw / 2, y0 + 0.05), F(fw / 2, y0 + 0.05), F(fw / 2, y0 + fh + 0.05), F(-fw / 2, y0 + fh + 0.05), [s.nx, 0, s.nz], [rf[0], rf[1]], pfw, pfh);
        }
        const pb = lowRes ? 16 : 32, rbk = place(pb, pb);
        if (rbk) { // a basket of trailing flowers, on two crossed cards
          ctx.fillStyle = '#2f5a2a'; ctx.beginPath(); ctx.arc(rbk[0] + pb / 2, rbk[1] + pb * 0.45, pb * 0.42, 0, Math.PI * 2); ctx.fill();
          const FL = ['#ff5d8f', '#c65bff', '#ffffff', '#ff3b3b', '#ffd23f'];
          for (let i = 0; i < 26; i++) {
            const a = (i * 2.4) % 6.28, rr = pb * 0.36 * Math.sqrt(((i * 37) % 26) / 26);
            ctx.fillStyle = FL[i % FL.length]; ctx.beginPath();
            ctx.arc(rbk[0] + pb / 2 + Math.cos(a) * rr, rbk[1] + pb * 0.45 + Math.sin(a) * rr * 1.1, pb * 0.07, 0, Math.PI * 2); ctx.fill();
          }
          const D = 0.7;
          for (const side of [-1, 1]) {
            const a0 = side * (w / 2 + 0.45), yb4 = y0 + 2.85;
            const B = (al, d, y) => [s.x + tx * (a0 + al) + s.nx * d, y, s.z + tz * (a0 + al) + s.nz * d];
            quad(B(-D / 2, 0.55, yb4), B(D / 2, 0.55, yb4), B(D / 2, 0.55, yb4 + D), B(-D / 2, 0.55, yb4 + D), [s.nx, 0, s.nz], rbk, pb, pb, true);
            quad(B(0, 0.2, yb4), B(0, 0.9, yb4), B(0, 0.9, yb4 + D), B(0, 0.2, yb4 + D), [tx, 0, tz], rbk, pb, pb, true);
          }
        }
      }
      // a striped awning under cafés and restaurants
      if (s.awning && !pub && !s.awning3d) {
        const [c1, c2] = AWNINGS[(s.name.charCodeAt(0) || 0) % AWNINGS.length];
        const aw = Math.round((w + 0.6) * px / 2), ah = lowRes ? 8 : 16;
        const ra = place(aw, ah);
        if (ra) {
          for (let i = 0; i < aw; i += 8) { ctx.fillStyle = (i / 8) % 2 ? c2 : c1; ctx.fillRect(ra[0] + i, ra[1], Math.min(8, aw - i), ah); }
          const ay = y0 + 3.2, a0 = -(w + 0.6) / 2, a1 = (w + 0.6) / 2;
          quad(X(a0, ay - 0.55, 1.4), X(a1, ay - 0.55, 1.4), X(a1, ay, 0.1), X(a0, ay, 0.1), [s.nx * 0.4, 0.92, s.nz * 0.4], ra, aw, ah, true);
        }
      }
      // a round projecting sign: pictogram for what the shop is, seen from up and down the street
      if (s.round && end1 - end0 > 0.3) {
        const D = 0.95, pd = lowRes ? 20 : 40;
        const rr = place(pd, pd);
        if (rr) {
          const [cb, cf] = PALETTE[(s.name.length * 5 + 2) % PALETTE.length];
          const pic = PICTO[s.cls] || (e.asia && s.cls === 'restaurant' ? '🍣' : [...s.name][0] || '★');
          ctx.beginPath(); ctx.arc(rr[0] + pd / 2, rr[1] + pd / 2, pd / 2 - 1, 0, Math.PI * 2); ctx.fillStyle = cf; ctx.fill();
          ctx.beginPath(); ctx.arc(rr[0] + pd / 2, rr[1] + pd / 2, pd * 0.4, 0, Math.PI * 2); ctx.fillStyle = cb; ctx.fill();
          ctx.fillStyle = cf; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `bold ${Math.round(pd * (pic.length > 1 && !/\p{Extended_Pictographic}/u.test(pic) ? 0.4 : 0.55))}px ${font}`;
          ctx.fillText(pic, rr[0] + pd / 2, rr[1] + pd / 2 + 1);
          const ex = Math.min(Math.max(-w / 2 - 0.25, end0 + 0.15), end1 - 0.15), yb2 = Math.max(y0 + (s.front ? 4.36 : 4.15), yt + 0.05);
          const A = (d, y) => [s.x + tx * ex + s.nx * d, y, s.z + tz * ex + s.nz * d];
          blade(A, 0.2, 0.2 + D, yb2, yb2 + D, tx, tz, rr, pd, pd, true);
        }
      }
      // a billboard up the wall of a taller building: the shop's name, big, with its pictogram
      if (s.bill) {
        const bw = Math.min(s.wallL - 1, 7.5, end1 - end0 - 0.6), bh = Math.min(4.2, bw * 0.62), pbw = Math.round(bw * pb), pbh = Math.round(bh * pb);
        const rb = bw > 2.4 ? place(pbw, pbh) : null;
        if (rb) {
          const [bb, bf] = PALETTE[(s.name.length * 7 + 3) % PALETTE.length];
          const g = ctx.createLinearGradient(rb[0], rb[1], rb[0] + pbw, rb[1] + pbh);
          g.addColorStop(0, bb); g.addColorStop(1, PALETTE[(s.name.length * 7 + 5) % PALETTE.length][0]);
          ctx.fillStyle = g; ctx.fillRect(rb[0], rb[1], pbw, pbh);
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(rb[0] + pbw * 0.78, rb[1] + pbh * 0.45, pbh * 0.42, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = bf; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `${Math.round(pbh * 0.42)}px ${font}`;
          ctx.fillText(PICTO[s.cls] || '★', rb[0] + pbw * 0.78, rb[1] + pbh * 0.47);
          let fs2 = pbh * 0.3; ctx.font = `900 ${fs2}px ${font}`;
          const tw2 = ctx.measureText(s.name).width, room = pbw * 0.58;
          if (tw2 > room) { fs2 *= room / tw2; ctx.font = `900 ${fs2}px ${font}`; }
          ctx.fillText(s.name, rb[0] + pbw * 0.33, rb[1] + pbh * 0.5);
          ctx.strokeStyle = '#1b1a22'; ctx.lineWidth = 3; ctx.strokeRect(rb[0] + 1.5, rb[1] + 1.5, pbw - 3, pbh - 3);
          const yb3 = y0 + THREE.MathUtils.clamp(s.h * 0.55, 7.5, s.h - bh - 1);
          const c0 = onWall(bw / 2 + 0.3) - bw / 2, c1 = c0 + bw, db = 0.2 + (s.out || 0);
          quad(X(c0, yb3, db), X(c1, yb3, db), X(c1, yb3 + bh, db), X(c0, yb3 + bh, db), [s.nx, 0, s.nz], rb, pbw, pbh);
        }
      }
      // tall vertical signs sticking out from the wall (Asian streets)
      if (s.tall && end1 - end0 > 0.3) {
        const vh = 3.4, vw = 0.75, pvw = Math.round(vw * px), pvh = Math.round(vh * px);
        const rv = place(pvw, pvh);
        if (rv) {
          const [vbHex, vf] = PALETTE[(s.name.length * 3 + 1) % PALETTE.length], vb = tame(vbHex);
          ctx.fillStyle = vb; ctx.fillRect(rv[0], rv[1], pvw, pvh);
          ctx.fillStyle = vf; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const chars = [...s.name].slice(0, 7), step = pvh / (chars.length + 0.6);
          ctx.font = `bold ${Math.min(pvw * 0.8, step * 0.85)}px ${font}`;
          chars.forEach((ch, i) => ctx.fillText(ch, rv[0] + pvw / 2, rv[1] + step * (i + 0.8)));
          const ex = Math.max(Math.min(w / 2 + 0.3, end1 - 0.15), end0 + 0.15), vb0 = Math.max(y0 + 4.6, yt + 0.05), vt = vb0 + vh;
          const A = (d, y) => [s.x + tx * ex + s.nx * d, y, s.z + tz * ex + s.nz * d];
          blade(A, 0.15 + (s.out || 0), 0.15 + (s.out || 0) + vw, vb0, vt, tx, tz, rv, pvw, pvh);
          if (s.out) arms(A, 0.15 + s.out, vb0 + 0.3, vt - 0.4, tx, tz);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const tex = new THREE.CanvasTexture(cv);
    tex.premultiplyAlpha = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { geo, tex };
  }
  hangSigns({ geo, tex }) {
    if (lean()) tex.onUpdate = () => { tex.onUpdate = null; tex.image.width = tex.image.height = 0; }; // (sent once: 16 MB it need not keep)
    // (one material for every set of signs, only its picture changes: a new one each time had its shaders compiled again,
    // 45 ms at every rebuild). One-sided, as the walls are: with the camera behind a wall its board stood in the air, the
    // name back to front
    const mat = (this.signMat ||= propMaterial(this.U, this.ramp, { map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, shadowSide: THREE.DoubleSide }, 'osm-sign'));
    mat.alphaTest = 0.5; // round signs are cut out of their squares
    mat.map = mat.emissiveMap = tex;
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.castShadow = true;
    m.userData.sign = true;
    return m;
  }
}
