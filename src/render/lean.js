// MEMORY, above all a phone's: a page there is closed by the system somewhere past a gigabyte or two, with no warning.
// Pictures and shapes are held twice, once by the page and once by the graphics chip.

import * as THREE from 'three';

let small = false;
// told by main.js: is this a phone (or set to run as one)?
export function setLean(quality) { small = quality === 'mobile' || quality === 'low'; }
export const lean = () => small;

const freeArray = function () { this.array = null; };
// A static shape nothing in the game reads again (nor casts rays at): its data is let go as each part of it reaches the
// GPU. Its bounds are measured first: the culling needs them. (keep: attributes still read)
export function gpuOnly(geo, keep = null) {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingBox) geo.computeBoundingBox();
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
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { if (!m) continue; for (const k in m) of(m[k]); for (const k in m.uniforms || {}) of(m.uniforms[k]?.value); } });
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
