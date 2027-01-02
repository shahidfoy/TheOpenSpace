import * as THREE from 'three';

// WHAT A GREAT ONE WEARS, the cloth of it (goddess.js): the one picture everything is cut from, and sheets that hang, lag and
// float. A sheet is a grid of points worked out afresh for every picture, all of them in one geometry.
const { sin, cos, PI, min, max, abs } = Math;

// where on her things are, measured at rest (metres, +z forward, x: her left)
export function place(vrm, at) {
  const r = { head: at('head'), neck: at('neck'), chest: at('upperChest'), waist: at('spine'), hips: at('hips'), foot: at('leftFoot') }; for (const [k, s] of [['L', 'left'], ['R', 'right']]) r[`sh${k}`] = at(`${s}Shoulder`); for (const [k, s] of [['L', 'left'], ['R', 'right']]) { r[`arm${k}`] = at(`${s}UpperArm`); r[`fore${k}`] = at(`${s}LowerArm`); r[`hand${k}`] = at(`${s}Hand`); r[`mid${k}`] = at(`${s}MiddleProximal`); r[`thumb${k}`] = at(`${s}ThumbProximal`); }
  const top = [], hair = [], face = [], v = new THREE.Vector3(); vrm.scene.traverse((o) => { if (!o.isMesh) return; const n = [].concat(o.material)[0].name, L = /CLOTH/.test(n) && !/Shoes/.test(n) ? top : /HAIR/i.test(n) ? hair : /Face_\d+_SKIN/.test(n) ? face : null; if (!L) return; const g = o.geometry, p = g.attributes.position, used = new Uint8Array(p.count); for (let i = 0; i < g.index.count; i++) used[g.index.getX(i)] = 1; for (let i = 0; i < p.count; i++) if (used[i]) { v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); L.push([v.x, v.y, v.z]); } });
  // how far forward (s 1) or back (s -1) her clothes or her hair stand at a place
  const out = (L, s, d) => (x, y, r = 0.02) => { let z = -9; for (const q of L) if (abs(q[0] - x) < r && abs(q[1] - y) < r) z = max(z, q[2] * s); return z > -9 ? z * s : d; };
  r.front = out(top, 1, 0.09); r.back = out(top, -1, -0.09); r.brow = out(hair.concat(face), 1, 0.12); r.face = out(face, 1, 0.1); r.nape = out(hair, -1, -0.12); r.crown = max(...hair.map((q) => q[1]));
  // half her width and depth at a height
  r.round = (y, h = 0.02) => { let x = 0, a = -9, b = 9; for (const q of top) if (abs(q[1] - y) < h && abs(q[0]) < 0.2) { x = max(x, abs(q[0])); a = max(a, q[2]); b = min(b, q[2]); } return { x: x || 0.13, z: a > -9 ? (a - b) / 2 : 0.1, c: a > -9 ? (a + b) / 2 : 0 }; };
  r.side = (y, h = 0.02) => { let x = 0; for (const q of hair) if (abs(q[1] - y) < h) x = max(x, abs(q[0])); return x; };
  return r;
}

// ---------------- the picture. AT: what is where on it, [x, y, w, h] of 1024; it must have a `plain`, which is left white
export const uvOf = (AT) => (k, u, v) => { const [x, y, w, h] = AT[k], p = 2; return [(x + p + (w - 2 * p) * u) / 1024, 1 - (y + p + (h - 2 * p) * v) / 1024]; };
// painter(AT, size) → { g, box(name, (w, h) => draw), down(h, [0, colour], …) a gradient down it, R() chance (the same each time), both(w, x, f) for what
// goes round her and meets itself, done() → the texture }, and brushes: everything as gold is laid on lacquer, in thin lines
export function painter(AT, size, gold = '#c9923a') {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 1024, size / 1024); g.lineCap = g.lineJoin = 'round'; let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = (k, f) => { const [x, y, w, h] = AT[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); }, down = (h, ...L) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [k, col] of L) q.addColorStop(k, col); return q; };
  const both = (w, x, f) => { f(x); f(x - w); f(x + w); };
  const curve = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
  // a spider lily: petals that roll back, and long threads
  const lily = (x, y, r, a, col, lw = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = g.fillStyle = col; for (let i = 0; i < 6; i++) { g.save(); g.rotate((i - 2.5) * 0.56); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * 0.1, -r * 0.5, -r * 0.05, -r * 0.8, r * 0.3, -r * 0.74); g.bezierCurveTo(r * 0.06, -r * 0.7, r * 0.05, -r * 0.4, 0, 0); g.fill(); g.lineWidth = lw * 0.7; curve(0, 0, -r * 0.3, -r * 0.7, -r * 0.1, -r * 1.16); g.beginPath(); g.arc(-r * 0.1, -r * 1.16, lw * 1.1, 0, 7); g.fill(); g.restore(); } g.lineWidth = lw; curve(0, 0, r * 0.1, r * 0.9, -r * 0.05, r * 1.9); g.restore(); };
  // a crane in flight, every feather a line
  const crane = (x, y, r, a, s = 1, col = gold) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s * r, r); g.strokeStyle = g.fillStyle = col; g.lineWidth = 1.1 / r; curve(-0.5, 0.1, 0.1, -0.05, 0.45, -0.2, 0.7, -0.34, 1.05, -0.3); curve(-0.5, 0.14, 0.15, 0.14, 0.5, -0.12); g.beginPath(); g.moveTo(1.02, -0.33); g.lineTo(1.2, -0.27); g.lineTo(1.02, -0.27); g.fill(); for (const u of [-1, 1]) for (let i = 0; i < 9; i++) { const k = i / 8, x0 = 0.25 - k * 0.45; g.lineWidth = (1.3 - k * 0.5) / r; curve(x0, u * 0.03, x0 - 0.02, u * (0.5 - k * 0.2), x0 - 0.35 - k * 0.1, u * (1.0 - k * 0.62)); } for (let i = 0; i < 4; i++) curve(-0.45, 0.12, -0.7, 0.14, -0.95, 0.02 + i * 0.09); g.fillStyle = '#c01828'; g.beginPath(); g.arc(1.0, -0.325, 0.035, 0, 7); g.fill(); g.restore(); };
  const waves = (w, y0, y1, r, col, lw = 0.7) => { g.strokeStyle = col; g.lineWidth = lw; let row = 0; for (let y = y0; y < y1 + r; y += r * 0.5, row++) for (let x = (row % 2) * r; x < w + r; x += r * 2) for (const k of [1, 0.72, 0.44]) { g.beginPath(); g.arc(x, y, r * k, PI, 0); g.stroke(); } };
  const mist = (w, y, a, col) => { g.strokeStyle = col; g.lineWidth = 0.8; for (let n = 0; n < 4; n++) { g.beginPath(); for (let x = 0; x <= w; x += 8) { const Y = y + n * 5 + sin(x / w * PI * 4 + a) * 12 + sin(x / w * PI * 10 + a * 2 + n * 0.3) * 4; x ? g.lineTo(x, Y) : g.moveTo(x, Y); } g.stroke(); } };
  const done = () => { g.fillStyle = '#fff'; g.fillRect(...AT.plain); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { g, box, down, both, R, done, curve, lily, crane, waves, mist };
}

// ---------------- the sheets
// add(nu, nv, { of: which part of the picture, kind, color, closed: u meets itself, flip, fine: how much thinner its line of ink is, 0 to 0.4 }) → { p: its points, nu × nv × xyz }
export class Sheets {
  constructor(uv) { this.uv = uv; this.list = []; this.n = 0; this.idx = []; this.uvs = []; this.cols = []; this.kinds = []; }
  add(nu, nv, { of = 'plain', kind = 0, color = 0xffffff, closed = false, flip = false, map = (u, v) => [u, v], shade = null, fine = null } = {}) {
    const s = { nu, nv, at: this.n, closed, flip, p: new Float32Array(nu * nv * 3) }, c = new THREE.Color(color); this.list.push(s);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = i / (nu - 1), v = j / (nv - 1), k = shade ? shade(u, v) : 1; this.uvs.push(...this.uv(of, ...map(u, v))); this.cols.push(c.r * k, c.g * k, c.b * k); this.kinds.push(kind + (fine ? fine(u, v) : 0)); }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = s.at + j * nu + i, b = a + 1, d = a + nu, e = d + 1; if (flip) this.idx.push(a, d, b, b, d, e); else this.idx.push(a, b, d, b, e, d); }
    this.n += nu * nv; return s;
  }
  build() { const g = (this.geo = new THREE.BufferGeometry()); this.P = new THREE.BufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.N = new THREE.BufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.cols, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.kinds, 1)); g.setIndex(this.idx); return g; }
  // the points as they now are, and which way each faces
  put() {
    const P = this.P.array, N = this.N.array;
    for (const { nu, nv, at, closed, flip, p } of this.list) { P.set(p, at * 3); const w = flip ? -1 : 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = (j * nu + (i > 0 ? i - 1 : closed ? nu - 2 : 0)) * 3, b = (j * nu + (i < nu - 1 ? i + 1 : closed ? 1 : i)) * 3, c = ((j > 0 ? j - 1 : 0) * nu + i) * 3, d = ((j < nv - 1 ? j + 1 : j) * nu + i) * 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; let x = (vy * uz - vz * uy) * -w, y = (vz * ux - vx * uz) * -w, z = (vx * uy - vy * ux) * -w; const l = Math.hypot(x, y, z) || 1, o = (at + j * nu + i) * 3; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; } }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
}
// a line of points that would lie along `want` and comes after it, the later the further down. go: how she moved since (in her own metres)
export class Trail {
  constructor(n, fast = 20, slow = 4) { this.n = n; this.p = new Float32Array(n * 3); this.want = new Float32Array(n * 3); this.fast = fast; this.slow = slow; this.new = true; }
  step(d, go) { const { p, want, n } = this; if (this.new) { p.set(want); this.new = false; return; } const c = cos(go.turn), s = sin(go.turn); for (let i = 0; i < n; i++) { const k = i / (n - 1), o = i * 3, r = 1 - Math.exp(-d * (this.fast + (this.slow - this.fast) * Math.sqrt(k))), x = p[o] - go.x, z = p[o + 2] - go.z, h = k * 0.8; const X = p[o] + (x * c - z * s - p[o]) * h, Z = p[o + 2] + (x * s + z * c - p[o + 2]) * h; p[o] = X + (want[o] - X) * r; p[o + 1] += -go.y * h + (want[o + 1] - p[o + 1]) * r; p[o + 2] = Z + (want[o + 2] - Z) * r; } }
}

// a ribbon along a trail: how wide it is at u, and how it twists
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export const ribbon = ({ T, g }, n, wide, twist, dip = 0) => { for (let i = 0; i < n; i++) { const i0 = max(0, i - 1) * 3, i1 = min(n - 1, i + 1) * 3, p = T.p, u = i / (n - 1); _a.set(p[i1] - p[i0], p[i1 + 1] - p[i0 + 1], p[i1 + 2] - p[i0 + 2]).normalize(); const a = twist(u); _b.set(cos(a), 0, sin(a)).addScaledVector(_a, -_a.dot(_b)).normalize(); _c.crossVectors(_a, _b); for (let j = 0; j < 3; j++) { const o = (j * n + i) * 3, h = (j - 1) * wide(u); for (let c = 0; c < 3; c++) g.p[o + c] = p[i * 3 + c] + _b.getComponent(c) * h - (j === 1 ? _c.getComponent(c) * dip : 0); } } };
