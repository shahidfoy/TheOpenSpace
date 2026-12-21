import * as THREE from 'three';
import { mats, shell, put, doorFrame, glowSprite, at } from './kit.js';
import { roundRectShape } from './curves.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { consoleDesk, itemModel } from './props.js';
import { eden } from '../../sim/eden.js';
import { COLLECTIBLE } from '../../data/collectibles.js';

// THE RESEARCH LAB: clean white benches, specimen tanks with things drifting in them, the analysis chamber in the
// middle (the sample being analysed turns in its beam while the scan rings sweep it), the research terminal that
// spends research data on Eden's upgrades, the gene bench, and the doorway to the holo-sim.

export function buildLab(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.lab, H = r.h;
  shell(A, view, r, { open: { n: [[31, 37, 4.5]] }, wall: K.ceramic, glass: { e: [[22, 36, 1.2, 6.5]] }, accent: K.violet });
  doorFrame(A, 34, r.z0 - 0.25, 6, 4.5, 'x', 0xb98bff);
  const ll = label('RESEARCH LAB', 'analyse · research · upgrade', '#c9a8ff'); ll.position.set(34, 5.4, r.z0 + 0.6); ll.scale.set(4.2, 1.05, 1); S.add(ll);
  const pill = new THREE.ShapeGeometry(roundRectShape(-2, -0.6, 2, 0.6, 0.59), 16);
  for (let x = 23; x < 47; x += 6) put(S, pill, K.warm, x + 1, H - 0.03, 29, { rx: Math.PI / 2, shadow: false });

  // ---- the analysis chamber
  const C = new THREE.Vector3(34, 0, 29);
  put(S, new THREE.CylinderGeometry(2.2, 2.4, 0.35, 48), K.trim, C.x, 0.175, C.z);
  put(S, new THREE.TorusGeometry(2.25, 0.03, 6, 96), K.violet, C.x, 0.36, C.z, { rx: Math.PI / 2, shadow: false });
  put(S, new THREE.CylinderGeometry(1.3, 1.3, 3.2, 40, 1, true), K.glass, C.x, 1.95, C.z, { shadow: false });
  put(S, new THREE.CylinderGeometry(1.45, 1.6, 0.5, 40), K.trim, C.x, 3.8, C.z);
  A.collider(C.x - 1.6, 0, C.z - 1.6, 3.2, 4, 3.2);
  const beam = put(S, new THREE.CylinderGeometry(0.55, 0.75, 3.1, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xa070ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), C.x, 1.9, C.z, { shadow: false });
  const scanRings = [0, 1].map(() => put(S, new THREE.TorusGeometry(1.15, 0.015, 4, 64), new THREE.MeshBasicMaterial({ color: 0xd0b0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), C.x, 1, C.z, { rx: Math.PI / 2, shadow: false }));
  const sample = new THREE.Group(); sample.position.set(C.x, 1.6, C.z); S.add(sample);
  S.add(at(glowSprite(0xa070ff, 3, 0.3), C.x, 0.6, C.z));
  for (const [x, z] of [[C.x, C.z + 2.3], [C.x, C.z - 2.3], [C.x + 2.3, C.z], [C.x - 2.3, C.z]]) A.interact.push({ pos: new THREE.Vector3(x, 0, z), r: 1.4, text: () => labText(), act: 'lab' });
  const al = label('ANALYSIS CHAMBER', '', '#c9a8ff'); al.position.set(C.x, 4.7, C.z); al.scale.set(3, 0.75, 1); S.add(al);
  let shown = null;
  const syncSample = () => {
    const id = eden.s.analysis?.id || null;
    if (id === shown) return;
    shown = id; sample.clear();
    if (id) { const m = itemModel(COLLECTIBLE[id]); m.scale.setScalar(2); m.position.y = -0.4; sample.add(m); }
  };
  syncSample(); eden.on(syncSample);

  // ---- specimen tanks along the east wall
  const fluid = [0x3fffc8, 0x58e4ff, 0xb46bff, 0x6dff8a];
  const jellies = [];
  [21.5, 25.5, 32.5, 36.5].forEach((z, i) => {
    const x = 46.2;
    put(S, new THREE.CylinderGeometry(0.9, 0.9, 0.4, 28), K.trim, x, 0.2, z);
    put(S, new THREE.CylinderGeometry(0.9, 0.9, 0.3, 28), K.trim, x, 3.75, z);
    put(S, new THREE.CylinderGeometry(0.8, 0.8, 3.1, 28, 1, true), new THREE.MeshStandardMaterial({ color: fluid[i], emissive: fluid[i], emissiveIntensity: 0.35, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }), x, 2.0, z, { shadow: false });
    A.collider(x - 0.9, 0, z - 0.9, 1.8, 3.9, 1.8);
    const j = new THREE.Group(); j.position.set(x, 2, z);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: fluid[i], emissive: fluid[i], emissiveIntensity: 1.2, transparent: true, opacity: 0.7 }));
    j.add(bell);
    for (let k = 0; k < 6; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.6, 3), bell.material); const a = k * 1.05; t.position.set(Math.cos(a) * 0.18, -0.3, Math.sin(a) * 0.18); j.add(t); }
    S.add(j); jellies.push(j);
  });
  A.interact.push({ pos: new THREE.Vector3(44, 0, 29), r: 2.5, text: 'Specimen tanks · lifeforms under study', act: 'note', arg: 'Drifters from Europa\'s ocean? No: they grew from a sample in the First Seed\'s stasis jar. The lab is still working out what they are.' });

  // ---- benches with screens and instruments along the west wall
  for (const z of [22, 26.5, 31, 35.5]) {
    const d = consoleDesk(K.screen(benchScreen(z)), 2.6); d.position.set(21.4, 0, z); d.rotation.y = Math.PI / 2; S.add(d);
    A.collider(21, 0, z - 1.3, 0.8, 0.85, 2.6);
    const scope = new THREE.Group(); scope.position.set(21.4, 0.82, z + 0.8);
    scope.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.3), K.white));
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.4, 10), K.white); arm.position.y = 0.22; scope.add(arm);
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), K.trim); eye.position.set(0, 0.42, 0.05); eye.rotation.x = 0.5; scope.add(eye);
    S.add(scope);
  }
  // ---- the research terminal (upgrades) and the gene bench
  const term = consoleDesk(K.screen(benchScreen(91)), 2.4); term.position.set(27.5, 0, 37.6); S.add(term);
  A.collider(26.3, 0, 37.2, 2.4, 0.85, 0.8);
  A.interact.push({ pos: new THREE.Vector3(27.5, 0, 36.2), r: 1.5, text: () => `Research terminal · ${eden.s.rd} RD · upgrades`, act: 'upgrades' });
  const tl = label('RESEARCH TERMINAL', '', '#c9a8ff'); tl.position.set(27.5, 2.4, 37.8); tl.scale.set(2.4, 0.6, 1); S.add(tl);
  const gene = consoleDesk(K.screen(benchScreen(57)), 2.4); gene.position.set(40.5, 0, 37.6); S.add(gene);
  A.collider(39.3, 0, 37.2, 2.4, 0.85, 0.8);
  const helix = new THREE.Group(); helix.position.set(40.5, 1.3, 37.4); S.add(helix);
  for (let k = 0; k < 18; k++) for (const s of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), s ? K.green : K.cyan); const a = k * 0.5 + s; b.position.set(Math.cos(a) * 0.15, k * 0.05, Math.sin(a) * 0.15); helix.add(b); }
  A.interact.push({ pos: new THREE.Vector3(40.5, 0, 36.2), r: 1.5, text: 'Gene bench · new plant species', act: 'gene' });

  // ---- the holo-sim doorway on the south wall
  const hexMat = new THREE.MeshStandardMaterial({ map: view.hex.map, emissiveMap: view.hex.emissive, emissive: 0xffffff, emissiveIntensity: 1.6, bumpMap: view.hex.bump, bumpScale: 3, roughness: 0.35, metalness: 0.1 });
  A.box(31, 0, r.z1 - 0.3, 6, 4.4, 0.3, hexMat, { tile: 2 });
  A.box(30.4, 0, r.z1 - 0.6, 0.6, 5, 0.6, K.trim); A.box(37, 0, r.z1 - 0.6, 0.6, 5, 0.6, K.trim); A.box(30.4, 4.4, r.z1 - 0.6, 7.2, 0.6, 0.6, K.trim);
  const sl = label('HOLO-SIM', 'training course · mech yard · portals'); sl.position.set(34, 5.6, r.z1 - 1); S.add(sl);
  A.interact.push({ pos: new THREE.Vector3(34, 0, r.z1 - 1.6), r: 2.4, text: 'Enter the holo-sim', act: 'sim' });

  const l = new THREE.PointLight(0xe8f0ff, 22, 26, 1.5); l.position.set(34, 6.5, 29); S.add(l);
  ctx.ticks.push((dt, t) => {
    const on = !!eden.s.analysis;
    beam.material.opacity = on ? 0.18 + Math.sin(t * 6) * 0.05 : 0.05;
    scanRings.forEach((g, i) => { g.visible = on; g.position.y = 0.6 + (Math.sin(t * 1.6 + i * Math.PI) * 0.5 + 0.5) * 2.6; });
    sample.rotation.y = t * 0.6; sample.position.y = 1.6 + Math.sin(t * 1.2) * 0.06;
    jellies.forEach((j, i) => { j.position.y = 2 + Math.sin(t * 0.7 + i * 1.7) * 0.9; j.scale.y = 1 + Math.sin(t * 3 + i) * 0.12; j.rotation.y = t * 0.2 * (i % 2 ? 1 : -1); });
    helix.rotation.y = t * 0.8;
  });
}

function labText() {
  const a = eden.s.analysis;
  if (a) return `Analysis chamber · ${COLLECTIBLE[a.id].name.replace(/./g, (ch, i) => (eden.analysisK() * 20 > i ? ch : '·')).slice(0, 20)} ${Math.floor(eden.analysisK() * 100)}%`;
  const waiting = Object.keys(eden.s.found).filter((id) => !eden.analyzed(id)).length;
  return waiting ? `Analysis chamber · ${waiting} sample${waiting > 1 ? 's' : ''} to analyse` : 'Analysis chamber · no samples waiting';
}
function benchScreen(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  let r = seed; const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  g.fillStyle = '#0c0818'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#b98bff'; g.lineWidth = 2;
  for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x < 240; x += 6) g.lineTo(8 + x, 30 + k * 32 + Math.sin(x * 0.05 + k + seed) * 10 * rand()); g.stroke(); }
  g.fillStyle = '#7fe6ff'; for (let i = 0; i < 5; i++) g.fillRect(180, 10 + i * 22, 10 + rand() * 60, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
