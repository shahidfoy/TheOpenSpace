// THE FAR CAR'S SHAPE, cut down off to the side: a tenth of a second or two for each new car, and the picture stood still
// for it. Runs as a worker (at the foot) and hands back the welded points and the few triangles left.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { weld } from '../osm/kitTiers.js';

function cut({ attributes, index }) {
  const geo = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(attributes)) geo.setAttribute(k, new THREE.BufferAttribute(a.array, a.size, a.normalized));
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
  const w = weld(geo), P = w.geo.attributes, n = P.position.count, A = new Float32Array(n * 6), pos = Float32Array.from({ length: n * 3 }, (_, i) => P.position.getComponent(Math.floor(i / 3), i % 3));
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { if (P.normal) A[i * 6 + k] = P.normal.getComponent(i, k); if (P.color) A[i * 6 + 3 + k] = P.color.getComponent(i, k); }
  let I = w.index;
  for (const e of [0.012, 0.03]) { // (as little as does it)
    [I] = MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, A, 6, [0.01, 0.01, 0.01, 0.03, 0.03, 0.03], null, Math.min(I.length, 9000), e, ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (I.length <= 12000) break;
  }
  if (I.length >= w.index.length * 0.8) return null;
  return { attributes: Object.fromEntries(Object.entries(P).map(([k, a]) => [k, { array: a.array, size: a.itemSize, normalized: a.normalized }])), index: n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I) };
}
self.onmessage = async ({ data }) => {
  let out = null;
  try { await MeshoptSimplifier.ready; out = cut(data); } catch (e) { console.warn('far car', e); }
  self.postMessage({ id: data.id, out });
};
