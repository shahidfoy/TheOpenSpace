import { pearl } from './sanctuary.js';
import * as THREE from 'three';
import { shell, put, doorFrame, glowSprite, at } from './kit.js';
import { portal, portalGlow, roundRectShape } from './curves.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { itemModel } from './props.js';
import { Batch, archShape, armour, bake, decorMats, extrude, hoop, inlay, line, onWall, readout, ribs, rosette, screenMat, seg, shieldShape, turned, workstation } from './decor.js';
import { TINTS, bubbleCloud, burner, centrifuge, layered, microscope, petri, stand, still, testTube, tubeRack, vessel } from './labware.js';
import { wallChart } from './charts.js';
import { lean } from '../lean.js';
import { eden } from '../../sim/eden.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { REAGENTS, mixture } from '../../data/reagents.js';
import { sortText } from '../../ui/sortBench.js';

// THE RESEARCH LAB: pale plates and ivory ribs, and work going on everywhere. The analysis chamber stands in the middle
// (the sample being analysed turns in its beam while the scan rings sweep it); two chemistry benches west of it, with
// the flask you can mix reagents in on the one, colours to sort on the other; instruments and the cold store to the east, specimen tanks along the window; a wall of
// sample tubes; the research terminal that spends research data on Eden's upgrades, the gene bench, and the doorway to the
// holo-sim.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// a bench: a stone top with a gold lip on splayed legs, a lit rail under it. Its long side runs along x
function bench(B, w, d, h = 0.95) {
  const D = decorMats(), top = extrude(roundRectShape(-w / 2, -d / 2, w / 2, d / 2, 0.22), 0.07, 0.02); top.rotateX(-Math.PI / 2);
  B.add(D.marble, top, 0, h - 0.035, 0).add(D.gold, line(roundRectShape(-w / 2 - 0.01, -d / 2 - 0.01, w / 2 + 0.01, d / 2 + 0.01, 0.23).getSpacedPoints(48).slice(0, -1).map((p) => V(p.x, h - 0.035, p.y)), 0.014, true));
  const leg = new THREE.Shape(); leg.moveTo(-d * 0.42, 0); leg.lineTo(d * 0.42, 0); leg.quadraticCurveTo(d * 0.12, h * 0.45, d * 0.36, h - 0.08); leg.lineTo(-d * 0.36, h - 0.08); leg.quadraticCurveTo(-d * 0.12, h * 0.45, -d * 0.42, 0);
  const L = extrude(leg, 0.16, 0.04, 8); for (const s of [-1, 0, 1]) B.add(D.ivory, L, s * (w / 2 - 0.45), 0, 0, { ry: Math.PI / 2 });
  B.add(D.gun, new THREE.BoxGeometry(w - 0.9, 0.5, d * 0.34), 0, 0.52, 0).add(D.violet, new THREE.BoxGeometry(w - 1, 0.02, 0.02), 0, 0.8, d * 0.18).add(D.violet, new THREE.BoxGeometry(w - 1, 0.02, 0.02), 0, 0.8, -d * 0.18);
}

export function buildLab(A, view, ctx) {
  const D = decorMats(), S = A.scene, r = ROOM.lab, H = r.h, B = new Batch(), bubbles = [];
  const SH = shell(A, view, r, { open: { n: [[31, 37, 4.5]] }, wall: pearl().shell, ceil: pearl().ceil, floor: D.tile, glass: { e: [[22, 36, 1.2, 6.5]] }, accent: D.violet });
  doorFrame(A, 34, r.z0 - 0.25, 6, 4.5, 'x', 0xb98bff);
  const ll = label('RESEARCH LAB', 'analyse · research · upgrade', '#c9a8ff'); ll.position.set(34, 5.4, r.z0 + 0.6); ll.scale.set(4.2, 1.05, 1); S.add(ll);
  const N = { foot: 0.62, waist: 0.24, shoulder: 0.56, reach: 3.4, thick: 0.42 };
  ribs(A, B, r, SH, 'w', [22.4, 35.6], N, D.ivory, D.gold); ribs(A, B, r, SH, 'e', [21.15, 26.8, 31.2, 36.85], N, D.ivory, D.gold);
  ribs(A, B, r, SH, 'n', [23.4, 29.6, 38.4, 44.6], N, D.ivory, D.gold); ribs(A, B, r, SH, 's', [24.2, 30.3, 37.7, 43.8], N, D.ivory, D.gold);
  wallChart(onWall(B, r, 'n', 26.5, 2.75), D, 'table'); wallChart(onWall(B, r, 'n', 41.5, 2.75), D, 'spectra');
  const pill = extrude(shieldShape(0.8, 6), 0.08, 0.03);
  for (let i = 0; i < 4; i++) B.add(D.ivory, pill, 25.5 + i * 5.7, H - 0.42, 29, { rx: Math.PI / 2 }).add(D.warm, new THREE.PlaneGeometry(0.3, 4), 25.5 + i * 5.7, H - 0.48, 29, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) { inlay(B, D.gold, [[34 + s * 2, 18.3], [34 + s * 2, 25]]); inlay(B, D.gold, [[34 + s * 2, 33], [34 + s * 2, 39]]); }

  // ---- the analysis chamber
  const C = V(34, 0, 29), ch = B.at(C.x, 0, C.z);
  ch.add(D.dark, turned([[1.95, 0], [1.8, 0.3], [1.5, 0.42], [0, 0.42]], 48)).add(D.ivory, armour([[2.1, 0.02], [2.55, 0.02], [2.42, 0.14], [1.95, 0.36], [1.62, 0.46]], 10, { gap: 0.09, taper: (k) => 1 - k * 0.45 })).add(D.gold, hoop(1.5, 0.03, 64), 0, 0.44, 0).add(D.violet, hoop(1.38, 0.025, 64), 0, 0.45, 0);
  ch.add(D.clear, new THREE.CylinderGeometry(1.25, 1.25, 3.1, seg(48), 1, true), 0, 2.0, 0);
  ch.add(D.dark, turned([[0, 3.55], [1.2, 3.55], [1.42, 3.7], [1.3, 4.05], [0.6, 4.3], [0.25, 5.2], [0.4, H - 0.05]], 40)).add(D.ivory, armour([[1.25, 3.42], [1.56, 3.66], [1.42, 4.08], [0.82, 4.32]], 10, { gap: 0.1, taper: (k) => 0.55 + 0.45 * (1 - k), turn: Math.PI / 10 })).add(D.gold, hoop(1.36, 0.028, 64), 0, 3.5, 0);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3 + 0.5, c = Math.cos(a), s = Math.sin(a); ch.add(D.gun, line([V(c * 1.36, 0.4, s * 1.36), V(c * 1.62, 1.4, s * 1.62), V(c * 1.6, 2.7, s * 1.6), V(c * 1.36, 3.6, s * 1.36)], 0.055, false, 8)).add(D.gold, new THREE.IcosahedronGeometry(0.1, 1), c * 1.61, 2.05, s * 1.61); }
  rosette(B, D.gold, C.x, C.z, 2.75, 3.7, 20);
  A.collider(C.x - 1.8, 0, C.z - 1.8, 3.6, 4, 3.6);
  const add = (color, k) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: k, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beam = put(S, new THREE.CylinderGeometry(0.55, 0.8, 3.0, 24, 1, true), add(0xa070ff, 0.12), C.x, 1.95, C.z, { shadow: false });
  const scanRings = [0, 1].map(() => put(S, new THREE.TorusGeometry(1.1, 0.015, 6, 64), add(0xd0b0ff, 0.8), C.x, 1, C.z, { rx: Math.PI / 2, shadow: false }));
  const sample = new THREE.Group(); sample.position.set(C.x, 1.6, C.z); S.add(sample);
  S.add(at(glowSprite(0xa070ff, 3, 0.18), C.x, 0.9, C.z));
  for (const [x, z] of [[C.x, C.z + 2.6], [C.x, C.z - 2.6], [C.x + 2.6, C.z], [C.x - 2.6, C.z]]) A.interact.push({ pos: V(x, 0, z), r: 1.4, text: () => labText(), act: 'lab' });
  const al = label('ANALYSIS CHAMBER', '', '#c9a8ff'); al.position.set(C.x, 4.9, C.z + 0.9); al.scale.set(3, 0.75, 1); S.add(al);
  let shown = null;
  const syncSample = () => {
    const id = eden.s.analysis?.id || null;
    if (id === shown) return;
    shown = id; sample.traverse((o) => o.geometry?.dispose()); sample.clear();
    if (id) { const m = bake(itemModel(COLLECTIBLE[id])); m.scale.setScalar(2.4); m.position.y = -0.4; sample.add(m); }
  };
  syncSample(); eden.on(syncSample);

  // ---- the chemistry benches: long, one behind the other, the aisle between them and the chamber
  const T = 0.952, b1 = B.at(26.2, 0, 24.8, Math.PI / 2), b2 = B.at(26.2, 0, 32.6, Math.PI / 2);
  for (const [b, z] of [[b1, 24.8], [b2, 32.6]]) { bench(b, 5.2, 1.5); A.collider(25.45, 0, z - 2.6, 1.5, 0.98, 5.2); }
  tubeRack(b1, -2.05, 0.3, 0.06, 8, 2, 1, T); tubeRack(b1, -2.05, -0.28, -0.04, 8, 2, 4, T); tubeRack(b1, 1.95, -0.34, 0.1, 7, 2, 2, T);
  still(b1, -0.85, -0.3, 0, bubbles, T);
  // (a shelf over the middle of the bench, bottles on it)
  for (const s of [-1, 1]) b1.add(D.gold, new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), 1.05 + s * 0.62, T + 0.31, -0.42);
  b1.add(D.clear, new THREE.BoxGeometry(1.36, 0.02, 0.26), 1.05, T + 0.62, -0.42);
  for (let i = 0; i < 6; i++) vessel(b1, i % 3 === 2 ? 'conical' : 'bottle', 0.52 + i * 0.21, T + 0.63, -0.42, TINTS[(i * 3) % 8], { k: 0.9, fill: 0.4 + (i % 4) * 0.2 });
  petri(b1, 2.2, T, 0.36, '#ff8fc4', 3); petri(b1, 2.0, T, 0.55, '#6be070', 5); petri(b1, 2.36, T, 0.56, '#ffd45a', 2);
  // the reagents, and the flask they go in: this is the one you can use
  Object.values(REAGENTS).forEach((q, i) => vessel(b1, 'bottle', 0.2 + (i % 3) * 0.24, T, 0.16 + Math.floor(i / 3) * 0.24, q.color, { k: 0.86, fill: 1 }));
  const mx = b1.at(1.32, T, 0.28); stand(mx, 0, -0.05, 0.24); burner(mx, 0, 0, 0.015);
  const flask = V(26.2 + 0.28, T + 0.2, 24.8 - 1.32), brew = new THREE.MeshStandardMaterial({ color: 0x4ff0ff, emissive: 0x4ff0ff, emissiveIntensity: 0.9, roughness: 0.15 }), F = new Batch(), flaskG = new THREE.Group();
  vessel(F, 'round', 0, 0, 0, null, { k: 1.35 });
  const inside = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 14, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64), brew), lid = new THREE.Mesh(new THREE.CircleGeometry(0.122, 24), brew); inside.position.y = 0.152; lid.position.y = 0.21; lid.rotation.x = -Math.PI / 2;
  F.flush(flaskG); flaskG.add(inside, lid); flaskG.position.copy(flask); S.add(flaskG);
  bubbles.push([new Batch(new THREE.Matrix4().setPosition(flask)), 0, 0.05, 0.2, 0, 0.08]);
  const glowF = at(glowSprite(0x4ff0ff, 1.1, 0.35), flask.x, flask.y + 0.17, flask.z); S.add(glowF);
  let flash = 0;
  const syncMix = (w) => { const [a, b] = (eden.s.lastMix || '').split('+'), m = a && mixture(a, b); brew.color.set(m?.color || '#4ff0ff'); brew.emissive.copy(brew.color); glowF.material.color.copy(brew.color); if (w === 'mix') flash = 1; };
  syncMix(); eden.on(syncMix);
  A.interact.push({ pos: V(27.7, 0, 23.5), r: 1.7, text: 'Chemistry bench · mix two reagents', act: 'mix' }, { pos: V(24.7, 0, 24.6), r: 1.5, text: 'Chemistry bench · mix two reagents', act: 'mix' });
  const cl = label('CHEMISTRY BENCH', '', '#c9a8ff'); cl.position.set(26.2, 2.9, 24.8); cl.scale.set(2.4, 0.6, 1); S.add(cl);
  // the second bench: microscopes, cultures, measuring glass
  microscope(b2, -2.0, 0.1, 0.3, T); microscope(b2, -0.9, 0.05, -0.2, T); tubeRack(b2, 0.35, -0.3, 0.05, 9, 2, 6, T);
  // (and the flasks of the sorting bench, in the middle of it: ui/sortBench.js)
  { const [r, b, y, g] = ['#ee3348', '#2f6bff', '#ffd83a', '#35b85c']; layered(b2, 0.3, 0.36, 0, [[r, y, b, g], [b, b, b, b], [g, r, y], [y, g], [r, b, g, y], []], T); }
  for (const x of [27.7, 24.7]) A.interact.push({ pos: V(x, 0, 32.4), r: 1.6, text: sortText, act: 'sort' });
  const sb = label('SORTING BENCH', '', '#c9a8ff'); sb.position.set(26.2, 2.9, 32.6); sb.scale.set(2.4, 0.6, 1); S.add(sb);
  for (let i = 0; i < 5; i++) petri(b2, -1.62 + (i % 3) * 0.2, T, 0.34 + Math.floor(i / 3) * 0.2, TINTS[(i * 2 + 1) % 8], i + 1);
  for (let i = 0; i < 3; i++) vessel(b2, 'cylinder', 1.1 + i * 0.16, T, -0.36, TINTS[i * 2], { k: 1 + i * 0.12, fill: 0.4 + i * 0.2 });
  vessel(b2, 'beaker', 1.3, T, 0.1, '#5a8cff', { k: 1.15, fill: 0.8, bubbles }); vessel(b2, 'beaker', 1.05, T, 0.4, '#ffd45a', { k: 0.9, fill: 0.4 }); vessel(b2, 'conical', 1.62, T, 0.36, '#6be070', { k: 1.2 }); vessel(b2, 'conical', 1.9, T, -0.3, '#8a5cff', { k: 1.4, fill: 1, bubbles }); vessel(b2, 'round', 2.25, T, 0.2, '#ff4f6e', { k: 1.2 });
  b2.add(D.gold, hoop(0.07, 0.014, 20), 2.25, T + 0.012, 0.2);

  // ---- the wall of samples: three long shelves of big lit tubes in a plated frame, reagent shelves either side
  const wl = onWall(B, r, 'w', 29, 0, 0.05), fr = roundRectShape(-3.4, 0, 3.4, 3.5, 0.5); fr.holes.push(roundRectShape(-3.1, 0.22, 3.1, 3.28, 0.2, true));
  wl.add(D.dark, new THREE.PlaneGeometry(6.4, 3.2), 0, 2.55, 0.01).add(D.ivory, extrude(fr, 0.42, 0.06), 0, 0.8, 0.22).add(D.gold, line(fr.getSpacedPoints(72).slice(0, -1).map((p) => V(p.x, p.y + 0.8, 0.45)), 0.02, true));
  const across = lean() ? 15 : 22;
  for (let j = 0; j < 3; j++) {
    const y = 1.16 + j * 0.98;
    wl.add(D.gun, new THREE.BoxGeometry(6.1, 0.05, 0.3), 0, y - 0.03, 0.2).add(D.violet, new THREE.BoxGeometry(6.0, 0.018, 0.018), 0, y - 0.03, 0.36).add(D.gold, new THREE.BoxGeometry(6.1, 0.02, 0.02), 0, y + 0.42, 0.29);
    for (let i = 0; i < across; i++) if ((i * 5 + j * 3) % 13 !== 7) testTube(wl, -2.88 + (i * 5.76) / (across - 1), y, 0.2, TINTS[(i * 3 + j * 5 + (i >> 2)) % 8], 0.4 + ((i * 7 + j * 11) % 10) * 0.05, 2.9);
  }
  A.collider(r.x0, 0, 25.6, 0.5, 4.3, 6.8);
  const sl0 = label('SAMPLE WALL', '', '#c9a8ff'); sl0.position.set(r.x0 + 0.7, 4.75, 29); sl0.scale.set(2.4, 0.6, 1); S.add(sl0);

  // ---- east: instruments on one bench, the cold store on the other side
  const b3 = B.at(41.6, 0, 23.6, Math.PI / 2); bench(b3, 3.8, 1.3); A.collider(40.95, 0, 21.7, 1.3, 0.98, 3.8);
  const rotors = [centrifuge(B, S, [41.6, T, 24.9]), centrifuge(B, S, [41.65, T, 24.0], 0.85)];
  tubeRack(b3, 0.75, 0.05, 0.4, 6, 2, 5, T); microscope(b3, 1.45, 0, -0.5, T);
  b3.add(D.ivory, extrude(roundRectShape(-0.3, 0, 0.3, 0.5, 0.08), 0.5, 0.04), 0.05, T + 0.02, -0.1).add(D.cyan, new THREE.PlaneGeometry(0.34, 0.16), 0.05, T + 0.33, 0.16);
  const cold = B.at(42.0, 0, 34.4, -Math.PI / 2);
  cold.add(D.gun, extrude(roundRectShape(-1.5, 0, 1.5, 2.5, 0.3), 0.9, 0.06)).add(D.ivory, extrude(shieldShape(3.5, 0.5), 0.96, 0.04), 0, 2.62, 0).add(D.gold, line(roundRectShape(-1.36, 0.36, 1.36, 2.3, 0.2).getSpacedPoints(48).slice(0, -1).map((p) => V(p.x, p.y, 0.47)), 0.016, true));
  cold.add(D.dark, new THREE.PlaneGeometry(2.66, 1.86), 0, 1.33, 0.456).add(D.clear, new THREE.BoxGeometry(2.7, 1.9, 0.02), 0, 1.33, 0.66);
  for (let j = 0; j < 3; j++) { cold.add(D.cyan, new THREE.BoxGeometry(2.6, 0.014, 0.014), 0, 0.5 + j * 0.62, 0.62); cold.add(D.gun, new THREE.BoxGeometry(2.64, 0.03, 0.2), 0, 0.48 + j * 0.62, 0.55); for (let i = 0; i < 9; i++) cold.add(D.paint, turned([[0, 0], [0.075, 0.005], [0.08, 0.3], [0.05, 0.34], [0.05, 0.38], [0, 0.385]], 12), -1.15 + i * 0.287, 0.5 + j * 0.62, 0.55, { color: ['#dfe6ee', '#9fc4e0', '#dfe6ee', '#c8b0ff'][(i + j * 3) % 4] }).add(D.liquid, new THREE.CylinderGeometry(0.082, 0.082, 0.04, 12), -1.15 + i * 0.287, 0.62 + j * 0.62, 0.55, { color: TINTS[(i + j) % 8] }); }
  A.collider(41.4, 0, 32.9, 1.2, 2.7, 3);
  A.interact.push({ pos: V(40.4, 0, 34.4), r: 1.6, text: 'Cold store · samples at −196 °C', act: 'note', arg: 'Seeds, cultures and a little of every world so far, kept under liquid nitrogen in case the Garden is ever lost.' });

  // ---- specimen tanks along the window
  const fluid = [0x2fd0a8, 0x3fb8e0, 0x9a58e8, 0x58d070], jellies = [];
  [23.9, 29, 34.1].forEach((z, i) => {
    const x = 46.3, t = B.at(x, 0, z);
    t.add(D.dark, turned([[0.98, 0], [0.9, 0.3], [0.8, 0.42], [0, 0.42]], 32)).add(D.ivory, armour([[0.95, 0.02], [1.12, 0.02], [1.02, 0.2], [0.86, 0.46]], 6, { gap: 0.12, taper: (k) => 1 - k * 0.4 })).add(D.gold, hoop(0.83, 0.02, 40), 0, 0.45, 0);
    t.add(D.dark, turned([[0, 3.6], [0.8, 3.6], [0.95, 3.72], [0.8, 4.0], [0.2, 4.2], [0.12, 5.0]], 32)).add(D.gold, hoop(0.86, 0.02, 40), 0, 3.6, 0).add(D.clear, new THREE.CylinderGeometry(0.82, 0.82, 3.15, seg(36), 1, true), 0, 2.03, 0);
    put(S, new THREE.CylinderGeometry(0.76, 0.76, 3.1, seg(28), 1, true), new THREE.MeshBasicMaterial({ color: fluid[i], transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), x, 2.02, z, { shadow: false });
    bubbles.push([t, 0, 0.5, 3.5, 0, 0.6], [t, 0.2, 0.5, 3.5, 0.1, 0.3]);
    A.collider(x - 0.95, 0, z - 0.95, 1.9, 4, 1.9);
    const j = new THREE.Group(), JB = new Batch(), m = new THREE.MeshStandardMaterial({ color: fluid[i], emissive: fluid[i], emissiveIntensity: 1.1, transparent: true, opacity: 0.72, side: THREE.DoubleSide }); j.position.set(x, 2, z);
    JB.add(m, turned([[0, 0.3], [0.12, 0.28], [0.25, 0.18], [0.32, 0.02], [0.3, -0.04], [0.22, 0.05], [0.1, 0.12], [0, 0.13]], 26));
    for (let k = 0; k < 10; k++) { const a = k * 0.63, c = Math.cos(a), s = Math.sin(a), q = k % 2 ? 0.28 : 0.1, l = k % 2 ? 0.8 : 1.15; JB.add(m, line([V(c * q, 0, s * q), V(c * q * 1.25, -l * 0.35, s * q * 1.1), V(c * q * 0.8, -l * 0.7, s * q * 1.3), V(c * q * 1.2, -l, s * q)], k % 2 ? 0.007 : 0.02, false, 5)); }
    JB.flush(j); S.add(j); jellies.push(j);
  });
  A.interact.push({ pos: V(44.6, 0, 29), r: 2.0, text: 'Specimen tanks · lifeforms under study', act: 'note', arg: 'Drifters from Europa\'s ocean? No: they grew from a sample in the First Seed\'s stasis jar. The lab is still working out what they are.' });

  // ---- the research terminal (upgrades) and the gene bench
  const W = { body: D.gun, top: D.dark, trim: D.gold }, term = screenMat(readout(21, '#c9a8ff', 'RESEARCH')), genes = screenMat(readout(33, '#8affb0', 'GENOME'));
  workstation(B.at(27.4, 0, 36.9), term, { ...W, glow: D.violet, w: 1.15 });
  workstation(B.at(40.8, 0, 36.9), genes, { ...W, glow: D.cyan, w: 1.15 });
  for (const x of [27.4, 40.8]) A.collider(x - 0.8, 0, 36.2, 1.6, 0.95, 0.9);
  A.interact.push({ pos: V(27.4, 0, 37.9), r: 1.5, text: () => `Research terminal · ${eden.s.rd} RD · upgrades`, act: 'upgrades' }, { pos: V(27.4, 0, 35.4), r: 1.2, text: () => `Research terminal · ${eden.s.rd} RD · upgrades`, act: 'upgrades' });
  const tl = label('RESEARCH TERMINAL', '', '#c9a8ff'); tl.position.set(27.4, 2.6, 36.6); tl.scale.set(2.4, 0.6, 1); S.add(tl);
  const helix = new THREE.Group(), HB = new Batch(); helix.position.set(40.8, 1.95, 36.6); S.add(helix);
  const bead = new THREE.IcosahedronGeometry(0.034, 1), rung = new THREE.CylinderGeometry(0.007, 0.007, 0.34, 5);
  for (let k = 0; k < 24; k++) { const a = k * 0.42, y = k * 0.052; for (const s of [0, Math.PI]) HB.add(D.liquid, bead, Math.cos(a + s) * 0.18, y, Math.sin(a + s) * 0.18, { color: s ? '#6be070' : '#4ff0ff' }); HB.add(D.gold, rung, 0, y, 0, { rz: Math.PI / 2, ry: -a }); }
  HB.flush(helix);
  for (const z of [37.9, 35.4]) A.interact.push({ pos: V(40.8, 0, z), r: 1.4, text: 'Gene bench · new plant species', act: 'gene' });

  // ---- the holo-sim doorway on the south wall: an arch of light in a plated frame
  B.add(D.gun, portal(5.4, 4.6, 1.0, 0.5, 5.3), 34, 0, r.z1 - 0.45).add(D.gold, portalGlow(5.9, 4.9, 0.53), 34, 0, r.z1 - 0.45, { ry: Math.PI });
  const gateU = { uT: { value: 0 } }, gate = new THREE.Mesh(new THREE.ShapeGeometry(archShape(5.6, 5.0), 16), new THREE.ShaderMaterial({
    uniforms: gateU, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT; varying vec2 vP;
      float hex(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
      void main(){ vec2 p = vP * 2.6, s = vec2(1.0, 1.7320508), a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5, g = dot(a, a) < dot(b, b) ? a : b, id = p - g;
        float e = smoothstep(0.42, 0.49, hex(g)), d = length(vP - vec2(0.0, 2.1)), w = 0.5 + 0.5 * sin(d * 3.2 - uT * 1.8 + sin(id.x * 3.0 + id.y * 5.0) * 0.8);
        vec3 c = mix(vec3(0.02, 0.05, 0.16), vec3(0.10, 0.22, 0.62), w * 0.8) + mix(vec3(0.2, 0.7, 1.0), vec3(0.6, 0.35, 1.0), 0.5 + 0.5 * sin(uT * 0.4 + vP.y)) * e * (0.22 + w * 0.5);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  gate.position.set(34, 0, r.z1 - 0.5); gate.rotation.y = Math.PI; S.add(gate);
  A.collider(31, 0, r.z1 - 0.95, 6, 5, 0.95);
  const sl = label('HOLO-SIM', 'training course · mech yard · portals'); sl.position.set(34, 5.8, r.z1 - 1.3); S.add(sl);
  A.interact.push({ pos: V(34, 0, r.z1 - 2.2), r: 2.2, text: 'Enter the holo-sim', act: 'sim' });
  B.flush(S);
  const cloud = bubbleCloud(bubbles, lean() ? 7 : 14); S.add(cloud.m);

  for (const [x, z, c, i] of [[27, 29, 0xf4ecff, 22], [41, 29, 0xe4efff, 22]]) { const l = new THREE.PointLight(c, i, 22, 1.5); l.position.set(x, 6.2, z); l.userData.room = 'lab'; S.add(l); }
  ctx.ticks.push((dt, t) => {
    const on = !!eden.s.analysis;
    cloud.U.uT.value = t; gateU.uT.value = t;
    beam.material.opacity = on ? 0.18 + Math.sin(t * 6) * 0.05 : 0.05;
    scanRings.forEach((g, i) => { g.visible = on; g.position.y = 0.7 + (Math.sin(t * 1.6 + i * Math.PI) * 0.5 + 0.5) * 2.6; });
    sample.rotation.y = t * 0.6; sample.position.y = 1.6 + Math.sin(t * 1.2) * 0.06;
    jellies.forEach((j, i) => { j.position.y = 2.2 + Math.sin(t * 0.5 + i * 1.7) * 0.7; const q = Math.sin(t * 2.4 + i); j.scale.set(1 - q * 0.09, 1 + q * 0.12, 1 - q * 0.09); j.rotation.y = t * 0.2 * (i % 2 ? 1 : -1); });
    helix.rotation.y = t * 0.8; rotors[0].rotation.y = t * 21; rotors[1].rotation.y = t * 1.2;
    flash = Math.max(0, flash - dt * 0.7); brew.emissiveIntensity = 0.8 + Math.sin(t * 3) * 0.15 + flash * 4; glowF.scale.setScalar(1.1 + flash * 2.6);
  });
}

function labText() {
  const a = eden.s.analysis;
  if (a) return `Analysis chamber · ${COLLECTIBLE[a.id].name.replace(/./g, (ch, i) => (eden.analysisK() * 20 > i ? ch : '·')).slice(0, 20)} ${Math.floor(eden.analysisK() * 100)}%`;
  const waiting = Object.keys(eden.s.found).filter((id) => !eden.analyzed(id)).length;
  return waiting ? `Analysis chamber · ${waiting} sample${waiting > 1 ? 's' : ''} to analyse` : 'Analysis chamber · no samples waiting';
}
