import * as THREE from 'three';
import { vegKit, loadVeg } from './vegetation.js';
import * as STREET from '../../data/shibuyaGreen.js';

// CENTRAL SHIBUYA'S STREET GREEN: the kerbside trees, the clipped hedges in their stone-edged beds, the planted island
// by Hachiko and the round seats under the plaza's trees. Where each stands, and what it keeps clear of, is worked out
// beforehand against the surveyed streets (scripts/plateau/greenery.mjs); here it is built and drawn, in cells of the
// zone so that only what is near you or in view costs anything: full plants close by, light ones further off, and the
// beds and hedges not at all once they are a few pixels high.
const CELL = 90, KIND = ['zelkova', 'ginkgo', 'cherry_leaf'];
const NEAR = { ultra: 85, high: 65, medium: 45 }, LOW = 28;  // m: full plants within this of their cell
const SMALL = { ultra: 190, high: 160, medium: 120 }, FEW = 80; // m: hedges and beds
const HALF_W = 0.35, RUN = 1.2; // a bed's half width; how long a piece of hedge is as built (veg/foliage.js hedgeRun)
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const STONE = lin(0xb4aea4), SOIL = lin(0x4b3c34), WOOD = lin(0x9a6b45), BASE = lin(0x6e6a68);

const cellKey = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

// flat-shaded faces into one shape
export class Faces {
  constructor() { this.p = []; this.n = []; this.c = []; }
  quad(a, b, c, d, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const q of [a, b, c, a, c, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col); }
  }
  // a stone kerb round a strip of soil, from A to B ([x, y, z] at its two ends' middles), following the street's slope
  bed(A, B, half, h = 0.17) {
    const L = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, tx = (B[0] - A[0]) / L, tz = (B[2] - A[2]) / L, g = (B[1] - A[1]) / L, rim = 0.1;
    const P = (s, w, y) => [A[0] + tx * s - tz * w, A[1] + g * s + y, A[2] + tz * s + tx * w];
    const O = [[0, -half], [0, half], [L, half], [L, -half]], I = [[rim, -half + rim], [rim, half - rim], [L - rim, half - rim], [L - rim, -half + rim]];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      this.quad(P(...O[k], -0.12), P(...O[m], -0.12), P(...O[m], h), P(...O[k], h), STONE);
      this.quad(P(...O[k], h), P(...O[m], h), P(...I[m], h), P(...I[k], h), STONE);
    }
    this.quad(P(...I[0], h - 0.03), P(...I[1], h - 0.03), P(...I[2], h - 0.03), P(...I[3], h - 0.03), SOIL);
  }
  ring(x, y, z, r0, r1, y0, y1, col, n = 20) { // (its outside, its top and its inside)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, q = (r, t, h) => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r];
      this.quad(q(r1, b, y0), q(r1, a, y0), q(r1, a, y1), q(r1, b, y1), col);
      this.quad(q(r1, b, y1), q(r1, a, y1), q(r0, a, y1), q(r0, b, y1), col);
      if (r0 > 0) this.quad(q(r0, a, y0), q(r0, b, y0), q(r0, b, y1), q(r0, a, y1), col);
    }
  }
  mesh(mat, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); g.boundingSphere.radius += 5; // (the street bends with the Earth in the shader)
    const m = new THREE.Mesh(g, mat);
    m.name = name; m.receiveShadow = true;
    return m;
  }
}

export class ShibuyaGreen {
  // mats: plateau.js's; leaves: the plants' material; the last: what stands where (another place's: bareGround.js)
  constructor(mats, leaves, quality, { TREES, BEDS, PATCH, SEATS } = STREET) {
    this.group = new THREE.Group(); this.group.name = 'shibuya-green';
    this.cells = new Map();
    this.solids = new Map(); // cell → what stands in it, to bump into: { ring, y0, y1 }
    this.quality = quality;
    loadVeg();
    const K = vegKit();
    if (!K) return;
    const cell = (x, z) => { const k = cellKey(x, z); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = { x0: Math.floor(x / CELL) * CELL, z0: Math.floor(z / CELL) * CELL, plants: new Map(), faces: new Faces(), near: [], far: [], small: [], solids: [] })); return c; };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    // (n: which one it is, for its own shade of green)
    const plant = (sp, x, y, z, rot, sx, sy, sz, n) => { const c = cell(x, z), L = c.plants.get(sp) || c.plants.set(sp, []).get(sp), v = 0.86 + 0.22 * rnd(n, 5); L.push(M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, rot), S.set(sx, sy, sz)).toArray(), [v * (0.95 + 0.07 * rnd(n, 6)), v, v * 0.95]); };
    const solid = (x, z, ring, y0, y1) => cell(x, z).solids.push({ ring, y0, y1 });
    const square = (x, z, r) => [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r];

    TREES.forEach(([x, y, z, h, w, kind, a], i) => {
      const sp = KIND[kind], seat = a === 9, wide = h * w * (0.94 + 0.12 * rnd(i, 1));
      plant(sp, x, y + (seat ? 0.36 : a == null ? 0.1 : 0.13), z, rnd(i, 2) * 6.28, wide, h, wide, i);
      solid(x, z, square(x, z, 0.24), y - 0.3, y + 3);
      // its own square of soil, but where a bed already runs under it
      if (a != null && !seat) { const r = 0.7, tx = Math.cos(a) * r, tz = Math.sin(a) * r; cell(x, z).faces.bed([x - tx, y, z - tz], [x + tx, y, z + tz], HALF_W + 0.13, 0.12); }
    });
    BEDS.forEach(([ax, ay, az, bx, by, bz, fl], i) => {
      const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, rot = Math.atan2(-tz, tx), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      cell(mx, mz).faces.bed([ax, ay, az], [bx, by, bz], HALF_W);
      const sp = fl ? 'hedge_bloom' : 'hedge_run', n = Math.max(1, Math.round((L - 0.2) / RUN)), len = (L - 0.2) / n, tall = K[sp].h * (0.88 + 0.3 * rnd(i, 3));
      for (let k = 0; k < n; k++) {
        const t = (0.1 + (k + 0.5) * len) / L, flip = rnd(i * 31 + k, 4) < 0.5 ? Math.PI : 0;
        plant(sp, ax + (bx - ax) * t, ay + (by - ay) * t + 0.12, az + (bz - az) * t, rot + flip, K[sp].h * (len / RUN) * 1.04, tall * (0.94 + 0.12 * rnd(i * 31 + k, 8)), K[sp].h, i * 31 + k);
      }
      const ox = -tz * HALF_W, oz = tx * HALF_W;
      solid(mx, mz, [ax + ox, az + oz, bx + ox, bz + oz, bx - ox, bz - oz, ax - ox, az - oz], Math.min(ay, by) - 0.3, Math.max(ay, by) + 0.75);
    });
    PATCH.forEach(([x, y, z], i) => { const f = 0.62 + 0.3 * rnd(i, 1), sp = rnd(Math.round(x / 2.6) * 7 + Math.round(z / 3.1), 9) < 0.4 ? 'flowering' : 'scrub'; plant(sp, x, y - 0.04, z, rnd(i, 2) * 6.28, f * 1.05, f, f * 1.05, i + 900); });
    for (const [x, y, z] of SEATS) {
      const c = cell(x, z);
      c.faces.ring(x, y, z, 0.86, 1.14, -0.1, 0.34, BASE); c.faces.ring(x, y, z, 0.82, 1.32, 0.34, 0.42, WOOD); c.faces.ring(x, y, z, 0, 0.86, 0.3, 0.33, SOIL);
      for (let k = 0; k < 7; k++) plant(k % 3 ? 'scrub' : 'flowering', x + Math.cos(k * 0.9) * 0.55, y + 0.3, z + Math.sin(k * 0.9) * 0.55, k * 2.1, 0.5, 0.42, 0.5, k + 1500);
      solid(x, z, Array.from({ length: 12 }, (_, k) => [x + Math.cos(k * 0.5236) * 1.3, z + Math.sin(k * 0.5236) * 1.3]).flat(), y - 0.3, y + 0.42);
    }

    const A = new THREE.Matrix4(), C = new THREE.Color();
    for (const c of this.cells.values()) {
      for (const [sp, L] of c.plants) {
        const tree = K[sp].kind === 'tree', n = L.length / 2;
        for (const lod of ['geo', 'far']) {
          const m = new THREE.InstancedMesh(K[sp][lod], leaves, n);
          m.name = `shibuya-green:${sp}:${lod}`;
          for (let k = 0; k < n; k++) { m.setMatrixAt(k, A.fromArray(L[k * 2])); m.setColorAt(k, C.setRGB(...L[k * 2 + 1])); }
          m.receiveShadow = true; m.castShadow = lod === 'geo' && tree; m.visible = false;
          m.computeBoundingSphere(); m.boundingSphere.radius += 5;
          (lod === 'geo' ? c.near : c.far).push(m);
          if (!tree) c.small.push(m);
          this.group.add(m);
        }
      }
      if (c.faces.p.length) { const m = c.faces.mesh(mats.prop, 'shibuya-green-beds'); m.visible = false; c.beds = m; this.group.add(m); }
      if (c.solids.length) this.solids.set(cellKey(c.x0 + 1, c.z0 + 1), c.solids);
      c.plants = c.faces = null;
    }
  }

  // you at the zone's (px, pz)
  update(px, pz) {
    const near = NEAR[this.quality] ?? LOW, small = SMALL[this.quality] ?? FEW;
    for (const c of this.cells.values()) {
      const d = Math.hypot(Math.max(0, c.x0 - px, px - c.x0 - CELL), Math.max(0, c.z0 - pz, pz - c.z0 - CELL)), s = (d < near ? 2 : 0) + (d < small ? 1 : 0);
      if (s === c.state) continue;
      c.state = s;
      for (const m of c.near) m.visible = d < near;
      for (const m of c.far) m.visible = d >= near;
      if (d >= small) for (const m of c.small) m.visible = false;
      if (c.beds) c.beds.visible = d < small;
    }
  }
  // what of it stands within r of the zone's (x, z)
  solidsNear(x, z, r, visit) {
    const e = r + 6; // (a bed reaches past its cell's edge)
    for (let i = Math.floor((x - e) / CELL); i <= Math.floor((x + e) / CELL); i++) for (let j = Math.floor((z - e) / CELL); j <= Math.floor((z + e) / CELL); j++) for (const S of this.solids.get(i + ',' + j) || []) visit(S);
  }
}
