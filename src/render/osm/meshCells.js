import * as THREE from 'three';
import { freeArray } from '../uploads.js';
import { wallKind } from './shading/facade.js';

export { freeArray };

// A BIG FLAT MESH, IN CELLS. A street tile's roads or buildings are one mesh of up to half a million triangles over
// two kilometres, and the whole of it was sent to the GPU every frame (and into every shadow pass) however little of
// it was on screen. Here its triangles are sorted into k x k squares, each its own mesh over the same vertex buffers
// (nothing is copied but the index), with a bounding sphere so the renderer skips the squares it can't see.
// pad (m): the street shaders bend the world with the Earth's curve, so a far cell is drawn a little lower than its
// vertices say; its sphere is that much larger. Returns the meshes, the first standing for the whole (the others
// carry userData.cellOf, for code that looks a tile's meshes up by their material).
export function cellMeshes(geo, mat, k, pad = 30) {
  const G = cellSteps(geo, mat, k, pad);
  for (;;) { const r = G.next(); if (r.done) return r.value; }
}
// the same a little at a time, for a tile built while you drive (osmLayer.buildSteps)
export function* cellSteps(geo, mat, k, pad = 30) {
  const P = geo.attributes.position.array, I = geo.index.array, groups = geo.groups.length ? geo.groups : [{ start: 0, count: I.length, materialIndex: 0 }];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const sx = k / Math.max(1, x1 - x0), sz = k / Math.max(1, z1 - z0), n = k * k;
  const cellOf = (t) => {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    return Math.min(k - 1, Math.max(0, Math.floor(((P[a] + P[b] + P[c]) / 3 - x0) * sx))) + k * Math.min(k - 1, Math.max(0, Math.floor(((P[a + 2] + P[b + 2] + P[c + 2]) / 3 - z0) * sz)));
  };
  // (counted first, then filled: a typed array per cell, its groups in the same order as the whole's)
  const count = groups.map(() => new Uint32Array(n)), total = new Uint32Array(n);
  let work = 0;
  for (let q = 0; q < groups.length; q++) { const g = groups[q]; for (let t = g.start; t < g.start + g.count; t += 3) { const c = cellOf(t); count[q][c] += 3; total[c] += 3; if ((++work & 16383) === 0) yield; } }
  const idx = Array.from(total, (v) => (v ? new Uint32Array(v) : null)), at = new Uint32Array(n);
  const box = Array.from({ length: n }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (const g of groups) for (let t = g.start; t < g.start + g.count; t += 3) {
    const c = cellOf(t), A = idx[c], B = box[c];
    for (let e = 0; e < 3; e++) {
      const v = I[t + e]; A[at[c]++] = v;
      for (let d = 0; d < 3; d++) { const q = P[v * 3 + d]; if (q < B[d]) B[d] = q; if (q > B[d + 3]) B[d + 3] = q; }
    }
    if ((++work & 16383) === 0) yield;
  }
  const out = [], F = mat.userData?.parts && geo.attributes.aFac?.array;
  for (let c = 0; c < n; c++) {
    if (!idx[c]) continue;
    const g = new THREE.BufferGeometry();
    if (F) { g.userData.kinds = byKind(idx[c], F); if ((work += idx[c].length) > 49152) { work = 0; yield; } }
    for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
    g.setIndex(new THREE.BufferAttribute(idx[c], 1));
    if (geo.groups.length) { let s = 0; groups.forEach((G, q) => { if (count[q][c]) g.addGroup(s, count[q][c], G.materialIndex); s += count[q][c]; }); }
    const B = box[c], m = new THREE.Mesh(g, mat);
    m._still = true; // (never moved in its tile: liveMatrices.js)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((B[0] + B[3]) / 2, (B[1] + B[4]) / 2, (B[2] + B[5]) / 2), Math.hypot(B[3] - B[0], B[4] - B[1], B[5] - B[2]) / 2 + pad);
    m.userData.cell = [(B[0] + B[3]) / 2, (B[2] + B[5]) / 2, Math.hypot(B[3] - B[0], B[5] - B[2]) / 2]; // (its middle and reach, plan)
    if (out.length) m.userData.cellOf = out[0];
    out.push(m);
  }
  return out;
}

// a square's triangles by the shader that draws them (facade.js), how many of each returned
function byKind(I, F) {
  const n = [0, 0, 0, 0, 0], k = new Uint8Array(I.length / 3), was = I.slice(), at = [0, 0, 0, 0, 0];
  for (let t = 0; t < k.length; t++) n[(k[t] = wallKind(F, I[t * 3]))] += 3;
  for (let i = 1; i < 5; i++) at[i] = at[i - 1] + n[i - 1];
  for (let t = 0; t < k.length; t++) { const a = at[k[t]]; at[k[t]] += 3; I[a] = was[t * 3]; I[a + 1] = was[t * 3 + 1]; I[a + 2] = was[t * 3 + 2]; }
  return n;
}

// MESHES OF ONE MATERIAL, EACH WITH POINTS OF ITS OWN, OVER ONE SET OF POINTS: then those of them in view are drawn in one call,
// like the squares below. They stay the same meshes, shown, hidden and culled each by itself. For ones whose numbers are
// still with the page and that are let go of together
export function poolMeshes(list) {
  if (list.length < 2) return;
  const G = list.map((m) => m.geometry), names = Object.keys(G[0].attributes), all = new THREE.BufferGeometry(), from = [];
  let nv = 0;
  for (const g of G) { from.push(nv); nv += g.attributes.position.count; }
  for (const k of names) {
    const a = G[0].attributes[k], A = new a.array.constructor(nv * a.itemSize);
    G.forEach((g, i) => A.set(g.attributes[k].array, from[i] * a.itemSize));
    all.setAttribute(k, new THREE.BufferAttribute(A, a.itemSize, a.normalized).onUpload(freeArray));
  }
  G.forEach((g, i) => { const I = Uint32Array.from(g.index.array, (v) => v + from[i]); for (const k of names) g.setAttribute(k, all.attributes[k]); g.setIndex(new THREE.BufferAttribute(I, 1)); });
  joinCells(list); // (what stands for all of them from afar is not wanted here)
}

// THE CELLS YOU SEE, IN ONE GO. Since joined they are all stretches of one index over the same points, so one call can draw
// however many of them are in view: this is the mesh that stands in for them while a picture is drawn (flatScene.js puts
// it in their place, patient.js draws it). It is never in the scene itself.
function many(cells, index, mats, grouped) {
  const first = cells[0], geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(first.geometry.attributes)) geo.setAttribute(name, a);
  geo.setIndex(index); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  if (grouped) for (let q = 0; q < mats; q++) geo.addGroup(0, index.count, q);
  const M = new THREE.Mesh(geo, first.material);
  M.name = 'cells'; M.frustumCulled = false; M.matrixAutoUpdate = M.matrixWorldAutoUpdate = false; M.castShadow = true;
  M._live = []; M._cast = []; M._frame = -1;
  first.geometry.addEventListener('dispose', () => geo.dispose());
  for (const m of cells) m._many = M;
}
// THE SAME CELLS AS ONE, FOR AFAR. Two dozen tiles of 25 squares each are hundreds of meshes to place, test and draw,
// and the squares only pay for themselves near you. This puts the cells' triangles one after another in a single index
// (the cells keep drawing their own stretch of it) and returns one more mesh that draws the lot, for when the tile is
// far away: show either the cells or this one. Its triangles go by material, so it takes one draw for each.
// (keep: the index stays with the page, for rays to be cast at it)
export function joinCells(cells, keep = false) {
  const first = cells[0].geometry, grouped = first.groups.length > 0;
  // (a square cut open for a station draws only the start of its index: hallCut.js)
  const drawn = (g) => Math.min(g.index.count, g.drawRange.count);
  let n = 0, mats = 1;
  for (const m of cells) { n += drawn(m.geometry); for (const g of m.geometry.groups) mats = Math.max(mats, g.materialIndex + 1); }
  const array = new Uint32Array(n), index = new THREE.BufferAttribute(array, 1), geo = new THREE.BufferGeometry(), groups = cells.map(() => []);
  let at = 0;
  for (let q = 0; q < mats; q++) {
    const from = at;
    cells.forEach((m, i) => {
      const I = m.geometry.index.array;
      for (const g of grouped ? m.geometry.groups : [{ start: 0, count: drawn(m.geometry), materialIndex: 0 }]) {
        if (g.materialIndex !== q) continue;
        array.set(I.subarray(g.start, g.start + g.count), at);
        groups[i].push({ start: at, count: g.count, materialIndex: q });
        at += g.count;
      }
    });
    if (grouped && at > from) geo.addGroup(from, at - from, q);
  }
  for (const [name, a] of Object.entries(first.attributes)) geo.setAttribute(name, a);
  geo.setIndex(index);
  geo.boundingSphere = first.boundingSphere.clone();
  cells.forEach((m, i) => {
    const g = m.geometry;
    geo.boundingSphere.union(g.boundingSphere);
    g.setIndex(index);
    if (grouped) g.groups = groups[i]; else if (groups[i].length) g.setDrawRange(groups[i][0].start, groups[i][0].count);
    m.userData.joined = true;
  });
  if (!keep) index.onUpload(freeArray);
  many(cells, index, mats, grouped);
  const all = new THREE.Mesh(geo, cells[0].material);
  all.receiveShadow = cells[0].receiveShadow; all.renderOrder = cells[0].renderOrder; all.visible = false;
  all.userData.whole = true; all.userData.cellOf = cells[0];
  return all;
}
