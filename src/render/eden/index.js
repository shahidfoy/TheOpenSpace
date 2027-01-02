import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { breath } from '../bootJobs.js';
import { Area } from '../worlds/area.js';
import { hall, smoothen } from './kit.js';
import { HALLS, HALL_H, ROOM, ROOMS, roomAt, unseenFrom } from './layout.js';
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
import { Lamps } from './lamps.js';
import { decorMats, shiny, tickHolo } from './decor.js';
import { Probes } from './probes.js';
import { buildGrove } from './grove.js';
import { buildPets } from './pets.js';
import { lean } from '../lean.js';
import { LIFE, sunlit } from './treeOfLife.js';
import { buildMachines } from './machines.js';
import { buildSeats } from './seats.js';
import { chop, quickRays } from './chop.js';
import { awayFrom, seen } from './sight.js';

// EDEN, the mothership's interior: every wing on one deck, one scene, walked without loading (the plan is in
// layout.js). Each wing's builder adds its geometry, colliders and E-interactions to the Area and its per-frame
// animation to ctx.ticks; the real plant models (vegetation.js) are placed in when they've loaded. Lighting: a
// cool hemisphere, a few point lights per wing, and one shadow-casting key light that follows you and takes the
// colour of the wing you're in (warm sunlight in the Garden).

const KEY_COL = { garden: 0xffe9c4, quarters: 0xffe2c0, hangar: 0xffe8c8, museum: 0xffe6c0, lab: 0xeef4ff, bridge: 0xffe9cf, atrium: 0xe8f4ff };
// (what comes back up off the floor: a white ceiling is only as bright as this)
const EARTH = { atrium: 0x9a8a7a, bridge: 0x4c4a5c, quarters: 0x7c7068, lab: 0x5c5666, hangar: 0x665c50, museum: 0x2e2822 };
const KEY_K = { garden: 2.7, atrium: 2.0, hangar: 2.0, museum: 1.35, bridge: 1.7, lab: 1.7 };

// (it takes most of a second in all: a wing at a time, the page alive between them)
export async function buildEden(view) {
  const A = new Area('deck'), S = A.scene;
  S.background = new THREE.Color(0x020306);
  decorMats(view.app.env);
  const ctx = { ticks: [], trees: [], vines: [] };
  // every wing's things hang in a group of its own, so the wings you can't see from where you are cost nothing
  const wings = Object.fromEntries([...ROOMS.map((r) => r.id), 'halls'].map((id) => { const g = new THREE.Group(); g.name = `wing:${id}`; return [id, g]; }));
  const into = (id) => { for (const o of S.children.slice()) if (!o.isLight && !o.name.startsWith('wing:')) wings[id].add(o); };
  S.add(...Object.values(wings));
  // every plain box (walls, floors, trims, furniture blocks) is static: tag them, and merge them by material below
  const box0 = A.box.bind(A);
  A.box = (...a) => { const m = box0(...a); m.userData.mergeable = true; m.userData.tile = a[7]?.tile ?? 1; return m; };
  // (each corridor runs the way its two rooms lie from each other: a square one can't tell from its own shape)
  for (const h of HALLS) {
    const a = ROOM[h.a], b = ROOM[h.b];
    hall(A, h, HALL_H, Math.abs(a.x0 + a.x1 - b.x0 - b.x1) > Math.abs(a.z0 + a.z1 - b.z0 - b.z1) ? 'x' : 'z');
  }
  into('halls');
  buildAtrium(A, view, ctx); into('atrium'); await breath();
  buildBridge(A, view, ctx); into('bridge'); await breath();
  buildGarden(A, view, ctx); into('garden'); await breath();
  buildMuseum(A, view, ctx); into('museum'); await breath();
  buildLab(A, view, ctx); into('lab'); await breath();
  buildHangar(A, view, ctx); into('hangar'); await breath();
  buildQuarters(A, view, ctx); into('quarters'); await breath();
  A.box = box0;
  buildGrove(A, wings); await breath();
  await buildPets(A, view, ctx, wings); buildSeats(A, ctx.seats); buildMachines(A, ctx, wings); // (once every wing's walls and benches are there to walk round)
  await smoothen(S); // (no hard box edges and no faceted columns aboard)
  await breath();
  for (const g of Object.values(wings)) mergeStatic(A, g);
  await breath();

  // the wings' own lamps: only the few nearest you burn (lamps.js)
  const lamps = new Lamps(S, lean() ? 4 : 7);
  const hemi = new THREE.HemisphereLight(0xb8d8ff, 0x2a2620, 0.55), skyCol = new THREE.Color(), earthCol = new THREE.Color(); S.add(hemi);
  const key = new THREE.DirectionalLight(0xe8f4ff, 1.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lean() ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  S.add(key, key.target);
  const keyCol = new THREE.Color();

  // the plants (vegetation.js, built in src/render/veg): one instanced mesh per species, and the green walls
  loadVeg().then((kit) => {
    if (!kit) return;
    const mat = foliageShared(), sunny = sunlit(), by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const tr of ctx.trees) if (kit[tr[4]] && roomAt(tr[0], tr[2])?.id !== 'garden') { const k = `${tr[4]}|${roomAt(tr[0], tr[2])?.id || 'halls'}`; (by.get(k) || by.set(k, []).get(k)).push(tr); }
    for (const [k, list] of by) {
      const [sp, room] = k.split('|');
      const m = new THREE.InstancedMesh(kit[sp].geo, room === 'garden' ? sunny : mat, list.length);
      list.forEach(([x, y, z, h], i) => {
        Q.setFromAxisAngle(up, (x * 7 + z * 13) % 6.28);
        m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(h, h, h)));
      });
      m.castShadow = kit[sp].kind === 'tree'; m.receiveShadow = true;
      m.name = `eden-veg:${sp}`;
      wings[room].add(m);
    }
  }).catch((e) => console.warn('eden plants', e));
  await greenWalls(A, ctx.vines, wings);
  await breath();

  ctx.asleep = onlyWhatIsSeen(S, wings, view, A); for (const q of A.meshes) quickRays(q); for (const id in wings) wings[id].traverse(still);
  // (the biggest of the Garden's and the corridors' things in squares: not what the camera feels its way round)
  { const solid = new Set(A.meshes), big = []; for (const id of ['garden', 'halls']) wings[id].traverse((o) => { if (o.isMesh && o.frustumCulled && !solid.has(o) && !Array.isArray(o.material) && !o.children.length && !/water|floor|koi|bird|pet|fox|petal/.test(o.name)) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (o.isInstancedMesh ? o.count : 1); if (n > (lean() ? 45000 : id === 'halls' ? 4000 : 12000)) big.push(o); /* (a phone minds the number of things more than their size) */ } }); for (const o of big) chop(o, lean() ? 26 : 12); await breath(); }
  const probes = new Probes(A, view, shiny());
  let t = 0, seenIn, wasSunny = false; const outer = []; S.traverse((o) => { if (o.name === 'outer-hull') outer.push(o); });
  A.tick = (dt, v) => {
    t += dt;
    tickFoliage(t); tickHolo(t);
    for (const f of ctx.ticks) f(dt, t);
    // the key light rides above you, angled like a high sun through the roof
    const p = v.ctrl?.pos || A.spawn.pos;
    const room = roomAt(p.x, p.z), sunny = room?.id === 'garden', c = ROOM.garden.round;
    // (in the Garden it stands still over the whole of it, tree and all, and slants down through the crown)
    if (sunny !== wasSunny) { const w = sunny ? 34 : 24; Object.assign(key.shadow.camera, { left: -w, right: w, top: w, bottom: -w, far: sunny ? 100 : 70 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = sunny ? 0.06 : 0.03; key.shadow.intensity = sunny ? 0.62 : 1; wasSunny = sunny; }
    if (sunny) { key.target.position.set(c.x, 4, c.z); key.position.copy(key.target.position).addScaledVector(LIFE.uSun.value, 52); } else { key.position.set(p.x + 8, p.y + 30, p.z + 5); key.target.position.copy(p); }
    const h = Math.min(1, dt * 2); hemi.intensity += ((sunny ? 0.62 : 0.55) - hemi.intensity) * h; hemi.color.lerp(skyCol.set(sunny ? 0xcfe0ff : 0xb8d8ff), h); hemi.groundColor.lerp(earthCol.set(sunny ? 0x5a6a3a : EARTH[room?.id] || 0x5a5048), h);
    // (a phone, well into the Garden: the wings beyond the atrium are a speck in its far doorway, and half the picture's work)
    const deep = lean() && sunny && p.x < -34, at = (room?.id || '') + (deep ? ' deep' : '');
    if (seenIn !== at) { seenIn = at; for (const o of outer) o.visible = sunny; // (the ship's own roofs, for whoever looks out through the dome: indoors they would hang in the room)
      const off = deep ? ['bridge', 'museum', 'hangar', 'lab'] : unseenFrom(room?.id); for (const id in wings) wings[id].visible = !off.includes(id); }
    lamps.update(dt, p, room?.id); ctx.room(room?.id);
    if (v.area === A) probes.update(dt, room?.hall ? probes.in : room?.id);
    keyCol.set(KEY_COL[room?.id] || 0xe8f4ff);
    key.color.lerp(keyCol, Math.min(1, dt * 2));
    key.intensity += ((KEY_K[room?.id] || 1.4) - key.intensity) * Math.min(1, dt * 2);
  };
  A.spawn.pos.set(-25.4, 0, -0.6); A.spawn.yaw = Math.atan2(ROOM.garden.round.x - A.spawn.pos.x, ROOM.garden.round.z - A.spawn.pos.z); // (you come aboard at the Garden's overlook, the Tree of Life before you)
  A.title = ROOM.garden.name;
  A.zoneTitle = (p) => roomAt(p.x, p.z)?.name || 'CORRIDOR';
  return A;
}

// Each picture draws only the rooms that are in it (sight.js), and shadows only from the room you are in and those close by
// that can be seen. Just while it is drawn: for all else (patient.js, making the shaders of what comes next) they are there.
// A room not in the picture for a while sleeps: nobody works out where everything in it stands, until it is looked into again.
// → is this room asleep?
function onlyWhatIsSeen(S, wings, view, A) {
  const m = new THREE.Matrix4(), e = new THREE.Vector3(), stack = []; let now = null, hooked = null;
  const last = {}, sleeps = {}, place = THREE.Object3D.prototype.updateMatrixWorld, near = (id) => { const p = view.ctrl?.pos || A.spawn.pos; return awayFrom(id, p.x, p.z) < 7; };
  for (const id in wings) if (id !== 'halls') { last[id] = performance.now() + 4000; const w = wings[id]; w.updateMatrixWorld = (force) => { sleeps[id] = !force && performance.now() - last[id] > 500 && !near(id); if (!sleeps[id]) place.call(w, force); }; }
  const wake = (id) => { last[id] = Math.max(last[id], performance.now()); if (sleeps[id]) { sleeps[id] = false; place.call(wings[id]); } };
  const hide = (keep) => { const off = []; for (const id in wings) if (id !== 'halls' && wings[id].visible && !keep(id)) { wings[id].visible = false; off.push(wings[id]); } return off; }, show = (off) => { for (const w of off) w.visible = true; };
  // (on a phone, the Garden looked into from another room is without its undergrowth: it is a doorway's width across)
  const under = []; if (lean()) wings.garden.traverse((o) => { if (/grass|daisy|star|bell|spire|fern$|petal|bird|koi|mophead|sprigs|ivy/.test(o.name)) under.push(o); }); let bare = false;
  S.onBeforeRender = (R, s, cam) => {
    if (hooked !== R) { hooked = R; const M = R.shadowMap, was = M.render; M.render = function (l, sc, c) { if (sc !== S) return was.call(this, l, sc, c); const off = hide(near); try { return was.call(this, l, sc, c); } finally { show(off); } }; }
    e.setFromMatrixPosition(cam.matrixWorld); if (under.length && bare !== awayFrom('garden', e.x, e.z) > 4) { bare = !bare; for (const o of under) o.visible = !bare; } now = seen(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, e.x, e.y, e.z); for (const id in last) if (!now || now.has(id)) wake(id); stack.push(now ? hide((id) => now.has(id)) : []);
  };
  S.onAfterRender = () => { if (stack.length) show(stack.pop()); };
  return (id) => !!sleeps[id];
}

// Most things aboard never move, and three.js works out anew each frame where each one stands: here only if it has moved
function still(o) {
  if (!o.matrixAutoUpdate || o.isBone || o.isLight || o.isCamera) return; const w = new Float64Array(10).fill(NaN), was = o.updateMatrix;
  o.updateMatrix = function () { const p = this.position, q = this.quaternion, s = this.scale; if (w[0] === p.x && w[1] === p.y && w[2] === p.z && w[3] === q._x && w[4] === q._y && w[5] === q._z && w[6] === q._w && w[7] === s.x && w[8] === s.y && w[9] === s.z) return; w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q._x; w[4] = q._y; w[5] = q._z; w[6] = q._w; w[7] = s.x; w[8] = s.y; w[9] = s.z; was.call(this); };
}

// GREEN WALLS: ivy up the walls and vines down from their tops (src/render/veg/wallGrowth.js), most in the Garden,
// the Atrium and the Quarters, a top band of trailing vines in the working rooms (their walls carry screens and
// racks lower down), all of it one mesh. climb / drape: the share of each 6 m stretch of wall that gets each;
// cover: how far up the ivy climbs; reach: how far down the vines fall (fractions of the wall's height)
const GREEN = {
  garden: { climb: 0.95, cover: 0.9, drape: 0.75, reach: 0.5 },
  atrium: { climb: 0.7, cover: 0.65, drape: 0.95, reach: 0.45 },
  quarters: { climb: 0.6, cover: 0.75, drape: 0.8, reach: 0.4 },
  lab: { climb: 0, cover: 0, drape: 0.3, reach: 0.16 },
  museum: { climb: 0, cover: 0, drape: 0, reach: 0 },
  bridge: { climb: 0, cover: 0, drape: 0, reach: 0 },
  hangar: { climb: 0.12, cover: 0.3, drape: 0.35, reach: 0.12 },
};
async function greenWalls(A, vines, wings) {
  const made = {}, in_ = (id) => (made[id] ||= new Builder()), R = growthRng(2024);
  for (const w of A.walls || []) {
    const G = GREEN[w.room];
    if (!G) continue;
    const B = in_(w.room);
    const L = w.b - w.a, h = w.y1 - w.y0, out = new THREE.Vector3(...w.n), along = w.side === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const n = Math.max(1, Math.round(L / 6)), step = L / n;
    await breath();
    for (let k = 0; k < n; k++) {
      const u = w.a + k * step;
      const o = w.side === 'x' ? new THREE.Vector3(u, w.y0, w.at + out.z * 0.02) : new THREE.Vector3(w.at + out.x * 0.02, w.y0, u);
      // (a wall piece over a door or a window: vines from its top only)
      // (kept off the mirror and the clothes in the quarters)
      const mid = o.clone().addScaledVector(along, step / 2), bare = mid.z > 24 && mid.z < 25.5 && mid.x > -33.5 - step / 2 && mid.x < -26.5 + step / 2;
      if (w.y0 < 0.01 && R() < G.climb && !bare) ivyClimb(B, R, { o, along, out, w: step, h, cover: G.cover, size: 0.95, dense: 1.1 });
      if (R() < G.drape && !bare) ivyDrape(B, R, { o, along, out, w: step, h, reach: w.y0 > 0.01 ? 0.8 : G.reach, size: 0.9, dense: 1, lip: w.y1 >= w.H - 0.01 });
    }
  }
  // the wings' own: ivy round a column, vines trailing over a ledge
  for (const v of vines) {
    const B = in_(roomAt(v.x ?? v.o[0], v.z ?? v.o[2])?.id || 'halls');
    if (v.kind === 'column') {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), along = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
        const w = v.r * 1.1, o = new THREE.Vector3(v.x, 0, v.z).addScaledVector(out, v.r).addScaledVector(along, -w / 2);
        ivyClimb(B, R, { o, along, out, w, h: v.h, cover: 0.9, size: 0.7, dense: 1.6, foot: k % 2 === 0 });
      }
    } else ivyDrape(B, R, { o: new THREE.Vector3(...v.o), along: new THREE.Vector3(...v.along), out: new THREE.Vector3(...v.out), w: v.w, h: v.h, reach: v.reach, size: 0.85, dense: 1.1 });
  }
  for (const id in made) {
    if (!made[id].count) continue;
    const m = new THREE.Mesh(made[id].geometry(), foliageShared());
    m.name = `eden-ivy:${id}`; m.receiveShadow = true;
    wings[id].add(m);
  }
}

// One mesh per material for the deck's ~900 static boxes: what was a draw call each (twice, with the shadow pass)
// becomes a few dozen. Boxes the camera collides with stay in their own merged meshes so the camera list is unchanged.
function mergeStatic(A, root) {
  const groups = new Map(), cam = new Set(A.meshes);
  for (const m of root.children) {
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
    root.add(merged);
    for (const m of ms) { root.remove(m); m.geometry.dispose(); gone.add(m); }
    if (cam.has(ms[0])) A.meshes.push(merged);
  }
  for (let i = A.meshes.length - 1; i >= 0; i--) if (gone.has(A.meshes[i])) A.meshes.splice(i, 1);
}
