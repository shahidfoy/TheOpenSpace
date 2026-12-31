import * as THREE from 'three';

// BIG THINGS IN PIECES. A meadow, a hedge or all the roots of the ship as one mesh are drawn whole when any of it is in the
// picture. Here such a mesh is cut into squares of `cell` metres that share its points (only the lists of corners, or of plants, are
// new), so what is behind you costs nothing. The mesh itself stays, as the first of its pieces with the others hung under it: hide
// it, and all of it is hidden.
const like = (m, p) => { p.castShadow = m.castShadow; p.receiveShadow = m.receiveShadow; p.renderOrder = m.renderOrder; p.customDepthMaterial = m.customDepthMaterial; p.name = m.name; p.matrixAutoUpdate = false; m.add(p); return p; };
export function chop(m, cell = 14, least = 1500) {
  const g = m.geometry, P = g.attributes.position; if (!P || m.isSkinnedMesh || g.groups.length || g.morphAttributes.position) return false;
  if (m.isInstancedMesh) {
    if (!g.boundingSphere) g.computeBoundingSphere(); const by = new Map(), A = m.instanceMatrix.array, n = m.count, own = Object.entries(g.attributes).filter(([, a]) => a.isInstancedBufferAttribute); if (m.instanceMatrix.usage !== THREE.StaticDrawUsage) return false;
    for (let i = 0; i < n; i++) { const k = `${Math.floor(A[i * 16 + 12] / cell)},${Math.floor(A[i * 16 + 14] / cell)}`; (by.get(k) || by.set(k, []).get(k)).push(i); } if (by.size < 2) return false;
    const take = (a, size, L) => { const out = new a.constructor(L.length * size); L.forEach((i, j) => out.set(a.subarray(i * size, i * size + size), j * size)); return out; }, C = m.instanceColor?.array;
    [...by.values()].forEach((L, q) => {
      const h = own.length ? new THREE.BufferGeometry() : g; if (own.length) { for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(g.index); for (const [k, a] of own) h.setAttribute(k, new THREE.InstancedBufferAttribute(take(a.array, a.itemSize, L), a.itemSize, a.normalized)); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; }
      const M = take(A, 16, L), p = q ? like(m, new THREE.InstancedMesh(h, m.material, 0)) : m; if (!q) m.geometry = h;
      p.instanceMatrix = new THREE.InstancedBufferAttribute(M, 16); if (C) p.instanceColor = new THREE.InstancedBufferAttribute(take(C, 3, L), 3); p.count = L.length; p.boundingSphere = null; p.computeBoundingSphere();
    });
    return true;
  }
  const I = g.index?.array, n = I ? I.length : P.count; if (n / 3 < least) return false; const X = P.array, s = P.itemSize; if (P.isInterleavedBufferAttribute || !X?.length) return false;
  const by = new Map(); for (let t = 0; t < n; t += 3) { const a = I ? I[t] : t, k = (Math.floor(X[a * s] / cell) + 512) * 1024 + Math.floor(X[a * s + 2] / cell) + 512; let L = by.get(k); if (!L) by.set(k, (L = [])); L.push(a, I ? I[t + 1] : t + 1, I ? I[t + 2] : t + 2); } if (by.size < 2) return false;
  let q = 0; for (const L of by.values()) {
    const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(L) : new Uint16Array(L), 1));
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of L) b.expandByPoint(v.fromArray(X, i * s)); h.boundingBox = b; h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); if (g.boundingSphere) h.boundingSphere.radius += Math.max(0, m.userData.sway || 0);
    if (q++) like(m, new THREE.Mesh(h, m.material)); else m.geometry = h;
  }
  return true;
}

// RAYS AT A BIG SOLID THING (the camera feels its way round the walls so, several times a frame): asked of the few pieces of it the
// ray goes through, not of every triangle. The mesh is drawn as ever, and what it answers is the same.
const _ray = new THREE.Ray(), _inv = new THREE.Matrix4(), _at = new THREE.Vector3();
export function quickRays(m, cell = 2.5) {
  const g = m.geometry, P = g.attributes.position; if (!P || m.isInstancedMesh || m.isSkinnedMesh || Array.isArray(m.material) || g.groups.length || g.morphAttributes.position || P.isInterleavedBufferAttribute || (g.index ? g.index.count : P.count) < 900) return;
  let L = null; const whole = m.raycast;
  const cut = () => {
    const I = g.index?.array, n = I ? I.length : P.count, X = P.array, by = new Map(); L = [];
    for (let t = 0; t < n; t += 3) { const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2, k = [0, 1, 2].map((d) => Math.floor((X[a * 3 + d] + X[b * 3 + d] + X[c * 3 + d]) / 3 / cell)).join(); let q = by.get(k); if (!q) by.set(k, (q = [])); q.push(a, b, c); }
    for (const q of by.values()) { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(q); const b = (h.boundingBox = new THREE.Box3()); for (const i of q) b.expandByPoint(_at.fromArray(X, i * 3)); h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const p = new THREE.Mesh(h, m.material); p.matrixWorld = m.matrixWorld; L.push(p); }
  };
  m.raycast = (r, out) => {
    if (m.geometry !== g || P.itemSize !== 3) return whole.call(m, r, out); if (!g.boundingSphere) g.computeBoundingSphere(); _ray.copy(r.ray).applyMatrix4(_inv.copy(m.matrixWorld).invert()); if (!_ray.intersectsSphere(g.boundingSphere)) return;
    if (!L) cut(); for (const p of L) { _ray.copy(r.ray).applyMatrix4(_inv); if (!_ray.intersectsBox(p.geometry.boundingBox)) continue; p.material = m.material; const n = out.length; p.raycast(r, out); for (let i = n; i < out.length; i++) out[i].object = m; }
  };
}
