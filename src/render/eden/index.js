import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Area } from '../worlds/area.js';
import { hall } from './kit.js';
import { HALLS, HALL_H, roomAt } from './layout.js';
import { buildAtrium } from './atrium.js';
import { buildBridge } from './bridge.js';
import { buildGarden } from './garden.js';
import { buildMuseum } from './museum.js';
import { buildLab } from './lab.js';
import { buildHangar } from './hangar.js';
import { buildQuarters } from './quarters.js';
import { loadVeg } from '../osm/vegetation.js';

// EDEN, the mothership's interior: every wing on one deck, one scene, walked without loading (the plan is in
// layout.js). Each wing's builder adds its geometry, colliders and E-interactions to the Area and its per-frame
// animation to ctx.ticks; the real plant models (vegetation.js) are placed in when they've loaded. Lighting: a
// cool hemisphere, a few point lights per wing, and one shadow-casting key light that follows you and takes the
// colour of the wing you're in (warm sunlight in the Garden).

const KEY_COL = { garden: 0xfff0d0, quarters: 0xffe2c0, hangar: 0xffe8c8, museum: 0xffe6c0, lab: 0xeef4ff, bridge: 0xcfe6ff, atrium: 0xe8f4ff };

export function buildEden(view) {
  const A = new Area('deck'), S = A.scene;
  S.background = new THREE.Color(0x020306);
  const ctx = { ticks: [], trees: [] };
  // every plain box (walls, floors, trims, furniture blocks) is static: tag them, and merge them by material below
  const box0 = A.box.bind(A);
  A.box = (...a) => { const m = box0(...a); m.userData.mergeable = true; return m; };
  for (const h of HALLS) hall(A, h, HALL_H, h.x1 - h.x0 > h.z1 - h.z0 ? 'x' : 'z');
  buildAtrium(A, view, ctx);
  buildBridge(A, view, ctx);
  buildGarden(A, view, ctx);
  buildMuseum(A, view, ctx);
  buildLab(A, view, ctx);
  buildHangar(A, view, ctx);
  buildQuarters(A, view, ctx);
  A.box = box0;
  mergeStatic(A);

  S.add(new THREE.HemisphereLight(0xb8d8ff, 0x2a2620, 0.55));
  const key = new THREE.DirectionalLight(0xe8f4ff, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  S.add(key, key.target);
  const keyCol = new THREE.Color();

  // the real plants, once their models are in (they're shared with Earth's streets)
  loadVeg().then((kit) => {
    if (!kit) return;
    const matOf = {};
    for (const [x, y, z, h, sp] of ctx.trees) {
      const P = kit[sp];
      if (!P) continue;
      matOf[sp] ||= new THREE.MeshStandardMaterial({ map: P.map, roughness: 0.8, side: THREE.DoubleSide });
      const m = new THREE.Mesh(P.geo, matOf[sp]);
      m.position.set(x, y, z); m.scale.setScalar(h); m.rotation.y = (x * 7 + z * 13) % 6.28;
      m.castShadow = true; m.receiveShadow = true;
      S.add(m);
    }
  }).catch(() => {});

  let t = 0;
  A.tick = (dt, v) => {
    t += dt;
    for (const f of ctx.ticks) f(dt, t);
    // the key light rides above you, angled like a high sun through the roof
    const p = v.ctrl?.pos || A.spawn.pos;
    key.position.set(p.x + 8, p.y + 30, p.z + 5); key.target.position.copy(p);
    const room = roomAt(p.x, p.z);
    keyCol.set(KEY_COL[room?.id] || 0xe8f4ff);
    key.color.lerp(keyCol, Math.min(1, dt * 2));
    key.intensity += ((room?.id === 'garden' ? 2.4 : 1.4) - key.intensity) * Math.min(1, dt * 2);
  };
  A.spawn.pos.set(0, 0, 7); A.spawn.yaw = Math.PI;
  A.title = 'GRAND ATRIUM';
  A.zoneTitle = (p) => roomAt(p.x, p.z)?.name || 'CORRIDOR';
  return A;
}

// One mesh per material for the deck's ~900 static boxes: what was a draw call each (twice, with the shadow pass)
// becomes a few dozen. Boxes the camera collides with stay in their own merged meshes so the camera list is unchanged.
function mergeStatic(A) {
  const groups = new Map(), cam = new Set(A.meshes);
  for (const m of A.scene.children) {
    if (!m.isMesh || !m.userData.mergeable || m.children.length || Array.isArray(m.material)) continue;
    const key = `${m.material.uuid}|${m.castShadow}|${cam.has(m)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const gone = new Set();
  for (const ms of groups.values()) {
    if (ms.length < 2) continue;
    const geos = ms.map((m) => { m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix); });
    const geo = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    const merged = new THREE.Mesh(geo, ms[0].material);
    merged.castShadow = ms[0].castShadow; merged.receiveShadow = true;
    A.scene.add(merged);
    for (const m of ms) { A.scene.remove(m); m.geometry.dispose(); gone.add(m); }
    if (cam.has(ms[0])) A.meshes.push(merged);
  }
  for (let i = A.meshes.length - 1; i >= 0; i--) if (gone.has(A.meshes[i])) A.meshes.splice(i, 1);
}
