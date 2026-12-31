import * as THREE from 'three';
import { StructMesh } from './structMesh.js';

// ON THE ROOFS: what stands on every flat roof in Tokyo, so that from a deck, a high floor or the expressway the city
// isn't a field of blank slabs. Air-conditioning units in rows, ducts, a water tank on its frame, vents, an aerial, a
// hatch and its rail; a landing ring on the tall towers. Set out on the surveyed roofs' own triangles, square to each
// building's longest wall. Few pieces, instanced, one group per chunk.
const C = { unit: 0xe6e2d6, grille: 0x4b525a, frame: 0x59626a, duct: 0xb9c0c2, tank: 0xeae3cf, teal: 0x2a8f95, orange: 0xf07a35, yellow: 0xf5b916, red: 0xe5472e, white: 0xf4f3ee };
const T = [1, 0];
const PIECES = {
  ac() { const B = new StructMesh(); for (const z of [-0.62, 0.62]) { B.box(79, C.frame, [0, 0, z], T, 0.95, 0.08, 0.18); } B.box(79, C.unit, [0, 0.18, 0], T, 0.9, 0.55, 1.35); B.box(79, C.grille, [0, 1.53, 0], T, 0.7, 0.42, 0.05); for (const s of [-1, 1]) B.box(79, C.grille, [0, 0.4, s * 0.55], T, 0.72, 0.02, 0.85); return B; },
  acRow() { const B = new StructMesh(); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 1.5; B.box(79, C.unit, [x, 0.25, 0], T, 0.64, 0.6, 1.6); B.tube(79, C.grille, [x, 1.85, 0], [x, 2.0, 0], 0.46, 8); B.box(79, C.grille, [x, 0.5, 0.61], T, 0.5, 0.02, 1.0); } for (const z of [-0.5, 0.5]) B.box(79, C.frame, [0, 0, z], T, 3.1, 0.07, 0.25); B.box(79, C.duct, [0, 0.1, -0.95], T, 3.2, 0.12, 0.24); return B; },
  duct() { const B = new StructMesh(); B.box(90, C.duct, [0, 0.45, 0], T, 3.4, 0.38, 0.7); for (const x of [-2.8, 0, 2.8]) B.box(79, C.frame, [x, 0, 0], T, 0.06, 0.4, 0.45); B.box(90, C.duct, [3.4, 0, 0], T, 0.42, 0.42, 1.4); return B; },
  tank() { const B = new StructMesh(); for (const x of [-1, 1]) for (const z of [-0.8, 0.8]) B.box(79, C.frame, [x, 0, z], T, 0.07, 0.07, 1.3); B.box(79, C.frame, [0, 1.2, 0], T, 1.25, 1.0, 0.12); B.box(75, C.tank, [0, 1.32, 0], T, 1.15, 0.92, 1.9, { sd: 3 }); B.box(79, C.teal, [0, 2.2, 0], T, 1.17, 0.94, 0.16); B.tube(79, C.duct, [1.3, 0, 0.4], [1.3, 2.2, 0.4], 0.07, 6); return B; },
  vent() { const B = new StructMesh(); B.tube(79, C.duct, [0, 0, 0], [0, 0.9, 0], 0.2, 8); B.tube(79, C.frame, [0, 0.8, 0], [0, 1.2, 0], 0.32, 8); B.tube(79, C.duct, [0.9, 0, 0.3], [0.9, 0.6, 0.3], 0.14, 6); return B; },
  aerial() { const B = new StructMesh(); B.tube(79, C.frame, [0, 0, 0], [0, 5.5, 0], 0.05, 5); for (const [y, w] of [[5.2, 0.9], [4.8, 0.7], [4.4, 0.9]]) B.tube(79, C.frame, [-w, y, 0], [w, y, 0], 0.025, 4); for (const [x, z] of [[1.6, 0], [-0.8, 1.4], [-0.8, -1.4]]) B.tube(79, C.frame, [0, 3.6, 0], [x, 0, z], 0.018, 3); B.tube(96, C.red, [0, 5.5, 0], [0, 5.65, 0], 0.07, 5); return B; },
  hut() { const B = new StructMesh(); B.box(75, C.tank, [0, 0, 0], T, 1.6, 1.3, 2.5, { top: 79, topCol: C.duct, sd: 8 }); B.box(79, C.orange, [0.3, 0, 1.31], T, 0.45, 0.02, 2.0); B.box(79, C.frame, [0, 2.5, 0], T, 1.75, 1.45, 0.12); B.box(96, 0xffe9c4, [0.3, 2.2, 1.34], T, 0.25, 0.04, 0.12); return B; },
  pad() { // a landing ring: a green deck, the ring and an H, edge lights
    const B = new StructMesh(), n = 28, y = 0.32; const P = (r, i, h = y) => [Math.cos((i / n) * 6.2832) * r, h, Math.sin((i / n) * 6.2832) * r];
    for (let i = 0; i < n; i++) {
      B.poly(79, 0x4f8f78, [[0, y, 0], P(8, i), P(8, i + 1)], [0, 1, 0]); B.poly(79, C.frame, [P(8, i), P(8, i + 1), P(8, i + 1, 0), P(8, i, 0)], P(1, i + 0.5, 0));
      B.poly(79, C.yellow, [P(6.2, i, y + 0.02), P(6.8, i, y + 0.02), P(6.8, i + 1, y + 0.02), P(6.2, i + 1, y + 0.02)], [0, 1, 0]);
      if (i % 4 === 0) B.box(96, 0x6cf08a, P(7.7, i), T, 0.12, 0.12, 0.12);
    }
    for (const [x, z, a, b] of [[-1.5, 0, 0.4, 2.6], [1.5, 0, 0.4, 2.6], [0, 0, 1.5, 0.4]]) B.poly(79, C.white, [[x - a, y + 0.03, z - b], [x + a, y + 0.03, z - b], [x + a, y + 0.03, z + b], [x - a, y + 0.03, z + b]], [0, 1, 0]);
    return B;
  },
};
let geos = null;
const R0 = { ac: 1.3, acRow: 3.4, duct: 4, tank: 1.7, vent: 1.1, aerial: 1.8, hut: 2.2, pad: 9 };

// pieces: the chunk's roofs (plateauWorker roofPieces); roofAt(tris, x, z): the roof's height there, or null
// (cut(x, y, z, r): whether that roof was taken off there, for a room)
export function roofKit(pieces, roofAt, mat, seed, share = 1, cut = null) {
  if (!pieces?.length) return null;
  geos ||= Object.fromEntries(Object.entries(PIECES).map(([k, f]) => [k, f().geometry()]));
  let s = (seed * 2654435761) >>> 0 || 1;
  const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const put = new Map(Object.keys(geos).map((k) => [k, []]));
  for (const p of pieces) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0, H = p.top - p.base;
    if (H < 5 || w < 5 || d < 5) continue;
    // its longest wall gives the way everything is set out
    let L = 0, tx = 1, tz = 0, A = 0;
    const r = p.ring;
    for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], l = Math.hypot(dx, dz); A += r[i] * r[j + 1] - r[j] * r[i + 1]; if (l > L) { L = l; tx = dx / l; tz = dz / l; } }
    A = Math.abs(A) / 2;
    if (A < 30) continue;
    const taken = [], yaw = Math.atan2(-tz, tx), flat = (x, z, rad) => { // (level and on this roof all round)
      const y = roofAt(p.tris, x, z); if (y == null) return null;
      for (let k = 0; k < 8; k++) { const q = roofAt(p.tris, x + Math.cos(k * 0.785) * rad, z + Math.sin(k * 0.785) * rad); if (q == null || Math.abs(q - y) > 0.12) return null; }
      return y;
    };
    // (nothing where another, higher roof of the same block stands over it)
    const under = (x, z) => pieces.some((q) => q !== p && q.top > p.top + 0.5 && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && roofAt(q.tris, x, z) != null);
    const place = (k, tries = 14) => {
      for (let t = 0; t < tries; t++) {
        const x = p.x0 + R() * w, z = p.z0 + R() * d, rad = R0[k];
        if (taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + rad)) continue;
        const y = flat(x, z, rad); if (y == null || under(x, z) || cut?.(x, y, z, rad)) continue;
        taken.push([x, z, rad]); put.get(k).push(x, y, z, yaw + (R() < 0.75 ? 0 : Math.PI / 2)); return true;
      }
      return false;
    };
    if (H > 70 && A > 420) place('pad', 30);
    const n = Math.min(16, Math.round((A / 48) * share));
    if (A > 90) place('hut');
    if (R() < 0.6) place('tank');
    for (let i = 0; i < n; i++) { const q = R(); place(A > 220 && q < 0.42 ? 'acRow' : q < 0.62 ? 'ac' : q < 0.76 && A > 160 ? 'duct' : q < 0.93 ? 'vent' : 'aerial'); }
  }
  const g = new THREE.Group(); g.name = 'plateau-roofkit';
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (const [k, a] of put) {
    if (!a.length) continue;
    const m = new THREE.InstancedMesh(geos[k], mat, a.length / 4);
    for (let i = 0; i < a.length; i += 4) m.setMatrixAt(i / 4, M.compose(v.set(a[i], a[i + 1] - 0.03, a[i + 2]), Q.setFromAxisAngle(up, a[i + 3]), one));
    m.computeBoundingSphere(); m.boundingSphere.radius += 5; m.receiveShadow = true; m.name = `roof:${k}`;
    g.add(m);
  }
  return g;
}
