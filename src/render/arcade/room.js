// INSIDE AN ARCADE: a scene of its own (the city isn't drawn, or even run, while you are in here). Machines and furniture
// (machines.js) in plastic, chrome and glass that show the room round them, and a floor polished enough to see it all in
// (shine.js). Each shop has the ceiling, the walls, the floor and the corner that the photographs of the real one show.
//   room.scene, room.cabs (data/arcades.js plan()), room.boxes (what is in your way: parkour.js), room.dispose()
//   room.light(renderer): once it can be drawn, a picture of it all round for the reflections; room.tick(dt, at, cam, renderer)
import * as THREE from 'three';
import { GAMES, MAIN, ROOM, VENDS, plan } from '../../data/arcades.js';
import { Screens, marquees, exitSign, texture, fit } from './attract.js';
import { BOARDS, wallArt, floorTile, decorArt } from './shopArt.js';
import { hero } from './heroes.js';
import { machines, roomPaint } from '../vend/machine.js';
import { heroArt } from './heroArt.js';
import { Cranes } from './cranes.js';
import { box, cyl, cut, detail, frame, outline, tube } from './toon.js';
import { PROBE, Parts, Mirror, Probe, gloss, glassPane, floorShine } from './shine.js';
import { SIDE, HW, upright, crane, cranePanes, DECOR } from './machines.js';

const _c = new THREE.Color(), UP = THREE.Object3D.DEFAULT_UP;
const place = (c) => new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0, c.z), new THREE.Quaternion().setFromAxisAngle(UP, c.yaw), new THREE.Vector3().setScalar(c.size || 1));
// a pot of flat pictures or panes: four corners each, counter-clockwise from the lower left
class Pot {
  constructor() { this.pos = []; this.uv = []; this.at = new THREE.Matrix4(); }
  quad(p, uv = [0, 0, 1, 1]) { const v = p.map((q) => new THREE.Vector3(...q).applyMatrix4(this.at)), T = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]; for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(v[i].x, v[i].y, v[i].z); this.uv.push(...T[i]); } }
  // two: seen from behind as well, by a second set of them the other way round (its material is then the same as everybody's)
  mesh(mat, name, two = false) { if (two) for (const [L, k] of [[this.pos, 3], [this.uv, 2]]) for (let i = 0, n = L.length / k; i < n; i++) { const j = (i - (i % 3) + (2 - (i % 3))) * k; for (let q = 0; q < k; q++) L.push(L[j + q]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = name; return m; }
}

const STEEL = { rough: 0.3, metal: 0.9 }, SATIN = { rough: 0.5 }, MATT = { rough: 0.85 }, LAMP = { glow: 2.1 };
const rod = (P, a, b, r, c, o) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); P.add(cyl(r, r, l, 10), c, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], { r: [e.x, e.y, e.z], ...o }); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// THE CEILINGS, each as its shop has it (data/arcades.js lamps)
const LAMPS = {
  // GiGO on Center-gai: everything over your head painted deep blue, beams, pipes and all, and lines of white light at odd angles
  lines(P, w, h, d) {
    for (let z = -1.1; z > -d; z -= 2.2) P.add(box(w, 0.24, 0.16, 0.01), '#1a2a78', [0, h - 0.12, z], SATIN); for (const x of [-4.4, 4.4]) P.add(cyl(0.17, 0.17, d, 20), '#20338c', [x, h - 0.28, -d / 2], { r: [Math.PI / 2, 0, 0], rough: 0.4 }); for (const x of [-1.5, 2.2]) P.add(cyl(0.04, 0.04, d, 10), '#24399a', [x, h - 0.27, -d / 2], { r: [Math.PI / 2, 0, 0], rough: 0.4 }); for (let z = -2.2; z > -d; z -= 3.3) for (const x of [-4.4, 4.4]) P.add(cyl(0.185, 0.185, 0.05, 20), '#31479f', [x, h - 0.28, z], { r: [Math.PI / 2, 0, 0], ...STEEL });
    [0.5, -0.35, 0.2, -0.6, 0.4, -0.2, 0.6, -0.45, 0.3, -0.5].forEach((t, i) => { const x = ((i % 3) - 1) * 3.3 + (i % 2) * 0.6, z = -1.6 - i * 1.5; P.add(box(2.1, 0.035, 0.075, 0.012), '#e8ecf6', [x, h - 0.44, z], { r: [0, t, 0], ...SATIN }).add(box(2.06, 0.03, 0.055, 0.01), '#f4f8ff', [x, h - 0.465, z], { r: [0, t, 0], ...LAMP }); for (const s of [-0.8, 0.8]) P.add(cyl(0.004, 0.004, 0.42, 5), '#aab4d8', [x + Math.cos(t) * s, h - 0.22, z - Math.sin(t) * s], STEEL); });
  },
  // Taito: a smooth pale ceiling full of round lamps, a red band along each side, and garlands
  spots(P, w, h, d, rich) {
    for (let z = -1.1; z > -d; z -= 1.8) for (let x = -5; x <= 5; x += 2) P.add(cyl(0.15, 0.15, 0.02, 24), '#f6efe6', [x, h - 0.008, z], SATIN).add(cyl(0.11, 0.11, 0.02, 22), '#fff2d2', [x, h - 0.014, z], LAMP);
    for (const s of [-1, 1]) { P.add(box(0.5, 0.42, d, 0.03), '#d81420', [s * (w / 2 - 0.25), h - 0.21, -d / 2], { rough: 0.2 }); for (let z = -0.5; z > -d; z -= 0.45) P.add(cyl(0.035, 0.035, 0.03, 12), '#fff0c8', [s * (w / 2 - 0.505), h - 0.21, z], { r: [0, 0, Math.PI / 2], glow: 1.7 }); }
    const C = ['#ff8a1f', '#ffc42e', '#e8432a', '#7db83a'], leaf = cut(outline([[0, -0.085], [0.05, -0.02], [0.035, 0.04], [0, 0.03], [-0.035, 0.04], [-0.05, -0.02]]), 0.004, 0); for (let k = 0; k < 7; k++) { const z = -2 - k * 2.05, n = rich ? 26 : 14, at = (u) => V((u - 0.5) * (w - 1), h - 0.08 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.3, z); P.add(tube(Array.from({ length: 25 }, (_, i) => at(i / 24).toArray()), 0.006, 48, false, 5), '#5a7a2a', [0, 0, 0], MATT); for (let i = 0; i < n; i++) { const q = at((i + 0.5) / n); P.add(leaf, C[(i * 7 + k) % 4], [q.x, q.y - 0.03, q.z], { r: [0.2 * ((i % 3) - 1), i * 1.7, 0.3 * ((i % 5) - 2) / 2], rough: 0.7, s: 1.15 }); } }
  },
  // the EST building: a flat pale ceiling in panels, with square lamps let into it behind white louvres
  panels(P, w, h, d) {
    for (let x = -4.8; x < 6; x += 1.2) P.add(box(0.012, 0.006, d, 0.002), '#b9b2a2', [x, h - 0.002, -d / 2], MATT); for (let z = -1.2; z > -d; z -= 1.2) P.add(box(w, 0.006, 0.012, 0.002), '#b9b2a2', [0, h - 0.002, z], MATT);
    for (let z = -1.8; z > -d; z -= 2.4) for (const x of [-4.2, -0.6, 3]) { P.add(box(1.16, 0.012, 1.16, 0.004), '#fffaf0', [x + 0.6, h - 0.004, z], { glow: 1.5 }).add(cut(frame(1.14, 1.14, 0.01, 0.03), 0.035, 0.003, 3), '#fbf9f3', [x + 0.6, h, z], { r: [Math.PI / 2, 0, 0], ...SATIN }); for (let i = 1; i < 6; i++) P.add(box(1.14, 0.03, 0.01, 0.002), '#f6f3ea', [x + 0.6, h - 0.018, z - 0.57 + i * 0.19], SATIN).add(box(0.01, 0.03, 1.14, 0.002), '#f6f3ea', [x + 0.03 + i * 0.19, h - 0.018, z], SATIN); }
    for (const z of [-3, -8.4, -13.2]) P.add(box(0.7, 0.02, 0.7, 0.01), '#e6e1d4', [-2.4, h - 0.01, z], SATIN).add(box(0.5, 0.012, 0.5, 0.01), '#8d8878', [-2.4, h - 0.022, z], MATT);
  },
  // Adores: a black open ceiling, ducts, and long lamps on rails with spotlights between
  long(P, w, h, d) {
    for (const x of [-4.2, -1.4, 1.4, 4.2]) { P.add(box(0.05, 0.05, d, 0.008), '#34343c', [x, h - 0.3, -d / 2], STEEL); for (let z = -0.7; z > -d + 1.4; z -= 2.6) P.add(box(0.09, 0.04, 2.05, 0.014), '#e9e9ee', [x, h - 0.342, z - 1], SATIN).add(box(0.066, 0.03, 2.0, 0.012), '#fffdf8', [x, h - 0.366, z - 1], LAMP); for (let z = -1.5; z > -d; z -= 2.6) P.add(cyl(0.005, 0.005, 0.3, 5), '#777', [x, h - 0.15, z], STEEL); }
    for (const x of [-2.8, 2.8]) { P.add(box(0.035, 0.035, d, 0.006), '#1f1f25', [x, h - 0.3, -d / 2], SATIN); for (let z = -1.4; z > -d; z -= 1.9) P.add(cyl(0.05, 0.062, 0.15, 16), '#26262d', [x, h - 0.39, z], { r: [0.5, 0, x > 0 ? 0.5 : -0.5], rough: 0.3 }).add(cyl(0.046, 0.046, 0.01, 16), '#fff3d8', [x + (x > 0 ? 0.034 : -0.034), h - 0.455, z - 0.036], { r: [0.5, 0, x > 0 ? 0.5 : -0.5], ...LAMP }); }
    P.add(box(0.6, 0.3, d, 0.02), '#2b2b32', [-5.3, h - 0.2, -d / 2], { rough: 0.4, metal: 0.5 }); for (let z = -0.8; z > -d; z -= 1.6) P.add(box(0.63, 0.33, 0.04, 0.006), '#3a3a43', [-5.3, h - 0.2, z], { rough: 0.4, metal: 0.5 }); for (let z = -2; z > -d; z -= 3.4) P.add(box(w, 0.2, 0.16, 0.01), '#24242a', [0, h - 0.1, z], MATT);
  },
};

function craneSign() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 146; const g = c.getContext('2d'); g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 1024, 146);
  for (const [x, k] of [[70, '#ff5a8a'], [954, '#29b4ff']]) { g.fillStyle = k; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 22 : 50; g.lineTo(x + Math.cos(a) * r, 74 + Math.sin(a) * r); } g.fill(); } fit(g, 'クレーンゲーム', 512, 78, 740, 104, { font: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', fill: '#e8347a' }); return texture(c);
}
// the light and the shade on the floor: what stands on it darkens it round its foot, what is lit throws its colour before it
function floorLight(cabs, cranes, decor) {
  const { w, d } = ROOM, S = 48, c = document.createElement('canvas'); c.width = w * S; c.height = d * S; const g = c.getContext('2d'), X = (x) => (x + w / 2) * S, Z = (z) => (z + d) * S; g.fillStyle = '#7a7a7c'; g.fillRect(0, 0, c.width, c.height);
  const pool = (x, z, r, col, k) => { const l = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * S); l.addColorStop(0, `#${_c.set(col).getHexString()}${Math.round(k * 255).toString(16).padStart(2, '0')}`); l.addColorStop(1, `#${_c.getHexString()}00`); g.fillStyle = l; g.fillRect(X(x) - r * S, Z(z) - r * S, r * 2 * S, r * 2 * S); };
  const shade = (o, a, b) => { g.save(); g.translate(X(o.x), Z(o.z)); g.rotate(-o.yaw); for (let i = 9; i >= 0; i--) { const e = i * 0.035; g.fillStyle = 'rgba(0,0,0,0.11)'; g.beginPath(); g.roundRect(-(a + e) * S, -(b + e) * S, (a + e) * 2 * S, (b + e) * 2 * S, (0.04 + e) * S); g.fill(); } g.restore(); };
  g.globalCompositeOperation = 'lighter'; for (const q of cabs) if (!q.main) pool(q.x + Math.sin(q.yaw) * 0.85, q.z + Math.cos(q.yaw) * 0.85, 0.85, q.game.b, 0.24); for (const q of cranes) pool(q.x + Math.sin(q.yaw) * 1.0, q.z + Math.cos(q.yaw) * 1.0, 1.15, '#fff4ff', 0.3); for (const q of decor) pool(q.x + Math.sin(q.yaw) * (q.b + 0.4), q.z + Math.cos(q.yaw) * (q.b + 0.4), 1, '#ffffff', 0.16);
  g.globalCompositeOperation = 'source-over'; for (const q of cabs) shade(q, q.a || 0.4 * q.size, q.b || 0.36 * q.size); for (const q of cranes) shade(q, 0.6, 0.5); for (const q of decor) shade(q, q.a, q.b);
  for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(0,0,0,0.06)'; g.lineWidth = i * 0.12 * S; g.strokeRect(0, 0, c.width, c.height); } const t = new THREE.CanvasTexture(c); return t;
}

export class Room {
  constructor(A, how = {}) {
    this.A = A; this.scene = new THREE.Scene(); this.scene.name = `arcade-room-${A.id}`; this.scene.background = new THREE.Color('#14101f'); this.done = this.gone = false; this.fine = 1; this.work = this.build(A, how);
  }
  // A PIECE AT A TIME: made in one go it held the street up for half a second as you came near an arcade. step(ms): on with it for
  // so long (one piece at the least); true once all of it is there. (How fine things are cut is one setting for everybody: ours only while we are at it)
  step(ms = Infinity) {
    const t = performance.now(); detail(this.fine);
    try { while (!this.done && !this.gone) { this.done = !!this.work.next().done; detail(this.fine); if (performance.now() - t >= ms) break; } } finally { detail(1); }
    return this.done;
  }
  *build(A, { mirror = 0.5, slow = false, renderer = null } = {}) {
    const { w, d, h } = ROOM, { cabs, cranes, decor, vends } = plan(A), S = this.scene, X = w / 2; this.cabs = cabs; this.spots = [...cabs, ...cranes]; this.vends = vends;
    if (renderer) { this.probe = new Probe(slow ? 128 : 256); this.probe.stand(renderer, S, A.wall); }
    yield;
    this.screens = new Screens(GAMES, slow, slow ? 1 : 1.6); yield; const M = marquees(GAMES); yield; const scr = new Pot(), brd = new Pot(), panes = new Pot(), clear = new Pot(), signs = new Pot(), extra = new Pot(), art = decorArt(A), mat = gloss(), many = gloss(); // (one for the copies, one for the rest: a material drawn both ways has two shaders, and patient.js looks after one)
    detail((this.fine = slow ? 0.6 : 1)); yield;
    const all = new THREE.Group(), pic = (map, o = {}) => new THREE.MeshBasicMaterial({ map, ...o }), put = (gw, gh, m, x, y, z, turn = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), m); o.position.set(x, y, z); o.rotation.y = turn; all.add(o); return o; };

    // the cabinets
    { const up = cabs.filter((c) => !c.main).map((c) => ({ ...c, m: place(c), i: GAMES.indexOf(c.game) })), P = upright(!slow); all.add(P.mesh(many, 'arcade-uprights', up.map((c) => ({ m: c.m, a: c.game.a, b: c.game.b }))));
      const [a, b] = [SIDE[5], SIDE[6]], f = (k, x, o) => [x, a[1] + (b[1] - a[1]) * k + o * 0.345, a[0] + (b[0] - a[0]) * k + o * 0.94], m = [0.2, 1.585, 0.2, 1.815];
      for (const c of up) { for (const p of [scr, brd, panes]) p.at.copy(c.m); scr.quad([f(0.055, -0.318, 0.004), f(0.055, 0.318, 0.004), f(0.955, 0.318, 0.004), f(0.955, -0.318, 0.004)], this.screens.uv(c.i)); panes.quad([f(0.04, -0.325, 0.017), f(0.04, 0.325, 0.017), f(0.97, 0.325, 0.017), f(0.97, -0.325, 0.017)]);
        const at = (y) => 0.2 + (y - 1.56) / 0.28 * 0.04 + 0.006, uv = M.uv(c.i); brd.quad([[-HW + 0.01, m[1], at(m[1])], [HW - 0.01, m[1], at(m[1])], [HW - 0.01, m[3], at(m[3])], [-HW + 0.01, m[3], at(m[3])]], uv); panes.quad([[-HW + 0.01, m[1], at(m[1]) + 0.01], [HW - 0.01, m[1], at(m[1]) + 0.01], [HW - 0.01, m[3], at(m[3]) + 0.01], [-HW + 0.01, m[3], at(m[3]) + 0.01]]); } }
    yield;
    // the crane machines
    { const list = cranes.map((c, i) => ({ m: place(c), a: A.cranes[i % A.cranes.length][0], b: A.cranes[i % A.cranes.length][1] })); all.add(crane(!slow).mesh(many, 'arcade-crane-bodies', list)); const G = cranePanes();
      for (const { m } of list) { clear.at.copy(m); signs.at.copy(m); for (const q of G.big) clear.quad(q); for (const q of G.small) clear.quad(q); signs.quad([[-0.55, 1.918, 0.538], [0.55, 1.918, 0.538], [0.55, 2.082, 0.538], [-0.55, 2.082, 0.538]]); } }
    yield;
    // the shell: ceiling, skirting, the shop's own lamps, and the glass front with its sliding door
    const P = new Parts(), dark = A.id === 'gigo-shibuya' ? '#17224f' : '#24222c'; LAMPS[A.lamps](P, w, h, d, !slow); P.add(box(w, 0.04, d, 0.004), A.ceil, [0, h + 0.02, -d / 2], { ...MATT, glow: A.ceilGlow });
    for (const s of [-1, 1]) P.add(box(0.03, 0.14, d, 0.008), dark, [s * (X - 0.015), 0.07, -d / 2], { rough: 0.3 }).add(box(0.02, 0.05, d, 0.006), A.crane[3], [s * (X - 0.01), 0.9, -d / 2], { rough: 0.25 }); P.add(box(w, 0.14, 0.03, 0.008), dark, [0, 0.07, -d + 0.015], { rough: 0.3 });
    for (const s of [-1, 1]) P.add(box(X - 2.4, h, 0.12, 0.004), A.wall, [s * (X + 2.4) / 2, h / 2, 0], { rough: 0.6 }); P.add(box(4.8, h - 2.7, 0.12, 0.004), A.wall, [0, (h + 2.7) / 2, 0], { rough: 0.6 });
    for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) P.add(box(x % 2.4 ? 0.05 : 0.07, 2.7, 0.1, 0.01), A.frame, [x, 1.35, -0.03], STEEL); for (const y of [0.05, 2.18, 2.67]) P.add(box(4.8, y === 0.05 ? 0.1 : 0.06, 0.1, 0.01), A.frame, [0, y, -0.03], STEEL); for (const x of [-0.1, 0.1]) P.add(cyl(0.013, 0.013, 0.7, 12), '#dfe3ec', [x, 1.1, -0.11], { rough: 0.14, metal: 1 });
    for (const [a, b] of [[-2.4, -1.2], [-1.2, 0], [0, 1.2], [1.2, 2.4]]) panes.at.identity(), panes.quad([[b - 0.03, 0.1, -0.035], [a + 0.03, 0.1, -0.035], [a + 0.03, 2.64, -0.035], [b - 0.03, 2.64, -0.035]]);
    yield;
    // the shop's sign, a lit box hung from the ceiling; and framed prints along the walls
    { const y = h - 0.5, z = -4.2; P.add(box(3.9, 0.62, 0.16, 0.03), A.frame, [0, y, z], STEEL); for (const x of [-1.6, 1.6]) P.add(cyl(0.012, 0.012, 0.24, 8), '#b8bdc9', [x, h - 0.1, z], STEEL); const m = pic(BOARDS[A.sign]()); put(3.8, 0.54, m, 0, y, z + 0.086); put(3.8, 0.54, m, 0, y, z - 0.086, Math.PI); }
    for (const s of [-1, 1]) [-5.7, -8.6, -11.5].forEach((z, i) => { const n = i + (s > 0 ? 3 : 0), Q = X - 0.02; P.add(cut(frame(0.86, 0.62, 0.012, 0.03), 0.03, 0.004, 4), '#d9dde6', [s * Q, 2.5, z], { r: [0, -s * Math.PI / 2, 0], rough: 0.2, metal: 0.8 }); extra.at.makeRotationY(-s * Math.PI / 2).setPosition(s * Q, 2.5, z); extra.quad([[-0.43, -0.31, 0.012], [0.43, -0.31, 0.012], [0.43, 0.31, 0.012], [-0.43, 0.31, 0.012]], art.uv(`print${n}`)); panes.at.copy(extra.at); panes.quad([[-0.43, -0.31, 0.024], [0.43, -0.31, 0.024], [0.43, 0.31, 0.024], [-0.43, 0.31, 0.024]]); });
    yield;
    // the furniture
    { const m = machines(decor.filter((o) => !DECOR[o.kind]).map((o) => ({ x: o.x, y: 0, z: o.z, ry: o.yaw, kind: VENDS[o.kind] })), roomPaint(), { n: slow ? 10 : 20 }); for (const q of m) q.castShadow = q.receiveShadow = false; all.add(...m); }
    for (const o of decor) { if (!DECOR[o.kind]) continue; yield; const D = DECOR[o.kind](!slow), m = place(o); all.add(((q) => { q.applyMatrix4(m); return q; })(D.P.mesh(mat, `arcade-${o.kind}`))); clear.at.copy(m); extra.at.copy(m); for (const q of D.panes || []) clear.quad(q); for (const [q, n] of [D.art, D.side].filter(Boolean)) extra.quad(q, art.uv(n)); }
    extra.at.identity(); extra.quad([[-0.95, 0.008, -0.35], [0.95, 0.008, -0.35], [0.95, 0.008, -1.5], [-0.95, 0.008, -1.5]], art.uv('mat')); // (the mat, read as you come in)
    yield; all.add(P.mesh(mat, 'arcade-shell'), scr.mesh(pic(this.screens.map), 'arcade-screens'), brd.mesh(pic(M.map, { color: 0xf2f2f2 }), 'arcade-boards'), signs.mesh(pic(craneSign()), 'arcade-crane-signs'), extra.mesh(pic(art.map), 'arcade-prints', true)); detail((this.fine = 1)); yield;
    { const wall = wallArt(A), side = wall.clone(); side.repeat.set(2, 1); side.needsUpdate = true; put(w, h, pic(wall), 0, h / 2, -d); const flank = pic(side, { color: 0xe6e4ea }); put(d, h, flank, -X, h / 2, -d / 2, Math.PI / 2); put(d, h, flank, X, h / 2, -d / 2, -Math.PI / 2); put(1.1, 0.275, pic(exitSign()), 0, 2.98, -0.075, Math.PI); }
    yield;
    { const games = MAIN, look = heroArt(games.map((g) => g.look)); yield; this.big = new Screens(games, slow, slow ? 1.5 : 2.5); this.live = new THREE.Group(); this.live.name = 'arcade-live'; yield; this.heroes = []; for (const [i, c] of cabs.filter((q) => q.main).entries()) { const H = hero(c.game, { screens: this.big.map, uv: this.big.uv(i), art: look, i, rich: !slow }); H.group.position.set(c.x, 0, c.z); H.group.rotation.y = c.yaw; this.live.add(H.group); this.heroes.push(H); yield; } S.add(this.live); }
    this.cranes = new Cranes(cranes, { rich: !slow, seed: 5 + A.id.length, stagger: A.id.length }); S.add(this.cranes.group, all); yield;
    this.glass = [panes.mesh(glassPane(0.05), 'arcade-glass'), clear.mesh(glassPane(0.13), 'arcade-crane-glass')]; this.glass.forEach((o, i) => { o.renderOrder = 3 + i; S.add(o); });

    yield;
    // the floor
    this.mirror = mirror ? new Mirror(mirror) : null; { const t = floorTile(A); this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorShine(t, (this.lightMap = floorLight(cabs, cranes, decor)), new THREE.Vector2(w / 3, d / 3), A.polish, this.mirror)); this.tile = t; this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(0, 0, -d / 2); this.floor.name = 'arcade-floor'; S.add(this.floor); }
    yield;
    // your own shadow, a soft one
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(0,0,0,0.6)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.012; this.shadow.name = 'arcade-shadow'; S.add(this.shadow); }
    S.add(new THREE.HemisphereLight(0xffffff, 0x8a80a8, 1.9)); { const l = new THREE.DirectionalLight(0xfff6ea, 1.1); l.position.set(2, 6, 3); S.add(l); }

    yield;
    // what is in your way: too tall to climb, all of it
    const wall = (x0, z0, x1, z1, top = 9) => ({ min: new THREE.Vector3(x0, 0, z0), max: new THREE.Vector3(x1, top, z1), kind: 'arcade' });
    this.things = [...cabs.map((c) => ({ x: c.x, z: c.z, a: c.a || 0.4 * c.size, b: c.b || 0.4 * c.size, yaw: c.yaw, h: c.main ? 3 : 1.95 * c.size })), ...cranes.map((c) => ({ ...c, a: 0.64, b: 0.56, h: 2.14 })), ...decor].map((t) => { const turned = Math.abs(Math.sin(t.yaw)) > 0.5, a = turned ? t.b : t.a, b = turned ? t.a : t.b; return { ...wall(t.x - a, t.z - b, t.x + a, t.z + b), h: t.h }; });
    this.stools = []; for (const o of decor) if (o.kind === 'stools') for (const i of [-1.5, -0.5, 0.5, 1.5]) this.stools.push({ x: o.x + Math.cos(o.yaw) * i * 0.45, y: 0, z: o.z - Math.sin(o.yaw) * i * 0.45, ry: o.yaw, h: 0.45, both: true });
    this.boxes = [{ min: new THREE.Vector3(-X - 2, -2, -d - 2), max: new THREE.Vector3(X + 2, 0, 2), kind: 'solid' }, wall(-X - 2, -d - 2, -X, 2), wall(X, -d - 2, X + 2, 2), wall(-X, -d - 2, X, -d), wall(-X, 0, X, 2), ...this.things];
    // (for the light on you: charLight.js)
    this.lights = cabs.filter((_, i) => i % 2 === 0).map((c) => ({ x: c.x + Math.sin(c.yaw) * 0.5, y: 1.4, z: c.z + Math.cos(c.yaw) * 0.5, k: 0.8, r: 5, color: c.game.b }));
  }
  // the street through its doors (outside.js); and a first look at it, from the middle of the room, for the reflections
  see(outside) { this.outside = outside; this.scene.add(outside.pane); }
  street() { const c = new THREE.PerspectiveCamera(70, 1.6, 0.05, 100); c.position.copy(PROBE.uEnvAt.value); c.lookAt(0, 1.35, 0); this.outside.draw(0.016, c, true); }
  // the picture of it all round. (Neither the glass is in it, which would show itself, nor you, nor the floor's own mirror)
  light(renderer, you) { this.renderer = renderer; this.probe?.take(renderer, this.scene, [...this.glass, this.shadow, ...(this.mirror ? [this.floor] : []), ...(you ? [you] : [])]); }
  tick(dt, at, cam, renderer) {
    this.screens.tick(dt); this.cranes.tick(dt, cam); this.big.tick(dt); this.t = (this.t || 0) + dt; this.heroes.forEach((H, i) => H.tick(this.t + i * 1.7)); if (at) { this.shadow.position.x = at.x; this.shadow.position.z = at.z; }
    if (renderer && this.mirror) this.mirror.draw(renderer, this.scene, cam, [this.floor, this.shadow, ...this.glass]);
  }
  // (everything in it is its own: whoever is in here goes out first)
  dispose() { this.gone = true; const gone = new Set(); this.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) gone.add(m); }); for (const m of gone) { m.map?.dispose(); m.dispose(); } this.tile?.dispose(); this.lightMap?.dispose(); this.mirror?.dispose(); this.outside?.dispose(); this.probe?.dispose(); }
}
