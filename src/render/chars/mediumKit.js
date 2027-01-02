import * as THREE from 'three';
import { charmTexture, papersOf } from './paper.js';
import { lean } from '../lean.js';

// The medium's two weapons, built in code like the katana and the scythe: a war fan whose leaves are blades, and steel
// stars thrown from between the fingers; and what is under way (charmsOf): the stars, and the paper charms of their arts.
const std = (color, metalness, roughness, more = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
// (what steel throws back at night stops short of the glow, as the katana's does)
const calm = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(0.6) + totalEmissiveRadiance);\n#include <opaque_fragment>'); };

// one leaf of the fan, from the ribs (v 0) to its point (v 1): dark at the root, bright steel further out, a line of inlay down
// each side and a scroll of it in the middle. feather: fine barbs instead of the scroll
const leaves = new Map();
function leafTexture(root, body, tip, line, feather) {
  const key = [root, body, tip, line, feather].join(); let t = leaves.get(key); if (t) return t;
  const c = document.createElement('canvas'), W = (c.width = 128), H = (c.height = 512), g = c.getContext('2d'), G = g.createLinearGradient(0, H, 0, 0);
  for (const [k, q] of [[0, root], [0.3, body], [0.72, body], [1, tip]]) G.addColorStop(k, q); g.fillStyle = G; g.fillRect(0, 0, W, H);
  // (one half a shade darker than the other: the fold down the middle)
  g.fillStyle = 'rgba(0,20,14,0.3)'; g.fillRect(0, 0, W / 2, H); g.strokeStyle = line; g.lineCap = 'round';
  if (feather) { g.globalAlpha = 0.35; g.lineWidth = 2; for (let y = 20; y < H + 60; y += 15) for (const s of [1, -1]) { g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * 30, y - 22, 64 + s * 60, y - 62); g.stroke(); } g.globalAlpha = 1; g.lineWidth = 5; g.beginPath(); g.moveTo(64, H); g.lineTo(64, 40); g.stroke(); }
  else { g.lineWidth = 6; g.beginPath(); g.moveTo(58, 330); g.bezierCurveTo(20, 290, 30, 236, 66, 240); g.bezierCurveTo(96, 244, 92, 286, 66, 276); g.moveTo(66, 240); g.bezierCurveTo(100, 210, 96, 160, 60, 140); g.bezierCurveTo(40, 130, 38, 160, 56, 164); g.stroke(); }
  g.lineWidth = 7; for (const x of [5, W - 5]) { g.beginPath(); g.moveTo(x, H); g.lineTo(x, 0); g.stroke(); }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; leaves.set(key, t); return t;
}

// THE FAN. There is no handle: thin ribs meet at a rivet, and that is where it is held, the thumb on one face and the fingers
// on the other (handIK.js pinch). Past the ribs each carries a leaf of steel, wide enough to lie half over the next, with a
// point of its own, so that the open rim is a row of blades. The two outer ribs are heavy guards with metal caps, and close
// over the rest when it is shut. The origin is the rivet; it lies in the plane XY, open round +Y, leaning (lean) toward +X,
// where the fingers go. fold(k): 1 shut, 0 wide open. Every point is kept as where it is on its own rib and laid out afresh.
// o: what another one has different (arsenal.js): n leaves, long, span, hook (how far a point leans over), its colours, half(t):
// the outline of a leaf
export function makeFan(s = 1, glow = 0x4dffb0, o = {}) {
  const g = new THREE.Group(), N = o.n ?? 13, R = o.long ?? 0.5, span = o.span ?? 2.45, LEAN = o.lean ?? 0.3, hook = o.hook ?? 0.45, R0 = R * 0.3, step0 = span / (N - 1), Z = 0.0021, mid = (N - 1) / 2;
  const leaf = new THREE.MeshStandardMaterial({ map: leafTexture(o.root ?? '#0a3b2e', o.body ?? '#8fd0b2', o.tip ?? '#f2fff8', o.line ?? '#c99a3a', o.feather), metalness: 0.45, roughness: 0.34, side: THREE.DoubleSide, envMapIntensity: 1.2 }); leaf.onBeforeCompile = calm;
  const edge = std(0x06120c, 0.2, 0.35, { emissive: new THREE.Color(glow), emissiveIntensity: 0.8, side: THREE.DoubleSide });
  const dark = std(o.dark ?? 0x17120f, 0.25, 0.42, { side: THREE.DoubleSide }), gold = std(o.gold ?? 0xc9a24a, 0.85, 0.32, { side: THREE.DoubleSide }), cord = std(o.cord ?? 0xc22a1c, 0, 0.85);
  const shape = o.half ?? ((t) => Math.min(1, 0.62 + t * 1.5) * (t > 0.62 ? 1 - ((t - 0.62) / 0.38) ** 1.35 : 1));
  const half = (r) => { const t = (r - R0) / (R - R0); return Math.max(0.0005, step0 * Math.min(r, R * 0.8) * (o.over ?? 0.8) * shape(t)); }, off = (r) => { const t = Math.max(0, (r - R0) / (R - R0) - 0.5) / 0.5; return hook * step0 * R * t * t; };
  // pts: [blade, r, across (m), z, u, v]
  const parts = [], part = (mat) => { const P = []; parts.push({ mat, P }); return (...q) => { for (const k of [0, 1, 2, 0, 2, 3]) P.push(q[k]); }; };
  const qLeaf = part(leaf), qEdge = part(edge), qDark = part(dark), qGold = part(gold), J = 12;
  // a flat bar along a rib from a to b, half as wide as A..B, reaching from z0 to z1
  const bar = (to, i, a, b, A, B, z0, z1) => { for (const z of [z0, z1]) to([i, a, -A, z], [i, b, -B, z], [i, b, B, z], [i, a, A, z]); for (const q of [1, -1]) to([i, a, q * A, z0], [i, b, q * B, z0], [i, b, q * B, z1], [i, a, q * A, z1]); to([i, b, -B, z0], [i, b, B, z0], [i, b, B, z1], [i, b, -B, z1]); to([i, a, -A, z0], [i, a, A, z0], [i, a, A, z1], [i, a, -A, z1]); };
  for (let i = 0; i < N; i++) {
    const z = (i - mid) * Z, guard = i === 0 ? -1 : i === N - 1 ? 1 : 0;
    for (let j = 0; j < J; j++) {
      const a = R0 + (R - R0) * (j / J), b = R0 + (R - R0) * ((j + 1) / J), A = half(a), B = half(b), p = off(a), q = off(b), va = j / J, vb = (j + 1) / J, up = 0.0014;
      qLeaf([i, a, p - A, z, 0, va], [i, b, q - B, z, 0, vb], [i, b, q, z + up, 0.5, vb], [i, a, p, z + up, 0.5, va]); qLeaf([i, a, p, z + up, 0.5, va], [i, b, q, z + up, 0.5, vb], [i, b, q + B, z, 1, vb], [i, a, p + A, z, 1, va]);
      if (va > 0.52) for (const w of [1, -1]) for (const y of [1, -1]) qEdge([i, a, p + w * Math.max(0, A - 0.004), z + y * 0.0018], [i, b, q + w * Math.max(0, B - 0.004), z + y * 0.0018], [i, b, q + w * (B + 0.0008), z], [i, a, p + w * (A + 0.0008), z]);
    }
    if (!guard) bar(qDark, i, -0.02, R0 + 0.07, 0.0042, 0.003, z - 0.0009, z + 0.0021);
    else { const z0 = guard > 0 ? z : z - 0.0075, z1 = guard > 0 ? z + 0.0075 : z; bar(qDark, i, -0.022, R * 0.86, 0.0085, 0.0135, z0, z1); bar(qGold, i, R * 0.8, R * 0.97, 0.0155, 0.019, z0 - 0.001, z1 + 0.001); bar(qGold, i, R0 - 0.006, R0 + 0.012, 0.0125, 0.0128, z0 - 0.0008, z1 + 0.0008); bar(qEdge, i, R * 0.84, R * 0.93, 0.005, 0.0065, z0 - 0.0016, z1 + 0.0016); }
  }
  for (const p of parts) {
    const q = new THREE.BufferGeometry(), n = p.P.length; q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.P.flatMap((v) => [v[4] ?? 0, v[5] ?? 0])), 2));
    p.geo = q; const m = (p.mesh = new THREE.Mesh(q, p.mat)); m.castShadow = true; g.add(m);
  }
  const fold = (k) => {
    const open = 1 - k;
    for (const p of parts) {
      const at = p.geo.attributes.position, A = at.array;
      p.P.forEach((v, i) => {
        // (each leaf a little turned about its own length, so that one side goes under the next; shut, they pleat)
        const an = LEAN * open + (v[0] - mid) * (step0 * open + 0.002 * k), x = v[2] * (p === parts[0] || p === parts[1] ? 1 - 0.5 * k : 1), r = v[1];
        A[i * 3] = (Math.sin(an) * r + Math.cos(an) * x) * s; A[i * 3 + 1] = (Math.cos(an) * r - Math.sin(an) * x) * s; A[i * 3 + 2] = (v[3] + (p === parts[0] || p === parts[1] ? x * 0.1 * open : 0)) * s;
      });
      at.needsUpdate = true; p.geo.computeVertexNormals();
    }
    parts[1].mesh.visible = k < 0.9; // (shut, all those lit edges on top of each other were one bar of light)
  };
  // the rivet through them all, a stone in it, and a short tassel from under it
  const by = new Map(), put = (geo, mat, x, y, z = 0) => { geo.translate(x * s, y * s, z * s); const l = by.get(mat); if (l) l.push(geo); else by.set(mat, [geo]); }, cyl = (r, h, n = 12, r2 = r) => new THREE.CylinderGeometry(r2 * s, r * s, h * s, n), T = N * Z + 0.008;
  put(cyl(0.0105, T, 14).rotateX(Math.PI / 2), gold, 0, 0); put(cyl(0.0062, T + 0.003, 8).rotateX(Math.PI / 2), edge, 0, 0);
  const rope = (...p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([x, y, z]) => new THREE.Vector3(x * s, y * s, z * s))), 10, 0.0024 * s, 5);
  put(rope([0, -0.018, 0], [-0.016, -0.06, 0.004], [-0.014, -0.1, 0.002]), cord, 0, 0); put(new THREE.IcosahedronGeometry(0.0075 * s, 1), cord, -0.014, -0.1, 0.002); put(cyl(0.0085, 0.05, 7, 0.0045), cord, -0.014, -0.13, 0.002);
  o.more?.({ put, edge, gold, dark, cord, s, R, T });
  for (const [mat, L] of by) for (const geo of L) { const m = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mat); m.castShadow = true; g.add(m); }
  merge(g, parts.length);
  fold(0); for (const p of parts) p.geo.computeBoundingSphere(); // (as wide as it ever is)
  const along = (r) => new THREE.Vector3(Math.sin(LEAN) * r * s, Math.cos(LEAN) * r * s, 0);
  Object.assign(g.userData, { length: R * s, edge, glow, steel: [], root: along(R0), tip: along(R), centre: along(R * 0.55), fold, fan: true });
  return g;
}
// (the same one again, for when it is thrown: its own shapes and colours, nothing copied)
export function flyer(fan) { const g = new THREE.Group(), q = new THREE.Group(); for (const m of fan.children) if (m.isMesh) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = true; q.add(c); } q.position.copy(fan.userData.centre).negate(); g.add(q); g.name = 'fan-flyer'; return g; }
// a gust: three ribbons of wind wound up a funnel, two metres and more high. set(k): how far on it is, 0..1
export function makeGust() {
  const P = [], K = [], n = 46, at = (u, a, w) => { const r = 0.28 + u ** 1.3 * 0.95, h = u * 2.5 + w; return [Math.cos(a) * r, h, Math.sin(a) * r]; };
  for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { const u = j / n, v = (j + 1) / n, a = (i / 3) * 6.283 + u * 8.5, b = (i / 3) * 6.283 + v * 8.5, w = (q) => 0.2 * Math.sin(Math.PI * q) + 0.01, c = (q) => Math.sin(Math.PI * q) ** 0.8; P.push(...at(u, a, -w(u)), ...at(v, b, -w(v)), ...at(v, b, w(v)), ...at(u, a, -w(u)), ...at(v, b, w(v)), ...at(u, a, w(u))); for (const q of [[u, 0], [v, 0], [v, 1], [u, 0], [v, 1], [u, 1]]) { const k = c(q[0]) * (q[1] ? 1 : 0.15); K.push(1, 1, 1, k); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(K, 4));
  const mat = new THREE.MeshBasicMaterial({ name: 'gust', color: 0xb4f5d6, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), m = new THREE.Mesh(geo, mat); m.name = 'sword-fx'; m.frustumCulled = false; m.visible = false;
  m.userData.set = (k) => { m.visible = k < 1; const e = Math.min(1, k / 0.22); m.scale.set(0.5 + 0.6 * e, 0.3 + 0.7 * e, 0.5 + 0.6 * e); mat.opacity = 0.85 * e * (1 - Math.max(0, (k - 0.6) / 0.4)); m.rotation.y = -k * 15; };
  return m;
}
// (the little things round the rivet as one mesh for each material; the first `keep` meshes stay as they are)
function merge(g, keep) {
  const by = new Map(); for (const o of g.children.slice(keep)) { const l = by.get(o.material); if (l) l.push(o); else by.set(o.material, [o]); }
  for (const [mat, L] of by) {
    if (L.length < 2) continue; let n = 0; for (const o of L) n += o.geometry.attributes.position.count;
    const geo = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n * w); let i = 0; for (const o of L) { a.set(o.geometry.attributes[k].array, i); i += o.geometry.attributes[k].array.length; } geo.setAttribute(k, new THREE.BufferAttribute(a, w)); }
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.remove(...L); g.add(m);
  }
}

// THE THROWING STARS, in the pistol's frame: +X the way the fingers point, +Y up, the origin in the fist. Three of them, flat, one over the
// other between the fingers, each turned a little further than the last. userData as the pistol's; fire(wait): those leave the hand
// (wait: in so many seconds), and three more are there by the time it is back
// o: points, body, dark (its two sides), hole
export const STAR_R = 0.074, FLICK = 0.05; // how big one is; how long from the start of a throw until they leave the hand
function starParts(r, { points = 4, body = 0xc4d6d4, dark = 0x55666a, hole = 0.16, edge = 0x4dffb0 } = {}) {
  const P = [], C = [], c0 = new THREE.Color(body), c1 = new THREE.Color(dark), c2 = new THREE.Color(edge), rim = [], E = [], h = r * 0.05, tri = (a, b, c, col) => { P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) C.push(col.r, col.g, col.b); };
  // (round it: a point, swept over to one side, then the notch before the next)
  for (let k = 0; k < points; k++) { const a = (k / points) * 6.283, at = (q, d) => [Math.cos(a + q) * r * d, Math.sin(a + q) * r * d]; rim.push(at(0, 1), at((0.42 * 4) / points, 0.5), at((0.8 * 4) / points, 0.34), at((1.2 * 4) / points, 0.5)); }
  const n = rim.length, top = (p, y) => [p[0], y, p[1]];
  for (let k = 0; k < n; k++) {
    const p = rim[k], q = rim[(k + 1) % n], li = (v) => { const l = Math.hypot(...v); return [v[0] / l * r * hole, v[1] / l * r * hole]; }, a = li(p), b = li(q), m = (v, w) => [v[0] * (1 - w), v[1] * (1 - w)], col = k % 2 ? c0 : c1, p1 = m(p, 0.1), q1 = m(q, 0.1);
    for (const y of [1, -1]) { const f = y > 0 ? [0, 1, 2] : [0, 2, 1], T = (A, B, D, cc, out = tri) => { const v = [A, B, D]; out(v[f[0]], v[f[1]], v[f[2]], cc); }; T(top(a, y * h * 1.6), top(q1, y * h * 0.5), top(p1, y * h * 0.5), col); T(top(a, y * h * 1.6), top(b, y * h * 1.6), top(q1, y * h * 0.5), col); E.push([top(p1, y * h * 0.55), top(q1, y * h * 0.55), top(q, 0), top(p, 0)]); }
  }
  const quads = [], qc = []; for (const [a, b, c, d] of E) { quads.push(...a, ...b, ...c, ...a, ...c, ...d); for (let k = 0; k < 6; k++) qc.push(c2.r, c2.g, c2.b); }
  const geo = (p, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
  return { steel: geo(P, C), edge: geo(quads), both: geo([...P, ...quads], [...C, ...qc]) };
}
export function makeStars(s = 1, glow = 0x4dffb0, o = {}) {
  const g = new THREE.Group(), hand = new THREE.Group(), { steel, edge } = starParts(STAR_R * s, o);
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }); metal.onBeforeCompile = calm;
  const energy = std(0x06120c, 0, 0.5, { emissive: new THREE.Color(glow), emissiveIntensity: 0.9, side: THREE.DoubleSide }), each = [];
  for (let i = 0; i < 3; i++) { const q = new THREE.Group(); for (const [geo, mat] of [[steel, metal], [edge, energy]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; q.add(m); } q.position.set((0.098 - 0.004 * i) * s, (1 - i) * 0.0205 * s, 0.022 * s); q.rotation.y = 0.35 + i * 0.42; hand.add(q); each.push(q); }
  g.add(hand); let k = 1, left = 0;
  Object.assign(g.userData, {
    muzzle: new THREE.Vector3(0.14 * s, 0, 0), size: 0.26 * s, glow, stars: true,
    fire(wait = 0) { k = 0; left = wait; }, update(dt) { if (k >= 1) return; if ((left -= dt) > 0) return; k = Math.min(1, k + dt / 0.27); const e = Math.max(0, (k - 0.55) / 0.45); hand.visible = e > 0; hand.position.x = (e - 1) * 0.05 * s; hand.scale.setScalar(Math.max(0.01, 0.5 + e * 0.5)); },
    setGlow(hex) { energy.emissive.set(hex); },
  });
  return g;
}

// ---------------- the charms under way: one pool for each scene. fly(from, to, { color, of, h, side, wait }): of: who it
// follows ({ x, y, z }, read each frame) and how high up them; it swings out to one side and comes in. What it does when it
// gets there is the thrower's business (katana.js); here it is only seen
// star: a throwing star instead: straight, flat and spinning, and quicker; one that meets nobody stays where it struck for a moment
const POOLS = new WeakMap(), SPEED = 46, STAR_V = 62;
export const flight = (len, star = false) => (star ? Math.max(0.03, len / STAR_V) : Math.max(0.08, len / SPEED));
// (make: false only asks whether there is one)
export function charmsOf(scene, make = true) { let p = POOLS.get(scene); if (!p && make) POOLS.set(scene, (p = new Charms(scene))); return p; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _c = new THREE.Color(), _y = new THREE.Vector3(0, 1, 0), _c2 = new THREE.Vector3(), _w = new THREE.Color(0xffffff);
class Charms {
  constructor(scene) {
    this.scene = scene; this.users = 0; this.N = lean() ? 32 : 72; this.i = 0; this.last = performance.now(); this.live = 0;
    const sheet = new THREE.PlaneGeometry(0.1, 0.22), tail = new THREE.ConeGeometry(0.045, 1, 6, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
    const make = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, this.N); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3).fill(1), 3); m.frustumCulled = false; m.name = 'sword-fx'; m.count = 0; m.visible = false; scene.add(m); return m; };
    this.sheet = make(sheet, new THREE.MeshBasicMaterial({ name: 'charm-sheets', map: charmTexture(), side: THREE.DoubleSide, toneMapped: false }));
    this.tail = make(tail, new THREE.MeshBasicMaterial({ name: 'charm-tails', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.star = make(starParts(STAR_R * 1.25, { edge: 0xffffff }).both, new THREE.MeshBasicMaterial({ name: 'throwing-stars', vertexColors: true, side: THREE.DoubleSide, toneMapped: false })); this.all = [this.sheet, this.tail, this.star];
    this.list = Array.from({ length: this.N }, () => ({ on: false, from: new THREE.Vector3(), to: new THREE.Vector3(), mid: new THREE.Vector3(), p: new THREE.Vector3(), col: new THREE.Color() }));
  }
  fly(from, to, { color = 0x4dffb0, of = null, h = 1, side = 0, wait = 0, star = false } = {}) {
    const s = this.list[this.i]; this.i = (this.i + 1) % this.N;
    s.on = true; s.from.copy(from); s.to.copy(to); s.of = of; s.h = h; s.t = -wait; s.T = flight(from.distanceTo(to), star); s.star = star; if (star) side = 0; s.roll = Math.random() * 6.3; s.col.set(color);
    _d.subVectors(to, from); const l = _d.length(); _e.crossVectors(_d, _y).normalize(); s.bow = _e.multiplyScalar(side * l * 0.16).clone(); s.bow.y += Math.abs(side) * l * 0.05; s.p.copy(from);
    this.live = 1; for (const m of this.all) m.visible = true;
  }
  tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); if (dt < 0.002) return; this.last = now; if (!this.live) return;
    let n = 0, st = 0, tl = 0;
    for (const s of this.list) {
      if (!s.on) continue;
      s.t += dt; if (s.t < 0) { this.live = 1; continue; } if (s.of) s.to.set(s.of.x, s.of.y + s.h, s.of.z);
      const k = s.t / s.T;
      if (s.star) {
        const stuck = k >= 1, kk = Math.min(1, k); if (stuck && (s.of || s.t > s.T + 1.2)) { s.on = false; continue; }
        _p.lerpVectors(s.from, s.to, kk); _d.subVectors(s.to, s.from).normalize(); _e.crossVectors(_d, _y).normalize(); _c2.crossVectors(_e, _d);
        _q.setFromUnitVectors(_y, _c2); _q2.setFromAxisAngle(_y, s.roll - Math.min(s.t, s.T) * 42); this.star.setMatrixAt(st, _m.compose(_p, _q.multiply(_q2), _s.setScalar(1))); this.star.setColorAt(st++, _c.copy(s.col).lerp(_w, 0.55));
        if (!stuck) { const len = Math.min(1.5, s.t * STAR_V * 0.6); _q.setFromUnitVectors(_y, _d); this.tail.setMatrixAt(tl, _m.compose(_p, _q, _s.set(0.34, len, 0.34))); this.tail.setColorAt(tl++, _c.copy(s.col).multiplyScalar(0.8)); }
        continue;
      }
      if (k >= 1) { s.on = false; papersOf(this.scene).burst(s.to, 2, { r: 0.1, speed: 1.6, floor: s.of ? s.of.y : s.to.y - 1.2, life: 1.2 }); continue; }
      const at = (q, out) => out.lerpVectors(s.from, s.to, q).addScaledVector(s.bow, Math.sin(q * Math.PI)); at(k, _p); at(Math.min(1, k + 0.03), _d).sub(_p).normalize();
      _q.setFromUnitVectors(_y, _d); _q2.setFromAxisAngle(_y, s.roll + s.t * 16); this.sheet.setMatrixAt(n, _m.compose(_p, _q2.premultiply(_q), _s.setScalar(1.15)));
      const len = Math.min(1.7, s.t * SPEED * 0.7); this.tail.setMatrixAt(tl, _m.compose(_p, _q, _s.set(Math.min(1, s.t * 9), len, Math.min(1, s.t * 9)))); this.sheet.setColorAt(n, _c.set(1, 1, 1)); this.tail.setColorAt(tl++, _c.copy(s.col).multiplyScalar(1.5)); n++;
    }
    for (const [m, c] of [[this.sheet, n], [this.tail, tl], [this.star, st]]) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    this.live = this.list.some((s) => s.on) ? 1 : 0;
  }
  release() { if (--this.users > 0) return; for (const m of this.all) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); } POOLS.delete(this.scene); }
}
