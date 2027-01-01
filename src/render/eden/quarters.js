import { pearl } from './sanctuary.js';
import * as THREE from 'three';
import { mats, shell, put, doorFrame } from './kit.js';
import { loopTube, roundRectPts, roundRectShape } from './curves.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { sofa, SOFA_FRONT, bed, table, lamp, itemModel } from './props.js';
import { eden, THEMES, DISPLAY_SLOTS } from '../../sim/eden.js';
import { COLLECTIBLE } from '../../data/collectibles.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Batch, archShape, decorMats, extrude, line, archLine } from './decor.js';
import { lean } from '../lean.js';

// EDEN'S QUARTERS: your rooms. A lounge with a sofa facing a wall of glass onto deep space, the bedroom, the
// dressing area (the wardrobe pedestal: change character), storage, a shelf showing three pieces from the
// Collection that you pick, and accent lighting in a colour you choose.

// THE MIRROR by the wardrobe: tall, arched, hung on the wall between the rail and the lockers. A real one: the room is drawn again from
// behind the glass, so only while you're near enough to look, and on phones smaller and every other frame
function mirror(A, view, ctx, x, z) {
  const D = decorMats(), B = new Batch(), M = B.at(x, 0, z, 0), w = 2.3, h = 3.1;
  const frame = archShape(w + 0.34, h + 0.26); frame.holes.push(new THREE.Path(archShape(w - 0.04, h - 0.04).getPoints(16).map((p) => new THREE.Vector2(p.x, p.y + 0.09))));
  M.add(D.ivory, extrude(frame, 0.16, 0.03), 0, 0.14, 0).add(D.gold, line(archLine(w, h, 0.09), 0.022), 0, 0.23, 0).add(D.dark, extrude(archShape(w + 0.2, h + 0.16), 0.05, 0.01), 0, 0.16, -0.09);
  for (const s of [-1, 1]) M.add(D.warm, new THREE.CylinderGeometry(0.022, 0.022, 1.7, 8), s * (w / 2 + 0.28), 1.35, 0.03).add(D.gold, new THREE.SphereGeometry(0.045, 12, 8), s * (w / 2 + 0.28), 2.24, 0.03).add(D.gold, new THREE.SphereGeometry(0.045, 12, 8), s * (w / 2 + 0.28), 0.46, 0.03);
  B.flush(A.scene);
  const k = lean() ? 0.5 : 1, g = new THREE.ShapeGeometry(archShape(w, h), 16), uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
  const m = new Reflector(g, { textureWidth: 768 * k, textureHeight: 1024 * k, color: 0xc4ccd2, clipBias: 0.002, multisample: lean() ? 0 : 4 });
  m.position.set(x, 0.23, z + 0.02); m.name = 'mirror'; A.scene.add(m);
  const draw = m.onBeforeRender; let n = 0, busy = false;
  m.onBeforeRender = (r, sc, cam) => {
    const q = view.ctrl?.pos; if (busy || cam !== view.camera || !q || q.z < z || Math.hypot(q.x - x, q.z - z) > 9 || (lean() && ++n % 2 && n > 2)) return;
    const hid = view.char?.root, was = hid?.visible; busy = true; if (hid) hid.visible = true; // (you are in the mirror even when the camera is in your eyes)
    try { draw.call(m, r, sc, cam); } finally { busy = false; if (hid) hid.visible = was; }
  };
  A.collider(x - 1.45, 0, z - 0.3, 2.9, 3.3, 0.5);
}

export function buildQuarters(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.quarters, H = r.h;
  const honey = K.wood.clone(); honey.color.setRGB(1.35, 1.62, 1.6); honey.onBeforeCompile = K.wood.onBeforeCompile; honey.customProgramCacheKey = K.wood.customProgramCacheKey;
  const wallWarm = new THREE.MeshStandardMaterial({ color: 0xc6b6ae, roughness: 0.5 });
  // accent lines in the room's theme colour (along the vault, the skirting and round the lounge's ceiling cove)
  const accent = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: THEMES[eden.s.theme].color, emissiveIntensity: 1.6 });
  const SH = shell(A, view, r, {
    open: { n: [[-39, -33, 4]] },
    glass: { s: [[-48, -24, 0.5, 5.4]], w: [[27, 43, 0.5, 5.4]] },
    floor: honey, wall: wallWarm, ceil: pearl().ceil, tile: 3,
    accent,
  });
  doorFrame(A, -36, r.z0 - 0.25, 6, 4, 'x', 0xff9edb);
  const ql = label("EDEN'S QUARTERS", 'home', '#ff9edb'); ql.position.set(-36, 4.8, r.z0 + 1.7); ql.scale.set(3.6, 0.9, 1); S.add(ql);

  put(S, loopTube(roundRectPts(r.x0 + 0.36, r.z0 + 0.36, r.x1 - 0.36, r.z1 - 0.36, SH.rc - 0.36, 160), 0.05, 0.025), accent, 0, 0, 0, { shadow: false });
  // a floating ceiling cove over the lounge, its rim lit
  const cove = new THREE.ExtrudeGeometry(roundRectShape(-33.5, 31, -24.5, 43, 2.2), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 24 });
  put(S, cove, K.white, 0, H - 0.42, 0, { rx: Math.PI / 2, shadow: false });
  put(S, loopTube(roundRectPts(-33.6, 30.9, -24.4, 43.1, 2.3, 128), H - 0.55, 0.03), accent, 0, 0, 0, { shadow: false });

  // ---- lounge: an L of sofas facing the window, a rug, a table
  put(S, new THREE.BoxGeometry(9, 0.02, 6.5), new THREE.MeshStandardMaterial({ color: 0x3a3550, roughness: 1 }), -29, 0.01, 39.5, { shadow: false });
  const s1 = sofa(4.2); s1.position.set(-29, 0, 36.8); S.add(s1); A.collider(-31.2, 0, 36.2, 4.4, 0.8, 1.2);
  const s2 = sofa(2.6); s2.position.set(-32.9, 0, 39.3); s2.rotation.y = Math.PI / 2; S.add(s2); A.collider(-33.5, 0, 37.9, 1.2, 0.8, 2.8);
  const t1 = table(1.8, 1, 0.42); t1.position.set(-29, 0, 39.6); S.add(t1); A.collider(-29.9, 0, 39.1, 1.8, 0.45, 1);
  const lp = lamp(); lp.position.set(-24, 0, 36.5); S.add(lp);
  (ctx.seats ||= []).push({ x: -29, y: 0, z: 36.8 + SOFA_FRONT, ry: 0, h: 0.51, half: 1.5, soft: true, edge: true, text: 'Sit down · enjoy the view' }, { x: -32.9 + SOFA_FRONT, y: 0, z: 39.3, ry: Math.PI / 2, h: 0.51, half: 0.75, soft: true, edge: true });
  // plants in tall pots by the window
  for (const [x, z] of [[-23.4, 45], [-47.2, 45]]) {
    put(S, new THREE.CylinderGeometry(0.4, 0.3, 0.8, 16), K.white, x, 0.4, z);
    A.collider(x - 0.4, 0, z - 0.4, 0.8, 0.8, 0.8);
  }
  ctx.trees.push([-23.4, 0.8, 45, 2.4, 'tropical'], [-47.2, 0.8, 45, 2.2, 'bamboo']);

  // ---- bedroom (west end): the bed, nightstands, a desk
  const b = bed(0x3a3550); b.position.set(-46.6, 0, 37); b.rotation.y = Math.PI / 2; S.add(b);
  A.collider(-47.9, 0, 35.8, 2.6, 0.7, 2.4);
  for (const z of [34.9, 39.1]) { put(S, new THREE.BoxGeometry(0.6, 0.55, 0.5), K.wood, -48.9, 0.275, z); put(S, new THREE.SphereGeometry(0.14, 14, 10), K.warm, -48.9, 0.75, z, { shadow: false }); }
  A.interact.push({ pos: new THREE.Vector3(-44.6, 0, 37), r: 1.6, text: () => (view.nightLights ? 'Lights up · wake' : 'Rest · dim the lights'), act: 'bed' });
  const desk = table(2.2, 0.8, 0.75); desk.position.set(-45, 0, 25.6); S.add(desk); A.collider(-46.1, 0, 25.2, 2.2, 0.8, 0.8);

  // ---- dressing area: the wardrobe pedestal, a mirror, rails of clothes
  const PX = -36, PZ = 29;
  mirror(A, view, ctx, -28.62, r.z0 + 0.2);
  const ped = put(S, new THREE.CylinderGeometry(1.1, 1.3, 0.3, 32), K.trim, PX, 0.15, PZ);
  const ring = put(S, new THREE.TorusGeometry(1.15, 0.04, 8, 48), K.pink, PX, 0.32, PZ, { rx: Math.PI / 2, shadow: false });
  A.collider(PX - 1.3, 0, PZ - 1.3, 2.6, 0.3, 2.6);
  view.pedestal = new THREE.Vector3(PX, 0.3, PZ); view.wardrobeRing = ring;
  A.interact.push({ pos: new THREE.Vector3(PX, 0, PZ), r: 2.2, text: 'Wardrobe · change character', act: 'wardrobe' });
  const wl = label('WARDROBE', 'choose your character', '#ff9edb'); wl.position.set(-28.62, 4.05, r.z0 + 0.5); wl.scale.set(2.6, 0.65, 1); S.add(wl);
  const cols = [0x2a1d3a, 0xd7d9de, 0x14161b, 0x7a1830, 0x24344f, 0xe0b0c8];
  for (const [x0, k0] of [[-32.2, 0], [-41.8, 2]]) {
    A.box(x0, 2.4, r.z0 + 0.3, 2, 0.06, 0.06, K.chrome, { collide: false });
    for (let k = 0; k < 5; k++) put(S, new THREE.BoxGeometry(0.32, 1.3, 0.42), new THREE.MeshStandardMaterial({ color: cols[(k + k0) % 6], roughness: 0.85 }), x0 + 0.2 + k * 0.38, 1.7, r.z0 + 0.4);
  }
  void ped;

  // ---- storage lockers and the display shelf (north wall, east of the door)
  A.box(-27, 0, r.z0, 4.5, 2.6, 0.7, K.white, { tile: 2 });
  for (let i = 0; i < 4; i++) A.box(-26.9 + i * 1.12, 1.25, r.z0 + 0.705, 0.04, 0.4, 0.01, K.cyan, { collide: false, shadow: false });
  A.interact.push({ pos: new THREE.Vector3(-24.8, 0, r.z0 + 1.7), r: 1.6, text: 'Storage · your inventory', act: 'storage' });
  const shelfX = -44.5;
  A.box(shelfX - 2.6, 1.2, r.z0 + 0.05, 5.2, 0.08, 0.6, K.wood, { collide: false });
  A.box(shelfX - 2.6, 2.4, r.z0 + 0.05, 5.2, 0.08, 0.6, K.wood, { collide: false });
  const slots = Array.from({ length: DISPLAY_SLOTS }, (_, i) => { const g = new THREE.Group(); g.position.set(shelfX - 1.7 + i * 1.7, 1.24, r.z0 + 0.35); S.add(g); return g; });
  const syncShelf = () => slots.forEach((g, i) => {
    const id = eden.s.display[i];
    if (g.userData.id === id) return;
    g.userData.id = id; g.clear();
    if (id && COLLECTIBLE[id]) g.add(itemModel(COLLECTIBLE[id]));
  });
  syncShelf();
  A.interact.push({ pos: new THREE.Vector3(shelfX, 0, r.z0 + 1.7), r: 1.8, text: 'Display shelf · show pieces from the Collection', act: 'display' });
  // the room's lighting theme panel by the door
  A.box(-32.4, 1.1, r.z0 + 0.02, 0.6, 0.9, 0.06, K.trim, { collide: false });
  const themeLight = A.box(-32.32, 1.2, r.z0 + 0.06, 0.44, 0.7, 0.04, accent, { collide: false, shadow: false });
  void themeLight;
  A.interact.push({ pos: new THREE.Vector3(-31.8, 0, r.z0 + 1.4), r: 1.3, text: () => `Room lighting · ${THEMES[eden.s.theme].name}`, act: 'theme' });

  const warm = new THREE.PointLight(0xffd4a8, 15, 24, 1.5); warm.position.set(-36, 3.4, 34); warm.userData.room = 'quarters'; S.add(warm);
  const sync = (w) => {
    if (w === 'theme' || w === undefined) accent.emissive.set(THEMES[eden.s.theme].color);
    if (w === 'display') syncShelf();
  };
  eden.on(sync);
  ctx.ticks.push((dt, t) => {
    ring.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
    warm.intensity += ((view.nightLights ? 3 : 16) - warm.intensity) * Math.min(1, dt * 2);
    accent.emissiveIntensity = view.nightLights ? 0.6 : 1.6;
    for (const g of slots) if (g.children[0]) g.children[0].rotation.y = t * 0.3;
  });
}
