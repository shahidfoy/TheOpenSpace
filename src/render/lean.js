// MEMORY, above all a phone's: a page there is closed by the system somewhere past a gigabyte or two, with no warning.
// Pictures and shapes are held twice, once by the page and once by the graphics chip.

import * as THREE from 'three';
import { freeArray } from './uploads.js';

let small = false, near = false;
// told by main.js: is this a phone (or set to run as one)? tight: one with little memory, or whose memory has run out before
export function setLean(quality, tight = false) { small = quality === 'mobile' || quality === 'low'; near = tight; }
// how much of the city round you a phone in the streets keeps, and draws (m)
export const reach = () => (near ? { keep: 800, far: 780 } : { keep: 1100, far: 1050 });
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
// every mesh under root that owns its shape (an instanced one's is shared by the kit it came from; one that is moved point by
// point, userData.moves, needs its own)
export function gpuOnlyAll(root) { root.traverse((o) => { if ((o.isMesh || o.isLineSegments) && !o.isInstancedMesh && !o.isSkinnedMesh && !o.userData.moves && o.geometry?.attributes.position?.array) gpuOnly(o.geometry); }); }

// which way each point of a shape faces, in a byte a part (good to half a degree) in place of four
export function packedNormals(N) {
  const n = N.length / 3, A = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) { A[i * 4] = Math.round(N[i * 3] * 127); A[i * 4 + 1] = Math.round(N[i * 3 + 1] * 127); A[i * 4 + 2] = Math.round(N[i * 3 + 2] * 127); }
  return new THREE.BufferAttribute(A, 4, true);
}

// numbers that need no more than three figures (a road's class, width and lanes; metres to its next junction): two bytes each, not four
export function halved(a) { const F = a.array, A = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) A[i] = THREE.DataUtils.toHalfFloat(F[i]); return new THREE.Float16BufferAttribute(A, a.itemSize); }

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
      letPicture(im);
      await new Promise((r) => setTimeout(r, 0)); // (each is read and scaled on the spot: 0.1 s on a phone)
    } catch { // (an older Safari can't: drawn smaller instead, for at full size a dozen people were more than an iPhone has)
      try {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h);
        for (const t of ts) { t.source.data = c; t.needsUpdate = true; }
        letPicture(im);
      } catch (e) { console.warn('texture not shrunk', e); return; }
    }
  }
}
// a crowd figure's shape: all but what its culling reads (where its points are, and the bones they follow)
export function gpuOnlySkinned(root) { root.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.position?.array) gpuOnly(o.geometry, ['position', 'skinIndex', 'skinWeight']); }); }
// A PLACE YOU ARE NOT IN gives back what it has on the graphics chip: Eden, the space round it, the map and the planets'
// ground were a fifth of all a phone held in a city. Everything is still with the page and goes up again when next drawn;
// what the page let go of (a shape's numbers, a closed picture) could not, and stays
export function park(scenes, keep) {
  const kept = new Set(), done = new Set();
  const each = (root, shape, picture) => {
    root.traverse((o) => {
      if (o.geometry) shape(o.geometry, o);
      for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture) picture(m[k]); for (const k in m.uniforms || {}) if (m.uniforms[k]?.value?.isTexture) picture(m.uniforms[k].value); }
    });
  };
  each(keep, (g) => kept.add(g), (t) => kept.add(t.source));
  const whole = (a) => !a || !!(a.isInterleavedBufferAttribute ? a.data.array : a.array);
  for (const s of scenes) each(s, (g, o) => {
    if (kept.has(g) || done.has(g) || !whole(g.index) || !Object.values(g.attributes).every(whole)) return;
    done.add(g); g.dispose();
    if (o.isInstancedMesh && o.instanceMatrix.array) o.dispose();
  }, (t) => {
    if (kept.has(t.source) || done.has(t) || t.isRenderTargetTexture || t.isVideoTexture) return;
    const d = t.source.data;
    if (!(Array.isArray(d) ? d.every((q) => q?.width || q?.data) : d?.data || d?.width)) return;
    done.add(t); t.dispose();
  });
  return done.size;
}
// a sign's lettering, drawn at full size: on a phone half of it is as sharp as it ever shows, at a quarter of the memory
export function signTexture(c) {
  if (!small) return new THREE.CanvasTexture(c);
  const h = document.createElement('canvas'); h.width = c.width >> 1; h.height = c.height >> 1;
  const g = h.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, h.width, h.height);
  c.width = c.height = 0;
  return new THREE.CanvasTexture(h);
}
// for a shape that rays are cast at but whose looks only the chip still has: where a ray meets it, and no more
export function rayBare(m) {
  const g = new THREE.BufferGeometry(), full = m.geometry, cast = m.raycast;
  g.setAttribute('position', full.attributes.position);
  m.raycast = function (ray, hits) { const G = this.geometry; g.index = G.index; g.groups = G.groups; g.drawRange = G.drawRange; g.boundingSphere = G.boundingSphere; g.boundingBox = G.boundingBox; this.geometry = g; try { cast.call(this, ray, hits); } finally { this.geometry = G; } };
}
// (spare: a canvas marked as one that nothing draws from again)
const letPicture = (im) => { if (im.close) im.close(); else if (im.spare) im.width = im.height = 0; };
// the page's own copy of a model's pictures, once every one is on the GPU (and nothing draws from them again)
export function closeTextures(root) {
  const seen = new Set();
  texturesOf(root, (t) => { const im = t.source?.data; if (im?.width && (im.close || im.spare) && !seen.has(im)) { seen.add(im); letPicture(im); } });
}
