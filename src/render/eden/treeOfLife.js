import * as THREE from 'three';
import { lean } from '../lean.js';
import { Builder, foliageStd } from '../veg/foliage.js';
import { SLOT } from '../veg/atlas.js';
import { LIFE } from './life.js';
import { addRoots, clearRoots } from './rootField.js';
import { Brush, INK, painted } from './wilds.js';
import { C, FALLS, Y, at, ground, RIBS, turn } from './grounds.js';

// THE TREE OF LIFE: twenty-eight metres of it, standing on the rock in the middle of the garden. Its trunk is many stems
// grown into one, turning as they climb; vines as thick as a man are wound round it, eight great boughs carry a crown of cherry
// blossom thirty-five metres across, and its roots go down over the rock, across the floor, up the walls and into the ship. Light
// moves slowly up through its bark. wood() makes any limb of it, here and in the other rooms (roots.js).

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export { LIFE };

// ---------------------------------------------------------------- wood
// a shape under construction: rings of points along a line, each as far out as `wide(angle, t)` says
export class Wood {
  constructor() { this.dry = false; this.p = []; this.n = []; this.uv = []; this.v = []; this.i = []; }
  // pts: [{ p, r }] along it; vein: how much light runs in it; wide: (angle, 0..1 along) → times the radius
  limb(pts, { sides = 10, per = 4, vein = 1, wide = null, tip = true } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => q.p), false, 'centripetal'), n = Math.max(2, Math.round((pts.length - 1) * per)), k = sides + 1, base = this.p.length / 3;
    const R = (t) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), q = f - i, s = q * q * (3 - 2 * q); return pts[i].r + (pts[i + 1].r - pts[i].r) * s; };
    // (centripetal: its parameter runs evenly over the points, as the radii do)
    let prev = curve.getPoint(0), T = curve.getTangent(0), side = Math.abs(T.y) < 0.9 ? V(0, 1, 0).cross(T).normalize() : V(1, 0, 0).cross(T).normalize(), len = 0; const round = Math.max(2, Math.round(Math.max(...pts.map((q) => q.r)) * 5));
    const ring = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t); T = curve.getTangent(t); side.addScaledVector(T, -side.dot(T)).normalize();
      const up = T.clone().cross(side), r = R(t); len += p.distanceTo(prev); prev = p;
      for (let j = 0; j < k; j++) { const a = (j / sides) * Math.PI * 2, w = r * (wide ? wide(a, t) : 1), q = p.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(up, Math.sin(a) * w); ring.push(q); this.p.push(q.x, q.y, q.z); this.uv.push((j / sides) * round, len); this.v.push(vein * (tip ? 1 - Math.max(0, t - 0.75) * 3 : 1), this.dry ? -r : r); } // (dry: walked past, so hardly any moss)
    }
    // (its normals from the points themselves, joined over the seam)
    const g = (i, j) => ring[Math.min(n, Math.max(0, i)) * k + (((j % sides) + sides) % sides)];
    for (let i = 0; i <= n; i++) for (let j = 0; j < k; j++) { const u = g(i, j + 1).clone().sub(g(i, j - 1)), v = g(i + 1, j).clone().sub(g(i - 1, j)), q = u.cross(v).normalize(); this.n.push(q.x, q.y, q.z); }
    for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = base + i * k + j, b = a + 1, c = a + k, d = c + 1; this.i.push(a, b, c, b, d, c); }
    // (and its ends are closed, rounded over: a limb is never a hollow pipe)
    for (const end of [0, n]) {
      const r = R(end / n); if (r < 0.03) continue; const o = curve.getPoint(end / n), out = curve.getTangent(end / n).multiplyScalar(end ? 1 : -1), rows = [], uv = (end * k + base) * 2;
      for (const [s, h] of [[1, 0], [0.8, 0.32], [0.45, 0.52], [0, 0.6]]) { rows.push(this.p.length / 3); for (let j = 0; j < k; j++) { const e = ring[end * k + j].clone().sub(o), q = o.clone().addScaledVector(e, s).addScaledVector(out, h * r), m = e.normalize().multiplyScalar(s).addScaledVector(out, 1.05 - s * 0.75).normalize(); this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.uv.push(this.uv[uv + j * 2] * (0.35 + 0.65 * s), this.uv[uv + 1] + h * r * (end ? 1 : -1)); this.v.push(0, this.dry ? -r : r); } }
      for (let i = 0; i < 3; i++) for (let j = 0; j < sides; j++) { const a = rows[i] + j, b = a + 1, c = rows[i + 1] + j, d = c + 1; if (end) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d); }
    }
    return this;
  }
  get count() { return this.p.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aVein', new THREE.Float32BufferAttribute(this.v, 2));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
  mesh(mat = barkMat()) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
const NOISE = `float b1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float b2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(b1(i), b1(i + vec2(1,0)), f.x), mix(b1(i + vec2(0,1)), b1(i + vec2(1,1)), f.x), f.y); }`;
let bark = null;
// deep furrows running along the grain, moss where rain would lie, and the veins: threads of blue light that part and meet,
// with a slow brightness travelling up them
export function barkMat() {
  if (bark) return bark;
  const m = (bark = new THREE.MeshStandardMaterial({ color: 0x94806a, roughness: 0.86, metalness: 0 }));
  m.name = 'eden-bark';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: LIFE.uT, uGlow: LIFE.uGlow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aVein; varying vec2 vB, vVe; varying vec3 vWn, vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvB = uv; vVe = aVein; vWn = mat3(modelMatrix) * objectNormal; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vB, vVe; varying vec3 vWn, vAt; uniform float uT, uGlow; ${NOISE}
      float furrow(vec2 q){ q.x += (b2(q * vec2(0.9, 0.5)) - 0.5) * 1.5; q *= vec2(1.5, 1.4); float a = abs(b2(q * vec2(2.6, 0.55)) - 0.5) * 2.0, b = abs(b2(q * vec2(6.3, 1.7) + 7.0) - 0.5) * 2.0, c = abs(b2(q * vec2(15.0, 5.0) + 3.0) - 0.5) * 2.0; return smoothstep(0.0, 0.42, a) * 0.52 + smoothstep(0.0, 0.5, b) * 0.28 + smoothstep(0.0, 0.6, c) * 0.13 + b2(q * vec2(40.0, 22.0)) * 0.07; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float near = 1.0 / (1.0 + pow(max(length(fwidth(vB)) * 3.0, 0.0), 2.0)), fu = furrow(vB); vec3 wn = normalize(vWn);
      float mo = smoothstep(0.52, 0.98, wn.y * 0.75 + b2(vAt.xz * 1.7 + vAt.y * 0.6) * 0.55 + (fu - 0.5) * 0.35 + smoothstep(0.5, -3.5, vAt.y) * 0.25) * smoothstep(9.0, 1.2, vAt.y) * (vVe.y < 0.0 ? smoothstep(0.42, 0.66, b2(vAt.xz * 2.3 + 5.0)) * 0.7 : 1.0);
      diffuseColor.rgb *= mix(0.34, 1.22, fu) * mix(vec3(0.92, 0.96, 1.0), vec3(1.08, 1.0, 0.9), b2(vB * vec2(0.9, 0.2) + 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.025, 0.055, 0.012), vec3(0.125, 0.205, 0.045), b2(vAt.xz * 23.0 + vAt.y * 17.0) * 0.45 + b2(vAt.xz * 5.0) * 0.25 + fu * 0.3), mo * 0.88);
      // the veins keep to the furrows
      float wx = vB.x + (b2(vec2(vB.x * 0.5, vB.y * 0.28)) - 0.5) * 2.1 + (b2(vB * vec2(1.4, 0.9) + 11.0) - 0.5) * 0.5, li = abs(fract(wx * 0.52) - 0.5), w0 = 0.012 + fwidth(wx) * 0.35;
      float ve = smoothstep(w0 + 0.018, w0 * 0.4, li) * smoothstep(0.16, 0.42, b2(vec2(floor(wx * 0.52) * 3.7, vB.y * 0.16 - uT * 0.02))) * vVe.x * (1.0 - mo * 0.55);
      float halo = smoothstep(0.17, 0.0, li) * vVe.x * smoothstep(0.14, 0.5, b2(vec2(floor(wx * 0.52) * 3.7, vB.y * 0.16 - uT * 0.02))) * (1.0 - mo * 0.7), pulse = 0.45 + 0.75 * pow(0.5 + 0.5 * sin(vB.y * 0.55 - uT * 0.9 + floor(wx * 0.52) * 2.1), 3.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.98, mo);')
      .replace('#include <normal_fragment_maps>', `{ vec3 dx = dFdx(vAt), dy = dFdy(vAt), Nw = normalize(vWn); vec3 r1 = cross(dy, Nw), r2 = cross(Nw, dx); float det = dot(dx, r1); float h = fu * 0.09 * min(1.0, abs(vVe.y) * 2.0) * near;
        vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); normal = normalize((viewMatrix * vec4(abs(det) * Nw - gr, 0.0)).xyz) * (gl_FrontFacing ? 1.0 : -1.0); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += (mix(vec3(0.16, 0.62, 1.0), vec3(0.45, 1.0, 0.86), b2(vB * vec2(0.3, 0.1))) * ve * 2.3 + vec3(0.05, 0.28, 0.5) * halo * 0.5) * pulse * uGlow;');
  };
  m.customProgramCacheKey = () => 'eden-bark';
  return m;
}

// ---------------------------------------------------------------- leaves the sun comes through
export function sunlit(opts = {}, k = 1) {
  const m = foliageStd(opts), was = m.onBeforeCompile; m.userData.uTime = LIFE.uT;
  m.onBeforeCompile = (s) => {
    was(s); s.uniforms.uTime = LIFE.uT; s.uniforms.uSun = LIFE.uSun; s.uniforms.uThin = { value: k };
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCr = (modelMatrix * vec4(transformed, 1.0)).xyz;').replace('void main() {', 'varying vec3 vCr;\nvoid main() {');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vCr; uniform vec3 uSun; uniform float uThin;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 E = normalize(vCr - cameraPosition); float thru = pow(max(0.0, dot(E, uSun)), 2.5), open = smoothstep(0.3, 0.95, vLeaf.r);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.2, 1.1, 0.45) * (0.10 + open * open * 0.36 + open * thru * 1.7) * uThin; }`);
  };
  m.customProgramCacheKey = () => 'eden-sunlit';
  return m;
}

// blossom: rose to coral, with a paler sort among it (shade, light)

const BLUSH = [['#e79ab8', '#fff6f8', 1], ['#de7ba6', '#ffe0ea', 1], ['#cf5790', '#ffbdd4', 1], ['#b83a77', '#ff94bd', 1]];
// → { group, top, lanterns, update(t), show(n) }
export function treeOfLife(S) {
  const R = seeded(77), W = new Wood(), small = lean() , P = new Brush(78), G = new THREE.Group(); G.name = 'tree-of-life'; G.position.set(C[0], 0, C[1]); S.add(G);
  // ---- the trunk: an old cherry's, several stems wrung into one like rope, leaning first one way and then the other, with
  // burls on it, a hollow where a limb was lost, and the stump of another
  const spine = (y) => { const h = Math.max(0, y - 7), q = Math.min(1, h / 9); return V(0.5 * Math.sin(y * 0.42) - q * q * 2.6, y, 0.42 * Math.sin(y * 0.33 + 1) - 0.33 + 2.2 * Math.sin(q * 2.4) * q); };
  const YS = [-1, 0.8, 2.6, 4.6, 6.8, 9, 11, 12.8, 14.6, 16.4], RS = [2.7, 2.42, 2.05, 1.86, 1.78, 1.72, 1.62, 1.4, 1.1, 0.74], KNOT = [[0.6, 0.3, 0.34, 0.09], [2.9, 0.44, 0.3, 0.07], [4.4, 0.23, 0.42, 0.08], [5.3, 0.58, 0.3, 0.06], [1.7, 0.62, 0.32, 0.06], [3.7, 0.74, 0.3, 0.05], [5.95, 0.36, -0.4, 0.05]];
  const wide = (a, t) => { const foot = Math.max(0, 1 - t / 0.3), q = a + t * 4.6, l = Math.abs(Math.sin(q * 3)), m = Math.abs(Math.sin(q * 2 + 1.1 + t * 2)); let w = 0.86 + 0.26 * l ** 1.3 + 0.16 * m ** 2 + foot * foot * (0.25 + 0.6 * l) + 0.03 * Math.sin(q * 13 - t * 9); for (const [ka, kt, h, s] of KNOT) { const d = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)); w += h * Math.exp(-((d * d) / 0.16 + ((t - kt) ** 2) / (s * s * 0.6))); } return w; };
  W.limb(YS.map((y, i) => ({ p: spine(y), r: RS[i] })), { sides: small ? 52 : 112, per: small ? 4 : 8, vein: 0.8, wide, tip: false }); const foot = W.i.length;
  const stub = (y, a, l, r) => { const c = spine(y), d = V(Math.cos(a), 0.75, Math.sin(a)).normalize(); W.limb([[0.6, 1.3], [1.6, 1], [2.1 + l * 0.6, 0.86], [2.1 + l, 0.8], [2.14 + l, 0.45], [2.05 + l, 0.06]].map(([q, k]) => ({ p: c.clone().addScaledVector(d, q), r: r * k })), { sides: 12, per: 3, vein: 0, wide: (q, t) => 1 + 0.1 * Math.sin(q * 5 + t * 4) }); }; stub(5.4, 2.6, 0.9, 0.55); stub(10.4, 5.2, 0.6, 0.34);
  // ---- roots and old stems wound up it
  for (let k = 0; k < (small ? 4 : 7); k++) { const a0 = k * 2.1 + R(), way = k % 3 ? 1 : -1, pts = [], top = 5 + R() * 7, turns = (0.3 + R() * 0.45) * way, r = 0.16 + R() * 0.24; for (let i = 0; i <= 10; i++) { const t = i / 10, y = 0.5 + t * top, a = a0 + t * turns * 6.28 + 0.12 * Math.sin(i * 2.3 + k), c = spine(y), q = (y < 5 ? 2.2 + (5 - y) ** 2 * 0.06 : 1.98) + 0.12 * Math.sin(i * 2 + k); pts.push({ p: V(c.x + Math.cos(a) * q, y, c.z + Math.sin(a) * q), r: r * (1.2 - t * 0.8) }); } W.limb(pts, { sides: 8, per: 3, vein: 0.6, wide: (q, t) => 1 + 0.12 * Math.sin(q * 2 + t * 14) }); }
  // ---- the limbs: each goes its own crooked way, turning sharply where a branch leaves it, and so do its branches and theirs;
  // the blossom sits at the ends in separate balls, so the wood and the sky show all through the crown
  const CC = V(-1, 17.5, 1), heads = [], rv = () => V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2);
  const inside = (p) => { const d = Math.hypot(p.x, p.z); if (d > 18.5) { p.x *= 18.5 / d; p.z *= 18.5 / d; } p.y = Math.min(p.y, 28.4 - Math.max(0, d - 7) ** 2 * 0.045); p.y = Math.max(p.y, d < 9 ? 12.4 : 10.8); return p; };
  const bough = (from, dir, r, len, lv, lift) => {
    const n = [6, 5, 4][lv], pts = [{ p: from.clone(), r }], kids = [], d = dir.clone().normalize(); let p = from.clone(), turnv = rv().cross(d).normalize();
    for (let i = 1; i <= n; i++) { const t = i / n; turnv.addScaledVector(rv(), 0.35).addScaledVector(d, -turnv.dot(d)).normalize(); d.addScaledVector(turnv, (i % 2 ? 1 : -1) * [0.33, 0.5, 0.6][lv]).add(V(0, lift, 0)).normalize(); const e = d.clone(); p = inside(p.clone().addScaledVector(d, (len / n) * (0.8 + R() * 0.4))); pts.push({ p: p.clone(), r: r * (1 - t * 0.68) * (i % 2 ? 1.08 : 0.94) }); if (lv < 2 && i >= (lv ? 1 : 2)) kids.push([p.clone(), turnv.clone().multiplyScalar(i % 2 ? 1 : -1).addScaledVector(e, 0.55).add(V(0, 0.12, 0)), r * (1 - t * 0.68), i]); if (lv === 2 && i === 3 && R() < 0.6) heads.push({ c: p.clone().add(V(0, 0.15, 0)), r: 0.62 + R() * 0.4 }); if (lv === 1 && i === 4 && R() < 0.5) heads.push({ c: p.clone().add(V(0, 0.45, 0)), r: 0.7 + R() * 0.4 }); }
    W.limb(pts, { sides: small ? [9, 6, 4][lv] : [16, 8, 5][lv], per: [5, 3, 2][lv], vein: [0.8, 0.35, 0][lv], wide: lv ? null : (q, t) => 1 + 0.13 * Math.sin(q * 3 + t * 9) + 0.08 * Math.sin(q * 5 - t * 17) }); heads.push({ c: pts.at(-1).p.clone(), r: [1.25, 1.1, 0.95][lv] + R() * 0.35 });
    for (const [q, e, rr, i] of kids) for (let j = 0; j < (lv === 0 && i % 2 ? 2 : 1); j++) bough(q, j ? e.clone().multiplyScalar(-0.75).addScaledVector(d, 0.7).addScaledVector(rv(), 0.4) : e, rr * [0.66, 0.6][lv], lv ? 1.9 + R() * 1.7 : len * (0.4 + R() * 0.16) * (1.1 - i * 0.04), lv + 1, lv ? (R() - 0.55) * 0.3 : lift * 0.6 + 0.03);
  };
  // (height it leaves the trunk at, which way, how steeply, how thick, how long, how far it rises: the great low ones reach out
  // over the entrance and the falls)
  for (const [y, a, up, r, l, lift] of [[10.4, 0.35, 0.2, 1.0, 16, 0.02], [11.2, 2.3, 0.3, 0.86, 14.5, 0.03], [10.9, 4.3, 0.24, 0.92, 15.5, 0.02], [12.6, 5.5, 0.5, 0.8, 13.5, 0.05], [12.9, 1.35, 0.55, 0.78, 13, 0.06], [13.4, 3.35, 0.55, 0.74, 13, 0.06], [15.2, 0.1, 0.95, 0.62, 10.5, 0.08], [15.6, 2.6, 1.05, 0.6, 10.5, 0.08], [16.0, 4.7, 1.0, 0.6, 10.5, 0.08], [16.3, 1.6, 2.6, 0.56, 9.5, 0.08]]) { const c = spine(y); bough(c, V(Math.cos(a), up, Math.sin(a)), r, l, 0, lift); }
  // the blossom: from the end of every branch twigs go out, each its own way, a little weighed down, and along each stand sprigs in
  // flower, thicker toward its tip. Whole branches run paler or deeper than their neighbours; here and there young leaves show, and
  // everywhere between there is air. Lit as one crown, not as so many balls: a sprig takes the light of the side of the tree it is on
  const tw = small ? 3 : 7, sp = small ? 4 : 7;
  heads.forEach((h, i) => { if (small && i % 3 === 2) return; const out = h.c.clone().sub(CC).normalize(), mood = 0.5 + 0.5 * Math.sin(h.c.x * 0.7 + h.c.y * 0.9 + 1) * Math.cos(h.c.z * 0.6 - h.c.y * 0.4);
    for (let j = 0; j < tw; j++) { const d = out.clone().multiplyScalar(0.55).addScaledVector(rv(), 1.05).add(V(0, 0.12, 0)).normalize(), l = h.r * (1.0 + R() * 1.25), bend = rv().multiplyScalar(0.3), at = (t) => h.c.clone().addScaledVector(d, l * t).addScaledVector(bend, l * t * t).add(V(0, -0.32 * l * t * t, 0));
      P.ink('#2a1a18', '#8a6656').tube([0, 0.33, 0.68, 1].map(at), (t) => 0.034 * (1 - t * 0.8) + 0.004, 3, (t) => 0.1 + t * 0.15);
      for (let q = 0; q < sp; q++) { const t = 0.18 + 0.86 * ((q + R() * 0.8) / sp), p = at(t).addScaledVector(rv(), 0.17), N = p.clone().sub(CC).normalize().add(V(0, 0.35, 0)).addScaledVector(rv(), 0.32).normalize(), f = rv().addScaledVector(out, 0.5).normalize(), deep = mood + (R() - 0.5) * 0.7, tip = t > 0.86, cell = R() < 0.09 ? 'young' : tip && R() < 0.6 ? 'sprig2' : R() < 0.5 ? 'sprig0' : 'sprig1', inner = Math.min(1, Math.max(0, (p.distanceTo(CC) - 4) / 9));
        P.ink(...BLUSH[deep < 0.22 ? 0 : deep < 0.5 ? 1 : deep < 0.8 ? 2 : 3]).card(p, f, (cell === 'young' ? 0.42 : 0.66 + R() * 0.3) * (small ? 1.75 : 1), cell, (R() - 0.5) * 2.4 + Math.atan2(d.x, d.y) * 0.4, N, (0.7 + 0.3 * inner) * (0.88 + R() * 0.12), 0.26); } } });

  // (where one walks round the tree, and at the foot of its stair, the great ones run half buried, low enough to step over)
  // ---- the roots: over the rock, across the floor or through the water, up the wall
  const gy = (x, z) => ground(C[0] + x, C[1] + z);
  const rootsFrom = W.i.length;
  for (let k = 0; k < 18; k++) {
    let a0 = ((k + 0.3 * R()) / 18) * 360; for (const f of FALLS) { const d = turn(a0, f.a); if (Math.abs(d) < 19) a0 = f.a + (d < 0 ? -19 : 19); } const big = k % 3 === 0, far = big ? 24.35 : 7.2 + R() * 1.6, pts = [], r0 = big ? 0.6 : 0.34 + R() * 0.2; let a = a0, off_ = 0; const drift = (R() - 0.5) * (big ? 16 : 10);
    pts.push({ p: V(Math.cos(a0 * 0.01745) * 1.7, 2.4 - (big ? 0 : 0.7), Math.sin(a0 * 0.01745) * 1.7), r: r0 * 1.1 });
    for (let r = 2.9; r < far; r += 0.95) { const t = (r - 2.9) / (far - 2.9); off_ = off_ * 0.86 + (R() - 0.5) * Math.min(11, 62 / r) * (R() < 0.2 ? 1.7 : 1); a = a0 + drift * Math.sin(t * 2.6) + off_; const x = Math.cos(a * 0.01745) * r, z = Math.sin(a * 0.01745) * r, rr = r0 * (1 - Math.min(1, (r - 2.9) / 9) * 0.5 - t * 0.2) * (0.78 + R() * 0.44); if (r > 9 && gy(x, z) > -1) break; let y = Math.max(gy(x, z), -4.35) + rr * (r > 10.5 ? -0.25 : r > 9.4 ? 0.1 : 0.5) + (r < 4 ? (4 - r) * 0.5 : 0); if (r > 6.6 && r < 9.8) y += 0.12; if (r < 7.9) y -= Math.max(0, rr * 1.5 - 0.42) * Math.max(Math.min(1, Math.max(0, (r - 4.9) / 0.7)), Math.min(1, Math.max(0, 1.6 - Math.abs(turn(a, 303)) / 14)) * Math.min(1, Math.max(0, (r - 3.0) / 0.6))); pts.push({ p: V(x, y, z), r: rr }); }
    if (big) { const c = Math.cos(a * 0.01745), s = Math.sin(a * 0.01745); if (gy(c * 23.5, s * 23.5) < -3) for (const [y, r] of [[-3.2, 0.26], [-2, 0.22], [-0.9, 0.17], [-0.25, 0.08]]) pts.push({ p: V(c * 24.3 + (R() - 0.5) * 0.8, y, s * 24.3 + (R() - 0.5) * 0.8), r }); }
    pts.at(-1).r = 0.05; W.limb(pts, { sides: small ? 8 : 14, per: small ? 2 : 4, vein: big ? 1 : 0.7, wide: (q, t) => 1 + 0.14 * Math.sin(q * 3 + t * 9) + 0.07 * Math.sin(q * 5 - t * 23) });
  }
  // (and they are solid, and the trunk's foot with them: rootField.js)
  clearRoots(); { const o = { dx: C[0], dz: C[1], base: (x, z) => Math.max(ground(x, z), Y.bed), over: 2.1 }; addRoots(W.p, W.i, { ...o, to: foot }); addRoots(W.p, W.i, { ...o, from: rootsFrom }); }
  // Up the pillars and along the dome's ribs they grow as roots do, no two alike: each feels its way, straightens, kinks at
  // something that isn't there any more, swells where it was hurt, forks, and thins out, low on the dome; now and then one lets go of the rib and
  // creeps off over the glass. Some ribs are thick with them, some have a single thread, a few none.
  // on: (s, u, d) → where: s metres along, u metres to the side, d how far it stands off
  const creep = (on, s0, u0, r, len, lv, up = 1) => {
    const step = small ? 1.1 : 0.62, n = Math.max(3, Math.round(len / step)), pts = [], ph = R() * 9, lump = 0.12 + R() * 0.22; let s = s0, u = u0, v = (R() - 0.5) * 0.5, d = r * 0.5, w = r;
    for (let i = 0; i <= n; i++) { const t = i / n; w = r * (1 - t) ** 0.55 * (0.72 + R() * 0.5) * (R() < 0.13 ? 1.5 : 1) + 0.008; pts.push({ p: on(s, u, d + (R() < 0.1 ? 0.12 : 0)), r: w });
      v = v * 0.62 + (R() - 0.5) * 0.62 - u * (lv ? 0.02 : 0.13); if (R() < 0.16) v = (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.7); const go = step * (0.45 + R() * 0.8) / (1 + Math.abs(v) * 0.5); s += go * up; u += v * step; d = Math.max(w * 0.35, d + (R() - 0.5) * 0.09);
      if (lv < (small ? 1 : 3) && i > 1 && i < n - 1 && R() < (lv ? 0.2 : 0.3)) creep(on, s, u, w * (0.4 + R() * 0.35), len * (0.14 + R() * 0.4) * (1 - t * 0.4), lv + 1, R() < 0.12 ? -up : up); }
    pts.at(-1).r = 0.006; W.limb(pts, { sides: small ? 5 : r > 0.13 ? 9 : 6, per: small ? 1 : 2, vein: lv ? 0.25 : 0.85, wide: (q, t) => 1 + lump * Math.sin(q * 2 + ph + t * 7) + 0.1 * Math.sin(q * 3 - t * n * 2.1 + ph) + 0.16 * Math.sin(t * n * 1.3 + ph) });
  };
  const HOW = [1.3, 0.35, 0.8, 0, 1.0, 0.55, 1.5, 0.2, 0.7, 1.1, 0, 0.5, 1.4, 0.3, 0.9, 0.6];
  RIBS.forEach((a, k) => {
    const how = HOW[k], post = (s, u, d) => { const q = u / 0.42 + k, y = Math.min(5.95, s - 0.25), o = 0.36 + d + Math.max(0, s - 6.2) * 0.8 + Math.max(0, 0.7 - s) * 0.7, [x, z] = at(27.75, a); return V(x + Math.cos(q) * o - C[0], y, z + Math.sin(q) * o - C[1]); };
    const rib = (s, u, d) => { const f = Math.max(0, Math.min(1.42, s / 29)), off = Math.max(0, Math.abs(u) - 0.3), r = 31.1 * Math.cos(f) ** 0.87 - 0.42 - d + Math.min(0.3, off * 0.8), y = Y.terrace - 0.1 + 27 * Math.sin(f) ** 0.87, [x, z] = at(Math.max(1, r), a + (u / Math.max(6, r)) * 57.3); return V(x - C[0], y, z - C[1]); };
    for (let q = 0, n = Math.round(how * 2 + 0.6); q < n; q++) creep(post, 0, (R() - 0.5) * 2.4, q ? 0.06 + R() * 0.1 : 0.14 + how * 0.09, 3 + R() * 5, 0);
    for (let q = 0, n = Math.round(how * 2.2); q < n; q++) creep(rib, 0, (R() - 0.5) * 1.1, q ? 0.04 + R() * 0.08 : 0.11 + how * 0.08, q ? 2 + R() * 7 : 5 + how * 7 + R() * 2, 0);
  });

  const wood = W.mesh(); wood.name = 'tree-wood'; G.add(wood);
  const crown = painted(P, true); crown.name = 'tree-crown'; G.add(crown);

  // ---- lanterns of light in the crown: one opens for every thing you find
  const MAX = 64, seat = Array.from({ length: MAX }, (_, i) => { const h = heads[(i * 17 + 5) % heads.length], a = i * 2.4; return V(h.c.x + Math.cos(a) * h.r * 0.55, h.c.y - h.r * 0.75 - 0.4 - (i % 3) * 0.45, h.c.z + Math.sin(a) * h.r * 0.55); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(seat.flatMap((p) => [p.x, p.y, p.z]), 3)); geo.setAttribute('aPh', new THREE.Float32BufferAttribute(seat.map((_, i) => i * 1.7), 1));
  const lan = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uT: LIFE.uT, uH: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aPh; uniform float uT, uH; varying float vP; void main(){ vP = aPh; vec3 p = position; p.x += sin(uT * 0.7 + aPh) * 0.12; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(uH * 0.2, uH * 1.25 / -mv.z); }',
    fragmentShader: 'uniform float uT; varying float vP; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float k = 0.75 + 0.25 * sin(uT * 1.3 + vP); vec3 c = mix(vec3(1.0, 0.72, 0.34), vec3(0.45, 0.95, 1.0), step(0.6, fract(vP * 0.37))); gl_FragColor = vec4((c * pow(1.0 - r, 2.2) * 0.8 + vec3(1.0, 0.97, 0.88) * smoothstep(0.24, 0.12, r)) * k, 1.0); }',
  })); lan.frustumCulled = false; lan.onBeforeRender = (r) => { lan.material.uniforms.uH.value = r.getDrawingBufferSize(_v).y; }; G.add(lan);
  return { group: G, top: 29, wood, leaves: crown, show: (n) => { geo.setDrawRange(0, Math.min(MAX, n)); LIFE.uGlow.value = 0.85 + Math.min(1, n / 30) * 0.7; } };
}
const _v = new THREE.Vector2();
