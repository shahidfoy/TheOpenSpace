import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite } from './kit.js';
import { roundRectShape } from './curves.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { itemModel } from './props.js';
import { Batch, archLine, archShape, bake, decorMats, escutcheon, extrude, holoMat, inlay, line, onWall, ribs, rosette, seg, shieldShape, turned } from './decor.js';
import { exhibit, roseWindow } from './exhibits.js';
import { lean } from '../lean.js';
import { eden } from '../../sim/eden.js';
import { COLLECTIBLES, RARITY } from '../../data/collectibles.js';

// THE COLLECTION: a dark gallery on black marble, ivory ribs edged in gold between lit niches. The cases are laid out from
// data/collectibles.js: one per item (caseSlots), so a new collectible gets a case, its light and its nameplate without
// touching this room. Each kind of find is shown its own way (exhibits.js); one not analysed yet has a beam going over it; one not
// found yet is a hologram of what is waiting. The big piece (`big`) hangs over the dais in the middle.

// where cases go, in the order they're filled: the niches along the walls first, then the islands on the floor (enough
// for 31; more go down the aisles after that)
export function caseSlots(n) {
  const out = [];
  for (const x of [22, 25.5, 29, 32.5, 36, 39.5, 43, 46.5]) out.push([x, -12.95, 0]);
  for (const x of [22, 25.5, 29, 39.5, 43, 46.5]) out.push([x, 12.95, Math.PI]);
  for (const z of [-8.6, -4.6, 4.6, 8.6]) out.push([48.8, z, -Math.PI / 2]);
  for (const x of [23.5, 28.8, 39.2, 44.5]) out.push([x, -7, 0], [x, 7, Math.PI]);
  out.push([34, -7.6, 0]);
  for (const z of [4.8, 9, -4.8, -9]) out.push([19.7, z, Math.PI / 2]);
  for (let i = 0; out.length < n; i++) out.push([21.5 + (i % 6) * 5, i % 12 < 6 ? -4 : 4, 0]);
  return out.slice(0, n);
}

// a bar that thins from r0 to r1 along its curve
function horn(pts, r0, r1, n = 14, sides = 7) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, 1, seg(sides), false), p = g.attributes.position, path = g.parameters.path, c = new THREE.Vector3(), row = seg(sides) + 1;
  for (let i = 0; i <= n; i++) { path.getPointAt(i / n, c); const r = r0 + (r1 - r0) * (i / n); for (let j = 0; j < row; j++) { const k = i * row + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  return g;
}
// THE LEVIATHAN: 12 m of something that swam between stars: a long skull with a horned brow and rows of teeth, a spine
// of finned vertebrae, ribs that close round nothing, two pairs of flipper bones and a tail that thins to a needle
function leviathan(mat) {
  const B = new Batch(), V = (x, y, z) => new THREE.Vector3(x, y, z), pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(V(-6.4 + t * 10.6, Math.sin(t * Math.PI * 1.5 + 0.3) * 0.75, Math.sin(t * Math.PI * 1.9) * 0.62)); }
  const spine = new THREE.CatmullRomCurve3(pts), n = lean() ? 44 : 64, up = V(0, 1, 0), M = new THREE.Matrix4(), e = new THREE.Euler();
  const knuckle = new THREE.IcosahedronGeometry(1, 1), fin = new THREE.ConeGeometry(1, 1, 5);
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = spine.getPointAt(t), d = spine.getTangentAt(t), s = 0.05 + 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.8) * 0.93 + 0.03)), 1.1);
    M.lookAt(V(0, 0, 0), d, up); e.setFromRotationMatrix(M);
    const at = new Batch(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(M), B.by);
    at.add(mat, knuckle, 0, 0, 0, { sx: 0.17 * s + 0.02, sy: 0.17 * s + 0.02, sz: 0.085 });
    at.add(mat, fin, 0, 0.24 * s, 0.03, { sx: 0.035, sy: 0.42 * s + 0.03, sz: 0.1, rx: 0.35 });
    if (t > 0.34 && t < 0.86 && i % 2 === 0) { const k = Math.sin(((t - 0.34) / 0.52) * Math.PI) * 0.55 + 0.45; for (const q of [-1, 1]) at.add(mat, horn([V(q * 0.1, 0, 0), V(q * 0.75 * k, -0.1 * k, 0.08), V(q * 0.98 * k, -0.85 * k, 0.24), V(q * 0.42 * k, -1.62 * k, 0.4)], 0.052, 0.012)); }
    if (i === Math.round(n * 0.42) || i === Math.round(n * 0.8)) for (const q of [-1, 1]) { const k = i > n / 2 ? 1 : 0.62; for (let f = 0; f < 4; f++) at.add(mat, horn([V(q * 0.2, -0.3 * k, 0), V(q * 1.0 * k, -0.7 * k, f * 0.05), V(q * (1.9 - f * 0.12) * k, -0.85 * k, (0.35 + f * 0.3) * k), V(q * (2.5 - f * 0.28) * k, -0.75 * k, (0.8 + f * 0.42) * k)], 0.06 * k, 0.01)); }
  }
  // the skull, along +x from the end of the spine
  const h = spine.getPointAt(1), H = B.at(h.x + 0.1, h.y, h.z);
  H.add(mat, new THREE.SphereGeometry(0.5, seg(20), 12), 0.35, 0.05, 0, { sx: 1.15, sy: 0.72, sz: 0.86 });
  H.add(mat, turned([[0, 0], [0.12, 0.05], [0.24, 0.6], [0.36, 1.5], [0.3, 1.8]], 12), 2.2, -0.02, 0, { rz: Math.PI / 2, sz: 0.85, sx: 0.6 });
  H.add(mat, turned([[0, 0], [0.07, 0.04], [0.16, 0.6], [0.3, 1.7]], 10), 2.0, -0.55, 0, { rz: Math.PI / 2 - 0.16, sx: 0.34, sz: 0.9 });
  const tooth = new THREE.ConeGeometry(0.028, 0.2, 5);
  for (let i = 0; i < 13; i++) for (const q of [-1, 1]) { const x = 0.75 + i * 0.105, w = 0.27 - i * 0.014; H.add(mat, tooth, x, -0.2, q * w, { rx: Math.PI, sy: 0.7 + (i % 3) * 0.3 }); if (i % 2) H.add(mat, tooth, x, -0.42 + i * 0.012, q * w * 0.85, { sy: 0.7 }); }
  for (const q of [-1, 1]) { H.add(mat, new THREE.TorusGeometry(0.15, 0.045, 6, seg(18)), 0.72, 0.12, q * 0.33, { ry: q * 0.4 }); H.add(mat, horn([V(0.35, 0.3, q * 0.25), V(-0.2, 0.75, q * 0.5), V(-1.1, 0.95, q * 0.7), V(-1.7, 0.7, q * 0.62)], 0.085, 0.01)); }
  const g = new THREE.Group(); B.flush(g); return g;
}

export function buildMuseum(A, view, ctx) {
  const K = mats(), D = decorMats(), S = A.scene, r = ROOM.museum, H = r.h, B = new Batch();
  const SH = shell(A, view, r, { open: { w: [[-3, 3, 5]], s: [[31, 37, 4.5]] }, floor: D.marble, wall: D.umber, accent: K.amber });
  doorFrame(A, r.x0 - 0.25, 0, 6, 5, 'z', 0xffc46a); doorFrame(A, 34, r.z1 + 0.25, 6, 4.5, 'x', 0xb98bff);
  const ml = label('THE COLLECTION', 'discoveries from every expedition', '#ffd38a'); ml.position.set(r.x0 + 0.6, 6.2, 0); ml.scale.set(4.6, 1.15, 1); S.add(ml);
  const ll = label('RESEARCH LAB', '', '#c9a8ff'); ll.position.set(34, 5.5, r.z1 - 0.6); ll.scale.set(3, 0.75, 1); S.add(ll);

  // ---- ivory ribs edged in gold between the niches
  const N = { foot: 0.7, waist: 0.3, shoulder: 0.66, reach: 3.0, thick: 0.42 };
  ribs(A, B, r, SH, 'n', [23.75, 27.25, 30.75, 34.25, 37.75, 41.25, 44.75], N, D.ivory, D.gold);
  ribs(A, B, r, SH, 's', [23.75, 27.25, 41.25, 44.75], N, D.ivory, D.gold);
  ribs(A, B, r, SH, 'e', [-6.6, -2.6, 2.6, 6.6], N, D.ivory, D.gold);
  ribs(A, B, r, SH, 'w', [-3.9, 3.9], N, D.ivory, D.gold);
  // a lit niche behind each wall case
  const back = new THREE.ShapeGeometry(archShape(2.3, 4.7), 12), rim = line(archLine(2.3, 4.7, 0.04), 0.035), inner = line(archLine(1.8, 4.2, 0.03), 0.02), items = COLLECTIBLES.filter((c) => !c.big), slots = caseSlots(items.length);
  const niche = (side, u) => onWall(B, r, side, u, 0, 0.03).add(D.dark, back).add(D.gold, rim).add(D.amber, inner);
  for (const x of [22, 25.5, 29, 32.5, 36, 39.5, 43, 46.5]) niche('n', x);
  for (const x of [22, 25.5, 29, 39.5, 43, 46.5]) niche('s', x);
  for (const z of [-8.6, -4.6, 4.6, 8.6]) niche('e', z);
  const rose = roseWindow(B, r, S);

  // ---- the floor: a gold way in from the atrium, round the dais, and on to the lab
  for (const s of [-1, 1]) { inlay(B, D.gold, [[18.4, s * 2.2], [26.4, s * 2.2]]); inlay(B, D.gold, [[34 + s * 2.2, 13.8], [34 + s * 2.2, 4.4]]); inlay(B, D.gold, [[18.4, s * 2.45], [26.2, s * 2.45]], 0.03); }
  for (const x of [23.5, 28.8, 39.2, 44.5]) for (const z of [-7, 7]) rosette(B, D.gold, x, z, 1.12, 1.85, 12);

  // ---- a canopy of slats between the ribs, with light behind it
  const slat = extrude(shieldShape(0.9, 8.6), 0.09, 0.03);
  for (let i = 0; i < 6; i++) { const x = 24 + i * 4; B.add(D.gun, slat, x, H - 0.5, 0, { rx: Math.PI / 2 }).add(D.warm, new THREE.PlaneGeometry(0.34, 5.6), x, H - 0.57, 0, { rx: Math.PI / 2 }); }

  // ---- the displays: each kind of find has its own (exhibits.js), with a lit rim in the colour of its rarity
  const cases = items.map((c, i) => {
    const [x, z, ry] = slots[i], at = B.at(x, 0, z, ry), E = exhibit(at, c);
    const cs = { c, key: '', x, z, ry, E, spin: [] };
    A.collider(x - 0.5, 0, z - 0.5, 1, 2.3, 1);
    cs.holder = new THREE.Group(); cs.holder.position.set(x, E.y, z); cs.holder.rotation.y = ry; S.add(cs.holder);
    if (E.rings) for (const [g, ax, sp] of E.rings) { const m = new THREE.Mesh(g, D.gold), o = new THREE.Group(); m.castShadow = true; o.position.set(x, E.y + E.mid, z); o.rotation.y = ry; o.add(m); S.add(o); cs.spin.push([m, ax, sp]); }
    cs.halo = glowSprite(RARITY[c.rarity].color, 2.6, 0.0); cs.halo.position.set(x, E.y + E.mid, z); S.add(cs.halo);
    const fx = Math.sin(ry), fz = Math.cos(ry);
    A.interact.push({ pos: new THREE.Vector3(x + fx * 0.5, 0, z + fz * 0.5), r: 1.5, text: () => caseText(c), act: 'case', arg: c.id });
    return cs;
  });
  // their nameplates: all on one picture, a cell each
  const COLS = 4, ROWS = Math.ceil(items.length / COLS), names = liveScreen(1024, ROWS * 96, (g) => items.forEach((c, i) => {
    const x = (i % COLS) * 256, y = Math.floor(i / COLS) * 96, f = eden.isFound(c.id), an = eden.analyzed(c.id);
    g.fillStyle = '#0c0a08'; g.fillRect(x, y, 256, 96); g.textAlign = 'center';
    g.fillStyle = f ? '#ffe6bb' : 'rgba(190,200,215,0.55)'; g.font = '600 27px "Chakra Petch", sans-serif'; g.fillText(an ? c.name : f ? 'Unidentified' : 'Undiscovered', x + 128, y + 44, 236);
    g.fillStyle = RARITY[c.rarity].color; g.font = '500 18px "Share Tech Mono", monospace'; g.fillText(RARITY[c.rarity].name.toUpperCase(), x + 128, y + 74, 236);
  }));
  const plateM = new THREE.MeshBasicMaterial({ map: names.tex }); plateM.userData.lit = true;
  const plinthPlate = extrude(shieldShape(0.72, 0.3), 0.04, 0.012), plinthStem = turned([[0.11, -0.3], [0.1, -0.27], [0.02, -0.24], [0.016, 0.32]], 10);
  cases.forEach((cs, i) => {
    const q = new THREE.PlaneGeometry(0.46, 0.17), uv = q.attributes.uv, u = (i % COLS) / COLS, v = 1 - (Math.floor(i / COLS) + 1) / ROWS;
    for (let k = 0; k < 4; k++) uv.setXY(k, u + uv.getX(k) / COLS, v + uv.getY(k) / ROWS);
    B.at(cs.x, 0, cs.z, cs.ry).add(plateM, q, 0, 0.645, 0.735, { rx: -0.55 }).add(D.gun, plinthPlate, 0, 0.63, 0.715, { rx: -0.55 }).add(D.gold, plinthStem, 0, 0.3, 0.7);
  });
  // what isn't found yet stands there as a hologram of itself; what isn't analysed yet has a beam going over it
  const holo = { deep: holoMat(0x5aa8ff, 0.8) }, scanMat = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const fill = (cs) => {
    const found = eden.isFound(cs.c.id), an = eden.analyzed(cs.c.id), key = `${found}${an}`;
    if (key === cs.key) return false;
    cs.key = key;
    cs.holder.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); cs.holder.clear();
    const m = bake(itemModel(cs.c), found ? null : holo.deep); m.scale.setScalar(cs.E.k); m.position.y = cs.E.drop || 0; if (!found) m.traverse((o) => { o.castShadow = false; }); cs.holder.add(m);
    if (found && !an) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.008, 4, 48), scanMat); ring.rotation.x = Math.PI / 2; ring.scale.setScalar(1.25); ring.userData.scan = true; cs.holder.add(ring); }
    cs.halo.material.opacity = found ? (an ? 0.13 : 0.09) : 0.025;
    return true;
  };
  cases.forEach(fill);
  eden.on(() => { let any = false; for (const cs of cases) any = fill(cs) || any; if (any) names.redraw(); });

  // ---- the big piece over its dais: two steps, long as the thing itself, plated round the edge
  const big = COLLECTIBLES.find((c) => c.big), oval = (a, b) => { const s = new THREE.Shape(); s.absellipse(0, 0, a, b, 0, Math.PI * 2); return s; };
  const slab = (a, b, h, m, y) => { const g = extrude(oval(a, b), h, 0.05, seg(48)); g.rotateX(-Math.PI / 2); B.add(m, g, 34, y + h / 2, 0); };
  slab(6.3, 2.9, 0.2, D.gun, 0); slab(5.7, 2.4, 0.42, D.marble, 0);
  const oline = (a, b, y, m, t) => B.add(m, line(oval(a, b).getSpacedPoints(64).slice(0, -1).map((p) => new THREE.Vector3(p.x, y, p.y)), t, true), 34, 0, 0);
  oline(6.32, 2.92, 0.12, D.gold, 0.03); oline(5.72, 2.42, 0.42, D.gold, 0.03); oline(5.2, 2.0, 0.43, D.amber, 0.022); oline(7.1, 3.7, 0.012, D.gold, 0.02);
  A.collider(28.6, 0, -1.9, 10.8, 0.42, 3.8); A.collider(30, 0, -2.4, 8, 0.42, 4.8);
  let skel = null;
  const bone = new THREE.MeshStandardMaterial({ color: 0xb8a47e, roughness: 0.62, metalness: 0.05 }), holoBone = holoMat(0x5a90ff, 1.15), hang = new THREE.Group(); hang.position.set(34.4, 4.5, 0); S.add(hang);
  const fillBig = () => {
    if (!big) return;
    const f = eden.isFound(big.id);
    if (skel && skel.userData.f === f) return;
    if (skel) { skel.removeFromParent(); skel.traverse((o) => o.geometry?.dispose()); }
    skel = leviathan(f ? bone : holoBone); skel.userData.f = f; hang.add(skel);
  };
  fillBig(); eden.on(fillBig);
  for (const x of [30, 38]) { B.add(D.gold, new THREE.CylinderGeometry(0.02, 0.02, H - 4.9, 6), x, (H + 4.9) / 2, 0); }
  if (big) A.interact.push({ pos: new THREE.Vector3(34, 0, 3.4), r: 2, text: () => caseText(big), act: 'case', arg: big.id }, { pos: new THREE.Vector3(34, 0, -3.4), r: 2, text: () => caseText(big), act: 'case', arg: big.id });

  // ---- the discoveries board by the door
  const board = liveScreen(1024, 512, (g, w) => {
    g.fillStyle = '#0b0906'; g.fillRect(0, 0, w, 512);
    g.strokeStyle = 'rgba(255,196,106,0.6)'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, 496);
    g.fillStyle = '#ffd38a'; g.font = '600 40px "Chakra Petch", sans-serif'; g.fillText('TOTAL DISCOVERIES', 48, 80);
    g.font = '700 170px "Chakra Petch", sans-serif'; g.fillStyle = '#fff2d8'; g.fillText(String(eden.count()), 48, 260);
    g.font = '500 34px "Share Tech Mono", monospace'; g.fillStyle = 'rgba(255,230,190,0.7)'; g.fillText(`of ${COLLECTIBLES.length} catalogued`, 52, 320);
    Object.entries(RARITY).forEach(([k, R], i) => {
      const of = COLLECTIBLES.filter((c) => c.rarity === k), n = of.filter((c) => eden.isFound(c.id)).length;
      g.fillStyle = R.color; g.fillRect(48 + i * 158, 400, 14, 40);
      g.fillStyle = '#efe6d8'; g.font = '500 23px "Share Tech Mono", monospace'; g.fillText(`${R.name.slice(0, 4).toUpperCase()} ${n}/${of.length}`, 70 + i * 158, 430);
    });
  });
  const fr = roundRectShape(-2.72, -1.47, 2.72, 1.47, 0.4); fr.holes.push(roundRectShape(-2.42, -1.21, 2.42, 1.21, 0.1, true));
  onWall(B, r, 'w', -6.9, 4.3, 0.06).add(D.dark, extrude(shieldShape(5.6, 5.4), 0.1, 0.04), 0, 0, 0.02).add(D.ivory, extrude(fr, 0.24, 0.05), 0, 0, 0.14).add(D.gold, line(fr.getSpacedPoints(64).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0.27)), 0.02, true));
  put(S, new THREE.PlaneGeometry(4.84, 2.42), K.screen(board.tex), r.x0 + 0.2, 4.3, -6.9, { ry: Math.PI / 2, shadow: false });
  escutcheon(onWall(B, r, 'w', 7, 4.3), 3.0, 6.2, D.dark, D.ivory, D.gold, D.amber);
  eden.on(() => board.redraw());
  rose.sync(); eden.on(() => rose.sync());
  B.flush(S);

  for (const [x, z, i] of [[24.5, 0, 30], [43.5, 0, 30], [34, 0, 22]]) { const l = new THREE.PointLight(0xffcf94, i, 24, 1.5); l.position.set(x, 7.2, z); l.userData.room = 'museum'; S.add(l); }
  ctx.ticks.push((dt, t) => {
    rose.turn(t);
    for (const cs of cases) for (const o of cs.holder.children) { if (o.userData.scan) o.position.y = 0.05 + (Math.sin(t * 2) * 0.5 + 0.5) * 0.8; else if (!cs.E.still) { o.rotation.y = t * 0.25; o.position.y = (cs.E.drop || 0) + (cs.E.float ? Math.sin(t * 1.1 + cs.x) * 0.05 : 0); } }
    for (const cs of cases) for (const [m, ax, sp] of cs.spin) m.rotation[ax] = t * sp;
    hang.position.y = 4.5 + Math.sin(t * 0.4) * 0.08; hang.rotation.x = Math.sin(t * 0.23) * 0.02;
  });
}

function caseText(c) {
  if (!eden.isFound(c.id)) return `Undiscovered · ${c.big ? 'the centrepiece' : 'a case waits for it'}`;
  return eden.analyzed(c.id) ? `${c.name} · ${RARITY[c.rarity].name}` : 'Unidentified sample · analyse it in the Lab';
}
