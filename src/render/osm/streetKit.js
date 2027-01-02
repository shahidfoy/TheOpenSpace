import * as THREE from 'three';
import { breath } from '../bootJobs.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plainShape } from '../drive/vehicleModels.js';

// THE STREET KIT: the street furniture modelled in Blender (blender/build_street.py → public/models/street.glb).
// Each asset becomes up to three merged geometries with its colours baked into vertex colours, so a whole tile's
// worth of one prop is a few instanced draw calls:
//   base  keeps its colours          tint  white, coloured per instance (paint, leaves, bags)
//   glow  lit parts (lamps, displays, signal lights): emissive in its own colour
//   all   base and tint in one (aBase 1 on the base parts), drawn with one instanced call
// Foliage normals point out from the asset's `crown` marker, so a tree's clumps shade as one soft blob.

let kit = null, pending = null, hq = {};

export function streetKit() { return kit; }
// the detailed street props (see HQ_PROPS): { kitName: [{ geo, map }, ...variants] }, fitted onto their kit pieces
export function streetHq() { return hq; }

export function loadStreetKit() {
  if (pending) return pending;
  pending = loadKitFile('street.glb', { all: true })
    .then((k) => parked(k)).then((k) => loadHqProps(k).then((h) => { hq = h; kit = k; }))
    .catch((e) => console.warn('street kit failed to load; using the simple props', e));
  return pending;
}

// the bikes and scooters that stand about are the very ones you ride (drive/vehicleModels.js), in their plain shape
async function parked(k) {
  await Promise.all([['bicycle', 'bicycle', 'bicycle_b'], ['moped', 'scooter']].map(async ([type, ...names]) => {
    try { const all = await plainShape(type); for (const n of names) k[n] = { marks: {}, all }; } catch (e) { console.warn(`parked ${type}`, e); }
  }));
  return k;
}

// THE DETAILED STREET PROPS: near-detail models that stand in for the kit pieces near you, fitted onto their kit
// piece's box (fit: 'box' each axis, 'height' one scale; arm: turn the side a lamp's arm reaches out on to +z).
// The generated (Tripo) lamp, pole and vending bodies that used to stand here were taken out with the rest of the
// generated assets: every street piece is now the hand-built kit's (blender/build_street.py). The loader stays for
// hand-built near-detail pieces later.
export const HQ_PROPS = {};

function loadHqProps(K) {
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const out = {};
  const jobs = [];
  for (const [name, P] of Object.entries(HQ_PROPS)) {
    const A = K[name];
    if (!A) continue;
    const kb = new THREE.Box3();
    for (const k of ['base', 'tint', 'all']) if (A[k]) { A[k].computeBoundingBox(); kb.union(A[k].boundingBox); }
    if (kb.isEmpty()) continue;
    for (const f of P.files) {
      jobs.push(loader.loadAsync(`${import.meta.env.BASE_URL}hq/${f}.glb`)
        .then((g) => { (out[name] ||= []).push(fitProp(g.scene, kb, P)); })
        .catch(() => {})); // not generated (yet): the kit piece stays
    }
  }
  return Promise.all(jobs).then(() => out).finally(() => draco.dispose());
}

function fitProp(scene, kb, P) {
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
  const g = geos.length > 1 ? mergeGeometries(geos) : geos[0];
  g.computeBoundingBox();
  let b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  if (P.arm) { // the top's reach: the mean of the vertices in the top fifth, from the pole
    const p = g.attributes.position, top = b.max.y - b.min.y;
    let sx = 0, sz = 0, n = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > top * 0.8) { sx += p.getX(i); sz += p.getZ(i); n++; }
    if (n) g.rotateY(Math.atan2(sz / n, sx / n) - Math.PI / 2 - 0); // turn the reach onto +z
    // the pole, not the box centre, stands at the origin: shift so the lowest fifth is centred
    g.computeBoundingBox();
    let bx = 0, bz = 0, m = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < top * 0.2) { bx += p.getX(i); bz += p.getZ(i); m++; }
    if (m) g.translate(-bx / m, 0, -bz / m);
  }
  g.computeBoundingBox();
  b = g.boundingBox;
  const sz = b.getSize(new THREE.Vector3()), want = kb.getSize(new THREE.Vector3());
  if (P.fit === 'box') {
    // each axis to the kit's box, measured from the same origin (the kit's piece stands at its own origin too)
    const sx = want.x / sz.x, sy = want.y / sz.y, sz2 = want.z / sz.z;
    g.scale(sx, sy, sz2);
    g.computeBoundingBox();
    b = g.boundingBox;
    g.translate(kb.min.x - b.min.x, kb.min.y - b.min.y, kb.min.z - b.min.z);
  } else {
    const k = want.y / sz.y;
    g.scale(k, k, k);
    g.translate(0, kb.min.y, 0);
  }
  g.computeVertexNormals();
  return { geo: g, map };
}

// any kit file in public/models built the same way (asset_<name> roots, T_ / G_ / W_ materials): { name: { base, tint, glow, marks } }
export function loadKitFile(file, opts = {}) {
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  return loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}`)
    .then((g) => convert(g.scene, opts))
    .finally(() => draco.dispose());
}

// a video screen's UVs: the whole picture across its face that points away from the asset's origin (the building),
// upright and left to right as you look at it; the sides and back get the picture's edge
function screenUV(g) {
  const p = g.attributes.position, n = p.count, up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), N = new THREE.Vector3(), best = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    N.subVectors(b, a).cross(c.sub(a));
    const ar = N.length();
    N.y = 0;
    if (N.lengthSq() < 1e-6) continue;
    N.normalize();
    if (N.dot(a) < 0) continue; // (the face looking back at the building)
    if (ar > area) { area = ar; best.copy(N); }
  }
  const u = new THREE.Vector3().crossVectors(up, best).normalize();
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) { a.fromBufferAttribute(p, i); const x = a.dot(u); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, a.y); v1 = Math.max(v1, a.y); }
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { a.fromBufferAttribute(p, i); uv[i * 2] = (a.dot(u) - u0) / (u1 - u0 || 1); uv[i * 2 + 1] = (a.y - v0) / (v1 - v0 || 1); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// a piece with its own print sheet and corner shade (blender/build_shibuya_kit.py): its shapes stay as they were built,
// indexed, with their UVs and the colours painted on them: { base, tint, glow, map }
function printed(root, inv) {
  const out = {}, m = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name.startsWith('T_') ? 'tint' : o.material.name.startsWith('G_') ? 'glow' : 'base';
    out[kind] = o.geometry.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    out.map ||= o.material.map;
  });
  return out;
}

// (some of these files hold a hundred thousand corners: a piece at a time)
async function convert(scene, opts = {}) {
  scene.updateMatrixWorld(true);
  const out = {};
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  let since = performance.now();
  for (const root of scene.children) {
    if (!root.name.startsWith('asset_')) continue;
    if (performance.now() - since > 12) { await breath(); since = performance.now(); }
    const name = root.name.slice(6);
    inv.copy(root.matrixWorld).invert();
    let crown = null;
    const marks = {}; // named points (a signal's lamps); glTF names of repeated markers carry a number suffix
    root.traverse((o) => {
      if (o.isMesh) return;
      const at = () => new THREE.Vector3().setFromMatrixPosition(m.multiplyMatrices(inv, o.matrixWorld));
      if (o.name.startsWith('crown')) crown = at();
      const k = o.name.match(/^(lamp_\d|walk_stop|walk_go)/)?.[1];
      if (k) marks[k] = at();
    });
    if (opts.print) { out[name] = printed(root, inv); continue; }
    const parts = { base: [], tint: [], glow: [], screen: [], glass: [] }; // (screen: `S_` video screens, with their UVs; glass: `W_`, seen through)
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const mn = mats[0]?.name || '';
      const kind = mn.startsWith('T_') ? 'tint' : mn.startsWith('G_') ? 'glow' : mn.startsWith('S_') ? 'screen' : mn.startsWith('W_') ? 'glass' : 'base';
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      const col = kind === 'tint' ? new THREE.Color(1, 1, 1) : mats[0].color; // (glTF colours are already linear)
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (kind === 'tint' && crown) { // soft blob shading: lean every normal out from the crown's centre
        const p = g.attributes.position, nr = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
          v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(crown).normalize();
          w.set(nr.getX(i), nr.getY(i), nr.getZ(i)).multiplyScalar(0.25).add(v.multiplyScalar(0.75)).normalize();
          nr.setXYZ(i, w.x, w.y, w.z);
        }
      }
      parts[kind].push(g);
    });
    out[name] = { marks };
    for (const k of ['base', 'tint', 'glow', 'screen', 'glass']) if (parts[k].length) out[name][k] = mergeGeometries(parts[k]);
    if (out[name].screen) screenUV(out[name].screen);
    // painted and tinted parts in one geometry (one draw call instead of two): aBase marks the painted ones
    const A = out[name];
    if (opts.all && A.base && A.tint) {
      const mark = (g, v) => { g = g.clone(); g.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
      A.all = mergeGeometries([mark(A.base, 1), mark(A.tint, 0)]);
    }
  }
  return out;
}
