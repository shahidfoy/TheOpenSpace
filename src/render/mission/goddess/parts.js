import * as THREE from 'three';
import { Sheets } from './cloth.js';
import { fistOf } from './pose.js';

// WHAT A GREAT ONE IS DRESSED WITH (goddess.js), for every design to use. There are two things to draw, each with its line of ink: what is stiff
// (a Kit: one skinned piece whose bones the design moves) and what hangs (Sheets, cloth.js; robes, sleeves and hair ready made in drape.js).
// stage() sets both up and follows the body; then the stiff things everybody has: a sash, a collar, cuffs, finger guards, and what is held.
const { sin, cos, PI, min, max, abs, hypot } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _d = V(), _f = V(), _g = V();

export class Kit {
  constructor(home, uv) { this.home = home; this.uv = uv; this.bones = []; this.b = {}; this.pos = []; this.nor = []; this.uvs = []; this.col = []; this.kind = []; this.si = []; }
  bone(name, to = null, x = 0, y = 0, z = 0) { const b = new THREE.Bone(); b.name = `e-${name}`; b.position.set(x, y, z); b.userData.i = this.bones.length; (to ? this.b[to] : this.home).add(b); this.bones.push(b); this.b[name] = b; return b; }
  // a shape on a bone, in the bone's own space. fine: how much thinner its line of ink is, 0 to 0.4. color: one, or what it is at a point. flat: every facet by itself
  add(geo, bone, { color = 0xffffff, kind = 0, m = null, of = 'plain', flat = false, map = null, fine = 0 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo; if (m) { g.applyMatrix4(m); if (m.determinant() < 0) for (const A of Object.values(g.attributes)) for (let i = 0; i + 2 < A.count; i += 3) for (let c = 0; c < A.itemSize; c++) { const x = A.getComponent(i + 1, c); A.setComponent(i + 1, c, A.getComponent(i + 2, c)); A.setComponent(i + 2, c, x); } } if (flat) g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, i0 = this.b[bone].userData.i, c = new THREE.Color(), one = typeof color !== 'function'; if (one) c.set(color);
    for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i); this.pos.push(_a.x, _a.y, _a.z); this.nor.push(N.getX(i), N.getY(i), N.getZ(i)); this.uvs.push(...(map ? this.uv(of, ...map(_a, T ? T.getX(i) : 0, T ? T.getY(i) : 0)) : of === 'plain' ? this.uv('plain', 0.5, 0.5) : this.uv(of, T.getX(i), 1 - T.getY(i)))); if (!one) c.set(0xffffff).copy(color(_a)); this.col.push(c.r, c.g, c.b); this.kind.push(kind + fine); this.si.push(i0, 0, 0, 0); }
    g.dispose(); return this;
  }
  build() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n), w = new Float32Array(this.kind.length * 4); for (let i = 0; i < w.length; i += 4) w[i] = 1; g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('uv', F(this.uvs, 2)); g.setAttribute('color', F(this.col, 3)); g.setAttribute('aK', F(this.kind, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', F(w, 4)); this.pos = this.nor = this.uvs = this.col = this.kind = this.si = null; return g; }
}
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : s);
export const tris = (...L) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flat(2), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(L.length * 6), 2)); g.computeVertexNormals(); return g; };
export const grid = (nu, nv, f) => { const g = new THREE.PlaneGeometry(1, 1, nu - 1, nv - 1), p = g.attributes.position; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) p.setXYZ(j * nu + i, ...f(i / (nu - 1), j / (nv - 1))); g.computeVertexNormals(); return g; };
export const plate = (pts, t, bevel = 0.0025) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) p.length === 2 ? s.lineTo(...p) : s.quadraticCurveTo(...p); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 7 }).translate(0, 0, -t / 2); };
export const shades = (a, b, f) => { const A = new THREE.Color(a), B = new THREE.Color(b), c = new THREE.Color(); return (p) => c.copy(A).lerp(B, min(1, max(0, f(p)))); };
// a slender thing along a line of points: r(t) thick
export const tube = (pts, r, n = 20, m = 6) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), F = c.computeFrenetFrames(n, false), g = new THREE.PlaneGeometry(1, 1, m, n), p = g.attributes.position; for (let j = 0; j <= n; j++) { const o = c.getPointAt(j / n), R = r(j / n); for (let i = 0; i <= m; i++) { const a = -(i / m) * PI * 2, q = V().addScaledVector(F.normals[j], cos(a) * R).addScaledVector(F.binormals[j], sin(a) * R).add(o); p.setXYZ(j * (m + 1) + i, q.x, q.y, q.z); } } g.computeVertexNormals(); return g; };

// a head, as an egg, in the head bone's own space, so that what is worn on it lies on it. small: as stature() made it; fit: [height of its middle, back, half its width, height, depth]
// on(th, ph, off): a place on it: th from the crown down, ph round (0 ahead, + its left), off metres out
export function skull(small = 0.86, fit = [0.1, -0.004, 0.094, 0.1005, 0.106]) { const [y, z, a, b, c] = fit.map((v) => v * small), S = { y, z, a, b, c }; S.on = (th, ph, off) => [sin(th) * sin(ph) * (S.a + off), S.y + cos(th) * (S.b + off), S.z + sin(th) * cos(ph) * (S.c + off)]; return S; }

// ---------------- what everybody has
// a wide sash round the waist. cords: [[how far up it 0 to 1, thick, colour, kind], …]; gem: a clasp before it with a stone of this colour
export function sash(K, R, { of = 'obi', high = 0.185, cords = [], gem = null, metal = 0xc8923a } = {}) {
  const y = R.waist.y, w = R.waist, L = [-0.07, -0.02, 0.04, 0.1].map((d) => R.round(y + d)), half = (v) => { const q = min(2.999, v * 3), i = Math.floor(q), f = q - i; return ['x', 'z', 'c'].map((k) => mix(L[i][k], L[i + 1][k], f)); };
  K.add(grid(41, 7, (u, v) => { const a = (0.5 - u) * PI * 2, [x, z, c] = half(1 - v), b = 0.014 + 0.004 * sin(v * PI); return [sin(a + PI) * (x + b), (0.5 - v) * high + 0.018, -cos(a + PI) * (z + b + 0.011) + c - w.z]; }), 'waist', { of, map: (p, u, v) => [(u * 2) % 1 === 0 && u > 0 ? 1 : (u * 2) % 1, 1 - v] });
  for (const [v, t, col, kind] of cords) { const [fx, fz, fc] = half(v); K.add(new THREE.TorusGeometry(1, t / 0.1, 5, 44).rotateX(PI / 2).scale(fx + 0.019, 0.1, fz + 0.03), 'waist', { color: col, kind, fine: 0.2, m: at(0, (v - 0.5) * high + 0.018, fc - w.z) }); }
  const [, fz, fc] = half(0.52), z = fc - w.z + fz + 0.034; if (gem !== null) { K.add(plate([[-0.022, 0], [-0.008, 0.006, 0, 0.026], [0.008, 0.006, 0.022, 0], [0.008, -0.006, 0, -0.026], [-0.008, -0.006, -0.022, 0]], 0.003, 0.0012), 'waist', { color: metal, kind: 3, m: at(0, 0.022, z) }); K.add(new THREE.OctahedronGeometry(0.0065, 0), 'waist', { color: gem, kind: 4, m: at(0, 0.022, z + 0.005, 0, 0, 0, V(0.8, 1.6, 0.6)) }); }
}
// the knot behind: a long fold that hangs over, and one drawn through it. of: two parts of the picture
export function knot(K, R, of1 = 'obi', of2 = 'lining') {
  const w = R.waist, L = [-0.02, 0.04].map((d) => R.round(w.y + d)), f = 0.56, fz = mix(L[0].z, L[1].z, f), fc = mix(L[0].c, L[1].c, f), bz = fc - w.z - fz - 0.02; for (const [W, H, D, y0, of, tilt] of [[0.105, 0.2, 0.045, 0.02, of1, 0.22], [0.07, 0.12, 0.075, 0.045, of2, -0.1]]) K.add(grid(9, 15, (u, v) => { const a = v * PI * 2 - 0.5, q = (u - 0.5) * 2; return [q * W * (1 + 0.18 * cos(a)) + sin(a) * 0.012, y0 + cos(a) * H * 0.5 - 0.014 * q * q, bz - D * (0.55 + 0.55 * sin(a)) - 0.01 * (1 - q * q)]; }), 'waist', { of, m: at(0, 0, 0, 0, 0, tilt), map: (p, u, v) => [u, (v * 2) % 1] });
}
// the folded edges of the robes, high round the neck and standing off it behind. layers, the innermost first: [[how far out it begins, colour, wide, kind], …]
// knee: how far they cross over at the sash; wide: how far off the neck they stand (a man's neck: 0.06)
export function collar(K, R, layers, { knee = 0.046, wide = 0.05 } = {}) {
  const c = R.chest, top = R.neck.y + 0.022, low = R.waist.y + 0.06; layers.forEach(([d, col, w, kind], n) => { for (const s of [-1, 1]) {
    const Q = []; for (let i = 0; i <= 10; i++) { const q = 1 - i / 10, x = mix(0.03, -knee, q) + d + w / 2; Q.push([s * x, mix(top - 0.022, low, q), max(R.front(s * x, mix(top - 0.022, low, q), 0.03) + 0.008 + n * 0.0013 + (s > 0 ? 0.0085 : 0), 0.02)]); } for (let i = 3; i <= 9; i++) { const k = i / 9, a = k * PI, r = wide + n * 0.0016 + d * 0.5 + 0.012 * sm(0.3, 1, k); Q.push([s * sin(a) * (r + 0.004), top - 0.012 + 0.034 * sm(0.25, 1, k) - d - w / 2 + 0.012, R.neck.z + cos(a) * (r + (a > 1.57 ? 0.016 : 0.002))]); }
    const curve = new THREE.CatmullRomCurve3(Q.map((p) => V(...p).sub(c)), false, 'catmullrom', 0.5); K.add(grid(36, 4, (u, v) => { if (s < 0) v = 1 - v; const p = curve.getPoint(u, _b), t = curve.getTangent(u, _c), o = _d.set(p.x + c.x, 0.06 * sm(0.5, 1, u), p.z + c.z - R.neck.z + (u < 0.55 ? 0.1 : 0)).normalize(), b = V().crossVectors(t, o).normalize().multiplyScalar(s * (v - 0.5) * w), l = [0, 0.004, 0.004, 0][Math.round(v * 3)]; return [p.x + b.x + o.x * l, p.y + b.y + o.y * l, p.z + b.z + o.z * l]; }), 'chest', { color: col, kind, fine: kind ? 0.38 : 0.15 });
  } });
}
// long guards on the fingers, and sharp; held.hands() puts them there
export function claws(K, color = 0xc8923a) { const g = tube([[0, -0.004, 0], [0, 0.016, 0.0008], [0, 0.036, -0.002], [0, 0.058, -0.009]], (t) => 0.0052 * (1 - t) ** 0.7 + 0.0002, 7, 6); for (const k of ['L', 'R']) for (const f of ['Index', 'Middle', 'Ring', 'Little']) { K.bone(`claw${k}${f}`); K.add(g.clone(), `claw${k}${f}`, { color, kind: 3, fine: 0.25 }); } }
// a band at each wrist, where the sleeve ends (without one, skin and sleeve cut through each other there). big: a man's 1.06
export function cuffs(K, { body = 0x14090c, edge = 0xe2b25c, line = 0x6e0713, big = 1 } = {}) { const ring = (y0, y1, r) => new THREE.LatheGeometry([[r - 0.006, y0], [r, y0], [r + 0.0012, (y0 + y1) / 2], [r, y1], [r - 0.006, y1]].map((p) => new THREE.Vector2(...p)), 20); for (const k of ['L', 'R']) { K.bone(`cuff${k}`); for (const [a, b, r, col] of [[-0.016, 0.028, 0.0318, body], [-0.0185, -0.0145, 0.033, edge], [0.0265, 0.0305, 0.033, edge], [-0.0012, 0.0012, 0.0332, line]]) K.add(ring(a * big, b * big, r * big), `cuff${k}`, { color: col, kind: 3, fine: 0.3 }); } }

// ---------------- all of it together
const FING = ['Index', 'Middle', 'Ring', 'Little'];
// stage({ vrm, body, rest, U, map, look, uv, also }) → T. Put things on T.K (its bones head, chest and waist go with hers; others are yours to move) and
// T.S, then T.finish(). Each picture: T.sync(), move things, T.S.put(). T.B: the kit's bones by name; T.J: where her joints are (leftHand, head, hips …),
// T.M: the matrices of head, chest and waist: all in her own space. also: other joints wanted
export function stage({ vrm, body, rest: R, U, map, look, uv, also = [] }) {
  const H = vrm.humanoid, K = new Kit(body, uv), S = new Sheets(uv), raw = (n) => H.getRawBoneNode(n), TIED = [['head', 'head', R.head], ['chest', 'upperChest', R.chest], ['waist', 'spine', R.waist]].map(([k, n, p]) => { const b = K.bone(k), o = raw(n); b.matrixAutoUpdate = false; return { b, o, off: new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)) }; });
  const inv = new THREE.Matrix4(), here = (n, o) => o.setFromMatrixPosition(raw(n).matrixWorld).applyMatrix4(inv), J = {}, M = { head: new THREE.Matrix4(), chest: new THREE.Matrix4(), waist: new THREE.Matrix4() }, all = [], bin = [];
  for (const k of ['UpperArm', 'LowerArm', 'Hand', 'MiddleProximal', 'ThumbProximal', ...FING.flatMap((f) => [`${f}Intermediate`, `${f}Distal`])]) { J[`left${k}`] = V(); J[`right${k}`] = V(); } for (const k of ['hips', 'spine', 'head', 'upperChest', ...also]) J[k] = V();
  const turned = {}; for (const [k, side] of [['L', 'left'], ['R', 'right']]) turned[k] = { o: raw(`${side}Hand`), q: raw(`${side}Hand`).getWorldQuaternion(new THREE.Quaternion()).invert(), now: new THREE.Quaternion(), fist: fistOf(R, k), s: k === 'L' ? 1 : -1, n: `${side}Hand` }; const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const T = {
    K, S, B: K.b, J, M, vrm, rest: R, body,
    finish() {
      const geo = K.build(), skel = new THREE.Skeleton(K.bones, K.bones.map(() => new THREE.Matrix4())), L = look(U, { own: true, map }); for (const mat of [L.m, L.ink]) { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.bind(skel, new THREE.Matrix4()); body.add(m); all.push(m); } bin.push(geo, skel);
      if (S.n) { const cloth = S.build(), L2 = look(U, { own: true, map }); for (const mat of [L2.m, L2.ink]) { const m = new THREE.Mesh(cloth, mat); m.frustumCulled = false; body.add(m); all.push(m); } all[2].castShadow = true; bin.push(cloth); } all[0].castShadow = true; all.forEach((m, i) => { m.name = ['goddess-worn', 'goddess-worn-line', 'goddess-cloth', 'goddess-cloth-line'][i]; });
    },
    sync() { body.updateWorldMatrix(true, false); inv.copy(body.matrixWorld).invert(); for (const k in J) here(k, J[k]); for (const { b, o, off } of TIED) { b.matrix.copy(inv).multiply(o.matrixWorld).multiply(off); M[b.name.slice(2)].copy(b.matrix); } },
    // a closed hand (k: L or R): at, the middle of its fist; thumb: along what it holds, towards the thumb; dir: along the back of the hand; pal: out of its palm
    fist(k, o = (turned[k].out ||= { at: V(), thumb: V(), dir: V(), pal: V() })) { const h = turned[k]; body.matrixWorld.decompose(_p, _q, _s); h.now.copy(_q.invert()).multiply(h.o.getWorldQuaternion(_r)).multiply(h.q); o.dir.set(h.s, 0, 0).applyQuaternion(h.now); o.pal.set(0, -1, 0).applyQuaternion(h.now); o.thumb.set(0, 0, 1).applyQuaternion(h.now); o.at.copy(J[h.n]).addScaledVector(o.dir, h.fist.reach).addScaledVector(o.pal, h.fist.palm); return o; },
    // puts a bone of the kit in that hand: its y along the shaft, its z out of the palm, its own origin where the fist is. slide: how far towards the thumb
    hold(bone, k, slide = 0) { const f = T.fist(k), b = K.b[bone]; b.quaternion.setFromRotationMatrix(_m.makeBasis(_a.crossVectors(f.thumb, f.pal), f.thumb, f.pal)); b.position.copy(f.at).addScaledVector(f.thumb, slide); return b; },
    // the cuffs and the finger guards, if there are any, to where they belong
    hands() { for (const [k, side, q] of [['L', 'left', 1], ['R', 'right', -1]]) { const hand = J[`${side}Hand`], dir = _a.copy(J[`${side}MiddleProximal`]).sub(hand).normalize(), th = _b.copy(J[`${side}ThumbProximal`]).sub(hand); th.addScaledVector(dir, -th.dot(dir)).normalize(); cuffAt(K.b[`cuff${k}`], J, side, hand); clawsAt(K.b, J, k, side, _c.crossVectors(dir, th).multiplyScalar(q).normalize()); } },
    dispose() { for (const m of all) { m.removeFromParent(); m.material.dispose(); } for (const x of bin) x.dispose(); for (const b of K.bones) b.removeFromParent(); },
  };
  return T;
}
const _r = new THREE.Quaternion();
export function cuffAt(cf, J, side, hand) { if (!cf) return; cf.position.copy(J[`${side}LowerArm`]).sub(hand).normalize(); cf.quaternion.setFromUnitVectors(_g.set(0, 1, 0), cf.position); cf.position.multiplyScalar(0.012).add(hand); }
export function clawsAt(B, J, k, side, pal) { for (const f of FING) { const c = B[`claw${k}${f}`]; if (!c) return; const p = J[`${side}${f}Distal`], y = _d.copy(p).sub(J[`${side}${f}Intermediate`]).normalize(), x = _f.crossVectors(pal, y).normalize(); _g.crossVectors(x, y); c.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, _g)); c.position.copy(p).addScaledVector(y, 0.002); } }
