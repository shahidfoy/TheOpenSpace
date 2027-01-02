import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// SPLINTERS AND BARS: what the chests, the tear, the wards' anchors and the car parts are put together from.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// a splinter from a to b, w wide a third of the way along and drawn out from there to its point. glow: how much its point burns
export function shard(a, b, w, seed = 0, wide = 1, glow = 1) {
  const g = new THREE.OctahedronGeometry(1, 0), l = a.distanceTo(b), m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  const p = g.attributes.position, tip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); tip[i] = y > 0.5 ? glow : 0; if (Math.abs(y) < 0.5) p.setY(i, -0.34); }
  g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), seed * 2.4));
  m.compose(a.clone().lerp(b, 0.5), q, V(w * wide, l / 2, w));
  return g.applyMatrix4(m);
}
// a bent bar of a ring, from angle a to angle b, its two ends cut to a bevel
export function arc(r, a, b, w, d, steps = 4) {
  const at = [], out = [], P4 = (i) => { const t = i === 0 ? 0 : i === steps ? 1 : 0.06 + 0.88 * (i - 1) / (steps - 2), k = a + (b - a) * t, s = t === 0 || t === 1 ? 0.45 : 1, c = Math.cos(k), n = Math.sin(k); return [[r + w * s, 0], [r, d * s], [r - w * s, 0], [r, -d * s]].map(([q, z]) => [c * q, n * q, z]); };
  for (let i = 0; i <= steps; i++) at.push(P4(i));
  for (let i = 0; i < steps; i++) for (let j = 0; j < 4; j++) { const A = at[i][j], B = at[i][(j + 1) % 4], C = at[i + 1][j], D = at[i + 1][(j + 1) % 4]; out.push(...A, ...C, ...B, ...B, ...C, ...D); }
  for (const [Q, f] of [[at[0], 0], [at[steps], 1]]) for (const [x, y, z] of f ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) out.push(...Q[x], ...Q[y], ...Q[z]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}
// (aB: which corner of its facet, for the lit edges, and how near a burning point)
export const merge = (list) => {
  const g = mergeGeometries(list.flat(9).map((x) => { x = x.index ? x.toNonIndexed() : x; x.deleteAttribute('uv'); x.deleteAttribute('normal'); if (!x.attributes.tip) x.setAttribute('tip', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count), 1)); return x; }));
  g.computeVertexNormals();
  const T = g.attributes.tip, B = new Float32Array(T.count * 4);
  for (let i = 0; i < T.count; i++) { B[i * 4 + (i % 3)] = 1; B[i * 4 + 3] = T.getX(i); }
  g.deleteAttribute('tip'); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); return g;
};
