// MEMORY, above all a phone's: a page there is closed by the system somewhere past a gigabyte or two, with no warning.
// Pictures and shapes are held twice, once by the page and once by the graphics chip.

import * as THREE from 'three';
import { freeArray } from './uploads.js';

let small = false;
// told by main.js: is this a phone (or set to run as one)?
export function setLean(quality) { small = quality === 'mobile' || quality === 'low'; }
export const lean = () => small;

// A shape's box and ball, as three measures them, but straight from the numbers: point by point through its attribute they
// took two seconds over Shibuya
export function bounds(geo) {
  const p = geo.attributes.position, A = p?.array;
  if (!(A instanceof Float32Array) || !p.isBufferAttribute || p.itemSize !== 3 || !A.length || geo.morphAttributes.position) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingBox) geo.computeBoundingBox();
    return;
  }
  if (geo.boundingSphere && geo.boundingBox) return;
  let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
  for (let i = 0; i < A.length; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; }
  geo.boundingBox ||= new THREE.Box3(new THREE.Vector3(a, b, c), new THREE.Vector3(d, e, f));
  if (geo.boundingSphere) return;
  const X = (a + d) / 2, Y = (b + e) / 2, Z = (c + f) / 2;
  let r = 0;
  for (let i = 0; i < A.length; i += 3) { const x = A[i] - X, y = A[i + 1] - Y, z = A[i + 2] - Z, q = x * x + y * y + z * z; if (q > r) r = q; }
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(X, Y, Z), Math.sqrt(r));
}
// A static shape nothing in the game reads again (nor casts rays at): its data is let go as each part of it reaches the
// GPU. Its bounds are measured first: the culling needs them. (keep: attributes still read)
export function gpuOnly(geo, keep = null) {
  bounds(geo);
  for (const [k, a] of Object.entries(geo.attributes)) if (!keep?.includes(k) && a.isBufferAttribute) a.onUpload(freeArray);
  if (geo.index && !keep?.includes('index')) geo.index.onUpload(freeArray);
}
// every mesh under root that owns its shape (an instanced one's is shared by the kit it came from)
export function gpuOnlyAll(root) { root.traverse((o) => { if ((o.isMesh || o.isLineSegments) && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry?.attributes.position?.array) gpuOnly(o.geometry); }); }

// which way each point of a shape faces, in a byte a part (good to half a degree) in place of four
export function packedNormals(N) {
  const n = N.length / 3, A = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) { A[i * 4] = Math.round(N[i * 3] * 127); A[i * 4 + 1] = Math.round(N[i * 3 + 1] * 127); A[i * 4 + 2] = Math.round(N[i * 3 + 2] * 127); }
  return new THREE.BufferAttribute(A, 4, true);
}

function texturesOf(root, visit) {
  const of = (t) => { if (t?.isTexture) visit(t); };
  // (a figure's shadow is cut out with the picture of its lighter self, which is not this model's to shrink or let go)
  root.traverse((o) => { if (o.isMesh && !o.userData.shadow) for (const m of [].concat(o.material)) { if (!m) continue; for (const k in m) of(m[k]); for (const k in m.uniforms || {}) of(m.uniforms[k]?.value); } });
}
// On a phone a model's pictures are cut to max pixels a side, right after loading (before any is sent to the GPU)
export async function fitTextures(root, max = 512) {
  if (!small) return;
  const all = new Map(); // each picture → the textures that show it
  texturesOf(root, (t) => { const im = t.source?.data; if (im?.width && Math.max(im.width, im.height) > max) { if (!all.has(im)) all.set(im, new Set()); all.get(im).add(t); } });
  for (const [im, ts] of all) {
    const k = max / Math.max(im.width, im.height), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
    try {
      const s = await createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      for (const t of ts) { t.source.data = s; t.needsUpdate = true; }
      im.close?.();
      await new Promise((r) => setTimeout(r, 0)); // (each is read and scaled on the spot: 0.1 s on a phone)
    } catch (e) { console.warn('texture not shrunk', e); return; } // (a browser that can't: as it is)
  }
}
// a crowd figure's shape: all but what its culling reads (where its points are, and the bones they follow)
export function gpuOnlySkinned(root) { root.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.position?.array) gpuOnly(o.geometry, ['position', 'skinIndex', 'skinWeight']); }); }
// the page's own copy of a model's pictures, once every one is on the GPU (and nothing draws from them again)
export function closeTextures(root) {
  const seen = new Set();
  texturesOf(root, (t) => { const im = t.source?.data; if (im?.close && im.width && !seen.has(im)) { seen.add(im); im.close(); } });
}
