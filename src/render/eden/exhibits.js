import * as THREE from 'three';
import { armour, archShape, decorMats, extrude, hoop, line, onWall, seg, shieldShape, turned } from './decor.js';
import { COLLECTIBLES, RARITY } from '../../data/collectibles.js';
import { eden } from '../../sim/eden.js';

// HOW THE COLLECTION SHOWS WHAT IT HAS: by what the thing is.
//   crystal, mineral   a cradle: rough stone split open, three claws round it, the piece hanging in the air between them
//   fossil             a standing stone it is set against, as if it had just been cut free
//   artifact           a shrine: an arch of gold, rays behind the piece
//   tech               a gyroscope whose rings never stop
//   specimen           a planted column of glass, floor to cap
// exhibit(batch, item) → { y, mid, k, drop, float, still, rings }: where the piece goes (y the holder's height, mid its middle
// above that, k its size, drop how far to lower it), and rings to be turned: [geometry, axis, speed]

const V = (x, y, z) => new THREE.Vector3(x, y, z), made = {}, once = (k, f) => (made[k] ||= f());
const rock = (sd, detail = 1) => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.84 + 0.2 * Math.sin(x * 3.1 + sd) * Math.cos(z * 2.7 - sd) + 0.08 * Math.sin(y * 6 + sd * 2); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
export function exhibit(B, c) {
  const D = decorMats(), glow = (y, r, t = 0.02) => B.add(D.liquid, hoop(r, t, 44), 0, y, 0, { color: RARITY[c.rarity].color }), n = c.id.length + c.id.charCodeAt(1);
  B.add(D.dark, once('foot', () => turned([[0.66, 0], [0.66, 0.05], [0.6, 0.1], [0, 0.1]], 8)), 0, 0, 0, { ry: Math.PI / 8 }).add(D.gold, once('footLine', () => new THREE.TorusGeometry(0.64, 0.012, 5, 8).rotateX(Math.PI / 2)), 0, 0.055, 0, { ry: Math.PI / 8 });
  if (c.cat === 'crystal' || c.cat === 'mineral') {
    B.add(D.paint, once('rockA', () => rock(2.3)), 0, 0.34, 0, { ry: n, sx: 0.46, sy: 0.5, sz: 0.44, color: (x, y) => (y > 0.5 ? '#4a4650' : '#29272d') });
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + n, q = 0.3 + (i % 2) * 0.09; B.add(i % 3 ? D.paint : D.liquid, once('shard', () => { const g = new THREE.CylinderGeometry(0.0, 0.055, 0.34, 5); g.translate(0, 0.14, 0); return g; }), Math.cos(a) * q, 0.5 + (i % 3) * 0.05, Math.sin(a) * q, { rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6, s: 0.8 + (i % 3) * 0.3, color: i % 3 ? '#3a3742' : RARITY[c.rarity].color }); }
    const claw = once('claw', () => extrude((() => { const s = new THREE.Shape(); s.moveTo(0.34, 0.08); s.quadraticCurveTo(0.78, 0.7, 0.6, 1.5); s.quadraticCurveTo(0.5, 2.0, 0.14, 2.3); s.quadraticCurveTo(0.42, 1.94, 0.48, 1.45); s.quadraticCurveTo(0.58, 0.8, 0.22, 0.2); s.lineTo(0.34, 0.08); return s; })(), 0.09, 0.025, 14)), vein = once('clawVein', () => line([V(0.42, 0.25, 0), V(0.68, 0.8, 0), V(0.605, 1.45, 0), V(0.46, 1.95, 0), V(0.17, 2.28, 0)], 0.016));
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3 + Math.PI / 6 + Math.PI; B.add(D.gun, claw, 0, 0, 0, { ry: a }).add(D.gold, vein, 0, 0, 0, { ry: a }); }
    glow(0.86, 0.27); return { y: 1.12, mid: 0.38, k: 2.3, float: true };
  }
  if (c.cat === 'fossil') {
    const slab = once('stele', () => { const g = extrude((() => { const s = new THREE.Shape(); s.moveTo(-0.62, 0); s.lineTo(0.6, 0); s.lineTo(0.66, 0.9); s.lineTo(0.56, 1.7); s.lineTo(0.3, 2.34); s.lineTo(-0.12, 2.5); s.lineTo(-0.48, 2.12); s.lineTo(-0.68, 1.3); s.lineTo(-0.62, 0); return s; })(), 0.26, 0.05, 2); return g; });
    B.add(D.paint, slab, 0, 0.08, -0.3, { rx: -0.05, color: (x, y) => (Math.sin(y * 7 + x * 2.2 + n) > 0.55 ? '#8a775c' : Math.sin(y * 19 + x) > 0.7 ? '#5d503f' : '#75664f') });
    B.add(D.gold, once('steleEdge', () => line([V(-0.62, 0, 0), V(-0.68, 1.3, 0), V(-0.48, 2.12, 0), V(-0.12, 2.5, 0), V(0.3, 2.34, 0), V(0.56, 1.7, 0), V(0.66, 0.9, 0), V(0.6, 0, 0)], 0.014)), 0, 0.08, -0.155, { rx: -0.05 });
    for (const [x, y, k] of [[-0.36, 0.42, 0.7], [0.4, 0.5, 0.55], [0.36, 2.0, 0.45]]) for (let i = 0; i < 3; i++) B.add(D.paint, new THREE.TorusGeometry(0.1 * k * (1 - i * 0.3), 0.017 * k, 5, 14), x, y, -0.15, { color: '#c8b48c' });
    B.add(D.dark, extrude(shieldShape(0.95, 0.34), 0.3, 0.03), 0, 0.98, -0.02, { rx: Math.PI / 2 }).add(D.gold, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), 0, 0.75, -0.14);
    glow(1.02, 0.2, 0.016); return { y: 1.14, mid: 0.4, k: 2.25, still: true };
  }
  if (c.cat === 'artifact') {
    B.add(D.ivory, once('step', () => armour([[0.42, 0.08], [0.58, 0.08], [0.46, 0.3], [0.33, 0.62], [0.44, 0.92], [0.4, 0.98]], 4, { gap: 0.14, turn: Math.PI / 4 }))).add(D.dark, once('stepCore', () => turned([[0.4, 0.08], [0.29, 0.6], [0.4, 0.97], [0, 0.97]], 24)));
    const ar = once('shrine', () => { const s = archShape(1.12, 1.62); s.holes.push(new THREE.Path(archShape(0.9, 1.44).getPoints(14))); return extrude(s, 0.12, 0.025, 14); });
    B.add(D.gold, ar, 0, 0.94, -0.16).add(D.gun, once('shrineBack', () => extrude(archShape(1.24, 1.72), 0.05, 0.015, 14)), 0, 0.92, -0.27);
    const ray = once('ray', () => { const g = new THREE.ConeGeometry(0.018, 1, 4); g.translate(0, 0.5, 0); return g; }); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; B.add(D.gold, ray, Math.sin(a) * 0.2, 1.6 + Math.cos(a) * 0.2, -0.22, { rz: -a, sy: i % 2 ? 0.17 : 0.27 }); }
    B.add(D.gold, new THREE.TorusGeometry(0.2, 0.012, 5, seg(36)), 0, 1.6, -0.22).add(D.gold, once('finial', () => turned([[0.05, 0], [0.02, 0.06], [0.045, 0.12], [0, 0.26]], 10)), 0, 2.6, -0.16);
    for (const s of [-1, 1]) B.add(D.warm, new THREE.SphereGeometry(0.035, 10, 7), s * 0.42, 1.06, -0.02).add(D.gold, hoop(0.045, 0.01, 14), s * 0.42, 1.03, -0.02);
    glow(1.0, 0.33, 0.016); return { y: 1.03, mid: 0.5, k: 1.95, drop: 0.12 };
  }
  if (c.cat === 'tech') {
    B.add(D.gun, once('gyroCol', () => armour([[0.3, 0.08], [0.56, 0.08], [0.36, 0.28], [0.2, 0.58], [0.3, 0.76]], 3, { gap: 0.5, taper: (k) => 1 - k * 0.35 }))).add(D.dark, once('gyroCore', () => turned([[0.24, 0.08], [0.14, 0.4], [0.16, 0.66], [0.34, 0.8], [0.3, 0.86], [0, 0.86]], 24)));
    for (const s of [-1, 1]) B.add(D.gun, line([V(s * 0.3, 0.78, 0), V(s * 0.6, 1.05, 0), V(s * 0.7, 1.55, 0)], 0.04, false, 8)).add(D.gold, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 14), s * 0.69, 1.58, 0, { rz: Math.PI / 2 });
    for (let i = 0; i < 3; i++) B.add(D.cyan, hoop(0.235 - i * 0.018, 0.006, 24), 0, 0.3 + i * 0.12, 0);
    glow(0.87, 0.2); return { y: 1.12, mid: 0.46, k: 1.7, drop: 0.12, float: true, rings: once('rings', () => [[new THREE.TorusGeometry(0.63, 0.022, 8, seg(56)), 'x', 0.55], [(() => { const g = new THREE.TorusGeometry(0.54, 0.016, 6, seg(52)); g.rotateY(Math.PI / 2); return g; })(), 'z', -0.8]]) };
  }
  // a specimen, in its own small garden
  B.add(D.ivory, once('colFoot', () => armour([[0.44, 0.08], [0.62, 0.08], [0.55, 0.34], [0.47, 0.56]], 6, { gap: 0.12, taper: (k) => 1 - k * 0.35 }))).add(D.dark, once('colCore', () => turned([[0.5, 0.08], [0.46, 0.54], [0.44, 0.6], [0, 0.6]], 28))).add(D.gold, hoop(0.455, 0.018, 44), 0, 0.6, 0);
  B.add(D.clear, once('col', () => new THREE.CylinderGeometry(0.43, 0.43, 1.6, seg(30), 1, true)), 0, 1.4, 0);
  B.add(D.dark, once('cap', () => turned([[0, 2.18], [0.42, 2.18], [0.5, 2.24], [0.4, 2.42], [0.12, 2.52], [0.05, 2.72], [0, 2.74]], 28))).add(D.ivory, once('capP', () => armour([[0.42, 2.14], [0.55, 2.22], [0.43, 2.45], [0.2, 2.53]], 6, { gap: 0.16, taper: (k) => 1 - k * 0.5, turn: Math.PI / 6 }))).add(D.gold, hoop(0.44, 0.016, 44), 0, 2.18, 0).add(D.warm, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24), 0, 2.17, 0);
  B.add(D.paint, once('mound', () => rock(5.1)), 0, 0.62, 0, { sx: 0.4, sy: 0.13, sz: 0.4, color: (x, y) => (Math.sin(x * 11 + y * 17) > -0.3 ? '#3b6a30' : '#4a3626') });
  const frond = once('frond', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.05, 0.12, 0, 0.3); s.quadraticCurveTo(-0.05, 0.12, 0, 0); const g = new THREE.ShapeGeometry(s, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getY(i) ** 2 * 1.9); const b = g.clone(), k = b.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]]; g.computeVertexNormals(); b.computeVertexNormals(); return [g, b]; });
  for (let i = 0; i < 16; i++) { const a = i * 2.4 + n, q = 0.12 + (i % 4) * 0.06; for (const g of frond) B.add(D.paint, g, Math.cos(a) * q, 0.7, Math.sin(a) * q, { ry: Math.PI / 2 - a, s: 0.7 + (i % 3) * 0.35, color: ['#4f8f3a', '#3a7a44', '#74a844'][i % 3] }); }
  glow(0.625, 0.4, 0.014); return { y: 1.02, mid: 0.4, k: 1.85, float: true };
}

// THE ROSE WINDOW on the end wall: a petal for everything there is to find, dark until you have found it, then lit in the
// colour of its rarity; gold rings turning slowly behind
export function roseWindow(B, r, S) {
  const D = decorMats(), W = onWall(B, r, 'e', 0, 4.75, 0.05), n = COLLECTIBLES.length, all = [...COLLECTIBLES].sort((a, b) => RARITY[a.rarity].weight - RARITY[b.rarity].weight), group = new THREE.Group();
  group.position.set(r.x1 - 0.42, 4.75, 0); group.rotation.y = -Math.PI / 2; S.add(group);
  const disc = new THREE.Shape(); disc.absarc(0, 0, 2.75, 0, Math.PI * 2);
  W.add(D.dark, extrude(disc, 0.14, 0.05, seg(64)), 0, 0, 0.03).add(D.ivory, new THREE.TorusGeometry(2.72, 0.13, 10, seg(96)), 0, 0, 0.12).add(D.gold, new THREE.TorusGeometry(2.56, 0.025, 6, seg(96)), 0, 0, 0.16).add(D.gold, new THREE.TorusGeometry(1.2, 0.035, 6, seg(72)), 0, 0, 0.2).add(D.gold, new THREE.TorusGeometry(0.62, 0.03, 6, seg(48)), 0, 0, 0.22);
  const petal = extrude(shieldShape(0.36, 1.2), 0.07, 0.025), edge = line(shieldShape(0.42, 1.3).getSpacedPoints(24).slice(0, -1).map((p) => V(p.x, p.y, 0.03)), 0.011, true), lit = new THREE.InstancedMesh(petal, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = V(0, 0, 1), C = new THREE.Color();
  // (each petal glows in its own colour)
  lit.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)\n totalEmissiveRadiance *= vColor.rgb;\n#endif'); };
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; lit.setMatrixAt(i, M.compose(V(-Math.sin(a) * 1.87, Math.cos(a) * 1.87, -0.12), Q.setFromAxisAngle(Z, a), V(1, 1, 1))); lit.setColorAt(i, C.set(0x101216)); W.add(D.gold, edge, -Math.sin(a) * 1.87, Math.cos(a) * 1.87, 0.22, { rz: a }); }
  group.add(lit);
  const ring = (rr, k, m) => { const g = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.018, 6, seg(80)), m); g.add(t); for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2, d = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), m); d.position.set(Math.cos(a) * rr, Math.sin(a) * rr, 0); g.add(d); } g.position.z = 0.02; group.add(g); return g; };
  const a = ring(0.92, 6, D.gold), b = ring(0.36, 4, D.amber);
  return {
    turn(t) { a.rotation.z = t * 0.12; b.rotation.z = -t * 0.22; },
    sync() { all.forEach((c, i) => lit.setColorAt(i, C.set(eden.isFound(c.id) ? RARITY[c.rarity].color : '#101216'))); lit.instanceColor.needsUpdate = true; },
  };
}
