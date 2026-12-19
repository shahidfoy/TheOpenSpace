import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// THE STREET KIT: the street furniture modelled in Blender (blender/build_street.py → public/models/street.glb).
// Each asset becomes up to three merged geometries with its colours baked into vertex colours, so a whole tile's
// worth of one prop is a few instanced draw calls:
//   base  keeps its colours          tint  white, coloured per instance (paint, leaves, bags)
//   glow  lit parts (lamps, displays, signal lights): emissive in its own colour
//   all   base and tint in one (aBase 1 on the base parts), drawn with one instanced call
// Foliage normals point out from the asset's `crown` marker, so a tree's clumps shade as one soft blob.

let kit = null, pending = null;

export function streetKit() { return kit; }

export function loadStreetKit() {
  if (pending) return pending;
  pending = loadKitFile('street.glb', { all: true })
    .then((k) => { kit = k; })
    .catch((e) => console.warn('street kit failed to load; using the simple props', e));
  return pending;
}

// any kit file in public/models built the same way (asset_<name> roots, T_ / G_ materials): { name: { base, tint, glow, marks } }
export function loadKitFile(file, opts = {}) {
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`).setDecoderConfig({ type: 'wasm' });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  return loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}`)
    .then((g) => convert(g.scene, opts))
    .finally(() => draco.dispose());
}

function convert(scene, opts = {}) {
  scene.updateMatrixWorld(true);
  const out = {};
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  for (const root of scene.children) {
    if (!root.name.startsWith('asset_')) continue;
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
    const parts = { base: [], tint: [], glow: [] };
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const mn = mats[0]?.name || '';
      const kind = mn.startsWith('T_') ? 'tint' : mn.startsWith('G_') ? 'glow' : 'base';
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
    for (const k of ['base', 'tint', 'glow']) if (parts[k].length) out[name][k] = mergeGeometries(parts[k]);
    // painted and tinted parts in one geometry (one draw call instead of two): aBase marks the painted ones
    const A = out[name];
    if (opts.all && A.base && A.tint) {
      const mark = (g, v) => { g = g.clone(); g.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
      A.all = mergeGeometries([mark(A.base, 1), mark(A.tint, 0)]);
    }
  }
  return out;
}
