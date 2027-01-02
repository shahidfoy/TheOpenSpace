import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

// AS MUCH SHAPE AS THE EYE CAN SEE. The street furniture and the pieces on the walls come in cells of 400 m, and a cell on
// screen drew every bicycle in it, the ones round three corners and behind your back too, each down to its spokes: two
// million triangles a frame at the Scramble. Here a kit piece has up to three plainer shapes made from its own (their
// triangles only: they share its points), and each one standing in the street is drawn with the plainest that is off by
// less than about a pixel from where you are, or not at all when it is out of the picture or only a few pixels tall.
// All of a kind go in one draw for each shape, however many cells they stand in.
//
//   const T = new KitTiers(parent);  T.take(instancedMesh)  its pieces are ours now (the mesh itself is not drawn again)
//   T.changed(instancedMesh)         its pieces have been set out anew (facadeKit.js, as you walk)
//   sortKit(camera, renderer)        before each picture: earthView.js, the scene's onBeforeRender
const ERR = [0.012, 0.045, 0.14]; // (m: how far a plainer shape may lie from the real one)
const TURN = Math.cos(6 * Math.PI / 180), SIDE = 9 * Math.PI / 180; // sorted again when you have turned this far; and what is kept past the picture's edge meanwhile
const STEP = 1.5, REACH = 30, SHADE = 165; // m: sorted again when you have moved this far; looked for again; how far off a piece out of the picture still casts its shadow into it
const all = new Set();
let ready = false;
MeshoptSimplifier.ready.then(() => { ready = true; }, () => {});

// one point for each corner that is the same in every way (the kit's shapes come with three to a triangle)
export function weld(geo) {
  const A = Object.entries(geo.attributes), n = geo.attributes.position.count;
  if (geo.index || A.some(([, a]) => a.isInterleavedBufferAttribute)) { // (its points are its own already)
    const g = new THREE.BufferGeometry(); for (const [k, a] of A) g.setAttribute(k, a);
    return { index: geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i), geo: g };
  }
  const W = A.reduce((s, [, a]) => s + a.itemSize, 0), K = new Int32Array(n * W);
  for (let i = 0; i < n; i++) { let o = i * W; for (const [, a] of A) for (let k = 0; k < a.itemSize; k++) K[o++] = Math.round(a.array[i * a.itemSize + k] * 8192); }
  let cap = 16; while (cap < n * 2) cap *= 2;
  const slot = new Int32Array(cap).fill(-1), index = new Uint32Array(n), from = [];
  for (let i = 0; i < n; i++) {
    let h = 0; for (let k = 0; k < W; k++) h = Math.imul(h ^ K[i * W + k], 16777619) + (h >>> 13);
    for (h &= cap - 1; ; h = (h + 1) & (cap - 1)) {
      const s = slot[h];
      if (s < 0) { slot[h] = from.length; index[i] = from.length; from.push(i); break; }
      const j = from[s]; let k = 0; while (k < W && K[i * W + k] === K[j * W + k]) k++;
      if (k === W) { index[i] = s; break; }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a] of A) {
    const v = new a.array.constructor(from.length * a.itemSize);
    from.forEach((i, s) => { for (let k = 0; k < a.itemSize; k++) v[s * a.itemSize + k] = a.array[i * a.itemSize + k]; });
    g.setAttribute(name, new THREE.BufferAttribute(v, a.itemSize, a.normalized));
  }
  return { index, geo: g };
}

// a shape's tiers: [{ geo, err }], the real one first
const made = new WeakMap();
export function tiersOf(src) {
  let T = made.get(src);
  if (T) return T;
  const w = weld(src), P = w.geo.attributes, n = P.position.count, base = w.geo;
  const withIndex = (I) => { const g = new THREE.BufferGeometry(); for (const k in P) g.setAttribute(k, P[k]); g.setIndex(new THREE.BufferAttribute(n > 65535 ? I : Uint16Array.from(I), 1)); return g; };
  T = [{ geo: withIndex(w.index), err: 0 }];
  if (ready && w.index.length > 60 && !P.aSt && // (aSt, the built structures': boxes already, and each face says what it is made of)
     P.position.array instanceof Float32Array) {
    // (its colours and the way it faces count too: a red stripe does not run into the white beside it)
    const C = P.color, N = P.normal, at = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { if (N) { at[i * 6] = N.getX(i); at[i * 6 + 1] = N.getY(i); at[i * 6 + 2] = N.getZ(i); } if (C) { at[i * 6 + 3] = C.getX(i); at[i * 6 + 4] = C.getY(i); at[i * 6 + 5] = C.getZ(i); } }
    let last = w.index.length;
    for (const e of ERR) {
      let err = e;
      const near = e < 0.02, k = near ? 0.004 : 0.002;
      let [I] = MeshoptSimplifier.simplifyWithAttributes(w.index, P.position.array, 3, at, 6, [k, k, k, e, e, e], null, 0, e, ['ErrorAbsolute', 'Prune']);
      if (e > 0.1 && I.length > 72) { const [J, off] = MeshoptSimplifier.simplifySloppy(w.index, P.position.array, 3, null, Math.max(36, Math.floor(I.length / 9) * 3), 0.2); if (J.length && J.length < I.length * 0.7 && off <= 0.2) I = J, err = Math.max(e, off); }
      if (!I.length || I.length > last * 0.75) continue; // (not worth a draw of its own)
      last = I.length;
      T.push({ geo: withIndex(I), err });
    }
  }
  base.computeBoundingSphere();
  const S = base.boundingSphere;
  T.radius = S.radius; T.mid = S.center.clone();
  if (ready) made.set(src, T);
  return T;
}

const _inv = new THREE.Matrix4(), _cm = new THREE.Matrix4();
// WHERE NO TREE STANDS for now: circles in the scene's metres (a mission's tear pulls them out of the ground, or the one who
// comes through it stood hidden in a fir). Shrubs and grass stay. Gives back what puts the trees up again
const bare = new Set();
export function clearTrees(x, z, r) { const c = { x, z, r }, again = () => { for (const T of all) T.changed(); }; bare.add(c); again(); return () => { bare.delete(c); again(); }; }
// (a piece may be stretched along the wall: a ledge is as long as its building. And a plant is as big as its scale says)
const size = (M, o) => Math.sqrt(Math.max(M[o] * M[o] + M[o + 1] * M[o + 1] + M[o + 2] * M[o + 2], M[o + 4] * M[o + 4] + M[o + 5] * M[o + 5] + M[o + 6] * M[o + 6], M[o + 8] * M[o + 8] + M[o + 9] * M[o + 9] + M[o + 10] * M[o + 10]));
class Pool {
  // plain: { geo, from }: a plainer shape of its own (a plant's), drawn from so far off (m), in place of ones made here
  constructor(owner, mesh, plain) {
    this.owner = owner; this.src = []; this.mat = mesh.material; this.cast = mesh.castShadow; this.tint = !!mesh.instanceColor; this.name = mesh.name; this.receive = mesh.receiveShadow;
    if (plain) {
      const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      this.T = [{ geo: g, err: 0 }, { geo: plain.geo, from: plain.from }]; this.T.radius = g.boundingSphere.radius; this.T.mid = g.boundingSphere.center.clone();
    } else this.T = tiersOf(mesh.geometry);
    this.draw = this.T.map(() => null); this.near = null;
    this.lit = /glow/i.test(mesh.name); this.tree = !!mesh.userData.veg && !mesh.userData.small;
  }
  // a tier's own instances, grown as they are needed
  room(k, n) {
    let m = this.draw[k];
    if (m && m.instanceMatrix.count >= n) return m;
    let cap = 32; while (cap < n) cap *= 2;
    if (m) { m.removeFromParent(); m.dispose(); }
    m = this.draw[k] = new THREE.InstancedMesh(this.T[k].geo, this.mat, cap);
    m.name = `${this.name}~${k}`; m.frustumCulled = false; m.castShadow = this.cast && !this.T[k].from; // (a plant's plain shape is only for the distance)
    m.receiveShadow = this.receive; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (this.tint) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.matrixAutoUpdate = false; m.matrixWorld.copy(this.owner.parent.matrixWorld);
    this.owner.group.add(m);
    return m;
  }
  // which of them are within reach of (x, z) at all: gone through now and then, the short list at each sorting
  // (cap: as far as anything goes; reach: how far for each metre of its size)
  gather(x, z, cap, reach) {
    const out = [], W = this.owner.parent.matrixWorld.elements, B = this.tree ? [...bare].map((c) => [c.x - W[12], c.z - W[14], c.r * c.r]) : [];
    for (const s of this.src) {
      const M = s.instanceMatrix.array, n = s.count;
      for (let i = 0, o = 0; i < n; i++, o += 16) {
        const dx = M[o + 12] - x, dz = M[o + 14] - z, d2 = dx * dx + dz * dz;
        if (d2 > (cap + REACH) ** 2 || (M[o] === 0 && M[o + 1] === 0 && M[o + 2] === 0) || d2 > (Math.min(cap, reach * size(M, o)) + REACH) ** 2) continue; // (one of no size: cut out of the surveyed city)
        if (B.length && B.some((c) => (M[o + 12] - c[0]) ** 2 + (M[o + 14] - c[1]) ** 2 < c[2])) continue;
        out.push(s, i);
      }
    }
    this.near = out;
  }
}

// MANY SHAPES IN ONE DRAW. A shopping street has a hundred kinds of thing in it, each in two or three shapes, a few of each:
// that was a draw for every shape, a quarter of all the draws at Hachiko. Kinds of one plain material are kept in one
// buffer, and drawn with one call that says which part of it to draw for which piece (three's batching: a piece's place
// and tint come out of two textures, by its number). Turning round only sends the list of numbers again.
const PLAIN = /^(osm|plt)-prop$/, OWN = new Set(['position', 'normal', 'color', 'aBase']);
const fits = (mesh) => {
  const g = mesh.geometry, m = mesh.material, A = g.attributes;
  return PLAIN.test(m.name || '') && !m.map && m.vertexColors && A.position && A.normal && A.color?.itemSize === 3
    && Object.entries(A).every(([k, a]) => !a.isInstancedBufferAttribute && !a.isInterleavedBufferAttribute && (OWN.has(k) || !/^a[A-Z]/.test(k)));
};
class Batch extends THREE.Mesh {
  constructor(owner, P) {
    super(new THREE.BufferGeometry(), batched(P.mat));
    this.isBatchedMesh = true; this.name = `${P.name}~all`; this.pools = [];
    this.castShadow = P.cast; this.receiveShadow = P.receive; this.frustumCulled = false; this.visible = false;
    this._multiDrawStarts = new Int32Array(0); this._multiDrawCounts = new Int32Array(0); this._multiDrawCount = 0;
    this._matricesTexture = this._indirectTexture = this._colorsTexture = null;
    this.boundingSphere = new THREE.Sphere(); this.matrixAutoUpdate = false; this.ids = 0; this.stale = true;
    owner.group.add(this);
  }
  // all its kinds' shapes, end to end: each kind's points once, and the triangles of each of its tiers
  build() {
    let nv = 0, ni = 0;
    for (const P of this.pools) { nv += P.T[0].geo.attributes.position.count; for (const t of P.T) ni += t.geo.index.count; }
    const at = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), color: new Float32Array(nv * 3), aBase: new Float32Array(nv) };
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), B = index.BYTES_PER_ELEMENT;
    let v = 0, w = 0;
    for (const P of this.pools) {
      const A = P.T[0].geo.attributes, n = A.position.count;
      for (const k of ['position', 'normal', 'color']) { const a = A[k], o = at[k]; for (let i = 0; i < n; i++) { o[(v + i) * 3] = a.getX(i); o[(v + i) * 3 + 1] = a.getY(i); o[(v + i) * 3 + 2] = a.getZ(i); } }
      if (A.aBase) for (let i = 0; i < n; i++) at.aBase[v + i] = A.aBase.getX(i);
      P.part = P.T.map(({ geo }) => { const I = geo.index.array, s = w; for (let i = 0; i < I.length; i++) index[w++] = I[i] + v; return [s * B, I.length]; });
      v += n;
    }
    this.geometry.dispose();
    const g = this.geometry = new THREE.BufferGeometry();
    for (const k in at) g.setAttribute(k, new THREE.BufferAttribute(at[k], k === 'aBase' ? 1 : 3));
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = this.boundingSphere;
    this.stale = false;
  }
  // the places and tints of every piece within reach (P.near), numbered in that order
  place() {
    let n = 0; for (const P of this.pools) { P.first = n; n += P.near.length / 2; }
    if (n > this.ids || !this._matricesTexture) {
      let cap = 64; while (cap < n) cap *= 2;
      this.drop(); this.ids = cap;
      const tex = (texels, Arr, f, t) => { const s = Math.ceil(Math.sqrt(texels) / 4) * 4, x = new THREE.DataTexture(new Arr(s * s * (f === THREE.RedIntegerFormat ? 1 : 4)), s, s, f, t); return x; };
      this._matricesTexture = tex(cap * 4, Float32Array, THREE.RGBAFormat, THREE.FloatType);
      this._colorsTexture = tex(cap, Float32Array, THREE.RGBAFormat, THREE.FloatType);
      this._indirectTexture = tex(cap, Uint32Array, THREE.RedIntegerFormat, THREE.UnsignedIntType);
      this._multiDrawStarts = new Int32Array(cap); this._multiDrawCounts = new Int32Array(cap);
    }
    const M = this._matricesTexture.image.data, C = this._colorsTexture.image.data;
    let i = 0;
    for (const P of this.pools) for (let q = 0; q < P.near.length; q += 2, i++) {
      const s = P.near[q], j = P.near[q + 1], m = s.instanceMatrix.array, c = s.instanceColor?.array;
      for (let e = 0; e < 16; e++) M[i * 16 + e] = m[j * 16 + e];
      C[i * 4] = c ? c[j * 3] : 1; C[i * 4 + 1] = c ? c[j * 3 + 1] : 1; C[i * 4 + 2] = c ? c[j * 3 + 2] : 1; C[i * 4 + 3] = 1;
    }
    this._matricesTexture.needsUpdate = this._colorsTexture.needsUpdate = true;
  }
  put(P, q, k) { const n = this._multiDrawCount++, p = P.part[k]; this._multiDrawStarts[n] = p[0]; this._multiDrawCounts[n] = p[1]; this._indirectTexture.image.data[n] = P.first + q; }
  done(parent) { this.visible = this._multiDrawCount > 0; if (!this.visible) return; this._indirectTexture.needsUpdate = true; this.matrixWorld.copy(parent.matrixWorld); }
  drop() { for (const k of ['_matricesTexture', '_colorsTexture', '_indirectTexture']) { this[k]?.dispose(); this[k] = null; } }
  dispose() { this.drop(); this.geometry.dispose(); this.removeFromParent(); }
}
// (the same material under a name of its own: drawn now in this way and now in that, its shader was looked up at every change)
const twins = new WeakMap();
let twinId = 0;
function batched(mat) {
  let m = twins.get(mat);
  if (!m) {
    m = Object.create(mat, { id: { value: 1e6 + twinId++ }, uuid: { value: THREE.MathUtils.generateUUID() }, userData: { value: { ...mat.userData } }, _listeners: { value: {}, writable: true } });
    twins.set(mat, m);
  }
  return m;
}

const FOLD = 9000, corners = (g) => (g.index || g.attributes.position).count; // (three thousand triangles: about what a draw costs a phone)
export class KitTiers {
  // far: how far off they are drawn at most (m), in place of the setting's own
  constructor(parent, { far = 0 } = {}) {
    this.parent = parent; this.far = far; this.pools = new Map(); this.batches = new Map(); this.at = null; this.all = null; this.dirty = false;
    this.group = new THREE.Group(); this.group.name = 'kit-tiers'; this.group.matrixAutoUpdate = false;
    parent.add(this.group);
    all.add(this);
  }
  take(mesh, plain = null) {
    const k = mesh.name + '|' + mesh.material.uuid;
    let P = this.pools.get(k);
    if (!P) {
      this.pools.set(k, (P = new Pool(this, mesh, plain)));
      if (!plain && fits(mesh)) {
        const b = `${mesh.material.uuid}|${P.cast}|${P.receive}`;
        let B = this.batches.get(b);
        if (!B) this.batches.set(b, (B = new Batch(this, P)));
        B.pools.push(P); B.stale = true; P.batch = B;
      }
    }
    P.src.push(mesh); this.dirty = true;
    mesh.removeFromParent();
  }
  // one shape near you and the other from so many metres off
  takePair(near, far, from) { this.take(near, { geo: far.geometry, from }); far.removeFromParent(); far.dispose(); }
  changed() { this.dirty = true; }
  dispose() {
    all.delete(this);
    for (const P of this.pools.values()) { for (const m of P.draw) m?.dispose(); for (const s of P.src) s.dispose(); }
    for (const B of this.batches.values()) B.dispose();
    this.batches.clear(); this.pools.clear(); this.group.removeFromParent();
  }

  // cam: the camera of the picture about to be drawn; px: pixels to a radian; far, small, tol: SEEN below
  sort(cam, px, S, shade) {
    let o = this.parent, seen = true; for (; o; o = o.parent) if (!o.visible) { seen = false; break; }
    if (!seen || !this.pools.size) return;
    // the camera in the parent's own metres (so a scene that moves under you is no movement here)
    _cm.multiplyMatrices(_inv.copy(this.parent.matrixWorld).invert(), cam.matrixWorld);
    const E = _cm.elements, x = E[12], y = E[13], z = E[14], A = this.at, pe = cam.projectionMatrix.elements;
    if (A && !this.dirty && Math.abs(px / A.px - 1) < 0.03 && Math.abs(pe[0] / A.fx - 1) < 0.03 && A.shade === shade && A.S === S
      && (A.x - x) ** 2 + (A.y - y) ** 2 + (A.z - z) ** 2 < STEP * STEP && A.ax * E[8] + A.ay * E[9] + A.az * E[10] > TURN && A.ux * E[4] + A.uy * E[5] + A.uz * E[6] > TURN) return;
    this.at = { x, y, z, ax: E[8], ay: E[9], az: E[10], ux: E[4], uy: E[5], uz: E[6], px, fx: pe[0], shade, S };
    const G = this.all, again = this.dirty || !G || G.S !== S || px > G.px * 1.05 || (G.x - x) ** 2 + (G.z - z) ** 2 > (REACH - STEP) ** 2;
    if (again) this.all = { x, z, S, px };
    this.dirty = false;
    // the picture's four sides, opened a little: a point is in it if across < away * t + its reach / the side's cosine
    const hx = Math.min(1.45, Math.atan(1 / pe[0]) + SIDE), hy = Math.min(1.45, Math.atan(1 / pe[5]) + SIDE), tx = Math.tan(hx), ty = Math.tan(hy), cx = 1 / Math.cos(hx), cy = 1 / Math.cos(hy);
    if (again) for (const P of this.pools.values()) P.gather(x, z, this.far || S.far, ((P.T.radius * 2 * px) / S.least) * (P.lit ? 1.6 : 1));
    for (const B of this.batches.values()) { if (B.stale) B.build(); if (again) B.place(); B._multiDrawCount = 0; }
    for (const P of this.pools.values()) {
      const T = P.T, r = T.radius, far = this.far || S.far, reach = (r * 2 * px / S.least) * (P.lit ? 1.6 : 1); // (what is lit is seen from further)
      const L = P.near, K = T.length, to = T.map((_, k) => (k + 1 < K ? T[k + 1].from ?? (T[k + 1].err * px) / S.tol : Infinity)), n = new Array(K).fill(0);
      if (!L.length) { for (const m of P.draw) if (m) { m.count = 0; m.visible = false; } continue; }
      const pick = P.pick && P.pick.length >= L.length / 2 ? P.pick : (P.pick = new Uint8Array(L.length));
      for (let q = 0; q < L.length; q += 2) {
        const M = L[q].instanceMatrix.array, i = L[q + 1] * 16, dx = M[i + 12] - x, dy = M[i + 13] + T.mid.y * M[i + 5] - y, dz = M[i + 14] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const big = size(M, i), R = (r + Math.hypot(T.mid.x, T.mid.z)) * big + STEP;
        let k = 255;
        if (d < far && d < reach * big) {
          const w = -(dx * E[8] + dy * E[9] + dz * E[10]), u = Math.abs(dx * E[0] + dy * E[1] + dz * E[2]), v = Math.abs(dx * E[4] + dy * E[5] + dz * E[6]);
          if ((w > -R && u < w * tx + R * cx && v < w * ty + R * cy) || (shade && P.cast && d < SHADE && w > -R - r * big * 6 && u < Math.max(0, w) * tx + (R + r * big * 6) * cx)) { k = 0; while (T[k + 1]?.from ? d > to[k] : d - R > to[k] * big) k++; n[k]++; }
        }
        pick[q >> 1] = k;
      }
      if (P.batch) { for (let q = 0; q < L.length >> 1; q++) if (pick[q] !== 255) P.batch.put(P, q, pick[q]); continue; }
      // (a handful in a plainer shape are drawn with the finer ones, when that is cheaper than a draw of their own)
      for (let k = K - 1; k > 0; k--) {
        if (!n[k]) continue;
        let j = k - 1; while (j >= 0 && !n[j]) j--;
        if (j < 0 || n[k] * (corners(T[j].geo) - corners(T[k].geo)) > FOLD) continue;
        n[j] += n[k]; n[k] = 0;
        for (let q = 0; q < L.length >> 1; q++) if (pick[q] === k) pick[q] = j;
      }
      for (let k = 0; k < K; k++) {
        if (!n[k]) { const m = P.draw[k]; if (m) { m.count = 0; m.visible = false; } continue; }
        const m = P.room(k, n[k]), D = m.instanceMatrix.array, F = m.instanceColor?.array;
        let c = 0;
        for (let q = 0; q < L.length; q += 2) {
          if (pick[q >> 1] !== k) continue;
          const s = L[q], i = L[q + 1] * 16, M = s.instanceMatrix.array;
          for (let e = 0; e < 16; e++) D[c * 16 + e] = M[i + e];
          if (F) { const C = s.instanceColor.array, j = L[q + 1] * 3; F[c * 3] = C[j]; F[c * 3 + 1] = C[j + 1]; F[c * 3 + 2] = C[j + 2]; }
          c++;
        }
        m.count = c; m.visible = true; m.matrixWorld.copy(this.parent.matrixWorld); // (hidden until now, it was not kept up: liveMatrices.js)
        for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, c * w); a.needsUpdate = true; }
      }
    }
    for (const B of this.batches.values()) B.done(this.parent);
  }
}

// how far they are drawn (m), the fewest pixels tall a thing may be, and how many pixels a plainer shape may be off
const SEEN = { ultra: { far: 700, least: 2.5, tol: 0.7 }, high: { far: 430, least: 3.5, tol: 0.9 }, medium: { far: 330, least: 4.5, tol: 1.2 }, mobile: { far: 240, least: 5, tol: 1.3 }, low: { far: 240, least: 6, tol: 1.5 } };
const _v = new THREE.Vector2();
const EASED = [1, 2].map((e) => ({ far: 240 - 40 * e, least: 5 + 2.5 * e, tol: 1.3 + 0.4 * e })); // (a phone that cannot keep up: pixelBudget.js)
export function sortKit(cam, renderer, quality, shade, ease = 0) {
  if (!cam.isPerspectiveCamera || !all.size) return;
  // (measured on a fixed height for the setting, not the resolution of the moment: that goes up and down with the frame rate)
  const px = (Math.min(1080, renderer.getSize(_v).y) * cam.projectionMatrix.elements[5]) / 2;
  for (const T of all) T.sort(cam, px, EASED[ease - 1] || SEEN[quality] || SEEN.high, shade);
}

// a built group of street furniture (streetProps.js buildKit): its kit pieces taken over, and its plants
export function tierKit(g) {
  const T = new KitTiers(g), L = [];
  for (const cg of g.children) if (cg.userData.cell) for (const m of cg.children) if (m.isInstancedMesh && (m.userData.veg || !m.userData.lod)) L.push(m);
  // (a plant comes as a pair, the full one and the one for the distance: a cell of 200 m drew the full ones to its far side)
  L.forEach((m, i) => { if (!m.userData.veg) T.take(m, m.userData.plain); else if (m.userData.lod === 'near') T.takePair(m, L[i + 1], m.userData.lodD < 30 ? m.userData.lodD + 20 : Math.max(110, m.userData.lodD + 40)); });
  g.userData.tiers = T;
  return T;
}
