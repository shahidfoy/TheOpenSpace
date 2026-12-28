// INSIDE AN ARCADE: a scene of its own (the city isn't drawn, or even run, while you are in here). Cabinets with their attract
// screens going, crane machines by the door, lamps on the ceiling, and a floor polished enough to see it all in. The light is
// painted on (each face by the way it turns): two materials for the whole room, and nothing to light it with.
//   room.scene, room.cabs (data/arcades.js plan()), room.boxes (what is in your way: parkour.js), room.tick(dt), room.dispose()
import * as THREE from 'three';
import { GAMES, MAIN, ROOM, plan } from '../../data/arcades.js';
import { Screens, marquees, doorArt, exitSign, texture, fit } from './attract.js';
import { wallArt, floorTile } from './shopArt.js';
import { hero } from './heroes.js';
import { heroArt } from './heroArt.js';
import { Cranes } from './cranes.js';
import { CHUTE } from '../../sim/clawGame.js';

const _c = new THREE.Color(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();
// a pot of faces: coloured ones (shaded by the way they turn) or pictures
class Pot {
  constructor() { this.pos = []; this.col = []; this.uv = []; this.at = new THREE.Matrix4(); }
  // four corners, counter-clockwise from the lower left; lit: it glows, so no shade. uv: [u0, v0, u1, v1]
  quad(p, color = '#ffffff', lit = false, uv = [0, 0, 1, 1]) {
    const v = p.map((q) => new THREE.Vector3(...q).applyMatrix4(this.at)); _n.crossVectors(_a.subVectors(v[1], v[0]), _b.subVectors(v[3] || v[2], v[0])).normalize();
    const k = lit ? 1 : 0.6 + 0.34 * _n.y + 0.13 * Math.abs(_n.z); _c.set(color).multiplyScalar(k); const T = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    for (const i of v.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) { this.pos.push(v[i].x, v[i].y, v[i].z); this.col.push(_c.r, _c.g, _c.b); this.uv.push(...T[i]); }
  }
  box(x0, y0, z0, x1, y1, z1, c, lit = false) {
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c, lit); this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], c, lit);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], c, lit); this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], c, lit);
    this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], c, lit); this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], c, lit);
  }
  ball(x, y, z, r, c, n = 8) { const g = (Pot.b ||= {})[n] ||= new THREE.SphereGeometry(1, n, Math.max(4, n >> 1)).toNonIndexed(), P = g.attributes.position; for (let i = 0; i < P.count; i += 3) this.quad([0, 1, 2].map((k) => [x + P.getX(i + k) * r, y + P.getY(i + k) * r, z + P.getZ(i + k) * r]), c); }
  mesh(mat, name) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); const m = new THREE.Mesh(g, mat); m.name = name; return m; }
}

// ONE CABINET, in its own metres (its front to +z). Its side is one outline, the front is that outline drawn across
const SIDE = [[-0.4, 0], [0.24, 0], [0.24, 0.74], [0.42, 0.84], [0.42, 0.92], [0.13, 1.01], [-0.05, 1.5], [0.2, 1.56], [0.24, 1.84], [-0.4, 1.9]];
const HW = 0.36, SCREEN = [5, 6], BOARD = [7, 8];
function cabinet(solid, screens, boards, c, uvS, uvM) {
  const G = c.game, tri = THREE.ShapeUtils.triangulateShape(SIDE.map(([z, y]) => new THREE.Vector2(z, y)), []), ink = '#1d1a2c';
  solid.at.compose(_p.set(c.x, 0, c.z), new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, c.yaw), new THREE.Vector3(c.size, c.size, c.size)); screens.at.copy(solid.at); boards.at.copy(solid.at);
  for (const s of [-1, 1]) for (const t of tri) { const q = t.map((i) => [s * (HW + 0.02), SIDE[i][1], SIDE[i][0]]); const flip = _n.crossVectors(_a.set(...q[1]).sub(_p.set(...q[0])), _b.set(...q[2]).sub(_p)).x * s < 0; solid.quad(flip ? [q[0], q[2], q[1]] : q, G.a); }
  for (const s of [-1, 1]) solid.quad(s > 0 ? [[HW + 0.024, 0.2, 0.2], [HW + 0.024, 0.2, -0.36], [HW + 0.024, 0.62, -0.36], [HW + 0.024, 0.36, 0.2]] : [[-HW - 0.024, 0.2, -0.36], [-HW - 0.024, 0.2, 0.2], [-HW - 0.024, 0.36, 0.2], [-HW - 0.024, 0.62, -0.36]], G.b);
  for (let i = 0; i < SIDE.length; i++) { // the front, the top and the back
    const [z0, y0] = SIDE[i], [z1, y1] = SIDE[(i + 1) % SIDE.length], q = [[-HW, y0, z0], [HW, y0, z0], [HW, y1, z1], [-HW, y1, z1]];
    if (i === BOARD[0]) boards.quad(q, '#ffffff', true, uvM); else solid.quad(q, i === 1 ? G.a : i === 4 ? '#2a2640' : ink);
    for (const s of [-1, 1]) { const o = 0.012; solid.quad([[s * HW + (s > 0 ? 0 : -0.026), y0 + o, z0 + o], [s * HW + (s > 0 ? 0.026 : 0), y0 + o, z0 + o], [s * HW + (s > 0 ? 0.026 : 0), y1 + o, z1 + o], [s * HW + (s > 0 ? 0 : -0.026), y1 + o, z1 + o]], G.b); } // (the bright edge)
  }
  { const [[z0, y0], [z1, y1]] = SCREEN.map((i) => SIDE[i]), f = (k, x, o) => [x, y0 + (y1 - y0) * k + o * 0.35, z0 + (z1 - z0) * k + o]; screens.quad([f(0.06, -0.315, 0.012), f(0.06, 0.315, 0.012), f(0.95, 0.315, 0.012), f(0.95, -0.315, 0.012)], '#ffffff', true, uvS); }
  for (const s of [-1, 1]) { const x = s * (HW + 0.026), q = [[x, 0.98, -0.37], [x, 0.98, -0.1], [x, 1.86, -0.1], [x, 1.86, -0.37]]; boards.quad(s < 0 ? q : [q[1], q[0], q[3], q[2]], '#e8e4f2', true, [uvM[0], uvM[1], uvM[0] + (uvM[2] - uvM[0]) * 0.045, uvM[3]]); solid.quad(s < 0 ? [[x, 0.66, -0.38], [x, 0.4, 0.2], [x, 0.46, 0.2], [x, 0.74, -0.38]] : [[x, 0.4, 0.2], [x, 0.66, -0.38], [x, 0.74, -0.38], [x, 0.46, 0.2]], '#ffffff'); }
  // the coin door, and the panel: a stick and six buttons
  solid.box(-0.13, 0.2, 0.24, 0.13, 0.56, 0.255, '#34304a'); for (const x of [-0.06, 0.06]) solid.box(x - 0.025, 0.4, 0.255, x + 0.025, 0.48, 0.262, '#ff5a3a', true);
  const py = (z) => 0.92 + (0.42 - z) * 0.31; solid.box(-0.195, py(0.27), 0.262, -0.18, py(0.27) + 0.085, 0.277, '#c9ccd6'); solid.ball(-0.1875, py(0.27) + 0.1, 0.27, 0.026, '#ff3b3b');
  for (let i = 0; i < 6; i++) { const x = 0.0 + (i % 3) * 0.085, z = 0.335 - Math.floor(i / 3) * 0.085 - (i % 3) * 0.008; solid.ball(x, py(z) + 0.002, z, 0.028, ['#ffe04a', '#38d0ff', '#ff5ad0'][i % 3], 6); }
}
// a crane machine: a lit glass box, with a chute in it. Its toys and its claw: cranes.js
function crane(solid, glass, signs, m, A) {
  solid.at.makeRotationY(m.yaw).setPosition(m.x, 0, m.z); glass.at.copy(solid.at); const w = 0.62, d = 0.52, [body, skirt, glow, head] = A.crane;
  solid.box(-w, 0.1, -d, w, 0.8, d, body); solid.box(-w + 0.04, 0, -d + 0.04, w - 0.04, 0.1, d - 0.04, '#24222e'); solid.box(-w + 0.06, 0.14, d, w - 0.06, 0.62, d + 0.012, skirt, true); solid.box(0.14, 0.18, d + 0.012, w - 0.12, 0.5, d + 0.02, '#1d1a2c'); solid.box(0.17, 0.44, d + 0.02, w - 0.15, 0.47, d + 0.03, '#f4f2fa');
  solid.box(-w + 0.04, 0.74, d, w - 0.04, 0.84, d + 0.16, body); solid.box(-0.42, 0.84, d + 0.03, 0.3, 0.845, d + 0.14, '#2a2838'); solid.ball(-0.28, 0.865, d + 0.085, 0.036, '#ff3b3b', 16); solid.ball(-0.05, 0.86, d + 0.085, 0.032, '#ffe04a', 14); solid.ball(0.13, 0.86, d + 0.085, 0.032, '#38b0ff', 14);
  solid.box(-w, 1.86, -d, w, 2.14, d, head); solid.box(-w + 0.05, 1.91, d, w - 0.05, 2.09, d + 0.012, '#fffdf4', true); signs.at.copy(solid.at); signs.quad([[-w + 0.06, 1.92, d + 0.014], [w - 0.06, 1.92, d + 0.014], [w - 0.06, 2.08, d + 0.014], [-w + 0.06, 2.08, d + 0.014]], '#ffffff', true); solid.box(-w + 0.04, 1.835, -d + 0.04, w - 0.04, 1.862, d - 0.04, '#fffef4', true);
  solid.quad([[-w + 0.05, 0.82, -d + 0.06], [w - 0.05, 0.82, -d + 0.06], [w - 0.05, 1.84, -d + 0.06], [-w + 0.05, 1.84, -d + 0.06]], glow, true); solid.quad([[-w + 0.05, 0.805, d - 0.04], [w - 0.05, 0.805, d - 0.04], [w - 0.05, 0.805, -d + 0.05], [-w + 0.05, 0.805, -d + 0.05]], glow, true);
  for (const x of [-1, 1]) for (const z of [-1, 1]) solid.box(x * w - (x > 0 ? 0.045 : 0), 0.8, z * d - (z > 0 ? 0.045 : 0), x * w + (x > 0 ? 0 : 0.045), 1.86, z * d + (z > 0 ? 0 : 0.045), body);
  // the way out for what you win: a hole in the front right corner, with a wall of glass round it; and rays on the back
  { const { x, z, rim } = CHUTE, X = w - 0.05, Z = d - 0.04, y = 0.81; solid.quad([[x, y, Z], [X, y, Z], [X, y, z], [x, y, z]], '#1d1a2c', true); for (let k = 0; k < 3; k++) { glass.quad([[x, y, z], [x, y, Z], [x, rim, Z], [x, rim, z]], '#9fe4ff', true); glass.quad([[x, y, z], [X, y, z], [X, rim, z], [x, rim, z]], '#9fe4ff', true); } solid.box(x - 0.01, y, z - 0.01, x + 0.01, rim, z + 0.01, skirt, true); solid.box(x - 0.012, rim, z - 0.012, x + 0.012, rim + 0.014, Z, skirt, true); solid.box(x, rim, z - 0.012, X, rim + 0.014, z + 0.012, skirt, true); }
  { const cy = 1.32, zb = -d + 0.063, ray = _c.set(skirt).lerp(new THREE.Color('#ffffff'), 0.62).getStyle(), edge = (t) => { const u = Math.cos(t), v = Math.sin(t), k = Math.min((w - 0.05) / Math.abs(u || 1e-6), (v > 0 ? 1.84 - cy : cy - 0.82) / Math.abs(v || 1e-6)); return [u * k, cy + v * k, zb]; }; for (let i = 0; i < 14; i++) solid.quad([[0, cy, zb], edge(i / 14 * Math.PI * 2 + 0.1), edge((i + 0.5) / 14 * Math.PI * 2 + 0.1)], ray, true); }
  const e = 0.02; for (const [x0, z0, x1, z1] of [[-w, d - e, w, d - e], [w - e, d, w - e, -d], [-w + e, -d, -w + e, d]]) { glass.quad([[x0, 0.8, z0], [x1, 0.8, z1], [x1, 1.86, z1], [x0, 1.86, z0]], '#dff4ff', true); const at = (k) => [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k], [a, b, c, f] = [0.3, 0.42, 0.72, 0.6].map(at); glass.quad([[a[0], 0.82, a[1]], [b[0], 0.82, b[1]], [c[0], 1.84, c[1]], [f[0], 1.84, f[1]]], '#ffffff', true); }
}
// the ceiling, and its lamps: what each shop has (data/arcades.js lamps)
const LAMPS = {
  lines(p, w, h, d) { const r = [0.5, -0.35, 0.2, -0.6, 0.4, -0.2, 0.6, -0.45, 0.3]; for (let z = -1.2; z > -d; z -= 2.2) p.box(-w / 2, h - 0.2, z - 0.09, w / 2, h, z + 0.09, '#16235e'); r.forEach((t, i) => { const x = ((i % 3) - 1) * 3.6 + (i % 2) * 0.7, z = -1.8 - i * 1.6, a = Math.cos(t) * 0.95, b = Math.sin(t) * 0.95, n = [-Math.sin(t) * 0.05, Math.cos(t) * 0.05], y = h - 0.26; p.quad([[x - a - n[0], y, z - b - n[1]], [x + a - n[0], y, z + b - n[1]], [x + a + n[0], y, z + b + n[1]], [x - a + n[0], y, z - b + n[1]]], '#ffffff', true); }); },
  spots(p, w, h, d) { for (let z = -1; z > -d; z -= 1.9) for (let x = -5; x <= 5; x += 2) { p.box(x - 0.17, h - 0.02, z - 0.17, x + 0.17, h, z + 0.17, '#e2c9a8'); p.box(x - 0.12, h - 0.035, z - 0.12, x + 0.12, h - 0.01, z + 0.12, '#fffbe8', true); } for (const s of [-1, 1]) p.box(s * 3.4 - 0.05, h - 0.1, -d, s * 3.4 + 0.05, h, 0, '#d81420'); },
  panels(p, w, h, d) { for (let z = -2; z > -d; z -= 3) for (const x of [-3.6, 0, 3.6]) { p.box(x - 0.85, h - 0.05, z - 0.6, x + 0.85, h, z + 0.6, '#b9b09c'); for (let i = 0; i < 4; i++) p.box(x - 0.78 + i * 0.4, h - 0.065, z - 0.54, x - 0.42 + i * 0.4, h - 0.03, z + 0.54, '#fff8e0', true); } },
  long(p, w, h, d) { for (const x of [-4.2, -1.4, 1.4, 4.2]) { p.box(x - 0.04, h - 0.16, -d, x + 0.04, h - 0.1, 0, '#3a3a42'); for (let z = -0.6; z > -d + 1; z -= 2.5) p.box(x - 0.055, h - 0.22, z - 2, x + 0.055, h - 0.16, z, '#ffffff', true); } for (let z = -2; z > -d; z -= 3.4) p.box(-w / 2, h - 0.09, z - 0.12, w / 2, h, z + 0.12, '#2a2a30'); },
};

function craneSign() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 146; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 1024, 0); l.addColorStop(0, '#ff5a8a'); l.addColorStop(0.5, '#ffb52e'); l.addColorStop(1, '#ff5a8a'); g.fillStyle = l; g.fillRect(0, 0, 1024, 146);
  for (const x of [80, 944]) { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 22 : 50; g.lineTo(x + Math.cos(a) * r, 74 + Math.sin(a) * r); } g.fill(); } fit(g, 'クレーンゲーム', 512, 78, 720, 100, { font: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', fill: '#fff', line: '#3a1030', lw: 20 }); return texture(c);
}
export class Room {
  constructor(A, { mirror = true, slow = false, night = false } = {}) {
    this.A = A; const { w, d, h } = ROOM, { cabs, cranes } = plan(A), S = (this.scene = new THREE.Scene()); S.name = `arcade-room-${A.id}`; S.background = new THREE.Color('#14101f'); this.cabs = cabs; this.spots = [...cabs, ...cranes];
    this.screens = new Screens(GAMES, slow); const M = marquees(GAMES), solid = new Pot(), scr = new Pot(), brd = new Pot(), glass = new Pot(), signs = new Pot();
    for (const c of cabs) { if (c.main) continue; const i = GAMES.indexOf(c.game); cabinet(solid, scr, brd, c, this.screens.uv(i), M.uv(i)); } for (const m of cranes) crane(solid, glass, signs, m, A);
    solid.at.identity(); glass.at.identity(); const X = w / 2;
    solid.quad([[-X, h, 0], [X, h, 0], [X, h, -d], [-X, h, -d]].reverse(), A.ceil, true); LAMPS[A.lamps](solid, w, h, d); // the ceiling and its lamps
    for (const s of [-1, 1]) { solid.box(s * (X - 0.03) - 0.03, 0, -d, s * (X - 0.03) + 0.03, 0.12, 0, '#2a2440'); }
    for (const s of [-1, 1]) { solid.box(s > 0 ? 2.4 : -X, 0, -0.1, s > 0 ? X : -2.4, h, 0, A.wall); solid.box(s * 2.4 - 0.05, 0, -0.14, s * 2.4 + 0.05, 2.7, 0, A.a); } solid.box(-2.4, 2.7, -0.1, 2.4, h, 0, A.wall); solid.box(-0.03, 0, -0.08, 0.03, 2.7, -0.03, '#33304a'); // the wall with the door
    for (const x of [-1.9, 1.9]) solid.box(x - 0.015, h - 0.2, -4.21, x + 0.015, h, -4.19, '#8a86a0'); // (what the sign hangs on)

    const paint = new THREE.MeshBasicMaterial({ vertexColors: true }), pic = (map, o = {}) => new THREE.MeshBasicMaterial({ map, ...o }), put = (gw, gh, m, x, y, z, turn = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), m); o.position.set(x, y, z); o.rotation.y = turn; return o; };
    const art = wallArt(A), side = art.clone(); side.repeat.set(2, 1); side.needsUpdate = true; const back = pic(art, { color: 0xf2f0f4 }), flank = pic(side, { color: 0xdedbe4 });
    const all = new THREE.Group(); all.add(solid.mesh(paint, 'arcade-solid'), scr.mesh(pic(this.screens.map), 'arcade-screens'), brd.mesh(pic(M.map), 'arcade-boards'), signs.mesh(pic(craneSign()), 'arcade-crane-signs'));
    all.add(put(w, h, back, 0, h / 2, -d), put(d, h, flank, -X, h / 2, -d / 2, Math.PI / 2), put(d, h, flank, X, h / 2, -d / 2, -Math.PI / 2), put(4.8, 2.7, pic(doorArt(A, night)), 0, 1.35, -0.02, Math.PI), put(1.5, 0.375, pic(exitSign()), 0, 2.98, -0.12, Math.PI));
    { const c = document.createElement('canvas'); c.width = 1536; c.height = 192; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 1536, 0); l.addColorStop(0, A.a); l.addColorStop(1, A.b); g.fillStyle = l; g.fillRect(0, 0, 1536, 192); fit(g, `${A.jp}  ★  WELCOME`, 768, 102, 1400, 118, { font: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif', fill: '#fff', line: '#1a1026', lw: 18 }); const m = pic(texture(c)); all.add(put(4.4, 0.55, m, 0, h - 0.46, -4.18), put(4.4, 0.55, m, 0, h - 0.46, -4.22, Math.PI)); }
    { const games = MAIN, art = heroArt(games.map((g) => g.look)); this.big = new Screens(games, slow, slow ? 1.5 : 2.5); this.live = new THREE.Group(); this.live.name = 'arcade-live'; this.heroes = cabs.filter((c) => c.main).map((c, i) => { const H = hero(c.game, { screens: this.big.map, uv: this.big.uv(i), art, i, rich: !slow }); H.group.position.set(c.x, 0, c.z); H.group.rotation.y = c.yaw; this.live.add(H.group); return H; }); S.add(this.live); }
    this.cranes = new Cranes(cranes, { rich: !slow, seed: 5 + A.id.length, stagger: A.id.length }); S.add(this.cranes.group);
    S.add(all); const pane = glass.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.12, depthWrite: false }), 'arcade-glass'); S.add(pane);

    // THE FLOOR: tiles, and under them the whole room again, head down, showing through where it is polished
    { const t = floorTile(A); t.repeat.set(w / 3, d / 3); const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pic(t, mirror ? { transparent: true, opacity: 0.8 } : {})); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -d / 2); floor.renderOrder = -5; floor.name = 'arcade-floor'; S.add(floor);
      if (mirror) { const low = all.clone(); low.scale.y = -1; low.name = 'arcade-mirror'; S.add(low); this.reflect(this.live, S); } }
    // the light each screen lays on the floor before it
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, '#fff'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); const pool = new Pot();
      for (const q of cabs) { if (q.main) continue; pool.at.makeRotationY(q.yaw).setPosition(q.x, 0.006, q.z); pool.quad([[-0.75, 0, 1.5], [0.75, 0, 1.5], [0.75, 0, 0.1], [-0.75, 0, 0.1]], _c.set(q.game.b).multiplyScalar(0.34).getStyle(), true); }
      const m = pool.mesh(new THREE.MeshBasicMaterial({ map: texture(c), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 'arcade-pools'); S.add(m); }
    // your own shadow, a soft one
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(0,0,0,0.55)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.01; this.shadow.name = 'arcade-shadow'; S.add(this.shadow); }
    S.add(new THREE.HemisphereLight(0xffffff, 0x8a80a8, 2.2));

    // what is in your way: too tall to climb, all of it
    const box = (x0, z0, x1, z1, top = 9) => ({ min: new THREE.Vector3(x0, 0, z0), max: new THREE.Vector3(x1, top, z1), kind: 'arcade' });
    this.things = [...cabs.map((c) => ({ x: c.x, z: c.z, a: c.a || 0.4 * c.size, b: c.b || 0.4 * c.size, yaw: c.yaw, h: c.main ? 3 : 1.95 * c.size })), ...cranes.map((c) => ({ ...c, a: 0.64, b: 0.56, h: 2.14 }))].map((t) => { const turned = Math.abs(Math.sin(t.yaw)) > 0.5, a = turned ? t.b : t.a, b = turned ? t.a : t.b; return { ...box(t.x - a, t.z - b, t.x + a, t.z + b), h: t.h }; });
    this.boxes = [{ min: new THREE.Vector3(-X - 2, -2, -d - 2), max: new THREE.Vector3(X + 2, 0, 2), kind: 'solid' }, box(-X - 2, -d - 2, -X, 2), box(X, -d - 2, X + 2, 2), box(-X, -d - 2, X, -d), box(-X, 0, X, 2), ...this.things];
    // (for the light on you: charLight.js)
    this.lights = cabs.filter((_, i) => i % 2 === 0).map((c) => ({ x: c.x + Math.sin(c.yaw) * 0.5, y: 1.4, z: c.z + Math.cos(c.yaw) * 0.5, k: 0.8, r: 5, color: c.game.b }));
  }
  // what moves has its picture in the floor move with it
  reflect(group, S) {
    const low = group.clone(); low.scale.y = -1; low.name = `${group.name}-mirror`; S.add(low); const a = [], b = []; group.traverse((o) => a.push(o)); low.traverse((o) => b.push(o)); (this.pairs ||= []);
    a.forEach((o, i) => { const q = b[i]; if (o.userData.floor) q.visible = false;  if (o.isInstancedMesh) { q.instanceMatrix = o.instanceMatrix; q.instanceColor = o.instanceColor; q.frustumCulled = false; } if (i) this.pairs.push([o, q]); });
  }
  tick(dt, at, cam) { this.screens.tick(dt); this.cranes.tick(dt, cam); this.big.tick(dt); this.t = (this.t || 0) + dt; this.heroes.forEach((H, i) => H.tick(this.t + i * 1.7)); for (const [o, q] of this.pairs || []) { q.position.copy(o.position); q.quaternion.copy(o.quaternion); q.scale.copy(o.scale); if (!o.userData.floor) q.visible = o.visible; } if (at) { this.shadow.position.x = at.x; this.shadow.position.z = at.z; } }
  // (everything in it is its own: whoever is in here goes out first)
  dispose() { const gone = new Set(); this.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) gone.add(m); }); for (const m of gone) { m.map?.dispose(); m.dispose(); } }
}
