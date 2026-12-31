import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// WHAT THE VEHICLES MADE HERE ARE BUILT OF (the bicycle, the jet ski, the skateboard): tubes, turned pieces and skins drawn
// over a row of ribs, gathered by the piece that moves and the surface it has, so each piece is only a few meshes.

const V = (p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]));

// a tube through some points; r: its radius, or [radius at the start, at the end]; flat: how thick it is against how wide
export function tube(points, r, { sides = 10, steps = null, flat = 1, caps = true } = {}) {
  const P = points.map(V), curve = P.length === 2 ? new THREE.LineCurve3(P[0], P[1]) : new THREE.CatmullRomCurve3(P, false, 'centripetal');
  const n = steps ?? (P.length === 2 ? 1 : (P.length - 1) * 6), F = curve.computeFrenetFrames(n), pos = [], idx = [], at = (k) => (Array.isArray(r) ? r[0] + (r[1] - r[0]) * k : r);
  const c = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, c); const R = at(i / n), N = F.normals[i], B = F.binormals[i];
    for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R * flat; pos.push(c.x + N.x * x + B.x * y, c.y + N.y * x + B.y * y, c.z + N.z * x + B.z * y); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const out = [g];
  if (caps) for (const e of [0, 1]) { curve.getPointAt(e, c); const q = [c.x, c.y, c.z], ix = []; for (let j = 0; j < sides; j++) { const o = (e * n * sides + j) * 3; q.push(pos[o], pos[o + 1], pos[o + 2]); const a = 1 + j, b = 1 + ((j + 1) % sides); ix.push(0, ...(e ? [a, b] : [b, a])); } const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); k.setIndex(ix); out.push(k); }
  for (const o of out) o.computeVertexNormals();
  return out.length > 1 ? mergeGeometries(out) : g;
}

// a skin over ribs: rows of points, every row as long as the next. (Wound so that a row running left to right, with the rows
// going forward, faces up; turn: the other way. face: the way it is to face on the whole, found out by itself.) Smooth all over: two skins meet in an edge
export function skin(rows, { turn = false, ends = false, face = null } = {}) {
  if (face) { // (the areas of its first turn, added up)
    let d = 0; const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[0].length; j++) { const p = rows[i][j], q = rows[i][j + 1], r = rows[i + 1][j], t = rows[i + 1][j + 1]; a.set(t[0] - p[0], t[1] - p[1], t[2] - p[2]); b.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]); d += n.crossVectors(a, b).dot(V(face)); }
    turn = d < 0;
  }
  const m = rows[0].length, pos = rows.flat(2), idx = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(...(turn ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (!ends) return g;
  const out = [g];
  for (const e of [0, rows.length - 1]) { const R = rows[e], c = [0, 1, 2].map((k) => R.reduce((s, p) => s + p[k], 0) / m), q = [...c, ...R.flat()], ix = []; for (let j = 0; j + 1 < m; j++) ix.push(0, ...((e === 0) !== turn ? [j + 2, j + 1] : [j + 1, j + 2])); const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); k.setIndex(ix); k.computeVertexNormals(); out.push(k); }
  return mergeGeometries(out);
}

// a value along a line, through given points and never over or under them: [[at, value], ...]
export function along(keys) {
  const X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]), n = X.length, d = [], m = [];
  for (let i = 0; i + 1 < n; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1];
    let i = 0; while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, u = t * t, w = u * t;
    return Y[i] * (2 * w - 3 * u + 1) + h * m[i] * (w - 2 * u + t) + Y[i + 1] * (3 * u - 2 * w) + h * m[i + 1] * (w - u);
  };
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const turned = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// THE PIECES. add(node, surface, geometry, colour, place): node: the piece that moves; surface: 'paint' | 'chrome' | 'trim' | 'rubber' | a light's name
export class Parts {
  constructor() { this.nodes = {}; }
  add(node, surface, geo, colour = 0xffffff, { at = [0, 0, 0], turn = [0, 0, 0], size = null } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const M = new THREE.Matrix4().compose(V(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), size ? V(size) : new THREE.Vector3(1, 1, 1)); g.applyMatrix4(M);
    const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); ((this.nodes[node] ||= {})[surface] ||= []).push(g); return this;
  }
  // both sides: f(side), side 1 on the right and -1 on the left
  both(f) { f(1); f(-1); return this; }
  merged() { const out = {}; for (const [n, S] of Object.entries(this.nodes)) { out[n] = {}; for (const [s, l] of Object.entries(S)) out[n][s] = mergeGeometries(l); } return out; }
}
// its pieces as groups of meshes: geos (Parts.merged), mats: a material for each surface
export function pieces(geos, mats) {
  const out = {}; for (const [n, S] of Object.entries(geos)) { const g = (out[n] = new THREE.Group()); g.name = n; for (const [s, geo] of Object.entries(S)) { const m = new THREE.Mesh(geo, mats(s)); m.castShadow = m.receiveShadow = true; g.add(m); } }
  return out;
}
