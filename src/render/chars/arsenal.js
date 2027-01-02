import * as THREE from 'three';
import { oneMeshEach } from './oneMesh.js';
import { liveGun, PISTOL_LEN } from './gun.js';
import { makeScythe } from './sniperKit.js';
import { makeCharms, makeFan } from './mediumKit.js';
import { UNLOCK } from '../../data/loot.js';
import { locker } from '../../sim/locker.js';

// THE RARE WEAPONS from the missions (data/loot.js, slots close-… and far-…): each is its own model in the frame of the
// one it stands in for (the katana's, the pistol's, the scythe's, the rifle's), so every move, hold and aim works with it
// as it is, and its `arm` is what it does against the class's own numbers. Worn per class; a skin (slot 'weapon') still
// goes over whichever it is.
const std = (color, metalness, roughness, more = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...more });
// (what steel throws back at night stops short of the glow, as the katana's does)
const steel = (color, rough = 0.24) => { const m = std(color, 0.9, rough, { envMapIntensity: 1.5 }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(0.6) + totalEmissiveRadiance);\n#include <opaque_fragment>'); }; return m; };
const lit = (c, k = 1.8) => std(0x0a080c, 0.1, 0.4, { emissive: new THREE.Color(c), emissiveIntensity: k });

// what somebody has on: [a skin, an aura, the close weapon, the far one], as ids ('' where there is none)
export const wearSlots = (cls) => ['weapon', 'aura', `close-${cls}`, `far-${cls}`];
export const wornBy = (cls) => wearSlots(cls).map((s) => locker.worn(s) || '');
// one that is right for this class, whoever says so
export const cleanWear = (cls, list) => wearSlots(cls).map((slot, i) => { const id = Array.isArray(list) ? list[i] : ''; return typeof id === 'string' && Object.hasOwn(UNLOCK, id) && UNLOCK[id].slot === slot ? id : ''; });
// (what makes two fighters the same: their class and everything in their hands)
export const armsKey = (cls, wear = wornBy(cls.id)) => `${cls.id}|${wear[0]}|${wear[2]}|${wear[3]}`;
// a class with those weapons in its hands: its numbers, and its names on the buttons stay its own
export function armed(cls, wear) {
  const a = UNLOCK[wear[2]]?.arm, b = UNLOCK[wear[3]]?.arm; if (!a && !b) return cls;
  const kit = { ...cls.kit }; for (const k of ['mag', 'fireT', 'reloadT']) if (b?.[k]) kit[k] = b[k];
  return { ...cls, kit, blade: a ? { ...cls.blade, dmg: cls.blade.dmg * a.dmg, speed: cls.blade.speed * a.speed, reach: cls.blade.reach + a.reach } : cls.blade, gun: b ? { ...cls.gun, dmg: b.dmg } : cls.gun };
}

// ---------------- blades, in the katana's frame: +Y along, +X the cutting edge, the guard at the origin
// a blade with a ridge down its middle: f(t) gives [back x, edge x, half thickness] at t of its length
function loft(L, f, n = 40) {
  const P = [], ring = (t) => { const [a, b, h, r = 0.55] = f(t), y = t * L, m = a + (b - a) * r; return [[a, y, 0], [m, y, h], [b, y, 0], [m, y, -h]]; };
  let A = ring(0); P.push(...A[0], ...A[1], ...A[2], ...A[0], ...A[2], ...A[3]);
  for (let i = 1; i <= n; i++) { const B = ring(i / n); for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; P.push(...A[k], ...B[k], ...A[q], ...A[q], ...B[k], ...B[q]); } A = B; }
  P.push(...A[0], ...A[2], ...A[1], ...A[0], ...A[3], ...A[2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
const strip = (L, f, w = 0.007, n = 40) => loft(L, (t) => { const [, b, h] = f(t); return [b - w * Math.min(1, (1 - t) * 6 + 0.15), b + 0.0012, Math.max(0.0012, h * 0.34), 0.5]; }, n);
function blade(len, build, { glow, scabbard = false, root = 0.25, tip = [-0.035, 1] }) {
  const g = new THREE.Group(), edge = lit(glow, 1.5), bare = [];
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  build({ add, edge, L: len, naked: bare });
  const steels = new Set(bare); oneMeshEach(g); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  Object.assign(g.userData, { length: len, edge, glow, scabbard, steel: scabbard ? g.children.filter((o) => steels.has(o.material) || o.material === edge) : [], root: new THREE.Vector3(0, len * root, 0), tip: new THREE.Vector3(tip[0], len * tip[1], 0) });
  return g;
}
const handle = (add, len, wrap, metal, r = 0.0165) => {
  add(new THREE.CylinderGeometry(r, r * 1.12, len, 10), wrap, 0, -len / 2); add(new THREE.CylinderGeometry(r * 1.25, r * 1.35, 0.026, 8), metal, 0, -len - 0.008);
  for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(r * 1.1, 0.0028, 4, 8).rotateX(Math.PI / 2).rotateZ(i % 2 ? 0.4 : -0.4), metal, 0, -len * (0.1 + i * 0.13));
};
const curve = (k) => -0.035 * k * k;
const CLOSE = {
  // a sword a third too long, in black lacquer, with a red cord
  odachi: (L) => blade(L * 1.36, ({ add, edge, L: l, naked }) => {
    const s = steel(0xb9c4d6), red = std(0xc41e1e, 0, 0.8), gold = std(0xc9a24a, 0.9, 0.3), f = (t) => { const w = 0.0205 * (1 - 0.3 * t) * (t > 0.93 ? Math.max(0.05, (1 - t) / 0.07) : 1); return [curve(t) - 0.0175 * (1 - 0.2 * t), curve(t) - 0.0175 * (1 - 0.2 * t) + w * 1.9, 0.0042, 0.35]; };
    naked.push(s); handle(add, L * 0.36, std(0x14111a, 0, 0.85), red); add(loft(l, f, 56), s, 0, 0.01); add(strip(l, f, 0.006, 56), edge, 0, 0.01);
    add(new THREE.CylinderGeometry(0.056, 0.056, 0.008, 4).rotateY(Math.PI / 4), gold, 0, 0.004); add(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 8), gold, 0, 0.018);
    for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(0.008, 0.12, 0.003).rotateZ(i ? 0.24 : -0.1), red, i ? 0.02 : -0.005, -L * 0.36 - 0.07, 0.01);
  }, { glow: 0x9fd8ff, scabbard: true }),
  // light and notched: the back is a row of steps, the point a hook
  hook: (L) => blade(L * 0.98, ({ add, edge, L: l }) => {
    const s = steel(0x39415a), pale = steel(0xcfd8ea), gold = std(0x2a2f40, 0.7, 0.4), f = (t) => { const k = Math.floor(t * 7) / 7, u = t * 7 - k * 7, e = t > 0.86 ? (t - 0.86) / 0.14 : 0; return [-0.03 + 0.016 * u - 0.01 * t + e * 0.055, 0.02 + 0.014 * Math.sin(t * 3.1) + e * e * 0.075, 0.0052 * (1 - 0.6 * t), 0.4]; };
    handle(add, L * 0.28, std(0x1a2030, 0, 0.8), pale); add(loft(l, f, 84), s, 0, 0.02); add(strip(l, f, 0.009, 84), edge, 0, 0.02);
    add(new THREE.BoxGeometry(0.1, 0.014, 0.022).rotateZ(-0.25), gold, 0.006, 0.01); add(new THREE.ConeGeometry(0.012, 0.07, 4).rotateZ(2.3), pale, 0.062, 0.03); add(new THREE.OctahedronGeometry(0.014), edge, 0, 0.012, 0.013); add(new THREE.OctahedronGeometry(0.014), edge, 0, 0.012, -0.013);
  }, { glow: 0x59ffe0, tip: [0.07, 0.99] }),
  // a tooth as long as an arm, out of a red gum, with the eye still in the guard
  fang: (L) => blade(L * 1.12, ({ add, edge, L: l }) => {
    const bone = std(0xeadfc6, 0.05, 0.42), red = std(0x8c1420, 0.3, 0.45), dark = std(0x24060c, 0.3, 0.5), f = (t) => { const c = 0.05 * Math.sin(t * 2.6) - 0.11 * t * t, w = 0.072 * (1 - t) ** 0.72 + 0.001; return [c - w * 0.48, c + w * 0.52, 0.0125 * (1 - t) ** 0.8 + 0.0005, 0.42]; };
    handle(add, L * 0.3, dark, red, 0.0175); add(loft(l, f, 44), bone, 0, 0.035); add(strip(l, f, 0.01, 44), edge, 0, 0.035);
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2; add(new THREE.ConeGeometry(0.012, 0.085 - Math.abs(a) * 0.014, 5).translate(0, 0.04, 0).rotateZ(-a), red, Math.sin(a) * 0.03, 0.012 + Math.cos(a) * 0.016); }
    add(new THREE.SphereGeometry(0.03, 12, 8).scale(1.25, 0.8, 0.8), red, 0, 0.012); for (const z of [0.021, -0.021]) { add(new THREE.SphereGeometry(0.013, 10, 8), edge, 0.006, 0.014, z); add(new THREE.BoxGeometry(0.0035, 0.022, 0.004), dark, 0.006, 0.014, z * 1.55); }
  }, { glow: 0xff2f4f, tip: [-0.085, 1.03] }),
  // the hand off the clock: gold, an eye two thirds of the way up, twelve marks round the guard
  minute: (L) => blade(L * 1.46, ({ add, edge, L: l }) => {
    const gold = steel(0xe2b04a, 0.3), ink = std(0x17131c, 0.5, 0.4), f = (t) => { const w = t < 0.6 ? 0.012 + 0.012 * Math.sin(t / 0.6 * Math.PI) : 0.034 * (1 - (t - 0.6) / 0.4) ** 0.9 + 0.0008; return [-w, w, 0.0062 * (1 - t * 0.5), 0.5]; };
    handle(add, L * 0.34, ink, gold, 0.016);
    const low = (t) => f(t * 0.585), up = (t) => f(0.7 + t * 0.3); add(loft(l * 0.585, low, 20), gold, 0, 0.02); add(loft(l * 0.3, up, 20), gold, 0, l * 0.7 + 0.02); add(strip(l * 0.3, up, 0.009, 20), edge, 0, l * 0.7 + 0.02); add(strip(l * 0.585, low, 0.006, 20), edge, 0, 0.02);
    add(new THREE.TorusGeometry(0.052, 0.0085, 6, 28), gold, 0, l * 0.64 + 0.02); add(new THREE.TorusGeometry(0.037, 0.0035, 5, 24), edge, 0, l * 0.64 + 0.02); add(new THREE.OctahedronGeometry(0.02).scale(0.7, 1.3, 0.7), edge, 0, l * 0.64 + 0.02);
    add(new THREE.CylinderGeometry(0.066, 0.066, 0.009, 24).rotateX(Math.PI / 2), ink, 0, 0.006); add(new THREE.TorusGeometry(0.067, 0.006, 5, 28), gold, 0, 0.006); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(new THREE.BoxGeometry(0.004, i % 3 ? 0.01 : 0.02, 0.013).rotateZ(-a), edge, Math.sin(a) * 0.052, 0.006 + Math.cos(a) * 0.052); }
  }, { glow: 0xffc23a, tip: [0, 1.01] }),
  // ---- the sniper's scythes
  pendulum: (s) => makeScythe(s, 0x8ad0ff, { len: 0.68, metal: 0xc9a24a, more: ({ put, head, edge, plate, s: k }) => { put(head, [new THREE.CylinderGeometry(0.115 * k, 0.115 * k, 0.026 * k, 28).rotateX(Math.PI / 2).translate(-0.2 * k, 0.02 * k, 0)], plate); put(head, [new THREE.TorusGeometry(0.085 * k, 0.007 * k, 5, 28).translate(-0.2 * k, 0.02 * k, 0.013 * k), new THREE.TorusGeometry(0.085 * k, 0.007 * k, 5, 28).translate(-0.2 * k, 0.02 * k, -0.013 * k)], edge); } }),
  tides: (s) => makeScythe(s, 0x12e6d8, { len: 0.78, wide: 1.1, metal: 0x1f5a66, steel: 0x2a5560, more: ({ put, head, steel: st, edge, crescent, s: k }) => { for (const [a, b, h, m] of [[0, 0.8, 0.009, st], [0.78, 1, 0.006, edge]]) put(head, [crescent(a, b, h).rotateY(Math.PI).scale(0.82, 0.82, 1).translate(0, -0.05 * k, 0)], m); } }),
  last: (s) => makeScythe(s, 0xff8a2a, { len: 1.02, wide: 1.35, metal: 0xd8d2c0, steel: 0x23202c, more: ({ put, head, shaft, edge, plate, dark, s: k }) => {
    put(head, [new THREE.TorusGeometry(0.1 * k, 0.013 * k, 6, 28).translate(-0.02 * k, 0.05 * k, 0)], plate); put(head, [new THREE.CylinderGeometry(0.075 * k, 0.075 * k, 0.02 * k, 24).rotateX(Math.PI / 2).translate(-0.02 * k, 0.05 * k, 0)], edge);
    put(head, [new THREE.BoxGeometry(0.01 * k, 0.07 * k, 0.03 * k).translate(-0.02 * k, 0.075 * k, 0), new THREE.BoxGeometry(0.05 * k, 0.01 * k, 0.03 * k).translate(0, 0.05 * k, 0)], dark); put(shaft, [-0.5, -0.46, 0.68, 0.72].map((y) => new THREE.CylinderGeometry(0.02 * k, 0.02 * k, 0.016 * k, 8).translate(0, y * k, 0)), edge);
  } }),
  // ---- the medium's fans
  crane: (s) => makeFan(s, 0xa8e4ff, { n: 15, long: 0.54, span: 2.6, hook: 0.8, feather: true, root: '#20242c', body: '#f2f5f8', tip: '#20242c', line: '#9ab0c0', dark: 0x20242c, gold: 0xb4c4d0, cord: 0xd23a2a }),
  // (five points to a leaf, as a maple's has)
  maple: (s) => makeFan(s, 0xff8a3a, { n: 9, long: 0.52, span: 2.5, hook: 0, over: 0.72, root: '#3a0a08', body: '#c8341c', tip: '#ffb43a', line: '#f6c860', dark: 0x2a0f0c, cord: 0xf0a030,
    half: (t) => (t < 0.3 ? 0.4 + t * 1.2 : t < 0.46 ? 0.76 + (t - 0.3) * 1.6 : t < 0.56 ? 1.02 - (t - 0.46) * 4.6 : t < 0.74 ? 0.56 + (t - 0.56) * 1.5 : 0.83 * (1 - t) / 0.26) }),
  tails: (s) => makeFan(s, 0xff2f4f, { n: 9, long: 0.6, span: 2.6, hook: 1.1, over: 0.78, root: '#0c0608', body: '#3a0a16', tip: '#ff4a3a', line: '#c8a060', dark: 0x120a0c, cord: 0xff3a4a,
    half: (t) => Math.min(1, 0.3 + t * 2.2) * (t > 0.4 ? 1 - ((t - 0.4) / 0.6) ** 1.15 : 1), more: ({ put, edge, s: k, T }) => { for (const z of [1, -1]) put(new THREE.OctahedronGeometry(0.011 * k).scale(1, 1.5, 0.4), edge, 0, 0, (z * T) / 2); } }),
  wings: (s) => makeFan(s, 0xffe08a, { n: 17, long: 0.58, span: 2.9, lean: 0.2, hook: 0.9, feather: true, root: '#a87420', body: '#fbf4e2', tip: '#fffdf4', line: '#e0a840', dark: 0xe0b04a, gold: 0xe0b04a, cord: 0xf6ecd0,
    more: ({ put, edge, gold, s: k, R }) => { put(new THREE.TorusGeometry(R * 0.33 * k, 0.0022 * k, 5, 40, 2.9).rotateZ(Math.PI / 2 - 1.45 - 0.2), gold, 0, 0); put(new THREE.TorusGeometry(R * 0.37 * k, 0.0016 * k, 5, 40, 2.9).rotateZ(Math.PI / 2 - 1.45 - 0.2), edge, 0, 0); } }),
};

// ---------------- guns, in the pistol's frame: +X out along the barrel, +Y up, the grip down -Y through the fist
function gun(s, glow, build, { muzzle, flash = 1, base = 2.3, more = {} }) {
  const g = new THREE.Group(), energy = lit(glow, base), add = (geo, mat, x, y, z = 0, rz = 0) => { const m = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mat); m.position.set(x * s, y * s, z * s); m.rotation.z = rz; m.castShadow = true; g.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w * s, h * s, d * s), tube = (r, l, r2 = r, n = 14) => new THREE.CylinderGeometry(r2 * s, r * s, l * s, n).rotateZ(-Math.PI / 2), ring = (r, t, n = 28) => new THREE.TorusGeometry(r * s, t * s, 6, n).rotateY(Math.PI / 2);
  const turns = build({ add, box, tube, ring, energy, s, g }); oneMeshEach(g);
  for (const t of turns || []) { g.add(t); t.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  liveGun(g, energy, s * flash, glow, new THREE.Vector3(muzzle[0] * s, muzzle[1] * s, 0), base); const up = g.userData.update; let a = 0;
  if (turns) g.userData.update = (dt) => { up(dt); a += dt; for (const t of turns) t.rotation.x = a * (t.userData.spin || 1); };
  Object.assign(g.userData, more(s)); return g;
}
const hand = () => ({}), long = (s) => ({ size: s, scopeY: 0.128 * s, butt: 0.33 * s, rail: [0.2 * s, 0.44 * s, 0.022 * s] });
// a slip of paper that is not one of the usual charms: its ground, its ink, its seal; punched: two holes, as in a ticket
const slips = {};
const slip = (key, ground, ink, seal, punched = false) => (slips[key] ||= (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = ground; g.fillRect(0, 0, 64, 128); g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round'; g.lineWidth = 2.5; g.strokeRect(4, 4, 56, 120);
  if (punched) { for (const [y, w] of [[18, 40], [30, 28], [42, 36], [88, 40], [100, 22]]) g.fillRect(12, y, w, 5); g.fillRect(12, 56, 40, 20); g.fillStyle = ground; g.fillRect(16, 60, 32, 12); g.fillStyle = seal; g.beginPath(); g.arc(46, 104, 9, 0, 7); g.fill(); g.fillStyle = '#2a140c'; for (const x of [22, 34]) { g.beginPath(); g.arc(x, 114, 3.4, 0, 7); g.fill(); } } else { for (const [a, b, d, e] of [[32, 12, 32, 76], [16, 26, 48, 22], [18, 44, 47, 42], [30, 46, 14, 74], [34, 46, 50, 72], [20, 84, 45, 82]]) { g.lineWidth = 4 + ((a + b) % 3); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + d) / 2 + 3, (b + e) / 2 - 3, d, e); g.stroke(); } g.fillStyle = seal; g.fillRect(24, 94, 17, 17); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
})());
const FAR = {
  stutter: (len) => gun(len / PISTOL_LEN, 0x7dff5a, ({ add, box, tube, energy }) => {
    const a = std(0x3b4250, 0.6, 0.42), b = std(0x15171d, 0.4, 0.6), w = std(0xe8e2d2, 0.1, 0.5);
    add(box(0.24, 0.056, 0.036), a, 0.06, 0.056); add(box(0.19, 0.014, 0.04), w, 0.08, 0.088); add(box(0.12, 0.03, 0.032), b, 0.12, 0.018); add(tube(0.012, 0.09), b, 0.215, 0.058); add(tube(0.016, 0.03), w, 0.238, 0.058);
    for (let i = 0; i < 5; i++) add(box(0.009, 0.034, 0.038), b, 0.1 + i * 0.019, 0.06, 0, -0.35);
    add(box(0.034, 0.1, 0.028), b, -0.006, -0.02, 0, -0.24); add(box(0.029, 0.1, 0.022), w, -0.027, -0.106, 0, -0.24); add(box(0.032, 0.012, 0.025), energy, -0.04, -0.158, 0, -0.24);
    add(box(0.08, 0.012, 0.014), b, -0.095, 0.07); add(box(0.012, 0.06, 0.02), b, -0.137, 0.052); for (const z of [0.0195, -0.0195]) add(box(0.13, 0.006, 0.002), energy, 0.02, 0.07, z); add(box(0.006, 0.014, 0.006), energy, 0.17, 0.1);
  }, { muzzle: [0.256, 0.058], more: hand }),
  // a hand cannon with a drum, and a bell for a mouth
  toll: (len) => gun(len / PISTOL_LEN, 0xffa040, ({ add, box, tube, ring, energy, s, g }) => {
    const brass = std(0xc08a3a, 0.85, 0.34, { envMapIntensity: 1.2 }), iron = std(0x2a2730, 0.7, 0.42), wood = std(0x4a2418, 0, 0.6);
    add(box(0.13, 0.03, 0.03), iron, 0.03, 0.088); add(tube(0.0185, 0.17), iron, 0.145, 0.066); add(box(0.17, 0.014, 0.014), brass, 0.145, 0.092); add(tube(0.02, 0.055, 0.036, 18), brass, 0.247, 0.066); add(ring(0.036, 0.0045), brass, 0.274, 0.066); add(tube(0.022, 0.006), energy, 0.27, 0.066);
    add(box(0.05, 0.02, 0.028), iron, 0.03, 0.026); add(box(0.022, 0.06, 0.03), iron, -0.022, 0.06, 0, 0.2); add(box(0.014, 0.034, 0.01), brass, -0.042, 0.1, 0, 0.7);
    add(box(0.036, 0.105, 0.03), wood, -0.012, -0.022, 0, -0.3); add(box(0.044, 0.016, 0.034), brass, -0.028, -0.074, 0, -0.3); add(new THREE.TorusGeometry(0.02 * s, 0.0036 * s, 6, 12, Math.PI), brass, 0.04, 0.014, 0, Math.PI);
    for (let i = 0; i < 3; i++) add(ring(0.0205, 0.0025, 18), brass, 0.1 + i * 0.042, 0.066);
    add(tube(0.034, 0.056, 0.034, 6), iron, 0.032, 0.062); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(tube(0.0075, 0.06, 0.0075, 8), energy, 0.032, 0.062 + Math.cos(a) * 0.023, Math.sin(a) * 0.023); }
  }, { muzzle: [0.28, 0.066], flash: 1.7, more: hand }),
  halo: (len) => gun(len / PISTOL_LEN, 0xffe08a, ({ add, box, tube, energy, s }) => {
    const w = std(0xf2ece0, 0.15, 0.35), gold = std(0xe0b04a, 0.85, 0.3), d = std(0x2a2634, 0.4, 0.5);
    add(box(0.15, 0.036, 0.03), w, 0.035, 0.058); add(box(0.17, 0.007, 0.033), gold, 0.04, 0.08); add(box(0.15, 0.016, 0.026), d, 0.05, 0.032); add(tube(0.011, 0.12), w, 0.165, 0.058); add(tube(0.0065, 0.135), energy, 0.168, 0.058); add(tube(0.014, 0.012), gold, 0.222, 0.058);
    add(box(0.034, 0.1, 0.028), w, -0.006, -0.02, 0, -0.24); add(box(0.036, 0.01, 0.03), gold, -0.018, -0.069, 0, -0.24); add(new THREE.TorusGeometry(0.018 * s, 0.0032 * s, 6, 12, Math.PI), gold, 0.036, 0.016, 0, Math.PI);
    for (const k of [1, -1]) add(new THREE.ConeGeometry(0.013 * s, 0.09 * s, 4).scale(1, 1, 0.4), gold, -0.055, 0.075 + k * 0.012, 0, 1.25 + k * 0.28);
    const halo = (r, n, spin) => { const q = new THREE.Group(), L = [new THREE.TorusGeometry(r * s, 0.0036 * s, 5, 36).rotateY(Math.PI / 2)]; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; L.push(new THREE.ConeGeometry(0.0055 * s, 0.026 * s, 4).translate(0, (r + 0.012) * s, 0).rotateX(a)); } for (const x of L) q.add(new THREE.Mesh(x.index ? x.toNonIndexed() : x, energy)); oneMeshEach(q); q.userData.spin = spin; return q; };
    const a = halo(0.05, 8, 1.4), b = halo(0.034, 4, -2.2); a.position.set(0.15 * s, 0.058 * s, 0); b.position.set(0.195 * s, 0.058 * s, 0); return [a, b];
  }, { muzzle: [0.232, 0.058], flash: 1.2, more: hand }),
  // ---- the sniper's rifles
  needle: (s) => gun(s, 0x9ad8ff, ({ add, box, tube, energy }) => {
    const w = std(0xe6e9ee, 0.3, 0.35), d = std(0x1b1e27, 0.5, 0.5), b = std(0x4a6a92, 0.4, 0.4);
    add(box(0.26, 0.042, 0.03), w, 0.05, 0.058); add(box(0.03, 0.1, 0.026), d, -0.008, -0.022, 0, -0.26); add(box(0.04, 0.07, 0.02), b, 0.11, 0.004, 0, -0.1); add(new THREE.TorusGeometry(0.02 * 1, 0.003, 6, 12, Math.PI), d, 0.042, 0.03, 0, Math.PI);
    add(box(0.24, 0.012, 0.018), w, -0.2, 0.07); add(box(0.2, 0.01, 0.014), d, -0.2, 0.022, 0, -0.2); add(box(0.018, 0.11, 0.03), d, -0.318, 0.036); add(box(0.28, 0.026, 0.03), w, 0.31, 0.05); add(box(0.24, 0.007, 0.032), b, 0.31, 0.032);
    add(tube(0.0085, 0.84), d, 0.86, 0.058); add(tube(0.004, 0.8), energy, 0.86, 0.072); add(tube(0.013, 0.05, 0.004), w, 1.3, 0.058); for (const x of [0.52, 0.72, 0.92]) add(tube(0.013, 0.016), b, x, 0.062);
    add(box(0.09, 0.02, 0.012), d, 0.04, 0.096); add(tube(0.0135, 0.16), d, 0.04, 0.128); add(tube(0.0155, 0.04, 0.02), w, 0.135, 0.128); add(tube(0.018, 0.004), energy, 0.156, 0.128);
  }, { muzzle: [1.32, 0.058], flash: 1.8, base: 2.1, more: long }),
  // a signal post for a gun: three lamps down each side
  signal: (s) => gun(s, 0xff3a2a, ({ add, box, tube, energy, s: k }) => {
    const y = std(0xe0a81a, 0.2, 0.5), d = std(0x17181e, 0.5, 0.5), g = std(0x3a3d48, 0.7, 0.4), lamp = (c) => lit(c, 1.5);
    add(box(0.34, 0.09, 0.056), d, 0.08, 0.052); add(box(0.3, 0.014, 0.06), y, 0.08, 0.1); add(box(0.034, 0.105, 0.032), d, -0.012, -0.03, 0, -0.26); add(box(0.08, 0.09, 0.036), y, 0.15, -0.022, 0, -0.1); add(new THREE.TorusGeometry(0.024 * k, 0.004 * k, 6, 12, Math.PI), g, 0.045, 0.012, 0, Math.PI);
    add(box(0.22, 0.045, 0.034), g, -0.2, 0.056); add(box(0.03, 0.14, 0.044), y, -0.318, 0.03); add(box(0.34, 0.075, 0.06), y, 0.4, 0.05); for (let i = 0; i < 6; i++) add(box(0.024, 0.078, 0.062), d, 0.262 + i * 0.056, 0.05, 0, 0.5);
    const L = [energy, lamp(0xffb020), lamp(0x3dff8a)]; for (const z of [1, -1]) L.forEach((m, i) => { add(new THREE.CylinderGeometry(0.0185 * k, 0.0185 * k, 0.006 * k, 16).rotateX(Math.PI / 2), m, 0.165 - i * 0.05, 0.056, z * 0.03); add(new THREE.CylinderGeometry(0.023 * k, 0.023 * k, 0.02 * k, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), g, 0.165 - i * 0.05, 0.056, z * 0.036); });
    add(box(0.5, 0.04, 0.04), d, 0.8, 0.056); add(box(0.46, 0.008, 0.044), energy, 0.8, 0.056); add(box(0.12, 0.075, 0.056), y, 1.05, 0.056); add(tube(0.02, 0.03), energy, 1.1, 0.056);
    add(box(0.11, 0.024, 0.018), d, 0.05, 0.106); add(box(0.19, 0.045, 0.044), g, 0.06, 0.13); add(tube(0.018, 0.006), energy, 0.157, 0.128);
  }, { muzzle: [1.12, 0.056], flash: 3, base: 2, more: long }),
  // one ray: white and gold, two rails and half a sun at the mouth
  dawn: (s) => gun(s, 0xffdc7a, ({ add, box, tube, energy, s: k }) => {
    const w = std(0xf4eee2, 0.12, 0.34), gold = std(0xe0b04a, 0.85, 0.3), d = std(0x2a2634, 0.4, 0.5);
    add(box(0.3, 0.058, 0.04), w, 0.06, 0.058); add(box(0.26, 0.01, 0.046), gold, 0.07, 0.086); add(box(0.032, 0.105, 0.03), w, -0.008, -0.022, 0, -0.26); add(new THREE.OctahedronGeometry(0.036 * k).scale(1, 1.4, 0.6), energy, 0.125, -0.005); add(new THREE.TorusGeometry(0.042 * k, 0.006 * k, 6, 20), gold, 0.125, -0.005); add(new THREE.TorusGeometry(0.022 * k, 0.0035 * k, 6, 12, Math.PI), gold, 0.045, 0.026, 0, Math.PI);
    for (const [x, y, r, l] of [[-0.19, 0.08, 1.48, 0.26], [-0.2, 0.05, 1.66, 0.24], [-0.19, 0.02, 1.84, 0.2]]) add(new THREE.ConeGeometry(0.02 * k, l * k, 4).scale(1, 1, 0.55), w, x, y, 0, r); add(box(0.022, 0.12, 0.034), gold, -0.318, 0.034); add(box(0.3, 0.04, 0.044), w, 0.35, 0.05); add(box(0.26, 0.008, 0.048), gold, 0.35, 0.028);
    for (const q of [0.03, -0.03]) { add(new THREE.ConeGeometry(0.017 * k, 0.66 * k, 4).scale(0.8, 1, 1), w, 0.8, 0.058 + q, 0, -Math.PI / 2); add(box(0.5, 0.004, 0.008), gold, 0.74, 0.058 + q * 1.55); } add(tube(0.006, 0.64), energy, 0.81, 0.058);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * Math.PI * 1.15; add(new THREE.ConeGeometry(0.01 * k, (i % 2 ? 0.1 : 0.16) * k, 4).scale(1, 1, 0.5).translate(0, 0.085 * k, 0).rotateZ(-a), i % 2 ? gold : energy, 0.53, 0.058); } add(new THREE.TorusGeometry(0.05 * k, 0.006 * k, 6, 28), gold, 0.53, 0.058);
    add(box(0.1, 0.024, 0.016), gold, 0.05, 0.1); add(tube(0.0165, 0.17), w, 0.05, 0.128); add(tube(0.019, 0.05, 0.026), gold, 0.158, 0.128); add(tube(0.022, 0.004), energy, 0.1835, 0.128);
  }, { muzzle: [1.14, 0.058], flash: 2.2, more: long }),
  // ---- the medium's charms
  ink: (s) => makeCharms(s / PISTOL_LEN, 0xd8f4ff, { n: 5, w: 0.05, h: 0.14, map: () => slip('ink', '#14131a', '#eef4f8', '#3a6ea8') }),
  ticket: (s) => makeCharms(s / PISTOL_LEN, 0xffa02a, { n: 4, w: 0.066, h: 0.12, map: () => slip('ticket', '#e8c98a', '#3a1c10', '#b02a1a', true) }),
};
// (size: the blade's length, or the gun's; for the sniper's two and the fan, the size of who holds them)
export const makeClose = (id, size) => CLOSE[UNLOCK[id]?.look.kind]?.(size) || null;
export const makeFar = (id, size) => FAR[UNLOCK[id]?.look.kind]?.(size) || null;
