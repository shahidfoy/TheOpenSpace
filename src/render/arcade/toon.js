// MODELS FOR THE ARCADE'S SHOWPIECES: solid shapes in flat colours, put together in one mesh, lit in three steps like a cel
// (light, shade, a glint, a bright edge) with an ink line round them. Used by the three special cabinets (heroes.js), the
// crane machines' claws and the toys in them (cranes.js, plush.js).
//   const M = new Model(); M.add(ball(0.3), '#fff', [x, y, z]); scene.add(M.mesh({ line: 0.006 }))
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PROBE, SEEN } from './shine.js';

const V = `varying vec3 vN, vW, vC; varying vec2 vG; attribute vec2 glow; attribute vec3 color;
  void main() { vec4 p = vec4(position, 1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
    vec4 w = modelMatrix * p; mat3 m = mat3(modelMatrix); vN = m * n; if (determinant(m) < 0.0) vN.y = -vN.y; // (in the floor: lit as the thing itself is)
    vW = w.xyz; vC = color; vG = glow; gl_Position = projectionMatrix * viewMatrix * w; }`;
const F = `varying vec3 vN, vW, vC; varying vec2 vG; uniform float uK; ${SEEN}
  void main() { vec3 n = normalize(vN), v = cameraPosition - vW; if (vW.y < 0.0) v.y = -v.y - 2.0 * vW.y; v = normalize(v);
    float h = dot(n, normalize(vec3(0.35, 0.85, 0.55))) * 0.5 + 0.5; vec3 c = vC * mix(vec3(0.56, 0.47, 0.68), vec3(1.0), smoothstep(0.36, 0.44, h)); c = mix(c, min(vC * 1.16 + 0.03, vec3(1.0)), smoothstep(0.8, 0.86, h));
    c *= mix(0.74, 1.0, smoothstep(-0.05, 0.4, abs(vW.y))); // (darker by the floor)
    float g = pow(max(0.0, dot(n, normalize(v + normalize(vec3(0.25, 0.9, 0.7))))), 70.0); c += vG.y * smoothstep(0.35, 0.5, g) * 0.75; c += vG.y * 0.35 * smoothstep(0.55, 0.8, 1.0 - max(0.0, dot(n, v))) * vC;
    float m = smoothstep(0.9, 1.4, vG.y); if (m > 0.0) c = mix(c, seen(vW, reflect(-v, n), 2.0) * (vC * 0.6 + 0.4), m * (0.16 + 0.5 * pow(1.0 - max(0.0, dot(n, v)), 3.0))); // (what is polished shows the room)
    c = mix(c, vC * (1.0 + 0.25 * max(0.0, dot(n, v))), vG.x); gl_FragColor = vec4(c * uK, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const LV = `attribute vec3 edge; uniform float uW; void main() { vec4 p = vec4(position + edge * uW, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
    gl_Position = projectionMatrix * modelViewMatrix * p; }`;
const LF = `void main() { gl_FragColor = vec4(0.022, 0.014, 0.034, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export const toon = () => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: { ...PROBE, uK: { value: 1 } } });
const inkLine = (w) => new THREE.ShaderMaterial({ vertexShader: LV, fragmentShader: LF, uniforms: { uW: { value: w } }, side: THREE.BackSide });

// ---- the shapes
let D = 1; const few = (n, least) => (D === 1 ? n : Math.max(Math.min(n, least), Math.round(n * D)));
export const detail = (k) => { D = k; }; // (1: all of it; less: fewer sides to everything made from now on)
export const ball = (r, n = 18) => { n = few(n, 8); return new THREE.SphereGeometry(r, n, Math.max(5, Math.round(n * 0.7))); };
export const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, D < 1 || r < 0.012 ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, few(n, 8));
export const ring = (r, t, n = 32, m = 10, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, few(m, 5), few(n, 10), arc);
// a profile [radius, y] turned round, smooth through its points
export const turned = (pts, n = 32) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(pts.length * (D < 1 ? 2 : 4)).map((p) => p.setX(Math.max(0, p.x))), few(n, 10));
export const tube = (pts, r, n = 40, closed = false, m = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), few(n, 8), r, few(m, 5), closed);
export const cut = (shape, d, bevel = 0.012, curve = 14) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: D < 1 ? 1 : 2, curveSegments: few(curve, 6) });
export const outline = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); return s; };
export const soft = (pts) => { const s = new THREE.Shape(), [a, ...b] = pts.map(([x, y]) => new THREE.Vector2(x, y)); s.moveTo(a.x, a.y); s.splineThru([...b, a]); return s; }; // (the same, rounded)
// glass: hardly there in the middle, bright at its edge, with the room in it (shine.js)
export const glassy = (color, k = 0.1, e = 0.8) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...PROBE, uC: { value: new THREE.Color(color) }, uA: { value: new THREE.Vector2(k, e) } }, vertexShader: 'varying vec3 vN, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vN, vW; uniform vec3 uC; uniform vec2 uA; ${SEEN} void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.0) n = -n; float e = pow(1.0 - dot(n, v), 2.2); vec3 s = seen(vW, reflect(-v, n), 1.0); float b = max(s.r, max(s.g, s.b)) * (0.18 + 0.6 * e); gl_FragColor = vec4(mix(mix(uC, vec3(1.0), 0.25), s, clamp(b * 1.4, 0.0, 0.85)), min(0.95, uA.x + uA.y * e + b * 0.6));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
// a rounded rectangle about 0, 0 (arch: its top a half circle)
export function plate(w, h, r, arch = false) {
  const s = new THREE.Shape(), a = w / 2, b = h / 2; r = Math.min(r, a, b); s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
  if (arch) { s.lineTo(a, b - a * 0.62); s.absellipse(0, b - a * 0.62, a, a * 0.62, 0, Math.PI, false); } else { s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); }
  s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s;
}
export const frame = (w, h, r, t, arch = false) => { const s = plate(w + t * 2, h + t * 2, r + t, arch); s.holes.push(new THREE.Path(plate(w, h, r, arch).getPoints(12).reverse())); return s; };
// a flat picture in that shape: the whole of the picture over the whole of the shape (uv: the part of a sheet)
export function picture(shape, uv = [0, 0, 1, 1]) {
  const g = new THREE.ShapeGeometry(shape, 16); g.computeBoundingBox(); const { min, max } = g.boundingBox, P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, uv[0] + (P.getX(i) - min.x) / (max.x - min.x) * (uv[2] - uv[0]), uv[1] + (P.getY(i) - min.y) / (max.y - min.y) * (uv[3] - uv[1])); return g;
}

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();
export class Model {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.glow = []; this.edge = []; this.at = new THREE.Matrix4(); }
  // glow: 0 painted, 1 a lamp; shine: how much it glints
  add(geo, color, [x, y, z] = [0, 0, 0], { r = [0, 0, 0], s = 1, glow = 0, shine = 0.5 } = {}) {
    const k = Array.isArray(s) ? s : [s, s, s]; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(...r)), _s.set(...k)).premultiply(this.at); _n.getNormalMatrix(_m); const flip = _m.determinant() < 0; _c.set(color);
    // (tens of thousands of corners in a room, so: plain numbers, straight from the shape's own list. A corner is known by where it
    // is, to half a millimetre, all three in one number: a text for each was half the time a machine took)
    const n = geo.attributes.position.count, ix = geo.index?.array, P = geo.attributes.position.array, N = geo.attributes.normal.array, count = ix ? ix.length : n, sum = new Map(), at = new Array(count), a = _m.elements, b = _n.elements;
    for (let i = 0; i < count; i++) {
      const j = flip ? i - (i % 3) + (2 - (i % 3)) : i, o = (ix ? ix[j] : j) * 3, X = P[o], Y = P[o + 1], Z = P[o + 2], U = N[o], V = N[o + 1], W = N[o + 2], key = ((Math.round(X * 2e3) + 65536) * 131072 + Math.round(Y * 2e3) + 65536) * 131072 + Math.round(Z * 2e3) + 65536;
      this.pos.push(a[0] * X + a[4] * Y + a[8] * Z + a[12], a[1] * X + a[5] * Y + a[9] * Z + a[13], a[2] * X + a[6] * Y + a[10] * Z + a[14]);
      let nx = b[0] * U + b[3] * V + b[6] * W, ny = b[1] * U + b[4] * V + b[7] * W, nz = b[2] * U + b[5] * V + b[8] * W; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      this.nor.push(nx, ny, nz); this.col.push(_c.r, _c.g, _c.b); this.glow.push(glow, shine); let q = sum.get(key); if (!q) sum.set(key, (q = [0, 0, 0])); q[0] += nx; q[1] += ny; q[2] += nz; at[i] = q;
    }
    for (let i = 0; i < count; i++) { const q = at[i], l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1; this.edge.push(q[0] / l, q[1] / l, q[2] / l); } return this;
  }
  pair(geo, color, [x, y, z], o = {}) { this.add(geo, color, [x, y, z], o); const r = o.r || [0, 0, 0]; return this.add(geo, color, [-x, y, z], { ...o, r: [r[0], -r[1], -r[2]] }); }
  geometry() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['glow', this.glow, 2], ['edge', this.edge, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); return g; }
  // line: how thick its ink is (m), 0: none. count: so many of it (an InstancedMesh each)
  mesh({ line = 0.006, count = 0, mat = toon(), name = 'arcade-model' } = {}) {
    const g = this.geometry(), make = (m) => { const o = count ? new THREE.InstancedMesh(g, m, count) : new THREE.Mesh(g, m); o.name = name; if (count) o.frustumCulled = false; return o; }, a = make(mat);
    if (line) { const b = make(inkLine(line)); b.name = `${name}-ink`; if (count) b.instanceMatrix = a.instanceMatrix; if (count) return [a, b]; a.add(b); } return count ? [a] : a;
  }
}
