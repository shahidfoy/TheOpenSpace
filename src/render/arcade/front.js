// THE ARCADES' FRONTS, each on the wall of the surveyed building at its address and each built after photographs of the real one
// (data/arcades.js says what it looks like; shopArt.js paints its boards): posts, headers and steps that take the street's
// light, lit boards, and an open front with a room behind it (portal.js). In the zone's own metres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCADES } from '../../data/arcades.js';
import { nightSign } from '../osm/signLight.js';
import { BOARDS } from './shopArt.js';
import { portal } from './portal.js';

export const DOOR_W = 5, REACH_OUT = 3; // how wide the way in is, and how far out in front of it you can go in from (m)
const PORCH = 0.95; // it stands this far out from the wall, over whatever shop windows the building had there
const IN = 0.42; // and its opening is set back this far

// a front being put together: x across it (0 its middle), y up from the pavement, z out from the wall
class Kit {
  constructor(A, group) { this.A = A; this.G = group; this.hard = []; this.lit = []; }
  shape(g, color, glow = false) { const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (glow ? this.lit : this.hard).push(g); }
  box(x0, y0, z0, x1, y1, z1, color, glow = false) { this.shape(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color, glow); }
  board(name, x, y, z, w, h, { keep = 0.5, turn = 0, tilt = 0 } = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.pic(name, keep)); m.position.set(x, y, z); m.rotation.set(tilt, turn, 0, 'YXZ'); this.G.add(m); return m; }
  pic(name, keep) { return nightSign(new THREE.MeshBasicMaterial({ map: ((this.maps ||= {})[name] ||= BOARDS[name]()) }), keep); }
  // a header that swells out over the pavement by b m, with a board bent round it
  bow(name, x, y0, y1, z, w, b, cap, keep = 0.5) {
    const R = (w * w / 4 + b * b) / (2 * b), a = Math.asin(w / 2 / R), face = new THREE.CylinderGeometry(R, R, y1 - y0, 28, 1, true, -a, 2 * a), m = new THREE.Mesh(face, this.pic(name, keep)); m.position.set(x, (y0 + y1) / 2, z + b - R); this.G.add(m);
    const S = new THREE.Shape(); S.moveTo(-w / 2, 0.3); S.lineTo(-w / 2, 0); for (let i = 1; i <= 28; i++) { const t = -a + (2 * a * i) / 28; S.lineTo(Math.sin(t) * R, -(Math.cos(t) * R - R + b)); } S.lineTo(w / 2, 0.3); S.closePath();
    for (const [ya, yb, o] of [[y0 - 0.07, y0, 0.05], [y1, y1 + 0.07, 0.05]]) this.shape(new THREE.ExtrudeGeometry(S, { depth: yb - ya, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(x, ya, z + o).toNonIndexed(), cap);
  }
  // the way in: a room behind it from x0 to x1, h high, between jambs and under a soffit with lamps in it
  open(x0, x1, h, { jamb = '#24262c', soffit = '#e9eaee', step = '#bdbab4', bars = [], lamps = 4, ...room } = {}) {
    const z = PORCH - IN, w = x1 - x0, m = portal(this.A, w, h, room); m.position.set((x0 + x1) / 2, h / 2, z); this.G.add(m);
    this.box(x0, -0.9, z - 0.3, x1, 0.015, PORCH + 0.02, step); this.box(x0, h, z - 0.1, x1, h + 0.1, PORCH - 0.01, soffit); for (const s of [x0 - 0.1, x1]) this.box(s, 0, z - 0.1, s + 0.1, h + 0.1, PORCH, jamb);
    for (let i = 0; i < lamps; i++) { const x = x0 + (i + 0.5) * w / lamps; this.box(x - 0.09, h - 0.012, z + 0.13, x + 0.09, h + 0.02, z + 0.31, '#fff6dd', true); } for (const x of bars) this.box(x - 0.035, 0, z, x + 0.035, h, z + 0.07, jamb);
  }
  // the wall of the building over the shop: metal panels with a groove between them, from x0 to x1 and y0 to y1, z out
  panels(x0, y0, x1, y1, z, nx, ny, colors) { const a = (x1 - x0) / nx, b = (y1 - y0) / ny; this.box(x0, y0, -0.1, x1, y1, z - 0.05, '#5d626a'); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.box(x0 + i * a + 0.02, y0 + j * b + 0.02, z - 0.06, x0 + (i + 1) * a - 0.02, y0 + (j + 1) * b - 0.02, z, colors[(i * 5 + j * 3) % colors.length]); }
  // the same going round a corner: a quarter of a drum of radius r about (x, z)
  round(x, z, r, y0, y1, ny, colors) { const b = (y1 - y0) / ny, turn = (R, a, c, k) => this.shape(new THREE.CylinderGeometry(R, R, c - a, 14, 1, false, -Math.PI / 2, Math.PI / 2).translate(x, (a + c) / 2, z), k); turn(r - 0.05, y0, y1, '#5d626a'); for (let j = 0; j < ny; j++) turn(r, y0 + j * b + 0.02, y0 + (j + 1) * b - 0.02, colors[j % colors.length]); }
  done(mats) {
    const g = (l) => { const m = mergeGeometries(l.map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; })); return m; };
    const a = new THREE.Mesh(g(this.hard), mats?.prop || new THREE.MeshBasicMaterial({ vertexColors: true })); a.castShadow = a.receiveShadow = true; a.name = 'arcade-front'; this.G.add(a);
    if (this.lit.length) { const b = new THREE.Mesh(g(this.lit), nightSign(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.9)); b.name = 'arcade-front-lit'; this.G.add(b); }
  }
}
const Z = PORCH;
const FRONTS = {
  // a corner shop in silver panels: glass doors under a white band that swells out, a lit panel beside them, black stairs
  'gigo-shibuya'(k) {
    const w = 8, top = 5.3; k.box(-4, -0.9, -0.3, 4, top, Z - IN - 0.02, '#a9adb3'); for (let i = 0; i < 8; i++) k.box(-4 + i, 4.95, 0.3, -3.03 + i, top + 0.9, Z - 0.1 - (i % 2) * 0.012, '#c3c7cc');
    k.box(-4, -0.9, 0, -3.72, 3, Z, '#b4b8be'); k.box(-3.72, -0.9, 0, -3.05, 3, Z - 0.05, '#17181d'); k.board('gigoFloors', -3.385, 1.75, Z - 0.03, 0.56, 1.12);
    k.open(-2.95, 1.6, 2.92, { jamb: '#22242b', bars: [-1.8, -0.68, 0.45], step: '#c9c7c2', glass: 0.45 }); k.box(-2.95, 2.55, Z - IN + 0.02, 1.6, 2.61, Z - IN + 0.09, '#22242b');
    k.box(1.7, -0.9, 0, 3.05, 3, Z, '#dfe2e6'); k.board('gigoPillar', 2.375, 1.52, Z + 0.012, 1.02, 2.9); k.box(3.05, -0.9, 0, 4, 3, Z - 0.06, '#b4b8be'); k.box(3.2, 0.1, 0, 3.85, 2.9, Z - 0.03, '#1d2028'); k.board('gigoFloors', 3.525, 1.75, Z - 0.015, 0.5, 1);
    k.box(-4, 3.0, 0, 4, 3.06, Z + 0.1, '#e8262c'); k.bow('gigoBand', 0, 3.06, 4.92, Z, w, 0.42, '#dfe3e8', 0.46); for (let i = 0; i < 6; i++) k.box(-3.2 + i * 1.28, 2.975, Z + 0.12, -3.02 + i * 1.28, 2.99, Z + 0.3, '#fff6dd', true);
    // and the building it is in: not a window in it, pale panels that go round the corner, and a ladder of lit boards
    const P = ['#cdd1d6', '#c6cacf', '#d3d6da', '#c9cdd3']; k.panels(-6.4, 6.0, 6.45, 19.3, 0.3, 8, 12, P); k.round(-6.4, -2.1, 2.4, 6.0, 19.3, 12, P); k.box(-8.8, 6.0, -7.7, -8.3, 19.3, -2.1, '#c6cacf'); k.box(-6.4, 19.3, -0.4, 6.5, 19.6, 0.42, '#9fa4ab');
    k.box(1.55, 7.0, 0.2, 6.15, 18.5, 0.78, '#20232a'); k.board('gigoStack', 3.85, 12.75, 0.79, 4.5, 11.25, { keep: 0.55 }); for (let i = 0; i < 6; i++) for (const x of [1.42, 6.28]) k.box(x - 0.13, 7.4 + i * 2.1, 0.28, x + 0.13, 7.52 + i * 2.1, 0.6, '#5d626a');
  },
  // red: a header swelling out over the way in, and beside it the tall red wall. The yellow board above, in white tiles
  'taito-shibuya'(k) {
    k.box(-4, -0.9, -0.3, 4, 7.9, Z - IN - 0.02, '#d9d7d2'); for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) k.box(-4 + i + 0.015, 4.5 + j * 0.85, 0.3, -3.015 + i, 5.32 + j * 0.85, Z - 0.2, '#e4e2dd');
    k.box(-4, -0.9, 0, -3.7, 4.4, Z, '#15151a'); k.open(-3.6, 0.55, 2.72, { jamb: '#c4111c', soffit: '#f4efe8', step: '#e9d9d2', glass: 0.08, H: 3.2 }); k.box(-3.7, 2.82, 0, 0.7, 4.4, Z - 0.02, '#c4111c'); k.bow('taitoHead', -1.5, 2.95, 4.05, Z - 0.03, 4.36, 0.5, '#b30c17', 0.6); k.box(-3.6, 2.8, Z - 0.02, 0.6, 2.86, Z + 0.1, '#ffd77a', true);
    k.box(0.65, -0.9, 0, 4, 4.4, Z + 0.06, '#cf1621'); k.board('taitoWall', 2.38, 2.2, Z + 0.075, 2.98, 4.26, { keep: 0.6 }); k.box(3.9, -0.9, 0, 4.02, 4.4, Z + 0.1, '#8f0b14');
    k.board('taitoStrip', 0, 7.42, Z - 0.05, 7.9, 0.68, { keep: 0.6 }); k.box(-3.98, 7.05, 0.2, 3.98, 7.8, Z - 0.07, '#c9c7c2'); k.box(-3.75, 4.72, 0.2, 3.75, 6.92, Z - 0.02, '#1b1913'); k.board('taitoBoard', 0, 5.82, Z - 0.005, 7.4, 2.12, { keep: 0.6 });
    for (const x of [-2.6, -0.9, 0.9, 2.6]) { k.box(x - 0.02, 6.95, Z - 0.05, x + 0.02, 7.0, Z + 0.5, '#2a2a2e'); k.box(x - 0.12, 6.9, Z + 0.42, x + 0.12, 7.02, Z + 0.56, '#2a2a2e'); }
    k.box(-3.95, 0.02, Z + 0.02, -3.35, 0.06, Z + 0.4, '#2a2a2e'); k.board('taitoStand', -3.65, 0.62, Z + 0.24, 0.6, 1.12, { tilt: -0.16 });
  },
  // the stone entrance of the EST building: pillars, the lit list of floors, a lobby with the glass wall further in
  'gigo-miyamasuzaka'(k) {
    const stone = ['#b9b5a8', '#c4c0b3', '#bdb9ac', '#c8c4b8']; k.box(-4, -0.9, -0.3, 4, 7.0, Z - IN - 0.02, '#8f8b80');
    for (const [x0, x1] of [[-4, -2.95], [2.95, 4]]) for (let j = 0; j < 10; j++) k.box(x0, j ? j * 0.62 - 0.02 : -0.9, 0, x1, j * 0.62 + 0.585, Z + (x0 < 0 ? 0.05 : 0), stone[(j * 3 + (x0 > 0 ? 1 : 0)) % 4]);
    k.open(-2.85, 2.85, 4.85, { jamb: '#6d6a60', soffit: '#2a2826', step: '#dcd3bd', near: 4.2, D: 15, H: 5.0, glass: 0.05, lamps: 7 }); for (const s of [-1, 1]) { k.box(s * 2.05 - 0.62, 0.015, Z - 0.36, s * 2.05 + 0.62, 0.04, Z - 0.02, '#d63a2c'); k.box(s * 2.05 - 0.36, 0.04, Z - 0.28, s * 2.05 + 0.36, 0.045, Z - 0.1, '#f2f3f3'); }
    k.box(-4, 4.97, 0, 4, 5.11, Z + 0.12, '#4b4840'); k.box(-4, 5.11, 0, 4, 6.15, Z + 0.02, '#a8a497'); k.board('gigoLintel', 0, 5.63, Z + 0.035, 6.6, 0.82, { keep: 0.48 }); k.box(-3.36, 5.18, Z, 3.36, 5.215, Z + 0.06, '#6f7076'); k.box(-4, 6.15, 0, 4, 6.9, Z - 0.06, '#c4c0b3'); k.box(-4, 6.9, -0.1, 4, 7.05, Z + 0.06, '#8f8b80');
    // the big yellow sign that hangs in the porch, under the dark ceiling with its rows of round lamps
    k.box(0.7, 3.42, Z - 0.34, 2.6, 4.6, Z - 0.16, '#f2b414'); k.board('estSign', 1.65, 4.01, Z - 0.15, 1.86, 1.14, { keep: 0.6 }); for (const x of [1.0, 2.3]) k.box(x - 0.015, 4.6, Z - 0.27, x + 0.015, 4.9, Z - 0.24, '#17161a');
    k.box(-3.86, 0.42, Z, -3.08, 2.96, Z + 0.13, '#8f9296'); k.board('estFloors', -3.47, 1.69, Z + 0.137, 0.74, 2.46, { keep: 0.48 }); 
    // the blue sign out over the pavement
    k.box(4.02, 3.85, Z - 0.1, 4.14, 6.2, Z + 0.62, '#22242b'); k.board('gigoPillar', 4.15, 5.02, Z + 0.26, 0.66, 2.25, { turn: Math.PI / 2 }); k.board('gigoPillar', 4.01, 5.02, Z + 0.26, 0.66, 2.25, { turn: -Math.PI / 2 });
  },
  // a black ground floor, wide open; the big screen in a black frame over it, and the white pillar of signs between
  'adores-shibuya'(k) {
    const K = '#1c1d21'; k.box(-5.5, -0.9, -0.3, 5.5, 3.5, Z - IN - 0.02, K); k.box(-5.5, -0.9, 0, -5.2, 3.5, Z, '#24262b'); k.box(5.2, -0.9, 0, 5.5, 3.5, Z, '#24262b');
    k.open(-0.35, 5.1, 2.9, { jamb: '#101114', soffit: '#2a2b30', step: '#8d8a84', D: 14, glass: 0.06, lamps: 5 });
    k.box(-5.2, -0.9, 0, -1.6, 0.12, Z - 0.05, '#2b2c31'); k.box(-5.2, 0.12, 0, -1.6, 3.0, Z - IN, '#101217'); k.board('capsules', -4.4, 1.0, Z - 0.12, 1.5, 1.72, { keep: 0.5 }); k.box(-5.15, 0.12, Z - IN, -3.63, 1.88, Z - 0.13, '#d5d7dd'); for (const x of [-3.5, -2.55, -1.62]) k.box(x - 0.04, 0.1, Z - IN, x + 0.04, 3, Z - 0.1, '#3a3c43');
    k.box(-3.46, 0.15, Z - IN, -1.66, 2.95, Z - 0.2, '#1a2027'); k.box(-3.3, 2.7, Z - 0.19, -1.8, 2.74, Z - 0.17, '#fff6dd', true); k.box(-3.44, 1.02, Z - 0.19, -1.68, 1.05, Z - 0.16, '#6a6d75');
    k.box(-1.52, -0.9, 0, -0.48, 3.3, Z + 0.18, '#f0f0ee'); k.board('adoresPillar', -1.0, 1.66, Z + 0.192, 0.98, 2.62 * 1.2, { keep: 0.48 });
    k.box(-5.5, 3.0, 0, 5.5, 3.62, Z + 0.1, K); k.box(-5.3, 3.02, Z + 0.1, 5.3, 3.05, Z + 0.13, '#fff1d6', true); k.box(-5.6, 3.62, 0, 5.6, 8.35, Z + 0.22, '#141519');
    k.board('adoresHead', 0, 7.98, Z + 0.235, 10.9, 0.62, { keep: 0.48 }); k.box(-5.42, 3.8, Z + 0.22, 1.92, 7.6, Z + 0.3, '#08090b'); k.board('adoresScreen', -1.75, 5.7, Z + 0.312, 7.1, 3.62, { keep: 0.5 }); k.board('adoresMap', 3.7, 5.7, Z + 0.235, 3.4, 3.76, { keep: 0.48 });
    for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) { k.box(x - 0.02, 8.3, Z, x + 0.02, 8.36, Z + 0.75, '#2a2a2e'); k.box(x - 0.14, 8.22, Z + 0.66, x + 0.14, 8.36, Z + 0.82, '#2a2a2e'); }
    // the building over it: green glass from side to side, between dark bars
    const y0 = 5.2, y1 = 28.7, X = 12.9, ny = 7, nx = 16; k.box(-X, y0 - 0.2, -0.1, X, y1 + 0.25, 0.6, '#23302f'); k.board('adoresGlass', 0, (y0 + y1) / 2, 0.615, X * 2, y1 - y0, { keep: 0.42 });
    for (let i = 0; i <= nx; i++) { const x = -X + i * X * 2 / nx; k.box(x - (i % 4 ? 0.045 : 0.1), y0, 0.6, x + (i % 4 ? 0.045 : 0.1), y1, i % 4 ? 0.72 : 0.82, '#1b2524'); } for (let j = 0; j <= ny; j++) { const y = y0 + j * (y1 - y0) / ny; k.box(-X, y - 0.09, 0.6, X, y + 0.09, 0.76, '#1b2524'); } k.box(-X - 0.1, y1, -0.4, X + 0.1, y1 + 0.5, 0.9, '#2c3a38');
  },
};
export function arcadeFront(A, ground, mats) { const G = new THREE.Group(); G.name = `arcade-${A.id}`; G.position.set(A.x, ground, A.z); G.rotation.y = A.yaw; const k = new Kit(A, G); FRONTS[A.id](k); k.done(mats); return G; }
export function arcadeFronts(field, mats) { const G = new THREE.Group(); G.name = 'arcades'; for (const A of ARCADES) { const n = [Math.sin(A.yaw), Math.cos(A.yaw)]; G.add(arcadeFront(A, field(A.x + n[0] * 1.1, A.z + n[1] * 1.1) ?? 15, mats)); } return G; }
// where you stand before the way in, d m out from the wall: [x, z]
export const doorstep = (A, d = PORCH + 1.4) => { const s = Math.sin(A.yaw), c = Math.cos(A.yaw); return [A.x + c * A.door + s * d, A.z - s * A.door + c * d]; };
// where the glass doors of its room are out here (outside.js): right before the face of the front, y the pavement's height
export const doorway = (A, group, y) => { const s = Math.sin(A.yaw), c = Math.cos(A.yaw), d = PORCH + 0.13; return new THREE.Matrix4().makeRotationY(A.yaw).setPosition(A.x + c * A.door + s * d + group.x, y, A.z - s * A.door + c * d + group.z); };
// what you bump into: { ring, y0, y1 } (plateau.js solids)
export const arcadeSolids = (field) => ARCADES.map((A) => { const s = Math.sin(A.yaw), c = Math.cos(A.yaw), y = field(A.x + s * 0.9, A.z + c * 0.9) ?? 15; return { ring: [[-1, -0.5], [1, -0.5], [1, PORCH], [-1, PORCH]].flatMap(([u, v]) => { const a = u * A.w / 2; return [A.x + c * a + s * v, A.z - s * a + c * v]; }), y0: y - 0.8, y1: y + 8 }; });
// is (x, z), in the zone's metres, right in front of one? side: how far past its ends that still counts, out: how far from the wall
export const inFront = (x, z, side = 1, out = 4.5) => ARCADES.some((A) => { const dx = x - A.x, dz = z - A.z, s = Math.sin(A.yaw), c = Math.cos(A.yaw), d = dx * s + dz * c; return d > -1.5 && d < out && Math.abs(dx * c - dz * s) < A.w / 2 + side; });
// the stands, bicycles and awnings the street had where they are now, out of its list (kind, x, z, turn, y, seed: plateau.js shopfronts)
export function clearFronts(shops) { const keep = []; for (let i = 0; i < shops.length; i += 6) if (!inFront(shops[i + 1], shops[i + 2])) for (let k = 0; k < 6; k++) keep.push(shops[i + k]); return keep; }
// what they throw on the pavement at night (nightLights.js)
export const arcadeLights = (field) => ARCADES.flatMap((A) => [[A.a, 1.4, 0.75, 13], [A.b, 3.6, 0.45, 10]].map(([c, d, k, r]) => ({ x: doorstep(A, d)[0], y: (field(A.x, A.z) ?? 15) + 3.2, z: doorstep(A, d)[1], color: new THREE.Color(c).lerp(new THREE.Color('#fff1dc'), 0.35), k, r })));

// the arcade whose way in (x, z), in the zone's metres, is at, or null; and the nearest one: { A, d }
export function doorAt(x, z) {
  for (const A of ARCADES) { const dx = x - A.x, dz = z - A.z, s = Math.sin(A.yaw), c = Math.cos(A.yaw), out = dx * s + dz * c, along = dx * c - dz * s; if (out > -0.6 && out < PORCH + REACH_OUT && Math.abs(along - A.door) < DOOR_W / 2) return A; }
  return null;
}
export function nearestArcade(x, z) { let b = null; for (const A of ARCADES) { const d = Math.hypot(x - A.x, z - A.z); if (!b || d < b.d) b = { A, d }; } return b; }
