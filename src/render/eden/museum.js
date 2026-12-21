import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite } from './kit.js';
import { loopTube, roundRectPts } from './curves.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { itemModel } from './props.js';
import { eden } from '../../sim/eden.js';
import { COLLECTIBLES, RARITY } from '../../data/collectibles.js';

// THE COLLECTION: a dark gallery with lit glass cases. The cases are laid out from data/collectibles.js: one per
// item, island rows first, then along the walls (caseSlots), so a new collectible gets a case without touching
// this room. A found item stands in its case under a light in its rarity's colour; one not analysed yet sits in a
// scanning beam; one not found yet is a dim hologram. The big piece (`big`) is suspended over the central plinth.

// where cases go, in the order they're filled (enough for ~50 items; more rows go down the middle aisles)
export function caseSlots(n) {
  const out = [];
  for (const z of [-9.5, -5.5, 5.5, 9.5]) for (const x of [23, 28, 40, 45]) out.push([x, z, 0]);
  for (const x of [22, 25.5, 29, 32.5, 36, 39.5, 43, 46.5]) out.push([x, -13.1, 0]);
  for (const x of [22, 25.5, 29, 39.5, 43, 46.5]) out.push([x, 13.1, Math.PI]);
  for (const x of [20.6, 48.4]) for (const z of [-9.5, -5.5, 5.5, 9.5]) out.push([x, z, x < 30 ? Math.PI / 2 : -Math.PI / 2]);
  for (let i = 0; out.length < n; i++) out.push([23 + (i % 6) * 4.5, i % 12 < 6 ? -7.5 : 7.5, 0]);
  return out.slice(0, n);
}

// a suspended skeleton (the Leviathan): spine, ribs and skull
function leviathan(mat) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3(-5 + t * 10, Math.sin(t * Math.PI * 1.4) * 0.6, Math.sin(t * Math.PI * 2) * 0.5)); }
  const spine = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, p = spine.getPointAt(t), s = Math.sin(Math.PI * Math.min(1, t * 1.2)) * 0.9 + 0.15;
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22 * s + 0.05, 0.2 * s + 0.05), mat); v.position.copy(p); g.add(v);
    if (i > 6 && i < 30 && i % 2 === 0) {
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.9 * s, 0.03, 5, 16, Math.PI * 0.9), mat);
        rib.position.copy(p); rib.rotation.set(0, Math.PI / 2, side > 0 ? -Math.PI * 0.95 : Math.PI * 0.05); rib.scale.set(1, 1.2, 1);
        g.add(rib);
      }
    }
  }
  const head = spine.getPointAt(1);
  const skull = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.8, 8), mat); skull.rotation.z = -Math.PI / 2; skull.position.copy(head).add(new THREE.Vector3(0.9, 0, 0)); g.add(skull);
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.6, 6), mat); jaw.rotation.z = -Math.PI / 2 - 0.25; jaw.position.copy(head).add(new THREE.Vector3(0.8, -0.35, 0)); g.add(jaw);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.035, 5, 12, Math.PI * 0.6), mat);
    fin.position.copy(spine.getPointAt(0.65)); fin.rotation.set(Math.PI / 2, 0, side * 0.6); fin.position.z += side * 0.5; g.add(fin);
  }
  return g;
}

export function buildMuseum(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.museum, H = r.h;
  const SH = shell(A, view, r, { open: { w: [[-3, 3, 5]], s: [[31, 37, 4.5]] }, floor: K.deckWarm, wall: K.ceramic, accent: K.amber });
  doorFrame(A, r.x0 - 0.25, 0, 6, 5, 'z', 0xffc46a); doorFrame(A, 34, r.z1 + 0.25, 6, 4.5, 'x', 0xb98bff);
  const ml = label('THE COLLECTION', 'discoveries from every expedition', '#ffd38a'); ml.position.set(r.x0 + 0.6, 6.2, 0); ml.scale.set(4.6, 1.15, 1); S.add(ml);
  const ll = label('RESEARCH LAB', '', '#c9a8ff'); ll.position.set(34, 5.5, r.z1 - 0.6); ll.scale.set(3, 0.75, 1); S.add(ll);
  // gold trim at the floor and a run of lit ceiling coffers
  put(S, loopTube(roundRectPts(r.x0 + 0.36, r.z0 + 0.36, r.x1 - 0.36, r.z1 - 0.36, SH.rc - 0.36, 160), 0.03, 0.03), K.gold, 0, 0, 0, { shadow: false });
  for (let x = 22; x < 48; x += 4) for (const z of [-8, 0, 8]) {
    put(S, new THREE.CircleGeometry(1.15, 48), K.warm, x + 1, H - 0.03, z, { rx: Math.PI / 2, shadow: false });
    put(S, new THREE.TorusGeometry(1.22, 0.07, 10, 64), K.gold, x + 1, H - 0.05, z, { rx: Math.PI / 2, shadow: false });
  }

  // ---- the cases
  const items = COLLECTIBLES.filter((c) => !c.big), slots = caseSlots(items.length);
  const cases = items.map((c, i) => {
    const [x, z, ry] = slots[i];
    A.box(x - 0.45, 0, z - 0.45, 0.9, 0.95, 0.9, K.hull, { tile: 2 });
    put(S, new THREE.BoxGeometry(0.82, 0.78, 0.82), K.glass, x, 1.34, z, { shadow: false });
    put(S, new THREE.BoxGeometry(0.92, 0.06, 0.92), K.trim, x, 1.76, z);
    A.collider(x - 0.45, 0, z - 0.45, 0.9, 1.8, 0.9);
    const strip = new THREE.MeshStandardMaterial({ color: 0x05080c, emissive: RARITY[c.rarity].color, emissiveIntensity: 1.6 });
    const sm = put(S, new THREE.BoxGeometry(0.92, 0.04, 0.04), strip, x, 0.96, z, { shadow: false });
    sm.position.x += Math.sin(ry) * 0.44; sm.position.z += Math.cos(ry) * 0.44; sm.rotation.y = ry;
    const holder = new THREE.Group(); holder.position.set(x, 0.98, z); holder.rotation.y = ry; S.add(holder);
    const halo = glowSprite(RARITY[c.rarity].color, 1.1, 0.0); halo.position.set(x, 1.3, z); S.add(halo);
    A.interact.push({ pos: new THREE.Vector3(x, 0, z), r: 1.35, text: () => caseText(c), act: 'case', arg: c.id });
    return { c, holder, halo, key: '' };
  });
  // the hologram stand-in for anything not found yet
  const holoMat = new THREE.MeshBasicMaterial({ color: 0x3fb8ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const scanMat = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const fill = (cs) => {
    const found = eden.isFound(cs.c.id), an = eden.analyzed(cs.c.id), key = `${found}${an}`;
    if (key === cs.key) return;
    cs.key = key; cs.holder.clear();
    if (found) {
      const m = itemModel(cs.c); m.scale.setScalar(1.15); cs.holder.add(m);
      if (!an) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.006, 4, 48), scanMat); ring.rotation.x = Math.PI / 2; ring.userData.scan = true; cs.holder.add(ring); }
    } else {
      const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), holoMat); h.position.y = 0.3; h.userData.spin = true; cs.holder.add(h);
    }
    cs.halo.material.opacity = found ? (an ? 0.5 : 0.3) : 0;
  };
  cases.forEach(fill);
  eden.on(() => cases.forEach(fill));

  // ---- the big piece over the central plinth
  const big = COLLECTIBLES.find((c) => c.big);
  A.box(29, 0, -1.6, 10, 0.6, 3.2, K.hull, { tile: 2 });
  A.box(29, 0.6, -1.6, 10, 0.04, 3.2, K.stone, { collide: false, shadow: false });
  put(S, new THREE.BoxGeometry(10.1, 0.04, 0.04), K.gold, 34, 0.58, 1.62, { shadow: false });
  let skel = null;
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8c8a6, roughness: 0.8 });
  const holoBone = new THREE.MeshBasicMaterial({ color: 0x4a7cff, wireframe: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const fillBig = () => {
    if (!big) return;
    const f = eden.isFound(big.id);
    if (skel && skel.userData.f === f) return;
    if (skel) S.remove(skel);
    skel = leviathan(f ? boneMat : holoBone); skel.userData.f = f;
    skel.position.set(34, 4.3, 0); S.add(skel);
    skel.traverse((o) => { if (o.isMesh) o.castShadow = f; });
  };
  fillBig(); eden.on(fillBig);
  for (const x of [30, 38]) A.box(x - 0.02, 4.3, -0.02, 0.04, H - 4.3, 0.04, K.chrome, { collide: false, shadow: false });
  if (big) A.interact.push({ pos: new THREE.Vector3(34, 0, 2.6), r: 2.4, text: () => caseText(big), act: 'case', arg: big.id });

  // ---- the discoveries board by the door
  const board = liveScreen(1024, 512, (g, w) => {
    g.fillStyle = '#0b0906'; g.fillRect(0, 0, w, 512);
    g.strokeStyle = 'rgba(255,196,106,0.6)'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, 496);
    g.fillStyle = '#ffd38a'; g.font = '600 40px "Chakra Petch", sans-serif'; g.fillText('TOTAL DISCOVERIES', 48, 80);
    g.font = '700 170px "Chakra Petch", sans-serif'; g.fillStyle = '#fff2d8'; g.fillText(String(eden.count()), 48, 260);
    g.font = '500 34px "Share Tech Mono", monospace'; g.fillStyle = 'rgba(255,230,190,0.7)'; g.fillText(`of ${COLLECTIBLES.length} catalogued`, 52, 320);
    let y = 400;
    for (const [k, R] of Object.entries(RARITY)) {
      const n = COLLECTIBLES.filter((c) => c.rarity === k && eden.isFound(c.id)).length, t = COLLECTIBLES.filter((c) => c.rarity === k).length;
      g.fillStyle = R.color; g.fillRect(48 + Object.keys(RARITY).indexOf(k) * 188, y, 14, 40);
      g.fillStyle = '#efe6d8'; g.font = '500 26px "Share Tech Mono", monospace'; g.fillText(`${R.name.slice(0, 4).toUpperCase()} ${n}/${t}`, 70 + Object.keys(RARITY).indexOf(k) * 188, y + 30);
    }
    void y;
  });
  put(S, new THREE.PlaneGeometry(6, 3), K.screen(board.tex), r.x0 + 0.06, 3.6, -8.5, { ry: Math.PI / 2, shadow: false });
  A.box(r.x0, 1.95, -11.6, 0.12, 3.3, 6.2, K.trim, { collide: false });
  eden.on(() => board.redraw());

  const l1 = new THREE.PointLight(0xffe2b8, 38, 26, 1.5); l1.position.set(27, 7.5, 0); S.add(l1);
  const l2 = new THREE.PointLight(0xffe2b8, 38, 26, 1.5); l2.position.set(42, 7.5, 0); S.add(l2);
  ctx.ticks.push((dt, t) => {
    for (const cs of cases) for (const o of cs.holder.children) {
      if (o.userData.spin) { o.rotation.y = t; o.rotation.x = t * 0.6; }
      else if (o.userData.scan) o.position.y = 0.05 + (Math.sin(t * 2) * 0.5 + 0.5) * 0.6;
      else o.rotation.y = t * 0.25;
    }
    if (skel) skel.position.y = 4.3 + Math.sin(t * 0.4) * 0.08;
  });
}

function caseText(c) {
  if (!eden.isFound(c.id)) return `Undiscovered · ${c.big ? 'the centrepiece' : 'a case waits for it'}`;
  return eden.analyzed(c.id) ? `${c.name} · ${RARITY[c.rarity].name}` : 'Unidentified sample · analyse it in the Lab';
}
