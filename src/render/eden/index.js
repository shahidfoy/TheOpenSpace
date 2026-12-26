import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { breath } from '../bootJobs.js';
import { Area } from '../worlds/area.js';
import { hall, smoothen } from './kit.js';
import { HALLS, HALL_H, ROOM, roomAt } from './layout.js';
import { buildAtrium } from './atrium.js';
import { buildBridge } from './bridge.js';
import { buildGarden } from './garden.js';
import { buildMuseum } from './museum.js';
import { buildLab } from './lab.js';
import { buildHangar } from './hangar.js';
import { buildQuarters } from './quarters.js';
import { loadVeg } from '../osm/vegetation.js';
import { Builder, foliageShared, tickFoliage } from '../veg/foliage.js';
import { ivyClimb, ivyDrape, growthRng } from '../veg/wallGrowth.js';

// EDEN, the mothership's interior: every wing on one deck, one scene, walked without loading (the plan is in
// layout.js). Each wing's builder adds its geometry, colliders and E-interactions to the Area and its per-frame
// animation to ctx.ticks; the real plant models (vegetation.js) are placed in when they've loaded. Lighting: a
// cool hemisphere, a few point lights per wing, and one shadow-casting key light that follows you and takes the
// colour of the wing you're in (warm sunlight in the Garden).

const KEY_COL = { garden: 0xfff0d0, quarters: 0xffe2c0, hangar: 0xffe8c8, museum: 0xffe6c0, lab: 0xeef4ff, bridge: 0xcfe6ff, atrium: 0xe8f4ff };

// (it takes most of a second in all: a wing at a time, the page alive between them)
export async function buildEden(view) {
  const A = new Area('deck'), S = A.scene;
  S.background = new THREE.Color(0x020306);
  const ctx = { ticks: [], trees: [], vines: [] };
  // every plain box (walls, floors, trims, furniture blocks) is static: tag them, and merge them by material below
  const box0 = A.box.bind(A);
  A.box = (...a) => { const m = box0(...a); m.userData.mergeable = true; m.userData.tile = a[7]?.tile ?? 1; return m; };
  // (each corridor runs the way its two rooms lie from each other: a square one can't tell from its own shape)
  for (const h of HALLS) {
    const a = ROOM[h.a], b = ROOM[h.b];
    hall(A, h, HALL_H, Math.abs(a.x0 + a.x1 - b.x0 - b.x1) > Math.abs(a.z0 + a.z1 - b.z0 - b.z1) ? 'x' : 'z');
  }
  buildAtrium(A, view, ctx); await breath();
  buildBridge(A, view, ctx); await breath();
  buildGarden(A, view, ctx); await breath();
  buildMuseum(A, view, ctx); await breath();
  buildLab(A, view, ctx); await breath();
  buildHangar(A, view, ctx); await breath();
  buildQuarters(A, view, ctx); await breath();
  A.box = box0;
  await smoothen(S); // (no hard box edges and no faceted columns aboard)
  await breath();
  mergeStatic(A);
  await breath();

  S.add(new THREE.HemisphereLight(0xb8d8ff, 0x2a2620, 0.55));
  const key = new THREE.DirectionalLight(0xe8f4ff, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  S.add(key, key.target);
  const keyCol = new THREE.Color();

  // the plants (vegetation.js, built in src/render/veg): one instanced mesh per species, and the green walls
  loadVeg().then((kit) => {
    if (!kit) return;
    const mat = foliageShared(), by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const tr of ctx.trees) if (kit[tr[4]]) (by.get(tr[4]) || by.set(tr[4], []).get(tr[4])).push(tr);
    for (const [sp, list] of by) {
      const m = new THREE.InstancedMesh(kit[sp].geo, mat, list.length);
      list.forEach(([x, y, z, h], i) => {
        Q.setFromAxisAngle(up, (x * 7 + z * 13) % 6.28);
        m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(h, h, h)));
      });
      m.castShadow = kit[sp].kind === 'tree'; m.receiveShadow = true;
      m.name = `eden-veg:${sp}`;
      S.add(m);
    }
  }).catch((e) => console.warn('eden plants', e));
  await greenWalls(A, ctx.vines);
  await breath();

  let t = 0;
  A.tick = (dt, v) => {
    t += dt;
    tickFoliage(t);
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

// GREEN WALLS: ivy up the walls and vines down from their tops (src/render/veg/wallGrowth.js), most in the Garden,
// the Atrium and the Quarters, a top band of trailing vines in the working rooms (their walls carry screens and
// racks lower down), all of it one mesh. climb / drape: the share of each 6 m stretch of wall that gets each;
// cover: how far up the ivy climbs; reach: how far down the vines fall (fractions of the wall's height)
const GREEN = {
  garden: { climb: 0.95, cover: 0.9, drape: 0.75, reach: 0.5 },
  atrium: { climb: 0.7, cover: 0.65, drape: 0.95, reach: 0.45 },
  quarters: { climb: 0.6, cover: 0.75, drape: 0.8, reach: 0.4 },
  lab: { climb: 0.2, cover: 0.45, drape: 0.7, reach: 0.28 },
  museum: { climb: 0.1, cover: 0.35, drape: 0.75, reach: 0.22 },
  bridge: { climb: 0, cover: 0, drape: 0.6, reach: 0.16 },
  hangar: { climb: 0.12, cover: 0.3, drape: 0.35, reach: 0.12 },
};
async function greenWalls(A, vines) {
  const B = new Builder(), R = growthRng(2024);
  for (const w of A.walls || []) {
    const G = GREEN[w.room];
    if (!G) continue;
    const L = w.b - w.a, h = w.y1 - w.y0, out = new THREE.Vector3(...w.n), along = w.side === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const n = Math.max(1, Math.round(L / 6)), step = L / n;
    await breath();
    for (let k = 0; k < n; k++) {
      const u = w.a + k * step;
      const o = w.side === 'x' ? new THREE.Vector3(u, w.y0, w.at + out.z * 0.02) : new THREE.Vector3(w.at + out.x * 0.02, w.y0, u);
      // (a wall piece over a door or a window: vines from its top only)
      if (w.y0 < 0.01 && R() < G.climb) ivyClimb(B, R, { o, along, out, w: step, h, cover: G.cover, size: 0.95, dense: 1.1 });
      if (R() < G.drape) ivyDrape(B, R, { o, along, out, w: step, h, reach: w.y0 > 0.01 ? 0.8 : G.reach, size: 0.9, dense: 1, lip: w.y1 >= w.H - 0.01 });
    }
  }
  // the wings' own: ivy round a column, vines trailing over a ledge
  for (const v of vines) {
    if (v.kind === 'column') {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), along = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
        const w = v.r * 1.1, o = new THREE.Vector3(v.x, 0, v.z).addScaledVector(out, v.r).addScaledVector(along, -w / 2);
        ivyClimb(B, R, { o, along, out, w, h: v.h, cover: 0.9, size: 0.7, dense: 1.6, foot: k % 2 === 0 });
      }
    } else ivyDrape(B, R, { o: new THREE.Vector3(...v.o), along: new THREE.Vector3(...v.along), out: new THREE.Vector3(...v.out), w: v.w, h: v.h, reach: v.reach, size: 0.85, dense: 1.1 });
  }
  if (!B.count) return;
  const m = new THREE.Mesh(B.geometry(), foliageShared());
  m.name = 'eden-ivy'; m.receiveShadow = true;
  A.scene.add(m);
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
    const geos = ms.map((m) => {
      m.updateMatrix();
      let g = m.geometry.clone().applyMatrix4(m.matrix);
      // (boxes, rounded boxes and extruded frames differ in indexing and extra attributes: make them all alike)
      if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups(); g.morphAttributes = {};
      return g;
    });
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
