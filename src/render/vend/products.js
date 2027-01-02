import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { packedNormals } from '../lean.js';
import { uvOf } from './sheet.js';

// WHAT A MACHINE SELLS, as things: bottles and cans turned on a lathe with their labels round them, a rice ball in its film, a
// bag of crisps blown up tight. In metres, each on its foot, its front to +z. The machines are filled with them (machine.js) and
// the panel you buy from shows pictures of the same ones (scripts/vend-lab). Everything is painted from one sheet (sheet.js).

// shapes put together in one geometry: where, which way, its place on the sheet, its colour (a shade), and whether it keeps it
export class Shape {
  // low: for the distance, without its rounded edges
  constructor(low = false) { this.low = low; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.base = []; this.idx = []; }
  // uv: a cell's name, [u0, v0, u1, v1], or 'own' (geo's, in cell). shade: of its colour. tint: takes the machine's paint
  add(geo, cell, { at = [0, 0, 0], turn = 0, tip = 0, scale = 1, shade = 1, tint = false, own = false, roll = 0, shear = 0 } = {}) {
    const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv, first = this.base.length, [u0, v0, u1, v1] = uvOf(cell), k = Array.isArray(scale) ? scale : [scale, scale, scale];
    const c = Math.cos(turn), s = Math.sin(turn), ct = Math.cos(tip), st = Math.sin(tip);
    const cr = Math.cos(roll), sr = Math.sin(roll), go = (x0, y0, z) => { const X = x0 + y0 * shear, x = X * cr - y0 * sr, y = X * sr + y0 * cr, Y = y * ct - z * st, Z = y * st + z * ct; return [x * c + Z * s, Y, -x * s + Z * c]; };
    for (let i = 0; i < P.count; i++) {
      const p = go(P.getX(i) * k[0], P.getY(i) * k[1], P.getZ(i) * k[2]), n = go(N.getX(i) / k[0], N.getY(i) / k[1], N.getZ(i) / k[2]), l = Math.hypot(...n) || 1;
      this.pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); this.nor.push(n[0] / l, n[1] / l, n[2] / l); const f = own && T ? [T.getX(i), T.getY(i)] : [0.5, 0.5];
      this.uv.push(u0 + (u1 - u0) * f[0], v0 + (v1 - v0) * f[1]); this.col.push(shade); this.base.push(tint ? 0 : 1);
    }
    const I = geo.index; if (I) for (let i = 0; i < I.count; i++) this.idx.push(first + I.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(first + i);
    geo.dispose(); return this;
  }
  box(x0, x1, y0, y1, z0, z1, cell, o = {}) { const w = x1 - x0, h = y1 - y0, d = z1 - z0; return this.add(o.r && !this.low ? new RoundedBoxGeometry(w, h, d, o.seg || 1, o.r) : new THREE.BoxGeometry(w, h, d), cell, { ...o, at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }); }
  // a printed plate facing +z, leaning back by tip
  plate(x0, x1, y0, y1, z, cell, o = {}) { return this.add(new THREE.PlaneGeometry(x1 - x0, y1 - y0), cell, { ...o, own: true, at: [(x0 + x1) / 2, (y0 + y1) / 2, z] }); }
  geometry() {
    // (28 bytes a corner, each corner once: as plain numbers, three to a triangle, a machine was four times as much)
    const g = new THREE.BufferGeometry(), n = this.base.length, uv = new Uint16Array(n * 2), col = new Uint8Array(n * 3), base = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { uv[i * 2] = Math.round(this.uv[i * 2] * 65535); uv[i * 2 + 1] = Math.round(this.uv[i * 2 + 1] * 65535); col.fill(Math.round(this.col[i] * 255), i * 3, i * 3 + 3); base[i * 4] = this.base[i] * 255; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', packedNormals(this.nor)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setAttribute('aBase', new THREE.BufferAttribute(base, 4, true)); g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// a profile [radius, y] turned round; half: only the side you see. A label goes round the front half once
function turned(pts, n, half) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), half ? Math.max(4, n >> 1) : n, half ? -Math.PI / 2 : -Math.PI, half ? Math.PI : Math.PI * 2), T = g.attributes.uv, y0 = pts[0][1], y1 = pts[pts.length - 1][1], P = g.attributes.position;
  for (let i = 0; i < T.count; i++) { const u = half ? T.getX(i) : T.getX(i) * 2 - 0.5; T.setXY(i, u < 0 ? -u : u > 1 ? 2 - u : u, (P.getY(i) - y0) / (y1 - y0 || 1)); }
  return g;
}
const BOTTLE = (liquid, cap) => [[[[0, 0], [0.026, 0], [0.031, 0.004], [0.032, 0.012], [0.03, 0.03], [0.032, 0.05]], liquid], [[[0.0328, 0.05], [0.0328, 0.125]], null], [[[0.032, 0.125], [0.031, 0.14], [0.025, 0.162], [0.0145, 0.18], [0.013, 0.188]], liquid], [[[0.0155, 0.187], [0.016, 0.189], [0.016, 0.206], [0.0145, 0.209], [0, 0.209]], cap]];
const CAN = (h, lid = 'silver') => [[[[0, 0], [0.024, 0], [0.027, 0.003], [0.0325, 0.011]], 'steel'], [[[0.033, 0.011], [0.033, h - 0.011]], null], [[[0.0325, h - 0.011], [0.0275, h - 0.003], [0.027, h], [0.0255, h], [0.025, h - 0.003], [0, h - 0.003]], lid]];
export const TURNED = { water: BOTTLE('aqua', 'blue'), tea: BOTTLE('green', 'cream'), soda: BOTTLE('mint', 'red'), apple: CAN(0.122), beer: CAN(0.168, 'gold'), coffee: CAN(0.108, 'gold') };
export const HIGH = { water: 0.209, tea: 0.209, soda: 0.209, apple: 0.122, beer: 0.168, coffee: 0.108, onigiri: 0.1, melonpan: 0.1, choco: 0.15, crisps: 0.19 };

const WIDE = { water: 0.064, tea: 0.064, soda: 0.064, apple: 0.066, beer: 0.066, coffee: 0.066, onigiri: 0.09, melonpan: 0.1, choco: 0.075, crisps: 0.12 };

// a bag blown up: flat and crimped at its two ends, fat in the middle
function bag(w, h, d, n) {
  const g = new THREE.PlaneGeometry(1, 1, n, n + 2), b = new THREE.PlaneGeometry(1, 1, n, n + 2).rotateY(Math.PI), out = [];
  for (const [q, s] of [[g, 1], [b, -1]]) { const P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 2, y = P.getY(i) * 2, e = Math.max(0, 1 - Math.abs(y) ** 6), f = Math.sqrt(Math.max(0, 1 - x * x)) * Math.sqrt(Math.max(0, 1 - (y / 0.94) ** 2)); P.setXYZ(i, (x * w * (0.94 + 0.06 * (1 - e))) / 2 * (1 - 0.06 * f), (y * h) / 2 + h / 2, s * d * f * 0.5 + (s * 0.001)); } q.computeVertexNormals(); out.push(q); }
  return out;
}
const TRI = (r, s = 1) => { const q = new THREE.Shape(), P = [90, 210, 330].map((a) => [Math.cos((a * Math.PI) / 180) * 0.047 * s, Math.sin((a * Math.PI) / 180) * 0.047 * s]); P.forEach((p, i) => { const a = P[(i + 2) % 3], b = P[(i + 1) % 3], m = (o) => [p[0] + (o[0] - p[0]) * r, p[1] + (o[1] - p[1]) * r]; q[i ? 'lineTo' : 'moveTo'](...m(a)); q.quadraticCurveTo(p[0], p[1], ...m(b)); }); q.closePath(); return q; };

// one of them into S. n: how round; half: no back to it (it stands in a machine)
export function product(S, id, { at = [0, 0, 0], n = 12, half = true, turn = 0, scale = 1 } = {}) {
  const o = { at, turn, scale };
  if (S.low) { const h = HIGH[id], w = WIDE[id] / 2, L = TURNED[id]; if (L) S.add(new THREE.PlaneGeometry(w * 1.5, h).translate(0, h / 2, 0.02), L[0][1] === 'steel' ? id : L[0][1], { ...o, own: L[0][1] === 'steel' }); if (!L || L[0][1] !== 'steel') S.add(new THREE.PlaneGeometry(w * 2, L ? 0.075 : h).translate(0, L ? 0.0875 : h / 2, 0.022), id === 'melonpan' ? 'bread' : id === 'onigiri' ? 'rice' : id, { ...o, own: true }); return S; } // (from across the street)
  const A = (dx, dy, dz) => [at[0] + dx * scale, at[1] + dy * scale, at[2] + dz * scale];
  if (TURNED[id]) { for (const [pts, sw] of TURNED[id]) S.add(turned(pts, n, half), sw || id, { ...o, own: !sw }); return S; }
  if (id === 'crisps') { for (const b of bag(0.125, 0.19, 0.058, Math.max(3, n >> 2))) S.add(b, 'crisps', { ...o, own: true }); return S; }
  if (id === 'choco') { S.add(new RoundedBoxGeometry(0.075, 0.15, 0.014, 1, 0.003).translate(0, 0.075, 0), 'wine', o); S.add(new THREE.PlaneGeometry(0.073, 0.148).translate(0, 0.075, 0.0073), 'choco', { ...o, own: true }); return S; }
  if (id === 'melonpan') {
    S.add(new THREE.SphereGeometry(0.052, n, Math.max(5, n >> 1)), 'bread', { at: A(0, 0.05, 0), turn, scale: [scale, scale * 0.94, scale * 0.6] });
    for (const a of n > 20 ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.4, 0, 0.4]) for (const t of [0.785, -0.785]) { const r = Math.sqrt(1 - a * a) * 0.0525; S.add(new THREE.TorusGeometry(r, 0.0016, n > 20 ? 6 : 3, n > 20 ? 30 : 8, Math.PI).rotateX(Math.PI / 2).translate(0, a * 0.0525, 0).rotateZ(t), 'crust', { at: A(0, 0.05, 0), turn, scale: [scale, scale * 0.94, scale * 0.6] }); }
    S.add(new THREE.PlaneGeometry(0.05, 0.034), 'melonpan', { ...o, at: A(0, 0.028, 0.037), own: true, tip: 0.35 }); return S;
  }
  // (the rice ball: rice, its sheet of seaweed round the foot, the sticker on the film)
  const ext = (s, d) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.007, bevelSegments: n > 20 ? 5 : 1, curveSegments: n > 20 ? 14 : 3 }).translate(0, 0.0285, -d / 2);
  S.add(ext(TRI(0.3), 0.022), 'rice', o); S.add(new RoundedBoxGeometry(0.056, 0.036, 0.0385, n > 20 ? 4 : 1, 0.005).translate(0, 0.0165, 0), 'nori', o);
  S.add(new THREE.PlaneGeometry(0.03, 0.042).translate(0, 0.05, 0.0196), 'onigiri', { ...o, own: true }); return S;
}
