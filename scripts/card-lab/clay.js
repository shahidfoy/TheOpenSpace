// THE SCULPTOR'S KIT for the creatures: bodies modelled from soft forms run together (sculpt), long forms swept along a curve
// (tube: necks, tails, horns, locks of mane, feathers), and the patterns drawn on them (scales, belly plates, bands)
import * as THREE from 'three';
import { flat } from './toon.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// ---- forms, as how far a point is outside them
export const ball = (c, r) => { const [x, y, z] = c, [a, b, d] = Array.isArray(r) ? r : [r, r, r]; return (X, Y, Z) => { const u = (X - x) / a, v = (Y - y) / b, w = (Z - z) / d, k = Math.hypot(u, v, w), g = Math.hypot(u / a, v / b, w / d); return g < 1e-6 ? -Math.min(a, b, d) : k * (k - 1) / g; }; };
export const limb = (a, b, r0, r1 = r0) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (X, Y, Z) => { const x = X - a[0], y = Y - a[1], z = Z - a[2], t = clamp((x * d[0] + y * d[1] + z * d[2]) / L); return Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) - (r0 + (r1 - r0) * t); }; };
export const join = (k, ...F) => (X, Y, Z) => { let d = F[0](X, Y, Z); for (let i = 1; i < F.length; i++) { const e = F[i](X, Y, Z), h = clamp(0.5 + 0.5 * (e - d) / k); d = e + (d - e) * h - k * h * (1 - h); } return d; };
export const less = (k, f, ...G) => (X, Y, Z) => { let d = f(X, Y, Z); for (const g of G) { const e = -g(X, Y, Z), h = clamp(0.5 - 0.5 * (d - e) / k); d = d + (e - d) * h + k * h * (1 - h); } return d; };
export const both = (f) => (X, Y, Z) => Math.min(f(X, Y, Z), f(-X, Y, Z));
// a skin over a form, n cells to its longest side
export function sculpt(f, lo, hi, n, mat) {
  const s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / n, N = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / s) + 1), [a, b, c] = N, D = new Float32Array(a * b * c), at = (i, j, k) => i + a * (j + b * k);
  for (let k = 0; k < c; k++) for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) D[at(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const id = new Int32Array(a * b * c).fill(-1), P = [], Q = [], I = [], e = s * 0.5;
  for (let k = 0; k < c - 1; k++) for (let j = 0; j < b - 1; j++) for (let i = 0; i < a - 1; i++) {
    let x = 0, y = 0, z = 0, m = 0; const q = [0, 1, 2, 3, 4, 5, 6, 7].map((u) => D[at(i + (u & 1), j + ((u >> 1) & 1), k + (u >> 2))]), inn = q.filter((v) => v < 0).length; if (!inn || inn === 8) continue;
    for (const [u, v] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if (q[u] < 0 !== q[v] < 0) { const t = q[u] / (q[u] - q[v]); x += (u & 1) + ((v & 1) - (u & 1)) * t; y += ((u >> 1) & 1) + (((v >> 1) & 1) - ((u >> 1) & 1)) * t; z += (u >> 2) + ((v >> 2) - (u >> 2)) * t; m++; }
    const X = lo[0] + (i + x / m) * s, Y = lo[1] + (j + y / m) * s, Z = lo[2] + (k + z / m) * s; id[at(i, j, k)] = P.length / 3; P.push(X, Y, Z); const nx = f(X + e, Y, Z) - f(X - e, Y, Z), ny = f(X, Y + e, Z) - f(X, Y - e, Z), nz = f(X, Y, Z + e) - f(X, Y, Z - e), L = Math.hypot(nx, ny, nz) || 1; Q.push(nx / L, ny / L, nz / L);
  }
  const face = (p, q, r, t, fl) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; fl ? I.push(p, r, q, q, r, t) : I.push(p, q, r, q, t, r); };
  for (let k = 1; k < c - 1; k++) for (let j = 1; j < b - 1; j++) for (let i = 1; i < a - 1; i++) { const d = D[at(i, j, k)] < 0; if (d !== D[at(i + 1, j, k)] < 0) face(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !d); if (d !== D[at(i, j + 1, k)] < 0) face(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], d); if (d !== D[at(i, j, k + 1)] < 0) face(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return mesh(g, mat);
}
export const mesh = (g, mat) => { const m = new THREE.Mesh(g, typeof mat === 'string' ? flat(mat) : mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
// ---- long forms. P: points; r(t) → [half its width, half its height]; up: which way its back looks (a vector, or (t) → one)
export function tube(P, r, mat, { n = 90, m = 20, up = V(0, 1, 0), rep = [1, 1], off = [0, 0], curve = null } = {}) {
  const C = curve || new THREE.CatmullRomCurve3(P, false, 'centripetal'), L = C.getLength(), p = [], u = [], I = [], F = []; let last = null;
  for (let i = 0; i <= n; i++) { const t = i / n, c = C.getPointAt(t), T = C.getTangentAt(t), w = (typeof up === 'function' ? up(t) : last || up).clone(), U = w.addScaledVector(T, -w.dot(T)).normalize(), S = V().crossVectors(T, U); last = U.clone(); const [a, b] = [].concat(r(t)), h = b ?? a; F.push({ p: c, T, U, S, w: a, h });
    for (let j = 0; j <= m; j++) { const q = (j / m) * Math.PI * 2, x = Math.sin(q) * a + off[0] * a, y = Math.cos(q) * h + off[1] * h; p.push(c.x + S.x * x + U.x * y, c.y + S.y * x + U.y * y, c.z + S.z * x + U.z * y); u.push((j / m) * rep[0], t * rep[1] * (rep[2] ? L : 1)); if (i < n && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } } }
  // (its ends closed, a little rounded)
  for (const [i, s] of [[0, -1], [n, 1]]) { const f = F[i], k = p.length / 3, c = f.p.clone().addScaledVector(f.T, s * Math.min(f.w, f.h) * 0.45); p.push(c.x, c.y, c.z); u.push(0.5, i / n * rep[1]); const q = i * (m + 1); for (let j = 0; j < m; j++) s < 0 ? I.push(k, q + j + 1, q + j) : I.push(k, q + j, q + j + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(I); g.computeVertexNormals();
  { const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (m + 1), b = a + m, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const k of [a, b]) N.setXYZ(k, x / l, y / l, z / l); } }
  const o = mesh(g, mat); o.userData.F = F; o.userData.at = (t) => F[Math.round(clamp(t) * n)]; return o;
}
export const horn = (P, r, mat, o) => tube(P, (t) => r * (1 - t) ** 0.8 + 0.0015, mat, { n: 30, m: 14, ...o });
// a lock of mane, a flame, a feather: flat, widest at k of its length, and sharp at its end
export const lock = (P, w, mat, { k = 0.35, th = 0.35, root = 0.5, ...o } = {}) => tube(P, (t) => { const q = t < k ? root + (1 - root) * Math.sin((t / k) * Math.PI / 2) : Math.cos(((t - k) / (1 - k)) * Math.PI / 2) ** 0.85; return [w * q + 0.001, w * th * q + 0.001]; }, mat, { n: 34, m: 12, ...o });
// ---- what is drawn on them
const tex = (w, h, draw, rep = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const deep = (c, k = 0.42) => '#' + new THREE.Color(c).multiplyScalar(k).lerp(new THREE.Color('#2a1440'), 0.25).getHexString();
export const scales = (a, b, ink = deep(b), o = {}) => flat('#fff', { map: tex(256, 256, (g, w) => { g.fillStyle = a; g.fillRect(0, 0, w, w); for (let y = 3; y > -3; y--) for (let x = -1; x < 2; x++) { const X = x * w + (y & 1 ? w / 2 : 0) + w / 2, Y = y * w / 2; g.beginPath(); g.ellipse(X, Y, w * 0.5, w * 0.58, 0, 0, Math.PI * 2); g.fillStyle = a; g.fill(); g.save(); g.clip(); g.beginPath(); g.ellipse(X, Y - w * 0.16, w * 0.5, w * 0.58, 0, 0, Math.PI * 2); g.fillStyle = b; g.fill(); g.restore(); g.beginPath(); g.ellipse(X, Y, w * 0.5, w * 0.58, 0, 0, Math.PI); g.lineWidth = w * 0.045; g.strokeStyle = ink; g.stroke(); } }), ...o });
export const plates = (a, b, ink = deep(b, 0.5)) => flat('#fff', { map: tex(64, 256, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, h * 0.66, w, h * 0.34); g.fillStyle = ink; g.fillRect(0, h * 0.94, w, h * 0.06); }) });
// bands along its length: [[from, colour], …]; barbs: how many strokes of ink run in from its edges
export const bands = (L, { barbs = 0, ink = deep(L[0][1], 0.6), shaft = null } = {}) => flat('#fff', { map: tex(256, 1024, (g, w, h) => { for (let i = 0; i < L.length; i++) { g.fillStyle = L[i][1]; const y = L[i][0] * h; g.beginPath(); g.moveTo(0, h - y); for (let x = 0; x <= 8; x++) g.lineTo(x * w / 8, h - y + (i ? (x & 1 ? 1 : -1) * h * 0.022 : 0)); g.lineTo(w, 0); g.lineTo(0, 0); g.fill(); } if (shaft) { g.fillStyle = shaft; for (const x of [0, 0.5, 1]) g.fillRect(x * w - w * 0.022, 0, w * 0.044, h * 0.93 + 99); } g.strokeStyle = ink; g.lineWidth = 4; for (let i = 0; i < barbs; i++) { const y = h * (0.12 + 0.8 * (i + 0.5) / barbs); for (const [x, s] of [[w * 0.25, -1], [w * 0.75, 1], [w * 0.25, 1], [w * 0.75, -1]]) if ((i * 7 + x) % 3 < 1.6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * w * 0.17, y + h * 0.045); g.stroke(); } } }, false) });
export const put = (g, ...M) => { g.add(...M.flat(9).filter(Boolean)); return g; };
// set a thing at a place, looking along z with its back to up
export const aim = (o, p, z, up = V(0, 1, 0), s = 1) => { const Z = z.clone().normalize(), X = V().crossVectors(up, Z).normalize(), Y = V().crossVectors(Z, X); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); o.position.copy(p); o.scale.setScalar(s); return o; };
